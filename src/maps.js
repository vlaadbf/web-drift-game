// Hărțile jocului: traseu, padoc, locul de pornire. Decorul lor e construit în world.js și city.js.

const PI = Math.PI;
export const MAPS = {
  // Pista de drag: sfert de milă (402,34 m) în linie dreaptă, spre +x, pe două culoare. Cursa e în drag.js, decorul în strip.js
  drag: {
    name: 'Drag', wall: 2.6, flat: true, open: true, grid: [-380, -90, 761, 181],
    strip: { start: -290, length: 402.34, lanes: [3.1, -3.1] }, // culoarul 0 e al jucătorului, 1 al adversarului
    loop: [[-352, 0, 6.6], [-180, 0, 6.6], [0, 0, 6.6], [180, 0, 6.6], [352, 0, 6.6]],
    pad: { x: -332, z: 0, hx: 18, hz: 13, r: 5, a: 0 }, start: [0, -999, 0], tyreBend: 9, kerbBend: 9,
    spawn: { car: [-292.1, 3.1, PI / 2] }, probe: [-262, 0], poles: 30, best: 'bestDrag', mini: { k: [0.3, 0.3], c: [0, 0], w: 6 },
  },
  // Constanța, oraș deschis: de la Cazinou și centrul vechi până la Tăbăcărie. Străzi, clădiri și relief din date reale (city.js)
  constanta: { name: 'Județul Constanța', city: true, wall: 0, best: 'bestConstanta', spawn: { car: [1197, 1625, 2.17] }, probe: [1197, 1622] },
};
