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
| Phone remote | `remote.html` | Organizers: control YantraX from a paired phone |
| Photo booth | `booth.html` | Visitors: photo with YantraX, delivered to their phone (`get.html`) |
| Second screen | `screen2.html` | A second monitor that follows the kiosk |
| Daily report | `report.html` | Organizers: visitor summary to print / save as PDF |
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
js/buddy.js                3D YantraX buddy (three.js, bundled in js/vendor) — emotions, poses, effects, antics, explain mode
js/brain.js                personality: follow faces/mouse, greet, naughty mode, sleep
js/presence.js             camera face tracking (MediaPipe, runs in the browser, nothing recorded)
js/qr.js + js/vendor/qrcode.js   QR codes (generated in the browser)
js/gyro.js                 phone tilt / shake / lay-flat controls
js/hardware.js             Arduino body sensors over USB (Web Serial): auto-connect, self-test, simulator
js/stk500.js               browser firmware flasher for the Uno bootloader
js/remote.js               phone remote: pairing + laptop side of the link (WebRTC via PeerJS)
js/robotvoice.js           robot voice effects for live voice and typed speech
js/motors.js               driving commands, watchdog, obstacle stop (simulator until the Mega firmware)
js/vendor/peerjs.min.js    PeerJS 1.5.4 (MIT)
js/stats.js                visitor stats (this laptop only)
js/zip.js                  zip download for edited projects
js/schedule.js             time-of-day personality and announcements
js/ticker.js               kiosk ticker
js/listen.js               opt-in claps / "Hi YantraX" reactions (laptop microphone)
js/lock.js                 PIN lock for Control Centre and leaving the kiosk
js/facekeys.js             keyboard control of the face
sw.js                      offline copy (file list written by tools/build-sw.py)
remote.html                the phone remote
firmware/manifest.json     firmware version the site offers
firmware/yantrax-sensors/  Uno sketch (.ino) and compiled .hex
firmware/build.sh          rebuilds the .hex without the Arduino IDE
assets/                    icons and link-preview image
```

No build step: every file is served as it is.

## Phone remote

1. On the YantraX laptop open **Kiosk** (or Home) and tap the screen once (browsers block sound until then).
2. Open **Control Centre → Phone remote** and scan the QR code with your phone (or open `/remote.html` and type the code).
3. Control the show, speak through YantraX, drive and watch the camera. **New code** disconnects the phone.

Needs internet on both devices (the link uses the free PeerJS service; voice and video go directly between the devices when possible).

## Body sensors (Arduino Uno)

Wiring: MPU-6050 SDA→A4, SCL→A5, 5V, GND · ultrasonic left TRIG D4 / ECHO D5 · centre D6 / D7 · right D8 / D9.

1. Open the Control Centre in **Chrome or Edge** on the YantraX laptop → Body sensors → **Connect board** (once per board).
2. **Update firmware** puts the YantraX code on the Uno (or upload `firmware/yantrax-sensors/yantrax-sensors.ino` with the Arduino IDE).
3. **Run self-test** checks every sensor. After that the home page and kiosk connect by themselves whenever the board is plugged in.

Changing the firmware: edit the `.ino`, bump `FW_VERSION` and `firmware/manifest.json`, then run `CORE=/path/to/ArduinoCore-avr firmware/build.sh` (or Arduino IDE → Export Compiled Binary and copy the `.hex`).

## Add a project

Easiest: **Control Centre → Projects → Add project**. It shows on the laptop straight away; **Download changes (.zip)** gives the files to publish for visitors' phones. Or by hand:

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

## Offline

After the site has been opened once on the laptop it keeps working without internet (except the phone remote). After adding files run `python3 tools/build-sw.py` so they're kept offline too.

## Release process

1. Work on the `test` branch and push it. Vercel deploys it to testy.v05.in within a minute.
2. Check it on testy (laptop, phone and the rotated monitor).
3. When it's approved, merge `test` into `main`. GitHub Pages publishes it to yantrax.v05.in.
4. Bump `VERSION` in `js/core.js`, the `?v=` numbers in the HTML files, and add an entry to `changelog.json`.

## Keyboard

`H` home · `P` projects · `K` kiosk · `C` Control Centre · `1`–`9` open a project · `S` explain · `←` `→` previous/next ·
`Space` pause the kiosk · `F` full screen · `[` `]` rotate · `0` reset rotation · `V` orientation bar
