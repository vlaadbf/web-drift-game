# Drift E30

Simulator de drift în browser, cu două mașini, BMW E30 M3 și Nissan Skyline GT-R R34, și două hărți de drift: Arena și Ebisu Minami, după circuitul real din Japonia. Mergi până la mașină, te urci, pornești motorul și derapezi. Merge pe telefon (se poate adăuga pe ecranul principal și funcționează offline) și pe calculator.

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
| Mers / condus | WASD sau săgeți | săgeți pe ecran |
| Urcă, coboară | F | „Urcă în mașină”, iar din mașină butonul cu ușă, sus în stânga |
| Pornește motorul | G | START |
| Frână de mână | Space | pedala roșie |
| Cameră (spate, interior, capotă, orbită) | C | butonul cu aparat foto |
| Ambreiaj | V | |
| Reașezare pe pistă | R | săgeata rotundă |
| Faruri | L | |

Merge și cu gamepad.

Pe ecranul de start alegi harta și mașina, apoi apeși JOACĂ. Culoarea mașinii, vremea și sunetul sunt sub butonul din dreapta sus. Grafica are o singură treaptă, cea mare; rezoluția se reglează singură dacă telefonul nu ține pasul.

## Joc în doi

Pe ecranul de start apeși „Joacă în doi” și trimiți linkul. Cine îl deschide intră în aceeași sesiune, pe aceeași hartă; dacă unul schimbă harta sau vremea, celălalt îl urmează. Intră cel mult doi.

Nu există server propriu. Jucătorii se găsesc prin două brokere MQTT publice și gratuite (EMQX și HiveMQ, adresele sunt în `src/net.js`), apoi telefoanele vorbesc direct, prin WebRTC. Dacă rețeaua nu permite legătura directă, pozițiile trec prin broker, de zece ori pe secundă. Ce trece prin broker e criptat cu secretul din link. Brokerele publice sunt făcute pentru teste și nu promit că merg mereu; dacă jocul ajunge să fie folosit mult, trebuie înlocuite cu unul propriu.

## Structură

- `src/car.js` – mașinile: dimensiunile fiecăreia sunt în `CARS`; încarcă modelul din `assets/car/` (E30) sau `assets/r34/` și adaugă interiorul, luminile și ștergătoarele
- `tools/build_car.py`, `tools/build_r34.py` – pregătesc modelele mașinilor pentru web
- `src/physics.js` – datele fiecărei mașini (`SPECS`), anvelope, motor, ambreiaj, cutie, transfer de greutate; nu depinde de grafică
- `src/world.js` – pista, parapetul, decorul și coliziunile, toate dintr-un câmp de distanțe
- `src/maps.js` – hărțile: traseu, padoc, locul de pornire
- `src/ebisu.js`, `src/japan.js` – cursul de sud (Minami) de la Ebisu: date reale (traseu, clădiri, relief) și decorul; `tools/build_ebisu.py` generează `src/ebisu.js` din `tools/ebisu_osm.json`
- `src/life.js` – spectatorii, steagurile, mașinile parcate și corturile
- `src/human.js` – personajul: schelet, mers, cinematică inversă; `tools/build_human.py` îi generează fișierele din `assets/human`
- `src/fx.js`, `src/film.js` – fum, urme, ninsoare; aer luminat de faruri, umbre de contact, mișcare estompată, claritate și granulație
- `src/audio.js` – motorul din înregistrări reale (`assets/sound/motor.mp3`), restul sunetelor sintetizate
- `src/main.js` – bucla jocului, camere, meniu, punctaj
- `src/net.js` – legătura în doi: găsire prin MQTT, WebRTC, rezerva prin broker
- `src/duo.js` – mașina și omul prietenului: mișcare lină din pachete, urme, fum, sunet, ciocniri
- `sw.js`, `manifest.webmanifest` – instalare pe telefon și mers offline. Când adaugi un fișier nou, trece-l și în lista din `sw.js`.

Harta Ebisu: traseul, clădirile și drumurile sunt © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licență ODbL. Relieful vine din [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) (în Japonia, date GSI). Pantele pistei sunt netezite și limitate la 11%, iar lățimea, bordurile, portalul și finisajele clădirilor sunt aproximate.

Sunetul motorului este făcut din trei înregistrări reale de pe Freesound, toate cu licență CC0: [„Bmw E60”](https://freesound.org/s/718130/) de C-R-I-X-U-S (mersul), [„Car Starting and Accelerating”](https://freesound.org/s/433584/) de jackthemurray (pornirea și ralantiul, la eșapament) și [„engine start BMW 320 VG91”](https://freesound.org/s/57939/) de joanfelipsound (electromotorul). Au fost aduse la turație constantă, egalizate și tăiate în bucle; turația buclelor este recalculată pentru un motor cu 6 cilindri.

Grafica folosește [three.js](https://threejs.org) (licență MIT, inclusă în `vendor/`). Texturile din `assets/` (cer, asfalt, zăpadă, iarbă, frunze, scoarță) sunt prelucrate din fotografii [Poly Haven](https://polyhaven.com), licență CC0. Caroseria și roțile sunt adaptate după [„[FREE] BMW M3 E30”](https://sketchfab.com/3d-models/ac3c7013434e403e8faff87948caf422) de [TinoD2](https://sketchfab.com/TinoD2), licență [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (modificat: separat pe piese, comprimat, cu alte materiale). Skyline-ul este adaptat după [„Nissan Skyline R34 GT-R”](https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c) de [Lexyc16](https://sketchfab.com/Lexyc16), aceeași licență [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (modificat: separat pe piese, comprimat, cu alte materiale, frâne și interior). Corpul, hainele și părul personajului vin din [MakeHuman](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md), ale cărui resurse grafice sunt CC0.
