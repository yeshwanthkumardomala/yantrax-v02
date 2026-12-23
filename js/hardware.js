/* YantraX body sensors over USB (Web Serial, Chrome / Edge on the laptop).
   Board: Arduino Uno running firmware/yantrax-sensors (MPU-6050 + 3 ultrasonics).

   YXHW.supported                 true when this browser can talk to USB serial
   YXHW.start()                   auto-connect to a board the browser was allowed before,
                                  and keep watching for plug / unplug
   YXHW.request(all)              show Chrome's port chooser (needs a click); all=true lists every port
   YXHW.disconnect()
   YXHW.test()      -> Promise    self-test result {mpu, mpuId, us:[..], cm:[..]}
   YXHW.zero()                    re-zero the gyro
   YXHW.flash(hexText, onProg)    push firmware onto the Uno, then reconnect
   YXHW.simulate(true|false)      fake board for testing without hardware
   YXHW.on(fn)                    fn(type, payload) for 'status' | 'data' | 'presence' | 'bump' | 'tilt' | 'log'
   YXHW.status / .info / .data / .presence
   status: unsupported | idle | waiting | connecting | connected | unknown | busy | flashing | simulated | error */
(function () {
  var BAUD = 115200;
  var KNOWN = [0x2341, 0x2a03, 0x1a86, 0x0403, 0x10c4];   // Arduino, Arduino.org, CH340, FTDI, CP210x
  var CHIP = { 0x2341: 'Arduino', 0x2a03: 'Arduino', 0x1a86: 'CH340', 0x0403: 'FTDI', 0x10c4: 'CP210x' };

  var H = {
    supported: typeof navigator !== 'undefined' && 'serial' in navigator,
    status: 'idle', info: null, data: null, error: '',
    presence: { someone: false, dir: 0, dist: 0, close: false },
    tilted: false
  };
  if (!H.supported) H.status = 'unsupported';

  var subs = [];
  function emit(type, p) { subs.slice().forEach(function (f) { try { f(type, p); } catch (e) { console.error(e); } }); }
  H.on = function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; };
  function setStatus(s, err) { H.status = s; H.error = err || ''; emit('status', s); }
  function log(m) { emit('log', m); }

  var port = null, reader = null, raw = false, rawQ = [], rawWait = null;
  var askedHello = false, text = '', helloTimer = null, wantOpen = false, started = false, sim = null, cfg = {};
  var dec = new TextDecoder();

  function portLabel(p) {
    var i = p && p.getInfo ? p.getInfo() : {};
    if (!i.usbVendorId) return 'USB serial port';
    return (CHIP[i.usbVendorId] || 'USB') + ' ' + ('000' + i.usbVendorId.toString(16)).slice(-4) + ':' + ('000' + (i.usbProductId || 0).toString(16)).slice(-4);
  }

  /* ---------- reading ---------- */
  function onBytes(v) {
    if (raw) {
      for (var i = 0; i < v.length; i++) rawQ.push(v[i]);
      if (rawWait) rawWait();
      return;
    }
    text += dec.decode(v, { stream: true });
    var nl;
    while ((nl = text.indexOf('\n')) >= 0) {
      var line = text.slice(0, nl).trim();
      text = text.slice(nl + 1);
      if (line) onLine(line);
    }
    if (text.length > 2000) text = '';
  }

  function onLine(line) {
    if (line[0] !== '{') return;
    var m;
    try { m = JSON.parse(line); } catch (e) { return; }
    if (m.hello) {
      clearTimeout(helloTimer);
      H.info = { fw: m.fw, board: m.board, mpu: m.mpu || 0, port: sim ? 'Simulator (no hardware)' : portLabel(port), simulated: !!sim };
      setStatus(sim ? 'simulated' : 'connected');
      log('Board says hello: firmware ' + m.fw);
    } else if (m.d) {
      if ((H.status === 'connecting' || H.status === 'unknown') && !askedHello) { askedHello = true; H.send('?'); }
      handleData(m);
    } else if (m.test) {
      emit('test', m.test);
    } else if (m.zeroed) {
      log('Gyro re-zeroed');
    }
  }

  /* ---------- turning numbers into "someone is here" ---------- */
  var seenSince = 0, goneSince = 0, lastBump = 0, tiltSince = 0, levelSince = 0;
  function handleData(m) {
    var t = performance.now();
    m.t = t;
    H.data = m;
    emit('data', m);

    var range = +(cfg.hwRange || 120), d = m.d || [];
    var hits = [], dirs = [-1, 0, 1];
    for (var i = 0; i < 3; i++) if (d[i] > 0 && d[i] <= range) hits.push({ dir: dirs[i], cm: d[i] });
    var p = H.presence;
    if (hits.length) {
      goneSince = 0;
      if (!seenSince) seenSince = t;
      var w = 0, sx = 0, near = 1e9;
      hits.forEach(function (h) { var k = 1 / h.cm; w += k; sx += h.dir * k; near = Math.min(near, h.cm); });
      var dir = sx / w;
      if (t - seenSince > 120) {               // two readings in a row, not a flicker
        var was = p.someone;
        H.presence = { someone: true, dir: dir, dist: near, close: near <= 35 };
        if (!was || Math.abs(p.dir - dir) > 0.05 || p.close !== H.presence.close || Math.abs(p.dist - near) > 3) emit('presence', H.presence);
      }
    } else {
      seenSince = 0;
      if (!goneSince) goneSince = t;
      if (p.someone && t - goneSince > 1500) {  // wait a moment before deciding they left
        H.presence = { someone: false, dir: p.dir, dist: 0, close: false };
        emit('presence', H.presence);
      }
    }

    if (m.a) {
      var g = Math.sqrt(m.a[0] * m.a[0] + m.a[1] * m.a[1] + m.a[2] * m.a[2]);
      if (Math.abs(g - 1000) > 650 && t - lastBump > 3000) { lastBump = t; emit('bump', { g: g }); }
      var tilt = Math.max(Math.abs(m.p || 0), Math.abs(m.r || 0)) / 10;
      if (tilt > 25) { levelSince = 0; if (!tiltSince) tiltSince = t; if (!H.tilted && t - tiltSince > 900) { H.tilted = true; emit('tilt', { tilted: true, deg: tilt }); } }
      else if (tilt < 15) { tiltSince = 0; if (!levelSince) levelSince = t; if (H.tilted && t - levelSince > 600) { H.tilted = false; emit('tilt', { tilted: false, deg: tilt }); } }
    }
  }

  /* ---------- writing ---------- */
  H.send = function (s) {
    if (sim) { sim.cmd(String(s).trim()); return Promise.resolve(); }
    return writeBytes(new TextEncoder().encode(s + '\n'));
  };
  async function writeBytes(b) {
    if (!port || !port.writable) return;
    var w = port.writable.getWriter();
    try { await w.write(b); } finally { w.releaseLock(); }
  }

  /* ---------- open / close ---------- */
  async function open(p, baud) {
    port = p;
    await p.open({ baudRate: baud || BAUD, bufferSize: 4096 });
    reader = p.readable.getReader();
    (async function loop(r) {
      try {
        for (;;) {
          var res = await r.read();
          if (res.done) break;
          if (res.value) onBytes(res.value);
        }
      } catch (e) { /* port lost */ }
      finally { try { r.releaseLock(); } catch (e2) {} }
      if (reader === r && port === p && !raw) { lost(); }
    })(reader);
  }

  async function close() {
    var p = port, r = reader;
    reader = null;
    if (r) { try { await r.cancel(); } catch (e) {} }
    if (p) { try { await p.close(); } catch (e) {} }
    port = null;
  }

  function lost() {
    if (H.status === 'flashing') return;
    clearTimeout(helloTimer);
    port = null; reader = null; H.info = null; H.data = null;
    if (H.presence.someone) { H.presence = { someone: false, dir: 0, dist: 0, close: false }; emit('presence', H.presence); }
    setStatus('waiting');
    log('Board unplugged');
  }

  async function connect(p) {
    if (sim) return;
    if (port) await close();
    text = ''; H.info = null; askedHello = false;
    setStatus('connecting');
    log('Opening ' + portLabel(p) + '…');
    try {
      await open(p);
    } catch (e) {
      port = null;
      var busy = /already open|Failed to open/i.test(e.message || '');
      setStatus(busy ? 'busy' : 'error', busy ? 'Another tab or app is using the board. Close it (e.g. Arduino IDE Serial Monitor, another YantraX tab, or CIRCUX Hardware Lab if it is connected to this board — CIRCUX should use the project boards, not YantraX\'s).' : e.message);
      return;
    }
    // The Uno restarts when the port opens: give it ~2 s, then ask who it is
    clearTimeout(helloTimer);
    var asks = 0;
    (function ask() {
      helloTimer = setTimeout(function () {
        if (H.status !== 'connecting' && H.status !== 'unknown') return;
        if (asks++ < 2) { H.send('?'); ask(); }
        else { setStatus('unknown', 'A board is connected but it is not running the YantraX sensor firmware. Use "Update firmware".'); H.info = { port: portLabel(p) }; }
      }, asks === 0 ? 2200 : 1500);
    })();
  }

  H.start = async function (opts) {
    cfg = window.YX ? YX.settings.get() : {};
    if (window.YX) YX.settings.onChange(function () { cfg = YX.settings.get(); });
    if (!H.supported || started) return;
    started = true;
    navigator.serial.addEventListener('connect', function (e) {
      log('USB device plugged in');
      if (!port && !sim) connect(e.target || e.port);
    });
    navigator.serial.addEventListener('disconnect', function (e) {
      if ((e.target || e.port) === port) lost();
    });
    var ports = await navigator.serial.getPorts();
    if (ports.length) connect(pick(ports));
    else setStatus('waiting');
  };
  function pick(ports) {
    for (var i = 0; i < ports.length; i++) {
      var v = (ports[i].getInfo() || {}).usbVendorId;
      if (KNOWN.indexOf(v) >= 0) return ports[i];
    }
    return ports[0];
  }

  H.request = async function (all) {
    if (!H.supported) throw new Error('Use Chrome or Edge on the laptop to connect the board.');
    if (!started) await H.start();
    var p = await navigator.serial.requestPort(all ? {} : { filters: KNOWN.map(function (v) { return { usbVendorId: v }; }) });
    await connect(p);
  };

  H.disconnect = async function () {
    if (sim) { H.simulate(false); return; }
    clearTimeout(helloTimer);
    await close();
    H.info = null; H.data = null;
    setStatus('waiting');
  };

  H.test = function () {
    return new Promise(function (resolve, reject) {
      if (!sim && !port) return reject(new Error('No board connected'));
      var to = setTimeout(function () { off(); reject(new Error('The board did not answer the test')); }, 9000);
      var off = H.on(function (type, p) { if (type === 'test') { clearTimeout(to); off(); resolve(p); } });
      H.send('T');
    });
  };
  H.zero = function () { return H.send('Z'); };

  /* ---------- flashing ---------- */
  H.flash = async function (hexText, onProg) {
    if (sim) throw new Error('Turn the simulator off first');
    if (!port) throw new Error('Connect the board first');
    var bytes = window.YXSTK.parseHex(hexText);
    var p = port;
    clearTimeout(helloTimer);
    setStatus('flashing');
    raw = true; rawQ = [];
    var io = {
      write: writeBytes,
      flush: function () { rawQ = []; },
      reset: async function () {
        await p.setSignals({ dataTerminalReady: false, requestToSend: false });
        await YXSTK.wait(250);
        await p.setSignals({ dataTerminalReady: true, requestToSend: true });
        await YXSTK.wait(60);
      },
      read: function (n, ms) {
        return new Promise(function (resolve, reject) {
          var done = false;
          var to = setTimeout(function () { done = true; rawWait = null; reject(new Error('timeout')); }, ms);
          function check() {
            if (done) return;
            if (rawQ.length >= n) { done = true; clearTimeout(to); rawWait = null; resolve(new Uint8Array(rawQ.splice(0, n))); }
          }
          rawWait = check; check();
        });
      }
    };
    try {
      var res = await YXSTK.flash(io, bytes, onProg);
      log('Firmware written to ' + res.chip + ' (' + res.pages + ' pages, verified)');
      return res;
    } catch (e) {
      log('Update failed: ' + e.message);
      throw e;
    } finally {
      raw = false; rawQ = []; text = ''; askedHello = false;
      setStatus('connecting');
      var asks = 0;
      (function ask() {
        helloTimer = setTimeout(function () {
          if (H.status !== 'connecting') return;
          if (asks++ < 3) { H.send('?'); ask(); }
          else setStatus('unknown', 'The board restarted but is not answering. Unplug it and plug it back in.');
        }, 1200);
      })();
    }
  };

  /* ---------- simulator ---------- */
  H.simulate = function (on) {
    if (!on) {
      if (sim) { clearInterval(sim.iv); sim = null; }
      H.info = null; H.data = null;
      if (H.presence.someone) { H.presence = { someone: false, dir: 0, dist: 0, close: false }; emit('presence', H.presence); }
      setStatus(port ? 'connected' : (H.supported ? 'waiting' : 'unsupported'));
      return;
    }
    if (sim) return;
    cfg = window.YX ? YX.settings.get() : cfg;
    sim = { d: [0, 0, 0], p: 0, r: 0, shake: 0, stream: true, t0: performance.now() };
    sim.cmd = function (c) {
      if (c === '?') onLine(JSON.stringify({ hello: 'yantrax-sensors', fw: H.bundledFw || '1.0.0', board: 'uno', mpu: 104 }));
      else if (c === 'T') setTimeout(function () { onLine(JSON.stringify({ test: { mpu: 'ok', mpuId: 104, us: ['ok', 'ok', 'clear'], cm: [64, 82, 0] } })); }, 600);
      else if (c === 'S0') sim.stream = false; else if (c === 'S1') sim.stream = true;
      else if (c === 'Z') onLine('{"zeroed":true}');
    };
    sim.iv = setInterval(function () {
      if (!sim.stream) return;
      var s = (performance.now() - sim.t0) / 1000;
      var j = function (v) { return v > 0 ? Math.round(v + (Math.random() - 0.5) * 2) : v; };
      var ax = Math.sin(sim.p / 573) * -1000, ay = Math.sin(sim.r / 573) * 1000;
      var k = sim.shake > 0 ? (sim.shake--, 1400) : 0;
      onLine(JSON.stringify({
        d: sim.d.map(j),
        a: [Math.round(ax + (k ? k : 0)), Math.round(ay), Math.round(Math.cos(sim.r / 573) * 1000 + Math.sin(s * 7) * 6)],
        g: [Math.round(Math.sin(s) * 8), Math.round(Math.cos(s) * 6), 0],
        p: Math.round(sim.p), r: Math.round(sim.r)
      }));
    }, 50);
    askedHello = true;
    setStatus('connecting');
    setTimeout(function () { if (sim) sim.cmd('?'); }, 300);
  };
  // put a fake person at a distance (cm) on 'left' | 'centre' | 'right'; null clears
  H.simPerson = function (side, cm) {
    if (!sim) return;
    sim.d = [0, 0, 0];
    if (side) {
      var i = { left: 0, centre: 1, right: 2 }[side];
      sim.d[i] = cm;
      if (side !== 'centre' && cm < 90) sim.d[1] = cm + 25;   // the middle sensor catches their shoulder
    }
  };
  H.simTilt = function (deg) { if (sim) { sim.p = deg * 10; } };
  H.simBump = function () { if (sim) sim.shake = 2; };

  window.YXHW = H;
})();
