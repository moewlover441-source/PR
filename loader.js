(() => {
  'use strict';
  const LOGIC_URL = 'https://raw.githubusercontent.com/moewlover441-source/PR/refs/heads/main/pr.js';
  const CACHE_KEY = 'wrapperCachedLogic';
  const CACHE_TS_KEY = 'wrapperCachedLogicTs';
  const TIMEOUT_MS = 10000;

  alert('LOADER: bắt đầu, URL trang=' + location.href);

  const run = (code, source) => {
    alert('LOADER: chuẩn bị chạy bản logic (' + source + '), dài ' + code.length + ' ký tự');
    try {
      (0, eval)(code);
      alert('LOADER: đã chạy xong bản logic (' + source + ') KHÔNG lỗi');
    } catch (e) {
      alert('LOADER LỖI khi chạy (' + source + '): ' + (e && e.message));
    }
  };

  const runFromCache = (reason) => {
    const cached = GM_getValue(CACHE_KEY, '');
    if (!cached) {
      alert('LOADER: ' + reason + ' — KHÔNG có bản lưu cũ để chạy tạm');
      return;
    }
    const ts = GM_getValue(CACHE_TS_KEY, 0);
    alert('LOADER: ' + reason + ' — chạy tạm bản lưu từ ' + new Date(ts).toLocaleString());
    run(cached, 'cache cũ');
  };

  GM_xmlhttpRequest({
    method: 'GET',
    url: LOGIC_URL + (LOGIC_URL.includes('?') ? '&' : '?') + 't=' + Date.now(),
    headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    timeout: TIMEOUT_MS,
    onload: (res) => {
      alert('LOADER: tải GitHub xong, HTTP ' + res.status + ', dài ' + (res.responseText || '').length);
      if (res.status !== 200 || !res.responseText || res.responseText.length < 100) {
        runFromCache('tải GitHub trả về HTTP ' + res.status + ' hoặc nội dung bất thường');
        return;
      }
      GM_setValue(CACHE_KEY, res.responseText);
      GM_setValue(CACHE_TS_KEY, Date.now());
      run(res.responseText, 'bản mới từ GitHub');
    },
    onerror: (e) => {
      alert('LOADER LỖI MẠNG khi tải GitHub: ' + JSON.stringify(e));
      runFromCache('lỗi mạng khi tải GitHub');
    },
    ontimeout: () => runFromCache('hết giờ khi tải GitHub'),
  });
})();
