/* YantraX project quiz — questions made from the project files.
   Hand-written questions can be added to a project.json:
     "quiz": [{ "q": "What does SAHAYAK remind people to do?", "options": ["Take medicine", "Water plants", "Lock the door"], "answer": 0 }]

   YXQuiz.build(projects, count) -> [{ q, options, answer, project, explain }] */
(function () {
  var GENERIC_PARTS = ['Raspberry Pi 4', 'GPS module', 'Solar panel', 'Soil moisture sensor', 'Relay module', '16x2 LCD display',
    'Bluetooth HC-05', 'Stepper motor', 'Load cell', 'Fingerprint sensor', 'Ultrasonic sensor HC-SR04', 'RFID reader'];
  var GENERIC_STEPS = ['A drone flies over the field and takes photos.', 'It prints a paper receipt for every visitor.',
    'Solar panels charge the battery during the day.', 'It waters the plants when the soil is dry.', 'It counts coins and sorts them by value.'];

  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function has(list, x) { var n = norm(x); return list.some(function (y) { var m = norm(y); return m === n || m.indexOf(n) >= 0 || n.indexOf(m) >= 0; }); }
  function question(q, correct, wrong, project, explain) {
    var opts = shuffle([correct].concat(shuffle(wrong).slice(0, 3)));
    return { q: q, options: opts, answer: opts.indexOf(correct), project: project.slug, explain: explain };
  }

  function build(P, count) {
    count = count || 5;
    var pool = [];
    P.forEach(function (p) {
      var others = P.filter(function (o) { return o !== p; });
      var otherParts = [].concat.apply([], others.map(function (o) { return o.parts || []; })).filter(function (x) { return !has(p.parts || [], x); });
      var fakeParts = otherParts.concat(GENERIC_PARTS.filter(function (x) { return !has(p.parts || [], x) && !has(otherParts, x); }));
      var otherSteps = [].concat.apply([], others.map(function (o) { return o.how || []; })).concat(GENERIC_STEPS);

      // hand-written questions first
      (p.quiz || []).forEach(function (h) {
        if (!h || !h.q || !h.options || h.options.length < 2) return;
        var correct = h.options[h.answer || 0];
        pool.push(question(h.q, correct, h.options.filter(function (o) { return o !== correct; }), p, h.explain || ''));
      });
      if (P.length >= 2 && p.tagline) {
        pool.push(question('Which project is this: “' + p.tagline + '”?', p.name, others.map(function (o) { return o.name; }), p, p.name + ' — ' + p.tagline + '.'));
      }
      if ((p.parts || []).length) {
        var part = pick(p.parts);
        pool.push(question('Which of these parts is used in ' + p.name + '?', part, fakeParts, p, p.name + ' uses: ' + p.parts.slice(0, 4).join(', ') + '.'));
      }
      if ((p.parts || []).length >= 3 && fakeParts.length) {
        var notUsed = pick(fakeParts);
        pool.push(question('Which part is NOT used in ' + p.name + '?', notUsed, shuffle(p.parts).slice(0, 3), p, notUsed + ' is not part of ' + p.name + '.'));
      }
      if ((p.how || []).length) {
        var step = pick(p.how);
        pool.push(question('Which of these is a step in how ' + p.name + ' works?', step, otherSteps.filter(function (s) { return !has(p.how, s); }), p, step));
      }
    });
    // spread questions across projects, then shuffle
    var byProject = {};
    pool.forEach(function (q) { (byProject[q.project] = byProject[q.project] || []).push(q); });
    Object.keys(byProject).forEach(function (k) { byProject[k] = shuffle(byProject[k]); });
    var out = [], keys = shuffle(Object.keys(byProject));
    while (out.length < count && keys.some(function (k) { return byProject[k].length; })) {
      keys.forEach(function (k) { if (out.length < count && byProject[k].length) out.push(byProject[k].shift()); });
    }
    return shuffle(out);
  }

  window.YXQuiz = { build: build };
})();
