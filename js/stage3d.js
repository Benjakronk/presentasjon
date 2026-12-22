/* Filmens virkemidler – stage3d.js (eier: stage)
 * Rent bibliotek: Film.stage3d = { isSupported, initStage }.
 * Ingen selvstart, ingen tastelyttere, ingen lyttere på slidechange.
 * Avhenger av window.THREE (vendor/three.global.js, r170) og Film.shots (js/shots.js).
 * Bruker js/look.js (FilmLook), js/figures.js (FilmFigures) og js/world.js (FilmWorld) når de finnes;
 * mangler eller feiler én av dem, brukes reserven her (legacyLook, LegacyFigure, legacyBuildWorld). Se ART.md §6.
 * Se PLAN.md §4.5–4.7.
 */
window.Film = window.Film || {};
(function () {
  'use strict';

  /* =====================================================================
   * 0. Små hjelpere
   * ===================================================================== */
  var DEG = Math.PI / 180;
  var SENSOR_H = 20.25;
  var ASPECT = 16 / 9;
  var STRIDE_WALK = 1.35, STRIDE_RUN = 2.3;
  var WALK_SPEED = 1.6;
  var WALK_AVG = 1.3, WALK_RAMP = 0.2;   // gange i overganger: snittfart og rampeandel (toppfart 1,3/0,8 ≈ 1,6 m/s)

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function lerpAng(a, b, t) { var d = ((((b - a) % 360) + 540) % 360) - 180; return a + d * t; }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeInOutD(t) { return t < 0.5 ? 12 * t * t : 12 * (1 - t) * (1 - t); }
  /* 'ramp': kort opp- og nedrampe (andel r i hver ende, jevn akselerasjon) og konstant fart imellom –
     rolig gange i følgekjøring/panorering (AD r2 pkt. 2: toppfart 1/(1−r) i stedet for 1,875 × snittet). */
  function easeRamp(x, r) {
    var v = 1 / (1 - r);
    if (x <= 0) return 0; if (x >= 1) return 1;
    if (x < r) return v * x * x / (2 * r);
    if (x > 1 - r) { var y = 1 - x; return 1 - v * y * y / (2 * r); }
    return v * (x - r / 2);
  }
  function easeRampD(x, r) { var v = 1 / (1 - r); return x < r ? v * x / r : (x > 1 - r ? v * (1 - x) / r : v); }
  function moveEase(mv, x) { return mv.ease === 'linear' ? x : mv.ease === 'ramp' ? easeRamp(x, mv.ramp || 0.13) : easeInOut(x); }
  function moveEaseD(mv, x) { return mv.ease === 'linear' ? 1 : mv.ease === 'ramp' ? easeRampD(x, mv.ramp || 0.13) : easeInOutD(x); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function len3(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
  function dist3(a, b) { return len3(sub3(a, b)); }
  function distXZ(a, b) { var dx = a[0] - b[0], dz = a[2] - b[2]; return Math.sqrt(dx * dx + dz * dz); }
  function damp(k, dt) { return 1 - Math.exp(-k * dt); }
  function isArr3(v) { return Array.isArray(v) && v.length >= 3; }
  function headingDeg(dx, dz) { return Math.atan2(dx, dz) / DEG; }
  function fovFromFocal(f) { return 2 * Math.atan(SENSOR_H / 2 / f) / DEG; }
  function fmt1(x) { return (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  function warn(msg) { try { console.warn('[Film] ' + msg); } catch (e) { /* stille */ } }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function timeToMin(s) {
    if (typeof s === 'number') return s;
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
    return m ? (+m[1] % 12) * 60 + (+m[2]) : 610;
  }
  function segPointDist(a, b, p) {
    var ab = sub3(b, a), ap = sub3(p, a);
    var l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
    var t = l2 > 1e-9 ? clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2, 0, 1) : 0;
    return { d: dist3(lerp3(a, b, t), p), t: t };
  }
  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  /* Fargeverdier holdes som lineære [r,g,b] (THREE sin arbeidsfargerom). */
  var _colCache = {};
  function lin(hex) {
    if (Array.isArray(hex)) return hex.slice();
    var k = String(hex);
    if (!_colCache[k]) { var c = new window.THREE.Color(k); _colCache[k] = [c.r, c.g, c.b]; }
    return _colCache[k].slice();
  }

  /* =====================================================================
   * 1. Tabeller: lysmiljø, poser, ansiktsuttrykk
   * ===================================================================== */
  /* night: 0 dag … 1 natt (himmel, stjerner, kulisser i world.js); studio: 1 = svart lysstudio */
  var ENVS = {
    dag:      { sunPos: [8, 10.5, 9],   sunCol: '#ffdcab', sunI: 3.7, sky: '#b9d5ff', ground: '#c79a6c', amb: 0.62,
                bg: '#6fb2ec', fog: '#cfe2f2', fogNear: 45, fogFar: 170, lamps: 0, windows: 0, night: 0, studio: 0 },
    skumring: { sunPos: [22, 3.2, 7],  sunCol: '#ff9d6b', sunI: 1.4, sky: '#7690f0', ground: '#665266', amb: 0.62,
                bg: '#6f78c4', fog: '#9a8fc8', fogNear: 30, fogFar: 130, lamps: 1, windows: 0.6, night: 0.35, studio: 0 },
    natt:     { sunPos: [-10, 14, 8],  sunCol: '#93b0ff', sunI: 0.75, sky: '#31498c', ground: '#1a1a30', amb: 0.26,
                bg: '#0d1a3c', fog: '#12204a', fogNear: 25, fogFar: 95, lamps: 1, windows: 1, night: 1, studio: 0 },
    studio:   { sunPos: [8, 12, 6],    sunCol: '#ffffff', sunI: 0, sky: '#ffffff', ground: '#ffffff', amb: 0.05,
                bg: '#040405', fog: '#040405', fogNear: 60, fogFar: 400, lamps: 0, windows: 0, night: 0, studio: 1 }
  };
  var AMB_SCALE = 2.1;     // ambient 0..1 → hemisfærelys
  var LAMP_SCALE = 3.3;    // key/fill/back-styrke → spotlys (decay 0)
  var RIM_K = 0.20;        // baklysstyrke → kantlysets styrke på figurene (look.setFigureLight)

  /* Reservetabeller (brukes bare når js/figures.js mangler eller er ugyldig). */
  var LEGACY_POSE_KEYS = ['hip', 'hipZ', 'lean', 'thighL', 'thighR', 'kneeL', 'kneeR', 'armL', 'armR', 'outL', 'outR', 'elbowL', 'elbowR'];
  var LEGACY_POSES = {
    staa:  { hip: 0.92, hipZ: 0, lean: 0, thighL: 0, thighR: 0, kneeL: 0.02, kneeR: 0.02, armL: 0.04, armR: 0.04, outL: 0.09, outR: 0.09, elbowL: -0.12, elbowR: -0.12 },
    gaa:   { hip: 0.92, hipZ: 0, lean: 0.02, thighL: 0, thighR: 0, kneeL: 0.05, kneeR: 0.05, armL: 0.02, armR: 0.02, outL: 0.08, outR: 0.08, elbowL: -0.22, elbowR: -0.22 },
    lope:  { hip: 0.90, hipZ: 0, lean: 0.16, thighL: 0, thighR: 0, kneeL: 0.25, kneeR: 0.25, armL: -0.1, armR: -0.1, outL: 0.12, outR: 0.12, elbowL: -1.35, elbowR: -1.35 },
    sitte: { hip: 0.56, hipZ: -0.06, lean: -0.04, thighL: -1.52, thighR: -1.52, kneeL: 1.5, kneeR: 1.5, armL: -0.42, armR: -0.42, outL: 0.1, outR: 0.1, elbowL: -0.75, elbowR: -0.75 },
    peke:  { hip: 0.92, hipZ: 0, lean: 0, thighL: 0, thighR: 0, kneeL: 0.02, kneeR: 0.02, armL: 0.04, armR: -1.45, outL: 0.09, outR: 0.05, elbowL: -0.12, elbowR: -0.02 },
    huke:  { hip: 0.47, hipZ: -0.08, lean: 0.45, thighL: -1.85, thighR: -1.85, kneeL: 2.3, kneeR: 2.3, armL: -0.7, armR: -0.7, outL: 0.15, outR: 0.15, elbowL: -0.5, elbowR: -0.5 },
    reise: { hip: 0.81, hipZ: 0.14, lean: 0.45, thighL: -0.72, thighR: -0.72, kneeL: 0.87, kneeR: 0.87, armL: -0.62, armR: -0.62, outL: 0.16, outR: 0.16, elbowL: -0.35, elbowR: -0.35 }
  };
  var LEGACY_MOOD_KEYS = ['brow', 'browY', 'curve', 'open', 'width', 'eye'];
  var LEGACY_MOODS = {
    noytral: { brow: 0, browY: 0, curve: 0, open: 0, width: 1, eye: 1 },
    glad:    { brow: -0.08, browY: 0.006, curve: 0.95, open: 0.35, width: 1.18, eye: 0.82 },
    trist:   { brow: -0.42, browY: 0.004, curve: -0.75, open: 0, width: 0.9, eye: 0.78 },
    redd:    { brow: -0.3, browY: 0.014, curve: -0.25, open: 0.85, width: 0.82, eye: 1.3 },
    sint:    { brow: 0.5, browY: -0.008, curve: -0.5, open: 0.12, width: 1.05, eye: 0.74 }
  };
  var LEGACY_METRICS = { A: { headTop: 0.125, chin: 0.12 }, B: { headTop: 0.125, chin: 0.12 } };
  /* Øyehøyde for en figur i en gitt positur (meter over bakken). */
  function legacyEyeHeight(kind, P) {
    var S = kind === 'B' ? 1.088 : 1;
    return (P.hip + 0.66 * Math.cos(P.lean)) * S;
  }

  /* Aktive tabeller: hentes fra FilmFigures (js/figures.js) når den finnes og er gyldig. */
  var POSE_KEYS = LEGACY_POSE_KEYS, POSES = LEGACY_POSES, MOOD_KEYS = LEGACY_MOOD_KEYS, MOODS = LEGACY_MOODS;
  var METRICS = LEGACY_METRICS, eyeHeight = legacyEyeHeight;
  var FIGS_OK = false;          // true = FilmFigures-tabellene er i bruk (og figurene kan bygges)
  var FIGS_PROBLEM = null;      // tekst til advarselen når figures.js ikke kan brukes
  (function useFilmFigures() {
    var FF = window.FilmFigures;
    if (!FF) { FIGS_PROBLEM = 'js/figures.js mangler'; return; }
    try {
      var pk = FF.POSE_KEYS, mk = FF.MOOD_KEYS, i, n;
      if (!Array.isArray(pk) || !Array.isArray(mk) || !FF.POSES || !FF.MOODS || typeof FF.eyeHeight !== 'function' || typeof FF.create !== 'function') throw new Error('ufullstendig API');
      ['staa', 'gaa', 'lope', 'sitte', 'peke', 'huke', 'reise'].forEach(function (p) {
        var P = FF.POSES[p]; if (!P) throw new Error('posen ' + p + ' mangler');
        for (i = 0; i < pk.length; i++) if (typeof P[pk[i]] !== 'number') throw new Error('posen ' + p + ' mangler ' + pk[i]);
      });
      LEGACY_POSE_KEYS.forEach(function (k) { if (pk.indexOf(k) < 0) throw new Error('nøkkelen ' + k + ' mangler'); });
      ['noytral', 'glad', 'trist', 'redd', 'sint'].forEach(function (m) {
        var M = FF.MOODS[m]; if (!M) throw new Error('uttrykket ' + m + ' mangler');
        for (n = 0; n < mk.length; n++) if (typeof M[mk[n]] !== 'number') throw new Error('uttrykket ' + m + ' mangler ' + mk[n]);
      });
      // låste øyehøyder (ART §2.1): 1,58 / 1,72 stående, 1,22 / 1,327 sittende
      var chk = [['A', 'staa', 1.58], ['B', 'staa', 1.72], ['A', 'sitte', 1.22], ['B', 'sitte', 1.327]];
      for (i = 0; i < chk.length; i++) {
        var eh = FF.eyeHeight(chk[i][0], FF.POSES[chk[i][1]]);
        if (!(Math.abs(eh - chk[i][2]) <= 0.005)) warn('FilmFigures.eyeHeight(' + chk[i][0] + ', ' + chk[i][1] + ') = ' + (+eh).toFixed(3) + ', ventet ' + chk[i][2] + ' – utsnittene kan bomme');
      }
      POSE_KEYS = pk.slice(); POSES = FF.POSES; MOOD_KEYS = mk.slice(); MOODS = FF.MOODS; eyeHeight = FF.eyeHeight;
      if (FF.METRICS && FF.METRICS.A && FF.METRICS.B) METRICS = FF.METRICS;
      if (FF.STRIDE && (FF.STRIDE.walk !== STRIDE_WALK || FF.STRIDE.run !== STRIDE_RUN)) warn('FilmFigures.STRIDE avviker fra motoren – føttene kan gli');
      FIGS_OK = true;
    } catch (e) {
      FIGS_PROBLEM = 'js/figures.js er ugyldig (' + (e && e.message) + ')';
      POSE_KEYS = LEGACY_POSE_KEYS; POSES = LEGACY_POSES; MOOD_KEYS = LEGACY_MOOD_KEYS; MOODS = LEGACY_MOODS; eyeHeight = legacyEyeHeight; METRICS = LEGACY_METRICS;
    }
  })();
  /* Én advarsel per del og side (ikke én per Stage-instans). */
  var _warnedOnce = {};
  function warnOnce(key, msg) { if (_warnedOnce[key]) return; _warnedOnce[key] = 1; warn(msg); }

  function poseParams(name) { return Object.assign({}, POSES[name] || POSES.staa); }
  function moodParams(name) { return Object.assign({}, MOODS[name] || MOODS.noytral); }
  function lerpObj(a, b, t, keys) { var o = {}; for (var i = 0; i < keys.length; i++) { var k = keys[i]; o[k] = lerp(a[k], b[k], t); } return o; }

  /* =====================================================================
   * 2. CSS (én <style>, prefiks st-)
   * ===================================================================== */
  var CSS = [
    '.st-root{position:relative;width:100%;height:100%;overflow:hidden;background:var(--bg,#0c0e11);color:var(--text,#f3efe6);',
    'font-family:var(--font-body,"Segoe UI",system-ui,sans-serif);container-type:size;user-select:none;-webkit-user-select:none;',
    '--st-fs:max(11px,min(calc(var(--u,1vw)*1.5),5cqh,3.2cqw));}',
    '.st-canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block;outline:none}',
    '.st-root[data-interactive="1"] .st-canvas{cursor:grab}',
    '.st-frame{position:absolute;pointer-events:none;box-sizing:border-box;overflow:hidden}',
    '.st-cam{box-shadow:0 0 0 1px rgba(243,239,230,.55)}',
    '.st-ov{box-shadow:0 0 0 1px var(--line,#323843)}',
    '.st-svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden}',
    '.st-tag{position:absolute;left:.45em;top:.3em;font-family:var(--font-display,"Bahnschrift","Arial Narrow",sans-serif);font-size:var(--st-fs);',
    'letter-spacing:.12em;text-transform:uppercase;color:var(--muted,#a9a69d);text-shadow:0 1px 3px rgba(0,0,0,.9);white-space:nowrap;line-height:1.1;background:rgba(12,14,17,.55);padding:.12em .4em;border-radius:3px}',
    '.st-cam .st-tag{color:rgba(243,239,230,.85)}',
    '.st-label{position:absolute;left:.45em;top:1.55em;font-family:var(--font-display,"Bahnschrift","Arial Narrow",sans-serif);font-size:var(--st-fs);',
    'color:var(--text,#f3efe6);text-shadow:0 1px 3px rgba(0,0,0,.95);white-space:nowrap;transition:opacity .25s;line-height:1.15;background:rgba(12,14,17,.55);padding:.1em .4em;border-radius:3px}',
    '.st-label i{font-style:italic;color:#c9c5bb;margin-left:.4em}',
    '.st-readout{position:absolute;right:.5em;bottom:.35em;font-family:var(--font-mono,"Cascadia Mono",Consolas,monospace);font-size:var(--st-fs);',
    'font-variant-numeric:tabular-nums;color:var(--accent-2,#4fc3f7);text-shadow:0 1px 3px rgba(0,0,0,.95);white-space:nowrap;transition:opacity .3s;',
    'background:rgba(12,14,17,.78);padding:.12em .45em;border-radius:3px;line-height:1.15}',
    '.st-ovlabels{position:absolute;left:0;top:0;width:100%;height:100%}',
    '.st-ol{position:absolute;transform:translate(-50%,-100%);font-family:var(--font-display,"Bahnschrift","Arial Narrow",sans-serif);font-size:var(--st-fs);',
    'white-space:nowrap;color:var(--text,#f3efe6);text-shadow:0 1px 3px #000,0 0 6px rgba(0,0,0,.8);line-height:1;padding:.1em .3em .15em;background:rgba(12,14,17,.55);border-radius:3px}',
    '.st-ol[data-k="cam"]{color:var(--accent-2,#4fc3f7)}.st-ol[data-k="A"]{color:#ff8a65}.st-ol[data-k="B"]{color:#7fb6e8}',
    '.st-ol[data-k="lamp"],.st-ol[data-k="axis"],.st-ol[data-k="focus"],.st-ol[data-k="angle"]{color:var(--accent,#ffb000)}',
    '.st-ol[data-k="fov"]{color:var(--accent-2,#4fc3f7);font-style:italic}',
    '.st-ui{position:absolute;left:0;right:0;bottom:0;display:none;flex-wrap:wrap;gap:.35em;padding:.4em;justify-content:flex-end;pointer-events:none}',
    '.st-root[data-ui="full"] .st-ui{display:flex}',
    '.st-btn{pointer-events:auto;font:inherit;font-size:max(12px,min(calc(var(--u,1vw)*1.2),3cqh));padding:.3em .7em;border-radius:.3em;cursor:pointer;',
    'background:rgba(22,25,30,.88);color:var(--text,#f3efe6);border:1px solid var(--line,#323843)}',
    '.st-btn:hover{border-color:var(--accent-2,#4fc3f7)}',
    '.st-btn:focus-visible{outline:2px solid var(--accent,#ffb000);outline-offset:2px}',
    '.st-btn[aria-pressed="true"]{border-color:var(--accent,#ffb000);color:var(--accent,#ffb000)}',
    '.st-btn[hidden]{display:none}',
    '.st-try{position:absolute;right:.4em;bottom:2.6em;display:none;pointer-events:auto;background:rgba(22,25,30,.94);border:1px solid var(--line,#323843);',
    'border-radius:.4em;padding:.6em .8em;font-size:max(12px,min(calc(var(--u,1vw)*1.1),3cqh));min-width:14em}',
    '.st-try[data-open="1"]{display:block}',
    '.st-try label{display:grid;grid-template-columns:7em 1fr 4.5em;align-items:center;gap:.5em;margin:.25em 0}',
    '.st-try output{font-family:var(--font-mono,Consolas,monospace);color:var(--accent-2,#4fc3f7);text-align:right}',
    '.st-try input[type=range]{width:100%;accent-color:var(--accent,#ffb000)}',
    '.st-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:1em;color:var(--muted,#a9a69d)}'
  ].join('');
  function injectCSS() {
    if (document.getElementById('st-style')) return;
    var s = document.createElement('style');
    s.id = 'st-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  /* =====================================================================
   * 3. Teksturer (lages per instans – kontekstbundne)
   * ===================================================================== */
  function canvasTex(T, w, h, draw, repeat) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d'); draw(g, w, h);
    var tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    if (repeat) { tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
    tex.anisotropy = 4;
    return tex;
  }
  function rand(seed) { var s = seed; return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
  function drawStones(base, line, seed) {
    return function (g, w, h) {
      var r = rand(seed);
      g.fillStyle = line; g.fillRect(0, 0, w, h);
      var n = 4, cs = w / n;
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
        var v = (r() - 0.5) * 18;
        g.fillStyle = shade(base, v);
        g.fillRect(x * cs + 3, y * cs + 3, cs - 6, cs - 6);
        g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x * cs + 3, y * cs + 3, cs - 6, 4);
      }
    };
  }
  function shade(hex, v) {
    var n = parseInt(hex.slice(1), 16);
    var rr = clamp(((n >> 16) & 255) + v, 0, 255), gg = clamp(((n >> 8) & 255) + v, 0, 255), bb = clamp((n & 255) + v, 0, 255);
    return 'rgb(' + (rr | 0) + ',' + (gg | 0) + ',' + (bb | 0) + ')';
  }
  function glowTex(T) {
    return canvasTex(T, 128, 128, function (g, w) {
      var gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
      gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    });
  }

  /* =====================================================================
   * 4. Byggeklosser for 3D
   * ===================================================================== */
  function Builder(T, layer) { this.T = T; this.geos = []; this.mats = []; this.layer = layer || 0; }
  Builder.prototype.lam = function (color, o) {
    var m = new this.T.MeshLambertMaterial(Object.assign({ color: color }, o || {}));
    this.mats.push(m); return m;
  };
  Builder.prototype.basic = function (color, o) {
    var m = new this.T.MeshBasicMaterial(Object.assign({ color: color }, o || {}));
    this.mats.push(m); return m;
  };
  Builder.prototype.g = function (geo) { this.geos.push(geo); return geo; };
  Builder.prototype.mesh = function (geo, mat, parent, x, y, z, shadow) {
    var m = new this.T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; }
    if (parent) parent.add(m);
    return m;
  };
  Builder.prototype.box = function (w, h, d) { return this.g(new this.T.BoxGeometry(w, h, d)); };
  Builder.prototype.cyl = function (rt, rb, h, seg, open) { return this.g(new this.T.CylinderGeometry(rt, rb, h, seg || 8, 1, !!open)); };
  Builder.prototype.sph = function (r, ws, hs, ps, pl, ts, tl) { return this.g(new this.T.SphereGeometry(r, ws || 10, hs || 8, ps, pl, ts, tl)); };
  Builder.prototype.plane = function (w, h) { return this.g(new this.T.PlaneGeometry(w, h)); };

  function setLayer(obj, layer) { obj.traverse(function (o) { o.layers.set(layer); }); }

  /* ---------------- 4.0 Reserve-bildestil ----------------
   * legacyLook(T, level): samme API som FilmLook-instansen (ART §6.2), men med dagens enkle
   * Lambert-utseende, uten tonekurve og uten kontur. Brukes bare når js/look.js mangler eller feiler,
   * slik at figures.js og world.js fortsatt kan bygges. */
  var LEGACY_Q = {
    high:   { pr: 2,    msaa: 4, shadows: true },
    medium: { pr: 1.25, msaa: 2, shadows: true },
    low:    { pr: 1,    msaa: 0, shadows: false }
  };
  function normLevel(q) {
    q = String(q || '').toLowerCase();
    if (q === 'hoy' || q === 'høy' || q === 'high') return 'high';
    if (q === 'middels' || q === 'medium') return 'medium';
    if (q === 'lav' || q === 'low') return 'low';
    return null;
  }
  function legacyLook(T, level) {
    level = normLevel(level) || 'high';
    var geos = [], mats = [], texs = [], cache = {}, lights = [], renderer = null, blobGeo = null, blobMat = null, glow = null;
    var L = { T: T, quality: level, detail: 1, legacy: true };
    var q = function () { return LEGACY_Q[L.quality]; };
    function sideOf(s) { return s === 'back' ? T.BackSide : (s === 'double' ? T.DoubleSide : T.FrontSide); }
    L.mat = function (role, color, o) {
      o = o || {};
      var vc = !!o.vertexColors, col = vc ? '#ffffff' : (color == null ? '#ffffff' : color);
      var key = null;
      if (!o.own) {
        key = [role, String(col), vc, o.map ? o.map.uuid : '-', o.emissive == null ? '-' : String(o.emissive), o.emissiveIntensity, o.transparent, o.opacity,
          o.depthWrite, o.side, o.fog, o.blending].join('|');
        if (cache[key]) return cache[key];
      }
      var p = { color: col, vertexColors: vc, map: o.map || null }, m;
      if (role === 'unlit' || role === 'helper') m = new T.MeshBasicMaterial(p);
      else if (role === 'glossy') { p.shininess = 60; p.specular = 0x444444; m = new T.MeshPhongMaterial(p); }
      else m = new T.MeshLambertMaterial(p);
      if (m.emissive) {
        if (o.emissive != null) m.emissive.set(o.emissive); else if (role === 'emissive') m.emissive.set(col);
        m.emissiveIntensity = o.emissiveIntensity == null ? 1 : +o.emissiveIntensity;
      }
      var op = o.opacity == null ? 1 : +o.opacity;
      m.opacity = op; m.transparent = !!o.transparent || op < 1;
      m.depthWrite = o.depthWrite == null ? true : !!o.depthWrite;
      m.side = sideOf(o.side);
      m.fog = o.fog == null ? role !== 'helper' : !!o.fog;
      if (role === 'helper') m.toneMapped = false;
      if (o.blending === 'additive') m.blending = T.AdditiveBlending;
      m.userData.filmRole = role;
      mats.push(m); if (key) cache[key] = m;
      return m;
    };
    L.setOpacity = function (list, op) {
      if (!list) return;
      if (!Array.isArray(list)) list = [list];
      op = clamp(+op || 0, 0, 1);
      for (var i = 0; i < list.length; i++) {
        var m = list[i]; if (!m) continue;
        var tr = op < 0.995;
        m.opacity = op; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
        m.depthWrite = op > 0.5;
      }
    };
    L.geo = function (g) { if (g && geos.indexOf(g) < 0) geos.push(g); return g; };
    L.mesh = function (geo, mat, parent, x, y, z, o) {
      o = o || {};
      var m = new T.Mesh(geo, mat);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false;
      if (o.layer != null) m.layers.set(o.layer);
      if (parent) parent.add(m);
      return m;
    };
    L.merge = function (parts) {
      var list = [], nv = 0, ni = 0, allUv = true, i, j;
      for (i = 0; i < parts.length; i++) {
        var p = parts[i]; if (!p || !p.geo || !p.geo.attributes || !p.geo.attributes.position) continue;
        if (!p.geo.attributes.normal) p.geo.computeVertexNormals();
        list.push(p); nv += p.geo.attributes.position.count;
        ni += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count;
        if (!p.geo.attributes.uv) allUv = false;
      }
      var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = allUv ? new Float32Array(nv * 2) : null;
      var idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      var v = new T.Vector3(), n = new T.Vector3(), c = new T.Color(), nm = new T.Matrix3(), vo = 0, io = 0;
      for (i = 0; i < list.length; i++) {
        var g = list[i].geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, M = list[i].matrix || null, flip = false;
        if (M) { nm.getNormalMatrix(M); flip = M.determinant() < 0; }
        c.set(list[i].color == null ? '#ffffff' : list[i].color);
        var sh = list[i].shade == null ? 1 : +list[i].shade;
        for (j = 0; j < P.count; j++) {
          v.fromBufferAttribute(P, j); n.fromBufferAttribute(N, j);
          if (M) { v.applyMatrix4(M); n.applyMatrix3(nm).normalize(); }
          var o3 = (vo + j) * 3;
          pos[o3] = v.x; pos[o3 + 1] = v.y; pos[o3 + 2] = v.z; nor[o3] = n.x; nor[o3 + 1] = n.y; nor[o3 + 2] = n.z;
          col[o3] = c.r * sh * (C ? C.getX(j) : 1); col[o3 + 1] = c.g * sh * (C ? C.getY(j) : 1); col[o3 + 2] = c.b * sh * (C ? C.getZ(j) : 1);
          if (uv) { uv[(vo + j) * 2] = U.getX(j); uv[(vo + j) * 2 + 1] = U.getY(j); }
        }
        var I = g.index, tc = I ? I.count : P.count;
        for (j = 0; j < tc; j += 3) {
          var a0 = I ? I.getX(j) : j, b0 = I ? I.getX(j + 1) : j + 1, d0 = I ? I.getX(j + 2) : j + 2;
          idx[io++] = vo + a0;
          if (flip) { idx[io++] = vo + d0; idx[io++] = vo + b0; } else { idx[io++] = vo + b0; idx[io++] = vo + d0; }
        }
        vo += P.count;
      }
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.BufferAttribute(nor, 3));
      out.setAttribute('color', new T.BufferAttribute(col, 3));
      if (uv) out.setAttribute('uv', new T.BufferAttribute(uv, 2));
      out.setIndex(new T.BufferAttribute(idx, 1));
      out.computeBoundingSphere();
      for (i = 0; i < list.length; i++) { var k = geos.indexOf(list[i].geo); if (k >= 0) geos.splice(k, 1); list[i].geo.dispose(); }
      return L.geo(out);
    };
    /* avrundet boks: rutenett skyves ut fra en indre boks (glatte normaler) */
    L.rounded = function (w, h, d, r, seg) {
      var hx = w / 2, hy = h / 2, hz = d / 2;
      r = Math.max(0, Math.min(r == null ? 0.05 : r, hx, hy, hz));
      var s = Math.max(1, Math.round(seg == null ? 4 : seg)) * 2 + 1;
      var g = new T.BoxGeometry(w, h, d, s, s, s), P = g.attributes.position, N = g.attributes.normal;
      var ix = hx - r, iy = hy - r, iz = hz - r;
      for (var i = 0; i < P.count; i++) {
        var x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        var qx = clamp(x, -ix, ix), qy = clamp(y, -iy, iy), qz = clamp(z, -iz, iz);
        var nx = x - qx, ny = y - qy, nz = z - qz, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (l < 1e-9) { nx = N.getX(i); ny = N.getY(i); nz = N.getZ(i); l = 1; }
        nx /= l; ny /= l; nz /= l;
        P.setXYZ(i, qx + nx * r, qy + ny * r, qz + nz * r); N.setXYZ(i, nx, ny, nz);
      }
      g.computeBoundingSphere();
      return L.geo(g);
    };
    L.capsule = function (r, len, radial, cap) {
      return L.geo(new T.CapsuleGeometry(r, Math.max(0, len || 0), Math.max(1, Math.round(cap == null ? 4 : cap)), Math.max(3, Math.round(radial == null ? 12 : radial))));
    };
    L.outline = function () { return null; };
    L.blob = function (parent) {
      if (!blobGeo) { blobGeo = L.geo(new T.PlaneGeometry(1, 1)); blobMat = L.mat('unlit', '#000000', { transparent: true, opacity: 0, depthWrite: false }); }
      var m = new T.Mesh(blobGeo, blobMat); m.visible = false; m.castShadow = false; m.receiveShadow = false;
      if (parent) parent.add(m);
      return m;
    };
    L.setBlobStrength = function () { /* reserven har ingen kontaktskygger */ };
    L.canvasTex = function (w, h, draw, o) {
      o = o || {};
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      if (draw) draw(cv.getContext('2d'), w, h);
      var tex = new T.CanvasTexture(cv);
      if (o.srgb !== false) tex.colorSpace = T.SRGBColorSpace;
      if (o.repeat) { tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(o.repeat[0], o.repeat[1]); }
      if (o.filter === 'nearest') { tex.magFilter = tex.minFilter = T.NearestFilter; tex.generateMipmaps = false; }
      tex.anisotropy = 4;
      texs.push(tex);
      return tex;
    };
    L.glowTex = function () { if (!glow) { glow = glowTex(T); texs.push(glow); } return glow; };
    L.setupRenderer = function (r) {
      renderer = r;
      r.outputColorSpace = T.SRGBColorSpace;
      r.toneMapping = T.NoToneMapping;
      r.shadowMap.enabled = q().shadows;
      r.shadowMap.type = T.PCFShadowMap;
      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = true;
    };
    function applyLight(rec) {
      var l = rec.light; l.castShadow = q().shadows;
      if (rec.kind === 'sun') { l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.03; l.shadow.radius = 2; }
      else { l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.02; l.shadow.radius = 1 + 7 * rec.soft; l.shadow.blurSamples = 12; }
    }
    L.setupShadowLight = function (light, kind) {
      if (!light || !light.shadow) return;
      var rec = { light: light, kind: kind === 'sun' ? 'sun' : 'key', soft: 0.3 };
      lights.push(rec); applyLight(rec);
    };
    L.shadowSoftness = function (light, soft) {
      for (var i = 0; i < lights.length; i++) if (lights[i].light === light) {
        lights[i].soft = clamp(+soft || 0, 0, 1);
        if (lights[i].kind === 'key') light.shadow.radius = 1 + 7 * lights[i].soft;
      }
    };
    L.pixelRatio = function () { var d = 1; try { d = window.devicePixelRatio || 1; } catch (e) { /* */ } return Math.min(d, q().pr); };
    L.msaaSamples = function () { return q().msaa; };
    L.usesShadowMaps = function () { return q().shadows; };
    L.usesPost = function () { return L.quality !== 'low'; };
    L.gradeGLSL = ['uniform float uVignette;',
      'vec3 filmGrade(vec3 c, vec2 uv){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c)); }'].join('\n');
    L.gradeUniforms = function () { return { uVignette: { value: 0 } }; };
    L.setQuality = function (lv) {
      lv = normLevel(lv) || L.quality;
      if (lv === L.quality) return;
      var had = q().shadows;
      L.quality = lv;
      if (renderer) { renderer.shadowMap.enabled = q().shadows; renderer.shadowMap.needsUpdate = true; }
      for (var i = 0; i < lights.length; i++) applyLight(lights[i]);
      if (had !== q().shadows) for (var k = 0; k < mats.length; k++) mats[k].needsUpdate = true;
    };
    L.dispose = function () {
      geos.forEach(function (g) { try { g.dispose(); } catch (e) { /* */ } });
      mats.forEach(function (m) { try { m.dispose(); } catch (e) { /* */ } });
      texs.forEach(function (t) { try { t.dispose(); } catch (e) { /* */ } });
      geos = []; mats = []; texs = []; cache = {}; lights = [];
    };
    return L;
  }
  /* look-instansen må ha hele §6.2-API-et før den tas i bruk */
  var LOOK_FNS = ['mat', 'setOpacity', 'geo', 'mesh', 'merge', 'rounded', 'capsule', 'outline', 'blob', 'setBlobStrength', 'canvasTex', 'glowTex',
    'setupRenderer', 'setupShadowLight', 'shadowSoftness', 'pixelRatio', 'msaaSamples', 'usesShadowMaps', 'usesPost', 'gradeUniforms', 'setQuality', 'dispose'];
  function lookProblem(L) {
    if (!L) return 'create ga ingenting';
    for (var i = 0; i < LOOK_FNS.length; i++) if (typeof L[LOOK_FNS[i]] !== 'function') return 'look.' + LOOK_FNS[i] + ' mangler';
    if (typeof L.gradeGLSL !== 'string' || L.gradeGLSL.indexOf('filmGrade') < 0) return 'look.gradeGLSL mangler';
    return null;
  }
  var PROP_IDS = ['dor', 'klokke', 'lykt1', 'bord', 'stolV', 'stolO', 'kopp', 'krukke', 'benk', 'brev', 'sokkel', 'suppe', 'bamse', 'gravlys', 'ball', 'maane', 'skinner', 'kran'];
  function worldProblem(W) {
    if (!W || !W.group || !W.group.isObject3D) return 'W.group mangler';
    if (!W.props) return 'W.props mangler';
    for (var i = 0; i < PROP_IDS.length; i++) {
      var p = W.props[PROP_IDS[i]];
      if (!p || !p.obj || !p.obj.isObject3D || !Array.isArray(p.mats)) return 'rekvisitten ' + PROP_IDS[i] + ' mangler';
    }
    if (!W.clockHands || !W.clockHands.h || !W.clockHands.m) return 'W.clockHands mangler';
    if (!W.wall || !W.wall.isObject3D || !W.wallMat || !W.wallMat.color || !W.wallMat.emissive) return 'W.wall/W.wallMat mangler';
    if (!W.haze || !W.haze.material) return 'W.haze mangler';
    if (!Array.isArray(W.lampHeads) || !Array.isArray(W.windowMats) || !Array.isArray(W.lampLights) || !Array.isArray(W.ceiling)) return 'lister for lykter/vinduer/tak mangler';
    return null;
  }
  function figProblem(f) {
    if (!f || !f.root || !f.root.isObject3D) return 'fig.root mangler';
    if (!f.head || !f.head.isObject3D) return 'fig.head mangler';
    if (typeof f.update !== 'function' || typeof f.setOpacity !== 'function' || typeof f.setLayer !== 'function') return 'fig.update/setOpacity/setLayer mangler';
    if (!f.holdItems || typeof f.S !== 'number') return 'fig.holdItems/fig.S mangler';
    return null;
  }
  /* Reservefigur pakket inn så den tar update(a, ctx) som figures.js */
  function legacyFigure(T, B, kind) {
    var f = new LegacyFigure(T, B, kind);
    return {
      kind: kind, S: f.S, root: f.root, head: f.head, hips: f.hips, torso: f.torso, mats: f.mats, holdItems: f.holdItems, legacy: true,
      update: function (a, ctx) { f.update(a, (ctx && ctx.time) || 0, T); },
      setOpacity: function (op) { f.setOpacity(op); },
      setLayer: function (l) { f.setLayer(l); },
      eyeWorld: function (out) { f.head.updateWorldMatrix(true, false); return out.setFromMatrixPosition(f.head.matrixWorld); },
      dispose: function () { if (f.root.parent) f.root.parent.remove(f.root); }
    };
  }

  /* ---------------- 4.1 Reservefigurer (dagens mannekenger – brukes bare når js/figures.js mangler) ---------------- */
  function LegacyFigure(T, B, kind) {
    this.kind = kind;
    this.S = kind === 'B' ? 1.088 : 1;
    var col = kind === 'A'
      ? { shirt: '#e4572e', pants: '#2c3140', skin: '#e8b28a', hair: '#3b2417', shoe: '#1c1e23' }
      : { shirt: '#3a86c8', pants: '#3d372d', skin: '#c08a60', hair: '#2a1d15', hat: '#2b323c', shoe: '#1c1e23', pack: '#3f5a3a' };
    var mats = this.mats = [];
    function M(c, flat) { var m = B.lam(c, { flatShading: flat !== false }); mats.push(m); return m; }
    var mShirt = M(col.shirt), mPants = M(col.pants), mSkin = M(col.skin), mHead = M(col.skin, false), mHair = M(col.hair, false), mShoe = M(col.shoe);
    var mWhite = M('#f7f4ee', false), mPupil = M('#1b1816', false), mBrow = M(kind === 'A' ? '#2e1a10' : '#20150f'), mLip = M('#8a3a30'), mMouthIn = M('#2a0e0e', false);
    var mNose = M(kind === 'A' ? '#dba27a' : '#b07a52');

    var root = this.root = new T.Group();
    var sg = new T.Group(); sg.scale.setScalar(this.S); root.add(sg);
    var hips = this.hips = new T.Group(); sg.add(hips);
    var torso = this.torso = new T.Group(); hips.add(torso);

    var g;
    g = B.cyl(0.15, 0.155, 0.17, 8); g.scale(1, 1, 0.66); B.mesh(g, mPants, hips, 0, -0.02, 0);
    g = B.cyl(0.175, 0.145, 0.5, 8); g.scale(1, 1, 0.62); B.mesh(g, mShirt, torso, 0, 0.25, 0);
    g = B.cyl(0.045, 0.05, 0.11, 6); B.mesh(g, mSkin, torso, 0, 0.53, 0);

    // Hode – pivot i øyehøyde (y 0,66 over hofteleddet)
    var head = this.head = new T.Group(); head.position.set(0, 0.66, 0.005); head.rotation.order = 'YXZ'; torso.add(head);
    g = B.sph(0.12, 24, 18); g.scale(0.78, 1, 0.86); B.mesh(g, mHead, head);
    // ører
    g = B.sph(0.024, 6, 5); g.scale(0.5, 1, 0.8);
    B.mesh(g, mHead, head, 0.093, -0.005, 0); B.mesh(g, mHead, head, -0.093, -0.005, 0);
    // øyne
    this.eyes = [];
    var eyeG = B.sph(0.022, 12, 10); eyeG.scale(1, 1, 0.55);
    var pupG = B.sph(0.012, 10, 8); pupG.scale(1, 1, 0.45);
    for (var i = 0; i < 2; i++) {
      var sx = i === 0 ? 1 : -1;
      var eg = new T.Group(); eg.position.set(0.041 * sx, 0.002, 0.088); head.add(eg);
      B.mesh(eyeG, mWhite, eg, 0, 0, 0, false);
      var pup = B.mesh(pupG, mPupil, eg, 0, 0, 0.011, false);
      this.eyes.push({ g: eg, pupil: pup });
    }
    // bryn
    var browG = B.box(0.038, 0.0085, 0.012);
    this.browL = B.mesh(browG, mBrow, head, 0.041, 0.034, 0.099, false);
    this.browR = B.mesh(browG, mBrow, head, -0.041, 0.034, 0.099, false);
    // nese
    g = B.g(new T.ConeGeometry(0.014, 0.034, 4)); g.rotateX(-0.35);
    B.mesh(g, mNose, head, 0, -0.018, 0.106, false);
    // munn
    var mouth = this.mouth = new T.Group(); mouth.position.set(0, -0.054, 0.093); head.add(mouth);
    this.mouthC = B.mesh(B.box(0.026, 0.0075, 0.008), mLip, mouth, 0, 0, 0.002, false);
    g = B.box(0.018, 0.0075, 0.008); g.translate(0.009, 0, 0);
    this.mouthL = B.mesh(g, mLip, mouth, 0.013, 0, 0.001, false);
    g = B.box(0.018, 0.0075, 0.008); g.translate(-0.009, 0, 0);
    this.mouthR = B.mesh(g, mLip, mouth, -0.013, 0, 0.001, false);
    g = B.sph(0.02, 10, 8); g.scale(1, 1, 0.35);
    this.mouthIn = B.mesh(g, mMouthIn, mouth, 0, -0.004, -0.001, false);

    // hår / lue (gjør bakhodet gjenkjennelig)
    if (kind === 'A') {
      g = B.sph(0.13, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.40); g.scale(0.8, 1, 0.9); B.mesh(g, mHair, head, 0, 0.006, -0.004);
      g = B.sph(0.13, 24, 16, Math.PI, Math.PI, 0, Math.PI * 0.8); g.scale(0.8, 1, 0.9); B.mesh(g, mHair, head, 0, 0.004, -0.01);
      g = B.sph(0.05, 8, 8); g.scale(0.85, 1.7, 0.85);
      var pony = B.mesh(g, mHair, head, 0, -0.03, -0.14); pony.rotation.x = 0.55;
      g = B.sph(0.022, 6, 5); B.mesh(g, M('#ffb000'), head, 0, 0.035, -0.125);
    } else {
      g = B.sph(0.134, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.43); g.scale(0.82, 1.08, 0.92); B.mesh(g, M(col.hat, false), head, 0, 0.012, -0.004);
      g = B.cyl(0.108, 0.112, 0.04, 16); g.scale(1, 1, 1.1); B.mesh(g, M('#3d4652'), head, 0, 0.045, -0.006);
      g = B.sph(0.03, 8, 6); B.mesh(g, M('#c9a227'), head, 0, 0.158, -0.01);
      g = B.sph(0.127, 16, 10, Math.PI, Math.PI, Math.PI * 0.35, Math.PI * 0.4); g.scale(0.8, 1, 0.9); B.mesh(g, mHair, head, 0, 0, -0.006);
      // ryggsekk
      var mPack = M(col.pack);
      B.mesh(B.box(0.27, 0.34, 0.13), mPack, torso, 0, 0.27, -0.155);
      B.mesh(B.box(0.2, 0.12, 0.05), mPack, torso, 0, 0.18, -0.235);
      var strapG = B.box(0.035, 0.36, 0.02);
      B.mesh(strapG, M('#2b3a28'), torso, 0.075, 0.3, 0.085); B.mesh(strapG, M('#2b3a28'), torso, -0.075, 0.3, 0.085);
    }

    // armer
    this.arms = [];
    for (var a = 0; a < 2; a++) {
      var s = a === 0 ? 1 : -1;
      var sh = new T.Group(); sh.position.set(0.205 * s, 0.45, 0); torso.add(sh);
      g = B.cyl(0.052, 0.046, 0.28, 7); g.translate(0, -0.14, 0); B.mesh(g, mShirt, sh);
      var el = new T.Group(); el.position.set(0, -0.28, 0); sh.add(el);
      g = B.cyl(0.042, 0.036, 0.24, 7); g.translate(0, -0.12, 0); B.mesh(g, mSkin, el);
      var hand = new T.Group(); hand.position.set(0, -0.265, 0); el.add(hand);
      g = B.sph(0.046, 8, 6); g.scale(0.8, 1, 0.9); B.mesh(g, mSkin, hand);
      this.arms.push({ sh: sh, el: el, hand: hand });
    }
    // bein
    this.legs = [];
    for (var l = 0; l < 2; l++) {
      var t = l === 0 ? 1 : -1;
      var hj = new T.Group(); hj.position.set(0.088 * t, -0.03, 0); hips.add(hj);
      g = B.cyl(0.072, 0.06, 0.42, 7); g.translate(0, -0.21, 0); B.mesh(g, mPants, hj);
      var kn = new T.Group(); kn.position.set(0, -0.42, 0); hj.add(kn);
      g = B.cyl(0.058, 0.048, 0.41, 7); g.translate(0, -0.205, 0); B.mesh(g, mPants, kn);
      B.mesh(B.box(0.095, 0.07, 0.23), mShoe, kn, 0, -0.44, 0.045);
      this.legs.push({ hj: hj, kn: kn });
    }

    // ting i høyre hånd
    var hr = this.arms[1].hand;
    this.holdItems = {};
    var hi;
    hi = new T.Group(); B.mesh(B.cyl(0.04, 0.034, 0.095, 14), M('#f4f1ea', false), hi, 0, 0.0, 0);
    B.mesh(B.cyl(0.036, 0.036, 0.004, 14), M('#5a3a22', false), hi, 0, 0.045, 0, false);
    var hg = B.g(new T.TorusGeometry(0.022, 0.006, 6, 12)); var hm = B.mesh(hg, M('#f4f1ea', false), hi, 0.045, 0.005, 0); hm.rotation.y = Math.PI / 2;
    hi.position.set(0, -0.03, 0.07); hr.add(hi); this.holdItems.kopp = hi;
    hi = new T.Group(); B.mesh(B.box(0.16, 0.22, 0.004), M('#faf8f2', false), hi); hi.position.set(0, -0.05, 0.07); hr.add(hi); this.holdItems.brev = hi;
    hi = new T.Group(); B.mesh(B.sph(0.11, 18, 14), M('#ece7da', false), hi); hi.position.set(0, -0.02, 0.12); hr.add(hi); this.holdItems.ball = hi;
    hi = new T.Group(); B.mesh(B.box(0.072, 0.145, 0.009), M('#15171b', false), hi); B.mesh(B.box(0.064, 0.13, 0.002), B.basic('#4fc3f7'), hi, 0, 0, 0.0055, false);
    hi.position.set(0, -0.04, 0.06); hr.add(hi); this.holdItems.telefon = hi;
    for (var k in this.holdItems) this.holdItems[k].visible = false;

    this._layer = 0;
    this._opacity = 1;
    root.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
  }

  LegacyFigure.prototype.setOpacity = function (op) {
    if (Math.abs(op - this._opacity) < 0.002) return;
    this._opacity = op;
    for (var i = 0; i < this.mats.length; i++) { var m = this.mats[i]; m.opacity = op; m.transparent = op < 0.995; m.depthWrite = op > 0.5; }
  };
  LegacyFigure.prototype.setLayer = function (layer) {
    if (layer === this._layer) return;
    this._layer = layer; setLayer(this.root, layer);
  };

  /* a: aktørtilstand. ctx: { clock } */
  LegacyFigure.prototype.update = function (a, clock, T) {
    var root = this.root;
    root.visible = a.vis > 0.01;
    this.setOpacity(clamp(a.vis, 0, 1));
    this.setLayer(a.hidden ? 2 : 0);
    if (!root.visible) return;
    root.position.set(a.pos[0], a.pos[1], a.pos[2]);
    root.rotation.y = a.rotY * DEG;

    var P = a.P, W = a.walk || 0, R = a.run || 0, ph = a.phase || 0;
    var s = Math.sin(ph), c = Math.cos(ph);
    var thAmp = 0.3 * W + 0.7 * R, knAmp = 0.5 * W + 1.1 * R, arAmp = 0.28 * W + 0.55 * R;
    var hip = P.hip + (0.018 * W + 0.04 * R) * Math.cos(2 * ph) - 0.01 * W;
    this.hips.position.set(0, hip, P.hipZ);
    this.torso.rotation.set(P.lean + 0.03 * W + 0.12 * R, 0.05 * (W + R) * s, 0);
    this.legs[0].hj.rotation.set(P.thighL + thAmp * s, 0, 0);
    this.legs[1].hj.rotation.set(P.thighR - thAmp * s, 0, 0);
    this.legs[0].kn.rotation.set(P.kneeL + knAmp * Math.max(0, -c), 0, 0);
    this.legs[1].kn.rotation.set(P.kneeR + knAmp * Math.max(0, c), 0, 0);

    var holding = a.hold && this.holdItems[a.hold];
    var armL = P.armL - arAmp * s, armR = P.armR + arAmp * s, elR = P.elbowR;
    if (holding) { armR = a.hold === 'ball' ? -0.75 : -0.42; elR = a.hold === 'ball' ? -0.55 : -1.22; }
    this.arms[0].sh.rotation.set(armL, 0, P.outL);
    this.arms[1].sh.rotation.set(armR, 0, -P.outR);
    this.arms[0].el.rotation.set(P.elbowL - 0.15 * W, 0, 0);
    this.arms[1].el.rotation.set(elR - (holding ? 0 : 0.15 * W), 0, 0);
    for (var k in this.holdItems) {
      var it = this.holdItems[k], on = a.hold === k;
      it.visible = on;
      if (on) it.rotation.x = -(armR + elR + this.torso.rotation.x);
    }

    // ansikt
    var M = a.M;
    var browA = M.brow;
    this.browL.rotation.z = browA; this.browR.rotation.z = -browA;
    this.browL.position.y = this.browR.position.y = 0.034 + M.browY;
    var speak = a.speak > 0.01 ? a.speak * (0.28 + 0.28 * Math.sin(clock * 15) + 0.12 * Math.sin(clock * 23)) : 0;
    var open = clamp(M.open + speak, 0, 1.2), w = M.width;
    this.mouthC.scale.x = w;
    this.mouthC.position.y = -M.curve * 0.0035;
    this.mouthL.position.x = 0.013 * w; this.mouthR.position.x = -0.013 * w;
    this.mouthL.rotation.z = M.curve * 0.55; this.mouthR.rotation.z = -M.curve * 0.55;
    this.mouthL.position.y = this.mouthR.position.y = -M.curve * 0.0035;
    this.mouthIn.visible = open > 0.03;
    this.mouthIn.scale.set(w * 1.05, Math.max(0.05, open * 0.85), 1);
    this.mouthIn.position.y = -0.004 - open * 0.004 - M.curve * 0.003;
    var eo = clamp(M.eye, 0.2, 1.4);
    this.eyes[0].g.scale.y = this.eyes[1].g.scale.y = eo;

    // blikk
    root.updateMatrixWorld(true);
    var yaw = 0, pitch = 0, ry = 0, rp = 0;
    if (a.lookPt && a.lookW > 0.001) {
      var v = this._v || (this._v = new T.Vector3());
      v.set(a.lookPt[0], a.lookPt[1], a.lookPt[2]);
      this.torso.worldToLocal(v);
      v.sub(this.head.position);
      var yawRaw = Math.atan2(v.x, v.z);
      var pitchRaw = Math.atan2(v.y, Math.sqrt(v.x * v.x + v.z * v.z));
      yaw = clamp(yawRaw, -1.25, 1.25); pitch = clamp(pitchRaw, -0.62, 0.62);
      ry = (yawRaw - yaw); rp = (pitchRaw - pitch);
      yaw *= a.lookW; pitch *= a.lookW; ry *= a.lookW; rp *= a.lookW;
    }
    this.head.rotation.set(-pitch, yaw, 0);
    var px = clamp(ry * 0.02, -0.0075, 0.0075), py = clamp(rp * 0.02, -0.006, 0.006);
    for (var e = 0; e < 2; e++) this.eyes[e].pupil.position.set(px, py / eo, 0.011);
  };

  /* ---------------- 4.2 Reserveverden (brukes bare når js/world.js mangler) ---------------- */
  function legacyBuildWorld(T, B, scene) {
    var W = { props: {}, lampHeads: [], windowMats: [], ceiling: [] };
    var world = new T.Group(); scene.add(world);

    // Bakke med 1 m-fliser
    var stoneTex = canvasTex(T, 256, 256, drawStones('#8c857a', '#6d675f', 7), [20, 20]);
    var ground = B.mesh(B.plane(80, 80), B.lam('#ffffff', { map: stoneTex }), world, 0, 0, 0);
    ground.rotation.x = -Math.PI / 2; ground.castShadow = false;
    // Plassen
    var plazaTex = canvasTex(T, 256, 256, drawStones('#b2a796', '#8f8577', 11), [2.6, 2.6]);
    var plaza = B.mesh(B.g(new T.CircleGeometry(5.2, 40)), B.lam('#ffffff', { map: plazaTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), world, 0, 0.004, 0);
    plaza.rotation.x = -Math.PI / 2; plaza.castShadow = false;
    var ring = B.mesh(B.g(new T.RingGeometry(5.2, 5.45, 48)), B.lam('#6f6a62', { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), world, 0, 0.005, 0);
    ring.rotation.x = -Math.PI / 2; ring.castShadow = false;
    // Gangvei i alléen
    var pathTex = canvasTex(T, 128, 128, drawStones('#c2b8a5', '#a39985', 3), [8, 1]);
    var path = B.mesh(B.plane(32, 4), B.lam('#ffffff', { map: pathTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), world, 19.5, 0.003, 0);
    path.rotation.x = -Math.PI / 2; path.castShadow = false;

    // Fasade (plan i z = −9, symmetrisk om x = 0)
    var mFac = B.lam('#c9b79c', { shadowSide: T.DoubleSide });
    var mBase = B.lam('#8b7c68');
    var mTrim = B.lam('#e9e0cf');
    var mJamb = B.lam('#3a332c', { side: T.DoubleSide });
    function facPlane(x0, x1, y0, y1, mat) {
      var p = B.mesh(B.plane(x1 - x0, y1 - y0), mat || mFac, world, (x0 + x1) / 2, (y0 + y1) / 2, -9);
      return p;
    }
    facPlane(-12, -0.6, 0, 7); facPlane(0.6, 12, 0, 7); facPlane(-0.6, 0.6, 2.3, 7);
    // bygningskropp (sider, bakvegg, tak) – taket bare i kamerabildet
    var mSide = B.lam('#b9a88e', { shadowSide: T.DoubleSide });
    var sl = B.mesh(B.plane(5, 7), mSide, world, -12, 3.5, -11.5); sl.rotation.y = -Math.PI / 2;
    var sr = B.mesh(B.plane(5, 7), mSide, world, 12, 3.5, -11.5); sr.rotation.y = Math.PI / 2;
    var sb = B.mesh(B.plane(24, 7), mSide, world, 0, 3.5, -14); sb.rotation.y = Math.PI;
    var roof = B.mesh(B.plane(24.4, 5.4), B.lam('#5d4b42', { shadowSide: T.DoubleSide }), world, 0, 7.02, -11.5); roof.rotation.x = -Math.PI / 2;
    roof.layers.set(3); W.ceiling.push(roof);
    // sokkel og gesims
    B.mesh(B.box(11.4, 0.6, 0.08), mBase, world, -6.3, 0.3, -8.96); B.mesh(B.box(11.4, 0.6, 0.08), mBase, world, 6.3, 0.3, -8.96);
    B.mesh(B.box(24.4, 0.35, 0.4), mTrim, world, 0, 7.05, -8.95);
    B.mesh(B.box(24, 0.12, 0.12), mTrim, world, 0, 3.0, -8.95);
    // dørkarm
    B.mesh(B.box(0.12, 2.42, 0.1), mTrim, world, -0.66, 1.21, -8.96); B.mesh(B.box(0.12, 2.42, 0.1), mTrim, world, 0.66, 1.21, -8.96);
    B.mesh(B.box(1.44, 0.14, 0.1), mTrim, world, 0, 2.37, -8.96);
    var jl = B.mesh(B.plane(0.3, 2.3), mJamb, world, -0.6, 1.15, -9.15); jl.rotation.y = Math.PI / 2;
    var jr = B.mesh(B.plane(0.3, 2.3), mJamb, world, 0.6, 1.15, -9.15); jr.rotation.y = -Math.PI / 2;
    var jt = B.mesh(B.plane(1.2, 0.3), mJamb, world, 0, 2.3, -9.15); jt.rotation.x = Math.PI / 2;
    // vinduer, to rader, symmetrisk
    var winXs = [-10, -7.5, -5, -2.5, 2.5, 5, 7.5, 10];
    var mGlass = B.lam('#26313d', { emissive: new T.Color('#ffc46b'), emissiveIntensity: 0 });
    W.windowMats.push(mGlass);
    function win(x, y, w, h) {
      B.mesh(B.box(w + 0.16, h + 0.16, 0.06), mTrim, world, x, y, -8.97);
      B.mesh(B.box(w, h, 0.07), mGlass, world, x, y, -8.965);
      B.mesh(B.box(0.05, h, 0.08), mTrim, world, x, y, -8.95);
      B.mesh(B.box(w + 0.3, 0.08, 0.2), mTrim, world, x, y - h / 2 - 0.12, -8.9);
    }
    winXs.forEach(function (x) { win(x, 1.6, 1.0, 1.4); win(x, 4.6, 1.0, 1.5); });
    win(0, 4.6, 0.9, 1.5);
    // Rom bak døra (mørkt)
    var mRoom = B.lam('#2a2622', { side: T.DoubleSide });
    var rf = B.mesh(B.plane(6, 4), mRoom, world, 0, 0.002, -11); rf.rotation.x = -Math.PI / 2; rf.castShadow = false;
    var rb = B.mesh(B.plane(6, 3), mRoom, world, 0, 1.5, -13); rb.castShadow = true;
    var rl = B.mesh(B.plane(4, 3), mRoom, world, -3, 1.5, -11); rl.rotation.y = Math.PI / 2;
    var rr = B.mesh(B.plane(4, 3), mRoom, world, 3, 1.5, -11); rr.rotation.y = -Math.PI / 2;
    var rc = B.mesh(B.plane(6, 4), mRoom, world, 0, 3, -11); rc.rotation.x = Math.PI / 2;
    rc.layers.set(3); W.ceiling.push(rc);
    // innsiden av fasaden rundt døra
    function inner(x0, x1, y0, y1) { var p = B.mesh(B.plane(x1 - x0, y1 - y0), mRoom, world, (x0 + x1) / 2, (y0 + y1) / 2, -9.3); p.rotation.y = Math.PI; }
    inner(-3, -0.6, 0, 3); inner(0.6, 3, 0, 3); inner(-0.6, 0.6, 2.3, 3);

    // Gatelykter i alléen
    var mPost = B.lam('#2b2f35');
    var mLampHead = B.lam('#f1e6c8', { emissive: new T.Color('#ffcf7a'), emissiveIntensity: 0 });
    W.lampHeads.push(mLampHead);
    var postG = B.cyl(0.06, 0.09, 4, 8), headG = B.box(0.36, 0.32, 0.36), capG = B.g(new T.ConeGeometry(0.3, 0.2, 4)), armG = B.box(0.05, 0.05, 0.3);
    function lamp(parent, x, z) {
      var gl = new T.Group(); gl.position.set(x, 0, z); parent.add(gl);
      B.mesh(postG, mPost, gl, 0, 2, 0);
      B.mesh(headG, mLampHead, gl, 0, 4.0, 0, false);
      var cap = B.mesh(capG, mPost, gl, 0, 4.26, 0); cap.rotation.y = Math.PI / 4;
      B.mesh(B.cyl(0.14, 0.18, 0.25, 8), mPost, gl, 0, 0.12, 0);
      return gl;
    }
    [6, 10, 14, 18, 22, 26, 30].forEach(function (x) { lamp(world, x, -2.5); lamp(world, x, 2.5); });

    // ---- rekvisitter (hver med egne materialer for toning) ----
    function Prop(id, build) {
      var pb = new Builder(T); pb.geos = B.geos; // dele geometri-liste for dispose
      var grp = new T.Group(); world.add(grp);
      build(pb, grp);
      B.mats.push.apply(B.mats, pb.mats);
      W.props[id] = { obj: grp, mats: pb.mats, op: 1 };
    }
    Prop('dor', function (b, g) {
      var leaf = new T.Group(); leaf.position.set(-0.6, 0, -9.05); leaf.rotation.y = 1.75; g.add(leaf);
      b.mesh(b.box(1.16, 2.26, 0.05), b.lam('#5b3b28'), leaf, 0.58, 1.13, 0);
      b.mesh(b.box(0.9, 0.8, 0.02), b.lam('#4d311f'), leaf, 0.58, 1.65, 0.03);
      var hg = b.sph(0.03, 8, 6), hm = b.lam('#d8b25a');
      b.mesh(hg, hm, leaf, 1.04, 1.05, 0.05); b.mesh(hg, hm, leaf, 1.04, 1.05, -0.05);
    });
    Prop('klokke', function (b, g) {
      g.position.set(0, 3.4, -8.9);
      var face = b.mesh(b.cyl(0.45, 0.45, 0.06, 32), b.lam('#f6f1e4'), g, 0, 0, 0.0); face.rotation.x = Math.PI / 2;
      var rim = b.mesh(b.g(new T.TorusGeometry(0.45, 0.035, 8, 32)), b.lam('#2b2f35'), g, 0, 0, 0.03);
      var tick = b.box(0.025, 0.07, 0.01), mt = b.lam('#24272c');
      for (var i = 0; i < 12; i++) {
        var a = i / 12 * Math.PI * 2, tm = b.mesh(tick, mt, g, Math.sin(a) * 0.37, Math.cos(a) * 0.37, 0.035, false);
        tm.rotation.z = -a;
      }
      var hh = new T.Group(); hh.position.z = 0.04; g.add(hh);
      var hg = b.box(0.03, 0.24, 0.01); hg.translate(0, 0.1, 0); b.mesh(hg, mt, hh, 0, 0, 0, false);
      var mh = new T.Group(); mh.position.z = 0.05; g.add(mh);
      var mg = b.box(0.02, 0.35, 0.01); mg.translate(0, 0.15, 0); b.mesh(mg, mt, mh, 0, 0, 0, false);
      b.mesh(b.cyl(0.03, 0.03, 0.02, 10), mt, g, 0, 0, 0.055, false).rotation.x = Math.PI / 2;
      W.clockHands = { h: hh, m: mh };
    });
    Prop('lykt1', function (b, g) {
      var mp = b.lam('#2b2f35'), mh = b.lam('#f1e6c8', { emissive: new T.Color('#ffcf7a'), emissiveIntensity: 0 });
      W.lampHeads.push(mh);
      b.mesh(postG, mp, g, 0, 2, 0);
      b.mesh(headG, mh, g, 0, 4.0, 0, false);
      b.mesh(capG, mp, g, 0, 4.26, 0).rotation.y = Math.PI / 4;
      b.mesh(b.cyl(0.14, 0.18, 0.25, 8), mp, g, 0, 0.12, 0);
    });
    Prop('bord', function (b, g) {
      b.mesh(b.cyl(0.42, 0.42, 0.04, 20), b.lam('#e3dacb'), g, 0, 0.73, 0);
      b.mesh(b.cyl(0.035, 0.035, 0.7, 8), b.lam('#2f3338'), g, 0, 0.37, 0);
      b.mesh(b.cyl(0.25, 0.28, 0.03, 16), b.lam('#2f3338'), g, 0, 0.015, 0);
    });
    function chair(b, g) {
      var mw = b.lam('#7a5435'), mm = b.lam('#2f3338');
      b.mesh(b.box(0.42, 0.04, 0.42), mw, g, 0, 0.44, 0);
      var lg = b.box(0.03, 0.44, 0.03);
      [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(function (p) { b.mesh(lg, mm, g, p[0], 0.22, p[1]); });
      b.mesh(b.box(0.42, 0.36, 0.03), mw, g, 0, 0.66, -0.2);
      b.mesh(b.box(0.03, 0.42, 0.03), mm, g, -0.18, 0.66, -0.2); b.mesh(b.box(0.03, 0.42, 0.03), mm, g, 0.18, 0.66, -0.2);
    }
    Prop('stolV', chair); Prop('stolO', chair);
    Prop('kopp', function (b, g) {
      b.mesh(b.cyl(0.04, 0.034, 0.095, 14), b.lam('#f4f1ea'), g, 0, 0.0475, 0);
      b.mesh(b.cyl(0.036, 0.036, 0.004, 14), b.lam('#5a3a22'), g, 0, 0.093, 0, false);
      var h = b.mesh(b.g(new T.TorusGeometry(0.022, 0.006, 6, 12)), b.lam('#f4f1ea'), g, 0.045, 0.05, 0); h.rotation.y = Math.PI / 2;
      b.mesh(b.cyl(0.075, 0.07, 0.008, 16), b.lam('#f4f1ea'), g, 0, 0.004, 0);
    });
    Prop('krukke', function (b, g) {
      b.mesh(b.cyl(0.3, 0.22, 0.45, 10), b.lam('#b5654a', { flatShading: true }), g, 0, 0.225, 0);
      b.mesh(b.cyl(0.32, 0.32, 0.05, 10), b.lam('#9c533b', { flatShading: true }), g, 0, 0.45, 0);
      var bush = b.g(new T.IcosahedronGeometry(0.34, 1));
      var mg = b.lam('#557f3c', { flatShading: true });
      b.mesh(bush, mg, g, 0, 0.62, 0);
      b.mesh(bush, mg, g, 0.12, 0.7, 0.08).scale.setScalar(0.6);
      b.mesh(bush, mg, g, -0.14, 0.68, -0.06).scale.setScalar(0.55);
    });
    Prop('benk', function (b, g) {
      var mw = b.lam('#8a6040'), mm = b.lam('#2b2f35');
      b.mesh(b.box(1.6, 0.05, 0.42), mw, g, 0, 0.45, 0);
      b.mesh(b.box(1.6, 0.28, 0.04), mw, g, 0, 0.72, -0.2);
      [-0.7, 0.7].forEach(function (x) { b.mesh(b.box(0.05, 0.45, 0.4), mm, g, x, 0.225, 0); b.mesh(b.box(0.05, 0.4, 0.05), mm, g, x, 0.65, -0.21); });
    });
    Prop('brev', function (b, g) {
      b.mesh(b.box(0.22, 0.004, 0.16), b.lam('#faf7ef'), g, 0, 0.002, 0);
      b.mesh(b.box(0.035, 0.005, 0.03), b.lam('#c0392b'), g, 0.08, 0.003, -0.05);
      var lm = b.lam('#9a958b');
      for (var i = 0; i < 4; i++) b.mesh(b.box(0.13, 0.005, 0.006), lm, g, -0.02, 0.003, -0.02 + i * 0.025, false);
    });
    Prop('sokkel', function (b, g) {
      b.mesh(b.box(0.5, 0.8, 0.5), b.lam('#8f8b84'), g, 0, 0.4, 0);
      b.mesh(b.box(0.56, 0.04, 0.56), b.lam('#a29e96'), g, 0, 0.8, 0);
    });
    Prop('suppe', function (b, g) {
      var pts = []; for (var i = 0; i <= 8; i++) { var t = i / 8; pts.push(new T.Vector2(0.06 + 0.12 * Math.sin(t * Math.PI / 2), 0.11 * (1 - Math.cos(t * Math.PI / 2)))); }
      var bowl = b.g(new T.LatheGeometry(pts, 20));
      b.mesh(bowl, b.lam('#f2eee6', { side: T.DoubleSide }), g, 0, 0.02, 0);
      var s = b.mesh(b.g(new T.CircleGeometry(0.165, 20)), b.lam('#c46a2c'), g, 0, 0.115, 0); s.rotation.x = -Math.PI / 2;
      b.mesh(b.cyl(0.07, 0.08, 0.02, 16), b.lam('#e5e0d6'), g, 0, 0.01, 0);
      var sp = b.mesh(b.box(0.02, 0.01, 0.2), b.lam('#b9bcc0'), g, 0.06, 0.13, 0.04); sp.rotation.y = 0.5; sp.rotation.x = -0.4;
    });
    Prop('bamse', function (b, g) {
      var mb = b.lam('#a0703f', { flatShading: true }), ml = b.lam('#d2a878', { flatShading: true }), me = b.lam('#1a1512');
      var body = b.sph(0.12, 10, 8); body.scale(1, 1.15, 0.9);
      b.mesh(body, mb, g, 0, 0.14, 0);
      b.mesh(b.sph(0.09, 10, 8), mb, g, 0, 0.33, 0.01);
      b.mesh(b.sph(0.04, 8, 6), ml, g, 0, 0.31, 0.085);
      b.mesh(b.sph(0.035, 8, 6), mb, g, 0.07, 0.41, 0); b.mesh(b.sph(0.035, 8, 6), mb, g, -0.07, 0.41, 0);
      b.mesh(b.sph(0.012, 6, 5), me, g, 0.032, 0.35, 0.078, false); b.mesh(b.sph(0.012, 6, 5), me, g, -0.032, 0.35, 0.078, false);
      b.mesh(b.sph(0.014, 6, 5), me, g, 0, 0.325, 0.12, false);
      var arm = b.sph(0.04, 8, 6); arm.scale(1, 1.6, 1);
      b.mesh(arm, mb, g, 0.12, 0.17, 0.03); b.mesh(arm, mb, g, -0.12, 0.17, 0.03);
      b.mesh(b.sph(0.05, 8, 6), mb, g, 0.07, 0.04, 0.06); b.mesh(b.sph(0.05, 8, 6), mb, g, -0.07, 0.04, 0.06);
    });
    Prop('gravlys', function (b, g) {
      b.mesh(b.cyl(0.065, 0.06, 0.16, 12), b.lam('#a3201a', { transparent: true, opacity: 0.92 }), g, 0, 0.08, 0);
      b.mesh(b.cyl(0.07, 0.07, 0.02, 12), b.lam('#c9a227'), g, 0, 0.165, 0);
      var fl = b.mesh(b.g(new T.ConeGeometry(0.012, 0.045, 8)), b.basic('#ffd56b'), g, 0, 0.2, 0, false);
      fl.userData.flame = true;
      var glow = new T.Sprite(new T.SpriteMaterial({ map: W.glow || (W.glow = glowTex(T)), color: '#ffb84d', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.8 }));
      b.mats.push(glow.material); glow.scale.set(0.3, 0.3, 0.3); glow.position.set(0, 0.2, 0); g.add(glow);
    });
    Prop('ball', function (b, g) {
      b.mesh(b.sph(0.11, 22, 16), b.lam('#ece7da'), g, 0, 0, 0);
    });
    Prop('maane', function (b, g) {
      var m = b.mesh(b.g(new T.CircleGeometry(2.5, 48)), b.basic('#f4efe0', { fog: false }), g, 0, 0, 0, false);
      m.castShadow = false;
    });
    Prop('skinner', function (b, g) {
      var mr = b.lam('#9aa3ad'), ms = b.lam('#5b4632');
      b.mesh(b.box(0.04, 0.04, 6), mr, g, -0.3, 0.05, 0); b.mesh(b.box(0.04, 0.04, 6), mr, g, 0.3, 0.05, 0);
      for (var i = 0; i < 12; i++) b.mesh(b.box(0.8, 0.03, 0.1), ms, g, 0, 0.015, -2.75 + i * 0.5);
    });
    Prop('kran', function (b, g) {
      var mm = b.lam('#3a3f46');
      b.mesh(b.box(0.9, 0.2, 0.9), mm, g, 0, 0.1, 0);
      b.mesh(b.cyl(0.08, 0.08, 1.5, 8), mm, g, 0, 0.95, 0);
      var arm = b.mesh(b.box(0.1, 0.1, 4), b.lam('#ffb000'), g, 0, 1.75, 1.0); arm.rotation.x = -0.25;
      b.mesh(b.box(0.4, 0.4, 0.4), mm, g, 0, 1.4, -1.0);
    });

    // studiovegg og lysdis
    var wallMat = B.lam('#d8d4cc', { transparent: true, opacity: 0, emissive: new T.Color('#000000') });
    var wall = B.mesh(B.plane(10, 5.2), wallMat, world, 0, 2.6, -4.6); wall.castShadow = false; wall.visible = false;
    W.wall = wall; W.wallMat = wallMat;
    var haze = new T.Sprite(new T.SpriteMaterial({ map: W.glow || (W.glow = glowTex(T)), color: '#ffffff', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 }));
    B.mats.push(haze.material); haze.visible = false; world.add(haze); W.haze = haze;

    // gatelyktenes lys
    W.lampLights = [];
    [[2.5, 3.7, -3], [6, 3.7, 2.5]].forEach(function (p) {
      var pl = new T.PointLight('#ffc879', 0, 14, 1.6); pl.position.set(p[0], p[1], p[2]); world.add(pl); W.lampLights.push(pl);
    });
    W.group = world;
    return W;
  }

  /* ---------------- 4.3 Hjelpeobjekter i oversikten (lag 1) ---------------- */
  /* Alle hjelpeobjekter bruker rollen 'helper' (uopplyst, toneMapped: false, uten tåke og kontur),
     så de har samme farger i alle lysmiljøer (ART §5.7). Geometrien eies av Builder B. */
  function buildHelpers(T, B0, look, scene) {
    var B = Object.create(B0);
    B.lam = B.basic = function (color, o) {
      o = o || {};
      return look.mat('helper', color, { own: true, transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity,
        depthWrite: o.depthWrite == null ? true : o.depthWrite, side: o.side === T.DoubleSide ? 'double' : 'front' });
    };
    var H = { group: new T.Group() };
    scene.add(H.group);
    var cBlue = '#4fc3f7', cAmber = '#ffb000';
    var mBody = B.lam('#3a424c'), mDark = B.lam('#1d2228'), mBlue = B.basic(cBlue), mMetal = B.lam('#59616a');   // mørk grå som i baseline (uopplyst)

    // kameramodell (ser mot −Z lokalt)
    var cam = H.cam = new T.Group(); H.group.add(cam);
    B.mesh(B.box(0.2, 0.2, 0.34), mBody, cam, 0, 0, 0.04, false);
    var lens = B.mesh(B.cyl(0.07, 0.085, 0.16, 16), mDark, cam, 0, 0, -0.2, false); lens.rotation.x = Math.PI / 2;
    var ringM = B.mesh(B.cyl(0.088, 0.088, 0.02, 16), mBlue, cam, 0, 0, -0.27, false); ringM.rotation.x = Math.PI / 2;
    B.mesh(B.box(0.05, 0.06, 0.2), mDark, cam, 0, 0.13, 0.02, false);
    B.mesh(B.box(0.08, 0.06, 0.06), mDark, cam, -0.12, 0.04, 0.18, false);
    var rec = B.mesh(B.sph(0.018, 6, 5), B.basic('#ff3b30'), cam, 0.07, 0.11, -0.1, false);

    // synsfelt-pyramide
    var fg = new T.BufferGeometry();
    fg.setAttribute('position', new T.BufferAttribute(new Float32Array(5 * 3), 3));
    fg.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1]);
    B.geos.push(fg);
    H.fovMat = B.basic(cBlue, { transparent: true, opacity: 0.13, side: T.DoubleSide, depthWrite: false });
    H.fov = new T.Mesh(fg, H.fovMat); H.fov.frustumCulled = false; H.group.add(H.fov);
    var eg = new T.BufferGeometry();
    eg.setAttribute('position', new T.BufferAttribute(new Float32Array(16 * 3), 3)); B.geos.push(eg);
    H.fovEdgeMat = new T.LineBasicMaterial({ color: cBlue, transparent: true, opacity: 0.85 }); B.mats.push(H.fovEdgeMat);
    H.fovEdge = new T.LineSegments(eg, H.fovEdgeMat); H.fovEdge.frustumCulled = false; H.group.add(H.fovEdge);
    // siktelinje
    var sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3)); B.geos.push(sg);
    H.sightMat = new T.LineDashedMaterial({ color: cBlue, dashSize: 0.15, gapSize: 0.1, transparent: true, opacity: 0.9 }); B.mats.push(H.sightMat);
    H.sight = new T.Line(sg, H.sightMat); H.sight.frustumCulled = false; H.group.add(H.sight);
    H.targetDot = B.mesh(B.sph(0.04, 8, 6), mBlue, H.group, 0, 0, 0, false);

    // rigger
    H.rig = {};
    var tri = H.rig.stativ = new T.Group(); H.group.add(tri);
    var legG = B.cyl(0.018, 0.018, 1, 6); legG.translate(0, 0.5, 0);
    tri.legs = [0, 1, 2].map(function () { return B.mesh(legG, mMetal, tri, 0, 0, 0, false); });
    tri.head = B.mesh(B.cyl(0.05, 0.06, 0.08, 8), mDark, tri, 0, 0, 0, false);
    var dol = H.rig.dolly = new T.Group(); H.group.add(dol);
    dol.cart = B.mesh(B.box(0.6, 0.2, 0.9), B.lam('#46505a'), dol, 0, 0.17, 0, false);
    dol.col = B.mesh(legG, mMetal, dol, 0, 0.27, 0, false); dol.col.scale.set(2.2, 1, 2.2);
    var rails = dol.rails = new T.Group(); dol.add(rails);
    var railG = B.box(0.035, 0.035, 1);
    rails.a = B.mesh(railG, mMetal, rails, -0.25, 0.03, 0, false); rails.b = B.mesh(railG, mMetal, rails, 0.25, 0.03, 0, false);
    rails.sleepers = []; var slG = B.box(0.7, 0.025, 0.08), slM = B.lam('#6b5440');
    for (var i = 0; i < 40; i++) rails.sleepers.push(B.mesh(slG, slM, rails, 0, 0.012, 0, false));
    var kr = H.rig.kran = new T.Group(); H.group.add(kr);
    kr.base = B.mesh(B.box(0.8, 0.18, 0.8), B.lam('#46505a'), kr, 0, 0.09, 0, false);
    kr.mast = B.mesh(legG, mMetal, kr, 0, 0, 0, false); kr.mast.scale.set(3, 1.5, 3);
    var armG = B.box(1, 1, 1); armG.translate(0, 0, -0.5);
    kr.arm = B.mesh(armG, B.lam('#ffb000'), kr, 0, 1.5, 0, false);
    kr.cw = B.mesh(B.box(0.35, 0.35, 0.35), mDark, kr, 0, 1.5, 0, false);
    var hand = H.rig.hand = new T.Group(); H.group.add(hand);
    B.mesh(B.box(0.05, 0.16, 0.06), mDark, hand, 0, -0.18, 0.05, false);
    var hs = B.sph(0.045, 8, 6); B.mesh(hs, B.lam('#d9a57f'), hand, 0, -0.28, 0.05, false);
    B.mesh(hs, B.lam('#d9a57f'), hand, -0.15, 0.0, 0.12, false);

    // bevegelsesbane, vinkelbue, akse, fokusplan
    function dynLine(n, color, dashed, opacity) {
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setDrawRange(0, 0); B.geos.push(g);
      var m = dashed ? new T.LineDashedMaterial({ color: color, dashSize: 0.22, gapSize: 0.14, transparent: true, opacity: opacity })
                     : new T.LineBasicMaterial({ color: color, transparent: true, opacity: opacity });
      B.mats.push(m);
      var l = new T.Line(g, m); l.frustumCulled = false; H.group.add(l); return l;
    }
    H.path = dynLine(80, cAmber, true, 0.95);
    H.arc = dynLine(40, cAmber, false, 1);
    H.horiz = dynLine(2, cAmber, true, 0.8);
    H.axis = dynLine(2, cAmber, false, 1);
    H.focusMat = B.basic(cAmber, { transparent: true, opacity: 0.14, side: T.DoubleSide, depthWrite: false });
    H.focus = B.mesh(B.plane(1, 1), H.focusMat, H.group, 0, 0, 0, false);
    H.focusEdge = new T.LineSegments(B.g(new T.EdgesGeometry(new T.PlaneGeometry(1, 1))), new T.LineBasicMaterial({ color: cAmber, transparent: true, opacity: 0.7 }));
    B.mats.push(H.focusEdge.material); H.focus.add(H.focusEdge);

    // lampemodeller
    H.lamps = {};
    ['key', 'fill', 'back'].forEach(function (k) {
      var g = new T.Group(); H.group.add(g);
      var headG = new T.Group(); g.add(headG);
      var housing = B.mesh(B.box(1, 1, 0.14), B.lam('#2a2f36'), headG, 0, 0, 0.05, false);
      var faceMat = B.basic('#ffffff', { transparent: true, opacity: 1 });
      var face = B.mesh(B.plane(1, 1), faceMat, headG, 0, 0, -0.025, false); face.rotation.y = Math.PI;
      var stand = B.mesh(legG, mMetal, g, 0, 0, 0, false);
      var coneMat = B.basic('#ffffff', { transparent: true, opacity: 0.08, side: T.DoubleSide, depthWrite: false });
      var coneG = B.g(new T.ConeGeometry(1, 1, 20, 1, true)); coneG.translate(0, -0.5, 0); coneG.rotateX(-Math.PI / 2);
      var cone = new T.Mesh(coneG, coneMat); g.add(cone);
      H.lamps[k] = { g: g, head: headG, housing: housing, face: face, faceMat: faceMat, stand: stand, cone: cone, coneMat: coneMat };
    });

    // bakkerutenett for orientering
    var grid = new T.GridHelper(60, 60, 0x55606c, 0x3a424c);
    grid.material.transparent = true; grid.material.opacity = 0.22; grid.position.y = 0.012;
    B.mats.push(grid.material); B.geos.push(grid.geometry);
    H.group.add(grid);

    // linjene (pyramidekanter, baner, rutenett) skal heller ikke tonemappes eller tåkelegges
    H.group.traverse(function (o) {
      if (o.material && !o.isMesh) { o.material.toneMapped = false; o.material.fog = false; }
      if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; }
    });
    setLayer(H.group, 1);
    return H;
  }

  /* =====================================================================
   * 5. Tilstand: evaluering og interpolasjon
   * ===================================================================== */
  function actorEyePoint(kind, act) {
    var P = poseParams(act.pose);
    return [act.pos[0], (act.pos[1] || 0) + eyeHeight(kind, P), act.pos[2]];
  }

  function loopParam(mv, t) {
    var dur = Math.max(0.05, mv.duration || 1), c = Math.max(0, t) / dur;
    var mode = mv.loop || 'none';
    if (mode === 'none') { var x = clamp(c, 0, 1); return { x: x, leg: 0, f: x, fwd: true }; }
    var k = Math.floor(c), f = c - k;
    if (mode === 'loop') return { x: f, leg: k, f: f, fwd: true };
    var fwd = (k % 2) === 0;
    return { x: fwd ? f : 1 - f, leg: k, f: f, fwd: fwd };
  }

  function sampleKeys(keys, e, field, isLog) {
    var ks = [];
    for (var i = 0; i < keys.length; i++) if (keys[i] && keys[i][field] !== undefined && keys[i][field] !== null) ks.push(keys[i]);
    if (!ks.length) return undefined;
    ks.sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
    if (e <= (ks[0].t || 0)) return ks[0][field];
    var last = ks[ks.length - 1];
    if (e >= (last.t || 0)) return last[field];
    for (var j = 0; j < ks.length - 1; j++) {
      var a = ks[j], b = ks[j + 1], ta = a.t || 0, tb = b.t || 0;
      if (e >= ta && e <= tb) {
        var u = tb > ta ? (e - ta) / (tb - ta) : 0;
        var va = a[field], vb = b[field];
        if (Array.isArray(va)) return lerp3(va, vb, u);
        if (typeof va === 'number') return isLog === 'ang' ? lerpAng(va, vb, u) : isLog ? Math.exp(lerp(Math.log(va), Math.log(vb), u)) : lerp(va, vb, u);
        return u < 0.5 ? va : vb;
      }
    }
    return last[field];
  }

  /* Myk blanding mellom to stående poser i en bevegelse (f.eks. gå → peke: armen løftes jevnt mot døra
     i stedet for å hoppe midt mellom nøklene). Bare stående poser med samme hofte/lean (øyehøyden låst);
     'gaa'/'lope' regnes som 'staa'. Gir { a, b, u } eller null. */
  var MIX_POSES = { staa: 1, gaa: 1, lope: 1, peke: 1, holde: 1 };
  function samplePoseMix(keys, e) {
    var ks = [];
    for (var i = 0; i < keys.length; i++) if (keys[i] && typeof keys[i].pose === 'string') ks.push(keys[i]);
    if (ks.length < 2) return null;
    ks.sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
    for (var j = 0; j < ks.length - 1; j++) {
      var a = ks[j], b = ks[j + 1], ta = a.t || 0, tb = b.t || 0;
      if (e < ta || e > tb || tb <= ta) continue;
      var pa = a.pose === 'gaa' || a.pose === 'lope' ? 'staa' : a.pose, pb = b.pose === 'gaa' || b.pose === 'lope' ? 'staa' : b.pose;
      if (pa === pb || !MIX_POSES[pa] || !MIX_POSES[pb] || a.pose === 'lope' || b.pose === 'lope') return null;
      return { a: pa, b: pb, u: (e - ta) / (tb - ta) };
    }
    return null;
  }

  function keyPathLen(keys, e) {
    // lengde langs nøkkelposisjonene fra t=0 til e, og totalt
    var ks = keys.filter(function (k) { return isArr3(k.pos); }).sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
    var total = 0, upto = 0;
    for (var i = 0; i < ks.length - 1; i++) {
      var l = distXZ(ks[i].pos, ks[i + 1].pos), ta = ks[i].t || 0, tb = ks[i + 1].t || 0;
      total += l;
      if (e >= tb) upto += l; else if (e > ta) upto += l * (e - ta) / Math.max(1e-6, tb - ta);
    }
    return { total: total, upto: upto };
  }

  /* Akselerasjon langs ganglinja (m/s²): figuren lener seg inn i starten og bremser med kroppen. */
  function moveAcc(mv, keys, lp, total, dur) {
    var h = 0.02, a = clamp(lp.f - h, 0, 1), b = clamp(lp.f + h, 0, 1);
    if (b - a < 1e-6 || (mv.loop || 'none') === 'loop') return 0;
    return clamp((moveEaseD(mv, b) - moveEaseD(mv, a)) / (b - a) * total / (dur * dur), -3, 3);
  }

  /* Aktørens bevegelse i en shot ved tid t: posisjon, retning og positur (uten gangplan).
     phase/walk/run her er reserven for figurer uten gangplan (legacy). */
  function moveActorAt(shot, k, t) {
    var a = shot.actors[k], mv = shot.move;
    var A = { pos: (a.pos || [0, 0, 0]).slice(), rotY: a.rotY || 0, pose: a.pose || 'staa', walk: 0, run: 0, phase: 0, turn: 0, moving: false, forceRun: false };
    var keys = mv && mv.actors && mv.actors[k];
    if (!keys || !keys.length) return A;
    var lp = loopParam(mv, t || 0);
    var e = moveEase(mv, lp.x);
    var dur = Math.max(0.05, mv.duration || 1), v2;
    if ((v2 = sampleKeys(keys, e, 'pos')) !== undefined) A.pos = v2;
    if ((v2 = sampleKeys(keys, e, 'pose')) !== undefined) A.pose = v2;
    A.poseMix = samplePoseMix(keys, e);
    var baseRot = sampleKeys(keys, e, 'rotY', 'ang');   // korteste vei mellom vinklene (−165° → 180° er 15°, ikke en hel runde)
    var pl = keyPathLen(keys, e);
    if (pl.total > 0.05) {
      var dd = moveEaseD(mv, lp.x);
      var speed = dd * pl.total / dur;
      var cum = (mv.loop === 'pingpong') ? lp.leg * pl.total + (lp.fwd ? pl.upto : pl.total - pl.upto)
              : (mv.loop === 'loop') ? lp.leg * pl.total + pl.upto : pl.upto;
      var running = A.pose === 'lope' || speed > 2.3;
      var amt = clamp(speed / 0.7, 0, 1);
      A.run = running ? amt : 0; A.walk = running ? 0 : amt;
      A.acc = moveAcc(mv, keys, lp, pl.total, dur);
      A.phase = cum / (running ? STRIDE_RUN : STRIDE_WALK) * Math.PI * 2;
      A.moving = true; A.forceRun = A.pose === 'lope';
      if (A.pose === 'gaa' || A.pose === 'lope') A.pose = 'staa';
      // retning: nøkkelens rotY framover, snu i endene ved pingpong
      var ks = keys.filter(function (q) { return isArr3(q.pos); });
      var h = baseRot !== undefined ? baseRot : headingDeg(ks[ks.length - 1].pos[0] - ks[0].pos[0], ks[ks.length - 1].pos[2] - ks[0].pos[2]);
      var off = 0;
      if (mv.loop === 'pingpong') {
        // hele vendingen (180°) skjer i slutten av hvert strekk, mens farten er nær null. Da er figuren alltid
        // vendt riktig vei ved starten av et strekk (også ved t = 0), og den periodiske gangplanen er sammenhengende.
        var f = lp.f, z = 0.12;
        off = (lp.fwd ? 0 : 180) + (f > 1 - z ? 180 * smooth((f - 1 + z) / z) : 0);
        // vending: små tripp på stedet (rotY øker gjennom hele vendingen → positiv dreieretning)
        if (f > 1 - z) A.turn = Math.sin(Math.PI * smooth((f - 1 + z) / z));
      }
      A.rotY = h + off;
    } else if (baseRot !== undefined) A.rotY = baseRot;
    return A;
  }

  /* =====================================================================
   * Gangplan (ART §3.5, AD runde 1 pkt. 4)
   * Føttene settes i VERDENSKOORDINATER og står helt stille gjennom hele
   * standfasen – også under ease inn/ut, i svinger og når figuren snur.
   * Gangfasen drives av tilbakelagt distanse (fase += fart/steglengde), og
   * steglengden vokser med farten; over ca. 2,2 m/s glir gangen over i løp.
   * Planen bygges én gang (sekvensielt, deterministisk) for en bevegelse eller
   * en overgang og slås opp med at(t) – en ren funksjon av (bevegelse, t).
   * ===================================================================== */
  /* vn = fart i figurens egen skala (m/s). S = steglengde for en hel syklus (to skritt),
     f = standandel. Standlengden f·S holdes ≤ ca. 0,6 m, så beina når fram uten å senke hofta mye. */
  function gaitShape(vn, run) {
    // AD r2 pkt. 2: gange går aldri over i løp – bare figurer som skal løpe (pose 'lope') får løpesyklus.
    // Høyere fart i gange gir høyere takt; steglengden er begrenset av Sw (≤ 0,58 m per skritt).
    var rf = run ? Math.max(smooth((vn - 1.9) / 0.6), smooth(vn / 0.6)) : 0;
    var ex = Math.exp(-2 * vn / 1.0), Sw = 1.04 * (1 - ex) / (1 + ex);     // 1,04·tanh(v/1,0): skritt ≤ 0,52 m (AD r2 pkt. 2)
    var fw = 0.62 - 0.08 * smooth((vn - 1) / 1.2);
    var Sr = 1.1 + 0.32 * vn, fr = clamp(0.40 / Sr, 0.17, 0.36);
    return { rf: rf, S: lerp(Sw, Sr, rf), f: lerp(fw, fr, rf) };
  }
  var GAIT_HALF = 0.095;
  /* Løpets svingfot (andel av svingen q → vannrett andel / høyde i m ved full fart). Avledet fra ønsket
     fotposisjon relativt til hofta: −0,2 m ved fraspark, −0,35 i svevet, hæl mot setet (−0,25; 0,36 m)
     mens det andre beinet står, foran kneet (+0,1) ved kneløftet, +0,3 strakt fram, +0,2 ved isett. */
  var RUN_HQ = [[0, 0], [0.2, 0.09], [0.375, 0.223], [0.5, 0.372], [0.7, 0.705], [0.85, 0.923], [1, 1]];
  var RUN_Y = [[0, 0], [0.2, 0.08], [0.375, 0.22], [0.5, 0.34], [0.6, 0.36], [0.7, 0.3], [0.85, 0.14], [1, 0]];
  function tabCR(tb, x) {
    var n = tb.length;
    if (x <= tb[0][0]) return tb[0][1];
    for (var i = 1; i < n; i++) if (x <= tb[i][0]) {
      var a = tb[i - 1], b = tb[i], h = b[0] - a[0], t = (x - a[0]) / h;
      var p0 = i > 1 ? tb[i - 2] : a, p3 = i < n - 1 ? tb[i + 1] : b;
      var m1 = (b[1] - p0[1]) / Math.max(1e-6, b[0] - p0[0]) * h, m2 = (p3[1] - a[1]) / Math.max(1e-6, p3[0] - a[0]) * h;
      var t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * m2;
    }
    return tb[n - 1][1];
  }     // fotens sideavstand fra midtlinja (figurskala)
  function wrapRad(a) { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; }
  function figScale(k) {
    var FF = window.FilmFigures;
    return (FIGS_OK && FF.KINDS && FF.KINDS[k] && FF.KINDS[k].S) || (k === 'B' ? 1.088 : 1);
  }

  /* sample(t) → { x, z, h (grader), run (bool) }.
     o: { S (figurskala), t0, t1, periodic (periode i s, 0 = nei), feet0 ([[x, z, yaw], [x, z, yaw]] | null) } */
  function buildGait(sample, o) {
    var S = o.S || 1, t0 = o.t0 || 0, t1 = Math.max(t0 + 0.05, o.t1), per = o.periodic || 0;
    // periodisk: tre perioder, oppslag i den midterste (innsvingt); ellers 1,2 s ekstra så siste skritt lander
    var tEnd = per ? t0 + 3 * per : t1 + 1.2;
    var N = clamp(Math.ceil((tEnd - t0) * 60), 8, 9000), dt = (tEnd - t0) / N, i, j;
    var X = new Float64Array(N + 1), Z = new Float64Array(N + 1), H = new Float64Array(N + 1), V = new Float64Array(N + 1), VT = new Float64Array(N + 1), RN = new Uint8Array(N + 1);
    for (i = 0; i <= N; i++) {
      var tt = t0 + i * dt;
      var s = sample(per ? t0 + ((tt - t0) % per) : Math.min(tt, t1));
      X[i] = s.x; Z[i] = s.z; H[i] = s.h * DEG; RN[i] = s.run ? 1 : 0;
    }
    for (i = 0; i <= N; i++) {
      var ia = Math.max(0, i - 1), ib = Math.min(N, i + 1);
      var ddx = X[ib] - X[ia], ddz = Z[ib] - Z[ia], dh = wrapRad(H[ib] - H[ia]);
      // fart i figurskala + dreiing på stedet (0,22 m per radian) → tripp når figuren snur
      V[i] = (Math.sqrt(ddx * ddx + ddz * ddz) / S + 0.22 * Math.abs(dh)) / Math.max(1e-6, (ib - ia) * dt);
      VT[i] = Math.sqrt(ddx * ddx + ddz * ddz) / S / Math.max(1e-6, (ib - ia) * dt);     // bare forflytning
    }
    function simulate(scale) {
      var C = new Float64Array(N + 1), RF = new Float32Array(N + 1), GG = new Float32Array(N + 1);
      var feet = [], c = 0;
      for (j = 0; j < 2; j++) {
        var sj = j === 0 ? 1 : -1, ch = Math.cos(H[0]), shh = Math.sin(H[0]);
        var P0 = o.feet0 && o.feet0[j] ? [o.feet0[j][0], o.feet0[j][1]] : [X[0] + ch * sj * GAIT_HALF * S, Z[0] - shh * sj * GAIT_HALF * S];
        var y0 = o.feet0 && o.feet0[j] ? o.feet0[j][2] : H[0];
        // standandelen for første skritt fra farten i starten (en bevegelse kan starte i full fart)
        feet.push({ off: j * 0.5, sw: false, k: 0, f: gaitShape(V[0], RN[0]).f, t: t0, P: P0, yaw: y0, segs: [], from: null, yawFrom: 0, side: sj });
      }
      for (i = 0; i <= N; i++) {
        var ti = t0 + i * dt, v = V[i], sh = gaitShape(v, RN[i]);
        RF[i] = sh.rf; GG[i] = smooth(v / 0.25);
        if (i > 0) {
          var rate = v / Math.max(sh.S, 1e-4) * smooth(v / 0.05) * scale;
          if (feet[0].sw || feet[1].sw) rate = Math.max(rate, 1.5);     // et påbegynt skritt fullføres
          var cPrev = c;
          c += rate * dt;
          for (j = 0; j < 2; j++) {
            var F = feet[j], cj = c + F.off, other = feet[1 - j];
            if (!F.sw) {
              var thr = F.k + F.f;
              // feiltrigger: står foten langt fra der den hører hjemme under kroppen (figuren har snudd eller
              // stoppet mellom to skritt), tas et ekstra korrigeringsskritt – ellers blir standen et dypt utfall
              var chh = Math.cos(H[i]), shh2 = Math.sin(H[i]), lat0 = F.side * GAIT_HALF * S;
              var ex2 = F.P[0] - (X[i] + chh * lat0), ez2 = F.P[1] - (Z[i] - shh2 * lat0);
              var fixStep = !other.sw && sh.rf < 0.05 && ti - F.t > 0.3 && (Math.sqrt(ex2 * ex2 + ez2 * ez2) > 0.2 * S || Math.abs(wrapRad(H[i] - F.yaw)) > 0.7);
              if ((cj >= thr && v > 0.03 && !(sh.rf < 0.5 && other.sw)) || fixStep) {
                var over = cj - thr, adv = c - cPrev;
                var tl = adv > 1e-9 && over >= 0 && over < adv ? ti - dt * over / adv : ti - dt * 0.5;
                if (over > adv || over < 0) F.k = cj - F.f;   // ventet (eller korrigeringsskritt): neste isett regnes fra løftet
                // løp: lås føttene til motfase igjen (isett ved hele sykluser + fotens forskyvning), ellers kan en
                // forsinkelse fra gangstarten gjøre løpet til «galopp» med nesten samtidige isett (AD r2 pkt. 3)
                if (sh.rf > 0.3) F.k = Math.max(Math.floor(cj - F.f + 0.5), Math.ceil(cj - 0.85));
                F.segs.push({ sw: false, t0: F.t, t1: tl, P: F.P, yaw: F.yaw });
                F.sw = true; F.t = tl; F.from = F.P; F.yawFrom = F.yaw;
              }
            } else if (cj >= F.k + 1 && ti - F.t >= 0.12) {
              var ov2 = cj - (F.k + 1), ad2 = c - cPrev;
              var fr = ad2 > 1e-9 ? clamp(ov2 / ad2, 0, 1) : 0;
              var tp = Math.max(F.t + 0.1, ti - dt * fr);
              var k0 = Math.max(0, i - 1), u = 1 - fr;
              var px = lerp(X[k0], X[i], u), pz = lerp(Z[k0], Z[i], u), ph2 = H[k0] + wrapRad(H[i] - H[k0]) * u;
              // skrittets lengde fra forflytningen (ikke dreiingen): snur figuren på stedet, settes føttene under kroppen
              var shT = gaitShape(VT[i], RN[i]), L = Math.min(sh.f * sh.S, shT.f * shT.S + 0.04), fwd = (L / 2 + lerp(0.02, 0.015, sh.rf)) * S, lat = F.side * GAIT_HALF * S;
              var cc = Math.cos(ph2), ss = Math.sin(ph2);
              var P = [px + cc * lat + ss * fwd, pz - ss * lat + cc * fwd];
              var dist = Math.sqrt((P[0] - F.from[0]) * (P[0] - F.from[0]) + (P[1] - F.from[1]) * (P[1] - F.from[1]));
              var Hl = lerp(0.075, 0.36, sh.rf) * clamp(dist / S / lerp(0.5, 0.9, sh.rf), 0.18, 1) * S;
              F.segs.push({ sw: true, t0: F.t, t1: tp, from: F.from, to: P, yawFrom: F.yawFrom, yawTo: ph2, H: Hl, rf: sh.rf });
              F.sw = false; F.t = tp; F.P = P; F.yaw = ph2; F.k += 1; F.f = sh.f;
            }
          }
        }
        C[i] = c;
      }
      for (j = 0; j < 2; j++) {
        var Fe = feet[j];
        if (Fe.sw) Fe.segs.push({ sw: true, t0: Fe.t, t1: Math.max(Fe.t + 0.1, tEnd), from: Fe.from, to: Fe.from, yawFrom: Fe.yawFrom, yawTo: Fe.yawFrom, H: 0.02 * S, rf: 0 });
        else Fe.segs.push({ sw: false, t0: Fe.t, t1: Infinity, P: Fe.P, yaw: Fe.yaw });
      }
      return { C: C, RF: RF, GG: GG, feet: feet };
    }
    var sim = simulate(1);
    if (per) {
      // lukk syklusen: et helt antall gangsykluser per periode, så tilstanden ved omslaget er lik
      var i1 = Math.round(N / 3), i2 = Math.round(2 * N / 3);
      var dc = sim.C[i2] - sim.C[i1];
      if (dc > 0.3) sim = simulate(Math.max(1, Math.round(dc)) / dc);
    }
    // armsving og løpsandel glir inn og ut over ca. 0,3 s (føttene har sin egen plan og påvirkes ikke)
    function soft(A) {
      var h = Math.max(1, Math.round(0.15 / dt)), i, r;
      for (r = 0; r < 2; r++) {
        var P = new Float64Array(N + 2), O = new Float32Array(N + 1);
        for (i = 0; i <= N; i++) P[i + 1] = P[i] + A[i];
        for (i = 0; i <= N; i++) { var a = Math.max(0, i - h), b = Math.min(N, i + h); O[i] = (P[b + 1] - P[a]) / (b - a + 1); }
        A = O;
      }
      return A;
    }
    var C = sim.C, RF = soft(sim.RF), GG = soft(sim.GG);
    function find(segs, t) {
      var lo = 0, hi = segs.length - 1;
      while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (segs[mid].t0 <= t) lo = mid; else hi = mid - 1; }
      return segs[lo];
    }
    function footAt(segs, t) {
      var sg = find(segs, t);
      if (!sg.sw) {
        var dur = sg.t1 - sg.t0;
        return { x: sg.P[0], z: sg.P[1], yaw: sg.yaw, y: 0, q: -1, st: (dur < 2.5 && isFinite(dur)) ? clamp((t - sg.t0) / dur, 0, 1) : -1 };
      }
      var q = clamp((t - sg.t0) / Math.max(1e-4, sg.t1 - sg.t0), 0, 1), rs = sg.rf || 0;
      // gange: foten løftes først og flyttes så (ingen gli nær bakken).
      // løp (AD r2 pkt. 3): foten henger igjen bak etter frasparket, hælen sparkes opp mot setet mens det andre
      // beinet står, kneet drives fram, og leggen strekkes fram og ned mot isettet (RUN_HQ / RUN_Y).
      var hq = lerp(q * q * q * (10 + q * (6 * q - 15)), tabCR(RUN_HQ, q), rs);
      var yW = Math.pow(Math.sin(Math.PI * q), 0.7), yR = tabCR(RUN_Y, q) / 0.36;
      return {
        x: lerp(sg.from[0], sg.to[0], hq), z: lerp(sg.from[1], sg.to[1], hq),
        yaw: sg.yawFrom + wrapRad(sg.yawTo - sg.yawFrom) * hq,
        y: sg.H * Math.max(0, lerp(yW, yR, rs)), q: q, st: -1
      };
    }
    return {
      at: function (t) {
        var tt;
        if (per) tt = t0 + per + ((((t - t0) % per) + per) % per);
        else tt = clamp(t, t0, tEnd);
        var fi = clamp((tt - t0) / dt, 0, N), i0 = Math.min(N - 1, Math.floor(fi)), w = fi - i0;
        return {
          w: 1, ph: lerp(C[i0], C[i0 + 1], w) * 2 * Math.PI, rf: lerp(RF[i0], RF[i0 + 1], w), g: lerp(GG[i0], GG[i0 + 1], w),
          f0: footAt(sim.feet[0].segs, tt), f1: footAt(sim.feet[1].segs, tt)
        };
      }
    };
  }

  var _gaitCache = (typeof WeakMap === 'function') ? new WeakMap() : null;
  function moveGait(shot, k) {
    var mv = shot.move, keys = mv && mv.actors && mv.actors[k];
    if (!keys || !keys.length || !_gaitCache) return null;
    var rec = _gaitCache.get(mv);
    if (!rec) { rec = {}; _gaitCache.set(mv, rec); }
    if (rec[k] !== undefined) return rec[k];
    var dur = Math.max(0.05, mv.duration || 1), loop = mv.loop || 'none';
    var tab = null;
    try {
      tab = buildGait(function (t) {
        var A = moveActorAt(shot, k, t);
        return { x: A.pos[0], z: A.pos[2], h: A.rotY, run: A.forceRun };
      }, { S: figScale(k), t0: 0, t1: dur, periodic: loop === 'pingpong' ? 2 * dur : (loop === 'loop' ? dur : 0) });
    } catch (e) { warnOnce('gait', 'gangplanen kunne ikke bygges (' + (e && e.message) + ')'); tab = null; }
    rec[k] = tab;
    return tab;
  }
  /* Gangplan for en overgang med gangbane (bygges første gang overgangen tegnes). */
  function transitionGait(a, b, tr) {
    if (tr.gaitTab !== undefined) return tr.gaitTab;
    tr.gaitTab = null;
    try {
      var g0 = a.gait && a.gait.w > 0.5 ? a.gait : null;
      tr.gaitTab = buildGait(function (t) {
        var p = clamp(t / Math.max(0.05, tr.T), 0, 1);
        var o = lerpActor(a, b, p, p, tr, true, tr.T);
        return { x: o.pos[0], z: o.pos[2], h: o.rotY, run: o.run > o.walk };
      }, { S: figScale(tr.kind), t0: 0, t1: Math.max(0.05, tr.T), periodic: 0,
           feet0: g0 ? [[g0.f0.x, g0.f0.z, g0.f0.yaw], [g0.f1.x, g0.f1.z, g0.f1.yaw]] : null });
    } catch (e) { warnOnce('gait', 'gangplanen kunne ikke bygges (' + (e && e.message) + ')'); tr.gaitTab = null; }
    return tr.gaitTab;
  }

  /* Tidsuavhengige deler av en shot som oversikten trenger (skinner, kranfot, bane). */
  function shotStatics(shot) {
    var c = shot.camera, mv = shot.move;
    var keys = mv && mv.camera ? mv.camera.filter(function (k) { return isArr3(k.pos); }) : [];
    var p0 = keys.length ? keys[0].pos : c.pos, p1 = keys.length ? keys[keys.length - 1].pos : c.pos;
    var dir = [p1[0] - p0[0], p1[2] - p0[2]], dl = Math.sqrt(dir[0] * dir[0] + dir[1] * dir[1]);
    var center, len;
    if (dl > 0.3) { center = [(p0[0] + p1[0]) / 2, (p0[2] + p1[2]) / 2]; len = dl + 2.4; dir = [dir[0] / dl, dir[1] / dl]; }
    else {
      var fx = c.target[0] - c.pos[0], fz = c.target[2] - c.pos[2], fl = Math.sqrt(fx * fx + fz * fz) || 1;
      dir = fl > 0.05 ? [fx / fl, fz / fl] : [0, -1];
      center = [c.pos[0], c.pos[2]]; len = 4;
    }
    var bx = c.target[0] - c.pos[0], bz = c.target[2] - c.pos[2], bl = Math.sqrt(bx * bx + bz * bz) || 1;
    if (bl < 0.05) { bx = 0; bz = -1; bl = 1; }
    var pivot = [p0[0] - bx / bl * 3.0, 0, p0[2] - bz / bl * 3.0];
    return { rails: { c: center, ang: Math.atan2(dir[0], dir[1]) / DEG, len: len }, pivot: pivot };
  }

  function resolveLamp(L, which, cam, actors) {
    var l = L[which] || {};
    var on = l.on ? 1 : 0;
    var tgt = l.target, tp;
    if (isArr3(tgt)) tp = tgt.slice();
    else if (tgt === 'kamera') tp = cam.pos.slice();
    else if (tgt === 'B') { tp = actors.B.eye.slice(); tp[1] -= 0.12; }
    else { tp = actors.A.eye.slice(); tp[1] -= 0.12; }
    var rim = (tgt === 'A' || tgt === 'B' || tgt == null) ? 1 : 0;     // kantlys: baklys rettet mot en figur
    return { i: on * (l.intensity == null ? 1 : l.intensity), pos: (l.pos || [0, 2, 2]).slice(), col: lin(l.color || '#ffffff'), soft: l.soft == null ? 0.3 : l.soft, tgt: tp, rim: rim };
  }

  /* Hører etter: den andre snakker, og figuren ser på den som snakker. */
  function listens(shot, k) {
    var o = k === 'A' ? 'B' : 'A', me = shot.actors[k], ot = shot.actors[o];
    return !!(ot && ot.speaking && ot.visible !== false && !me.speaking && me.look === o);
  }

  /* Full numerisk tilstand for en shot ved bevegelsestid t (s). */
  function evalShot(shot, t) {
    var c = shot.camera, mv = shot.move;
    var cam = { pos: c.pos.slice(), target: c.target.slice(), focal: c.focal || 35, roll: c.roll || 0, handheld: c.handheld || 0, rig: c.rig || 'stativ' };
    var dof = c.dof || {};
    var acts = {};
    ['A', 'B'].forEach(function (k) { acts[k] = moveActorAt(shot, k, t || 0); });
    if (mv) {
      var lp = loopParam(mv, t || 0);
      var e = moveEase(mv, lp.x);
      if (mv.camera && mv.camera.length) {
        var v;
        if ((v = sampleKeys(mv.camera, e, 'pos')) !== undefined) cam.pos = v;
        if ((v = sampleKeys(mv.camera, e, 'target')) !== undefined) cam.target = v;
        if ((v = sampleKeys(mv.camera, e, 'focal', true)) !== undefined) cam.focal = v;
        if ((v = sampleKeys(mv.camera, e, 'roll')) !== undefined) cam.roll = v;
      }
      // gangplan: føttene låses i verden (bygges én gang per bevegelse og figur)
      ['A', 'B'].forEach(function (k) {
        var A = acts[k];
        if (!A.moving) return;
        var tab = moveGait(shot, k);
        if (tab) {
          var g = tab.at(t || 0);
          A.gait = g; A.phase = g.ph; A.walk = g.g * (1 - g.rf); A.run = g.g * g.rf; A.turn = 0;
        }
      });
      if (mv.follow && acts[mv.follow]) {
        var fp = acts[mv.follow].pos;
        cam.target = [fp[0], cam.target[1], fp[2]];
      }
      if (mv.dollyZoom) {
        var k0 = (mv.camera || []).slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); })[0] || {};
        var p0 = k0.pos || c.pos, t0 = k0.target || c.target, f0 = k0.focal || c.focal || 35;
        var d0 = Math.max(0.05, dist3(p0, t0));
        cam.focal = f0 * dist3(cam.pos, cam.target) / d0;
      }
    }
    cam.focal = clamp(cam.focal, 8, 400);
    var dist = dist3(cam.pos, cam.target);
    cam.focus = dof.focus == null ? dist : dof.focus;
    cam.blur = dof.blur || 0;
    var stat = shotStatics(shot);
    cam.rails = stat.rails; cam.pivot = stat.pivot;

    var out = { cam: cam, A: null, B: null, props: {}, L: null };
    // aktørers øyepunkt (for blikk mellom figurene)
    ['A', 'B'].forEach(function (k) {
      var pm = acts[k].poseMix;
      acts[k].P = pm ? blendPose(poseParams(pm.a), poseParams(pm.b), pm.u) : poseParams(acts[k].pose);
      acts[k].eye = [acts[k].pos[0], acts[k].pos[1] + eyeHeight(k, acts[k].P), acts[k].pos[2]]; });
    ['A', 'B'].forEach(function (k) {
      var a = shot.actors[k], A = acts[k];
      var look = a.look, lp2 = null, lw = 1;
      if (look === 'kamera') lp2 = cam.pos.slice();
      else if (look === 'A' || look === 'B') lp2 = look === k ? null : acts[look].eye.slice();
      else if (isArr3(look)) lp2 = look.slice();
      if (!lp2) { lw = 0; var r = A.rotY * DEG; lp2 = [A.eye[0] + Math.sin(r) * 5, A.eye[1], A.eye[2] + Math.cos(r) * 5]; }
      out[k] = {
        pos: A.pos, rotY: A.rotY, P: A.P, pose: A.pose, walk: A.walk, run: A.run, phase: A.phase, turn: A.turn, eye: A.eye, gait: A.gait || null,
        M: moodParams(a.mood), lookPt: lp2, lookW: lw,
        vis: a.visible === false ? 0 : 1, hidden: !!a.hideInCamera, hold: a.hold || null, speak: a.speaking ? 1 : 0, acc: A.acc || 0,
        listen: listens(shot, k) ? 1 : 0,
        noIdle: a.idle === false
      };
    });
    // rekvisitter
    var pr = shot.props || {};
    for (var id in pr) {
      if (!hasOwn(pr, id)) continue;
      var p = pr[id] || {};
      out.props[id] = { vis: p.visible === false ? 0 : 1, pos: isArr3(p.pos) ? p.pos.slice() : null, rotY: p.rotY || 0, scale: p.scale == null ? 1 : p.scale, time: timeToMin(p.time) };
    }
    if (out.props.sokkel) {
      var sv = out.props.sokkel.vis;
      ['suppe', 'bamse', 'gravlys'].forEach(function (q) { if (out.props[q]) sv = Math.max(sv, out.props[q].vis); });
      out.props.sokkel.vis = sv;
    }
    // lys
    var L = shot.light || {}, env = ENVS[L.env] || ENVS.dag, sol = L.sun || {};   // sun: utsnittet kan flytte og dempe sola
    var amb = (L.ambient == null) ? env.amb : L.ambient;
    var sky = lin(env.sky), ground = lin(env.ground);
    if (L.ambientColor) { sky = lin(L.ambientColor); ground = sky.map(function (x) { return x * 0.55; }); }
    out.L = {
      sunPos: (sol.pos || env.sunPos).slice(), sunCol: lin(sol.color || env.sunCol), sunI: sol.intensity == null ? env.sunI : sol.intensity,
      sky: sky, ground: ground, amb: amb,
      bg: lin(env.bg), fog: lin(env.fog), fogNear: env.fogNear, fogFar: env.fogFar,
      lamps: env.lamps, windows: env.windows, night: env.night, studio: env.studio,
      key: resolveLamp(L, 'key', cam, out), fill: resolveLamp(L, 'fill', cam, out), back: resolveLamp(L, 'back', cam, out),
      rig: L.showRig ? 1 : 0,
      wall: L.wall || 0, wallZ: L.wallZ == null ? -4.6 : L.wallZ, wallGlow: L.wallGlow || 0, wallCol: lin(L.wallColor || '#d8d4cc'),
      haze: L.haze || 0,
      env: L.env || 'dag'
    };
    return out;
  }

  /* --- gangbaner og kamerabaner for overganger --- */
  var TABLE = [-6, 0, 2];
  function walkPath(a, b) {
    var pts = [a.slice(), b.slice()];
    var inRoom = function (p) { return p[2] < -9.6 && Math.abs(p[0]) < 3; };
    if (inRoom(b) && !inRoom(a)) pts = [a.slice(), [0, 0, -8.3], b.slice()];
    else if (inRoom(a) && !inRoom(b)) pts = [a.slice(), [0, 0, -8.3], b.slice()];
    // rundt kafébordet
    var res = [pts[0]];
    for (var i = 0; i < pts.length - 1; i++) {
      var p = pts[i], q = pts[i + 1];
      var sp = segPointDist([p[0], 0, p[2]], [q[0], 0, q[2]], TABLE);
      if (sp.d < 0.72 && sp.t > 0.04 && sp.t < 0.96) {
        var cp = lerp3(p, q, sp.t), nx = cp[0] - TABLE[0], nz = cp[2] - TABLE[2], nl = Math.sqrt(nx * nx + nz * nz);
        if (nl < 1e-3) { nx = -(q[2] - p[2]); nz = q[0] - p[0]; nl = Math.sqrt(nx * nx + nz * nz) || 1; }
        res.push([TABLE[0] + nx / nl * 1.05, 0, TABLE[2] + nz / nl * 1.05]);
      }
      res.push(q);
    }
    var lens = [0];
    for (var j = 1; j < res.length; j++) lens.push(lens[j - 1] + distXZ(res[j - 1], res[j]));
    return { pts: res, lens: lens, len: lens[lens.length - 1] };
  }
  function pathAt(path, s) {
    var d = clamp(s, 0, 1) * path.len;
    for (var i = 1; i < path.pts.length; i++) {
      if (d <= path.lens[i] || i === path.pts.length - 1) {
        var seg = path.lens[i] - path.lens[i - 1], u = seg > 1e-6 ? (d - path.lens[i - 1]) / seg : 0;
        return lerp3(path.pts[i - 1], path.pts[i], clamp(u, 0, 1));
      }
    }
    return path.pts[path.pts.length - 1].slice();
  }
  /* Gangbane for en figur som sitter i start og/eller mål: reis deg fram av setet (SIT_OUT),
     gå et skritt til siden av stolen (SIT_SIDE, mot målet), og motsatt når figuren skal sette seg.
     Slik går figuren aldri gjennom stolsetet, stolryggen eller bordet (ART §7 punkt 13). */
  var SIT_OUT = 0.3, SIT_SIDE = 0.55;
  function seatOut(act, toward) {
    var r = act.rotY * DEG, fx = Math.sin(r), fz = Math.cos(r);
    var o = [act.pos[0] + fx * SIT_OUT, act.pos[1] || 0, act.pos[2] + fz * SIT_OUT];
    var lx = fz, lz = -fx;                                     // sideretning
    if ((toward[0] - o[0]) * lx + (toward[2] - o[2]) * lz < 0) { lx = -lx; lz = -lz; }
    return { out: o, side: [o[0] + lx * SIT_SIDE, o[1], o[2] + lz * SIT_SIDE] };
  }
  function seatedWalk(a, b) {
    var sa = isSeated(a.P), sb = isSeated(b.P);
    var A0 = sa ? seatOut(a, b.pos) : null, B0 = sb ? seatOut(b, a.pos) : null;
    var core = walkPath(A0 ? A0.side : a.pos, B0 ? B0.side : b.pos);
    if (!A0 && !B0) return { path: core };
    var pts = core.pts.slice();
    if (A0) pts.unshift(A0.out);
    if (B0) pts.push(B0.out);
    var lens = [0];
    for (var j = 1; j < pts.length; j++) lens.push(lens[j - 1] + distXZ(pts[j - 1], pts[j]));
    return { path: { pts: pts, lens: lens, len: lens[lens.length - 1] }, sitA: A0 ? A0.out : null, sitB: B0 ? B0.out : null };
  }

  function camPathFor(T, a, b, aState, bState) {
    var inRoom = function (p) { return p[2] < -9.2 && Math.abs(p[0]) < 3 && p[1] < 3; };
    var outside = function (p) { return p[2] > -9.0; };
    var wp = null;
    if (inRoom(a) && outside(b)) wp = [[0, clamp(a[1], 0.7, 1.9), -10.2], [0, clamp(b[1], 0.7, 1.9), -7.4]];
    else if (outside(a) && inRoom(b)) wp = [[0, clamp(a[1], 0.7, 1.9), -7.4], [0, clamp(b[1], 0.7, 1.9), -10.2]];
    // hvis rett linje krysser fasadeplanet innenfor døråpningen, trengs ingen veipunkt
    if (wp) {
      var t = (a[2] - (-9)) / (a[2] - b[2]);
      if (t > 0 && t < 1) {
        var x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t);
        if (Math.abs(x) < 0.45 && y > 0.3 && y < 2.1) wp = null;
      }
    }
    if (wp) {
      var curve = new T.CatmullRomCurve3([a, wp[0], wp[1], b].map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }), false, 'centripetal');
      var v = new T.Vector3();
      return { len: curve.getLength(), at: function (u) { curve.getPointAt(clamp(u, 0, 1), v); return [v.x, v.y, v.z]; } };
    }
    // løft i en bue hvis den rette linja går for nær en figur
    var dmin = 99;
    [aState, bState].forEach(function (st) {
      ['A', 'B'].forEach(function (k) {
        var A = st[k]; if (!A || A.vis < 0.5) return;
        [0.9, 1.45].forEach(function (h) {
          var p = [A.pos[0], A.pos[1] + h, A.pos[2]];
          var r = segPointDist(a, b, p);
          if (r.t > 0.05 && r.t < 0.95) dmin = Math.min(dmin, r.d);
        });
      });
    });
    var lift = dmin < 0.6 ? (0.6 - dmin) + 0.55 : 0;
    return { len: dist3(a, b), at: function (u) { var p = lerp3(a, b, u); p[1] += lift * Math.sin(Math.PI * u); return p; } };
  }

  function lerpLamp(a, b, u) {
    return { i: lerp(a.i, b.i, u), pos: (a.i < 0.005 ? b.pos : b.i < 0.005 ? a.pos : lerp3(a.pos, b.pos, u)), col: lerp3(a.col, b.col, u),
             soft: lerp(a.soft, b.soft, u), tgt: lerp3(a.tgt, b.tgt, u), rim: lerp(a.rim || 0, b.rim || 0, u) };
  }

  /* --- animasjonsløft i overgangene (ART §3.9, §6.5 punkt 9) --- */
  /* sitter på en stol (ikke huk): sitte-posen */
  function isSeated(P) { return !!P && P.hip > 0.5 && P.hip < 0.75 && P.thighL < -1.0 && (P.sit == null || P.sit > 0.5); }
  function isStanding(P) { return !!P && P.hip > 0.86; }
  /* Ettersving: tar litt fart bakover, går litt forbi og faller til ro. 0 → 0, 1 → 1, stille i begge ender. */
  function swing(u, back, over) {
    u = clamp(u, 0, 1);
    var q = Math.sin(Math.PI * u); q *= q;
    return smooth(u) - back * q * (1 - u) * (1 - u) + over * q * u * u;
  }
  /* Poseblanding i overlappende ledd: hofte, rygg og bein leder, så overarm, albue og til slutt hånda.
     Sitte ↔ stå går via «reise» i to segmenter (hofta fram før den løftes). */
  var POSE_LAG = { armL: 1, armR: 1, outL: 1, outR: 1, twistL: 1, twistR: 1, elbowL: 2, elbowR: 2, wristL: 3, wristR: 3, handL: 3, handR: 3, pointR: 3 };
  function blendPose(Pa, Pb, u) {
    var R = POSES.reise, via = R && ((isSeated(Pa) && isStanding(Pb)) || (isStanding(Pa) && isSeated(Pb))), o = {};
    var E = [smooth(u), swing((u - 0.04) / 0.90, 0.22, 0.28), swing((u - 0.10) / 0.90, 0.10, 0.32), smooth((u - 0.22) / 0.72)];
    for (var i = 0; i < POSE_KEYS.length; i++) {
      var k = POSE_KEYS[i], e = E[POSE_LAG[k] || 0];
      o[k] = !via ? lerp(Pa[k], Pb[k], e) : e < 0.5 ? lerp(Pa[k], R[k], e * 2) : lerp(R[k], Pb[k], e * 2 - 1);
    }
    return o;
  }
  /* Uttrykk: brynene og lokkene leder og går litt for langt, kroppen følger, munnen kommer sist. */
  var MOOD_LAG = { curve: 2, open: 2, width: 2, cheek: 2, pep: 1, slump: 1, fear: 1, fury: 1, headDown: 1 };
  function blendMood(Ma, Mb, u) {
    var E = [swing(u / 0.62, 0, 0.45), smooth((u - 0.10) / 0.75), swing((u - 0.20) / 0.72, 0, 0.30)], o = {};
    for (var i = 0; i < MOOD_KEYS.length; i++) { var k = MOOD_KEYS[i]; o[k] = lerp(Ma[k], Mb[k], E[MOOD_LAG[k] || 0]); }
    return o;
  }
  /* Hvor stor er forandringen i uttrykk og blikk? (0–1) Styrer blunk og reaksjon i kroppen. */
  function moodGap(Ma, Mb) { return clamp(Math.abs(Ma.brow - Mb.brow) * 1.6 + Math.abs(Ma.curve - Mb.curve) * 0.7 + Math.abs(Ma.open - Mb.open) * 0.6, 0, 1); }
  function lookGap(a, b) {
    var ax = a.lookPt[0] - a.eye[0], az = a.lookPt[2] - a.eye[2], bx = b.lookPt[0] - b.eye[0], bz = b.lookPt[2] - b.eye[2];
    var d = Math.atan2(ax * bz - az * bx, ax * bx + az * bz) / DEG;
    return Math.abs(d);
  }
  function bell(t, c, w) { var x = Math.abs(t - c) / w; return x >= 1 ? 0 : smooth(1 - x); }

  /* Dreieretning for tripp på stedet: −1…1 (positiv = rotY øker), 0 ved små vinkler */
  function turnAmount(fromDeg, toDeg, w) {
    var d = ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
    if (Math.abs(d) < 8) return 0;
    return (d > 0 ? 1 : -1) * Math.min(1, Math.abs(d) / 45) * w;
  }

  function lerpActor(a, b, u, p, tr, noGait, T) {
    var e = smooth((u - 0.10) / 0.84), sec = p * (T || 1.5), rest = (1 - p) * (T || 1.5), eyeE = smooth(sec / Math.min(0.5, 0.35 * (T || 1.5)));
    var mg = moodGap(a.M, b.M), lg = Math.max(lookGap(a, b), Math.abs(a.lookW - b.lookW) * 40);
    // blunk idet blikket flytter seg eller uttrykket skifter
    var blinkW = lg > 22 ? bell(sec, 0.2, 0.13) : mg > 0.3 ? bell(sec, 0.22 * (T || 1.5), 0.13) : 0;
    var o = {
      M: blendMood(a.M, b.M, u), lookPt: lerp3(a.lookPt, b.lookPt, e), eyePt: lerp3(a.lookPt, b.lookPt, eyeE), blinkW: blinkW, turning: smooth(Math.min(sec, rest) / 0.4),
      take: mg * (bell(u, 0.42, 0.24) - bell(u, 0.16, 0.16)), acc: lerp(a.acc || 0, b.acc || 0, u), listen: lerp(a.listen || 0, b.listen || 0, u), lookW: lerp(a.lookW, b.lookW, e),
      vis: lerp(a.vis, b.vis, u), hidden: u < 0.5 ? a.hidden : b.hidden, hold: u < 0.5 ? a.hold : b.hold, speak: lerp(a.speak, b.speak, u),
      eye: lerp3(a.eye, b.eye, u), pose: u < 0.5 ? a.pose : b.pose, noIdle: u < 0.5 ? a.noIdle : b.noIdle, turn: 0, gait: null
    };
    if (!tr) {
      var appear = a.vis < 0.02, vanish = b.vis < 0.02;
      o.pos = appear ? b.pos.slice() : vanish ? a.pos.slice() : lerp3(a.pos, b.pos, u);
      o.rotY = appear ? b.rotY : vanish ? a.rotY : lerpAng(a.rotY, b.rotY, u);
      o.P = (appear || vanish) ? Object.assign({}, appear ? b.P : a.P) : blendPose(a.P, b.P, u);
      o.walk = lerp(a.walk, b.walk, u); o.run = lerp(a.run, b.run, u);
      o.phase = a.phase;
      if (!appear && !vanish && o.walk < 0.05 && o.run < 0.05) o.turn = turnAmount(a.rotY, b.rotY, Math.sin(Math.PI * clamp(u, 0, 1)));
      // gangplan fra en av endene: føttene blandes mot posen (figuren tar vekten)
      var ga = a.gait, gb = b.gait, gsrc = (u < 0.5 ? (ga || gb) : (gb || ga));
      if (gsrc) {
        var wv = lerp(ga ? ga.w : 0, gb ? gb.w : 0, e);
        o.gait = { w: wv, ph: gsrc.ph, rf: gsrc.rf, g: gsrc.g * wv, f0: gsrc.f0, f1: gsrc.f1 };
      }
      return o;
    }
    var path = tr.path, STAND = POSES.staa;
    var pa = tr.pa != null ? tr.pa : (tr.sitA ? 0.26 : 0.16), pb = tr.pb != null ? tr.pb : (tr.sitB ? 0.74 : 0.84);
    var h0 = headingDeg(path.pts[1][0] - path.pts[0][0], path.pts[1][2] - path.pts[0][2]);
    var n = path.pts.length;
    var h1 = headingDeg(path.pts[n - 1][0] - path.pts[n - 2][0], path.pts[n - 1][2] - path.pts[n - 2][2]);
    o.walk = 0; o.run = 0; o.phase = a.phase;
    if (p < pa) {
      var q0 = p / pa, q = smooth(q0);
      if (tr.sitA) {
        // reis seg fra stolen: hofta og røtterne fram (ut fra setet), deretter snu mot ganglinja
        o.pos = lerp3(a.pos, tr.sitA, smooth(q0 * 1.3));
        o.P = blendPose(a.P, STAND, Math.min(1, q0 * 1.15));
        var qt = smooth((q0 - 0.55) / 0.45);
        o.rotY = lerpAng(a.rotY, h0, qt);
        o.turn = turnAmount(a.rotY, h0, Math.sin(Math.PI * qt));
        o.walk = 0.25 * smooth((q0 - 0.7) / 0.3);
        o.phase = a.phase + o.walk / 0.25 * 1.2;
      } else {
        o.pos = a.pos.slice(); o.rotY = lerpAng(a.rotY, h0, q);
        o.P = blendPose(a.P, STAND, q0);
        o.walk = lerp(a.walk, 0.25, q);
        o.phase = a.phase + q * 1.2;
        o.turn = turnAmount(a.rotY, h0, Math.sin(Math.PI * q0));
      }
    } else if (p <= pb) {
      var q2 = (p - pa) / (pb - pa);
      var s = easeRamp(q2, WALK_RAMP);
      o.pos = pathAt(path, s);
      var ahead = pathAt(path, Math.min(1, s + 0.03)), behind = pathAt(path, Math.max(0, s - 0.03));
      var dx = ahead[0] - behind[0], dz = ahead[2] - behind[2];
      o.rotY = (dx * dx + dz * dz > 1e-6) ? headingDeg(dx, dz) : h0;
      o.P = Object.assign({}, STAND);
      var vel = path.len / Math.max(0.1, (pb - pa) * tr.T) * easeRampD(q2, WALK_RAMP);
      var tw = (pb - pa) * tr.T, edge = q2 < WALK_RAMP ? Math.sin(Math.PI * q2 / WALK_RAMP) : q2 > 1 - WALK_RAMP ? -Math.sin(Math.PI * (1 - q2) / WALK_RAMP) : 0;
      o.acc = edge * clamp(path.len / Math.max(0.1, WALK_RAMP * tw * tw), 0, 2.5);
      var running = vel > 2.4;
      var amt = clamp(vel / 0.8, 0.25, 1);
      o.run = running ? clamp((vel - 2.0) / 1.0, 0, 1) * amt : 0;
      o.walk = amt - o.run;
      o.phase = a.phase + 1.2 + s * path.len / (running ? STRIDE_RUN : STRIDE_WALK) * Math.PI * 2;
    } else {
      var q30 = (p - pb) / (1 - pb), q3 = smooth(q30);
      var ph0 = a.phase + 1.2 + path.len / STRIDE_WALK * Math.PI * 2;
      if (tr.sitB) {
        // snu mot stolen først, så sett seg (røttene tilbake over setet mens hofta senkes)
        var qs = smooth(q30 / 0.45);
        o.rotY = lerpAng(h1, b.rotY, qs);
        o.turn = turnAmount(h1, b.rotY, Math.sin(Math.PI * qs));
        o.pos = lerp3(tr.sitB, b.pos, smooth((q30 - 0.3) / 0.7));
        o.P = blendPose(STAND, b.P, clamp((q30 - 0.2) / 0.8, 0, 1));
        o.walk = 0.25 * (1 - smooth(q30 / 0.3)); o.run = 0;
        o.phase = ph0 + (1 - o.walk / 0.25) * 1.2;
      } else {
        o.pos = b.pos.slice(); o.rotY = lerpAng(h1, b.rotY, q3);
        o.P = blendPose(STAND, b.P, q30);
        o.walk = lerp(0.25, b.walk, q3); o.run = 0;
        o.phase = ph0 + q3 * 1.2;
        o.turn = turnAmount(h1, b.rotY, Math.sin(Math.PI * q30));
      }
    }
    if (!noGait) {
      var gt = transitionGait(a, b, tr);
      if (gt) {
        var gs = gt.at(p * tr.T);
        // sitte ↔ stå: posen styrer føttene mens figuren sitter; ellers gangplanen hele veien
        var w = 1;
        if (tr.sitA && p < pa) w = clamp(o.walk / 0.25, 0, 1);
        if (tr.sitB && p > pb) w = clamp(o.walk / 0.25, 0, 1);
        gs.w = w; gs.g *= w * (a.gait ? 1 : smooth(p * tr.T / 0.3)) * (b.gait ? 1 : smooth((1 - p) * tr.T / 0.3));
        // går figuren allerede før eller etter overgangen, glir armsvinget inn i takten derfra
        var sB = b.gait ? smooth(1 - (1 - p) * tr.T / 0.7) : 0, sA = a.gait ? smooth(1 - p * tr.T / 0.7) : 0;
        if (sB > 0) { gs.ph += wrapRad(b.gait.ph - gt.at(tr.T).ph) * sB; gs.g = lerp(gs.g, b.gait.g, sB); gs.rf = lerp(gs.rf, b.gait.rf, sB); }
        var sF = b.gait ? smooth(1 - (1 - p) * tr.T / 0.4) : 0;
        if (sF > 0) ['f0', 'f1'].forEach(function (n) { var F = gs[n], G = b.gait[n]; F.x = lerp(F.x, G.x, sF); F.z = lerp(F.z, G.z, sF); F.y = lerp(F.y, G.y, sF); F.yaw += wrapRad(G.yaw - F.yaw) * sF; });
        if (sA > 0) { gs.ph += wrapRad(a.gait.ph - gt.at(0).ph) * sA; gs.g = lerp(gs.g, a.gait.g, sA); gs.rf = lerp(gs.rf, a.gait.rf, sA); }
        o.gait = gs; o.turn *= (1 - w);
        if (w > 0.01) o.phase = gs.ph;
      }
    }
    return o;
  }

  /* Grepsvekt (0–1) i overganger: tingen tas i hånda mot slutten av overgangen og slippes i starten.
     Står tingen som rekvisitt i verden (kilde/mål synlig), får figuren holdFrom – verdenstransformen den
     skal hentes fra / settes ned i – så grepet, festet og løftet blir sammenhengende (figures.js). */
  var HOLD_SRC = { kopp: 0.056 };          // tingens sentrum over rekvisittens origo (koppen: bordflata + 0,056)
  function holdBlend(o, a, b, p, T, propsA, propsB) {
    var ha = a.hold || null, hb = b.hold || null, t = p * T, D = Math.min(1.5, 0.45 * T + 0.2), src = null, nm = null;
    o.holdFrom = null;
    if (ha === hb) { o.hold = hb; o.holdW = hb ? 1 : 0; return; }
    if (hb && !ha) { nm = hb; o.holdW = clamp((t - (T - 0.06 - D)) / D, 0, 1); src = propsA && propsA[nm]; }
    else if (ha && !hb) { nm = ha; o.holdW = 1 - clamp((t - 0.06) / D, 0, 1); src = propsB && propsB[nm]; }
    else if (p < 0.5) { nm = ha; o.holdW = 1 - clamp(t / Math.max(0.05, T * 0.45), 0, 1); src = propsB && propsB[nm]; }
    else { nm = hb; o.holdW = clamp((t - T * 0.55) / Math.max(0.05, T * 0.45), 0, 1); src = propsA && propsA[nm]; }
    o.hold = nm;
    if (src && HOLD_SRC[nm] != null && src.vis > 0.5 && src.pos) {
      o.holdFrom = { id: nm, vis: src.vis, at: src.pos.slice(), pos: [src.pos[0], src.pos[1] + HOLD_SRC[nm], src.pos[2]], rotY: src.rotY || 0 };
    }
  }

  function lerpState(a, b, u, p, tr) {
    var cam = {
      pos: tr.camPath.at(u), target: lerp3(a.cam.target, b.cam.target, u),
      focal: Math.exp(lerp(Math.log(a.cam.focal), Math.log(b.cam.focal), u)),
      roll: lerp(a.cam.roll, b.cam.roll, u), handheld: lerp(a.cam.handheld, b.cam.handheld, u),
      focus: lerp(a.cam.focus, b.cam.focus, u), blur: lerp(a.cam.blur, b.cam.blur, u),
      rig: u < 0.5 ? a.cam.rig : b.cam.rig,
      rails: { c: [lerp(a.cam.rails.c[0], b.cam.rails.c[0], u), lerp(a.cam.rails.c[1], b.cam.rails.c[1], u)], ang: lerpAng(a.cam.rails.ang, b.cam.rails.ang, u), len: lerp(a.cam.rails.len, b.cam.rails.len, u) },
      pivot: lerp3(a.cam.pivot, b.cam.pivot, u)
    };
    var out = { cam: cam, props: {}, L: null };
    out.A = lerpActor(a.A, b.A, u, p, tr.walk.A, false, tr.T);
    out.B = lerpActor(a.B, b.B, u, p, tr.walk.B, false, tr.T);
    holdBlend(out.A, a.A, b.A, p, tr.T, a.props, b.props);
    holdBlend(out.B, a.B, b.B, p, tr.T, a.props, b.props);
    for (var id in b.props) {
      var pa = a.props[id] || b.props[id], pb = b.props[id];
      var pp = (pa.vis < 0.02 || !pa.pos) ? pb.pos : (pb.vis < 0.02 || !pb.pos) ? pa.pos : lerp3(pa.pos, pb.pos, u);
      out.props[id] = { vis: lerp(pa.vis, pb.vis, u), pos: pp, rotY: lerpAng(pa.rotY, pb.rotY, u), scale: lerp(pa.scale, pb.scale, u), time: lerp(pa.time, pb.time, u) };
    }
    // rekvisitten som plukkes opp / settes ned: synlig i verden til hånda har festet den (figures.js H_GRAB)
    ['A', 'B'].forEach(function (k) {
      var hf = out[k].holdFrom, pr = hf && out.props[hf.id];
      if (pr) { pr.vis = hf.vis * (1 - smooth((out[k].holdW - 0.55) / 0.12)); pr.pos = hf.at.slice(); pr.rotY = hf.rotY; }
    });
    var A = a.L, B = b.L;
    out.L = {
      sunPos: lerp3(A.sunPos, B.sunPos, u), sunCol: lerp3(A.sunCol, B.sunCol, u), sunI: lerp(A.sunI, B.sunI, u),
      sky: lerp3(A.sky, B.sky, u), ground: lerp3(A.ground, B.ground, u), amb: lerp(A.amb, B.amb, u),
      bg: lerp3(A.bg, B.bg, u), fog: lerp3(A.fog, B.fog, u), fogNear: lerp(A.fogNear, B.fogNear, u), fogFar: lerp(A.fogFar, B.fogFar, u),
      lamps: lerp(A.lamps, B.lamps, u), windows: lerp(A.windows, B.windows, u),
      night: lerp(A.night, B.night, u), studio: lerp(A.studio, B.studio, u),
      key: lerpLamp(A.key, B.key, u), fill: lerpLamp(A.fill, B.fill, u), back: lerpLamp(A.back, B.back, u),
      rig: lerp(A.rig, B.rig, u), wall: lerp(A.wall, B.wall, u), wallZ: (A.wall < 0.02 ? B.wallZ : B.wall < 0.02 ? A.wallZ : lerp(A.wallZ, B.wallZ, u)),
      wallGlow: lerp(A.wallGlow, B.wallGlow, u), wallCol: lerp3(A.wallCol, B.wallCol, u), haze: lerp(A.haze, B.haze, u),
      env: u < 0.5 ? A.env : B.env
    };
    return out;
  }

  /* =====================================================================
   * 6. Etterbehandling: dybdeuskarphet; tonekurve, vignett og sRGB kommer fra
   *    look.gradeGLSL (filmGrade), som settes foran ved bygging.
   * ===================================================================== */
  var POST_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  var POST_FS = [
    'uniform sampler2D tColor; uniform sampler2D tDepth;',
    'uniform float cNear; uniform float cFar; uniform float uFocus; uniform float uBlur; uniform float uMaxR; uniform vec2 uTexel;',
    'varying vec2 vUv;',
    'float viewDist(float d){ return (cNear * cFar) / (cFar - d * (cFar - cNear)); }',
    'float coc(vec2 uv){ float z = viewDist(texture2D(tDepth, uv).x); return clamp(abs(1.0 - uFocus / max(z, 0.01)) * uBlur * 1.25, 0.0, 1.0); }',
    'void main(){',
    '  vec3 col = texture2D(tColor, vUv).rgb;',
    '  if (uBlur > 0.001) {',
    '    float c0 = coc(vUv); float r0 = c0 * uMaxR;',
    '    vec3 acc = col; float wsum = 1.0;',
    '    if (r0 > 0.5) {',
    '      for (int i = 0; i < 40; i++) {',
    '        float fi = float(i) + 0.5;',
    '        float rr = sqrt(fi / 40.0) * r0;',
    '        float a = fi * 2.39996;',
    '        vec2 o = vec2(cos(a), sin(a)) * rr;',
    '        vec2 uv = vUv + o * uTexel;',
    '        float cs = coc(uv) * uMaxR;',
    '        float w = clamp(cs - rr + 1.0, 0.0, 1.0) * smoothstep(0.2, 0.6, cs / r0);',   // skarpe naboer smitter ikke ut i det uskarpe (ingen spøkelseskant)
    '        acc += texture2D(tColor, uv).rgb * w; wsum += w;',
    '      }',
    '      col = acc / wsum;',
    '    }',
    '  }',
    '  gl_FragColor = vec4(filmGrade(col, vUv), 1.0);',
    '}'
  ].join('\n');

  /* =====================================================================
   * 7. 2D-overlegg: primitiver i 1600×900-rom
   * ===================================================================== */
  var OV_W = 1600, OV_H = 900;
  var OVL_KEYS = ['enabled', 'thirds', 'centerline', 'horizon', 'lookroom', 'headroom', 'lines', 'frames', 'depthLabels', 'focusPlane', 'angleArc', 'path', 'axis', 'readout', 'ovLabels'];

  /* =====================================================================
   * 8. Stage-instansen
   * ===================================================================== */
  var _supported = null;
  function isSupported() {
    if (!window.THREE || !window.THREE.WebGLRenderer) return false;
    if (_supported !== null) return _supported;
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl');
      _supported = !!gl;
      if (gl) { var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
    } catch (e) { _supported = false; }
    return _supported;
  }

  function getShot(id) {
    if (!window.Film || !Film.shots || typeof Film.shots.get !== 'function') { warn('Film.shots mangler'); return null; }
    if (typeof id !== 'string' || !Film.shots.has(id)) { warn('ukjent shot-id: ' + id); return null; }
    try { return Film.shots.get(id); } catch (e) { warn('kunne ikke hente shot ' + id + ': ' + e.message); return null; }
  }

  function Stage(container, opts) {
    var T = this.T = window.THREE;
    opts = opts || {};
    this.opts = {
      mode: opts.mode === 'cut' ? 'cut' : 'continuous',
      view: opts.view || null,
      ui: opts.ui || 'minimal',
      labels: opts.labels !== false,
      interactive: !!opts.interactive,
      quality: opts.quality || 'auto',
      acting: !!opts.acting          // klippemodus der figurene lever mens filmen går
    };
    // kvalitetsnivå: 'high' | 'medium' | 'low'. 'auto' starter høyt (eller på nivået en tidligere
    // instans måtte skalere ned til) og skalerer selv ned i to trinn ved for lang bildetid.
    this.qAuto = !normLevel(this.opts.quality);
    this.qLevel = normLevel(opts._startLevel) || normLevel(this.opts.quality) || 'high';
    this.lowQ = this.qLevel === 'low';
    this._perf = { n: 0, sum: 0 };
    this.container = container;
    this.listeners = {};
    this.disposed = false;
    this.active = true;
    this.clock = 0;
    this.shotId = null; this.shot = null;
    this.trans = null; this.move = null;
    this.userOverlay = null;
    this.forcedView = this.opts.view;
    this.tryOv = null;
    this.ovUser = { az: 0, el: 0, dist: 1 };
    this.dirty = true;

    injectCSS();
    var root = this.el = document.createElement('div');
    root.className = 'st-root';
    root.setAttribute('data-ui', this.opts.ui);
    root.setAttribute('data-interactive', this.opts.interactive ? '1' : '0');
    container.appendChild(root);

    var canvas = document.createElement('canvas'); canvas.className = 'st-canvas';
    root.appendChild(canvas);
    var low = this.lowQ;
    var renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: !low, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    } catch (e) {
      root.parentNode && root.parentNode.removeChild(root);
      throw e;
    }
    this.renderer = renderer;
    renderer.autoClear = false;
    var self = this;
    this._onLost = function (ev) { ev.preventDefault(); self.contextLost = true; };
    this._onRestored = function () { self.contextLost = false; self.dirty = true; self._shadowForce = true; };
    canvas.addEventListener('webglcontextlost', this._onLost, false);
    canvas.addEventListener('webglcontextrestored', this._onRestored, false);
    try { this._rmq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { this._rmq = null; }

    // bildestil, verden og figurer (hver med reserve) – renderer-oppsettet eies av look
    this._buildScene();
    this.pixelRatio = this.look.pixelRatio();
    renderer.setPixelRatio(this.pixelRatio);
    this._buildDOM();
    this._bindInteraction();

    // tom starttilstand (verden uten shot): bruk 'hvile'-lignende standard
    this.live = null;
    this.ov = { center: [0, 1, 0], az: 0.6, el: 0.5, dist: 14, init: false, fov: 40 };
    this.ovl = {}; OVL_KEYS.forEach(function (k) { self.ovl[k] = 0; }); this.ovl.enabled = 1;
    this.ovlFrames = null;
    this.layout = { split: 1, camera: 0, overview: 0 };
    this.layoutInit = false;

    this.ro = (typeof ResizeObserver !== 'undefined') ? new ResizeObserver(function () { self.resize(); }) : null;
    if (this.ro) this.ro.observe(container);
    this._onWinResize = function () { self.resize(); };
    window.addEventListener('resize', this._onWinResize);
    this._onVis = function () { self._last = null; if (!document.hidden) self._kick(); };
    document.addEventListener('visibilitychange', this._onVis);
    this.resize();
    this._warm();
    this._kick();
  }

  var SP = Stage.prototype;

  /* ---------- oppbygging ---------- */
  SP._buildScene = function () {
    var T = this.T, level = this.qLevel;
    var scene = this.scene = new T.Scene();
    this.bgColor = new T.Color('#9cc3ea');
    scene.background = this.bgColor;      // reserve bak himmelkuppelen (og i oversikten, som ikke tegner lag 3)
    scene.fog = new T.Fog(0xb7d0ea, 45, 170);
    var B = this.B = new Builder(T);

    // 1. bildestil (js/look.js) – ellers reserve med dagens Lambert-utseende
    var look = null;
    if (window.FilmLook && typeof window.FilmLook.create === 'function') {
      try {
        look = window.FilmLook.create(T, { quality: level });
        var lp = lookProblem(look);
        if (lp) throw new Error(lp);
      } catch (e) { warnOnce('look', 'js/look.js kunne ikke brukes (' + (e && e.message) + ') – bruker reserve-bildestil'); look = null; }
    } else warnOnce('look', 'js/look.js mangler – bruker reserve-bildestil');
    if (!look) look = legacyLook(T, level);
    this.look = look;
    look.setupRenderer(this.renderer);

    // 2. verden (js/world.js) – ellers dagens verden
    var W = null, prevBR = scene.onBeforeRender, ownBR = hasOwn(scene, 'onBeforeRender');
    if (window.FilmWorld && typeof window.FilmWorld.build === 'function') {
      try {
        W = window.FilmWorld.build(T, look, scene, { quality: level });
        var wp = worldProblem(W);
        if (wp) throw new Error(wp);
      } catch (e2) {
        warnOnce('world', 'js/world.js kunne ikke brukes (' + (e2 && e2.message) + ') – bruker reserveverden');
        try { if (W && typeof W.dispose === 'function') W.dispose(); } catch (e3) { /* */ }
        for (var ci = scene.children.length - 1; ci >= 0; ci--) if (scene.children[ci].name === 'FilmWorld') scene.remove(scene.children[ci]);
        if (ownBR) scene.onBeforeRender = prevBR; else delete scene.onBeforeRender;
        W = null;
      }
    } else warnOnce('world', 'js/world.js mangler – bruker reserveverden');
    if (!W) W = legacyBuildWorld(T, B, scene);
    this.W = W;
    // Oversikten (AD r2 pkt. 12): trekroner, stammer og kulisser som står mellom oversiktskameraet og motivet
    // (kamera, figurer, rigg) klippes bort i oversikten – bare der, og bare innenfor synskjeglen mot motivet.
    this._ovClipU = { cam: { value: new T.Vector3() }, box: { value: new T.Vector4(0, 0, 0, 1) }, on: { value: 0 } };
    (function (self) {
      var U = self._ovClipU, seen = [];
      W.group && W.group.traverse(function (o) {
        if (!o.isMesh || !/^(trekroner|stammer|kulisser-[0-9])$/.test(o.name || '')) return;
        var m = o.material; if (!m || seen.indexOf(m) >= 0) return; seen.push(m);
        var prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
        m.onBeforeCompile = function (sh, r) {
          if (prev) prev.call(this, sh, r);
          sh.uniforms.uOvCam = U.cam; sh.uniforms.uOvBox = U.box; sh.uniforms.uOvOn = U.on;
          sh.vertexShader = 'varying vec3 vFilmWP;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFilmWP = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
          sh.fragmentShader = 'varying vec3 vFilmWP;\nuniform vec3 uOvCam;\nuniform vec4 uOvBox;\nuniform float uOvOn;\n' +
            sh.fragmentShader.replace('void main() {', 'void main() {\n  if ( uOvOn > 0.5 ) { vec3 fD = vFilmWP - uOvCam; float fL = length( fD ); vec3 fC = uOvBox.xyz - uOvCam; float fCL = length( fC );\n' +
              '    float fS = clamp( uOvBox.w / max( fCL, 1e-3 ), 0.0, 0.99 );\n' +
              '    if ( fL < fCL - uOvBox.w * 0.4 && dot( fD / fL, fC / fCL ) > sqrt( 1.0 - fS * fS ) - 0.01 ) discard; }');
        };
        m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|ovclip1'; };
        m.needsUpdate = true;
      });
    })(this);

    // 3. figurer (js/figures.js) – ellers dagens mannekenger
    var figs = null;
    if (FIGS_OK) {
      try {
        figs = {};
        ['A', 'B'].forEach(function (k) {
          var f = window.FilmFigures.create(T, look, k, {});
          figs[k] = f;
          var fp = figProblem(f);
          if (fp) throw new Error(fp);
        });
      } catch (e4) {
        warnOnce('figures', 'js/figures.js kunne ikke brukes (' + (e4 && e4.message) + ') – bruker reservefigurer');
        ['A', 'B'].forEach(function (k) { var f = figs && figs[k]; try { if (f && f.root && f.root.parent) f.root.parent.remove(f.root); } catch (e5) { /* */ } });
        figs = null;
      }
    } else warnOnce('figures', (FIGS_PROBLEM || 'js/figures.js mangler') + ' – bruker reservefigurer');
    this.figMetrics = figs ? METRICS : LEGACY_METRICS;
    if (!figs) figs = { A: legacyFigure(T, B, 'A'), B: legacyFigure(T, B, 'B') };
    this.fig = figs;
    scene.add(figs.A.root); scene.add(figs.B.root);
    this.H = buildHelpers(T, B, look, scene);

    // lys
    var hemi = this.hemi = new T.HemisphereLight(0xd6e6ff, 0x8f7f6a, 1); scene.add(hemi);
    // oversiktens ekstra fyll legges på hemisfærelyset under oversiktstegningen (ikke et eget lys:
    // hvert lys koster i hver piksel, også med styrke 0)
    var ovFill = this.ovFill = new T.HemisphereLight(0xffffff, 0x888888, 0);
    var sun = this.sun = new T.DirectionalLight(0xffffff, 2);
    var sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 0.5; sc.far = 80;
    sc.layers.enable(3);
    look.setupShadowLight(sun, 'sun');      // mapSize, bias, castShadow etter nivå
    look.shadowSoftness(sun, 0.15);
    scene.add(sun); scene.add(sun.target);
    this.lamps = {};
    var self = this;
    ['key', 'fill', 'back'].forEach(function (k) {
      var s = new T.SpotLight(0xffffff, 0, 0, 0.5, 0.5, 0);
      if (k === 'key') { s.shadow.camera.near = 0.2; s.shadow.camera.far = 30; look.setupShadowLight(s, 'key'); }
      scene.add(s); scene.add(s.target);
      self.lamps[k] = s;
    });

    // kameraer: kamerabildet ser lag 0 + 3 (tak, himmel, støv), oversikten lag 0 + 1 + 2
    var cam = this.cam = new T.PerspectiveCamera(30, ASPECT, 0.04, 400);
    cam.layers.set(0); cam.layers.enable(3);
    var ovCam = this.ovCam = new T.PerspectiveCamera(40, 1.5, 0.1, 500);
    ovCam.layers.set(0); ovCam.layers.enable(1); ovCam.layers.enable(2);

    // etterbehandling: dybdeuskarphet + look sin tonekurve/vignett/sRGB (filmGrade)
    this.gradeU = look.gradeUniforms();
    var uni = { tColor: { value: null }, tDepth: { value: null }, cNear: { value: 0.04 }, cFar: { value: 400 }, uFocus: { value: 2 }, uBlur: { value: 0 }, uMaxR: { value: 10 }, uTexel: { value: new T.Vector2(1, 1) } };
    for (var gk in this.gradeU) if (hasOwn(this.gradeU, gk)) uni[gk] = this.gradeU[gk];
    this.post = {
      scene: new T.Scene(),
      cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      mat: new T.ShaderMaterial({
        uniforms: uni,
        vertexShader: POST_VS, fragmentShader: look.gradeGLSL + '\n' + POST_FS, depthTest: false, depthWrite: false
      })
    };
    var q = new T.Mesh(new T.PlaneGeometry(2, 2), this.post.mat); q.frustumCulled = false;
    this.post.scene.add(q); this.post.quad = q;
    this.fx = look.createPost ? look.createPost(this.renderer) : null;   // look v2: AO, glød, DOF og kurve i ett oppsett
    this.rt = null;
  };

  SP._buildDOM = function () {
    var root = this.el, self = this;
    function div(cls, parent) { var d = document.createElement('div'); d.className = cls; (parent || root).appendChild(d); return d; }
    this.dom = {};
    var ov = this.dom.ov = div('st-frame st-ov');
    this.dom.ovTag = div('st-tag', ov); this.dom.ovTag.textContent = 'Oversikt';
    this.dom.ovLabels = div('st-ovlabels', ov);
    var cf = this.dom.cam = div('st-frame st-cam');
    var svg = this.dom.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'st-svg'); svg.setAttribute('viewBox', '0 0 ' + OV_W + ' ' + OV_H); svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    cf.appendChild(svg);
    this.dom.camTag = div('st-tag', cf); this.dom.camTag.textContent = 'Kamerabilde';
    this.dom.label = div('st-label', cf);
    this.dom.readout = div('st-readout', cf);
    this._svgStr = ''; this._olCache = {};

    // knapper (ui: full)
    var ui = this.dom.ui = div('st-ui');
    function btn(text, fn, title) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'st-btn'; b.textContent = text;
      if (title) b.title = title;
      b.addEventListener('click', function (e) { e.preventDefault(); fn(); });
      ui.appendChild(b); return b;
    }
    this.dom.bSplit = btn('Delt', function () { self.setView('split'); }, 'Oversikt og kamerabilde');
    this.dom.bCam = btn('Kamera', function () { self.setView('camera'); }, 'Bare kamerabildet');
    this.dom.bOv = btn('Oversikt', function () { self.setView('overview'); }, 'Bare oversikten');
    this.dom.bOvl = btn('Overlegg', function () {
      var on = !(self.userOverlay && self.userOverlay.enabled === false);
      self.setOverlay(Object.assign({}, self.userOverlay || {}, { enabled: !on }));
    }, 'Hjelpelinjer av/på');
    this.dom.bMove = btn('Spill bevegelsen', function () { self.replayMove(); });
    this.dom.bTry = btn('Prøv selv', function () {
      var open = self.dom.try.getAttribute('data-open') === '1';
      self.dom.try.setAttribute('data-open', open ? '0' : '1');
      self.dom.bTry.setAttribute('aria-pressed', open ? 'false' : 'true');
      if (!open) self._syncTry();
    });
    // «Prøv selv»-skuff
    var tr = this.dom.try = div('st-try');
    tr.setAttribute('data-open', '0');
    this.dom.sliders = {};
    [['focal', 'Brennvidde', 18, 135, 1, ' mm'], ['height', 'Kamerahøyde', 0.2, 8, 0.05, ' m'], ['dist', 'Avstand', 0.6, 20, 0.05, ' m']].forEach(function (s) {
      var lab = document.createElement('label');
      var span = document.createElement('span'); span.textContent = s[1];
      var inp = document.createElement('input'); inp.type = 'range'; inp.min = s[2]; inp.max = s[3]; inp.step = s[4];
      var out = document.createElement('output');
      lab.appendChild(span); lab.appendChild(inp); lab.appendChild(out); tr.appendChild(lab);
      inp.addEventListener('input', function () {
        if (!self.tryOv) self._syncTry();
        self.tryOv[s[0]] = parseFloat(inp.value);
        out.textContent = (s[0] === 'focal' ? Math.round(inp.value) : fmt1(+inp.value)) + s[5];
        self.dirty = true; self._kick();
      });
      self.dom.sliders[s[0]] = { inp: inp, out: out, unit: s[5] };
    });
    var reset = document.createElement('button'); reset.type = 'button'; reset.className = 'st-btn'; reset.textContent = 'Tilbake til bildet';
    reset.addEventListener('click', function () { self.tryOv = null; self.dirty = true; self._syncTry(); self._kick(); });
    tr.appendChild(reset);
    this._applyUI();
  };

  SP._syncTry = function () {
    var st = this.live; if (!st) return;
    var c = st.cam;
    if (!this.tryOv) this.tryOv = { focal: c.focal, height: c.pos[1], dist: Math.max(0.6, distXZ(c.pos, c.target)), base: null };
    var s = this.dom.sliders, o = this.tryOv;
    s.focal.inp.value = o.focal; s.focal.out.textContent = Math.round(o.focal) + ' mm';
    s.height.inp.value = o.height; s.height.out.textContent = fmt1(o.height) + ' m';
    s.dist.inp.value = o.dist; s.dist.out.textContent = fmt1(o.dist) + ' m';
  };

  SP._applyUI = function () {
    var ui = this.opts.ui, d = this.dom;
    this.el.setAttribute('data-ui', ui);
    this.el.setAttribute('data-interactive', this.opts.interactive ? '1' : '0');
    var showText = ui !== 'none' && this.opts.labels;
    d.camTag.style.display = d.ovTag.style.display = showText ? '' : 'none';
    d.label.style.display = showText ? '' : 'none';
    d.ovLabels.style.display = showText ? '' : 'none';
    d.readout.style.display = ui === 'none' ? 'none' : '';
    d.bTry.hidden = !this.opts.interactive;
    if (!this.opts.interactive) { d.try.setAttribute('data-open', '0'); }
    var v = this.getView();
    d.bSplit.setAttribute('aria-pressed', v === 'split' ? 'true' : 'false');
    d.bCam.setAttribute('aria-pressed', v === 'camera' ? 'true' : 'false');
    d.bOv.setAttribute('aria-pressed', v === 'overview' ? 'true' : 'false');
    d.bOvl.setAttribute('aria-pressed', (this.userOverlay && this.userOverlay.enabled === false) ? 'false' : 'true');
    d.bMove.hidden = !(this.shot && this.shot.move);
    this.dirty = true;
  };

  SP._bindInteraction = function () {
    var self = this, cv = this.renderer.domElement, drag = null;
    function inOv(e) {
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, o = self.rects && self.rects.ov;
      return o && o.w > 20 && x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h;
    }
    this._pd = function (e) {
      if (!self.opts.interactive || !inOv(e)) return;
      drag = { x: e.clientX, y: e.clientY, az: self.ovUser.az, el: self.ovUser.el, id: e.pointerId };
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* */ }
      cv.style.cursor = 'grabbing';
    };
    this._pm = function (e) {
      if (!drag) return;
      self.ovUser.az = drag.az - (e.clientX - drag.x) * 0.008;
      self.ovUser.el = clamp(drag.el + (e.clientY - drag.y) * 0.006, -0.45, 0.9);
      self.dirty = true; self._kick();
    };
    this._pu = function () { if (drag) { drag = null; cv.style.cursor = ''; } };
    this._wh = function (e) {
      if (!self.opts.interactive || !inOv(e)) return;
      e.preventDefault();
      self.ovUser.dist = clamp(self.ovUser.dist * Math.exp(e.deltaY * 0.0012), 0.35, 3.5);
      self.dirty = true; self._kick();
    };
    cv.addEventListener('pointerdown', this._pd);
    window.addEventListener('pointermove', this._pm);
    window.addEventListener('pointerup', this._pu);
    window.addEventListener('pointercancel', this._pu);
    cv.addEventListener('wheel', this._wh, { passive: false });
  };

  /* ---------- hendelser ---------- */
  SP.on = function (type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); return this; };
  SP.off = function (type, fn) {
    var l = this.listeners[type]; if (!l) return this;
    if (!fn) { this.listeners[type] = []; return this; }
    var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); return this;
  };
  SP._emit = function (type, detail) {
    var l = (this.listeners[type] || []).slice();
    for (var i = 0; i < l.length; i++) { try { l[i](detail); } catch (e) { warn('lytter for ' + type + ' feilet: ' + e.message); } }
  };

  /* ---------- offentlige metoder ---------- */
  SP.getShot = function () { return this.shotId; };

  SP.goTo = function (shotId, o) {
    o = o || {};
    if (this.disposed) return Promise.resolve();
    var shot = getShot(shotId);
    if (!shot) return Promise.resolve();
    var self = this;
    var immediate = !!o.immediate || this.opts.mode === 'cut' || !this.live;
    var at = typeof o.at === 'number' && isFinite(o.at) ? Math.max(0, o.at) : 0;
    this.tryOv = null;
    if (this.dom && this.dom.try.getAttribute('data-open') === '1') this._syncTryLater = true;

    // samme mål som allerede vises/er på vei: ikke start på nytt
    if (!immediate && shotId === this.shotId && o.at === undefined && !o.duration) {
      if (this.trans) return this.trans.promise;
      this._setShotMeta(shot, false);
      return Promise.resolve();
    }
    // avbryt pågående overgang (løs løftet – avvises aldri)
    if (this.trans) { var r = this.trans.resolve; this.trans = null; r(); }

    var target = evalShot(shot, at);
    var prevView = this.getView();
    this.shotId = shotId; this.shot = shot;
    this._setShotMeta(shot, immediate);

    if (immediate) {
      this.live = target;
      this._actT = typeof o.act === 'number' ? o.act : at;     // spilletid for figurene (klippespilleren)
      this.move = shot.move ? { t: at, paused: false, ended: false, cycles: Math.floor(at / Math.max(0.05, shot.move.duration || 1)) } : null;
      this._snapOverlays(); this._snapLayout(); this.ov.init = false;
      this.dirty = true; this._kick();
      if (prevView !== this.getView()) this._emit('viewchange', { view: this.getView() });
      this._emit('arrive', { shotId: shotId });
      if (this.active) this._frame(true);
      return Promise.resolve();
    }

    var from = this.live;
    var tr = { from: from, to: target, el: 0, at: at, shotId: shotId, walk: {} };
    // gangbaner
    var needWalk = 0;
    ['A', 'B'].forEach(function (k) {
      var a = from[k], b = target[k];
      if (a.vis > 0.02 && b.vis > 0.02 && distXZ(a.pos, b.pos) > 0.08) {
        var w = seatedWalk(a, b);
        w.kind = k;
        tr.walk[k] = w;
        // absolutte tider: reise seg / sette seg + gange med rampe (snitt WALK_AVG → toppfart ca. 1,6 m/s, AD r2 pkt. 2)
        w.rise = w.sitA ? 1.1 : 0.45; w.sit = w.sitB ? 1.3 : 0.45; w.walkT = w.path.len / WALK_AVG;
        needWalk = Math.max(needWalk, w.rise + w.walkT + w.sit);
      }
    });
    tr.camPath = camPathFor(this.T, from.cam.pos, target.cam.pos, from, target);
    var dur;
    if (typeof o.duration === 'number' && o.duration > 0) dur = o.duration / 1000;
    else {
      var td = shot.transition && shot.transition.duration;
      if (typeof td === 'number' && td > 0) dur = td > 50 ? td / 1000 : td;
      else {
        dur = clamp(0.9 + 0.13 * tr.camPath.len, 1.2, 3.5);
        dur = Math.max(dur, Math.min(needWalk, 8.0));
        if (from.L.env !== target.L.env) dur = Math.max(dur, 3.0);
      }
      if (reducedMotion()) dur *= 0.5;
    }
    tr.T = dur;
    ['A', 'B'].forEach(function (k) {
      var w = tr.walk[k]; if (!w) return;
      w.T = dur;
      // andeler av overgangen: reise/sette seg får faste sekunder, resten er gange
      var ra = clamp(w.rise / dur, 0.08, w.sitA ? 0.32 : 0.2), rb = clamp(w.sit / dur, 0.08, w.sitB ? 0.34 : 0.2);
      w.pa = ra; w.pb = 1 - rb;
    });
    tr.ease = (shot.transition && shot.transition.ease === 'linear') ? function (x) { return x; } : easeInOut;
    tr.promise = new Promise(function (res) { tr.resolve = res; });
    this.trans = tr;
    this.move = null;
    if (prevView !== this.getView()) this._emit('viewchange', { view: this.getView() });
    this.dirty = true; this._kick();
    return tr.promise;
  };

  SP.cut = function (shotId, o) { this.goTo(shotId, { immediate: true, at: o && o.at, act: o && o.act }); };

  SP._setShotMeta = function (shot, immediate) {
    var d = this.dom, lab = shot.label, self = this;
    var html = '';
    if (lab && lab.title) html = esc(lab.title) + (lab.sub ? '<i>' + esc(lab.sub) + '</i>' : '');
    if (html !== this._labelHTML) {
      this._labelHTML = html;
      if (immediate) { d.label.innerHTML = html; d.label.style.opacity = html ? '1' : '0'; }
      else {
        d.label.style.opacity = '0';
        clearTimeout(this._labT);
        this._labT = setTimeout(function () { if (self.disposed) return; d.label.innerHTML = html; d.label.style.opacity = html ? '1' : '0'; }, 260);
      }
    }
    this._applyUI();
  };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  SP.setView = function (view) {
    var v = (view === 'split' || view === 'camera' || view === 'overview') ? view : null;
    var before = this.getView();
    this.forcedView = v;
    this._applyUI();
    if (before !== this.getView()) this._emit('viewchange', { view: this.getView() });
    this.dirty = true; this._kick();
  };
  SP.getView = function () { return this.forcedView || (this.shot && this.shot.view) || 'split'; };
  SP.setOverlay = function (partial) { this.userOverlay = partial ? Object.assign({}, partial) : null; this._applyUI(); this.dirty = true; this._kick(); };
  SP.setLabels = function (b) { this.opts.labels = !!b; this._applyUI(); this._kick(); };
  SP.setUI = function (ui) { this.opts.ui = (ui === 'none' || ui === 'full') ? ui : 'minimal'; this._applyUI(); this._kick(); };
  SP.setInteractive = function (b) { this.opts.interactive = !!b; if (!b) { this.ovUser = { az: 0, el: 0, dist: 1 }; this.tryOv = null; } this._applyUI(); this._kick(); };
  SP.setActive = function (b) {
    b = !!b;
    if (b === this.active) return;
    this.active = b;
    if (b) { this._last = null; this.dirty = true; this._kick(); }
    else if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
  };
  SP.replayMove = function () {
    if (!this.shot || !this.shot.move || this.trans) return;
    this.move = { t: 0, paused: false, ended: false, cycles: 0 };
    this.dirty = true; this._kick();
  };
  /* Klippespilleren (opts.acting): figurene lever mens filmen går og fryser når den står. */
  SP._cutActs = function () { return this.opts.mode === 'cut' && !!this.opts.acting; };
  SP.pauseMove = function (b) { if (this._cutActs()) { this._actStop = (b === undefined) ? !this._actStop : !!b; this._kick(); } if (this.move) { this.move.paused = (b === undefined) ? !this.move.paused : !!b; this.dirty = true; this._kick(); } };
  SP.resize = function () {
    if (this.disposed) return;
    var r = this.container.getBoundingClientRect();
    var w = Math.max(0, Math.round(r.width)), h = Math.max(0, Math.round(r.height));
    if (w === this._w && h === this._h) return;
    this._w = w; this._h = h;
    if (w < 2 || h < 2) return;
    this.renderer.setSize(w, h, false);
    try { this._fsPx = parseFloat(getComputedStyle(this.dom.label).fontSize) || 16; } catch (e) { this._fsPx = 16; }
    this.dirty = true; this._kick();
    if (this.active) this._frame(true);
  };

  /* ---------- tegnesløyfe ---------- */
  SP._kick = function () {
    if (this.disposed || !this.active || this._raf) return;
    var self = this;
    this._raf = requestAnimationFrame(function (t) { self._raf = null; self._tick(t); });
  };
  /* Lysoppsett 0 = ute (sol og lykter), 1 = lyssatt (alle lys). Lys med styrke 0 koster nesten ingenting (look.js). */
  SP._lightCfg = function (full) {
    this.sun.visible = true;
    for (var i = 0; i < this.W.lampLights.length; i++) this.W.lampLights[i].visible = true;
    this.lamps.key.visible = this.lamps.fill.visible = this.lamps.back.visible = !!full;
  };
  /* Kompiler shaderne parallelt i bakgrunnen: først det første bildet trenger, så resten. Blokkerer ikke siden. */
  SP._warm = function () {
    var self = this, r = this.renderer, T = this.T;
    if (!r.compileAsync || typeof Promise === 'undefined' || !r.extensions.has('KHR_parallel_shader_compile')) return;
    var rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
    // tredje ledd: varianten der figurer og ting tones inn og ut (gjennomsiktig = eget program i three r170)
    var steps = [[0, rt], [1, rt], [0, rt, true], [1, rt, true], [0, null], [1, null]];
    function fades() {
      var a = [], seen = {}, add = function (o) {
        (o.material ? [].concat(o.material) : []).forEach(function (m) { if (!m.transparent && !seen[m.uuid]) { seen[m.uuid] = 1; a.push(m); } });
      };
      for (var k in self.W.props) self.W.props[k].obj.traverse(add);
      for (var f in self.fig) self.fig[f].root.traverse(add);
      return a;
    }
    function run(i) {
      if (i >= steps.length || self.disposed || self.contextLost) { rt.dispose(); setTimeout(function () { self._warmBg = false; }, 400); return; }
      var on = self.lamps.key.visible, old = r.getRenderTarget(), p, fm = steps[i][2] ? fades() : [];
      try {
        self._lightCfg(steps[i][0]); r.setRenderTarget(steps[i][1]);
        fm.forEach(function (m) { m.transparent = true; });
        p = r.compileAsync(self.scene, self.cam);
      } catch (e) { p = Promise.resolve(); warnOnce('warm', 'forhåndskompilering feilet: ' + e.message); }
      fm.forEach(function (m) { m.transparent = false; m.needsUpdate = true; });
      self._lightCfg(on); r.setRenderTarget(old);
      self._warmP = p;
      p.then(next, next);
      function next() { self._warmP = null; if (i === 0) { self._warming = false; self._last = null; self._kick(); } setTimeout(function () { run(i + 1); }, 30); }
    }
    this._warming = this._warmBg = true;   // kvaliteten måles først når kompileringen er ferdig
    setTimeout(function () { if (self._warming) { self._warming = false; self._kick(); } }, 9000);
    run(0);
  };
  SP._tick = function (now) {
    if (this.disposed || !this.active || this._warming) return;
    var raw = this._last == null ? -1 : now - this._last;
    var dt = this._last == null ? 1 / 60 : clamp((now - this._last) / 1000, 0, 0.25);
    this._last = now;
    if (raw > 0 && raw < 1500 && this._renderedLast && this.qAuto && !this._warmBg && !Q.forced && this.qLevel !== 'low') this._measure(raw);
    if (this._warming) return;
    var busy = this._update(dt);
    this._dtAcc = (this._dtAcc || 0) + dt;
    var render = busy || this.dirty || this._settling;
    // idle (pust, blunk) holder løkka i gang bare når en figur er synlig i kamerabildet – i idle-takten
    var idle = this._idleLive();
    if (idle && !render) {
      var iv = 1000 / (this.look.quality === 'high' ? 60 : 30) - 4;
      if (this._idleT == null || now - this._idleT >= iv) render = true;
    }
    this._idleNow = idle;
    if (render) {
      if (idle) this._idleT = now;
      this._render(Math.min(0.25, this._dtAcc)); this._dtAcc = 0; this.dirty = false;
    }
    this._renderedLast = render;
    if (busy || this._settling || idle) this._kick();
    else { this._last = null; this._dtAcc = 0; this._idleT = null; }
  };
  SP._reduced = function () { try { return !!(this._rmq && this._rmq.matches); } catch (e) { return false; } };
  /* Skal idle-animasjonen holde tegneløkka i gang? (ART §6.5 punkt 4) */
  SP._idleLive = function () {
    if (this.opts.mode !== 'continuous' && !(this._cutActs() && !this._actStop)) return false;
    if (!this.active || !this.live || this._reduced()) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    var r = this.rects && this.rects.cam;
    if (!r || r.w < 8 || r.h < 8) return false;
    var st = this.live;
    return (!st.A.hidden && !st.A.noIdle && this._inShot(st, 'A')) || (!st.B.hidden && !st.B.noIdle && this._inShot(st, 'B'));
  };
  /* gjennomsnittlig bildetid over 30 sammenhengende bilder; over ca. 40 ms -> ett nivå ned (høy → middels → lav) */
  SP._measure = function (ms) {
    var p = this._perf;
    p.n++; p.sum += ms;
    if (p.n >= 30) {
      var avg = p.sum / p.n;
      p.n = 0; p.sum = 0;
      p.bad = avg > 40 ? (p.bad || 0) + 1 : 0;     // to trege målinger på rad: ett hakk skal ikke koste bildekvalitet
      if (p.bad >= 2) {
        p.bad = 0;
        var next = this.qLevel === 'high' ? 'medium' : 'low';
        this._setLevel(next, false);
        Q.level = next;
        try { console.info('[Film] 3D: gjennomsnittlig bildetid ' + Math.round(avg) + ' ms – bytter til kvalitet «' + next + '»'); } catch (e) { /* */ }
      }
    }
  };
  /* Bytt kvalitetsnivå i drift: look.setQuality (materialer, skygger, kontur, kontaktskygger),
     pixelRatio og nye render targets. Lav: dybdeuskarphet bare på komp-dof-*. */
  SP._setLevel = function (level, silent) {
    level = normLevel(level);
    if (!level || level === this.qLevel) return;
    var hadShadows = this.look.usesShadowMaps();
    this.look.setQuality(level);
    this.qLevel = level; this.lowQ = level === 'low';
    var r = this.renderer;
    this.pixelRatio = this.look.pixelRatio(); r.setPixelRatio(this.pixelRatio);
    if (this._w > 1 && this._h > 1) r.setSize(this._w, this._h, false);
    if (hadShadows !== this.look.usesShadowMaps()) {
      // reservematerialer (Builder) og alt annet som ikke eies av look må kompileres på nytt
      this.scene.traverse(function (o) { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.needsUpdate = true; }); } });
    }
    if (this.rt) { if (this.rt.depthTexture) this.rt.depthTexture.dispose(); this.rt.dispose(); this.rt = null; }
    if (this._snapRT) { this._snapRT.depthTexture.dispose(); this._snapRT.dispose(); this._snapOut.dispose(); this._snapRT = null; }
    this._envKey = null; this._shadowForce = true;
    // nytt nivå = nye shadere: bygg dem i bakgrunnen, så siden ikke fryser mens det skjer
    if (!silent) { this.dirty = true; this._warm(); this._kick(); }
  };
  SP._blurFor = function (shotId, blur) {
    if (!this.lowQ) return blur;
    return (typeof shotId === 'string' && shotId.indexOf('komp-dof') === 0) ? blur : 0;
  };
  SP._frame = function () {
    // tegn ett bilde nå (synkront), uten å flytte tiden
    if (this.disposed || !this.live) return;
    this._update(0);
    this._render(0);
    this.dirty = false;
  };

  /* Oppdaterer this.live. Returnerer true hvis noe animerer. */
  SP._update = function (dt) {
    this.clock += dt;
    if (!this._actStop) this._actT = (this._actT || 0) + dt;
    if (!this.live) return false;
    var busy = false;
    if (this.trans) {
      var tr = this.trans;
      tr.el += dt;
      var p = clamp(tr.el / tr.T, 0, 1);
      if (p >= 1) {
        this.trans = null;
        this.live = tr.to;
        var mv = this.shot && this.shot.move;
        this.move = mv ? { t: tr.at, paused: false, ended: false, cycles: 0 } : null;
        this._emit('arrive', { shotId: tr.shotId });
        tr.resolve();
        if (this._syncTryLater) { this._syncTryLater = false; this._syncTry(); }
      } else {
        this.live = lerpState(tr.from, tr.to, tr.ease(p), p, tr);
      }
      busy = true;
    } else if (this.move && this.shot && this.shot.move) {
      var m = this.move, sm = this.shot.move;
      if (!m.paused && !m.ended) {
        m.t += dt;
        var d = Math.max(0.05, sm.duration || 1);
        if ((sm.loop || 'none') === 'none') {
          if (m.t >= d) { m.t = d; m.ended = true; this._emit('moveend', { shotId: this.shotId }); }
        } else {
          var cyc = Math.floor(m.t / (sm.loop === 'pingpong' ? 2 * d : d));
          if (cyc > m.cycles) { m.cycles = cyc; this._emit('moveend', { shotId: this.shotId }); }
        }
        this.live = evalShot(this.shot, m.t);
        busy = true;
      }
    }
    if (this.live.cam.handheld > 0.001) busy = true;
    if ((this.live.A.speak > 0.01 || this.live.B.speak > 0.01) && !this._actStop) busy = true;
    if (this.W.props.gravlys && this.live.props.gravlys && this.live.props.gravlys.vis > 0.01) busy = true;
    this._busyNow = busy;
    return busy;
  };

  /* ---------- overlegg og oppsett (dempes mot mål) ---------- */
  SP._ovlTarget = function () {
    var o = Object.assign({}, (this.shot && this.shot.overlay) || {}, this.userOverlay || {});
    var t = {};
    OVL_KEYS.forEach(function (k) {
      var v = o[k];
      t[k] = (k === 'enabled') ? (v === false ? 0 : 1) : (v && (k !== 'frames' || (Array.isArray(v) && v.length)) ? 1 : 0);
    });
    if (this.opts.ui === 'none') { t.readout = 0; t.ovLabels = 0; }
    if (!this.opts.labels) { t.ovLabels = 0; }
    t._frames = Array.isArray(o.frames) && o.frames.length ? o.frames : null;
    t._axis = o.axis || null;
    return t;
  };
  SP._snapOverlays = function () {
    var t = this._ovlTarget(), self = this;
    OVL_KEYS.forEach(function (k) { self.ovl[k] = t[k]; });
    this.ovlFrames = t._frames; this.ovlAxis = t._axis;
  };
  SP._stepOverlays = function (dt) {
    var t = this._ovlTarget(), self = this, k = damp(6, dt), moving = false;
    if (t._frames) this.ovlFrames = t._frames;
    if (t._axis) this.ovlAxis = t._axis;
    OVL_KEYS.forEach(function (key) {
      var c = self.ovl[key], g = t[key];
      if (Math.abs(c - g) > 0.003) { self.ovl[key] = c + (g - c) * k; moving = true; } else self.ovl[key] = g;
    });
    if (!t._frames && this.ovl.frames < 0.004) this.ovlFrames = null;
    return moving;
  };
  SP._snapLayout = function () {
    var v = this.getView(), L = this.layout;
    L.split = v === 'split' ? 1 : 0; L.camera = v === 'camera' ? 1 : 0; L.overview = v === 'overview' ? 1 : 0;
    this.layoutInit = true;
  };
  SP._stepLayout = function (dt) {
    if (!this.layoutInit) { this._snapLayout(); return false; }
    var v = this.getView(), L = this.layout, k = damp(5.5, dt), moving = false;
    ['split', 'camera', 'overview'].forEach(function (n) {
      var g = n === v ? 1 : 0;
      if (Math.abs(L[n] - g) > 0.002) { L[n] += (g - L[n]) * k; moving = true; } else L[n] = g;
    });
    return moving;
  };

  function fit169(x, y, w, h) {
    var cw = w, ch = cw / ASPECT;
    if (ch > h) { ch = h; cw = ch * ASPECT; }
    return { x: x + (w - cw) / 2, y: y + (h - ch) / 2, w: cw, h: ch };
  }
  SP._computeRects = function () {
    var W = this._w, H = this._h, gap = Math.max(6, Math.round(Math.min(W, H) * 0.012)), L = this.layout;
    var split;
    // kamerabildet skal ha minst ca. 55 % av flaten
    if (W / H >= 1.75) {
      var cw = Math.min(H * ASPECT, W - 120, W * 0.62), ch = cw / ASPECT;
      var cam = { x: W - cw, y: (H - ch) / 2, w: cw, h: ch };
      split = { cam: cam, ov: { x: 0, y: 0, w: Math.max(0, W - cw - gap), h: H } };
    } else {
      // oversikten skal være lett å lese fra bakerste rad: minst ca. 42 % av høyden
      var ch2 = Math.min(W / ASPECT, H * 0.58), cw2 = ch2 * ASPECT;
      var cam2 = { x: (W - cw2) / 2, y: 0, w: cw2, h: ch2 };
      split = { cam: cam2, ov: { x: 0, y: ch2 + gap, w: W, h: Math.max(0, H - ch2 - gap) } };
    }
    var full = fit169(0, 0, W, H);
    function collapse(r) { return { x: r.x + r.w / 2, y: r.y + r.h / 2, w: 0, h: 0 }; }
    var camV = { cam: full, ov: collapse(split.ov) };
    var ovV = { cam: collapse(split.cam), ov: { x: 0, y: 0, w: W, h: H } };
    function mix(key) {
      var a = split[key], b = camV[key], c = ovV[key];
      return {
        x: a.x * L.split + b.x * L.camera + c.x * L.overview, y: a.y * L.split + b.y * L.camera + c.y * L.overview,
        w: a.w * L.split + b.w * L.camera + c.w * L.overview, h: a.h * L.split + b.h * L.camera + c.h * L.overview
      };
    }
    this.rects = { cam: mix('cam'), ov: mix('ov') };
    return this.rects;
  };

  /* ---------- påføring av tilstand på scenen ---------- */
  SP._applyCamera = function (cam, c, time, applyTry) {
    var pos = c.pos.slice(), tgt = c.target.slice(), focal = c.focal;
    if (applyTry && this.tryOv) {
      var o = this.tryOv, dx = pos[0] - tgt[0], dz = pos[2] - tgt[2], dl = Math.sqrt(dx * dx + dz * dz);
      if (dl < 0.05) { dx = 0; dz = 1; dl = 1; }
      pos = [tgt[0] + dx / dl * o.dist, o.height, tgt[2] + dz / dl * o.dist];
      focal = o.focal;
    }
    var hh = c.handheld || 0;
    cam.up.set(0, 1, 0);
    cam.position.set(pos[0], pos[1], pos[2]);
    if (hh > 0.001) {
      var t = time;
      cam.position.x += hh * 0.022 * (Math.sin(t * 1.13) * 0.6 + Math.sin(t * 2.71 + 1.3) * 0.4);
      cam.position.y += hh * 0.016 * (Math.sin(t * 0.87 + 0.4) * 0.6 + Math.sin(t * 3.1 + 2.1) * 0.25 + Math.sin(t * 0.35) * 0.3);
      cam.position.z += hh * 0.012 * Math.sin(t * 1.61 + 2.2);
    }
    var tv = this._tv || (this._tv = new this.T.Vector3());
    tv.set(tgt[0], tgt[1], tgt[2]);
    var fx = tgt[0] - pos[0], fy = tgt[1] - pos[1], fz = tgt[2] - pos[2];
    if (Math.abs(fx) < 1e-4 && Math.abs(fz) < 1e-4) cam.up.set(0, 0, -1);
    cam.lookAt(tv);
    var roll = (c.roll || 0) * DEG;
    if (hh > 0.001) {
      var t2 = time;
      cam.rotateY(hh * 0.011 * (Math.sin(t2 * 0.93 + 0.7) * 0.7 + Math.sin(t2 * 2.3) * 0.3));
      cam.rotateX(hh * 0.009 * (Math.sin(t2 * 1.27 + 1.9) * 0.7 + Math.sin(t2 * 2.9 + 0.2) * 0.3));
      roll += hh * 0.012 * Math.sin(t2 * 0.71 + 0.5);
    }
    if (roll) cam.rotateZ(roll);
    cam.fov = fovFromFocal(focal);
    cam.aspect = ASPECT;
    cam.near = Math.max(0.02, Math.min(0.1, dist3(pos, tgt) * 0.05));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    return { pos: pos, target: tgt, focal: focal };
  };

  /* Figurenes detaljnivå (hendene) etter kameraet som tegner bildet. */
  SP._figView = function (cam) {
    var F = this.fig;
    if (!F) return;
    for (var k in F) {
      if (F[k] && typeof F[k].setView === 'function') { try { F[k].setView(cam); } catch (e) { warnOnce('figview', 'setView feilet: ' + e.message); } }
    }
  };

  /* Jo tettere utsnitt, jo mindre rører hodet seg: i ultranært skal øyet bli i bildet (0,12–1). */
  function calmFor(cam, act) {
    var h = 0.3 / (2 * Math.max(0.1, dist3(cam.pos, act.eye)) * Math.tan(fovFromFocal(cam.focal) * DEG / 2));      // hodets andel av bildehøyden
    return 1 - 0.88 * smooth((h - 0.6) / 0.9);
  }
  SP._figTime = function () { return this._cutActs() ? (this._actT || 0) : this.clock; };
  SP._applyState = function (st, time, forSnapshot, dt, act) {
    var T = this.T, W = this.W, L = st.L, look = this.look;
    // figurer: levende (deck) = idle, blunk og dempet etterslep; klipp og snapshot = ren funksjon av (shot, at)
    var still = forSnapshot || this.opts.mode === 'cut';
    var rm = this._reduced();
    var alive = !rm && (!still || !!act || (!forSnapshot && this._cutActs()));     // spiller figurene?
    var ctx = this._fctx || (this._fctx = { time: 0, dt: 0, idle: 0, blink: false, snap: true, T: T });
    ctx.time = time; ctx.dt = still ? 0 : (dt || 0); ctx.snap = still; ctx.blink = alive;
    ctx.calm = calmFor(st.cam, st.A); ctx.idle = (!alive || st.A.noIdle) ? 0 : 1;
    this.fig.A.update(st.A, ctx);
    ctx.calm = calmFor(st.cam, st.B); ctx.idle = (!alive || st.B.noIdle) ? 0 : 1;
    this.fig.B.update(st.B, ctx);
    // rekvisitter (materialer med lavere grunn-opasitet – glass, glød – beholder forholdet)
    for (var id in W.props) {
      var pr = W.props[id], s = st.props[id];
      if (!s) continue;
      var op = clamp(s.vis, 0, 1);
      pr.obj.visible = op > 0.01;
      if (Math.abs(op - pr.op) > 0.002 || (op === 1 && pr.op !== 1) || (op === 0 && pr.op !== 0)) {
        pr.op = op;
        for (var i = 0; i < pr.mats.length; i++) {
          var m = pr.mats[i], ud = m.userData;
          if (ud.baseOpacity === undefined) { ud.baseOpacity = m.opacity; ud.baseTransparent = m.transparent; ud.baseDepthWrite = m.depthWrite; }
          look.setOpacity([m], op);           // konturer og kontaktskygger følger med
          var trn = ud.baseTransparent || op < 0.995;
          m.opacity = ud.baseOpacity * op;
          if (m.transparent !== trn) { m.transparent = trn; m.needsUpdate = true; }
          m.depthWrite = ud.baseDepthWrite && (ud.baseTransparent || op > 0.5);
        }
      }
      if (s.pos) pr.obj.position.set(s.pos[0], s.pos[1], s.pos[2]);
      if (id !== 'klokke' && id !== 'dor') pr.obj.rotation.y = (s.rotY || 0) * DEG;
      if (id === 'klokke' && W.clockHands) {
        var mins = s.time;
        W.clockHands.m.rotation.z = -(mins % 60) / 60 * Math.PI * 2;
        W.clockHands.h.rotation.z = -(mins % 720) / 720 * Math.PI * 2;
      }
      if (s.scale != null) pr.obj.scale.setScalar(s.scale);
    }
    var gl = W.props.gravlys;
    if (gl && gl.obj.visible) gl.obj.traverse(function (o) { if (o.userData.flame) o.scale.set(1, 1 + 0.15 * Math.sin(time * 11) + 0.08 * Math.sin(time * 17), 1); });

    // lysmiljø
    this.bgColor.setRGB(L.bg[0], L.bg[1], L.bg[2]);
    this.scene.fog.color.setRGB(L.fog[0], L.fog[1], L.fog[2]);
    this.scene.fog.near = L.fogNear; this.scene.fog.far = L.fogFar;
    this.hemi.color.setRGB(L.sky[0], L.sky[1], L.sky[2]);
    this.hemi.groundColor.setRGB(L.ground[0], L.ground[1], L.ground[2]);
    this.hemi.intensity = L.amb * AMB_SCALE;
    var sun = this.sun;
    var ct = st.cam.target;
    sun.color.setRGB(L.sunCol[0], L.sunCol[1], L.sunCol[2]);
    sun.intensity = L.sunI;
    var sp = L.sunPos, sl = len3(sp) || 1;
    sun.target.position.set(ct[0], 0, ct[2]);
    sun.position.set(ct[0] + sp[0] / sl * 40, sp[1] / sl * 40, ct[2] + sp[2] / sl * 40);
    var shs = clamp(dist3(st.cam.pos, ct) * 0.9 + 2.5, 4, 18);
    var scam = sun.shadow.camera;
    if (Math.abs(scam.right - shs) > 0.05) { scam.left = -shs; scam.right = shs; scam.top = shs; scam.bottom = -shs; scam.updateProjectionMatrix(); }
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    for (var li = 0; li < W.lampHeads.length; li++) W.lampHeads[li].emissiveIntensity = L.lamps * 1.6;
    for (var wi = 0; wi < W.windowMats.length; wi++) W.windowMats[wi].emissiveIntensity = L.windows * 0.9;
    for (var pi = 0; pi < W.lampLights.length; pi++) { W.lampLights[pi].intensity = L.lamps * 7; }
    // To faste lysoppsett: «ute» (sol + lykter) og «lyssatt» (alt). Hvert oppsett er et eget sett shaderprogrammer,
    // så flere varianter ville gitt sekundlange stopp midt i timen. Begge varmes opp i _warm().
    this._lightCfg(L.key.i + L.fill.i + L.back.i > 1e-5);
    var self = this;
    ['key', 'fill', 'back'].forEach(function (k) {
      var s = self.lamps[k], l = L[k];
      s.intensity = l.i * LAMP_SCALE * (k === 'back' ? 1.7 : 1);
      s.color.setRGB(l.col[0], l.col[1], l.col[2]);
      s.position.set(l.pos[0], l.pos[1], l.pos[2]);
      s.target.position.set(l.tgt[0], l.tgt[1], l.tgt[2]);
      var d = Math.max(0.3, dist3(l.pos, l.tgt));
      s.angle = clamp(Math.atan(1.25 / d) + 0.12, 0.28, 1.0);
      // ute/uten studiovegg treffer kjeglen fasader langt unna: myk kant (penumbra ≥ 0,45) og mykere skygge
      var openW = clamp(1 - L.wall, 0, 1);
      s.penumbra = Math.max(0.25 + 0.7 * clamp(l.soft, 0, 1), 0.45 * openW);
      if (k === 'key') look.shadowSoftness(s, Math.max(clamp(l.soft, 0, 1), 0.4 * openW));   // hardt ↔ mykt lys (returnerer straks hvis uendret)
      s.target.updateMatrixWorld(); s.updateMatrixWorld();
    });
    if (look.setFigureLight) {
      var bk = L.back;
      // kantlys bare fra et baklys rettet mot figuren – ikke i motlys/silhuett (dis i bildet)
      look.setFigureLight(L.amb, bk.pos, bk.col, bk.i * (bk.rim || 0) * RIM_K * (1 - smooth((L.haze || 0) / 0.3)), L.fill.i * 4);
    }
    if (look.setEnvLight) look.setEnvLight(L.sky, L.ground, L.amb);
    if (look.setKeyShadowActive) look.setKeyShadowActive(L.key.i > 1e-5);
    // studiovegg og dis
    var wall = W.wall, wm = W.wallMat;
    wall.visible = L.wall > 0.01;
    look.setOpacity([wm], clamp(L.wall, 0, 1));    // setter needsUpdate når transparent snur (r170)
    wm.color.setRGB(L.wallCol[0], L.wallCol[1], L.wallCol[2]);
    wm.emissive.setRGB(L.wallCol[0] * L.wallGlow, L.wallCol[1] * L.wallGlow, L.wallCol[2] * L.wallGlow);
    wall.position.z = L.wallZ;
    wall.receiveShadow = true;
    // Opak studiovegg: statisk verden helt bak veggen (og kulissene) tegnes ikke. Programvare-WebGL
    // skygger alle rastrerte piksler selv om dybdetesten forkaster dem, så det sparer mye i «lav».
    var cullZ = (L.wall > 0.99 && (L.studio || 0) > 0.5) ? L.wallZ : null;
    if (cullZ !== this._cullZ) { this._cullZ = cullZ; this._cullBehindWall(cullZ); }
    var hz = W.haze;
    hz.visible = L.haze > 0.01;
    hz.material.opacity = clamp(L.haze, 0, 1) * 0.9;
    var bp = L.back.pos;
    hz.position.set(bp[0], bp[1], bp[2] - 0.05);
    var hs = 2.2 + 3.2 * L.haze;
    hz.scale.set(hs, hs, 1);
    hz.material.color.setRGB(L.back.col[0], L.back.col[1], L.back.col[2]);

    // himmel, stjerner, skyer, lyspøler og kulisser (world.js) – etter at tåkefargen er satt
    if (typeof W.applyEnv === 'function') {
      var night = L.night || 0, studio = L.studio || 0;
      var ek = L.bg.join(',') + '|' + L.fog.join(',') + '|' + night.toFixed(3) + '|' + L.lamps.toFixed(3) + '|' + L.windows.toFixed(3) + '|' + studio.toFixed(3);
      if (ek !== this._envKey) {
        this._envKey = ek;
        try { W.applyEnv({ bg: this.bgColor, night: night, lamps: L.lamps, windows: L.windows, studio: studio }); } catch (e) { warnOnce('applyEnv', 'W.applyEnv feilet: ' + e.message); }
      }
    }
    if (typeof W.update === 'function') {
      try { W.update(time, { idle: alive ? 1 : 0 }); } catch (e2) { warnOnce('wupdate', 'W.update feilet: ' + e2.message); }
    }
    // kontaktskygger av i mørkt studio (ellers svever mørke ovaler på et svart gulv)
    look.setBlobStrength((L.studio || 0) > 0.5 && L.amb <= 0.051 ? 0 : 1);
  };

  var CULL_STATIC = ['bakke-ytre', 'plass', 'gangvei', 'fasade', 'rom', 'rom-gulv', 'fasade-detaljer', 'vindusglass-warm', 'vindusglass-cool',
    'vindusglass-dim', 'tak', 'lykter', 'lyktehoder', 'stammer', 'trekroner', 'blader'];
  /* Flytter statisk verden bak en opak studiovegg til lag 1: oversikten (lag 0+1+2) viser den fortsatt,
     kamerabildet (lag 0+3) slipper å rastrere den. z = null legger alt tilbake. */
  SP._cullBehindWall = function (z) {
    var W = this.W, g = W && W.group;
    if (!g) return;
    var c, i, bs, v = this._cullV || (this._cullV = new this.T.Vector3());
    for (i = 0; i < g.children.length; i++) {
      c = g.children[i];
      var nm = c.name || '';
      var kul = /^kulisser-[0-9]$/.test(nm);
      if (!kul && CULL_STATIC.indexOf(nm) < 0) continue;
      if (c.userData.cullMask === undefined) c.userData.cullMask = c.layers.mask;
      var hide = false;
      if (z != null) {
        hide = kul;
        if (!hide && c.geometry) {
          if (!c.geometry.boundingSphere) c.geometry.computeBoundingSphere();
          bs = c.geometry.boundingSphere;
          c.updateWorldMatrix(true, false);
          v.copy(bs.center).applyMatrix4(c.matrixWorld);
          hide = v.z + bs.radius < z - 0.05;
        }
      }
      var m = hide ? 2 : c.userData.cullMask;      // 2 = bare lag 1
      // studio: alléträrne skjules også i oversikten (krona havnet foran oversiktskameraet – AD r1 pkt. 10)
      if (z != null && (nm === 'trekroner' || nm === 'stammer' || nm === 'blader')) m = 16;
      c.traverse(function (o) { o.layers.mask = m; });
    }
  };

  /* Kule rundt det oversikten skal vise (kamera, figurer i bildet, lysrigg) → klipping av forgrunnsløv. */
  SP._setOvClip = function (st, oc, on) {
    var U = this._ovClipU; if (!U) return;
    if (!on) { U.on.value = 0; return; }
    var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    function add(p, r) { for (var i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p[i] - r); mx[i] = Math.max(mx[i], p[i] + r); } }
    add(st.cam.pos, 0.6); add(st.cam.target, 0.3);
    var self = this;
    ['A', 'B'].forEach(function (k) { var a = st[k]; if (a && a.vis > 0.5 && self._inShot(st, k)) { add(a.pos, 0.5); add([a.pos[0], a.pos[1] + 1.9, a.pos[2]], 0.3); } });
    if (st.L && st.L.rig) ['key', 'fill', 'back'].forEach(function (k) { var l = st.L[k]; if (l && l.i > 0.02) add(l.pos, 0.5); });
    var c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    var rad = 0.5 * Math.sqrt((mx[0] - mn[0]) * (mx[0] - mn[0]) + (mx[1] - mn[1]) * (mx[1] - mn[1]) + (mx[2] - mn[2]) * (mx[2] - mn[2]));
    U.cam.value.copy(oc.position); U.box.value.set(c[0], c[1], c[2], Math.max(1, rad)); U.on.value = 1;
  };

  /* ---------- oversiktskamera ---------- */
  /* Er figuren med i kamerabildet? (innramming av oversikten og etiketter) */
  SP._inShot = function (st, k) {
    var a = st[k]; if (!a || a.vis < 0.5) return false;
    var c = st.cam;
    if (distXZ(a.pos, c.target) < 1.2) return true;
    var v = this._pv3 || (this._pv3 = new this.T.Vector3());
    var hit = false;
    for (var i = 0; i < 3 && !hit; i++) {
      v.set(a.pos[0], a.pos[1] + 0.3 + i * 0.6, a.pos[2]).project(this.cam);
      if (v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.08 && Math.abs(v.y) < 1.08) hit = true;
    }
    return hit;
  };
  SP._ovTarget = function (st) {
    var c = st.cam, pts = [c.pos, c.target], self = this;
    this._shotHas = { A: false, B: false };
    ['A', 'B'].forEach(function (k) {
      var a = st[k]; if (a.vis < 0.5) return;
      if (self._inShot(st, k)) { self._shotHas[k] = true; pts.push(a.pos); pts.push([a.pos[0], a.pos[1] + 1.7, a.pos[2]]); }
    });
    // synsfeltet fram til siktepunktets plan
    var D = dist3(c.pos, c.target);
    if (D > 0.05 && D < 40) {
      var cq = this.cam.quaternion, T = this.T;
      var fw = new T.Vector3(0, 0, -1).applyQuaternion(cq), up = new T.Vector3(0, 1, 0).applyQuaternion(cq), rt = new T.Vector3(1, 0, 0).applyQuaternion(cq);
      var hh = D * Math.tan(this.cam.fov * DEG / 2), hw = hh * ASPECT;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) {
        pts.push([c.pos[0] + fw.x * D + rt.x * hw * q[0] + up.x * hh * q[1], c.pos[1] + fw.y * D + rt.y * hw * q[0] + up.y * hh * q[1], c.pos[2] + fw.z * D + rt.z * hw * q[0] + up.z * hh * q[1]]);
      });
    }
    if (st.L.rig > 0.5) ['key', 'fill', 'back'].forEach(function (k) { if (st.L[k].i > 0.01) pts.push(st.L[k].pos); });
    if (this.ovl.focusPlane > 0.5 || this.ovl.depthLabels > 0.5) {
      var fwd = sub3(c.target, c.pos), fl = len3(fwd) || 1;
      pts.push([c.pos[0] + fwd[0] / fl * c.focus, c.pos[1] + fwd[1] / fl * c.focus, c.pos[2] + fwd[2] / fl * c.focus]);
    }
    var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    pts.forEach(function (p) { for (var i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p[i]); mx[i] = Math.max(mx[i], p[i]); } });
    var center = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    var rad = 0.8;
    pts.forEach(function (p) { rad = Math.max(rad, dist3(p, center) + 0.25); });
    var fx = c.target[0] - c.pos[0], fz = c.target[2] - c.pos[2], fl2 = Math.sqrt(fx * fx + fz * fz);
    if (fl2 < 0.05) { fx = 0; fz = -1; } else { fx /= fl2; fz /= fl2; }
    var rx = -fz, rz = fx;
    var dx = rx * 0.82 - fx * 0.5, dz = rz * 0.82 - fz * 0.5;
    var az = Math.atan2(dx, dz);
    var el = 0.5;
    if (c.pos[2] < -9.2 && Math.abs(c.pos[0]) < 3) el = 1.05;
    else if (c.pos[1] > 5) el = 0.62;
    return { center: center, rad: rad, az: az, el: el };
  };
  SP._stepOv = function (st, dt, snap) {
    var t = this._ovTarget(st), o = this.ov, r = this.rects.ov;
    var aspect = r.w > 1 && r.h > 1 ? r.w / r.h : 1.5;
    var vf = o.fov * DEG / 2, hf = Math.atan(Math.tan(vf) * aspect);
    // ca. 20 % luft rundt kamera, synsfelt og motiv
    var dist = t.rad / Math.sin(Math.min(vf, hf)) * 0.95;
    dist = clamp(dist, 2.6, 90);
    var az = t.az + this.ovUser.az, el = clamp(t.el + this.ovUser.el, 0.05, 1.45);
    dist *= this.ovUser.dist;
    if (snap || !o.init) { o.center = t.center.slice(); o.az = az; o.el = el; o.dist = dist; o.init = true; return false; }
    var k = damp(2.6, dt), moving = false;
    var dAz = ((((az - o.az) / DEG % 360) + 540) % 360 - 180) * DEG;
    if (Math.abs(dAz) > 0.002) { o.az += dAz * k; moving = true; }
    if (Math.abs(el - o.el) > 0.002) { o.el += (el - o.el) * k; moving = true; }
    if (Math.abs(dist - o.dist) > 0.01) { o.dist += (dist - o.dist) * k; moving = true; }
    for (var i = 0; i < 3; i++) if (Math.abs(t.center[i] - o.center[i]) > 0.005) { o.center[i] += (t.center[i] - o.center[i]) * k; moving = true; }
    return moving;
  };

  /* ---------- hjelpeobjekter ---------- */
  SP._updateHelpers = function (st, camInfo) {
    var T = this.T, H = this.H, c = st.cam, cam = this.cam, ov = this.ov, ovl = this.ovl;
    var en = ovl.enabled;
    var s = clamp(ov.dist / 9, 0.9, 3.2);
    H.cam.position.copy(cam.position); H.cam.quaternion.copy(cam.quaternion); H.cam.scale.setScalar(s);
    // pyramide
    var D = Math.max(0.3, dist3(camInfo.pos, camInfo.target));
    var hh = D * Math.tan(cam.fov * DEG / 2), hw = hh * ASPECT;
    var v = this._hv || (this._hv = [new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()]);
    v[0].set(0, 0, 0); v[1].set(-hw, hh, -D); v[2].set(hw, hh, -D); v[3].set(hw, -hh, -D); v[4].set(-hw, -hh, -D);
    for (var i = 0; i < 5; i++) v[i].applyMatrix4(cam.matrixWorld);
    var fp = H.fov.geometry.attributes.position;
    for (var j = 0; j < 5; j++) fp.setXYZ(j, v[j].x, v[j].y, v[j].z);
    fp.needsUpdate = true; H.fov.geometry.computeBoundingSphere();
    var ep = H.fovEdge.geometry.attributes.position, e = 0;
    function seg(a, b) { ep.setXYZ(e++, a.x, a.y, a.z); ep.setXYZ(e++, b.x, b.y, b.z); }
    seg(v[0], v[1]); seg(v[0], v[2]); seg(v[0], v[3]); seg(v[0], v[4]); seg(v[1], v[2]); seg(v[2], v[3]); seg(v[3], v[4]); seg(v[4], v[1]);
    ep.needsUpdate = true;
    var sg = H.sight.geometry.attributes.position;
    sg.setXYZ(0, cam.position.x, cam.position.y, cam.position.z); sg.setXYZ(1, camInfo.target[0], camInfo.target[1], camInfo.target[2]);
    sg.needsUpdate = true; H.sight.computeLineDistances();
    H.targetDot.position.set(camInfo.target[0], camInfo.target[1], camInfo.target[2]); H.targetDot.scale.setScalar(s);

    // rigg
    var rig = c.rig, R = H.rig, cp = cam.position;
    R.stativ.visible = rig === 'stativ'; R.dolly.visible = rig === 'dolly'; R.kran.visible = rig === 'kran'; R.hand.visible = rig === 'hand';
    if (rig === 'stativ') {
      var top = new T.Vector3(cp.x, cp.y - 0.12 * s, cp.z);
      R.stativ.head.position.copy(top); R.stativ.head.scale.setScalar(s);
      var spread = clamp(top.y * 0.38, 0.12, 0.6);
      R.stativ.legs.forEach(function (lg, n) {
        var a = n * 2.094 + 0.5, foot = new T.Vector3(cp.x + Math.sin(a) * spread, 0, cp.z + Math.cos(a) * spread);
        var dir = new T.Vector3().subVectors(top, foot), l = dir.length();
        lg.position.copy(foot); lg.scale.set(s, Math.max(0.01, l), s);
        lg.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
      });
    } else if (rig === 'dolly') {
      var ra = c.rails, ang = ra.ang * DEG;
      R.dolly.cart.position.set(cp.x, 0.17, cp.z); R.dolly.cart.rotation.y = ang;
      R.dolly.col.position.set(cp.x, 0.27, cp.z); R.dolly.col.scale.set(2.2, Math.max(0.01, cp.y - 0.27 - 0.1 * s), 2.2);
      var rl = R.dolly.rails;
      rl.position.set(ra.c[0], 0, ra.c[1]); rl.rotation.y = ang;
      rl.a.scale.z = rl.b.scale.z = ra.len;
      var n = Math.min(rl.sleepers.length, Math.max(2, Math.round(ra.len / 0.6)));
      rl.sleepers.forEach(function (sl, k) { sl.visible = k < n; if (k < n) sl.position.z = -ra.len / 2 + (k + 0.5) * ra.len / n; });
    } else if (rig === 'kran') {
      var pv = c.pivot, K = R.kran;
      K.base.position.set(pv[0], 0.09, pv[2]);
      K.mast.position.set(pv[0], 0, pv[2]);
      var mtop = new T.Vector3(pv[0], 1.5, pv[2]);
      K.mast.scale.set(3, 1.5, 3);
      var to = new T.Vector3(cp.x, cp.y + 0.12 * s, cp.z), d2 = new T.Vector3().subVectors(to, mtop), L2 = d2.length();
      K.arm.position.copy(mtop); K.arm.scale.set(0.1, 0.1, Math.max(0.05, L2));
      K.arm.lookAt(mtop.clone().sub(d2));
      K.cw.position.copy(mtop).addScaledVector(d2.clone().normalize(), -0.9);
    } else if (rig === 'hand') {
      R.hand.position.copy(cp); R.hand.quaternion.copy(cam.quaternion); R.hand.scale.setScalar(s);
    }

    // bevegelsesbane
    var pathOp = ovl.path * en;
    H.path.visible = pathOp > 0.01 && !!this._pathPts;
    if (H.path.visible) H.path.material.opacity = 0.95 * pathOp;
    // vinkelbue
    var arcOp = ovl.angleArc * en;
    H.arc.visible = H.horiz.visible = arcOp > 0.01;
    if (H.arc.visible) {
      var fwd = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      var hz = new T.Vector3(fwd.x, 0, fwd.z);
      if (hz.lengthSq() < 1e-6) hz.set(0, 0, -1).applyQuaternion(cam.quaternion).setY(0);
      if (hz.lengthSq() < 1e-6) hz.set(0, 0, -1);
      hz.normalize();
      var pitch = Math.asin(clamp(fwd.y, -1, 1));
      var rA = 0.9 * s, ap = H.arc.geometry.attributes.position, N = 32;
      for (var q = 0; q < N; q++) {
        var a2 = pitch * q / (N - 1), cs = Math.cos(a2), sn = Math.sin(a2);
        ap.setXYZ(q, cp.x + (hz.x * cs) * rA, cp.y + sn * rA, cp.z + (hz.z * cs) * rA);
      }
      ap.needsUpdate = true; H.arc.geometry.setDrawRange(0, N);
      var hp = H.horiz.geometry.attributes.position;
      hp.setXYZ(0, cp.x, cp.y, cp.z); hp.setXYZ(1, cp.x + hz.x * 1.6 * s, cp.y, cp.z + hz.z * 1.6 * s);
      hp.needsUpdate = true; H.horiz.geometry.setDrawRange(0, 2); H.horiz.computeLineDistances();
      H.arc.material.opacity = arcOp; H.horiz.material.opacity = 0.8 * arcOp;
      this._arcInfo = { deg: Math.round(Math.abs(pitch) / DEG), up: pitch > 0, pos: [cp.x + hz.x * rA * 1.3, cp.y + Math.sin(pitch / 2) * rA - 0.45 * s, cp.z + hz.z * rA * 1.3] };
    } else this._arcInfo = null;
    // akse
    var axOp = ovl.axis * en;
    H.axis.visible = axOp > 0.01 && !!this.ovlAxis;
    if (H.axis.visible) {
      var fa = st[this.ovlAxis.from] || st.A, ta = st[this.ovlAxis.to] || st.B;
      var dxa = ta.pos[0] - fa.pos[0], dza = ta.pos[2] - fa.pos[2], la = Math.sqrt(dxa * dxa + dza * dza) || 1;
      var axp = H.axis.geometry.attributes.position;
      axp.setXYZ(0, fa.pos[0] - dxa / la * 2.5, 0.03, fa.pos[2] - dza / la * 2.5);
      axp.setXYZ(1, ta.pos[0] + dxa / la * 2.5, 0.03, ta.pos[2] + dza / la * 2.5);
      axp.needsUpdate = true; H.axis.geometry.setDrawRange(0, 2); H.axis.material.opacity = axOp;
      this._axisMid = [(fa.pos[0] + ta.pos[0]) / 2 + dxa / la * 2.2, 0.1, (fa.pos[2] + ta.pos[2]) / 2 + dza / la * 2.2];
    } else this._axisMid = null;
    // fokusplan
    var fOp = ovl.focusPlane * en * (c.blur > 0.02 ? 1 : 0.6);
    H.focus.visible = fOp > 0.01;
    if (H.focus.visible) {
      var fw = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      var fpPos = cam.position.clone().addScaledVector(fw, c.focus);
      var fh = 2 * c.focus * Math.tan(cam.fov * DEG / 2) * 1.15;
      H.focus.position.copy(fpPos); H.focus.quaternion.copy(cam.quaternion);
      H.focus.scale.set(fh * ASPECT, fh, 1);
      H.focusMat.opacity = 0.14 * fOp; H.focusEdge.material.opacity = 0.7 * fOp;
      this._focusTop = [fpPos.x, fpPos.y + fh / 2, fpPos.z];
    } else this._focusTop = null;
    // lamper
    var rigOp = st.L.rig;
    var self = this;
    ['key', 'fill', 'back'].forEach(function (k) {
      var l = st.L[k], m = H.lamps[k];
      var op = clamp(rigOp * clamp(l.i * 4, 0, 1), 0, 1);
      m.g.visible = op > 0.01;
      if (!m.g.visible) return;
      var size = lerp(0.22, 0.85, clamp(l.soft, 0, 1));
      m.head.position.set(l.pos[0], l.pos[1], l.pos[2]);
      m.head.lookAt(l.tgt[0], l.tgt[1], l.tgt[2]);
      m.head.rotateY(Math.PI);
      m.housing.scale.set(size, size * 0.8, 1);
      m.face.scale.set(size * 0.9, size * 0.72, 1);
      m.faceMat.color.setRGB(Math.min(1, l.col[0] * 1.2 + 0.1), Math.min(1, l.col[1] * 1.2 + 0.1), Math.min(1, l.col[2] * 1.2 + 0.1));
      m.stand.position.set(l.pos[0], 0, l.pos[2]); m.stand.scale.set(1.2, Math.max(0.01, l.pos[1] - size * 0.4), 1.2);
      m.stand.visible = l.pos[1] > 0.5;
      var d = Math.max(0.3, dist3(l.pos, l.tgt)), ang = self.lamps[k].angle;
      m.cone.position.set(l.pos[0], l.pos[1], l.pos[2]);
      m.cone.lookAt(l.tgt[0], l.tgt[1], l.tgt[2]);
      var cl = Math.min(d * 1.1, 6), cr = Math.tan(ang) * cl;
      m.cone.scale.set(cr, cr, cl);
      m.coneMat.color.setRGB(l.col[0], l.col[1], l.col[2]);
      m.coneMat.opacity = 0.09 * op;
      m.faceMat.opacity = op;
    });
  };

  SP._buildPath = function () {
    var shot = this.shot, H = this.H;
    this._pathPts = null;
    if (!shot || !shot.move) return;
    var mv = shot.move, pts = [];
    var camMoves = mv.camera && mv.camera.some(function (k) { return isArr3(k.pos); });
    var N = 60;
    for (var i = 0; i < N; i++) {
      var tt = (i / (N - 1)) * (mv.duration || 1);
      var st = evalShot(shot, tt);
      if (camMoves) pts.push(st.cam.pos);
      else if (mv.actors && mv.actors.A) pts.push([st.A.pos[0], 0.05, st.A.pos[2]]);
      else pts.push(st.cam.target);
    }
    var pp = H.path.geometry.attributes.position;
    for (var j = 0; j < N; j++) pp.setXYZ(j, pts[j][0], pts[j][1], pts[j][2]);
    pp.needsUpdate = true; H.path.geometry.setDrawRange(0, N); H.path.computeLineDistances();
    H.path.geometry.computeBoundingSphere();
    this._pathPts = pts;
  };

  /* ---------- overleggsprimitiver ---------- */
  SP._project = function (cam, p) {
    var v = this._pv || (this._pv = new this.T.Vector3());
    v.set(p[0], p[1], p[2]);
    v.applyMatrix4(cam.matrixWorldInverse);
    if (v.z > -cam.near) return null;
    v.applyMatrix4(cam.projectionMatrix);
    return [(v.x + 1) / 2 * OV_W, (1 - v.y) / 2 * OV_H];
  };
  SP._projectSeg = function (cam, a, b) {
    // klipp mot nærplanet i kamerarommet
    var T = this.T, va = new T.Vector3(a[0], a[1], a[2]).applyMatrix4(cam.matrixWorldInverse), vb = new T.Vector3(b[0], b[1], b[2]).applyMatrix4(cam.matrixWorldInverse);
    var zn = -cam.near * 1.5;
    if (va.z > zn && vb.z > zn) return null;
    if (va.z > zn) va.lerp(vb, (va.z - zn) / (va.z - vb.z));
    else if (vb.z > zn) vb.lerp(va, (vb.z - zn) / (vb.z - va.z));
    va.applyMatrix4(cam.projectionMatrix); vb.applyMatrix4(cam.projectionMatrix);
    return [[(va.x + 1) / 2 * OV_W, (1 - va.y) / 2 * OV_H], [(vb.x + 1) / 2 * OV_W, (1 - vb.y) / 2 * OV_H]];
  };

  /* Bygger primitiver for 2D-overlegget over kamerabildet. fsU = skriftstørrelse i viewBox-enheter. */
  SP._overlayPrims = function (st, cam, ovl, fsU, frames) {
    var P = [], en = ovl.enabled, self = this;
    var WHITE = 'rgba(243,239,230,0.85)', AMBER = '#ffb000', BLUE = '#4fc3f7';
    function op(k) { return clamp(ovl[k] * en, 0, 1); }
    var o;
    if ((o = op('thirds')) > 0.01) {
      P.push({ t: 'line', pts: [[OV_W / 3, 0], [OV_W / 3, OV_H]], c: WHITE, w: 1.5, o: o });
      P.push({ t: 'line', pts: [[OV_W * 2 / 3, 0], [OV_W * 2 / 3, OV_H]], c: WHITE, w: 1.5, o: o });
      P.push({ t: 'line', pts: [[0, OV_H / 3], [OV_W, OV_H / 3]], c: WHITE, w: 1.5, o: o });
      P.push({ t: 'line', pts: [[0, OV_H * 2 / 3], [OV_W, OV_H * 2 / 3]], c: WHITE, w: 1.5, o: o });
      [[1, 1], [2, 1], [1, 2], [2, 2]].forEach(function (q) { P.push({ t: 'circle', c: AMBER, x: OV_W * q[0] / 3, y: OV_H * q[1] / 3, r: 9, w: 2.5, o: o }); });
    }
    if ((o = op('centerline')) > 0.01) {
      P.push({ t: 'line', pts: [[OV_W / 2, 0], [OV_W / 2, OV_H]], c: AMBER, w: 2, o: o, dash: '14 10' });
      P.push({ t: 'line', pts: [[OV_W / 2 - 30, OV_H / 2], [OV_W / 2 + 30, OV_H / 2]], c: AMBER, w: 2, o: o });
      P.push({ t: 'text', x: OV_W / 2 + 14, y: OV_H - 18, s: 'Midtlinje', c: AMBER, o: o, fs: fsU, a: 'start' });
    }
    if ((o = op('horizon')) > 0.01) {
      var cp = cam.position, fwd = new this.T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      var hx = fwd.x, hz = fwd.z, hl = Math.sqrt(hx * hx + hz * hz);
      if (hl > 0.02) {
        hx /= hl; hz /= hl;
        var rx = -hz, rz = hx;
        var p1 = this._project(cam, [cp.x + hx * 1000 - rx * 300, cp.y, cp.z + hz * 1000 - rz * 300]);
        var p2 = this._project(cam, [cp.x + hx * 1000 + rx * 300, cp.y, cp.z + hz * 1000 + rz * 300]);
        if (p1 && p2) {
          var dx = p2[0] - p1[0], dy = p2[1] - p1[1], k = 4000 / (Math.sqrt(dx * dx + dy * dy) || 1);
          var a = [p1[0] - dx * k, p1[1] - dy * k], b = [p1[0] + dx * k, p1[1] + dy * k];
          P.push({ t: 'line', pts: [a, b], c: AMBER, w: 2.5, o: o, dash: '18 10' });
          // etikett nær høyre kant der linja er synlig
          var tx = OV_W - 24, ty = p1[1] + (tx - p1[0]) * (dy / (dx || 1e-6));
          if (Math.abs(dx) > 1e-3 && ty > fsU && ty < OV_H - 4) P.push({ t: 'text', x: tx, y: ty - 10, s: 'Horisont', c: AMBER, o: o, fs: fsU, a: 'end' });
        }
      }
    }
    var who = st.A.vis > 0.5 && !st.A.hidden ? 'A' : 'B';
    var fig = this.fig[who];
    if ((op('lookroom') > 0.01 || op('headroom') > 0.01) && fig.root.visible) {
      var hw = new this.T.Vector3(); fig.head.getWorldPosition(hw);
      var hdir = new this.T.Vector3(0, 0, 1).transformDirection(fig.head.matrixWorld);
      var S = fig.S, FM = (this.figMetrics && this.figMetrics[who]) || LEGACY_METRICS[who];
      var ph = this._project(cam, [hw.x, hw.y, hw.z]);
      var pTop = this._project(cam, [hw.x, hw.y + FM.headTop * S, hw.z]);
      var pChin = this._project(cam, [hw.x, hw.y - FM.chin * S, hw.z]);
      var pAhead = this._project(cam, [hw.x + hdir.x * 0.5, hw.y + hdir.y * 0.5, hw.z + hdir.z * 0.5]);
      if (ph && pTop && pChin) {
        var hr = Math.abs(pChin[1] - pTop[1]) * 0.42;
        if ((o = op('lookroom')) > 0.01 && pAhead) {
          var sgn = pAhead[0] >= ph[0] ? 1 : -1;
          var x0 = ph[0] + sgn * hr * 1.05, x1 = sgn > 0 ? OV_W : 0;
          var yT = pTop[1] - hr * 0.2, yB = pChin[1] + hr * 0.6;
          P.push({ t: 'poly', pts: [[x0, yT], [x1, yT], [x1, yB], [x0, yB]], f: AMBER, fo: 0.16 * o, c: AMBER, w: 0, o: 0 });
          var ay = ph[1];
          var ax1 = x1 - sgn * 22;
          P.push({ t: 'line', pts: [[x0 + sgn * 8, ay], [ax1, ay]], c: AMBER, w: 3.5, o: o });
          P.push({ t: 'poly', pts: [[ax1 + sgn * 18, ay], [ax1 - sgn * 4, ay - 12], [ax1 - sgn * 4, ay + 12]], f: AMBER, fo: o, c: AMBER, w: 0, o: 0 });
          P.push({ t: 'text', x: (x0 + x1) / 2, y: yB + fsU * 1.15, s: 'Blikkrom', c: AMBER, o: o, fs: fsU, a: 'middle' });
        }
        if ((o = op('headroom')) > 0.01 && pTop[1] > 6) {
          var xh = ph[0] - (pAhead && pAhead[0] >= ph[0] ? 1 : -1) * hr * 1.6;
          P.push({ t: 'line', pts: [[xh, 4], [xh, pTop[1]]], c: BLUE, w: 3, o: o });
          P.push({ t: 'line', pts: [[xh - 14, 4], [xh + 14, 4]], c: BLUE, w: 3, o: o });
          P.push({ t: 'line', pts: [[xh - 14, pTop[1]], [xh + 14, pTop[1]]], c: BLUE, w: 3, o: o });
          var right = xh > OV_W / 2;
          P.push({ t: 'text', x: xh + (right ? -18 : 18), y: Math.max(fsU, pTop[1] / 2 + fsU * 0.35), s: 'Hoderom', c: BLUE, o: o, fs: fsU, a: right ? 'end' : 'start' });
        }
      }
    }
    if ((o = op('lines')) > 0.01) {
      var segs = [];
      [-2.5, 2.5].forEach(function (z) { segs.push([[6, 0.02, z], [40, 0.02, z]]); segs.push([[6, 4.0, z], [40, 4.0, z]]); });
      [-2, 2].forEach(function (z) { segs.push([[4, 0.01, z], [40, 0.01, z]]); });
      segs.forEach(function (sgm) {
        var pr = self._projectSeg(cam, sgm[0], sgm[1]);
        if (pr) P.push({ t: 'line', pts: pr, c: AMBER, w: 4, o: o });
      });
      var pa = this._project(cam, [st.A.pos[0], st.A.pos[1] + 1.95, st.A.pos[2]]);
      if (pa) P.push({ t: 'text', x: pa[0], y: Math.max(fsU * 1.2, pa[1] - 8), s: 'Linjene møtes ved motivet', c: AMBER, o: o, fs: fsU, a: 'middle' });
    }
    if ((o = op('frames')) > 0.01 && frames) {
      var right3 = new this.T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up3 = new this.T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      var boxes = [];
      frames.forEach(function (fr) {
        if (!fr || !isArr3(fr.center)) return;
        var h2 = (fr.height || 1) / 2, w2 = h2 * ASPECT, cc = fr.center;
        var cs2 = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(function (q) {
          return self._project(cam, [cc[0] + right3.x * w2 * q[0] + up3.x * h2 * q[1], cc[1] + right3.y * w2 * q[0] + up3.y * h2 * q[1], cc[2] + right3.z * w2 * q[0] + up3.z * h2 * q[1]]);
        });
        if (cs2.some(function (q) { return !q; })) return;
        P.push({ t: 'poly', pts: cs2, c: BLUE, w: 3, o: o, f: 'none' });
        boxes.push({ cs: cs2, label: fr.label || '' });
      });
      // etikettene står utenfor den ytterste rammen, vekselvis til venstre og høyre, med tynn strek inn
      if (boxes.length) {
        var oL = 1e9, oR = -1e9;
        boxes.forEach(function (b) { oL = Math.min(oL, b.cs[0][0], b.cs[3][0]); oR = Math.max(oR, b.cs[1][0], b.cs[2][0]); });
        var lastY = { l: -1e9, r: -1e9 };
        boxes.forEach(function (b, i) {
          var side = i % 2 === 0 ? 'l' : 'r';
          var corner = side === 'l' ? b.cs[0] : b.cs[1];
          var ty = Math.max(corner[1] + fsU * 0.35, lastY[side] + fsU * 1.3, fsU * 1.05);
          lastY[side] = ty;
          var tx = side === 'l' ? oL - fsU * 0.45 : oR + fsU * 0.45;
          var ly = ty - fsU * 0.35;
          var lx0 = side === 'l' ? tx + fsU * 0.12 : tx - fsU * 0.12;
          if (Math.abs(lx0 - corner[0]) > 2 || Math.abs(ly - corner[1]) > 2) P.push({ t: 'line', pts: [[lx0, ly], [corner[0], corner[1]]], c: BLUE, w: 1.5, o: o });
          P.push({ t: 'circle', x: corner[0], y: corner[1], r: 5, c: BLUE, w: 0, f: BLUE, o: o });
          P.push({ t: 'text', x: tx, y: ty, s: b.label, c: BLUE, o: o, fs: fsU, a: side === 'l' ? 'end' : 'start' });
        });
      }
    }
    if ((o = op('depthLabels')) > 0.01) {
      var items = [];
      var kr = st.props.krukke;
      if (kr && kr.vis > 0.5) items.push(['Forgrunn', [kr.pos[0], 1.05, kr.pos[2]]]);
      if (st.A.vis > 0.5) items.push(['Mellomgrunn', [st.A.pos[0], st.A.eye[1] + 0.32, st.A.pos[2]]]);
      if (st.B.vis > 0.5) items.push(['Bakgrunn', [st.B.pos[0], st.B.eye[1] + 0.34, st.B.pos[2]]]);
      items.forEach(function (it) {
        var pp = self._project(cam, it[1]);
        if (!pp) return;
        var y = clamp(pp[1], fsU * 1.2, OV_H - 10), x = clamp(pp[0], 60, OV_W - 60);
        P.push({ t: 'circle', x: x, y: y + 12, r: 6, c: AMBER, w: 0, f: AMBER, o: o });
        P.push({ t: 'text', x: x, y: y, s: it[0], c: AMBER, o: o, fs: fsU, a: 'middle' });
      });
    }
    return P;
  };

  function primsToSVG(P) {
    var s = '';
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      if (p.t === 'line') {
        s += '<polyline points="' + p.pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="none" stroke="' + p.c + '" stroke-width="' + p.w + '" stroke-opacity="' + p.o.toFixed(3) + '"' +
             (p.dash ? ' stroke-dasharray="' + p.dash + '"' : '') + ' vector-effect="non-scaling-stroke" stroke-linecap="round"/>';
      } else if (p.t === 'poly') {
        s += '<polygon points="' + p.pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="' + (p.f || 'none') + '"' +
             (p.f && p.f !== 'none' ? ' fill-opacity="' + (p.fo != null ? p.fo : p.o).toFixed(3) + '"' : '') +
             (p.w ? ' stroke="' + p.c + '" stroke-width="' + p.w + '" stroke-opacity="' + p.o.toFixed(3) + '" vector-effect="non-scaling-stroke"' : '') + '/>';
      } else if (p.t === 'circle') {
        s += '<ellipse cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" rx="' + p.r + '" ry="' + p.r + '" fill="' + (p.f || 'none') + '"' + (p.f ? ' fill-opacity="' + p.o.toFixed(3) + '"' : '') +
             (p.w ? ' stroke="' + p.c + '" stroke-width="' + p.w + '" stroke-opacity="' + p.o.toFixed(3) + '" vector-effect="non-scaling-stroke"' : '') + '/>';
      } else if (p.t === 'text') {
        s += '<text x="' + p.x.toFixed(1) + '" y="' + p.y.toFixed(1) + '" fill="' + p.c + '" fill-opacity="' + p.o.toFixed(3) + '" text-anchor="' + (p.a || 'start') +
             '" style="font:600 ' + p.fs.toFixed(1) + 'px Bahnschrift,\'Arial Narrow\',\'Segoe UI\',sans-serif;paint-order:stroke;stroke:#000;stroke-width:' + (p.fs * 0.16).toFixed(1) + 'px;stroke-opacity:' + (p.o * 0.75).toFixed(3) + '">' + esc(p.s) + '</text>';
      }
    }
    return s;
  }
  function primsToCanvas(g, P, sx, sy) {
    g.save(); g.scale(sx, sy);
    for (var i = 0; i < P.length; i++) {
      var p = P[i];
      g.globalAlpha = 1;
      if (p.t === 'line' || p.t === 'poly') {
        g.beginPath();
        p.pts.forEach(function (q, j) { if (j) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
        if (p.t === 'poly') g.closePath();
        if (p.t === 'poly' && p.f && p.f !== 'none') { g.globalAlpha = p.fo != null ? p.fo : p.o; g.fillStyle = p.f; g.fill(); }
        if (p.w) { g.globalAlpha = p.o; g.strokeStyle = p.c; g.lineWidth = p.w * 1.2; g.setLineDash(p.dash ? p.dash.split(' ').map(Number) : []); g.stroke(); }
      } else if (p.t === 'circle') {
        g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        if (p.f) { g.globalAlpha = p.o; g.fillStyle = p.f; g.fill(); }
        if (p.w) { g.globalAlpha = p.o; g.strokeStyle = p.c; g.lineWidth = p.w; g.setLineDash([]); g.stroke(); }
      } else if (p.t === 'text') {
        g.globalAlpha = p.o; g.font = '600 ' + p.fs + 'px Bahnschrift, "Arial Narrow", "Segoe UI", sans-serif';
        g.textAlign = p.a === 'middle' ? 'center' : (p.a || 'start');
        g.lineWidth = p.fs * 0.16; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(p.s, p.x, p.y);
        g.fillStyle = p.c; g.fillText(p.s, p.x, p.y);
      }
    }
    g.restore();
  }

  /* ---------- DOM-etiketter i oversikten ---------- */
  SP._ovLabels = function (st, rect) {
    var list = [], self = this, ovl = this.ovl;
    var cp = this.cam.position, s = clamp(this.ov.dist / 9, 0.9, 3.2);
    list.push({ k: 'cam', t: 'Kamera', p: [cp.x, cp.y + 0.42 * s, cp.z] });
    var has = this._shotHas || { A: true, B: true };
    ['A', 'B'].forEach(function (k) {
      var a = st[k]; if (a.vis < 0.5 || !has[k]) return;
      list.push({ k: k, t: k === 'A' ? 'Ada' : 'Bo', p: [a.pos[0], a.eye[1] + 0.32 * self.fig[k].S, a.pos[2]] });
    });
    if (ovl.ovLabels > 0.5) {
      var c = st.cam, mid = lerp3([cp.x, cp.y, cp.z], c.target, 0.55);
      var up = new this.T.Vector3(0, 1, 0).applyQuaternion(this.cam.quaternion);
      var D = dist3([cp.x, cp.y, cp.z], c.target) * 0.55, hh = D * Math.tan(this.cam.fov * DEG / 2);
      list.push({ k: 'fov', t: 'Synsfelt', p: [mid[0] + up.x * hh, mid[1] + up.y * hh, mid[2] + up.z * hh] });
    }
    if (st.L.rig > 0.5) {
      var names = { key: 'Hovedlys', fill: 'Fyllys', back: 'Baklys' };
      ['key', 'fill', 'back'].forEach(function (k) { var l = st.L[k]; if (l.i > 0.02) list.push({ k: 'lamp', t: names[k], p: [l.pos[0], l.pos[1] + 0.55, l.pos[2]] }); });
    }
    if (this._arcInfo && ovl.angleArc * ovl.enabled > 0.5) list.push({ k: 'angle', t: this._arcInfo.deg + '° ' + (this._arcInfo.deg < 3 ? '' : (this._arcInfo.up ? 'opp' : 'ned')), p: this._arcInfo.pos });
    if (this._axisMid && ovl.axis * ovl.enabled > 0.5) list.push({ k: 'axis', t: 'Aksen', p: this._axisMid });
    if (this._focusTop && ovl.focusPlane * ovl.enabled > 0.5) list.push({ k: 'focus', t: 'Fokus', p: this._focusTop });

    var cont = this.dom.ovLabels, cache = this._olCache, used = {}, placed = [];
    var v = this._pv2 || (this._pv2 = new this.T.Vector3());
    var fsKey = this._fsPx || 16;
    for (var i = 0; i < list.length; i++) {
      var it = list[i], key = it.k + ':' + it.t.replace(/[^a-zA-ZæøåÆØÅ]/g, '');
      v.set(it.p[0], it.p[1], it.p[2]).project(this.ovCam);
      var vis = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.1 && rect.w > 40;
      var el = cache[key];
      if (!el) { el = cache[key] = document.createElement('div'); el.className = 'st-ol'; el.setAttribute('data-k', it.k); cont.appendChild(el); }
      if (el.textContent !== it.t) { el.textContent = it.t; el._w = 0; }
      used[key] = 1;
      el.style.display = vis ? '' : 'none';
      if (!vis) continue;
      if (!el._w || el._fs !== fsKey) { el._w = el.offsetWidth || it.t.length * fsKey * 0.6; el._h = el.offsetHeight || fsKey * 1.25; el._fs = fsKey; }
      // forankret nederst på midten (translate(-50%,-100%)); kolliderer den, flyttes den opp
      var x = (v.x + 1) / 2 * rect.w, y = (1 - v.y) / 2 * rect.h, w = el._w, h = el._h;
      for (var pass = 0; pass < 6; pass++) {
        var moved = false;
        for (var j = 0; j < placed.length; j++) {
          var q = placed[j];
          if (Math.abs(x - q.x) < (w + q.w) / 2 + 4 && y > q.y - q.h - 2 && y - h < q.y + 2) { y = q.y - q.h - 3; moved = true; }
        }
        if (!moved) break;
      }
      y = Math.max(h, y);
      placed.push({ x: x, y: y, w: w, h: h });
      el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px';
    }
    for (var k2 in cache) if (!used[k2]) cache[k2].style.display = 'none';
  };

  /* ---------- tegning ---------- */
  SP._ensureRT = function (w, h) {
    var T = this.T;
    if (this.rt && this.rt.width === w && this.rt.height === h) return this.rt;
    if (this.rt) { this.rt.depthTexture && this.rt.depthTexture.dispose(); this.rt.dispose(); }
    this.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: this.look.msaaSamples(), depthTexture: new T.DepthTexture(w, h) });
    return this.rt;
  };
  /* Vignetten finnes bare i etterbehandlingen; med vignett går kamerabildet alltid via RT
     (samme vei som snapshot, så levende bilde og snapshot blir like). */
  /* Nøkkel for alt som påvirker skyggekartene (ikke kameraet, unntatt solas skyggeutsnitt som følger det). */
  function shKeyAdd(a, v) {
    if (v == null) { a.push('-'); return; }
    if (typeof v === 'number') { a.push(Math.round(v * 1e4)); return; }
    if (typeof v !== 'object') { a.push(String(v)); return; }
    if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) shKeyAdd(a, v[i]); return; }
    for (var k in v) if (hasOwn(v, k)) shKeyAdd(a, v[k]);
  }
  var SH_ACTOR = ['pos', 'rotY', 'P', 'take', 'walk', 'run', 'phase', 'turn', 'vis', 'hidden', 'hold', 'holdW', 'lookPt', 'lookW', 'gait'];
  SP._shadowKey = function (st) {
    var a = [];
    ['A', 'B'].forEach(function (w) { var X = st[w]; for (var i = 0; i < SH_ACTOR.length; i++) shKeyAdd(a, X[SH_ACTOR[i]]); a.push('|'); });
    shKeyAdd(a, st.props); a.push('|');
    shKeyAdd(a, st.L);
    if (st.L.sunI > 0.001) { var ct = st.cam.target; a.push('s', Math.round(ct[0] * 100), Math.round(ct[2] * 100), Math.round(clamp(dist3(st.cam.pos, ct) * 0.9 + 2.5, 4, 18) * 20)); }
    return a.join(',');
  };
  /* AO er fravær av omgivelseslys: full styrke ute, svakere når et hardt hovedlys gjør hele jobben */
  SP._aoK = function (st) { return 0.35 + 0.65 * smooth(st.L.amb / 0.3); };
  SP._needsPost = function () { if (this.fx && this.look.usesPost()) return true; return !!(this.gradeU && this.gradeU.uVignette && this.gradeU.uVignette.value > 0.001); };

  /* Visningsflate i CSS-px → verdi som gir SAMME heltallige enhetspiksel både når Three runder
     (setViewport/setScissor: round) og når den gjenoppretter flata etter skyggekartene
     (setRenderTarget(null): floor). Uten dette hoppet kamerabildet 1 px hver gang skyggekartet ble
     tegnet på nytt (idle: ca. 10 ganger i sekundet) når flata lå på en halv piksel – f.eks. kviss-
     bildene i full visning (y = 93,5) eller skjermskalering 125/150 %. Bildet så ut til å riste. */
  function vpx(v, pr) { return (Math.round(v * pr) + 0.25) / pr; }

  SP._renderCamTo = function (target, x, y, w, h, pxW, pxH, useBlur) {
    // target null = skjerm (viewport i CSS-px), ellers render target
    var r = this.renderer, st = this.live, c = st.cam;
    var blur = this._blurFor(this.shotId, c.blur);
    if (!useBlur && blur < 0.003 && !this._needsPost()) {
      r.setRenderTarget(target);
      if (!target) { r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.setScissorTest(true); }
      r.render(this.scene, this.cam);
      return;
    }
    var rt = this._ensureRT(Math.max(2, pxW), Math.max(2, pxH));
    r.setRenderTarget(rt); r.setScissorTest(false);
    r.render(this.scene, this.cam);
    if (this.fx) {
      this.fx.render({ rt: rt, cam: this.cam, focus: c.focus, blur: blur, maxR: Math.max(2, pxH * 0.013), ao: this._aoK(st), out: function () {
        r.setRenderTarget(target);
        if (!target) { r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.setScissorTest(true); }
        else r.setScissorTest(false);
      } });
      return;
    }
    var u = this.post.mat.uniforms;
    u.tColor.value = rt.texture; u.tDepth.value = rt.depthTexture;
    u.cNear.value = this.cam.near; u.cFar.value = this.cam.far;
    u.uFocus.value = Math.max(0.05, c.focus); u.uBlur.value = blur;
    u.uMaxR.value = Math.max(2, pxH * 0.013); u.uTexel.value.set(1 / rt.width, 1 / rt.height);
    r.setRenderTarget(target);
    if (!target) { r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.setScissorTest(true); }
    else r.setScissorTest(false);
    r.render(this.post.scene, this.post.cam);
  };

  SP._render = function (dt) {
    if (this.disposed || this.contextLost || !this.live) return;
    var W = this._w, H = this._h;
    if (!W || !H || W < 2 || H < 2) return;
    var r = this.renderer, st = this.live;
    var mLayout = this._stepLayout(dt);
    var mOvl = this._stepOverlays(dt);
    var rects = this._computeRects();
    if (this._pathShot !== this.shotId) { this._pathShot = this.shotId; this._buildPath(); }

    this._applyState(st, this._figTime(), false, dt);
    var camInfo = this._applyCamera(this.cam, st.cam, this.clock, true);
    this._figView(this.cam);
    var mOv = this._stepOv(st, dt, !this.ov.init);
    this._settling = mLayout || mOvl || mOv;

    // Skyggekart bare ved reell endring: ny tilstand (overgang, move, gange, lys, rekvisitter, nytt shot)
    // – ved ren idle/tale/flamme høyst 15 ganger i sekundet (30 når noen snakker med hendene), og aldri når alt står stille.
    // Ren kamerabevegelse (hvile, kjøring, kran …) gir ny tilstand hvert bilde, men endrer ikke skyggene:
    // sammenlign derfor bare det som kaster eller former skygge (figurer, rekvisitter, lys, solas utsnitt).
    var needSh = !!this._shadowForce;
    if (st !== this._shadowSt) {
      this._shadowSt = st;
      var shk = this._shadowKey(st);
      if (shk !== this._shadowK) { this._shadowK = shk; needSh = true; }
    }
    if (!needSh && (this._idleNow || this._busyNow) && (this._shadowT == null || this.clock - this._shadowT >= (st.A.speak + st.B.speak > 0.01 ? 0.033 : 0.066))) needSh = true;
    if (needSh) { r.shadowMap.needsUpdate = true; this._shadowT = this.clock; this._shadowForce = false; this._shadowCount = (this._shadowCount || 0) + 1; }
    r.setRenderTarget(null);
    r.setScissorTest(true);
    r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H);
    r.setClearColor(0x0c0e11, 1); r.clear(true, true, true);

    var pr = this.pixelRatio;
    // oversikt
    var ov = rects.ov;
    var showOv = ov.w > 8 && ov.h > 8;
    this.dom.ov.style.display = showOv ? '' : 'none';
    if (showOv) {
      this._updateHelpers(st, camInfo);
      var o = this.ov, oc = this.ovCam;
      oc.aspect = ov.w / ov.h; oc.fov = o.fov;
      oc.position.set(o.center[0] + Math.sin(o.az) * Math.cos(o.el) * o.dist, o.center[1] + Math.sin(o.el) * o.dist, o.center[2] + Math.cos(o.az) * Math.cos(o.el) * o.dist);
      if (oc.position.y < 0.3) oc.position.y = 0.3;
      oc.lookAt(o.center[0], o.center[1], o.center[2]);
      oc.near = Math.max(0.05, o.dist * 0.01); oc.far = o.dist * 8 + 100;
      oc.updateProjectionMatrix(); oc.updateMatrixWorld(true);
      var hemiI = this.hemi.intensity;
      this.hemi.intensity = hemiI + Math.max(0, 0.5 - st.L.amb) * AMB_SCALE * 0.8;
      var y0 = vpx(H - ov.y - ov.h, pr), ox = vpx(ov.x, pr), ow = vpx(ov.w, pr), oh = vpx(ov.h, pr);
      r.setViewport(ox, y0, ow, oh); r.setScissor(ox, y0, ow, oh);
      this._setOvClip(st, oc, true);
      r.render(this.scene, oc);
      this._setOvClip(st, oc, false);
      this.hemi.intensity = hemiI;
      var ds = this.dom.ov.style;
      ds.left = ov.x + 'px'; ds.top = ov.y + 'px'; ds.width = ov.w + 'px'; ds.height = ov.h + 'px';
      if (this.opts.ui !== 'none' && this.opts.labels) this._ovLabels(st, ov);
    }
    // kamerabilde
    var cr = rects.cam;
    var showCam = cr.w > 8 && cr.h > 8;
    this.dom.cam.style.display = showCam ? '' : 'none';
    if (showCam) {
      var yc = vpx(H - cr.y - cr.h, pr);
      this._renderCamTo(null, vpx(cr.x, pr), yc, vpx(cr.w, pr), vpx(cr.h, pr), Math.round(cr.w * pr), Math.round(cr.h * pr), false);
      var cs = this.dom.cam.style;
      cs.left = cr.x + 'px'; cs.top = cr.y + 'px'; cs.width = cr.w + 'px'; cs.height = cr.h + 'px';
      // overlegg
      var fsPx = this._fsPx || 16;
      var fsU = fsPx * OV_W / Math.max(50, cr.w);
      var prims = this._overlayPrims(st, this.cam, this.ovl, fsU, this.ovlFrames);
      var svg = primsToSVG(prims);
      if (svg !== this._svgStr) { this._svgStr = svg; this.dom.svg.innerHTML = svg; }
      // avlesning
      var ro = this.ovl.readout;
      if (ro > 0.01 && this.opts.ui !== 'none') {
        var tp = camInfo.pos, tt = camInfo.target, hz = Math.sqrt((tt[0] - tp[0]) * (tt[0] - tp[0]) + (tt[2] - tp[2]) * (tt[2] - tp[2]));
        var tilt = Math.atan2(tt[1] - tp[1], hz) / DEG;   // + opp, - ned
        var hd = Math.abs(tilt) < 8 ? 'øyehøyde' : (tilt < 0 ? 'ovenfra' : 'nedenfra');
        var txt = Math.round(camInfo.focal) + ' mm · ' + fmt1(dist3(camInfo.pos, camInfo.target)) + ' m · ' + hd;
        if (this.dom.readout.textContent !== txt) this.dom.readout.textContent = txt;
      }
      this.dom.readout.style.opacity = String(clamp(ro, 0, 1));
    }
    r.setScissorTest(false);
  };

  /* ---------- snapshot (synkron PNG av kamerabildet) ---------- */
  SP.snapshot = function (shotId, o) {
    o = o || {};
    if (this.disposed || this.contextLost) return '';
    var shot = getShot(shotId);
    if (!shot) return '';
    var w = Math.max(16, Math.round(o.width || 960)), h = Math.max(9, Math.round(o.height || 540));
    var T = this.T, r = this.renderer;
    try {
      var st = evalShot(shot, typeof o.at === 'number' ? o.at : 0);
      var saveLive = this.live;
      // o.act: spilletid for levende figurer (overgangene i klippespilleren). Uten act: stillbilde i ro.
      var acts = typeof o.act === 'number';
      this._applyState(st, acts ? o.act : typeof o.at === 'number' ? o.at : 0, true, 0, acts);
      var cam = this._snapCam || (this._snapCam = new T.PerspectiveCamera(30, ASPECT, 0.04, 400));
      cam.layers.set(0); cam.layers.enable(3);
      var info = this._applyCamera(cam, st.cam, typeof o.at === 'number' ? o.at : 0, false);
      cam.aspect = w / h; cam.updateProjectionMatrix();
      this._figView(cam);
      if (!this._snapRT || this._snapRT.width !== w || this._snapRT.height !== h) {
        if (this._snapRT) { this._snapRT.depthTexture.dispose(); this._snapRT.dispose(); this._snapOut.dispose(); }
        this._snapRT = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: this.look.msaaSamples(), depthTexture: new T.DepthTexture(w, h) });
        this._snapOut = new T.WebGLRenderTarget(w, h, { type: T.UnsignedByteType });
      }
      var prevRT = r.getRenderTarget();
      r.shadowMap.needsUpdate = true;
      r.setScissorTest(false);
      r.setRenderTarget(this._snapRT);
      r.clear(true, true, true);
      r.render(this.scene, cam);
      var u = this.post.mat.uniforms, selfS = this;
      if (this.fx) this.fx.render({ rt: this._snapRT, cam: cam, focus: st.cam.focus, blur: this._blurFor(shotId, st.cam.blur), maxR: Math.max(2, h * 0.013), ao: this._aoK(st),
        out: function () { r.setRenderTarget(selfS._snapOut); } });
      u.tColor.value = this._snapRT.texture; u.tDepth.value = this._snapRT.depthTexture;
      u.cNear.value = cam.near; u.cFar.value = cam.far;
      u.uFocus.value = Math.max(0.05, st.cam.focus); u.uBlur.value = this._blurFor(shotId, st.cam.blur);
      u.uMaxR.value = Math.max(2, h * 0.013); u.uTexel.value.set(1 / w, 1 / h);
      if (!this.fx) { r.setRenderTarget(this._snapOut); r.render(this.post.scene, this.post.cam); }
      var buf = new Uint8Array(w * h * 4);
      r.readRenderTargetPixels(this._snapOut, 0, 0, w, h, buf);
      r.setRenderTarget(prevRT);
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var g = cv.getContext('2d'), img = g.createImageData(w, h), row = w * 4;
      for (var y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * row, (h - y) * row), y * row);
      g.putImageData(img, 0, 0);
      if (o.overlay) {
        var ovl = {}; var sov = shot.overlay || {};
        OVL_KEYS.forEach(function (k) { ovl[k] = k === 'enabled' ? (sov.enabled === false ? 0 : 1) : (sov[k] ? 1 : 0); });
        var fsU = 34;
        var prims = this._overlayPrims(st, cam, ovl, fsU, Array.isArray(sov.frames) ? sov.frames : null);
        primsToCanvas(g, prims, w / OV_W, h / OV_H);
      }
      if (o.labels && shot.label && shot.label.title) {
        var fs = Math.round(h * 0.05);
        g.font = '600 ' + fs + 'px Bahnschrift, "Arial Narrow", "Segoe UI", sans-serif';
        g.lineWidth = fs * 0.18; g.strokeStyle = 'rgba(0,0,0,.8)'; g.fillStyle = '#f3efe6';
        g.strokeText(shot.label.title, fs * 0.5, fs * 1.3); g.fillText(shot.label.title, fs * 0.5, fs * 1.3);
      }
      var url = cv.toDataURL('image/png');
      // tilbake til det som vises (skyggekartet må tegnes på nytt for det levende bildet)
      if (saveLive) this._applyState(saveLive, this._figTime(), false, 0);
      this._shadowForce = true;
      this.dirty = true; this._kick();
      return url;
    } catch (e) {
      warn('snapshot feilet: ' + e.message);
      try { this.renderer.setRenderTarget(null); } catch (e2) { /* */ }
      if (this.live) { try { this._applyState(this.live, this._figTime(), false, 0); } catch (e3) { /* */ } }
      this._shadowForce = true;
      return '';
    }
  };
  SP.renderShotToDataURL = function (shotId, o) { return this.snapshot(shotId, o); };

  /* ---------- opprydding ---------- */
  SP.dispose = function () {
    if (this.disposed) return;
    this.disposed = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    clearTimeout(this._labT);
    if (this.trans) { var r = this.trans.resolve; this.trans = null; r(); }
    if (this.ro) this.ro.disconnect();
    window.removeEventListener('resize', this._onWinResize);
    document.removeEventListener('visibilitychange', this._onVis);
    window.removeEventListener('pointermove', this._pm);
    window.removeEventListener('pointerup', this._pu);
    window.removeEventListener('pointercancel', this._pu);
    var cv = this.renderer.domElement;
    cv.removeEventListener('pointerdown', this._pd);
    cv.removeEventListener('wheel', this._wh);
    cv.removeEventListener('webglcontextlost', this._onLost);
    cv.removeEventListener('webglcontextrestored', this._onRestored);
    if (this.el.parentNode) this.el.parentNode.removeChild(this.el);
    this.listeners = {};
    // lukkes scenen midt i en bakgrunnskompilering, må programmene leve til den er ferdig (compileAsync spør dem om status)
    var self = this, free = function () { self._free(); };
    if (this._warmP) this._warmP.then(free, free); else free();
  };
  SP._free = function () {
    try { if (this.W && typeof this.W.dispose === 'function') this.W.dispose(); } catch (e) { /* */ }
    var figs = this.fig || {};
    ['A', 'B'].forEach(function (k) { try { if (figs[k] && typeof figs[k].dispose === 'function') figs[k].dispose(); } catch (e) { /* */ } });
    var B = this.B;
    B.geos.forEach(function (g) { try { g.dispose(); } catch (e) { /* */ } });
    B.mats.forEach(function (m) { try { if (m.map) m.map.dispose(); m.dispose(); } catch (e) { /* */ } });
    this.scene.traverse(function (o) { if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose(); });
    try { this.look.dispose(); } catch (e) { /* */ }
    if (this.rt) { this.rt.depthTexture && this.rt.depthTexture.dispose(); this.rt.dispose(); }
    if (this._snapRT) { this._snapRT.depthTexture.dispose(); this._snapRT.dispose(); this._snapOut.dispose(); }
    this.post.mat.dispose(); this.post.quad.geometry.dispose();
    try { this.renderer.dispose(); this.renderer.forceContextLoss(); } catch (e) { /* */ }
  };

  /* =====================================================================
   * 9. Modul
   * ===================================================================== */
  /* Kvalitet: ?kvalitet=lav|middels|hoy i adressen tvinger et nivå. Ellers 'auto': en instans som
     måler for lang bildetid, skalerer selv ned (høy → middels → lav), og nye instanser starter på
     nivået den kom til (Q.level). */
  var Q = { forced: null, level: null };
  try {
    var qm = /(?:^|[?&])kvalitet=([^&#]*)/.exec(location.search);
    if (qm) Q.forced = normLevel(decodeURIComponent(qm[1]));
  } catch (e) { /* */ }
  function initStage(containerEl, options) {
    if (!containerEl || !containerEl.appendChild) { warn('initStage: mangler container'); return null; }
    if (!isSupported()) { warn('WebGL eller THREE er ikke tilgjengelig – 3D-visningen startes ikke'); return null; }
    if (!window.Film || !Film.shots) warn('Film.shots mangler – scenen kan ikke vise shotter');
    try {
      var op = Object.assign({}, options || {});
      if (Q.forced) op.quality = Q.forced;
      else if (!normLevel(op.quality) && Q.level) { op.quality = 'auto'; op._startLevel = Q.level; }
      var s = new Stage(containerEl, op);
      return makeApi(s);
    } catch (e) {
      warn('3D-visningen kunne ikke startes: ' + (e && e.message));
      return null;
    }
  }

  function makeApi(s) {
    return {
      goTo: function (id, o) { try { return s.goTo(id, o); } catch (e) { warn('goTo feilet: ' + e.message); return Promise.resolve(); } },
      cut: function (id, o) { try { s.cut(id, o); } catch (e) { warn('cut feilet: ' + e.message); } },
      getShot: function () { return s.getShot(); },
      setView: function (v) { s.setView(v); },
      getView: function () { return s.getView(); },
      setOverlay: function (p) { s.setOverlay(p); },
      setLabels: function (b) { s.setLabels(b); },
      setUI: function (u) { s.setUI(u); },
      setInteractive: function (b) { s.setInteractive(b); },
      setActive: function (b) { s.setActive(b); },
      replayMove: function () { s.replayMove(); },
      pauseMove: function (b) { s.pauseMove(b); },
      snapshot: function (id, o) { return s.snapshot(id, o); },
      renderShotToDataURL: function (id, o) { return s.snapshot(id, o); },
      resize: function () { s._w = -1; s.resize(); },
      on: function (t, f) { s.on(t, f); return this; },
      off: function (t, f) { s.off(t, f); return this; },
      dispose: function () { s.dispose(); },
      get el() { return s.el; },
      _impl: s
    };
  }

  Film.stage3d = { isSupported: isSupported, initStage: initStage, quality: function () { return Q.forced || Q.level || 'auto'; } };
})();
