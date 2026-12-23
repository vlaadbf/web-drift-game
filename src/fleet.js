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
    hood: V(0, 1.13, 0.85), hinge: V(0.8, 0, 0.82), hull: [0.86, 2.08, -1.97], exhaust: V(0.45, 0.25, -2.0),
    ws: { z: screen(1.619, 0.172, -0.851, -0.351, -0.054), x: [0.67, 0.56], y: [0.915, 1.29], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.97], [1.1, 0.9], [1.3, 0.82]],
    brake: { at: V(0.02, 0.44, -0.12), lie: 1.15, pull: 0.42 }, door: [0.74, -0.42], arch: 1.257, plate: 'CT 04 GTI', plates: [[0.42, 2.09, 0, 0], [0.5, -1.94, 0, 1]], lamp: V(0.58, 0.65, 1.95), beam: 2.1, dial: { kmh: 260, step: 20, rpm: 8, red: 6.5 },
    look: {
      make: 'vw', doors: 2, sport: true, hump: [0.1, 0.63, 0.092], vents: 'rect', stack: ['vents', 'radio', 'knobs', 'pocket'], seat: ['#2c2e32', '#44474d'], knob: 'golf', post: -0.56,
      dials: { layout: 'vw', ring: '#a9adb2', glow: '#4d8dff', needle: 0xff2a18, lcd: '#ff4a30' }, wheel: { spokes: [[0.1, 0.04, 0.02], [PI - 0.1, 0.04, 0.02], [PI * 1.5, 0.045, 0.03]], hub: [0.132, 0.112, 0.5], stitch: true }, stitch: 0x6a6d72,
    },
  },
  e46: {
    id: 'e46', name: 'BMW E46 320i', dir: 'e46', tex: ['tail', 'tire', 'emblems', 'badge2'], info: { year: 2002, hp: 170, kg: 1390, drive: 'spate' },
    paints: { argintiu: { name: 'Titansilber', color: 0x8f9296, metal: 0.62 }, negru: { name: 'Black Sapphire', color: 0x0b0d12, metal: 0.4 }, albastru: { name: 'Topasblau', color: 0x12306b, metal: 0.5 }, rosu: { name: 'Hellrot', color: 0x9a0d09, metal: 0 }, alb: { name: 'Alpinweiß', color: 0xe4e6e5, metal: 0 } },
    wheelbase: 2.725, zF: 1.3625, zR: -1.3625, trackF: 1.513, trackR: 1.513, wheelR: 0.3265, drop: 0, ...seated(V(0, 0.01, 0)),
    hood: V(0, 1.1, 0.7), hinge: V(0.8, 0, 0.72), hull: [0.87, 2.2, -2.2], exhaust: V(0.5, 0.25, -2.25),
    ws: { z: screen(1.408, 0.218, -0.96, -0.283, -0.109), x: [0.68, 0.53], y: [0.9, 1.3], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.97], [1.1, 0.88], [1.3, 0.8]],
    brake: { at: V(0.02, 0.44, -0.12), lie: 1.15, pull: 0.42 }, door: [0.7, -0.38], arch: 1.3625, plate: 'CT 46 BMW', plates: [[0.42, 2.2, 0, 0], [0.62, -2.18, 0, 1]], lamp: V(0.58, 0.62, 2.05), beam: 2.25, dial: { kmh: 260, step: 20, rpm: 7, red: 6.5 },
    look: {
      make: 'bmw', doors: 4, hump: [0.06, 0.64, 0.088], yaw: 0.14, vents: 'rect', stack: ['vents', 'radio', 'clima', 'pocket'], seat: ['#26272a', '#3b3d42'], post: -0.52, rear: -0.06,
      dials: { layout: 'bmw', ring: '#8f9398', glow: '#ff8a3c', needle: 0xff4a18 }, wheel: { spokes: [[0.12, 0.036, 0.018], [PI - 0.12, 0.036, 0.018], [PI * 1.5, 0.036, 0.02, 'decor']], hub: [0.128, 0.112, 0.6], thick: 0.017 },
    },
  },
  e36: {
    id: 'e36', name: 'BMW E36 328i', dir: 'e36', tex: ['tail', 'tire', 'emblems', 'brake'], info: { year: 1997, hp: 193, kg: 1395, drive: 'spate' },
    paints: { albastru: { name: 'Avusblau', color: 0x12337c, metal: 0.45 }, negru: { name: 'Cosmosschwarz', color: 0x0a0b0e, metal: 0.4 }, argintiu: { name: 'Arktissilber', color: 0x9b9fa3, metal: 0.62 }, rosu: { name: 'Hellrot', color: 0x9c0d09, metal: 0 }, alb: { name: 'Alpinweiß', color: 0xe5e7e6, metal: 0 } },
    wheelbase: 2.7, zF: 1.35, zR: -1.35, trackF: 1.42, trackR: 1.452, wheelR: 0.3235, drop: 0, ...seated(V(0, 0, 0)),
    hood: V(0, 1.08, 0.7), hinge: V(0.8, 0, 0.66), hull: [0.86, 2.1, -2.25], exhaust: V(0.45, 0.28, -2.25),
    ws: { z: screen(1.408, 0.218, -0.96, -0.283, -0.109), x: [0.66, 0.52], y: [0.88, 1.24], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.96], [1.1, 0.87], [1.3, 0.78]],
    brake: { at: V(0.02, 0.44, -0.12), lie: 1.15, pull: 0.42 }, door: [0.66, -0.56], arch: 1.35, plate: 'CT 36 DRF', plates: [[0.34, 2.13, 0, 0], [0.73, -2.2, 0, 1]], lamp: V(0.42, 0.57, 1.95), beam: 2.1, dial: { kmh: 260, step: 20, rpm: 7, red: 6.5 },
    look: {
      make: 'bmw', doors: 2, hump: [0.05, 0.64, 0.086], yaw: 0.2, vents: 'rect', stack: ['vents', 'clima', 'radio', 'pocket'], seat: ['#1f2023', '#34363b'], post: -0.6, decor: 0x1b1c1e,
      dials: { layout: 'bmw', glow: '#ff7a2c', needle: 0xff4a18 }, wheel: { spokes: [[0.1, 0.034, 0.017], [PI - 0.1, 0.034, 0.017], [PI * 1.5 - 0.42, 0.03, 0.016], [PI * 1.5 + 0.42, 0.03, 0.016]], hub: [0.13, 0.12, 0.6], thick: 0.0165 },
    },
  },
  e90: {
    id: 'e90', name: 'BMW E90 325i', dir: 'e90', tex: [], info: { year: 2010, hp: 218, kg: 1505, drive: 'spate' },
    paints: { negru: { name: 'Saphirschwarz', color: 0x0a0c10, metal: 0.42 }, gri: { name: 'Spacegrau', color: 0x3a3e44, metal: 0.55 }, alb: { name: 'Alpinweiß', color: 0xe5e7e7, metal: 0 }, albastru: { name: 'Le Mans Blau', color: 0x123a86, metal: 0.45 }, argintiu: { name: 'Titansilber', color: 0x8f9296, metal: 0.62 } },
    wheelbase: 2.762, zF: 1.381, zR: -1.381, trackF: 1.49, trackR: 1.49, wheelR: 0.318, drop: 0, ...seated(V(0, 0.02, 0.02)),
    hood: V(0, 1.12, 0.8), hinge: V(0.82, 0, 0.74), hull: [0.88, 2.14, -2.38], exhaust: V(0.5, 0.29, -2.35),
    ws: { z: screen(1.408, 0.218, -0.96, -0.283, -0.109), x: [0.68, 0.53], y: [0.95, 1.31], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.98], [1.1, 0.89], [1.3, 0.8]],
    brake: { at: V(0.02, 0.44, -0.12), lie: 1.15, pull: 0.42 }, door: [0.72, -0.36], arch: 1.381, plate: 'CT 90 BMW', plates: [[0.42, 2.16, 0, 0], [0.72, -2.3, 0, 1]], lamp: V(0.6, 0.64, 1.95), beam: 2.2, dial: { kmh: 260, step: 20, rpm: 7, red: 7 },
    look: {
      make: 'bmw', doors: 4, hump: [0.09, 0.63, 0.08], yaw: 0, screen: 'cowl', vents: 'rect', stack: ['vents', 'radio', 'clima'], seat: 0x141517, side: 0x111214, leather: true, stitch: 0x2c2d30, post: -0.52, rear: -0.08, decor: 0x6e7277,
      dials: { layout: 'pair', ring: '#9a9ea3', glow: '#ff7f2e', needle: 0xff4a18 }, wheel: { spokes: [[0.08, 0.036, 0.022], [PI - 0.08, 0.036, 0.022], [PI * 1.5, 0.04, 0.026, 'decor']], hub: [0.125, 0.115, 0.7], thick: 0.0175, keys: true },
    },
  },
  passat: {
    id: 'passat', name: 'VW Passat B6 2.0 TFSI', dir: 'passat', tex: [], info: { year: 2006, hp: 200, kg: 1500, drive: 'față' },
    paints: { argintiu: { name: 'Reflexsilber', color: 0x9a9da0, metal: 0.6 }, gri: { name: 'United Grey', color: 0x3c4146, metal: 0.5 }, negru: { name: 'Deep Black', color: 0x0a0b0d, metal: 0.4 }, albastru: { name: 'Shadow Blue', color: 0x0f1d3d, metal: 0.45 }, alb: { name: 'Candy White', color: 0xe6e7e4, metal: 0 } },
    wheelbase: 2.709, zF: 1.3545, zR: -1.3545, trackF: 1.56, trackR: 1.56, wheelR: 0.325, drop: 0, ...seated(V(0, 0.05, 0.08)),
    hood: V(0, 1.17, 0.9), hinge: V(0.84, 0, 0.82), hull: [0.9, 2.3, -2.42], exhaust: V(0.5, 0.25, -2.4),
    ws: { z: screen(1.408, 0.218, -0.96, -0.283, -0.109), x: [0.7, 0.56], y: [0.98, 1.36], bow: [0.04, 0.05] }, slim: [[0.2, 1.05], [0.6, 1.05], [0.85, 1], [1.1, 0.92], [1.3, 0.83]],
    brake: { at: V(0.02, 0.44, -0.12), lie: 1.15, pull: 0.42 }, door: [0.78, -0.36], arch: 1.3545, plate: 'CT 06 PAS', plates: [[0.42, 2.32, 0, 0], [0.7, -2.36, 0, 1]], lamp: V(0.62, 0.7, 2.05), beam: 2.3, dial: { kmh: 260, step: 20, rpm: 8, red: 6.5 },
    look: {
      make: 'vw', doors: 4, hump: [0.1, 0.63, 0.085], vents: 'rect', stack: ['vents', 'screen', 'clima'], seat: 0x2a2724, side: 0x1b1918, leather: true, decor: 'wood', post: -0.54, rear: -0.1, facia: 'soft',
      dials: { layout: 'vw', ring: '#b4b8bc', glow: '#5a98ff', needle: 0xff2a18, lcd: '#ff5a3c' }, wheel: { spokes: [[-0.18, 0.034, 0.02], [PI + 0.18, 0.034, 0.02], [PI * 1.5 - 0.5, 0.03, 0.018, 'decor'], [PI * 1.5 + 0.5, 0.03, 0.018, 'decor']], hub: [0.135, 0.12, 0.6], keys: true },
    },
  },
};
