# ART.md – kvalitetsløft for 3D-figurer, animasjon og miljø

Styringsdokument for «Filmens virkemidler». Tre byggere arbeider parallelt uten kontakt (figurer, miljø, bildestil), deretter en integrator. **§6 er kontrakten – den er bindende.** Der dette dokumentet og PLAN.md er uenige om pedagogikk, vinner PLAN.md. Der de er uenige om utseende, vinner ART.md.

Utgangspunktet er dokumentert i kartleggingen: referansebilder i scratchpad `kvalitet\baseline\` (ark-01 … ark-11). Dagens bilde er pedagogisk presist, men figurene er mannekenger av løse primitiver, ingenting lever når det står stille, verden slutter i en hard kant, og high-key brenner ut.

---

## 1. Stilvalg

### Vurderte retninger

| Retning | For | Mot |
|---|---|---|
| **A. Leire-/vinyldukke i modellby** («stop-motion-sett»): myke, avrundede former, matte materialer, myk gradientskygge, tynn mørk kontur på figurer og rekvisitter | Lys modellerer formen kontinuerlig – trepunkt, low-key, underlys og fargetemperatur leses bedre enn i dag. Store, enkle ansikter bærer uttrykk. Stive ledd og enkle former er *forventet* i en dukke, så prosedyrisk geometri ser villet ut. Alderen på publikum spiller ingen rolle: det ser ut som en filmmodell, ikke som en tegnefilm for barn. | Krever avrundet geometri (flere trekanter) og en god tonekurve. |
| B. Papirklipp/diorama | Billig, særpreget | Flate figurer har ingen form å lyse – dreper lysmodellering og fugle-/froskeperspektiv. Uakseptabelt for pensum. |
| C. Lavpoly med flat skygge | Nær dagens kode | Det er dette som allerede ser billig ut. Fasetter i ansikt ødelegger nærbilder og uttrykk. |

### Valg: A – «Dukkefilm-sett»

Hele verden skal se ut som et **fysisk miniatyrsett til en dukkefilm**, fotografert med ekte filmlys:

- **Former:** alt avrundet. Ingen flate topper, ingen skarpe 90°-kanter på figurer eller rekvisitter (fas eller radius ≥ 5 mm). Arkitektur får faste kanter, men med dybde (smyg, lister).
- **Flater:** matte, som malt leire og filt. Ingen blank plast. Glans bare på øyne, keramikk (kopp, suppe) og glass.
- **Skygge:** myk gradient med et svakt «trinn» (se §5.1) – ikke hard cel-shading.
- **Kontur:** tynn, mørk, farget kontur (ikke svart) på figurer og utvalgte rekvisitter. Aldri på arkitektur og bakke.
- **Farger:** dempet, varm verden (puss, stein, tre) – mettede figurer. Ada oransje, Bo blå: de er alltid de mest mettede flatene i bildet.
- **Ærlig lys (viktigste regel):** det finnes **ingen** falske lyseffekter på figurene – ingen fresnel-kant, ingen innebygd rim, ingen selvlysende hud, ingen bakt «ansiktslys». All lys/skygge på en figur kommer fra lysene i shot-dataene. Kantlys finnes bare når baklyset er på. Silhuett skal være helt svart når shoten sier det.

---

## 2. Figurdesign

### 2.1 Felles proporsjoner

Stilisert, men **låst til dagens ankerpunkter** slik at utsnitt og vinkler ikke må bygges om. Hodet blir større oppover og i bredden, mens øyne, hake og ansiktsfront står der de står i dag.

Alle mål er i figurens egen skala (multipliser med `S`: Ada 1, Bo 1,088). «Øye» = hodepivot.

| Mål | Dagens | Nytt | Merknad |
|---|---|---|---|
| Øyehøyde stående (A / B) | 1,58 / 1,72 | **uendret** | `eyeHeight`-formelen er låst (§6.3) |
| Øyehøyde sittende (A / B) | 1,22 / 1,327 | **uendret** | |
| Hake under øye | 0,12 | **0,12 (uendret)** | A: 1,46 |
| Hodetopp over øye (med hår) | 0,125 | **0,155** | A: 1,735. Bo med lue: 0,175, dusk til 0,215 |
| Hodebredde | 0,187 | **0,235** | uten ører |
| Hodedybde | 0,206 | **0,235**, front +0,100, bak −0,135 fra pivot | ansiktsfront i øyehøyde **må** være z = 0,100 ± 0,005 |
| Øyeavstand (senter–senter) | 0,082 | **0,088** | |
| Øyeeple (b × h) | 0,044 × 0,044 | **0,052 × 0,060** | begge øyne spenner 0,14 – fyller ultranært (bildebredde 0,169) |
| Hals | cylinder 0,11 | kort, r 0,042, synlig lengde 0,05 | |
| Skulderledd | ±0,205; 0,45 over hofte | **uendret** (høyde A 1,37) | PLAN sier 1,40 – dataene er stilt etter 1,37, så 1,37 er fasit |
| Overarm / underarm / håndsenter | 0,28 / 0,24 / +0,025 | **uendret** | quiz-c og ed-kont-hand avhenger av rekkevidden |
| Hofteledd | ±0,088; −0,03 | **uendret** | |
| Lår / legg | 0,42 / 0,41 | **uendret**; ankel 0,06 over sålen | |
| Fot (l × b × h) | 0,23 × 0,095 × 0,07 | 0,25 × 0,105 × 0,075, avrundet, lys såle | |
| Hånd | kule r 0,046 | vott-hånd 0,095 lang × 0,08 bred | ca. 15 % større enn realistisk |

Hode : kropp blir ca. 1 : 6 (i dag 1 : 7). Kroppen er lett pæreformet: myk skulderlinje som går over i overarmen uten glipe, smalere midje, bekken som bærer buksa.

### 2.2 Kroppsbygging

- **Stive segmenter med kuleledd** (ikke SkinnedMesh): hvert segment er en avrundet form (kapsel, lathe eller deformert kule), og hvert ledd dekkes av en kule i samme farge. Det gir aldri glipe og passer dukkestilen.
- **Torso:** lathe-profil eller deformert kapsel: bryst 0,36 bred × 0,22 dyp, midje 0,29 × 0,19, avrundet skulderparti som dekker skulderkula. Ingen flat topp.
- **Segmenter per figur:** bekken, mage (rygg), bryst, nakke, hode, 2 × (overarm, underarm, hånd, fingerblokk, tommel), 2 × (lår, legg, fot), pluss hår-/luedeler.
- **Geometri:** glatte normaler overalt. Ingen `flatShading`.
- **Budsjett:** ≤ 8 000 trekanter per figur i «høy» (hode ≤ 3 000), ≤ 3 500 i «lav» (halverte segmenttall). ≤ 22 tegnekall per figur uten kontur: slå sammen alt som sitter stivt sammen til **ett mesh per ledd** med vertexfarger (`look.merge`, §6.2).

### 2.3 Hender

Vott-hånd: håndflate (avrundet boks), **én fingerblokk** (fire fingre som ett avrundet stykke, hengslet ved knokene) og **tommel** (egen, hengslet). Tre håndformer, blandes numerisk 0–1:

| Form | Fingerblokk | Tommel | Brukes |
|---|---|---|---|
| `aapen` | 0,25 rad bøy | ut | standard, gange |
| `grep` | 1,3 rad | rundt | `hold` (kopp, ball, brev, telefon) |
| `peke` | 1,5 rad, men **egen pekefinger** rett fram (ekstra kapsel 0,075 lang) | over | pose `peke` |

Pekefingeren er et eget stykke som ligger skjult i fingerblokka når den ikke peker.

### 2.4 Ansikt (felles)

Ansiktet er **innfelt, ikke påklistret**. Ingenting stikker ut som nebb eller googly eyes.

- **Øyne:** hvite, lett flate eplesegmenter som ligger *i* en grunn øyehule (hodeformen går litt inn rundt øynene). Iris r 0,015 (Ada varm brun `#6b4226`, Bo mørk `#3a2a1c`), pupill r 0,0075 svart, alt som flate skiver/kalotter 1–2 mm foran det hvite. Et blankt hornhinnelag (`glossy`) gir **ekte** glanslys fra lysene – ikke et malt hvitt punkt.
- **Øyelokk:** øvre og nedre lokk per øye, i hudfarge, som kuleskall som roterer om øyets tverrakse. Øvre lokk 0 = helt åpent, 1 = lukket. Lokkene følger blikket litt (ser ned → øvre lokk senkes 30 %).
- **Bryn:** avrundede, lett buede kapsler (ikke bokser), 0,045 lange, 0,009 tykke, 4 mm foran panna. Roterer, løftes, og kan trekkes sammen (x-forskyvning).
- **Nese:** liten, myk kul (deformert kule 0,022 bred × 0,026 høy × 0,02 fram), samme hud, ett trinn mørkere på undersiden via vertexfarge.
- **Munn:** en **flat munnform i ansiktets plan** – ikke bokser. Bygges som en buet stripe (8–10 segmenter) for hver leppe, lagt 1 mm utenpå hodeformen, der kontrollpunktene flyttes hver gang uttrykket endres: munnviker opp/ned (`curve`), bredde (`width`), åpning (`open`). Bak ligger en mørk munnhule og en lys tannstripe som bare synes når `open` > 0,15. I profil skal munnen ikke stikke mer enn 3 mm ut.
- **Kinn:** svak rødme som vertexfarge eller en svak skive (opasitet ≤ 0,25). Ikke emissive.
- **Ører:** små, avrundede, med en fordypning antydet i vertexfarge.

**Uttrykk (MOODS):** `noytral` skal være *helt* uttrykksløs (Kulesjov): rett munn, bryn vannrett, lokk 15 % nede, ingen asymmetri.

| Mood | Bryn | Lokk | Munn | Annet |
|---|---|---|---|---|
| `noytral` | vannrett | øvre 0,15 | rett, lukket | – |
| `glad` | løftet, lett buet | øvre 0,2, **nedre 0,35 (smiløyne)** | bred, viker opp, 0,15 åpen, tenner synes | kinn løftes 2 mm |
| `trist` | indre ende opp | øvre 0,35 | smal, viker ned | hode 4° ned, blikk litt ned |
| `redd` | høyt løftet, indre ende opp | øvre 0 (vidåpent, hvitt synes over iris) | liten, åpen oval | pupill 20 % mindre |
| `sint` | senket, trukket sammen, indre ende ned | øvre 0,3, nedre 0,25 | smal, viker ned, sammenpresset | hode 3° ned |

Uttrykkene må kunne skilles fra hverandre i **halvnært** (85 mm, 2,5 m) – ikke bare i nærbilde.

### 2.5 Ada (kind `A`, S = 1)

- **Silhuett:** hestehale høyt bak, synlig i profil og bakfra. Smal, rett holdning.
- **Hår:** mørk kastanje `#3b2417`. Kalott som følger hodet 8 mm utenpå, med **sideskilt pannelugg** (tydelig asymmetrisk kant i panna, ikke rett pottekant), to lokker foran ørene, og hestehale i tre ledd (0,06 + 0,07 + 0,06) som svinger (§3.7). Gul strikk `#ffb000`.
- **Klær:** oransje genser `#e4572e` med rund hals og myk ribbekant nede og på ermene (ett trinn mørkere `#c9471f`). Ermene går til håndleddet (hele armen i genserfarge, bare hånda er hud). Mørk blå bukse `#2c3140`. Joggesko `#1c1e23` med kremhvit såle `#efe9dc`.
- **Hud:** `#e8b28a`.

### 2.6 Bo (kind `B`, S = 1,088)

- **Silhuett:** lue med dusk og ryggsekk – gjenkjennelig bakfra og over skulderen. Bredere og tyngre enn Ada (bryst 5 % bredere).
- **Lue:** mørk grå `#2b323c`, avrundet strikkelue med **tykk, myk brett** (torus-/lathe-form med ≥ 32 segmenter, glatte normaler – retter skyggefeilen i dagens brett). Sennepsgul dusk `#c9a227`, r 0,035. Litt mørkt hår `#2a1d15` synlig i nakken og ved ørene, formet som en del av luekanten (ingen løs skive som gir svart strek langs kinnet).
- **Klær:** blå jakke `#3a86c8` med krage og glidelåsstripe (mørkere `#2f6fa6`), mansjetter. Brun bukse `#3d372d`. Støvler `#2a2420` med lys såle.
- **Ryggsekk:** olivengrønn `#3f5a3a`, avrundet, med lomme, topplokk og to stropper som følger brystet (ikke svevende bokser). Sekken sitter på bryst-leddet og gynger 1–2° etter kroppen i gange.
- **Hud:** `#c08a60`.

### 2.7 Andre kinds

Bare A og B brukes. `FilmFigures.KINDS` er en tabell (`{ S, colors, hair, extras }`) slik at en tredje figur kan legges til senere, men ingen skal bygges nå.

### 2.8 Ting i hånda

`kopp`, `brev`, `ball`, `telefon` beholdes som `holdItems` i **høyre** hånd, i samme stil som rekvisittene i verden (samme farger og mål som `W.props.kopp` og `W.props.ball`: kopp r 0,04 × h 0,095, ball **r 0,11**). Hånda bruker `grep`. Tingen holdes vannrett uansett armvinkel.

---

## 3. Rigg og animasjon

### 3.1 Skjelett

```
root (verdensposisjon, rotY)
└ sg (skala S)
  └ hips                (pos.y = P.hip, pos.z = P.hipZ)   ← this.hips
    ├ spine             (mage; tar 40 % av lean)
    │ └ chest           (bryst; tar 60 % av lean)         ← this.torso (alias)
    │   ├ neck
    │   │ └ head        (pivot i øyehøyde)                ← this.head
    │   │   ├ eyeL/eyeR (iris+pupill-gruppe, lokk)
    │   │   ├ brynL/R, munn, hår/lue (+ hestehale-ledd)
    │   ├ shoulderL/R → elbowL/R → handL/R → fingerblokk, tommel, pekefinger
    │   └ (Bo) ryggsekk
    └ hipJointL/R → kneeL/R → ankleL/R (fot)
```

**Låst geometri:** når `walk = run = 0` og idle = 0 skal hodepivoten ligge i `hips + 0,66` langs kroppens lean-akse, slik at verdenshøyden blir nøyaktig `(P.hip + 0,66·cos(P.lean))·S` (± 3 mm). Fordel lean på spine/chest slik at dette holder (f.eks. ved å regne ut chest-pivotens posisjon fra formelen i stedet for å stole på kjeden).

### 3.2 Determinisme (ufravikelig)

Alt figuren viser skal være en **ren funksjon av `(a, ctx.time)`** – samme inndata gir samme piksler. Ingen `Math.random()` uten fast frø, ingen `Date.now()`, ingen integratorer som husker forrige bilde. Unntak: det dempede laget i §3.7, og det er **av** når `ctx.snap` er sann. Grunn: snapshot må være lik det levende bildet (dissolve), og Kulesjov-shoten må gi identisk ansikt hver gang.

### 3.3 Idle (pust, vekt, mikrobevegelser)

Styres av `ctx.idle` (0–1; integratoren setter 0 i klippemodus, snapshot og ved redusert bevegelse).

- **Pust:** bryst skaleres 1,2 % i z og løftes 2 mm, skuldre 1,5 mm opp, periode 3,6 s (Ada) / 4,3 s (Bo). Hodepivoten skal ikke flytte seg mer enn 3 mm.
- **Vektforskyvning (bare stående):** hoftene siger ±8 mm sideveis og 1,5° i roll med periode ca. 9–13 s (sum av to sinuser med inkommensurable perioder, ulik fase per kind). Føttene står stille – beina kompenserer med IK (§3.5).
- **Hode:** ±1° drift.
- **Armer:** ±1,5° svai, etterslep 0,3 s etter brystet.
- Sittende: bare pust og hodedrift.

### 3.4 Øyne, blunk og blikk

- **Blunk** (når `ctx.blink`): deterministisk tidsplan fra `ctx.time` – del tiden i vinduer på 2,6 s, og plasser ett blunk per vindu på et tidspunkt gitt av en hash av (vindusnummer, kind); hvert 5. vindu får dobbeltblunk. Et blunk varer 0,14 s (lukk 0,05, åpne 0,09). Blunk også når blikkmålet flytter seg mer enn 25° (utledes av `a.lookPt` mot hoderetning – ikke av historikk).
- **Sakkader** (når idle > 0): hvert 1,2–2,4 s hopper blikket 1–2° til et nytt punkt rundt målet og holdes der. Hopp, ikke glid. Hash-styrt som blunk.
- **Blikkfordeling** mot `a.lookPt` med vekt `a.lookW`:
  1. **Øyne først:** inntil ±28° yaw og ±18° pitch tas av øynene (iris/pupill-gruppa flyttes over øyeeplet).
  2. **Hode:** 65 % av totalvinkelen, klemt til ±72° yaw (1,25 rad) og ±35° pitch – samme grenser som i dag.
  3. **Bryst:** 15 % av yaw (maks ±12°) når vinkelen er over 30°. Ikke når figuren sitter.
  - Summen skal treffe målet: øynene tar resten etter hode og bryst. Ved `look: 'kamera'` skal pupillene peke synlig mot kamera i nærbilde.
  - `lookW = 0` → hode rett fram, øyne sentrert.
- **Vergens:** ingen (parallelle øyne), unntatt at begge irisene klemmes slik at de aldri forsvinner helt bak lokk/øyekrok.

### 3.5 Gange og løp

Motoren leverer `a.phase` (2π per hele syklus = to skritt, knyttet til tilbakelagt avstand: `STRIDE_WALK` 1,35 m, `STRIDE_RUN` 2,3 m), og vektene `a.walk`, `a.run` (0–1). Figuren flyttes av motoren langs `walkPath`; figuren selv animerer bare kroppen.

- **Fotplanting uten gli:** i standfasen flytter foten seg bakover i rotas rom med nøyaktig `stride/2π` meter per radian fase, så den står stille i verden. Standfase 60 % av syklusen i gange, 35 % i løp (svevfase). I svingfasen løftes foten i en bue (gange 0,07 m, løp 0,16 m) med hælen opp først.
- **To-ledds IK** for beina (hofteledd → kne → ankel) analytisk (cosinussetningen). Kneet peker alltid framover. Foten ruller: hælisett (+15°), flat, tåfraspark (−25°).
- **Vektoverføring:** hoftene ned 2,5 cm ved dobbelt-stand og opp midt i standfasen; sideveis ±1,5 cm mot standbeinet; bekkenrotasjon ±6° yaw med svingbeinet, **motrotasjon i bryst** ∓5°; bekkenroll ±3°.
- **Armer:** svinger i motfase til beina, albuen bøyes mer på framsving (gange 15–35°, løp fast ca. 85°). Hender `aapen`, i løp halvt `grep`.
- **Løp:** foroverlent 10–12°, større løft, landing på forfot, hodet stabilt (halvparten av hoftenes vertikale utslag motvirkes i nakken).
- **Blanding:** `walk`/`run` 0–1 blander alle utslag mot basisposen `P`, slik at inn- og utgang av gange er myk. Ved `walk < 0,05` står begge føtter plantet.
- **Snu på stedet:** når integratoren leverer `a.turn` (≠ 0) tar figuren små tripp på stedet, med trippfase utledet av `a.rotY` (ett tripp per 40°) – deterministisk. Hodet leder: hodet dreies 10–15° foran kroppen i dreieretningen.
- **Med ting i hånda:** høyre arm holder tingen stille (maks ±2° svai), venstre svinger som vanlig.

### 3.6 Poser

`POSES` beholder dagens seks navn og dagens verdier for `hip`, `hipZ` og `lean` (ellers endres øyehøyden). Byggeren kan finjustere armer og bein og legge til **nye numeriske nøkler** (f.eks. `spine`, `headTilt`, `handL`, `handR`, `footL`, `footR`, `armTwistL/R`). Alle nøkler må finnes i alle poser, være tall og tåle lineær blanding.

- `staa`: ikke stram givakt – armer 4° ut fra kroppen, albuer 8° bøyd, føtter 6° utover.
- `sitte`: rygg lett krum, underarmer hviler mot lår/bordkant, føtter flatt i bakken.
- `peke`: høyre arm fram, hånd `peke`, bryst dreid 8° mot pekeretningen, venstre arm avslappet. Pekefingertuppen må nå minst 0,62 m foran og 0,32 m til siden for skulderen i høyde 1,05 (ed-kont-hand).
- `huke`: hæler løftet, knær ut, underarmer på knærne.
- **Ny overgangspose `reise`** (halvveis mellom sitte og stå: hofte fram og 0,25 opp fra sittehøyde, lean 0,45 fram, hender mot lår). Integratoren bruker den som mellomstasjon så figuren ikke går gjennom stolen.

### 3.7 Etterslep og sekundærbevegelse

Analytisk der det går, dempet lag bare i levende modus:

- **Analytisk (alltid):** hestehale og dusk svinger med gangfasen (hestehale ±14° i gange, ±25° i løp, 0,4 rad faseforsinkelse nedover leddene), sekken gynger, hodet nikker 1,5° i motfase.
- **Dempet lag (bare når `ctx.snap` er usann og `ctx.dt` > 0):** hestehale, dusk og armer får en kritisk dempet fjær (halveringstid 0,12–0,2 s) som reagerer på endring i hodets og brystets rotasjon. Laget skal falle til ro mot den analytiske posen på under 0,6 s, klemmes til ±20°, og **nullstilles** når `ctx.snap` er sann eller `dt` > 0,2.
- **Uttrykksskifte:** integratoren blander `M` lineært. Figuren former kurven selv: bryn og lokk leder (bruker blandingsverdien direkte), munnen følger med en ease-in (kvadrert vekt er ikke mulig uten å kjenne vekten – derfor gjøres dette av integratoren, se §6.5 punkt 9).

### 3.8 Tale

`a.speak` (0–1): kjeve/åpning fra en deterministisk «stavelsesrytme» av `ctx.time` – sum av tre sinuser (5,1 / 7,7 / 11,3 Hz) gjennom en terskel, slik at munnen **lukker helt** mellom stavelser, og bredden varierer i motfase med åpningen (o-form mot e-form). Hodet nikker 0,5–1° i takt, brynene løftes på hver 4.–6. stavelse. Ikke flappende sinus.

### 3.9 Animasjonsprinsipper

- **Anticipation:** før gange starter (walk 0 → 0,15) senkes hoftene 1,5 cm og vekten flyttes til standbeinet. Før `peke` trekkes skulderen 3° tilbake de første 15 % av blandingen (integrator, §6.5).
- **Ease:** ingenting starter eller stopper lineært. Poser blandes med smoothstep (integrator).
- **Overlap / follow-through:** hode før kropp ved snuing; arm, hår, dusk, sekk etter kropp.
- **Kamera:** kameraovergangene (`camPathFor`, `lerpState`) røres ikke – de skal være like myke som i dag. Ingen figurbevegelse skal gi rykk i `follow`-shots: `root`-posisjonen settes fortsatt bare av motoren, og all vugging skjer under `hips`.
- **Redusert bevegelse (`prefers-reduced-motion`):** idle = 0, blunk av, sakkader av, dempet lag av. Gange, tale og uttrykk virker som normalt.

---

## 4. Miljø og rekvisitter

Ett sammenhengende sett: **plassen foran skolebygget** en høstdag, med kafébord, allé, rommet bak døra og et lysstudio. Alle ankerpunkter, mål og navn fra kartleggingens §3.3 og `shots.world` er låst (§6.4).

### 4.1 Faste regler

- **Symmetri:** fasaden og alt som står foran den innenfor |x| < 12 og z < −6 er speilsymmetrisk om x = 0 (benken er eneste unntak, som i dag).
- **Rene soner – ingen nye objekter:** plassirkelen (r 5,2), gangveien i alléen (|z| < 2,2 for x 4–34), 1,2 m rundt bord og benk, døråpningen og 3 m foran den, og studioområdet.
- **Alléen:** lyktene står nøyaktig der de står (x = 6, 10 … 30; z = ±2,5; lyktehode i høyde 4,0; fot ved bakken). Ledende linjer-overlegget er kodet mot disse.
- **Ingen små, kontrastrike detaljer bak hodehøyde** (1,3–1,9 m) på fasaden mellom vinduene: nærbildene trenger rolig bakgrunn.
- **Fargeverdier:** verden holder seg i mellomtoner (lyshet 35–70 %), metning under 35 %. Bare figurer, krukkeplanten, gravlyset og vinduslys om natta får sterkere farge.

### 4.2 Bakke og horisont

- **Bakke:** stor skive (r 60) i stedet for firkantplan. Canvas-tekstur 1024² med brostein i **uregelmessig forband**, flekker, fuger og 6–8 % lyshetsvariasjon per stein; gjentas maks 8 × 8, pluss en stor, svak «skitt»-variasjon (512², gjentas 1 ×) multiplisert inn via vertexfarger eller et andre kart.
- **Plassen:** radiært lagt stein (konsentriske ringer) med tydelig kantring – fortsatt r 5,2.
- **Gangveien:** lysere heller, kantstein langs z = ±2,0.
- **Horisonten skjules:** bakken toner til tåkefargen fra r 35 til r 55 (vertexfarge/alfa mot `fog`), og rundt hele settet står en **kulissering** i avstand 34–46 m: lave nabobygg (enkle bokser med saltak, 6–11 m høye), trerekker og en lav mur, i 2–3 dybdelag som blir lysere/blåere bakover (luftperspektiv). Mot +Z og −X, der det i dag er tomt, skal det alltid være kulisser i bildet. Ingen kulisser nærmere enn 26 m fra origo.
- **Himmel:** kuppel (r 90, `fog: false`, lag 3) med vertikal gradient: horisontfarge = miljøets `bg`, senit mørkere/mettet. 6–9 myke, flate skyer (canvas-tekstur) for dag og skumring. Stjerner (ett `Points`-objekt, ≤ 300) som tones inn med `night`. Sola tegnes ikke.

### 4.3 Bygget

- Samme hovedmål: fasadeplan z = −9, x −12…12, høyde 7, døråpning |x| < 0,6, h 2,3.
- **Puss** med svak canvas-tekstur (sjatteringer, ikke mønster), sokkel i mørkere stein, gesims med profil, hjørnekvadre, takrenne og to nedløpsrør (x = ±11,6).
- **Vinduer med dybde:** 0,14 m smyg, karm, midtpost og sprosser, vindusbrett; glass med svak gradient og gardin antydet. Samme plassering og antall som i dag (8 × 2 + midtvindu). `W.windowMats` må fortsatt virke: glasset får emissive som motoren skrur opp om natta – gjør kveldslyset varmt (`#ffc978`) med 3–4 vinduer i en litt annen tone eller mørke (fast, symmetrisk fordelt).
- **Dør:** tofløyet karm med overlys, tre trinn er *ikke* lov (figurene går i y = 0) – bruk en flat terskel. Dørbladet (`dor`) som i dag: åpent, rotY 1,75, håndtak i høyde 1,05 ved [-0,6; 1,05; −8,85].
- **Klokke** (`klokke`) i [0; 3,4; −8,9]: r 0,45, hvit skive med tallstreker (canvas), mørk ring, to visere (`W.clockHands.h/.m`), liten sekundprikk i sentrum. Må være lesbar på 65–85 mm (ed-blikk-*).
- **Rommet bak døra:** x ±3, z −9…−13, h 3. Mørkt, men ikke tomt: gulvlist, tregulv (canvas), en dør/ramme på bakveggen og en knaggrekke på sideveggen – alt i mørke verdier, så `komp-ramme` og silhuetten i `quiz-g` holder. Ingenting i siktlinja gjennom døra mellom y 0 og 2,3 innenfor |x| < 0,7.

### 4.4 Alléen

- Lykter: slank stolpe med fot, hals og **glasslykt** (emissive kjerne i `W.lampHeads` + mørk kappe). Samme høyder.
- **Trær** i z = ±4,6 mellom lyktene (x = 8, 12 … 28): stamme + 3–4 sammenslåtte, avrundede bladklumper i høstfarger (dempet oker/rust/oliven). Kronebunn ≥ 3,2 m, så linjene i `komp-linjer` forsterkes, ikke dekkes.
- 8–12 løse blader på bakken utenfor gangveien (instansert, flate). Ingen fallende blader.

### 4.5 Rekvisitter

Alle 18 navn beholdes (§6.4). Avrundet, samme stil som figurene, kontur på de som er merket K.

| Id | Design |
|---|---|
| `bord` K | rundt kafébord, topp i 0,75, r 0,45, støpejernsfot med tre bein |
| `stolV`, `stolO` K | kaféstol med buet rygg, sete i 0,45; setet må passe pose `sitte` (hofte 0,5 over bakken etter dagens `POSES.sitte.hip`) |
| `kopp` K | hvit keramikk (`glossy`), skål under, mørk kaffe |
| `krukke` K | terrakotta med kant, avrundet busk av 5–7 sammenslåtte klumper; totalhøyde 0,9 |
| `benk` K | parkbenk med spiler og støpejernsgavler |
| `brev` K | konvolutt med klaff og frimerke |
| `sokkel` | enkel, matt søyle, topp 0,82; nøytral grå |
| `suppe` K | dyp tallerken med damp-fri suppe, skje ved siden av |
| `bamse` K | sittende bamse, avrundet, lys snute, knappeøyne |
| `gravlys` K | rød gravlykt i glass med lokk; flamme (`userData.flame`) og glød-sprite som i dag |
| `ball` K | r **0,11**, kremhvit med to buede sømmer |
| `maane` | flat skive r 2,5 (uendret form og plassering), canvas-tekstur med svake kratere, `fog: false`, pluss svak glorie-sprite |
| `lykt1` | som allélyktene |
| `dor`, `klokke` | se §4.3 |
| `skinner`, `kran` | beholdes enkle (ingen shot bruker dem) |

### 4.6 Studio

Vegg (`W.wall`, `W.wallMat`, 10 × 5,2) får en **hulkil**: myk overgang mellom vegg og gulv (kvartsirkel r 0,6) i samme materiale, så studioet ser ut som et fotostudio. Veggflaten i z = `wallZ` må fortsatt være plan fra y 0,6 og opp – skyggeformen i `lys-hardt`/`lys-mykt` leses der. Gulvet i studio: matt, mørk grå.

### 4.7 Atmosfære (sparsomt)

- Tåke: som i dag (lineær, fra `ENVS`).
- `W.haze` (additiv sprite) beholdes for motlys.
- Skumring/natt: myk lysglorie (sprite) rundt hvert lyktehode og 20–30 sakte svevende støvkorn i lyktelyset nær plassen (ett `Points`, lag 3, bare «høy»). Ingen lysstråler som geometri.
- Natt: **flere lyktelys uten flere lyskilder**: fortsatt bare to `PointLight`. De andre lyktene får en lys «pøl» på bakken som additiv, myk skive (canvas-gradient) rett under seg, styrt av `lamps`.

### 4.8 Budsjett

≤ 45 000 trekanter og ≤ 70 tegnekall for hele verden i kamerabildet («høy»). Vinduer, lykter, trær, kulisser: sammenslått per materiale eller `InstancedMesh`. Skyggekastere: bare bygget, lykter, trær, rekvisitter – ikke bakke, himmel, kulisser, blader.

---

## 5. Bildestil og rendering

### 5.1 Materialmodell

- **Grunnmateriale: `MeshToonMaterial` med mykt gradientkart** (rolle `clay`). Gradientkartet er 64 × 1, lineært filtrert, og beskriver kurven fra skygge til lys:
  - 0,00–0,30: skyggesone, stiger slakt fra 0,00 til 0,10
  - 0,30–0,52: **myk terminator**, stiger fra 0,10 til 0,62
  - 0,52–1,00: lyssone, stiger slakt fra 0,62 til 1,00
  
  Altså en gjenkjennelig «kjerneskygge»-kant, men ingen harde trinn. Kravet er at en kule belyst med key + fill 0,07 viser tydelig lysside, terminator og en svak, men synlig fyllside. Kurven kan justeres ± av bildestil-byggeren mot testkula.
- **Ingen spekulær glans** unntatt rolle `glossy` (`MeshPhongMaterial`, shininess 60, specular `#444`) for øyne, keramikk, glass.
- **Ingen falsk rim/fresnel** (§1, «ærlig lys»).
- **Billig AO:** mørkere vertexfarger i kroker (under hake, armhule, mellom bein, under gesims) – maks 15 % mørkere, og **kontaktskygger** (§5.3).
- **«Lav»:** de samme rollene gir `MeshLambertMaterial` (ingen gradientkart). Farger og kontur beholdes.

### 5.2 Kontur

- **Invertert skall** (bakside-mesh utvidet langs normalen i vertex-shaderen), bare på figurer, ting i hånda og rekvisitter merket K.
- Tykkelse: ca. 1,6 px ved 1080p, regnet i skjermrom (skaler med klipp-w), men **aldri mer enn 5 mm i verden** (ellers blir ultranært klumpete) og aldri under 0,6 px.
- Farge: mørk, mettet variant av eierens farge (farge × 0,28), ikke svart. Uopplyst (`MeshBasic`-lignende), `toneMapped: false`, **påvirkes av tåke**, kaster ikke skygge.
- Konturen toner ut med eieren (opasitet) og ligger på samme lag.
- Konturen gjør ingenting med lysmodelleringen, og i silhuettshots er den usynlig mot den svarte figuren – riktig.
- I «lav» beholdes konturen (den er billig og redder lesbarheten uten skygger).

### 5.3 Skygger

| Nivå | Sol | Key-spot | Type | Kontaktskygger |
|---|---|---|---|---|
| høy | 2048² | 1024² | `PCFSoftShadowMap` | av (ekte skygger) |
| middels | 1024² | 1024² | `PCFShadowMap` | av |
| lav | ingen | ingen | – | **på** |

- **Kontaktskygge:** myk, mørk oval (canvas-gradient, `MeshBasic`, multiply-aktig med `opacity` ≤ 0,45, `depthWrite: false`) under hver figur og rekvisitt. Bare synlig i «lav». Skal ikke vises i studio-miljøet når ambient < 0,05 (integrator skrur av via `look.setBlobStrength`).
- **Skyggekart oppdateres bare når noe har endret seg** (integrator): overgang, `move`, gange, lysendring. Ved ren idle oppdateres de høyst 10 ganger i sekundet.
- `bias`/`normalBias` stilles av look.js slik at avrundede former ikke får akne (mål: ingen striper på Bos luebrett i `ed-sms-bo-naer`).
- `lys-hardt` mot `lys-mykt` må fortsatt gi tydelig forskjell: key-skyggens `radius` styres som i dag (1 + 7·soft); med PCFSoft må look.js eksponere `look.shadowSoftness(light, soft)` som gir samme lesbare forskjell.

### 5.4 Tonemapping og farge

- Lineær arbeidsflyt, sRGB ut. **Egen tonekurve «Film»**: lineær opp til 0,55, deretter myk skulder som når 1,0 ved ca. 4,0. **Ingen tå** – svart forblir svart (silhuett, low-key). Svak metningsbevaring i skulderen (bland 30 % mot luminans-tonemappet farge) så oransje genser ikke blir gul i high-key.
- Kurven finnes ett sted (look.js) og brukes i begge tegneveier: som `CustomToneMapping` når det tegnes rett til skjerm, og som GLSL-funksjon i etterbehandlingen når det tegnes via RT (§6.2).
- Eksponering 1,0. Dagens lysverdier i shots.js skal ikke måtte endres.
- Resultat: high-key blir lyst og luftig med tegning i ansiktet, i stedet for flatt hvitt.

### 5.5 Etterbehandling

Bare i «høy» og «middels», i samme pass som dagens DOF-/sRGB-shader:

- **Vignett:** 0,12 (svak mørkning i hjørnene). Av i oversikten.
- **Korn:** av som standard (ville brutt piksel-identitet).
- **Bloom:** nei. Glød løses med sprites (lykter, gravlys, måne).
- **DOF:** som i dag.

### 5.6 Kvalitetsnivåer og budsjett

| | høy | middels | lav |
|---|---|---|---|
| pixelRatio | ≤ 2 | ≤ 1,25 | 1 |
| Materialer | toon | toon | lambert |
| Kontur | på | på | på |
| Skygger | PCFSoft 2048/1024 | PCF 1024/1024 | kontaktskygger |
| MSAA | 4 | 2 | av (konturen demper trapper) |
| Etterbehandling | tone + vignett + DOF | tone + DOF | tonekurve via renderer; DOF bare på `komp-dof-*` |
| Figurdetalj | full | full | halverte segmenter |
| Partikler/støv | på | av | av |
| Idle-takt | 60 b/s | 30 b/s | 30 b/s |

- **Mål:** ≤ 16 ms per bilde på integrert grafikk (Intel UHD/Iris-klasse) i «høy» ved 1600 × 900, delt visning. «Lav» ≤ 16 ms i programvare-WebGL (SwiftShader) i kameravisning.
- **Totalt i «høy»:** ≤ 65 000 trekanter (uten konturskall), ≤ 170 tegnekall per bilde i kameravisning, ≤ 70 materialinstanser.
- **Auto-nedskalering:** høy → middels → lav (i dag høy → lav). Terskel som i dag (snitt > 40 ms over 30 bilder), to trinn.
- Skyggekart-sparingen i §5.3 er det største enkelttiltaket og skal på plass før nye modeller vurderes for ytelse.

### 5.7 Oversikten (hjelpevisningen)

- Tegnes med samme verden og figurer, men: ingen himmelkuppel, ingen tak, ingen støv (lag 3), ingen vignett, ingen DOF.
- Hjelpeobjekter (kamera, pyramide, rigger, lamper, bane) bruker rolle `helper`: uopplyst, `toneMapped: false`, uten kontur, alltid like sterke farger uansett miljø. Dagens farger beholdes.
- Kulisseringen ligger langt ute og skal ikke påvirke oversiktskameraets automatiske innramming (den rammer inn etter egne punkter – ikke endre det).
- Figurene i oversikten skal fortsatt skilles på farge alene (oransje/blå) fra 30 m.

---

## 6. TEKNISK KONTRAKT

Tre nye filer, klassiske skript (IIFE, `'use strict'`, ingen `import`, ingen `eval`, ingen nettressurser, ingen inline-avhengighet til DOM ved lasting). Three.js sendes inn som parameter `T` – ingen fil skal lese `window.THREE` ved lasting. Kode og kommentarer på norsk som resten av prosjektet, ES5-stil (`var`, `function`) som i stage3d.js.

### 6.1 Filer, globale navn, rekkefølge

| Fil | Global | Bygger |
|---|---|---|
| `js/look.js` | `window.FilmLook` | bildestil |
| `js/figures.js` | `window.FilmFigures` | figurer |
| `js/world.js` | `window.FilmWorld` | miljo |

Hver fil setter også `window.Film = window.Film || {}` og `Film.look` / `Film.figures` / `Film.world` til samme objekt. Hver har `VERSION: 1`.

Rekkefølge i `index.html` og `prove.html` (alle `defer`):

```
vendor/three.global.js
js/look.js
js/figures.js
js/world.js
js/shots.js
js/stage3d.js
… (editing.js, deck.js / prove.js)
```

figures.js og world.js må **ikke** kreve at look.js er lastet ved lasting – de får en look-instans som parameter ved bygging.

### 6.2 look.js – `FilmLook`

```js
FilmLook.VERSION = 1
FilmLook.LEVELS  = ['low', 'medium', 'high']
FilmLook.LAYERS  = { WORLD: 0, HELPERS: 1, HIDDEN_ACTOR: 2, CAMERA_ONLY: 3 }
FilmLook.create(T, opts) → look      // opts: { quality: 'low'|'medium'|'high' }
```

**Lag (uendret betydning):** 0 = verden og figurer; 1 = hjelpeobjekter, bare oversikten; 2 = figurer med `hideInCamera`; 3 = bare kamerabildet (tak, himling, himmelkuppel, støv). Kontur og kontaktskygge ligger alltid på samme lag som eieren (de er barn av eieren, så `traverse` tar dem med).

**En `look`-instans** (én per Stage; eier alt den lager og rydder det i `dispose`):

```js
look.T                      // Three
look.quality                // 'low' | 'medium' | 'high'
look.detail                 // 1 (høy/middels) eller 0.5 (lav) – segmentfaktor for geometri

// --- Materialer ---------------------------------------------------------
look.mat(role, color, opts) → Material
//   role:  'clay'    standard matt flate (figurkropp, rekvisitter, arkitektur)
//          'skin'    hud (som clay, ørlite varmere skyggeside)
//          'cloth'   tøy (som clay)
//          'hair'    hår/lue
//          'ground'  bakke/gulv (mottar skygge, ingen kontur)
//          'glossy'  blank: øyne, keramikk, glass (Phong)
//          'emissive' selvlysende flate som fortsatt tar lys (lyktehode, vindusglass)
//          'unlit'   MeshBasic (måne, flamme, himmel, glød)
//          'helper'  MeshBasic, toneMapped:false (oversiktens hjelpeobjekter)
//   color: hex-streng eller tall. Med opts.vertexColors brukes '#ffffff'.
//   opts (alle valgfrie):
//     own: false            true = egen instans (må brukes for alt som skal tones ut/inn
//                           hver for seg: figurer og hver Prop). false = delt/cachet på
//                           (role, color, opts).
//     vertexColors: false
//     map: null             THREE.Texture
//     emissive: null, emissiveIntensity: 0
//     transparent: false, opacity: 1, depthWrite: true
//     side: 'front' | 'back' | 'double'
//     fog: true
//     blending: 'normal' | 'additive'
//   Returnerer alltid et materiale med .color, .opacity, .transparent, .depthWrite
//   og (for 'emissive', 'clay', 'glossy') .emissive og .emissiveIntensity.

look.setOpacity(mats, op)   // toner en liste materialer (og konturene deres) samlet:
                            // opacity = op, transparent = op < 0.995, depthWrite = op > 0.5

// --- Geometri og mesh ---------------------------------------------------
look.geo(geometry) → geometry          // registrerer for dispose (ALL geometri skal hit)
look.mesh(geo, mat, parent, x, y, z, opts) → Mesh
//   opts: { cast: true, receive: true, layer: undefined }
look.merge(parts) → BufferGeometry     // slår sammen til ett mesh med vertexfarger
//   parts: [{ geo, color: '#rrggbb', matrix: Matrix4 | null, shade: 1 }]
//   shade (0.85–1) multipliseres inn i fargen (billig AO). Inn-geometriene kastes.
//   Resultatet er registrert for dispose og har position, normal, color (og uv hvis alle har).
look.rounded(w, h, d, r, seg) → BufferGeometry   // avrundet boks
look.capsule(r, len, radial, cap) → BufferGeometry // kapsel langs Y, sentrert

// --- Kontur og kontaktskygge -------------------------------------------
look.outline(mesh, opts) → Mesh | null
//   Lager konturskall som BARN av mesh (samme geometri, deler ikke materiale).
//   opts: { color: null (avledes av mesh-fargen × 0.28), px: 1.6, maxWorld: 0.005,
//           fadeWith: null (materialet konturen skal følge opasiteten til; standard mesh.material) }
//   Krever glatte normaler. Skallet: castShadow=false, receiveShadow=false,
//   userData.outline = true. Returnerer null hvis kontur er slått av.
look.blob(parent, radius, opts) → Mesh
//   Kontaktskygge i y = 0.012 under parent (parent forutsettes å stå på bakken).
//   opts: { stretch: 1, strength: 0.4, fadeWith: null }. Synlig bare når nivået ikke har skyggekart.
look.setBlobStrength(k)     // 0–1, global demper for denne instansen (integrator)

// --- Teksturer ----------------------------------------------------------
look.canvasTex(w, h, drawFn, opts) → CanvasTexture
//   drawFn(ctx2d, w, h). opts: { repeat: [u, v], srgb: true, filter: 'linear' | 'nearest' }
look.glowTex() → Texture     // myk radiell glød (delt)

// --- Renderer, skygger, tone -------------------------------------------
look.setupRenderer(renderer)           // outputColorSpace, CustomToneMapping med «Film»-kurven,
                                       // shadowMap.type, shadowMap.autoUpdate = false
look.setupShadowLight(light, kind)     // kind: 'sun' | 'key' – mapSize, bias, normalBias, radius
look.shadowSoftness(light, soft)       // soft 0–1 → radius/blur slik at hardt/mykt leses
look.pixelRatio()                      // anbefalt tak for nivået
look.msaaSamples()                     // 4 | 2 | 0
look.usesShadowMaps()                  // bool
look.usesPost()                        // bool
look.gradeGLSL                         // GLSL-streng som definerer:
                                       //   uniform float uVignette;
                                       //   vec3 filmGrade(vec3 lineaer, vec2 uv)  → sRGB-kodet farge
look.gradeUniforms()                   // { uVignette: { value: 0.12 } }
look.setQuality(level)                 // bytter nivå i drift: materialer (toon↔lambert),
                                       // kontaktskygger, konturtykkelse. Geometridetalj endres ikke.
look.dispose()                         // kaster alle geometrier, materialer, teksturer den har laget
```

Krav til look.js:

- `CustomToneMapping` installeres ved å erstatte funksjonen i `T.ShaderChunk.tonemapping_pars_fragment` **én gang** (idempotent, før første materiale lages). Samme kurve som `filmGrade`.
- Rollen `helper` og konturer har `toneMapped: false`.
- `look.mat` kaster aldri: ukjent rolle gir `clay` og `console.warn`.
- Gradientkartet deles av alle toon-materialer.
- Fila må virke alene: testside med kule, kapsel og avrundet boks under key/fill/back.

### 6.3 figures.js – `FilmFigures`

```js
FilmFigures.VERSION = 1
FilmFigures.KINDS      // { A: { S: 1, … }, B: { S: 1.088, … } }
FilmFigures.POSES      // { staa, gaa, lope, sitte, peke, huke, reise } – alle nøkler tall
FilmFigures.POSE_KEYS  // liste over alle nøkler i POSES (for lineær blanding)
FilmFigures.MOODS      // { noytral, glad, trist, redd, sint } – alle nøkler tall
FilmFigures.MOOD_KEYS
FilmFigures.eyeHeight(kind, P) → meter   // SKAL være (P.hip + 0.66 * Math.cos(P.lean)) * S
FilmFigures.METRICS    // per kind, i meter relativt til hodepivot, FØR skala S:
                       // { headTop: 0.155, chin: 0.12, headHalfWidth: 0.1175,
                       //   faceFront: 0.100, shoulderY: 0.45 (over hofteledd), shoulderX: 0.205 }
                       // (B: headTop 0.175 med lue)
FilmFigures.STRIDE     // { walk: 1.35, run: 2.3 } – må stemme med stage3d
FilmFigures.create(T, look, kind, opts) → fig     // kind: 'A' | 'B'
```

**Låste verdier i `POSES`:** `hip`, `hipZ` og `lean` for de seks eksisterende posene kopieres uendret fra stage3d.js linje 79–86. De eksisterende nøklene (`thighL/R`, `kneeL/R`, `armL/R`, `outL/R`, `elbowL/R`) beholdes med samme betydning (radianer). `MOODS` beholder `brow, browY, curve, open, width, eye` og kan få flere.

**En `fig`-instans:**

```js
fig.kind, fig.S
fig.root        // Group – ALT (mesh, kontur, kontaktskygge) er etterkommer av root
fig.head        // Object3D med pivot i øyehøyde (motorens overlegg leser verdensposisjonen)
fig.hips, fig.torso            // torso = brystleddet
fig.mats        // alle egne materialer (opts.own = true)
fig.holdItems   // { kopp, brev, ball, telefon } → Object3D

fig.update(a, ctx)
//   a – aktørtilstanden motoren allerede lager (uendret):
//     pos [x,y,z], rotY (GRADER), P (blandet pose-objekt med POSE_KEYS),
//     M (blandet mood-objekt med MOOD_KEYS), walk 0–1, run 0–1, phase (rad),
//     vis 0–1, hidden (bool → lag 2), hold (navn | null), speak 0–1,
//     lookPt [x,y,z] | null, lookW 0–1
//     nye, valgfrie (figuren må tåle at de mangler): turn (−1…1)
//   ctx – { time, dt, idle, blink, snap, T }
//     time  sekunder; ALL tidsstyrt animasjon leses herfra
//     dt    sekunder siden forrige bilde (0 ved snapshot/klipp)
//     idle  0–1 styrke på pust/vekt/sakkader
//     blink bool
//     snap  true = ren funksjon av (a, time); nullstill dempet lag
//   Manglende ctx-felt: idle 0, blink false, snap true, dt 0.

fig.setOpacity(op)     // via look.setOpacity(fig.mats, op)
fig.setLayer(layer)    // root.traverse → layers.set(layer)
fig.eyeWorld(out)      // Vector3: hodepivotens verdensposisjon
fig.dispose()          // fjerner root fra forelder; geometri/materialer ryddes av look.dispose()
```

- `update` gjør selv det dagens `Figure.update` gjør: synlighet (`root.visible = a.vis > 0.01`), opasitet, lag (`a.hidden ? 2 : 0`), posisjon, `rotY`, pose, gange, hold, ansikt, tale, blikk.
- `setPose` / `setMood` / `lookAt` / `walk` finnes **ikke** som egne metoder: motoren er datadrevet og sender hele tilstanden i `a` hvert bilde. Figuren skal ikke ha skjult tilstand ut over det dempede laget (§3.7).
- `update` skal ikke allokere objekter per bilde (gjenbruk vektorer).
- Alle mesh: `castShadow = true`, unntatt kontur, kontaktskygge, øyedetaljer, bryn, munn.
- Ingen materialer utenom `look.mat(…, { own: true })`. Ingen geometri utenom `look.geo` / `look.merge` / `look.rounded` / `look.capsule`.

### 6.4 world.js – `FilmWorld`

```js
FilmWorld.VERSION = 1
FilmWorld.build(T, look, scene, opts) → W     // opts: { quality }
```

`W` skal ha **alle** disse feltene (motoren bruker dem):

```js
W.group         // Group lagt til i scene – alt i verden er etterkommer
W.props         // { id: { obj: Group, mats: [Material], op: 1 } } for ALLE 18 id-er:
                //   dor, klokke, lykt1, bord, stolV, stolO, kopp, krukke, benk, brev, sokkel,
                //   suppe, bamse, gravlys, ball, maane, skinner, kran
                // Hver prop har EGNE materialer (own: true) og obj.visible styres av motoren.
                // Motoren setter obj.position / rotation.y / scale fra shot-data, så hver prop
                // bygges rundt sitt eget lokale origo, med standardplassering som i dag.
W.lampHeads     // [Mesh] – materialenes emissiveIntensity settes av motoren
W.windowMats    // [Material] – emissiveIntensity settes av motoren
W.lampLights    // [PointLight, PointLight] ved [2.5, 3.7, −3] og [6, 3.7, 2.5]
W.ceiling       // [Object3D] på lag 3
W.clockHands    // { h: Object3D, m: Object3D } – roteres om z av motoren
W.wall, W.wallMat   // studiovegg (Mesh 10 × 5,2) og materialet (color, emissive)
W.haze          // additiv sprite
W.glow          // som i dag (gravlysets glød-sprite; se stage3d for bruken)
```

og disse nye:

```js
W.applyEnv(e)   // kalles av motoren hvert bilde miljøet endres:
                // e = { bg: THREE.Color, night: 0–1, lamps: 0–1, windows: 0–1, studio: 0–1 }
                // styrer himmelgradient, stjerner, skyer, lyspøler, glorier, kulissenes farge.
                // Skal IKKE røre lampHeads/windowMats/lampLights (det gjør motoren).
W.update(time, ctx)   // valgfri liten animasjon (støvkorn, skyer). Ren funksjon av time.
                      // ctx: { idle 0–1 }. Skal ikke kreve at render-løkka går (ingen «busy»).
W.dispose()
```

Låste posisjoner og mål – **kopier fra dagens `buildWorld` (stage3d.js 426–658) og `shots.world` (shots.js 13–35)**; ved tvil er dagens kode fasit:

- Fasade z = −9, x ±12, h 7; døråpning |x| < 0,6, h 2,3; rom x ±3, z −9…−13, h 3.
- Klokke [0; 3,4; −8,9] r 0,45. Dørhåndtak [−0,6; 1,05; −8,85].
- Bord [−6; 0; 2], topp 0,75, fri radius 1,05 rundt (gangbanen). Stoler der de står.
- Benk, krukke (h 0,9), lykt1, sokkel (topp 0,82), måne (r 2,5, vendt +Z).
- Allélykter x = 6, 10 … 30, z = ±2,5, hode i 4,0. Gangvei 32 × 4 sentrert x 19,5. Plass r 5,2.
- `gravlys`: flamme-objekt med `userData.flame = true`.
- `klokke` og `dor` roteres ikke av shot-data.
- Tak og himling på lag 3.

Ingen materialer utenom `look.mat`. Ingen geometri utenom look-hjelperne. Motoren beholder lys, tåke, bakgrunnsfarge og `ENVS`.

### 6.5 Integratoren – stage3d.js og shots.js

1. **Reserveløsning først:** behold dagens `Builder`, `Figure` og `buildWorld` i stage3d.js (omdøpt `LegacyFigure`, `legacyBuildWorld`). I `_buildScene`, hver for seg i `try/catch`:
   - `look = FilmLook ? FilmLook.create(T, …) : legacyLook(T)` – `legacyLook` er et lite skall i stage3d.js med samme API som §6.2 (Lambert, `outline` → `null`, `blob` → usynlig mesh, `merge` enkel).
   - `W = FilmWorld.build(…)`, ellers `legacyBuildWorld`.
   - `fig = FilmFigures.create(…)`, ellers `LegacyFigure` pakket inn så den tar `update(a, ctx)`.
   - Valider resultatet (alle 18 props, `clockHands`, `head`, `root` …). Mangler noe: `console.warn('[Film] …')` og bruk reserven for den delen. Siden skal aldri bli svart fordi én fil feiler eller mangler.
2. `POSES`, `POSE_KEYS`, `MOODS`, `MOOD_KEYS`, `eyeHeight` hentes fra `FilmFigures` når den finnes. Kontroller ved oppstart at `eyeHeight` gir 1,58 / 1,72 / 1,22 / 1,327 (± 0,005); ellers advarsel.
3. `fig.update(st.A, { time, dt, idle, blink, snap, T })`:
   - `mode: 'continuous'` (deck): `idle = 1`, `blink = true`, `snap = false`.
   - `mode: 'cut'` (editing, prove) og `snapshot()`: `idle = 0`, `blink = false`, `snap = true`, `dt = 0`.
   - `prefers-reduced-motion`: `idle = 0`, `blink = false`.
   - Valgfritt shot-felt `actors.X.idle: false` slår av idle for en figur.
4. **Render-løkka:** idle teller som «levende» bare når stage er aktiv, synlig (`document.hidden` usann) og minst én figur er synlig i kamerabildet. Da tegnes det i idle-takten (§5.6), ellers stopper løkka som i dag.
5. **Skyggekart:** `needsUpdate` bare når tilstanden er endret (overgang, `move`, gange, lys, rekvisitter), og høyst 10 ganger i sekundet ved ren idle.
6. **Renderer:** `look.setupRenderer`, `look.setupShadowLight(sun, 'sun')`, `…(key, 'key')`, `look.shadowSoftness(key, soft)`. Etterbehandlingsshaderen bruker `look.gradeGLSL` + `filmGrade()` i stedet for den manuelle sRGB-linja (1125), også i `snapshot`. Hjelpeobjektene bygges med rolle `helper`.
7. **Kvalitet:** tre nivåer, auto-nedskalering i to trinn, `look.setQuality`. `Q.autoLow` blir `Q.level`. `?kvalitet=lav|middels|hoy`.
8. `W.applyEnv(…)` og `W.update(…)` kalles fra `_applyState`. Himmelkuppelen erstatter ikke `scene.background` – behold den som reserve.
9. **Animasjonsløft i motoren:**
   - Poseblanding i `lerpActor` med smoothstep i stedet for lineær.
   - Sitte ↔ stå via `reise` (to segmenter), og hofta flyttes fram fra stolen før figuren reiser seg helt.
   - `a.turn` settes i snufasene (0–16 % og 84–100 %) og ved pingpong-vending.
   - Uttrykksblanding: bryn/lokk-nøkler lineært, munn-nøkler (`curve`, `open`, `width`) med forsinket ease (starter ved 25 % av blandingen).
   - Blikkbytte: `lookW`/`lookPt` blandes med ease, ikke hopp.
10. **Overlegg:** hodetopp/hake-konstantene (2173–2178) leses fra `FilmFigures.METRICS` (`headTop`, `chin`).
11. **Feilretting:** `ed-mont-3` (fjern `props.ball.visible` – bare `hold: 'ball'`); matchklippet (flytt kamera til ca. 2,6 m slik at ballen, d 0,22, fyller samme andel som månen, ca. 36 %); `shots.world.hoyde.skulder` → 1,37.
12. **Skript-tagger** i `index.html` og `prove.html` (§6.1). Sjekk om `laererveiledning.html` trenger dem.
13. Offentlig API (`makeApi`) er uendret. `dispose` kaller `W.dispose()`, `fig.dispose()`, `look.dispose()`.

### 6.6 Shots som må kontrolleres og eventuelt rekalibreres

Øyehøyde, hake, ansiktsfront, skulder og armlengder er uendret, så de fleste shots skal stå. Disse må ses på:

| Shot(s) | Hva kan ha endret seg |
|---|---|
| `utsnitt-naer`, `utsnitt-halvnaer`, `utsnitt-stige` (rammen «nær»: senter/høyde) | hodet er 3 cm høyere og 5 cm bredere – luft over hodet |
| `utsnitt-ultranaer` | øynene skal fylle bildet; ingen near-klipp i nese/bryn |
| `vinkel-ots`, K2/K3/K3X, `quiz-e`, `ed-jl-*` | Bos større hode/lue og skulder i bildekanten – skal dekke 20–30 % av bredden, ikke skjule Ada |
| `komp-tredjedel`, `komp-blikkrom`, `komp-blikkrom-trangt`, `quiz-h` | hodet i tredjedelskrysset; overlegg mot nye `METRICS` |
| `quiz-c` | hånd + kopp i bildet (100 mm) |
| `ed-kont-hand` | pekefingeren når håndtaket |
| matchklippet (ball/måne), `ed-mont-3` | §6.5 punkt 11 |
| `lys-hardt`, `lys-mykt` | skyggeformen på veggen fortsatt tydelig ulik |
| `lys-motlys`, `quiz-g` | ren silhuett, ingen lysende kontur eller øyne |
| `lys-highkey`, `samspill-trygg`, `quiz-i` | ikke utbrent |
| `komp-symmetri`, `komp-linjer`, `komp-ramme`, `komp-dybde`, `quiz-f` | verden: symmetri, linjer, ramme, krukkehøyde, vinduslys |
| `ed-kul-*` | piksel-identisk Ada, helt nøytral |
| 85 mm-nærbildene (`ed-kvk-naer`, `ed-sms-*-naer`, `ed-inn-ada`, `ed-jump-*s`, `ed-blikk-redd`, `ed-mont-5`, `ed-par-b5`, `komp-dof-*`) | luft over hodet |

---

## 7. Akseptkriterier

Sammenlign nye kontaktark (`kjor-baseline.js`) med `baseline\ark-01 … ark-11`.

**Pedagogikk (må holde – ellers underkjent)**

1. Alle 69 + 86 shots viser samme utsnitt, vinkel og komposisjon som i baseline: hake, øyne og skuldre treffer samme bildehøyde innen 2 % av bildehøyden, og overleggene (tredjedeler, blikkrom, hoderom, linjer, rammer) treffer figuren og verden.
2. Trepunktslys: med bare key ser man lysside, terminator og mørk side på ansiktet; fill løfter skyggesiden synlig; back gir en lys kant på hår og skulder som **forsvinner helt** når back er av.
3. Low-key har svarte skygger; high-key er lyst uten utbrente flater (tegning i ansiktet synlig). Silhuettshots: figuren er helt mørk, uten lysende kontur, øyne eller kinn.
4. Hardt og mykt lys gir tydelig ulik skyggekant på veggen. Varmt og kaldt lys leses som varm og kald hud.
5. `ed-kul-ada` er piksel-identisk hver gang den brukes, og snapshot = levende bilde for samme `(shot, at)`.

**Figurer**

6. Ingen synlige gliper, fasetter eller flate topper i noe shot. Ingen del av ansiktet stikker ut som nebb i profil.
7. De fem uttrykkene kan skilles fra hverandre i halvnært bilde uten forklaring, og `noytral` er uttrykksløs.
8. Ada og Bo kan skilles i silhuett bakfra (hestehale mot lue og sekk) og på farge i oversikten.
9. Ved `look: 'kamera'` i nærbilde ser pupillene mot kamera; ved blikk til siden flytter øynene seg før hodet.
10. Ingen skyggeakne på Bos lue eller svart strek langs kinnet (`ed-sms-bo-naer`).

**Animasjon**

11. I hovedpresentasjonen står ingen synlig figur helt stille: pust og blunk synes i halvnært, uten at hodet flytter seg merkbart mot overleggene.
12. I gange og løp glir ikke føttene mot bakken (sjekk i oversikten og `bev-kjoring`), og hoftene har vektoverføring. Hestehale, dusk og sekk henger etter.
13. Sitte → stå går ikke gjennom stol eller bord.
14. Kameraoverganger er like myke som før. Ingen rykk i `follow`-shots.
15. Med `prefers-reduced-motion` er idle, blunk og etterslep av, og alt annet virker.

**Miljø**

16. Ingen hard bakkekant mot himmelen i noe shot; ingen bildekant viser tomt, ensfarget «ingenting» bak figurene (sjekk `ed-blikk-*`, `ed-akse-k2`, `ed-sms-*`, `ed-ry-*`, `hvile`).
17. Vinduene har synlig dybde; `komp-symmetri` er symmetrisk; `komp-linjer` har rene linjer mot forsvinningspunktet.
18. Bakgrunnen bak hodet i nærbilder er rolig (ingen småmønstre som konkurrerer med ansiktet).

**Teknikk**

19. Ingen konsollfeil eller -advarsler ut over ANGLE-meldingen om ReadPixels, i `index.html`, `prove.html` og klippedemoene, også fra `file://`.
20. Ingen nettforespørsler ut over prosjektets egne filer. Ingen inline-skript, ingen `eval`.
21. Fjern én og én av `look.js`, `figures.js`, `world.js`: siden virker fortsatt (med gammelt utseende for den delen) og logger én advarsel.
22. «Lav» i SwiftShader: median bildetid ≤ 16 ms i kameravisning; bildet har kontur og kontaktskygger og ser ikke flatt ut.
23. «Høy»: ≤ 65 000 trekanter, ≤ 170 tegnekall, skyggekart tegnes ikke på nytt når alt står stille.
24. Oversikten er like lesbar som i `baseline\delt\*.png`: kameramodell, pyramide, rigger og lamper har samme farger og dekkes ikke av himmel, tak eller kulisser.
25. Offentlig API uendret: deck.js, editing.js og prove.js er ikke endret ut over det §6.5 krever.

---

## 8. Stil fra desember 2026: animasjonsfilm

Dette kapittelet går foran §1–§4 der de er uenige. «Dukkefilm», konturstreker og kravet om lav metning gjelder ikke lenger. Det pedagogiske gjelder fortsatt: ærlig lys, låste mål, øyehøyder, rene soner, symmetri og ledende linjer.

**Materialer (`look.js`).** Alt lyssatt er `MeshStandardMaterial` med egen lysrespons per rolle: `skin` (rødt lys går rundt formen), `cloth` (lo i kanten), `hair` (glans langs strået), `foliage` (lys gjennom bladet), `glossy`. Figurgeometri har attributtet `aFilm` (vec4): for tøy og hår lengdemål i meter + stoffslag (1 strikk, 2 ribb, 3 denim, 4 jakkestoff, 5 lær, 6 hår, 7 ull), for hud og øyne posisjon i hvile. Alle deler i samme materiale må ha attributtet.

**Etterbehandling.** `look.createPost(renderer)`: skygge i kroker (AO), glød, dybdeuskarphet og fargekurve. Brukes både av levende bilde og `snapshot`. Lyskilder må ha emissive over 1 for å gløde.

**Figurer (`figures.js`).** Hodet er en SDF (`headSDF`), så form endres med tallene i `HEAD`. Smil og kjeve er morfer. Ansiktsuttrykk ligger i `MOODS`; øyelokkene vinkles med brynene. Luggen må aldri dekke brynene.

**Lysoppsett og ytelse (`stage3d.js`).** Det finnes to faste oppsett, ute og lyssatt. Ikke slå enkeltlys av med `visible`: hver ny kombinasjon gir et nytt sett shadere og flere sekunders stopp. `_warm()` kompilerer begge i bakgrunnen ved oppstart. Nivåene høy, middels og lav velges automatisk etter bildetid, eller med `?kvalitet=hoy|middels|lav`.

**Miljøfarger.** Dag: varm sol, blått fyll. Skumring: kald, blå time med varme lykter og vinduer (fasiten på regissør-oppgaven sier «kaldt lys»). Natt: dyp blå.

**Bevegelse.** Går foran §3.3, §3.7 og §3.8 der de er uenige. Alt er fortsatt en ren funksjon av tid, unntatt fjærene.

- *Skuespillaget* er `Figure._act` i `figures.js`. Figuren flytter seg fra stilling til stilling og holder dem (`holdN`), med litt ettersving (`settle`). Hodepivoten er låst (± 3 mm), så utsnittene holder. I tette utsnitt dempes hodebevegelsen (`ctx.calm`).
- *Kroppsspråk* ligger i `MOODS` som `pep`, `slump`, `fear` og `fury` (0–1). Holdningen vises også i stillbilder. Pust, vekt, skjelving og småhopp vises bare når `idle` > 0.
- *Tale* er `FilmFigures.talk(kind, t, ut)`: fraser, stavelser, trykk og håndbevegelser. Lyden i klippespilleren bruker samme funksjon. Den som hører på, nikker (`a.listen`).
- *Overganger* (`stage3d.js`): blikket går først, så hodet. Hofta leder, armene og hånda kommer etter (`blendPose`). Brynene leder og munnen kommer sist (`blendMood`).
- *Fjærer:* hestehale, dusk og armer svinger litt over før de faller til ro (`spring`). Bare i levende bilde.
- *Klippespilleren* bruker `acting: true`. Figurene lever mens filmen går og står helt stille på pause. Spilletiden er filmens tid, så bevegelsen går videre over klippene. `ed-kul-ada` er unntaket: samme klipp hver gang.
- *Omgivelser:* løvet vaier (`windU`) og det faller blader fra alléen. Av i stillbilder og ved redusert bevegelse.
- Endres holdning eller gange, må stillbildene i `img/shots` lages på nytt med `snapshot(id, { width: 1280, height: 720, at: 0 })`.

**Hender, kopp og ermer.** Går foran §2.3 og §2.8 der de er uenige.

- *Hånda* er én sammenhengende flate (`HandKin._former` og feltet i `figures.js`). Negler, rynker og skygge i foldene ligger i hudmaterialet i `look.js`, og bare på nærmeste detaljnivå.
- *Koppgrepet* (`H_SHAPES.kopp`, `H_GREP`, `koppRamme`) er regnet ut mot målene på hanken i `H_KOPP`. Endres hanken, må grepet regnes ut på nytt.
- *Kruset* har samme profil, stripe og kaffe i hånda (`figures.js`) og på bordet (`world.js`). Endre begge.
- *Mansjetten* (`mansjett()`) følger huda og vris med leddet `underarm`.
- *Pust i fingrene* blandes fra tre ferdige former (`_skinHand`), så hånda ikke regnes ut på nytt hvert bilde.
