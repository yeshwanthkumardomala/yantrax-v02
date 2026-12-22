/* YantraX animated face.
   YXFace.create(element) -> { mood(name), talk(on), level(0..1), lookAt(x,y), destroy() }
   Moods: "idle", "happy", "thinking", "sleep". Talking moves the mouth. */
(function () {
  var NS = 'http://www.w3.org/2000/svg';

  var CSS = '' +
    '.yxf{width:100%;height:100%;display:block;overflow:visible}' +
    '.yxf .eye{transform-box:fill-box;transform-origin:center;transition:transform .12s ease}' +
    '.yxf .eyes{transition:transform .5s cubic-bezier(.3,.7,.3,1)}' +
    '.yxf .lid{transition:opacity .2s}' +
    '.yxf .mouth{transition:height .07s linear,y .07s linear,width .2s,x .2s}' +
    '.yxf .smile{transition:opacity .25s}' +
    '.yxf .think{opacity:0;transition:opacity .25s}' +
    '.yxf.m-thinking .think{opacity:1}' +
    '.yxf .think circle{animation:yxfdot 1.2s infinite ease-in-out}' +
    '.yxf .think circle:nth-child(2){animation-delay:.2s}.yxf .think circle:nth-child(3){animation-delay:.4s}' +
    '@keyframes yxfdot{0%,100%{opacity:.25}50%{opacity:1}}' +
    '.yxf .bulb{animation:yxfbulb 2.4s infinite}' +
    '@keyframes yxfbulb{0%,100%{opacity:.35}50%{opacity:1}}' +
    '.yxf.talking .bulb{animation-duration:.6s}' +
    '.yxf .zzz{opacity:0;transition:opacity .4s}.yxf.m-sleep .zzz{opacity:1}' +
    '@media (prefers-reduced-motion:reduce){.yxf .bulb,.yxf .think circle{animation:none}}';

  var injected = false;
  function inject() {
    if (injected) return; injected = true;
    var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
  }

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function create(host, opts) {
    inject();
    opts = opts || {};
    var accent = opts.accent || '#ff7a1a';
    var eyeColor = opts.eye || '#ffd9b3';

    var svg = el('svg', { viewBox: '0 0 240 190', class: 'yxf m-idle', 'aria-hidden': 'true' });
    var defs = el('defs', {}, svg);
    var glow = el('filter', { id: 'yxglow' + Math.random().toString(36).slice(2, 7), x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
    el('feGaussianBlur', { stdDeviation: '3.5', result: 'b' }, glow);
    var merge = el('feMerge', {}, glow);
    el('feMergeNode', { in: 'b' }, merge); el('feMergeNode', { in: 'SourceGraphic' }, merge);
    var glowUrl = 'url(#' + glow.getAttribute('id') + ')';

    // Antenna
    el('line', { x1: 120, y1: 30, x2: 120, y2: 12, stroke: accent, 'stroke-width': 5, 'stroke-linecap': 'round' }, svg);
    el('circle', { cx: 120, cy: 9, r: 7, fill: accent, class: 'bulb', filter: glowUrl }, svg);
    // Ears
    el('rect', { x: 4, y: 80, width: 14, height: 42, rx: 6, fill: accent }, svg);
    el('rect', { x: 222, y: 80, width: 14, height: 42, rx: 6, fill: accent }, svg);
    // Head / screen
    el('rect', { x: 18, y: 30, width: 204, height: 150, rx: 38, fill: '#0b0f15', stroke: accent, 'stroke-width': 5 }, svg);
    el('rect', { x: 34, y: 46, width: 172, height: 118, rx: 28, fill: '#05070a' }, svg);

    // Eyes
    var eyes = el('g', { class: 'eyes' }, svg);
    var eyeL = el('rect', { class: 'eye', x: 70, y: 74, width: 30, height: 40, rx: 15, fill: eyeColor, filter: glowUrl }, eyes);
    var eyeR = el('rect', { class: 'eye', x: 140, y: 74, width: 30, height: 40, rx: 15, fill: eyeColor, filter: glowUrl }, eyes);
    // Happy eyes (^ ^)
    var happy = el('g', { class: 'lid', opacity: 0, stroke: eyeColor, 'stroke-width': 7, fill: 'none', 'stroke-linecap': 'round', filter: glowUrl }, svg);
    el('path', { d: 'M70 98 Q85 78 100 98' }, happy);
    el('path', { d: 'M140 98 Q155 78 170 98' }, happy);
    // Sleep eyes (— —)
    var sleepy = el('g', { class: 'lid', opacity: 0, stroke: eyeColor, 'stroke-width': 6, 'stroke-linecap': 'round', filter: glowUrl }, svg);
    el('line', { x1: 70, y1: 96, x2: 100, y2: 96 }, sleepy);
    el('line', { x1: 140, y1: 96, x2: 170, y2: 96 }, sleepy);

    // Mouth (talking bar) + smile
    var mouth = el('rect', { class: 'mouth', x: 102, y: 136, width: 36, height: 6, rx: 3, fill: accent, filter: glowUrl }, svg);
    var smile = el('path', { class: 'smile', d: 'M98 134 Q120 152 142 134', stroke: accent, 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round', opacity: 0, filter: glowUrl }, svg);

    // Thinking dots
    var think = el('g', { class: 'think', fill: eyeColor }, svg);
    el('circle', { cx: 186, cy: 40, r: 4 }, think); el('circle', { cx: 198, cy: 30, r: 5 }, think); el('circle', { cx: 212, cy: 18, r: 6 }, think);
    // Zzz
    var z = el('text', { class: 'zzz', x: 182, y: 34, fill: eyeColor, 'font-size': 20, 'font-family': 'ui-monospace,monospace', 'font-weight': 700 }, svg);
    z.textContent = 'z z';

    host.appendChild(svg);

    var state = { mood: 'idle', talking: false, alive: true };
    var timers = [];

    function setMouth(h, w) {
      w = w || 36;
      mouth.setAttribute('height', h);
      mouth.setAttribute('y', 139 - h / 2);
      mouth.setAttribute('width', w);
      mouth.setAttribute('x', 120 - w / 2);
    }

    function blink() {
      if (!state.alive) return;
      if (state.mood === 'idle' || state.mood === 'thinking') {
        eyeL.style.transform = eyeR.style.transform = 'scaleY(.08)';
        setTimeout(function () { eyeL.style.transform = eyeR.style.transform = ''; }, 130);
        if (Math.random() < .2) setTimeout(blink, 280);   // sometimes a double blink
      }
      timers.push(setTimeout(blink, 2200 + Math.random() * 3800));
    }

    function wander() {
      if (!state.alive) return;
      if (state.mood === 'idle' && !state.manualLook) {
        var x = (Math.random() * 2 - 1) * 12, y = (Math.random() * 2 - 1) * 6;
        if (Math.random() < .35) { x = 0; y = 0; }
        eyes.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      }
      timers.push(setTimeout(wander, 1600 + Math.random() * 2600));
    }

    var talkTimer = null;
    function talkLoop() {
      if (!state.talking) return;
      var h = 4 + Math.random() * 20;
      setMouth(h, 30 + Math.random() * 14);
      talkTimer = setTimeout(talkLoop, 70 + Math.random() * 70);
    }

    function render() {
      svg.setAttribute('class', 'yxf m-' + state.mood + (state.talking ? ' talking' : ''));
      var showRound = state.mood === 'idle' || state.mood === 'thinking';
      eyeL.style.opacity = eyeR.style.opacity = showRound ? 1 : 0;
      happy.setAttribute('opacity', state.mood === 'happy' ? 1 : 0);
      sleepy.setAttribute('opacity', state.mood === 'sleep' ? 1 : 0);
      smile.setAttribute('opacity', state.mood === 'happy' && !state.talking ? 1 : 0);
      mouth.style.opacity = state.mood === 'happy' && !state.talking ? 0 : 1;
      if (state.mood === 'thinking') eyes.style.transform = 'translate(10px,-8px)';
      else if (state.mood !== 'idle') eyes.style.transform = '';
      if (!state.talking) setMouth(state.mood === 'sleep' ? 4 : 6, state.mood === 'thinking' ? 22 : 36);
    }

    blink(); wander(); render();

    return {
      el: svg,
      mood: function (m) { state.mood = m || 'idle'; render(); },
      talk: function (on) {
        state.talking = !!on; clearTimeout(talkTimer);
        if (on) { if (state.mood === 'sleep' || state.mood === 'thinking') state.mood = 'idle'; talkLoop(); }
        render();
      },
      /* Optional: drive the mouth from speech word events */
      pulse: function () { if (state.talking) { setMouth(16 + Math.random() * 8, 40); } },
      lookAt: function (x, y) {
        state.manualLook = x != null;
        eyes.style.transform = x == null ? '' : 'translate(' + (x * 12) + 'px,' + (y * 6) + 'px)';
      },
      destroy: function () { state.alive = false; timers.forEach(clearTimeout); clearTimeout(talkTimer); svg.remove(); }
    };
  }

  window.YXFace = { create: create };
})();
