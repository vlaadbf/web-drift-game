# Drift E30

Simulator de drift în browser, cu un BMW E30 M3 și trei hărți: Arena, Ebisu Minami, după circuitul real din Japonia, și Constanța, un oraș deschis de 3,3 × 4,1 km, cu străzile și clădirile reale. Mergi până la mașină, te urci, pornești motorul și derapezi. Merge pe telefon (se poate adăuga pe ecranul principal și funcționează offline) și pe calculator.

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

Pe ecranul de start alegi harta și apeși JOACĂ. Culoarea mașinii, vremea și sunetul sunt sub butonul din dreapta sus. Grafica are o singură treaptă, cea mare; rezoluția se reglează singură dacă telefonul nu ține pasul.

## Structură

- `src/car.js` – mașina: încarcă modelul din `assets/car/` și adaugă interiorul, luminile și ștergătoarele
- `tools/build_car.py` – pregătește modelul mașinii pentru web
- `src/physics.js` – anvelope, motor, ambreiaj, cutie, transfer de greutate; nu depinde de grafică
- `src/world.js` – pista, parapetul, decorul și coliziunile, toate dintr-un câmp de distanțe
- `src/maps.js` – hărțile: traseu, padoc, locul de pornire
- `src/ebisu.js`, `src/japan.js` – cursul de sud (Minami) de la Ebisu: date reale (traseu, clădiri, relief) și decorul; `tools/build_ebisu.py` generează `src/ebisu.js` din `tools/ebisu_osm.json`
- `src/city.js` – Constanța: orașul se construiește pe pătrate de 128 m în jurul jucătorului (străzi, borduri, marcaje, clădiri, copaci, mare, coliziuni); datele stau în `assets/city/constanta.json`, generat de `tools/build_constanta.py`
- `src/facades.js`, `src/landmarks.js` – fațadele clădirilor; Cazinoul, Moscheea Carol I, Catedrala și Muzeul de Istorie
- `src/traffic.js` – mașinile parcate, traficul și oamenii de pe trotuare
- `src/life.js` – spectatorii, steagurile, mașinile parcate și corturile
- `src/human.js` – personajul: schelet, mers, cinematică inversă; `tools/build_human.py` îi generează fișierele din `assets/human`
- `src/fx.js`, `src/film.js` – fum, urme, ninsoare; aer luminat de faruri, umbre de contact, mișcare estompată, claritate și granulație
- `src/audio.js` – sunet sintetizat
- `src/main.js` – bucla jocului, camere, meniu, punctaj
- `sw.js`, `manifest.webmanifest` – instalare pe telefon și mers offline. Când adaugi un fișier nou, trece-l și în lista din `sw.js`.

Harta Ebisu: traseul, clădirile și drumurile sunt © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licență ODbL. Relieful vine din [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) (în Japonia, date GSI). Pantele pistei sunt netezite și limitate la 11%, iar lățimea, bordurile, portalul și finisajele clădirilor sunt aproximate.

Harta Constanța: străzile, clădirile, plajele, trecerile de pietoni și o parte din copaci vin din [Overture Maps](https://docs.overturemaps.org/attribution/) (ediția 2026-12-16), adică © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licență ODbL, plus amprente de clădiri din Esri Community Maps și Microsoft ML Buildings. Relieful vine din Terrain Tiles, netezit și cu panta străzilor limitată. Înălțimea clădirilor e cea reală doar unde e trecut numărul de etaje; în rest e estimată după tipul clădirii. Culorile, vitrinele, mașinile parcate și cei mai mulți stâlpi și copaci sunt așezați automat.

Grafica folosește [three.js](https://threejs.org) (licență MIT, inclusă în `vendor/`). Texturile din `assets/` (cer, asfalt, zăpadă, iarbă, frunze, scoarță) sunt prelucrate din fotografii [Poly Haven](https://polyhaven.com), licență CC0. Caroseria și roțile sunt adaptate după [„[FREE] BMW M3 E30”](https://sketchfab.com/3d-models/ac3c7013434e403e8faff87948caf422) de [TinoD2](https://sketchfab.com/TinoD2), licență [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (modificat: separat pe piese, comprimat, cu alte materiale). Corpul, hainele și părul personajului vin din [MakeHuman](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md), ale cărui resurse grafice sunt CC0.
