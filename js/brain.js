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
   brain.destroy() */
(function () {
  var NAUGHTY = ['peekaboo', 'lookAround', 'rollEyes', 'yawn', 'sneeze', 'fakeCry', 'pout', 'angel', 'dizzy', 'fakeSleep', 'wink', 'dance', 'laughFit', 'waveNobody', 'starEyes', 'shrug', 'idea', 'love'];
  var POKES = ['wink', 'greet', 'laughFit', 'starEyes', 'thankYou', 'dance', 'love'];

  function create(head, opts) {
    opts = opts || {};
    var cfg = { naughtyAfter: opts.naughtyAfter || 10, sleepAfter: opts.sleepAfter || 120 };
    var el = opts.el || document.body;
    var now = function () { return performance.now() / 1000; };

    var b = { state: 'active', paused: false };
    var lastInput = now(), lastSeen = -1e9, present = false, close = false, closeCool = 0;
    var pointer = null, pointerAt = -1e9, nextAntic = 0, lastAntic = '', target = 0, nextGlance = 0;
    var leaveUntil = 0, faces = [];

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
    var onKey = function () { input(); };
    var onTap = function () { b.poke(); };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    window.addEventListener('keydown', onKey);
    el.addEventListener('click', onTap);

    var off = window.YXPresence ? window.YXPresence.on(function (f) { faces = f || []; }) : null;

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

      /* ----- people in front (camera) ----- */
      if (faces.length) {
        lastSeen = t;
        if (!present) {
          present = true;
          if (!b.paused) head.react(b.state === 'sleep' ? 'wakeUp' : 'greet');
          setState('active');
          if (opts.onArrive) opts.onArrive(faces.length);
        }
        // glance between several people
        if (faces.length > 1 && t > nextGlance) { target = (target + 1) % faces.length; nextGlance = t + 2 + Math.random() * 2; }
        if (target >= faces.length) target = 0;
        var f = faces[target];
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
    };
    return b;
  }

  window.YXBrain = { create: create, NAUGHTY: NAUGHTY };
})();
