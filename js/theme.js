/* YantraX theme: dark or light, chosen before the page paints (loaded in <head>).
   Setting 'theme': 'auto' (follow the device) | 'dark' | 'light'.
   Stage screens (kiosk, booth, second screen: <html data-stage>) stay dark unless setting 'stageTheme' is 'follow'.
   YXTheme.set('dark'|'light'|'auto'), YXTheme.toggle(), YXTheme.current() → 'dark'|'light' */
(function () {
  var root = document.documentElement, KEY = 'yantrax-settings';
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function resolve(s) {
    s = s || read();
    if (root.hasAttribute('data-stage') && s.stageTheme !== 'follow') return 'dark';
    var t = s.theme || 'auto';
    if (t === 'auto') return mq && mq.matches ? 'light' : 'dark';
    return t === 'light' ? 'light' : 'dark';
  }
  function apply(s) {
    var t = resolve(s);
    root.setAttribute('data-theme', t);
    root.style.colorScheme = t;
    var m = document.querySelector('meta[name="theme-color"]:not([data-fixed])');
    if (m) m.setAttribute('content', t === 'light' ? '#eef2f7' : '#0c1119');
    return t;
  }
  function save(v) {
    var s = read(); s.theme = v;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
    if (window.YX && YX.settings) { try { YX.settings.set('theme', v); } catch (e) {} }
    return apply(s);
  }
  apply();
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { apply(); });
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(); });
  window.YXTheme = {
    current: function () { return root.getAttribute('data-theme') || 'dark'; },
    set: save,
    toggle: function () { return save(this.current() === 'dark' ? 'light' : 'dark'); },
    apply: apply
  };
})();
