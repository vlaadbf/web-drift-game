// Hărțile jocului: locul de pornire, linia de start. Le construiește city.js.

import { makeRoute } from './route.js';

const PI = Math.PI;
/** Cursă pe un drum real; lane = distanța culoarelor de axul drumului. */
const race = (name, data, lane) => ({
  name, city: true, data, wall: 0, probe: [-262, 0], spawn: { car: [-292.1, lane, PI / 2], player: [-293, 0.3, PI / 2] },
  kind: 'drag', strip: { start: -290, length: 402.34, lanes: [lane, -lane] }, // culoarul 0 e al jucătorului, 1 al adversarului
});
/** Cursă cu viraje sau drift, pe străzile aceluiași loc. pts: punctele traseului, de la start la sosire. */
const tour = (name, data, kind, pts) => {
  const route = makeRoute(pts), car = route.grid(0); return { name, city: true, data, wall: 0, kind, route, cleared: true, probe: [car[0], car[1]], spawn: { car, player: car } };
};
export const MAPS = {
  // Locurile curselor de drag, pe drumuri reale (tools/build_races.py): sfert de milă spre +x, axul pe z = 0. Cursa e în drag.js, decorul în strip.js
  industriala: race('Șoseaua Industrială, Constanța', 'industriala', 2.4),
  topraisar: race('Șoseaua Națională, Topraisar', 'topraisar', 2.4),
  agigea: race('Șoseaua Mangaliei, Agigea', 'agigea', 1.8),
  mamaia: race('Bulevardul Mamaia', 'mamaia', 2.4),
  // Cursele cu viraje și întrecerile de drift (route.js, tour.js), pe drumurile din aceleași fișiere
  'topraisar-cursa': tour('Topraisar', 'topraisar', 'cursa', [[-60, 0], [400.4, 0.4], [340.5, 140.3], [269.2, 283.1], [80.8, 138.3], [10.4, 230.3], [3.7, 238.2], [-167, 121.7], [-102.4, 0], [-40, 0]]),
  'agigea-cursa': tour('Agigea', 'agigea', 'cursa', [[150, 0], [-511.3, -0.8], [-587.3, -0.1], [-593, -135.1], [-595.4, -170.5], [-536.9, -171.6], [-542.9, -234.8], [-453.7, -233.2], [-413, -232.9], [-313.6, -228.7], [-219.7, -229.3], [-191.7, -227.3], [-169.4, -224.9], [-140.6, -224.2], [-90, -224.9]]),
  'agigea-drift': tour('Agigea', 'agigea', 'drift', [[-300, -228.6], [-313.6, -228.7], [-413, -232.9], [-542.9, -234.8], [-536.9, -171.6], [-595.4, -170.5], [-593, -135.1], [-587.3, -0.1], [-511.3, -0.8], [-340, -0.5]]),
  'industriala-cursa': tour('Zona Industrială, Constanța', 'industriala', 'cursa', [[-300, 0], [-99.5, 0], [-98.4, 13], [-95.1, 116.2], [12.1, 113], [13, 166.1], [40.2, 193.6], [116.3, 190.8], [113.3, 62.6], [111.2, 0], [308.6, 0], [475.9, 1.4], [476.8, 101], [478.4, 175.9], [475.2, 192.2], [467.2, 202.4], [291.1, 272.9]]),
  'industriala-drift': tour('Zona Industrială, Constanța', 'industriala', 'drift', [[100, 0], [308.6, 0], [475.9, 1.4], [476.8, 101], [478.4, 175.9], [475.2, 192.2], [467.2, 202.4], [260.8, 285]]),
  'mamaia-cursa': tour('Mamaia', 'mamaia', 'cursa', [[-300, 0.2], [-18.8, 0], [-26.3, 14.9], [-22.9, 204.4], [-517.8, 216.7], [-525.2, 212.7], [-540.4, 6.5], [-525.7, 5.3], [-489.7, 3.7], [-356, 0.9], [-230, 0]]),
  'mamaia-drift': tour('Mamaia', 'mamaia', 'drift', [[-200, 0], [59.3, 0], [61.9, 139.3], [-24, 140.8], [-22.9, 204.4], [-259.9, 210.3]]),
  // Tot județul Constanța: drumuri, clădiri, ape și relief din date reale, descărcate pe careuri în jurul mașinii (city.js)
  constanta: { name: 'Județul Constanța', city: true, county: true, wall: 0, best: 'bestConstanta', spawn: { car: [1096.2, 1600.9, 1.75], player: [1094.3, 1599.3, 0.85] }, probe: [1090, 1599] },
};
