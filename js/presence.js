/* YantraX presence — who is standing in front of the screen.
   Uses the webcam and Google's MediaPipe face detector, which runs inside the
   browser: video never leaves the device and nothing is recorded.

   YXPresence.start({ deviceId })  → Promise; asks for the camera
   YXPresence.stop()
   YXPresence.on(fn)               fn(faces, status) on every update
       faces: [{ x, y, size, score }]  x/y in -1..1 from the screen's point of view
              (x = 1 means the person is on the right side as seen by the robot's audience)
   YXPresence.status               'off' | 'starting' | 'on' | 'denied' | 'unavailable' | 'error'
   YXPresence.video                the <video> element (for previews)
   YXPresence.simulate(faces)      fake faces for testing (null to stop)
   YXPresence.cameras()            → Promise<[{deviceId, label}]> */
(function () {
  var MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
  var FPS = 10;
  // Face detection runs between frames and never right after a key press or tap, so the page stays responsive
  var lastInputAt = 0;
  ['keydown', 'pointerdown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, function () { lastInputAt = performance.now(); }, { passive: true, capture: true }); });

  var listeners = [], faces = [], detector = null, stream = null, video = null, timer = null, sim = null, lastTs = -1;
  var api = { status: 'off', video: null };

  function emit() { listeners.forEach(function (fn) { try { fn(faces, api.status); } catch (e) {} }); }
  function setStatus(s) { api.status = s; emit(); }

  function loadDetector() {
    if (detector) return Promise.resolve(detector);
    return import(MP + '/vision_bundle.mjs').then(function (vision) {
      return vision.FilesetResolver.forVisionTasks(MP + '/wasm').then(function (files) {
        var opts = function (delegate) {
          return { baseOptions: { modelAssetPath: MODEL, delegate: delegate }, runningMode: 'VIDEO', minDetectionConfidence: 0.55 };
        };
        return vision.FaceDetector.createFromOptions(files, opts('GPU')).catch(function () {
          return vision.FaceDetector.createFromOptions(files, opts('CPU'));
        });
      });
    }).then(function (d) { detector = d; return d; });
  }

  function tick() {
    if (!video || video.readyState < 2 || !detector) return;
    if (performance.now() - lastInputAt < 160) return;
    var ts = performance.now();
    if (ts <= lastTs) ts = lastTs + 1;
    lastTs = ts;
    var res;
    try { res = detector.detectForVideo(video, ts); } catch (e) { return; }
    var vw = video.videoWidth || 640, vh = video.videoHeight || 480;
    faces = (res.detections || []).map(function (d) {
      var b = d.boundingBox;
      var cx = (b.originX + b.width / 2) / vw, cy = (b.originY + b.height / 2) / vh;
      return {
        x: (1 - cx) * 2 - 1,                 // mirror: camera faces the visitor
        y: -(cy * 2 - 1),
        size: Math.min(1, b.width / vw * 2.2),   // ~1 when very close
        score: d.categories && d.categories[0] ? d.categories[0].score : 1
      };
    }).sort(function (a, b) { return b.size - a.size; });
    emit();
  }

  api.start = function (opts) {
    opts = opts || {};
    if (sim) { sim = null; }
    if (api.status === 'on' || api.status === 'starting') return Promise.resolve(api.status);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setStatus('unavailable'); return Promise.resolve('unavailable'); }
    if (!window.isSecureContext) { setStatus('unavailable'); return Promise.resolve('unavailable'); }
    setStatus('starting');
    var constraints = { audio: false, video: { width: { ideal: 480 }, height: { ideal: 360 }, facingMode: 'user' } };
    if (opts.deviceId) constraints.video.deviceId = { exact: opts.deviceId };
    return navigator.mediaDevices.getUserMedia(constraints).then(function (s) {
      stream = s;
      video = api.video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.autoplay = true;
      video.srcObject = s;
      return video.play().catch(function () {}).then(loadDetector);
    }).then(function () {
      clearInterval(timer);
      timer = setInterval(function () { if (window.requestIdleCallback) requestIdleCallback(tick, { timeout: 120 }); else tick(); }, 1000 / FPS);
      setStatus('on');
      return 'on';
    }).catch(function (e) {
      api.stop(true);
      var denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      setStatus(denied ? 'denied' : (e && e.name === 'NotFoundError') ? 'unavailable' : 'error');
      if (window.console) console.warn('[YantraX camera]', e);
      return api.status;
    });
  };

  api.stop = function (quiet) {
    clearInterval(timer); timer = null;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null; video = api.video = null; faces = [];
    if (!quiet) setStatus('off');
  };

  api.simulate = function (list) {
    sim = list;
    faces = list || [];
    if (list && api.status !== 'on') api.status = 'simulated';
    if (!list && api.status === 'simulated') api.status = 'off';
    emit();
  };

  api.cameras = function () {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return Promise.resolve([]);
    return navigator.mediaDevices.enumerateDevices().then(function (ds) {
      return ds.filter(function (d) { return d.kind === 'videoinput'; })
               .map(function (d, i) { return { deviceId: d.deviceId, label: d.label || ('Camera ' + (i + 1)) }; });
    });
  };

  api.on = function (fn) { listeners.push(fn); fn(faces, api.status); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; };
  api.faces = function () { return faces; };

  window.addEventListener('pagehide', function () { api.stop(true); });
  window.YXPresence = api;
})();
