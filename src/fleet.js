// Mașinile de stradă din poveste: dimensiuni, vopsele și felul în care arată habitaclul. Caroseriile vin din assets/<id>/, interiorul din street.js.
// Aceleași axe ca în car.js: +X stânga, +Y sus, +Z înainte, originea la sol, la jumătatea ampatamentului.
import * as THREE from 'three';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Parbrizul din model: z după înălțime și lățime, din potrivirea făcută de tools/build_cars.mjs. */
const screen = (a, b, c, d, e) => (y, x) => a + b * y + c * y * y + d * x * x + e * y * x * x;
/** Pozițiile șoferului pleacă de la aceleași locuri ca în M3 și se mută odată cu habitaclul. */
/** La mașinile cu habitaclul din model, volanul stă unde l-a pus autorul: [x, y, z, înclinare]; șoferul stă după scaunul din model. */
const modeled = (O, [wx, wy, wz, tilt], [ex, ey, ez], [sx, sy, sz]) => ({ cabin: O, seat: V(sx, sy, sz), eye: V(ex, ey, ez), wheelPos: V(wx, wy, wz), wheelTilt: tilt });
const seated = (O, up = 0) => ({ cabin: O, seat: V(0.36, 0.47 + O.y, -0.36 + O.z), eye: V(0.36, 1.115 + up + O.y, -0.3 + O.z), wheelPos: V(0.36, 0.86 + O.y, 0.1 + O.z), wheelTilt: 0.42 });

export const FLEET = {
  golf4: {
    id: 'golf4', name: 'VW Golf 4 GTI', dir: 'golf4', tex: [], info: { year: 2001, hp: 150, kg: 1270, drive: 'față' },
    paints: { argintiu: { name: 'Reflexsilber', color: 0x9a9da0, metal: 0.6 }, negru: { name: 'Black Magic', color: 0x0b0c0e, metal: 0.35 }, albastru: { name: 'Indigoblau', color: 0x0d1c48, metal: 0.45 }, rosu: { name: 'Tornadorot', color: 0x9c0b08, metal: 0 }, verde: { name: 'Bright Green', color: 0x0c2b22, metal: 0.45 } },
    wheelbase: 2.515, zF: 1.2585, zR: -1.2565, trackF: 1.466, trackR: 1.466, wheelR: 0.321, drop: 0, ...modeled(V(0, 0.02, 0.29), [0.365, 0.844, 0.4, 0.32], [0.363, 1.15, -0.09], [0.363, 0.49, -0.07]),
    hood: V(0, 1.13, 0.85), hinge: V(0.8, 0, 0.82), handle: V(0.88, 0.766, -0.25), out: 0.06, hull: [0.86, 2.08, -1.97], exhaust: V(0.45, 0.25, -2.0),
    ws: { z: screen(1.619, 0.172, -0.851, -0.351, -0.054), x: [0.67, 0.56], y: [0.915, 1.29], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.97], [1.1, 0.9], [1.3, 0.82]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.74, -0.42], arch: 1.257, plate: 'CT 04 GTI', plates: [[0.45, 2.16, 0, 0], [0.42, -1.95, 0, 1]], lamp: V(0.58, 0.65, 1.95), beam: 2.1, dial: { kmh: 260, step: 20, rpm: 8, red: 6.5 },
    look: {
      make: 'vw', sill: 0.81, doors: 2, sport: true, hump: [0.1, 0.63, 0.092], vents: 'rect', stack: ['vents', 'radio', 'knobs', 'pocket'], seat: ['#2c2e32', '#44474d'], knob: 'golf', post: -0.56,
      dials: { layout: 'golf4', ring: '#a9adb2', glow: '#4d8dff', needle: 0xff2a18, lcd: '#ff4a30' }, wheel: { spokes: [[0.1, 0.04, 0.02], [PI - 0.1, 0.04, 0.02], [PI * 1.5, 0.045, 0.03]], hub: [0.15, 0.135, 0.62], taper: 0.22, stitch: true }, stitch: 0x6a6d72,
    },
  },
  e46: {
    id: 'e46', name: 'BMW E46 320i', dir: 'e46', tex: ['tail', 'tire', 'emblems', 'badge2'], info: { year: 2002, hp: 170, kg: 1390, drive: 'spate' },
    paints: { albastru: { name: 'Topasblau', color: 0x12306b, metal: 0.5 }, argintiu: { name: 'Titansilber', color: 0x8f9296, metal: 0.62 }, negru: { name: 'Black Sapphire', color: 0x0b0d12, metal: 0.4 }, rosu: { name: 'Hellrot', color: 0x9a0d09, metal: 0 }, alb: { name: 'Alpinweiß', color: 0xe4e6e5, metal: 0 } },
    wheelbase: 2.725, zF: 1.3625, zR: -1.3625, trackF: 1.513, trackR: 1.513, wheelR: 0.3265, drop: 0, ...seated(V(0, 0.01, 0)),
    hood: V(0, 1.1, 0.7), hinge: V(0.8, 0, 0.72), handle: V(0.88, 0.825, -0.25), out: 0.06, hull: [0.87, 2.2, -2.2], exhaust: V(0.5, 0.25, -2.25),
    ws: { z: screen(1.408, 0.218, -0.96, -0.283, -0.109), x: [0.68, 0.53], y: [0.9, 1.3], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.97], [1.1, 0.88], [1.3, 0.8]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.7, -0.38], arch: 1.3625, plate: 'CT 46 BMW', plates: [[0.42, 2.2, 0, 0], [0.75, -2.27, 0, 1]], lamp: V(0.58, 0.62, 2.05), beam: 2.25, dial: { kmh: 260, step: 20, rpm: 7, red: 6.5 },
    look: {
      make: 'bmw', sill: 0.77, doors: 4, hump: [0.06, 0.64, 0.088], yaw: 0.14, vents: 'rect', stack: ['vents', 'radio', 'clima', 'pocket'], seat: ['#26272a', '#3b3d42'], post: -0.52, rear: -0.06,
      dials: { layout: 'bmw', ring: '#8f9398', glow: '#ff8a3c', needle: 0xff4a18 }, wheel: { spokes: [[0.12, 0.036, 0.018], [PI - 0.12, 0.036, 0.018], [PI * 1.5, 0.036, 0.02, 'decor']], hub: [0.128, 0.112, 0.6], thick: 0.017 },
    },
  },
  e36: {
    id: 'e36', name: 'BMW E36 328i', dir: 'e36', tex: ['tail', 'tire', 'emblems'], info: { year: 1997, hp: 193, kg: 1395, drive: 'spate' },
    paints: { albastru: { name: 'Avusblau', color: 0x12337c, metal: 0.45 }, negru: { name: 'Cosmosschwarz', color: 0x0a0b0e, metal: 0.4 }, argintiu: { name: 'Arktissilber', color: 0x9b9fa3, metal: 0.62 }, rosu: { name: 'Hellrot', color: 0x9c0d09, metal: 0 }, alb: { name: 'Alpinweiß', color: 0xe5e7e6, metal: 0 } },
    wheelbase: 2.7, zF: 1.35, zR: -1.35, trackF: 1.42, trackR: 1.452, wheelR: 0.3235, disc: -0.065, drop: 0, ...seated(V(0, 0, 0)),
    hood: V(0, 1.08, 0.7), hinge: V(0.8, 0, 0.66), handle: V(0.86, 0.8, -0.4), out: 0.04, hull: [0.86, 2.1, -2.25], exhaust: V(0.45, 0.28, -2.25),
    ws: { z: screen(2.446, -1.791, -0.05, -0.781, 0.305), x: [0.66, 0.52], y: [0.88, 1.24], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.96], [1.1, 0.87], [1.3, 0.78]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.66, -0.56], arch: 1.35, plate: 'CT 36 DRF', plates: [[0.34, 2.13, 0, 0], [0.745, -2.222, 0, 1]], lamp: V(0.42, 0.57, 1.95), beam: 2.1, dial: { kmh: 260, step: 20, rpm: 7, red: 6.5 },
    look: {
      make: 'bmw', sill: 0.74, visor: 0.035, doors: 2, hump: [0.05, 0.64, 0.086], yaw: 0.2, vents: 'rect', stack: ['vents', 'clima', 'radio', 'pocket'], seat: ['#1f2023', '#34363b'], post: -0.6, decor: 0x1b1c1e,
      dials: { layout: 'bmw', glow: '#ff7a2c', needle: 0xff4a18 }, wheel: { spokes: [[0.1, 0.034, 0.017], [PI - 0.1, 0.034, 0.017], [PI * 1.5 - 0.42, 0.03, 0.016], [PI * 1.5 + 0.42, 0.03, 0.016]], hub: [0.13, 0.12, 0.6], thick: 0.0165 },
    },
  },
  e90: {
    id: 'e90', name: 'BMW E90 325i', dir: 'e90', tex: [], info: { year: 2010, hp: 218, kg: 1505, drive: 'spate' },
    paints: { negru: { name: 'Saphirschwarz', color: 0x0a0c10, metal: 0.42 }, gri: { name: 'Spacegrau', color: 0x3a3e44, metal: 0.55 }, alb: { name: 'Alpinweiß', color: 0xe5e7e7, metal: 0 }, albastru: { name: 'Le Mans Blau', color: 0x123a86, metal: 0.45 }, argintiu: { name: 'Titansilber', color: 0x8f9296, metal: 0.62 } },
    wheelbase: 2.762, zF: 1.381, zR: -1.381, trackF: 1.49, trackR: 1.49, wheelR: 0.318, drop: 0, ...modeled(V(0, 0.02, 0.18), [0.366, 0.877, 0.299, 0.35], [0.38, 1.16, -0.19], [0.385, 0.5, -0.14]),
    hood: V(0, 1.12, 0.8), hinge: V(0.82, 0, 0.74), handle: V(0.9, 0.82, -0.25), out: 0.08, hull: [0.88, 2.14, -2.38], exhaust: V(0.5, 0.29, -2.35),
    ws: { z: screen(1.818, -0.523, -0.527, -0.327, 0.002), x: [0.68, 0.53], y: [0.95, 1.31], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.98], [1.1, 0.89], [1.3, 0.8]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.72, -0.36], arch: 1.381, plate: 'CV 29 GOE', plates: [[0.42, 2.16, 0, 0], [0.72, -2.3, 0, 1]], lamp: V(0.6, 0.64, 1.95), beam: 2.2, dial: { kmh: 260, step: 20, rpm: 7, red: 7 },
    look: {
      make: 'bmw', sill: 0.87, doors: 4, hump: [0.09, 0.63, 0.08], yaw: 0, screen: 'cowl', vents: 'rect', stack: ['vents', 'radio', 'clima'], seat: 0x141517, side: 0x111214, leather: true, stitch: 0x2c2d30, post: -0.52, rear: -0.08, decor: 0x6e7277,
      dials: { layout: 'e90', ring: '#9a9ea3', glow: '#ff7f2e', needle: 0xff4a18 }, wheel: { spokes: [[0.08, 0.036, 0.022], [PI - 0.08, 0.036, 0.022], [PI * 1.5, 0.04, 0.026, 'decor']], hub: [0.125, 0.115, 0.7], thick: 0.0175, keys: true },
    },
  },
  golf5: {
    id: 'golf5', name: 'VW Golf 5 GTI', dir: 'golf5', tex: [], info: { year: 2006, hp: 200, kg: 1336, drive: 'față' },
    paints: { rosu: { name: 'Tornadorot', color: 0x9c0b08, metal: 0 }, negru: { name: 'Deep Black', color: 0x0a0b0d, metal: 0.4 }, alb: { name: 'Candy White', color: 0xe6e7e4, metal: 0 }, argintiu: { name: 'Reflexsilber', color: 0x9a9da0, metal: 0.6 }, gri: { name: 'United Grey', color: 0x3c4146, metal: 0.5 } },
    wheelbase: 2.578, zF: 1.289, zR: -1.289, trackF: 1.53, trackR: 1.53, wheelR: 0.318, drop: 0, ...seated(V(0, 0.05, 0.03)),
    hood: V(0, 1.17, 0.9), hinge: V(0.82, 0, 0.83), handle: V(0.89, 0.83, -0.115), out: 0.08, hull: [0.88, 2.17, -2.02], exhaust: V(0.54, 0.26, -2.02),
    ws: { z: screen(0.295, 2.557, -1.811, 0.097, -0.334), x: [0.71, 0.61], y: [0.985, 1.38], bow: [0.04, 0.05] }, slim: [[0.2, 1.03], [0.6, 1.03], [0.85, 0.99], [1.1, 0.91], [1.3, 0.82]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.84, -0.25], arch: 1.289, plate: 'CT 05 MIN', plates: [[0.49, 2.145, 0, 0], [0.5, -2.021, 0, 1]], lamp: V(0.6, 0.69, 1.95), beam: 2.2, dial: { kmh: 280, step: 20, rpm: 8, red: 6.5 },
    look: {
      make: 'vw', sill: 0.89, doors: 4, sport: true, hump: [0.1, 0.63, 0.085], vents: 'rect', stack: ['vents', 'radio', 'clima'], seat: ['#26282c', '#8d9095'], knob: 'golf', post: -0.54, rear: -0.1,
      dials: { layout: 'vw', ring: '#b4b8bc', glow: '#5a98ff', needle: 0xff2a18, lcd: '#ff5a3c' }, wheel: { spokes: [[0.05, 0.04, 0.02], [PI - 0.05, 0.04, 0.02], [PI * 1.5, 0.045, 0.024, 'decor']], hub: [0.125, 0.115, 0.6], stitch: true, keys: true }, stitch: 0xa51410,
    },
  },
  a159: {
    id: 'a159', name: 'Alfa Romeo 159', dir: 'a159', tex: [], info: { year: 2009, hp: 200, kg: 1430, drive: 'față' },
    paints: { negru: { name: 'Nero', color: 0x08090b, metal: 0.3 }, rosu: { name: 'Rosso Alfa', color: 0x8e0a0c, metal: 0 }, gri: { name: 'Grigio Titanio', color: 0x4a4e52, metal: 0.55 }, argintiu: { name: 'Grigio Chiaro', color: 0x9a9da0, metal: 0.6 }, albastru: { name: 'Blu Misurina', color: 0x14305e, metal: 0.45 } },
    wheelbase: 2.7, zF: 1.35, zR: -1.35, trackF: 1.59, trackR: 1.59, wheelR: 0.325, drop: 0, ...seated(V(0, 0.03, 0.08)),
    hood: V(0, 1.12, 0.95), hinge: V(0.85, 0, 0.87), handle: V(0.93, 0.83, -0.12), out: 0.08, hull: [0.91, 2.35, -2.36], exhaust: V(0.54, 0.28, -2.32),
    ws: { z: screen(0.006, 3.445, -2.371, 0.105, -0.342), x: [0.73, 0.63], y: [0.98, 1.33], bow: [0.04, 0.05] }, slim: [[0.2, 1.06], [0.6, 1.06], [0.85, 1.02], [1.1, 0.93], [1.3, 0.83]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.88, -0.26], arch: 1.35, plate: 'CT 159 DN', plates: [[0.532, 2.226, 0, 0, 0.43, 0.36], [0.56, -2.346, 0, 1]], badges: [[0.712, 2.297, -0.25, 0.036], [0.985, -2.312, 0, 0.038]], lamp: V(0.58, 0.67, 2.05), beam: 2.3, dial: { kmh: 260, step: 20, rpm: 7, red: 6 },
    look: {
      make: 'alfa', sill: 0.89, doors: 4, hump: [0.1, 0.63, 0.085], vents: 'round', stack: ['radio', 'clima'], seat: 0x17181a, side: 0x131416, leather: true, stitch: 0x3a3c40, post: -0.54, rear: -0.1, decor: 0x8a8d91,
      dials: { layout: 'alfa', ring: '#b4b8bc', glow: '#ff3a24', needle: 0xff2a18, lcd: '#ff3a24' }, wheel: { spokes: [[0.1, 0.036, 0.022], [PI - 0.1, 0.036, 0.022], [PI * 1.5, 0.04, 0.026, 'decor']], hub: [0.125, 0.115, 0.95], thick: 0.0175, keys: true },
    },
  },
  passat: {
    id: 'passat', name: 'VW Passat B6 2.0 TFSI', dir: 'passat', tex: [], info: { year: 2006, hp: 200, kg: 1480, drive: 'față' },
    paints: { gri: { name: 'United Grey', color: 0x3c4146, metal: 0.5 }, argintiu: { name: 'Reflexsilber', color: 0x9a9da0, metal: 0.6 }, negru: { name: 'Deep Black', color: 0x0a0b0d, metal: 0.4 }, albastru: { name: 'Shadow Blue', color: 0x0f1d3d, metal: 0.45 }, alb: { name: 'Candy White', color: 0xe6e7e4, metal: 0 } },
    wheelbase: 2.709, zF: 1.3545, zR: -1.3545, trackF: 1.55, trackR: 1.55, wheelR: 0.324, drop: 0, ...seated(V(0, 0.05, 0.08)),
    hood: V(0, 1.17, 0.95), hinge: V(0.84, 0, 0.87), handle: V(0.92, 0.84, -0.12), out: 0.08, hull: [0.9, 2.3, -2.5], exhaust: V(0.5, 0.25, -2.5),
    ws: { z: screen(0.21, 2.915, -2.023, 0.105, -0.34), x: [0.72, 0.62], y: [0.99, 1.37], bow: [0.04, 0.05] }, slim: [[0.2, 1.05], [0.6, 1.05], [0.85, 1], [1.1, 0.92], [1.3, 0.83]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.88, -0.26], arch: 1.3545, plate: 'CT 06 PAS', plates: [[0.478, 2.294, 0, 0], [0.8, -2.437, 0.12, 1]], lamp: V(0.61, 0.67, 2.05), beam: 2.3, dial: { kmh: 260, step: 20, rpm: 8, red: 6.5 },
    look: {
      make: 'vw', sill: 0.89, doors: 4, hump: [0.1, 0.63, 0.085], vents: 'rect', stack: ['vents', 'radio', 'clima'], seat: 0x2a2724, side: 0x1b1918, leather: true, decor: 'wood', post: -0.54, rear: -0.1,
      dials: { layout: 'vw', ring: '#b4b8bc', glow: '#5a98ff', needle: 0xff2a18, lcd: '#ff5a3c' }, wheel: { spokes: [[-0.18, 0.034, 0.02], [PI + 0.18, 0.034, 0.02], [PI * 1.5 - 0.5, 0.03, 0.018, 'decor'], [PI * 1.5 + 0.5, 0.03, 0.018, 'decor']], hub: [0.135, 0.12, 0.6], keys: true },
    },
  },
  a4: {
    id: 'a4', name: 'Audi A4 1.8 T', dir: 'a4', tex: [], info: { year: 2001, hp: 150, kg: 1420, drive: 'față' },
    paints: { albastru: { name: 'Santorinblau', color: 0x10264f, metal: 0.45 }, argintiu: { name: 'Lichtsilber', color: 0x9b9ea1, metal: 0.62 }, negru: { name: 'Brillantschwarz', color: 0x08090b, metal: 0 }, rosu: { name: 'Amulettrot', color: 0x6e0a0c, metal: 0.25 }, verde: { name: 'Kaktusgrün', color: 0x1c3a31, metal: 0.45 } },
    wheelbase: 2.65, zF: 1.326, zR: -1.326, trackF: 1.514, trackR: 1.514, wheelR: 0.32, drop: 0, ...seated(V(0, 0.02, 0.02)),
    hood: V(0, 1.1, 0.95), hinge: V(0.82, 0, 0.85), handle: V(0.9, 0.82, -0.05), out: 0.08, hull: [0.87, 2.24, -2.3], exhaust: V(0.5, 0.25, -2.25),
    ws: { z: screen(0.735, 1.847, -1.594, -0.061, -0.222), x: [0.66, 0.54], y: [0.96, 1.32], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.98], [1.1, 0.89], [1.3, 0.8]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.84, -0.22], arch: 1.326, plate: 'CT 01 ALX', plates: [[0.447, 2.262, -0.07, 0], [0.822, -2.208, 0.43, 1]], lamp: V(0.55, 0.64, 2.0), beam: 2.2, dial: { kmh: 260, step: 20, rpm: 8, red: 6.5 },
    look: {
      make: 'audi', sill: 0.87, visor: 0.03, doors: 4, hump: [0.09, 0.63, 0.085], vents: 'rect', stack: ['vents', 'radio', 'clima'], seat: 0x1b1c1f, side: 0x141517, leather: true, stitch: 0x303236, post: -0.5, rear: -0.08, decor: 0x7b7f83,
      dials: { layout: 'vw', ring: '#b4b8bc', glow: '#ff2a1c', needle: 0xff2a18, lcd: '#ff2a1c' }, wheel: { spokes: [[0.08, 0.04, 0.022], [PI - 0.08, 0.04, 0.022], [PI * 1.5 - 0.3, 0.032, 0.02], [PI * 1.5 + 0.3, 0.032, 0.02]], hub: [0.13, 0.12, 0.65], thick: 0.0175 },
    },
  },
  e92: {
    id: 'e92', name: 'BMW E92 M3', dir: 'e92', tex: [], info: { year: 2009, hp: 420, kg: 1580, drive: 'spate' },
    paints: { alb: { name: 'Alpinweiß', color: 0xe5e7e7, metal: 0 }, negru: { name: 'Jerezschwarz', color: 0x090b10, metal: 0.42 }, rosu: { name: 'Melbournerot', color: 0x8a0d10, metal: 0.4 }, albastru: { name: 'Interlagosblau', color: 0x14234f, metal: 0.45 }, gri: { name: 'Spacegrau', color: 0x3a3e44, metal: 0.55 } },
    wheelbase: 2.737, zF: 1.3685, zR: -1.3685, trackF: 1.54, trackR: 1.54, wheelR: 0.334, drop: 0, ...modeled(V(0, -0.01, 0.24), [0.366, 0.847, 0.359, 0.35], [0.38, 1.12, -0.13], [0.385, 0.47, -0.08]),
    hood: V(0, 1.05, 0.8), hinge: V(0.82, 0, 0.74), handle: V(0.9, 0.78, -0.45), out: 0.08, hull: [0.9, 2.2, -2.36], exhaust: V(0.5, 0.29, -2.35),
    ws: { z: screen(1.561, -0.02, -0.825, -0.203, -0.172), x: [0.69, 0.57], y: [0.88, 1.28], bow: [0.04, 0.05] }, slim: [[0.2, 1], [0.6, 1], [0.85, 0.98], [1.1, 0.87], [1.3, 0.78]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.72, -0.62], arch: 1.3685, plate: 'CT 23 NDY', plates: [[0.43, 2.222, 0, 0], [0.69, -2.36, 0, 1]], badges: [[0.735, 1.99, -1.0], [0.795, -2.328, 0, 0.034]], lamp: V(0.6, 0.6, 1.95), beam: 2.2, dial: { kmh: 330, step: 30, rpm: 9, red: 8.3 },
    look: {
      make: 'bmw', sill: 0.82, doors: 2, hump: [0.09, 0.61, 0.08], yaw: 0, screen: 'cowl', vents: 'rect', stack: ['vents', 'radio', 'clima'], seat: 0x141517, side: 0x111214, leather: true, stitch: 0x2c2d30, post: -0.62, rear: -0.08, decor: 0x26282b,
      dials: { layout: 'e90', ring: '#9a9ea3', glow: '#f2f4f6', needle: 0xff4a18 }, wheel: { spokes: [[0.08, 0.036, 0.022], [PI - 0.08, 0.036, 0.022], [PI * 1.5, 0.04, 0.026, 'decor']], hub: [0.12, 0.11, 0.75], thick: 0.0185, keys: true },
    },
  },
  f30: {
    id: 'f30', name: 'BMW F30 328i Sport Line', dir: 'f30', tex: [], info: { year: 2012, hp: 245, kg: 1430, drive: 'spate' },
    paints: { rosu: { name: 'Melbourne Rot', color: 0x8e0c0e, metal: 0.4 }, negru: { name: 'Saphirschwarz', color: 0x0a0c10, metal: 0.42 }, alb: { name: 'Alpinweiß', color: 0xe5e7e7, metal: 0 }, albastru: { name: 'Estorilblau', color: 0x103a8c, metal: 0.45 }, gri: { name: 'Mineralgrau', color: 0x33373c, metal: 0.55 } },
    wheelbase: 2.81, zF: 1.4046, zR: -1.4046, trackF: 1.544, trackR: 1.58, wheelR: 0.34, drop: 0, ...modeled(V(0, 0.03, 0.16), [0.34, 0.908, 0.279, 0.35], [0.343, 1.18, -0.2], [0.343, 0.51, -0.14]),
    hood: V(0, 1.12, 0.85), hinge: V(0.83, 0, 0.72), handle: V(0.92, 0.84, -0.22), out: 0.09, hull: [0.89, 2.2, -2.42], exhaust: V(0.5, 0.3, -2.42),
    ws: { z: screen(2.001, -0.821, -0.367, -0.118, -0.192), x: [0.7, 0.58], y: [0.94, 1.38], bow: [0.04, 0.05] }, slim: [[0.2, 1.02], [0.6, 1.02], [0.85, 0.99], [1.1, 0.91], [1.3, 0.82]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.76, -0.36], arch: 1.4046, plate: 'CT 11 VBF', plates: [[0.45, 2.2, 0, 0], [0.75, -2.365, 0, 1]], badges: [[0.737, 2.113, -0.95], [0.925, -2.353, 0.12, 0.038]], lamp: V(0.62, 0.66, 2.0), beam: 2.2, dial: { kmh: 260, step: 20, rpm: 7, red: 7 },
    look: {
      make: 'bmw', sill: 0.87, doors: 4, hump: [0.08, 0.63, 0.08], yaw: 0.12, screen: 'float', vents: 'rect', stack: ['vents', 'radio', 'clima'], seat: 0x161719, side: 0x111214, leather: true, stitch: 0xb01818, post: -0.52, rear: -0.08, decor: 0x0c0d0e,
      dials: { layout: 'bmw', ring: '#c23028', glow: '#f2f4f6', needle: 0xff3a20 }, wheel: { spokes: [[0.06, 0.034, 0.022], [PI - 0.06, 0.034, 0.022], [PI * 1.5, 0.042, 0.03, 'decor']], hub: [0.122, 0.11, 0.7], thick: 0.0185, keys: true, stitch: true },
    },
  },
};
