/* YantraX phone remote — laptop side and pairing helpers.
   The laptop page that shows YantraX (home, projects or kiosk) hosts the link; a paired phone
   (remote.html) controls YantraX, speaks through it, drives it and can watch its camera.
   Link: WebRTC through the free PeerJS service (needs internet on both devices).

   YXRemote.code()          { id: 'K7Q2MX', key: '4821', text: 'K7Q2MX-4821' } (made on first use)
   YXRemote.url()           link for the phone (QR)
   YXRemote.newCode()       new code: the paired phone is disconnected
   YXRemote.kick()          disconnect the phone, keep the code
   YXRemote.status()        { host: 'ready'|'busy'|'offline'|'off', page, phone, since, alive }
   YXRemote.onStatus(fn)    across tabs on this laptop
   YXRemote.host(hooks)     start hosting on this page. hooks = {
       page: 'home'|'projects'|'kiosk', head(), brain(), projects(): Promise<[{name}]>,
       project(i), next(), prev(), pause(), explain(), list(), kioskState(), beforeSpeak(), hush() } */
(function () {
  var PREFIX = 'yantrax-v02-';
  var STATUS_KEY = 'yantrax-remote-status', CMD_KEY = 'yantrax-remote-cmd';
  var ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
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

  /* ------------------------------------------------------------------ */
  function host(hooks) {
    hooks = hooks || {};
    if (!window.Peer) { console.warn('[YantraX remote] PeerJS missing'); return null; }
    var R = { state: 'starting' }, peer = null, ctl = null, retryT = null, beatT = null, pushT = null;
    var live = null, camCall = null, camStream = null, sinceAt = 0, phoneName = null, lastWarn = 0, colour = '';
    var c = code(), myId = PREFIX + c.id.toLowerCase();

    function writeStatus(h) {
      R.state = h || R.state;
      try {
        localStorage.setItem(STATUS_KEY, JSON.stringify({
          host: R.state, page: hooks.page || 'home', phone: ctl ? phoneName : null, since: ctl ? sinceAt : 0, at: Date.now()
        }));
      } catch (e) {}
    }
    function head() { return hooks.head ? hooks.head() : null; }
    function brain() { return hooks.brain ? hooks.brain() : null; }
    function send(m) { if (ctl && ctl.open) { try { ctl.send(m); } catch (e) {} } }

    function open() {
      clearTimeout(retryT);
      if (S().get('remote') === 'off') { writeStatus('off'); return; }
      c = code(); myId = PREFIX + c.id.toLowerCase();
      peer = new Peer(myId, peerOpts());
      peer.on('open', function () { writeStatus('ready'); });
      peer.on('connection', onConn);
      peer.on('call', onCall);
      peer.on('disconnected', function () { if (peer && !peer.destroyed) setTimeout(function () { try { peer.reconnect(); } catch (e) {} }, 1500); });
      peer.on('error', function (e) {
        if (e.type === 'unavailable-id') { writeStatus('busy'); retry(3000); }          // another YantraX tab is hosting, or the old page's address is still being released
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
    function retry(ms) { close(); retryT = setTimeout(open, ms); }
    function close() {
      dropPhone();
      if (peer) { try { peer.destroy(); } catch (e) {} peer = null; }
    }
    function dropPhone(why) {
      if (ctl) { if (why) send({ t: 'bye', why: why }); var old = ctl; ctl = null; setTimeout(function () { try { old.close(); } catch (e) {} }, 150); }
      stopVoice(); stopCam(); pttOn = false; endExplain(0);
      if (window.YXMotors) YXMotors.stop();
      writeStatus();
    }

    /* ---------- the phone ---------- */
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
            welcome();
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
        handle(m);
      });
      conn.on('close', function () { if (conn === ctl) { ctl = null; stopVoice(); stopCam(); pttOn = false; endExplain(0); if (window.YXMotors) YXMotors.stop(); writeStatus(); } });
      conn.on('error', function () {});
    }

    function welcome() {
      var mods = window.YXBuddyLists || {};
      var p = hooks.projects ? hooks.projects() : Promise.resolve([]);
      p.then(function (list) {
        send({
          t: 'welcome', page: hooks.page || 'home', version: window.YX ? YX.version : '',
          projects: (list || []).map(function (x) { return x.name; }),
          moods: mods.moods || [], antics: mods.antics || [],
          style: S().get('voiceStyle'), amount: S().get('voiceAmount'), driveMax: S().get('driveMax'),
          modes: Object.keys(S().modes).map(function (k) { return [k, S().modes[k].label]; }),
          announcements: window.YXSchedule ? YXSchedule.list().map(function (x) { return { id: x.id, text: x.text, time: x.time }; }) : []
        });
        pushState();
      }).catch(function () {});
    }

    function pushState() {
      if (!ctl) return;
      var h = head(), b = brain(), hw = window.YXHW, mo = window.YXMotors;
      var mood = h ? h.getMood() : '';
      send({
        t: 'state', page: hooks.page || 'home', mood: mood, colour: colour,
        brain: b ? b.state : '', talking: !!live || speaking,
        kiosk: hooks.kioskState ? hooks.kioskState() : null,
        sound: window.YXVoice ? YXVoice.ready() : false,
        hw: hw ? { status: hw.status, presence: hw.presence, d: hw.data && hw.data.d, tilt: hw.data && hw.data.p != null ? [hw.data.p / 10, hw.data.r / 10] : null } : null,
        motors: mo ? { status: mo.status, left: mo.state.left, right: mo.state.right, blocked: mo.state.blocked } : null,
        cam: !!camCall, eventMode: S().activeMode()
      });
    }

    var pttOn = false, speaking = false, holdT = null, heldFrom = null, lastMsgAt = 0;
    var explaining = false, explainT = null, explainPaused = null;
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
        pushState();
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
    function handle(m) {
      var h = head(), b = brain();
      switch (m.t) {
        case 'ping': send({ t: 'pong', at: m.at }); break;
        case 'mood': if (h) { holdBrain(b); h.talk(false); whenFree(h, function () { h.mood(m.v); pushState(); }); } break;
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
        case 'nav':
          if (m.v === hooks.page) break;
          send({ t: 'note', text: 'Switching the laptop to ' + m.v + '… tap the laptop screen once if sound stops.' });
          setTimeout(function () { location.href = { home: 'index.html', projects: 'showcase.html', kiosk: 'kiosk.html' }[m.v] || 'index.html'; }, 250);
          break;
        case 'show':
          if (m.v === 'project' && hooks.project) hooks.project(+m.n);
          else if (m.v === 'next' && hooks.next) hooks.next();
          else if (m.v === 'prev' && hooks.prev) hooks.prev();
          else if (m.v === 'pause' && hooks.pause) hooks.pause();
          else if (m.v === 'explain' && hooks.explain) hooks.explain();
          else if (m.v === 'list' && hooks.list) hooks.list();
          setTimeout(pushState, 300);
          break;
        case 'say':
          if (!window.YXVoice) break;
          if (hooks.beforeSpeak) hooks.beforeSpeak();
          if (!YXVoice.ready()) warnSound();
          YXVoice.say(m.text, {
            style: m.style || S().get('voiceStyle'),
            onStart: function () { speaking = true; beginExplain(); if (h) h.talk(true); pushState(); },
            onEnd: function () { speaking = false; if (h) h.talk(false); if (!pttOn) endExplain(900); send({ t: 'said' }); pushState(); }
          });
          break;
        case 'hush':
          if (window.YXVoice) YXVoice.hush();
          if (hooks.hush) hooks.hush();
          speaking = false; pttOn = false; endExplain(0);
          break;
        case 'ptt':
          if (m.on) { pttOn = true; if (hooks.beforeSpeak) hooks.beforeSpeak(); if (window.YXVoice) YXVoice.hush(); if (!YXVoice.ready()) warnSound(); beginExplain(); }
          else { pttOn = false; endExplain(1500); }
          break;
        case 'style':
          if (m.style) S().set('voiceStyle', m.style);
          if (m.amount != null) S().set('voiceAmount', +m.amount);
          if (live) live.setStyle(S().get('voiceStyle'), S().get('voiceAmount'));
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
        case 'cam': if (m.on) startCam(); else stopCam(); break;
        case 'announce':
          if (!window.YXSchedule) break;
          if (m.text) YXSchedule.say(String(m.text).slice(0, 300));
          else { var it = YXSchedule.list().filter(function (x) { return x.id === m.id; })[0]; if (it) { var mins = Math.round((function () { var p = it.time.split(':'), t = new Date(); t.setHours(+p[0], +p[1], 0, 0); return (t - Date.now()) / 60000; })()); YXSchedule.say(YXSchedule.phrase(it, Math.max(0, mins)), it.text); } }
          break;
        case 'eventMode': if (S().applyMode(m.v)) { send({ t: 'note', text: S().modes[m.v].label + ' mode is on' }); pushState(); } break;
      }
    }
    function warnSound() {
      if (Date.now() - lastWarn < 8000) return;
      lastWarn = Date.now();
      send({ t: 'note', text: 'The laptop has blocked sound until someone taps or clicks its screen once.' });
    }
    function noMotors() {
      if (Date.now() - lastWarn < 5000) return;
      lastWarn = Date.now();
      send({ t: 'note', text: 'Motors aren\'t connected yet. Turn on the motor simulator in Control Centre to try driving.' });
    }

    /* ---------- live voice from the phone ---------- */
    function onCall(call) {
      var md = call.metadata || {};
      if (String(md.key) !== c.key || !ctl || call.peer !== ctl.peer) { try { call.close(); } catch (e) {} return; }
      if (md.kind === 'voice') {
        call.answer();
        call.on('stream', function (stream) {
          stopVoice();
          var h = head();
          live = YXVoice.live(stream, {
            style: S().get('voiceStyle'), amount: S().get('voiceAmount'),
            onLevel: function (on) { if (h) h.talk(on); }
          });
          live.call = call;
          pushState();
        });
        call.on('close', function () { if (live && live.call === call) stopVoice(); });
        call.on('error', function () {});
      } else { try { call.close(); } catch (e) {} }
    }
    function stopVoice() {
      if (!live) return;
      var l = live; live = null;
      l.stop(); try { l.call.close(); } catch (e) {}
      var h = head(); if (h) h.talk(false);
    }

    /* ---------- camera to the phone ---------- */
    function startCam() {
      if (camCall || !ctl || !peer) return;
      var id = S().get('cameraId');
      navigator.mediaDevices.getUserMedia({ video: { deviceId: id ? { exact: id } : undefined, width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 20 } }, audio: false })
        .then(function (stream) {
          if (!ctl) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
          camStream = stream;
          camCall = peer.call(ctl.peer, stream, { metadata: { kind: 'cam' } });
          camCall.on('close', stopCam);
          camCall.on('error', stopCam);
          pushState();
        })
        .catch(function (e) { send({ t: 'note', text: 'Couldn\'t open the laptop camera: ' + (e.name === 'NotAllowedError' ? 'blocked — allow the camera on the laptop' : e.message) }); });
    }
    function stopCam() {
      if (camStream) { camStream.getTracks().forEach(function (t) { t.stop(); }); camStream = null; }
      if (camCall) { var cc = camCall; camCall = null; try { cc.close(); } catch (e) {} }
    }

    /* ---------- keep everything in sync ---------- */
    window.addEventListener('storage', function (e) {
      if (e.key === CMD_KEY) dropPhone('Disconnected from Control Centre');
      if (e.key === 'yantrax-settings') {
        var now = code();
        if (S().get('remote') === 'off') { if (peer || R.state !== 'off') { close(); writeStatus('off'); } return; }
        if (now.id !== c.id) { retry(300); }                                         // new code: new address
        else if (now.key !== c.key) { c = now; dropPhone('The pairing code changed'); }
        else if (!peer && R.state === 'off') open();
      }
    });
    function watchMood(h2) { if (h2 && h2.onMood) h2.onMood(function (n, col) { colour = col; setTimeout(pushState, 50); }); }
    watchMood(head());
    if (window.YXHW) YXHW.on(function (t) { if (t === 'presence' || t === 'status') pushState(); });
    if (window.YXMotors) YXMotors.on(function () { if (ctl) throttle(); });
    var thr = 0;
    function throttle() { var n = Date.now(); if (n - thr > 250) { thr = n; pushState(); } }
    beatT = setInterval(function () {
      writeStatus();
      if (ctl && Date.now() - lastMsgAt > 20000) dropPhone();      // phone silent for 20 s (it pings every 2 s): the link is dead
    }, 5000);
    pushT = setInterval(pushState, 1500);
    window.addEventListener('pagehide', function () { close(); try { localStorage.setItem(STATUS_KEY, JSON.stringify({ host: 'none', at: 0 })); } catch (e) {} });

    open();
    R.close = close;
    R.push = pushState;
    R.debug = function () { return { state: R.state, phone: ctl ? phoneName : null, live: !!live, peak: live && live.peak ? +live.peak().toFixed(3) : 0, cam: !!camCall, speaking: speaking }; };
    R.attachHead = function () { watchMood(head()); };
    return R;
  }

  window.YXRemote = { code: code, url: url, newCode: newCode, kick: kick, status: status, onStatus: onStatus, host: host, PREFIX: PREFIX, peerOpts: peerOpts, ICE: ICE };
})();
