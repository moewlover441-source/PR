(() => {
  'use strict';

  const CONFIG = {
    // ---- pr.social (chữ lấy từ screenshot 1, 2, 3, 5) ----
    titlePattern: /^Theo dõi trên Instagram/i,
    startPattern: /^Bắt đầu/i,
    linkCardPattern: /Mở trang cá nhân/i,
    linkUrlPattern: /^(https?:\/\/)?(www\.)?instagram\.com\/\S+/i,
    verifyPattern: /^Kiểm tra lượt theo dõi/i,
    nextPattern: /^Nhiệm vụ tiếp theo/i,
    soldOutPattern: /^(Đã hết chỗ|Đã hết nội dung bình luận)/i,
    soldOutReloadAt: 10,
    pollMs: 250,
    afterVerifyMs: 800,
    settleMs: 400,

    autoSelectInstagramTab: true,
    tabSelectMaxAttempts: 3,

    retryOnVerifyBusy: true,
    verifyBusyPattern: /^Hệ thống kiểm tra đang bận/i,
    verifyRetryButtonPattern: /^Kiểm tra lại$/i,
    verifyBusyDelayMs: 4000,
    verifyBusyMaxRetries: 12,
    verifyBusyWindowMs: 600000,

    reloadOnInactive: true,
    inactivePattern: /^Nhiệm vụ không còn hoạt động/i,
    inactiveDebounceMs: 1500,
    inactiveMaxReloads: 6,
    inactiveWindowMs: 600000,

    pauseOnSafetyBreak: true,
    safetyBreakPattern: /^Tạm nghỉ để giữ an toàn/i,
    safetyBreakExtraMs: 60000,
    safetyBreakReloadMs: 300000,
    autoNext: true,
    fallbackTopTask: true,
    nextTimeoutMs: 20000,
    autoRun: true,         // tự chọn nhiệm vụ trên cùng khi danh sách hiện ra
    autoStart: true,       // sau khi chọn, tự bấm Bắt đầu
    autoOpenLink: true,    // sau khi Bắt đầu, tự bấm nút mũi tên mở link
    autoVerify: true,      // quay lại pr.social thì tự bấm "Kiểm tra lượt theo dõi của tôi"
    waitTimeoutMs: 15000,  // chờ danh sách nhiệm vụ
    startTimeoutMs: 25000,  // chờ nút Bắt đầu
    linkTimeoutMs: 20000,  // chờ nút mở link sau khi Bắt đầu
    verifyTimeoutMs: 10000,// chờ nút Kiểm tra khi quay lại

    // ---- instagram.com (chữ lấy từ screenshot 4) ----
    followPattern: /^Theo dõi$/,   // khớp đúng cả chữ, nên "Đang theo dõi" không bị bấm lại
    followingPattern: /^(Đang theo dõi|Đã theo dõi|Đã yêu cầu|Đã gửi yêu cầu|Following|Requested)$/,
    messagePattern: /^Nhắn tin$/,  // nút cùng hàng với Theo dõi trên trang cá nhân
    autoFollow: true,
    autoReturn: true,        // theo dõi xong thì tự quay lại pr.social
    followTimeoutMs: 15000,  // chờ nút Theo dõi hiện ra
    resultTimeoutMs: 12000,   // chờ nút đổi chữ sau khi bấm
    returnDelayMs: 2000,     // chờ yêu cầu theo dõi gửi xong rồi mới rời trang
    returnEvenIfUnconfirmed: true, // không xác nhận được nút đã đổi vẫn quay lại (bấm Kiểm tra sẽ cho biết thật hay không)
    backFallbackMs: 1500,

    // ---- "Bạn đã nhận nhiệm vụ này rồi" (chữ lấy từ screenshot 6) ----
    reloadOnAlreadyClaimed: true,
    alreadyClaimedPattern: /^Bạn đã nhận nhiệm vụ này rồi/i,
    alreadyClaimedDebounceMs: 1500, // thông báo phải hiện liên tục chừng này mới tải lại
    alreadyClaimedMaxReloads: 5,    // tải lại liên tiếp tối đa chừng này lần rồi dừng, tránh lặp vô hạn
    alreadyClaimedWindowMs: 600000, // đếm lại từ 0 nếu 10 phút không tải lại lần nào

    // ---- "Bạn đang làm một nhiệm vụ khác" ----
    resumeOtherTask: true,
    otherTaskPattern: /^Bạn đang làm một nhiệm vụ khác/i,
    openOtherTaskButtonPattern: /^Mở nhiệm vụ đó$/i,
    otherTaskDebounceMs: 1000,
    otherTaskMaxClicks: 8,
    otherTaskWindowMs: 600000,

    // ---- "Không thể bắt đầu nhiệm vụ" (chữ lấy từ screenshot 7) ----
    retryOnStartError: true,
    startErrorPattern: /^Không thể bắt đầu nhiệm vụ/i,
    retryButtonPattern: /^Thử lại$/i,
    startErrorDebounceMs: 1000,   // bảng lỗi phải hiện liên tục chừng này mới bấm Thử lại
    startErrorMaxRetries: 8,      // bấm Thử lại liên tiếp tối đa chừng này lần rồi dừng
    startErrorWindowMs: 600000,   // đếm lại từ 0 nếu 10 phút không bấm lần nào

    // ---- giữ pr.social không bị tải lại khi sang Instagram ----
    openInNewTab: true,           // mở Instagram bằng tab mới (GM_openInTab) để tab pr.social không rời trang; không có GM_openInTab thì bấm như cũ
    keepPresence: true,           // báo cho pr.social là tab này vẫn đang hiện/đang focus (hidden=false, visibilityState=visible, chặn visibilitychange/blur)
    noReloadAfterReturnMs: 15000, // vừa quay lại pr.social thì 15 giây đầu không tự tải lại vì "đã nhận nhiệm vụ"

    pendingTtlMs: 180000,    // các cờ trao tay hết hạn sau 3 phút
    stepDelayMs: 300,        // chờ giao diện ổn định trước mỗi lần bấm
  };

  // Cờ trao tay giữa hai trang (cùng một script nên GM_* dùng chung kho).
  const FOLLOW_KEY = 'pendingFollow'; // { user: 'kilic.ai', ts, len }  pr.social -> instagram
  const VERIFY_KEY = 'pendingVerify'; // { ts }                    instagram -> pr.social
  const RETURN_KEY = 'pendingReturn'; // { ts }                    pr.social -> instagram -> quay lại
  const VERIFY_BUSY_KEY = 'verifyBusyRetries';
  const INACTIVE_KEY = 'inactiveReloads';
  const RELOAD_KEY = 'claimedReloads'; // { n, ts }                 số lần tải lại vì "đã nhận nhiệm vụ này rồi"
  const RETRY_KEY = 'startErrorRetries'; // { n, ts }               số lần bấm Thử lại vì "không thể bắt đầu nhiệm vụ"
  const OTHER_TASK_KEY = 'otherTaskClicks'; // { n, ts }             số lần bấm Mở nhiệm vụ đó vì "đang làm một nhiệm vụ khác"

  const SPEED_KEY = 'speedLevel';
  const SPEED_FACTORS = [1, 0.7, 0.5, 0.35, 0.2];
  const BASE_DELAYS = {
    stepDelayMs: CONFIG.stepDelayMs,
    returnDelayMs: CONFIG.returnDelayMs,
    pollMs: CONFIG.pollMs,
    afterVerifyMs: CONFIG.afterVerifyMs,
    settleMs: CONFIG.settleMs,
  };
  const DELAY_FLOORS = { stepDelayMs: 60, returnDelayMs: 700, pollMs: 80, afterVerifyMs: 250, settleMs: 120 };
  const clampSpeed = (n) => Math.min(SPEED_FACTORS.length, Math.max(1, Math.round(Number(n)) || 1));
  const readSpeed = () => clampSpeed(GM_getValue(SPEED_KEY, 1));
  const applySpeed = (level) => {
    const factor = SPEED_FACTORS[clampSpeed(level) - 1];
    for (const key of Object.keys(BASE_DELAYS)) {
      CONFIG[key] = factor === 1 ? BASE_DELAYS[key] : Math.max(DELAY_FLOORS[key], Math.round(BASE_DELAYS[key] * factor));
    }
  };
  const speedText = (level) => {
    const n = clampSpeed(level);
    if (n === 1) return 'Mức 1/' + SPEED_FACTORS.length + ' · mặc định (chậm nhất)';
    if (n === SPEED_FACTORS.length) return 'Mức ' + n + '/' + SPEED_FACTORS.length + ' · nhanh nhất';
    return 'Mức ' + n + '/' + SPEED_FACTORS.length;
  };

  const STATS_KEY = 'panelStats';
  const POS_KEY = 'panelPos';
  const readStats = () =>
    Object.assign({ done: 0, errors: 0, lastError: '', status: 'Sẵn sàng' }, GM_getValue(STATS_KEY, {}) || {});
  let renderPanel = () => {};
  const patchStats = (fn) => {
    const st = readStats();
    fn(st);
    GM_setValue(STATS_KEY, st);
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

  // =====================================================================
  // Key: kiểm tra với server, trạng thái dùng chung cho pr.social và Instagram
  // =====================================================================
  const LICENSE = {
    apiUrl: 'https://moewlovercloud.unaux.com/api/verify.php',
    apiKey: 'ak_e7b20f29c4025b2a126c575ca70322fd',
    secretKey: 'sk_bf83e17dddd6bdc8f01b33a1e7f92980ced4ce91c78988e6',
    timeoutMs: 15000,
    recheckMs: 10 * 60 * 1000, // chưa chỉnh theo giới hạn RATE_LIMITED thật của server
    tickMs: 30000,
  };
  const LIC_KEY = 'licenseKey';    // key người dùng đã nhập
  const LIC_STATE = 'licenseState'; // { ok, code, message, expiresLocal, checkedAt, note }
  const DEVICE_KEY = 'browser_id';  // mã thiết bị, GM_* dùng chung nên pr.social và Instagram cùng một mã

  let renderLicense = () => {};
  const licenseHooks = { onActive: () => {} };

  const licensed = () => {
    const st = GM_getValue(LIC_STATE, null);
    return !!(st && st.ok === true && Number.isFinite(st.expiresLocal) && Date.now() < st.expiresLocal);
  };
  const fmtRemaining = (ms) => {
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    return h + ' giờ ' + m + ' phút';
  };
  const licenseText = () => {
    const st = GM_getValue(LIC_STATE, null);
    if (licensed()) return 'Còn ' + fmtRemaining(st.expiresLocal - Date.now());
    if (!GM_getValue(LIC_KEY, '')) return 'Chưa nhập key';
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

  const validDeviceId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(id);
  const getDeviceId = () => {
    let id = null;
    try { id = GM_getValue(DEVICE_KEY, null); } catch (e) {}
    try { if (!validDeviceId(id)) id = localStorage.getItem(DEVICE_KEY); } catch (e) {}
    if (!validDeviceId(id)) {
      const m = document.cookie.match(new RegExp('(?:^|; )' + DEVICE_KEY + '=([^;]+)'));
      id = m ? m[1] : null;
    }
    if (!validDeviceId(id)) id = randomHex(16);
    try { GM_setValue(DEVICE_KEY, id); } catch (e) {}
    try { localStorage.setItem(DEVICE_KEY, id); } catch (e) {}
    try { document.cookie = DEVICE_KEY + '=' + id + '; max-age=315360000; path=/; SameSite=Lax'; } catch (e) {}
    return id;
  };

  const COOKIE_KEY = 'challengeCookie'; // cookie "tên=giá trị" lấy từ trang chặn bot của hosting

  const postForm = (fields, cookie) =>
    new Promise((resolve, reject) => {
      const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
      if (cookie) headers.Cookie = cookie;
      GM_xmlhttpRequest({
        method: 'POST',
        url: LICENSE.apiUrl,
        headers,
        cookie: cookie || undefined, // Tampermonkey nhận trường này; trình quản lý khác thì dùng header Cookie ở trên
        data: new URLSearchParams(fields).toString(),
        timeout: LICENSE.timeoutMs,
        onload: resolve,
        onerror: () => reject(new Error('Lỗi mạng')),
        ontimeout: () => reject(new Error('Hết thời gian chờ server')),
      });
    });

  // Trang chặn của hosting miễn phí (kiểu InfinityFree): HTML có toNumbers("..") và slowAES.decrypt,
  // cookie = AES-128-CBC giải mã c bằng khóa a, iv b. Định dạng này viết theo trí nhớ, chưa đối chiếu với trang thật của cậu.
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
    // WebCrypto bắt buộc có đệm PKCS7. Ghép thêm khối c2 để khối thứ hai giải ra đúng 16 byte 0x10,
    // khi đó khối đầu ra nguyên 16 byte bản rõ cần lấy.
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
    let res = await postForm(fields, GM_getValue(COOKIE_KEY, ''));
    for (let i = 0; i < 2 && isChallenge(res.responseText); i++) {
      const cookie = await solveChallenge(res.responseText);
      if (!cookie) throw new Error('Không giải được trang chặn của hosting');
      dbg('[key] đã giải trang chặn, gọi lại');
      GM_setValue(COOKIE_KEY, cookie);
      res = await postForm(fields, cookie);
    }
    if (isChallenge(res.responseText)) throw new Error('Hosting vẫn chặn sau khi giải');
    return res;
  };

  // Trả về { kind: 'ok' | 'denied' | 'bad' | 'network', ... }.
  // 'network' = chưa biết key đúng hay sai (mất mạng, bị giới hạn, phản hồi lạ): không được thu hồi key đang chạy.
  const verifyKey = async (key) => {
    const device = getDeviceId();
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

    // Chuỗi ký theo đúng thứ tự của server: nonce|key|device|success|code|expires_at|server_time
    const toSign = [nonce, key, device, 1, d.code || '', d.expires_at || 0, d.server_time || 0].join('|');
    const expect = await hmacHex(LICENSE.secretKey, toSign);
    if (d.code !== 'OK' || !sameText(expect, String(d.signature || '').toLowerCase())) {
      return { kind: 'bad', code: 'BAD_SIGNATURE', message: 'Phản hồi không hợp lệ (sai chữ ký)' };
    }
    // remaining_seconds không nằm trong chuỗi ký, nên tính hạn từ hai trường đã ký.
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
      const prev = GM_getValue(LIC_STATE, null) || {};
      const now = Date.now();
      if (r.kind === 'ok') {
        GM_setValue(LIC_STATE, { ok: true, code: 'OK', message: '', expiresLocal: now + r.remainingSec * 1000, checkedAt: now });
      } else if (r.kind === 'network') {
        GM_setValue(LIC_STATE, { ...prev, note: r.message, checkedAt: now });
      } else {
        GM_setValue(LIC_STATE, { ok: false, code: r.code, message: r.message, expiresLocal: 0, checkedAt: now });
      }
      dbg('[key] kết quả:', r.kind, r.code || '', r.message || '');
    } finally {
      checking = false;
      syncLicense();
    }
  };

  const activateKey = async (key) => {
    if (GM_getValue(LIC_KEY, '') !== key) GM_deleteValue(LIC_STATE); // key mới: bỏ trạng thái của key cũ
    GM_setValue(LIC_KEY, key);
    await checkLicense(key);
  };

  const licenseTick = () => {
    const key = GM_getValue(LIC_KEY, '');
    if (!key) return syncLicense();
    const st = GM_getValue(LIC_STATE, null);
    const now = Date.now();
    const stale = !st || !st.checkedAt || now - st.checkedAt >= LICENSE.recheckMs || (st.ok && now >= st.expiresLocal);
    if (stale) checkLicense(key);
    else syncLicense();
  };
  const startLicense = () => {
    GM_addValueChangeListener(LIC_STATE, (_n, _o, _v, remote) => {
      if (remote) syncLicense();
    });
    licenseTick();
    setInterval(licenseTick, LICENSE.tickMs);
  };

  const mountPanel = () => {
    const BLUE_DARK = '#0a2a66';
    const BLUE_MID = '#1457d6';
    const BLUE_LIGHT = '#9cc7ff';
    let box = null;
    let valueEls = {};
    let sliderEl = null;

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
        GM_setValue(STATS_KEY, { done: 0, errors: 0, lastError: '', status: 'Đã đặt lại' });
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
        ['speed', 'TỐC ĐỘ'],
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
      sliderEl = document.createElement('input');
      sliderEl.type = 'range';
      sliderEl.min = '1';
      sliderEl.max = String(SPEED_FACTORS.length);
      sliderEl.step = '1';
      sliderEl.value = String(readSpeed());
      sliderEl.style.cssText = 'width:100%;margin:6px 0 0;accent-color:' + BLUE_LIGHT + ';';
      sliderEl.addEventListener('input', () => {
        const level = clampSpeed(sliderEl.value);
        GM_setValue(SPEED_KEY, level);
        applySpeed(level);
        valueEls.speed.textContent = speedText(level);
      });
      valueEls.speed.parentElement.append(sliderEl);
      valueEls.speed.textContent = speedText(readSpeed());
      const keyRow = document.createElement('div');
      keyRow.style.cssText = 'display:flex;gap:6px;';
      const keyInput = document.createElement('input');
      keyInput.type = 'text';
      keyInput.placeholder = 'Nhập key';
      keyInput.autocomplete = 'off';
      keyInput.spellcheck = false;
      keyInput.value = GM_getValue(LIC_KEY, '');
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
        GM_setValue(POS_KEY, { x: r.left, y: r.top });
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
        const saved = GM_getValue(POS_KEY, null);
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
    GM_addValueChangeListener(STATS_KEY, (_n, _o, value, remote) => {
      if (remote && value) renderPanel(value);
    });
    GM_addValueChangeListener(SPEED_KEY, (_n, _o, value) => {
      const level = clampSpeed(value);
      applySpeed(level);
      if (sliderEl) sliderEl.value = String(level);
      if (valueEls.speed) valueEls.speed.textContent = speedText(level);
    });
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Đọc trạng thái ẩn THẬT của tab (getter gốc trên prototype), không bị ghi đè bởi keepPresence.
  const hiddenGetter = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden').get;
  const isHidden = () => hiddenGetter.call(document);
  const isVisible = (el) =>
    el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const isDisabled = (el) =>
    el.disabled === true || el.getAttribute('aria-disabled') === 'true';
  const leafText = (el) => (el.textContent || '').normalize('NFC').trim();
  const flat = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();
  const isLeaf = (el) => el.children.length === 0;

  // Cờ còn hạn thì trả về, hết hạn thì xóa và trả null.
  const readFlag = (key) => {
    const v = GM_getValue(key, null);
    if (!v) return null;
    if (!v.ts || Date.now() - v.ts > CONFIG.pendingTtlMs) {
      GM_deleteValue(key);
      return null;
    }
    return v;
  };

  // Chờ find() trả về giá trị thật (khác null); hết giờ thì trả null.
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
          dbg(`[pr.social] không thấy ${label} sau ${timeoutMs} ms`);
          reportError('Không thấy ' + label);
          done(null);
        }
      };
      observer = new MutationObserver(check);
      timer = setInterval(check, CONFIG.pollMs);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      check();
    });

  // =====================================================================
  // Phần 1: trang pr.social
  // =====================================================================
  const runPrSocial = () => {
    // ---- Bước 1: chọn nhiệm vụ trên cùng ----
    const isTitle = (el) => isLeaf(el) && CONFIG.titlePattern.test(leafText(el));
    const findTitles = () => [...document.querySelectorAll('body *')].filter(isTitle);
    const countTitlesIn = (root) => [...root.querySelectorAll('*')].filter(isTitle).length;

    // Leo lên cha lớn nhất mà vẫn chứa đúng 1 tiêu đề: đó là cả dòng nhiệm vụ.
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

    // ---- Bước 2: nút Bắt đầu ----
    const findStartButton = () => {
      const leaf = [...document.querySelectorAll('body *')].find(
        (el) => isLeaf(el) && CONFIG.startPattern.test(leafText(el)) && isVisible(el)
      );
      if (!leaf) return null;
      const btn = leaf.closest('button,[role="button"],a') || leaf;
      if (/^Bắt đầu\s+sau/i.test(flat(btn.textContent || ''))) return null;
      return isDisabled(btn) ? null : btn;
    };

    // ---- Bước 3: nút mũi tên mở link (chỗ khoanh tròn) ----
    // Nút không có chữ, nên định vị qua dòng URL rồi chọn nút bấm trong cùng khối.
    let lastLinkCard = null; // in HTML ra Console nếu không chọn được nút
    let lastUrlText = '';    // dòng URL đang hiện, dùng để biết tài khoản cần theo dõi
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

    // Lưu "được phép theo dõi tài khoản này" để trang Instagram đọc.
    const armFollow = () => {
      const m = lastUrlText.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
      if (!m) {
        dbg('[pr.social] không đọc được tên tài khoản từ:', lastUrlText);
        return;
      }
      const user = m[1].toLowerCase();
      GM_setValue(FOLLOW_KEY, { user, ts: Date.now(), len: history.length });
      dbg('[pr.social] cho phép theo dõi:', user);
      setStatus('Mở Instagram @' + user);
    };

    let igTab = null; // tab Instagram do GM_openInTab mở, pr.social tự đóng khi có cờ kiểm tra
    let igTabAt = 0;
    const igTabAlive = () => {
      if (!igTab) return false;
      if (Date.now() - igTabAt > CONFIG.pendingTtlMs) return false;
      try {
        if (igTab.closed) {
          igTab = null;
          return false;
        }
      } catch (e) {
        igTab = null;
        return false;
      }
      return true;
    };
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

    const reloadFresh = (reason) => {
      soldOutStreak = 0;
      dbg('[pr.social] ' + reason + ', tải lại trang và chạy lại từ đầu');
      setStatus(reason + ', tải lại trang và chạy lại từ đầu');
      GM_deleteValue(FOLLOW_KEY);
      GM_deleteValue(VERIFY_KEY);
      GM_deleteValue(RETURN_KEY);
      closeIgTab();
      setTimeout(() => location.reload(), CONFIG.stepDelayMs);
    };

    let running = false;
    let soldOutStreak = 0;
    const soldOutVisible = () =>
      [...document.querySelectorAll('body *')].some(
        (el) => isLeaf(el) && CONFIG.soldOutPattern.test(leafText(el)) && isVisible(el)
      );
    const soldOutWithNext = () => (soldOutVisible() && findNextButton() ? { kind: 'soldout' } : null);

    const launchLink = async (el) => {
      soldOutStreak = 0;
      await sleep(CONFIG.stepDelayMs);
      if (CONFIG.autoFollow) armFollow();
      GM_setValue(RETURN_KEY, { ts: Date.now() });
      const igHref = el.tagName === 'A' ? el.href : '';
      if (CONFIG.openInNewTab && igHref && /instagram\.com/i.test(igHref) && typeof GM_openInTab === 'function') {
        dbg('[pr.social] mở Instagram bằng tab mới, giữ nguyên tab pr.social:', igHref);
        igTab = GM_openInTab(igHref, { active: true, insert: true, setParent: true });
        igTabAt = Date.now();
      } else {
        dbg('[pr.social] bấm nút mở link:', el.tagName, el.href || '');
        el.click();
      }
    };

    const START_ATTEMPTS = 3;
    const pressStart = async (firstEl) => {
      for (let attempt = 1; attempt <= START_ATTEMPTS; attempt++) {
        await sleep(CONFIG.stepDelayMs);
        let el = findStartButton();
        if (!el) {
          if (attempt > 1 || !firstEl || !firstEl.isConnected) return true;
          el = firstEl;
        }
        setStatus('Bấm Bắt đầu, lần ' + attempt + '/' + START_ATTEMPTS);
        dbg('[pr.social] bấm Bắt đầu, lần ' + attempt + '/' + START_ATTEMPTS + ':', flat(el.textContent || ''));
        if (attempt === 1) el.click();
        else if (attempt === 3 && typeof Touch === 'function' && typeof TouchEvent === 'function') touchElement(el);
        else pressElement(el);
        const began = Date.now();
        while (Date.now() - began < 2000) {
          await sleep(150);
          if (!findStartButton() || findOpenLinkButton()) return true;
        }
        dbg('[pr.social] nút Bắt đầu vẫn còn sau lần bấm ' + attempt);
      }
      return false;
    };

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
          if (!(await pressStart(first.el))) {
            reportError('Nút Bắt đầu không phản hồi sau ' + START_ATTEMPTS + ' lần bấm');
            setStatus('Nút Bắt đầu không phản hồi, đã dừng');
            return;
          }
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
          setStatus('Nhiệm vụ hết chỗ hoặc hết nội dung, đang đổi nhiệm vụ khác');
          if (soldOutStreak >= CONFIG.soldOutReloadAt) {
            reloadFresh('Hết chỗ liên tiếp ' + soldOutStreak + ' lần');
            return;
          }
          const nextBtn = findNextButton();
          if (nextBtn && (await clickNextUntilGone(nextBtn))) again = true;
          return;
        }
        await launchLink(outcome.el);
      } finally {
        running = false;
        if (again) startCurrent();
      }
    };

    const PAUSE_KEY = 'safetyBreak';
    const DURATION_RE = /^(?:\d+\s*(?:giờ|phút|giây)\s*)+$/i;
    const parseDurationSec = (text) => {
      const t = flat(text).toLowerCase();
      let sec = 0;
      let found = false;
      const units = [[/(\d+)\s*giờ/, 3600], [/(\d+)\s*phút/, 60], [/(\d+)\s*giây/, 1]];
      for (const [re, mul] of units) {
        const m = t.match(re);
        if (m) {
          sec += Number(m[1]) * mul;
          found = true;
        }
      }
      return found ? sec : null;
    };
    const findSafetyBreak = () => {
      const title = [...document.querySelectorAll('body *')].find(
        (el) => isLeaf(el) && CONFIG.safetyBreakPattern.test(leafText(el)) && isVisible(el)
      );
      if (!title) return null;
      let box = title;
      for (let i = 0; i < 6 && box.parentElement && box.parentElement !== document.body; i++) {
        box = box.parentElement;
        const leaves = [...box.querySelectorAll('*')].filter(isLeaf);
        const durations = leaves.filter((e) => DURATION_RE.test(leafText(e)));
        if (durations.length === 0) continue;
        const label = leaves.find((e) => /^Theo dõi\s*[·•\-–]\s*Instagram/i.test(leafText(e)));
        let pick = durations[0];
        if (label) {
          const after = durations.find((d) => label.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING);
          if (after) pick = after;
        }
        return { sec: parseDurationSec(leafText(pick)) };
      }
      return { sec: null };
    };
    const readPause = () => {
      const st = GM_getValue(PAUSE_KEY, null);
      return st && Number.isFinite(st.until) ? st : null;
    };
    const pausedNow = () => {
      const st = readPause();
      return !!(st && Date.now() < st.until);
    };
    const paused = () => CONFIG.pauseOnSafetyBreak && (pausedNow() || !!findSafetyBreak());

    let pauseReloadTimer = 0;
    const schedulePauseReload = (until) => {
      if (pauseReloadTimer) return;
      const delay = Math.max(1000, Math.min(CONFIG.safetyBreakReloadMs, until - Date.now()));
      pauseReloadTimer = setTimeout(() => location.reload(), delay);
    };
    let lastPauseNote = '';
    const notePause = (until) => {
      const mins = Math.max(0, Math.ceil((until - Date.now()) / 60000));
      const text = 'Tạm nghỉ giữ an toàn tài khoản, còn khoảng ' + mins + ' phút, tự tải lại mỗi 5 phút';
      if (text === lastPauseNote) return;
      lastPauseNote = text;
      setStatus(text);
    };
    const checkPause = () => {
      if (!CONFIG.pauseOnSafetyBreak) return;
      const hit = findSafetyBreak();
      const now = Date.now();
      let st = readPause();
      if (hit) {
        const waitMs = hit.sec !== null ? hit.sec * 1000 + CONFIG.safetyBreakExtraMs : CONFIG.safetyBreakReloadMs;
        const until = now + waitMs;
        if (!st || now >= st.until || Math.abs(st.until - until) > 120000) {
          st = { until, seen: now };
          GM_setValue(PAUSE_KEY, st);
          dbg('[pr.social] tạm nghỉ giữ an toàn tài khoản, đợi tới', new Date(until).toLocaleTimeString());
        }
        notePause(st.until);
        schedulePauseReload(st.until);
      } else if (st) {
        if (now >= st.until) {
          GM_deleteValue(PAUSE_KEY);
          lastPauseNote = '';
          dbg('[pr.social] hết thời gian tạm nghỉ, chạy lại nhiệm vụ');
          setStatus('Hết thời gian tạm nghỉ, chạy lại nhiệm vụ');
          tryAuto();
        } else {
          notePause(st.until);
          schedulePauseReload(st.until);
        }
      }
    };

    const TAB_LABEL_RE = /^(\d+|\+\d+|Tất cả)$/i;
    const findTabRow = () => {
      const matched = [...document.querySelectorAll('body *')].filter((el) => {
        if (!isVisible(el)) return false;
        const r = el.getBoundingClientRect();
        if (r.top < -600 || r.top > 420 || r.height < 36 || r.height > 140 || r.width < 44 || r.width > 340) return false;
        if (flat(el.textContent || '').length > 10) return false;
        return !!el.querySelector('img,svg');
      });
      const set = new Set(matched);
      for (const m of matched) {
        const parent = m.parentElement;
        if (!parent) continue;
        const cells = [...parent.children].filter((c) => set.has(c));
        if (cells.length < 3) continue;
        if (cells.filter((c) => TAB_LABEL_RE.test(flat(c.textContent || ''))).length >= 2) return cells;
      }
      return null;
    };
    const instagramSelected = () =>
      [...document.querySelectorAll('body *')].some((el) => {
        if (!isLeaf(el) || !/^Instagram$/.test(leafText(el)) || !isVisible(el)) return false;
        const top = el.getBoundingClientRect().top;
        return top > -600 && top < 700;
      });

    let tabDone = false;
    let tabGaveUp = false;
    let tabLock = false;
    let tabAttempts = 0;
    let tabLastTry = 0;
    let tabMiss = 0;
    const needTab = (countMiss = false) => {
      if (!CONFIG.autoSelectInstagramTab || tabDone || tabGaveUp) return false;
      if (instagramSelected()) {
        tabDone = true;
        return false;
      }
      if (findTabRow()) return true;
      if (countMiss) {
        tabMiss += 1;
        if (tabMiss >= 24) tabGaveUp = true;
      }
      return false;
    };
    const pollUntil = async (fn, ms) => {
      const began = Date.now();
      while (Date.now() - began < ms) {
        if (fn()) return true;
        await sleep(120);
      }
      return fn();
    };
    const trySelectTab = async () => {
      tabLock = true;
      tabAttempts += 1;
      tabLastTry = Date.now();
      try {
        const cells = findTabRow();
        if (!cells) return;
        setStatus('Đang chọn tab Instagram');
        const bySignal = cells.find((c) => /instagram/i.test(c.outerHTML));
        const order = bySignal
          ? [bySignal]
          : cells.filter((c) => {
              const t = flat(c.textContent || '');
              return !/^Tất cả$/i.test(t) && !t.startsWith('+');
            });
        for (const cell of order) {
          const target = cell.matches('button,[role="tab"],[role="button"],a')
            ? cell
            : cell.querySelector('button,[role="tab"],[role="button"],a') || cell;
          dbg('[pr.social] thử chọn tab:', flat(cell.textContent || ''), bySignal ? '(nhận bằng biểu tượng Instagram)' : '(thử lần lượt)');
          target.click();
          if (await pollUntil(instagramSelected, 1500)) {
            tabDone = true;
            setStatus('Đã chọn tab Instagram');
            tryAuto();
            return;
          }
          pressElement(target);
          if (await pollUntil(instagramSelected, 1500)) {
            tabDone = true;
            setStatus('Đã chọn tab Instagram');
            tryAuto();
            return;
          }
        }
        if (tabAttempts >= CONFIG.tabSelectMaxAttempts) {
          tabGaveUp = true;
          reportError('Không chọn được tab Instagram sau ' + tabAttempts + ' lần thử');
          dbg('[pr.social] không chọn được tab Instagram, chạy tiếp không cần tab');
          tryAuto();
        }
      } finally {
        tabLock = false;
      }
    };

    const startCurrent = () => {
      if (running || !licensed() || paused()) return;
      running = true;
      continueFlow();
    };

    const resumeCurrent = async () => {
      if (running || verifying || !licensed() || paused()) return;
      running = true;
      let again = false;
      try {
        setStatus('Tiếp tục nhiệm vụ đã mở (chờ link, Kiểm tra hoặc Nhiệm vụ tiếp theo)');
        const found = await waitFor(
          () => {
            const sold = soldOutWithNext();
            if (sold) return sold;
            const l = findOpenLinkButton();
            if (l) return { kind: 'link', el: l };
            if (findVerifyButton()) return { kind: 'verify' };
            const n = findNextButton();
            return n ? { kind: 'next', el: n } : null;
          },
          CONFIG.linkTimeoutMs,
          'nút mở link, Kiểm tra hoặc Nhiệm vụ tiếp theo của nhiệm vụ đã mở'
        );
        if (!found) return;
        dbg('[pr.social] tiếp tục nhiệm vụ đã mở, gặp:', found.kind);
        if (found.kind === 'link') {
          await launchLink(found.el);
          return;
        }
        if (found.kind === 'verify') {
          GM_setValue(VERIFY_KEY, { ts: Date.now() });
          runVerify();
          return;
        }
        if (found.kind === 'soldout') {
          soldOutStreak += 1;
          if (soldOutStreak >= CONFIG.soldOutReloadAt) {
            reloadFresh('Hết chỗ liên tiếp ' + soldOutStreak + ' lần');
            return;
          }
        }
        const nextBtn = findNextButton();
        if (nextBtn && (await clickNextUntilGone(nextBtn))) again = true;
      } finally {
        running = false;
        if (again) startCurrent();
      }
    };

    const runOnce = () => {
      if (!licensed()) return false;
      if (running) return true;
      if (paused()) return false;
      if (needTab()) return false;
      if (!clickTopTask()) return false;
      running = true;
      continueFlow();
      return true;
    };

    // ---- Bước 5: quay lại web, bấm "Kiểm tra lượt theo dõi của tôi" ----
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

        await sleep(CONFIG.settleMs);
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

    // verifying = true từ lúc bắt đầu kiểm tra cho tới hết đời trang này,
    // để tự chọn nhiệm vụ trên cùng không chạy chen vào sau khi cờ bị xóa.
    let lastVerifyBusyAt = 0;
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
        if (lastVerifyBusyAt && Date.now() - lastVerifyBusyAt < 15000) began = Date.now();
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
            GM_deleteValue(VERIFY_KEY);
            await sleep(CONFIG.stepDelayMs);
            dbg('[pr.social] bấm Kiểm tra:', flat(v.innerText || ''));
            setStatus('Đã bấm Kiểm tra, chờ Nhiệm vụ tiếp theo');
            v.click();
            verifyClicked = true;
            await sleep(CONFIG.afterVerifyMs);
            continue;
          }
        }
        await sleep(CONFIG.pollMs);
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
      GM_deleteValue(RETURN_KEY);
      setStatus('Đang bấm Nhiệm vụ tiếp theo');
      if (!verifyClicked) dbg('[pr.social] không có nút Kiểm tra, đã ở bước duyệt: bấm thẳng Nhiệm vụ tiếp theo');
      const ok = await clickNextUntilGone(next);
      if (ok) {
        verifying = false;
        markDone();
        GM_deleteValue(RELOAD_KEY);
        GM_deleteValue(INACTIVE_KEY);
        GM_deleteValue(VERIFY_BUSY_KEY);
        GM_deleteValue(RETRY_KEY);
        GM_deleteValue(OTHER_TASK_KEY);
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

    // Trang có thể: tải lại (cùng tab), khôi phục từ bộ nhớ đệm, hoặc đang mở ở tab khác.
    let lastReturnAt = 0;
    window.addEventListener('pageshow', () => {
      lastReturnAt = Date.now();
      runVerify();
    });
    // Đăng ký ở window + capture TRƯỚC bộ chặn của keepPresence, nên script này vẫn nhận được sự kiện.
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
    GM_addValueChangeListener(VERIFY_KEY, (_name, _old, value) => {
      if (value) {
        runVerify();
        setTimeout(closeIgTab, CONFIG.returnDelayMs + 800); // Instagram tự window.close() trước, đây là dự phòng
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
        else if (paused()) alert('Đang tạm nghỉ để giữ an toàn tài khoản, đợi hết thời gian rồi tự chạy lại');
        else if (!runOnce()) alert('Chưa thấy nhiệm vụ nào');
      });
      document.body.appendChild(b);
    };

    // ---- "Không thể bắt đầu nhiệm vụ": tự bấm Thử lại ----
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
      if (verifying || readFlag(VERIFY_KEY) || igTabAlive()) {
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

      const saved = GM_getValue(RETRY_KEY, null);
      const n =
        saved && Number.isFinite(saved.ts) && Date.now() - saved.ts < CONFIG.startErrorWindowMs
          ? Math.max(0, saved.n | 0)
          : 0;
      if (n >= CONFIG.startErrorMaxRetries) {
        dbg('[pr.social] không thể bắt đầu nhiệm vụ, đã Thử lại ' + n + ' lần vẫn còn, dừng');
        reportError('Không thể bắt đầu nhiệm vụ, Thử lại ' + n + ' lần vẫn lỗi');
        setStatus('Dừng: Thử lại nhiều lần vẫn báo lỗi mạng');
        startErrSince = Date.now(); // chặn bấm liên tục nhưng vẫn cho thấy lỗi mới nếu bảng còn hiện
        return;
      }
      GM_setValue(RETRY_KEY, { n: n + 1, ts: Date.now() });
      startErrSince = 0;
      dbg('[pr.social] không thể bắt đầu nhiệm vụ, bấm Thử lại, lần ' + (n + 1) + '/' + CONFIG.startErrorMaxRetries);
      setStatus('Không thể bắt đầu nhiệm vụ, đang bấm Thử lại (' + (n + 1) + '/' + CONFIG.startErrorMaxRetries + ')');
      retryBtn.click();
      setTimeout(resumeCurrent, 1500);
    };

    // ---- "Bạn đang làm một nhiệm vụ khác": tự bấm "Mở nhiệm vụ đó" ----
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
    let lastOtherNote = '';
    const noteOther = (why) => {
      if (lastOtherNote === why) return;
      lastOtherNote = why;
      dbg('[pr.social] thấy cảnh báo đang làm nhiệm vụ khác nhưng chưa bấm Mở nhiệm vụ đó:', why);
      setStatus('Thấy cảnh báo nhiệm vụ khác, chưa bấm vì: ' + why);
    };
    const checkOtherTask = () => {
      if (!CONFIG.resumeOtherTask || !licensed()) return;
      const blocked = verifying
        ? 'đang trong bước kiểm tra'
        : readFlag(VERIFY_KEY)
          ? 'đang có cờ kiểm tra'
          : igTabAlive()
            ? 'tab Instagram vẫn đang mở'
            : '';
      if (blocked) {
        noteOther(blocked);
        otherTaskSince = 0;
        return;
      }
      const openBtn = findOpenOtherTaskButton();
      if (!otherTaskVisible() || !openBtn) {
        if (otherTaskVisible()) noteOther('không thấy nút Mở nhiệm vụ đó');
        otherTaskSince = 0;
        return;
      }
      lastOtherNote = '';
      if (!otherTaskSince) {
        otherTaskSince = Date.now();
        return;
      }
      if (Date.now() - otherTaskSince < CONFIG.otherTaskDebounceMs) return;

      const saved = GM_getValue(OTHER_TASK_KEY, null);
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
      GM_setValue(OTHER_TASK_KEY, { n: n + 1, ts: Date.now() });
      otherTaskSince = 0;
      dbg('[pr.social] đang làm nhiệm vụ khác, bấm Mở nhiệm vụ đó, lần ' + (n + 1) + '/' + CONFIG.otherTaskMaxClicks);
      setStatus('Đang làm nhiệm vụ khác, mở lại nhiệm vụ đó (' + (n + 1) + '/' + CONFIG.otherTaskMaxClicks + ')');
      openBtn.click();
      setTimeout(resumeCurrent, 1500);
    };

    // ---- "Bạn đã nhận nhiệm vụ này rồi": tải lại trang, tự chạy lại từ đầu ----
    // Không tải lại khi đang kiểm tra, đang có cờ trao tay, hoặc đã có nút mở link / Kiểm tra / Nhiệm vụ tiếp theo.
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
        igTabAlive() ||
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

      const saved = GM_getValue(RELOAD_KEY, null);
      const n =
        saved && Number.isFinite(saved.ts) && Date.now() - saved.ts < CONFIG.alreadyClaimedWindowMs
          ? Math.max(0, saved.n | 0)
          : 0;
      claimedStop = true; // chỉ bắn một lần cho mỗi đời trang
      if (n >= CONFIG.alreadyClaimedMaxReloads) {
        dbg('[pr.social] đã nhận nhiệm vụ này rồi, tải lại ' + n + ' lần vẫn còn, dừng');
        reportError('Đã nhận nhiệm vụ này rồi, tải lại ' + n + ' lần vẫn còn');
        setStatus('Dừng: tải lại nhiều lần vẫn báo đã nhận nhiệm vụ');
        return;
      }
      GM_setValue(RELOAD_KEY, { n: n + 1, ts: Date.now() });
      GM_deleteValue(FOLLOW_KEY);
      dbg('[pr.social] đã nhận nhiệm vụ này rồi, tải lại trang, lần ' + (n + 1) + '/' + CONFIG.alreadyClaimedMaxReloads);
      setStatus('Đã nhận nhiệm vụ này rồi, tải lại trang (' + (n + 1) + '/' + CONFIG.alreadyClaimedMaxReloads + ')');
      setTimeout(() => location.reload(), CONFIG.stepDelayMs);
    };

    const findVerifyRetryButton = () => {
      const leaf = [...document.querySelectorAll('body *')].find(
        (el) => isLeaf(el) && CONFIG.verifyRetryButtonPattern.test(leafText(el)) && isVisible(el)
      );
      if (!leaf) return null;
      const btn = leaf.closest('button,[role="button"],a') || leaf;
      return isDisabled(btn) ? null : btn;
    };
    const verifyBusyVisible = () =>
      [...document.querySelectorAll('body *')].some(
        (el) => isLeaf(el) && CONFIG.verifyBusyPattern.test(leafText(el)) && isVisible(el)
      );
    let busySince = 0;
    let busyStop = false;
    const checkVerifyBusy = () => {
      if (!CONFIG.retryOnVerifyBusy || busyStop || !licensed()) return;
      const btn = findVerifyRetryButton();
      if (!verifyBusyVisible() || !btn) {
        busySince = 0;
        return;
      }
      lastVerifyBusyAt = Date.now();
      if (!busySince) {
        busySince = Date.now();
        return;
      }
      if (Date.now() - busySince < CONFIG.verifyBusyDelayMs) return;
      const saved = GM_getValue(VERIFY_BUSY_KEY, null);
      const n =
        saved && Number.isFinite(saved.ts) && Date.now() - saved.ts < CONFIG.verifyBusyWindowMs
          ? Math.max(0, saved.n | 0)
          : 0;
      if (n >= CONFIG.verifyBusyMaxRetries) {
        busyStop = true;
        dbg('[pr.social] hệ thống kiểm tra bận, đã Kiểm tra lại ' + n + ' lần vẫn bận, dừng');
        reportError('Hệ thống kiểm tra bận, Kiểm tra lại ' + n + ' lần vẫn bận');
        setStatus('Dừng: Kiểm tra lại nhiều lần vẫn báo hệ thống bận');
        return;
      }
      GM_setValue(VERIFY_BUSY_KEY, { n: n + 1, ts: Date.now() });
      busySince = 0;
      dbg('[pr.social] hệ thống kiểm tra đang bận, bấm Kiểm tra lại, lần ' + (n + 1) + '/' + CONFIG.verifyBusyMaxRetries);
      setStatus('Hệ thống kiểm tra đang bận, bấm Kiểm tra lại (' + (n + 1) + '/' + CONFIG.verifyBusyMaxRetries + ')');
      btn.click();
      if (!verifying) {
        GM_setValue(RETURN_KEY, { ts: Date.now() });
        runVerify();
      }
    };

    const inactiveVisible = () =>
      [...document.querySelectorAll('body *')].some(
        (el) => isLeaf(el) && CONFIG.inactivePattern.test(leafText(el)) && isVisible(el)
      );
    let inactiveSince = 0;
    let inactiveStop = false;
    const checkInactive = () => {
      if (!CONFIG.reloadOnInactive || inactiveStop || !licensed()) return;
      if (!inactiveVisible()) {
        inactiveSince = 0;
        return;
      }
      if (!inactiveSince) {
        inactiveSince = Date.now();
        return;
      }
      if (Date.now() - inactiveSince < CONFIG.inactiveDebounceMs) return;
      const saved = GM_getValue(INACTIVE_KEY, null);
      const n =
        saved && Number.isFinite(saved.ts) && Date.now() - saved.ts < CONFIG.inactiveWindowMs
          ? Math.max(0, saved.n | 0)
          : 0;
      inactiveStop = true;
      if (n >= CONFIG.inactiveMaxReloads) {
        dbg('[pr.social] nhiệm vụ không còn hoạt động, đã tải lại ' + n + ' lần vẫn còn, dừng');
        reportError('Nhiệm vụ không còn hoạt động, tải lại ' + n + ' lần vẫn còn');
        setStatus('Dừng: tải lại nhiều lần vẫn báo nhiệm vụ không còn hoạt động');
        return;
      }
      GM_setValue(INACTIVE_KEY, { n: n + 1, ts: Date.now() });
      GM_deleteValue(FOLLOW_KEY);
      GM_deleteValue(VERIFY_KEY);
      GM_deleteValue(RETURN_KEY);
      closeIgTab();
      dbg('[pr.social] nhiệm vụ không còn hoạt động, tải lại trang để nhận nhiệm vụ mới, lần ' + (n + 1) + '/' + CONFIG.inactiveMaxReloads);
      setStatus('Nhiệm vụ không còn hoạt động, tải lại trang để nhận nhiệm vụ mới (' + (n + 1) + '/' + CONFIG.inactiveMaxReloads + ')');
      setTimeout(() => location.reload(), CONFIG.stepDelayMs);
    };

    let pageTextCache = '';
    let pageDirty = true;
    new MutationObserver(() => {
      pageDirty = true;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    const tick = () => {
      if (pageDirty) {
        pageDirty = false;
        pageTextCache = (document.body.textContent || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
      }
      const has = (needle) => pageTextCache.includes(needle);
      if (has('tạm nghỉ để giữ an toàn') || readPause()) checkPause();
      const onBreak = pausedNow() || has('tạm nghỉ để giữ an toàn');
      if (
        CONFIG.autoSelectInstagramTab &&
        !tabDone &&
        !tabGaveUp &&
        !tabLock &&
        !running &&
        !verifying &&
        !onBreak &&
        licensed() &&
        location.pathname.startsWith('/tasks') &&
        Date.now() - tabLastTry > 3000 &&
        needTab(true)
      ) {
        trySelectTab();
      }
      if (!onBreak && has('không thể bắt đầu nhiệm vụ')) checkStartError();
      else startErrSince = 0;
      if (!onBreak && has('bạn đang làm một nhiệm vụ khác')) checkOtherTask();
      else otherTaskSince = 0;
      if (!onBreak && has('bạn đã nhận nhiệm vụ này rồi')) checkAlreadyClaimed();
      else claimedSince = 0;
      if (!onBreak && has('nhiệm vụ không còn hoạt động')) checkInactive();
      else inactiveSince = 0;
      if (!onBreak && has('hệ thống kiểm tra đang bận')) checkVerifyBusy();
      else busySince = 0;
      const btn = document.getElementById('pr-top-task-btn');
      if (btn) {
        const hide =
          (has('nhiệm vụ tiếp theo') && !!findNextButton()) ||
          (has('kiểm tra lượt theo dõi') && !!findVerifyButton());
        btn.style.display = hide ? 'none' : '';
      }
    };
    setInterval(tick, 500);

    // ---- báo cho pr.social là tab này vẫn đang hiện ----
    const installPresence = () => {
      if (!CONFIG.keepPresence) return;
      try {
        const pdoc = unsafeWindow.document;
        Object.defineProperty(pdoc, 'hidden', { configurable: true, get: () => false });
        Object.defineProperty(pdoc, 'visibilityState', { configurable: true, get: () => 'visible' });
        try { pdoc.hasFocus = () => true; } catch (_) {}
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

    // ---- ghi lại lý do trang được tải: để biết lần tải lại là do trình duyệt hay do trang web ----
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      const info = { ts: Date.now(), type: nav ? nav.type : '?', wasDiscarded: !!document.wasDiscarded };
      dbg('[pr.social] tải trang: loại=' + info.type + ' wasDiscarded=' + info.wasDiscarded);
      const log = (GM_getValue('loadLog', []) || []).concat([info]).slice(-10);
      GM_setValue('loadLog', log);
      window.addEventListener('pageshow', (e) => dbg('[pr.social] pageshow persisted=' + e.persisted));
    } catch (_) {}

    // Trang là SPA: chờ danh sách render, chỉ tự chạy 1 lần cho mỗi lần vào /tasks.
    // Đang chờ/đang kiểm tra lượt theo dõi thì không chọn nhiệm vụ mới.
    // Trang vừa tải mà đã có cờ kiểm tra: đây là lượt quay lại, tuyệt đối không chọn nhiệm vụ mới.
    const loadedWithVerify = !!readFlag(VERIFY_KEY) || !!readFlag(RETURN_KEY);
    let autoDone = false;
    const tryAuto = () => {
      if (!CONFIG.autoRun || autoDone || !location.pathname.startsWith('/tasks')) return;
      if (loadedWithVerify || verifying || readFlag(VERIFY_KEY) || readFlag(RETURN_KEY)) return;
      if (runOnce()) autoDone = true;
    };

    licenseHooks.onActive = () => {
      addButton();
      runVerify();
      tryAuto();
    };
    dbg('pr.social khởi động v0.9.1, cờ KT=' + !!readFlag(VERIFY_KEY) + ' cờ về=' + !!readFlag(RETURN_KEY) + ' path=' + location.pathname);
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

  // =====================================================================
  // Phần 2: trang Instagram, chỉ chạy khi pr.social vừa cho phép đúng tài khoản này
  // =====================================================================
  const runInstagram = async () => {
    if (!CONFIG.autoFollow) return;
    if (!licensed()) {
      dbg('instagram: chưa có key hợp lệ, không chạy');
      licenseHooks.onActive = () => runInstagram();
      return;
    }

    const pending = readFlag(FOLLOW_KEY);
    dbg('instagram khởi động, cờ cho phép=' + JSON.stringify(pending ? pending.user : null) + ' path=' + location.pathname);
    if (!pending || !pending.user) return;
    const slug = (location.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
    if (slug !== pending.user) return; // không phải trang tài khoản của nhiệm vụ

    // Khớp chữ theo 2 cách: phần tử lá, hoặc chữ nằm TRỰC TIẾP trong phần tử (bỏ qua icon con).
    // Nút "Đang theo dõi" của Instagram thường có thêm icon mũi tên bên cạnh chữ nên không phải phần tử lá.
    const ownText = (el) =>
      flat([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(''));
    const matchLabel = (el, pattern) =>
      (isLeaf(el) && pattern.test(flat(leafText(el)))) || pattern.test(ownText(el));
    const hasLeaf = (root, pattern) =>
      [...root.querySelectorAll('*')].some((el) => matchLabel(el, pattern));
    // Phần tử nằm trong cùng hàng nút với "Nhắn tin" (leo tối đa 6 cấp).
    const inMessageRow = (el) => {
      let box = el;
      for (let i = 0; i < 6 && box.parentElement && box.parentElement !== document.body; i++) {
        box = box.parentElement;
        if (hasLeaf(box, CONFIG.messagePattern)) return true;
      }
      return false;
    };

    // Nút "Theo dõi" ở đầu trang cá nhân: cùng hàng với nút "Nhắn tin".
    const inHeaderZone = (el) => el.getBoundingClientRect().top + scrollY < innerHeight * 0.55;

    // strict=true: chỉ tính nút "Theo dõi" nằm cùng hàng với "Nhắn tin" (bỏ qua các nút Theo dõi trong mục gợi ý).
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

    // Khi không xác nhận được: ghi ra các nút đang hiện để biết Instagram đang ghi chữ gì.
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
      GM_deleteValue(FOLLOW_KEY); // chỉ bấm đúng 1 lần cho mỗi nhiệm vụ
      await sleep(CONFIG.stepDelayMs);
      dbg('[pr.social] bấm Theo dõi:', pending.user);
      setStatus('Đang theo dõi @' + pending.user);
      found.btn.click();

      // Tìm lại nút ở mỗi lần kiểm tra vì Instagram có thể thay nút cũ bằng nút mới:
      // đã theo dõi = hàng nút vẫn còn "Nhắn tin" nhưng không còn nút "Theo dõi".
      setStatus('Chờ Instagram xác nhận đang theo dõi @' + pending.user);
      const confirmFollow = () =>
        waitFor(
          () => (followingLabelVisible() && !findFollowButton(true) ? 'ok' : null),
          CONFIG.resultTimeoutMs,
          'chữ Đang theo dõi'
        );
      followed = !!(await confirmFollow());
      if (!followed) {
        const again = findFollowButton(messageVisible());
        if (again) {
          dbg('[pr.social] chưa thấy Đang theo dõi, bấm Theo dõi lại:', pending.user);
          again.click();
          followed = !!(await confirmFollow());
        }
      }
      dbg('[pr.social] xác nhận đã theo dõi:', followed);
      if (followed) setStatus('Đã theo dõi @' + pending.user + ', quay lại pr.social');
      else {
        dumpButtons();
        reportError('Không xác nhận được đã theo dõi @' + pending.user);
      }
    } else if (profileShown()) {
      GM_deleteValue(FOLLOW_KEY);
      dbg('[pr.social] không còn nút Theo dõi: coi như đã theo dõi từ trước');
      setStatus('@' + pending.user + ' đã theo dõi từ trước, quay lại pr.social');
      followed = true;
    } else {
      return; // chưa thấy trang cá nhân hiện ra, giữ cờ để tải lại trong 3 phút vẫn thử được
    }

    if (!CONFIG.autoReturn) return;
    if (!followed && !CONFIG.returnEvenIfUnconfirmed) return;

    GM_setValue(VERIFY_KEY, { ts: Date.now() }); // báo pr.social: có thể kiểm tra rồi
    await sleep(CONFIG.returnDelayMs);
    dbg('[pr.social] quay lại pr.social');

    window.close();
    await sleep(500);
    if (window.closed) return;

    const steps = pending.len ? history.length - pending.len : 0;
    if (steps >= 1 && steps < history.length) {
      dbg('[pr.social] lùi lại', steps, 'bước trong lịch sử');
      history.go(-steps);
    } else {
      dbg('[pr.social] không tính được số bước, lùi 1 bước');
      history.back();
    }
    await sleep(CONFIG.backFallbackMs);
    dbg('[pr.social] vẫn còn ở Instagram sau khi lùi lại, không chuyển hướng; bấm nút quay lại thủ công, cờ kiểm tra vẫn còn');
  };

  applySpeed(readSpeed());
  mountPanel();
  startLicense();
  if (location.hostname === 'pr.social') runPrSocial();
  else if (location.hostname.endsWith('instagram.com')) runInstagram();
})();
