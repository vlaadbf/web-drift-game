// Hărțile jocului: locul de pornire, linia de start. Le construiește city.js.

const PI = Math.PI;
/** Cursă pe un drum real; lane = distanța culoarelor de axul drumului. */
const race = (name, data, lane) => ({
  name, city: true, data, wall: 0, probe: [-262, 0], spawn: { car: [-292.1, lane, PI / 2], player: [-293, 0.3, PI / 2] },
  strip: { start: -290, length: 402.34, lanes: [lane, -lane] }, // culoarul 0 e al jucătorului, 1 al adversarului
});
export const MAPS = {
  // Locurile curselor de drag, pe drumuri reale (tools/build_races.py): sfert de milă spre +x, axul pe z = 0. Cursa e în drag.js, decorul în strip.js
  industriala: race('Șoseaua Industrială, Constanța', 'industriala', 2.4),
  topraisar: race('Șoseaua Națională, Topraisar', 'topraisar', 2.4),
  agigea: race('Șoseaua Mangaliei, Agigea', 'agigea', 1.8),
  mamaia: race('Bulevardul Mamaia', 'mamaia', 2.4),
  // Tot județul Constanța: drumuri, clădiri, ape și relief din date reale, descărcate pe careuri în jurul mașinii (city.js)
  constanta: { name: 'Județul Constanța', city: true, county: true, wall: 0, best: 'bestConstanta', spawn: { car: [1096.2, 1600.9, 1.75], player: [1094.3, 1599.3, 0.85] }, probe: [1090, 1599] },
};
