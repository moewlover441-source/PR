import json
import os
import sqlite3
import threading
import time
from decimal import Decimal, InvalidOperation

import requests
import telebot

bot = telebot.TeleBot("9144193964:AAG8vdFvAuln013gficdLTXWF0cYdgfA-hM")


def main_menu(user_id):
    # style: "primary" = xanh dương, "success" = xanh lá, "danger" = đỏ
    def btn(text, data, style):
        return {"text": text, "callback_data": data, "style": style}

    rows = [
        [btn("MUA HÀNG", "shop", "primary")],
        [btn("VÍ", "wallet", "primary")],
        [btn("TẢI PHẦN MỀM", "download", "primary")],
        [{"text": "Hỗ trợ", "url": "https://t.me/aonrq", "style": "success"}, btn("Lịch sử mua hàng", "history", "success")],
        [btn("Affiliate", "affiliate", "success"), btn("Bảo hành", "warranty", "success")],
        [btn("RESET KEY", "reset_key", "danger")],
    ]
    if user_id == ADMIN_ID:
        rows.append([btn("ADMIN PANEL", "adm", "danger")])
    return json.dumps({"inline_keyboard": rows})


@bot.message_handler(commands=["start"])
def start(message):
    bot.send_message(
        message.chat.id,
        f"Chào {message.from_user.first_name}!\nChào mừng bạn đến với shop tài nguyên MMO.",
        reply_markup=main_menu(message.from_user.id),
    )


def wallet_menu():
    return json.dumps({"inline_keyboard": [
        [{"text": "ZaloPay", "callback_data": "pay_zalopay", "style": "primary"}],
        [{"text": "USDT (BEP20)", "callback_data": "pay_usdt", "style": "success"}],
        [{"text": "<< Quay lại", "callback_data": "back_home"}],
    ]})


WALLET = "0x2433145245dcd63A4479eD2554EAB68e24C3F4F6"
USDT = "0x55d398326f99059fF775485246999027B3197955"
TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
QR_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "zalopay_qr.jpg")
RATE = 26000                  # 1 USDT = 26.000 VND
MIN_USDT = Decimal("0.1")
MAX_USDT = Decimal("100000")
ADMIN_ID = 8766063561
# Nên thay bằng URL RPC có API key (biến môi trường RPC_URL)
RPC_URL = os.environ.get("RPC_URL", "https://bsc-rpc.publicnode.com")
CONFIRMATIONS = 15
EXPIRE = 30 * 60              # đơn có hạn 30 phút
HOLD = 24 * 3600              # giữ số tiền, không cấp lại trong 24 giờ
STEP = 10 ** 14               # 0.0001 USDT (USDT BSC có 18 số thập phân)

lock = threading.Lock()
db = sqlite3.connect("shop.db", check_same_thread=False)
db.executescript("""
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, user_id INTEGER, units INTEGER,
    created INTEGER, paid INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS txs(tx TEXT, idx TEXT, PRIMARY KEY(tx, idx));
CREATE TABLE IF NOT EXISTS state(k TEXT PRIMARY KEY, v INTEGER);
""")


def fmt(units):
    return f"{units / 10000:.4f}"


def balance(user_id):
    with lock:
        row = db.execute("SELECT balance FROM users WHERE id=?", (user_id,)).fetchone()
    return row[0] if row else 0


def add_column(table, col):
    if col not in [r[1] for r in db.execute(f"PRAGMA table_info({table})")]:
        db.execute(f"ALTER TABLE {table} ADD COLUMN {col} INTEGER")


with lock, db:
    add_column("orders", "code")


def next_code(sql, args=()):
    """Số nhỏ nhất chưa thuộc đơn thành công hoặc đơn còn đang chờ."""
    used = {r[0] for r in db.execute(sql, args)}
    n = 1
    while n in used:
        n += 1
    return n


def create_order(user_id, amount):
    base = int(amount * 10000)
    now = int(time.time())
    with lock, db:
        used = {r[0] for r in db.execute("SELECT units FROM orders WHERE created>?", (now - HOLD,))}
        for k in range(1, 1000):
            if base + k not in used:
                code = next_code("SELECT code FROM orders WHERE paid=1 OR created>?", (now - EXPIRE,))
                db.execute("INSERT INTO orders(user_id,units,created,code) VALUES(?,?,?,?)",
                           (user_id, base + k, now, code))
                return base + k
    return None


def rpc(method, params):
    r = requests.post(RPC_URL, json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params}, timeout=20)
    r.raise_for_status()
    data = r.json()
    if "error" in data:
        raise RuntimeError(data["error"])
    return data["result"]


def notify(chat_id, text):
    try:
        bot.send_message(chat_id, text)
    except Exception as e:
        print("Không gửi được tin:", e)


def credit(log, ts):
    value = int(log["data"], 16)
    tx = log["transactionHash"]
    with lock, db:
        if db.execute("INSERT OR IGNORE INTO txs VALUES(?,?)", (tx, log["logIndex"])).rowcount == 0:
            return []
        order = None
        if value % STEP == 0:
            order = db.execute(
                "SELECT id,user_id,units,code FROM orders WHERE paid=0 AND units=? AND created<=? AND created>=?",
                (value // STEP, ts + 60, ts - EXPIRE)).fetchone()
        if not order:
            return [(ADMIN_ID, f"USDT vào ví nhưng không khớp đơn\n{value / 10**18} USDT\nTX: {tx}")]
        oid, uid, units, code = order
        vnd = units * RATE // 10000
        db.execute("UPDATE orders SET paid=1 WHERE id=?", (oid,))
        db.execute("INSERT OR IGNORE INTO users(id) VALUES(?)", (uid,))
        db.execute("UPDATE users SET balance=balance+? WHERE id=?", (vnd, uid))
    return [(uid, f"Nạp thành công đơn USDT #{code}: {fmt(units)} USDT = {vnd:,}đ"),
            (ADMIN_ID, f"User {uid} nạp {fmt(units)} USDT = {vnd:,}đ\nTX: {tx}")]


def scan_once():
    safe = int(rpc("eth_blockNumber", []), 16) - CONFIRMATIONS
    with lock:
        row = db.execute("SELECT v FROM state WHERE k='block'").fetchone()
    start = row[0] + 1 if row else safe
    while start <= safe:
        end = min(start + 499, safe)
        logs = rpc("eth_getLogs", [{
            "address": USDT, "fromBlock": hex(start), "toBlock": hex(end),
            "topics": [TRANSFER, None, "0x" + "0" * 24 + WALLET[2:].lower()],
        }])
        for log in logs:
            ts = int(rpc("eth_getBlockByNumber", [log["blockNumber"], False])["timestamp"], 16)
            for chat_id, text in credit(log, ts):
                notify(chat_id, text)
        with lock, db:
            db.execute("INSERT OR REPLACE INTO state VALUES('block',?)", (end,))
        start = end + 1
        time.sleep(0.3)


def scanner():
    while True:
        try:
            scan_once()
        except Exception as e:
            print("Lỗi quét BSC:", e)
        time.sleep(20)


ZLP_MIN, ZLP_MAX = 10000, 50_000_000
with lock, db:
    db.execute("""CREATE TABLE IF NOT EXISTS zlp(id INTEGER PRIMARY KEY, user_id INTEGER,
        amount INTEGER, status TEXT NOT NULL DEFAULT 'new')""")


with lock, db:
    add_column("zlp", "created")
    add_column("zlp", "code")


def create_zlp(user_id, amount):
    now = int(time.time())
    with lock, db:
        code = next_code("SELECT code FROM zlp WHERE status IN ('ok','wait') OR (status='new' AND created>?)",
                         (now - EXPIRE,))
        oid = db.execute("INSERT INTO zlp(user_id,amount,created,code) VALUES(?,?,?,?)",
                         (user_id, amount, now, code)).lastrowid
    return oid, code


def zlp_code(oid):
    with lock:
        return db.execute("SELECT code FROM zlp WHERE id=?", (oid,)).fetchone()[0]


@bot.callback_query_handler(func=lambda c: c.data == "pay_zalopay")
def on_zalopay(call):
    bot.answer_callback_query(call.id)
    msg = bot.send_message(call.message.chat.id, f"Nhập số tiền muốn nạp (tối thiểu {ZLP_MIN:,}đ):")
    bot.register_next_step_handler(msg, get_zlp_amount)


def get_zlp_amount(message):
    text = (message.text or "").strip()
    if text.startswith("/"):
        if text.startswith("/start"):
            start(message)
        return
    text = text.replace(".", "").replace(",", "")
    if not (text.isdecimal() and ZLP_MIN <= int(text) <= ZLP_MAX):
        msg = bot.send_message(message.chat.id, f"Số không hợp lệ, nhập lại (tối thiểu {ZLP_MIN:,}đ):")
        bot.register_next_step_handler(msg, get_zlp_amount)
        return
    amount = int(text)
    if query("SELECT 1 FROM zlp WHERE user_id=? AND status='wait'", (message.from_user.id,)):
        bot.send_message(message.chat.id, "Bạn đang có đơn chờ duyệt, vui lòng đợi admin xử lý.")
        return
    # mỗi khách chỉ giữ 1 đơn: hủy đơn cũ chưa gửi
    with lock, db:
        db.execute("UPDATE zlp SET status='no' WHERE user_id=? AND status='new'", (message.from_user.id,))
    oid, code = create_zlp(message.from_user.id, amount)
    kb = json.dumps({"inline_keyboard": [[{"text": "Tôi đã chuyển", "callback_data": f"zsent:{oid}", "style": "success"}]]})
    with open(QR_FILE, "rb") as f:
        bot.send_photo(message.chat.id, f,
                       caption=f"MÃ ĐƠN : #{code}\n"
                               f"TÊN NGÂN HÀNG : ZaloPay\n"
                               f"TÊN NGƯỜI NHẬN : HOANG QUOC KIET\n"
                               f"SỐ TÀI KHOẢN : 0398518932\n"
                               f"SỐ TIỀN CẦN CHUYỂN : {amount:,} VND\n"
                               f"THỰC NHẬN : {amount:,} VND\n"
                               f"NỘI DUNG : NAP{oid}\n"
                               f"HẠN CHUYỂN : 30 PHÚT",
                       reply_markup=kb)


def set_status(oid, old, new):
    """Đổi trạng thái đúng 1 lần; duyệt thì cộng ví trong cùng transaction."""
    with lock, db:
        if db.execute("UPDATE zlp SET status=? WHERE id=? AND status=?", (new, oid, old)).rowcount == 0:
            return None
        uid, amount = db.execute("SELECT user_id,amount FROM zlp WHERE id=?", (oid,)).fetchone()
        if new == "ok":
            db.execute("INSERT OR IGNORE INTO users(id) VALUES(?)", (uid,))
            db.execute("UPDATE users SET balance=balance+? WHERE id=?", (amount, uid))
    return uid, amount


@bot.callback_query_handler(func=lambda c: c.data.startswith("zsent:"))
def on_sent(call):
    oid = int(call.data.split(":")[1])
    fresh = query("SELECT 1 FROM zlp WHERE id=? AND created>?", (oid, int(time.time()) - EXPIRE))
    if not fresh:
        bot.answer_callback_query(call.id, "Đơn đã hết hạn. Nếu đã chuyển tiền, liên hệ @aonrq", show_alert=True)
        return
    row = set_status(oid, "new", "wait")
    if not row:
        bot.answer_callback_query(call.id, "Đơn này đã được gửi rồi")
        return
    uid, amount = row
    kb = json.dumps({"inline_keyboard": [[
        {"text": "Duyệt", "callback_data": f"zok:{oid}", "style": "success"},
        {"text": "Từ chối", "callback_data": f"zno:{oid}", "style": "danger"}]]})
    try:
        bot.send_message(ADMIN_ID, f"Đơn ZaloPay #{zlp_code(oid)} (nội dung NAP{oid})\nUser: {uid}\nSố tiền: {amount:,}đ\nKiểm tra ZaloPay rồi mới duyệt.", reply_markup=kb)
    except Exception as e:
        print("Không gửi được admin:", e)
        set_status(oid, "wait", "new")
        bot.answer_callback_query(call.id, "Lỗi gửi admin, thử lại sau")
        return
    bot.answer_callback_query(call.id, "Đã gửi, chờ admin xác nhận", show_alert=True)


@bot.callback_query_handler(func=lambda c: c.data.startswith(("zok:", "zno:")))
def on_review(call):
    if call.from_user.id != ADMIN_ID:
        bot.answer_callback_query(call.id, "Không có quyền")
        return
    action, oid = call.data.split(":")
    new = "ok" if action == "zok" else "no"
    row = set_status(int(oid), "wait", new)
    if not row:
        bot.answer_callback_query(call.id, "Đơn đã xử lý")
        return
    uid, amount = row
    result = f"Nạp thành công {amount:,}đ (đơn ZaloPay #{zlp_code(int(oid))})" if new == "ok" else f"Đơn ZaloPay #{zlp_code(int(oid))} bị từ chối, liên hệ hỗ trợ."
    bot.answer_callback_query(call.id, "Xong")
    bot.edit_message_text(f"{result}\nUser: {uid}", call.message.chat.id, call.message.message_id)
    notify(uid, result)


@bot.callback_query_handler(func=lambda c: c.data == "pay_usdt")
def on_usdt(call):
    bot.answer_callback_query(call.id)
    msg = bot.send_message(call.message.chat.id, f"Nhập số USDT muốn nạp (tối thiểu {MIN_USDT}):")
    bot.register_next_step_handler(msg, get_amount)


def get_amount(message):
    text = (message.text or "").strip().replace(",", ".")
    if text.startswith("/"):
        if text.startswith("/start"):
            start(message)
        return
    try:
        amount = Decimal(text)
        ok = amount.is_finite() and MIN_USDT <= amount <= MAX_USDT
    except InvalidOperation:
        ok = False
    if not ok:
        msg = bot.send_message(message.chat.id, f"Số không hợp lệ, nhập lại (tối thiểu {MIN_USDT}):")
        bot.register_next_step_handler(msg, get_amount)
        return
    units = create_order(message.from_user.id, amount)
    if units is None:
        bot.send_message(message.chat.id, "Đang có quá nhiều đơn cùng mức này, thử số khác.")
        return
    with lock:
        code = db.execute("SELECT code FROM orders WHERE units=? ORDER BY id DESC LIMIT 1", (units,)).fetchone()[0]
    bot.send_message(
        message.chat.id,
        f"MÃ ĐƠN : #{code}\n"
        f"VÍ NHẬN : <code>{WALLET}</code>\n"
        f"SỐ TIỀN CẦN CHUYỂN : <code>{fmt(units)}</code> USDT (BEP20)\n"
        f"THỰC NHẬN : {units * RATE // 10000:,} VND\n"
        f"HẠN CHUYỂN : 30 PHÚT",
        parse_mode="HTML",
    )


with lock, db:
    db.execute("""CREATE TABLE IF NOT EXISTS purchases(id INTEGER PRIMARY KEY, user_id INTEGER,
        product TEXT, price INTEGER, content TEXT, created INTEGER)""")


def history_text(user_id):
    with lock:
        rows = db.execute("SELECT id,product,price,content,created FROM purchases "
                          "WHERE user_id=? ORDER BY id DESC LIMIT 10", (user_id,)).fetchall()
    if not rows:
        return "Bạn chưa mua đơn hàng nào."
    parts = ["Lịch sử mua hàng (10 đơn gần nhất):"]
    for oid, product, price, content, created in rows:
        when = time.strftime("%d/%m/%Y %H:%M", time.gmtime(created + 7 * 3600))
        parts.append(f"#{oid} | {product}\nGiá: {price:,}đ\nThời gian: {when}\nNội dung: {content}")
    return "\n\n".join(parts)[:4000]


@bot.callback_query_handler(func=lambda c: c.data == "history")
def on_history(call):
    bot.answer_callback_query(call.id)
    kb = json.dumps({"inline_keyboard": [[{"text": "<< Quay lại", "callback_data": "back_home"}]]})
    bot.edit_message_text(history_text(call.from_user.id),
                          call.message.chat.id, call.message.message_id, reply_markup=kb)


@bot.callback_query_handler(func=lambda c: c.data == "warranty")
def on_warranty(call):
    bot.answer_callback_query(call.id)
    kb = json.dumps({"inline_keyboard": [[{"text": "<< Quay lại", "callback_data": "back_home"}]]})
    bot.edit_message_text("Liên hệ @aonrq để nhận bảo hành khi sản phẩm gặp lỗi",
                          call.message.chat.id, call.message.message_id, reply_markup=kb)


@bot.callback_query_handler(func=lambda c: c.data in ("wallet", "back_home"))
def on_wallet(call):
    bot.answer_callback_query(call.id)
    bot.clear_step_handler_by_chat_id(call.message.chat.id)
    if call.data == "wallet":
        text, kb = f"Số dư: {balance(call.from_user.id):,}đ\nVui lòng chọn phương thức thanh toán", wallet_menu()
    else:
        text, kb = "Chào mừng bạn đến với shop tài nguyên MMO.", main_menu(call.from_user.id)
    bot.edit_message_text(text, call.message.chat.id, call.message.message_id, reply_markup=kb)


@bot.callback_query_handler(func=lambda c: c.data in ("affiliate",))
def on_menu(call):
    bot.answer_callback_query(call.id, "Tính năng đang được làm")


# ===== CỬA HÀNG & ADMIN =====
with lock, db:
    db.executescript("""
    CREATE TABLE IF NOT EXISTS cats(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS subs(id INTEGER PRIMARY KEY AUTOINCREMENT, cat_id INTEGER, name TEXT,
        price INTEGER, UNIQUE(cat_id, name));
    CREATE TABLE IF NOT EXISTS stock(id INTEGER PRIMARY KEY AUTOINCREMENT, sub_id INTEGER,
        content TEXT UNIQUE, sold INTEGER NOT NULL DEFAULT 0);
    """)

pending = {}  # (chat_id, message_id) -> (user_id, sub_id, số lượng, giá)


def query(sql, args=()):
    with lock:
        return db.execute(sql, args).fetchall()


def button(text, data, style=None):
    b = {"text": text, "callback_data": data}
    if style:
        b["style"] = style
    return b


def markup(rows):
    return json.dumps({"inline_keyboard": rows})


def show(call, text, rows):
    bot.answer_callback_query(call.id)
    bot.clear_step_handler_by_chat_id(call.message.chat.id)
    # dòng ký tự trống giúp khung tin nhắn rộng ra, nút rộng theo
    text = text + "\n" + "\u2800" * 30
    bot.edit_message_text(text, call.message.chat.id, call.message.message_id, reply_markup=markup(rows))


def category_rows(prefix, style="primary"):
    items = [button(name, f"{prefix}:{i}", style) for i, name in query("SELECT id,name FROM cats ORDER BY id")]
    return [items[i:i + 3] for i in range(0, len(items), 3)]


def get_sub(sid):
    r = query("SELECT s.name,s.price,s.cat_id,c.name,"
              "(SELECT COUNT(*) FROM stock WHERE sub_id=s.id AND sold=0) "
              "FROM subs s JOIN cats c ON c.id=s.cat_id WHERE s.id=?", (sid,))
    return r[0] if r else None


def sub_rows(cid, prefix, style="primary"):
    rows = []
    for (sid,) in query("SELECT id FROM subs WHERE cat_id=? ORDER BY id", (cid,)):
        name, price, _, _, left = get_sub(sid)
        rows.append([button(f"{name} | {price:,}đ | còn {left}", f"{prefix}:{sid}", style)])
    return rows


def purchase(user_id, sid, qty, price):
    """Trừ tiền, lấy hàng, lưu lịch sử trong 1 transaction: không bán trùng."""
    with lock, db:
        sub = db.execute("SELECT s.name,s.price,c.name FROM subs s JOIN cats c ON c.id=s.cat_id "
                         "WHERE s.id=?", (sid,)).fetchone()
        if not sub or sub[1] != price:
            return None, "Sản phẩm đã thay đổi, vui lòng chọn lại."
        items = db.execute("SELECT id,content FROM stock WHERE sub_id=? AND sold=0 ORDER BY id LIMIT ?",
                           (sid, qty)).fetchall()
        if qty < 1 or len(items) < qty:
            return None, "Kho không đủ hàng."
        total = price * qty
        if db.execute("UPDATE users SET balance=balance-? WHERE id=? AND balance>=?",
                      (total, user_id, total)).rowcount == 0:
            return None, f"Số dư không đủ. Cần {total:,}đ, vui lòng nạp thêm."
        db.executemany("UPDATE stock SET sold=1 WHERE id=?", [(i,) for i, _ in items])
        content = "\n".join(c for _, c in items)
        title = f"{sub[2]} - {sub[0]} x{qty}"
        db.execute("INSERT INTO purchases(user_id,product,price,content,created) VALUES(?,?,?,?,?)",
                   (user_id, title, total, content, int(time.time())))
    return (title, total, content), None


@bot.callback_query_handler(func=lambda c: c.data == "shop")
def on_shop(call):
    rows = category_rows("cat")
    text = "Chọn danh mục:" if rows else "Shop chưa có danh mục nào."
    show(call, text, rows + [[button("<< Quay lại", "back_home")]])


@bot.callback_query_handler(func=lambda c: c.data.startswith("cat:"))
def on_category(call):
    rows = sub_rows(int(call.data[4:]), "sub")
    text = "Chọn sản phẩm:" if rows else "Danh mục này chưa có sản phẩm."
    show(call, text, rows + [[button("<< Quay lại", "shop")]])


@bot.callback_query_handler(func=lambda c: c.data.startswith("sub:"))
def on_sub(call):
    sid = int(call.data[4:])
    sub = get_sub(sid)
    if not sub or sub[4] == 0:
        bot.answer_callback_query(call.id, "Sản phẩm đã hết hàng", show_alert=True)
        return
    name, price, cid, cat, left = sub
    show(call, f"{cat} - {name}\nGiá: {price:,}đ\nCòn: {left}\n\nNhập số lượng muốn mua:",
         [[button("<< Quay lại", f"cat:{cid}")]])
    bot.register_next_step_handler(call.message, get_qty, sid, call.from_user.id)


def get_qty(message, sid, user_id):
    text = (message.text or "").strip()
    if text.startswith("/"):
        if text.startswith("/start"):
            start(message)
        return
    sub = get_sub(sid)
    if not sub:
        bot.send_message(message.chat.id, "Sản phẩm không còn tồn tại.")
        return
    name, price, cid, cat, left = sub
    if not (text.isdecimal() and 1 <= int(text) <= min(left, 500)):
        msg = bot.send_message(message.chat.id, f"Số lượng không hợp lệ, nhập từ 1 đến {min(left, 500)}:",
                               reply_markup=markup([[button("<< Quay lại", f"cat:{cid}")]]))
        bot.register_next_step_handler(msg, get_qty, sid, user_id)
        return
    qty = int(text)
    msg = bot.send_message(
        message.chat.id,
        f"Xác nhận mua\n{cat} - {name}\nSố lượng: {qty}\nTổng tiền: {price * qty:,}đ\nSố dư: {balance(user_id):,}đ",
        reply_markup=markup([[button("Xác nhận", "confirm", "success"), button("Quay lại", f"cat:{cid}", "danger")]]))
    pending[(msg.chat.id, msg.message_id)] = (user_id, sid, qty, price)


@bot.callback_query_handler(func=lambda c: c.data == "confirm")
def on_confirm(call):
    # pop: bấm 2 lần chỉ mua 1 lần
    order = pending.pop((call.message.chat.id, call.message.message_id), None)
    if not order or order[0] != call.from_user.id:
        bot.answer_callback_query(call.id, "Đơn đã xử lý hoặc hết hạn", show_alert=True)
        return
    result, error = purchase(*order)
    back = [[button("<< Quay lại", "back_home")]]
    if error:
        show(call, error, back)
        return
    title, total, content = result
    show(call, f"Mua thành công: {title}\nĐã trừ: {total:,}đ", back)
    if len(content) < 3500:
        bot.send_message(call.message.chat.id, f"Hàng của bạn:\n{content}")
    else:
        bot.send_document(call.message.chat.id, ("don_hang.txt", content.encode()))


# --- Admin ---
def admin_only(prefix):
    return lambda c: c.from_user.id == ADMIN_ID and c.data.split(":")[0] == prefix


BACK_ADMIN = [button("<< Quay lại", "adm")]


@bot.callback_query_handler(func=admin_only("adm"))
def on_admin(call):
    show(call, "Admin Panel", [
        [button("Quản lý danh mục", "acats", "primary")],
        [button("Quản lý danh mục con", "asubs", "primary")],
        [button("Quản lý kho", "astock", "primary")],
        [button("Quản lý số dư", "abal", "primary")],
        [button("Ban user", "aban", "danger"), button("Unban user", "aunban", "success")],
        [button("<< Quay lại", "back_home")]])


@bot.callback_query_handler(func=admin_only("acats"))
def a_cats(call):
    show(call, "Quản lý danh mục. Bấm nút Xóa để xóa:",
         [[button("Thêm danh mục", "acatadd", "success")]]
         + [[button(f"Xóa: {n}", f"acatdel:{i}", "danger")] for i, n in query("SELECT id,name FROM cats")]
         + [BACK_ADMIN])


def ask(call, prompt, func, *args):
    show(call, prompt, [BACK_ADMIN])
    bot.register_next_step_handler(call.message, admin_input, func, args)


def admin_input(message, func, args):
    if message.from_user.id != ADMIN_ID:
        return
    text = (message.text or "").strip()
    if message.document:
        info = bot.get_file(message.document.file_id)
        text = bot.download_file(info.file_path).decode("utf-8-sig", "replace").strip()
    if text.startswith("/"):
        if text.startswith("/start"):
            start(message)
        return
    bot.send_message(message.chat.id, func(text, *args), reply_markup=markup([BACK_ADMIN]))


def add_cat(text):
    if not text or len(text) > 30:
        return "Tên phải từ 1 đến 30 ký tự."
    with lock, db:
        n = db.execute("INSERT OR IGNORE INTO cats(name) VALUES(?)", (text,)).rowcount
    return "Đã thêm danh mục." if n else "Danh mục đã tồn tại."


def add_sub(text, cid):
    name, _, price = text.rpartition("|")
    name, price = name.strip(), price.strip().replace(".", "").replace(",", "")
    if not name or len(name) > 30 or not price.isdecimal() or int(price) < 1:
        return "Sai định dạng. Ví dụ: Key 1 ngày | 10000"
    with lock, db:
        n = db.execute("INSERT OR IGNORE INTO subs(cat_id,name,price) VALUES(?,?,?)",
                       (cid, name, int(price))).rowcount
    return "Đã thêm danh mục con." if n else "Danh mục con đã tồn tại."


def add_stock(text, sid):
    lines = [x.strip() for x in text.splitlines() if x.strip()]
    if not get_sub(sid):
        return "Danh mục con không còn tồn tại."
    if any(len(x) > 1000 for x in lines):
        return "Mỗi dòng tối đa 1000 ký tự."
    with lock, db:
        added = sum(db.execute("INSERT OR IGNORE INTO stock(sub_id,content) VALUES(?,?)", (sid, x)).rowcount
                    for x in lines)
    return f"Đã thêm {added} sản phẩm, bỏ qua {len(lines) - added} dòng trùng."


def delete_sub(sid):
    with lock, db:
        db.execute("DELETE FROM stock WHERE sub_id=? AND sold=0", (sid,))
        db.execute("DELETE FROM subs WHERE id=?", (sid,))


@bot.callback_query_handler(func=admin_only("acatadd"))
def a_cat_add(call):
    ask(call, "Nhập tên danh mục mới:", add_cat)


@bot.callback_query_handler(func=admin_only("acatdel"))
def a_cat_del(call):
    cid = call.data.split(":")[1]
    show(call, "Xóa danh mục sẽ xóa cả danh mục con và hàng chưa bán. Chắc chắn?",
         [[button("Xác nhận xóa", f"acatyes:{cid}", "danger")], BACK_ADMIN])


@bot.callback_query_handler(func=admin_only("acatyes"))
def a_cat_yes(call):
    cid = int(call.data.split(":")[1])
    for (sid,) in query("SELECT id FROM subs WHERE cat_id=?", (cid,)):
        delete_sub(sid)
    with lock, db:
        db.execute("DELETE FROM cats WHERE id=?", (cid,))
    a_cats(call)


@bot.callback_query_handler(func=admin_only("asubs"))
def a_subs(call):
    show(call, "Chọn danh mục:", category_rows("asub") + [BACK_ADMIN])


@bot.callback_query_handler(func=admin_only("asub"))
def a_sub_list(call):
    cid = int(call.data.split(":")[1])
    show(call, "Bấm vào một danh mục con để xóa:",
         [[button("Thêm danh mục con", f"asubadd:{cid}", "success")]]
         + sub_rows(cid, "asubdel", "danger") + [BACK_ADMIN])


@bot.callback_query_handler(func=admin_only("asubadd"))
def a_sub_add(call):
    ask(call, "Nhập theo mẫu: Tên | Giá\nVí dụ: Key 1 ngày | 10000", add_sub, int(call.data.split(":")[1]))


@bot.callback_query_handler(func=admin_only("asubdel"))
def a_sub_del(call):
    sid = call.data.split(":")[1]
    show(call, "Xóa danh mục con và hàng chưa bán của nó?",
         [[button("Xác nhận xóa", f"asubyes:{sid}", "danger")], BACK_ADMIN])


@bot.callback_query_handler(func=admin_only("asubyes"))
def a_sub_yes(call):
    delete_sub(int(call.data.split(":")[1]))
    show(call, "Đã xóa.", [BACK_ADMIN])


@bot.callback_query_handler(func=admin_only("astock"))
def a_stock(call):
    show(call, "Quản lý kho. Chọn danh mục:", category_rows("astcat") + [BACK_ADMIN])


@bot.callback_query_handler(func=admin_only("astcat"))
def a_stock_cat(call):
    show(call, "Chọn danh mục con:", sub_rows(int(call.data.split(":")[1]), "astadd") + [BACK_ADMIN])


@bot.callback_query_handler(func=admin_only("astadd"))
def a_stock_add(call):
    ask(call, "Gửi key hoặc tài khoản|mật khẩu, mỗi dòng 1 sản phẩm (hoặc gửi file .txt):",
        add_stock, int(call.data.split(":")[1]))


# ===== RESET KEY =====
with lock, db:
    db.execute("""CREATE TABLE IF NOT EXISTS resets(id INTEGER PRIMARY KEY, user_id INTEGER,
        key TEXT, status TEXT NOT NULL DEFAULT 'wait')""")


@bot.callback_query_handler(func=lambda c: c.data == "reset_key")
def on_reset(call):
    show(call, "Vui lòng gửi key vô đây để tiến hành reset", [[button("<< Quay lại", "back_home")]])
    bot.register_next_step_handler(call.message, get_reset_key, call.from_user.id)


def get_reset_key(message, user_id):
    key = (message.text or "").strip()
    if key.startswith("/"):
        if key.startswith("/start"):
            start(message)
        return
    if not key or len(key) > 500:
        msg = bot.send_message(message.chat.id, "Key không hợp lệ, vui lòng gửi lại key:",
                               reply_markup=markup([[button("<< Quay lại", "back_home")]]))
        bot.register_next_step_handler(msg, get_reset_key, user_id)
        return
    if query("SELECT 1 FROM resets WHERE user_id=? AND key=? AND status='wait'", (user_id, key)):
        bot.send_message(message.chat.id, "Key này đang chờ xử lý, bạn vui lòng chờ đợi.")
        return
    with lock, db:
        rid = db.execute("INSERT INTO resets(user_id,key) VALUES(?,?)", (user_id, key)).lastrowid
    bot.send_message(message.chat.id, "Đang kết nối đến server , trong lúc này bạn vui lòng chờ đợi")
    try:
        bot.send_message(ADMIN_ID, f"Yêu cầu reset key #{rid}\nUser: {user_id}\nKey: {key}",
                         reply_markup=markup([[button("Đã reset", f"rok:{rid}", "success"),
                                               button("Key không tồn tại", f"rno:{rid}", "danger")]]))
    except Exception as e:
        print("Không gửi được admin:", e)
        with lock, db:
            db.execute("DELETE FROM resets WHERE id=?", (rid,))
        bot.send_message(message.chat.id, "Lỗi gửi yêu cầu, vui lòng thử lại sau.")


def finish_reset(rid, status):
    with lock, db:
        if db.execute("UPDATE resets SET status=? WHERE id=? AND status='wait'", (status, rid)).rowcount == 0:
            return None
        return db.execute("SELECT user_id,key FROM resets WHERE id=?", (rid,)).fetchone()


@bot.callback_query_handler(func=lambda c: c.data.startswith(("rok:", "rno:")))
def on_reset_review(call):
    if call.from_user.id != ADMIN_ID:
        bot.answer_callback_query(call.id, "Không có quyền")
        return
    action, rid = call.data.split(":")
    row = finish_reset(int(rid), "ok" if action == "rok" else "no")
    if not row:
        bot.answer_callback_query(call.id, "Yêu cầu đã xử lý")
        return
    uid, key = row
    result = f"Key đã được reset: {key}" if action == "rok" else f"Key không tồn tại: {key}"
    bot.answer_callback_query(call.id, "Xong")
    bot.edit_message_text(f"{result}\nUser: {uid}", call.message.chat.id, call.message.message_id)
    notify(uid, result)


# ===== TẢI PHẦN MỀM =====
APK_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "AutoTask-v2_7_7-fast.apk")
apk_id = None  # file_id Telegram, để lần sau gửi nhanh, không phải tải lên lại


@bot.callback_query_handler(func=lambda c: c.data == "download")
def on_download(call):
    global apk_id
    bot.answer_callback_query(call.id, "Đang gửi file...")
    chat_id = call.message.chat.id
    try:
        if apk_id:
            bot.send_document(chat_id, apk_id)
        else:
            with open(APK_FILE, "rb") as f:
                apk_id = bot.send_document(chat_id, f, timeout=120).document.file_id
    except Exception as e:
        print("Lỗi gửi file:", e)
        bot.send_message(chat_id, "Không gửi được file, vui lòng thử lại hoặc liên hệ @aonrq")


# ===== BAN / UNBAN =====
def reject_all(user_id):
    with lock, db:
        return db.execute("UPDATE zlp SET status='no' WHERE user_id=? AND status IN ('new','wait')",
                          (user_id,)).rowcount

with lock, db:
    db.execute("CREATE TABLE IF NOT EXISTS bans(user_id INTEGER PRIMARY KEY, reason TEXT)")


def ban_reason(user_id):
    r = query("SELECT reason FROM bans WHERE user_id=?", (user_id,))
    return r[0][0] if r else None


def do_ban(text):
    p = text.split(maxsplit=1)
    if len(p) < 2 or not p[0].isdecimal() or len(p[1]) > 200:
        return "Mẫu: USER_ID lý do (tối đa 200 ký tự)"
    if int(p[0]) == ADMIN_ID:
        return "Không thể ban admin."
    with lock, db:
        db.execute("INSERT OR REPLACE INTO bans VALUES(?,?)", (int(p[0]), p[1]))
    n = reject_all(int(p[0]))
    return f"Đã ban {p[0]}. Lý do: {p[1]}\nĐã hủy {n} đơn ZaloPay đang chờ."


def do_unban(text):
    if not text.strip().isdecimal():
        return "Mẫu: USER_ID"
    with lock, db:
        n = db.execute("DELETE FROM bans WHERE user_id=?", (int(text),)).rowcount
    return f"Đã unban {text.strip()}." if n else "User này không bị ban."


@bot.message_handler(commands=["ban", "unban"], func=lambda m: m.from_user.id == ADMIN_ID)
def ban_command(message):
    p = message.text.split(maxsplit=1)
    arg = p[1] if len(p) > 1 else ""
    func = do_unban if p[0].startswith("/unban") else do_ban
    bot.send_message(message.chat.id, func(arg))


@bot.callback_query_handler(func=admin_only("aban"))
def a_ban(call):
    ask(call, "Nhập: USER_ID lý do\nVí dụ: 123456789 kid", do_ban)


@bot.callback_query_handler(func=admin_only("aunban"))
def a_unban(call):
    ask(call, "Nhập USER_ID cần unban:", do_unban)


# Chặn trước mọi handler (lệnh, nút bấm, bước nhập liệu)
process_updates = bot.process_new_updates


def filter_banned(updates):
    allowed = []
    for u in updates:
        event = u.message or u.callback_query
        reason = ban_reason(event.from_user.id) if event else None
        if reason is None:
            allowed.append(u)
            continue
        bot.last_update_id = max(bot.last_update_id, u.update_id)
        try:
            if u.callback_query:
                bot.answer_callback_query(event.id, reason, show_alert=True)
            else:
                bot.clear_step_handler_by_chat_id(event.chat.id)
                bot.send_message(event.chat.id, reason)
        except Exception as e:
            print("Lỗi báo ban:", e)
    if allowed:
        process_updates(allowed)


bot.process_new_updates = filter_banned


def manage_balance(text):
    p = text.split()
    if len(p) not in (1, 2) or not p[0].isdecimal() or len(p[0]) > 15:
        return "Mẫu: USER_ID hoặc USER_ID +50000 hoặc USER_ID -20000"
    uid = int(p[0])
    if len(p) == 1:
        return f"User {uid}\nSố dư: {balance(uid):,}đ"
    amount = p[1].replace(".", "").replace(",", "")
    if amount[:1] not in ("+", "-") or not amount[1:].isdecimal() or not 0 < int(amount[1:]) <= 1_000_000_000:
        return "Số tiền phải có dấu + hoặc -, tối đa 1,000,000,000đ."
    delta = int(amount)
    with lock, db:
        db.execute("INSERT OR IGNORE INTO users(id) VALUES(?)", (uid,))
        changed = db.execute("UPDATE users SET balance=balance+? WHERE id=? AND balance+?>=0",
                             (delta, uid, delta)).rowcount
    if not changed:
        return f"Không đủ số dư để trừ. User {uid} đang có {balance(uid):,}đ"
    result = f"Số dư của bạn được {'cộng' if delta > 0 else 'trừ'} {abs(delta):,}đ\nSố dư hiện tại: {balance(uid):,}đ"
    try:
        bot.send_message(uid, result)
        note = "Đã báo cho user."
    except Exception as e:
        print("Không gửi được tin:", e)
        note = "Không gửi được tin cho user."
    return f"Đã cập nhật user {uid}: {delta:+,}đ\nSố dư mới: {balance(uid):,}đ\n{note}"


@bot.callback_query_handler(func=admin_only("abal"))
def a_balance(call):
    ask(call, "Xem số dư: USER_ID\nCộng tiền: USER_ID +50000\nTrừ tiền: USER_ID -20000", manage_balance)


threading.Thread(target=scanner, daemon=True).start()
bot.infinity_polling()
