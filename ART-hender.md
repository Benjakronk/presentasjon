# Research: procedural toon-clay hand (grunnlag for ny hånd i figures.js)

Se kildelisten nederst. Alle tall er startverdier som justeres visuelt. L = hendens lengde (håndleddsfold til langfingertupp).

## 1. Proporsjoner
- Håndflate 0,52–0,55 L, fingre 0,45–0,48 L (litt kraftig håndflate leser som leire).
- Fingerlengder rel. langfinger: pek 0,90–0,93, ring 0,92–0,95, lille 0,70–0,75; lillefingerroten 0,04 L lavere.
- Ledd (prox:mid:dist) ≈ 0,45 : 0,30 : 0,25.
- Knokebue: toppen ved langfinger, pek 0,02 L lavere, lille 0,06 L lavere. Fingerrøtter rotert −8°, 0°, +6°, +14° rundt håndleddsaksen (pek→lille) – håndryggen er en kuppel.
- Svømmehud U-formet, ca. 0,3 av proksimalleddet forbi knoken.
- Tykkelse rot ≈ 0,11 L (lille 0,09 L); 0,85 ved PIP, 0,75 ved DIP, 0,65 ved tupp, avrundet. Tverrsnitt avrundet kvadrat, 1,0 bredt × 0,85 dypt.
- Spredning i hvile −6°, 0°, +4°, +10°.
- Tommel: rot lavt, 0,15–0,2 L over håndleddet, vokser ut av tenar-puten (dråpeform). To synlige ledd 0,55:0,45, 1,2× pekefingerens tykkelse, rotert ~70° om egen akse (negl 60–90° fra fingrenes negler), 35–45° ut fra pekefingeren, 20–30° fram. Stor myk hud mellom tommel og pek.
- Håndflate: trapes, 0,45 L bred ved knokene, 0,38 L ved håndleddet, 0,16 L tykk; hypotenar-pute på lillefingersiden; grunn grop i midten.
- Negler: valgfrie, svakt hevet skive på ytre halvdel av ytterleddet; ikke i LOD1+.
- Stil: flat topp/rund underside, knokehumper bare 2–4 % av radius. Fire fingre er greit så lenge tommelen er tydelig skilt ut.

## 2. Form uten fasetter
- Kontinuerlige profiler og delte normaler, ikke flere humper. +3 % radius på baksiden av ledd, myk fold på innsiden.
- Krumning per ledd MCP:PIP:DIP ≈ 1 : 1,2 : 0,8. Hvilekaskade 10°, 15°, 22°, 30° (pek→lille). Full knyttneve ≈ 90°, 100°, 70°. Fingrene konvergerer mot scaphoid – litt yaw per finger.
- I grep: metacarpene for ring/lille synker ~8° og 15° (håndflaten «kupper»).
- Silhuett: tommelen skal krysse silhuetten eller ligge tydelig mot pekefingeren, helst med et lite mellomrom; unngå fire like parallelle sylindre.

## 3. Koppgrep (nærbilde)
- Pek gjennom hanken til PIP: 50°, 70°, 30°. Lang: 60°, 80°, 40° (gjennom eller rett under). Ring: 70°, 90°, 50° under hanken. Lille: 80°, 100°, 50°, gjemt.
- Tommelputen hviler på toppen av hanken, nesten rett (~15°), tuppen peker fram mot koppen – dette skiller hånd fra knyttneve.
- Håndledd 10–15° mot lillefingersiden, 10° ekstensjon; håndryggen ¾ mot kamera. Kontaktavstand ~0,005 L.

## 4. Konstruksjon i Three.js
- Anbefalt: ett skinned mesh laget som loft – superellipse-profil (eksponent ~2,5) feid langs beinkjeden, radius interpolert med glatte kurver, halvkuletupp i samme rutenett. Håndflate som deformert superellipsoide med Gauss-puter. Fingerens første ring 0,3 inne i håndflaten; mergeVertices + computeVertexNormals. Ikke toNonIndexed før normaler.
- Reserve: overlappende kapsler/LatheGeometry (20–30 % overlapp), én material, kontur fra glattede normaler.
- Segmenter: LOD0 finger radial 16, 6 ringer/ledd, tupp 6, håndflate 24×16 (8–12k tris); LOD1 10/3/3, 12×8; LOD2 6/1–2/2, 8×6.
- Hudvekter med myk overgang ±0,5× fingerradius; +5 % radius på baksiden av ledd mot «godteripapir»-tynning.
- Kontur i skjermrom (skaler med w); ~0,4–0,6 % av hendens lengde.
- MarchingCubes er for tregt live; eventuelt bake per pose.

## 5. Animasjon
- Poser som kvaternioner per ledd, slerp; egen vekt per finger, pek lukker først, lille sist (40–60 ms forskyvning).
- Feste rekvisitt uten hopp: grepsanker på rekvisitt og i håndflaten; ved feste interpoleres rekvisittens verdenstransform mot ankeret over 0,15–0,3 s mens grepsvekten går 0→1, deretter attach(). Slipp i omvendt rekkefølge. La poseblandingen bli ferdig før festevekten endres.
- Sekundærbevegelse: fingrene henger 1–2 bilder etter håndleddet (dempet fjær), ±2° pustekrøll ved 0,25 Hz, tommelen strammer 3–5° ved rask bevegelse, ingen vibrering mot kopp.

## Kilder
anatomy4sculptors.com/blog/hand-anatomy-for-artists · tips.clip-studio.com/en-us/articles/8230 · rd.springer.com/chapter/10.1007/978-3-319-94601-6_9 · tomrichmond.com/a-handy-guide · eatonhand.com/fig/figt001a.htm · handipedia.yale.edu/2019/12 · blenderartists.org (stylized hand topology) · proko.com/community/topics/hand-critiques · smithsonianmag.com (most efficient way to hold a mug) · awn.com (stop-motion puppets) · threejs.org/examples/webgl_marchingcubes · animationmentor.com · blog.unity.com (character and props interaction)
