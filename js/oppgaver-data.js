/* Innholdet i fotooppgavene. Rent databibliotek: Film.oppgaver.
 *
 * Steg-id-er som begynner med oppgavenummeret (f.eks. «1-total») er nøkler i elevenes nettlesere.
 * Endre gjerne teksten, men ikke id-ene, ellers mister elevene avkryssingene sine.
 *
 * Felter i et steg:
 *   type      klar | bilde | sammenlign | skriv | tekst (samt «velg», «oppdrag», «skisse» som har egen visning)
 *   tekst     avsnitt      gjor  punktliste      sta/hold/med  de tre radene i et bildesteg
 *   bilde     { id, alt, se }                    raster  true = knapp som viser rutenettet
 *   par       { feil: {id, alt, t}, bra: {id, alt, t} }      rad  [{ id, alt, t }] eksempler ved siden av hverandre
 *   ord       [[fagord, forklaring]]             hjelp  avsnitt under «Får du det ikke til?»
 *   kamera    { fra, til, t }                    sporsmal  [{ id, t, start: [], svar }]
 *   ekstra    true = fordypning, teller ikke i framdriften
 */
window.Film = window.Film || {};
(function () {
  'use strict';

  var ALT = {
    'utsnitt-ultratotal': 'Hele plassen og skolebygget. Ada er bare en liten rød prikk foran døra.',
    'opg-total': 'Ada fra topp til tå på plassen. Det er litt luft over hodet og litt bakke under skoene.',
    'opg-total-feil': 'Ada på plassen. Bildet er kuttet midt på leggen, så føttene mangler.',
    'utsnitt-halvtotal': 'Ada fra knærne og opp, med skolebygget bak.',
    'utsnitt-halvnaer': 'Ada fra midjen og opp. Vi ser ansiktet og armene.',
    'opg-halvnaer-feil': 'Ada fra livet og opp, men øvre del av hodet er kuttet bort av bildekanten.',
    'opg-naer': 'Ansiktet og skuldrene til Ada fyller bildet.',
    'opg-naer-feil': 'Ansiktet til Ada ligger helt nederst i bildet. Over hodet er det mye tom vegg.',
    'utsnitt-ultranaer': 'Bare øynene til Ada, fra brynene til nesetippen.',
    'opg-munn': 'Bare munnen til Ada, som smiler.',
    'opg-beskjed-total': 'Ada står alene på plassen og ser ned på mobilen hun holder i hånda.',
    'opg-beskjed-naer': 'Ansiktet til Ada. Hun ser ned, og munnvikene peker nedover.',
    'opg-beskjed-detalj': 'Hånda til Ada rundt mobilen fyller bildet.',
    'opg-normal': 'Ada fra knærne og opp. Kameraet er i høyde med øynene hennes.',
    'opg-frosk': 'Ada sett nedenfra. Hun rager opp mot himmelen, og bygget heller bakover.',
    'opg-frosk-feil': 'Ada fotografert fra brysthøyde. Bildet ser nesten ut som et vanlig bilde.',
    'opg-fugl': 'Ada sett ovenfra. Bakken fyller hele bakgrunnen.',
    'opg-fugl-feil': 'Ada fotografert fra litt over øyehøyde. Bildet ser nesten ut som et vanlig bilde.',
    'opg-ovenfra': 'Et rundt bord sett rett ovenfra, med en kopp, et brev og hendene til Ada og Bo.',
    'opg-ovenfra-feil': 'Bordet sett skrått ovenfra. Vi ser ansiktene og siden av bordet.',
    'vinkel-skraa': 'Ada på plassen med kameraet vippet. Bygget og bakken heller tydelig.',
    'opg-skraa-feil': 'Ada på plassen. Bygget heller bitte litt.',
    'vinkel-ots': 'Bakhodet og skulderen til Bo i forgrunnen. Bak ham ser vi ansiktet til Ada.',
    'opg-ots-feil': 'Ada ser på noen utenfor bildet. Bo er ikke med.',
    'opg-pov': 'Bakken sett ovenfra, og en arm i rød genser som holder en mobil, slik Ada selv ser det.',
    'opg-ting-vanlig': 'En bamse på bakken, fotografert skrått ovenfra slik vi vanligvis ser den.',
    'opg-ting-mektig': 'Bamsen sett helt nede fra bakken. Den ruver over skolebygget i kveldslyset.',
    'opg-ting-ensom': 'Bamsen sett ovenfra. Den er liten på en stor, tom plass.',
    'komp-sentrert': 'Ada midt i bildet, fra lårene og opp.',
    'komp-tredjedel': 'Ada på den venstre tredjedelslinjen. Det er god plass til høyre for henne.',
    'opg-tredjedel-feil': 'Ada langt nede i bildet. Øynene ligger under midten, og det er mye vegg over hodet.',
    'komp-blikkrom': 'Ada står til venstre og ser mot høyre, der det er god plass.',
    'komp-blikkrom-trangt': 'Ada står helt til høyre og ser rett mot bildekanten.',
    'opg-negativt': 'Ada er liten nede til høyre. Nesten hele bildet er himmel.',
    'opg-negativt-feil': 'Ada står til høyre, men resten av bildet er fullt av vinduer, en benk og en klokke.',
    'komp-linjer': 'En allé der trær, lykter og en gangvei peker inn mot Ada.',
    'opg-linjer-feil': 'Ada i alléen, sett fra siden. Lyktestolpene står på rekke og rad tvers over bildet.',
    'komp-symmetri': 'Skolebygget rett forfra med døra og Ada nøyaktig i midten.',
    'opg-symmetri-feil': 'Skolebygget nesten rett forfra, men skjevt og litt til siden for midten.',
    'komp-dybde': 'En uskarp krukke foran, Ada i midten og Bo og bygget lenger bak.',
    'opg-flat': 'Ada helt inntil en vegg. Det er ingenting foran henne og ikke noe rom bak.',
    'komp-dof-grunn': 'Ada er skarp foran. Bo og bygget bak henne er uskarpe.',
    'komp-dof-skift': 'Bo er skarp i bakgrunnen, og Ada er uskarp foran.',
    'komp-ramme': 'Ada sett gjennom en døråpning fra et mørkt rom.',
    'regi-farlig': 'Bo sett nedenfra i mørkt, kaldt lys. Bildet heller.',
    'regi-alene': 'Ada langt unna på en stor, mørk plass, sett ovenfra.',
    'opg-trygg': 'Ada smiler mot kameraet i dagslys. Vi ser henne fra livet og opp.',
    'opg-fanget': 'Ada klemt mellom en mørk vegg og en dør. Bildet heller, og hun ser redd ut.',
    'opg-sjef': 'Ada midt i døråpningen, sett litt nedenfra. Bygget er likt på begge sider.',
    'opg-skjuler': 'Bo sett bakfra i skumringen. Vi ser ikke ansiktet hans.',
    'opg-fortelling-1': 'Skoleplassen på lang avstand. Ada står alene ved en benk.',
    'opg-fortelling-2': 'Ada bakfra. Hun ser ned på benken, som er tom.',
    'opg-fortelling-3': 'Ansiktet til Ada. Hun ser til siden og er redd.',
    'opg-fortelling-4': 'Ada sett ovenfra, midt på den store plassen.',
    'opg-fortelling-5': 'En bamse på et kafébord foran i bildet. Langt bak, uskarp, går Ada med ryggen til.',
    'opg-fotograf': 'Bo holder mobilen klar og skal ta bilde av Ada, som smiler mot ham.'
  };
  function B(id, se) { return { id: id, alt: ALT[id], se: se }; }
  function R(id, t) { return { id: id, alt: ALT[id], t: t }; }
  function PAR(feil, ft, bra, bt) { return { feil: R(feil, ft), bra: R(bra, bt) }; }

  /* Fagord som forklares flere steder */
  var ORD = {
    ultratotal: ['Ultratotal', 'Et utsnitt der stedet fyller nesten alt og mennesket blir lite.'],
    total: ['Total', 'Et utsnitt der vi ser hele personen fra topp til tå, og litt av stedet rundt.'],
    halvtotal: ['Halvtotal', 'Et utsnitt som viser personen fra omtrent knærne og opp.'],
    halvnaer: ['Halvnær', 'Et utsnitt som viser personen fra midjen og opp.'],
    naer: ['Nærbilde', 'Et utsnitt der ansiktet og skuldrene fyller bildet.'],
    ultranaer: ['Ultranær', 'Et utsnitt der én detalj fyller hele bildet.']
  };

  var deler = [
    { id: 'A', tittel: 'Utsnitt', tekst: 'Utsnittet er hvor mye av personen og stedet vi får se. Kommer du nærmere, ser vi følelsene bedre. Går du lenger unna, ser vi mer av situasjonen.' },
    { id: 'B', tittel: 'Perspektiv og vinkler', tekst: 'Her er det høyden og vinkelen på kameraet du skal leke med. En og samme person kan se både mektig og hjelpeløs ut, og det holder at du setter deg på huk eller går opp en trapp.' },
    { id: 'C', tittel: 'Komposisjon', tekst: 'Komposisjon er hvordan du plasserer ting i bildet. Plasseringen styrer hvor vi ser først, og hvilken stemning vi får.' },
    { id: 'D', tittel: 'Sett det sammen', tekst: 'Nå bruker du utsnitt, vinkel og komposisjon samtidig for å få fram én bestemt virkning.' }
  ];

  var oppgaver = [
    /* ================================================================ A */
    { nr: 1, del: 'A', tittel: 'Utsnittstigen', niva: 'Kjerne', tid: 25, personer: 'To personer',
      kort: 'Ta seks bilder av samme person og gå nærmere for hvert bilde.',
      bilde: 'opg-total',
      hvorfor: 'Du skal bli kjent med de seks utsnittene ved å ta dem selv, fra ultratotal til ultranær. Når du har gjort det én gang med beina, er det mye lettere å kjenne dem igjen på film.',
      trenger: ['En medelev som er modell', 'En mobil', 'Et åpent sted, for eksempel skolegården eller en lang gang'],
      repeter: ['utsnitt-oppsummert', 'Repeter utsnittene i presentasjonen'],
      steg: [
        { id: '1-klar', type: 'klar', tittel: 'Finn et sted med god plass',
          tekst: ['Du skal kunne gå minst 20–30 meter bakover fra modellen. Skolegården er fin. Er dere inne, bruker dere den lengste gangen dere finner.'],
          gjor: ['Bli enige om hvem som er fotograf først.', 'Be modellen stille seg et sted og bli stående der gjennom hele oppgaven.', 'Legg mobilen på langs, og ta ett prøvebilde.'],
          hjelp: ['Har dere lite plass, kan modellen stå i enden av et rom mens du står i motsatt hjørne. Da blir det første bildet mer et totalbilde enn en ultratotal, men resten av oppgaven går helt fint.'] },
        { id: '1-ultratotal', type: 'bilde', tittel: 'Ultratotal', bilde: B('utsnitt-ultratotal', 'Du må lete litt før du finner Ada. Bygget, himmelen og plassen er det du ser først.'),
          sta: 'Gå så langt unna som du kan. Modellen blir stående.', hold: 'På langs, i høyde med øynene dine. Ikke zoom.', med: 'Hele modellen, veldig liten, og så mye av stedet som mulig.',
          ord: [ORD.ultratotal],
          hjelp: ['Er modellen fortsatt stor i bildet? Da må du enda lenger bort. Kom deg gjerne litt opp også, for eksempel i en trapp, så får du med mer av bakken.'] },
        { id: '1-total', type: 'bilde', tittel: 'Total', bilde: B('opg-total', 'Både håret og skoene er med, og det er litt luft over og under. Vi ser kroppsspråket, men ansiktet er for lite til at vi kan lese det ordentlig.'),
          sta: 'Omtrent fem lange skritt fra modellen.', hold: 'På langs, i brysthøyde.', med: 'Hele kroppen, med litt bakke under skoene og litt luft over hodet.',
          par: PAR('opg-total-feil', 'Føttene er kuttet midt på leggen. Det ser ut som et uhell.', 'opg-total', 'Et halvt skritt bakover, og hele Ada er med.'),
          ord: [ORD.total], kamera: { fra: 'utsnitt-ultratotal', til: 'opg-total', t: 'Fra ultratotal til total' },
          hjelp: ['Se på kantene av bildet før du trykker, særlig nederst. Mangler skoene, går du et halvt skritt bakover eller vipper mobilen litt ned.'] },
        { id: '1-halvtotal', type: 'bilde', tittel: 'Halvtotal', bilde: B('utsnitt-halvtotal', 'Bildet slutter rundt knærne. Nå kan vi se både ansiktet og hva hun gjør med hendene.'),
          sta: 'Gå nærmere, til omtrent tre skritt unna.', hold: 'På langs, i brysthøyde.', med: 'Modellen fra knærne og opp. Hendene skal være med.',
          ord: [ORD.halvtotal], kamera: { fra: 'opg-total', til: 'utsnitt-halvtotal', t: 'Fra total til halvtotal' },
          hjelp: ['Kutt litt over eller litt under kneet, ikke midt på. Kutter du akkurat i et ledd, ser det fort rart ut.'] },
        { id: '1-halvnaer', type: 'bilde', tittel: 'Halvnær', bilde: B('utsnitt-halvnaer', 'Dette er omtrent slik du ser en du står og prater med. Du ser ansiktet godt, men også litt av armene.'),
          sta: 'Omtrent to skritt unna, som når dere snakker sammen.', hold: 'På langs, i høyde med øynene til modellen.', med: 'Modellen fra midjen og opp, med litt luft over håret.',
          par: PAR('opg-halvnaer-feil', 'Mobilen peker for lavt, og hodet er kuttet.', 'utsnitt-halvnaer', 'Mobilen er vippet litt opp. Hele hodet er med.'),
          ord: [ORD.halvnaer], kamera: { fra: 'utsnitt-halvtotal', til: 'utsnitt-halvnaer', t: 'Fra halvtotal til halvnær' },
          hjelp: ['Begynn med å plassere hodet riktig, med en fingerbredd luft over. Deretter går du fram eller tilbake til bildet slutter ved midjen.'] },
        { id: '1-naer', type: 'bilde', tittel: 'Nærbilde', bilde: B('opg-naer', 'Ansiktet fyller mesteparten av høyden, og øynene ligger i den øverste delen av bildet. Bakgrunnen betyr nesten ingenting lenger.'),
          sta: 'Omtrent en armlengde unna.', hold: 'På langs, nøyaktig i høyde med øynene.', med: 'Hele ansiktet og toppen av skuldrene.',
          par: PAR('opg-naer-feil', 'For mye tak over hodet. Ansiktet synker mot bunnen, og vi ser mest på veggen.', 'opg-naer', 'Øynene er løftet til den øverste tredjedelen. Ansiktet får plassen.'),
          ord: [ORD.naer], kamera: { fra: 'utsnitt-halvnaer', til: 'opg-naer', t: 'Fra halvnær til nærbilde' },
          hjelp: ['Mange stopper for tidlig fordi det kjennes rart å stå så tett på. Spør modellen om det er greit, og ta ett skritt til.', 'Ser nesen stor og rar ut? Da er du for tett på. Gå litt tilbake, og bruk 2x på kameraet hvis mobilen din har det.'] },
        { id: '1-ultranaer', type: 'bilde', tittel: 'Ultranær', bilde: B('utsnitt-ultranaer', 'Øynene er alt vi får se. Da begynner vi å lure på hva hun ser eller tenker på.'),
          tekst: ['Velg én detalj. Øynene og munnen er lette å begynne med.'],
          sta: 'Så tett på at detaljen fyller bildet.', hold: 'På langs og helt stille. Trykk på skjermen der det skal være skarpt.', med: 'Bare detaljen. Resten av ansiktet skal utenfor bildet.',
          rad: [R('utsnitt-ultranaer', 'Øynene'), R('opg-munn', 'Munnen')],
          ord: [ORD.ultranaer], kamera: { fra: 'opg-naer', til: 'utsnitt-ultranaer', t: 'Fra nærbilde til ultranær' },
          hjelp: ['Blir bildet uskarpt, er mobilen for nær til å stille skarpt. Gå litt tilbake, og bruk 2x-zoom i stedet. Dette er et av de få stedene i oppgavene der det er greit å zoome.'] },
        { id: '1-sammenlign', type: 'sammenlign', tittel: 'Bla gjennom bildene',
          tekst: ['Åpne bildene på mobilen, og bla fra det første til det siste. Se hvordan stedet forsvinner og ansiktet tar over.'],
          gjor: ['Har du seks bilder som er tydelig forskjellige?', 'Er to av dem nesten like? Ta det ene på nytt, enten litt nærmere eller litt lenger unna.', 'Bytt roller, hvis dere har tid.'] },
        { id: '1-skriv', type: 'skriv', tittel: 'Tenk etter',
          sporsmal: [
            { id: '1-sted', t: 'Hvilket bilde forteller mest om stedet? Hva får vi vite?', start: ['Vi får vite mest om stedet i …', 'I dette bildet ser vi at …'],
              svar: 'Vi får vite mest om stedet i ultratotalen. Der ser vi at det er en skolegård, at det er formiddag, og at det nesten ikke er folk ute. Personen er så liten at vi ikke kan se hvem det er.' },
            { id: '1-folelse', t: 'Hvilket bilde forteller mest om hva personen føler?', start: ['Vi ser best hva personen føler i …', 'Det er fordi …'],
              svar: 'Vi ser best hva personen føler i nærbildet, fordi vi kan se øynene og munnen tydelig. Ultranær kan også vise en følelse, men da mangler vi resten av ansiktet og må gjette mer.' } ] }
      ] },

    { nr: 2, del: 'A', tittel: 'Samme øyeblikk, to historier', niva: 'Kjerne', tid: 20, personer: 'To personer',
      kort: 'Fotografer en dårlig beskjed på tre måter og se hvordan historien endrer seg.',
      bilde: 'opg-beskjed-naer',
      hvorfor: 'I film blir det samme øyeblikket ofte vist i flere utsnitt. Her finner du ut hva hvert av dem forteller, og hva som skjer når du bytter rekkefølge.',
      trenger: ['En medelev som kan spille litt', 'To mobiler: én å fotografere med og én som rekvisitt'],
      repeter: ['utsnitt-oppsummert', 'Repeter utsnittene i presentasjonen'],
      steg: [
        { id: '2-klar', type: 'klar', tittel: 'Øv på situasjonen',
          tekst: ['Modellen ser på mobilen sin og får en dårlig beskjed. Bestem sammen hva beskjeden er. Da blir det mye lettere å spille.'],
          gjor: ['Finn på en beskjed, for eksempel «Vi må snakke sammen» eller «Kampen er avlyst».', 'Spill øyeblikket to–tre ganger uten å ta bilder.', 'Prøv å gjøre det smått. Et blikk som stopper, er ofte nok.'],
          hjelp: ['Blir det bare latter? Be modellen telle sakte til fem inni seg mens han eller hun ser på skjermen. Et rolig ansikt ser alvorlig ut på bilde.'] },
        { id: '2-total', type: 'bilde', tittel: 'Total', bilde: B('opg-beskjed-total', 'Vi ser at Ada er alene på en stor plass, og at hun står med en mobil. Men om beskjeden er god eller dårlig, er vanskelig å si.'),
          sta: 'Omtrent fem skritt unna.', hold: 'På langs, i brysthøyde.', med: 'Hele modellen og nok av stedet til at vi skjønner hvor vi er.',
          ord: [ORD.total],
          hjelp: ['Velg en bakgrunn som sier noe. En tom gang gir en annen historie enn en full kantine. Husk at ingen andre elever skal være med på bildet.'] },
        { id: '2-naer', type: 'bilde', tittel: 'Nærbilde', bilde: B('opg-beskjed-naer', 'Nå ser vi hva beskjeden gjør med henne. Vi vet derimot ikke lenger hvor hun er, og heller ikke hva hun ser på.'),
          sta: 'Omtrent en armlengde unna, litt til siden for modellen.', hold: 'På langs, i høyde med øynene.', med: 'Ansiktet og skuldrene. Mobilen trenger ikke være med.',
          ord: [ORD.naer], kamera: { fra: 'opg-beskjed-total', til: 'opg-beskjed-naer', t: 'Fra total til nærbilde' },
          hjelp: ['Ta flere bilder mens modellen spiller, og velg det beste etterpå. Det er vanskelig å treffe riktig øyeblikk på første forsøk.', 'Ser modellen så langt ned at øynene forsvinner? Be ham eller henne løfte mobilen litt.'] },
        { id: '2-detalj', type: 'bilde', tittel: 'Ultranær av en detalj', bilde: B('opg-beskjed-detalj', 'Hånda og mobilen er alt vi ser. Når noe så lite får fylle hele bildet, skjønner vi at det er viktig.'),
          tekst: ['Finn en detalj som røper hvordan modellen har det. Det kan være en hånd som klemmer rundt mobilen, en tommel som stopper over skjermen, eller en fot som ikke klarer å stå stille.'],
          sta: 'Helt inntil, gjerne litt fra siden.', hold: 'På langs. Trykk på detaljen på skjermen så den blir skarp.', med: 'Bare detaljen.',
          ord: [ORD.ultranaer],
          hjelp: ['Pass på at det ikke står noe privat på skjermen til den andre mobilen. Den kan godt være slått av.'] },
        { id: '2-skriv', type: 'skriv', tittel: 'Hva forteller bildene?',
          tekst: ['Legg de tre bildene ved siden av hverandre. Lat som du aldri har hørt om beskjeden.'],
          rad: [R('opg-beskjed-total', 'Total'), R('opg-beskjed-naer', 'Nærbilde'), R('opg-beskjed-detalj', 'Ultranær')],
          sporsmal: [
            { id: '2-setninger', t: 'Skriv én setning om hvert bilde: Hva forstår eller føler den som ser akkurat dette bildet?', start: ['I totalbildet forstår vi at …', 'I nærbildet føler vi …', 'Detaljen viser at …'],
              svar: 'I totalbildet forstår vi at personen er alene i gangen, men ikke hva som har skjedd. I nærbildet ser vi at blikket stivner, og da blir vi urolige på hennes vegne. Detaljen viser at hun holder så hardt i mobilen at knokene blir hvite.' },
            { id: '2-rekkefolge', t: 'Hvilken rekkefølge ville du brukt i en film? Hvorfor?', start: ['Jeg ville begynt med …', 'Da får publikum først vite …'],
              svar: 'Jeg ville begynt med detaljen av hånda, så nærbildet og til slutt totalen. Da lurer publikum først på hva som er galt, så ser de reaksjonen, og til slutt oppdager de hvor alene hun er.' } ] }
      ] },

    /* ================================================================ B */
    { nr: 3, del: 'B', tittel: 'Mektig eller liten?', niva: 'Kjerne', tid: 20, personer: 'To personer',
      kort: 'Fotografer samme person fra øyehøyde, nedenfra og ovenfra.',
      bilde: 'opg-frosk',
      hvorfor: 'Du skal se hva som skjer med en person når det eneste som endrer seg, er høyden på kameraet.',
      trenger: ['En medelev som er modell', 'En trapp eller noe stødig å stå på'],
      repeter: ['vinkel-normal', 'Repeter vinklene i presentasjonen'],
      steg: [
        { id: '3-klar', type: 'klar', tittel: 'Bestem utsnittet først',
          tekst: ['Alle tre bildene skal ha samme utsnitt, for eksempel halvtotal (fra knærne og opp). Hvis både utsnittet og vinkelen endrer seg, vet du ikke hva som ga virkningen.'],
          gjor: ['Finn et sted ved en trapp, eller hent en stødig stol.', 'Be modellen stå rolig med armene ned og et helt vanlig ansikt.', 'Modellen skal gjøre det samme i alle tre bildene.'], ord: [ORD.halvtotal] },
        { id: '3-normal', type: 'bilde', tittel: 'Normalperspektiv', bilde: B('opg-normal', 'Vi ser Ada rett i øynene. Hun virker verken sterk eller svak, bare vanlig.'),
          sta: 'Omtrent tre skritt unna, rett foran modellen.', hold: 'På langs, nøyaktig i høyde med øynene til modellen.', med: 'Modellen fra knærne og opp.',
          ord: [['Normalperspektiv', 'Kameraet står i øyehøyden til den vi ser på.']],
          hjelp: ['Er du mye høyere eller lavere enn modellen, må du bøye knærne eller løfte mobilen. Det er øynene til modellen som teller, ikke dine.'] },
        { id: '3-frosk', type: 'bilde', tittel: 'Froskeperspektiv', bilde: B('opg-frosk', 'Ada rager opp mot himmelen, og vi må se opp på henne. Hun har ikke gjort noe som helst, men virker plutselig sikker på seg selv.'),
          sta: 'Ett til to skritt unna. Sett deg på huk, eller legg deg ned.', hold: 'På langs, nesten nede ved bakken, og vippet opp mot ansiktet.', med: 'Omtrent samme del av kroppen som i forrige bilde.',
          par: PAR('opg-frosk-feil', 'Mobilen er bare senket til brystet. Vi merker nesten ingen forskjell.', 'opg-frosk', 'Mobilen er nede ved bakken. Nå må vi se opp.'),
          ord: [['Froskeperspektiv', 'Kameraet står lavt og ser opp, slik en frosk ville sett det.']], kamera: { fra: 'opg-normal', til: 'opg-frosk', t: 'Fra øyehøyde ned til bakken' },
          hjelp: ['Snu mobilen opp ned, så kommer linsen enda nærmere bakken. Bildet snur seg riktig vei etterpå.', 'Blir ansiktet mørkt mot himmelen? Trykk på ansiktet på skjermen, så justerer mobilen lyset.'] },
        { id: '3-fugl', type: 'bilde', tittel: 'Fugleperspektiv', bilde: B('opg-fugl', 'Bakken er hele bakgrunnen, og Ada virker mindre enn hun er. Vi ser ned på henne, bokstavelig talt.'),
          sta: 'Noen trinn opp i en trapp, eller på en stødig stol mens noen holder i den.', hold: 'På langs, godt over hodet til modellen, og vippet ned.', med: 'Modellen fra knærne og opp, med gulv eller bakke rundt.',
          par: PAR('opg-fugl-feil', 'Litt over øyehøyde er ikke nok. Vi ser fortsatt rett på henne.', 'opg-fugl', 'Kameraet er godt over hodet, og vi ser ned.'),
          ord: [['Fugleperspektiv', 'Kameraet står høyt og ser ned på personen.']], kamera: { fra: 'opg-frosk', til: 'opg-fugl', t: 'Fra bakken og helt opp' },
          hjelp: ['Har dere verken trapp eller stol, kan modellen sette seg på gulvet mens du står. Skriv da at modellen satt når du sammenligner bildene.'] },
        { id: '3-sammenlign', type: 'sammenlign', tittel: 'Legg bildene ved siden av hverandre',
          tekst: ['Sammenlign dine tre bilder. Vis dem gjerne til noen andre, og be dem beskrive personen med ett ord for hvert bilde.'],
          rad: [R('opg-normal', 'Normalperspektiv'), R('opg-frosk', 'Froskeperspektiv'), R('opg-fugl', 'Fugleperspektiv')] },
        { id: '3-skriv', type: 'skriv', tittel: 'Tenk etter',
          sporsmal: [
            { id: '3-sterk', t: 'I hvilket bilde virker modellen sterk, og i hvilket virker han eller hun svak? Hvorfor?', start: ['Modellen virker sterkest i …', 'I fugleperspektiv ser det ut som …'],
              svar: 'Modellen virker sterkest i froskeperspektiv, for der må vi se opp på ham, som når et barn ser på en voksen. I fugleperspektiv ser han mindre ut, og det virker som om han ikke har så mye han skulle ha sagt.' },
            { id: '3-forsterke', t: 'Hvordan kunne modellen stått eller sett ut for å gjøre virkningen enda tydeligere?', start: ['I froskeperspektiv kunne modellen …', 'I fugleperspektiv kunne modellen …'],
              svar: 'I froskeperspektiv kunne han lagt armene i kors og sett rett ned i kameraet. I fugleperspektiv kunne han trukket opp skuldrene og sett ned i gulvet.' } ] }
      ] },

    { nr: 4, del: 'B', tittel: 'Vinkeljakt', niva: 'Kjerne', tid: 25, personer: 'Tre personer',
      kort: 'Finn et sted på skolen og ta fire bilder fra uvanlige vinkler.',
      bilde: 'vinkel-ots',
      hvorfor: 'Du skal prøve fire vinkler du ser i nesten hver eneste film, og kjenne etter hvor nær de slipper deg inn i situasjonen.',
      trenger: ['To modeller og en fotograf (er dere to, låner dere en tredje til «Over skulderen»)', 'Et bord med noen ting på', 'Et sted dere kan være uten å forstyrre andre'],
      repeter: ['vinkel-overhead', 'Repeter vinklene i presentasjonen'],
      steg: [
        { id: '4-klar', type: 'klar', tittel: 'Finn et sted og en situasjon',
          tekst: ['Klasserommet, biblioteket eller et bord i gangen holder lenge. Situasjonen kan være enkel, for eksempel to som spiser matpakke eller spiller kort.'],
          gjor: ['Rydd bordet, og legg fram tre–fire ting som passer sammen.', 'Bestem hvem som er modeller og hvem som fotograferer først.'] },
        { id: '4-ovenfra', type: 'bilde', tittel: 'Rett ovenfra', bilde: B('opg-ovenfra', 'Bordet blir en sirkel, og folk blir nesten til brikker. Vi ser ingen ansikter, men følger godt med på hendene og tingene.'),
          sta: 'Helt inntil bordet. Strekk armene ut over det.', hold: 'Flatt, så skjermen peker rett opp mot taket.', med: 'Tingene på bordet og hendene til modellene. Ikke ansikter.',
          par: PAR('opg-ovenfra-feil', 'Skrått ovenfra. Vi ser siden av bordet og ansiktene, så dette er vanlig fugleperspektiv.', 'opg-ovenfra', 'Kameraet peker loddrett ned. Alt ligger flatt i bildet.'),
          ord: [['Rett ovenfra', 'Kameraet peker loddrett ned. Kalles også gudeperspektiv.']],
          hjelp: ['På mange mobiler dukker det opp et lite kryss midt på skjermen når rutenettet er på og du holder mobilen flatt. Når de to kryssene ligger oppå hverandre, peker kameraet rett ned.', 'Får du skyggen din i bildet, flytter du deg til den andre siden av bordet.'] },
        { id: '4-skraa', type: 'bilde', tittel: 'Skråstilt kamera', bilde: B('vinkel-skraa', 'Bygget ser ut som det sklir nedover. Vi får følelsen av at noe er galt, selv om Ada står helt rolig.'),
          sta: 'Omtrent tre skritt fra modellen.', hold: 'På langs, men vippet tydelig til siden, omtrent som viseren på klokka når den er ti over.', med: 'Modellen og noe som egentlig er rett, for eksempel en dørkarm eller en vegg.',
          par: PAR('opg-skraa-feil', 'Heller bare litt. Den som ser bildet, tror du holdt mobilen skjevt uten å merke det.', 'vinkel-skraa', 'Heller så mye at vi skjønner at det er med vilje.'),
          ord: [['Skråstilt kamera', 'Kameraet er vippet sidelengs, så horisonten heller.']], kamera: { fra: 'opg-skraa-feil', til: 'vinkel-skraa', t: 'Se kameraet vippe' },
          hjelp: ['Står modellen foran en tom vegg, er det vanskelig å se at bildet heller. Finn en bakgrunn med rette linjer.'] },
        { id: '4-ots', type: 'bilde', tittel: 'Over skulderen', bilde: B('vinkel-ots', 'Vi står rett bak Bo og ser forbi ham, mot Ada. Skulderen i forgrunnen gjør at vi skjønner at de to snakker sammen.'),
          tekst: ['La de to modellene stå overfor hverandre og snakke om noe.'],
          sta: 'Rett bak den ene, litt til siden.', hold: 'På langs, i skulderhøyde. Trykk på ansiktet til den bakerste så det blir skarpt.', med: 'Litt av skulderen og bakhodet foran, og hele ansiktet til den andre.',
          par: PAR('opg-ots-feil', 'Skulderen er ikke med. Vi vet ikke hvem Ada ser på.', 'vinkel-ots', 'Bo fyller den ene kanten, og Ada får resten av bildet.'),
          ord: [['Over skulderen', 'Vi ser én person bakfra ved skulderen, og den andre personen forfra.']], kamera: { fra: 'opg-ots-feil', til: 'vinkel-ots', t: 'Flytt deg bak skulderen' },
          hjelp: ['Dekker bakhodet for mye? Ta et halvt skritt til siden. Bakhodet bør ikke ta mer enn omtrent en tredjedel av bildet.', 'Er fotografen mye lavere enn modellene, kan de sette seg.'] },
        { id: '4-pov', type: 'bilde', tittel: 'Subjektivt kamera', bilde: B('opg-pov', 'Dette ser Ada når hun ser ned på sin egen mobil. Vi ser armen hennes, men ikke henne, og da blir det nesten som om armen er vår.'),
          sta: 'Der personen er. Kameraet skal være øynene hans eller hennes.', hold: 'På langs, inntil ditt eget ansikt.', med: 'Det personen ser, for eksempel egne hender rundt en kopp eller utsikten fra et vindu.',
          ord: [['Subjektivt kamera', 'Vi ser akkurat det en person i filmen ser. Heter POV på engelsk, «point of view».']],
          hjelp: ['Skal du fotografere dine egne hender, blir det en hånd for lite. Bruk selvutløseren og hold mobilen under haken, eller la en annen strekke hendene fram fra begge sider av deg.'] },
        { id: '4-skriv', type: 'skriv', tittel: 'Tenk etter',
          rad: [R('opg-ovenfra', 'Rett ovenfra'), R('vinkel-skraa', 'Skråstilt'), R('vinkel-ots', 'Over skulderen'), R('opg-pov', 'Subjektivt')],
          sporsmal: [
            { id: '4-del-av', t: 'Hvilket av de fire bildene får deg til å føle deg mest som en del av situasjonen? Hvorfor?', start: ['Jeg føler meg mest med i …', 'Det kommer av at kameraet …'],
              svar: 'Jeg føler meg mest med i bildet med subjektivt kamera. Kameraet er der øynene mine ville vært, så det ser ut som om det er mine hender som holder koppen. I bildet rett ovenfra er det motsatt. Der er jeg langt unna og bare ser på.' } ] }
      ] },

    { nr: 5, del: 'B', tittel: 'Gi en ting personlighet', niva: 'Fordypning', tid: 15, personer: 'Kan gjøres alene',
      kort: 'Få en sko eller en kopp til å se farlig ut, og så ensom.',
      bilde: 'opg-ting-mektig',
      hvorfor: 'En ting kan ikke spille skuespill. Klarer du å få den til å virke skummel eller ensom, er det kameraet ditt som har gjort hele jobben.',
      trenger: ['En vanlig ting, for eksempel en sekk, en sko, en kopp eller en stol', 'Et sted med åpent gulv'],
      repeter: ['vinkel-frosk', 'Repeter froskeperspektiv i presentasjonen'],
      steg: [
        { id: '5-klar', type: 'klar', tittel: 'Velg en ting',
          tekst: ['Ta noe helt vanlig. Vi bruker en bamse i eksemplene. Begynn med å ta et kjapt bilde av den slik du pleier å se den, så har du noe å sammenligne med.'],
          bilde: B('opg-ting-vanlig', 'Slik ser vi bamsen når vi går forbi. Den er bare en bamse.'),
          gjor: ['Sett tingen på gulvet, et stykke fra veggen.', 'Ta et vanlig bilde stående.'] },
        { id: '5-mektig', type: 'bilde', tittel: 'Mektig eller truende', bilde: B('opg-ting-mektig', 'Bamsen er større enn hele skolen. Fra bakken ser vi opp på den, og den fyller nesten bildet.'),
          sta: 'Legg deg ned, eller sett mobilen rett på gulvet.', hold: 'På langs, så lavt og så nær som du kommer. Vipp den litt opp.', med: 'Tingen, stor nok til å fylle mesteparten av bildet.',
          ord: [['Froskeperspektiv', 'Kameraet står lavt og ser opp.']], kamera: { fra: 'opg-ting-vanlig', til: 'opg-ting-mektig', t: 'Ned til bakken' },
          hjelp: ['Se hva som er bak tingen. En lampe, et vindu eller et tak høyt oppe får den til å virke enda større.', 'Prøv å slukke noen lys i rommet.'] },
        { id: '5-ensom', type: 'bilde', tittel: 'Liten eller ensom', bilde: B('opg-ting-ensom', 'Samme bamse på samme sted. Nå er plassen det største i bildet, og bamsen ser glemt ut.'),
          sta: 'Høyt oppe, for eksempel i en trapp eller på en stødig stol.', hold: 'På langs, vippet ned mot tingen.', med: 'Tingen, liten og gjerne ute til siden, med mye tomt gulv rundt.',
          ord: [['Negativt rom', 'Den store, tomme flaten rundt motivet.']], kamera: { fra: 'opg-ting-mektig', til: 'opg-ting-ensom', t: 'Fra mektig til ensom' },
          hjelp: ['Virker den ikke ensom? Rydd bort alt annet på gulvet, og gå enda lenger unna.'] },
        { id: '5-skriv', type: 'skriv', tittel: 'Test bildene på noen',
          tekst: ['Vis bildene til noen som ikke har lest oppgaven. Ikke si hva du prøvde å få til. Spør bare: «Hvordan har den det?»'],
          sporsmal: [
            { id: '5-ord', t: 'Hvilke ord brukte de om tingen? Hva i bildet tror du fikk dem til å si det?', start: ['Om det første bildet sa de …', 'Det tror jeg var fordi …'],
              svar: 'Om det første bildet sa de «skummel» og «som en kjempe». Det tror jeg var fordi de måtte se opp på skoen. Om det andre sa de «noen har mistet den». Der var skoen liten, og det var ingen andre ting i nærheten.' } ] }
      ] },

    /* ================================================================ C */
    { nr: 6, del: 'C', tittel: 'Midten eller tredjedelen?', niva: 'Kjerne', tid: 15, personer: 'To personer',
      kort: 'Ta to nesten like bilder, ett med personen i midten og ett med personen på en tredjedelslinje.',
      bilde: 'komp-tredjedel',
      hvorfor: 'De fleste setter motivet midt i bildet uten å tenke over det. Her får du se hva som skjer når du flytter det litt til siden.',
      trenger: ['En medelev som er modell', 'Rutenettet på mobilkameraet'],
      repeter: ['komp-tredjedel', 'Repeter tredjedelsregelen i presentasjonen'],
      steg: [
        { id: '6-klar', type: 'klar', tittel: 'Slå på rutenettet',
          tekst: ['Rutenettet er fire tynne streker over skjermen. De kommer ikke med på bildet.'],
          gjor: ['iPhone: Innstillinger, så Kamera, så Rutenett.', 'Android: Åpne kameraet, trykk på tannhjulet og se etter «Rutenett» eller «Rutenettlinjer». Navnet varierer litt.', 'Be modellen stå litt på skrå og se til siden.'],
          hjelp: ['Finner du det ikke, kan du klare deg uten. Tenk deg at bildet er delt i tre like brede striper, og still modellen på overgangen mellom to av dem.'] },
        { id: '6-midt', type: 'bilde', tittel: 'Sentrert', raster: true, bilde: B('komp-sentrert', 'Ada står midt i den midterste ruta. Det er like mye plass på begge sider, og bildet virker stille.'),
          sta: 'Omtrent tre skritt unna.', hold: 'På langs, i øyehøyde.', med: 'Modellen midt i, med like mye plass på begge sider.',
          ord: [['Sentrert', 'Motivet står midt i bildet.']] },
        { id: '6-tredjedel', type: 'bilde', tittel: 'På tredjedelen', raster: true, bilde: B('komp-tredjedel', 'Ada står på den venstre linjen, og øynene ligger nær den øverste. Slå på rutenettet over bildet, så ser du det.'),
          sta: 'Bli stående på samme sted.', hold: 'Samme høyde. Drei mobilen til modellen havner på en av de loddrette linjene.', med: 'Øynene nær den øverste linjen, og mest plass på den siden modellen ser mot.',
          par: PAR('opg-tredjedel-feil', 'Riktig linje, men øynene ligger for lavt. Mesteparten av bildet er vegg.', 'komp-tredjedel', 'Øynene ligger ved den øverste linjen.'),
          ord: [['Tredjedelsregelen', 'Del bildet i ni like store ruter, og legg det viktigste på linjene eller der de krysser hverandre.']], kamera: { fra: 'komp-sentrert', til: 'komp-tredjedel', t: 'Fra midten til tredjedelen' },
          hjelp: ['Vet du ikke hvilken side du skal velge? Se hvor modellen ser. Ser han eller hun mot høyre, skal modellen stå til venstre.'] },
        { id: '6-skriv', type: 'skriv', tittel: 'Tenk etter',
          rad: [R('komp-sentrert', 'Sentrert'), R('komp-tredjedel', 'På tredjedelen')],
          sporsmal: [
            { id: '6-levende', t: 'Hvilket av bildene dine virker mest levende? Hva er det som gjør det?', start: ['Jeg synes bildet der … virker mest levende.', 'Der har øynene mine …'],
              svar: 'Jeg synes bildet på tredjedelen virker mest levende. Det er mer plass foran ansiktet, så jeg begynner å lure på hva hun ser på.' },
            { id: '6-midten-best', t: 'Kan du tenke deg en situasjon der det er best å ha personen midt i bildet?', start: ['Midten kan være best når …'],
              svar: 'Midten kan være best når personen skal virke mektig eller litt uhyggelig, for eksempel en leder på en trone eller en som stirrer rett inn i kameraet.' } ] }
      ] },

    { nr: 7, del: 'C', tittel: 'Blikkrom og negativt rom', niva: 'Kjerne', tid: 15, personer: 'To personer',
      kort: 'Ta tre bilder der den tomme plassen i bildet gjør jobben.',
      bilde: 'opg-negativt',
      hvorfor: 'Den tomme plassen i et bilde betyr også noe. Du skal prøve hvordan den kan gi en person ro, stenge personen inne eller gjøre ham eller henne ensom.',
      trenger: ['En medelev som er modell', 'En tom vegg, et stort gulv eller åpen himmel'],
      repeter: ['komp-blikkrom', 'Repeter blikkrom i presentasjonen'],
      steg: [
        { id: '7-klar', type: 'klar', tittel: 'Finn en rolig bakgrunn',
          tekst: ['Modellen skal se til siden, ut av bildet, i alle tre bildene. Jo roligere bakgrunnen er, jo lettere ser vi hva plassen gjør.'],
          gjor: ['Finn en vegg uten plakater, eller et sted ute med mye himmel.', 'Be modellen feste blikket på noe bestemt langt til siden.'] },
        { id: '7-med', type: 'bilde', tittel: 'Med blikkrom', raster: true, bilde: B('komp-blikkrom', 'Ada ser mot høyre, og der er det god plass. Vi blir nysgjerrige på hva hun ser, men bildet er rolig.'),
          sta: 'Omtrent to skritt unna, så du får halvnær.', hold: 'På langs, i øyehøyde.', med: 'Modellen på den ene siden og tom plass der han eller hun ser.',
          ord: [['Blikkrom', 'Plassen foran ansiktet, på den siden personen ser mot.'], ORD.halvnaer],
          hjelp: ['Ser modellen mot høyre, skal han eller hun stå i venstre del av bildet. Tenk at blikket trenger et sted å gå.'] },
        { id: '7-uten', type: 'bilde', tittel: 'Uten blikkrom', raster: true, bilde: B('komp-blikkrom-trangt', 'Nesen peker rett i bildekanten, og all plassen er bak ryggen. Det kjennes trangt.'),
          sta: 'Samme sted som i forrige bilde.', hold: 'Samme høyde. Drei mobilen til modellen står helt ut mot kanten.', med: 'Modellen med ansiktet mot kanten og den tomme plassen bak seg.',
          kamera: { fra: 'komp-blikkrom', til: 'komp-blikkrom-trangt', t: 'Se blikkrommet forsvinne' },
          hjelp: ['Dette bildet skal kjennes feil. Ser det ganske greit ut, har du trolig latt det være for mye plass foran ansiktet. Drei litt til.'] },
        { id: '7-negativt', type: 'bilde', tittel: 'Negativt rom', bilde: B('opg-negativt', 'Nesten hele bildet er himmel. Ada er liten og nede i hjørnet, og da er det tomheten vi legger merke til.'),
          sta: 'Langt unna. Fem–ti skritt er fint.', hold: 'På langs. Gå ned på huk hvis du vil ha mye himmel.', med: 'Modellen, liten i den ene kanten. Resten skal være én tom flate, som en vegg, himmel eller gulv.',
          par: PAR('opg-negativt-feil', 'Mye plass, men den er full av vinduer og ting. Øynene våre har for mye å se på.', 'opg-negativt', 'Bare himmel. Den tomme flaten får virke.'),
          ord: [['Negativt rom', 'Den store, tomme flaten rundt motivet.']],
          hjelp: ['Finner du ingen tom flate, kan du prøve å sikte opp mot himmelen eller ned mot asfalten. Da forsvinner det meste av rotet.'] },
        { id: '7-skriv', type: 'skriv', tittel: 'Tenk etter',
          rad: [R('komp-blikkrom', 'Med blikkrom'), R('komp-blikkrom-trangt', 'Uten blikkrom'), R('opg-negativt', 'Negativt rom')],
          sporsmal: [
            { id: '7-uten-virker', t: 'Hvordan virker personen i bildet uten blikkrom?', start: ['Uten blikkrom virker personen …', 'Det ser ut som …'],
              svar: 'Uten blikkrom virker personen stengt inne, som om hun står med ansiktet mot en vegg. Den tomme plassen bak ryggen gjør meg også litt urolig, for der kan det komme noen.' },
            { id: '7-tomt', t: 'Hva kan det tomme rommet i det siste bildet fortelle om personen?', start: ['Det tomme rommet kan fortelle at …'],
              svar: 'Det tomme rommet kan fortelle at han er ensom, eller at noe er for stort for ham. Det kan også bety frihet, hvis han står rolig og ser utover.' } ] }
      ] },

    { nr: 8, del: 'C', tittel: 'Linjer og symmetri på skolen', niva: 'Kjerne', tid: 20, personer: 'To personer',
      kort: 'Let etter linjer og former på skolen, og bruk dem til å styre blikket.',
      bilde: 'komp-linjer',
      hvorfor: 'Skolen er full av linjer som du går forbi hver dag. Når du lærer å se dem, kan du bruke dem til å peke på det du vil at andre skal se.',
      trenger: ['En medelev som er modell', 'En gang, en trapp, et rekkverk, en hylle eller et gulv med fliser'],
      repeter: ['komp-linjer', 'Repeter ledende linjer i presentasjonen'],
      steg: [
        { id: '8-klar', type: 'klar', tittel: 'Gå på jakt',
          tekst: ['Bruk fem minutter på å gå rundt før du tar bilder. Se etter ting som danner lange linjer, og steder som er like på begge sider.'],
          gjor: ['Finn minst ett sted med lange linjer, for eksempel et rekkverk eller lysrørene i en gang.', 'Finn minst ett sted som er likt på høyre og venstre side, for eksempel en dobbeltdør eller en trapp.'],
          hjelp: ['Sett deg på huk i den lengste gangen på skolen. Der har du som regel både linjer og symmetri på én gang.'] },
        { id: '8-linjer', type: 'bilde', tittel: 'Ledende linjer', bilde: B('komp-linjer', 'Følg gangveien, trærne og lyktene med blikket. De peker alle mot Ada, og derfor ser vi henne straks, selv om hun er liten.'),
          sta: 'I den ene enden av linjene, så de går innover i bildet.', hold: 'På langs. Prøv både lavt og i øyehøyde.', med: 'Linjene, og en person eller ting der linjene møtes.',
          par: PAR('opg-linjer-feil', 'Sett fra siden går stolpene tvers over bildet. De peker ikke på noen.', 'komp-linjer', 'Sett på langs løper linjene inn mot Ada.'),
          ord: [['Ledende linjer', 'Linjer i omgivelsene som leder blikket mot det viktige i bildet.']], kamera: { fra: 'opg-linjer-feil', til: 'komp-linjer', t: 'Fra siden til enden av alléen' },
          hjelp: ['Se på skjermen og følg linjene med fingeren. Der fingeren stopper, skal modellen stå.'] },
        { id: '8-symmetri', type: 'bilde', tittel: 'Symmetri', midt: true, bilde: B('komp-symmetri', 'Brett bildet på midten i tankene. Vinduene havner nesten oppå hverandre, og Ada står akkurat i bretten.'),
          sta: 'Nøyaktig midt foran motivet.', hold: 'På langs og helt rett, i vater.', med: 'Like mye på venstre og høyre side.',
          par: PAR('opg-symmetri-feil', 'Ett skritt til siden og litt skjev mobil. Da er det nok til at vi ikke ser det som symmetrisk.', 'komp-symmetri', 'Midt foran og rett. Sidene er nesten like.'),
          ord: [['Symmetri', 'Venstre og høyre side av bildet er nesten like, som i et speil.']], kamera: { fra: 'opg-symmetri-feil', til: 'komp-symmetri', t: 'Finn midten' },
          hjelp: ['Bruk rutenettet. Midten av motivet skal ligge midt i den midterste ruta.', 'Er ikke sidene like ennå, flytter du føttene. Det hjelper ikke å bare dreie mobilen.'] },
        { id: '8-skriv', type: 'skriv', tittel: 'Tenk etter',
          sporsmal: [
            { id: '8-virker', t: 'Symmetri kan virke rolig og ordnet, men også stivt og kaldt. Hvordan virker ditt bilde?', start: ['Bildet mitt virker …', 'Det kommer av at …'],
              svar: 'Bildet mitt virker litt kaldt. Gangen er helt lik på begge sider, og det er ingen mennesker der bortsett fra henne som står i midten. Hvis det hadde ligget en sekk på gulvet, ville det virket mer vanlig.' } ] }
      ] },

    { nr: 9, del: 'C', tittel: 'Dybde i bildet', niva: 'Kjerne', tid: 20, personer: 'To personer',
      kort: 'Få et flatt bilde til å virke dypt ved hjelp av flere lag og fokus.',
      bilde: 'komp-dybde',
      hvorfor: 'En skjerm er flat, men et filmbilde kan likevel føles som et rom du kan gå inn i. Du skal prøve tre måter å få det til på.',
      trenger: ['En medelev som er modell', 'Noe å ha foran kameraet, for eksempel en plante eller en stolrygg', 'En døråpning eller et vindu, hvis du vil gjøre fordypningen'],
      repeter: ['komp-dybde', 'Repeter dybde og dybdeskarphet i presentasjonen'],
      steg: [
        { id: '9-klar', type: 'klar', tittel: 'Kom deg bort fra veggen',
          tekst: ['Dybde trenger plass. Står modellen helt inntil en vegg, blir bildet flatt uansett hva du gjør.'],
          bilde: B('opg-flat', 'Ada står inntil veggen, og det er ingenting foran henne. Bildet har bare ett lag.'),
          gjor: ['Finn et rom eller et sted ute der det er langt til bakgrunnen.', 'Sett modellen midt i rommet, minst tre meter fra veggen bak.', 'Finn noe du kan ha helt foran linsen.'] },
        { id: '9-lag', type: 'bilde', tittel: 'Forgrunn, mellomgrunn og bakgrunn', bilde: B('komp-dybde', 'Krukka er forgrunnen, Ada er mellomgrunnen, og Bo og bygget er bakgrunnen. Blikket går innover fra lag til lag.'),
          sta: 'Tett bak en plante, en stolrygg eller skulderen til noen.', hold: 'På langs. La tingen foran dekke litt av den ene kanten.', med: 'Noe helt nært, modellen i midten og rommet bak.',
          par: PAR('opg-flat', 'Bare ett lag. Bildet virker flatt.', 'komp-dybde', 'Tre lag. Bildet virker dypt.'),
          ord: [['Forgrunn, mellomgrunn og bakgrunn', 'Det som er nærmest kameraet, det som er i midten, og det som er lengst bak.']],
          hjelp: ['Dekker forgrunnen modellen? Flytt deg litt til siden. Det holder at tingen foran fyller et hjørne.', 'Forgrunnen skal ikke ta oppmerksomheten. Velg heller noe kjedelig, og la den bli uskarp.'] },
        { id: '9-skarphet', type: 'bilde', tittel: 'Fokus foran', bilde: B('komp-dof-grunn', 'Ada er skarp, og Bo er tåkete. Da ser vi på Ada, selv om Bo også er med.'),
          tekst: ['Bruk portrettmodus, eller trykk på skjermen der det skal være skarpt.'],
          sta: 'Tett på det som skal være skarpt.', hold: 'På langs og stille. Hold fingeren på det som er nærmest, til fokuset låser seg.', med: 'Noe nær kameraet og noe langt bak.',
          ord: [['Liten dybdeskarphet', 'Bare én avstand i bildet er skarp. Resten er uskarpt.']],
          hjelp: ['Blir alt skarpt likevel? Gå nærmere det som er foran, og sørg for at bakgrunnen er lenger unna. Avstanden mellom de to er det som gjør forskjellen.', 'Portrettmodus virker best på ansikter. Bruker du en ting, trykker du heller på skjermen.'] },
        { id: '9-bakgrunn', type: 'bilde', tittel: 'Samme bilde, fokus bak', bilde: B('komp-dof-skift', 'Kameraet har ikke flyttet seg. Nå er Bo skarp, og plutselig er det han bildet handler om.'),
          sta: 'Bli stående helt stille.', hold: 'Akkurat som i forrige bilde. Trykk på bakgrunnen på skjermen.', med: 'Det samme som i forrige bilde.',
          ord: [['Fokusskift', 'Fokus flyttes fra én ting til en annen mens kameraet står i ro.']], kamera: { fra: 'komp-dof-grunn', til: 'komp-dof-skift', t: 'Se fokus flytte seg' },
          hjelp: ['Vil ikke mobilen stille skarpt bak? Slå av portrettmodus og bruk vanlig fotomodus.'] },
        { id: '9-ramme', type: 'bilde', tittel: 'Ramme i rammen', ekstra: true, bilde: B('komp-ramme', 'Døråpningen blir en ramme rundt Ada. Vi står i mørket og kikker ut på henne, og hun vet kanskje ikke at vi er der.'),
          sta: 'Et par skritt inne i et rom, med modellen utenfor døra.', hold: 'På langs, i øyehøyde. Trykk på modellen så lyset blir riktig der.', med: 'Døråpningen, vinduet eller tingene på begge sider, og modellen inni.',
          ord: [['Ramme i rammen', 'Noe i bildet, som en dør eller et vindu, lager en ekstra ramme rundt motivet.']],
          hjelp: ['Slå av lyset i rommet der du står. Da blir kantene mørke, og rammen kommer tydeligere fram.'] },
        { id: '9-skriv', type: 'skriv', tittel: 'Tenk etter',
          rad: [R('komp-dof-grunn', 'Fokus foran'), R('komp-dof-skift', 'Fokus bak')],
          sporsmal: [
            { id: '9-fokus', t: 'Når du flytter fokus, flytter du også oppmerksomheten til den som ser. Hva er viktigst i hvert av de to fokusbildene dine?', start: ['I det første bildet er … viktigst, fordi …', 'Når fokus flyttes, …'],
              svar: 'I det første bildet er eplet på pulten viktigst, for det er det eneste som er skarpt. Når fokus flyttes, ser jeg henne som sitter bak, og da skjønner jeg at det er hun som stirrer på eplet.' } ] }
      ] },

    /* ================================================================ D */
    { nr: 10, del: 'D', tittel: 'Regissørstolen', niva: 'Kjerne', tid: 30, personer: 'To personer og en gruppe å teste på',
      kort: 'Velg to oppdrag og bruk alt du har lært til å løse dem med ett bilde hver.',
      bilde: 'regi-farlig',
      hvorfor: 'Til nå har du prøvd ett virkemiddel om gangen. En regissør bruker flere på én gang og vet hvorfor. Det skal du også få til her.',
      trenger: ['En medelev som er modell', 'En annen gruppe som kan gjette'],
      repeter: ['pause-3-regissor', 'Se regissørstolen i presentasjonen'],
      steg: [
        { id: '10-velg', type: 'velg', tittel: 'Velg to oppdrag',
          tekst: ['Les gjennom alle seks. Velg to som er ganske ulike, så får du prøvd flere virkemidler. Modellen kan gjerne spille med, men kameraet skal gjøre mest av jobben.'] },
        { id: '10-oppdrag1', type: 'oppdrag', nr: 0, tittel: 'Ta bildet til det første oppdraget' },
        { id: '10-oppdrag2', type: 'oppdrag', nr: 1, tittel: 'Ta bildet til det andre oppdraget' },
        { id: '10-test', type: 'tekst', tittel: 'La en annen gruppe gjette',
          tekst: ['Vis bildene til en annen gruppe, og la dem se på lista med de seks oppdragene. Klarer de å gjette hvilke to dere har løst?'],
          gjor: ['Ikke røp noe mens de ser.', 'Spør hva i bildet som fikk dem til å gjette det de gjorde.', 'Gjettet de feil? Ta bildet på nytt, og gjør ett av valgene enda tydeligere.'] },
        { id: '10-skriv', type: 'skriv', tittel: 'Forklar valgene dine',
          tekst: ['Nevn utsnittet, vinkelen og minst ett komposisjonsvalg for hvert bilde, og forklar hvorfor de gir akkurat denne virkningen.'],
          sporsmal: [
            { id: '10-svar1', t: 'Det første oppdraget', start: ['Jeg ville at personen skulle virke …', 'Derfor valgte jeg …', 'Det gjør at vi …'],
              svar: 'Jeg ville at Jonas skulle virke farlig. Derfor la jeg meg på gulvet og tok bildet i froskeperspektiv og halvnær. Da må vi se opp på ham, og han fyller mye av bildet. Jeg vippet også mobilen litt, og slukket lyset i gangen bak ham. Det gjør at bildet kjennes utrygt.' },
            { id: '10-svar2', t: 'Det andre oppdraget', start: ['Her ville jeg vise at …', 'Utsnittet er …', 'Plasseringen i bildet gjør at …'],
              svar: 'Her ville jeg vise at hun var helt alene. Utsnittet er ultratotal, og kameraet står øverst i trappa og ser ned. Hun står helt nede i hjørnet, og resten er tomt gulv. Vi ser gulvet før vi ser henne, og da skjønner vi hvor liten hun føler seg.' } ] }
      ],
      oppdrag: [
        { id: 'A', tittel: 'Farlig', t: 'Få personen til å virke farlig.', bilde: B('regi-farlig', 'Froskeperspektiv, mørkt lys og et bilde som heller. Bo står bare der, og likevel vil vi gjerne ha litt avstand.'),
          hint: ['Hvor må kameraet være for at vi skal føle oss mindre enn personen?', 'Gå tett på, så personen fyller mye av bildet.', 'Prøv å slukke lyset, eller la det bare komme fra den ene siden.'] },
        { id: 'B', tittel: 'Helt alene', t: 'Få personen til å virke helt alene.', bilde: B('regi-alene', 'Ultratotal, kamera høyt oppe og en stor, mørk plass rundt Ada.'),
          hint: ['Gå langt unna. Ultratotal eller total gjør personen liten.', 'Finn en stor, tom flate, og sett personen ut mot kanten.', 'Prøv ovenfra hvis det er en trapp i nærheten.'] },
        { id: 'C', tittel: 'Trygg og glad', t: 'Få personen til å virke trygg og glad.', bilde: B('opg-trygg', 'Halvnær og øyehøyde, som når du snakker med en venn. Lyset er godt, og det er luft rundt henne.'),
          hint: ['Hold kameraet i øyehøyde, så vi møter personen som en venn.', 'Halvnær er en fin avstand, omtrent som når vi prater sammen.', 'Finn mykt lys ved et vindu, og gi personen god plass i bildet.'] },
        { id: 'D', tittel: 'Stresset eller fanget', t: 'Få personen til å virke stresset eller fanget.', bilde: B('opg-fanget', 'Den mørke veggen og døra klemmer Ada inn fra begge sider. I tillegg heller bildet.'),
          hint: ['Ta bort blikkrommet, eller klem personen inn mellom to ting.', 'Ramme i rammen virker bra her, for eksempel en smal døråpning.', 'Et skråstilt kamera gir uro.'] },
        { id: 'E', tittel: 'Viktig, som en sjef', t: 'Få personen til å virke viktig, som en sjef.', bilde: B('opg-sjef', 'Kameraet er lavt, Ada står akkurat i midten, og bygget er likt på begge sider av henne.'),
          hint: ['Et kamera litt under øyehøyde er nok. Ligger du på bakken, blir det fort farlig i stedet for viktig.', 'Sett personen midt i et symmetrisk bilde.', 'Finn noe stort og ordentlig som bakgrunn, for eksempel hovedinngangen.'] },
        { id: 'F', tittel: 'Skjuler noe', t: 'Få seeren til å lure på hva personen skjuler.', bilde: B('opg-skjuler', 'Bo har ryggen til i halvmørket. Vi får ikke se ansiktet, og derfor begynner vi å lure.'),
          hint: ['Vis mindre enn vi har lyst til å se. Ansiktet kan være bortvendt, i skygge eller utenfor bildet.', 'Et ultranært bilde av en hånd bak ryggen kan være nok.', 'Prøv å kikke fram bak noe, så det ser ut som om vi spionerer.'] }
      ] },

    { nr: 11, del: 'D', tittel: 'Fotofortelling i fem bilder', niva: 'Fordypning', tid: 45, personer: 'To til fire personer',
      kort: 'Fortell en hel historie med fem bilder og ingen ord.',
      bilde: 'opg-fortelling-5',
      hvorfor: 'Når du ikke har lov til å bruke ord, må hvert bilde gjøre en jobb. Dette er akkurat det en regissør tenker på når en scene skal planlegges.',
      trenger: ['En eller to som spiller', 'Papir og blyant til skissen', 'En rekvisitt, hvis historien trenger det'],
      repeter: ['utsnitt-oppsummert', 'Repeter utsnittene i presentasjonen'],
      steg: [
        { id: '11-klar', type: 'historie', tittel: 'Velg en situasjon',
          tekst: ['Velg én av de tre, og bli enige om hva som skjer fra begynnelse til slutt. Prøv å si historien i to setninger. Trenger dere mange flere, er den for lang for fem bilder.'],
          valg: ['Noe er borte', 'Forsinket', 'En beskjed som endrer alt'] },
        { id: '11-plan', type: 'skisse', tittel: 'Lag en skisse',
          tekst: ['Tegn fem små ruter på et ark med strekfigurer i, eller fyll ut planen her. Slik er kravene:'],
          gjor: ['Det første bildet viser hvor vi er. Det kalles et etableringsbilde og er en total eller ultratotal.', 'Dere bruker minst tre ulike utsnitt og minst to ulike vinkler.', 'I minst ett bilde er komposisjonen et tydelig valg, for eksempel negativt rom, ledende linjer eller ramme i rammen.'],
          ord: [['Etableringsbilde', 'Et bilde som viser hvor vi er før handlingen starter.']],
          hjelp: ['Begynn med slutten. Hva skal vi sitte igjen med etter det siste bildet? Da er det lettere å finne ut hva vi må ha sett før.', 'Skissen trenger ikke være pen. Den skal bare vise hvor stor personen er i ruta, og hvor kameraet står.'] },
        { id: '11-bilde1', type: 'bilde', tittel: 'Bilde 1: Hvor er vi?', bilde: B('opg-fortelling-1', 'Vårt eksempel heter «Noe er borte». I det første bildet ser vi skoleplassen og Ada ved benken. Det kan være en helt vanlig dag.'),
          sta: 'Langt nok unna til at vi kjenner igjen stedet.', hold: 'På langs, som i alle de fem bildene.', med: 'Stedet og hovedpersonen.', ord: [ORD.ultratotal] },
        { id: '11-bilde2', type: 'bilde', tittel: 'Bilde 2: Hva skjer?', bilde: B('opg-fortelling-2', 'Vi er nærmere nå. Ada ser ned på en benk som er tom. Noe som skulle ligget der, er borte.'),
          sta: 'Nærmere enn i det første bildet.', hold: 'På langs. Velg en høyde som passer planen din.', med: 'Det som setter historien i gang.' },
        { id: '11-bilde3', type: 'bilde', tittel: 'Bilde 3: Hvordan reagerer personen?', bilde: B('opg-fortelling-3', 'Et nærbilde av ansiktet. Hun leter med blikket, og vi blir med på uroen.'),
          sta: 'Tett på.', hold: 'På langs, i øyehøyde.', med: 'Ansiktet, eller en detalj som røper en følelse.', ord: [ORD.naer] },
        { id: '11-bilde4', type: 'bilde', tittel: 'Bilde 4: Det blir verre', bilde: B('opg-fortelling-4', 'Fugleperspektiv og mye tom plass. Ada har lett overalt, og plassen virker større enn før.'),
          sta: 'Et sted som gir en ny vinkel.', hold: 'På langs, høyere eller lavere enn i de andre bildene.', med: 'Nok tom plass, linjer eller rammer til at komposisjonen forteller noe.', ord: [['Fugleperspektiv', 'Kameraet står høyt og ser ned.']] },
        { id: '11-bilde5', type: 'bilde', tittel: 'Bilde 5: Slutten', bilde: B('opg-fortelling-5', 'Bamsen sitter skarp i forgrunnen, og Ada går bort i bakgrunnen. Nå vet vi noe som hun ikke vet.'),
          sta: 'Der vi best ser det som avslutter historien.', hold: 'På langs. Trykk på det viktigste så det blir skarpt.', med: 'Det siste vi trenger å vite, eller noe vi kan lure videre på.',
          hjelp: ['En slutt trenger ikke være lykkelig eller tydelig. En åpen slutt er helt lov, så lenge den er med vilje.'] },
        { id: '11-test', type: 'tekst', tittel: 'La en annen gruppe gjette',
          tekst: ['Vis de fem bildene i rekkefølge uten å si noe. Be den andre gruppen fortelle historien høyt.'],
          gjor: ['Lytt uten å rette på dem.', 'Merk dere hvor de ble usikre.', 'Ta gjerne ett av bildene på nytt etterpå.'] },
        { id: '11-skriv', type: 'skriv', tittel: 'Tenk etter',
          sporsmal: [
            { id: '11-forsto', t: 'Forsto den andre gruppen historien? Hvilket bilde måtte de se for å forstå den?', start: ['Gruppen forsto …', 'De skjønte det først da …', 'Hvis vi skulle gjort det på nytt, …'],
              svar: 'Gruppen forsto at noe var borte, men de trodde det var en mobil. De skjønte det først da de så det siste bildet. Hvis vi skulle gjort det på nytt, ville vi vist bamsen i det første bildet også, helt i bakgrunnen.' } ] }
      ] }
  ];

  /* ---------- «Før du begynner» på landingssiden ---------- */
  var forst = [
    { id: 'start-samarbeid', tittel: 'Vi er to, og vi har avtalt hvem som gjør hva', tekst: 'Dere bytter på å være fotograf og modell. Oppgave 4 trenger tre, og oppgave 5 kan du gjøre alene.' },
    { id: 'start-kamera', tittel: 'Kameraet er klart', tekst: 'Slå på rutenettet i kamerainnstillingene, og slå av blitsen. Hold mobilen på langs, slik som et filmbilde. Gå nærmere i stedet for å zoome, for zoom gir dårligere bilde. Trykk på skjermen der du vil ha fokus, og hold fingeren inne hvis du vil låse fokus og lys.' },
    { id: 'start-mappe', tittel: 'Vi har laget et eget album til bildene', tekst: 'Da finner du dem lett igjen når du skal lage fotologgen.' },
    { id: 'start-personvern', tittel: 'Vi har lest reglene for personvern', viktig: true, liste: [
      'Ta bare bilder av medelever som har sagt ja.',
      'Ikke ta bilder av andre elever, lærere eller folk som går forbi.',
      'Bildene skal ikke legges ut på sosiale medier. De leveres bare i skolens læringsplattform.',
      'Slett bildene fra mobilen når oppgaven er levert.'] }
  ];

  /* ---------- fotologgen ---------- */
  var fotologg = {
    nr: 'fotologg', tittel: 'Fotologg', kort: 'Velg ut minst åtte bilder, forklar valgene dine og lever.', tid: 40, personer: 'Alene eller to sammen',
    bilde: 'opg-fotograf',
    hvorfor: 'Fotologgen er det du leverer. Her viser du at du kan bruke fagordene og forklare hvorfor et bilde virker som det gjør.',
    trenger: ['Bildene du har tatt', 'Svarene du har skrevet underveis (du finner dem lenger ned)', 'Et dokument eller en presentasjon der du kan sette inn bilder'],
    steg: [
      { id: 'logg-velg', type: 'tekst', tittel: 'Velg ut minst åtte bilder',
        tekst: ['Ta med minst to fra hver del: A (utsnitt), B (vinkler), C (komposisjon) og D (sett det sammen).'],
        gjor: ['Velg bilder der du har noe å si om valget ditt. De trenger ikke være de fineste.', 'Et bilde som ikke ble helt som planlagt, kan være godt å skrive om.'] },
      { id: 'logg-skriv', type: 'logg', tittel: 'Skriv om hvert bilde',
        tekst: ['Til hvert bilde skriver du hvilket virkemiddel du har brukt, med fagord, og så én eller to setninger om virkningen. Forklar hvorfor det virker slik.'],
        eksempel: 'Jeg tok bildet i froskeperspektiv og halvtotal. Fordi kameraet ser opp på Sara, virker hun stor og selvsikker, nesten litt skummel.' },
      { id: 'logg-sett-inn', type: 'tekst', tittel: 'Sett sammen fotologgen',
        tekst: ['Kopier teksten herfra, og lim den inn i et dokument eller en presentasjon. Sett inn hvert bilde ved siden av teksten som hører til.'], knapp: 'kopier' },
      { id: 'logg-sjekk', type: 'tekst', tittel: 'Sjekk før du leverer',
        gjor: ['Har jeg brukt riktige fagord?', 'Har jeg forklart hvorfor, og ikke bare hva?', 'Er alle personene på bildene med på at de blir levert?'] },
      { id: 'logg-lever', type: 'tekst', tittel: 'Lever, og slett bildene',
        tekst: ['Lever fotologgen i skolens læringsplattform. Når den er levert, sletter dere bildene fra mobilen. Husk albumet «Nylig slettet».'] }
    ]
  };

  var fagord = {
    'Utsnitt': ['ultratotal', 'total', 'halvtotal', 'halvnær', 'nær', 'ultranær'],
    'Vinkel': ['normalperspektiv', 'fugleperspektiv', 'froskeperspektiv', 'rett ovenfra', 'skråstilt kamera', 'over skulderen', 'subjektivt kamera'],
    'Komposisjon': ['tredjedelsregelen', 'blikkrom', 'negativt rom', 'symmetri', 'ledende linjer', 'forgrunn/mellomgrunn/bakgrunn', 'ramme i rammen', 'dybdeskarphet']
  };

  window.Film.oppgaver = { deler: deler, oppgaver: oppgaver, forst: forst, fotologg: fotologg, fagord: fagord, ALT: ALT };
})();
