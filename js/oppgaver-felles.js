/* Felles for oppgaver.html og oppgave.html: lagring, bilder, 3D ved behov, dialog.  → Film.opg */
(function () {
  'use strict';
  var F = window.Film = window.Film || {};
  var D = F.oppgaver;
  var KEY = 'film-fotooppgaver-v1';        // avkryssinger: { stegId: 1 }. Samme nøkkel som den gamle siden.
  var SVAR = 'film-fotooppgaver-svar-v1';  // tekst og valg: { felt: verdi }

  /* ---------- DOM ---------- */
  function h(tag, at, barn) {
    var e = document.createElement(tag);
    for (var k in (at || {})) {
      var v = at[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'class') e.className = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    [].concat(barn === undefined ? [] : barn).forEach(function (b) {
      if (b === null || b === undefined || b === false) return;
      e.appendChild(typeof b === 'string' ? document.createTextNode(b) : b);
    });
    return e;
  }
  var IKON = {
    hake: 'M4 12.5l5.2 5.2L20 7', pil: 'M5 12h13M13 6l6 6-6 6', tilbake: 'M19 12H6M11 6l-6 6 6 6', ned: 'M6 9l6 6 6-6',
    kryss: 'M6 6l12 12M18 6L6 18', kamera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 17a4 4 0 100-8 4 4 0 000 8z', ring: 'M12 20a8 8 0 100-16 8 8 0 000 16z', rute: 'M3 5h18v14H3zM9 5v14M15 5v14M3 9.7h18M3 14.3h18'
  };
  function ikon(navn) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ikon'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    p.setAttribute('d', IKON[navn]); s.appendChild(p); return s;
  }

  /* ---------- lagring ---------- */
  var minne = {}, kanLagre = true;         // reserve når localStorage er sperret
  function les(key) {
    if (!kanLagre) return minne[key] || {};
    try { var o = JSON.parse(localStorage.getItem(key)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
    catch (e) { return minne[key] || {}; }
  }
  function skriv(key, o) {
    minne[key] = o;
    try { localStorage.setItem(key, JSON.stringify(o)); } catch (e) { kanLagre = false; }
  }
  /* leser alltid på nytt før skriving, så to åpne faner ikke sletter hverandres arbeid */
  function endre(key, felt, verdi) {
    var o = les(key);
    if (verdi === null || verdi === undefined || verdi === '' || verdi === false) delete o[felt]; else o[felt] = verdi;
    skriv(key, o);
  }

  (function migrer() {
    var o = les(KEY);
    if (o._v === 2) return;
    var noe = Object.keys(o).length > 0;
    if (o['11-bilder']) { for (var i = 1; i <= 5; i++) o['11-bilde' + i] = 1; delete o['11-bilder']; }
    if (o['9-skarphet']) o['9-bakgrunn'] = 1;                    // var ett punkt før, er to steg nå
    D.oppgaver.forEach(function (op) {                           // har eleven tatt bilder, er forberedelsene gjort
      if (op.steg.some(function (s) { return o[s.id]; }) && !o[op.steg[0].id]) o[op.steg[0].id] = 1;
    });
    o._v = 2;
    if (noe) skriv(KEY, o); else minne[KEY] = o;
  })();

  var tilstand = {
    ferdig: function (id) { return !!les(KEY)[id]; },
    sett: function (id, ja) { var o = les(KEY); if (ja) o[id] = 1; else delete o[id]; o._v = 2; skriv(KEY, o); },
    svar: function (felt) { var v = les(SVAR)[felt]; return v === undefined ? null : v; },
    settSvar: function (felt, v) { endre(SVAR, felt, v); },
    alleSvar: function () { return les(SVAR); },
    nullstill: function (o) {                                    // { steg: [id], svar: [felt] } eller uten argument = alt
      if (!o) { skriv(KEY, { _v: 2 }); skriv(SVAR, {}); return; }
      var a = les(KEY), b = les(SVAR);
      (o.steg || []).forEach(function (i) { delete a[i]; }); (o.svar || []).forEach(function (i) { delete b[i]; });
      skriv(KEY, a); skriv(SVAR, b);
    },
    nullstillKryss: function () { skriv(KEY, { _v: 2 }); },
    lagrer: function () { return kanLagre; }
  };
  try { localStorage.setItem('film-test', '1'); localStorage.removeItem('film-test'); } catch (e) { kanLagre = false; }

  function framdrift(op) {
    var teller = op.steg.filter(function (s) { return !s.ekstra; }), o = les(KEY);
    var n = teller.filter(function (s) { return o[s.id]; }).length;
    return { n: n, av: teller.length, ferdig: n === teller.length, begynt: op.steg.some(function (s) { return o[s.id]; }) };
  }
  function statusTekst(f) { return f.ferdig ? 'Ferdig' : f.begynt ? f.n + ' av ' + f.av + ' steg' : 'Ikke begynt'; }

  /* Filmstripen: én rute per steg. Rutene fylles etter hvert som stegene krysses av. */
  function stripe(op, naa) {
    var o = les(KEY), f = framdrift(op);
    return h('span', { class: 'stripe', role: 'img', 'aria-label': f.n + ' av ' + f.av + ' steg er krysset av' }, op.steg.map(function (s) {
      return h('span', { class: 'rute' + (o[s.id] ? ' er-ferdig' : '') + (s.ekstra ? ' er-ekstra' : '') + (s.id === naa ? ' er-naa' : '') });
    }));
  }

  /* ---------- 3D lastes først når noen trenger den ---------- */
  var SKRIPT = ['vendor/three.global.js', 'js/look.js', 'js/figures.js', 'js/world.js', 'js/shots.js', 'js/shots-oppgaver.js', 'js/stage3d.js'];
  var lasting = null;
  function last3d() {
    if (lasting) return lasting;
    lasting = SKRIPT.reduce(function (p, src) {
      return p.then(function () {
        return new Promise(function (ok, feil) {
          var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { feil(new Error(src)); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve()).then(function () {
      if (!F.stage3d || !F.stage3d.isSupported()) throw new Error('3D støttes ikke');
      return F.stage3d;
    });
    return lasting;
  }

  /* Reserve når bildefila mangler: lag bildet fra 3D-scenen, ellers vis beskrivelsen. */
  var kamera = null, koe = [], jobber = false, bufret = {};
  var aktivScene = null;                   // høyst én levende 3D-scene om gangen: reserven venter på panelet, og omvendt
  function reserve(id, ferdig) {
    if (bufret[id]) return ferdig(bufret[id]);
    koe.push([id, ferdig]);
    kjorReserve();
  }
  function kjorReserve() {
    if (jobber || aktivScene || !koe.length) return;
    jobber = true;
    last3d().then(function (S) {
      var vert = h('div', { class: 'snap-host', 'aria-hidden': 'true' }); document.body.appendChild(vert);
      kamera = S.initStage(vert, { mode: 'cut', view: 'camera', ui: 'none', labels: false });
      (function neste() {
        var j = koe.shift();
        if (!j) { jobber = false; try { if (kamera) kamera.dispose(); } catch (e) { /* */ } vert.remove(); kamera = null; return; }
        var url = bufret[j[0]] || '';
        try { if (!url && kamera && F.shots.has(j[0])) url = kamera.snapshot(j[0], { width: 960, height: 540, labels: false, overlay: false }); } catch (e) { url = ''; }
        if (url) bufret[j[0]] = url;
        j[1](url); setTimeout(neste, 0);
      })();
    }).catch(function () { jobber = false; koe.splice(0).forEach(function (j) { j[1](''); }); });
  }

  function bilde(b, o) {
    o = o || {};
    var img = h('img', { src: 'img/shots/' + b.id + '.jpg', width: 1280, height: 720, alt: o.pynt ? '' : b.alt, loading: o.straks ? null : 'lazy', decoding: 'async' });
    var fr = h('div', { class: 'frame' + (o.class ? ' ' + o.class : '') }, img);
    img.addEventListener('error', function paa() {
      img.removeEventListener('error', paa);
      img.hidden = true;
      var tekst = o.pynt ? null : h('div', { class: 'img-fallback' }, h('span', { text: b.alt }));
      if (tekst) fr.appendChild(tekst);
      reserve(b.id, function (url) { if (url) { img.src = url; img.hidden = false; if (tekst) tekst.remove(); } });
    });
    return fr;
  }

  /* «Se kameraet flytte seg»: kamerabilde og oversikt, fram og tilbake mellom to innstillinger */
  function lukkScene() { if (aktivScene) { aktivScene(); aktivScene = null; kjorReserve(); } }
  function kameraPanel(k) {
    var boks = h('div', { class: 'kamerapanel' });
    var start = h('button', { type: 'button', class: 'btn', onclick: aapne }, [ikon('kamera'), 'Se kameraet flytte seg']);
    boks.appendChild(h('div', { class: 'no-print' }, start));
    function aapne() {
      lukkScene();
      start.disabled = true;
      var scene = h('div', { class: 'scene' }), melding = h('p', { class: 'hint', role: 'status', text: 'Henter 3D-scenen …' });
      var fra = h('button', { type: 'button', class: 'btn', 'aria-pressed': 'false' }, 'Før'), til = h('button', { type: 'button', class: 'btn', 'aria-pressed': 'false' }, 'Etter');
      var lukk = h('button', { type: 'button', class: 'btn btn-ghost' }, 'Lukk');
      var ut = h('div', { class: 'scene-boks no-print' }, [h('p', { class: 'scene-tittel', text: k.t }), scene, melding, h('div', { class: 'btn-row' }, [fra, til, lukk])]);
      boks.appendChild(ut);
      var st = null, slutt = false, tid = 0;
      function vis(id, varighet) {
        if (!st) return;
        fra.setAttribute('aria-pressed', String(id === k.fra)); til.setAttribute('aria-pressed', String(id === k.til));
        st.goTo(id, varighet ? { duration: varighet } : undefined);
      }
      function lukkMeg() { slutt = true; clearTimeout(tid); try { if (st) st.dispose(); } catch (e) { /* */ } st = null; ut.remove(); start.disabled = false; }
      aktivScene = lukkMeg;
      fra.onclick = function () { clearTimeout(tid); vis(k.fra, 2.5); };
      til.onclick = function () { clearTimeout(tid); vis(k.til, 2.5); };
      lukk.onclick = function () { lukkScene(); start.focus(); };
      last3d().then(function (S) {
        return new Promise(function (ok) { (function vent() { if (jobber && !slutt) setTimeout(vent, 100); else ok(S); })(); });
      }).then(function (S) {
        if (slutt) return;
        st = S.initStage(scene, { mode: 'continuous', view: 'split', ui: 'none', labels: false });
        if (!st) throw new Error('ingen scene');
        st.setOverlay({ enabled: false });
        st.cut(k.fra); fra.setAttribute('aria-pressed', 'true');
        melding.textContent = 'Det ene bildet viser det kameraet ser. Det andre viser hvor kameraet står. Bytt mellom Før og Etter.';
        tid = setTimeout(function () { vis(k.til, 3.5); }, 1200);
      }).catch(function () {
        if (slutt) return;
        scene.remove(); fra.remove(); til.remove();
        melding.textContent = '3D-scenen kan ikke vises på denne enheten. Sammenlign eksempelbildene i stedet.';
      });
    }
    return boks;
  }

  window.addEventListener('pagehide', lukkScene);          // frigi minnet når eleven går videre

  /* ---------- dialog ---------- */
  function sporr(tittel, tekst, valg) {                          // valg: [{ t, class, gjor }]
    if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) {
      if (window.confirm(tittel + '\n\n' + tekst)) valg[0].gjor();
      return;
    }
    var d = h('dialog', { class: 'dialog', 'aria-labelledby': 'dlg-t', 'aria-describedby': 'dlg-p' }, [h('h2', { id: 'dlg-t', text: tittel }), h('p', { id: 'dlg-p', text: tekst })]);
    var rad = h('div', { class: 'btn-row' });
    valg.forEach(function (v) { rad.appendChild(h('button', { type: 'button', class: 'btn ' + (v.class || ''), text: v.t, onclick: function () { d.close(); v.gjor(); } })); });
    var avbryt = h('button', { type: 'button', class: 'btn btn-ghost', text: 'Avbryt', onclick: function () { d.close(); } });
    rad.appendChild(avbryt); d.appendChild(rad);
    var fokus = document.activeElement;
    d.addEventListener('close', function () { d.remove(); if (fokus && document.contains(fokus)) fokus.focus(); });
    document.body.appendChild(d); d.showModal(); avbryt.focus();
  }

  var si = null;
  function meld(t) {
    if (!si) { si = h('div', { class: 'sr-only', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(si); }
    si.textContent = ''; setTimeout(function () { si.textContent = t; }, 60);
  }

  /* Utskrift: hent alle bilder og åpne alt som er lukket, først når noen faktisk skriver ut */
  function skrivUt(klasse) {
    var bilder = Array.prototype.slice.call(document.querySelectorAll('main img'));
    var venter = bilder.map(function (i) {
      i.loading = 'eager';
      return i.complete ? null : new Promise(function (ok) { i.addEventListener('load', ok); i.addEventListener('error', ok); });
    });
    Promise.race([Promise.all(venter), new Promise(function (ok) { setTimeout(ok, 15000); })]).then(function () {
      if (klasse) document.body.classList.add(klasse);
      window.addEventListener('afterprint', function etter() { window.removeEventListener('afterprint', etter); if (klasse) document.body.classList.remove(klasse); });
      window.print();
    });
  }

  F.opg = { h: h, ikon: ikon, t: tilstand, framdrift: framdrift, statusTekst: statusTekst, stripe: stripe, bilde: bilde, kameraPanel: kameraPanel, lukkScene: lukkScene,
    sporr: sporr, meld: meld, skrivUt: skrivUt, last3d: last3d, KEY: KEY, SVAR: SVAR };
})();
