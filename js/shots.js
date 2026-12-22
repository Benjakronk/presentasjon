/* Filmens virkemidler – shots.js (eier: stage)
 * Rent databibliotek: Film.shots. Ingen DOM, ingen lyttere, ingen selvstart.
 * Koordinater: meter, Y opp, rotY i grader (0 = vendt mot +Z, 90 = mot +X).
 * Se PLAN.md §4.5–4.6.
 */
window.Film = window.Film || {};
(function () {
  'use strict';

  var SENSOR = { width: 36, height: 20.25 };

  /* ---------- verdenens ankerpunkter (§4.5) ---------- */
  var world = {
    H: [0, 0, 0],
    axisZ: 2,
    fasadeZ: -9,
    dor: [0, 0, -9],
    rom: { x: [-3, 3], z: [-13, -9], h: 3 },
    klokke: [0, 3.4, -8.9],
    lykt1: [2.5, 0, -3],
    alle: { z: [-2.5, 2.5], x: [6, 10, 14, 18, 22, 26, 30], h: 4 },
    bord: [-6, 0, 2],
    stolV: [-6.8, 0, 2],
    stolO: [-5.2, 0, 2],
    kopp: [-6.2, 0.75, 2.1],
    krukke: [0.8, 0, 3.6],
    benk: [-2, 0, -7.5],
    brev: [-5.8, 0.76, 1.9],
    sokkel: [0, 0, 0],
    maane: [0, 14, -40],
    kafeA: { pos: [-6.8, 0, 2], rotY: 90 },
    kafeB: { pos: [-5.2, 0, 2], rotY: -90 },
    // Målt på figurene i figures.js (ART §2.1): skulderleddet 1,37; hodetopp = øye + 0,155·S (Bo med lue 0,175·S)
    hoyde: { A: { oyne: 1.58, hake: 1.46, skuldre: 1.37, midje: 1.00, knaer: 0.50, topp: 1.735, sittOyne: 1.22 },
             B: { oyne: 1.72, topp: 1.91, sittOyne: 1.327 } }
  };

  /* ---------- hjelpere ---------- */
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) {
    if (Array.isArray(v)) return v.map(clone);
    if (isObj(v)) { var o = {}; for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) o[k] = clone(v[k]); return o; }
    return v;
  }
  /* dyp fletting: objekter flettes, lister og null erstatter. `move` erstattes alltid helt. */
  function merge(base, over, path) {
    if (!isObj(over)) return clone(over);
    var out = isObj(base) ? clone(base) : {};
    for (var k in over) {
      if (!Object.prototype.hasOwnProperty.call(over, k)) continue;
      var v = over[k];
      if (v === undefined) continue;
      if ((path === '' && (k === 'move' || k === 'label')) || !isObj(v) || !isObj(out[k])) out[k] = clone(v);
      else out[k] = merge(out[k], v, path + '.' + k);
    }
    return out;
  }

  /* ---------- standardtilstand ---------- */
  var defaults = {
    id: null,
    extends: null,
    label: null,
    view: 'split',
    camera: {
      pos: [0, 1.5, 6], target: [0, 1.2, 0], focal: 35, roll: 0,
      rig: 'stativ', handheld: 0,
      dof: { focus: null, blur: 0 }          // focus null = avstand til siktepunktet
    },
    actors: {
      A: { pos: [0, 0, 0], rotY: 0, pose: 'staa', mood: 'noytral', look: 'kamera', hold: null,
           visible: true, hideInCamera: false, speaking: false },
      B: { pos: [-5.2, 0, 2], rotY: -90, pose: 'sitte', mood: 'noytral', look: 'A', hold: null,
           visible: true, hideInCamera: false, speaking: false }
    },
    props: {
      dor:     { visible: true },
      klokke:  { visible: true, time: '10:10' },
      lykt1:   { visible: true, pos: [2.5, 0, -3] },
      bord:    { visible: true, pos: [-6, 0, 2] },
      stolV:   { visible: true, pos: [-6.8, 0, 2], rotY: 90 },
      stolO:   { visible: true, pos: [-5.2, 0, 2], rotY: -90 },
      kopp:    { visible: true, pos: [-6.2, 0.75, 2.1] },
      krukke:  { visible: true, pos: [0.8, 0, 3.6] },
      benk:    { visible: true, pos: [-2, 0, -7.5], rotY: 0 },
      brev:    { visible: false, pos: [-5.8, 0.76, 1.9], rotY: 0 },
      sokkel:  { visible: false, pos: [0, 0, 0] },
      suppe:   { visible: false, pos: [0, 0.8, 0] },
      bamse:   { visible: false, pos: [0, 0.8, 0] },
      gravlys: { visible: false, pos: [0, 0.8, 0] },
      ball:    { visible: false, pos: [0.25, 1.0, 0.35] },
      maane:   { visible: false, pos: [0, 14, -40], scale: 1 },
      skinner: { visible: false, pos: [0, 0, 4], rotY: 0 },
      kran:    { visible: false, pos: [3, 0, 4], rotY: 0 }
    },
    light: {
      env: 'dag',
      ambient: null,            // 0..1 overstyrer miljøets
      ambientColor: null,       // utvidelse: farge på omgivelseslyset ('#rrggbb') eller null = miljøets
      key:  { on: false, pos: [-2, 2.6, 2.2], intensity: 1, color: '#fff4e0', soft: 0.3, target: 'A' },
      fill: { on: false, pos: [2.2, 1.6, 2.2], intensity: 0.35, color: '#ffffff', soft: 1, target: 'A' },
      back: { on: false, pos: [1.2, 3.0, -2.2], intensity: 0.8, color: '#ffffff', soft: 0.3, target: 'A' },
      showRig: false,
      // utvidelser (stage): studiovegg bak motivet og glød ved baklyset
      wall: 0,                  // 0..1 synlighet av en studiovegg
      wallZ: -4.6,              // vegg-plan (z)
      wallGlow: 0,              // 0..1 hvor mye veggen lyser selv (lys bakgrunn)
      wallColor: '#d8d4cc',
      haze: 0                   // 0..1 lysdis/glød rundt baklyset
    },
    overlay: {
      enabled: true,
      thirds: false, centerline: false, horizon: false,
      lookroom: false, headroom: false,
      lines: null,
      frames: null,
      depthLabels: false, focusPlane: false,
      angleArc: false, path: false,
      axis: null,
      readout: false,
      ovLabels: false           // utvidelse: forklarende etiketter i oversikten («Synsfelt» m.m.)
    },
    move: null,
    transition: { duration: null, ease: 'inOut' }   // duration i sekunder (null = automatisk)
  };

  /* ---------- felles biter ---------- */
  var QUIZ = { label: null, view: 'camera', overlay: { enabled: false }, light: { showRig: false } };
  function quiz(o) { return merge(QUIZ, o, ''); }
  function L(title, sub) { return { title: title, sub: sub || null }; }

  var KAFE_A = { pos: [-6.8, 0, 2], rotY: 90, pose: 'sitte', look: 'B' };
  var KAFE_B = { pos: [-5.2, 0, 2], rotY: -90, pose: 'sitte', look: 'A' };

  var STUDIO_CAM = { pos: [0, 1.5, 2.4], target: [0, 1.48, 0], focal: 50, roll: 0, rig: 'stativ' };
  var KEY_STD = { on: true, pos: [-2, 2.6, 2.2], intensity: 1.0, color: '#fff4e0', soft: 0.3, target: 'A' };
  var FILL_STD = { on: true, pos: [2.2, 1.6, 2.2], intensity: 0.35, color: '#ffffff', soft: 1, target: 'A' };
  var BACK_STD = { on: true, pos: [1.2, 3.0, -2.2], intensity: 0.8, color: '#ffffff', soft: 0.3, target: 'A' };
  var OFF = { on: false };
  /* trepunktslys: tydelig sidelys (ca. 55° fra kameraaksen), svakt fyll, sterkt baklys bak og over */
  var KEY_TP = { on: true, pos: [-2.6, 2.4, 1.0], intensity: 0.95, color: '#fff4e0', soft: 0.3, target: 'A' };
  var FILL_TP = { on: true, pos: [1.8, 1.5, 2.2], intensity: 0.07, color: '#ffffff', soft: 1, target: 'A' };
  var BACK_TP = { on: true, pos: [1.5, 2.9, -1.6], intensity: 3.5, color: '#ffffff', soft: 0.3, target: 'A' };
  var TP_BASE = { ambient: 0, wall: 1, wallGlow: 0.0, wallColor: '#2a2826' };

  function studio(light) {
    return merge({ env: 'studio', showRig: true, key: OFF, fill: OFF, back: OFF, wall: 1, wallGlow: 0.03, wallZ: -4.6, wallColor: '#4a4743' }, light, '');
  }

  var HIGHKEY = studio({
    key: merge(KEY_STD, { intensity: 1.0 }, ''),
    fill: merge(FILL_STD, { intensity: 0.8 }, ''),
    back: merge(BACK_STD, { intensity: 0.5 }, ''),
    ambient: 0.5, ambientColor: '#fff6ea', wall: 1, wallGlow: 0.7, wallColor: '#efe9df'
  });
  var LOWKEY = studio({
    // AD r2 pkt. 7: hard key fra siden med full styrke, ingen fyll og ingen ambient – skyggesiden går i svart
    key: { on: true, pos: [-2.3, 2.3, -0.35], intensity: 1.35, color: '#fff1dc', soft: 0.04, target: 'A' },
    fill: { on: false, intensity: 0 },
    back: { on: false, intensity: 0 },
    ambient: 0, wall: 1, wallGlow: 0, wallColor: '#1c1b1a'
  });

  /* hvile: langsom sirkling, radius 16, høyde 6. Buen holder seg foran fasaden (±120°),
     slik at kameraet aldri havner bak bygningen; bevegelsen går fram og tilbake. */
  function circleKeys(r, h, n, a0, a1) {
    var keys = [];
    for (var i = 0; i <= n; i++) {
      var a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
      keys.push({ t: i / n, pos: [+(r * Math.sin(a)).toFixed(3), h, +(r * Math.cos(a)).toFixed(3)] });
    }
    return keys;
  }

  /* ---------- innebygde shotter ---------- */
  var list = [
    /* Del 0 */
    { id: 'hook-liten', label: null, view: 'camera',
      camera: { pos: [0, 9, 16], target: [0, 0.8, 0], focal: 24 },
      actors: { A: { look: null } } },
    { id: 'hook-mektig', label: null, view: 'camera',
      camera: { pos: [0.6, 0.35, 2.2], target: [0, 1.45, 0], focal: 24 },
      actors: { A: { mood: 'sint' } },
      transition: { duration: 3.0 } },
    { id: 'intro-oversikt', label: L('Kamera og synsfelt'), view: 'overview',
      camera: { pos: [0, 1.5, 6], target: [0, 1.2, 0], focal: 35 },
      overlay: { ovLabels: true } },
    { id: 'intro-delt', extends: 'intro-oversikt', view: 'split', label: L('Oversikt og kamerabilde') },

    /* Del 1 – utsnitt (dolly langs Z) */
    { id: 'utsnitt-ultratotal', label: L('Ultratotal', 'extreme long shot'),
      camera: { pos: [0, 5, 30], target: [0, 3, 0], focal: 24, rig: 'dolly' },
      overlay: { readout: true } },
    { id: 'utsnitt-total', label: L('Total', 'long shot'),
      camera: { pos: [0.35, 1.5, 7.5], target: [0, 1.0, 0], focal: 35, rig: 'dolly' },
      overlay: { readout: true } },
    { id: 'utsnitt-halvtotal', label: L('Halvtotal', 'medium long shot'),
      camera: { pos: [0.35, 1.5, 3.46], target: [0, 1.18, 0], focal: 50, rig: 'dolly' },
      overlay: { readout: true } },
    { id: 'utsnitt-halvnaer', label: L('Halvnær', 'medium shot'),
      camera: { pos: [0.35, 1.5, 2.2], target: [0, 1.4, 0], focal: 50, rig: 'dolly' },
      overlay: { readout: true } },
    { id: 'utsnitt-naer', label: L('Nærbilde', 'close-up'),
      camera: { pos: [0.2, 1.57, 2.2], target: [0, 1.56, 0], focal: 85, rig: 'dolly' },
      actors: { A: { mood: 'trist' } },
      overlay: { readout: true } },
    { id: 'utsnitt-ultranaer', label: L('Ultranær', 'extreme close-up'),
      camera: { pos: [0, 1.58, 0.64], target: [0, 1.58, 0.1], focal: 115, rig: 'dolly' },
      actors: { A: { mood: 'trist' } },
      overlay: { readout: true } },
    { id: 'utsnitt-stige', label: L('Fra ultratotal til ultranær'),
      camera: { pos: [0.35, 1.45, 3.6], target: [0, 1.2, 0], focal: 35, rig: 'dolly' },
      actors: { A: { mood: 'noytral' } },
      overlay: { readout: true, frames: [
        { label: 'Halvtotal', center: [0, 1.15, 0], height: 1.40 },
        { label: 'Halvnær', center: [0, 1.40, 0], height: 0.90 },
        { label: 'Nær', center: [0, 1.56, 0], height: 0.52 },
        { label: 'Ultranær', center: [0, 1.58, 0], height: 0.13 }
      ] },
      transition: { duration: 3.5 } },

    /* Del 2 – vinkler */
    { id: 'vinkel-normal', label: L('Normalperspektiv', 'eye level'),
      camera: { pos: [0, 1.55, 4], target: [0, 1.3, 0], focal: 35 },
      overlay: { angleArc: true, horizon: true } },
    { id: 'vinkel-fugl', label: L('Fugleperspektiv', 'high angle'),
      camera: { pos: [0, 4.2, 3.6], target: [0, 1.0, 0], focal: 35, rig: 'kran' },
      actors: { A: { mood: 'redd' } },
      overlay: { angleArc: true, horizon: true } },
    { id: 'vinkel-frosk', label: L('Froskeperspektiv', 'low angle'),
      camera: { pos: [0, 0.15, 1.6], target: [0, 1.1, 0], focal: 28 },
      actors: { A: { mood: 'sint' } },
      overlay: { angleArc: true, horizon: true } },
    { id: 'vinkel-overhead', label: L('Rett ovenfra', 'overhead'),
      camera: { pos: [0, 9, 0.2], target: [0, 0, 0], focal: 35, rig: 'kran' },
      overlay: { angleArc: true, horizon: true } },
    { id: 'vinkel-skraa', label: L('Skråstilt kamera', 'Dutch angle'),
      camera: { pos: [0.5, 1.3, 3.2], target: [0, 1.3, 0], focal: 35, roll: 22 },
      overlay: { angleArc: true, horizon: true } },
    { id: 'vinkel-ots', label: L('Over skulderen', 'over the shoulder'),
      camera: { pos: [0.5, 1.75, 3.3], target: [-0.15, 1.5, 0], focal: 50, dof: { focus: 3.3, blur: 0.55 } },
      actors: { A: { look: 'B' }, B: { pos: [0, 0, 2.4], rotY: 180, pose: 'staa', look: 'A' } },
      overlay: { angleArc: true, horizon: true } },
    { id: 'vinkel-pov', label: L('Subjektivt kamera', 'point of view, POV'),
      camera: { pos: [0, 1.72, 2.3], target: [0, 1.55, 0], focal: 35, rig: 'hand', handheld: 0.4 },
      actors: { A: { look: 'kamera' }, B: { pos: [0, 0, 2.4], rotY: 180, pose: 'staa', look: 'A', hideInCamera: true } },
      overlay: { angleArc: true, horizon: true } },

    /* Pause 1 – kviss a–d */
    quiz({ id: 'quiz-a',
      camera: { pos: [0, 1.72, 2.3], target: [0, 1.55, 0], focal: 50 },
      actors: { A: KAFE_A, B: { pos: [0, 0, 0], rotY: 0, pose: 'staa', look: 'kamera' } } }),
    quiz({ id: 'quiz-b',
      camera: { pos: [0.5, 0.1, 7.4], target: [0.5, 1.05, 5.0], focal: 20 },
      actors: { A: KAFE_A, B: { pos: [0.5, 0, 5.0], rotY: 0, pose: 'staa', look: 'kamera', mood: 'sint' } },
      props: { lykt1: { visible: false }, krukke: { visible: false } } }),
    quiz({ id: 'quiz-c',
      // Ada løfter koppen (figures.js H_ITEMS.kopp): sett skrått fra hankesida i kopphøyde, slik at
      // hankebuen, fingrene rundt den og tommelen oppå synes. Grunn skarphet demper bakgrunnen.
      camera: { pos: [-5.846, 1.036, 2.567], target: [-6.362, 0.8700, 2.173], focal: 101, dof: { focus: 0.67, blur: 1.5 } },
      // sola står høyt til venstre: hånda og koppen får lys- og skyggeside, og genseren bak ligger i skygge.
      // varmt baklys gir glød langs tommelen og håndkanten; fyllyset står lavt så glasuren får en myk stripe
      light: { ambient: 0.46, sun: { pos: [-3, 9, 10], intensity: 4.0 }, fill: { on: true, pos: [-4.7, 0.55, 3.3], intensity: 0.12, color: '#ffeedd', soft: 1, target: [-6.45, 0.82, 2.1] }, back: { on: true, pos: [-8.1, 2.1, 0.7], intensity: 0.40, color: '#ffd9a8', soft: 0.3, target: 'A' } },
      actors: { A: merge(KAFE_A, { hold: 'kopp', look: 'B' }, ''), B: KAFE_B },
      props: { kopp: { visible: false } } }),
    quiz({ id: 'quiz-d',
      camera: { pos: [-2, 5.6, 5.0], target: [-2, 0.7, 1], focal: 35 },
      actors: { A: { pos: [-2, 0, 1], rotY: 0, look: 'kamera' }, B: { visible: false } },
      light: { env: 'skumring' } }),

    /* Del 3 – kamerabevegelse */
    { id: 'bev-panorering', label: L('Panorering', 'pan'),
      camera: { pos: [0, 1.5, 7], target: [-4, 1.2, 0], focal: 35 },
      actors: { A: { pos: [-4, 0, 0], rotY: 90, pose: 'gaa', look: null } },
      overlay: { path: true },
      move: { duration: 6, loop: 'pingpong', ease: 'ramp', ramp: 0.13, follow: 'A',
        actors: { A: [ { t: 0, pos: [-4, 0, 0], rotY: 90, pose: 'gaa' }, { t: 1, pos: [4, 0, 0], rotY: 90, pose: 'gaa' } ] } } },
    { id: 'bev-tilt', label: L('Tilt', 'tilt'),
      camera: { pos: [0, 1.5, 5], target: [0, 0.2, 0], focal: 50 },
      overlay: { path: true, angleArc: true },
      move: { duration: 4, loop: 'pingpong', ease: 'inOut',
        camera: [ { t: 0, target: [0, 0.2, 0] }, { t: 1, target: [0, 1.6, 0] } ] } },
    { id: 'bev-kjoring', label: L('Kjøring', 'dolly / tracking'),
      camera: { pos: [0, 1.5, 7], target: [0, 1.5, 0], focal: 35, rig: 'dolly' },
      overlay: { path: true },
      move: { duration: 5, loop: 'pingpong', ease: 'inOut',
        camera: [ { t: 0, pos: [0, 1.5, 7] }, { t: 1, pos: [0, 1.55, 2.0] } ] } },
    { id: 'bev-folge', label: L('Følgekjøring', 'tracking shot'),
      camera: { pos: [-3.5, 1.4, 4.5], target: [-3.5, 1.2, 0], focal: 35, rig: 'dolly' },
      actors: { A: { pos: [-3.5, 0, 0], rotY: 90, pose: 'gaa', look: null } },
      props: { krukke: { visible: false } },
      overlay: { path: true },
      move: { duration: 6, loop: 'pingpong', ease: 'ramp', ramp: 0.13, follow: 'A',
        camera: [ { t: 0, pos: [-3.5, 1.4, 4.5] }, { t: 1, pos: [4.5, 1.4, 4.5] } ],
        actors: { A: [ { t: 0, pos: [-3.5, 0, 0], rotY: 90, pose: 'gaa' }, { t: 1, pos: [4.5, 0, 0], rotY: 90, pose: 'gaa' } ] } } },
    { id: 'bev-kran', label: L('Kran og drone', 'crane / drone'),
      camera: { pos: [0, 1.2, 3.5], target: [0, 1.2, 0], focal: 28, rig: 'kran' },
      actors: { A: { look: null } },
      overlay: { path: true },
      move: { duration: 6, loop: 'pingpong', ease: 'inOut',
        camera: [ { t: 0, pos: [0, 1.2, 3.5] }, { t: 1, pos: [0, 8, 9] } ] } },
    { id: 'bev-stativ', label: L('Stativ', 'tripod'),
      camera: { pos: [0.3, 1.55, 2.6], target: [0, 1.5, 0], focal: 35, rig: 'stativ', handheld: 0 } },
    { id: 'bev-haandholdt', extends: 'bev-stativ', label: L('Håndholdt', 'handheld'),
      camera: { rig: 'hand', handheld: 1 } },
    { id: 'bev-zoom', label: L('Zoom', 'zoom'),
      camera: { pos: [0, 1.5, 7], target: [0, 1.4, 0], focal: 24, rig: 'stativ' },
      overlay: { readout: true },
      move: { duration: 4, loop: 'pingpong', ease: 'inOut',
        camera: [ { t: 0, focal: 24 }, { t: 1, focal: 85 } ] } },
    { id: 'bev-kjoring-sml', label: L('Kjøring', 'dolly'),
      camera: { pos: [0, 1.5, 7], target: [0, 1.4, 0], focal: 24, rig: 'dolly' },
      overlay: { readout: true, path: true },
      move: { duration: 4, loop: 'pingpong', ease: 'inOut',
        camera: [ { t: 0, pos: [0, 1.5, 7] }, { t: 1, pos: [0, 1.5, 2] } ] } },
    { id: 'bev-dollyzoom', label: L('Dolly zoom', 'Vertigo-effekten'),
      camera: { pos: [0, 1.5, 7], target: [0, 1.5, 0], focal: 76, rig: 'dolly' },
      overlay: { readout: true, path: true },
      move: { duration: 5, loop: 'pingpong', ease: 'inOut', dollyZoom: true,
        camera: [ { t: 0, pos: [0, 1.5, 7] }, { t: 1, pos: [0, 1.5, 2.2] } ] } },

    /* Pause 2/3 – hvile */
    { id: 'hvile', label: null, view: 'camera',
      camera: { pos: [-13.856, 6, 8], target: [0, 1, 0], focal: 28, rig: 'kran' },
      actors: { A: { look: null } },
      move: { duration: 60, loop: 'pingpong', ease: 'inOut', camera: circleKeys(16, 6, 24, -120, 120) } },

    /* Del 4 – komposisjon */
    { id: 'komp-sentrert', label: L('Motivet i midten'),
      camera: { pos: [0, 1.45, 3.2], target: [0, 1.35, 0], focal: 35 },
      actors: { A: { rotY: 60, look: null } },
      overlay: { thirds: true } },
    { id: 'komp-tredjedel', extends: 'komp-sentrert', label: L('Tredjedelsregelen', 'rule of thirds'),
      camera: { pos: [0.55, 1.4, 3.2], target: [0.55, 1.27, 0] } },
    { id: 'komp-blikkrom', label: L('Blikkrom', 'lead room'),
      camera: { pos: [0.42, 1.45, 2.4], target: [0.42, 1.4, 0], focal: 50 },
      actors: { A: { rotY: 75, look: null } },
      overlay: { lookroom: true, headroom: true } },
    { id: 'komp-blikkrom-trangt', extends: 'komp-blikkrom', label: L('For lite blikkrom'),
      camera: { pos: [-0.42, 1.45, 2.4], target: [-0.42, 1.4, 0] } },
    { id: 'komp-symmetri', label: L('Symmetri', 'symmetry'),
      camera: { pos: [0, 1.5, 9], target: [0, 1.5, -9], focal: 37 },   // 37 mm: allélykta ved x = 6 holdes ute av høyre bildekant
      actors: { A: { pos: [0, 0, -3], rotY: 0, look: 'kamera' } },
      props: { krukke: { visible: false }, lykt1: { visible: false } },
      overlay: { centerline: true } },
    { id: 'komp-linjer', label: L('Ledende linjer', 'leading lines'),
      camera: { pos: [5, 1.3, 0], target: [16, 1.3, 0], focal: 35 },
      actors: { A: { pos: [16, 0, 0], rotY: -90, look: 'kamera' } },
      overlay: { lines: 'alle' } },
    { id: 'komp-dybde', label: L('Forgrunn, mellomgrunn, bakgrunn'),
      camera: { pos: [1.6, 0.8, 5.8], target: [0, 0.95, 0], focal: 35, dof: { focus: 6.0, blur: 0.8 } },
      actors: { A: { look: 'kamera' }, B: { pos: [-3.4, 0, -5], rotY: 20, pose: 'staa', look: 'kamera' } },
      props: { krukke: { pos: [1.1, 0, 2.6] } },
      overlay: { depthLabels: true } },
    { id: 'komp-ramme', label: L('Ramme i rammen', 'frame within a frame'),
      camera: { pos: [0, 1.45, -12.6], target: [0, 1.4, -4], focal: 30 },
      actors: { A: { pos: [0, 0, -4], rotY: 180, look: 'kamera' } } },
    { id: 'komp-negativt-rom', label: L('Negativt rom', 'negative space'),
      camera: { pos: [-0.75, 0.45, 3.6], target: [-2.6, 4.6, -2], focal: 24 },
      actors: { A: { rotY: 0, look: null } },
      props: { lykt1: { visible: false }, krukke: { visible: false } } },
    { id: 'komp-dof-dyp', label: L('Stor dybdeskarphet', 'deep focus'),
      camera: { pos: [-0.3, 1.5, 2.4], target: [-0.28, 1.5, 0], focal: 85, dof: { focus: 2.45, blur: 0 } },
      actors: { A: { look: 'kamera' }, B: { pos: [-1, 0, -4], rotY: 0, pose: 'staa', look: null } },
      overlay: { focusPlane: true } },
    { id: 'komp-dof-grunn', extends: 'komp-dof-dyp', label: L('Liten dybdeskarphet', 'shallow focus'),
      camera: { dof: { focus: 2.45, blur: 1 } } },
    { id: 'komp-dof-skift', extends: 'komp-dof-dyp', label: L('Fokusskift', 'rack focus'),
      camera: { dof: { focus: 6.6, blur: 1 } } },

    /* Del 5 – lys */
    { id: 'lys-hoved', label: L('Hovedlys', 'key light'), camera: STUDIO_CAM,
      light: studio(merge(TP_BASE, { key: KEY_TP }, '')) },
    { id: 'lys-hoved-fyll', label: L('Hovedlys + fyllys', 'key + fill'), camera: STUDIO_CAM,
      light: studio(merge(TP_BASE, { key: KEY_TP, fill: FILL_TP }, '')) },
    { id: 'lys-trepunkt', label: L('Trepunktslys', 'three-point lighting'), camera: STUDIO_CAM,
      light: studio(merge(TP_BASE, { key: KEY_TP, fill: FILL_TP, back: BACK_TP }, '')) },
    { id: 'lys-highkey', label: L('High-key'), camera: STUDIO_CAM, light: HIGHKEY },
    { id: 'lys-lowkey', label: L('Low-key'), camera: STUDIO_CAM, light: LOWKEY },
    { id: 'lys-hardt', label: L('Hardt lys', 'hard light'), camera: STUDIO_CAM,
      light: studio({ key: merge(KEY_STD, { pos: [-2, 2.4, 2.0], soft: 0 }, ''), ambient: 0.06, wall: 1, wallZ: -1.0, wallGlow: 0.03, wallColor: '#b0aaa0' }) },
    { id: 'lys-mykt', label: L('Mykt lys', 'soft light'), camera: STUDIO_CAM,
      light: studio({ key: merge(KEY_STD, { pos: [-2, 2.4, 2.0], soft: 1 }, ''), ambient: 0.06, wall: 1, wallZ: -1.0, wallGlow: 0.03, wallColor: '#b0aaa0' }) },
    { id: 'lys-motlys', label: L('Motlys og silhuett', 'backlight / silhouette'), camera: STUDIO_CAM,
      light: studio({ back: { on: true, pos: [0, 2.2, -4], intensity: 2.0, color: '#ffffff', soft: 0.5, target: 'kamera' },
                      ambient: 0.015, wall: 1, wallZ: -4.6, wallGlow: 1, wallColor: '#dfe6f0', haze: 0.8 }) },
    { id: 'lys-underlys', label: L('Underlys'), camera: STUDIO_CAM,
      actors: { A: { mood: 'sint' } },
      light: studio({ key: { on: true, pos: [0, 0.3, 0.9], intensity: 1.0, color: '#cfe0ff', soft: 0.2, target: 'A' },
                      ambient: 0.02, wall: 1, wallGlow: 0, wallColor: '#141312' }) },   // mørk vegg: ingen striper bak hodet (AD r2 pkt. 8)
    { id: 'lys-varm', label: L('Varmt lys'), camera: STUDIO_CAM,
      light: studio({ key: merge(KEY_STD, { color: '#ffb46b' }, ''), fill: merge(FILL_STD, { color: '#ffd9b0' }, ''), back: BACK_STD,
                      ambient: 0.12, ambientColor: '#ff9a50', wallColor: '#e0b48a', wallGlow: 0.12 }) },
    { id: 'lys-kald', label: L('Kaldt lys'), camera: STUDIO_CAM,
      light: studio({ key: merge(KEY_STD, { color: '#9fc4ff' }, ''), fill: merge(FILL_STD, { color: '#c4dcff' }, ''), back: BACK_STD,
                      ambient: 0.12, ambientColor: '#5c86d6', wallColor: '#8aa6d0', wallGlow: 0.12 }) },
    { id: 'samspill-trygg', label: L('Trygt'),
      camera: { pos: [0.4, 1.5, 2.4], target: [0.4, 1.4, 0], focal: 50 },
      actors: { A: { mood: 'glad', look: 'kamera' } },
      light: merge(HIGHKEY, { key: { color: '#ffc98f' } }, '') },
    { id: 'samspill-truende', label: L('Truende'),
      camera: { pos: [0.3, 0.5, 1.5], target: [0, 1.45, 0], focal: 24, roll: 12 },
      actors: { A: { mood: 'sint', look: 'kamera' } },
      light: studio({ key: { on: true, pos: [0.4, 0.4, 1.0], intensity: 1.0, color: '#9fc4ff', soft: 0.1, target: 'A' },
                      ambient: 0.03, wall: 0, wallGlow: 0, wallColor: '#55606e' }) },   // AD r1: fasaden med vinduer bak, ikke en flat veggplate

    /* Pause 3 – regissørstolen */
    { id: 'regi-start', label: L('Utgangspunkt'),
      camera: { pos: [0, 1.6, 4], target: [0, 1.4, 0], focal: 35 },
      actors: { A: KAFE_A, B: { pos: [0, 0, 0], rotY: 0, pose: 'staa', look: 'kamera' } } },
    { id: 'regi-farlig', extends: 'regi-start', label: L('Bo virker farlig'),
      camera: { pos: [0.3, 0.4, 1.8], target: [0, 1.6, 0], focal: 24, roll: 10 },
      actors: { B: { mood: 'sint' } },
      light: studio({ key: { on: true, pos: [1.3, 0.45, 0.9], intensity: 1.1, color: '#a9c8ff', soft: 0.1, target: 'B' },
                      ambient: 0.03, wall: 0, wallGlow: 0 }) },
    { id: 'regi-start-ada', label: L('Utgangspunkt'),
      camera: { pos: [0, 1.55, 4], target: [0, 1.3, 0], focal: 35 } },
    { id: 'regi-alene', label: L('Ada virker alene'),
      camera: { pos: [-3, 7, 14], target: [-3.6, 3.4, -1], focal: 28, rig: 'kran' },
      actors: { A: { mood: 'trist', look: null }, B: { visible: false } },
      light: { env: 'skumring' } },

    /* Prøven – kviss e–j */
    quiz({ id: 'quiz-e',
      camera: { pos: [-3.7, 1.45, 3.45], target: [-6.8, 1.2, 2.0], focal: 40 },
      actors: { A: KAFE_A, B: KAFE_B } }),
    quiz({ id: 'quiz-f',
      camera: { pos: [0.3, 1.72, 1.9], target: [0, 1.66, 0], focal: 50, roll: 20 },
      actors: { A: KAFE_A, B: { pos: [0, 0, 0], rotY: 0, pose: 'staa', mood: 'sint', look: 'kamera' } },
      /* low-key på Bo, men natt bak ham: fasaden, vinduene og taklinja heller synlig */
      light: { env: 'natt', ambient: 0.06, showRig: false, wall: 0, wallGlow: 0,
               key: { on: true, pos: [-2.5, 2.0, 0.3], intensity: 1.0, color: '#fff1dc', soft: 0.15, target: 'B' },
               fill: { on: true, pos: [2.2, 1.6, 2.2], intensity: 0.03, color: '#ffffff', soft: 1, target: 'B' },
               back: { on: false, intensity: 0 } } }),
    quiz({ id: 'quiz-g',
      camera: { pos: [0, 1.4, -3], target: [0, 1.3, -9.2], focal: 50 },
      actors: { A: { pos: [0, 0, -9.2], rotY: 0, look: null } },
      light: { env: 'studio', ambient: 0.02, showRig: false,
               key: OFF, fill: OFF,
               back: { on: true, pos: [0, 2, -12], intensity: 2, color: '#fff6e8', soft: 0.5, target: 'A' },
               haze: 1 } }),
    quiz({ id: 'quiz-h',
      camera: { pos: [0.42, 1.45, 2.4], target: [0.42, 1.4, 0], focal: 50 },
      actors: { A: { rotY: -75, look: null } } }),
    quiz({ id: 'quiz-i',
      camera: STUDIO_CAM,
      actors: { A: { mood: 'glad', look: 'kamera' } },
      light: merge(HIGHKEY, { showRig: false, key: { color: '#ffc98f' } }, '') }),
    quiz({ id: 'quiz-j',
      camera: { pos: [0, 1.45, 4.25], target: [0, 1.22, 0], focal: 57 },
      actors: { A: { pos: [-0.8, 0, 0], rotY: 90, look: 'B' }, B: { pos: [0.8, 0, 0], rotY: -90, pose: 'staa', look: 'A' } } })
  ];

  var ORDER = [
    'hook-liten', 'hook-mektig', 'intro-oversikt', 'intro-delt',
    'utsnitt-ultratotal', 'utsnitt-total', 'utsnitt-halvtotal', 'utsnitt-halvnaer', 'utsnitt-naer', 'utsnitt-ultranaer', 'utsnitt-stige',
    'vinkel-normal', 'vinkel-fugl', 'vinkel-frosk', 'vinkel-overhead', 'vinkel-skraa', 'vinkel-ots', 'vinkel-pov',
    'quiz-a', 'quiz-b', 'quiz-c', 'quiz-d',
    'bev-panorering', 'bev-tilt', 'bev-kjoring', 'bev-folge', 'bev-kran', 'bev-stativ', 'bev-haandholdt', 'bev-zoom', 'bev-kjoring-sml', 'bev-dollyzoom',
    'hvile',
    'komp-sentrert', 'komp-tredjedel', 'komp-blikkrom', 'komp-blikkrom-trangt', 'komp-negativt-rom', 'komp-symmetri', 'komp-linjer', 'komp-dybde', 'komp-ramme', 'komp-dof-dyp', 'komp-dof-grunn', 'komp-dof-skift',
    'lys-hoved', 'lys-hoved-fyll', 'lys-trepunkt', 'lys-highkey', 'lys-lowkey', 'lys-hardt', 'lys-mykt', 'lys-motlys', 'lys-underlys', 'lys-varm', 'lys-kald', 'samspill-trygg', 'samspill-truende',
    'regi-start', 'regi-farlig', 'regi-start-ada', 'regi-alene',
    'quiz-e', 'quiz-f', 'quiz-g', 'quiz-h', 'quiz-i', 'quiz-j'
  ];

  /* ---------- register ---------- */
  var store = Object.create(null);

  function register(s) {
    if (Array.isArray(s)) { for (var i = 0; i < s.length; i++) register(s[i]); return; }
    if (!isObj(s) || typeof s.id !== 'string' || !s.id) {
      if (typeof console !== 'undefined') console.warn('[Film] shots.register: shot uten gyldig id ignoreres', s);
      return;
    }
    store[s.id] = clone(s);
  }

  function has(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(store, id); }

  function resolveRaw(id, seen) {
    var s = store[id];
    if (!s) throw new Error('[Film] ukjent shot-id: ' + id);
    seen = seen || {};
    if (seen[id]) throw new Error('[Film] sirkulær extends i shot: ' + id);
    seen[id] = true;
    var base = s.extends ? resolveRaw(s.extends, seen) : defaults;
    return merge(base, s, '');
  }

  function get(id) {
    if (!has(id)) throw new Error('[Film] ukjent shot-id: ' + id);
    var r = resolveRaw(id);
    r.id = id;
    r.extends = store[id].extends || null;
    // sørg for at begge figurer og alle rekvisitter har fullstendige felt
    ['A', 'B'].forEach(function (k) { r.actors[k] = merge(defaults.actors[k], r.actors[k] || {}, 'a'); });
    return r;
  }

  function ids() { return Object.keys(store); }

  register(list);

  Film.shots = {
    SENSOR: SENSOR,
    world: world,
    defaults: defaults,
    order: ORDER.slice(),
    has: has,
    get: get,
    register: register,
    ids: ids,
    /* hjelpere som kan være nyttige for andre moduler */
    vfov: function (focal) { return 2 * Math.atan(SENSOR.height / 2 / focal) * 180 / Math.PI; },
    merge: function (a, b) { return merge(a, b, ''); }
  };
})();
