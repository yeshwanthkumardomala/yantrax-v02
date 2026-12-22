/* YantraX ticker — a slow scrolling line at the bottom of the kiosk.
   Shows the event name, Wi-Fi details, the next announcement and your own lines (Control Centre → Announcements & ticker).
   YXTicker.mount(container) */
(function () {
  function lines(ev) {
    var S = YX.settings, out = [];
    if (ev && ev.name) out.push(ev.name + (ev.tagline ? ' — ' + ev.tagline : ''));
    var n = window.YXSchedule && YXSchedule.next();
    if (n && n.minutes > 0) out.push('Next: ' + n.item.text + ' at ' + n.item.time);
    String(S.get('tickerLines') || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (x) { out.push(x); });
    if (S.get('wifiSsid')) out.push('Wi-Fi: ' + S.get('wifiSsid') + (S.get('wifiPass') ? ' · password ' + S.get('wifiPass') : ''));
    out.push('Scan the QR code at any stand to read more on your phone');
    return out;
  }
  function mount(host) {
    var bar = document.createElement('div'); bar.className = 'yx-ticker'; bar.setAttribute('aria-label', 'News ticker');
    bar.innerHTML = '<div class="yx-ticker-track"></div>';
    host.appendChild(bar);
    var track = bar.firstChild, ev = null, last = '';
    function render() {
      var on = YX.settings.get('tickerOn') !== false;
      bar.hidden = !on; host.classList.toggle('has-ticker', on);
      if (!on) return;
      var txt = lines(ev).map(function (l) { return '<span>' + YX.esc(l) + '</span>'; }).join('<i>◆</i>');
      if (txt === last) return;
      last = txt;
      track.innerHTML = txt + '<i>◆</i>' + txt + '<i>◆</i>';            // doubled for a seamless loop
      requestAnimationFrame(function () {
        var gap = parseFloat(getComputedStyle(track).columnGap) || 0, w = (track.scrollWidth + gap) / 2;   // one copy = one loop
        track.style.setProperty('--tick-dist', -w + 'px');
        track.style.animationDuration = Math.max(20, w / 70) + 's';      // ~70 px per second
      });
    }
    YX.loadEvent().then(function (e) { ev = e; render(); }).catch(render);
    YX.settings.onChange(render);
    setInterval(render, 30000);
    render();
  }
  window.YXTicker = { mount: mount };
})();
