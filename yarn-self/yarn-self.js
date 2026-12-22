/* Yarn Self: web version of the Processing sketch.
   Left: one thread wound into a ball. Right: cut pieces in a loose hollow ball. Both lie on linen.
   Plain Canvas 2D with its own 3D maths. No libraries, no network. */
(function () {
  'use strict';

  var TAU = Math.PI * 2;

  /* ---------- small maths ---------- */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  /* a repeatable value in [0, 1) for a whole number */
  function hash(i) {
    var h = Math.imul(i | 0, 0x27d4eb2d);
    h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return (h & 0xFFFFFF) / 0x1000000;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { return (r() + r() + r() + r() - 2) * 1.73; }
  function noise1(seed, x) {
    var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return lerp(hash(seed * 7919 + i), hash(seed * 7919 + i + 1), u);
  }
  function noise(seed, x) { return 0.65 * noise1(seed, x) + 0.35 * noise1(seed + 31, x * 2.1 + 7.3); }

  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm3(v) { var l = Math.sqrt(dot3(v, v)) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function orth(v, u) { var d = dot3(v, u); return [v[0] - d * u[0], v[1] - d * u[1], v[2] - d * u[2]]; }
  function rotate(v, k, a) {
    var c = Math.cos(a), s = Math.sin(a), d = dot3(k, v), kv = cross(k, v);
    return [v[0] * c + kv[0] * s + k[0] * d * (1 - c), v[1] * c + kv[1] * s + k[1] * d * (1 - c), v[2] * c + kv[2] * s + k[2] * d * (1 - c)];
  }

  /* turns in space as [w, x, y, z] */
  function qMul(a, b) {
    return [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
            a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
            a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
            a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  }
  function qNorm(q) { var l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
  function qAxis(x, y, z, a) { var s = Math.sin(a / 2); return [Math.cos(a / 2), x * s, y * s, z * s]; }
  function qMat(q, m) {
    var w = q[0], x = q[1], y = q[2], z = q[3];
    m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - w * z); m[2] = 2 * (x * z + w * y);
    m[3] = 2 * (x * y + w * z); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - w * x);
    m[6] = 2 * (x * z - w * y); m[7] = 2 * (y * z + w * x); m[8] = 1 - 2 * (x * x + y * y);
  }
  function qFromMat(m) {
    var tr = m[0] + m[4] + m[8], s, q;
    if (tr > 0) { s = Math.sqrt(tr + 1) * 2; q = [s / 4, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s]; }
    else if (m[0] > m[4] && m[0] > m[8]) { s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [(m[7] - m[5]) / s, s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s]; }
    else if (m[4] > m[8]) { s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[2] - m[6]) / s, (m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s]; }
    else { s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4]; }
    return qNorm(q);
  }
  function qDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; }
  function qSlerp(a, b, t) {
    var d = qDot(a, b), s = 1;
    if (d < 0) { d = -d; s = -1; }
    if (d > 0.9995) return qNorm([lerp(a[0], s * b[0], t), lerp(a[1], s * b[1], t), lerp(a[2], s * b[2], t), lerp(a[3], s * b[3], t)]);
    var th = Math.acos(d), sn = Math.sin(th), ka = Math.sin((1 - t) * th) / sn, kb = s * Math.sin(t * th) / sn;
    return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb, a[3] * ka + b[3] * kb];
  }

  /* ---------- wool colours, as in the sketch: terracotta, mustard, cream, sage, dusty rose, deep teal, plum ---------- */
  var PAL = [[192, 98, 60], [214, 160, 62], [236, 224, 200], [128, 152, 112], [200, 132, 128], [58, 112, 116], [118, 72, 98]];
  var CREAM = [255, 246, 226], SHADOW = [40, 28, 20], DEEP = [46, 34, 27], LINEN = [206, 198, 182];
  var MEAN = [164, 136, 111];
  var LX = -0.58, LY = -0.81;                         // the light comes from the upper left of the page
  var LIGHT = norm3([-0.45, -0.62, 0.64]);

  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function mul(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
  function css(c, a) {
    var r = clamp(Math.round(c[0]), 0, 255), g = clamp(Math.round(c[1]), 0, 255), b = clamp(Math.round(c[2]), 0, 255);
    return a === undefined ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  /* Brightness of wool on a ball at unit direction q: the light wraps a little past the shadow line,
     the linen throws some back up, the room fills in the rest. */
  function lightOn(q) {
    var wrap = Math.max(0, (dot3(q, LIGHT) + 0.35) / 1.35), bounce = 0.14 * Math.max(0, q[1]);
    var k = (0.36 + 0.7 * wrap + bounce) * (0.85 + 0.15 * Math.max(0, q[2]));
    if (q[2] < 0) k *= 1 + 1.6 * q[2];
    return k;
  }

  /* ---------- page ---------- */
  var stage = document.getElementById('stage');
  if (!stage) return;
  var cvL = document.getElementById('cv-thread'), cvR = document.getElementById('cv-pieces');
  var ctxL = cvL.getContext('2d'), ctxR = cvR.getContext('2d');
  var spA = document.getElementById('space-thread'), spB = document.getElementById('space-pieces');
  var btnPull = document.getElementById('thread-pull'), btnDrop = document.getElementById('thread-drop');
  var btnPiece = document.getElementById('piece-pull'), btnPieceDrop = document.getElementById('piece-drop');
  var btnAgain = document.getElementById('again');

  var hook = {};
  (location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) {
    var a = kv.split('=');
    if (a[0]) hook[a[0]] = a.length > 1 ? decodeURIComponent(a[1]) : '1';
  });
  var poster = hook.poster === '1';
  if (poster) document.documentElement.className += ' poster';
  var calm = hook.rm === '1' || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var W = 0, H = 0, dpr = 1, quality = 1, wPx = 8;
  var needL = true, needR = true;

  /* ---------- the linen ---------- */
  function layCloth() {
    var TH = 2.5, NT = 160, sizeCss = TH * NT, k = Math.min(window.devicePixelRatio || 1, 2);
    var px = Math.round(sizeCss * k), th = px / NT;
    var c = document.createElement('canvas'); c.width = c.height = px;
    var g = c.getContext('2d'), im = g.createImageData(px, px), d = im.data;
    var r = rng(11), warp = [], weft = [], i, x, y;
    for (i = 0; i < NT; i++) { warp.push(gauss(r) * 0.012); weft.push(gauss(r) * 0.012); }
    var PERN = 12;                                   // the thick and thin places come round again at the tile's edge
    function slub(thread, along) {
      var u = along / px * PERN, a = Math.floor(u), f = u - a, s = f * f * (3 - 2 * f);
      return lerp(hash(thread * 131 + (a % PERN)), hash(thread * 131 + ((a + 1) % PERN)), s);
    }
    for (y = 0; y < px; y++) {
      var fy = y / th, ty = Math.floor(fy); fy -= ty;
      for (x = 0; x < px; x++) {
        var fx = x / th, tx = Math.floor(fx); fx -= tx;
        var warpUp = ((tx + ty) & 1) === 0;            // which thread passes over at this crossing
        var e = warpUp ? fx : fy;
        var sl = warpUp ? slub(tx, y) : slub(ty + 500, x);
        var v = (warpUp ? warp[tx] : weft[ty]) + (sl - 0.5) * 0.09 - 0.07 * (2 * e - 1) * (2 * e - 1);
        var kk = 1.04 * (1 + v + (r() - 0.5) * 0.03);
        i = (y * px + x) * 4;
        d[i] = clamp(LINEN[0] * kk, 0, 255); d[i + 1] = clamp(LINEN[1] * kk, 0, 255); d[i + 2] = clamp(LINEN[2] * kk, 0, 255); d[i + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);

    /* slow light and dark patches across the cloth */
    var mn = 96, mc = document.createElement('canvas'); mc.width = mc.height = mn;
    var mg = mc.getContext('2d'), mi = mg.createImageData(mn, mn), md = mi.data, CELLS = 5;
    function lat(a, b) { return hash(((a % CELLS) + CELLS) % CELLS * 57 + ((b % CELLS) + CELLS) % CELLS * 131 + 9); }
    for (y = 0; y < mn; y++) for (x = 0; x < mn; x++) {
      var ux = x / mn * CELLS, uy = y / mn * CELLS, ax = Math.floor(ux), ay = Math.floor(uy);
      var sx = ux - ax, sy = uy - ay; sx = sx * sx * (3 - 2 * sx); sy = sy * sy * (3 - 2 * sy);
      var nz = lerp(lerp(lat(ax, ay), lat(ax + 1, ay), sx), lerp(lat(ax, ay + 1), lat(ax + 1, ay + 1), sx), sy);
      var q = 255 * (0.915 + 0.085 * nz);
      i = (y * mn + x) * 4; md[i] = q; md[i + 1] = q; md[i + 2] = q; md[i + 3] = 255;
    }
    mg.putImageData(mi, 0, 0);

    function put(tileUrl) {
      var b = document.body.style;
      b.backgroundImage = 'radial-gradient(ellipse farthest-corner at 50% 46%, rgba(40,28,20,0) 35%, rgba(40,28,20,0.12) 100%), url(' + mc.toDataURL('image/png') + '), url(' + tileUrl + ')';
      b.backgroundSize = '100% 100%, 1500px 1500px, ' + sizeCss + 'px ' + sizeCss + 'px';
      b.backgroundRepeat = 'no-repeat, repeat, repeat';
      b.backgroundBlendMode = 'normal, multiply, normal';
    }
    if (c.toBlob && window.URL && URL.createObjectURL && hook.poster !== '1' && !hook.t && !hook.pull && !hook.piece && !hook.scatter) {
      c.toBlob(function (blob) { if (blob) put(URL.createObjectURL(blob)); else put(c.toDataURL('image/png')); }, 'image/png');
    } else put(c.toDataURL('image/png'));
  }

  /* ---------- how yarn is drawn ---------- */
  function dotAt(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }

  /* A strand through (X[i], Y[i]) for i in a..b: dark edge, body, a light line toward the light, ply twists.
     It is laid a short run at a time, so where a strand crosses itself the later part lies on top. */
  function strand(g, X, Y, a, b, w, col, o) {
    if (b - a < 1) return;
    var CH = 6, edge = Math.max(1, w * 0.145), pitch = w * 0.86, seg = o.seg || 0;
    var pa = o.plainA || 0, pb = o.plainB || 0;
    var s, e, s0, i, c, dx, dy, dl, nx, ny, off, i0, i1, pass, tx, ty, f, nt, k, mx, my, hw, sl;
    g.lineJoin = 'round';
    for (s = a; s < b; s = e) {
      e = Math.min(b, s + CH);
      c = col((s + e) >> 1);
      s0 = s > a ? s - 1 : s;                         // the body starts one point back, to cover the join
      g.lineCap = 'butt';
      g.strokeStyle = g.fillStyle = css(mul(c, 0.47)); g.lineWidth = w + edge;
      g.beginPath(); g.moveTo(X[s], Y[s]);
      for (i = s + 1; i <= e; i++) g.lineTo(X[i], Y[i]);
      g.stroke();
      if (o.capA && s === a) dotAt(g, X[a], Y[a], (w + edge) / 2);
      if (o.capB && e === b) dotAt(g, X[b], Y[b], (w + edge) / 2);
      g.strokeStyle = g.fillStyle = css(c); g.lineWidth = w;
      g.beginPath(); g.moveTo(X[s0], Y[s0]);
      for (i = s0 + 1; i <= e; i++) g.lineTo(X[i], Y[i]);
      g.stroke();
      if (o.capA && s === a) dotAt(g, X[a], Y[a], w / 2);
      if (o.capB && e === b) dotAt(g, X[b], Y[b], w / 2);
      /* the light line */
      g.lineCap = 'round';
      g.strokeStyle = css(mix(c, CREAM, 0.3)); g.lineWidth = w * 0.26;
      g.beginPath();
      for (i = s0; i <= e; i++) {
        i0 = i > a ? i - 1 : i; i1 = i < b ? i + 1 : i;
        dx = X[i1] - X[i0]; dy = Y[i1] - Y[i0]; dl = Math.sqrt(dx * dx + dy * dy) || 1;
        nx = -dy / dl; ny = dx / dl;
        off = w * 0.24 * clamp((nx * LX + ny * LY) * 2.5, -1, 1);
        if (i === s0) g.moveTo(X[i] + nx * off, Y[i] + ny * off); else g.lineTo(X[i] + nx * off, Y[i] + ny * off);
      }
      g.stroke();
      /* the twist of the plies: a dark groove across the yarn and a lighter ridge just after it */
      g.lineCap = 'butt';
      for (pass = 0; pass < 2; pass++) {
        g.lineWidth = pass === 0 ? w * 0.15 : w * 0.18;
        g.strokeStyle = pass === 0 ? css(mul(c, 0.55), 0.82) : css(mix(c, CREAM, 0.3), 0.43);
        g.beginPath();
        for (i = s0; i < e; i++) {
          if (i < a + pa || i >= b - pb) continue;    // a cut end has come untwisted
          dx = X[i + 1] - X[i]; dy = Y[i + 1] - Y[i]; dl = Math.sqrt(dx * dx + dy * dy);
          if (dl < 0.6) continue;
          tx = dx / dl; ty = dy / dl; f = seg ? Math.min(1, dl / seg) : 1;
          if (f < 0.25) continue;
          nt = Math.max(1, Math.round(dl / pitch));
          for (k = 0; k < nt; k++) {
            mx = X[i] + dx * (k + 0.5) / nt; my = Y[i] + dy * (k + 0.5) / nt;
            hw = w * 0.44; sl = w * 0.34 * f;
            if (pass === 1) { mx += tx * w * 0.4 * f; my += ty * w * 0.4 * f; hw *= 0.7; sl *= 0.7; }
            g.moveTo(mx - ty * hw - tx * sl, my + tx * hw - ty * sl);
            g.lineTo(mx + ty * hw + tx * sl, my - tx * hw + ty * sl);
          }
        }
        g.stroke();
      }
    }
  }

  /* soft loose fibres where the yarn was cut; (dx, dy) is the way the yarn runs into its end */
  function fray(g, ex, ey, dx, dy, w, c, seed) {
    var nx = -dy, ny = dx, base = Math.atan2(dy, dx), wisps = 5 + Math.floor(hash(seed) * 3), f, layer, s;
    var fibre = mix(c, CREAM, 0.12);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (f = 0; f < wisps; f++) {
      var u = f / (wisps - 1) - 0.5, h1 = hash(seed * 13 + f * 7 + 1), h2 = hash(seed * 13 + f * 7 + 2), h3 = hash(seed * 13 + f * 7 + 3);
      var a = base + u * 1.1 + (h1 - 0.5) * 0.5, curl = (h2 - 0.5) * 0.5, len = w * (0.5 + h3), wt = w * (0.1 + 0.07 * h2);
      var x0 = ex - dx * w * 0.35 + nx * u * w * 0.8, y0 = ey - dy * w * 0.35 + ny * u * w * 0.8;
      for (layer = 0; layer < 2; layer++) {
        g.lineWidth = layer === 0 ? wt + 0.7 : wt;
        g.strokeStyle = layer === 0 ? css(mul(c, 0.6), 0.31) : css(fibre, 0.82);
        var x = x0, y = y0, aa = a;
        g.beginPath(); g.moveTo(x, y);
        for (s = 0; s < 5; s++) { aa += curl * 0.4; x += Math.cos(aa) * len / 5; y += Math.sin(aa) * len / 5; g.lineTo(x, y); }
        g.stroke();
      }
    }
  }

  /* the soft shadow a ball throws on the cloth */
  function softShadow(g, x, y, rx, ry, alpha) {
    if (rx < 1 || alpha <= 0.004) return;
    g.save(); g.translate(x, y); g.scale(rx, ry);
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, 1), i, r, v;
    for (i = 0; i <= 12; i++) {
      r = i / 12; v = i === 12 ? 0 : 0.55 * Math.exp(-r * r * 4.5) + 0.45 * Math.exp(-r * r * 16);
      gr.addColorStop(r, css(SHADOW, (alpha * v).toFixed(4)));
    }
    g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore();
  }

  function lineShadow(g, X, Y, a, b, ox, oy, width, alpha) {
    if (b - a < 1) return;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = width; g.strokeStyle = css(SHADOW, alpha);
    g.beginPath(); g.moveTo(X[a] + ox, Y[a] + oy);
    for (var i = a + 1; i <= b; i++) g.lineTo(X[i] + ox, Y[i] + oy);
    g.stroke();
  }

  /* =====================================================================
     LEFT: one thread
     ===================================================================== */
  var STEPS = 72, DTH = TAU / STEPS;                  // points of the path in one turn
  var WN = 0.054;                                     // yarn width when the full ball's radius is 1
  var TURNS = 250, PERIOD = 12.1, RIM = -0.1;
  var KT = 170, FULLT = 100, AGE = 110;               // turns drawn, turns drawn in full, how fast older turns sink into shadow

  var seq = (function () {
    var r = rng(7), s = [], last = -1, k, i;
    for (i = 0; i < 4096; i++) { do { k = Math.floor(r() * PAL.length); } while (k === last); s.push(k); last = k; }
    return s;
  })();
  var keyCol = {};
  function colOfKey(k) {
    var c = keyCol[k];
    if (!c) { var i = Math.floor(k / 6), t = (k - i * 6) / 5; c = keyCol[k] = mix(PAL[seq[i & 4095]], PAL[seq[(i + 1) & 4095]], t); }
    return c;
  }
  /* the variegated yarn: which colour it is at length s along it */
  function keyAt(s) { var u = Math.max(0, s) / PERIOD, i = Math.floor(u), t = smooth(0.6, 1, u - i); return i * 6 + Math.round(t * 5); }

  /* The thread's whole path on the ball, in the ball's own frame. Each turn follows a great circle.
     A run of turns passes through the same point and fans out side by side (a band); then the yarn
     bends onto a new band, as in winding by hand. */
  var P = (function () {
    var r = rng(222), cap = TURNS * STEPS + 9000;
    var X = new Float32Array(cap), Y = new Float32Array(cap), Z = new Float32Array(cap);
    var S = new Float64Array(cap), RAD = new Float32Array(cap), marks = [];
    var p = norm3([0.2, -0.25, 0.95]), n = norm3(cross(p, [0.35, 1, 0.2]));
    var R0 = 0.056, R = R0, turns = 0, len = 0, turnAngle = 0, bendLeft = 0, tiltLeft = 0, bandSign = 1;
    var since = 0, laid = 0, cnt = 1, b, m, q, c = Math.cos(DTH), s = Math.sin(DTH);
    function bandTurns() { return Math.max(2, Math.round((7 + Math.floor(r() * 9)) * Math.min(1, R / 0.56))); }
    var turnsLeft = bandTurns();
    X[0] = p[0]; Y[0] = p[1]; Z[0] = p[2]; RAD[0] = R;
    while (cnt < cap - 1) {
      m = cross(n, p);
      q = norm3([p[0] * c + m[0] * s, p[1] * c + m[1] * s, p[2] * c + m[2] * s]);
      turnAngle += DTH; since++;
      if (bendLeft !== 0) {
        b = (bendLeft < 0 ? -1 : 1) * Math.min(Math.abs(bendLeft), 1.6 * DTH);
        bendLeft -= b; n = rotate(n, q, b);
        if (bendLeft === 0) { turnAngle = 0; since = 0; laid = 0; }
      } else if (turnAngle >= TAU) {
        turnAngle -= TAU; since = 0; laid++;
        if (--turnsLeft > 0) tiltLeft += bandSign * Math.min(0.35, 1.15 * WN / R);   // the next turn lies beside this one
        else { bendLeft = (r() < 0.5 ? 1 : -1) * (0.6 + r()); bandSign = r() < 0.5 ? 1 : -1; turnsLeft = bandTurns(); }
      }
      if (tiltLeft !== 0) { b = (tiltLeft < 0 ? -1 : 1) * Math.min(Math.abs(tiltLeft), 0.02); tiltLeft -= b; n = rotate(n, q, b); }
      n = norm3(orth(n, q));
      R = Math.sqrt(R0 * R0 + (1 - R0 * R0) * Math.min(1, turns / TURNS));
      len += R * DTH; turns += 1 / STEPS;
      X[cnt] = q[0]; Y[cnt] = q[1]; Z[cnt] = q[2]; S[cnt] = len; RAD[cnt] = R;
      if (since === 18 && bendLeft === 0) marks.push(cnt);      // a quarter turn past the band's crossing, where the band is widest
      p = q; cnt++;
      if (turns >= TURNS && since === 18 && bendLeft === 0 && laid >= 4 && turnsLeft > 1) break;
    }
    var KEY = new Int32Array(cnt);
    for (b = 0; b < cnt; b++) KEY[b] = keyAt(S[b]);
    return { n: cnt, X: X, Y: Y, Z: Z, S: S, RAD: RAD, KEY: KEY, marks: marks, sFull: S[cnt - 1] };
  })();

  var FORM_T = 6.0;                                   // seconds for the two to form
  var SEGU = 0.05, KINK = SEGU * 1.25;                // spacing of points along the thread on the cloth
  var BR = 1.9;                                       // thread between the ball and the cloth
  var CB = 0.883, SB = 0.469;                         // where the thread leaves the ball: on the side it is pulled to, above the middle
  var LANDX = 1.3, LANDY = 0.5;                       // how far from the ball's foot it reaches the cloth
  var FREE_MAX = 34;                                  // the most thread that can lie on the cloth
  var UW0 = (function () { var x = -0.9 / LANDX, y = 0.44 / LANDY, l = Math.hypot(x, y); return [x / l, y / l]; })();
  var ROPE_CAP = 1500;

  var L = {
    U: 160, hx: 0, hy: 0,                             // pixels per unit, and where the full ball's centre rests
    idx: 0, idxTrue: 0, q: [1, 0, 0, 0],
    pos: [0, 0], vel: [0, 0], tug: [0, 0], tugV: [0, 0], pay: 0,
    mode: 'form', formT: 0, mark: 0, speed: 0, freeForm: 0,
    rn: 0, rx: new Float32Array(ROPE_CAP), ry: new Float32Array(ROPE_CAP), rr: SEGU, free: 0, freeRest: 0.75,
    u: [UW0[0], UW0[1]], align: 0, hover: false, cue: 0, script: null, keyed: false,
    tx: 0, ty: 0, b: { x0: -1, x1: 1, y0: -1, y1: 0, ex0: -2, ex1: 2, ey0: -2, ey1: 2 }
  };
  var sTotal = P.sFull + BR + L.freeRest;
  var M = new Float32Array(9), hp = [0, 0, 1], ht = [1, 0, 0];
  var G = { rv: 1, bx: 0, by: 1, cx: 0, cy: 0, dx: 0, dy: 0, dz: 1, tx: 0, ty: 1, tz: 0, lx: 0, ly: 0 };
  var gamma = { n: 0, x: [], y: [], a: [], len: 0 };

  function pathPoint(idx) {
    var j = Math.floor(idx);
    if (j > P.n - 2) j = P.n - 2;
    if (j < 0) j = 0;
    var f = clamp(idx - j, 0, 1);
    var ax = P.X[j], ay = P.Y[j], az = P.Z[j], bx = P.X[j + 1], by = P.Y[j + 1], bz = P.Z[j + 1];
    var x = ax + (bx - ax) * f, y = ay + (by - ay) * f, z = az + (bz - az) * f, l = Math.sqrt(x * x + y * y + z * z) || 1;
    hp[0] = x / l; hp[1] = y / l; hp[2] = z / l;
    var tx = bx - ax, ty = by - ay, tz = bz - az, d = tx * hp[0] + ty * hp[1] + tz * hp[2];
    tx -= d * hp[0]; ty -= d * hp[1]; tz -= d * hp[2];
    l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
    ht[0] = tx / l; ht[1] = ty / l; ht[2] = tz / l;
  }
  function sOfIdx(idx) { var j = clamp(Math.floor(idx), 0, P.n - 2), f = clamp(idx - j, 0, 1); return lerp(P.S[j], P.S[j + 1], f); }
  function radAt(idx) { var j = clamp(Math.floor(idx), 0, P.n - 2), f = clamp(idx - j, 0, 1); return lerp(P.RAD[j], P.RAD[j + 1], f); }
  function idxOfS(s) {
    if (s <= 0) return 0;
    if (s >= P.sFull) return P.n - 1;
    var lo = 0, hi = P.n - 1, mid;
    while (hi - lo > 1) { mid = (lo + hi) >> 1; if (P.S[mid] <= s) lo = mid; else hi = mid; }
    return lo + (s - P.S[lo]) / (P.S[hi] - P.S[lo]);
  }
  /* The way the ball must sit so that the thread leaves it at the given place on the path,
     on the side it is pulled to (ux, uy), heading down to the cloth. */
  function solveQ(idx, ux, uy) {
    pathPoint(idx);
    var e = [ux * CB, -SB, uy * CB], gg = [ux * SB, CB, uy * SB], h = cross(e, gg), N = cross(hp, ht), m = [], i, j;
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) m[i * 3 + j] = e[i] * hp[j] + gg[i] * ht[j] + h[i] * N[j];
    return qFromMat(m);
  }
  function ballGeom() {
    var rv = radAt(L.idx);
    if (L.mode !== 'form') rv *= 1 - 0.10 * (1 - Math.exp(-Math.max(0, L.free - L.freeRest) / 9));   // a little smaller as thread comes off
    G.rv = rv;
    G.bx = L.pos[0] + L.tug[0]; G.by = L.pos[1] + 1 + L.tug[1];      // where the ball touches the cloth
    G.cx = G.bx; G.cy = G.by - rv;
    qMat(L.q, M);
    pathPoint(L.idx);
    G.dx = M[0] * hp[0] + M[1] * hp[1] + M[2] * hp[2]; G.dy = M[3] * hp[0] + M[4] * hp[1] + M[5] * hp[2]; G.dz = M[6] * hp[0] + M[7] * hp[1] + M[8] * hp[2];
    G.tx = M[0] * ht[0] + M[1] * ht[1] + M[2] * ht[2]; G.ty = M[3] * ht[0] + M[4] * ht[1] + M[5] * ht[2]; G.tz = M[6] * ht[0] + M[7] * ht[1] + M[8] * ht[2];
    var hl = Math.hypot(G.dx, G.dz), k = Math.min(1, hl / 0.8) / Math.max(hl, 1e-3) * (0.3 + 0.7 * rv);
    G.lx = G.bx + LANDX * G.dx * k; G.ly = G.by + LANDY * G.dz * k;  // where the thread reaches the cloth
  }

  /* the path the thread lies along while the ball forms, measured from where it reaches the cloth */
  function buildGamma() {
    var edge = (-L.hx / L.U) - (LANDX * UW0[0] * CB / 0.883);         // the cloth's left edge, seen from that point
    var p0 = [0, 0], p1 = [-0.45, 0.085], p2 = [-0.55, 0.78], p3 = [Math.min(-1.3, edge - 0.9), 0.98];
    var n = 120, i, t, u, x, y, px = 0, py = 0, a = 0;
    gamma.x = []; gamma.y = []; gamma.a = [];
    for (i = 0; i <= n; i++) {
      t = i / n; u = 1 - t;
      x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
      y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
      if (i) a += Math.hypot(x - px, y - py);
      gamma.x.push(x); gamma.y.push(y); gamma.a.push(a); px = x; py = y;
    }
    gamma.n = n + 1; gamma.len = a;
  }
  var gp = [0, 0];
  function gammaAt(a) {
    a = clamp(a, 0, gamma.len);
    var lo = 0, hi = gamma.n - 1, mid;
    while (hi - lo > 1) { mid = (lo + hi) >> 1; if (gamma.a[mid] <= a) lo = mid; else hi = mid; }
    var f = (a - gamma.a[lo]) / Math.max(1e-9, gamma.a[hi] - gamma.a[lo]);
    gp[0] = lerp(gamma.x[lo], gamma.x[hi], f); gp[1] = lerp(gamma.y[lo], gamma.y[hi], f);
    return gp;
  }

  function ropeAtRest() {
    ballGeom();
    var n = Math.floor((L.freeRest - 1e-6) / SEGU) + 1, k, g;
    L.rn = n; L.rr = L.freeRest - (n - 1) * SEGU; L.free = L.freeRest;
    for (k = 0; k < n; k++) { g = gammaAt(L.freeRest - k * SEGU); L.rx[k] = G.lx + g[0]; L.ry[k] = G.ly + g[1]; }
  }
  function formedLeft() {
    L.mode = 'idle'; L.formT = FORM_T; L.idx = L.idxTrue = P.n - 1; L.speed = 0;
    L.pos = [0, 0]; L.vel = [0, 0]; L.tug = [0, 0]; L.tugV = [0, 0]; L.u = [UW0[0], UW0[1]]; L.align = 0; L.script = null; L.keyed = false;
    L.q = solveQ(L.idx, UW0[0], UW0[1]);
    ropeAtRest();
    L.cue = calm ? 0 : 1;
    keys();
  }
  function startLeft() {
    L.mode = 'form'; L.formT = 0; L.mark = 0; L.idx = L.idxTrue = 0; L.speed = 0; L.rn = 0; L.free = L.freeRest;
    L.pos = [0, 0]; L.vel = [0, 0]; L.tug = [0, 0]; L.tugV = [0, 0]; L.u = [UW0[0], UW0[1]]; L.align = 0; L.script = null; L.keyed = false; L.cue = 0;
    L.freeForm = L.freeRest + P.sFull;
    L.q = solveQ(0, UW0[0], UW0[1]);
    keys();
  }

  /* point i of the thread on the cloth comes no farther than len from point j */
  function tow(i, j, len) {
    var dx = L.rx[i] - L.rx[j], dy = L.ry[i] - L.ry[j], d = Math.sqrt(dx * dx + dy * dy);
    if (d <= len) return false;
    var k = len / d;
    L.rx[i] = L.rx[j] + dx * k; L.ry[i] = L.ry[j] + dy * k;
    return true;
  }
  /* yarn does not fold flat on itself: point i stays a little way off the point two before it */
  function unkink(i, j, via) {
    var dx = L.rx[i] - L.rx[j], dy = L.ry[i] - L.ry[j], d = Math.sqrt(dx * dx + dy * dy);
    if (d >= KINK) return;
    if (d < 1e-5) { dx = -(L.ry[via] - L.ry[j]); dy = L.rx[via] - L.rx[j]; d = Math.sqrt(dx * dx + dy * dy) || 1; }
    L.rx[i] = L.rx[j] + dx / d * KINK; L.ry[i] = L.ry[j] + dy / d * KINK;
    tow(i, via, SEGU);
  }
  function setIdxFromFree() { L.idx = L.idxTrue = idxOfS(sTotal - BR - L.free); }

  /* the free end is taken to (tx, ty); the rest follows; thread comes off the ball when it runs out */
  function ropeDrag(tx, ty) {
    var n = L.rn, i, d, dx, dy, pay, room, k;
    L.rx[0] = tx; L.ry[0] = ty;
    for (i = 1; i < n; i++) {
      if (!tow(i, i - 1, SEGU)) break;
      if (i > 1) unkink(i, i - 2, i - 1);
    }
    dx = G.lx - L.rx[n - 1]; dy = G.ly - L.ry[n - 1]; d = Math.sqrt(dx * dx + dy * dy);
    pay = d - L.rr;
    if (pay <= 0) { L.pay = 0; return; }
    room = FREE_MAX - L.free;
    if (pay > room) {                                 // no more to give: the end stops short
      pay = Math.max(0, room);
      L.rr += pay; L.free += pay;
      ropeFollow();
    } else { L.rr = d; L.free += pay; }
    L.pay = pay;
    while (L.rr > SEGU && L.rn < ROPE_CAP - 2) {
      n = L.rn;
      dx = G.lx - L.rx[n - 1]; dy = G.ly - L.ry[n - 1]; d = Math.sqrt(dx * dx + dy * dy) || 1;
      k = SEGU / d;
      L.rx[n] = L.rx[n - 1] + dx * k; L.ry[n] = L.ry[n - 1] + dy * k;
      L.rn = n + 1; L.rr -= SEGU;
    }
    setIdxFromFree();
  }
  /* the thread follows the place where it reaches the cloth */
  function ropeFollow() {
    var n = L.rn, i, dx, dy, d, k;
    if (!n) return;
    dx = L.rx[n - 1] - G.lx; dy = L.ry[n - 1] - G.ly; d = Math.sqrt(dx * dx + dy * dy);
    if (d > L.rr) { k = L.rr / d; L.rx[n - 1] = G.lx + dx * k; L.ry[n - 1] = G.ly + dy * k; }
    else return;
    for (i = n - 2; i >= 0; i--) if (!tow(i, i + 1, SEGU)) break;
  }
  /* the ball takes back a length of thread */
  function ropeReel(dl) {
    dl = Math.min(dl, L.free - L.freeRest);
    if (dl <= 0) return;
    L.free -= dl; L.rr -= dl;
    while (L.rr <= 0 && L.rn > 2) { L.rn--; L.rr += SEGU; }
    if (L.rr < 1e-4) L.rr = 1e-4;
    ropeFollow();
    setIdxFromFree();
  }
  function pullDir(dt) {
    var k = Math.max(0, L.rn - 1 - Math.round(1.2 / SEGU));
    var dx = (L.rx[k] - G.bx) / LANDX, dy = (L.ry[k] - G.by) / LANDY, d = Math.hypot(dx, dy);
    if (d < 0.12) return;
    var a = 1 - Math.exp(-dt / 0.07), x = lerp(L.u[0], dx / d, a), y = lerp(L.u[1], dy / d, a), l = Math.hypot(x, y) || 1;
    L.u[0] = x / l; L.u[1] = y / l;
  }

  function grabEnd() { L.mode = 'end'; L.align = 1; L.script = null; L.pay = 0; }
  function dropEnd() { if (L.mode === 'end') { L.mode = 'reel'; L.script = null; L.keyed = false; keys(); } }
  function rollBall(dx, dy) {
    var nx = clamp(L.pos[0] + dx, L.b.x0, L.b.x1), ny = clamp(L.pos[1] + dy, L.b.y0, L.b.y1);
    dx = nx - L.pos[0]; dy = ny - L.pos[1];
    var d = Math.hypot(dx, dy);
    if (d < 1e-6) return 0;
    L.pos[0] = nx; L.pos[1] = ny;
    L.q = qNorm(qMul(qAxis(-dy / d, dx / d, 0, d / Math.max(0.3, G.rv)), L.q));   // the face toward us moves with the hand
    return d;
  }

  function stepLeft(dt) {
    var busy = false, u, g, idxT, sp, tq, v, out, k, d, ax, ay;
    if (L.mode === 'form') {
      L.formT += dt;
      u = clamp(L.formT / FORM_T, 0, 1);
      g = 1 - Math.pow(1 - Math.pow(u, 1.4), 4);
      idxT = g * (P.n - 1);
      sp = (idxT - L.idxTrue) / STEPS / Math.max(dt, 1e-4);      // turns a second
      L.idxTrue = idxT; L.speed = sp;
      L.idx = idxT;
      if (sp > 5 && u < 1) {                                      // too fast to follow: show it turn by turn
        while (L.mark + 1 < P.marks.length && P.marks[L.mark + 1] <= idxT) L.mark++;
        if (P.marks.length && P.marks[L.mark] <= idxT) L.idx = P.marks[L.mark];
      }
      L.freeForm = L.freeRest + (P.sFull - sOfIdx(idxT));
      tq = solveQ(L.idx, UW0[0], UW0[1]);
      L.q = qSlerp(L.q, tq, 1 - Math.exp(-dt / 0.09));
      if (u >= 1) formedLeft();
      needL = true;
      return true;
    }
    ballGeom();
    if (L.script) {
      var sc = L.script;
      sc.at = Math.min(sc.to, sc.at + sc.speed * dt);
      scriptPoint(sc, sc.at);
      L.tx = sc.px; L.ty = sc.py;
      busy = true;
    }
    L.pay = 0;
    if (L.mode === 'end') {
      ropeDrag(clamp(L.tx, L.b.ex0, L.b.ex1), clamp(L.ty, L.b.ey0, L.b.ey1));
      L.align = 1; busy = true;
    } else if (L.mode === 'reel') {
      out = L.free - L.freeRest;
      if (out > 1e-4) { ropeReel((1.8 + 2.6 * out) * dt); L.align = 1; busy = true; }
      else { L.mode = 'idle'; keys(); }
    } else if (L.mode === 'idle') {
      v = Math.hypot(L.vel[0], L.vel[1]);
      if (v > 0.02) {                                            // it rolls on a little after the hand lets it go
        if (rollBall(L.vel[0] * dt, L.vel[1] * dt) === 0) L.vel = [0, 0];
        k = Math.exp(-dt / 0.22); L.vel[0] *= k; L.vel[1] *= k;
        ballGeom(); ropeFollow(); busy = true;
      }
    }
    /* the ball leans a little toward the pull, and comes back */
    k = Math.min(0.07, L.pay / Math.max(dt, 1e-4) * 0.006);
    ax = L.u[0] * LANDX; ay = L.u[1] * LANDY; d = Math.hypot(ax, ay) || 1;
    ax = ax / d * k; ay = ay / d * k * 0.6;
    L.tugV[0] += ((ax - L.tug[0]) * 190 - L.tugV[0] * 22) * dt; L.tugV[1] += ((ay - L.tug[1]) * 190 - L.tugV[1] * 22) * dt;
    L.tug[0] += L.tugV[0] * dt; L.tug[1] += L.tugV[1] * dt;
    if (Math.abs(L.tug[0]) + Math.abs(L.tug[1]) + (Math.abs(L.tugV[0]) + Math.abs(L.tugV[1])) * 0.05 > 2e-4) busy = true;
    else { L.tug[0] = L.tug[1] = L.tugV[0] = L.tugV[1] = 0; }
    /* the whole ball turns to give the thread */
    if (L.align > 0.01) {
      pullDir(dt);
      tq = solveQ(L.idx, L.u[0], L.u[1]);
      L.q = qSlerp(L.q, tq, 1 - Math.exp(-dt / 0.055));
      if (L.mode === 'idle') { if (1 - Math.abs(qDot(L.q, tq)) < 2e-7) { L.q = tq; L.align = 0; } }
      busy = true;
    }
    if (L.cue > 0 && L.mode === 'idle') { L.cue = Math.max(0, L.cue - dt / 2.2); busy = busy || L.cue > 0; needL = true; }
    if (busy) needL = true;
    return busy;
  }

  /* ---- drawing the wound ball ---- */
  var WMAX = KT * STEPS + 8;
  var SX = new Float32Array(WMAX), SY = new Float32Array(WMAX), SZ = new Float32Array(WMAX);
  var SPR = 1.14;
  var shadeCv = (function () {
    var n = 192, c = document.createElement('canvas'); c.width = c.height = n;
    var g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data, x, y, i, u, v, r2, r, k;
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      u = ((x + 0.5) / n * 2 - 1) * SPR; v = ((y + 0.5) / n * 2 - 1) * SPR; r2 = u * u + v * v;
      if (r2 < 1) k = lightOn([u, v, Math.sqrt(1 - r2)]);
      else { r = Math.sqrt(r2); k = lightOn([u / r, v / r, 0]); }
      i = (y * n + x) * 4; d[i] = 26; d[i + 1] = 17; d[i + 2] = 12; d[i + 3] = 255 * clamp(1 - k, 0, 1);
    }
    g.putImageData(im, 0, 0);
    return c;
  })();
  var HAIRS = (function () {
    var r = rng(99), a = [], i, v;
    for (i = 0; i < 1100; i++) { v = norm3([gauss(r), gauss(r), gauss(r)]); a.push(v[0], v[1], v[2], r(), r(), Math.floor(r() * PAL.length)); }
    return a;
  })();
  var ballCv = document.createElement('canvas'), ballG = ballCv.getContext('2d');

  /* The ball is only yarn. The turns are laid in the order they were wound, so the newest lie on top,
     and each older one is a little deeper in shadow. Only the side toward us is drawn. */
  function drawBall(g, cx, cy, Rp, w, idx, m) {
    var j1 = Math.floor(idx), fr = idx - j1;
    if (j1 >= P.n - 1) { j1 = P.n - 1; fr = 0; }
    var j0 = Math.max(0, j1 - KT * STEPS), n = 0, j, x, y, z, i, a, b, a0, key, age, dk, c, turn;
    var PX = P.X, PY = P.Y, PZ = P.Z, KEY = P.KEY;
    for (j = j0; j <= j1; j++, n++) {
      x = PX[j]; y = PY[j]; z = PZ[j];
      SX[n] = cx + Rp * (m[0] * x + m[1] * y + m[2] * z); SY[n] = cy + Rp * (m[3] * x + m[4] * y + m[5] * z); SZ[n] = m[6] * x + m[7] * y + m[8] * z;
    }
    if (fr > 1e-4) {
      x = lerp(PX[j1], PX[j1 + 1], fr); y = lerp(PY[j1], PY[j1 + 1], fr); z = lerp(PZ[j1], PZ[j1 + 1], fr);
      SX[n] = cx + Rp * (m[0] * x + m[1] * y + m[2] * z); SY[n] = cy + Rp * (m[3] * x + m[4] * y + m[5] * z); SZ[n] = m[6] * x + m[7] * y + m[8] * z;
      n++;
    }
    var last = n - 1, edge = Math.max(1, w * 0.145), segPx = Rp * DTH;
    if (Rp > w * 0.8) { g.fillStyle = css(DEEP); g.beginPath(); g.arc(cx, cy, Math.max(0.5, Rp - w * 0.2), 0, TAU); g.fill(); }
    g.lineJoin = 'round';
    var dx, dy, dl, nx, ny, off, i0, i1, pass, tx, ty, f, k, mx, my, hw, sl;
    a = 0;
    while (a < last) {
      if (SZ[a] <= RIM || SZ[a + 1] <= RIM) { a++; continue; }
      key = KEY[Math.min(j0 + a, P.n - 1)]; b = a + 1;
      while (b < last && SZ[b + 1] > RIM && KEY[Math.min(j0 + b, P.n - 1)] === key && b - a < 18) b++;
      age = (last - a) / STEPS; dk = 1 - Math.exp(-age / AGE);
      turn = Math.floor((j0 + a) / STEPS);
      c = mix(mul(colOfKey(key), 0.94 + 0.1 * hash(turn * 13 + 5)), DEEP, dk);
      g.lineCap = 'butt';
      g.strokeStyle = css(mul(c, 0.47)); g.lineWidth = w + edge;
      g.beginPath(); g.moveTo(SX[a], SY[a]);
      for (i = a + 1; i <= b; i++) g.lineTo(SX[i], SY[i]);
      g.stroke();
      a0 = (a > 0 && SZ[a - 1] > RIM) ? a - 1 : a;
      g.strokeStyle = css(c); g.lineWidth = w;
      g.beginPath(); g.moveTo(SX[a0], SY[a0]);
      for (i = a0 + 1; i <= b; i++) g.lineTo(SX[i], SY[i]);
      g.stroke();
      if (age < FULLT) {
        g.lineCap = 'round';
        g.strokeStyle = css(mix(c, CREAM, 0.3)); g.lineWidth = w * 0.26;
        g.beginPath();
        for (i = a0; i <= b; i++) {
          i0 = i > 0 ? i - 1 : i; i1 = i < last ? i + 1 : i;
          dx = SX[i1] - SX[i0]; dy = SY[i1] - SY[i0]; dl = Math.sqrt(dx * dx + dy * dy) || 1;
          nx = -dy / dl; ny = dx / dl;
          off = w * 0.24 * clamp((nx * LX + ny * LY) * 2.5, -1, 1);
          if (i === a0) g.moveTo(SX[i] + nx * off, SY[i] + ny * off); else g.lineTo(SX[i] + nx * off, SY[i] + ny * off);
        }
        g.stroke();
        g.lineCap = 'butt';
        for (pass = 0; pass < 2; pass++) {
          g.lineWidth = pass === 0 ? w * 0.15 : w * 0.18;
          g.strokeStyle = pass === 0 ? css(mul(c, 0.55), 0.82) : css(mix(c, CREAM, 0.3), 0.43);
          g.beginPath();
          for (i = a0; i < b; i++) {
            dx = SX[i + 1] - SX[i]; dy = SY[i + 1] - SY[i]; dl = Math.sqrt(dx * dx + dy * dy);
            f = Math.min(1, dl / segPx);
            if (f < 0.22 || dl < 0.6) continue;
            tx = dx / dl; ty = dy / dl;
            for (k = 0; k < 2; k++) {
              mx = SX[i] + dx * (k * 0.5 + 0.25); my = SY[i] + dy * (k * 0.5 + 0.25);
              hw = w * 0.44; sl = w * 0.34 * f;
              if (pass === 1) { mx += tx * w * 0.4 * f; my += ty * w * 0.4 * f; hw *= 0.7; sl *= 0.7; }
              g.moveTo(mx - ty * hw - tx * sl, my + tx * hw - ty * sl);
              g.lineTo(mx + ty * hw + tx * sl, my - tx * hw + ty * sl);
            }
          }
          g.stroke();
        }
      }
      a = b;
    }
    /* light and shade over the whole ball */
    var rs = (Rp + w * 0.5) * SPR;
    g.globalCompositeOperation = 'source-atop';
    g.drawImage(shadeCv, cx - rs, cy - rs, rs * 2, rs * 2);
    g.globalCompositeOperation = 'source-over';
    /* stray fibres standing out at the edge */
    if (Rp > w * 2) {
      g.lineCap = 'round'; g.lineWidth = Math.max(0.55, w * 0.06);
      var hs = w / 11;
      for (i = 0; i < HAIRS.length; i += 6) {
        x = HAIRS[i]; y = HAIRS[i + 1]; z = HAIRS[i + 2];
        var zz = m[6] * x + m[7] * y + m[8] * z;
        if (zz > 0.17 || zz < -0.17) continue;
        var hx = m[0] * x + m[1] * y + m[2] * z, hy = m[3] * x + m[4] * y + m[5] * z, hl = Math.hypot(hx, hy) || 1;
        hx /= hl; hy /= hl;
        var r0 = Rp + w * 0.3, r1 = r0 + (1.5 + HAIRS[i + 3] * 4) * hs, sk = (HAIRS[i + 4] - 0.5) * 3.4 * hs;
        g.strokeStyle = css(mix(mul(PAL[HAIRS[i + 5]], 0.7), CREAM, 0.3), 0.5);
        g.beginPath(); g.moveTo(cx + hx * r0, cy + hy * r0); g.lineTo(cx + hx * r1 - hy * sk, cy + hy * r1 + hx * sk); g.stroke();
      }
    }
  }

  var TXa = new Float32Array(ROPE_CAP + 40), TYa = new Float32Array(ROPE_CAP + 40), TSa = new Float64Array(ROPE_CAP + 40);
  var NBR = 12;
  function threadCol(i) {
    var s = TSa[i], span = L.mode === 'form' ? L.speed * TAU * G.rv / 60 * 1.5 : 0, k, c, a;
    if (span < 0.3) return mul(colOfKey(keyAt(s)), 0.97);
    c = [0, 0, 0];                                    // moving fast, its colours run together
    for (k = 0; k < 6; k++) { a = colOfKey(keyAt(s + span * (k + 0.5) / 6)); c[0] += a[0] / 6; c[1] += a[1] / 6; c[2] += a[2] / 6; }
    return mul(mix(c, MEAN, clamp((span - PERIOD * 0.5) / PERIOD, 0, 1)), 0.97);
  }

  function drawLeft() {
    var g = ctxL, U = L.U, w = wPx, i, k, n, t, u;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    ballGeom();
    var Cx = L.hx + G.cx * U, Cy = L.hy + G.cy * U, Rp = G.rv * U;
    var Dx = Cx + G.dx * Rp, Dy = Cy + G.dy * Rp, Lx = L.hx + G.lx * U, Ly = L.hy + G.ly * U;
    var forming = L.mode === 'form', sHead = sOfIdx(L.idx), shown = 0, endSeen = true;

    /* the thread on the cloth, from where it reaches the cloth out to its end */
    n = NBR + 1;
    if (forming) {
      shown = Math.min(L.freeForm, gamma.len); endSeen = L.freeForm <= gamma.len;
      var cnt = Math.floor(shown / SEGU), r0 = shown - cnt * SEGU, gq;
      for (k = 0; k <= cnt && n < ROPE_CAP; k++, n++) {
        gq = gammaAt(r0 + k * SEGU);
        TXa[n] = Lx + gq[0] * U; TYa[n] = Ly + gq[1] * U; TSa[n] = sHead + BR + r0 + k * SEGU;
      }
    } else {
      for (k = L.rn - 1; k >= 0; k--, n++) { TXa[n] = L.hx + L.rx[k] * U; TYa[n] = L.hy + L.ry[k] * U; TSa[n] = sTotal - k * SEGU; }
    }
    var last = n - 1;
    /* and from the ball down to the cloth */
    var j = Math.min(last, NBR + 3), ox = TXa[j] - Lx, oy = TYa[j] - Ly, ol = Math.hypot(ox, oy) || 1;
    ox /= ol; oy /= ol;
    var reach = Math.hypot(Lx - Dx, Ly - Dy);
    var c1x = Dx + G.tx * reach * 0.45, c1y = Dy + G.ty * reach * 0.45;
    var c2x = Lx - ox * reach * 0.22, c2y = Ly - oy * reach * 0.22 - reach * 0.16;
    for (i = 0; i <= NBR; i++) {
      t = i / NBR; u = 1 - t;
      TXa[i] = u * u * u * Dx + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * Lx;
      TYa[i] = u * u * u * Dy + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * Ly;
      TSa[i] = sHead + BR * t;
    }

    softShadow(g, Cx + Rp * 0.12, Cy + Rp * 0.93, Rp * 1.3, Rp * 0.45, 0.667);
    if (Rp < w * 0.5) return;

    /* a soft light under the thread's end: this is the place to take it */
    if (!forming && !poster) {
      var glow = 0.3 + (L.hover || L.mode === 'end' ? 0.4 : 0) + 0.3 * Math.pow(Math.sin(L.cue * Math.PI * 3), 2) * (L.cue > 0 ? 1 : 0);
      var ex = TXa[last], ey = TYa[last], gr = g.createRadialGradient(ex, ey, 0, ex, ey, w * 3.4);
      gr.addColorStop(0, css(CREAM, (0.85 * glow).toFixed(3))); gr.addColorStop(0.45, css(CREAM, (0.4 * glow).toFixed(3))); gr.addColorStop(1, css(CREAM, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(ex, ey, w * 3.4, 0, TAU); g.fill();
    }

    /* shadows on the cloth */
    lineShadow(g, TXa, TYa, NBR, last, w * 0.5, w * 0.72, w + 5, 0.055);
    lineShadow(g, TXa, TYa, NBR, last, w * 0.42, w * 0.6, w + 1.5, 0.12);
    lineShadow(g, TXa, TYa, 2, NBR, w * 1.6, w * 1.9, w + 9, 0.035);

    var endCol = threadCol(last);
    var opt = { capB: endSeen, plainB: endSeen ? 3 : 0, seg: 0 };
    if (endSeen && last > 1) {
      var fx = TXa[last] - TXa[last - 1], fy = TYa[last] - TYa[last - 1], fl = Math.hypot(fx, fy) || 1;
      fray(g, TXa[last], TYa[last], fx / fl, fy / fl, w, endCol, 4242);
    }
    strand(g, TXa, TYa, 0, last, w, threadCol, opt);

    /* the ball */
    var pad = w + 12, half = U * 1.02 + pad, size = Math.ceil(half * 2 * dpr);
    if (ballCv.width !== size) { ballCv.width = size; ballCv.height = size; }
    ballG.setTransform(dpr, 0, 0, dpr, 0, 0);
    ballG.clearRect(0, 0, half * 2, half * 2);
    drawBall(ballG, half, half, Rp, w, L.idx, M);
    g.drawImage(ballCv, Cx - half, Cy - half, half * 2, half * 2);

    /* where the thread leaves the ball on the side toward us, it lies over the ball */
    if (G.dz > 0) strand(g, TXa, TYa, 0, Math.min(last, NBR + 2), w, threadCol, { seg: 0 });
  }

  /* ---- a hand for the keys and for the test states: it takes the end along a set path ---- */
  function scriptPoint(sc, a) {
    var i = 1;
    while (i < sc.arc.length - 1 && sc.arc[i] < a) i++;
    var f = (a - sc.arc[i - 1]) / Math.max(1e-9, sc.arc[i] - sc.arc[i - 1]);
    sc.px = lerp(sc.xs[i - 1], sc.xs[i], f); sc.py = lerp(sc.ys[i - 1], sc.ys[i], f);
  }
  function threadScript(frac, seconds) {
    if (L.mode === 'form') return;
    ballGeom();
    var b = L.b, top = b.ey0 + 0.22, x0 = L.rx[0], y0 = L.ry[0];
    var pts = [[x0, y0], [b.ex0 + 0.34, 0.95], [b.ex0 + 0.3, -0.35], [Math.max(b.ex0 + 0.5, -1.25), top + 0.25], [-0.2, top], [0.9, top + 0.02], [Math.min(b.ex1 - 0.3, 2.3), top + 0.34]];
    var xs = [], ys = [], arc = [], i, k, t, p0, p1, p2, p3, x, y, a = 0;
    for (i = 0; i < pts.length - 1; i++) {
      p0 = pts[Math.max(0, i - 1)]; p1 = pts[i]; p2 = pts[i + 1]; p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (k = 0; k < 16; k++) {
        t = k / 16;
        x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t * t + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t * t * t);
        y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t * t + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t * t * t);
        if (xs.length) a += Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]);
        xs.push(x); ys.push(y); arc.push(a);
      }
    }
    grabEnd();
    L.script = { xs: xs, ys: ys, arc: arc, at: 0, to: a * clamp(frac, 0, 1), speed: a * clamp(frac, 0.05, 1) / seconds, px: x0, py: y0 };
    L.tx = x0; L.ty = y0;
  }

  /* =====================================================================
     RIGHT: cut pieces
     ===================================================================== */
  var NP = 18, SEGR = 0.046, FLOOR = 1.02, FSL = 0.3, SAG = 0.22, HMAX = 2.4;
  var HSTEP = 1 / 120, GRAV = 30, DAMP = 0.992;
  var PCOL = [5, 4, 6, 1, 2, 0, 5, 6, 4, 3, 1, 5, 2, 6, 0, 4, 5, 3];
  var Rt = { U: 150, cx: 0, cy: 0, formT: 0, time: 0, acc: 0, gatherAt: 0, forming: true, pieces: [], grabP: null, offx: 0, offy: 0,
             hoverP: null, script: null, keyP: null, cursor: 0, sweep: 0, knocks: 0, b: { x0: -2, x1: 2, y0: -2, y1: 2 } };

  function floorAt(z) { return FLOOR + FSL * z; }

  /* a loose end hanging off the piece, bent down by its own weight until the cloth stops it */
  function dangle(p, i0, dir, cnt, slack, m) {
    var x = p.x, y = p.y, z = p.z, j = i0 - dir * 2, dx = 0, dy = 1, dl, k, l;
    if (m >= 3) { dx = x[i0] - x[j]; dy = y[i0] - y[j]; dl = Math.hypot(dx, dy); if (dl < 1e-6) { dx = 0; dy = 1; } else { dx /= dl; dy /= dl; } }
    var px = x[i0], py = y[i0], zz = z[i0], fl = floorAt(zz), id;
    for (k = 1; k <= cnt; k++) {
      dy += 0.12 * (1 + slack);
      l = Math.hypot(dx, dy);
      px += dx / l * SEGR; py = Math.min(py + dy / l * SEGR, fl);
      id = i0 + dir * k; x[id] = px; y[id] = py; z[id] = zz;
    }
  }
  /* Where a piece sits: round its own circle, wobbling in and out, wandering off its plane, sagging,
     and as it gives way, moving toward where it would lie flat on the cloth. m points are wound on so far. */
  function pose(p, slack, collapse, m) {
    var x = p.x, y = p.y, z = p.z, a = p.leadN, i, th, r, off, c, s, X, Y, Z, sy, fx, fz, pz;
    for (i = 0; i < m; i++) {
      th = p.phi0 + i * SEGR;
      r = (1 + 0.30 * (noise(p.seed, i * SEGR * 0.82) - 0.55)) * (1 + 0.22 * slack);
      off = 0.24 * (noise(p.seed + 50, i * SEGR * 0.68) - 0.5) * (1 + slack);
      c = Math.cos(th); s = Math.sin(th);
      X = r * (p.u[0] * c + p.v[0] * s) + p.n[0] * off;
      Y = r * (p.u[1] * c + p.v[1] * s) + p.n[1] * off;
      Z = r * (p.u[2] * c + p.v[2] * s) + p.n[2] * off;
      sy = Y + slack * SAG;
      fx = X * 1.15 + 0.3 * (noise(p.seed + 90, i * SEGR * 1.37) - 0.5);
      fz = Z * 1.15 + 0.3 * (noise(p.seed + 140, i * SEGR * 1.37) - 0.5);
      pz = lerp(Z, fz, collapse);
      x[a + i] = lerp(X, fx, collapse);
      y[a + i] = Math.min(lerp(sy, floorAt(fz), collapse), floorAt(pz));
      z[a + i] = pz;
    }
    if (m < 1) { p.nn = 0; return; }
    dangle(p, a, -1, p.leadN, slack, m);
    dangle(p, a + m - 1, 1, p.tailN, slack, m);
    p.nn = a + m + p.tailN;
  }
  function makePieces() {
    var r = rng(2126), k, p, n, u, N, i, j;
    Rt.pieces = [];
    for (k = 0; k < NP; k++) {
      n = norm3([gauss(r), gauss(r), gauss(r)]);
      u = norm3(orth([gauss(r), gauss(r), gauss(r)], n));
      p = { id: k, n: n, u: u, v: cross(n, u), phi0: r() * TAU, seed: Math.floor(r() * 1000), col: PAL[PCOL[k % PCOL.length]] };
      p.count = Math.round((0.55 + 0.75 * r()) * TAU / SEGR);
      p.leadN = Math.round((30 + 60 * r()) / 205 / SEGR); p.tailN = Math.round((40 + 70 * r()) / 205 / SEGR);
      p.slackHome = 0.05 + 0.5 * r(); p.collapseHome = 0.4 * p.slackHome;
      if (k === 4 || k === 10) { p.slackHome = 1; p.collapseHome = 1; p.count = Math.round(p.count * 0.8); }   // two lie on the cloth
      if (k === 13) { p.slackHome = 0.8; p.collapseHome = 0.62; }                                              // one is on its way down
      N = p.N = p.leadN + p.count + p.tailN;
      p.x = new Float32Array(N); p.y = new Float32Array(N); p.z = new Float32Array(N);
      p.ox = new Float32Array(N); p.oy = new Float32Array(N); p.oz = new Float32Array(N);
      p.hx = new Float32Array(N); p.hy = new Float32Array(N); p.hz = new Float32Array(N);
      p.gx0 = new Float32Array(N); p.gy0 = new Float32Array(N); p.gz0 = new Float32Array(N);
      p.sx = new Float32Array(N); p.sy = new Float32Array(N); p.free = new Uint8Array(N);
      pose(p, p.slackHome, p.collapseHome, p.count);
      p.hx.set(p.x); p.hy.set(p.y); p.hz.set(p.z);
      p.t0 = 0.12 + k * (4.3 / NP);
      p.state = 'wait'; p.shown = 0; p.st = 0; p.nn = 0; p.grab = -1; p.gx = 0; p.gy = 0; p.gz = 0; p.quiet = 0; p.freeN = 0;
      p.drop = 0; p.dropV = 0; p.dropTo = 0; p.out = false; p.gave = null; p.gt = 0; p.swept = 0; p.near = [];
      Rt.pieces.push(p);
    }
    /* which pieces lie nearest each one */
    for (i = 0; i < NP; i++) {
      var a = Rt.pieces[i], near = [];
      for (j = 0; j < NP; j++) {
        if (j === i) continue;
        var b = Rt.pieces[j], best = 1e9, ia, ib, d;
        if (b.collapseHome > 0.9) continue;
        for (ia = 0; ia < a.N; ia += 6) for (ib = 0; ib < b.N; ib += 6) {
          d = Math.abs(a.hx[ia] - b.hx[ib]) + Math.abs(a.hy[ia] - b.hy[ib]) + Math.abs(a.hz[ia] - b.hz[ib]);
          if (d < best && b.hy[ib] < a.hy[ia] + 0.2) best = d;
        }
        near.push([best, j]);
      }
      near.sort(function (p1, p2) { return p1[0] - p2[0]; });
      a.near = near.slice(0, 3).map(function (e) { return e[1]; });
    }
  }
  function homePiece(p) {
    p.x.set(p.hx); p.y.set(p.hy); p.z.set(p.hz);
    p.nn = p.N; p.shown = p.count; p.state = 'home'; p.grab = -1; p.free.fill(0); p.freeN = 0; p.quiet = 0;
    if (p.out) {                                      // it is back: the ones that settled when it left come up again
      p.out = false;
      if (p.gave) { p.gave.forEach(function (e) { Rt.pieces[e[0]].dropTo -= e[1]; }); p.gave = null; }
    }
    applyDrop(p);
  }
  function applyDrop(p) {
    if (p.state !== 'home' || p.collapseHome > 0.9) return;
    var i, y, hy = p.hy, hz = p.hz, yy = p.y, d = p.drop;
    for (i = 0; i < p.N; i++) { y = hy[i] + d; yy[i] = Math.min(y, floorAt(hz[i])); }
  }
  function formedRight() {
    Rt.forming = false; Rt.formT = FORM_T + 2; Rt.gatherAt = 0; Rt.grabP = null; Rt.script = null; Rt.keyP = null; Rt.hoverP = null;
    Rt.pieces.forEach(function (p) { p.drop = p.dropV = p.dropTo = 0; p.out = false; p.gave = null; homePiece(p); });
    keys();
  }
  function startRight() {
    Rt.forming = true; Rt.formT = 0; Rt.gatherAt = 0; Rt.grabP = null; Rt.script = null; Rt.keyP = null; Rt.hoverP = null;
    Rt.pieces.forEach(function (p) {
      p.state = 'wait'; p.shown = 0; p.st = 0; p.nn = 0; p.grab = -1; p.free.fill(0); p.freeN = 0;
      p.drop = p.dropV = p.dropTo = 0; p.out = false; p.gave = null;
    });
    keys();
  }

  function freeNode(p, i) { if (!p.free[i]) { p.free[i] = 1; p.freeN++; p.ox[i] = p.x[i]; p.oy[i] = p.y[i]; p.oz[i] = p.z[i]; } }
  function leftHome(p) {
    /* the whole piece has come away: at most the nearest ones settle a little */
    if (p.out || p.collapseHome > 0.9) { p.out = true; return; }
    p.out = true; p.gave = [];
    p.near.forEach(function (j, k) {
      var q = Rt.pieces[j], amt = (0.022 - k * 0.005) * (0.7 + 0.6 * hash(p.id * 31 + j));
      q.dropTo += amt; p.gave.push([j, amt]);
    });
  }
  /* point i is drawn along by point j; a point still lying in the ball comes away only when the yarn runs out */
  function towR(p, i, j) {
    var dx = p.x[i] - p.x[j], dy = p.y[i] - p.y[j], dz = p.z[i] - p.z[j], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!p.free[i]) { if (d > SEGR * 1.04) freeNode(p, i); else return false; }
    if (d <= SEGR) return false;
    var k = SEGR / d;
    p.x[i] = p.x[j] + dx * k; p.y[i] = p.y[j] + dy * k; p.z[i] = p.z[j] + dz * k;
    return true;
  }
  function simPiece(p) {
    var n = p.nn, x = p.x, y = p.y, z = p.z, ox = p.ox, oy = p.oy, oz = p.oz, fr = p.free, gI = p.grab;
    var i, it, vx, vy, vz, l, fy, mv = 0, dx, dy, dz, d, wa, wb, s, lim = 0.2, g2 = GRAV * HSTEP * HSTEP, min2 = SEGR * 1.25;
    for (i = 0; i < n; i++) {
      if (!fr[i] || i === gI) continue;
      vx = (x[i] - ox[i]) * DAMP; vy = (y[i] - oy[i]) * DAMP; vz = (z[i] - oz[i]) * DAMP;
      l = Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
      if (l > lim) { l = lim / l; vx *= l; vy *= l; vz *= l; }
      ox[i] = x[i]; oy[i] = y[i]; oz[i] = z[i];
      x[i] += vx; y[i] += vy + g2; z[i] += vz;
    }
    if (gI >= 0) {
      ox[gI] = x[gI]; oy[gI] = y[gI]; oz[gI] = z[gI];
      x[gI] = p.gx; y[gI] = p.gy; z[gI] = p.gz;
      for (i = gI + 1; i < n; i++) if (!towR(p, i, i - 1)) break;
      for (i = gI - 1; i >= 0; i--) if (!towR(p, i, i + 1)) break;
    }
    for (it = 0; it < 4; it++) {
      for (s = 0; s < 2; s++) {
        for (i = s ? n - 2 : 0; s ? i >= 0 : i < n - 1; i += s ? -1 : 1) {
          wa = fr[i] && i !== gI ? 1 : 0; wb = fr[i + 1] && i + 1 !== gI ? 1 : 0;
          if (!wa && !wb) continue;
          dx = x[i + 1] - x[i]; dy = y[i + 1] - y[i]; dz = z[i + 1] - z[i]; d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d < 1e-7) continue;
          d = (d - SEGR) / d / (wa + wb);
          if (wa) { x[i] += dx * d; y[i] += dy * d; z[i] += dz * d; }
          if (wb) { x[i + 1] -= dx * d; y[i + 1] -= dy * d; z[i + 1] -= dz * d; }
        }
      }
      for (i = 0; i < n - 2; i++) {                    // it does not fold flat on itself
        wa = fr[i] && i !== gI ? 1 : 0; wb = fr[i + 2] && i + 2 !== gI ? 1 : 0;
        if (!wa && !wb) continue;
        dx = x[i + 2] - x[i]; dy = y[i + 2] - y[i]; dz = z[i + 2] - z[i]; d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d >= min2 || d < 1e-7) continue;
        d = (d - min2) / d / (wa + wb);
        if (wa) { x[i] += dx * d; y[i] += dy * d; z[i] += dz * d; }
        if (wb) { x[i + 2] -= dx * d; y[i + 2] -= dy * d; z[i + 2] -= dz * d; }
      }
      for (i = 0; i < n; i++) {                        // the cloth stops it, and it does not slide on linen
        if (!fr[i] || i === gI) continue;
        fy = floorAt(z[i]);
        if (y[i] > fy) { y[i] = fy; oy[i] = fy; ox[i] = x[i] - (x[i] - ox[i]) * 0.3; oz[i] = z[i] - (z[i] - oz[i]) * 0.3; }
      }
    }
    for (i = 0; i < n; i += 3) {
      if (!fr[i]) continue;
      d = Math.abs(x[i] - ox[i]) + Math.abs(y[i] - oy[i]) + Math.abs(z[i] - oz[i]);
      if (d > mv) mv = d;
    }
    if (p.freeN >= p.nn && !p.out) leftHome(p);
    if (gI < 0 && mv < 6e-4) { if (++p.quiet > 60) p.state = 'rest'; } else p.quiet = 0;
  }
  function wake(p) {
    if (p.state === 'home' || p.state === 'rest') {
      if (p.state === 'home') { for (var i = 0; i < p.N; i++) { p.ox[i] = p.x[i]; p.oy[i] = p.y[i]; p.oz[i] = p.z[i]; } }
      p.state = 'loose'; p.quiet = 0;
    }
  }
  function grabPiece(p, i, px, py) {
    wake(p);
    if (p.state !== 'loose') return false;
    var k;
    for (k = Math.max(0, i - 1); k <= Math.min(p.nn - 1, i + 1); k++) freeNode(p, k);
    p.grab = i; p.gx = p.x[i]; p.gy = p.y[i]; p.gz = p.z[i];
    Rt.grabP = p; Rt.offx = p.x[i] - px; Rt.offy = p.y[i] - py;
    return true;
  }
  function dragPiece(px, py) {
    var p = Rt.grabP;
    if (!p) return;
    var x = clamp(px + Rt.offx, Rt.b.x0, Rt.b.x1), y = clamp(py + Rt.offy, Rt.b.y0, Rt.b.y1), z = p.gz, fl = floorAt(z);
    if (y > fl) z = (y - FLOOR) / FSL;                 // down on the cloth it slides toward us
    else if (fl - y > HMAX) z = (y + HMAX - FLOOR) / FSL;   // lifted no higher than this
    p.gx = x; p.gy = y; p.gz = z;
  }
  function dropPiece() {
    var p = Rt.grabP;
    if (p) { p.grab = -1; p.quiet = 0; }
    Rt.grabP = null; Rt.script = null; Rt.keyP = null;
    keys();
  }
  /* a hand passing across the ball knocks a piece loose */
  function knock(p, vx, vy) {
    if (p.state !== 'home' && p.state !== 'rest' && p.state !== 'loose') return;
    if (p === Rt.grabP) return;
    wake(p);
    var r = rng(p.id * 977 + (++Rt.knocks) * 131), i, n = p.nn, cxm = 0, cym = 0;
    for (i = 0; i < n; i++) { freeNode(p, i); cxm += p.x[i] / n; cym += p.y[i] / n; }
    var sp = Math.hypot(vx, vy) || 1, kk = Math.min(9, sp) / sp;
    var bx = vx * kk * 0.5 + (r() - 0.5) * 2.6, by = vy * kk * 0.35 - 1.4 - r() * 2.8, bz = (r() - 0.5) * 3.2, spin = (r() - 0.5) * 3;
    for (i = 0; i < n; i++) {
      p.ox[i] = p.x[i] - (bx - spin * (p.y[i] - cym)) * HSTEP;
      p.oy[i] = p.y[i] - (by + spin * (p.x[i] - cxm)) * HSTEP;
      p.oz[i] = p.z[i] - bz * HSTEP;
    }
    p.quiet = 0;
    Rt.gatherAt = Rt.time + (calm ? 1.6 : 2.6);
  }
  function sweepSeg(x0, y0, x1, y1, vx, vy, id) {
    var dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy, reach = 0.085, hit = false;
    Rt.pieces.forEach(function (p) {
      if (p.swept === id || (p.state !== 'home' && p.state !== 'rest' && p.state !== 'loose') || p === Rt.grabP) return;
      var i, t, ex, ey;
      for (i = 0; i < p.nn; i += 2) {
        t = l2 > 1e-9 ? clamp(((p.x[i] - x0) * dx + (p.y[i] - y0) * dy) / l2, 0, 1) : 0;
        ex = p.x[i] - (x0 + dx * t); ey = p.y[i] - (y0 + dy * t);
        if (ex * ex + ey * ey < reach * reach) { p.swept = id; knock(p, vx, vy); hit = true; return; }
      }
    });
    return hit;
  }
  function startGather() {
    var k = 0;
    Rt.pieces.forEach(function (p) {
      if (p.state !== 'loose' && p.state !== 'rest') return;
      p.gx0.set(p.x); p.gy0.set(p.y); p.gz0.set(p.z);
      p.state = 'gather'; p.gt = -(k++) * 0.09; p.grab = -1;
    });
  }

  function stepRight(dt) {
    var busy = false, any = false, i, k, e, p, n, u, steps;
    Rt.time += dt;
    if (Rt.forming) { Rt.formT += dt; busy = true; }
    if (Rt.script) {
      var sc = Rt.script;
      sc.at = Math.min(1, sc.at + dt / sc.dur);
      e = sc.at * sc.at * (3 - 2 * sc.at);
      dragPiece(lerp(sc.x0, sc.x1, e) - Rt.offx, lerp(sc.y0, sc.y1, e) - Rt.offy);
      busy = true;
    }
    Rt.acc = Math.min(Rt.acc + dt, 6 * HSTEP);
    steps = Math.floor(Rt.acc / HSTEP); Rt.acc -= steps * HSTEP;
    for (i = 0; i < Rt.pieces.length; i++) {
      p = Rt.pieces[i];
      switch (p.state) {
        case 'wait':
          any = true;
          if (Rt.formT >= p.t0) p.state = 'wind';
          break;
        case 'wind':
          any = true;
          p.shown = Math.min(p.count, p.shown + 205 * dt);
          pose(p, 0, 0, Math.floor(p.shown));
          if (p.shown >= p.count) { p.state = 'settle'; p.st = 0; }
          needR = true;
          break;
        case 'settle':
          any = true;
          p.st = Math.min(1, p.st + dt / (p.collapseHome > 0.9 ? 0.8 : 0.95));
          e = p.st * p.st * (3 - 2 * p.st);
          pose(p, p.slackHome * e, p.collapseHome > 0.9 ? p.st * p.st : p.collapseHome * e, p.count);
          if (p.st >= 1) homePiece(p);
          needR = true;
          break;
        case 'home':
          if (Math.abs(p.drop - p.dropTo) > 1e-5 || Math.abs(p.dropV) > 1e-4) {
            p.dropV += ((p.dropTo - p.drop) * 130 - p.dropV * 10) * dt;
            p.drop += p.dropV * dt;
            if (Math.abs(p.drop - p.dropTo) < 2e-5 && Math.abs(p.dropV) < 2e-4) { p.drop = p.dropTo; p.dropV = 0; }
            applyDrop(p); busy = true; needR = true;
          }
          break;
        case 'loose':
          for (k = 0; k < steps && p.state === 'loose'; k++) simPiece(p);
          busy = true; needR = true;
          break;
        case 'gather':
          p.gt += dt / (calm ? 0.8 : 1.5);
          n = p.N;
          for (k = 0; k < n; k++) {
            u = clamp(p.gt * 1.3 - 0.3 * k / n, 0, 1); e = u * u * (3 - 2 * u);
            p.x[k] = lerp(p.gx0[k], p.hx[k], e);
            p.y[k] = lerp(p.gy0[k], p.hy[k], e) - Math.sin(Math.PI * e) * 0.22;
            p.z[k] = lerp(p.gz0[k], p.hz[k], e);
          }
          if (p.gt >= 1) homePiece(p);
          busy = true; needR = true;
          break;
      }
    }
    if (Rt.forming && !any) { Rt.forming = false; keys(); }
    if (Rt.gatherAt > 0) {
      busy = true;
      if (Rt.time >= Rt.gatherAt && !Rt.grabP && !Rt.sweep) { Rt.gatherAt = 0; startGather(); }
    }
    return busy;
  }

  /* ---- drawing the pieces ---- */
  var SH_TOP = [6, 14, 26, 45, 80, 9999], SH_SOFT = [1, 3, 6, 10.5, 18, 30];
  function pieceShade(p, i, side) {
    if (p.free[i]) return 0.92 - 0.1 * smooth(0, 1.6, p.z[i] * -1);
    var x = p.x[i], y = p.y[i], z = p.z[i], l = Math.sqrt(x * x + y * y + z * z) || 1, q = [x / l, y / l, z / l], k = lightOn(q);
    if (side < 0) k = lerp(k, 0.8 * lightOn([-q[0], -q[1], -q[2]]), smooth(0, 0.4, -q[2]));   // the far side, seen from inside the hollow
    var lying = p.state === 'home' ? p.collapseHome : p.state === 'settle' ? (p.collapseHome > 0.9 ? p.st * p.st : p.collapseHome * p.st) : 0;
    return lerp(k, 0.92, lying);
  }
  /* 0 lying on the cloth, 1 the far side of the ball, 2 the near side, 3 loose in the air */
  function nodeClass(p, i) {
    if (p.free[i]) return (p.state === 'rest' && p.y[i] > floorAt(p.z[i]) - 0.03) ? 0 : 3;
    if (p.y[i] > floorAt(p.z[i]) - 0.012 && (p.collapseHome > 0.9)) return 0;
    return p.z[i] > 0 ? 2 : 1;
  }
  function pieceShadow(g, p, U, w) {
    var n = p.nn, i, b, band = -1, start = -1, h, k, sc = U / 205, layer, a, e;
    if (n < 2) return;
    var X = p.sx, Y = p.sy, cx = Rt.cx, cy = Rt.cy, tall = p.state === 'home' || p.state === 'wind' || p.state === 'settle' ? 5 : 6;
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (i = 0; i <= n; i++) {
      b = -1;
      if (i < n) {
        h = (floorAt(p.z[i]) - p.y[i]) * U / sc;
        for (k = 0; k < tall; k++) if (h < SH_TOP[k]) { b = k; break; }
      }
      if (b === band) continue;
      if (band >= 0) {
        a = start; e = Math.min(n - 1, i);
        if (e > a) {
          var soft = SH_SOFT[band] * sc, peak = 0.42 * w / (w + 2 * soft);
          var wide = [w + 3.2 * soft, w + 1.9 * soft, 0.9 * w + 0.7 * soft], part = [0.25, 0.33, 0.42];
          for (layer = 0; layer < 3; layer++) {
            g.lineWidth = wide[layer]; g.strokeStyle = css(SHADOW, (peak * part[layer]).toFixed(4));
            g.beginPath();
            for (k = a; k <= e; k++) {
              var fl = cy + floorAt(p.z[k]) * U, hh = fl - Y[k], px = X[k] + 0.12 * hh + 1.5 * sc, py = fl - 0.07 * hh + 2 * sc;
              if (k === a) g.moveTo(px, py); else g.lineTo(px, py);
            }
            g.stroke();
          }
        }
      }
      start = Math.max(0, i - 1); band = b;
    }
  }
  function drawRight() {
    var g = ctxR, U = Rt.U, w = wPx, cx = Rt.cx, cy = Rt.cy, i, k, p, n, pi, cls;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    var up = 0;
    for (pi = 0; pi < Rt.pieces.length; pi++) {
      p = Rt.pieces[pi]; n = p.nn;
      for (i = 0; i < n; i++) { p.sx[i] = cx + p.x[i] * U; p.sy[i] = cy + p.y[i] * U; }
      if (p.state === 'home' || p.state === 'settle' || p.state === 'wind') up += (p.count ? Math.min(1, p.shown / p.count) : 0) * (1 - p.collapseHome * (p.state === 'wind' ? 0 : 1));
    }
    /* a loose ball lets the light through, so its shadow is faint, and fainter with fewer pieces up */
    softShadow(g, cx + U * 0.12, cy + U * 0.98, U * 1.3, U * 0.45, 0.353 * Math.min(1, up / 7));
    for (pi = 0; pi < Rt.pieces.length; pi++) pieceShadow(g, Rt.pieces[pi], U, w);

    for (cls = 0; cls < 4; cls++) {
      for (pi = 0; pi < Rt.pieces.length; pi++) {
        p = Rt.pieces[pi]; n = p.nn;
        if (n < 2) continue;
        if (cls === 3 && (p === Rt.grabP || p === Rt.hoverP) && !poster) {   // a soft light on the piece in hand
          g.lineCap = 'round'; g.lineJoin = 'round';
          for (k = 0; k < 2; k++) {
            g.lineWidth = w + (k ? 5 : 11); g.strokeStyle = css(CREAM, k ? 0.3 : 0.2);
            g.beginPath(); g.moveTo(p.sx[0], p.sy[0]);
            for (i = 1; i < n; i++) g.lineTo(p.sx[i], p.sy[i]);
            g.stroke();
          }
        }
        var a = 0, b, c0, side;
        while (a < n - 1) {
          c0 = nodeClass(p, a); b = a + 1;
          while (b < n - 1 && nodeClass(p, b) === c0) b++;
          if (c0 === cls) {
            side = cls === 1 ? -1 : 1;
            var colFn = (function (pp, sd) { return function (ii) { return mul(pp.col, pieceShade(pp, ii, sd)); }; })(p, side);
            if (a === 0) { fray(g, p.sx[0], p.sy[0], norm2x(p.sx[0] - p.sx[1], p.sy[0] - p.sy[1]), n2y, w, colFn(0), p.id * 97 + 3); }
            if (b === n - 1) { fray(g, p.sx[b], p.sy[b], norm2x(p.sx[b] - p.sx[b - 1], p.sy[b] - p.sy[b - 1]), n2y, w, colFn(b), p.id * 97 + 11); }
            strand(g, p.sx, p.sy, a, b, w, colFn, { capA: a === 0, capB: b === n - 1, plainA: a === 0 ? 3 : 0, plainB: b === n - 1 ? 3 : 0, seg: SEGR * U });
          }
          a = b;
        }
      }
    }
  }
  var n2y = 0;
  function norm2x(dx, dy) { var l = Math.hypot(dx, dy) || 1; n2y = dy / l; return dx / l; }

  /* ---- a hand for the keys and for the test states ---- */
  function frontNode(p) {
    var best = -1, bz = -9, i;
    for (i = p.leadN; i < p.leadN + p.count; i++) if (Math.abs(p.x[i]) < 0.75 && Math.abs(p.y[i]) < 0.75 && p.z[i] > bz) { bz = p.z[i]; best = i; }
    if (best < 0) best = p.leadN + (p.count >> 1);
    return best;
  }
  function pieceScript(p, out, seconds) {
    if (Rt.grabP) dropPiece();
    var i = frontNode(p);
    if (!grabPiece(p, i, p.x[i], p.y[i])) return false;
    var x1 = clamp(1.85, Rt.b.x0 + 0.1, Rt.b.x1 - 0.12), y1 = clamp(-0.3, Rt.b.y0 + 0.1, Rt.b.y1 - 0.1);
    Rt.script = { x0: p.x[i], y0: p.y[i], x1: lerp(p.x[i], x1, out), y1: lerp(p.y[i], y1, out), at: 0, dur: seconds };
    return true;
  }

  /* =====================================================================
     the page: sizes, the clock, hands and keys
     ===================================================================== */
  function layout() {
    var sr = stage.getBoundingClientRect();
    if (sr.width < 20 || sr.height < 20) return;
    W = sr.width; H = sr.height;
    var a = spA.getBoundingClientRect(), b = spB.getBoundingClientRect();
    var R = Math.min(a.width * 0.30, a.height * 0.38), gap = Math.max(8, R * 0.45), base;       // room under the balls: the loose pieces lie out on the cloth below the ball and must not cover the words
    if (poster) { R = a.height * 0.27; gap = a.height * 0.2; }
    dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
    [cvL, cvR].forEach(function (c) {
      var w = Math.round(W * dpr), h = Math.round(H * dpr);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    });
    wPx = WN * R;
    base = a.top - sr.top + a.height - gap;
    L.U = R; L.hx = a.left - sr.left + a.width * (poster ? 0.52 : 0.56); L.hy = base - R;
    L.b.x0 = (a.left - sr.left + R + 6 - L.hx) / R; L.b.x1 = (a.right - sr.left - R - 6 - L.hx) / R;
    L.b.y0 = Math.min(0, (a.top - sr.top + R + 4 - L.hy) / R); L.b.y1 = (gap - 3) / R;
    L.b.ex0 = (8 - L.hx) / R; L.b.ex1 = (W - 8 - L.hx) / R; L.b.ey0 = (8 - L.hy) / R; L.b.ey1 = (H - 8 - L.hy) / R;
    base = b.top - sr.top + b.height - gap;
    Rt.U = R * 0.95; Rt.cx = b.left - sr.left + b.width * (poster ? 0.5 : 0.5); Rt.cy = base - FLOOR * Rt.U;
    Rt.b.x0 = (8 - Rt.cx) / Rt.U; Rt.b.x1 = (W - 8 - Rt.cx) / Rt.U; Rt.b.y0 = (8 - Rt.cy) / Rt.U; Rt.b.y1 = (H - 8 - Rt.cy) / Rt.U;
    buildGamma();
    needL = needR = true;
  }

  var running = false, lastT = 0, slow = 0;
  function step(dt) { var a = stepLeft(dt), b = stepRight(dt); return a || b; }
  function frame(now) {
    if (document.hidden) { running = false; return; }
    var dt = lastT ? Math.min(0.05, Math.max(0.001, (now - lastT) / 1000)) : 1 / 60;
    lastT = now;
    var busy = step(dt), t0 = performance.now();
    if (needL) { needL = false; drawLeft(); }
    if (needR) { needR = false; drawRight(); }
    /* if drawing is too heavy for this machine, draw fewer pixels */
    if (performance.now() - t0 > 24) { if (++slow > 24 && quality > 0.5) { quality = Math.max(0.5, quality - 0.25); slow = 0; layout(); } }
    else if (slow > 0) slow--;
    if (busy || needL || needR) requestAnimationFrame(frame); else { running = false; lastT = 0; }
  }
  function kick() { if (!running && !document.hidden && !frozen) { running = true; lastT = 0; requestAnimationFrame(frame); } }
  var frozen = false;

  function keys() {
    if (!btnPull) return;
    btnPull.disabled = L.mode === 'form';
    btnDrop.disabled = !(L.mode === 'end' && L.keyed);
    btnPiece.disabled = Rt.forming;
    btnPieceDrop.disabled = !Rt.keyP;
  }
  function windAgain() {
    frozen = false;
    if (calm) { formedLeft(); formedRight(); } else { startLeft(); startRight(); }
    needL = needR = true; kick();
  }

  /* ---- the hand ---- */
  var drag = null, sweepId = 0;
  function toStage(e) { var r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function hitPiece(x, y, rad) {
    var ux = (x - Rt.cx) / Rt.U, uy = (y - Rt.cy) / Rt.U, r = rad / Rt.U, best = null, bs = 1e9;
    Rt.pieces.forEach(function (p) {
      if (p.state !== 'home' && p.state !== 'rest' && p.state !== 'loose') return;
      var i, dx, dy, d, s;
      for (i = 0; i < p.nn; i++) {
        dx = p.x[i] - ux; dy = p.y[i] - uy; d = Math.sqrt(dx * dx + dy * dy);
        if (d > r) continue;
        s = d - nodeClass(p, i) * r * 0.5 - (p.z[i] > 0 ? 0.15 * r : 0);       // the one on top wins
        if (s < bs) { bs = s; best = { p: p, i: i }; }
      }
    });
    return best;
  }
  function hitAny(x, y, touch) {
    var U = L.U, k, dx, dy, r = wPx / 2 + (touch ? 22 : 9), h;
    if (L.mode !== 'form' && L.rn > 0) {
      for (k = 0; k < Math.min(L.rn, 7); k++) {
        dx = L.hx + L.rx[k] * U - x; dy = L.hy + L.ry[k] * U - y;
        if (dx * dx + dy * dy < (r + 5) * (r + 5)) return { kind: 'end' };
      }
    }
    h = hitPiece(x, y, r);
    if (h) return { kind: 'piece', p: h.p, i: h.i };
    if (L.mode !== 'form') {
      ballGeom();
      dx = L.hx + G.cx * U - x; dy = L.hy + G.cy * U - y;
      if (dx * dx + dy * dy < G.rv * U * G.rv * U) return { kind: 'ball' };
    }
    dx = Rt.cx - x; dy = Rt.cy - y;
    if (!Rt.forming && dx * dx + dy * dy < 1.3 * Rt.U * 1.3 * Rt.U) return { kind: 'sweep' };
    return null;
  }
  function onDown(e) {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target && e.target.closest && e.target.closest('button, a')) return;
    var p = toStage(e), touch = e.pointerType !== 'mouse', h = hitAny(p.x, p.y, touch);
    if (!h) { if (Rt.forming) return; h = { kind: 'sweep', far: true }; }
    frozen = false;
    drag = { id: e.pointerId, kind: h.kind, x: p.x, y: p.y, t: e.timeStamp, far: !!h.far };
    if (h.kind === 'end') {
      grabEnd(); L.keyed = false;
      drag.ox = L.rx[0] - (p.x - L.hx) / L.U; drag.oy = L.ry[0] - (p.y - L.hy) / L.U;
      L.tx = L.rx[0]; L.ty = L.ry[0];
    } else if (h.kind === 'ball') {
      if (L.mode === 'end' || L.mode === 'reel') { L.mode = 'idle'; }
      L.mode = 'ball'; L.script = null; L.keyed = false; L.vel = [0, 0]; L.align = 0;
    } else if (h.kind === 'piece') {
      if (Rt.grabP) dropPiece();
      if (!grabPiece(h.p, h.i, (p.x - Rt.cx) / Rt.U, (p.y - Rt.cy) / Rt.U)) { drag = null; return; }
      Rt.hoverP = null;
    } else { Rt.sweep = ++sweepId; }
    if (!drag.far) { e.preventDefault(); }
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    stage.style.cursor = h.kind === 'sweep' ? '' : 'grabbing';
    keys(); needL = needR = true; kick();
  }
  function onMove(e) {
    var p = toStage(e), h, dt, dx, dy;
    if (!drag) {
      if (e.pointerType !== 'mouse') return;
      h = hitAny(p.x, p.y, false);
      stage.style.cursor = h && h.kind !== 'sweep' ? 'grab' : '';
      var he = !!(h && h.kind === 'end'), hp2 = h && h.kind === 'piece' ? h.p : null;
      if (he !== L.hover) { L.hover = he; needL = true; kick(); }
      if (hp2 !== Rt.hoverP) { Rt.hoverP = hp2; needR = true; kick(); }
      return;
    }
    if (e.pointerId !== drag.id) return;
    dt = Math.max(0.004, (e.timeStamp - drag.t) / 1000); dx = p.x - drag.x; dy = p.y - drag.y;
    if (drag.kind === 'end') { L.tx = (p.x - L.hx) / L.U + drag.ox; L.ty = (p.y - L.hy) / L.U + drag.oy; }
    else if (drag.kind === 'ball') {
      ballGeom();
      if (rollBall(dx / L.U, dy / L.U) > 0) { ballGeom(); ropeFollow(); }
      L.vel = [lerp(L.vel[0], dx / L.U / dt, 0.5), lerp(L.vel[1], dy / L.U / dt, 0.5)];
      needL = true;
    } else if (drag.kind === 'piece') dragPiece((p.x - Rt.cx) / Rt.U, (p.y - Rt.cy) / Rt.U);
    else if (!Rt.forming) {
      var vx = dx / Rt.U / dt, vy = dy / Rt.U / dt;
      if (Math.hypot(vx, vy) > 1.6) sweepSeg((drag.x - Rt.cx) / Rt.U, (drag.y - Rt.cy) / Rt.U, (p.x - Rt.cx) / Rt.U, (p.y - Rt.cy) / Rt.U, vx, vy, Rt.sweep);
    }
    drag.x = p.x; drag.y = p.y; drag.t = e.timeStamp;
    kick();
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.kind === 'end') dropEnd();
    else if (drag.kind === 'ball') { L.mode = L.free > L.freeRest + 1e-3 ? 'reel' : 'idle'; var v = Math.hypot(L.vel[0], L.vel[1]); if (v > 7) { L.vel[0] *= 7 / v; L.vel[1] *= 7 / v; } if (e.timeStamp - drag.t > 90) L.vel = [0, 0]; }
    else if (drag.kind === 'piece') dropPiece();
    else Rt.sweep = 0;
    drag = null;
    stage.style.cursor = '';
    keys(); needL = needR = true; kick();
  }
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('pointerleave', function (e) {
    if (drag || e.pointerType !== 'mouse') return;
    if (L.hover) { L.hover = false; needL = true; kick(); }
    if (Rt.hoverP) { Rt.hoverP = null; needR = true; kick(); }
  });
  /* a finger on the yarn moves the yarn; a finger on bare cloth still scrolls the page */
  stage.addEventListener('touchstart', function (e) {
    if (e.target && e.target.closest && e.target.closest('button, a')) return;
    var t = e.changedTouches[0], r = stage.getBoundingClientRect();
    if (hitAny(t.clientX - r.left, t.clientY - r.top, true) && e.cancelable) e.preventDefault();
  }, { passive: false });

  if (btnPull) {
    btnPull.addEventListener('click', function () {
      if (L.mode === 'form') return;
      if (drag && (drag.kind === 'end' || drag.kind === 'ball')) return;
      threadScript(0.72, calm ? 0.9 : 1.9); L.keyed = true; keys(); frozen = false; kick();
    });
    btnDrop.addEventListener('click', function () { dropEnd(); btnPull.focus(); frozen = false; kick(); });
    btnPiece.addEventListener('click', function () {
      if (Rt.forming || (drag && drag.kind === 'piece')) return;
      var k, p = null;
      for (k = 0; k < NP; k++) { var c = Rt.pieces[(Rt.cursor + k) % NP]; if (c.state === 'home' && c.collapseHome < 0.9) { p = c; Rt.cursor = (Rt.cursor + k + 1) % NP; break; } }
      if (!p) for (k = 0; k < NP; k++) { var c2 = Rt.pieces[(Rt.cursor + k) % NP]; if (c2.state === 'rest' || c2.state === 'home') { p = c2; Rt.cursor = (Rt.cursor + k + 1) % NP; break; } }
      if (p && pieceScript(p, 1, calm ? 0.7 : 1.3)) { Rt.keyP = p; keys(); needR = true; frozen = false; kick(); }
    });
    btnPieceDrop.addEventListener('click', function () { dropPiece(); btnPiece.focus(); needR = true; frozen = false; kick(); });
    btnAgain.addEventListener('click', windAgain);
  }

  document.addEventListener('visibilitychange', function () { if (!document.hidden) { lastT = 0; kick(); } });
  if (window.ResizeObserver) new ResizeObserver(function () { layout(); if (frozen) { drawLeft(); drawRight(); } else kick(); }).observe(stage);
  else window.addEventListener('resize', function () { layout(); kick(); });

  /* ---------- start ---------- */
  layCloth();
  makePieces();
  layout();

  /* States for looking at the piece without a hand, from the address:
     #t=formed  #t=2.5 (seconds into forming)  #pull=0.6 [&let=1]  #piece=12&out=0.7 [&drop=1]  #scatter=1 [&at=0.8]
     #poster=1 (the picture alone)  #rm=1 (as with reduced motion)  #probe=1 (drawing times)  &live=1 (keep moving) */
  function run(seconds) { var n = Math.round(seconds * 60), i; for (i = 0; i < n; i++) step(1 / 60); }
  var staged = hook.t !== undefined || hook.pull !== undefined || hook.piece !== undefined || hook.scatter !== undefined || poster;
  if (staged) {
    var tt = hook.t === undefined || hook.t === 'formed' ? -1 : parseFloat(hook.t);
    if (tt >= 0 && isFinite(tt)) { startLeft(); startRight(); run(tt); }
    else {
      formedLeft(); formedRight(); L.cue = 0;
      if (hook.pull !== undefined) {
        threadScript(parseFloat(hook.pull) || 0, 1.6); L.keyed = true;
        run(1.9);
        if (hook.let === '1') { dropEnd(); run(parseFloat(hook.at) || 4); }
      }
      if (hook.piece !== undefined) {
        var pc = Rt.pieces[(parseInt(hook.piece, 10) || 0) % NP];
        if (pieceScript(pc, hook.out === undefined ? 0.7 : parseFloat(hook.out), 1.1)) { Rt.keyP = pc; run(1.5); }
        if (hook.drop === '1') { dropPiece(); run(parseFloat(hook.at) || 3); }
      }
      if (hook.scatter !== undefined) {
        var k2, x0 = -1.45, y0 = 0.25, x1, y1; Rt.sweep = ++sweepId;
        for (k2 = 1; k2 <= 10; k2++) { x1 = -1.45 + 2.9 * k2 / 10; y1 = 0.25 - 0.5 * k2 / 10; sweepSeg(x0, y0, x1, y1, 14, -2.4, Rt.sweep); x0 = x1; y0 = y1; run(1 / 60); }
        Rt.sweep = 0;
        run(hook.at === undefined ? 0.8 : parseFloat(hook.at));
      }
    }
    keys();
    needL = needR = false; drawLeft(); drawRight();
    if (hook.live === '1') kick(); else frozen = true;       // it stays as staged until a hand or a key touches it
  } else if (calm) { formedLeft(); formedRight(); L.cue = 0; drawLeft(); drawRight(); }
  else { startLeft(); startRight(); kick(); }

  if (hook.probe === '1') {
    var el = document.createElement('div'); el.className = 'probe';
    var t0 = performance.now(), i3;
    for (i3 = 0; i3 < 6; i3++) drawLeft();
    var tl = (performance.now() - t0) / 6; t0 = performance.now();
    for (i3 = 0; i3 < 6; i3++) drawRight();
    var tr = (performance.now() - t0) / 6;
    el.textContent = 'thread ' + tl.toFixed(1) + ' ms  pieces ' + tr.toFixed(1) + ' ms  dpr ' + dpr + '  ' + Math.round(W) + 'x' + Math.round(H) + '  path ' + P.n + ' rope ' + L.rn + ' free ' + L.free.toFixed(2);
    document.body.appendChild(el);
  }
})();
