# PLAN – «Filmens virkemidler – en innføring i kameraføring»

Styrende dokument for fire parallelle byggeoppgaver: **shell**, **stage**, **editing**, **assessment**.
Agentene snakker ikke sammen. Alt som krysser en modulgrense står i §4 (teknisk kontrakt) og er bindende. Der planen sier «bør» kan agenten bruke skjønn; der den sier «må» eller oppgir id-er, signaturer og koordinater, skal det følges bokstavelig.

Rotmappe (heretter `ROT`): `C:\Users\benjae-nes\OneDrive - DGI Digirom\Dokumenter\Skole\Norsk\Film\presentasjon\`

## 0. Rammer som gjelder alle

1. **Ingen byggesteg, ingen nettverk.** Presentasjonen må virke ved dobbeltklikk på `index.html` (`file://`) i Edge/Chrome/Firefox på en skole-PC uten nett. Derfor: **ingen ES-moduler** (`type="module"` blokkeres på `file://`), ingen `fetch`, ingen CDN, ingen webfonter, ingen eksterne bilder. Kun klassiske `<script defer>` og ett globalt navnerom `window.Film`.
2. **Three.js r170 ligger ferdig** som klassisk skript: `vendor/three.global.js` (setter `window.THREE`; verifisert). Den er generert fra `vendor/three.module.min.js` med `vendor/make-three-global.js`. Ingen agent endrer `vendor/`. Det finnes ingen addons (ingen OrbitControls, EffectComposer osv.) – det som trengs skrives selv.
3. **Språk:** norsk bokmål i all synlig tekst, `<html lang="nb">`. Fagtermer på norsk med engelsk term i parentes første gang.
4. **Ingen opphavsrettsbeskyttede stillbilder eller klipp.** Filmeksempler er tekstreferanser (film, år, regissør, omtrentlig sted, hva man ser etter). Alle bilder i presentasjonen er egne 3D-rendringer.
5. **Tidspunkt i filmeksempler er omtrentlige** og skal alltid skrives med «ca.» eller som stedsangivelse («sluttscenen»). Lærerveiledningen ber læreren kontrollere før visning. Ingen agent skal «presisere» tidspunkt på egen hånd.
6. **Eierskap er eksklusivt.** En agent skriver bare til filene den eier (§4.1). Trenger du noe fra en annen modul, bruk kontrakten og funksjonsdeteksjon – ikke lag en egen kopi av filen. Test mot private stubber i egen midlertidig mappe, ikke i `ROT`.
7. **Alt skal tåle at naboene mangler.** Hver modul sjekker `window.Film && Film.x` før bruk og degraderer pent (§4.12).

---

## 1. Pedagogisk oppbygging

### 1.1 Målgruppe og nivådeling

Basis er norsk på ungdomstrinnet (8.–10.). Samme presentasjon skal fungere på vgs (norsk, medier og kommunikasjon) og som første leksjon i et videokurs i høyere utdanning. Det løses slik:

- Hvert lysbilde er merket `kjerne` eller `fordypning`. **Kjerneløpet** (ca. 80–90 min med pausene, ca. 85 i tidsplanen) er ungdomsskoleversjonen, gjerne delt på to økter à 45 min. **Fullt løp** (ca. 110–120 min, ca. 115 i tidsplanen) inkluderer fordypningslysbildene. Tallene er de samme som i `maal`-notatet og i lærerveiledningen §3. Tast `D` slår fordypning av/på; `?niva=kjerne` starter uten.
- Hvert lysbilde har en utdypende referansetekst og eventuelt en «Fordypning»-boks (tekniske detaljer, engelske termer, brennvidder) som bare vises i referansemodus. Der henter vgs/MK og høyere utdanning sitt stoff.
- Prøven har tre nivåer (§4.10), og lærerveiledningen beskriver tilpasning for de tre målgruppene.

### 1.2 Læringsmål (står på lysbildet `maal`)

Etter økta skal eleven kunne:

1. **gjenkjenne og navngi** de vanligste utsnittene, kameravinklene og kamerabevegelsene,
2. **forklare** hvordan komposisjon og lyssetting styrer blikket og skaper stemning,
3. **beskrive** hvordan klipping setter bilder sammen til mening, tempo og spenning,
4. **bruke fagspråk** til å forklare hvilken virkning et valg har i en konkret scene,
5. **planlegge** en kort scene med bevisste valg (praktisk oppfølging).

Kobling til norskfaget (LK20): arbeidet støtter kompetansemål om å bruke fagspråk i samtale om tekster, å tolke og sammenligne sammensatte tekster, og å lage egne sammensatte tekster. Formuler koblingen slik (parafrase) – **ikke** siter kompetansemål ordrett med anførselstegn uten at ordlyden er kontrollert mot udir.no.

Gjennomgangstanken som gjentas i hver del: **Virkemiddel → valg → virkning.** Tre faste spørsmål: *Hva ser jeg? Hvilket valg er tatt? Hvilken virkning har det?*

### 1.3 Deler, tid og pauser

| # | Del | Lysbilder (id-prefiks) | Kjerne | Fullt | Kommentar |
|---|---|---|---|---|---|
| 0 | Åpning | `tittel`, `hook-…`, `maal`, `valg-…`, `slik-leser-du` | 5 | 6 | Aktiverer forkunnskap, etablerer «valg skaper mening» og lærer elevene å lese 3D-visningen |
| 1 | Utsnitt | `utsnitt-*` | 7 | 9 | Én sammenhengende kjøring inn mot Ada |
| 2 | Vinkler | `vinkel-*` | 7 | 9 | Kameraet flyr rundt samme figur |
| P1 | **Pause 1 – minikviss** | `pause-1-kviss` | 5 | 5 | Gjenkjenning: fire 3D-bilder uten etikett, svar på minitavle/håndsopprekning, så fasit |
| 3 | Kamerabevegelse | `bev-*` | 8 | 11 | Bevegelsene spilles i sløyfe |
| P2 | **Pause 2 – tenk-par-del** | `pause-2-tenk-par-del` | 6 | 6 | Anvendelse: planlegg én innstilling. Tidtaker 1 + 2 + 2 min |
| 4 | Komposisjon | `komp-*` | 7 | 11 | Overlegg (rutenett, blikkrom, linjer) |
| 5 | Lys | `lys-*` | 7 | 11 | Lampene slås på én og én |
| P3 | **Pause 3 – fra hukommelsen + regissørstolen** | `pause-3-hukommelsen`, `pause-3-regissor` | 6 | 7 | Fri gjenkalling uten støtte (skjermen viser ingen hint), så anvendelse i plenum |
| – | Beinstrekk | `strekk` (fordypning) | – | 3 | Bare i fullt løp (ca. 115 min) |
| 6 | Klipping | `klipp-*` | 16 | 24 | Her ER klippene poenget |
| P4 | **Pause 4 – finn feilen** | `pause-4-finn-feilen` | 5 | 5 | Ligger midt i del 6. Tre umerkede sekvenser: riktig, aksebrudd eller blikkfeil? |
| 7 | Oppsummering | `opps-*`, `pause-5-exit`, `ordliste`, `kilder` | 6 | 8 | Virkemiddel→virkning-tabell, skrivehjelp, **Pause 5: utgangsbillett «Til en som var borte»**, prøve og praktisk oppgave |
| | **Sum** | | **ca. 85** | **ca. 115** | |

Minuttene i tabellen er de samme som i lærerveiledningen §3 (der er klippingen delt i to rader). Pausene er spredt med 10–20 minutters mellomrom og har ulik form: gjenkjenning (P1), tenk-par-del (P2), fri gjenkalling med begrepsliste og arkbytte (P3a), anvendelse/forutsigelse (P3b), feilsøking (P4), og en utgangsbillett der eleven forklarer timen for en som var borte (P5). I tillegg åpner hver del fra og med del 1 med et kort **tilbakeblikk-spørsmål** i talenotatet. Formuleringen varierer fra notat til notat, men formålet er det samme: lavterskel hentingsøving uten eget lysbilde.

Prinsipper bak pausene (stå kort i lærerveiledningen): hentingsøving virker best når eleven må produsere svaret før fasit vises; derfor skjuler pauselysbildene alltid fasit bak et trinn, og `pause-3-hukommelsen` viser bevisst ingen stikkord.

---

## 2. Lysbildeliste

### 2.1 Leseveiledning

Hver oppføring: **`id`** · type · nivå (K = kjerne, F = fordypning, R = bare referansemodus) · `data-shot` / `data-edit`.

- **På lysbildet** = det eneste som vises i presentasjonsmodus (maks tre korte punkter). Merk: lysbildetekstene i `index.html` er senere bearbeidet og gjelder foran stikkordene her. 3D-lysbildene har med vilje ulik form: noen viser bare bildet og overskriften, noen én setning (`<p class="line">`), noen punkter med eller uten «Virkning». Når lysbildet har lite tekst, står alt innholdet i referanseteksten, så oppslagsmodus er komplett. **Referanse** = `.ref`-teksten (referansemodus). **Film** = `.film-ex`. **Notat** = `.notes`. **Fordypning** = `<details class="fordypning">` inne i `.ref`.
- Trinn skrives «Trinn 1 → shot `x`». Trinn 0 er lysbildets egen `data-shot`.
- **3D-notasjon:** `K [x,y,z] → [x,y,z] · 50 mm` = kameraposisjon → siktepunkt · brennvidde. Meter, Y opp. Koordinatsystem og verden står i §4.5. **Standardverdier når ikke annet står:** Ada står i `H` = `[0,0,0]`, `rotY 0` (vendt mot +Z), ser i kamera, nøytral; Bo sitter ved kafébordet (`[-5.2,0,2]`, `rotY -90`); lys `dag`; visning `split`; rigg `stativ`; roll 0; overgang automatisk (§4.7); alle overlegg av.
- Kameratallene er regnet ut for sensorbredde 36 mm i 16:9 (synlig høyde ved avstand *d*: `d × 20,25 / f`). Stage-agenten kan finjustere tall med inntil ±15 % for å treffe **innrammingskravet** som står i hver oppføring – innrammingskravet er det bindende.
- Utsnittstermene følger norsk skolebruk: ultratotal – total – halvtotal – halvnær – nær – ultranær.

### 2.2 Del 0 – Åpning

**`tittel`** · tittel · K
- Overskrift: Filmens virkemidler. Undertittel: En innføring i kameraføring.
- På lysbildet: tittel, undertittel, liten linje «Piltaster for å bla · R for oppslagsmodus · ? for hjelp».
- Referanse: Kort om hva presentasjonen dekker og hvordan oppslagsmodus brukes.
- Notat: Still åpningsspørsmålet før du blar: «Tenk på en filmscene du husker godt. Hvorfor husker du akkurat den?» 30 sek, to–tre svar. Pek på at de nesten alltid beskriver noe kameraet, lyset eller klippingen gjorde.

**`hook-samme-person`** · 3d · K · shot `hook-liten`
- Overskrift: Samme person, to bilder
- På lysbildet: «Hva har endret seg?» (ingen fasit på lysbildet).
- Trinn 1 → shot `hook-mektig`. Trinn 2 → viser teksten «Personen er den samme. Valgene er nye.»
- Referanse: Samme figur virker liten og ensom i det ene bildet og mektig i det andre. Det eneste som er endret er hvor kameraet står, hvor nært det er og hvilket objektiv som brukes. Det er dette som menes med filmens virkemidler.
- Notat: Ikke forklar ennå. La elevene beskrive forskjellen med egne ord («hun ser liten ut», «hun ser skummel ut»). Skriv ordene deres på tavla – de kommer tilbake som fagbegreper.
- 3D `hook-liten`: K [0,9,16] → [0,0.8,0] · 24 mm. Visning `camera`. Innramming: Ada bitteliten midt på en tom plass, sett ovenfra.
- 3D `hook-mektig`: K [0.6,0.35,2.2] → [0,1.45,0] · 24 mm. Visning `camera`. Ada `mood: 'sint'`. Innramming: Ada ruver, sett nedenfra, himmel bak. Overgang 3,0 s (kameraet stuper ned og inn – første gang elevene ser at det ikke klippes).

**`maal`** · tekst · K
- Overskrift: Dette skal du kunne
- På lysbildet: de fem læringsmålene fra §1.2 i kortform (gjenkjenne · forklare · beskrive · bruke fagspråk · planlegge).
- Referanse: Læringsmålene i full form + avsnittet om kobling til norskfaget.
- Notat: Si at økta har fem stopp der de selv må jobbe, og at det kommer en prøve til slutt.

**`valg-skaper-mening`** · tekst · K
- Overskrift: Alt du ser, er valgt
- På lysbildet: «Virkemiddel → valg → virkning» som tre bokser med piler, og de tre spørsmålene: Hva ser jeg? Hvilket valg er tatt? Hvilken virkning har det?
- Referanse: I en film er ingenting tilfeldig. Noen har bestemt hvor kameraet står, hva som er med i bildet, hvor lyset kommer fra og når det klippes. Når vi analyserer film, nøyer vi oss ikke med å navngi virkemiddelet – vi forklarer hva valget gjør med oss som ser. Ingen virkemidler har én fast betydning: froskeperspektiv gjør ofte en person mektig, men kan også gjøre et barn til helt. Sammenhengen avgjør.
- Notat: Dette er hovedpoenget for norskfaget. «Nærbilde» alene gir ingen uttelling i en analyse; «nærbildet lar oss se at hun nøler» gjør det.
- Fordypning: Begrepene denotasjon (hva vi ser) og konnotasjon (hva det får oss til å tenke på) for vgs/MK.

**`slik-leser-du`** · 3d · K · shot `intro-oversikt`
- Overskrift: Slik leser du visningen
- På lysbildet: «Oversikt: hvor kameraet står» · «Kamerabilde: det publikum ser».
- Trinn 1 → shot `intro-delt`.
- Referanse: Til høyre ser du scenen på to måter. Oversikten viser kameraet utenfra, med en gjennomsiktig pyramide som viser synsfeltet. Kamerabildet viser det som faktisk havner på lerretet. Figurene heter Ada (oransje) og Bo (blå). I oppslagsmodus kan du dra i oversikten og bytte visning selv.
- Notat: Pek fysisk på pyramiden og på rammen. Si: «Fra nå av klipper vi ikke. Kameraet flytter seg, og dere ser hele veien.»
- 3D `intro-oversikt`: K [0,1.5,6] → [0,1.2,0] · 35 mm. Visning `overview`. Etiketter i oversikten: «Kamera», «Synsfelt», «Ada», «Bo».
- 3D `intro-delt`: samme kamera, visning `split`.

### 2.3 Del 1 – Utsnitt (én sammenhengende kjøring inn)

Felles for delen: kameraet står rett foran Ada og kjører innover. Rigg `dolly` (skinner synlige i oversikten langs Z). Overlegg `readout: true` (brennvidde og avstand).

**`utsnitt-ultratotal`** · 3d · K · shot `utsnitt-ultratotal`
- Overskrift: Ultratotal
- På lysbildet: «Stedet er hovedpersonen» · «Mennesket blir lite» · Effekt: oversikt, ensomhet, storslått.
- Referanse: Ultratotalen (extreme long shot) viser et helt landskap eller en by. Mennesker er små eller ikke synlige. Brukes ofte som etableringsbilde (establishing shot): det første bildet i en scene, som forteller hvor og når vi er.
- Film: *Lawrence of Arabia* (1962, David Lean) – ørkenscenene i første del, der en rytter vokser fram fra en prikk i horisonten. *Bølgen* (2015, Roar Uthaug) – åpningsbildene av Geirangerfjorden. Se etter: hvor lite mennesket er i forhold til naturen.
- Notat: Spør: «Hva vet vi om Ada nå?» (nesten ingenting – bare hvor hun er).
- 3D: K [0,5,30] → [0,3,0] · 24 mm. Innramming: hele plassen, fasaden og alléen synlig; Ada under 1/10 av bildehøyden.

**`utsnitt-total`** · 3d · K · shot `utsnitt-total`
- Overskrift: Total
- På lysbildet: «Hele personen + omgivelsene» · Effekt: viser hva som skjer og hvor.
- Referanse: Totalbildet (long shot) viser hele mennesket fra topp til tå og en god del av omgivelsene. Vi ser kroppsspråk og handling, men ikke ansiktsuttrykk i detalj.
- Film: *Trolljegeren* (2010, André Øvredal) – trollene vises i total mot fjell og skog, slik at størrelsen kommer fram. Se etter: hvordan omgivelsene brukes som målestokk.
- Notat: Tilbakeblikk: «Hva kalte vi det aller første bildet i en scene?» (etableringsbilde).
- 3D: K [0,1.4,7.5] → [0,1.0,0] · 35 mm. Innramming: Ada hel, ca. 40 % av bildehøyden.

**`utsnitt-halvtotal`** · 3d · K · shot `utsnitt-halvtotal`
- Overskrift: Halvtotal
- På lysbildet: «Fra knærne og opp» · Effekt: kroppsspråk og ansikt samtidig.
- Referanse: Halvtotalen (medium long shot) kutter omtrent ved knærne. Den kalles også «amerikansk utsnitt» fordi westernfilmene trengte å vise både ansiktet og revolveren på hofta.
- Film: *Den gode, den onde og den grusomme* (1966, Sergio Leone) – trielen på kirkegården mot slutten begynner i total og halvtotal før den strammes inn. Se etter: hendene ved hoftene.
- Notat: Denne scenen kommer igjen på nær og ultranær – si fra at de skal følge med.
- 3D: K [0,1.2,3.46] → [0,1.15,0] · 50 mm. Innramming: nedre bildekant ved knærne (y ≈ 0,45), litt luft over hodet.

**`utsnitt-halvnaer`** · 3d · K · shot `utsnitt-halvnaer`
- Overskrift: Halvnær
- På lysbildet: «Fra livet og opp» · Effekt: samtalebildet – vi er «med».
- Referanse: Halvnært (medium shot) viser personen fra midjen og opp. Det er det vanligste utsnittet i samtaler, nyheter og intervjuer, fordi det ligner avstanden vi har til folk vi snakker med.
- Notat: Be elevene holde hendene som en ramme rundt sidemannen i halvnært.
- 3D: K [0,1.4,2.2] → [0,1.4,0] · 50 mm. Innramming: nedre kant ved midjen (y ≈ 0,95).

**`utsnitt-naer`** · 3d · K · shot `utsnitt-naer`
- Overskrift: Nærbilde
- På lysbildet: «Hode og skuldre» · Effekt: følelser, nærhet, innlevelse.
- Referanse: Nærbildet (close-up) fyller bildet med ansiktet. Vi leser små uttrykk og kommer tett på følelsene. Mange nærbilder etter hverandre gjør en scene intens.
- Film: *Jeanne d'Arcs lidelse og død* (1928, Carl Th. Dreyer) – nesten hele filmen fortelles i nærbilder av ansikter. *Skam* (NRK, 2015–2017) bruker nærbildet mye for å holde oss inne i hovedpersonens opplevelse.
- Notat: Ada `mood` skifter til `'trist'` idet kameraet er framme – spør «Kunne dere sett dette i totalbildet?»
- 3D: K [0,1.56,2.2] → [0,1.56,0] · 85 mm. Ada `mood: 'trist'`. Innramming: fra brystet/skuldrene til rett over hodet.

**`utsnitt-ultranaer`** · 3d · K · shot `utsnitt-ultranaer`
- Overskrift: Ultranær
- På lysbildet: «Én detalj fyller bildet» · Effekt: intensitet – «se på akkurat dette».
- Referanse: Ultranært (extreme close-up) viser en detalj: øyne, en hånd, en nøkkel. Regissøren tvinger blikket vårt mot noe som er viktig. Brukes også på gjenstander – da kalles det ofte detaljbilde.
- Film: *Den gode, den onde og den grusomme* – samme triel: klippene går til slutt mellom ultranære bilder av øynene. Se etter: hvordan spenningen øker når utsnittet strammes.
- Notat: Oppsummer Leone-scenen: total → halvtotal → nær → ultranær i én scene.
- 3D: K [0,1.58,0.75] → [0,1.58,0.1] · 100 mm. Innramming: bare øynene og neseroten.

**`utsnitt-oppsummert`** · 3d · K · shot `utsnitt-stige`
- Overskrift: Fra ultratotal til ultranær
- På lysbildet: de seks navnene på rekke, fra videst til tettest; underlinje «Jo nærmere, jo mer følelse. Jo lenger unna, jo mer oversikt.»
- Referanse: Tabell med utsnitt, hva som vises, typisk virkning, engelsk term. Merk at grensene er flytende og at lærebøker bruker litt ulike navn (helfigur ≈ total, amerikansk ≈ halvtotal).
- Notat: Kameraet trekker seg ut igjen i én bevegelse. Pek på rammene i bildet.
- 3D: K [0,1.4,7.5] → [0,1.0,0] · 35 mm (som total). Ada `mood: 'noytral'`. Overlegg `frames`: fire rektangler i 16:9 i Adas plan, merket Halvtotal (senter y 1,15, høyde 1,40), Halvnær (1,40 / 0,90), Nær (1,56 / 0,52), Ultranær (1,58 / 0,13). Overgang 3,5 s.

### 2.4 Del 2 – Vinkler

Felles: omtrent samme avstand i alle bilder, slik at bare vinkelen endres. Overlegg `angleArc: true` (bue i oversikten som viser kameraets helning mot horisonten) og `horizon: true` (tynn horisontlinje i kamerabildet).

**`vinkel-normal`** · 3d · K · shot `vinkel-normal`
- Overskrift: Normalperspektiv
- På lysbildet: «Kameraet i øyehøyde» · Effekt: likeverd, nøytralt.
- Referanse: I normalperspektiv (eye level) står kameraet i samme høyde som øynene til den som filmes. Vi møter personen som en likemann. Det er utgangspunktet alle andre vinkler måles mot.
- Film: *E.T.* (1982, Steven Spielberg) – store deler av filmen er filmet i barnas øyehøyde; av de voksne ser vi lenge bare kroppen fra livet og ned, med moren som unntak.
- Notat: Tilbakeblikk: «Hva het utsnittet fra knærne og opp?»
- 3D: K [0,1.55,4] → [0,1.3,0] · 35 mm.

**`vinkel-fugl`** · 3d · K · shot `vinkel-fugl`
- Overskrift: Fugleperspektiv
- På lysbildet: «Kameraet ser ned» · Effekt: liten, sårbar, underlegen.
- Referanse: I fugleperspektiv (high angle) ser kameraet ned på personen. Hun virker mindre og svakere. Vinkelen kan også gi oversikt over en situasjon.
- Film: *Frihetens regn* (The Shawshank Redemption, 1994, Frank Darabont) – Andy i regnet etter flukten (ca. 2:00), filmet rett ovenfra mens kameraet løfter seg. Se etter: her betyr vinkelen frihet, ikke svakhet – sammenhengen avgjør.
- Notat: Dette er en god anledning til å gjenta at virkemidler ikke har fast betydning.
- 3D: K [0,4.2,3.6] → [0,1.0,0] · 35 mm. Ada ser opp i kamera, `mood: 'redd'`.

**`vinkel-frosk`** · 3d · K · shot `vinkel-frosk`
- Overskrift: Froskeperspektiv
- På lysbildet: «Kameraet ser opp» · Effekt: mektig, truende, heroisk.
- Referanse: I froskeperspektiv (low angle) ser kameraet opp. Personen ruver i bildet og virker sterk, farlig eller beundringsverdig.
- Film: *Citizen Kane* (1941, Orson Welles) – filmen er kjent for kamera helt nede ved gulvet, slik at takene synes og Kane ruver. Se etter: scenen etter valgnederlaget, omtrent midtveis.
- Notat: Minn om åpningen: det andre bildet av Ada var froskeperspektiv med vidvinkel.
- 3D: K [0,0.3,3.2] → [0,1.3,0] · 28 mm. Ada `mood: 'sint'`, ser ned i kamera.

**`vinkel-overhead`** · 3d · F · shot `vinkel-overhead`
- Overskrift: Rett ovenfra
- På lysbildet: «Kameraet rett over» · Effekt: avstand, mønster, skjebne.
- Referanse: Når kameraet ser loddrett ned (overhead, også kalt gudeperspektiv), blir mennesker til figurer i et mønster. Vi ser det ingen i scenen kan se.
- Film: *Psycho* (1960, Alfred Hitchcock) – trappescenen med detektiven (ca. 1:15–1:20) filmes rett ovenfra, blant annet for å skjule hvem angriperen er.
- Notat: Dronebilder har gjort denne vinkelen vanlig – spør hvor de har sett den.
- 3D: K [0,9,0.2] → [0,0,0] · 35 mm. Bildets «opp» er −Z.

**`vinkel-skraa`** · 3d · K · shot `vinkel-skraa`
- Overskrift: Skråstilt kamera
- På lysbildet: «Horisonten heller» · Effekt: uro – noe er galt.
- Referanse: Når kameraet vippes sidelengs (Dutch angle), står ikke verden rett lenger. Det signaliserer ubalanse, forvirring eller fare.
- Film: *Den tredje mann* (1949, Carol Reed) – store deler av filmen er filmet med skjev horisont i etterkrigstidens Wien.
- Notat: Be elevene legge hodet på skakke – det er det kameraet gjør.
- 3D: K [0.5,1.3,3.2] → [0,1.3,0] · 35 mm · roll 22°.

**`vinkel-ots`** · 3d · K · shot `vinkel-ots`
- Overskrift: Over skulderen
- På lysbildet: «Vi ser forbi én person, på en annen» · Effekt: vi er med i samtalen.
- Referanse: I et over-skulderen-bilde (over the shoulder, OTS) er skulderen og bakhodet til én person i forgrunnen. Det binder to personer sammen i samme bilde og plasserer oss rett ved siden av den som lytter.
- Film: *Heat* (1995, Michael Mann) – kafescenen mellom de to hovedpersonene (ca. 1:25–1:30) er nesten bare over-skulderen-bilder.
- Notat: Dette bildet kommer tilbake i klippedelen (skudd–motskudd).
- 3D: Bo går til [0,0,2.4], `rotY 180` (vendt mot Ada), ser på Ada. K [0.45,1.75,3.3] → [0,1.5,0] · 50 mm. Innramming: Bos skulder og bakhode uskarpt i venstre bildekant, Ada i høyre halvdel.

**`vinkel-pov`** · 3d · K · shot `vinkel-pov`
- Overskrift: Subjektivt kamera
- På lysbildet: «Kameraet ER personen» · Effekt: vi ser med hennes øyne.
- Referanse: Subjektivt kamera (point of view, POV) viser nøyaktig det en person ser. Vi blir satt inn i hodet på personen – ofte brukt i skrekk, action og spill.
- Film: *Trolljegeren* (2010) – hele filmen er filmet som om studentene selv holder kameraet. *Haisommer* (Jaws, 1975, Steven Spielberg) – åpningen sett fra haiens synsvinkel.
- Notat: Spør: «Hvem er vi nå?» (Bo.) Koble til jeg-forteller i litteraturen – synsvinkel finnes i film også.
- 3D: Bo står som over, `hideInCamera: true`. K [0,1.72,2.3] → [0,1.55,0] · 35 mm · rigg `hand` · `handheld 0.4`. Ada ser i kamera.

### 2.5 Pause 1

**`pause-1-kviss`** · pause · K · shot `quiz-a` · ingen tidtaker
- Overskrift: Hva ser du?
- På lysbildet: «Skriv utsnitt og vinkel for hvert bilde. Ikke si noe høyt.» Fire trinnpar: bilde uten etikett → fasit.
- Trinn: 0 = `quiz-a` · 1 = fasit a («Halvnær, normalperspektiv») · 2 = `quiz-b` · 3 = fasit b («Total, froskeperspektiv») · 4 = `quiz-c` · 5 = fasit c («Ultranær/detalj, normalperspektiv») · 6 = `quiz-d` · 7 = fasit d («Total, fugleperspektiv»).
- Referanse: De fire bildene med fasit og én setning om virkningen av hvert.
- Notat: Minitavler eller papir. Vent til alle har skrevet før du viser fasit. Still oppfølgingsspørsmålet «Hvordan virker personen her?» til én elev per bilde.
- 3D: Quiz-shottene har `label: null` og visning `camera`; se §4.6.4.

### 2.6 Del 3 – Kamerabevegelse

Felles: hver shot har en `move` som spilles automatisk etter ankomst og kan spilles på nytt (tast `M`). Oversikten viser bevegelsesbanen som stiplet linje (`overlay.path: true`).

**`bev-panorering`** · 3d · K · shot `bev-panorering` (slått sammen med det tidligere lysbildet `bev-tilt`; gamle lenker til `#bev-tilt` sendes hit av deck.js)
- Overskrift: Panorering og tilt
- På lysbildet: «Panorering: kameraet svinger sidelengs» · trinn 1 «Tilt: kameraet vipper opp eller ned» · «Kameraet blir stående på samme sted.»
- Trinn 1 → shot `bev-tilt`.
- Referanse: Begge dreier kameraet fra samme sted; retningen skiller dem. Ved panorering (pan) dreier kameraet mot høyre eller venstre, som når du snur hodet. En svært rask panorering kalles sveip (whip pan). Ved tilt vipper kameraet opp eller ned, som når du nikker. En langsom tilt fra føttene til ansiktet er en klassisk måte å presentere en person på.
- Film: *The Grand Budapest Hotel* (2014, Wes Anderson) – raske 90-graders sveip mellom personer i stedet for klipp. *Jurassic Park* (1993, Steven Spielberg) – første møte med dinosaurene (ca. 0:20): kameraet vipper opp og opp for å vise hvor store de er.
- Notat: Tilbakeblikk (froskeperspektiv). La elevene panorere med hodet, og nikke på trinn 1.
- 3D `bev-panorering`: K fast i [0,1.5,7], 35 mm. `move` 6 s, `pingpong`: Ada går fra [-4,0,0] til [4,0,0] (`rotY 90`, `pose: 'gaa'`); siktepunktet følger Ada i y 1,2. `bev-tilt`: K fast i [0,1.5,5], 50 mm. `move` 4 s, `pingpong`: siktepunkt fra [0,0.2,0] til [0,1.6,0].

**`bev-kjoring`** · 3d · K · shot `bev-kjoring`
- Overskrift: Kjøring
- På lysbildet: «Hele kameraet flytter seg – inn eller ut» · Effekt: vi dras inn i øyeblikket.
- Referanse: Ved kjøring (dolly, tracking in/out) flyttes hele kameraet, tradisjonelt på en vogn på skinner. En langsom kjøring inn mot et ansikt forteller at noe viktig går opp for personen.
- Film: *Jurassic Park* – samme scene: kameraet kjører inn mot ansiktene til forskerne før vi får se hva de ser.
- 3D: rigg `dolly`, skinner langs Z. 35 mm. `move` 5 s, `pingpong`: K fra [0,1.5,7] til [0,1.55,2.0], siktepunkt [0,1.5,0].

**`bev-folge`** · 3d · K · shot `bev-folge`
- Overskrift: Følgekjøring
- På lysbildet: «Kameraet beveger seg sammen med personen» · Effekt: vi er med på reisen.
- Referanse: I en følgekjøring (tracking shot) flytter kameraet seg i samme fart som den som filmes – ved siden av, foran eller bak. Med stabilisert kamera (Steadicam, gimbal) kan det følge personer gjennom trapper og korridorer.
- Film: *Ondskapens hotell* (The Shining, 1980, Stanley Kubrick) – kameraet følger Danny på trehjulssykkelen gjennom korridorene (første gang ca. 0:35). *1917* (2019, Sam Mendes) – hele filmen er laget for å se ut som én lang følgekjøring.
- 3D: rigg `dolly`, skinner langs X i z 4,5. 35 mm. `move` 6 s, `pingpong`: Ada går [-5,0,0] → [5,0,0]; K [-5,1.4,4.5] → [5,1.4,4.5]; siktepunkt følger Ada (y 1,2).

**`bev-kran`** · 3d · F · shot `bev-kran`
- Overskrift: Kran og drone
- På lysbildet: «Kameraet løfter seg» · Effekt: fra det nære til det store bildet.
- Referanse: Med kran, jibb eller drone kan kameraet stige eller synke. Et løft bort fra en person er en vanlig måte å avslutte en scene eller en film på.
- Film: *Tatt av vinden* (1939, Victor Fleming) – kameraet løfter seg over de sårede på stasjonen i Atlanta. *Kon-Tiki* (2012, Joachim Rønning og Espen Sandberg) – kameraet stiger fra flåten og helt ut i verdensrommet.
- 3D: rigg `kran`. 28 mm. `move` 6 s, `pingpong`: K fra [0,1.2,3.5] til [0,8,9], siktepunkt [0,1.2,0].

**`bev-haandholdt`** · 3d · K · shot `bev-stativ`
- Overskrift: Håndholdt
- På lysbildet: «Stativ: rolig og kontrollert» · «Håndholdt: urolig og nært».
- Trinn 1 → shot `bev-haandholdt`.
- Referanse: Et håndholdt kamera rister og puster litt. Det gir en dokumentarisk følelse av å være til stede. Stativ gir ro og kontroll.
- Film: *Festen* (1998, Thomas Vinterberg) – dansk Dogme-film, håndholdt hele veien. *Trolljegeren* – «funnet opptak».
- Fordypning: *Utøya 22. juli* (2018, Erik Poppe) er filmet håndholdt i én lang tagning. Sterkt innhold – vurder klassen før du viser utdrag.
- 3D `bev-stativ`: K [0.3,1.55,2.6] → [0,1.5,0] · 35 mm · rigg `stativ` · `handheld 0`. `bev-haandholdt`: samme, rigg `hand`, `handheld 1`.

**`bev-zoom-vs-kjoring`** · 3d · K · shot `bev-zoom`
- Overskrift: Zoom eller kjøring?
- På lysbildet: «Zoom: kameraet står stille, objektivet forstørrer» · «Kjøring: kameraet flytter seg, bakgrunnen forskyver seg».
- Trinn 1 → shot `bev-kjoring-sml`.
- Referanse: Zoom endrer brennvidden: bildet forstørres, men perspektivet er det samme – det ser flatt ut. Kjøring flytter kameraet: ting nær oss glir fortere forbi enn ting langt unna, og vi opplever at vi beveger oss inn i rommet.
- Film: Sammenlign en langsom zoom i *Barry Lyndon* (1975, Stanley Kubrick) med kjøringene i *Jurassic Park*.
- Notat: Be elevene se på lykta og fasaden bak Ada, ikke på Ada. I zoomen vokser alt likt. I kjøringen vokser Ada mye mer enn bakgrunnen.
- 3D `bev-zoom`: K fast [0,1.5,7] → [0,1.4,0]; `move` 4 s `pingpong`: brennvidde 24 → 85 mm. `bev-kjoring-sml`: brennvidde fast 24 mm; `move` 4 s `pingpong`: K z 7 → 2. Overlegg `readout: true`.

**`bev-dollyzoom`** · 3d · F · shot `bev-dollyzoom`
- Overskrift: Dolly zoom
- På lysbildet: «Kjør inn og zoom ut samtidig» · Effekt: verden vrir seg – svimmelhet, sjokk.
- Referanse: Når kameraet kjører mot personen mens objektivet zoomer ut like mye, holder personen samme størrelse, men bakgrunnen ser ut til å strekke seg eller klappe sammen. Kalles også Vertigo-effekten.
- Film: *Vertigo* (1958, Alfred Hitchcock) – trappene i klokketårnet. *Haisommer* (1975) – politisjefen på stranda (ca. 0:17).
- 3D: `move` 5 s `pingpong`, `dollyZoom: true`: K z 7 → 2,2, brennvidde regnes ut per bilde slik at Ada holder samme størrelse (76 → 24 mm). Siktepunkt [0,1.5,0].

### 2.7 Pause 2

**`pause-2-tenk-par-del`** · pause · K · shot `hvile` · tidtaker 60 + 120 + 120 s
- Overskrift: Tenk – par – del
- På lysbildet: Oppdrag: «En elev åpner en melding og får en dårlig nyhet. Du har ÉN innstilling. Velg utsnitt, vinkel og bevegelse – og begrunn.» Tre faser med hver sin tidtaker: Tenk alene (1 min) · Snakk med sidemannen (2 min) · Del i klassen (2 min).
- Referanse: Oppdraget, og tre eksempelsvar med begrunnelse (f.eks. «Langsom kjøring inn til nærbilde i normalperspektiv: vi kommer tettere på mens nyheten synker inn»).
- Notat: Insister på ordet «fordi». Godta alle valg som er begrunnet med virkning. La noen par fortelle, gjerne ett med et uvanlig valg.
- 3D `hvile`: rolig sirkling, se §4.6.4. Shell demper scenen (§4.4.3).

### 2.8 Del 4 – Komposisjon

**`komp-tredjedel`** · 3d · K · shot `komp-sentrert`
- Overskrift: Tredjedelsregelen
- På lysbildet: «Del bildet i ni ruter» · «Legg det viktige på linjene eller i kryssene».
- Trinn 1 → shot `komp-tredjedel`.
- Referanse: Tredjedelsregelen deler bildet med to vannrette og to loddrette linjer. Motiv som plasseres på linjene eller i krysningspunktene, gir et bilde som oppleves balansert og levende. Øynene legges ofte på den øverste linja.
- Notat: Tilbakeblikk: «Hva er forskjellen på zoom og kjøring?» Mobilkameraet har rutenettet innebygd – vis hvor det slås på.
- 3D `komp-sentrert`: Ada `rotY 60` (ser mot høyre i bildet), K [0,1.45,3.2] → [0,1.35,0] · 35 mm, overlegg `thirds: true`. `komp-tredjedel`: K [0.55,1.4,3.2] → [0.55,1.27,0]. Innramming: Adas øyne i øvre venstre krysningspunkt.

**`komp-blikkrom`** · 3d · K · shot `komp-blikkrom` (slått sammen med det tidligere fordypningslysbildet `komp-negativt-rom`, som dermed er blitt kjerne; gamle lenker til `#komp-negativt-rom` sendes hit av deck.js)
- Overskrift: Blikkrom og negativt rom
- På lysbildet: «Blikkrom: luft i den retningen hun ser» · trinn 1 «Uten luft virker hun stengt inne» · trinn 2 «Negativt rom: tomrommet blir selve poenget».
- Trinn 1 → shot `komp-blikkrom-trangt`. Trinn 2 → shot `komp-negativt-rom`.
- Referanse (negativt rom): Negativt rom er de tomme flatene i bildet. Jo mer tomrom, jo mindre og mer alene virker personen. Film: *Ida* (2013, Paweł Pawlikowski).
- Referanse: Blikkrom (lead room) er plassen foran ansiktet i blikkretningen. Hoderom (headroom) er lufta over hodet. Fjerner man blikkrommet, virker personen stengt inne eller presset.
- Film: *Kongens tale* (The King's Speech, 2010, Tom Hooper) – hovedpersonen plasseres ofte helt i kanten av bildet med «feil» luft, og det understreker hvor utilpass han er.
- Notat: Regelen brytes med vilje. Spør hva bruddet forteller.
- 3D `komp-blikkrom`: Ada `rotY 75`, halvnær. K [0.45,1.45,2.4] → [0.45,1.4,0] · 50 mm. Overlegg `lookroom: true`, `headroom: true`. Innramming: Ada på venstre tredjedel, åpent rom til høyre. `komp-blikkrom-trangt`: siktepunkt og K flyttes til x −0,45 slik at Ada står mot høyre bildekant og ser ut av bildet.

**`komp-symmetri`** · 3d · K · shot `komp-symmetri`
- Overskrift: Symmetri
- På lysbildet: «Motivet midt i bildet, likt på begge sider» · Effekt: orden, kontroll – eller uhygge.
- Referanse: Et symmetrisk bilde er speilet om midtlinja. Det kan virke ryddig og høytidelig, men også kunstig og urovekkende.
- Film: *The Grand Budapest Hotel* (2014, Wes Anderson) – nesten hvert bilde er symmetrisk. *Ondskapens hotell* (1980) – korridorene.
- 3D: Ada går til [0,0,-3]. K [0,1.5,9] → [0,1.5,-9] · 35 mm. Overlegg `centerline: true`. Innramming: fasaden med døra midt i bildet, Ada midt foran døra.

**`komp-linjer`** · 3d · K · shot `komp-linjer`
- Overskrift: Ledende linjer
- På lysbildet: «Linjer i bildet peker mot det viktige» · Effekt: styrer blikket, gir dybde.
- Referanse: Veier, gjerder, lyktestolper og korridorer danner linjer som øyet følger. Når linjene møtes ved motivet, blir det umulig å se et annet sted.
- Film: *Den tredje mann* (1949) – sluttbildet: en lang allé der en person kommer gående mot kamera.
- 3D: Ada går til [16,0,0], `rotY -90` (mot kamera). K [5,1.3,0] → [16,1.3,0] · 35 mm. Overlegg `lines: 'alle'` (linjer langs lyktrekkene som møtes ved Ada).

**`komp-dybde`** · 3d · K · shot `komp-dybde`
- Overskrift: Forgrunn, mellomgrunn, bakgrunn
- På lysbildet: «Tre lag gir dybde» · «Et flatt bilde har bare ett».
- Referanse: Et bilde kjennes dypt når det har noe nær kamera, noe i midten og noe langt bak. Forgrunnen kan også fortelle noe: den som står nærmest, virker størst og viktigst.
- Film: *Citizen Kane* (1941) – scenen der moren skriver under papirene (ca. 0:20): voksne i forgrunnen, gutten som leker i snøen sees gjennom vinduet helt bakerst.
- 3D: Ada i `H`. Bo står i [-2,0,-5] `rotY 20`. K [1.6,1.3,5.2] → [0,1.3,0] · 35 mm. Krukka (`krukke`, [0.8,0,3.6]) ligger i forgrunnen. Overlegg `depthLabels: true` (Forgrunn / Mellomgrunn / Bakgrunn ved krukke / Ada / Bo).

**`komp-ramme`** · 3d · F · shot `komp-ramme`
- Overskrift: Ramme i rammen
- På lysbildet: «En dør eller et vindu rammer inn motivet» · Effekt: fokus – eller innestengt.
- Referanse: Når motivet sees gjennom en døråpning, et vindu eller mellom to trær, får bildet en ekstra ramme. Det samler blikket og kan gi følelsen av å kikke på noen.
- Film: *Forfølgeren* (The Searchers, 1956, John Ford) – filmen åpner og slutter med et bilde ut gjennom en mørk døråpning.
- 3D: Ada går til [0,0,-4], `rotY 180` (vendt mot døra). K [0,1.5,-11.5] → [0,1.4,-4] · 35 mm (kameraet står inne i det mørke rommet). Innramming: mørk dørkarm rundt hele bildet, Ada lys i åpningen.

*(Shot `komp-negativt-rom`, brukt på trinn 2 i `komp-blikkrom`:)* Ada i `H`, `rotY 0`. K [-2.5,1.2,7] → [-2.5,2.6,0] · 35 mm. Innramming: Ada liten i nedre høyre hjørne, resten himmel og vegg.

**`komp-dybdeskarphet`** · 3d · K · shot `komp-dof-dyp`
- Overskrift: Dybdeskarphet
- På lysbildet: «Skarpt der du skal se» · «Uskarpt er også et valg».
- Trinn 1 → shot `komp-dof-grunn`. Trinn 2 → shot `komp-dof-skift`.
- Referanse: Dybdeskarphet er hvor mye av bildet som er skarpt. Liten dybdeskarphet skiller personen fra bakgrunnen. Når fokus flyttes fra én person til en annen under opptak, kalles det fokusskift (rack focus) – en måte å styre blikket på uten å klippe.
- Film: *Skam* (NRK) – ansikter i skarp fokus mot utflytende bakgrunn. *Citizen Kane* gjør det motsatte: alt er skarpt (dypfokus).
- Fordypning: Stor blenderåpning (lavt f-tall), lang brennvidde og kort avstand gir mindre dybdeskarphet.
- 3D: Ada i `H`, Bo står i [-1,0,-4] `rotY 0`. K [0.5,1.5,2.4] → [0,1.5,0] · 85 mm. `komp-dof-dyp`: `dof.blur 0`. `komp-dof-grunn`: `dof {focus 2.45, blur 1}` (Ada skarp). `komp-dof-skift`: `dof {focus 6.6, blur 1}` (Bo skarp). Overlegg `focusPlane: true` i oversikten.

### 2.9 Del 5 – Lys

Felles: lysmiljø `studio` (mørkt, bare lampene lyser), `light.showRig: true` (lampene er synlige modeller med etikett i oversikten). Kamera i alle lysbilder unntatt `lys-samspill`: K [0,1.5,2.4] → [0,1.48,0] · 50 mm (halvnær/nær av Ada). Overgangen fra dag til studio skjer som en langsom skumring (3 s) – ikke et hopp.

**`lys-trepunkt`** · 3d · K · shot `lys-hoved`
- Overskrift: Trepunktslys
- På lysbildet: «Hovedlys – former ansiktet» · «Fyllys – letter skyggene» · «Baklys – løfter personen fra bakgrunnen» (punktene vises ett og ett med trinnene).
- Trinn 1 → shot `lys-hoved-fyll`. Trinn 2 → shot `lys-trepunkt`.
- Referanse: Trepunktslys er grunnoppsettet i film og foto. Hovedlyset (key light) er den sterkeste lampa og står skrått foran. Fyllyset (fill light) står på motsatt side og er svakere. Baklyset (back light, kantlys) står bak og gir en lys kant rundt hår og skuldre.
- Film: *Casablanca* (1942, Michael Curtiz) – nærbildene av Ilsa er skoleeksempler på klassisk studiolys.
- Notat: Tilbakeblikk: «Hva heter det tomme rommet foran en person i blikkretningen?» Vis at forholdet mellom hovedlys og fyllys bestemmer stemningen – det leder over til neste lysbilde.
- 3D: `lys-hoved`: key på i [-2,2.6,2.2] styrke 1,0. `lys-hoved-fyll`: + fill i [2.2,1.6,2.2] styrke 0,35, `soft 1`. `lys-trepunkt`: + back i [1.2,3.0,-2.2] styrke 0,8.

**`lys-high-low`** · 3d · K · shot `lys-highkey`
- Overskrift: High-key og low-key
- På lysbildet: «High-key: lyst, få skygger – trygt og lett» · «Low-key: mørkt, harde skygger – spenning og fare».
- Trinn 1 → shot `lys-lowkey`.
- Referanse: I high-key-lys er hele bildet lyst og skyggene svake; vanlig i komedier og reklame. I low-key-lys er det meste mørkt, og bare deler av ansiktet er opplyst; vanlig i krim, skrekk og film noir.
- Film: High-key: *Barbie* (2023, Greta Gerwig). Low-key: *Gudfaren* (1972, Francis Ford Coppola) – åpningsscenen på kontoret, der øynene ligger i skygge.
- 3D `lys-highkey`: key 1,0, fill 0,8, back 0,5, ambient 0,5, lys bakgrunn. `lys-lowkey`: key i [-2.5,2.0,0.3] styrke 1,0, fill 0,03, back 0, ambient 0,03.

**`lys-hardt-mykt`** · 3d · F · shot `lys-hardt`
- Overskrift: Hardt og mykt lys
- På lysbildet: «Liten lyskilde: skarpe skygger» · «Stor lyskilde: myke overganger».
- Trinn 1 → shot `lys-mykt`.
- Referanse: En liten, direkte lyskilde (sol fra skyfri himmel, en naken pære) gir harde skygger med skarp kant. En stor lyskilde (overskyet himmel, lampe gjennom et laken) gir mykt lys som pakker seg rundt ansiktet.
- 3D: key i [-2,2.4,2.0]. `lys-hardt`: `soft 0` (liten lampemodell, skarp slagskygge). `lys-mykt`: `soft 1` (stor softboks-modell, myk skygge).

**`lys-motlys`** · 3d · K · shot `lys-motlys`
- Overskrift: Motlys og silhuett
- På lysbildet: «Lyset kommer bakfra» · Effekt: mystisk, anonymt, vakkert.
- Referanse: Når lyset står bak personen og ingenting lyser forfra, blir personen en mørk silhuett. Vi ser omrisset, men ikke ansiktet.
- Film: *E.T.* (1982, Steven Spielberg) – sykkelen foran månen. *Skyfall* (2012, Sam Mendes) – slåsskampen i silhuett mot lysreklamene i Shanghai.
- 3D: key og fill av. back i [0,2.2,-4] styrke 2,0, rettet mot kamera; lys bakvegg/dis. Ada skal være nesten helt svart.

**`lys-underlys`** · 3d · K · shot `lys-underlys`
- Overskrift: Underlys
- På lysbildet: «Lyset kommer nedenfra» · Effekt: unaturlig, skummelt.
- Referanse: Vi er vant til at lys kommer ovenfra. Lys nedenfra snur skyggene i ansiktet opp ned og virker straks uhyggelig – som lommelykt under haka.
- Film: *The Blair Witch Project* (1999, Daniel Myrick og Eduardo Sánchez) – ansikter lyst opp av lommelykt i mørket.
- 3D: bare key, i [0,0.3,0.9], styrke 1,0, farge kald. Ada `mood: 'sint'`.

**`lys-farge`** · 3d · K · shot `lys-varm`
- Overskrift: Fargetemperatur
- På lysbildet: «Varmt lys: trygt, nært, nostalgisk» · «Kaldt lys: ensomt, sterilt, natt».
- Trinn 1 → shot `lys-kald`.
- Referanse: Lys har farge. Stearinlys og kveldssol er gul-oransje (varmt), skygge og måneskinn er blålig (kaldt). Filmskapere bruker fargen på lyset for å gi et sted eller en person en egen stemning.
- Film: *La den rette komme inn* (2008, Tomas Alfredson) – svensk film i kaldt, blåhvitt vinterlys. *The Matrix* (1999, Lana og Lilly Wachowski) – grønnskjær inne i Matrix, blått i den virkelige verden.
- Fordypning: Fargetemperatur måles i kelvin: stearinlys ca. 1900 K, glødelampe ca. 3200 K, dagslys ca. 5600 K, skygge ca. 7500 K. Hvitbalansen i kameraet bestemmer hva som blir «nøytralt».
- 3D: trepunktsoppsett som `lys-trepunkt`. `lys-varm`: key-farge `#ffb46b`, ambient varm. `lys-kald`: key-farge `#9fc4ff`, ambient kald blå.

**`lys-samspill`** · 3d · K · shot `samspill-trygg`
- Overskrift: Alt virker sammen
- På lysbildet: «Samme person. Samme sted. Hva er endret?» Trinn 2 viser lista: utsnitt · vinkel · objektiv · lys · farge.
- Trinn 1 → shot `samspill-truende`. Trinn 2 → fasitlista.
- Referanse: I en ferdig film virker virkemidlene alltid sammen. Det trygge bildet: halvnært, øyehøyde, mykt og varmt high-key-lys, rett horisont. Det truende bildet: nært med vidvinkel, froskeperspektiv, skjev horisont, hardt og kaldt low-key-lys nedenfra.
- Notat: La elevene liste forskjellene før trinn 2. Dette er generalprøven på analyse.
- 3D `samspill-trygg`: K [0.4,1.5,2.4] → [0.4,1.4,0] · 50 mm; lys som `lys-highkey` med varm key; Ada `mood: 'glad'`. `samspill-truende`: K [0.3,0.5,1.5] → [0,1.45,0] · 24 mm · roll 12°; key i [0.4,0.4,1.0] kald, fill 0, ambient 0,03; Ada `mood: 'sint'`.

### 2.10 Pause 3 (og beinstrekk)

**`pause-3-hukommelsen`** · pause · K · shot `hvile` · tidtaker 120 s (tidligere `pause-3-tre-ting`; gamle lenker sendes hit av deck.js)
- Overskrift: Fra hukommelsen
- På lysbildet: «Legg bort notatene. Skriv så mange fagbegreper fra timen som du klarer på to minutter. Sett en stjerne ved dem du kunne forklart for en medelev.» Ingen stikkord, ingen bilder.
- Trinn 1: «Bytt ark med sidemannen. Forklar ett begrep fra arket hans som du ikke hadde på ditt eget.» (tidtaker 90 s).
- Referanse: Forklaring til eleven på hvorfor dette virker: å hente fram kunnskap fra hukommelsen fester den bedre enn å lese den på nytt. Bruk samme metode når du øver til prøven.
- Notat: Ikke hjelp. Stillhet er riktig. Gå rundt mens de bytter ark, og ta opp igjen begreper som mangler hos mange.

**`pause-3-regissor`** · pause · K · shot `regi-start`
- Overskrift: Regissørstolen
- På lysbildet: Oppdrag 1: «Få Bo til å virke farlig. Hva gjør du med kamera og lys?» Oppdrag 2: «Få Ada til å virke helt alene.»
- Trinn: 0 = `regi-start` (nøytralt bilde av Bo) + oppdrag 1 · 1 = shot `regi-farlig` + stikkord · 2 = shot `regi-start-ada` + oppdrag 2 · 3 = shot `regi-alene` + stikkord.
- Referanse: De to løsningene med forklaring – og en påminnelse om at det finnes flere riktige svar.
- Notat: Ta forslag fra klassen FØR hvert fasittrinn. Skriv forslagene som fagbegreper på tavla. Vis så én mulig løsning.
- 3D: se §4.6.4.

**`strekk`** · pause · F · shot `hvile` · tidtaker 180 s
- Overskrift: Tre minutter
- På lysbildet: «Reis deg. Strekk deg. Finn ett sted i rommet der du ville satt kameraet for et froskeperspektiv av læreren.»
- Notat: Vises bare i fullt løp (ca. 110–120 min), som pause mellom lys og klipping.

### 2.11 Del 6 – Klipping

Felles: 3D-scenen tones ut. Klippelysbildene viser en spiller (§4.8) med kamerabilde, tidslinje og – der det står – plantegning sett ovenfra. Demoene starter ikke av seg selv; læreren trykker `P`. Varigheter i sekunder. Alle klipp er harde kutt hvis ikke annet står.

**`klipp-intro`** · klipp · K · edit `kontinuerlig-vs-klipp`
- Overskrift: Et klipp er et valg
- På lysbildet: «Til nå har kameraet flyttet seg.» · «Nå hopper vi.» · «Et klipp bestemmer hva du ser – og når.»
- Referanse: Et klipp er overgangen fra én innstilling til den neste. En innstilling (shot) er alt kameraet tar opp fra det starter til det stopper. En scene består av flere innstillinger på samme sted og tid. Klipperen velger hvilke biter vi får se, i hvilken rekkefølge og hvor lenge.
- Film: *1917* (2019) ser ut som den nesten ikke har klipp. *Mad Max: Fury Road* (2015, George Miller) har flere tusen. Begge deler er valg.
- Notat: Spill variant A, så B. Spør: «Hva er forskjellen i hvordan det føles?» (Kjøringen lar oss komme gradvis nærmere; klippene sier «se her – nå».)
- Demo: **A «Uten klipp»**: én innstilling, kjøring fra total til nær av Ada (6,0). **B «Med klipp»**: total (2,0) | halvnær (2,0) | nær (2,0).

**`klipp-kontinuitet`** · klipp · K · edit `kontinuitet`
- Overskrift: Usynlig klipping
- På lysbildet: «Klipp i bevegelsen» · «Hold retning, posisjon og tempo» · Mål: at vi ikke merker klippet.
- Referanse: Kontinuitetsklipping skal få handlingen til å flyte så vi glemmer at det klippes. Viktigste grep: klipp midt i en bevegelse (match on action), la personer bevege seg samme vei i bildet, og pass på at klær, rekvisitter og lys er like fra innstilling til innstilling.
- Demo: **A «Flyter»**: total, Ada går mot døra (2,5) | halvnær fra siden, skrittet fortsetter (2,0) | nær av hånden på dørhåndtaket (1,5). **B «Brudd»**: samme, men i innstilling 2 står Ada to meter lenger bak og går motsatt vei i bildet.
- Notat: Spill B først og spør hva som skurrer.

**`klipp-180`** · klipp · K · edit `akse-180`
- Overskrift: 180-gradersregelen
- På lysbildet: «Tenk deg en linje mellom de to» · «Hold kameraet på én side av linja».
- Referanse: Mellom to personer som snakker sammen, går det en tenkt linje – aksen. Så lenge alle kameraposisjonene ligger på samme side av aksen, ser den ene alltid mot høyre og den andre mot venstre i bildet. Krysser kameraet linja, bytter de plass i bildet, og det ser ut som de ser samme vei.
- Film: *Heat* (1995) – kafescenen holder aksen hele veien.
- Fordypning: Aksen kan krysses med vilje for å skape uro, eller «lovlig» ved å kjøre kameraet over linja i en sammenhengende innstilling, eller ved å klippe via et bilde tatt rett på aksen.
- Notat: Bruk plantegningen. La to elever sitte mot hverandre og gå selv rundt som kamera.
- Demo (plantegning på): **A «Riktig side»**: K1 to-skudd (3,0) | K2 over Bos skulder på Ada (2,5) | K3 over Adas skulder på Bo (2,5) | K2 (2,0) | K3 (2,0). **B «Bryter aksen»**: K1 | K2 | K3x (fra feil side) | K2 | K3x. **C «Kryss lovlig»** (F): K2 (2,0) | sammenhengende kjøring rundt Bo over aksen (3,0) | K3x (2,0).

**`klipp-skudd-motskudd`** · klipp · K · edit `skudd-motskudd`
- Overskrift: Skudd og motskudd
- På lysbildet: «Den som snakker – den som lytter» · «Reaksjonen er ofte viktigst».
- Referanse: Skudd–motskudd (shot/reverse shot) er grunnmønsteret i dialog: først et bilde av den ene, så et bilde av den andre. Klipperen kan velge å vise den som lytter mens den andre snakker – da ser vi hvordan ordene treffer.
- Film: *Heat* – kafescenen. Tell hvor ofte bildet viser den som lytter.
- Demo (plantegning på): to-skudd (2,5) | halvnær Ada (2,0) | halvnær Bo (2,0) | nær Ada (1,5) | nær Bo (1,5) | nær Ada, reaksjon `mood 'trist'` (2,5). Utsnittet strammes når samtalen blir alvorligere. Hvem som «snakker» markeres med en liten bølgeform ved personen.

**`klipp-blikk`** · klipp · F · edit `eyeline`
- Overskrift: Blikket binder bildene sammen
- På lysbildet: «Hun ser på noe» → klipp → «Vi ser det hun ser».
- Referanse: Når en person ser ut av bildet og neste bilde viser en ting, forstår vi at det er dette hun ser på (eyeline match). Blikkretningen må stemme: ser hun opp mot høyre, må tingen ligge der.
- Film: *Vindu mot bakgården* (Rear Window, 1954, Alfred Hitchcock) – hele filmen er bygd av: han ser – det han ser – hvordan han reagerer.
- Demo (plantegning på): **A**: halvnær Ada ser opp mot høyre (2,0) | klokka på fasaden (2,0) | nær Ada `mood 'redd'` (1,5). **B «Feil blikk»**: Ada ser ned mot venstre, deretter klokka.

**`klipp-innklipp`** · klipp · F · edit `innklipp-utklipp`
- Overskrift: Innklipp og utklipp
- På lysbildet: «Innklipp: en detalj i scenen» · «Utklipp: noe utenfor».
- Referanse: Et innklipp (insert) er et nærbilde av en detalj som hører til i scenen, for eksempel et brev på bordet. Et utklipp (cutaway) viser noe som ikke var med i hovedbildet, for eksempel klokka på veggen. Begge kan brukes til å skjule at man har kortet ned scenen.
- Demo: to-skudd ved bordet (2,5) | **innklipp**: ultranær av brevet (1,5) | nær Ada (2,0) | **utklipp**: klokka på fasaden (1,5) | to-skudd (2,0). Etikett på tidslinja for inn-/utklipp.

**`klipp-kuleshov`** · klipp · K · edit `kuleshov`
- Overskrift: Kulesjov-effekten
- På lysbildet: «Hva føler hun?» (variantene spilles) · Trinn 1: «Ansiktet er nøyaktig det samme hver gang.» · Trinn 2: «Meningen oppstår mellom bildene.»
- Referanse: Rundt 1920 klippet den sovjetiske filmskaperen Lev Kulesjov det samme uttrykksløse nærbildet av en skuespiller sammen med ulike bilder: en tallerken suppe, en kiste, et barn. Publikum mente skuespilleren spilte sult, sorg og ømhet. Tilskueren lager selv sammenhengen mellom to bilder. Det er grunnlaget for all klipping.
- Film: Alfred Hitchcock forklarer effekten i flere intervjuer med seg selv som eksempel (søk «Hitchcock Kuleshov»).
- Notat: Spill A og spør «Hva føler hun?» Skriv svaret. Gjenta med B og C. Vis så trinn 1.
- Demo: **A**: nær Ada nøytral (2,0) | suppeskål (2,0) | nær Ada nøytral (2,0). **B**: samme med bamse. **C**: samme med gravlys. Ada-bildet må være piksel-identisk i alle varianter (`mood: 'noytral'`, samme kamera, samme lys).

**`pause-4-finn-feilen`** · pause · K · edit `finn-feilen`
- Overskrift: Finn feilen
- På lysbildet: «Tre korte scener. Én er riktig klippet. Hva er galt med de to andre?»
- Trinn 1–3: fasit for sekvens 1, 2, 3.
- Referanse: De tre sekvensene med forklaring.
- Notat: Spill hver sekvens to ganger. Elevene skriver «riktig», «aksebrudd» eller «blikkfeil» før fasit.
- Demo (uten etiketter, plantegning skjult til fasit): **1**: aksebrudd (som `akse-180` B, forkortet til 3 klipp). **2**: korrekt skudd–motskudd (3 klipp). **3**: blikkfeil (som `eyeline` B).

**`klipp-parallell`** · klipp · K · edit `parallell`
- Overskrift: Parallellklipping
- På lysbildet: «To handlinger. To steder. Samtidig.» · Effekt: spenning – rekker hun det?
- Referanse: I parallellklipping (kryssklipping) hopper filmen fram og tilbake mellom to handlinger som skjer på ulike steder. Vi forstår at de henger sammen og venter på at de skal møtes. Kortere og kortere klipp øker spenningen.
- Film: *Bølgen* (2015) – når varselet går, klippes det mellom familiemedlemmene på hvert sitt sted mens tiden renner ut. *Gudfaren* (1972) – dåpsscenen (ca. 2:35–2:40).
- Fordypning: *Nattsvermeren* (The Silence of the Lambs, 1991, Jonathan Demme) bruker parallellklipping til å lure oss (ca. 1:35–1:40): vi tror de to handlingene skjer i samme hus.
- Demo (plantegning på): linje A = Ada løper gjennom alléen mot plassen; linje B = Bo ved kafébordet og klokka som nærmer seg tolv. A (2,5) | B (2,5) | A (2,0) | B (2,0) | A (1,5) | B (1,5) | A (1,0) | B (1,0) | A (0,7) | B (0,7) | to-skudd: Ada er framme (3,0). Tidslinja fargekoder A og B.

**`klipp-match`** · klipp · F · edit `matchklipp`
- Overskrift: Matchklipp
- På lysbildet: «To bilder som ligner – form, bevegelse eller plassering» · Effekt: binder sammen tid og sted.
- Referanse: I et matchklipp ligner siste bilde i én innstilling på første bilde i den neste. Slik kan filmen hoppe langt i tid eller rom og likevel føles sammenhengende.
- Film: *2001: En romodyssé* (1968, Stanley Kubrick) – et bein kastet opp i lufta blir til et romskip (ca. 0:20). *Lawrence of Arabia* (1962) – en fyrstikk blåses ut, og vi er i ørkenen ved soloppgang.
- Demo: **A «Match»**: ultranær av ballen i Adas hånd, sirkel midt i bildet (2,0) | fullmånen, samme størrelse og plass (2,5). **B «Uten match»**: ballen (2,0) | månen liten oppe i hjørnet (2,5).

**`klipp-jump`** · klipp · K · edit `jumpcut`
- Overskrift: Jump cut
- På lysbildet: «Samme bilde – men tiden hopper» · Effekt: rastløst, moderne, synlig.
- Referanse: Et jump cut er et klipp mellom to nesten like bilder, slik at personen ser ut til å hoppe. Det bryter med usynlig klipping og minner oss om at noen har klippet. Vanlig hos videobloggere, som klipper bort pauser.
- Film: *Til siste åndedrag* (À bout de souffle, 1960, Jean-Luc Godard) – bilturen gjennom Paris.
- Fordypning: 30-gradersregelen: flytt kameraet minst 30 grader eller bytt utsnitt tydelig mellom to innstillinger av samme motiv, ellers oppleves klippet som et hopp.
- Demo: **A «Jump cut»**: samme halvnære bilde av Ada, 6 klipp à 0,8 der posisjon og positur endres litt hver gang. **B «30-gradersregelen»**: samme innhold, men annethvert bilde er nær fra 40° til siden.

**`klipp-montasje`** · klipp · K · edit `montasje`
- Overskrift: Montasje
- På lysbildet: «Mange korte bilder» · «Lang tid på kort tid».
- Referanse: En montasje er en serie korte innstillinger som sammen forteller at tid går eller at noe utvikler seg – trening, en reise, et forhold. Ofte bundet sammen av musikk.
- Film: *Rocky* (1976, John G. Avildsen) – treningsmontasjen (ca. 1:30). *Se opp* (Up, 2009, Pete Docter) – et helt ekteskap på fire minutter (ca. 0:07–0:11).
- Fordypning: I sovjetisk montasjeteori (Sergej Eisenstein) betyr montasje at to bilder som kolliderer, skaper en ny tanke. Se trappescenen i *Panserkrysseren Potemkin* (1925).
- Demo: «Ada øver»: 7 innstillinger à 1,2 på ulike steder i verden og i lys fra dag via skumring til natt; siste overgang er en overtoning (1,0) til Ada i `mood 'glad'`.

**`klipp-rytme`** · klipp · K · edit `rytme`
- Overskrift: Rytme og tempo
- På lysbildet: «Lange innstillinger: ro, tid til å tenke» · «Korte innstillinger: fart, stress».
- Referanse: Hvor lenge hvert bilde varer, bestemmer pulsen i filmen. Actionscener kan ha klipp hvert sekund; rolige scener kan vare i minutter uten klipp. Gode klippere varierer tempoet slik musikk varierer mellom sterkt og svakt.
- Film: *Mad Max: Fury Road* (2015) mot *1917* (2019).
- Demo: samme materiale (Ada løper mot døra). **A «Rolig»**: 3 innstillinger à 4,0. **B «Hektisk»**: 12 innstillinger à 0,5–1,0. Tidslinja viser tydelig forskjellen i klipptetthet.

**`klipp-overganger`** · klipp · F · edit `overganger`
- Overskrift: Overganger
- På lysbildet: «Klipp · Overtoning · Ned- og opptoning · Wipe» – med én virkning hver.
- Referanse: Det vanlige klippet er brått. I en overtoning (dissolve) glir ett bilde over i det neste – ofte for å vise at tid går. Ned- og opptoning (fade) via svart markerer en tydelig slutt og ny start. I en wipe skyver ett bilde det andre ut.
- Film: *Star Wars* (1977, George Lucas) – wipes mellom scenene.
- Demo: fra Ada på plassen i dagslys til Bo ved kafeen om natta. Varianter: **Klipp** | **Overtoning** (1,0) | **Ned-/opptoning** (0,6 + 0,6) | **Wipe** (0,8).

**`klipp-lyd`** · klipp · F · edit `j-l-klipp`
- Overskrift: Lyden klipper også
- På lysbildet: «L-klipp: lyden fortsetter inn i neste bilde» · «J-klipp: lyden kommer før bildet».
- Referanse: Bilde og lyd trenger ikke klippes samtidig. I et L-klipp hører vi fortsatt den som snakket, mens vi ser den som lytter. I et J-klipp hører vi neste scene før vi ser den. Det gjør overgangene mykere og mer naturlige. Navnene kommer av formen klippet får på tidslinja.
- Demo: dialog Ada–Bo. Tidslinje med bildespor og lydspor (Ada oransje, Bo blå). Varianter: **Rett klipp** | **L-klipp** (lyd 1,0 lenger enn bildet) | **J-klipp** (lyd 1,0 før bildet). Valgfri syntetisk lyd, av som standard.

### 2.12 Del 7 – Oppsummering

**`opps-tabell`** · oppsummering · K
- Overskrift: Virkemiddel → virkning
- På lysbildet: tabell med seks rader: Utsnitt (avstand ↔ følelse) · Vinkel (makt og sårbarhet) · Bevegelse (deltakelse og energi) · Komposisjon (styrer blikket) · Lys (stemning) · Klipping (sammenheng, tempo, spenning).
- Referanse: Full tabell med alle begrepene fra økta, typisk virkning og lenke (`#id`) til lysbildet.
- Notat: Les ikke tabellen. Be elevene peke ut den raden de er minst sikre på.

**`opps-analyse`** · tekst · K
- Overskrift: Slik skriver du om virkemidler
- På lysbildet: «1. Hva ser jeg? 2. Hvilket valg? 3. Hvilken virkning?» og én modellsetning: «Scenen filmes i fugleperspektiv, slik at hun virker liten og alene i det store rommet.»
- Referanse: Setningsstartere («Regissøren bruker … for å …», «Nærbildet gjør at vi …», «Klippingen blir raskere, og dermed …»), en kort modelltekst på 5–6 setninger, og vanlige feil (bare navngi; påstå fast betydning).
- Fordypning: For vgs og høyere utdanning: knytt virkemidlene til sjanger, tema og fortellerposisjon; sammenlign med litterære virkemidler (synsvinkel, tempo, kontrast).

**`pause-5-exit`** · pause · K · tidtaker 180 s
- Overskrift: Til en som var borte
- På lysbildet: «En medelev var syk i dag. Skriv en melding på høyst 50 ord som forklarer det viktigste fra timen. Bruk minst to fagbegreper.» · «Under meldingen: skriv ett spørsmål du fortsatt har.»
- Notat: Utgangsbillett på lapp. Les meldingene før neste time og se om begrepene brukes riktig. Åpne neste time med noen av spørsmålene.

**`opps-prove`** · oppsummering · K
- Overskrift: Test deg selv – og film selv
- På lysbildet: stor lenkeknapp «Ta prøven» (`prove.html`), lenke «Åpne oppslagsmodus» (`?modus=referanse`), og praktisk oppdrag i én linje: «Film en scene på 30–60 sekunder med minst fem innstillinger.»
- Referanse: Oppdraget i full form (se lærerveiledningen §4.11) og lenke til `laererveiledning.html` merket «For læreren».

**`ordliste`** · tekst · R
- Overskrift: Ordliste
- Referanse: alfabetisk tabell norsk – engelsk – kort forklaring for alle fagbegreper i presentasjonen, hver med lenke til lysbildet.

**`kilder`** · tekst · R
- Overskrift: Filmer og kilder
- Referanse: alle filmene som er nevnt (tittel, år, regissør, hvor i presentasjonen), setningen «Tidspunktene er omtrentlige», en merknad om at utdrag må vises fra lovlig kilde, og lisensmerknad for three.js (MIT, `vendor/three-LICENSE.txt`).

**Antall lysbilder: 66** (53 kjerne, 11 fordypning inkl. `strekk`, 2 bare referanse). Fullt løp har 64 lysbilder, kjerneløpet 53. Shell teller selv og viser «n / N» for det aktive løpet. (Opprinnelig 68; `bev-tilt` er slått sammen med `bev-panorering`, og `komp-negativt-rom` med `komp-blikkrom`.)

---

## 3. Felles visuell retning

**Idé: kontrollrommet i en kinosal.** Mørk, nøytral flate der 3D-bildet er den eneste lyskilden – som en monitor på et filmsett. Begrunnelse: (1) kamerabildet er hovedinnholdet og må ikke konkurrere med en lys flate, særlig i lysdelen der low-key og silhuett skal kunne leses; (2) mørk bakgrunn gir minst strølys fra projektor; (3) det skiller tydelig mellom «bildet publikum ser» (innrammet, 16:9) og «verktøyet rundt».

### 3.1 Fargetokener (defineres på `:root` i `css/deck.css`; `css/prove.css` kopierer de samme)

| Token | Verdi | Bruk |
|---|---|---|
| `--bg` | `#0c0e11` | bakgrunn |
| `--surface` | `#16191e` | paneler, kort |
| `--surface-2` | `#20242b` | hevet flate, tidslinje |
| `--line` | `#323843` | hårlinjer, rutenett |
| `--text` | `#f3efe6` | brødtekst (varm hvit) |
| `--muted` | `#a9a69d` | sekundærtekst |
| `--accent` | `#ffb000` | rav: aktivt, viktig, pause, hovedlys |
| `--accent-2` | `#4fc3f7` | kald blå: kamera, synsfelt, tekniske markører |
| `--ada` | `#e4572e` | Ada (oransjerød) |
| `--bo` | `#3a86c8` | Bo (blå) |
| `--ok` | `#6fcf97` | riktig |
| `--err` | `#ff6b6b` | feil |

Rav brukes sparsomt: ett element per lysbilde. Informasjon bæres aldri av farge alene (alltid tekst eller form i tillegg).

### 3.2 Typografi (bare systemfonter)

- `--font-display: "Bahnschrift", "DIN Alternate", "Arial Narrow", "Segoe UI", sans-serif` – overskrifter, etiketter. Smal, teknisk, minner om tekstingen på objektiver og klappere.
- `--font-body: "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif` – all løpende tekst.
- `--font-mono: "Cascadia Mono", Consolas, "SF Mono", monospace` – brennvidde, tidskoder, lysbildenummer (tabulære tall).
- Overskrifter i versaler med lett sperring bare i `kicker`-linja («UTSNITT 3/6»); selve overskriften i vanlig skrift.

### 3.3 Størrelser og projektorlesbarhet

- Alt i presentasjonsmodus skaleres med `--u: min(1vw, 1.7778vh)` (1 % av en 16:9-flate). Overskrift `calc(var(--u) * 4.2)`, punkter `calc(var(--u) * 2.3)`, minste tekst på lysbildet `calc(var(--u) * 1.5)` (≈ 29 px på 1080p). Ingen tekst mindre enn dette i presentasjonsmodus – heller ikke etiketter i 3D-visningen.
- Maks tre punkter, maks ca. åtte ord per punkt. Alt annet hører hjemme i `.ref`.
- Kontrast: tekst mot bakgrunn minst 7:1; rav og blå mot `--bg` minst 4,5:1.
- 3D-lysbilder: tekstpanel til venstre (34 % bredde), scene til høyre (66 %). Kamerabildet har en tynn lys ramme og et lite «søker»-preg (hjørnemerker, avlesning i mono) – diskret, ikke pynt.
- Pauselysbilder skiller seg tydelig ut: rav kicker «PAUSE», stor tidtakerring, og resten av flaten roligere enn ellers. Elevene skal se at «nå er det vår tur».
- Klippelysbilder: en tynn tidslinje nederst er signaturen for delen.
- Bevegelse: overganger mellom vanlige lysbilder er en rask toning (200 ms). All «show» ligger i 3D-scenen. `prefers-reduced-motion`: lysbildeoverganger av; 3D-overganger beholdes (de er innholdet), men varigheten halveres.
- Referansemodus: samme mørke tema, lesebredde maks 72 tegn, brødtekst 18 px. Utskrift (`@media print`): lys bakgrunn, svart tekst, ingen 3D.

---

## 4. Teknisk kontrakt

### 4.1 Filer og eierskap

```
ROT/
  index.html              shell
  css/deck.css            shell
  js/deck.js              shell
  js/shots.js             stage
  js/stage3d.js           stage
  js/editing.js           editing
  prove.html              assessment
  js/prove.js             assessment
  css/prove.css           assessment
  laererveiledning.html   assessment   (selvstendig; egen <style>, kan lenke css/prove.css)
  vendor/three.global.js  FINNES – ingen endrer
  PLAN.md                 denne filen – ingen endrer
```

Ingen andre filer opprettes i `ROT`. `stage3d.js` og `editing.js` har ingen egen CSS-fil: de injiserer én `<style>`-blokk hver (klasseprefiks `st-` og `ed-`) og bruker tokenene fra §3.1 med reserveverdi, f.eks. `var(--accent, #ffb000)`.

### 4.2 Lasting og navnerom

`index.html` laster, i denne rekkefølgen, nederst i `<head>`:

```html
<script defer src="vendor/three.global.js"></script>
<script defer src="js/shots.js"></script>
<script defer src="js/stage3d.js"></script>
<script defer src="js/editing.js"></script>
<script defer src="js/deck.js"></script>
```

- Hver fil starter med `window.Film = window.Film || {};` og pakker resten i en IIFE. Ingen andre globale navn.
- Modulene eksporterer slik: `Film.shots` (shots.js), `Film.stage3d` (stage3d.js), `Film.editing` (editing.js), `Film.deck` (deck.js).
- **Bare `deck.js` initialiserer noe.** `shots.js`, `stage3d.js` og `editing.js` er rene biblioteker: de gjør ingenting synlig ved lasting, lytter ikke på hendelser og binder ingen taster før `init…` er kalt. `deck.js` starter på `DOMContentLoaded`.
- `prove.html` laster `vendor/three.global.js`, `js/shots.js`, `js/stage3d.js`, `js/prove.js` (samme `defer`-mønster).

### 4.3 Lysbildemarkup (shell skriver, alle leser)

```html
<body data-mode="presentasjon">
  <div id="stage" class="stage" aria-hidden="true"></div>      <!-- ÉN, fast, deles av alle 3D-lysbilder -->
  <main id="deck" class="deck">
    <section class="slide" id="utsnitt-naer"
             data-type="3d" data-part="utsnitt" data-level="kjerne"
             data-shot="utsnitt-naer">
      <header class="slide-head">
        <p class="kicker">Utsnitt 5/6</p>
        <h2>Nærbilde</h2>
      </header>
      <div class="slide-body">
        <ul class="points">
          <li>Hode og skuldre</li>
          <li class="effect">Følelser, nærhet, innlevelse</li>
          <li class="fragment" data-step="1" data-shot="annen-shot">…</li>   <!-- valgfritt -->
        </ul>
      </div>
      <aside class="ref">
        <p>…referansetekst…</p>
        <div class="film-ex"><strong>Film:</strong> …</div>
        <details class="fordypning"><summary>Fordypning</summary>…</details>
      </aside>
      <aside class="notes">…talenotat…</aside>
    </section>
    …
  </main>
</body>
```

Regler:

- `id` = id-ene i §2, uendret. `data-type` ∈ `tittel | tekst | 3d | klipp | pause | oppsummering`. `data-part` ∈ `apning | utsnitt | vinkel | bevegelse | komposisjon | lys | klipping | oppsummering`. `data-level` ∈ `kjerne | fordypning | referanse`.
- **`data-shot="<shotId>"`** kan stå på lysbilder av type `3d` **og** `pause`. Ethvert lysbilde med `data-shot` viser scenen.
- **`data-edit="<demoId>"`** kan stå på type `klipp` og `pause`. Slike lysbilder inneholder nøyaktig ett tomt `<div class="edit-host" data-edit-host></div>` inne i `.slide-body`; spilleren monteres der.
- **Trinn:** elementer med `class="fragment"` og `data-step="n"` (n ≥ 1) vises når trinn n er nådd. Et fragment kan ha `data-shot` (scenen går dit når trinnet vises) og/eller `data-edit-variant` (spilleren bytter variant). Et fragment uten synlig innhold er lov (`<span class="fragment" data-step="1" data-shot="x" hidden></span>`). Trinn 0 = lysbildets egen `data-shot`. Når man går bakover, gjelder shot for det høyeste trinnet som fortsatt vises.
- `data-timer="60,120,120"` på pauselysbilder: sekunder per fase; trinnene bytter fase.
- `#stage` ligger utenfor `<main>` og flyttes aldri i DOM. Shell styrer bare plassering/størrelse/synlighet med CSS; stage fyller til enhver tid hele `#stage` (måler med `ResizeObserver`).

### 4.4 `deck.js` – oppførsel, hendelser, taster

#### 4.4.1 Hendelser (sendes på `document`, `bubbles: false`)

```js
// Når aktivt lysbilde endres (også ved første visning og ved hash-navigasjon):
new CustomEvent('slidechange', { detail: {
  id,          // 'utsnitt-naer'
  type,        // data-type
  shot,        // gjeldende shotId eller null
  edit,        // demoId eller null
  index,       // 0-basert i aktivt løp
  total,       // antall lysbilder i aktivt løp
  direction,   // 1 | -1 | 0 (0 = hopp/første)
  slideEl,     // <section>
  mode         // 'presentasjon' | 'referanse'
}})

// Når trinn endres innen et lysbilde:
new CustomEvent('slidestep', { detail: {
  id, step,    // step: 0..total
  total,       // antall trinn på lysbildet
  shot,        // gjeldende shotId etter trinnet, eller null
  variant,     // data-edit-variant for trinnet, eller null
  direction    // 1 | -1
}})

// Når modus endres:
new CustomEvent('modechange', { detail: { mode } })
```

Rekkefølge: `slidechange` sendes etter at DOM-klassene er oppdatert. Ved `slidechange` er trinn alltid 0 når man kommer forfra, og siste trinn når man kommer bakfra.

#### 4.4.2 Kobling til scenen (bare deck.js kaller stage)

```js
const stage = Film.stage3d && Film.stage3d.isSupported()
  ? Film.stage3d.initStage(document.getElementById('stage'), { mode: 'continuous', ui: 'minimal' })
  : null;
```

Ved hver `slidechange`/`slidestep`:

- Har lysbildet en gjeldende `shot`: `document.body.dataset.stage = 'on'`, `stage.setActive(true)`, `stage.goTo(shot)`. Kom man fra et lysbilde **uten** shot, eller er det første visning: `stage.goTo(shot, { immediate: true })` (scenen tones inn ferdig oppstilt – toningen gjøres av shell med CSS-opasitet 400 ms).
- Har det ikke shot: `document.body.dataset.stage = 'off'` og, etter toningen, `stage.setActive(false)`.
- Mellom to lysbilder som begge har shot, kalles **bare** `stage.goTo(shot)` – aldri `immediate`. Dette er kjernekravet «ingen klipp i 3D-delen».
- På pauselysbilder med `data-shot="hvile"` setter shell `body.dataset.stageDim = '1'` (scenen dempes til ca. 35 % og ligger bak teksten). Ellers `'0'`.
- Shell sender **ingen** varighet; stage velger selv (§4.7.3).

#### 4.4.3 Kobling til klippespilleren (bare deck.js kaller editing)

```js
const ed = Film.editing ? Film.editing.initEditing(null, Film.stage3d) : null;   // lat: lager ikke WebGL før første mount
```

- Ved `slidechange` til et lysbilde med `data-edit`: `ed.mount(demoId, slideEl.querySelector('[data-edit-host]'), { autoplay: false })`. Ved bytte bort: `ed.unmount()`.
- Ved `slidestep` med `variant`: `ed.setVariant(variant)`.
- Hovedscenen settes `setActive(false)` mens en klippedemo er montert.

#### 4.4.4 Taster (presentasjonsmodus)

| Tast | Handling | Eier |
|---|---|---|
| `→` `↓` `PageDown` `Mellomrom` | neste trinn/lysbilde | deck |
| `←` `↑` `PageUp` | forrige | deck |
| `Home` / `End` | første / siste | deck |
| `R` | referansemodus av/på | deck |
| `N` | talenotater (skuff nederst) av/på; `Shift+N` åpner notatvindu | deck |
| `O` | oversikt (rutenett over alle lysbilder, gruppert etter del) | deck |
| `D` | fordypningslysbilder av/på | deck |
| `F` | fullskjerm | deck |
| `B` | svart skjerm av/på | deck |
| `T` | start/pause tidtaker; `Shift+T` nullstill | deck |
| `V` | bytt 3D-visning: delt → kamera → oversikt (`stage.setView`) | deck → stage |
| `G` | overlegg av/på (`stage.setOverlay({ enabled })`) | deck → stage |
| `M` | spill bevegelsen på nytt (`stage.replayMove()`) | deck → stage |
| `?` eller `H` | hjelp | deck |
| `Esc` | lukk oversikt/hjelp/notater | deck |
| `P` | spill/pause klippedemo | **editing** |
| `Enter` | spill demo fra start | **editing** |
| `1`–`9` | velg variant | **editing** |
| `L` | sløyfe av/på | **editing** |

`deck.js` binder **ikke** `P`, `Enter`, `1`–`9`, `L`. `editing.js` lytter på disse bare mens en demo er montert og `document.body.dataset.mode === 'presentasjon'`, og kaller `preventDefault()`. Ingen modul reagerer på taster når fokus står i `input`, `textarea`, `select` eller `[contenteditable]`, eller når `Ctrl/Alt/Meta` er nede.

Mus/berøring: synlige forrige/neste-knapper nede til høyre, klikk på framdriftslinja hopper til del, sveip venstre/høyre på berøringsskjerm.

#### 4.4.5 Øvrig i shell

- **Hash:** `location.hash = '#' + id` oppdateres ved hvert bytte (`history.replaceState`). Lasting med hash åpner det lysbildet. `hashchange` navigerer.
- **URL-parametre:** `?modus=referanse`, `?niva=kjerne|full` (standard `full`), `?notater=1`.
- **Framdrift:** segmentert linje nederst (ett segment per del, navn ved hover), «n / N» i mono.
- **Tidtaker:** ring + mm:ss; fasevis ved flere tider; diskret lydsignal ved slutt (WebAudio, kan slås av i hjelp); starter aldri av seg selv.
- **Talenotater:** `N` viser `.notes` for aktivt lysbilde i en skuff. `Shift+N` åpner `index.html?notater=1` i nytt vindu som viser notat, neste overskrift, klokke og tidtaker; synkes med `window.postMessage(…, '*')` mellom vinduene (virker på `file://`). Skuffen er kravet; vinduet er «bør».
- **Oversikt (`O`):** kort med nummer, overskrift, type-merke og nivå; klikk hopper. Pauser er tydelig merket.
- **Tilstand:** siste lysbilde og valgt nivå huskes i `localStorage` (alt i `try/catch`; siden må virke uten).
- `Film.deck = { goTo(id), next(), prev(), getState(), setMode(mode), stage, editing }`.

### 4.5 Verdenen (stage bygger; editing og assessment gjenbruker via shot-data)

Én verden for alt. Høyrehendt, **Y opp**, meter. Standardkameraet står på +Z og ser mot −Z. `rotY` i grader: 0 = vendt mot +Z, 90 = vendt mot +X, 180 = mot −Z, −90 = mot −X.

| Element | id (prop) | Plassering | Merknad |
|---|---|---|---|
| Bakke | – | 80 × 80 m, senter origo | Brostein-/flisrutenett 1 m (hjelper å lese perspektiv) |
| Plassen | – | åpen flate rundt origo, radius ca. 5 m | Adas hjemmeposisjon `H = [0,0,0]` |
| Fasade | – | plan i z = −9, x fra −12 til 12, høyde 7 | **Symmetrisk om x = 0.** Vinduer i to rader |
| Dør | `dor` | åpning x −0,6…0,6, høyde 2,3, i fasaden | Dørblad åpent; dørhåndtak i høyde 1,05 |
| Rom bak døra | – | x −3…3, z −9…−13, høyde 3 | Mørkt, uten egne lys |
| Klokke | `klokke` | [0, 3.4, -8.9], diameter 0,9 | Visere kan settes: `props.klokke.time: 'HH:MM'` |
| Allé | – | to rekker gatelykter (4 m høye) i z = −2,5 og z = +2,5, x = 6, 10, 14, … 30; gangvei imellom | Peker mot plassen; lyktene lyser i `skumring`/`natt` |
| Gatelykt | `lykt1` | [2.5, 0, -3] | Enkeltstående, synlig bak Ada fra standardkamera |
| Kafébord | `bord` | [-6, 0, 2], høyde 0,75 | |
| Stoler | `stolV`, `stolO` | [-6.8, 0, 2] og [-5.2, 0, 2] | Vendt mot hverandre langs X |
| Kopp | `kopp` | på bordet, [-6.2, 0.75, 2.1] | |
| Krukke med busk | `krukke` | [0.8, 0, 3.6], høyde 0,9 | Forgrunnsobjekt |
| Benk | `benk` | [-2, 0, -7.5], vendt mot +Z | |
| Skjulte som standard | `brev` (på bordet [-5.8,0.76,1.9]), `suppe`, `bamse`, `gravlys` (alle i [0,0.8,0] på en liten sokkel `sokkel`), `ball`, `maane` (himmelskive [0,14,-40], diameter 5), `skinner`, `kran` | | Slås på med `props.<id>.visible: true`; kan flyttes med `pos`/`rotY`/`scale` |

**Figurer** (stiliserte, lavpoly, tydelig for- og bakside):

- **Ada** (`A`): høyde 1,70; øyne y 1,58; hake 1,46; skuldre 1,40; midje 1,00; knær 0,50. Farge `--ada`. Sittende: øyne y ≈ 1,22.
- **Bo** (`B`): høyde 1,85; øyne y 1,72. Farge `--bo`. Sittende: øyne y ≈ 1,30.
- Hode med **ansikt som kan leses i nærbilde**: øyne (med pupiller som viser blikkretning), øyenbryn, nese, munn. `mood` ∈ `noytral | glad | trist | redd | sint` endrer bryn og munn. `noytral` må være helt uttrykksløst (Kulesjov-demoen avhenger av det).
- `pose` ∈ `staa | gaa | lope | sitte | peke | huke`. `gaa`/`lope` er sykliske animasjoner. Hår/lue eller ryggsekk som gjør bakhodet gjenkjennelig i over-skulderen-bilder.
- Dialogoppsett «kafé»: Ada sitter på `stolV` (`pos [-6.8,0,2]`, `rotY 90`), Bo på `stolO` (`pos [-5.2,0,2]`, `rotY -90`). **Aksen** går langs X i z = 2. «Riktig side» er sør (z > 2).

**Lysmiljøer** (`light.env`): `dag` (sol fra [8,12,6], varm hvit, blå himmel), `skumring` (lav oransje sol, lyktene på), `natt` (måneblått, lyktene på), `studio` (svart himmel, ingen sol, ambient 0,05 – bare key/fill/back lyser). Bytte av miljø interpoleres.

### 4.6 `js/shots.js` – datastruktur

#### 4.6.1 API

```js
Film.shots = {
  SENSOR: { width: 36, height: 20.25 },      // mm, 16:9
  world:  { H: [0,0,0], axisZ: 2, ... },      // navngitte ankerpunkter fra §4.5
  defaults: { /* komplett standardtilstand, se under */ },
  order:  [ 'hook-liten', ... ],               // alle innebygde shot-id-er i presentasjonsrekkefølge
  has(id)        → boolean,
  get(id)        → ferdig oppløst, FULLSTENDIG tilstand (dyp fletting: defaults ← extends-kjede ← shot). Kaster Error ved ukjent id.
  register(shot | shot[]) → void,              // legger til/erstatter; brukes av editing.js og prove.js
  ids()          → string[]
};
```

**Hver shot er en komplett tilstand etter oppløsning** – aldri en differanse fra «forrige lysbilde». Da gir hash-navigasjon, baklengs blaing og hopp fra oversikten alltid riktig bilde.

#### 4.6.2 Shot-objektet (alle felt valgfrie unntatt `id`; standard i kommentar)

```js
{
  id: 'utsnitt-naer',
  extends: 'utsnitt-halvnaer',          // valgfritt: arv fra en annen shot
  label: { title: 'Nærbilde', sub: 'close-up' } | null,   // null = ingen etikett (kviss)
  view: 'split',                         // 'split' | 'camera' | 'overview'

  camera: {
    pos: [0, 1.56, 2.2],
    target: [0, 1.56, 0],
    focal: 85,                           // mm; vFOV = 2·atan(10.125 / focal)
    roll: 0,                             // grader, positiv = horisonten heller mot høyre
    rig: 'stativ',                       // 'stativ' | 'dolly' | 'kran' | 'hand' – bare modellen i oversikten
    handheld: 0,                         // 0..1, risting/pust
    dof: { focus: 2.2, blur: 0 }         // blur 0 = alt skarpt; 1 = tydelig uskarp bakgrunn
  },

  actors: {
    A: { pos: [0,0,0], rotY: 0, pose: 'staa', mood: 'noytral',
         look: 'kamera',                 // 'kamera' | 'A' | 'B' | [x,y,z] | null (rett fram)
         hold: null,                     // null | 'kopp' | 'brev' | 'ball' | 'telefon'
         visible: true, hideInCamera: false, speaking: false },
    B: { pos: [-5.2,0,2], rotY: -90, pose: 'sitte', mood: 'noytral', look: 'A', ... }
  },

  props: { brev: { visible: true }, klokke: { time: '11:58' }, ball: { visible: true, pos: [0,1.3,0.3] } },

  light: {
    env: 'dag',                          // 'dag' | 'skumring' | 'natt' | 'studio'
    ambient: null,                       // tall 0..1 overstyrer miljøets
    key:  { on: false, pos: [-2,2.6,2.2], intensity: 1, color: '#fff4e0', soft: 0.3, target: 'A' },
    fill: { on: false, pos: [2.2,1.6,2.2], intensity: 0.35, color: '#ffffff', soft: 1, target: 'A' },
    back: { on: false, pos: [1.2,3.0,-2.2], intensity: 0.8, color: '#ffffff', soft: 0.3, target: 'A' },
    showRig: false                       // lampemodeller + etiketter («Hovedlys» osv.) i oversikten
  },

  overlay: {
    enabled: true,
    thirds: false, centerline: false, horizon: false,
    lookroom: false, headroom: false,
    lines: null,                         // null | 'alle'
    frames: null,                        // [{ label, center: [x,y,z], height }] – 16:9-rektangler i verdensrommet, vendt mot kamera
    depthLabels: false, focusPlane: false,
    angleArc: false, path: false,
    axis: null,                          // null | { from: 'A', to: 'B' } – aksen tegnet på bakken
    readout: false                       // «50 mm · 2,2 m · øyehøyde» i kamerabildets hjørne
  },

  move: null | {                         // bevegelse som spilles etter ankomst
    duration: 6,                         // sekunder
    loop: 'pingpong',                    // 'none' | 'loop' | 'pingpong'
    ease: 'inOut',                       // 'linear' | 'inOut'
    dollyZoom: false,                    // true: focal regnes ut per bilde så motivet i `target` holder størrelsen fra første nøkkel
    follow: null,                        // 'A' | 'B': siktepunktet følger figuren (y fra camera.target)
    camera: [ { t: 0, pos, target, focal, roll }, { t: 1, ... } ],   // t ∈ [0,1]; utelatte felt arves fra shot.camera
    actors: { A: [ { t: 0, pos, rotY, pose }, { t: 1, ... } ] }
  },

  transition: { duration: null, ease: 'inOut' }   // null = automatisk (§4.7.3)
}
```

Tilstanden «ved ankomst» er alltid `move`-nøkkelen ved t = 0 dersom `move` finnes.

#### 4.6.3 Innebygde shot-id-er som stage MÅ levere (tilstand i §2)

`hook-liten`, `hook-mektig`, `intro-oversikt`, `intro-delt`,
`utsnitt-ultratotal`, `utsnitt-total`, `utsnitt-halvtotal`, `utsnitt-halvnaer`, `utsnitt-naer`, `utsnitt-ultranaer`, `utsnitt-stige`,
`vinkel-normal`, `vinkel-fugl`, `vinkel-frosk`, `vinkel-overhead`, `vinkel-skraa`, `vinkel-ots`, `vinkel-pov`,
`bev-panorering`, `bev-tilt`, `bev-kjoring`, `bev-folge`, `bev-kran`, `bev-stativ`, `bev-haandholdt`, `bev-zoom`, `bev-kjoring-sml`, `bev-dollyzoom`,
`komp-sentrert`, `komp-tredjedel`, `komp-blikkrom`, `komp-blikkrom-trangt`, `komp-negativt-rom`, `komp-symmetri`, `komp-linjer`, `komp-dybde`, `komp-ramme`, `komp-dof-dyp`, `komp-dof-grunn`, `komp-dof-skift`,
`lys-hoved`, `lys-hoved-fyll`, `lys-trepunkt`, `lys-highkey`, `lys-lowkey`, `lys-hardt`, `lys-mykt`, `lys-motlys`, `lys-underlys`, `lys-varm`, `lys-kald`, `samspill-trygg`, `samspill-truende`,
`hvile`, `regi-start`, `regi-farlig`, `regi-start-ada`, `regi-alene`,
`quiz-a` … `quiz-j`.

#### 4.6.4 Hvile-, regi- og kviss-shotter (stage definerer; shell og assessment bruker)

Alle kviss-shotter: `label: null`, `view: 'camera'`, `overlay.enabled: false`, `light.showRig: false`.

| id | Tilstand | Fasit |
|---|---|---|
| `hvile` | K sirkler langsomt (`move` 60 s `loop`) i radius 16, høyde 6, mot [0,1,0], 28 mm. `view: 'camera'`, `label: null`, lys `dag`. Ada i `H`, Bo ved kafeen. | – |
| `regi-start` | Bo står i `H` (Ada sitter ved kafeen). K [0,1.6,4] → [0,1.4,0] · 35 mm, lys `dag`, `view: 'split'`. | – |
| `regi-farlig` | Bo `mood 'sint'`. K [0.3,0.4,1.8] → [0,1.6,0] · 24 mm · roll 10°. Lys `studio`, key nedenfra/fra siden, kald, fill 0. | froskeperspektiv, nært, vidvinkel, low-key |
| `regi-start-ada` | Ada står i `H`, Bo ved kafeen. K [0,1.55,4] → [0,1.3,0] · 35 mm, `dag`. | – |
| `regi-alene` | K [-3,7,14] → [-3,1.5,0] · 28 mm, lys `skumring`, Bo `visible: false`. Ada liten nede til høyre, `mood 'trist'`. | ultratotal/total, fugleperspektiv, negativt rom, kaldt/dempet lys |
| `quiz-a` | Bo står i `H`. K [0,1.72,2.3] → [0,1.55,0] · 50 mm. `dag`. | Halvnær · normalperspektiv |
| `quiz-b` | Bo står i [3,0,-2]. K [3,0.3,5] → [3,1.2,-2] · 28 mm. `dag`. | Total · froskeperspektiv |
| `quiz-c` | Kafé. K → koppen i Adas hånd (`hold: 'kopp'`), 100 mm, i hånd-/bordhøyde, bare hånd og kopp i bildet. | Ultranær (detalj) · normalperspektiv |
| `quiz-d` | Ada står alene i [-2,0,1], Bo `visible: false`. K [-2,8,7] → [-2,0.5,1] · 35 mm. `skumring`. | Total · fugleperspektiv |
| `quiz-e` | Kafé, sittende. K over Bos skulder mot Ada: [-4.5,1.4,2.9] → [-6.8,1.22,2] · 50 mm. | Over skulderen · halvnær |
| `quiz-f` | Bo står i `H`, `mood 'sint'`. K [0.3,1.6,1.9] → [0,1.72,0] · 50 mm · roll 20°. Lys som `lys-lowkey`. | Nær · skråstilt · low-key |
| `quiz-g` | Ada står i døråpningen [0,0,-9.2], `rotY 0`. K [0,1.4,-3] → [0,1.3,-9.2] · 50 mm. `studio`; back inne i rommet bak henne [0,2,-12] styrke 2, alt annet av. | Motlys / silhuett · total |
| `quiz-h` | Ada i `H`, `rotY -75` (ser mot venstre i bildet). K slik at hun står på **venstre** tredjedel og ser ut av venstre bildekant. Halvnær, 50 mm, `dag`. | Lite blikkrom («trangt») |
| `quiz-i` | Ada i `H`, `mood 'glad'`. Kamera som `lys-trepunkt`-kameraet. Lys som `lys-highkey`, varm key. | Halvnær · high-key |
| `quiz-j` | Ada i [-0.8,0,0] `rotY 90`, Bo i [0.8,0,0] `rotY -90` (står vendt mot hverandre). K [0,1.5,5] → [0,1.2,0] · 50 mm. `dag`. | Halvtotal · to-skudd · symmetrisk |

Brukes slik: `pause-1-kviss` = a, b, c, d. Prøven = e, f, g, h, i, j (aldri a–d).

### 4.7 `js/stage3d.js` – API

#### 4.7.1 Modul

```js
Film.stage3d = {
  isSupported() → boolean,                 // WebGL tilgjengelig og window.THREE finnes
  initStage(containerEl, options?) → stage // kaster ikke; returnerer null og logger advarsel hvis WebGL feiler
};
```

`options` (alle valgfrie):

| Felt | Verdier | Standard | Betydning |
|---|---|---|---|
| `mode` | `'continuous' \| 'cut'` | `'continuous'` | `cut`: `goTo` hopper alltid uten animasjon |
| `view` | `'split' \| 'camera' \| 'overview'` | fra shot | Tvinger visning (overstyrer shot) når satt |
| `ui` | `'none' \| 'minimal' \| 'full'` | `'minimal'` | `none`: bare bildet. `minimal`: etiketter + avlesning. `full`: + knapper for visning, overlegg, «spill bevegelsen» |
| `labels` | boolean | `true` | Shot-etikett og visningsmerker |
| `interactive` | boolean | `false` | Dra for å rotere oversikten, rull for avstand |
| `quality` | `'auto' \| 'low' \| 'high'` | `'auto'` | `low`: uten skygger og dybdeuskarphet |

Flere uavhengige instanser må kunne leve samtidig (hovedscene + klippespiller). Ingen modulglobal tilstand utover delt geometri-/materiallager.

#### 4.7.2 Instansen

```js
stage.goTo(shotId, opts?) → Promise<void>
   // opts: { duration?: ms, immediate?: boolean, at?: sekunder }
   // Løses når scenen er framme (straks ved immediate/cut). Avvises aldri; ukjent id logges og ignoreres.
   // Kalles goTo mens en overgang pågår, starter den nye overgangen fra den ØYEBLIKKELIGE tilstanden (ingen hopp).
   // `at`: start shotens `move` på dette tidspunktet (brukes av editing for kontinuitet over klipp).
stage.cut(shotId, opts?) → void            // = goTo(shotId, { immediate: true, at: opts?.at })
stage.getShot() → string | null            // gjeldende mål-shot
stage.setView(view) / stage.getView()
stage.setOverlay(partial | null)           // flettes over shotens overlay; null = tilbake til shotens egne
stage.setLabels(boolean)
stage.setUI('none' | 'minimal' | 'full')
stage.setInteractive(boolean)
stage.setActive(boolean)                   // false: stopper tegnesløyfa (0 % GPU). true: tegner igjen
stage.replayMove() / stage.pauseMove(boolean)
stage.snapshot(shotId, opts?) → string     // PNG data-URL av KAMERABILDET for den shoten, uten å endre det som vises.
   // opts: { width = 960, height = 540, labels = false, overlay = false, at = 0 }. Synkron. Tom streng ved feil.
stage.resize()                             // vanligvis unødvendig (ResizeObserver), men trygg å kalle
stage.on(type, fn) / stage.off(type, fn)   // 'arrive' { shotId } · 'moveend' { shotId } · 'viewchange' { view }
stage.el                                   // rotelementet stage har laget inne i containeren
stage.dispose()                            // frigjør WebGL-kontekst, lyttere og DOM
```

#### 4.7.3 Visning og oppførsel (krav)

- **Delt bilde (`split`)**: to visninger i samme canvas (scissor/viewport), aldri to WebGL-kontekster per instans. **Kamerabildet** er alltid nøyaktig 16:9 med tynn ramme og merket «KAMERABILDE»; **oversikten** er merket «OVERSIKT». Stage velger selv oppstilling etter containerens form (side om side når den er bred, over/under når den er høy); kamerabildet får minst 55 % av flaten. `camera`: bare kamerabildet, størst mulig 16:9. `overview`: bare oversikten.
- **Oversikten** viser: kameramodell (hus, objektiv, rigg etter `camera.rig` – stativ, vogn på skinner, kranarm, håndholdt), **synsfelt-pyramiden** (halvgjennomsiktig, `--accent-2`) fram til siktepunktets plan, siktelinje, bakkerutenett, figurene, og etter overlegg: vinkelbue mot horisonten, bevegelsesbane (stiplet), akse, fokusplan, lampemodeller med lyskjegle og etikett. Oversiktskameraet rammer automatisk inn både kameraet og motivet og glir rolig – det hopper aldri.
- **Kamerabildet** viser aldri kameramodell, pyramide, lamper eller hjelpelinjer fra oversikten. Overlegg i kamerabildet (tredjedeler, midtlinje, horisont, blikkrom, hoderom, ledende linjer, `frames`, dybdeetiketter, avlesning) tegnes som 2D-lag (DOM/SVG/canvas) nøyaktig over 16:9-flaten.
- **Overgang i `continuous`**: alt interpoleres – kameraposisjon (myk bane; løft banen i en bue hvis rett linje går nærmere enn 0,6 m fra en figur), siktepunkt, brennvidde (logaritmisk), roll, dybdeskarphet, lysstyrker/farger/posisjoner, lysmiljø, overleggenes opasitet. Figurer som skal til et nytt sted **går** dit (gå-syklus, snur seg først) – de teleporterer ikke. Rekvisitter toner inn/ut. Automatisk varighet: `clamp(1200, 900 + 130 × kameraets forflytning i meter, 3500)` ms, og minst det figurene trenger for å gå (ca. 1,6 m/s, tak 4000 ms – må de lenger, går de raskere). `prefers-reduced-motion`: halv varighet.
- **`cut`/`immediate`**: tilstanden settes i samme bilde, ingen interpolasjon, ingen toning.
- **`move`** starter når scenen er framme og følger `loop`. `handheld` legger lavfrekvent støy på posisjon og retning.
- **Dybdeskarphet**: egen enkel etterbehandling (tegn til render-target med dybdetekstur, uskarphet i én fullskjerms shader styrt av avstand til `dof.focus`). Slås helt av når `blur` er 0 og i `quality: 'low'`.
- **Skygger**: key-lyset kaster skygge; `soft` styrer skyggekantens mykhet og størrelsen på lampemodellen.
- **Ytelse**: `devicePixelRatio` begrenses til 2; mål 60 bilder/s på integrert grafikk i 1080p; tegnesløyfa står helt stille når `setActive(false)` eller fanen er skjult.
- **`snapshot`** må gi samme bilde som kamerabildet ville vist (samme lys, dybdeskarphet, figurer), i oppgitt oppløsning, uten ramme og uten merker.
- **`ui: 'full'`** (brukes i referansemodus): knapperad med Delt / Kamera / Oversikt, Overlegg av/på, Spill bevegelsen, og – når `interactive` – en «Prøv selv»-skuff med glidere for brennvidde (18–135 mm), kamerahøyde og avstand som overstyrer gjeldende shot til neste `goTo`.

### 4.8 `js/editing.js` – API

#### 4.8.1 Prinsipp (entydig)

Klippedemoene **gjenbruker stage3d-modulen, men med en egen instans i `cut`-modus**: `stageApi.initStage(el, { mode: 'cut', view: 'camera', ui: 'none' })`. Den instansen lages første gang `mount` kalles (lat), finnes i nøyaktig ett eksemplar, og **flyttes i DOM** til den verten som til enhver tid er montert. Editing tegner ingen egen 3D. Editing eier sine egne shotter: de defineres i `editing.js` etter skjemaet i §4.6.2, har id-prefiks **`ed-`**, og registreres med `Film.shots.register([...])` i `initEditing`. Editing endrer aldri innebygde shotter.

Plantegningen (verden sett rett ovenfra, med kameraposisjoner, synsretning, akse og «lovlig halvsirkel») tegner editing selv som **SVG** ut fra shot-dataene (`camera.pos`, `camera.target`, `actors`).

#### 4.8.2 API

```js
Film.editing = {
  initEditing(containerEl | null, stageApi = window.Film.stage3d) → ed,
  demos: { /* demoId → definisjon, se under */ }
};

ed.mount(demoId, hostEl, opts?) → boolean  // opts: { autoplay = false, controls = true, variant? }. false ved ukjent id.
ed.unmount()                               // stopper, kobler fra taster, lar stage-instansen leve (skjult)
ed.play() / ed.pause() / ed.toggle() / ed.restart()
ed.seek(sekunder)
ed.setVariant(key)                         // stopper, bytter, stiller til start
ed.setLoop(boolean)                        // standard false
ed.setLabels(boolean)                      // etiketter på tidslinje og plantegning (false i kviss)
ed.getState() → { demoId, variant, time, duration, clipIndex, playing }
ed.on(type, fn) / ed.off(type, fn)         // 'cut' { index, shotId, label } · 'end' · 'variant' { key }
ed.dispose()
```

Demo-definisjon (intern, men følg formen):

```js
{ id: 'akse-180', title: '180-gradersregelen', topView: true,
  variants: [
    { key: 'a', label: 'Riktig side',
      clips: [ { shot: 'ed-akse-k1', dur: 3.0, label: 'To-skudd', at: 0,
                 transition: 'cut',          // 'cut' | 'dissolve' | 'fade' | 'wipe'
                 transDur: 0, track: 'A' } , ... ],
      audio: [ { who: 'A', start: 0, end: 4.5 }, ... ]   // valgfritt lydspor (visualisering)
    }, ... ] }
```

#### 4.8.3 Demo-id-er som editing MÅ levere (sekvenser i §2.11)

`kontinuerlig-vs-klipp` (a, b) · `kontinuitet` (a, b) · `akse-180` (a, b, c) · `skudd-motskudd` (a) · `eyeline` (a, b) · `innklipp-utklipp` (a) · `kuleshov` (a, b, c) · `finn-feilen` (1, 2, 3) · `parallell` (a) · `matchklipp` (a, b) · `jumpcut` (a, b) · `montasje` (a) · `rytme` (a, b) · `overganger` (klipp, overtoning, fade, wipe) · `j-l-klipp` (rett, l, j).

Variantnøklene over er bindende (shell bruker dem i `data-edit-variant`).

Kameraposisjoner for dialogen (bindende utgangspunkt; finjuster innenfor ±15 %): K1 to-skudd [-6,1.4,7] → [-6,1.1,2] · 35 mm. K2 over Bos skulder på Ada [-4.5,1.4,2.9] → [-6.8,1.22,2] · 50 mm. K3 over Adas skulder på Bo [-7.5,1.4,2.9] → [-5.2,1.3,2] · 50 mm. K3x (feil side) [-7.5,1.4,1.1] → [-5.2,1.3,2] · 50 mm. Kontroll: i K2 ser Ada mot høyre i bildet, i K3 ser Bo mot venstre, i K3x ser Bo mot **høyre**.

#### 4.8.4 Spillerens oppbygging (inne i verten)

- **Kamerabilde** 16:9 (stage-instansen), størst mulig.
- **Tidslinje** under: én blokk per klipp, bredde proporsjonal med varighet, etikett (utsnitt/kamera), spillehode, klikk for å hoppe. Farge per `track` der demoen har to handlingslinjer. For `j-l-klipp`: to spor (bilde og lyd).
- **Kontroller:** spill/pause, fra start, sløyfe, variantknapper (viser også talltast), «skjul etiketter».
- **Plantegning** (når `topView`): innfelt SVG; aktivt kamera lyser opp ved hvert klipp; aksen tegnet; kamera på feil side merkes rødt + tekst «feil side av aksen» (ikke bare farge).
- **Varianttittel** tydelig («A · Riktig side»).
- Klipp er **harde** – ingen blink eller toning som pynter på kuttet. Overganger (`dissolve`, `fade`, `wipe`) lages med `stage.snapshot()` av forrige bilde lagt som `<img>` over canvas og animert bort med CSS.
- Demoen stopper på siste bilde; den går ikke i sløyfe uten at sløyfe er slått på.
- Kontinuitet over klipp: bruk `at` slik at en figurs bevegelse fortsetter der forrige innstilling slapp.
- Valgfri lyd (`j-l-klipp`): to enkle syntetiske toner (WebAudio), **av som standard**, egen knapp.
- Uten stage (mangler eller WebGL feiler): spilleren viser tidslinje og plantegning og en tekstlinje per klipp i stedet for bildet. Aldri en tom boks.
- Størrelser: alt skaleres med vertens bredde; tekst minst `calc(var(--u, 1vw) * 1.5)` i presentasjonsmodus.

### 4.9 Referansemodus (shell)

Slås på med `?modus=referanse` eller `R`. `document.body.dataset.mode = 'referanse'`, og `modechange` sendes.

- Alle lysbilder vises under hverandre som en rullbar side (også `data-level="referanse"`, som er skjult i presentasjonsmodus). `.ref` er synlig, `.notes` skjult (`N` viser dem). Fordypningslysbilder har merke. Alle trinn er vist.
- Fast innholdsfortegnelse (delene + lysbildene), søkefelt som filtrerer på overskrift og begrep (bør), lenke «Til presentasjonen» og «Ta prøven».
- **3D:** fortsatt én scene. `#stage` står fast (til høyre på brede skjermer ≥ 1100 px, øverst på smale) og følger lesingen: det lysbildet med `data-shot` som er nærmest midten av vinduet (IntersectionObserver), blir aktivt → `slidechange` → `stage.goTo(shot)` – kontinuerlig også her. Når ingen 3D-lysbilder er i nærheten, tones scenen ut og `setActive(false)`.
- I referansemodus kaller shell `stage.setUI('full')` og `stage.setInteractive(true)`; tilbake til `'minimal'`/`false` i presentasjonsmodus.
- Hvert 3D-lysbilde får knappen «Vis i 3D» og, hvis det har trinn, én knapp per trinn-shot (f.eks. «Bare hovedlys», «+ fyllys», «+ baklys»). Knappene kaller `stage.goTo`.
- **Klipp:** hver `.edit-host` viser en «Spill demoen»-knapp; ved klikk monteres spilleren der (`ed.mount`) og avmonteres fra forrige sted.
- Hash-lenker (`#utsnitt-naer`) ruller til lysbildet. Hver overskrift har en kopierbar ankerlenke.
- Pauselysbilder vises som «Test deg selv»-bokser med fasit bak «Vis svar».
- `@media print`: lys, uten scene og spiller, ett lysbilde per blokk uten sidebrudd inni.

### 4.10 Prøven (assessment)

Egen side `prove.html`, lenket fra `opps-prove`. Selvstendig: avhenger bare av `vendor/three.global.js`, `js/shots.js`, `js/stage3d.js` (for bilder) – og må virke uten dem.

**Bilder:** `prove.js` lager én skjult stage (`initStage(skjultEl, { mode: 'cut', view: 'camera', ui: 'none' })`, element 960 × 540 utenfor skjermen) og henter `stage.snapshot(shotId)` for hver bildeoppgave, setter resultatet som `<img>` og kaller `stage.dispose()` når alle er hentet. Hver bildeoppgave har i tillegg en **tekstbeskrivelse** (`alt` og synlig reserve) som brukes hvis `Film.stage3d` mangler, `initStage` gir `null` eller `snapshot` gir tom streng. Prøven bruker bare `quiz-e` … `quiz-j`.

**Nivåer:** Grunnleggende = oppgave 1–9. Middels = 1–17. Avansert = 1–22. Velges på startsiden eller med `?niva=g|m|a`.

**Oppgavetyper:** `flervalg` (ett riktig), `sant-usant` (flere påstander), `bilde` (flervalg til 3D-bilde), `koble` (par), `sorter` (rekkefølge), `kortsvar` (fritekst, rettes av lærer/egenvurdering mot sjekkliste). Koble og sorter må kunne løses med tastatur og på berøringsskjerm (nedtrekkslister/opp-ned-knapper er godt nok; dra-og-slipp er valgfritt tillegg).

**Poeng:** 1 poeng per flervalg/bilde; sant-usant, koble og sorter 2 poeng med delpoeng (andel riktige × 2, avrundet til nærmeste halve); kortsvar 0–4 etter sjekkliste (ikke selvrettet – eleven ser modellsvar og sjekkliste og kan sette egen foreløpig skår). Resultatsiden viser poeng per nivå og per tema (utsnitt, vinkel, bevegelse, komposisjon, lys, klipping) med lenke tilbake til riktig lysbilde (`index.html?modus=referanse#id`).

**Tilbakemelding:** standard etter innlevering (alle svar med fasit og begrunnelse). `?fasit=straks` gir øvingsmodus med tilbakemelding per oppgave. Navnefelt (valgfritt), «Skriv ut / lagre som PDF» for innlevering. Svar mellomlagres i `localStorage` (`try/catch`). Ingenting sendes noe sted.

**Utskrift:** `?utskrift=1` eller knapp gir ren papirversjon (lys, bilder med, avkrysningsbokser, skrivelinjer, uten fasit). Fasit og vurderingsrubrikk står i `laererveiledning.html`.

**Oppgavene** (ordlyden kan pusses; fasit, nivå og tema er bindende; skriv begrunnelser på 1–2 setninger; gale alternativer skal være plausible forvekslinger):

| # | Nivå | Type | Tema | Oppgave | Fasit og begrunnelse |
|---|---|---|---|---|---|
| 1 | G | flervalg | utsnitt | Hvilket utsnitt viser hele personen og en god del av omgivelsene? (total / halvnær / nær / ultranær) | **Total.** Hele kroppen og stedet er synlig. |
| 2 | G | bilde `quiz-e` | utsnitt/vinkel | Hva kalles denne måten å filme en samtale på? (over skulderen / subjektivt kamera / fugleperspektiv / to-skudd) | **Over skulderen.** Vi ser forbi skulderen til den ene og på den andre. |
| 3 | G | bilde `quiz-f` | vinkel | Hva har kameraet gjort her? (skråstilt / froskeperspektiv / panorering / normalperspektiv) | **Skråstilt kamera.** Horisonten heller; det gir uro. |
| 4 | G | flervalg | vinkel | En skurk filmes nedenfra. Hvordan virker han oftest da? (mektig og truende / liten og sårbar / nøytral / morsom) | **Mektig og truende.** Froskeperspektiv får personen til å ruve. |
| 5 | G | koble | bevegelse | Koble: panorering · tilt · kjøring · zoom ↔ «svinger sidelengs fra samme sted» · «vipper opp/ned fra samme sted» · «hele kameraet flytter seg» · «objektivet forstørrer, kameraet står stille» | Som oppført. |
| 6 | G | flervalg | komposisjon | Hva sier tredjedelsregelen? (plasser det viktige på linjene som deler bildet i tre / alltid midt i bildet / bildet skal ha tre personer / en scene har tre innstillinger) | **Linjene som deler bildet i tre.** |
| 7 | G | sant-usant | blandet | (a) Når man zoomer, flytter kameraet seg. (b) Low-key-lys gir mye skygge. (c) Et jump cut er laget for å være usynlig. (d) Nærbilde brukes ofte for å vise følelser. | **a Usant · b Sant · c Usant · d Sant.** |
| 8 | G | flervalg | lys | Hvilke tre lamper inngår i trepunktslys? (hovedlys, fyllys, baklys / sollys, månelys, lampelys / rødt, grønt, blått / forlys, sidelys, taklys) | **Hovedlys, fyllys, baklys.** |
| 9 | G | sorter | utsnitt | Sorter fra lengst unna til tettest på: nær · total · ultranær · halvnær · ultratotal · halvtotal | **Ultratotal – total – halvtotal – halvnær – nær – ultranær.** |
| 10 | M | bilde `quiz-h` | komposisjon | Hva er uvanlig med komposisjonen, og hvordan virker det? (lite blikkrom – innestengt / mye hoderom – fri / symmetri – rolig / ledende linjer – dybde) | **Lite blikkrom.** Hun ser rett ut av bildekanten; virker presset. |
| 11 | M | koble | blandet | Koble virkemiddel og typisk virkning: fugleperspektiv · håndholdt kamera · high-key-lys · parallellklipping · ultranær · motlys ↔ liten og sårbar · uro og nærhet · lett og trygg stemning · spenning (to handlinger samtidig) · en viktig detalj · mystisk silhuett | Som oppført. Legg til setningen «Virkningen avhenger alltid av sammenhengen.» |
| 12 | M | flervalg | bevegelse | Hva er forskjellen på zoom og kjøring? | **Ved kjøring flytter kameraet seg, så forgrunn og bakgrunn forskyver seg i forhold til hverandre; ved zoom forstørres bare bildet.** |
| 13 | M | flervalg | klipping | To personer snakker. Kameraet flyttes over den tenkte linja mellom dem i neste klipp. Hva skjer? | **Det ser ut som de har byttet plass / ser samme vei** – brudd på 180-gradersregelen. |
| 14 | M | flervalg | klipping | Hva viste Kulesjovs eksperiment? | **At publikum tolker et ansikt ut fra bildet det klippes sammen med** – meningen oppstår mellom bildene. |
| 15 | M | bilde `quiz-g` | lys | Hvordan er denne personen lyssatt? (motlys / trepunktslys / underlys / high-key) | **Motlys.** Lyset kommer bakfra, og personen blir en silhuett. |
| 16 | M | flervalg (beskrivelse) | bevegelse | «Kameraet står på en vogn og ruller ved siden av en syklist i samme fart.» Hva kalles det? (følgekjøring / panorering / tilt / zoom) | **Følgekjøring (tracking).** |
| 17 | M | sorter | klipping | Sett innstillingene i den rekkefølgen en klassisk dialogscene vanligvis bygges: nærbilde av reaksjonen · etableringsbilde av stedet · over skulderen på A · to-skudd av A og B · over skulderen på B | **Etableringsbilde – to-skudd – over skulderen A – over skulderen B – nærbilde reaksjon.** Fra oversikt til følelse. (Bytte av de to OTS-bildene gir full uttelling.) |
| 18 | A | flervalg | bevegelse | Hvordan lages en dolly zoom, og hva er virkningen? | **Kameraet kjører mot (eller fra) motivet mens objektivet zoomer motsatt vei; motivet holder størrelsen, bakgrunnen forvrenges – svimmelhet/sjokk.** |
| 19 | A | flervalg | klipping | Vi hører Bo begynne å snakke mens bildet fortsatt viser Ada; så klippes det til Bo. Hva kalles det? (J-klipp / L-klipp / jump cut / matchklipp) | **J-klipp.** Lyden kommer før bildet. |
| 20 | A | bilde ×2 `quiz-i` og `quiz-f` + kortsvar | blandet | De to bildene viser to personer i samme situasjon. Forklar hvordan minst tre ulike valg skaper ulik stemning. | Sjekkliste (1 poeng hver, maks 4): navngir lys (high-key/low-key) · navngir vinkel/horisont (rett/skråstilt) · navngir utsnitt eller ansiktsuttrykk/farge · forklarer **virkning** for hvert valg, ikke bare navn. |
| 21 | A | kortsvar | analyse | Les beskrivelsen: «En jente sitter alene på en benk. Scenen åpner i ultratotal filmet ovenfra, i kaldt blått lys. Så klippes det til et ultranært bilde av hånden hennes som knuger en mobil. Deretter følger en langsom kjøring inn mot ansiktet.» Forklar hvilke virkemidler som brukes, og hvilken virkning de har. | Sjekkliste: utsnitt (ultratotal → ensom/liten; ultranær → detalj/spenning) · vinkel (fugleperspektiv → sårbar) · lys/farge (kaldt → ensomt/trist) · bevegelse/klipp (kjøring inn → vi kommer nærmere følelsen; kontrasten i klippet). 1 poeng per virkemiddel med virkning, maks 4. |
| 22 | A | kortsvar | planlegging | Du skal filme: «En elev får vite at hun har vunnet en konkurranse.» Planlegg fire innstillinger. Oppgi for hver: utsnitt, vinkel, eventuell bevegelse – og begrunn. Si også hvordan du vil klippe. | Sjekkliste: fire innstillinger med utsnitt og vinkel (1) · variasjon som tjener fortellingen (1) · begrunner med virkning (1) · bevisst valg om klipping/rekkefølge/tempo (1). |

Modellsvar til 20–22 skrives av assessment og står både i tilbakemeldingen og i lærerveiledningen.

### 4.11 Lærerveiledning (`laererveiledning.html`, assessment)

Selvstendig, utskriftsvennlig side. Innhold:

1. **Kort om opplegget** – mål, målgruppe, hva som trengs (PC, projektor, nettleser; ikke nett).
2. **Slik bruker du presentasjonen** – start, tastene fra §4.4.4 som tabell, referansemodus, talenotater, kjerne/fordypning, hva de to 3D-visningene betyr.
3. **Tidsplan** – tabellen fra §1.3 i to varianter: ca. 85 min (kjerne) og ca. 115 min (fullt), pluss forslag til deling over to økter (del 0–5 + pause 3 / del 6–7 + prøve).
4. **Pausene** – hva hver pause skal gjøre, hvorfor (hentingsøving, fordelt øving, elevaktivitet), og hvordan den ledes. Hold det kort og praktisk.
5. **Tilpasning til tre nivåer** – ungdomstrinnet (kjerneløp, norske begreper, prøvenivå G/M, analysespørsmålene muntlig); vgs norsk og MK (fullt løp, engelske termer, fordypningsbokser, prøvenivå M/A, skriftlig analyse; for MK: knytt til egen produksjon og dreiebok/bildemanus); høyere utdanning (fullt løp i raskt tempo, bruk referansemodus som forarbeid, legg vekten på øving med kamera; utvid med eksponering, brennvidde og lyd).
6. **Filmeksempler** – samlet liste fra §2 (film, år, regissør, hvor, hva man ser etter), med merknaden om at tidspunkt er omtrentlige og må sjekkes, at sterke scener bør vurderes mot elevgruppa (særlig *Utøya 22. juli*, *Psycho*, *Nattsvermeren*), og at utdrag vises fra lovlig kilde innenfor skolens avtaler.
7. **Prøven** – gjennomføring (digitalt eller papir, ca. 15 / 25 / 40 min for G / M / A), URL-parametrene, fasit med begrunnelser for alle 22 oppgaver, vurderingsrubrikk og modellsvar for kortsvarene, forslag til terskler (lav / middels / høy måloppnåelse) presentert som veiledende, og råd om å bruke prøven formativt.
8. **Praktisk oppfølgingsoppgave: «Fem innstillinger»** – grupper på 2–3 filmer med mobil en scene på 30–60 sekunder (forslag til situasjoner: «en beskjed som endrer alt», «forsinket til avtalen», «noe er borte»). Krav: minst fem innstillinger, minst tre ulike utsnitt, minst to ulike vinkler, én bevisst kamerabevegelse, 180-gradersregelen holdt, ett bevisst valg med lys. Leveranse: filmen + enkelt bildemanus (rutemal til utskrift i veiledningen) + egenvurdering på 5–8 setninger etter «valg → virkning». Praktiske råd (hold mobilen vannrett, lås fokus/eksponering, bruk vindu som hovedlys, ta opp lyd tett på, klipp i gratis app), personvern (film bare medelever som samtykker, ikke publiser), tidsbruk (2–3 økter) og vurderingskriterier i tre nivåer.
9. **Videre arbeid** – filmanalyse av en kortfilm, sammenligning roman/film, lenke tilbake til oppslagsmodus.

### 4.12 Robusthet (gjelder alle)

- Mangler `Film.stage3d`, eller `isSupported()` er `false`, eller `initStage` gir `null`: shell viser en rolig melding i sceneflaten («3D-visningen kunne ikke startes på denne maskinen. Teksten og referansen virker som normalt.»), og alt annet fungerer. Mangler `Film.editing`: klippelysbildene viser tekst og sekvensbeskrivelsen fra `.ref`.
- Ingen modul kaster ukontrollerte feil ved ukjent shot-/demo-id: logg `console.warn('[Film] …')` og fortsett.
- Maksimalt to WebGL-kontekster i `index.html` (hovedscene + klippespiller), én i `prove.html` (frigis etter bruk).
- Ingen `alert`, `prompt`, `confirm`. Ingen lyd uten brukerhandling.
- Alt innhold er tilgjengelig med tastatur; synlig fokusmarkør; `aria-live="polite"` kunngjør lysbildeoverskrift ved bytte; kamerabildet har en skjult tekstbeskrivelse hentet fra lysbildets overskrift og punkter.
- Testede nettlesere: Edge og Chrome (siste), Firefox (siste). Minste vindu 1024 × 576 i presentasjonsmodus; referansemodus og prøve ned til 360 px bredde.

---

## 5. Kvalitetskriterier for gjennomgangen

**Bestillingen**

1. 3D-delen (fra `hook-samme-person` til og med `pause-3-regissor`) har ingen klipp: bytte mellom to lysbilder med shot gir alltid en synlig, sammenhengende bevegelse av kamera, figurer og lys – forover, bakover og ved raske tastetrykk.
2. Klippedelen kutter hardt, og kontrasten til 3D-delen er tydelig allerede på `klipp-intro`.
3. Alle begreper i bestillingen er dekket (utsnitt, vinkler, bevegelse, komposisjon, lys, klipping) og hvert har norsk term, forklaring, virkning og filmeksempel.
4. Minst fem pauser av ulike typer, jevnt fordelt, alle med fasit skjult bak et trinn og fungerende tidtaker der det er oppgitt.
5. Prøven har 22 oppgaver i tre nivåer med blandede typer, selvretting, begrunnelser, bildeoppgaver fra 3D og utskriftsversjon. Lærerveiledningen har fasit, rubrikk, tidsplaner, nivåtilpasning og praktisk oppgave.
6. Referansemodus er brukbar alene av en elev: all referansetekst synlig, 3D følger rullingen og er interaktiv, klippedemoene kan spilles, hash-lenker virker.

**Kontrakten**

7. Alle id-er i §2 finnes som `<section>` med riktige `data-`attributter; alle shot-id-er i §4.6.3 finnes i `Film.shots`; alle demo-id-er og variantnøkler i §4.8.3 finnes i `Film.editing.demos`. Ingen `data-shot`, `data-edit` eller `data-edit-variant` peker på noe som ikke finnes.
8. `slidechange`, `slidestep` og `modechange` sendes med nøyaktig feltene i §4.4.1. Bare `deck.js` initialiserer og styrer `stage` og `ed`.
9. API-ene i §4.7 og §4.8 finnes med oppgitte navn og oppførsel; `snapshot` gir gyldig PNG; to stage-instanser kan leve samtidig.
10. Tastene i §4.4.4 virker og kolliderer ikke (særlig `P`, `Enter`, tall, `L` mot deck).
11. Ingen fil utenfor eget eierskap er endret; ingen ekstra filer i `ROT`.

**Teknisk**

12. Virker ved dobbeltklikk på `file://` uten nett i Edge/Chrome og Firefox. Ingen feil eller 404 i konsollen. Ingen ES-moduler, `fetch`, CDN eller webfonter.
13. Degraderer pent uten WebGL og når en nabomodul mangler (§4.12).
14. Flyter på en vanlig skole-PC (integrert grafikk, 1080p); scenen bruker ikke GPU når den er skjult; høyst to WebGL-kontekster.
15. Hvert shot er en fullstendig tilstand: direkte hopp via hash, oversikt og baklengs blaing gir samme bilde som å bla seg fram.

**Faglig og pedagogisk**

16. 3D-bildene viser faktisk det begrepet sier (innrammingskravene i §2): nærbildet er et nærbilde, froskeperspektivet ser opp, tredjedelsmotivet ligger i krysningspunktet, aksebruddet får personene til å «bytte side», Kulesjov-ansiktet er identisk i alle varianter, zoom og kjøring ser tydelig forskjellige ut.
17. Oversikten gjør det lett å se hvor kameraet står: kameramodell, synsfelt og avstand er lesbare fra bakerste rad.
18. Fagstoffet er korrekt; filmtitler, år og regissører stemmer; tidspunkt er merket «ca.»; ingen opphavsrettsbeskyttede bilder.
19. Hvert virkemiddel er knyttet til virkning, og poenget «sammenhengen avgjør» er eksplisitt minst tre steder.
20. Teksten på lysbildene er kort (maks tre punkter), og ingen tekst i presentasjonsmodus er mindre enn 1,5 × `--u`.

**Språk og form**

21. Feilfritt bokmål, konsekvent terminologi (samme term for samme begrep i presentasjon, prøve og veiledning), norske anførselstegn («»), ingen engelsk i grensesnittet utover fagtermer i parentes.
22. Visuell retning fra §3 er fulgt i alle fire leveranser: samme tokener, samme fonter, samme tone. Kontrastkravene holder.
23. Tastaturnavigasjon, synlig fokus og fornuftig utskrift i referansemodus, prøve og lærerveiledning.

---

## 6. Oppdrag per agent

### 6.1 shell
Bygg `index.html`, `css/deck.css`, `js/deck.js`. Les §0, §2 (hele – all tekst på lysbildene kommer herfra; skriv referansetekstene ut i full, god norsk prosa på grunnlag av stikkordene), §3, §4.1–4.4, §4.9, §4.12, §5. Du skriver alle `<section>`-ene (opprinnelig 68, nå 66 etter to sammenslåinger) med nøyaktig id-ene og `data-`attributtene fra §2/§4.3, inkludert fragmenter med `data-shot` og `data-edit-variant`. Du er den eneste som initialiserer og styrer scenen og klippespilleren (§4.4.2–4.4.3): mellom to lysbilder med shot kaller du bare `stage.goTo(shot)` – aldri `immediate`. Du binder ikke `P`, `Enter`, tall eller `L`. Kod mot API-ene i §4.7/§4.8 med funksjonsdeteksjon; `js/shots.js`, `js/stage3d.js` og `js/editing.js` finnes ikke mens du bygger, så test mot private stubber utenfor `ROT` og sørg for at siden virker også når de mangler.

### 6.2 stage
Bygg `js/shots.js` og `js/stage3d.js`. Les §0, §2.1–2.10 (shot-tilstandene og innrammingskravene), §3.1–3.3, §4.2, §4.5–4.7, §4.12, §5. Lever verdenen i §4.5, figurene (ansikt som leses i nærbilde; `noytral` helt uttrykksløst), alle shot-id-ene i §4.6.3 som fullstendige tilstander, og hele API-et i §4.7 – særlig: sammenhengende overganger fra øyeblikkelig tilstand, delt visning med kameramodell og synsfelt-pyramide, 2D-overlegg nøyaktig over 16:9-flaten, `mode: 'cut'`, `goTo(..., { at })`, `snapshot()` og støtte for flere samtidige instanser. Rent bibliotek: ingen selvstart, ingen tastelyttere, ingen globale navn utenom `Film.shots` og `Film.stage3d`. Bruk `window.THREE` fra `vendor/three.global.js` (r170, ingen addons). Test i en egen midlertidig HTML-side utenfor `ROT` og kontroller hvert innrammingskrav visuelt.

### 6.3 editing
Bygg `js/editing.js`. Les §0, §2.11 (sekvensene), §3, §4.2, §4.4.3–4.4.4, §4.5–4.6 (verden og shot-skjema), §4.7.1–4.7.2, §4.8, §4.12, §5. Du tegner ingen egen 3D: du lager nøyaktig én stage-instans i `cut`-modus via `stageApi.initStage` (lat, ved første `mount`), flytter den mellom verter, registrerer egne shotter med prefiks `ed-` via `Film.shots.register`, og tegner tidslinje, kontroller og plantegning (SVG) selv. Lever alle demo-id-er og variantnøkler i §4.8.3. Du eier tastene `P`, `Enter`, `1`–`9`, `L` – bare mens en demo er montert i presentasjonsmodus. `js/stage3d.js` og `js/shots.js` finnes ikke mens du bygger: kod strengt mot kontrakten, test mot en privat stubb utenfor `ROT`, og sørg for at spilleren viser tidslinje, plantegning og tekst per klipp når stage mangler.

### 6.4 assessment
Bygg `prove.html`, `js/prove.js`, `css/prove.css`, `laererveiledning.html`. Les §0, §1, §2 (fagstoff, terminologi og filmeksempler – bruk nøyaktig de samme termene), §3, §4.6.4 (kviss-shottene), §4.7.2 (`snapshot`), §4.10, §4.11, §4.12, §5. Lever de 22 oppgavene med bindende fasit, nivå og tema; selvretting, delpoeng, begrunnelser, resultat per tema med lenker til `index.html?modus=referanse#id`; utskriftsversjon; tekstreserve for alle bildeoppgaver (stage-filene finnes ikke mens du bygger, og prøven må virke uten). Kopier fargetokener og fonter fra §3 inn i `css/prove.css`. Lærerveiledningen følger disposisjonen i §4.11 og skal kunne skrives ut. Siter ikke kompetansemål ordrett uten å ha kontrollert ordlyden; parafraser.
