/* YantraX — make a project from a PDF (Control Centre → Projects → Add from PDF).
   Everything happens in this browser: PDF.js turns each page into a picture and reads its text,
   then guess() fills the project fields from the headings (Problem, How it works, Components…).
   Nothing is uploaded anywhere.

   YXPdf.read(file, onProgress)  → { title, pages: [{ img: Blob, lines: [{ text, size }] }], photo, accent }
   YXPdf.guess(result)           → { name, tagline, about, how[], parts[], narration, slides: [text…], found: {…} } */
(function () {
  var MAX_PAGES = 40, SLIDE_PX = 1600, PHOTO_PX = 1200;
  var libP = null;
  function lib() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (libP) return libP;
    libP = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'js/vendor/pdf.min.js?v=3.11.174';
      s.onload = function () { if (!window.pdfjsLib) return rej(new Error('PDF reader failed to load')); window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js?v=3.11.174'; res(window.pdfjsLib); };
      s.onerror = function () { libP = null; rej(new Error('PDF reader failed to load — check the connection')); };
      document.head.appendChild(s);
    });
    return libP;
  }

  function clean(s) {
    return String(s || '').replace(/[\u0000-\u001f\u00ad\ufffd\uf0b7\uf0a7\uf076\uf0d8\uf0fc]/g, ' ')
      .replace(/\ufb01/g, 'fi').replace(/\ufb02/g, 'fl').replace(/\s+/g, ' ').trim();
  }
  function toBlob(c, q) { return new Promise(function (res) { c.toBlob(function (b) { res(b); }, 'image/jpeg', q); }); }

  // Group PDF text pieces into lines (top to bottom), each with its font size
  function linesOf(tc) {
    var rows = [];
    tc.items.forEach(function (it) {
      if (!it.str || !it.str.trim()) return;
      var t = it.transform, y = t[5], x = t[4], size = Math.hypot(t[2], t[3]) || it.height || 10;
      var row = null;
      for (var i = rows.length - 1; i >= 0 && i >= rows.length - 6; i--) if (Math.abs(rows[i].y - y) < size * 0.5) { row = rows[i]; break; }
      if (!row) { row = { y: y, size: 0, parts: [] }; rows.push(row); }
      row.parts.push({ x: x, s: it.str, w: it.width || 0 }); row.size = Math.max(row.size, size);
    });
    rows.sort(function (a, b) { return b.y - a.y; });
    return rows.map(function (r) {
      r.parts.sort(function (a, b) { return a.x - b.x; });
      var txt = '', end = null;
      r.parts.forEach(function (p) { if (end !== null && p.x - end > r.size * 0.25 && !/\s$/.test(txt)) txt += ' '; txt += p.s; end = p.x + p.w; });
      return { text: clean(txt), size: Math.round(r.size * 10) / 10 };
    }).filter(function (l) { return l.text; });
  }

  // Strongest colour on the first page → project colour
  function accentOf(c) {
    try {
      var w = 64, h = Math.max(1, Math.round(64 * c.height / c.width)), s = document.createElement('canvas'); s.width = w; s.height = h;
      var g = s.getContext('2d'); g.drawImage(c, 0, 0, w, h);
      var d = g.getImageData(0, 0, w, h).data, bins = {};
      for (var i = 0; i < d.length; i += 4) {
        var r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
        if (mx < 70 || mx - mn < 60) continue;                     // skip greys, black, white
        var k = (r >> 5) + ',' + (gg >> 5) + ',' + (b >> 5);
        var e = bins[k] || (bins[k] = { n: 0, r: 0, g: 0, b: 0 }); e.n++; e.r += r; e.g += gg; e.b += b;
      }
      var best = null; Object.keys(bins).forEach(function (k) { if (!best || bins[k].n > best.n) best = bins[k]; });
      if (!best || best.n < 12) return null;
      var hx = function (v) { return ('0' + Math.round(v / best.n).toString(16)).slice(-2); };
      return '#' + hx(best.r) + hx(best.g) + hx(best.b);
    } catch (e) { return null; }
  }

  function read(file, onProgress) {
    var prog = onProgress || function () {};
    return lib().then(function (pdfjs) {
      return file.arrayBuffer().then(function (buf) { return pdfjs.getDocument({ data: buf, isEvalSupported: false }).promise; });
    }).then(function (doc) {
      var out = { title: '', pages: [], photo: null, accent: null, total: doc.numPages, truncated: doc.numPages > MAX_PAGES };
      var n = Math.min(doc.numPages, MAX_PAGES);
      return doc.getMetadata().catch(function () { return null; }).then(function (m) {
        out.title = clean(m && m.info && m.info.Title);
        var chain = Promise.resolve();
        for (var i = 1; i <= n; i++) (function (i) {
          chain = chain.then(function () {
            prog(i, n);
            return doc.getPage(i).then(function (page) {
              var v1 = page.getViewport({ scale: 1 }), k = Math.min(3, SLIDE_PX / Math.max(v1.width, v1.height));
              var vp = page.getViewport({ scale: k }), c = document.createElement('canvas');
              c.width = Math.round(vp.width); c.height = Math.round(vp.height);
              var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
              return page.render({ canvasContext: g, viewport: vp }).promise.then(function () {
                if (i === 1) {
                  var pk = Math.min(1, PHOTO_PX / Math.max(c.width, c.height)), pc = document.createElement('canvas');
                  pc.width = Math.round(c.width * pk); pc.height = Math.round(c.height * pk);
                  pc.getContext('2d').drawImage(c, 0, 0, pc.width, pc.height);
                  out.photo = pc.toDataURL('image/jpeg', 0.8); out.accent = accentOf(c);
                }
                return Promise.all([toBlob(c, 0.85), page.getTextContent()]);
              }).then(function (r) {
                out.pages.push({ img: r[0], w: c.width, h: c.height, lines: linesOf(r[1]) });
                c.width = c.height = 0; page.cleanup();
              });
            });
          });
        })(i);
        return chain.then(function () { doc.destroy(); return out; });
      });
    });
  }

  /* ---------- Guessing the project fields from headings ---------- */
  var NUM = /^\s*(?:\(?\d+(?:\.\d+)*[.):]?|[ivx]{1,4}[.)]|[a-h][.)])\s+/i;
  var BUL = /^\s*[•●▪■◦○➢➤►▶✓✔\-–—*]\s*/;
  var SEC = {
    about: /^(abstract|introduction|overview|about( the)?( project)?|summary|problem( statement)?|the problem|objectives?|aims?( and objectives)?|motivation|background|description|project description|purpose)\b/i,
    how: /^(how (it|does it|this) works?|working( principle| of the (project|system|model))?|working|methodology|method|procedure|process( flow)?|workflow|work ?flow|operation|steps|implementation|system (design|architecture|overview)|proposed (system|solution|method)|solution|approach|block diagram|flow ?chart)\b/i,
    parts: /^(components?( used| required| list)?|hardware( components| requirements| used)?|parts( used| list)?|materials?( used| required)?|requirements|bill of materials|equipment|apparatus|tools( used)?|software( requirements| used)?|technolog(y|ies)( used)?|tech stack)\b/i,
    stop: /^(team|team members|members|submitted (by|to)|guided by|under the guidance|acknowledg(e)?ments?|references|bibliography|conclusion|future scope|results?|applications?|advantages|disadvantages|limitations|thank you|thanks|q ?& ?a|questions)\b/i
  };
  var JUNK = /\b(submitted|guided|guidance|department|dept\.?|college|university|institute|school of|roll ?no|reg(istration)? ?no|batch|semester|academic year|session 20|faculty|professor|prof\.|dr\.)\b/i;
  function strip(t) { return t.replace(NUM, '').replace(BUL, '').replace(/[:\-–]\s*$/, '').trim(); }
  function wc(t) { return t ? t.split(/\s+/).length : 0; }
  function sentences(t) { return String(t).split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/).map(function (s) { return s.trim(); }).filter(function (s) { return wc(s) >= 3; }); }
  function median(a) { if (!a.length) return 10; var s = a.slice().sort(function (x, y) { return x - y; }); return s[Math.floor(s.length / 2)]; }
  function capSentence(s, max) { s = s.trim(); if (s.length <= max) return s; var cut = s.slice(0, max); cut = cut.slice(0, cut.lastIndexOf(' ')); return cut.replace(/[,;:\-–]$/, '') + '…'; }
  function toItems(lines) {
    var items = [];
    lines.forEach(function (l) {
      var marked = NUM.test(l) || BUL.test(l), t = strip(l);
      if (!t) return;
      var last = items[items.length - 1];
      if (!marked && last && !/[.!?:]$/.test(last)) items[items.length - 1] = last + ' ' + t; else items.push(t);
    });
    return items;
  }
  function headingKind(t) {
    var s = strip(t), m = s.match(/^([^:]{2,60}):\s*(.*)$/), head = m ? m[1] : s, rest = m ? m[2] : '';
    if (wc(head) > 7) return null;
    for (var k in SEC) if (SEC[k].test(head)) return { kind: k, rest: rest };
    return null;
  }

  function guess(r) {
    var all = [], sizes = [];
    r.pages.forEach(function (p, pi) { p.lines.forEach(function (l) { all.push({ text: l.text, size: l.size, page: pi }); for (var i = 0; i < Math.min(wc(l.text), 20); i++) sizes.push(l.size); }); });
    var body = median(sizes), big = function (l) { return l.size >= body * 1.18; };
    var found = { name: false, about: false, how: false, parts: false };

    // Sections
    var sec = { about: [], how: [], parts: [] }, cur = null;
    all.forEach(function (l) {
      var h = headingKind(l.text);
      if (h) { cur = h.kind === 'stop' ? null : h.kind; if (cur && h.rest) sec[cur].push(h.rest); return; }
      if (big(l) && wc(l.text) <= 8 && cur) { cur = null; return; }        // a different heading ends the section
      if (cur && !/^\d+$/.test(l.text)) sec[cur].push(l.text);
    });

    // Name + tagline from page 1
    var p1 = all.filter(function (l) { return l.page === 0; }), name = '';
    var cand = p1.filter(function (l) { return wc(l.text) <= 8 && l.text.length >= 2 && !headingKind(l.text) && !JUNK.test(l.text) && /[a-z]/i.test(l.text); })
                 .sort(function (a, b) { return b.size - a.size; });
    var t = r.title;
    if (t && t.length <= 40 && !/^(microsoft|untitled|document|presentation|slide|powerpoint)/i.test(t) && !/\.(docx?|pptx?|pdf)$/i.test(t)) name = t;
    else if (cand.length) name = cand[0].text;
    name = capSentence(name.replace(/^(project( title)?|title)\s*[:\-–]\s*/i, ''), 40);
    found.name = !!name;
    var tagline = '', at = p1.findIndex(function (l) { return l.text === name || name.indexOf(l.text) === 0; });
    for (var i = Math.max(0, at + 1); i < p1.length && !tagline; i++) {
      var tx = p1[i].text;
      if (tx === name || JUNK.test(tx) || headingKind(tx) || wc(tx) < 3 || wc(tx) > 16) continue;
      tagline = capSentence(tx.replace(/^[\-–:]\s*/, ''), 70);
    }

    // About
    var aboutTxt = sentences(toItems(sec.about).join(' ')).slice(0, 3).join(' ');
    if (!aboutTxt) {
      var paras = r.pages.slice(0, 3).map(function (p) { return p.lines.filter(function (l) { return !big(l) && !JUNK.test(l.text); }).map(function (l) { return l.text; }).join(' '); });
      paras.sort(function (a, b) { return sentences(b).length - sentences(a).length; });
      aboutTxt = sentences(paras[0] || '').slice(0, 3).join(' ');
    } else found.about = true;
    aboutTxt = capSentence(aboutTxt, 420);

    // How it works
    var how = toItems(sec.how);
    if (how.length === 1) how = sentences(how[0]);
    how = how.filter(function (s) { return wc(s) >= 3; }).slice(0, 6).map(function (s) { return capSentence(s, 120); });
    found.how = how.length > 0;

    // Parts
    var parts = [];
    toItems(sec.parts).forEach(function (it) {
      var bits = (it.match(/,/g) || []).length >= 2 && !/[.!?]$/.test(it) ? it.split(/,|\band\b/) : [it];
      bits.forEach(function (b) {
        b = b.split(/\s[–—-]\s|:\s|\s\(/)[0].replace(/[.;,]$/, '').trim();
        if (b && wc(b) <= 7 && parts.indexOf(b) < 0) parts.push(b);
      });
    });
    parts = parts.slice(0, 10); found.parts = parts.length > 0;

    // What YantraX says for each slide: the page heading + a few sentences of its text
    var slides = r.pages.map(function (p, pi) {
      var ls = p.lines.filter(function (l) { return !JUNK.test(l.text) && !/^\d+$/.test(l.text) && !/^(page|slide) \d+/i.test(l.text); });
      if (pi === 0) return 'This is ' + (name || 'our project') + (tagline ? ', ' + tagline.charAt(0).toLowerCase() + tagline.slice(1).replace(/[.…]$/, '') : '') + '.';
      if (!ls.length) return '';
      var top = ls.slice().sort(function (a, b) { return b.size - a.size; })[0], head = big(top) && wc(top.text) <= 8 ? strip(top.text) : '';
      var rest = toItems(ls.filter(function (l) { return l !== top || !head; }).map(function (l) { return l.text; }));
      if (/^(thank you|thanks|q ?& ?a|questions\??)$/i.test(head)) return 'Thank you for listening!';
      var said = [], n = 0;
      rest.forEach(function (s) { if (n >= 45) return; var w = wc(s); if (w < 2) return; said.push(/[.!?]$/.test(s) ? s : s + '.'); n += w; });
      var text = (head ? head.replace(/[.:]$/, '') + '. ' : '') + said.join(' ');
      return capSentence(text, 360);
    });

    var narration = 'This is ' + (name || 'this project') + (tagline ? ', ' + tagline.charAt(0).toLowerCase() + tagline.slice(1).replace(/[.…]$/, '') : '') + '. ' +
      (aboutTxt ? aboutTxt + ' ' : '') + (how.length ? 'Here is how it works: ' + how.slice(0, 4).map(function (x) { return x.replace(/[.…]$/, ''); }).join('. ') + '. ' : '') +
      'Scan the QR code to read more on your phone.';
    return { name: name, tagline: tagline, about: aboutTxt, how: how, parts: parts, narration: narration, slides: slides, found: found };
  }

  window.YXPdf = { read: read, guess: guess, MAX_PAGES: MAX_PAGES };
})();
