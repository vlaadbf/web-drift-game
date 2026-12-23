// Habitaclurile făcute de autorii modelelor (F30, E90 și Golf 4; E92 are același bord ca E90): forma vine din assets/<id>/cabin.bin, pregătită de tools/build_cabins.mjs.
// Aici stau locurile din fiecare (volan, ceasuri, schimbător) și piesele care lipsesc din model: guri de aer, radio, climatizare, ecran, ornamente. Coordonatele sunt ale caroseriei.
import * as THREE from 'three';
import { box, canvasTex, cyl } from './car.js';
import { Kit, lerp, smooth } from './geo.js';
import { skin, vent } from './r34.js';
import { LAYOUT, streetKnob } from './street.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Un plan de lucru: centrul și înclinarea unui panou; at(x, y, z) dă locul unei piese pe el, z negativ iese spre șofer. */
export const panelAt = (c, rx = 0, ry = 0) => { const o = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), f = (x, y, z = 0) => { const p = V(x, y, z).applyMatrix4(o); return [c[0] + p.x, c[1] + p.y, c[2] + p.z]; }, e = new THREE.Euler().setFromRotationMatrix(o); return { f, rot: [e.x, e.y, e.z], put: (x, y, z = 0) => ({ at: f(x, y, z), rot: [e.x, e.y, e.z] }), knob: (x, y, z = 0) => { const q = new THREE.Euler().setFromRotationMatrix(o.clone().multiply(new THREE.Matrix4().makeRotationX(PI / 2))); return { at: f(x, y, z), rot: [q.x, q.y, q.z] }; } }; };
/** Scris luminat pe un panou: draw(g, px) desenează în metri, față de centru. */
function glow(P, w, h, R, draw, z = -0.012) {
  const t = canvasTex(Math.round(w * R), Math.round(h * R), (g, W, H) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g, (s, x, y, size, c, f = 'bold') => { g.fillStyle = c; g.font = `${f} ${size * R}px Arial`; g.fillText(s, W / 2 - x * R, H / 2 - y * R); }, (x, y) => [W / 2 - x * R, H / 2 - y * R]); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(...P.f(0, 0, z)); m.rotation.set(...P.rot); m.rotateY(PI); m.renderOrder = 2; return m;
}
const group = (...l) => { const g = new THREE.Group(); g.add(...l); return g; };

/* ---------- ceasurile ---------- */
/** at: mijlocul plăcii, în caroserie; w: lățimea ei; tilt: cât e lăsată pe spate. */
function cluster(spec, { at, w, tilt }) {
  const D = LAYOUT[spec.look.dials.layout], H = 400, k = w / 1024, O = spec.cabin, r = (n) => D[n][2] * k * 0.84;
  return { at: [at[0] - O.x, at[1] - O.y, at[2] - O.z], w, h: H * k, tilt: -tilt, needle: { speed: r('speed'), rpm: r('rpm'), fuel: r('fuel') * 0.95, temp: r('temp') * 0.95 }, pos: (n) => [(D[n][0] - 512) * k, (H / 2 - D[n][1]) * k] };
}

/* ---------- schimbătorul ---------- */
export function bmwKnob(k, spec) { // nucă de piele cu schema treptelor, pe tijă cu burduf
  k.add('leather', new THREE.LatheGeometry([[0.046, 0], [0.04, 0.012], [0.041, 0.018], [0.03, 0.034], [0.031, 0.04], [0.018, 0.062], [0.012, 0.078]].map((p) => new THREE.Vector2(...p)), 24)); k.add('steel', cyl(0.0065, 0.07, 12), { at: [0, 0.085, 0] });
  k.add('leather', new THREE.LatheGeometry([[0.0105, 0.094], [0.0125, 0.096], [0.0155, 0.112], [0.022, 0.13], [0.0245, 0.146], [0.0215, 0.158], [0.012, 0.165], [0, 0.166]].map((p) => new THREE.Vector2(...p)), 28)); k.add('chrome', cyl(0.0132, 0.005, 24), { at: [0, 0.097, 0] }); k.add(spec.id === 'e92' ? 'gloss' : 'alu', cyl(0.0135, 0.003, 28), { at: [0, 0.1655, 0], rot: [0.12, 0, 0] });
}

/* ---------- BMW E90 și E92 ---------- */
const E90 = { vents: [[-0.005, 0.834, 0.409], 0.68], stack: [[-0.012, 0.7, 0.388], 0.06] };
function e90Parts(k, spec) {
  const A = panelAt(...E90.vents), B = panelAt(...E90.stack), m3 = spec.id === 'e92';
  // gurile de aer din mijloc, cu avariile între ele; rotițele de reglaj la capete
  k.add('piano', box(0.27, 0.062, 0.012, 0.006), A.put(0, 0, 0)); for (const s of [-1, 1]) { vent(k, A.f(s * 0.074, 0, -0.006), 0.098, 0.044, A.rot); k.add('gloss', cyl(0.013, 0.007, 24), { at: A.f(s * 0.1275, 0, -0.006), rot: [0, 0, PI / 2] }); }
  k.add('red', box(0.024, 0.013, 0.008, 0.002), A.put(0, 0.012, -0.008)); k.add('gloss', box(0.024, 0.013, 0.008, 0.002), A.put(0, -0.01, -0.008));
  for (const s of [-1, 1]) vent(k, [s * 0.628, 0.834, 0.409], 0.085, 0.044, A.rot);
  // consola: rama, climatizarea cu două butoane mari, radioul cu taste, rândul de jos
  k.add('soft2', box(0.262, 0.23, 0.02, 0.012, 3), B.put(0, 0.005, 0.003)); k.add('piano', box(0.238, 0.074, 0.012, 0.007, 3), B.put(0, 0.074, -0.011)); k.add('piano', box(0.236, 0.076, 0.012, 0.007, 3), B.put(0, -0.007, -0.011)); k.add('piano', box(0.17, 0.02, 0.012, 0.005, 3), B.put(0, -0.063, -0.011));
  for (const s of [-1, 1]) { k.add('chrome', cyl(0.0232, 0.004, 40), B.knob(s * 0.078, 0.078, -0.019)); k.add('piano', cyl(0.0205, 0.02, 36, 0.0215), B.knob(s * 0.078, 0.078, -0.028)); k.add('gloss', cyl(0.0135, 0.002, 32), B.knob(s * 0.078, 0.078, -0.039)); for (const [x, y] of [[0.108, 0.094], [0.108, 0.078], [0.108, 0.062], [0.048, 0.056]]) k.add('gloss', box(0.013, 0.01, 0.006, 0.002), B.put(s * x, y, -0.018)); }
  k.add('gloss', box(0.092, 0.021, 0.006, 0.003), B.put(0, 0.089, -0.0165)); for (let i = -2; i <= 2; i++) k.add('gloss', box(0.0145, 0.012, 0.006, 0.002), B.put(i * 0.0168, 0.064, -0.018));
  k.add('gloss', box(0.19, 0.009, 0.006, 0.002), B.put(0, 0.022, -0.0165)); k.add('dark', box(0.13, 0.0025, 0.002, 0.0008, 1), B.put(0, 0.022, -0.0202)); for (let i = 0; i < 8; i++) k.add('gloss', box(0.0195, 0.0115, 0.006, 0.002), B.put((i - 3.5) * 0.0215, 0.003, -0.0175)); for (let i = 0; i < 6; i++) k.add('gloss', box(0.018, 0.01, 0.006, 0.002), B.put((i - 2.5) * 0.0215, -0.028, -0.0175)); for (const s of [-1, 1]) { k.add('chrome', cyl(0.0115, 0.003, 28), B.knob(s * 0.092, -0.026, -0.018)); k.add('piano', cyl(0.0098, 0.014, 28), B.knob(s * 0.092, -0.026, -0.024)); }
  for (let i = 0; i < 5; i++) k.add('gloss', box(0.026, 0.0105, 0.006, 0.002), B.put((i - 2) * 0.031, -0.063, -0.018));
  k.add('alu', box(0.028, 0.0026, 0.004, 0.001, 1), { at: [0, 0.533, 0.275] }); k.add('gloss', box(0.13, 0.004, 0.085, 0.002), { at: [0, 0.53, 0.3] }); // capacul scrumierei
  if (m3) { // cozorocul ecranului, ca în poza de presă: arc lat, tras din același bord
    const S = 0.022, arch = (t, r) => { const a = lerp(PI, 0, t); return [S - 0.06 + Math.cos(a) * r[0], 0.9 + Math.max(0, Math.sin(a)) ** 0.62 * r[1]]; };
    k.add('soft', skin(40, 10, (u, v) => { const [x, y] = arch(u, [lerp(0.158, 0.21, v), lerp(0.12, 0.055, v ** 1.6)]); return [-x - 0.08, y, lerp(0.448, 0.74, v)]; })); k.add('soft', skin(40, 3, (u, v) => { const [x, y] = arch(u, [lerp(0.142, 0.158, v), lerp(0.104, 0.12, v)]); return [-x - 0.08, y, 0.448 + (1 - v) * 0.012]; })); k.add('dark', skin(40, 4, (u, v) => { const [x, y] = arch(u, [0.142, 0.104]); return [-x - 0.08, y, lerp(0.5, 0.46, v)]; }));
    k.add('gloss', box(0.262, 0.094, 0.012, 0.004), { at: [-0.042, 0.95, 0.478], rot: [0.12, 0, 0] });
  }
}
const e90Glow = (spec) => { const c = spec.look.dials.glow, B = panelAt(...E90.stack), A = panelAt(...E90.vents); return group(glow(B, 0.25, 0.22, 2400, (g, t) => {
  t('21.5', 0.029, 0.089, 0.0135, c); t('21.5', -0.029, 0.089, 0.0135, c); t('▮▮▮▯▯', 0, 0.089, 0.007, c); ['A/C', '✣', 'MAX', '▥', '◠'].forEach((s, i) => t(s, (2 - i) * 0.0168, 0.064, 0.0052, c)); for (const s of [-1, 1]) t('AUTO', s * 0.078, 0.078, 0.0062, c); ['1', '2', '3', '4', '5', '6', 'AM', 'FM'].forEach((s, i) => t(s, (3.5 - i) * 0.0215, 0.003, 0.0066, c)); ['MODE', '◂', '▸', 'TEL', 'CD', 'MENU'].forEach((s, i) => t(s, (2.5 - i) * 0.0215, -0.028, 0.0048, c)); ['♨', 'DSC', 'P', '▦', '♨'].forEach((s, i) => t(s, (2 - i) * 0.031, -0.063, 0.006, c));
}, -0.0218), glow(A, 0.04, 0.04, 2400, (g, t) => t('△', 0, 0.012, 0.011, '#ff5a40'), -0.0125)); };
function drive(parent, spec, at, w, h, rot) { // meniul iDrive de pe ecran
  const t = canvasTex(640, Math.round(640 * h / w), (g, W, H) => {
    const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#0c1824'); q.addColorStop(1, '#04070b'); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = '#ff8a2a'; g.fillRect(0, 38, W, 2); g.textBaseline = 'middle'; g.font = '22px Arial'; g.fillStyle = '#dfe5ea'; g.fillText('CD/Multimedia', 18, 20); g.textAlign = 'right'; g.fillText('22:46', W - 18, 20); g.textAlign = 'left'; const row = (H - 56) / 5;
    ['CD/Multimedia', 'Radio', 'Telefon', 'Navigație', 'Info vehicul'].forEach((s, i) => { if (i === 1) { g.fillStyle = 'rgba(255,138,42,.85)'; g.fillRect(8, 48 + i * row, 300, row - 3); } g.fillStyle = i === 1 ? '#160a02' : '#b9c2ca'; g.font = '23px Arial'; g.fillText(s, 22, 48 + (i + 0.48) * row); });
    g.strokeStyle = '#27455f'; g.lineWidth = 9; g.beginPath(); g.moveTo(360, H); g.bezierCurveTo(430, H * 0.6, 410, H * 0.5, W, H * 0.34); g.moveTo(340, H * 0.36); g.lineTo(W, H * 0.9); g.stroke(); g.strokeStyle = '#ff8a2a'; g.lineWidth = 5; g.beginPath(); g.moveTo(360, H); g.bezierCurveTo(430, H * 0.6, 410, H * 0.5, W, H * 0.34); g.stroke();
  }), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })), O = spec.cabin; m.position.set(at[0] - O.x, at[1] - O.y, at[2] - O.z); m.rotation.set(rot, 0, 0); m.rotateY(PI); parent.add(m); m.visible = false; return (ign) => { m.visible = ign; };
}

/* ---------- BMW F30 ---------- */
function f30Parts(k) {
  k.add('headliner', box(0.21, 0.014, 0.36, 0.006, 3), { at: [0, 1.316, -0.08], rot: [0.1, 0, 0] }); k.add('piano', box(0.11, 0.014, 0.09, 0.006, 3), { at: [0, 1.31, -0.01], rot: [0.1, 0, 0] }); for (const s of [-1, 1]) k.add('headliner', box(0.09, 0.016, 0.05, 0.006), { at: [s * 0.17, 1.323, 0.113], rot: [0.45, 0, 0] }); // plafoniera și clemele parasolarelor
  // ornamentul lat din bord și linia roșie Sport Line trec prin spatele gurilor de aer
  k.add('piano', skin(48, 4, (u, v) => { const x = lerp(0.68, -0.68, u); return [x, lerp(0.83, 0.96, v), 0.5 + v * 0.03 + 0.03 * smooth(0.3, 0.68, Math.abs(x))]; }));
  k.add('red', skin(48, 2, (u, v) => { const x = lerp(-0.15, -0.6, u); return [x, lerp(0.8505, 0.8565, v), 0.452 + 0.012 * smooth(0.45, 0.6, -x)]; }));
  k.add('carpet', skin(12, 10, (u, v) => [lerp(0.7, -0.7, u), 0.245 + 0.36 * smooth(0.62, 1, v), lerp(-1.2, 0.86, v)])); k.add('dark', box(1.36, 0.4, 0.02, 0.005), { at: [0, 0.7, 0.84] });
}
const F30S = panelAt([-0.012, 0.79, 0.445], 0.3); 
const f30Glow = (spec) => group(glow(F30S, 0.26, 0.1, 2400, (g, t) => { t('FM 98.4', 0.0, 0.03, 0.0125, '#ff8f3a'); ['1', '2', '3', '4', '5', '6', '7', '8'].forEach((s, i) => t(s, (3.5 - i) * 0.0215, 0.009, 0.006, '#ff8f3a')); t('21.5°', 0.034, -0.022, 0.0105, '#ff8f3a'); t('21.5°', -0.034, -0.022, 0.0105, '#ff8f3a'); }, -0.016));

/* ---------- Golf 4 ---------- */
const GR = panelAt([0, 0.664, 0.5], 0.02, 0.12);
const GH = panelAt([0, 0.597, 0.488], 0.02);
export function golfKnob(k) { // burduf de piele și mingea de golf
  k.add('leather', new THREE.LatheGeometry([[0.048, 0.01], [0.041, 0.022], [0.042, 0.028], [0.03, 0.046], [0.031, 0.052], [0.017, 0.076], [0.011, 0.094]].map((p) => new THREE.Vector2(...p)), 24)); streetKnob(k, { look: { knob: 'golf' } });
}
function golfParts(k) {
  // radioul „gamma”, cu casetă, în locașul din model
  k.add('piano', box(0.182, 0.056, 0.02, 0.004), GR.put(0, 0.004, 0)); k.add('gloss', box(0.098, 0.018, 0.005, 0.002), GR.put(0, 0.018, -0.011)); k.add('dark', box(0.1, 0.012, 0.004, 0.001, 1), GR.put(0, -0.001, -0.0095));
  for (const s of [-1, 1]) { k.add('piano', cyl(0.0105, 0.014, 26), GR.knob(s * 0.076, 0.016, -0.016)); for (let i = 0; i < 2; i++) k.add('gloss', box(0.018, 0.008, 0.006, 0.0015), GR.put(s * 0.076, -0.004 - i * 0.012, -0.011)); } for (let i = 0; i < 6; i++) k.add('gloss', box(0.0145, 0.008, 0.006, 0.0015), GR.put((i - 2.5) * 0.0168, -0.0165, -0.011));
  // căldura: trei butoane rotunde pe placa lor; burduful cutiei manuale
  k.add('piano', box(0.205, 0.058, 0.012, 0.008, 3), GH.put(0, 0, 0)); for (let i = -1; i <= 1; i++) { k.add('gloss', cyl(0.0225, 0.004, 36), GH.knob(i * 0.065, 0, -0.007)); k.add('piano', cyl(0.0185, 0.02, 32, 0.0175), GH.knob(i * 0.065, 0, -0.016)); k.add('cage', box(0.0022, 0.013, 0.002, 0.0006, 1), GH.put(i * 0.065, 0.009, -0.0265)); }
  k.add('piano', box(0.12, 0.012, 0.17, 0.008, 3), { at: [0, 0.507, 0.325], rot: [-0.12, 0, 0] });
  k.add('soft', skin(20, 6, (u, v) => [lerp(0.2, -0.2, u), 0.957 + 0.014 * Math.sin(u * PI) - 0.02 * v, lerp(0.62, 0.86, v)])); // capacul difuzorului de sus
}
const golfGlow = (spec) => group(glow(GR, 0.2, 0.06, 2600, (g, t) => { t('FM 98.4', 0, 0.018, 0.0125, '#ff4a30'); ['1', '2', '3', '4', '5', '6'].forEach((s, i) => t(s, (2.5 - i) * 0.0168, -0.0165, 0.006, '#ff5a3c')); }, -0.0145), glow(GH, 0.2, 0.07, 2600, (g, t, px) => { ['#ff4a30', '#dfe6ee', '#dfe6ee'].forEach((c, i) => { const [x, y] = px((1 - i) * 0.065, 0); g.lineWidth = 6; for (const [a, b, q] of i ? [[0.8, 2.2, c]] : [[0.8, 1.45, '#3f94ea'], [1.55, 2.2, c]]) { g.strokeStyle = q; g.beginPath(); g.arc(x, y, 0.0242 * 2600, a * PI, b * PI); g.stroke(); } }); }, -0.0085));

export const CABINS = {
  f30: { file: 'f30', rim: 0.172, clear: [[[-0.2, 1.15, 0.12], [0.2, 1.37, 0.46]], [[-0.55, 0.35, -1.1], [0.55, 1.1, -0.2]], ...[-1, 1].flatMap((s) => [[[Math.min(s * 0.45, s * 0.6), 1.3, -0.36], [Math.max(s * 0.45, s * 0.6), 1.42, -0.04]], [[Math.min(s * 0.58, s * 0.67), 1.06, -0.48], [Math.max(s * 0.58, s * 0.67), 1.24, -0.28]]])], mirror: [0, 1.25, 0.19], door: (k) => k.add('soft', panelTri([[0.32, 0.93], [0.7, 0.9], [0.68, 0.95], [0.36, 1.12]], 0.742)), lever: [0, 0.655, 0.255], parts: f30Parts, badge: (g, M) => disc(g, M, 0.022, -0.05), trim: (spec) => ({ cluster: cluster(spec, { at: [0.34, 0.936, 0.533], w: 0.292, tilt: 0.02 }), con: f30Glow, knob: bmwKnob, screen: (p) => drive(p, spec, [-0.022, 0.989, 0.566], 0.2, 0.084, -0.23) }) },
  e90: { file: 'e90', rim: 0.175, lever: [0.012, 0.54, 0.165], parts: e90Parts, badge: (g, M) => disc(g, M, 0.022, -0.066), trim: (spec) => ({ cluster: cluster(spec, { at: [0.364, 0.926, 0.543], w: 0.36, tilt: 0.17 }), con: e90Glow, knob: bmwKnob, screen: null }) },
  // E92 are bordul și scaunele de la E90, dar plafonul, stâlpii și geamurile lui: din model rămâne doar ce e sub geam
  e92: { file: 'e90', rim: 0.175, shift: [0, -0.03, 0.06], skip: ['headliner'], lever: [0.012, 0.51, 0.225], parts: e90Parts, badge: (g, M) => disc(g, M, 0.022, -0.066), trim: (spec) => ({ cluster: cluster(spec, { at: [0.364, 0.896, 0.603], w: 0.36, tilt: 0.17 }), con: e90Glow, knob: bmwKnob, screen: (p) => drive(p, spec, [-0.042, 0.92, 0.5305], 0.21, 0.08, -0.12) }) },
  golf4: { file: 'golf4', clear: [[[-0.5, 0.55, -0.1], [0.55, 1.1, 0.75]]], lever: [0, 0.5, 0.33], parts: golfParts, trim: (spec) => ({ cluster: cluster(spec, { at: [0.3665, 0.884, 0.622], w: 0.36, tilt: 0.25 }), con: golfGlow, knob: golfKnob, screen: null }) },
};
/** Placă subțire, văzută din habitaclu: puncte [z, y] la distanța x de mijloc. */
const panelTri = (l, x) => { const g = new THREE.BufferGeometry(), p = []; for (let i = 1; i + 1 < l.length; i++) for (const q of [l[0], l[i], l[i + 1]]) p.push(x, q[1], q[0]); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
function disc(g, M, r, z) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), M.badge); m.position.z = z; m.rotation.y = PI; g.add(m); }
export function cabinInterior(M, spec) { const k = new Kit(M); CABINS[spec.id].parts(k, spec); return k; }
