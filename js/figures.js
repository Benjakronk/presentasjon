/* Filmens virkemidler – figures.js (eier: figurer)
 * Prosedyriske figurer (Ada og Bo) i animasjonsfilm-stil. Se ART.md §3, §6.3 og §8.
 *
 *   window.FilmFigures = Film.figures = {
 *     VERSION, KINDS, POSES, POSE_KEYS, MOODS, MOOD_KEYS, eyeHeight(kind, P), METRICS, STRIDE,
 *     create(T, look, kind, opts) → fig
 *   }
 *
 * Bygging: hodet er en skulpturert flate (SDF), klærne er sammenhengende former som blandes mykt over
 * leddene, og håret er lokker. For å holde tegnekallene nede (≤ 22) samles leddene deretter i
 * fire dynamiske mesh per figur (tøy, hud, hår, øyne). Hvert hjørne tilhører nøyaktig ett
 * ledd og flyttes stivt med leddets matrise hvert bilde (CPU, ingen vekting, ingen
 * SkinnedMesh) – visuelt identisk med egne mesh per ledd, men konturskall og skyggekart
 * virker uten spesialshadere.
 *
 * Alt figuren viser er en ren funksjon av (a, ctx.time). Eneste unntak er det dempede
 * etterslepslaget (§3.7), som bare kjører når ctx.snap er usann og 0 < dt ≤ 0,2.
 * Three.js kommer inn som parameter T – fila leser aldri window.THREE.
 */
window.Film = window.Film || {};
(function () {
  'use strict';

  var VERSION = 1;
  var DEG = Math.PI / 180;
  var TAU = Math.PI * 2;
  var STRIDE = { walk: 1.35, run: 2.3 };
  /* Koppgrepet og de andre grepene er beskrevet i «hender» (H_ITEMS) nedenfor. */

  /* =====================================================================
   * 0. Små hjelpere (rene funksjoner)
   * ===================================================================== */
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sm(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function num(v, d) { return (typeof v === 'number' && v === v) ? v : d; }
  function frac(x) { return x - Math.floor(x); }
  /* Deterministisk hash → [0, 1) */
  function hash1(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); }
  function hash2(n, k) { return hash1(n * 17.31 + k * 101.7 + 0.5); }
  function wrapPi(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  function gauss(d2, s) { return Math.exp(-d2 / (2 * s * s)); }

  /* =====================================================================
   * 1. Tabeller
   * ===================================================================== */
  var KINDS = {
    A: {
      S: 1, name: 'Ada', hair: 'hestehale', extras: [],
      breath: 3.6, sway: [9.7, 13.3, 0.0, 1.3], chestW: 1,
      colors: {
        top: '#cf5430', topDark: '#ac4122', pants: '#34507c', pantsLight: '#6f93c0', skin: '#f0b48c', hair: '#4a2412', hairLight: '#8a4a22',
        brow: '#4a2614', shoe: '#e9b43c', sole: '#f6f0e2', toe: '#f6f0e2', lace: '#fffaf0', sock: '#f6f0e2', iris: '#5a7f2e', irisIn: '#b98a35',
        tie: '#2fb5a8', lip: '#c9665a', blush: '#ee7f68', lash: '#2b150c', freckles: 1
      }
    },
    B: {
      S: 1.088, name: 'Bo', hair: 'lue', extras: ['sekk'],
      breath: 4.3, sway: [11.1, 8.9, 2.1, 0.4], chestW: 1.05,
      colors: {
        top: '#1f78c8', topDark: '#14507f', pants: '#8a6a45', pantsLight: '#a98a60', skin: '#a8683f', hair: '#1c110c', hairLight: '#4a2f1f',
        brow: '#1a0f0a', shoe: '#6b3d22', sole: '#e6d6b8', toe: '#7d4a2a', lace: '#f0c04a', iris: '#5b3216', irisIn: '#a8662c',
        hat: '#d9a02c', hatFold: '#c28a1e', pom: '#f3ead6', pack: '#4c7a4a', packDark: '#33563a', lip: '#9a4c3c',
        blush: '#c4583e', lash: '#140b07', freckles: 0
      }
    }
  };

  /* Pose: de 13 gamle nøklene beholder betydning og verdier for hip/hipZ/lean (stage3d.js 79–86).
   * Nye nøkler (alle tall, tåler lineær blanding):
   *   spine    ekstra krumning i ryggen (rad, + = fram; hodet står likevel låst)
   *   footX    ekstra sideavstand for foten (m, + = utover)
   *   toeOut   tær utover (rad)
   *   footPitch hæl opp (rad, + = hælen løftet)
   *   kneeOut  knærne peker utover (rad)
   *   handL/handR  håndform 0 = åpen … 1 = grep
   *   pointR   høyre pekefinger 0 … 1
   *   wristL/wristR  håndledd (rad, + = håndflaten fram/opp)
   *   headTilt hodet ned (rad)
   *   sit      0 = stående, 1 = sittende/hukende (slår av vektforskyvning og brystdreiing)
   *   chestYaw bryst dreid (rad, + = mot høyre hånd)
   *   twistL/twistR overarmen rotert innover om sin egen akse (rad) – albuen peker da utover                                       */
  var POSE_KEYS = ['hip', 'hipZ', 'lean', 'thighL', 'thighR', 'kneeL', 'kneeR', 'armL', 'armR', 'outL', 'outR', 'elbowL', 'elbowR',
    'spine', 'footX', 'toeOut', 'footPitch', 'kneeOut', 'handL', 'handR', 'pointR', 'wristL', 'wristR', 'headTilt', 'sit', 'chestYaw', 'twistL', 'twistR'];
  var POSES = {
    staa:  { hip: 0.92, hipZ: 0, lean: 0, thighL: 0, thighR: 0, kneeL: 0.02, kneeR: 0.02, armL: 0.04, armR: 0.04, outL: 0.11, outR: 0.11, elbowL: -0.15, elbowR: -0.15,
             spine: 0, footX: 0.014, toeOut: 0.105, footPitch: 0, kneeOut: 0, handL: 0.18, handR: 0.18, pointR: 0, wristL: 0, wristR: 0, headTilt: 0, sit: 0, chestYaw: 0, twistL: 0, twistR: 0 },
    gaa:   { hip: 0.92, hipZ: 0, lean: 0.02, thighL: 0, thighR: 0, kneeL: 0.05, kneeR: 0.05, armL: 0.02, armR: 0.02, outL: 0.10, outR: 0.10, elbowL: -0.22, elbowR: -0.22,
             spine: 0, footX: 0.004, toeOut: 0.07, footPitch: 0, kneeOut: 0, handL: 0.12, handR: 0.12, pointR: 0, wristL: 0, wristR: 0, headTilt: 0, sit: 0, chestYaw: 0, twistL: 0, twistR: 0 },
    lope:  { hip: 0.90, hipZ: 0, lean: 0.16, thighL: 0, thighR: 0, kneeL: 0.25, kneeR: 0.25, armL: -0.1, armR: -0.1, outL: 0.13, outR: 0.13, elbowL: -1.35, elbowR: -1.35,
             spine: 0, footX: 0, toeOut: 0.05, footPitch: 0, kneeOut: 0, handL: 0.5, handR: 0.5, pointR: 0, wristL: 0, wristR: 0, headTilt: 0, sit: 0, chestYaw: 0, twistL: 0, twistR: 0 },
    sitte: { hip: 0.56, hipZ: -0.06, lean: -0.04, thighL: -1.52, thighR: -1.52, kneeL: 1.5, kneeR: 1.5, armL: -0.42, armR: -0.42, outL: 0.12, outR: 0.12, elbowL: -0.75, elbowR: -0.75,
             spine: 0.1, footX: 0.02, toeOut: 0.12, footPitch: 0, kneeOut: 0.06, handL: 0.3, handR: 0.3, pointR: 0, wristL: 0.15, wristR: 0.15, headTilt: 0, sit: 1, chestYaw: 0, twistL: 0, twistR: 0 },
    peke:  { hip: 0.92, hipZ: 0, lean: 0, thighL: 0, thighR: 0, kneeL: 0.02, kneeR: 0.02, armL: 0.04, armR: -1.45, outL: 0.11, outR: 0.05, elbowL: -0.15, elbowR: -0.02,
             spine: 0, footX: 0.014, toeOut: 0.105, footPitch: 0, kneeOut: 0, handL: 0.18, handR: 0, pointR: 1, wristL: 0, wristR: 0, headTilt: 0, sit: 0, chestYaw: 0.14, twistL: 0, twistR: 0 },
    huke:  { hip: 0.47, hipZ: -0.08, lean: 0.45, thighL: -1.85, thighR: -1.85, kneeL: 2.3, kneeR: 2.3, armL: -0.7, armR: -0.7, outL: 0.15, outR: 0.15, elbowL: -0.5, elbowR: -0.5,
             spine: 0.12, footX: 0.07, toeOut: 0.3, footPitch: 0.75, kneeOut: 0.35, handL: 0.35, handR: 0.35, pointR: 0, wristL: 0.2, wristR: 0.2, headTilt: -0.1, sit: 1, chestYaw: 0, twistL: 0, twistR: 0 },
    /* Holde en ting med begge hender foran brystet (ballen i matchklippet: hendene ved [±0,12; 1,30; 0,30]). */
    holde: { hip: 0.92, hipZ: 0, lean: 0, thighL: 0, thighR: 0, kneeL: 0.02, kneeR: 0.02, armL: -0.54, armR: -0.54, outL: 0.111, outR: 0.111, elbowL: -1.92, elbowR: -1.92,
             spine: 0, footX: 0.014, toeOut: 0.105, footPitch: 0, kneeOut: 0, handL: 0.3, handR: 0.3, pointR: 0, wristL: 0, wristR: 0, headTilt: 0.05, sit: 0, chestYaw: 0, twistL: 0.377, twistR: 0.377 },
    /* Overgangspose sitte ↔ stå: hofte fram og 0,25 opp fra sittehøyde, lean 0,45, hender mot lår. */
    reise: { hip: 0.81, hipZ: 0.14, lean: 0.45, thighL: -0.72, thighR: -0.72, kneeL: 0.87, kneeR: 0.87, armL: -0.62, armR: -0.62, outL: 0.16, outR: 0.16, elbowL: -0.35, elbowR: -0.35,
             spine: 0.06, footX: 0.02, toeOut: 0.12, footPitch: 0, kneeOut: 0.06, handL: 0.35, handR: 0.35, pointR: 0, wristL: 0.25, wristR: 0.25, headTilt: -0.12, sit: 1, chestYaw: 0, twistL: 0, twistR: 0 }
  };

  /* Uttrykk: de seks gamle nøklene beholdes (brow = bryntilt i rad, + = indre ende ned; browY = løft i m;
   * curve = munnviker; open = munnåpning; width = munnbredde; eye = øyeåpning som faktor).
   * Nye: browX (trekkes sammen, m), lidU/lidL (øvre/nedre lokk 0–1), pupil (faktor),
   * headDown (hode ned, rad), cheek (kinn løftes 0–1).                                       */
  var MOOD_KEYS = ['brow', 'browY', 'curve', 'open', 'width', 'eye', 'browX', 'lidU', 'lidL', 'pupil', 'headDown', 'cheek', 'iris'];
  var MOODS = {
    noytral: { brow: -0.04, browY: 0, curve: 0.10, open: 0, width: 1, eye: 1, browX: 0, lidU: 0.06, lidL: 0, pupil: 1, headDown: 0, cheek: 0, iris: 1 },
    glad:    { brow: -0.12, browY: 0.004, curve: 1, open: 0.34, width: 1.18, eye: 1, browX: 0, lidU: 0.10, lidL: 0.35, pupil: 1, headDown: 0, cheek: 1, iris: 1 },
    trist:   { brow: -0.46, browY: 0.003, curve: -0.80, open: 0, width: 0.84, eye: 1, browX: 0.004, lidU: 0.17, lidL: 0.06, pupil: 1, headDown: 0.07, cheek: 0, iris: 1 },
    redd:    { brow: -0.3, browY: 0.012, curve: -0.25, open: 0.78, width: 0.72, eye: 1, browX: 0.003, lidU: -0.05, lidL: 0, pupil: 0.8, headDown: 0, cheek: 0, iris: 0.76 },
    sint:    { brow: 0.5, browY: -0.006, curve: -0.60, open: 0, width: 0.94, eye: 1, browX: 0.0055, lidU: 0.2, lidL: 0.25, pupil: 1, headDown: 0.052, cheek: 0, iris: 1 }
  };

  function eyeHeight(kind, P) {
    var S = (KINDS[kind] && KINDS[kind].S) || 1;
    return (P.hip + 0.66 * Math.cos(P.lean)) * S;
  }

  var METRICS = {
    A: { headTop: 0.180, chin: 0.134, headHalfWidth: 0.128, faceFront: 0.108, shoulderY: 0.43, shoulderX: 0.19 },
    B: { headTop: 0.212, chin: 0.139, headHalfWidth: 0.130, faceFront: 0.108, shoulderY: 0.43, shoulderX: 0.19 }
  };

  /* =====================================================================
   * 2. Hodeformen: en myk, skulpturert flate (SDF med glidende sammenføyninger)
   * Hodeskalle, ansikt, kinn, kjeve, hake, brynbue og nese smelter sammen uten sømmer. Flaten finnes med
   * strålemarsj fra HC, og normalene er gradienten av formen – derfor helt glatt lys i ultranært.
   * smile/jaw (0–1) er ansiktsmorfer: kinnene løftes, kjeven åpnes.
   * ===================================================================== */
  var HC = { x: 0, y: -0.012, z: -0.004 };
  var EYE = { x: 0.0505, y: 0.0, z: 0.07, r: 0.0375, yaw: 0.10 };
  var HEAD = {
    A: { cr: [0.126, 0.128, 0.131], cy: 0.040, cz: -0.034, fw: 0.100, fh: 0.086, chin: [0.101, 0.062, 0.034], jaw: [0.066, -0.074, 0.002, 0.028], cheek: [0.057, -0.054, 0.062, 0.040], nose: [0.0150, 0.119, -0.036], wing: 0.0085, bridge: 0.0075, eyeZ: 0 },
    B: { cr: [0.128, 0.126, 0.131], cy: 0.040, cz: -0.034, fw: 0.107, fh: 0.088, chin: [0.101, 0.060, 0.041], jaw: [0.076, -0.076, 0.004, 0.034], cheek: [0.061, -0.058, 0.058, 0.041], nose: [0.0195, 0.120, -0.038], wing: 0.0115, bridge: 0.0100, eyeZ: 0 }
  };
  var _HK = HEAD.A;
  function smin(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * h * k / 6; }
  function eD(x, y, z, a, b, c) { var X = x / a, Y = y / b, Z = z / c, k0 = Math.sqrt(X * X + Y * Y + Z * Z), xx = X / a, yy = Y / b, zz = Z / c, k1 = Math.sqrt(xx * xx + yy * yy + zz * zz) || 1; return k0 * (k0 - 1) / k1; }
  function sD(x, y, z, r) { return Math.sqrt(x * x + y * y + z * z) - r; }
  function cD(x, y, z, ax, ay, az, bx, by, bz, r) {
    var ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az;
    var h = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz), 0, 1);
    return sD(px - ux * h, py - uy * h, pz - uz * h, r);
  }
  function headSDF(x, y, z, sml, jaw) {
    var K = _HK, ax = Math.sqrt(x * x + 1e-7);
    var d = eD(ax, y - K.cy, z - K.cz, K.cr[0], K.cr[1], K.cr[2]);
    d = smin(d, eD(ax, y + 0.036 + 0.004 * jaw, z - 0.026, K.fw, K.fh + 0.005 * jaw, 0.084), 0.075);
    var cy = -K.chin[0] - 0.015 * jaw, cz = K.chin[1] - 0.005 * jaw;
    d = smin(d, cD(ax, y, z, K.jaw[0], K.jaw[1] - 0.004 * jaw, K.jaw[2], 0, cy + 0.004, cz - 0.010, K.jaw[3]), 0.06);
    d = smin(d, sD(ax, y - cy, z - cz, K.chin[2]), 0.05);
    d = smin(d, sD(ax - K.cheek[0] - 0.003 * sml, y - K.cheek[1] - 0.011 * sml, z - K.cheek[2] - 0.003 * sml, K.cheek[3] + 0.0045 * sml), 0.045);
    d = smin(d, eD(ax - 0.044, y - 0.050, z - 0.080, 0.040, 0.013, 0.016), 0.045);
    // øyehule: en myk forsenkning som lokkene ligger i
    var ex = (ax - EYE.x) / 0.040, ey = (y - EYE.y) / 0.034, e2 = ex * ex + ey * ey;
    if (z > 0 && e2 < 6) d += 0.0075 * Math.exp(-e2 * 1.1) * sm(z / 0.05);
    // nese
    var N = K.nose, nz = cD(ax, y, z, 0, 0.012, 0.094, 0, N[2] + 0.004, N[1] - 0.004, K.bridge);
    nz = smin(nz, sD(ax, y - N[2], z - N[1], N[0]), 0.016);
    nz = smin(nz, sD(ax - N[0] * 0.80, y - N[2] + 0.0035, z - N[1] + 0.009, K.wing), 0.010);
    d = smin(d, nz, 0.022);
    // leppeparti: svak pute så munnen får form
    d = smin(d, eD(ax, y + 0.083 + 0.006 * jaw, z - 0.084, 0.034, 0.020, 0.020), 0.030);
    return d;
  }
  function headGrad(x, y, z, sml, jaw, o) {
    var h = 0.0009;
    var gx = headSDF(x + h, y, z, sml, jaw) - headSDF(x - h, y, z, sml, jaw), gy = headSDF(x, y + h, z, sml, jaw) - headSDF(x, y - h, z, sml, jaw), gz = headSDF(x, y, z + h, sml, jaw) - headSDF(x, y, z - h, sml, jaw);
    var l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    o.x = gx / l; o.y = gy / l; o.z = gz / l; return o;
  }
  /* Enhetsretning fra HC → punkt på hudflaten, i hode-rom (pivot = origo). */
  function headPoint(ux, uy, uz, out, sml, jaw) {
    var t = 0.085; sml = sml || 0; jaw = jaw || 0;
    for (var k = 0; k < 40; k++) {
      var d = headSDF(HC.x + ux * t, HC.y + uy * t, HC.z + uz * t, sml, jaw);
      t -= d * 0.9; if (d > -2e-5 && d < 2e-5) break;
    }
    out.x = HC.x + ux * t; out.y = HC.y + uy * t; out.z = HC.z + uz * t;
    return out;
  }
  /* Fronthudens z i (x, y) */
  var _hp = { x: 0, y: 0, z: 0 };
  function surfZ(x, y, sml, jaw) {
    var z = 0.17;
    for (var k = 0; k < 60; k++) { var d = headSDF(x, y, z, sml || 0, jaw || 0); z -= d * 0.8; if (d < 2e-5 && d > -2e-5) break; if (z < -0.1) break; }
    return z;
  }
  function surfX(y, z) {
    var x = 0.18;
    for (var k = 0; k < 60; k++) { var d = headSDF(x, y, z, 0, 0); x -= d * 0.8; if (d < 2e-5) break; }
    return x;
  }

  /* =====================================================================
   * 2b. Hender (ART-hender.md)
   * Ett glatt mesh per hånd: håndflata og hver finger er loft (superellipse-snitt feid langs
   * leddkjeden), regnet ut på nytt hvert bilde i håndens rom. Ringene i et ledd roterer om et
   * hengsel på håndflatesiden med myk vekt (±0,6 × fingerradius): knoken strammes på baksida,
   * folden samles på innsida – ingen «godteripapir»-tynning og ingen fasetter (normaler fra
   * rutenettet, delt over hele lofte). Tre detaljnivåer (LOD) velges etter hvor stor hånda er i bildet.
   *
   * Håndens rom (høyre hånd, venstre speiles i x): +x = håndflata, −y = fingrene, +z = tommelsiden.
   * Origo = håndleddet i riggen (midt i håndflata). L = 0,10: håndleddsfold y = +0,031, langfingertupp y = −0,069.
   * ===================================================================== */
  var HL = 0.1;
  var H_FING = [   // pek, lang, ring, lille: rot (x, y, z), lengde, rotradius (halv bredde), kuppel-rulling og konvergens (grader)
    { x: -0.0016, y: -0.0196, z: 0.0178, len: 0.0436, r: 0.0058, roll: -8, cv: -2 },
    { x: -0.0021, y: -0.0218, z: 0.0061, len: 0.0472, r: 0.0060, roll: 0, cv: 1 },
    { x: -0.0015, y: -0.0205, z: -0.0057, len: 0.0442, r: 0.0055, roll: 6, cv: 4 },
    { x: -0.0004, y: -0.0168, z: -0.0168, len: 0.0345, r: 0.0049, roll: 14, cv: 8 }
  ];
  var H_SEG = [0.45, 0.30, 0.25];
  var H_TH = { x: 0.0040, y: 0.0125, z: 0.0128, seg: [0.026, 0.0205, 0.0175] };
  var H_CMC = 0.024;              // metacarpenes «rot» for kupping av ring/lille
  var H_NP = 22;                  // posevektor: 4 × (mcp, pip, dip, spredning), tommel (abd, fram, rull, mcp, ip), kupp
  /* Håndformer i grader (kupp 0–1). Fingre: [mcp, pip, dip, spredning (+ = mot lillefingersida)] pek → lille. */
  var H_SHAPES = {
    aapen:   [4, 5, 3, -8,   5, 6, 3, 0,   6, 7, 4, 5,   8, 9, 5, 12,   40, 16, 64, 6, 6,  0],
    hvile:   [16, 22, 12, -5,  22, 28, 16, 0,  28, 35, 20, 4,  35, 42, 24, 9,  22, 30, 76, 14, 18,  0.2],
    halv:    [40, 48, 26, -3,  45, 54, 30, 0,  50, 60, 34, 2,  55, 66, 38, 5,  28, 40, 78, 20, 24,  0.5],
    knyttet: [86, 100, 62, 0,  90, 102, 66, 0,  92, 104, 68, 1,  95, 104, 68, 2,  44, -6, 18, 70, 60,  1],
    peke:    [2, 4, 2, -3,  84, 100, 64, 1,  88, 102, 66, 2,  92, 104, 66, 3,  50, 30, 60, 60, 50,  0.6],
    kopp:    [40, 26, 32, -2,  52, 24, 36, 0,  38, 42, 46, -1,  36, 48, 40, -2,  42, 4, 84, 24, 36,  1],
    ball:    [20, 16, 8, -14,  20, 16, 8, -3,  22, 18, 10, 8,  25, 20, 10, 18,  58, 8, 55, 8, 6,  0.2],
    brev:    [38, 46, 24, -4,  52, 66, 40, 0,  62, 76, 46, 3,  72, 86, 50, 6,  22, 42, 85, 14, 10,  0.5],
    telefon: [50, 58, 26, -3,  52, 60, 28, 0,  55, 62, 30, 2,  58, 64, 30, 4,  30, 32, 75, 10, 10,  0.4]
  };
  var H_RAD = {};
  (function () {
    for (var k in H_SHAPES) {
      var s = H_SHAPES[k], o = new Float64Array(H_NP);
      for (var i = 0; i < H_NP; i++) o[i] = i < 21 ? s[i] * DEG : s[i];
      H_RAD[k] = o;
    }
  })();
  /* håndform fra én skalar (0 åpen … 0,18 hvile … 0,5 halv … 1 knyttet) */
  function handScalar(out, h) {
    h = clamp(h, 0, 1);
    var A, B, t;
    if (h < 0.18) { A = H_RAD.aapen; B = H_RAD.hvile; t = h / 0.18; }
    else if (h < 0.5) { A = H_RAD.hvile; B = H_RAD.halv; t = (h - 0.18) / 0.32; }
    else { A = H_RAD.halv; B = H_RAD.knyttet; t = (h - 0.5) / 0.5; }
    for (var i = 0; i < H_NP; i++) out[i] = A[i] + (B[i] - A[i]) * t;
    return out;
  }
  function poseLerp(out, A, B, t) { for (var i = 0; i < H_NP; i++) out[i] = A[i] + (B[i] - A[i]) * t; return out; }

  /* --- 3×3-rotasjoner som kolonner [c0 | c1 | c2] --- */
  function m3set(o, a, b, c, d, e, f, g, h, i) { o[0] = a; o[1] = b; o[2] = c; o[3] = d; o[4] = e; o[5] = f; o[6] = g; o[7] = h; o[8] = i; return o; }
  function m3rx(o, a) { var c = Math.cos(a), s = Math.sin(a); return m3set(o, 1, 0, 0, 0, c, s, 0, -s, c); }
  function m3ry(o, a) { var c = Math.cos(a), s = Math.sin(a); return m3set(o, c, 0, -s, 0, 1, 0, s, 0, c); }
  function m3rz(o, a) { var c = Math.cos(a), s = Math.sin(a); return m3set(o, c, s, 0, -s, c, 0, 0, 0, 1); }
  var _mA = new Float64Array(9), _mB = new Float64Array(9);
  function m3mul(o, A, B) {   // o = A·B (o kan ikke være A eller B)
    for (var k = 0; k < 3; k++) {
      var x = B[k * 3], y = B[k * 3 + 1], z = B[k * 3 + 2];
      o[k * 3] = A[0] * x + A[3] * y + A[6] * z;
      o[k * 3 + 1] = A[1] * x + A[4] * y + A[7] * z;
      o[k * 3 + 2] = A[2] * x + A[5] * y + A[8] * z;
    }
    return o;
  }
  /* o = R·Rz(a) (o kan være R) */
  function m3postZ(o, R, a) {
    var c = Math.cos(a), s = Math.sin(a);
    var x0 = R[0], y0 = R[1], z0 = R[2], x1 = R[3], y1 = R[4], z1 = R[5];
    o[0] = c * x0 + s * x1; o[1] = c * y0 + s * y1; o[2] = c * z0 + s * z1;
    o[3] = -s * x0 + c * x1; o[4] = -s * y0 + c * y1; o[5] = -s * z0 + c * z1;
    if (o !== R) { o[6] = R[6]; o[7] = R[7]; o[8] = R[8]; }
    return o;
  }

  /* --- leddkjede for én finger --- */
  function Chain(nj) {
    this.nj = nj;
    this.s = new Float64Array(nj); this.th = new Float64Array(nj); this.h = new Float64Array(nj); this.kr = new Float64Array(nj);
    this.sig = new Float64Array(nj + 1);
    this.O = new Float64Array((nj + 1) * 3); this.R = new Float64Array((nj + 1) * 9); this.H = new Float64Array(nj * 3);
  }
  /* Etter at s, th, h, kr, O[0..2] og R[0..8] er satt: regn ut hengsler og segmentrammer. */
  Chain.prototype.solve = function () {
    var O = this.O, R = this.R, H = this.H;
    this.sig[0] = 0;
    for (var j = 0; j < this.nj; j++) {
      var r0 = j * 9, o0 = j * 3, d = this.s[j] - this.sig[j], kr = this.kr[j];
      H[j * 3] = O[o0] + R[r0] * kr - R[r0 + 3] * d;
      H[j * 3 + 1] = O[o0 + 1] + R[r0 + 1] * kr - R[r0 + 4] * d;
      H[j * 3 + 2] = O[o0 + 2] + R[r0 + 2] * kr - R[r0 + 5] * d;
      var r1 = r0 + 9;
      for (var k = 0; k < 9; k++) _mA[k] = R[r0 + k];
      m3postZ(_mA, _mA, this.th[j]);
      for (k = 0; k < 9; k++) R[r1 + k] = _mA[k];
      O[o0 + 3] = H[j * 3] - R[r1] * kr; O[o0 + 4] = H[j * 3 + 1] - R[r1 + 1] * kr; O[o0 + 5] = H[j * 3 + 2] - R[r1 + 2] * kr;
      this.sig[j + 1] = this.s[j];
    }
  };
  /* Ringens senter (c) og ramme (Rr, 9) i buelengde s. Returnerer leddvekt (0–1) nær nærmeste ledd. */
  Chain.prototype.at = function (s, c, Rr) {
    var R = this.R, O = this.O, j, k;
    for (j = 0; j < this.nj; j++) {
      var sj = this.s[j], hj = this.h[j];
      if (s < sj - hj) break;
      if (s <= sj + hj) {
        var w = sm((s - sj + hj) / (2 * hj)), r0 = j * 9;
        for (k = 0; k < 9; k++) Rr[k] = R[r0 + k];
        m3postZ(Rr, Rr, w * this.th[j]);
        var kr = this.kr[j], u = s - sj, H = this.H;
        c[0] = H[j * 3] - Rr[0] * kr - Rr[3] * u;
        c[1] = H[j * 3 + 1] - Rr[1] * kr - Rr[4] * u;
        c[2] = H[j * 3 + 2] - Rr[2] * kr - Rr[5] * u;
        return j;
      }
    }
    var rr = j * 9, oo = j * 3, d = s - this.sig[j];
    for (k = 0; k < 9; k++) Rr[k] = R[rr + k];
    c[0] = O[oo] - R[rr + 3] * d; c[1] = O[oo + 1] - R[rr + 4] * d; c[2] = O[oo + 2] - R[rr + 5] * d;
    return -1;
  };

  /* Kupping: ring- og lillefingerens metacarper synker mot håndflata (8° og 15° ved kupp = 1). */
  function cupAngle(z, cup) { return cup * 0.27 * sm((0.004 - z) / 0.023); }

  /* Still kjedene for en hel hånd etter posevektoren q (kanonisk høyre hånd). */
  function HandKin() {
    this.f = [];
    for (var i = 0; i < 4; i++) this.f.push(new Chain(3));
    this.t = new Chain(2);
    this.cup = 0;
  }
  HandKin.prototype.pose = function (q) {
    var cup = q[21];
    this.cup = cup;
    for (var i = 0; i < 4; i++) {
      var F = H_FING[i], ch = this.f[i], l = F.len;
      var phi = cupAngle(F.z, cup), dy = H_CMC - F.y;
      ch.O[0] = F.x + dy * Math.sin(phi); ch.O[1] = H_CMC - dy * Math.cos(phi); ch.O[2] = F.z;
      var mcp = q[i * 4], pip = q[i * 4 + 1], dip = q[i * 4 + 2], spr = q[i * 4 + 3];
      var flexK = clamp((mcp + pip) / 3, 0, 1);
      m3mul(_mB, m3rz(_mA, phi), m3rx(_mB, spr - F.cv * DEG * flexK));
      m3mul(_mA, _mB, m3ry(ch.R, -F.roll * DEG));
      for (var k = 0; k < 9; k++) ch.R[k] = _mA[k];
      var l1 = l * H_SEG[0], l2 = l * H_SEG[1];
      ch.s[0] = 0; ch.s[1] = l1; ch.s[2] = l1 + l2;
      ch.th[0] = mcp; ch.th[1] = pip; ch.th[2] = dip;
      ch.h[0] = 0.8 * F.r; ch.h[1] = 0.58 * F.r; ch.h[2] = 0.52 * F.r;
      ch.kr[0] = 0.5 * F.r; ch.kr[1] = 0.5 * F.r; ch.kr[2] = 0.45 * F.r;
      ch.solve();
    }
    var t = this.t, TS = H_TH.seg;
    t.O[0] = H_TH.x; t.O[1] = H_TH.y; t.O[2] = H_TH.z;
    m3mul(_mB, m3rx(_mA, -q[16]), m3rz(_mB, q[17]));
    m3mul(_mA, _mB, m3ry(t.R, q[18]));
    for (var k2 = 0; k2 < 9; k2++) t.R[k2] = _mA[k2];
    t.s[0] = TS[0]; t.s[1] = TS[0] + TS[1];
    t.th[0] = q[19]; t.th[1] = q[20];
    t.h[0] = 0.0048; t.h[1] = 0.0042; t.kr[0] = 0.0036; t.kr[1] = 0.0034;
    t.solve();
    return this;
  };

  /* --- topologi per detaljnivå (felles for alle hender) --- */
  var H_LOD = [
    { rf: 16, rp: 24, zone: [[-0.8, 0, 0.8], [-0.8, 0, 0.8], [-0.8, 0, 0.8]], mids: [2, 1, 1], pre: 3, cap: 4,
      palm: [0.062, 0.050, 0.040, 0.032, 0.024, 0.016, 0.008, 0.000, -0.007, -0.013, -0.019], pcap: 4 },
    { rf: 8, rp: 12, zone: [[0], [-0.6, 0.6], [0]], mids: [1, 0, 0], pre: 2, cap: 2,
      palm: [0.060, 0.038, 0.026, 0.012, -0.002, -0.012, -0.019], pcap: 2 },
    { rf: 6, rp: 8, zone: [[0], [0], [0]], mids: [0, 0, 0], pre: 1, cap: 1,
      palm: [0.056, 0.030, 0.008, -0.010, -0.019], pcap: 1 }
  ];
  function knotEval(K, s) {   // Catmull–Rom over knuter [[s, v], …]
    var n = K.length;
    if (s <= K[0][0]) return K[0][1];
    if (s >= K[n - 1][0]) return K[n - 1][1];
    for (var i = 0; i < n - 1; i++) if (s <= K[i + 1][0]) break;
    var p0 = K[Math.max(0, i - 1)][1], p1 = K[i][1], p2 = K[i + 1][1], p3 = K[Math.min(n - 1, i + 2)][1];
    var t = (s - K[i][0]) / (K[i + 1][0] - K[i][0]), t2 = t * t, t3 = t2 * t;
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }
  /* superellipse-profil: flat rygg (−x), rund underside (+x). Enhetsprofil per radialindeks. */
  function profile(R, nBack, nFront, phase) {
    var px = new Float64Array(R), pz = new Float64Array(R);
    for (var j = 0; j < R; j++) {
      var a = (j + (phase || 0)) / R * TAU, c = Math.cos(a), s = Math.sin(a);
      var n = c < 0 ? nBack : nFront;
      px[j] = (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 2 / n);
      pz[j] = (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), 2 / n);
    }
    return { px: px, pz: pz };
  }
  function palmSection(y) {
    var K = H_PALM_K, o = _ps;
    o.a = knotEval(K.a, y); o.bd = knotEval(K.bd, y); o.bp = knotEval(K.bp, y); o.n = knotEval(K.n, y); o.cz = knotEval(K.cz, y);
    return o;
  }
  var _ps = { a: 0, bd: 0, bp: 0, n: 2, cz: 0 };
  var H_PALM_K = (function () {
    var rows = [   // y, halv bredde, rygg, flate, eksponent, z-senter
      [0.064, 0.0200, 0.0165, 0.0165, 2.0, 0.0000],
      [0.042, 0.0205, 0.0138, 0.0142, 2.1, 0.0000],
      [0.028, 0.0213, 0.0110, 0.0118, 2.3, 0.0005],
      [0.012, 0.0236, 0.0100, 0.0118, 2.6, 0.0010],
      [-0.006, 0.0256, 0.0090, 0.0106, 2.8, 0.0006],
      [-0.019, 0.0258, 0.0072, 0.0090, 2.6, 0.0003]
    ];
    var o = { a: [], bd: [], bp: [], n: [], cz: [] };
    for (var i = rows.length - 1; i >= 0; i--) {
      var r = rows[i];
      o.a.push([r[0], r[1]]); o.bd.push([r[0], r[2]]); o.bp.push([r[0], r[3]]); o.n.push([r[0], r[4]]); o.cz.push([r[0], r[5]]);
    }
    return o;
  })();
  function g2(u, v) { return Math.exp(-0.5 * (u * u + v * v)); }
  /* håndflatepunkt i hvile (uten kupping) for snitt i høyde y, vinkel a; skala k (lokk) */
  function palmPoint(y, a, k, out) {
    var S = palmSection(y);
    var c = Math.cos(a), s = Math.sin(a), n = S.n;
    var ex = Math.pow(Math.abs(c), 2 / n), ez = Math.pow(Math.abs(s), 2 / n);
    var x = (c < 0 ? -S.bd : S.bp) * ex * k;
    var z = S.cz + (s < 0 ? -1 : 1) * S.a * ez * k;
    var palm = Math.pow(Math.max(0, c), 1.5), back = Math.pow(Math.max(0, -c), 1.5), rad = Math.max(0, s);
    // puter på håndflatesida: tenar, hypotenar, putene under knokene, grunn grop i midten
    x += palm * k * (0.0034 * g2((y - 0.010) / 0.011, (z - 0.012) / 0.009) + 0.0024 * g2((y - 0.006) / 0.012, (z + 0.017) / 0.007) +
      0.0011 * g2((y + 0.015) / 0.0045, z / 0.03) - 0.0016 * g2((y - 0.001) / 0.008, (z + 0.001) / 0.008));
    // knokehumper på ryggen (2–4 % av radien)
    for (var f = 0; f < 4; f++) { var F = H_FING[f]; x -= back * k * 0.0005 * g2((y - F.y) / 0.0042, (z - F.z) / 0.0042); }
    // svømmehud mot tommelen
    z += rad * k * 0.0026 * g2((y + 0.002) / 0.010, (c - 0.2) / 0.6);
    // knokebuen: lillefingersida kortere
    var yy = y + 0.0036 * sm((-z - 0.004) / 0.016) * sm(-y / 0.016);
    out[0] = x; out[1] = yy; out[2] = z;
    return out;
  }

  var H_TOPO = [];
  function handTopo(lod) {
    if (H_TOPO[lod]) return H_TOPO[lod];
    var L = H_LOD[lod], grids = [], nv = 0, i, j, k;
    // --- håndflate ---
    var Rp = L.rp, ys = L.palm.slice(), pc = L.pcap, nrb = ys.length;
    var pg = { kind: 0, R: Rp, nr: nrb + pc, start: 0, ys: ys };
    pg.pole = pg.start + pg.nr * Rp;
    nv = pg.pole + 1;
    // hvileposisjoner (uten kupping) og håndleddsvekter
    var rest = new Float64Array(nv * 3), cen = new Float64Array(pg.nr * 3), tmp = [0, 0, 0];
    var yE = ys[nrb - 1];
    for (i = 0; i < pg.nr; i++) {
      var capPhi = i < nrb ? 0 : (i - nrb + 1) / (pc + 1) * Math.PI / 2;
      for (j = 0; j < Rp; j++) {
        var a = j / Rp * TAU;
        if (i < nrb) palmPoint(ys[i], a, 1, tmp);
        else {
          palmPoint(yE, a, Math.cos(capPhi), tmp);
          var pal = Math.max(0, Math.cos(a));
          tmp[1] -= (0.0052 + 0.0042 * pal) * Math.sin(capPhi);
        }
        var o = (i * Rp + j) * 3;
        rest[o] = tmp[0]; rest[o + 1] = tmp[1]; rest[o + 2] = tmp[2];
        cen[i * 3] += tmp[0] / Rp; cen[i * 3 + 1] += tmp[1] / Rp; cen[i * 3 + 2] += tmp[2] / Rp;
      }
    }
    var S0 = palmSection(yE);
    rest[pg.pole * 3] = 0.0012; rest[pg.pole * 3 + 1] = yE - 0.0068; rest[pg.pole * 3 + 2] = S0.cz;
    pg.rest = rest; pg.cen = cen;
    grids.push(pg);
    // --- fingre (1–4) og tommel (0) ---
    var prf = profile(L.rf, 3.0, 2.3, 0), prt = profile(L.rf, 2.6, 2.2, 0);
    for (var d = 0; d < 5; d++) {
      var ss = [], rw = [], joints, root, sT, rT, K;
      if (d === 0) {
        var TS = H_TH.seg;
        joints = [{ s: TS[0], h: 0.0048 }, { s: TS[0] + TS[1], h: 0.0042 }];
        root = -0.25 * TS[0];
        rT = 0.0060; sT = TS[0] + TS[1] + TS[2] - 0.92 * rT;
        K = [[root, 0.0070], [0.15 * TS[0], 0.0097], [0.45 * TS[0], 0.0103], [0.85 * TS[0], 0.0080], [TS[0], 0.0075], [TS[0] + TS[1], 0.0069], [sT, rT]];
        var pre = L.pre;
        ss.push(root);
        for (k = 1; k <= pre; k++) ss.push(root + (TS[0] - 0.9 * joints[0].h - root) * k / (pre + 1));
      } else {
        var F = H_FING[d - 1], l1 = F.len * H_SEG[0], l2 = F.len * H_SEG[1];
        joints = [{ s: 0, h: 0.8 * F.r }, { s: l1, h: 0.58 * F.r }, { s: l1 + l2, h: 0.52 * F.r }];
        root = -0.35 * l1;
        rT = 0.70 * F.r; sT = F.len - 0.92 * rT;
        K = [[root, 0.96 * F.r], [-0.1 * l1, 1.02 * F.r], [0.15 * l1, F.r], [l1, 0.88 * F.r], [l1 + l2, 0.79 * F.r], [sT, rT]];
        ss.push(root);
      }
      var zi = d === 0 ? 1 : 0;   // tommelen har ikke MCP-sonen som første ledd i tabellen
      for (var jn = 0; jn < joints.length; jn++) {
        var Z = L.zone[jn + zi] || [0], J = joints[jn];
        for (k = 0; k < Z.length; k++) ss.push(J.s + Z[k] * J.h);
        var nxt = jn + 1 < joints.length ? joints[jn + 1].s - 0.9 * joints[jn + 1].h : sT;
        var lastZ = J.s + Z[Z.length - 1] * J.h, nm = L.mids[jn + zi] || 0;
        for (k = 1; k <= nm; k++) ss.push(lastZ + (nxt - lastZ) * k / (nm + 1));
      }
      ss.push(sT);
      // rydd: stigende, minst 0,6 mm mellom ringene
      var cl = [];
      for (k = 0; k < ss.length; k++) if (!cl.length || ss[k] > cl[cl.length - 1] + 0.0006) cl.push(Math.min(ss[k], sT));
      if (cl[cl.length - 1] < sT - 0.0003) cl.push(sT);
      var capS = [], capK = [];
      for (k = 0; k < cl.length; k++) { capS.push(cl[k]); capK.push(1); }
      for (k = 1; k <= L.cap; k++) { var ph = k / (L.cap + 1) * Math.PI / 2; capS.push(sT + rT * 0.92 * Math.sin(ph)); capK.push(Math.cos(ph)); }
      var nr = capS.length;
      var g = { kind: 1, d: d, R: L.rf, nr: nr, start: nv, s: new Float64Array(capS), k: new Float64Array(capK), rw: new Float64Array(nr),
        prof: d === 0 ? prt : prf, depth: d === 0 ? 0.88 : 0.85, poleS: sT + rT * 0.92, nb: cl.length };
      for (k = 0; k < nr; k++) g.rw[k] = knotEval(K, Math.min(capS[k], sT)) * capK[k];
      g.pole = g.start + nr * L.rf;
      nv = g.pole + 1;
      grids.push(g);
    }
    // --- trekanter (vindingen sjekkes mot normalene ved første bruk) ---
    var idx = [];
    for (var gi = 0; gi < grids.length; gi++) {
      var G = grids[gi], R = G.R, st = G.start;
      for (i = 0; i < G.nr - 1; i++) for (j = 0; j < R; j++) {
        var a0 = st + i * R + j, a1 = st + i * R + (j + 1) % R, b0 = a0 + R, b1 = a1 + R;
        idx.push(a0, a1, b0, a1, b1, b0);
      }
      var lr = st + (G.nr - 1) * R;
      for (j = 0; j < R; j++) idx.push(lr + j, lr + (j + 1) % R, G.pole);
    }
    var topo = { lod: lod, grids: grids, nv: nv, idx: idx, tris: idx.length / 3, wB: new Float32Array(nv) };
    for (i = 0; i < pg.nr * Rp; i++) topo.wB[i] = sm((rest[i * 3 + 1] - 0.018) / 0.036);
    H_TOPO[lod] = topo;
    return topo;
  }

  /* Regn ut hele håndas posisjoner (HP) og normaler (HN) i håndens rom (kanonisk høyre hånd). */
  var _c3 = new Float64Array(3), _R9 = new Float64Array(9), _cen = new Float64Array(64 * 3);
  function handEval(kin, topo, HP, HN) {
    var grids = topo.grids, gi, i, j, o;
    var cup = kin.cup;
    // håndflate med kupping
    var pg = grids[0], rest = pg.rest, Rp = pg.R, np = pg.nr * Rp + 1;
    for (i = 0; i < np; i++) {
      o = i * 3;
      var x = rest[o], y = rest[o + 1], z = rest[o + 2];
      if (cup > 0.001 && y < H_CMC) {
        var phi = cupAngle(z, cup), dy = H_CMC - y;
        x += dy * Math.sin(phi); y = H_CMC - dy * Math.cos(phi);
      }
      HP[o] = x; HP[o + 1] = y; HP[o + 2] = z;
    }
    gridNormals(pg, HP, HN, pg.cen);
    // fingre og tommel
    for (gi = 1; gi < grids.length; gi++) {
      var G = grids[gi], ch = G.d === 0 ? kin.t : kin.f[G.d - 1], R = G.R, px = G.prof.px, pz = G.prof.pz, dep = G.depth;
      for (i = 0; i < G.nr; i++) {
        var s = G.s[i];
        ch.at(s, _c3, _R9);
        // knoke-strekk på ryggsida og fold på innsida, etter hvor bøyd leddet er
        var back = 1, front = 1;
        for (var jn = 0; jn < ch.nj; jn++) {
          var u = (s - ch.s[jn]) / (ch.h[jn] * 1.3), wj = Math.exp(-u * u) * Math.min(1, Math.abs(ch.th[jn]) / 1.3);
          var kb2 = jn === 0 && G.d > 0 ? 0.16 : 0.07; back += kb2 * wj; front -= 0.05 * wj;
        }
        var rw = G.rw[i], rd = rw * dep;
        _cen[i * 3] = _c3[0]; _cen[i * 3 + 1] = _c3[1]; _cen[i * 3 + 2] = _c3[2];
        for (j = 0; j < R; j++) {
          var lx = px[j] * rd * (px[j] < 0 ? back : front), lz = pz[j] * rw;
          o = (G.start + i * R + j) * 3;
          HP[o] = _c3[0] + _R9[0] * lx + _R9[6] * lz;
          HP[o + 1] = _c3[1] + _R9[1] * lx + _R9[7] * lz;
          HP[o + 2] = _c3[2] + _R9[2] * lx + _R9[8] * lz;
        }
      }
      ch.at(G.poleS, _c3, _R9);
      o = G.pole * 3;
      HP[o] = _c3[0]; HP[o + 1] = _c3[1]; HP[o + 2] = _c3[2];
      gridNormals(G, HP, HN, _cen);
    }
  }
  /* normaler fra rutenettet (sentrale differanser), orientert utover fra ringsenteret */
  function gridNormals(G, HP, HN, cen) {
    var R = G.R, st = G.start, nr = G.nr, i, j;
    for (i = 0; i < nr; i++) {
      for (j = 0; j < R; j++) {
        var o = (st + i * R + j) * 3;
        var oa = (st + i * R + (j + 1) % R) * 3, ob = (st + i * R + (j + R - 1) % R) * 3;
        var on = i < nr - 1 ? (st + (i + 1) * R + j) * 3 : G.pole * 3;
        var op = i > 0 ? (st + (i - 1) * R + j) * 3 : o;
        var ax = HP[oa] - HP[ob], ay = HP[oa + 1] - HP[ob + 1], az = HP[oa + 2] - HP[ob + 2];
        var bx = HP[on] - HP[op], by = HP[on + 1] - HP[op + 1], bz = HP[on + 2] - HP[op + 2];
        var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        var dx = HP[o] - cen[i * 3], dy = HP[o + 1] - cen[i * 3 + 1], dz = HP[o + 2] - cen[i * 3 + 2];
        if (nx * dx + ny * dy + nz * dz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        HN[o] = nx / l; HN[o + 1] = ny / l; HN[o + 2] = nz / l;
      }
    }
    var lo = (st + (nr - 1) * R) * 3, po = G.pole * 3, cx = 0, cy = 0, cz = 0;
    for (j = 0; j < R; j++) { cx += HN[lo + j * 3]; cy += HN[lo + j * 3 + 1]; cz += HN[lo + j * 3 + 2]; }
    var pl = Math.sqrt(cx * cx + cy * cy + cz * cz) || 1;
    // polen: retningen ut av tuppen (snitt av siste ring er nesten 0 – bruk aksen)
    var ax2 = HP[po] - cen[(nr - 1) * 3], ay2 = HP[po + 1] - cen[(nr - 1) * 3 + 1], az2 = HP[po + 2] - cen[(nr - 1) * 3 + 2];
    var al = Math.sqrt(ax2 * ax2 + ay2 * ay2 + az2 * az2);
    if (al > 1e-6) { HN[po] = ax2 / al; HN[po + 1] = ay2 / al; HN[po + 2] = az2 / al; }
    else { HN[po] = cx / pl; HN[po + 1] = cy / pl; HN[po + 2] = cz / pl; }
  }

  /* Ting i hånda (kanonisk høyre hånd): G = tingens ramme i håndens rom – origo p og aksene x, y, z.
     Tingens geometri har origo i sitt eget sentrum. upright = 1: håndleddet holder tingen loddrett
     (koppen), 0: tingen følger hånda stivt. */
  function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm3(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function itemFrame(pose, p, x, y, upright) {
    x = norm3(x); var z = norm3(cross3(x, y)); y = cross3(z, x);
    return { pose: pose, p: p, x: x, y: y, z: z, upright: upright };
  }
  var H_CUPB = 15 * DEG, H_CUPG = -15 * DEG, H_CUPY = 0.016;
  var H_ITEMS = (function () {
    var kin = new HandKin(), c = new Float64Array(3), R = new Float64Array(9), o = {};
    /* Koppgrepet (ART-hender §3): pekefingeren gjennom hanken til PIP-leddet, langfingeren gjennom den
       nedre halvdelen, ring/lille krøllet under, tommelputen oppå hanken. Koppens hull (x 0,049 fra
       aksen, mellom veggen og hankestangen) ligger rundt pekefingerens grunnledd: koppens +x (mot
       hankestangen) = pekefingerens rygg, koppens opp = tommelsida (knokeraden loddrett). */
    kin.pose(H_RAD.kopp);
    var F = H_FING[0];
    kin.f[0].at(0.65 * F.len * H_SEG[0], c, R);
    // fingeren går skrått gjennom hullet (β): knokene ligger utenfor hankestangen, tuppene krøller mot koppen
    var Dd = [-R[0], -R[1], -R[2]], Aa = [-R[3], -R[4], -R[5]], Y = [R[6], R[7], R[8]], cb = Math.cos(H_CUPB), sb = Math.sin(H_CUPB);
    var X = [cb * Dd[0] - sb * Aa[0], cb * Dd[1] - sb * Aa[1], cb * Dd[2] - sb * Aa[2]];
    var fr0 = itemFrame('kopp', null, X, Y, 1), cg = Math.cos(H_CUPG), sg2 = Math.sin(H_CUPG);
    // knokeraden vippes (γ) så ring/lille kommer fri av koppveggen; pekefingeren ligger H_CUPY over hullets midte
    var X2 = [cg * fr0.x[0] + sg2 * fr0.y[0], cg * fr0.x[1] + sg2 * fr0.y[1], cg * fr0.x[2] + sg2 * fr0.y[2]];
    var Y2 = [-sg2 * fr0.x[0] + cg * fr0.y[0], -sg2 * fr0.x[1] + cg * fr0.y[1], -sg2 * fr0.x[2] + cg * fr0.y[2]];
    var fr = itemFrame('kopp', null, X2, Y2, 1);
    fr.p = [c[0] - 0.0505 * fr.x[0] - H_CUPY * fr.y[0], c[1] - 0.0505 * fr.x[1] - H_CUPY * fr.y[1], c[2] - 0.0505 * fr.x[2] - H_CUPY * fr.y[2]];
    o.kopp = fr;
    // ballen (r 0,11) hviler i håndflata, fingrene krummet opp langs sidene
    o.ball = itemFrame('ball', [0.1245, -0.016, 0.002], [1, 0, 0], [0, 1, 0], 0); o.ball.palmUp = 0.9;
    // telefonen: baksida mot håndflata, skjermen ut, langsida på tvers av fingrene
    o.telefon = itemFrame('telefon', [0.0175, -0.032, 0.036], [0, 1, 0], [0, 0, 1], 0);
    // brevet: klemt mellom tommelputen og pekefingerens side, papiret ut fra hånda
    o.brev = itemFrame('brev', [0.040, -0.095, 0.027], [0, -1, 0], [1, 0, 0], 0);
    return o;
  })();

  /* =====================================================================
   * 3. Figur
   * ===================================================================== */
  function Figure(T, look, kind, opts) {
    opts = opts || {};
    var K = KINDS[kind] || KINDS.A;
    var C = K.colors;
    var self = this;
    this.T = T; this.look = look;
    this.kind = KINDS[kind] ? kind : 'A';
    this.K = K;
    this.S = K.S;
    var detail = (look && typeof look.detail === 'number') ? look.detail : 1;
    var hd = detail >= 1 ? 1 : Math.max(detail, 0.6);   // hodet halveres ikke helt (munnen ligger på flaten)
    function ns(n, min) { return Math.max(min || 3, Math.round(n * detail)); }
    function nh(n, min) { return Math.max(min || 3, Math.round(n * hd)); }
    function G(g) { return look.geo(g); }
    var capS = detail >= 1 ? 2 : 1;            // kulesegmenter i små kapsler
    var V2 = T.Vector2, V3 = T.Vector3;

    /* ---------- materialer (alle egne instanser) ---------- */
    var vc = { own: true, vertexColors: true };
    var det1 = { own: true, vertexColors: true, detail: true };
    _HK = HEAD[this.kind];
    var mCloth = look.mat('cloth', '#ffffff', det1);
    var mSkin = look.mat('skin', '#ffffff', { own: true, vertexColors: true, detail: true, blush: C.blush, freckles: C.freckles });
    var mHair = look.mat('hair', '#ffffff', det1);
    mHair.envMapIntensity *= 0.35;
    var mEye = this.mEye = look.mat('glossy', '#ffffff', { own: true, vertexColors: true, eye: true, rough: 0.07, irisA: C.iris, irisB: C.irisIn });
    if (!mSkin.userData.filmFace) { mSkin.userData.filmFace = new T.Vector4(); mSkin.userData.filmNose = new T.Vector4(); }   // reserve-look
    if (!mEye.userData.filmEye) mEye.userData.filmEye = new T.Vector4(1, 1, 0, 0);
    var mFace = look.mat('skin', '#ffffff', vc);   // lokk og vipper
    var mItemG = look.mat('glossy', '#ffffff', vc);
    var mItemC = look.mat('clay', '#ffffff', vc);
    var mScreen = look.mat('emissive', '#9fd8f2', { own: true, emissive: '#4fc3f7', emissiveIntensity: 0.55 });
    this.mats = [mCloth, mSkin, mHair, mFace, mEye, mItemG, mItemC, mScreen];

    /* ---------- skjelett ---------- */
    var root = this.root = new T.Group();
    root.name = 'figur-' + this.kind;
    var sg = this.sg = new T.Group(); sg.scale.setScalar(this.S); root.add(sg);
    function J(name, parent, x, y, z) { var o = new T.Group(); o.name = name; o.position.set(x || 0, y || 0, z || 0); parent.add(o); return o; }
    var hips = this.hips = J('hofte', sg, 0, 0.92, 0);
    hips.rotation.order = 'YZX';
    var spine = this.spine = J('mage', hips, 0, 0.05, 0);
    var chest = this.torso = this.chest = J('bryst', spine, 0, 0.17, 0);
    var chestShape = J('brystform', chest);
    var neck = this.neck = J('nakke', chest, 0, 0.232, -0.005);
    var head = this.head = J('hode', chest, 0, 0.44, 0.005);
    head.rotation.order = 'YXZ';
    this.headLocal = new V3(0, 0.44, 0.005);
    this.neckBase = new V3(0, 0.232, -0.005);

    var eyes = [], eyeZ = 0;
    for (var ei = 0; ei < 2; ei++) {
      var es = ei === 0 ? 1 : -1;
      if (!ei) eyeZ = surfZ(EYE.x, EYE.y) - 0.0165;
      var eg = J('oye' + ei, head, EYE.x * es, EYE.y, eyeZ);   // øyehula er 2 mm grunnere: eplet ligger 2 mm dypere i hodeformen (AD r2 pkt. 9)
      eg.scale.setScalar(EYE.r);
      eg.rotation.y = EYE.yaw * es;            // følger ansiktets krumning (utover)
      var ball = J('eple' + ei, eg); ball.rotation.order = 'YXZ';
      var irisJ = J('iris' + ei, ball);
      var pup = J('pupill' + ei, irisJ);
      var lu = J('lokkO' + ei, eg), ll = J('lokkN' + ei, eg);
      eyes.push({ g: eg, ball: ball, iris: irisJ, pupil: pup, lidU: lu, lidL: ll, s: es });
    }
    this.eyes = eyes;
    var brows = [];
    for (var bi = 0; bi < 2; bi++) {
      var bs = bi === 0 ? 1 : -1;
      var bx = 0.050 * bs, by = 0.0555;
      var bz = surfZ(bx, by);
      var bj = J('bryn' + bi, head, bx, by, bz);
      brows.push({ j: bj, s: bs, x: bx, y: by, z: bz });
    }
    this.brows = brows;

    var arms = [];
    for (var ai = 0; ai < 2; ai++) {
      var as = ai === 0 ? 1 : -1;
      var sh = J('skulder' + ai, chest, (this.kind === 'A' ? 0.146 : 0.162) * as, 0.172, 0);   // inne i skulderformen (AD r1: 1,5 cm inn, 2 cm ned)
      sh.rotation.order = 'XZY';   // Y (vridning om overarmen) virker først, i overarmens eget rom
      var el = J('albue' + ai, sh, 0, -0.28, 0);
      var hand = J('haand' + ai, el, 0, -0.265, 0);
      var fing = J('fingre' + ai, hand, 0, -0.026, -0.004);
      var idx = J('peke' + ai, hand, 0, -0.026, 0.018);
      var th = J('tommel' + ai, hand, -0.004 * as, 0.012, 0.028);
      arms.push({ sh: sh, el: el, hand: hand, fing: fing, idx: idx, th: th, s: as });
    }
    this.arms = arms;
    var legs = [];
    for (var li = 0; li < 2; li++) {
      var ls = li === 0 ? 1 : -1;
      var hj = J('hofteledd' + li, hips, 0.088 * ls, -0.03, 0);
      var kn = J('kne' + li, hj, 0, -0.42, 0);
      var an = J('ankel' + li, kn, 0, -0.41, 0);
      legs.push({ hj: hj, kn: kn, an: an, s: ls });
    }
    this.legs = legs;
    var pony = null, dusk = null, pack = null;
    if (K.hair === 'hestehale') {
      var p0 = J('hale0', head, 0, 0.098, -0.160);
      var p1 = J('hale1', p0, 0, -0.058, 0);
      var p2 = J('hale2', p1, 0, -0.068, 0);
      pony = [p0, p1, p2];
    } else {
      dusk = J('dusk', head, 0, 0.205, -0.082);
    }
    if (K.extras.indexOf('sekk') >= 0) pack = J('sekk', chest, 0, 0.06, -0.122);
    this.pony = pony; this.dusk = dusk; this.pack = pack;

    /* ---------- geometrihjelpere ---------- */
    function fillFilm(g, k, us, vs) {   // enkel sylinderavbildning for deler uten egen uv
      var p = g.attributes.position, a = new Float32Array(p.count * 4), i;
      for (i = 0; i < p.count; i++) {
        if (k) { a[i * 4] = (us || 0.06) * Math.atan2(p.getX(i), p.getZ(i)); a[i * 4 + 1] = p.getY(i) * (vs || 1); a[i * 4 + 3] = k; }
      }
      g.setAttribute('aFilm', new T.BufferAttribute(a, 4)); return g;
    }
    function prt(geo, color, shade, k, us) { return { geo: geo, color: color, matrix: null, shade: shade || 1, k: k || 0, us: us }; }
    function lathe(prof, seg, zs, phiStart, phiLen) {
      var pts = [];
      for (var i = 0; i < prof.length; i++) pts.push(new V2(Math.max(0, prof[i][0]), prof[i][1]));
      var g = new T.LatheGeometry(pts, seg, phiStart || 0, phiLen === undefined ? TAU : phiLen);
      if (zs && zs !== 1) g.scale(1, 1, zs);
      return g;
    }
    function ell(rx, ry, rz, ws, hs) { var g = new T.SphereGeometry(1, ws, hs); g.scale(rx, ry, rz); return g; }
    function at(g, x, y, z) { g.translate(x, y, z); return g; }
    function fixSeams(g) {
      var p = g.attributes.position, n = g.attributes.normal, map = {}, i, k;
      for (i = 0; i < p.count; i++) {
        k = Math.round(p.getX(i) * 1e5) + '_' + Math.round(p.getY(i) * 1e5) + '_' + Math.round(p.getZ(i) * 1e5);
        (map[k] || (map[k] = [])).push(i);
      }
      for (k in map) {
        var l = map[k]; if (l.length < 2) continue;
        var x = 0, y = 0, z = 0;
        for (i = 0; i < l.length; i++) { x += n.getX(l[i]); y += n.getY(l[i]); z += n.getZ(l[i]); }
        var len = Math.sqrt(x * x + y * y + z * z) || 1;
        for (i = 0; i < l.length; i++) n.setXYZ(l[i], x / len, y / len, z / len);
      }
    }
    var _o = { x: 0, y: 0, z: 0 };
    function deformSphere(ws, hs, fn) {
      var g = new T.SphereGeometry(1, ws, hs), p = g.attributes.position;
      for (var i = 0; i < p.count; i++) { fn(p.getX(i), p.getY(i), p.getZ(i), _o); p.setXYZ(i, _o.x, _o.y, _o.z); }
      g.computeVertexNormals(); fixSeams(g);
      return g;
    }
    function supEll(rx, ry, rz, n, ws, hs) {
      return deformSphere(ws, hs, function (x, y, z, o) {
        var k = Math.pow(Math.pow(Math.abs(x), n) + Math.pow(Math.abs(y), n) + Math.pow(Math.abs(z), n), 1 / n) || 1;
        o.x = x / k * rx; o.y = y / k * ry; o.z = z / k * rz; return o;
      });
    }
    var _c = new T.Color(), _c2 = new T.Color();
    function paint(g, fn) {
      var p = g.attributes.position, n = p.count, arr = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) { fn(p.getX(i), p.getY(i), p.getZ(i), _c, i); arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
      g.setAttribute('color', new T.BufferAttribute(arr, 3));
      return g;
    }
    function mix(out, a, b, t) { _c2.set(b); out.set(a); out.lerp(_c2, clamp(t, 0, 1)); return out; }

    /* ---------- samling: deler per ledd → dynamiske tegnekall ---------- */
    var boneList = [];
    function boneIx(o) { var i = boneList.indexOf(o); if (i < 0) { boneList.push(o); i = boneList.length - 1; } return i; }
    var buckets = { cloth: [], skin: [], hair: [], face: [], eye: [] };
    function rigid(bucket, bone, parts) {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i], g = p.geo, cc = new T.Color(p.color);
        cc.multiplyScalar(p.shade);
        if (!g.attributes.color) paint(g, function (x, y, z, c) { c.copy(cc); });
        if (!g.attributes.aFilm) fillFilm(g, p.k, p.us);
        custom(bucket, g, bone);
      }
    }
    /* vekt: function (x, y, z, i) → null | [ledd, vekt, offx, offy, offz] (hvileposisjon i leddet = p − off) */
    function custom(bucket, geo, bone, vb, bonesForVb, vekt) {
      G(geo);
      if (!geo.attributes.aFilm) fillFilm(geo, 0);
      var e = { geo: geo, bone: boneIx(bone), vb: null, bl: null };
      if (vekt) {
        var p = geo.attributes.position; e.bl = [];
        for (var j = 0; j < p.count; j++) {
          var r = vekt(p.getX(j), p.getY(j), p.getZ(j), j);
          if (r && r[1] > 1e-3) e.bl.push(j, boneIx(r[0]), Math.min(1, r[1]), p.getX(j) - r[2], p.getY(j) - r[3], p.getZ(j) - r[4]);
        }
      }
      if (vb) { var m = new Uint8Array(vb.length); for (var i = 0; i < vb.length; i++) m[i] = boneIx(bonesForVb[vb[i]]); e.vb = m; }
      buckets[bucket].push(e);
      return e;
    }

    /* ================= KROPP ================= */
    var isA = this.kind === 'A';
    var RT = ns(40, 20);
    /* Loft: superellipse-snitt nedenfra og opp. sec: [y, a, b, n, zc, xc]. k = stoffslag, mod(th, y) = utvidelse i meter. */
    function loft(sec, radial, topY, botY, k, mod) {
      var pos = [], idx = [], film = [], nr = sec.length, i, j, R1 = radial + 1, vv = 0;
      for (i = 0; i < nr; i++) {
        var S0 = sec[i], n = S0[3] || 2, circ = Math.PI * (S0[1] + S0[2]);
        if (i) { var dy = S0[0] - sec[i - 1][0], da = S0[1] - sec[i - 1][1]; vv += Math.sqrt(dy * dy + da * da); }
        for (j = 0; j <= radial; j++) {
          var th = j / radial * TAU, c = Math.cos(th), s = Math.sin(th), m = mod ? mod(th, S0[0], i) : 0;
          pos.push((S0[5] || 0) + (S0[1] + m) * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 2 / n), S0[0], (S0[2] + m) * (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), 2 / n) + (S0[4] || 0));
          film.push(j / radial * (S0[6] || circ), vv, 0, k || 0);
        }
      }
      for (i = 0; i < nr - 1; i++) for (j = 0; j < radial; j++) {
        var a0 = i * R1 + j, b0 = a0 + R1;
        idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
      }
      if (topY != null) {
        var ct = pos.length / 3, St = sec[nr - 1]; pos.push(St[5] || 0, topY, St[4] || 0); film.push(0, vv, 0, 0);
        for (j = 0; j < radial; j++) idx.push((nr - 1) * R1 + j, ct, (nr - 1) * R1 + j + 1);
      }
      if (botY != null) {
        var cb = pos.length / 3, Sb = sec[0]; pos.push(Sb[5] || 0, botY, Sb[4] || 0); film.push(0, 0, 0, 0);
        for (j = 0; j < radial; j++) idx.push(j, j + 1, cb);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('aFilm', new T.Float32BufferAttribute(film, 4));
      g.setIndex(idx); g.computeVertexNormals(); fixSeams(g);
      return g;
    }
    /* tett snittliste fra knuter: glatt interpolasjon langs y; mønsterbredden (u) holdes fast så maskene ikke strekkes */
    function dense(kn, step, uw, xf) {
      var out = [], i, j, C2 = [];
      for (j = 1; j < 5; j++) { var t = []; for (i = 0; i < kn.length; i++) t.push([kn[i][0], kn[i][j] == null ? (j === 3 ? 2 : 0) : kn[i][j]]); C2.push(t); }
      var y0 = kn[0][0], y1 = kn[kn.length - 1][0], n = Math.max(2, Math.round((y1 - y0) / step));
      for (i = 0; i <= n; i++) { var y = y0 + (y1 - y0) * i / n; out.push([y, knotEval(C2[0], y), knotEval(C2[1], y), knotEval(C2[2], y), knotEval(C2[3], y), 0, uw || 0]); }
      if (xf) for (i = 0; i < out.length; i++) out[i][5] = xf(out[i][0]);
      return out;
    }
    /* Ribbekant: smultringformet rør rundt et superellipse-snitt. h = halv høyde, r = halv tykkelse. */
    function ribBand(a, b, n, y, r, h, zc, radial, k) {
      var sec = [], m = detail >= 1 ? 9 : 5;
      for (var q = 0; q <= m; q++) {
        var ph = -Math.PI / 2 - q / m * TAU, cs = Math.cos(ph), sn = Math.sin(ph);
        sec.push([y + h * (sn < 0 ? -1 : 1) * Math.pow(Math.abs(sn), 0.8), a + r * cs, b + r * cs, n, zc, 0, 0]);
      }
      return loft(sec, radial, null, null, k == null ? 2 : k);
    }
    function secAt(sec, y) {
      if (y <= sec[0][0]) return sec[0];
      for (var i = 1; i < sec.length; i++) if (y <= sec[i][0]) {
        var p = sec[i - 1], q2 = sec[i], u = (y - p[0]) / (q2[0] - p[0]);
        return [y, lerp(p[1], q2[1], u), lerp(p[2], q2[2], u), lerp(p[3], q2[3], u), lerp(p[4] || 0, q2[4] || 0, u)];
      }
      return sec[sec.length - 1];
    }
    function surfPt(sec, x, y, side, off) {
      var S0 = secAt(sec, y), a = S0[1] + off, b = S0[2] + off, t = clamp(Math.abs(x) / a, 0, 1);
      return new V3(x, y, side * b * Math.pow(Math.max(0, 1 - Math.pow(t, S0[3])), 1 / S0[3]) + (S0[4] || 0));
    }
    function wob(x, y, s) { return Math.sin(x * 3.1 + y * 41 + s) * 0.5 + Math.sin(x * 5.3 - y * 67 + s * 2.3) * 0.3 + Math.sin(x * 2 + y * 23 - s) * 0.4; }

    // --- bekken ---
    var cw = K.chestW;
    rigid('cloth', hips, [prt(loft(dense([[-0.125, 0.030, 0.030, 2], [-0.112, 0.098, 0.078, 2.2], [-0.085, 0.128 * cw, 0.088, 2.3], [-0.045, 0.132 * cw, 0.089, 2.3], [0.0, 0.124 * cw, 0.084, 2.2], [0.05, 0.110 * cw, 0.080, 2.2]], 0.014, 0.8), RT, 0.052, -0.127, 3), C.pants)]);

    // --- overdel: genser (Ada) eller boblejakke (Bo). Én sammenhengende form i magens rom, brystet blandes inn. ---
    var topKn = isA
      ? [[-0.120, 0.156, 0.113, 2.3, 0.002], [-0.085, 0.163, 0.118, 2.35, 0.003], [-0.03, 0.156, 0.112, 2.35, 0.005], [0.04, 0.143, 0.106, 2.3, 0.006], [0.12, 0.139, 0.105, 2.3, 0.007],
        [0.20, 0.144, 0.107, 2.35, 0.007], [0.27, 0.153, 0.105, 2.45, 0.004], [0.325, 0.160, 0.097, 2.55, 0.0], [0.365, 0.156, 0.090, 2.45, -0.003], [0.395, 0.134, 0.082, 2.2, -0.005], [0.415, 0.088, 0.070, 2.05, -0.006], [0.428, 0.062, 0.060, 2, -0.006]]
      : [[-0.118, 0.160, 0.122, 2.4, 0.004], [-0.085, 0.172, 0.133, 2.4, 0.006], [-0.03, 0.172, 0.134, 2.4, 0.008], [0.04, 0.168, 0.131, 2.4, 0.009], [0.12, 0.167, 0.130, 2.4, 0.010],
        [0.20, 0.171, 0.130, 2.45, 0.009], [0.27, 0.178, 0.126, 2.5, 0.005], [0.325, 0.180, 0.114, 2.55, 0.0], [0.365, 0.173, 0.102, 2.45, -0.004], [0.395, 0.147, 0.091, 2.25, -0.006], [0.415, 0.098, 0.078, 2.1, -0.007], [0.428, 0.074, 0.070, 2, -0.007]];
    var baffle = 0.058;
    var topSec = dense(topKn, detail >= 1 ? 0.0095 : 0.024, isA ? 0.8085 : 0.95);
    var topMod = isA
      ? function (th, y) { return 0.0030 * wob(th, y, 1) * sm((0.12 - y) / 0.2) + 0.0014 * wob(th, y, 4); }                    // tungt strikk som siger litt over ribbekanten
      : function (th, y) { var q = frac((y + 0.12) / baffle); return y > 0.352 ? 0 : 0.0125 * Math.pow(Math.sin(Math.PI * q), 0.55) - 0.007 + 0.0016 * wob(th * 2, y * 2, 2); };   // boblejakkens kanaler
    var topGeo = loft(topSec, RT, 0.430, null, isA ? 1 : 4, topMod);
    var cTop = new T.Color(C.top), cTopD = new T.Color(C.topDark);
    paint(topGeo, function (x, y, z, c) {
      c.copy(cTop);
      if (!isA) { var q = Math.abs(frac((y + 0.12) / baffle) - 0.5) * 2; c.multiplyScalar(1 - 0.30 * sm((q - 0.8) / 0.2)); if (y > 0.292) c.copy(cTopD); }
    });
    custom('cloth', topGeo, spine, null, null, function (x, y) { return [chestShape, sm((y - 0.03) / 0.18), 0, 0.17, 0]; });
    rigid('cloth', spine, [prt(ribBand(isA ? 0.1530 : 0.160, isA ? 0.1115 : 0.119, 2.35, -0.130, 0.0110, 0.022, 0.002, RT), C.topDark)]);
    // samme form i brystets rom (til glidelås og stropper)
    var chestSec = topSec.map(function (q) { return [q[0] - 0.17, q[1] + 0.003, q[2] + 0.003, q[3], q[4]]; });
    var parts = [];
    if (isA) {
      parts.push(prt(ribBand(0.0575, 0.0555, 2, 0.262, 0.0125, 0.0165, -0.005, RT), C.topDark));
    } else {
      // høy, polstret krage, glidelås med drager og ryggsekkstropper
      parts.push(prt(ribBand(0.0745, 0.069, 2, 0.270, 0.0165, 0.0285, -0.006, RT, 4), C.topDark));
      var zp = [];
      for (var zy = -0.28; zy <= 0.285; zy += 0.03) { var zq = surfPt(chestSec, 0, Math.min(zy, 0.225), 1, 0.0045); if (zy > 0.225) zq.set(0, zy, 0.085 - 0.006); zp.push(zq); }
      parts.push(prt(G(new T.TubeGeometry(new T.CatmullRomCurve3(zp), ns(40, 14), 0.0052, 6, false)), '#20465f'));
      parts.push(prt(at(ell(0.0055, 0.0125, 0.0035, 8, 6), 0, 0.232, 0.0875), '#f0c04a'));
      for (var ss = -1; ss <= 1; ss += 2) {
        var so = 0.012;
        var sp = [new V3(0.080 * ss, 0.17, -0.175), surfPt(chestSec, 0.090 * ss, 0.205, -1, so), surfPt(chestSec, 0.095 * ss, 0.232, -1, so),
          new V3(0.098 * ss, 0.238 + so, -0.004), surfPt(chestSec, 0.101 * ss, 0.228, 1, so), surfPt(chestSec, 0.106 * ss, 0.19, 1, so),
          surfPt(chestSec, 0.112 * ss, 0.12, 1, so), surfPt(chestSec, 0.122 * ss, 0.05, 1, so), surfPt(chestSec, 0.140 * ss, -0.02, 1, so),
          surfPt(chestSec, 0.166 * ss, -0.06, 1, so), surfPt(chestSec, 0.168 * ss, -0.075, -1, so), new V3(0.12 * ss, -0.075, -0.17)];
        parts.push(prt(strapGeo(sp, 0.0175, 0.0065), C.packDark));
      }
    }
    rigid('cloth', chestShape, parts);
    /* flat, avrundet reim langs en kurve; bredden ligger på tvers av retningen ut fra kroppen */
    function strapGeo(pts, hw, ht) {
      var cv = new T.CatmullRomCurve3(pts), n = ns(44, 16), P0 = [], N0 = [];
      for (var i = 0; i <= n; i++) { var p = cv.getPoint(i / n); P0.push(p); N0.push(new V3(p.x * 0.25, p.y > 0.2 ? (p.y - 0.12) * 1.4 : 0, p.z).normalize()); }
      return lockGeo(P0, N0, function () { return hw; }, function () { return ht; }, 8, 4, true);
    }
    /* Lokk/reim: flattrykt rør langs punkter P0 med utnormaler N0. wf/hf: halv bredde/høyde for t 0–1. */
    function lockGeo(P0, N0, wf, hf, rad, k, blunt, uo) {
      var pos = [], idx = [], film = [], n = P0.length, i, j, tg = new V3(), b = new V3(), nn = new V3(), len = 0;
      for (i = 0; i < n; i++) {
        tg.subVectors(P0[Math.min(n - 1, i + 1)], P0[Math.max(0, i - 1)]).normalize();
        nn.copy(N0[i]).addScaledVector(tg, -N0[i].dot(tg)).normalize(); b.crossVectors(tg, nn);
        if (i) len += P0[i].distanceTo(P0[i - 1]);
        var t = i / (n - 1), w = wf(t), h = hf(t);
        for (j = 0; j <= rad; j++) {
          var a = j / rad * TAU, ca = Math.cos(a), sa = Math.sin(a);
          var hh = sa > 0 ? h : h * 0.45;
          pos.push(P0[i].x + b.x * ca * w + nn.x * sa * hh, P0[i].y + b.y * ca * w + nn.y * sa * hh, P0[i].z + b.z * ca * w + nn.z * sa * hh);
          film.push((uo || 0) + a * 0.0125, len, 0, k);
        }
      }
      for (i = 0; i < n - 1; i++) for (j = 0; j < rad; j++) { var a0 = i * (rad + 1) + j, b0 = a0 + rad + 1; idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aFilm', new T.Float32BufferAttribute(film, 4));
      g.setIndex(idx); g.computeVertexNormals(); fixSeams(g);
      return g;
    }

    // hals: sokkel på brystet + nakke som strekkes mot hodet
    rigid('skin', chest, [prt(at(ell(0.047, 0.04, 0.046, ns(20, 10), ns(10, 6)), 0, 0.238, -0.005), C.skin)]);
    rigid('skin', neck, [prt(at(G(new T.CylinderGeometry(isA ? 0.0385 : 0.046, isA ? 0.0415 : 0.049, 1, ns(28, 12), 1, true)), 0, 0.5, 0), C.skin)]);

    // --- armer: ermet er én form fra skulder til mansjett, blandet over albuen ---
    var slKn = isA
      ? [[-0.500, 0.0350, 0.0350], [-0.488, 0.0430, 0.0430], [-0.455, 0.0465, 0.0465], [-0.40, 0.0440, 0.0445], [-0.33, 0.0435, 0.0440], [-0.28, 0.0445, 0.0450], [-0.22, 0.0445, 0.0445], [-0.12, 0.0475, 0.0475], [-0.04, 0.0500, 0.0530], [0.0, 0.0465, 0.0540], [0.025, 0.036, 0.047], [0.040, 0.020, 0.030]]
      : [[-0.500, 0.0440, 0.0440], [-0.488, 0.0540, 0.0540], [-0.455, 0.0575, 0.0575], [-0.40, 0.0545, 0.0545], [-0.33, 0.0535, 0.0535], [-0.28, 0.0545, 0.0545], [-0.22, 0.0545, 0.0545], [-0.12, 0.0580, 0.0580], [-0.04, 0.0610, 0.0640], [0.0, 0.0560, 0.0640], [0.028, 0.044, 0.055], [0.045, 0.026, 0.036]];
    for (ai = 0; ai < 2; ai++) {
      var A = arms[ai], s = A.s;
      (function (A, s, seed) {
        var g = loft(dense(slKn, detail >= 1 ? 0.0085 : 0.03, isA ? 0.294 : 0.36, function (y) { return -s * 0.042 * Math.pow(sm((y + 0.05) / 0.10), 1.2); }), ns(20, 10), isA ? 0.045 : 0.050, null, isA ? 1 : 4, function (th, y) {
          var e = gauss((y + 0.28) * (y + 0.28), 0.05), cu = sm((-0.38 - y) / 0.08);
          if (!isA) { var q = frac((y + 0.5) / 0.05); return 0.0075 * Math.pow(Math.sin(Math.PI * q), 0.55) - 0.004 + 0.001 * wob(th, y, seed); }
          return 0.0024 * Math.sin(y * 150 + 1.6 * Math.sin(th + seed)) * (0.35 * e + cu) + 0.0016 * wob(th, y, seed);
        });
        paint(g, function (x, y, z, c) { c.copy(cTop); if (!isA) { var q = Math.abs(frac((y + 0.5) / 0.05) - 0.5) * 2; c.multiplyScalar(1 - 0.30 * sm((q - 0.8) / 0.2)); } });
        custom('cloth', g, A.sh, null, null, function (x, y) {
          if (y < -0.20) return [A.el, sm((-0.215 - y) / 0.13), 0, -0.28, 0];
          if (y > -0.05) return [chest, 0.55 * sm((y + 0.05) / 0.10), -A.sh.position.x, -A.sh.position.y, 0];
          return null;
        });
        rigid('cloth', A.el, [prt(ribBand(isA ? 0.0310 : 0.0345, isA ? 0.0320 : 0.0345, 2, -0.226, 0.0070, isA ? 0.0165 : 0.014, 0, ns(28, 12)), C.topDark)]);
      })(A, s, ai * 2.7 + 1);
    }
    // --- bein: buksebein i én form, brettet nederst, og kraftige sko ---
    var lgKn = isA
      ? [[-0.775, 0.0490, 0.0510], [-0.72, 0.0500, 0.0520], [-0.60, 0.0520, 0.0540], [-0.47, 0.0540, 0.0560], [-0.42, 0.0555, 0.0575], [-0.34, 0.0570, 0.0590], [-0.20, 0.0640, 0.0680], [-0.09, 0.0670, 0.0730], [-0.045, 0.0570, 0.0680], [0.0, 0.0480, 0.0620], [0.035, 0.036, 0.048]]
      : [[-0.735, 0.0610, 0.0630], [-0.69, 0.0660, 0.0680], [-0.60, 0.0620, 0.0640], [-0.47, 0.0620, 0.0640], [-0.42, 0.0640, 0.0660], [-0.34, 0.0650, 0.0670], [-0.20, 0.0710, 0.0740], [-0.09, 0.0730, 0.0790], [-0.045, 0.0620, 0.0720], [0.0, 0.0520, 0.0660], [0.035, 0.038, 0.050]];
    var lgSec = dense(lgKn, detail >= 1 ? 0.0135 : 0.045, 0.36);
    for (li = 0; li < 2; li++) {
      var L = legs[li];
      (function (L, seed) {
        var g = loft(lgSec, ns(20, 10), 0.045, -0.77, 3, function (th, y) {
          var kn2 = gauss((y + 0.42) * (y + 0.42), 0.045), an2 = sm((-0.62 - y) / 0.1);
          return 0.0022 * Math.sin(y * 120 + 2 * Math.sin(th + seed)) * (0.7 * kn2 * sm(-Math.sin(th) + 0.4) + an2) + 0.0012 * wob(th, y, seed);
        });
        var cP = new T.Color(C.pants), cPl = new T.Color(C.pantsLight || C.pants);
        paint(g, function (x, y, z, c) { c.copy(cP).lerp(cPl, 0.55 * sm(z / 0.06) * (gauss((y + 0.2) * (y + 0.2), 0.11) + 0.7 * gauss((y + 0.46) * (y + 0.46), 0.06))); });   // slitt forside på lår og kne
        custom('cloth', g, L.hj, null, null, function (x, y) {
          if (y < -0.33) return [L.kn, sm((-0.345 - y) / 0.15), 0, -0.42, 0];
          if (y > -0.09) return [hips, 0.65 * sm((y + 0.09) / 0.11), -L.hj.position.x, -L.hj.position.y, 0];
          return null;
        });
      })(L, li * 3.1);
      if (isA) rigid('cloth', L.kn, [prt(ribBand(0.0500, 0.0520, 2, -0.338, 0.0060, 0.0205, 0, ns(22, 10), 3), C.pantsLight)]);
      else rigid('cloth', L.kn, [
        prt(loft(dense([[-0.452, 0.040, 0.044], [-0.44, 0.053, 0.056], [-0.40, 0.056, 0.058], [-0.35, 0.056, 0.058], [-0.315, 0.057, 0.059], [-0.300, 0.052, 0.054]], 0.012, 0.35), ns(22, 10), -0.298, -0.455, 5), C.shoe),
        prt(ribBand(0.0555, 0.0575, 2, -0.312, 0.0062, 0.0105, 0, ns(22, 10), 7), '#d9c7a0')]);
      shoe(L.an, L.s);
    }
    /* Sko: overlær, tåhette, tykk såle, lisser og (Ada) lys tunge. Origo = ankelen (0,06 over bakken). */
    function shoe(bone, sd) {
      var w = isA ? 1 : 1.12, p = [], q;
      var up = deformSphere(ns(28, 12), ns(18, 8), function (x, y, z, o) {
        var f = (z + 1) / 2;                                    // 0 hæl … 1 tå
        o.x = x * 0.0500 * w * (0.80 + 0.28 * sm((f - 0.25) / 0.5)) + sd * 0.004 * sm((f - 0.4) / 0.5);
        var top = lerp(0.082, 0.046, sm((f - 0.30) / 0.45));
        o.y = y > 0 ? y * top : y * 0.022;
        o.z = z * 0.128 + 0.046; return o;
      });
      p.push(prt(at(up, 0, -0.030, 0), C.shoe, 1, 5, 0.09));
      p.push(prt(at(supEll(0.0575 * w, 0.0165, 0.1385, 3.2, ns(28, 12), ns(10, 6)), sd * 0.002, -0.0435, 0.047), C.sole));
      var cap = deformSphere(ns(20, 10), ns(12, 6), function (x, y, z, o) { o.x = x * 0.0535 * w + sd * 0.004; o.y = Math.max(y, -0.5) * 0.033; o.z = z * 0.046; return o; });
      p.push(prt(at(cap, 0, -0.026, 0.135), C.toe || C.sole));
      for (q = 0; q < 4; q++) {
        var lz = 0.036 + q * 0.0185, ly = 0.0375 - 0.0062 * q - 0.0009 * q * q;
        p.push(prt(at(look.capsule(0.0036, 0.042 * w, 6, 2).rotateZ(Math.PI / 2), sd * 0.001, ly - 0.012, lz), C.lace || C.sole));
      }
      if (isA) p.push(prt(at(ribBand(0.036, 0.041, 2, 0.046, 0.0065, 0.008, 0, ns(18, 10), 0), 0, -0.006, -0.004), C.sock || C.sole));
      rigid('cloth', bone, p);
    }

    /* ================= HODE ================= */
    var cSkin = new T.Color(C.skin);
    function headDir(x, y, z, o) {
      // hjørnene samles rundt ansiktet: asimut mot 0 og høyde mot øyne/munn
      var az = Math.atan2(x, z), el = Math.asin(clamp(y, -1, 1));
      var aw = (az < 0 ? -1 : 1) * Math.PI * Math.pow(Math.abs(az) / Math.PI, 1.75);
      var ew = (el < 0 ? -1 : 1) * (Math.PI / 2) * Math.pow(Math.abs(el) / (Math.PI / 2), 1.25) - 0.12 * Math.cos(el);
      o.x = Math.cos(ew) * Math.sin(aw); o.y = Math.sin(ew); o.z = Math.cos(ew) * Math.cos(aw); return o;
    }
    var headGeo = new T.SphereGeometry(1, nh(72, 34), nh(60, 28)), hP = headGeo.attributes.position, hN = headGeo.attributes.normal, hc0 = hP.count;
    var hFilm = new Float32Array(hc0 * 4), mSm = new Float32Array(hc0 * 6), mJw = new Float32Array(hc0 * 6), dv = { x: 0, y: 0, z: 0 }, g0 = { x: 0, y: 0, z: 0 }, p1o = { x: 0, y: 0, z: 0 };
    for (var hv = 0; hv < hc0; hv++) {
      headDir(hP.getX(hv), hP.getY(hv), hP.getZ(hv), dv);
      headPoint(dv.x, dv.y, dv.z, _hp, 0, 0); headGrad(_hp.x, _hp.y, _hp.z, 0, 0, g0);
      var bx0 = _hp.x, by0 = _hp.y, bz0 = _hp.z, nx0 = g0.x, ny0 = g0.y, nz0 = g0.z, o6 = hv * 6;
      if (dv.z > -0.35 && dv.y < 0.45) {
        headPoint(dv.x, dv.y, dv.z, p1o, 1, 0); headGrad(p1o.x, p1o.y, p1o.z, 1, 0, g0);
        mSm[o6] = p1o.x - bx0; mSm[o6 + 1] = p1o.y - by0; mSm[o6 + 2] = p1o.z - bz0; mSm[o6 + 3] = g0.x - nx0; mSm[o6 + 4] = g0.y - ny0; mSm[o6 + 5] = g0.z - nz0;
        headPoint(dv.x, dv.y, dv.z, p1o, 0, 1); headGrad(p1o.x, p1o.y, p1o.z, 0, 1, g0);
        mJw[o6] = p1o.x - bx0; mJw[o6 + 1] = p1o.y - by0; mJw[o6 + 2] = p1o.z - bz0; mJw[o6 + 3] = g0.x - nx0; mJw[o6 + 4] = g0.y - ny0; mJw[o6 + 5] = g0.z - nz0;
      }
      hP.setXYZ(hv, bx0, by0, bz0); hN.setXYZ(hv, nx0, ny0, nz0);
      hFilm[hv * 4] = bx0; hFilm[hv * 4 + 1] = by0; hFilm[hv * 4 + 2] = bz0; hFilm[hv * 4 + 3] = 10;
    }
    headGeo.deleteAttribute('uv');
    headGeo.setAttribute('aFilm', new T.BufferAttribute(hFilm, 4));
    paint(headGeo, function (x, y, z, c) { c.copy(cSkin); });
    this._headEntry = custom('skin', headGeo, head);
    this._morph = { p: new Float32Array(hP.array), n: new Float32Array(hN.array), sm: mSm, jw: mJw, n0: hc0, s: 0, j: 0 };
    mSkin.userData.filmFace.set(_HK.cheek[0] + 0.012, _HK.cheek[1] + 0.004, 0, 0);
    mSkin.userData.filmNose.set(0, _HK.nose[2], _HK.nose[1] + 0.012, 0);
    // ører med ytterkant og grop
    parts = [];
    for (var es2 = -1; es2 <= 1; es2 += 2) {
      var eg2 = deformSphere(ns(22, 10), ns(18, 8), function (x, y, z, o) {
        var r = Math.sqrt(y * y + z * z), dent = Math.exp(-((y - 0.05) * (y - 0.05) + (z - 0.1) * (z - 0.1)) * 5);
        o.x = x * 0.0095 - (x > 0 ? 0.0105 * dent : 0) + 0.004 * r * r; o.y = y * 0.0300 * (1 + 0.08 * y); o.z = z * 0.0200 * (0.86 + 0.2 * y); return o;
      });
      if (es2 < 0) { eg2.scale(-1, 1, 1); var ix2 = eg2.index.array; for (var q2 = 0; q2 < ix2.length; q2 += 3) { var t9 = ix2[q2]; ix2[q2] = ix2[q2 + 1]; ix2[q2 + 1] = t9; } }
      eg2.rotateX(-0.12); eg2.rotateY(-0.42 * es2);
      at(eg2, (surfX(-0.012, -0.022) + 0.004) * es2, -0.012, -0.022);
      var ef = fillFilm(eg2, 0).attributes.aFilm; for (q2 = 0; q2 < ef.count; q2++) ef.setXYZW(q2, 0.152, -0.012, -0.03, 10);   // ørets rødme (look: ax > 0,136)
      parts.push(prt(eg2, C.skin));
    }
    rigid('skin', head, parts);

    // --- øyne: blankt eple med hornhinnebukt; iris, pupill og ytterring males per piksel i look.js ---
    function eyeGeo() {
      var g = new T.SphereGeometry(1, nh(36, 18), nh(26, 14)); g.rotateX(Math.PI / 2);
      var p = g.attributes.position, f = new Float32Array(p.count * 4);
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.acos(clamp(z, -1, 1)), k = 1 + 0.055 * sm(1 - a / 0.80);
        f[i * 4] = x; f[i * 4 + 1] = y; f[i * 4 + 2] = z; f[i * 4 + 3] = 1; p.setXYZ(i, x * k, y * k, z * k);
      }
      g.computeVertexNormals(); fixSeams(g); g.deleteAttribute('uv');
      g.setAttribute('aFilm', new T.BufferAttribute(f, 4));
      return paint(g, function (x, y, z, c) { c.setRGB(0.86, 0.84, 0.81); });
    }
    for (ei = 0; ei < 2; ei++) custom('eye', eyeGeo(), eyes[ei].ball);
    // --- øyelokk: tykke skall i enhetsrom (skaleres av øyegruppa) som roterer om øyets tverrakse ---
    var cLash = new T.Color(C.lash), cLid = cSkin.clone().lerp(new T.Color(C.blush), 0.16), cLidD = cSkin.clone().lerp(new T.Color(C.blush), 0.35).multiplyScalar(0.86);
    function lidGeo(upper) {
      var rings = upper
        ? [[1.5, 0.985, cLash], [0, 1.03, cLash], [-1.0, 1.075, cLash], [1.0, 1.108, isA ? cLash : cLidD], [5, 1.118, cLid], [14, 1.116, cLid], [30, 1.112, cLid], [52, 1.10, cSkin], [78, 1.02, cSkin], [105, 0.85, cSkin]]
        : [[1.5, 0.985, cLidD], [0, 1.03, cLidD], [0.5, 1.062, cLid], [4, 1.075, cLid], [12, 1.072, cLid], [28, 1.05, cSkin], [50, 0.99, cSkin], [80, 0.85, cSkin]];
      var seg = nh(26, 14), pos = [], col = [], idx = [], i, j, sg2 = upper ? 1 : -1;
      for (i = 0; i < rings.length; i++) for (j = 0; j <= seg; j++) {
        var al = rings[i][0] * DEG * sg2, rr = rings[i][1], cc = rings[i][2], be = -Math.PI / 2 + Math.PI * j / seg;
        pos.push(Math.sin(be) * rr, Math.cos(be) * Math.sin(al) * rr, Math.cos(be) * Math.cos(al) * rr); col.push(cc.r, cc.g, cc.b);
      }
      for (i = 0; i < rings.length - 1; i++) for (j = 0; j < seg; j++) {
        var a0 = i * (seg + 1) + j, a1 = a0 + 1, b0 = a0 + seg + 1, b1 = b0 + 1;
        if (upper) idx.push(a0, a1, b1, a0, b1, b0); else idx.push(a0, b1, a1, a0, b0, b1);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }
    for (ei = 0; ei < 2; ei++) {
      custom('face', lidGeo(true), eyes[ei].lidU);
      custom('face', lidGeo(false), eyes[ei].lidL);
      if (isA) {
        var lp = [], lsd = eyes[ei].s;
        for (var lf = 0; lf < 3; lf++) {      // vipper i ytre øyekrok, buet oppover
          var lb = (40 + lf * 15) * DEG * lsd, bs0 = new V3(Math.sin(lb) * 1.07, 0.0, Math.cos(lb) * 1.07), P2 = [], N2 = [];
          for (var lq = 0; lq <= 6; lq++) { var tq = lq / 6; P2.push(new V3(bs0.x + lsd * tq * (0.14 + 0.07 * lf), 0.30 * tq * tq * (1 - 0.18 * lf) + 0.03 * tq, bs0.z + 0.16 * tq * (1 - 0.25 * lf))); N2.push(new V3(0, 1, 0.3)); }
          lp.push(prt(lockGeo(P2, N2, function (t) { return 0.050 * (1 - t) + 0.004; }, function (t) { return 0.034 * (1 - t) + 0.003; }, 6, 0), C.lash));
        }
        rigid('face', eyes[ei].lidU, lp);
      }
    }
    // --- bryn: tykke, avsmalnende hårstrøk som følger panna ---
    for (bi = 0; bi < 2; bi++) {
      var Br = brows[bi], P3 = [], N3 = [], nb = 12;
      for (var bq = 0; bq <= nb; bq++) {
        var t3b = bq / nb, vx = lerp(-0.030, 0.032, t3b), xx = Br.x + Br.s * vx, yy = Br.y + 0.0075 * Math.sin(Math.PI * Math.pow(t3b, 0.85)) - 0.003 * t3b;
        P3.push(new V3(Br.s * vx, yy - Br.y, surfZ(xx, yy) - Br.z + 0.0032)); headGrad(xx, yy, surfZ(xx, yy), 0, 0, g0); N3.push(new V3(g0.x, g0.y, g0.z));
      }
      rigid('hair', Br.j, [prt(lockGeo(P3, N3, function (t) { return (isA ? 0.0058 : 0.0082) * Math.pow(Math.sin(Math.PI * (0.10 + 0.86 * Math.pow(t, 0.8))), 0.6); }, function (t) { return (isA ? 0.0042 : 0.0058) * Math.pow(Math.sin(Math.PI * (0.08 + 0.88 * t)), 0.5); }, 10, 6, false, bi), C.brow)]);
    }

    // --- munn: lepper med volum, tenner og munnhule, lagt på ansiktsflaten og regnet ut hvert bilde ---
    var MC = nh(29, 15), MR = 12, mPos = new Float32Array(MC * MR * 3), mNor = new Float32Array(MC * MR * 3), mCol = new Float32Array(MC * MR * 3), mIdx = [];
    var cLip = new T.Color(C.lip), cLipE = cSkin.clone().lerp(cLip, 0.45), cSeam = cLip.clone().multiplyScalar(0.34), cCav = new T.Color('#2a0b0b'), cTeeth = new T.Color('#f6efe4'), cTong = new T.Color('#b2524c');
    var rowCol = [cSkin, cLipE, cLip, cSeam, cTeeth, cTeeth, cCav, cTong, cSeam, cLip, cLipE, cSkin], mc, mr;
    for (mc = 0; mc < MC; mc++) for (mr = 0; mr < MR; mr++) { var mi = (mc * MR + mr) * 3, rc = rowCol[mr]; mCol[mi] = rc.r; mCol[mi + 1] = rc.g; mCol[mi + 2] = rc.b; mNor[mi + 2] = 1; }
    for (mc = 0; mc < MC - 1; mc++) for (mr = 0; mr < MR - 1; mr++) { var a0m = mc * MR + mr, b0m = a0m + MR; mIdx.push(a0m, a0m + 1, b0m + 1, a0m, b0m + 1, b0m); }
    var mouthGeo = new T.BufferGeometry();
    mouthGeo.setAttribute('position', new T.BufferAttribute(mPos, 3)); mouthGeo.setAttribute('normal', new T.BufferAttribute(mNor, 3)); mouthGeo.setAttribute('color', new T.BufferAttribute(mCol, 3));
    mouthGeo.setIndex(mIdx);
    this._mouthEntry = custom('skin', mouthGeo, head);
    this._mouthPos = mPos; this._mouthNor = mNor; this._MC = MC; this._MR = MR;
    var LX = 31, LY = 27, lx0 = -0.062, lx1 = 0.062, ly0 = -0.138, ly1 = -0.052;
    function lutFor(sml, jw) { var l = new Float32Array(LX * LY); for (var iy = 0; iy < LY; iy++) for (var ix = 0; ix < LX; ix++) l[iy * LX + ix] = surfZ(lerp(lx0, lx1, ix / (LX - 1)), lerp(ly0, ly1, iy / (LY - 1)), sml, jw); return l; }
    this._lut = { d: new Float32Array(LX * LY), d0: lutFor(0, 0), ds: lutFor(1, 0), dj: lutFor(0, 1), nx: LX, ny: LY, x0: lx0, x1: lx1, y0: ly0, y1: ly1, s: -1, j: -1 };

    /* ---------- hår ---------- */
    var cHair = new T.Color(C.hair), cHairL = new T.Color(C.hairLight || C.hair);
    function tab(tb, x) {
      var n = tb.length;
      for (var i = 1; i < n; i++) if (x <= tb[i][0]) {
        var a = tb[i - 1], b = tb[i], t = sm((x - a[0]) / (b[0] - a[0]));
        return lerp(a[1], b[1], lerp((x - a[0]) / (b[0] - a[0]), t, 0.5));
      }
      return tb[n - 1][1];
    }
    /* punkt på hodet i retning (asimut i grader, uy = sin høyde), løftet off langs normalen */
    function onHead(azd, uy, off) {
      var c = Math.sqrt(Math.max(0, 1 - uy * uy)), a = azd * DEG;
      headPoint(c * Math.sin(a), uy, c * Math.cos(a), _hp); headGrad(_hp.x, _hp.y, _hp.z, 0, 0, g0);
      return { p: new V3(_hp.x + g0.x * off, _hp.y + g0.y * off, _hp.z + g0.z * off), n: new V3(g0.x, g0.y, g0.z) };
    }
    function onDir(d, off) { headPoint(d.x, d.y, d.z, _hp); headGrad(_hp.x, _hp.y, _hp.z, 0, 0, g0); return { p: new V3(_hp.x + g0.x * off, _hp.y + g0.y * off, _hp.z + g0.z * off), n: new V3(g0.x, g0.y, g0.z) }; }
    var pole = new V3(0, 0.60, -0.80).normalize();
    /* Underlag: kalott over hodeskallen ned til hårlinja (tabell asimut → uy) */
    function hairCap(HLt, off, cols, rows, uyTop) {
      var pos = [], idx = [], film = [], nr = rows + 2, i, j, nor = [];
      var pu = new V3(1, 0, 0), pv = new V3().crossVectors(pole, pu).normalize(), dd = new V3();
      for (j = 0; j <= cols; j++) {
        var azd = -180 + 360 * j / cols, eH = Math.asin(clamp(tab(HLt, azd), -0.99, 0.98)), eT = Math.asin(uyTop == null ? 1 : uyTop);
        for (i = 0; i < nr; i++) {
          var t = Math.min(1, i / (rows - 1)), e = lerp(eT, eH, t), of = off * (1 - 0.55 * sm((t - 0.8) / 0.2));
          if (i === rows) { e = eH - 0.012; of = 0.001; } else if (i > rows) { e = eH + 0.02; of = -0.004; }
          var c = Math.cos(e), a = azd * DEG; dd.set(c * Math.sin(a), Math.sin(e), c * Math.cos(a));
          var q = onDir(dd, of); pos.push(q.p.x, q.p.y, q.p.z); nor.push(q.n.x, q.n.y, q.n.z);
          film.push(Math.atan2(dd.dot(pv), dd.dot(pu)) * 0.10, Math.acos(clamp(dd.dot(pole), -1, 1)) * 0.14, 0, 6);
        }
      }
      for (j = 0; j < cols; j++) for (i = 0; i < nr - 1; i++) { var a0 = j * nr + i, b0 = a0 + nr; idx.push(a0, a0 + 1, b0 + 1, a0, b0 + 1, b0); }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('aFilm', new T.Float32BufferAttribute(film, 4)); g.setIndex(idx);
      return g;
    }
    var lockN = 0;
    function hcol(k) { var h = hash1(k * 7.7 + 3); return cHair.clone().lerp(cHairL, 0.22 + 0.34 * h); }
    /* Lokk langs hodet: ctrl = [[asimut, uy, løft], …] glattes; w/h i meter */
    function headLock(ctrl, w, h, tip, rad, bone) {
      var pts = [], nrm = [], n = ns(16, 8), cx = [], i;
      for (i = 0; i < ctrl.length; i++) cx.push(new V3(ctrl[i][0] / 100, ctrl[i][1], ctrl[i][2] * 10));
      var cv = new T.CatmullRomCurve3(cx, false, 'centripetal');
      for (i = 0; i <= n; i++) { var q = cv.getPoint(i / n), o = onHead(q.x * 100, clamp(q.y, -0.98, 0.995), q.z / 10); pts.push(o.p); nrm.push(o.n); }
      rigid('hair', bone || head, [prt(lockGeo(pts, nrm, function (t) { return w * Math.pow(Math.max(0, Math.sin(Math.PI * (0.16 + 0.80 * t) )), 0.6) * (1 - (1 - tip) * sm((t - 0.55) / 0.45)) + 0.0006; },
        function (t) { return h * Math.pow(Math.max(0, Math.sin(Math.PI * (0.12 + 0.84 * t))), 0.7) + 0.0004; }, rad || ns(9, 6), 6, false, lockN * 0.37), hcol(++lockN).getStyle())]);
    }
    if (K.hair === 'hestehale') {
      var HL = [[-180, -0.45], [-150, -0.42], [-125, -0.28], [-108, -0.02], [-96, 0.12], [-86, 0.04], [-74, 0.20], [-60, 0.48], [-38, 0.64], [0, 0.69], [38, 0.64], [60, 0.48], [74, 0.20], [86, 0.04], [96, 0.12], [108, -0.02], [125, -0.28], [150, -0.42], [180, -0.45]];
      var capG = hairCap(HL, 0.0100, nh(56, 28), nh(20, 10));
      paint(capG, function (x, y, z, c) { c.copy(cHair).lerp(cHairL, 0.2); });
      custom('hair', capG, head);
      // strøket bakover: brede strenger fra hårlinja til strikken
      var nStr = detail >= 1 ? 30 : 16, dp = new V3(), dA = new V3();
      for (var si2 = 0; si2 < nStr; si2++) {
        var azs = -180 + 360 * (si2 + 0.5) / nStr, uh = tab(HL, azs) + 0.015, ch = Math.sqrt(1 - uh * uh), pts2 = [], nr2 = [], n2s = ns(16, 8);
        dA.set(ch * Math.sin(azs * DEG), uh, ch * Math.cos(azs * DEG));
        var j1 = hash1(si2 + 0.5), lift = 0.0080 + 0.0030 * j1;
        for (var sk2 = 0; sk2 <= n2s; sk2++) { var t2 = sk2 / n2s; dp.copy(dA).lerp(pole, t2 * 0.985).normalize(); var oo = onDir(dp, lift + 0.007 * Math.sin(Math.PI * t2)); pts2.push(oo.p); nr2.push(oo.n); }
        var w0 = 0.0260 + 0.005 * j1;
        rigid('hair', head, [prt(lockGeo(pts2, nr2, function (t) { return w0 * (0.45 + 0.55 * sm(t / 0.25)) * (1 - 0.72 * sm((t - 0.45) / 0.55)); }, function (t) { return 0.0052 * (0.35 + 0.65 * sm(t / 0.2)); }, ns(8, 6), 6, false, si2 * 0.31), hcol(si2 + 40).getStyle())]);
      }
      // lugg: skill på venstre side, feid mot høyre, noen strå faller over panna
      headLock([[24, 0.93, 0.012], [2, 0.86, 0.026], [-28, 0.76, 0.028], [-56, 0.55, 0.020], [-74, 0.24, 0.013], [-80, -0.06, 0.010]], 0.028, 0.0125, 0.10);
      headLock([[26, 0.91, 0.012], [10, 0.82, 0.028], [-16, 0.735, 0.032], [-42, 0.61, 0.026], [-62, 0.40, 0.018], [-72, 0.16, 0.013]], 0.027, 0.0130, 0.08);
      headLock([[28, 0.89, 0.012], [18, 0.79, 0.026], [-2, 0.705, 0.031], [-26, 0.635, 0.027], [-48, 0.52, 0.019], [-60, 0.36, 0.014]], 0.023, 0.0120, 0.05);
      headLock([[30, 0.87, 0.011], [24, 0.76, 0.021], [10, 0.68, 0.025], [-8, 0.63, 0.022], [-22, 0.60, 0.017]], 0.016, 0.0095, 0.04);
      headLock([[34, 0.93, 0.011], [50, 0.82, 0.021], [66, 0.58, 0.020], [77, 0.24, 0.014], [83, -0.06, 0.010]], 0.027, 0.0115, 0.10);
      headLock([[32, 0.90, 0.011], [42, 0.79, 0.021], [55, 0.60, 0.020], [67, 0.36, 0.014], [75, 0.10, 0.010]], 0.020, 0.0105, 0.06);
      // lokker foran ørene
      headLock([[78, 0.24, 0.007], [80, 0.02, 0.010], [77, -0.22, 0.012], [71, -0.42, 0.012]], 0.0105, 0.0065, 0.08);
      headLock([[-78, 0.24, 0.007], [-80, 0.02, 0.010], [-78, -0.24, 0.012], [-73, -0.46, 0.013]], 0.0115, 0.0065, 0.08);
      // hestehale: mange lokker som bøyer seg over tre ledd
      rigid('hair', pony[0], [prt(at(ell(0.034, 0.030, 0.034, ns(16, 8), ns(10, 6)), 0, 0.012, 0), C.hair), prt(at(G(new T.TorusGeometry(0.0225, 0.0105, ns(10, 6), ns(22, 10))).rotateX(Math.PI / 2), 0, -0.008, 0), C.tie, 1, 7)]);
      var nP = detail >= 1 ? 15 : 8;
      for (var pi2 = 0; pi2 < nP; pi2++) {
        var pa2 = pi2 * 2.39996, pr0 = Math.sqrt((pi2 + 0.5) / nP), pp = [], pn = [], np2 = ns(18, 9), lenP = 0.250 + 0.045 * hash1(pi2 + 9);
        for (var pk2 = 0; pk2 <= np2; pk2++) {
          var tp2 = pk2 / np2, rp2 = pr0 * (0.011 + 0.036 * Math.sin(Math.PI * Math.pow(tp2, 0.62)) * (1 - 0.35 * tp2)), sw2 = 0.35 * Math.sin(tp2 * 4 + pi2);
          pp.push(new V3(Math.cos(pa2 + sw2) * rp2, 0.004 - lenP * tp2, Math.sin(pa2 + sw2) * rp2 * 0.85)); pn.push(new V3(Math.cos(pa2), 0.15, Math.sin(pa2)));
        }
        var lg2 = lockGeo(pp, pn, function (t) { return 0.0195 * Math.pow(Math.sin(Math.PI * (0.18 + 0.80 * t)), 0.7) + 0.0008; }, function (t) { return 0.0120 * Math.pow(Math.sin(Math.PI * (0.18 + 0.80 * t)), 0.7) + 0.0006; }, ns(8, 6), 6, false, pi2 * 0.23);
        var hcp = hcol(pi2 + 80); paint(lg2, function (x, y, z, c) { c.copy(hcp).lerp(cHairL, 0.35 * sm((-0.12 - y) / 0.14)); });
        custom('hair', lg2, pony[0], (function (g) { var p = g.attributes.position, v = new Uint8Array(p.count); return v; })(lg2), [pony[0]], function (x, y) {
          if (y > -0.095) return [pony[1], sm((-0.02 - y) / 0.075), 0, -0.058, 0];
          return [pony[2], sm((-0.095 - y) / 0.075), 0, -0.126, 0];
        });
        // nedre halvdel starter fra ledd 1 (hvilepunktene flyttes dit), og blandes videre mot ledd 2
        var en = buckets.hair[buckets.hair.length - 1], pz = lg2.attributes.position; if (!en.vb) en.vb = new Uint8Array(pz.count);
        for (var vz = 0; vz < pz.count; vz++) if (pz.getY(vz) <= -0.095) { pz.setY(vz, pz.getY(vz) + 0.058); en.vb[vz] = boneIx(pony[1]); } else en.vb[vz] = boneIx(pony[0]);
      }
    } else {
      // strikkelue med tykk brett og dusk, og viltert hår som stikker fram
      var hz = -0.034, hatKn = [[0.070, 0.143, 0.147], [0.100, 0.1480, 0.1520], [0.130, 0.1430, 0.147], [0.158, 0.127, 0.130], [0.182, 0.102, 0.104], [0.200, 0.070, 0.071], [0.212, 0.036, 0.036], [0.216, 0.010, 0.010]];
      var hatG = loft(dense(hatKn, detail >= 1 ? 0.0075 : 0.02, 0.81), nh(64, 28), 0.2165, null, 2, function (th, y) { return 0.0016 * Math.cos(th * 34) * sm((0.18 - y) / 0.05) + 0.002 * wob(th, y, 5); });
      paint(hatG, function (x, y, z, c) { c.set(C.hat); });
      var foldG = ribBand(0.1465, 0.1500, 2, 0.092, 0.0130, 0.0270, 0, nh(64, 28), 2); paint(foldG, function (x, y, z, c) { c.set(C.hatFold || C.hat); });
      [hatG, foldG].forEach(function (g) { g.translate(0, 0, hz); g.rotateX(-0.24); g.translate(0, 0.004, 0.0); custom('cloth', g, head); });
      var HLb = [[-180, -0.42], [-150, -0.38], [-122, -0.16], [-106, 0.05], [-92, 0.14], [-78, 0.22], [-62, 0.56], [-40, 0.70], [40, 0.70], [62, 0.56], [78, 0.22], [92, 0.14], [106, 0.05], [122, -0.16], [150, -0.38], [180, -0.42]];
      var capB = hairCap(HLb, 0.007, nh(52, 26), nh(14, 8), 0.72); paint(capB, function (x, y, z, c) { c.copy(cHair).multiplyScalar(0.85); }); custom('hair', capB, head);
      // lugg under luekanten og tuster ved ørene og i nakken
      headLock([[-66, 0.72, 0.006], [-58, 0.60, 0.014], [-46, 0.53, 0.016], [-30, 0.51, 0.014]], 0.018, 0.0095, 0.08);
      headLock([[-40, 0.80, 0.006], [-32, 0.69, 0.016], [-16, 0.60, 0.019], [2, 0.575, 0.016]], 0.018, 0.0100, 0.08);
      headLock([[-10, 0.82, 0.006], [0, 0.71, 0.016], [15, 0.62, 0.019], [32, 0.59, 0.015]], 0.018, 0.0095, 0.08);
      headLock([[30, 0.80, 0.006], [38, 0.68, 0.015], [50, 0.58, 0.016], [62, 0.54, 0.012]], 0.017, 0.0090, 0.08);
      for (var tu = 0; tu < 15; tu++) {
        var ta = 84 + tu * 13.7, dn = tab(HLb, ta > 180 ? ta - 360 : ta), az2 = ta > 180 ? ta - 360 : ta, sgn = hash1(tu) - 0.5;
        headLock([[az2, dn + 0.34, 0.004], [az2 + sgn * 6, dn + 0.12, 0.011], [az2 + sgn * 14, dn - 0.10, 0.013], [az2 + sgn * 24, dn - 0.24, 0.017]], 0.0175, 0.0085, 0.08);
      }
      // dusk av garn: tett med små spisser
      var nT = detail >= 1 ? 170 : 60, cPom = new T.Color(C.pom);
      rigid('hair', dusk, [prt(at(ell(0.041, 0.040, 0.041, 14, 10), 0, 0.034, 0), C.pom, 0.85, 7)]);
      for (var tt = 0; tt < nT; tt++) {
        var yy2 = 1 - 2 * (tt + 0.5) / nT, rr2 = Math.sqrt(1 - yy2 * yy2), aa2 = tt * 2.39996, dn2 = new V3(Math.cos(aa2) * rr2, yy2, Math.sin(aa2) * rr2), ln = 0.045 + 0.007 * hash1(tt + 2);
        var P5 = [], N5 = [], up2 = Math.abs(dn2.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0);
        for (var k5 = 0; k5 < 4; k5++) { var r5 = lerp(0.022, ln, k5 / 3); P5.push(new V3(dn2.x * r5, 0.034 + dn2.y * r5 - 0.004 * (k5 / 3) * (k5 / 3), dn2.z * r5)); N5.push(up2); }
        rigid('hair', dusk, [prt(lockGeo(P5, N5, function (t) { return 0.0092 * (1 - 0.6 * t * t); }, function (t) { return 0.0105 * (1 - 0.6 * t * t); }, 5, 7), cPom.clone().multiplyScalar(0.88 + 0.16 * hash1(tt * 3.3)).getStyle())]);
      }
    }

    /* ---------- ryggsekk ---------- */
    if (pack) {
      rigid('cloth', pack, [
        prt(at(supEll(0.135, 0.165, 0.070, 3.0, ns(32, 12), ns(24, 8)), 0, -0.02, -0.075), C.pack, 1, 4, 0.13),
        prt(at(supEll(0.142, 0.046, 0.080, 2.8, ns(32, 12), ns(14, 6)), 0, 0.128, -0.078), C.packDark, 1, 4, 0.13),
        prt(at(supEll(0.098, 0.066, 0.032, 3.0, ns(28, 10), ns(16, 6)), 0, -0.088, -0.146), C.pack, 0.92, 4, 0.13),
        prt(at(look.capsule(0.0045, 0.13, 8, 2).rotateZ(Math.PI / 2), 0, -0.052, -0.172), '#e8b84a'),
        prt(at(look.rounded(0.022, 0.085, 0.010, 0.004, 2), -0.055, 0.075, -0.157), '#a8683a', 1, 5), prt(at(look.rounded(0.022, 0.085, 0.010, 0.004, 2), 0.055, 0.075, -0.157), '#a8683a', 1, 5),
        prt(at(G(new T.TorusGeometry(0.022, 0.006, 8, 16, Math.PI)), 0, 0.172, -0.075), C.packDark)
      ]);
    }

    /* ---------- ting i høyre hånd ---------- */
    var hr = arms[1].hand;
    // festet sitter i håndens origo; hver ting plasseres med sin grepsramme (H_ITEMS) hvert bilde
    var anchor = this._itemAnchor = J('tingFeste', hr, 0, 0, 0);
    this.holdItems = {};
    var it, ig;
    // kopp: hvit keramikk, kaffe, hank (glossy)
    it = new T.Group(); it.name = 'kopp';
    ig = look.merge([
      prt(lathe([[0, -0.0475], [0.03, -0.0475], [0.036, -0.044], [0.0385, -0.02], [0.04, 0.03], [0.04, 0.0475], [0.036, 0.0475], [0.035, 0.035], [0, 0.035]], ns(18, 10)), '#f4f1ea'),
      prt(at(G(new T.CylinderGeometry(0.0352, 0.0352, 0.002, ns(18, 10))), 0, 0.036, 0), '#4a2c18'),
      // D-formet hank, litt høyere enn rekvisitten på bordet: pek og lang får plass gjennom hullet (ART-hender §3)
      prt(at(G(new T.TorusGeometry(0.021, 0.0062, ns(8, 5), ns(16, 8), Math.PI * 1.2)).rotateZ(-Math.PI * 0.6).scale(1, 1.45, 1), 0.045, 0.002, 0), '#f4f1ea')
    ]);
    this._addItem(it, ig, mItemG, anchor, 'kopp');
    // brev: konvolutt med klaff og frimerke
    it = new T.Group(); it.name = 'brev';
    ig = look.merge([
      prt(look.rounded(0.16, 0.11, 0.006, 0.0025, 1), '#faf6ec'),
      prt(at(look.rounded(0.094, 0.0035, 0.0015, 0.001, 1).rotateZ(-0.6), -0.039, 0.027, 0.0035), '#d9d1bf'),
      prt(at(look.rounded(0.094, 0.0035, 0.0015, 0.001, 1).rotateZ(0.6), 0.039, 0.027, 0.0035), '#d9d1bf'),
      prt(at(look.rounded(0.024, 0.028, 0.0015, 0.001, 1), 0.058, 0.032, 0.0035), '#c8553d')
    ]);
    this._addItem(it, ig, mItemC, anchor, 'brev');
    // ball r 0,11 med to buede sømmer
    it = new T.Group(); it.name = 'ball';
    var seam1 = G(new T.TorusGeometry(0.1105, 0.0025, ns(4, 3), ns(32, 16)));
    var seam2 = G(new T.TorusGeometry(0.1105, 0.0025, ns(4, 3), ns(32, 16))); seam2.rotateY(Math.PI / 2); seam2.rotateX(0.5);
    ig = look.merge([prt(ell(0.11, 0.11, 0.11, ns(24, 12), ns(16, 8)), '#ece6d6'), prt(seam1.rotateX(0.35), '#b5a88d'), prt(seam2, '#b5a88d')]);
    this._addItem(it, ig, mItemC, anchor, 'ball');
    // telefon
    it = new T.Group(); it.name = 'telefon';
    ig = look.merge([prt(look.rounded(0.072, 0.145, 0.01, 0.006, 2), '#1a1c21')]);
    this._addItem(it, ig, mItemG, anchor, 'telefon');
    var scr = new T.Mesh(look.rounded(0.062, 0.128, 0.002, 0.0009, 1), mScreen);
    scr.position.set(0, 0, 0.0052); scr.castShadow = false; scr.receiveShadow = false;
    it.add(scr);

    /* ---------- sett sammen de dynamiske meshene ---------- */
    this._bones = boneList;
    this._nb = boneList.length;
    this._bm = new Float32Array(this._nb * 12);
    this._bn = new Float32Array(this._nb * 9);
    this._skins = [];
    var meshOrder = [['cloth', mCloth, true], ['skin', mSkin, true], ['hair', mHair, true], ['face', mFace, false], ['eye', mEye, false]];
    for (var mo = 0; mo < meshOrder.length; mo++) {
      var sk = this._assemble(buckets[meshOrder[mo][0]], meshOrder[mo][1], meshOrder[mo][0]);
      if (!sk) continue;
      sg.add(sk.mesh);
      var detailMesh = meshOrder[mo][0] === 'face' || meshOrder[mo][0] === 'eye';
      sk.mesh.castShadow = !detailMesh; sk.mesh.receiveShadow = true;
      // skyggekartet tegnes innfelt: ingen flekkete selvskygge i ansikt og på ermer (AD r2 pkt. 4, 6, 8)
      if (!detailMesh && look.shadowInset) look.shadowInset(sk.mesh, { skin: 0.016, hair: 0.012, cloth: 0.010 }[meshOrder[mo][0]] || 0.01);
      // figurene står foran verden: tegnes tidlig så det de dekker avvises i dybdetesten (fyllrate)
      if (!detailMesh) sk.mesh.renderOrder = -14;
      if (meshOrder[mo][2] && look.outline) look.outline(sk.mesh, { fadeWith: sk.mesh.material });
      this._skins.push(sk);
    }
    this._mouthSkin = null;
    for (var si = 0; si < this._skins.length; si++) if (this._skins[si].name === 'skin') this._mouthSkin = this._skins[si];

    /* ---------- hender: ett glatt loft-mesh per hånd og detaljnivå (bare det aktive vises) ---------- */
    var cSkinH = new T.Color(C.skin), cNail = new T.Color(C.skin).lerp(new T.Color('#f6d6c4'), 0.35), cPalm = new T.Color(C.skin).lerp(new T.Color(C.blush), 0.18);
    this._hands = [];
    this._hnMax = 0;
    for (ai = 0; ai < 2; ai++) {
      var hh = { ai: ai, s: arms[ai].s, kin: new HandKin(), q: new Float64Array(H_NP), lods: [], lod: 1, mir: arms[ai].s > 0 ? -1 : 1 };
      for (var lv = 0; lv < 3; lv++) {
        var tp = handTopo(lv);
        this._hnMax = Math.max(this._hnMax, tp.nv);
        var hgeo = new T.BufferGeometry();
        var hpa = new T.BufferAttribute(new Float32Array(tp.nv * 3), 3), hna = new T.BufferAttribute(new Float32Array(tp.nv * 3), 3);
        hpa.setUsage(T.DynamicDrawUsage); hna.setUsage(T.DynamicDrawUsage);
        hgeo.setAttribute('position', hpa); hgeo.setAttribute('normal', hna);
        // farge: hud, håndflata litt varmere, svakt lysere negleflate på ytterleddene (bare LOD0)
        hh.kin.pose(H_RAD.hvile);
        var restP = new Float64Array(tp.nv * 3), restN = new Float64Array(tp.nv * 3);
        handEval(hh.kin, tp, restP, restN);
        var hcol = new Float32Array(tp.nv * 3);
        for (var vi = 0; vi < tp.nv; vi++) {
          var nx0 = restN[vi * 3];
          _c.copy(cSkinH);
          if (nx0 > 0.25) _c.lerp(cPalm, sm((nx0 - 0.25) / 0.5));
          hcol[vi * 3] = _c.r; hcol[vi * 3 + 1] = _c.g; hcol[vi * 3 + 2] = _c.b;
        }
        if (lv === 0) {
          for (var gi2 = 1; gi2 < tp.grids.length; gi2++) {
            var GG = tp.grids[gi2], lenD = GG.d === 0 ? H_TH.seg[0] + H_TH.seg[1] : H_FING[GG.d - 1].len * (H_SEG[0] + H_SEG[1]);
            for (var ri = 0; ri < GG.nr; ri++) {
              var sN = (GG.s[ri] - lenD) / (GG.poleS - lenD);
              if (sN < 0.25 || sN > 0.93) continue;
              for (var rj = 0; rj < GG.R; rj++) {
                var pxn = GG.prof.px[rj], pzn = GG.prof.pz[rj];
                var nw = sm((-pxn - 0.45) / 0.35) * sm((0.78 - Math.abs(pzn)) / 0.2) * sm((sN - 0.25) / 0.15) * sm((0.93 - sN) / 0.1);
                var vk = (GG.start + ri * GG.R + rj) * 3;
                _c.setRGB(hcol[vk], hcol[vk + 1], hcol[vk + 2]).lerp(cNail, nw);
                hcol[vk] = _c.r; hcol[vk + 1] = _c.g; hcol[vk + 2] = _c.b;
              }
            }
          }
        }
        hgeo.setAttribute('color', new T.BufferAttribute(hcol, 3));
        hgeo.setAttribute('aFilm', new T.BufferAttribute(new Float32Array(tp.nv * 4), 4));
        var hix = tp.idx;
        if (hh.mir < 0) { hix = hix.slice(); for (var t3 = 0; t3 < hix.length; t3 += 3) { var sw = hix[t3 + 1]; hix[t3 + 1] = hix[t3 + 2]; hix[t3 + 2] = sw; } }
        hgeo.setIndex(new T.BufferAttribute(tp.nv > 65535 ? new Uint32Array(hix) : new Uint16Array(hix), 1));
        hgeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0.85, 0), 1.45);
        hgeo.boundingBox = new T.Box3(new T.Vector3(-1.2, -0.2, -1.2), new T.Vector3(1.2, 2.0, 1.2));
        look.geo(hgeo);
        var hm = new T.Mesh(hgeo, mSkin);
        hm.name = 'figur-' + this.kind + '-haand' + ai + '-lod' + lv;
        hm.castShadow = true; hm.receiveShadow = true; hm.renderOrder = -14;
        hm.visible = lv === hh.lod;
        if (look.shadowInset) look.shadowInset(hm, 0.004);
        sg.add(hm);
        if (look.outline) look.outline(hm, { fadeWith: mSkin });
        hh.lods.push({ mesh: hm, geo: hgeo, topo: tp, P: hpa.array, N: hna.array, pa: hpa, na: hna });
      }
      this._hands.push(hh);
    }
    this._HP = new Float64Array(this._hnMax * 3);
    this._HN = new Float64Array(this._hnMax * 3);
    this._lodK = detail >= 1 ? 1 : 2;          // «lav»: høyere terskel for LOD1, og aldri LOD0 (bildetid i programvare-WebGL)
    this._lodMin = detail >= 1 ? 0 : 1;

    // kontaktskygge (synlig bare uten skyggekart – styres av look)
    this.blob = look.blob ? look.blob(root, 0.3, { stretch: 1.05, strength: 0.42, fadeWith: mCloth }) : null;

    /* ---------- tilstand (gjenbrukes – ingen allokering i update) ---------- */
    this._layer = 0; this._opacity = 1;
    this._v = new V3(); this._v2 = new V3(); this._v3 = new V3(); this._v4 = new V3(); this._v5 = new V3();
    this._q = new T.Quaternion(); this._q2 = new T.Quaternion(); this._q3 = new T.Quaternion(); this._q4 = new T.Quaternion();
    this._e = new T.Euler(); this._m = new T.Matrix4(); this._m2 = new T.Matrix4(); this._m3 = new T.Matrix3();
    this._sgInv = new T.Matrix4();
    this._basis = new T.Matrix4();
    this._ax = new V3(); this._ay = new V3(); this._az = new V3();
    this._Y = new V3(0, 1, 0);
    this._foot = [{ x: 0, y: 0, z: 0, p: 0, yaw: 0, load: 1, ax: 0, ay: 0, az: 0 }, { x: 0, y: 0, z: 0, p: 0, yaw: 0, load: 1, ax: 0, ay: 0, az: 0 }];
    this._g = { z: 0, y: 0, p: 0 };
    this._dmp = { ok: false, yaw: 0, pitch: 0, cyaw: 0, hx: 0, hxv: 0, hz: 0, hzv: 0, dx: 0, dxv: 0, dz: 0, dzv: 0, al: 0, alv: 0, ar: 0, arv: 0, gaze: 0, blinkT: -99 };
    this._hold = null;
    for (var nm in this.holdItems) this.holdItems[nm].visible = false;

    // nøytral startpositur
    this.update({ pos: [0, 0, 0], rotY: 0, P: POSES.staa, M: MOODS.noytral, walk: 0, run: 0, phase: 0, vis: 1, hidden: false, hold: null, speak: 0, lookPt: null, lookW: 0 }, { time: 0 });
  }

  /* Legg en ting i hånda (sammenslått mesh) */
  Figure.prototype._addItem = function (grp, geo, mat, anchor, name) {
    var m = new this.T.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    grp.add(m);
    anchor.add(grp);
    if (this.look.outline) this.look.outline(m, { fadeWith: mat });
    this.holdItems[name] = grp;
  };

  /* Slå sammen leddenes geometri til ett dynamisk mesh (hjørner tilordnet ledd). */
  Figure.prototype._assemble = function (list, mat, name) {
    var T = this.T, i, j, nv = 0, ni = 0;
    if (!list.length) return null;
    for (i = 0; i < list.length; i++) {
      var g = list[i].geo;
      nv += g.attributes.position.count;
      ni += g.index ? g.index.count : g.attributes.position.count;
    }
    var rp = new Float32Array(nv * 3), rn = new Float32Array(nv * 3), col = new Float32Array(nv * 3), film = new Float32Array(nv * 4);
    var vb = new Uint8Array(nv);
    var idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    var vo = 0, io = 0, starts = [], blends = [];
    for (i = 0; i < list.length; i++) {
      var e = list[i], geo = e.geo, p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color, cnt = p.count;
      starts.push(vo);
      for (j = 0; j < cnt; j++) {
        var o = (vo + j) * 3;
        rp[o] = p.getX(j); rp[o + 1] = p.getY(j); rp[o + 2] = p.getZ(j);
        if (n) { rn[o] = n.getX(j); rn[o + 1] = n.getY(j); rn[o + 2] = n.getZ(j); } else { rn[o + 1] = 1; }
        if (c) { col[o] = c.getX(j); col[o + 1] = c.getY(j); col[o + 2] = c.getZ(j); } else { col[o] = col[o + 1] = col[o + 2] = 1; }
        vb[vo + j] = e.vb ? e.vb[j] : e.bone;
      }
      film.set(geo.attributes.aFilm.array, vo * 4);
      if (e.bl) for (j = 0; j < e.bl.length; j += 6) blends.push(e.bl[j] + vo, e.bl[j + 1], e.bl[j + 2], e.bl[j + 3], e.bl[j + 4], e.bl[j + 5]);
      if (geo.index) { var gi = geo.index; for (j = 0; j < gi.count; j++) idx[io++] = gi.getX(j) + vo; }
      else { for (j = 0; j < cnt; j++) idx[io++] = j + vo; }
      e.start = vo; e.count = cnt;
      vo += cnt;
    }
    var out = new T.BufferGeometry();
    var pa = new T.BufferAttribute(new Float32Array(nv * 3), 3), na = new T.BufferAttribute(new Float32Array(nv * 3), 3);
    pa.setUsage(T.DynamicDrawUsage); na.setUsage(T.DynamicDrawUsage);
    out.setAttribute('position', pa); out.setAttribute('normal', na);
    out.setAttribute('color', new T.BufferAttribute(col, 3));
    out.setAttribute('aFilm', new T.BufferAttribute(film, 4));
    out.setIndex(new T.BufferAttribute(idx, 1));
    out.boundingSphere = new T.Sphere(new T.Vector3(0, 0.85, 0), 1.45);
    out.boundingBox = new T.Box3(new T.Vector3(-1.2, -0.2, -1.2), new T.Vector3(1.2, 2.0, 1.2));
    this.look.geo(out);
    var mesh = new T.Mesh(out, mat);
    mesh.name = 'figur-' + this.kind + '-' + name;
    return { name: name, mesh: mesh, geo: out, rp: rp, rn: rn, vb: vb, pos: pa.array, nor: na.array, pa: pa, na: na, nv: nv, tris: ni / 3, list: list,
      blend: blends.length ? new Float32Array(blends) : null };
  };

  /* ---------------- opasitet og lag ---------------- */
  Figure.prototype.setOpacity = function (op) {
    if (Math.abs(op - this._opacity) < 0.002) return;
    this._opacity = op;
    if (this.look.setOpacity) this.look.setOpacity(this.mats, op);
    else for (var i = 0; i < this.mats.length; i++) { var m = this.mats[i]; m.opacity = op; m.transparent = op < 0.995; m.depthWrite = op > 0.5; }
  };
  Figure.prototype.setLayer = function (layer) {
    if (layer === this._layer) return;
    this._layer = layer;
    this.root.traverse(function (o) { o.layers.set(layer); });
  };
  Figure.prototype.eyeWorld = function (out) {
    this.head.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(this.head.matrixWorld);
  };
  Figure.prototype.dispose = function () {
    if (this.root.parent) this.root.parent.remove(this.root);
  };

  /* ---------------- gangsyklus for én fot ---------------- */
  /* u: 0–1 (0 = hælisett), f: standandel, L: fotens vandring i standfasen, H: løft,
   * ps: fotvinkel ved isett (+ = tå opp), po: tåfraspark (rad, positiv verdi). */
  function footCycle(u, f, L, H, ps, po, out) {
    if (u < f) {
      var s = u / f;
      out.z = L / 2 - s * L;
      out.y = 0;
      out.p = s < 0.16 ? ps * (1 - sm(s / 0.16)) : (s > 0.58 ? -po * sm((s - 0.58) / 0.42) : 0);
    } else {
      var q = (u - f) / (1 - f), q2 = q * q, q3 = q2 * q;
      var m = -L * (1 - f) / f;
      out.z = (2 * q3 - 3 * q2 + 1) * (-L / 2) + (q3 - 2 * q2 + q) * m + (-2 * q3 + 3 * q2) * (L / 2) + (q3 - q2) * m;
      out.y = H * Math.pow(Math.sin(Math.PI * Math.pow(q, 0.8)), 1.1);
      out.p = lerp(-po, ps, sm(q * 1.1));
    }
    return out;
  }

  /* =====================================================================
   * 4. update(a, ctx) – hele tilstanden kommer inn hvert bilde
   * ===================================================================== */
  Figure.prototype.update = function (a, ctx) {
    ctx = ctx || NO_CTX;
    var root = this.root;
    var vis = num(a.vis, 1);
    root.visible = vis > 0.01;
    this.setOpacity(clamp(vis, 0, 1));
    this.setLayer(a.hidden ? 2 : 0);
    if (!root.visible) return;

    var time = num(ctx.time, 0), dt = num(ctx.dt, 0), idle = clamp(num(ctx.idle, 0), 0, 1);
    var blinkOn = !!ctx.blink, snap = ctx.snap !== false;
    var K = this.K, P = a.P || POSES.staa, M = a.M || MOODS.noytral;
    if (snap || dt > 0.2) this._resetDamp();
    var W = clamp(num(a.walk, 0), 0, 1), R = clamp(num(a.run, 0), 0, 1), ph = num(a.phase, 0);
    var turn = clamp(num(a.turn, 0), -1, 1), aturn = Math.abs(turn);
    var pos = a.pos || ZERO3;

    root.position.set(pos[0], pos[1] || 0, pos[2]);
    root.rotation.y = num(a.rotY, 0) * DEG;

    /* ---- pose-verdier ---- */
    var hip = P.hip, hipZ = P.hipZ, lean = P.lean;
    var sit = clamp(num(P.sit, P.hip < 0.75 ? 1 : 0), 0, 1), stand = 1 - sit;
    var footX = num(P.footX, 0), toeOut = num(P.toeOut, 0.08), footPitch = num(P.footPitch, 0), kneeOut = num(P.kneeOut, 0);
    var spineK = num(P.spine, 0), headTilt = num(P.headTilt, 0), chestYawP = num(P.chestYaw, 0);

    /* ---- gangvekter ---- */
    // a.gait (valgfri): motorens gangplan med føttene i verdenskoordinater (låst i standfasen)
    var gt = (a.gait && num(a.gait.w, 0) > 0.001 && a.gait.f0 && a.gait.f1) ? a.gait : null;
    var gw = gt ? clamp(num(gt.w, 0), 0, 1) : 0;
    if (gt) { ph = num(gt.ph, ph); aturn *= (1 - gw); turn *= (1 - gw); }
    var mov = clamp(W + R, 0, 1);
    var g = gt ? clamp(num(gt.g, 0), 0, 1) : sm((mov - 0.05) / 0.3);    // utslag
    var rf = gt ? clamp(num(gt.rf, 0), 0, 1) : ((W + R) > 1e-4 ? R / (W + R) : 0);   // løpsandel
    var stride = R > 0.001 ? STRIDE.run : STRIDE.walk;
    var f = lerp(0.6, 0.35, rf), Hl = lerp(0.07, 0.16, rf);
    var ps = lerp(0.26, -0.06, rf), po = lerp(0.44, 0.55, rf);
    var L = f * stride * (1 - aturn);
    var bias = lerp(0.03, 0.1, rf);
    var tripPh = num(a.rotY, 0) / 40 * Math.PI;
    var ant = sm(W / 0.15) * (1 - sm((W - 0.15) / 0.3)) * (1 - R);   // foregripelse ved gangstart

    /* ---- idle ---- */
    var br = Math.sin(TAU * time / K.breath), brU = 0.5 + 0.5 * br;
    var sw = K.sway;
    var swayA = (0.6 * Math.sin(TAU * time / sw[0] + sw[2]) + 0.4 * Math.sin(TAU * time / sw[1] + sw[3]));
    var swayLag = (0.6 * Math.sin(TAU * (time - 0.3) / sw[0] + sw[2]) + 0.4 * Math.sin(TAU * (time - 0.3) / sw[1] + sw[3]));
    var idleStand = idle * stand * (1 - g);

    /* ---- hofte ---- */
    var uL = frac(ph / TAU);
    // gange: hofta senkes jevnt litt (så strakte bein i dobbeltstand ikke trekker den brått ned) og vugger ±0,6 cm
    // (AD r2 pkt. 2: hofta varierer høyst ca. 4 cm i rolig gange)
    var bobW = -0.024 - 0.006 * Math.cos(2 * (ph - 0.05 * TAU));
    // løp (AD r2 pkt. 3): per halvsyklus står én fot (andel FS) og så svever figuren. Hofta synker litt i
    // nedtrykket midt i standen og løftes ca. 4 cm i svevet. Fot 0 setter ned ved fase 0, fot 1 ved π.
    var u2 = frac(2 * ph / TAU), FS = 0.42;
    var bobR = u2 < FS ? -0.016 * Math.sin(Math.PI * u2 / FS) : 0.026 * Math.sin(Math.PI * (u2 - FS) / (1 - FS));
    var bob = g * lerp(bobW, bobR, rf) - 0.015 * ant;
    var swayX = g * lerp(0.015, 0.008, rf) * Math.cos(ph - 0.3 * TAU) + idleStand * 0.008 * swayA;
    swayX += 0.012 * ant;
    var hYaw = -g * lerp(6, 8, rf) * DEG * Math.cos(ph);
    var hRoll = g * 3 * DEG * Math.cos(ph - 0.3 * TAU) + idleStand * 1.5 * DEG * swayA;
    var runLean = g * rf * 0.19;                                  // ca. 11° foroverlent i løp
    var hips = this.hips;
    hips.position.set(swayX, hip + bob, hipZ);
    hips.rotation.set(0, hYaw, hRoll);

    /* ---- føtter: planlagt mål i sg-rom ---- */
    var feet = this._foot, gc = this._g;
    for (var li = 0; li < 2; li++) {
      var s = li === 0 ? 1 : -1;
      var th = li === 0 ? P.thighL : P.thighR, kn = li === 0 ? P.kneeL : P.kneeR;
      // FK-ankel fra posen (uten idle/gange)
      var fx = 0.088 * s + footX * s;
      var fz = hipZ - 0.42 * Math.sin(th) - 0.41 * Math.sin(th + kn);
      var u = li === 0 ? uL : frac(uL + 0.5);
      var ft = feet[li];
      var gp = gt ? (1 - gw) : 1;                  // reservesyklusens vekt
      footCycle(u, f, L, Hl, ps, po, gc);
      ft.x = lerp(fx, lerp(fx, 0.08 * s, 0.5), g * gp);
      ft.z = fz + g * gp * (gc.z + bias);
      ft.y = g * gp * gc.y;
      ft.p = g * gp * gc.p - footPitch * (1 - g);
      ft.yaw = s * lerp(toeOut, 0.06, g * gp);
      ft.load = u < f ? 1 : Math.max(1 - sm((u - f) / (1 - f) / 0.18), sm(((u - f) / (1 - f) - 0.82) / 0.18));
      if (aturn > 0.001) {
        var tp = Math.sin(tripPh + (li === 0 ? 0 : Math.PI));
        ft.y += aturn * 0.05 * Math.max(0, tp);
        ft.p += aturn * 0.2 * Math.max(0, tp);
        if (tp > 0) ft.load = Math.min(ft.load, 1 - sm(tp / 0.3));
      }
      if (gt) {
        // verdenskoordinater → figurens sg-rom (rota er allerede plassert)
        var GF = li === 0 ? gt.f0 : gt.f1;
        var ry0 = root.rotation.y, cr = Math.cos(ry0), sr = Math.sin(ry0), Sk = this.S;
        var dxw = num(GF.x, pos[0]) - pos[0], dzw = num(GF.z, pos[2]) - pos[2];
        var gx = (cr * dxw - sr * dzw) / Sk, gz = (sr * dxw + cr * dzw) / Sk, gy = num(GF.y, 0) / Sk;
        var poG = lerp(0.3, 0.42, rf) * g, psG = lerp(0.22, 0.05, rf) * g, gpch;
        var q = num(GF.q, -1), st = num(GF.st, -1);
        if (q < 0) gpch = st >= 0 ? -poG * sm((st - 0.6) / 0.4) : 0;
        else gpch = -poG * (1 - sm(q / 0.4)) + psG * sm((q - 0.4) / 0.35) * (1 - sm((q - 0.85) / 0.15));
        var gyaw = wrapPi(num(GF.yaw, ry0) - ry0) + s * 0.06;
        ft.x = lerp(ft.x, gx, gw); ft.z = lerp(ft.z, gz, gw); ft.y = lerp(ft.y, gy, gw);
        ft.p = lerp(ft.p, gpch, gw); ft.yaw = ft.yaw + wrapPi(gyaw - ft.yaw) * gw;
        var gl = q < 0 ? 1 : Math.max(1 - sm(q / 0.18), sm((q - 0.82) / 0.18));
        ft.load = lerp(ft.load, gl, gw);
      }
    }

    /* ---- rekkevidde: senk hofta akkurat nok til at føtter med vekt når bakken ---- */
    hips.updateMatrix();
    var drop = 0;
    for (li = 0; li < 2; li++) {
      var Fl = feet[li];
      this._ankleOf(Fl);
      v = this._v.set(this.legs[li].s * 0.088, -0.03, 0).applyMatrix4(hips.matrix);
      var hx2 = Fl.ax - v.x, hz2 = Fl.az - v.z, hor2 = hx2 * hx2 + hz2 * hz2, Lr = 0.8288;
      var need = v.y - Fl.ay - Math.sqrt(Math.max(0, Lr * Lr - hor2));
      // bare føtter som faktisk bærer (eller er like ved bakken) kan trekke hofta ned
      drop = Math.max(drop, (need - 0.003) * Fl.load * (1 - sm(Fl.y / 0.035)));
    }
    drop = clamp(drop, 0, 0.12);
    if (drop > 0) { hips.position.y -= drop; hips.updateMatrix(); }

    /* ---- rygg, bryst og låst hodepivot ---- */
    var leanTot = lean + runLean;
    var headBob = -bob * lerp(0.35, 0.5, rf) * g - bob * (1 - g);    // hodet stabilt i gange
    var hY = hip + 0.66 * Math.cos(leanTot) + bob + headBob + idle * 0.0015 * brU - drop * (1 - 0.45 * g);
    var hZ = hipZ + 0.66 * Math.sin(leanTot) + 0.005 * Math.cos(leanTot);
    var hX = swayX * 0.25;
    var spineYaw = -hYaw * 0.5, chestYawW = g * 5 * DEG * Math.cos(ph) * (1 - rf * 0.3);
    var chestYawRel = chestYawW - hYaw - spineYaw + chestYawP;
    var spRoll = -hRoll * 0.7, chRoll = -hRoll * 0.5;
    var spine = this.spine, chest = this.chest;
    var _q = this._q, _q2 = this._q2, _e = this._e, v = this._v, v2 = this._v2;
    spine.rotation.set(0.4 * leanTot + spineK, spineYaw, spRoll);
    // brystets rotasjon relativt til magen (før blikkdreiing)
    var chestPitch = 0.6 * leanTot - spineK * 0.6;
    this._placeChest(hX, hY, hZ, chestPitch, chestYawRel, chRoll);

    /* ---- pust ---- */
    var chestShape = chest.children[0];
    chestShape.scale.set(1, 1, 1 + 0.012 * idle * brU);
    chestShape.position.y = 0.002 * idle * brU;

    /* ---- blikk ---- */
    var lookW = clamp(num(a.lookW, 0), 0, 1);
    var tYaw = 0, tPitch = 0;
    if (a.lookPt && lookW > 0.001) {
      chest.updateWorldMatrix(true, false);
      this._m.copy(chest.matrixWorld).invert();
      v.set(a.lookPt[0], a.lookPt[1], a.lookPt[2]).applyMatrix4(this._m).sub(this.headLocal);
      tYaw = Math.atan2(v.x, v.z);
      tPitch = Math.atan2(v.y, Math.sqrt(v.x * v.x + v.z * v.z));
    }
    // fordeling: bryst (15 % av yaw over 30°) → hode (65 %) → øyne (resten)
    var ay = Math.abs(tYaw);
    var cy = (tYaw < 0 ? -1 : 1) * Math.min(12 * DEG, 0.15 * ay) * sm((ay - 0.45) / 0.3) * stand * lookW;
    var eyY = clamp(0.35 * tYaw, -28 * DEG, 28 * DEG);
    var hyaw = clamp(tYaw - eyY, -1.25, 1.25);
    eyY = clamp(tYaw - hyaw, -28 * DEG, 28 * DEG);
    var eyP = clamp(0.35 * tPitch, -18 * DEG, 18 * DEG);
    var hpitch = clamp(tPitch - eyP, -0.62, 0.62);
    eyP = clamp(tPitch - hpitch, -18 * DEG, 18 * DEG);
    hyaw *= lookW; hpitch *= lookW; eyY *= lookW; eyP *= lookW;
    if (cy !== 0) this._placeChest(hX, hY, hZ, chestPitch, chestYawRel + cy, chRoll);

    /* ---- tale ---- */
    var speak = clamp(num(a.speak, 0), 0, 1);
    var syl = 0, browPulse = 0;
    if (speak > 0.01) {
      var sv = Math.sin(TAU * 5.1 * time) + 0.7 * Math.sin(TAU * 7.7 * time + 1.3) + 0.5 * Math.sin(TAU * 11.3 * time + 2.1);
      syl = clamp((sv - 0.25) / 1.2, 0, 1);
      browPulse = Math.pow(Math.max(0, Math.sin(TAU * 0.9 * time + 0.7)), 6);
    }

    /* ---- hode ---- */
    var head = this.head;
    var hdDrift = idle * (1 * DEG) * Math.sin(TAU * time / 6.7 + 0.4);
    var hdDriftY = idle * (1 * DEG) * Math.sin(TAU * time / 8.3 + 1.9);
    var nod = g * 1.5 * DEG * Math.cos(2 * ph) * (1 - rf) + speak * syl * 0.8 * DEG - runLean * 0.7;
    var headDown = num(M.headDown, 0) + headTilt;
    var turnLead = turn * 13 * DEG;                       // hodet leder i dreieretningen
    head.rotation.set(-hpitch + headDown + nod + hdDrift, hyaw - cy + hdDriftY + turnLead, 0);

    // nakke: strekkes fra brystet til hodets feste
    this._updateNeck();

    /* ---- armer ---- */
    var holdName = a.hold && this.holdItems[a.hold] ? a.hold : null;
    var cosP = Math.cos(ph);
    var armAmp = g * lerp(0.34, 0.5, rf);
    var armIdle = idleStand * 1.5 * DEG * swayLag;
    var dm = this._dmp;
    for (var ai = 0; ai < 2; ai++) {
      var A = this.arms[ai], as = A.s;
      var base = ai === 0 ? P.armL : P.armR, out = ai === 0 ? P.outL : P.outR, elb = ai === 0 ? P.elbowL : P.elbowR;
      // venstre arm fram når høyre bein er fram. sA: +1 = armen helt bak, −1 = helt fram.
      var sA = as * cosP;
      var fwd = Math.max(0, -sA);
      // løp: overarmen svinger langt bak (hånda ved hofta) og fram til ca. 35°, albuen ca. 90° (mer bøyd foran)
      var runArm = 0.7 * sA + 0.16 * sA * Math.abs(sA) - 0.06;
      var swing = g * lerp(0.34 * sA, runArm, rf);
      var gElb = lerp(-0.26 - 0.35 * fwd, -1.42 - 0.26 * (-sA), rf);
      var armX = base * (1 - g * rf) + swing + armIdle * as + (ai === 0 ? dm.al : dm.ar);
      var elX = lerp(elb, Math.min(elb, gElb), g);
      var hand = num(ai === 0 ? P.handL : P.handR, 0.15);
      hand = lerp(hand, lerp(0.15, 0.5, rf), g);
      var point = ai === 1 ? num(P.pointR, 0) : 0;
      var wrist = num(ai === 0 ? P.wristL : P.wristR, 0);
      var roll = 0;
      A.sh.position.y = 0.172 + 0.0015 * idle * brU;
      A.sh.rotation.set(armX, -as * num(ai === 0 ? P.twistL : P.twistR, 0), as * (out + g * 0.03));
      A.el.rotation.set(elX, 0, 0);
      A.hand.rotation.set(wrist, roll, 0);
      // håndform: skalar (åpen … hvile … knyttet), pekefinger, svak pustekrøll (±2°, 0,25 Hz)
      var hq = this._hands[ai].q;
      handScalar(hq, hand);
      if (point > 0.001) poseLerp(hq, hq, H_RAD.peke, point);
      if (idle > 0) {
        var bcurl = idle * 2 * DEG * Math.sin(TAU * 0.25 * time + ai * 1.7);
        for (var fi = 0; fi < 4; fi++) { hq[fi * 4] += bcurl * (0.6 + 0.25 * fi); hq[fi * 4 + 1] += bcurl; }
      }
    }
    // høyre hånd holder en ting: arm, håndledd og fingre blandes inn med grepsvekta (a.holdW)
    var holdW = holdName ? clamp(num(a.holdW, 1), 0, 1) : 0;
    if (holdName) this._holdArm(a, holdName, holdW, g, cosP, P);

    /* ---- bein (to-ledds IK) ---- */
    hips.updateMatrix();
    for (li = 0; li < 2; li++) this._legIK(this.legs[li], feet[li], kneeOut);

    /* ---- ansikt ---- */
    this._face(a, M, time, idle, blinkOn, eyY, eyP, speak, syl, browPulse, dm);

    /* ---- sekundærbevegelse ---- */
    var headDownW = leanTot + headDown - hpitch;         // grov hodehelning i verden (+ = ned)
    this._secondary(ph, g, rf, idle, time, headDownW, dt, snap, a, hyaw, hpitch);

    /* ---- verdensmatriser, ting i hånda og stiv flytting av hjørner ---- */
    root.updateMatrixWorld(true);
    this._placeItem(holdName, holdW, a);
    this._skin();
    this._skinHands();
  };

  Figure.prototype._resetDamp = function () {
    var dm = this._dmp;
    dm.hx = dm.hxv = dm.hz = dm.hzv = dm.dx = dm.dxv = dm.dz = dm.dzv = dm.al = dm.alv = dm.ar = dm.arv = 0;
    dm.blinkT = -99;
  };

  /* Plasser brystet slik at hodepivoten havner nøyaktig i (hX, hY, hZ) i sg-rom. */
  Figure.prototype._placeChest = function (hX, hY, hZ, pitch, yaw, roll) {
    var hips = this.hips, spine = this.spine, chest = this.chest, v = this._v2, q = this._q2;
    // D = hofte⁻¹ · H
    hips.updateMatrix();
    v.set(hX, hY, hZ);
    this._m2.copy(hips.matrix).invert();
    v.applyMatrix4(this._m2);
    // − magens posisjon, inn i magens rom
    v.sub(spine.position);
    q.setFromEuler(spine.rotation).invert();
    v.applyQuaternion(q);
    // − brystets rotasjon · hodets lokale posisjon
    chest.rotation.set(pitch, yaw, roll);
    q.setFromEuler(chest.rotation);
    this._v3.copy(this.headLocal).applyQuaternion(q);
    v.sub(this._v3);
    chest.position.copy(v);
  };

  Figure.prototype._updateNeck = function () {
    var head = this.head, neck = this.neck, v = this._v4, q = this._q2;
    // festepunkt i hodet (under skallet) → brystets rom
    v.set(0, -0.070, -0.026);
    q.setFromEuler(head.rotation);
    v.applyQuaternion(q).add(head.position).sub(this.neckBase);
    var len = v.length();
    v.multiplyScalar(1 / (len || 1));
    neck.quaternion.setFromUnitVectors(this._Y, v);
    neck.scale.set(1, len, 1);
  };

  /* ---------------- hender: grep, rekkevidde, plassering, hjørner og detaljnivå ---------------- */
  /* Holdestilling per ting: [overarm X, albue, håndledd X, håndledd-rull] (før loddrett-korreksjonen). */
  var HOLD_ARM = { kopp: [-0.6, -1.52, 0.2, -0.25], ball: [-0.75, -0.55, 0.25, 1.3], brev: [-0.42, -1.22, 0, 0], telefon: [-0.42, -1.22, 0, 0] };
  var H_GRAB = 0.55, H_LIFT = 0.62;   // grepsvekt: festes ved H_GRAB (ligger stille til H_LIFT), løftes etterpå

  Figure.prototype._hs = null;
  Figure.prototype._holdState = function () {
    if (this._hs) return this._hs;
    var T = this.T;
    var st = this._hs = { q0s: new T.Quaternion(), q1s: new T.Quaternion(), q2s: new T.Quaternion(), q0h: new T.Quaternion(), q1h: new T.Quaternion(), q2h: new T.Quaternion(),
      e0: 0, e1: 0, e2: 0, qg: {}, v: new T.Vector3(), v2: new T.Vector3(), pole: new T.Vector3(), qa: new T.Quaternion(), qb: new T.Quaternion(), qc: new T.Quaternion(),
      m: new T.Matrix4(), m2: new T.Matrix4(), pi: new T.Vector3(), qi: new T.Quaternion(), src: false, scl: new T.Vector3(1, 1, 1),
      ik: { s: new T.Vector3(), d: new T.Vector3(), p: new T.Vector3(), e: new T.Vector3(), t: new T.Vector3(), f: new T.Vector3(), x: new T.Vector3(), y: new T.Vector3(), z: new T.Vector3(), m: new T.Matrix4(), q: new T.Quaternion(), q2: new T.Quaternion() } };
    for (var k in H_ITEMS) {
      var I = H_ITEMS[k];
      st.m.makeBasis(st.v.fromArray(I.x), st.v2.fromArray(I.y), st.pole.fromArray(I.z));
      st.qg[k] = new T.Quaternion().setFromRotationMatrix(st.m);
    }
    return st;
  };

  /* Høyre arm og hånd når figuren holder `name` med grepsvekt w (0–1).
     w = 1: holdestillingen (S2). 0 < w < 1 med kilde (a.holdFrom: tingen står i verden): armen strekker seg
     til tingen (S1, IK), fingrene åpner seg og lukker seg så om den med forskyvning (pek først), tingen festes,
     og armen løfter den til S2. Uten kilde blandes armen rett mot S2 og tingen vokser fram i hånda. */
  Figure.prototype._holdArm = function (a, name, w, g, cosP, P) {
    var A = this.arms[1], as = A.s, IT = H_ITEMS[name], st = this._holdState(), HA = HOLD_ARM[name] || HOLD_ARM.brev;
    var src = !!(a.holdFrom && a.holdFrom.pos && w < 1);
    st.src = src;
    st.q0s.copy(A.sh.quaternion); st.e0 = A.el.rotation.x; st.q0h.copy(A.hand.quaternion);
    // S2: holdestillingen
    A.sh.rotation.set(HA[0] + 0.035 * cosP * g, 0, as * (num(P.outR, 0.1) + g * 0.03));
    A.el.rotation.set(HA[1], 0, 0);
    A.hand.rotation.set(HA[2], HA[3], 0);
    this.root.updateMatrixWorld(true);
    var qg = st.qg[name];
    if (IT.upright > 0) {
      // håndleddet holder tingen loddrett: tingens x-akse (mot hanken) projiseres i figurens vannplan
      A.hand.getWorldQuaternion(st.qa);
      st.qb.copy(st.qa).multiply(qg);                       // tingen i verden
      this.root.getWorldQuaternion(st.qc);
      st.v.set(1, 0, 0).applyQuaternion(st.qb).applyQuaternion(st.qi.copy(st.qc).invert());
      st.qb.setFromAxisAngle(this._Y, Math.atan2(-st.v.z, st.v.x));
      st.qc.multiply(st.qb);                                // ønsket tingrotasjon (loddrett)
      st.qc.multiply(st.qi.copy(qg).invert());              // → ønsket hånd i verden
      st.qa.slerp(st.qc, IT.upright);
      A.el.getWorldQuaternion(st.qb);
      A.hand.quaternion.copy(st.qb.invert().multiply(st.qa));
    }
    if (IT.palmUp) {
      // håndflata vendes opp under tingen (ballen): minste dreiing av håndflatenormalen (+x) mot opp
      A.hand.getWorldQuaternion(st.qa);
      st.v.set(1, 0, 0).applyQuaternion(st.qa);
      st.qb.setFromUnitVectors(st.v, st.v2.set(0, 1, 0));
      st.qc.identity().slerp(st.qb, IT.palmUp);
      st.qa.premultiply(st.qc);
      A.el.getWorldQuaternion(st.qb);
      A.hand.quaternion.copy(st.qb.invert().multiply(st.qa));
    }
    st.q2s.copy(A.sh.quaternion); st.e2 = A.el.rotation.x; st.q2h.copy(A.hand.quaternion);
    var hq = this._hands[1].q, IP = H_RAD[IT.pose];
    if (w >= 1) { for (var i0 = 0; i0 < H_NP; i0++) hq[i0] = IP[i0]; return; }
    if (src) {
      // S1: rekk til tingen der den står (hånda der den vil være når grepet er lukket)
      A.el.getWorldPosition(st.pole); st.pole.y -= 0.05 * this.S;
      var hf = a.holdFrom, S = this.S;
      st.pi.set(hf.pos[0], hf.pos[1], hf.pos[2]);
      st.qi.setFromAxisAngle(this._Y, num(hf.rotY, 0) * DEG);
      st.qa.copy(st.qi).multiply(st.qb.copy(qg).invert());          // hånda i verden
      st.v.set(IT.p[0] * S, IT.p[1] * S, IT.p[2] * S).applyQuaternion(st.qa);
      st.v2.copy(st.pi).sub(st.v);
      this._armIK(A, st.v2, st.qa, st.pole);
      st.q1s.copy(A.sh.quaternion); st.e1 = A.el.rotation.x; st.q1h.copy(A.hand.quaternion);
      if (w < H_LIFT) {
        var wr = sm(w / 0.45);
        A.sh.quaternion.copy(st.q0s).slerp(st.q1s, wr); A.el.rotation.x = lerp(st.e0, st.e1, wr); A.hand.quaternion.copy(st.q0h).slerp(st.q1h, wr);
      } else {
        var wl = sm((w - H_LIFT) / (1 - H_LIFT));
        A.sh.quaternion.copy(st.q1s).slerp(st.q2s, wl); A.el.rotation.x = lerp(st.e1, st.e2, wl); A.hand.quaternion.copy(st.q1h).slerp(st.q2h, wl);
      }
    } else {
      var wa = sm(w);
      A.sh.quaternion.copy(st.q0s).slerp(st.q2s, wa); A.el.rotation.x = lerp(st.e0, st.e2, wa); A.hand.quaternion.copy(st.q0h).slerp(st.q2h, wa);
    }
    // fingrene: åpner seg mens hånda nærmer seg, lukker seg så med forskyvning (pek først, lille sist, tommelen til slutt)
    var AO = H_RAD.aapen, gmax = 0;
    var open = src ? 0.55 * Math.sin(Math.PI * clamp(w / 0.5, 0, 1)) : 0;
    for (var f = 0; f < 5; f++) {
      var t0 = f < 4 ? (src ? 0.30 + 0.045 * f : 0.35 + 0.06 * f) : (src ? 0.42 : 0.5);
      var gk = sm((w - t0) / 0.2), op = open * (1 - gk);
      gmax = Math.max(gmax, gk);
      var i1 = f < 4 ? f * 4 : 16, n1 = f < 4 ? 4 : 5;
      for (var k = i1; k < i1 + n1; k++) { var v0 = hq[k] + (AO[k] - hq[k]) * op; hq[k] = v0 + (IP[k] - v0) * gk; }
    }
    hq[21] = lerp(hq[21], IP[21], gmax);
  };

  /* To-ledds IK for armen: hånda (origo) til tp med verdensrotasjon tq; albuen mot pole. */
  Figure.prototype._armIK = function (A, tp, tq, pole) {
    var K = this._holdState().ik, S = this.S, lu = 0.28 * S, lf = 0.265 * S, par = A.sh.parent;
    K.s.copy(A.sh.position).applyMatrix4(par.matrixWorld);
    K.d.subVectors(tp, K.s);
    var d = K.d.length() || 1e-6; K.d.multiplyScalar(1 / d);
    var dc = clamp(d, 0.08 * S, (lu + lf) * 0.998);
    var cA = clamp((lu * lu + dc * dc - lf * lf) / (2 * lu * dc), -1, 1), sA = Math.sqrt(1 - cA * cA);
    K.p.subVectors(pole, K.s); K.p.addScaledVector(K.d, -K.p.dot(K.d));
    if (K.p.lengthSq() < 1e-12) K.p.set(0, -1, 0);
    K.p.normalize();
    K.e.copy(K.s).addScaledVector(K.d, lu * cA).addScaledVector(K.p, lu * sA);
    K.y.subVectors(K.s, K.e).normalize();                 // overarmen peker langs −y
    K.t.copy(K.s).addScaledVector(K.d, dc);
    K.f.subVectors(K.t, K.e).normalize();
    var flex = Math.acos(clamp(-K.f.dot(K.y), -1, 1));
    K.z.copy(K.f).addScaledVector(K.y, -K.f.dot(K.y));
    if (K.z.lengthSq() < 1e-12) K.z.copy(K.p);
    K.z.normalize();
    K.x.crossVectors(K.y, K.z);
    K.m.makeBasis(K.x, K.y, K.z);
    K.q.setFromRotationMatrix(K.m);
    par.getWorldQuaternion(K.q2);
    A.sh.quaternion.copy(K.q2.invert().multiply(K.q));
    A.el.rotation.set(-flex, 0, 0);
    A.sh.updateMatrixWorld(true);
    A.el.getWorldQuaternion(K.q2);
    A.hand.quaternion.copy(K.q2.invert().multiply(tq));
    A.hand.updateMatrixWorld(true);
  };

  /* Tingen i hånda: festet (grepsrammen G i håndens rom) eller – før festet – der den står i verden,
     med interpolert verdenstransform mellom de to rundt festeøyeblikket (ingen hopp). */
  Figure.prototype._placeItem = function (name, w, a) {
    var items = this.holdItems, k;
    if (!name) {
      if (this._hold !== null) { for (k in items) items[k].visible = false; this._hold = null; }
      return;
    }
    var st = this._holdState(), IT = H_ITEMS[name], grp = items[name], qg = st.qg[name];
    for (k in items) items[k].visible = k === name;
    this._hold = name;
    grp.position.fromArray(IT.p); grp.quaternion.copy(qg); grp.scale.set(1, 1, 1);
    var src = st.src && a.holdFrom && w < 1;
    if (src) {
      if (w < H_GRAB) { grp.visible = false; return; }
      var kb = 1 - sm((w - H_GRAB) / 0.15);
      if (kb > 0.001) {
        // verdensrammen der tingen står → håndens rom, blandet mot grepsrammen
        var hf = a.holdFrom, S = this.S, anc = this._itemAnchor;
        st.pi.set(hf.pos[0], hf.pos[1], hf.pos[2]);
        st.qi.setFromAxisAngle(this._Y, num(hf.rotY, 0) * DEG);
        st.m.compose(st.pi, st.qi, st.scl.set(S, S, S));
        st.m2.copy(anc.matrixWorld).invert().multiply(st.m);
        st.m2.decompose(st.v, st.qa, st.v2);
        grp.position.lerp(st.v, kb);
        grp.quaternion.slerp(st.qa, kb);
      }
    } else if (w < 1) {
      var sc = sm((w - 0.25) / 0.35);
      if (sc < 0.01) { grp.visible = false; return; }
      grp.scale.setScalar(sc);
    }
    grp.updateMatrixWorld(true);
  };

  /* Hendenes hjørner: loft i håndens rom → figurens rom (sg). Håndleddet blandes mot underarmen. */
  Figure.prototype._skinHands = function () {
    if (!this._hands) return;
    for (var i = 0; i < 2; i++) this._skinHand(this._hands[i]);
  };
  Figure.prototype._skinHand = function (H) {
    var L = H.lods[H.lod], tp = L.topo, A = this.arms[H.ai], HP = this._HP, HN = this._HN, mir = H.mir;
    H.kin.pose(H.q);
    handEval(H.kin, tp, HP, HN);
    var m = this._m, inv = this._sgInv.copy(this.sg.matrixWorld).invert();
    m.multiplyMatrices(inv, A.hand.matrixWorld); var a = m.elements;
    var a0 = a[0], a1 = a[1], a2 = a[2], a4 = a[4], a5 = a[5], a6 = a[6], a8 = a[8], a9 = a[9], a10 = a[10], a12 = a[12], a13 = a[13], a14 = a[14];
    this._m2.multiplyMatrices(inv, A.el.matrixWorld); var b = this._m2.elements;
    var P = L.P, N = L.N, wB = tp.wB, nv = tp.nv, EY = -0.265;
    for (var v = 0; v < nv; v++) {
      var o = v * 3, x = HP[o] * mir, y = HP[o + 1], z = HP[o + 2];
      var nx = HN[o] * mir, ny = HN[o + 1], nz = HN[o + 2];
      var px = a0 * x + a4 * y + a8 * z + a12, py = a1 * x + a5 * y + a9 * z + a13, pz = a2 * x + a6 * y + a10 * z + a14;
      var qx = a0 * nx + a4 * ny + a8 * nz, qy = a1 * nx + a5 * ny + a9 * nz, qz = a2 * nx + a6 * ny + a10 * nz;
      var w = wB[v];
      if (w > 0.001) {
        var ye = y + EY;
        px += (b[0] * x + b[4] * ye + b[8] * z + b[12] - px) * w;
        py += (b[1] * x + b[5] * ye + b[9] * z + b[13] - py) * w;
        pz += (b[2] * x + b[6] * ye + b[10] * z + b[14] - pz) * w;
        qx += (b[0] * nx + b[4] * ny + b[8] * nz - qx) * w;
        qy += (b[1] * nx + b[5] * ny + b[9] * nz - qy) * w;
        qz += (b[2] * nx + b[6] * ny + b[10] * nz - qz) * w;
      }
      var l = 1 / (Math.sqrt(qx * qx + qy * qy + qz * qz) || 1);
      P[o] = px; P[o + 1] = py; P[o + 2] = pz;
      N[o] = qx * l; N[o + 1] = qy * l; N[o + 2] = qz * l;
    }
    L.pa.needsUpdate = true; L.na.needsUpdate = true;
  };

  /* Detaljnivå etter kameraet (kalles av motoren etter at kameraet er stilt): hendenes lengde som andel
     av bildehøyden. Utenfor bildet → laveste nivå. Ren funksjon av kamera og positur (deterministisk). */
  Figure.prototype.setView = function (cam) {
    if (!this._hands || !cam || !this.root.visible) return;
    var v = this._v5, k = this._lodK;
    var tf = cam.isPerspectiveCamera ? Math.tan(cam.fov * DEG / 2) : 0;
    for (var i = 0; i < 2; i++) {
      var H = this._hands[i], lod = 1;
      this.arms[i].hand.getWorldPosition(v);
      if (tf > 0) {
        var d = v.distanceTo(cam.position);
        v.project(cam);
        var frac = HL * this.S / (2 * Math.max(d, 1e-3) * tf);
        var inView = v.z < 1 && Math.abs(v.x) < 1 + 0.6 * frac && Math.abs(v.y) < 1 + 0.6 * frac;
        lod = !inView ? 2 : frac > 0.14 * k ? 0 : frac > 0.042 * k ? 1 : 2;
        if (lod < this._lodMin) lod = this._lodMin;
      }
      if (lod !== H.lod) {
        H.lods[H.lod].mesh.visible = false;
        H.lod = lod;
        H.lods[lod].mesh.visible = true;
        this._skinHand(H);
      }
    }
  };
  Figure.prototype.handLOD = function () { return this._hands ? [this._hands[0].lod, this._hands[1].lod] : null; };

  /* Ankelpunktet for en fot (sg-rom) ut fra fotens referansepunkt (x, z), løft y og vinkel p.
   * Kontaktmodell: ankelen løftes så det laveste punktet av sålen (hæl eller fotballe) hviler på
   * bakken. Den vannrette rulleforskyvningen (om hæl/fotballe) slår først inn når ankelen er
   * løftet litt – så en plantet fot har en ankel som står helt stille i bakkehøyde. */
  Figure.prototype._ankleOf = function (ft) {
    var cy = Math.cos(ft.yaw), sy = Math.sin(ft.yaw), p = ft.p;
    var cp = Math.cos(p), sp = Math.sin(p);
    var hHeel = 0.06 * cp + 0.05 * sp, hBall = 0.06 * cp - 0.12 * sp;
    var rise = Math.max(hHeel, hBall) - 0.06;
    var pz = p > 0 ? -0.05 : 0.12, py = -0.06;           // dreiepunkt i fotens rom
    var rz = -py * sp + pz * cp, dz = (pz - rz) * sm((rise - 0.004) / 0.012);
    ft.ax = ft.x + sy * dz; ft.ay = 0.06 + ft.y + rise; ft.az = ft.z + cy * dz;
  };

  /* To-ledds IK: hofteledd → kne → ankel, foten satt i sg-rom. */
  Figure.prototype._legIK = function (Lg, ft, kneeOut) {
    var hips = this.hips, v = this._v, d = this._v2, kneeV = this._v3, q = this._q, qi = this._q2;
    var L1 = 0.42, L2 = 0.41;
    this._ankleOf(ft);
    var p = ft.p;
    // inn i hoftens rom
    v.set(ft.ax, ft.ay, ft.az);
    this._m2.copy(hips.matrix).invert();
    v.applyMatrix4(this._m2);
    d.copy(v).sub(Lg.hj.position);
    var len = d.length();
    var lc = clamp(len, 0.12, L1 + L2 - 0.0008);
    d.multiplyScalar(1 / (len || 1));
    // kneets retning: fram (litt utover)
    kneeV.set(Lg.s * Math.sin(kneeOut), 0, Math.cos(kneeOut));
    kneeV.addScaledVector(d, -kneeV.dot(d)).normalize();
    var ca = clamp((L1 * L1 + lc * lc - L2 * L2) / (2 * L1 * lc), -1, 1), sa = Math.sqrt(1 - ca * ca);
    // lårretning a = d·cos α + k·sin α
    var axv = this._ay.copy(d).multiplyScalar(ca).addScaledVector(kneeV, sa);   // lårets akse (ned)
    var kneeAng = Math.acos(clamp((L1 * L1 + L2 * L2 - lc * lc) / (2 * L1 * L2), -1, 1));
    var bend = Math.PI - kneeAng;
    // basis: lokal −y = axv, lokal z = kneV ⟂ axv
    var yA = this._ay.multiplyScalar(-1);                       // lokal +y
    var zA = this._az.copy(kneeV).addScaledVector(yA, -kneeV.dot(yA)).normalize();
    var xA = this._ax.crossVectors(yA, zA);
    this._basis.makeBasis(xA, yA, zA);
    Lg.hj.quaternion.setFromRotationMatrix(this._basis);
    Lg.kn.rotation.set(bend, 0, 0);
    // fotens orientering i sg: Ry(yaw)·Rx(−p); ankel = (hofte·lår·kne)⁻¹ · fot
    q.copy(hips.quaternion).multiply(Lg.hj.quaternion).multiply(Lg.kn.quaternion);
    qi.setFromAxisAngle(this._v5.set(0, 1, 0), ft.yaw);
    this._q4.setFromAxisAngle(this._v5.set(1, 0, 0), -p);
    qi.multiply(this._q4);
    Lg.an.quaternion.copy(q.invert()).multiply(qi);
  };

  /* Ansikt: lokk, blunk, øyne, bryn, munn. */
  Figure.prototype._face = function (a, M, time, idle, blinkOn, eyY, eyP, speak, syl, browPulse, dm) {
    var kindSeed = this.kind === 'A' ? 3.1 : 7.9;
    // --- blunk (tidsplan fra ctx.time) ---
    var blink = 0;
    if (blinkOn) {
      var win = Math.floor(time / 2.6);
      for (var w = win - 1; w <= win; w++) {
        var tb = w * 2.6 + 0.25 + 2.0 * hash2(w, kindSeed);
        blink = Math.max(blink, blinkCurve(time - tb));
        if (((w % 5) + 5) % 5 === 4) blink = Math.max(blink, blinkCurve(time - tb - 0.26));
      }
      blink = Math.max(blink, blinkCurve(time - dm.blinkT));
    }
    // --- sakkader (hopp, ikke glid) ---
    var sx = 0, sy = 0;
    if (idle > 0.001) {
      var k0 = Math.floor(time / 1.8), kk = (time < k0 * 1.8 + 0.6 * hash2(k0, kindSeed + 1)) ? k0 - 1 : k0;
      sx = (hash2(kk, kindSeed + 2) - 0.5) * 2 * 1.6 * DEG * idle;
      sy = (hash2(kk, kindSeed + 3) - 0.5) * 2 * 1.0 * DEG * idle;
    }
    var eyeOpen = num(M.eye, 1);
    var lidU = clamp(1 - (1 - num(M.lidU, 0.15)) * eyeOpen, -0.2, 1);
    var lidL = clamp(num(M.lidL, 0), 0, 1);
    var eY = eyY + sx, eP = eyP + sy;
    // lokkantenes vinkler (grader → rad), lokkene følger blikket litt
    var upEdge = (lidU >= 0 ? lerp(50, -18, Math.pow(lidU, 0.72)) : 50 - 60 * lidU) * DEG + Math.min(0, eP) * 0.55 + Math.max(0, eP) * 0.35;
    var loEdge = lerp(-43, -17, lidL) * DEG + Math.min(0, eP) * 0.4;
    upEdge = lerp(upEdge, -24 * DEG, blink);
    loEdge = lerp(loEdge, Math.max(loEdge, -27 * DEG), blink);
    if (upEdge < loEdge + 2 * DEG) upEdge = loEdge + 2 * DEG;
    // iris klemmes så den aldri forsvinner bak lokkene
    eP = clamp(eP, loEdge + 12 * DEG, Math.max(loEdge + 12 * DEG, upEdge - 4 * DEG));
    var pupil = clamp(num(M.pupil, 1), 0.5, 1.4);
    var pk = Math.sin(14.7 * DEG * pupil) / Math.sin(14.7 * DEG);
    var ik = clamp(num(M.iris, 1), 0.6, 1.1);          // redd: mindre iris, hvitt rundt hele (AD r2 pkt. 5)
    this.mEye.userData.filmEye.set(pupil, ik, 0, 0);
    var brow = num(M.brow, 0);
    for (var e = 0; e < 2; e++) {
      var E = this.eyes[e];
      E.ball.rotation.set(-eP, eY - E.s * EYE.yaw, 0);
      E.lidU.rotation.set(-upEdge, 0, E.s * brow * 0.55 * (1 - blink), 'ZXY');
      E.lidL.rotation.set(-loEdge, 0, 0);
    }
    // --- bryn ---
    var browY = num(M.browY, 0) + speak * 0.004 * browPulse, browX = num(M.browX, 0);
    for (var b = 0; b < 2; b++) {
      var B = this.brows[b];
      B.j.position.set(B.x - B.s * browX * 1.2, B.y + browY, B.z - Math.max(0, browY) * 0.25 + 0.0045 + 0.010 * Math.abs(brow));
      B.j.rotation.set(0, 0, B.s * brow * 0.95);
    }
    // --- munn ---
    var open = clamp(num(M.open, 0) + speak * syl * 0.55, 0, 1.2);
    var width = num(M.width, 1) * (1 - 0.14 * speak * syl) + 0.05 * speak * (1 - syl) * (speak > 0.01 ? 1 : 0);
    this._faceMorph(clamp(num(M.cheek, 0) * 0.9 + 0.1 * Math.max(0, num(M.curve, 0)), 0, 1), clamp(open, 0, 1.1));
    this._mouth(num(M.curve, 0), open, width, num(M.cheek, 0));
  };

  var NO_CTX = {}, ZERO3 = [0, 0, 0];
  function blinkCurve(t) {
    if (t < 0 || t > 0.14) return 0;
    return t < 0.05 ? sm(t / 0.05) : 1 - sm((t - 0.05) / 0.09);
  }

  Figure.prototype._lutZ = function (x, y) {
    var L = this._lut;
    var fx = clamp((x - L.x0) / (L.x1 - L.x0), 0, 1) * (L.nx - 1), fy = clamp((y - L.y0) / (L.y1 - L.y0), 0, 1) * (L.ny - 1);
    var ix = Math.min(L.nx - 2, Math.floor(fx)), iy = Math.min(L.ny - 2, Math.floor(fy)), tx = fx - ix, ty = fy - iy;
    var d = L.d, i0 = iy * L.nx + ix;
    return lerp(lerp(d[i0], d[i0 + 1], tx), lerp(d[i0 + L.nx], d[i0 + L.nx + 1], tx), ty);
  };

  /* Ansiktsmorfer: smil (kinn opp) og kjeve ned. Skriver hodets hvilehjørner og munnens underlag på nytt ved endring. */
  Figure.prototype._faceMorph = function (s, j) {
    var L = this._lut, i;
    if (Math.abs(L.s - s) > 1e-3 || Math.abs(L.j - j) > 1e-3) {
      L.s = s; L.j = j;
      for (i = 0; i < L.d.length; i++) L.d[i] = L.d0[i] + (L.ds[i] - L.d0[i]) * s + (L.dj[i] - L.d0[i]) * j;
    }
    var M = this._morph, sk = this._mouthSkin;
    if (!sk || (Math.abs(M.s - s) < 1e-3 && Math.abs(M.j - j) < 1e-3)) return;
    M.s = s; M.j = j;
    var o = this._headEntry.start * 3, rp = sk.rp, rn = sk.rn;
    for (i = 0; i < M.n0; i++) {
      var a = i * 3, b = i * 6;
      for (var k = 0; k < 3; k++) {
        rp[o + a + k] = M.p[a + k] + M.sm[b + k] * s + M.jw[b + k] * j;
        rn[o + a + k] = M.n[a + k] + M.sm[b + 3 + k] * s + M.jw[b + 3 + k] * j;
      }
    }
  };

  /* Munnen: 12 rader (hud, leppekant, leppe, sprekk, tenner ×2, munnhule, tunge, sprekk, leppe, leppekant, hud). */
  var M_OFF = [0.0003, 0.0017, 0.0032, 0.0019, 0.0011, 0.0011, 0.0009, 0.0009, 0.0021, 0.0036, 0.0017, 0.0003];
  var M_NY = [0.25, 0.75, 0.1, -0.9, -0.2, -0.1, 0, 0.3, 0.9, 0.15, -0.8, -0.25];
  Figure.prototype._mouth = function (curve, open, width, cheek) {
    var MC = this._MC, MR = this._MR, P = this._mouthPos, N = this._mouthNor, isA = this.kind === 'A';
    var op = clamp(open, 0, 1.2), y0 = -0.0835 + 0.002 * cheek + 0.003 * op, hw = (isA ? 0.0270 : 0.0305) * (0.35 + 0.65 * width) * (1 + 0.16 * Math.max(0, curve));
    var round = sm((1.0 - width) / 0.35), rows = this._rows || (this._rows = new Float64Array(12));
    for (var c = 0; c < MC; c++) {
      var t = (c / (MC - 1)) * 2 - 1, t2 = t * t, x = t * hw, tp = Math.sqrt(Math.max(0, 1 - t2 * t2));
      var bend = curve > 0 ? 0.0135 : 0.0105;
      var yU = y0 + bend * curve * (Math.pow(Math.abs(t), 1.8) - 0.35) + 0.0022 * op * (1 - t2) + 0.0009 * Math.cos(t * 7) * (1 - t2) * (1 - 0.5 * op);
      var gap = op * lerp(0.0300, 0.0270, round) * Math.pow(Math.max(0, 1 - t2), lerp(0.62, 0.5, round));
      var yL = yU - gap - 0.0002;
      var thU = (isA ? 0.0044 : 0.0046) * tp * (1 - 0.18 * Math.max(0, curve)) + 0.0003, thL = (isA ? 0.0058 : 0.0062) * Math.pow(tp, 1.2) + 0.0003;
      var teeth = Math.min(gap * 0.5, 0.0085) * (1 - 0.6 * round) * sm((op - 0.10) / 0.14) * tp;
      rows[0] = yU + thU + 0.0022; rows[1] = yU + thU; rows[2] = yU + thU * 0.45; rows[3] = yU; rows[4] = yU - 0.0001; rows[5] = yU - 0.0001 - teeth;
      rows[6] = rows[5] - Math.min(0.0006, gap * 0.1); rows[7] = yL + 0.0001; rows[8] = yL; rows[9] = yL - thL * 0.5; rows[10] = yL - thL; rows[11] = yL - thL - 0.0026;
      var ek = 0.25 + 0.75 * tp, inn = 0.0045 * (1 - sm((gap - 0.0008) / 0.0040));
      for (var r = 0; r < MR; r++) {
        var y = rows[r], o = (c * MR + r) * 3;
        P[o] = x; P[o + 1] = y; P[o + 2] = this._lutZ(x, y) + 0.0002 + M_OFF[r] * (r === 0 || r === 11 ? 1 : ek) - (r > 3 && r < 8 ? inn : 0);
        var gx = (this._lutZ(x + 0.003, y) - this._lutZ(x - 0.003, y)) / 0.006, gy = (this._lutZ(x, y + 0.003) - this._lutZ(x, y - 0.003)) / 0.006;
        var nx = -gx + 0.45 * t * t2, ny = -gy + M_NY[r] * tp, nl = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        N[o] = nx * nl; N[o + 1] = ny * nl; N[o + 2] = nl;
      }
    }
    var sk = this._mouthSkin, e = this._mouthEntry;
    if (!sk) return;
    var st = e.start * 3, n = MC * MR * 3;
    for (var i = 0; i < n; i++) { sk.rp[st + i] = P[i]; sk.rn[st + i] = N[i]; }
  };

  /* Sekundærbevegelse: hestehale, dusk, sekk (analytisk) + dempet lag (bare levende). */
  Figure.prototype._secondary = function (ph, g, rf, idle, time, headDownW, dt, snap, a, hyaw, hpitch) {
    var dm = this._dmp;
    var live = !snap && dt > 0 && dt <= 0.2;
    // nåværende orientering (grov) – brukes av fjæra
    var yawW = num(a.rotY, 0) * DEG + hyaw, pitchW = headDownW;
    if (!live) {
      dm.yaw = yawW; dm.pitch = pitchW; dm.ok = true;
    } else {
      var dYaw = dm.ok ? wrapPi(yawW - dm.yaw) : 0, dPitch = dm.ok ? (pitchW - dm.pitch) : 0;
      dm.yaw = yawW; dm.pitch = pitchW; dm.ok = true;
      // stort blikkskifte → blunk
      if (Math.abs(dYaw) / dt > 4.5 && (time - dm.blinkT) > 0.6) dm.blinkT = time;
      dm.hz += dYaw * 0.9; dm.hx -= dPitch * 0.8;
      dm.dz += dYaw * 0.6; dm.dx -= dPitch * 0.5;
      dm.al -= dYaw * 0.15; dm.ar -= dYaw * 0.15;
      var n = Math.max(1, Math.ceil(dt / 0.016)), h = dt / n;
      for (var i = 0; i < n; i++) {
        spring(dm, 'hx', 'hxv', 13, h); spring(dm, 'hz', 'hzv', 13, h);
        spring(dm, 'dx', 'dxv', 16, h); spring(dm, 'dz', 'dzv', 16, h);
        spring(dm, 'al', 'alv', 11, h); spring(dm, 'ar', 'arv', 11, h);
      }
      var lim = 20 * DEG;
      dm.hx = clamp(dm.hx, -lim, lim); dm.hz = clamp(dm.hz, -lim, lim); dm.dx = clamp(dm.dx, -lim, lim); dm.dz = clamp(dm.dz, -lim, lim);
      dm.al = clamp(dm.al, -lim, lim); dm.ar = clamp(dm.ar, -lim, lim);
    }
    // hestehale
    if (this.pony) {
      var amp = g * lerp(14, 25, rf) * DEG;
      var bounce = g * lerp(4, 9, rf) * DEG;
      var idleS = idle * 1.6 * DEG * Math.sin(TAU * time / 3.1 + 0.3);
      var p = this.pony;
      var baseX = 1.95 - 0.8 * headDownW + g * rf * 0.35;
      p[0].rotation.set(baseX + bounce * Math.cos(2 * ph - 0.4) + dm.hx * 0.6, 0, amp * 0.45 * Math.sin(ph - 0.4) + idleS + dm.hz * 0.5);
      p[1].rotation.set(-0.95 + bounce * 0.7 * Math.cos(2 * ph - 0.8) + dm.hx * 0.3, 0, amp * 0.35 * Math.sin(ph - 0.8) + idleS * 0.7 + dm.hz * 0.3);
      p[2].rotation.set(-0.62 + bounce * 0.5 * Math.cos(2 * ph - 1.2) + dm.hx * 0.2, 0, amp * 0.25 * Math.sin(ph - 1.2) + idleS * 0.5 + dm.hz * 0.2);
    }
    if (this.dusk) {
      var dAmp = g * lerp(10, 18, rf) * DEG;
      this.dusk.rotation.set(dAmp * 0.6 * Math.cos(2 * ph - 0.5) + dm.dx, 0, dAmp * Math.sin(ph - 0.5) + dm.dz + idle * 1.2 * DEG * Math.sin(TAU * time / 2.9));
    }
    if (this.pack) {
      this.pack.rotation.set(g * lerp(1.5, 2, rf) * DEG * Math.cos(2 * ph - 0.6), 0, g * 1.2 * DEG * Math.sin(ph - 0.5));
    }
  };

  function spring(o, x, v, w, h) {
    // kritisk dempet fjær mot 0
    var a = -w * w * o[x] - 2 * w * o[v];
    o[v] += a * h; o[x] += o[v] * h;
  }

  /* Stiv flytting av alle hjørner etter leddmatrisene. */
  Figure.prototype._skin = function () {
    var bones = this._bones, nb = this._nb, BM = this._bm, BN = this._bn, m = this._m, n3 = this._m3;
    this._sgInv.copy(this.sg.matrixWorld).invert();
    for (var b = 0; b < nb; b++) {
      m.multiplyMatrices(this._sgInv, bones[b].matrixWorld);
      var e = m.elements, o = b * 12;
      BM[o] = e[0]; BM[o + 1] = e[4]; BM[o + 2] = e[8]; BM[o + 3] = e[12];
      BM[o + 4] = e[1]; BM[o + 5] = e[5]; BM[o + 6] = e[9]; BM[o + 7] = e[13];
      BM[o + 8] = e[2]; BM[o + 9] = e[6]; BM[o + 10] = e[10]; BM[o + 11] = e[14];
      n3.getNormalMatrix(m);
      var ne = n3.elements, p = b * 9;
      BN[p] = ne[0]; BN[p + 1] = ne[3]; BN[p + 2] = ne[6];
      BN[p + 3] = ne[1]; BN[p + 4] = ne[4]; BN[p + 5] = ne[7];
      BN[p + 6] = ne[2]; BN[p + 7] = ne[5]; BN[p + 8] = ne[8];
    }
    for (var s = 0; s < this._skins.length; s++) {
      var sk = this._skins[s], rp = sk.rp, rn = sk.rn, vb = sk.vb, P = sk.pos, N = sk.nor, nv = sk.nv;
      for (var i = 0; i < nv; i++) {
        var bo = vb[i] * 12, bn = vb[i] * 9, k = i * 3;
        var x = rp[k], y = rp[k + 1], z = rp[k + 2];
        P[k] = BM[bo] * x + BM[bo + 1] * y + BM[bo + 2] * z + BM[bo + 3];
        P[k + 1] = BM[bo + 4] * x + BM[bo + 5] * y + BM[bo + 6] * z + BM[bo + 7];
        P[k + 2] = BM[bo + 8] * x + BM[bo + 9] * y + BM[bo + 10] * z + BM[bo + 11];
        x = rn[k]; y = rn[k + 1]; z = rn[k + 2];
        var nx = BN[bn] * x + BN[bn + 1] * y + BN[bn + 2] * z;
        var ny = BN[bn + 3] * x + BN[bn + 4] * y + BN[bn + 5] * z;
        var nz = BN[bn + 6] * x + BN[bn + 7] * y + BN[bn + 8] * z;
        var l = nx * nx + ny * ny + nz * nz;
        l = l > 0 ? 1 / Math.sqrt(l) : 1;
        N[k] = nx * l; N[k + 1] = ny * l; N[k + 2] = nz * l;
      }
      // to-ledds blanding: posisjon og normal fra ledd B, blandet lineært (myk overgang bryst ↔ mage)
      var BL = sk.blend;
      if (BL) {
        for (var q = 0; q < BL.length; q += 6) {
          var vi = BL[q], b2 = BL[q + 1] * 12, n2 = BL[q + 1] * 9, w = BL[q + 2], k2 = vi * 3;
          var X = BL[q + 3], Y = BL[q + 4], Z = BL[q + 5];
          var px = BM[b2] * X + BM[b2 + 1] * Y + BM[b2 + 2] * Z + BM[b2 + 3];
          var py = BM[b2 + 4] * X + BM[b2 + 5] * Y + BM[b2 + 6] * Z + BM[b2 + 7];
          var pz = BM[b2 + 8] * X + BM[b2 + 9] * Y + BM[b2 + 10] * Z + BM[b2 + 11];
          P[k2] += (px - P[k2]) * w; P[k2 + 1] += (py - P[k2 + 1]) * w; P[k2 + 2] += (pz - P[k2 + 2]) * w;
          var rx = rn[k2], ry = rn[k2 + 1], rz = rn[k2 + 2];
          var mx = BN[n2] * rx + BN[n2 + 1] * ry + BN[n2 + 2] * rz, my = BN[n2 + 3] * rx + BN[n2 + 4] * ry + BN[n2 + 5] * rz, mz = BN[n2 + 6] * rx + BN[n2 + 7] * ry + BN[n2 + 8] * rz;
          var ax = N[k2] + (mx - N[k2]) * w, ay = N[k2 + 1] + (my - N[k2 + 1]) * w, az = N[k2 + 2] + (mz - N[k2 + 2]) * w;
          var al = 1 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1);
          N[k2] = ax * al; N[k2 + 1] = ay * al; N[k2 + 2] = az * al;
        }
      }
      sk.pa.needsUpdate = true; sk.na.needsUpdate = true;
    }
  };

  /* Statistikk for testing/integrator */
  Figure.prototype.stats = function () {
    var tris = 0, calls = 0, verts = 0;
    this.root.traverse(function (o) {
      if (o.isMesh && !o.userData.outline && o.visible !== false) {
        var g = o.geometry; var t = (g.index ? g.index.count : g.attributes.position.count) / 3;
        if (o.parent && o.parent.parent && o.parent.parent.name === 'tingFeste') { /* teller ting separat */ }
        tris += t; calls++; verts += g.attributes.position.count;
      }
    });
    return { tris: Math.round(tris), calls: calls, verts: verts, bones: this._nb };
  };

  /* =====================================================================
   * 5. Offentlig API
   * ===================================================================== */
  function create(T, look, kind, opts) {
    if (!T) throw new Error('FilmFigures.create: mangler THREE');
    if (!look) throw new Error('FilmFigures.create: mangler look');
    return new Figure(T, look, kind, opts);
  }

  var API = {
    VERSION: VERSION,
    KINDS: KINDS,
    POSES: POSES,
    POSE_KEYS: POSE_KEYS,
    MOODS: MOODS,
    MOOD_KEYS: MOOD_KEYS,
    eyeHeight: eyeHeight,
    METRICS: METRICS,
    STRIDE: STRIDE,
    create: create,
    _headPoint: headPoint,
    _hand: { SHAPES: H_RAD, ITEMS: H_ITEMS, LOD: H_LOD, topo: handTopo, Kin: HandKin, evalHand: handEval, scalar: handScalar, NP: H_NP },
    _surfZ: surfZ
  };
  window.FilmFigures = API;
  window.Film.figures = API;
})();
