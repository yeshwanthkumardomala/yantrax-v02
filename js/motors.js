/* YantraX motors — the laptop side of driving.
   Today: a simulator (the Mega "yantrax-body" firmware comes next). The interface stays the same.

   YXMotors.drive(x, y, speed)   joystick: x = turn (-1..1), y = forward (-1..1), speed 0..1
                                 must be repeated at least every 400 ms or the motors stop (watchdog)
   YXMotors.turn(deg)            turn on the spot (+ = right)
   YXMotors.stop()
   YXMotors.simulate(true|false)
   YXMotors.status               'none' | 'simulated' | 'connected'
   YXMotors.state                { left, right, moving, blocked, x, y, heading } (left/right -100..100)
   YXMotors.on(fn)               fn(state) about 10 times a second while anything changes */
(function () {
  var WATCHDOG = 400;
  var M = { status: 'none', state: { left: 0, right: 0, moving: false, blocked: false, x: 0, y: 0, heading: 0 } };
  var subs = [], lastCmd = 0, target = { l: 0, r: 0 }, cur = { l: 0, r: 0 }, turnLeft = 0, iv = null, lastT = 0;
  M.on = function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; };
  function emit() { var s = M.state; subs.forEach(function (f) { try { f(s); } catch (e) {} }); }
  function cfg(k, d) { try { var v = window.YX ? YX.settings.get(k) : undefined; return v == null ? d : v; } catch (e) { return d; } }

  // front obstacle from the body sensors (ultrasonic centre / sides), when connected
  function blockedForward() {
    var h = window.YXHW, d = h && h.data && h.data.d;
    if (!d) return false;
    var stop = +cfg('driveStopCm', 25);
    return (d[1] > 0 && d[1] < stop) || (d[0] > 0 && d[0] < stop * 0.7) || (d[2] > 0 && d[2] < stop * 0.7);
  }

  M.drive = function (x, y, speed) {
    if (M.status === 'none') return false;
    var max = Math.max(0.1, Math.min(1, +cfg('driveMax', 60) / 100));
    var s = Math.max(0, Math.min(1, speed == null ? 1 : +speed)) * max;
    x = Math.max(-1, Math.min(1, +x || 0)); y = Math.max(-1, Math.min(1, +y || 0));
    // arcade mixing, gentler turning while moving fast
    var l = y + x * (0.55 + 0.45 * (1 - Math.abs(y))), r = y - x * (0.55 + 0.45 * (1 - Math.abs(y)));
    var k = Math.max(1, Math.abs(l), Math.abs(r));
    target.l = Math.round(l / k * s * 100); target.r = Math.round(r / k * s * 100);
    turnLeft = 0;
    lastCmd = performance.now();
    return true;
  };
  M.turn = function (deg) {
    if (M.status === 'none') return false;
    turnLeft = +deg || 0;
    lastCmd = performance.now();
    return true;
  };
  M.stop = function () { target.l = target.r = 0; cur.l = cur.r = 0; turnLeft = 0; lastCmd = 0; tick(true); };

  function tick(force) {
    var t = performance.now(), dt = Math.min(0.2, (t - (lastT || t)) / 1000); lastT = t;
    var s = M.state, was = s.left + ',' + s.right + ',' + s.blocked;
    if (turnLeft) {
      var rate = 120 * Math.max(0.3, +cfg('driveMax', 60) / 100);   // deg/s in the simulator
      var step = Math.sign(turnLeft) * Math.min(Math.abs(turnLeft), rate * dt);
      turnLeft -= step;
      var sp = Math.round(45 * Math.max(0.4, +cfg('driveMax', 60) / 100));
      target.l = turnLeft ? Math.sign(step) * sp : 0; target.r = -target.l;
      if (Math.abs(turnLeft) < 0.5) { turnLeft = 0; target.l = target.r = 0; }
      lastCmd = t;
    } else if (lastCmd && t - lastCmd > WATCHDOG) {
      target.l = target.r = 0;   // phone went quiet: stop
    }
    s.blocked = blockedForward() && (target.l + target.r) > 0;
    var tl = s.blocked ? Math.min(0, target.l) : target.l, tr = s.blocked ? Math.min(0, target.r) : target.r;
    // ramp: smooth starts, quick stops
    var ramp = 250 * dt;   // %/s speeding up; four times faster slowing down
    var step = function (c, t2) { var k = (Math.abs(t2) < Math.abs(c) || t2 * c < 0) ? 4 : 1; return c + Math.max(-ramp * k, Math.min(ramp * k, t2 - c)); };
    cur.l = step(cur.l, tl); cur.r = step(cur.r, tr);
    if (Math.abs(cur.l - tl) < 2) cur.l = tl;
    if (Math.abs(cur.r - tr) < 2) cur.r = tr;
    s.left = Math.round(cur.l); s.right = Math.round(cur.r);
    s.moving = s.left !== 0 || s.right !== 0;
    if (M.status === 'simulated') {
      var v = (s.left + s.right) / 200 * 0.6;            // m/s at full speed
      s.heading = (s.heading + (s.left - s.right) / 200 * 180 * dt + 360) % 360;
      var h = s.heading * Math.PI / 180;
      s.x += Math.sin(h) * v * dt; s.y += Math.cos(h) * v * dt;
    }
    if (force || s.moving || was !== s.left + ',' + s.right + ',' + s.blocked) emit();
  }

  M.simulate = function (on) {
    if (on) {
      if (M.status !== 'connected') M.status = 'simulated';
      if (!iv) { lastT = 0; iv = setInterval(tick, 100); }
    } else {
      M.stop();
      if (M.status === 'simulated') M.status = 'none';
      clearInterval(iv); iv = null;
    }
    emit();
  };
  M.reset = function () { M.state.x = M.state.y = M.state.heading = 0; emit(); };

  window.YXMotors = M;
})();
