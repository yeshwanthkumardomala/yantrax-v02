/* YantraX phone remote — laptop side and pairing helpers.
   Every YantraX page on the laptop takes part, so the phone stays connected whichever page is open:
   - one tab LEADS: it holds the link to the phone (WebRTC through the free PeerJS service);
     if it closes or changes page, another open tab takes over straight away (Web Locks)
   - every tab is an AGENT: it reports what it shows and carries out commands
   - commands go to the best tab: the one showing YantraX (kiosk > home > booth > projects > Control Centre),
     preferring the visible one; driving goes to the tab that has the motors
   Only a browser where Control Centre created a pairing code takes part (never visitors' phones).

   YXRemote.code()          { id: 'K7Q2MX', key: '4821', text: 'K7Q2MX-4821' } (made on first use)
   YXRemote.url()           link for the phone (QR)
   YXRemote.newCode() · YXRemote.kick() · YXRemote.status() · YXRemote.onStatus(fn)
   YXRemote.host(hooks)     join on this page. hooks = { page, head(), brain(), projects(): Promise<[{name}]>,
       project(i), next(), prev(), pause(), explain(), list(), kioskState(), beforeSpeak(), hush(),
       slide({v:'next'|'prev'|'go', n}), slideImage(), snap() } */
(function () {
  var PREFIX = 'yantrax-v02-';
  var STATUS_KEY = 'yantrax-remote-status', CMD_KEY = 'yantrax-remote-cmd';
  var ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var PRIO = { kiosk: 50, home: 40, booth: 35, projects: 30, admin: 20, screen2: 10, report: 5, cards: 5, news: 5 };
  var PAGES = { home: 'index.html', projects: 'showcase.html', kiosk: 'kiosk.html', booth: 'booth.html', admin: 'admin.html' };
  var S = function () { return window.YX ? YX.settings : null; };

  // window.YX_PEER_OPTS lets a test page use its own PeerJS server; normal use = the free PeerJS cloud
  // Several STUN servers find the direct route; TURN relays carry the link when phone and laptop are on different networks
  var ICE = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
    { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turns:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }
  ];
  function peerOpts() { var o = { debug: 0, pingInterval: 4000, config: { iceServers: ICE } }; var x = window.YX_PEER_OPTS; if (x) for (var k in x) o[k] = x[k]; return o; }
  function rnd(n, chars) {
    var a = new Uint32Array(n); crypto.getRandomValues(a);
    var out = ''; for (var i = 0; i < n; i++) out += chars[a[i] % chars.length];
    return out;
  }
  function hasCode() { var s = S(); return /^[A-Z2-9]{6}$/.test(s.get('remoteId') || '') && /^\d{4}$/.test(s.get('remoteKey') || ''); }
  function code() {
    var s = S();
    var id = s.get('remoteId'), key = s.get('remoteKey');
    if (!/^[A-Z2-9]{6}$/.test(id || '')) { id = rnd(6, ABC); s.set('remoteId', id); }
    if (!/^\d{4}$/.test(key || '')) { key = rnd(4, '0123456789'); s.set('remoteKey', key); }
    return { id: id, key: key, text: id + '-' + key };
  }
  function newCode() { var s = S(); s.set('remoteId', rnd(6, ABC)); s.set('remoteKey', rnd(4, '0123456789')); return code(); }
  function url() {
    var c = code();
    var base = window.YX ? YX.siteBase() : location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
    return base + 'remote.html#' + c.text;
  }
  function status() {
    var st = {};
    try { st = JSON.parse(localStorage.getItem(STATUS_KEY) || '{}'); } catch (e) {}
    st.alive = !!st.at && Date.now() - st.at < 12000;
    if (!st.alive) { st.host = 'none'; st.phone = null; }
    return st;
  }
  function onStatus(fn) {
    window.addEventListener('storage', function (e) { if (e.key === STATUS_KEY) fn(status()); });
    var iv = setInterval(function () { fn(status()); }, 4000);
    fn(status());
    return function () { clearInterval(iv); };
  }
  function kick() { try { localStorage.setItem(CMD_KEY, JSON.stringify({ kick: Date.now() })); } catch (e) {} }

  /* ================================================================== */
  function host(hooks, R) {
    hooks = hooks || {};
    R = R || { state: 'off', role: 'agent' };
    if (!hasCode()) {                     // not set up on this browser (e.g. a visitor's phone): join once Control Centre makes a code
      R.debug = function () { return { state: 'off' }; }; R.push = R.attachHead = R.close = R.publish = R.toPhone = function () {};
      var wait = function (e) { if (e.key === 'yantrax-settings' && hasCode()) { window.removeEventListener('storage', wait); host(hooks, R); } };
      window.addEventListener('storage', wait);
      return R;
    }
    var tab = rnd(8, ABC), page = hooks.page || 'home', focusAt = document.hasFocus() ? Date.now() : 0;
    var bc = window.BroadcastChannel ? new BroadcastChannel('yantrax-remote') : null;
    window.addEventListener('focus', function () { focusAt = Date.now(); publish(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') focusAt = Date.now(); publish(); });
    function head() { return hooks.head ? hooks.head() : null; }
    function brain() { return hooks.brain ? hooks.brain() : null; }

    /* ======================= AGENT (every tab) ======================= */
    var colour = '', lists = { projects: [] }, lastWarn = 0;
    var pttOn = false, speaking = false, holdT = null, heldFrom = null;
    var explaining = false, explainT = null, explainPaused = null;
    if (hooks.projects) hooks.projects().then(function (l) { lists.projects = (l || []).map(function (x) { return x.name; }); publish(); }).catch(function () {});
    function rank() {
      return (document.visibilityState === 'visible' ? 1000 : 0) + (PRIO[page] || 1) + (head() ? 100 : 0) + (focusAt ? Math.min(9, (focusAt / 1e12) % 10) : 0);
    }
    function localState() {
      var h = head(), b = brain(), hw = window.YXHW, mo = window.YXMotors, mods = window.YXBuddyLists || {};
      return {
        tab: tab, page: page, rank: rank(), focusAt: focusAt, face: !!h,
        lists: { projects: lists.projects, moods: h ? (mods.moods || []) : [], antics: h ? (mods.antics || []) : [],
          announcements: window.YXSchedule ? YXSchedule.list().map(function (x) { return { id: x.id, text: x.text, time: x.time }; }) : [] },
        st: {
          page: page, mood: h ? h.getMood() : '', colour: colour, brain: b ? b.state : '', talking: speaking || pttOn,
          kiosk: hooks.kioskState ? hooks.kioskState() : null, sound: window.YXVoice ? YXVoice.ready() : false,
          hw: hw ? { status: hw.status, presence: hw.presence, d: hw.data && hw.data.d, tilt: hw.data && hw.data.p != null ? [hw.data.p / 10, hw.data.r / 10] : null } : null,
          motors: mo ? { status: mo.status, left: mo.state.left, right: mo.state.right, blocked: mo.state.blocked } : null,
          eventMode: S().activeMode()
        }
      };
    }
    function publish() {
      var a = localState();
      if (L.on) L.agentUpdate(a); else if (bc) bc.postMessage({ t: 'agent', a: a });
    }
    function toPhone(m) { if (L.on) L.send(m); else if (bc) bc.postMessage({ t: 'toPhone', m: m }); }

    // While someone talks through YantraX from the phone: no antics, no personality, explaining face and gestures only
    function beginExplain() {
      var h = head(), b = brain(); if (!h) return;
      clearTimeout(explainT);
      if (!explaining) { explaining = true; if (b) { explainPaused = b.paused; b.pause(true); } }
      if (h.stopAntic) h.stopAntic();
      h.mood('talking'); h.mode('explain');
    }
    function endExplain(delay) {
      clearTimeout(explainT);
      explainT = setTimeout(function () {
        if (!explaining) return;
        var h = head(), b = brain();
        explaining = false;
        if (h) { h.talk(false); h.mode('idle'); h.mood('happy'); }
        if (b && explainPaused !== null && heldFrom === null) b.pause(explainPaused);
        explainPaused = null;
        publish();
      }, delay == null ? 1200 : delay);
    }
    // a face command from the phone pauses the personality (naughty antics etc.) for 20 s
    function holdBrain(b) {
      if (!b) return;
      if (heldFrom === null) heldFrom = b.paused;
      b.pause(true);
      clearTimeout(holdT);
      holdT = setTimeout(function () { b.pause(heldFrom); heldFrom = null; }, 20000);
    }
    function releaseBrain(b) { if (b && heldFrom !== null) { clearTimeout(holdT); b.pause(heldFrom); heldFrom = null; } }
    function whenFree(h, fn) { var t0 = Date.now(); (function w() { if (!h.busy() || Date.now() - t0 > 4000) fn(); else setTimeout(w, 120); })(); }
    function warnSound() {
      if (Date.now() - lastWarn < 8000) return;
      lastWarn = Date.now();
      toPhone({ t: 'note', text: 'The laptop has blocked sound until someone taps or clicks its screen once.' });
    }
    function noMotors() {
      if (Date.now() - lastWarn < 5000) return;
      lastWarn = Date.now();
      toPhone({ t: 'note', text: 'Motors aren\'t connected yet. Turn on the motor simulator in Control Centre to try driving.' });
    }
    function act(m) {                      // carry out a command on THIS tab
      var h = head(), b = brain();
      switch (m.t) {
        case 'mood': if (h) { holdBrain(b); h.talk(false); whenFree(h, function () { h.mood(m.v); publish(); }); } break;
        case 'antic': if (h) { holdBrain(b); whenFree(h, function () { h.react(m.v); }); } break;
        case 'mode':
          if (!h) break;
          if (m.v !== 'explain') releaseBrain(b);
          if (m.v === 'explain') { beginExplain(); h.talk(true); setTimeout(function () { if (!pttOn && !speaking) { h.talk(false); endExplain(0); } }, 6000); }
          else if (m.v === 'idle') { h.talk(false); h.mode('idle'); if (b) b.wake(); }
          else if (m.v === 'sleep') { h.talk(false); h.mode('idle'); if (b) b.nap(); h.mood('sleepy'); }
          else if (m.v === 'naughty') { h.talk(false); h.mode('idle'); if (b) { b.pause(false); b.naughty(); } }
          break;
        case 'look': if (h) h.look(m.x, m.y); break;
        case 'slide': if (hooks.slide) hooks.slide(m); break;                 // PDF slides: next / prev / go to n
        case 'slideReq': if (hooks.slideImage) hooks.slideImage(); break;     // the phone wants the current slide picture
        case 'photo':                       // only the photo booth tab gets this (see routeBooth)
          if (!hooks.snap) { toPhone({ t: 'note', text: 'Open the Photo booth on the laptop first (Laptop screen → Booth).' }); break; }
          var r = hooks.snap();
          if (r !== true) toPhone({ t: 'note', text: r === 'photo showing' ? 'A photo is waiting to be scanned — press Done on the laptop first.' : r === 'counting' ? 'Already counting down…' : r === 'cooldown' ? 'Just a moment — try again in a few seconds.' : r === 'no camera' ? 'The booth camera isn\'t on.' : 'The booth isn\'t ready.' });
          else toPhone({ t: 'note', text: '📸 3… 2… 1…' });
          break;
        case '_talk': if (h) h.talk(!!m.on); break;
        case 'nav':
          if (m.v === page) break;
          toPhone({ t: 'note', text: 'Switching the laptop to ' + m.v + '… tap the laptop screen once if sound stops.' });
          setTimeout(function () { location.href = PAGES[m.v] || 'index.html'; }, 250);
          break;
        case 'show':
          if (m.v === 'project' && hooks.project) hooks.project(+m.n);
          else if (m.v === 'next' && hooks.next) hooks.next();
          else if (m.v === 'prev' && hooks.prev) hooks.prev();
          else if (m.v === 'pause' && hooks.pause) hooks.pause();
          else if (m.v === 'explain' && hooks.explain) hooks.explain();
          else if (m.v === 'list' && hooks.list) hooks.list();
          else if (!hooks.project) toPhone({ t: 'note', text: 'This laptop page can\'t show projects. Switch it to Kiosk or Projects.' });
          setTimeout(publish, 300);
          break;
        case 'say':
          if (!window.YXVoice) break;
          if (hooks.beforeSpeak) hooks.beforeSpeak();
          if (!YXVoice.ready()) warnSound();
          YXVoice.say(m.text, {
            style: m.style || S().get('voiceStyle'),
            onStart: function () { speaking = true; beginExplain(); if (h) h.talk(true); publish(); },
            onEnd: function () { speaking = false; if (h) h.talk(false); if (!pttOn) endExplain(900); toPhone({ t: 'said' }); publish(); }
          });
          break;
        case 'hush':
          if (window.YXVoice) YXVoice.hush();
          if (hooks.hush) hooks.hush();
          speaking = false; pttOn = false; endExplain(0);
          break;
        case 'ptt':
          if (m.on) { pttOn = true; if (hooks.beforeSpeak) hooks.beforeSpeak(); if (window.YXVoice) YXVoice.hush(); if (window.YXVoice && !YXVoice.ready()) warnSound(); beginExplain(); }
          else { pttOn = false; endExplain(1500); }
          publish();
          break;
        case 'drive':
          if (!window.YXMotors || YXMotors.status === 'none') { noMotors(); break; }
          YXMotors.drive(m.x, m.y, m.s);
          break;
        case 'turn':
          if (!window.YXMotors || YXMotors.status === 'none') { noMotors(); break; }
          YXMotors.turn(m.deg);
          break;
        case 'stop': if (window.YXMotors) YXMotors.stop(); break;
        case 'announce':
          if (!window.YXSchedule) { toPhone({ t: 'note', text: 'Open Home or Kiosk on the laptop for announcements.' }); break; }
          if (m.text) YXSchedule.say(String(m.text).slice(0, 300));
          else { var it = YXSchedule.list().filter(function (x) { return x.id === m.id; })[0]; if (it) { var p = it.time.split(':'), t = new Date(); t.setHours(+p[0], +p[1], 0, 0); YXSchedule.say(YXSchedule.phrase(it, Math.max(0, Math.round((t - Date.now()) / 60000))), it.text); } }
          break;
        case 'eventMode': if (S().applyMode(m.v)) { toPhone({ t: 'note', text: S().modes[m.v].label + ' mode is on' }); publish(); } break;
        case '_phoneGone': pttOn = false; endExplain(0); if (window.YXMotors) YXMotors.stop(); break;
      }
    }
    if (bc) bc.onmessage = function (e) {
      var d = e.data || {};
      if (d.t === 'cmd' && d.to === tab) act(d.m);
      else if (d.t === 'roll') publish();
      else if (L.on) L.fromBus(d);
    };
    function watchMood(h2) { if (h2 && h2.onMood) h2.onMood(function (n, col) { colour = col; setTimeout(publish, 50); }); }
    watchMood(head());
    if (window.YXHW) YXHW.on(function (t) { if (t === 'presence' || t === 'status') publish(); });
    var thr = 0;
    if (window.YXMotors) YXMotors.on(function () { var n = Date.now(); if (n - thr > 250) { thr = n; publish(); } });
    setInterval(publish, 1500);

    /* ======================= LEADER (one tab) ======================= */
    var L = { on: false };
    var peer = null, ctl = null, retryT = null, live = null, camCall = null, camStream = null, sinceAt = 0, phoneName = null, lastMsgAt = 0;
    var agents = {}, c = code();
    function writeStatus(hs) {
      if (!L.on) return;
      R.state = hs || R.state;
      var tg = pick();
      try { localStorage.setItem(STATUS_KEY, JSON.stringify({ host: R.state, page: tg ? tg.page : page, phone: ctl ? phoneName : null, since: ctl ? sinceAt : 0, at: Date.now() })); } catch (e) {}
    }
    L.send = function (m) { if (ctl && ctl.open) { try { ctl.send(m); } catch (e) {} } };
    L.agentUpdate = function (a) { agents[a.tab] = { a: a, at: Date.now() }; L.push(); };
    L.fromBus = function (d) {
      if (d.t === 'agent') { var had = agents[d.a.tab]; agents[d.a.tab] = { a: d.a, at: Date.now() }; if (!had) L.welcome(); else L.push(); }
      else if (d.t === 'toPhone') L.send(d.m);
      else if (d.t === 'bye') { delete agents[d.tab]; L.push(); }
    };
    function pick(kind) {                 // best tab for a command
      agents[tab] = { a: localState(), at: Date.now() };
      var list = Object.keys(agents).map(function (k) { return agents[k]; }).filter(function (x) { return Date.now() - x.at < 6000; }).map(function (x) { return x.a; });
      if (kind === 'motors') { var m = list.filter(function (a) { return a.st.motors && a.st.motors.status !== 'none'; }); if (m.length) list = m; }
      list.sort(function (x, y) { return y.rank - x.rank || y.focusAt - x.focusAt; });
      return list[0] || null;
    }
    function routeBooth(m) {              // a photo must go to a booth tab, never to the kiosk even if it ranks higher
      agents[tab] = { a: localState(), at: Date.now() };
      var list = Object.keys(agents).map(function (k) { return agents[k]; }).filter(function (x) { return Date.now() - x.at < 6000 && x.a.page === 'booth'; })
        .map(function (x) { return x.a; }).sort(function (x, y) { return y.rank - x.rank; });
      var tg = list[0];
      if (!tg) { L.send({ t: 'note', text: 'Open the Photo booth on the laptop first (Laptop screen → Booth).' }); return; }
      if (tg.tab === tab) act(m); else if (bc) bc.postMessage({ t: 'cmd', to: tg.tab, m: m });
    }
    function route(m, kind) {
      var tg = pick(kind);
      if (!tg || tg.tab === tab) act(m);
      else if (bc) bc.postMessage({ t: 'cmd', to: tg.tab, m: m });
    }
    var pushT = 0;
    L.push = function () {
      if (!ctl) return;
      var now = Date.now(); if (now - pushT < 120) return; pushT = now;
      var tg = pick(); if (!tg) return;
      var st = {}; for (var k in tg.st) st[k] = tg.st[k];
      st.t = 'state'; st.cam = !!camCall; st.talking = st.talking || !!live;
      var mot = pick('motors'); if (mot && mot.st.motors) st.motors = mot.st.motors;
      L.send(st);
      if (tg.tab !== lastWelcomeTab) L.welcome();
    };
    var lastWelcomeTab = null;
    L.welcome = function () {
      if (!ctl) return;
      var tg = pick(); if (!tg) return;
      lastWelcomeTab = tg.tab;
      L.send({
        t: 'welcome', page: tg.page, version: window.YX ? YX.version : '',
        projects: tg.lists.projects || [], moods: tg.lists.moods || [], antics: tg.lists.antics || [],
        style: S().get('voiceStyle'), amount: S().get('voiceAmount'), driveMax: S().get('driveMax'),
        modes: Object.keys(S().modes).map(function (k) { return [k, S().modes[k].label]; }),
        announcements: tg.lists.announcements || []
      });
      pushT = 0; setTimeout(L.push, 30);
    };

    function open() {
      clearTimeout(retryT);
      if (S().get('remote') === 'off') { writeStatus('off'); return; }
      c = code();
      peer = new Peer(PREFIX + c.id.toLowerCase(), peerOpts());
      peer.on('open', function () { writeStatus('ready'); });
      peer.on('connection', onConn);
      peer.on('call', onCall);
      peer.on('disconnected', function () { if (peer && !peer.destroyed) setTimeout(function () { try { peer.reconnect(); } catch (e) {} }, 1500); });
      peer.on('error', function (e) {
        if (e.type === 'unavailable-id') { writeStatus('busy'); retry(2500); }          // the previous page's address is still being released
        else if (/network|server-error|socket-error|socket-closed/.test(e.type)) {
          // Only the link service hiccuped. A connected phone talks to us directly, so keep it and just re-register.
          if (ctl && ctl.open) { setTimeout(function () { if (peer && !peer.destroyed && peer.disconnected) { try { peer.reconnect(); } catch (er) {} } }, 2000); }
          else { writeStatus('offline'); retry(5000); }
        }
        else if (e.type === 'browser-incompatible') { writeStatus('offline'); }
        else if (e.type === 'peer-unavailable') { /* camera call to a phone that left */ }
        else console.warn('[YantraX remote]', e.type, e.message);
      });
    }
    function retry(ms) { closePeer(); retryT = setTimeout(open, ms); }
    function closePeer() { dropPhone(); if (peer) { try { peer.destroy(); } catch (e) {} peer = null; } }
    function dropPhone(why) {
      if (ctl) { if (why) L.send({ t: 'bye', why: why }); var old = ctl; ctl = null; setTimeout(function () { try { old.close(); } catch (e) {} }, 150); route({ t: '_phoneGone' }); }
      stopVoice(); stopCam();
      writeStatus();
    }
    function onConn(conn) {
      var ok = false;
      var deny = setTimeout(function () { if (!ok) try { conn.close(); } catch (e) {} }, 8000);
      conn.on('data', function (m) {
        if (!m || typeof m !== 'object') return;
        if (!ok) {
          if (m.t === 'hello' && String(m.key) === c.key) {
            ok = true; clearTimeout(deny);
            if (ctl && ctl !== conn) dropPhone('Another phone took control of YantraX');
            ctl = conn; phoneName = String(m.name || 'Phone').slice(0, 40); sinceAt = Date.now(); lastMsgAt = Date.now();
            if (bc) bc.postMessage({ t: 'roll' });          // everyone report in
            L.welcome();
            if (window.YXStats) YXStats.track('remote');
            writeStatus('ready');
          } else {
            try { conn.send({ t: 'denied', why: 'Wrong PIN — check the code in Control Centre' }); } catch (e) {}
            setTimeout(function () { try { conn.close(); } catch (e) {} }, 300);
          }
          return;
        }
        if (conn !== ctl) return;
        lastMsgAt = Date.now();
        fromPhone(m);
      });
      conn.on('close', function () { if (conn === ctl) { ctl = null; stopVoice(); stopCam(); route({ t: '_phoneGone' }); writeStatus(); } });
      conn.on('error', function () {});
    }
    function fromPhone(m) {
      switch (m.t) {
        case 'ping': L.send({ t: 'pong', at: m.at }); break;
        case 'style':
          if (m.style) S().set('voiceStyle', m.style);
          if (m.amount != null) S().set('voiceAmount', +m.amount);
          if (live) live.setStyle(S().get('voiceStyle'), S().get('voiceAmount'));
          break;
        case 'cam': if (m.on) startCam(); else stopCam(); break;
        case 'drive': case 'turn': case 'stop': route(m, 'motors'); break;
        case 'photo': routeBooth(m); break;
        default: route(m);
      }
    }

    /* live voice: played by the leader tab, the face of the target tab moves with it */
    function onCall(call) {
      var md = call.metadata || {};
      if (String(md.key) !== c.key || !ctl || call.peer !== ctl.peer) { try { call.close(); } catch (e) {} return; }
      if (md.kind !== 'voice') { try { call.close(); } catch (e) {} return; }
      call.answer();
      call.on('stream', function (stream) {
        stopVoice();
        live = YXVoice.live(stream, { style: S().get('voiceStyle'), amount: S().get('voiceAmount'), onLevel: function (on) { route({ t: '_talk', on: on }); } });
        live.call = call;
        L.push();
      });
      call.on('close', function () { if (live && live.call === call) stopVoice(); });
      call.on('error', function () {});
    }
    function stopVoice() { if (!live) return; var l = live; live = null; l.stop(); try { l.call.close(); } catch (e) {} route({ t: '_talk', on: false }); }
    function startCam() {
      if (camCall || !ctl || !peer) return;
      var id = S().get('cameraId');
      navigator.mediaDevices.getUserMedia({ video: { deviceId: id ? { exact: id } : undefined, width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20 } }, audio: false })
        .then(function (stream) {
          if (!ctl) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
          camStream = stream;
          camCall = peer.call(ctl.peer, stream, { metadata: { kind: 'cam' } });
          camCall.on('close', stopCam); camCall.on('error', stopCam);
          L.push();
        })
        .catch(function (e) { L.send({ t: 'note', text: 'Couldn\'t open the laptop camera: ' + (e.name === 'NotAllowedError' ? 'blocked — allow the camera on the laptop' : e.message) }); });
    }
    function stopCam() {
      if (camStream) { camStream.getTracks().forEach(function (t) { t.stop(); }); camStream = null; }
      if (camCall) { var cc = camCall; camCall = null; try { cc.close(); } catch (e) {} }
    }

    function lead() {
      if (L.on) return;
      L.on = true; R.role = 'leader';
      if (bc) bc.postMessage({ t: 'roll' });
      open();
      setInterval(function () {
        writeStatus();
        if (ctl && Date.now() - lastMsgAt > 20000) dropPhone();      // phone silent for 20 s (it pings every 2 s): the link is dead
        Object.keys(agents).forEach(function (k) { if (Date.now() - agents[k].at > 8000) delete agents[k]; });
      }, 5000);
    }
    R.state = 'standby';
    if (navigator.locks && navigator.locks.request) {
      // the first YantraX tab leads; when it closes or changes page the next one takes over at once
      navigator.locks.request('yantrax-remote-lead', function () { lead(); return new Promise(function () {}); }).catch(function () { lead(); });
    } else lead();

    window.addEventListener('storage', function (e) {
      if (!L.on) return;
      if (e.key === CMD_KEY) dropPhone('Disconnected from Control Centre');
      if (e.key === 'yantrax-settings') {
        var now = code();
        if (S().get('remote') === 'off') { if (peer || R.state !== 'off') { closePeer(); writeStatus('off'); } return; }
        if (now.id !== c.id) retry(300);                                         // new code: new address
        else if (now.key !== c.key) { c = now; dropPhone('The pairing code changed'); }
        else if (!peer && R.state === 'off') open();
      }
    });
    window.addEventListener('pagehide', function () {
      if (bc) bc.postMessage({ t: 'bye', tab: tab });
      if (L.on) { closePeer(); try { localStorage.setItem(STATUS_KEY, JSON.stringify({ host: 'none', at: 0 })); } catch (e) {} }
    });

    R.close = closePeer;
    R.push = publish;
    R.attachHead = function () { watchMood(head()); publish(); };
    R.publish = function () { publish(); };
    R.toPhone = function (m) { toPhone(m); };
    R.debug = function () { return { state: R.state, role: R.role, phone: ctl ? phoneName : (status().phone || null), live: !!live, peak: live && live.peak ? +live.peak().toFixed(3) : 0, cam: !!camCall, speaking: speaking, agents: Object.keys(agents).length }; };
    return R;
  }

  window.YXRemote = { code: code, url: url, newCode: newCode, kick: kick, status: status, onStatus: onStatus, host: host, hasCode: hasCode, PREFIX: PREFIX, peerOpts: peerOpts, ICE: ICE };
})();
