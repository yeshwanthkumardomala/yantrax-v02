/* YantraX core — shared by every page.
   - YX.version, YX.env ("test" on testy.v05.in / Vercel links, else "live")
   - YX.settings: device settings kept in this browser (QR target, Wi-Fi, kiosk, voice)
   - YX.loadEvent(), YX.loadProjects(): site data from event.json and projects/
   - YX.siteBase(), YX.qrBase(): addresses used for links and QR codes
   - Marks the active menu item, fills the version, shows the TEST SITE badge
   - Global keys: H home, P projects, K kiosk, C Control Centre
     (a page can handle keys first by setting window.YX_KEYS = function (e, key) { return true if handled }) */
(function () {
  var VERSION = '0.15.0';
  var LIVE = 'https://yantrax.v05.in/';
  var host = location.hostname;
  var env = (host === 'testy.v05.in' || /\.vercel\.app$/.test(host)) ? 'test' : 'live';

  /* ---------- Settings (this device only) ---------- */
  var KEY = 'yantrax-settings';
  var DEFAULTS = {
    qrTarget: 'this',      // this | live | custom
    qrCustom: '',          // e.g. http://192.168.29.10:8080/
    wifiSsid: '',
    wifiPass: '',
    kioskIdle: 60,         // seconds before the kiosk restarts its tour
    voiceRate: 0.98,
    voiceName: '',         // '' = best English voice available
    camera: 'off',         // 'on' = YantraX watches the person in front on this device
    cameraId: '',          // '' = default camera
    naughtyAfter: 10,      // seconds alone before the naughty antics start
    sleepAfter: 120,       // seconds alone before YantraX falls asleep
    hwAuto: true,          // connect the body-sensor board automatically when plugged in
    hwPresence: true,      // ultrasonics count as "someone is here" (works with or without camera)
    hwReact: true,         // bumps and tilts of the body make YantraX react
    hwRange: 120,          // cm: closer than this counts as a visitor
    gyro: 'on',            // phones: tilt the phone to move YantraX
    remote: 'on',          // let a paired phone control YantraX from this laptop
    remoteId: '',          // pairing code (made on first use), e.g. K7Q2MX
    remoteKey: '',         // pairing PIN, e.g. 4821
    voiceStyle: 'robot',   // robot | deep | tiny | radio | normal
    voiceAmount: 0.8,      // robot effect strength 0..1
    driveMax: 60,          // % top speed for driving
    driveStopCm: 25,       // stop driving forward when something is closer than this
    motorSim: false,       // drive a simulated robot until the Mega motor firmware is ready
    voiceVolume: 1,        // 0..1 loudness of YantraX's voice
    eventMode: 'normal',   // last event mode chosen (normal | busy | quiet | kids | judges)
    timeMoods: true,       // greetings and moods follow the time of day
    announcements: [],     // [{ id, text, time: 'HH:MM', remind: [15, 5], on: true }]
    tickerOn: true,        // scrolling line at the bottom of the kiosk
    tickerLines: '',       // extra ticker lines, one per line (sponsors, Wi-Fi tips …)
    listenClaps: false,    // laptop microphone: two claps wake YantraX
    listenWake: false,     // laptop microphone: "Hi YantraX" makes it greet (needs internet)
    lockPin: '',           // PIN for Control Centre and leaving the kiosk ('' = no lock)
    circuxKey: '',         // CIRCUX OS link key (set when YantraX is opened from the CIRCUX home screen)
    circuxBase: '',        // CIRCUX address ('' = the same address this page came from)
    circuxMix: false,      // also show YantraX's own projects next to the CIRCUX ones
    circuxSpeakAnn: true,  // say CIRCUX announcements aloud
    circuxWinners: true,   // announce the winners once an organiser publishes results in CIRCUX
    circuxLive: true,      // mention live sensor readings while explaining
    theme: 'auto',         // 'auto' (follow the device) | 'dark' | 'light'
    stageTheme: 'dark'     // kiosk, photo booth, second screen: 'dark' always, or 'follow' the theme
  };
  // Event modes: one tap changes several settings together
  var MODES = {
    normal: { label: 'Normal', note: 'Balanced for most of the day', set: { kioskIdle: 60, voiceRate: 0.98, voiceVolume: 1, naughtyAfter: 10, sleepAfter: 120, hwRange: 120, voiceStyle: 'robot', driveMax: 60 } },
    busy:   { label: 'Busy hall', note: 'Louder, quicker, tour restarts sooner, fewer antics', set: { kioskIdle: 30, voiceRate: 1.05, voiceVolume: 1, naughtyAfter: 30, sleepAfter: 600, hwRange: 90, driveMax: 40 } },
    quiet:  { label: 'Quiet', note: 'Softer, slower voice; naps sooner', set: { kioskIdle: 120, voiceRate: 0.92, voiceVolume: 0.55, naughtyAfter: 20, sleepAfter: 60, hwRange: 120, driveMax: 50 } },
    kids:   { label: 'Kids', note: 'Slower speech, playful antics, tiny-bot voice, gentle driving', set: { kioskIdle: 60, voiceRate: 0.9, voiceVolume: 1, naughtyAfter: 5, sleepAfter: 300, hwRange: 90, voiceStyle: 'tiny', driveMax: 35 } },
    judges: { label: 'Judges', note: 'Calm and professional: no antics, never sleeps, long pauses', set: { kioskIdle: 300, voiceRate: 0.95, voiceVolume: 1, naughtyAfter: 600, sleepAfter: 3600, hwRange: 160, voiceStyle: 'robot', driveMax: 50 } }
  };
  var listeners = [];
  function read() {
    var s = {};
    for (var k in DEFAULTS) s[k] = DEFAULTS[k];
    try {
      var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (saved) {
        for (var k2 in DEFAULTS) { if (k2 in saved) s[k2] = saved[k2]; }
      } else {
        // One-time import from the v0.2 stand-cards page
        var old = JSON.parse(localStorage.getItem('yantrax-cards') || 'null');
        if (old) { s.qrTarget = old.target || s.qrTarget; s.qrCustom = old.custom || ''; s.wifiSsid = old.ssid || ''; s.wifiPass = old.pass || ''; }
      }
    } catch (e) {}
    return s;
  }
  var current = read();
  // Opened from CIRCUX (home → YantraX tile): the link key arrives in the address fragment, which never reaches any server
  (function () {
    var m = /[#&]circux=([0-9a-f]{32})/i.exec(location.hash || '');
    if (!m) return;
    current.circuxKey = m[1].toLowerCase(); current.circuxBase = '';
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch (e) {}
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  })();
  var settings = {
    get: function (k) { return k ? current[k] : JSON.parse(JSON.stringify(current)); },
    set: function (k, v) {
      current[k] = v;
      try { localStorage.setItem(KEY, JSON.stringify(current)); } catch (e) {}
      listeners.forEach(function (fn) { fn(k, v); });
    },
    reset: function () {
      current = {}; for (var k in DEFAULTS) current[k] = DEFAULTS[k];
      try { localStorage.removeItem(KEY); } catch (e) {}
      listeners.forEach(function (fn) { fn(null); });
    },
    onChange: function (fn) { listeners.push(fn); },
    defaults: DEFAULTS,
    modes: MODES,
    applyMode: function (name) {
      var m = MODES[name]; if (!m) return false;
      for (var k in m.set) { current[k] = m.set[k]; }
      current.eventMode = name;
      try { localStorage.setItem(KEY, JSON.stringify(current)); } catch (e) {}
      listeners.forEach(function (fn) { fn(null); });
      return true;
    },
    activeMode: function () {
      for (var n in MODES) { var ok = true; for (var k in MODES[n].set) { if (current[k] !== MODES[n].set[k]) { ok = false; break; } } if (ok) return n; }
      return 'custom';
    }
  };
  // Keep other open tabs (e.g. kiosk on the monitor) in sync with Control Centre
  window.addEventListener('storage', function (e) {
    if (e.key === KEY) { current = read(); listeners.forEach(function (fn) { fn(null); }); }
  });

  /* ---------- Addresses ---------- */
  function siteBase() { return location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, ''); }
  function normalise(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (!/^https?:\/\//i.test(u)) u = 'http://' + u;
    return u.replace(/\/?$/, '/');
  }
  function qrBase() {
    var t = current.qrTarget;
    if (t === 'live') return LIVE;
    if (t === 'custom' && normalise(current.qrCustom)) return normalise(current.qrCustom);
    return siteBase();
  }
  function projectUrl(slug, base) {
    if (slug && window.YX && YX._qrOverride && YX._qrOverride[slug]) return YX._qrOverride[slug];   // CIRCUX stand QR
    return (base || qrBase()) + 'showcase.html' + (slug ? '#' + slug : '');
  }

  /* ---------- Data ---------- */
  function getJSON(url) {
    return fetch(url + (url.indexOf('?') < 0 ? '?v=' : '&v=') + VERSION, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' → ' + r.status);
      return r.json();
    });
  }
  var eventP = null, projectsP = null;
  function loadEvent() {
    if (!eventP) eventP = getJSON('event.json').catch(function () { return { name: 'Project Showcase', tagline: '' }; });
    return eventP;
  }
  function loadPublished() {
    return getJSON('projects/index.json').then(function (idx) {
      return Promise.all((idx.order || []).map(function (slug) {
        return getJSON('projects/' + slug + '/project.json').then(function (p) {
          p.slug = slug;
          p.folder = 'projects/' + slug + '/';
          p.image = p.folder + (p.image || 'photo.jpg');
          p.how = p.how || []; p.parts = p.parts || [];
          return p;
        });
      }));
    });
  }
  function loadProjects() {
    if (!projectsP) projectsP = (current.circuxKey ? circuxProjects() : loadPublished()).then(function (list) { return mergeLocal(list); });
    return projectsP;
  }
  /* ---------- CIRCUX OS link (js/circux.js is loaded only when a link key is saved) ---------- */
  var circuxP = null;
  function circuxReady() {
    if (!current.circuxKey) return Promise.resolve(null);
    if (window.YXCircux) return Promise.resolve(window.YXCircux);
    if (!circuxP) circuxP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = 'js/circux.js?v=' + VERSION;
      s.onload = function () { res(window.YXCircux); }; s.onerror = function () { circuxP = null; rej(new Error('circux.js failed to load')); };
      document.head.appendChild(s);
    });
    return circuxP;
  }
  function circuxProjects() {
    return circuxReady().then(function (C) { return C.projects(); }).then(function (list) {
      if (!current.circuxMix) return list;
      return loadPublished().then(function (own) { return list.concat(own); }, function () { return list; });
    }).catch(function (e) {
      console.warn('YantraX: CIRCUX projects unavailable, showing YantraX projects instead —', e && e.message);
      return loadPublished();
    });
  }

  /* ---------- Projects edited on this laptop (Control Centre → Projects) ----------
     Saved in this browser only; visitors' phones see them once they are published. */
  var LOCAL = 'yantrax-projects-local';
  function readLocal() { try { var v = JSON.parse(localStorage.getItem(LOCAL) || 'null'); return v && v.items ? v : { order: null, items: {} }; } catch (e) { return { order: null, items: {} }; } }
  function writeLocal(v) { localStorage.setItem(LOCAL, JSON.stringify(v)); projectsP = null; }
  function mergeLocal(list) {
    var L = readLocal(), by = {};
    list.forEach(function (p) { p.local = false; by[p.slug] = p; });
    Object.keys(L.items).forEach(function (slug) {
      var it = L.items[slug];
      if (it.deleted) { delete by[slug]; return; }
      var base = by[slug] || { slug: slug, folder: 'projects/' + slug + '/', how: [], parts: [] };
      var p = {}; for (var k in base) p[k] = base[k];
      ['name', 'tagline', 'accent', 'about', 'narration', 'how', 'parts', 'quiz', 'slides', 'kioskMode'].forEach(function (k) { if (it[k] !== undefined) p[k] = it[k]; });
      if (it.photo) p.image = it.photo;
      p.local = by[slug] ? 'edited' : 'new';
      by[slug] = p;
    });
    var order = (L.order || list.map(function (p) { return p.slug; })).filter(function (s) { return by[s]; });
    Object.keys(by).forEach(function (s) { if (order.indexOf(s) < 0) order.push(s); });
    return order.map(function (s) { return by[s]; });
  }
  var projectsLocal = {
    read: readLocal,
    save: function (slug, data) { var L = readLocal(); L.items[slug] = data; writeLocal(L); },
    remove: function (slug) { var L = readLocal(); L.items[slug] = { deleted: true }; writeLocal(L); },
    revert: function (slug) { var L = readLocal(); delete L.items[slug]; writeLocal(L); },
    order: function (slugs) { var L = readLocal(); L.order = slugs; writeLocal(L); },
    clear: function () { localStorage.removeItem(LOCAL); projectsP = null; },
    published: loadPublished
  };
  // Other open YantraX screens pick up edits: simple pages reload, the kiosk reloads when it is not mid-tour
  window.addEventListener('storage', function (e) {
    if (e.key !== LOCAL && e.key !== 'yantrax-circux-guess') return;
    projectsP = null;
    var pg = document.body && document.body.getAttribute('data-page');
    if (pg === 'home' || pg === 'projects') location.reload();
    document.dispatchEvent(new Event('yx-projects-changed'));
  });

  /* ---------- Helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var toastT;
  function toast(msg) {
    var t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }
  function loadError(el, err) {
    var local = location.protocol === 'file:';
    el.innerHTML = '<div class="state"><p><b>Couldn\'t load the projects.</b></p><p class="muted">' +
      (local ? 'Open the site through its web address (for example testy.v05.in) — files opened directly from disk can\'t load project data.'
             : 'Check the connection and reload the page.') + '</p></div>';
    if (window.console) console.warn('[YantraX]', err);
  }

  /* ---------- Page chrome ---------- */
  function chrome() {
    var page = document.body.getAttribute('data-section') || document.body.getAttribute('data-page');
    document.querySelectorAll('.yx-nav a[data-nav]').forEach(function (a) {
      var on = a.getAttribute('data-nav') === page;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page');
    });
    document.querySelectorAll('[data-yx-version]').forEach(function (el) { el.textContent = 'v' + VERSION; });
    document.querySelectorAll('[data-yx-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
    if (env === 'test') {
      var b = document.createElement('div');
      b.className = 'yx-env'; b.textContent = 'TEST SITE'; b.setAttribute('aria-label', 'This is the test site');
      document.body.appendChild(b);
      if (document.title.indexOf('[TEST]') !== 0) document.title = '[TEST] ' + document.title;
    }
  }

  /* ---------- Shortcut help: press ? on any page ---------- */
  var pageKeys = [];
  var GLOBAL_KEYS = [['H', 'Home'], ['P', 'Projects'], ['K', 'Kiosk'], ['C', 'Control Centre'], ['?', 'This list'], ['[  ]', 'Rotate the screen'], ['0', 'Reset rotation'], ['V', 'Orientation bar']];
  function shortcuts(groups) { pageKeys = groups || []; }
  function toggleHelp(force) {
    var el = document.getElementById('yx-keys');
    if (el && force !== true) { el.remove(); return; }
    if (el) return;
    el = document.createElement('div'); el.id = 'yx-keys'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Keyboard shortcuts');
    var own = document.body.getAttribute('data-keys') === 'own';
    var groups = pageKeys.concat(own ? [] : [['Everywhere', GLOBAL_KEYS]]);
    el.innerHTML = '<div class="yx-keys-box"><div class="yx-keys-head"><b>Keyboard shortcuts</b><button type="button" aria-label="Close">✕</button></div>' +
      groups.map(function (g) { return '<h4>' + esc(g[0]) + '</h4><div class="yx-keys-grid">' + g[1].map(function (k) { return '<div><kbd>' + esc(k[0]) + '</kbd><span>' + esc(k[1]) + '</span></div>'; }).join('') + '</div>'; }).join('') +
      '<p>Press <kbd>?</kbd> or <kbd>Esc</kbd> to close.</p></div>';
    el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('button')) el.remove(); });
    document.body.appendChild(el);
  }
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === '?') { e.preventDefault(); e.stopImmediatePropagation(); toggleHelp(); }
    else if (e.key === 'Escape' && document.getElementById('yx-keys')) { e.preventDefault(); e.stopImmediatePropagation(); toggleHelp(); }
  }, true);

  /* ---------- Global keys ---------- */
  var ROUTES = { h: ['home', 'index.html'], p: ['projects', 'showcase.html'], k: ['kiosk', 'kiosk.html'], c: ['admin', 'admin.html'] };
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    var key = e.key.toLowerCase();
    if (typeof window.YX_KEYS === 'function' && window.YX_KEYS(e, key)) return;
    if (document.body.getAttribute('data-keys') === 'own') return;
    var to = ROUTES[key];
    if (to && document.body.getAttribute('data-page') !== to[0]) { location.href = to[1]; }
  });

  window.YX = {
    version: VERSION, env: env, LIVE: LIVE,
    settings: settings,
    siteBase: siteBase, qrBase: qrBase, projectUrl: projectUrl, normaliseUrl: normalise,
    getJSON: getJSON, loadEvent: loadEvent, loadProjects: loadProjects, projectsLocal: projectsLocal,
    esc: esc, toast: toast, loadError: loadError, shortcuts: shortcuts, showShortcuts: toggleHelp,
    VERSION: VERSION, circuxReady: circuxReady, _resetProjects: function () { projectsP = null; }
  };
  // Dark / light switch next to the page navigation (js/theme.js applies it before paint)
  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/></svg>';
  function themeButton(btn) {
    var t = window.YXTheme ? YXTheme.current() : 'dark';
    btn.innerHTML = t === 'dark' ? SUN : MOON;
    btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    btn.title = btn.getAttribute('aria-label');
  }
  document.addEventListener('DOMContentLoaded', function () {
    if (!window.YXTheme || document.documentElement.hasAttribute('data-stage')) return;
    document.querySelectorAll('.yx-nav').forEach(function (nav) {
      if (nav.querySelector('.yx-theme')) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'yx-theme' + (nav.closest('.ui') ? ' glass' : '');
      themeButton(b);
      b.addEventListener('click', function () {
        var root = document.documentElement; root.classList.add('yx-theming');
        YXTheme.toggle(); themeButton(b);
        setTimeout(function () { root.classList.remove('yx-theming'); }, 60);
      });
      nav.appendChild(b);
    });
  });
  settings.onChange(function (k) { if ((k === 'theme' || k === 'stageTheme' || k === null) && window.YXTheme) { YXTheme.apply(); document.querySelectorAll('.yx-theme').forEach(themeButton); } });

  // Pages that show YantraX keep in step with CIRCUX (new projects, announcements, published winners)
  document.addEventListener('DOMContentLoaded', function () {
    var pg = document.body && document.body.getAttribute('data-page');
    if (current.circuxKey && /^(home|kiosk|projects|booth|admin)$/.test(pg || '')) circuxReady().then(function (C) { if (C) C.startSync({ page: pg }); }).catch(function () {});
  });

  /* ---------- Offline copy + install as an app ---------- */
  var installEvt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; document.dispatchEvent(new Event('yx-installable')); });
  window.YX.canInstall = function () { return !!installEvt; };
  window.YX.install = function () { if (!installEvt) return Promise.resolve(false); var e = installEvt; installEvt = null; e.prompt(); return e.userChoice.then(function (c) { return c.outcome === 'accepted'; }); };
  window.YX.offlineStatus = function () {
    return new Promise(function (res) {
      if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return res(null);
      var done = false, ch = function (ev) { if (ev.data && ev.data.type === 'status' && !done) { done = true; navigator.serviceWorker.removeEventListener('message', ch); res(ev.data); } };
      navigator.serviceWorker.addEventListener('message', ch);
      navigator.serviceWorker.controller.postMessage('status');
      setTimeout(function () { if (!done) res(null); }, 1500);
    });
  };
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', chrome);
  else chrome();
})();
