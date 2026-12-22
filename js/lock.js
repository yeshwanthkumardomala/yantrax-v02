/* YantraX lock — a PIN for the Control Centre and for leaving the kiosk on the event laptop.
   It keeps curious visitors out; it is not a password for anything secret (the PIN is stored hashed in this browser).
   YXLock.isSet() · YXLock.set(pin) · YXLock.clear() · YXLock.lockNow()
   YXLock.protectPage()      Control Centre: covers the page until the PIN is entered (stays open 30 min)
   YXLock.guard(fn)          asks for the PIN, then runs fn (no PIN set: runs straight away) */
(function () {
  var UNLOCK = 'yx-unlocked', MINUTES = 30;
  function hash(pin) {
    var data = new TextEncoder().encode('yantrax:' + pin);
    return crypto.subtle.digest('SHA-256', data).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  }
  function isSet() { return !!YX.settings.get('lockPin'); }
  function set(pin) { return hash(pin).then(function (h) { YX.settings.set('lockPin', h); unlock(); }); }
  function clear() { YX.settings.set('lockPin', ''); }
  function check(pin) { return hash(pin).then(function (h) { return h === YX.settings.get('lockPin'); }); }
  function unlocked() { try { return Date.now() - (+sessionStorage.getItem(UNLOCK) || 0) < MINUTES * 60000; } catch (e) { return false; } }
  function unlock() { try { sessionStorage.setItem(UNLOCK, String(Date.now())); } catch (e) {} }
  function lockNow() { try { sessionStorage.removeItem(UNLOCK); } catch (e) {} }

  function ask(opts) {
    return new Promise(function (resolve) {
      var el = document.createElement('div'); el.className = 'yx-lock' + (opts.full ? ' full' : '');
      el.innerHTML = '<form class="yx-lock-box" autocomplete="off"><div class="yx-lock-ic">🔒</div><b>' + YX.esc(opts.title) + '</b><p>' + YX.esc(opts.text) + '</p>' +
        '<input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" aria-label="PIN" placeholder="PIN" required>' +
        '<div class="yx-lock-err" aria-live="polite"></div><div class="yx-lock-row">' + (opts.full ? '' : '<button type="button" class="btn" data-x>Cancel</button>') +
        '<button type="submit" class="btn primary">Unlock</button></div>' + (opts.full ? '<a href="index.html" class="yx-lock-home">Back to YantraX</a>' : '') + '</form>';
      document.body.appendChild(el);
      var input = el.querySelector('input'), tries = 0;
      setTimeout(function () { input.focus(); }, 50);
      function done(ok) { el.remove(); resolve(ok); }
      el.addEventListener('click', function (e) { if (e.target.hasAttribute('data-x') || (!opts.full && e.target === el)) done(false); });
      el.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape' && !opts.full) done(false); });
      el.querySelector('form').addEventListener('submit', function (e) {
        e.preventDefault();
        check(input.value).then(function (ok) {
          if (ok) { unlock(); done(true); return; }
          tries++; input.value = '';
          el.querySelector('.yx-lock-err').textContent = tries >= 3 ? 'Wrong PIN. Wait a moment…' : 'Wrong PIN';
          if (tries >= 3) { input.disabled = true; setTimeout(function () { input.disabled = false; input.focus(); tries = 0; el.querySelector('.yx-lock-err').textContent = ''; }, 5000); }
        });
      });
    });
  }
  function protectPage() {
    if (!isSet() || unlocked()) return Promise.resolve(true);
    document.documentElement.classList.add('yx-locked');
    return ask({ full: true, title: 'Control Centre is locked', text: 'Enter the PIN to change YantraX settings.' }).then(function () { document.documentElement.classList.remove('yx-locked'); return true; });
  }
  function guard(fn) {
    if (!isSet() || unlocked()) { fn(); return; }
    ask({ title: 'Locked', text: 'Enter the PIN to leave the kiosk.' }).then(function (ok) { if (ok) fn(); });
  }
  window.YXLock = { isSet: isSet, set: set, clear: clear, check: check, lockNow: lockNow, protectPage: protectPage, guard: guard };
})();
