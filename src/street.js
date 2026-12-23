// Mașinile de stradă: materialele caroseriei și habitaclul, construit din cod după fiecare mașină adevărată.
// Ce diferă de la una la alta (bord, ceasuri, volan, scaune, ornamente) stă în spec.look, din fleet.js.
import * as THREE from 'three';
import { box, canvasTex, cyl, weaveTexture } from './car.js';
import { CABINS } from './cabin.js';
import { Kit, lerp, smooth } from './geo.js';
import { pad, rear, seat, skin, vent } from './r34.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- ceasurile ---------- */
const W = 1024, H = 400, A0 = PI * 0.78, A1 = PI * 2.22, S0 = PI * 1.1, S1 = PI * 1.9, SIZE = 0.35;
/** Locul fiecărui cadran: [x, y, rază], în pixeli. La VW și BMW cadranele mici stau între sau pe lângă cele mari. */
export const LAYOUT = {
  e90: { speed: [267, 200, 163], rpm: [757, 200, 163], fuel: [267, 292, 46], temp: [757, 292, 46] },
  golf4: { rpm: [283, 206, 146], speed: [741, 206, 146], temp: [448, 96, 58], fuel: [576, 96, 58] },
  vw: { rpm: [300, 200, 168], speed: [724, 200, 168], temp: [512, 122, 62], fuel: [512, 262, 62] },
  bmw: { speed: [352, 200, 168], rpm: [712, 200, 168], fuel: [98, 236, 78], temp: [940, 236, 78] },
  pair: { speed: [330, 200, 178], rpm: [704, 200, 178], fuel: [330, 300, 50], temp: [704, 300, 50] }, // cadranele mici sunt în josul celor mari
  alfa: { rpm: [290, 200, 172], speed: [734, 200, 172], temp: [512, 120, 0], fuel: [512, 270, 0] },
};
function dials({ look, dial: o }, night) { // o dată placa văzută ziua, o dată doar ce luminează noaptea
  const D = LAYOUT[look.dials.layout], q = look.dials, ink = night ? q.glow : q.ink || '#f3f1ea';
  return canvasTex(W, H, (g) => {
    if (look.dials.layout === 'golf4' || look.dials.layout === 'e90') { g.beginPath(); g.moveTo(40, H); g.quadraticCurveTo(0, 60, 230, 16); g.quadraticCurveTo(512, -14, W - 230, 16); g.quadraticCurveTo(W, 60, W - 40, H); g.closePath(); g.clip(); } g.fillStyle = night ? '#000' : q.plate || '#08090a'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
    const ring = ([x, y, r], big) => { if (night || !r) return; if (big && q.ring) { g.fillStyle = q.ring; g.beginPath(); g.arc(x, y, r + 12, 0, 7); g.fill(); g.fillStyle = '#2b2d30'; g.beginPath(); g.arc(x, y, r + 6, 0, 7); g.fill(); } g.fillStyle = q.face || '#0a0b0c'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const text = (t, x, y, s, c = ink, f = 'bold') => { g.fillStyle = c; g.font = `${f} ${s}px Arial`; g.fillText(t, x, y); };
    const ticks = ([x, y, r], a0, a1, n, big, label, red = n + 1, size = r * 0.17) => {
      for (let i = 0; i <= n; i++) {
        const a = lerp(a0, a1, i / n), M = i % big === 0, c = Math.cos(a), s = Math.sin(a), R = r - 6, l = M ? R * 0.13 : R * 0.07; g.strokeStyle = i >= red ? '#ff3420' : ink; g.lineWidth = M ? 5 : 2.4;
        g.beginPath(); g.moveTo(x + c * R, y + s * R); g.lineTo(x + c * (R - l), y + s * (R - l)); g.stroke(); const t = M && label(i / big); if (t !== false && t !== undefined) text(t, x + c * R * 0.72, y + s * R * 0.72, size, i >= red ? '#ff3420' : ink);
      }
    };
    for (const [k, d] of Object.entries(D)) ring(d, d[2] > 100); const kn = o.kmh / o.step, [rx, ry, rr] = D.rpm, [sx, sy, sr] = D.speed;
    ticks(D.speed, A0, A1, kn * 2, 2, (i) => kn > 9 && i % 2 ? false : String(i * o.step)); text('km/h', sx, sy - sr * 0.34, 20);
    ticks(D.rpm, A0, A1, o.rpm * 5, 5, (i) => String(i), Math.round(o.red * 5)); text('1/min x1000', rx, ry - rr * 0.34, 16);
    if (!night && q.ring === undefined) { g.strokeStyle = '#26282b'; g.lineWidth = 4; for (const d of [D.speed, D.rpm]) { g.beginPath(); g.arc(d[0], d[1], d[2] + 3, 0, 7); g.stroke(); } }
    for (const [d, a, b, hot] of [[D.fuel, '0', '1', 0], [D.temp, 'C', 'H', 1]]) if (d[2]) { const [x, y, r] = d; ticks(d, S0, S1, 4, 1, () => false, hot ? 4 : 99); text(a, x - r * 0.62, y + r * 0.22, r * 0.3); text(b, x + r * 0.62, y + r * 0.22, r * 0.3, hot ? '#ff3420' : ink); }
    // calculatorul de bord: între cadrane la VW și Alfa, jos la BMW
    const lcd = (x, y, w, h, rows) => { if (!night) { g.fillStyle = '#050607'; g.fillRect(x - w / 2, y - h / 2, w, h); g.strokeStyle = '#222'; g.lineWidth = 2; g.strokeRect(x - w / 2, y - h / 2, w, h); } rows.forEach(([t, s], i) => text(t, x, y + (i - (rows.length - 1) / 2) * h / rows.length, s, q.lcd || q.glow)); };
    if (look.dials.layout === 'golf4') lcd(512, 262, 150, 150, [['22:46', 30], ['2 °C', 26], ['148 213', 26]]); else if (look.dials.layout === 'vw') lcd(512, 348, 128, 52, [['22:46', 22], ['148 213', 18]]); else if (look.dials.layout === 'alfa') lcd(512, 210, 130, 170, [['22:46', 26], ['4.5 °C', 24], ['9.2 l/100', 20], ['128 406', 20]]); else lcd((sx + rx) / 2, 366, 190, 36, [['148213   -2°C', 20]]);
  });
}
const badge = { // embleme desenate simplu, pentru butucul volanului
  vw: (g) => { g.strokeStyle = '#cfd3d7'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke(); g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath(); g.moveTo(44, 16); g.lineTo(64, 60); g.lineTo(84, 16); g.moveTo(20, 44); g.lineTo(44, 106); g.lineTo(64, 68); g.lineTo(84, 106); g.lineTo(108, 44); g.stroke(); },
  audi: (g) => { g.strokeStyle = '#cfd3d7'; g.lineWidth = 6; for (const x of [25, 51, 77, 103]) { g.beginPath(); g.arc(x, 64, 18, 0, 7); g.stroke(); } },
  alfa: (g) => { g.fillStyle = '#c9ccd0'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#123c7c'; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.fill(); g.save(); g.beginPath(); g.arc(64, 64, 38, 0, 7); g.clip(); g.fillStyle = '#eef0f1'; g.fillRect(20, 20, 44, 88); g.fillStyle = '#b01116'; g.fillRect(38, 20, 10, 88); g.fillRect(20, 58, 44, 11); g.fillStyle = '#8fb7d6'; g.fillRect(64, 20, 44, 88); g.fillStyle = '#1c7a3c'; g.fillRect(80, 34, 9, 60); g.restore(); },
};

/* ---------- materiale ---------- */
function tartan() { // carourile de la Golf GTI
  const t = canvasTex(256, 256, (g) => { g.fillStyle = '#141416'; g.fillRect(0, 0, 256, 256); const band = (a, w, c) => { g.globalAlpha = 0.55; g.fillStyle = c; g.fillRect(a, 0, w, 256); g.fillRect(0, a, 256, w); g.globalAlpha = 1; }; band(16, 62, '#83868a'); band(108, 20, '#83868a'); band(150, 62, '#6d7074'); band(96, 5, '#c01818'); band(226, 5, '#c01818'); band(44, 5, '#101012'); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 1); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.6, 2.2); return t;
}
function burl() { // lemn de nuc
  const t = canvasTex(256, 64, (g) => { g.fillStyle = '#4a2a14'; g.fillRect(0, 0, 256, 64); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${Math.random() > 0.5 ? '20,9,3' : '132,82,40'},${0.08 + Math.random() * 0.22})`; g.lineWidth = 0.6 + Math.random() * 1.8; const y = Math.random() * 64; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + Math.random() * 18 - 9, 170, y + Math.random() * 18 - 9, 256, y + Math.random() * 8 - 4); g.stroke(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** Granulația plasticului moale și a pielii, ca relief fin. */
let grainT; export function grain() {
  if (!grainT) { grainT = canvasTex(256, 256, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 5200; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 1.5 + Math.random() * 2.6, v = Math.random() > 0.5 ? 255 : 0; for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) if (x + dx > -5 && x + dx < 261 && y + dy > -5 && y + dy < 261) { g.fillStyle = `rgba(${v},${v},${v},0.2)`; g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } } }, false); grainT.wrapS = grainT.wrapT = THREE.RepeatWrapping; grainT.repeat.set(5, 5); } return grainT;
}
export function streetMaterials(m, T, spec) {
  const { look } = spec, S = (o) => new THREE.MeshStandardMaterial(o), P = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide, ...o });
  m.paint.aoMap = null; m.lamp.emissiveMap = null; m.chrome.side = THREE.DoubleSide; m.lens.normalMap = null;
  Object.assign(m, {
    tail: P(T.tail ? { map: T.tail, emissiveMap: T.tail, emissive: 0xffffff, emissiveIntensity: 0 } : { color: 0x8a0606, emissive: 0xc00301, emissiveIntensity: 0 }),
    tail2: P({ color: 0xa84a08 }), led: P({ color: 0xff3a26, emissive: 0xd01408, emissiveIntensity: 0.5 }), tailw: P({ color: 0xb9bcbf }), tailback: S({ color: 0x240404, roughness: 0.4 }), amber: P({ color: 0xd9721a }),
    rim: S({ color: 0xa9acb0, roughness: 0.28, metalness: 0.85, side: THREE.DoubleSide }), rubberT: S({ map: T.tire || null, color: T.tire ? 0x8a8a8a : 0x141414, roughness: 0.9 }), rimback: S({ color: 0x17181a, roughness: 0.7, metalness: 0.5, side: THREE.DoubleSide }),
    brake: S({ map: T.brake || null, color: T.brake ? 0xffffff : 0x3a3c3f, roughness: 0.5, metalness: 0.8, side: THREE.DoubleSide }), caliper: S({ color: 0x55585c, roughness: 0.45, metalness: 0.6 }),
    emblem: S({ map: T.emblems || null, roughness: 0.3, metalness: 0.3 }), badge2: S({ map: T.badge2 || null, roughness: 0.3, metalness: 0.7 }),
    logoB: S({ color: 0x1d5fae, roughness: 0.3 }), logoW: S({ color: 0xe8eaec, roughness: 0.3 }),
    // habitaclul
    soft: S({ color: look.dash ?? 0x232427, roughness: 0.88, side: THREE.DoubleSide }), soft2: S({ color: look.lower ?? 0x232427, roughness: 0.92 }), alu: S({ color: 0x94979b, roughness: 0.4, metalness: 0.75 }), gloss: S({ color: 0x08090a, roughness: 0.22 }), piano: S({ color: 0x141517, roughness: 0.5 }),
    grey: S(look.seat === 'tartan' ? { map: tartan(), roughness: 0.97 } : typeof look.seat === 'number' ? { color: look.seat, roughness: 0.55 } : { map: weaveTexture(...look.seat), roughness: 0.97 }), dark2: S(typeof look.side === 'number' ? { color: look.side, roughness: look.leather ? 0.5 : 0.85 } : { map: weaveTexture('#17181a', '#25272a'), roughness: 0.97 }),
    stitch: S({ color: look.stitch ?? 0x3a3c40, roughness: 0.7 }), decor: look.decor === 'wood' ? P({ map: burl(), roughness: 0.3 }) : S({ color: look.decor ?? 0x6a6d71, roughness: 0.48, metalness: look.decor === undefined ? 0.75 : 0.4 }), headliner: S({ color: look.roof ?? 0x8c8c89, roughness: 1, envMapIntensity: 0.55, side: THREE.DoubleSide }),
    gauge: S({ map: dials(spec, false), emissiveMap: dials(spec, true), roughness: 0.5, alphaTest: 0.5, emissive: 0xffffff, emissiveIntensity: 0.1 }), needle: S({ color: look.dials.needle ?? 0xff3a10, emissive: look.dials.needle ?? 0xff2a00, emissiveIntensity: 0.7, roughness: 0.5 }),
  });
  for (const n of ['soft', 'soft2', 'dark2', 'grey', 'leather']) if (!m[n].map && CABINS[spec.id]) { m[n].bumpMap = grain(); m[n].bumpScale = 0.45; }
  if (badge[look.make]) m.badge = S({ map: canvasTex(128, 128, (g) => badge[look.make](g)), roughness: 0.25, metalness: 0.4, transparent: true });
}

/* ---------- bordul ---------- */
/** Bordul e o suprafață măturată pe lățime: cozoroc peste ceasuri la șofer, mai jos și rotunjit la pasager. */
function dash(k, spec) {
  const { look } = spec, far = Math.max(0.82, spec.ws.z(0.92 + spec.cabin.y, 0) - spec.cabin.z - 0.03), [x0, x1, up] = look.hump || [0.1, 0.63, 0.09], mid = (x0 + x1) / 2, half = (x1 - x0) / 2;
  const hump = (x) => smooth(x0, x0 + 0.07, x) * (1 - smooth(x1 - 0.08, x1, x));
  k.add('soft', skin(96, 28, (u, v) => {
    const x = lerp(0.74, -0.74, u), b = hump(x), top = 0.918 + up * b * (1 - 0.5 * Math.abs((x - mid) / half) ** 3), brow = lerp(0.335, 0.232, b), back = lerp(0.355, 0.345, b);
    const P = [[far, 0.68], [far - 0.03, 0.885], [lerp(0.62, far, 0.4), lerp(0.925, 0.94, b)], [0.46, lerp(0.93, top - 0.004, b)], [brow + 0.05, top], [brow + 0.012, top - 0.004], [brow, top - 0.014], [brow + 0.006, top - 0.026], [lerp(brow + 0.012, back, b), lerp(top - 0.05, top - 0.03, b)], [back, lerp(0.85, 0.853, b)], [lerp(0.352, 0.29, b), lerp(0.835, 0.845, b)], [lerp(0.35, 0.285, b), 0.825], [0.352, 0.74], [0.4, 0.62]];
    const t = v * (P.length - 1), i = Math.min(P.length - 2, Math.floor(t)), f = t - i; return [x, lerp(P[i][1], P[i + 1][1], f), lerp(P[i][0], P[i + 1][0], f)];
  }));
  // pasagerul: îmbinarea airbagului, ornament, torpedou; guri de aer la capete
  k.add('dark', box(0.4, 0.0025, 0.004, 0.001, 1), { at: [-0.4, 0.9, 0.334] }); k.add('decor', box(0.42, look.decor === 'wood' ? 0.03 : 0.02, 0.014, 0.005, 3), { at: [-0.395, 0.842, 0.347] });
  k.add('soft2', box(0.44, 0.16, 0.03, 0.014, 3), { at: [-0.41, 0.735, 0.352], rot: [0.12, 0, 0] }); k.add('gloss', box(0.1, 0.018, 0.012, 0.005), { at: [-0.41, 0.795, 0.334], rot: [0.12, 0, 0] });
  for (const s of [1, -1]) if (look.vents === 'round') roundVent(k, [s * 0.665, 0.872, 0.336], 0.041); else vent(k, [s * 0.665, 0.872, 0.333], 0.09, 0.05, [0, 0, 0]);
  // sub volan: capac, comutatorul de lumini
  k.add('soft2', box(0.5, 0.16, 0.05, 0.02, 3), { at: [0.4, 0.72, 0.345], rot: [0.2, 0, 0] }); k.add('piano', cyl(0.021, 0.016, 28), { at: [0.62, 0.785, 0.322], rot: [PI / 2, 0, 0] }); k.add('decor', cyl(0.014, 0.022, 24), { at: [0.62, 0.785, 0.32], rot: [PI / 2, 0, 0] });
  if (look.make === 'alfa') for (const s of ['rpm', 'speed']) { const [x, y] = CLUSTER_POS(LAYOUT.alfa[s]); k.add('piano', new THREE.CylinderGeometry(0.071, 0.064, 0.07, 48, 1, true).rotateX(PI / 2), { at: [CL_AT[0] - x, CL_AT[1] + y, CL_AT[2] - 0.034] }); k.add('chrome', new THREE.TorusGeometry(0.0712, 0.0022, 8, 48), { at: [CL_AT[0] - x, CL_AT[1] + y, CL_AT[2] - 0.069] }); }
}
function roundVent(k, [x, y, z], r, rot = [0, 0, 0]) {
  k.add('decor', new THREE.TorusGeometry(r + 0.003, 0.005, 10, 36), { at: [x, y, z - 0.008], rot }); k.add('piano', cyl(r, 0.014, 32), { at: [x, y, z], rot: [PI / 2 + rot[0], 0, -rot[1]] });
  for (let i = -2; i <= 2; i++) k.add('dark', box(2 * Math.sqrt(r * r - (i * r / 3) ** 2) - 0.008, 0.0045, 0.012, 0.001, 1), { at: [x, y + i * r / 3, z - 0.009], rot: [rot[0] - 0.4, rot[1], 0] }); k.add('gloss', cyl(0.008, 0.012, 16), { at: [x, y, z - 0.014], rot: [PI / 2, 0, 0] });
}

/* ---------- consola din mijloc: piesele se așază de sus în jos ---------- */
const TOP = 0.905, face = (spec) => [spec.look.lean ?? -0.12, spec.look.yaw ?? 0, 0];
function stackAt(spec) { const o = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...face(spec))); return (x, y, z) => { const p = V(x, y + 0.13, z).applyMatrix4(o); return [p.x, TOP - 0.13 + p.y, 0.325 + p.z]; }; }
/** Scrisul luminat al fiecărei piese: [text, x, y față de mijlocul piesei, mărime]. */
const PIECES = {
  vents: { h: 0.062, draw(k, at, F, y, { look }) { for (const s of [-1, 1]) { const p = at(s * 0.072, y, -0.034); if (look.vents === 'round') roundVent(k, p, 0.031, F); else vent(k, p, 0.125, 0.05, F); } k.add('red', box(0.018, 0.016, 0.01, 0.003), { at: at(0, y - 0.0, -0.04), rot: F }); } },
  screen: { h: 0.112, draw(k, at, F, y) { k.add('decor', box(0.236, 0.108, 0.01, 0.006), { at: at(0, y, -0.031), rot: F }); k.add('gloss', box(0.17, 0.09, 0.008, 0.004), { at: at(0, y, -0.036), rot: F }); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) k.add('piano', box(0.024, 0.014, 0.01, 0.002), { at: at(s * 0.1, y + 0.03 - i * 0.018, -0.037), rot: F }); k.add('piano', cyl(0.011, 0.02, 20), { at: at(s * 0.1, y - 0.043, -0.044), rot: [PI / 2 + F[0], 0, -F[1]] }); } }, text: [['RADIO', 0.045, 0.03, 26], ['FM 98.4', 0, 0.004, 46], ['Constanța', 0, -0.026, 26]] },
  radio: { h: 0.058, draw(k, at, F, y) { k.add('gloss', box(0.186, 0.054, 0.012, 0.004), { at: at(0, y, -0.034), rot: F }); for (const s of [-1, 1]) k.add('piano', cyl(0.0115, 0.02, 24), { at: at(s * 0.078, y + 0.006, -0.048), rot: [PI / 2 + F[0], 0, -F[1]] }); for (let i = 0; i < 6; i++) k.add('piano', box(0.018, 0.009, 0.008, 0.002), { at: at((i - 2.5) * 0.022, y - 0.017, -0.041), rot: F }); }, text: [['FM 98.4', 0.0, 0.011, 34]] },
  knobs: { h: 0.062, draw(k, at, F, y) { k.add('piano', box(0.2, 0.056, 0.01, 0.006), { at: at(0, y, -0.031), rot: F }); for (let i = -1; i <= 1; i++) { k.add('decor', cyl(0.0225, 0.004, 32), { at: at(i * 0.066, y, -0.037), rot: [PI / 2 + F[0], 0, -F[1]] }); k.add('piano', cyl(0.019, 0.02, 28), { at: at(i * 0.066, y, -0.046), rot: [PI / 2 + F[0], 0, -F[1]] }); k.add('cage', box(0.0025, 0.014, 0.002, 0.0008, 1), { at: at(i * 0.066, y + 0.01, -0.0565), rot: F }); } }, text: [['●', 0.09, 0.023, 12, '#4aa3ff'], ['●', 0.042, 0.023, 12, '#ff4a30'], ['0 1 2 3 4', 0, 0.0265, 13], ['✣', -0.066, 0.0265, 15]] },
  clima: { h: 0.056, draw(k, at, F, y) { k.add('piano', box(0.2, 0.05, 0.01, 0.006), { at: at(0, y, -0.031), rot: F }); k.add('gloss', box(0.11, 0.022, 0.006, 0.003), { at: at(0, y + 0.01, -0.036), rot: F }); for (const s of [-1, 1]) { k.add('decor', cyl(0.0185, 0.004, 28), { at: at(s * 0.077, y, -0.036), rot: [PI / 2 + F[0], 0, -F[1]] }); k.add('piano', cyl(0.0155, 0.02, 28), { at: at(s * 0.077, y, -0.044), rot: [PI / 2 + F[0], 0, -F[1]] }); } for (let i = 0; i < 6; i++) k.add('gloss', box(0.016, 0.01, 0.008, 0.002), { at: at((i - 2.5) * 0.0185, y - 0.013, -0.037), rot: F }); }, text: [['21.5°', 0.034, 0.01, 26], ['21.5°', -0.034, 0.01, 26], ['A/C', 0.046, -0.013, 11], ['AUTO', -0.046, -0.013, 10]] },
  gauges: { h: 0.07, draw(k, at, F, y) { for (let i = -1; i <= 1; i++) { const p = at(i * 0.072, y, -0.026); k.add('piano', new THREE.CylinderGeometry(0.034, 0.03, 0.03, 36, 1, true).rotateX(PI / 2), { at: p, rot: F }); k.add('chrome', new THREE.TorusGeometry(0.034, 0.0018, 8, 36), { at: at(i * 0.072, y, -0.041), rot: F }); k.add('gloss', cyl(0.031, 0.004, 32), { at: at(i * 0.072, y, -0.02), rot: [PI / 2 + F[0], 0, -F[1]] }); } }, dials: true },
  pocket: { h: 0.05, draw(k, at, F, y) { k.add('dark', box(0.178, 0.044, 0.01, 0.004), { at: at(0, y, -0.026), rot: F }); k.add('piano', box(0.178, 0.004, 0.02, 0.001, 1), { at: at(0, y - 0.022, -0.034), rot: F }); } },
};
const rows = (spec) => { let y = -0.012; return spec.look.stack.map((n) => { const p = PIECES[n], c = y - p.h / 2; y -= p.h + 0.004; return [p, c]; }); };
function stack(k, spec) {
  const at = stackAt(spec), F = face(spec), list = rows(spec), end = list.reduce((s, [p]) => s - p.h - 0.004, -0.012);
  k.add('soft2', box(0.32, -end + 0.05, 0.13, 0.026, 4), { at: at(0, end / 2 - 0.012, 0.04), rot: F }); k.add(spec.look.facia || 'soft', box(0.27, -end + 0.012, 0.012, 0.01, 3), { at: at(0, end / 2 - 0.004, -0.025), rot: F });
  for (const [p, y] of list) p.draw(k, at, F, y, spec);
}
export function streetConsole(spec) {
  const at = stackAt(spec), F = face(spec), list = rows(spec), R = 1700, w = 512, h = 640, g0 = -0.17, t = canvasTex(w, h, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [p, y] of list) {
      for (const [s, x, dy, size, c] of p.text || []) { g.fillStyle = c || spec.look.dials.glow; g.font = `bold ${size}px Arial`; g.fillText(s, w / 2 - x * R, h / 2 - (y + dy - g0) * R); }
      if (p.dials) for (let i = -1; i <= 1; i++) { const x = w / 2 - i * 0.072 * R, yy = h / 2 - (y - g0) * R; g.strokeStyle = g.fillStyle = spec.look.dials.glow; g.lineWidth = 3; for (let j = 0; j <= 8; j++) { const a = PI * 0.85 + j / 8 * PI * 1.3; g.beginPath(); g.moveTo(x + Math.cos(a) * 46, yy + Math.sin(a) * 46); g.lineTo(x + Math.cos(a) * (j % 4 ? 40 : 35), yy + Math.sin(a) * (j % 4 ? 40 : 35)); g.stroke(); } g.font = 'bold 13px Arial'; g.fillText(['BAR', 'H₂O', 'OIL'][i + 1], x, yy + 26); const a = PI * (0.85 + 1.3 * [0.3, 0.5, 0.45][i + 1]); g.strokeStyle = '#ff3420'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + Math.cos(a) * 34, yy + Math.sin(a) * 34); g.stroke(); }
    }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w / R, h / R), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(...at(0, g0, -0.0435)); m.rotation.set(...F); m.rotateY(PI); m.renderOrder = 2; return m;
}

/** Ecranul de deasupra bordului: în cozoroc (E90) sau liber (F30). */
function screenTop(k, spec) {
  const { screen, yaw = 0 } = spec.look, float = screen === 'float', w = float ? 0.262 : 0.245, at = (x, y, z) => ({ at: [x * Math.cos(yaw) + z * Math.sin(yaw), (float ? 0.985 : 0.968) + y, (float ? 0.37 : 0.42) - x * Math.sin(yaw) + z * Math.cos(yaw)], rot: [-0.08, yaw, 0] });
  if (float) k.add('gloss', box(w, 0.106, 0.014, 0.008, 3), at(0, 0, 0)); else { k.add('soft', box(w + 0.05, 0.115, 0.26, 0.03, 4), at(0, -0.012, 0.085)); k.add('gloss', box(w - 0.004, 0.092, 0.01, 0.004), at(0, -0.004, -0.046)); k.add('soft', box(w + 0.05, 0.014, 0.05, 0.006, 3), at(0, 0.043, -0.06)); }
}
export function streetScreen(parent, spec) {
  const { screen, yaw = 0 } = spec.look; if (!screen) return null; const float = screen === 'float';
  const t = canvasTex(512, 190, (g) => {
    const q = g.createLinearGradient(0, 0, 0, 190); q.addColorStop(0, '#0b1622'); q.addColorStop(1, '#04070b'); g.fillStyle = q; g.fillRect(0, 0, 512, 190); g.fillStyle = '#ff8a2a'; g.fillRect(0, 30, 512, 2); g.textBaseline = 'middle'; g.font = 'bold 18px Arial'; g.fillStyle = '#cfd6dc'; g.fillText('CD/Multimedia', 14, 16); g.textAlign = 'right'; g.fillText('22:46', 498, 16); g.textAlign = 'left';
    ['Radio', 'Telefon', 'Navigație', 'Setări mașină'].forEach((s, i) => { if (!i) { g.fillStyle = 'rgba(255,138,42,.85)'; g.fillRect(8, 42, 250, 32); } g.fillStyle = i ? '#b9c2ca' : '#160a02'; g.font = 'bold 20px Arial'; g.fillText(s, 20, 58 + i * 35); });
    g.strokeStyle = '#27455f'; g.lineWidth = 8; g.beginPath(); g.moveTo(290, 180); g.bezierCurveTo(340, 120, 330, 90, 500, 60); g.moveTo(280, 70); g.lineTo(500, 160); g.stroke(); g.strokeStyle = '#ff8a2a'; g.lineWidth = 5; g.beginPath(); g.moveTo(290, 180); g.bezierCurveTo(340, 120, 330, 90, 500, 60); g.stroke();
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.228, 0.0846), new THREE.MeshBasicMaterial({ map: t })), z = float ? -0.0075 : -0.0515; m.position.set(z * Math.sin(yaw), (float ? 0.985 : 0.964) + 0.0006, (float ? 0.37 : 0.42) + z * Math.cos(yaw)); m.rotation.set(-0.08, yaw, 0); m.rotateY(PI); parent.add(m); m.visible = false;
  return (ign) => { m.visible = ign; };
}

/* ---------- tunelul, cu burduful și cotiera ---------- */
function tunnel(k, spec) {
  const { look } = spec; k.add('carpet', box(0.24, 0.17, 1.5, 0.06, 3), { at: [0, 0.31, -0.15] });
  k.add('soft2', box(0.215, 0.1, 0.5, 0.03, 4), { at: [0, 0.41, 0.09], rot: [-0.05, 0, 0] }); k.add('soft2', box(0.2, 0.17, 0.16, 0.04, 4), { at: [0, 0.52, 0.31], rot: [-0.55, 0, 0] }); k.add('decor', box(0.165, 0.008, 0.3, 0.003), { at: [0, 0.462, 0.07], rot: [-0.05, 0, 0] });
  k.add('leather', new THREE.LatheGeometry([[0.058, 0], [0.05, 0.02], [0.052, 0.026], [0.038, 0.05], [0.04, 0.056], [0.022, 0.085], [0.012, 0.11]].map((p) => new THREE.Vector2(...p)), 28), { at: [0, 0.464, 0.1] }); k.add('chrome', new THREE.TorusGeometry(0.06, 0.0035, 10, 36), { at: [0, 0.468, 0.1], rot: [PI / 2 - 0.05, 0, 0] });
  if (look.screen) { k.add('decor', cyl(0.024, 0.02, 32), { at: [0, 0.478, -0.03] }); k.add('piano', cyl(0.019, 0.004, 32), { at: [0, 0.49, -0.03] }); } // rotița iDrive
  k.add(look.leather ? 'dark2' : 'soft2', box(0.165, 0.16, 0.34, 0.035, 4), { at: [0, 0.45, -0.42] });
}

/* ---------- tot habitaclul ---------- */
export function streetInterior(M, spec) {
  const k = new Kit(M), { look } = spec, rz = look.rear ?? 0, top = spec.ws.y[1] - spec.cabin.y, zt = spec.ws.z(spec.ws.y[1], 0) - spec.cabin.z, post = look.post ?? -0.57;
  k.add('carpet', box(1.4, 0.03, 2.1, 0.01), { at: [0, 0.235, -0.15] }); k.add('carpet', box(1.4, 0.5, 0.03, 0.01), { at: [0, 0.48, 0.88], rot: [0.25, 0, 0] }); k.add('dark', box(1.4, 0.32, 0.02, 0.005), { at: [0, 0.76, 0.9] }); k.add('soft2', box(0.03, 0.09, 1.6, 0.01), { at: [0.69, 0.27, 0.05], both: true });
  dash(k, spec); stack(k, spec); tunnel(k, spec); if (look.screen) screenTop(k, spec); seat(k, 0.36, -0.36); seat(k, -0.36, -0.36); rear(k, rz, false);
  // coloana, manetele, contactul
  k.add('piano', box(0.1, 0.095, 0.22, 0.035, 4), { at: [0.36, 0.805, 0.215], rot: [spec.wheelTilt, 0, 0] }); for (const s of [1, -1]) { k.add('piano', cyl(0.0065, 0.15, 10), { at: [0.36 + s * 0.105, 0.86, 0.175], rot: [0, 0, s * 1.38] }); k.add('piano', cyl(0.011, 0.035, 14), { at: [0.36 + s * 0.17, 0.872, 0.175], rot: [0, 0, s * 1.38] }); }
  k.add('piano', cyl(0.014, 0.01, 16), { at: [0.3, 0.8, 0.2], rot: [0, 0, 1.2] });
  for (const [x, w, h, y] of [[0.24, 0.05, 0.17, 0.36], [0.35, 0.065, 0.06, 0.4], [0.46, 0.065, 0.06, 0.4], [0.58, 0.07, 0.17, 0.34]]) { k.add('rubber', box(w, h, 0.012, 0.004), { at: [x, y, 0.68], rot: [0.55, 0, 0] }); for (let i = 0; i < 3; i++) k.add(look.sport ? 'alu' : 'dark', box(w * 0.8, 0.007, 0.004, 0.001, 1), { at: [x, y + (i - 1) * h * 0.24, 0.6725 + (i - 1) * h * 0.147], rot: [0.55, 0, 0] }); if (x < 0.5) k.add('dark', box(0.014, 0.24, 0.014, 0.004), { at: [x, 0.5, 0.74], rot: [0.25, 0, 0] }); }
  // panourile din spate: uși la cele cu patru uși, capitonaj la cele cu două
  const b = spec.door[1] - spec.cabin.z - 0.03, e = -1.32 + rz, L = b - e; k.add('soft2', skin(8, 12, (u, v) => { const t = lerp(0.3, 0.93, v), y = t > 0.6 ? 0.6 + (t - 0.6) * look.sill : t; return [0.735 - 0.02 * smooth(0.5, 0.62, t) * (1 - smooth(0.7, 0.86, t)) + 0.04 * smooth(0.9, 0.93, t), y, lerp(e, b, u)]; }), { both: true });
  k.add('grey', pad(L * 0.7, 0.16, 0.03, { crown: 0.006, r: 0.12 }), { at: [0.705, 0.74, (b + e) / 2], rot: [0, -PI / 2, 0], both: true }); k.add('soft', box(0.06, 0.05, L * 0.6, 0.022, 4), { at: [0.695, 0.63, (b + e) / 2], both: true });
  if (look.doors === 4) { k.add('decor', box(0.012, 0.022, L * 0.6, 0.005), { at: [0.7, 0.835, (b + e) / 2], both: true }); k.add('chrome', box(0.012, 0.022, 0.09, 0.006), { at: [0.695, 0.79, b - 0.16], both: true }); }
  // centurile și stâlpii din mijloc, parasolare, plafonieră
  k.add('dark', box(0.004, 0.62, 0.046, 0.001, 1), { at: [0.672, 0.72, post], both: true }); k.add('piano', box(0.016, 0.06, 0.05, 0.006), { at: [0.665, 1.05, post], both: true });
  k.add('soft2', box(0.02, 0.62, 0.42, 0.008), { at: [0.725, 0.56, 0.82], both: true }); // la picioare, lângă prag
  k.add('headliner', box(0.36, 0.14, 0.014, 0.006), { at: [0.33, top - 0.004 + (look.visor || 0), zt - 0.13], rot: [1.5, 0, 0], both: true }); k.add('piano', box(0.13, 0.02, 0.09, 0.008), { at: [0, top, zt - 0.13] });
  return k;
}

export function streetDoor(M, spec) {
  const k = new Kit(M), { look } = spec, dz = spec.cabin.z, a = spec.door[0], b = spec.door[1], m = (a + b) / 2, L = a - b - 0.05;
  k.add('soft', skin(20, 14, (u, v) => { const z = lerp(b + 0.02, a - 0.02, u), y = lerp(0.3, 0.975, v); return [0.735 + 0.045 * smooth(0.945, 0.975, y) - 0.022 * smooth(0.8, 0.95, y) - 0.02 * smooth(0.5, 0.62, y) * (1 - smooth(0.7, 0.86, y)), y, z]; }));
  k.add('grey', pad(L * 0.78, 0.16, 0.03, { crown: 0.006, r: 0.12 }), { at: [0.705, 0.745, m - 0.04], rot: [0, -PI / 2, 0] }); k.add('decor', box(0.012, look.decor === 'wood' ? 0.034 : 0.022, L * 0.84, 0.005, 3), { at: [0.7, 0.845, m] });
  k.add('soft2', box(0.085, 0.055, 0.5, 0.026, 4), { at: [0.685, 0.64, m - 0.08], rot: [0.05, 0, 0] }); k.add('piano', box(0.05, 0.01, 0.15, 0.004), { at: [0.683, 0.67, m + 0.08], rot: [0.05, 0, 0] }); for (const z of [0.04, 0.075, 0.11]) k.add('gloss', box(0.018, 0.01, 0.024, 0.003), { at: [0.683, 0.676, m + z] });
  k.add('chrome', box(0.012, 0.024, 0.1, 0.006), { at: [0.694, 0.795, m + 0.36] }); k.add('dark', box(0.01, 0.042, 0.12, 0.006), { at: [0.703, 0.795, m + 0.36] });
  k.add('soft2', box(0.045, 0.13, 0.55, 0.02), { at: [0.705, 0.4, m - 0.05] }); k.add('piano', cyl(0.085, 0.012, 32), { at: [0.708, 0.48, m + 0.42], rot: [0, 0, PI / 2] }); k.add('dark', cyl(0.072, 0.014, 32), { at: [0.706, 0.48, m + 0.42], rot: [0, 0, PI / 2] });
  return k;
}

/* ---------- volanul ---------- */
export function streetWheel(M, spec) {
  const k = new Kit(M), r = 0.182, w = spec.look.wheel;
  const rim = new THREE.TorusGeometry(r, w.thick || 0.0155, 16, 72); if (w.flat) { const p = rim.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.13) p.setY(i, -0.13 + (y + 0.13) * 0.55); } rim.computeVertexNormals(); } k.add('leather', rim);
  if (w.stitch) k.add('stitch', new THREE.TorusGeometry(r - 0.015, 0.0011, 6, 72, w.flat ? PI * 1.3 : PI * 2), { at: [0, 0, -0.004], rot: [0, 0, w.flat ? -PI * 0.15 : 0] });
  const spoke = (w0, w1, l = r - 0.008) => { const s = new THREE.Shape(); s.moveTo(-w0, 0.045); s.quadraticCurveTo(-w1 * 0.8, 0.1, -w1, l); s.lineTo(w1, l); s.quadraticCurveTo(w1 * 0.8, 0.1, w0, 0.045); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 8 }); };
  for (const [a, w0, w1, mat] of w.spokes) k.add(mat || 'soft2', spoke(w0, w1, a > 4 && w.flat ? 0.146 : r - 0.008), { at: [0, 0, 0.004], rot: [0, 0, a - PI / 2] });
  const [hw, hh, R] = w.hub, hub = pad(hw, hh, 0.05, { crown: 0.014, r: R || 0.35, taper: w.taper || 0 }); hub.rotateY(PI); k.add('soft2', hub, { at: [0, w.drop || -0.004, 0.006] }); k.add('badge', new THREE.CircleGeometry(0.023, 28), { at: [0, w.badge || 0, -0.035], rot: [0, PI, 0] });
  if (w.keys) for (const s of [-1, 1]) { k.add('piano', box(0.032, 0.03, 0.008, 0.005), { at: [s * 0.1, 0.004, 0.001], rot: [0, 0, s * 0.08] }); k.add('decor', box(0.036, 0.003, 0.009, 0.001, 1), { at: [s * 0.1, 0.004, 0] }); }
  return k.build();
}

/** Nuca schimbătorului: minge de golf la GTI, altfel piele cu capac. */
export function streetKnob(k, spec) {
  k.add('steel', cyl(0.006, 0.13, 10), { at: [0, 0.065, 0] });
  if (spec.look.knob === 'golf') { const g = new THREE.SphereGeometry(0.0225, 40, 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = Math.sin(p.getX(i) * 900) * Math.sin(p.getY(i) * 900) * Math.sin(p.getZ(i) * 900 + 1); const s = 1 - 0.03 * Math.max(0, u); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } g.computeVertexNormals(); k.add('leather', g, { at: [0, 0.15, 0] }); }
  else { k.add('leather', new THREE.SphereGeometry(0.023, 22, 16), { at: [0, 0.15, 0], scale: [1, 1.25, 1.05] }); }
  k.add('decor', cyl(0.0105, 0.003, 20), { at: [0, spec.look.knob === 'golf' ? 0.1725 : 0.179, 0] });
}

/** Placa ceasurilor și locul acelor, în forma cerută de createCar. */
const CL_AT = [0.357, 0.921, 0.327], CLUSTER_POS = ([x, y]) => [(x / W - 0.5) * SIZE, (0.5 - y / H) * SIZE * H / W];
export function streetCluster(spec) {
  const D = LAYOUT[spec.look.dials.layout]; return { at: CL_AT, w: SIZE, h: SIZE * H / W, needle: { speed: 0.05, rpm: 0.05, fuel: D.fuel[2] ? 0.017 : 0, temp: D.temp[2] ? 0.017 : 0 }, pos: (n) => CLUSTER_POS(D[n]) };
}
