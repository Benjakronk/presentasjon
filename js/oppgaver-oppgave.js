/* Én fotooppgave (oppgave.html?nr=1…11), fotologgen (?nr=fotologg) og alt samlet for utskrift (?nr=alle) */
(function () {
  'use strict';
  var O = Film.opg, D = Film.oppgaver, h = O.h, t = O.t, app = document.getElementById('app');
  var par = new URLSearchParams(location.search), nr = par.get('nr') || '1';
  var alleOpg = D.oppgaver, OPG = null;
  var utskrift = nr === 'alle', HU = utskrift ? 'h4' : 'h3';   // underoverskrift i et steg

  function finn(n) { return n === 'fotologg' ? D.fotologg : alleOpg.filter(function (o) { return String(o.nr) === String(n); })[0]; }
  function navn(o) { return o.nr === 'fotologg' ? 'Fotologg' : 'Oppgave ' + o.nr + ': ' + o.tittel; }
  function lenke(o) { return 'oppgave.html?nr=' + o.nr; }
  function avsnitt(liste) { return (liste || []).map(function (s) { return h('p', { text: s }); }); }

  /* ---------- byggeklosser i et steg ---------- */
  function fagord(ord) {
    if (!ord) return null;
    return h('dl', { class: 'fagord' }, ord.reduce(function (a, o) { return a.concat([h('dt', { text: o[0] }), h('dd', { text: o[1] })]); }, []));
  }
  function hjelp(liste, tittel) {
    if (!liste) return null;
    return h('details', { class: 'hjelp' }, [h('summary', {}, [tittel || 'Får du det ikke til?', O.ikon('ned')]), h('div', {}, avsnitt(liste))]);
  }
  function eksempel(s, straks) {
    var fr = O.bilde(s.bilde, { straks: straks }), hjelpelinje = null;
    if (s.raster || s.midt) {
      var linjer = h('span', { class: s.midt ? 'midtlinje' : 'raster', hidden: true, 'aria-hidden': 'true' });
      fr.appendChild(linjer);
      var paa = s.midt ? 'Vis midtlinjen' : 'Vis rutenettet', av = s.midt ? 'Skjul midtlinjen' : 'Skjul rutenettet';
      hjelpelinje = h('button', { type: 'button', class: 'btn btn-liten no-print', onclick: function () {
        linjer.hidden = !linjer.hidden; tekst.textContent = linjer.hidden ? paa : av;
      } }, [O.ikon('rute')]);
      var tekst = h('span', { text: paa }); hjelpelinje.appendChild(tekst);
    }
    return h('figure', { class: 'eksempel' }, [fr, h('figcaption', {}, [h('p', {}, [h('b', { text: 'Se etter: ' }), s.bilde.se]), hjelpelinje])]);
  }
  function slik(s) {
    if (!s.sta) return null;
    return h('dl', { class: 'slik' }, [['Hvor du står', s.sta], ['Hvordan du holder mobilen', s.hold], ['Hva som skal være med', s.med]].map(function (r) {
      return h('div', {}, [h('dt', { text: r[0] }), h('dd', { text: r[1] })]);
    }));
  }
  function parvis(p) {
    if (!p) return null;
    function en(b, tittel, kl) {
      return h('figure', { class: kl }, [O.bilde(b), h('figcaption', {}, [h('b', {}, [O.ikon(kl === 'bra' ? 'hake' : 'kryss'), tittel]), h('span', { text: b.t })])]);
    }
    return h('div', { class: 'parvis' }, [en(p.feil, 'Slik blir det ofte', 'feil'), en(p.bra, 'Slik er bedre', 'bra')]);
  }
  function rad(r) {
    if (!r) return null;
    return h('div', { class: 'rad rad-' + r.length }, r.map(function (b) { return h('figure', {}, [O.bilde(b), h('figcaption', { text: b.t })]); }));
  }
  function punkter(g) { return g ? h('ul', { class: 'gjor' }, g.map(function (x) { return h('li', { text: x }); })) : null; }

  /* Tekstfelt som lagrer mens eleven skriver. Speilet brukes ved utskrift, for et tekstfelt kutter lang tekst. */
  function skrivefelt(id, merke, o) {
    o = o || {};
    var kort = !!o.kort, fid = 'f-' + id;
    var felt = h(kort ? 'input' : 'textarea', { id: fid, class: 'felt', type: kort ? 'text' : null, rows: kort ? null : (o.rader || 5), autocomplete: 'off', list: o.list });
    var speil = h('div', { class: 'speil' }), lagret = h('span', { class: 'lagret', 'aria-hidden': 'true' }), timer = 0;
    felt.value = t.svar(id) || ''; speil.textContent = felt.value;
    function lagre() { clearTimeout(timer); timer = 0; t.settSvar(id, felt.value); lagret.textContent = t.lagrer() ? 'Lagret' : 'Kan ikke lagres i denne nettleseren'; if (o.endret) o.endret(); }
    felt.addEventListener('input', function () { speil.textContent = felt.value; lagret.textContent = ''; clearTimeout(timer); timer = setTimeout(lagre, 400); });
    felt.addEventListener('change', lagre);
    window.addEventListener('pagehide', function () { if (timer) lagre(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && timer) lagre(); });
    var startere = !o.start ? null : h('div', { class: 'startere no-print', role: 'group', 'aria-label': 'Setningsstartere' }, [h('span', { text: 'Trenger du en start?' })].concat(o.start.map(function (s) {
      return h('button', { type: 'button', class: 'starter', text: s, onclick: function () {
        var inn = s.replace(/\s*…$/, ' ');
        felt.value = felt.value.replace(/\s+$/, '') + (felt.value.trim() ? ' ' : '') + inn;
        felt.dispatchEvent(new Event('input')); felt.focus(); felt.setSelectionRange(felt.value.length, felt.value.length);
      } });
    })));
    return h('div', { class: 'skrivefelt' + (kort ? ' er-kort' : '') }, [h('label', { for: fid, text: merke }), startere, felt, speil, lagret]);
  }
  function sporsmal(liste) {
    return (liste || []).map(function (q) {
      return h('div', { class: 'sporsmal' }, [skrivefelt(q.id, q.t, { start: q.start }),
        utskrift ? null : h('details', { class: 'hjelp eksempelsvar no-print' }, [h('summary', {}, ['Jeg har svart selv. Vis et eksempelsvar', O.ikon('ned')]), h('div', {}, [h('p', { text: q.svar }), h('p', { class: 'hint', text: 'Dette er bare ett mulig svar. Ditt kan være helt annerledes og like godt.' })])])]);
    });
  }

  /* ---------- oppgave 10: velg oppdrag ---------- */
  function valgte() { return (t.svar('10-valg') || []).slice(0, 2); }
  function oppdragMed(id) { return OPG.oppdrag.filter(function (o) { return o.id === id; })[0]; }
  function velgKropp(s, st) {
    var info = h('p', { class: 'valg-info', role: 'status' }), kort = [];
    function vis() {
      var v = valgte();
      kort.forEach(function (k) { var i = v.indexOf(k.id); k.knapp.setAttribute('aria-pressed', String(i >= 0)); k.knapp.lastChild.textContent = i >= 0 ? 'Valgt' : 'Velg oppdrag ' + k.id; k.el.classList.toggle('er-valgt', i >= 0); });
      info.textContent = v.length === 2 ? 'Du har valgt ' + v.map(function (i) { return oppdragMed(i).tittel.toLowerCase(); }).join(' og ') + '.' : v.length === 1 ? 'Du har valgt ett. Velg ett til.' : 'Du har ikke valgt noen ennå.';
    }
    var liste = h('ul', { class: 'oppdrag-liste' }, OPG.oppdrag.map(function (o) {
      var knapp = h('button', { type: 'button', class: 'btn no-print', 'aria-pressed': 'false', onclick: function () {
        var v = valgte(), i = v.indexOf(o.id);
        if (i >= 0) v.splice(i, 1);
        else if (v.length === 2) { info.textContent = 'Du har alt valgt to. Trykk på et av dem først for å bytte det ut.'; info.scrollIntoView({ block: 'nearest' }); O.meld(info.textContent); return; }
        else v.push(o.id);
        t.settSvar('10-valg', v.length ? v : null); vis(); st.oppdater('oppdrag');
      } }, [O.ikon('hake'), h('span')]);
      var el = h('li', { class: 'oppdrag' }, [O.bilde(o.bilde), h(HU, { text: o.id + '. ' + o.tittel }), h('p', { text: o.t }), hjelp(o.hint, 'Hint'), knapp]);
      kort.push({ id: o.id, knapp: knapp, el: el });
      return el;
    }));
    vis();
    return avsnitt(s.tekst).concat([liste, info]);
  }
  function oppdragKropp(s) {
    var o = oppdragMed(valgte()[s.nr]);
    if (!o) return [h('p', { text: utskrift ? 'Oppdraget dere har valgt: ______________________________' : 'Velg to oppdrag i det første steget, så kommer hintene og eksempelet hit.' })];
    return [h('p', { class: 'oppdrag-valgt' }, [h('b', { text: 'Oppdrag ' + o.id + ': ' }), o.t]), h('p', { text: 'Bestem utsnitt, vinkel og plassering før dere tar bildet. Her er noen hint:' }), punkter(o.hint),
      h('p', { text: 'Ta gjerne fem–seks varianter, og velg den tydeligste.' }), eksempel({ bilde: o.bilde }), h('p', { class: 'hint', text: 'Eksempelet er bare én måte å løse det på. Prøv gjerne en helt annen.' })];
  }

  /* ---------- oppgave 11: situasjon og skisse ---------- */
  function historieKropp(s) {
    var naa = t.svar('11-historie');
    return avsnitt(s.tekst).concat(h('fieldset', { class: 'radiovalg' }, [h('legend', { text: 'Situasjonen vår' })].concat(s.valg.map(function (v, i) {
      var f = h('input', { type: 'radio', name: 'historie', id: 'hist-' + i, value: v }); f.checked = naa === v;
      f.addEventListener('change', function () { t.settSvar('11-historie', v); });
      return h('label', { for: 'hist-' + i }, [f, h('span', { text: '«' + v + '»' })]);
    }))));
  }
  function velger(id, merke, valg, endret) {
    var f = h('select', { id: 'f-' + id }, [h('option', { value: '', text: 'Velg …' })].concat(valg.map(function (v) { return h('option', { value: v, text: v }); })));
    f.value = t.svar(id) || '';
    f.addEventListener('change', function () { t.settSvar(id, f.value); if (endret) endret(); });
    return h('div', { class: 'velger' }, [h('label', { for: 'f-' + id, text: merke }), f]);
  }
  function skisseKropp(s) {
    var krav = h('ul', { class: 'krav', role: 'status' });
    function sjekk() {
      var u = [], v = [], i;
      for (i = 1; i <= 5; i++) { var a = t.svar('11-plan' + i + 'u'), b = t.svar('11-plan' + i + 'v'); if (a && u.indexOf(a) < 0) u.push(a); if (b && v.indexOf(b) < 0) v.push(b); }
      var f = t.svar('11-plan1u');
      krav.textContent = '';
      [[f === 'total' || f === 'ultratotal', 'Bilde 1 er total eller ultratotal'], [u.length >= 3, 'Ulike utsnitt: ' + u.length + ' av minst 3'], [v.length >= 2, 'Ulike vinkler: ' + v.length + ' av minst 2']].forEach(function (k) {
        krav.appendChild(h('li', { class: k[0] ? 'ok' : null }, [O.ikon(k[0] ? 'hake' : 'ring'), h('span', { text: k[1] }), h('span', { class: 'sr-only', text: k[0] ? ' (i orden)' : ' (mangler)' })]));
      });
    }
    var ruter = [1, 2, 3, 4, 5].map(function (i) {
      return h('li', { class: 'skisse' }, [h(HU, { text: 'Bilde ' + i }), skrivefelt('11-plan' + i, 'Hva ser vi?', { kort: true }), h('div', { class: 'to' }, [velger('11-plan' + i + 'u', 'Utsnitt', D.fagord.Utsnitt, sjekk), velger('11-plan' + i + 'v', 'Vinkel', D.fagord.Vinkel, sjekk)])]);
    });
    sjekk();
    return avsnitt(s.tekst).concat([punkter(s.gjor), fagord(s.ord), h('ol', { class: 'skisser' }, ruter), krav, hjelp(s.hjelp)]);
  }

  /* ---------- fotologgen ---------- */
  function bildevalg() {
    var ut = [];
    alleOpg.forEach(function (o) { o.steg.forEach(function (s) {
      if (s.type === 'bilde') ut.push({ id: s.id, del: o.del, t: o.nr + '. ' + s.tittel });
      if (s.type === 'oppdrag') { var v = (t.svar('10-valg') || [])[s.nr], op = v && o.oppdrag.filter(function (x) { return x.id === v; })[0]; ut.push({ id: s.id, del: o.del, t: '10. ' + (op ? op.tittel : 'Oppdrag ' + (s.nr + 1)) }); }
    }); });
    return ut;
  }
  function antallLogg() { return Math.max(8, Math.min(16, +(t.svar('logg-antall') || 8))); }
  function loggKropp(s) {
    var valg = bildevalg(), status = h('div', { class: 'logg-status', role: 'status' }), liste = h('ol', { class: 'logg-liste' });
    function sjekk() {
      var telt = { A: 0, B: 0, C: 0, D: 0 }, brukt = {};
      for (var i = 1; i <= antallLogg(); i++) { var v = t.svar('logg-' + i + '-bilde'), b = valg.filter(function (x) { return x.id === v; })[0]; if (b && !brukt[v]) { brukt[v] = 1; telt[b.del]++; } }
      status.textContent = '';
      status.appendChild(h('p', { text: 'Minst to bilder fra hver del:' }));
      status.appendChild(h('ul', { class: 'krav' }, Object.keys(telt).map(function (d) { var ok = telt[d] >= 2; return h('li', { class: ok ? 'ok' : null }, [O.ikon(ok ? 'hake' : 'ring'), h('span', { text: 'Del ' + d + ': ' + telt[d] }), h('span', { class: 'sr-only', text: ok ? ' (i orden)' : ' (mangler)' })]); })));
    }
    function kort(i, aapen) {
      var id = 'logg-' + i, sel = h('select', { id: 'f-' + id + '-bilde' }, h('option', { value: '', text: 'Velg bilde …' }));
      D.deler.forEach(function (d) { sel.appendChild(h('optgroup', { label: 'Del ' + d.id + ': ' + d.tittel }, valg.filter(function (v) { return v.del === d.id; }).map(function (v) { return h('option', { value: v.id, text: v.t + (t.ferdig(v.id) ? '' : ' (ikke tatt)') }); }))); });
      sel.value = t.svar(id + '-bilde') || '';
      var hva = h('span', { class: 'logg-hva' });
      function merk() { var b = valg.filter(function (v) { return v.id === sel.value; })[0]; hva.textContent = b ? b.t : 'Ikke valgt'; }
      sel.addEventListener('change', function () { t.settSvar(id + '-bilde', sel.value); merk(); sjekk(); });
      merk();
      return h('li', {}, h('details', { class: 'logg-kort', open: aapen }, [h('summary', {}, [h(HU, { text: 'Bilde ' + i }), hva, O.ikon('ned')]), h('div', { class: 'velger' }, [h('label', { for: 'f-' + id + '-bilde', text: 'Hvilket bilde er det?' }), sel]),
        skrivefelt(id + '-ord', 'Virkemiddel (fagord)', { kort: true, list: 'fagord' }), skrivefelt(id + '-virkning', 'Virkning: Hvorfor valgte du dette?', { rader: 3, start: ['Fordi kameraet …', 'Det gjør at …'] })]));
    }
    var aapnet = false;                                          // det første bildet uten tekst står åpent
    for (var i = 1; i <= antallLogg(); i++) { var tomt = !t.svar('logg-' + i + '-virkning'); liste.appendChild(kort(i, tomt && !aapnet)); if (tomt) aapnet = true; }
    var fler = h('button', { type: 'button', class: 'btn', text: 'Legg til et bilde', onclick: function () {
      var n = antallLogg() + 1; t.settSvar('logg-antall', n); liste.appendChild(kort(n, true)); fler.hidden = n >= 16; liste.lastChild.querySelector('select').focus();
    } });
    fler.hidden = antallLogg() >= 16;
    sjekk();
    var ord = []; Object.keys(D.fagord).forEach(function (k) { ord = ord.concat(D.fagord[k]); });
    return avsnitt(s.tekst).concat([h('blockquote', { class: 'loggeks' }, [h('b', { text: 'Eksempel' }), h('p', { text: '«' + s.eksempel + '»' })]), fagordliste(), h('datalist', { id: 'fagord' }, ord.map(function (o) { return h('option', { value: o }); })), liste, h('div', { class: 'btn-row' }, fler), status]);
  }
  function fagordliste() {
    return h('details', { class: 'hjelp' }, [h('summary', {}, ['Fagordene du kan bruke', O.ikon('ned')]), h('div', {}, Object.keys(D.fagord).map(function (k) { return h('p', {}, [h('b', { text: k + ': ' }), D.fagord[k].join(', ') + '.']); }))]);
  }
  function loggTekst() {
    var valg = bildevalg(), ut = ['FOTOLOGG', ''];
    for (var i = 1; i <= antallLogg(); i++) {
      var b = valg.filter(function (x) { return x.id === t.svar('logg-' + i + '-bilde'); })[0], o = t.svar('logg-' + i + '-ord'), v = t.svar('logg-' + i + '-virkning');
      if (b || o || v) ut.push('Bilde ' + i + (b ? ' (' + b.t + ')' : ''), 'Virkemiddel: ' + (o || ''), 'Virkning: ' + (v || ''), '');
    }
    if (ut.length === 2) ut = [];
    return ut.concat(svarTekst()).join('\n').trim();
  }
  function hvertSvar(f) {
    alleOpg.forEach(function (o) {
      var r = []; o.steg.forEach(function (s) { (s.sporsmal || []).forEach(function (q) { var v = (t.svar(q.id) || '').trim(); if (v) r.push([q.t, v]); }); });
      if (r.length) f(o, r);
    });
  }
  function svarTekst() {
    var ut = [];
    hvertSvar(function (o, r) { ut.push(navn(o).toUpperCase(), ''); r.forEach(function (x) { ut.push(x[0], x[1], ''); }); });
    return ut.length ? ['SVAR FRA OPPGAVENE', ''].concat(ut) : [];
  }
  function kopier(knapp) {
    var tekst = loggTekst(), merke = knapp.lastChild;
    function si(x) { merke.textContent = x; O.meld(x); setTimeout(function () { merke.textContent = 'Kopier alt jeg har skrevet'; }, 3000); }
    if (!tekst) return si('Du har ikke skrevet noe ennå');
    function gammel() {
      var ta = h('textarea', { class: 'sr-only' }); ta.value = tekst; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* */ } ta.remove(); knapp.focus();
      si(ok ? 'Kopiert' : 'Kopieringen ble stoppet. Merk teksten lenger ned selv');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(tekst).then(function () { si('Kopiert'); }, gammel); else gammel();
  }
  function kopierknapp() { var k = h('button', { type: 'button', class: 'btn', onclick: function () { kopier(k); } }, h('span', { text: 'Kopier alt jeg har skrevet' })); return k; }
  function svarsamling() {
    var boks = h('section', { class: 'samling', 'aria-labelledby': 'h-svar' }, [h('h2', { id: 'h-svar', text: 'Det du har skrevet underveis' }),
      h('p', { class: 'hint', text: 'Svarene ligger bare i denne nettleseren. Kopier eller skriv dem ut før du bytter maskin eller sletter nettleserdata.' })]);
    var noe = false;
    hvertSvar(function (o, r) {
      noe = true;
      boks.appendChild(h('article', { class: 'samlet-svar' }, [h('h3', {}, h('a', { href: lenke(o), text: navn(o) }))].concat(r.map(function (x) { return h('div', {}, [h('h4', { text: x[0] }), h('p', { text: x[1] })]); }))));
    });
    if (!noe) boks.appendChild(h('p', { text: 'Her er det tomt foreløpig. Det du skriver under «Tenk etter» i oppgavene, dukker opp her.' }));
    boks.appendChild(h('div', { class: 'btn-row no-print' }, [kopierknapp(), h('button', { type: 'button', class: 'btn', text: 'Skriv ut fotologgen min', onclick: function () { O.skrivUt('skriv-logg'); } })]));
    return boks;
  }
  function mal() {
    var rader = []; for (var i = 1; i <= 8; i++) rader.push(h('tr', {}, [h('td', { text: String(i) }), h('td'), h('td'), h('td')]));
    return h('section', { class: 'mal', id: 'mal', 'aria-labelledby': 'h-mal' }, [
      h('h2', { id: 'h-mal', text: 'Fotologg på papir' }),
      h('p', { class: 'hint no-print', text: 'Vil du heller skrive for hånd, kan du skrive ut dette skjemaet.' }),
      h('p', { class: 'no-print' }, h('button', { type: 'button', class: 'btn', text: 'Skriv ut tomt skjema', onclick: function () { O.skrivUt('skriv-mal'); } })),
      h('p', { class: 'mal-navn', text: 'Navn: ______________________________   Dato: ______________' }),
      h('div', { class: 'table-wrap' }, h('table', { class: 'logg' }, [h('thead', {}, h('tr', {}, ['Nr.', 'Oppgave', 'Virkemiddel (fagord)', 'Virkning: Hvorfor valgte jeg dette?'].map(function (x) { return h('th', { scope: 'col', text: x }); }))), h('tbody', {}, rader)])),
      h('p', { class: 'hint', text: Object.keys(D.fagord).map(function (k) { return k + ': ' + D.fagord[k].join(', ') + '.'; }).join(' ') })
    ]);
  }

  /* ---------- et helt steg ---------- */
  function kropp(s, st, forste) {
    if (s.type === 'velg') return velgKropp(s, st);
    if (s.type === 'oppdrag') return oppdragKropp(s);
    if (s.type === 'historie') return historieKropp(s);
    if (s.type === 'skisse') return skisseKropp(s);
    if (s.type === 'logg') return loggKropp(s);
    return [].concat(s.bilde ? eksempel(s, forste) : null, avsnitt(s.tekst), slik(s), punkter(s.gjor), fagord(s.ord), parvis(s.par), rad(s.rad), s.kamera && !utskrift ? O.kameraPanel(s.kamera) : null, sporsmal(s.sporsmal), hjelp(s.hjelp), s.knapp === 'kopier' ? h('div', { class: 'no-print' }, kopierknapp()) : null);
  }
  var KNAPP = { klar: 'Vi er klare', bilde: 'Bildet er tatt', oppdrag: 'Bildet er tatt', sammenlign: 'Vi har sammenlignet', skriv: 'Jeg har svart', velg: 'Jeg har valgt', historie: 'Vi har valgt', skisse: 'Skissen er ferdig', logg: 'Jeg har skrevet om bildene', tekst: 'Dette er gjort' };

  function stegliste(op) {
    var st = { ruter: [], oppdater: null }, liste = h('ol', { class: 'steg-liste' });
    op.steg.forEach(function (s, i) {
      var kid = 'k-' + s.id;
      var kryss = h('input', { type: 'checkbox', id: 'x-' + s.id, 'aria-label': 'Steg ' + (i + 1) + ', ' + s.tittel + ', er gjort' });
      var hode = h('button', { type: 'button', class: 'steg-knapp', id: 'h-' + s.id, 'aria-expanded': 'false', 'aria-controls': kid }, [
        h('span', { class: 'steg-navn' }, [h('span', { class: 'steg-nr', text: 'Steg ' + (i + 1) + (s.ekstra ? ', fordypning' : '') }), h('span', { class: 'steg-tittel', text: s.tittel })]), O.ikon('ned')]);
      var kr = h('div', { class: 'steg-kropp', id: kid, role: 'region', 'aria-labelledby': 'h-' + s.id, hidden: true });
      var li = h('li', { class: 'steg', id: 'steg-' + s.id }, [h('div', { class: 'steg-hode' }, [h('label', { class: 'steg-kryss', for: 'x-' + s.id }, [kryss, h('span', { class: 'boks', 'aria-hidden': 'true' }, O.ikon('hake'))]), h(utskrift ? 'h3' : 'h2', {}, hode)]), kr]);
      var r = { s: s, li: li, kryss: kryss, hode: hode, kropp: kr, bygd: false };
      r.bygg = function (straks) {
        if (r.bygd) return; r.bygd = true;
        kropp(s, st, straks).forEach(function (e) { if (e) kr.appendChild(e); });
        r.ferdig = h('button', { type: 'button', class: 'btn btn-primary btn-stor', onclick: function () { sett(r, true); videre(i); } });
        if (!utskrift) kr.appendChild(h('div', { class: 'steg-slutt no-print' }, r.ferdig));
        vis(r);
      };
      kryss.checked = t.ferdig(s.id);
      kryss.addEventListener('change', function () { sett(r, kryss.checked); });
      hode.addEventListener('click', function () { aapne(r, kr.hidden); });
      st.ruter.push(r); liste.appendChild(li);
    });
    function vis(r) {
      var f = t.ferdig(r.s.id); r.kryss.checked = f; r.li.classList.toggle('er-ferdig', f);
      if (r.ferdig) { r.ferdig.textContent = f ? 'Gå videre' : KNAPP[r.s.type] || 'Ferdig'; r.ferdig.classList.toggle('btn-primary', !f); }
    }
    function sett(r, ja) { var foer = O.framdrift(op).ferdig; t.sett(r.s.id, ja); t.settSvar('_sist', String(op.nr)); vis(r); st.endret(!foer && O.framdrift(op).ferdig); }
    function aapne(r, ja) {
      if (!ja) { if (r.kropp.querySelector('.scene')) O.lukkScene(); r.kropp.hidden = true; r.hode.setAttribute('aria-expanded', 'false'); r.li.classList.remove('er-aapen'); return; }
      r.bygg(); r.kropp.hidden = false; r.hode.setAttribute('aria-expanded', 'true'); r.li.classList.add('er-aapen'); st.naa = r.s.id; st.endret();
    }
    function videre(i) {
      aapne(st.ruter[i], false);
      var n = null, j;
      for (j = i + 1; j < st.ruter.length && !n; j++) if (!t.ferdig(st.ruter[j].s.id)) n = st.ruter[j];
      if (!n && !O.framdrift(op).ferdig) for (j = 0; j < i && !n; j++) if (!t.ferdig(st.ruter[j].s.id)) n = st.ruter[j];
      if (n) { aapne(n, true); n.li.scrollIntoView({ block: 'start' }); n.hode.focus({ preventScroll: true }); O.meld('Krysset av. Neste er steg ' + (st.ruter.indexOf(n) + 1) + ', ' + n.s.tittel + '.'); }
      else { var f = document.getElementById('ferdig'); if (f) { f.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); } }
    }
    st.liste = liste; st.aapne = aapne; st.vis = function () { st.ruter.forEach(vis); };
    st.endret = function () {};
    st.oppdater = function (type) { st.ruter.forEach(function (r) { if (r.s.type === type && r.bygd) { r.kropp.textContent = ''; r.bygd = false; if (!r.kropp.hidden) r.bygg(); } }); };
    return st;
  }

  function innledning(op, tag) {
    return h('div', { class: 'opg-om' }, [
      h('section', {}, [h(tag, { text: 'Dette skal du øve på' }), h('p', { text: op.hvorfor }), op.repeter ? h('p', { class: 'no-print' }, h('a', { href: 'index.html?modus=referanse#' + op.repeter[0], text: op.repeter[1] })) : null]),
      h('section', {}, [h(tag, { text: 'Dette trenger du' }), h('ul', { class: 'trenger' }, op.trenger.map(function (x) { return h('li', { text: x }); })), h('p', { class: 'hint', text: 'Sett av omtrent ' + op.tid + ' minutter.' })])
    ]);
  }

  /* ---------- én oppgave ---------- */
  function tegnOppgave(op) {
    OPG = op;
    var logg = op.nr === 'fotologg', idx = alleOpg.indexOf(op), forrige = logg ? alleOpg[alleOpg.length - 1] : alleOpg[idx - 1], neste = logg ? null : alleOpg[idx + 1] || D.fotologg;
    document.title = navn(op) + ' – Fotooppgaver';
    t.settSvar('_sist', String(op.nr));
    var st = stegliste(op), stripa = h('div', { class: 'fremdrift' }), ferdig = h('section', { class: 'ferdig', id: 'ferdig', tabindex: '-1', 'aria-labelledby': 'h-ferdig' });
    st.endret = function (nettopp) {
      var f = O.framdrift(op);
      stripa.textContent = '';
      stripa.appendChild(h('span', { class: 'fremdrift-navn', text: logg ? 'Fotologg' : 'Oppgave ' + op.nr }));
      stripa.appendChild(O.stripe(op, st.naa));
      stripa.appendChild(h('span', { class: 'fremdrift-antall', text: f.ferdig ? 'Ferdig' : f.n + ' av ' + f.av }));
      ferdig.hidden = !f.ferdig;
      if (nettopp) O.meld(logg ? 'Fotologgen er ferdig.' : 'Oppgave ' + op.nr + ' er ferdig.');
    };
    ferdig.appendChild(h('h2', { id: 'h-ferdig', text: logg ? 'Fotologgen er levert' : 'Oppgaven er ferdig' }));
    ferdig.appendChild(h('p', { text: logg ? 'Fint arbeid. Du har tatt bildene, brukt fagordene og forklart valgene dine. Det kommer godt med når du skal lage film.' : ferdigTekst(op) }));
    ferdig.appendChild(h('div', { class: 'btn-row no-print' }, neste ? [h('a', { class: 'btn btn-primary btn-stor', href: lenke(neste) }, [neste.nr === 'fotologg' ? 'Gå til fotologgen' : 'Videre til oppgave ' + neste.nr, O.ikon('pil')]), h('a', { class: 'btn btn-ghost', href: 'oppgaver.html' }, 'Alle oppgavene')] : [h('a', { class: 'btn btn-primary btn-stor', href: 'oppgaver.html' }, 'Til oversikten')]));

    app.appendChild(h('p', { class: 'tilbake no-print' }, h('a', { href: 'oppgaver.html' }, [O.ikon('tilbake'), 'Alle oppgavene'])));
    app.appendChild(h('header', { class: 'opg-topp' }, [
      h('h1', {}, logg ? 'Fotologg' : [h('span', { class: 'opg-nr', text: 'Oppgave ' + op.nr }), ' ', op.tittel]),
      h('p', { class: 'lead', text: op.kort }),
      h('p', { class: 'kort-info' }, [h('span', { text: 'Ca. ' + op.tid + ' min' }), h('span', { text: op.personer }), op.niva ? h('span', { class: op.niva === 'Kjerne' ? 'kjerne' : 'fordypning', text: op.niva === 'Kjerne' ? 'Kjerne, denne gjør alle' : 'Fordypning, denne er ekstra' }) : null])
    ]));
    app.appendChild(h('div', { class: 'opg-rutenett' }, [innledning(op, 'h2'), h('div', { class: 'opg-steg' }, [stripa, st.liste, ferdig])]));
    if (logg) { app.appendChild(svarsamling()); app.appendChild(mal()); }
    app.appendChild(h('nav', { class: 'opg-nav no-print', 'aria-label': 'Andre oppgaver' }, [
      forrige ? h('a', { class: 'btn', href: lenke(forrige) }, [O.ikon('tilbake'), h('span', { text: 'Oppgave ' + forrige.nr })]) : h('span'),
      neste ? h('a', { class: 'btn', href: lenke(neste) }, [h('span', { text: logg ? '' : neste.nr === 'fotologg' ? 'Fotologg' : 'Oppgave ' + neste.nr }), O.ikon('pil')]) : h('span')]));
    app.appendChild(h('div', { class: 'opg-bunn no-print' }, [
      logg ? null : h('button', { type: 'button', class: 'btn btn-ghost', text: 'Skriv ut oppgaven', onclick: function () { byggAlt(st); O.skrivUt(); } }),
      h('button', { type: 'button', class: 'btn btn-ghost', text: logg ? 'Nullstill fotologgen' : 'Nullstill oppgaven', onclick: function () { nullstill(op); } })]));

    st.vis(); st.endret();
    /* åpne der eleven var, eller steget i adressen */
    var m = /^#steg-(.+)$/.exec(location.hash), start = null;
    st.ruter.forEach(function (r) { if (m && r.s.id === m[1]) start = r; });
    if (!start && !O.framdrift(op).ferdig) start = st.ruter.filter(function (r) { return !t.ferdig(r.s.id) && !r.s.ekstra; })[0];
    if (start) { start.bygg(true); st.aapne(start, true); if (m || start !== st.ruter[0]) start.li.scrollIntoView({ block: 'start' }); }
    if (location.hash === '#mal') { var ma = document.getElementById('mal'); if (ma) ma.scrollIntoView(); }

    /* Ctrl+P: alt må være med på papiret */
    window.addEventListener('beforeprint', function () { byggAlt(st); aapneDetaljer(); });
    window.addEventListener('storage', function (e) { if (e.key === O.KEY) { st.vis(); st.endret(); } });
    window.addEventListener('pageshow', function (e) { if (e.persisted) { st.vis(); st.endret(); } });
  }
  function ferdigTekst(op) {
    return { A: 'Nå har du brukt utsnittene selv. Legg merke til dem neste gang du ser en serie.', B: 'Nå vet du hva høyden på kameraet gjør. Se om du kjenner igjen vinklene neste gang du ser film.', C: 'Nå har du plassert ting i bildet med vilje. Det øyet får du bruk for når du skal filme.', D: 'Du har brukt flere virkemidler på én gang, og du kan forklare hvorfor. Det er akkurat det en regissør gjør.' }[op.del];
  }
  function byggAlt(st) { st.ruter.forEach(function (r) { r.bygg(); }); }
  function aapneDetaljer() {
    var d = Array.prototype.slice.call(document.querySelectorAll('main details:not([open])'));
    d.forEach(function (x) { x.open = true; });
    window.addEventListener('afterprint', function lukk() { window.removeEventListener('afterprint', lukk); d.forEach(function (x) { x.open = false; }); });
  }
  function nullstill(op) {
    var steg = op.steg.map(function (s) { return s.id; }), pre = op.nr === 'fotologg' ? 'logg-' : op.nr + '-';
    O.sporr('Vil du begynne på nytt?', 'Avkryssingene i ' + (op.nr === 'fotologg' ? 'fotologgen' : 'oppgave ' + op.nr) + ' blir fjernet. Du kan også slette det du har skrevet her. Det kan ikke hentes tilbake.', [
      { t: 'Fjern avkryssingene', gjor: function () { t.nullstill({ steg: steg }); paaNytt(); } },
      { t: 'Slett også svarene', class: 'btn-fare', gjor: function () { t.nullstill({ steg: steg, svar: Object.keys(t.alleSvar()).filter(function (k) { return k.indexOf(pre) === 0; }) }); paaNytt(); } }]);
  }
  function paaNytt() { history.replaceState(null, '', location.pathname + location.search); location.reload(); }

  /* ---------- alle oppgavene samlet, for utskrift ---------- */
  function tegnAlle() {
    document.title = 'Alle fotooppgavene';
    document.body.classList.add('alle');
    app.appendChild(h('header', { class: 'opg-topp' }, [h('p', { class: 'tilbake no-print' }, h('a', { href: 'oppgaver.html' }, [O.ikon('tilbake'), 'Alle oppgavene'])), h('h1', { text: 'Fotooppgaver' }),
      h('p', { class: 'lead no-print', text: 'Her ligger alle elleve oppgavene etter hverandre, med skjema til fotologgen til slutt. Siden er laget for utskrift, og det blir mange ark. Trenger du bare én oppgave, finner du en utskriftsknapp nederst på siden til den oppgaven.' }),
      h('p', { class: 'no-print' }, h('button', { type: 'button', class: 'btn btn-primary btn-stor', text: 'Skriv ut alt', onclick: function () { aapneDetaljer(); O.skrivUt(); } }))]));
    app.appendChild(h('section', {}, [h('h2', { text: 'Før du begynner' }), h('ul', { class: 'gjor' }, D.forst.map(function (p) { return h('li', {}, [h('b', { text: p.tittel + '. ' }), p.tekst || p.liste.join(' ')]); }))]));
    alleOpg.forEach(function (op) {
      OPG = op;
      var st = stegliste(op); byggAlt(st);
      st.ruter.forEach(function (r) { r.kropp.hidden = false; r.hode.disabled = true; r.hode.setAttribute('aria-expanded', 'true'); });
      app.appendChild(h('article', { class: 'alle-opg' }, [h('h2', { text: navn(op) + (op.niva === 'Fordypning' ? ' (fordypning)' : '') }), h('p', { text: op.kort }), innledning(op, 'h3'), st.liste]));
    });
    app.appendChild(mal());
    window.addEventListener('beforeprint', aapneDetaljer);
  }

  var valgt = finn(nr);
  if (utskrift) tegnAlle();
  else if (valgt) tegnOppgave(valgt);
  else {
    document.title = 'Fant ikke oppgaven';
    app.appendChild(h('div', { class: 'note-box ukjent' }, [h('h1', { text: 'Fant ikke oppgaven' }), h('p', { text: 'Det finnes elleve oppgaver og en fotologg. Velg fra oversikten.' }), h('p', {}, h('a', { class: 'btn btn-primary', href: 'oppgaver.html' }, 'Til oversikten'))]));
  }
})();
