(() => {
'use strict';
const CONFIG = {
resumeOtherTask: true,
otherTaskPattern: /^Bạn đang làm một nhiệm vụ khác/i,
openOtherTaskButtonPattern: /^Mở nhiệm vụ đó$/i,
otherTaskDebounceMs: 1000,
otherTaskMaxClicks: 8,
otherTaskWindowMs: 600000,
titlePattern: /^Theo dõi trên Instagram/i,
startPattern: /^Bắt đầu/i,
linkCardPattern: /Mở trang cá nhân/i,
linkUrlPattern: /^(https?:\/\/)?(www\.)?instagram\.com\/\S+/i,
verifyPattern: /^Kiểm tra lượt theo dõi/i,
nextPattern: /^Nhiệm vụ tiếp theo/i,
soldOutPattern: /^Đã hết chỗ/i,
maxSoldOutStreak: 40,
autoNext: true,
fallbackTopTask: true,
nextTimeoutMs: 20000,
autoRun: true,
autoStart: true,
autoOpenLink: true,
autoVerify: true,
waitTimeoutMs: 15000,
startTimeoutMs: 25000,
linkTimeoutMs: 10000,
verifyTimeoutMs: 10000,
followPattern: /^Theo dõi$/,
followingPattern: /^(Đang theo dõi|Đã theo dõi|Đã yêu cầu|Đã gửi yêu cầu|Following|Requested)$/,
messagePattern: /^Nhắn tin$/,
autoFollow: true,
autoReturn: true,
followTimeoutMs: 15000,
resultTimeoutMs: 12000,
returnDelayMs: 2000,
returnEvenIfUnconfirmed: true,
backFallbackMs: 1500,
authWaitMs: 5000,
authRetryMs: 300,
fallbackTokenTtlMs: 60000,
reloadOnAlreadyClaimed: true,
alreadyClaimedPattern: /^Bạn đã nhận nhiệm vụ này rồi/i,
alreadyClaimedDebounceMs: 1500,
alreadyClaimedMaxReloads: 5,
alreadyClaimedWindowMs: 600000,
retryOnStartError: true,
startErrorPattern: /^Không thể bắt đầu nhiệm vụ/i,
retryButtonPattern: /^Thử lại$/i,
startErrorDebounceMs: 1000,
startErrorMaxRetries: 8,
startErrorWindowMs: 600000,
openInNewTab: true,
keepPresence: true,
noReloadAfterReturnMs: 15000,
pendingTtlMs: 180000,
stepDelayMs: 300,
};
const VERIFY_KEY = 'pendingVerify';
const RETURN_KEY = 'pendingReturn';
const RELOAD_KEY = 'claimedReloads';
const RETRY_KEY = 'startErrorRetries';
const OTHER_TASK_KEY = 'otherTaskClicks';
const STATS_KEY = 'panelStats';
const POS_KEY = 'panelPos';
const LIC_KEY = 'licenseKey';
const LIC_STATE = 'licenseState';
const COOKIE_KEY = 'challengeCookie';
const MSG_READY = 'PR_AUTO_READY';
const MSG_AUTH = 'PR_AUTO_AUTHORIZE';
const MSG_DONE = 'PR_AUTO_DONE';
const AUTH_HASH_KEY = '__prauto';
let bc = null;
try {
bc = new BroadcastChannel('pr_social_wrench_v1');
} catch (e) {
bc = null;
}
const store = {
get(key, def) {
try {
const raw = localStorage.getItem(key);
if (raw === null || raw === undefined) return def;
return JSON.parse(raw);
} catch (e) {
return def;
}
},
set(key, value) {
try {
localStorage.setItem(key, JSON.stringify(value));
} catch (e) {}
try {
if (bc) bc.postMessage({ key, value });
} catch (e) {}
},
del(key) {
try {
localStorage.removeItem(key);
} catch (e) {}
try {
if (bc) bc.postMessage({ key, value: null, deleted: true });
} catch (e) {}
},
};
const watchers = {};
const watch = (key, cb) => {
(watchers[key] = watchers[key] || []).push(cb);
};
window.addEventListener('storage', (e) => {
if (e.key && watchers[e.key]) {
const v = store.get(e.key, null);
watchers[e.key].forEach((cb) => cb(v));
}
});
if (bc) {
bc.addEventListener('message', (e) => {
const data = e.data || {};
if (data.key && watchers[data.key]) {
const v = data.deleted ? null : store.get(data.key, null);
watchers[data.key].forEach((cb) => cb(v));
}
});
}
const readStats = () =>
Object.assign({ done: 0, errors: 0, lastError: '', status: 'Sẵn sàng' }, store.get(STATS_KEY, {}) || {});
let renderPanel = () => {};
const patchStats = (fn) => {
const st = readStats();
fn(st);
store.set(STATS_KEY, st);
renderPanel(st);
};
const setStatus = (text) => patchStats((st) => { st.status = text; });
const reportError = (text) =>
patchStats((st) => {
st.errors += 1;
st.lastError = String(text).slice(0, 80);
});
const markDone = () => patchStats((st) => { st.done += 1; });
const dbg = (...args) => console.log(...args);
const LICENSE = {
apiUrl: 'https://moewlovercloud.unaux.com/api/verify.php',
apiKey: 'ak_e7b20f29c4025b2a126c575ca70322fd',
secretKey: 'sk_bf83e17dddd6bdc8f01b33a1e7f92980ced4ce91c78988e6',
timeoutMs: 15000,
recheckMs: 10 * 60 * 1000,
tickMs: 30000,
};
const licenseHooks = { onActive: () => {} };
let renderLicense = () => {};
const licensed = () => {
const st = store.get(LIC_STATE, null);
return !!(st && st.ok === true && Number.isFinite(st.expiresLocal) && Date.now() < st.expiresLocal);
};
const fmtRemaining = (ms) => {
const h = Math.floor(ms / 3600000);
const m = Math.floor((ms % 3600000) / 60000);
return h + ' giờ ' + m + ' phút';
};
const licenseText = () => {
const st = store.get(LIC_STATE, null);
if (licensed()) return 'Còn ' + fmtRemaining(st.expiresLocal - Date.now());
if (!store.get(LIC_KEY, '')) return 'Chưa nhập key';
if (!st) return 'Chưa kiểm tra key';
if (st.ok) return 'Key đã hết hạn';
return (st.message || st.code || 'Key không hợp lệ') + (st.note ? ' · ' + st.note : '');
};
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const hmacHex = async (secret, message) => {
const enc = new TextEncoder();
const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
return hex(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(message))));
};
const sameText = (a, b) => {
if (a.length !== b.length) return false;
let diff = 0;
for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
return diff === 0;
};
const deviceIdFor = async (key) => {
const full = await hmacHex(key, 'pr-social-wrench-device-id');
return 'dv_' + full.slice(0, 32);
};
const postForm = (fields, cookie) => new Promise((resolve, reject) => {
const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
if (cookie) headers['Cookie'] = cookie;
let done = false;
const timer = setTimeout(() => {
if (done) return;
done = true;
reject(new Error('Hết thời gian chờ server'));
}, LICENSE.timeoutMs);
GM_xmlhttpRequest({
method: 'POST',
url: LICENSE.apiUrl,
headers,
data: new URLSearchParams(fields).toString(),
onload: (r) => {
if (done) return;
done = true;
clearTimeout(timer);
resolve({ status: r.status, responseText: r.responseText });
},
onerror: () => {
if (done) return;
done = true;
clearTimeout(timer);
reject(new Error('Lỗi mạng'));
},
ontimeout: () => {
if (done) return;
done = true;
clearTimeout(timer);
reject(new Error('Hết thời gian chờ server'));
},
});
});
const isChallenge = (text) => /slowAES\.decrypt|toNumbers\(/.test(String(text));
const hexToBytes = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
const solveChallenge = async (html) => {
const m = String(html).match(
/a\s*=\s*toNumbers\("([0-9a-f]+)"\)\s*,\s*b\s*=\s*toNumbers\("([0-9a-f]+)"\)\s*,\s*c\s*=\s*toNumbers\("([0-9a-f]+)"\)/i
);
if (!m || m.slice(1).some((x) => x.length !== 32)) {
dbg('[key] trang chặn có định dạng lạ, 400 ký tự đầu:', String(html).slice(0, 400));
return null;
}
const [keyB, ivB, ct] = m.slice(1).map(hexToBytes);
const k = await crypto.subtle.importKey('raw', keyB, { name: 'AES-CBC' }, false, ['encrypt', 'decrypt']);
const padBlock = ct.map((b) => b ^ 0x10);
const enc = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, k, padBlock));
const full = new Uint8Array(32);
full.set(ct, 0);
full.set(enc.slice(0, 16), 16);
const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: ivB }, k, full));
if (plain.length !== 16) return null;
const name = (String(html).match(/document\.cookie\s*=\s*"([A-Za-z0-9_]+)=/) || [])[1] || '__test';
return name + '=' + hex(plain);
};
const postWithChallenge = async (fields) => {
let res = await postForm(fields);
if (isChallenge(res.responseText)) {
const cookie = await solveChallenge(res.responseText);
if (!cookie) throw new Error('Không giải được trang chặn của hosting (định dạng lạ)');
store.set(COOKIE_KEY, cookie);
res = await postForm(fields, cookie);
if (isChallenge(res.responseText)) throw new Error('Đã gửi Cookie giải mã nhưng hosting vẫn chặn');
}
return res;
};
const verifyKey = async (key) => {
const device = await deviceIdFor(key);
const nonce = randomHex(16);
let res;
try {
res = await postWithChallenge({ api_key: LICENSE.apiKey, key, device, nonce });
} catch (e) {
return { kind: 'network', message: e.message };
}
let d = null;
try {
d = JSON.parse(res.responseText);
} catch (e) {}
if (!d || typeof d !== 'object') {
dbg('[key] phản hồi không phải JSON, HTTP ' + res.status + ':', String(res.responseText).slice(0, 200));
return { kind: 'network', message: 'Phản hồi không phải JSON (HTTP ' + res.status + ')' };
}
if (d.code === 'RATE_LIMITED') return { kind: 'network', message: d.message || 'Gọi quá nhiều lần' };
if (d.success !== true) return { kind: 'denied', code: String(d.code || 'ERROR'), message: String(d.message || '') };
const toSign = [nonce, key, device, 1, d.code || '', d.expires_at || 0, d.server_time || 0].join('|');
const expect = await hmacHex(LICENSE.secretKey, toSign);
if (d.code !== 'OK' || !sameText(expect, String(d.signature || '').toLowerCase())) {
return { kind: 'bad', code: 'BAD_SIGNATURE', message: 'Phản hồi không hợp lệ (sai chữ ký)' };
}
const remainingSec = Number(d.expires_at) - Number(d.server_time);
if (!Number.isFinite(remainingSec) || remainingSec <= 0) {
return { kind: 'bad', code: 'BAD_EXPIRY', message: 'Phản hồi không có hạn hợp lệ' };
}
return { kind: 'ok', remainingSec };
};
let lastLicensed = licensed();
const syncLicense = () => {
renderLicense();
const now = licensed();
if (now && !lastLicensed) licenseHooks.onActive();
lastLicensed = now;
};
let checking = false;
const checkLicense = async (key) => {
if (checking) return;
checking = true;
try {
const r = await verifyKey(key);
const prev = store.get(LIC_STATE, null) || {};
const now = Date.now();
if (r.kind === 'ok') {
store.set(LIC_STATE, { ok: true, code: 'OK', message: '', expiresLocal: now + r.remainingSec * 1000, checkedAt: now });
} else if (r.kind === 'network') {
store.set(LIC_STATE, { ...prev, note: r.message, checkedAt: now });
} else {
store.set(LIC_STATE, { ok: false, code: r.code, message: r.message, expiresLocal: 0, checkedAt: now });
}
dbg('[key] kết quả:', r.kind, r.code || '', r.message || '');
} finally {
checking = false;
syncLicense();
}
};
const activateKey = async (key) => {
if (store.get(LIC_KEY, '') !== key) store.del(LIC_STATE);
store.set(LIC_KEY, key);
await checkLicense(key);
};
const licenseTick = () => {
const key = store.get(LIC_KEY, '');
if (!key) return syncLicense();
const st = store.get(LIC_STATE, null);
const now = Date.now();
const stale = !st || !st.checkedAt || now - st.checkedAt >= LICENSE.recheckMs || (st.ok && now >= st.expiresLocal);
if (stale) checkLicense(key);
else syncLicense();
};
const startLicense = () => {
watch(LIC_STATE, () => syncLicense());
licenseTick();
setInterval(licenseTick, LICENSE.tickMs);
};
const mountPanel = () => {
const BLUE_DARK = '#0a2a66';
const BLUE_MID = '#1457d6';
const BLUE_LIGHT = '#9cc7ff';
let box = null;
let valueEls = {};
const build = () => {
box = document.createElement('div');
box.id = 'pr-auto-panel';
box.style.cssText =
'position:fixed;z-index:2147483646;width:min(280px,86vw);box-sizing:border-box;' +
'border-radius:14px;overflow:hidden;font:12px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;' +
'color:#fff;background:linear-gradient(160deg,' + BLUE_DARK + ' 0%,' + BLUE_MID + ' 100%);' +
'border:1px solid rgba(156,199,255,.55);box-shadow:0 8px 24px rgba(5,25,80,.55);';
const head = document.createElement('div');
head.style.cssText =
'display:flex;align-items:center;justify-content:space-between;padding:9px 12px;cursor:grab;' +
'touch-action:none;user-select:none;-webkit-user-select:none;background:rgba(255,255,255,.08);' +
'border-bottom:1px solid rgba(156,199,255,.35);';
const title = document.createElement('div');
title.textContent = 'AUTO PR SOCIAL IG';
title.style.cssText = 'font-weight:700;letter-spacing:.08em;font-size:12px;';
const reset = document.createElement('div');
reset.textContent = '⟲';
reset.title = 'Đặt lại bộ đếm';
reset.style.cssText = 'font-size:16px;padding:0 4px;cursor:pointer;color:' + BLUE_LIGHT + ';';
reset.addEventListener('pointerdown', (e) => e.stopPropagation());
reset.addEventListener('click', () => {
store.set(STATS_KEY, { done: 0, errors: 0, lastError: '', status: 'Đã đặt lại' });
renderPanel(readStats());
});
head.append(title, reset);
const body = document.createElement('div');
body.style.cssText = 'padding:10px 12px 12px;display:grid;gap:7px;';
const rows = [
['task', 'NHIỆM VỤ'],
['done', 'ĐÃ HOÀN THÀNH'],
['error', 'LỖI'],
['status', 'TRẠNG THÁI'],
['lic', 'KEY'],
];
valueEls = {};
for (const [key, label] of rows) {
const row = document.createElement('div');
const l = document.createElement('div');
l.textContent = label;
l.style.cssText = 'font-size:10px;letter-spacing:.1em;color:' + BLUE_LIGHT + ';font-weight:600;';
const v = document.createElement('div');
v.style.cssText = 'font-size:13px;font-weight:600;word-break:break-word;';
valueEls[key] = v;
row.append(l, v);
body.append(row);
}
const keyRow = document.createElement('div');
keyRow.style.cssText = 'display:flex;gap:6px;';
const keyInput = document.createElement('input');
keyInput.type = 'text';
keyInput.placeholder = 'Nhập key';
keyInput.autocomplete = 'off';
keyInput.spellcheck = false;
keyInput.value = store.get(LIC_KEY, '');
keyInput.style.cssText =
'flex:1;min-width:0;box-sizing:border-box;padding:6px 8px;border-radius:8px;' +
'border:1px solid rgba(156,199,255,.55);background:rgba(0,0,0,.25);color:#fff;font:12px system-ui,sans-serif;';
for (const ev of ['keydown', 'keyup', 'keypress']) keyInput.addEventListener(ev, (e) => e.stopPropagation());
const keyBtn = document.createElement('button');
keyBtn.textContent = 'Kích hoạt';
keyBtn.style.cssText =
'padding:6px 10px;border:0;border-radius:8px;background:' + BLUE_LIGHT + ';color:' + BLUE_DARK +
';font:700 12px system-ui,sans-serif;cursor:pointer;';
keyInput.addEventListener('keydown', (e) => {
if (e.key === 'Enter') keyBtn.click();
});
keyBtn.addEventListener('click', async () => {
const k = keyInput.value.trim();
if (!/^[A-Za-z0-9_-]{4,64}$/.test(k)) {
valueEls.lic.textContent = 'Key phải 4–64 ký tự: chữ, số, - hoặc _';
valueEls.lic.style.color = '#ffd27a';
return;
}
keyBtn.disabled = true;
valueEls.lic.textContent = 'Đang kiểm tra key...';
valueEls.lic.style.color = '#fff';
await activateKey(k);
keyBtn.disabled = false;
});
keyRow.append(keyInput, keyBtn);
body.append(keyRow);
box.append(head, body);
let drag = null;
head.addEventListener('pointerdown', (e) => {
const r = box.getBoundingClientRect();
drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
head.setPointerCapture(e.pointerId);
head.style.cursor = 'grabbing';
});
head.addEventListener('pointermove', (e) => {
if (!drag) return;
place(e.clientX - drag.dx, e.clientY - drag.dy);
});
const endDrag = () => {
if (!drag) return;
drag = null;
head.style.cursor = 'grab';
const r = box.getBoundingClientRect();
store.set(POS_KEY, { x: r.left, y: r.top });
};
head.addEventListener('pointerup', endDrag);
head.addEventListener('pointercancel', endDrag);
};
const place = (x, y) => {
const r = box.getBoundingClientRect();
const nx = Math.min(Math.max(0, x), Math.max(0, innerWidth - r.width));
const ny = Math.min(Math.max(0, y), Math.max(0, innerHeight - r.height));
box.style.left = nx + 'px';
box.style.top = ny + 'px';
};
renderLicense = () => {
if (!box || !valueEls.lic) return;
valueEls.lic.textContent = licenseText();
valueEls.lic.style.color = licensed() ? '#9dffb0' : '#ffd27a';
};
renderPanel = (st) => {
if (!box) return;
valueEls.task.textContent = '#' + (st.done + 1);
valueEls.done.textContent = String(st.done);
valueEls.error.textContent = st.errors > 0 ? st.errors + ' · ' + st.lastError : '0';
valueEls.error.style.color = st.errors > 0 ? '#ffd27a' : '#fff';
valueEls.status.textContent = st.status;
};
const ensure = () => {
if (!document.body) return;
if (!box) build();
if (!box.isConnected) {
document.body.appendChild(box);
const saved = store.get(POS_KEY, null);
place(saved ? saved.x : 8, saved ? saved.y : 64);
renderPanel(readStats());
renderLicense();
}
};
ensure();
setInterval(ensure, 1500);
window.addEventListener('resize', () => {
if (box && box.isConnected) {
const r = box.getBoundingClientRect();
place(r.left, r.top);
}
});
watch(STATS_KEY, (value) => {
if (value) renderPanel(value);
});
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hiddenGetter = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden').get;
const isHidden = () => hiddenGetter.call(document);
const isVisible = (el) =>
el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const isDisabled = (el) =>
el.disabled === true || el.getAttribute('aria-disabled') === 'true';
const leafText = (el) => (el.textContent || '').normalize('NFC').trim();
const flat = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();
const isLeaf = (el) => el.children.length === 0;
const readFlag = (key) => {
const v = store.get(key, null);
if (!v) return null;
if (!v.ts || Date.now() - v.ts > CONFIG.pendingTtlMs) {
store.del(key);
return null;
}
return v;
};
const waitFor = (find, timeoutMs, label) =>
new Promise((resolve) => {
const began = Date.now();
let finished = false;
let observer;
let timer;
const done = (result) => {
if (finished) return;
finished = true;
clearInterval(timer);
observer.disconnect();
resolve(result);
};
const check = () => {
const result = find();
if (result) done(result);
else if (Date.now() - began > timeoutMs) {
dbg('[pr.social] không thấy ' + label + ' sau ' + timeoutMs + ' ms');
reportError('Không thấy ' + label);
done(null);
}
};
observer = new MutationObserver(check);
timer = setInterval(check, 250);
observer.observe(document.body, { childList: true, subtree: true, characterData: true });
check();
});
const runPrSocial = () => {
const isTitle = (el) => isLeaf(el) && CONFIG.titlePattern.test(leafText(el));
const findTitles = () => [...document.querySelectorAll('body *')].filter(isTitle);
const countTitlesIn = (root) => [...root.querySelectorAll('*')].filter(isTitle).length;
const rowOf = (title) => {
let row = title;
while (row.parentElement && row.parentElement !== document.body) {
if (countTitlesIn(row.parentElement) !== 1) break;
row = row.parentElement;
}
return row;
};
const clickTopTask = () => {
const titles = findTitles();
if (titles.length === 0) return false;
const row = rowOf(titles[0]);
dbg('[pr.social] bấm dòng trên cùng:', flat(row.innerText));
setStatus('Đang chọn nhiệm vụ trên cùng');
row.click();
return true;
};
const findStartButton = () => {
const leaf = [...document.querySelectorAll('body *')].find(
(el) => isLeaf(el) && CONFIG.startPattern.test(leafText(el)) && isVisible(el)
);
if (!leaf) return null;
const btn = leaf.closest('button,[role="button"],a') || leaf;
if (/^Bắt đầu\s+sau/i.test(flat(btn.textContent || ''))) return null;
return isDisabled(btn) ? null : btn;
};
let lastLinkCard = null;
let lastUrlText = '';
const findOpenLinkButton = () => {
const urlEl = [...document.querySelectorAll('body *')].find(
(el) => isLeaf(el) && CONFIG.linkUrlPattern.test(leafText(el)) && isVisible(el)
);
if (!urlEl) return null;
lastUrlText = leafText(urlEl);
let card = urlEl;
while (card.parentElement && card.parentElement !== document.body) {
card = card.parentElement;
if (CONFIG.linkCardPattern.test(card.textContent || '')) break;
}
if (!CONFIG.linkCardPattern.test(card.textContent || '')) return null;
lastLinkCard = card;
const clickable = [...card.querySelectorAll('a[href],button,[role="button"]')].filter(
(el) => isVisible(el) && !isDisabled(el)
);
const anchor = clickable.find((el) => el.tagName === 'A' && /instagram\.com/i.test(el.href));
if (anchor) return anchor;
const iconOnly = clickable.filter((el) => flat(el.innerText || '') === '');
if (iconOnly.length === 0) return null;
return iconOnly.reduce((a, b) =>
b.getBoundingClientRect().width > a.getBoundingClientRect().width ? b : a
);
};
const armReturn = () => {
store.set(RETURN_KEY, { ts: Date.now() });
};
let igTab = null;
const closeIgTab = () => {
if (!igTab) return;
const t = igTab;
igTab = null;
try {
if (!t.closed) t.close();
} catch (e) {
dbg('[pr.social] không đóng được tab Instagram:', e && e.message);
}
};
window.addEventListener('message', (e) => {
if (!igTab || e.source !== igTab) return;
const data = e.data || {};
if (data.type === MSG_READY) {
igTab.postMessage({ type: MSG_AUTH, ts: Date.now(), key: store.get(LIC_KEY, '') }, '*');
} else if (data.type === MSG_DONE) {
store.set(VERIFY_KEY, { ts: Date.now() });
runVerify();
closeIgTab();
}
});
let running = false;
let soldOutStreak = 0;
const soldOutVisible = () =>
[...document.querySelectorAll('body *')].some(
(el) => isLeaf(el) && CONFIG.soldOutPattern.test(leafText(el)) && isVisible(el)
);
const soldOutWithNext = () => (soldOutVisible() && findNextButton() ? { kind: 'soldout' } : null);
const continueFlow = async () => {
let again = false;
try {
if (!CONFIG.autoStart) return;
setStatus('Chờ nút Bắt đầu (qua đếm ngược nếu có)');
const first = await waitFor(
() => {
const b = findStartButton();
return b ? { kind: 'start', el: b } : soldOutWithNext();
},
CONFIG.startTimeoutMs,
'nút Bắt đầu'
);
if (!first) return;
let outcome = first;
if (first.kind === 'start') {
await sleep(CONFIG.stepDelayMs);
dbg('[pr.social] bấm Bắt đầu:', flat(first.el.innerText || ''));
first.el.click();
setStatus('Đã bấm Bắt đầu, chờ nút mở link');
if (!CONFIG.autoOpenLink) return;
outcome = await waitFor(
() => {
const l = findOpenLinkButton();
return l ? { kind: 'link', el: l } : soldOutWithNext();
},
CONFIG.linkTimeoutMs,
'nút mở link'
);
if (!outcome) {
if (lastLinkCard) {
dbg(
'[pr.social] thấy khối link nhưng không chọn được nút. HTML khối này:',
lastLinkCard.outerHTML.slice(0, 3000)
);
}
return;
}
}
if (outcome.kind === 'soldout') {
soldOutStreak += 1;
dbg('[pr.social] Đã hết chỗ (lần ' + soldOutStreak + '), bấm Nhiệm vụ tiếp theo');
setStatus('Nhiệm vụ hết chỗ, đang đổi nhiệm vụ khác');
if (soldOutStreak > CONFIG.maxSoldOutStreak) {
dbg('[pr.social] hết chỗ liên tiếp quá nhiều lần, dừng');
reportError('Hết chỗ liên tiếp ' + CONFIG.maxSoldOutStreak + ' lần, đã dừng');
return;
}
const nextBtn = findNextButton();
if (nextBtn && (await clickNextUntilGone(nextBtn))) again = true;
return;
}
soldOutStreak = 0;
await sleep(CONFIG.stepDelayMs);
armReturn();
const igHref = outcome.el.tagName === 'A' ? outcome.el.href : '';
if (CONFIG.openInNewTab && igHref) {
dbg('[pr.social] mở Instagram bằng tab mới, giữ nguyên tab pr.social:', igHref);
igTab = window.open(igHref, '_blank');
}
if (igTab) {
dbg('[pr.social] đợi Instagram xác nhận qua postMessage');
} else {
const sep = igHref.includes('#') ? '&' : '#';
const fallbackHref = igHref ? igHref + sep + AUTH_HASH_KEY + '=' + Date.now() : '';
dbg('[pr.social] không mở được tab mới, điều hướng tab hiện tại:', fallbackHref || outcome.el.href || '');
if (fallbackHref) location.href = fallbackHref;
else outcome.el.click();
}
} finally {
running = false;
if (again) startCurrent();
}
};
const startCurrent = () => {
if (running || !licensed()) return;
running = true;
continueFlow();
};
const runOnce = () => {
if (!licensed()) return false;
if (running) return true;
if (!clickTopTask()) return false;
running = true;
continueFlow();
return true;
};
const findVerifyButton = () => {
const leaf = [...document.querySelectorAll('body *')].find(
(el) => isLeaf(el) && CONFIG.verifyPattern.test(leafText(el)) && isVisible(el)
);
if (!leaf) return null;
const btn = leaf.closest('button,[role="button"],a') || leaf;
return isDisabled(btn) ? null : btn;
};
const clickableSelector = 'button,[role="button"],a';
const isReady = (el) =>
isVisible(el) && !isDisabled(el) && getComputedStyle(el).pointerEvents !== 'none';
const nextPresent = () =>
[...document.querySelectorAll(clickableSelector)].some(
(el) =>
isVisible(el) &&
CONFIG.nextPattern.test(flat(el.textContent || el.getAttribute('aria-label') || ''))
);
const findNextButton = () => {
const direct = [...document.querySelectorAll(clickableSelector)]
.filter(
(el) =>
isVisible(el) &&
CONFIG.nextPattern.test(flat(el.textContent || el.getAttribute('aria-label') || ''))
)
.sort((x, y) => (x.textContent || '').length - (y.textContent || '').length);
if (direct.length > 0) return isReady(direct[0]) ? direct[0] : null;
const matches = [...document.querySelectorAll('body *')].filter(
(el) =>
el.tagName !== 'SCRIPT' &&
el.tagName !== 'STYLE' &&
isVisible(el) &&
CONFIG.nextPattern.test(flat(el.textContent || ''))
);
const deepest = matches.find((el) => !matches.some((o) => o !== el && el.contains(o)));
if (!deepest) return null;
const btn = deepest.closest(clickableSelector) || deepest;
return isReady(btn) ? btn : null;
};
const pressElement = (el) => {
const rect = el.getBoundingClientRect();
const x = rect.left + rect.width / 2;
const y = rect.top + rect.height / 2;
const hit = document.elementFromPoint(x, y);
const target = hit && el.contains(hit) ? hit : el;
const base = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0 };
const pointer = { ...base, pointerId: 1, pointerType: 'mouse', isPrimary: true, width: 1, height: 1 };
target.dispatchEvent(new PointerEvent('pointerover', pointer));
target.dispatchEvent(new MouseEvent('mouseover', base));
target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
target.dispatchEvent(new MouseEvent('mousedown', { ...base, buttons: 1 }));
if (typeof el.focus === 'function') el.focus({ preventScroll: true });
target.dispatchEvent(new PointerEvent('pointerup', { ...pointer, buttons: 0 }));
target.dispatchEvent(new MouseEvent('mouseup', { ...base, buttons: 0 }));
target.dispatchEvent(new MouseEvent('click', { ...base, buttons: 0, detail: 1 }));
};
const touchElement = (el) => {
const rect = el.getBoundingClientRect();
const x = rect.left + rect.width / 2;
const y = rect.top + rect.height / 2;
const touch = new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY });
const init = { bubbles: true, cancelable: true, composed: true, view: window };
el.dispatchEvent(new TouchEvent('touchstart', { ...init, touches: [touch], targetTouches: [touch], changedTouches: [touch] }));
el.dispatchEvent(new TouchEvent('touchend', { ...init, touches: [], targetTouches: [], changedTouches: [touch] }));
pressElement(el);
};
const NEXT_ATTEMPTS = 3;
const clickNextUntilGone = async (first) => {
let el = first;
for (let attempt = 1; attempt <= NEXT_ATTEMPTS; attempt++) {
await sleep(CONFIG.stepDelayMs);
if (!el || !el.isConnected || !isReady(el)) {
el = await waitFor(findNextButton, 3000, 'nút Nhiệm vụ tiếp theo (sau lần bấm ' + (attempt - 1) + ')');
if (!el) return !nextPresent();
}
dbg(
'[pr.social] bấm Nhiệm vụ tiếp theo, lần ' + attempt + '/' + NEXT_ATTEMPTS + ':',
el.tagName,
flat(el.textContent || '')
);
if (attempt === 1) el.click();
else if (attempt === 3 && typeof Touch === 'function' && typeof TouchEvent === 'function') touchElement(el);
else pressElement(el);
await sleep(400);
let absentSince = 0;
const began = Date.now();
let gone = false;
while (Date.now() - began < 1500) {
if (nextPresent()) absentSince = 0;
else if (!absentSince) absentSince = Date.now();
else if (Date.now() - absentSince >= 500) {
gone = true;
break;
}
await sleep(150);
}
if (gone) {
dbg('[pr.social] đã sang nhiệm vụ tiếp theo');
return true;
}
dbg('[pr.social] nút Nhiệm vụ tiếp theo vẫn còn sau lần bấm ' + attempt);
el = findNextButton();
}
return false;
};
let verifying = false;
const runVerify = async () => {
if (!CONFIG.autoVerify || verifying || !licensed()) return;
const hasVerify = !!readFlag(VERIFY_KEY);
const hasReturn = !!readFlag(RETURN_KEY);
if (!hasVerify && !hasReturn) return;
dbg('[pr.social] quay lại, cờ kiểm tra:', hasVerify, 'cờ trở về:', hasReturn);
setStatus('Đã quay lại pr.social, chờ nút Kiểm tra');
verifying = true;
let began = Date.now();
const limit = CONFIG.verifyTimeoutMs + CONFIG.nextTimeoutMs;
let verifyClicked = false;
let lastBeat = 0;
let next = null;
while (Date.now() - began < limit) {
const verifyFlag = !verifyClicked && !!readFlag(VERIFY_KEY);
if (isHidden() && !verifyFlag && !verifyClicked) {
began = Date.now();
await sleep(500);
continue;
}
if (Date.now() - lastBeat > 2000) {
lastBeat = Date.now();
dbg('chờ: hidden=' + isHidden() + ' next=' + !!findNextButton() + ' nextHien=' + nextPresent() + ' kiemtra=' + !!findVerifyButton() + ' daBamKT=' + verifyClicked + ' coCoKT=' + !!readFlag(VERIFY_KEY));
}
const verifyPending = verifyClicked && !!findVerifyButton();
next = CONFIG.autoNext && !verifyPending ? findNextButton() : null;
if (next) break;
if (verifyFlag) {
const v = findVerifyButton();
if (v) {
store.del(VERIFY_KEY);
await sleep(CONFIG.stepDelayMs);
dbg('[pr.social] bấm Kiểm tra:', flat(v.innerText || ''));
setStatus('Đã bấm Kiểm tra, chờ Nhiệm vụ tiếp theo');
v.click();
verifyClicked = true;
await sleep(800);
continue;
}
}
await sleep(250);
}
if (!next) {
verifying = false;
reportError('Không thấy nút Kiểm tra hoặc Nhiệm vụ tiếp theo');
dbg(
'[pr.social] không thấy nút Kiểm tra lẫn nút Nhiệm vụ tiếp theo. Các nút đang hiện:',
[...document.querySelectorAll(clickableSelector)]
.filter(isVisible)
.map((el) => flat(el.textContent || '') || el.getAttribute('aria-label') || '(không chữ)')
);
return;
}
store.del(RETURN_KEY);
setStatus('Đang bấm Nhiệm vụ tiếp theo');
if (!verifyClicked) dbg('[pr.social] không có nút Kiểm tra, đã ở bước duyệt: bấm thẳng Nhiệm vụ tiếp theo');
const ok = await clickNextUntilGone(next);
if (ok) {
verifying = false;
markDone();
store.del(RELOAD_KEY);
store.del(RETRY_KEY);
store.del(OTHER_TASK_KEY);
setStatus('Hoàn thành, chờ nhiệm vụ mới (đếm ngược)');
dbg('[pr.social] chờ nút Bắt đầu của nhiệm vụ mới (qua đếm ngược)');
startCurrent();
return;
}
dbg('[pr.social] bấm Nhiệm vụ tiếp theo ' + NEXT_ATTEMPTS + ' lần mà nút vẫn còn. HTML nút:', (findNextButton() || next).outerHTML.slice(0, 1500));
if (!CONFIG.fallbackTopTask) return;
reportError('Nút Nhiệm vụ tiếp theo không phản hồi');
dbg('[pr.social] nút không phản hồi: chọn thẳng nhiệm vụ trên cùng trong danh sách');
runOnce();
};
let lastReturnAt = 0;
window.addEventListener('pageshow', () => {
lastReturnAt = Date.now();
runVerify();
});
window.addEventListener(
'visibilitychange',
() => {
if (!isHidden()) {
lastReturnAt = Date.now();
runVerify();
}
},
true
);
watch(VERIFY_KEY, (value) => {
if (value) {
runVerify();
setTimeout(closeIgTab, CONFIG.returnDelayMs + 800);
}
});
const addButton = () => {
if (document.getElementById('pr-top-task-btn')) return;
const b = document.createElement('button');
b.id = 'pr-top-task-btn';
b.textContent = 'Chọn nhiệm vụ trên cùng';
b.style.cssText =
'position:fixed;right:12px;bottom:96px;z-index:2147483647;padding:10px 14px;' +
'border:0;border-radius:12px;background:#e8501a;color:#fff;font:600 14px sans-serif;';
b.addEventListener('click', () => {
if (!licensed()) alert('Cần nhập key hợp lệ trong bảng điều khiển');
else if (!runOnce()) alert('Chưa thấy nhiệm vụ nào');
});
document.body.appendChild(b);
};
const findRetryButton = () => {
const leaf = [...document.querySelectorAll('body *')].find(
(el) => isLeaf(el) && CONFIG.retryButtonPattern.test(leafText(el)) && isVisible(el)
);
if (!leaf) return null;
const btn = leaf.closest('button,[role="button"],a') || leaf;
return isDisabled(btn) ? null : btn;
};
const startErrorVisible = () =>
[...document.querySelectorAll('body *')].some(
(el) => isLeaf(el) && CONFIG.startErrorPattern.test(leafText(el)) && isVisible(el)
);
let startErrSince = 0;
const checkStartError = () => {
if (!CONFIG.retryOnStartError || !licensed()) return;
if (verifying || readFlag(VERIFY_KEY) || readFlag(RETURN_KEY) || igTab) {
startErrSince = 0;
return;
}
const retryBtn = findRetryButton();
if (!startErrorVisible() || !retryBtn) {
startErrSince = 0;
return;
}
if (!startErrSince) {
startErrSince = Date.now();
return;
}
if (Date.now() - startErrSince < CONFIG.startErrorDebounceMs) return;
const saved = store.get(RETRY_KEY, null);
const n =
saved && Number.isFinite(saved.ts) && Date.now() - saved.ts < CONFIG.startErrorWindowMs
? Math.max(0, saved.n | 0)
: 0;
if (n >= CONFIG.startErrorMaxRetries) {
dbg('[pr.social] không thể bắt đầu nhiệm vụ, đã Thử lại ' + n + ' lần vẫn còn, dừng');
reportError('Không thể bắt đầu nhiệm vụ, Thử lại ' + n + ' lần vẫn lỗi');
setStatus('Dừng: Thử lại nhiều lần vẫn báo lỗi mạng');
startErrSince = Date.now();
return;
}
store.set(RETRY_KEY, { n: n + 1, ts: Date.now() });
startErrSince = 0;
dbg('[pr.social] không thể bắt đầu nhiệm vụ, bấm Thử lại, lần ' + (n + 1) + '/' + CONFIG.startErrorMaxRetries);
setStatus('Không thể bắt đầu nhiệm vụ, đang bấm Thử lại (' + (n + 1) + '/' + CONFIG.startErrorMaxRetries + ')');
retryBtn.click();
};
setInterval(checkStartError, 500);
const findOpenOtherTaskButton = () => {
const leaf = [...document.querySelectorAll('body *')].find(
(el) => isLeaf(el) && CONFIG.openOtherTaskButtonPattern.test(leafText(el)) && isVisible(el)
);
if (!leaf) return null;
const btn = leaf.closest('button,[role="button"],a') || leaf;
return isDisabled(btn) ? null : btn;
};
const otherTaskVisible = () =>
[...document.querySelectorAll('body *')].some(
(el) => isLeaf(el) && CONFIG.otherTaskPattern.test(leafText(el)) && isVisible(el)
);
let otherTaskSince = 0;
const checkOtherTask = () => {
if (!CONFIG.resumeOtherTask || !licensed()) return;
if (verifying || readFlag(VERIFY_KEY) || readFlag(RETURN_KEY) || igTab) {
otherTaskSince = 0;
return;
}
const openBtn = findOpenOtherTaskButton();
if (!otherTaskVisible() || !openBtn) {
otherTaskSince = 0;
return;
}
if (!otherTaskSince) {
otherTaskSince = Date.now();
return;
}
if (Date.now() - otherTaskSince < CONFIG.otherTaskDebounceMs) return;
const saved = store.get(OTHER_TASK_KEY, null);
const n =
saved && Number.isFinite(saved.ts) && Date.now() - saved.ts < CONFIG.otherTaskWindowMs
? Math.max(0, saved.n | 0)
: 0;
if (n >= CONFIG.otherTaskMaxClicks) {
dbg('[pr.social] đang làm nhiệm vụ khác, đã bấm Mở nhiệm vụ đó ' + n + ' lần vẫn còn, dừng');
reportError('Đang làm nhiệm vụ khác, bấm Mở nhiệm vụ đó ' + n + ' lần vẫn lặp lại');
setStatus('Dừng: Mở nhiệm vụ đó nhiều lần vẫn quay lại cảnh báo');
otherTaskSince = Date.now();
return;
}
store.set(OTHER_TASK_KEY, { n: n + 1, ts: Date.now() });
otherTaskSince = 0;
dbg('[pr.social] đang làm nhiệm vụ khác, bấm Mở nhiệm vụ đó, lần ' + (n + 1) + '/' + CONFIG.otherTaskMaxClicks);
setStatus('Đang làm nhiệm vụ khác, mở lại nhiệm vụ đó (' + (n + 1) + '/' + CONFIG.otherTaskMaxClicks + ')');
openBtn.click();
};
setInterval(checkOtherTask, 500);
const alreadyClaimedVisible = () =>
[...document.querySelectorAll('body *')].some(
(el) => isLeaf(el) && CONFIG.alreadyClaimedPattern.test(leafText(el)) && isVisible(el)
);
let claimedSince = 0;
let claimedStop = false;
const checkAlreadyClaimed = () => {
if (!CONFIG.reloadOnAlreadyClaimed || claimedStop || !licensed()) return;
if (
isHidden() ||
igTab ||
verifying ||
readFlag(VERIFY_KEY) ||
readFlag(RETURN_KEY) ||
Date.now() - lastReturnAt < CONFIG.noReloadAfterReturnMs
) {
claimedSince = 0;
return;
}
if (!alreadyClaimedVisible() || findOpenLinkButton() || findVerifyButton() || findNextButton()) {
claimedSince = 0;
return;
}
if (!claimedSince) {
claimedSince = Date.now();
return;
}
if (Date.now() - claimedSince < CONFIG.alreadyClaimedDebounceMs) return;
const saved = store.get(RELOAD_KEY, null);
const n =
saved && Number.isFinite(saved.ts) && Date.now() - saved.ts < CONFIG.alreadyClaimedWindowMs
? Math.max(0, saved.n | 0)
: 0;
claimedStop = true;
if (n >= CONFIG.alreadyClaimedMaxReloads) {
dbg('[pr.social] đã nhận nhiệm vụ này rồi, tải lại ' + n + ' lần vẫn còn, dừng');
reportError('Đã nhận nhiệm vụ này rồi, tải lại ' + n + ' lần vẫn còn');
setStatus('Dừng: tải lại nhiều lần vẫn báo đã nhận nhiệm vụ');
return;
}
store.set(RELOAD_KEY, { n: n + 1, ts: Date.now() });
dbg('[pr.social] đã nhận nhiệm vụ này rồi, tải lại trang, lần ' + (n + 1) + '/' + CONFIG.alreadyClaimedMaxReloads);
setStatus('Đã nhận nhiệm vụ này rồi, tải lại trang (' + (n + 1) + '/' + CONFIG.alreadyClaimedMaxReloads + ')');
setTimeout(() => location.reload(), CONFIG.stepDelayMs);
};
setInterval(checkAlreadyClaimed, 500);
const installPresence = () => {
if (!CONFIG.keepPresence) return;
try {
Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
try { document.hasFocus = () => true; } catch (_) {}
const swallow = (e) => {
if (e.target === window || e.target === document) e.stopImmediatePropagation();
};
['visibilitychange', 'webkitvisibilitychange', 'blur'].forEach((t) => window.addEventListener(t, swallow, true));
dbg('[pr.social] keepPresence đã cài');
} catch (e) {
dbg('[pr.social] keepPresence lỗi:', e && e.message);
}
};
installPresence();
try {
const nav = performance.getEntriesByType('navigation')[0];
const info = { ts: Date.now(), type: nav ? nav.type : '?', wasDiscarded: !!document.wasDiscarded };
dbg('[pr.social] tải trang: loại=' + info.type + ' wasDiscarded=' + info.wasDiscarded);
const log = (store.get('loadLog', []) || []).concat([info]).slice(-10);
store.set('loadLog', log);
window.addEventListener('pageshow', (e) => dbg('[pr.social] pageshow persisted=' + e.persisted));
} catch (_) {}
const loadedWithVerify = !!readFlag(VERIFY_KEY) || !!readFlag(RETURN_KEY);
let autoDone = false;
const tryAuto = () => {
if (!CONFIG.autoRun || autoDone || !location.pathname.startsWith('/tasks')) return;
if (loadedWithVerify || verifying || readFlag(VERIFY_KEY) || readFlag(RETURN_KEY)) return;
if (runOnce()) autoDone = true;
};
setInterval(() => {
const b = document.getElementById('pr-top-task-btn');
if (b) b.style.display = findNextButton() || findVerifyButton() ? 'none' : '';
}, 500);
licenseHooks.onActive = () => {
addButton();
runVerify();
tryAuto();
};
dbg('pr.social khởi động (plain JS), cờ KT=' + !!readFlag(VERIFY_KEY) + ' cờ về=' + !!readFlag(RETURN_KEY) + ' path=' + location.pathname);
addButton();
runVerify();
const started = Date.now();
const listObserver = new MutationObserver(() => {
addButton();
tryAuto();
if (autoDone || Date.now() - started > CONFIG.waitTimeoutMs) listObserver.disconnect();
});
listObserver.observe(document.body, { childList: true, subtree: true });
tryAuto();
};
const runInstagram = async () => {
if (!CONFIG.autoFollow) return;
let authorized = false;
let pendingKey = null;
let viaOpener = false;
if (window.opener) {
viaOpener = true;
const onMsg = (e) => {
if (e.source !== window.opener) return;
const data = e.data || {};
if (data.type === MSG_AUTH) {
authorized = true;
if (typeof data.key === 'string' && data.key) pendingKey = data.key;
}
};
window.addEventListener('message', onMsg);
const began = Date.now();
while (!authorized && Date.now() - began < CONFIG.authWaitMs) {
window.opener.postMessage({ type: MSG_READY }, '*');
await sleep(CONFIG.authRetryMs);
}
window.removeEventListener('message', onMsg);
if (!authorized) {
dbg('instagram: không nhận được xác nhận từ pr.social, không tự theo dõi');
return;
}
if (pendingKey && store.get(LIC_KEY, '') !== pendingKey) {
dbg('instagram: đồng bộ key từ pr.social, đang kiểm tra lại');
await activateKey(pendingKey);
}
if (!licensed()) {
dbg('instagram: chưa có key hợp lệ (đồng bộ từ pr.social chưa xong hoặc key sai), không chạy');
return;
}
} else {
if (!licensed()) {
dbg('instagram: chưa có key hợp lệ, không chạy');
return;
}
const m = (location.hash || '').match(new RegExp('[#&]' + AUTH_HASH_KEY + '=(\\d+)'));
const ts = m ? Number(m[1]) : NaN;
if (!Number.isFinite(ts) || Date.now() - ts > CONFIG.fallbackTokenTtlMs) {
dbg('instagram: không có cờ cho phép hợp lệ trong URL, không tự theo dõi');
return;
}
authorized = true;
}
const user = (location.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
dbg('instagram khởi động, viaOpener=' + viaOpener + ' user=' + user + ' path=' + location.pathname);
if (!user) return;
const ownText = (el) =>
flat([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(''));
const matchLabel = (el, pattern) =>
(isLeaf(el) && pattern.test(flat(leafText(el)))) || pattern.test(ownText(el));
const hasLeaf = (root, pattern) =>
[...root.querySelectorAll('*')].some((el) => matchLabel(el, pattern));
const inMessageRow = (el) => {
let box = el;
for (let i = 0; i < 6 && box.parentElement && box.parentElement !== document.body; i++) {
box = box.parentElement;
if (hasLeaf(box, CONFIG.messagePattern)) return true;
}
return false;
};
const inHeaderZone = (el) => el.getBoundingClientRect().top + scrollY < innerHeight * 0.55;
const findFollowButton = (strict = false) => {
const leaves = [...document.querySelectorAll('body *')].filter(
(el) => matchLabel(el, CONFIG.followPattern) && isVisible(el)
);
let fallback = null;
for (const leaf of leaves) {
const btn = leaf.closest('button,[role="button"]') || leaf;
if (isDisabled(btn)) continue;
let box = btn;
for (let i = 0; i < 5 && box.parentElement && box.parentElement !== document.body; i++) {
box = box.parentElement;
if (hasLeaf(box, CONFIG.messagePattern)) return btn;
}
if (!strict && !fallback && inHeaderZone(btn)) fallback = btn;
}
return fallback;
};
const messageVisible = () =>
[...document.querySelectorAll('body *')].some(
(el) => matchLabel(el, CONFIG.messagePattern) && isVisible(el)
);
const followingLabelVisible = () =>
[...document.querySelectorAll('body *')].some(
(el) =>
matchLabel(el, CONFIG.followingPattern) &&
isVisible(el) &&
(inMessageRow(el) || inHeaderZone(el))
);
const dumpButtons = () => {
const rows = [...document.querySelectorAll('button,[role="button"]')]
.filter(isVisible)
.slice(0, 25)
.map((b) => ({
text: flat(b.textContent || ''),
own: ownText(b),
aria: b.getAttribute('aria-label') || '',
y: Math.round(b.getBoundingClientRect().top + scrollY),
row: inMessageRow(b),
}));
dbg('[pr.social] các nút đang hiện trên Instagram:', JSON.stringify(rows));
};
const profileShown = () => messageVisible() || followingLabelVisible();
const found = await waitFor(
() => {
const b = findFollowButton();
return b ? { btn: b } : null;
},
CONFIG.followTimeoutMs,
'nút Theo dõi'
);
let followed = false;
if (found) {
await sleep(CONFIG.stepDelayMs);
dbg('[pr.social] bấm Theo dõi:', user);
setStatus('Đang theo dõi @' + user);
found.btn.click();
setStatus('Chờ Instagram xác nhận đang theo dõi @' + user);
const confirmFollow = () =>
waitFor(
() => (followingLabelVisible() && !findFollowButton(true) ? 'ok' : null),
CONFIG.resultTimeoutMs,
'chữ Đang theo dõi'
);
followed = !!(await confirmFollow());
if (!followed) {
const again = findFollowButton(true);
if (again) {
dbg('[pr.social] chưa thấy Đang theo dõi, bấm Theo dõi lại:', user);
again.click();
followed = !!(await confirmFollow());
}
}
dbg('[pr.social] xác nhận đã theo dõi:', followed);
if (followed) setStatus('Đã theo dõi @' + user + ', quay lại pr.social');
else {
dumpButtons();
reportError('Không xác nhận được đã theo dõi @' + user);
}
} else if (profileShown()) {
dbg('[pr.social] không còn nút Theo dõi: coi như đã theo dõi từ trước');
setStatus('@' + user + ' đã theo dõi từ trước, quay lại pr.social');
followed = true;
} else {
return;
}
if (!CONFIG.autoReturn) return;
if (!followed && !CONFIG.returnEvenIfUnconfirmed) return;
await sleep(CONFIG.returnDelayMs);
dbg('[pr.social] quay lại pr.social');
if (viaOpener && window.opener) {
try {
window.opener.postMessage({ type: MSG_DONE, success: followed }, '*');
} catch (e) {}
window.close();
return;
}
history.back();
await sleep(CONFIG.backFallbackMs);
dbg('[pr.social] vẫn còn ở Instagram sau khi lùi lại, không chuyển hướng; bấm nút quay lại thủ công');
};
mountPanel();
startLicense();
if (location.hostname === 'pr.social') runPrSocial();
else if (location.hostname.endsWith('instagram.com')) runInstagram();
})();