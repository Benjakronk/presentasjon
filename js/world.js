/* Filmens virkemidler – world.js (eier: miljo)
 * Prosedyrisk miljø i animasjonsfilm-stil: plassen foran skolebygget, alléen, rommet bak døra,
 * lysstudio, kulisser og himmel. Se ART.md §4 og kontrakten i §6.4.
 *
 *   FilmWorld.build(T, look, scene, opts) → W
 *
 * Klassisk skript uten avhengigheter ved lasting. Three.js kommer inn som T, bildestilen som look
 * (FilmLook-instans, §6.2). Alle materialer lages med look.mat, all geometri registreres via look.geo
 * (eller look.rounded), alle teksturer tegnes med look.canvasTex.
 *
 * Koordinater: meter, Y opp. Fasaden står i z = −9 og er speilsymmetrisk om x = 0.
 * Lag: 0 verden, 3 bare kamerabildet (tak, himling, himmel, skyer, stjerner, støv).
 */
(function () {
  'use strict';

  var FilmWorld = { VERSION: 1 };

  /* =====================================================================
   * Rene hjelpere (uten Three)
   * ===================================================================== */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  /* frøstyrt tilfeldighet (mulberry32) – samme frø gir samme verden hver gang */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash3(x, y, z, s) {
    var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1440662683) ^ Math.imul(s | 0, 1013904223);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }
  /* glatt verdistøy i 3D, 0..1 */
  function noise3(x, y, z, s) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    var xf = x - xi, yf = y - yi, zf = z - zi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    function L(a, b, t) { return a + (b - a) * t; }
    return L(
      L(L(hash3(xi, yi, zi, s), hash3(xi + 1, yi, zi, s), u), L(hash3(xi, yi + 1, zi, s), hash3(xi + 1, yi + 1, zi, s), u), v),
      L(L(hash3(xi, yi, zi + 1, s), hash3(xi + 1, yi, zi + 1, s), u), L(hash3(xi, yi + 1, zi + 1, s), hash3(xi + 1, yi + 1, zi + 1, s), u), v),
      w);
  }

  /* --- farger for canvas (sRGB) --- */
  function hexRgb(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbHsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2;
    if (mx !== mn) {
      var d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = (g - b) / d + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }
  function hslRgb(h, s, l) {
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
    if (s === 0) return [l * 255, l * 255, l * 255];
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [f(p, q, h + 1 / 3) * 255, f(p, q, h) * 255, f(p, q, h - 1 / 3) * 255];
  }
  /* varier lyshet (dl, absolutt 0..1) og metning (ds) – returnerer css-streng */
  function vary(hex, dl, ds, a) {
    var hsl = rgbHsl(hexRgb(hex)), c = hslRgb(hsl[0], clamp(hsl[1] + (ds || 0), 0, 1), clamp(hsl[2] + dl, 0, 1));
    return (a == null ? 'rgb(' : 'rgba(') + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + (a == null ? ')' : ',' + a + ')');
  }
  function rrect(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  /* myk flekk som går sømløst over kantene (for fliselagte teksturer) */
  function blot(g, w, h, x, y, r, col) {
    for (var ox = -1; ox <= 1; ox++) for (var oy = -1; oy <= 1; oy++) {
      var cx = x + ox * w, cy = y + oy * h;
      if (cx + r < 0 || cx - r > w || cy + r < 0 || cy - r > h) continue;
      var gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
  /* =====================================================================
   * Høydeflater, normalkart og teksturer regnet piksel for piksel
   * ===================================================================== */
  /* sømløs verdistøy: specs = [[ruter i x, ruter i y, styrke], …] → Float32Array rundt 0 */
  function tileNoise(w, h, specs, seed) {
    var out = new Float32Array(w * h), R = rng(seed);
    for (var s = 0; s < specs.length; s++) {
      var px = specs[s][0], py = specs[s][1], am = specs[s][2], L = new Float32Array(px * py), i, x, y;
      for (i = 0; i < L.length; i++) L[i] = (R() * 2 - 1) * am;
      var x0 = new Uint16Array(w), x1 = new Uint16Array(w), fx = new Float32Array(w);
      for (x = 0; x < w; x++) { var gx = x / w * px, xi = Math.floor(gx), f = gx - xi; x0[x] = xi % px; x1[x] = (xi + 1) % px; fx[x] = f * f * (3 - 2 * f); }
      for (y = 0; y < h; y++) {
        var gy = y / h * py, yi = Math.floor(gy), g = gy - yi; g = g * g * (3 - 2 * g);
        var r0 = (yi % py) * px, r1 = ((yi + 1) % py) * px, o = y * w;
        for (x = 0; x < w; x++) {
          var a = L[r0 + x0[x]], b = L[r1 + x0[x]];
          a += (L[r0 + x1[x]] - a) * fx[x]; b += (L[r1 + x1[x]] - b) * fx[x];
          out[o + x] += a + (b - a) * g;
        }
      }
    }
    return out;
  }
  /* høydeflate (sømløs, Float32Array w × h) → tegnefunksjon for normalkart. k = høydeforskjell → helning */
  function drawNormal(H, k) {
    return function (g, w, h) {
      var im = g.createImageData(w, h), d = im.data, o = 0;
      for (var y = 0; y < h; y++) {
        var up = ((y + h - 1) % h) * w, dn = ((y + 1) % h) * w, ro = y * w;
        for (var x = 0; x < w; x++) {
          var nx = (H[ro + (x ? x - 1 : w - 1)] - H[ro + (x < w - 1 ? x + 1 : 0)]) * k, ny = (H[dn + x] - H[up + x]) * k;
          var l = 127 / Math.sqrt(nx * nx + ny * ny + 1);
          d[o] = 128 + nx * l; d[o + 1] = 128 + ny * l; d[o + 2] = 128 + l; d[o + 3] = 255; o += 4;
        }
      }
      g.putImageData(im, 0, 0);
    };
  }
  /* Brostein: puteformede steiner i forband. Gir farge (alfa 1 = stein, 0,5 = fuge) og høyde. */
  function makeCobble(w, rows, cols, joint, seed) {
    var R = rng(seed), H = new Float32Array(w * w), px = new Uint8ClampedArray(w * w * 4), rh = w / rows;
    var NM = 255, wob = tileNoise(256, 256, [[16, 16, 1]], seed + 1), fine = tileNoise(256, 256, [[50, 50, 0.9]], seed + 2), wm = w - 1;   // w er en toerpotens
    var J = hexRgb(joint), i, x, y;
    for (y = 0; y < w; y++) for (x = 0; x < w; x++) { i = y * w + x; var f0 = fine[(y & NM) * 256 + (x & NM)], jf = 1 + f0 * 0.22, i4 = i * 4; px[i4] = J[0] * jf; px[i4 + 1] = J[1] * jf; px[i4 + 2] = J[2] * jf; px[i4 + 3] = 128; H[i] = f0 * 0.05; }
    for (var r = 0; r < rows; r++) {
      var x0 = R() * w, end = x0 + w;
      while (x0 < end - 1) {
        var sw = rh * (0.95 + R() * 0.6); if (end - x0 - sw < rh * 0.7) sw = end - x0;
        var c = hexRgb(cols[(R() * cols.length) | 0]), br = 1 + (R() - 0.5) * 0.2, top = 0.8 + R() * 0.2, tu = (R() - 0.5) * 0.22, tv = (R() - 0.5) * 0.22;
        var hw = sw / 2 - rh * 0.03, hh = rh / 2 - rh * 0.03, cx = x0 + sw / 2, cy = (r + 0.5) * rh + (R() - 0.5) * rh * 0.05, xa = Math.floor(x0), xb = Math.ceil(x0 + sw);
        for (y = Math.floor(cy - hh); y <= cy + hh; y++) {
          var v = (y + 0.5 - cy) / hh, yy = (y & wm) * w, ny = (y & NM) * 256, v4 = v * v * v * v; if (v < -1 || v > 1) continue;
          for (x = xa; x < xb; x++) {
            var u = (x + 0.5 - cx) / hw, uu = u * u; if (uu > 1) continue;
            var k = yy + (x & wm), nk = ny + (x & NM), wo = wob[nk], fi = fine[nk], q = uu * uu + v4 + wo * 0.16;   // superellipse med litt håndhugd kant
            if (q >= 1) continue;
            var e = Math.sqrt(1 - q), edge = e > 0.45 ? 1 : e / 0.45;
            H[k] = (e * 0.75 + 0.25 * edge) * top + tu * u * edge + tv * v * edge + fi * 0.035;
            var sh = br * (0.62 + 0.38 * e) * (1 + fi * 0.09 + wo * 0.07), a = edge;
            k *= 4;
            px[k] = c[0] * sh * a + px[k] * (1 - a); px[k + 1] = c[1] * sh * a + px[k + 1] * (1 - a); px[k + 2] = c[2] * sh * a + px[k + 2] * (1 - a); px[k + 3] = 128 + 127 * a;
          }
        }
        x0 += sw;
      }
    }
    return { H: H, draw: function (g, W) { var im = g.createImageData(W, W); im.data.set(px); g.putImageData(im, 0, 0); } };
  }
  /* Gress sett ovenfra: strå i mange lag */
  function drawGrass(g, w, h) {
    var R = rng(19); g.fillStyle = '#7d8f3c'; g.fillRect(0, 0, w, h);
    var cs = ['#6d8433', '#8fa045', '#a5a94c', '#5e762c', '#97a04a', '#b8ae55'];
    for (var i = 0; i < 90; i++) blot(g, w, h, R() * w, R() * h, 20 + R() * 60, i % 2 ? 'rgba(70,95,30,0.16)' : 'rgba(200,190,90,0.13)');
    g.lineCap = 'round';
    for (i = 0; i < 5200; i++) {
      var x = R() * w, y = R() * h, a = R() * 6.28, l = 5 + R() * 9; g.strokeStyle = vary(cs[(R() * 6) | 0], (R() - 0.5) * 0.12, 0, 0.75); g.lineWidth = 1 + R() * 1.5;
      for (var ox = -1; ox <= 1; ox++) { var xx = x + ox * w; if (xx < -20 || xx > w + 20) continue; g.beginPath(); g.moveTo(xx, y); g.quadraticCurveTo(xx + Math.cos(a) * l * 0.5 + 2, y + Math.sin(a) * l * 0.5, xx + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    }
  }
  /* Plassen for «lav»: samme ringer som geometrien, tegnet flatt (dekker r 5,45) */
  function drawPlaza(stones, joint) {
    return function (g, w) {
      var c = w / 2, s = c / 5.45; g.fillStyle = joint; g.fillRect(0, 0, w, w);
      stones.forEach(function (q) {
        g.beginPath(); g.arc(c, c, q.r1 * s, q.a0, q.a1, false); g.arc(c, c, Math.max(0, q.r0) * s, q.a1, q.a0, true); g.closePath();
        g.fillStyle = q.css; g.fill();
      });
    };
  }
  /* Puss: varm, håndpusset flate; speilsymmetrisk om x = 0. AO under lister og avskallet murstein ett sted på hver side (u 24 m, v 7 m). */
  function drawPlaster(base, seed) {
    return function (g, w, h) {
      var R = rng(seed), hw = w / 2, px = w / 24, i;
      function Y(m) { return h - m / 7 * h; }
      var lg = g.createLinearGradient(0, 0, 0, h);
      lg.addColorStop(0, vary(base, 0.015, 0.02)); lg.addColorStop(0.55, base); lg.addColorStop(1, vary(base, -0.035, -0.03));
      g.fillStyle = lg; g.fillRect(0, 0, hw, h);
      for (i = 0; i < 210; i++) { // brede sjatteringer
        var l = R() < 0.5; blot(g, w * 9, h * 9, R() * hw, R() * h, 12 + R() * 45, l ? 'rgba(255,250,232,' + (0.05 + R() * 0.07) + ')' : 'rgba(196,140,84,' + (0.04 + R() * 0.05) + ')');
      }
      function band(y0, y1, a, down) {
        var a0 = Y(y0), a1 = Y(y1), gr = g.createLinearGradient(0, a0, 0, a1);
        gr.addColorStop(down ? 1 : 0, 'rgba(120,70,40,' + a + ')'); gr.addColorStop(down ? 0 : 1, 'rgba(120,70,40,0)');
        g.fillStyle = gr; g.fillRect(0, Math.min(a0, a1), hw, Math.abs(a1 - a0));
      }
      band(0.6, 1.0, 0.22, false); band(6.05, 6.55, 0.3, true); band(2.75, 2.96, 0.16, true); band(3.1, 3.4, 0.1, false);
      // avskallet puss med murstein (høyt og lavt, aldri i hodehøyde mellom vinduene)
      function chip(xm, ym, rx, ry, sd) {
        var Q = rng(sd), cx = hw + xm * px, cy = Y(ym), n = 15, pts = [], k;
        for (k = 0; k < n; k++) { var an = k / n * 6.283, rr = 0.72 + Q() * 0.4; pts.push([cx + Math.cos(an) * rx * px * rr, cy + Math.sin(an) * ry * h / 7 * rr]); }
        function path(dx, dy) { g.beginPath(); for (var j = 0; j <= n; j++) { var p = pts[j % n], q = pts[(j + 1) % n]; if (!j) g.moveTo((p[0] + q[0]) / 2 + dx, (p[1] + q[1]) / 2 + dy); else g.quadraticCurveTo(p[0] + dx, p[1] + dy, (p[0] + q[0]) / 2 + dx, (p[1] + q[1]) / 2 + dy); } }
        g.save(); path(0, 0); g.clip(); g.fillStyle = '#d9b48e'; g.fillRect(cx - 60, cy - 60, 120, 120);
        var bw = px * 0.24, bh = h / 7 * 0.085;
        for (var row = -9; row < 9; row++) for (var b = -5; b < 5; b++) { g.fillStyle = vary('#c77f5c', (Q() - 0.5) * 0.12); rrect(g, cx + (b + (row & 1) * 0.5) * bw, cy + row * bh, bw - 1.4, bh - 1.4, 1.2); g.fill(); }
        g.restore(); g.save(); path(0, 0); g.clip(); path(-1.2, -1.8); g.lineWidth = 3; g.strokeStyle = 'rgba(90,50,30,0.35)'; g.stroke(); g.restore();
        path(0.8, 1.2); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,248,226,0.8)'; g.stroke();
      }
      chip(-6.25, 5.86, 0.46, 0.2, 9);
      for (i = 0; i < 5000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,245,0.09)' : 'rgba(150,95,50,0.07)'; g.fillRect(R() * hw, R() * h, 1.5, 1.5); }
      g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(g.canvas, 0, 0, hw, h, 0, 0, hw, h); g.restore();
    };
  }
  /* Rom bak vinduene, 2 × 2 varianter. lit = opplyst (brukes som glødkart), ellers dagslysversjon med himmelspeiling. */
  function drawRooms(lit) {
    return function (g, w, h) {
      var cw = w / 2, ch = h / 2, wall = ['#e9b06a', '#d99a6a', '#c9b27a', '#dca45c'];
      for (var v = 0; v < 4; v++) {
        var R = rng(300 + v), i; g.save(); g.translate((v % 2) * cw, (v >> 1) * ch); g.beginPath(); g.rect(0, 0, cw, ch); g.clip();
        var gr = g.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, vary(wall[v], -0.16)); gr.addColorStop(0.5, wall[v]); gr.addColorStop(1, vary(wall[v], -0.2)); g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
        if (v === 0 || v === 3) { // bokhylle
          for (var s = 0; s < 3; s++) { var sy = ch * (0.5 + s * 0.18); g.fillStyle = '#6b3f22'; g.fillRect(cw * 0.42, sy, cw * 0.4, 5); for (i = 0; i < 9; i++) { var bh = 14 + R() * 12; g.fillStyle = ['#b5503a', '#3f7f7a', '#e2c070', '#7a5a86', '#d98a4a'][(R() * 5) | 0]; g.fillRect(cw * 0.43 + i * cw * 0.042, sy - bh, cw * 0.036, bh); } }
        } else { // bilde på veggen og skjenk med plante
          g.fillStyle = '#7a4a2a'; rrect(g, cw * 0.36, ch * 0.4, cw * 0.28, ch * 0.18, 4); g.fill(); g.fillStyle = '#8fc0b8'; g.fillRect(cw * 0.39, ch * 0.42, cw * 0.22, ch * 0.14); g.fillStyle = '#d9b45a'; g.beginPath(); g.arc(cw * 0.55, ch * 0.47, 7, 0, 7); g.fill();
          g.fillStyle = '#5f3a22'; g.fillRect(cw * 0.3, ch * 0.78, cw * 0.44, ch * 0.22);
          for (i = 0; i < 26; i++) { g.fillStyle = vary('#4f8a45', (R() - 0.5) * 0.2); g.beginPath(); g.ellipse(cw * (0.62 + (R() - 0.5) * 0.17), ch * (0.68 + (R() - 0.5) * 0.14), 7, 3.5, R() * 3, 0, 7); g.fill(); }
        }
        // lampe
        var lx = cw * (v % 2 ? 0.34 : 0.62), ly = ch * 0.3; g.strokeStyle = '#4a2f1e'; g.lineWidth = 2; g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, ly); g.stroke();
        var hg = g.createRadialGradient(lx, ly + 8, 2, lx, ly + 8, cw * 0.5); hg.addColorStop(0, 'rgba(255,244,205,0.95)'); hg.addColorStop(0.25, 'rgba(255,225,150,0.5)'); hg.addColorStop(1, 'rgba(255,205,120,0)'); g.fillStyle = hg; g.fillRect(0, 0, cw, ch);
        g.fillStyle = '#fff0c4'; g.beginPath(); g.moveTo(lx - 8, ly - 8); g.lineTo(lx + 8, ly - 8); g.lineTo(lx + 19, ly + 9); g.lineTo(lx - 19, ly + 9); g.closePath(); g.fill();
        // gardiner: folder, samlet med bånd
        for (var sd = 0; sd < 2; sd++) {
          g.save(); if (sd) { g.translate(cw, 0); g.scale(-1, 1); }
          g.beginPath(); g.moveTo(0, 0); g.lineTo(cw * 0.4, 0); g.quadraticCurveTo(cw * 0.36, ch * 0.42, cw * 0.13, ch * 0.62); g.quadraticCurveTo(cw * 0.24, ch * 0.8, cw * 0.22, ch); g.lineTo(0, ch); g.closePath();
          g.fillStyle = lit ? '#ffe9c4' : '#f6ead6'; g.fill(); g.clip();
          for (i = 0; i < 6; i++) { g.strokeStyle = 'rgba(176,120,70,0.3)'; g.lineWidth = 5; g.beginPath(); g.moveTo(cw * (0.05 + i * 0.07), 0); g.quadraticCurveTo(cw * (0.05 + i * 0.06), ch * 0.4, cw * (0.02 + i * 0.02), ch * 0.62); g.quadraticCurveTo(cw * (0.02 + i * 0.04), ch * 0.8, cw * (0.02 + i * 0.04), ch); g.stroke(); }
          g.fillStyle = '#c96a4a'; g.fillRect(0, ch * 0.6, cw * 0.17, 7); g.restore();
        }
        // kappe øverst
        g.fillStyle = lit ? '#ffe0ae' : '#fbf1de'; g.beginPath(); g.moveTo(0, 0); for (i = 0; i <= 6; i++) { g.lineTo(cw * i / 6, ch * 0.1); if (i < 6) g.quadraticCurveTo(cw * (i + 0.5) / 6, ch * 0.17, cw * (i + 1) / 6, ch * 0.1); } g.lineTo(cw, 0); g.closePath(); g.fill();
        if (!lit) { // dagslys: rommet er mørkere enn ute, med himmel og trær speilet i glasset
          g.fillStyle = 'rgba(38,52,74,0.6)'; g.fillRect(0, 0, cw, ch);
          var rf = g.createLinearGradient(0, 0, 0, ch); rf.addColorStop(0, 'rgba(170,214,240,0.5)'); rf.addColorStop(0.55, 'rgba(150,195,225,0.16)'); rf.addColorStop(1, 'rgba(120,160,190,0)'); g.fillStyle = rf; g.fillRect(0, 0, cw, ch);
          g.fillStyle = 'rgba(255,255,255,0.13)'; g.beginPath(); g.moveTo(cw * 0.55, 0); g.lineTo(cw * 0.78, 0); g.lineTo(cw * 0.3, ch); g.lineTo(cw * 0.07, ch); g.closePath(); g.fill();
        } else { g.fillStyle = 'rgba(120,50,10,0.12)'; g.fillRect(0, 0, cw, ch); }
        g.restore();
      }
    };
  }
  /* Tregulv i rommet (mørkt), planker langs v */
  function drawWood(g, w, h) {
    var R = rng(41), n = 6, pw = w / n; g.fillStyle = '#1a110c'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < n; i++) {
      var y = R() * h;
      for (var k = 0; k < 2; k++) { var len = h * (k ? 0.55 : 0.45); g.fillStyle = vary('#4a3021', (R() - 0.5) * 0.07); for (var o = -1; o <= 1; o++) { rrect(g, i * pw + 1.5, y + o * h, pw - 3, len - 3, 3); g.fill(); } y += len; }
      for (var s = 0; s < 7; s++) { g.strokeStyle = 'rgba(20,8,0,0.16)'; g.lineWidth = 1; g.beginPath(); var sx = i * pw + 4 + R() * (pw - 8); g.moveTo(sx, 0); g.bezierCurveTo(sx + 5, h * 0.3, sx - 5, h * 0.6, sx, h); g.stroke(); }
    }
  }
  /* Skyer: 2 × 2 kumulusskyer av mange runde dotter, lyse på solsida og blålilla i bunnen */
  function drawClouds(g, w, h) {
    var cw = w / 2, ch = h / 2;
    for (var v = 0; v < 4; v++) {
      var R = rng(610 + v * 7), i, P = [], cx = (v % 2) * cw, cy = (v >> 1) * ch, base = ch * 0.76, humps = 3 + (v % 3);
      g.save(); g.beginPath(); g.rect(cx, cy, cw, ch); g.clip(); g.translate(cx, cy);
      var hs = []; for (i = 0; i < humps; i++) hs.push([0.2 + 0.6 * (i + 0.5) / humps + (R() - 0.5) * 0.08, 0.3 + R() * 0.42]);
      for (i = 0; i < 150; i++) {
        var u = 0.13 + 0.74 * R(), env = 0.12; hs.forEach(function (q) { var dd = (u - q[0]) / 0.13; env = Math.max(env, q[1] * Math.exp(-dd * dd)); });
        env *= Math.min(1, Math.min(u - 0.06, 0.94 - u) * 6);
        var t = R(); P.push([u * cw, base - t * env * ch * 0.85, ch * (0.055 + 0.085 * (0.4 + env) * (0.6 + R() * 0.7)), t]);
      }
      P.sort(function (a, b) { return a[1] - b[1]; });
      P.forEach(function (p) {
        var r = p[2], lift = clamp((base - p[1]) / (ch * 0.55), 0, 1);
        var gr = g.createRadialGradient(p[0] + r * 0.34, p[1] - r * 0.42, r * 0.05, p[0], p[1], r);
        var a = 'rgba(' + [255, 253, 248].join(','), b = 'rgba(' + [(220 + 32 * lift) | 0, (225 + 24 * lift) | 0, (240 + 9 * lift) | 0].join(','), c = 'rgba(' + [(194 + 48 * lift) | 0, (203 + 42 * lift) | 0, (230 + 17 * lift) | 0].join(',');
        gr.addColorStop(0, a + ',0.95)'); gr.addColorStop(0.45, b + ',0.85)'); gr.addColorStop(0.78, c + ',0.36)'); gr.addColorStop(1, c + ',0)');
        g.fillStyle = gr; g.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
      });
      g.globalCompositeOperation = 'destination-out'; var cut = g.createLinearGradient(0, base - ch * 0.03, 0, base + ch * 0.13); cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = cut; g.fillRect(0, base - ch * 0.03, cw, ch);
      g.restore();
    }
  }
  /* Urskive: varm emalje, tydelige streker (lesbar på 65–85 mm) */
  function drawClock(g, w) {
    var c = w / 2, R0 = w / 2 - 2;
    var gr = g.createRadialGradient(c, c * 0.8, 0, c, c, R0); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(0.8, '#f8eed8'); gr.addColorStop(1, '#e6d3b0');
    g.fillStyle = '#e6d3b0'; g.fillRect(0, 0, w, w); g.fillStyle = gr; g.beginPath(); g.arc(c, c, R0, 0, 7); g.fill();
    g.strokeStyle = '#2b8079'; g.lineWidth = 5; g.beginPath(); g.arc(c, c, R0 * 0.62, 0, 7); g.stroke();
    g.lineCap = 'round';
    for (var i = 0; i < 60; i++) {
      var a = i / 60 * Math.PI * 2, big = i % 5 === 0, q = i % 15 === 0, r1 = R0 * 0.92, r0 = R0 * (q ? 0.7 : big ? 0.76 : 0.875);
      g.strokeStyle = '#2a2523'; g.lineWidth = q ? 20 : big ? 14 : 4; g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); g.stroke();
    }
  }
  /* Månen: kremgul, med myke hav og kratere som har lys og skygge */
  function drawMoon(g, w) {
    var R = rng(77), c = w / 2, i; var bg = g.createRadialGradient(c * 0.85, c * 0.8, 0, c, c, c); bg.addColorStop(0, '#fffbec'); bg.addColorStop(0.7, '#f6ecd0'); bg.addColorStop(1, '#d9c9a6'); g.fillStyle = bg; g.fillRect(0, 0, w, w);
    [[0.36, 0.35, 0.2], [0.6, 0.42, 0.17], [0.52, 0.63, 0.15], [0.29, 0.6, 0.12], [0.7, 0.66, 0.1]].forEach(function (m) { for (i = 0; i < 5; i++) blot(g, w * 3, w * 3, (m[0] + (R() - 0.5) * 0.09) * w, (m[1] + (R() - 0.5) * 0.09) * w, m[2] * w * (0.7 + R() * 0.5), 'rgba(140,130,124,0.24)'); });
    for (i = 0; i < 40; i++) {
      var a = R() * 6.283, d = (0.25 + 0.75 * Math.sqrt(R())) * 0.45, x = (0.5 + Math.cos(a) * d) * w, y = (0.5 + Math.sin(a) * d) * w, r = (0.006 + Math.pow(R(), 3) * 0.036) * w;
      blot(g, w * 3, w * 3, x, y, r * 2.6, 'rgba(255,253,240,0.4)');
      var cg = g.createRadialGradient(x + r * 0.4, y + r * 0.4, 0, x, y, r); cg.addColorStop(0, 'rgba(236,224,196,0.9)'); cg.addColorStop(0.8, 'rgba(190,176,150,0.8)'); cg.addColorStop(1, 'rgba(190,176,150,0)'); g.fillStyle = cg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }
  /* Tomatsuppe med fløtekrøll og urter */
  function drawSoup(g, w) {
    var c = w / 2, R = rng(8), i, gr = g.createRadialGradient(c * 0.9, c * 0.85, 0, c, c, c); gr.addColorStop(0, '#f0702a'); gr.addColorStop(0.75, '#dd5320'); gr.addColorStop(1, '#a93612'); g.fillStyle = gr; g.fillRect(0, 0, w, w);
    for (i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,170,70,0.35)'; g.beginPath(); g.arc(c + (R() - 0.5) * w * 0.75, c + (R() - 0.5) * w * 0.75, 2 + R() * 6, 0, 7); g.fill(); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    [['rgba(255,190,120,0.55)', 13], ['#fff3dc', 7]].forEach(function (st) { g.strokeStyle = st[0]; g.lineWidth = st[1]; g.beginPath(); for (var a = 0.6; a < 14; a += 0.08) { var r = c * (0.04 + a * 0.042) * (1 + 0.05 * Math.sin(a * 3)); g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.stroke(); });
    for (i = 0; i < 22; i++) { g.save(); g.translate(c + (R() - 0.5) * w * 0.26, c + (R() - 0.5) * w * 0.26); g.rotate(R() * 6); g.fillStyle = vary('#4f8f34', (R() - 0.5) * 0.15); g.fillRect(-5, -2.2, 10, 4.4); g.restore(); }
  }
  /* Lyspøl: myk radiell gradient (hvit – fargen settes av materialet) */
  function drawPool(g, w) {
    var c = w / 2, gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }

  /* =====================================================================
   * Bygging
   * ===================================================================== */
  FilmWorld.build = function (T, look, scene, opts) {
    opts = opts || {};
    var D = look.detail || 1;
    var TAU = Math.PI * 2;
    function sg(n, min) { return Math.max(min || 3, Math.round(n * D)); }

    var W = { props: {}, lampHeads: [], windowMats: [], ceiling: [], lampLights: [], version: 1 };
    var root = new T.Group(); root.name = 'FilmWorld'; scene.add(root);
    W.group = root;

    /* ---------- Three-hjelpere ---------- */
    var _e = new T.Euler(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3();
    function mtx(x, y, z, rx, ry, rz, sx, sy, sz) {
      _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _p.set(x || 0, y || 0, z || 0);
      if (sx == null) sx = 1; if (sy == null) sy = sx; if (sz == null) sz = sx;
      _s.set(sx, sy, sz);
      return new T.Matrix4().compose(_p, _q, _s);
    }
    function V2(a, b) { return new T.Vector2(a, b); }
    function V3(a, b, c) { return new T.Vector3(a, b, c); }
    /* midlertidige geometrier (slås sammen og kastes) */
    function box(w, h, d) { return new T.BoxGeometry(w, h, d); }
    function rbox(w, h, d, r, seg) { return look.rounded(w, h, d, r, seg == null ? sg(2, 1) : seg); }
    function cyl(rt, rb, h, seg, open) { return new T.CylinderGeometry(rt, rb, h, seg, 1, !!open); }
    function sph(r, ws, hs) { return new T.SphereGeometry(r, ws, hs); }
    function lathe(pts, seg) { var v = []; for (var i = 0; i < pts.length; i++) v.push(V2(pts[i][0], pts[i][1])); return new T.LatheGeometry(v, seg); }
    function tube(pts, r, ts, rs) { var v = []; for (var i = 0; i < pts.length; i++) v.push(V3(pts[i][0], pts[i][1], pts[i][2])); return new T.TubeGeometry(new T.CatmullRomCurve3(v), ts, r, rs, false); }
    function torus(R, r, rs, ts, arc) { return new T.TorusGeometry(R, r, rs, ts, arc == null ? TAU : arc); }
    function plane(w, h, ws, hs) { return new T.PlaneGeometry(w, h, ws || 1, hs || 1); }

    /* Glatt «klump»: kule med støy langs normalen og sømløse normaler */
    function lump(r, ws, hs, amp, freq, seed) {
      var g = sph(1, ws, hs), P = g.attributes.position;
      for (var i = 0; i < P.count; i++) {
        var x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        var k = 1 + amp * (noise3(x * freq + 7, y * freq + 3, z * freq + 11, seed) * 2 - 1);
        P.setXYZ(i, x * r * k, y * r * k, z * r * k);
      }
      g.computeVertexNormals();
      var N = g.attributes.normal, cols = ws + 1, a, b, row, c;
      for (row = 0; row <= hs; row++) {        // sømmen u = 0 / u = 1
        a = row * cols; b = row * cols + ws;
        var nx = N.getX(a) + N.getX(b), ny = N.getY(a) + N.getY(b), nz = N.getZ(a) + N.getZ(b), l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        N.setXYZ(a, nx / l, ny / l, nz / l); N.setXYZ(b, nx / l, ny / l, nz / l);
      }
      for (var pole = 0; pole < 2; pole++) {   // polene
        row = pole ? hs : 0; var sx = 0, sy = 0, sz = 0;
        for (c = 0; c <= ws; c++) { sx += N.getX(row * cols + c); sy += N.getY(row * cols + c); sz += N.getZ(row * cols + c); }
        var ll = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
        for (c = 0; c <= ws; c++) N.setXYZ(row * cols + c, sx / ll, sy / ll, sz / ll);
      }
      return g;
    }

    /* ---------- sammenslåing per materiale ----------
     * Samme semantikk som look.merge (vertexfarger, shade), men med valgfri høydebasert AO og alfa.
     * Resultatet registreres med look.geo; inn-geometriene kastes. */
    var _c = new T.Color();
    function Parts() { this.list = []; }
    Parts.prototype.add = function (geo, color, m, shade) { this.list.push({ geo: geo, color: color, m: m || null, shade: shade == null ? 1 : shade }); return this; };
    Parts.prototype.build = function (o) {
      o = o || {};
      var list = this.list, nv = 0, ni = 0, i, j, p;
      for (i = 0; i < list.length; i++) {
        p = list[i];
        p.flip = !!p.m && p.m.determinant() < 0;      // speilet del: snu vindingen
        if (p.m) p.geo.applyMatrix4(p.m);
        if (!p.geo.attributes.normal) p.geo.computeVertexNormals();
        nv += p.geo.attributes.position.count;
        ni += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count;
      }
      var cs = o.alpha ? 4 : 3;
      var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * cs);
      var uv = o.uv || o.uvm ? new Float32Array(nv * 2) : null;
      var idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      var vo = 0, io = 0;
      for (i = 0; i < list.length; i++) {
        p = list[i];
        var g = p.geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
        _c.set(p.color == null ? '#ffffff' : p.color);
        for (j = 0; j < P.count; j++) {
          var x = P.getX(j), y = P.getY(j), z = P.getZ(j), k = (vo + j);
          pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
          nor[k * 3] = N.getX(j); nor[k * 3 + 1] = N.getY(j); nor[k * 3 + 2] = N.getZ(j);
          var f = p.shade * (o.ao ? o.ao(x, y, z) : 1);
          var cr = _c.r * f, cg = _c.g * f, cb = _c.b * f;
          if (C) { cr *= C.getX(j); cg *= C.getY(j); cb *= C.getZ(j); }
          col[k * cs] = cr; col[k * cs + 1] = cg; col[k * cs + 2] = cb;
          if (cs === 4) col[k * 4 + 3] = o.alpha(x, y, z);
          if (o.uvm) { // kasseprojeksjon i meter: normalkart med riktig skala på alt
            var ax = Math.abs(N.getX(j)), ay = Math.abs(N.getY(j)), az = Math.abs(N.getZ(j));
            uv[k * 2] = (ax > ay && ax > az ? z : x) * o.uvm; uv[k * 2 + 1] = (ay >= ax && ay >= az ? z : y) * o.uvm;
          } else if (uv) { uv[k * 2] = U ? U.getX(j) : 0; uv[k * 2 + 1] = U ? U.getY(j) : 0; }
        }
        if (g.index && p.flip) for (j = 0; j < g.index.count; j += 3) { idx[io++] = g.index.getX(j) + vo; idx[io++] = g.index.getX(j + 2) + vo; idx[io++] = g.index.getX(j + 1) + vo; }
        else if (g.index) for (j = 0; j < g.index.count; j++) idx[io++] = g.index.getX(j) + vo;
        else for (j = 0; j < P.count; j++) idx[io++] = j + vo;
        vo += P.count;
        g.dispose();
      }
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.BufferAttribute(nor, 3));
      out.setAttribute('color', new T.BufferAttribute(col, cs));
      if (uv) out.setAttribute('uv', new T.BufferAttribute(uv, 2));
      out.setIndex(new T.BufferAttribute(idx, 1));
      out.computeBoundingSphere();
      this.list = [];
      return look.geo(out);
    };

    function mesh(geo, mat, parent, o) {
      o = o || {};
      return look.mesh(geo, mat, parent || root, 0, 0, 0, { cast: !!o.cast, receive: o.receive !== false, layer: o.layer });
    }

    /* Ett plan som alltid vender mot kameraet (glorie, dis, glød). Bruker onBeforeRender,
     * så det virker i alle kameraer (kamerabilde, oversikt, snapshot) uten egen løkke. */
    var _bq = new T.Quaternion(), _bq2 = new T.Quaternion(), _bs = new T.Vector3(), _bp = new T.Vector3();
    function faceCam(m) {
      m.onBeforeRender = function (r, s, cam) {
        if (m.parent) { m.parent.matrixWorld.decompose(_bp, _bq, _bs); _bq.invert(); } else _bq.identity();
        cam.matrixWorld.decompose(_bp, _bq2, _bs);
        m.quaternion.copy(_bq).multiply(_bq2);
        m.updateMatrixWorld();
      };
      m.frustumCulled = false;
      return m;
    }
    /* Mange kameravendte firkanter i ett tegnekall (lyktglorier, støv). Gruppa forutsettes
     * å stå i origo (W.group flyttes aldri). Hjørnene regnes ut i scene.onBeforeRender (kjedet),
     * som Three kaller før attributtene lastes opp – da stemmer de også i første bilde/snapshot. */
    var bbSets = [];
    var prevSceneBR = scene.onBeforeRender;
    scene.onBeforeRender = function (r, s, cam, rt) {
      for (var i = 0; i < bbSets.length; i++) if (bbSets[i].mesh.visible) bbSets[i].orient(cam);
      if (prevSceneBR) prevSceneBR.call(this, r, s, cam, rt);
    };
    function Billboards(n, mat, parent, layer) {
      var pos = new Float32Array(n * 12), uvs = new Float32Array(n * 8), idx = new Uint16Array(n * 6);
      for (var i = 0; i < n; i++) {
        uvs.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
        idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      }
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
      geo.setIndex(new T.BufferAttribute(idx, 1));
      look.geo(geo);
      var me = look.mesh(geo, mat, parent || root, 0, 0, 0, { cast: false, receive: false, layer: layer });
      me.frustumCulled = false;
      var B = { mesh: me, n: n, c: new Float32Array(n * 3), s: new Float32Array(n) };
      B.orient = function (cam) {
        var e = cam.matrixWorld.elements, rx = e[0], ry = e[1], rz = e[2], ux = e[4], uy = e[5], uz = e[6];
        var P = geo.attributes.position, a = P.array;
        for (var k = 0; k < B.n; k++) {
          var cx = B.c[k * 3], cy = B.c[k * 3 + 1], cz = B.c[k * 3 + 2], h = B.s[k] / 2, o = k * 12;
          a[o] = cx - rx * h - ux * h; a[o + 1] = cy - ry * h - uy * h; a[o + 2] = cz - rz * h - uz * h;
          a[o + 3] = cx + rx * h - ux * h; a[o + 4] = cy + ry * h - uy * h; a[o + 5] = cz + rz * h - uz * h;
          a[o + 6] = cx + rx * h + ux * h; a[o + 7] = cy + ry * h + uy * h; a[o + 8] = cz + rz * h + uz * h;
          a[o + 9] = cx - rx * h + ux * h; a[o + 10] = cy - ry * h + uy * h; a[o + 11] = cz - rz * h + uz * h;
        }
        P.needsUpdate = true;
      };
      bbSets.push(B);
      return B;
    }
    /* Avfaset boks: 24 punkter med flatenormaler, fasen glattes mellom flatene og fanger lys (44 trekanter) */
    var flatBox = false;                    // true: vanlig boks (kulisser langt unna, og alt fast i «lav»)
    function cbox(w, h, d, r) {
      if (flatBox) return box(w, h, d);
      var H = [w / 2, h / 2, d / 2], pos = [], nor = [], idx = [], id = {};
      r = Math.min(r == null ? 0.02 : r, H[0] * 0.98, H[1] * 0.98, H[2] * 0.98);
      var ax, s, a, b, k;
      for (ax = 0; ax < 3; ax++) for (s = -1; s <= 1; s += 2) for (a = -1; a <= 1; a += 2) for (b = -1; b <= 1; b += 2) {
        var p = [0, 0, 0], n = [0, 0, 0], u = (ax + 1) % 3, v = (ax + 2) % 3;
        p[ax] = s * H[ax]; p[u] = a * (H[u] - r); p[v] = b * (H[v] - r); n[ax] = s;
        var sg3 = [0, 0, 0]; sg3[ax] = s; sg3[u] = a; sg3[v] = b;
        id[ax + ':' + sg3.join()] = pos.length / 3; pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]);
      }
      function I(ax2, sx, sy, sz) { return id[ax2 + ':' + [sx, sy, sz].join()]; }
      function tri(i, j, l) { // vend etter normalsummen
        var A = i * 3, B = j * 3, C2 = l * 3, e1 = [pos[B] - pos[A], pos[B + 1] - pos[A + 1], pos[B + 2] - pos[A + 2]], e2 = [pos[C2] - pos[A], pos[C2 + 1] - pos[A + 1], pos[C2 + 2] - pos[A + 2]];
        var c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], q = 0;
        for (var m = 0; m < 3; m++) q += c[m] * (nor[A + m] + nor[B + m] + nor[C2 + m]);
        if (q >= 0) idx.push(i, j, l); else idx.push(i, l, j);
      }
      function quad(i, j, l, m) { tri(i, j, l); tri(i, l, m); }
      for (ax = 0; ax < 3; ax++) for (s = -1; s <= 1; s += 2) {
        var c4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (q) { var t = [0, 0, 0]; t[ax] = s; t[(ax + 1) % 3] = q[0]; t[(ax + 2) % 3] = q[1]; return I(ax, t[0], t[1], t[2]); });
        quad(c4[0], c4[1], c4[2], c4[3]);
      }
      for (k = 0; k < 3; k++) for (a = -1; a <= 1; a += 2) for (b = -1; b <= 1; b += 2) { // kanter mellom akse k+1 og k+2
        var u2 = (k + 1) % 3, v2 = (k + 2) % 3, lo = [0, 0, 0], hi = [0, 0, 0]; lo[k] = -1; hi[k] = 1; lo[u2] = hi[u2] = a; lo[v2] = hi[v2] = b;
        quad(I(u2, lo[0], lo[1], lo[2]), I(u2, hi[0], hi[1], hi[2]), I(v2, hi[0], hi[1], hi[2]), I(v2, lo[0], lo[1], lo[2]));
      }
      for (a = -1; a <= 1; a += 2) for (b = -1; b <= 1; b += 2) for (k = -1; k <= 1; k += 2) tri(I(0, a, b, k), I(1, a, b, k), I(2, a, b, k));
      return mk(pos, nor, null, idx);
    }
    function mk(pos, nor, uv, idx, col) {
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
      if (nor) g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3));
      if (uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
      if (col) g.setAttribute('color', new T.BufferAttribute(new Float32Array(col), 3));
      g.setIndex(pos.length / 3 > 65535 ? new T.BufferAttribute(new Uint32Array(idx), 1) : new T.BufferAttribute(new Uint16Array(idx), 1));
      return g;
    }
    /* Vend trekanter som peker mot normalene sine */
    function fixWinding(g) {
      var P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array;
      for (var t = 0; t < I.length; t += 3) {
        var a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        var ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        var d = (uy * vz - uz * vy) * (N[a] + N[b] + N[c]) + (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) + (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]);
        if (d < 0) { var q = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = q; }
      }
      return g;
    }
    /* Profil [[ut, z], …] feid langs en bane [[x, y], …] i xy-planet; «ut» er til venstre for baneretningen */
    function sweep(path, prof, closed) {
      var n = path.length, m = prof.length, pos = [], nor = [], idx = [], i, j, pn = [];
      for (j = 0; j < m; j++) { // profilnormaler, vektet med lengden på nabostykkene
        var nx = 0, ny = 0;
        [[j - 1, j], [j, j + 1]].forEach(function (s) { if (s[0] < 0 || s[1] >= m) return; var dx = prof[s[1]][0] - prof[s[0]][0], dz = prof[s[1]][1] - prof[s[0]][1]; nx += -dz; ny += dx; });
        var l = Math.sqrt(nx * nx + ny * ny) || 1; pn.push([nx / l, ny / l]);
      }
      for (i = 0; i < n; i++) {
        var p0 = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], p1 = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], p = path[i];
        var d0 = [p[0] - p0[0], p[1] - p0[1]], d1 = [p1[0] - p[0], p1[1] - p[1]], l0 = Math.hypot(d0[0], d0[1]), l1 = Math.hypot(d1[0], d1[1]);
        if (l0 < 1e-9) { d0 = d1; l0 = l1; } if (l1 < 1e-9) { d1 = d0; l1 = l0; }
        var ax = -d0[1] / l0, ay = d0[0] / l0, bx = -d1[1] / l1, by = d1[0] / l1, mx = ax + bx, my = ay + by, ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
        var k = 1 / Math.max(0.5, mx * ax + my * ay);
        for (j = 0; j < m; j++) { pos.push(p[0] + mx * k * prof[j][0], p[1] + my * k * prof[j][0], prof[j][1]); nor.push(mx * pn[j][0], my * pn[j][0], pn[j][1]); }
      }
      for (i = 0; i < (closed ? n : n - 1); i++) for (j = 0; j < m - 1; j++) { var a = i * m + j, b = ((i + 1) % n) * m + j; idx.push(a, b, b + 1, a, b + 1, a + 1); }
      return fixWinding(mk(pos, nor, null, idx));
    }
    /* Åpning med svak bue øverst, sentrert i origo */
    function archPath(w, h, rise, seg) {
      var p = [[-w / 2, -h / 2]], R2 = (w * w / 4 + rise * rise) / (2 * rise), cy = h / 2 - R2, a0 = Math.asin(w / 2 / R2);
      for (var i = 0; i <= seg; i++) { var a = -a0 + 2 * a0 * i / seg; p.push([Math.sin(a) * R2, cy + Math.cos(a) * R2]); }
      p.push([w / 2, -h / 2]); return p;
    }
    /* Grein/stamme/rør med varierende tykkelse: pts [[x,y,z]…], rad(t, vinkel) */
    function limb(pts, rad, ts, rs) {
      var v = pts.map(function (p) { return V3(p[0], p[1], p[2]); }), cur = new T.CatmullRomCurve3(v), g = new T.TubeGeometry(cur, ts, 1, rs, false);
      var P = g.attributes.position, c = V3(0, 0, 0);
      for (var i = 0; i <= ts; i++) {
        cur.getPointAt(i / ts, c);
        for (var j = 0; j <= rs; j++) { var k = i * (rs + 1) + j, r = rad(i / ts, (j % rs) / rs * TAU); P.setXYZ(k, c.x + (P.getX(k) - c.x) * r, c.y + (P.getY(k) - c.y) * r, c.z + (P.getZ(k) - c.z) * r); }
      }
      g.computeVertexNormals();
      var N = g.attributes.normal; // sømmen
      for (i = 0; i <= ts; i++) { var a = i * (rs + 1), b = a + rs, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.sqrt(x * x + y * y + z * z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
      return g;
    }

    /* ---------- Løvverk: instansierte, opake, lett brettede blad med «kulenormaler» ----------
     * Hvert blad er 32 byte (posisjon + lengde, retning, akse + bredde, lysnormal, farge) og tegnes med
     * samme fire hjørner. Bladet vender utover (f) og tegnes bare fra forsida: halve overtegningen.
     * Lysnormalen (n) følger klumpen bladet sitter på, så krona får myk, samlet form i lyset. */
    function Leaves() { this.d = []; }
    var LS = 17;   // x y z  f(3)  t(3)  L W  farge(3)  n(3) … + brett
    Leaves.prototype.leaf = function (x, y, z, fx, fy, fz, tx, ty, tz, L, Wd, col, k, nx, ny, nz, bend) {
      var fl = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      var d = tx * fx + ty * fy + tz * fz; tx -= d * fx; ty -= d * fy; tz -= d * fz;
      var l = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (l < 1e-5) { if (Math.abs(fy) < 0.9) { tx = -fz; ty = 0; tz = fx; } else { tx = 1; ty = 0; tz = 0; } l = Math.sqrt(tx * tx + ty * ty + tz * tz); }
      this.d.push([x, y, z, fx, fy, fz, tx / l, ty / l, tz / l, L, Wd, col[0] * k, col[1] * k, col[2] * k, nx, ny, nz, bend == null ? 0.16 : bend]);
      return this;
    };
    Leaves.prototype.flower = function (x, y, z, fx, fy, fz, r, col, mid) {
      var ux = Math.abs(fy) < 0.9 ? -fz : 1, uy = 0, uz = Math.abs(fy) < 0.9 ? fx : 0, l = Math.hypot(ux, uz); ux /= l; uz /= l;
      var vx = fy * uz - fz * uy, vy = fz * ux - fx * uz, vz = fx * uy - fy * ux;
      for (var i = 0; i < 5; i++) { var a = i / 5 * TAU + x * 40, c = Math.cos(a), s = Math.sin(a), dx = ux * c + vx * s, dy = uy * c + vy * s, dz = uz * c + vz * s;
        this.leaf(x + dx * r * 0.5, y + dy * r * 0.5, z + dz * r * 0.5, fx, fy, fz, dx, dy, dz, r, r * 0.9, col, 1, fx * 0.8 + dx * 0.4, fy * 0.8 + dy * 0.4 + 0.2, fz * 0.8 + dz * 0.4, 0.05); }
      this.leaf(x + fx * r * 0.12, y + fy * r * 0.12, z + fz * r * 0.12, fx, fy, fz, ux, uy, uz, r * 0.55, r * 0.55, mid, 1, fx, fy, fz, -0.1);
    };
    Leaves.prototype.mirrorInto = function (B) { // legg alle bladene på begge sider av x = 0
      this.d.forEach(function (q) { B.d.push(q); var m = q.slice(); m[0] = -m[0]; m[3] = -m[3]; m[6] = -m[6]; m[14] = -m[14]; B.d.push(m); });
    };
    Leaves.prototype.build = function () {
      var D2 = this.d, n = D2.length, A = new Float32Array(n * 4), F = new Int8Array(n * 4), X = new Int8Array(n * 4), N = new Int8Array(n * 4), C2 = new Uint8Array(n * 4), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], i, j;
      for (i = 0; i < n; i++) {
        var q = D2[i], o = i * 4, nl = Math.sqrt(q[14] * q[14] + q[15] * q[15] + q[16] * q[16]) || 1;
        for (j = 0; j < 3; j++) { A[o + j] = q[j]; F[o + j] = q[3 + j] * 127; X[o + j] = q[6 + j] * 127; N[o + j] = q[14 + j] / nl * 127; C2[o + j] = Math.min(255, Math.sqrt(q[11 + j] / 1.6) * 255); mn[j] = Math.min(mn[j], q[j]); mx[j] = Math.max(mx[j], q[j]); }
        A[o + 3] = q[9]; F[o + 3] = clamp(q[17] * 2, -1, 1) * 127; X[o + 3] = Math.min(1, q[10] / q[9]) * 127;
      }
      var g = new T.InstancedBufferGeometry(); g.instanceCount = n;
      g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -0.5, 0.6, 0.5, -0.06, 0.35, 0, 0.5, 1, -0.5, -0.06, 0.35]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
      g.setAttribute('iPos', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('iF', new T.InstancedBufferAttribute(F, 4, true)); g.setAttribute('iT', new T.InstancedBufferAttribute(X, 4, true)); g.setAttribute('iN', new T.InstancedBufferAttribute(N, 4, true)); g.setAttribute('iCol', new T.InstancedBufferAttribute(C2, 4, true));
      var c = V3((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2); g.boundingSphere = new T.Sphere(c, c.distanceTo(V3(mx[0], mx[1], mx[2])) + 0.4);
      this.d = null; return look.geo(g);
    };
    var LEAF_DECL = 'attribute vec4 iPos;\nattribute vec4 iF;\nattribute vec4 iT;\nattribute vec4 iN;\nattribute vec4 iCol;\n';
    var LEAF_POS = 'vec3 lf = normalize( iF.xyz ), lt = normalize( iT.xyz ), lb = cross( lf, lt );\n' +
      'vec3 transformed = iPos.xyz + iPos.w * ( lb * position.x * iT.w + lt * position.y - lf * position.z * iF.w * 0.5 );\n';
    // vind: kronene vaier samlet i kast, og hvert blad dirrer litt. Styrke 0 i stillbilder og ved redusert bevegelse.
    var windU = { value: new T.Vector2(0, 0) };            // tid, styrke
    var LEAF_WIND = 'float wA = uWind.y * ( 0.004 + 0.034 * smoothstep( 0.3, 5.0, iPos.y ) ), wT = uWind.x;\n' +
      'float wG = 0.45 + 0.55 * sin( wT * 0.41 - iPos.x * 0.16 + sin( wT * 0.23 ) );\n' +
      'float wP = wT * 1.55 - iPos.x * 0.5 + iPos.z * 0.35;\n' +
      'transformed += wA * ( 0.35 + wG ) * vec3( sin( wP ) + 0.5, 0.3 * sin( wP * 1.3 + iPos.y ), 0.6 * cos( wP * 0.8 + iPos.z ) );\n' +
      'transformed += lf * uWind.y * iPos.w * ( position.y + 0.5 ) * 0.16 * ( 0.3 + wG ) * sin( wT * 5.2 + fract( iPos.x * 7.3 + iPos.y * 3.1 + iPos.z * 5.7 ) * 6.283 );\n';
    function leafMat(m) { // materiale fra look.mat('foliage', …, vertexColors) → instansierte blad
      var prev = m.onBeforeCompile, pk = m.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r);
        sh.uniforms.uWind = windU;
        sh.vertexShader = LEAF_DECL + 'uniform vec2 uWind;\n' + sh.vertexShader.replace('#include <color_vertex>', 'vColor = iCol.rgb * iCol.rgb * 1.6 * ( position.y < - 0.4 ? 0.82 : position.y > 0.4 ? 1.1 : 1.0 );').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize( iN.xyz );').replace('#include <begin_vertex>', LEAF_POS + LEAF_WIND); };
      m.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|blad2'; };
      return m;
    }
    var leafDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    leafDepth.onBeforeCompile = function (sh) { sh.vertexShader = LEAF_DECL + sh.vertexShader.replace('#include <begin_vertex>', LEAF_POS); };
    leafDepth.customProgramCacheKey = function () { return 'bladdybde1'; };
    function leafMesh(LV, m, parent, o) { var me = mesh(LV.build(), m, parent, o); me.customDepthMaterial = leafDepth; return me; }
    function lin(hex) { _c.set(hex); return [_c.r, _c.g, _c.b]; }
    function pal(list) { return list.map(lin); }
    function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
    /* Krone/busk: blad spredt på kuleklumper. clumps [[x,y,z,r]…], o: { n, L, W, cols, R, cy, cr, floor, dark } */
    function crown(LV, clumps, o) {
      var R = o.R, tot = 0, acc = [], i, c; clumps.forEach(function (q) { tot += q[3] * q[3]; acc.push(tot); });
      for (i = 0; i < o.n; i++) {
        for (var tr = 0; tr < 5; tr++) {
          var pick = R() * tot, k = 0; while (acc[k] < pick) k++; c = clumps[k];
          var u = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - u * u), dx = Math.cos(a) * s, dy = u, dz = Math.sin(a) * s, rr = c[3] * (0.9 + R() * 0.2);
          var x = c[0] + dx * rr, y = c[1] + dy * rr * 0.94, z = c[2] + dz * rr, hid = o.floor != null && y < o.floor;
          for (var m = 0; m < clumps.length && !hid; m++) if (m !== k) { var q = clumps[m], ex = x - q[0], ey = y - q[1], ez = z - q[2]; if (ex * ex + ey * ey + ez * ez < q[3] * q[3] * 0.72) hid = true; }
          if (hid) continue;
          var fx = dx + (R() - 0.5) * 1.0, fy = dy + (R() - 0.5) * 1.0 + 0.12, fz = dz + (R() - 0.5) * 1.0, l = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1; fx /= l; fy /= l; fz /= l;
          // kronens egen retning og lystrinn: mørkere nede og inne mellom klumpene
          var gx = (x - o.cx) / o.cr, gy = (y - o.cy) / o.cr, gz = (z - o.cz) / o.cr, gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
          var nx = dx * 0.6 + gx / gl * 0.55 + (R() - 0.5) * 0.35, ny = dy * 0.6 + gy / gl * 0.55 + (R() - 0.5) * 0.35, nz = dz * 0.6 + gz / gl * 0.55 + (R() - 0.5) * 0.35, nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          var ao = (0.74 + 0.26 * smooth(-0.85, 0.65, dy)) * (0.78 + 0.22 * smooth(0.55, 1.02, gl)) * (0.86 + 0.14 * smooth(-0.9, 0.5, gy));
          // jevn overgang fra mørkere nede til lys topp, med lite sprang fra blad til blad
          var ct = clamp(0.42 + 0.34 * gy + 0.2 * dy + (R() - 0.5) * 0.34, 0, 0.999) * (o.cols.length - 1), ci = Math.floor(ct), lc = mixc(o.cols[ci], o.cols[ci + 1], ct - ci);
          var sz = 0.75 + R() * 0.5;
          LV.leaf(x, y, z, fx, fy, fz, R() - 0.5 + dx * 0.4, -0.55 + (R() - 0.5) * 0.7, R() - 0.5 + dz * 0.4, o.L * sz, o.W * sz, lc, ao * (0.92 + R() * 0.16), nx / nl, ny / nl, nz / nl);
          break;
        }
      }
    }
    /* Gresstuster: smale strå, tegnet fra begge sider med oppovervendt normal */
    function tuft(LV, R, x, z, h, n, cols, spread, y0) {
      for (var i = 0; i < n; i++) {
        var a = R() * TAU, r = Math.sqrt(R()) * spread, hh = h * (0.55 + R() * 0.65), b = R() * TAU, c = cols[(R() * cols.length) | 0], ca = Math.cos(a), sa = Math.sin(a), ln = 0.45 * R(), k = 0.75 + R() * 0.4;
        for (var s = -1; s <= 1; s += 2) LV.leaf(x + ca * (r + hh * ln / 2), y0 + hh * 0.46, z + sa * (r + hh * ln / 2), Math.cos(b) * s, 0, Math.sin(b) * s, ca * ln, 1, sa * ln, hh, hh * 0.17 + 0.008, c, k, ca * 0.35, 0.88, sa * 0.35, 0.1 * s);
      }
    }

    /* =================================================================
     * Teksturer
     * ================================================================= */
    var HI = D > 0.95;                      // høy/middels: full geometri og normalkart
    var CW = HI ? 1024 : 512, cob = makeCobble(CW, 30, ['#c2ab8f', '#b89c80', '#ab9f94', '#c7ab85', '#b59482', '#a39a98', '#cbb592'], '#7a6750', 7);
    function nrm(w, H, k, rep) { return HI ? look.canvasTex(w, H.length / w, drawNormal(H, k), { repeat: [rep || 1, rep || 1], srgb: false }) : null; }
    function half(H, w) { var h = w >> 1, o = new Float32Array(h * h); for (var y = 0; y < h; y++) for (var x = 0; x < h; x++) { var k = (y * w + x) * 2; o[y * h + x] = (H[k] + H[k + 1] + H[k + w] + H[k + w + 1]) / 4; } return o; }
    var tex = {
      cobble: look.canvasTex(CW, CW, cob.draw, { repeat: [1, 1] }),
      cobbleN: nrm(512, half(cob.H, CW), 1.9),
      grass: look.canvasTex(512, 512, drawGrass, { repeat: [1, 1] }),
      plaster: look.canvasTex(1024, 320, drawPlaster('#f3dba4', 5)),
      plasterN: nrm(512, tileNoise(512, 512, HI ? [[4, 3, 1], [9, 13, 0.5], [40, 44, 0.05], [130, 130, 0.035]] : [], 21), 3.2),
      grainN: nrm(256, tileNoise(256, 256, HI ? [[7, 7, 0.8], [19, 19, 0.45], [52, 52, 0.28], [120, 120, 0.2]] : [], 22), 1.6),
      woodN: nrm(256, tileNoise(256, 256, HI ? [[2, 30, 0.6], [4, 74, 0.45], [7, 126, 0.3]] : [], 23), 1.3),
      roomsDay: look.canvasTex(512, 512, drawRooms(false)),
      roomsLit: look.canvasTex(512, 512, drawRooms(true)),
      wood: look.canvasTex(256, 256, drawWood, { repeat: [1.5, 1.2] }),
      clock: look.canvasTex(512, 512, drawClock),
      moon: look.canvasTex(512, 512, drawMoon),
      cloud: look.canvasTex(1024, 512, drawClouds),
      pool: look.canvasTex(128, 128, drawPool),
      soup: look.canvasTex(256, 256, drawSoup),
      glow: look.glowTex()
    };
    W.glow = tex.glow;
    /* felles materiale for alt som har vertexfarger og kasseprojiserte uv-er */
    function vmat(rough, nm, ns, extra) { var o = { vertexColors: true, rough: rough }; if (nm) { o.normalMap = nm; o.normalScale = ns; } for (var k in extra || {}) o[k] = extra[k]; return look.mat('clay', '#ffffff', o); }
    /* legg til litt GLSL etter fargene (kjedes med bildestilens egen tilpasning) */
    function withColorGLSL(m, id, decl, code) {
      var prev = m.onBeforeCompile, pk = m.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); sh.fragmentShader = decl + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + code); };
      m.customProgramCacheKey = function () { return (pk ? pk.call(this) : '') + '|' + id; };
      return m;
    }
    var NOISE_GLSL = 'float wH( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1130 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 13.7 ); }\n' +
      'float wN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( wH( i ), wH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( wH( i + vec2( 0.0, 1.0 ) ), wH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }\n';

    /* =================================================================
     * 1. Bakke: brostein (r 25), plass og gangvei i ekte stein, plen utenfor
     *    Steinene i plass og gangvei er geometri med fas; toppen ligger i y ≈ 0.
     * ================================================================= */
    var STONE = ['#dcc7a2', '#d3b98f', '#e3d0ae', '#cdb594', '#d9bd9a', '#c9b49b', '#e0c9a0'];
    (function buildGround() {
      var R5 = 5.46, RC = 25, PZ = 2.06, aP = Math.asin(PZ / R5), aC = Math.asin(PZ / RC), n, i, a;
      function flat(shape, y, tile, seg) {
        var g = new T.ShapeGeometry(shape, seg || 1), P = g.attributes.position, U = g.attributes.uv, N = g.attributes.normal;
        for (var j = 0; j < P.count; j++) { var x = P.getX(j), z = P.getY(j); U.setXY(j, x / tile, z / tile); P.setXYZ(j, x, y, -z); N.setXYZ(j, 0, 1, 0); }
        return look.geo(g);
      }
      function arc(sh, r, a0, a1, m, first) { for (var j = 0; j <= m; j++) { var t = a0 + (a1 - a0) * j / m, x = Math.cos(t) * r, y = Math.sin(t) * r; if (first && !j) sh.moveTo(x, y); else sh.lineTo(x, y); } }
      // brostein: C-form rundt plassen og gangveien
      var s1 = new T.Shape(); arc(s1, RC, aC, TAU - aC, 96, true); arc(s1, R5, TAU - aP, aP, sg(96, 48));
      var cm = look.mat('ground', '#ffffff', { own: true, map: tex.cobble, normalMap: tex.cobbleN, normalScale: 1.0, rough: 0.8 });
      withColorGLSL(cm, 'bro1', NOISE_GLSL, 'vec2 wp = vMapUv * 4.6; float wJ = clamp( ( 1.0 - sampledDiffuseColor.a ) * 2.0, 0.0, 1.0 );\n' +
        'float wa = wN( wp * 0.17 + 3.0 ), wb = wN( wp * 0.55 + 9.0 ), wc = wN( wp * 1.9 );\n' +
        'diffuseColor.rgb *= ( 0.80 + 0.26 * wa + 0.16 * wb ) * mix( vec3( 1.06, 1.0, 0.92 ), vec3( 0.95, 0.99, 1.05 ), wN( wp * 0.26 + 21.0 ) );\n' +
        'float wm = smoothstep( 0.50, 0.72, wa * 0.55 + wb * 0.3 + wc * 0.25 );\n' +
        'diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.15, 0.17, 0.05 ) * ( 0.7 + 0.6 * wc ), wm * smoothstep( 0.25, 1.0, wJ ) * 0.75 );');
      var inner = mesh(flat(s1, 0, 4.6), cm, root, { cast: false }); inner.name = 'bakke'; inner.renderOrder = -10;
      // plen
      var s2 = new T.Shape(), aL = Math.asin(PZ / 66), k0; arc(s2, 66, 0, TAU, 72, true);
      var hp = new T.Path(); arc(hp, RC, aC, TAU - aC, 72, true); hp.lineTo(35.55, -PZ); hp.lineTo(35.55, PZ); s2.holes.push(hp); void aL; void k0;
      var gm = look.mat('ground', '#ffffff', { own: true, map: tex.grass, rough: 0.95 });
      withColorGLSL(gm, 'plen1', NOISE_GLSL, 'vec2 wp = vMapUv * 3.2; float wa = wN( wp * 0.16 ), wb = wN( wp * 0.6 + 5.0 );\n diffuseColor.rgb *= ( 0.72 + 0.4 * wa + 0.2 * wb ) * mix( vec3( 1.12, 1.0, 0.72 ), vec3( 0.86, 1.02, 0.9 ), wN( wp * 0.1 + 30.0 ) );');
      var ring = mesh(flat(s2, 0.02, 3.2), gm, root, { cast: false }); ring.renderOrder = -50; ring.name = 'bakke-ytre';

      // steiner: topp 4 punkter (svakt hvelvet normal), fot 4 punkter
      function Stones() { this.p = []; this.n = []; this.c = []; this.i = []; }
      Stones.prototype.add = function (q, jt, bv, y, y0, col, k) { // q: fire hjørner [x, z] mot klokka sett ovenfra
        var cx = 0, cz = 0, j, v = this.p.length / 3; for (j = 0; j < 4; j++) { cx += q[j][0] / 4; cz += q[j][1] / 4; }
        for (var l = 0; l < 2; l++) for (j = 0; j < 4; j++) {
          var dx = q[j][0] - cx, dz = q[j][1] - cz, d = Math.hypot(dx, dz) || 1, ins = (l ? jt : jt + bv) * 1.35, t = Math.max(0.1, 1 - ins / d);
          this.p.push(cx + dx * t, l ? y0 : y, cz + dz * t);
          var tl = l ? 0.95 : 0.13, up = l ? 0.4 : 1, nl = Math.hypot(tl, up); this.n.push(dx / d * tl / nl, up / nl, dz / d * tl / nl);
          var s = k * (l ? 0.74 : 1); this.c.push(col[0] * s, col[1] * s, col[2] * s);
        }
        this.i.push(v, v + 1, v + 2, v, v + 2, v + 3); if (!HI) return;
        for (j = 0; j < 4; j++) { var b = (j + 1) % 4; this.i.push(v + j, v + 4 + j, v + 4 + b, v + j, v + 4 + b, v + b); }
      };
      Stones.prototype.build = function () { var uv = []; for (var j = 0; j < this.p.length; j += 3) uv.push(this.p[j] * 0.9, this.p[j + 2] * 0.9); return look.geo(fixWinding(mk(this.p, this.n, uv, this.i, this.c))); };

      var R = rng(11), cols = pal(STONE), rose = pal(['#b9785c', '#c48a66', '#a86c58']), rim = pal(['#a89684', '#9b8a7c', '#b3a08c']), S = new Stones(), flatList = [];
      function ringOf(r0, r1, cnt, off, set, jt) {
        for (var m = 0; m < cnt; m++) {
          var a0 = off + m / cnt * TAU, a1 = off + (m + 1) / cnt * TAU, c = set[(R() * set.length) | 0], k = 0.9 + R() * 0.2, y = -0.002 + R() * 0.008;
          if (HI) S.add([[Math.cos(a0) * r0, Math.sin(a0) * r0], [Math.cos(a0) * r1, Math.sin(a0) * r1], [Math.cos(a1) * r1, Math.sin(a1) * r1], [Math.cos(a1) * r0, Math.sin(a1) * r0]], jt, 0.016, y, -0.018, c, k);
          else { _c.setRGB(c[0] * k, c[1] * k, c[2] * k); flatList.push({ r0: r0 + 0.008, r1: r1 - 0.008, a0: a0 + 0.008 / r1, a1: a1 - 0.008 / r1, css: '#' + _c.getHexString() }); }
        }
      }
      // midtrosett, ringer, to røde bånd og kantstein
      ringOf(0.0, 0.24, 6, 0, rose, 0.006); ringOf(0.24, 0.46, 12, 0.1, cols, 0.007);
      var r = 0.46; n = 0;
      while (r < 4.94) { var band = n === 5 || n === 15, rw = band ? 0.13 : 0.225 + R() * 0.035; if (4.96 - r - rw < 0.12) rw = 4.96 - r; ringOf(r, r + rw, Math.round(TAU * (r + rw / 2) / (band ? 0.21 : 0.27 + R() * 0.05)), R() * TAU, band ? rose : cols, 0.007); r += rw; n++; }
      ringOf(4.96, 5.2, 74, 0, cols, 0.007); ringOf(5.2, 5.46, 60, 0.03, rim, 0.008);
      var fl = new T.CircleGeometry(5.5, 48); fl.rotateX(-Math.PI / 2); fl.translate(0, HI ? -0.017 : 0.002, 0);
      if (HI) {
        mesh(look.geo(fl), look.mat('ground', '#a08a68', { rough: 1 }), root, { cast: false }).name = 'plass';
        mesh(S.build(), vmat(0.74, tex.grainN, 0.55), root, { cast: false }).name = 'plass';
      } else mesh(look.geo(fl), look.mat('ground', '#ffffff', { map: look.canvasTex(1024, 1024, drawPlaza(flatList, '#8d7a60')) }), root, { cast: false }).name = 'plass';

      // gangvei: heller i forband mellom to rekker kantstein, x 3,5–35,5, |z| < 2
      var G = new Stones(), slab = pal(['#ead7b4', '#e2cba4', '#efdfc0', '#dcc6a4']), kerb = pal(['#b5a28a', '#a8967f', '#bfad95']);
      [[-2.06, -1.84, 0.62, kerb], [-1.84, -1.15, 0.8, slab], [-1.15, -0.4, 0.95, slab], [-0.4, 0.4, 0.85, slab], [0.4, 1.15, 0.95, slab], [1.15, 1.84, 0.8, slab], [1.84, 2.06, 0.62, kerb]].forEach(function (row) {
        var zn = Math.min(Math.abs(row[0]), Math.abs(row[1])); if (row[0] * row[1] < 0) zn = 0;
        var x = Math.sqrt(5.47 * 5.47 - zn * zn), first = true, za = row[0], zb = row[1];
        while (x < 35.5) {
          var w = row[2] * (0.8 + R() * 0.45); if (35.55 - x - w < 0.35) w = 35.55 - x;
          var xa = first ? Math.sqrt(5.47 * 5.47 - za * za) : x, xb = first ? Math.sqrt(5.47 * 5.47 - zb * zb) : x;
          G.add([[xa, za], [x + w, za], [x + w, zb], [xb, zb]], 0.008, row[3] === kerb ? 0.028 : 0.02, -0.001 + R() * 0.006, -0.02, row[3][(R() * row[3].length) | 0], 0.93 + R() * 0.14);
          x += w; first = false;
        }
      });
      // kantstein mellom brostein og plen
      for (i = 0; i < 132; i++) { a = i / 132 * TAU; var b = (i + 1) / 132 * TAU, am = (a + b) / 2; if (Math.cos(am) > 0 && Math.abs(Math.sin(am)) * RC < 2.7) continue; G.add([[Math.cos(a) * 24.75, Math.sin(a) * 24.75], [Math.cos(a) * 25.15, Math.sin(a) * 25.15], [Math.cos(b) * 25.15, Math.sin(b) * 25.15], [Math.cos(b) * 24.75, Math.sin(b) * 24.75]], 0.012, 0.05, 0.11, -0.01, kerb[i % 3], 0.95 + R() * 0.15); }
      var wg = plane(33, 6); wg.rotateX(-Math.PI / 2); wg.translate(5.0 + 16.5, -0.019, 0);
      mesh(look.geo(wg), look.mat('ground', '#9c8862', { rough: 1 }), root, { cast: false }).name = 'gangvei';
      mesh(G.build(), vmat(0.76, tex.grainN, 0.6), root, { cast: false }).name = 'gangvei';
    })();

    /* =================================================================
     * 2. Skolebygget: smørgul puss, tykke hvite omramminger, turkise skodder og dør, blomsterkasser,
     *    villvin, teglstein. Alt som står foran fasaden er speilet om x = 0.
     * ================================================================= */
    var FZ = -9, PI = Math.PI;
    var WIN_X = [-10, -7.5, -5, -2.5, 2.5, 5, 7.5, 10], wins = [];
    WIN_X.forEach(function (x) {
      var ax = Math.abs(x);
      wins.push({ x: x, y: 1.6, w: 1.0, h: 1.4, box: ax !== 10, kind: ax === 10 ? 'dim' : 'warm', v: ax === 2.5 ? 1 : ax === 5 ? 0 : 2 });
      wins.push({ x: x, y: 4.6, w: 1.0, h: 1.5, box: true, shut: true, kind: ax === 5 ? 'cool' : 'warm', v: ax === 2.5 ? 3 : ax === 7.5 ? 1 : 0 });
    });
    wins.push({ x: 0, y: 4.6, w: 0.9, h: 1.5, shut: true, kind: 'warm', v: 2 });
    var TRANSOM = { x0: -0.6, x1: 0.6, y0: 2.4, y1: 2.72 };   // overlys – under klokka (bunn 2,915)

    var lampPost = '#1d5f5b';
    var arch = new Parts(), archLeaf = new Leaves();
    var glassP = { warm: new Parts(), cool: new Parts(), dim: new Parts() }, dormGlass = new Parts();
    var C = { trim: '#fff3dd', frame: '#fffaf0', stone: '#c3a988', quoin: '#f6e6c6', reveal: '#e8cf9c', pipe: '#2f7a73', door: '#1f6f6d', shut: '#62aaa0', shutD: '#4b958b', box: '#b8643f' };
    var LEAFG = pal(['#4c7a2c', '#5f9034', '#79a83e', '#95bd4c']);
    var lampGP = new Parts();       // alle lysende glass (lykter, vegglamper, lyslenker)
    function roomUV(g, v, flip) { var U = g.attributes.uv, ox = (v % 2) * 0.5, oy = v > 1 ? 0 : 0.5; for (var i = 0; i < U.count; i++) { var u = U.getX(i); if (flip) u = 1 - u; U.setXY(i, ox + 0.004 + u * 0.492, oy + 0.004 + U.getY(i) * 0.492); } return g; }

    flatBox = !HI;
    (function buildFacade() {
      var sh = new T.Shape(), AS = sg(6, 4), RISE = 0.15;
      sh.moveTo(-12, 0); sh.lineTo(-0.6, 0); sh.lineTo(-0.6, 2.3); sh.lineTo(0.6, 2.3); sh.lineTo(0.6, 0);
      sh.lineTo(12, 0); sh.lineTo(12, 7); sh.lineTo(-12, 7); sh.lineTo(-12, 0);
      wins.forEach(function (w) { var p = new T.Path(), a = archPath(w.w, w.h, RISE, AS); a.forEach(function (q, i) { if (i) p.lineTo(w.x + q[0], w.y + q[1]); else p.moveTo(w.x + q[0], w.y + q[1]); }); sh.holes.push(p); });
      (function () { var p = new T.Path(); p.moveTo(-0.6, TRANSOM.y0); p.lineTo(-0.6, TRANSOM.y1); p.lineTo(0.6, TRANSOM.y1); p.lineTo(0.6, TRANSOM.y0); p.lineTo(-0.6, TRANSOM.y0); sh.holes.push(p); })();
      var fg = new T.ShapeGeometry(sh, 1), P = fg.attributes.position, U = fg.attributes.uv;
      for (var i = 0; i < P.count; i++) { U.setXY(i, (P.getX(i) + 12) / 24, P.getY(i) / 7); P.setZ(i, FZ); }
      if (tex.plasterN) tex.plasterN.repeat.set(9, 2.7);
      var fac = mesh(look.geo(fg), look.mat('clay', '#ffffff', { map: tex.plaster, normalMap: tex.plasterN, normalScale: 0.5, rough: 0.88 }), root, { cast: true });
      fac.name = 'fasade'; fac.renderOrder = -12;

      // myk, tykk list rundt åpninger: smyg, fas, flate, fas
      var CAS = [[0, -0.15], [0, 0.035], [0.02, 0.066], [0.1, 0.066], [0.108, 0.05], [0.12, 0.076], [0.155, 0.078], [0.172, 0.0]];
      if (!HI) CAS = [[0, -0.15], [0, 0.04], [0.03, 0.066], [0.15, 0.072], [0.172, 0]];
      var SASH = [[-0.075, -0.125], [-0.075, -0.09], [-0.062, -0.076], [-0.014, -0.076], [0, -0.09]];
      function at(x, y, z, sx) { return mtx(x, y, z, 0, 0, 0, sx || 1, 1, 1); }
      wins.forEach(function (w) {
        var x = w.x, y = w.y, W2 = w.w, H2 = w.h, s = x < 0 ? -1 : 1, z = FZ, path = archPath(W2, H2, RISE, AS);
        arch.add(sweep(path, CAS), C.trim, at(x, y, z));
        arch.add(sweep(path, SASH), C.frame, at(x, y, z));
        arch.add(cbox(W2, 0.09, 0.06, 0.014), C.frame, at(x, y - H2 / 2 + 0.045, z - 0.1));
        arch.add(cbox(0.07, H2 - 0.1, 0.055, 0.014), C.frame, at(x, y - 0.03, z - 0.1));
        arch.add(cbox(W2 - 0.1, 0.055, 0.05, 0.012), C.frame, at(x, y + H2 * 0.18, z - 0.102));
        if (HI) arch.add(box(W2 - 0.1, 0.028, 0.03), C.frame, at(x, y - H2 * 0.17, z - 0.108));
        // sluttstein og brett
        arch.add(cbox(0.2, 0.25, 0.13, 0.03), C.trim, at(x, y + H2 / 2 + 0.085, z + 0.045));
        // midtvinduet har bare en smal list: klokka henger rett under
        if (x) arch.add(cbox(W2 + 0.44, 0.09, 0.24, 0.028), C.trim, at(x, y - H2 / 2 - 0.04, z + 0.07)); else arch.add(cbox(W2 + 0.3, 0.06, 0.09, 0.02), C.trim, at(0, y - H2 / 2 + 0.01, z + 0.02));
        glassP[w.kind].add(roomUV(plane(W2, H2), w.v, x > 0), '#ffffff', at(x, y, z - 0.122));
        if (w.shut) for (var q = -1; q <= 1; q += 2) { // skodder
          var cx = x + q * (W2 / 2 + 0.415), hh = H2 * 0.95;
          arch.add(cbox(0.44, hh, 0.055, 0.016), C.shut, at(cx, y - 0.04, z + 0.045));
          for (var pn = 0; pn < 2; pn++) { var ph = hh * (pn ? 0.36 : 0.5), py = y - 0.04 + (pn ? hh * 0.27 : -hh * 0.2);
            arch.add(cbox(0.32, ph, 0.02, 0.009), C.shutD, at(cx, py, z + 0.068));
            if (HI) for (var sl = 0; sl < (pn ? 4 : 6); sl++) arch.add(box(0.27, ph / (pn ? 4 : 6) * 0.6, 0.026), C.shut, mtx(cx, py - ph / 2 + ph * (sl + 0.5) / (pn ? 4 : 6), z + 0.078, 0.35, 0, 0)); }
          arch.add(box(0.1, 0.035, 0.03), '#3a3a38', at(cx - q * 0.15, y + hh * 0.42, z + 0.08)); arch.add(box(0.1, 0.035, 0.03), '#3a3a38', at(cx - q * 0.15, y - hh * 0.46, z + 0.08));
        }
        if (w.box) { // blomsterkasse på to konsoller (speilet: tilfeldighetene er like på begge sider)
          var by = y - H2 / 2 - 0.2, bw = W2 + 0.16;
          arch.add(cbox(bw, 0.2, 0.22, 0.03), C.box, at(x, by, z + 0.15)); arch.add(cbox(bw + 0.05, 0.045, 0.27, 0.018), C.box, at(x, by + 0.095, z + 0.15), 1.12);
          if (HI) for (var kn = -1; kn <= 1; kn += 2) arch.add(cbox(0.07, 0.14, 0.18, 0.02), C.pipe, at(x + kn * 0.42, by - 0.13, z + 0.1));
          var R = rng(500 + Math.abs(x) * 10 + y * 3 | 0), nn = sg(80, 36), fcol = pal(Math.abs(x) % 5 === 0 ? ['#fff4ec', '#f7b7c4', '#e85d75'] : ['#fff6e2', '#ffd76a', '#f2a0b5']);
          for (var li = 0; li < nn; li++) {
            var u = (R() - 0.5) * (bw - 0.06), v = R(), hang = R() < 0.3, ly = by + 0.1 + (hang ? -0.2 * v : 0.2 * v * (0.6 + 0.4 * Math.cos(u * 9))), lz = z + 0.15 + (hang ? 0.11 + 0.05 * R() : (R() - 0.5) * 0.24);
            var fx = (R() - 0.5) * 0.9 * 1, fy = hang ? 0.25 : 0.5 + R() * 0.4, fz = 0.6 + R() * 0.4, fl = Math.hypot(fx, fy, fz);
            var tx = R() - 0.5; archLeaf.leaf(x + s * u, ly, lz, s * fx / fl, fy / fl, fz / fl, s * tx, -0.6, 0.3, 0.1 + R() * 0.05, 0.06 + R() * 0.025, LEAFG[(R() * 4) | 0], 0.65 + 0.4 * v, s * fx * 0.5, 0.66, 0.66);
          }
          for (li = 0; li < sg(11, 6); li++) { u = ((li + 0.5) / sg(11, 6) - 0.5) * (bw - 0.12) + (R() - 0.5) * 0.05; var hy = by + 0.18 + R() * 0.13; archLeaf.flower(x + s * u, hy, z + 0.2 + R() * 0.1, s * (R() - 0.5) * 0.5, 0.35, 0.85, 0.052 + R() * 0.02, fcol[(R() * 3) | 0], [0.9, 0.55, 0.08]); }
        }
      });

      // Sokkel: to skift store, avrundede steiner
      var SR = rng(61);
      [[0.0, 0.31], [0.31, 0.6]].forEach(function (row, ri) {
        var x = 0.8, k = 0; while (x < 12.05) { var w = 0.62 + SR() * 0.4 - (k === 0 && ri ? 0.25 : 0); if (12.08 - x - w < 0.3) w = 12.08 - x; var sh2 = 0.9 + SR() * 0.18, dd = 0.1 + SR() * 0.025;
          for (var sd = -1; sd <= 1; sd += 2) arch.add(cbox(w - 0.012, row[1] - row[0] - 0.01, dd, 0.03), C.stone, at(sd * (x + w / 2), (row[0] + row[1]) / 2, FZ + dd / 2), sh2);
          x += w; k++; }
      });
      for (var side = -1; side <= 1; side += 2) {
        arch.add(cbox(11.3, 0.08, 0.17, 0.03), C.trim, at(side * 6.44, 0.63, FZ + 0.07), 0.97);
        for (var q3 = 0; q3 < 14; q3++) { // hjørnekvadre
          var y0 = 0.68 + q3 * 0.42, lg = q3 % 2 === 0, bw3 = lg ? 0.66 : 0.42, dp = lg ? 0.42 : 0.66;
          arch.add(cbox(bw3, 0.4, dp, 0.035), C.quoin, at(side * (12.06 - bw3 / 2), y0 + 0.2, FZ + 0.06 - dp / 2), 0.96 + (q3 % 3) * 0.03);
        }
        // nedløpsrør
        var pxx = side * 11.62;
        arch.add(cyl(0.065, 0.065, 6.2, sg(12, 7), true), C.pipe, at(pxx, 3.6, FZ + 0.17));
        arch.add(tube([[pxx, 6.65, FZ + 0.17], [pxx, 6.85, FZ + 0.22], [pxx, 6.98, FZ + 0.42], [pxx, 7.1, FZ + 0.52]], 0.062, 8, sg(10, 6)), C.pipe);
        arch.add(tube([[pxx, 0.55, FZ + 0.17], [pxx, 0.3, FZ + 0.18], [pxx, 0.17, FZ + 0.27], [pxx, 0.13, FZ + 0.4]], 0.068, 7, sg(10, 6)), C.pipe);
        for (var bk = 0; bk < 4; bk++) arch.add(cyl(0.082, 0.082, 0.05, sg(12, 7)), C.pipe, at(pxx, 1.3 + bk * 1.6, FZ + 0.17), 1.15);
      }
      // Gurtgesims (y 3,0) og hovedgesims med konsoller; feid profil langs x
      [[-12.12, -0.6], [0.6, 12.12]].forEach(function (q) { arch.add(cbox(0.13, 0.25, 0.2, 0.03), C.trim, at(q[0] + q[1] > 0 ? 0.62 : -0.62, 3.04, FZ + 0.08)); arch.add(sweep([[q[0], 2.96], [q[1], 2.96]], [[-0.02, 0], [0, 0.05], [0.025, 0.075], [0.05, 0.08], [0.06, 0.12], [0.085, 0.15], [0.115, 0.15], [0.14, 0.125], [0.17, 0.0]]), C.trim, at(0, 0, FZ)); });
      var CP = [[0, 0], [0.0, 0.06], [0.03, 0.085], [0.09, 0.09], [0.12, 0.13], [0.2, 0.15], [0.29, 0.21], [0.37, 0.31], [0.42, 0.4], [0.45, 0.43], [0.52, 0.45], [0.56, 0.44], [0.6, 0.4], [0.62, 0.0]];
      arch.add(sweep([[-12.42, 6.54], [12.42, 6.54]], CP), C.trim, at(0, 0, FZ));
      arch.add(sweep([[-5.75, 6.54], [0.42, 6.54]], CP), C.trim, mtx(12, 0, FZ, 0, PI / 2, 0, -1, 1, 1));
      arch.add(sweep([[-5.75, 6.54], [0.42, 6.54]], CP), C.trim, mtx(-12, 0, FZ, 0, -PI / 2, 0));
      for (var br = 0; br <= 19; br++) for (var bs = -1; bs <= 1; bs += 2) { if (!br && bs > 0) continue; arch.add(cbox(0.16, 0.27, 0.23, 0.035), C.trim, at(bs * br * 0.625, 6.71, FZ + 0.1), 0.98); }
      // takrenne: halvrund, tykk kant
      arch.add(sweep([[-12.62, 7.1], [12.62, 7.1]], [[0.09, 0.42], [0.1, 0.44], [0.02, 0.45], [-0.05, 0.5], [-0.07, 0.56], [-0.05, 0.63], [0.02, 0.67], [0.1, 0.68], [0.115, 0.665], [0.1, 0.65], [0.0, 0.64], [-0.03, 0.56], [0.0, 0.47], [0.1, 0.45]]), C.pipe, at(0, 0, FZ));

      // Dørparti: bred, trappet omramming (døråpningen |x| < 0,6 holdes fri)
      var DP = [[-0.6, 0], [-0.6, 2.66], [-0.57, 2.72], [0.57, 2.72], [0.6, 2.66], [0.6, 0]];
      arch.add(sweep(DP, [[0, -0.02], [0, 0.07], [0.018, 0.095], [0.06, 0.1], [0.07, 0.075], [0.085, 0.075], [0.1, 0.11], [0.15, 0.12], [0.168, 0.1], [0.176, 0]]), C.trim, at(0, 0, FZ));
      for (var ds = -1; ds <= 1; ds += 2) {
        arch.add(cbox(0.27, 0.42, 0.17, 0.03), C.trim, at(ds * 0.695, 0.21, FZ + 0.08), 0.95);
        arch.add(cbox(0.25, 0.12, 0.17, 0.03), C.trim, at(ds * 0.69, 2.36, FZ + 0.075));
        // vegglampe
        var wx = ds * 1.1; arch.add(cbox(0.1, 0.22, 0.03, 0.012), lampPost, at(wx, 2.14, FZ + 0.015));
        arch.add(tube([[wx, 2.2, FZ + 0.02], [wx, 2.34, FZ + 0.08], [wx, 2.36, FZ + 0.18], [wx, 2.29, FZ + 0.2]], 0.013, 8, 6), lampPost);
        arch.add(lathe([[0, 0.17], [0.115, 0.17], [0.1, 0.2], [0.03, 0.25], [0.02, 0.3], [0, 0.31]], sg(12, 7)), lampPost, at(wx, 1.98, FZ + 0.2)); arch.add(lathe([[0, -0.05], [0.03, -0.03], [0.07, 0.0], [0.075, 0.02], [0, 0.02]], sg(12, 7)), lampPost, at(wx, 1.98, FZ + 0.2));
        lampGP.add(lathe([[0.062, 0.02], [0.085, 0.1], [0.092, 0.17]], sg(12, 7)), '#ffffff', at(wx, 1.98, FZ + 0.2));
        [-0.2, 0.2].forEach(function (mx) { if (ds > 0) arch.add(cbox(0.045, 0.32, 0.05, 0.01), C.frame, at(mx, 2.56, FZ - 0.11)); });
      }
      arch.add(cbox(1.2, 0.1, 0.12, 0.02), C.door, at(0, 2.35, FZ - 0.07));
      [[0.6, -1], [-0.6, 1]].forEach(function (q) { arch.add(plane(0.16, 0.32), C.reveal, mtx(q[0], 2.56, FZ - 0.07, 0, q[1] * PI / 2, 0), 0.85); });
      arch.add(plane(1.2, 0.16), C.reveal, mtx(0, 2.72, FZ - 0.07, PI / 2, 0, 0), 0.7);
      glassP.warm.add(roomUV(plane(1.18, 0.3), 2, false), '#ffffff', at(0, 2.56, FZ - 0.125));
      arch.add(plane(0.3, 2.3), '#8a765c', mtx(-0.6, 1.15, FZ - 0.15, 0, PI / 2, 0)); arch.add(plane(0.3, 2.3), '#8a765c', mtx(0.6, 1.15, FZ - 0.15, 0, -PI / 2, 0));
      arch.add(plane(1.2, 0.3), '#6b5a45', mtx(0, 2.3, FZ - 0.15, PI / 2, 0, 0));
      arch.add(cbox(1.42, 0.02, 0.5, 0.008), '#bba78a', at(0, 0.006, FZ - 0.02));

      // Sider og bakvegg med enkle vinduer
      arch.add(plane(5.3, 7.16), '#efd49c', mtx(12, 3.58, -11.65, 0, PI / 2, 0)); arch.add(plane(5.3, 7.16), '#efd49c', mtx(-12, 3.58, -11.65, 0, -PI / 2, 0));
      arch.add(plane(24, 7.16), '#e6ca94', mtx(0, 3.58, -14.3, 0, PI, 0));
      [-10.9, -12.9].forEach(function (z) { [1.6, 4.6].forEach(function (y) { for (var s3 = -1; s3 <= 1; s3 += 2) {
        var M = mtx(s3 * 12, y, z, 0, s3 * PI / 2, 0), path = archPath(0.95, 1.4, 0.15, 5);
        arch.add(sweep(path, [[0, 0.01], [0, 0.05], [0.03, 0.07], [0.14, 0.075], [0.16, 0]]), C.trim, M); arch.add(cbox(1.3, 0.08, 0.2, 0.025), C.trim, mtx(s3 * 12, y - 0.73, z, 0, s3 * PI / 2, 0));
        var gq = roomUV(plane(0.95, 1.36), 1, false); gq.translate(0, -0.02, 0.022); glassP.warm.add(gq, '#ffffff', M);
        [[0.06, 1.36, 0], [0.95, 0.05, 0.25]].forEach(function (b) { var bb = cbox(b[0], b[1], 0.04, 0.01); bb.translate(0, b[2], 0.035); arch.add(bb, C.frame, mtx(s3 * 12, y, z, 0, s3 * PI / 2, 0)); });
      } }); });

      // Villvin: opp langs hjørnene og ut under gesimsen, grønn nede og høstrød øverst. Hvert blad tegnes på begge sider.
      var IR = rng(77), nI = sg(1150, 450), IC = pal(['#6d8f34', '#8f9d38', '#c79a34', '#cf6a34', '#b8432f', '#a5352f']), made = 0;
      for (var t = 0; t < nI * 6 && made < nI; t++) {
        var ix = 6.2 + IR() * 5.95, iy = Math.pow(IR(), 0.75) * 6.6 + 0.1, nz = noise3(ix * 0.9, iy * 0.7, 3, 5), reach = 0.42 + 0.5 * nz + 4.6 * Math.pow(smooth(3.0, 6.7, iy), 2.2) * (0.45 + nz * 0.8);
        if (ix < 12.1 - reach) continue;
        if (iy < 5.55 && ix < 11.2 && (ix > 8.75 || iy < 5.2)) continue; if (iy < 5.6 && ix < 8.7) continue;
        made++; var th = clamp((iy - 0.8) / 5.4 + (IR() - 0.5) * 0.55, 0, 0.999), ic = IC[Math.floor(th * 6)], iz = FZ + (ix > 11.35 && iy > 0.6 && iy < 6.5 ? 0.11 : 0.04) + IR() * 0.07 + (iy > 6.5 ? 0.06 : 0);
        var ax2 = (IR() - 0.5) * 0.9, ay2 = 0.1 + (IR() - 0.5) * 0.7, al = Math.hypot(ax2, ay2, 1), at2 = (IR() - 0.5) * 1.2, L = 0.13 + IR() * 0.1, kk = 0.75 + IR() * 0.4;
        for (var ms = -1; ms <= 1; ms += 2) archLeaf.leaf(ms * ix, iy, iz, ms * ax2 / al, ay2 / al, 1 / al, ms * at2, -1, 0, L, L * 0.85, ic, kk, ms * ax2 * 0.5 / al, 0.25 + ay2 * 0.4 / al, 0.9);
      }
      // Tuster langs sokkelen og et smalt bed ytterst på hver side
      var BR = rng(88), GC = pal(['#6f8f35', '#8aa53f', '#a8b04c', '#5b7c2f']);
      for (t = 0; t < sg(26, 12); t++) { var gx = 1.6 + BR() * 6.4, ss = BR() * 1e6 | 0; for (ms = -1; ms <= 1; ms += 2) tuft(archLeaf, rng(ss), ms * gx, FZ + 0.17, 0.1 + 0.08 * ((ss % 7) / 7), 7, GC, 0.07, -0.005); }
      for (ms = -1; ms <= 1; ms += 2) {
        arch.add(cbox(3.3, 0.16, 0.12, 0.04), C.stone, at(ms * 9.75, 0.07, FZ + 0.62), 1.05); arch.add(cbox(0.12, 0.16, 0.6, 0.04), C.stone, at(ms * 8.14, 0.07, FZ + 0.36), 1.0); arch.add(cbox(0.12, 0.16, 0.6, 0.04), C.stone, at(ms * 11.36, 0.07, FZ + 0.36), 1.0);
        arch.add(plane(3.2, 0.5), '#5b4028', mtx(ms * 9.75, 0.1, FZ + 0.36, -PI / 2, 0, 0));
      }
      var CB = []; for (t = 0; t < 7; t++) CB.push([8.45 + t * 0.44, 0.26 + (t % 2) * 0.05, FZ + 0.36, 0.23 + (t % 3) * 0.02]);
      var tmp = new Leaves(); crown(tmp, CB, { R: rng(91), n: sg(420, 160), L: 0.13, W: 0.085, cols: pal(['#3f6b2a', '#54842f', '#6f9e3b', '#8fb84a']), cx: 9.75, cy: 0.2, cz: FZ + 0.3, cr: 1.2, floor: 0.1 });
      var FR = rng(92), FC = pal(['#c58ad0', '#a86fc0', '#fff1e6', '#f29bb4']);
      for (t = 0; t < sg(46, 20); t++) { var q4 = CB[(FR() * 7) | 0], fa = FR() * TAU, fe = 0.2 + FR() * 1.1; var ffx = Math.cos(fa) * Math.cos(fe), ffy = Math.sin(fe), ffz = Math.abs(Math.sin(fa)) * Math.cos(fe); tmp.flower(q4[0] + ffx * q4[3] * 1.1, q4[1] + ffy * q4[3] * 1.05, q4[2] + ffz * q4[3] * 1.1, ffx, ffy, ffz, 0.045, FC[(FR() * 4) | 0], [0.95, 0.7, 0.2]); }
      tmp.mirrorInto(archLeaf);
    })();

    // Rommet bak døra: x ±3, z −9,3…−13, h 3. Mørkt; siktlinja |x| < 0,7, y 0–2,3 holdes fri.
    var room = new Parts();
    (function buildRoom() {
      var cw = '#43352c', cb = '#2a1d16';
      room.add(plane(6, 3), cw, mtx(0, 1.5, -13));
      room.add(plane(3.7, 3), cw, mtx(-3, 1.5, -11.15, 0, Math.PI / 2, 0), 0.92);
      room.add(plane(3.7, 3), cw, mtx(3, 1.5, -11.15, 0, -Math.PI / 2, 0), 0.92);
      room.add(plane(2.4, 3), cw, mtx(-1.8, 1.5, -9.3, 0, Math.PI, 0), 0.85);
      room.add(plane(2.4, 3), cw, mtx(1.8, 1.5, -9.3, 0, Math.PI, 0), 0.85);
      room.add(plane(1.2, 0.7), cw, mtx(0, 2.65, -9.3, 0, Math.PI, 0), 0.85);
      // gulvlister
      room.add(box(6, 0.1, 0.02), cb, mtx(0, 0.05, -12.99));
      room.add(box(0.02, 0.1, 3.7), cb, mtx(-2.99, 0.05, -11.15));
      room.add(box(0.02, 0.1, 3.7), cb, mtx(2.99, 0.05, -11.15));
      // dør med karm på bakveggen (utenfor siktlinja, x = −1,9)
      room.add(box(0.08, 2.15, 0.05), '#463d35', mtx(-2.39, 1.075, -12.975));
      room.add(box(0.08, 2.15, 0.05), '#463d35', mtx(-1.41, 1.075, -12.975));
      room.add(box(1.06, 0.08, 0.05), '#463d35', mtx(-1.9, 2.19, -12.975));
      room.add(cbox(0.9, 2.1, 0.04, 0.01, 1), '#2f2721', mtx(-1.9, 1.05, -12.98));
      room.add(sph(0.025, 8, 6), '#6b5a3a', mtx(-1.55, 1.0, -12.95));
      // knaggrekke på høyre sidevegg
      room.add(cbox(0.04, 0.12, 1.1, 0.01, 1), '#4a3f35', mtx(2.97, 1.68, -11.3));
      for (var k = 0; k < 4; k++) {
        room.add(cyl(0.012, 0.012, 0.1, 6), '#2a2420', mtx(2.92, 1.68, -10.9 - k * 0.27, 0, 0, Math.PI / 2));
        room.add(sph(0.02, 8, 6), '#2a2420', mtx(2.87, 1.68, -10.9 - k * 0.27));
      }
      // en jakke på knaggen (myk klump, mørk)
      room.add(lump(0.16, 10, 8, 0.12, 2.2, 9), '#2c3136', mtx(2.86, 1.35, -11.17, 0, 0, 0, 0.6, 1.9, 1.0));
    })();
    var roomMat = vmat(0.85);
    mesh(room.build(), roomMat, root, { cast: true }).name = 'rom';
    var floorG = plane(6, 3.7); floorG.rotateX(-Math.PI / 2); floorG.translate(0, 0.002, -11.15);
    mesh(look.geo(floorG), look.mat('ground', '#ffffff', { map: tex.wood, rough: 0.55 }), root, { cast: false }).name = 'rom-gulv';

    var archMesh = mesh(arch.build({ uvm: 1.6, ao: function (x, y, z) { return z > -9.2 && z < -8.3 && y < 0.7 ? 0.82 + 0.18 * smooth(0, 0.5, y) : 1; } }), vmat(0.66, tex.grainN, 0.22), root, { cast: true });
    archMesh.name = 'fasade-detaljer'; archMesh.renderOrder = -12;
    var leafM = leafMat(look.mat('foliage', '#ffffff', { own: true, vertexColors: true, rough: 0.55 }));
    leafMesh(archLeaf, leafM, root, { cast: HI }).name = 'fasade-detaljer';

    // Tak: ekte, buede taksteiner foran og på sidene; arker, piper, mønestein og fugler. Lag 3.
    (function buildRoof() {
      var rp = new Parts(), R = rng(23), TC = pal(['#d9744a', '#cf6840', '#e08352', '#c55f3c', '#d67a55', '#bb5a40']);
      // O = venstre takfot, U langs takfoten, V oppover flaten; hjørnene klippes av gradene (inn per meter opp)
      function slope(O, Ud, V, len, S, inL, inR, detail) {
        var N = V3(0, 0, 0).crossVectors(Ud, V); if (N.y < 0) N.negate(); N.normalize();
        var ks = detail ? 4 : 2, rows = detail ? 8 : 5, pitch = detail ? 0.5 : 0.7, cols = Math.round(len / pitch), pos = [], nor = [], col = [], idx = []; pitch = len / cols;
        for (var r = 0; r < rows; r++) {
          var base = pos.length / 3, cr = []; for (var c0 = 0; c0 <= cols; c0++) { var cc = TC[(R() * TC.length) | 0], kk = 0.86 + R() * 0.24; cr.push([cc[0] * kk, cc[1] * kk, cc[2] * kk]); }
          for (var l = 0; l < 3; l++) { // 0 = skyggekant, 1 = nedre kant (løftet), 2 = øvre kant
            var v = (r + (l === 2 ? 1.06 : 0)) * S / rows - (r === 0 && l < 2 ? 0.05 : 0), lift = l === 1 ? 0.055 : l === 2 ? 0.012 : 0.0; v = Math.min(v, S);
            for (var i = 0; i <= cols * ks; i++) {
              var ci = Math.min(cols - 1, Math.floor(i / ks)), t = i / ks, ph = (t - Math.floor(t)), h = Math.pow(Math.abs(Math.sin(ph * PI)), 0.7) * 0.075, dh = Math.cos(ph * PI) * 0.62, u = clamp(t * pitch, Math.max(0, v) * inL, len - Math.max(0, v) * inR);
              pos.push(O.x + Ud.x * u + V.x * v + N.x * (h + lift), O.y + Ud.y * u + V.y * v + N.y * (h + lift), O.z + Ud.z * u + V.z * v + N.z * (h + lift));
              var nx = l ? N.x - Ud.x * dh - V.x * 0.18 : -V.x + N.x * 0.2, ny = l ? N.y - Ud.y * dh - V.y * 0.18 : -V.y + N.y * 0.2, nz = l ? N.z - Ud.z * dh - V.z * 0.18 : -V.z + N.z * 0.2, nl = Math.hypot(nx, ny, nz); nor.push(nx / nl, ny / nl, nz / nl);
              var ks2 = (l === 0 ? 0.3 : l === 1 ? 1.08 : 0.72) * (0.62 + 0.38 * smooth(0, 0.05, h)); col.push(cr[ci][0] * ks2, cr[ci][1] * ks2, cr[ci][2] * ks2);
            }
          }
          var m = cols * ks + 1;
          for (l = 0; l < 2; l++) for (i = 0; i < m - 1; i++) { var a = base + l * m + i, b = a + m; idx.push(a, a + 1, b + 1, a, b + 1, b); }
        }
        rp.add(fixWinding(mk(pos, nor, null, idx, col)), '#ffffff');
      }
      var E = [[-12.6, 7.16, -8.34], [12.6, 7.16, -8.34], [12.6, 7.16, -14.66], [-12.6, 7.16, -14.66]], Rg = [[-9.45, 8.5, -11.5], [9.45, 8.5, -11.5]];
      var dz = 3.16, dy = 1.34, S = Math.hypot(dz, dy), inx = 3.15 / S;
      slope(V3(-12.6, 7.16, -8.34), V3(1, 0, 0), V3(0, dy / S, -dz / S), 25.2, S, inx, inx, HI);
      var S2 = Math.hypot(3.15, dy), in2 = 3.16 / S2;
      slope(V3(12.6, 7.16, -8.34), V3(0, 0, -1), V3(-3.15 / S2, dy / S2, 0), 6.32, S2, in2, in2, HI);
      slope(V3(-12.6, 7.16, -14.66), V3(0, 0, 1), V3(3.15 / S2, dy / S2, 0), 6.32, S2, in2, in2, HI);
      function tri(a, b, c, col, k) { var g = mk(a.concat(b, c), null, null, [0, 1, 2]); g.computeVertexNormals(); rp.add(g, col, null, k); }
      tri(E[2], E[3], Rg[0], '#c96a45', 1); tri(E[2], Rg[0], Rg[1], '#c96a45', 1);
      tri(E[0], E[3], E[2], '#8a6a4a', 0.6); tri(E[0], E[2], E[1], '#8a6a4a', 0.6);
      // mønestein langs møne og grader
      function ridge(a, b, n) { var d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), q = new T.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize()); for (var i = 0; i < n; i++) { var g = cyl(0.115, 0.14, L / n * 1.12, sg(7, 5), true), t = (i + 0.5) / n; g.applyMatrix4(new T.Matrix4().compose(V3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.045, a[2] + (b[2] - a[2]) * t), q, V3(1, 1, 1))); _c.setRGB(1, 1, 1); rp.add(g, ['#cf6840', '#d9744a', '#c55f3c'][i % 3], null, 0.92 + R() * 0.14); } }
      ridge(Rg[0], Rg[1], sg(38, 14)); [[0, 0], [1, 1], [2, 1], [3, 0]].forEach(function (q) { ridge(E[q[0]], Rg[q[1]], sg(12, 5)); });
      for (var s = -1; s <= 1; s += 2) {
        rp.add(lathe([[0, 0], [0.15, 0], [0.12, 0.1], [0.05, 0.16], [0.09, 0.26], [0.1, 0.33], [0.05, 0.42], [0.015, 0.6], [0, 0.62]], sg(12, 7)), C.pipe, mtx(s * 9.45, 8.55, -11.5));
        // pipe med krage og potter
        rp.add(cbox(0.86, 1.5, 0.7, 0.05), '#d08a66', mtx(s * 6.2, 8.65, -12.3)); rp.add(cbox(1.04, 0.16, 0.88, 0.05), C.trim, mtx(s * 6.2, 9.42, -12.3)); rp.add(cbox(0.96, 0.1, 0.8, 0.04), C.trim, mtx(s * 6.2, 9.2, -12.3));
        [-0.22, 0.22].forEach(function (ox) { rp.add(lathe([[0, 0], [0.13, 0], [0.105, 0.1], [0.095, 0.28], [0.125, 0.33], [0.125, 0.38], [0.09, 0.38], [0.08, 0.2], [0, 0.2]], sg(12, 6)), '#c9683f', mtx(s * 6.2 + ox, 9.5, -12.3)); });
        // arker
        [3.75, 8.75].forEach(function (ax) {
          var x = s * ax, zf = -9.72, y0 = 7.62;
          rp.add(cbox(1.1, 1.0, 1.7, 0.04), '#f4dca8', mtx(x, y0 + 0.34, zf - 0.85));
          var ap = archPath(0.62, 0.72, 0.17, sg(8, 4)); rp.add(sweep(ap, [[-0.03, 0.02], [0, 0.05], [0.03, 0.065], [0.11, 0.065], [0.13, 0]]), C.trim, mtx(x, y0 + 0.38, zf)); rp.add(cbox(0.94, 0.07, 0.16, 0.02), C.trim, mtx(x, y0 + 0.0, zf + 0.05)); rp.add(cbox(0.045, 0.7, 0.04, 0.01), C.frame, mtx(x, y0 + 0.38, zf + 0.02)); rp.add(cbox(0.6, 0.04, 0.04, 0.01), C.frame, mtx(x, y0 + 0.45, zf + 0.02));
          dormGlass.add(roomUV(plane(0.62, 0.72), 1, s > 0), '#ffffff', mtx(x, y0 + 0.38, zf + 0.012));
          // buet, tykt tak på arken
          var top = [], n2 = sg(12, 6); for (var i = 0; i <= n2; i++) { var t = i / n2 * 2 - 1; top.push([t * 0.72, y0 + 0.8 + 0.34 * Math.cos(t * PI / 2) - 0.02 * Math.abs(t)]); }
          rp.add(sweep(top, [[0, 0.16], [0.02, 0.2], [0.07, 0.2], [0.1, 0.17], [0.11, 0.1], [0.11, -1.75]]), '#cf6840', mtx(x, 0, zf)); rp.add(sweep(top, [[0, -1.7], [0, 0.17]]), C.trim, mtx(x, 0, zf), 0.8);
          var fr = new T.Shape(); fr.moveTo(-0.6, y0 + 0.78); for (i = 0; i <= n2; i++) fr.lineTo(top[i][0] * 0.86, top[i][1]); fr.lineTo(0.6, y0 + 0.78); rp.add(new T.ShapeGeometry(fr, 1), '#f4dca8', mtx(x, 0, zf + 0.003));
        });
      }
      // fugler på mønet
      [[-2.1, 0.5], [-1.72, -0.3], [2.6, 0.2], [4.55, -0.5], [4.9, 0.35], [5.2, 2.6]].forEach(function (b, i) {
        var y = 8.66, z = -11.5, col = ['#e9eef0', '#8b95a3', '#6d7683', '#c9ced2'][i % 4], q = 1.25; function M(dx, dy, dz, rz, sx, sy, sz2) { var m = mtx(b[0], y, z, 0, b[1], 0, q); return m.multiply(mtx(dx, dy, dz, 0, 0, rz || 0, sx, sy, sz2)); }
        rp.add(sph(1, sg(10, 6), sg(7, 4)), col, M(0, 0.09, 0, 0.35, 0.115, 0.075, 0.07)); rp.add(sph(1, sg(8, 5), sg(6, 4)), col, M(0.09, 0.175, 0, 0, 0.045, 0.045, 0.042), 0.9); rp.add(cbox(0.13, 0.02, 0.06, 0.008), col, M(-0.14, 0.055, 0, 0.35, 1, 1, 1), 0.75);
        var bk = new T.ConeGeometry(0.014, 0.045, 5); rp.add(bk, '#f0a33a', M(0.145, 0.172, 0, -PI / 2, 1, 1, 1)); rp.add(cyl(0.006, 0.006, 0.05, 4, true), '#e07a4a', M(0.01, 0.01, 0.02, 0, 1, 1, 1)); rp.add(cyl(0.006, 0.006, 0.05, 4, true), '#e07a4a', M(0.01, 0.01, -0.02, 0, 1, 1, 1));
      });
      rp.add(plane(6, 3.7), '#3a2c22', mtx(0, 3, -11.15, PI / 2, 0, 0), 0.6);   // himling i rommet
      var roof = mesh(rp.build({ uvm: 1.4 }), vmat(0.7, tex.grainN, 0.45), root, { cast: true, layer: 3 });
      roof.name = 'tak'; W.ceiling.push(roof);
    })();

    var GLASS = { warm: '#ffb45a', cool: '#ffd9a0', dim: '#7a4a20' };
    ['warm', 'cool', 'dim'].forEach(function (k) {
      var m = look.mat('emissive', '#ffffff', { own: true, map: tex.roomsDay, rough: 0.12, emissive: GLASS[k], emissiveIntensity: 0 });
      m.emissiveMap = tex.roomsLit; W.windowMats.push(m);
      mesh(glassP[k].build({ uv: true }), m, root, { cast: false }).name = 'vindusglass-' + k;
      if (k === 'warm') { var dg = mesh(dormGlass.build({ uv: true }), m, root, { cast: false, layer: 3 }); dg.name = 'vindusglass-warm'; W.ceiling.push(dg); }
    });

    /* =================================================================
     * 3. Alléen: lykter med lyslenker, høsttrær, løv, sykler, lyspøler, glorier
     * ================================================================= */
    var LAMP_X = [6, 10, 14, 18, 22, 26, 30], LAMP_Z = [-2.5, 2.5];
    function lampParts(P, x, z, near) {
      var s1 = near ? sg(20, 9) : sg(8, 6), M = mtx(x, 0, z), k;
      P.add(lathe([[0.0, 0.0], [0.25, 0], [0.26, 0.05], [0.235, 0.1], [0.17, 0.13], [0.155, 0.2], [0.17, 0.27], [0.15, 0.35], [0.09, 0.47], [0.075, 0.6], [0.1, 0.64], [0.1, 0.69], [0.068, 0.73]], s1), lampPost, M);
      P.add(lathe([[0.066, 0.72], [0.056, 1.6], [0.05, 3.3]], s1), lampPost, M);
      P.add(lathe([[0.05, 3.28], [0.088, 3.32], [0.088, 3.38], [0.05, 3.42], [0.055, 3.55], [0.08, 3.62], [0.16, 3.74], [0.175, 3.79], [0.16, 3.82], [0, 3.82]], s1), lampPost, M);
      if (near) P.add(lathe([[0.066, 2.0], [0.085, 2.03], [0.085, 2.08], [0.058, 2.11]], s1), lampPost, M);
      for (var c = 0; c < 6; c++) { var a = c / 6 * TAU, ca = Math.cos(a), sa = Math.sin(a); P.add(near ? tube([[x + ca * 0.135, 3.8, z + sa * 0.135], [x + ca * 0.165, 4.0, z + sa * 0.165], [x + ca * 0.185, 4.2, z + sa * 0.185]], 0.013, 3, 5) : cyl(0.013, 0.013, 0.41, 4, true), lampPost, near ? null : mtx(x + ca * 0.16, 4.0, z + sa * 0.16, 0.12 * sa, 0, -0.12 * ca)); }
      // buet hatt med knopp
      P.add(lathe([[0, 4.18], [0.2, 4.18], [0.255, 4.2], [0.262, 4.225], [0.22, 4.27], [0.16, 4.33], [0.115, 4.41], [0.09, 4.45], [0.06, 4.47], [0.035, 4.5], [0.055, 4.54], [0.05, 4.585], [0.0, 4.62]], s1), lampPost, M);
      if (near) for (k = -1; k <= 1; k += 2) P.add(tube([[x, 3.35, z], [x + k * 0.13, 3.32, z], [x + k * 0.2, 3.42, z], [x + k * 0.15, 3.5, z], [x + k * 0.11, 3.44, z]], 0.014, near ? 12 : 7, near ? 6 : 4), lampPost);
    }
    function lampGlass(near) { return lathe([[0.0, -0.18], [0.115, -0.18], [0.15, 0.02], [0.172, 0.18], [0, 0.18]], near ? 16 : 7); }
    var lampP = new Parts();
    LAMP_X.forEach(function (x) { LAMP_Z.forEach(function (z) { lampParts(lampP, x, z, false); lampGP.add(lampGlass(), '#ffffff', mtx(x, 4.0, z)); }); });
    // Lyslenker og vimpler langs lykterekkene: de følger linjene inn i dybden
    (function () {
      var FL = ['#f3e2bd', '#5fa39a', '#e3b34f', '#c9705a'], n = 0;
      for (var i = 0; i < LAMP_X.length - 1; i++) LAMP_Z.forEach(function (z) {
        var xa = LAMP_X[i], pts = []; function Y(t) { return 3.36 - 0.42 * (1 - Math.pow(2 * t - 1, 2)); }
        for (var k = 0; k <= 6; k++) pts.push([xa + k / 6 * 4, Y(k / 6), z]);
        lampP.add(tube(pts, 0.009, sg(10, 6), 3), '#3a3f3c');
        for (k = 1; k < 8; k++) { var t = k / 8, x = xa + t * 4; if (k % 2) { lampP.add(cyl(0.016, 0.016, 0.04, 5, true), '#3a3f3c', mtx(x, Y(t) - 0.02, z)); lampGP.add(sph(1, sg(6, 5), sg(4, 3)), '#ffffff', mtx(x, Y(t) - 0.075, z, 0, 0, 0, 0.037, 0.045, 0.037)); } }
        for (k = 0; k < 8; k++) { var u = (k + 0.5) / 8, fx = xa + u * 4, fy = Y(u), c = FL[n++ % 4], v = [fx - 0.13, fy, z, fx + 0.13, fy, z, fx, fy - 0.27, z + 0.04]; [1, -1].forEach(function (s) { lampP.add(mk(v, [0, 0.15, s, 0, 0.15, s, 0, 0.15, s], null, s > 0 ? [0, 2, 1] : [0, 1, 2]), c); }); }
      });
    })();
    // To sykler ved bygningens hjørne
    function bike(P, M, col) {
      function A(g, c, m, k) { if (m) g.applyMatrix4(m); P.add(g, c, M, k); }
      [-0.52, 0.52].forEach(function (x) {
        A(torus(0.32, 0.028, 5, sg(20, 12)), '#4a4039', mtx(x, 0.35, 0)); A(torus(0.285, 0.012, 3, sg(18, 10)), '#d9d2c2', mtx(x, 0.35, 0));
        for (var i = 0; i < 6; i++) A(cyl(0.004, 0.004, 0.57, 3, true), '#c9c4b8', mtx(x, 0.35, 0, 0, 0, i / 6 * PI)); A(cyl(0.03, 0.03, 0.1, 7), '#b9b4a8', mtx(x, 0.35, 0, PI / 2, 0, 0));
        A(torus(0.355, 0.02, 4, sg(12, 6), PI * 0.62), col, mtx(x, 0.35, 0, 0, 0, x < 0 ? PI * 0.42 : PI * 0.05));
      });
      function T2(pts, r) { A(tube(pts, r || 0.02, sg(8, 4), sg(7, 4)), col); }
      T2([[-0.52, 0.35, 0], [-0.08, 0.32, 0]]); T2([[-0.52, 0.35, 0], [-0.2, 0.74, 0]], 0.014); T2([[-0.08, 0.32, 0], [-0.16, 0.6, 0], [-0.22, 0.84, 0]]); T2([[-0.08, 0.32, 0], [0.16, 0.45, 0], [0.34, 0.78, 0]], 0.026); T2([[0.52, 0.35, 0], [0.42, 0.6, 0], [0.33, 0.95, 0]]);
      A(tube([[0.18, 0.98, 0.27], [0.24, 1.03, 0.2], [0.34, 1.0, 0], [0.24, 1.03, -0.2], [0.18, 0.98, -0.27]], 0.014, sg(14, 7), 5), '#d9d2c2');
      A(cbox(0.27, 0.07, 0.16, 0.03), '#7a4526', mtx(-0.24, 0.88, 0, 0, 0, 0.06)); A(torus(0.075, 0.014, 4, 12), '#b9b4a8', mtx(-0.08, 0.32, 0.045));
      A(lathe([[0.0, 0], [0.1, 0], [0.13, 0.12], [0.15, 0.22], [0.14, 0.225], [0.12, 0.12], [0.09, 0.03], [0, 0.03]], sg(14, 7)), '#c69a5e', mtx(0.53, 0.72, 0)); A(cyl(0.012, 0.012, 0.2, 5), '#6a4a2a', mtx(0.42, 0.72, 0, 0, 0, 1.2));
    }
    bike(lampP, mtx(13.15, 0, -8.35, -0.1, 0.5, 0), '#d9a441'); bike(lampP, mtx(13.6, 0, -9.35, 0.12, 0.35, 0), '#6fae9f');
    mesh(lampP.build({ uvm: 2 }), vmat(0.45), root, { cast: true }).name = 'lykter';
    var lampHeadMat = look.mat('emissive', '#fff1cf', { own: true, rough: 0.25, emissive: '#ffc163', emissiveIntensity: 0 });
    W.lampHeads.push(lampHeadMat);
    mesh(lampGP.build(), lampHeadMat, root, { cast: false }).name = 'lyktehoder';

    // Glorier (ett tegnekall, kameravendt)
    var glowMat = look.mat('unlit', '#000000', { own: true, map: tex.glow, transparent: true, depthWrite: false, blending: 'additive', fog: false });
    var glows = Billboards(LAMP_X.length * 2 + 2, glowMat, root, 0);
    (function () { var i = 0; LAMP_X.forEach(function (x) { LAMP_Z.forEach(function (z) { glows.c.set([x, 4.0, z], i * 3); glows.s[i] = 1.9; i++; }); }); [-1.1, 1.1].forEach(function (x) { glows.c.set([x, 2.08, FZ + 0.25], i * 3); glows.s[i] = 1.1; i++; }); })();
    glows.mesh.name = 'glorier'; glows.mesh.renderOrder = 5;

    // Lyspøler på bakken under lyktene uten eget lys (motoren har to PointLight)
    var poolP = new Parts();
    LAMP_X.forEach(function (x) { LAMP_Z.forEach(function (z) { if (x === 6 && z === 2.5) return; var d = plane(4.6, 4.6); d.rotateX(-PI / 2); poolP.add(d, '#ffffff', mtx(x, 0.03, z)); }); });
    var poolMat = look.mat('unlit', '#000000', { own: true, map: tex.pool, transparent: true, depthWrite: false, blending: 'additive' });
    var pools = mesh(poolP.build({ uv: true }), poolMat, root, { cast: false, receive: false }); pools.name = 'lyspoler'; pools.renderOrder = 2;

    // Høsttrær i z = ±4,6 mellom lyktene; kronebunn ≥ 3,2 m
    var TREE_X = [8.8, 12, 16, 20, 24, 28], trunkP = new Parts(), crownL = [new Leaves(), new Leaves()], crownCore = new Parts();
    var AUT = [ // mørk (nede) → lys (øverst)
      pal(['#d98a2a', '#eda233', '#f7bb48', '#fdd76c']), pal(['#c2562a', '#da6f32', '#ec8f42', '#f8b45c']), pal(['#93a038', '#b3b440', '#d2c64c', '#ecd966']), pal(['#b0402e', '#c95434', '#de7440', '#f09c56']), pal(['#cf992c', '#e8b638', '#f7d052', '#fde586']), pal(['#74963a', '#93ad42', '#b4c04e', '#d3d062'])];
    function coreCol(k) { var a = mixc(AUT[k][0], AUT[k][1], 0.5); return new T.Color().setRGB(a[0] * 0.66, a[1] * 0.6, a[2] * 0.6); }
    var ORDER = [0, 3, 2, 4, 1, 0, 4, 1, 5, 3, 0, 2];
    (function buildTrees() {
      var R = rng(101), n = 0;
      TREE_X.forEach(function (x, xi) { LAMP_Z.forEach(function (lz) {
        var z = lz < 0 ? -4.6 : 4.6, kind = ORDER[n % 12], h = 3.4 + R() * 0.25, lx = (R() - 0.5) * 0.3, tw = R() * 6; n++;
        trunkP.add(limb([[0, -0.03, 0], [lx * 0.4, 0.7, 0.05], [-lx * 0.4, 2.0, -0.05], [lx * 0.5, h, 0], [lx * 0.6, h + 0.9, 0.05]], function (t, a) { var fl = Math.exp(-t * 15); return (0.155 - t * 0.075) * (1 + 0.09 * Math.sin(a * 5 + t * 6 + tw)) + fl * (0.14 + 0.1 * Math.max(0, Math.sin(a * 4 + tw))); }, sg(12, 7), sg(11, 7)), '#96714e', mtx(x, 0, z));
        for (var b = 0; b < 3; b++) { var ba = tw + b * 2.1, bc = Math.cos(ba), bs = Math.sin(ba); trunkP.add(limb([[lx * 0.4, h * 0.82, 0], [bc * 0.35, h + 0.15, bs * 0.35], [bc * 0.8, h + 0.75, bs * 0.8]], function (t) { return 0.062 - t * 0.035; }, 3, sg(6, 4)), '#87633f', mtx(x, 0, z)); }
        // ring av stein med jord rundt stammen
        // krone: store klumper + mange små i overflaten
        var S = xi === 0 ? 0.92 : 1, cy = 4.62, big = [[0, cy, 0, 1.05], [0.62, cy - 0.32, 0.3, 0.78], [-0.6, cy - 0.25, -0.28, 0.82], [0.1, cy - 0.3, -0.62, 0.72], [-0.12, cy - 0.36, 0.64, 0.72], [0.08, cy + 0.66, 0.05, 0.72]], cl = [], k;
        var ra = R() * TAU, cr = Math.cos(ra), sr = Math.sin(ra);
        big.forEach(function (q) { cl.push([x + (q[0] * cr - q[2] * sr) * S, Math.max(q[1], 3.25 + q[3] * 0.95), z + (q[0] * sr + q[2] * cr) * S, q[3] * S * (0.94 + R() * 0.12)]); });
        for (k = 0; k < sg(15, 7); k++) { var q = cl[(R() * 6) | 0], a = R() * TAU, e = R() * 1.5 - 0.45, r = 0.26 + R() * 0.2, d = q[3] * 0.88; var yy = q[1] + Math.sin(e) * d; if (yy - r < 3.2) yy = 3.2 + r; cl.push([q[0] + Math.cos(a) * Math.cos(e) * d, yy, q[2] + Math.sin(a) * Math.cos(e) * d, r]); }
        crown(crownL[x < 14 ? 0 : 1], cl, { R: R, n: sg(1180, 420), L: HI ? 0.31 : 0.46, W: HI ? 0.175 : 0.3, cols: AUT[kind], cx: x, cy: cy, cz: z, cr: 1.5, floor: 3.2 });
        cl.slice(0, 6).forEach(function (q) { crownCore.add(sph(q[3] * 0.92, sg(8, 6), sg(6, 5)), coreCol(kind), mtx(q[0], q[1], q[2])); });
      }); });
    })();
    mesh(trunkP.build({ uvm: 1.3 }), look.mat('clay', '#ffffff', { own: true, vertexColors: true, rough: 0.9, normalMap: tex.grainN, normalScale: 1.1 }), root, { cast: true }).name = 'stammer';
    mesh(crownCore.build({ ao: function (x, y) { return 0.7 + 0.3 * smooth(3.3, 5.4, y); } }), look.mat('foliage', '#ffffff', { own: true, vertexColors: true }), root, { cast: true }).name = 'trekroner';
    var crownM = leafMat(look.mat('foliage', '#ffffff', { own: true, vertexColors: true, rough: 0.55 }));
    crownL.forEach(function (LV) { leafMesh(LV, crownM, root, { cast: true }).name = 'trekroner'; });

    // Løv og gress på bakken (aldri i gangveien, på plassen eller ved bord, benk og dør)
    (function () {
      var R = rng(55), LV = new Leaves(), all = [].concat(AUT[0], AUT[1], AUT[3], AUT[4]), GR = pal(['#7f9a3c', '#9aae48', '#b3b754', '#66852f']), n = 0, i;
      function free(x, z, m) { var r = Math.hypot(x, z); if (r < 5.65 + m) return false; if (x > 3.4 && x < 35.6 && Math.abs(z) < 2.12 + m) return false; if (Math.hypot(x + 6, z - 2) < 1.9) return false; if (z < -8.9 && Math.abs(x) < 12.4) return false; if (Math.abs(x + 2) < 1.3 && z < -6.6 && z > -8.6) return false; if (Math.abs(x) < 1.6 && z < -5) return false; return true; }
      function litter(cx, cz, sx, sz, cnt) { for (var j = 0; j < cnt; j++) { var a = R() * TAU, rr = Math.pow(R(), 0.65), x = cx + Math.cos(a) * rr * sx, z = cz + Math.sin(a) * rr * sz; if (!free(x, z, 0)) continue;
        var fx = (R() - 0.5) * 0.7, fz = (R() - 0.5) * 0.7, l = Math.hypot(fx, 1, fz), t = R() * TAU, L = 0.09 + R() * 0.08, y = 0.014 + R() * 0.022 + (Math.hypot(x, z) > 25 ? 0.03 : 0);
        LV.leaf(x, y, z, fx / l, 1 / l, fz / l, Math.cos(t), 0, Math.sin(t), L, L * 0.72, all[(R() * all.length) | 0], 0.8 + R() * 0.35, fx * 0.5 / l, 0.95, fz * 0.5 / l, 0.22); n++; } }
      TREE_X.forEach(function (x) { litter(x, -4.5, 1.7, 1.7, sg(60, 22)); litter(x, 4.5, 1.7, 1.7, sg(60, 22)); });
      for (i = 0; i < 9; i++) litter(4.5 + i * 3.5, i % 2 ? 2.35 : -2.35, 1.3, 0.22, sg(16, 6));                // langs kantsteinen
      for (i = 0; i < 7; i++) { var a = 0.5 + i * 0.83; litter(Math.cos(a) * 5.75, Math.sin(a) * 5.75, 0.8, 0.8, sg(12, 5)); }   // langs plasskanten
      for (i = 0; i < 24; i++) { var b = i / 24 * TAU + R() * 0.2; litter(Math.cos(b) * 24.6, Math.sin(b) * 24.6, 1.8, 1.8, sg(14, 5)); }
      for (i = 0; i < sg(220, 70); i++) { var c = R() * TAU, d = 6.5 + R() * 18; litter(Math.cos(c) * d, Math.sin(c) * d, 0.5, 0.5, 1); }
      litter(-11.4, -7.6, 0.8, 0.5, sg(20, 8)); litter(11.4, -7.6, 0.8, 0.5, sg(20, 8));
      // gress rundt stammer og langs plenkanten
      TREE_X.forEach(function (x) { [-4.6, 4.6].forEach(function (z) { for (var j = 0; j < sg(9, 4); j++) { var t = j / sg(9, 4) * TAU + R(); tuft(LV, R, x + Math.cos(t) * 0.34, z + Math.sin(t) * 0.34, 0.2, 6, GR, 0.09, 0); } }); });
      for (i = 0; i < sg(120, 50); i++) { var g = R() * TAU, gr = 25.2 + Math.pow(R(), 1.7) * 7, gx = Math.cos(g) * gr, gz = Math.sin(g) * gr; if (gx > 0 && Math.abs(gz) < 2.4) continue; tuft(LV, R, gx, gz, 0.2 + R() * 0.16, 7, GR, 0.16, 0.02); }
      var FC = pal(['#fff4e0', '#ffd45e', '#e9a0c0']);
      for (i = 0; i < sg(90, 0) && HI; i++) { var f = R() * TAU, fr = 25.6 + R() * 6, x = Math.cos(f) * fr, z = Math.sin(f) * fr; if (x > 0 && Math.abs(z) < 2.6) continue; LV.flower(x, 0.17 + R() * 0.1, z, (R() - 0.5) * 0.4, 0.95, (R() - 0.5) * 0.4, 0.06, FC[(R() * 3) | 0], [0.9, 0.5, 0.05]); }
      leafMesh(LV, leafM, root, { cast: false }).name = 'blader';
    })();

    // Lyktenes lys: to PointLight (motoren styrer styrken)
    [[2.5, 3.7, -3], [6, 3.7, 2.5]].forEach(function (p) {
      var pl = new T.PointLight('#ffc879', 0, 14, 1.6); pl.position.set(p[0], p[1], p[2]); root.add(pl); W.lampLights.push(pl);
    });

    /* =================================================================
     * 4. Kulisser: hager og trær (r 31–36), småhus i to rekker (r 39–47), åser og kirketårn (r 64–82)
     * ================================================================= */
    var KUL_F = [0.0, 0.03, 0.13, 0.24];     // luftperspektiv per lag
    var kulMeshes = [], kulNight = new Parts();
    flatBox = true;
    (function buildKulisser() {
      // hvert lag deles i fire sektorer, så det som er utenfor bildet ikke tegnes
      var R = rng(2027), NQ = HI ? 8 : 4, S1 = [], S2 = [], S3 = [], SL = [], P4 = new Parts(), qi; for (qi = 0; qi < NQ; qi++) { S1.push(new Parts()); S2.push(new Parts()); S3.push(new Parts()); SL.push(new Leaves()); }
      function sec(L, a) { return L[Math.floor(((a / TAU) % 1 + 1) % 1 * NQ)]; }
      var HOUSE = ['#f0d6a4', '#e6a68c', '#f5ecd8', '#a9cbbd', '#e9c06e', '#cfdce4', '#d98f78', '#f2dfc0', '#b9cfa2'], ROOF = ['#c4623f', '#a9523c', '#d27a4e', '#6f7f8c', '#8c5a4a', '#b8583a'], DOOR = ['#2f7f7a', '#b5503a', '#3f5f8a', '#5f7a3a', '#e0b04a'];
      var WHT = '#fff6e4', lastH = -1;
      function house(P, a, r, w, h, d, far) {
        var x = Math.sin(a) * (r + d / 2), z = Math.cos(a) * (r + d / 2), M = mtx(x, 0, z, 0, a + PI, 0), hi = (R() * HOUSE.length) | 0; if (hi === lastH) hi = (hi + 3) % HOUSE.length; lastH = hi;
        var wall = HOUSE[hi], rc = ROOF[(R() * ROOF.length) | 0], front = R() < 0.55, i, s;
        function A(g, col, m, k) { if (m) g.applyMatrix4(m); P.add(g, col, M, k); }
        var span = front ? w : d, run = front ? d : w, hr = span * (0.42 + R() * 0.16), ry = front ? 0 : PI / 2;
        // kropp med gavl
        var sh = new T.Shape(); sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(span / 2, h); sh.lineTo(0, h + hr); sh.lineTo(-span / 2, h); sh.lineTo(-span / 2, 0);
        var bg = new T.ExtrudeGeometry(sh, { depth: run, bevelEnabled: false, steps: 1 }); bg.translate(0, 0, -run / 2); A(bg, wall, mtx(0, 0, 0, 0, ry, 0));
        A(cbox(w + 0.16, 0.55, d + 0.16, 0.05), '#a89680', mtx(0, 0.2, 0));
        // tykt tak med tre trinn på hver side og sval i takfoten
        var L = Math.hypot(span / 2, hr) + 0.55, ang = Math.atan2(hr, span / 2), st = far ? 1 : 3;
        for (s = -1; s <= 1; s += 2) for (i = 0; i < st; i++) {
          var l2 = L / st * 1.12, t = (i + 0.5) / st * L - 0.0, sag = far ? 0 : (i === 0 ? 0.1 : i === 1 ? -0.02 : 0);
          var g = cbox(l2, 0.26, run + 0.8, 0.07); g.applyMatrix4(mtx(s * (span / 2 + 0.55 * Math.cos(ang) - t * Math.cos(ang)), h - 0.55 * Math.sin(ang) + t * Math.sin(ang) + 0.1 + (st - i) * 0.045, 0, 0, 0, -s * (ang - sag)));
          A(g, rc, mtx(0, 0, 0, 0, ry, 0), 0.92 + R() * 0.14);
        }
        A(cbox(0.34, 0.22, run + 0.9, 0.08), rc, mtx(0, h + hr + 0.2, 0, 0, ry, 0), 0.85);
        var chx = (R() - 0.5) * w * 0.4; A(cbox(0.75, 1.9, 0.75, 0.06), '#c98a6a', mtx(chx, h + hr * 0.75, -d * 0.18)); if (!far) A(cbox(0.95, 0.2, 0.95, 0.06), WHT, mtx(chx, h + hr * 0.75 + 0.95, -d * 0.18));
        // vinduer: hvit ramme, glass, post, brett – og dør
        var fl = Math.max(1, Math.round((h - 0.6) / 2.7)), cols = Math.max(2, Math.round(w / 2.3)), dc = (R() * cols) | 0;
        function win(wx, wy, ww, wh) {
          A(far ? plane(ww + 0.3, wh + 0.3) : box(ww + 0.3, wh + 0.3, 0.14), WHT, mtx(wx, wy, d / 2 + (far ? 0.06 : 0.03))); A(plane(ww, wh), '#5f7c92', mtx(wx, wy, d / 2 + 0.105), 0.9);
          if (!far) { A(plane(0.08, wh), WHT, mtx(wx, wy, d / 2 + 0.115)); A(plane(ww, 0.08), WHT, mtx(wx, wy + wh * 0.15, d / 2 + 0.115)); A(box(ww + 0.5, 0.14, 0.32), R() < 0.4 ? '#c0663f' : WHT, mtx(wx, wy - wh / 2 - 0.14, d / 2 + 0.12)); }
          if (R() < 0.42) { var q = plane(ww * 0.96, wh * 0.96); q.applyMatrix4(mtx(wx, wy, d / 2 + 0.13)); kulNight.add(q, '#ffffff', M); }
        }
        for (var f = 0; f < fl; f++) for (i = 0; i < cols; i++) {
          var wx = -w / 2 + (i + 0.5) * w / cols, wy = 1.65 + f * 2.75;
          if (!f && i === dc) { A(cbox(1.4, 2.5, 0.2, 0.06), WHT, mtx(wx, 1.25, d / 2 + 0.05)); A(cbox(1.02, 2.15, 0.2, 0.05), DOOR[(R() * 5) | 0], mtx(wx, 1.1, d / 2 + 0.09)); if (!far) { A(cbox(1.9, 0.16, 0.9, 0.06), rc, mtx(wx, 2.65, d / 2 + 0.45, 0.18, 0, 0)); A(cbox(1.7, 0.24, 0.9, 0.05), '#b8a68e', mtx(wx, 0.1, d / 2 + 0.45)); } }
          else win(wx, wy, 0.85, 1.15);
        }
        if (front) win(0, h + hr * 0.36, 0.8, 0.95); else if (!far) { // ark
          A(cbox(1.7, 1.6, 2.2, 0.06), wall, mtx(0, h + hr * 0.42, d * 0.27)); var dg = cbox(2.1, 0.2, 2.4, 0.07); A(dg, rc, mtx(0, h + hr * 0.42 + 0.9, d * 0.27, 0.12, 0, 0)); A(cbox(1.1, 1.1, 0.12, 0.04), WHT, mtx(0, h + hr * 0.45, d * 0.27 + 1.12)); A(plane(0.8, 0.8), '#5f7c92', mtx(0, h + hr * 0.45, d * 0.27 + 1.19));
        }
      }
      var TC = [AUT[0], AUT[1], AUT[2], AUT[3], AUT[5], AUT[4], AUT[2]], CK = [0, 1, 2, 3, 5, 4, 2];
      function tree(a, r, h, fir) {
        var P1 = sec(S1, a), LV = sec(SL, a);
        var x = Math.sin(a) * r, z = Math.cos(a) * r, i, n = HI ? 230 : 60;
        P1.add(limb([[x, 0, z], [x + 0.1, h * 0.25, z], [x, h * 0.55, z]], function (t) { return 0.24 - t * 0.1 + 0.18 * Math.exp(-t * 9); }, 5, 6), '#8a6748');
        if (fir) { for (i = 0; i < 4; i++) { var cr = h * (0.27 - i * 0.055), cy = h * (0.18 + i * 0.2); P1.add(new T.ConeGeometry(cr, h * 0.36, sg(10, 6), 1), '#4f7352', mtx(x, cy + h * 0.16, z, 0, i, 0), 0.8 + i * 0.09); } return; }
        var k = (R() * TC.length) | 0, c = h * 0.27, cl = [[x, h * 0.66, z, c], [x + c * 0.6, h * 0.56, z + c * 0.3, c * 0.72], [x - c * 0.6, h * 0.58, z - c * 0.2, c * 0.75], [x + c * 0.1, h * 0.56, z - c * 0.6, c * 0.7], [x, h * 0.85, z, c * 0.62]];
        cl.forEach(function (q) { P1.add(sph(q[3] * 0.88, sg(6, 5), 4), coreCol(CK[k]), mtx(q[0], q[1], q[2]), 1.25); });
        crown(LV, cl, { R: R, n: n, L: c * (HI ? 0.42 : 0.7), W: c * (HI ? 0.25 : 0.5), cols: TC[k], cx: x, cy: h * 0.66, cz: z, cr: c * 1.35 });
      }
      function inAlley(a, r, m) { return Math.sin(a) > 0 && Math.abs(Math.cos(a)) * r < m; }
      // trær i hagene
      var a = 0.1; while (a < TAU) { var rr = 30.5 + R() * 4.5; if (!inAlley(a, rr, 6.5)) tree(a, rr, 5.6 + R() * 2.6, R() < 0.16); a += (6.4 + R() * 5) / 33; }
      // stakittgjerde og hekk i r 36,8 (åpning der alléen ender)
      var nm = sg(76, 40), GR = pal(['#4c7a2c', '#6d9438', '#8fb04a']);
      for (var i = 0; i < nm; i++) {
        var am = (i + 0.5) / nm * TAU, len = 2 * 36.8 * Math.sin(PI / nm), hx = Math.sin(am) * 36.8, hz = Math.cos(am) * 36.8; if (inAlley(am, 36.8, 3.2)) continue; var P1 = sec(S1, am), LV = sec(SL, am);
        if ((i >> 2) % 3 < 2) { // hvitt stakitt
          P1.add(box(len, 0.09, 0.07), WHT, mtx(hx, 0.75, hz, 0, am, 0)); P1.add(box(len, 0.09, 0.07), WHT, mtx(hx, 0.35, hz, 0, am, 0));
          if (HI) for (var p = 0; p < 9; p++) { var off = (p + 0.5) / 9 * len - len / 2, st = new T.CylinderGeometry(0.1, 0.1, 1.05, 4, 1, true); P1.add(st, WHT, mtx(hx + Math.cos(am) * off, 0.55, hz - Math.sin(am) * off, 0, am + PI / 4, 0, 1, 1, 0.55), 0.96); }
        } else { P1.add(cbox(len + 0.1, 1.25, 0.9, 0.3), '#5c8a36', mtx(hx, 0.6, hz, 0, am, 0)); if (HI) for (p = 0; p < 40; p++) { var u = (R() - 0.5) * len, v = R(), topd = R() < 0.4, fy = topd ? 0.95 : 0.3, inn = topd ? (R() - 0.5) * 0.8 : -0.47; var dx2 = -Math.sin(am), dz2 = -Math.cos(am), nf = Math.hypot(fy, topd ? 0.3 : 0.95); LV.leaf(hx + Math.cos(am) * u - dx2 * inn, topd ? 1.26 : 0.1 + v * 1.1, hz - Math.sin(am) * u - dz2 * inn, dx2 * (topd ? 0.3 : 0.95) / nf, fy / nf, dz2 * (topd ? 0.3 : 0.95) / nf, R() - 0.5, -0.4, R() - 0.5, 0.34, 0.2, GR[(R() * 3) | 0], 0.75 + 0.35 * v, dx2 * 0.6, 0.7, dz2 * 0.6); } }
      }
      // småhus
      a = 0.02; while (a < TAU - 0.12) { var w2 = 6.5 + R() * 3.6; if (!inAlley(a, 40, 6.5)) house(sec(S2, a), a, 39.2 + R() * 1.4, w2, 3.4 + (R() < 0.5 ? 2.8 : 0) + R() * 0.6, 6 + R() * 1.6, false); a += (w2 + 2.2 + R() * 3.4) / 42; }
      a = 0.12; while (a < TAU) { var w3 = 7.5 + R() * 4; if (!inAlley(a, 49, 7)) house(sec(S3, a), a, 48.5 + R() * 2, w3, 6.2 + R() * 2.6, 7, true); a += (w3 + 2 + R() * 5) / 50; }
      // åser i to lag og et kirketårn
      function hills(r0, hb, amp, fr, seed, c0, c1) {
        var n = sg(120, 60), rows = 4, pos = [], nor = [], col = [], idx = [], A0 = lin(c0), A1 = lin(c1);
        for (var i = 0; i <= n; i++) { var a = (i % n) / n * TAU, sx = Math.sin(a), cz = Math.cos(a), hh = hb + amp * (noise3(sx * fr + 5, cz * fr + 5, 1, seed) * 1.5 - 0.35) + 0.7 * noise3(sx * fr * 9, cz * fr * 9, 4, seed);
          for (var j = 0; j < rows; j++) { var t = j / (rows - 1), rr = r0 + t * 13, y = -0.5 + hh * Math.sin(t * PI / 2); pos.push(sx * rr, y, cz * rr); var ny = 0.45 + 0.5 * t; nor.push(-sx * (1 - ny), ny, -cz * (1 - ny)); var c = mixc(A0, A1, clamp(t * 0.7 + (noise3(sx * 14, cz * 14, t * 3, seed) - 0.5) * 0.9, 0, 1)); col.push(c[0], c[1], c[2]); } }
        for (i = 0; i < n; i++) for (j = 0; j < rows - 1; j++) { var q = i * rows + j, s = q + rows; idx.push(q, s, s + 1, q, s + 1, q + 1); }
        P4.add(fixWinding(mk(pos, nor, null, idx, col)), '#ffffff');
      }
      hills(58, 4.6, 6, 1.7, 3, '#8fa445', '#d9ad4a'); hills(70, 9, 11, 2.1, 8, '#7fa468', '#a9bd78');
      // små, runde høsttrær oppover åsen
      for (var ht = 0; ht < sg(170, 60); ht++) { var ha = R() * TAU; if (Math.abs(ha - PI / 2) < 0.3) continue; var t0 = 0.12 + R() * 0.72, hsx = Math.sin(ha), hcz = Math.cos(ha), hH = 4.6 + 6 * (noise3(hsx * 1.7 + 5, hcz * 1.7 + 5, 1, 3) * 1.5 - 0.35) + 0.35, hy = -0.5 + hH * Math.sin(t0 * PI / 2), hr = 0.8 + R() * 0.8, hk = AUT[(R() * 6) | 0][1 + (R() * 2 | 0)]; P4.add(sph(hr, 6, 4), new T.Color().setRGB(hk[0] * 0.8, hk[1] * 0.8, hk[2] * 0.8), mtx(hsx * (58 + t0 * 13), hy + hr * 0.7, hcz * (58 + t0 * 13), 0, R() * 6, 0, 1, 1.15, 1)); }
      (function tower(a, r) { var x = Math.sin(a) * r, z = Math.cos(a) * r, M = mtx(x, 7, z, 0, a + PI, 0); function A(g, c, m) { if (m) g.applyMatrix4(m); P4.add(g, c, M); }
        A(cbox(3.4, 9, 3.4, 0.1), '#fbf0dc', mtx(0, 4.5, 0)); A(cbox(3.9, 0.5, 3.9, 0.12), '#e9d8ba', mtx(0, 9, 0)); A(cbox(2.8, 2.2, 2.8, 0.1), '#fbf0dc', mtx(0, 10.2, 0)); A(plane(1.0, 1.5), '#6a7f8c', mtx(0, 10.2, 1.42)); A(plane(0.8, 1.8), '#6a7f8c', mtx(0, 6, 1.72));
        A(lathe([[2.3, 11.2], [2.2, 11.5], [1.3, 12.4], [0.75, 13.6], [0.45, 15.2], [0.1, 18], [0, 18]], 8), '#4f9a8f', mtx(0, 0, 0, 0, PI / 8, 0)); var nave = new T.Shape(); nave.moveTo(-3, 0); nave.lineTo(3, 0); nave.lineTo(3, 4.4); nave.lineTo(0, 7.6); nave.lineTo(-3, 4.4); nave.lineTo(-3, 0); var ng = new T.ExtrudeGeometry(nave, { depth: 9, bevelEnabled: false }); A(ng, '#fbf0dc', mtx(-1.7, 0, -1, 0, -PI / 2, 0));
        [-1, 1].forEach(function (s) { A(cbox(4.7, 0.35, 9.6, 0.1), '#b8583a', mtx(-6.1, 6.05, -1 + s * 1.62, 0, PI / 2, 0).multiply(mtx(0, 0, 0, 0, 0, s * 0.82))); }); })(-0.62, 66);
      [S1, S2, S3, [P4]].forEach(function (L, k) {
        var m = look.mat('clay', '#ffffff', { own: true, vertexColors: true, emissive: '#000000', emissiveIntensity: 1, rough: 0.85 }); kulMeshes.push(m);
        L.forEach(function (P) { mesh(P.build({ ao: k === 3 ? null : function (x, y) { return 0.8 + 0.2 * smooth(0, 1.6, y); } }), m, root, { cast: false, receive: false }).name = 'kulisser-' + (k + 1); });
      });
      var lm = leafMat(look.mat('foliage', '#ffffff', { own: true, vertexColors: true, emissive: '#000000', emissiveIntensity: 1 })); kulMeshes.push(lm); KUL_F.push(KUL_F[0]);
      SL.forEach(function (LV) { leafMesh(LV, lm, root, { cast: false, receive: false }).name = 'kulisser-5'; });
    })();
    flatBox = false;
    var kulNightMat = look.mat('unlit', '#000000', { own: true, transparent: true, depthWrite: false, blending: 'additive' });
    var kulNightMesh = mesh(kulNight.build(), kulNightMat, root, { cast: false, receive: false });
    kulNightMesh.name = 'kulisser-6';

    /* =================================================================
     * 5. Himmel: kuppel med gradient og solglød, skyer, stjerner (lag 3, fog: false)
     * ================================================================= */
    var dome, domeEl, domeSun, clouds, stars;
    (function buildSky() {
      var g = new T.SphereGeometry(90, sg(40, 24), sg(24, 14)), P = g.attributes.position, sd = V3(22, 3.2, 7).normalize(), v = V3(0, 0, 0);
      domeEl = new Float32Array(P.count); domeSun = new Float32Array(P.count);
      for (var i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); domeEl[i] = v.y; domeSun[i] = Math.max(0, v.dot(sd)); }
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(P.count * 3), 3)); g.deleteAttribute('uv');
      dome = mesh(look.geo(g), look.mat('unlit', '#ffffff', { own: true, vertexColors: true, side: 'back', fog: false, depthWrite: false }), root, { cast: false, receive: false, layer: 3 });
      dome.renderOrder = -100; dome.frustumCulled = false; dome.name = 'himmel';
      // to belter: store skyer lavt, mindre høyere opp. [asimut, høyde°, bredde, variant]
      var R = rng(812), cp = new Parts(), k = 0;
      function cloud(az, el, w) { var q = plane(w, w * 0.5), e = el * PI / 180, rr = 84 - (k % 5) * 0.8, U = q.attributes.uv, c = k % 4, fl = R() < 0.5; k++; for (var i = 0; i < 4; i++) { var u = U.getX(i); if (fl && false) u = 1 - u; U.setXY(i, (c % 2) * 0.5 + 0.003 + u * 0.494, (c > 1 ? 0 : 0.5) + 0.004 + U.getY(i) * 0.492); } q.lookAt(V3(-Math.sin(az) * Math.cos(e), -Math.sin(e), -Math.cos(az) * Math.cos(e))); q.translate(Math.sin(az) * Math.cos(e) * rr, Math.sin(e) * rr, Math.cos(az) * Math.cos(e) * rr); cp.add(q, '#ffffff'); }
      for (i = 0; i < 9; i++) cloud(i / 9 * TAU + 0.25 + (R() - 0.5) * 0.3, 13 + R() * 5, 32 + R() * 12);
      for (i = 0; i < 8; i++) cloud(i / 8 * TAU + (R() - 0.5) * 0.4, 25 + R() * 11, 17 + R() * 10);
      clouds = mesh(cp.build({ uv: true }), look.mat('unlit', '#ffffff', { own: true, map: tex.cloud, transparent: true, depthWrite: false, fog: false }), root, { cast: false, receive: false, layer: 3 });
      clouds.renderOrder = -90; clouds.frustumCulled = false; clouds.name = 'skyer';

      var sp = new Parts(), RS = rng(4242);
      for (var s = 0; s < 340; s++) {
        var az2 = RS() * TAU, band = RS() < 0.45, el2 = band ? Math.asin(clamp(0.52 + 0.34 * Math.sin(az2 + 1) + (RS() - 0.5) * 0.22, 0.12, 0.98)) : Math.asin(0.1 + 0.9 * RS()), r2 = 86, sz = 0.34 + Math.pow(RS(), 5) * 1.0;
        var qq = plane(sz, sz); qq.lookAt(V3(-Math.sin(az2) * Math.cos(el2), -Math.sin(el2), -Math.cos(az2) * Math.cos(el2))); qq.translate(Math.sin(az2) * Math.cos(el2) * r2, Math.sin(el2) * r2, Math.cos(az2) * Math.cos(el2) * r2);
        sp.add(qq, RS() < 0.25 ? '#ffdcae' : RS() < 0.4 ? '#bcd4ff' : '#ffffff', null, 0.7 + RS() * 0.9);
      }
      stars = mesh(sp.build({ uv: true }), look.mat('unlit', '#ffffff', { own: true, vertexColors: true, map: tex.glow, transparent: true, depthWrite: false, blending: 'additive', fog: false }), root, { cast: false, receive: false, layer: 3 });
      stars.renderOrder = -80; stars.frustumCulled = false; stars.name = 'stjerner';
    })();

    /* 6. Støvkorn i lyktelyset nær plassen (lag 3, bare «høy») */
    var DUST_N = 26, dust = null, dustSeed = [];
    var dustMat = look.mat('unlit', '#000000', { own: true, map: tex.glow, transparent: true, depthWrite: false, blending: 'additive', fog: false });
    dust = Billboards(DUST_N, dustMat, root, 3);
    dust.mesh.name = 'stov'; dust.mesh.renderOrder = 6;
    (function () { var R = rng(66); for (var i = 0; i < DUST_N; i++) { dustSeed.push([R(), R(), R(), R(), R(), R()]); dust.s[i] = 0.025 + R() * 0.025; } })();
    /* 6b. Løvfall (plass og bane regnes ut i W.update) */
    var FALL_N = 16, fallSeed = [], _fe = new T.Euler(), _fq = new T.Quaternion(), _fp = V3(0, 0, 0), _fs = V3(1, 1, 1), _fm = new T.Matrix4();
    function frac1(v) { return v - Math.floor(v); }
    var fall = (function () {
      var g = new T.BufferGeometry(), R = rng(91), col = new T.Color(), cs = ['#c9d24a', '#8fb63a', '#e2b53c', '#6f9f34'];
      g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, -0.085, 0.042, 0.014, 0.0, 0, 0, 0.1, -0.042, 0.014, 0.0]), 3));
      g.setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
      var me = new T.InstancedMesh(look.geo(g), look.mat('foliage', '#ffffff', { own: true, side: 'double', rough: 0.6 }), FALL_N);
      for (var i = 0; i < FALL_N; i++) { fallSeed.push([R(), R(), R(), R(), R(), R()]); me.setColorAt(i, col.set(cs[i % cs.length])); }
      me.name = 'lovfall'; me.frustumCulled = false; me.castShadow = false; me.receiveShadow = false; root.add(me); return me;
    })();

    /* =================================================================
     * 7. Studiovegg med hulkil (W.wall 10 × 5,2; plan fra y 0,6 og opp)
     * ================================================================= */
    (function buildWall() {
      // profil i lokale koordinater (mesh står i y = 2,6): [y, z, ny, nz]
      var prof = [[2.6, 0, 0, 1], [-2.0, 0, 0, 1]], n = 10, i;
      for (i = 1; i <= n; i++) { var th = i / n * Math.PI / 2; prof.push([-2.0 - 0.6 * Math.sin(th), 0.6 - 0.6 * Math.cos(th), Math.sin(th), Math.cos(th)]); }
      prof[prof.length - 1][0] = -2.6 + 0.013;
      prof.push([-2.6 + 0.013, 3.6, 1, 0]);
      var cols = 6, pos = [], nor = [], uv = [], idx = [];
      for (var r = 0; r < prof.length; r++) for (var c = 0; c <= cols; c++) {
        pos.push(-5 + c / cols * 10, prof[r][0], prof[r][1]); nor.push(0, prof[r][2], prof[r][3]); uv.push(c / cols, r / (prof.length - 1));
      }
      for (r = 0; r < prof.length - 1; r++) for (var c2 = 0; c2 < cols; c2++) {
        var a = r * (cols + 1) + c2, b = a + cols + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      var wm = look.mat('clay', '#d8d4cc', { own: true, transparent: true, opacity: 0, emissive: '#000000', emissiveIntensity: 1 });
      var wall = look.mesh(look.geo(g), wm, root, 0, 2.6, -4.6, { cast: false, receive: true });
      wall.visible = false; wall.name = 'studiovegg';
      wall.renderOrder = -20;   // studioveggen tegnes først: verden bak den avvises i dybdetesten (fyllrate i lav)
      W.wall = wall; W.wallMat = wm;
      // lysdis ved baklyset (kameravendt plan; motoren setter posisjon, skala, farge, opasitet)
      var hm = look.mat('unlit', '#ffffff', { own: true, map: tex.glow, transparent: true, opacity: 0, depthWrite: false, blending: 'additive' });
      var haze = faceCam(look.mesh(look.geo(plane(1, 1)), hm, root, 0, 0, 0, { cast: false, receive: false }));
      haze.visible = false; haze.name = 'dis'; haze.renderOrder = 10;
      W.haze = haze;
    })();

    /* =================================================================
     * 8. Rekvisitter (18 id-er, egne materialer, eget origo som i dag)
     * ================================================================= */
    function Prop(id, fn) {
      var g = new T.Group(); g.name = 'prop-' + id; root.add(g);
      var mats = [];
      function mat(role, color, o) { o = o || {}; o.own = true; var m = look.mat(role, color, o); mats.push(m); return m; }
      function pm(geo, m, o) { o = o || {}; return look.mesh(geo, m, o.parent || g, o.x || 0, o.y || 0, o.z || 0, { cast: o.cast !== false, receive: o.receive !== false }); }
      function outline(me) { var r = look.outline ? look.outline(me, { fadeWith: me.material }) : null; return r; }
      function blob(r, st) { if (look.blob) look.blob(g, r, { stretch: st || 1, fadeWith: mats[0] }); }
      fn(g, mat, pm, outline, blob);
      W.props[id] = { obj: g, mats: mats, op: 1 };
    }
    // --- dør (blad hengslet i x = −0,6, åpent innover, rotY 1,75) ---
    Prop('dor', function (g, mat, pm) {
      var leaf = new T.Group(); leaf.position.set(-0.6, 0, -9.05); leaf.rotation.y = 1.75; g.add(leaf);
      var P = new Parts(), dc = '#25837e', pc = '#1f716d', hi = '#2f918b', brass = '#e0b052';
      P.add(cbox(1.16, 2.26, 0.06, 0.014), dc, mtx(0.58, 1.13, 0));
      for (var s = -1; s <= 1; s += 2) {
        [[1.62, 0.92], [0.5, 0.66]].forEach(function (q) { // fyllinger med tykk, buet list
          var path = [[-0.4, -q[1] / 2], [-0.4, q[1] / 2], [0.4, q[1] / 2], [0.4, -q[1] / 2]].reverse();
          P.add(sweep(path, [[0, 0.03], [0.012, 0.048], [0.035, 0.05], [0.05, 0.032], [0.055, 0.03]], true), hi, mtx(0.58, q[0], 0, 0, s > 0 ? 0 : PI, 0));
          P.add(cbox(0.62, q[1] - 0.2, 0.03, 0.014), pc, mtx(0.58, q[0], s * 0.028));
        });
        P.add(cbox(0.09, 0.24, 0.018, 0.009), brass, mtx(1.05, 1.02, s * 0.037));
        P.add(tube([[1.05, 1.05, s * 0.04], [1.05, 1.05, s * 0.085], [1.02, 1.052, s * 0.095], [0.92, 1.045, s * 0.093]], 0.013, 12, 8), brass); P.add(sph(0.016, 10, 8), brass, mtx(0.918, 1.045, s * 0.093));
        P.add(cbox(0.78, 0.17, 0.014, 0.007), brass, mtx(0.58, 0.12, s * 0.032));      // sparkeplate
      }
      [0.35, 1.13, 1.9].forEach(function (y) { P.add(cyl(0.017, 0.017, 0.14, 8), brass, mtx(0, y, 0.02)); });
      pm(P.build({ uvm: 2.2 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.42, normalMap: tex.woodN, normalScale: 0.18 }), { parent: leaf });
    });

    // --- klokke i [0; 3,4; −8,9], r 0,45 ---
    Prop('klokke', function (g, mat, pm) {
      g.position.set(0, 3.4, -8.9);
      var P = new Parts();
      P.add(lathe([[0, -0.08], [0.43, -0.08], [0.475, -0.06], [0.5, -0.01], [0.505, 0.03], [0.495, 0.065], [0.478, 0.08], [0.462, 0.075], [0.452, 0.055], [0.449, 0.028], [0.449, 0.02], [0, 0.02]], sg(56, 24)), '#2b7f79', mtx(0, 0, 0, PI / 2, 0, 0));
      P.add(torus(0.458, 0.012, 8, sg(56, 24)), '#e6b85c', mtx(0, 0, 0.06));
      for (var i = 0; i < 12; i++) P.add(sph(0.011, 8, 6), '#e6b85c', mtx(Math.sin(i / 12 * TAU) * 0.492, Math.cos(i / 12 * TAU) * 0.492, 0.055));
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true, rough: 0.35 }));
      var face = new T.CircleGeometry(0.449, sg(56, 24)); face.translate(0, 0, 0.021);
      pm(look.geo(face), mat('clay', '#ffffff', { map: tex.clock, rough: 0.5 }), { cast: false });
      var hm = mat('clay', '#262220', { rough: 0.4 });
      function hand(len, w, z) { var hg = new T.Group(); hg.position.z = z; g.add(hg); var s = new T.Shape(); s.moveTo(-w * 0.55, -0.075); s.lineTo(w * 0.55, -0.075); s.lineTo(w * 0.62, 0); s.lineTo(w, len * 0.62); s.lineTo(0, len); s.lineTo(-w, len * 0.62); s.lineTo(-w * 0.62, 0); s.lineTo(-w * 0.55, -0.075); pm(look.geo(new T.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 })), hm, { parent: hg, cast: false }); return hg; }
      var hh = hand(0.24, 0.026, 0.034), mh = hand(0.355, 0.018, 0.047);
      var cap = lathe([[0, -0.004], [0.03, -0.004], [0.03, 0.006], [0.018, 0.013], [0, 0.015]], 16); cap.rotateX(PI / 2);
      pm(look.geo(cap), mat('clay', '#e6b85c', { rough: 0.35 }), { z: 0.062, cast: false });
      W.clockHands = { h: hh, m: mh };
    });

    // --- lykt1 (som allélyktene, med egen glorie) ---
    var lykt1Glow = null;
    Prop('lykt1', function (g, mat, pm, outline, blob) {
      var P = new Parts(); lampParts(P, 0, 0, true);
      pm(P.build({ uvm: 2 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.42 }));
      var hmat = mat('emissive', '#fff1cf', { rough: 0.25, emissive: '#ffc163', emissiveIntensity: 0 });
      W.lampHeads.push(hmat);
      pm(look.geo(lampGlass(true)), hmat, { y: 4.0, cast: false });
      var gm = mat('unlit', '#000000', { map: tex.glow, transparent: true, depthWrite: false, blending: 'additive', fog: false });
      lykt1Glow = faceCam(pm(look.geo(plane(1.9, 1.9)), gm, { y: 4.0, cast: false, receive: false }));
      lykt1Glow.renderOrder = 5;
      blob(0.35);
    });

    // --- bord: rund, tykk treplate (topp 0,75, r 0,45) på støpejernsfot ---
    var IRON = '#24645f', WOODC = ['#c98d55', '#bd7f49', '#d39a63', '#c48750'];
    Prop('bord', function (g, mat, pm, outline, blob) {
      var P = new Parts(), Q = new Parts(), i;
      // plate av bord (planker), med avrundet kant
      var n = 7, rw = 0.436; for (i = 0; i < n; i++) { var z0 = -rw + i * 2 * rw / n + 0.0015, z1 = -rw + (i + 1) * 2 * rw / n - 0.0015, sh = new T.Shape(), m = sg(7, 4), k;
        for (k = 0; k <= m; k++) { var z = z0 + (z1 - z0) * k / m, x = Math.sqrt(Math.max(0, rw * rw - z * z)); if (!k) sh.moveTo(x, z); else sh.lineTo(x, z); } for (k = m; k >= 0; k--) { z = z0 + (z1 - z0) * k / m; sh.lineTo(-Math.sqrt(Math.max(0, rw * rw - z * z)), z); }
        var eg = new T.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }); eg.rotateX(-PI / 2); Q.add(eg, WOODC[i % 4], mtx(0, 0.72, 0), 0.94 + (i % 3) * 0.05); }
      P.add(lathe([[0.425, 0.712], [0.447, 0.714], [0.458, 0.724], [0.458, 0.74], [0.45, 0.7485], [0.437, 0.749], [0.434, 0.744], [0.434, 0.712]], sg(48, 22)), IRON);
      P.add(lathe([[0, 0.05], [0.06, 0.05], [0.075, 0.08], [0.06, 0.12], [0.04, 0.17], [0.032, 0.3], [0.03, 0.42], [0.048, 0.47], [0.052, 0.51], [0.034, 0.56], [0.036, 0.64], [0.1, 0.695], [0.12, 0.712], [0, 0.712]], sg(20, 9)), IRON);
      for (var l = 0; l < 3; l++) { var a = l / 3 * TAU + 0.3;
        P.add(limb([[0.02, 0.24, 0], [0.12, 0.2, 0], [0.22, 0.09, 0], [0.3, 0.035, 0], [0.345, 0.05, 0]], function (t) { return 0.026 - t * 0.008; }, sg(12, 6), sg(8, 5)), IRON, mtx(0, 0, 0, 0, a, 0)); P.add(sph(0.027, 10, 8), IRON, mtx(Math.cos(a) * 0.32, 0.024, -Math.sin(a) * 0.32)); }
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true, rough: 0.4 }));
      pm(Q.build({ uvm: 2.6 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.5, normalMap: tex.woodN, normalScale: 0.35 })); blob(0.5);
    });

    // --- stolV / stolO: bøyd tre med flettet sete i 0,45, rygg mot lokal −Z ---
    function chair(g, mat, pm, outline, blob) {
      var P = new Parts(), fr = '#8a4f2c', cane = '#e3bf86', rs = sg(7, 5), i;
      P.add(lathe([[0, 0.43], [0.15, 0.437], [0.17, 0.442], [0.17, 0.42], [0, 0.42]].reverse(), sg(26, 12)), cane);
      P.add(lathe([[0.168, 0.418], [0.2, 0.416], [0.216, 0.426], [0.218, 0.44], [0.208, 0.451], [0.188, 0.454], [0.17, 0.446], [0.168, 0.43]], sg(30, 14)), fr);
      if (HI) for (i = -4; i <= 4; i++) { var o = i * 0.036, L = Math.sqrt(0.168 * 0.168 - o * o) * 2; P.add(box(L, 0.004, 0.02), '#cfa566', mtx(0, 0.4425 - Math.abs(i) * 0.0002, o)); P.add(box(0.02, 0.004, L), '#f0d3a0', mtx(o, 0.4435, 0)); }
      [[0.15, 0.13], [-0.15, 0.13], [0.13, -0.15], [-0.13, -0.15]].forEach(function (l) { P.add(limb([[l[0], 0.425, l[1]], [l[0] * 1.1, 0.24, l[1] * 1.12], [l[0] * 1.32, 0.0, l[1] * 1.36]], function (t) { return 0.02 - t * 0.006; }, sg(6, 4), rs), fr); });
      P.add(torus(0.168, 0.011, sg(6, 4), sg(26, 12)), fr, mtx(0, 0.18, 0, PI / 2, 0, 0));
      // rygg: én lang bøyle og en indre bøyle
      function hoop(w, h, y0, r) { var pts = []; for (var k = 0; k <= 10; k++) { var a = PI * k / 10, c = Math.cos(a), s = Math.sin(a), y = y0 + s * h; pts.push([w * Math.sign(c) * Math.pow(Math.abs(c), 0.62), y, -0.16 - (y - 0.43) * 0.17]); } P.add(limb(pts, function () { return r; }, sg(22, 12), rs), fr); }
      hoop(0.168, 0.5, 0.44, 0.0165); hoop(0.095, 0.36, 0.44, 0.011);
      pm(P.build({ uvm: 3 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.42 })); blob(0.3);
    }
    Prop('stolV', chair); Prop('stolO', chair);

    // --- kopp: tykk, rund keramikk med skål, stripe og kaffe (origo = bordflaten) ---
    Prop('kopp', function (g, mat, pm) {
      var P = new Parts(), w = '#fbf3e4', t = '#2f8f88', n = sg(30, 16);
      P.add(lathe([[0, 0], [0.045, 0], [0.05, 0.004], [0.07, 0.008], [0.081, 0.014], [0.083, 0.018], [0.079, 0.0195], [0.05, 0.0125], [0.03, 0.0105], [0, 0.0105]], n), w);
      P.add(torus(0.0775, 0.0016, 6, n), t, mtx(0, 0.0185, 0, PI / 2, 0, 0));
      // samme krus som figures.js legger i hånda (samme mål, 0,056 høyere)
      var kr = [[0.0250, 0.0105], [0.0285, 0.0087]], q, ka = [];
      for (q = 1; q <= 6; q++) kr.push([0.0275 + 0.012 * Math.sin(q / 6 * PI / 2), 0.0215 - 0.0128 * Math.cos(q / 6 * PI / 2)]);
      P.add(lathe(kr.concat([[0.0395, 0.05], [0.0395, 0.0905]]), n), w);
      P.add(lathe([[0.0395, 0.0905], [0.0396, 0.0930], [0.0397, 0.0965]], n), t);
      for (q = 0; q <= 6; q++) ka.push([0.0378 + 0.0025 * Math.cos(q / 6 * PI), 0.1006 + 0.0025 * Math.sin(q / 6 * PI)]);
      P.add(lathe([[0.0397, 0.0965], [0.0400, 0.0985]].concat(ka, [[0.0351, 0.0990], [0.0350, 0.0920]]), n), w);
      P.add(limb([[0.0360, 0.0815, 0], [0.0420, 0.0818, 0], [0.0500, 0.0822, 0], [0.0576, 0.0782, 0], [0.0615, 0.0680, 0], [0.0618, 0.0550, 0], [0.0592, 0.0428, 0], [0.0537, 0.0345, 0], [0.0467, 0.0304, 0], [0.0360, 0.0293, 0]], function (s) { var e = Math.abs(s * 2 - 1); return 0.0038 + 0.0036 * Math.pow(e, 14); }, sg(24, 10), sg(10, 6)), w);
      // kaffe med lys krem langs kanten
      P.add(lathe([[0.0312, 0.0951], [0, 0.0951]], n), '#4e1f08'); P.add(lathe([[0.0353, 0.0960], [0.0337, 0.0952], [0.0312, 0.0951]], n), '#c07a36');
      P.add(limb([[0.05, 0.0225, 0.052], [0.0, 0.022, 0.066], [-0.045, 0.021, 0.056]], function (s) { return 0.0024 + 0.001 * s; }, 8, 6), '#d9d6cc'); P.add(sph(1, 12, 8), '#d9d6cc', mtx(-0.055, 0.0205, 0.05, 0, 0.6, 0, 0.014, 0.0035, 0.009));
      pm(P.build(), mat('glossy', '#ffffff', { vertexColors: true, rough: 0.14 }));
    });

    // --- krukke: terrakotta med kant og dekor, frodig busk med blomster, totalhøyde 0,9 ---
    Prop('krukke', function (g, mat, pm, outline, blob) {
      var P = new Parts(), n = sg(40, 16), i, R = rng(14);
      P.add(lathe([[0, 0], [0.175, 0], [0.195, 0.012], [0.205, 0.04], [0.235, 0.13], [0.262, 0.25], [0.272, 0.335], [0.272, 0.352], [0.302, 0.358], [0.322, 0.372], [0.328, 0.4], [0.324, 0.432], [0.308, 0.452], [0.285, 0.455], [0.268, 0.442], [0.264, 0.41], [0, 0.405]], n), '#cc7048');
      P.add(torus(0.246, 0.011, 6, n), '#e08a5e', mtx(0, 0.165, 0, PI / 2, 0, 0));
      for (i = 0; i < sg(18, 10); i++) { var a = i / sg(18, 10) * TAU; P.add(sph(1, 10, 6), '#f0dcba', mtx(Math.cos(a) * 0.262, 0.252, Math.sin(a) * 0.262, 0, -a, 0, 0.009, 0.03, 0.02)); }
      var soil = new T.CircleGeometry(0.268, n); soil.rotateX(-PI / 2); P.add(soil, '#4a3220', mtx(0, 0.418, 0));
      pm(P.build({ uvm: 3 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.72, normalMap: tex.grainN, normalScale: 0.4 }));
      var cl = [[0, 0.62, 0, 0.19], [0.15, 0.565, 0.07, 0.135], [-0.15, 0.575, -0.05, 0.14], [0.16, 0.5, 0.13, 0.11], [-0.17, 0.5, 0.11, 0.11], [0.02, 0.5, 0.2, 0.1], [0.05, 0.56, -0.16, 0.13], [-0.06, 0.56, 0.16, 0.13], [0.03, 0.735, 0.02, 0.125], [0.16, 0.6, -0.08, 0.11], [-0.14, 0.6, 0.1, 0.11]], LV = new Leaves(), core = new Parts();
      cl.forEach(function (q) { core.add(sph(q[3] * 0.9, sg(12, 7), sg(8, 5)), '#3f7427', mtx(q[0], q[1], q[2])); });
      crown(LV, cl, { R: R, n: sg(1100, 300), L: HI ? 0.066 : 0.1, W: HI ? 0.04 : 0.066, cols: pal(['#3a7526', '#4f9230', '#69ab3c', '#93c752']), cx: 0, cy: 0.6, cz: 0, cr: 0.3, floor: 0.43 });
      for (i = 0; i < sg(34, 16); i++) { // hengende blader over kanten
        a = R() * TAU; var rr = 0.3 + R() * 0.05; LV.leaf(Math.cos(a) * rr, 0.45 - R() * 0.09, Math.sin(a) * rr, Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8, Math.cos(a), -0.8, Math.sin(a), 0.075, 0.045, lin('#6fae42'), 0.85 + R() * 0.3, Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7); }
      var fc = pal(['#fff6ea', '#ffdf8a', '#f6a7bb']);
      for (i = 0; i < sg(26, 14); i++) { var q = cl[(i * 5) % 11], e = 0.15 + R() * 1.2; a = i * 2.4; var fx = Math.cos(a) * Math.cos(e), fy = Math.sin(e), fz = Math.sin(a) * Math.cos(e), px = q[0] + fx * q[3] * 1.13, py = Math.min(0.87, q[1] + fy * q[3] * 1.1), pz = q[2] + fz * q[3] * 1.13; LV.flower(px, py, pz, fx, fy, fz, 0.03, fc[i % 3], [0.95, 0.5, 0.06]); }
      var top = 0; LV.d.forEach(function (d) { top = Math.max(top, d[1] + Math.abs(d[7]) * d[9] / 2); }); LV.d.forEach(function (d) { if (d[1] > 0.5) d[1] = 0.5 + (d[1] - 0.5) * 0.4 / (top - 0.5); });
      pm(core.build(), mat('foliage', '#ffffff', { vertexColors: true })); pm(LV.build(), leafMat(mat('foliage', '#ffffff', { vertexColors: true, rough: 0.5 }))).customDepthMaterial = leafDepth; blob(0.38);
    });

    // --- benk: tykke, runde spiler og svungne støpejernsgavler (rygg mot lokal −Z) ---
    Prop('benk', function (g, mat, pm, outline, blob) {
      var P = new Parts(), i, rs = sg(8, 5);
      for (i = 0; i < 4; i++) P.add(cbox(1.7, 0.045, 0.092, 0.016), WOODC[i], mtx(0, 0.43 + [0.004, -0.004, -0.004, 0.006][i], -0.15 + i * 0.104, [0.1, 0.03, -0.03, -0.16][i], 0, 0));
      for (i = 0; i < 3; i++) P.add(cbox(1.7, 0.095, 0.04, 0.016), WOODC[(i + 1) % 4], mtx(0, 0.6 + i * 0.118, -0.24 - i * 0.03, -0.25, 0, 0));
      [-0.72, 0.72].forEach(function (x) {
        P.add(limb([[x, 0.02, 0.21], [x, 0.09, 0.15], [x, 0.25, 0.17], [x, 0.41, 0.19]], function (t) { return 0.032 - t * 0.006; }, sg(10, 5), rs), IRON);
        P.add(limb([[x, 0.02, -0.27], [x, 0.1, -0.2], [x, 0.38, -0.19], [x, 0.6, -0.25], [x, 0.9, -0.335], [x, 0.93, -0.38], [x, 0.89, -0.4]], function (t) { return 0.031 - t * 0.01; }, sg(18, 8), rs), IRON);
        P.add(limb([[x, 0.39, -0.2], [x, 0.375, 0], [x, 0.395, 0.2]], function () { return 0.025; }, sg(6, 3), rs), IRON);
        P.add(limb([[x, 0.62, -0.255], [x, 0.67, -0.08], [x, 0.655, 0.12], [x, 0.6, 0.2], [x, 0.53, 0.19], [x, 0.52, 0.12], [x, 0.56, 0.1]], function (t) { return 0.027 - t * 0.008; }, sg(20, 9), rs), IRON);
        P.add(limb([[x, 0.4, 0.17], [x, 0.5, 0.21], [x, 0.6, 0.19]], function () { return 0.02; }, sg(6, 3), rs), IRON);
        P.add(torus(0.075, 0.014, 6, sg(18, 9)), IRON, mtx(x, 0.24, -0.02, 0, PI / 2, 0)); P.add(limb([[x, 0.25, 0.165], [x, 0.17, 0.06], [x, 0.17, -0.09], [x, 0.26, -0.19]], function () { return 0.016; }, sg(8, 4), rs), IRON);
        [0.21, -0.27].forEach(function (z) { P.add(sph(0.034, 10, 7), IRON, mtx(x, 0.024, z, 0, 0, 0, 1, 0.7, 1.2)); });
        if (HI) for (i = 0; i < 4; i++) P.add(sph(0.009, 6, 4), '#e0b052', mtx(x, 0.456, -0.15 + i * 0.104, 0, 0, 0, 1, 0.5, 1));
      });
      pm(P.build({ uvm: 2.4 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.5, normalMap: tex.woodN, normalScale: 0.35 })); blob(0.55, 1.6);
    });

    // --- brev: tykk konvolutt med klaff, laksegl og frimerke (ligger flatt) ---
    Prop('brev', function (g, mat, pm) {
      var P = new Parts(), i;
      P.add(cbox(0.22, 0.007, 0.16, 0.003), '#fbf2dc', mtx(0, 0.0035, 0));
      function flap(pts, y, col) { var s = new T.Shape(); pts.forEach(function (p, k) { if (k) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); }); var e = new T.ExtrudeGeometry(s, { depth: 0.0008, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.001, bevelSegments: 1 }); e.rotateX(-PI / 2); e.translate(0, y, 0); P.add(e, col); }
      flap([[-0.106, 0.076], [-0.106, -0.076], [-0.012, 0]], 0.007, '#f3e6c8'); flap([[0.106, -0.076], [0.106, 0.076], [0.012, 0]], 0.007, '#f3e6c8'); flap([[-0.106, -0.077], [0.106, -0.077], [0.008, 0.012], [-0.008, 0.012]], 0.0074, '#f7ecd2'); flap([[0.105, 0.077], [-0.105, 0.077], [-0.01, -0.012], [0.01, -0.012]], 0.0088, '#fff8e8');
      P.add(lathe([[0, 0], [0.0155, 0], [0.017, 0.0018], [0.0155, 0.0034], [0.0115, 0.0036], [0.0105, 0.0026], [0, 0.0026]], sg(26, 12)), '#c23a2c', mtx(0, 0.0105, 0)); [[-0.0032, -0.0015, 0.7], [0.0032, -0.0015, -0.7]].forEach(function (h) { P.add(cbox(0.0062, 0.0014, 0.0112, 0.0007), '#e0604c', mtx(h[0] * 0.8, 0.0136, h[1], 0, h[2], 0)); });
      P.add(cbox(0.034, 0.0014, 0.04, 0.0006), '#fffaf0', mtx(0.078, 0.0118, -0.05)); P.add(cbox(0.027, 0.0016, 0.032, 0.0006), '#2f8f88', mtx(0.078, 0.0122, -0.05)); P.add(sph(1, 10, 6), '#ffd76a', mtx(0.078, 0.013, -0.052, 0, 0, 0, 0.007, 0.0006, 0.007));
      pm(P.build({ uvm: 8 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.8, normalMap: tex.grainN, normalScale: 0.15 }));
    });

    // --- sokkel: myk, dreid søyle med firkantet plate, topp 0,82 ---
    Prop('sokkel', function (g, mat, pm, outline, blob) {
      var P = new Parts(), a = '#cbb89c', b = '#d8c7ab';
      P.add(look.rounded(0.62, 0.09, 0.62, 0.028, 3), a, mtx(0, 0.045, 0)); P.add(look.rounded(0.52, 0.06, 0.52, 0.026, 3), b, mtx(0, 0.115, 0)); P.add(look.rounded(0.44, 0.6, 0.44, 0.03, 3), a, mtx(0, 0.43, 0));
      P.add(look.rounded(0.52, 0.05, 0.52, 0.022, 3), b, mtx(0, 0.725, 0)); P.add(look.rounded(0.62, 0.075, 0.62, 0.026, 4), b, mtx(0, 0.7825, 0));
      for (var s = 0; s < 4; s++) { var M = mtx(0, 0.43, 0, 0, s * PI / 2, 0), f = sweep([[-0.14, -0.21], [-0.14, 0.21], [0.14, 0.21], [0.14, -0.21]].reverse(), [[0, 0.0], [0.006, 0.01], [0.018, 0.01], [0.024, 0]], true); f.translate(0, 0, 0.22); P.add(f, b, M); }
      pm(P.build({ uvm: 2.2 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.8, normalMap: tex.grainN, normalScale: 0.16 })); blob(0.4);
    });

    // --- suppe: dyp keramikkskål med fløtekrøll, skje og serviett (origo i 0,8; flaten i 0,82) ---
    Prop('suppe', function (g, mat, pm) {
      var P = new Parts(), w = '#fbf1de', t = '#2f8f88', n = sg(56, 22);
      P.add(lathe([[0, 0.02], [0.068, 0.02], [0.074, 0.024], [0.077, 0.034], [0.1, 0.042], [0.132, 0.062], [0.152, 0.088], [0.162, 0.103], [0.186, 0.11], [0.2, 0.115], [0.206, 0.121], [0.202, 0.1262], [0.186, 0.1215], [0.158, 0.114], [0.146, 0.103], [0.13, 0.08], [0.1, 0.058], [0, 0.05]], n), w);
      P.add(torus(0.194, 0.0024, 6, n), t, mtx(0, 0.1242, 0, PI / 2 , 0, 0, 1, 1, 0.7)); P.add(torus(0.17, 0.0016, 6, n), t, mtx(0, 0.1185, 0, PI / 2, 0, 0, 1, 1, 0.7));
      pm(P.build(), mat('glossy', '#ffffff', { vertexColors: true, rough: 0.14 }));
      var s = new T.CircleGeometry(0.1435, n); s.rotateX(-PI / 2); s.translate(0, 0.1, 0); pm(look.geo(s), mat('glossy', '#ffffff', { map: tex.soup, rough: 0.2 }), { cast: false });
      var S = new Parts(), hd = [], sp = sph(1, sg(18, 10), sg(10, 6)), SP = sp.attributes.position, i; for (i = 0; i < SP.count; i++) SP.setY(i, SP.getY(i) > 0 ? -SP.getY(i) * 0.75 + 0.12 : SP.getY(i)); sp.computeVertexNormals();
      S.add(sp, '#e6e2d6', mtx(0.248, 0.034, 0.095, 0, 0, 0, 0.022, 0.011, 0.034)); for (i = 0; i <= 6; i++) hd.push([0.248, 0.032 + 0.01 * Math.sin(i / 6 * PI), 0.066 - i * 0.032]); S.add(limb(hd, function (q) { return 0.0034 + 0.0035 * q * q; }, sg(16, 8), 8), '#e6e2d6');
      pm(S.build(), mat('clay', '#ffffff', { vertexColors: true, rough: 0.2, metal: 0.75, side: 'double' }));
      var N = new Parts(); N.add(cbox(0.085, 0.006, 0.23, 0.0028), '#e9c06e', mtx(0.248, 0.0235, 0.0)); N.add(cbox(0.079, 0.005, 0.222, 0.0022), '#f2d08a', mtx(0.25, 0.0275, 0.001)); [-0.09, 0.09].forEach(function (z) { N.add(cbox(0.08, 0.0054, 0.007, 0.002), '#c9584a', mtx(0.25, 0.0278, z)); });
      pm(N.build({ uvm: 14 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.95, normalMap: tex.grainN, normalScale: 0.4 }));
    });

    // --- bamse: rund og myk, med pelstuster, stoffpoter, sløyfe og knappeøyne (origo i 0,8; sitter på 0,82) ---
    Prop('bamse', function (g0, mat, pm0) {
      var g = new T.Group(); g.scale.setScalar(0.62); g.position.y = 0.0076; g0.add(g);   // 28 cm høy: hele bamsen er med i nærbildet
      function pm(geo, m, o) { o = o || {}; o.parent = g; return pm0(geo, m, o); }
      var P = new Parts(), F = new Leaves(), R = rng(31), br = '#b5763c', li = '#edc995', y0 = 0.02, furC = pal(['#a5682f', '#bd7d41', '#cf9252', '#c48746']), liC = pal(['#e0b67c', '#f0cf9c', '#f8ddb0']);
      function el(sx, sy, sz, x, y, z, rx, ry, rz, kind, fur) {
        var s = sph(1, sg(22, 10), sg(16, 7)), M = mtx(x, y + y0, z, rx || 0, ry || 0, rz || 0); s.scale(sx, sy, sz); P.add(s, kind === 1 ? li : br, M, 0.86); if (!fur) return;
        var v = V3(0, 0, 0), nn = V3(0, 0, 0), nm = new T.Matrix3().getNormalMatrix(M), cs = kind === 1 ? liC : furC, dn = V3(0, 0, 0);
        for (var i = 0; i < sg(fur, fur * 0.35); i++) { var u = R() * 2 - 1, a = R() * TAU, q = Math.sqrt(1 - u * u); v.set(Math.cos(a) * q * sx, u * sy, Math.sin(a) * q * sz); nn.set(v.x / sx / sx, v.y / sy / sy, v.z / sz / sz).applyMatrix3(nm).normalize(); v.applyMatrix4(M);
          dn.set(R() - 0.5, -0.9 + (R() - 0.5) * 0.8, R() - 0.5 + 0.2); var fx = nn.x + (R() - 0.5) * 0.7 - dn.x * 0.4, fy = nn.y + (R() - 0.5) * 0.7 + 0.35, fz = nn.z + (R() - 0.5) * 0.7, l = Math.hypot(fx, fy, fz);
          F.leaf(v.x + nn.x * 0.002, v.y + nn.y * 0.002, v.z + nn.z * 0.002, fx / l, fy / l, fz / l, dn.x + nn.x * 0.5, dn.y + nn.y * 0.5, dn.z + nn.z * 0.5, 0.02 + R() * 0.012, 0.007 + R() * 0.004, cs[(R() * cs.length) | 0], 0.82 + R() * 0.36, nn.x, nn.y, nn.z, 0.05); }
      }
      el(0.122, 0.135, 0.112, 0, 0.14, 0, 0, 0, 0, 0, 1000); el(0.08, 0.09, 0.03, 0, 0.132, 0.09, -0.08, 0, 0, 1, 320);
      el(0.108, 0.098, 0.098, 0, 0.338, 0.006, 0, 0, 0, 0, 900); el(0.052, 0.04, 0.042, 0, 0.312, 0.09, 0, 0, 0, 1, 190);
      [-1, 1].forEach(function (s) {
        el(0.042, 0.042, 0.022, s * 0.084, 0.422, -0.002, 0, s * 0.3, 0, 0, 200); el(0.027, 0.027, 0.012, s * 0.086, 0.42, 0.017, 0, s * 0.3, 0, 1, 60);
        el(0.043, 0.082, 0.043, s * 0.132, 0.165, 0.042, -0.5, 0, s * 0.5, 0, 380); el(0.052, 0.05, 0.085, s * 0.082, 0.05, 0.088, 0, s * 0.3, 0, 0, 380); el(0.036, 0.036, 0.012, s * 0.106, 0.054, 0.168, 0, s * 0.3, 0, 1, 90);
      });
      pm(P.build({ uvm: 12 }), mat('clay', '#ffffff', { vertexColors: true, rough: 1, normalMap: tex.grainN, normalScale: 0.9 })); pm(F.build(), leafMat(mat('foliage', '#ffffff', { vertexColors: true, rough: 1 })), { cast: false });
      var K = new Parts(), dk = '#1c1310', B = '#c8443a';
      K.add(sph(1, 16, 12), dk, mtx(0, 0.332 + y0, 0.128, 0, 0, 0, 0.019, 0.013, 0.012)); [-1, 1].forEach(function (s) { K.add(sph(1, 16, 12), dk, mtx(s * 0.042, 0.362 + y0, 0.09, 0, s * 0.35, 0, 0.0155, 0.0165, 0.01)); K.add(tube([[0, 0.318 + y0, 0.1335], [s * 0.001, 0.3 + y0, 0.1345], [s * 0.012, 0.293 + y0, 0.131], [s * 0.022, 0.298 + y0, 0.124]], 0.0018, 10, 5), dk); });
      [-1, 1].forEach(function (s) { K.add(sph(1, 16, 10), B, mtx(s * 0.042, 0.246 + y0, 0.102, 0.2, s * 0.35, s * 0.25, 0.037, 0.023, 0.013)); K.add(cbox(0.02, 0.055, 0.007, 0.003), B, mtx(s * 0.017, 0.212 + y0, 0.111, 0.1, 0, s * 0.35), 0.9); }); K.add(sph(1, 12, 8), B, mtx(0, 0.245 + y0, 0.112, 0, 0, 0, 0.013, 0.015, 0.011), 1.1); K.add(torus(0.082, 0.011, 7, sg(30, 14)), B, mtx(0, 0.247 + y0, 0.01, PI / 2, 0, 0, 1, 1.0, 1), 0.92);
      pm(K.build(), mat('clay', '#ffffff', { vertexColors: true, rough: 0.38 }));
    });

    // --- gravlys: riflet, rødt glass med gullokk, flamme (userData.flame) og glød ---
    Prop('gravlys', function (g, mat, pm) {
      var y0 = 0.02, inner = new Parts(), n = sg(40, 16), gold = '#e3ae45';
      inner.add(lathe([[0, 0.008], [0.044, 0.008], [0.047, 0.014], [0.047, 0.07], [0.044, 0.077], [0.03, 0.074], [0, 0.073]], n), '#fff0d0', mtx(0, y0, 0)); inner.add(cyl(0.002, 0.002, 0.016, 6), '#2a1a12', mtx(0, y0 + 0.081, 0));
      inner.add(lathe([[0, 0], [0.066, 0], [0.074, 0.004], [0.076, 0.011], [0.07, 0.017], [0.064, 0.018], [0.0, 0.018]], n), gold, mtx(0, y0 - 0.002, 0));
      inner.add(lathe([[0.03, 0.166], [0.072, 0.164], [0.079, 0.169], [0.08, 0.178], [0.074, 0.184], [0.068, 0.194], [0.05, 0.207], [0.03, 0.214], [0.024, 0.222], [0.018, 0.224], [0, 0.224]], n), gold, mtx(0, y0, 0)); inner.add(torus(0.017, 0.0034, 8, 22), gold, mtx(0, y0 + 0.24, 0));
      for (var i = 0; i < 8; i++) { var a = i / 8 * TAU; inner.add(sph(1, 8, 6), '#6b3a10', mtx(Math.cos(a) * 0.0605, y0 + 0.2, Math.sin(a) * 0.0605, 0, -a, 0.9, 0.0028, 0.0065, 0.0065)); }
      pm(inner.build(), mat('clay', '#ffffff', { vertexColors: true, rough: 0.36 }));
      var glass = lathe([[0.056, 0.014], [0.066, 0.02], [0.071, 0.035], [0.0715, 0.09], [0.071, 0.145], [0.066, 0.16], [0.058, 0.166]], sg(96, 24)), GP = glass.attributes.position;
      for (i = 0; i < GP.count; i++) { var x = GP.getX(i), z = GP.getZ(i), y = GP.getY(i), k = 1 + 0.03 * Math.cos(Math.atan2(z, x) * 16) * smooth(0.02, 0.045, y) * (1 - smooth(0.135, 0.16, y)); GP.setX(i, x * k); GP.setZ(i, z * k); } glass.computeVertexNormals();
      var gm = pm(look.geo(glass), mat('glossy', '#c81e14', { transparent: true, opacity: 0.68, rough: 0.08, emissive: '#5a0a04', emissiveIntensity: 0.55 }), { y: y0 }); gm.renderOrder = 1;
      var fl = lathe([[0, 0], [0.0055, 0.005], [0.0095, 0.014], [0.0088, 0.025], [0.005, 0.037], [0.0018, 0.047], [0, 0.052]], 14);
      var flame = pm(look.geo(fl), mat('unlit', '#fff0a8'), { y: y0 + 0.087, cast: false, receive: false }); flame.material.color.multiplyScalar(1.7); flame.userData.flame = true;
      var glow = faceCam(pm(look.geo(plane(0.26, 0.26)), mat('unlit', '#ffa63d', { map: tex.glow, transparent: true, opacity: 0.8, depthWrite: false, blending: 'additive' }), { y: y0 + 0.115, cast: false, receive: false })); glow.renderOrder = 3;
      W.gravGlow = glow;
    });

    // --- ball: r 0,11, kremhvitt skinn med buede sømmer (origo i sentrum) ---
    Prop('ball', function (g, mat, pm) {
      var P = new Parts(), pts = [], n = 96, i, S = new Parts(); P.add(sph(0.11, sg(48, 18), sg(32, 12)), '#fbf1dc');
      function seam(t, r) { var x = Math.cos(t) + 0.45 * Math.cos(3 * t), y = Math.sin(t) - 0.45 * Math.sin(3 * t), z = 0.9 * Math.sin(2 * t), l = Math.sqrt(x * x + y * y + z * z); return V3(x / l * r, y / l * r, z / l * r); }
      for (i = 0; i <= n; i++) { var p = seam(i / n * TAU, 0.1099); pts.push([p.x, p.y, p.z]); }
      S.add(tube(pts, 0.0022, sg(160, 64), 5), '#c9b48c');
      var m = sg(76, 38), q = new T.Quaternion(), X = V3(0, 0, 0), d = V3(0, 0, 0);
      for (i = 0; i < m; i++) { var a = seam((i + 0.5) / m * TAU, 0.1102), b = seam((i + 0.9) / m * TAU, 0.1102); d.subVectors(b, a).normalize(); X.crossVectors(d, a.clone().normalize()).normalize(); var up = a.clone().normalize(), M = new T.Matrix4().makeBasis(X, up, d); q.setFromRotationMatrix(M); S.add(cbox(0.0135, 0.0022, 0.0021, 0.0009), '#c8503c', new T.Matrix4().compose(a, q, V3(1, 1, 1)).multiply(mtx(0, 0, 0, 0, 0.35, 0))); }
      pm(P.build({ uvm: 9 }), mat('clay', '#ffffff', { vertexColors: true, rough: 0.55, normalMap: tex.grainN, normalScale: 0.22 })); pm(S.build(), mat('clay', '#ffffff', { vertexColors: true, rough: 0.7 }), { cast: false });
    });

    // --- måne: flat skive r 2,5 vendt +Z, fog: false, dobbel glorie ---
    Prop('maane', function (g, mat, pm) {
      var d = new T.CircleGeometry(2.5, sg(72, 32)); pm(look.geo(d), mat('unlit', '#ffffff', { map: tex.moon, fog: false }), { cast: false, receive: false });
      [[8.5, '#cdd6f2', 0.42], [20, '#7f97d8', 0.2]].forEach(function (q, i) { var h = pm(look.geo(plane(q[0], q[0])), mat('unlit', q[1], { map: tex.glow, transparent: true, opacity: q[2], depthWrite: false, blending: 'additive', fog: false }), { z: -0.05 - i * 0.05, cast: false, receive: false }); h.renderOrder = -10; });
    });

    // --- skinner og kran (enkle; ingen shot bruker dem) ---
    Prop('skinner', function (g, mat, pm) {
      var P = new Parts(), i; [-0.3, 0.3].forEach(function (x) { P.add(cbox(0.05, 0.05, 6, 0.016), '#aab2ba', mtx(x, 0.055, 0)); });
      for (i = 0; i < 12; i++) P.add(cbox(0.82, 0.035, 0.12, 0.012), WOODC[i % 4], mtx(0, 0.0175, -2.75 + i * 0.5));
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true, rough: 0.5 }));
    });
    Prop('kran', function (g, mat, pm, outline, blob) {
      var P = new Parts(), mm = '#3f4a52';
      P.add(cbox(0.9, 0.2, 0.9, 0.05), mm, mtx(0, 0.1, 0)); P.add(cyl(0.08, 0.1, 1.5, sg(16, 8)), mm, mtx(0, 0.95, 0)); P.add(cbox(0.12, 0.12, 4, 0.03), '#e0a83c', mtx(0, 1.75, 1.0, -0.25, 0, 0)); P.add(cbox(0.4, 0.4, 0.4, 0.06), mm, mtx(0, 1.4, -1.0));
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true, rough: 0.45 })); blob(0.6);
    });

    /* =================================================================
     * 9. Miljøstyring og animasjon
     * ================================================================= */
    var env = { night: 0, lamps: 0, windows: 0, studio: 0 };
    var _hz = new T.Color(), _mid = new T.Color(), _zen = new T.Color(), _tmp = new T.Color(), _bg = new T.Color('#9cc3ea'), _fog = new T.Color();
    var DUSK = new T.Color('#454a80'), PEACH = new T.Color('#ffae8a'), WARM = new T.Color('#ffc879'), WHITE = new T.Color(1, 1, 1);
    var lastSkyKey = '';

    function skyColors(bg, fog, night, studio) {
      _hz.copy(fog).lerp(bg, 0.3);
      _mid.copy(bg);
      _zen.copy(bg).multiplyScalar(0.55);
      var warm = clamp((bg.r - bg.b) * 2.2, 0, 1);
      _zen.lerp(DUSK, warm * 0.75);
      if (warm > 0) _mid.lerp(_tmp.copy(bg).lerp(DUSK, 0.35), warm * 0.4);
      if (studio > 0) {
        // studio med verden synlig (lavvinkel, regi-shots): svak nattblå gradient så taklinja leses mot himmelen.
        // Bare himmelkuppelen (lag 3) – skygger og studiovegg påvirkes ikke.
        _hz.lerp(_tmp.setRGB(0.004, 0.005, 0.009), studio); _mid.lerp(_tmp.setRGB(0.008, 0.010, 0.018), studio); _zen.lerp(_tmp.setRGB(0.0045, 0.0055, 0.0105), studio);
      }
      void night;
    }

    W.applyEnv = function (e) {
      e = e || {};
      var bg = e.bg && e.bg.isColor ? e.bg : _bg;
      var night = clamp(e.night || 0, 0, 1), lamps = clamp(e.lamps || 0, 0, 1), windows = clamp(e.windows || 0, 0, 1), studio = clamp(e.studio || 0, 0, 1);
      var dusk = smooth(0.08, 0.3, night) * (1 - smooth(0.5, 0.9, night));   // skumring ligger mellom dag (0) og natt (1)
      env.night = night; env.lamps = lamps; env.windows = windows; env.studio = studio;
      if (scene.fog && scene.fog.color) _fog.copy(scene.fog.color); else _fog.copy(bg);
      // himmelgradient (oppdateres bare når fargene endres)
      var key = bg.r.toFixed(3) + bg.g.toFixed(3) + bg.b.toFixed(3) + _fog.r.toFixed(3) + _fog.g.toFixed(3) + _fog.b.toFixed(3) + studio.toFixed(3) + night.toFixed(3);
      if (key !== lastSkyKey) {
        lastSkyKey = key;
        skyColors(bg, _fog, night, studio);
        _hz.lerp(PEACH, dusk * 0.5 * (1 - studio)); _mid.lerp(_tmp.copy(PEACH).multiplyScalar(0.8), dusk * 0.12 * (1 - studio));   // varm stripe i horisonten
        var col = dome.geometry.attributes.color, a = col.array, glow = dusk * (1 - studio);
        for (var i = 0; i < domeEl.length; i++) {
          var t = domeEl[i];
          if (t <= 0) _tmp.copy(_hz);
          else if (t < 0.12) _tmp.copy(_hz).lerp(_mid, smooth(0, 0.12, t));
          else _tmp.copy(_mid).lerp(_zen, Math.pow((t - 0.12) / 0.88, 0.8));
          var sg4 = glow * (0.55 * Math.pow(domeSun[i], 5) + 0.9 * Math.pow(domeSun[i], 40)); // solglød lavt i sør-øst i skumringen
          a[i * 3] = _tmp.r + sg4; a[i * 3 + 1] = _tmp.g + sg4 * 0.52; a[i * 3 + 2] = _tmp.b + sg4 * 0.18;
        }
        col.needsUpdate = true;
      }
      // skyer (dag/skumring) – tones mot himmelfargen
      var cl = (1 - night) * (1 - studio);
      clouds.visible = cl > 0.01;
      var cm = clouds.material;
      cm.opacity = 0.9 * cl;
      var mx = Math.max(bg.r, bg.g, bg.b, 0.001);
      // dag: hvite skyer; skumring: fersken
      cm.color.setRGB(bg.r / mx, bg.g / mx, bg.b / mx).lerp(WHITE, 0.88).lerp(PEACH, dusk * 0.85);
      // stjerner
      var st = smooth(0.25, 1, night) * (1 - studio);
      stars.visible = st > 0.01;
      stars.material.color.setScalar(st);
      // lyspøler, glorier og vinduslys i kulissene (additive: fargen styrer styrken)
      var lk = lamps * (1 - studio);
      pools.visible = lk > 0.01; pools.material.color.copy(WARM).multiplyScalar(0.3 * lk);
      glows.mesh.visible = lk > 0.01; glows.mesh.material.color.copy(WARM).multiplyScalar(0.8 * lk);
      if (lykt1Glow) lykt1Glow.material.color.copy(WARM).multiplyScalar(0.8 * lk);
      var wk = windows * (1 - studio);
      kulNightMesh.visible = wk > 0.01; kulNightMesh.material.color.copy(WARM).multiplyScalar(0.85 * wk);
      // kulissene: luftperspektiv mot horisontfargen, mørke i studio
      for (var k = 0; k < kulMeshes.length; k++) {
        var m = kulMeshes[k], f = KUL_F[k];
        m.color.setScalar((1 - f) * (1 - studio) * (1 + 0.35 * (1 - night)));   // hagene ligger litt i eget lys om dagen
        if (m.emissive) { m.emissive.copy(_hz).multiplyScalar(f * 0.85 * (1 - studio)); m.emissiveIntensity = 1; }
      }
      dust.mesh.material.color.copy(WARM).multiplyScalar(0.8 * lk);
      dust.mesh.visible = lk > 0.01 && look.quality === 'high';
    };

    W.update = function (time, ctx) {
      var t = time || 0;
      clouds.rotation.y = t * 0.0025;
      // støvkorn: sakte svevende, ren funksjon av tid
      for (var i = 0; i < DUST_N; i++) {
        var s = dustSeed[i], w = 0.05 + s[3] * 0.08;
        dust.c[i * 3] = 6 + (s[0] - 0.5) * 2.2 + Math.sin(t * w + s[4] * 6.28) * 0.25;
        dust.c[i * 3 + 1] = 1.7 + s[1] * 2.1 + Math.sin(t * w * 0.7 + s[5] * 6.28) * 0.18;
        dust.c[i * 3 + 2] = 2.5 + (s[2] - 0.5) * 2.2 + Math.cos(t * w * 0.9 + s[4] * 3.1) * 0.25;
      }
      var live = ctx && ctx.idle ? 1 : 0;
      windU.value.set(t, live);
      // løvfall fra alléen: bladene seiler ned i slynger og snur seg. Bare i levende bilde ute.
      fall.visible = live > 0 && env.studio < 0.5;
      if (fall.visible) {
        for (var j = 0; j < FALL_N; j++) {
          var q = fallSeed[j], per = 9 + q[0] * 6, x = t / per + q[1], c = Math.floor(x), f = x - c, r = frac1(q[2] + c * 0.618), r2 = frac1(q[3] + c * 0.414);
          var sw = t * (1.5 + q[4]) + q[5] * 6.28, y = 4.6 * (1 - f * 1.12), dn = clamp(y / 0.25, 0, 1);
          _fe.set(0.9 * Math.sin(sw) * dn, q[5] * 6.28 + t * 0.5 * dn, 1.1 * Math.cos(sw * 0.8) * dn);
          var k = 0.75 * smooth(0, 0.06, f) * (1 - smooth(0.96, 1, f)) * (0.8 + 0.5 * q[4]);
          _fm.compose(_fp.set(4 + r * 26 + f * 1.2 + 0.32 * Math.sin(sw), Math.max(0.035, y), (r2 < 0.5 ? -1 : 1) * (2.6 + frac1(r2 * 7) * 1.9) + 0.3 * Math.cos(sw * 0.8)), _fq.setFromEuler(_fe), _fs.set(k, k, k));
          fall.setMatrixAt(j, _fm);
        }
        fall.instanceMatrix.needsUpdate = true;
      }
    };

    W.dispose = function () {
      root.traverse(function (o) { o.onBeforeRender = function () {}; });
      bbSets = []; leafDepth.dispose();
      if (scene.onBeforeRender && prevSceneBR !== undefined) scene.onBeforeRender = prevSceneBR;
      if (root.parent) root.parent.remove(root);
    };

    W.applyEnv({ bg: _bg, night: 0, lamps: 0, windows: 0, studio: 0 });
    W.update(0, { idle: 0 });
    return W;
  };

  window.Film = window.Film || {};
  window.FilmWorld = window.Film.world = FilmWorld;
})();
