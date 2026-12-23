/* YantraX ↔ CIRCUX OS link.
   When this YantraX is opened from CIRCUX (CIRCUX home → YantraX tile), it reads that event's projects, announcements and
   published results from CIRCUX's read-only feed. YantraX can never change anything in CIRCUX.
   Loaded by core.js only when a link key is saved (settings.circuxKey).

   YXCircux.active()            link key saved?
   YXCircux.feed()              latest feed (falls back to the last copy if CIRCUX can't be reached)
   YXCircux.projects()          the feed's projects in YantraX's shape (slug 'cx-…', qrUrl = the CIRCUX stand QR)
   YXCircux.prepare(onProgress) turn each project's PDF into slides (once per PDF version), kept on this laptop
   YXCircux.liveLine(p)         "Right now its temperature sensor reads 31 degrees." (or '')
   YXCircux.startSync({page})   poll every 15 s: new projects, new announcements (spoken), newly published winners
   YXCircux.announceWinners()   say the published winners now
   YXCircux.status()            { ok, at, error, count, origin } */
(function () {
  var CACHE = 'yantrax-circux-feed', SEEN = 'yantrax-circux-seen', GUESS = 'yantrax-circux-guess', STATUS = 'yantrax-circux-status', CLAIM = 'yantrax-circux-claim';
  var PALETTE = ['#f97316', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#eab308', '#ef4444'];
  var S = function () { return YX.settings; };
  function key() { return S().get('circuxKey') || ''; }
  function base() { return String(S().get('circuxBase') || '').trim().replace(/\/+$/, ''); }
  function origin() { return base() || location.origin; }
  function abs(u) { return u && u.charAt(0) === '/' ? base() + u : u; }
  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function hash(s) { var h = 0; s = String(s); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function slugOf(id) { return 'cx-' + String(id).replace(/[^a-z0-9]/gi, '').slice(0, 10).toLowerCase(); }
  function sentences(t, n) { var s = String(t || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/); return s.slice(0, n).join(' '); }

  function blocked() { return location.protocol === 'https:' && /^http:/i.test(origin()); }   // the browser won't let an https page read a local http address
  var status = jget(STATUS, { ok: false, at: 0, error: '', count: 0 });
  function setStatus(s) { s.origin = origin(); status = s; jset(STATUS, s); }

  function api(path, opt) {
    opt = opt || {};
    if (blocked()) return Promise.reject(new Error('This page is on https, so the browser blocks reading CIRCUX on the local network. Open YantraX from the CIRCUX laptop (CIRCUX home → YantraX tile).'));
    var h = { 'X-YantraX-Key': key() };
    if (opt.body) h['Content-Type'] = 'application/json';
    var ctl = window.AbortController ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, opt.timeout || 8000);
    return fetch(base() + path, { method: opt.method || 'GET', headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store', signal: ctl && ctl.signal })
      .then(function (r) {
        clearTimeout(t);
        if (r.status === 401) throw new Error('CIRCUX did not accept the link key. Open YantraX again from the CIRCUX home screen.');
        if (r.status === 429) throw new Error('Too many wrong keys — wait a minute.');
        if (!r.ok) throw new Error('CIRCUX answered ' + r.status);
        return r.json();
      }, function (e) { clearTimeout(t); throw new Error(e && e.name === 'AbortError' ? 'CIRCUX took too long to answer' : 'Can\'t reach CIRCUX at ' + origin()); });
  }

  function cached() { return jget(CACHE, null); }
  function feed() {
    return api('/api/yantrax/feed').then(function (f) {
      setStatus({ ok: true, at: Date.now(), error: '', count: f.projects.length });
      var old = cached();
      if (!old || old.version !== f.version) jset(CACHE, f);
      return f;
    }, function (e) {
      setStatus({ ok: false, at: status.at || 0, error: e.message, count: status.count || 0 });
      var c = cached(); if (c) return c;
      throw e;
    });
  }

  /* ---------- CIRCUX project → YantraX project ---------- */
  function placeholder(name, col) {     // no photo yet: the project's initials on its colour
    var ini = String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + col + '"/><stop offset="1" stop-color="#0b0d12"/></linearGradient></defs>' +
      '<rect width="800" height="600" fill="url(#g)"/><text x="400" y="360" text-anchor="middle" font-family="Space Grotesk,Arial,sans-serif" font-size="220" font-weight="700" fill="#fff" fill-opacity=".92">' +
      ini.replace(/[<&>"]/g, '') + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function map(f) {
    var G = jget(GUESS, {}), qr = {};
    var list = (f.projects || []).map(function (c) {
      var slug = slugOf(c.id), pdf = c.pdfs && c.pdfs[0], g = pdf && G[slug] && G[slug].sha === pdf.sha256 ? G[slug] : null;
      var desc = String(c.description || '').trim();
      var by = [c.team && 'by ' + c.team, c.school && 'from ' + c.school].filter(Boolean).join(' ');
      var how = g ? g.how || [] : [], parts = g ? g.parts || [] : [];
      var about = desc ? sentences(desc, 4) : g ? g.about || '' : '';
      var p = {
        slug: slug, name: c.name,
        tagline: [c.category, c.team].filter(Boolean).join(' · ') || (g && g.tagline) || 'Project at this event',
        about: about, how: how, parts: parts,
        accent: PALETTE[hash(c.id) % PALETTE.length],
        image: c.images && c.images[0] ? abs(c.images[0]) : g && g.photo ? g.photo : placeholder(c.name, PALETTE[hash(c.id) % PALETTE.length]),
        folder: '', local: false,
        qrUrl: c.qr_url || null,
        circux: { id: c.id, team: c.team, school: c.school, category: c.category, live: !!c.has_readings, online: !!c.online, pdf: pdf ? pdf.filename : null }
      };
      if (g && g.pages) { p.slides = 'local'; p.kioskMode = 'slides'; }
      p.narration = 'This is ' + c.name + (by ? ' ' + by : '') + '. ' + (about ? about + ' ' : '') +
        (how.length ? 'Here is how it works: ' + how.slice(0, 4).map(function (x) { return x.replace(/[.…]+$/, ''); }).join('. ') + '. ' : '') +
        (c.qr_url ? 'Scan the QR code to read more on your phone.' : '');
      if (c.qr_url) qr[slug] = c.qr_url;
      return p;
    });
    YX._qrOverride = qr;
    return list;
  }
  function projects() {
    return feed().then(map);
  }

  /* ---------- PDFs → slides (once per PDF version) ---------- */
  var libs = null;
  function loadLibs() {
    if (libs) return libs;
    var one = function (src) { return new Promise(function (res, rej) { if (document.querySelector('script[data-src="' + src + '"]')) return res(); var s = document.createElement('script'); s.src = src + '?v=' + YX.VERSION; s.dataset.src = src; s.onload = res; s.onerror = function () { rej(new Error('Couldn\'t load ' + src)); }; document.head.appendChild(s); }); };
    libs = Promise.all([window.YXSlides ? 0 : one('js/slides.js'), window.YXPdf ? 0 : one('js/pdfimport.js')]).catch(function (e) { libs = null; throw e; });
    return libs;
  }
  function smallPhoto(dataUrl) {
    return new Promise(function (res) {
      if (!dataUrl) return res(null);
      var im = new Image(); im.onload = function () { var k = Math.min(1, 640 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.75)); };
      im.onerror = function () { res(null); }; im.src = dataUrl;
    });
  }
  var preparing = null;
  function prepare(onProgress) {
    if (preparing) return preparing;
    var prog = onProgress || function () {};
    preparing = feed().then(function (f) {
      var G = jget(GUESS, {}), todo = [], keep = {};
      (f.projects || []).forEach(function (c) {
        var slug = slugOf(c.id), pdf = c.pdfs && c.pdfs[0];
        if (!pdf) return;
        keep[slug] = true;
        if (!G[slug] || G[slug].sha !== pdf.sha256) todo.push({ c: c, slug: slug, pdf: pdf });
      });
      var stale = Object.keys(G).filter(function (s) { return !keep[s]; });
      if (!todo.length && !stale.length) return 0;
      return loadLibs().then(function () {
        stale.forEach(function (s) { YXSlides.remove(s).catch(function () {}); delete G[s]; });
        var chain = Promise.resolve(), done = 0;
        todo.forEach(function (t, i) {
          chain = chain.then(function () {
            prog(i + 1, todo.length, t.c.name);
            return fetch(abs(t.pdf.url), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('PDF ' + r.status); return r.blob(); })
              .then(function (b) { return YXPdf.read(new File([b], t.pdf.filename || 'report.pdf', { type: 'application/pdf' })); })
              .then(function (r) {
                var gu = YXPdf.guess(r);
                return YXSlides.put(t.slug, r.pages.map(function (p, k) { return { img: p.img, text: gu.slides[k] || '' }; }))
                  .then(function () { return smallPhoto(r.photo); })
                  .then(function (photo) {
                    G[t.slug] = { sha: t.pdf.sha256, pages: r.pages.length, tagline: gu.tagline, about: gu.about, how: gu.how, parts: gu.parts, photo: photo, at: Date.now() };
                    if (!jset(GUESS, G)) { delete G[t.slug].photo; jset(GUESS, G); }
                    done++;
                  });
              })
              .catch(function (e) { console.warn('YantraX: could not turn the PDF of ' + t.c.name + ' into slides:', e && e.message); });
          });
        });
        return chain.then(function () { jset(GUESS, G); return done + stale.length; });
      });
    }).then(function (n) { preparing = null; return n; }, function (e) { preparing = null; throw e; });
    return preparing;
  }

  /* ---------- live readings in the explanation ---------- */
  var UNITS = { 'C': 'degrees', '°C': 'degrees', 'degC': 'degrees', 'cm': 'centimetres', 'mm': 'millimetres', '%': 'percent', 'V': 'volts', 'lux': 'lux', 'ppm': 'parts per million' };
  function num(v) { var n = +v; return Math.abs(n) >= 100 ? String(Math.round(n)) : String(Math.round(n * 10) / 10); }
  function liveLine(p) {
    if (!p || !p.circux || !p.circux.live || S().get('circuxLive') === false || !key()) return Promise.resolve('');
    var t = new Promise(function (res) { setTimeout(function () { res(''); }, 1800); });
    var q = api('/api/yantrax/readings/' + encodeURIComponent(p.circux.id), { timeout: 1700 }).then(function (r) {
      var rs = (r.readings || []).filter(function (x) { return x.channel !== 'led_mode' && isFinite(+x.value); }).slice(0, 2);
      if (!rs.length) return '';
      var val = function (x) { return num(x.value) + (x.unit ? ' ' + (UNITS[x.unit] || x.unit) : ''); };
      var name = function (x) { return String(x.channel).replace(/_/g, ' '); };
      var manual = rs.every(function (x) { return x.source === 'manual'; });
      if (manual) return 'Its last recorded ' + rs.map(function (x) { return name(x) + ' was ' + val(x); }).join(', and ') + '.';
      if (!r.online) return '';
      return 'Right now, its ' + rs.map(function (x) { return name(x) + ' reads ' + val(x); }).join(', and its ') + '.';
    }).catch(function () { return ''; });
    return Promise.race([q, t]);
  }

  /* ---------- announcements + winners ---------- */
  function claim(k) {
    var cur = jget(CLAIM, {}), now = Date.now();
    if (cur[k] && now - cur[k] < 10 * 60000) return false;
    cur[k] = now; Object.keys(cur).forEach(function (x) { if (now - cur[x] > 24 * 3600000) delete cur[x]; });
    jset(CLAIM, cur); return true;
  }
  function speak(text, title) {
    if (window.YXSchedule) YXSchedule.say(text, title);
    else if (window.YXVoice) YXVoice.say(text);
  }
  function winnersText(pub) {
    var top = (pub && pub.top || []).slice().sort(function (a, b) { return a.rank - b.rank; });
    if (!top.length) return '';
    var words = { 1: 'First place', 2: 'Second place', 3: 'Third place' };
    var groups = {};
    top.forEach(function (r) { (groups[r.rank] = groups[r.rank] || []).push(r.name + (r.team ? ', by ' + r.team : '')); });
    var parts = Object.keys(groups).map(Number).sort().filter(function (r) { return words[r]; }).map(function (r) {
      return words[r] + (groups[r].length > 1 ? ' is shared by ' + groups[r].join(' and ') : ' goes to ' + groups[r][0]);
    });
    return 'The results are in! ' + parts.join('. ') + '. Congratulations to every team!';
  }
  function announceWinners() {
    var f = cached();
    var t = f && winnersText(f.published);
    if (t) speak(t, 'Results are in!');
    return !!t;
  }
  function onFace() {
    var pg = document.body && document.body.getAttribute('data-page');
    return document.visibilityState === 'visible' && /^(home|kiosk|projects|booth)$/.test(pg || '');
  }
  function react(f) {
    var seen = jget(SEEN, null);
    if (!seen) { jset(SEEN, { ann: (f.announcements || []).map(function (a) { return a.id; }), pub: f.published ? f.published.at : null }); return; }   // first contact: don't replay old ones
    var fresh = (f.announcements || []).filter(function (a) { return seen.ann.indexOf(a.id) < 0; });
    var newPub = f.published && f.published.at !== seen.pub ? f.published : null;
    if (!fresh.length && !newPub) return;
    if (!onFace()) return;                    // a tab that shows YantraX will speak and mark them
    seen.ann = seen.ann.concat(fresh.map(function (a) { return a.id; })).slice(-200);
    if (newPub) seen.pub = newPub.at;
    jset(SEEN, seen);
    fresh.forEach(function (a, i) {
      if (S().get('circuxSpeakAnn') !== false && claim('ann|' + a.id)) setTimeout(function () { speak('Attention please! ' + String(a.text).replace(/[.!]*$/, '.'), a.text); }, i * 9000);
    });
    if (newPub && S().get('circuxWinners') !== false && claim('pub|' + newPub.at)) setTimeout(function () { speak(winnersText(newPub), 'Results are in!'); }, fresh.length * 9000 + 500);
  }

  /* ---------- visitor counts back to CIRCUX (numbers only) ---------- */
  function sendStats() {
    if (!window.YXStats) return Promise.resolve();
    var d = YXStats.day(), ex = 0;
    Object.keys(d.projects || {}).forEach(function (k) { ex += d.projects[k].explained || 0; });
    return api('/api/yantrax/stats', { method: 'POST', body: { day: d.date, visits: d.visits, people: d.people, longest: Math.round(d.longest || 0), avg: Math.round(d.avg || 0), explains: ex, remote: d.remote || 0, touch: d.touch || 0 } }).catch(function () {});
  }

  var syncing = false;
  function startSync(o) {
    if (syncing || !key()) return; syncing = true;
    var page = (o && o.page) || '', lastProj = null;
    var projSig = function (f) { return JSON.stringify((f.projects || []).map(function (c) { return [c.id, c.name, c.team, c.school, c.category, c.description, c.qr_url, c.images, (c.pdfs || []).map(function (x) { return x.sha256; })]; })); };
    var c0 = cached(); if (c0) lastProj = projSig(c0);
    function tick() {
      if (document.visibilityState !== 'visible' && page !== 'kiosk') return;
      feed().then(function (f) {
        var sig = projSig(f);
        if (lastProj !== null && sig !== lastProj) {
          YX._resetProjects && YX._resetProjects();
          if (page === 'home' || page === 'projects') location.reload();
          document.dispatchEvent(new Event('yx-projects-changed'));
        }
        lastProj = sig;
        react(f);
      }).catch(function () {});
    }
    setTimeout(tick, 1500); setInterval(tick, 15000);
    if (page === 'kiosk' || page === 'home') { setTimeout(sendStats, 20000); setInterval(sendStats, 5 * 60000); }
  }

  function disconnect() {
    [CACHE, SEEN, GUESS, STATUS, CLAIM].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    S().set({ circuxKey: '', circuxBase: '' });
  }

  window.YXCircux = {
    active: function () { return !!key(); }, feed: feed, projects: projects, map: map, cached: cached, prepare: prepare,
    liveLine: liveLine, startSync: startSync, announceWinners: announceWinners, winnersText: winnersText, sendStats: sendStats,
    status: function () { return jget(STATUS, status); }, blocked: blocked, origin: origin, disconnect: disconnect,
    slides: function () { return jget(GUESS, {}); }
  };
})();
