(() => {
  'use strict';
  const LOGIC_URL = 'https://raw.githubusercontent.com/moewlover441-source/PR/refs/heads/main/pr.js';
  const CACHE_KEY = 'wrapperCachedLogic';
  const CACHE_TS_KEY = 'wrapperCachedLogicTs';
  const TIMEOUT_MS = 10000;

  console.log('[loader] bắt đầu, URL trang=' + location.href);

  const run = (code, source) => {
    console.log('[loader] chuẩn bị chạy bản logic (' + source + '), dài ' + code.length + ' ký tự');
    try {
      (0, eval)(code);
      console.log('[loader] đã chạy xong bản logic (' + source + ')');
    } catch (e) {
      console.error('[loader] lỗi khi chạy bản logic (' + source + '):', e && e.message, e && e.stack);
    }
  };

  const runFromCache = (reason) => {
    const cached = GM_getValue(CACHE_KEY, '');
    if (!cached) {
      console.error('[loader] ' + reason + ', không có bản lưu cũ để chạy tạm');
      return;
    }
    const ts = GM_getValue(CACHE_TS_KEY, 0);
    console.warn('[loader] ' + reason + ', chạy tạm bản lưu từ ' + new Date(ts).toLocaleString());
    run(cached, 'cache cũ');
  };

  GM_xmlhttpRequest({
    method: 'GET',
    url: LOGIC_URL + (LOGIC_URL.includes('?') ? '&' : '?') + 't=' + Date.now(),
    headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    timeout: TIMEOUT_MS,
    onload: (res) => {
      console.log('[loader] tải GitHub xong, HTTP ' + res.status + ', dài ' + (res.responseText || '').length);
      if (res.status !== 200 || !res.responseText || res.responseText.length < 100) {
        runFromCache('tải GitHub trả về HTTP ' + res.status + ' hoặc nội dung bất thường');
        return;
      }
      GM_setValue(CACHE_KEY, res.responseText);
      GM_setValue(CACHE_TS_KEY, Date.now());
      run(res.responseText, 'bản mới từ GitHub');
    },
    onerror: (e) => {
      console.error('[loader] lỗi mạng khi tải GitHub:', e);
      runFromCache('lỗi mạng khi tải GitHub');
    },
    ontimeout: () => runFromCache('hết giờ khi tải GitHub'),
  });
})();
