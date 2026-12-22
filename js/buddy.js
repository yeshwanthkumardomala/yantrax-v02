/* YantraX buddy — the 3D robot character (three.js r160, bundled in js/vendor).
   Rounded head with a black visor face (yellow eyes, pink cheeks and mouth), orange
   ear muffs and cap, a white body and jointed arms that gesture with every emotion.

   import('./js/buddy.js').then(m => m.createBuddy(el)).then(buddy => { ... })

   buddy.mood(name)      emotion (see MOOD_LIST) — face, body pose and effects together
   buddy.react(name)     short antic (see ANTIC_LIST), returns to the current emotion afterwards
   buddy.mode(name)      'idle' | 'explain' (presenting gestures while talking)
   buddy.talk(on)        moving mouth
   buddy.look(x, y)      look toward x, y in -1..1 (null = on its own)
   buddy.onMood(fn)      fn(name, panelColour) on every change
   buddy.stopAntic()     end the current antic at once
   buddy.mount(el), buddy.destroy(), buddy.getMood(), buddy.busy()            */
import * as THREE from './vendor/three.module.min.js';

/* ------------------------------------------------------------------ */
/* Emotions: panel colour, label                                        */
/* ------------------------------------------------------------------ */
export const MOODS = {
  neutral:   ['#f4a184', 'Hello'],
  happy:     ['#fbe29b', 'Happy'],
  wave:      ['#fbe29b', 'Waving'],
  star:      ['#ffcf6b', 'Star-struck'],
  idea:      ['#9fd2ff', 'Idea!'],
  laugh:     ['#fbe29b', 'Laughing'],
  surprised: ['#f59e7f', 'Surprised'],
  sad:       ['#24475a', 'Sad'],
  sleepy:    ['#b89f9f', 'Sleepy'],
  grateful:  ['#4cbf9c', 'Thank you'],
  wink:      ['#fbe29b', 'Wink'],
  love:      ['#f7a1c0', 'Love'],
  angry:     ['#f2316b', 'Grumpy'],
  thinking:  ['#b89f9f', 'Thinking'],
  dizzy:     ['#9c8cf0', 'Dizzy'],
  bored:     ['#6c6b70', 'Bored'],
  crying:    ['#1d3f4f', 'Crying'],
  angel:     ['#4cbf9c', 'Angel'],
  listening: ['#4cbf9c', 'Listening'],
  excited:   ['#ffcf6b', 'Excited'],
  shy:       ['#f7a1c0', 'Shy'],
  proud:     ['#ffcf6b', 'Proud'],
  cool:      ['#9fd2ff', 'Cool'],
  confused:  ['#c9b8e8', 'Confused'],
  scared:    ['#9c8cf0', 'Scared'],
  nervous:   ['#f4a184', 'Nervous'],
  singing:   ['#9fd2ff', 'Singing'],
  talking:   ['#9fd2ff', 'Explaining']
};
export const MOOD_LIST = Object.keys(MOODS).filter((k) => k !== 'talking');
export const ANTIC_LABELS = {
  greet: 'Wave hello', thankYou: 'Thank you', idea: 'Idea', starEyes: 'Star eyes', laughFit: 'Laughing fit', dance: 'Dance',
  peekaboo: 'Peekaboo', lookAround: 'Look around', rollEyes: 'Roll eyes', yawn: 'Yawn', sneeze: 'Sneeze', fakeCry: 'Fake cry',
  pout: 'Pout', angel: 'Angel', dizzy: 'Dizzy spin', fakeSleep: 'Fake sleep', wink: 'Wink', shrug: 'Shrug', love: 'Love',
  waveNobody: 'Wave at nobody', think: 'Think', nod: 'Nod', shake: 'Head shake', wakeUp: 'Wake up', ouch: 'Ouch (bumped)', whoa: 'Whoa (tilted)', sing: 'Sing', blush: 'Blush', showOff: 'Show off', eek: 'Eek!', celebrate: 'Celebrate'
};
export const ANTIC_LIST = Object.keys(ANTIC_LABELS);

/* ------------------------------------------------------------------ */
/* Face (drawn on the visor)                                            */
/* ------------------------------------------------------------------ */
const FW = 1024, FH = 744;
const YEL = '#ffd23f', PINK = '#ff8a86', PINK_IN = '#e5566a', TEAR = '#38b6ff';
const FACE = {
  neutral:   { eyes: 'oval', mouth: 'smile', cheeks: true },
  happy:     { eyes: 'happy', mouth: 'open', cheeks: true },
  wave:      { eyes: 'happy', mouth: 'open', cheeks: true },
  star:      { eyes: 'star', mouth: 'open', cheeks: true },
  idea:      { eyes: 'happy', mouth: 'open', cheeks: true },
  laugh:     { eyes: 'chevron', mouth: 'big', cheeks: true, tears: 'side' },
  surprised: { eyes: 'round', mouth: 'o', cheeks: false },
  sad:       { eyes: 'sadClosed', mouth: 'frown', cheeks: false, tears: 'one' },
  sleepy:    { eyes: 'closed', mouth: 'snore', cheeks: false },
  grateful:  { eyes: 'peace', mouth: 'smile', cheeks: true },
  wink:      { eyes: 'wink', mouth: 'open', cheeks: true },
  love:      { eyes: 'heart', mouth: 'smile', cheeks: true },
  angry:     { eyes: 'slant', mouth: 'frown', cheeks: false },
  thinking:  { eyes: 'up', mouth: 'hmm', cheeks: false },
  dizzy:     { eyes: 'spiral', mouth: 'wavy', cheeks: false },
  bored:     { eyes: 'half', mouth: 'flat', cheeks: false },
  crying:    { eyes: 'sadClosed', mouth: 'wobble', cheeks: false, tears: 'stream' },
  angel:     { eyes: 'happy', mouth: 'smile', cheeks: true },
  listening: { eyes: 'oval', mouth: 'o', cheeks: true },
  talking:   { eyes: 'oval', mouth: 'talk', cheeks: true },
  excited:   { eyes: 'chevron', mouth: 'big', cheeks: true },
  shy:       { eyes: 'closed', mouth: 'smile', cheeks: 'big' },
  proud:     { eyes: 'happy', mouth: 'smile', cheeks: true },
  cool:      { eyes: 'shades', mouth: 'smirk', cheeks: false },
  confused:  { eyes: 'confused', mouth: 'wavy', cheeks: false },
  scared:    { eyes: 'round', mouth: 'wobble', cheeks: false, tears: 'sweat' },
  nervous:   { eyes: 'oval', mouth: 'flat', cheeks: false, tears: 'sweat' },
  singing:   { eyes: 'closed', mouth: 'o', cheeks: true },
  yawn:      { eyes: 'closed', mouth: 'yawn', cheeks: false }
};

function ellipse(c, x, y, w, h) { c.beginPath(); c.ellipse(x, y, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2); c.fill(); }
function star4(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.34 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath(); c.fill();
}
function heart(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath(); c.moveTo(0, 32);
  c.bezierCurveTo(-60, -6, -36, -54, 0, -24); c.bezierCurveTo(36, -54, 60, -6, 0, 32);
  c.fill(); c.restore();
}
function drop(c, x, y, s) {
  c.beginPath(); c.moveTo(x, y - 26 * s);
  c.bezierCurveTo(x + 18 * s, y - 2 * s, x + 16 * s, y + 18 * s, x, y + 18 * s);
  c.bezierCurveTo(x - 16 * s, y + 18 * s, x - 18 * s, y - 2 * s, x, y - 26 * s);
  c.fill();
}

function drawEyes(c, type, s) {
  const G = 205, cy = 300 + s.ly, L = FW / 2 - G + s.lx, R = FW / 2 + G + s.lx;
  c.fillStyle = YEL; c.strokeStyle = YEL; c.lineCap = 'round'; c.lineJoin = 'round';
  const both = (fn) => { fn(L, -1); fn(R, 1); };
  switch (type) {
    case 'oval': both((x) => ellipse(c, x, cy, 96, 150 * s.blink)); break;
    case 'up': both((x) => ellipse(c, x + 30, cy - 34, 84, 124 * s.blink)); break;
    case 'happy': c.lineWidth = 30; both((x) => { c.beginPath(); c.arc(x, cy + 30, 66, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }); break;
    case 'peace': c.lineWidth = 26; both((x) => { c.beginPath(); c.arc(x, cy - 30, 64, Math.PI * 0.2, Math.PI * 0.8); c.stroke(); }); break;
    case 'closed': c.lineWidth = 24; both((x) => { c.beginPath(); c.arc(x, cy - 24, 62, Math.PI * 0.22, Math.PI * 0.78); c.stroke(); }); break;
    case 'sadClosed': c.lineWidth = 24; both((x, side) => {
      c.beginPath(); c.arc(x, cy - 40, 66, Math.PI * (side < 0 ? 0.32 : 0.12), Math.PI * (side < 0 ? 0.88 : 0.68)); c.stroke();
    }); break;
    case 'star': both((x) => star4(c, x, cy, 92 + Math.sin(s.t * 6) * 6)); break;
    case 'chevron': c.lineWidth = 28; both((x, side) => {
      c.beginPath(); c.moveTo(x - side * 46, cy - 52); c.lineTo(x + side * 40, cy); c.lineTo(x - side * 46, cy + 52); c.stroke();
    }); break;
    case 'round': both((x) => {
      c.fillStyle = YEL; ellipse(c, x, cy, 150, 160);
      c.fillStyle = '#0b0b0d'; ellipse(c, x + s.lx * 0.2, cy + 6, 86, 96);
      c.fillStyle = '#ffffff'; ellipse(c, x + 22, cy - 22, 26, 26);
      c.fillStyle = YEL;
    }); break;
    case 'heart': c.fillStyle = '#ff6f91'; both((x) => heart(c, x, cy, 1.55 + Math.sin(s.t * 6) * 0.08)); c.fillStyle = YEL; break;
    case 'slant': both((x, side) => {
      c.save(); ellipse(c, x, cy + 10, 110, 120 * Math.max(0.2, s.blink));
      c.globalCompositeOperation = 'destination-out';
      c.beginPath(); c.moveTo(x - side * 80, cy - 90); c.lineTo(x + side * 80, cy - 90); c.lineTo(x + side * 80, cy + 4); c.lineTo(x - side * 80, cy - 46); c.closePath();
      // inner corner lower: cut a wedge from the outer-top to the inner
      c.fill(); c.restore();
    }); break;
    case 'half': both((x) => {
      c.save(); ellipse(c, x + 16, cy + 20, 110, 120 * Math.max(0.2, s.blink));
      c.globalCompositeOperation = 'destination-out'; c.fillRect(x - 80, cy - 90, 200, 96); c.restore();
    }); break;
    case 'wink':
      ellipse(c, L, cy, 96, 150 * s.blink);
      c.lineWidth = 30; c.beginPath(); c.arc(R, cy + 30, 66, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
      break;
    case 'shades': {                        // sunglasses: dark lenses, yellow rims, a glint
      both((x, side) => {
        const w = 230, h = 150, r = 46, x0 = x - w / 2, y0 = cy - h / 2;
        c.beginPath(); c.moveTo(x0 + r, y0); c.lineTo(x0 + w - r, y0); c.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
        c.lineTo(x0 + w, y0 + h - r); c.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h); c.lineTo(x0 + r, y0 + h);
        c.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); c.lineTo(x0, y0 + r); c.quadraticCurveTo(x0, y0, x0 + r, y0); c.closePath();
        c.fillStyle = '#0b0d12'; c.fill(); c.lineWidth = 14; c.strokeStyle = YEL; c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 12; c.beginPath(); c.moveTo(x0 + 40, y0 + 46); c.lineTo(x0 + 86, y0 + 24); c.stroke();
      });
      c.strokeStyle = YEL; c.lineWidth = 14; c.beginPath(); c.moveTo(L + 115, cy - 30); c.quadraticCurveTo(FW / 2 + s.lx, cy - 52, R - 115, cy - 30); c.stroke();
      c.fillStyle = YEL; c.strokeStyle = YEL; break;
    }
    case 'confused':                         // one eye big, the other squinting up, a raised brow
      ellipse(c, L, cy, 96, 150 * s.blink);
      ellipse(c, R, cy - 22, 78, 88 * s.blink);
      c.lineWidth = 18; c.beginPath(); c.moveTo(R - 60, cy - 118); c.quadraticCurveTo(R, cy - 150, R + 62, cy - 108); c.stroke();
      break;
    case 'spiral': c.lineWidth = 20; both((x, side) => {
      c.beginPath();
      for (let a = 0; a < Math.PI * 2.6; a += 0.08) {
        const r = 8 + a * 11.5, ang = a + s.t * 6 * side;
        const px = x + Math.cos(ang) * r, py = cy + Math.sin(ang) * r;
        a === 0 ? c.moveTo(px, py) : c.lineTo(px, py);
      }
      c.stroke();
    }); break;
  }
}

function drawMouth(c, type, s) {
  const x = FW / 2 + s.lx * 0.6, y = 486 + s.ly * 0.6;
  c.lineCap = 'round';
  const open = (w, h) => {               // D-shaped open mouth with a darker inside
    c.fillStyle = PINK;
    c.beginPath(); c.moveTo(x - w / 2, y - h * 0.25);
    c.quadraticCurveTo(x, y - h * 0.38, x + w / 2, y - h * 0.25);
    c.quadraticCurveTo(x + w / 2, y + h * 0.95, x, y + h * 0.95);
    c.quadraticCurveTo(x - w / 2, y + h * 0.95, x - w / 2, y - h * 0.25);
    c.fill();
    c.fillStyle = PINK_IN; ellipse(c, x, y + h * 0.58, w * 0.5, h * 0.42);
  };
  switch (type) {
    case 'smile': c.strokeStyle = PINK; c.lineWidth = 18; c.beginPath(); c.arc(x, y - 30, 56, Math.PI * 0.2, Math.PI * 0.8); c.stroke(); break;
    case 'open': open(150, 110); break;
    case 'big': open(196, 150 + Math.sin(s.t * 18) * 14); break;
    case 'o': c.fillStyle = PINK; ellipse(c, x, y + 18, 58, 76); c.fillStyle = PINK_IN; ellipse(c, x, y + 26, 30, 40); break;
    case 'yawn': c.fillStyle = PINK; ellipse(c, x, y + 26, 110, 150); c.fillStyle = PINK_IN; ellipse(c, x, y + 44, 64, 90); break;
    case 'snore': c.fillStyle = PINK; const k = 0.7 + Math.sin(s.t * 1.6) * 0.3; ellipse(c, x, y + 20, 40 * k, 44 * k); break;
    case 'frown': c.strokeStyle = PINK; c.lineWidth = 16; c.beginPath(); c.arc(x, y + 62, 46, Math.PI * 1.22, Math.PI * 1.78); c.stroke(); break;
    case 'flat': c.strokeStyle = PINK; c.lineWidth = 16; c.beginPath(); c.moveTo(x - 46, y + 18); c.lineTo(x + 46, y + 18); c.stroke(); break;
    case 'hmm': c.strokeStyle = PINK; c.lineWidth = 16; c.beginPath(); c.moveTo(x - 40, y + 22); c.quadraticCurveTo(x, y + 6, x + 44, y + 12); c.stroke(); break;
    case 'wavy': c.strokeStyle = PINK; c.lineWidth = 15; c.beginPath();
      for (let i = -60; i <= 60; i += 6) { const py = y + 20 + Math.sin(i * 0.12 + s.t * 6) * 10; i === -60 ? c.moveTo(x + i, py) : c.lineTo(x + i, py); }
      c.stroke(); break;
    case 'wobble': open(110, 70 + Math.sin(s.t * 14) * 10); break;
    case 'talk': open(120 + s.mouth * 30, 26 + s.mouth * 96); break;
    case 'smirk': c.strokeStyle = PINK; c.lineWidth = 17; c.beginPath(); c.moveTo(x - 50, y + 22); c.quadraticCurveTo(x + 10, y + 34, x + 56, y - 4); c.stroke(); break;
  }
}

const ANIM_EYES = { star: 1, heart: 1, spiral: 1 }, ANIM_MOUTH = { big: 1, snore: 1, wavy: 1, wobble: 1 };
function faceAnimated(mood) { const f = FACE[mood] || FACE.neutral; return !!(ANIM_EYES[f.eyes] || ANIM_MOUTH[f.mouth] || f.tears); }
function drawFace(c, mood, s, alpha) {
  const f = FACE[mood] || FACE.neutral;
  c.save(); c.globalAlpha = alpha;
  c.translate(FW / 2, FH * 0.5); c.scale(1.22, 1.22); c.translate(-FW / 2, -FH * 0.5);
  c.shadowColor = 'rgba(255,210,63,0.55)'; c.shadowBlur = 18;
  drawEyes(c, f.eyes, s);
  c.shadowBlur = 0;
  if (f.cheeks === 'big') { c.fillStyle = 'rgba(255,110,130,0.92)'; ellipse(c, FW / 2 - 320 + s.lx, 410 + s.ly, 150, 84); ellipse(c, FW / 2 + 320 + s.lx, 410 + s.ly, 150, 84); }
  else if (f.cheeks) { c.fillStyle = 'rgba(255,128,128,0.78)'; ellipse(c, FW / 2 - 330 + s.lx, 420 + s.ly, 96, 52); ellipse(c, FW / 2 + 330 + s.lx, 420 + s.ly, 96, 52); }
  const mouth = (s.talking && mood !== 'sleepy') ? 'talk' : f.mouth;
  drawMouth(c, mouth, s);
  if (f.tears) {
    c.fillStyle = TEAR;
    if (f.tears === 'side') { drop(c, 140, 360 + (s.t * 90 % 60), 1.4); drop(c, FW - 140, 360 + ((s.t * 90 + 30) % 60), 1.4); }
    if (f.tears === 'one') drop(c, FW / 2 + 250, 400 + (s.t * 40 % 90), 1.5);
    if (f.tears === 'sweat') drop(c, FW / 2 + 380 + s.lx, 150 + s.ly + (s.t * 26 % 40), 1.25);
    if (f.tears === 'stream') {
      for (const side of [-1, 1]) {
        const x = FW / 2 + side * 205;
        c.beginPath();
        for (let y = 350; y < FH; y += 10) c.lineTo(x - 26 + Math.sin(y * 0.05 - s.t * 7) * 8, y);
        for (let y = FH; y >= 350; y -= 10) c.lineTo(x + 26 + Math.sin(y * 0.05 - s.t * 7 + 1) * 8, y);
        c.closePath(); c.fill();
      }
    }
  }
  c.restore();
}

/* ------------------------------------------------------------------ */
/* Effect icons (sprites around the character)                         */
/* ------------------------------------------------------------------ */
function iconTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.lineCap = 'round'; x.lineJoin = 'round';
  switch (kind) {
    case 'sparkle': x.fillStyle = '#ffd23f'; star4(x, 64, 64, 56); break;
    case 'z': x.fillStyle = '#2f7cf6'; x.font = '900 104px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Z', 64, 68); break;
    case 'heart': x.fillStyle = '#ff5c8a'; heart(x, 64, 66, 1.45); break;
    case 'note': x.fillStyle = '#ff8a1e'; x.font = '900 100px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♪', 64, 66); break;
    case 'question': x.fillStyle = '#ffffff'; x.strokeStyle = '#2f7cf6'; x.lineWidth = 10; x.font = '900 104px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeText('?', 64, 68); x.fillText('?', 64, 68); break;
    case 'drop': x.fillStyle = '#38b6ff'; drop(x, 64, 70, 2.2); break;
    case 'ray': x.strokeStyle = '#ffc928'; x.lineWidth = 16; x.beginPath(); x.moveTo(64, 108); x.lineTo(64, 20); x.stroke(); break;
    case 'line': x.strokeStyle = '#2f7cf6'; x.lineWidth = 12; x.beginPath(); x.arc(20, 64, 50, -0.6, 0.6); x.stroke(); x.beginPath(); x.arc(20, 64, 80, -0.45, 0.45); x.stroke(); break;
    case 'bulb': {
      x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(64, 52, 34, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#c9a040'; x.fillRect(50, 80, 28, 10); x.fillStyle = '#9b7a2d'; x.fillRect(53, 92, 22, 9);
      x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(52, 42, 9, 0, Math.PI * 2); x.fill();
      break;
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                     */
/* ------------------------------------------------------------------ */
function roundedBox(w, h, d, r, seg = 24) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg);
  const p = g.attributes.position, nAttr = g.attributes.normal;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const inner = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r), negInner = inner.clone().negate();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).multiply(new THREE.Vector3(w, h, d));
    c.copy(v).clamp(negInner, inner);
    n.copy(v).sub(c);
    if (n.lengthSq() > 1e-10) { n.normalize(); v.copy(c).addScaledVector(n, r); nAttr.setXYZ(i, n.x, n.y, n.z); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  p.needsUpdate = true; nAttr.needsUpdate = true;
  return g;
}

/* ------------------------------------------------------------------ */
/* Body poses. Right arm values; the left arm is mirrored.              */
/* s: shoulder [x, y, z]  e: elbow [x, z]  w: wrist [x, z]  h: hand shape */
/* ------------------------------------------------------------------ */
const A = (s, e, w, h) => ({ s, e, w: w || [0, 0], h: h || 'open' });
const REST = A([0.1, 0, 0.16], [-0.35, 0], [0, 0], 'open');
const ARMS = {
  rest: REST,
  slump: A([0.05, 0, 0.06], [-0.12, 0], [0, 0], 'open'),
  waveUp: (t) => A([-0.15, 0, 1.25], [0, 1.35], [0, Math.sin(t * 9) * 0.45], 'open'),
  fist: (t) => A([-0.95, 0, 0.42], [-1.6, 0], [0, 0], 'fist'),
  pointUp: A([-0.25, 0, 1.0], [0, 1.5], [0, 0], 'point'),
  belly: A([-0.5, 0, 0.2], [-1.3, -0.8], [0, 0], 'fist'),
  handsUp: A([-0.3, 0, 0.8], [0, 1.65], [0, 0], 'open'),
  mouth: A([-1.0, 0, 0.32], [-2.0, -0.55], [0, 0], 'fist'),
  chin: A([-1.25, 0, -0.32], [-1.7, -0.3], [0, 0], 'fist'),
  namaste: A([-0.8, 0, 0.24], [-1.45, -0.98], [0, 0], 'open'),
  heart: A([-0.75, 0, 0.3], [-1.5, -0.75], [0, 0], 'open'),
  cover: A([-1.5, 0, -0.05], [-1.7, -0.5], [-0.3, 0], 'open'),
  cross: A([-0.55, 0, 0.14], [-1.45, -1.3], [0, 0], 'fist'),
  shrug: A([-0.35, 0, 0.55], [-0.9, 0.35], [-0.5, 0], 'open'),
  present: A([-0.75, 0, 0.5], [-0.75, 0.2], [-0.5, 0], 'open'),
  pointSide: A([-0.45, 0, 1.15], [-0.35, 0.25], [0, 0], 'point'),
  pointFwd: A([-1.25, 0, 0.36], [-0.25, 0], [0, 0], 'point'),
  ear: A([-0.3, 0, 1.75], [0, 1.85], [0, 0], 'open'),
  danceA: (t) => A([-0.3, 0, 0.9 + Math.sin(t * 6) * 0.55], [0, 0.9 + Math.sin(t * 6) * 0.5], [0, 0], 'fist'),
  danceB: (t) => A([-0.3, 0, 0.9 - Math.sin(t * 6) * 0.55], [0, 0.9 - Math.sin(t * 6) * 0.5], [0, 0], 'fist'),
  loose: (t) => A([Math.sin(t * 4) * 0.3, 0, 0.35 + Math.sin(t * 3) * 0.25], [-0.4, 0], [0, 0], 'open')
};
/* pose = right arm, left arm, head [pitch, roll], body [bob, lean], effects */
const P = (r, l, head, body, fx) => ({ r, l: l || r, head: head || [0, 0], body: body || [0, 0], fx: fx || [] });
const POSES = {
  neutral: P('rest', 'rest'),
  happy: P('rest', 'rest', [-0.05, 0.06], [0.03, 0]),
  wave: P('waveUp', 'rest', [-0.04, 0.12], [0, 0.04], ['rays']),
  star: P('fist', 'fist', [-0.08, 0], [0.05, 0], ['sparkles']),
  idea: P('pointUp', 'rest', [-0.1, -0.1], [0, -0.03], ['bulb']),
  laugh: P('belly', 'belly', [-0.16, -0.12], [0.02, 0], ['lines']),
  surprised: P('handsUp', 'handsUp', [-0.1, 0], [0.06, 0], ['exclaim']),
  sad: P('slump', 'slump', [0.22, 0.08], [-0.06, 0]),
  sleepy: P('slump', 'slump', [0.3, 0.22], [-0.08, 0], ['zzz']),
  grateful: P('namaste', 'namaste', [0.12, 0], [0, 0], ['glow']),
  wink: P('pointFwd', 'rest', [0, 0.14], [0, 0.03], ['sparkles']),
  love: P('heart', 'heart', [-0.05, 0.1], [0.02, 0], ['hearts']),
  angry: P('cross', 'cross', [0.08, 0], [0, 0]),
  thinking: P('chin', 'rest', [-0.1, 0.16], [0, 0], ['question']),
  dizzy: P('loose', 'loose', [0, 0], [0, 0], ['orbit']),
  bored: P('slump', 'slump', [0.08, -0.18], [-0.03, 0]),
  crying: P('cover', 'cover', [0.12, 0], [-0.02, 0]),
  angel: P('namaste', 'namaste', [-0.06, 0], [0.04, 0], ['halo']),
  listening: P('ear', 'rest', [0, 0.2], [0, 0]),
  talking: P('present', 'rest', [-0.04, 0], [0, 0]),
  excited: P('handsUp', 'handsUp', [-0.12, 0], [0.07, 0], ['sparkles']),
  shy: P('mouth', 'rest', [0.18, -0.14], [0, 0.02]),
  proud: P('belly', 'belly', [-0.16, 0], [0.04, 0], ['rays']),
  cool: P('cross', 'cross', [-0.05, 0.1], [0, 0.03], ['sparkles']),
  confused: P('chin', 'rest', [0, 0.24], [0, 0], ['question']),
  scared: P('cover', 'cover', [0.12, 0], [-0.05, 0], ['lines']),
  nervous: P('rest', 'rest', [0.06, 0.12], [-0.02, 0]),
  singing: P('present', 'present', [-0.12, 0.1], [0.02, 0], ['notes']),
  // poses used only inside antics
  yawn: P('mouth', 'rest', [-0.2, 0], [0, 0]),
  shrug: P('shrug', 'shrug', [0, 0.14], [0.05, 0]),
  dance: P('danceA', 'danceB', [0, 0], [0, 0], ['notes']),
  peek: P('cover', 'cover', [0, 0], [0, 0]),
  pointSide: P('pointSide', 'rest', [0, -0.1], [0, -0.04]),
  present2: P('rest', 'present', [-0.04, 0], [0, 0]),
  openBoth: P('present', 'present', [-0.06, 0], [0, 0])
};
const MOOD_POSE = { talking: 'talking' };

/* Explain mode: gestures cycled while talking */
const GESTURES = ['talking', 'present2', 'openBoth', 'pointSide', 'idea', 'talking', 'present2', 'happy'];

/* ------------------------------------------------------------------ */
/* Antics: [until (0..1), emotion, pose (optional)]                    */
/* ------------------------------------------------------------------ */
const ANTICS = {
  greet:      { len: 2.6, seq: [[1, 'wave', 'wave']] },
  wakeUp:     { len: 2.0, seq: [[0.4, 'surprised', 'surprised'], [1, 'wave', 'wave']] },
  thankYou:   { len: 2.2, seq: [[1, 'grateful', 'grateful']] },
  idea:       { len: 2.4, seq: [[0.25, 'thinking', 'thinking'], [1, 'idea', 'idea']] },
  starEyes:   { len: 2.4, seq: [[1, 'star', 'star']] },
  laughFit:   { len: 2.8, seq: [[1, 'laugh', 'laugh']] },
  dance:      { len: 3.6, seq: [[1, 'happy', 'dance']] },
  peekaboo:   { len: 3.0, seq: [[0.55, 'neutral', 'peek'], [0.7, 'surprised', 'surprised'], [1, 'laugh', 'laugh']] },
  lookAround: { len: 3.2, seq: [[1, 'neutral', 'neutral']], look: (p) => p < 0.3 ? [-0.95, 0.1] : p < 0.65 ? [0.95, 0.1] : p < 0.85 ? [0, 0.7] : [0, 0] },
  rollEyes:   { len: 2.2, seq: [[0.85, 'neutral', 'bored'], [1, 'bored', 'bored']], look: (p) => [Math.cos(p * Math.PI * 2 - Math.PI / 2) * 0.9, Math.sin(p * Math.PI * 2 - Math.PI / 2) * 0.9 + 0.2] },
  yawn:       { len: 3.0, seq: [[0.15, 'sleepy', 'sleepy'], [0.7, 'yawn', 'yawn'], [1, 'sleepy', 'sleepy']] },
  sneeze:     { len: 2.0, seq: [[0.45, 'thinking', 'yawn'], [0.6, 'surprised', 'surprised'], [1, 'laugh', 'laugh']] },
  fakeCry:    { len: 3.4, seq: [[0.6, 'crying', 'crying'], [1, 'laugh', 'laugh']] },
  pout:       { len: 2.6, seq: [[0.8, 'angry', 'angry'], [1, 'neutral', 'neutral']] },
  angel:      { len: 3.0, seq: [[1, 'angel', 'angel']] },
  dizzy:      { len: 3.0, seq: [[0.85, 'dizzy', 'dizzy'], [1, 'happy', 'happy']], spin: true },
  fakeSleep:  { len: 3.8, seq: [[0.7, 'sleepy', 'sleepy'], [1, 'surprised', 'surprised']] },
  wink:       { len: 1.8, seq: [[1, 'wink', 'wink']] },
  shrug:      { len: 2.2, seq: [[1, 'bored', 'shrug']] },
  love:       { len: 2.6, seq: [[1, 'love', 'love']] },
  waveNobody: { len: 3.4, seq: [[0.6, 'happy', 'wave'], [1, 'bored', 'shrug']], look: (p) => p < 0.6 ? [0.9, 0.1] : [0, 0] },
  think:      { len: 2.6, seq: [[1, 'thinking', 'thinking']] },
  nod:        { len: 1.4, seq: [[1, 'happy', 'happy']], nod: true },
  shake:      { len: 1.4, seq: [[1, 'bored', 'bored']], shake: true },
  ouch:       { len: 2.6, seq: [[0.3, 'surprised', 'surprised'], [0.85, 'dizzy', 'dizzy'], [1, 'happy', 'happy']], spin: true },
  sing:       { len: 4.0, seq: [[1, 'singing', 'singing']] },
  blush:      { len: 2.6, seq: [[1, 'shy', 'shy']] },
  showOff:    { len: 3.2, seq: [[0.4, 'proud', 'proud'], [1, 'cool', 'cool']] },
  eek:        { len: 2.6, seq: [[0.45, 'scared', 'scared'], [1, 'nervous', 'nervous']], shake: true },
  celebrate:  { len: 2.8, seq: [[1, 'excited', 'excited']], nod: true },
  whoa:       { len: 2.2, seq: [[0.5, 'surprised', 'surprised'], [1, 'thinking', 'thinking']], shake: true }
};

/* ------------------------------------------------------------------ */
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }

function studioEnvironment(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x5a5f68);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const light = (color, k, pos, scl) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) })); m.position.set(...pos); m.scale.set(...scl); scene.add(m); };
  light(0xffffff, 5, [0, 8, 2], [12, 0.2, 6]);
  light(0xffffff, 3, [-7, 2, 4], [0.2, 6, 6]);
  light(0xfff1e0, 2.2, [7, 1, 3], [0.2, 5, 5]);
  light(0xffffff, 1.5, [0, 1, 9], [8, 4, 0.2]);
  const env = pm.fromScene(scene, 0.04).texture; pm.dispose();
  return env;
}

class Buddy {
  constructor(el) {
    this.listeners = [];
    this.s = {
      mood: 'neutral', prev: 'neutral', blend: 1, blink: 1, nextBlink: 1.5, blinkT: null,
      look: null, lx: 0, ly: 0, drift: { x: 0, y: 0, t: 0 }, talking: false, mouth: 0,
      antic: null, mode: 'idle', gesture: 0, gestureT: 0, pose: 'neutral', pop: 0
    };
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.prScale = 1;   // lowered automatically when frames get slow (see loop)
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.setClearColor(0, 0);
    r.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    r.domElement.setAttribute('aria-hidden', 'true');

    this.scene = new THREE.Scene();
    this.scene.environment = studioEnvironment(r);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(-3, 5, 6); this.scene.add(key);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a70, 0.6));

    this.build();
    this.mount(el);
    this.clock = new THREE.Clock(); this.visible = true;
    this._loop = this.loop.bind(this);
    this._vis = () => { if (!document.hidden) this.clock.getDelta(); };
    document.addEventListener('visibilitychange', this._vis);
    this.raf = requestAnimationFrame(this._loop);
  }

  build() {
    const white = new THREE.MeshPhysicalMaterial({ color: 0xf7f2ec, roughness: 0.36, clearcoat: 0.9, clearcoatRoughness: 0.18, sheen: 0.3, sheenColor: new THREE.Color(0xffffff) });
    const orange = new THREE.MeshPhysicalMaterial({ color: 0xff8a1e, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    const orangeLite = new THREE.MeshPhysicalMaterial({ color: 0xffa040, roughness: 0.35, clearcoat: 0.6 });
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x2a2d33, roughness: 0.4, metalness: 0.2 });
    this.mats = { white, orange };

    const root = this.root = new THREE.Group(); this.scene.add(root);
    const body = this.body = new THREE.Group(); root.add(body);

    // Torso (lathe profile, flattened front-to-back)
    const prof = [[0, 0], [0.3, -0.02], [0.58, -0.11], [0.74, -0.3], [0.8, -0.6], [0.82, -2.2]].map(([x, y]) => new THREE.Vector2(x, y));
    const torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 72), white);
    torso.scale.z = 0.7; torso.position.y = -0.78;
    body.add(torso);
    // chest stripe + side piping
    const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.26, 6, 16), orange);
    stripe.rotation.z = Math.PI / 2; stripe.position.set(0, -1.3, 0.57); body.add(stripe);
    for (const side of [-1, 1]) {
      const pipe = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.016, 8, 48, Math.PI * 0.42), orange);
      pipe.rotation.set(0, side > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI * 1.1);
      pipe.position.set(side * 0.58, -1.3, 0.05); pipe.scale.set(1, 1, 0.66);
      body.add(pipe);
    }
    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.24, 32), dark);
    neck.position.y = -0.7; body.add(neck);

    // Head group (pivot at neck)
    const head = this.head = new THREE.Group(); head.position.y = -0.62; head.scale.setScalar(1.28); body.add(head);
    const HW = 1.52, HH = 1.2, HD = 1.16, HR = 0.46;
    this.HD = { w: HW, h: HH, d: HD, r: HR };
    const skull = new THREE.Mesh(roundedBox(HW, HH, HD, HR, 28), white);
    skull.position.y = 0.66; head.add(skull);
    // cap
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), orange);
    cap.scale.set(0.36, 0.2, 0.3); cap.position.set(0, 0.66 + HH / 2 - 0.02, 0); head.add(cap);
    // ear muffs
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.2, 48), orange);
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.24, 40), orangeLite);
      const edge = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.05, 16, 48), orange);
      outer.rotation.z = inner.rotation.z = Math.PI / 2; edge.rotation.y = Math.PI / 2; edge.position.x = side * 0.1;
      g.add(outer, inner, edge);
      g.position.set(side * (HW / 2 + 0.04), 0.62, -0.02);
      head.add(g);
    }
    // Visor: a sheet that follows the head's front surface, cut to a rounded rectangle
    this.faceCanvas = document.createElement('canvas'); this.faceCanvas.width = FW; this.faceCanvas.height = FH;
    this.fctx = this.faceCanvas.getContext('2d');
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas); this.faceTex.colorSpace = THREE.SRGBColorSpace; this.faceTex.anisotropy = 4;
    const mask = document.createElement('canvas'); mask.width = 512; mask.height = 372;
    const mx = mask.getContext('2d'); mx.fillStyle = '#000'; mx.fillRect(0, 0, 512, 372); mx.fillStyle = '#fff';
    const rrect = (x, y, w, h, rad) => { mx.beginPath(); mx.moveTo(x + rad, y); mx.arcTo(x + w, y, x + w, y + h, rad); mx.arcTo(x + w, y + h, x, y + h, rad); mx.arcTo(x, y + h, x, y, rad); mx.arcTo(x, y, x + w, y, rad); mx.fill(); };
    rrect(6, 6, 500, 360, 150);
    const VW = 1.26, VH = 0.92;
    const vg = new THREE.PlaneGeometry(VW, VH, 64, 48);
    const vp = vg.attributes.position;
    const inX = HW / 2 - HR, inY = HH / 2 - HR, cz = HD / 2 - HR;
    for (let i = 0; i < vp.count; i++) {
      const x = vp.getX(i), y = vp.getY(i);
      const dx = Math.max(Math.abs(x) - inX, 0), dy = Math.max(Math.abs(y) - inY, 0);
      const q = HR * HR - dx * dx - dy * dy;
      vp.setZ(i, (q > 0 ? cz + Math.sqrt(q) : cz) + 0.012);
    }
    vg.computeVertexNormals();
    this.visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a0a0c, roughness: 0.14, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.7,
      emissive: 0xffffff, emissiveMap: this.faceTex, emissiveIntensity: 1.0,
      alphaMap: new THREE.CanvasTexture(mask), alphaTest: 0.5
    });
    this.visorMat.toneMapped = false;
    const visor = new THREE.Mesh(vg, this.visorMat);
    visor.position.y = 0.66 - 0.02; head.add(visor);

    // Halo (angel)
    this.haloMat = new THREE.MeshStandardMaterial({ color: 0xfff3d1, emissive: 0xfff0c2, emissiveIntensity: 1.1, roughness: 0.35, transparent: true, opacity: 0 });
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.05, 18, 80), this.haloMat);
    this.halo.rotation.x = Math.PI / 2 - 0.15; this.halo.position.set(0, 1.55, 0); this.halo.visible = false;
    head.add(this.halo);

    // Arms
    this.arms = {};
    for (const side of [1, -1]) {
      const sh = new THREE.Group(); sh.position.set(side * 0.64, -1.0, 0.02); sh.scale.setScalar(0.9); body.add(sh);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.3, 8, 24), white); upper.position.y = -0.24; sh.add(upper);
      const elbow = new THREE.Group(); elbow.position.y = -0.48; sh.add(elbow);
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.26, 8, 24), white); fore.position.y = -0.2; elbow.add(fore);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.026, 10, 32), orange); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.34; elbow.add(cuff);
      const wrist = new THREE.Group(); wrist.position.y = -0.42; elbow.add(wrist);
      // hands
      const open = new THREE.Group();
      const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), white); palm.scale.set(0.16, 0.16, 0.085); palm.position.y = -0.12; open.add(palm);
      for (let f = 0; f < 4; f++) {
        const fin = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.08, 4, 10), white);
        fin.position.set((f - 1.5) * 0.06, -0.29, 0); fin.rotation.z = (f - 1.5) * -0.12; open.add(fin);
      }
      const thumbO = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.08, 4, 10), white);
      thumbO.position.set(-side * 0.15, -0.1, 0.02); thumbO.rotation.z = -side * 0.9; open.add(thumbO);
      const fist = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), white); ball.scale.set(0.15, 0.15, 0.13); ball.position.y = -0.12; fist.add(ball);
      const thumbF = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.06, 4, 10), white); thumbF.position.set(-side * 0.1, -0.08, 0.09); thumbF.rotation.z = -side * 0.4; fist.add(thumbF);
      const point = new THREE.Group();
      const ball2 = ball.clone(); point.add(ball2);
      const index = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.16, 4, 10), white); index.position.set(0.0, -0.32, 0.02); point.add(index);
      wrist.add(open, fist, point);
      this.arms[side > 0 ? 'r' : 'l'] = { sh, elbow, wrist, hands: { open, fist, point }, side, cur: { s: [0, 0, 0], e: [0, 0], w: [0, 0] } };
    }

    // Effects
    this.fx = { sprites: [], tex: {} };
    for (const k of ['sparkle', 'z', 'heart', 'note', 'question', 'drop', 'ray', 'line', 'bulb']) this.fx.tex[k] = iconTexture(k);
    this.fxGroup = new THREE.Group(); root.add(this.fxGroup);
    this.fxTimer = 0;

    root.position.y = 0.25;
  }

  mount(el) {
    if (!el) return;
    this.el = el; el.appendChild(this.renderer.domElement);
    if (this.ro) this.ro.disconnect();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    if (this.io) this.io.disconnect();
    this.io = new IntersectionObserver((e) => { this.visible = e[0] ? e[0].isIntersecting : true; }); this.io.observe(el);
    this.resize();
  }
  resize() {
    const w = Math.max(1, this.el.clientWidth), h = Math.max(1, this.el.clientHeight);
    // sharp but affordable: at most 1.5x, at most ~2.4 million pixels, scaled down if the device struggles
    const pr = Math.max(0.5, Math.min((window.devicePixelRatio || 1), 1.5, Math.sqrt(2.4e6 / (w * h))) * this.prScale);
    if (pr !== this._pr) { this.renderer.setPixelRatio(pr); this._pr = pr; }
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.el.classList.toggle('yx-tall', w / h < 0.95);   // tall frames show the body's lower edge: fade it out (css)
    const dist = 7.7 / Math.min(1, Math.max(0.6, w / h));
    this.camera.position.set(0, 0.3, dist);
    this.camera.lookAt(0, 0.12, 0);
    this.camera.updateProjectionMatrix();
  }

  /* ---------- API ---------- */
  mood(name) {
    if (!FACE[name] || !POSES[name] && name !== 'yawn') name = 'neutral';
    const s = this.s;
    if (name === s.mood) return;
    s.prev = s.mood; s.mood = name; s.blend = 0; s.pop = 1;
    if (!s.antic) s.pose = name;
    const col = (MOODS[name] || MOODS.neutral)[0];
    this.listeners.forEach((fn) => fn(name, col));
  }
  getMood() { return this.s.mood; }
  onMood(fn) { this.listeners.push(fn); fn(this.s.mood, (MOODS[this.s.mood] || MOODS.neutral)[0]); }
  look(x, y) { this.s.look = x == null ? null : { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y || 0)) }; }
  talk(on) { this.s.talking = !!on; }
  mode(m) { this.s.mode = m === 'explain' ? 'explain' : 'idle'; this.s.gestureT = 0; }
  stopAntic() { const a = this.s.antic; if (a) { this.s.antic = null; a.done && a.done(); } }
  busy() { return !!this.s.antic; }
  react(name) {
    const def = ANTICS[name];
    if (!def) return Promise.resolve();
    const s = this.s;
    if (s.antic && s.antic.done) s.antic.done();
    const base = s.antic ? s.antic.base : s.mood;
    return new Promise((resolve) => { s.antic = { def, t: 0, base, done: resolve }; });
  }
  destroy() {
    cancelAnimationFrame(this.raf); document.removeEventListener('visibilitychange', this._vis);
    if (this.ro) this.ro.disconnect(); if (this.io) this.io.disconnect();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }

  /* ---------- effects ---------- */
  spawn(kind, x, y, opts) {
    const m = new THREE.SpriteMaterial({ map: this.fx.tex[kind], transparent: true, depthWrite: false });
    const sp = new THREE.Sprite(m);
    const o = Object.assign({ size: 0.28, life: 1.6, vx: 0, vy: 0.35, spin: 0, z: 0.9, twinkle: false }, opts || {});
    sp.position.set(x, y, o.z); sp.scale.setScalar(o.size);
    sp.material.rotation = o.rot || 0;
    this.fxGroup.add(sp);
    this.fx.sprites.push({ sp, o, age: 0 });
  }
  updateFx(dt, t, pose) {
    // spawn by active effect tags
    const tags = pose.fx || [];
    this.fxTimer -= dt;
    const hx = this.head.position.x, hy = this.head.position.y + 0.66;
    if (this.fxTimer <= 0) {
      this.fxTimer = 0.45;
      for (const tag of tags) {
        if (tag === 'sparkles') this.spawn('sparkle', (Math.random() < 0.5 ? -1 : 1) * (1.0 + Math.random() * 0.4), hy + (Math.random() - 0.3) * 0.9, { size: 0.22 + Math.random() * 0.14, life: 1.0, vy: 0, twinkle: true });
        if (tag === 'zzz') { this.spawn('z', 0.75 + Math.random() * 0.2, hy + 0.55, { size: 0.24, life: 2.2, vy: 0.32, vx: 0.15 }); this.fxTimer = 0.8; }
        if (tag === 'hearts') this.spawn('heart', (Math.random() - 0.5) * 1.8, hy + 0.5, { size: 0.24, life: 1.8, vy: 0.45 });
        if (tag === 'notes') this.spawn('note', (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.3), hy + 0.3, { size: 0.26, life: 1.6, vy: 0.5, vx: (Math.random() - 0.5) * 0.3 });
        if (tag === 'lines') { this.spawn('line', 1.15, hy - 0.05, { size: 0.32, life: 0.5, vy: 0 }); this.spawn('line', -1.15, hy - 0.05, { size: 0.32, life: 0.5, vy: 0, rot: Math.PI }); }
        if (tag === 'question' && !this.fx.sprites.some((f) => f.o.tag === 'q')) this.spawn('question', 0.85, hy + 0.75, { size: 0.36, life: 2.4, vy: 0.02, tag: 'q' });
        if (tag === 'bulb' && !this.fx.sprites.some((f) => f.o.tag === 'bulb')) {
          this.spawn('bulb', 0.92, hy + 0.85, { size: 0.5, life: 2.6, vy: 0, tag: 'bulb' });
          for (let i = -1; i <= 1; i++) this.spawn('ray', 0.92 + i * 0.3, hy + 1.2 - Math.abs(i) * 0.1, { size: 0.16, life: 0.6, vy: 0, rot: -i * 0.6 });
        }
        if (tag === 'rays') for (let i = 0; i < 3; i++) this.spawn('ray', -1.0 - i * 0.07, hy + 0.55 + i * 0.12, { size: 0.18, life: 0.45, vy: 0, rot: 0.9 - i * 0.35 });
        if (tag === 'exclaim') for (const side of [-1, 1]) for (let i = 0; i < 2; i++) this.spawn('ray', side * (0.98 + i * 0.12), hy + 0.65 + i * 0.12, { size: 0.16, life: 0.45, vy: 0, rot: -side * (0.6 - i * 0.4) });
        if (tag === 'glow') this.spawn('sparkle', (Math.random() - 0.5) * 0.8, hy - 1.0, { size: 0.14, life: 0.9, vy: 0.25, twinkle: true });
        if (tag === 'orbit') for (let i = 0; i < 1; i++) this.spawn('sparkle', 0, hy + 0.7, { size: 0.18, life: 1.2, vy: 0, orbit: Math.random() * 6.28 });
      }
    }
    for (let i = this.fx.sprites.length - 1; i >= 0; i--) {
      const f = this.fx.sprites[i]; f.age += dt;
      const p = f.age / f.o.life;
      if (p >= 1) { this.fxGroup.remove(f.sp); f.sp.material.dispose(); this.fx.sprites.splice(i, 1); continue; }
      if (f.o.orbit != null) {
        const a = f.o.orbit + f.age * 4;
        f.sp.position.set(hx + Math.cos(a) * 0.9, hy + 0.7 + Math.sin(a * 2) * 0.05, Math.sin(a) * 0.9);
      } else {
        f.sp.position.x += f.o.vx * dt; f.sp.position.y += f.o.vy * dt;
      }
      const fade = p < 0.15 ? p / 0.15 : p > 0.75 ? (1 - p) / 0.25 : 1;
      f.sp.material.opacity = fade;
      if (f.o.twinkle) f.sp.scale.setScalar(f.o.size * (0.6 + 0.4 * Math.sin(p * Math.PI)));
    }
  }

  /* ---------- animation ---------- */
  applyArm(arm, def, dt, t) {
    let d = typeof def === 'function' ? def(t) : def;
    if (!d) d = REST;
    const m = arm.side;              // mirror for the left arm
    const c = arm.cur, k = 10;
    c.s[0] = damp(c.s[0], d.s[0], k, dt); c.s[1] = damp(c.s[1], d.s[1] * m, k, dt); c.s[2] = damp(c.s[2], d.s[2] * m, k, dt);
    c.e[0] = damp(c.e[0], d.e[0], k, dt); c.e[1] = damp(c.e[1], d.e[1] * m, k, dt);
    c.w[0] = damp(c.w[0], d.w[0], k, dt); c.w[1] = damp(c.w[1], d.w[1] * m, k, dt);
    arm.sh.rotation.set(c.s[0], c.s[1], c.s[2]);
    arm.elbow.rotation.set(c.e[0], 0, c.e[1]);
    arm.wrist.rotation.set(c.w[0], 0, c.w[1]);
    for (const h of ['open', 'fist', 'point']) arm.hands[h].visible = h === d.h;
  }

  // Lower the 3D resolution when frames take too long; raise it again when there is room
  watchSpeed(now) {
    if (!now) return;
    if (this._last) {
      const f = now - this._last;
      this._ema = this._ema ? this._ema * 0.92 + f * 0.08 : f;
      this._checkT = (this._checkT || 0) + f;
      if (this._checkT > 2000) {
        this._checkT = 0;
        if (this._ema > 24 && this.prScale > 0.55) { this.prScale = Math.max(0.55, this.prScale * 0.85); this.resize(); }
        else if (this._ema < 15 && this.prScale < 1) { this._good = (this._good || 0) + 1; if (this._good >= 3) { this._good = 0; this.prScale = Math.min(1, this.prScale * 1.12); this.resize(); } }
        else this._good = 0;
      }
    }
    this._last = now;
  }
  loop(now) {
    this.raf = requestAnimationFrame(this._loop);
    if (document.hidden || !this.visible) { this._last = 0; return; }
    this.watchSpeed(now);
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime, s = this.s;

    // antic sequencer
    let A = null, ap = 0;
    if (s.antic) {
      s.antic.t += dt; A = s.antic.def; ap = s.antic.t / A.len;
      if (ap >= 1) { const a = s.antic; s.antic = null; A = null; this.mood(a.base); s.pose = a.base; a.done && a.done(); }
      else {
        const step = A.seq.find((x) => ap < x[0]) || A.seq[A.seq.length - 1];
        if (step[1] !== s.mood) this.mood(step[1]);
        s.pose = step[2] || step[1];
      }
    }
    // explain mode gestures
    if (!A && s.mode === 'explain') {
      s.gestureT -= dt;
      if (s.gestureT <= 0) { s.gesture = (s.gesture + 1) % GESTURES.length; s.gestureT = 1.6 + Math.random() * 0.8; }
      s.pose = GESTURES[s.gesture];
    } else if (!A) s.pose = s.mood;

    s.blend = Math.min(1, s.blend + dt / 0.25);
    s.pop = Math.max(0, s.pop - dt * 3);

    // blink
    s.nextBlink -= dt;
    if (s.nextBlink <= 0) { s.blinkT = 0; s.nextBlink = 2.4 + Math.random() * 3.4; if (Math.random() < 0.18) s.nextBlink = 0.3; }
    if (s.blinkT != null) { s.blinkT += dt; const k = s.blinkT / 0.16; s.blink = k < 0.5 ? 1 - k * 1.84 : 0.08 + (k - 0.5) * 1.84; if (k >= 1) { s.blink = 1; s.blinkT = null; } }

    // look target
    let tx, ty;
    if (A && A.look) [tx, ty] = A.look(ap);
    else if (s.look) { tx = s.look.x; ty = s.look.y; }
    else {
      s.drift.t -= dt;
      if (s.drift.t <= 0) { s.drift.t = 1.8 + Math.random() * 2.6; const still = Math.random() < 0.45; s.drift.x = still ? 0 : (Math.random() * 2 - 1) * 0.5; s.drift.y = still ? 0 : (Math.random() * 2 - 1) * 0.25; }
      tx = s.drift.x; ty = s.drift.y;
    }
    s.lx = damp(s.lx, tx * 46, 9, dt); s.ly = damp(s.ly, -ty * 30, 9, dt);

    // pose
    const pose = POSES[s.pose] || POSES.neutral;
    this.applyArm(this.arms.r, ARMS[pose.r], dt, t);
    this.applyArm(this.arms.l, ARMS[pose.l], dt, t);

    let yaw = tx * 0.38, pitch = -ty * 0.2 + pose.head[0], roll = pose.head[1] + Math.sin(t * 0.8) * 0.025;
    if (A && A.nod) pitch += Math.sin(ap * Math.PI * 4) * 0.2;
    if (A && A.shake) yaw += Math.sin(ap * Math.PI * 4) * 0.35;
    if (s.pose === 'laugh') { roll += Math.sin(t * 14) * 0.05; }
    if (s.pose === 'dance') { roll += Math.sin(t * 6) * 0.14; }
    if (s.pose === 'singing') { roll += Math.sin(t * 2.4) * 0.1; }
    if (s.pose === 'scared' || s.mood === 'nervous') { yaw += Math.sin(t * 30) * 0.012; }
    if (s.talking) pitch += Math.sin(t * 5) * 0.03;
    const h = this.head.rotation;
    h.x = damp(h.x, pitch, 7, dt); h.y = damp(h.y, yaw, 7, dt); h.z = damp(h.z, roll, 6, dt);

    // body: breathing, bob, lean, spin
    const breath = Math.sin(t * 1.6) * 0.02 * (s.mood === 'sleepy' ? 2 : 1);
    let bob = pose.body[0] + breath, lean = pose.body[1];
    if (s.pose === 'laugh') bob += Math.abs(Math.sin(t * 12)) * 0.04;
    if (s.pose === 'dance' || s.mood === 'star') bob += Math.abs(Math.sin(t * 6)) * 0.08;
    if (s.mood === 'surprised') bob += s.pop * 0.12;
    this.body.position.y = damp(this.body.position.y, bob, 8, dt);
    this.body.rotation.z = damp(this.body.rotation.z, lean + (s.pose === 'dance' ? Math.sin(t * 6) * 0.06 : 0), 6, dt);
    const spinTarget = (A && A.spin) ? ease(Math.min(1, ap / 0.6)) * Math.PI * 2 : 0;
    this.body.rotation.y = (A && A.spin) ? spinTarget : damp(this.body.rotation.y, tx * 0.12, 5, dt);

    // halo
    this.haloMat.opacity = damp(this.haloMat.opacity, s.mood === 'angel' ? 1 : 0, 8, dt);
    this.halo.visible = this.haloMat.opacity > 0.02;
    this.halo.position.y = 1.55 + Math.sin(t * 2) * 0.04;

    // mouth
    const want = s.talking ? 0.2 + 0.8 * Math.abs(Math.sin(t * 13) * Math.sin(t * 7.1)) : 0;
    s.mouth = damp(s.mouth, want, 18, dt);

    // face
    // Redraw the face only when it changes (at most 30 times a second): it is the costliest part of a frame
    const k = ease(s.blend);
    this._faceT = (this._faceT == null ? 1 : this._faceT) + dt;
    const sig = s.mood + s.prev + (k < 1 ? k.toFixed(2) : 1) + s.blink.toFixed(2) + Math.round(s.lx) + ',' + Math.round(s.ly) + (s.talking ? 'T' : '') + s.mouth.toFixed(2);
    const anim = faceAnimated(s.mood) || (k < 1 && faceAnimated(s.prev)) || (s.talking && s.mood !== 'sleepy');
    if ((sig !== this._faceSig || anim) && this._faceT >= 1 / 30) {
      const c = this.fctx; c.clearRect(0, 0, FW, FH);
      const share = { t, lx: s.lx, ly: s.ly, blink: s.blink, talking: s.talking, mouth: s.mouth };
      if (k < 1) drawFace(c, s.prev, share, 1 - k);
      drawFace(c, s.mood, share, k);
      this.faceTex.needsUpdate = true;
      this._faceSig = sig; this._faceT = 0;
    }
    this.visorMat.emissiveIntensity = s.mood === 'sleepy' ? 0.8 + Math.sin(t * 1.4) * 0.1 : 1.0;

    this.updateFx(dt, t, pose);
    this.renderer.render(this.scene, this.camera);
  }
}

/* Without WebGL: a still picture of the buddy */
function fallback(el) {
  const img = document.createElement('img');
  img.src = 'assets/buddy.png'; img.alt = ''; img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block';
  el.appendChild(img);
  let cur = 'neutral'; const ls = [];
  return Promise.resolve({
    mood: (m) => { cur = m; ls.forEach((fn) => fn(m, (MOODS[m] || MOODS.neutral)[0])); }, getMood: () => cur,
    onMood: (fn) => { ls.push(fn); fn(cur, MOODS[cur][0]); }, look() {}, talk() {}, mode() {}, stopAntic() {},
    react: () => Promise.resolve(), busy: () => false, mount: (e) => e.appendChild(img), destroy: () => img.remove(), el, fallback: true
  });
}

export function createBuddy(el) {
  if (!webglOK()) return fallback(el);
  try { return Promise.resolve(new Buddy(el)); } catch (e) { console.warn('[YantraX] 3D buddy failed', e); return fallback(el); }
}
