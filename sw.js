/* YantraX offline copy (service worker).
   - Our own files: network first (so updates show straight away), the saved copy when offline.
   - Fonts, the face-tracking library and model: saved after first use, so the camera works offline too.
   - The phone-remote link service is never cached (it needs the internet anyway).
   The file list below is written by tools/build-sw.py — run it after adding files. */
const VERSION = '0.15.0';
const CACHE = 'yantrax-' + VERSION;
const EXT = 'yantrax-ext-1';
const PRECACHE = ["404.html", "admin.html", "booth.html", "cards.html", "get.html", "index.html", "kiosk.html", "remote.html", "report.html", "screen2.html", "showcase.html", "whats-new.html", "css/yantrax.css", "js/brain.js", "js/buddy.js", "js/circuit.js", "js/circux.js", "js/core.js", "js/facekeys.js", "js/gyro.js", "js/hardware.js", "js/listen.js", "js/lock.js", "js/motors.js", "js/orient.js", "js/presence.js", "js/qr.js", "js/remote.js", "js/robotvoice.js", "js/schedule.js", "js/slides.js", "js/stats.js", "js/stk500.js", "js/theme.js", "js/ticker.js", "js/zip.js", "js/vendor/peerjs.min.js", "js/vendor/qrcode.js", "js/vendor/three.module.min.js", "assets/apple-touch-icon.png", "assets/buddy-404.png", "assets/buddy.png", "assets/favicon-64.png", "assets/icon-192.png", "assets/icon-512.png", "assets/og.png", "projects/index.json", "projects/qurex/project.json", "projects/sahayak/project.json", "projects/smart-irrigation/project.json", "projects/smart-irrigation/circuit.json", "projects/qurex/photo.jpg", "projects/sahayak/photo.jpg", "projects/smart-irrigation/photo.jpg", "event.json", "changelog.json", "manifest.webmanifest", "firmware/manifest.json", "firmware/yantrax-sensors/yantrax-sensors.uno.hex", "firmware/yantrax-sensors/yantrax-sensors.ino", "./"];
const EXT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net', 'storage.googleapis.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRECACHE.map((u) =>
    fetch(new Request(u, { cache: 'reload' })).then((r) => { if (r.ok) return c.put(u, r); }).catch(() => {})
  ))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('yantrax-') && k !== CACHE && k !== EXT).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function bare(url) { const u = new URL(url); u.search = ''; u.hash = ''; return u.href; }
function timeout(ms) { return new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms)); }

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      try {
        const res = await Promise.race([fetch(req), timeout(6000)]);
        if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(bare(req.url), copy)); }
        return res;
      } catch (err) {
        const hit = await caches.match(bare(req.url));
        if (hit) return hit;
        if (req.mode === 'navigate') return (await caches.match(new URL('index.html', self.registration.scope).href)) || Response.error();
        return Response.error();
      }
    })());
    return;
  }

  if (EXT_HOSTS.includes(url.hostname) && !/peerjs/.test(url.hostname)) {
    e.respondWith((async () => {
      const hit = await caches.match(req, { cacheName: EXT });
      if (hit) return hit;
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(EXT).then((c) => c.put(req, copy)); }
      return res;
    })());
  }
});

self.addEventListener('message', (e) => {
  if (e.data === 'status') {
    caches.open(CACHE).then((c) => c.keys()).then((k) => e.source && e.source.postMessage({ type: 'status', version: VERSION, files: k.length, expected: PRECACHE.length }));
  }
});
