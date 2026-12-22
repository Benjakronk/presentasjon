/* prove.js – kunnskapstesten i filmens virkemidler, papirversjonen av den og
   fasiten i lærerveiledningen. Klassisk skript, ingen moduler, ingen nett.
   Starter selv når siden har #prove-app (prove.html) eller
   [data-prove-fasit] (laererveiledning.html). Eksporterer Film.prove.

   Lenker læreren kan bruke (kan kombineres):
     prove.html?modus=ov            Øv: tilbakemelding etter hver oppgave
     prove.html?modus=prove         Prøve: alt rettes til slutt
     &niva=g | m | a                Nivå (alle oppgaver til og med dette nivået)
     &tema=lys,vinkel               Bare disse temaene: utsnitt, vinkel, bevegelse,
                                    komposisjon, lys, klipping, analyse
     &oppgaver=1,4,9                Bare disse oppgavene (overstyrer nivå og tema)
     ?utskrift=1&niva=m             Papirversjon (&fasit=1 gir fasitark)
   Den gamle lenken ?fasit=straks virker fortsatt og betyr modus=ov. */
window.Film = window.Film || {};
(function () {
  'use strict';

  var STORE_KEY = 'film-prove-v2';
  var OLD_KEY = 'film-prove-v1';
  var DECK = 'index.html';
  var PAPER_SEED = 20;

  function refLink(id) { return DECK + '?modus=referanse#' + id; }
  function warn(msg, e) { try { console.warn('[Film] prøve: ' + msg, e || ''); } catch (x) { /* ingen konsoll */ } }

  /* ------------------------------------------------------------------
     Nivåer og temaer
     ------------------------------------------------------------------ */

  var LEVELS = {
    g: { key: 'g', navn: 'Grunnleggende', last: 15, tid: 'ca. 15 min', short: 'G', tekst: 'Kjenn igjen virkemidlene i bilder og bruk riktig fagord.' },
    m: { key: 'm', navn: 'Middels', last: 30, tid: 'ca. 35 min', short: 'M', tekst: 'Alt fra Grunnleggende, og oppgaver om hva valgene gjør med oss som ser.' },
    a: { key: 'a', navn: 'Avansert', last: 36, tid: 'ca. 60 min', short: 'A', tekst: 'Alt fra Middels, og tre skriveoppgaver der du analyserer og planlegger.' }
  };
  var PARTS = [
    { level: 'g', navn: 'Grunnleggende', from: 1, to: 15 },
    { level: 'm', navn: 'Middels', from: 16, to: 30 },
    { level: 'a', navn: 'Avansert', from: 31, to: 36 }
  ];

  var TEMA = {
    utsnitt: { navn: 'Utsnitt', slide: 'utsnitt-oppsummert' },
    vinkel: { navn: 'Vinkler', slide: 'vinkel-normal' },
    bevegelse: { navn: 'Kamerabevegelse', slide: 'bev-panorering' },
    komposisjon: { navn: 'Komposisjon', slide: 'komp-tredjedel' },
    lys: { navn: 'Lys', slide: 'lys-trepunkt' },
    klipping: { navn: 'Klipping', slide: 'klipp-intro' },
    analyse: { navn: 'Analyse og planlegging', slide: 'opps-analyse' }
  };
  var TEMA_ORDER = ['utsnitt', 'vinkel', 'bevegelse', 'komposisjon', 'lys', 'klipping', 'analyse'];

  /* Overskriftene til lysbildene testen lenker til */
  var SLIDE_TITLE = {
    'utsnitt-total': 'Total', 'utsnitt-naer': 'Nærbilde', 'utsnitt-ultranaer': 'Ultranær', 'utsnitt-oppsummert': 'Fra ultratotal til ultranær',
    'vinkel-normal': 'Normalperspektiv', 'vinkel-fugl': 'Fugleperspektiv', 'vinkel-frosk': 'Froskeperspektiv', 'vinkel-skraa': 'Skråstilt kamera', 'vinkel-ots': 'Over skulderen',
    'bev-panorering': 'Panorering og tilt', 'bev-kjoring': 'Kjøring', 'bev-folge': 'Følgekjøring', 'bev-haandholdt': 'Håndholdt', 'bev-zoom-vs-kjoring': 'Zoom eller kjøring?', 'bev-dollyzoom': 'Dolly zoom',
    'komp-tredjedel': 'Tredjedelsregelen', 'komp-blikkrom': 'Blikkrom og negativt rom', 'komp-dybde': 'Forgrunn, mellomgrunn, bakgrunn',
    'lys-trepunkt': 'Trepunktslys', 'lys-high-low': 'High-key og low-key', 'lys-motlys': 'Motlys og silhuett', 'lys-samspill': 'Alt virker sammen',
    'klipp-intro': 'Et klipp er et valg', 'klipp-180': '180-gradersregelen', 'klipp-skudd-motskudd': 'Skudd og motskudd', 'klipp-kuleshov': 'Kulesjov-effekten', 'klipp-parallell': 'Parallellklipping', 'klipp-jump': 'Jump cut', 'klipp-lyd': 'Lyden klipper også',
    'pause-2-tenk-par-del': 'Tenk – par – del', 'opps-tabell': 'Virkemiddel og virkning', 'opps-analyse': 'Slik skriver du om virkemidler'
  };

  var TYPE_NAVN = {
    flervalg: 'Flervalg', bilde: 'Bilde', 'sant-usant': 'Sant eller usant',
    koble: 'Koble', bildekoble: 'Sett navn på bildene', velgbilde: 'Velg bildet',
    klikk: 'Klikk i bildet', kamera: 'Still inn kameraet', sorter: 'Sorter', kortsvar: 'Kortsvar'
  };

  /* Hva hvert utsnitt og hver vinkel er. Brukes når eleven har valgt feil navn på et bilde. */
  var DEF = {
    'Ultratotal': 'I en ultratotal er stedet hovedsaken, og personen er en bitte liten figur i det.',
    'Total': 'I en total ser vi hele personen, fra hodet til føttene.',
    'Halvtotal': 'I en halvtotal er personen kuttet omtrent ved knærne.',
    'Halvnær': 'I en halvnær er personen kuttet omtrent ved livet.',
    'Nær': 'I et nærbilde fyller hodet og skuldrene det meste av bildet.',
    'Ultranær': 'I en ultranær ser vi bare en detalj, for eksempel øynene eller en hånd.',
    'Normalperspektiv': 'I normalperspektiv står kameraet omtrent i øyehøyde, og horisonten er rett.',
    'Fugleperspektiv': 'I fugleperspektiv ser kameraet ned på personen, men på skrå, så vi fortsatt ser ansiktet.',
    'Froskeperspektiv': 'I froskeperspektiv står kameraet lavt og ser opp på personen.',
    'Rett ovenfra': 'Når kameraet står rett ovenfra, ser det loddrett ned, og vi ser mest av issen.',
    'Skråstilt kamera': 'Med skråstilt kamera er hele kameraet vippet sidelengs, så hus og horisont heller.',
    'Over skulderen': 'Over skulderen vil si at vi ser forbi ryggen eller hodet til den ene og inn på den andre.'
  };

  /* Valgene i «Still inn kameraet». Bildene heter prv-kam-<utsnitt>-<vinkel>-<lys>. */
  var KAM = {
    utsnitt: { navn: 'Utsnitt', start: 'halvnaer', valg: [['total', 'Total'], ['halvnaer', 'Halvnær'], ['naer', 'Nær']] },
    vinkel: { navn: 'Vinkel', start: 'normal', valg: [['frosk', 'Froskeperspektiv'], ['normal', 'Normalperspektiv'], ['fugl', 'Fugleperspektiv']] },
    lys: { navn: 'Lys', start: 'lyst', valg: [['lyst', 'Dagslys'], ['lowkey', 'Low-key, lys fra siden'], ['motlys', 'Motlys, lys bakfra']] }
  };
  var KAM_KEYS = ['utsnitt', 'vinkel', 'lys'];
  function kamNavn(k, v) { var f = KAM[k].valg.filter(function (x) { return x[0] === v; })[0]; return f ? f[1] : ''; }
  function kamShot(a) {
    return 'prv-kam-' + KAM_KEYS.map(function (k) { return (a && a[k]) || KAM[k].start; }).join('-');
  }

  /* Bildebeskrivelser: alt-tekst, og synlig reserve når bildet ikke kan vises.
     De beskriver det man ser, uten å røpe fagordet. */
  var SHOT_DESC = {
    'quiz-e': 'Fra kafébordet. Ute i bildekanten, nærmest kameraet, ses bakhodet og skulderen til Bo bakfra. På den andre siden av bordet sitter Ada, sett omtrent fra livet og opp, og ser mot Bo.',
    'quiz-f': 'Bo står tett på kameraet og ser sint ut; vi ser hode og skuldre. Kameraet står i høyde med ansiktet hans. Hele bildet heller kraftig til siden: fasaden, vinduene og klokka bak ham står skjevt. Det er kveld og mørkt, og ansiktet er lyst opp fra én side med harde skygger.',
    'quiz-g': 'En person står i en døråpning, og hele kroppen er med i bildet. Rommet bak henne er sterkt opplyst, mens ingenting lyser på henne forfra. Vi ser bare et svart omriss mot lyset og kan ikke se ansiktet.',
    'quiz-h': 'Ada ses fra livet og opp. Hun står ute på venstre side av bildet og ser mot venstre, rett mot bildekanten. Den store tomme flaten i bildet ligger bak ryggen hennes, til høyre.',
    'quiz-i': 'Ada ses fra livet og opp og smiler. Kameraet står i øyehøyde, og horisonten er rett. Hele bildet er lyst og varmt, med svake, myke skygger.',
    'quiz-j': 'Ada og Bo står vendt mot hverandre på hver sin side av midten av bildet, like store, sett omtrent fra knærne og opp.',
    'prv-ut-ultratotal': 'En stor plass med et langt hus til venstre og en rekke trær innover. Langt borte mellom trærne kan man så vidt se en liten figur i blått.',
    'prv-ut-total': 'Bo står på stien mellom trærne. Vi ser ham fra lua til skoene, med luft over hodet og under føttene.',
    'prv-ut-halvtotal': 'Bo står på stien mellom trærne. Bildet er kuttet ved knærne hans.',
    'prv-ut-halvnaer': 'Bo står på stien mellom trærne. Bildet er kuttet ved livet hans.',
    'prv-ut-naer': 'Hodet og skuldrene til Bo fyller det meste av bildet.',
    'prv-ut-ultranaer': 'To brune øyne og litt av nesen fyller hele bildet.',
    'prv-ada-ultratotal': 'Hele den store plassen med huset bakerst. Ada er en liten rød prikk foran døra.',
    'prv-ada-total': 'Ada står på plassen foran huset. Vi ser henne fra hodet til skoene, og rundt henne ser vi benken, døra, klokka og lykta.',
    'prv-ada-halvtotal': 'Ada står foran huset med benken til venstre. Bildet er kuttet ved knærne hennes.',
    'prv-ada-halvnaer': 'Ada står foran huset med benken til venstre. Bildet er kuttet ved livet hennes.',
    'prv-vi-normal': 'Ada står på plassen. Kameraet er i høyde med øynene hennes, og huset bak står rett.',
    'prv-vi-fugl': 'Kameraet er høyt oppe og ser skrått ned på Ada. Vi ser ansiktet hennes og hele kroppen, med brosteinen som bakgrunn.',
    'prv-vi-frosk': 'Kameraet er nede ved bakken og ser opp på Ada. Hun ruver over hustaket, med himmelen bak hodet.',
    'prv-vi-ovenfra': 'Kameraet ser loddrett ned. Vi ser issen og skuldrene til Ada, skyggen hennes og steinmønsteret på plassen.',
    'prv-vi-skraa': 'Ada står på plassen, og kameraet er i øyehøyde. Huset, døra og bakken heller kraftig til siden.',
    'prv-vi-skulder': 'Til høyre, helt nær kameraet, ser vi bakhodet og skulderen til Ada. Forbi henne ser vi Bo forfra.',
    'prv-bo-normal': 'Bo ses fra knærne og opp. Kameraet er i øyehøyde, og huset bak står rett.',
    'prv-bo-frosk': 'Kameraet er nede ved bakken og ser opp på Bo. Han rager over hustaket.',
    'prv-bo-fugl': 'Kameraet er høyt oppe og ser ned på Bo. Han er liten på den store brosteinsplassen.',
    'prv-bo-skraa': 'Bo ses fra knærne og opp i øyehøyde. Huset og bakken heller til siden.',
    'prv-tilt-1': 'Skoene og leggene til Bo på brosteinen. Kameraet ser ned.',
    'prv-tilt-2': 'Beina og overkroppen til Bo. Kameraet ser rett fram.',
    'prv-tilt-3': 'Overkroppen og ansiktet til Bo, med huset og klokka bak. Kameraet ser litt opp.',
    'prv-inn-start': 'Ada står midt på plassen, langt fra kameraet. Bak henne ser vi en hel rad vinduer, døra og klokka.',
    'prv-inn-zoom': 'Ada ses fra knærne og opp. Huset bak er blitt like mye større som henne, så bare døra og to vinduer får plass.',
    'prv-inn-kjoring': 'Ada ses fra knærne og opp. Huset bak er bare litt større enn før: vi ser fortsatt en rad vinduer, hele døra og klokka.',
    'prv-dz-start': 'Ada ses fra knærne og opp og ser redd ut. Bak henne fyller døra og to vinduer hele bakgrunnen.',
    'prv-dz-slutt': 'Ada er akkurat like stor som i det første bildet. Huset bak ser ut til å ha rykket langt unna, og nå er det plass til mange vinduer og klokka.',
    'prv-trist-vid': 'Den store plassen i skumringen. Huset har lys i vinduene. Ada er en liten figur foran huset, og ansiktet er for lite til å se.',
    'prv-trist-naer': 'Ansiktet til Ada fyller bildet. Munnvikene peker ned, og øyebrynene er løftet på midten.',
    'prv-klikk-blikkrom': 'Bo ses fra livet og opp. Han står til høyre i bildet og ser mot venstre. Mellom ansiktet og venstre bildekant er det en stor, åpen flate med huset i bakgrunnen.',
    'prv-klikk-dybde': 'Nederst til venstre, helt nær kameraet, står en stor krukke med en busk. Midt i bildet står Bo. Lenger bak, litt til høyre, står Ada foran huset.',
    'prv-klikk-tredjedel': 'Ada står midt i bildet og ser mot høyre. Det er like mye plass på begge sider av henne.',
    'prv-lys-highkey': 'Bo foran en lys vegg. Hele bildet er lyst, og ansiktet har nesten ingen skygger.',
    'prv-lys-lowkey': 'Bo foran en svart bakgrunn. Lyset kommer fra siden, så den ene halvdelen av ansiktet er borte i mørket.',
    'prv-lys-motlys': 'Et svart omriss av Bo mot en lys bakgrunn. Vi kan ikke se ansiktet.',
    'prv-lys-varm': 'Bo foran en oransje vegg. Lyset er gyllent, og hele ansiktet er synlig.',
    'prv-akse-ada': 'Ada ses fra livet og opp. Hun står til venstre og ser mot høyre.',
    'prv-akse-bo-ok': 'Bo ses fra livet og opp. Han står til høyre og ser mot venstre, med huset bak seg.',
    'prv-akse-bo-brudd': 'Bo ses fra livet og opp. Han står til venstre og ser mot høyre, med en åpen plass bak seg.',
    'prv-akse-bo-front': 'Bo ses fra livet og opp, og han ser rett i kameraet.',
    'prv-akse-bo-rygg': 'Bo sett bakfra. Vi ser lua og ryggsekken, men ikke ansiktet.'
  };
  var KAM_DESC = {
    total: 'Hele Ada er med i bildet.', halvnaer: 'Ada ses fra livet og opp.', naer: 'Hodet og skuldrene til Ada fyller bildet.',
    frosk: 'Kameraet står lavt og ser opp på henne.', normal: 'Kameraet er i øyehøyde.', fugl: 'Kameraet er høyt oppe og ser ned på henne.',
    lyst: 'Det er lys dag, og hele ansiktet er synlig.', lowkey: 'Det er natt. Lyset kommer fra siden, og halve ansiktet ligger i skygge.', motlys: 'Det er kveld. Lyset kommer bakfra, og ansiktet ligger i mørke.'
  };
  function shotDesc(id) {
    if (SHOT_DESC[id]) return SHOT_DESC[id];
    var m = /^prv-kam-(\w+)-(\w+)-(\w+)$/.exec(id);
    return m ? [KAM_DESC[m[1]], KAM_DESC[m[2]], KAM_DESC[m[3]]].join(' ') : 'Bilde fra 3D-scenen.';
  }

  /* ------------------------------------------------------------------
     Oppgavene
     hvorfor[i] forklarer hvorfor alternativ i er galt (null = riktig svar).
     Rekkefølgen på alternativene stokkes når oppgaven vises.
     ------------------------------------------------------------------ */

  var QUESTIONS = [
    { n: 1, level: 'g', type: 'bildekoble', tema: 'utsnitt', slide: 'utsnitt-oppsummert',
      prompt: 'Her er Bo filmet med seks ulike utsnitt. Hva heter hvert av dem?',
      hint: 'Se hvor bildet kutter Bo: under føttene, ved knærne, ved livet eller ved skuldrene?',
      names: ['Ultratotal', 'Total', 'Halvtotal', 'Halvnær', 'Nær', 'Ultranær'],
      images: [
        { shot: 'prv-ut-ultratotal', cue: 'Her må du lete etter Bo mellom trærne. Det er plassen vi legger merke til.' },
        { shot: 'prv-ut-total', cue: 'Her får vi med hele Bo, fra lua til skoene, og litt av stien rundt ham.' },
        { shot: 'prv-ut-halvtotal', cue: 'Her er Bo kuttet ved knærne.' },
        { shot: 'prv-ut-halvnaer', cue: 'Her er Bo kuttet ved livet, omtrent slik vi ser en vi snakker med.' },
        { shot: 'prv-ut-naer', cue: 'Her ser vi hodet og skuldrene, og ansiktet er lett å lese.' },
        { shot: 'prv-ut-ultranaer', cue: 'Her fyller øynene hele bildet.' }
      ],
      begr: 'Jo tettere utsnittet er, desto mindre ser vi av stedet og desto mer av det personen føler.' },

    { n: 2, level: 'g', type: 'sorter', tema: 'utsnitt', slide: 'utsnitt-oppsummert',
      prompt: 'Sorter utsnittene fra det som viser mest av stedet, til det som går tettest på.',
      hint: '«Ultra» betyr ytterst. Det finnes ett ultrautsnitt i hver ende av rekka.',
      items: ['Ultratotal', 'Total', 'Halvtotal', 'Halvnær', 'Nær', 'Ultranær'],
      begr: 'De vide utsnittene viser hvor vi er. De nære lar oss lese ansiktet, og i en ultranær ser vi bare en detalj.' },

    { n: 3, level: 'g', type: 'velgbilde', tema: 'utsnitt', slide: 'utsnitt-total',
      prompt: 'Regissøren sier: «Jeg vil ha en total av Ada.» Hvilket bilde skal hun ha?',
      hint: 'I en total skal vi kunne se hva personen har på føttene.',
      images: ['prv-ada-total', 'prv-ada-ultratotal', 'prv-ada-halvtotal', 'prv-ada-halvnaer'], correct: 0,
      hvorfor: [null,
        'Dette er en ultratotal. Ada er så liten at plassen og huset tar over hele bildet.',
        'Dette er en halvtotal. Bildet kutter Ada ved knærne, og i en total skal føttene være med.',
        'Dette er en halvnær. Her ser vi bare Ada fra livet og opp, og i en total skal hele kroppen være med.'],
      begr: 'I en total er hele Ada med, fra hodet til skoene, og vi ser også litt av stedet hun står på. Derfor passer totalen godt når vi skal se hva en person gjør med hele kroppen.' },

    { n: 4, level: 'g', type: 'bildekoble', tema: 'vinkel', slide: 'vinkel-normal',
      prompt: 'Kameraet har flyttet seg mellom hvert bilde. Hva heter hver av vinklene?',
      hint: 'Spør deg selv hvor kameraet står: nede ved bakken, i øyehøyde, høyt oppe eller bak ryggen til noen?',
      names: ['Normalperspektiv', 'Fugleperspektiv', 'Froskeperspektiv', 'Rett ovenfra', 'Skråstilt kamera', 'Over skulderen'],
      images: [
        { shot: 'prv-vi-normal', cue: 'Her møter vi Ada i øyehøyde, og huset bak henne står rett.' },
        { shot: 'prv-vi-fugl', cue: 'Her ser vi ned på Ada fra skrått ovenfra, men ansiktet er fortsatt synlig.' },
        { shot: 'prv-vi-frosk', cue: 'Her er kameraet nede ved bakken, og Ada rager over hustaket.' },
        { shot: 'prv-vi-ovenfra', cue: 'Her ser kameraet loddrett ned på issen til Ada.' },
        { shot: 'prv-vi-skraa', cue: 'Her står kameraet i øyehøyde, men huset og bakken heller.' },
        { shot: 'prv-vi-skulder', cue: 'Her ser vi forbi bakhodet til Ada og inn på Bo.' }
      ],
      begr: 'Vinkelen forteller hvor kameraet står i forhold til personen. Den virker sterkt inn på om vi opplever personen som stor, liten eller som en vi er på høyde med.' },

    { n: 5, level: 'g', type: 'flervalg', tema: 'vinkel', slide: 'vinkel-frosk',
      prompt: 'Kameraet står lavt og ser opp på en person. Hvordan virker personen oftest da?',
      hint: 'Tenk på hvordan en voksen ser ut for et lite barn.',
      options: ['Liten og sårbar', 'Rolig og nøytral', 'Mektig og truende', 'Morsom og ufarlig'], correct: 2,
      hvorfor: [
        'Liten og sårbar er det motsatte. Slik virker personen oftest når kameraet ser ned på henne, altså i fugleperspektiv.',
        'Rolig og nøytralt blir det gjerne i normalperspektiv, når kameraet står i øyehøyde. Her må vi se opp på personen.',
        null,
        'En lav vinkel kan være morsom i en komedie, men det vanlige er at personen ruver over oss. Da er «ufarlig» et dårlig ord.'],
      begr: 'I froskeperspektiv ruver personen over oss, og derfor virker hun ofte mektig eller truende. Sammenhengen betyr også noe: Den samme vinkelen kan gjøre en helt ekstra heroisk.' },

    { n: 6, level: 'g', type: 'bilde', tema: 'vinkel', temaLabel: 'Utsnitt og vinkel', temaer: ['vinkel'], slide: 'vinkel-ots',
      images: [{ shot: 'quiz-e' }],
      prompt: 'Bildet er fra en samtale ved kafébordet. Hva kalles denne måten å filme en samtale på?',
      hint: 'Se på den som er nærmest kameraet. Hvilken del av kroppen ser vi forbi?',
      options: ['Subjektivt kamera', 'To-skudd', 'Fugleperspektiv', 'Over skulderen'], correct: 3,
      hvorfor: [
        'I subjektivt kamera ser vi med øynene til Bo, og da kan vi ikke se ham selv. Her er både hodet og skulderen hans med.',
        'I et to-skudd får begge omtrent like stor plass, og vi ser dem gjerne fra siden. Her ser vi Bo bakfra, i utkanten av bildet.',
        'I fugleperspektiv ser kameraet tydelig ned på dem. Her står det omtrent i øyehøyde.',
        null],
      begr: 'Vi ser forbi skulderen og bakhodet til Bo og inn på Ada, som er i halvnær. Slik er vi med i samtalen, nesten som om vi sto bak ham.' },

    { n: 7, level: 'g', type: 'bilde', tema: 'vinkel', slide: 'vinkel-skraa',
      images: [{ shot: 'quiz-f' }],
      prompt: 'Hvilket fagbegrep passer best på dette bildet?',
      hint: 'Se på vinduene og klokka bak Bo.',
      options: ['Froskeperspektiv', 'Skråstilt kamera', 'Panorering', 'Normalperspektiv'], correct: 1,
      hvorfor: [
        'Kameraet står i høyde med ansiktet til Bo. I froskeperspektiv ville det stått lavt og sett opp på ham.',
        null,
        'Panorering er en bevegelse der kameraet svinger sidelengs. Den kan vi ikke se i et stillbilde.',
        'Kameraet står riktignok i øyehøyde, men i normalperspektiv er horisonten rett. Her heller hele huset.'],
      begr: 'Kameraet er vippet sidelengs, så fasaden, vinduene og klokka bak Bo heller. Vi er vant til at hus står rett, og derfor blir vi urolige av et slikt bilde.' },

    { n: 8, level: 'g', type: 'koble', tema: 'bevegelse', slide: 'bev-zoom-vs-kjoring',
      prompt: 'Finn riktig beskrivelse til hver kamerateknikk.',
      hint: 'Prøv med ditt eget hode: Hva skjer når du snur på hodet, nikker eller går framover?',
      left: [
        { text: 'Panorering', tema: 'bevegelse', slide: 'bev-panorering' },
        { text: 'Tilt', tema: 'bevegelse', slide: 'bev-panorering' },
        { text: 'Kjøring', tema: 'bevegelse', slide: 'bev-kjoring' },
        { text: 'Zoom', tema: 'bevegelse', slide: 'bev-zoom-vs-kjoring' }
      ],
      right: ['Hele kameraet flytter seg til et nytt sted', 'Kameraet svinger sidelengs fra samme sted', 'Kameraet står stille, og objektivet forstørrer', 'Kameraet vipper opp eller ned fra samme sted'],
      key: [1, 3, 0, 2],
      begr: 'Panorering og tilt skjer fra samme sted, som når du snur på hodet og nikker. Ved kjøring flytter hele kameraet seg. Zoom er egentlig ingen kamerabevegelse, for det er bare brennvidden som endrer seg.' },

    { n: 9, level: 'g', type: 'bilde', tema: 'bevegelse', slide: 'bev-panorering', serie: true,
      images: [{ shot: 'prv-tilt-1', caption: 'Start' }, { shot: 'prv-tilt-2', caption: 'Midt i' }, { shot: 'prv-tilt-3', caption: 'Slutt' }],
      prompt: 'De tre bildene er hentet fra samme innstilling. Kameraet står på stativ hele tiden. Hva gjør det?',
      hint: 'Følg blikket ditt fra det første bildet til det siste. Hvilken vei flytter det seg?',
      options: ['Det panorerer', 'Det tilter', 'Det kjører innover', 'Det zoomer ut'], correct: 1,
      hvorfor: [
        'Ved panorering svinger kameraet sidelengs, og da ville Bo glidd mot høyre eller venstre. Her er han midt i bildet hele tiden.',
        null,
        'Ved kjøring flytter hele kameraet seg, men her står det på stativ. Bo er også omtrent like stor i alle tre bildene.',
        'Når kameraet zoomer ut, blir Bo mindre, og vi ser mer rundt ham. Her er han omtrent like stor i alle tre bildene.'],
      begr: 'Kameraet vipper fra skoene og opp til ansiktet uten å flytte seg. Det kalles tilt. Vi må vente litt før vi får se hvem det er, og derfor brukes tilt ofte når en ny person skal vises fram.' },

    { n: 10, level: 'g', type: 'flervalg', tema: 'komposisjon', slide: 'komp-tredjedel',
      prompt: 'Hva sier tredjedelsregelen?',
      hint: 'Tenk på rutenettet du kan slå på i kameraet på mobilen.',
      options: ['Det viktige plasseres på eller nær linjene som deler bildet i tre', 'Det viktigste skal stå midt i bildet, så vi finner det med en gang', 'Bildet skal deles i forgrunn, mellomgrunn og bakgrunn, tre lag', 'En scene skal filmes i tre utsnitt: total, halvnær og til slutt nær'], correct: 0,
      hvorfor: [null,
        'Tredjedelsregelen ber deg flytte motivet bort fra midten. Et motiv midt i bildet kan også fungere, men da bruker du symmetri.',
        'Tre lag gir bildet dybde, men det er noe annet. Tredjedelsregelen handler om hvor i bildeflaten motivet står.',
        'Det er vanlig å filme en scene i flere utsnitt, men regelen gjelder komposisjonen i ett enkelt bilde.'],
      begr: 'To vannrette og to loddrette linjer deler bildet i ni ruter. Når motivet ligger på en av linjene eller der to av dem krysser hverandre, blir bildet gjerne både balansert og levende. Du kan bryte regelen når du har en grunn til det.' },

    { n: 11, level: 'g', type: 'klikk', tema: 'komposisjon', slide: 'komp-blikkrom', shot: 'prv-klikk-blikkrom',
      prompt: 'Hvor i bildet er blikkrommet til Bo? Klikk på det.',
      hint: 'Følg nesen hans utover i bildet.',
      zones: [
        { navn: 'plassen over hodet til Bo', x: 0.62, y: 0, w: 0.38, h: 0.11, hvorfor: 'Lufta over hodet kalles hoderom. Blikkrommet ligger i den retningen personen ser.' },
        { navn: 'plassen foran ansiktet til Bo', x: 0, y: 0, w: 0.62, h: 1, ok: true },
        { navn: 'Bo selv', x: 0.62, y: 0.11, w: 0.29, h: 0.89, hvorfor: 'Du klikket på Bo. Blikkrommet er den åpne plassen han ser ut i, altså et sted ved siden av ham.' },
        { navn: 'plassen bak ryggen til Bo', x: 0.91, y: 0.11, w: 0.09, h: 0.89, hvorfor: 'Dette er bak ryggen hans. Blikkrommet ligger foran ansiktet, dit han ser.' }
      ],
      begr: 'Blikkrommet er den åpne plassen mellom ansiktet og bildekanten, i den retningen personen ser. Bo ser mot venstre, og der har han god plass. Da kjennes bildet rolig.' },

    { n: 12, level: 'g', type: 'flervalg', tema: 'lys', slide: 'lys-trepunkt',
      prompt: 'Hvilke tre lamper inngår i trepunktslys?',
      hint: 'Én lampe former ansiktet, én letter skyggene, og én står bak personen.',
      options: ['Forlys, sidelys og taklys', 'Hovedlys, underlys og sidelys', 'Hovedlys, fyllys og baklys', 'Flomlys, lampelys og dagslys'], correct: 2,
      hvorfor: [
        'Disse ordene sier bare hvor lampene står. I trepunktslys har hver lampe en oppgave, og navnene kommer fra den.',
        'Hovedlyset er riktig, men de to andre er ikke med. Underlys er en egen effekt som får ansiktet til å se skummelt ut.',
        null,
        'Dette er ulike lyskilder. Trepunktslys kan lages med hvilke som helst av dem, så lenge hver lampe gjør jobben sin.'],
      begr: 'Hovedlyset former ansiktet, fyllyset letter skyggene fra motsatt side, og baklyset gir en lys kant rundt hår og skuldre, slik at personen skiller seg fra bakgrunnen.' },

    { n: 13, level: 'g', type: 'velgbilde', tema: 'lys', slide: 'lys-high-low',
      prompt: 'Hvilket av bildene har low-key-lys?',
      hint: 'I low-key er det meste av bildet mørkt, men noe av ansiktet er opplyst.',
      images: ['prv-lys-highkey', 'prv-lys-motlys', 'prv-lys-lowkey', 'prv-lys-varm'], correct: 2,
      hvorfor: [
        'Dette er high-key, det motsatte. Alt er lyst, og ansiktet har nesten ingen skygger.',
        'Dette er motlys. Bo er helt svart, men bakgrunnen er lys. I low-key er det mørkt rundt ham også.',
        null,
        'Dette er varmt lys. Fargen er gyllen, men hele ansiktet er synlig, og skyggene er små.'],
      begr: 'I low-key kommer lyset fra få lamper, gjerne bare én fra siden. Resten av bildet er mørkt, og halve ansiktet forsvinner i skyggen. Det kan gi spenning, for vi lurer på hva vi ikke får se.' },

    { n: 14, level: 'g', type: 'flervalg', tema: 'klipping', slide: 'klipp-180',
      prompt: 'Hva sier 180-gradersregelen?',
      hint: 'Tenk deg en strek på gulvet mellom to som snakker sammen.',
      options: ['Kameraet holder seg på samme side av en tenkt linje mellom personene', 'Kameraet skal aldri svinge mer enn 180 grader i en panorering', 'Kameraet skal gå en halv runde rundt personene mens de snakker', 'Klipperen skal veksle mellom to handlinger som skjer samtidig'], correct: 0,
      hvorfor: [null,
        'Regelen gjelder hvor kameraet står når du klipper mellom to bilder. Hvor langt du kan panorere, sier den ingenting om.',
        'Tvert imot: En halv runde rundt personene ville tatt kameraet over linja, og det er det regelen vil unngå.',
        'Det du har valgt, heter parallellklipping.'],
      begr: 'Tenk deg en linje, aksen, mellom de to som snakker. Så lenge kameraet er på den ene siden, ser de mot hverandre i bildet, og vi skjønner hvor de står. Går kameraet over linja, ser det ut som de ser samme vei.' },

    { n: 15, level: 'g', type: 'sant-usant', tema: 'blandet', temaLabel: 'Blandet', temaer: ['bevegelse', 'lys', 'klipping'], slide: 'opps-tabell',
      prompt: 'Er påstandene sanne eller usanne?',
      hint: 'To av påstandene er sanne.',
      items: [
        { text: 'Når man zoomer, flytter kameraet seg.', answer: false, tema: 'bevegelse', slide: 'bev-zoom-vs-kjoring',
          why: 'Ved zoom står kameraet stille. Det er objektivet som forstørrer bildet.' },
        { text: 'Low-key-lys gir mye skygge.', answer: true, tema: 'lys', slide: 'lys-high-low',
          why: 'I low-key er det meste av bildet mørkt, og skyggene er harde.' },
        { text: 'Et jump cut er laget for å være usynlig.', answer: false, tema: 'klipping', slide: 'klipp-jump',
          why: 'I et jump cut hopper bildet brått, så vi merker godt at noen har klippet.' },
        { text: 'I parallellklipping klippes det fram og tilbake mellom to handlinger som skjer samtidig.', answer: true, tema: 'klipping', slide: 'klipp-parallell',
          why: 'Vi følger to handlinger på likt, og ofte lurer vi på om den ene rekker fram til den andre.' }
      ],
      begr: 'Zoom og jump cut er de to som ofte blir misforstått: Kameraet står stille når vi zoomer, og et jump cut er ment å synes.' },

    { n: 16, level: 'm', type: 'bilde', tema: 'utsnitt', slide: 'utsnitt-naer',
      images: [{ shot: 'prv-trist-vid', caption: 'Bilde 1' }, { shot: 'prv-trist-naer', caption: 'Bilde 2' }],
      prompt: 'Begge bildene viser Ada i samme øyeblikk. Hva får vi vite i bilde 2 som vi ikke får vite i bilde 1?',
      hint: 'Dekk til det ene bildet og fortell hva du ser. Så bytter du.',
      options: ['Hvordan hun har det', 'Hvor hun befinner seg', 'Hvilken tid på døgnet det er', 'Hvor langt det er til huset'], correct: 0,
      hvorfor: [null,
        'Stedet ser vi best i bilde 1, der hele plassen og huset er med. I bilde 2 er det bare to vinduer igjen av huset.',
        'Himmelen og de opplyste vinduene i bilde 1 forteller alt at det er kveld.',
        'Avstanden til huset kan vi bare se i bilde 1. I bilde 2 vet vi ikke hvor langt bak vinduene er.'],
      begr: 'I bilde 1 er ansiktet for lite til å lese. I nærbildet ser vi munnvikene og øyebrynene, og vi skjønner at hun er trist. Mange scener bruker begge: først stedet, så følelsen.' },

    { n: 17, level: 'm', type: 'velgbilde', tema: 'vinkel', slide: 'vinkel-fugl',
      prompt: 'Bo gjør akkurat det samme i alle bildene. I hvilket virker han mest liten og sårbar?',
      hint: 'Hvem har overtaket: den som ser ned, eller den som ser opp?',
      images: ['prv-bo-frosk', 'prv-bo-normal', 'prv-bo-skraa', 'prv-bo-fugl'], correct: 3,
      hvorfor: [
        'Her er det omvendt. Kameraet ser opp på Bo i froskeperspektiv, og han rager over hustaket.',
        'Her møter vi Bo i øyehøyde. Han er på like fot med oss og virker verken stor eller liten.',
        'Et skråstilt kamera gir uro, som om noe er galt. Men vi er fortsatt i øyehøyde, så Bo blir ikke mindre av det.',
        null],
      begr: 'I fugleperspektiv ser vi ned på Bo, og den store plassen ligger rundt ham på alle kanter. Han gjør ingenting annerledes, men vi får lyst til å passe på ham.' },

    { n: 18, level: 'm', type: 'flervalg', tema: 'bevegelse', slide: 'bev-zoom-vs-kjoring',
      prompt: 'Hva er forskjellen på zoom og kjøring?',
      hint: 'I det ene tilfellet blir du med inn i rommet. I det andre står du igjen med en kikkert.',
      options: ['Zoom går raskere enn kjøring, men ellers ser de to bevegelsene helt like ut.', 'Ved kjøring flytter kameraet seg og perspektivet endres. Zoom forstørrer bare.', 'Ved zoom flytter kameraet seg nærmere, mens kjøring bare forstørrer bildet.', 'Ved zoom blir bakgrunnen uskarp, mens alt holder seg skarpt under en kjøring.'], correct: 1,
      hvorfor: [
        'Begge kan gå både fort og sakte. Se heller på bakgrunnen: Ved zoom vokser den like mye som personen, ved kjøring gjør den ikke det.',
        null,
        'Her er de to byttet om. Det er ved kjøring kameraet flytter seg.',
        'Skarpheten styres av fokus og blender. Både zoom og kjøring kan ha skarp eller uskarp bakgrunn.'],
      begr: 'Når kameraet kjører, glir det som er nær oss, fortere forbi enn det som er langt unna, og vi kjenner at vi beveger oss inn i rommet. Ved zoom blir alt i bildet like mye større, og vi står på samme sted.' },

    { n: 19, level: 'm', type: 'bilde', tema: 'bevegelse', slide: 'bev-zoom-vs-kjoring', serie: true,
      images: [{ shot: 'prv-inn-start', caption: 'Slik startet begge' }, { shot: 'prv-inn-zoom', caption: 'Slutt A' }, { shot: 'prv-inn-kjoring', caption: 'Slutt B' }],
      prompt: 'To innstillinger starter helt likt. Den ene slutter som bilde A, den andre som bilde B. I hvilken av dem har kameraet kjørt nærmere Ada?',
      hint: 'Ada er like stor i A og B. Se på huset bak henne.',
      options: ['I A, for huset bak har vokst like mye som Ada', 'I A, for vi ser færre vinduer enn vi gjorde i starten', 'I B, for Ada har vokst mye og huset bak bare litt', 'I B, for Ada er blitt større i bildet enn hun er i A'], correct: 2,
      hvorfor: [
        'Det stemmer at huset har vokst like mye som Ada i A. Men det betyr at bildet er forstørret, altså zoomet. Kameraet har stått stille.',
        'Det er riktig at vi ser færre vinduer i A, men det kommer av at hele bildet er forstørret. Det er zoom.',
        null,
        'B er riktig bilde, men begrunnelsen holder ikke. Ada er like stor i A og B. Det er bakgrunnen som skiller dem.'],
      begr: 'I B har kameraet flyttet seg nær Ada, men det er fortsatt langt til huset. Derfor vokser hun mye og huset lite. I A er det zoomet, og da blir alt like mye større.' },

    { n: 20, level: 'm', type: 'flervalg', tema: 'bevegelse', slide: 'bev-folge',
      prompt: 'Les beskrivelsen. Hva kalles kamerabevegelsen?',
      quote: '«Kameraet står på en vogn og ruller ved siden av en syklist i samme fart.»',
      hint: 'Kameraet holder følge.',
      options: ['Følgekjøring', 'Tilt', 'Panorering', 'Zoom'], correct: 0,
      hvorfor: [null,
        'Ved tilt vipper kameraet opp eller ned fra ett sted. Her ruller det bortover.',
        'Ved panorering ville kameraet stått på ett sted og svingt etter syklisten, som ville kommet nærmere og så forsvunnet. Her er det med hele veien.',
        'Ved zoom står kameraet stille. Her flytter hele kameraet seg.'],
      begr: 'Hele kameraet flytter seg sammen med den som filmes, og da er det en følgekjøring. Vi sykler på en måte ved siden av.' },

    { n: 21, level: 'm', type: 'bilde', tema: 'komposisjon', slide: 'komp-blikkrom',
      images: [{ shot: 'quiz-h' }],
      prompt: 'Se på hvor Ada står, og hvor hun ser. Hva er uvanlig med komposisjonen, og hvordan virker det?',
      hint: 'Hvor mye plass har hun foran ansiktet, og hvor mye har hun bak ryggen?',
      options: ['Mye hoderom, så hun virker fri', 'Ledende linjer, så blikket dras innover', 'Symmetri, så bildet virker stabilt', 'Lite blikkrom, så hun virker presset'], correct: 3,
      hvorfor: [
        'Hoderom er lufta over hodet, og det er ikke mye av den her. Den store tomme plassen er bak ryggen hennes.',
        'Ledende linjer er for eksempel en vei eller en rekke lykter som peker mot motivet. Her er det ingen linjer som fører oss mot Ada.',
        'I et symmetrisk bilde er de to halvdelene omtrent like. Her står Ada helt ute på den ene siden.',
        null],
      begr: 'Hun ser rett i bildekanten, og all plassen ligger bak henne. Hun får lite blikkrom og virker stengt inne. Vanligvis gir man plass i den retningen personen ser.' },

    { n: 22, level: 'm', type: 'klikk', tema: 'komposisjon', slide: 'komp-dybde', shot: 'prv-klikk-dybde',
      prompt: 'Bildet har tre lag som gir dybde. Klikk på det som er forgrunnen.',
      hint: 'Hva ville du snublet i først hvis du gikk rett fram fra kameraet?',
      zones: [
        { navn: 'krukka med busken', x: 0.13, y: 0.5, w: 0.27, h: 0.5, ok: true },
        { navn: 'Bo', x: 0.42, y: 0.18, w: 0.135, h: 0.64, hvorfor: 'Du klikket på Bo. Han står midt mellom det nærmeste og det fjerneste, og det kalles mellomgrunnen.' },
        { navn: 'Ada', x: 0.555, y: 0.36, w: 0.1, h: 0.32, hvorfor: 'Du klikket på Ada. Hun står langt bak, foran huset, og hører til i bakgrunnen.' },
        { navn: 'huset', x: 0, y: 0, w: 1, h: 0.62, hvorfor: 'Du klikket på huset. Det er lengst unna kameraet og hører til i bakgrunnen.' },
        { navn: 'bakken', x: 0, y: 0.62, w: 1, h: 0.38, hvorfor: 'Du klikket på bakken. Den går gjennom hele bildet, fra kameraet og helt bort til huset. Se etter tingen som står aller nærmest oss.' }
      ],
      begr: 'Krukka står nærmest kameraet og er forgrunnen. Bo er mellomgrunnen, og Ada og huset er bakgrunnen. Hold hånden over krukka, så ser du at bildet blir flatere.' },

    { n: 23, level: 'm', type: 'klikk', tema: 'komposisjon', slide: 'komp-tredjedel', shot: 'prv-klikk-tredjedel', thirds: true,
      prompt: 'Ada står midt i bildet og ser mot høyre. Du vil følge tredjedelsregelen og samtidig gi henne blikkrom. Klikk der ansiktet hennes bør være.',
      hint: 'Se for deg to loddrette og to vannrette linjer. Hvilket kryss gir henne mest plass foran ansiktet?',
      zones: [
        { navn: 'krysset øverst til venstre', x: 0.2, y: 0.17, w: 0.25, h: 0.33, ok: true },
        { navn: 'midten av bildet', x: 0.45, y: 0, w: 0.11, h: 1, hvorfor: 'Her står hun allerede. Tredjedelsregelen vil ha ansiktet bort fra midten, på en av linjene.' },
        { navn: 'krysset øverst til høyre', x: 0.56, y: 0.17, w: 0.25, h: 0.33, hvorfor: 'Dette er et av kryssene, men Ada ser mot høyre. Her ville hun hatt bildekanten rett foran nesen.' },
        { navn: 'den nedre delen av bildet', x: 0, y: 0.5, w: 1, h: 0.5, hvorfor: 'Så lavt nede ville vi fått et tomt felt over hodet og mistet nesten hele kroppen. Ansiktet pleier å ligge på den øverste vannrette linja.' },
        { navn: 'venstre kant', x: 0, y: 0, w: 0.2, h: 0.5, hvorfor: 'Hun får godt blikkrom her, men dette er helt ute i kanten. Tredjedelslinja ligger litt lenger inn.' },
        { navn: 'høyre kant', x: 0.81, y: 0, w: 0.19, h: 0.5, hvorfor: 'Her ser hun rett ut av bildet og får ikke noe blikkrom. Flytt henne til den andre siden.' },
        { navn: 'øverste kant', x: 0, y: 0, w: 1, h: 0.17, hvorfor: 'Her ville bildekanten kuttet hodet hennes. Den øverste tredjedelslinja ligger lenger ned.' }
      ],
      begr: 'Den loddrette linja til venstre gir Ada to tredjedeler av bildet å se ut i. Øynene ligger gjerne på den øverste vannrette linja, og der de to linjene møtes, passer ansiktet godt.' },

    { n: 24, level: 'm', type: 'bilde', tema: 'lys', slide: 'lys-motlys',
      images: [{ shot: 'quiz-g' }],
      prompt: 'Hvordan er denne personen lyssatt?',
      hint: 'Hvor står lyskilden: foran henne, under henne eller bak henne?',
      options: ['Trepunktslys', 'Underlys', 'Motlys', 'High-key'], correct: 2,
      hvorfor: [
        'I trepunktslys lyser hovedlyset og fyllyset opp ansiktet. Her er ansiktet helt mørkt.',
        'Underlys kommer nedenfra og lyser på haken og nesen. Her treffer ikke noe lys ansiktet.',
        null,
        'I high-key er hele bildet lyst, også personen. Her er hun svart, og det er bare bakgrunnen som er lys.'],
      begr: 'Lyset kommer fra rommet bak henne, og ingenting lyser på henne forfra. Vi ser omrisset, men ikke hvem det er. En slik mørk figur kalles en silhuett.' },

    { n: 25, level: 'm', type: 'kamera', tema: 'vinkel', temaLabel: 'Utsnitt, vinkel og lys', temaer: ['utsnitt', 'vinkel', 'lys'], slide: 'lys-samspill',
      prompt: 'Du har kameraet, og regissøren forteller hvordan bildet skal bli. Velg utsnitt, vinkel og lys.',
      quote: '«Vi skal være så tett på Ada at vi nesten bare ser ansiktet. Hun skal ha makt over oss. Den ene halvdelen av ansiktet skal være opplyst, og den andre skal være borte i mørket.»',
      hint: 'Ta én setning om gangen. Den første handler om utsnittet, den andre om vinkelen og den tredje om lyset.',
      key: { utsnitt: 'naer', vinkel: 'frosk', lys: 'lowkey' },
      slides: { utsnitt: 'utsnitt-naer', vinkel: 'vinkel-frosk', lys: 'lys-high-low' },
      hvorfor: {
        utsnitt: { total: 'I en total ser vi hele Ada, og ansiktet blir altfor lite.', halvnaer: 'I en halvnær er hele overkroppen med. Regissøren vil nesten bare se ansiktet.' },
        vinkel: { normal: 'I normalperspektiv er vi på høyde med Ada, og da har ingen av oss overtaket.', fugl: 'I fugleperspektiv ser vi ned på Ada. Da er det vi som har makten.' },
        lys: { lyst: 'I dagslys er hele ansiktet synlig, og ingenting forsvinner i mørket.', motlys: 'I motlys kommer lyset bakfra, og da blir begge halvdelene av ansiktet mørke.' }
      },
      begr: 'Nærbildet bringer oss tett på, froskeperspektivet gir henne makten, og low-key-lyset fra siden skjuler halve ansiktet. Ada har det samme uttrykket i alle bildene. Det er kameraet og lyset som gjør henne truende.' },

    { n: 26, level: 'm', type: 'koble', tema: 'blandet', temaLabel: 'Blandet', temaer: ['utsnitt', 'vinkel', 'bevegelse', 'lys', 'klipping'], slide: 'opps-tabell',
      prompt: 'Hvilken virkning har hvert virkemiddel oftest?',
      hint: 'Begynn med dem du er sikker på. Hver virkning brukes én gang.',
      left: [
        { text: 'Fugleperspektiv', tema: 'vinkel', slide: 'vinkel-fugl' },
        { text: 'Håndholdt kamera', tema: 'bevegelse', slide: 'bev-haandholdt' },
        { text: 'High-key-lys', tema: 'lys', slide: 'lys-high-low' },
        { text: 'Parallellklipping', tema: 'klipping', slide: 'klipp-parallell' },
        { text: 'Ultranær', tema: 'utsnitt', slide: 'utsnitt-ultranaer' },
        { text: 'Motlys', tema: 'lys', slide: 'lys-motlys' }
      ],
      right: ['Vi lurer på om den ene rekker fram i tide', 'Personen blir en mystisk silhuett', 'Personen virker liten og sårbar', 'Vi forstår at en detalj er viktig', 'Stemningen er lett og trygg', 'Det kjennes urolig, som om vi er der selv'],
      key: [2, 5, 4, 0, 3, 1],
      begr: 'Dette er de vanligste virkningene, men sammenhengen kan endre dem. Fugleperspektiv kan også gi oversikt, og motlys kan være romantisk i en solnedgang.' },

    { n: 27, level: 'm', type: 'flervalg', tema: 'klipping', slide: 'klipp-180',
      prompt: 'To personer snakker sammen. I neste klipp er kameraet flyttet over den tenkte linja mellom dem. Hva skjer?',
      hint: 'Tegn to personer og en linje mellom dem sett ovenfra. Hvem er til venstre når du ser dem fra den andre siden?',
      options: ['Det ser ut som de har byttet plass og ser samme vei.', 'Klippet blir et jump cut, fordi bildet hopper brått.', 'Samtalen virker roligere og mer naturlig for publikum.', 'Vi merker det ikke, for vi følger bare med på replikkene.'], correct: 0,
      hvorfor: [null,
        'Et jump cut kommer når vi klipper mellom to nesten like bilder av det samme, slik at personen hopper. Her er problemet at retningene snur.',
        'Det blir motsatt. Vi må bruke et øyeblikk på å finne ut hvem som sitter hvor, og da faller vi ut av samtalen.',
        'Mange kan ikke forklare hva som er galt, men de fleste merker at noe skurrer. Vi bruker blikkretningen for å holde styr på hvem som er hvor.'],
      begr: 'Dette er et brudd på 180-gradersregelen. På den ene siden av linja ser Ada alltid mot høyre og Bo mot venstre. Fra den andre siden er det omvendt, og når bildene klippes sammen, ser de ikke lenger på hverandre.' },

    { n: 28, level: 'm', type: 'velgbilde', tema: 'klipping', slide: 'klipp-180',
      refs: [{ shot: 'prv-akse-ada', caption: 'Bildet vi klipper fra' }],
      prompt: 'Ada snakker med Bo. Hvilket bilde av Bo kan vi klippe til, slik at det ser ut som de ser på hverandre?',
      hint: 'Ada ser mot høyre. Hvilken vei må Bo se for å møte blikket hennes?',
      images: ['prv-akse-bo-brudd', 'prv-akse-bo-ok', 'prv-akse-bo-front', 'prv-akse-bo-rygg'], correct: 1,
      hvorfor: [
        'Her ser Bo også mot høyre, så det ser ut som begge ser på noe utenfor bildet. Kameraet har gått over linja mellom dem.',
        null,
        'Her ser Bo på oss og ikke på Ada. Det virker som om han snakker til publikum.',
        'Her ser vi bare ryggen til Bo. Han virker vendt bort fra samtalen, og vi ser ikke hva han synes om det Ada sier.'],
      begr: 'Ada ser mot høyre og Bo mot venstre, så blikkene møtes når bildene klippes sammen. Kameraet har holdt seg på samme side av linja mellom dem, og huset er i bakgrunnen i begge bildene.' },

    { n: 29, level: 'm', type: 'flervalg', tema: 'klipping', slide: 'klipp-kuleshov',
      prompt: 'Hva viste Kulesjovs eksperiment?',
      hint: 'Ansiktet var det samme hver gang. Hva var det som ble byttet ut?',
      options: ['At nærbilder alltid gir sterkere følelser enn totaler gjør.', 'At filmer med få klipp virker mer ekte enn andre filmer.', 'At skuespillere må vise tydelige følelser for å bli forstått.', 'At vi tolker et ansikt ut fra bildet det klippes sammen med.'], correct: 3,
      hvorfor: [
        'Utsnittet var likt hele tiden, så eksperimentet kan ikke si noe om forskjellen på nærbilder og totaler.',
        'Eksperimentet viste nettopp hva et klipp kan få til. Det sammenliknet ikke filmer med mange og få klipp.',
        'Det var omvendt. Skuespilleren viste nesten ingenting, og publikum så følelser likevel.',
        null],
      begr: 'Det samme uttrykksløse ansiktet ble klippet sammen med suppe, en kiste og et barn, og publikum så sult, sorg og ømhet. De la selv inn følelsen, ut fra bildet ved siden av.' },

    { n: 30, level: 'm', type: 'sorter', tema: 'klipping', slide: 'klipp-skudd-motskudd',
      images: [{ shot: 'quiz-j', caption: 'Slik kan et to-skudd av Ada og Bo se ut.' }],
      prompt: 'Sett innstillingene i den rekkefølgen en klassisk dialogscene vanligvis bygges opp i.',
      hint: 'Scenen begynner med stedet og slutter tett på en følelse.',
      items: ['Etableringsbilde av stedet', 'To-skudd av Ada og Bo', 'Over skulderen på Ada', 'Over skulderen på Bo', 'Nærbilde av reaksjonen'],
      swap: [2, 3],
      begr: 'Etableringsbildet viser hvor vi er, og to-skuddet viser hvem som er der. Så klippes det fram og tilbake over skuldrene, og nærbildet av reaksjonen kommer når samtalen blir alvorlig. Det spiller ingen rolle hvem av Ada og Bo vi ser først.' },

    { n: 31, level: 'a', type: 'kamera', tema: 'vinkel', temaLabel: 'Utsnitt, vinkel og lys', temaer: ['utsnitt', 'vinkel', 'lys'], slide: 'lys-samspill',
      prompt: 'Nå må du oversette en stemning til kameravalg. Velg utsnitt, vinkel og lys til scenen.',
      quote: '«Ada har nettopp flyttet hit og kjenner ingen. Hun skal virke liten og forlatt på den altfor store plassen. Det er ikke noe skummelt som foregår. Det er midt på en helt vanlig dag.»',
      hint: 'Hvor mye av plassen må vi se? Hvor må kameraet stå for at hun skal virke liten?',
      key: { utsnitt: 'total', vinkel: 'fugl', lys: 'lyst' },
      slides: { utsnitt: 'utsnitt-total', vinkel: 'vinkel-fugl', lys: 'lys-high-low' },
      hvorfor: {
        utsnitt: { halvnaer: 'I en halvnær fyller Ada bildet, og vi ser ikke hvor stor plassen er rundt henne.', naer: 'Et nærbilde ville vist at hun er lei seg, men plassen er borte. Da kan hun ikke bli liten i den.' },
        vinkel: { frosk: 'I froskeperspektiv ruver Ada over oss. Hun virker mektig, og det er det motsatte av forlatt.', normal: 'I normalperspektiv er vi på høyde med Ada. Det er nøytralt, men gjør henne ikke mindre.' },
        lys: { lowkey: 'Low-key gjør scenen mørk og truende, og regissøren sier at det ikke er noe skummelt som foregår.', motlys: 'I motlys er det kveld, og ansiktet blir mørkt. Scenen foregår midt på dagen.' }
      },
      begr: 'Totalen viser hvor mye tom plass det er rundt Ada, og fugleperspektivet gjør henne mindre. Dagslyset holder scenen hverdagslig. Hun kan stå helt nøytralt, og vi synes likevel synd på henne.' },

    { n: 32, level: 'a', type: 'bilde', tema: 'bevegelse', slide: 'bev-dollyzoom',
      images: [{ shot: 'prv-dz-start', caption: 'Start' }, { shot: 'prv-dz-slutt', caption: 'Slutt, noen sekunder senere' }],
      prompt: 'Ada er like stor i begge bildene, men se på huset bak. Bildene viser en dolly zoom. Hvordan lages den, og hvordan virker den?',
      hint: 'To ting skjer på likt, og de drar i hver sin retning. Den ene ville gjort Ada større, den andre mindre.',
      options: [
        'Kameraet kjører inn og zoomer inn samtidig, så alt i bildet vokser fort. Det gir fart.',
        'Kameraet kjører inn og zoomer ut samtidig, så bakgrunnen strekker seg. Det gir svimmelhet.',
        'Kameraet står stille og zoomer langsomt ut, så bakgrunnen vider seg ut. Det gir ensomhet.',
        'Kameraet kjører bakover mens Ada følger etter, så hun er like stor hele tiden. Det gir ro.'], correct: 1,
      hvorfor: [
        'Hvis kameraet både kjørte inn og zoomet inn, ville Ada blitt mye større. Hun er like stor i begge bildene.',
        null,
        'Hvis kameraet bare zoomet ut, ville Ada blitt mindre sammen med alt annet. Hun er like stor i begge bildene.',
        'Hun ville holdt størrelsen, men se på brosteinen og huset: Ada står på samme sted hele tiden. Virkningen er heller ikke rolig.'],
      begr: 'Kjøringen gjør Ada større og zoomen gjør henne mindre, så hun holder størrelsen. Huset bak ser derimot ut til å rykke unna. Det passer når noen får sjokk eller blir svimle. Effekten kalles også Vertigo-effekten, etter filmen til Hitchcock fra 1958.' },

    { n: 33, level: 'a', type: 'flervalg', tema: 'klipping', slide: 'klipp-lyd',
      prompt: 'Vi hører Bo begynne å snakke mens bildet fortsatt viser Ada. Så klippes det til Bo. Hva kalles det?',
      hint: 'Tenk på formen til bokstavene. Hva stikker ut først nederst, der lydsporet ligger?',
      options: ['L-klipp', 'Matchklipp', 'Jump cut', 'J-klipp'], correct: 3,
      hvorfor: [
        'I et L-klipp er det omvendt: Lyden fra det første bildet fortsetter etter at vi har klippet til det neste. Her kommer lyden først.',
        'I et matchklipp ligner de to bildene hverandre i form, bevegelse eller plassering. Her er det lyden som binder dem sammen.',
        'I et jump cut hopper bildet brått fram i tid. Her glir vi over fra Ada til Bo fordi vi allerede hører ham.',
        null],
      begr: 'Når lyden fra neste bilde kommer før selve bildet, kalles det et J-klipp. På klippebordet stikker lyden ut til venstre under bildet, som kroken på en J. Det er mye brukt i samtaler, for der hører vi også stemmen før vi rekker å snu oss.' },

    { n: 34, level: 'a', type: 'kortsvar', tema: 'analyse', temaLabel: 'Bildeanalyse', slide: 'lys-samspill',
      images: [{ shot: 'quiz-i', caption: 'Bilde 1' }, { shot: 'quiz-f', caption: 'Bilde 2' }],
      prompt: 'De to bildene gir oss helt ulike inntrykk av Ada og Bo. Forklar hvordan minst tre valg med kamera og lys gir bildene ulik stemning. Bruk fagbegreper.',
      hint: 'Ta ett virkemiddel om gangen og sammenlign: først lyset, så vinkelen, så utsnittet.',
      lines: 10,
      startere: ['I bilde 1 er lyset ', 'I bilde 2 derimot ', 'Kameraet står ', 'Dette gjør at vi '],
      checklist: [
        'Jeg har satt navn på lyset (high-key og low-key) og forklart hva det gjør.',
        'Jeg har satt navn på vinkelen (normalperspektiv og skråstilt kamera).',
        'Jeg har skrevet om utsnittet, ansiktsuttrykket eller fargene.',
        'Jeg har forklart hvordan hvert valg virker på den som ser.'
      ],
      model: 'Bilde 1 har high-key-lys. Hele bildet er lyst, skyggene er svake, og lyset er varmt, så stemningen blir trygg og lett. Bilde 2 har low-key-lys med harde skygger. Ansiktet til Bo ligger delvis i mørket og virker truende. I bilde 1 står kameraet i øyehøyde med rett horisont, slik at vi møter Ada på like fot. I bilde 2 er kameraet skråstilt, og når huset heller, får vi en følelse av at noe er galt. Utsnittet er også ulikt. Bo er filmet tett på, nesten i nærbilde, og det sinte ansiktet blir ubehagelig. Ada er i halvnær, omtrent så langt unna som en vi står og snakker med.',
      begr: 'Ett poeng for hvert punkt i sjekklista. Det siste punktet er det som skiller en analyse fra en beskrivelse.' },

    { n: 35, level: 'a', type: 'kortsvar', tema: 'analyse', temaLabel: 'Analyse', slide: 'opps-analyse',
      prompt: 'Les beskrivelsen. Forklar hvilke virkemidler som brukes, og hvordan de virker.',
      quote: '«En jente sitter alene på en benk. Scenen åpner i ultratotal filmet ovenfra, i kaldt blått lys. Så klippes det til et ultranært bilde av hånden hennes som knuger en mobil. Deretter følger en langsom kjøring inn mot ansiktet.»',
      hint: 'Beskrivelsen har tre innstillinger. Skriv to setninger om hver: hva vi ser, og hva det gjør med oss.',
      lines: 10,
      startere: ['Scenen åpner med ', 'Det kalde, blå lyset ', 'Når det klippes til hånden, ', 'Til slutt kjører kameraet '],
      checklist: [
        'Utsnitt: Ultratotalen gjør henne liten og ensom, og det ultranære bildet viser at mobilen er viktig.',
        'Vinkel: Fugleperspektivet gjør henne sårbar.',
        'Lys og farge: Det kalde, blå lyset gir en ensom eller trist stemning.',
        'Bevegelse og klipping: Kjøringen bringer oss nærmere følelsen, og klippet fra det store til det lille gir kontrast.'
      ],
      model: 'Åpningsbildet er en ultratotal filmet i fugleperspektiv. Jenta blir liten i bildet, og siden vi ser ned på henne, virker hun sårbar og alene. Det kalde, blå lyset gjør scenen enda mer trist. Så klippes det rett til et ultranært bilde av hånden som knuger mobilen. Kontrasten er stor, for vi går fra en hel plass til én detalj. Vi skjønner at det er noe viktig med mobilen, kanskje en melding hun venter på eller gruer seg til. Til slutt kjører kameraet langsomt inn mot ansiktet. Vi kommer gradvis tettere på, som om noe er i ferd med å gå opp for henne.',
      begr: 'Ett poeng per punkt når du både setter navn på virkemiddelet og forklarer hvordan det virker.' },

    { n: 36, level: 'a', type: 'kortsvar', tema: 'analyse', temaLabel: 'Planlegging', slide: 'pause-2-tenk-par-del',
      prompt: 'Du skal filme: «En elev får vite at hun har vunnet en konkurranse.» Planlegg fire innstillinger. Skriv utsnitt, vinkel og eventuell bevegelse for hver av dem, og begrunn valgene. Skriv også hvordan du vil klippe.',
      hint: 'Begynn med å bestemme hvor i scenen publikum skal forstå at hun har vunnet. Bygg de andre bildene rundt det.',
      lines: 12,
      startere: ['Innstilling 1: ', 'Jeg velger dette fordi ', 'Vinkelen er ', 'Jeg klipper slik at '],
      checklist: [
        'Jeg har fire innstillinger, og hver har både utsnitt og vinkel.',
        'Innstillingene er forskjellige, og de passer til det som skjer.',
        'Jeg har begrunnet valgene med hvordan de virker («fordi …», «slik at …»).',
        'Jeg har tatt et valg om klippingen: rekkefølge, tempo eller overgang.'
      ],
      model: '1) Total i normalperspektiv, kamera på stativ: Eleven sitter i klasserommet med mobilen. Vi ser hvor vi er, og at det er en helt vanlig dag. 2) Ultranær av mobilskjermen i hånden hennes, som subjektivt kamera: Vi leser meldingen sammen med henne og blir spente. 3) Nærbilde i normalperspektiv med en langsom kjøring inn: Vi ser at det går opp for henne, og kommer tett på gleden. 4) Halvtotal i lett froskeperspektiv, håndholdt: Hun reiser seg og jubler. Vinkelen gjør henne stor, og det håndholdte kameraet gir energi. Klipping: Jeg holder tempoet rolig i de tre første og klipper brått til jubelen. Jeg bruker et J-klipp, slik at vi hører henne rope før vi ser det. Da kommer jubelen mer overraskende på oss.',
      begr: 'Det finnes mange gode svar. Se etter om hvert valg er begrunnet med hva det gjør med den som ser filmen.' }
  ];

  QUESTIONS.forEach(function (q) {
    if (q.type === 'kortsvar') q.points = 4;
    else if (['flervalg', 'bilde', 'velgbilde', 'klikk'].indexOf(q.type) >= 0) q.points = 1;
    else q.points = 2;
  });

  function byN(n) { return QUESTIONS[n - 1]; }
  function temaerAv(q) { return q.temaer || [q.tema]; }

  /* Utvalget: { niva, tema: [], oppgaver: [] } */
  function velgOppgaver(sel) {
    if (sel.oppgaver && sel.oppgaver.length) return QUESTIONS.filter(function (q) { return sel.oppgaver.indexOf(q.n) >= 0; });
    var last = (LEVELS[sel.niva] || LEVELS.a).last;
    var out = QUESTIONS.filter(function (q) { return q.n <= last; });
    if (sel.tema && sel.tema.length) {
      out = out.filter(function (q) { return temaerAv(q).some(function (t) { return sel.tema.indexOf(t) >= 0; }); });
    }
    return out;
  }
  function selNavn(sel) {
    if (sel.oppgaver && sel.oppgaver.length) return sel.navn || 'Utvalgte oppgaver';
    var s = LEVELS[sel.niva].navn;
    if (sel.tema && sel.tema.length) s += ', ' + sel.tema.map(function (t) { return TEMA[t].navn.toLowerCase(); }).join(' og ');
    return s;
  }
  function selKey(sel) { return [sel.niva || '', (sel.tema || []).join('.'), (sel.oppgaver || []).join('.')].join('|'); }

  /* ------------------------------------------------------------------
     Hjelpere
     ------------------------------------------------------------------ */

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      });
    }
    if (kids !== undefined && kids !== null) {
      (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return el;
  }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function fmt(x) { return String(Math.round(x * 10) / 10).replace('.', ','); }
  function letter(i) { return 'ABCDEFGH'.charAt(i); }
  function abc(i) { return String.fromCharCode(97 + i); }
  function roundHalf(x) { return Math.round(x * 2) / 2; }
  function stor(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function temaLabel(q) { return q.temaLabel || (TEMA[q.tema] ? TEMA[q.tema].navn : q.tema); }
  function poengTekst(q) { return q.type === 'kortsvar' ? '0–4 poeng' : q.points + ' poeng'; }

  /* Stokking: samme frø gir samme rekkefølge, så den overlever omlasting. */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function perm(seed, n, len) {
    var r = rng(seed * 7919 + n * 104729), out = [], i, j, t;
    for (i = 0; i < len; i++) out.push(i);
    for (i = len - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = out[i]; out[i] = out[j]; out[j] = t; }
    return out;
  }
  /* Startrekkefølge i sorteringsoppgavene: aldri nesten riktig. */
  function startOrder(q, seed) {
    var o, k = 0;
    do { o = perm(seed + k, q.n, q.items.length); k++; }
    while (k < 60 && o.filter(function (x, pos) { return sortCorrectAt(q, o, pos); }).length > 1);
    return o;
  }

  /* ---------- lagring ---------- */
  function readKey(k) { try { var s = window.localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function gyldig(st) {
    return !!(st && st.v === 2 && st.sel && LEVELS[st.sel.niva] && st.svar && typeof st.svar === 'object' && typeof st.seed === 'number' && velgOppgaver(st.sel).length);
  }
  function storeLoad() {
    var s = readKey(STORE_KEY);
    var ut = { v: 2, ov: null, prove: null };
    if (s && s.v === 2) { if (gyldig(s.ov)) ut.ov = s.ov; if (gyldig(s.prove)) ut.prove = s.prove; ut.aktiv = s.aktiv; }
    return ut;
  }
  function storeSave(store) { try { window.localStorage.setItem(STORE_KEY, JSON.stringify(store)); return true; } catch (e) { return false; } }
  /* Den forrige utgaven av prøven hadde andre oppgaver. Navnet og tekstene fra
     de tre skriveoppgavene kan vi ta med over (20, 21, 22 er nå 34, 35, 36). */
  function oldAttempt() {
    var o = readKey(OLD_KEY);
    if (!o || typeof o !== 'object') return null;
    var ut = { navn: typeof o.name === 'string' ? o.name : '', tekst: {} };
    try {
      [20, 21, 22].forEach(function (n) {
        var a = o.answers && o.answers[n];
        if (a && typeof a.text === 'string' && a.text.trim()) ut.tekst[n + 14] = a.text;
      });
    } catch (e) { /* ødelagt lagring */ }
    return ut;
  }
  function oldRemove() { try { window.localStorage.removeItem(OLD_KEY); } catch (e) { /* ingen lagring */ } }

  function params() {
    var out = {};
    try { new URLSearchParams(window.location.search).forEach(function (v, k) { out[k] = v; }); } catch (e) { /* gammel nettleser */ }
    return out;
  }
  function readParams() {
    var p = params();
    var modus = p.modus === 'ov' || p.modus === 'øv' ? 'ov' : p.modus === 'prove' || p.modus === 'prøve' ? 'prove' : null;
    if (!modus && p.utskrift !== '1' && (p.fasit === 'straks' || p.fasit === '1')) modus = 'ov';
    var lv = (p.niva || '').toLowerCase();
    var tema = (p.tema || '').toLowerCase().split(',').filter(function (t) { return !!TEMA[t]; });
    var oppg = (p.oppgaver || '').split(',').map(Number).filter(function (n, i, a) { return n >= 1 && n <= QUESTIONS.length && Math.floor(n) === n && a.indexOf(n) === i; });
    oppg.sort(function (a, b) { return a - b; });
    return {
      papir: p.utskrift === '1', nokkel: p.fasit === '1' || p.fasit === 'ja',
      modus: modus, niva: LEVELS[lv] ? lv : null, tema: tema, oppgaver: oppg,
      harUtvalg: !!(LEVELS[lv] || tema.length || oppg.length)
    };
  }
  function paramSel(p) { return { niva: p.niva || 'a', tema: p.tema, oppgaver: p.oppgaver }; }
  function selQuery(sel) {
    if (sel.oppgaver && sel.oppgaver.length) return '&oppgaver=' + sel.oppgaver.join(',');
    return '&niva=' + sel.niva + (sel.tema && sel.tema.length ? '&tema=' + sel.tema.join(',') : '');
  }

  /* ------------------------------------------------------------------
     Poengberegning
     ------------------------------------------------------------------ */

  function emptyAnswer(q, seed) {
    switch (q.type) {
      case 'sant-usant': return q.items.map(function () { return null; });
      case 'koble': return q.left.map(function () { return null; });
      case 'bildekoble': return q.images.map(function () { return null; });
      case 'kamera': return { utsnitt: null, vinkel: null, lys: null };
      case 'sorter': return { order: startOrder(q, seed || PAPER_SEED), touched: false };
      case 'kortsvar': return { text: '', checks: q.checklist.map(function () { return false; }) };
    }
    return null;
  }

  /* Har eleven begynt? */
  function isAnswered(q, a) {
    if (a === null || a === undefined) return false;
    switch (q.type) {
      case 'flervalg': case 'bilde': case 'velgbilde': return typeof a === 'number';
      case 'klikk': return typeof a.x === 'number';
      case 'sant-usant': case 'koble': case 'bildekoble': return a.some(function (x) { return x !== null; });
      case 'kamera': return KAM_KEYS.some(function (k) { return !!a[k]; });
      case 'sorter': return !!a.touched;
      case 'kortsvar': return !!(a.text && a.text.trim());
    }
    return false;
  }
  /* Er alle delene av oppgaven besvart? */
  function isComplete(q, a) {
    if (!isAnswered(q, a)) return false;
    if (q.type === 'sant-usant' || q.type === 'koble' || q.type === 'bildekoble') return a.every(function (x) { return x !== null; });
    if (q.type === 'kamera') return KAM_KEYS.every(function (k) { return !!a[k]; });
    return true;
  }

  function sortCorrectAt(q, order, pos) {
    var item = order[pos];
    if (item === pos) return true;
    return !!(q.swap && q.swap.indexOf(pos) >= 0 && q.swap.indexOf(item) >= 0);
  }
  /* Første sone som treffes gjelder, så de små tingene står først i lista. */
  function zoneAt(q, a) {
    if (!a) return null;
    for (var i = 0; i < q.zones.length; i++) {
      var z = q.zones[i];
      if (a.x >= z.x && a.x <= z.x + z.w && a.y >= z.y && a.y <= z.y + z.h) return z;
    }
    return null;
  }
  function okZone(q) { return q.zones.filter(function (z) { return z.ok; })[0]; }

  /* Gir { pts, max, status, subs: [{ ok, tema, slide }], self } */
  function score(q, a) {
    var res = { pts: 0, max: q.points, status: 'ubesvart', subs: [], self: false };
    if (a === undefined || (a === null && ['flervalg', 'bilde', 'velgbilde', 'klikk'].indexOf(q.type) < 0)) a = emptyAnswer(q);
    var answered = isAnswered(q, a);
    var enkel = false;
    if (q.type === 'kortsvar') {
      res.self = true;
      res.pts = a.checks.filter(Boolean).length;
      res.status = answered ? 'egen' : 'ubesvart';
      return res;
    }
    if (q.type === 'flervalg' || q.type === 'bilde' || q.type === 'velgbilde') {
      enkel = true;
      res.subs = [{ ok: a === q.correct, tema: q.tema, slide: q.slide }];
    } else if (q.type === 'klikk') {
      enkel = true;
      var z = zoneAt(q, a);
      res.subs = [{ ok: !!(z && z.ok), tema: q.tema, slide: q.slide }];
    } else if (q.type === 'sant-usant') {
      res.subs = q.items.map(function (it, i) { return { ok: a[i] === it.answer, tema: it.tema, slide: it.slide }; });
    } else if (q.type === 'koble') {
      res.subs = q.left.map(function (it, i) { return { ok: a[i] === q.key[i], tema: it.tema, slide: it.slide }; });
    } else if (q.type === 'bildekoble') {
      res.subs = q.images.map(function (im, i) { return { ok: a[i] === i, tema: q.tema, slide: q.slide }; });
    } else if (q.type === 'kamera') {
      res.subs = KAM_KEYS.map(function (k) { return { ok: a[k] === q.key[k], tema: k, slide: q.slides[k] }; });
    } else if (q.type === 'sorter') {
      res.subs = q.items.map(function (it, pos) { return { ok: answered && sortCorrectAt(q, a.order, pos), tema: q.tema, slide: q.slide }; });
    }
    var nOk = res.subs.filter(function (s) { return s.ok; }).length;
    res.frac = nOk / res.subs.length;
    res.pts = enkel ? nOk : roundHalf(res.frac * q.points);
    if (!answered) res.status = 'ubesvart';
    else if (nOk === res.subs.length) res.status = 'riktig';
    else if (nOk > 0) res.status = 'delvis';
    else res.status = 'feil';
    if (res.status === 'delvis' && res.pts >= res.max) res.pts = res.max - 0.5;
    return res;
  }

  /* ord = visningsrekkefølgen (perm), slik at bokstavene stemmer med det eleven ser */
  function correctText(q, ord) {
    switch (q.type) {
      case 'flervalg': case 'bilde': return (ord ? letter(ord.indexOf(q.correct)) + ', ' : '') + q.options[q.correct].replace(/\.$/, '');
      case 'velgbilde': return ord ? 'bilde ' + letter(ord.indexOf(q.correct)) : 'bildet «' + q.images[q.correct] + '»';
      case 'klikk': return okZone(q).navn;
      case 'sant-usant': return q.items.map(function (it, i) { return abc(i) + ' ' + (it.answer ? 'sant' : 'usant'); }).join(', ');
      case 'koble': return q.left.map(function (it, i) { return it.text + ': ' + q.right[q.key[i]].toLowerCase(); }).join('\n');
      case 'bildekoble': return ord
        ? ord.map(function (i, vis) { return letter(vis) + ' ' + q.names[i].toLowerCase(); }).join(', ')
        : q.names.map(function (n, i) { return '«' + q.images[i].shot + '» ' + n.toLowerCase(); }).join(', ');
      case 'kamera': return KAM_KEYS.map(function (k) { return kamNavn(k, q.key[k]); }).join('; ').toLowerCase();
      case 'sorter': return q.items.join(', ');
    }
    return '';
  }

  /* Elevens svar som ren tekst, til resultatet */
  function answerText(q, a, ord) {
    if (!isAnswered(q, a)) return 'Ikke besvart';
    switch (q.type) {
      case 'flervalg': case 'bilde': return letter(ord.indexOf(a)) + ', ' + q.options[a].replace(/\.$/, '');
      case 'velgbilde': return 'Bilde ' + letter(ord.indexOf(a));
      case 'klikk': var z = zoneAt(q, a); return z ? stor(z.navn) : 'Et sted i bildet';
      case 'sant-usant': return q.items.map(function (it, i) { return abc(i) + ' ' + (a[i] === null ? '–' : a[i] ? 'sant' : 'usant'); }).join(', ');
      case 'koble': return q.left.map(function (it, i) { return it.text + ': ' + (a[i] === null ? '–' : q.right[a[i]].toLowerCase()); }).join('\n');
      case 'bildekoble': return ord.map(function (i, vis) { return letter(vis) + ' ' + (a[i] === null ? '–' : q.names[a[i]].toLowerCase()); }).join(', ');
      case 'kamera': return KAM_KEYS.map(function (k) { return a[k] ? kamNavn(k, a[k]) : '–'; }).join('; ');
      case 'sorter': return a.order.map(function (i) { return q.items[i]; }).join(', ');
      case 'kortsvar': return a.text.trim();
    }
    return '';
  }

  /* ------------------------------------------------------------------
     Bilder. Først ferdige stillbilder i img/shots. Finnes de ikke, lastes
     3D-filene og bildet lages på stedet. Går ikke det, vises en beskrivelse.
     ------------------------------------------------------------------ */

  var LIVE_FILES = ['vendor/three.global.js', 'js/look.js', 'js/figures.js', 'js/world.js', 'js/shots.js', 'js/shots-prove.js', 'js/stage3d.js'];
  var live = { cache: {}, queue: [], busy: false, stage: null, host: null, dead: false, loading: null, timer: 0 };

  function loadLive() {
    if (live.loading) return live.loading;
    live.loading = LIVE_FILES.reduce(function (p, src) {
      return p.then(function () {
        if (document.querySelector('script[src="' + src + '"]')) return null;
        return new Promise(function (ok, fail) {
          var s = document.createElement('script');
          s.src = src; s.async = false;
          s.onload = ok; s.onerror = function () { fail(new Error('fant ikke ' + src)); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve());
    return live.loading;
  }
  function closeStage() {
    if (live.stage) { try { live.stage.dispose(); } catch (e) { warn('dispose feilet', e); } }
    if (live.host && live.host.parentNode) live.host.parentNode.removeChild(live.host);
    live.stage = live.host = null;
  }
  function openStage() {
    if (live.stage) return true;
    var S = window.Film.stage3d;
    if (!S || (typeof S.isSupported === 'function' && !S.isSupported())) return false;
    live.host = h('div', { class: 'snap-host', 'aria-hidden': 'true' });
    document.body.appendChild(live.host);
    live.stage = S.initStage(live.host, { mode: 'cut', view: 'camera', ui: 'none', labels: false });
    return !!live.stage;
  }
  function pump() {
    if (live.busy) return;
    var job = live.queue.shift();
    if (!job) { clearTimeout(live.timer); live.timer = setTimeout(closeStage, 20000); return; }
    clearTimeout(live.timer);
    if (live.cache[job.id] || live.dead) { job.done(live.cache[job.id] || null); pump(); return; }
    live.busy = true;
    loadLive().then(function () {
      return new Promise(function (r) { setTimeout(r, 0); });
    }).then(function () {
      if (!openStage()) throw new Error('3D-visningen kan ikke startes');
      if (window.Film.shots && !window.Film.shots.has(job.id)) { warn('ukjent bilde ' + job.id); return null; }
      var url = live.stage.snapshot(job.id, { width: 1280, height: 720, labels: false, overlay: false });
      return typeof url === 'string' && url.indexOf('data:image') === 0 && url.length > 200 ? url : null;
    }).catch(function (e) { live.dead = true; warn('bruker tekstbeskrivelser i stedet for bilder', e); return null; }).then(function (url) {
      if (url) live.cache[job.id] = url;
      live.busy = false;
      try { job.done(url); } catch (e) { warn('bildet kunne ikke settes inn', e); }
      pump();
    });
  }

  /* En bilderamme med stillbilde og reserver. */
  function frame(id, opt) {
    opt = opt || {};
    var fb = h('div', { class: 'img-fallback', 'data-fallback': '', hidden: true }, [h('strong', { text: 'Dette viser bildet' }), h('span', { text: shotDesc(id) })]);
    var img = h('img', { alt: shotDesc(id), width: '1280', height: '720', loading: 'lazy', decoding: 'async' });
    var fr = h('div', { class: 'frame pv-frame', 'data-shot': id }, [img, fb, opt.merke ? h('span', { class: 'pv-merke', 'aria-hidden': 'true', text: opt.merke }) : null]);
    setShot(fr, id);
    return fr;
  }
  function setShot(fr, id) {
    var img = fr.querySelector('img'), fb = fr.querySelector('[data-fallback]');
    fr.setAttribute('data-shot', id);
    img.alt = shotDesc(id);
    fb.querySelector('span').textContent = shotDesc(id);
    var show = function () { fb.hidden = true; img.hidden = false; fr.classList.remove('is-loading'); };
    var fail = function () { img.hidden = true; fb.hidden = false; fr.classList.remove('is-loading'); };
    fr.classList.add('is-loading');
    if (live.cache[id]) { img.onload = show; img.onerror = fail; img.src = live.cache[id]; return; }
    img.onload = function () { if (fr.getAttribute('data-shot') === id) show(); };
    img.onerror = function () {
      img.onerror = fail;
      live.queue.push({ id: id, done: function (url) {
        if (fr.getAttribute('data-shot') !== id) return;
        if (url) img.src = url; else fail();
      } });
      pump();
    };
    img.src = 'img/shots/' + id + '.jpg';
  }
  function figure(im, opt) {
    return h('figure', { class: 'shot' }, [frame(im.shot, opt), im.caption ? h('figcaption', { text: im.caption }) : null]);
  }
  function shotsOf(q) {
    if (q.type === 'klikk') return [q.shot];
    if (q.type === 'kamera') return [kamShot(null)];
    if (q.type === 'velgbilde') return (q.refs || []).map(function (r) { return r.shot; }).concat(q.images);
    return (q.images || []).map(function (im) { return im.shot; });
  }
  function preload(q) {
    if (!q) return;
    shotsOf(q).forEach(function (id) { if (!live.cache[id]) { var i = new Image(); i.src = 'img/shots/' + id + '.jpg'; } });
  }

  /* ------------------------------------------------------------------
     Appen
     ------------------------------------------------------------------ */

  function App(root) {
    this.root = root;
    this.p = readParams();
    this.store = storeLoad();
    this.st = null;       // forsøket som er åpent
    this.rute = '';
  }

  App.prototype.save = function () {
    if (!this.st) return;
    this.st.endret = Date.now();
    this.store[this.st.modus] = this.st;
    this.store.aktiv = this.st.modus;
    this.lagret = storeSave(this.store);
  };

  App.prototype.nyttForsok = function (modus, sel, navn) {
    var seed = Math.floor(Math.random() * 1e6) + 1;
    var svar = {};
    velgOppgaver(sel).forEach(function (q) { svar[q.n] = emptyAnswer(q, seed); });
    var old = oldAttempt();
    if (old) {
      Object.keys(old.tekst).forEach(function (n) { if (svar[n]) svar[n].text = old.tekst[n]; });
      oldRemove();
    }
    this.st = { v: 2, modus: modus, sel: sel, navn: navn || '', seed: seed, svar: svar, merket: {}, prov: {}, hintet: {}, pos: velgOppgaver(sel)[0].n, levert: false, startet: Date.now() };
    this.save();
  };
  App.prototype.apne = function (modus) {
    this.st = this.store[modus];
    this.save();
  };
  App.prototype.qs = function () { return velgOppgaver(this.st.sel); };
  App.prototype.svar = function (q) {
    if (this.st.svar[q.n] === undefined) this.st.svar[q.n] = emptyAnswer(q, this.st.seed);
    return this.st.svar[q.n];
  };
  App.prototype.prov = function (q) { return this.st.prov[q.n] || (this.st.prov[q.n] = { forsok: 0, ferdig: '', sjekket: false, forste: null, galt: [] }); };

  /* Hvor mye av fasiten skal vises? ingen | del (bare hva som er galt) | full */
  App.prototype.visning = function (q) {
    if (this.st.modus === 'prove') return this.st.levert ? 'full' : 'ingen';
    var p = this.st.prov[q.n];
    if (!p) return 'ingen';
    return p.ferdig ? 'full' : p.sjekket ? 'del' : 'ingen';
  };
  App.prototype.ord = function (q) {
    var len = q.type === 'velgbilde' || q.type === 'bildekoble' ? q.images.length : q.type === 'koble' ? q.right.length : q.options ? q.options.length : 0;
    return perm(this.st.seed, q.n, len);
  };

  App.prototype.start = function () {
    var self = this, p = this.p;
    if (p.papir) { renderPaper(this.root, p); return; }
    window.addEventListener('hashchange', function () {
      var r = self.lesRute();
      if (r === null || r === self.rute) return;
      if (r && !self.st) return;
      self.vis(r, { fokus: true });
    });
    var rute = this.lesRute();
    var modus = p.modus || (p.harUtvalg ? 'prove' : this.store.aktiv);
    var lagret = modus && this.store[modus];
    // Omlasting midt i: fortsett på samme sted
    if (rute && lagret && (!p.harUtvalg || selKey(lagret.sel) === selKey(paramSel(p)))) { this.apne(modus); this.vis(rute); return; }
    if (p.harUtvalg && velgOppgaver(paramSel(p)).length) {
      if (lagret && selKey(lagret.sel) === selKey(paramSel(p))) {
        this.apne(modus);
        this.vis(lagret.levert ? 'resultat' : 'oppgave-' + lagret.pos);
        return;
      }
      if (!lagret || !this.harSvar(lagret)) {
        this.nyttForsok(modus, paramSel(p), '');
        this.vis('oppgave-' + this.st.pos);
        return;
      }
    }
    this.vis('');
  };
  App.prototype.harSvar = function (st) {
    return velgOppgaver(st.sel).some(function (q) { return isAnswered(q, st.svar[q.n]); });
  };
  App.prototype.lesRute = function () {
    var t = (window.location.hash || '').slice(1);
    if (t === '' || t === 'oversikt' || t === 'resultat' || /^oppgave-\d+$/.test(t)) return t;
    return null;
  };

  /* Bytter visning. fokus: flytt fokus til overskriften (etter klikk, ikke ved lasting) */
  App.prototype.vis = function (rute, o) {
    o = o || {};
    if (rute && !this.st) rute = '';
    if (rute === 'oversikt' && (this.st.levert || this.st.modus === 'ov')) rute = 'resultat';
    if (rute === 'resultat' && this.st.modus === 'prove' && !this.st.levert) rute = 'oversikt';
    var q = null;
    if (/^oppgave-/.test(rute)) {
      var n = Number(rute.slice(8)), qs = this.qs();
      q = qs.filter(function (x) { return x.n === n; })[0] || qs[0];
      rute = 'oppgave-' + q.n;
    }
    this.rute = rute;
    if (this.lesRute() !== rute) { try { window.location.hash = rute; } catch (e) { /* ok */ } }
    if (q) { this.st.pos = q.n; this.save(); this.renderOppgave(q); }
    else if (rute === 'oversikt') this.renderOversikt();
    else if (rute === 'resultat') this.renderResultat();
    else this.renderStart();
    if (o.fokus) {
      window.scrollTo(0, 0);
      var hd = this.root.querySelector('[data-fokus]');
      if (hd) hd.focus({ preventScroll: true });
    }
  };

  /* ---------- Forsiden ---------- */

  App.prototype.renderStart = function () {
    var self = this, root = this.root, p = this.p;
    root.textContent = '';
    var modus = p.modus || 'ov';
    var niva = p.niva || 'g';
    var lenket = p.oppgaver.length ? p.oppgaver : null;

    var kort = function (name, val, checked, tittel, tekst, tillegg) {
      var id = name + '-' + val;
      return h('label', { class: 'level-card', for: id }, [
        h('input', { type: 'radio', name: name, id: id, value: val, checked: checked }),
        h('span', { class: 'lv-name', text: tittel }),
        h('span', { class: 'lv-badge', text: tillegg || '' }),
        h('span', { class: 'lv-meta', text: tekst })
      ]);
    };

    var antall = h('p', { class: 'hint', 'aria-live': 'polite' });
    var temaFelt = h('fieldset', { class: 'plain pv-temaer' }, [
      h('legend', { class: 'pv-legend', text: 'Hva vil du øve på?' }),
      h('div', { class: 'pv-temavalg' }, TEMA_ORDER.map(function (t) {
        return h('label', { class: 'pv-tema', for: 'tema-' + t }, [
          h('input', { type: 'checkbox', id: 'tema-' + t, name: 'tema', value: t, checked: !p.tema.length || p.tema.indexOf(t) >= 0 }), TEMA[t].navn
        ]);
      })),
      antall
    ]);
    var navnFelt = h('div', { class: 'field' }, [
      h('label', { for: 'navn', text: 'Navn (valgfritt)' }),
      h('input', { type: 'text', id: 'navn', name: 'navn', autocomplete: 'name', maxlength: '80' }),
      h('p', { class: 'hint', text: 'Navnet kommer med når du skriver ut eller kopierer resultatet.' })
    ]);
    var startKnapp = h('button', { type: 'submit', class: 'btn btn-primary' });
    var papir = h('a', { class: 'btn btn-ghost' });
    var advarsel = h('p', { class: 'hint' });
    var nivaFelt = h('fieldset', { class: 'level-choice' }, [h('legend', { class: 'pv-legend', text: 'Velg nivå' })].concat(['g', 'm', 'a'].map(function (k) {
      return kort('niva', k, k === niva, LEVELS[k].navn, LEVELS[k].tekst, LEVELS[k].last + ' oppgaver, ' + LEVELS[k].tid);
    })));

    var form = h('form', { class: 'start-grid', id: 'start-form', novalidate: true }, [
      h('fieldset', { class: 'level-choice' }, [
        h('legend', { class: 'pv-legend', text: 'Hvordan vil du bruke testen?' }),
        h('div', { class: 'pv-modus' }, [
          kort('modus', 'ov', modus === 'ov', 'Øv', 'Du sjekker svaret etter hver oppgave, får hint og kan prøve igjen.'),
          kort('modus', 'prove', modus === 'prove', 'Prøve', 'Du svarer på alt først. Så leverer du og får rettet alt på én gang.')
        ])
      ]),
      lenket ? h('p', { class: 'note-box', text: 'Læreren har valgt ut ' + lenket.length + (lenket.length === 1 ? ' oppgave' : ' oppgaver') + ' til deg.' }) : nivaFelt,
      lenket ? null : temaFelt,
      navnFelt,
      h('div', { class: 'btn-row' }, [startKnapp, papir]),
      advarsel
    ]);

    var les = function () {
      var v = function (n) { var e = form.querySelector('input[name="' + n + '"]:checked'); return e ? e.value : null; };
      var valgt = [];
      each(form.querySelectorAll('input[name="tema"]:checked'), function (c) { valgt.push(c.value); });
      var m = v('modus'), alle = valgt.length === TEMA_ORDER.length;
      // Har læreren lenket til en prøve om bestemte temaer, gjelder det også i prøvemodus
      var tema = m === 'ov' ? (alle ? [] : valgt) : p.tema;
      return { modus: m, ingenTema: m === 'ov' && !valgt.length, sel: { niva: v('niva') || 'a', tema: tema, oppgaver: lenket || [] } };
    };
    var oppdater = function () {
      var x = les(), ant = x.ingenTema ? 0 : velgOppgaver(x.sel).length;
      temaFelt.hidden = x.modus !== 'ov';
      navnFelt.hidden = x.modus !== 'prove';
      antall.textContent = ant ? 'Det blir ' + ant + (ant === 1 ? ' oppgave.' : ' oppgaver.') : x.ingenTema ? 'Kryss av for minst ett tema.' : 'Dette nivået har ingen oppgaver om det temaet. Velg et høyere nivå.';
      startKnapp.textContent = x.modus === 'ov' ? 'Begynn å øve' : 'Start prøven';
      startKnapp.disabled = !ant;
      papir.textContent = 'Papirversjon';
      papir.setAttribute('href', 'prove.html?utskrift=1' + selQuery(x.sel));
      var gml = self.store[x.modus];
      advarsel.textContent = gml && self.harSvar(gml)
        ? (x.modus === 'ov' ? 'Starter du en ny øving, blir den forrige øvingen din slettet.' : 'Starter du en ny prøve, blir svarene fra den forrige prøven din slettet.') : '';
    };
    form.addEventListener('change', oppdater);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var x = les();
      if (x.ingenTema || !velgOppgaver(x.sel).length) return;
      self.nyttForsok(x.modus, x.sel, x.modus === 'prove' ? document.getElementById('navn').value.trim() : '');
      self.vis('oppgave-' + self.st.pos, { fokus: true });
    });

    var gjenoppta = ['prove', 'ov'].filter(function (m) { return self.store[m] && self.harSvar(self.store[m]); }).map(function (m) {
      var st = self.store[m], qs = velgOppgaver(st.sel);
      var gjort = qs.filter(function (q) { return m === 'ov' ? st.prov[q.n] && st.prov[q.n].ferdig : isComplete(q, st.svar[q.n]); }).length;
      return h('div', { class: 'pv-gjenoppta' }, [
        h('p', null, [h('strong', { text: m === 'ov' ? 'Du har en øving' : st.levert ? 'Du har levert en prøve' : 'Du har en påbegynt prøve' }),
          ' (' + selNavn(st.sel) + '). ' + (st.levert ? '' : gjort + ' av ' + qs.length + ' oppgaver er gjort.')]),
        h('button', { type: 'button', class: 'btn', text: st.levert ? 'Se resultatet' : 'Fortsett der du slapp', onclick: function () {
          self.apne(m);
          self.vis(st.levert ? 'resultat' : 'oppgave-' + st.pos, { fokus: true });
        } })
      ]);
    });
    var old = oldAttempt();
    if (old) {
      gjenoppta.push(h('p', { class: 'note-box', text: 'Testen har fått nye oppgaver siden sist, så de gamle svarene dine kan ikke rettes lenger.' +
        (Object.keys(old.tekst).length ? ' Det du skrev i skriveoppgavene, blir med når du starter på nivået Avansert.' : '') }));
    }

    var remse = h('div', { class: 'pv-hero-film', 'aria-hidden': 'true' }, ['quiz-h', 'quiz-f', 'quiz-e'].map(function (id) {
      var i = h('img', { alt: '', width: '1280', height: '720', loading: 'lazy' });
      i.onerror = function () { remse.hidden = true; };
      i.src = 'img/shots/' + id + '.jpg';
      return i;
    }));

    root.appendChild(h('div', { class: 'wrap pv-start' }, [
      h('header', { class: 'hero' }, [
        h('h1', { text: 'Hva ser du i bildet?', tabindex: '-1', 'data-fokus': '' }),
        h('p', { class: 'lead', text: 'Her kan du teste hva du kan om utsnitt, vinkler, kamerabevegelse, komposisjon, lys og klipping. I mange av oppgavene er det bildet du må se nøye på, og i noen er det du som stiller inn kameraet.' }),
        remse
      ]),
      gjenoppta.length ? h('section', { class: 'pv-gjenoppta-liste', 'aria-label': 'Fortsett' }, gjenoppta) : null,
      form,
      h('p', { class: 'hint pv-personvern', text: 'Svarene lagres bare i nettleseren på denne maskinen. Ingenting sendes til læreren eller til noen andre.' })
    ]));
    oppdater();
  };

  /* ---------- Filmremsa: framdrift og hopping ---------- */

  App.prototype.ruteStatus = function (q) {
    var st = this.st, a = st.svar[q.n], p = st.prov[q.n];
    var fasit = this.visning(q) === 'full';
    if (fasit) {
      var r = score(q, a);
      if (r.self) return r.status === 'ubesvart' ? ['tom', 'ikke besvart'] : ['egen', 'egenvurdert'];
      if (st.modus === 'ov') {
        if (p.ferdig === 'vist') return ['feil', 'du så svaret'];
        return p.forsok > 1 ? ['delvis', 'riktig etter ' + p.forsok + ' forsøk'] : ['riktig', 'riktig på første forsøk'];
      }
      return { riktig: ['riktig', 'riktig'], delvis: ['delvis', 'delvis riktig'], feil: ['feil', 'ikke riktig'], ubesvart: ['tom', 'ikke besvart'] }[r.status];
    }
    if (isComplete(q, a)) return ['svart', 'besvart'];
    return isAnswered(q, a) ? ['halv', 'påbegynt'] : ['', 'ikke besvart'];
  };

  App.prototype.renderRemse = function (aktiv) {
    var self = this, st = this.st, qs = this.qs();
    var liste = h('ol', { class: 'pv-ruter' }, qs.map(function (q) {
      var s = self.ruteStatus(q);
      var merket = !!st.merket[q.n];
      return h('li', null, h('button', {
        type: 'button', class: 'pv-rute' + (s[0] ? ' er-' + s[0] : '') + (merket ? ' er-merket' : ''),
        'aria-current': aktiv === q.n ? 'step' : null,
        'aria-label': 'Oppgave ' + q.n + ', ' + s[1] + (merket ? ', markert for senere' : ''),
        onclick: function () { self.vis('oppgave-' + q.n, { fokus: true }); }
      }, [String(q.n), h('span', { class: 'pv-tegn', 'aria-hidden': 'true', text: { riktig: '✓', feil: '✕', delvis: '½', egen: '✎' }[s[0]] || '' })]));
    }));
    var gjort = qs.filter(function (q) { return st.modus === 'ov' ? st.prov[q.n] && st.prov[q.n].ferdig : isComplete(q, st.svar[q.n]); }).length;
    this.remseTekst = st.levert ? 'Levert' : gjort + ' av ' + qs.length + (st.modus === 'ov' ? ' gjort' : ' besvart');
    return h('nav', { class: 'pv-remse no-print', 'aria-label': 'Oppgavene' }, [
      h('div', { class: 'pv-remse-topp' }, [
        h('span', null, [h('strong', { text: st.modus === 'ov' ? 'Øving' : 'Prøve' }), ' ' + selNavn(st.sel)]),
        h('span', { class: 'pv-gjort', text: this.remseTekst }),
        h('button', { type: 'button', class: 'pv-lenke', text: 'Til forsiden', onclick: function () { self.vis('', { fokus: true }); } })
      ]),
      liste
    ]);
  };
  App.prototype.oppdaterRemse = function () {
    var gml = this.root.querySelector('.pv-remse');
    if (!gml) return;
    var scroll = gml.querySelector('.pv-ruter').scrollLeft;
    var ny = this.renderRemse(this.st.pos);
    gml.parentNode.replaceChild(ny, gml);
    ny.querySelector('.pv-ruter').scrollLeft = scroll;
  };
  function sentrer(root) {
    var l = root.querySelector('.pv-ruter'), b = root.querySelector('.pv-rute[aria-current]');
    if (l && b) l.scrollLeft = b.offsetLeft - l.offsetLeft - l.clientWidth / 2 + b.clientWidth / 2;
  }

  /* ---------- Én oppgave ---------- */

  App.prototype.settSvar = function (q, val) {
    this.st.svar[q.n] = val;
    this.save();
    this.oppdaterRemse();
    var m = this.root.querySelector('.pv-mangler');
    if (m) m.textContent = '';
  };

  App.prototype.renderOppgave = function (q) {
    var self = this, st = this.st, qs = this.qs();
    var idx = qs.indexOf(q);
    var vis = this.visning(q);
    var root = this.root;
    root.textContent = '';

    var delt = q.type === 'klikk' || q.type === 'kamera' || (q.type === 'bilde' && q.images.length === 1);
    var hode = h('header', { class: 'pv-hode' }, [
      h('p', { class: 'pv-meta', text: 'Oppgave ' + q.n + '. ' + temaLabel(q) + ', ' + poengTekst(q) }),
      h('h1', { class: 'pv-sporsmal', id: 'pv-sp', tabindex: '-1', 'data-fokus': '', text: q.prompt }),
      q.quote ? h('blockquote', { class: 'pv-sitat', text: q.quote }) : null
    ]);
    var w = this.widget(q, vis);
    var fb = h('div', { class: 'pv-tilbakemelding', 'aria-live': 'polite' });
    if (vis !== 'ingen') fb.appendChild(this.tilbakemelding(q, vis));

    var bilder = null;
    if ((q.type === 'bilde' || q.type === 'sorter' || q.type === 'kortsvar') && q.images) {
      bilder = h('div', { class: 'pv-bilder antall-' + q.images.length + (q.serie ? ' er-serie' : '') }, q.images.map(function (im) { return figure(im); }));
    } else if (q.refs) {
      bilder = h('div', { class: 'pv-bilder er-referanse' }, q.refs.map(function (im) { return figure(im); }));
    }
    var hoyre = h('div', { class: 'pv-svar' }, vis === 'del' ? [w.svar, fb, this.handlinger(q, vis)] : [w.svar, this.handlinger(q, vis), fb]);
    var kort = h('article', { class: 'pv-oppgave type-' + q.type + (delt ? ' er-delt' : ''), 'aria-labelledby': 'pv-sp' }, delt
      ? [h('div', { class: 'pv-venstre' }, [w.bilde || bilder]), h('div', { class: 'pv-hoyre' }, [hode, hoyre])]
      : [hode, bilder, hoyre]);

    var forrige = qs[idx - 1], neste = qs[idx + 1];
    var slutt = st.modus === 'ov' || st.levert ? ['resultat', 'Se resultatet'] : ['oversikt', 'Se over og lever'];
    var nav = h('div', { class: 'pv-nav no-print' }, h('div', { class: 'pv-nav-inn' }, [
      h('button', { type: 'button', class: 'btn', disabled: !forrige, text: 'Forrige', onclick: function () { self.vis('oppgave-' + forrige.n, { fokus: true }); } }),
      st.levert ? h('span') : h('button', { type: 'button', class: 'btn btn-ghost pv-merk', 'aria-pressed': st.merket[q.n] ? 'true' : 'false', text: 'Kom tilbake hit', onclick: function () {
        st.merket[q.n] = !st.merket[q.n];
        this.setAttribute('aria-pressed', String(!!st.merket[q.n]));
        self.save(); self.oppdaterRemse();
      } }),
      neste
        ? h('button', { type: 'button', class: 'btn' + (st.modus === 'ov' && vis !== 'full' ? '' : ' btn-primary'), text: 'Neste', onclick: function () { self.vis('oppgave-' + neste.n, { fokus: true }); } })
        : h('button', { type: 'button', class: 'btn btn-primary', text: slutt[1], onclick: function () { self.vis(slutt[0], { fokus: true }); } })
    ]));

    root.appendChild(h('div', { class: 'pv-wrap' }, [
      this.renderRemse(q.n), kort,
      this.lagret === false ? h('p', { class: 'hint', text: 'Nettleseren vil ikke lagre svarene. Ikke lukk eller last siden på nytt før du er ferdig.' }) : null
    ]));
    root.appendChild(nav);
    sentrer(root);
    preload(neste);
  };

  /* Knappene under svaret i øvemodus: hint, sjekk, prøv igjen, vis svaret */
  App.prototype.handlinger = function (q, vis) {
    var self = this, st = this.st;
    if (st.modus !== 'ov' || vis === 'full') return null;
    var p = this.prov(q), skrive = q.type === 'kortsvar';
    var tegnOmFb = function () { self.renderOppgave(q); var f = self.root.querySelector('.feedback'); if (f) { f.focus({ preventScroll: true }); var k = self.root.querySelector('.pv-svar').lastElementChild; if (k.scrollIntoView) k.scrollIntoView({ block: 'nearest' }); if (f.getBoundingClientRect().top < 0) f.scrollIntoView(); } };
    var ferdig = function (hva) {
      if (!p.forste) p.forste = self.maal(q);
      p.ferdig = hva; p.sjekket = true; self.save(); tegnOmFb();
    };
    var kids;
    if (vis === 'del') {
      kids = [
        h('button', { type: 'button', class: 'btn btn-primary', text: 'Prøv igjen', onclick: function () {
          p.sjekket = false;
          if (['flervalg', 'bilde', 'velgbilde', 'klikk'].indexOf(q.type) >= 0) st.svar[q.n] = null;
          self.save(); self.renderOppgave(q);
          var f = self.root.querySelector('.pv-svar input:not([disabled]), .pv-svar select, .pv-svar button:not([disabled]), .pv-klikk');
          if (f) f.focus({ preventScroll: true });
        } }),
        h('button', { type: 'button', class: 'btn', text: 'Vis svaret', onclick: function () { ferdig('vist'); } })
      ];
      return h('div', { class: 'pv-handlinger no-print' }, h('div', { class: 'btn-row' }, kids));
    }
    var mangler = h('p', { class: 'pv-mangler', role: 'status' });
    var hint = h('p', { class: 'pv-hint', role: 'status' });
    var hintKnapp = h('button', { type: 'button', class: 'btn', text: 'Gi meg et hint', onclick: function () {
      st.hintet[q.n] = true; self.save();
      hint.textContent = q.hint; hintKnapp.hidden = true;
    } });
    if (st.hintet[q.n]) { hint.textContent = q.hint; hintKnapp.hidden = true; }
    kids = [
      h('button', { type: 'button', class: 'btn btn-primary', text: skrive ? 'Vis sjekkliste og eksempelsvar' : 'Sjekk svaret', onclick: function () {
        var a = self.svar(q);
        if (!isComplete(q, a)) {
          mangler.textContent = skrive ? 'Skriv noe selv først, så får du mer ut av eksempelsvaret.'
            : !isAnswered(q, a) ? { klikk: 'Klikk i bildet først.', velgbilde: 'Velg et bilde først.', sorter: 'Flytt på noe i lista først.' }[q.type] || 'Velg et svar først.'
            : 'Du mangler noen svar.';
          return;
        }
        p.forsok++;
        if (!p.forste) p.forste = self.maal(q);
        if (skrive) { ferdig('egen'); return; }
        if (score(q, a).status === 'riktig') { ferdig('riktig'); return; }
        if (typeof a === 'number' && p.galt.indexOf(a) < 0) p.galt.push(a);
        p.sjekket = true; self.save(); tegnOmFb();
      } }),
      hintKnapp
    ];
    return h('div', { class: 'pv-handlinger no-print' }, [hint, h('div', { class: 'btn-row' }, kids), mangler]);
  };
  /* Resultatet av første forsøk. Det er dette som teller i oversikten over øvingen. */
  App.prototype.maal = function (q) {
    var a = this.svar(q);
    return { pts: score(q, a).pts, ok: score(q, a).subs.map(function (s) { return s.ok; }) };
  };

  /* ---------- Svarfeltene ---------- */

  function merk(el, ok) { el.classList.add(ok ? 'is-correct' : 'is-wrong'); }

  App.prototype.widget = function (q, vis) {
    switch (q.type) {
      case 'flervalg': case 'bilde': return { svar: this.wFlervalg(q, vis) };
      case 'velgbilde': return { svar: this.wVelgbilde(q, vis) };
      case 'sant-usant': return { svar: this.wSant(q, vis) };
      case 'koble': return { svar: this.wKoble(q, vis) };
      case 'bildekoble': return { svar: this.wBildekoble(q, vis) };
      case 'sorter': return { svar: this.wSorter(q, vis) };
      case 'klikk': return this.wKlikk(q, vis);
      case 'kamera': return this.wKamera(q, vis);
      case 'kortsvar': return { svar: this.wKortsvar(q, vis) };
    }
    return { svar: h('div') };
  };

  App.prototype.wFlervalg = function (q, vis) {
    var self = this, a = this.svar(q), galt = this.st.modus === 'ov' ? this.prov(q).galt : [];
    return h('fieldset', { class: 'plain' }, [h('legend', { class: 'sr-only', text: 'Svaralternativer' }), h('div', { class: 'opts' }, this.ord(q).map(function (i, plass) {
      var id = 'pv-o' + i, provd = vis === 'ingen' && galt.indexOf(i) >= 0;
      var lab = h('label', { class: 'opt' + (provd ? ' er-provd' : ''), for: id, 'data-i': String(i) }, [
        h('input', { type: 'radio', name: 'pv-svar', id: id, value: String(i), checked: a === i, disabled: vis !== 'ingen' || provd, onchange: function () { self.settSvar(q, i); } }),
        h('span', { class: 'letter', text: letter(plass) }), h('span', { text: q.options[i] }),
        provd ? h('span', { class: 'mark', text: 'Prøvd' }) : null
      ]);
      if (vis === 'full' && i === q.correct) { merk(lab, true); lab.appendChild(h('span', { class: 'mark', text: a === i ? 'Ditt svar, riktig' : 'Riktig svar' })); }
      else if (vis !== 'ingen' && a === i) { merk(lab, false); lab.appendChild(h('span', { class: 'mark', text: 'Ditt svar' })); }
      return lab;
    }))]);
  };

  App.prototype.wVelgbilde = function (q, vis) {
    var self = this, a = this.svar(q), galt = this.st.modus === 'ov' ? this.prov(q).galt : [];
    return h('fieldset', { class: 'plain' }, [h('legend', { class: 'sr-only', text: 'Velg ett av bildene' }), h('div', { class: 'pv-bildevalg' }, this.ord(q).map(function (i, plass) {
      var id = 'pv-o' + i, provd = vis === 'ingen' && galt.indexOf(i) >= 0;
      var tekst = h('span', { class: 'pv-bv-tekst' }, 'Bilde ' + letter(plass));
      var lab = h('label', { class: 'pv-bv' + (provd ? ' er-provd' : ''), for: id, 'data-i': String(i) }, [
        frame(q.images[i]),
        h('span', { class: 'pv-bv-linje' }, [
          h('input', { type: 'radio', name: 'pv-svar', id: id, value: String(i), checked: a === i, disabled: vis !== 'ingen' || provd, onchange: function () { self.settSvar(q, i); } }), tekst])
      ]);
      if (vis === 'full' && i === q.correct) { merk(lab, true); tekst.textContent += a === i ? ': ditt svar, riktig' : ': riktig svar'; }
      else if (vis !== 'ingen' && a === i) { merk(lab, false); tekst.textContent += ': ditt svar'; }
      else if (provd) tekst.textContent += ': prøvd';
      return lab;
    }))]);
  };

  App.prototype.wSant = function (q, vis) {
    var self = this, a = this.svar(q);
    return h('div', { class: 'tf' }, q.items.map(function (it, i) {
      var valg = function (val, lab) {
        var id = 'pv-s' + i + (val ? 't' : 'f');
        return h('label', { for: id }, [h('input', { type: 'radio', name: 'pv-s' + i, id: id, checked: a[i] === val, disabled: vis !== 'ingen', onchange: function () {
          var cur = self.svar(q).slice(); cur[i] = val; self.settSvar(q, cur);
        } }), lab]);
      };
      var row = h('fieldset', { class: 'plain tf-row', 'data-i': String(i) }, [
        h('legend', { class: 'sr-only', text: 'Påstand ' + abc(i) + ': ' + it.text }),
        h('span', { class: 'tf-text' }, abc(i) + ') ' + it.text),
        h('span', { class: 'tf-choices' }, [valg(true, 'Sant'), valg(false, 'Usant')])
      ]);
      if (vis !== 'ingen') {
        var ok = a[i] === it.answer;
        merk(row, ok);
        row.appendChild(h('span', { class: 'sub-feedback' }, vis === 'del' && !ok
          ? [h('b', { text: 'Ikke riktig. ' }), 'Tenk gjennom denne en gang til.']
          : [h('b', { text: ok ? 'Riktig. ' : a[i] === null ? 'Ikke besvart. Påstanden er ' + (it.answer ? 'sann. ' : 'usann. ') : 'Feil. Påstanden er ' + (it.answer ? 'sann. ' : 'usann. ') }), it.why]));
      }
      return row;
    }));
  };

  App.prototype.velger = function (q, i, tekster, rekke, vis, id) {
    var self = this, a = this.svar(q);
    var sel = h('select', { id: id, disabled: vis !== 'ingen', onchange: function () {
      var cur = self.svar(q).slice();
      cur[i] = sel.value === '' ? null : Number(sel.value);
      self.settSvar(q, cur);
    } }, [h('option', { value: '', text: 'Velg …' })].concat(rekke.map(function (j) { return h('option', { value: String(j), text: tekster[j], selected: a[i] === j }); })));
    return sel;
  };

  App.prototype.wKoble = function (q, vis) {
    var self = this, a = this.svar(q), ord = this.ord(q);
    return h('div', { class: 'match' }, q.left.map(function (it, i) {
      var id = 'pv-m' + i;
      var row = h('div', { class: 'match-row', 'data-i': String(i) }, [h('label', { for: id, text: it.text }), self.velger(q, i, q.right, ord, vis, id)]);
      if (vis !== 'ingen') {
        var ok = a[i] === q.key[i];
        merk(row, ok);
        var eier = a[i] === null ? null : q.left[q.key.indexOf(a[i])];
        row.appendChild(h('span', { class: 'sub-feedback' }, ok ? h('b', { text: 'Riktig' }) : [
          h('b', { text: a[i] === null ? 'Ikke besvart. ' : 'Ikke riktig. ' }),
          eier && vis === 'full' ? 'Det du valgte, hører til «' + eier.text + '». ' : eier ? 'Det du valgte, passer bedre til et av de andre begrepene. ' : '',
          vis === 'full' ? 'Riktig svar: ' + q.right[q.key[i]] + '.' : ''
        ]));
      }
      return row;
    }));
  };

  App.prototype.wBildekoble = function (q, vis) {
    var self = this, a = this.svar(q);
    var alle = q.names.map(function (n, i) { return i; });
    return h('div', { class: 'pv-navngi' }, this.ord(q).map(function (i, plass) {
      var id = 'pv-b' + i, im = q.images[i];
      var kort = h('div', { class: 'pv-navn-kort', 'data-i': String(i) }, [
        frame(im.shot, { merke: letter(plass) }),
        h('label', { class: 'sr-only', for: id, text: 'Navn på bilde ' + letter(plass) }),
        self.velger(q, i, q.names, alle, vis, id)
      ]);
      if (vis !== 'ingen') {
        var ok = a[i] === i;
        merk(kort, ok);
        kort.appendChild(h('p', { class: 'sub-feedback' }, ok ? [h('b', { text: 'Riktig. ' }), im.cue] : [
          h('b', { text: a[i] === null ? 'Ikke besvart. ' : 'Ikke ' + q.names[a[i]].toLowerCase() + '. ' }),
          a[i] === null ? '' : DEF[q.names[a[i]]] + ' ',
          im.cue + (vis === 'full' ? ' Dette er ' + q.names[i].toLowerCase() + '.' : '')
        ]));
      }
      return kort;
    }));
  };

  App.prototype.wSorter = function (q, vis, host) {
    var self = this, a = this.svar(q), laast = vis !== 'ingen';
    host = host || h('div', { class: 'pv-sorter' });
    host.textContent = '';
    var si = h('p', { class: 'sr-only', 'aria-live': 'polite' });
    var liste = h('ol', { class: 'sort-list' }, a.order.map(function (item, pos) {
      var txt = q.items[item];
      var flytt = function (dir) {
        var ord = self.svar(q).order.slice(), til = pos + dir;
        ord[pos] = ord[til]; ord[til] = item;
        self.settSvar(q, { order: ord, touched: true });
        self.wSorter(q, vis, host);
        var li = host.querySelectorAll('.sort-item')[til];
        (li.querySelector('button[data-dir="' + dir + '"]:not([disabled])') || li.querySelector('button:not([disabled])')).focus();
        host.querySelector('[aria-live]').textContent = '«' + txt + '» er nå nummer ' + (til + 1) + ' av ' + ord.length + '.';
      };
      var li = h('li', { class: 'sort-item', 'data-pos': String(pos) }, [
        h('span', { class: 'sort-text', text: txt }),
        h('span', { class: 'sort-btns' }, laast ? [] : [
          h('button', { type: 'button', 'aria-label': 'Flytt «' + txt + '» opp', disabled: pos === 0, 'data-dir': '-1', text: '▲', onclick: function () { flytt(-1); } }),
          h('button', { type: 'button', 'aria-label': 'Flytt «' + txt + '» ned', disabled: pos === a.order.length - 1, 'data-dir': '1', text: '▼', onclick: function () { flytt(1); } })
        ])
      ]);
      if (laast) {
        var ok = a.touched && sortCorrectAt(q, a.order, pos);
        merk(li, ok);
        var bytt = q.swap && q.swap.indexOf(pos) >= 0;
        li.appendChild(h('span', { class: 'sub-feedback' }, ok ? h('b', { text: 'Riktig plass' }) : [h('b', { text: 'Feil plass. ' }),
          vis === 'full' ? 'Her skal det stå «' + q.items[pos] + '»' + (bytt ? ' eller «' + q.items[q.swap[0] === pos ? q.swap[1] : q.swap[0]] + '»' : '') + '.'
          : '«' + txt + '» skal lenger ' + (pos < item ? 'ned' : 'opp') + '.']));
      }
      return li;
    }));
    host.appendChild(liste);
    host.appendChild(si);
    if (!laast && !a.touched) host.appendChild(h('p', { class: 'hint', text: 'Flytt med pilknappene. Det øverste kommer først.' }));
    return host;
  };

  App.prototype.wKlikk = function (q, vis) {
    var self = this, a = this.svar(q), laast = vis !== 'ingen';
    var kryss = h('span', { class: 'pv-kryss', 'aria-hidden': 'true', hidden: true });
    var fr = frame(q.shot);
    var si = h('p', { class: 'sr-only', 'aria-live': 'polite' });
    var liste = h('select', { id: 'pv-sted' }, [h('option', { value: '', text: 'Velg et sted …' })].concat(perm(this.st.seed, q.n, q.zones.length).map(function (i) {
      return h('option', { value: String(i), text: stor(q.zones[i].navn) });
    })));
    var tegn = function () {
      var x = self.svar(q);
      kryss.hidden = !x;
      if (x) { kryss.style.left = x.x * 100 + '%'; kryss.style.top = x.y * 100 + '%'; }
    };
    var sett = function (x, y, si2) {
      x = Math.min(1, Math.max(0, x)); y = Math.min(1, Math.max(0, y));
      self.settSvar(q, { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 });
      tegn();
      if (si2) { var z = zoneAt(q, { x: x, y: y }); si.textContent = 'Krysset står på: ' + (z ? z.navn : 'et sted i bildet') + '.'; }
    };
    fr.appendChild(kryss);
    if (vis === 'full') {
      var z = okZone(q);
      fr.appendChild(h('span', { class: 'pv-fasitsone', 'aria-hidden': 'true', style: 'left:' + z.x * 100 + '%;top:' + z.y * 100 + '%;width:' + z.w * 100 + '%;height:' + z.h * 100 + '%' }));
      if (q.thirds) fr.appendChild(h('span', { class: 'pv-tredjedeler', 'aria-hidden': 'true' }));
    }
    var flate = h('div', laast ? { class: 'pv-klikk er-laast' } : {
      class: 'pv-klikk', tabindex: '0', role: 'application', 'aria-label': 'Bilde du kan klikke i. ' + shotDesc(q.shot), 'aria-describedby': 'pv-klikkhjelp',
      onclick: function (ev) {
        var r = fr.getBoundingClientRect();
        sett((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height);
      },
      onkeydown: function (ev) {
        var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
        if (!d) return;
        ev.preventDefault();
        var x = self.svar(q) || { x: 0.5, y: 0.5 }, s = ev.shiftKey ? 0.01 : 0.04;
        sett(x.x + d[0] * s, x.y + d[1] * s, true);
      }
    }, fr);
    tegn();
    liste.addEventListener('change', function () {
      if (liste.value === '') return;
      var z = q.zones[Number(liste.value)], m = { x: z.x + z.w / 2, y: z.y + z.h / 2 };
      // Midten av en stor flate kan være dekket av noe som ligger foran. Finn et punkt som treffer.
      for (var i = 0; i < 400 && zoneAt(q, m) !== z; i++) m = { x: z.x + z.w * ((i % 20) + 0.5) / 20, y: z.y + z.h * (Math.floor(i / 20) + 0.5) / 20 };
      sett(m.x, m.y, true);
    });
    return {
      bilde: h('div', null, [flate, si]),
      svar: laast ? h('div') : h('div', { class: 'pv-klikkhjelp' }, [
        h('p', { class: 'hint', id: 'pv-klikkhjelp', text: 'Klikk eller trykk i bildet for å sette krysset. Du kan flytte det så mange ganger du vil. Med tastatur bruker du piltastene.' }),
        h('details', null, [h('summary', { text: 'Velg fra en liste i stedet' }), h('label', { for: 'pv-sted', class: 'sr-only', text: 'Sted i bildet' }), liste])
      ])
    };
  };

  App.prototype.wKamera = function (q, vis) {
    var self = this;
    var fr = frame(kamShot(this.svar(q)));
    var tekst = h('p', { class: 'pv-kamtekst', 'aria-live': 'polite' });
    var skriv = function () {
      var a = self.svar(q);
      tekst.textContent = isAnswered(q, a) ? 'Kameraet viser: ' + KAM_KEYS.map(function (k) { return kamNavn(k, a[k] || KAM[k].start).toLowerCase(); }).join(', ') + '.' : 'Slik ser bildet ut før du har stilt inn noe.';
    };
    skriv();
    return {
      bilde: h('div', { class: 'pv-soker' }, [fr, tekst]),
      svar: h('div', { class: 'pv-innstillinger' }, KAM_KEYS.map(function (k) {
        var a = self.svar(q), ok = a[k] === q.key[k];
        var felt = h('fieldset', { class: 'plain pv-innst' }, [
          h('legend', { text: KAM[k].navn }),
          h('div', { class: 'pv-segment' }, KAM[k].valg.map(function (v) {
            var id = 'pv-k-' + k + '-' + v[0];
            var riktig = vis === 'full' && v[0] === q.key[k];
            return h('label', { for: id, class: riktig ? 'is-correct' : vis !== 'ingen' && a[k] === v[0] && !ok ? 'is-wrong' : '' }, [
              h('input', { type: 'radio', name: 'pv-k-' + k, id: id, value: v[0], checked: a[k] === v[0], disabled: vis !== 'ingen', onchange: function () {
                var ny = {}; KAM_KEYS.forEach(function (x) { ny[x] = self.svar(q)[x]; });
                ny[k] = v[0];
                self.settSvar(q, ny); setShot(fr, kamShot(ny)); skriv();
              } }), v[1]
            ]);
          }))
        ]);
        if (vis !== 'ingen') {
          felt.appendChild(h('p', { class: 'sub-feedback ' + (ok ? 'is-correct' : 'is-wrong') }, ok ? h('b', { class: 'sub-ok', text: 'Riktig' }) : [
            h('b', { class: 'sub-err', text: a[k] ? 'Ikke riktig. ' : 'Ikke besvart. ' }), a[k] ? q.hvorfor[k][a[k]] : '',
            vis === 'full' ? ' Riktig valg er ' + kamNavn(k, q.key[k]).toLowerCase() + '.' : '']));
        }
        return felt;
      }))
    };
  };

  App.prototype.wKortsvar = function (q, vis) {
    var self = this, laast = this.st.levert;
    var ta = h('textarea', { id: 'pv-tekst', rows: String(q.lines), disabled: laast });
    ta.value = this.svar(q).text || '';
    var teller = h('span', { class: 'wordcount' });
    var tell = function () { var n = (ta.value.trim().match(/\S+/g) || []).length; teller.textContent = n + ' ord'; };
    var lagre = function () { var cur = self.svar(q); cur.text = ta.value; self.settSvar(q, cur); tell(); };
    ta.addEventListener('input', lagre);
    tell();
    return h('div', { class: 'field' }, [
      laast ? null : h('div', { class: 'pv-startere no-print' }, [
        h('p', { class: 'hint', text: 'Står du fast? Trykk på en setningsstarter, så havner den i teksten din.' }),
        h('div', { class: 'btn-row' }, q.startere.map(function (s) {
          return h('button', { type: 'button', class: 'pv-starter', text: s.trim() + ' …', onclick: function () {
            var p = ta.selectionStart === undefined ? ta.value.length : ta.selectionStart;
            if (document.activeElement !== ta && !p) p = ta.value.length;
            var for_ = ta.value.slice(0, p), etter = ta.value.slice(p);
            var inn = (for_ && !/\s$/.test(for_) ? ' ' : '') + s;
            ta.value = for_ + inn + etter;
            ta.focus(); ta.selectionStart = ta.selectionEnd = p + inn.length;
            lagre();
          } });
        }))
      ]),
      h('label', { for: 'pv-tekst', text: 'Svaret ditt' }), ta, teller
    ]);
  };

  /* ---------- Tilbakemelding ---------- */

  App.prototype.tilbakemelding = function (q, vis) {
    var self = this, a = this.svar(q), r = score(q, a), full = vis === 'full';
    var p = this.st.modus === 'ov' ? this.prov(q) : null;
    var lenke = h('p', { class: 'more no-print' }, h('a', { href: refLink(q.slide), text: 'Les mer i presentasjonen: ' + (SLIDE_TITLE[q.slide] || q.slide) }));
    if (q.type === 'kortsvar') {
      var sum = h('p', { class: 'selfscore' });
      var skriv = function () { sum.textContent = self.svar(q).checks.filter(Boolean).length + ' av 4 punkter er med i svaret ditt.'; };
      skriv();
      return h('div', { class: 'feedback egen', tabindex: '-1' }, [
        h('p', { class: 'verdict', text: r.status === 'ubesvart' ? 'Ikke besvart' : 'Vurder svaret ditt selv' }),
        h('p', { text: 'Les svaret ditt en gang til og kryss av for det du faktisk finner i det.' + (this.st.levert ? ' Læreren kan vurdere det annerledes.' : ' Mangler det noe, kan du skrive videre i feltet over.') }),
        h('div', { class: 'model' }, [h('h2', { text: 'Sjekkliste' }), h('div', { class: 'checklist' }, q.checklist.map(function (c, i) {
          var cb = h('input', { type: 'checkbox', id: 'pv-c' + i, checked: !!a.checks[i], onchange: function () {
            var cur = self.svar(q); cur.checks[i] = cb.checked; self.settSvar(q, cur); skriv();
          } });
          return h('label', { class: 'check-line', for: 'pv-c' + i }, [cb, h('span', { text: c })]);
        })), sum]),
        h('details', { class: 'model', open: true }, [h('summary', { text: 'Eksempelsvar' }), h('p', { text: q.model })]),
        h('p', { text: q.begr }), lenke
      ]);
    }
    var tittel = !full ? (r.status === 'delvis' ? 'Noe er riktig, men ikke alt' : 'Ikke riktig ennå')
      : p && p.ferdig === 'vist' ? 'Her er svaret'
      : { riktig: 'Riktig', delvis: 'Delvis riktig', feil: 'Ikke riktig', ubesvart: 'Ikke besvart' }[r.status];
    if (full && !p) tittel += ', ' + fmt(r.pts) + ' av ' + r.max + ' poeng';
    var hvorfor = null;
    if (r.status !== 'riktig' && isAnswered(q, a)) {
      if (q.hvorfor && typeof a === 'number') hvorfor = q.hvorfor[a];
      else if (q.type === 'klikk') { var z = zoneAt(q, a); hvorfor = z && z.hvorfor ? z.hvorfor : 'Krysset ditt traff ikke det vi spør etter.'; }
      else if (!full) hvorfor = 'Se på det som er merket med rødt, og prøv de svarene på nytt.';
    }
    return h('div', { class: 'feedback ' + (p && p.ferdig === 'vist' ? 'delvis' : r.status), tabindex: '-1' }, [
      h('p', { class: 'verdict', text: tittel }),
      hvorfor ? h('p', { class: 'pv-hvorfor', text: hvorfor }) : null,
      full && r.status !== 'riktig' && ['sant-usant', 'koble', 'bildekoble', 'kamera', 'sorter'].indexOf(q.type) < 0
        ? h('p', { class: 'answer' }, [h('b', { text: 'Riktig svar: ' }), correctText(q, this.ord(q)) + '.']) : null,
      full ? h('p', { text: q.begr }) : null,
      full ? lenke : null
    ]);
  };

  /* ---------- Oversikt før levering ---------- */

  App.prototype.renderOversikt = function () {
    var self = this, st = this.st, qs = this.qs(), root = this.root;
    var mangler = qs.filter(function (q) { return !isComplete(q, self.svar(q)); });
    var merket = qs.filter(function (q) { return st.merket[q.n]; });
    root.textContent = '';
    var hopp = function (liste) {
      return h('ul', { class: 'pv-hopp' }, liste.map(function (q) {
        return h('li', null, h('button', { type: 'button', class: 'pv-lenke', text: q.n + '. ' + q.prompt, onclick: function () { self.vis('oppgave-' + q.n, { fokus: true }); } }));
      }));
    };
    root.appendChild(h('div', { class: 'pv-wrap' }, [
      this.renderRemse(null),
      h('div', { class: 'pv-smal' }, [
        h('h1', { class: 'pv-tittel', tabindex: '-1', 'data-fokus': '', text: mangler.length ? 'Du er ikke helt ferdig' : 'Alt er besvart' }),
        mangler.length ? h('section', null, [h('h2', { text: mangler.length === 1 ? 'Én oppgave mangler svar' : mangler.length + ' oppgaver mangler svar' }), hopp(mangler)]) : null,
        merket.length ? h('section', null, [h('h2', { text: 'Disse ville du komme tilbake til' }), hopp(merket)]) : null,
        h('p', { text: 'Når du leverer, får du se poengene og en forklaring til hvert svar. Etterpå kan du ikke endre svarene.' }),
        h('div', { class: 'field' }, [
          h('label', { for: 'navn2', text: 'Navn (valgfritt)' }),
          h('input', { type: 'text', id: 'navn2', value: st.navn, maxlength: '80', autocomplete: 'name', oninput: function () { st.navn = this.value.trim(); self.save(); } })
        ]),
        h('div', { class: 'btn-row' }, [
          h('button', { type: 'button', class: 'btn btn-primary', text: mangler.length ? 'Lever likevel' : 'Lever', onclick: function () {
            st.levert = true; st.levertTid = Date.now(); self.save();
            self.vis('resultat', { fokus: true });
          } }),
          h('button', { type: 'button', class: 'btn', text: 'Tilbake til oppgavene', onclick: function () { self.vis('oppgave-' + (mangler[0] || qs[qs.length - 1]).n, { fokus: true }); } })
        ])
      ])
    ]));
  };

  /* ---------- Resultat ---------- */

  function summarize(st) {
    var ut = { pts: 0, max: 0, self: 0, selfMax: 0, gjort: 0, antall: 0, tema: {}, svakt: [], bom: [], rader: [] };
    var ov = st.modus === 'ov', feil = {};
    velgOppgaver(st.sel).forEach(function (q) {
      var a = st.svar[q.n], p = st.prov[q.n], r = score(q, a);
      ut.antall++;
      if (ov && !(p && p.forste)) { ut.rader.push({ q: q, r: r, hoppet: true }); return; }
      ut.gjort++;
      var pts = ov && !r.self ? p.forste.pts : r.pts;
      var ok = ov && !r.self ? p.forste.ok : r.subs.map(function (s) { return s.ok; });
      ut.rader.push({ q: q, r: r, pts: pts });
      var plus = function (t, f, m) { var x = ut.tema[t] || (ut.tema[t] = { pts: 0, max: 0 }); x.pts += f; x.max += m; };
      if (r.self) { ut.self += pts; ut.selfMax += r.max; plus('analyse', pts, r.max); return; }
      ut.pts += pts; ut.max += r.max;
      var full = true;
      r.subs.forEach(function (s, i) {
        plus(s.tema, ok[i] ? r.max / r.subs.length : 0, r.max / r.subs.length);
        if (!ok[i]) { full = false; feil[s.slide] = (feil[s.slide] || 0) + 1; if (ut.svakt.indexOf(s.slide) < 0) ut.svakt.push(s.slide); }
      });
      if (!full) ut.bom.push(q.n);
    });
    // De sidene eleven har mest igjen for, først. Flere enn åtte blir bare en lang liste.
    ut.svakt.sort(function (x, y) { return feil[y] - feil[x]; });
    ut.svakt = ut.svakt.slice(0, 8);
    return ut;
  }
  function liste(ord) { return ord.length < 2 ? ord.join('') : ord.slice(0, -1).join(', ') + ' og ' + ord[ord.length - 1]; }

  App.prototype.resultatTekst = function (s) {
    var st = this.st, self = this;
    var l = ['Filmens virkemidler, ' + (st.modus === 'ov' ? 'øving' : 'prøve') + ' (' + selNavn(st.sel) + ')'];
    if (st.navn) l.push('Navn: ' + st.navn);
    l.push('Dato: ' + new Date(st.levertTid || st.endret || Date.now()).toLocaleDateString('nb-NO'));
    l.push('Poeng: ' + fmt(s.pts) + ' av ' + s.max + (st.modus === 'ov' ? ' (første forsøk)' : ''));
    if (s.selfMax) l.push('Skriveoppgaver, egen vurdering: ' + fmt(s.self) + ' av ' + s.selfMax);
    l.push('', 'Tema:');
    TEMA_ORDER.forEach(function (t) { var x = s.tema[t]; if (x) l.push('- ' + TEMA[t].navn + ': ' + fmt(x.pts) + ' av ' + fmt(x.max)); });
    if (s.svakt.length) l.push('', 'Se på igjen: ' + s.svakt.map(function (id) { return SLIDE_TITLE[id] || id; }).join(', '));
    s.rader.filter(function (x) { return x.q.type === 'kortsvar' && isAnswered(x.q, self.svar(x.q)); }).forEach(function (x) {
      l.push('', 'Oppgave ' + x.q.n + '. ' + x.q.prompt, self.svar(x.q).text.trim());
    });
    return l.join('\n');
  };

  App.prototype.renderResultat = function () {
    var self = this, st = this.st, root = this.root, s = summarize(st), ov = st.modus === 'ov';
    root.textContent = '';

    var sterke = [], svake = [];
    TEMA_ORDER.forEach(function (t) {
      var x = s.tema[t];
      if (!x || t === 'analyse') return;
      if (x.pts >= x.max - 0.001) sterke.push(TEMA[t].navn.toLowerCase()); else if (x.pts / x.max < 0.6) svake.push(TEMA[t].navn.toLowerCase());
    });
    var ord = [];
    if (sterke.length) ord.push('Du har alt riktig om ' + liste(sterke) + '.');
    if (svake.length) ord.push('Du har mest å hente på ' + liste(svake) + '.');
    if (ov && s.gjort < s.antall) ord.push('Du har gjort ' + s.gjort + ' av ' + s.antall + ' oppgaver så langt.');

    var temaer = h('div', { class: 'bars' }, TEMA_ORDER.filter(function (t) { return s.tema[t]; }).map(function (t) {
      var x = s.tema[t], del = x.pts / x.max;
      return h('div', { class: 'bar-row' + (del < 0.6 ? ' low' : '') }, [
        h('span', { class: 'bar-name', text: TEMA[t].navn }),
        h('span', { class: 'bar-track', 'aria-hidden': 'true' }, h('span', { class: 'bar-fill', style: 'width:' + Math.round(del * 100) + '%' })),
        h('span', { class: 'bar-val', text: fmt(x.pts) + ' av ' + fmt(x.max) })
      ]);
    }));

    var kvittering = h('span', { class: 'hint', role: 'status' });
    var kopier = h('button', { type: 'button', class: 'btn', text: 'Kopier resultatet', onclick: function () {
      var tekst = self.resultatTekst(s);
      var ok = function () { kvittering.textContent = 'Kopiert. Lim det inn der læreren vil ha det.'; };
      var gammel = function () {
        var ta = h('textarea', { class: 'sr-only', 'aria-hidden': 'true' }); ta.value = tekst;
        document.body.appendChild(ta); ta.select();
        var gikk = false; try { gikk = document.execCommand('copy'); } catch (e) { /* ikke støttet */ }
        document.body.removeChild(ta); kopier.focus();
        if (gikk) ok(); else kvittering.textContent = 'Nettleseren lar oss ikke kopiere. Bruk utskrift i stedet.';
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(tekst).then(ok, gammel); else gammel();
    } });

    var tabell = h('div', { class: 'table-wrap' }, h('table', { class: 'pv-tabell' }, [
      h('thead', null, h('tr', null, [h('th', { text: 'Oppgave' }), h('th', { text: 'Svaret ditt' }), h('th', { class: 'num', text: 'Poeng' })])),
      h('tbody', null, s.rader.map(function (x) {
        var q = x.q, r = x.r, a = self.svar(q);
        var rett = !x.hoppet && !r.self && r.status !== 'riktig' && self.visning(q) === 'full';
        return h('tr', null, [
          h('td', null, h('button', { type: 'button', class: 'pv-lenke', text: q.n + '. ' + q.prompt, onclick: function () { self.vis('oppgave-' + q.n, { fokus: true }); } })),
          h('td', null, [h('span', { class: q.type === 'kortsvar' || q.type === 'koble' ? 'pv-lang' : '', text: x.hoppet && !isAnswered(q, a) ? 'Ikke gjort' : answerText(q, a, self.ord(q)) }),
            rett ? h('span', { class: 'pv-rett pv-lang', text: 'Riktig:' + (q.type === 'koble' ? '\n' : ' ') + correctText(q, self.ord(q)) }) : null]),
          h('td', { class: 'num', text: x.hoppet ? '–' : fmt(x.pts) + ' av ' + r.max })
        ]);
      }))
    ]));

    root.appendChild(h('div', { class: 'pv-wrap pv-resultat' }, [
      this.renderRemse(null),
      h('header', { class: 'pv-res-topp' }, [
        h('p', { class: 'pv-meta', text: (ov ? 'Øving, ' : 'Prøve, ') + selNavn(st.sel) + (st.navn ? ', ' + st.navn : '') }),
        h('h1', { class: 'pv-tittel', tabindex: '-1', 'data-fokus': '', text: s.max ? 'Du fikk ' + fmt(s.pts) + ' av ' + s.max + ' poeng' + (ov ? ' på første forsøk' : '') : s.gjort ? 'Skriveoppgavene dine' : 'Du har ikke gjort noen oppgaver ennå' }),
        ord.length ? h('p', { class: 'lead', text: ord.join(' ') }) : null,
        s.selfMax ? h('p', { text: 'I skriveoppgavene har du krysset av for ' + fmt(s.self) + ' av ' + s.selfMax + ' punkter. Det er din egen vurdering, og læreren kan se det annerledes.' }) : null
      ]),
      h('div', { class: 'btn-row no-print' }, [
        s.bom.length ? h('button', { type: 'button', class: 'btn btn-primary', text: s.bom.length === 1 ? 'Øv på den du bommet på' : 'Øv på de ' + s.bom.length + ' du bommet på', onclick: function () {
          self.nyttForsok('ov', { niva: st.sel.niva, tema: [], oppgaver: s.bom, navn: 'Oppgaver du bommet på' }, '');
          self.vis('oppgave-' + self.st.pos, { fokus: true });
        } }) : null,
        ov && s.gjort < s.antall ? h('button', { type: 'button', class: 'btn', text: 'Fortsett å øve', onclick: function () {
          var n = self.qs().filter(function (q) { return !(st.prov[q.n] && st.prov[q.n].ferdig); })[0];
          self.vis('oppgave-' + (n ? n.n : st.pos), { fokus: true });
        } }) : null,
        h('button', { type: 'button', class: 'btn', text: 'Skriv ut', onclick: function () { try { window.print(); } catch (e) { warn('utskrift er ikke tilgjengelig', e); } } }),
        kopier, kvittering
      ]),
      h('div', { class: 'pv-res-grid' }, [
        s.gjort ? h('section', null, [h('h2', { text: 'Tema for tema' }), temaer]) : null,
        s.svakt.length ? h('section', null, [
          h('h2', { text: 'Dette bør du se på igjen' }),
          h('ul', { class: 'pv-repeter' }, s.svakt.map(function (id) { return h('li', null, h('a', { href: refLink(id), text: SLIDE_TITLE[id] || id })); })),
          h('p', { class: 'hint', text: 'Lenkene går til riktig sted i presentasjonen, med forklaring og bilder.' })
        ]) : null
      ]),
      h('section', null, [h('h2', { text: 'Alle oppgavene' }), h('p', { class: 'hint no-print', text: 'Trykk på en oppgave for å se bildet og forklaringen igjen.' }), tabell]),
      h('div', { class: 'btn-row no-print' }, [
        h('button', { type: 'button', class: 'btn', text: 'Til forsiden', onclick: function () { self.vis('', { fokus: true }); } }),
        h('a', { class: 'btn btn-ghost', href: DECK, text: 'Til presentasjonen' })
      ])
    ]));
  };

  /* ------------------------------------------------------------------
     Papirversjon (?utskrift=1, og &fasit=1 for lærerens fasitark)
     ------------------------------------------------------------------ */

  /* Bildene lastes først når de er i nærheten av skjermen. Før utskrift må alle være på plass. */
  function skrivUt(root, knapp) {
    var tekst = knapp.textContent;
    knapp.disabled = true; knapp.textContent = 'Henter bildene …';
    var bilder = [];
    each(root.querySelectorAll('.pv-frame'), function (fr) { bilder.push(fr); fr.querySelector('img').loading = 'eager'; });
    var t0 = Date.now();
    (function vent() {
      if (bilder.some(function (fr) { return fr.classList.contains('is-loading'); }) && Date.now() - t0 < 60000) { setTimeout(vent, 200); return; }
      knapp.disabled = false; knapp.textContent = tekst;
      try { window.print(); } catch (e) { warn('utskrift er ikke tilgjengelig', e); }
    })();
  }

  function papirOrd(q) {
    var len = q.type === 'velgbilde' || q.type === 'bildekoble' ? q.images.length : q.type === 'koble' ? q.right.length : q.options ? q.options.length : 0;
    return perm(PAPER_SEED, q.n, len);
  }

  function renderPaper(root, p) {
    var sel = paramSel(p), medFasit = p.nokkel;
    var qs = velgOppgaver(sel);
    document.body.classList.add('papir');
    root.textContent = '';
    var url = function (s2, f) { return 'prove.html?utskrift=1' + selQuery(s2) + (f ? '&fasit=1' : ''); };
    var wrap = h('div', { class: 'wrap' }, [
      h('div', { class: 'paper-controls' }, [
        h('nav', { 'aria-label': 'Papirversjoner' }, ['g', 'm', 'a'].map(function (k) {
          return h('a', { href: url({ niva: k, tema: sel.tema, oppgaver: [] }, medFasit), 'aria-current': k === sel.niva && !sel.oppgaver.length ? 'page' : null, text: LEVELS[k].navn });
        }).concat([
          h('a', { href: url(sel, !medFasit), text: medFasit ? 'Uten fasit' : 'Med fasit (for læreren)' }),
          h('a', { href: 'prove.html', text: 'Digital utgave' })
        ])),
        h('div', { class: 'btn-row' }, [
          h('button', { type: 'button', class: 'btn btn-primary btn-small', text: 'Skriv ut', onclick: function () { skrivUt(root, this); } }),
          h('span', { class: 'hint', text: 'Bruk denne knappen og ikke Ctrl + P, så kommer alle bildene med.' })
        ])
      ]),
      h('header', { class: 'paper-head' }, [
        h('h1', { text: 'Filmens virkemidler' + (medFasit ? ': fasit' : '') }),
        h('p', { text: selNavn(sel) + ', ' + qs.length + (qs.length === 1 ? ' oppgave, ' : ' oppgaver, ') + qs.reduce(function (x, q) { return x + q.points; }, 0) + ' poeng' }),
        medFasit ? null : h('div', { class: 'paper-fields' }, [h('div', { text: 'Navn' }), h('div', { text: 'Klasse' }), h('div', { text: 'Dato' })]),
        medFasit ? h('p', { class: 'hint', text: 'Flervalg, «velg bildet» og kryss i bildet gir 1 poeng. Koble, sorter, sant eller usant, sett navn på bildene og kameraoppgavene gir 2 poeng, med delpoeng. Skriveoppgavene gir ett poeng per punkt i sjekklista. Bokstavene stemmer med elevarket.' }) : null
      ])
    ]);
    PARTS.forEach(function (part) {
      var pq = qs.filter(function (q) { return q.level === part.level; });
      if (!pq.length) return;
      wrap.appendChild(h('section', null, [
        h('div', { class: 'part-head' }, h('h2', { text: part.navn })),
        h('div', { class: 'qlist' }, pq.map(function (q) { return paperQuestion(q, medFasit); }))
      ]));
    });
    root.appendChild(wrap);
  }

  function paperQuestion(q, medFasit) {
    var ord = papirOrd(q);
    var box = function (on) { return h('span', { class: 'box', 'aria-hidden': 'true', text: on ? '✓' : '' }); };
    var valg = function (on, tekst) { return h('div', { class: 'paper-opt' + (medFasit && on ? ' paper-key' : '') }, [box(medFasit && on), h('span', { text: tekst })]); };
    var linje = function (t) { return h('span', { class: 'paper-blank' + (medFasit ? ' paper-key' : ''), text: medFasit ? t : ' ' }); };
    var hjelp = function (t) { return h('p', { class: 'hint', text: t }); };
    var kids = [
      h('div', { class: 'q-head' }, [h('span', { class: 'q-num', text: 'Oppgave ' + q.n }), h('span', { class: 'q-points', text: poengTekst(q) })]),
      h('h3', { class: 'q-prompt' }, [q.type === 'klikk' ? q.prompt.replace(/Klikk på det\.$/, 'Sett et kryss der.').replace('Klikk på det som', 'Sett kryss på det som').replace(/Klikk der/, 'Sett kryss der') : q.prompt, q.quote ? h('span', { class: 'quote', text: q.quote }) : null])
    ];
    if (q.refs) kids.push(h('div', { class: 'shots' }, q.refs.map(function (im) { return figure(im); })));
    if (q.images && ['bilde', 'sorter', 'kortsvar'].indexOf(q.type) >= 0) kids.push(h('div', { class: 'shots' + (q.images.length > 1 ? ' two' : '') + (q.images.length > 2 ? ' tre' : '') }, q.images.map(function (im) { return figure(im); })));

    if (q.type === 'flervalg' || q.type === 'bilde') {
      kids.push(h('div', null, ord.map(function (i, plass) { return valg(i === q.correct, letter(plass) + '  ' + q.options[i]); })));
    } else if (q.type === 'velgbilde') {
      kids.push(h('div', { class: 'shots two' }, ord.map(function (i, plass) { return h('div', { class: 'shot' }, [frame(q.images[i]), valg(i === q.correct, 'Bilde ' + letter(plass))]); })));
    } else if (q.type === 'bildekoble') {
      kids.push(hjelp('Skriv riktig navn under hvert bilde: ' + liste(q.names.map(function (n) { return n.toLowerCase(); })) + '.'));
      kids.push(h('div', { class: 'shots two tre' }, ord.map(function (i, plass) { return h('div', { class: 'shot' }, [frame(q.images[i].shot), h('p', { class: 'paper-navn' }, [letter(plass) + ' ', linje(q.names[i])])]); })));
    } else if (q.type === 'klikk') {
      var fr = frame(q.shot);
      if (medFasit) { var z = okZone(q); fr.appendChild(h('span', { class: 'pv-fasitsone', style: 'left:' + z.x * 100 + '%;top:' + z.y * 100 + '%;width:' + z.w * 100 + '%;height:' + z.h * 100 + '%' })); }
      kids.push(h('div', { class: 'shots' }, h('div', { class: 'shot' }, fr)));
    } else if (q.type === 'kamera') {
      kids.push(h('div', { class: 'shots' }, figure({ shot: kamShot(null), caption: 'Slik ser bildet ut før du endrer noe (halvnær, normalperspektiv, dagslys).' })));
      kids.push(h('div', { class: 'paper-kamera' }, KAM_KEYS.map(function (k) {
        return h('div', null, [h('strong', { text: KAM[k].navn })].concat(KAM[k].valg.map(function (v) { return valg(v[0] === q.key[k], v[1]); })));
      })));
    } else if (q.type === 'sant-usant') {
      kids.push(h('div', { class: 'table-wrap' }, h('table', { class: 'paper-table' }, [
        h('thead', null, h('tr', null, [h('th', { text: 'Påstand' }), h('th', { text: 'Sant' }), h('th', { text: 'Usant' })])),
        h('tbody', null, q.items.map(function (it, i) {
          return h('tr', null, [h('td', { text: abc(i) + ') ' + it.text }), h('td', null, box(medFasit && it.answer)), h('td', null, box(medFasit && !it.answer))]);
        }))
      ])));
    } else if (q.type === 'koble') {
      kids.push(hjelp('Skriv riktig bokstav på streken.'));
      kids.push(h('div', { class: 'table-wrap' }, h('table', { class: 'paper-table' }, h('tbody', null, q.left.map(function (it, i) {
        return h('tr', null, [h('td', { text: it.text }), h('td', null, linje(letter(ord.indexOf(q.key[i])))), h('td', { text: letter(i) + '  ' + q.right[ord[i]] })]);
      })))));
    } else if (q.type === 'sorter') {
      kids.push(hjelp('Skriv 1 ved det som kommer først, 2 ved det neste og så videre.'));
      kids.push(h('div', null, startOrder(q, PAPER_SEED).map(function (item) {
        return h('div', { class: 'paper-opt' }, [linje(String(item + 1) + (q.swap && q.swap.indexOf(item) >= 0 ? '*' : '')), h('span', { text: q.items[item] })]);
      })));
      if (medFasit && q.swap) kids.push(hjelp('* Disse to kan byttes om.'));
    } else if (q.type === 'kortsvar') {
      if (medFasit) {
        kids.push(h('div', { class: 'model' }, [h('h4', { text: 'Sjekkliste' }), h('ul', null, q.checklist.map(function (c) { return h('li', { text: c }); }))]));
        kids.push(h('div', { class: 'model' }, [h('h4', { text: 'Eksempelsvar' }), h('p', { text: q.model })]));
      } else {
        kids.push(hjelp('Du kan begynne slik: ' + q.startere.map(function (s) { return '«' + s.trim() + ' …»'; }).join(' ')));
        var linjer = h('div', { class: 'lines', 'aria-hidden': 'true' });
        for (var i = 0; i < q.lines; i++) linjer.appendChild(h('span'));
        kids.push(linjer);
      }
    }
    if (medFasit && q.type !== 'kortsvar') kids.push(h('p', null, [h('strong', { text: 'Fasit: ' }), correctText(q, ord).replace(/\n/g, '; ') + '. ', q.begr]));
    return h('article', { class: 'q' }, kids);
  }

  /* ------------------------------------------------------------------
     Fasit til lærerveiledningen
     ------------------------------------------------------------------ */

  function renderFasit(host) {
    host.textContent = '';
    host.appendChild(h('p', { class: 'hint', text: 'Alternativene stokkes hver gang en elev starter, så fasiten oppgir svarteksten og ikke en bokstav. Bokstavene på papirversjonen står i fasitarket.' }));
    PARTS.forEach(function (part) {
      host.appendChild(h('h4', { class: 'fasit-part', text: part.navn + ', oppgave ' + part.from + '–' + part.to + ' (nivå ' + LEVELS[part.level].short + ')' }));
      host.appendChild(h('div', { class: 'fasit-list' }, QUESTIONS.filter(function (q) { return q.level === part.level; }).map(function (q) {
        var kids = [
          h('p', { class: 'fasit-meta' }, [h('span', { class: 'q-num', text: 'Oppgave ' + q.n }), ' ' + TYPE_NAVN[q.type] + ', ' + temaLabel(q).toLowerCase() + ', ' + poengTekst(q)]),
          h('p', { class: 'fasit-q' }, [q.prompt, q.quote ? ' ' + q.quote : ''])
        ];
        var li = function (t, sterk) { return h('li', null, [sterk ? h('strong', { text: sterk + ' ' }) : null, t]); };
        if (q.type === 'kortsvar') {
          if (q.images) kids.push(h('ul', null, q.images.map(function (im) { return li(shotDesc(im.shot), im.caption + ':'); })));
          kids.push(h('p', null, h('strong', { text: 'Sjekkliste (1 poeng per punkt):' })));
          kids.push(h('ol', { class: 'fasit-rubric' }, q.checklist.map(function (c) { return h('li', { text: c }); })));
          kids.push(h('p', null, [h('strong', { text: 'Eksempelsvar: ' }), q.model]));
          return h('div', { class: 'fasit-item' }, kids);
        }
        if (q.type === 'bilde' || q.type === 'sorter') {
          if (q.images) kids.push(h('p', { class: 'hint', text: q.images.map(function (im) { return (q.images.length > 1 ? im.caption + ': ' : 'Bildet: ') + shotDesc(im.shot); }).join(' ') }));
        } else if (q.type === 'klikk') kids.push(h('p', { class: 'hint', text: 'Bildet: ' + shotDesc(q.shot) }));
        if (q.type === 'velgbilde') {
          kids.push(h('p', null, [h('strong', { text: 'Fasit: ' }), 'dette bildet: ' + shotDesc(q.images[q.correct])]));
        } else if (q.type === 'bildekoble') {
          kids.push(h('p', null, h('strong', { text: 'Fasit:' })));
          kids.push(h('ul', null, q.images.map(function (im, i) { return li(im.cue, q.names[i] + '.'); })));
        } else {
          kids.push(h('p', null, [h('strong', { text: 'Fasit: ' }), correctText(q).replace(/\n/g, '; ') + '.']));
        }
        if (q.type === 'sorter' && q.swap) kids.push(h('p', { class: 'hint', text: '«' + q.items[q.swap[0]] + '» og «' + q.items[q.swap[1]] + '» kan byttes om og gir likevel full uttelling.' }));
        if (q.type === 'sant-usant') kids.push(h('ul', null, q.items.map(function (it, i) { return li(it.why, abc(i) + ') ' + (it.answer ? 'Sant.' : 'Usant.')); })));
        kids.push(h('p', null, [h('strong', { text: 'Begrunnelse: ' }), q.begr]));
        var galt = q.options ? q.options.map(function (o, i) { return q.hvorfor[i] ? li(q.hvorfor[i], '«' + o.replace(/\.$/, '') + '»:') : null; })
          : q.type === 'velgbilde' ? q.images.map(function (o, i) { return q.hvorfor[i] ? li(q.hvorfor[i]) : null; })
          : q.type === 'klikk' ? q.zones.map(function (z) { return z.hvorfor ? li(z.hvorfor) : null; })
          : q.type === 'kamera' ? KAM_KEYS.reduce(function (ut, k) { return ut.concat(Object.keys(q.hvorfor[k]).map(function (v) { return li(q.hvorfor[k][v], kamNavn(k, v) + ':'); })); }, []) : null;
        if (galt) kids.push(h('details', null, [h('summary', { text: 'Hvorfor de andre svarene er gale' }), h('ul', null, galt)]));
        return h('div', { class: 'fasit-item' }, kids);
      })));
    });
  }

  /* ------------------------------------------------------------------
     Eksport og oppstart
     ------------------------------------------------------------------ */

  window.Film.prove = {
    questions: QUESTIONS,
    levels: LEVELS,
    temaer: TEMA,
    score: score,
    velg: velgOppgaver,
    renderFasit: renderFasit
  };

  function boot() {
    each(document.querySelectorAll('[data-prove-fasit]'), function (el) {
      try { renderFasit(el); } catch (e) { warn('fasit kunne ikke vises', e); }
    });
    var appEl = document.getElementById('prove-app');
    if (!appEl) return;
    try { new App(appEl).start(); }
    catch (e) {
      warn('testen kunne ikke startes', e);
      appEl.textContent = '';
      appEl.appendChild(h('div', { class: 'wrap' }, h('p', { class: 'note-box', text: 'Testen kunne ikke startes i denne nettleseren. Prøv Edge, Chrome eller Firefox, eller be læreren om papirversjonen.' })));
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
