/* YantraX visitor stats — counted on this laptop only. No images, no faces, nothing sent anywhere.
   A "visit" = someone in front of YantraX (camera or ultrasonics) for at least 2 s; it ends after 4 s with nobody.

   YXStats.start({ page })     on the screen that shows YantraX (home, projects, kiosk)
   YXStats.track(kind, data)   'explain' {slug} · 'view' {slug} · 'quiz' {score, total} · 'remote' · 'touch'
   YXStats.days()              ['2026-12-22', …] newest first
   YXStats.day(date)           summary for that day
   YXStats.csv(date|'all')     CSV text for the event report
   YXStats.reset() */
(function () {
  var KEY = 'yantrax-stats', MAX_SESSIONS = 3000;
  var MIN_VISIT = 2000, END_AFTER = 4000;

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(db) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  function dayKey(t) { var d = new Date(t || Date.now()); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function blank() { return { visits: 0, people: 0, dwell: 0, longest: 0, hours: new Array(24).fill(0), projects: {}, quiz: { played: 0, correct: 0, total: 0 }, remote: 0, touch: 0, sessions: [] }; }
  function with_(fn, t) {
    var db = load(), k = dayKey(t);
    db[k] = db[k] || blank();
    fn(db[k]);
    save(db);
  }

  /* ---------- live visit detection (only on the visible YantraX screen) ---------- */
  var started = false, camFaces = 0, hwSome = false, since = 0, goneAt = 0, maxPeople = 0, counted = false;
  function present() { return camFaces > 0 || hwSome; }
  function tick() {
    if (document.visibilityState !== 'visible') return;
    var t = Date.now();
    if (present()) {
      goneAt = 0;
      if (!since) { since = t; maxPeople = 0; counted = false; }
      maxPeople = Math.max(maxPeople, camFaces || 1);
      if (!counted && t - since >= MIN_VISIT) {
        counted = true;
        with_(function (d) { d.visits++; d.hours[new Date(since).getHours()]++; });
      }
    } else if (since) {
      if (!goneAt) goneAt = t;
      if (t - goneAt >= END_AFTER) {
        if (counted) {
          var dur = Math.round((goneAt - since) / 1000), ppl = maxPeople || 1;
          with_(function (d) {
            d.people += ppl; d.dwell += dur; d.longest = Math.max(d.longest, dur);
            d.sessions.push([since, dur, ppl]);
            if (d.sessions.length > MAX_SESSIONS) d.sessions.splice(0, d.sessions.length - MAX_SESSIONS);
          }, since);
        }
        since = 0; goneAt = 0; counted = false;
      }
    }
  }

  function start(opts) {
    if (started) return;
    started = true;
    if (window.YXPresence) YXPresence.on(function (f) { camFaces = (f || []).length; });
    if (window.YXHW) YXHW.on(function (type, p) {
      if (type === 'presence') hwSome = !!(p.someone && (!window.YX || YX.settings.get('hwPresence') !== false));
      if (type === 'status' && p !== 'connected' && p !== 'simulated') hwSome = false;
    });
    setInterval(tick, 500);
    var lastTouch = 0;
    ['pointerdown', 'keydown'].forEach(function (ev) {
      window.addEventListener(ev, function () { var t = Date.now(); if (t - lastTouch > 15000) { lastTouch = t; track('touch'); } }, { passive: true });
    });
  }

  function track(kind, data) {
    data = data || {};
    with_(function (d) {
      if (kind === 'explain' || kind === 'view') {
        if (!data.slug) return;
        var p = d.projects[data.slug] = d.projects[data.slug] || { explained: 0, viewed: 0 };
        if (kind === 'explain') p.explained++; else p.viewed++;
      } else if (kind === 'quiz') { d.quiz.played++; d.quiz.correct += +data.score || 0; d.quiz.total += +data.total || 0; }
      else if (kind === 'remote') d.remote++;
      else if (kind === 'touch') d.touch++;
    });
  }

  function days() { return Object.keys(load()).sort().reverse(); }
  function day(k) {
    var d = load()[k || dayKey()] || blank();
    var busiest = -1, bmax = 0;
    d.hours.forEach(function (n, h) { if (n > bmax) { bmax = n; busiest = h; } });
    return {
      date: k || dayKey(), visits: d.visits, people: d.people, longest: d.longest,
      avg: d.sessions.length ? Math.round(d.dwell / d.sessions.length) : 0,
      busiest: busiest, hours: d.hours.slice(), projects: d.projects, quiz: d.quiz, remote: d.remote, touch: d.touch, sessions: d.sessions.slice()
    };
  }
  function csv(which) {
    var db = load(), keys = which === 'all' ? Object.keys(db).sort() : [which || dayKey()];
    var q = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var out = ['section,date,item,value_1,value_2,value_3'];
    keys.forEach(function (k) {
      var s = day(k);
      out.push(['summary', k, 'visits', s.visits].map(q).join(','));
      out.push(['summary', k, 'people', s.people].map(q).join(','));
      out.push(['summary', k, 'average_seconds', s.avg].map(q).join(','));
      out.push(['summary', k, 'longest_seconds', s.longest].map(q).join(','));
      out.push(['summary', k, 'busiest_hour', s.busiest >= 0 ? s.busiest + ':00' : ''].map(q).join(','));
      out.push(['summary', k, 'quiz_played', s.quiz.played, s.quiz.correct, s.quiz.total].map(q).join(','));
      out.push(['summary', k, 'phone_remote_sessions', s.remote].map(q).join(','));
      s.hours.forEach(function (n, h) { out.push(['hour', k, ('0' + h).slice(-2) + ':00', n].map(q).join(',')); });
      Object.keys(s.projects).forEach(function (slug) { var p = s.projects[slug]; out.push(['project', k, slug, p.explained, p.viewed].map(q).join(',')); });
      s.sessions.forEach(function (x) { out.push(['visit', k, new Date(x[0]).toLocaleTimeString([], { hour12: false }), x[1], x[2]].map(q).join(',')); });
    });
    return out.join('\n') + '\n';
  }
  function reset() { try { localStorage.removeItem(KEY); } catch (e) {} }

  window.YXStats = { start: start, track: track, days: days, day: day, csv: csv, reset: reset, dayKey: dayKey };
})();
