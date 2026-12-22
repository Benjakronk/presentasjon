/* Filmens virkemidler – shots-prove.js
 * Egne bilder til kunnskapstesten (prove.html). Rene data, prefiks «prv-».
 * Lastes etter js/shots.js. Koordinater og felt er forklart der.
 */
window.Film = window.Film || {};
(function () {
  'use strict';
  if (!Film.shots) return;

  var merge = Film.shots.merge;
  var BASE = { label: null, view: 'camera', overlay: { enabled: false }, light: { showRig: false } };
  function reg(id, o) { o = merge(BASE, o); o.id = id; Film.shots.register(o); }

  var SKJULT = { visible: false };
  var OFF = { on: false, intensity: 0 };
  function bo(pos, rotY, o) { return merge({ pos: pos, rotY: rotY, pose: 'staa', look: 'kamera', visible: true }, o || {}); }
  function ada(pos, rotY, o) { return merge({ pos: pos, rotY: rotY, pose: 'staa', look: 'kamera' }, o || {}); }

  /* ---------- De seks utsnittene: Bo i alleen ---------- */
  var ALLE = { A: SKJULT, B: bo([12, 0, 0], -90) };
  /* sola står bak alleen, så ansiktet får et mykt lys forfra */
  function mykt(pos, target, styrke) { return { key: { on: true, pos: pos, intensity: styrke || 0.9, color: '#fff4e0', soft: 1, target: target } }; }
  var ALLELYS = mykt([8.6, 3.0, 2.4], 'B', 1.9);
  reg('prv-ut-ultratotal', { camera: { pos: [-15, 5.5, 3], target: [6, 2.4, 0], focal: 24 }, actors: ALLE, light: ALLELYS });
  reg('prv-ut-total',      { camera: { pos: [7.2, 1.45, 0.3], target: [12, 1.0, 0], focal: 35 }, actors: ALLE, light: ALLELYS });
  reg('prv-ut-halvtotal',  { camera: { pos: [8.1, 1.55, 0.3], target: [12, 1.27, 0], focal: 50 }, actors: ALLE, light: ALLELYS });
  reg('prv-ut-halvnaer',   { camera: { pos: [9.55, 1.65, 0.25], target: [12, 1.55, 0], focal: 50 }, actors: ALLE, light: ALLELYS });
  reg('prv-ut-naer',       { camera: { pos: [9.6, 1.72, 0.15], target: [12, 1.71, 0], focal: 85 }, actors: ALLE, light: ALLELYS });
  reg('prv-ut-ultranaer',  { camera: { pos: [11.36, 1.72, 0], target: [11.9, 1.72, 0], focal: 110 }, actors: ALLE, light: ALLELYS });

  /* ---------- Hele Ada og stedet rundt henne ---------- */
  var LYKT = { A: ada([1.2, 0, -2.4], 15), B: SKJULT };
  reg('prv-ada-ultratotal', { camera: { pos: [-9, 4.5, 24], target: [0, 2.6, -2], focal: 24 }, actors: LYKT });
  reg('prv-ada-total',      { camera: { pos: [2.6, 1.4, 3.6], target: [1.35, 1.05, -2.4], focal: 42 }, actors: LYKT, props: { krukke: { visible: false } } });
  reg('prv-ada-halvtotal',  { camera: { pos: [2.1, 1.45, 1.2], target: [1.25, 1.18, -2.4], focal: 50 }, actors: LYKT, props: { krukke: { visible: false } } });
  reg('prv-ada-halvnaer',   { camera: { pos: [1.7, 1.5, -0.2], target: [1.22, 1.4, -2.4], focal: 50 }, actors: LYKT, props: { krukke: { visible: false } } });

  /* ---------- Seks kameravinkler: Ada (og Bo) på plassen ---------- */
  var P = [-1.6, 0, 0.8];
  var VI = { A: ada(P, 0), B: SKJULT };
  reg('prv-vi-normal', { camera: { pos: [-1.2, 1.55, 4.4], target: [-1.5, 1.3, 0.8], focal: 42 }, actors: VI });
  reg('prv-vi-fugl',   { camera: { pos: [-0.6, 4.6, 4.6], target: [-1.6, 0.9, 0.8], focal: 42 }, actors: VI });
  reg('prv-vi-frosk',  { camera: { pos: [-1.2, 0.18, 2.6], target: [-1.6, 1.12, 0.8], focal: 28 }, actors: VI });
  reg('prv-vi-ovenfra', { camera: { pos: [-1.6, 6.5, 0.95], target: [-1.6, 0, 0.8], focal: 38 }, actors: VI });
  reg('prv-vi-skraa',  { camera: { pos: [-1.2, 1.5, 4.2], target: [-1.5, 1.3, 0.8], focal: 42, roll: -20 }, actors: VI });
  reg('prv-vi-skulder', {
    camera: { pos: [-0.55, 1.66, 3.45], target: [0.18, 1.55, 0], focal: 50, dof: { focus: 3.45, blur: 0.5 } },
    actors: { A: { pos: [0, 0, 2.4], rotY: 180, look: 'B' }, B: bo([0, 0, 0], 0, { look: 'A' }) }
  });

  /* ---------- Samme gutt, fire vinkler ---------- */
  var BP = { A: SKJULT, B: bo([0, 0, 0], 0) };
  reg('prv-bo-normal', { camera: { pos: [0.3, 1.65, 3.7], target: [0.05, 1.32, 0], focal: 42 }, actors: BP });
  reg('prv-bo-frosk',  { camera: { pos: [0.3, 0.18, 2.0], target: [0, 1.2, 0], focal: 28 }, actors: BP });
  reg('prv-bo-fugl',   { camera: { pos: [0.6, 5.2, 4.0], target: [0, 0.9, 0], focal: 38 }, actors: BP });
  reg('prv-bo-skraa',  { camera: { pos: [0.3, 1.65, 3.7], target: [0.05, 1.35, 0], focal: 42, roll: 20 }, actors: BP });

  /* ---------- Kamerabevegelser som bilderekker ---------- */
  [0.12, 0.9, 1.68].forEach(function (y, i) {
    reg('prv-tilt-' + (i + 1), { camera: { pos: [0.5, 1.2, 3.4], target: [0, y, 0], focal: 52 }, actors: BP, props: { krukke: { visible: false } } });
  });
  var KRUK = { krukke: { visible: false } };
  var FORAN = { A: ada([0, 0, 0], 0), B: SKJULT };
  reg('prv-inn-start',   { camera: { pos: [0, 1.5, 7], target: [0, 1.4, 0], focal: 28 }, actors: FORAN, props: KRUK });
  reg('prv-inn-zoom',    { camera: { pos: [0, 1.5, 7], target: [0, 1.4, 0], focal: 89 }, actors: FORAN, props: KRUK });
  reg('prv-inn-kjoring', { camera: { pos: [0, 1.5, 2.2], target: [0, 1.4, 0], focal: 28 }, actors: FORAN, props: KRUK });
  reg('prv-dz-start',    { camera: { pos: [0, 1.5, 7], target: [0, 1.4, 0], focal: 80 }, actors: merge(FORAN, { A: { mood: 'redd' } }), props: KRUK });
  reg('prv-dz-slutt',    { camera: { pos: [0, 1.5, 1.95], target: [0, 1.4, 0], focal: 22.3 }, actors: merge(FORAN, { A: { mood: 'redd' } }), props: KRUK });

  /* ---------- Samme øyeblikk, to utsnitt ---------- */
  var TRIST = { A: ada([-3, 0, -1], 10, { mood: 'trist' }), B: SKJULT };
  reg('prv-trist-vid',  { camera: { pos: [-3, 3.6, 17], target: [-2, 3.2, -1], focal: 28 }, actors: TRIST, light: { env: 'skumring' } });
  reg('prv-trist-naer', { camera: { pos: [-2.75, 1.57, 1.3], target: [-3, 1.56, -1], focal: 85 }, actors: TRIST, light: merge(mykt([-1.6, 2.2, 1.6], 'A', 0.55), { env: 'skumring' }) });

  /* ---------- Klikk i bildet ---------- */
  reg('prv-klikk-blikkrom', {
    camera: { pos: [-0.46, 1.66, 2.7], target: [-0.46, 1.6, 0], focal: 50 },
    actors: { A: SKJULT, B: bo([0, 0, 0], -72, { look: null }) } });
  reg('prv-klikk-dybde', {
    camera: { pos: [-1.5, 0.95, 5.8], target: [0.2, 1.0, 0], focal: 35 },
    actors: { A: ada([3.1, 0, -5.5], -15), B: bo([0.1, 0, 0], -8) },
    props: { krukke: { pos: [-1.35, 0, 2.6] }, lykt1: { visible: false } } });
  reg('prv-klikk-tredjedel', {
    camera: { pos: [0, 1.42, 3.0], target: [0, 1.4, 0], focal: 42 },
    actors: { A: { rotY: 62, look: null }, B: SKJULT }, props: KRUK });

  /* ---------- Lys på Bo ---------- */
  function paaBo(light) { return merge(light, { showRig: false, key: { target: 'B' }, fill: { target: 'B' }, back: { target: light.back.target === 'kamera' ? 'kamera' : 'B' } }); }
  var LYSCAM = { pos: [0, 1.65, 2.5], target: [0, 1.56, 0], focal: 50 };
  [['highkey', 'lys-highkey'], ['lowkey', 'lys-lowkey'], ['motlys', 'lys-motlys'], ['varm', 'lys-varm']].forEach(function (p) {
    reg('prv-lys-' + p[0], { camera: LYSCAM, actors: BP, light: paaBo(Film.shots.get(p[1]).light) });
  });

  /* ---------- Hvem kan klippes inn etter Ada? ---------- */
  var PAR = { A: ada([-0.8, 0, 0], 90, { look: 'B' }), B: bo([0.8, 0, 0], -90, { look: 'A' }) };
  var KUNB = { A: SKJULT, B: bo([0.8, 0, 0], -90, { look: null }) };
  reg('prv-akse-ada',     { camera: { pos: [-0.4, 1.5, 2.3], target: [-0.5, 1.42, 0], focal: 50 }, actors: { A: PAR.A, B: SKJULT }, props: KRUK });
  reg('prv-akse-bo-ok',   { camera: { pos: [0.4, 1.65, 2.4], target: [0.5, 1.55, 0], focal: 50 }, actors: KUNB, props: KRUK });
  reg('prv-akse-bo-brudd', { camera: { pos: [0.4, 1.65, -2.4], target: [0.5, 1.55, 0], focal: 50 }, actors: KUNB, props: KRUK, light: mykt([-1, 2.4, -2.2], 'B') });
  reg('prv-akse-bo-front', { camera: { pos: [-1.6, 1.68, 0], target: [0.8, 1.55, 0], focal: 50 }, actors: merge(KUNB, { B: { look: 'kamera' } }), props: KRUK, light: mykt([-2, 2.4, 1.6], 'B') });
  reg('prv-akse-bo-rygg',  { camera: { pos: [3.2, 1.68, 0.1], target: [0.8, 1.55, 0], focal: 50 }, actors: KUNB, props: KRUK });

  /* ---------- Still inn kameraet: 3 utsnitt × 3 vinkler × 3 lys ----------
     Ada står likt og ser like nøytral ut i alle 27. id: prv-kam-<utsnitt>-<vinkel>-<lys> */
  var KAM = {
    total:    { normal: [[0.3, 1.5, 6.6], [0, 0.98, 0], 40], frosk: [[0.5, 0.15, 4.2], [0, 1.25, 0], 30], fugl: [[0.8, 7.2, 7.0], [0, 0.8, 0], 40] },
    halvnaer: { normal: [[0.15, 1.52, 2.3], [0, 1.4, 0], 50], frosk: [[0.15, 0.5, 1.6], [0, 1.4, 0], 40], fugl: [[0.2, 2.9, 1.75], [0, 1.36, 0], 50] },
    naer:     { normal: [[0.08, 1.58, 2.2], [0, 1.56, 0], 85], frosk: [[0.1, 0.85, 1.35], [0, 1.56, 0], 58], fugl: [[0.1, 2.7, 1.45], [0, 1.54, 0], 72] }
  };
  var LYS = {
    lyst: { env: 'dag' },
    lowkey: { env: 'studio', ambient: 0.012, wall: 0, wallGlow: 0,
      key: { on: true, pos: [-2.6, 1.95, -0.2], intensity: 1.6, color: '#fff1dc', soft: 0.05, target: 'A' }, fill: OFF, back: OFF },
    motlys: { env: 'skumring', ambient: 0.03, key: OFF, fill: OFF,
      back: { on: true, pos: [0.6, 2.4, -3], intensity: 2.6, color: '#ffd2a0', soft: 0.3, target: 'A' } }
  };
  Object.keys(KAM).forEach(function (u) {
    Object.keys(KAM[u]).forEach(function (v) {
      Object.keys(LYS).forEach(function (l) {
        var c = KAM[u][v];
        reg('prv-kam-' + u + '-' + v + '-' + l, { camera: { pos: c[0], target: c[1], focal: c[2] }, actors: FORAN, props: KRUK, light: LYS[l] });
      });
    });
  });
})();
