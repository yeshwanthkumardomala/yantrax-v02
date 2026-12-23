/* YantraX — PDF slides for projects.
   Slides made from a PDF on this laptop are kept in the browser's database (IndexedDB), because page
   pictures are too big for normal settings storage. Published projects can carry slides too:
   project.json → "slides": [{ "img": "slides/1.jpg", "text": "…" }, …].

   YXSlides.put(slug, pages)   pages = [{ img: Blob, text: '…' }]
   YXSlides.get(slug)          → pages or null
   YXSlides.remove(slug)
   YXSlides.deck(project)      → [{ src, text }] for showing (works for local and published slides), or null
   YXSlides.keys()             → slugs that have slides on this laptop
   YXSlides.release()          frees picture URLs made by deck() */
(function () {
  var DB = 'yantrax-slides', STORE = 'decks', dbP = null, urls = [];
  function open() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('This browser can\'t store slides'));
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('Couldn\'t open slide storage')); };
    });
    dbP.catch(function () { dbP = null; });
    return dbP;
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(STORE, mode), st = t.objectStore(STORE), out;
        var r = fn(st); if (r) r.onsuccess = function () { out = r.result; };
        t.oncomplete = function () { res(out); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('Slide storage error')); };
      });
    });
  }
  function put(slug, pages) { return tx('readwrite', function (st) { return st.put({ pages: pages, at: Date.now() }, slug); }); }
  function get(slug) { return tx('readonly', function (st) { return st.get(slug); }).then(function (v) { return v && v.pages ? v.pages : null; }); }
  function remove(slug) { return tx('readwrite', function (st) { return st.delete(slug); }); }
  function keys() { return tx('readonly', function (st) { return st.getAllKeys(); }).then(function (k) { return k || []; }); }
  function release() { urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = []; }

  function deck(p) {
    if (!p || !p.slides) return Promise.resolve(null);
    if (Array.isArray(p.slides)) {                       // published with the site
      return Promise.resolve(p.slides.map(function (s) { return { src: /^(data:|https?:|\/)/.test(s.img) ? s.img : p.folder + s.img, text: s.text || '' }; }));
    }
    return get(p.slug).then(function (pages) {          // made on this laptop
      if (!pages || !pages.length) return null;
      return pages.map(function (s) { var u = URL.createObjectURL(s.img); urls.push(u); return { src: u, text: s.text || '' }; });
    }).catch(function () { return null; });
  }
  window.YXSlides = { put: put, get: get, remove: remove, deck: deck, release: release, keys: keys };
})();
