/* YantraX 3D head (three.js r160, bundled in js/vendor).
   A white glossy robot head with a dark glass visor; the cyan eyes are drawn
   live on the visor so expressions can blend smoothly.

   Usage (from any page):
     import('./js/head.js').then(function (m) { return m.createHead(el); }).then(function (head) { ... });

   head.mood(name)          set the expression (see MOODS)
   head.react(name)         play a short antic (see ANTICS), then return to the current mood
   head.look(x, y)          look toward x, y in -1..1 (null = drift on its own)
   head.talk(on)            animate a speaking mouth
   head.onMood(fn)          fn(name, colour) whenever the expression changes
   head.mount(el)           move the head into another element
   head.destroy()
*/
import * as THREE from './vendor/three.module.min.js';

/* Mood → pastel panel colour (taken from the reference video) */
export const MOODS = {
  neutral:   '#f4a184',
  happy:     '#fbe29b',
  surprised: '#f59e7f',
  sleepy:    '#b89f9f',
  angel:     '#4cbf9c',
  bored:     '#6c6b70',
  sad:       '#24475a',
  crying:    '#1d3f4f',
  angry:     '#f2316b',
  wink:      '#fbe29b',
  excited:   '#f2316b',
  thinking:  '#b89f9f',
  listening: '#4cbf9c',
  love:      '#f7a1c0',
  dizzy:     '#9c8cf0'
};
export const ANTICS = ['lookAround', 'peek', 'rollEyes', 'yawn', 'sneeze', 'fakeCry', 'pout', 'angel', 'dizzy', 'fakeSleep', 'wink', 'hum', 'nod', 'shake'];

const EYE = '#27c9ff';
const CW = 1024, CH = 540;                 // eye canvas (matches the visor's shape)

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/* ---------------- Eye drawing ---------------- */
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function oval(ctx, cx, cy, w, h) { ctx.beginPath(); ctx.ellipse(cx, cy, w / 2, Math.max(1, h / 2), 0, 0, Math.PI * 2); ctx.fill(); }

/* Each drawer paints both eyes (and mouth) for one mood. s = shared state. */
const DRAW = {
  neutral(ctx, s) { eyesOval(ctx, s, 150, 192); },
  listening(ctx, s) { eyesOval(ctx, s, 150, 192, 1.06, 0.94); },
  talking(ctx, s) { eyesOval(ctx, s, 150, 186); mouth(ctx, s); },
  surprised(ctx, s) {
    eyesOval(ctx, s, 176, 228);
    oval(ctx, CW / 2 + s.lx * 0.5, s.cy + 178 + s.ly * 0.5, 38, 50);
  },
  happy(ctx, s) {                      // filled upper arches ◠ ◠
    for (const side of [-1, 1]) {
      const cx = CW / 2 + side * s.gap + s.lx, cy = s.cy + 10 + s.ly;
      ctx.save();
      oval(ctx, cx, cy, 168, 160);
      ctx.globalCompositeOperation = 'destination-out';
      oval(ctx, cx, cy + 92, 200, 150);
      ctx.restore();
    }
    if (s.talking) mouth(ctx, s);
  },
  wink(ctx, s) {
    const l = CW / 2 - s.gap + s.lx, r = CW / 2 + s.gap + s.lx, cy = s.cy + s.ly;
    oval(ctx, l, cy, 150, 192 * s.blink);
    ctx.lineWidth = 22; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(r + 30, cy, 62, Math.PI * 0.62, Math.PI * 1.38); ctx.stroke();   // ‹ like a "c"
  },
  sleepy(ctx, s) {                     // closed eyes ‿ ‿
    ctx.lineWidth = 18; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const cx = CW / 2 + side * s.gap + s.lx, cy = s.cy + 26 + s.ly;
      ctx.beginPath(); ctx.arc(cx, cy - 46, 74, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
    }
  },
  angel(ctx, s) {                      // ^ ^ and a small smile
    ctx.lineWidth = 20; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const cx = CW / 2 + side * s.gap + s.lx, cy = s.cy + 10 + s.ly;
      ctx.beginPath(); ctx.arc(cx, cy + 40, 70, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
    }
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.arc(CW / 2 + s.lx * 0.5, s.cy + 128 + s.ly * 0.5, 34, Math.PI * 0.18, Math.PI * 0.82); ctx.stroke();
  },
  bored(ctx, s) {                      // flat-top half ovals
    for (const side of [-1, 1]) {
      const cx = CW / 2 + side * s.gap + s.lx + 14, cy = s.cy + 22 + s.ly;
      ctx.save();
      oval(ctx, cx, cy, 164, 150 * Math.max(0.15, s.blink));
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillRect(cx - 120, cy - 120, 240, 120 - 16);
      ctx.restore();
    }
  },
  sad(ctx, s) { lidEyes(ctx, s, 'sad'); },
  angry(ctx, s) { lidEyes(ctx, s, 'angry'); },
  crying(ctx, s) {
    lidEyes(ctx, s, 'sad');
    // tear streams
    for (const side of [-1, 1]) {
      const cx = CW / 2 + side * (s.gap - 10) + s.lx;
      const top = s.cy + 70 + s.ly;
      ctx.beginPath();
      const wob = (y) => Math.sin(y * 0.045 - s.t * 7 + side) * 9;
      ctx.moveTo(cx - 26 + wob(top), top);
      for (let y = top; y <= CH; y += 12) ctx.lineTo(cx - 26 - (y - top) * 0.04 + wob(y), y);
      for (let y = CH; y >= top; y -= 12) ctx.lineTo(cx + 26 + (y - top) * 0.04 + wob(y + 30), y);
      ctx.closePath(); ctx.fill();
    }
  },
  excited(ctx, s) {                    // > <
    ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const cy = s.cy + s.ly;
    for (const side of [-1, 1]) {
      const cx = CW / 2 + side * s.gap + s.lx;
      ctx.beginPath();
      ctx.moveTo(cx + side * 50, cy - 60); ctx.lineTo(cx - side * 40, cy); ctx.lineTo(cx + side * 50, cy + 60);
      ctx.stroke();
    }
    if (s.talking) mouth(ctx, s);
  },
  thinking(ctx, s) {
    const lx = s.lx + 46, ly = s.ly - 40;
    for (const side of [-1, 1]) oval(ctx, CW / 2 + side * s.gap + lx, s.cy + ly, 120, 150 * s.blink);
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha *= 0.5 + 0.5 * Math.max(0, Math.sin(s.t * 4 - i * 0.9));
      oval(ctx, CW / 2 + 290 + i * 46, s.cy - 150 - i * 26, 22 + i * 6, 22 + i * 6);
      ctx.globalAlpha = s.alpha;
    }
  },
  love(ctx, s) {
    for (const side of [-1, 1]) {
      const cx = CW / 2 + side * s.gap + s.lx, cy = s.cy + s.ly - 10, k = 1 + Math.sin(s.t * 6) * 0.06;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
      ctx.beginPath();
      ctx.moveTo(0, 70);
      ctx.bezierCurveTo(-110, 0, -70, -90, 0, -40);
      ctx.bezierCurveTo(70, -90, 110, 0, 0, 70);
      ctx.fill(); ctx.restore();
    }
  },
  dizzy(ctx, s) {                      // spinning spirals
    ctx.lineWidth = 15; ctx.lineCap = 'round'; ctx.shadowBlur = 6;
    for (const side of [-1, 1]) {
      const cx = CW / 2 + side * s.gap + s.lx, cy = s.cy + s.ly;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 3.2; a += 0.08) {
        const r = 8 + a * 9.5, ang = a + s.t * 6 * side;
        const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r * 1.1;
        a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
};
function eyesOval(ctx, s, w, h, kl = 1, kr = 1) {
  const cy = s.cy + s.ly;
  oval(ctx, CW / 2 - s.gap + s.lx, cy, w * kl, h * kl * s.blink);
  oval(ctx, CW / 2 + s.gap + s.lx, cy, w * kr, h * kr * s.blink);
  if (s.talking) mouth(ctx, s);
}
function lidEyes(ctx, s, kind) {
  for (const side of [-1, 1]) {
    const cx = CW / 2 + side * s.gap + s.lx, cy = s.cy + 16 + s.ly;
    ctx.save();
    oval(ctx, cx, cy, 160, 176 * Math.max(0.2, s.blink));
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    // sad: outer corner lower; angry: inner corner lower
    const outer = cx + side * 110, inner = cx - side * 110;
    const yOuter = kind === 'sad' ? cy + 10 : cy - 120;
    const yInner = kind === 'sad' ? cy - 120 : cy + 4;
    ctx.moveTo(inner, yInner); ctx.lineTo(outer, yOuter); ctx.lineTo(outer, cy - 200); ctx.lineTo(inner, cy - 200);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
function mouth(ctx, s) {
  const h = 12 + s.mouth * 44, w = 64 + s.mouth * 18;
  rr(ctx, CW / 2 - w / 2 + s.lx * 0.5, s.cy + 170 - h / 2 + s.ly * 0.5, w, h, Math.min(h, w) / 2);
  ctx.fill();
}

/* LED-dot texture: thin dark lines over the glow */
function ledPattern() {
  const c = document.createElement('canvas'); c.width = 6; c.height = 6;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(0,0,0,0.38)';
  x.fillRect(5, 0, 1, 6); x.fillRect(0, 5, 6, 1);
  return c;
}

/* ---------------- Studio lighting for reflections ---------------- */
function studioEnvironment(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x40444c);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const light = (color, intensity, pos, scale) => {
    const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
    m.position.set(...pos); m.scale.set(...scale); scene.add(m);
  };
  light(0xffffff, 6, [0, 8, 2], [12, 0.2, 6]);        // big softbox above
  light(0xffffff, 3.5, [-7, 2, 4], [0.2, 6, 6]);      // key from the left
  light(0xdfefff, 2.5, [7, 1, 3], [0.2, 5, 5]);       // fill from the right
  light(0xffffff, 1.6, [0, 1, 9], [8, 4, 0.2]);       // front
  light(0x8fe8ff, 1.0, [0, -6, 0], [10, 0.2, 10]);    // cool floor bounce
  const env = pm.fromScene(scene, 0.035).texture;
  pm.dispose();
  return env;
}

/* ---------------- Head ---------------- */
class Head {
  constructor(el, opts) {
    this.opts = Object.assign({ moodColour: true }, opts || {});
    this.listeners = [];
    this.state = {
      mood: 'neutral', prev: 'neutral', blend: 1, blink: 1, nextBlink: 1.5,
      look: null, lx: 0, ly: 0, yaw: 0, pitch: 0, roll: 0, talking: false, mouth: 0,
      antic: null, drift: { x: 0, y: 0, t: 0 }, pop: 0
    };

    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.setClearColor(0x000000, 0);
    r.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    r.domElement.setAttribute('aria-hidden', 'true');

    this.scene = new THREE.Scene();
    this.scene.environment = studioEnvironment(r);
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    this.camera.position.set(0, 0.08, 6.1);

    const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(-3, 4, 5); this.scene.add(key);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7a90, 0.55));

    this.build();
    this.mount(el);
    this.clock = new THREE.Clock();
    this.visible = true;
    this._loop = this.loop.bind(this);
    this._vis = () => { if (!document.hidden) this.clock.getDelta(); };
    document.addEventListener('visibilitychange', this._vis);
    this.raf = requestAnimationFrame(this._loop);
  }

  build() {
    const rig = this.rig = new THREE.Group();
    const head = this.head = new THREE.Group();
    rig.add(head); this.scene.add(rig);
    const S = this.SHELL = new THREE.Vector3(1.18, 0.98, 1.05);

    const white = new THREE.MeshPhysicalMaterial({ color: 0xf3f5f7, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.2 });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), white);
    shell.scale.copy(S);
    head.add(shell);

    // Visor: front patch of a slightly larger sphere, cut to a rounded rectangle with an alpha mask
    this.eyeCanvas = document.createElement('canvas'); this.eyeCanvas.width = CW; this.eyeCanvas.height = CH;
    this.ectx = this.eyeCanvas.getContext('2d');
    this.led = this.ectx.createPattern(ledPattern(), 'repeat');
    this.eyeTex = new THREE.CanvasTexture(this.eyeCanvas);
    this.eyeTex.colorSpace = THREE.SRGBColorSpace;
    this.eyeTex.anisotropy = 4;

    const mask = document.createElement('canvas'); mask.width = 512; mask.height = 270;
    const m = mask.getContext('2d');
    m.fillStyle = '#000'; m.fillRect(0, 0, 512, 270);
    m.fillStyle = '#fff'; rr(m, 14, 16, 484, 238, 108); m.fill();
    const maskTex = new THREE.CanvasTexture(mask);

    const W = 1.9, H = 1.04;                          // visor angular size (radians)
    const visorGeo = new THREE.SphereGeometry(1, 128, 72, Math.PI / 2 - W / 2, W, Math.PI / 2 - H / 2 + 0.05, H);
    this.visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x07101c, roughness: 0.22, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.55,
      emissive: 0xffffff, emissiveMap: this.eyeTex, emissiveIntensity: 1.0,
      alphaMap: maskTex, alphaTest: 0.5
    });
    this.visorMat.toneMapped = false;            // keep the eye colour pure and bright
    const visor = new THREE.Mesh(visorGeo, this.visorMat);
    visor.scale.set(S.x * 1.012, S.y * 1.012, S.z * 1.012);
    head.add(visor);

    // Thin grey rim just outside the visor
    const rimMat = new THREE.MeshPhysicalMaterial({ color: 0xc9ced6, roughness: 0.4, clearcoat: 0.6 });
    const rimMask = document.createElement('canvas'); rimMask.width = 512; rimMask.height = 270;
    const rm = rimMask.getContext('2d');
    rm.fillStyle = '#000'; rm.fillRect(0, 0, 512, 270);
    rm.fillStyle = '#fff'; rr(rm, 4, 5, 504, 260, 118); rm.fill();
    rimMat.alphaMap = new THREE.CanvasTexture(rimMask); rimMat.alphaTest = 0.5;
    const rim = new THREE.Mesh(visorGeo, rimMat);
    rim.scale.set(S.x * 1.006, S.y * 1.006, S.z * 1.006);
    head.add(rim);

    // Ears
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x1b1f26, roughness: 0.35, metalness: 0.4, clearcoat: 0.8 });
    const teal = new THREE.MeshStandardMaterial({ color: 0x0f2f33, emissive: 0x39e0d0, emissiveIntensity: 1.4, roughness: 0.4 });
    this.tealMat = teal;
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 48), dark);
      disc.rotation.z = Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 16, 64), teal);
      ring.rotation.y = Math.PI / 2; ring.position.x = side * 0.105;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 40), white);
      cap.rotation.z = Math.PI / 2; cap.position.x = side * 0.11;
      ear.add(disc, ring, cap);
      ear.position.set(side * 1.15, -0.04, 0);
      head.add(ear);
    }

    // Top light
    const top = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 8, 24), teal);
    top.rotation.z = Math.PI / 2; top.position.set(0, 0.975, 0.08);
    head.add(top);

    // Halo (angel)
    this.haloMat = new THREE.MeshStandardMaterial({ color: 0xfff3d1, emissive: 0xfff0c2, emissiveIntensity: 1.2, roughness: 0.35, transparent: true, opacity: 0 });
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.055, 20, 96), this.haloMat);
    this.halo.rotation.x = Math.PI / 2 - 0.12; this.halo.position.set(0, 1.42, 0);
    this.halo.visible = false;
    rig.add(this.halo);

    rig.scale.setScalar(0.92);
  }

  mount(el) {
    if (!el) return;
    this.el = el;
    el.appendChild(this.renderer.domElement);
    if (this.ro) this.ro.disconnect();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    if (this.io) this.io.disconnect();
    this.io = new IntersectionObserver((e) => { this.visible = e[0] ? e[0].isIntersecting : true; });
    this.io.observe(el);
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.el.clientWidth), h = Math.max(1, this.el.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep the whole head (with halo) in view whatever the box shape
    const fit = w / h < 1 ? 6.1 / Math.max(0.55, w / h) : 6.1;
    this.camera.position.z = fit;
    this.camera.updateProjectionMatrix();
  }

  /* ---------- public API ---------- */
  mood(name) {
    if (!DRAW[name] && name !== 'talking') name = 'neutral';
    const s = this.state;
    if (name === s.mood) return;
    s.prev = s.mood; s.mood = name; s.blend = 0; s.pop = 1;
    this.listeners.forEach((fn) => fn(name, MOODS[name] || MOODS.neutral));
  }
  getMood() { return this.state.mood; }
  onMood(fn) { this.listeners.push(fn); fn(this.state.mood, MOODS[this.state.mood]); }
  look(x, y) { this.state.look = (x == null) ? null : { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y || 0)) }; }
  talk(on) { this.state.talking = !!on; }

  react(name) {
    const A = ANTIC_DEFS[name];
    if (!A) return Promise.resolve();
    if (this.state.antic && this.state.antic.done) this.state.antic.done();
    const base = this.state.antic ? this.state.antic.base : this.state.mood;
    return new Promise((resolve) => {
      this.state.antic = { name, t: 0, len: A.len, base, done: resolve, def: A, lastMood: null };
    });
  }
  busy() { return !!this.state.antic; }

  destroy() {
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this._vis);
    if (this.ro) this.ro.disconnect();
    if (this.io) this.io.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /* ---------- animation ---------- */
  loop() {
    this.raf = requestAnimationFrame(this._loop);
    if (document.hidden || !this.visible) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    const s = this.state;

    // Antic sequencer: it can override mood, look and motion for a moment
    let A = null, at = 0;
    if (s.antic) {
      s.antic.t += dt;
      A = s.antic.def; at = s.antic.t / s.antic.len;
      if (at >= 1) {
        const a = s.antic; s.antic = null; A = null;
        this.mood(a.base); a.done && a.done();
      } else {
        const m = A.mood(at);
        if (m && m !== s.mood) this.mood(m);
      }
    }

    s.blend = Math.min(1, s.blend + dt / 0.26);
    s.pop = Math.max(0, s.pop - dt * 3);

    // Blinks (only for open-eye moods)
    s.nextBlink -= dt;
    if (s.nextBlink <= 0) { s.blinkT = 0; s.nextBlink = 2.2 + Math.random() * 3.6; if (Math.random() < 0.18) s.nextBlink = 0.32; }
    if (s.blinkT != null) {
      s.blinkT += dt;
      const k = s.blinkT / 0.16;
      s.blink = k < 0.5 ? 1 - k * 2 * 0.92 : 0.08 + (k - 0.5) * 2 * 0.92;
      if (k >= 1) { s.blink = 1; s.blinkT = null; }
    }

    // Where to look
    let tx, ty;
    if (A && A.look) { const l = A.look(at, t); tx = l[0]; ty = l[1]; }
    else if (s.look) { tx = s.look.x; ty = s.look.y; }
    else {
      s.drift.t -= dt;
      if (s.drift.t <= 0) {
        s.drift.t = 1.6 + Math.random() * 2.8;
        const still = Math.random() < 0.4;
        s.drift.x = still ? 0 : (Math.random() * 2 - 1) * 0.55;
        s.drift.y = still ? 0 : (Math.random() * 2 - 1) * 0.3;
      }
      tx = s.drift.x; ty = s.drift.y;
    }
    s.lx = damp(s.lx, tx * 44, 9, dt);
    s.ly = damp(s.ly, -ty * 26, 9, dt);

    // Head pose
    let yaw = tx * 0.42, pitch = -ty * 0.22, roll = Math.sin(t * 0.7) * 0.03, bob = Math.sin(t * 1.5) * 0.045, sx = 0;
    const md = MOTION[s.mood]; if (md) { const o = md(t); yaw += o[0] || 0; pitch += o[1] || 0; roll += o[2] || 0; bob += o[3] || 0; }
    if (A && A.pose) { const o = A.pose(at, t); yaw += o[0] || 0; pitch += o[1] || 0; roll += o[2] || 0; bob += o[3] || 0; sx = o[4] || 0; }
    s.yaw = damp(s.yaw, yaw, 7, dt); s.pitch = damp(s.pitch, pitch, 7, dt); s.roll = damp(s.roll, roll, 6, dt);
    this.head.rotation.set(s.pitch, s.yaw, s.roll);
    this.rig.position.y = bob;
    this.rig.position.x = damp(this.rig.position.x, sx, 6, dt);
    const sc = 0.92 * (1 + 0.035 * Math.sin(s.pop * Math.PI));
    this.rig.scale.setScalar(sc);

    // Halo for angel
    const wantHalo = s.mood === 'angel';
    this.haloMat.opacity = damp(this.haloMat.opacity, wantHalo ? 1 : 0, 8, dt);
    this.halo.visible = this.haloMat.opacity > 0.02;
    this.halo.position.y = 1.42 + Math.sin(t * 2) * 0.04 + bob;
    this.halo.position.x = this.rig.position.x;
    this.halo.rotation.z = s.roll;

    // Mouth
    const wantMouth = s.talking ? 0.25 + 0.75 * Math.abs(Math.sin(t * 13) * Math.sin(t * 7.3)) : 0;
    s.mouth = damp(s.mouth, wantMouth, 18, dt);

    // Glow breathing; dim when asleep
    const glow = s.mood === 'sleepy' ? 0.55 + Math.sin(t * 1.2) * 0.15 : 0.95 + Math.sin(t * 2.1) * 0.05;
    this.visorMat.emissiveIntensity = damp(this.visorMat.emissiveIntensity, glow, 4, dt);
    this.tealMat.emissiveIntensity = 1.2 + Math.sin(t * 2.4) * 0.25;

    this.drawEyes(t);
    this.renderer.render(this.scene, this.camera);
  }

  drawEyes(t) {
    const ctx = this.ectx, s = this.state;
    ctx.clearRect(0, 0, CW, CH);
    ctx.fillStyle = EYE; ctx.strokeStyle = EYE;
    ctx.shadowColor = EYE; ctx.shadowBlur = 20;
    const k = ease(s.blend);
    const share = { t, lx: s.lx, ly: s.ly, cy: CH / 2 - 14, gap: 176, blink: s.blink, talking: s.talking, mouth: s.mouth };
    const paint = (m, a) => {
      if (a <= 0.01) return;
      ctx.save(); ctx.globalAlpha = a; share.alpha = a;
      (DRAW[m] || DRAW.neutral)(ctx, share);
      ctx.restore();
    };
    if (k < 1) paint(s.prev, 1 - k);
    paint(s.mood, k);
    // LED texture
    ctx.save();
    ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = this.led; ctx.fillRect(0, 0, CW, CH);
    ctx.restore();
    this.eyeTex.needsUpdate = true;
  }
}

/* Idle motion per mood: [yaw, pitch, roll, bob] */
const MOTION = {
  happy: (t) => [0, -0.04, Math.sin(t * 3) * 0.06, Math.abs(Math.sin(t * 4)) * 0.06],
  excited: (t) => [Math.sin(t * 9) * 0.05, -0.06, 0, Math.abs(Math.sin(t * 8)) * 0.09],
  sad: (t) => [0, 0.16, 0.05, -0.08],
  crying: (t) => [Math.sin(t * 18) * 0.02, 0.14, 0, -0.06 + Math.sin(t * 16) * 0.01],
  sleepy: (t) => [0, 0.18 + Math.sin(t * 0.9) * 0.05, 0.12, -0.1],
  angry: (t) => [Math.sin(t * 22) * 0.015, 0.06, 0, 0],
  bored: (t) => [0.18, 0.06, -0.08, -0.04],
  thinking: (t) => [-0.12, -0.12, 0.1, 0],
  surprised: (t) => [0, -0.08, 0, 0.04],
  angel: (t) => [0, -0.05, Math.sin(t * 1.5) * 0.05, 0.05],
  listening: (t) => [0, 0, 0.16, 0],
  love: (t) => [0, -0.05, Math.sin(t * 2) * 0.08, Math.abs(Math.sin(t * 3)) * 0.04],
  dizzy: (t) => [Math.sin(t * 3) * 0.2, 0, Math.sin(t * 4) * 0.2, 0]
};

/* Short antics. mood(p) → mood for progress p (0..1); look(p,t) → [x,y]; pose(p,t) → [yaw,pitch,roll,bob,shiftX] */
const seg = (p, steps) => { for (const [until, v] of steps) if (p < until) return v; return steps[steps.length - 1][1]; };
const ANTIC_DEFS = {
  lookAround: { len: 3.2, mood: () => 'neutral', look: (p) => p < 0.3 ? [-0.95, 0.1] : p < 0.65 ? [0.95, 0.1] : p < 0.85 ? [0, -0.7] : [0, 0] },
  peek: { len: 3.4, mood: (p) => seg(p, [[0.55, 'neutral'], [0.8, 'happy'], [1, 'wink']]), look: (p) => [p < 0.6 ? -1 : 0, 0], pose: (p) => [0, 0, p < 0.6 ? 0.25 : 0, 0, p < 0.6 ? -0.9 : 0] },
  rollEyes: { len: 2.2, mood: (p) => p < 0.85 ? 'neutral' : 'bored', look: (p, t) => [Math.cos(p * Math.PI * 2 - Math.PI / 2) * 0.9, Math.sin(p * Math.PI * 2 - Math.PI / 2) * 0.9 + 0.2] },
  yawn: { len: 3, mood: (p) => seg(p, [[0.15, 'sleepy'], [0.6, 'surprised'], [1, 'sleepy']]), look: () => [0, 0.5], pose: (p) => [0, p > 0.15 && p < 0.6 ? -0.18 : 0.08, 0, 0] },
  sneeze: { len: 1.8, mood: (p) => seg(p, [[0.45, 'thinking'], [0.6, 'excited'], [1, 'happy']]), pose: (p) => [0, p < 0.45 ? -0.2 : p < 0.6 ? 0.35 : 0, 0, 0] },
  fakeCry: { len: 3.4, mood: (p) => p < 0.65 ? 'crying' : 'happy' },
  pout: { len: 2.4, mood: (p) => p < 0.75 ? 'angry' : 'neutral', pose: (p) => [p < 0.75 ? 0.4 : 0, 0.06, 0, 0] },
  angel: { len: 3, mood: () => 'angel' },
  dizzy: { len: 2.8, mood: (p) => p < 0.8 ? 'dizzy' : 'happy', pose: (p) => [p < 0.55 ? ease(p / 0.55) * Math.PI * 2 : 0, 0, 0, 0] },
  fakeSleep: { len: 3.6, mood: (p) => p < 0.75 ? 'sleepy' : 'surprised', pose: (p) => [0, 0, 0, p > 0.75 && p < 0.85 ? 0.12 : 0] },
  wink: { len: 1.4, mood: (p) => p < 0.75 ? 'wink' : 'happy' },
  hum: { len: 3, mood: () => 'happy', pose: (p, t) => [Math.sin(t * 5) * 0.12, 0, Math.sin(t * 5) * 0.1, Math.abs(Math.sin(t * 5)) * 0.06] },
  nod: { len: 1.4, mood: () => 'happy', pose: (p, t) => [0, Math.sin(p * Math.PI * 4) * 0.18, 0, 0] },
  shake: { len: 1.4, mood: () => 'bored', pose: (p) => [Math.sin(p * Math.PI * 4) * 0.3, 0, 0, 0] },
  greet: { len: 2.2, mood: (p) => seg(p, [[0.15, 'surprised'], [0.55, 'wink'], [1, 'happy']]), pose: (p) => [0, 0, p > 0.15 && p < 0.55 ? 0.12 : 0, 0] },
  wakeUp: { len: 1.6, mood: (p) => p < 0.35 ? 'surprised' : 'happy', pose: (p) => [0, 0, 0, p < 0.2 ? 0.1 : 0] }
};

/* ---------- 2D fallback when WebGL is missing ---------- */
function fallback(el) {
  const map = { happy: 'happy', wink: 'happy', angel: 'happy', love: 'happy', excited: 'happy', thinking: 'thinking', sleepy: 'sleep', bored: 'sleep' };
  return new Promise((resolve) => {
    const go = () => {
      const f = window.YXFace.create(el);
      let cur = 'neutral'; const ls = [];
      resolve({
        mood: (m) => { cur = m; f.mood(map[m] || 'idle'); ls.forEach((fn) => fn(m, MOODS[m] || MOODS.neutral)); },
        getMood: () => cur, onMood: (fn) => { ls.push(fn); fn(cur, MOODS[cur]); },
        look: (x, y) => f.lookAt(x, y), talk: (on) => f.talk(on),
        react: () => Promise.resolve(), busy: () => false,
        mount: (e) => e.appendChild(f.el), destroy: () => f.destroy(), fallback: true
      });
    };
    if (window.YXFace) go();
    else { const s = document.createElement('script'); s.src = 'js/face.js'; s.onload = go; document.head.appendChild(s); }
  });
}

export function createHead(el, opts) {
  if (!webglOK()) return fallback(el);
  try { return Promise.resolve(new Head(el, opts)); } catch (e) { console.warn('[YantraX] 3D head failed, using 2D face', e); return fallback(el); }
}
export const LIST = Object.keys(DRAW);
