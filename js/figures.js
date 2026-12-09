/* Filmens virkemidler – figures.js (eier: figurer)
 * Prosedyriske dukkefigurer (Ada og Bo) i «dukkefilm»-stil. Se ART.md §2, §3 og §6.3.
 *
 *   window.FilmFigures = Film.figures = {
 *     VERSION, KINDS, POSES, POSE_KEYS, MOODS, MOOD_KEYS, eyeHeight(kind, P), METRICS, STRIDE,
 *     create(T, look, kind, opts) → fig
 *   }
 *
 * Bygging: stive segmenter med kuleledd. Hvert ledd (bein) får ETT sammenslått mesh med
 * vertexfarger (look.merge). For å holde tegnekallene nede (≤ 22) samles leddene deretter i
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
        top: '#e4572e', topDark: '#c9471f', pants: '#2c3140', skin: '#e8b28a', hair: '#3b2417',
        brow: '#2e1a10', shoe: '#1c1e23', sole: '#efe9dc', iris: '#6b4226', irisDark: '#3e2414',
        tie: '#ffb000', lip: '#b05a48', blush: '#ee9a7e', lash: '#2a1810'
      }
    },
    B: {
      S: 1.088, name: 'Bo', hair: 'lue', extras: ['sekk'],
      breath: 4.3, sway: [11.1, 8.9, 2.1, 0.4], chestW: 1.05,
      colors: {
        top: '#3a86c8', topDark: '#2f6fa6', pants: '#3d372d', skin: '#c08a60', hair: '#2a1d15',
        brow: '#20150f', shoe: '#2a2420', sole: '#d8cfbe', iris: '#7a5232', irisDark: '#4a301c',
        hat: '#2b323c', pom: '#c9a227', pack: '#3f5a3a', packDark: '#2e4429', lip: '#8a4a38',
        blush: '#c9785c', lash: '#1c120c'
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
    noytral: { brow: 0, browY: 0, curve: 0, open: 0, width: 1, eye: 1, browX: 0, lidU: 0.06, lidL: 0, pupil: 1, headDown: 0, cheek: 0, iris: 1 },
    glad:    { brow: -0.12, browY: 0.004, curve: 1, open: 0.34, width: 1.16, eye: 1, browX: 0, lidU: 0.2, lidL: 0.35, pupil: 1, headDown: 0, cheek: 1, iris: 1 },
    trist:   { brow: -0.42, browY: 0.003, curve: -0.85, open: 0, width: 0.86, eye: 1, browX: 0.003, lidU: 0.36, lidL: 0.06, pupil: 1, headDown: 0.07, cheek: 0, iris: 1 },
    redd:    { brow: -0.3, browY: 0.012, curve: -0.25, open: 0.62, width: 0.7, eye: 1, browX: 0.003, lidU: -0.05, lidL: 0, pupil: 0.8, headDown: 0, cheek: 0, iris: 0.76 },
    sint:    { brow: 0.5, browY: -0.006, curve: -0.55, open: 0.04, width: 0.94, eye: 1, browX: 0.0055, lidU: 0.3, lidL: 0.25, pupil: 1, headDown: 0.052, cheek: 0, iris: 1 }
  };

  function eyeHeight(kind, P) {
    var S = (KINDS[kind] && KINDS[kind].S) || 1;
    return (P.hip + 0.66 * Math.cos(P.lean)) * S;
  }

  var METRICS = {
    A: { headTop: 0.155, chin: 0.12, headHalfWidth: 0.1175, faceFront: 0.100, shoulderY: 0.43, shoulderX: 0.19 },
    B: { headTop: 0.175, chin: 0.12, headHalfWidth: 0.1175, faceFront: 0.100, shoulderY: 0.43, shoulderX: 0.19 }
  };

  /* =====================================================================
   * 2. Hodeformen (analytisk – brukes både til mesh og til å legge munn/bryn på flaten)
   * ===================================================================== */
  var HC = { x: 0, y: 0.012, z: -0.0175 };      // hodets senter relativt til pivot (øyehøyde)
  var EYE = { x: 0.044, y: 0.002, z: 0.0778, rx: 0.026, ry: 0.030, rz: 0.0146, yaw: 0.17 };

  /* Enhetsretning (ux, uy, uz) → punkt på hudflaten, i hode-rom (pivot = origo). */
  function headPoint(ux, uy, uz, out) {
    var n = 2 + 0.85 * sm((uz + 0.1) / 0.8);                 // flatere ansikt foran
    var s = Math.pow(Math.pow(Math.abs(ux), n) + Math.pow(Math.abs(uy), n) + Math.pow(Math.abs(uz), n), 1 / n);
    var x = ux / s, y = uy / s, z = uz / s;
    var low = y < 0 ? -y : 0;
    var jaw = sm(low * 1.05);
    var X = x * 0.1175 * (1 - 0.25 * jaw * jaw);
    var Y = y * (y > 0 ? 0.135 : 0.132);
    var Z = z > 0 ? z * 0.1175 : z * 0.1175 * (1 - 0.40 * jaw);
    Z += 0.034 * sm((low - 0.5) / 0.5) * (0.5 + 0.5 * sm(z + 0.6));   // haka fram, nakken inn
    var px = X + HC.x, py = Y + HC.y, pz = Z + HC.z;
    // radial forskyvning: øyehuler, kinn, tinninger
    var d = 0;
    var front = sm((pz - 0.03) / 0.05);
    if (front > 0) {
      var ex = (Math.abs(px) - EYE.x) / 0.029, ey = (py - EYE.y) / 0.033;
      d -= 0.0065 * front * (1 - sm((Math.sqrt(ex * ex + ey * ey) - 0.7) / 0.8));   // grunn, myk øyehule (AD r2 pkt. 4/8)
      var cx = Math.abs(px) - 0.058, cy = py + 0.048;
      d += 0.0035 * front * gauss(cx * cx + cy * cy, 0.024);
    }
    if (d !== 0) {
      var rx = px - HC.x, ry = py - HC.y, rz = pz - HC.z, rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
      px += rx / rl * d; py += ry / rl * d; pz += rz / rl * d;
    }
    out.x = px; out.y = py; out.z = pz;
    return out;
  }

  /* Fronthudens z i (x, y) – løses iterativt (byggetid). */
  var _hp = { x: 0, y: 0, z: 0 };
  function surfZ(x, y) {
    var ax = (x - HC.x) / 0.1175, ay = (y - HC.y) / 0.133;
    for (var k = 0; k < 30; k++) {
      var az = Math.sqrt(Math.max(0.02, 1 - ax * ax - ay * ay));
      var l = Math.sqrt(ax * ax + ay * ay + az * az);
      headPoint(ax / l, ay / l, az / l, _hp);
      ax += (x - _hp.x) / 0.1175 * 0.9; ay += (y - _hp.y) / 0.133 * 0.9;
    }
    return _hp.z;
  }

  /* Sidehudens x i (y, z) for x > 0 (byggetid). */
  function surfX(y, z) {
    var ay = (y - HC.y) / 0.133, az = (z - HC.z) / 0.1175;
    for (var k = 0; k < 30; k++) {
      var ax = Math.sqrt(Math.max(0.02, 1 - ay * ay - az * az));
      var l = Math.sqrt(ax * ax + ay * ay + az * az);
      headPoint(ax / l, ay / l, az / l, _hp);
      ay += (y - _hp.y) / 0.133 * 0.9; az += (z - _hp.z) / 0.1175 * 0.9;
    }
    return _hp.x;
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
    var mCloth = look.mat('cloth', '#ffffff', vc);
    var mSkin = look.mat('skin', '#ffffff', vc);
    var mHair = look.mat('hair', '#ffffff', vc);
    // hår og luekant ligger tett på hodeskallen: dybdeforskyvning hindrer z-kamp (småstreker) mot huden
    mHair.polygonOffset = true; mHair.polygonOffsetFactor = -1; mHair.polygonOffsetUnits = -2;
    var mEye = look.mat('glossy', '#ffffff', { own: true, vertexColors: true, eye: true });   // samme lysfall som huden (look)
    var mFace = look.mat('skin', '#ffffff', vc);   // lokk, vipper og bryn – uten kontur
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
    var neck = this.neck = J('nakke', chest, 0, 0.262, -0.004);
    var head = this.head = J('hode', chest, 0, 0.44, 0.005);
    head.rotation.order = 'YXZ';
    this.headLocal = new V3(0, 0.44, 0.005);
    this.neckBase = new V3(0, 0.262, -0.004);

    var eyes = [];
    for (var ei = 0; ei < 2; ei++) {
      var es = ei === 0 ? 1 : -1;
      var eg = J('oye' + ei, head, EYE.x * es, EYE.y, EYE.z);   // øyehula er 2 mm grunnere: eplet ligger 2 mm dypere i hodeformen (AD r2 pkt. 9)
      eg.scale.set(EYE.rx, EYE.ry, EYE.rz);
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
      var bx = 0.046 * bs, by = 0.046;
      var bz = surfZ(bx, by) + 0.004;
      var bj = J('bryn' + bi, head, bx, by, bz);
      brows.push({ j: bj, s: bs, x: bx, y: by, z: bz });
    }
    this.brows = brows;

    var arms = [];
    for (var ai = 0; ai < 2; ai++) {
      var as = ai === 0 ? 1 : -1;
      var sh = J('skulder' + ai, chest, 0.19 * as, 0.21, 0);   // inne i skulderformen (AD r1: 1,5 cm inn, 2 cm ned)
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
      var p0 = J('hale0', head, 0, 0.113, -0.097);
      var p1 = J('hale1', p0, 0, -0.058, 0);
      var p2 = J('hale2', p1, 0, -0.068, 0);
      pony = [p0, p1, p2];
    } else {
      dusk = J('dusk', head, 0, 0.152, -0.02);
    }
    if (K.extras.indexOf('sekk') >= 0) pack = J('sekk', chest, 0, 0.09, -0.118);
    this.pony = pony; this.dusk = dusk; this.pack = pack;

    /* ---------- geometrihjelpere ---------- */
    function prt(geo, color, shade) { return { geo: geo, color: color, matrix: null, shade: shade || 1 }; }
    /* lathe-profil gis nedenfra og opp: [[r, y], …] */
    function lathe(prof, seg, zs, phiStart, phiLen) {
      var pts = [];
      for (var i = 0; i < prof.length; i++) pts.push(new V2(Math.max(0, prof[i][0]), prof[i][1]));
      var g = new T.LatheGeometry(pts, seg, phiStart || 0, phiLen === undefined ? TAU : phiLen);
      if (zs && zs !== 1) g.scale(1, 1, zs);
      return g;
    }
    function scaleProf(prof, k) { var o = []; for (var i = 0; i < prof.length; i++) o.push([prof[i][0] * k, prof[i][1]]); return o; }
    /* avsmalnende kapsel langs −Y fra 0 (topp-kulesenter, r1) til −len (bunn-kulesenter, r2) */
    function taper(r1, r2, len, radial, cap) {
      var prof = [], i, a;
      for (i = 0; i <= cap; i++) { a = -Math.PI / 2 + (Math.PI / 2) * (i / cap); prof.push([r2 * Math.cos(a), -len + r2 * Math.sin(a)]); }
      for (i = 0; i <= cap; i++) { a = (Math.PI / 2) * (i / cap); prof.push([r1 * Math.cos(a), r1 * Math.sin(a)]); }
      return lathe(prof, radial);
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
    function deformSphere(ws, hs, fn, thetaLen) {
      var g = new T.SphereGeometry(1, ws, hs, 0, TAU, 0, thetaLen || Math.PI);
      var p = g.attributes.position;
      for (var i = 0; i < p.count; i++) {
        fn(p.getX(i), p.getY(i), p.getZ(i), _o);
        p.setXYZ(i, _o.x, _o.y, _o.z);
      }
      g.computeVertexNormals();
      fixSeams(g);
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
      for (var i = 0; i < n; i++) {
        fn(p.getX(i), p.getY(i), p.getZ(i), _c, i);
        arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b;
      }
      g.setAttribute('color', new T.BufferAttribute(arr, 3));
      return g;
    }
    function mix(out, a, b, t) { _c2.set(b); out.set(a); out.lerp(_c2, clamp(t, 0, 1)); return out; }

    /* ---------- samling: ett mesh per ledd → fire dynamiske tegnekall ---------- */
    var boneList = [];
    function boneIx(o) { var i = boneList.indexOf(o); if (i < 0) { boneList.push(o); i = boneList.length - 1; } return i; }
    var buckets = { cloth: [], skin: [], hair: [], face: [], eye: [] };
    function rigid(bucket, bone, parts) {
      if (!parts.length) return null;
      var g = look.merge(parts);
      var e = { geo: g, bone: boneIx(bone), vb: null };
      buckets[bucket].push(e);
      return e;
    }
    function custom(bucket, geo, bone, vb, bonesForVb, blend) {
      G(geo);
      var e = { geo: geo, bone: boneIx(bone), vb: null, blend: null };
      if (blend) {
        // to-ledds blanding (AD r2 pkt. 6): vekt w(x, y, z) mot ledd B; hvileposisjon i B = p − off
        var bp = geo.attributes.position, W2 = new Float32Array(bp.count);
        for (var bi2 = 0; bi2 < bp.count; bi2++) W2[bi2] = clamp(blend.w(bp.getX(bi2), bp.getY(bi2), bp.getZ(bi2)), 0, 1);
        e.blend = { b: boneIx(blend.bone), off: blend.off, w: W2 };
      }
      if (vb) { var m = new Uint8Array(vb.length); for (var i = 0; i < vb.length; i++) m[i] = boneIx(bonesForVb[vb[i]]); e.vb = m; }
      buckets[bucket].push(e);
      return e;
    }

    /* ================= KROPP ================= */
    var cw = K.chestW;
    var RT = detail >= 1 ? 22 : 18;                 // radielle segmenter i overkropp/genser (AD r2 pkt. 13)                 // radielle segmenter i overkropp/genser (≥ 24)
    /* Loft: superellipse-snitt nedenfra og opp. sec: [y, a (halv bredde), b (halv dybde), n, zc].
       Glatte normaler (beregnet, sømmen slått sammen); lukkes med et midtpunkt i topp og bunn. */
    function loft(sec, radial, topY, botY) {
      var pos = [], idx = [], nr = sec.length, i, j, R1 = radial + 1;
      for (i = 0; i < nr; i++) {
        var S0 = sec[i], n = S0[3] || 2;
        for (j = 0; j <= radial; j++) {
          var th = j / radial * TAU, c = Math.cos(th), s = Math.sin(th);
          pos.push(S0[1] * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 2 / n), S0[0], S0[2] * (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), 2 / n) + (S0[4] || 0));
        }
      }
      for (i = 0; i < nr - 1; i++) for (j = 0; j < radial; j++) {
        var a0 = i * R1 + j, b0 = a0 + R1;
        idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
      }
      if (topY != null) {
        var ct = pos.length / 3, St = sec[nr - 1]; pos.push(0, topY, St[4] || 0);
        for (j = 0; j < radial; j++) idx.push((nr - 1) * R1 + j, ct, (nr - 1) * R1 + j + 1);
      }
      if (botY != null) {
        var cb = pos.length / 3, Sb = sec[0]; pos.push(0, botY, Sb[4] || 0);
        for (j = 0; j < radial; j++) idx.push(j, j + 1, cb);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      fixSeams(g);
      return g;
    }
    /* Ren ribbekant: et rør med sirkulært snitt (r) lagt rundt et superellipse-snitt (a, b, n) i høyde y. */
    function ribBand(a, b, n, y, r, zc, radial) {
      var sec = [], m = detail >= 1 ? 5 : 4;
      for (var k = 0; k <= m; k++) {
        var ph = -Math.PI / 2 - k / m * TAU;   // nedenfra, utover, opp, innover
        sec.push([y + r * Math.sin(ph), a + r * Math.cos(ph), b + r * Math.cos(ph), n, zc]);
      }
      return loft(sec, radial);
    }
    function scaleSec(sec, k) { var o = []; for (var i = 0; i < sec.length; i++) o.push([sec[i][0], sec[i][1] * k, sec[i][2] * k, sec[i][3], sec[i][4]]); return o; }
    function secAt(sec, y) {
      if (y <= sec[0][0]) return sec[0];
      for (var i = 1; i < sec.length; i++) if (y <= sec[i][0]) {
        var p = sec[i - 1], q2 = sec[i], u = (y - p[0]) / (q2[0] - p[0]);
        return [y, lerp(p[1], q2[1], u), lerp(p[2], q2[2], u), lerp(p[3], q2[3], u), lerp(p[4] || 0, q2[4] || 0, u)];
      }
      return sec[sec.length - 1];
    }
    /* Punkt på (eller off utenfor) loft-flaten: x gitt, side +1 = foran, −1 = bak. */
    function surfPt(sec, x, y, side, off) {
      var S0 = secAt(sec, y), a = S0[1] + off, b = S0[2] + off, t = clamp(Math.abs(x) / a, 0, 1);
      return new V3(x, y, side * b * Math.pow(Math.max(0, 1 - Math.pow(t, S0[3])), 1 / S0[3]) + S0[4]);
    }

    // --- bekken (hofte-leddet): smal topp som alltid ligger inne i genseren ---
    var pelvisProf = [[0, -0.126], [0.06, -0.122], [0.104, -0.106], [0.136, -0.08], [0.146, -0.05], [0.142, -0.005], [0.128, 0.035], [0.095, 0.064], [0, 0.074]];
    var parts = [prt(lathe(scaleProf(pelvisProf, cw), ns(22, 14), 0.68), C.pants)];
    rigid('cloth', hips, parts);

    // --- mage: genseren/jakka med lett innsving i midjen og ren ribbekant nederst ---
    var bellySec = scaleSec([
      [-0.128, 0.170, 0.114, 2.4, 0], [-0.08, 0.166, 0.111, 2.4, 0], [-0.02, 0.153, 0.104, 2.3, 0.002], [0.04, 0.146, 0.100, 2.3, 0.003],
      [0.10, 0.150, 0.101, 2.3, 0.003], [0.17, 0.1635, 0.1085, 2.3, 0.002], [0.20, 0.150, 0.098, 2.2, 0.001], [0.23, 0.132, 0.088, 2.2, 0]], cw);
    parts = [];
    parts.push(prt(ribBand(0.170 * cw, 0.114 * cw, 2.4, -0.1245, 0.0115, 0, RT), C.topDark));
    rigid('cloth', spine, parts);

    // --- bryst: én loft-form – smal hals, skrå skulderlinje, avrundede skuldre som dekker skulderleddet ---
    var chestSec = scaleSec([
      [-0.11, 0.122, 0.080, 2.2, 0], [-0.06, 0.134, 0.088, 2.2, 0], [-0.025, 0.149, 0.099, 2.25, 0.001], [0.00, 0.160, 0.107, 2.3, 0.002], [0.07, 0.166, 0.110, 2.4, 0.004],
      [0.13, 0.177, 0.110, 2.5, 0.004], [0.175, 0.196, 0.106, 2.6, 0.002], [0.205, 0.213, 0.100, 2.7, 0], [0.228, 0.221, 0.094, 2.7, -0.002],
      [0.248, 0.212, 0.088, 2.6, -0.004], [0.263, 0.190, 0.082, 2.4, -0.005], [0.276, 0.152, 0.075, 2.2, -0.005], [0.287, 0.112, 0.066, 2.1, -0.005],
      [0.296, 0.076, 0.057, 2.0, -0.004], [0.301, 0.053, 0.050, 2.0, -0.004]], cw);
    function chestFrontZ(x, y, off) { return surfPt(chestSec, x, y, 1, off).z; }
    // genser/jakke: ÉN loft fra midje til hals (mage-rom), bryst og mage deler hjørner og normaler.
    // Hjørnene blandes mellom mage og bryst over fire ringer (y 0,03–0,21), så det ikke blir noen søm (AD r2 pkt. 6).
    (function () {
      var sec = [], i;
      for (i = 0; i < bellySec.length; i++) if (bellySec[i][0] <= 0.101) sec.push(bellySec[i]);
      for (i = 0; i < chestSec.length; i++) if (chestSec[i][0] >= -0.03) { var c0 = chestSec[i]; sec.push([c0[0] + 0.17, c0[1], c0[2], c0[3], c0[4]]); }
      var tg = loft(sec, RT, 0.303 + 0.17, -0.13);
      paint(tg, function (x, y, z, c) { c.set(C.top); });
      custom('cloth', tg, spine, null, null, { bone: chestShape, off: [0, 0.17, 0], w: function (x, y) { return sm((y - 0.03) / 0.18); } });
    })();
    parts = [];
    if (this.kind === 'A') {
      parts.push(prt(ribBand(0.058, 0.054, 2, 0.2945, 0.0085, -0.004, RT), C.topDark));
    } else {
      parts.push(prt(lathe([[0.052, 0.264], [0.068, 0.274], [0.07, 0.3], [0.062, 0.314], [0.054, 0.31]], RT, 0.95), C.topDark));
      var zp = [];
      for (var zy = -0.07; zy <= 0.271; zy += 0.034) zp.push(new V3(0, zy, chestFrontZ(0, zy, 0.003)));
      parts.push(prt(G(new T.TubeGeometry(new T.CatmullRomCurve3(zp), ns(12, 6), 0.005, 6, false)), C.topDark));
      // stropper: fra sekkens topp, over skuldra, ned langs brystformen og rundt sida tilbake til sekkens bunn
      for (var ss = -1; ss <= 1; ss += 2) {
        var so = 0.011;
        var sp = [new V3(0.085 * ss, 0.2, -0.17), surfPt(chestSec, 0.092 * ss, 0.25, -1, so), surfPt(chestSec, 0.098 * ss, 0.278, -1, so),
          new V3(0.102 * ss, 0.284 + so, -0.004), surfPt(chestSec, 0.105 * ss, 0.276, 1, so), surfPt(chestSec, 0.11 * ss, 0.24, 1, so),
          surfPt(chestSec, 0.117 * ss, 0.16, 1, so), surfPt(chestSec, 0.127 * ss, 0.08, 1, so), surfPt(chestSec, 0.142 * ss, 0.01, 1, so),
          surfPt(chestSec, 0.158 * ss, -0.04, 0.45, so), surfPt(chestSec, 0.16 * ss, -0.06, -0.55, so), new V3(0.12 * ss, -0.065, -0.16)];
        var strap = G(new T.TubeGeometry(new T.CatmullRomCurve3(sp), ns(20, 12), 0.0105, 4, false));
        parts.push(prt(strap, C.packDark));
      }
    }
    rigid('cloth', chestShape, parts);
    // hals-sokkel (hud) på brystet
    rigid('skin', chest, [prt(at(ell(0.049, 0.04, 0.047, ns(12, 8), ns(8, 5)), 0, 0.27, -0.004), C.skin)]);
    // nakke (strekkes mellom bryst og hode)
    rigid('skin', neck, [prt(at(G(new T.CylinderGeometry(0.045, 0.045, 1, ns(20, 10), 1, true)), 0, 0.5, 0), C.skin)]);

    // --- armer: overarmen starter inne i skulderformen; kule i albuen gir rund bøy ---
    for (ai = 0; ai < 2; ai++) {
      var A = arms[ai], s = A.s;
      // like radier i albuen (overarm, kule og underarm 0,0425) – ingen trinn (AD r2 pkt. 6); færre segmenter (pkt. 13)
      rigid('cloth', A.sh, [prt(taper(0.044, 0.0425, 0.28, ns(14, 8), ns(3, 2)), C.top)]);
      rigid('cloth', A.el, [
        prt(ell(0.0425, 0.0425, 0.0425, ns(10, 8), ns(6, 4)), C.top),
        prt(taper(0.0425, 0.036, 0.195, ns(16, 8), ns(2, 2)), C.top),
        prt(lathe([[0.028, -0.239], [0.034, -0.238], [0.0395, -0.233], [0.0412, -0.222], [0.0412, -0.2], [0.0385, -0.191], [0.035, -0.188]], ns(20, 10)), C.topDark)
      ]);
      // hånd og håndledd: eget loft-mesh per hånd (se «hender» lenger ned og ART-hender.md)
    }
    // --- bein ---
    for (li = 0; li < 2; li++) {
      var L = legs[li];
      rigid('cloth', L.hj, [prt(taper(0.064, 0.0565, 0.42, ns(14, 8), ns(2, 2)), C.pants)]);
      // kule i kneet med samme radius som lår og legg: runde bøyer uten trinn
      rigid('cloth', L.kn, [prt(ell(0.0565, 0.0565, 0.0565, ns(10, 8), ns(6, 4)), C.pants)]);
      if (this.kind === 'B') {
        parts = [prt(lathe([[0.051, -0.262], [0.0545, -0.18], [0.056, -0.06], [0.056 * 0.92, 0.0224], [0.056 * 0.38, 0.0518], [0, 0.056]], ns(10, 8)), C.pants),
                 prt(lathe([[0, -0.456], [0.03, -0.45], [0.05, -0.425], [0.057, -0.4], [0.058, -0.33], [0.056, -0.272], [0.048, -0.258], [0, -0.256]], ns(10, 8)), C.shoe)];
      } else parts = [prt(taper(0.0565, 0.046, 0.41, ns(12, 8), ns(2, 2)), C.pants)];
      rigid('cloth', L.kn, parts);
      var bw = this.kind === 'B' ? 1.08 : 1;
      rigid('cloth', L.an, [
        prt(at(supEll(0.05 * bw, 0.037 * bw, 0.1225, 2.6, ns(10, 6), ns(8, 4)), 0, -0.021, 0.058), C.shoe),
        prt(at(supEll(0.054 * bw, 0.0125, 0.1285, 3.2, ns(10, 6), ns(4, 3)), 0, -0.0475, 0.06), C.sole)
      ]);
    }

    /* ================= HODE ================= */
    var cSkin = new T.Color(C.skin);
    // --- hodeskall med kinnrødme og litt mørkere krok under haka ---
    function headMap(x, y, z, o) {
      // fordel hjørnene tettere rundt ansiktet (asimut nær 0, høyde nær øynene)
      var az = Math.atan2(x, z), el = Math.asin(clamp(y, -1, 1));
      var aw = (az < 0 ? -1 : 1) * Math.PI * Math.pow(Math.abs(az) / Math.PI, 1.55);
      var ew = (el < 0 ? -1 : 1) * (Math.PI / 2) * Math.pow(Math.abs(el) / (Math.PI / 2), 1.3);
      return headPoint(Math.cos(ew) * Math.sin(aw), Math.sin(ew), Math.cos(ew) * Math.cos(aw), o);
    }
    // 30 x 24 (asimut-fordelingen samler hjørnene foran; bakhodet får færre)
    var headGeo = deformSphere(nh(26, 16), nh(20, 12), headMap);
    // Normaler: beregnet fra nettet og glattet over sømmen (deformSphere). Analytiske normaler fra headPoint ble
    // prøvd (AD r2 pkt. 4), men de viser formfunksjonens små knekker (øyehule, superellipse) som flekker –
    // nettets normaler er jevnere og brukes derfor.
    paint(headGeo, function (x, y, z, c) {
      c.copy(cSkin);
      var bl = gauss((Math.abs(x) - 0.062) * (Math.abs(x) - 0.062) + (y + 0.045) * (y + 0.045), 0.017) * sm((z - 0.03) / 0.04);
      if (bl > 0.01) mix(c, c, C.blush, bl * 0.42);
      var ao = sm((-y - 0.085) / 0.03) * sm((0.07 - z) / 0.08);
      var sock = gauss((Math.abs(x) - EYE.x) * (Math.abs(x) - EYE.x) + (y - EYE.y) * (y - EYE.y), 0.022) * sm((z - 0.05) / 0.03);
      c.multiplyScalar(1 - 0.12 * ao - 0.06 * sock);
    });
    custom('skin', headGeo, head);
    // ører, nese
    parts = [];
    for (var es2 = -1; es2 <= 1; es2 += 2) {
      // 15 % mindre, toppen i brynhoyde (AD r2 pkt. 9)
      var eg2 = ell(0.0106, 0.0196, 0.0153, ns(10, 6), ns(8, 5)); eg2.rotateY(0.4 * es2); eg2.rotateZ(-0.1 * es2); at(eg2, 0.1125 * es2, 0.026, -0.032);
      parts.push(prt(eg2, C.skin, 0.97));
    }
    var nz = surfZ(0, -0.03);
    // nese: liten kile med rygg som gar inn mot neseroten (ikke en paklistret skive)
    var noseG = deformSphere(ns(12, 8), ns(10, 6), function (x, y, z, o) {
      var v = (y + 1) / 2;
      o.x = x * 0.0118 * (1 - 0.55 * v) * (1 - 0.25 * Math.max(0, z));
      o.y = y * 0.0175;
      o.z = z * (z > 0 ? 0.0118 * (0.75 + 0.25 * (1 - v)) : 0.008) - 0.002 * v;
      return o;
    });
    parts.push(prt(at(noseG, 0, -0.022, nz - 0.0045), C.skin));
    rigid('skin', head, parts);

    // --- øyne: eple med iris og pupill i samme flate (ringer om fremre pol), glossy ---
    var cIris = new T.Color(C.iris), cIrisD = new T.Color(C.irisDark), cWhite = new T.Color('#f6f2ea'), cPup = new T.Color('#0d0b0a');
    var cIrisL = cIris.clone().lerp(new T.Color('#c9935a'), 0.25);
    var eyeRings = [ // [vinkel i grader, farge, ledd (0 = eple, 1 = pupill, 2 = iris)]
      [0, cPup, 1], [8, cPup, 1], [14.2, cPup, 1], [15.2, cIrisD, 1], [20, cIris, 2], [26, cIrisL, 2], [30.6, cIris, 2], [31.6, cIrisD, 2], [32.4, cWhite, 0],
      [46, cWhite, 0], [64, cWhite, 0], [80, cWhite, 0], [95, cWhite, 0]
    ];
    function eyeGeo() {
      var seg = nh(14, 10), pos = [], nor = [], col = [], vb = [], idx = [], r, k;
      for (r = 0; r < eyeRings.length; r++) {
        var a = eyeRings[r][0] * DEG, cc = eyeRings[r][1], shade = r >= eyeRings.length - 1 ? 0.94 : 1;
        var cnt = r === 0 ? 1 : seg;
        for (k = 0; k < cnt; k++) {
          var ph = k / seg * TAU;
          var x = Math.sin(a) * Math.cos(ph), y = Math.sin(a) * Math.sin(ph), z = Math.cos(a);
          pos.push(x, y, z); nor.push(x, y, z); col.push(cc.r * shade, cc.g * shade, cc.b * shade); vb.push(eyeRings[r][2]);
        }
      }
      for (k = 0; k < seg; k++) idx.push(0, 1 + k, 1 + (k + 1) % seg);
      for (r = 1; r < eyeRings.length - 1; r++) {
        var b0 = 1 + (r - 1) * seg, b1 = 1 + r * seg;
        for (k = 0; k < seg; k++) {
          var k2 = (k + 1) % seg;
          idx.push(b0 + k, b1 + k, b1 + k2, b0 + k, b1 + k2, b0 + k2);
        }
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      return { g: g, vb: vb };
    }
    for (ei = 0; ei < 2; ei++) {
      var eGeo = eyeGeo();
      custom('eye', eGeo.g, eyes[ei].ball, eGeo.vb, [eyes[ei].ball, eyes[ei].pupil, eyes[ei].iris]);
      // lite hoylys (fast i oyegruppa - speiler lyset, flytter seg ikke med blikket), oppe til venstre over iris
      var hl = new T.CircleGeometry(0.085, 10), hd2 = new V3(-0.17, 0.2, 0.96).normalize();
      hl.lookAt(hd2); hl.translate(hd2.x * 1.012, hd2.y * 1.012, hd2.z * 1.012);
      hl.deleteAttribute('uv');
      paint(hl, function (x, y, z, c) { c.setRGB(1, 1, 1); });
      custom('eye', hl, eyes[ei].g);
    }
    // --- øyelokk: kuleskall (enhetsrom, skaleres av øyegruppa) som roterer om øyets tverrakse ---
    var cLash = new T.Color(C.lash), cLidL = cSkin.clone().multiplyScalar(0.93);
    function lidGeo(upper) {
      // α: vinkel i yz-planet fra +z (0 = lokkanten). Øvre lokk går oppover (+), nedre nedover (−).
      var rings = upper
        ? [[0, 1.0, cLash], [3.5, 1.045, cLash], [7, 1.055, cSkin], [22, 1.045, cSkin], [50, 0.93, cSkin], [100, 0.8, cSkin]]
        : [[0, 1.0, cLidL], [4, 1.03, cLidL], [9, 1.04, cSkin], [30, 1.0, cSkin], [70, 0.85, cSkin]];
      var seg = nh(14, 8), pos = [], nor = [], col = [], idx = [], i, j, sg2 = upper ? 1 : -1;
      for (i = 0; i < rings.length; i++) {
        var al = rings[i][0] * DEG * sg2, rr = rings[i][1], cc = rings[i][2];
        for (j = 0; j <= seg; j++) {
          var be = -Math.PI / 2 + Math.PI * j / seg;
          var nx = Math.sin(be), ny = Math.cos(be) * Math.sin(al), nz2 = Math.cos(be) * Math.cos(al);
          // normalene vippes mot ansiktets retning, så lokket får samme lys som huden rundt (ingen lys «pølse», AD r2 pkt. 16)
          var fx = nx * 0.45, fy = ny * 0.45 + 0.15, fz = nz2 * 0.45 + 0.55, fl = Math.sqrt(fx * fx + fy * fy + fz * fz);
          pos.push(nx * rr, ny * rr, nz2 * rr); nor.push(fx / fl, fy / fl, fz / fl); col.push(cc.r, cc.g, cc.b);
        }
      }
      for (i = 0; i < rings.length - 1; i++) {
        for (j = 0; j < seg; j++) {
          var a0 = i * (seg + 1) + j, a1 = a0 + 1, b0 = a0 + seg + 1, b1 = b0 + 1;
          if (upper) idx.push(a0, a1, b1, a0, b1, b0); else idx.push(a0, b1, a1, a0, b0, b1);
        }
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      return g;
    }
    for (ei = 0; ei < 2; ei++) {
      custom('face', lidGeo(true), eyes[ei].lidU);
      custom('face', lidGeo(false), eyes[ei].lidL);
      if (this.kind === 'A' && detail >= 1) {
        // to små vippe-flikker i ytre øyekrok (enhetsrom – følger øvre lokk)
        var lp = [], lsd = eyes[ei].s;
        for (var lf = 0; lf < 2; lf++) {
          var lb = (lf === 0 ? 58 : 76) * DEG * lsd;
          var lg = taper(0.11, 0.035, 0.42, ns(5, 4), 1);
          lg.rotateZ(lsd * (lf === 0 ? 2.2 : 1.85));
          lg.rotateX(-0.25);
          at(lg, Math.sin(lb) * 1.04, 0.02, Math.cos(lb) * 1.04);
          lp.push(prt(lg, C.lash));
        }
        rigid('face', eyes[ei].lidU, lp);
      }
    }
    // --- bryn: buede, avsmalnende kapsler som følger panna ---
    for (bi = 0; bi < 2; bi++) {
      var Br = brows[bi];
      var bg = look.capsule(0.0058, 0.036, ns(8, 4), capS);
      bg.rotateZ(Math.PI / 2);
      var bp = bg.attributes.position;
      for (var vi = 0; vi < bp.count; vi++) {
        var vx = bp.getX(vi), vy = bp.getY(vi), vz = bp.getZ(vi);
        var t = vx / 0.0235, tap = 1 - (Br.s * vx > 0 ? 0.62 * t * t : 0.18 * t * t);      // smalner mot tinningen
        var dz = surfZ(Br.x + vx, Br.y) - surfZ(Br.x, Br.y);
        bp.setXYZ(vi, vx, vy * tap + 0.0034 * (1 - t * t), vz * tap + dz);
      }
      bg.computeVertexNormals();
      rigid('face', Br.j, [prt(bg, C.brow)]);
    }

    // --- munn: dynamisk stripe i ansiktsflaten (skrives om hvert bilde) ---
    var MC = 9;                      // kolonner
    var mPos = new Float32Array(MC * 8 * 3), mNor = new Float32Array(MC * 8 * 3), mCol = new Float32Array(MC * 8 * 3), mIdx = [];
    var cLip = new T.Color(C.lip), cCav = new T.Color('#3a1512'), cTeeth = new T.Color('#f3eee4');
    var rowCol = [cLip, cLip, cTeeth, cTeeth, cCav, cCav, cLip, cLip];
    for (var mc = 0; mc < MC; mc++) for (var mr = 0; mr < 8; mr++) {
      var mi = (mc * 8 + mr) * 3, rc = rowCol[mr];
      mCol[mi] = rc.r; mCol[mi + 1] = rc.g; mCol[mi + 2] = rc.b; mNor[mi + 2] = 1;
    }
    for (mc = 0; mc < MC - 1; mc++) {
      for (var band = 0; band < 4; band++) {
        var r0 = band * 2, a0m = mc * 8 + r0, a1m = mc * 8 + r0 + 1, b0m = (mc + 1) * 8 + r0, b1m = (mc + 1) * 8 + r0 + 1;
        mIdx.push(a0m, a1m, b1m, a0m, b1m, b0m);
      }
    }
    var mouthGeo = new T.BufferGeometry();
    mouthGeo.setAttribute('position', new T.BufferAttribute(mPos, 3));
    mouthGeo.setAttribute('normal', new T.BufferAttribute(mNor, 3));
    mouthGeo.setAttribute('color', new T.BufferAttribute(mCol, 3));
    mouthGeo.setIndex(mIdx);
    this._mouthEntry = custom('skin', mouthGeo, head);
    this._mouthPos = mPos; this._mouthNor = mNor; this._MC = MC;
    // oppslagstabell for ansiktsflaten rundt munnen
    var LX = 21, LY = 15, lx0 = -0.05, lx1 = 0.05, ly0 = -0.108, ly1 = -0.035;
    var lut = new Float32Array(LX * LY);
    for (var iy = 0; iy < LY; iy++) for (var ix = 0; ix < LX; ix++) lut[iy * LX + ix] = surfZ(lerp(lx0, lx1, ix / (LX - 1)), lerp(ly0, ly1, iy / (LY - 1)));
    this._lut = { d: lut, nx: LX, ny: LY, x0: lx0, x1: lx1, y0: ly0, y1: ly1 };

    /* ---------- hår / lue ---------- */
    var cHair = new T.Color(C.hair);
    function tab(tb, x) {
      // Catmull-Rom gjennom tabellen (ren kurve, ingen knekk i hårlinja); endene er like (periodisk asimut)
      var n = tb.length;
      for (var i = 1; i < n; i++) if (x <= tb[i][0]) {
        var a = tb[i - 1], b = tb[i], t = (x - a[0]) / (b[0] - a[0]);
        var p0 = i - 2 >= 0 ? tb[i - 2][1] : tb[n - 2][1], p3 = i + 1 < n ? tb[i + 1][1] : tb[1][1];
        var t2 = t * t, t3 = t2 * t;
        return 0.5 * (2 * a[1] + (-p0 + b[1]) * t + (2 * p0 - 5 * a[1] + 4 * b[1] - p3) * t2 + (-p0 + 3 * a[1] - 3 * b[1] + p3) * t3);
      }
      return tb[n - 1][1];
    }
    /* Hårkalott som følger hodeformen: rader fra uyTop ned til hårlinja (asimut-tabell i enhets-y),
     * pluss to rader som bretter kanten inn under, slik at kanten blir myk og følger linja eksakt. */
    function hairCap(HLtab, uyTop, thickFn, cols, rows, colorFn) {
      var pos = [], idx = [], nr = rows + 2, i, j, e, off, hl;
      var eTop = Math.asin(clamp(uyTop, -1, 1));
      for (j = 0; j <= cols; j++) {
        var ph = -Math.PI + TAU * j / cols, azd = ph / DEG;
        hl = Math.min(tab(HLtab, azd), uyTop - 0.06);
        var eH = Math.asin(clamp(hl, -0.99, 0.99));
        for (i = 0; i < nr; i++) {
          if (i < rows) { var t = i / (rows - 1); e = lerp(eTop, eH, Math.pow(t, 0.85)); off = thickFn(Math.sin(e), azd) * (i === rows - 1 ? 0.7 : 1); }
          else if (i === rows) { e = eH - 1.2 * DEG; off = 0.0025; }
          else { e = eH + 2.2 * DEG; off = -0.003; }
          var ux = Math.cos(e) * Math.sin(ph), uy = Math.sin(e), uz = Math.cos(e) * Math.cos(ph);
          headPoint(ux, uy, uz, _hp);
          var rx = _hp.x - HC.x, ry = _hp.y - HC.y, rz = _hp.z - HC.z, rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
          pos.push(_hp.x + rx / rl * off, _hp.y + ry / rl * off, _hp.z + rz / rl * off);
        }
      }
      for (j = 0; j < cols; j++) for (i = 0; i < nr - 1; i++) {
        var a0 = j * nr + i, b0 = (j + 1) * nr + i;
        idx.push(a0, b0 + 1, b0, a0, a0 + 1, b0 + 1);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      // sjekk vindingen mot radial retning (snu ved behov)
      var jm = Math.floor(cols / 2), im = Math.floor(rows / 2);
      var A0 = (jm * nr + im) * 3, B0 = ((jm + 1) * nr + im) * 3, B1 = B0 + 3;
      var ax = pos[B1] - pos[A0], ay = pos[B1 + 1] - pos[A0 + 1], az = pos[B1 + 2] - pos[A0 + 2];
      var bx = pos[B0] - pos[A0], by = pos[B0 + 1] - pos[A0 + 1], bz = pos[B0 + 2] - pos[A0 + 2];
      var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      if (nx * (pos[A0] - HC.x) + ny * (pos[A0 + 1] - HC.y) + nz * (pos[A0 + 2] - HC.z) < 0) {
        for (i = 0; i < idx.length; i += 3) { var tmp = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp; }
      }
      g.setIndex(idx);
      g.computeVertexNormals();
      fixSeams(g);
      paint(g, colorFn);
      return g;
    }
    if (K.hair === 'hestehale') {
      // sideskill på hennes venstre side (+x); luggen feier mot høyre
      var HL = [[-180, -0.62], [-150, -0.6], [-124, -0.44], [-106, -0.3], [-92, -0.14], [-80, 0.04], [-66, 0.17], [-50, 0.26], [-34, 0.32], [-16, 0.36], [0, 0.39],
        [12, 0.43], [21, 0.5], [28, 0.6], [36, 0.53], [52, 0.36], [68, 0.2], [80, 0.04], [92, -0.14], [106, -0.3], [124, -0.44], [150, -0.6], [180, -0.62]];
      var hairGeo = hairCap(HL, 1, function (uy, azd) {
        var front = sm((90 - Math.abs(azd)) / 60);
        var side = gauss((Math.abs(azd) - 100) * (Math.abs(azd) - 100), 30) * sm((0.3 - uy) / 0.4);
        var t = 0.0085 + 0.0065 * sm((uy + 0.2) / 0.8) * (1 - sm((uy - 0.55) / 0.4)) + 0.004 * front * sm((0.75 - uy) / 0.3) + 0.006 * side;
        t -= 0.0035 * gauss((azd - 28) * (azd - 28), 6) * sm((uy - 0.5) / 0.2);       // skill
        return t;
      }, nh(36, 22), nh(10, 7), function (x, y, z, c) { c.copy(cHair).multiplyScalar(1 - 0.08 * sm((0.01 - y) / 0.09)); });
      custom('hair', hairGeo, head);
      // lokker foran ørene
      parts = [];
      for (var ls2 = -1; ls2 <= 1; ls2 += 2) {
        // flat tunge som folger tinningen (AD r2 pkt. 9): tynn i x, ligger tett pa hudflaten
        var lk = taper(0.0145, 0.005, 0.078, ns(12, 7), 3);
        lk.scale(0.36, 1, 1); lk.rotateZ(-0.12 * ls2); lk.rotateX(0.16); lk.rotateY(0.42 * ls2);
        parts.push(prt(at(lk, (surfX(0.02, 0.046) + 0.003) * ls2, 0.05, 0.046), C.hair));
      }
      rigid('hair', head, parts);
      // hestehale: strikk + tre ledd
      rigid('hair', pony[0], [
        prt(at(ell(0.031, 0.027, 0.031, ns(10, 6), ns(6, 4)), 0, 0.006, 0), C.hair),
        prt(at(G(new T.TorusGeometry(0.0215, 0.0088, ns(4, 3), ns(10, 6))).rotateX(Math.PI / 2), 0, -0.006, 0), C.tie),
        prt(lathe([[0, -0.08], [0.022, -0.073], [0.034, -0.046], [0.035, -0.02], [0.026, -0.004], [0, 0.004]], ns(14, 8), 0.84), C.hair)
      ]);
      rigid('hair', pony[1], [prt(lathe([[0, -0.086], [0.022, -0.077], [0.033, -0.046], [0.032, -0.014], [0.025, 0.0], [0, 0.01]], ns(14, 8), 0.84), C.hair)]);
      rigid('hair', pony[2], [prt(lathe([[0, -0.074], [0.007, -0.066], [0.018, -0.042], [0.025, -0.016], [0.023, 0.0], [0, 0.01]], ns(14, 8), 0.84), C.hair)]);
    } else {
      // strikkelue: kuppel + tykk, myk brett i ett lathe-profil, vippet (bak lavere)
      var cHat = new T.Color(C.hat);
      var hatProf = [[0.104, 0.038], [0.124, 0.040], [0.135, 0.050], [0.1395, 0.066], [0.138, 0.082], [0.131, 0.095], [0.124, 0.099],
        [0.122, 0.11], [0.114, 0.127], [0.099, 0.144], [0.076, 0.157], [0.046, 0.1645], [0.016, 0.168], [0, 0.1685]];
      var hatGeo = lathe(hatProf, nh(32, 12));          // ≥ 32 segmenter (glatt brett, ingen skyggestriper)
      paint(hatGeo, function (x, y, z, c) {
        var rib = 0.5 + 0.5 * Math.cos(Math.atan2(x, z) * 18);
        c.copy(cHat).multiplyScalar(0.94 + 0.09 * rib * (y > 0.1 ? 0.6 : 1));
        if (y < 0.1) c.multiplyScalar(1.06);
      });
      hatGeo.translate(0, 0, HC.z);
      hatGeo.rotateX(-0.14);
      hatGeo.translate(0, 0.008, 0);
      custom('hair', hatGeo, head);
      // hår i nakken og ved ørene – en del av luekanten
      var HLb = [[-180, -0.5], [-145, -0.46], [-118, -0.2], [-102, 0.0], [-88, 0.14], [-70, 0.3], [70, 0.3], [88, 0.14], [102, 0.0], [118, -0.2], [145, -0.46], [180, -0.5]];
      var napeGeo = hairCap(HLb, 0.42, function (uy, azd) { return lerp(-0.04, 0.0045 + 0.002 * sm((uy + 0.2) / 0.5), sm((Math.abs(azd) - 48) / 12)); }, nh(30, 20), nh(5, 3),
        function (x, y, z, c) { c.copy(cHair).multiplyScalar(1 - 0.1 * sm((-0.02 - y) / 0.06)); });
      custom('hair', napeGeo, head);
      // dusk
      var pomGeo = deformSphere(ns(16, 10), ns(12, 8), function (x, y, z, o) {
        var bump = 1 + 0.07 * Math.sin(x * 11 + y * 7) * Math.sin(z * 9 - y * 5) + 0.04 * Math.sin(x * 23 + z * 19);
        o.x = x * 0.035 * bump; o.y = y * 0.033 * bump; o.z = z * 0.035 * bump; return o;
      });
      var cPom = new T.Color(C.pom);
      paint(pomGeo, function (x, y, z, c) { c.copy(cPom).multiplyScalar(0.9 + 0.12 * (0.5 + 0.5 * Math.sin(x * 400 + z * 300))); });
      pomGeo.translate(0, 0.03, 0);
      custom('hair', pomGeo, dusk);
    }

    /* ---------- ryggsekk ---------- */
    if (pack) {
      rigid('cloth', pack, [
        prt(at(supEll(0.135, 0.165, 0.065, 2.8, ns(10, 6), ns(8, 4)), 0, 0, -0.06), C.pack),
        prt(at(supEll(0.143, 0.036, 0.073, 2.6, ns(10, 6), ns(5, 4)), 0, 0.15, -0.064), C.packDark),
        prt(at(supEll(0.095, 0.06, 0.026, 2.6, ns(8, 6), ns(5, 4)), 0, -0.07, -0.13), C.pack, 0.9)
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
      if (!detailMesh && look.shadowInset) look.shadowInset(sk.mesh, { skin: 0.022, hair: 0.016, cloth: 0.009 }[meshOrder[mo][0]] || 0.01);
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
    var rp = new Float32Array(nv * 3), rn = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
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
      if (e.blend) {
        for (j = 0; j < cnt; j++) {
          var wj = e.blend.w[j];
          if (wj > 1e-4) blends.push(vo + j, e.blend.b, wj, p.getX(j) - e.blend.off[0], p.getY(j) - e.blend.off[1], p.getZ(j) - e.blend.off[2]);
        }
      }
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
      A.sh.position.y = 0.21 + 0.0015 * idle * brU;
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
    v.set(0, -0.085, -0.03);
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
    var upEdge = (lidU >= 0 ? lerp(44, -14, Math.pow(lidU, 0.6)) : 44 - 30 * lidU) * DEG + Math.min(0, eP) * 0.55 + Math.max(0, eP) * 0.35;
    var loEdge = lerp(-50, -20, lidL) * DEG + Math.min(0, eP) * 0.4;
    upEdge = lerp(upEdge, -16 * DEG, blink);
    loEdge = lerp(loEdge, Math.max(loEdge, -24 * DEG), blink);
    if (upEdge < loEdge + 2 * DEG) upEdge = loEdge + 2 * DEG;
    // iris klemmes så den aldri forsvinner bak lokkene
    eP = clamp(eP, loEdge + 12 * DEG, Math.max(loEdge + 12 * DEG, upEdge - 4 * DEG));
    var pupil = clamp(num(M.pupil, 1), 0.5, 1.4);
    var pk = Math.sin(14.7 * DEG * pupil) / Math.sin(14.7 * DEG);
    var ik = clamp(num(M.iris, 1), 0.6, 1.1);          // redd: mindre iris, hvitt rundt hele (AD r2 pkt. 5)
    pk *= ik;
    for (var e = 0; e < 2; e++) {
      var E = this.eyes[e];
      E.ball.rotation.set(-eP, eY - E.s * EYE.yaw, 0);
      E.iris.scale.set(ik, ik, 1 + (1 - ik) * 0.12);
      E.pupil.scale.set(pk / ik, pk / ik, 1);
      E.lidU.rotation.set(-upEdge, 0, 0);
      E.lidL.rotation.set(-loEdge, 0, 0);
    }
    // --- bryn ---
    var brow = num(M.brow, 0), browY = num(M.browY, 0) + speak * 0.004 * browPulse, browX = num(M.browX, 0);
    for (var b = 0; b < 2; b++) {
      var B = this.brows[b];
      B.j.position.set(B.x - B.s * browX, B.y + browY, B.z + Math.max(0, -browY) * 0.12);
      B.j.rotation.set(0, 0, B.s * brow * 0.9);
    }
    // --- munn ---
    var open = clamp(num(M.open, 0) + speak * syl * 0.55, 0, 1.2);
    var width = num(M.width, 1) * (1 - 0.14 * speak * syl) + 0.05 * speak * (1 - syl) * (speak > 0.01 ? 1 : 0);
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

  /* Skriv munnens hjørner (hode-rom) inn i hvilestillingen til hud-meshet. */
  Figure.prototype._mouth = function (curve, open, width, cheek) {
    var MC = this._MC, P = this._mouthPos, N = this._mouthNor;
    var y0 = -0.071 + 0.0015 * cheek, hw = 0.0205 * width;
    var op = clamp(open, 0, 1.2);
    var round = sm((1.0 - width) / 0.35);            // smal munn → rundere åpning
    var rows = this._rows || (this._rows = new Float64Array(8));
    for (var c = 0; c < MC; c++) {
      var t = (c / (MC - 1)) * 2 - 1, t2 = t * t;
      var x = t * hw;
      var yU = y0 + 0.0105 * curve * t2 - 0.0022 * curve + 0.0016 * op * (1 - t2);
      var ex = lerp(0.75, 0.5, round);
      var gap = op * lerp(0.019, 0.016, round) * Math.pow(Math.max(0, 1 - t2), ex);
      var yL = yU - gap;
      var thU = 0.0029 * Math.sqrt(Math.max(0, 1 - t2 * t2)) + 0.0006;
      var thL = 0.0036 * Math.sqrt(Math.max(0, 1 - t2 * t2)) + 0.0006;
      var teeth = Math.min(gap * 0.55, 0.0055) * sm((op - 0.12) / 0.12) * Math.sqrt(Math.max(0, 1 - t2 * t2));
      rows[0] = yU + thU; rows[1] = yU; rows[2] = yU; rows[3] = yU - teeth; rows[4] = yU - teeth; rows[5] = yL; rows[6] = yL; rows[7] = yL - thL;
      for (var r = 0; r < 8; r++) {
        var y = rows[r];
        var z = this._lutZ(x, y) + 0.0013 - (r >= 2 && r <= 5 ? 0.0003 : 0);
        var o = (c * 8 + r) * 3;
        P[o] = x; P[o + 1] = y; P[o + 2] = z;
        var gx = (this._lutZ(x + 0.002, y) - this._lutZ(x - 0.002, y)) / 0.004;
        var gy = (this._lutZ(x, y + 0.002) - this._lutZ(x, y - 0.002)) / 0.004;
        var nl = 1 / Math.sqrt(gx * gx + gy * gy + 1);
        N[o] = -gx * nl; N[o + 1] = -gy * nl; N[o + 2] = nl;
      }
    }
    // kopier inn i hud-bøttas hvilearrays
    var sk = this._mouthSkin, e = this._mouthEntry;
    if (!sk) return;
    var st = e.start * 3, n = MC * 8 * 3;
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
