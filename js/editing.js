/* =========================================================================
   js/editing.js – klippespilleren (Film.editing)
   Eier: editing. Kontrakt: PLAN.md §4.8 (API), §2.11 (sekvenser), §4.5 (verden).
   Klassisk skript, ingen ES-moduler, ingen nettverk. Rent bibliotek:
   ingenting skjer før initEditing()/mount() kalles.
   ========================================================================= */
window.Film = window.Film || {};
(function () {
  'use strict';

  var Film = window.Film;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];

  function warn() {
    try {
      var a = Array.prototype.slice.call(arguments);
      a.unshift('[Film] editing:');
      console.warn.apply(console, a);
    } catch (e) { /* ingen konsoll */ }
  }

  /* ---------------------------------------------------------------------
     Små verktøy
     --------------------------------------------------------------------- */
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) {
    if (Array.isArray(v)) return v.map(clone);
    if (isObj(v)) { var o = {}; for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) o[k] = clone(v[k]); return o; }
    return v;
  }
  function deepMerge(base, over) {           // arrays erstattes, objekter flettes
    var out = isObj(base) ? clone(base) : {};
    if (!isObj(over)) return out;
    for (var k in over) {
      if (!Object.prototype.hasOwnProperty.call(over, k)) continue;
      var v = over[k];
      if (isObj(v) && isObj(out[k])) out[k] = deepMerge(out[k], v);
      else out[k] = clone(v);
    }
    return out;
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerp3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function dist(a, b) { var dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2]; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
  function fmt(n, d) { return (Math.round(n * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace('.', ','); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function isFormField(t) {
    if (!t || t.nodeType !== 1) return false;
    var tag = t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (t.isContentEditable) return true;
    return !!(t.closest && t.closest('[contenteditable]:not([contenteditable="false"])'));
  }

  /* ---------------------------------------------------------------------
     Shotter (prefiks ed-). Skjema: PLAN §4.6.2. Verden: §4.5.
     Alle er fullstendige tilstander etter oppløsning (defaults ← extends ← shot).
     --------------------------------------------------------------------- */
  function cam(pos, target, focal, extra) {
    return deepMerge({
      pos: pos, target: target, focal: focal, roll: 0, rig: 'stativ', handheld: 0,
      dof: { focus: Math.round(dist(pos, target) * 100) / 100, blur: 0 }
    }, extra || {});
  }
  var LIGHT_OFF = { key: { on: false }, fill: { on: false }, back: { on: false }, showRig: false, ambient: null };
  function light(env) { return deepMerge(LIGHT_OFF, { env: env }); }

  // Faste kameraposisjoner for dialogen (PLAN §4.8.3)
  var K1 = cam([-6, 1.4, 7], [-6, 1.1, 2], 35);
  // K2/K3/K3x står ca. 25° ut fra aksen med litt vid optikk (40 mm): ansiktene ses i tydelig
  // trekvart profil, slik at blikkretningen synlig snur når kameraet krysser aksen (K3 → K3x),
  // og skulderen i forgrunnen ligger fortsatt i bildekanten.
  var K2 = cam([-3.7, 1.45, 3.45], [-6.8, 1.2, 2.0], 40);
  var K3 = cam([-8.3, 1.45, 3.45], [-5.2, 1.3, 2.0], 40);
  var K3X = cam([-8.3, 1.45, 0.55], [-5.2, 1.3, 2.0], 40);
  // nærbildene (AD r2 pkt. 14): øyelinja på ca. 41–44 % av bildehøyden og 5–7 % luft over håret/lua, samme skala for begge
  var K2N = cam([-5.198, 1.291, 2.629], [-6.8, 1.187, 2], 85);   // nær Ada, samme side
  var K3N = cam([-7.017, 1.388, 2.713], [-5.2, 1.3, 2], 85);   // nær Bo, samme side (lua og dusken får plass)
  var CLOCK = [0, 3.4, -8.9];

  // Felles bevegelser (gjenbrukes av flere shotter, så `at` gir kontinuitet over klipp)
  var MOVE_KONT = {
    duration: 6, loop: 'none', ease: 'linear', dollyZoom: false, follow: null,
    actors: { A: [
      { t: 0, pos: [-6, 0, -8.3], rotY: 90, pose: 'gaa' },
      // armen løftes jevnt mot døra gjennom hele nærbildet (4,5–6 s): blandes gå → peke (rota er uendret)
      { t: 0.75, pose: 'gaa' },
      { t: 0.85, pos: [-1, 0, -8.3], rotY: 90 },
      { t: 0.97, pose: 'peke' },
      { t: 1, pos: [-1, 0, -8.3], rotY: 90, pose: 'peke' }
    ] }
  };
  var RUN_PAR = {                     // parallell: Ada løper gjennom alléen mot kafeen
    duration: 15.4, loop: 'none', ease: 'linear', dollyZoom: false, follow: null,
    actors: { A: [
      { t: 0, pos: [36, 0, 0], rotY: -90, pose: 'lope' },
      { t: 0.92, pos: [-3.6, 0, 0.9], rotY: -90, pose: 'lope' },
      { t: 1, pos: [-4.3, 0, 1.3], rotY: -52, pose: 'gaa' }
    ] }
  };
  function runToDoor(duration) {      // rytme: samme løp, ulik lengde
    return {
      duration: duration, loop: 'none', ease: 'linear', dollyZoom: false, follow: null,
      actors: { A: [
        { t: 0, pos: [12, 0, 5], rotY: -102.5, pose: 'lope' },
        { t: 0.42, pos: [3, 0, 3], rotY: -102.5, pose: 'lope' },
        { t: 0.45, pos: [2.8, 0, 2.3], rotY: -165, pose: 'lope' },
        { t: 0.95, pos: [0, 0, -8.4], rotY: 180, pose: 'lope' },
        { t: 1, pos: [0, 0, -8.4], rotY: 180, pose: 'staa' }
      ] }
    };
  }
  var RUN_RA = runToDoor(12);
  var RUN_RB = runToDoor(9);
  function withFollow(move, who) { var m = clone(move); m.follow = who || 'A'; return m; }
  function runSegment(from, to, rotY, dur) {
    return { duration: dur || 2, loop: 'none', ease: 'linear', follow: 'A',
      actors: { A: [{ t: 0, pos: from, rotY: rotY, pose: 'lope' }, { t: 1, pos: to, rotY: rotY, pose: 'lope' }] } };
  }

  var SHOTS = [];
  function S(id, ext, patch) { var s = deepMerge({ id: id }, patch || {}); if (ext) s.extends = ext; SHOTS.push(s); return s; }

  // --- grunnoppsett ---------------------------------------------------
  S('ed-base', null, {
    label: null, view: 'camera',
    camera: cam([0, 1.5, 6], [0, 1.2, 0], 35),
    actors: {
      A: { pos: [0, 0, 0], rotY: 0, pose: 'staa', mood: 'noytral', look: 'kamera', hold: null, visible: true, hideInCamera: false, speaking: false },
      B: { pos: [-5.2, 0, 2], rotY: -90, pose: 'sitte', mood: 'noytral', look: 'A', hold: null, visible: true, hideInCamera: false, speaking: false }
    },
    props: { klokke: { time: '11:58' } },
    light: light('dag'),
    overlay: { enabled: false },
    move: null,
    transition: { duration: null, ease: 'inOut' }
  });
  S('ed-kafe', 'ed-base', {
    camera: K1,
    actors: {
      A: { pos: [-6.8, 0, 2], rotY: 90, pose: 'sitte', look: 'B' },
      B: { pos: [-5.2, 0, 2], rotY: -90, pose: 'sitte', look: 'A' }
    }
  });

  // --- kontinuerlig-vs-klipp ------------------------------------------
  S('ed-kvk-kjoring', 'ed-base', {
    camera: cam([0, 1.5, 6.4], [0, 0.95, 0], 50, { rig: 'dolly' }),
    move: { duration: 6, loop: 'none', ease: 'inOut', dollyZoom: false, follow: null,
      camera: [{ t: 0, pos: [0, 1.5, 6.4], target: [0, 0.95, 0] }, { t: 1, pos: [0, 1.56, 1.15], target: [0, 1.5, 0] }] }
  });
  S('ed-kvk-total', 'ed-base', { camera: cam([0, 1.5, 6.4], [0, 0.95, 0], 50) });
  S('ed-kvk-halvnaer', 'ed-base', { camera: cam([0, 1.45, 2.3], [0, 1.3, 0], 50) });
  S('ed-kvk-naer', 'ed-base', { camera: cam([0, 1.58, 1.3], [0, 1.54, 0], 50) });

  // --- kontinuitet ----------------------------------------------------
  var NO_B = { visible: false };
  var KONT_A = { pos: [-6, 0, -8.3], rotY: 90, pose: 'gaa', look: null };
  S('ed-kont-total', 'ed-base', { camera: cam([-2.5, 1.7, -1.5], [-3.5, 1.0, -8.3], 28), actors: { A: KONT_A, B: NO_B }, move: MOVE_KONT });
  S('ed-kont-halvnaer', 'ed-base', { camera: cam([-2.6, 1.3, -5.6], [-3.2, 1.2, -8.3], 50), actors: { A: KONT_A, B: NO_B }, move: withFollow(MOVE_KONT) });
  // Nærbilde av hånden (AD r2 pkt. 1): kameraet står fast foran døra og panorerer med hånden gjennom hele
  // klippet (4,5–6 s), fra armen i siste skritt (ca. [-1,7; 0,82]) til pekehånden ved døråpningen ([-0,43; 1,29]).
  var MOVE_KONT_HAND = clone(MOVE_KONT);
  MOVE_KONT_HAND.camera = (function () {
    var ks = [], h0 = [-1.42, 0.93, -8.06], h1 = [-0.6, 1.2, -8.14];
    for (var i = 0; i <= 12; i++) {
      var e = 0.74 + 0.26 * i / 12, u = Math.min(1, (e - 0.74) / 0.22), s = u * u * (3 - 2 * u);
      ks.push({ t: e, target: [h0[0] + (h1[0] - h0[0]) * s, h0[1] + (h1[1] - h0[1]) * s, h0[2] + (h1[2] - h0[2]) * s] });
    }
    ks.unshift({ t: 0, target: h0.slice() });
    return ks;
  })();
  S('ed-kont-hand', 'ed-base', { camera: cam([-0.82, 1.22, -6.78], [-0.6, 1.2, -8.14], 45), actors: { A: KONT_A, B: NO_B }, move: MOVE_KONT_HAND });
  S('ed-kont-brudd', 'ed-base', {
    camera: cam([-2.6, 1.3, -5.6], [-5.6, 1.2, -8.3], 50),
    actors: { A: { pos: [-5.6, 0, -8.3], rotY: -90, pose: 'gaa', look: null }, B: NO_B },
    move: { duration: 2, loop: 'none', ease: 'linear', follow: 'A',
      actors: { A: [{ t: 0, pos: [-5.6, 0, -8.3], rotY: -90, pose: 'gaa' }, { t: 1, pos: [-7.3, 0, -8.3], rotY: -90, pose: 'gaa' }] } }
  });

  // --- 180-gradersregelen ---------------------------------------------
  S('ed-akse-k1', 'ed-kafe', { camera: K1 });
  S('ed-akse-k2', 'ed-kafe', { camera: K2 });
  S('ed-akse-k3', 'ed-kafe', { camera: K3 });
  S('ed-akse-k3x', 'ed-kafe', { camera: K3X });
  (function () {                      // sammenhengende kjøring i bue rundt Bo, bak Ada og over aksen (K3 → K3x)
    var c = [K3.target[0], K3.target[2]];
    var d0 = [K3.pos[0] - c[0], K3.pos[2] - c[1]], d1 = [K3X.pos[0] - c[0], K3X.pos[2] - c[1]];
    var r0 = Math.sqrt(d0[0] * d0[0] + d0[1] * d0[1]), r1 = Math.sqrt(d1[0] * d1[0] + d1[1] * d1[1]);
    var a0 = Math.atan2(d0[1], d0[0]), a1 = Math.atan2(d1[1], d1[0]);
    if (a1 < a0) a1 += Math.PI * 2;
    var keys = [];
    for (var i = 0; i <= 6; i++) {
      var a = lerp(a0, a1, i / 6), r = lerp(r0, r1, i / 6);
      keys.push({ t: i / 6, pos: [c[0] + r * Math.cos(a), K3.pos[1], c[1] + r * Math.sin(a)].map(function (v) { return Math.round(v * 100) / 100; }), target: K3.target.slice() });
    }
    S('ed-akse-kryss', 'ed-kafe', {
      camera: cam(K3.pos, K3.target, 40, { rig: 'dolly' }),
      move: { duration: 3, loop: 'none', ease: 'inOut', follow: null, camera: keys }
    });
  })();

  // --- skudd og motskudd ----------------------------------------------
  S('ed-sms-to', 'ed-kafe', { camera: K1, actors: { A: { speaking: true } } });
  S('ed-sms-ada', 'ed-kafe', { camera: K2, actors: { A: { speaking: true } } });
  S('ed-sms-bo', 'ed-kafe', { camera: K3, actors: { B: { speaking: true } } });
  S('ed-sms-ada-naer', 'ed-kafe', { camera: K2N, actors: { B: { speaking: true } } });
  S('ed-sms-bo-naer', 'ed-kafe', { camera: K3N, actors: { B: { speaking: true } } });
  S('ed-sms-ada-trist', 'ed-kafe', { camera: K2N, actors: { A: { mood: 'trist' } } });

  // --- blikkretning (eyeline match) -----------------------------------
  var BLIKK_A = { pos: [-3, 0, -5], rotY: 142, pose: 'staa', look: CLOCK };
  var BLIKK_FEIL = { pos: [-3, 0, -5], rotY: 60, pose: 'staa', look: [-2.3, 0.3, -3.7] };   // ned mot venstre i bildet, ansiktet synlig
  S('ed-blikk-ada', 'ed-base', { camera: cam([-0.75, 1.45, -4.56], [-3, 1.45, -5], 50), actors: { A: BLIKK_A, B: NO_B } });
  S('ed-blikk-klokke', 'ed-base', { camera: cam([-2.7, 1.6, -5.3], CLOCK, 85), actors: { A: deepMerge(BLIKK_A, { hideInCamera: true }), B: NO_B }, props: { klokke: { time: '11:58' } } });
  S('ed-blikk-redd', 'ed-base', { camera: cam([-1.75, 1.57, -4.76], [-3, 1.6, -5], 70), actors: { A: deepMerge(BLIKK_A, { mood: 'redd' }), B: NO_B } });
  S('ed-blikk-feil-ada', 'ed-base', { camera: cam([-0.75, 1.45, -4.56], [-3, 1.45, -5], 50), actors: { A: BLIKK_FEIL, B: NO_B } });
  S('ed-blikk-feil-redd', 'ed-base', { camera: cam([-1.75, 1.57, -4.76], [-3, 1.6, -5], 70), actors: { A: deepMerge(BLIKK_FEIL, { mood: 'redd' }), B: NO_B } });

  // --- innklipp og utklipp --------------------------------------------
  var BREV = [-5.8, 0.76, 1.9];
  S('ed-inn-to', 'ed-kafe', { camera: K1, props: { brev: { visible: true } }, actors: { A: { look: BREV } } });
  S('ed-inn-brev', 'ed-inn-to', { camera: cam([-5.6, 1.25, 2.35], BREV, 50) });
  S('ed-inn-ada', 'ed-inn-to', { camera: cam([-5.4, 1.345, 2.55], [-6.8, 1.305, 2], 80) });   // K2N litt opp og videre: luft over håret
  S('ed-inn-klokke', 'ed-inn-to', { camera: cam([-3.5, 1.5, -1], CLOCK, 100), props: { klokke: { time: '12:05' } } });

  // --- Kulesjov -------------------------------------------------------
  // Ada-bildet er ÉN shot som brukes i alle tre variantene → piksel-identisk.
  S('ed-kul-ada', 'ed-base', {
    camera: cam([0, 1.59, 1.813], [0, 1.545, 0], 85),   // øyelinja ca. 42 %, luft over håret (AD r2 pkt. 14)
    actors: { A: { pos: [0, 0, 0], rotY: 0, pose: 'staa', mood: 'noytral', look: [0, 1.3, 1.5] }, B: { visible: false } },
    props: { sokkel: { visible: false }, suppe: { visible: false }, bamse: { visible: false }, gravlys: { visible: false } }
  });
  ['suppe', 'bamse', 'gravlys'].forEach(function (p) {
    var props = { sokkel: { visible: true }, suppe: { visible: false }, bamse: { visible: false }, gravlys: { visible: false } };
    props[p] = { visible: true };
    S('ed-kul-' + p, 'ed-base', {
      camera: cam([0, 1.25, 1.2], [0, 0.85, 0], 50),
      actors: { A: { visible: false }, B: { visible: false } },
      props: props
    });
  });

  // --- parallellklipping ----------------------------------------------
  var PAR_A = { pos: [36, 0, 0], rotY: -90, pose: 'lope', look: null };
  S('ed-par-a1', 'ed-base', { camera: cam([28, 1.5, 6], [33, 1.0, 0], 28), actors: { A: PAR_A }, move: withFollow(RUN_PAR) });
  S('ed-par-a2', 'ed-base', { camera: cam([12, 1.3, 0.4], [22, 1.2, 0], 85), actors: { A: PAR_A }, move: withFollow(RUN_PAR) });
  // a3–a5: A-linja kommer nærmere for hvert klipp (total → halvtotal → halvnær), alltid fra
  // samme side (+z), så Ada løper samme vei i bildet (mot venstre). a3 står slik at sikten
  // går mellom lyktestolpene i alléen.
  S('ed-par-a3', 'ed-base', { camera: cam([6.45, 1.4, 6.5], [10.8, 1.0, 0.7], 28), actors: { A: PAR_A }, move: withFollow(RUN_PAR) });
  S('ed-par-a4', 'ed-base', { camera: cam([1.0, 1.35, 4.1], [2.4, 1.0, 0.8], 50), actors: { A: PAR_A }, move: withFollow(RUN_PAR), props: { krukke: { visible: false } } });
  S('ed-par-a5', 'ed-base', { camera: cam([-4.6, 1.45, 2.7], [-3.2, 1.3, 0.9], 50), actors: { A: PAR_A }, move: withFollow(RUN_PAR), props: { krukke: { visible: false } } });
  // B-linja: Bo venter. Ada løper samtidig et annet sted (samme bevegelse), utenfor bildet.
  S('ed-par-b1', 'ed-base', { camera: cam([-6, 1.4, 7], [-5.6, 1.0, 2], 35), actors: { A: PAR_A }, move: RUN_PAR, props: { klokke: { time: '11:56' } } });
  S('ed-par-b2', 'ed-base', { camera: cam([-3, 1.6, -2], CLOCK, 85), actors: { A: PAR_A }, move: RUN_PAR, props: { klokke: { time: '11:57' } } });
  // b3/b5: Bo i trekvart profil, sett forfra skrått, med blikket opp mot klokka
  var PAR_BO_CAM = cam([-3.7, 1.35, 0.4], [-5.2, 1.25, 2.0], 50);
  S('ed-par-b3', 'ed-base', { camera: PAR_BO_CAM, actors: { A: PAR_A, B: { look: CLOCK } }, move: RUN_PAR, props: { klokke: { time: '11:58' } } });
  S('ed-par-b4', 'ed-base', { camera: cam([-3, 1.6, -2], CLOCK, 135), actors: { A: PAR_A }, move: RUN_PAR, props: { klokke: { time: '11:59' } } });
  // b5: kameraet står på klokkesida av Bo, unna banen der Ada kommer løpende inn (ellers fyller hun bildet)
  S('ed-par-b5', 'ed-base', { camera: cam([-4.3, 1.40, 0.35], [-5.2, 1.36, 2.0], 85), actors: { A: PAR_A, B: { look: CLOCK, mood: 'redd' } }, move: RUN_PAR, props: { klokke: { time: '11:59' } } });
  S('ed-par-framme', 'ed-base', {
    camera: cam([-3.2, 1.5, 7], [-4.8, 1.1, 1.6], 35),
    actors: { A: { pos: [-4.3, 0, 1.3], rotY: -52, pose: 'staa', mood: 'glad', look: 'B' }, B: { mood: 'glad', look: 'A' } },
    props: { klokke: { time: '12:00' } }
  });

  // --- matchklipp -----------------------------------------------------
  // Ballen har diameter 0,22 m (r 0,11). Månen (d 5 m i [0,14,-40], sett fra [0,8,4] med 65 mm) fyller ca. 36 %
  // av bildehøyden; ballen gjør det samme med 85 mm på ca. 2,55 m avstand.
  S('ed-match-ball', 'ed-base', {
    camera: cam([0, 1.3, 2.85], [0, 1.3, 0.3], 85),
    // ingen `hold` her: ballen står fast midt i bildet (hold kunne flyttet den til hånden)
    // Ada holder ballen med begge hender (pose «holde»: hendene ved ballens sider) – AD r1 pkt. 11
    actors: { A: { hold: null, pose: 'holde', look: [0, 1.3, 0.3] }, B: { visible: false } },
    props: { ball: { visible: true, pos: [0, 1.3, 0.3] } },
    light: light('skumring')
  });
  S('ed-match-maane', 'ed-base', {
    camera: cam([0, 8, 4], [0, 14, -40], 65),
    actors: { B: { visible: false } }, props: { maane: { visible: true } }, light: light('natt')
  });
  S('ed-match-maane-liten', 'ed-base', {
    camera: cam([4, 3, 12], [7.34, 2.83, 2.57], 28),
    actors: { A: { visible: false }, B: { visible: false } }, props: { maane: { visible: true } }, light: light('natt')
  });

  // --- jump cut / 30-gradersregelen -----------------------------------
  var JUMP_FRONT = cam([0, 1.45, 2.2], [0, 1.35, 0], 50);
  var JUMP_SIDE = cam([0.84, 1.61, 1.0], [0, 1.57, 0], 70);   // 40° til siden, nærbilde
  var JUMP_STATES = [
    { pos: [0, 0, 0], rotY: 0, mood: 'noytral', look: 'kamera', pose: 'staa' },
    { pos: [0.12, 0, 0.05], rotY: -8, mood: 'glad', look: [1, 1.6, 2], pose: 'staa' },
    { pos: [-0.1, 0, -0.05], rotY: 10, mood: 'noytral', look: 'kamera', pose: 'peke' },
    { pos: [0.05, 0, 0.08], rotY: 4, mood: 'glad', look: 'kamera', pose: 'staa' },
    { pos: [-0.14, 0, 0], rotY: -12, mood: 'noytral', look: [-1, 1.5, 2], pose: 'peke' },
    { pos: [0.08, 0, 0.03], rotY: 0, mood: 'glad', look: 'kamera', pose: 'staa' }
  ];
  JUMP_STATES.forEach(function (a, i) {
    S('ed-jump-' + (i + 1), 'ed-base', { camera: JUMP_FRONT, actors: { A: a, B: { visible: false } } });
    if (i % 2 === 1) S('ed-jump-' + (i + 1) + 's', 'ed-jump-' + (i + 1), { camera: JUMP_SIDE });
  });

  // --- montasje -------------------------------------------------------
  S('ed-mont-1', 'ed-base', { camera: cam([16, 1.4, 5], [22, 1.0, 0], 28), actors: { A: { pos: [24, 0, 0], rotY: -90, pose: 'lope', look: null }, B: { visible: false } }, move: runSegment([24, 0, 0], [19, 0, 0], -90, 2) });
  S('ed-mont-2', 'ed-base', { camera: cam([-1, 1.0, -3.8], [-2, 0.8, -6.6], 35), actors: { A: { pos: [-2, 0, -6.6], rotY: 20, pose: 'huke', look: null }, B: { visible: false } } });
  S('ed-mont-3', 'ed-base', { camera: cam([0.6, 1.3, 2.0], [0, 1.2, 0], 50), actors: { A: { pose: 'staa', hold: 'ball', look: [0, 1.3, 0.4] }, B: { visible: false } } });
  S('ed-mont-4', 'ed-base', { camera: cam([1.5, 0.4, -0.5], [3, 1.0, -2], 24), actors: { A: { pos: [5, 0, -2], rotY: -90, pose: 'lope', look: null }, B: { visible: false } }, move: runSegment([5, 0, -2], [0, 0, -2], -90, 2), light: light('skumring') });
  S('ed-mont-5', 'ed-base', { camera: cam([12.91, 1.62, 2.25], [12, 1.58, 1], 70), actors: { A: { pos: [12, 0, 1], rotY: 30, pose: 'staa', mood: 'trist', look: null }, B: { visible: false } }, light: light('skumring') });
  S('ed-mont-6', 'ed-base', { camera: cam([6, 1.2, -5], [4, 0.8, -8.2], 35), actors: { A: { pos: [4, 0, -8.2], rotY: 30, pose: 'huke', look: null }, B: { visible: false } }, light: light('natt') });
  S('ed-mont-7', 'ed-base', { camera: cam([4, 0.8, 0.6], [12, 1.0, 0], 50), actors: { A: { pos: [14, 0, 0], rotY: -90, pose: 'lope', look: null }, B: { visible: false } }, move: runSegment([14, 0, 0], [9, 0, 0], -90, 2), light: light('natt') });
  S('ed-mont-glad', 'ed-base', { camera: cam([0, 1.45, 2.3], [0, 1.3, 0], 50), actors: { A: { mood: 'glad', look: 'kamera' }, B: { visible: false } }, light: light('dag') });

  // --- rytme ----------------------------------------------------------
  var RY_A = { pos: [12, 0, 5], rotY: -102.5, pose: 'lope', look: null };
  S('ed-ry-a1', 'ed-base', { camera: cam([10, 1.6, -4], [12, 1.0, 5], 24), actors: { A: RY_A, B: { visible: false } }, move: withFollow(RUN_RA) });
  S('ed-ry-a2', 'ed-base', { camera: cam([-3.5, 1.4, 1.0], [4.8, 1.0, 3.4], 35), actors: { A: RY_A, B: { visible: false } }, move: withFollow(RUN_RA) });
  S('ed-ry-a3', 'ed-base', { camera: cam([2.2, 1.5, -5.0], [1.6, 1.0, -2.3], 35), actors: { A: RY_A, B: { visible: false } }, move: withFollow(RUN_RA) });
  var RY_B_CAMS = [
    [[14, 0.4, 8], 24], [[8, 1.5, 1], 85], [[6, 1.7, 8], 35], [[4, 0.3, 0.5], 24],
    [[-2, 1.5, 3], 50], [[5, 3.5, -2], 35], [[-3, 1.4, 0], 85], [[1.6, 0.5, -3], 28],
    [[1.5, 1.6, -6.2], 50], [[-2, 2.5, -4], 35], [[2.4, 1.5, -7.3], 85], [[0.8, 1.6, -4.5], 35]
  ];
  RY_B_CAMS.forEach(function (c, i) {
    S('ed-ry-b' + (i + 1), 'ed-base', { camera: cam(c[0], [3, 1.0, 1], c[1]), actors: { A: RY_A, B: { visible: false } }, move: withFollow(RUN_RB) });
  });

  // --- overganger -----------------------------------------------------
  S('ed-ov-ada', 'ed-base', { camera: cam([0, 1.5, 6], [0, 1.1, 0], 35), actors: { A: { look: null } }, light: light('dag') });
  S('ed-ov-bo', 'ed-base', { camera: cam([-6, 1.4, 6], [-5.4, 1.0, 2], 35), actors: { A: { visible: false }, B: { look: null } }, light: light('natt') });

  // --- J- og L-klipp --------------------------------------------------
  S('ed-jl-ada-tal', 'ed-kafe', { camera: K2, actors: { A: { speaking: true } } });
  S('ed-jl-ada-lytt', 'ed-kafe', { camera: K2, actors: { B: { speaking: true } } });
  S('ed-jl-bo-tal', 'ed-kafe', { camera: K3, actors: { B: { speaking: true } } });
  S('ed-jl-bo-lytt', 'ed-kafe', { camera: K3, actors: { A: { speaking: true } } });

  var SHOT_MAP = {};
  SHOTS.forEach(function (s) { SHOT_MAP[s.id] = s; });

  /* ---------------------------------------------------------------------
     Demoer (PLAN §2.11 / §4.8.3). Variantnøklene er bindende.
     --------------------------------------------------------------------- */
  function C(shot, dur, label, desc, extra) { return deepMerge({ shot: shot, dur: dur, label: label, desc: desc, transition: 'cut', transDur: 0 }, extra || {}); }
  var DIALOG_AXIS = { from: 'A', to: 'B', ok: [-6, 6] };     // riktig side = sør (z > 2)

  var c_k1 = function (d) { return C('ed-akse-k1', d, 'To-skudd', 'Ada til venstre og Bo til høyre ved kafébordet.', { cam: 'K1' }); };
  var c_k2 = function (d) { return C('ed-akse-k2', d, 'Over Bos skulder', 'Vi ser Ada over Bos skulder. Hun ser mot høyre i bildet.', { cam: 'K2' }); };
  var c_k3 = function (d) { return C('ed-akse-k3', d, 'Over Adas skulder', 'Vi ser Bo over Adas skulder. Han ser mot venstre i bildet.', { cam: 'K3' }); };
  var c_k3x = function (d) { return C('ed-akse-k3x', d, 'Bo fra feil side', 'Kameraet har krysset aksen. Nå ser Bo også mot høyre, og det ser ut som de ser samme vei.', { cam: 'K3x' }); };

  var DEMOS = {
    'kontinuerlig-vs-klipp': {
      id: 'kontinuerlig-vs-klipp', title: 'Et klipp er et valg', topView: false,
      variants: [
        { key: 'a', label: 'Uten klipp', clips: [
          C('ed-kvk-kjoring', 6.0, 'Kjøring: total → nær', 'Kameraet kjører rolig inn fra total til nærbilde av Ada, uten et eneste klipp.')
        ] },
        { key: 'b', label: 'Med klipp', clips: [
          C('ed-kvk-total', 2.0, 'Total', 'Hele Ada og plassen rundt henne.'),
          C('ed-kvk-halvnaer', 2.0, 'Halvnær', 'Ada fra livet og opp.'),
          C('ed-kvk-naer', 2.0, 'Nær', 'Hodet og skuldrene til Ada fyller bildet.')
        ] }
      ]
    },

    'kontinuitet': {
      id: 'kontinuitet', title: 'Usynlig klipping', topView: true,
      variants: [
        { key: 'a', label: 'Flyter', sync: true, clips: [
          C('ed-kont-total', 2.5, 'Total', 'Ada går langs fasaden mot døra, fra venstre mot høyre i bildet.'),
          C('ed-kont-halvnaer', 2.0, 'Halvnær fra siden', 'Klippet kommer midt i skrittet. Hun går fortsatt samme vei og i samme tempo.'),
          C('ed-kont-hand', 1.5, 'Nær: hånden', 'Hånden når døra. Bevegelsen som begynte i forrige bilde, blir gjort ferdig her.')
        ] },
        { key: 'b', label: 'Brudd', sync: true, clips: [
          C('ed-kont-total', 2.5, 'Total', 'Ada går langs fasaden mot døra, fra venstre mot høyre i bildet.'),
          C('ed-kont-brudd', 2.0, 'Halvnær – brudd', 'Plutselig står Ada to meter lenger bak og går motsatt vei i bildet.', { at: 0 }),
          C('ed-kont-hand', 1.5, 'Nær: hånden', 'Hånden når døra. Men hvordan kom hun hit?')
        ] }
      ]
    },

    'akse-180': {
      id: 'akse-180', title: '180-gradersregelen', topView: true, axis: DIALOG_AXIS,
      variants: [
        { key: 'a', label: 'Riktig side', clips: [c_k1(3.0), c_k2(2.5), c_k3(2.5), c_k2(2.0), c_k3(2.0)] },
        { key: 'b', label: 'Bryter aksen', clips: [c_k1(3.0), c_k2(2.5), c_k3x(2.5), c_k2(2.0), c_k3x(2.0)] },
        { key: 'c', label: 'Kryss lovlig', clips: [
          c_k2(2.0),
          C('ed-akse-kryss', 3.0, 'Kjøring over aksen', 'Kameraet kjører i én sammenhengende bevegelse rundt bak Ada og over aksen. Fordi vi er med på turen, skjønner vi at vi skifter side.', { cam: 'Kjøring' }),
          C('ed-akse-k3x', 2.0, 'Ny side', 'Nå vet vi hvor vi er, og det samme bildet kjennes ikke feil lenger.', { cam: 'K3x', legal: true })
        ] }
      ]
    },

    'skudd-motskudd': {
      id: 'skudd-motskudd', title: 'Skudd og motskudd', topView: true, axis: DIALOG_AXIS,
      variants: [
        { key: 'a', label: 'Dialog', clips: [
          C('ed-sms-to', 2.5, 'To-skudd', 'Ada og Bo ved bordet. Ada snakker.', { cam: 'K1' }),
          C('ed-sms-ada', 2.0, 'Halvnær: Ada', 'Ada snakker, sett over Bos skulder.', { cam: 'K2' }),
          C('ed-sms-bo', 2.0, 'Halvnær: Bo', 'Bo svarer, sett over Adas skulder.', { cam: 'K3' }),
          C('ed-sms-ada-naer', 1.5, 'Nær: Ada lytter', 'Bo snakker fortsatt, men vi ser Ada som lytter.', { cam: 'K2 nær' }),
          C('ed-sms-bo-naer', 1.5, 'Nær: Bo', 'Vi er kommet tettere på Bo. Samtalen blir alvorligere.', { cam: 'K3 nær' }),
          C('ed-sms-ada-trist', 2.5, 'Nær: Adas reaksjon', 'Det er stille. Ada blir trist, og det er dette bildet scenen har ledet fram til.', { cam: 'K2 nær' })
        ], audio: [{ who: 'A', start: 0, end: 4.5 }, { who: 'B', start: 4.5, end: 9.5 }] }
      ]
    },

    'eyeline': {
      id: 'eyeline', title: 'Blikket binder bildene sammen', topView: true,
      variants: [
        { key: 'a', label: 'Riktig blikk', clips: [
          C('ed-blikk-ada', 2.0, 'Halvnær: Ada ser opp', 'Ada ser opp mot høyre, ut av bildet.', { cam: 'K1' }),
          C('ed-blikk-klokke', 2.0, 'Klokka', 'Dette er det hun ser på: klokka på fasaden. Den er nesten tolv.', { cam: 'K2' }),
          C('ed-blikk-redd', 1.5, 'Nær: Ada redd', 'Hun blir redd, og vi forstår hvorfor.', { cam: 'K3' })
        ] },
        { key: 'b', label: 'Feil blikk', clips: [
          C('ed-blikk-feil-ada', 2.0, 'Halvnær: Ada ser ned', 'Ada ser ned mot venstre.', { cam: 'K1' }),
          C('ed-blikk-klokke', 2.0, 'Klokka', 'Klokka høyt oppe på fasaden.', { cam: 'K2' }),
          C('ed-blikk-feil-redd', 1.5, 'Nær: Ada redd', 'Hun ser fortsatt ned mot venstre. Klokka henger et helt annet sted.', { cam: 'K3' })
        ] }
      ]
    },

    'innklipp-utklipp': {
      id: 'innklipp-utklipp', title: 'Innklipp og utklipp', topView: false,
      variants: [
        { key: 'a', label: 'Inn- og utklipp', clips: [
          C('ed-inn-to', 2.5, 'To-skudd', 'Ada og Bo ved bordet. Det ligger et brev mellom dem.'),
          C('ed-inn-brev', 1.5, 'Innklipp: brevet', 'Et ultranært bilde av brevet på bordet. Det er en detalj i scenen.', { tag: 'Innklipp' }),
          C('ed-inn-ada', 2.0, 'Nær: Ada', 'Ada ser ned på brevet.'),
          C('ed-inn-klokke', 1.5, 'Utklipp: klokka', 'Klokka på fasaden, som ikke var med i bildet av de to. Vi ser at tiden går.', { tag: 'Utklipp' }),
          C('ed-inn-to', 2.0, 'To-skudd', 'Så er vi tilbake hos de to ved bordet.')
        ] }
      ]
    },

    'kuleshov': {
      id: 'kuleshov', title: 'Kulesjov-effekten', topView: false,
      variants: ['suppe', 'bamse', 'gravlys'].map(function (p, i) {
        var navn = { suppe: 'Suppe', bamse: 'Bamse', gravlys: 'Gravlys' }[p];
        var desc = { suppe: 'En skål med suppe.', bamse: 'En bamse.', gravlys: 'Et gravlys som brenner.' }[p];
        return { key: ['a', 'b', 'c'][i], label: navn, clips: [
          C('ed-kul-ada', 2.0, 'Nær: Ada', 'Adas ansikt, helt uten uttrykk.'),
          C('ed-kul-' + p, 2.0, navn, desc),
          C('ed-kul-ada', 2.0, 'Nær: Ada', 'Nøyaktig det samme bildet av Ada som i starten.')
        ] };
      })
    },

    'finn-feilen': {
      id: 'finn-feilen', title: 'Finn feilen', topView: true, topHidden: true, labels: false, axis: DIALOG_AXIS,
      variants: [
        { key: '1', tag: 'Sekvens 1', label: '', answer: 'Aksebrudd', clips: [
          C('ed-akse-k1', 2.5, 'To-skudd', 'Ada og Bo ved bordet, sett fra siden.', { cam: 'K1' }),
          C('ed-akse-k2', 2.0, 'Over Bos skulder', 'Ada, sett over Bos skulder. Hun ser mot høyre.', { cam: 'K2' }),
          C('ed-akse-k3x', 2.0, 'Over Adas skulder', 'Bo, sett over Adas skulder. Han ser mot høyre.', { cam: 'K3x' })
        ] },
        { key: '2', tag: 'Sekvens 2', label: '', answer: 'Riktig', clips: [
          C('ed-akse-k1', 2.5, 'To-skudd', 'Ada og Bo ved bordet, sett fra siden.', { cam: 'K1' }),
          C('ed-akse-k2', 2.0, 'Over Bos skulder', 'Ada, sett over Bos skulder. Hun ser mot høyre.', { cam: 'K2' }),
          C('ed-akse-k3', 2.0, 'Over Adas skulder', 'Bo, sett over Adas skulder. Han ser mot venstre.', { cam: 'K3' })
        ] },
        { key: '3', tag: 'Sekvens 3', label: '', answer: 'Blikkfeil', noAxis: true, clips: [
          C('ed-blikk-feil-ada', 2.0, 'Halvnær: Ada', 'Ada ser ned mot venstre.', { cam: 'K1' }),
          C('ed-blikk-klokke', 2.0, 'Klokka', 'Klokka høyt oppe på fasaden.', { cam: 'K2' }),
          C('ed-blikk-feil-redd', 1.5, 'Nær: Ada', 'Ada ser redd ut og ser fortsatt ned mot venstre.', { cam: 'K3' })
        ] }
      ]
    },

    'parallell': {
      id: 'parallell', title: 'Parallellklipping', topView: true,
      variants: [
        { key: 'a', label: 'Rekker hun det?', sync: true, clips: [
          C('ed-par-a1', 2.5, 'A: Ada løper', 'Ada løper gjennom alléen, langt unna.', { track: 'A' }),
          C('ed-par-b1', 2.5, 'B: Bo venter', 'Bo sitter alene ved kafébordet. Klokka er 11:56.', { track: 'B' }),
          C('ed-par-a2', 2.0, 'A: Ada forfra', 'Ada løper mot kameraet.', { track: 'A' }),
          C('ed-par-b2', 2.0, 'B: Klokka 11:57', 'Klokka på fasaden.', { track: 'B' }),
          C('ed-par-a3', 1.5, 'A: Lavt kamera', 'Ada løper forbi, filmet lavt.', { track: 'A' }),
          C('ed-par-b3', 1.5, 'B: Bo ser opp', 'Bo ser opp på klokka. 11:58.', { track: 'B' }),
          C('ed-par-a4', 1.0, 'A: Plassen', 'Ada er inne på plassen.', { track: 'A' }),
          C('ed-par-b4', 1.0, 'B: 11:59', 'Klokka, enda tettere på.', { track: 'B' }),
          C('ed-par-a5', 0.7, 'A: Nesten', 'Ada er nesten framme.', { track: 'A' }),
          C('ed-par-b5', 0.7, 'B: Bo', 'Bo er urolig.', { track: 'B' }),
          C('ed-par-framme', 3.0, 'Ada er framme', 'To-skudd: Ada er framme ved bordet. Klokka er tolv.', { at: 0 })
        ] }
      ]
    },

    'matchklipp': {
      id: 'matchklipp', title: 'Matchklipp', topView: false,
      variants: [
        { key: 'a', label: 'Match', clips: [
          C('ed-match-ball', 2.0, 'Ultranær: ballen', 'Ballen i Adas hånd er en rund form midt i bildet.'),
          C('ed-match-maane', 2.5, 'Fullmånen', 'Fullmånen er like stor og på samme plass i bildet som ballen var.')
        ] },
        { key: 'b', label: 'Uten match', clips: [
          C('ed-match-ball', 2.0, 'Ultranær: ballen', 'Ballen i Adas hånd er en rund form midt i bildet.'),
          C('ed-match-maane-liten', 2.5, 'Månen i hjørnet', 'Plassen om natta. Månen er liten, oppe i venstre hjørne.')
        ] }
      ]
    },

    'jumpcut': {
      id: 'jumpcut', title: 'Jump cut', topView: true,
      variants: [
        { key: 'a', label: 'Jump cut', clips: JUMP_STATES.map(function (s, i) {
          return C('ed-jump-' + (i + 1), 0.8, 'Halvnær ' + (i + 1), i === 0 ? 'Ada forfra i et halvnært bilde.' : 'Det er samme bilde, men Ada har flyttet seg litt. Hun ser ut til å hoppe.', { cam: 'Forfra' });
        }) },
        { key: 'b', label: '30-gradersregelen', clips: JUMP_STATES.map(function (s, i) {
          return i % 2 === 1
            ? C('ed-jump-' + (i + 1) + 's', 0.8, 'Nær, 40°', 'Et nærbilde fra 40 grader til siden. Nå oppfatter vi det som et nytt bilde, og hoppet er borte.', { cam: '40°' })
            : C('ed-jump-' + (i + 1), 0.8, 'Halvnær', 'Ada forfra i et halvnært bilde.', { cam: 'Forfra' });
        }) }
      ]
    },

    'montasje': {
      id: 'montasje', title: 'Montasje', topView: false,
      variants: [
        { key: 'a', label: 'Ada øver', clips: [
          C('ed-mont-1', 1.2, 'Løper (dag)', 'Dag: Ada løper i alléen.'),
          C('ed-mont-2', 1.2, 'Knebøy (dag)', 'Dag: Ada tar knebøy ved benken.'),
          C('ed-mont-3', 1.2, 'Ballen (dag)', 'Dag: Ada øver med ballen.'),
          C('ed-mont-4', 1.2, 'Løper (skumring)', 'Skumring: Ada løper forbi gatelykta.'),
          C('ed-mont-5', 1.2, 'Sliten (skumring)', 'Skumring: Ada er sliten.'),
          C('ed-mont-6', 1.2, 'Knebøy (natt)', 'Natt: Ada trener fortsatt.'),
          C('ed-mont-7', 1.2, 'Løper (natt)', 'Natt: Ada løper under lyktene.'),
          C('ed-mont-glad', 2.5, 'Overtoning: Ada glad', 'Bildet glir over i dagslys igjen. Ada er glad, for hun har klart det.', { transition: 'dissolve', transDur: 1.0 })
        ] }
      ]
    },

    'rytme': {
      id: 'rytme', title: 'Rytme og tempo', topView: false,
      variants: [
        { key: 'a', label: 'Rolig', sync: true, clips: [
          C('ed-ry-a1', 4.0, 'Total', 'Ada løper over plassen, filmet på lang avstand.'),
          C('ed-ry-a2', 4.0, 'Halvtotal', 'Ada fra siden. Vi rekker å se omgivelsene.'),
          C('ed-ry-a3', 4.0, 'Mot døra', 'Ada når døra.')
        ] },
        { key: 'b', label: 'Hektisk', sync: true, clips: [0.9, 0.7, 1.0, 0.6, 0.8, 0.5, 0.9, 0.6, 0.7, 0.5, 0.8, 1.0].map(function (d, i) {
          return C('ed-ry-b' + (i + 1), d, String(i + 1), 'Kort innstilling ' + (i + 1) + ' av 12: Ada løper mot døra.');
        }) }
      ]
    },

    'overganger': {
      id: 'overganger', title: 'Overganger', topView: false,
      variants: [
        ['klipp', 'Klipp', 'cut', 0, 'Plutselig er vi et annet sted.'],
        ['overtoning', 'Overtoning', 'dissolve', 1.0, 'Bildene glir over i hverandre, og vi skjønner at det har gått tid.'],
        ['fade', 'Ned- og opptoning', 'fade', 1.2, 'Bildet går via svart, så vi merker at noe er slutt og noe nytt begynner.'],
        ['wipe', 'Wipe', 'wipe', 0.8, 'Det nye bildet skyver det gamle ut av rammen.']
      ].map(function (v) {
        return { key: v[0], label: v[1], clips: [
          C('ed-ov-ada', 3.0, 'Ada på plassen (dag)', 'Ada står på plassen i dagslys.'),
          C('ed-ov-bo', 3.0, v[2] === 'cut' ? 'Bo ved kafeen (natt)' : v[1] + ': Bo (natt)', 'Bo ved kafeen om natta. ' + v[4], { transition: v[2], transDur: v[3] })
        ] };
      })
    },

    'j-l-klipp': {
      id: 'j-l-klipp', title: 'Lyden klipper også', topView: true, axis: DIALOG_AXIS, sound: true,
      variants: [
        { key: 'rett', label: 'Rett klipp', clips: [
          C('ed-jl-ada-tal', 3.0, 'Ada', 'Ada snakker.', { cam: 'K2' }),
          C('ed-jl-bo-tal', 3.0, 'Bo', 'Bo svarer. Lyden og bildet skifter samtidig.', { cam: 'K3' }),
          C('ed-jl-ada-tal', 3.0, 'Ada', 'Ada snakker igjen.', { cam: 'K2' })
        ], audio: [{ who: 'A', start: 0, end: 3 }, { who: 'B', start: 3, end: 6 }, { who: 'A', start: 6, end: 9 }] },
        { key: 'l', label: 'L-klipp', clips: [
          C('ed-jl-ada-tal', 3.0, 'Ada', 'Ada snakker.', { cam: 'K2' }),
          C('ed-jl-bo-tal', 3.0, 'Bo', 'Vi ser Bo, men hører fortsatt Ada et sekund. Så svarer han.', { cam: 'K3', swaps: [{ t: 0, shot: 'ed-jl-bo-lytt' }, { t: 1.0, shot: 'ed-jl-bo-tal' }] }),
          C('ed-jl-ada-tal', 3.0, 'Ada', 'Vi ser Ada mens Bo snakker ferdig. Så tar hun ordet.', { cam: 'K2', swaps: [{ t: 0, shot: 'ed-jl-ada-lytt' }, { t: 1.0, shot: 'ed-jl-ada-tal' }] })
        ], audio: [{ who: 'A', start: 0, end: 4 }, { who: 'B', start: 4, end: 7 }, { who: 'A', start: 7, end: 9 }] },
        { key: 'j', label: 'J-klipp', clips: [
          C('ed-jl-ada-tal', 3.0, 'Ada', 'Ada snakker. Det siste sekundet hører vi Bo før vi ser ham.', { cam: 'K2', swaps: [{ t: 2.0, shot: 'ed-jl-ada-lytt' }] }),
          C('ed-jl-bo-tal', 3.0, 'Bo', 'Bo snakker. Adas stemme kommer før bildet av henne.', { cam: 'K3', swaps: [{ t: 2.0, shot: 'ed-jl-bo-lytt' }] }),
          C('ed-jl-ada-tal', 3.0, 'Ada', 'Ada snakker.', { cam: 'K2' })
        ], audio: [{ who: 'A', start: 0, end: 2 }, { who: 'B', start: 2, end: 5 }, { who: 'A', start: 5, end: 9 }] }
      ]
    }
  };

  /* ---------------------------------------------------------------------
     Oppløsning av shot-data (for plantegning). Film.shots.get når den finnes,
     ellers lokal fletting av egne definisjoner (stage/shots mangler).
     --------------------------------------------------------------------- */
  var LOCAL_DEFAULTS = {
    label: null, view: 'camera',
    camera: cam([0, 1.5, 6], [0, 1.2, 0], 35),
    actors: {
      A: { pos: [0, 0, 0], rotY: 0, pose: 'staa', mood: 'noytral', look: 'kamera', hold: null, visible: true, hideInCamera: false, speaking: false },
      B: { pos: [-5.2, 0, 2], rotY: -90, pose: 'sitte', mood: 'noytral', look: 'A', hold: null, visible: true, hideInCamera: false, speaking: false }
    },
    props: {}, light: light('dag'), overlay: { enabled: false }, move: null
  };
  var resolveCache = {};
  function localResolve(id, depth) {
    var s = SHOT_MAP[id];
    if (!s || depth > 10) return deepMerge(LOCAL_DEFAULTS, {});
    var base = s.extends ? localResolve(s.extends, (depth || 0) + 1) : deepMerge(LOCAL_DEFAULTS, {});
    var own = clone(s); delete own.extends;
    var out = deepMerge(base, own);
    if (s.move === null) out.move = null;
    return out;
  }
  function resolveShot(id) {
    if (resolveCache[id]) return resolveCache[id];
    var r = null;
    try {
      if (Film.shots && typeof Film.shots.get === 'function' && (!Film.shots.has || Film.shots.has(id))) r = Film.shots.get(id);
    } catch (e) { r = null; }
    if (!r || !r.camera) r = localResolve(id, 0);
    resolveCache[id] = r;
    return r;
  }
  function hasMove(id) { var s = resolveShot(id); return !!(s && s.move && s.move.duration > 0); }

  function easeT(u, ease, r) {
    if (ease === 'linear') return u;
    if (ease === 'ramp') { r = r || 0.13; var v = 1 / (1 - r); return u < r ? v * u * u / (2 * r) : u > 1 - r ? 1 - v * (1 - u) * (1 - u) / (2 * r) : v * (u - r / 2); }
    return 0.5 - 0.5 * Math.cos(Math.PI * u);
  }
  function moveU(move, at) {
    var d = move.duration || 1, u = at / d;
    if (move.loop === 'loop') u = u - Math.floor(u);
    else if (move.loop === 'pingpong') { u = u % 2; if (u < 0) u += 2; if (u > 1) u = 2 - u; }
    return easeT(clamp(u, 0, 1), move.ease || 'inOut', move.ramp);
  }
  function sampleKeys(keys, u, field, fallback) {
    var pts = keys.filter(function (k) { return k[field] != null; });
    if (!pts.length) return fallback;
    if (u <= pts[0].t) return pts[0][field];
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      if (u <= b.t) {
        var f = b.t > a.t ? (u - a.t) / (b.t - a.t) : 1;
        if (Array.isArray(a[field])) return lerp3(a[field], b[field], f);
        if (typeof a[field] === 'number') return lerp(a[field], b[field], f);
        return f < 1 ? a[field] : b[field];
      }
    }
    return pts[pts.length - 1][field];
  }
  // Tilstand (kamera + figurer) ved `at` sekunder inn i shotens move – kun for plantegningen.
  function sampleShot(id, at) {
    var s = resolveShot(id);
    var out = { camPos: s.camera.pos, camTarget: s.camera.target, focal: s.camera.focal || 35, actors: {} };
    ['A', 'B'].forEach(function (k) {
      var a = s.actors && s.actors[k];
      if (a) out.actors[k] = { pos: a.pos, rotY: a.rotY || 0, look: a.look, visible: a.visible !== false, speaking: !!a.speaking };
    });
    var m = s.move;
    if (m && m.duration > 0) {
      var u = moveU(m, at || 0);
      if (m.camera && m.camera.length) {
        out.camPos = sampleKeys(m.camera, u, 'pos', out.camPos);
        out.camTarget = sampleKeys(m.camera, u, 'target', out.camTarget);
        out.focal = sampleKeys(m.camera, u, 'focal', out.focal);
      }
      if (m.actors) for (var k in m.actors) if (out.actors[k] && m.actors[k].length) {
        out.actors[k].pos = sampleKeys(m.actors[k], u, 'pos', out.actors[k].pos);
        out.actors[k].rotY = sampleKeys(m.actors[k], u, 'rotY', out.actors[k].rotY);
      }
      if (m.follow && out.actors[m.follow]) {
        var p = out.actors[m.follow].pos;
        out.camTarget = [p[0], s.camera.target[1], p[2]];
      }
    }
    return out;
  }

  /* ---------------------------------------------------------------------
     CSS (én <style>, prefiks ed-, tokener fra §3.1 med reserveverdier)
     --------------------------------------------------------------------- */
  var CSS = [
    '.ed-player{--ed-maxh:70vh;display:flex;flex-direction:column;gap:.55em;width:100%;box-sizing:border-box;font-family:var(--font-body,"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif);font-size:16px;line-height:1.3;color:var(--text,#f3efe6);}',
    'body[data-mode="presentasjon"] .ed-player{font-size:calc(var(--u,1vw)*1.5);--ed-maxh:calc(var(--u,1vw)*27);}',
    '.ed-player *{box-sizing:border-box;}',
    '.ed-player [hidden]{display:none !important;}',
    '.ed-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:.25em 1em;}',
    '.ed-vtitle{font-family:var(--font-display,"Bahnschrift","DIN Alternate","Arial Narrow","Segoe UI",sans-serif);font-size:1.15em;font-weight:600;letter-spacing:.01em;}',
    '.ed-clipinfo{color:var(--muted,#a9a69d);}',
    '.ed-time{font-family:var(--font-mono,"Cascadia Mono",Consolas,"SF Mono",monospace);font-variant-numeric:tabular-nums;color:var(--muted,#a9a69d);white-space:nowrap;}',
    '.ed-main{display:flex;flex-wrap:wrap;gap:.6em;align-items:flex-start;}',
    '.ed-screenwrap{flex:1 1 20em;min-width:0;display:flex;justify-content:center;}',
    '.ed-screen{position:relative;width:min(100%,calc(var(--ed-maxh) * 16 / 9));aspect-ratio:16/9;background:#000;border:1px solid var(--line,#323843);overflow:hidden;}',
    '.ed-stagewrap{position:absolute;inset:0;}',
    '.ed-trans,.ed-black{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none;}',
    '.ed-trans{object-fit:fill;}',
    '.ed-black{background:#000;}',
    '.ed-fallback{position:absolute;inset:0;display:none;flex-direction:column;justify-content:center;gap:.4em;padding:1em 1.4em;background:var(--surface,#16191e);}',
    '.ed-player.ed-nostage .ed-fallback{display:flex;}',
    '.ed-fb-kicker{font-family:var(--font-mono,"Cascadia Mono",Consolas,monospace);color:var(--accent-2,#4fc3f7);}',
    '.ed-fb-title{font-family:var(--font-display,"Bahnschrift","Arial Narrow","Segoe UI",sans-serif);font-size:1.6em;font-weight:600;}',
    '.ed-fb-desc{max-width:40em;}',
    '.ed-fb-note{color:var(--muted,#a9a69d);margin-top:.4em;}',
    '.ed-plan{flex:0 1 19em;min-width:12em;max-width:100%;display:flex;flex-direction:column;gap:.25em;}',
    '.ed-plan[hidden]{display:none;}',
    '.ed-plan-title{font-family:var(--font-display,"Bahnschrift","Arial Narrow","Segoe UI",sans-serif);color:var(--muted,#a9a69d);letter-spacing:.06em;text-transform:uppercase;}',
    '.ed-plan svg{display:block;width:100%;height:auto;max-height:var(--ed-maxh);background:var(--surface,#16191e);border:1px solid var(--line,#323843);}',
    '.ed-tl{display:grid;grid-template-columns:auto 1fr;gap:.2em .5em;align-items:stretch;}',
    '.ed-tl-name{align-self:center;color:var(--muted,#a9a69d);font-family:var(--font-display,"Bahnschrift","Arial Narrow","Segoe UI",sans-serif);}',
    '.ed-tl-name:empty{display:none;}',
    '.ed-tl-track{position:relative;height:2.3em;background:var(--surface-2,#20242b);border:1px solid var(--line,#323843);background-image:repeating-linear-gradient(90deg,transparent 0,transparent calc(var(--ed-sec) - 1px),rgba(255,255,255,.07) calc(var(--ed-sec) - 1px),rgba(255,255,255,.07) var(--ed-sec));}',
    '.ed-tl-single .ed-tl-name{display:none;}',
    '.ed-tl-single{grid-template-columns:1fr;}',
    '.ed-blk{position:absolute;top:0;bottom:0;display:flex;align-items:center;padding:0 .35em;overflow:hidden;white-space:nowrap;text-overflow:clip;border:0;border-right:2px solid var(--bg,#0c0e11);background:var(--surface,#16191e);color:var(--text,#f3efe6);font:inherit;text-align:left;cursor:pointer;}',
    '.ed-blk:hover{background:#262b33;}',
    '.ed-blk.ed-active{box-shadow:inset 0 0 0 2px var(--accent-2,#4fc3f7);}',
    '.ed-blk-A{border-top:.3em solid var(--ada,#e4572e);}',
    '.ed-blk-B{border-top:.3em solid var(--bo,#3a86c8);}',
    '.ed-blk-tag{font-weight:700;margin-right:.3em;}',
    '.ed-blk-tr{position:absolute;left:0;top:0;bottom:0;background:repeating-linear-gradient(135deg,rgba(79,195,247,.35) 0 .25em,transparent .25em .5em);pointer-events:none;}',
    '.ed-nolabels .ed-blk-txt{visibility:hidden;}',
    '.ed-aud{position:absolute;top:.25em;bottom:.25em;display:flex;align-items:center;padding:0 .35em;overflow:hidden;white-space:nowrap;color:#0c0e11;font-weight:600;border-radius:.15em;background-image:repeating-linear-gradient(90deg,rgba(0,0,0,.18) 0 .12em,transparent .12em .3em);}',
    '.ed-aud-A{background-color:var(--ada,#e4572e);}',
    '.ed-aud-B{background-color:var(--bo,#3a86c8);}',
    '.ed-aud.ed-live{outline:2px solid var(--text,#f3efe6);}',
    '.ed-ph{position:absolute;top:-.2em;bottom:-.2em;width:2px;margin-left:-1px;background:var(--text,#f3efe6);pointer-events:none;}',
    '.ed-ph::before{content:"";position:absolute;top:-.35em;left:-.35em;border:.4em solid transparent;border-top-color:var(--text,#f3efe6);}',
    '.ed-controls{display:flex;flex-wrap:wrap;gap:.35em .6em;align-items:center;}',
    '.ed-group{display:flex;flex-wrap:wrap;gap:.35em;}',
    '.ed-btn{font:inherit;color:var(--text,#f3efe6);background:var(--surface-2,#20242b);border:1px solid var(--line,#323843);border-radius:.25em;padding:.3em .7em;cursor:pointer;line-height:1.2;}',
    '.ed-btn:hover{border-color:var(--muted,#a9a69d);}',
    '.ed-btn:focus-visible,.ed-blk:focus-visible{outline:3px solid var(--accent-2,#4fc3f7);outline-offset:2px;}',
    '.ed-btn[aria-pressed="true"]{background:var(--accent-2,#4fc3f7);border-color:var(--accent-2,#4fc3f7);color:#0c0e11;}',
    '.ed-btn.ed-play{border-color:var(--accent,#ffb000);}',
    '.ed-vbtn[aria-pressed="true"]{background:var(--text,#f3efe6);border-color:var(--text,#f3efe6);color:#0c0e11;}',
    '.ed-key{font-family:var(--font-mono,"Cascadia Mono",Consolas,monospace);opacity:.75;margin-right:.35em;}',
    '.ed-answer{color:var(--accent,#ffb000);font-weight:600;}',
    '.ed-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;}',
    '.ed-holder{position:fixed;left:-10000px;top:0;width:960px;height:540px;visibility:hidden;pointer-events:none;}',
    '@media print{.ed-player{display:none !important;}}'
  ].join('\n');

  function injectCSS() {
    if (document.getElementById('ed-style')) return;
    var st = document.createElement('style');
    st.id = 'ed-style';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------------------------------------------------------------------
     Delt stage-instans (nøyaktig én, lat)
     --------------------------------------------------------------------- */
  var shared = { stage: null, wrap: null, holder: null, tried: false, eds: 0, owner: null, registered: false };

  function ensureHolder() {
    if (!shared.holder) {
      shared.holder = el('div', 'ed-holder');
      shared.holder.setAttribute('aria-hidden', 'true');
      document.body.appendChild(shared.holder);
    }
    return shared.holder;
  }
  function getStage(stageApi, slotEl) {
    if (!shared.wrap) shared.wrap = el('div', 'ed-stagewrap');
    if (slotEl && shared.wrap.parentNode !== slotEl) slotEl.insertBefore(shared.wrap, slotEl.firstChild);
    if (!shared.tried) {
      shared.tried = true;
      try {
        if (stageApi && typeof stageApi.initStage === 'function' && (typeof stageApi.isSupported !== 'function' || stageApi.isSupported())) {
          shared.stage = stageApi.initStage(shared.wrap, { mode: 'cut', view: 'camera', ui: 'none', acting: true }) || null;
        }
      } catch (e) { warn('initStage feilet', e); shared.stage = null; }
      if (!shared.stage) warn('ingen 3D-scene – viser tekst per klipp');
    }
    return shared.stage;
  }
  function stageCall(name) {
    var s = shared.stage;
    if (!s || typeof s[name] !== 'function') return undefined;
    try { return s[name].apply(s, Array.prototype.slice.call(arguments, 1)); }
    catch (e) { warn('stage.' + name + ' feilet', e); return undefined; }
  }

  function registerShots() {
    if (shared.registered) return;
    try {
      if (Film.shots && typeof Film.shots.register === 'function') {
        Film.shots.register(clone(SHOTS));
        shared.registered = true;
      }
    } catch (e) { warn('Film.shots.register feilet', e); }
    resolveCache = {};
  }

  /* ---------------------------------------------------------------------
     Syntetisk lyd (j-l-klipp) – av som standard, startes bare av brukeren
     --------------------------------------------------------------------- */
  function Voice() { this.ctx = null; this.nodes = null; }
  Voice.prototype.start = function () {
    if (this.ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      var ctx = new AC(), master = ctx.createGain(), lp = ctx.createBiquadFilter();
      master.gain.value = 0.5; lp.type = 'lowpass'; lp.frequency.value = 1400;
      lp.connect(master); master.connect(ctx.destination);
      var mk = function (freq, type) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = freq; g.gain.value = 0;
        o.connect(g); g.connect(lp); o.start();
        return { o: o, g: g, base: freq };
      };
      this.nodes = { A: mk(310, 'triangle'), B: mk(165, 'sawtooth') };
      this.ctx = ctx;
      return true;
    } catch (e) { warn('lyd kunne ikke startes', e); this.ctx = null; return false; }
  };
  Voice.prototype.set = function (who, t) {
    if (!this.ctx || !this.nodes) return;
    var now = this.ctx.currentTime, n = this.nodes;
    ['A', 'B'].forEach(function (k) {
      var on = who === k;
      // stavelsesrytme: amplitude og tonehøyde varierer, så det minner om tale
      var fig = window.FilmFigures, tk = fig && fig.talk ? fig.talk(k, t, {}) : null;   // samme stavelser som munnen
      var syl = tk ? 1.1 * Math.min(1, tk.open * 1.3 + 0.25 * tk.env) : 0.55 + 0.45 * Math.sin(t * (k === 'A' ? 29 : 23)) * Math.sin(t * 7.3 + (k === 'A' ? 0 : 1.7));
      var target = on ? (k === 'A' ? 0.10 : 0.07) * Math.max(0, syl) : 0;
      try {
        n[k].g.gain.setTargetAtTime(target, now, 0.03);
        n[k].o.frequency.setTargetAtTime(n[k].base * (1 + 0.08 * Math.sin(t * 3.1 + (k === 'A' ? 0 : 2))), now, 0.05);
      } catch (e) { /* ignorer */ }
    });
  };
  Voice.prototype.silence = function () { this.set(null, 0); };
  Voice.prototype.stop = function () {
    if (!this.ctx) return;
    try { this.ctx.close(); } catch (e) { /* ignorer */ }
    this.ctx = null; this.nodes = null;
  };

  /* ---------------------------------------------------------------------
     Spilleren
     --------------------------------------------------------------------- */
  function Editor(containerEl, stageApi) {
    this.defaultHost = containerEl || null;
    this.stageApi = stageApi;
    this.listeners = { cut: [], end: [], variant: [] };
    this.demo = null; this.variant = null; this.host = null; this.ui = null;
    this.time = 0; this.duration = 0; this.playing = false; this.loop = false; this.speed = 1;
    this.labels = true; this.showPlan = false; this.sound = false;
    this.segs = []; this.clipStarts = []; this.segIndex = -1; this.clipIndex = -1;
    this.raf = 0; this.last = 0; this.lastScrub = 0; this.lastPlan = 0;
    this.snapCache = {};
    this.voice = new Voice();
    this.disposed = false;
    this._onKey = this.onKey.bind(this);
    this._tick = this.tick.bind(this);
    this._ro = null;
  }

  Editor.prototype.on = function (type, fn) { if (this.listeners[type] && typeof fn === 'function') this.listeners[type].push(fn); };
  Editor.prototype.off = function (type, fn) {
    var l = this.listeners[type]; if (!l) return;
    var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1);
  };
  Editor.prototype.emit = function (type, detail) {
    var l = (this.listeners[type] || []).slice();
    for (var i = 0; i < l.length; i++) { try { l[i](detail || {}); } catch (e) { warn('lytter feilet', e); } }
  };

  // ---- montering -------------------------------------------------------
  Editor.prototype.mount = function (demoId, hostEl, opts) {
    if (this.disposed) return false;
    opts = opts || {};
    var demo = DEMOS[demoId];
    if (!demo) { warn('ukjent demo-id', demoId); return false; }
    hostEl = hostEl || this.defaultHost;
    if (!hostEl || !hostEl.appendChild) { warn('mangler vert for', demoId); return false; }
    injectCSS();
    registerShots();
    if (shared.owner && shared.owner !== this) shared.owner.unmount();
    if (this.host) this.unmount();
    shared.owner = this;

    this.demo = demo; this.host = hostEl;
    this.loop = false; this.speed = 1; this.playing = false;
    this.labels = demo.labels !== false;
    this.showPlan = !!demo.topView && !demo.topHidden;
    this.sound = false;
    this.buildUI(opts.controls !== false);

    var stage = getStage(this.stageApi, this.ui.screen);
    this.ui.root.classList.toggle('ed-nostage', !stage);
    if (stage) { stageCall('setActive', true); stageCall('resize'); }

    var self = this;
    if (typeof ResizeObserver === 'function') {
      this._ro = new ResizeObserver(function () { self.drawPlanStatic(); self.drawPlanDynamic(true); });
      this._ro.observe(this.ui.planSvg);
    }
    document.addEventListener('keydown', this._onKey);

    var vkey = opts.variant != null ? String(opts.variant) : demo.variants[0].key;
    if (!this.findVariant(vkey)) vkey = demo.variants[0].key;
    this.applyVariant(vkey, false);
    if (opts.autoplay) this.play();
    return true;
  };

  Editor.prototype.unmount = function () {
    if (!this.host) return;
    this.pause();
    this.voice.silence();
    document.removeEventListener('keydown', this._onKey);
    if (this._ro) { try { this._ro.disconnect(); } catch (e) { /* */ } this._ro = null; }
    if (shared.wrap && shared.owner === this) {
      ensureHolder().appendChild(shared.wrap);
      stageCall('setActive', false);
    }
    if (this.ui && this.ui.root.parentNode) this.ui.root.parentNode.removeChild(this.ui.root);
    if (shared.owner === this) shared.owner = null;
    this.ui = null; this.host = null; this.demo = null; this.variant = null;
    this.segs = []; this.segIndex = -1; this.clipIndex = -1; this.time = 0; this.duration = 0;
  };

  Editor.prototype.dispose = function () {
    if (this.disposed) return;
    this.unmount();
    this.voice.stop();
    this.disposed = true;
    shared.eds = Math.max(0, shared.eds - 1);
    if (shared.eds === 0) {
      stageCall('dispose');
      shared.stage = null; shared.tried = false;
      if (shared.wrap && shared.wrap.parentNode) shared.wrap.parentNode.removeChild(shared.wrap);
      if (shared.holder && shared.holder.parentNode) shared.holder.parentNode.removeChild(shared.holder);
      shared.wrap = null; shared.holder = null;
      var st = document.getElementById('ed-style'); if (st && st.parentNode) st.parentNode.removeChild(st);
    }
  };

  // ---- DOM ---------------------------------------------------------------
  Editor.prototype.buildUI = function (withControls) {
    var demo = this.demo, self = this, ui = {};
    ui.root = el('div', 'ed-player');
    ui.root.setAttribute('role', 'group');
    ui.root.setAttribute('aria-label', 'Klippedemo: ' + demo.title);
    ui.root.dataset.demo = demo.id;

    var head = el('div', 'ed-head');
    var left = el('div');
    ui.vtitle = el('span', 'ed-vtitle');
    ui.answer = el('span', 'ed-answer');
    ui.answer.hidden = true;
    left.appendChild(ui.vtitle); left.appendChild(document.createTextNode(' ')); left.appendChild(ui.answer);
    ui.clipinfo = el('span', 'ed-clipinfo');
    ui.time = el('span', 'ed-time');
    var right = el('div');
    right.appendChild(ui.clipinfo); right.appendChild(document.createTextNode('  ')); right.appendChild(ui.time);
    head.appendChild(left); head.appendChild(right);
    ui.root.appendChild(head);

    var main = el('div', 'ed-main');
    var sw = el('div', 'ed-screenwrap');
    ui.screen = el('div', 'ed-screen');
    ui.screen.setAttribute('role', 'img');
    ui.trans = el('img', 'ed-trans'); ui.trans.alt = '';
    ui.black = el('div', 'ed-black');
    ui.fb = el('div', 'ed-fallback');
    ui.fbKicker = el('div', 'ed-fb-kicker');
    ui.fbTitle = el('div', 'ed-fb-title');
    ui.fbDesc = el('div', 'ed-fb-desc');
    var note = el('div', 'ed-fb-note', '3D-bildet ville ikke starte på denne maskinen. Du kan følge klippene på tidslinja og i beskrivelsen.');
    ui.fb.appendChild(ui.fbKicker); ui.fb.appendChild(ui.fbTitle); ui.fb.appendChild(ui.fbDesc); ui.fb.appendChild(note);
    ui.fb.setAttribute('aria-live', 'polite');
    ui.screen.appendChild(ui.trans); ui.screen.appendChild(ui.black); ui.screen.appendChild(ui.fb);
    sw.appendChild(ui.screen);
    main.appendChild(sw);

    ui.plan = el('div', 'ed-plan');
    ui.plan.appendChild(el('div', 'ed-plan-title', 'Plantegning'));
    ui.planSvg = svg('svg', { role: 'img', 'aria-label': 'Plantegning sett ovenfra' });
    ui.planStatic = svg('g', null, ui.planSvg);
    ui.planDyn = svg('g', null, ui.planSvg);
    ui.plan.appendChild(ui.planSvg);
    main.appendChild(ui.plan);
    ui.root.appendChild(main);

    ui.tl = el('div', 'ed-tl');
    ui.root.appendChild(ui.tl);

    ui.controls = el('div', 'ed-controls');
    if (!withControls) ui.controls.hidden = true;
    var g1 = el('div', 'ed-group'), g2 = el('div', 'ed-group'), g3 = el('div', 'ed-group');
    function btn(text, title, fn, cls) {
      var b = el('button', 'ed-btn' + (cls ? ' ' + cls : ''), text);
      b.type = 'button'; if (title) b.title = title;
      b.addEventListener('click', function (e) {
        fn();
        // Musklikk: gi fokus tilbake, så piltaster/mellomrom går til presentasjonen
        if (e.detail > 0 && document.body && document.body.dataset.mode === 'presentasjon') b.blur();
      });
      return b;
    }
    ui.bPlay = btn('▶ Spill', 'Spill / pause (P)', function () { self.toggle(); }, 'ed-play');
    ui.bRestart = btn('↺ Fra start', 'Spill fra start (Enter)', function () { self.restart(); self.play(); });
    ui.bLoop = btn('Sløyfe', 'Sløyfe av/på (L)', function () { self.setLoop(!self.loop); });
    ui.bSlow = btn('Sakte', 'Halv fart av/på', function () { self.setSpeed(self.speed === 1 ? 0.5 : 1); });
    ui.bLabels = btn('Skjul etiketter', 'Skjul/vis etiketter på tidslinje og plantegning', function () { self.setLabels(!self.labels); });
    ui.bPlan = btn(demo.topHidden ? 'Fasit og plantegning' : 'Plantegning', 'Vis/skjul plantegningen', function () { self.setPlanVisible(!self.showPlan); });
    ui.bSound = btn('Lyd', 'Syntetisk lyd av/på', function () { self.setSound(!self.sound); });
    g1.appendChild(ui.bPlay); g1.appendChild(ui.bRestart); g1.appendChild(ui.bLoop); g1.appendChild(ui.bSlow);
    ui.vbtns = [];
    demo.variants.forEach(function (v, i) {
      var b = btn('', 'Variant (' + (i + 1) + ')', function () { self.setVariant(v.key); }, 'ed-vbtn');
      var k = el('span', 'ed-key', String(i + 1)); k.setAttribute('aria-hidden', 'true');
      b.appendChild(k);
      b.appendChild(document.createTextNode(variantShort(demo, v, i)));
      b.dataset.key = v.key;
      ui.vbtns.push(b);
      g2.appendChild(b);
    });
    if (demo.variants.length < 2) g2.hidden = true;
    g3.appendChild(ui.bLabels);
    if (demo.topView) g3.appendChild(ui.bPlan);
    if (demo.sound) g3.appendChild(ui.bSound);
    ui.controls.appendChild(g2); ui.controls.appendChild(g1); ui.controls.appendChild(g3);
    ui.root.appendChild(ui.controls);

    ui.sr = el('div', 'ed-sr'); ui.sr.setAttribute('aria-live', 'polite');
    ui.root.appendChild(ui.sr);

    this.ui = ui;
    this.host.appendChild(ui.root);
  };

  function variantShort(demo, v, i) {
    if (v.tag) return v.tag;
    return LETTERS[i] + ' · ' + v.label;
  }
  Editor.prototype.findVariant = function (key) {
    if (!this.demo) return null;
    key = String(key);
    for (var i = 0; i < this.demo.variants.length; i++) if (this.demo.variants[i].key === key) return this.demo.variants[i];
    return null;
  };
  Editor.prototype.variantIndex = function () { return this.demo ? this.demo.variants.indexOf(this.variant) : -1; };

  // ---- varianter og tidsplan --------------------------------------------
  Editor.prototype.applyVariant = function (key, emit) {
    var v = this.findVariant(key);
    if (!v) return;
    this.variant = v;
    // bygg klipp- og segmentliste
    var t = 0, segs = [], starts = [];
    v.clips.forEach(function (c, ci) {
      starts.push(t);
      var at0 = c.at != null ? c.at : (v.sync ? t : 0);
      var swaps = (c.swaps || []).slice().sort(function (a, b) { return a.t - b.t; });
      var parts = [];
      if (!swaps.length || swaps[0].t > 0) parts.push({ t: 0, shot: c.shot });
      swaps.forEach(function (s) { parts.push({ t: clamp(s.t, 0, c.dur), shot: s.shot }); });
      parts.forEach(function (p, pi) {
        var end = pi < parts.length - 1 ? parts[pi + 1].t : c.dur;
        if (end <= p.t) return;
        segs.push({ start: t + p.t, end: t + end, shot: p.shot, at: at0 + p.t, clip: ci });
      });
      t += c.dur;
    });
    this.segs = segs; this.clipStarts = starts; this.duration = t;
    this.time = 0; this.segIndex = -1; this.clipIndex = -1;
    this.snapCache = {};
    this.renderTimeline();
    this.refreshButtons();
    this.drawPlanStatic();
    this.seekInternal(0, true);
    this.precomputeSnapshots();
    if (emit) this.emit('variant', { key: v.key });
  };

  Editor.prototype.precomputeSnapshots = function () {
    if (!shared.stage || !this.variant) return;
    var self = this, v = this.variant;
    setTimeout(function () {
      if (self.variant !== v) return;
      v.clips.forEach(function (c, ci) { if (ci > 0 && c.transition && c.transition !== 'cut') self.snapshotFor(ci); });
    }, 30);
  };
  Editor.prototype.snapshotFor = function (ci) {
    // siste bilde i forrige klipp
    var prevSegs = this.segs.filter(function (s) { return s.clip === ci - 1; });
    var seg = prevSegs[prevSegs.length - 1];
    if (!seg) return '';
    var at = seg.at + (seg.end - seg.start);
    var act = this.actTime(seg, seg.end), key = seg.shot + '@' + at.toFixed(2) + '@' + act.toFixed(2);
    if (this.snapCache[key] != null) return this.snapCache[key];
    var url = '';
    if (shared.stage && typeof shared.stage.snapshot === 'function') {
      try { url = shared.stage.snapshot(seg.shot, { width: 960, height: 540, labels: false, overlay: false, at: at, act: act }) || ''; }
      catch (e) { warn('snapshot feilet', e); url = ''; }
    }
    this.snapCache[key] = url;
    return url;
  };

  Editor.prototype.segAt = function (t) {
    var s = this.segs;
    for (var i = 0; i < s.length; i++) if (t < s[i].end) return i;
    return s.length - 1;
  };

  Editor.prototype.seekInternal = function (t, force) {
    if (!this.variant || !this.segs.length) return;
    t = clamp(t, 0, this.duration);
    this.time = t;
    var si = this.segAt(t), seg = this.segs[si];
    if (si !== this.segIndex || force) {
      this.segIndex = si;
      this.cutTo(seg, t);
    } else if (!this.playing || this.speed !== 1) {
      // sakte avspilling / skrubbing: still bevegelse og figurer til riktig tidspunkt
      var now = performance.now();
      if (!this.playing || now - this.lastScrub > 33) { this.lastScrub = now; this.cutTo(seg, t); }
    }
    if (seg.clip !== this.clipIndex) {
      this.clipIndex = seg.clip;
      var c = this.variant.clips[seg.clip];
      this.updateClipText();
      this.emit('cut', { index: seg.clip, shotId: c.shot, label: c.label });
    }
    this.updateTransition(t);
    this.updateTimeUI(t);
    this.updateAudio(t);
    var nowp = performance.now();
    if (!this.playing || nowp - this.lastPlan > 50) { this.lastPlan = nowp; this.drawPlanDynamic(); }
  };

  /* Spilletid for figurene: filmens egen tid, så pust, vekt og tale går videre over klippene.
     Kulesjov-bildet av Ada er unntaket: det skal være nøyaktig det samme klippet hver gang. */
  Editor.prototype.actTime = function (seg, t) { return seg.shot === 'ed-kul-ada' ? t - seg.start : t; };

  Editor.prototype.cutTo = function (seg, t) {
    if (!shared.stage) return;
    var at = seg.at + (t - seg.start);
    stageCall('cut', seg.shot, { at: at, act: this.actTime(seg, t) });
    stageCall('pauseMove', !(this.playing && this.speed === 1));
  };

  Editor.prototype.updateTransition = function (t) {
    var ui = this.ui; if (!ui) return;
    var ci = this.clipIndex, c = this.variant.clips[ci];
    var img = ui.trans, black = ui.black;
    var local = t - this.clipStarts[ci];
    var tr = c && c.transition, d = c && c.transDur || 0;
    if (!shared.stage || ci <= 0 || !tr || tr === 'cut' || d <= 0 || local >= d || (t >= this.duration && local >= d)) {
      img.style.display = 'none'; black.style.display = 'none';
      return;
    }
    var p = clamp(local / d, 0, 1);
    var url = this.snapshotFor(ci);
    if (url && img.getAttribute('src') !== url) img.src = url;
    img.style.clipPath = ''; img.style.opacity = '1';
    black.style.display = 'none';
    if (tr === 'dissolve') {
      if (!url) { img.style.display = 'none'; return; }
      img.style.display = 'block'; img.style.opacity = String(1 - p);
    } else if (tr === 'fade') {
      var half = d / 2;
      black.style.display = 'block';
      if (local < half && url) {
        img.style.display = 'block';
        black.style.opacity = String(local / half);
      } else {
        img.style.display = 'none';
        black.style.opacity = String(local < half ? 1 : 1 - (local - half) / half);
      }
    } else if (tr === 'wipe') {
      if (!url) { img.style.display = 'none'; return; }
      img.style.display = 'block';
      img.style.clipPath = 'inset(0 0 0 ' + (p * 100).toFixed(2) + '%)';
    } else {
      img.style.display = 'none';
    }
  };

  Editor.prototype.updateClipText = function () {
    var ui = this.ui; if (!ui) return;
    var ci = this.clipIndex, c = this.variant.clips[ci], n = this.variant.clips.length;
    var kicker = 'Klipp ' + (ci + 1) + ' av ' + n;
    ui.clipinfo.textContent = this.labels ? kicker + ' · ' + c.label : kicker;
    ui.fbKicker.textContent = kicker + ' · ' + fmt(c.dur, 1) + ' s' + (c.transition && c.transition !== 'cut' ? ' · ' + transName(c.transition) : '');
    ui.fbTitle.textContent = c.label;
    ui.fbDesc.textContent = c.desc || '';
    ui.screen.setAttribute('aria-label', 'Kamerabilde. ' + kicker + ': ' + c.label + '. ' + (c.desc || ''));
    var blocks = ui.tl.querySelectorAll('.ed-blk');
    for (var i = 0; i < blocks.length; i++) blocks[i].classList.toggle('ed-active', +blocks[i].dataset.index === ci);
    if (!this.playing) ui.sr.textContent = kicker + ': ' + c.label;
  };
  function transName(t) { return { dissolve: 'overtoning', fade: 'ned- og opptoning', wipe: 'wipe' }[t] || 'klipp'; }

  Editor.prototype.updateTimeUI = function (t) {
    var ui = this.ui; if (!ui) return;
    ui.time.textContent = fmt(t, 1) + ' / ' + fmt(this.duration, 1) + ' s';
    var pct = this.duration > 0 ? (t / this.duration * 100) : 0;
    for (var i = 0; i < ui.playheads.length; i++) ui.playheads[i].style.left = pct + '%';
    var auds = ui.auds || [];
    for (var j = 0; j < auds.length; j++) {
      var a = auds[j].data;
      auds[j].el.classList.toggle('ed-live', t >= a.start && t < a.end);
    }
  };

  Editor.prototype.renderTimeline = function () {
    var ui = this.ui, v = this.variant, self = this, dur = this.duration;
    ui.tl.textContent = '';
    ui.playheads = []; ui.auds = [];
    var multi = !!(v.audio && v.audio.length);
    ui.tl.className = 'ed-tl' + (multi ? '' : ' ed-tl-single') + (this.labels ? '' : ' ed-nolabels');
    ui.tl.setAttribute('aria-label', 'Tidslinje');
    function track(name) {
      ui.tl.appendChild(el('div', 'ed-tl-name', name));
      var tr = el('div', 'ed-tl-track');
      tr.style.setProperty('--ed-sec', (100 / Math.max(dur, 0.1)) + '%');
      ui.tl.appendChild(tr);
      var ph = el('div', 'ed-ph'); tr.appendChild(ph); ui.playheads.push(ph);
      return tr;
    }
    var vt = track(multi ? 'Bilde' : '');
    v.clips.forEach(function (c, i) {
      var b = el('button', 'ed-blk' + (c.track ? ' ed-blk-' + c.track : ''));
      b.type = 'button';
      b.dataset.index = i;
      b.style.left = (self.clipStarts[i] / dur * 100) + '%';
      b.style.width = (c.dur / dur * 100) + '%';
      var tip = 'Klipp ' + (i + 1) + ': ' + c.label + ' (' + fmt(c.dur, 1) + ' s)' + (c.transition && c.transition !== 'cut' ? ', ' + transName(c.transition) + ' ' + fmt(c.transDur, 1) + ' s' : '');
      b.title = self.labels ? tip : 'Klipp ' + (i + 1);
      b.setAttribute('aria-label', (self.labels ? tip : 'Klipp ' + (i + 1)) + '. Hopp hit.');
      var txt = el('span', 'ed-blk-txt');
      if (c.track) { var tg = el('span', 'ed-blk-tag', c.track); txt.appendChild(tg); }
      txt.appendChild(document.createTextNode(c.track && /^[AB]: /.test(c.label) ? c.label.slice(3) : c.label));
      b.appendChild(txt);
      if (c.transition && c.transition !== 'cut' && c.transDur > 0) {
        var trm = el('span', 'ed-blk-tr'); trm.style.width = (c.transDur / c.dur * 100) + '%';
        b.insertBefore(trm, b.firstChild);
      }
      b.addEventListener('click', function (e) {
        self.seek(self.clipStarts[i]);
        if (e.detail > 0 && document.body && document.body.dataset.mode === 'presentasjon') b.blur();
      });
      vt.insertBefore(b, vt.lastChild);
    });
    if (multi) {
      var at = track('Lyd');
      v.audio.forEach(function (a) {
        var d = el('div', 'ed-aud ed-aud-' + a.who);
        d.style.left = (a.start / dur * 100) + '%';
        d.style.width = ((a.end - a.start) / dur * 100) + '%';
        d.textContent = a.who === 'A' ? 'Ada' : 'Bo';
        d.title = (a.who === 'A' ? 'Ada' : 'Bo') + ' snakker ' + fmt(a.start, 1) + '–' + fmt(a.end, 1) + ' s';
        at.insertBefore(d, at.lastChild);
        ui.auds.push({ el: d, data: a });
      });
    }
  };

  Editor.prototype.refreshButtons = function () {
    var ui = this.ui; if (!ui) return;
    var v = this.variant, idx = this.variantIndex();
    ui.vtitle.textContent = variantShort(this.demo, v, idx);
    if (v.tag && v.label) ui.vtitle.textContent = v.tag + ' · ' + v.label;
    ui.answer.hidden = !(v.answer && this.showPlan);
    ui.answer.textContent = v.answer ? 'Fasit: ' + v.answer : '';
    ui.vbtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.key === v.key)); });
    ui.bPlay.textContent = this.playing ? '❚❚ Pause' : '▶ Spill';
    ui.bPlay.setAttribute('aria-label', this.playing ? 'Pause' : 'Spill');
    ui.bLoop.setAttribute('aria-pressed', String(this.loop));
    ui.bSlow.setAttribute('aria-pressed', String(this.speed !== 1));
    ui.bLabels.setAttribute('aria-pressed', String(!this.labels));
    ui.bPlan.setAttribute('aria-pressed', String(this.showPlan));
    ui.bSound.setAttribute('aria-pressed', String(this.sound));
    ui.plan.hidden = !(this.demo.topView && this.showPlan);
  };

  // ---- avspilling --------------------------------------------------------
  Editor.prototype.play = function () {
    if (!this.variant || this.playing) return;
    if (this.time >= this.duration - 1e-3) this.seekInternal(0, true);
    this.playing = true;
    this.last = performance.now();
    stageCall('pauseMove', this.speed !== 1);
    // sørg for at bevegelsen starter fra riktig sted
    var seg = this.segs[this.segIndex];
    if (seg) this.cutTo(seg, this.time);
    this.refreshButtons();
    if (this.ui) this.ui.sr.textContent = '';
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this._tick);
  };
  Editor.prototype.pause = function () {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.raf); this.raf = 0;
    stageCall('pauseMove', true);
    var seg = this.segs[this.segIndex];
    if (seg) this.cutTo(seg, this.time);   // frys på nøyaktig tidspunkt
    this.voice.silence();
    this.refreshButtons();
  };
  Editor.prototype.toggle = function () { if (this.playing) this.pause(); else this.play(); };
  Editor.prototype.restart = function () {
    var was = this.playing;
    if (was) this.pause();
    this.seekInternal(0, true);
    if (was) this.play();
  };
  Editor.prototype.seek = function (sec) {
    if (!this.variant) return;
    var n = Number(sec); if (!isFinite(n)) return;
    var was = this.playing;
    if (was) { this.playing = false; cancelAnimationFrame(this.raf); }
    this.seekInternal(n, true);
    if (was) this.play();
  };
  Editor.prototype.tick = function (now) {
    if (!this.playing) return;
    var dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    var t = this.time + dt * this.speed;
    if (t >= this.duration) {
      if (this.loop) {
        this.seekInternal(0, true);
        stageCall('pauseMove', this.speed !== 1);
        this.raf = requestAnimationFrame(this._tick);
        return;
      }
      this.seekInternal(this.duration, false);
      this.playing = false; this.raf = 0;
      stageCall('pauseMove', true);
      this.voice.silence();
      this.refreshButtons();
      this.emit('end', { demoId: this.demo.id, variant: this.variant.key });
      return;
    }
    this.seekInternal(t, false);
    this.raf = requestAnimationFrame(this._tick);
  };

  Editor.prototype.setVariant = function (key) {
    if (!this.demo) return;
    var v = this.findVariant(key);
    if (!v) { warn('ukjent variant', key, 'for', this.demo.id); return; }
    this.pause();
    this.applyVariant(v.key, true);
  };
  Editor.prototype.setLoop = function (b) { this.loop = !!b; this.refreshButtons(); };
  Editor.prototype.setSpeed = function (s) {
    this.speed = s === 0.5 ? 0.5 : 1;
    if (this.playing) {
      stageCall('pauseMove', this.speed !== 1);
      var seg = this.segs[this.segIndex];
      if (seg) this.cutTo(seg, this.time);
    }
    this.refreshButtons();
  };
  Editor.prototype.setLabels = function (b) {
    this.labels = !!b;
    if (!this.ui) return;
    this.renderTimeline();
    this.updateClipText();
    this.updateTimeUI(this.time);
    this.refreshButtons();
    this.drawPlanStatic(); this.drawPlanDynamic(true);
  };
  Editor.prototype.setPlanVisible = function (b) {
    this.showPlan = !!b;
    if (!this.ui) return;
    this.refreshButtons();
    this.drawPlanStatic(); this.drawPlanDynamic(true);
  };
  Editor.prototype.setSound = function (b) {
    if (b && !this.voice.start()) b = false;
    this.sound = !!b;
    if (!b) this.voice.silence();
    else if (this.voice.ctx && this.voice.ctx.resume) { try { this.voice.ctx.resume(); } catch (e) { /* */ } }
    this.refreshButtons();
  };
  Editor.prototype.updateAudio = function (t) {
    if (!this.sound || !this.playing || !this.variant || !this.variant.audio) { if (this.sound) this.voice.silence(); return; }
    var who = null;
    this.variant.audio.forEach(function (a) { if (t >= a.start && t < a.end) who = a.who; });
    this.voice.set(who, t);
  };

  Editor.prototype.getState = function () {
    return {
      demoId: this.demo ? this.demo.id : null,
      variant: this.variant ? this.variant.key : null,
      time: this.time, duration: this.duration,
      clipIndex: this.clipIndex, playing: this.playing
    };
  };

  // ---- taster (bare presentasjonsmodus, bare mens montert) ---------------
  Editor.prototype.onKey = function (e) {
    if (!this.host || !this.demo) return;
    if (!document.body || document.body.dataset.mode !== 'presentasjon') return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (isFormField(e.target)) return;
    if (this.host && !document.documentElement.contains(this.host)) return;
    var k = e.key;
    if (k === 'p' || k === 'P') { e.preventDefault(); this.toggle(); return; }
    if (k === 'l' || k === 'L') { e.preventDefault(); this.setLoop(!this.loop); return; }
    if (k === 'Enter') {
      var t = e.target;
      if (t && t.closest && t.closest('button, a[href], summary')) return;   // la knappen gjøre sitt
      e.preventDefault(); this.restart(); this.play(); return;
    }
    if (/^[1-9]$/.test(k)) {
      var v = this.demo.variants[+k - 1];
      if (v) { e.preventDefault(); this.setVariant(v.key); }
    }
  };

  /* ---------------------------------------------------------------------
     Plantegning (SVG, sett rett ovenfra: x mot høyre, z nedover = sør nede)
     --------------------------------------------------------------------- */
  Editor.prototype.planFontSize = function () {
    // tekststørrelse i meter slik at den blir like stor som spillerens tekst på skjermen
    var r = this.ui.planSvg.getBoundingClientRect(), b = this.planBox || { w: 10, h: 7 };
    var scale = Math.min((r.width || 240) / b.w, (r.height || r.width || 240) / b.h);   // px per meter
    var px = parseFloat(getComputedStyle(this.ui.root).fontSize) || 16;
    return px / (scale || 24);
  };

  Editor.prototype.uniqueCams = function () {
    var v = this.variant, list = [], seen = {};
    v.clips.forEach(function (c, ci) {
      var s = resolveShot(c.shot);
      var moving = s.move && s.move.camera && s.move.camera.length;
      var p = s.camera.pos;
      var key = moving ? c.shot : p.map(function (x) { return Math.round(x * 10); }).join(',');
      if (seen[key] == null) {
        seen[key] = list.length;
        list.push({ key: key, name: c.cam || null, shot: c.shot, pos: p, target: s.camera.target, focal: s.camera.focal || 35, moving: !!moving, legal: !!c.legal || !!moving, clips: [ci] });
      } else {
        list[seen[key]].clips.push(ci);
        if (c.legal) list[seen[key]].legal = true;
      }
    });
    var n = 1;
    list.forEach(function (k) { if (!k.name) k.name = k.moving ? 'Kjøring' : 'K' + (n++); });
    if (list.length > 5) list.forEach(function (k) { k.quiet = true; });   // mange kameraer: bare det aktive får navn
    return list;
  };

  Editor.prototype.axisInfo = function () {
    var d = this.demo, v = this.variant;
    if (!d.axis || v.noAxis) return null;
    var s = resolveShot(v.clips[0].shot);
    var a = s.actors && s.actors[d.axis.from], b = s.actors && s.actors[d.axis.to];
    if (!a || !b) return null;
    var A = [a.pos[0], a.pos[2]], B = [b.pos[0], b.pos[2]];
    // p: [x, z] eller [x, y, z]
    var side = function (p) { var x = p[0], z = p.length > 2 ? p[2] : p[1]; return (B[0] - A[0]) * (z - A[1]) - (B[1] - A[1]) * (x - A[0]); };
    var okSign = side(d.axis.ok) >= 0 ? 1 : -1;
    return { A: A, B: B, side: function (p) { var s2 = side(p); return Math.abs(s2) < 0.08 ? 0 : (s2 * okSign > 0 ? 1 : -1); } };
  };

  Editor.prototype.drawPlanStatic = function () {
    var ui = this.ui;
    if (!ui || !this.variant || !this.demo.topView) return;
    var g = ui.planStatic;
    g.textContent = '';
    ui.planDyn.textContent = '';
    if (!this.showPlan) return;
    var v = this.variant, self = this;
    // grenser
    var xs = [], zs = [];
    function addP(p) { if (p) { xs.push(p[0]); zs.push(p[2]); } }
    v.clips.forEach(function (c) {
      var s = resolveShot(c.shot);
      addP(s.camera.pos);
      if (s.move && s.move.camera) s.move.camera.forEach(function (k) { addP(k.pos); });
      ['A', 'B'].forEach(function (k) {
        var a = s.actors && s.actors[k];
        if (a && a.visible !== false && !a.hideInCamera) addP(a.pos);
        if (s.move && s.move.actors && s.move.actors[k]) s.move.actors[k].forEach(function (kk) { addP(kk.pos); });
      });
      // siktepunkt bare hvis det er nær (ikke klokka/månen langt unna)
      if (dist(s.camera.pos, s.camera.target) < 12) addP(s.camera.target);
    });
    var minX = Math.min.apply(null, xs) - 1.4, maxX = Math.max.apply(null, xs) + 1.4;
    var minZ = Math.min.apply(null, zs) - 1.4, maxZ = Math.max.apply(null, zs) + 1.4;
    var w = maxX - minX, h = maxZ - minZ;
    if (w < 6) { minX -= (6 - w) / 2; w = 6; }
    if (h < 4.5) { minZ -= (4.5 - h) / 2; h = 4.5; }
    if (h > w) { minX -= (h - w) / 2; w = h; }                 // aldri høyere enn bred
    if (w > h * 1.9) { minZ -= (w / 1.9 - h) / 2; h = w / 1.9; }
    this.planBox = { x: minX, z: minZ, w: w, h: h };
    ui.planSvg.setAttribute('viewBox', [minX, minZ, w, h].map(function (n) { return n.toFixed(2); }).join(' '));
    var fs = this.planFontSize();
    this.planFs = fs;
    var muted = 'var(--muted,#a9a69d)', line = 'var(--line,#323843)';

    // rutenett
    var step = w > 24 ? 5 : 1;
    var grid = svg('g', { stroke: line, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', opacity: 0.6 }, g);
    for (var x = Math.ceil(minX / step) * step; x <= minX + w; x += step) svg('line', { x1: x, y1: minZ, x2: x, y2: minZ + h, 'vector-effect': 'non-scaling-stroke' }, grid);
    for (var z = Math.ceil(minZ / step) * step; z <= minZ + h; z += step) svg('line', { x1: minX, y1: z, x2: minX + w, y2: z, 'vector-effect': 'non-scaling-stroke' }, grid);

    // verden (§4.5)
    var world = svg('g', { fill: 'none', stroke: muted, 'stroke-width': 2 }, g);
    svg('line', { x1: -12, y1: -9, x2: -0.6, y2: -9, 'vector-effect': 'non-scaling-stroke', 'stroke-width': 4 }, world);
    svg('line', { x1: 0.6, y1: -9, x2: 12, y2: -9, 'vector-effect': 'non-scaling-stroke', 'stroke-width': 4 }, world);
    svg('circle', { cx: 0, cy: -8.85, r: 0.25, fill: muted, stroke: 'none' }, world);               // klokke
    svg('circle', { cx: -6, cy: 2, r: 0.45, 'vector-effect': 'non-scaling-stroke' }, world);         // bord
    svg('rect', { x: -2.8, y: -7.7, width: 1.6, height: 0.4, 'vector-effect': 'non-scaling-stroke' }, world); // benk
    svg('circle', { cx: 2.5, cy: -3, r: 0.12, fill: muted, stroke: 'none' }, world);                // lykt1
    for (var lx = 6; lx <= 30; lx += 4) {
      svg('circle', { cx: lx, cy: -2.5, r: 0.12, fill: muted, stroke: 'none' }, world);
      svg('circle', { cx: lx, cy: 2.5, r: 0.12, fill: muted, stroke: 'none' }, world);
    }
    if (this.labels) {
      var wl = svg('g', { fill: muted, 'font-size': fs, 'font-family': 'Segoe UI, system-ui, sans-serif' }, g);
      var lbl = function (x, y, t, anchor) { var tt = svg('text', { x: x, y: y, 'text-anchor': anchor || 'middle' }, wl); tt.textContent = t; };
      if (minZ < -9 + fs && minZ + h > -9.5) { lbl(0, -9 - fs * 0.35, 'Dør · klokke'); }
      if (minX < -5.4 && minX + w > -6.6 && minZ < 1.4 && minZ + h > 2.6) lbl(-6, 2 + 0.45 + fs * 1.0, 'Bord');
    }

    // akse og lovlig side
    var ax = this.axisInfo();
    if (ax) {
      var dx = ax.B[0] - ax.A[0], dz = ax.B[1] - ax.A[1], L = Math.sqrt(dx * dx + dz * dz) || 1;
      var ux = dx / L, uz = dz / L, ext = Math.max(w, h) * 2;
      var mx = (ax.A[0] + ax.B[0]) / 2, mz = (ax.A[1] + ax.B[1]) / 2;
      // normal mot riktig side
      var nx = -uz, nz = ux;
      if (ax.side([mx + nx, mz + nz]) < 0) { nx = -nx; nz = -nz; }
      var R = Math.max(2.8, L * 1.9);
      var p1 = [mx - ux * R, mz - uz * R], p2 = [mx + ux * R, mz + uz * R];
      var sweep = (ux * nz - uz * nx) > 0 ? 0 : 1;   // buen går mot riktig side
      svg('path', { d: 'M' + p1[0] + ' ' + p1[1] + ' A ' + R + ' ' + R + ' 0 0 ' + sweep + ' ' + p2[0] + ' ' + p2[1] + ' Z', fill: 'rgba(79,195,247,.10)', stroke: 'var(--accent-2,#4fc3f7)', 'stroke-dasharray': '4 4', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }, g);
      svg('line', { x1: mx - ux * ext, y1: mz - uz * ext, x2: mx + ux * ext, y2: mz + uz * ext, stroke: 'var(--accent,#ffb000)', 'stroke-width': 2, 'stroke-dasharray': '8 5', 'vector-effect': 'non-scaling-stroke' }, g);
      if (this.labels) {
        var t1 = svg('text', { x: mx + nx * (R * 0.62), y: mz + nz * (R * 0.62) + fs * 0.3, 'text-anchor': 'middle', fill: 'var(--accent-2,#4fc3f7)', 'font-size': fs, 'font-family': 'Segoe UI, system-ui, sans-serif' }, g);
        t1.textContent = 'lovlig side';
        var t2 = svg('text', { x: minX + w - fs * 0.4, y: mz - nz * fs * 0.5 - nz * fs * 0.2, 'text-anchor': 'end', fill: 'var(--accent,#ffb000)', 'font-size': fs, 'font-family': 'Segoe UI, system-ui, sans-serif' }, g);
        t2.textContent = 'Aksen';
      }
    }

    // baner (kamera- og figurbevegelser)
    var paths = svg('g', { fill: 'none', 'stroke-width': 1.5, 'stroke-dasharray': '3 4', 'vector-effect': 'non-scaling-stroke' }, g);
    var drawn = {};
    v.clips.forEach(function (c) {
      var s = resolveShot(c.shot), m = s.move;
      if (!m) return;
      var mk = JSON.stringify([m.camera && m.camera.map(function (k) { return k.pos; }), m.actors && m.actors.A && m.actors.A.map(function (k) { return k.pos; })]);
      if (drawn[mk]) return; drawn[mk] = 1;
      if (m.camera && m.camera.length > 1) svg('polyline', { points: m.camera.map(function (k) { return (k.pos || s.camera.pos)[0] + ',' + (k.pos || s.camera.pos)[2]; }).join(' '), stroke: 'var(--accent-2,#4fc3f7)', 'vector-effect': 'non-scaling-stroke' }, paths);
      if (m.actors) for (var k in m.actors) {
        var keys = m.actors[k].filter(function (kk) { return kk.pos; });
        if (keys.length > 1) svg('polyline', { points: keys.map(function (kk) { return kk.pos[0] + ',' + kk.pos[2]; }).join(' '), stroke: k === 'A' ? 'var(--ada,#e4572e)' : 'var(--bo,#3a86c8)', 'vector-effect': 'non-scaling-stroke' }, paths);
      }
    });

    // kameraer
    this.planCams = this.uniqueCams();
    var camsG = svg('g', null, g);
    this.planCams.forEach(function (k) {
      if (k.moving) return;   // tegnes dynamisk
      k.g = svg('g', null, camsG);
      self.drawCamGlyph(k.g, k.pos, k.target, false, k, fs, ax);
    });
  };

  Editor.prototype.drawCamGlyph = function (g, pos, target, active, k, fs, ax) {
    var x = pos[0], z = pos[2];
    var ang = Math.atan2(target[2] - z, target[0] - x) * 180 / Math.PI;
    var sd = ax ? ax.side(pos) : 1;
    var wrong = ax && sd < 0 && !k.legal;
    var col = wrong ? 'var(--err,#ff6b6b)' : (active ? 'var(--accent-2,#4fc3f7)' : 'var(--muted,#a9a69d)');
    var s = fs * 0.9;
    if (active) {
      var hf = Math.atan(18 / (k.focal || 35));
      var len = Math.min(dist([x, 0, z], [target[0], 0, target[2]]), Math.max(this.planBox.w, this.planBox.h) * 0.8);
      len = Math.max(len, s * 3);
      var a = Math.atan2(target[2] - z, target[0] - x);
      svg('path', { d: 'M' + x + ' ' + z + ' L' + (x + Math.cos(a - hf) * len) + ' ' + (z + Math.sin(a - hf) * len) + ' L' + (x + Math.cos(a + hf) * len) + ' ' + (z + Math.sin(a + hf) * len) + ' Z', fill: 'rgba(79,195,247,.22)', stroke: 'var(--accent-2,#4fc3f7)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }, g);
    }
    var body = svg('g', { transform: 'translate(' + x + ' ' + z + ') rotate(' + ang + ')' }, g);
    svg('rect', { x: -s * 0.55, y: -s * 0.32, width: s * 0.7, height: s * 0.64, rx: s * 0.06, fill: active ? col : 'var(--surface-2,#20242b)', stroke: col, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }, body);
    svg('path', { d: 'M' + (s * 0.15) + ' 0 L' + (s * 0.5) + ' ' + (-s * 0.28) + ' L' + (s * 0.5) + ' ' + (s * 0.28) + ' Z', fill: col }, body);
    if (wrong) svg('circle', { cx: x, cy: z, r: s * 0.95, fill: 'none', stroke: col, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }, g);
    // tekst bak kameraet (bort fra det det ser på), så den ikke dekker figurene
    var lines = [];
    if (this.labels && k.name && (active || !k.quiet)) lines.push({ t: k.name, fill: active ? 'var(--text,#f3efe6)' : 'var(--muted,#a9a69d)', bold: active });
    if (wrong) lines.push({ t: 'feil side av aksen', fill: 'var(--err,#ff6b6b)', bold: true });
    else if (ax && sd < 0 && k.legal) lines.push({ t: 'ny side (kjørt over)', fill: 'var(--accent-2,#4fc3f7)' });
    else if (ax && sd === 0 && active) lines.push({ t: 'på aksen', fill: 'var(--accent,#ffb000)' });
    if (!lines.length) return;
    var a2 = Math.atan2(target[2] - z, target[0] - x), bx = -Math.cos(a2), bz = -Math.sin(a2);
    var anchor = 'middle', lx = x, lz;
    var lh = fs * 1.1;
    var nx = ax ? -(ax.B[1] - ax.A[1]) : 0, nz = ax ? (ax.B[0] - ax.A[0]) : 0, nl = Math.sqrt(nx * nx + nz * nz);
    if ((wrong || (sd < 0 && k.legal)) && nl > 1e-6) {   // andre side: teksten bort fra aksen, så den ikke dekker figurene
      nx /= nl; nz /= nl;
      if ((x - ax.A[0]) * nx + (z - ax.A[1]) * nz < 0) { nx = -nx; nz = -nz; }
      var dd = s * 1.1 + fs * 0.5;
      lx = x + nx * dd;
      lz = nz < 0 ? z + nz * dd - (lines.length - 1) * lh : z + nz * dd + fs * 0.7;
    } else if (Math.abs(bx) > 0.7) {                  // bak = til siden
      anchor = bx < 0 ? 'end' : 'start';
      lx = x + bx * s * 1.1;
      lz = z - (lines.length - 1) * lh / 2 + fs * 0.35;
    } else if (bz > 0) {                              // bak = nedover
      lz = z + s * 1.0 + fs * 0.9;
    } else {                                          // bak = oppover: stable oppover
      lz = z - s * 1.0 - (lines.length - 1) * lh - fs * 0.2;
    }
    // hold teksten innenfor plantegningen (anslått bredde, sentrert)
    var bw = this.planBox, estW = 0;
    lines.forEach(function (ln) { estW = Math.max(estW, ln.t.length * fs * 0.56); });
    var cx = anchor === 'end' ? lx - estW / 2 : anchor === 'start' ? lx + estW / 2 : lx;
    if (bw) {
      var lo = bw.x + estW / 2 + fs * 0.2, hi = bw.x + bw.w - estW / 2 - fs * 0.2;
      cx = lo > hi ? bw.x + bw.w / 2 : clamp(cx, lo, hi);
      lz = clamp(lz, bw.z + fs, bw.z + bw.h - (lines.length - 1) * lh - fs * 0.25);
    }
    lines.forEach(function (ln, i) {
      var t = svg('text', { x: cx, y: lz + i * lh, 'text-anchor': 'middle', fill: ln.fill, 'font-size': fs, 'font-weight': ln.bold ? 700 : 400, 'font-family': 'Segoe UI, system-ui, sans-serif', 'paint-order': 'stroke', stroke: 'var(--surface,#16191e)', 'stroke-width': fs * 0.18, 'stroke-linejoin': 'round' }, g);
      t.textContent = ln.t;
    });
  };

  Editor.prototype.drawPlanDynamic = function () {
    var ui = this.ui;
    if (!ui || !this.variant || !this.demo.topView || !this.showPlan || !this.planBox) return;
    var g = ui.planDyn; g.textContent = '';
    var seg = this.segs[this.segIndex]; if (!seg) return;
    var at = seg.at + (this.time - seg.start);
    var st = sampleShot(seg.shot, at), fs = this.planFs || 0.4, self = this;
    var ax = this.axisInfo();

    // figurer
    ['A', 'B'].forEach(function (k) {
      var a = st.actors[k];
      if (!a || !a.visible) return;
      var x = a.pos[0], z = a.pos[2], r = Math.max(0.32, fs * 0.72);
      var col = k === 'A' ? 'var(--ada,#e4572e)' : 'var(--bo,#3a86c8)';
      var ry = (a.rotY || 0) * Math.PI / 180;
      var fx = Math.sin(ry), fz = Math.cos(ry);
      // blikk
      var lt = null;
      if (Array.isArray(a.look)) lt = a.look;
      else if (a.look === 'kamera') lt = st.camPos;
      else if (a.look === 'A' || a.look === 'B') { var o = st.actors[a.look]; if (o) lt = o.pos; }
      if (lt) {
        var gx = lt[0] - x, gz = lt[2] - z, gl = Math.sqrt(gx * gx + gz * gz) || 1;
        var glen = Math.min(gl, 3.2);
        svg('line', { x1: x, y1: z, x2: x + gx / gl * glen, y2: z + gz / gl * glen, stroke: col, 'stroke-width': 1.5, 'stroke-dasharray': '2 3', 'vector-effect': 'non-scaling-stroke' }, g);
      }
      svg('circle', { cx: x, cy: z, r: r, fill: col, stroke: 'var(--bg,#0c0e11)', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }, g);
      svg('path', { d: 'M' + (x + fx * r * 1.7) + ' ' + (z + fz * r * 1.7) + ' L' + (x - fz * r * 0.7) + ' ' + (z + fx * r * 0.7) + ' L' + (x + fz * r * 0.7) + ' ' + (z - fx * r * 0.7) + ' Z', fill: col }, g);
      var t = svg('text', { x: x, y: z + fs * 0.32, 'text-anchor': 'middle', fill: '#0c0e11', 'font-size': fs, 'font-weight': 700, 'font-family': 'Segoe UI, system-ui, sans-serif' }, g);
      t.textContent = k;
      if (a.speaking || self.audioWho() === k) {
        var wx = x + r * 1.3, wz = z - r * 1.6, u = fs * 0.35;
        svg('path', { d: 'M' + wx + ' ' + wz + ' q' + u / 2 + ' ' + (-u) + ' ' + u + ' 0 t' + u + ' 0 t' + u + ' 0', fill: 'none', stroke: col, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }, g);
      }
    });

    // aktivt kamera (oppå de statiske)
    var cams = this.planCams || [];
    var k = null;
    for (var i = 0; i < cams.length; i++) if (cams[i].clips.indexOf(seg.clip) >= 0) { k = cams[i]; break; }
    var info = k ? { name: k.name, focal: st.focal, legal: k.legal } : { name: '', focal: st.focal, legal: false };
    this.drawCamGlyph(svg('g', null, g), st.camPos, st.camTarget, true, info, fs, ax);
  };
  Editor.prototype.audioWho = function () {
    var v = this.variant, t = this.time, who = null;
    if (!v || !v.audio) return null;
    v.audio.forEach(function (a) { if (t >= a.start && t < a.end) who = a.who; });
    return who;
  };

  /* ---------------------------------------------------------------------
     Offentlig API
     --------------------------------------------------------------------- */
  function initEditing(containerEl, stageApi) {
    if (stageApi === undefined) stageApi = Film.stage3d;
    shared.eds++;
    registerShots();
    var ed = new Editor(containerEl || null, stageApi || null);
    return {
      mount: function (demoId, hostEl, opts) { try { return ed.mount(demoId, hostEl, opts); } catch (e) { warn('mount feilet', e); return false; } },
      unmount: function () { try { ed.unmount(); } catch (e) { warn('unmount feilet', e); } },
      play: function () { ed.play(); },
      pause: function () { ed.pause(); },
      toggle: function () { ed.toggle(); },
      restart: function () { ed.restart(); },
      seek: function (s) { ed.seek(s); },
      setVariant: function (k) { if (k == null) return; ed.setVariant(k); },
      setLoop: function (b) { ed.setLoop(b); },
      setLabels: function (b) { ed.setLabels(b); },
      getState: function () { return ed.getState(); },
      on: function (t, f) { ed.on(t, f); },
      off: function (t, f) { ed.off(t, f); },
      dispose: function () { try { ed.dispose(); } catch (e) { warn('dispose feilet', e); } },
      // tillegg utover kontrakten (valgfrie å bruke)
      setSpeed: function (s) { ed.setSpeed(s); },
      setTopView: function (b) { ed.setPlanVisible(b); }
    };
  }

  Film.editing = {
    initEditing: initEditing,
    demos: DEMOS
  };
})();
