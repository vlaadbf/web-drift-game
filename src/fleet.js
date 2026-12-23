// Mașinile de stradă din poveste: dimensiuni, vopsele și felul în care arată habitaclul. Caroseriile vin din assets/<id>/, interiorul din street.js.
// Aceleași axe ca în car.js: +X stânga, +Y sus, +Z înainte, originea la sol, la jumătatea ampatamentului.
import * as THREE from 'three';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Parbrizul din model: z după înălțime și lățime, din potrivirea făcută de tools/build_cars.mjs. */
const screen = (a, b, c, d, e) => (y, x) => a + b * y + c * y * y + d * x * x + e * y * x * x;
/** Pozițiile șoferului pleacă de la aceleași locuri ca în M3 și se mută odată cu habitaclul. */
const seated = (O, up = 0) => ({ cabin: O, seat: V(0.36, 0.47 + O.y, -0.36 + O.z), eye: V(0.36, 1.115 + up + O.y, -0.3 + O.z), wheelPos: V(0.36, 0.86 + O.y, 0.1 + O.z), wheelTilt: 0.42 });

export const FLEET = {
  golf4: {
    id: 'golf4', name: 'VW Golf 4 GTI', dir: 'golf4', tex: [], info: { year: 2001, hp: 150, kg: 1270, drive: 'față' },
    paints: { argintiu: { name: 'Reflexsilber', color: 0x9a9da0, metal: 0.6 }, negru: { name: 'Black Magic', color: 0x0b0c0e, metal: 0.35 }, albastru: { name: 'Indigoblau', color: 0x0d1c48, metal: 0.45 }, rosu: { name: 'Tornadorot', color: 0x9c0b08, metal: 0 }, verde: { name: 'Bright Green', color: 0x0c2b22, metal: 0.45 } },
    wheelbase: 2.515, zF: 1.2585, zR: -1.2565, trackF: 1.466, trackR: 1.466, wheelR: 0.321, drop: 0, ...seated(V(0, 0.02, 0.08)),
    hood: V(0, 1.13, 0.85), hinge: V(0.8, 0, 0.82), handle: V(0.88, 0.766, -0.25), out: 0.06, hull: [0.86, 2.08, -1.97], exhaust: V(0.45, 0.25, -2.0),
    ws: { z: screen(1.619, 0.172, -0.851, -0.351, -0.054), x: [0.67, 0.56], y: [0.915, 1.29], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.97], [1.1, 0.9], [1.3, 0.82]],
    brake: { at: V(0.02, 0.44, -0.12), lie: 1.15, pull: 0.42 }, door: [0.74, -0.42], arch: 1.257, plate: 'CT 04 GTI', plates: [[0.45, 2.16, 0, 0], [0.42, -1.95, 0, 1]], lamp: V(0.58, 0.65, 1.95), beam: 2.1, dial: { kmh: 260, step: 20, rpm: 8, red: 6.5 },
    look: {
      make: 'vw', doors: 2, sport: true, hump: [0.1, 0.63, 0.092], vents: 'rect', stack: ['vents', 'radio', 'knobs', 'pocket'], seat: ['#2c2e32', '#44474d'], knob: 'golf', post: -0.56,
      dials: { layout: 'vw', ring: '#a9adb2', glow: '#4d8dff', needle: 0xff2a18, lcd: '#ff4a30' }, wheel: { spokes: [[0.1, 0.04, 0.02], [PI - 0.1, 0.04, 0.02], [PI * 1.5, 0.045, 0.03]], hub: [0.132, 0.112, 0.5], stitch: true }, stitch: 0x6a6d72,
    },
  },
  e46: {
    id: 'e46', name: 'BMW E46 320i', dir: 'e46', tex: ['tail', 'tire', 'emblems', 'badge2'], info: { year: 2002, hp: 170, kg: 1390, drive: 'spate' },
    paints: { albastru: { name: 'Topasblau', color: 0x12306b, metal: 0.5 }, argintiu: { name: 'Titansilber', color: 0x8f9296, metal: 0.62 }, negru: { name: 'Black Sapphire', color: 0x0b0d12, metal: 0.4 }, rosu: { name: 'Hellrot', color: 0x9a0d09, metal: 0 }, alb: { name: 'Alpinweiß', color: 0xe4e6e5, metal: 0 } },
    wheelbase: 2.725, zF: 1.3625, zR: -1.3625, trackF: 1.513, trackR: 1.513, wheelR: 0.3265, drop: 0, ...seated(V(0, 0.01, 0)),
    hood: V(0, 1.1, 0.7), hinge: V(0.8, 0, 0.72), handle: V(0.88, 0.825, -0.25), out: 0.06, hull: [0.87, 2.2, -2.2], exhaust: V(0.5, 0.25, -2.25),
    ws: { z: screen(1.408, 0.218, -0.96, -0.283, -0.109), x: [0.68, 0.53], y: [0.9, 1.3], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.97], [1.1, 0.88], [1.3, 0.8]],
    brake: { at: V(0.02, 0.44, -0.12), lie: 1.15, pull: 0.42 }, door: [0.7, -0.38], arch: 1.3625, plate: 'CT 46 BMW', plates: [[0.42, 2.2, 0, 0], [0.75, -2.27, 0, 1]], lamp: V(0.58, 0.62, 2.05), beam: 2.25, dial: { kmh: 260, step: 20, rpm: 7, red: 6.5 },
    look: {
      make: 'bmw', doors: 4, hump: [0.06, 0.64, 0.088], yaw: 0.14, vents: 'rect', stack: ['vents', 'radio', 'clima', 'pocket'], seat: ['#26272a', '#3b3d42'], post: -0.52, rear: -0.06,
      dials: { layout: 'bmw', ring: '#8f9398', glow: '#ff8a3c', needle: 0xff4a18 }, wheel: { spokes: [[0.12, 0.036, 0.018], [PI - 0.12, 0.036, 0.018], [PI * 1.5, 0.036, 0.02, 'decor']], hub: [0.128, 0.112, 0.6], thick: 0.017 },
    },
  },
};
