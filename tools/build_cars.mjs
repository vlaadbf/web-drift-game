// Pregătește mașinile din poveste pentru joc: assets/<id>/car.bin și texturile lor.
// Rulare: node tools/build_cars.mjs <id> <model.glb>
// Cere pachetele @gltf-transform/core, @gltf-transform/extensions, meshoptimizer și sharp (npm install, în afara proiectului; NODE_PATH nu merge la module ES, deci copiază fișierul lângă node_modules).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [id, src, root = process.cwd()] = process.argv.slice(2), OUT = path.join(root, 'assets', id);
// o fâșie trasă de-a lungul marginii (puncte de la mijloc spre lateral): profile = [[cât intră, y]...], unde y poate fi și funcție de marginea de sus
const smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); }, curve = (L, v) => { let i = 0; while (i < L.length - 2 && L[i + 1][0] < v) i++; const [a, b] = [L[i], L[i + 1]], t = Math.max(0, Math.min(1, (v - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t); }; // trepte netede
const skirt = (edge, profile) => profile.map(([d, y]) => edge.map((p, i) => { const a = edge[Math.max(0, i - 1)], b = edge[Math.min(edge.length - 1, i + 1)], t = i ? [b[0] - a[0], b[2] - a[2]] : [1, 0], l = Math.hypot(...t); return [p[0] - d * t[1] / l, y(p[1], p), p[2] + d * t[0] / l]; }));
const rbox = (x0, x1, y0, y1, r) => [[1, 0, 0, -x0], [-1, 0, 0, x1], [0, 1, 0, -y0], [0, -1, 0, y1], ...[[1, 1, x0, y0], [1, -1, x0, y1], [-1, 1, x1, y0], [-1, -1, x1, y1]].flatMap(([p, q, x, y]) => [15, 30, 45, 60, 75].map((d) => { const c = Math.cos(d * Math.PI / 180) * p, e = Math.sin(d * Math.PI / 180) * q; return [c, e, 0, r - c * (x + p * r) - e * (y + q * r)]; }))]; // dreptunghi cu colțuri rotunjite
const disc = (x, y, r, n = 20) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, c = Math.cos(a), q = Math.sin(a); return [-c, -q, 0, r + c * x + q * y]; }); // planele unui cerc văzut din față sau din spate
const within = (c, lo, hi) => lo.every((v, k) => v === null || c.lo[k] >= v - 1e-6) && hi.every((v, k) => v === null || c.hi[k] <= v + 1e-6);

/* ---------- rețete: cum ajunge fiecare model la dimensiunile mașinii adevărate și ce rol are fiecare piesă ----------
   Axele jocului: +X stânga, +Y sus, +Z înainte, originea la sol, la jumătatea ampatamentului.
   piece(material, piesă) întoarce [grup, material din joc] sau null; piesa are lo, hi (cutia ei) și n (câte triunghiuri). */
export /** Piesele Jettei din care sunt făcute Passatul B6 și Golful 5. */
function JETTA(m, c, node, k, side) {
  if (/_body$/.test(m)) return ['body', side > 0.85 && c.lo[1] > 0.9 && c.lo[2] > 0.4 && c.n < 30 ? 'side_mirror' : 'paint']; if (/_glass$/.test(m)) return ['body', c.hi[1] < 0.5 ? 'lens' : 'windows'];
  if (/^m([4-6]|1[1-9]|2[0-8])$/.test(k) && k !== 'm24') return null;
  if (k === 'm3' && node === 'w260_rbump' || /^m3[02]$/.test(k)) return null; // bara de jos e refăcută mai sus, din panels
  if (k === 'm3' && c.lo[2] > 1.67 && c.hi[2] < 1.9 && c.lo[1] > 0.45 && c.hi[1] < 0.53 && side > 0.75) return ['body', 'paint']; // fără reflectoarele laterale de America
  if (k === 'm3' && (c.lo[1] > 0.735 && c.lo[2] > 1.7 && c.hi[0] - c.lo[0] > 0.8 || c.lo[1] > 0.77 && c.hi[2] > 1.88 || c.lo[1] > 0.92 && c.hi[2] < -1.7)) return null; // garnituri de sub capotă și portbagaj, care ies prin tablă
  if (k === 'm3' && (c.lo[2] > -1.45 && c.hi[2] < 1.2 && c.lo[0] > -0.87 && c.hi[0] < 0.87 && c.lo[1] > 0.3 && c.hi[1] < 1.445 || c.hi[1] < 0.3 && c.hi[2] < 1 && c.lo[2] > -1.3)) return null;
  if (k === 'm3' && c.hi[1] > 1.44 && c.lo[2] < -1 && c.hi[2] > 0.8) return null; // garnitura ușilor, care iese prin căptușeală
  if (k === 'm3' && c.lo[1] < 0.16 && c.lo[2] > -0.8 && c.hi[2] < 0.6) return null;
  if (k === 'm3' && node === 'w260_chass' && c.lo[1] < 0.65 && c.hi[1] < 1.13 && Math.max(c.hi[0], -c.lo[0]) > 0.7) return ['body', 'plastic', 0.97]; // carcasele roților, puțin mai înăuntru decât tabla
  if (k === 'm10') return c.hi[2] < -2.2 && side > 0.1 ? null : ['body', 'chrome']; // fără JETTA pe portbagaj
  return ['body', { m7: 'plastic', m8: 'tail2', m3: 'plastic', m9: 'chrome', m24: 'piano', m29: 'plastic', m31: 'lamphi', m33: 'lamphi', m34: 'lamphi', m35: 'lamphi', m36: 'lamphi', m37: 'piano', m38: 'piano', m39: 'piano', m40: 'piano', m46: 'lens', m47: 'lamphi', m48: 'lamphi', m49: 'lamp', rear_red_lens: 'tail', rear_clear_lens: 'tail', rear_trim: 'tail' }[k]];
}

/** Spatele Golfului 5, făcut de mână: donatorul e un Jetta, cu aceeași față și aceleași uși din față. Totul pe jumătatea stângă, de la mijloc spre portiera din față. */
const GOLF5 = (() => {
  const belt = [[0, -1.93], [0.2, -1.923], [0.4, -1.9], [0.56, -1.862], [0.655, -1.82], [0.72, -1.765], [0.762, -1.705], [0.783, -1.64], [0.793, -1.5], [0.805, -1.3], [0.812, -1], [0.819, -0.7], [0.824, -0.42], [0.824, -0.264]], Y = 0.977;
  const top = [[0, 1.42, -1.585], [0.2, 1.418, -1.58], [0.36, 1.411, -1.562], [0.46, 1.403, -1.535], [0.515, 1.396, -1.5], [0.54, 1.394, -1.45], [0.553, 1.394, -1.4], [0.561, 1.395, -1.34], [0.567, 1.397, -1.25], [0.576, 1.399, -1.1], [0.587, 1.4, -0.87], [0.597, 1.399, -0.63], [0.603, 1.397, -0.42], [0.604, 1.396, -0.338]];
  const upper = [0, 0.18, 0.38, 0.6, 0.8, 1].map((t) => belt.map(([x, z], i) => { const a = belt[Math.max(0, i - 1)], b = belt[Math.min(belt.length - 1, i + 1)], l = i ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 1, n = i ? [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] : [0, 1], k = 0.016 * Math.sin(Math.PI * t); return [x + (top[i][0] - x) * t + Math.abs(n[0]) * k, Y + (top[i][1] - Y) * t, z + (top[i][2] - z) * t - Math.abs(n[1]) * k]; }));
  const edge = [[-0.34, 0.604, 1.396], [-0.5, 0.602, 1.398], [-0.7, 0.597, 1.4], [-0.9, 0.588, 1.4005], [-1.1, 0.577, 1.4], [-1.27, 0.566, 1.398], [-1.42, 0.552, 1.395], [-1.56, 0.53, 1.391], [-1.66, 0.495, 1.389]], mid = [1.478, 1.482, 1.484, 1.483, 1.478, 1.47, 1.46, 1.448, 1.436];
  const X = [0, 0.25, 0.5, 0.7, 0.83, 0.92, 0.97, 1], drop = [0, 0.018, 0.086, 0.2, 0.31, 0.43, 0.68, 1], roof = edge.map(([z, x, y], i) => X.map((u, j) => [x * u, y + (mid[i] - y) * (1 - drop[j]), z + (i > 6 ? 0.03 * u ** 4 : 0)])), tip = roof.at(-1);
  const lip = [tip, tip.map(([x, y, z]) => [x, y - 0.012, z - 0.004]), tip.map(([x, y, z]) => [x * 0.995, y - 0.03, z + 0.004]), tip.map(([x, y, z]) => [x * 0.98, y - 0.034, z + 0.05]), tip.map(([x, y, z]) => [x * 0.97, y - 0.03, z + 0.16])];
  const side = [[0.977, 0.783, -1.93], [0.93, 0.799, -1.948], [0.87, 0.812, -1.96], [0.8, 0.826, -1.965], [0.74, 0.84, -1.963], [0.69, 0.854, -1.955], [0.676, 0.858, -1.957], [0.668, 0.864, -1.985], [0.64, 0.869, -2.005], [0.56, 0.874, -2.015], [0.48, 0.877, -2.015], [0.4, 0.875, -2], [0.34, 0.868, -1.975], [0.28, 0.85, -1.93], [0.24, 0.8, -1.84]];
  const lower = side.map(([y, x, z]) => belt.slice(0, 8).map(([u, v]) => [u * x / 0.783, y, -1.64 + (v + 1.64) * (z + 1.64) / -0.29]));
  return [{ m: 'paint', rows: upper, flip: true }, { m: 'paint', rows: lower, sub: 2 }, { m: 'paint', rows: roof }, { m: 'paint', rows: lip }, { m: 'plastic', sub: 1, flip: true, rows: [0.7, 0.26].map((y) => [0.5, 0.7, 0.85].map((x) => [x, y, -1.65])) }];
})();

/** Botul și spatele Alfei 159, făcute de mână peste ușile și plafonul Jettei. Rândurile merg de la mijloc spre lateral. */
const ALFA = (() => {
  const mix = (a, b, t) => a + (b - a) * t, Z0 = 1.72, U = [0, 0.1, 0.2, 0.38, 0.545, 0.69, 0.82, 0.9, 0.955, 0.985, 1];
  const eye = [1, 0.997, 0.975, 0.87, 0.74, 0.63, 0.53, 0.45, 0.31, 0.15, 0], chin = [1, 0.998, 0.98, 0.9, 0.81, 0.73, 0.63, 0.53, 0.37, 0.18, 0]; // conturul privit de sus, la faruri și la bară
  const plan = [[0, 1], [0.125, 0.997], [0.25, 0.975], [0.42, 0.92], [0.58, 0.835], [0.72, 0.7], [0.83, 0.53], [0.92, 0.32], [0.975, 0.14], [1, 0]];
  const face = (rows, z0) => rows.map(([yc, ys, z, x]) => plan.map(([u, v]) => [u * x, mix(yc, ys, u * u), z0 + (z - z0) * v]));
  // rând: [y, x în lateral, z la mijloc]; măsurat din fotografii ale mașinii reale
  const F = [[0.745, 0.808, 2.235], [0.728, 0.815, 2.262], [0.69, 0.828, 2.28], [0.64, 0.842, 2.29], [0.6, 0.853, 2.297], [0.54, 0.866, 2.304], [0.48, 0.871, 2.31], [0.42, 0.868, 2.314], [0.35, 0.862, 2.312], [0.29, 0.846, 2.3], [0.25, 0.8, 2.26], [0.23, 0.72, 2.14]];
  const low = (y) => Math.max(0, Math.min(1, (0.66 - y) / 0.2)), nose = F.map(([y, x, z]) => U.map((u, i) => [u * x, y, Z0 + (z - Z0) * mix(eye[i], chin[i], low(y))]));
  const at = (x, y) => { let j = 0; while (j < F.length - 2 && F[j + 1][0] > y) j++; const t = Math.max(0, Math.min(1, (F[j][0] - y) / (F[j][0] - F[j + 1][0]))), X = mix(F[j][1], F[j + 1][1], t), Z = mix(F[j][2], F[j + 1][2], t), u = Math.min(0.999, x / X); let i = 0; while (U[i + 1] < u) i++; const k = (u - U[i]) / (U[i + 1] - U[i]), b = low(y); return Z0 + (Z - Z0) * mix(mix(eye[i], chin[i], b), mix(eye[i + 1], chin[i + 1], b), k); };
  const cut = [0.897, 0.897, 0.897, 0.893, 0.888, 0.878, 0.862, 0.847, 0.825, 0.795, 0.765], hood = [[0, 0], [0.2, 0.13], [0.42, 0.31], [0.64, 0.51], [0.84, 0.74], [0.95, 0.9]].map(([t, d]) => nose[0].map(([x, y, z], i) => [x, mix(cut[i], y, d) + 0.02 * t * Math.exp(-((x / 0.17) ** 2)), mix(Z0, z, t)])); // capota, cu muchia care coboară spre scut
  const K = [[0, 1.09, -2.27], [0.1, 1.09, -2.268], [0.2, 1.088, -2.26], [0.33, 1.083, -2.243], [0.46, 1.075, -2.216], [0.57, 1.062, -2.175], [0.655, 1.043, -2.125], [0.72, 1.018, -2.068], [0.762, 0.996, -2.012], [0.779, 0.982, -1.98]];
  const top = [1.107, 1.107, 1.106, 1.103, 1.097, 1.088, 1.07, 1.038, 1.003, 0.982], deck = [0, 0.35, 0.7, 1].map((t) => K.map(([x, y, z], i) => [x, mix(top[i], y, t), mix(-1.98, z, t)]));
  const tail = [K, ...face([[1.03, 0.945, -2.3, 0.793], [0.97, 0.9, -2.305, 0.807], [0.9, 0.85, -2.3, 0.817], [0.83, 0.8, -2.29, 0.825], [0.76, 0.745, -2.285, 0.833], [0.722, 0.71, -2.285, 0.838], [0.708, 0.695, -2.31, 0.841], [0.64, 0.63, -2.335, 0.846], [0.56, 0.55, -2.34, 0.849], [0.48, 0.47, -2.33, 0.845], [0.4, 0.4, -2.31, 0.835], [0.32, 0.33, -2.27, 0.82], [0.27, 0.28, -2.19, 0.79]], -1.98)];
  const corner = [[0.48, 0.845, 0.868, 0.89], [0.4, 0.835, 0.858, 0.875], [0.33, 0.82, 0.838, 0.85], [0.28, 0.79, 0.8, 0.81]].map(([y, a, b, c]) => [[a, y, -1.985], [b, y, -1.86], [c, y, -1.765]]);
  const shield = [[0, 0.722], [0.1, 0.72], [0.142, 0.708], [0.153, 0.685], [0.147, 0.63], [0.128, 0.55], [0.103, 0.47], [0.073, 0.4], [0.04, 0.35], [0, 0.332]], wide = (y) => { let i = 3; while (shield[i + 1][1] > y) i++; return mix(shield[i][0], shield[i + 1][0], (shield[i][1] - y) / (shield[i][1] - shield[i + 1][1])); };
  const wire = (L, d) => L.flatMap((p, i) => i ? [1, 2, 3].map((k) => { const q = L[i - 1], x = mix(q[0], p[0], k / 3), y = mix(q[1], p[1], k / 3); return [x, y, at(x, y) + d]; }) : [[p[0], p[1], at(...p) + d]]);
  const X = (n, a, b) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n)), back = (a, b, ys, d) => ys.map((y) => X(12, a, b).map((x) => [x, y, at(x, y) - d])); // fundul negru al unei deschideri
  const comb = [0.335, 0.36, 0.385, 0.41].flatMap((y, r) => [1, -1].map((g) => ({ m: 'plastic', r: 0.0028, pts: X(32, 0.09, 0.54).map((x, i) => { const Y = y + (g * (i % 2 ? 1 : -1)) * 0.0065 + 0.0062 * g; return [x, Y, at(x, Y) - 0.014]; }) }))); // plasa fagure din bara de jos
  return {
    panels: [{ m: 'paint', rows: [...hood, ...nose], flip: true }, { m: 'blackout', rows: back(0, 0.79, [0.75, 0.7, 0.65, 0.59], 0.075), flip: true }, { m: 'blackout', rows: back(0, 0.74, [0.45, 0.4, 0.35, 0.3], 0.05), flip: true }, { m: 'plastic', sub: 1, rows: [2.2, 1.9, 1.75].map((z) => [0, 0.4, 0.7].map((x) => [x * (z > 2 ? 0.55 : 1), 0.245, z])) }, { m: 'paint', rows: deck }, { m: 'paint', rows: tail }, { m: 'paint', rows: corner, sub: 2 }, { m: 'plastic', rows: [-6, 14, 40, 70, 100, 130, 160, 190].map((d) => [[0.835, 0.425], [0.7, 0.425], [0.56, 0.41], [0.5, 0.33], [0.5, 0.1]].map(([x, R]) => [x, 0.325 + R * Math.sin(d * Math.PI / 180), -1.35 - R * Math.cos(d * Math.PI / 180)])) }],
    tubes: [{ m: 'chrome', pts: wire(shield, 0.012), r: 0.012 }, { m: 'chrome', pts: wire([[0, 0.7], [0.142, 0.695]], 0.004), r: 0.015 }, ...[0.64, 0.585, 0.53, 0.475, 0.42].map((y) => ({ m: 'chrome', pts: wire([[0, y], [wide(y), y]], 0.006), r: 0.006 })), ...[0.035, 0.08].map((x) => ({ m: 'plastic', pts: wire([[x, 0.68], [x, x < 0.05 ? 0.36 : 0.42]], -0.002), r: 0.005 })), { m: 'chrome', pts: wire([[0.185, 0.645], [0.395, 0.655]], -0.012), r: 0.0055 }, ...comb],
    lamps: [...[[0.461, 0.668], [0.583, 0.671], [0.708, 0.675]].map(([x, y]) => [x, y, at(x + 0.02, y) + 0.004, 0.05, 0.06]), [0.65, 0.372, at(0.665, 0.372) - 0.006, 0.041, 0.04]], shield,
    eye: [[0.165, 0.678], [0.4, 0.717], [0.6, 0.735], [0.76, 0.738], [0.785, 0.722], [0.787, 0.7], [0.772, 0.625], [0.75, 0.612], [0.4, 0.602], [0.17, 0.598]], mouth: [[0.085, 0.437], [0.7, 0.44], [0.735, 0.415], [0.708, 0.33], [0.67, 0.31], [0.075, 0.31]],
  };
})();
/** Sigla VW din sârmă cromată: inel, V și W; `z(y)` e fața pe care stă. Se oglindește singură pe cealaltă jumătate. */
const vw = (y0, R, z, r = R * 0.11) => { const at = (pts) => ({ m: 'chrome', r, pts: pts.map(([x, y]) => [x * R, y0 + y * R, z(y0 + y * R)]) }), ring = (a) => [Math.sin(a), Math.cos(a)]; return [at(Array.from({ length: 25 }, (_, i) => ring(i * Math.PI / 24))), at([ring(0.42), [0, 0.06]]), at([ring(1.08), [0.4, -0.88], [0, -0.06]])]; };
const poly = (pts) => { const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]); return pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; let a = q[1] - p[1], b = p[0] - q[0]; const l = Math.hypot(a, b); a /= l; b /= l; const d = -(a * p[0] + b * p[1]); return a * c[0] + b * c[1] + d < 0 ? [-a, -b, 0, -d] : [a, b, 0, d]; }); }; // planele unui contur convex, văzut din față

/** Botul Passatului B6: formele sunt măsurate pe o mașină reală, capătul dinspre uși se lipește de aripile Jettei. */
const PASSAT = (() => {
  const Z0 = 1.72, mix = (a, b, t) => a + (b - a) * t, U = [0, 0.125, 0.25, 0.37, 0.5, 0.62, 0.745, 0.81, 0.87, 0.93, 0.97, 1];
  const high = [1, 0.998, 0.99, 0.965, 0.9, 0.79, 0.625, 0.54, 0.42, 0.23, 0.1, 0], low = [1, 1, 0.994, 0.963, 0.905, 0.84, 0.72, 0.63, 0.51, 0.32, 0.15, 0];
  // rând: [y, x în lateral, z la mijloc]
  const F = [[0.745, 0.78, 2.16], [0.72, 0.795, 2.2], [0.68, 0.818, 2.24], [0.64, 0.837, 2.258], [0.6, 0.85, 2.27], [0.54, 0.861, 2.279], [0.48, 0.862, 2.286], [0.42, 0.858, 2.29], [0.36, 0.855, 2.292], [0.3, 0.85, 2.294], [0.25, 0.835, 2.29], [0.222, 0.81, 2.25], [0.205, 0.74, 2.14]];
  const bulge = (y) => Math.max(0, Math.min(1, (0.745 - y) / 0.145)), nose = F.map(([y, x, z]) => U.map((u, i) => [u * x, y, Z0 + (z - Z0) * mix(high[i], low[i], bulge(y))]));
  const at = (x, y) => { let j = 0; while (j < F.length - 2 && F[j + 1][0] > y) j++; const t = Math.max(0, Math.min(1, (F[j][0] - y) / (F[j][0] - F[j + 1][0]))), X = mix(F[j][1], F[j + 1][1], t), Z = mix(F[j][2], F[j + 1][2], t), u = Math.min(0.999, x / X); let i = 0; while (U[i + 1] < u) i++; const k = (u - U[i]) / (U[i + 1] - U[i]), b = bulge(y); return Z0 + (Z - Z0) * mix(mix(high[i], low[i], b), mix(high[i + 1], low[i + 1], b), k); };
  const cut = [0.907, 0.907, 0.905, 0.902, 0.898, 0.895, 0.872, 0.846, 0.818, 0.793, 0.776, 0.752], hood = [[0, 0], [0.2, 0.14], [0.42, 0.31], [0.64, 0.475], [0.84, 0.69], [0.95, 0.87]].map(([t, d]) => nose[0].map(([x, y, z], i) => [x, mix(cut[i], y, d), mix(Z0, z, t)]));
  const wire = (L, d) => L.flatMap((p, i) => i ? [1, 2, 3, 4, 5, 6].map((k) => { const q = L[i - 1], x = mix(q[0], p[0], k / 6), y = mix(q[1], p[1], k / 6); return [x, y, at(x, y) + d]; }) : [[p[0], p[1], at(...p) + d]]);
  const lampBack = [0.74, 0.7, 0.66, 0.62, 0.6].map((y) => Array.from({ length: 15 }, (_, i) => [0.45 + i * 0.0235, y, at(Math.min(0.45 + i * 0.0235, 0.77), y) - 0.045 - (i % 2) * 0.012]));
  return {
    clip: [[[0, 0, 1, -Z0]]], weld: [Z0],
    panels: [{ m: 'paint', rows: [...hood, ...nose], flip: true }, { m: 'lamphi', rows: lampBack, flip: true }, { m: 'plastic', rows: [-6, 14, 40, 70, 100, 130, 160, 190].map((d) => [[0.835, 0.425], [0.7, 0.425], [0.56, 0.41], [0.5, 0.33], [0.5, 0.1]].map(([x, R]) => [x, 0.324 + R * Math.sin(d * Math.PI / 180), -1.3545 - R * Math.cos(d * Math.PI / 180)])) }],
    tubes: [...vw(0.655, 0.068, (y) => at(0, y) + 0.016), ...[[0.69, 0.4], [0.655, 0.385], [0.62, 0.363], [0.585, 0.335]].map(([y, x]) => ({ m: 'plastic', pts: wire([[0, y], [x, y]], 0.006), r: 0.01 })), ...[[0.372, 0.305], [0.34, 0.293]].map(([y, x]) => ({ m: 'plastic', pts: wire([[0, y], [x, y]], 0.004), r: 0.008 })), ...[[0.385, 0.395, 0.735], [0.355, 0.395, 0.72], [0.325, 0.4, 0.68]].map(([y, a, b]) => ({ m: 'plastic', pts: wire([[a, y], [b, y]], 0.004), r: 0.007 }))],
    lamps: [[0.612, 0.671, at(0.65, 0.672) - 0.002, 0.05, 0.06], [0.522, 0.678, at(0.555, 0.678) - 0.004, 0.032, 0.04]],
    cuts: [
      ['paint', [[0, 0, 1, -1.9], ...poly([[0, 0.746], [0.42, 0.7395], [0.452, 0.73], [0.46, 0.712], [0.337, 0.406], [0.296, 0.305], [0.27, 0.293], [0, 0.29]])], 'chrome'],
      ['chrome', [[0, 0, 1, -1.9], ...poly([[0, 0.722], [0.4, 0.718], [0.425, 0.704], [0.418, 0.685], [0.358, 0.592], [0.32, 0.566], [0.15, 0.555], [0, 0.552]])], 'blackout'], ['chrome', [[0, 0, 1, -1.9], ...poly([[0, 0.4], [0.322, 0.4], [0.29, 0.316], [0.27, 0.305], [0, 0.302]])], 'blackout'],
      ['paint', [[0, 0, 1, -1.74], ...poly([[0.4705, 0.632], [0.505, 0.72], [0.53, 0.729], [0.74, 0.733], [0.775, 0.72], [0.79, 0.642], [0.7, 0.622], [0.64, 0.611], [0.59, 0.611], [0.52, 0.622]])], 'blackout'], ['blackout', [[0, 0, 1, -1.74], ...poly([[0.478, 0.635], [0.51, 0.717], [0.533, 0.724], [0.74, 0.728], [0.77, 0.717], [0.784, 0.645], [0.7, 0.627], [0.64, 0.616], [0.59, 0.616], [0.523, 0.627]])], 'lens'],
      ['paint', [[0, 0, 1, -1.8], ...poly([[0.385, 0.415], [0.765, 0.425], [0.742, 0.355], [0.7, 0.32], [0.6, 0.301], [0.41, 0.292]])], 'blackout'], ['paint', [[0, 0, 1, -1.75], ...rbox(0.574, 0.765, 0.426, 0.446, 0.008)], 'chrome'],
      ['paint', [[1, 0, 0, -0.785], [0, 0, 1, -1.6], [0, 1, 0, -0.632], [0, -1, 0, 0.636]], 'blackout'], ['paint', [[0, 1, 0, -0.74], [0, 0, 1, -Z0], [1, 0, 0.5, -1.535], [-1, 0, -0.5, 1.538]], 'blackout'],
      ['paint', [[1, 0, 0, -0.7], [0, 1, 0.035, -0.456], [0, -1, -0.035, 0.473], [0, 0, 1, 0.846], [0, 0, -1, 0.85]], 'chrome'], ['paint', [[1, 0, 0, -0.7], [0, 1, 0, -0.532], [0, -1, 0, 0.543], [0, 0, 1, 2.1], [0, 0, -1, -1.78]], 'chrome'],
    ],
  };
})();

/** Părțile de jos ale unui E92 de serie, făcute de mână în locul kitului lat: pragurile și ușile, bara din față, bara din spate. */
const E92 = (() => {
  // pe lateral: [z, x la înălțimea de 0,8 m]; mai jos, cât iese tabla față de linia asta
  const T = [[1.09, 0.853], [1.03, 0.858], [0.985, 0.854], [0.9, 0.84], [0.8, 0.828], [0.7, 0.822], [0.55, 0.823], [0.4, 0.827], [0.2, 0.835], [0, 0.841], [-0.2, 0.848], [-0.4, 0.857], [-0.6, 0.863], [-0.8, 0.864], [-0.9, 0.861], [-0.99, 0.857], [-1.06, 0.852]];
  const S = [[0.8, 0], [0.77, 0.01], [0.735, 0.02], [0.66, 0.024], [0.56, 0.026], [0.46, 0.022], [0.38, 0.012], [0.335, 0.006], [0.295, 0.013], [0.24, 0.011], [0.2, -0.008], [0.175, -0.06]];
  const side = S.map(([y, d]) => T.map(([z, x]) => [x + d + 0.015 * smooth(0.65, 0.99, Math.abs(z)) * smooth(0, 0.12, 0.8 - y) + 0.01 * smooth(0.72, 0.985, Math.abs(z)) * (1 - smooth(0.3, 0.45, y)), y, z]));
  // conturul barelor privit de sus, de la mijloc spre aripă
  const wrap = (P, rows) => rows.map(([y, d]) => P.map(([x, z], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], t = i ? [b[0] - a[0], b[1] - a[1]] : [1, 0], l = Math.hypot(...t), s = Math.sign(z); return [x - s * d * t[1] / l * (i === P.length - 1 ? 0.6 : 1), y, z + s * d * t[0] / l * (i === P.length - 1 ? 0 : 1)]; }));
  const FP = [[0, 2.187], [0.1, 2.185], [0.2, 2.177], [0.3, 2.161], [0.4, 2.137], [0.5, 2.1], [0.6, 2.05], [0.68, 2.007], [0.74, 1.962], [0.8, 1.895], [0.845, 1.82], [0.878, 1.715]], RP = [[0, -2.386], [0.1, -2.384], [0.2, -2.378], [0.3, -2.369], [0.4, -2.356], [0.5, -2.34], [0.6, -2.314], [0.68, -2.287], [0.74, -2.255], [0.79, -2.2], [0.826, -2.12], [0.852, -2.02], [0.87, -1.9], [0.883, -1.75]];
  const front = wrap(FP, [[0.505, 0], [0.47, 0.008], [0.4, 0.012], [0.33, 0.015], [0.27, 0.014], [0.225, 0], [0.195, -0.05]]), rear = wrap(RP, [[0.59, 0], [0.575, 0.01], [0.5, 0.017], [0.4, 0.017], [0.32, 0.01], [0.26, -0.008], [0.225, -0.05]]);
  const at = (x, y) => { let i = 0; while (i < FP.length - 2 && FP[i + 1][0] < x) i++; const t = (x - FP[i][0]) / (FP[i + 1][0] - FP[i][0]); return FP[i][1] + (FP[i + 1][1] - FP[i][1]) * t + 0.013; }, X = (n, a, b) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), back = (a, b, ys, d) => ys.map((y) => X(12, a, b).map((x) => [x, y, at(x, y) - d]));
  const comb = [0.265, 0.29, 0.315, 0.34, 0.365, 0.39].flatMap((y) => [1, -1].map((g) => ({ m: 'plastic', r: 0.0028, pts: X(24, 0, 0.375).map((x, i) => { const Y = y + (g * (i % 2 ? 1 : -1)) * 0.0065 + 0.0062 * g; return [x, Y, at(x, Y) - 0.02]; }) })));
  return {
    clip: [[[0, -1, 0, 0.8], [0, 0, 1, 0.985], [0, 0, -1, 1.025]], [[0, -1, 0, 0.505], [0, 0, 1, -1.6]], [[0, -1, 0, 0.59], [0, 0, -1, -1.6]]], keep: ['gloss2'],
    panels: [{ m: 'paint', rows: side, flip: true }, { m: 'paint', rows: front, flip: true }, { m: 'paint', rows: rear }, { m: 'blackout', rows: back(0, 0.8, [0.44, 0.38, 0.3, 0.22], 0.06), flip: true }],
    tubes: comb, lamps: [[0.635, 0.338, at(0.65, 0.34) - 0.012, 0.042, 0.04]], pipes: [[0.37, 0.262, -2.395, 0.036, 1], [0.455, 0.262, -2.385, 0.036, 1]],
    cuts: [
      ...[1, -1].map((g) => ['paint', [[1, 0, 0, -0.7], ...Array.from({ length: 36 }, (_, i) => { const c = Math.cos(i * Math.PI / 18), e = Math.sin(i * Math.PI / 18); return [0, -c, -e, 0.375 + 0.334 * c + g * 1.3685 * e]; })], null]), // golurile roților
      ['gloss2', [[0, 0, 0, 1]], 'paint'], ['paint', [[0, 0, 1, -1.9], ...poly([[0, 0.418], [0.385, 0.418], [0.402, 0.405], [0.365, 0.262], [0.345, 0.248], [0, 0.248]])], null], ['paint', [[0, 0, 1, -1.8], ...poly([[0.49, 0.402], [0.735, 0.41], [0.752, 0.39], [0.722, 0.285], [0.7, 0.272], [0.52, 0.27], [0.505, 0.28]])], null],
      ['paint', [[0, 0, -1, -2.1], [-1, 0, 0, 0.62], [0, -1, 0, 0.325]], 'plastic'], ['paint', [[1, 0, 0, -0.7], [0, 0, 1, -0.765], [0, 0, -1, 0.835], [0, 1, 0, -0.6], [0, -1, 0, 0.613]], 'amber'],
      ['tail', [[1, 0, 0, -0.385], [-1, 0, 0, 0.735], [0, 1, 0, -0.812], [0, -1, 0, 0.828]], 'led'], ['tail', [[1, 0, 0, -0.38], [-1, 0, 0, 0.74], [0, 1, 0, -0.765], [0, -1, 0, 0.785]], 'led'], ['tail', [[1, 0, 0, -0.54], [-1, 0, 0, 0.72], [0, 1, 0, -0.722], [0, -1, 0, 0.738]], 'tailw'],
    ],
  };
})();

// conturul unei bare privit de sus, de la mijloc spre aripă: P = [x, z], rows = [înălțime, cât iese]
const wrapped = (P, rows) => rows.map(([y, d]) => P.map(([x, z], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], t = i ? [b[0] - a[0], b[1] - a[1]] : [1, 0], l = Math.hypot(...t), s = Math.sign(z), end = i === P.length - 1; return [x - s * d * t[1] / l * (end ? 0.6 : 1), y, z + s * d * t[0] / l * (end ? 0 : 1)]; }));
const ahead = (P, out) => (x) => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < x) i++; return P[i][1] + (P[i + 1][1] - P[i][1]) * (x - P[i][0]) / (P[i + 1][0] - P[i][0]) + out; };
const steps = (n, a, b) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const well = (R, y, z, x) => [[1, 0, 0, -x], ...Array.from({ length: 36 }, (_, i) => { const c = Math.cos(i * Math.PI / 18), e = Math.sin(i * Math.PI / 18); return [0, -c, -e, y + R * c + z * e]; })]; // golul roții

// BMW F30 de dinainte de facelift, Sport Line: modelul are bare M Sport, așa că sub grile și sub stopuri tabla e refăcută cu barele de serie
const F30 = (() => {
  const FP = [[0, 2.17], [0.08, 2.168], [0.16, 2.163], [0.24, 2.154], [0.32, 2.143], [0.4, 2.128], [0.48, 2.105], [0.56, 2.078], [0.64, 2.045], [0.72, 2.002], [0.785, 1.95], [0.83, 1.9], [0.856, 1.85], [0.871, 1.79], [0.881, 1.7]];
  const RP = [[0, -2.446], [0.08, -2.445], [0.16, -2.443], [0.24, -2.437], [0.32, -2.43], [0.4, -2.417], [0.48, -2.402], [0.56, -2.381], [0.64, -2.348], [0.71, -2.303], [0.76, -2.25], [0.786, -2.2], [0.807, -2.14], [0.832, -2.05], [0.851, -1.95], [0.871, -1.86], [0.894, -1.79], [0.913, -1.7]];
  const front = wrapped(FP, [[0.532, 0], [0.5, 0.006], [0.475, 0.012], [0.462, 0.013], [0.452, 0.007], [0.42, 0.008], [0.36, 0.015], [0.3, 0.017], [0.25, 0.01], [0.215, -0.01], [0.195, -0.06]]), rear = wrapped(RP, [[0.602, 0], [0.57, 0.004], [0.5, 0.009], [0.462, 0.01], [0.448, 0.002], [0.42, 0.001], [0.35, -0.003], [0.29, -0.016], [0.25, -0.045], [0.225, -0.09]]);
  const at = ahead(FP, 0.014), sheet = (a, b, ys, d) => ys.map((y) => steps(12, a, b).map((x) => [x, y, at(x) - d]));
  const comb = steps(5, 0.275, 0.4).flatMap((y) => [1, -1].map((g) => ({ m: 'plastic', r: 0.0026, pts: steps(26, 0, 0.385).map((x, i) => [x, y + g * (i % 2 ? 1 : -1) * 0.0065 + 0.0062 * g, at(x) - 0.022]) })));
  return {
    clip: [[[0, -1, 0, 0.532], [0, 0, 1, -1.7]], [[0, -1, 0, 0.602], [0, 0, -1, -1.7]]],
    panels: [{ m: 'paint', rows: front, flip: true }, { m: 'paint', rows: rear }, { m: 'blackout', rows: sheet(0, 0.83, [0.44, 0.38, 0.3, 0.22], 0.06), flip: true }, { m: 'blackout', rows: sheet(0, 0.36, [0.7, 0.62, 0.53], 0.075), flip: true },
      { m: 'piano', rows: sheet(0.4, 0.618, [0.352, 0.346, 0.326, 0.32], 0.012), flip: true }, { m: 'piano', rows: sheet(0, 0.36, [0.346, 0.342, 0.33, 0.326], 0.012), flip: true }],
    tubes: [...comb, { m: 'chrome', r: 0.0055, pts: [[0.024, 0.67, 2.172], [0.04, 0.69, 2.164], [0.075, 0.701, 2.155], [0.15, 0.705, 2.14], [0.25, 0.705, 2.126], [0.32, 0.7, 2.117], [0.35, 0.687, 2.113], [0.365, 0.665, 2.112], [0.362, 0.63, 2.118], [0.35, 0.585, 2.128], [0.33, 0.556, 2.135], [0.295, 0.541, 2.143], [0.2, 0.535, 2.157], [0.1, 0.533, 2.168], [0.045, 0.538, 2.172], [0.028, 0.555, 2.174], [0.02, 0.6, 2.175], [0.024, 0.67, 2.172]] }], lamps: [[0.668, 0.342, at(0.668) - 0.014, 0.043, 0.04]], pipes: [[0.44, 0.262, -2.4, 0.037, 1], [0.53, 0.262, -2.385, 0.037, 1]],
    cuts: [
      ['paint', well(0.378, 0.34, 1.4046, 0.7), null], ['paint', well(0.378, 0.34, -1.4046, 0.7), null],
      ['paint', [[0, 0, 1, -1.9], ...poly([[0, 0.418], [0.3, 0.418], [0.322, 0.405], [0.385, 0.275], [0.37, 0.256], [0, 0.256]])], null],
      ['paint', [[0, 0, 1, -1.8], ...poly([[0.41, 0.408], [0.725, 0.428], [0.758, 0.405], [0.75, 0.3], [0.725, 0.272], [0.49, 0.262], [0.468, 0.276]])], null],
      ['paint', [[0, 0, 1, -1.8], ...poly([[0.798, 0.41], [0.822, 0.412], [0.822, 0.3], [0.8, 0.305]])], 'blackout'],
      ['paint', [[0, 0, -1, -2.0], [-1, 0, 0, 0.66], [0, -1, 0, 0.36]], 'plastic'], ['paint', [[0, 0, -1, -2.0], [1, 0, 0, -0.64], [-1, 0, 0, 0.775], [0, 1, 0, -0.375], [0, -1, 0, 0.402]], 'tail'],
    ],
  };
})();

// BMW E90 facelift, după o fotografie din față: muchiile capotei, grila cu lamele negre, inele mari în faruri și proiectoare rotunde în bară
const E90 = (() => {
  const FP = [[0, 2.132], [0.16, 2.125], [0.32, 2.108], [0.4, 2.095], [0.48, 2.074], [0.56, 2.05], [0.64, 2.007], [0.72, 1.97], [0.8, 1.905]], at = ahead(FP, 0);
  const comb = steps(5, 0.285, 0.395).flatMap((y) => [1, -1].map((g) => ({ m: 'plastic', r: 0.0026, pts: steps(24, 0, 0.215 + 0.1 * smooth(0.26, 0.4, y)).map((x, i) => [x, y + g * (i % 2 ? 1 : -1) * 0.0065 + 0.0062 * g, at(x) - 0.03]) })));
  const bar = (y, h) => ({ m: 'plastic', rows: [y + h, y + h - 0.003, y - h + 0.003, y - h].map((q, j) => steps(8, 0.385, 0.65).map((x) => [x, q, at(x) - (j === 0 || j === 3 ? 0.06 : 0.035)])), flip: true });
  return {
    dense: [0.022, (x, y, z) => Math.abs(x) < 0.75 && y > 0.72 && z > 0.85 && z < 2.02],
    warp: ([x, y, z]) => { // capota: umerii din mijloc și muchia de lângă aripă
      const X = Math.abs(x), a = curve([[0.9, 0.27], [1.98, 0.185]], z), b = curve([[0.9, 0.62], [1.95, 0.47]], z), k = smooth(0.86, 1.0, z) * (1 - smooth(1.76, 1.97, z)) * smooth(0.725, 0.76, y);
      if (!k || X > 0.75) return [x, y, z];
      return [x, y + k * (0.008 * (X < a ? 0.3 + 0.7 * (X / a) ** 3 : 1 - smooth(0, 0.06, X - a)) + 0.005 * (X < b ? (Math.max(0, X - a) / (b - a)) ** 3 : 1 - smooth(0, 0.05, X - b))), z];
    },
    panels: [{ m: 'blackout', rows: [0.4, 0.37, 0.32, 0.27].map((y) => steps(10, 0.36, 0.765).map((x) => [x, y, at(x) - 0.075])), flip: true }, { m: 'blackout', rows: [0.4, 0.37, 0.32, 0.27].map((y) => steps(8, 0, 0.33).map((x) => [x, y, at(x) - 0.055])), flip: true }, bar(0.36, 0.008), bar(0.322, 0.008)],
    tubes: comb, tori: [['lamp', 0.514, 0.634, 1.9, 0.049, 0.005], ['lamp', 0.6375, 0.645, 1.868, 0.059, 0.0055]],
    lamps: [[0.702, 0.341, at(0.702) - 0.022, 0.039, 0.04]],
  };
})();

const CARS = {
  // „Volkswagen Golf MK4 1.6/1.9TDI/GTI/R32” de szymonpasterczyk734, CC BY 4.0
  golf4: {
    map: ([x, y, z]) => [x, y, z + 0.2535], wheel: [0.733, 0.321, 1.2585], orient: true, lining: true,
    door: { x: 0.45, belt: 0.92, frame: [[0.841, 0.92], [0.841, 0.934], [0.278, 1.288], [0.05, 1.352], [-0.25, 1.367], [-0.454, 1.378], [-0.411, 0.92]], panel: [[0.849, 0.262], [0.878, 0.6], [0.876, 0.72], [0.842, 0.92], [-0.411, 0.92], [-0.425, 0.72], [-0.414, 0.6], [-0.382, 0.4], [-0.35, 0.275], [-0.32, 0.258]] },
    drop: (m, ...t) => m === 'black' && t.some(([x, y, z]) => Math.abs(x) > 0.54 && Math.abs(x) < 0.645 && y > 1.19 && y < 1.285 && z > 0.2 && z < 0.29) || m === 'black' && t.every(([x, y]) => Math.abs(x) > 0.5 && y > 0.95) && Math.max(...t.map((p) => p[2])) - Math.min(...t.map((p) => p[2])) > 0.5, // rama interioară dreaptă, care taie colțul de sus al geamului
    piece(m, c, node) {
      const front = c.lo[2] > 1.3, side = Math.abs(c.lo[0] + c.hi[0]) / 2;
      if (node === 'wheel_0') return m === 'paint' ? ['body', 'paint'] : ['wheel', m === 'tire' ? 'tire' : m === 'black' ? 'plastic' : 'rim'];
      if (node.startsWith('wheel')) return m === 'paint' ? ['body', 'paint'] : null;
      if (m === 'hatch') return c.lo[1] > 0.7 ? ['body', 'plastic'] : null;
      if (m === 'chrome_exhaust') return c.hi[2] < -1.6 ? ['body', 'chrome'] : null;
      if (m === 'chrome') {
        if (c.lo[2] > 2 && c.hi[0] < -0.08 && c.hi[1] < 0.7) return null; // sigla R32 din grilă
        if (c.hi[2] < -1.8 && c.lo[0] > 0.2 && c.lo[1] > 0.8) return null; // și cea de pe hayon
        if (front && side > 0.3 && c.lo[1] > 0.5) return ['body', 'lamp'];
        return Math.abs(c.lo[2]) < 1.2 && c.hi[2] < 0.6 && side < 0.3 ? null : ['body', 'chrome'];
      }
      if (m === 'glass') return Math.abs(c.lo[2]) < 1.3 ? null : ['body', 'lens']; // fără sticla ceasurilor vechi
      if (m === 'material') return ['body', 'windows'];
      if (/^taillamp$|_RR/.test(m)) return ['body', 'tail'];
      if (m === 'taillamp_ind') return ['body', 'tail2'];
      if (m === 'taillamp_rev') return ['body', 'tailw'];
      if (m === 'lampback') return ['body', 'tail'];
      if (/_F[LR]$/.test(m)) return ['body', 'amber'];
      if (/_(int|gray|silver|povR|sho)|cabin/.test(m)) return front ? ['body', m === 'Golf4_sho' ? 'lamphi' : 'plastic'] : null; // habitaclul e făcut în joc
      if (m === 'grilleback') return ['body', 'blackout'];
      if (m === 'black' && c.lo[0] > 0.3 && c.hi[0] < 0.5 && c.hi[2] < -1.86) return null; // spatele siglei scoase de pe hayon
      if (m === 'black' && c.hi[2] - c.lo[2] > 3) return ['body', 'plastic', 0.985]; // carcasa neagră, trasă puțin sub tablă
      return ['body', m === 'paint' ? 'paint' : 'plastic'];
    },
    simplify: { paint: 0.6, plastic: 0.32, rim: 0.7, chrome: 0.5 },
  },
  // „BMW E46 MSport” de Ricy (ngon_3d), CC BY 4.0
  e46: {
    map: ([x, y, z]) => { const k = 2.725 / 7.482; return [-(x - 0.1245) * k, (y + 0.0313) * k, -(z + 1.239) * k]; }, turn: true, wheel: [0.7565, 0.3265, 1.3625], lining: true,
    door: { x: 0.45, belt: 0.888, frame: [[0.598, 0.888], [0.41, 1.012], [0.07, 1.228], [-0.1, 1.272], [-0.3, 1.296], [-0.508, 1.306], [-0.422, 0.888]], panel: [[0.667, 0.302], [0.697, 0.6], [0.678, 0.775], [0.598, 0.888], [-0.422, 0.888], [-0.389, 0.76], [-0.376, 0.6], [-0.382, 0.302]] },
    piece(m, c, node) {
      const wheel = c.lo[0] > 0.6 && c.lo[2] > 1.0 && c.hi[2] < 1.72 && c.hi[1] < 0.67, other = Math.abs(c.lo[0]) > 0.6 && !wheel && Math.abs(Math.abs(c.lo[2] + c.hi[2]) / 2 - 1.3625) < 0.12 && c.hi[1] < 0.67;
      if (m === 'Aluminium_Red_Anodized') return wheel ? ['caliper', 'caliper'] : null;
      if (/247|259|149|Satin/.test(m) || m === 'Aluminium_Clean' && (wheel || other)) {
        if (other) return null;
        if (wheel) return ['wheel', /247|259/.test(m) ? 'tire' : m === 'Material_149' ? 'emblems' : m === 'Aluminium_Clean' ? 'disc' : 'rim'];
        return ['body', m === 'Material_149' ? 'emblems' : 'lamphi'];
      }
      if (/Carpaint/.test(m)) return ['body', 'paint'];
      if (m === 'material' || /^car_[2-5]$/.test(m)) return ['body', 'windows'];
      if (m === 'Aluminium_Clean') return ['body', 'chrome'];
      if (m === 'Glass_Mirror') return ['body', 'side_mirror'];
      if (m === 'Material_186') return ['body', 'tail'];
      if (/Glass_(Clear|Smoked)/.test(m)) return ['body', 'lens'];
      if (m === 'Glass_Green') return ['body', 'lamp'];
      if (m === 'Material_187') return ['body', 'lamphi'];
      if (m === 'Material_199') return ['body', 'badge2'];
      if (/Material_(185|620|643|571)/.test(m)) return m === 'Material_643' ? null : ['body', m === 'Material_185' ? 'blackout' : 'plastic'];
      return ['body', 'plastic'];
    },
    simplify: { plastic: 0.45, rim: 0.85 }, tex: { tail: ['Material_186', 512], tire: ['Material_247', 512], emblems: ['Material_149', 256], badge2: ['Material_199', 256] }, 
  },
};

Object.assign(CARS, {
  // „BMW E36 M3” de TinoD2 (Martin Trafas), CC BY 4.0
  e36: {
    map: ([x, y, z]) => { const k = 0.1939; return [x * k, (y - 0.965) * k, (z - 0.4775) * k]; }, wheel: [0.71, 0.3235, 1.35], lining: true, orient: /^(?!MainColor|Seconadry|Textures|Tire)/, // spițele sunt deja întoarse bine
    door: { x: 0.45, belt: 0.868, frame: [[0.566, 0.868], [0.414, 0.974], [0.07, 1.179], [-0.085, 1.224], [-0.3, 1.236], [-0.614, 1.245], [-0.548, 0.868]], panel: [[0.665, 0.274], [0.675, 0.6], [0.67, 0.702], [0.646, 0.774], [0.566, 0.868], [-0.548, 0.868], [-0.59, 0.806], [-0.597, 0.718], [-0.576, 0.494], [-0.534, 0.326], [-0.494, 0.288]] },
    piece(m, c) {
      const wheel = c.lo[0] > 0.5 && c.lo[2] > 1.0 && c.hi[2] < 1.72 && c.hi[1] < 0.68, other = Math.abs(c.lo[0] + c.hi[0]) > 1.0 && !wheel && Math.abs(Math.abs(c.lo[2] + c.hi[2]) / 2 - 1.35) < 0.1 && c.hi[1] < 0.68 && c.hi[2] - c.lo[2] < 0.7;
      if (m === 'Scene') return null;
      if (/Tire|MainColor|Seconadry|Textures/.test(m)) return wheel ? ['wheel', /Tire/.test(m) ? 'tire' : /Textures/.test(m) ? c.n > 12 ? 'disc' : 'rim' : 'rim'] : null;
      if (other && m === 'Plastic') return ['body', 'plastic'];
      if (m === 'CarPaint') return ['body', 'paint']; if (m === 'Windows') return ['body', 'windows']; if (m === 'Mirror') return ['body', c.lo[1] > 0.8 ? 'side_mirror' : 'lamphi'];
      if (m === 'HeadLights') return ['body', 'lens']; if (m === 'Light') return ['body', 'lamp']; if (m === 'RearLights') return ['body', 'tail']; if (m === 'Exhaust') return ['body', 'chrome'];
      if (m === 'LicencePlate') return c.hi[1] - c.lo[1] > 0.1 ? null : ['body', 'emblems'];
      if (m === 'Cover') return c.hi[1] - c.lo[1] < 0.2 || c.lo[2] > 1 || c.hi[2] < -1.2 ? ['body', 'blackout'] : null;
      return ['body', 'plastic'];
    },
    simplify: { rim: 0.62, plastic: 0.5 }, tex: { tail: ['RearLights', 512], tire: ['Tire.001', 512], emblems: ['LicencePlate', 512] },
  },
  // „BMW 3 Series (E90) 2004-2012” de szymonpasterczyk734, CC BY 4.0
  e90: {
    map: ([x, y, z]) => [z - 1, y, 2.136 - x], wheel: [0.745, 0.318, 1.381], lining: true, orient: true, ...E90,
    // stopurile de facelift: roșii până sus, cu dungi de LED și lumina de mers înapoi la mijloc; bara fără baghetele cromate
    cuts: [['tail', [[1, 0, 0, -0.565], [-1, 0, 0, 0.68], [0, 1, 0, -0.828], [0, -1, 0, 0.862]], 'tailw'], ['tail', [[1, 0, 0, -0.7], [0, 1, 0, -0.786], [0, -1, 0, 0.902], [-1, 0, 0, 0.715]], 'led'], ['tail', [[-1, 0, 0, 0.545], [0, 1, 0, -0.822], [0, -1, 0, 0.872]], 'tailw'], ['tail', [[0, 1, 0, -0.888], [0, -1, 0, 0.902], [-1, 0, 0, 0.715]], 'led'], ['tail', [[0, 1, 0, -0.786], [0, -1, 0, 0.8], [-1, 0, 0, 0.715]], 'led']],
    door: { x: 0.45, belt: 0.925, frame: [[0.64, 0.925], [0.454, 1.07], [0.23, 1.224], [0.1, 1.288], [-0.078, 1.323], [-0.25, 1.336], [-0.452, 1.344], [-0.341, 0.925]], panel: [[0.747, 0.312], [0.771, 0.526], [0.774, 0.7], [0.752, 0.782], [0.64, 0.925], [-0.341, 0.925], [-0.318, 0.846], [-0.302, 0.654], [-0.302, 0.51], [-0.315, 0.328]] },
    piece(m, c) {
      const side = Math.abs(c.lo[0] + c.hi[0]) / 2;
      if (c.lo[2] > 1.85 && c.hi[1] < 0.39 && c.lo[1] > 0.28 && side > 0.6 && !/body_color/.test(m)) return null; // proiectoarele sunt refăcute
      if (m === 'chrome' && c.lo[2] > 1.95 && c.hi[1] < 0.72 && c.hi[0] - c.lo[0] < 0.03) return ['body', 'plastic']; // lamelele grilei
      if (m === 'light' && c.lo[2] > 1.5 && c.hi[0] - c.lo[0] > 0.2) return ['body', 'lamphi']; // fundul farului
      const wheel = c.lo[0] > 0.58 && c.lo[2] > 1.04 && c.hi[2] < 1.72 && c.hi[1] < 0.66, other = !wheel && Math.abs(c.lo[0] + c.hi[0]) > 1.16 && Math.abs(Math.abs(c.lo[2] + c.hi[2]) / 2 - 1.381) < 0.34 && c.hi[1] < 0.66 && c.hi[2] - c.lo[2] < 0.66, back = c.hi[2] < -1.9;
      if (/^interior|color_chart/.test(m) || c.lo[1] > 1.1 && c.lo[2] > 0.05 && c.hi[2] < 0.5 && c.lo[0] > -0.2 && c.hi[0] < 0.2) return null; // și oglinda din mijloc: jocul o are pe a lui
      if (/tyre|rims|steel/.test(m) || (wheel || other) && /chrome|logo|black|alum/.test(m)) return wheel ? ['wheel', m === 'tyre' ? 'tire' : m === 'steel1' ? 'disc' : m === 'logo_blue' ? 'logoB' : m === 'logo_white' ? 'logoW' : /black/.test(m) ? 'plastic' : 'rim'] : null;
      if (m === 'body_color') return c.lo[2] > 1.8 && c.lo[1] > 0.3 && c.hi[1] < 0.36 ? null : ['body', 'paint']; if (m === 'glass_window1') return ['body', 'windows'];
      if (m === 'logo_blue') return ['body', 'logoB']; if (m === 'logo_white') return ['body', 'logoW'];
      if (m === 'glass_lamp') return ['body', back ? 'tail' : 'lens']; if (m === 'glass_lamp_fr') return ['body', c.hi[2] < 1 ? 'amber' : 'lens']; if (m === 'glass_lamp_rear' || m === 'light_red_1' || m === 'chrome_red') return ['body', 'tail'];
      if (m === 'light2' || m === 'chrome_or') return ['body', back ? 'tail' : 'amber']; if (m === 'light') return ['body', back ? 'tail' : 'lamp'];
      if (m === 'chrome') return ['body', c.lo[2] > 1.6 && c.hi[1] < 0.76 && Math.abs(c.lo[0] + c.hi[0]) > 0.7 ? 'lamphi' : 'chrome']; if (m === 'aluminium') return ['body', 'chrome'];
      return ['body', 'plastic'];
    },
    simplify: { paint: 0.42, tire: 0.09, rim: 0.12, disc: 0.12, plastic: 0.4, chrome: 0.5, lamphi: 0.4, lens: 0.3, lamp: 0.3, tail: 0.35, tail2: 0.3, logoB: 0.3, logoW: 0.3, amber: 0.3 }, err: { tire: 0.01, rim: 0.01, plastic: 0.0025, chrome: 0.0015, lamphi: 0.003 },
  },
  // „2000 Audi A4” de tonielpro520 (Sketchfab), CC BY 4.0: B6, caroseria din 2001.
  a4: {
    map: ([x, y, z]) => [x - 1.168, y - 0.062, z + 2.296], wheel: [0.757, 0.32, 1.326], tire: [0.32, 0.245, 0.107], rings: [[0.633, 2.16, -0.42, 0.04], [0.953, -2.224, -0.4, 0.031]], lining: true, liningBox: { x: 0.75, y: 0.93, z: [-1.75, 0.95] },
    drop: (m, a, b, c) => m === 'M_01___Default1' && [a, b, c].every((v) => v[1] > 1.1 && v[2] < -0.13 && v[2] > -0.29) && [a, b, c].some((v) => v[2] > -0.15 && Math.abs(v[1] - 1.349) < 0.004) && [a, b, c].some((v) => v[1] < 1.17), // două triunghiuri de tablă lipite peste geamul din față
    door: { x: 0.45, out: 0.75, belt: 0.907, frame: [[0.822, 0.907], [0.678, 1.064], [0.454, 1.21], [0.23, 1.314], [0.022, 1.362], [-0.14, 1.372], [-0.278, 1.374], [-0.216, 0.907]], panel: [[0.845, 0.25], [0.862, 0.32], [0.863, 0.75], [0.853, 0.846], [0.822, 0.907], [-0.216, 0.907], [-0.196, 0.654], [-0.202, 0.25]] },
    piece(m, c) {
      const wheel = c.lo[0] > 0.6 && c.lo[2] > 0.9 && c.hi[2] < 1.7 && c.hi[1] < 0.66, other = !wheel && Math.abs(c.lo[0] + c.hi[0]) > 1.16 && Math.abs(Math.abs(c.lo[2] + c.hi[2]) / 2 - 1.326) < 0.1 && c.hi[2] - c.lo[2] < 0.66 && c.hi[1] < 0.66;
      if (m === 'tyre1') return null; if (m === 'FrontColor' || m === 'M_02___Default1' && (Math.abs(c.hi[0] - c.lo[0] - 0.476) < 0.01 || c.n > 500)) return null; // plăcuțele și inelele se pun în joc
      if (/body_color/.test(m) || (wheel || other) && /M_02|M_05/.test(m)) return wheel ? ['wheel', m === 'M_05___Default1' ? 'plastic' : 'rim'] : null;
      return /M_11/.test(m) ? null : ['body', { Black_glass1: 'piano', FrontColor: 'plastic', M_01___Default1: 'paint', M_02___Default1: c.lo[2] > 1.8 && Math.abs(c.lo[0] + c.hi[0]) > 0.8 && c.lo[1] > 0.5 ? 'lamphi' : 'chrome', M_04___Default1: 'lens', M_05___Default1: 'plastic', mirror1: 'side_mirror', mrrr__Default1: 'windows', rearlght1: 'tail', turnlght1: c.hi[2] < 0 ? 'tailw' : 'amber' }[m]];
    },
  },
  // „E92 Barnfind” de Tushar Singh (Sketchfab), CC BY 4.0, din varianta pe piese din DeniSpasovski/mini-games; roata e a aceluiași model.
  golf5: { // fața, capota, ușile și aripile sunt ale Jettei din aceeași generație; plafonul, hayonul, stopurile și bara din spate vin din GOLF5
    map: ([x, y, z]) => [x * 0.01005, y * 0.01 + 0.02 + 0.022 * Math.max(0, Math.min(1, (y - 90) / 50)), z * 0.01], wheel: [0.765, 0.318, 1.289], extra: [['jwheel.glb', ([x, y, z]) => [0.765 - x * 0.0102, 0.318 + y * 0.0111, 1.289 - z * 0.0111], 'roata ']], orient: /w260/, skin: /_body$/, tire: [0.318, 0.229, 0.112], lining: true, liningBox: { x: 0.77, y: 0.97, z: [-1.7, 0.9] },
    door: { x: 0.45, out: 0.8, belt: 0.921, frame: [[0.843, 0.921], [0.79, 0.998], [0.648, 1.119], [0.467, 1.23], [0.324, 1.307], [0.133, 1.368], [-0.095, 1.393], [-0.336, 1.401], [-0.251, 0.921]], panel: [[0.827, 0.347], [0.838, 0.495], [0.843, 0.693], [0.838, 0.842], [0.843, 0.921], [-0.251, 0.921], [-0.234, 0.792], [-0.223, 0.644], [-0.226, 0.466], [-0.234, 0.347]] },
    clip: [[[0, -0.177, -1, -0.091], [0, 1, 0, -0.975]], [[0, 0, -1, -1.64]]], keep: ['chrome'], panels: GOLF5, tubes: [...vw(0.862, 0.052, () => -1.97), ...vw(0.66, 0.053, (y) => 2.068 - (y - 0.66) * 0.5)], lamps: [[0.624, 0.395, 1.962, 0.046, 0.04]], pipes: [[0.5, 0.277, -1.945, 0.036, 1], [0.585, 0.277, -1.935, 0.036, 1]],
    cuts: [
      ['paint', [[-1, -0.25, 0, 0.862], [0, 1, 0, -0.992], [0, -1, 0, 1.392], [0, 0, -1, -1.45]], 'piano'], ['piano', [[-1, -0.25, 0, 0.842], [0, 1, 0, -1.008], [0, -1, 0, 1.376], [0, 0, -1, -1.45]], 'windows'], // luneta, cu marginea neagră
      ['paint', [[1, 0, 0, -0.55], [0, 1, 0, -0.985], [0, -1, 0.022, 1.405], [0, -0.17, 1, 1.39], [0, -0.045, 0.039, 0.1058], [0, 0.037, 0.02, -0.0134], [0, 0, -1, -0.2]], 'piano'], ['piano', [[1, 0, 0, -0.55], [0, 1, 0, -1.002], [0, -1, 0.022, 1.389], [0, -0.17, 1, 1.37], [0, -0.045, 0.039, 0.1048], [0, 0.037, 0.02, -0.0142], [0, -0.177, -1, -0.15]], 'windows'], ['windows', [[1, 0, 0, -0.55], [0, 0.06, 1, 0.92], [0, -0.06, -1, -0.892], [0, 1, 0, -0.98]], 'piano'], // geamurile din spate: marginea lor din spate urcă spre față, ca la mașina reală
      ['paint', [[0, 0, -1, -1.7], ...rbox(0.455, 2, 0.788, 0.972, 0.08)], 'blackout'], ['blackout', [[0, 0, -1, -1.706], ...rbox(0.46, 2, 0.793, 0.967, 0.075)], 'tail'],
      ['tail', disc(0.69, 0.884, 0.066), 'led'], ['led', disc(0.69, 0.884, 0.048), 'tail'], ['tail', disc(0.545, 0.872, 0.046), 'led'], ['led', disc(0.545, 0.872, 0.034), 'tailw'], ['tail', [[1, 0, 0, -0.607], [-1, 0, 0, 0.611], [0, 0, -1, -1.7]], 'blackout'],
      ['paint', [[0, 1, 0, -0.6715], [0, -1, 0, 0.6765], [0, 0, -1, -1.7]], 'blackout'], ['paint', [[1, 0, 0, -0.607], [-1, 0, 0, 0.611], [0, 1, 0, -0.676], [0, -1, 0, 0.792], [0, 0, -1, -1.7]], 'blackout'],
      ['paint', [[0, -1, 0, 0.36], [-1, 0, 0, 0.62], [0, 0, -1, -1.8]], 'plastic'], ['paint', [[-1, 0, 0, 0.16], [0, -1, 0, 1.421], [0, 1, 0, -1.409], [0, 0, -1, -1.62]], 'tail2'],
      ['paint', [[1, 0, 0, -0.7], [0, 1, 0, -0.545], [0, -1, 0, 0.551], [0, 0, 1, 0.93], [0, 0, -1, 0.79]], 'blackout'], ['paint', [[1, 0, 0, -0.7], [0, 1, 0, -0.592], [0, -1, 0, 0.596], [0, 0, 1, 0.93], [0, 0, -1, 0.79]], 'blackout'],
    ],
    piece(m, c, node) {
      if (/^roata/.test(m)) return /43/.test(m) ? null : ['wheel', /44/.test(m) ? 'rim' : 'emblem']; const side = Math.abs(c.lo[0] + c.hi[0]) / 2, k = m.replace('w260_', '');
      if (/^m[78]$/.test(k)) return null; if (k === 'm10') return c.hi[2] < -1.9 || c.lo[0] > -0.08 && c.hi[0] < 0.08 ? null : ['body', c.n === 12 && (c.hi[1] > 0.69 || c.hi[1] < 0.64) ? 'stitch' : 'piano']; // GTI: dungile roșii din grilă
      if (/^m3[146]$/.test(k) && c.hi[1] < 0.5) return null; if (k === 'm9') return ['body', 'plastic']; return JETTA(m, c, node, k, side);
    },
    simplify: { rim: 0.5, lamphi: 0.4 }, err: { rim: 0.01, lamphi: 0.01 },
  },
  a159: { // ușile, plafonul, geamurile și aripile vin din Jetta, aduse la cotele Alfei; botul, farurile, scudetto, spatele și jantele sunt din ALFA
    map: ([x, y, z]) => [x * 0.01043, y < 90 ? y * 0.01 + 0.02 : 0.92 + (y - 90) * 0.00931, z * 0.010473], wheel: [0.795, 0.325, 1.35], orient: /w260/, skin: /_body$/, tire: [0.325, 0.231, 0.112], spokes: [0.23, 15, 0, 0.08], lining: true, liningBox: { x: 0.79, y: 0.96, z: [-1.8, 0.95] },
    door: { x: 0.45, out: 0.83, belt: 0.92, frame: [[0.883, 0.92], [0.828, 0.991], [0.678, 1.104], [0.489, 1.207], [0.339, 1.279], [0.14, 1.336], [-0.1, 1.359], [-0.353, 1.367], [-0.263, 0.92]], panel: [[0.866, 0.347], [0.878, 0.495], [0.883, 0.693], [0.878, 0.842], [0.883, 0.92], [-0.263, 0.92], [-0.245, 0.792], [-0.234, 0.644], [-0.237, 0.466], [-0.245, 0.347]] },
    clip: [[[0, 0, 1, -1.72]], [[0, 0, -1, -1.98]]], ...ALFA, weld: [1.72, -1.98], pipes: [[0.54, 0.315, -2.25, 0.042]],
    cuts: [
      ['paint', [[0, 0, 1, -1.9], ...poly(ALFA.shield)], 'blackout'], ['blackout', [[0, 0, 1, -2.2], [-1, 0, 0, 0.15], [0, 1, 0, -0.688], [0, -1, 0, 0.73]], 'chrome'],
      ['paint', [[0, 0, 1, -1.8], ...poly(ALFA.eye)], null], ['paint', [[0, 0, 1, -1.8], ...poly(ALFA.mouth)], null],
      ['paint', [[1, 0, 0, -0.785], [0, 0, 1, -1.72], [0, 1, 0, -0.699], [0, -1, 0, 0.703]], 'blackout'], ['paint', [[0, 1, 0, -0.75], [0, 0, 1, -1.72], [1, 0, 0.22, -1.1], [-1, 0, -0.22, 1.103]], 'blackout'], ['paint', [[0, 0, 1, -1.8], [0, -1, 0, 0.246]], 'plastic'],
      ['paint', [[0, 0, -1, -2.03], ...poly([[0.29, 0.872], [0.3, 0.893], [0.4, 0.938], [0.55, 0.963], [0.7, 0.973], [0.83, 0.973], [0.83, 0.866], [0.31, 0.866]])], 'blackout'], ['blackout', [[0, 0, -1, -2.034], ...poly([[0.3, 0.874], [0.308, 0.891], [0.403, 0.933], [0.55, 0.958], [0.7, 0.968], [0.83, 0.968], [0.83, 0.871], [0.312, 0.871]])], 'tail'],
      ...[[0.752, 0.92, 0.043, 'tail'], [0.655, 0.919, 0.043, 'led'], [0.512, 0.913, 0.038, 'led'], [0.42, 0.903, 0.028, 'tailw']].flatMap(([x, y, r, m]) => [['tail', disc(x, y, r), 'lamphi'], ['lamphi', [[0, 0, -1, -2], ...disc(x, y, r - 0.0045)], m]]), ['tail', [[0, 0, -1, -2.0], [1, 0, 0, -0.583], [-1, 0, 0, 0.587]], 'blackout'],
      ['paint', [[0, 0, -1, -2.2], ...rbox(0.52, 0.665, 0.588, 0.61, 0.004)], 'tail'],
      ['paint', [[0, 0, -1, -2.0], [0, 1, 0, -0.715], [0, -1, 0, 0.72]], 'blackout'], ['paint', [[0, 0, -1, -2.0], [1, -0.72, 0, 0.0454], [-1, 0.72, 0, -0.0404], [0, 1, 0, -0.72], [0, -1, 0, 0.87]], 'blackout'], ['paint', [[0, 0, -1, -2.0], [0, -1, 0, 0.36], [-1, 0, 0, 0.66]], 'plastic'],
    ],
    piece(m, c, node) { const side = Math.abs(c.lo[0] + c.hi[0]) / 2, k = m.replace('w260_', ''); return /^m([78]|10)$/.test(k) ? null : k === 'm9' ? ['body', 'plastic'] : JETTA(m, c, node, k, side); }, // geamurile Alfei au rama neagră
    simplify: { rim: 0.5 }, err: { rim: 0.002 },
  },
  passat: { // caroseria e a unui Jetta din aceeași generație (aceeași platformă), întinsă la cotele Passatului B6
    map: ([x, y, z]) => [x * 0.0103, y * 0.0101 + 0.02, z * 0.0105], warp: ([x, y, z]) => [x, y - 0.055 * smooth(0.5, 0.76, Math.abs(x)) * smooth(0.62, 0.79, y) * smooth(1.1, 1.72, z), z] /* aripa Passatului coboară mai mult spre far */, wheel: [0.775, 0.324, 1.3545], orient: /w260/, skin: /_body$/, tire: [0.324, 0.23, 0.112], spokes: [0.229, 16, 0, 0.08], lining: true, liningBox: { x: 0.77, y: 0.97, z: [-1.8, 0.95] },
    door: { x: 0.45, out: 0.8, belt: 0.93, frame: [[0.885, 0.93], [0.83, 1.004], [0.68, 1.12], [0.49, 1.228], [0.34, 1.302], [0.14, 1.362], [-0.1, 1.39], [-0.354, 1.4], [-0.264, 0.93]], panel: [[0.868, 0.35], [0.88, 0.5], [0.885, 0.7], [0.88, 0.85], [0.885, 0.93], [-0.264, 0.93], [-0.246, 0.8], [-0.234, 0.65], [-0.237, 0.47], [-0.246, 0.35]] },
    scale: 12500, ...PASSAT, tubes: [...PASSAT.tubes, ...vw(1.005, 0.056, (y) => -2.44 + (y - 1.005) * 0.29)], pipes: [[0.5, 0.272, -2.36, 0.03, 1], [0.575, 0.272, -2.34, 0.03, 1]], cuts: [...PASSAT.cuts, ['tail', disc(0.643, 0.905, 0.064), 'led'], ['led', disc(0.643, 0.905, 0.046), 'tail'], ['tail', disc(0.467, 0.905, 0.05), 'tailw'], ['tail', disc(0.467, 0.905, 0.064), 'led']],
    panels: [...PASSAT.panels, { m: 'paint', rows: skirt([[0, 0.533, -2.518], [0.156, 0.533, -2.514], [0.309, 0.532, -2.503], [0.417, 0.532, -2.485], [0.525, 0.531, -2.455], [0.608, 0.523, -2.424], [0.666, 0.482, -2.386], [0.714, 0.478, -2.34], [0.775, 0.466, -2.19], [0.824, 0.446, -1.962], [0.852, 0.42, -1.757]], [[0.012, (y) => y + 0.02], [0.003, (y) => y - 0.004], [0.006, (y) => y * 0.8 + 0.055], [0.022, (y) => y * 0.5 + 0.13], [0.06, (y) => y * 0.2 + 0.21], [0.12, () => 0.262], [0.25, () => 0.262]]) }],
    piece(m, c, node) {
      const side = Math.abs(c.lo[0] + c.hi[0]) / 2;
      const k = m.replace('w260_', ''); return k === 'm10' && (c.hi[2] < -2 || c.lo[0] > -0.08 && c.hi[0] < 0.08) ? null : JETTA(m, c, node, k, side);
    },
    simplify: { paint: 0.95, rim: 0.5, lamphi: 0.4 }, err: { rim: 0.01, lamphi: 0.01 },
  },
  e92: { // partea stângă e lovită în model, așa că e oglindită cea dreaptă; kitul lat e scos, la fel aripa și siguranțele de la capotă, iar partea de jos e ridicată la înălțime de stradă
    map: ([x, y, z]) => [x, (y < 0.22 ? 0.22 - (0.22 - y) * 0.5 : y) + 0.03, z], wheel: [0.76, 0.334, 1.3685], extra: [['wheel.glb', ([x, y, z]) => [0.76 + x * 0.27, 0.334 + y * 0.4024, 1.3685 + z * 0.4024], 'roata'], ['e90.glb', ([x, y, z]) => [z - 1.025, y - 0.03, 2.196 - x], 'e90 ']], mirror: true, lining: true, liningBox: { x: 0.74, y: 0.93, z: [-1.75, 0.95] }, loose: true,
    // aripile late ale kitului, trase înapoi la lățimea de serie
    warp: ([x, y, z]) => { const d = curve([[-2.3, 0], [-1.9, 0.035], [-1.7, 0.062], [-1.5, 0.077], [-1.3, 0.077], [-1.1, 0.06], [-0.98, 0.045], [-0.9, 0.018], [-0.7, 0], [0.7, 0], [0.95, 0.012], [1.3, 0.028], [1.65, 0.035], [1.9, 0.01], [2.05, 0]], z) * smooth(0.55, 0.8, Math.abs(x)) * (1 - smooth(0.8, 1, y)) * (z < 0 ? 1.55 - 0.55 * smooth(0.66, 0.8, y) : 1); return [x - Math.sign(x) * d, y, z]; },
    door: { x: 0.45, out: 0.78, belt: 0.862, frame: [[0.654, 0.862], [0.55, 0.945], [0.31, 1.115], [0.006, 1.25], [-0.19, 1.28], [-0.43, 1.292], [-0.672, 1.288], [-0.594, 0.862]], panel: [[0.729, 0.25], [0.745, 0.59], [0.729, 0.686], [0.702, 0.742], [0.654, 0.862], [-0.594, 0.862], [-0.619, 0.782], [-0.598, 0.654], [-0.53, 0.446], [-0.494, 0.358], [-0.406, 0.312]] },
    ...E92,
    piece(m, c, node) {
      if (/^e90/.test(m)) return c.lo[0] > 0.7 && c.lo[1] > 0.88 && c.lo[2] > 0.38 && c.hi[2] < 0.7 || c.hi[0] < -0.7 && c.lo[1] > 0.88 && c.lo[2] > 0.38 && c.hi[2] < 0.7 ? ['body', { 'e90 body_color': 'paint', 'e90 black_matt': 'plastic', 'e90 chrome': 'side_mirror' }[m]] : null; // oglinzile de serie, de la E90
      if (m === 'roata') return ['wheel', node === 'rim' ? 'rim' : 'tire']; const side = Math.abs(c.lo[0] + c.hi[0]) / 2;
      if (m === 'mirror' || m === 'carbon' && c.lo[2] > 0.4 && c.hi[2] < 0.6 || m === 'carbon' && c.lo[1] > 0.86 && c.hi[2] < -1.8 || m === 'recess' || m === 'chrome' && (side > 0.75 && c.hi[1] < 0.35 || c.lo[1] > 0.72)) return null;
      if (m === 'carbon' && side > 0.75 && c.lo[2] > -0.8 && c.hi[2] < 0 && c.lo[1] > 0.7) return ['body', 'gloss2']; // mânerele
      return ['body', { body: 'paint', trim: 'plastic', carbon: 'piano', glass: 'windows', mirror: 'side_mirror', mesh: 'plastic', chrome: 'chrome', lenscover: 'lens', lamphousing: 'lamphi', headled: 'lamp', tailled: 'tail2', redcover: 'tail' }[m]];
    },
    simplify: { paint: 0.65, rim: 0.3, tire: 0.6, piano: 0.4, chrome: 0.4, lamphi: 0.5, lens: 0.5, lamp: 0.5, plastic: 0.5 }, err: { rim: 0.01, chrome: 0.0005, lamphi: 0.002, lamp: 0.002 },
  },
  // „BMW 3 Series (F30) 2011-2018” de szymonpasterczyk (Merc_TV), CC BY 4.0, din varianta pregătită pentru web în BMW_3D_landing. Are ușile separate.
  f30: {
    map: ([x, y, z]) => [-z, y - 0.0148, x], wheel: [0, -0.0148, 0], tire: [0.34, 0.243, 0.112], lining: true, loose: true,
    ...F30,
    // farurile și stopurile de dinainte de facelift: inele rotunde, sticlă roșie netedă cu dungi de LED și lumina de mers înapoi pe capotă
    tori: [['lamp', 0.565, 0.662, 1.935, 0.045, 0.0055], ['lamp', 0.697, 0.678, 1.9, 0.049, 0.0055]],
    cuts: [...F30.cuts, ['tail', [[-1, 0, 0, 0.555], [1, 0, 0, -0.375], [0, 1, 0, -0.885], [0, -1, 0, 0.927]], 'tailw'], ['tail', [[0, 1, 0, -0.852], [0, -1, 0, 0.866], [-1, 0, 0, 0.765]], 'led'], ['tail', [[0, 1, 0, -0.822], [0, -1, 0, 0.836], [-1, 0, 0, 0.765]], 'led'], ['tail', [[1, 0, 0, -0.6], [0, 1, 0, -0.905], [0, -1, 0, 0.919], [-1, 0, 0, 0.765]], 'led']],
    piece(m, c, node) {
      if (node === 'wheel') return ['wheel', m === 'black' ? 'plastic' : m];
      const g = node === 'doorFL' ? 'door' : 'body'; if (/interior|headliner|blade|tailLed/.test(m) || m === 'tailDark' && c.n > 60 || m === 'reflector' && c.hi[1] < 0.5 || m === 'drl' && c.hi[1] < 0.735 || m === 'metal' && c.hi[1] < 0.8 || m === 'gloss' && (node === 'trunk' || node === 'body' && c.lo[2] > 1.5)) return null; // fără lamele și eleronul M Performance: e Sport Line de serie
      if (m === 'paint' && c.lo[2] > 1.85 && c.hi[2] < 2.02 && c.hi[0] - c.lo[0] > 0.6 && c.hi[1] < 0.75) return ['body', 'blackout']; // panoul din spatele grilelor
      if (m === 'chrome' && c.hi[1] > 0.7 && Math.abs(c.lo[0]) < 0.06 && c.hi[0] < 0.06) return null; // emblemele se desenează în joc
      if (m === 'under') return ['body', 'blackout'];
      return [g, { paint: 'paint', trim: 'piano', satin: 'plastic', metal: 'plastic', glassRoof: 'windows', black: 'plastic', chrome: 'chrome', glassClear: 'lens', fog: 'lens', gloss: c.hi[1] > 0.9 ? 'paint' : 'plastic', headInner: 'lamphi', drl: 'lamp', blade: 'plastic', reflector: 'tail', tailLens: 'tail', tailDark: 'tail', glass: 'windows', mirror: 'side_mirror' }[m] || 'plastic'];
    },
    simplify: { paint: 0.17, plastic: 0.3, piano: 0.4, chrome: 0.6, tail: 0.4, tailback: 0.05, tailglass: 0.2, lamphi: 0.5, lens: 0.5, headliner: 0.12, gloss2: 0.3, rim: 0.3, disc: 0.3, blackout: 0.4 }, err: { paint: 0.004, piano: 0.004, tail: 0.002, tailback: 0.03, plastic: 0.0025, rim: 0.01, headliner: 0.02, chrome: 0.0008 },
  },
});

/* ---------- citirea modelului ---------- */
const car = CARS[id]; if (!car) throw new Error('mașină necunoscută: ' + id); const SCALE = car.scale ?? 13000; // o mașină mai lungă de 2,5 m într-un capăt cere un pas mai mare
await MeshoptDecoder.ready; await MeshoptSimplifier.ready; fs.mkdirSync(OUT, { recursive: true });
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(src);
const TEX = new Set(Object.keys(car.tex || {})), bins = new Map(); // „grup material” -> { P, N, U, T }
const bin = (g, m) => { const k = g + ' ' + m; if (!bins.has(k)) bins.set(k, { g, m, P: [], N: [], U: [], T: [] }); return bins.get(k); };

function pieces(P, T) { // triunghiuri legate între ele
  const ids = new Map(), w = new Int32Array(P.length / 3); for (let i = 0; i < w.length; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; if (!ids.has(k)) ids.set(k, ids.size); w[i] = ids.get(k); }
  const up = Int32Array.from({ length: ids.size }, (_, i) => i), find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < T.length; i += 3) { const a = find(w[T[i]]); up[find(w[T[i + 1]])] = a; up[find(w[T[i + 2]])] = a; }
  const out = new Map(); for (let i = 0; i < T.length; i += 3) { const r = find(w[T[i]]); let c = out.get(r); if (!c) out.set(r, c = { T: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); for (let j = 0; j < 3; j++) { const v = T[i + j]; c.T.push(v); for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], P[v * 3 + k]); c.hi[k] = Math.max(c.hi[k], P[v * 3 + k]); } } }
  return [...out.values()];
}

/** Unele modele au triunghiuri întoarse pe dos: le întoarce la fel pe toate vecinele, apoi alege partea din afară a piesei. */
function orient(P, T) {
  const ids = new Map(), w = (v) => { const k = `${Math.round(P[v * 3] * 5e3)},${Math.round(P[v * 3 + 1] * 5e3)},${Math.round(P[v * 3 + 2] * 5e3)}`; if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }, W = T.map(w), E = new Map();
  for (let i = 0; i < T.length; i += 3) for (let j = 0; j < 3; j++) { const a = W[i + j], b = W[i + (j + 1) % 3], k = a < b ? a + '_' + b : b + '_' + a; if (!E.has(k)) E.set(k, []); E.get(k).push([i, a < b]); }
  const seen = new Uint8Array(T.length / 3), flip = new Uint8Array(T.length / 3), at = (i) => [P[T[i] * 3], P[T[i] * 3 + 1], P[T[i] * 3 + 2]];
  for (let s = 0; s < T.length; s += 3) {
    if (seen[s / 3]) continue; const list = [s]; seen[s / 3] = 1; let open = 0;
    for (let q = 0; q < list.length; q++) { const i = list[q]; for (let j = 0; j < 3; j++) { const a = W[i + j], b = W[i + (j + 1) % 3], e = E.get(a < b ? a + '_' + b : b + '_' + a); if (e.length !== 2) { open++; continue; } const [n, d] = e[0][0] === i ? e[1] : e[0]; if (n === i || seen[n / 3]) continue; seen[n / 3] = 1; flip[n / 3] = flip[i / 3] ^ (d === (a < b) ? 1 : 0); list.push(n); } }
    let vol = 0, out = 0; for (const i of list) { const a = at(i), b = at(i + 1), c = at(i + 2), e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], g = flip[i / 3] ? -1 : 1, m = a.map((v, k) => (v + b[k] + c[k]) / 3), z = Math.max(-1.3, Math.min(1.3, m[2])); vol += g * (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]); out += g * (m[0] * n[0] + (m[1] - 0.6) * n[1] + (m[2] - z) * n[2]); }
    const inside = open === 0 ? vol < 0 : out < 0; for (const i of list) if (flip[i / 3] ^ inside) [T[i + 1], T[i + 2]] = [T[i + 2], T[i + 1]];
  }
  return T;
}

/** Normale pentru modelele care nu le au: netede peste muchiile sub 40°, tăiate la cele mai ascuțite. */
function normals(P, U, T) {
  const F = [], near = new Map(), key = (v) => `${Math.round(P[v * 3] * 2e4)},${Math.round(P[v * 3 + 1] * 2e4)},${Math.round(P[v * 3 + 2] * 2e4)}`;
  for (let i = 0; i < T.length; i += 3) {
    const [a, b, c] = [T[i], T[i + 1], T[i + 2]].map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]), d = b.map((v, k) => v - a[k]), e = c.map((v, k) => v - a[k]), n = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], l = Math.hypot(...n) || 1e-12;
    F.push({ n, u: n.map((v) => v / l) }); for (let j = 0; j < 3; j++) { const k = key(T[i + j]); if (!near.has(k)) near.set(k, []); near.get(k).push(i / 3); }
  }
  const p = [], n = [], u = []; T.forEach((v, i) => { const f = F[Math.floor(i / 3)], s = [0, 0, 0]; for (const q of near.get(key(v))) if (F[q].u[0] * f.u[0] + F[q].u[1] * f.u[1] + F[q].u[2] * f.u[2] > 0.766) for (let k = 0; k < 3; k++) s[k] += F[q].n[k]; const l = Math.hypot(...s) || 1; for (let k = 0; k < 3; k++) { p.push(P[v * 3 + k]); n.push(s[k] / l); } u.push(U[v * 2], U[v * 2 + 1]); });
  return [p, n, u, T.map((_, i) => i)];
}

/** Păstrează doar partea dreaptă (x < 0) și o pune oglindită și în stânga. */
function twin(P, N, U, T) {
  const p = [], n = [], u = [], t = [], get = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2], N[v * 3], N[v * 3 + 1], N[v * 3 + 2], U[v * 2], U[v * 2 + 1]], same = new Map();
  const put = (v, s) => { const k = s + ',' + v.map((x) => Math.round(x * 1e5)).join(); if (!same.has(k)) { same.set(k, p.length / 3); p.push(v[0] * s, v[1], v[2]); n.push(v[3] * s, v[4], v[5]); u.push(v[6], v[7]); } return same.get(k); };
  for (let i = 0; i < T.length; i += 3) {
    const q = [T[i], T[i + 1], T[i + 2]].map(get), o = []; q.forEach((a, j) => { const b = q[(j + 1) % 3]; if (a[0] <= 0) o.push(a); if (a[0] <= 0 !== b[0] <= 0) { const k = a[0] / (a[0] - b[0]); o.push(a.map((x, m) => m ? x + (b[m] - x) * k : 0)); } });
    for (let j = 1; j + 1 < o.length; j++) { t.push(put(o[0], 1), put(o[j], 1), put(o[j + 1], 1)); t.push(put(o[0], -1), put(o[j + 1], -1), put(o[j], -1)); }
  }
  return [p, n, u, t];
}

/** Tabla dublată (aceeași față, încă o dată, întoarsă spre interior): rămâne doar cea dinspre afară. */
function skin(P, N, T) {
  const n = T.length / 3, mid = (A, t) => [0, 1, 2].map((k) => (A[T[t * 3] * 3 + k] + A[T[t * 3 + 1] * 3 + k] + A[T[t * 3 + 2] * 3 + k]) / 3), C = [], Q = [], H = new Map(), cell = (c, d = [0, 0, 0]) => c.map((v, k) => Math.round(v / 0.008) + d[k]).join(), O = [];
  for (let t = 0; t < n; t++) { C.push(mid(P, t)); Q.push(mid(N, t)); const k = cell(C[t]); (H.get(k) ?? H.set(k, []).get(k)).push(t); }
  for (let t = 0; t < n; t++) {
    const c = C[t], q = Q[t], mirror = Math.abs(c[0]) > 0.86 && c[1] > 0.93 && c[2] > 0.4, o = mirror ? [Math.sign(c[0]) * 0.95, 1.03, 0.68] : [0, 0.65, Math.max(-1.4, Math.min(1.2, c[2]))]; let two = false;
    if (q.reduce((s, v, k) => s + v * (c[k] - o[k]), 0) < 0) for (let x = -1; x < 2 && !two; x++) for (let y = -1; y < 2 && !two; y++) for (let z = -1; z < 2 && !two; z++) two = (H.get(cell(c, [x, y, z])) || []).some((j) => j !== t && Q[j][0] * q[0] + Q[j][1] * q[1] + Q[j][2] * q[2] < -0.5 && Math.hypot(C[j][0] - c[0], C[j][1] - c[1], C[j][2] - c[2]) < 0.0045);
    if (!two) O.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]);
  }
  return O;
}

const nodes = doc.getRoot().listNodes().map((n) => [n, car.map]); // `extra`: piese din alte fișiere, [numele fișierului de lângă primul, map, eticheta pusă în fața materialului]
for (const [file, map, tag] of car.extra || []) { const more = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(path.join(path.dirname(src), file)); for (const n of more.getRoot().listNodes()) nodes.push([n, map, tag]); }
for (const [node, map3, tag = ''] of nodes) {
  const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix();
  const at = (e) => map3([0, 1, 2].map((k) => M[k] * e[0] + M[4 + k] * e[1] + M[8 + k] * e[2] + M[12 + k])), O = at([0, 0, 0]), B = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => at(e).map((v, k) => v - O[k]));
  const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], C = [X(B[1], B[2]), X(B[2], B[0]), X(B[0], B[1])], det = B[0].reduce((s, v, k) => s + v * C[0][k], 0), flip = det < 0;
  for (const p of mesh.listPrimitives()) {
    const a = p.getAttribute('POSITION'), b = p.getAttribute('NORMAL') ?? null, u = p.getAttribute('TEXCOORD_0'), n = a.getCount(), P = new Float64Array(n * 3), N = new Float64Array(n * 3), U = new Float64Array(n * 2), e = [], mat = tag + (p.getMaterial()?.getName() || '');
    for (let i = 0; i < n; i++) {
      a.getElement(i, e); P.set(at(e), i * 3); if (b) b.getElement(i, e); const q = [0, 1, 2].map((k) => (C[0][k] * e[0] + C[1][k] * e[1] + C[2][k] * e[2]) * (flip ? -1 : 1)), l = Math.hypot(...q) || 1; N.set(q.map((v) => v / l), i * 3);
      if (u) { u.getElement(i, e); U[i * 2] = e[0]; U[i * 2 + 1] = 1 - e[1]; }
    }
    const T = p.getIndices() ? Array.from(p.getIndices().getArray()) : Array.from({ length: n }, (_, i) => i); if (flip) for (let i = 0; i < T.length; i += 3) [T[i + 1], T[i + 2]] = [T[i + 2], T[i + 1]];
    const turn = car.orient === true || car.orient?.test(mat); if (turn && b) { // normalele urmează fața întoarsă corect
      orient(P, T); const F = new Float64Array(n * 3); for (let i = 0; i < T.length; i += 3) { const v = (j, k) => P[T[i + j] * 3 + k], e = [0, 1, 2].map((k) => v(1, k) - v(0, k)), f = [0, 1, 2].map((k) => v(2, k) - v(0, k)), q = X(e, f); for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) F[T[i + j] * 3 + k] += q[k]; }
      for (let i = 0; i < n; i++) if (F[i * 3] * N[i * 3] + F[i * 3 + 1] * N[i * 3 + 1] + F[i * 3 + 2] * N[i * 3 + 2] < 0) for (let k = 0; k < 3; k++) N[i * 3 + k] *= -1;
    }
    let [P2, N2, U2, T2] = b ? [P, N, U, T] : normals(P, U, turn === false ? T : orient(P, T));
    const vtx = (v) => [P2[v * 3], P2[v * 3 + 1], P2[v * 3 + 2]]; let T3 = car.drop ? T2.reduce((o, v, i) => { if (i % 3 === 2 && !car.drop(mat, vtx(T2[i - 2]), vtx(T2[i - 1]), vtx(v))) o.push(T2[i - 2], T2[i - 1], v); return o; }, []) : T2;
    if (car.mirror && !tag) [P2, N2, U2, T3] = twin(P2, N2, U2, T3);
    if (car.skin?.test(mat)) T3 = skin(P2, N2, T3);
    for (const c of pieces(P2, T3)) {
      c.n = c.T.length / 3; const r = car.piece(mat, c, node.getName(), mesh.getName()); if (!r) continue;
      const o = bin(r[0], r[1]), base = r[0] === 'wheel' || r[0] === 'caliper' ? car.wheel : [0, 0, 0], map = new Map();
      for (const v of c.T) { if (!map.has(v)) { map.set(v, o.P.length / 3); for (let k = 0; k < 3; k++) { o.P.push(P2[v * 3 + k] * (k ? 1 : r[2] || 1) - base[k]); o.N.push(N2[v * 3 + k]); } o.U.push(U2[v * 2], U2[v * 2 + 1]); } o.T.push(map.get(v)); }
    }
  }
}

if (car.tire) { // anvelopă rotunjită, pentru modelele care o desenează în cod: [raza, raza jantei, jumătate din lățime]
  const [R, r, w] = car.tire, o = bin('wheel', 'tire'), L = [[w * 0.86, r - 0.006], [w * 0.97, r + 0.008], [w * 1.06, (R + r) / 2], [w * 0.99, R - 0.018], [w * 0.88, R - 0.005], [w * 0.6, R], [w * 0.3, R + 0.0005], [0, R + 0.0005]], line = [...L, ...L.slice(0, -1).reverse().map(([x, y]) => [-x, y])], n = 56;
  for (let i = 0; i <= n; i++) line.forEach(([x, y], j) => { const a = i / n * 2 * Math.PI, p = line[Math.max(0, j - 1)], q = line[Math.min(line.length - 1, j + 1)], d = [p[1] - q[1], q[0] - p[0]].map((v) => -v), l = Math.hypot(...d); o.P.push(x, y * Math.cos(a), y * Math.sin(a)); o.N.push(d[0] / l, d[1] / l * Math.cos(a), d[1] / l * Math.sin(a)); o.U.push(0, 0); });
  for (let i = 0; i < n; i++) for (let j = 0; j < line.length - 1; j++) { const a = i * line.length + j, b = a + line.length; o.T.push(a, a + 1, b, a + 1, b + 1, b); }
}

for (const [y, z, tilt, r] of car.rings || []) { // cele patru inele Audi: [y, z, înclinare, raza]
  const o = bin('body', 'chrome'), n = 28, k = 8, t = r * 0.13, back = z < 0 ? -1 : 1, C = Math.cos(tilt), S = Math.sin(tilt);
  for (let q = -1.5; q < 2; q++) for (let b = o.P.length / 3, i = 0; i <= n; i++) for (let j = 0; j <= k; j++) {
    const a = i / n * 2 * Math.PI, c = j / k * 2 * Math.PI, R = r + t * Math.cos(c), turn = (y, z) => [y * C - z * S, y * S + z * C], p = turn(R * Math.sin(a), t * Math.sin(c)), m = turn(Math.cos(c) * Math.sin(a), Math.sin(c));
    o.P.push(R * Math.cos(a) * back + q * r * 1.55, y + p[0], z + p[1] * back); o.N.push(Math.cos(c) * Math.cos(a) * back, m[0], m[1] * back); o.U.push(0, 0);
    if (i < n && j < k) { const v = b + i * (k + 1) + j, w = v + k + 1; o.T.push(v, w, v + 1, w, w + 1, v + 1); }
  }
}

if (car.dense) { // îndesește tabla unde warp face muchii: [latura cea mai lungă, (x, y, z) => e în zonă]; o latură se împarte la fel de ambele părți, deci nu rămân crăpături
  const [L, inside] = car.dense, o = bins.get('body paint');
  for (let pass = 0; pass < 6; pass++) {
    const T = o.T, mids = new Map(); let done = true; o.T = [];
    const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (mids.has(k)) return mids.get(k); const m = [0, 1, 2].map((j) => (o.P[a * 3 + j] + o.P[b * 3 + j]) / 2); let v = -1;
      if (inside(...m) && Math.hypot(...[0, 1, 2].map((j) => o.P[a * 3 + j] - o.P[b * 3 + j])) > L) { v = o.P.length / 3; const n = [0, 1, 2].map((j) => o.N[a * 3 + j] + o.N[b * 3 + j]), l = Math.hypot(...n) || 1; o.P.push(...m); o.N.push(...n.map((q) => q / l)); o.U.push((o.U[a * 2] + o.U[b * 2]) / 2, (o.U[a * 2 + 1] + o.U[b * 2 + 1]) / 2); done = false; } mids.set(k, v); return v; };
    for (let i = 0; i < T.length; i += 3) {
      let t = [T[i], T[i + 1], T[i + 2]], m = [mid(t[0], t[1]), mid(t[1], t[2]), mid(t[2], t[0])]; const k = m.filter((v) => v >= 0).length;
      if (!k) { o.T.push(...t); continue; } if (k === 3) { o.T.push(t[0], m[0], m[2], m[0], t[1], m[1], m[2], m[1], t[2], ...m); continue; }
      while (k === 1 ? m[0] < 0 : m[2] >= 0) { t = [t[1], t[2], t[0]]; m = [m[1], m[2], m[0]]; } // adu latura împărțită (sau cea întreagă) la locul ei
      if (k === 1) o.T.push(t[0], m[0], t[2], m[0], t[1], t[2]); else o.T.push(m[0], t[1], m[1], t[0], m[0], m[1], t[0], m[1], t[2]);
    }
    if (done) break;
  }
}
if (car.warp) for (const o of bins.values()) if (o.g !== 'wheel') for (let i = 0; i < o.P.length; i += 3) { // îndoaie tabla cu warp([x, y, z]) și înclină normalele odată cu ea
  const p = o.P.slice(i, i + 3), q = car.warp(p); if (Math.hypot(...q.map((v, k) => v - p[k])) < 1e-6) continue;
  const e = 1e-4, [a, b, c] = [0, 1, 2].map((k) => car.warp(p.map((v, j) => v + (j === k ? e : 0))).map((v, j) => (v - q[j]) / e)), x = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], C = [x(b, c), x(c, a), x(a, b)], N = o.N.slice(i, i + 3), n = [0, 1, 2].map((k) => C[0][k] * N[0] + C[1][k] * N[1] + C[2][k] * N[2]), l = Math.hypot(...n) || 1;
  q.forEach((v, k) => { o.P[i + k] = v; o.N[i + k] = n[k] / l; });
}
for (const planes of car.clip || []) for (const o of bins.values()) if (o.g === 'body' && !car.keep?.includes(o.m)) { // taie și aruncă tot ce e între plane, ca locul să fie refăcut din panels
  const T = o.T, v8 = (i) => [o.P[i * 3], o.P[i * 3 + 1], o.P[i * 3 + 2], o.N[i * 3], o.N[i * 3 + 1], o.N[i * 3 + 2], o.U[i * 2], o.U[i * 2 + 1]]; o.T = [];
  for (let i = 0; i < T.length; i += 3) {
    let q = [v8(T[i]), v8(T[i + 1]), v8(T[i + 2])]; const out = [];
    for (const [a, b, c, e] of planes) { const f = (v) => a * Math.abs(v[0]) + b * v[1] + c * v[2] + e, A = [], B = []; q.forEach((u, j) => { const w = q[(j + 1) % q.length], fu = f(u), fw = f(w); (fu >= 0 ? A : B).push(u); if (fu >= 0 !== fw >= 0) { const g = u.map((x, k) => x + (w[k] - x) * fu / (fu - fw)); A.push(g); B.push(g); } }); if (B.length > 2) out.push(B); q = A; if (q.length < 3) break; }
    if (q.length < 3) o.T.push(T[i], T[i + 1], T[i + 2]); else for (const r of out) for (let j = 1; j + 1 < r.length; j++) for (const v of [r[0], r[j], r[j + 1]]) { o.T.push(o.P.length / 3); o.P.push(...v.slice(0, 3)); o.N.push(...v.slice(3, 6)); o.U.push(v[6], v[7]); }
  }
}
const seam = (car.weld || []).map((z) => { const o = bins.get('body paint'), L = []; for (let i = 0; i < o.P.length; i += 3) if (Math.abs(o.P[i + 2] - z) < 0.003) L.push([...o.P.slice(i, i + 3), ...o.N.slice(i, i + 3)]); return [z, L, o.P.length]; }); // vârfurile rămase pe tăietură
for (const { m, rows, g = 'body', sub = 3, flip } of car.panels || []) for (const s of [1, -1]) { // suprafețe făcute de mână: rânduri de puncte pe jumătatea stângă, netezite și oglindite
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), fine = (L) => { const O = []; for (let i = 0; i + 1 < L.length; i++) for (let j = 0; j < sub; j++) O.push(L[i].map((_, k) => { const a = L[i][k], b = L[i + 1][k], p = L[i - 1]?.[k] ?? 2 * a - b, q = L[i + 2]?.[k] ?? 2 * b - a; return cr(p, a, b, q, j / sub); })); O.push(L.at(-1)); return O; };
  const R = rows.map(fine), G = R[0].map((_, j) => fine(R.map((r) => r[j]))), o = bin(g, m), b = o.P.length / 3, nu = G.length, nv = G[0].length; // G[pe lateral][pe înălțime]
  const at = (i, j) => G[Math.min(nu - 1, Math.max(0, i))][Math.min(nv - 1, Math.max(0, j))];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const p = at(i, j), cross = (i) => { const u = at(i + 1, j).map((v, k) => v - at(i - 1, j)[k]), w = at(i, j + 1).map((v, k) => v - at(i, j - 1)[k]); if (p[0] < 1e-4) { u[1] = u[2] = 0; } return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
    let n = cross(i); if (i && Math.hypot(...n) < 1e-7) n = cross(i - 1); /* coloanele adunate într-un punct iau direcția vecinei */ const l = Math.hypot(...n) * (flip ? -1 : 1) || 1; n = n.map((v) => v / l);
    o.P.push(p[0] * s, p[1], p[2]); o.N.push(n[0] * s, n[1], n[2]); o.U.push(0, 0);
    if (i + 1 < nu && j + 1 < nv) { const v = b + i * nv + j, q = v + nv; o.T.push(...(s > 0 !== !!flip ? [v, q, v + 1, q, q + 1, v + 1] : [v, v + 1, q, q, v + 1, q + 1])); }
  }
}
for (const [z, L, from] of seam) { // panourile noi iau normala caroseriei la îmbinare, ca lumina să treacă fără prag
  const { P, N } = bins.get('body paint'); for (let i = from; i < P.length; i += 3) if (Math.abs(P[i + 2] - z) < 0.006) { let best = 0.03; for (const q of L) { const d = Math.hypot(P[i] - q[0], P[i + 1] - q[1], P[i + 2] - q[2]); if (d < best && N[i] * q[3] + N[i + 1] * q[4] + N[i + 2] * q[5] > 0.5) { best = d; N[i] = q[3]; N[i + 1] = q[4]; N[i + 2] = q[5]; } } }
}
for (const [m, planes, to] of car.cuts || []) { // vopsește altfel partea unui material dintre plane: a·|x| + b·y + c·z + d >= 0
  const o = bins.get('body ' + m); if (!o) continue; const d = bin('body', to), T = o.T, v8 = (i) => [o.P[i * 3], o.P[i * 3 + 1], o.P[i * 3 + 2], o.N[i * 3], o.N[i * 3 + 1], o.N[i * 3 + 2], o.U[i * 2], o.U[i * 2 + 1]]; o.T = [];
  const put = (b, q) => { for (let i = 1; i + 1 < q.length; i++) for (const v of [q[0], q[i], q[i + 1]]) { b.T.push(b.P.length / 3); b.P.push(...v.slice(0, 3)); b.N.push(...v.slice(3, 6)); b.U.push(v[6], v[7]); } };
  for (let i = 0; i < T.length; i += 3) {
    let q = [v8(T[i]), v8(T[i + 1]), v8(T[i + 2])]; const out = [];
    for (const [a, b, c, e] of planes) { const f = (v) => a * Math.abs(v[0]) + b * v[1] + c * v[2] + e, A = [], B = []; q.forEach((u, j) => { const w = q[(j + 1) % q.length], fu = f(u), fw = f(w); (fu >= 0 ? A : B).push(u); if (fu >= 0 !== fw >= 0) { const g = u.map((x, k) => x + (w[k] - x) * fu / (fu - fw)); A.push(g); B.push(g); } }); if (B.length > 2) out.push(B); q = A; if (q.length < 3) break; }
    if (q.length < 3) o.T.push(T[i], T[i + 1], T[i + 2]); else { put(d, q); for (const r of out) put(o, r); }
  }
}
bins.delete('body null'); // tăieturile cu null decupează tabla
for (const [m, x, y, z, r, t] of car.tori || []) for (const s of [1, -1]) { // inele de lumină, cu fața în față
  const o = bin('body', m), b = o.P.length / 3, n = 32, k = 8; for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) { const a = i / n * 2 * Math.PI, c = j / k * 2 * Math.PI, R = r + t * Math.cos(c); o.P.push(x * s + R * Math.cos(a), y + R * Math.sin(a), z + t * Math.sin(c)); o.N.push(Math.cos(c) * Math.cos(a), Math.cos(c) * Math.sin(a), Math.sin(c)); o.U.push(0, 0); if (i < n && j < k) { const v = b + i * (k + 1) + j, w = v + k + 1; o.T.push(v, w, v + 1, w, w + 1, v + 1); } }
}
for (const { m, pts, r, one } of car.tubes || []) for (const s of one ? [1] : [1, -1]) { // sârme rotunde după o linie frântă: rame de grilă, bare
  const o = bin('body', m), b = o.P.length / 3, k = 8; pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), d = [0, 1, 2].map((j) => (c[j] - a[j]) / l), u = [d[1], -d[0], 0], h = Math.hypot(...u) || 1, e1 = u.map((v) => v / h), e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
    for (let j = 0; j <= k; j++) { const g = j / k * 2 * Math.PI, n = [0, 1, 2].map((q) => Math.cos(g) * e1[q] + Math.sin(g) * e2[q]); o.P.push((p[0] + n[0] * r) * s, p[1] + n[1] * r, p[2] + n[2] * r); o.N.push(n[0] * s, n[1], n[2]); o.U.push(0, 0); if (i + 1 < pts.length && j < k) { const v = b + i * (k + 1) + j, w = v + k + 1; o.T.push(...(s > 0 ? [v, w, v + 1, w, w + 1, v + 1] : [v, v + 1, w, w, v + 1, w + 1])); } }
  });
}
for (const [x, y, z, r, deep = 0.07, glow = 'lamp'] of car.lamps || []) for (const s of [1, -1]) { // faruri rotunde: tub cromat cu buză, reflector și bec
  const ring = (m, L) => { const o = bin('body', m), b = o.P.length / 3, n = 32; L.forEach(([R, d], j) => { const p = L[Math.max(0, j - 1)], q = L[Math.min(L.length - 1, j + 1)], t = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...t) || 1; for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; o.P.push(x * s + R * Math.cos(a), y + R * Math.sin(a), z + d); o.N.push(-t[1] / l * -Math.cos(a), t[1] / l * Math.sin(a), -t[0] / l); o.U.push(0, 0); if (j + 1 < L.length && i < n) { const v = b + j * (n + 1) + i, w = v + n + 1; o.T.push(v, v + 1, w, w, v + 1, w + 1); } } }); };
  ring('chrome', [[r * 0.8, -0.03], [r * 0.9, 0], [r * 0.95, 0.004], [r, 0], [r, -deep]].reverse()); ring('lamphi', [[r * 0.82, -0.004], [r * 0.6, -0.022], [r * 0.4, -0.03]]); ring(glow, [[r * 0.45, -0.022], [r * 0.3, -0.012], [0.0005, -0.008]]);
}
if (car.teledial || car.spokes) { // janta Alfa cu cinci găuri rotunde: [raza jantei, raza găurii, unde stă gaura, cât iese fața]; sau cu spițe multe: [raza jantei, câte spițe, 0, cât iese fața]
  const [R, h, at, X] = car.teledial || car.spokes, o = bin('wheel', 'rim'), n = 150, k = 26, f = (r) => X - 0.018 * (1 - Math.min(1, r / (R * 0.55))) - (r > R * 0.9 ? 0.016 * ((r - R * 0.9) / (R * 0.1)) ** 2 : 0), b = o.P.length / 3;
  if (car.spokes) for (let g = 0; g < h; g++) { const a = (g + 0.5) / h * 2 * Math.PI, S = [0.03, 0.05, 0.08, 0.12, 0.16, 0.19, R + 0.003]; S.forEach((r, i) => { // o spiță: bară lată spre margine, cu fața netedă și muchiile teșite
    const w = 0.0062 + 0.0062 * (r / R) ** 1.4, b1 = o.P.length / 3, L = [[-w, -0.035, -1, 0], [-w, -0.004, -1, 0], [-w, -0.004, -0.7, 0.7], [-w + 0.0035, 0, 0, 1], [w - 0.0035, 0, 0, 1], [w, -0.004, 0.7, 0.7], [w, -0.004, 1, 0], [w, -0.035, 1, 0]];
    for (const [t, d, nt, nx] of L) { o.P.push(f(r) + d, r * Math.sin(a) + t * Math.cos(a), r * Math.cos(a) - t * Math.sin(a)); o.N.push(nx, nt * Math.cos(a), -nt * Math.sin(a)); o.U.push(0, 0); }
    if (i + 1 < S.length) for (let j = 0; j < 7; j++) { const v = b1 + j, q = v + 8; o.T.push(v, v + 1, q, q, v + 1, q + 1); }
  }); }
  else for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) { const a = i / n * 2 * Math.PI, r = 0.03 + (R - 0.03) * j / k, d = (f(r + 1e-3) - f(r - 1e-3)) / 2e-3; o.P.push(f(r), r * Math.sin(a), r * Math.cos(a)); const l = Math.hypot(1, d); o.N.push(1 / l, -d / l * Math.sin(a), -d / l * Math.cos(a)); o.U.push(0, 0); if (i < n && j < k) { const c = (a + Math.PI / n), q = r + (R - 0.03) / k / 2; if ([0, 1, 2, 3, 4].some((g) => Math.hypot(q * Math.sin(c) - at * Math.sin(g * 0.4 * Math.PI), q * Math.cos(c) - at * Math.cos(g * 0.4 * Math.PI)) < h)) continue; const v = b + i * (k + 1) + j, w = v + k + 1; o.T.push(v, w, v + 1, w, w + 1, v + 1); } }
  if (car.teledial) for (let g = 0; g < 5; g++) { const b2 = o.P.length / 3, c = [at * Math.sin(g * 0.4 * Math.PI), at * Math.cos(g * 0.4 * Math.PI)], L = [[h + 0.007, 0.0005], [h + 0.002, 0.0035], [h - 0.003, 0], [h - 0.004, -0.03]]; for (let i = 0; i <= 30; i++) L.forEach(([q, d], j) => { const a = i / 30 * 2 * Math.PI, y = c[0] + q * Math.sin(a), z = c[1] + q * Math.cos(a); o.P.push(f(Math.hypot(y, z)) + d, y, z); const m = [0.95, 0.7, 0.3, 0][j], e = [0.3, -0.7, -0.95, -1][j]; o.N.push(m, e * Math.sin(a), e * Math.cos(a)); o.U.push(0, 0); if (i < 30 && j < 3) { const v = b2 + i * 4 + j, w = v + 4; o.T.push(v, v + 1, w, w, v + 1, w + 1); } }); }
  const barrel = [[X - 0.016, R], [X + 0.012, R + 0.004], [X + 0.012, R + 0.008], [-X - 0.01, R + 0.004]], b3 = o.P.length / 3; for (let i = 0; i <= 60; i++) barrel.forEach(([x, r], j) => { const a = i / 60 * 2 * Math.PI; o.P.push(x, r * Math.sin(a), r * Math.cos(a)); o.N.push(j === 1 || j === 2 ? 1 : 0, j === 1 || j === 2 ? 0 : -Math.sin(a), j === 1 || j === 2 ? 0 : -Math.cos(a)); o.U.push(0, 0); if (i < 60 && j < 3) { const v = b3 + i * 4 + j, w = v + 4; o.T.push(v, v + 1, w, w, v + 1, w + 1); } });
  const hub = car.spokes ? 0.054 : 0.032, cap = bin('wheel', car.spokes ? 'rim' : 'emblem'), b4 = cap.P.length / 3; cap.P.push(f(0.02) + (car.spokes ? 0.009 : 0.004), 0, 0); cap.N.push(1, 0, 0); cap.U.push(0, 0); for (let i = 0; i <= 24; i++) { const a = i / 24 * 2 * Math.PI; cap.P.push(f(car.spokes ? hub : 0.02) + 0.001, hub * Math.sin(a), hub * Math.cos(a)); cap.N.push(0.95, 0.3 * Math.sin(a), 0.3 * Math.cos(a)); cap.U.push(0, 0); if (i < 24) cap.T.push(b4, b4 + 2 + i, b4 + 1 + i); }
}
for (const [x, y, z, r, one] of car.pipes || []) for (const s of one ? [1] : [1, -1]) { // țevi de eșapament: [x, y, z, raza, doar pe stânga]
  const n = 24; for (const [g, a, b, m] of [[1, r, r, 'chrome'], [-1, r * 0.86, r * 0.86, 'chrome'], [0, r, r * 0.86, 'chrome'], [0, r * 0.86, 0, 'plastic']]) { const o = bin('body', m), v0 = o.P.length / 3, z0 = m === 'plastic' ? z + 0.05 : z, len = g ? 0.12 : 0;
    for (let i = 0; i <= n; i++) { const t = i / n * 2 * Math.PI, c = Math.cos(t), d = Math.sin(t); for (const [R, w] of [[a, z0], [b, z0 + len]]) { o.P.push(x * s + R * c, y + R * d, w); o.N.push(c * g, d * g, g ? 0 : -1); o.U.push(0, 0); } if (i < n) { const q = v0 + i * 2; o.T.push(...(g > 0 ? [q, q + 1, q + 2, q + 1, q + 3, q + 2] : [q, q + 2, q + 1, q + 1, q + 2, q + 3])); } } }
}

if (car.lining) { // căptușeala: pielea plafonului și a stâlpilor, împinsă spre interior
  const s = bins.get('body paint'), o = bin('body', 'headliner'), V = (i) => [s.P[i * 3], s.P[i * 3 + 1], s.P[i * 3 + 2]], L = car.liningBox || { y: 0.93, z: [-1.75, 0.95] };
  for (let i = 0; i < s.T.length; i += 3) {
    const t = [s.T[i], s.T[i + 1], s.T[i + 2]], p = t.map(V), c = [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3), n = [0, 1, 2].map((k) => (s.N[t[0] * 3 + k] + s.N[t[1] * 3 + k] + s.N[t[2] * 3 + k]) / 3);
    if (Math.min(...p.map((q) => q[1])) < L.y || Math.min(...p.map((q) => q[2])) < L.z[0] || Math.max(...p.map((q) => q[2])) > L.z[1] || Math.abs(c[0]) > (L.x || 0.8) || n[0] * c[0] + n[1] * (c[1] - 0.95) + n[2] * (c[2] + 0.35) <= 0) continue;
    for (const v of [t[0], t[2], t[1]]) { o.T.push(o.P.length / 3); o.P.push(s.P[v * 3] * 0.955, s.P[v * 3 + 1] - 0.016, s.P[v * 3 + 2]); o.N.push(-s.N[v * 3], -s.N[v * 3 + 1], -s.N[v * 3 + 2]); o.U.push(0, 0); }
  }
}

/* ---------- ușa șoferului ----------
   Modelele au caroseria dintr-o bucată. Decupăm ușa după rostul ei (două contururi convexe, [z, y]: rama geamului și tabla) și punem cant vopsit pe ambele margini ale tăieturii. */
if (car.door) {
  const { x: X0, belt } = car.door, rim = new Map([['door', []], ['body', []]]);
  const sides = (line) => { const c = line.reduce((s, p) => [s[0] + p[0] / line.length, s[1] + p[1] / line.length], [0, 0]); return line.map((a, i) => { const b = line[(i + 1) % line.length]; let n = [b[1] - a[1], a[0] - b[0]]; const l = Math.hypot(...n); n = n.map((v) => v / l); let d = n[0] * a[0] + n[1] * a[1]; if (n[0] * c[0] + n[1] * c[1] < d) { n = n.map((v) => -v); d = -d; } return Object.assign((v) => n[0] * v[2] + n[1] * v[1] - d, { inner: a[1] === belt && b[1] === belt }); }); };
  const parts = [sides(car.door.panel), sides(car.door.frame)], c0 = car.door.panel.concat(car.door.frame).reduce((s, p, _, l) => [s[0] + p[0] / l.length, s[1] + p[1] / l.length], [0, 0]);
  const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t), cut = (poly, f) => { // întoarce [înăuntru, afară, segmentul tăiat]
    const A = [], B = [], S = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], u = f(p), v = f(q); (u >= 0 ? A : B).push(p); if (u >= 0 !== v >= 0) { const m = mix(p, q, u / (u - v)); A.push(m); B.push(m); S.push(m); } }); return [A, B, S];
  };
  for (const o of [...bins.values()].filter((o) => o.g === 'body')) {
    const T = o.T; o.T = []; const d = bin('door', o.m), vtx = (i) => [o.P[i * 3], o.P[i * 3 + 1], o.P[i * 3 + 2], o.N[i * 3], o.N[i * 3 + 1], o.N[i * 3 + 2], o.U[i * 2], o.U[i * 2 + 1]];
    const put = (b, poly) => { for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) { b.T.push(b.P.length / 3); b.P.push(...v.slice(0, 3)); b.N.push(...v.slice(3, 6)); b.U.push(v[6], v[7]); } };
    const keep = car.door.keep?.(o.m);
    for (let i = 0; i < T.length; i += 3) {
      const tri = [T[i], T[i + 1], T[i + 2]], p = tri.map(vtx), mid = [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3);
      if (keep || Math.min(...p.map((v) => v[0])) < X0) { o.T.push(...tri); continue; }
      if (mid[0] > (car.door.out ?? 0.86) && mid[1] > 0.8 && mid[2] < car.door.panel[0][0] && mid[2] > 0) { put(d, p); continue; } // oglinda iese din contur, dar ține de ușă
      let left = [p], hit = false; const seg = [];
      for (const planes of parts) {
        const rest = []; for (const poly of left) {
          let q = poly; const out = []; for (const f of planes) { const [A, B, S] = cut(q, f); if (B.length > 2) out.push(B); if (S.length === 2 && !f.inner) seg.push([S, planes]); q = A; if (q.length < 3) break; }
          if (q.length < 3) rest.push(poly); else { hit = true; put(d, q); rest.push(...out); }
        } left = rest;
      }
      if (!hit) { o.T.push(...tri); continue; } for (const b of left) put(o, b);
      if (o.m === 'paint') for (const [[a, b], planes] of seg) if (planes.every((f) => f(a) > -1e-4 && f(b) > -1e-4)) for (const list of rim.values()) list.push([a, b]);
    }
  }
  for (const [g, list] of rim) for (const [a, b] of list) { // cantul: tăietura împinsă 5 cm spre interior
    const o = bin(g, 'paint'), e = [b[1] - a[1], b[2] - a[2]], l = Math.hypot(...e); if (l < 1e-5) continue; let n = [0, e[1] / l, -e[0] / l]; const out = n[1] * ((a[1] + b[1]) / 2 - c0[1]) + n[2] * ((a[2] + b[2]) / 2 - c0[0]) > 0; if (out !== (g === 'door')) n = n.map((v) => -v);
    const Q = [a, b, [b[0] - 0.05, ...b.slice(1)], [a[0] - 0.05, ...a.slice(1)]], w = n[1] * -(b[2] - a[2]) + n[2] * (b[1] - a[1]) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of w) { o.T.push(o.P.length / 3); o.P.push(...Q[i].slice(0, 3)); o.N.push(...n); o.U.push(0, 0); }
  }
  for (const [k, o] of bins) if (!o.T.length) bins.delete(k); else { const at = new Map(), n = { P: [], N: [], U: [] }; o.T = o.T.map((v) => { if (!at.has(v)) { at.set(v, n.P.length / 3); n.P.push(o.P[v * 3], o.P[v * 3 + 1], o.P[v * 3 + 2]); n.N.push(o.N[v * 3], o.N[v * 3 + 1], o.N[v * 3 + 2]); n.U.push(o.U[v * 2], o.U[v * 2 + 1]); } return at.get(v); }); Object.assign(o, n); }
}

/* ---------- scrierea ---------- */
function weld(o, uv, nq) {
  const ids = new Map(), P = [], N = [], U = [], T = [], idx = (v) => {
    const k = [0, 1, 2].map((j) => Math.round(o.P[v * 3 + j] * SCALE)).join() + '|' + [0, 1, 2].map((j) => Math.round(o.N[v * 3 + j] * nq)).join() + (uv ? '|' + Math.round(o.U[v * 2] * 4096) + ',' + Math.round(o.U[v * 2 + 1] * 4096) : '');
    let i = ids.get(k); if (i === undefined) { ids.set(k, i = P.length / 3); for (let j = 0; j < 3; j++) { P.push(o.P[v * 3 + j]); N.push(o.N[v * 3 + j]); } U.push(o.U[v * 2], o.U[v * 2 + 1]); } return i;
  };
  const same = new Set(), pos = (v) => [0, 1, 2].map((j) => Math.round(o.P[v * 3 + j] * 2000)).join(), twin = (i) => { if (o.m !== 'windows') return false; const k = [0, 1, 2].map((j) => pos(o.T[i + j])).sort().join('|'); if (same.has(k)) return true; same.add(k); return false; }; // geamurile dublate s-ar vedea de două ori
  for (let i = 0; i < o.T.length; i += 3) { if (twin(i)) continue; const a = idx(o.T[i]), b = idx(o.T[i + 1]), c = idx(o.T[i + 2]); if (a !== b && b !== c && a !== c) T.push(a, b, c); }
  return { ...o, P, N, U, T };
}
const parts = [], blob = []; let at = 0, tris = 0;
for (let o of [...bins.values()].sort((a, b) => (a.g + a.m < b.g + b.m ? -1 : 1))) {
  const uv = TEX.has(o.m), fine = ['paint', 'windows'].includes(o.m) || !!car.fine?.includes(o.m); o = weld(o, uv, fine ? 2000 : 127); const before = o.T.length / 3;
  const ratio = o.g === 'cabin' || o.g === 'door' && o.m === 'paint' ? 1 : car.simplify?.[o.m];
  if (ratio && ratio < 1) { const attr = new Float32Array(o.N), [t] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(o.T), new Float32Array(o.P), 3, attr, 3, [0.35, 0.35, 0.35], null, Math.floor(o.T.length * ratio / 3) * 3, car.err?.[o.m] ?? 0.004, car.loose && o.m !== 'paint' ? ['Prune'] : ['LockBorder']); o.T = Array.from(t); o = weld(o, uv, fine ? 2000 : 127); }
  const n = o.P.length / 3; if (n > 65535) throw new Error(`${o.g} ${o.m}: prea multe puncte (${n})`);
  let uvo, uvs; const buf = [Buffer.from(Int16Array.from({ length: n * 4 }, (_, i) => i % 4 === 3 ? 0 : Math.round(o.P[(i >> 2) * 3 + i % 4] * SCALE)).buffer), Buffer.from((fine ? Int16Array : Int8Array).from({ length: n * 4 }, (_, i) => i % 4 === 3 ? 0 : Math.round(o.N[(i >> 2) * 3 + i % 4] * (fine ? 32767 : 127))).buffer)];
  if (uv) { const q = [0, 1].map((k) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { lo = Math.min(lo, o.U[i * 2 + k]); hi = Math.max(hi, o.U[i * 2 + k]); } return [lo, Math.max(hi - lo, 1e-6)]; }); uvo = q.map((v) => +v[0].toFixed(5)); uvs = q.map((v) => +v[1].toFixed(5)); buf.push(Buffer.from(Uint16Array.from({ length: n * 2 }, (_, i) => Math.round((o.U[i] - q[i % 2][0]) / q[i % 2][1] * 65535)).buffer)); }
  buf.push(Buffer.from(Uint16Array.from(o.T).buffer)); let len = buf.reduce((s, b) => s + b.length, 0); if (len % 4) { buf.push(Buffer.alloc(4 - len % 4)); len += 4 - len % 4; }
  parts.push({ g: o.g, m: o.m, v: n, i: o.T.length, uv: +uv, fine: +fine, at, ...(uv ? { uvo, uvs } : {}) }); blob.push(...buf); at += len; tris += o.T.length / 3;
  const box = (f) => [0, 1, 2].map((k) => { let r = o.P[k]; for (let i = k; i < o.P.length; i += 3) r = f(r, o.P[i]); return +r.toFixed(3); }).join(' '); console.log(o.g, o.m, 'triunghiuri', before, '->', o.T.length / 3, '|', box(Math.min), '|', box(Math.max));
}
let head = Buffer.from(JSON.stringify({ scale: SCALE, parts })); head = Buffer.concat([head, Buffer.alloc((4 - (head.length + 4) % 4) % 4, ' ')]); const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
fs.writeFileSync(path.join(OUT, 'car.bin'), Buffer.concat([len, head, ...blob])); console.log('car.bin', Math.round((at + head.length) / 1024), 'KB,', tris, 'triunghiuri');
for (const [name, [mat, size, opt = {}]] of Object.entries(car.tex || {})) {
  const t = doc.getRoot().listMaterials().find((m) => m.getName() === mat)?.getBaseColorTexture(); if (!t) throw new Error('fără textură: ' + mat);
  let i = sharp(Buffer.from(t.getImage())).resize(size, null, { withoutEnlargement: true }); if (!opt.alpha) i = i.flatten({ background: '#000' }); await i.webp({ quality: 84 }).toFile(path.join(OUT, name + '.webp'));
}

// parbrizul: suprafața z(y, x) = a + b·y + c·y² + d·x² + e·y·x², pentru ștergătoare, stropi și marginea interiorului
{ const g = bins.get('body windows'), S = []; for (let i = 0; i < g.P.length; i += 3) { const [x, y, z] = g.P.slice(i, i + 3), nz = g.N[i + 2]; if (z > (car.wsz ?? -0.1) && nz > 0.25 && Math.abs(g.N[i]) < 0.6) S.push([x, y, z]); }
  const f = ([x, y]) => [1, y, y * y, x * x, y * x * x], A = Array.from({ length: 5 }, () => Array(6).fill(0)); for (const s of S) { const r = f(s); for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) A[i][j] += r[i] * r[j]; A[i][5] += r[i] * s[2]; } }
  for (let i = 0; i < 5; i++) { A[i][i] += 1e-9; let p = i; for (let j = i; j < 5; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; for (let j = 0; j < 5; j++) if (j !== i) { const q = A[j][i] / A[i][i]; for (let k = i; k < 6; k++) A[j][k] -= q * A[i][k]; } }
  const k = A.map((r, i) => r[5] / r[i]), err = Math.max(...S.map((s) => Math.abs(f(s).reduce((t, v, i) => t + v * k[i], 0) - s[2]))), ys = S.map((s) => s[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), w = (y) => Math.max(...S.filter((s) => Math.abs(s[1] - y) < 0.06).map((s) => Math.abs(s[0])));
  console.log('parbriz', JSON.stringify(k.map((v) => +v.toFixed(3))), 'eroare', err.toFixed(3), 'y', y0.toFixed(3), y1.toFixed(3), 'lățime', w(y0 + 0.03).toFixed(2), w(y1 - 0.03).toFixed(2)); }
