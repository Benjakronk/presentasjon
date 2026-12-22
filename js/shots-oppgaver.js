/* Filmens virkemidler – shots-oppgaver.js
 * Eksempelbildene til fotooppgavene (oppgaver.html og oppgave.html). Alle id-er begynner med «opg-».
 * Bygger på Film.shots (shots.js), som må lastes først. Bildene som ender på -feil viser en vanlig feil
 * og brukes sammen med et bilde der det samme er gjort bedre.
 */
(function () {
  'use strict';
  if (!window.Film || !Film.shots) return;

  var REN = { enabled: true };                       // ingen hjelpestreker på eksempelbildene
  var BORTE = { visible: false };
  function T(t) { return { title: t, sub: null }; }

  /* Ada foran på plassen, uten Bo og blomsterkrukka i veien */
  var BASE = { id: 'opg-base', label: null, view: 'split', actors: { B: BORTE }, props: { krukke: BORTE }, overlay: REN };

  var KAFE_A = { pos: [-6.8, 0, 2], rotY: 90, pose: 'sitte', look: 'B' };
  var KAFE_B = { pos: [-5.2, 0, 2], rotY: -90, pose: 'sitte', look: 'A', visible: true };

  function ada(id, tittel, cam, mer) {
    var o = { id: id, extends: 'opg-base', label: T(tittel), camera: cam };
    for (var k in (mer || {})) o[k] = mer[k];
    return o;
  }

  Film.shots.register([
    BASE,

    /* ---------- landingssiden ---------- */
    ada('opg-fotograf', 'Fotograf og modell', { pos: [0.3, 1.5, 4.6], target: [0.05, 1.12, 0], focal: 42 }, {
      actors: { A: { pos: [1.15, 0, -0.35], rotY: -62, mood: 'glad', look: 'B' },
                B: { visible: true, pos: [-0.95, 0, 0.35], rotY: 104, pose: 'staa', hold: 'telefon', look: [-0.3, 1.2, 0.3] } } }),

    /* ---------- oppgave 1 ---------- */
    ada('opg-total', 'Total', { pos: [0.35, 1.4, 5.0], target: [0, 0.9, 0], focal: 40, rig: 'dolly' }),
    ada('opg-total-feil', 'Føttene er kuttet', { pos: [0.35, 1.4, 5.0], target: [0, 1.28, 0], focal: 50, rig: 'dolly' }),
    ada('opg-halvnaer-feil', 'Hodet er kuttet', { pos: [0.35, 1.4, 2.3], target: [0, 1.17, 0], focal: 50, rig: 'dolly' }),
    ada('opg-naer', 'Nærbilde', { pos: [0.2, 1.57, 2.2], target: [0, 1.56, 0], focal: 85, rig: 'dolly' }),
    ada('opg-naer-feil', 'For mye tak over hodet', { pos: [0.2, 1.57, 2.2], target: [0, 1.76, 0], focal: 72, rig: 'dolly' }),
    ada('opg-munn', 'Ultranær av munnen', { pos: [0, 1.5, 0.66], target: [0, 1.5, 0.1], focal: 115, rig: 'dolly' }, {
      actors: { A: { mood: 'glad' } } }),

    /* ---------- oppgave 2: beskjeden på mobilen ---------- */
    ada('opg-beskjed-total', 'Total', { pos: [1.5, 1.45, 4.6], target: [0.25, 0.92, 0], focal: 38 }, {
      actors: { A: { rotY: 15, hold: 'telefon', mood: 'trist', look: [0.1, 1.05, 0.5] } } }),
    ada('opg-beskjed-naer', 'Nærbilde', { pos: [0.35, 1.52, 2.0], target: [0.02, 1.55, 0], focal: 75 }, {
      actors: { A: { rotY: 0, hold: 'telefon', mood: 'trist', look: [0.1, 1.05, 0.7] } } }),
    ada('opg-beskjed-detalj', 'Ultranær', { pos: [-0.62, 1.42, 0.62], target: [-0.17, 1.08, 0.3], focal: 70, dof: { focus: 0.62, blur: 0.6 } }, {
      actors: { A: { rotY: 0, hold: 'telefon', mood: 'trist', look: [0.1, 1.05, 0.5] } } }),

    /* ---------- oppgave 3: samme utsnitt, tre høyder ---------- */
    ada('opg-normal', 'Normalperspektiv', { pos: [0, 1.55, 3.4], target: [0, 1.17, 0], focal: 46 }),
    ada('opg-frosk', 'Froskeperspektiv', { pos: [0.2, 0.2, 1.75], target: [0, 1.2, 0], focal: 29 }),
    ada('opg-frosk-feil', 'Ikke lavt nok', { pos: [0, 1.12, 3.2], target: [0, 1.17, 0], focal: 44 }),
    ada('opg-fugl', 'Fugleperspektiv', { pos: [0, 3.5, 2.7], target: [0, 1.16, 0], focal: 58, rig: 'kran' }),
    ada('opg-fugl-feil', 'Ikke høyt nok', { pos: [0, 1.85, 3.3], target: [0, 1.17, 0], focal: 46 }),

    /* ---------- oppgave 4 ---------- */
    ada('opg-ovenfra', 'Rett ovenfra', { pos: [-6, 3.3, 2.02], target: [-6, 0.7, 2], focal: 40, rig: 'kran' }, {
      actors: { A: KAFE_A, B: KAFE_B }, props: { krukke: BORTE, brev: { visible: true, pos: [-5.85, 0.76, 1.85], rotY: 25 } } }),
    ada('opg-ovenfra-feil', 'Ikke rett ovenfra', { pos: [-6, 2.2, 4.0], target: [-6, 0.8, 2], focal: 38 }, {
      actors: { A: KAFE_A, B: KAFE_B }, props: { krukke: BORTE, brev: { visible: true, pos: [-5.85, 0.76, 1.85], rotY: 25 } } }),
    ada('opg-skraa-feil', 'Litt skjevt', { pos: [0.5, 1.3, 3.2], target: [0, 1.3, 0], focal: 35, roll: 4 }),
    ada('opg-ots-feil', 'Skulderen mangler', { pos: [0.95, 1.7, 2.6], target: [0.35, 1.5, 0], focal: 50 }, {
      actors: { A: { look: 'B' }, B: { visible: true, pos: [0, 0, 2.4], rotY: 180, pose: 'staa', look: 'A' } } }),
    ada('opg-pov', 'Subjektivt kamera', { pos: [0, 1.62, 0.2], target: [-0.1, 0.95, 0.5], focal: 26, rig: 'hand', handheld: 0.3 }, {
      actors: { A: { rotY: 0, hold: 'telefon' } } }),

    /* ---------- oppgave 5: bamsen ---------- */
    ada('opg-ting-vanlig', 'Bamsen, vanlig bilde', { pos: [1.8, 1.5, 3.6], target: [1.6, 0.2, 1.6], focal: 45 }, {
      actors: { A: BORTE, B: BORTE }, props: { krukke: BORTE, sokkel: { visible: false, pos: [0, -4, 0] }, bamse: { visible: true, pos: [1.6, 0, 1.6] } } }),
    ada('opg-ting-mektig', 'Bamsen virker mektig', { pos: [1.72, 0.05, 2.22], target: [1.6, 0.24, 1.6], focal: 26 }, {
      actors: { A: BORTE, B: BORTE }, props: { krukke: BORTE, sokkel: { visible: false, pos: [0, -4, 0] }, bamse: { visible: true, pos: [1.6, 0, 1.6] } },
      light: { env: 'skumring' } }),
    ada('opg-ting-ensom', 'Bamsen virker ensom', { pos: [0.9, 3.8, 4.9], target: [0.8, 0, 1.35], focal: 35, rig: 'kran' }, {
      actors: { A: BORTE, B: BORTE }, props: { krukke: BORTE, lykt1: BORTE, sokkel: { visible: false, pos: [0, -4, 0] }, bamse: { visible: true, pos: [1.6, 0, 1.6] } } }),

    /* ---------- oppgave 6 ---------- */
    { id: 'opg-tredjedel-feil', extends: 'komp-tredjedel', label: T('Øynene ligger for lavt'), overlay: { thirds: false },
      actors: { B: BORTE }, camera: { pos: [0.55, 1.4, 3.2], target: [0.55, 1.78, 0] } },

    /* ---------- oppgave 7 ---------- */
    ada('opg-negativt', 'Negativt rom', { pos: [-1.2, 0.35, -5.0], target: [-1.9, 2.0, 1.0], focal: 32 }, {
      actors: { A: { pos: [-3.3, 0, 0.8], rotY: 170, look: null } }, props: { krukke: BORTE, lykt1: BORTE, bord: BORTE, stolV: BORTE, stolO: BORTE, kopp: BORTE } }),
    ada('opg-negativt-feil', 'Rommet er fullt', { pos: [-1.5, 1.5, 6.0], target: [-1.9, 1.6, 0], focal: 35 }, {
      actors: { A: { rotY: 0, look: null }, B: KAFE_B } }),

    /* ---------- oppgave 8 ---------- */
    ada('opg-linjer-feil', 'Linjene leder bort', { pos: [12.6, 1.4, 5.6], target: [16.4, 1.3, 0], focal: 35 }, {
      actors: { A: { pos: [15.2, 0, 1.5], rotY: -35, look: 'kamera' } } }),
    { id: 'opg-symmetri-feil', extends: 'komp-symmetri', label: T('Nesten symmetrisk'), overlay: { centerline: false },
      camera: { pos: [1.6, 1.5, 8.6], target: [0.5, 1.6, -9], roll: 2 } },

    /* ---------- oppgave 9 ---------- */
    ada('opg-flat', 'Et flatt bilde', { pos: [-3.3, 1.45, -4.6], target: [-3.3, 0.93, -8.8], focal: 35 }, {
      actors: { A: { pos: [-3.3, 0, -8.5], rotY: 0 } }, props: { krukke: BORTE, benk: BORTE } }),

    /* ---------- oppgave 10 ---------- */
    ada('opg-trygg', 'Trygg og glad', { pos: [0.55, 1.5, 2.6], target: [0.35, 1.38, 0], focal: 50 }, {
      actors: { A: { mood: 'glad', rotY: 15, look: 'kamera' } }, light: { env: 'dag' } }),
    ada('opg-fanget', 'Fanget', { pos: [0.1, 1.5, -12.4], target: [0, 1.42, -9], focal: 44, roll: 7 }, {
      actors: { A: { pos: [0, 0, -9.7], rotY: 180, mood: 'redd', look: 'kamera' } } }),
    ada('opg-sjef', 'Viktig', { pos: [0, 0.75, -3.6], target: [0, 1.5, -7.5], focal: 34 }, {
      actors: { A: { pos: [0, 0, -7.4], rotY: 0, look: 'kamera' } }, props: { krukke: BORTE, lykt1: BORTE, benk: BORTE } }),
    ada('opg-skjuler', 'Hva skjuler han?', { pos: [0.55, 1.6, 2.3], target: [0.35, 1.45, 0], focal: 50 }, {
      actors: { A: BORTE, B: { visible: true, pos: [0, 0, 0], rotY: 150, pose: 'staa', look: null } },
      light: { env: 'skumring' } }),

    /* ---------- oppgave 11: «Noe er borte» ---------- */
    ada('opg-fortelling-1', 'Bilde 1', { pos: [-3, 3.2, 13], target: [-2.6, 1.9, 0], focal: 30 }, {
      actors: { A: { pos: [-1.4, 0, -6.6], rotY: 0, look: null }, B: BORTE } }),
    ada('opg-fortelling-2', 'Bilde 2', { pos: [-0.6, 1.45, -2.9], target: [-1.8, 0.95, -6.8], focal: 38 }, {
      actors: { A: { pos: [-1.5, 0, -6.55], rotY: 200, look: [-2, 0.45, -7.5], mood: 'redd' } } }),
    ada('opg-fortelling-3', 'Bilde 3', { pos: [-1.3, 1.56, -4.3], target: [-1.5, 1.55, -6.5], focal: 82 }, {
      actors: { A: { pos: [-1.5, 0, -6.5], rotY: 0, look: [-3, 1.3, -4], mood: 'redd' } } }),
    ada('opg-fortelling-4', 'Bilde 4', { pos: [-0.6, 5.2, 4.3], target: [-1.0, 0.2, 0], focal: 32, rig: 'kran' }, {
      actors: { A: { rotY: 30, pose: 'staa', mood: 'trist', look: null } } }),
    ada('opg-fortelling-5', 'Bilde 5', { pos: [-7.3, 0.98, 3.3], target: [-5.5, 0.92, 1.0], focal: 32, dof: { focus: 1.75, blur: 0.8 } }, {
      actors: { A: { pos: [-0.35, 0, -2.0], rotY: 120, mood: 'trist', look: null } },
      props: { krukke: BORTE, kopp: BORTE, bamse: { visible: true, pos: [-6.1, 0.75, 2.0] } } })
  ]);
})();
