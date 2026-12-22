/* YantraX listening — opt-in reactions to sound from the laptop microphone (Control Centre → Face lab → Listening).
   - Two claps (works offline): wakes YantraX up, or a surprised / celebrate reaction when awake.
   - "Hi YantraX" / "Hey YantraX" (Chrome speech recognition, needs internet): YantraX waves and says hello.
     Add "dance" or "thank you" after its name for those reactions.
   Audio is analysed in the browser and never recorded or stored. Listening pauses while YantraX speaks.

   YXListen.start({ head(), brain(), onStatus(s) })   s: 'off' | 'on' | 'denied' | 'unavailable'
   YXListen.stop() */
(function () {
  var S = function () { return YX.settings; };
  var o = {}, stream = null, ctx = null, raf = 0, rec = null, recOn = false, status = 'off';
  function setStatus(s) { status = s; if (o.onStatus) o.onStatus(s); }
  function speaking() { return (window.speechSynthesis && speechSynthesis.speaking) || (window.yxRemote && yxRemote.debug && yxRemote.debug().live); }
  function react(name) {
    var h = o.head && o.head(), b = o.brain && o.brain();
    if (!h) return;
    if (h.busy() && h.stopAntic) h.stopAntic();      // a clap or its name interrupts whatever it's doing
    if (b) b.wake();
    h.react(name);
  }

  /* ---------- claps: short, loud, sharp sounds, two within 0.25–0.8 s ---------- */
  function startClaps() {
    if (stream || !navigator.mediaDevices) return Promise.resolve();
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (s) {
      stream = s;
      var C = window.AudioContext || window.webkitAudioContext; ctx = new C();
      var src = ctx.createMediaStreamSource(s), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;   // claps are bright; voices less so
      var an = ctx.createAnalyser(); an.fftSize = 512; src.connect(hp); hp.connect(an);
      var buf = new Float32Array(an.fftSize), floor = 0.01, last = 0, first = 0, cool = 0;
      (function loop() {
        an.getFloatTimeDomainData(buf);
        var peak = 0, sum = 0;
        for (var i = 0; i < buf.length; i++) { var v = Math.abs(buf[i]); if (v > peak) peak = v; sum += v * v; }
        var rms = Math.sqrt(sum / buf.length), t = performance.now();
        floor = floor * 0.995 + rms * 0.005;
        var sharp = peak > Math.max(0.22, floor * 9) && peak / Math.max(rms, 1e-4) > 3.2;
        if (sharp && t - last > 120 && t > cool && !speaking()) {
          if (first && t - first > 250 && t - first < 800) { first = 0; cool = t + 2500; claps(); }
          else first = t;
          last = t;
        }
        if (first && t - first > 900) first = 0;
        raf = requestAnimationFrame(loop);
      })();
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    });
  }
  function claps() {
    var b = o.brain && o.brain();
    if (b && b.state === 'sleep') react('wakeUp');
    else react(Math.random() < 0.5 ? 'celebrate' : 'eek');
    if (window.YXStats) YXStats.track('touch');
  }

  /* ---------- "Hi YantraX" ---------- */
  var NAME = /(yantra\s?x|yantrax|yantrix|yantra|tantrax|santrax|antrax|yantraks|yantrix)/i;
  function startWake() {
    var R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return false;
    if (rec) return true;
    rec = new R(); rec.continuous = true; rec.interimResults = false; rec.lang = 'en-IN'; rec.maxAlternatives = 3;
    rec.onresult = function (ev) {
      if (speaking()) return;
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var alts = [].map.call(ev.results[i], function (a) { return a.transcript; }).join(' | ');
        if (!NAME.test(alts)) continue;
        if (/dance/i.test(alts)) react('dance');
        else if (/thank/i.test(alts)) react('thankYou');
        else if (/sing/i.test(alts)) react('sing');
        else {
          react('greet');
          if (window.YXVoice) {
            var g = window.YXSchedule ? YXSchedule.greeting() : 'Hello';
            setTimeout(function () { YXVoice.say(g + '! I am YantraX. Welcome to our showcase!', { style: S().get('voiceStyle') === 'normal' ? 'normal' : 'robot',
              onStart: function () { var h = o.head && o.head(); if (h) h.talk(true); }, onEnd: function () { var h = o.head && o.head(); if (h) h.talk(false); } }); }, 400);
          }
        }
        break;
      }
    };
    rec.onerror = function (e) { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { recOn = false; setStatus('denied'); } };
    rec.onend = function () { if (recOn) setTimeout(function () { if (recOn && !speaking()) { try { rec.start(); } catch (e) {} } else if (recOn) rec.onend(); }, 600); };
    recOn = true;
    try { rec.start(); } catch (e) {}
    return true;
  }

  function start(opts) {
    o = opts || o;
    var wantClaps = S().get('listenClaps') === true, wantWake = S().get('listenWake') === true;
    if (!wantClaps && !wantWake) { stop(); return; }
    if (!window.isSecureContext || !navigator.mediaDevices) { setStatus('unavailable'); return; }
    (wantClaps ? startClaps() : Promise.resolve()).then(function () {
      if (wantWake && !startWake()) { if (!wantClaps) { setStatus('unavailable'); return; } }
      if (!wantWake && rec) { recOn = false; try { rec.stop(); } catch (e) {} rec = null; }
      if (!wantClaps) stopClaps();
      setStatus('on');
    }).catch(function (e) { setStatus(e && e.name === 'NotAllowedError' ? 'denied' : 'unavailable'); });
  }
  function stopClaps() {
    cancelAnimationFrame(raf);
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    if (ctx) { try { ctx.close(); } catch (e) {} ctx = null; }
  }
  function stop() {
    stopClaps();
    recOn = false; if (rec) { try { rec.stop(); } catch (e) {} rec = null; }
    setStatus('off');
  }

  window.YXListen = { start: start, stop: stop, status: function () { return status; }, _claps: claps };
})();
