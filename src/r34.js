// Ceasurile și ecranul multifuncțional ale lui Nissan Skyline GT-R R34, plus formele de bază folosite de toate habitaclurile: suprafață, pernă, gură de aer, scaun, banchetă.
// Bordul, consola și volanul lui sunt în dash.js.
import * as THREE from 'three';
import { mergeVertices } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { box, canvasTex, cyl, weaveTexture } from './car.js';
import { lerp, smooth } from './geo.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const MFD_Y = 0.998, YAW = 0.12; // ecranul e întors puțin spre șofer

/* ---------- ceasuri: turometru mare cu presiunea uleiului, vitezometru, iar în colțuri temperatura apei și benzina ---------- */
const W = 1024, H = 352, A0 = PI * 0.78, A1 = PI * 2.22, S0 = PI * 1.1, S1 = PI * 1.9;
const DIAL = { rpm: [368, 176, 150], speed: [688, 176, 150], temp: [118, 226, 84], fuel: [918, 226, 84] };

function dials(night) { // aceeași desenare de două ori: placa văzută ziua și doar cifrele, pentru lumina de noapte
  return canvasTex(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    if (!night) { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#a3a6aa'); q.addColorStop(0.5, '#8b8e92'); q.addColorStop(1, '#6d7074'); g.beginPath(); g.moveTo(8, H); g.quadraticCurveTo(0, 130, 120, 100); g.quadraticCurveTo(240, 6, 420, 2); g.lineTo(636, 2); g.quadraticCurveTo(796, 6, 916, 100); g.quadraticCurveTo(1036, 130, 1028, H); g.closePath(); g.save(); g.clip(); g.fillStyle = q; g.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 2) { g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.09})`; g.fillRect(0, y, W, 1); } g.restore(); }
    const ring = ([x, y, r]) => { if (night) return; g.fillStyle = '#d5d7da'; g.beginPath(); g.arc(x, y, r + 10, 0, 7); g.fill(); g.fillStyle = '#3a3c3f'; g.beginPath(); g.arc(x, y, r + 5, 0, 7); g.fill(); g.fillStyle = '#08090a'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const ticks = (cx, cy, r, a0, a1, n, big, label, red = n + 1, size = 25) => {
      for (let i = 0; i <= n; i++) {
        const a = lerp(a0, a1, i / n), M = i % big === 0, c = Math.cos(a), s = Math.sin(a), l = M ? r * 0.15 : r * 0.08; g.strokeStyle = g.fillStyle = i >= red ? '#ff3a22' : '#f6f3ea'; g.lineWidth = M ? 5 : 2.4;
        g.beginPath(); g.moveTo(cx + c * r, cy + s * r); g.lineTo(cx + c * (r - l), cy + s * (r - l)); g.stroke(); const t = M && label(i / big); if (t !== false && t !== undefined) { g.font = `italic bold ${size}px Arial`; g.fillText(t, cx + c * (r * 0.7), cy + s * (r * 0.7)); }
      }
    };
    g.textAlign = 'center'; g.textBaseline = 'middle'; for (const d of Object.values(DIAL)) ring(d);
    const [rx, ry, rr] = DIAL.rpm, [sx, sy, sr] = DIAL.speed, text = (t, x, y, s, c = '#f6f3ea') => { g.fillStyle = c; g.font = `bold ${s}px Arial`; g.fillText(t, x, y); };
    ticks(rx, ry, rr - 6, A0, A1, 50, 5, (i) => String(i), 40, 30); g.strokeStyle = '#ff3a22'; g.lineWidth = 7; g.beginPath(); g.arc(rx, ry, rr - 5, lerp(A0, A1, 0.8), A1); g.stroke(); text('x1000 r/min', rx, ry - 42, 14);
    ticks(rx, ry + 62, 44, PI * 1.15, PI * 1.85, 4, 2, () => false); text('OIL', rx, ry + 78, 15); text('0', rx - 50, ry + 54, 13); text('8', rx + 50, ry + 54, 13); // manometrul de ulei, în josul turometrului
    ticks(sx, sy, sr - 6, A0, A1, 60, 6, (i) => i % 2 ? false : String(i * 30), 99, 27); text('km/h', sx, sy - 42, 16); g.strokeStyle = '#777'; g.lineWidth = 2; g.strokeRect(sx - 44, sy + 62, 88, 24); text('034 034', sx, sy + 75, 18);
    for (const [d, t, a, b] of [[DIAL.temp, 'TEMP', 'C', 'H'], [DIAL.fuel, 'FUEL', 'E', 'F']]) { const [x, y, r] = d; ticks(x, y, r - 5, S0, S1, 8, 2, () => false, t === 'TEMP' ? 7 : 99); text(t, x, y + 26, 17); text(a, x - 52, y + 6, 20); text(b, x + 52, y + 6, 20, t === 'TEMP' ? '#ff3a22' : '#f6f3ea'); }
  });
}

export function r34Materials(m) {
  const S = (o) => new THREE.MeshStandardMaterial(o), T = dials(false);
  Object.assign(m, {
    soft: S({ color: 0x1b1c1f, roughness: 0.86, side: THREE.DoubleSide }), soft2: S({ color: 0x28292d, roughness: 0.9 }), alu: S({ color: 0x8e9196, roughness: 0.42, metalness: 0.75 }), gloss: S({ color: 0x08090a, roughness: 0.25 }), piano: S({ color: 0x121315, roughness: 0.5 }),
    grey: S({ map: weaveTexture('#4a4d53', '#666a71'), roughness: 0.97 }), dark2: S({ map: weaveTexture('#1d1e21', '#2c2e32'), roughness: 0.97 }), stitch: S({ color: 0xb01818, roughness: 0.7 }),
    gauge: S({ map: T, emissiveMap: dials(true), roughness: 0.55, emissive: 0xffd2a0, emissiveIntensity: 0.1 }),
  });
}

/* ---------- forme ---------- */
/** Suprafață din rânduri de puncte: f(u, v) -> [x, y, z]. */
export function skin(nu, nv, f) {
  const pos = [], uv = [], idx = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { pos.push(...f(i / nu, j / nv)); uv.push(i / nu, j / nv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Pernă: cutie cu muchii moi, cu marginile ridicate în față (bol), mai îngustă sus (taper) și umflată ușor (crown). */
export function pad(w, h, d, { bol = 0, taper = 0, crown = 0.01, r = 0.28 } = {}) {
  let g = new THREE.BoxGeometry(2, 2, 2, 14, 14, 6); const p = g.attributes.position, sq = (a) => Math.sign(a) * (1 - (1 - Math.abs(a)) ** 1.5);
  for (let i = 0; i < p.count; i++) {
    let x = sq(p.getX(i)), y = sq(p.getY(i)), z = p.getZ(i); const e = Math.max(Math.abs(x), Math.abs(y)), k = e > 1 - r ? Math.sqrt(Math.max(0, 1 - ((e - 1 + r) / r) ** 2 * 0.72)) : 1, c = Math.abs(x) * Math.abs(y), q = 1 - 0.1 * c ** 3;
    p.setXYZ(i, x * q * w / 2 * (1 - taper * (y + 1) / 2), y * q * h / 2, z * k * d / 2 + (z > 0 ? 1 : 0) * (bol * smooth(0.5, 0.86, Math.abs(x)) + crown * (1 - x * x) * (1 - y * y)));
  }
  g.deleteAttribute('normal'); const uv = g.attributes.uv; g = mergeVertices(g, 1e-5); g.computeVertexNormals(); return g;
}

export function vent(k, [x, y, z], w, h, rot) {
  const o = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)), at = (a, b, c) => { const p = V(a, b, c).applyMatrix4(o); return [x + p.x, y + p.y, z + p.z]; };
  k.add('piano', box(w + 0.012, h + 0.012, 0.016, 0.006), { at: at(0, 0, 0.004), rot }); k.add('dark', box(w, h, 0.004, 0.001, 1), { at: at(0, 0, -0.0055), rot });
  for (let i = 0; i < 4; i++) k.add('piano', box(w - 0.004, 0.0035, 0.012, 0.001, 1), { at: at(0, (i - 1.5) * h / 4, -0.008), rot: [rot[0] - 0.35, rot[1], rot[2]] });
  k.add('gloss', box(0.008, 0.014, 0.01, 0.003), { at: at(0, 0, -0.014), rot });
}

/* ---------- scaune ---------- */
export function seat(k, x, z) {
  const at = (p, r = [0, 0, 0]) => ({ at: [x + p[0], p[1], z + p[2]], rot: r }), B = -0.3;
  // pad privește spre +z; șezutul e culcat pe spate
  k.add('dark2', pad(0.5, 0.52, 0.13, { bol: 0.062, taper: -0.03 }), at([0, 0.35, 0.045], [-PI / 2 - 0.12, 0, 0])); k.add('grey', pad(0.27, 0.45, 0.06, { crown: 0.012 }), at([0, 0.41, 0.05], [-PI / 2 - 0.12, 0, 0]));
  k.add('dark2', pad(0.5, 0.64, 0.12, { bol: 0.085, taper: 0.2 }), at([0, 0.68, -0.315], [B, 0, 0])); k.add('grey', pad(0.27, 0.53, 0.05, { taper: 0.1, crown: 0.012 }), at([0, 0.675, -0.262], [B, 0, 0]));
  k.add('dark2', pad(0.27, 0.19, 0.1, { bol: 0.012, taper: 0.12 }), at([0, 1.05, -0.415], [-0.22, 0, 0])); k.add('grey', pad(0.17, 0.12, 0.03, { crown: 0.006 }), at([0, 1.05, -0.365], [-0.22, 0, 0]));
  for (const s of [-1, 1]) { k.add('stitch', box(0.0025, 0.46, 0.0025, 0.001, 1), at([s * 0.136, 0.68, -0.243], [B, 0, 0])); k.add('steel', cyl(0.005, 0.09, 8), at([s * 0.05, 0.965, -0.39], [B, 0, 0])); }
  k.add('soft2', box(0.05, 0.1, 0.44, 0.02, 3), at([Math.sign(x) * 0.235, 0.3, 0.02])); k.add('steel', box(0.36, 0.05, 0.4, 0.01), at([0, 0.255, 0.02]));
  k.add('piano', box(0.03, 0.09, 0.022, 0.006), at([-Math.sign(x) * 0.262, 0.43, -0.2], [-0.2, 0, 0])); k.add('red', box(0.022, 0.012, 0.01, 0.002), at([-Math.sign(x) * 0.262, 0.478, -0.208], [-0.2, 0, 0]));
}

export function rear(k, dz = 0, cards = true) {
  for (const s of [-1, 1]) {
    k.add('dark2', pad(0.56, 0.46, 0.14, { bol: 0.03 }), { at: [s * 0.3, 0.4, -0.98 + dz], rot: [-PI / 2 - 0.16, 0, 0] }); k.add('grey', pad(0.34, 0.38, 0.05), { at: [s * 0.3, 0.468, -0.98 + dz], rot: [-PI / 2 - 0.16, 0, 0] });
    k.add('dark2', pad(0.56, 0.54, 0.13, { bol: 0.03, taper: 0.08 }), { at: [s * 0.3, 0.66, -1.24 + dz], rot: [-0.4, 0, 0] }); k.add('grey', pad(0.34, 0.44, 0.05, { taper: 0.05 }), { at: [s * 0.3, 0.665, -1.182 + dz], rot: [-0.4, 0, 0] });
  }
  k.add('soft', box(1.3, 0.03, 0.42, 0.01), { at: [0, 0.9, -1.46 + dz] }); for (const s of [-1, 1]) { if (cards) k.add('soft2', box(0.05, 0.62, 0.75, 0.02), { at: [s * 0.71, 0.6, -0.95] }); k.add('piano', cyl(0.07, 0.01, 24), { at: [s * 0.42, 0.918, -1.46 + dz] }); }
}

/** Ceasurile ca obiecte: placa și locul acelor, în ordinea folosită de createCar. */
export const R34_CLUSTER = { at: [0.357, 0.913, 0.327], w: 0.36, h: 0.36 * H / W, needle: { speed: 0.049, rpm: 0.049, fuel: 0.022, temp: 0.022 }, pos: (n) => { const [x, y] = DIAL[n]; return [(x / W - 0.5) * 0.36, (0.5 - y / H) * 0.36 * H / W]; } };

/** Ecranul multifuncțional: șapte măsurători sub formă de bare, roșii peste prag. Întoarce funcția care îl redesenează. */
export function r34Screen(parent) {
  const t = canvasTex(384, 224, () => {}), g = t.image.getContext('2d'), p = new THREE.Mesh(new THREE.PlaneGeometry(0.158, 0.092), new THREE.MeshBasicMaterial({ map: t })); p.position.set(0.018 * Math.cos(YAW) - 0.0705 * Math.sin(YAW), MFD_Y, 0.4 - 0.018 * Math.sin(YAW) - 0.0705 * Math.cos(YAW)); p.rotation.y = PI + YAW; parent.add(p);
  let was = '', warm = 0, last = 0, held = [];
  return (ign, boost, rpm, load) => {
    const now = performance.now(); if (now - last < 90 && ign === (was !== 'off')) return; last = now; if (!ign) { if (was !== 'off') { was = 'off'; g.fillStyle = '#030506'; g.fillRect(0, 0, 384, 224); t.needsUpdate = true; } return; }
    warm = Math.min(1, warm + (rpm > 300 ? 0.0012 : 0)); const r = rpm / 8000, b = Math.max(0, boost);
    const rows = [['TURBO', b * 1.2, 1.4, 1.15, 'bar', 1], ['INJECTOR', 3 + r * (20 + b * 68), 100, 90, '%', 0], ['ACCEL', load * 100, 100, 101, '%', 0], ['OIL TEMP', 62 + warm * 34 + r * 6, 150, 120, '°C', 0], ['WATER TEMP', 70 + warm * 16 + r * 3, 130, 105, '°C', 0], ['EXH TEMP', 280 + r * (260 + b * 330), 1000, 860, '°C', 0], ['INTAKE', 24 + b * 26, 80, 65, '°C', 0]];
    const k = rows.map((q) => q[1].toFixed(q[5])).join(); if (k === was) return; was = k;
    g.fillStyle = '#06182c'; g.fillRect(0, 0, 384, 224); g.fillStyle = '#0d3560'; g.fillRect(0, 0, 384, 22); g.textBaseline = 'middle'; g.font = 'bold 14px Arial'; g.fillStyle = '#e8f2fa'; g.textAlign = 'left'; g.fillText('MULTI FUNCTION DISPLAY', 8, 12); g.textAlign = 'right'; g.fillText('GT-R', 376, 12);
    rows.forEach(([n, v, max, lim, u, d], i) => {
      const y = 38 + i * 28, f = Math.min(1, v / max), hot = v > lim; held[i] = Math.max(f, (held[i] || 0) - 0.004); g.textAlign = 'left'; g.font = 'bold 14px Arial'; g.fillStyle = '#b9d4e8'; g.fillText(n, 8, y);
      g.fillStyle = '#0a2744'; g.fillRect(112, y - 8, 178, 16); g.fillStyle = hot ? '#ff3b24' : '#35d06a'; g.fillRect(112, y - 8, 178 * f, 16); g.fillStyle = '#ff3b24'; g.fillRect(112 + 178 * Math.min(1, lim / max) - 1, y - 9, 2, 18); g.fillStyle = '#ffd23c'; g.fillRect(112 + 178 * held[i] - 1, y - 8, 3, 16);
      g.textAlign = 'right'; g.font = 'bold 17px Arial'; g.fillStyle = hot ? '#ff6a54' : '#fff'; g.fillText(v.toFixed(d), 346, y); g.font = '12px Arial'; g.fillStyle = '#b9d4e8'; g.fillText(u, 376, y);
    });
    t.needsUpdate = true;
  };
}
