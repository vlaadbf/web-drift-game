# Kilometrul Zero

Joc cu mașini în browser, cu poveste: pleci din Topraisar cu o mașină ieftină și mergi, cursă după cursă, prin Agigea, strada Industrială și Mamaia, spre București. Cine câștigă ia mașina adversarului. Pe lângă curse, te plimbi și faci drifturi liber prin județul Constanța, pe străzi reale. Merge pe telefon (se poate adăuga pe ecranul principal și funcționează offline) și pe calculator.

## Pornire locală

Nu are pas de compilare. Orice server static e bun:

```
python3 -m http.server 8000
```

Apoi deschide `http://localhost:8000`.

## Publicare pe GitHub Pages

Settings → Pages → Source: *Deploy from a branch* → `main`, `/ (root)`. Pentru un repo privat, GitHub cere un plan plătit; cu planul gratuit repo-ul trebuie să fie public.

## Comenzi

| | Calculator | Telefon |
|---|---|---|
| Mers pe jos | WASD sau săgeți, Shift ca să alergi | cercul din stânga jos; tras până la margine, omul aleargă |
| Condus | WASD sau săgeți | săgeți și pedale pe ecran |
| Urcă, coboară | F | „Urcă în mașină”, iar din mașină butonul cu ușă, sus în stânga |
| Pornește motorul | G | START |
| Frână de mână | Space | maneta de deasupra accelerației; aluneci pe ea de pe pedală ca să ții și accelerația |
| Cameră (spate, interior, capotă, orbită) | C | butonul cu aparat foto |
| Ambreiaj | V | |
| Harta județului | M | atingi harta mică |
| Reașezare pe drum | R | săgeata rotundă |
| Faruri | L | |
| Treapta următoare (doar la drag) | Space | butonul „Treapta” |

Merge și cu gamepad.

Pe ecranul de start alegi cursa la care ai ajuns sau plimbarea liberă, apoi apeși JOACĂ. La curse ești deja la volan; la plimbarea liberă mergi până la mașină, te urci și pornești motorul. Mașinile câștigate sunt în garaj, unde se vede și de la cine se câștigă celelalte. Culoarea mașinii, vremea și sunetul sunt sub butonul din dreapta sus. Grafica are o singură treaptă, cea mare; rezoluția se reglează singură dacă telefonul nu ține pasul.

## Joc cu prietenii

Pe ecranul de start îți scrii numele, apeși „Joacă cu prietenii” și trimiți linkul. Cine îl deschide intră în aceeași sesiune, pe aceeași hartă; steagul de lângă pauză propune o cursă, iar cine acceptă pornește împreună cu cel care a propus-o; ceilalți rămân unde sunt. Încap cel mult șase. Numele se vede deasupra omului și a mașinii. La drag pornesc toți la același verde, pe culoarul al doilea se vede un singur prieten, iar la final apare clasamentul. În Constanța, traficul e separat pe fiecare telefon.

Nu există server propriu. Jucătorii se găsesc prin două brokere MQTT publice și gratuite (EMQX și HiveMQ, adresele sunt în `src/net.js`), apoi telefoanele vorbesc direct, prin WebRTC. Dacă rețeaua nu permite legătura directă, pozițiile trec prin broker, de zece ori pe secundă. Ce trece prin broker e criptat cu secretul din link. Brokerele publice sunt făcute pentru teste și nu promit că merg mereu; dacă jocul ajunge să fie folosit mult, trebuie înlocuite cu unul propriu.

## Cursa de drag

Sfert de milă (402 m) contra unui adversar, pe două culoare. Pilotul e deja la volan. Aștepți cele trei lumini galbene, accelerezi la verde și schimbi treapta când butonul se face verde. Mașina își ține singură culoarul și frânează după sosire. Cine accelerează înainte de verde pierde startul. Dacă nu schimbi treapta, cutia o schimbă singură, dar pierzi timp.

## Povestea

Locurile, cursele, adversarii și replicile lor sunt în `src/story.js`; o cursă a cărei mașină nu e încă în `CARS` e sărită, iar un loc care nu e încă în `MAPS` folosește strada Industrială. Locurile sunt drumuri reale, cu străzile, clădirile și relieful din jur. Puterea adversarului se calculează la încărcare (`rivalPower` din `src/drag.js`): cele două mașini aleargă întâi fără grafică, iar adversarul e potrivit să ajungă la 1,3 secunde după un șofer aproape perfect în prima cursă și la 0,4 în ultima. Progresul e în `localStorage`, la cheia veche, `drift-e30`.

## Bani și piese

Driftul aduce un leu la fiecare 25 de puncte, iar o cursă câștigată de la 15 bastoane în sus (jumătate la revanșe și cu un prieten; 250 de lei dacă pierzi). Până la 99 sunt lei, suta e un baston. Sumele, prețurile și efectul pieselor sunt în `src/tuning.js`: motor, cauciucuri, suspensie, cutie și greutate, în câte trei trepte, plus jante, geamuri și eleron. Piesele se cumpără separat pentru fiecare mașină și schimbă doar mașina jucătorului; `SPECS` și adversarii rămân neatinși.

## Cursa cu viraje și driftul

Pe străzile acelorași locuri. La cursă, adversarul conduce singur pe traseu, frânează înainte de curbe și te ocolește; câștigă cine ajunge primul. La drift ai un punctaj de bătut până la sosire: contează unghiul, viteza și cât ții driftul fără pauză, iar punctele vin doar cât înaintezi pe traseu. Panourile roșii cu săgeți și linia galbenă de pe hartă arată drumul, iar butonul ↺ te pune înapoi pe traseu.

## Structură

- `src/car.js` – mașinile: dimensiunile fiecăreia sunt în `CARS`; încarcă modelul din `assets/car/` (E30) sau `assets/r34/` și adaugă interiorul, luminile și ștergătoarele
- `tools/build_car.py`, `tools/build_r34.py` – pregătesc modelele mașinilor pentru web
- `src/cabin.js` – habitaclurile făcute de autorii modelelor (F30, E90, Golf 4; E92 are bordul lui E90): piesele adăugate, ceasurile și locurile din fiecare
- `src/dash.js` – habitaclurile desenate din cod după fotografii: E30 M3, E36, E46, Audi A4, Passat, Golf 5, Alfa 159 și R34
- `src/r34.js` – ceasurile și ecranul multifuncțional ale lui R34, plus formele comune (perne, guri de aer, suprafețe)
- `src/fleet.js` – mașinile de stradă din poveste: dimensiuni, vopsele și cum arată habitaclul fiecăreia; o mașină nouă înseamnă o intrare aici, una în `SPECS` și un model în `assets/<id>/`
- `src/street.js` – materialele mașinilor de stradă și un habitaclu simplu, pentru mașinile noi, după descrierea din `fleet.js`
- `tools/build_cars.mjs` – pregătește modelele lor: separă roțile și ușa șoferului, simplifică și comprimă
- `tools/build_cabins.mjs` – scoate habitaclul din modelele F30, E90 și Golf 4 (`assets/<id>/cabin.bin`) și scaunul comun (`assets/seat/seat.bin`)
- `src/physics.js` – datele fiecărei mașini (`SPECS`), anvelope, motor, ambreiaj, cutie, transfer de greutate; nu depinde de grafică
- `src/world.js` – pista, parapetul, decorul și coliziunile, toate dintr-un câmp de distanțe
- `src/maps.js` – locurile: harta, locul de pornire, linia de start
- `src/tuning.js`, `src/shop.js`, `src/looks.js` – banii și piesele; ecranul „Modifică mașina”; cum arată piesele pe mașină
- `src/story.js` – povestea: locuri, curse, premii, ce s-a câștigat
- `src/drag.js`, `src/strip.js` – cursa de drag: regulile, semaforul, adversarul și rezultatul; linia de start, sosirea, gardurile și publicul
- `src/route.js`, `src/tour.js` – cursa cu viraje și driftul: traseul, șoferul calculatorului, regulile și punctele; adversarul, afișajul și clasamentul. Traseele sunt în `src/maps.js`
- `tools/build_races.py` – generează locurile curselor, `assets/city/{topraisar,agigea,industriala,mamaia}.json`; le desenează tot `src/city.js`
- `src/city.js` – județul și locurile curselor: totul se construiește pe pătrate de 128 m în jurul jucătorului (drumuri, poduri, marcaje, clădiri, copaci, ape, coliziuni). Județul e tăiat în 1.809 careuri de 2 km (`assets/judet/`, generate de `tools/build_judet.py`), care se descarcă pe măsură ce te apropii; cine joacă fără internet are doar zonele prin care a mai trecut
- `src/countryside.js`, `src/horizon.js` – poduri, căi ferate, garduri, semne de circulație, stâlpi electrici, vii; câmpul, orizontul și turbinele eoliene
- `src/travel.js`, `src/gps.js` – harta mare a județului: atingi harta mică (sau M), apoi orice loc, și alegi GPS sau teleportare; rețeaua de drumuri (`assets/judet/drumuri.json`), traseul cel mai rapid și indicațiile
- `src/blocks.js` – felurile de blocuri (panouri, logii, turn, bulevard, reabilitat, cărămidă, nou) și balcoanele lor
- `tools/osm_tags.py`, `tools/canopy.py` – numărul de benzi al drumurilor mari și locul copacilor, folosite de `tools/build_judet.py`
- `src/facades.js`, `src/landmarks.js` – fațadele clădirilor; Cazinoul, Moscheea Carol I, Catedrala, Muzeul de Istorie, biserica și geamia din Topraisar
- `src/traffic.js`, `src/cars.js` – traficul, mașinile parcate și locul oamenilor de pe margine; mașinile sunt versiuni ușoare ale modelelor reale, făcute de `tools/build_traffic.mjs`
- `src/life.js` – oamenii de pe margine: 135 de înfățișări vara și 135 iarna (`tools/build_people.py`, `tools/build_people.mjs`). Se dau singuri la o parte, mașina nu îi poate lovi
- `src/human.js` – personajul: schelet, mers, cinematică inversă; `tools/build_human.py` îi generează fișierele din `assets/human`
- `src/fx.js`, `src/film.js` – fum, urme, ninsoare; aer luminat de faruri, umbre de contact, mișcare estompată, claritate și granulație
- `src/audio.js` – motorul din înregistrări reale (`assets/sound/motor.mp3`), restul sunetelor sintetizate
- `src/main.js` – bucla jocului, camere, meniu, punctaj
- `src/net.js` – legătura dintre jucători: găsire prin MQTT, WebRTC, rezerva prin broker
- `src/friends.js` – camera comună, numele, invitația, locul de pornire
- `src/duo.js` – mașina și omul unui prieten: mișcare lină din pachete, urme, fum, sunet, ciocniri
- `sw.js`, `manifest.webmanifest` – instalare pe telefon și mers offline. Când adaugi un fișier nou, trece-l și în lista din `sw.js`.

Harta județului și locurile curselor: drumurile, podurile, clădirile, apele, pădurile, viile, liniile electrice, turbinele și o parte din semne vin din [Overture Maps](https://docs.overturemaps.org/attribution/) (ediția 2026-12-16), adică © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licență ODbL, plus amprente de clădiri din Esri Community Maps și Microsoft ML Buildings. Benzile drumurilor mari vin din etichetele OpenStreetMap. Copacii vin din [High Resolution Canopy Height Maps v2](https://registry.opendata.aws/dataforgood-fb-forestsv2) (Meta și World Resources Institute, imagini © 2016 Vantor), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), transformați în puncte și răriți. Relieful vine din Terrain Tiles, netezit și cu panta străzilor limitată. Înălțimea clădirilor e cea reală doar unde e trecut numărul de etaje; în rest e estimată după tipul clădirii. Culorile, vitrinele, ogoarele, gardurile, mașinile parcate, cele mai multe semne și cei mai mulți stâlpi sunt așezați automat, iar înălțimea podurilor e calculată. Limitele cartierelor sunt aproximative.

Sunetul motorului este făcut din trei înregistrări reale de pe Freesound, toate cu licență CC0: [„Bmw E60”](https://freesound.org/s/718130/) de C-R-I-X-U-S (mersul), [„Car Starting and Accelerating”](https://freesound.org/s/433584/) de jackthemurray (pornirea și ralantiul, la eșapament) și [„engine start BMW 320 VG91”](https://freesound.org/s/57939/) de joanfelipsound (electromotorul). Au fost aduse la turație constantă, egalizate și tăiate în bucle; turația buclelor este recalculată pentru un motor cu 6 cilindri.

Grafica folosește [three.js](https://threejs.org) (licență MIT, inclusă în `vendor/`). Texturile din `assets/` (cer, asfalt, zăpadă, iarbă, frunze, scoarță) sunt prelucrate din fotografii [Poly Haven](https://polyhaven.com), licență CC0. Caroseria și roțile sunt adaptate după [„[FREE] BMW M3 E30”](https://sketchfab.com/3d-models/ac3c7013434e403e8faff87948caf422) de [TinoD2](https://sketchfab.com/TinoD2), licență [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (modificat: separat pe piese, comprimat, cu alte materiale). Skyline-ul este adaptat după [„Nissan Skyline R34 GT-R”](https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c) de [Lexyc16](https://sketchfab.com/Lexyc16), aceeași licență [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (modificat: separat pe piese, comprimat, cu alte materiale, frâne și interior). Mașinile din poveste sunt adaptate la fel, sub aceeași licență: [„Volkswagen Golf Mk4”](https://sketchfab.com/3d-models/volkswagen-golf-mk4-1619tdigtir32-95c8444ef4124a59b1b24cad4770b77a) de szymonpasterczyk734, [„BMW E46 MSport”](https://sketchfab.com/3d-models/bmw-e46-msport-614c2f1660474178a1d4717b7492d1c7) de Ricy, [„BMW E36 M3”](https://sketchfab.com/3d-models/bmw-e36-m3-762b90efd3dc413cb61c3e3c8097b8ac) de TinoD2, [„BMW 3 Series (E90)”](https://sketchfab.com/3d-models/bmw-3-series-e90-2004-2012-e14e0b434bfc4fa5ae28c10fe9379fb4) de szymonpasterczyk734, [„BMW 3 Series (F30)”](https://sketchfab.com/3d-models/bmw-3-series-f30-2011-2018-0a8cbfa6a5df46fdb836174feb712c28) de szymonpasterczyk, [„2000 Audi A4”](https://sketchfab.com/3d-models/2000-audi-a4-22f072849b6a409ebac3a0b13dbb099a) de tonielpro520 și [„E92 Barnfind”](https://sketchfab.com/3d-models/e92-barnfind-550c4113c2a34b0693e9ee6e7773d840) de Tushar Singh (cu oglinzile de la E90). Passatul B6 este refăcut după [„Volkswagen Jetta MK5 2005-2011”](https://sketchfab.com/3d-models/volkswagen-jetta-mk5-2005-2011-35addf24077e46b9a254c2b5b72add87) de Merc_TV, tot CC BY 4.0, iar botul lui este construit după măsuri luate de pe „Volkswagen Passat B6” de [Ruletă](https://sketchfab.com/romanian_guy_0069), CC BY 4.0: modelul Jettei vine prin proiectul juiced ([PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0), Required Notice: Copyright 2026 Sidewinder (https://gitlab.com/sidecr3w/openjuice)), deci numai pentru folosire necomercială, și este întins la cotele Passatului, cu stopuri, bară spate și eșapament noi. Golful 5 are fața, capota și ușile aceluiași Jetta; plafonul, hayonul, stopurile și bara din spate sunt făcute în cod, în `tools/build_cars.mjs`. La fel Alfa Romeo 159: ușile, plafonul și geamurile sunt ale Jettei, aduse la cotele ei, iar botul, farurile, grila, spatele și jantele sunt făcute în cod. Habitaclurile lor sunt desenate în cod. Mașinile din trafic sunt versiuni simplificate ale acelorași modele. Corpul, hainele și părul personajului și ale oamenilor de pe margine vin din [MakeHuman](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md), ale cărui resurse grafice sunt CC0.
