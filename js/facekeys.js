/* YantraX face keys — control the face from the keyboard on the screens that show YantraX.
     E explain (toggle) · I idle · N naughty · Z sleep · G wave hello · T thank you · D dance · L laugh · W wink · B blush · U sing
     Shift + 1…9, 0  expressions (happy, love, excited, surprised, thinking, cool, shy, confused, sad, hello)
   The personality pauses for 20 s after a face key so your choice isn't overridden.

   YXFaceKeys.attach({ head(), brain(), skip: ['n'] })   skip = letters the page uses itself
   YXFaceKeys.LIST   for the help overlay */
(function () {
  var MOODS = ['neutral', 'happy', 'love', 'excited', 'surprised', 'thinking', 'cool', 'shy', 'confused', 'sad'];   // index = digit (0 = neutral)
  var ANTIC = { g: 'greet', t: 'thankYou', d: 'dance', l: 'laughFit', w: 'wink', b: 'blush', u: 'sing' };
  var LIST = [
    ['E', 'Explain mode on / off'], ['I', 'Idle (back to normal)'], ['N', 'Naughty antics now'], ['Z', 'Sleep now'],
    ['G', 'Wave hello'], ['T', 'Thank you'], ['D', 'Dance'], ['L', 'Laugh'], ['W', 'Wink'], ['B', 'Blush'], ['U', 'Sing'],
    ['Shift + 0', 'Hello']
  ].concat(['Happy', 'Love', 'Excited', 'Surprised', 'Thinking', 'Cool', 'Shy', 'Confused', 'Sad'].map(function (n, i) { return ['Shift + ' + (i + 1), n]; }));

  function attach(o) {
    var held = null, holdT = null, explainOn = false, explainT = null;
    function hold(b) {
      if (!b) return;
      if (held === null) held = b.paused;
      b.pause(true);
      clearTimeout(holdT);
      holdT = setTimeout(function () { b.pause(held); held = null; }, 20000);
    }
    function release(b) { if (b && held !== null) { clearTimeout(holdT); b.pause(held); held = null; } }
    function explain(h, on) {
      explainOn = on; clearTimeout(explainT);
      if (on) { if (h.stopAntic) h.stopAntic(); h.mood('talking'); h.mode('explain'); h.talk(true); explainT = setTimeout(function () { explain(h, false); }, 15000); }
      else { h.talk(false); h.mode('idle'); h.mood('neutral'); }
    }
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
      var h = o.head && o.head(), b = o.brain && o.brain();
      if (!h) return;
      var m = /^Digit(\d)$/.exec(e.code || '');
      if (e.shiftKey && m) {
        e.preventDefault(); hold(b); if (explainOn) explain(h, false);
        if (h.stopAntic) h.stopAntic();
        h.mood(MOODS[+m[1]]);
        return;
      }
      if (e.shiftKey) return;
      var k = (e.key || '').toLowerCase();
      if (o.skip && o.skip.indexOf(k) >= 0) return;
      if (k === 'e') { e.preventDefault(); hold(b); explain(h, !explainOn); }
      else if (k === 'i') { e.preventDefault(); if (explainOn) explain(h, false); if (h.stopAntic) h.stopAntic(); h.mood('neutral'); release(b); if (b) b.wake(); }
      else if (k === 'n') { e.preventDefault(); if (explainOn) explain(h, false); release(b); if (b) { b.pause(false); b.naughty(); } }
      else if (k === 'z') { e.preventDefault(); if (explainOn) explain(h, false); release(b); if (h.stopAntic) h.stopAntic(); if (b) { b.pause(false); b.nap(); } h.mood('sleepy'); }
      else if (ANTIC[k]) { e.preventDefault(); hold(b); if (explainOn) explain(h, false); h.react(ANTIC[k]); }
    });
  }

  window.YXFaceKeys = { attach: attach, LIST: LIST };
})();
