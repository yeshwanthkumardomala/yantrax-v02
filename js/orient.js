/* YantraX orientation — shared by every page.
   Wraps the page in a rotatable "stage" and adds a hidden control bar.
   Keys: [ rotate left · ] rotate right · 0 reset · V show/hide bar.
   Any element with data-orient-toggle also shows/hides the bar.
   The chosen mode + angle are remembered across pages. */
(function () {
  var KEY = 'yantrax-view';

  var css = '' +
    'html,body{height:100%}' +
    'body.yx-oriented{overflow:hidden;background:color-mix(in srgb,var(--bg) 55%,#000) !important;background-image:none !important}' +
    '.yx-stage{position:fixed;left:50%;top:50%;width:100vw;height:100vh;transform:translate(-50%,-50%) rotate(0deg);' +
      'transition:transform .45s cubic-bezier(.2,.8,.2,1),width .45s,height .45s,border-radius .45s;' +
      'overflow-y:auto;overflow-x:hidden;container-type:inline-size;background-attachment:local !important}' +
    '.yx-stage.framed{border:1px solid var(--line-2);border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.45),0 0 0 6px var(--panel)}' +
    '.yx-bar{position:fixed;right:16px;bottom:16px;z-index:1000;display:flex;align-items:center;gap:4px;flex-wrap:wrap;' +
      'background:var(--glass);backdrop-filter:blur(8px);border:1px solid var(--line);border-radius:14px;padding:6px;' +
      'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:.78rem;max-width:calc(100vw - 32px);color:var(--muted)}' +
    '.yx-bar[hidden]{display:none}' +
    '.yx-bar button{background:transparent;color:var(--muted);border:1px solid transparent;border-radius:9px;padding:7px 10px;' +
      'cursor:pointer;font:inherit;display:inline-flex;align-items:center;gap:6px}' +
    '.yx-bar button:hover{color:var(--text);background:var(--panel-2)}' +
    '.yx-bar button[aria-pressed="true"]{color:var(--accent-text);border-color:var(--accent)}' +
    '.yx-bar .sep{width:1px;height:22px;background:var(--line);margin:0 2px}' +
    '.yx-bar .deg{color:var(--accent-text);min-width:42px;text-align:center}' +
    '.yx-bar svg{width:15px;height:15px}' +
    '.yx-toggle{background:transparent;border:1px solid var(--line);color:var(--text);border-radius:9px;width:34px;height:34px;' +
      'display:inline-grid;place-items:center;cursor:pointer;padding:0}' +
    '.yx-toggle:hover{color:var(--text);border-color:var(--line-2)}' +
    '.yx-toggle svg{width:17px;height:17px}' +
    '@media (prefers-reduced-motion:reduce){.yx-stage{transition:none}}' +
    '@media print{body.yx-oriented{overflow:visible}.yx-stage{position:static;transform:none !important;width:auto !important;height:auto !important;overflow:visible}.yx-bar{display:none !important}}';

  var barHTML = '' +
    '<button data-mode="auto" title="Fill the screen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>Auto</button>' +
    '<button data-mode="portrait" title="Portrait (9:16)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="7" y="3" width="10" height="18" rx="2"/></svg>Portrait</button>' +
    '<button data-mode="landscape" title="Landscape (16:9)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="18" height="10" rx="2"/></svg>Landscape</button>' +
    '<span class="sep"></span>' +
    '<button data-rot="-90" title="Rotate 90° left  [" aria-label="Rotate 90 degrees left"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg></button>' +
    '<span class="deg">0°</span>' +
    '<button data-rot="90" title="Rotate 90° right  ]" aria-label="Rotate 90 degrees right"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg></button>' +
    '<button data-reset title="Reset rotation  0" aria-label="Reset rotation">0</button>' +
    '<span class="sep"></span>' +
    '<button data-close title="Hide  V" aria-label="Hide orientation bar">✕</button>';

  function init() {
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    var body = document.body;
    var cs = getComputedStyle(body);

    // Wrap everything (except scripts) in the stage
    var stage = document.createElement('div');
    stage.className = 'yx-stage';
    stage.id = 'yx-stage';
    Array.prototype.slice.call(body.childNodes).forEach(function (n) {
      if (n.nodeType === 1 && n.tagName === 'SCRIPT') return;
      stage.appendChild(n);
    });
    body.insertBefore(stage, body.firstChild);
    // Move the page background onto the stage so it rotates with the content (again whenever the theme changes)
    function syncBg() {
      var on = body.classList.contains('yx-oriented');
      if (on) body.classList.remove('yx-oriented');
      var c = getComputedStyle(body);
      stage.style.backgroundColor = c.backgroundColor;
      stage.style.backgroundImage = c.backgroundImage;
      stage.style.backgroundSize = c.backgroundSize;
      stage.style.backgroundPosition = c.backgroundPosition;
      if (on) body.classList.add('yx-oriented');
    }
    syncBg();
    body.classList.add('yx-oriented');
    if (window.MutationObserver) new MutationObserver(syncBg).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    var bar = document.createElement('div');
    bar.className = 'yx-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'View orientation');
    bar.hidden = true;
    bar.innerHTML = barHTML;
    body.appendChild(bar);

    var state = { mode: 'auto', rot: 0 };
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && typeof s.rot === 'number' && /^(auto|portrait|landscape)$/.test(s.mode)) state = s;
    } catch (e) {}
    function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

    function layout() {
      var W = window.innerWidth, H = window.innerHeight;
      var norm = ((state.rot % 360) + 360) % 360;
      var turned = norm % 180 === 90;
      var pad = state.mode === 'auto' ? 0 : 24;
      var aw = (turned ? H : W) - pad * 2, ah = (turned ? W : H) - pad * 2;
      var w = aw, h = ah;
      if (state.mode !== 'auto') {
        var r = state.mode === 'portrait' ? 9 / 16 : 16 / 9;
        if (aw / ah > r) { h = ah; w = ah * r; } else { w = aw; h = aw / r; }
      }
      stage.style.width = Math.floor(w) + 'px';
      stage.style.height = Math.floor(h) + 'px';
      stage.style.transform = 'translate(-50%,-50%) rotate(' + state.rot + 'deg)';
      stage.classList.toggle('framed', state.mode !== 'auto');
      bar.querySelector('.deg').textContent = norm + '°';
      bar.querySelectorAll('[data-mode]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
      });
    }

    function rotate(d) { state.rot += d; layout(); save(); }
    function reset() { state.rot = 0; layout(); save(); }
    function toggleBar() { bar.hidden = !bar.hidden; }

    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.mode) { state.mode = b.dataset.mode; layout(); save(); }
      else if (b.dataset.rot) rotate(+b.dataset.rot);
      else if ('reset' in b.dataset) reset();
      else if ('close' in b.dataset) bar.hidden = true;
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-orient-toggle]')) { e.preventDefault(); toggleBar(); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target.closest && e.target.closest('input, textarea'))) return;
      if (e.key === '[') rotate(-90);
      else if (e.key === ']') rotate(90);
      else if (e.key === '0') reset();
      else if (e.key === 'v' || e.key === 'V') toggleBar();
    });
    window.addEventListener('resize', layout);

    // Let pages scroll the stage to the top (e.g. on route change)
    window.yxScrollTop = function () { stage.scrollTop = 0; };
    layout();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
