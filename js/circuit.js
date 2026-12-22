/* Circuit section of a project: a board that can be turned (parts side / solder side)
   and its list of connections, drawn from projects/<name>/circuit.json. */
var YXCircuit = (function () {
  'use strict';
  var COL = { GND: '#d7dbe3', '5V': '#e05252', '12V': '#ff8a3d', '3V3': '#f2c14e', VREG_IN: '#c77dff' };
  var W = 1200, H = 720, D = 80;

  function colour(net) { return COL[net] || '#4cc9f0'; }
  function shade(h, f) { var v = parseInt(h.slice(1), 16); return 'rgb(' + [v >> 16, v >> 8 & 255, v & 255].map(function (u) { return Math.min(255, u * f) | 0; }).join(',') + ')'; }

  function mount(el, data) {
    var esc = YX.esc;
    el.innerHTML = '<h3>Circuit</h3><p class="cx-intro">' + esc(data.intro || '') + '</p>' +
      '<canvas class="cx-canvas" width="' + W + '" height="' + H + '" role="img" aria-label="3D drawing of the circuit board"></canvas>' +
      '<div class="cx-bar"><button type="button" class="btn sm" data-side="top" aria-pressed="true">Parts side</button>' +
        '<button type="button" class="btn sm" data-side="bottom" aria-pressed="false">Solder side</button>' +
        '<button type="button" class="btn sm" data-spin></button></div>' +
      '<ul class="cx-list">' + data.connections.map(function (c) {
        return '<li><i style="background:' + colour(c[1]) + '"></i><b>' + esc(c[0]) + '</b><span>' + esc(c[2]) + '</span></li>';
      }).join('') + '</ul>';

    var canvas = el.querySelector('canvas'), g = canvas.getContext('2d');
    var cols = data.size[0], rows = data.size[1], mx = (cols - 1) / 2, mz = (rows - 1) / 2;
    var yaw = -0.5, pitch = 0.82, flip = false, drag = null, last = 0;
    var spin = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var scale = 26;

    function project(x, y, z) {
      var ca = Math.cos(yaw), sa = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      if (flip) { y = -y; z = -z; }
      var X = x * ca - z * sa, Z = x * sa + z * ca, Y = y * cp - Z * sp, d = Z * cp + y * sp, k = D / (D - d) * scale;
      return [W / 2 + X * k, H / 2 - Y * k, d];
    }
    function at(col, row, y) { return project(col - mx, y, row - mz); }
    function faces(b) {
      var x0 = b[0], z0 = b[1], x1 = b[2], z1 = b[3], v = [];
      [b[4], b[5]].forEach(function (y) { [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(function (c) { v.push(at(c[0], c[1], y)); }); });
      return [[[0, 1, 2, 3], 0.55], [[4, 5, 6, 7], 1.15], [[0, 1, 5, 4], 0.8], [[1, 2, 6, 5], 0.7], [[2, 3, 7, 6], 0.9], [[3, 0, 4, 7], 0.65]].map(function (f) {
        var q = f[0].map(function (j) { return v[j]; });
        return { q: q, c: shade(b[6], f[1]), d: q.reduce(function (s, p) { return s + p[2]; }, 0) / 4 };
      });
    }
    function path(q) { g.beginPath(); q.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); }
    function solids(boxes) {
      boxes.reduce(function (a, b) { return a.concat(faces(b)); }, []).sort(function (a, b) { return a.d - b.d; })
        .forEach(function (f) { path(f.q); g.closePath(); g.fillStyle = f.c; g.fill(); });
    }
    function dot(p, r, c) { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); }
    function plate() {
      solids([[-0.8, -0.8, cols - 0.2, rows - 0.2, -0.6, 0, '#a9764a']]);
      for (var i = 0; i < cols; i++) for (var j = 0; j < rows; j++) dot(at(i, j, flip ? -0.62 : 0.02), 4.5, '#e3c7a5');
    }
    function draw() {
      g.clearRect(0, 0, W, H);
      g.lineJoin = 'round'; g.lineCap = 'round';
      if (flip) {
        solids(data.boxes); plate();
        data.wires.forEach(function (w) {
          path(w[1].map(function (p) { return at(p[0], p[1], -1); }));
          g.lineWidth = 5; g.strokeStyle = colour(w[0]); g.stroke();
          [w[1][0], w[1][w[1].length - 1]].forEach(function (p) { dot(at(p[0], p[1], -1), 7, '#dfe3ea'); });
        });
        return;
      }
      plate(); solids(data.boxes);
      g.font = '600 24px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#17181d'; g.fillStyle = '#fff';
      data.boxes.forEach(function (b) {
        if (!b[7]) return;
        var p = at((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[5] + 1);
        g.strokeText(b[7], p[0], p[1]); g.fillStyle = '#fff'; g.fillText(b[7], p[0], p[1]);
      });
    }

    var spinBtn = el.querySelector('[data-spin]');
    function setSpin(on) { spin = on; spinBtn.textContent = on ? 'Pause' : 'Rotate'; }
    setSpin(spin);
    spinBtn.addEventListener('click', function () { setSpin(!spin); });
    el.querySelectorAll('[data-side]').forEach(function (b) {
      b.addEventListener('click', function () {
        flip = b.dataset.side === 'bottom';
        el.querySelectorAll('[data-side]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        draw();
      });
    });
    canvas.addEventListener('pointerdown', function (e) { drag = [e.clientX, e.clientY]; setSpin(false); canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) return;
      yaw += (e.clientX - drag[0]) * 0.008;
      pitch = Math.max(0.25, Math.min(1.45, pitch + (e.clientY - drag[1]) * 0.006));
      drag = [e.clientX, e.clientY]; draw();
    });
    canvas.addEventListener('pointerup', function () { drag = null; });
    canvas.addEventListener('pointercancel', function () { drag = null; });

    function loop(t) {
      if (!canvas.isConnected) return;
      if (spin && canvas.offsetParent) { yaw += Math.min(50, t - last) * 0.00035; draw(); }
      last = t; requestAnimationFrame(loop);
    }
    draw(); requestAnimationFrame(loop);
  }

  return { mount: mount };
})();
