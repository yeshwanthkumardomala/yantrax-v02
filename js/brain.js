/* YantraX brain — gives the head its personality.
   - Looks at the person in front (camera) or, without a camera, at the mouse / finger
   - Someone arrives → greets; comes close → surprised then happy; leaves → watches them go
   - Nobody around for `naughtyAfter` seconds → plays random naughty antics, never the same twice
   - Nobody for `sleepAfter` seconds → falls asleep; wakes on a face, a touch or a key
   - Tap the head → a playful reaction

   var brain = YXBrain.create(head, { el, naughtyAfter: 10, sleepAfter: 120, onArrive, onLeave, onState });
   brain.pause(true|false)   let another script (the kiosk tour) choose moods; looking keeps working
   brain.poke()              playful reaction
   brain.state               'active' | 'naughty' | 'sleep'
   brain.set({ naughtyAfter, sleepAfter })
   brain.tilt(x, y, moved)   phone gyroscope: look at x,y (-1..1); moved=true counts as someone playing
   brain.nap() / wake()      fall asleep now (phone laid flat) / wake up
   brain.naughty()           start the naughty antics now
   Body sensors (js/hardware.js, if loaded): ultrasonics count as people when no camera face is seen,
   bumps -> 'ouch', tipped over -> 'whoa'.
   brain.destroy() */
(function () {
  var NAUGHTY = ['peekaboo', 'lookAround', 'rollEyes', 'yawn', 'sneeze', 'fakeCry', 'pout', 'angel', 'dizzy', 'fakeSleep', 'wink', 'dance', 'laughFit', 'waveNobody', 'starEyes', 'shrug', 'idea', 'love', 'sing', 'blush', 'showOff', 'eek'];
  var POKES = ['wink', 'greet', 'laughFit', 'starEyes', 'thankYou', 'dance', 'love', 'blush', 'celebrate'];

  function create(head, opts) {
    opts = opts || {};
    var cfg = { naughtyAfter: opts.naughtyAfter || 10, sleepAfter: opts.sleepAfter || 120 };
    var el = opts.el || document.body;
    var now = function () { return performance.now() / 1000; };

    var b = { state: 'active', paused: false };
    var lastInput = now(), lastSeen = -1e9, present = false, close = false, closeCool = 0;
    var pointer = null, pointerAt = -1e9, nextAntic = 0, lastAntic = '', target = 0, nextGlance = 0;
    var leaveUntil = 0, faces = [], hwFaces = [], tiltP = null, tiltAt = -1e9;
    var opt = function (k, d) { try { var v = window.YX ? YX.settings.get(k) : undefined; return v === undefined ? d : v; } catch (e) { return d; } };

    function setState(s) {
      if (b.state === s) return;
      b.state = s;
      if (opts.onState) opts.onState(s);
    }
    function input() {
      var wasAsleep = b.state === 'sleep';
      lastInput = now();
      if (wasAsleep && !b.paused) { setState('active'); head.react('wakeUp'); }
    }

    /* Inputs count as "someone is here" */
    var onPointer = function (e) {
      var r = el.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var span = Math.max(window.innerWidth, window.innerHeight) * 0.5;
      pointer = { x: (e.clientX - cx) / span, y: -(e.clientY - cy) / span };
      pointerAt = now();
      input();
    };
    var onKey = function (e) { if (!e.defaultPrevented) input(); };   // face keys (js/facekeys.js) set their own mood
    var onTap = function () { b.poke(); };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    window.addEventListener('keydown', onKey);
    el.addEventListener('click', onTap);

    var off = window.YXPresence ? window.YXPresence.on(function (f) { faces = f || []; }) : null;

    /* Body sensors on the Arduino */
    var offHw = window.YXHW ? window.YXHW.on(function (type, p) {
      if (type === 'presence') {
        hwFaces = (p.someone && opt('hwPresence', true)) ? [{ x: p.dir * 0.8, y: 0.05, size: p.close ? 0.6 : 0.3, score: 1, hw: true }] : [];
      } else if (type === 'bump' && opt('hwReact', true)) {
        input();
        if (!b.paused && !head.busy()) head.react('ouch');
      } else if (type === 'tilt' && p.tilted && opt('hwReact', true)) {
        input();
        if (!b.paused && !head.busy()) head.react('whoa');
      } else if (type === 'status' && p !== 'connected' && p !== 'simulated') {
        hwFaces = [];
      }
    }) : null;

    b.tilt = function (x, y, moved) {
      tiltP = { x: x, y: y }; tiltAt = now();
      if (moved) input();
    };
    b.nap = function () { lastInput = lastSeen = now() - cfg.sleepAfter - 1; };
    b.wake = function () { input(); };
    b.naughty = function () { lastInput = lastSeen = now() - cfg.naughtyAfter - 0.1; };

    b.poke = function () {
      input();
      if (b.paused || head.busy()) return;
      var pick = POKES[Math.floor(Math.random() * POKES.length)];
      head.react(pick);
    };
    b.pause = function (p) { b.paused = !!p; if (!p) { lastInput = now(); } };
    b.set = function (o) { if (o.naughtyAfter) cfg.naughtyAfter = +o.naughtyAfter; if (o.sleepAfter) cfg.sleepAfter = +o.sleepAfter; };

    function tick() {
      var t = now();

      /* ----- people in front (camera first, else the ultrasonics) ----- */
      var seen = faces.length ? faces : hwFaces;
      if (seen.length) {
        lastSeen = t;
        if (!present) {
          present = true;
          if (!b.paused) head.react(b.state === 'sleep' ? 'wakeUp' : 'greet');
          setState('active');
          if (opts.onArrive) opts.onArrive(seen.length);
        }
        // glance between several people
        if (seen.length > 1 && t > nextGlance) { target = (target + 1) % seen.length; nextGlance = t + 2 + Math.random() * 2; }
        if (target >= seen.length) target = 0;
        var f = seen[target];
        head.look(f.x * 1.15, f.y * 0.9 + 0.1);
        // came very close
        if (f.size > 0.55 && !close && t > closeCool) {
          close = true; closeCool = t + 8;
          if (!b.paused && !head.busy()) head.react('wakeUp');
        } else if (f.size < 0.4) close = false;
      } else {
        if (present) {
          present = false; close = false;
          leaveUntil = t + 1.6;
          if (opts.onLeave) opts.onLeave();
        }
        if (t < leaveUntil) {
          /* keep looking where they were for a moment */
        } else if (t - tiltAt < 1.5 && tiltP) {
          head.look(tiltP.x, tiltP.y);
        } else if (t - pointerAt < 4 && pointer) {
          head.look(pointer.x * 1.6, pointer.y * 1.4);
        } else {
          head.look(null);
        }
      }

      /* ----- idle → naughty → sleep ----- */
      var idle = t - Math.max(lastInput, lastSeen);
      if (b.paused) { if (b.state !== 'active') setState('active'); return; }
      if (idle >= cfg.sleepAfter) {
        if (b.state !== 'sleep') { setState('sleep'); if (!head.busy()) head.mood('sleepy'); }
        else if (!head.busy() && head.getMood() !== 'sleepy') head.mood('sleepy');
      } else if (idle >= cfg.naughtyAfter) {
        if (b.state !== 'naughty') { setState('naughty'); nextAntic = t + 0.3; }
        if (!head.busy() && t >= nextAntic) {
          var pick;
          do { pick = NAUGHTY[Math.floor(Math.random() * NAUGHTY.length)]; } while (pick === lastAntic);
          var timed = window.YXSchedule && YXSchedule.timeAntic();      // lunchtime yawns, sleepy evenings…
          if (timed && timed !== lastAntic) pick = timed;
          lastAntic = pick;
          head.react(pick);
          nextAntic = t + 3.5 + Math.random() * 3;
        }
      } else {
        if (b.state !== 'active') setState('active');
        if (!head.busy()) {
          var want = present ? 'happy' : 'neutral';
          var m = head.getMood();
          if (m !== want && (m === 'sleepy' || m === 'neutral' || m === 'happy' || m === 'bored')) head.mood(want);
        }
      }
    }
    var iv = setInterval(tick, 200);

    b.destroy = function () {
      clearInterval(iv);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
      el.removeEventListener('click', onTap);
      if (off) off();
      if (offHw) offHw();
    };
    return b;
  }

  window.YXBrain = { create: create, NAUGHTY: NAUGHTY };
})();
