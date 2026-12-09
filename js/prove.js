/* prove.js – prøven «Filmens virkemidler» (PLAN §4.10) og fasitgjengivelse
   for lærerveiledningen (§4.11.7). Klassisk skript, ingen moduler, ingen nett.
   Eksporterer Film.prove. Starter selv bare når siden har #prove-app
   (prove.html) eller [data-prove-fasit] (laererveiledning.html). */
window.Film = window.Film || {};
(function () {
  'use strict';

  var STORE_KEY = 'film-prove-v1';
  var DECK = 'index.html';

  function refLink(id) { return DECK + '?modus=referanse#' + id; }
  function warn(msg, e) { try { console.warn('[Film] prøve: ' + msg, e || ''); } catch (x) { /* ingen konsoll */ } }

  /* ------------------------------------------------------------------
     Nivåer og temaer
     ------------------------------------------------------------------ */

  var LEVELS = {
    g: { key: 'g', navn: 'Grunnleggende', last: 9, tid: 'ca. 15 min', short: 'G' },
    m: { key: 'm', navn: 'Middels', last: 17, tid: 'ca. 25 min', short: 'M' },
    a: { key: 'a', navn: 'Avansert', last: 22, tid: 'ca. 40 min', short: 'A' }
  };
  var PARTS = [
    { level: 'g', navn: 'Grunnleggende', from: 1, to: 9, tekst: 'Kjenn igjen virkemidlene og bruk riktig fagord.' },
    { level: 'm', navn: 'Middels', from: 10, to: 17, tekst: 'Forklar hva valgene gjør med bildet og med oss som ser.' },
    { level: 'a', navn: 'Avansert', from: 18, to: 22, tekst: 'Analyser bilder og planlegg en scene. Oppgave 20–22 vurderer du selv mot en sjekkliste.' }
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

  /* Overskriftene til lysbildene prøven lenker til (PLAN §2) */
  var SLIDE_TITLE = {
    'utsnitt-total': 'Total', 'utsnitt-naer': 'Nærbilde', 'utsnitt-ultranaer': 'Ultranær', 'utsnitt-oppsummert': 'Fra ultratotal til ultranær',
    'vinkel-normal': 'Normalperspektiv', 'vinkel-fugl': 'Fugleperspektiv', 'vinkel-frosk': 'Froskeperspektiv', 'vinkel-skraa': 'Skråstilt kamera', 'vinkel-ots': 'Over skulderen',
    'bev-panorering': 'Panorering og tilt', 'bev-kjoring': 'Kjøring', 'bev-folge': 'Følgekjøring', 'bev-haandholdt': 'Håndholdt', 'bev-zoom-vs-kjoring': 'Zoom eller kjøring?', 'bev-dollyzoom': 'Dolly zoom',
    'komp-tredjedel': 'Tredjedelsregelen', 'komp-blikkrom': 'Blikkrom og negativt rom',
    'lys-trepunkt': 'Trepunktslys', 'lys-high-low': 'High-key og low-key', 'lys-motlys': 'Motlys og silhuett', 'lys-samspill': 'Alt virker sammen',
    'klipp-intro': 'Et klipp er et valg', 'klipp-180': '180-gradersregelen', 'klipp-skudd-motskudd': 'Skudd og motskudd', 'klipp-kuleshov': 'Kulesjov-effekten', 'klipp-parallell': 'Parallellklipping', 'klipp-jump': 'Jump cut', 'klipp-lyd': 'Lyden klipper også',
    'pause-2-tenk-par-del': 'Tenk – par – del', 'opps-tabell': 'Virkemiddel → virkning', 'opps-analyse': 'Slik skriver du om virkemidler'
  };

  var TYPE_NAVN = {
    flervalg: 'Flervalg', bilde: 'Bilde', 'sant-usant': 'Sant eller usant',
    koble: 'Koble', sorter: 'Sorter', kortsvar: 'Kortsvar'
  };

  /* Bildebeskrivelser: brukes som alt-tekst og som synlig reserve når
     3D-bildet ikke kan lages. De beskriver hva man ser, uten å røpe fagordet. */
  var SHOT_DESC = {
    'quiz-e': 'Fra kafébordet. Ute i bildekanten, nærmest kameraet, ses bakhodet og skulderen til Bo bakfra. På den andre siden av bordet sitter Ada, sett omtrent fra livet og opp, og ser mot Bo.',
    'quiz-f': 'Bo står tett på kameraet og ser sint ut; vi ser hode og skuldre. Kameraet står i høyde med ansiktet hans. Hele bildet heller kraftig til siden: fasaden, vinduene og klokka bak ham står skjevt. Det er kveld og mørkt, og ansiktet er lyst opp fra én side med harde skygger.',
    'quiz-g': 'En person står i en døråpning, og hele kroppen er med i bildet. Rommet bak henne er sterkt opplyst, mens ingenting lyser på henne forfra. Vi ser bare et svart omriss mot lyset og kan ikke se ansiktet.',
    'quiz-h': 'Ada ses fra livet og opp. Hun står ute på venstre side av bildet og ser mot venstre, rett mot bildekanten. Den store tomme flaten i bildet ligger bak ryggen hennes, til høyre.',
    'quiz-i': 'Ada ses fra livet og opp og smiler. Kameraet står i øyehøyde, og horisonten er rett. Hele bildet er lyst og varmt, med svake, myke skygger.',
    'quiz-j': 'Ada og Bo står vendt mot hverandre på hver sin side av midten av bildet, like store, sett omtrent fra knærne og opp.'
  };

  /* ------------------------------------------------------------------
     De 22 oppgavene (PLAN §4.10 – fasit, nivå, type og tema er bindende)
     ------------------------------------------------------------------ */

  var QUESTIONS = [
    { n: 1, level: 'g', type: 'flervalg', tema: 'klipping', slide: 'klipp-180',
      prompt: 'Hva sier 180-gradersregelen?',
      options: ['Kameraet skal holde seg på samme side av en tenkt linje mellom personene', 'En panorering skal ikke dreie kameraet mer enn 180 grader', 'Kameraet skal gå en halv runde rundt personene i løpet av samtalen', 'Man skal klippe fram og tilbake mellom to handlinger som skjer samtidig'], correct: 0,
      begr: 'Tenk deg en linje (aksen) mellom de to som snakker. Holder kameraet seg på den ene siden, ser de mot hverandre i bildet, og vi skjønner hvor de sitter. Krysser kameraet linja, ser det ut som de ser samme vei. Det siste alternativet beskriver parallellklipping.' },

    { n: 2, level: 'g', type: 'bilde', tema: 'vinkel', temaLabel: 'Utsnitt og vinkel', slide: 'vinkel-ots',
      images: [{ shot: 'quiz-e' }],
      prompt: 'Bildet er fra en samtale ved kafébordet. Hva kalles denne måten å filme en samtale på?',
      options: ['Subjektivt kamera', 'To-skudd', 'Fugleperspektiv', 'Over skulderen'], correct: 3,
      begr: 'Vi ser forbi skulderen og bakhodet til Bo i forgrunnen og inn på Ada, som er i halvnært. Ved subjektivt kamera ville vi sett med Bos øyne og ikke sett ham selv. I et to-skudd får begge like stor plass i bildet.' },

    { n: 3, level: 'g', type: 'bilde', tema: 'vinkel', slide: 'vinkel-skraa',
      images: [{ shot: 'quiz-f' }],
      prompt: 'Hvilket fagbegrep passer best på dette bildet?',
      options: ['Froskeperspektiv', 'Skråstilt kamera', 'Panorering', 'Normalperspektiv'], correct: 1,
      begr: 'Kameraet er vippet sidelengs, så fasaden, vinduene og klokka bak Bo heller. Det gir uro og en følelse av at noe er galt. Froskeperspektiv er det ikke, for kameraet står i høyde med ansiktet og ser ikke opp på ham. Panorering er en bevegelse og kan ikke ses i et stillbilde.' },

    { n: 4, level: 'g', type: 'flervalg', tema: 'vinkel', slide: 'vinkel-frosk',
      prompt: 'Kameraet står lavt og ser opp på en person. Hvordan virker personen oftest da?',
      options: ['Liten og sårbar', 'Rolig og nøytral', 'Mektig og truende', 'Morsom og ufarlig'], correct: 2,
      begr: 'Når kameraet ser opp på noen (froskeperspektiv), ruver de i bildet. «Liten og sårbar» er den typiske virkningen av fugleperspektiv, og «rolig og nøytral» passer best til normalperspektiv. Sammenhengen avgjør likevel: froskeperspektiv kan også gjøre noen heroisk.' },

    { n: 5, level: 'g', type: 'koble', tema: 'bevegelse', slide: 'bev-zoom-vs-kjoring',
      prompt: 'Koble hver kamerateknikk med riktig beskrivelse.',
      left: [
        { text: 'Panorering', tema: 'bevegelse', slide: 'bev-panorering' },
        { text: 'Tilt', tema: 'bevegelse', slide: 'bev-panorering' },
        { text: 'Kjøring', tema: 'bevegelse', slide: 'bev-kjoring' },
        { text: 'Zoom', tema: 'bevegelse', slide: 'bev-zoom-vs-kjoring' }
      ],
      right: ['Hele kameraet flytter seg', 'Kameraet svinger sidelengs fra samme sted', 'Kameraet står stille, men objektivet forstørrer', 'Kameraet vipper opp eller ned fra samme sted'],
      key: [1, 3, 0, 2],
      begr: 'Panorering og tilt skjer fra samme sted, som når du snur på hodet og nikker. Ved kjøring flytter hele kameraet seg. Zoom er ingen kamerabevegelse: bare brennvidden endres.' },

    { n: 6, level: 'g', type: 'flervalg', tema: 'komposisjon', slide: 'komp-tredjedel',
      prompt: 'Hva sier tredjedelsregelen?',
      options: ['Det viktige plasseres på eller nær linjene som deler bildet i tredjedeler', 'Det viktigste skal stå midt i bildet, så blikket finner det med en gang', 'Bildet skal ha forgrunn, mellomgrunn og bakgrunn', 'En scene skal ha tre innstillinger: total, halvnær og nær'], correct: 0,
      begr: 'To vannrette og to loddrette linjer deler bildet i ni ruter. Motiv som ligger på linjene eller i krysningspunktene, gir et balansert og levende bilde. Regelen kan brytes med vilje, for eksempel med symmetri. Forgrunn, mellomgrunn og bakgrunn handler om dybde, ikke om tredjedeler.' },

    { n: 7, level: 'g', type: 'sant-usant', tema: 'blandet', temaLabel: 'Blandet', slide: 'opps-tabell',
      prompt: 'Er påstandene sanne eller usanne?',
      items: [
        { text: 'Når man zoomer, flytter kameraet seg.', answer: false, tema: 'bevegelse', slide: 'bev-zoom-vs-kjoring',
          why: 'Ved zoom står kameraet stille; bare objektivet forstørrer bildet.' },
        { text: 'Low-key-lys gir mye skygge.', answer: true, tema: 'lys', slide: 'lys-high-low',
          why: 'Low-key-lys gjør det meste av bildet mørkt, med harde skygger.' },
        { text: 'Et jump cut er laget for å være usynlig.', answer: false, tema: 'klipping', slide: 'klipp-jump',
          why: 'Et jump cut bryter med usynlig klipping og minner oss om at noen har klippet.' },
        { text: 'I parallellklipping klippes det fram og tilbake mellom to handlinger som skjer samtidig.', answer: true, tema: 'klipping', slide: 'klipp-parallell',
          why: 'Parallellklipping veksler mellom to handlingslinjer som skjer samtidig, ofte for å bygge spenning: rekker hun det?' }
      ],
      begr: 'Påstand a og c er usanne: ved zoom står kameraet stille, og et jump cut er ment å synes.' },

    { n: 8, level: 'g', type: 'flervalg', tema: 'lys', slide: 'lys-trepunkt',
      prompt: 'Hvilke tre lamper inngår i trepunktslys?',
      options: ['Forlys, sidelys og taklys', 'Hovedlys, underlys og sidelys', 'Hovedlys, fyllys og baklys', 'Flomlys, lampelys og dagslys'], correct: 2,
      begr: 'Hovedlyset former ansiktet, fyllyset letter skyggene fra motsatt side, og baklyset gir en lys kant som løfter personen fra bakgrunnen.' },

    { n: 9, level: 'g', type: 'sorter', tema: 'utsnitt', slide: 'utsnitt-oppsummert',
      prompt: 'Sorter utsnittene fra lengst unna til tettest på. Bruk pilknappene.',
      items: ['Ultratotal', 'Total', 'Halvtotal', 'Halvnær', 'Nær', 'Ultranær'],
      start: [4, 5, 1, 0, 2, 3],
      begr: 'Ultratotal – total – halvtotal – halvnær – nær – ultranær. De vide utsnittene gir oversikt over stedet, de nære viser følelsene i ansiktet.' },

    { n: 10, level: 'm', type: 'bilde', tema: 'komposisjon', slide: 'komp-blikkrom',
      images: [{ shot: 'quiz-h' }],
      prompt: 'Se på hvor Ada står, og hvor hun ser. Hva er uvanlig med komposisjonen, og hvordan virker det?',
      options: ['Mye hoderom – hun virker fri', 'Ledende linjer – blikket trekkes innover i bildet', 'Symmetri – bildet virker rolig og stabilt', 'Lite blikkrom – hun virker presset'], correct: 3,
      begr: 'Hun ser rett mot bildekanten, og all lufta ligger bak henne. Det gir lite blikkrom, og hun virker stengt inne eller presset. Vanligvis gir man luft i den retningen personen ser.' },

    { n: 11, level: 'm', type: 'koble', tema: 'blandet', temaLabel: 'Blandet', slide: 'opps-tabell',
      prompt: 'Koble hvert virkemiddel med en typisk virkning.',
      left: [
        { text: 'Fugleperspektiv', tema: 'vinkel', slide: 'vinkel-fugl' },
        { text: 'Håndholdt kamera', tema: 'bevegelse', slide: 'bev-haandholdt' },
        { text: 'High-key-lys', tema: 'lys', slide: 'lys-high-low' },
        { text: 'Parallellklipping', tema: 'klipping', slide: 'klipp-parallell' },
        { text: 'Ultranær', tema: 'utsnitt', slide: 'utsnitt-ultranaer' },
        { text: 'Motlys', tema: 'lys', slide: 'lys-motlys' }
      ],
      right: ['Spenning – to handlinger samtidig', 'Mystisk silhuett', 'Liten og sårbar', 'En viktig detalj', 'Lett og trygg stemning', 'Uro og nærhet'],
      key: [2, 5, 4, 0, 3, 1],
      begr: 'Dette er typiske virkninger, men sammenhengen kan endre dem. Fugleperspektiv kan også gi oversikt, og motlys kan virke romantisk i en solnedgang.' },

    { n: 12, level: 'm', type: 'flervalg', tema: 'bevegelse', slide: 'bev-zoom-vs-kjoring',
      prompt: 'Hva er forskjellen på zoom og kjøring?',
      options: ['Zoom går raskere enn kjøring, men ellers ser bevegelsen helt lik ut i bildet.', 'Ved kjøring flytter kameraet seg, og perspektivet endres; ved zoom forstørres bare bildet.', 'Ved zoom flytter kameraet seg nærmere motivet, mens kjøring bare forstørrer bildet.', 'Ved zoom blir bakgrunnen uskarp, mens den holder seg skarp hele veien under en kjøring.'], correct: 1,
      begr: 'Ved kjøring glir ting nær kameraet fortere forbi enn ting langt unna, og vi opplever at vi beveger oss inn i rommet. Ved zoom vokser alt i bildet like mye, og perspektivet er det samme.' },

    { n: 13, level: 'm', type: 'flervalg', tema: 'klipping', slide: 'klipp-180',
      prompt: 'To personer snakker sammen. I neste klipp er kameraet flyttet over den tenkte linja mellom dem. Hva skjer?',
      options: ['Det ser ut som de har byttet plass og ser samme vei.', 'Klippet blir et jump cut, fordi bildet hopper brått.', 'Samtalen virker roligere og mer naturlig for publikum.', 'Ingenting, for publikum merker ikke hvor kameraet står.'], correct: 0,
      begr: 'Dette er brudd på 180-gradersregelen. Så lenge kameraet holder seg på én side av aksen, ser den ene alltid mot høyre og den andre mot venstre. Krysser kameraet linja, bytter de side i bildet.' },

    { n: 14, level: 'm', type: 'flervalg', tema: 'klipping', slide: 'klipp-kuleshov',
      prompt: 'Hva viste Kulesjovs eksperiment?',
      options: ['At nærbilder alltid gir sterkere følelser enn totalbilder.', 'At filmer med få klipp oppleves som mer virkelige enn andre filmer.', 'At skuespilleren må spille tydelige følelser for å bli forstått.', 'At publikum tolker et ansikt ut fra bildet det klippes sammen med.'], correct: 3,
      begr: 'Det samme uttrykksløse ansiktet ble klippet sammen med suppe, en kiste og et barn, og publikum så sult, sorg og ømhet. Ansiktet var likt hver gang. Det var bildet ved siden av som avgjorde hva publikum så i det.' },

    { n: 15, level: 'm', type: 'bilde', tema: 'lys', slide: 'lys-motlys',
      images: [{ shot: 'quiz-g' }],
      prompt: 'Hvordan er denne personen lyssatt?',
      options: ['Trepunktslys', 'Underlys', 'Motlys', 'High-key'], correct: 2,
      begr: 'Lyset kommer fra rommet bak henne, og ingenting lyser på henne forfra. Med slikt motlys blir hun en mørk silhuett. Vi ser omrisset, men ikke ansiktet.' },

    { n: 16, level: 'm', type: 'flervalg', tema: 'bevegelse', slide: 'bev-folge',
      prompt: 'Les beskrivelsen og velg riktig begrep.',
      quote: '«Kameraet står på en vogn og ruller ved siden av en syklist i samme fart.»',
      options: ['Følgekjøring', 'Tilt', 'Panorering', 'Zoom'], correct: 0,
      begr: 'Hele kameraet flytter seg sammen med den som filmes, og da er det en følgekjøring. Ved panorering ville kameraet stått på samme sted og svingt etter syklisten.' },

    { n: 17, level: 'm', type: 'sorter', tema: 'klipping', slide: 'klipp-skudd-motskudd',
      images: [{ shot: 'quiz-j', caption: 'Hjelpebilde: slik kan et to-skudd av Ada og Bo se ut.' }],
      prompt: 'Sett innstillingene i den rekkefølgen en klassisk dialogscene vanligvis bygges opp i.',
      items: ['Etableringsbilde av stedet', 'To-skudd av A og B', 'Over skulderen på A', 'Over skulderen på B', 'Nærbilde av reaksjonen'],
      start: [4, 3, 0, 1, 2],
      swap: [2, 3],
      begr: 'Scenen går fra oversikt til følelse. Etableringsbildet viser hvor vi er, og to-skuddet hvem som er der. Så veksler over skulderen-bildene mellom de to, og nærbildet av reaksjonen kommer når samtalen blir alvorlig. De to over skulderen-bildene kan byttes om.' },

    { n: 18, level: 'a', type: 'flervalg', tema: 'bevegelse', slide: 'bev-dollyzoom',
      prompt: 'Hvordan lages en dolly zoom, og hva er virkningen?',
      options: ['Kameraet kjører inn og zoomer inn samtidig, så alt i bildet vokser ekstra raskt – fart og spenning.', 'Kameraet kjører inn og zoomer ut samtidig; personen holder størrelsen, bakgrunnen strekker seg – svimmelhet eller sjokk.', 'Kameraet står stille og zoomer langsomt ut, så personen blir stadig mindre og mer alene i et stort rom – ensomhet.', 'Kameraet sveiper raskt sidelengs mens det zoomer, og bildet blir helt uskarpt – en overgang til en ny scene.'], correct: 1,
      begr: 'Når kjøringen og zoomen opphever hverandre, holder personen samme størrelse, men bakgrunnen ser ut til å strekke seg eller klappe sammen. Effekten kalles også Vertigo-effekten, etter Hitchcocks film fra 1958.' },

    { n: 19, level: 'a', type: 'flervalg', tema: 'klipping', slide: 'klipp-lyd',
      prompt: 'Vi hører Bo begynne å snakke mens bildet fortsatt viser Ada. Så klippes det til Bo. Hva kalles det?',
      options: ['L-klipp', 'Matchklipp', 'Jump cut', 'J-klipp'], correct: 3,
      begr: 'Når lyden fra neste bilde kommer før selve bildet, kalles det et J-klipp. I et L-klipp er det motsatt: lyden fra forrige bilde fortsetter etter klippet.' },

    { n: 20, level: 'a', type: 'kortsvar', tema: 'analyse', temaLabel: 'Blandet', slide: 'lys-samspill',
      images: [{ shot: 'quiz-i', caption: 'Bilde 1' }, { shot: 'quiz-f', caption: 'Bilde 2' }],
      prompt: 'De to bildene viser to personer på samme sted. Forklar hvordan minst tre valg med kamera og lys gir bildene ulik stemning. Bruk fagbegreper.',
      lines: 10,
      checklist: [
        'Navngir lyssettingen (high-key / low-key) og hva den gjør.',
        'Navngir vinkelen eller horisonten (normalperspektiv / skråstilt kamera).',
        'Navngir utsnittet (halvnært / nær), eller kommenterer ansiktsuttrykk eller farge.',
        'Forklarer hvilken virkning hvert valg har, ikke bare hva det heter.'
      ],
      model: 'Bilde 1 har high-key-lys: hele bildet er lyst, skyggene er svake og lyset er varmt. Det gir en trygg og lett stemning. Bilde 2 har low-key-lys med harde skygger, så ansiktet ligger delvis i mørke og virker truende. I bilde 1 står kameraet i øyehøyde med rett horisont, slik at vi møter Ada på like fot. I bilde 2 er kameraet skråstilt, og den skjeve horisonten gir uro og en følelse av at noe er galt. Utsnittet er også ulikt: Bo er i nærbilde og kommer tett på oss, så det sinte ansiktet blir påtrengende, mens det halvnære bildet av den smilende Ada gir samme avstand som i en vanlig samtale. Til sammen gjør valgene det første bildet trygt og det andre truende.',
      begr: 'Du får ett poeng for hvert punkt i sjekklisten. Det viktigste er at du forklarer hva valgene gjør med oss som ser.' },

    { n: 21, level: 'a', type: 'kortsvar', tema: 'analyse', temaLabel: 'Analyse', slide: 'opps-analyse',
      prompt: 'Les beskrivelsen. Forklar hvilke virkemidler som brukes, og hvilken virkning de har.',
      quote: '«En jente sitter alene på en benk. Scenen åpner i ultratotal filmet ovenfra, i kaldt blått lys. Så klippes det til et ultranært bilde av hånden hennes som knuger en mobil. Deretter følger en langsom kjøring inn mot ansiktet.»',
      lines: 10,
      checklist: [
        'Utsnitt: ultratotal gjør henne liten og ensom; ultranær retter blikket mot en viktig detalj og skaper spenning.',
        'Vinkel: fugleperspektiv gjør henne sårbar.',
        'Lys og farge: det kalde, blå lyset gir en ensom eller trist stemning.',
        'Bevegelse og klipping: kjøringen inn bringer oss nærmere følelsen, og klippet fra det store til det lille gir kontrast.'
      ],
      model: 'Åpningsbildet er en ultratotal filmet i fugleperspektiv. Jenta blir liten i bildet, og vinkelen ovenfra gjør henne sårbar og alene. Det kalde, blå lyset forsterker følelsen av ensomhet og tristhet. Når det klippes rett til et ultranært bilde av hånden som knuger mobilen, blir kontrasten stor: fra det store og tomme til én detalj. Klippet tvinger blikket vårt mot mobilen, og vi skjønner at det er noe viktig der, kanskje en melding hun venter på eller gruer seg til. Til slutt kjører kameraet langsomt inn mot ansiktet. Kjøringen drar oss gradvis nærmere følelsene hennes, som om noe går opp for henne.',
      begr: 'Ett poeng per virkemiddel du både navngir og forklarer virkningen av, maks fire.' },

    { n: 22, level: 'a', type: 'kortsvar', tema: 'analyse', temaLabel: 'Planlegging', slide: 'pause-2-tenk-par-del',
      prompt: 'Du skal filme: «En elev får vite at hun har vunnet en konkurranse.» Planlegg fire innstillinger. Skriv utsnitt, vinkel og eventuell bevegelse for hver innstilling, og begrunn valgene. Skriv også hvordan du vil klippe.',
      lines: 12,
      checklist: [
        'Fire innstillinger, hver med utsnitt og vinkel.',
        'Innstillingene varierer, og variasjonen passer til det som skjer.',
        'Begrunner valgene med virkning («fordi …», «slik at …»).',
        'Et bevisst valg om klipping: rekkefølge, tempo eller overgang.'
      ],
      model: '1) Total i normalperspektiv, stativ: eleven sitter i klasserommet med mobilen. Bildet viser hvor vi er, og at det er en helt vanlig dag. 2) Ultranær av mobilskjermen i hånden hennes, som subjektivt kamera: vi leser meldingen sammen med henne og blir spent. 3) Nærbilde i normalperspektiv med en langsom kjøring inn: vi ser at det går opp for henne, og vi kommer tett på gleden. 4) Halvtotal i lett froskeperspektiv, håndholdt: hun reiser seg og jubler. Froskeperspektivet gjør henne stor og sterk, og det håndholdte kameraet gir energi. Klipping: rolig tempo i de tre første innstillingene, så et brått klipp til jubelen. Jeg bruker et J-klipp, slik at vi hører henne rope før vi ser bildet. Da kommer jubelen mer overraskende på oss.',
      begr: 'Det finnes mange gode svar. Sjekk at hvert valg er begrunnet med hva det gjør med publikum.' }
  ];

  QUESTIONS.forEach(function (q) {
    if (q.type === 'kortsvar') q.points = 4;
    else if (q.type === 'flervalg' || q.type === 'bilde') q.points = 1;
    else q.points = 2;
  });

  function byN(n) { return QUESTIONS[n - 1]; }
  function forLevel(lv) { var last = (LEVELS[lv] || LEVELS.a).last; return QUESTIONS.filter(function (q) { return q.n <= last; }); }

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
        else if (k === 'html') el.innerHTML = v;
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
  function fmt(x) {
    var r = Math.round(x * 10) / 10;
    return String(r).replace('.', ',');
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function letter(i) { return 'ABCDEFGH'.charAt(i); }
  function roundHalf(x) { return Math.round(x * 2) / 2; }
  function typeLabel(q) {
    if (q.n === 20) return 'Bilde + kortsvar';
    if (q.n === 16) return 'Flervalg (beskrivelse)';
    return TYPE_NAVN[q.type];
  }
  function temaLabel(q) { return q.temaLabel || (TEMA[q.tema] ? TEMA[q.tema].navn : q.tema); }

  function storeGet() {
    try { var s = window.localStorage.getItem(STORE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function storeSet(obj) {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(obj)); return true; } catch (e) { return false; }
  }
  function storeClear() { try { window.localStorage.removeItem(STORE_KEY); } catch (e) { /* ingen lagring */ } }

  function params() {
    var out = {};
    try {
      var sp = new URLSearchParams(window.location.search);
      sp.forEach(function (v, k) { out[k] = v; });
    } catch (e) { /* gammel nettleser */ }
    return out;
  }

  /* ------------------------------------------------------------------
     Poengberegning
     ------------------------------------------------------------------ */

  function emptyAnswer(q) {
    switch (q.type) {
      case 'flervalg': case 'bilde': return null;
      case 'sant-usant': return q.items.map(function () { return null; });
      case 'koble': return q.left.map(function () { return null; });
      case 'sorter': return { order: q.start.slice(), touched: false };
      case 'kortsvar': return { text: '', checks: q.checklist.map(function () { return false; }) };
    }
    return null;
  }

  function isAnswered(q, a) {
    if (a === null || a === undefined) return false;
    switch (q.type) {
      case 'flervalg': case 'bilde': return typeof a === 'number';
      case 'sant-usant': case 'koble': return a.some(function (x) { return x !== null; });
      case 'sorter': return !!a.touched;
      case 'kortsvar': return !!(a.text && a.text.trim());
    }
    return false;
  }

  function sortCorrectAt(q, order, pos) {
    var item = order[pos];
    if (item === pos) return true;
    if (q.swap && q.swap.indexOf(pos) >= 0 && q.swap.indexOf(item) >= 0) return true;
    return false;
  }

  /* Gir { pts, max, status, subs: [{ ok, tema, slide }] , self } */
  function score(q, a) {
    var res = { pts: 0, max: q.points, status: 'ubesvart', subs: [], self: false };
    if (a === undefined) a = emptyAnswer(q);
    var answered = isAnswered(q, a);
    if (q.type === 'flervalg' || q.type === 'bilde') {
      var ok = a === q.correct;
      res.pts = ok ? 1 : 0;
      res.subs = [{ ok: ok, tema: q.tema, slide: q.slide }];
    } else if (q.type === 'sant-usant') {
      res.subs = q.items.map(function (it, i) { return { ok: a[i] === it.answer, tema: it.tema, slide: it.slide }; });
    } else if (q.type === 'koble') {
      res.subs = q.left.map(function (it, i) { return { ok: a[i] === q.key[i], tema: it.tema, slide: it.slide }; });
    } else if (q.type === 'sorter') {
      res.subs = q.items.map(function (it, pos) { return { ok: answered && sortCorrectAt(q, a.order, pos), tema: q.tema, slide: q.slide }; });
    } else if (q.type === 'kortsvar') {
      res.self = true;
      res.pts = a.checks.filter(Boolean).length;
      res.status = answered ? 'egen' : 'ubesvart';
      return res;
    }
    if (q.type !== 'flervalg' && q.type !== 'bilde') {
      var nOk = res.subs.filter(function (s) { return s.ok; }).length;
      res.frac = res.subs.length ? nOk / res.subs.length : 0;
      res.pts = roundHalf(res.frac * 2);
    }
    if (!answered) res.status = 'ubesvart';
    else if (res.pts >= res.max) res.status = 'riktig';
    else if (res.pts > 0) res.status = 'delvis';
    else res.status = 'feil';
    return res;
  }

  function correctText(q) {
    switch (q.type) {
      case 'flervalg': case 'bilde': return q.options[q.correct];
      case 'sant-usant': return q.items.map(function (it, i) { return String.fromCharCode(97 + i) + ' ' + (it.answer ? 'sant' : 'usant'); }).join(' · ');
      case 'koble': return q.left.map(function (it, i) { return it.text + ' → ' + q.right[q.key[i]].toLowerCase(); }).join(' · ');
      case 'sorter': return q.items.join(' – ');
    }
    return '';
  }

  /* ------------------------------------------------------------------
     Bilder fra 3D-scenen (én skjult stage, frigis etter bruk)
     ------------------------------------------------------------------ */

  function neededShots(qs) {
    var ids = [];
    qs.forEach(function (q) { (q.images || []).forEach(function (im) { if (ids.indexOf(im.shot) < 0) ids.push(im.shot); }); });
    return ids;
  }

  function makeSnapshots(ids) {
    var out = {};
    var F = window.Film || {};
    var S = F.stage3d;
    if (!S || typeof S.initStage !== 'function') { warn('Film.stage3d mangler – bruker tekstbeskrivelser.'); return out; }
    try { if (typeof S.isSupported === 'function' && !S.isSupported()) { warn('WebGL er ikke tilgjengelig – bruker tekstbeskrivelser.'); return out; } }
    catch (e) { return out; }
    var host = h('div', { class: 'snap-host', 'aria-hidden': 'true' });
    document.body.appendChild(host);
    var st = null;
    try { st = S.initStage(host, { mode: 'cut', view: 'camera', ui: 'none', labels: false }); }
    catch (e) { warn('initStage feilet.', e); }
    if (st) {
      ids.forEach(function (id) {
        try {
          if (F.shots && typeof F.shots.has === 'function' && !F.shots.has(id)) { warn('ukjent shot ' + id); return; }
          var url = st.snapshot(id, { width: 960, height: 540, labels: false, overlay: false });
          if (typeof url === 'string' && url.indexOf('data:image') === 0 && url.length > 200) out[id] = url;
        } catch (e) { warn('snapshot feilet for ' + id, e); }
      });
      try { st.dispose(); } catch (e) { warn('dispose feilet.', e); }
    } else {
      warn('initStage ga null – bruker tekstbeskrivelser.');
    }
    if (host.parentNode) host.parentNode.removeChild(host);
    return out;
  }

  function figure(im, idx, total) {
    var desc = SHOT_DESC[im.shot] || 'Bilde fra 3D-scenen.';
    var fb = h('div', { class: 'img-fallback', 'data-fallback': '' }, [
      h('strong', { text: 'Bildebeskrivelse' }),
      h('span', { text: desc })
    ]);
    var frame = h('div', { class: 'frame', 'data-shot': im.shot, 'data-desc': desc }, [
      h('span', { class: 'rec-label', 'aria-hidden': 'true', text: total > 1 ? 'BILDE ' + (idx + 1) : 'KAMERABILDE' }),
      fb
    ]);
    var cap = im.caption ? h('figcaption', { text: im.caption }) : null;
    return h('figure', { class: 'shot' }, [frame, cap]);
  }

  function fillImages(root, snaps) {
    var frames = root.querySelectorAll('.frame[data-shot]');
    Array.prototype.forEach.call(frames, function (fr) {
      var url = snaps[fr.getAttribute('data-shot')];
      if (!url || fr.querySelector('img')) return;
      var img = h('img', { src: url, alt: fr.getAttribute('data-desc'), width: '960', height: '540' });
      fr.appendChild(img);
      var fb = fr.querySelector('[data-fallback]');
      if (fb) fb.hidden = true;
    });
  }

  function loadImagesInto(root, qs, statusEl) {
    var ids = neededShots(qs);
    if (!ids.length) return;
    var run = function () {
      var snaps = {};
      try { snaps = makeSnapshots(ids); } catch (e) { warn('bildene kunne ikke lages', e); }
      fillImages(root, snaps);
      if (statusEl) {
        var got = Object.keys(snaps).length;
        statusEl.textContent = got ? '' : 'Bildene vises som tekstbeskrivelser fordi 3D-visningen ikke kunne startes på denne maskinen.';
      }
    };
    if (window.requestAnimationFrame) window.requestAnimationFrame(function () { setTimeout(run, 30); });
    else setTimeout(run, 30);
  }

  /* ------------------------------------------------------------------
     Prøveappen
     ------------------------------------------------------------------ */

  function App(root) {
    this.root = root;
    this.p = params();
    var lv = (this.p.niva || '').toLowerCase();
    this.paramLevel = LEVELS[lv] ? lv : null;
    this.practiceParam = this.p.fasit === 'straks' || this.p.fasit === '1';
    this.state = null;
    this.qEls = {};
  }

  App.prototype.save = function () {
    if (!this.state) return;
    this.saved = storeSet(this.state);
  };

  App.prototype.newState = function (level, name, practice) {
    var answers = {};
    QUESTIONS.forEach(function (q) { answers[q.n] = emptyAnswer(q); });
    return { v: 1, level: level, name: name || '', practice: !!practice, answers: answers, checked: {}, submitted: false, started: Date.now() };
  };

  App.prototype.start = function () {
    var p = this.p;
    if (p.utskrift === '1') { this.renderPaper(); return; }
    var saved = storeGet();
    if (saved && saved.v === 1 && saved.answers && LEVELS[saved.level]) {
      if (!this.paramLevel || this.paramLevel === saved.level) {
        this.state = saved;
        if (this.practiceParam) this.state.practice = true;
        this.renderQuiz();
        return;
      }
    }
    if (this.paramLevel) {
      this.state = this.newState(this.paramLevel, '', this.practiceParam);
      this.save();
      this.renderQuiz();
      return;
    }
    this.renderStart();
  };

  /* ---------- Startside ---------- */

  App.prototype.renderStart = function () {
    var self = this;
    var root = this.root;
    root.innerHTML = '';
    var chosen = this.paramLevel || 'g';

    var cards = ['g', 'm', 'a'].map(function (k) {
      var L = LEVELS[k];
      var count = L.last;
      var meta = k === 'g' ? 'Kjenn igjen og navngi utsnitt, vinkler, bevegelse, komposisjon, lys og klipping.'
        : k === 'm' ? 'Det samme som Grunnleggende, og i tillegg oppgaver om hva valgene gjør.'
        : 'Det samme som Middels, og i tillegg tre skriveoppgaver der du analyserer og planlegger.';
      return h('label', { class: 'level-card', for: 'lv-' + k }, [
        h('input', { type: 'radio', name: 'level', id: 'lv-' + k, value: k, checked: k === chosen }),
        h('span', { class: 'lv-name', text: L.navn }),
        h('span', { class: 'lv-badge', text: count + ' oppgaver · ' + L.tid }),
        h('span', { class: 'lv-meta', text: meta })
      ]);
    });

    var form = h('form', { class: 'start-grid', id: 'start-form', novalidate: true }, [
      h('fieldset', { class: 'level-choice' }, [h('legend', { text: 'Velg nivå' })].concat(cards)),
      h('div', { class: 'field' }, [
        h('label', { for: 'navn', text: 'Navn (valgfritt)' }),
        h('input', { type: 'text', id: 'navn', name: 'navn', autocomplete: 'name', maxlength: '80' }),
        h('p', { class: 'hint', text: 'Navnet kommer med hvis du skriver ut resultatet. Det lagres bare i denne nettleseren.' })
      ]),
      h('label', { class: 'check-line', for: 'ovemodus' }, [
        h('input', { type: 'checkbox', id: 'ovemodus', checked: this.practiceParam }),
        h('span', null, [h('strong', { text: 'Øvingsmodus' }), '. Du kan sjekke svaret etter hver oppgave og trenger ikke vente til slutt.'])
      ]),
      h('div', { class: 'btn-row' }, [
        h('button', { type: 'submit', class: 'btn btn-primary', text: 'Start prøven' }),
        h('a', { class: 'btn btn-ghost', href: 'prove.html?utskrift=1&niva=' + chosen, id: 'paper-link', text: 'Papirversjon' })
      ])
    ]);

    form.addEventListener('change', function () {
      var v = form.querySelector('input[name="level"]:checked');
      var pl = document.getElementById('paper-link');
      if (v && pl) pl.setAttribute('href', 'prove.html?utskrift=1&niva=' + v.value);
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = form.querySelector('input[name="level"]:checked');
      var lv = v ? v.value : 'g';
      self.state = self.newState(lv, document.getElementById('navn').value.trim(), document.getElementById('ovemodus').checked);
      self.save();
      self.renderQuiz();
      window.scrollTo(0, 0);
    });

    root.appendChild(h('div', { class: 'wrap' }, [
      h('header', { class: 'hero' }, [
        h('p', { class: 'kicker', text: 'Prøve · Filmens virkemidler' }),
        h('h1', { text: 'Hva fikk du med deg?' }),
        h('p', { class: 'lead', text: 'Prøven handler om utsnitt, vinkler, kamerabevegelse, komposisjon, lys og klipping. Prøven retter seg selv, og du får en forklaring på hvert svar. Bildene er fra den samme 3D-scenen som i presentasjonen.' })
      ]),
      form,
      h('div', { class: 'note-box', style: 'margin-top:2rem' }, [
        h('p', null, [h('strong', { text: 'Ingenting sendes noe sted. ' }), 'Svarene mellomlagres bare i denne nettleseren, så du kan lukke siden og fortsette senere.']),
        h('p', { class: 'hint' }, ['Usikker på et begrep? Prøv å svare først. Etterpå kan du slå opp i ', h('a', { href: refLink('opps-tabell'), text: 'oppslagsmodusen i presentasjonen' }), '.'])
      ])
    ]));
  };

  /* ---------- Oppgavene ---------- */

  App.prototype.renderQuiz = function () {
    var self = this;
    var st = this.state;
    var root = this.root;
    var L = LEVELS[st.level];
    var qs = forLevel(st.level);
    root.innerHTML = '';
    this.qEls = {};

    this.progressFill = h('span');
    this.statusText = h('span', { class: 'status-text' });
    var statusbar = h('div', { class: 'statusbar no-print' }, h('div', { class: 'wrap' }, [
      h('span', { class: 'status-text', text: L.navn + (st.practice ? ' · øving' : '') }),
      h('div', { class: 'progress', 'aria-hidden': 'true' }, this.progressFill),
      this.statusText
    ]));

    var imgStatus = h('p', { class: 'hint live', 'aria-live': 'polite' });
    var head = h('header', { class: 'hero' }, [
      h('p', { class: 'kicker', text: 'Prøve · ' + L.navn + ' · ' + qs.length + ' oppgaver' }),
      h('h1', { text: 'Filmens virkemidler' }),
      h('p', { class: 'lead', text: st.submitted
        ? 'Prøven er levert. Under resultatet ser du fasit og forklaring på hver oppgave.'
        : st.practice
        ? 'Øvingsmodus: trykk «Sjekk svaret» etter hver oppgave. Til slutt får du samlet resultat.'
        : 'Svar på alle oppgavene og trykk «Lever og se resultat» nederst. Da får du fasit og forklaring på hvert svar.' }),
      st.name ? h('p', { class: 'hint', text: 'Navn: ' + st.name }) : null,
      h('div', { class: 'btn-row no-print' }, [
        h('button', { type: 'button', class: 'btn btn-small btn-ghost', text: 'Bytt nivå eller start på nytt', onclick: function () { self.askReset(this); } })
      ]),
      imgStatus
    ]);

    this.resultsHost = h('div', { id: 'resultat', tabindex: '-1' });
    var main = h('div', { class: 'wrap' }, [head, this.resultsHost]);

    PARTS.forEach(function (part) {
      var pq = qs.filter(function (q) { return q.n >= part.from && q.n <= part.to; });
      if (!pq.length) return;
      var list = h('div', { class: 'qlist' });
      pq.forEach(function (q) { var el = self.renderQuestion(q, qs.length); self.qEls[q.n] = el; list.appendChild(el); });
      main.appendChild(h('section', { 'aria-labelledby': 'del-' + part.level }, [
        h('div', { class: 'part-head' }, [
          h('p', { class: 'kicker', text: 'Del ' + (PARTS.indexOf(part) + 1) + ' · oppgave ' + part.from + '–' + Math.min(part.to, L.last) }),
          h('h2', { id: 'del-' + part.level, text: part.navn }),
          h('p', { text: part.tekst })
        ]),
        list
      ]));
    });

    this.submitZone = h('div', { class: 'submit-zone no-print' });
    main.appendChild(this.submitZone);

    root.appendChild(statusbar);
    root.appendChild(main);

    qs.forEach(function (q) {
      if (st.submitted || st.checked[q.n]) self.showFeedback(q);
    });
    this.renderSubmitZone();
    this.updateProgress();
    if (st.submitted) this.renderResults(false);
    loadImagesInto(main, qs, imgStatus);
  };

  App.prototype.locked = function (q) { return this.state.submitted || !!this.state.checked[q.n]; };

  App.prototype.setAnswer = function (q, val) {
    this.state.answers[q.n] = val;
    this.save();
    this.updateProgress();
  };

  App.prototype.updateProgress = function () {
    var st = this.state, qs = forLevel(st.level);
    var done = qs.filter(function (q) { return isAnswered(q, st.answers[q.n]); }).length;
    if (this.progressFill) this.progressFill.style.width = Math.round(done / qs.length * 100) + '%';
    if (this.statusText) this.statusText.textContent = 'Besvart ' + done + ' av ' + qs.length;
  };

  App.prototype.renderQuestion = function (q, total) {
    var self = this;
    var a = this.state.answers[q.n];
    if (a === undefined) { a = emptyAnswer(q); this.state.answers[q.n] = a; }
    var locked = this.locked(q);
    var qid = 'q' + q.n;

    var headEl = h('div', { class: 'q-head' }, [
      h('span', { class: 'q-num', text: 'OPPG. ' + pad2(q.n) + ' / ' + pad2(total) }),
      h('span', { class: 'chip', text: LEVELS[q.level].navn }),
      h('span', { class: 'chip', text: temaLabel(q) }),
      h('span', { class: 'q-points', text: q.type === 'kortsvar' ? '0–4 poeng' : (q.points + (q.points === 1 ? ' poeng' : ' poeng, delpoeng')) })
    ]);
    var promptEl = h('h3', { class: 'q-prompt', id: qid + '-p' }, [q.prompt, q.quote ? h('span', { class: 'quote', text: q.quote }) : null]);

    var kids = [headEl, promptEl];
    if (q.images) {
      kids.push(h('div', { class: 'shots' + (q.images.length > 1 ? ' two' : '') }, q.images.map(function (im, i) { return figure(im, i, q.images.length); })));
    }

    var body;
    if (q.type === 'flervalg' || q.type === 'bilde') {
      body = h('fieldset', { class: 'plain' }, [h('legend', { class: 'sr-only', text: 'Svaralternativer til oppgave ' + q.n })]);
      var opts = h('div', { class: 'opts' });
      q.options.forEach(function (o, i) {
        var id = qid + '-o' + i;
        var inp = h('input', { type: 'radio', name: qid, id: id, value: String(i), checked: a === i, disabled: locked });
        inp.addEventListener('change', function () { self.setAnswer(q, i); });
        opts.appendChild(h('label', { class: 'opt', for: id, 'data-i': String(i) }, [inp, h('span', { class: 'letter', text: letter(i) }), h('span', { text: o })]));
      });
      body.appendChild(opts);
    } else if (q.type === 'sant-usant') {
      body = h('div', { class: 'tf' });
      q.items.forEach(function (it, i) {
        var name = qid + '-s' + i;
        var mk = function (val, lab) {
          var id = name + (val ? '-t' : '-f');
          var inp = h('input', { type: 'radio', name: name, id: id, checked: a[i] === val, disabled: locked });
          inp.addEventListener('change', function () { var cur = self.state.answers[q.n].slice(); cur[i] = val; self.setAnswer(q, cur); });
          return h('label', { for: id }, [inp, lab]);
        };
        body.appendChild(h('fieldset', { class: 'plain tf-row', 'data-i': String(i) }, [
          h('legend', { class: 'sr-only', text: 'Påstand ' + String.fromCharCode(97 + i) }),
          h('span', { class: 'tf-text' }, [h('span', { class: 'mono', text: String.fromCharCode(97 + i) + ') ' }), it.text]),
          h('span', { class: 'tf-choices' }, [mk(true, 'Sant'), mk(false, 'Usant')])
        ]));
      });
    } else if (q.type === 'koble') {
      body = h('div', { class: 'match' });
      q.left.forEach(function (it, i) {
        var id = qid + '-m' + i;
        var sel = h('select', { id: id, disabled: locked }, [h('option', { value: '', text: 'Velg …' })].concat(
          q.right.map(function (r, j) { return h('option', { value: String(j), text: r, selected: a[i] === j }); })));
        sel.addEventListener('change', function () {
          var cur = self.state.answers[q.n].slice();
          cur[i] = sel.value === '' ? null : Number(sel.value);
          self.setAnswer(q, cur);
        });
        body.appendChild(h('div', { class: 'match-row', 'data-i': String(i) }, [h('label', { for: id, text: it.text }), sel]));
      });
    } else if (q.type === 'sorter') {
      body = h('div');
      this.renderSorter(q, body);
    } else if (q.type === 'kortsvar') {
      var ta = h('textarea', { id: qid + '-t', 'aria-labelledby': qid + '-p', rows: String(Math.min(q.lines, 10)), disabled: this.state.submitted });
      ta.value = a.text || '';
      var wc = h('span', { class: 'wordcount', 'aria-hidden': 'true' });
      var upd = function () { var n = (ta.value.trim().match(/\S+/g) || []).length; wc.textContent = n + ' ord'; };
      ta.addEventListener('input', function () {
        var cur = self.state.answers[q.n]; cur.text = ta.value; self.setAnswer(q, cur); upd();
      });
      upd();
      body = h('div', { class: 'field' }, [h('label', { class: 'sr-only', for: qid + '-t', text: 'Ditt svar' }), ta, wc]);
    }
    kids.push(body);

    var fbHost = h('div', { class: 'fb-host', 'aria-live': 'polite' });
    kids.push(fbHost);

    if (this.state.practice && !this.state.submitted && !this.state.checked[q.n]) {
      kids.push(h('div', { class: 'q-actions' }, [
        h('button', { type: 'button', class: 'btn btn-small', text: q.type === 'kortsvar' ? 'Vis modellsvar og sjekkliste' : 'Sjekk svaret',
          onclick: function () { self.checkOne(q); } })
      ]));
    }

    return h('article', { class: 'q', id: 'oppgave-' + q.n, 'aria-labelledby': qid + '-p' }, kids);
  };

  App.prototype.renderSorter = function (q, host) {
    var self = this;
    var a = this.state.answers[q.n];
    var locked = this.locked(q);
    host.innerHTML = '';
    var live = h('p', { class: 'sr-only', 'aria-live': 'polite' });
    var list = h('ol', { class: 'sort-list', 'aria-label': 'Rekkefølge, øverst først' });
    a.order.forEach(function (itemIdx, pos) {
      var txt = q.items[itemIdx];
      var up = h('button', { type: 'button', 'aria-label': 'Flytt «' + txt + '» opp', disabled: locked || pos === 0, 'data-dir': 'up', text: '▲' });
      var down = h('button', { type: 'button', 'aria-label': 'Flytt «' + txt + '» ned', disabled: locked || pos === a.order.length - 1, 'data-dir': 'down', text: '▼' });
      var move = function (dir) {
        var cur = self.state.answers[q.n];
        var ord = cur.order.slice();
        var to = pos + dir;
        if (to < 0 || to >= ord.length) return;
        var tmp = ord[to]; ord[to] = ord[pos]; ord[pos] = tmp;
        self.setAnswer(q, { order: ord, touched: true });
        self.renderSorter(q, host);
        var btn = host.querySelectorAll('.sort-item')[to].querySelector('button[data-dir="' + (dir < 0 ? 'up' : 'down') + '"]');
        if (!btn || btn.disabled) btn = host.querySelectorAll('.sort-item')[to].querySelector('button:not([disabled])');
        if (btn) btn.focus();
        var msg = host.querySelector('[aria-live]');
        if (msg) msg.textContent = '«' + txt + '» er nå nummer ' + (to + 1) + ' av ' + ord.length + '.';
      };
      up.addEventListener('click', function () { move(-1); });
      down.addEventListener('click', function () { move(1); });
      list.appendChild(h('li', { class: 'sort-item', 'data-pos': String(pos) }, [
        h('span', { class: 'sort-text', text: txt }),
        h('span', { class: 'sort-btns' }, [up, down])
      ]));
    });
    host.appendChild(list);
    host.appendChild(live);
    if (!locked && !a.touched) {
      host.appendChild(h('p', { class: 'hint', style: 'margin-top:0.5rem', text: 'Flytt minst ett element før oppgaven regnes som besvart.' }));
    }
    if (locked) this.markSorter(q, host);
  };

  App.prototype.markSorter = function (q, host) {
    var a = this.state.answers[q.n];
    var items = host.querySelectorAll('.sort-item');
    Array.prototype.forEach.call(items, function (li, pos) {
      var ok = a.touched && sortCorrectAt(q, a.order, pos);
      li.classList.add(ok ? 'is-correct' : 'is-wrong');
      li.appendChild(h('span', { class: 'sub-feedback' }, [h('b', { text: ok ? 'Riktig plass' : 'Feil plass' }),
        ok ? '' : ' – her skal det stå: ' + q.items[pos] + (q.swap && q.swap.indexOf(pos) >= 0 ? ' (eller ' + q.items[q.swap[0] === pos ? q.swap[1] : q.swap[0]] + ')' : '')]));
    });
  };

  App.prototype.checkOne = function (q) {
    this.state.checked[q.n] = true;
    this.save();
    var old = this.qEls[q.n];
    var fresh = this.renderQuestion(q, forLevel(this.state.level).length);
    old.parentNode.replaceChild(fresh, old);
    this.qEls[q.n] = fresh;
    this.showFeedback(q);
    var snaps = {};
    var imgs = old.querySelectorAll('.frame[data-shot] img');
    Array.prototype.forEach.call(imgs, function (im) { snaps[im.parentNode.getAttribute('data-shot')] = im.getAttribute('src'); });
    fillImages(fresh, snaps);
    this.renderSubmitZone();
    var fb = fresh.querySelector('.feedback');
    if (fb) fb.setAttribute('tabindex', '-1');
    if (fb && fb.focus) fb.focus();
  };

  App.prototype.showFeedback = function (q) {
    var self = this;
    var el = this.qEls[q.n];
    if (!el) return;
    var a = this.state.answers[q.n];
    var r = score(q, a);
    var host = el.querySelector('.fb-host');
    host.innerHTML = '';

    // Markering i selve oppgaven
    if (q.type === 'flervalg' || q.type === 'bilde') {
      Array.prototype.forEach.call(el.querySelectorAll('.opt'), function (lab) {
        var i = Number(lab.getAttribute('data-i'));
        if (i === q.correct) { lab.classList.add('is-correct'); lab.appendChild(h('span', { class: 'mark', text: 'Riktig svar' })); }
        else if (i === a) { lab.classList.add('is-wrong'); lab.appendChild(h('span', { class: 'mark', text: 'Ditt svar' })); }
      });
    } else if (q.type === 'sant-usant') {
      Array.prototype.forEach.call(el.querySelectorAll('.tf-row'), function (row) {
        var i = Number(row.getAttribute('data-i'));
        var it = q.items[i];
        var ok = a[i] === it.answer;
        row.classList.add(ok ? 'is-correct' : 'is-wrong');
        row.appendChild(h('span', { class: 'sub-feedback' }, [h('b', { text: (ok ? 'Riktig: ' : (a[i] === null ? 'Ikke besvart: ' : 'Feil: ')) + (it.answer ? 'sant. ' : 'usant. ') }), it.why]));
      });
    } else if (q.type === 'koble') {
      Array.prototype.forEach.call(el.querySelectorAll('.match-row'), function (row) {
        var i = Number(row.getAttribute('data-i'));
        var ok = a[i] === q.key[i];
        row.classList.add(ok ? 'is-correct' : 'is-wrong');
        row.appendChild(h('span', { class: 'sub-feedback' }, [h('b', { text: ok ? 'Riktig' : 'Riktig svar:' }), ok ? '' : ' ' + q.right[q.key[i]]]));
      });
    }

    var verdict = { riktig: 'Riktig', delvis: 'Delvis riktig', feil: 'Ikke riktig', ubesvart: 'Ikke besvart', egen: 'Vurder svaret ditt selv' }[r.status];
    var parts = [];
    if (q.type === 'kortsvar') {
      var checks = h('div', { class: 'checklist' });
      var scoreEl = h('p', { class: 'selfscore' });
      var updScore = function () {
        var n = self.state.answers[q.n].checks.filter(Boolean).length;
        scoreEl.textContent = 'Din foreløpige skår: ' + n + ' av 4 poeng';
      };
      q.checklist.forEach(function (c, i) {
        var id = 'q' + q.n + '-c' + i;
        var cb = h('input', { type: 'checkbox', id: id, checked: !!a.checks[i] });
        cb.addEventListener('change', function () {
          var cur = self.state.answers[q.n]; cur.checks[i] = cb.checked; self.setAnswer(q, cur); updScore();
          if (self.state.submitted) self.renderResults(false);
        });
        checks.appendChild(h('label', { class: 'check-line', for: id }, [cb, h('span', { text: c })]));
      });
      updScore();
      parts = [
        h('p', { class: 'verdict', text: r.status === 'ubesvart' ? 'Ikke besvart' : verdict }),
        h('p', { text: 'Les modellsvaret, og kryss av for hvert punkt i sjekklisten som svaret ditt dekker. Læreren avgjør endelig poeng.' }),
        h('div', { class: 'model' }, [h('h4', { text: 'Sjekkliste (ett poeng per punkt)' }), checks, scoreEl]),
        h('div', { class: 'model' }, [h('h4', { text: 'Modellsvar' }), h('p', { text: q.model })]),
        h('p', { text: q.begr })
      ];
    } else {
      parts = [
        h('p', { class: 'verdict', text: verdict + ' · ' + fmt(r.pts) + ' av ' + r.max + ' poeng' }),
        h('p', { class: 'answer' }, [h('b', { text: 'Fasit: ' }), correctText(q)]),
        h('p', { text: q.begr })
      ];
    }
    parts.push(h('p', { class: 'more' }, h('a', { href: refLink(q.slide), text: 'Les mer: «' + (SLIDE_TITLE[q.slide] || q.slide) + '» i presentasjonen →' })));
    host.appendChild(h('div', { class: 'feedback ' + r.status }, parts));
  };

  /* ---------- Innlevering ---------- */

  App.prototype.renderSubmitZone = function () {
    var self = this;
    var z = this.submitZone;
    if (!z) return;
    z.innerHTML = '';
    if (this.state.submitted) {
      z.appendChild(h('p', { text: 'Prøven er levert. Resultatet står øverst på siden.' }));
      z.appendChild(h('div', { class: 'btn-row' }, [
        h('a', { class: 'btn', href: '#resultat', text: 'Til resultatet' }),
        h('button', { type: 'button', class: 'btn btn-ghost', text: 'Ta prøven på nytt', onclick: function () { self.askReset(this); } })
      ]));
      return;
    }
    var confirmHost = h('div');
    z.appendChild(h('h2', { text: 'Ferdig?' }));
    z.appendChild(h('p', { text: 'Når du leverer, får du se fasit, forklaringer og poeng per tema. Svarene kan ikke endres etterpå.' }));
    z.appendChild(h('div', { class: 'btn-row' }, [
      h('button', { type: 'button', class: 'btn btn-primary', text: 'Lever og se resultat', onclick: function () {
        var st = self.state, qs = forLevel(st.level);
        var missing = qs.filter(function (q) { return !isAnswered(q, st.answers[q.n]); });
        if (!missing.length) { self.submit(); return; }
        confirmHost.innerHTML = '';
        var first = h('a', { href: '#oppgave-' + missing[0].n, text: 'Gå til oppgave ' + missing[0].n });
        confirmHost.appendChild(h('div', { class: 'confirm', role: 'alert' }, [
          h('p', { text: 'Du har ' + missing.length + (missing.length === 1 ? ' ubesvart oppgave' : ' ubesvarte oppgaver') + ' (nr. ' + missing.map(function (q) { return q.n; }).join(', ') + '). Vil du levere likevel?' }),
          h('div', { class: 'btn-row' }, [
            h('button', { type: 'button', class: 'btn btn-primary btn-small', text: 'Lever likevel', onclick: function () { self.submit(); } }),
            first
          ])
        ]));
      } })
    ]));
    z.appendChild(confirmHost);
    z.appendChild(h('p', { class: 'save-note', text: this.saved === false
      ? 'Svarene kan ikke mellomlagres i denne nettleseren. Ikke lukk siden før du er ferdig.'
      : 'Svarene mellomlagres i denne nettleseren mens du jobber.' }));
  };

  App.prototype.submit = function () {
    var self = this;
    this.state.submitted = true;
    this.state.finished = Date.now();
    this.save();
    var qs = forLevel(this.state.level);
    var snaps = {};
    Array.prototype.forEach.call(this.root.querySelectorAll('.frame[data-shot] img'), function (im) { snaps[im.parentNode.getAttribute('data-shot')] = im.getAttribute('src'); });
    qs.forEach(function (q) {
      var old = self.qEls[q.n];
      var fresh = self.renderQuestion(q, qs.length);
      old.parentNode.replaceChild(fresh, old);
      self.qEls[q.n] = fresh;
      self.showFeedback(q);
      fillImages(fresh, snaps);
    });
    this.renderSubmitZone();
    this.renderResults(true);
  };

  App.prototype.askReset = function (btn) {
    var self = this;
    var host = btn.parentNode;
    if (host.querySelector('.confirm')) return;
    var box = h('div', { class: 'confirm', role: 'alert' }, [
      h('p', { text: 'Vil du slette svarene og begynne på nytt?' }),
      h('div', { class: 'btn-row' }, [
        h('button', { type: 'button', class: 'btn btn-primary btn-small', text: 'Slett og start på nytt', onclick: function () {
          storeClear();
          self.state = null;
          self.paramLevel = null;
          try { if (window.history && history.replaceState) history.replaceState(null, '', 'prove.html' + (self.practiceParam ? '?fasit=straks' : '')); } catch (e) { /* file:// i enkelte nettlesere */ }
          self.renderStart();
          window.scrollTo(0, 0);
        } }),
        h('button', { type: 'button', class: 'btn btn-small', text: 'Avbryt', onclick: function () { box.parentNode.removeChild(box); } })
      ])
    ]);
    host.appendChild(box);
  };

  /* ---------- Resultat ---------- */

  function summarize(st) {
    var qs = forLevel(st.level);
    var tot = { pts: 0, max: 0, self: 0, selfMax: 0 };
    var perPart = PARTS.map(function (p) { return { part: p, pts: 0, max: 0, self: 0, selfMax: 0, count: 0 }; });
    var perTema = {};
    TEMA_ORDER.forEach(function (k) { perTema[k] = { pts: 0, max: 0 }; });
    var weak = [];
    qs.forEach(function (q) {
      var r = score(q, st.answers[q.n]);
      var pp = perPart.filter(function (x) { return q.n >= x.part.from && q.n <= x.part.to; })[0];
      pp.count++;
      if (r.self) {
        tot.self += r.pts; tot.selfMax += r.max; pp.self += r.pts; pp.selfMax += r.max;
        perTema.analyse.pts += r.pts; perTema.analyse.max += r.max;
      } else {
        tot.pts += r.pts; tot.max += r.max; pp.pts += r.pts; pp.max += r.max;
        var w = r.max / r.subs.length;
        r.subs.forEach(function (s) {
          var t = perTema[s.tema] ? s.tema : 'analyse';
          perTema[t].max += w;
          if (s.ok) perTema[t].pts += w;
          if (!s.ok && weak.indexOf(s.slide) < 0) weak.push(s.slide);
        });
      }
    });
    return { qs: qs, tot: tot, perPart: perPart.filter(function (x) { return x.count; }), perTema: perTema, weak: weak };
  }

  App.prototype.renderResults = function (focus) {
    var self = this;
    var st = this.state;
    var s = summarize(st);
    var host = this.resultsHost;
    host.innerHTML = '';
    var pct = s.tot.max ? Math.round(s.tot.pts / s.tot.max * 100) : 0;

    var partRows = s.perPart.map(function (x) {
      return h('tr', null, [
        h('td', { text: x.part.navn + ' (oppg. ' + x.part.from + '–' + Math.min(x.part.to, LEVELS[st.level].last) + ')' }),
        h('td', { class: 'num', text: x.max ? fmt(x.pts) + ' / ' + x.max : '–' }),
        h('td', { class: 'num', text: x.selfMax ? fmt(x.self) + ' / ' + x.selfMax : '–' })
      ]);
    });

    var bars = h('div', { class: 'bars' });
    TEMA_ORDER.forEach(function (k) {
      var t = s.perTema[k];
      if (!t.max) return;
      var share = t.pts / t.max;
      bars.appendChild(h('div', { class: 'bar-row' + (share < 0.5 ? ' low' : '') }, [
        h('span', { class: 'bar-name', text: TEMA[k].navn + (k === 'analyse' ? ' *' : '') }),
        h('span', { class: 'bar-track', 'aria-hidden': 'true' }, h('span', { class: 'bar-fill', style: 'width:' + Math.round(share * 100) + '%' })),
        h('span', { class: 'bar-val', text: fmt(t.pts) + ' / ' + fmt(t.max) }),
        h('a', { class: 'bar-link', href: refLink(TEMA[k].slide), text: share < 1 ? 'Repeter ' + TEMA[k].navn.toLowerCase() + ' i presentasjonen →' : 'Se ' + TEMA[k].navn.toLowerCase() + ' i presentasjonen →' })
      ]));
    });

    var weakLinks = s.weak.slice(0, 8).map(function (id) { return h('li', null, h('a', { href: refLink(id), text: SLIDE_TITLE[id] || id })); });

    host.appendChild(h('section', { class: 'results', 'aria-labelledby': 'res-h' }, [
      h('div', { style: 'display:grid;gap:0.4rem' }, [
        h('p', { class: 'kicker', text: 'Resultat · ' + LEVELS[st.level].navn + (st.name ? ' · ' + st.name : '') }),
        h('h2', { id: 'res-h', text: 'Slik gikk det' })
      ]),
      h('div', { class: 'score-line' }, [
        h('p', { class: 'score-big' }, [fmt(s.tot.pts), h('small', { text: ' / ' + s.tot.max + ' poeng' })]),
        h('p', { class: 'score-note', text: pct + ' % av de selvrettede poengene.' + (s.tot.selfMax ? ' I tillegg har du gitt deg selv ' + fmt(s.tot.self) + ' av ' + s.tot.selfMax + ' poeng på kortsvarene. Den skåren er foreløpig, og læreren setter endelig poeng.' : '') })
      ]),
      h('div', { class: 'table-wrap' }, h('table', null, [
        h('thead', null, h('tr', null, [h('th', { text: 'Nivå' }), h('th', { class: 'num', text: 'Selvrettet' }), h('th', { class: 'num', text: 'Egenvurdering' })])),
        h('tbody', null, partRows)
      ])),
      h('div', { style: 'display:grid;gap:0.75rem' }, [
        h('h3', { text: 'Per tema' }),
        bars,
        h('p', { class: 'hint', text: 'Poeng fra blandede oppgaver er fordelt på temaene uten avrunding, så summen kan avvike litt fra totalen.' + (s.perTema.analyse.max ? ' * Analyse og planlegging er din egen vurdering av kortsvarene.' : '') })
      ]),
      weakLinks.length ? h('div', { style: 'display:grid;gap:0.4rem' }, [
        h('h3', { text: 'Lysbilder du bør se på igjen' }),
        h('ul', null, weakLinks)
      ]) : h('p', { text: 'Alle de selvrettede svarene er riktige. Godt jobbet!' }),
      h('div', { class: 'btn-row no-print' }, [
        h('button', { type: 'button', class: 'btn btn-primary', text: 'Skriv ut / lagre som PDF', onclick: function () { try { window.print(); } catch (e) { warn('utskrift er ikke tilgjengelig', e); } } }),
        h('a', { class: 'btn', href: '#oppgave-1', text: 'Se gjennom svarene' }),
        h('a', { class: 'btn btn-ghost', href: DECK, text: 'Til presentasjonen' })
      ]),
      h('p', { class: 'hint no-print' }, ['Virker ikke utskriftsknappen, trykker du ', h('kbd', { text: 'Ctrl' }), ' + ', h('kbd', { text: 'P' }), '. Velg «Lagre som PDF» hvis du skal levere digitalt.'])
    ]));
    if (focus) {
      try { host.focus(); host.scrollIntoView(); } catch (e) { /* ok */ }
    }
  };

  /* ------------------------------------------------------------------
     Papirversjon (?utskrift=1, eventuelt &fasit=1 for lærerens fasitark)
     ------------------------------------------------------------------ */

  App.prototype.renderPaper = function () {
    var p = this.p;
    var lv = this.paramLevel || 'a';
    var withKey = p.fasit === '1' || p.fasit === 'ja';
    var qs = forLevel(lv);
    document.body.classList.add('papir');
    var root = this.root;
    root.innerHTML = '';

    var navLinks = ['g', 'm', 'a'].map(function (k) {
      return h('a', { href: 'prove.html?utskrift=1&niva=' + k + (withKey ? '&fasit=1' : ''), 'aria-current': k === lv ? 'page' : null, text: LEVELS[k].navn });
    });
    var controls = h('div', { class: 'paper-controls' }, [
      h('nav', { 'aria-label': 'Velg nivå for papirversjonen' }, navLinks.concat([
        h('a', { href: 'prove.html?utskrift=1&niva=' + lv + (withKey ? '' : '&fasit=1'), text: withKey ? 'Uten fasit' : 'Med fasit (for læreren)' }),
        h('a', { href: 'prove.html', text: 'Digital prøve' })
      ])),
      h('div', { class: 'btn-row' }, [
        h('button', { type: 'button', class: 'btn btn-primary btn-small', text: 'Skriv ut', onclick: function () { try { window.print(); } catch (e) { warn('utskrift er ikke tilgjengelig', e); } } }),
        h('span', { class: 'hint' }, ['eller ', h('kbd', { text: 'Ctrl' }), ' + ', h('kbd', { text: 'P' })])
      ])
    ]);

    var wrap = h('div', { class: 'wrap' }, [
      controls,
      h('header', { class: 'paper-head' }, [
        h('p', { class: 'kicker', text: 'Prøve · ' + LEVELS[lv].navn + ' · ' + qs.length + ' oppgaver' + (withKey ? ' · FASIT' : '') }),
        h('h1', { text: 'Filmens virkemidler' }),
        withKey ? null : h('div', { class: 'paper-fields' }, [h('div', { text: 'Navn' }), h('div', { text: 'Klasse' }), h('div', { text: 'Dato' })]),
        h('p', { class: 'hint', text: withKey
          ? 'Fasitark. Poeng: flervalg og bilde 1 poeng; sant/usant, koble og sorter 2 poeng med delpoeng; kortsvar 0–4 etter sjekkliste.'
          : 'Kryss av ett svar i flervalgsoppgavene. Skriv tydelig. Poengene står ved hver oppgave.' })
      ])
    ]);

    var self = this;
    PARTS.forEach(function (part) {
      var pq = qs.filter(function (q) { return q.n >= part.from && q.n <= part.to; });
      if (!pq.length) return;
      var list = h('div', { class: 'qlist' });
      pq.forEach(function (q) { list.appendChild(self.paperQuestion(q, qs.length, withKey)); });
      wrap.appendChild(h('section', null, [
        h('div', { class: 'part-head' }, [h('p', { class: 'kicker', text: 'Del ' + (PARTS.indexOf(part) + 1) }), h('h2', { text: part.navn })]),
        list
      ]));
    });
    root.appendChild(wrap);
    loadImagesInto(wrap, qs, null);
  };

  App.prototype.paperQuestion = function (q, total, withKey) {
    var kids = [
      h('div', { class: 'q-head' }, [
        h('span', { class: 'q-num', text: 'OPPG. ' + pad2(q.n) }),
        h('span', { class: 'chip', text: temaLabel(q) }),
        h('span', { class: 'q-points', text: q.type === 'kortsvar' ? '0–4 p.' : q.points + ' p.' })
      ]),
      h('h3', { class: 'q-prompt' }, [q.prompt, q.quote ? h('span', { class: 'quote', text: q.quote }) : null])
    ];
    if (q.images) kids.push(h('div', { class: 'shots' + (q.images.length > 1 ? ' two' : '') }, q.images.map(function (im, i) { return figure(im, i, q.images.length); })));

    var box = function (on) { return h('span', { class: 'box', 'aria-hidden': 'true', text: on ? '✓' : '' }); };

    if (q.type === 'flervalg' || q.type === 'bilde') {
      kids.push(h('div', null, q.options.map(function (o, i) {
        var key = withKey && i === q.correct;
        return h('div', { class: 'paper-opt' + (key ? ' paper-key' : '') }, [box(key), h('span', { text: letter(i) + '  ' + o })]);
      })));
    } else if (q.type === 'sant-usant') {
      kids.push(h('div', { class: 'table-wrap' }, h('table', { class: 'paper-table' }, [
        h('thead', null, h('tr', null, [h('th', { text: 'Påstand' }), h('th', { text: 'Sant' }), h('th', { text: 'Usant' })])),
        h('tbody', null, q.items.map(function (it, i) {
          return h('tr', null, [
            h('td', { text: String.fromCharCode(97 + i) + ') ' + it.text }),
            h('td', null, box(withKey && it.answer)),
            h('td', null, box(withKey && !it.answer))
          ]);
        }))
      ])));
    } else if (q.type === 'koble') {
      kids.push(h('p', { class: 'hint', text: 'Skriv riktig bokstav på streken.' }));
      kids.push(h('div', { class: 'table-wrap' }, h('table', { class: 'paper-table' }, h('tbody', null, q.left.map(function (it, i) {
        return h('tr', null, [
          h('td', { text: it.text }),
          h('td', null, h('span', { class: 'paper-blank' + (withKey ? ' paper-key' : ''), text: withKey ? letter(q.key[i]) : ' ' })),
          h('td', { text: letter(i) + '  ' + q.right[i] })
        ]);
      })))));
    } else if (q.type === 'sorter') {
      kids.push(h('p', { class: 'hint', text: 'Skriv 1 ved det som kommer først, 2 ved det neste, osv.' }));
      kids.push(h('div', null, q.start.map(function (itemIdx) {
        return h('div', { class: 'paper-opt' + (withKey ? ' paper-key' : '') }, [
          h('span', { class: 'paper-blank', text: withKey ? String(itemIdx + 1) + (q.swap && q.swap.indexOf(itemIdx) >= 0 ? '*' : '') : ' ' }),
          h('span', { text: q.items[itemIdx] })
        ]);
      })));
      if (withKey && q.swap) kids.push(h('p', { class: 'hint', text: '* Disse to kan byttes om.' }));
    } else if (q.type === 'kortsvar') {
      if (withKey) {
        kids.push(h('div', { class: 'model' }, [h('h4', { text: 'Sjekkliste' }), h('ul', null, q.checklist.map(function (c) { return h('li', { text: c }); }))]));
        kids.push(h('div', { class: 'model' }, [h('h4', { text: 'Modellsvar' }), h('p', { text: q.model })]));
      } else {
        var lines = h('div', { class: 'lines', 'aria-hidden': 'true' });
        for (var i = 0; i < q.lines; i++) lines.appendChild(h('span'));
        kids.push(lines);
      }
    }
    if (withKey && q.type !== 'kortsvar') {
      kids.push(h('p', null, [h('strong', { text: 'Fasit: ' }), correctText(q), '. ', q.begr]));
    }
    return h('article', { class: 'q' }, kids);
  };

  /* ------------------------------------------------------------------
     Fasit til lærerveiledningen
     ------------------------------------------------------------------ */

  function renderFasit(host) {
    host.innerHTML = '';
    PARTS.forEach(function (part) {
      host.appendChild(h('h4', { class: 'fasit-part', text: part.navn + ' – oppgave ' + part.from + '–' + part.to + ' (nivå ' + LEVELS[part.level].short + ')' }));
      var list = h('div', { class: 'fasit-list' });
      QUESTIONS.filter(function (q) { return q.n >= part.from && q.n <= part.to; }).forEach(function (q) {
        var kids = [
          h('p', { class: 'fasit-meta' }, [h('span', { class: 'q-num', text: 'OPPG. ' + pad2(q.n) }), ' ', typeLabel(q) + ' · ' + temaLabel(q) + ' · ' + (q.type === 'kortsvar' ? '0–4 poeng' : q.points + ' poeng')]),
          h('p', { class: 'fasit-q' }, [q.prompt, q.quote ? ' ' + q.quote : ''])
        ];
        if (q.images) kids.push(h('p', { class: 'hint' }, q.images.map(function (im, i) {
          return (q.images.length > 1 ? (im.caption || 'Bilde ' + (i + 1)) + ': ' : 'Bilde: ') + '3D-bildet «' + im.shot + '». ' + (SHOT_DESC[im.shot] || '') + (i < q.images.length - 1 ? ' ' : '');
        }).join('')));
        if (q.type === 'kortsvar') {
          kids.push(h('p', null, h('strong', { text: 'Rubrikk (1 poeng per punkt):' })));
          kids.push(h('ol', { class: 'fasit-rubric' }, q.checklist.map(function (c) { return h('li', { text: c }); })));
          kids.push(h('p', null, [h('strong', { text: 'Modellsvar: ' }), q.model]));
        } else {
          kids.push(h('p', null, [h('strong', { text: 'Fasit: ' }), correctText(q) + '.']));
          kids.push(h('p', null, [h('strong', { text: 'Begrunnelse: ' }), q.begr]));
          if (q.type === 'sant-usant') kids.push(h('ul', null, q.items.map(function (it, i) { return h('li', { text: String.fromCharCode(97 + i) + ') ' + (it.answer ? 'Sant' : 'Usant') + ' – ' + it.why }); })));
          if (q.type === 'sorter' && q.swap) kids.push(h('p', { class: 'hint', text: 'Bytte av «' + q.items[q.swap[0]] + '» og «' + q.items[q.swap[1]] + '» gir full uttelling.' }));
        }
        list.appendChild(h('div', { class: 'fasit-item' }, kids));
      });
      host.appendChild(list);
    });
  }

  /* ------------------------------------------------------------------
     Eksport og oppstart
     ------------------------------------------------------------------ */

  window.Film.prove = {
    questions: QUESTIONS,
    levels: LEVELS,
    score: score,
    renderFasit: renderFasit
  };

  function boot() {
    var fasitHosts = document.querySelectorAll('[data-prove-fasit]');
    Array.prototype.forEach.call(fasitHosts, function (el) {
      try { renderFasit(el); } catch (e) { warn('fasit kunne ikke vises', e); }
    });
    var appEl = document.getElementById('prove-app');
    if (appEl) {
      try { new App(appEl).start(); }
      catch (e) {
        warn('prøven kunne ikke startes', e);
        appEl.innerHTML = '';
        appEl.appendChild(h('div', { class: 'wrap' }, h('p', { class: 'note-box', text: 'Prøven kunne ikke startes i denne nettleseren. Prøv Edge, Chrome eller Firefox, eller bruk papirversjonen fra læreren.' })));
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
