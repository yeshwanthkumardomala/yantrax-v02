/* YantraX QR helper.
   QR codes are made in the browser, so they always point at the site they're
   shown on (testy.v05.in on the test site, yantrax.v05.in on the live site,
   the laptop's address on the Hub later). Needs js/vendor/qrcode.js. */
(function () {
  /* Folder the site lives in, e.g. "https://yantrax.v05.in/" */
  function siteBase() {
    return location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  }

  function projectUrl(slug, base) {
    return (base || siteBase()) + 'showcase.html' + (slug ? '#' + slug : '');
  }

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
    return tag.replace('<svg ', '<svg role="img" aria-label="' + (opts.label || 'QR code').replace(/"/g, '') + '" ');
  }

  function shortUrl(url) { return url.replace(/^https?:\/\//, '').replace(/\/$/, ''); }

  window.YXQR = { siteBase: siteBase, projectUrl: projectUrl, wifiText: wifiText, svg: svg, shortUrl: shortUrl };
})();
