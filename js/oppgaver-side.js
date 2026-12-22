/* Landingssiden for fotooppgavene (oppgaver.html) */
(function () {
  'use strict';
  /* Gamle lenker: oppgaver.html#oppgave-3 → oppgave.html?nr=3 */
  function gammelLenke() {
    var m = /^#oppgave-(\d{1,2})$/.exec(location.hash), nr = m && +m[1];
    if (nr >= 1 && nr <= 11) { location.replace('oppgave.html?nr=' + nr); return true; }
    if (location.hash === '#h-lever') { location.replace('oppgave.html?nr=fotologg'); return true; }
    return false;
  }
  if (gammelLenke()) return;
  window.addEventListener('hashchange', gammelLenke);

  var O = Film.opg, D = Film.oppgaver, h = O.h, t = O.t, app = document.getElementById('app');
  var alle = D.oppgaver;
  function lenke(op) { return 'oppgave.html?nr=' + op.nr; }
  function bildeAv(op) { return { id: op.bilde, alt: D.ALT[op.bilde] }; }

  function neste() {
    var sist = String(t.svar('_sist') || ''), i;
    var aapen = alle.filter(function (o) { var f = O.framdrift(o); return f.begynt && !f.ferdig; });
    for (i = 0; i < aapen.length; i++) if (String(aapen[i].nr) === sist) return aapen[i];
    if (aapen.length) return aapen[0];
    var kjerne = alle.filter(function (o) { return !O.framdrift(o).ferdig && o.niva === 'Kjerne'; });
    if (kjerne.length) return kjerne[0];
    return O.framdrift(D.fotologg).ferdig ? null : D.fotologg;
  }

  function topp() {
    var ferdige = alle.filter(function (o) { return O.framdrift(o).ferdig; }).length;
    var steg = 0, gjort = 0;
    alle.forEach(function (o) { var f = O.framdrift(o); steg += f.av; gjort += f.n; });
    var n = neste(), f = n && O.framdrift(n), begynt = gjort > 0;
    var tittel = n && n.nr === 'fotologg' ? 'Fotologgen' : n ? 'Oppgave ' + n.nr + ': ' + n.tittel : '';
    var knapp = !n ? null : h('a', { class: 'btn btn-primary btn-stor', href: lenke(n) }, [!begynt ? 'Start med oppgave 1' : n.nr === 'fotologg' ? 'Gå til fotologgen' : f.begynt ? 'Fortsett der du slapp' : 'Gå til oppgave ' + n.nr, O.ikon('pil')]);
    return h('header', { class: 'landing-topp' }, [
      h('div', { class: 'landing-tekst' }, [
        h('h1', { text: 'Se gjennom kameraet' }),
        h('p', { class: 'lead', text: 'Elleve oppgaver med mobilkameraet. Du tar bildene ett for ett, og på hvert steg får du et eksempel og forklaring på hva du skal gjøre. Kryss av underveis, så finner du alltid igjen stedet der du var.' }),
        h('div', { class: 'fortsett' }, [
          !begynt ? null : h('p', { class: 'fortsett-hva', text: n ? tittel + (f.begynt ? ', ' + f.n + ' av ' + f.av + ' steg er gjort' : '') : 'Du har gjort alle kjerneoppgavene og fotologgen. Godt jobbet!' }),
          knapp ]),
        h('div', { class: 'samlet' }, [
          h('p', {}, begynt ? 'Du er ferdig med ' + ferdige + ' av ' + alle.length + ' oppgaver, og ' + gjort + ' av ' + steg + ' steg er krysset av.' : 'Du trenger ikke gjøre alle. Oppgavene merket «Fordypning» er ekstra.'),
          !begynt ? null : h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Samlet framdrift', 'aria-valuemin': 0, 'aria-valuemax': steg, 'aria-valuenow': gjort }, h('span', { style: 'width:' + Math.round(gjort / steg * 100) + '%' }))
        ])
      ]),
      O.bilde(begynt && n ? bildeAv(n) : { id: 'opg-fotograf', alt: D.ALT['opg-fotograf'] }, { straks: true })
    ]);
  }

  function forst() {
    var gjort = D.forst.filter(function (p) { return t.ferdig(p.id); }).length, alt = gjort === D.forst.length;
    var antall = h('span', { class: 'del-status', text: alt ? 'Alt er klart' : gjort + ' av ' + D.forst.length });
    var d = h('details', { class: 'forst', open: !alt }, h('summary', {}, [h('h2', { text: 'Før du begynner' }), antall, O.ikon('ned')]));
    d.appendChild(h('ul', { class: 'sjekk' }, D.forst.map(function (p) {
      var id = 'c-' + p.id, felt = h('input', { type: 'checkbox', id: id });
      felt.checked = t.ferdig(p.id);
      felt.addEventListener('change', function () {
        t.sett(p.id, felt.checked);
        var n = D.forst.filter(function (q) { return t.ferdig(q.id); }).length;
        antall.textContent = n === D.forst.length ? 'Alt er klart' : n + ' av ' + D.forst.length;
      });
      return h('li', { class: p.viktig ? 'viktig' : null }, [h('label', { for: id }, [felt, h('span', { text: p.tittel })]),
        p.tekst ? h('p', { text: p.tekst }) : h('ul', {}, p.liste.map(function (l) { return h('li', { text: l }); }))]);
    })));
    return d;
  }

  function kort(op) {
    var f = O.framdrift(op), logg = op.nr === 'fotologg';
    return h('li', {}, h('a', { class: 'kort' + (f.ferdig ? ' er-ferdig' : ''), href: lenke(op) }, [
      O.bilde(bildeAv(op), { pynt: true }),
      h('div', { class: 'kort-tekst' }, [
        h('h3', {}, [logg ? null : h('span', { class: 'kort-nr', text: String(op.nr) }), h('span', { text: logg ? 'Lag fotologgen' : op.tittel })]),
        h('p', { class: 'kort-hva', text: op.kort }),
        h('p', { class: 'kort-info' }, [h('span', { text: 'Ca. ' + op.tid + ' min' }), h('span', { text: op.personer }), op.niva ? h('span', { class: op.niva === 'Kjerne' ? 'kjerne' : 'fordypning', text: op.niva }) : null])
      ]),
      h('div', { class: 'kort-status' }, [O.stripe(op), h('span', { class: 'kort-antall' }, [f.ferdig ? O.ikon('hake') : null, O.statusTekst(f)])])
    ]));
  }

  function bunn() {
    return h('section', { class: 'bunn', 'aria-labelledby': 'h-bunn' }, [
      h('h2', { id: 'h-bunn', text: 'Utskrift og nullstilling' }),
      h('p', { class: 'hint', text: t.lagrer() ? 'Avkryssingene og svarene ligger bare i denne nettleseren på denne enheten. Bytter du til en annen mobil eller PC, begynner du på nytt der.' : 'Nettleseren din lar ikke siden lagre noe. Avkryssingene forsvinner når du lukker siden, så skriv svarene i et dokument i stedet.' }),
      h('div', { class: 'btn-row' }, [
        h('a', { class: 'btn', href: 'oppgave.html?nr=alle' }, 'Skriv ut alle oppgavene'),
        h('a', { class: 'btn', href: 'oppgave.html?nr=fotologg#mal' }, 'Skriv ut tom fotologg'),
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: nullstill }, 'Nullstill')
      ])
    ]);
  }
  function nullstill() {
    O.sporr('Vil du nullstille?', 'Du kan fjerne bare avkryssingene, eller også slette alt du har skrevet. Det som er slettet, kan ikke hentes tilbake.', [
      { t: 'Fjern avkryssingene', gjor: function () { t.nullstillKryss(); tegn(); O.meld('Avkryssingene er fjernet.'); } },
      { t: 'Slett også svarene', class: 'btn-fare', gjor: function () { t.nullstill(); tegn(); O.meld('Avkryssinger og svar er slettet.'); } }
    ]);
  }

  function tegn() {
    app.textContent = '';
    app.appendChild(topp());
    app.appendChild(forst());
    D.deler.forEach(function (d) {
      app.appendChild(h('section', { class: 'del', 'aria-labelledby': 'del-' + d.id }, [
        h('div', { class: 'del-topp' }, [h('h2', { id: 'del-' + d.id, text: 'Del ' + d.id + ': ' + d.tittel }), h('p', { text: d.tekst })]),
        h('ul', { class: 'kortliste' }, alle.filter(function (o) { return o.del === d.id; }).map(kort))
      ]));
    });
    app.appendChild(h('section', { class: 'del', 'aria-labelledby': 'del-logg' }, [
      h('div', { class: 'del-topp' }, [h('h2', { id: 'del-logg', text: 'Innlevering' }), h('p', { text: 'Når du har tatt bildene, velger du ut minst åtte av dem og forklarer hva du har gjort.' })]),
      h('ul', { class: 'kortliste' }, kort(D.fotologg))
    ]));
    app.appendChild(bunn());
  }
  tegn();
  /* tilbakeknappen kan vise en gammel kopi av siden, og en annen fane kan ha krysset av noe */
  window.addEventListener('pageshow', function (e) { if (e.persisted) tegn(); });
  window.addEventListener('storage', function (e) { if (e.key === O.KEY || e.key === O.SVAR || e.key === null) tegn(); });
})();
