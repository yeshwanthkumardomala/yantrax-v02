/* YantraX robot voice — turns a live voice (from the phone) or typed text into YantraX speaking.
   Live voice: Web Audio effects chain on the laptop (ring modulator + metallic comb + filters).
   Typed text: the browser's speech voice, tuned per style.

   YXVoice.STYLES                         { robot, deep, tiny, radio, normal } -> label
   YXVoice.unlock()                       call from any click/key on the page (browsers block sound until then)
   YXVoice.ready()                        true when sound can play
   YXVoice.live(stream, { style, amount, onLevel }) -> { setStyle(s, amount), stop() }
   YXVoice.say(text, { style, onStart, onEnd })
   YXVoice.hush() */
(function () {
  var STYLES = { robot: 'Robot', deep: 'Deep robot', tiny: 'Tiny bot', radio: 'Radio', normal: 'Normal' };
  // ring = ring-modulator frequency, comb = metallic delay (ms), fb = its feedback,
  // hp/lp = filters, drive = grit, pitch/rate = for typed speech
  var P = {
    robot:  { ring: 55,  comb: 9,   fb: 0.55, hp: 180, lp: 5200, drive: 6,  pitch: 0.55, rate: 0.95 },
    deep:   { ring: 32,  comb: 16,  fb: 0.5,  hp: 70,  lp: 2600, drive: 4,  pitch: 0.2,  rate: 0.85 },
    tiny:   { ring: 140, comb: 3.5, fb: 0.45, hp: 420, lp: 8000, drive: 5,  pitch: 1.85, rate: 1.1 },
    radio:  { ring: 0,   comb: 0,   fb: 0,    hp: 450, lp: 2800, drive: 14, pitch: 0.9,  rate: 1.0 },
    normal: { ring: 0,   comb: 0,   fb: 0,    hp: 60,  lp: 12000, drive: 0, pitch: 1.0,  rate: 0.98 }
  };
  var ctx = null;
  function vol() { var v = window.YX ? YX.settings.get('voiceVolume') : 1; return v == null ? 1 : Math.max(0, Math.min(1, +v)); }
  function getCtx() {
    if (!ctx) { var C = window.AudioContext || window.webkitAudioContext; if (C) ctx = new C(); }
    return ctx;
  }
  // After the first tap/key the page may play sound. Build the audio engine just after the event,
  // not inside it, so the key press itself stays fast.
  var unlockT = 0;
  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(function () {}); return; }
    if (!unlockT) unlockT = setTimeout(function () { unlockT = 0; var c = getCtx(); if (c && c.state === 'suspended') c.resume().catch(function () {}); }, 300);
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, unlock, { passive: true }); });
  function ready() { return !!ctx && ctx.state === 'running'; }

  function curve(k) {
    var n = 1024, c = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i * 2 / n - 1; c[i] = k ? (1 + k) * x / (1 + k * Math.abs(x)) : x; }
    return c;
  }

  function live(stream, opts) {
    opts = opts || {};
    var c = getCtx();
    if (!c) return { setStyle: function () {}, stop: function () {} };
    if (c.state === 'suspended') c.resume().catch(function () {});
    // Chrome only lets Web Audio read a WebRTC stream if it is also attached to a (muted) element
    var tap = document.createElement('audio');
    tap.muted = true; tap.srcObject = stream; tap.play().catch(function () {});

    var src = c.createMediaStreamSource(stream);
    var hp = c.createBiquadFilter(); hp.type = 'highpass';
    var lp = c.createBiquadFilter(); lp.type = 'lowpass';
    var dry = c.createGain(), wet = c.createGain();
    var ring = c.createGain(); ring.gain.value = 0;               // carrier drives this gain = ring modulation
    var osc = c.createOscillator(); osc.type = 'sine'; osc.start();
    osc.connect(ring.gain);
    var comb = c.createDelay(0.05), fb = c.createGain();
    var shaper = c.createWaveShaper();
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -22; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    var out = c.createGain(); out.gain.value = 1.6 * vol();
    var an = c.createAnalyser(); an.fftSize = 512;

    src.connect(hp); hp.connect(lp);
    lp.connect(dry);                       // dry path
    lp.connect(ring); ring.connect(wet);   // ring-modulated path
    wet.connect(comb); comb.connect(fb); fb.connect(comb);   // metallic ringing
    var mix = c.createGain();
    dry.connect(mix); wet.connect(mix); comb.connect(mix);
    mix.connect(shaper); shaper.connect(comp); comp.connect(out);
    out.connect(c.destination); out.connect(an);

    var current = null;
    function setStyle(style, amount) {
      var p = P[style] || P.robot, a = amount == null ? 0.8 : Math.max(0, Math.min(1, +amount));
      current = style;
      var t = c.currentTime;
      hp.frequency.setTargetAtTime(p.hp, t, 0.02);
      lp.frequency.setTargetAtTime(p.lp, t, 0.02);
      osc.frequency.setTargetAtTime(p.ring || 1, t, 0.02);
      var useRing = p.ring > 0;
      dry.gain.setTargetAtTime(useRing ? 1 - a * 0.85 : 1, t, 0.02);
      wet.gain.setTargetAtTime(useRing ? a * 1.4 : 0, t, 0.02);
      comb.delayTime.setTargetAtTime((p.comb || 1) / 1000, t, 0.02);
      fb.gain.setTargetAtTime(p.comb ? p.fb * a : 0, t, 0.02);
      shaper.curve = curve(p.drive * a);
      out.gain.setTargetAtTime(1.6 * vol(), t, 0.05);
    }
    setStyle(opts.style || 'robot', opts.amount);

    // mouth: level of the processed voice
    var buf = new Uint8Array(an.fftSize), raf = 0, talking = false, quietSince = 0, peak = 0, floor = 0;
    function meter() {
      an.getByteTimeDomainData(buf);
      var s = 0;
      for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; s += v * v; }
      var lvl = Math.sqrt(s / buf.length);
      if (lvl > peak) peak = lvl;
      var now = performance.now();
      if (!talking) floor = floor ? floor * 0.98 + lvl * 0.02 : lvl;      // background noise level
      var th = Math.max(0.012, floor * 2.5);
      if (lvl > th) { quietSince = 0; if (!talking) { talking = true; if (opts.onLevel) opts.onLevel(true, lvl); } }
      else if (talking) { if (!quietSince) quietSince = now; if (now - quietSince > 280) { talking = false; if (opts.onLevel) opts.onLevel(false, lvl); } }
      raf = requestAnimationFrame(meter);
    }
    raf = requestAnimationFrame(meter);

    return {
      setStyle: setStyle,
      style: function () { return current; },
      peak: function () { return peak; },
      stop: function () {
        cancelAnimationFrame(raf);
        try { osc.stop(); } catch (e) {}
        [src, hp, lp, dry, wet, ring, comb, fb, mix, shaper, comp, out, an].forEach(function (n) { try { n.disconnect(); } catch (e) {} });
        tap.srcObject = null;
        if (talking && opts.onLevel) opts.onLevel(false, 0);
      }
    };
  }

  var synth = window.speechSynthesis || null;
  function pickVoice() {
    var vs = synth ? synth.getVoices() : [];
    var want = window.YX ? YX.settings.get('voiceName') : '';
    return (want && vs.find(function (v) { return v.name === want; })) ||
      vs.find(function (v) { return /^en/i.test(v.lang) && /Google UK English Male|Microsoft (David|Guy|Ravi)/i.test(v.name); }) ||
      vs.find(function (v) { return /en-IN/i.test(v.lang); }) ||
      vs.find(function (v) { return /^en/i.test(v.lang); }) || null;
  }
  function say(text, opts) {
    opts = opts || {};
    text = String(text || '').trim().slice(0, 400);
    if (!text || !synth) { if (opts.onEnd) opts.onEnd(); return; }
    var p = P[opts.style] || P.robot;
    synth.cancel();
    var u = new SpeechSynthesisUtterance(text);
    var v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; }
    u.pitch = p.pitch; u.rate = p.rate;
    u.volume = vol();
    var ended = false;
    function end() { if (ended) return; ended = true; clearTimeout(safety); if (opts.onEnd) opts.onEnd(); }
    var safety = setTimeout(end, 2500 + text.split(/\s+/).length * 700);
    u.onstart = function () { if (opts.onStart) opts.onStart(); };
    u.onend = u.onerror = end;
    synth.speak(u);
  }
  function hush() { if (synth) synth.cancel(); }

  window.YXVoice = { STYLES: STYLES, unlock: unlock, ready: ready, live: live, say: say, hush: hush };
})();
