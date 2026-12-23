// Hărțile jocului: traseu, padoc, locul de pornire. Decorul lor e construit în world.js și japan.js.
import ebisu from './ebisu.js';

const PI = Math.PI;
/** Cursă pe un drum real; lane = distanța culoarelor de axul drumului. */
const race = (name, data, lane) => ({
  name, city: true, data, wall: 0, best: 'bestDrag', probe: [-262, 0], spawn: { car: [-292.1, lane, PI / 2], player: [-293, 0.3, PI / 2] },
  strip: { start: -290, length: 402.34, lanes: [lane, -lane] }, // culoarul 0 e al jucătorului, 1 al adversarului
});
export const MAPS = {
  arena: {
    name: 'Arena', wall: 5.2, flat: true, sun: true,
    // linia mediană [x, z, semilățime]
    loop: [
      [-95, -66, 6], [-40, -68, 6.5], [20, -68, 6.5], [70, -66, 6.5], [112, -52, 7], [128, -18, 7.5], [108, 12, 7.5], [72, 14, 6.5],
      [42, -8, 6], [8, -18, 6], [-20, 2, 6.5], [-14, 32, 7], [18, 44, 6.5], [58, 48, 6], [98, 56, 6.5], [122, 84, 7.5], [98, 112, 7.5],
      [50, 104, 6.5], [0, 92, 6], [-50, 96, 6.5], [-96, 108, 7], [-126, 84, 7.5], [-112, 52, 7], [-78, 32, 6.5], [-76, 2, 6.5], [-112, -12, 7], [-128, -44, 7],
    ],
    pad: { x: -25, z: -98, hx: 62, hz: 22, r: 6, a: 0 }, parking: [-17, -112], start: [-8, -68.2, 0], tyreBend: 0.024, kerbBend: 0.013,
    spawn: { car: [-22, -96, PI / 2 + 0.25], player: [-25.5, -101.5, 0.9] }, probe: [-26, -88], poles: 26, best: 'best', mini: { k: [0.82, 0.8], c: [0, 0], w: 7 },
  },
  // Cursul de sud (Minami) de la Ebisu, Nihonmatsu, prefectura Fukushima: traseu, clădiri și relief din date reale
  ebisu: {
    name: 'Ebisu Minami', wall: 2.6, loop: ebisu.loop, cut: ebisu.cut, data: ebisu,
    pad: { x: -38, z: 5, hx: 14, hz: 6.5, r: 3, a: 0.46 }, start: [40, 73.3, 0.475], tyreBend: 0.06, kerbBend: 0.03,
    spawn: { car: [-37, 4, 1.11], player: [-38.8, -1.6, 0.75] }, probe: [-30, 2], poles: 22, best: 'bestEbisu', mini: { k: [0.76, 0.86], c: [0, 0], w: 5 },
  },
  // Locurile curselor de drag, pe drumuri reale (tools/build_races.py): sfert de milă spre +x, axul pe z = 0. Cursa e în drag.js, decorul în strip.js
  industriala: race('Șoseaua Industrială, Constanța', 'industriala', 2.4),
  topraisar: race('Șoseaua Națională, Topraisar', 'topraisar', 2.4),
  agigea: race('Șoseaua Mangaliei, Agigea', 'agigea', 1.8),
  mamaia: race('Bulevardul Mamaia', 'mamaia', 2.4),
  // Constanța, oraș deschis: de la Cazinou și centrul vechi până la Tăbăcărie. Străzi, clădiri și relief din date reale (city.js)
  constanta: { name: 'Constanța', city: true, wall: 0, best: 'bestConstanta', spawn: { car: [1197, 1625, 2.17], player: [1191.6, 1625.4, 1.95] }, probe: [1197, 1622] },
};
