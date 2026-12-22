/* YantraX environment label.
   Shows a small "TEST SITE" badge on testy.v05.in (and Vercel preview links),
   and nothing on the live site yantrax.v05.in. */
(function () {
  var h = location.hostname;
  var isTest = h === 'testy.v05.in' || /\.vercel\.app$/.test(h);
  window.YANTRAX_ENV = isTest ? 'test' : 'live';
  if (!isTest) return;

  function add() {
    var b = document.createElement('div');
    b.className = 'yx-env';
    b.textContent = 'TEST SITE';
    b.setAttribute('aria-label', 'This is the test site');
    b.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:2000;' +
      'background:#facc15;color:#1a1300;font:700 11px/1 "JetBrains Mono",ui-monospace,monospace;' +
      'letter-spacing:.12em;padding:5px 10px;border-radius:999px;pointer-events:none;' +
      'box-shadow:0 4px 14px rgba(0,0,0,.4)';
    document.body.appendChild(b);
    var st = document.createElement('style');
    st.textContent = '@media print{.yx-env{display:none !important}}';
    document.head.appendChild(st);
    if (document.title.indexOf('[TEST]') !== 0) document.title = '[TEST] ' + document.title;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add);
  else add();
})();
