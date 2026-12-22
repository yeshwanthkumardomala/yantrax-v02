/* YantraX time of day + announcements.
   - YXSchedule.greeting()       'Good morning' / 'Good afternoon' / 'Good evening'
   - YXSchedule.timeAntic()      an antic that suits the time (lunchtime yawns, sleepy evenings) or null
   - Announcements from Control Centre: at each reminder (e.g. 15 and 5 minutes before) and at the time,
     YantraX says it and a banner shows a countdown. Only one open YantraX tab speaks each one.
   YXSchedule.start({ head(), beforeSpeak(), page })   on the screen showing YantraX
   YXSchedule.say(text)          announce now (used by the phone remote and "Say now")
   YXSchedule.next()             { item, minutes } for the next announcement today, or null */
(function () {
  var S = function () { return window.YX ? YX.settings : null; };
  var LOCK = 'yantrax-announce-lock';

  function greeting(d) { var h = (d || new Date()).getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  function timeAntic(d) {
    if (S() && S().get('timeMoods') === false) return null;
    var h = (d || new Date()).getHours(), m = (d || new Date()).getMinutes(), t = h + m / 60;
    if (t >= 12.75 && t < 14.25 && Math.random() < 0.35) return Math.random() < 0.5 ? 'yawn' : 'think';   // after lunch
    if (t >= 18 && Math.random() < 0.3) return Math.random() < 0.5 ? 'yawn' : 'fakeSleep';                // evening
    if (t < 10 && Math.random() < 0.25) return 'celebrate';                                             // fresh morning
    return null;
  }
  function list() { var a = S() ? S().get('announcements') : []; return Array.isArray(a) ? a.filter(function (x) { return x && x.on !== false && /^\d{1,2}:\d{2}$/.test(x.time || '') && x.text; }) : []; }
  function at(item, d) { var p = item.time.split(':'), t = new Date(d || Date.now()); t.setHours(+p[0], +p[1], 0, 0); return t; }
  function next(now) {
    now = now || Date.now();
    var best = null;
    list().forEach(function (it) {
      var mins = (at(it, now) - now) / 60000;
      var maxR = Math.max.apply(null, [0].concat(it.remind || []));
      if (mins > -1 && (best === null || mins < best.minutes)) best = { item: it, minutes: mins, showBanner: mins <= Math.max(maxR, 0) + 0.01 };
    });
    return best;
  }

  /* ---------- speaking + banner ---------- */
  var opts = {}, banner = null, bannerT = null;
  function ensureBanner() {
    if (banner) return banner;
    banner = document.createElement('div'); banner.className = 'yx-announce'; banner.setAttribute('role', 'status'); banner.setAttribute('aria-live', 'polite');
    document.body.appendChild(banner);
    return banner;
  }
  function showBanner(title, sub, ms, compact) {
    var b = ensureBanner();
    b.classList.toggle('compact', !!compact);
    b.innerHTML = '<b>' + YX.esc(title) + '</b>' + (sub ? '<span>' + YX.esc(sub) + '</span>' : '');
    b.classList.add('on');
    clearTimeout(bannerT);
    if (ms) bannerT = setTimeout(function () { b.classList.remove('on'); }, ms);
  }
  function hideBanner() { if (banner) banner.classList.remove('on'); }

  function claim(key) {                 // one tab per announcement
    try {
      var cur = JSON.parse(localStorage.getItem(LOCK) || '{}');
      if (cur[key] && Date.now() - cur[key] < 120000) return false;
      cur[key] = Date.now();
      Object.keys(cur).forEach(function (k) { if (Date.now() - cur[k] > 6 * 3600000) delete cur[k]; });
      localStorage.setItem(LOCK, JSON.stringify(cur));
    } catch (e) {}
    return true;
  }
  var busy = false;
  function say(text, banTitle) {
    if (!text) return;
    var h = opts.head && opts.head();
    if (opts.beforeSpeak) opts.beforeSpeak();
    showBanner(banTitle || text, '', 0);
    busy = true;
    var end = function () { busy = false; if (h) { h.talk(false); h.mode('idle'); } setTimeout(function () { var n = next(); if (!n || !n.showBanner) hideBanner(); }, 4000); };
    if (h) { if (h.stopAntic) h.stopAntic(); h.mood('talking'); h.mode('explain'); }
    if (window.YXVoice) YXVoice.say(text, { style: 'normal', onStart: function () { if (h) h.talk(true); }, onEnd: end });
    else setTimeout(end, 3000);
  }
  function phrase(it, mins) {
    var t = it.text.replace(/[.!]+$/, '');
    if (mins <= 0) return 'Attention please! ' + t + ' is starting now.';
    return 'Attention please! ' + t + ' starts in ' + mins + ' minute' + (mins === 1 ? '' : 's') + '.';
  }

  var fired = {};
  function tick() {
    if (document.visibilityState !== 'visible') return;
    var now = Date.now(), day = new Date().toDateString();
    list().forEach(function (it) {
      var mins = (at(it, now) - now) / 60000;
      [0].concat(it.remind || []).forEach(function (r) {
        var key = day + '|' + it.id + '|' + r;
        if (fired[key]) return;
        if (mins <= r && mins > r - 1.5) {        // within the minute it's due (allow a little lateness)
          fired[key] = true;
          if (claim(key)) say(phrase(it, r), it.text + (r ? ' · in ' + r + ' min' : ' · now'));
        } else if (mins <= r - 1.5) fired[key] = true;   // already past: don't announce late
      });
    });
    var n = next(now);
    if (!busy) {
      if (n && n.showBanner && n.minutes > 0) showBanner(n.item.text, 'in ' + Math.max(1, Math.ceil(n.minutes)) + ' min · at ' + n.item.time, 0, true);
      else if (banner && banner.classList.contains('on') && !(n && n.minutes > -1 && n.minutes <= 0)) hideBanner();
    }
  }
  function start(o) {
    opts = o || {};
    window.addEventListener('storage', function (e) {          // "Say now" from Control Centre (another tab)
      if (e.key !== 'yantrax-announce-now' || !e.newValue || document.visibilityState !== 'visible') return;
      try { var m = JSON.parse(e.newValue); if (Date.now() - m.at < 10000 && claim('now|' + m.at)) say(m.text, m.title); } catch (er) {}
    });
    // don't replay reminders that were due more than a minute before this page opened
    var now = Date.now(), day = new Date().toDateString();
    list().forEach(function (it) { var mins = (at(it, now) - now) / 60000; [0].concat(it.remind || []).forEach(function (r) { if (mins <= r - 1) fired[day + '|' + it.id + '|' + r] = true; }); });
    setInterval(tick, 5000); setTimeout(tick, 800);
  }

  window.YXSchedule = { start: start, say: say, next: next, list: list, greeting: greeting, timeAntic: timeAntic, phrase: phrase };
})();
