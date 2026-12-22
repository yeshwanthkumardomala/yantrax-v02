# YantraX v02

YantraX is a robot guide for project showcases. The site lets visitors explore each project, scan its QR code and hear YantraX explain it. Organizers run the event from the Control Centre.

| | Address |
|---|---|
| Live site | https://yantrax.v05.in (GitHub Pages, `main` branch) |
| Test site | https://testy.v05.in (Vercel, `test` branch) |

## Pages

| Page | File | For |
|---|---|---|
| Home | `index.html` | Visitors: the event and today's projects |
| Projects | `showcase.html` | Visitors: project list and each project's briefing (`showcase.html#<project>`) |
| Control Centre | `admin.html` | Organizers: start kiosk, print cards, settings, project check, status |
| Kiosk | `kiosk.html` | The YantraX monitor: full-screen spoken tour with the animated face |
| Stand cards | `cards.html` | Printable A5 cards with QR codes |
| What's new | `whats-new.html` | Release notes from `changelog.json` |
| Not found | `404.html` | Shown for broken links |

## Structure

```
event.json                 event name and tagline
changelog.json             release notes (shown on What's new)
projects/index.json        project order
projects/<name>/project.json   one project's text
projects/<name>/photo.jpg      its photo
css/yantrax.css            shared design system
js/core.js                 version, settings, data loading, menu, global keys
js/orient.js               orientation controls (auto / portrait / landscape / rotate)
js/head.js                 3D YantraX head (three.js, bundled in js/vendor) — expressions and antics
js/brain.js                personality: follow faces/mouse, greet, naughty mode, sleep
js/presence.js             camera face tracking (MediaPipe, runs in the browser, nothing recorded)
js/face.js                 2D face (fallback when 3D isn't available, and the 404 page)
js/qr.js + js/vendor/qrcode.js   QR codes (generated in the browser)
assets/                    icons and link-preview image
```

No build step: every file is served as it is.

## Add a project

1. Create a folder in `projects/`, e.g. `projects/smart-bin/`.
2. Add `photo.jpg` (landscape, about 1200 px wide) and `project.json`:

```json
{
  "name": "SMART BIN",
  "tagline": "Waste sorting with sensors",
  "accent": "#a855f7",
  "image": "photo.jpg",
  "about": "One or two sentences on what it does.",
  "how": ["Step one.", "Step two.", "Step three.", "Step four."],
  "parts": ["Arduino Uno", "Ultrasonic sensor", "Servo motor"],
  "note": "Optional safety or limitation note.",
  "narration": "What YantraX says out loud, in 60–100 words."
}
```

3. Add the folder name to `projects/index.json`, in the order it should appear.
4. Open Control Centre → Project check and make sure it shows **Ready**.

The project then appears on the home page, the projects list, the kiosk tour and the stand cards automatically.

## Release process

1. Work on the `test` branch and push it. Vercel deploys it to testy.v05.in within a minute.
2. Check it on testy (laptop, phone and the rotated monitor).
3. When it's approved, merge `test` into `main`. GitHub Pages publishes it to yantrax.v05.in.
4. Bump `VERSION` in `js/core.js`, the `?v=` numbers in the HTML files, and add an entry to `changelog.json`.

## Keyboard

`H` home · `P` projects · `K` kiosk · `C` Control Centre · `1`–`9` open a project · `S` explain · `←` `→` previous/next ·
`Space` pause the kiosk · `F` full screen · `[` `]` rotate · `0` reset rotation · `V` orientation bar
