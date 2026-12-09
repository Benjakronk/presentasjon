/* Filmens virkemidler – world.js (eier: miljo)
 * Prosedyrisk miljø i «dukkefilm-sett»-stil: plassen foran skolebygget, alléen, rommet bak døra,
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
   * Canvas-teksturer (tegnefunksjoner)
   * ===================================================================== */
  /* Brostein i uregelmessig forband, sømløs i begge retninger */
  function drawCobble(base, joint, seed, rows) {
    return function (g, w, h) {
      var R = rng(seed);
      g.fillStyle = joint; g.fillRect(0, 0, w, h);
      var rh = h / rows;
      for (var r = 0; r < rows; r++) {
        var y0 = r * rh, x = R() * w, end = x + w;
        while (x < end - 1) {
          var sw = rh * (0.8 + R() * 1.05);
          if (end - x - sw < rh * 0.55) sw = end - x;
          var dl = (R() - 0.5) * 0.075, j = 1.4 + R() * 1.1, rad = rh * (0.18 + R() * 0.16);
          var top = vary(base, dl + 0.03, 0), bot = vary(base, dl - 0.045, 0.01);
          for (var k = -1; k <= 0; k++) {
            var sx = x + k * w;
            if (sx > w || sx + sw < 0) continue;
            var gr = g.createLinearGradient(0, y0, 0, y0 + rh);
            gr.addColorStop(0, top); gr.addColorStop(1, bot);
            g.fillStyle = gr;
            rrect(g, sx + j, y0 + j, sw - 2 * j, rh - 2 * j, rad); g.fill();
          }
          x += sw;
        }
      }
      // flekker og slitasje (lav kontrast)
      for (var i = 0; i < 220; i++) {
        var dark = R() < 0.6;
        blot(g, w, h, R() * w, R() * h, 3 + R() * 16, dark ? 'rgba(40,34,28,' + (0.05 + R() * 0.08) + ')' : 'rgba(255,250,240,' + (0.03 + R() * 0.05) + ')');
      }
    };
  }
  /* Plassen: radiært lagt stein i ringer, kantstein og mørk kantring (tekstur dekker r 5,45) */
  function drawPlaza(seed) {
    return function (g, w) {
      var R = rng(seed), c = w / 2, s = c / 5.45, TAU = Math.PI * 2;
      g.fillStyle = '#7a7268'; g.fillRect(0, 0, w, w);
      function sector(r0, r1, a0, a1, col, jt) {
        var jr = jt / s, ja0 = a0 + jr / ((r0 + r1) / 2), ja1 = a1 - jr / ((r0 + r1) / 2);
        g.beginPath();
        g.arc(c, c, (r1 - jr) * s, ja0, ja1, false);
        g.arc(c, c, (r0 + jr) * s, ja1, ja0, true);
        g.closePath(); g.fillStyle = col; g.fill();
      }
      // midtrosett
      g.fillStyle = '#9d9282'; g.beginPath(); g.arc(c, c, 0.34 * s, 0, TAU); g.fill();
      for (var p = 0; p < 8; p++) sector(0.06, 0.32, p / 8 * TAU, (p + 1) / 8 * TAU, vary(p % 2 ? '#b8ad9c' : '#a89c8a', (R() - 0.5) * 0.04), 1.6);
      // ringer
      var r = 0.36, ring = 0;
      while (r < 4.98) {
        var rw = 0.2 + R() * 0.03; if (r + rw > 5.0) rw = 5.0 - r;
        var n = Math.max(6, Math.round(TAU * (r + rw / 2) / (0.22 + R() * 0.06))), off = R() * TAU;
        for (var i = 0; i < n; i++) {
          var a0 = off + i / n * TAU, a1 = off + (i + 1) / n * TAU;
          sector(r, r + rw, a0, a1, vary('#b2a796', (R() - 0.5) * 0.075, (R() - 0.5) * 0.02), 1.5);
        }
        r += rw; ring++;
      }
      // kantstein 5,0–5,2
      var nk = 64;
      for (var k = 0; k < nk; k++) sector(5.0, 5.2, k / nk * TAU, (k + 1) / nk * TAU, vary('#958b7c', (R() - 0.5) * 0.05), 1.4);
      // mørk kantring 5,2–5,45
      var nd = 80;
      for (var d = 0; d < nd; d++) sector(5.2, 5.45, d / nd * TAU, (d + 1) / nd * TAU, vary('#6f6a62', (R() - 0.5) * 0.04), 1.2);
      for (var f = 0; f < 120; f++) {
        var fa = R() * TAU, fr = Math.sqrt(R()) * 5.1;
        blot(g, w * 3, w * 3, c + Math.cos(fa) * fr * s, c + Math.sin(fa) * fr * s, 4 + R() * 14, 'rgba(50,42,34,' + (0.04 + R() * 0.06) + ')');
      }
    };
  }
  /* Gangvei: heller i forband (u = x, 4 m per rute), kantstein langs begge kanter (v = z) */
  function drawPath(seed) {
    return function (g, w, h) {
      var R = rng(seed);
      g.fillStyle = '#8e8573'; g.fillRect(0, 0, w, h);
      var curb = h * 0.15 / 4;
      // kantstein
      for (var side = 0; side < 2; side++) {
        var y0 = side ? h - curb : 0, x = 0;
        while (x < w) {
          var cl = w / 6;
          g.fillStyle = vary('#9a9284', (R() - 0.5) * 0.04);
          rrect(g, x + 1.5, y0 + 1.5, cl - 3, curb - 3, 2); g.fill();
          x += cl;
        }
      }
      var rows = 6, rh = (h - 2 * curb) / rows;
      for (var r = 0; r < rows; r++) {
        var yy = curb + r * rh, xs = R() * w, end = xs + w;
        while (xs < end - 1) {
          var sw = w / 8 * (0.9 + R() * 0.8);
          if (end - xs - sw < w / 16) sw = end - xs;
          var dl = (R() - 0.5) * 0.06;
          for (var k = -1; k <= 0; k++) {
            var sx = xs + k * w;
            if (sx > w || sx + sw < 0) continue;
            var gr = g.createLinearGradient(0, yy, 0, yy + rh);
            gr.addColorStop(0, vary('#c4baa7', dl + 0.02)); gr.addColorStop(1, vary('#c4baa7', dl - 0.03));
            g.fillStyle = gr; rrect(g, sx + 2, yy + 2, sw - 4, rh - 4, 3); g.fill();
          }
          xs += sw;
        }
      }
      for (var i = 0; i < 90; i++) blot(g, w, h, R() * w, curb + R() * (h - 2 * curb), 4 + R() * 16, 'rgba(60,50,40,' + (0.03 + R() * 0.05) + ')');
    };
  }
  /* Puss: rolige sjatteringer, ingen mønster; AO over sokkel og under gesims bakt inn (u 24 m, v 7 m) */
  function drawPlaster(base, seed) {
    return function (g, w, h) {
      var R = rng(seed);
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 260; i++) {
        var light = R() < 0.5;
        blot(g, w * 4, h * 4, R() * w, R() * h, 18 + R() * 90, light ? 'rgba(255,248,235,' + (0.025 + R() * 0.03) + ')' : 'rgba(70,55,40,' + (0.02 + R() * 0.03) + ')');
      }
      // svake vertikale renner fra gesimsen (bare øverst – over vinduene)
      for (var s = 0; s < 26; s++) {
        var x = R() * w, gr = g.createLinearGradient(0, 0, 0, h * 0.18);
        gr.addColorStop(0, 'rgba(70,58,44,0.06)'); gr.addColorStop(1, 'rgba(70,58,44,0)');
        g.fillStyle = gr; g.fillRect(x, 0, 6 + R() * 18, h * 0.18);
      }
      // fin kornstruktur, svært lav kontrast
      for (var k = 0; k < 9000; k++) {
        g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.03)';
        g.fillRect(R() * w, R() * h, 1.5, 1.5);
      }
      function band(y0m, y1m, a, down) {
        var y0 = h - y0m / 7 * h, y1 = h - y1m / 7 * h;
        var gr = g.createLinearGradient(0, y0, 0, y1);
        gr.addColorStop(down ? 1 : 0, 'rgba(40,30,20,' + a + ')'); gr.addColorStop(down ? 0 : 1, 'rgba(40,30,20,0)');
        g.fillStyle = gr; g.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0));
      }
      band(0.6, 1.0, 0.12, false);   // over sokkelen
      band(6.2, 6.56, 0.14, true);   // under gesimsen
      band(2.75, 2.95, 0.07, true);  // under gurtgesimsen
    };
  }
  /* Vindusglass: svak gradient + antydet gardin på sidene */
  function drawGlass(g, w, h) {
    var gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#4a5866'); gr.addColorStop(0.45, '#2c3642'); gr.addColorStop(1, '#1d242c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    var rf = g.createLinearGradient(0, 0, w, h);
    rf.addColorStop(0.2, 'rgba(255,255,255,0)'); rf.addColorStop(0.32, 'rgba(255,255,255,0.08)'); rf.addColorStop(0.4, 'rgba(255,255,255,0)');
    g.fillStyle = rf; g.fillRect(0, 0, w, h);
    for (var side = 0; side < 2; side++) {
      var cw = w * 0.2, x0 = side ? w - cw : 0;
      g.fillStyle = 'rgba(150,135,115,0.28)'; g.fillRect(x0, 0, cw, h);
      for (var f = 0; f < 3; f++) { g.fillStyle = 'rgba(40,30,20,0.12)'; g.fillRect(x0 + cw * (0.2 + f * 0.28), 0, cw * 0.08, h); }
    }
  }
  /* Tregulv (mørkt), planker langs v */
  function drawWood(g, w, h) {
    var R = rng(41), n = 8, pw = w / n;
    g.fillStyle = '#1c1612'; g.fillRect(0, 0, w, h);
    for (var i = 0; i < n; i++) {
      var y = R() * h;
      for (var k = 0; k < 2; k++) {
        var len = h * (0.5 + R() * 0.4);
        g.fillStyle = vary('#3a2c22', (R() - 0.5) * 0.06);
        g.fillRect(i * pw + 1, y - h, pw - 2, len - 2); g.fillRect(i * pw + 1, y, pw - 2, len - 2); g.fillRect(i * pw + 1, y + h, pw - 2, len - 2);
        y += len;
      }
      for (var s = 0; s < 6; s++) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(i * pw + 3 + R() * (pw - 6), 0, 1, h); }
    }
  }
  /* Taktegl */
  function drawTiles(g, w, h) {
    var R = rng(23), rows = 8, cols = 8, th = h / rows, tw = w / cols;
    g.fillStyle = '#3e2c26'; g.fillRect(0, 0, w, h);
    for (var r = 0; r < rows; r++) for (var c = -1; c < cols; c++) {
      var x = c * tw + (r % 2 ? tw / 2 : 0), y = r * th;
      var gr = g.createLinearGradient(0, y, 0, y + th);
      var dl = (R() - 0.5) * 0.06;
      gr.addColorStop(0, vary('#7a564a', dl - 0.06)); gr.addColorStop(0.75, vary('#7a564a', dl + 0.03)); gr.addColorStop(1, vary('#7a564a', dl - 0.08));
      g.fillStyle = gr; rrect(g, x + 1, y + 1, tw - 2, th - 1, tw * 0.3); g.fill();
    }
  }
  /* Urskive: tallstreker, lesbar på 65–85 mm */
  function drawClock(g, w) {
    var c = w / 2, R0 = w / 2 - 2;
    g.fillStyle = '#d9d2c3'; g.fillRect(0, 0, w, w);
    var gr = g.createRadialGradient(c, c * 0.8, 0, c, c, R0);
    gr.addColorStop(0, '#fbf8f0'); gr.addColorStop(1, '#ebe4d4');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, R0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#cfc6b3'; g.lineWidth = 3; g.beginPath(); g.arc(c, c, R0 * 0.93, 0, Math.PI * 2); g.stroke();
    g.lineCap = 'round';
    for (var i = 0; i < 60; i++) {
      var a = i / 60 * Math.PI * 2, big = i % 5 === 0, q = i % 15 === 0;
      var r1 = R0 * 0.94, r0 = R0 * (q ? 0.7 : big ? 0.76 : 0.88);
      g.strokeStyle = '#24272c'; g.lineWidth = q ? 15 : big ? 11 : 3.5;
      g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); g.stroke();
    }
  }
  /* Månen: svake kratere og hav */
  function drawMoon(g, w) {
    var R = rng(77), c = w / 2;
    g.fillStyle = '#f4efe0'; g.fillRect(0, 0, w, w);
    var mar = [[0.38, 0.36, 0.2], [0.6, 0.42, 0.16], [0.52, 0.62, 0.13], [0.3, 0.6, 0.1]];
    for (var i = 0; i < mar.length; i++) blot(g, w * 3, w * 3, mar[i][0] * w, mar[i][1] * w, mar[i][2] * w, 'rgba(170,160,140,0.32)');
    for (var k = 0; k < 26; k++) {
      var x = (0.15 + R() * 0.7) * w, y = (0.15 + R() * 0.7) * w, r = (0.012 + R() * 0.045) * w;
      g.fillStyle = 'rgba(160,150,130,0.25)'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,252,240,0.3)'; g.beginPath(); g.arc(x - r * 0.15, y - r * 0.15, r * 0.7, 0, Math.PI * 2); g.fill();
    }
    var lim = g.createRadialGradient(c, c, c * 0.6, c, c, c);
    lim.addColorStop(0, 'rgba(120,110,95,0)'); lim.addColorStop(1, 'rgba(120,110,95,0.22)');
    g.fillStyle = lim; g.fillRect(0, 0, w, w);
  }
  /* Sky: myke klumper, flat underside, litt mørkere nederst */
  function drawCloud(seed) {
    return function (g, w, h) {
      var R = rng(seed);
      g.clearRect(0, 0, w, h);
      var base = h * 0.72;
      for (var i = 0; i < 11; i++) {
        var x = w * (0.16 + 0.68 * R()), r = h * (0.16 + R() * 0.2), y = base - r * (0.35 + R() * 0.5);
        var gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.globalCompositeOperation = 'destination-out';
      var cut = g.createLinearGradient(0, base - h * 0.05, 0, base + h * 0.08);
      cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = cut; g.fillRect(0, base - h * 0.05, w, h);
      g.globalCompositeOperation = 'source-atop';
      var sh = g.createLinearGradient(0, h * 0.2, 0, base);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(150,158,175,0.45)');
      g.fillStyle = sh; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    };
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
        if (p.m) p.geo.applyMatrix4(p.m);
        if (!p.geo.attributes.normal) p.geo.computeVertexNormals();
        nv += p.geo.attributes.position.count;
        ni += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count;
      }
      var cs = o.alpha ? 4 : 3;
      var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * cs);
      var uv = o.uv ? new Float32Array(nv * 2) : null;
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
          if (uv) { uv[k * 2] = U ? U.getX(j) : 0; uv[k * 2 + 1] = U ? U.getY(j) : 0; }
        }
        if (g.index) for (j = 0; j < g.index.count; j++) idx[io++] = g.index.getX(j) + vo;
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

    /* =================================================================
     * Teksturer
     * ================================================================= */
    var tex = {
      cobble: look.canvasTex(1024, 1024, drawCobble('#8c857a', '#5f5950', 7, 34), { repeat: [1, 1] }),
      plaza: look.canvasTex(1024, 1024, drawPlaza(11)),
      path: look.canvasTex(512, 512, drawPath(3), { repeat: [8, 1] }),
      plaster: look.canvasTex(1024, 512, drawPlaster('#c8b69a', 5)),
      glass: look.canvasTex(64, 128, drawGlass),
      wood: look.canvasTex(256, 256, drawWood, { repeat: [1.5, 1.2] }),
      tiles: look.canvasTex(256, 256, drawTiles, { repeat: [1, 1] }),
      clock: look.canvasTex(512, 512, drawClock),
      moon: look.canvasTex(256, 256, drawMoon),
      cloudA: look.canvasTex(256, 128, drawCloud(31)),
      pool: look.canvasTex(128, 128, drawPool),
      glow: look.glowTex()
    };
    W.glow = tex.glow;   // som i dag: glødteksturen (gravlys, dis, glorier)

    /* =================================================================
     * 1. Bakke: indre skive (opak) + ytre ring som toner ut (r 44 → 58)
     * ================================================================= */
    (function buildGround() {
      var rings = [0, 1.5, 3, 4.5, 6, 8, 10, 12.5, 15, 18, 21, 25, 29, 33, 37, 44], seg = sg(72, 32);
      var outer = [44, 48, 52, 56, 60];
      function disc(radii, alpha) {
        var nr = radii.length, nv = 1 + (nr - 1) * (seg + 1), cs = alpha ? 4 : 3;
        var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * cs), idx = [];
        var v = 0, first = radii[0] === 0;
        function put(x, z) {
          pos[v * 3] = x; pos[v * 3 + 1] = 0; pos[v * 3 + 2] = z; nor[v * 3 + 1] = 1;
          uv[v * 2] = x / 8.75; uv[v * 2 + 1] = -z / 8.75;
          // stor, svak skitt-variasjon (lavfrekvent støy), ±6 %
          var n = noise3(x * 0.09, 0, z * 0.09, 3) * 0.7 + noise3(x * 0.31, 1, z * 0.31, 4) * 0.3;
          var k = 0.94 + n * 0.12;
          // litt mørkere og fuktigere langs fasaden og under trærne
          if (z < -7 && z > -9.5 && Math.abs(x) < 12.5) k *= 0.93;
          col[v * cs] = col[v * cs + 1] = col[v * cs + 2] = k;
          if (alpha) { var r = Math.sqrt(x * x + z * z); col[v * cs + 3] = 1 - smooth(44, 58, r); }
          v++;
        }
        if (first) put(0, 0);
        var startRing = first ? 1 : 0;
        for (var ri = startRing; ri < nr; ri++) for (var s = 0; s <= seg; s++) {
          var a = s / seg * TAU; put(Math.cos(a) * radii[ri], -Math.sin(a) * radii[ri]);
        }
        var base = first ? 1 : 0;
        if (first) for (var s1 = 0; s1 < seg; s1++) idx.push(0, base + s1, base + s1 + 1);
        for (var r2 = 0; r2 < nr - 1 - (first ? 1 : 0); r2++) {
          var a0 = base + r2 * (seg + 1), a1 = a0 + seg + 1;
          for (var s2 = 0; s2 < seg; s2++) idx.push(a0 + s2, a1 + s2, a1 + s2 + 1, a0 + s2, a1 + s2 + 1, a0 + s2 + 1);
        }
        var g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(pos, 3));
        g.setAttribute('normal', new T.BufferAttribute(nor, 3));
        g.setAttribute('uv', new T.BufferAttribute(uv, 2));
        g.setAttribute('color', new T.BufferAttribute(col, cs));
        g.setIndex(idx);
        return look.geo(g);
      }
      var inner = mesh(disc(rings, false), look.mat('ground', '#ffffff', { map: tex.cobble, vertexColors: true }), root, { cast: false });
      inner.name = 'bakke'; inner.renderOrder = -10;   // tegnes etter store dekkende flater (mindre overtegning)
      var ring = mesh(disc(outer, true), look.mat('ground', '#ffffff', { map: tex.cobble, vertexColors: true, transparent: true, depthWrite: false }), root, { cast: false });
      ring.renderOrder = -50; ring.name = 'bakke-ytre';

      // Plassen r 5,2 (+ kantring til 5,45), radiært lagt
      var pg = new T.CircleGeometry(5.45, sg(96, 40)); pg.rotateX(-Math.PI / 2); pg.translate(0, 0.009, 0);
      mesh(look.geo(pg), look.mat('ground', '#ffffff', { map: tex.plaza }), root, { cast: false }).name = 'plass';
      // Gangvei 32 × 4 sentrert x 19,5, kantstein langs z = ±2,0
      var wg = plane(32, 4); wg.rotateX(-Math.PI / 2); wg.translate(19.5, 0.004, 0);
      mesh(look.geo(wg), look.mat('ground', '#ffffff', { map: tex.path }), root, { cast: false }).name = 'gangvei';
    })();

    /* =================================================================
     * 2. Bygget: fasade med vindusdybde, sokkel, gesims, kvadre, renne, rør, dør, tak
     * ================================================================= */
    var FZ = -9;
    var WIN_X = [-10, -7.5, -5, -2.5, 2.5, 5, 7.5, 10];
    var wins = [];
    WIN_X.forEach(function (x) {
      var ax = Math.abs(x);
      wins.push({ x: x, y: 1.6, w: 1.0, h: 1.4, sill: true, kind: ax === 10 ? 'dim' : 'warm' });
      wins.push({ x: x, y: 4.6, w: 1.0, h: 1.5, sill: true, kind: ax === 5 ? 'cool' : 'warm' });
    });
    wins.push({ x: 0, y: 4.6, w: 0.9, h: 1.5, sill: false, kind: 'warm' });
    var TRANSOM = { x0: -0.6, x1: 0.6, y0: 2.4, y1: 2.72 };   // overlys – holdes under klokka (bunn 2,915)

    var arch = new Parts();     // lister, sokkel, karmer (vertexfarger)
    var glassP = { warm: new Parts(), cool: new Parts(), dim: new Parts() };
    var C = { trim: '#e3d9c7', frame: '#ece5d6', stone: '#857766', quoin: '#b9ab94', reveal: '#b4a389', pipe: '#4e5552', door: '#5b3b28' };

    (function buildFacade() {
      // Fasadeflaten med hull for vinduer, dør og overlys
      var sh = new T.Shape();
      sh.moveTo(-12, 0); sh.lineTo(-0.6, 0); sh.lineTo(-0.6, 2.3); sh.lineTo(0.6, 2.3); sh.lineTo(0.6, 0);
      sh.lineTo(12, 0); sh.lineTo(12, 7); sh.lineTo(-12, 7); sh.lineTo(-12, 0);
      function hole(x0, y0, x1, y1) { var p = new T.Path(); p.moveTo(x0, y0); p.lineTo(x0, y1); p.lineTo(x1, y1); p.lineTo(x1, y0); p.lineTo(x0, y0); sh.holes.push(p); }
      wins.forEach(function (w) { hole(w.x - w.w / 2, w.y - w.h / 2, w.x + w.w / 2, w.y + w.h / 2); });
      hole(TRANSOM.x0, TRANSOM.y0, TRANSOM.x1, TRANSOM.y1);
      var fg = new T.ShapeGeometry(sh, 1);
      var P = fg.attributes.position, U = fg.attributes.uv;
      for (var i = 0; i < P.count; i++) { U.setXY(i, (P.getX(i) + 12) / 24, P.getY(i) / 7); P.setZ(i, FZ); }
      var fac = mesh(look.geo(fg), look.mat('clay', '#ffffff', { map: tex.plaster }), root, { cast: true });
      fac.name = 'fasade'; fac.renderOrder = -12;     // fasaden før kulisser og bakke: det bak avvises i dybdetesten

      // Vinduer: smyg 0,14, omramming, karm med midtpost og sprosse, brett, glass
      var D0 = 0.14;
      function opening(x, y, w, h, depth, revealCol, revShade) {
        // smyg (innvendige flater i åpningen)
        var zc = FZ - depth / 2;
        arch.add(plane(depth, h), revealCol, mtx(x - w / 2, y, zc, 0, Math.PI / 2, 0), revShade);
        arch.add(plane(depth, h), revealCol, mtx(x + w / 2, y, zc, 0, -Math.PI / 2, 0), revShade);
        arch.add(plane(w, depth), revealCol, mtx(x, y + h / 2, zc, Math.PI / 2, 0, 0), revShade * 0.8);
        arch.add(plane(w, depth), revealCol, mtx(x, y - h / 2, zc, -Math.PI / 2, 0, 0), revShade * 1.05);
      }
      wins.forEach(function (w) {
        var x = w.x, y = w.y, ww = w.w, hh = w.h, fz = FZ - 0.11;
        opening(x, y, ww, hh, D0, C.reveal, 0.92);
        // omramming (flat list rundt åpningen)
        var b = 0.09, t = 0.03, zo = FZ + t / 2;
        arch.add(box(ww + 2 * b, b, t), C.trim, mtx(x, y + hh / 2 + b / 2, zo));
        if (w.sill) arch.add(box(ww + 2 * b, b * 0.6, t), C.trim, mtx(x, y - hh / 2 - b * 0.3, zo));
        arch.add(box(b, hh, t), C.trim, mtx(x - ww / 2 - b / 2, y, zo));
        arch.add(box(b, hh, t), C.trim, mtx(x + ww / 2 + b / 2, y, zo));
        if (w.sill) {   // «øyenbryn» over vinduet – liten gesims
          arch.add(box(ww + 0.34, 0.07, 0.1), C.trim, mtx(x, y + hh / 2 + b + 0.035, FZ + 0.05));
        }
        // karm
        var k = 0.06, kd = 0.06;
        arch.add(box(ww, k, kd), C.frame, mtx(x, y + hh / 2 - k / 2, fz));
        arch.add(box(ww, k, kd), C.frame, mtx(x, y - hh / 2 + k / 2, fz));
        arch.add(box(k, hh, kd), C.frame, mtx(x - ww / 2 + k / 2, y, fz));
        arch.add(box(k, hh, kd), C.frame, mtx(x + ww / 2 - k / 2, y, fz));
        arch.add(box(0.05, hh - k, kd * 0.9), C.frame, mtx(x, y, fz));                    // midtpost
        arch.add(box(ww - k, 0.045, kd * 0.9), C.frame, mtx(x, y + hh * 0.22, fz));        // sprosse (overvindu)
        // vindusbrett
        if (w.sill) arch.add(rbox(ww + 0.22, 0.05, 0.2, 0.012, 1), C.trim, mtx(x, y - hh / 2 - 0.02, FZ + 0.03));
        // glass
        var gl = plane(ww - 0.02, hh - 0.02);
        glassP[w.kind].add(gl, '#ffffff', mtx(x, y, FZ - 0.125));
      });

      // Sokkel i mørkere stein (0–0,6), med vannbrett
      [[-12.06, -0.78], [0.78, 12.06]].forEach(function (s) {
        var w = s[1] - s[0], cx = (s[0] + s[1]) / 2;
        arch.add(box(w, 0.6, 0.07), C.stone, mtx(cx, 0.3, FZ + 0.035));
        arch.add(rbox(w + 0.02, 0.05, 0.11, 0.015, 1), C.stone, mtx(cx, 0.61, FZ + 0.05), 1.08);
      });
      // Hjørnekvadre
      for (var side = -1; side <= 1; side += 2) {
        for (var q = 0; q < 14; q++) {
          var y0 = 0.62 + q * 0.42, long = q % 2 === 0, bw = long ? 0.6 : 0.38;
          arch.add(box(bw, 0.39, 0.04), C.quoin, mtx(side * (12 - bw / 2 + 0.02), y0 + 0.2, FZ + 0.02), 1 - (q % 3) * 0.02);
          arch.add(box(0.04, 0.39, long ? 0.38 : 0.6), C.quoin, mtx(side * 12.02, y0 + 0.2, FZ - (long ? 0.19 : 0.3) + 0.02), 0.95);
        }
      }
      // Gurtgesims (y 3,0)
      arch.add(box(24.1, 0.1, 0.07), C.trim, mtx(0, 3.0, FZ + 0.035));
      arch.add(rbox(24.14, 0.045, 0.11, 0.012, 1), C.trim, mtx(0, 3.06, FZ + 0.055));
      // Hovedgesims – profil ekstrudert langs x (og korte returer langs sidene)
      var prof = [[0, 6.55], [0.04, 6.55], [0.04, 6.62], [0.08, 6.64], [0.1, 6.7], [0.15, 6.73], [0.21, 6.79], [0.27, 6.87], [0.33, 6.94], [0.38, 6.98], [0.38, 7.08], [0.41, 7.1], [0.41, 7.16], [0, 7.16]];
      function cornice(len) {
        var s2 = new T.Shape(); s2.moveTo(prof[0][0], prof[0][1]);
        for (var i2 = 1; i2 < prof.length; i2++) s2.lineTo(prof[i2][0], prof[i2][1]);
        return new T.ExtrudeGeometry(s2, { depth: len, bevelEnabled: false, steps: 1, curveSegments: 1 });
      }
      arch.add(cornice(24.82), C.trim, mtx(12.41, 0, FZ, 0, -Math.PI / 2, 0));
      arch.add(cornice(5.3), C.trim, mtx(12, 0, -14.3, 0, 0, 0));
      arch.add(cornice(5.3), C.trim, mtx(-12, 0, FZ, 0, Math.PI, 0));
      // Takrenne og nedløpsrør (x = ±11,6)
      arch.add(cyl(0.065, 0.065, 24.9, sg(10), false), C.pipe, mtx(0, 7.12, FZ + 0.47, 0, 0, Math.PI / 2));
      for (var sd = -1; sd <= 1; sd += 2) {
        var px = sd * 11.6;
        arch.add(cyl(0.05, 0.05, 6.55, sg(10), true), C.pipe, mtx(px, 0.45 + 6.55 / 2, FZ + 0.1));
        arch.add(tube([[px, 6.99, FZ + 0.1], [px, 7.06, FZ + 0.2], [px, 7.06, FZ + 0.4], [px, 7.12, FZ + 0.47]], 0.045, 6, sg(8)), C.pipe);
        arch.add(tube([[px, 0.5, FZ + 0.1], [px, 0.32, FZ + 0.14], [px, 0.2, FZ + 0.3]], 0.05, 5, sg(8)), C.pipe);
        for (var bk = 0; bk < 4; bk++) arch.add(box(0.13, 0.04, 0.1), C.pipe, mtx(px, 1.4 + bk * 1.6, FZ + 0.05), 0.85);
      }
      // Dør: pilastre, overstykke, overlys, terskel, smyg (døråpningen holdes fri: |x| < 0,6)
      arch.add(box(0.16, 2.77, 0.05), C.trim, mtx(-0.68, 1.385, FZ + 0.025));
      arch.add(box(0.16, 2.77, 0.05), C.trim, mtx(0.68, 1.385, FZ + 0.025));
      arch.add(rbox(1.84, 0.1, 0.1, 0.02, 1), C.trim, mtx(0, 2.82, FZ + 0.05));
      arch.add(rbox(1.96, 0.04, 0.15, 0.012, 1), C.trim, mtx(0, 2.88, FZ + 0.075));
      opening(0, (TRANSOM.y0 + TRANSOM.y1) / 2, 1.2, TRANSOM.y1 - TRANSOM.y0, 0.14, C.reveal, 0.85);
      arch.add(box(1.2, 0.1, 0.1), C.door, mtx(0, 2.35, FZ - 0.07));                       // losholt mellom dør og overlys
      arch.add(box(0.05, TRANSOM.y1 - TRANSOM.y0, 0.05), C.frame, mtx(-0.2, (TRANSOM.y0 + TRANSOM.y1) / 2, FZ - 0.11));
      arch.add(box(0.05, TRANSOM.y1 - TRANSOM.y0, 0.05), C.frame, mtx(0.2, (TRANSOM.y0 + TRANSOM.y1) / 2, FZ - 0.11));
      glassP.warm.add(plane(1.18, TRANSOM.y1 - TRANSOM.y0 - 0.02), '#ffffff', mtx(0, (TRANSOM.y0 + TRANSOM.y1) / 2, FZ - 0.125));
      // dørsmyg 0,3 dyp (mørkere)
      arch.add(plane(0.3, 2.3), '#5b5148', mtx(-0.6, 1.15, FZ - 0.15, 0, Math.PI / 2, 0));
      arch.add(plane(0.3, 2.3), '#5b5148', mtx(0.6, 1.15, FZ - 0.15, 0, -Math.PI / 2, 0));
      arch.add(plane(1.2, 0.3), '#4a423a', mtx(0, 2.3, FZ - 0.15, Math.PI / 2, 0, 0));
      arch.add(box(1.2, 0.012, 0.42), '#7d756a', mtx(0, 0.006, FZ - 0.09));                  // flat terskel
      // Byggets sider og bakvegg (vender utover), med enkle vinduer på sidene
      arch.add(plane(5.3, 7.16), '#bfae93', mtx(12, 3.58, -11.65, 0, Math.PI / 2, 0));
      arch.add(plane(5.3, 7.16), '#bfae93', mtx(-12, 3.58, -11.65, 0, -Math.PI / 2, 0));
      arch.add(plane(24, 7.16), '#b8a78d', mtx(0, 3.58, -14.3, 0, Math.PI, 0));
      [-10.7, -12.7].forEach(function (z) {
        [1.6, 4.6].forEach(function (y) {
          for (var s3 = -1; s3 <= 1; s3 += 2) {
            var ry = s3 > 0 ? Math.PI / 2 : -Math.PI / 2, xx = s3 * 12;
            arch.add(box(0.03, 1.46, 1.06), C.trim, mtx(xx + s3 * 0.015, y, z));
            arch.add(rbox(0.16, 0.05, 1.12, 0.012, 1), C.trim, mtx(xx + s3 * 0.08, y - 0.72, z));
            glassP.warm.add(plane(0.86, 1.3), '#ffffff', mtx(xx + s3 * 0.035, y, z, 0, ry, 0));
            arch.add(box(0.04, 1.3, 0.05), C.frame, mtx(xx + s3 * 0.04, y, z));
          }
        });
      });
    })();

    // Rommet bak døra: x ±3, z −9,3…−13, h 3. Mørkt; siktlinja |x| < 0,7, y 0–2,3 holdes fri.
    var room = new Parts();
    (function buildRoom() {
      var cw = '#3b352f', cb = '#26211d';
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
      room.add(rbox(0.9, 2.1, 0.04, 0.01, 1), '#2f2721', mtx(-1.9, 1.05, -12.98));
      room.add(sph(0.025, 8, 6), '#6b5a3a', mtx(-1.55, 1.0, -12.95));
      // knaggrekke på høyre sidevegg
      room.add(rbox(0.04, 0.12, 1.1, 0.01, 1), '#4a3f35', mtx(2.97, 1.68, -11.3));
      for (var k = 0; k < 4; k++) {
        room.add(cyl(0.012, 0.012, 0.1, 6), '#2a2420', mtx(2.92, 1.68, -10.9 - k * 0.27, 0, 0, Math.PI / 2));
        room.add(sph(0.02, 8, 6), '#2a2420', mtx(2.87, 1.68, -10.9 - k * 0.27));
      }
      // en jakke på knaggen (myk klump, mørk)
      room.add(lump(0.16, 10, 8, 0.12, 2.2, 9), '#2c3136', mtx(2.86, 1.35, -11.17, 0, 0, 0, 0.6, 1.9, 1.0));
    })();
    mesh(room.build(), look.mat('clay', '#ffffff', { vertexColors: true }), root, { cast: true }).name = 'rom';
    var floorG = plane(6, 3.7); floorG.rotateX(-Math.PI / 2); floorG.translate(0, 0.002, -11.15);
    mesh(look.geo(floorG), look.mat('ground', '#ffffff', { map: tex.wood }), root, { cast: false }).name = 'rom-gulv';

    // Fasadedetaljer og glass
    var archMesh = mesh(arch.build({ ao: function (x, y, z) { return z > -9.2 && z < -8.5 && y < 0.7 ? 0.9 + 0.1 * smooth(0, 0.7, y) : 1; } }),
      look.mat('clay', '#ffffff', { vertexColors: true }), root, { cast: true });
    archMesh.name = 'fasade-detaljer'; archMesh.renderOrder = -12;
    var GLASS = { warm: '#ffc978', cool: '#ffe3b0', dim: '#8a6a44' };
    ['warm', 'cool', 'dim'].forEach(function (k) {
      var m = look.mat('emissive', '#ffffff', { own: true, map: tex.glass, emissive: GLASS[k], emissiveIntensity: 0 });
      W.windowMats.push(m);
      if (glassP[k].list.length) mesh(glassP[k].build({ uv: true }), m, root, { cast: false }).name = 'vindusglass-' + k;
    });

    // Tak (valmtak med pipe) og himling i rommet – lag 3
    (function buildRoof() {
      var E = [[-12.45, 7.16, -8.5], [12.45, 7.16, -8.5], [12.45, 7.16, -14.5], [-12.45, 7.16, -14.5]];
      var R = [[-9.45, 8.5, -11.5], [9.45, 8.5, -11.5]];
      var pos = [], uv = [];
      function tri(a, b, c, side) {
        [a, b, c].forEach(function (p) {
          pos.push(p[0], p[1], p[2]);
          var u = side ? p[2] : p[0], v = p[1] * 1.45 + (side ? 0 : 0);
          uv.push(u / 2.4, v / 2.4);
        });
      }
      tri(E[0], E[1], R[1], 0); tri(E[0], R[1], R[0], 0);       // front
      tri(E[2], E[3], R[0], 0); tri(E[2], R[0], R[1], 0);       // bak
      tri(E[3], E[0], R[0], 1);                                  // venstre
      tri(E[1], E[2], R[1], 1);                                  // høyre
      tri(E[0], E[3], E[2], 0); tri(E[0], E[2], E[1], 0);       // underside (kaster skygge, mørk)
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      var cols = new Float32Array(pos.length);
      for (var i = 0; i < pos.length / 3; i++) { var k = i >= 18 ? 0.35 : 1; cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = k; }
      g.setAttribute('color', new T.BufferAttribute(cols, 3));
      var rp = new Parts();
      rp.add(g, '#ffffff');
      for (var s = -1; s <= 1; s += 2) {
        rp.add(rbox(0.7, 1.5, 0.7, 0.03, 1), '#9a7a68', mtx(s * 6, 8.65, -12.2));
        rp.add(rbox(0.84, 0.12, 0.84, 0.03, 1), '#7a6a60', mtx(s * 6, 9.42, -12.2));
      }
      // himling i rommet (vender ned)
      rp.add(plane(6, 3.7), '#2a2622', mtx(0, 3, -11.15, Math.PI / 2, 0, 0), 0.6);
      var roof = mesh(rp.build({ uv: true }), look.mat('clay', '#ffffff', { map: tex.tiles, vertexColors: true }), root, { cast: true, layer: 3 });
      roof.name = 'tak';
      W.ceiling.push(roof);
    })();

    /* =================================================================
     * 3. Alléen: lykter, trær, løse blader, lyspøler, glorier
     * ================================================================= */
    var LAMP_X = [6, 10, 14, 18, 22, 26, 30], LAMP_Z = [-2.5, 2.5];
    var lampPost = '#2b2f35';
    function lampParts(P, x, z) {
      var s1 = sg(8, 6), s2 = sg(6, 5);
      P.add(lathe([[0, 0], [0.17, 0], [0.17, 0.05], [0.12, 0.09], [0.12, 0.17], [0.075, 0.3], [0.08, 0.45], [0.045, 0.62], [0, 0.62]], s1), lampPost, mtx(x, 0, z));
      P.add(cyl(0.04, 0.046, 3.0, s2, true), lampPost, mtx(x, 0.6 + 1.5, z));
      P.add(lathe([[0.04, 3.5], [0.065, 3.56], [0.05, 3.63], [0.15, 3.77], [0.17, 3.81], [0, 3.81]], s1), lampPost, mtx(x, 0, z));
      for (var c = 0; c < 4; c++) {
        var a = c / 4 * TAU + Math.PI / 4;
        P.add(box(0.025, 0.4, 0.025), lampPost, mtx(x + Math.cos(a) * 0.172, 4.0, z + Math.sin(a) * 0.172, 0, -a, 0));
      }
      var cap = new T.ConeGeometry(0.24, 0.2, 4, 1); cap.rotateY(Math.PI / 4);
      P.add(cap, lampPost, mtx(x, 4.3, z));
      P.add(cyl(0.2, 0.2, 0.03, 4), lampPost, mtx(x, 4.2, z, 0, Math.PI / 4, 0));
      P.add(sph(0.04, 6, 4), lampPost, mtx(x, 4.44, z));
    }
    function lampGlass() { return rbox(0.24, 0.36, 0.24, 0.025, 1); }
    var lampP = new Parts(), lampG = new Parts();
    LAMP_X.forEach(function (x) { LAMP_Z.forEach(function (z) { lampParts(lampP, x, z); lampG.add(lampGlass(), '#ffffff', mtx(x, 4.0, z)); }); });
    mesh(lampP.build(), look.mat('clay', '#ffffff', { vertexColors: true }), root, { cast: true }).name = 'lykter';
    var lampHeadMat = look.mat('emissive', '#f1e6c8', { own: true, emissive: '#ffcf7a', emissiveIntensity: 0 });
    W.lampHeads.push(lampHeadMat);
    mesh(lampG.build(), lampHeadMat, root, { cast: false }).name = 'lyktehoder';

    // Glorier rundt lyktehodene (ett tegnekall, kameravendt)
    var glowMat = look.mat('unlit', '#000000', { own: true, map: tex.glow, transparent: true, depthWrite: false, blending: 'additive', fog: false });
    var glows = Billboards(LAMP_X.length * 2, glowMat, root, 0);
    (function () { var i = 0; LAMP_X.forEach(function (x) { LAMP_Z.forEach(function (z) { glows.c.set([x, 4.0, z], i * 3); glows.s[i] = 1.8; i++; }); }); })();
    glows.mesh.name = 'glorier'; glows.mesh.renderOrder = 5;

    // Lyspøler på bakken under lyktene uten eget lys (motoren har to PointLight)
    var poolP = new Parts();
    LAMP_X.forEach(function (x) {
      LAMP_Z.forEach(function (z) {
        if (x === 6 && z === 2.5) return;   // her står det ekte lyset
        var d = new T.CircleGeometry(2.1, sg(24, 12)); d.rotateX(-Math.PI / 2);
        poolP.add(d, '#ffffff', mtx(x, 0.02, z));
      });
    });
    var poolMat = look.mat('unlit', '#000000', { own: true, map: tex.pool, transparent: true, depthWrite: false, blending: 'additive' });
    var pools = mesh(poolP.build({ uv: true }), poolMat, root, { cast: false, receive: false });
    pools.name = 'lyspoler'; pools.renderOrder = 2;

    // Høsttrær i z = ±4,6 mellom lyktene; kronebunn ≥ 3,2 m
    // første tre i x 8,8 (ikke 8): da holder krona seg utenfor høyre bildekant i komp-symmetri
    var TREE_X = [8.8, 12, 16, 20, 24, 28];
    var trunkP = new Parts(), crownP = new Parts();
    var AUTUMN = ['#a08650', '#956a4f', '#7f7d4a', '#9a7a48', '#8a6a4a', '#868249'];
    (function buildTrees() {
      var R = rng(101), n = 0;
      TREE_X.forEach(function (x) {
        [-4.6, 4.6].forEach(function (z) {
          var lean = (R() - 0.5) * 0.06, h = 3.5 + R() * 0.3;
          trunkP.add(lathe([[0, 0], [0.17, 0], [0.13, 0.15], [0.11, 0.6], [0.09, h * 0.75], [0.07, h], [0, h]], sg(8, 6)), '#5b4636', mtx(x, 0, z, lean, 0, lean));
          // to greiner opp i krona
          trunkP.add(tube([[0, h * 0.8, 0], [0.35, h + 0.3, 0.1], [0.6, h + 0.75, 0.2]], 0.045, 4, 5), '#5b4636', mtx(x, 0, z, 0, R() * TAU, 0));
          trunkP.add(tube([[0, h * 0.85, 0], [-0.3, h + 0.35, -0.1], [-0.5, h + 0.9, -0.2]], 0.04, 4, 5), '#5b4636', mtx(x, 0, z, 0, R() * TAU, 0));
          var base = AUTUMN[n % AUTUMN.length]; n++;
          var blobs = [[0, 4.75, 0, 1.25], [0.62, 4.35, 0.3, 0.85], [-0.6, 4.45, -0.25, 0.9], [0.05, 5.5, 0.1, 0.8]];
          for (var b = 0; b < blobs.length; b++) {
            var bb = blobs[b], sc = 0.92 + R() * 0.16, r = bb[3] * sc, cy = Math.max(bb[1], 3.26 + r * 1.08);
            crownP.add(lump(r, sg(9, 6), sg(6, 5), 0.16, 1.6, n * 7 + b), base, mtx(x + bb[0], cy, z + bb[2], 0, R() * TAU, 0, 1.05, 0.92, 1.05), 0.94 + R() * 0.12);
          }
        });
      });
    })();
    // egne materialer: oversikten kan klippe bort det som står foran motivet (AD r2 pkt. 12)
    mesh(trunkP.build(), look.mat('clay', '#ffffff', { own: true, vertexColors: true }), root, { cast: true }).name = 'stammer';
    mesh(crownP.build({ ao: function (x, y) { return 0.72 + 0.28 * smooth(3.3, 5.4, y); } }),
      look.mat('clay', '#ffffff', { own: true, vertexColors: true }), root, { cast: true }).name = 'trekroner';

    // 10 løse blader på bakken (utenfor gangveien), flate
    (function () {
      var R = rng(55), lp = new Parts(), pts = [[7.2, 3.4], [9.6, -3.9], [11.3, 5.6], [13.8, -5.2], [15.1, 3.1], [17.4, -2.9], [19.8, 5.9], [22.6, -4.4], [25.3, 3.6], [27.9, -5.7], [8.8, 6.2]];
      pts.forEach(function (p, i) {
        var lg = new T.CircleGeometry(0.075, 6); lg.rotateX(-Math.PI / 2); lg.scale(1, 1, 0.55);
        lp.add(lg, AUTUMN[i % AUTUMN.length], mtx(p[0], 0.012 + i * 0.0004, p[1], 0, R() * TAU, 0), 1.05);
      });
      mesh(lp.build(), look.mat('clay', '#ffffff', { vertexColors: true }), root, { cast: false }).name = 'blader';
    })();

    // Lyktenes lys: to PointLight som i dag (motoren styrer styrken)
    [[2.5, 3.7, -3], [6, 3.7, 2.5]].forEach(function (p) {
      var pl = new T.PointLight('#ffc879', 0, 14, 1.6); pl.position.set(p[0], p[1], p[2]); root.add(pl); W.lampLights.push(pl);
    });

    /* =================================================================
     * 4. Kulisser 34–46 m ute i tre dybdelag + lav mur
     * ================================================================= */
    var KUL_F = [0.08, 0.2, 0.34];          // luftperspektiv per lag
    var kulMeshes = [], kulNight = new Parts();
    (function buildKulisser() {
      var R = rng(2024);
      var layers = [new Parts(), new Parts(), new Parts()];
      var HOUSE = ['#b9a58a', '#a07a68', '#c2b39b', '#8f9a8c', '#b49a6e', '#a6a294', '#9c7f72', '#c4b8a2'];
      var ROOF = ['#6e5a50', '#5f5853', '#7a5f52', '#665249'];
      var TREE = ['#7d7a48', '#8c6e45', '#6f7448', '#5f6b44', '#8a7a50', '#7a6648'];
      function house(P, a, r, w, h, d, flat) {
        var x = Math.sin(a) * (r + d / 2), z = Math.cos(a) * (r + d / 2), ry = a + Math.PI;
        var wall = HOUSE[(R() * HOUSE.length) | 0], roofC = ROOF[(R() * ROOF.length) | 0];
        var M = mtx(x, 0, z, 0, ry, 0);
        function add(g, col, m, sh) { g.applyMatrix4(m); g.applyMatrix4(M); P.add(g, col, null, sh); }
        add(box(w, h, d), wall, mtx(0, h / 2, 0));
        if (flat) add(box(w + 0.3, 0.4, d + 0.3), roofC, mtx(0, h + 0.2, 0), 0.9);
        else {
          var hr = d * (0.32 + R() * 0.12), s3 = new T.Shape();
          s3.moveTo(-d / 2 - 0.35, 0); s3.lineTo(d / 2 + 0.35, 0); s3.lineTo(0, hr); s3.lineTo(-d / 2 - 0.35, 0);
          var rg = new T.ExtrudeGeometry(s3, { depth: w + 0.3, bevelEnabled: false, steps: 1 });
          rg.translate(0, 0, -(w + 0.3) / 2);
          add(rg, roofC, mtx(0, h, 0, 0, Math.PI / 2, 0));
          if (R() < 0.5) add(box(0.6, 1.4, 0.6), '#8a7468', mtx((R() - 0.5) * w * 0.6, h + hr * 0.6, -d * 0.15));
        }
        // vinduer på fronten (mørke i lagets farge; noen lyser om natta)
        var floors = Math.max(1, Math.floor((h - 0.8) / 2.7)), cols = Math.max(1, Math.floor(w / 2.1));
        for (var f = 0; f < floors; f++) for (var c = 0; c < cols; c++) {
          var wx = -w / 2 + (c + 0.5) * w / cols, wy = 1.5 + f * 2.7;
          var q = plane(0.85, 1.15); q.applyMatrix4(mtx(wx, wy, d / 2 + 0.02)); q.applyMatrix4(M);
          P.add(q, '#3b3a3c', null, 1);
          if (R() < 0.3) { var q2 = plane(0.75, 1.05); q2.applyMatrix4(mtx(wx, wy, d / 2 + 0.04)); q2.applyMatrix4(M); kulNight.add(q2, '#ffffff'); }
        }
      }
      function tree(P, a, r, h, conifer) {
        var x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (conifer) {
          P.add(cyl(0.12, 0.16, 1.2, 5, true), '#4d3e33', mtx(x, 0.6, z));
          P.add(new T.ConeGeometry(h * 0.24, h * 0.62, 7, 1), '#4f5b45', mtx(x, 1 + h * 0.31, z), 0.95 + R() * 0.1);
          P.add(new T.ConeGeometry(h * 0.17, h * 0.45, 7, 1), '#55624a', mtx(x, 1 + h * 0.62, z), 0.95 + R() * 0.1);
        } else {
          var col = TREE[(R() * TREE.length) | 0], cr = h * (0.24 + R() * 0.08);
          P.add(cyl(0.13, 0.2, h * 0.5, 5, true), '#4d3e33', mtx(x, h * 0.25, z));
          P.add(sph(cr, 7, 5), col, mtx(x, h - cr * 0.9, z, 0, R() * TAU, 0, 1.1, 0.95, 1.1), 0.95 + R() * 0.1);
          if (R() < 0.65) P.add(sph(cr * 0.75, 7, 5), col, mtx(x + (R() - 0.5) * cr, h - cr * 1.5, z + (R() - 0.5) * cr), 0.85 + R() * 0.1);
        }
      }
      // alléaksen (+X): hold |z| < 6 fri for høye kulisser i nærmeste lag, slik at linjene ender rent
      function inAlley(a, r) { var x = Math.sin(a) * r, z = Math.cos(a) * r; return x > 25 && Math.abs(z) < 6; }
      // Lag 1: trerekke 34–35,5 m + lav mur i r 36,8
      var a = 0;
      while (a < TAU) {
        var rr = 34 + R() * 1.5;
        if (!inAlley(a, rr)) tree(layers[0], a, rr, 6.5 + R() * 3, R() < 0.25);
        a += (5.5 + R() * 3.5) / 35;
      }
      var nm = sg(64, 32);
      for (var i = 0; i < nm; i++) {
        var a0 = i / nm * TAU, a1 = (i + 1) / nm * TAU, am = (a0 + a1) / 2, len = 2 * 36.8 * Math.sin((a1 - a0) / 2) + 0.05;
        layers[0].add(box(len, 1.3, 0.38), '#9a8f80', mtx(Math.sin(am) * 36.8, 0.65, Math.cos(am) * 36.8, 0, am, 0));
        layers[0].add(box(len, 0.08, 0.5), '#aaa090', mtx(Math.sin(am) * 36.8, 1.34, Math.cos(am) * 36.8, 0, am, 0));
        if (i % 4 === 0) layers[0].add(box(0.6, 1.7, 0.6), '#a39888', mtx(Math.sin(a0) * 36.8, 0.85, Math.cos(a0) * 36.8, 0, a0, 0));
      }
      // Lag 2: hus 6–9 m + trær
      a = R() * 0.1;
      while (a < TAU) {
        var w2 = 7 + R() * 5;
        if (R() < 0.72) house(layers[1], a, 38.5 + R() * 1.5, w2, 6 + R() * 3, 6 + R() * 2, R() < 0.25);
        else tree(layers[1], a, 39 + R() * 2, 8 + R() * 3, R() < 0.3);
        a += (w2 + 1.5 + R() * 4) / 40;
      }
      // Lag 3: høyere hus 8–11 m + trær, lysere/blåere via materialet
      a = 0.05;
      while (a < TAU) {
        var w3 = 8 + R() * 6;
        if (R() < 0.7) house(layers[2], a, 42.5 + R() * 2, w3, 8 + R() * 3, 7 + R() * 2, R() < 0.35);
        else tree(layers[2], a, 43 + R() * 2.5, 9 + R() * 3, R() < 0.35);
        a += (w3 + 1 + R() * 3) / 45;
      }
      for (var k = 0; k < 3; k++) {
        var m = look.mat('clay', '#ffffff', { own: true, vertexColors: true, emissive: '#000000', emissiveIntensity: 1 });
        var me = mesh(layers[k].build(), m, root, { cast: false, receive: false });
        me.name = 'kulisser-' + (k + 1);
        kulMeshes.push(me);
      }
    })();
    var kulNightMat = look.mat('unlit', '#000000', { own: true, map: tex.pool, transparent: true, depthWrite: false, blending: 'additive' });
    var kulNightMesh = mesh(kulNight.build({ uv: true }), kulNightMat, root, { cast: false, receive: false });
    kulNightMesh.name = 'kulisser-vinduslys';

    /* =================================================================
     * 5. Himmel: kuppel med gradient, skyer, stjerner (lag 3, fog: false)
     * ================================================================= */
    var dome, domeEl, clouds, stars;
    (function buildSky() {
      var g = new T.SphereGeometry(90, sg(36, 20), sg(20, 12));
      var P = g.attributes.position;
      domeEl = new Float32Array(P.count);
      for (var i = 0; i < P.count; i++) domeEl[i] = P.getY(i) / 90;
      g.setAttribute('color', new T.BufferAttribute(new Float32Array(P.count * 3), 3));
      g.deleteAttribute('uv');
      dome = mesh(look.geo(g), look.mat('unlit', '#ffffff', { own: true, vertexColors: true, side: 'back', fog: false, depthWrite: false }), root, { cast: false, receive: false, layer: 3 });
      dome.renderOrder = -100; dome.frustumCulled = false; dome.name = 'himmel';

      // skyer: 8 flate flak på kuppelen, vendt mot sentrum (mest mot +Z og −X)
      var R = rng(808), cp = new Parts();
      var az = [0.1, 0.8, 1.55, 2.25, 3.0, 3.8, 4.5, 5.2, 5.85];
      for (var c = 0; c < az.length; c++) {
        var el = (11 + R() * 13) * Math.PI / 180, rr = 82, a = az[c] + (R() - 0.5) * 0.3;
        var w = 16 + R() * 14, h = w * (0.42 + R() * 0.12);
        var q = plane(w, h);
        var x = Math.sin(a) * Math.cos(el) * rr, y = Math.sin(el) * rr + h * 0.2, z = Math.cos(a) * Math.cos(el) * rr;
        q.applyMatrix4(mtx(x, y, z, 0, a + Math.PI, 0));
        cp.add(q, '#ffffff');
      }
      clouds = mesh(cp.build({ uv: true }), look.mat('unlit', '#ffffff', { own: true, map: tex.cloudA, transparent: true, depthWrite: false, fog: false }), root, { cast: false, receive: false, layer: 3 });
      clouds.renderOrder = -90; clouds.frustumCulled = false; clouds.name = 'skyer';

      // stjerner: ≤ 300 små glødflak på kuppelen
      var sp = new Parts(), RS = rng(4242);
      for (var s = 0; s < 280; s++) {
        var u = RS(), az2 = RS() * TAU, el2 = Math.asin(0.1 + 0.9 * u);
        var r2 = 86, sz = 0.22 + Math.pow(RS(), 3) * 0.6;
        var qq = plane(sz, sz);
        qq.lookAt(V3(-Math.sin(az2) * Math.cos(el2), -Math.sin(el2), -Math.cos(az2) * Math.cos(el2)));
        qq.translate(Math.sin(az2) * Math.cos(el2) * r2, Math.sin(el2) * r2, Math.cos(az2) * Math.cos(el2) * r2);
        sp.add(qq, RS() < 0.2 ? '#ffe8c8' : '#ffffff', null, 0.6 + RS() * 0.4);
      }
      stars = mesh(sp.build({ uv: true }), look.mat('unlit', '#ffffff', { own: true, vertexColors: true, map: tex.glow, transparent: true, depthWrite: false, blending: 'additive', fog: false }), root, { cast: false, receive: false, layer: 3 });
      stars.renderOrder = -80; stars.frustumCulled = false; stars.name = 'stjerner';
    })();

    /* =================================================================
     * 6. Støvkorn i lyktelyset nær plassen (lag 3, bare «høy»)
     * ================================================================= */
    var DUST_N = 26, dust = null, dustSeed = [];
    var dustMat = look.mat('unlit', '#000000', { own: true, map: tex.glow, transparent: true, depthWrite: false, blending: 'additive', fog: false });
    dust = Billboards(DUST_N, dustMat, root, 3);
    dust.mesh.name = 'stov'; dust.mesh.renderOrder = 6;
    (function () { var R = rng(66); for (var i = 0; i < DUST_N; i++) { dustSeed.push([R(), R(), R(), R(), R(), R()]); dust.s[i] = 0.025 + R() * 0.025; } })();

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
      var P = new Parts(), dc = '#6b4430', pc = '#5d3a28', brass = '#c9a55a';
      P.add(rbox(1.16, 2.26, 0.05, 0.012, 1), dc, mtx(0.58, 1.13, 0));
      for (var s = -1; s <= 1; s += 2) {
        P.add(rbox(0.84, 0.95, 0.016, 0.02, 1), pc, mtx(0.58, 1.6, s * 0.027));
        P.add(rbox(0.84, 0.72, 0.016, 0.02, 1), pc, mtx(0.58, 0.55, s * 0.027));
        P.add(rbox(0.07, 0.16, 0.012, 0.01, 1), brass, mtx(1.04, 1.03, s * 0.031));
        P.add(rbox(0.13, 0.022, 0.022, 0.01, 1), brass, mtx(0.99, 1.05, s * 0.05));
        P.add(cyl(0.008, 0.008, 0.03, 6), brass, mtx(1.04, 1.05, s * 0.038, Math.PI / 2, 0, 0));
      }
      P.add(cyl(0.012, 0.012, 0.12, 6), '#2b2420', mtx(0.0, 0.35, 0)); P.add(cyl(0.012, 0.012, 0.12, 6), '#2b2420', mtx(0.0, 1.9, 0));
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }), { parent: leaf });
    });

    // --- klokke i [0; 3,4; −8,9], r 0,45 ---
    Prop('klokke', function (g, mat, pm) {
      g.position.set(0, 3.4, -8.9);
      var P = new Parts(), dark = '#2b2f35';
      var cs = lathe([[0, -0.04], [0.44, -0.04], [0.468, -0.03], [0.483, -0.005], [0.485, 0.02], [0.477, 0.04], [0.462, 0.048], [0.452, 0.043], [0.449, 0.028], [0.449, 0.02], [0, 0.02]], sg(48, 24));
      P.add(cs, dark, mtx(0, 0, 0, Math.PI / 2, 0, 0));
      P.add(rbox(0.16, 0.16, 0.08, 0.02, 1), dark, mtx(0, 0, -0.07), 0.85);   // feste mot veggen
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }));
      var face = new T.CircleGeometry(0.449, sg(48, 24)); face.translate(0, 0, 0.021);
      pm(look.geo(face), mat('clay', '#ffffff', { map: tex.clock }), { cast: false });
      var hm = mat('clay', '#24272c');
      var hh = new T.Group(); hh.position.z = 0.04; g.add(hh);
      var hg = rbox(0.034, 0.27, 0.008, 0.004, 1); hg.translate(0, 0.095, 0);
      pm(hg, hm, { parent: hh, cast: false });
      var mh = new T.Group(); mh.position.z = 0.05; g.add(mh);
      var mg = rbox(0.024, 0.39, 0.008, 0.004, 1); mg.translate(0, 0.14, 0);
      pm(mg, hm, { parent: mh, cast: false });
      var cap = cyl(0.026, 0.026, 0.014, 12); cap.rotateX(Math.PI / 2);
      pm(look.geo(cap), hm, { z: 0.058, cast: false });
      W.clockHands = { h: hh, m: mh };
    });

    // --- lykt1 (som allélyktene, med egen glorie) ---
    var lykt1Glow = null;
    Prop('lykt1', function (g, mat, pm, outline, blob) {
      var P = new Parts(); lampParts(P, 0, 0);
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }));
      var hmat = mat('emissive', '#f1e6c8', { emissive: '#ffcf7a', emissiveIntensity: 0 });
      W.lampHeads.push(hmat);
      pm(lampGlass(), hmat, { y: 4.0, cast: false });
      var gm = mat('unlit', '#000000', { map: tex.glow, transparent: true, depthWrite: false, blending: 'additive', fog: false });
      lykt1Glow = faceCam(pm(look.geo(plane(1.8, 1.8)), gm, { y: 4.0, cast: false, receive: false }));
      lykt1Glow.renderOrder = 5;
      blob(0.35);
    });

    // --- bord K: rundt kafébord, topp 0,75, r 0,45, støpejernsfot med tre bein ---
    Prop('bord', function (g, mat, pm, outline, blob) {
      var P = new Parts(), iron = '#33363b';
      P.add(lathe([[0, 0.712], [0.425, 0.712], [0.444, 0.718], [0.45, 0.731], [0.447, 0.743], [0.436, 0.75], [0, 0.75]], sg(44, 20)), '#d6cdbd');
      P.add(lathe([[0, 0.05], [0.055, 0.05], [0.06, 0.08], [0.04, 0.13], [0.03, 0.25], [0.027, 0.45], [0.04, 0.52], [0.042, 0.56], [0.03, 0.62], [0.035, 0.67], [0.09, 0.705], [0.1, 0.712], [0, 0.712]], sg(14, 8)), iron);
      for (var k = 0; k < 3; k++) {
        var a = k / 3 * TAU + 0.3;
        P.add(tube([[0, 0.24, 0], [0.12, 0.16, 0], [0.26, 0.06, 0], [0.33, 0.025, 0]], 0.017, 10, sg(6, 4)), iron, mtx(0, 0, 0, 0, a, 0));
        P.add(sph(0.026, 8, 6), iron, mtx(Math.cos(a) * 0.335, 0.022, -Math.sin(a) * 0.335));
      }
      var me = pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }));
      outline(me); blob(0.5);
    });

    // --- stolV / stolO K: kaféstol, sete i 0,45, rygg mot lokal −Z ---
    function chair(g, mat, pm, outline, blob) {
      var P = new Parts(), fr = '#3e342d', seat = '#8a6a48';
      P.add(lathe([[0, 0.418], [0.19, 0.418], [0.208, 0.425], [0.214, 0.437], [0.209, 0.449], [0.19, 0.455], [0, 0.455]], sg(28, 14)), seat);
      P.add(torus(0.205, 0.012, 5, sg(22, 12)), fr, mtx(0, 0.43, 0, Math.PI / 2, 0, 0));
      var legs = [[0.14, 0.14], [-0.14, 0.14], [0.14, -0.14], [-0.14, -0.14]];
      legs.forEach(function (l) {
        var sx = l[0] > 0 ? 1 : -1, sz = l[1] > 0 ? 1 : -1;
        P.add(tube([[l[0], 0.425, l[1]], [l[0] * 1.08, 0.22, l[1] * 1.08], [sx * 0.19, 0.0, sz * 0.19]], 0.014, 6, sg(6, 4)), fr);
      });
      P.add(torus(0.165, 0.009, 4, sg(18, 10)), fr, mtx(0, 0.17, 0, Math.PI / 2, 0, 0));
      // rygg: to stolper og en buet bøyle
      [-1, 1].forEach(function (s) { P.add(tube([[s * 0.15, 0.43, -0.15], [s * 0.155, 0.62, -0.19], [s * 0.15, 0.8, -0.215]], 0.014, 6, sg(6, 4)), fr); });
      P.add(torus(0.15, 0.015, 6, sg(18, 10), Math.PI), fr, mtx(0, 0.8, -0.215, -0.12, 0, 0));
      var back = new T.CylinderGeometry(0.21, 0.21, 0.1, sg(16, 8), 1, true, Math.PI - 0.75, 1.5);
      P.add(back, fr, mtx(0, 0.72, 0.0, -0.1, 0, 0, 1, 1, 1));
      var me = pm(P.build(), mat('clay', '#ffffff', { vertexColors: true, side: 'double' }));
      outline(me); blob(0.3);
    }
    Prop('stolV', chair); Prop('stolO', chair);

    // --- kopp K: keramikk med skål og kaffe (origo = bordflaten) ---
    Prop('kopp', function (g, mat, pm, outline) {
      var P = new Parts(), w = '#f4f1ea';
      P.add(lathe([[0, 0], [0.058, 0], [0.074, 0.005], [0.079, 0.01], [0.074, 0.012], [0.045, 0.009], [0, 0.009]], sg(24, 12)), w);
      P.add(lathe([[0, 0.009], [0.024, 0.009], [0.029, 0.014], [0.036, 0.035], [0.04, 0.07], [0.041, 0.097], [0.039, 0.103], [0.036, 0.1], [0.035, 0.07], [0.03, 0.04], [0, 0.03]], sg(24, 12)), w);
      var cof = new T.CircleGeometry(0.0352, sg(20, 10)); cof.rotateX(-Math.PI / 2); cof.translate(0, 0.088, 0);
      P.add(cof, '#4a2c18');
      P.add(torus(0.021, 0.0065, 6, 14, Math.PI * 1.25), w, mtx(0.047, 0.057, 0, 0, 0, -Math.PI * 0.62));
      var me = pm(P.build(), mat('glossy', '#ffffff', { vertexColors: true }));
      outline(me);
    });

    // --- krukke K: terrakotta med kant, busk av 6 klumper, totalhøyde 0,9 ---
    Prop('krukke', function (g, mat, pm, outline, blob) {
      var P = new Parts(), tc = '#a46a52';
      P.add(lathe([[0, 0], [0.19, 0], [0.205, 0.012], [0.235, 0.12], [0.262, 0.3], [0.275, 0.375], [0.302, 0.38], [0.318, 0.395], [0.32, 0.435], [0.31, 0.452], [0.272, 0.452], [0.264, 0.43], [0, 0.43]], sg(28, 14)), tc);
      var bush = new Parts();
      var B = [[0, 0.64, 0, 0.24], [0.15, 0.58, 0.07, 0.16], [-0.14, 0.6, -0.06, 0.17], [0.05, 0.57, -0.16, 0.15], [-0.06, 0.58, 0.16, 0.15], [0.03, 0.75, 0.02, 0.15]];
      var GR = ['#4f8a3a', '#5c9641', '#467d34', '#538c3b', '#4a8237', '#5a9a44'];
      for (var i = 0; i < B.length; i++) bush.add(lump(B[i][3], sg(14, 8), sg(10, 6), 0.12, 3.5, 40 + i), GR[i], mtx(B[i][0], B[i][1], B[i][2]));
      var bg = bush.build({ ao: function (x, y) { return 0.72 + 0.28 * smooth(0.45, 0.85, y); } });
      // skaler busken slik at toppen blir nøyaktig 0,9
      bg.computeBoundingBox();
      var top = bg.boundingBox.max.y, bot = 0.43, k = (0.9 - bot) / (top - bot);
      var BP = bg.attributes.position;
      for (var j = 0; j < BP.count; j++) BP.setY(j, bot + (BP.getY(j) - bot) * k);
      bg.computeBoundingSphere();
      P.add(bg, '#ffffff');
      var me = pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }));
      outline(me); blob(0.38);
    });

    // --- benk K: spiler og støpejernsgavler (rygg mot lokal −Z) ---
    Prop('benk', function (g, mat, pm, outline, blob) {
      var P = new Parts(), wood = '#8a6040', iron = '#2b2f35';
      for (var i = 0; i < 4; i++) P.add(rbox(1.7, 0.035, 0.085, 0.012, 1), wood, mtx(0, 0.43, -0.15 + i * 0.1), 0.94 + (i % 2) * 0.06);
      for (var j = 0; j < 3; j++) P.add(rbox(1.7, 0.08, 0.03, 0.012, 1), wood, mtx(0, 0.6 + j * 0.11, -0.24 - j * 0.028, -0.25, 0, 0), 0.96 + (j % 2) * 0.05);
      [-0.72, 0.72].forEach(function (x) {
        P.add(tube([[x, 0.0, 0.17], [x, 0.2, 0.165], [x, 0.41, 0.15]], 0.022, 6, sg(6, 4)), iron);
        P.add(tube([[x, 0.0, -0.21], [x, 0.3, -0.2], [x, 0.55, -0.23], [x, 0.86, -0.32]], 0.022, 10, sg(6, 4)), iron);
        P.add(tube([[x, 0.41, -0.2], [x, 0.405, 0], [x, 0.41, 0.19]], 0.02, 6, sg(6, 4)), iron);
        P.add(tube([[x, 0.6, -0.25], [x, 0.66, -0.05], [x, 0.63, 0.17], [x, 0.5, 0.2], [x, 0.41, 0.16]], 0.019, 12, sg(6, 4)), iron);
        P.add(rbox(0.06, 0.02, 0.07, 0.008, 1), iron, mtx(x, 0.01, 0.17)); P.add(rbox(0.06, 0.02, 0.07, 0.008, 1), iron, mtx(x, 0.01, -0.21));
      });
      var me = pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }));
      outline(me); blob(0.55, 1.6);
    });

    // --- brev K: konvolutt med klaff og frimerke (ligger flatt) ---
    Prop('brev', function (g, mat, pm, outline) {
      var P = new Parts();
      P.add(rbox(0.22, 0.005, 0.16, 0.002, 1), '#f3eee2', mtx(0, 0.0025, 0));
      var fl = new T.Shape(); fl.moveTo(-0.106, -0.077); fl.lineTo(0.106, -0.077); fl.lineTo(0, 0.012); fl.lineTo(-0.106, -0.077);
      var fg = new T.ShapeGeometry(fl); fg.rotateX(-Math.PI / 2); fg.translate(0, 0.0056, 0);
      P.add(fg, '#e4ddcd');
      P.add(rbox(0.032, 0.0016, 0.038, 0.0008, 1), '#f7f2e6', mtx(0.077, 0.0058, 0.05));
      P.add(rbox(0.026, 0.0018, 0.031, 0.0008, 1), '#b8432f', mtx(0.077, 0.0062, 0.05));
      P.add(rbox(0.09, 0.0012, 0.005, 0.0005, 1), '#9a958b', mtx(-0.02, 0.0058, 0.03));
      P.add(rbox(0.07, 0.0012, 0.005, 0.0005, 1), '#9a958b', mtx(-0.03, 0.0058, 0.046));
      var me = pm(P.build(), mat('clay', '#ffffff', { vertexColors: true, side: 'double' }));
      outline(me);
    });

    // --- sokkel: enkel matt søyle, topp 0,82 ---
    Prop('sokkel', function (g, mat, pm, outline, blob) {
      var P = new Parts();
      P.add(rbox(0.58, 0.08, 0.58, 0.015, 1), '#8a867f', mtx(0, 0.04, 0));
      P.add(rbox(0.46, 0.7, 0.46, 0.012, 1), '#8f8b84', mtx(0, 0.43, 0));
      P.add(rbox(0.58, 0.06, 0.58, 0.015, 1), '#a29e96', mtx(0, 0.79, 0));
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }));
      blob(0.4);
    });

    // --- suppe K: dyp tallerken, suppe, skje ved siden av (origo i 0,8; flaten i 0,82) ---
    Prop('suppe', function (g, mat, pm, outline) {
      var P = new Parts(), w = '#f2eee6';
      P.add(lathe([[0, 0.022], [0.066, 0.022], [0.072, 0.02], [0.08, 0.03], [0.12, 0.052], [0.16, 0.075], [0.2, 0.084], [0.206, 0.091], [0.199, 0.096], [0.16, 0.089], [0.12, 0.072], [0.075, 0.052], [0, 0.048]], sg(36, 16)), w);
      var s = new T.CircleGeometry(0.124, sg(28, 14)); s.rotateX(-Math.PI / 2); s.translate(0, 0.07, 0);
      P.add(s, '#c46a2c');
      var bowl = sph(1, 10, 6); bowl.scale(0.022, 0.006, 0.03);
      P.add(bowl, '#b9bcc0', mtx(0.235, 0.028, 0.07));
      P.add(rbox(0.012, 0.005, 0.15, 0.002, 1), '#b9bcc0', mtx(0.235, 0.025, -0.03));
      var me = pm(P.build(), mat('glossy', '#ffffff', { vertexColors: true }));
      outline(me);
    });

    // --- bamse K: sittende, lys snute, knappeøyne (origo i 0,8; sitter på 0,82) ---
    Prop('bamse', function (g, mat, pm, outline) {
      var P = new Parts(), br = '#9a7048', li = '#d2b088', dk = '#1a1512', y0 = 0.02;
      function el(sx, sy, sz, col, x, y, z, rx, rz, seg) { seg = sg(seg || 14, 6); var s = sph(1, seg, Math.max(4, Math.round(seg * 0.7))); s.scale(sx, sy, sz); P.add(s, col, mtx(x, y + y0, z, rx || 0, 0, rz || 0)); }
      el(0.12, 0.14, 0.11, br, 0, 0.15, 0);
      el(0.075, 0.085, 0.03, li, 0, 0.14, 0.088);
      el(0.095, 0.09, 0.09, br, 0, 0.33, 0.005);
      el(0.046, 0.034, 0.036, li, 0, 0.31, 0.083);
      el(0.016, 0.011, 0.01, dk, 0, 0.325, 0.118, 0, 0, 10);
      el(0.012, 0.012, 0.008, dk, 0.035, 0.356, 0.083, 0, 0, 10); el(0.012, 0.012, 0.008, dk, -0.035, 0.356, 0.083, 0, 0, 10);
      el(0.036, 0.036, 0.022, br, 0.074, 0.41, 0); el(0.036, 0.036, 0.022, br, -0.074, 0.41, 0);
      el(0.022, 0.022, 0.01, li, 0.074, 0.41, 0.014, 0, 0, 10); el(0.022, 0.022, 0.01, li, -0.074, 0.41, 0.014, 0, 0, 10);
      el(0.04, 0.075, 0.04, br, 0.125, 0.17, 0.03, 0.3, 0.45); el(0.04, 0.075, 0.04, br, -0.125, 0.17, 0.03, 0.3, -0.45);
      el(0.05, 0.045, 0.078, br, 0.07, 0.048, 0.07); el(0.05, 0.045, 0.078, br, -0.07, 0.048, 0.07);
      el(0.034, 0.032, 0.01, li, 0.07, 0.05, 0.145, 0, 0, 10); el(0.034, 0.032, 0.01, li, -0.07, 0.05, 0.145, 0, 0, 10);
      var me = pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }));
      outline(me);
    });

    // --- gravlys K: rød glasslykt med lokk, flamme (userData.flame) og glød ---
    Prop('gravlys', function (g, mat, pm, outline) {
      var y0 = 0.02;
      var inner = new Parts();
      inner.add(cyl(0.042, 0.042, 0.07, sg(14, 8)), '#efe8d8', mtx(0, y0 + 0.042, 0));
      inner.add(cyl(0.002, 0.002, 0.012, 4), '#222222', mtx(0, y0 + 0.083, 0));
      inner.add(lathe([[0, 0.168], [0.07, 0.168], [0.073, 0.178], [0.062, 0.19], [0.032, 0.2], [0.012, 0.208], [0, 0.21]], sg(16, 8)), '#c9a227', mtx(0, y0, 0));
      var im = pm(inner.build(), mat('clay', '#ffffff', { vertexColors: true }));
      var glass = lathe([[0, 0.0], [0.055, 0.0], [0.064, 0.006], [0.068, 0.02], [0.068, 0.15], [0.064, 0.165], [0, 0.168]], sg(18, 10));
      var gm = pm(look.geo(glass), mat('glossy', '#b3261e', { transparent: true, opacity: 0.62 }), { y: y0 });
      gm.renderOrder = 1;
      outline(gm); void im;
      var fl = lathe([[0, 0], [0.006, 0.006], [0.0095, 0.016], [0.008, 0.028], [0.0035, 0.04], [0, 0.047]], 10);
      var flame = pm(look.geo(fl), mat('unlit', '#ffd56b'), { y: y0 + 0.089, cast: false, receive: false });
      flame.userData.flame = true;
      var glow = faceCam(pm(look.geo(plane(0.24, 0.24)), mat('unlit', '#ffb84d', { map: tex.glow, transparent: true, opacity: 0.8, depthWrite: false, blending: 'additive' }), { y: y0 + 0.12, cast: false, receive: false }));
      glow.renderOrder = 3;
      W.gravGlow = glow;
    });

    // --- ball K: r 0,11, kremhvit med buede sømmer (origo i sentrum) ---
    Prop('ball', function (g, mat, pm, outline) {
      var P = new Parts();
      P.add(sph(0.11, sg(32, 16), sg(24, 12)), '#ece7da');
      var pts = [], n = 64;
      for (var i = 0; i <= n; i++) {
        var t = i / n * TAU, x = Math.cos(t) + 0.45 * Math.cos(3 * t), y = Math.sin(t) - 0.45 * Math.sin(3 * t), z = 0.9 * Math.sin(2 * t);
        var l = Math.sqrt(x * x + y * y + z * z); pts.push([x / l * 0.1103, y / l * 0.1103, z / l * 0.1103]);
      }
      var bm = mat('clay', '#ffffff', { vertexColors: true });
      var me = pm(P.build(), bm);
      outline(me);
      var S = new Parts(); S.add(tube(pts, 0.0028, sg(128, 64), 4), '#a89e88');
      pm(S.build(), bm, { cast: false });   // sømmen uten eget konturskall
    });

    // --- måne: flat skive r 2,5 vendt +Z, fog: false, svak glorie ---
    Prop('maane', function (g, mat, pm) {
      var d = new T.CircleGeometry(2.5, sg(64, 32));
      pm(look.geo(d), mat('unlit', '#ffffff', { map: tex.moon, fog: false }), { cast: false, receive: false });
      var halo = pm(look.geo(plane(9, 9)), mat('unlit', '#b9c6ea', { map: tex.glow, transparent: true, opacity: 0.32, depthWrite: false, blending: 'additive', fog: false }), { z: -0.05, cast: false, receive: false });
      halo.renderOrder = -10;
    });

    // --- skinner og kran (enkle; ingen shot bruker dem) ---
    Prop('skinner', function (g, mat, pm) {
      var P = new Parts();
      P.add(rbox(0.04, 0.045, 6, 0.008, 1), '#9aa3ad', mtx(-0.3, 0.05, 0)); P.add(rbox(0.04, 0.045, 6, 0.008, 1), '#9aa3ad', mtx(0.3, 0.05, 0));
      for (var i = 0; i < 12; i++) P.add(rbox(0.8, 0.03, 0.1, 0.008, 1), '#5b4632', mtx(0, 0.015, -2.75 + i * 0.5));
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }));
    });
    Prop('kran', function (g, mat, pm, outline, blob) {
      var P = new Parts(), mm = '#3a3f46';
      P.add(rbox(0.9, 0.2, 0.9, 0.04, 1), mm, mtx(0, 0.1, 0));
      P.add(cyl(0.08, 0.08, 1.5, sg(10)), mm, mtx(0, 0.95, 0));
      P.add(rbox(0.1, 0.1, 4, 0.02, 1), '#d9a23a', mtx(0, 1.75, 1.0, -0.25, 0, 0));
      P.add(rbox(0.4, 0.4, 0.4, 0.04, 1), mm, mtx(0, 1.4, -1.0));
      pm(P.build(), mat('clay', '#ffffff', { vertexColors: true }));
      blob(0.6);
    });

    /* =================================================================
     * 9. Miljøstyring og animasjon
     * ================================================================= */
    var env = { night: 0, lamps: 0, windows: 0, studio: 0 };
    var _hz = new T.Color(), _mid = new T.Color(), _zen = new T.Color(), _tmp = new T.Color(), _bg = new T.Color('#9cc3ea'), _fog = new T.Color();
    var DUSK = new T.Color('#454a80'), WARM = new T.Color('#ffc879'), WHITE = new T.Color(1, 1, 1);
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
      env.night = night; env.lamps = lamps; env.windows = windows; env.studio = studio;
      if (scene.fog && scene.fog.color) _fog.copy(scene.fog.color); else _fog.copy(bg);
      // himmelgradient (oppdateres bare når fargene endres)
      var key = bg.r.toFixed(3) + bg.g.toFixed(3) + bg.b.toFixed(3) + _fog.r.toFixed(3) + _fog.g.toFixed(3) + _fog.b.toFixed(3) + studio.toFixed(3);
      if (key !== lastSkyKey) {
        lastSkyKey = key;
        skyColors(bg, _fog, night, studio);
        var col = dome.geometry.attributes.color, a = col.array;
        for (var i = 0; i < domeEl.length; i++) {
          var t = domeEl[i];
          if (t <= 0) _tmp.copy(_hz);
          else if (t < 0.12) _tmp.copy(_hz).lerp(_mid, smooth(0, 0.12, t));
          else _tmp.copy(_mid).lerp(_zen, Math.pow((t - 0.12) / 0.88, 0.8));
          a[i * 3] = _tmp.r; a[i * 3 + 1] = _tmp.g; a[i * 3 + 2] = _tmp.b;
        }
        col.needsUpdate = true;
      }
      // skyer (dag/skumring) – tones mot himmelfargen
      var cl = (1 - night) * (1 - studio);
      clouds.visible = cl > 0.01;
      var cm = clouds.material;
      cm.opacity = 0.9 * cl;
      var mx = Math.max(bg.r, bg.g, bg.b, 0.001);
      cm.color.setRGB(bg.r / mx, bg.g / mx, bg.b / mx).lerp(WHITE, 0.6);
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
      kulNightMesh.visible = wk > 0.01; kulNightMesh.material.color.copy(WARM).multiplyScalar(0.55 * wk);
      // kulissene: luftperspektiv mot horisontfargen, mørke i studio
      for (var k = 0; k < kulMeshes.length; k++) {
        var m = kulMeshes[k].material, f = KUL_F[k];
        m.color.setScalar((1 - f) * (1 - studio));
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
      void ctx;
    };

    W.dispose = function () {
      root.traverse(function (o) { o.onBeforeRender = function () {}; });
      bbSets = [];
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
