/* YantraX phone gyroscope — tilt the phone and YantraX looks and leans that way.
   - Tilt left / right / forward / back  -> YantraX looks there (relative to how you first held it)
   - Shake the phone                     -> dizzy spin
   - Lay it flat and still for 4 s       -> YantraX naps; pick it up and it wakes
   Phones and tablets only. iPhone / iPad need a tap to allow motion (Apple rule).

   var g = YXGyro.start(brain, head, { onStatus(s) });
   g.status: 'off' | 'needs-permission' | 'on' | 'denied' | 'unsupported'
   g.allow()  call from a tap on iPhone
   g.recentre()  current way of holding becomes "straight ahead"
   g.stop() */
(function () {
  function isPhone() {
    return window.matchMedia && matchMedia('(pointer: coarse)').matches && 'DeviceOrientationEvent' in window;
  }

  function start(brain, head, opts) {
    opts = opts || {};
    var g = { status: 'off' };
    var base = null, baseN = 0, sx = 0, sy = 0, last = null, lastShake = 0, flatSince = 0, napping = false, lastPush = 0;
    var set = function (s) { g.status = s; if (opts.onStatus) opts.onStatus(s); };
    if (!isPhone()) { set('unsupported'); g.allow = g.recentre = g.stop = function () {}; return g; }

    function screenAngle() {
      var a = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0);
      return ((a % 360) + 360) % 360;
    }
    function onOrient(e) {
      if (e.beta == null || e.gamma == null) return;
      if (g.status !== 'on') set('on');
      var b = e.beta, c = e.gamma, x, y, a = screenAngle();
      if (a === 90) { x = b; y = -c; } else if (a === 270) { x = -b; y = c; } else if (a === 180) { x = -c; y = -b; } else { x = c; y = b; }

      var t = performance.now();
      // flat on a table: beta and gamma both near 0
      var flat = Math.abs(e.beta) < 8 && Math.abs(e.gamma) < 8;
      if (flat) {
        if (!flatSince) flatSince = t;
        if (!napping && t - flatSince > 4000 && brain.nap) { napping = true; brain.nap(); }
        return;
      }
      flatSince = 0;
      if (napping) { napping = false; base = null; baseN = 0; brain.wake && brain.wake(); }

      // learn "straight ahead" from the first half second of holding
      if (!base || baseN < 10) {
        base = base ? { x: base.x + (x - base.x) / (baseN + 1), y: base.y + (y - base.y) / (baseN + 1) } : { x: x, y: y };
        baseN++;
        return;
      }
      var dx = Math.max(-1, Math.min(1, (x - base.x) / 30));
      var dy = Math.max(-1, Math.min(1, -(y - base.y) / 30));
      sx += (dx - sx) * 0.35; sy += (dy - sy) * 0.35;   // smooth the shaky hand
      var moved = !last || Math.abs(sx - last.x) > 0.12 || Math.abs(sy - last.y) > 0.12;
      if (t - lastPush > 33) {
        lastPush = t;
        brain.tilt(sx, sy, moved);
        if (moved) last = { x: sx, y: sy };
      }
    }
    function onMotion(e) {
      var a = e.acceleration && e.acceleration.x != null ? e.acceleration : null;
      if (!a) return;
      var m = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
      var t = performance.now();
      if (m > 18 && t - lastShake > 3500) {
        lastShake = t;
        if (!head.busy()) head.react('dizzy');
        brain.tilt(sx, sy, true);
      }
    }
    var listening = false;
    function listen(afterAllow) {
      if (!listening) {
        listening = true;
        window.addEventListener('deviceorientation', onOrient);
        window.addEventListener('devicemotion', onMotion);
      }
      // no motion yet: iPhone/iPad need a tap to allow it, other phones simply have no sensor
      setTimeout(function () {
        if (g.status === 'on') return;
        if (!afterAllow && typeof DeviceOrientationEvent.requestPermission === 'function') set('needs-permission');
        else set('unsupported');
      }, 1500);
    }

    g.allow = function () {
      var asks = [];
      if (typeof DeviceOrientationEvent.requestPermission === 'function') asks.push(DeviceOrientationEvent.requestPermission());
      if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') asks.push(DeviceMotionEvent.requestPermission());
      return Promise.all(asks).then(function (r) {
        if (r[0] === 'granted') { set('off'); listen(true); } else set('denied');
      }).catch(function () { set('denied'); });
    };
    g.recentre = function () { base = null; baseN = 0; sx = sy = 0; };
    g.stop = function () {
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('devicemotion', onMotion);
      listening = false;
      set('off');
    };

    listen(false);
    return g;
  }

  window.YXGyro = { start: start, isPhone: isPhone };
})();
