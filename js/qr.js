/* YantraX QR helper (needs js/vendor/qrcode.js).
   Codes are made in the browser, so they follow the address chosen in
   Control Centre → "QR codes open" (this site, the live site or the laptop Hub). */
(function () {
  /* Wi-Fi join code understood by Android and iPhone cameras */
  function wifiText(ssid, password, security) {
    function esc(s) { return String(s || '').replace(/([\\;,:"])/g, '\\$1'); }
    var t = password ? (security || 'WPA') : 'nopass';
    return 'WIFI:T:' + t + ';S:' + esc(ssid) + ';' + (password ? 'P:' + esc(password) + ';' : '') + ';';
  }

  /* Returns an <svg> string that scales to its container */
  function svg(text, opts) {
    opts = opts || {};
    var qr = window.qrcode(0, opts.level || 'M');
    qr.addData(text);
    qr.make();
    var tag = qr.createSvgTag({ cellSize: 4, margin: opts.margin == null ? 2 : opts.margin, scalable: true });
    return tag.replace('<svg ', '<svg role="img" aria-label="' + String(opts.label || 'QR code').replace(/"/g, '') + '" ');
  }

  function shortUrl(url) { return String(url).replace(/^https?:\/\//, '').replace(/\/$/, ''); }

  window.YXQR = {
    svg: svg, wifiText: wifiText, shortUrl: shortUrl,
    projectUrl: function (slug, base) { return window.YX.projectUrl(slug, base); },
    siteBase: function () { return window.YX.siteBase(); }
  };
})();
