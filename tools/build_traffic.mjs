// Pregătește mașinile din trafic: versiuni ușoare ale modelelor reale din joc (assets/<model>/car.bin), fără interior.
// Rulare: node tools/build_traffic.mjs assets <folder cu node_modules/meshoptimizer>   Ieșire: assets/trafic/cars.bin
// Format: u32 lungimea antetului, antet JSON, apoi pentru fiecare model și nivel: poziții i16×4 (al patrulea: felul suprafeței), normale i8×4, culori u8×4, indici u16.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , SRC, LIB] = process.argv, { MeshoptSimplifier: S } = await import(pathToFileURL(path.resolve(LIB, 'node_modules/meshoptimizer/index.js'))); await S.ready;
const OUT = path.join(import.meta.dirname, '../assets/trafic'); fs.mkdirSync(OUT, { recursive: true });
const SCALE = 13000, KIND = { paint: 0, trim: 1, glass: 2, front: 3, rear: 4, wheel: 5, rim: 6 };
// ampatament, ecartament, raza roții; `both`: ușa din dreapta lipsește din caroserie, deci e oglindită cea din stânga
const CARS = {
  golf4: { dir: 'golf4', wb: 2.515, tf: 1.466, tr: 1.466, r: 0.321 }, e46: { dir: 'e46', wb: 2.725, tf: 1.513, tr: 1.513, r: 0.3265 }, e36: { dir: 'e36', wb: 2.7, tf: 1.42, tr: 1.452, r: 0.3235 },
  e90: { dir: 'e90', wb: 2.762, tf: 1.49, tr: 1.49, r: 0.318 }, a4: { dir: 'a4', wb: 2.65, tf: 1.514, tr: 1.514, r: 0.32 }, f30: { dir: 'f30', wb: 2.81, tf: 1.544, tr: 1.58, r: 0.34 }, m3: { dir: 'car', wb: 2.59, tf: 1.41, tr: 1.42, r: 0.311, both: true },
};
const LEVELS = [{ tris: 4200, err: 0.01, w: 0.25, turns: 5 }, { tris: 900, err: 0.03, w: 0.08, turns: 2 }];
/** Ce devine fiecare material: felul suprafeței și culoarea (liniară); null = nu se vede din stradă. */
const LOOK = {
  paint: ['paint', [1, 1, 1]], plastic: ['trim', [0.018, 0.018, 0.02]], blackout: ['trim', [0.004, 0.004, 0.004]], chrome: ['trim', [0.55, 0.56, 0.57]], windows: ['glass', [0.012, 0.016, 0.018]], mesh: ['trim', [0.01, 0.01, 0.01]], grille: ['trim', [0.01, 0.01, 0.01]],
  lamp: ['front', [0.75, 0.77, 0.8]], lamphi: ['front', [0.5, 0.52, 0.55]], lens: ['front', [0.55, 0.58, 0.62]], amber: ['trim', [0.7, 0.2, 0.02]], tail: ['rear', [0.32, 0.008, 0.008]], tail2: ['rear', [0.5, 0.12, 0.02]], tailw: ['trim', [0.55, 0.5, 0.48]], red: ['trim', [0.4, 0.01, 0.01]],
  piano: ['trim', [0.008, 0.008, 0.009]], side_mirror: ['glass', [0.05, 0.06, 0.07]], rim: ['rim', [0.42, 0.43, 0.45]], rimback: ['wheel', [0.01, 0.01, 0.01]], tire: ['wheel', [0.013, 0.013, 0.014]],
};

function read(dir) {
  const b = fs.readFileSync(path.join(SRC, dir, 'car.bin')), n = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + n)); const out = [];
  for (const p of head.parts) {
    let o = 4 + n + p.at; const P = new Float32Array(p.v * 3), N = new Float32Array(p.v * 3), I = new Uint32Array(p.i);
    for (let i = 0; i < p.v; i++) for (let j = 0; j < 3; j++) P[i * 3 + j] = b.readInt16LE(o + i * 8 + j * 2) / head.scale; o += p.v * 8;
    for (let i = 0; i < p.v; i++) for (let j = 0; j < 3; j++) N[i * 3 + j] = p.fine ? b.readInt16LE(o + i * 8 + j * 2) / 32767 : b.readInt8(o + i * 4 + j) / 127; o += p.v * (p.fine ? 8 : 4);
    if (p.uv) o += p.v * 4; for (let i = 0; i < p.i; i++) I[i] = b.readUInt16LE(o + i * 2); out.push({ g: p.g, m: p.m, P, N, I });
  } return out;
}
const flip = ({ m, P, N, I }) => { P = P.slice(); N = N.slice(); I = I.slice(); for (let i = 0; i < P.length; i += 3) { P[i] *= -1; N[i] *= -1; } for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; return { m, P, N, I }; };

/** Păstrează doar triunghiurile care se văd din afară: mașina e desenată cu un z-buffer din multe direcții. */
function visible(list, face) { // face: o roată, văzută doar din față
  const R = 700, id = new Int32Array(R * R), zb = new Float32Array(R * R), T = []; list.forEach((p, k) => { p.seen = new Uint32Array(p.I.length / 3); for (let t = 0; t < p.I.length; t += 3) T.push([k, t / 3]); });
  const dirs = []; for (const e of [-0.02, 0.12, 0.35, 0.8, 1.35]) for (let a = 0; a < 20; a++) dirs.push([Math.cos(e) * Math.sin(a / 20 * 6.2832 + e), Math.sin(e), Math.cos(e) * Math.cos(a / 20 * 6.2832 + e)]);
  if (face) dirs.splice(0, 99, ...[[1, 0, 0], [0.9, 0.3, 0.3], [0.9, -0.3, 0.3], [0.9, 0.3, -0.3], [0.9, -0.3, -0.3]].map((d) => d.map((x) => x / Math.hypot(...d))));
  for (const d of dirs) {
    zb.fill(-1e9); id.fill(-1); const l = Math.hypot(d[0], d[2]), u = [d[2] / l, 0, -d[0] / l], v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]].map((x) => -x), K = R / (face ? 0.75 : 5), up = v[1] < 0 ? -1 : 1;
    for (const p of list) { const n = p.P.length / 3; p.X = new Float32Array(n); p.Y = new Float32Array(n); p.Z = new Float32Array(n); for (let i = 0; i < n; i++) { const x = p.P[i * 3], y = p.P[i * 3 + 1] - (face ? 0 : 0.7), z = p.P[i * 3 + 2]; p.X[i] = (x * u[0] + z * u[2]) * K + R / 2; p.Y[i] = (x * v[0] + y * v[1] + z * v[2]) * up * K + R / 2; p.Z[i] = x * d[0] + y * d[1] + z * d[2]; } }
    T.forEach(([k, t], q) => { const p = list[k], a = p.I[t * 3], b = p.I[t * 3 + 1], c = p.I[t * 3 + 2], ax = p.X[a], ay = p.Y[a], bx = p.X[b], by = p.Y[b], cx = p.X[c], cy = p.Y[c], D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(D) < 1e-7) return;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(R - 1, Math.floor(Math.max(ax, bx, cx) + 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(R - 1, Math.floor(Math.max(ay, by, cy) + 0.5));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const w1 = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / D, w2 = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / D; if (w1 < -0.02 || w2 < -0.02 || w1 + w2 > 1.02) continue; const z = p.Z[a] + (p.Z[b] - p.Z[a]) * w1 + (p.Z[c] - p.Z[a]) * w2, i = y * R + x; if (z > zb[i]) { zb[i] = z; id[i] = q; } } });
    for (const q of id) if (q >= 0) { const [k, t] = T[q]; list[k].seen[t]++; }
  }
  return list.map((p) => { const I = []; for (let t = 0; t < p.seen.length; t++) if (p.seen[t]) I.push(p.I[t * 3], p.I[t * 3 + 1], p.I[t * 3 + 2]); return { m: p.m, P: p.P, N: p.N, I: Uint32Array.from(I), seen: p.seen.reduce((s, x) => s + x, 0) }; }).filter((p) => p.I.length);
}

/** Lipește vârfurile identice și simplifică, ținând cont de normale. */
function weld(ps, turns) { const M = new Map(), P = [], N = [], I = []; for (const p of ps) for (const i of p.I) { const a = [0, 1, 2].map((j) => p.P[i * 3 + j]), n = [0, 1, 2].map((j) => p.N[i * 3 + j]), k = a.map((x) => Math.round(x * 3000)).join() + '|' + n.map((x) => Math.round(x * turns)).join(); let q = M.get(k); if (q === undefined) { M.set(k, q = P.length / 3); P.push(...a); N.push(...n); } I.push(q); } return { P: Float32Array.from(P), N: Float32Array.from(N), I: Uint32Array.from(I) }; }
function simplify(g, tris, err, w) { tris = Math.max(4, Math.round(tris)); let I = g.I; for (let k = 0; I.length / 3 > tris * 1.15 && k < 9; k++, err *= 1.5) I = S.simplifyWithAttributes(g.I, g.P, 3, g.N, 3, [w, w, w], null, tris * 3, err, ['ErrorAbsolute', 'Prune', 'Permissive'])[0]; return { ...g, I }; }

/** O roată întreagă, cu centrul în origine și fața spre +x: cauciucul e strunjit după model, janta e cea reală, simplificată, iar în spate stă un disc negru. */
function wheel(tire, rims, r, lv) {
  let x0 = 9, x1 = -9, inner = 9; for (let i = 0; i < tire.P.length; i += 3) { x0 = Math.min(x0, tire.P[i]); x1 = Math.max(x1, tire.P[i]); inner = Math.min(inner, Math.hypot(tire.P[i + 1], tire.P[i + 2])); } inner = Math.max(inner, r * 0.62);
  const n = lv ? 12 : 24, w = 0.03, prof = [[x1 - 0.012, inner, 1, -0.2], [x1, lerp(inner, r, 0.45), 1, 0], [x1 - 0.008, r - w, 0.8, 0.6], [x1 - w, r, 0.1, 1], [x0 + w, r, -0.1, 1], [x0, r - w, -1, 0.2]], P = [], N = [], I = [];
  for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); for (const [x, q, nx, nr] of prof) { const l = Math.hypot(nx, nr); P.push(x, q * c, q * s); N.push(nx / l, nr * c / l, nr * s / l); } }
  const m = prof.length; for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const disc = (x, q) => { const P = [x, 0, 0], N = [1, 0, 0], I = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; P.push(x, Math.cos(a) * q, Math.sin(a) * q); N.push(1, 0, 0); I.push(0, i + 1, (i + 1) % n + 1); } return { P: Float32Array.from(P), N: Float32Array.from(N), I: Uint32Array.from(I) }; };
  let rim = weld(visible(rims.map((p) => ({ ...p, P: p.P, y: 0 })), true), lv ? 1 : 3); rim = simplify(rim, lv ? 70 : 520, lv ? 0.02 : 0.003, lv ? 0 : 0.02);
  return [['tire', { P: Float32Array.from(P), N: Float32Array.from(N), I: Uint32Array.from(I) }], ['rim', rim], ['rimback', disc(x0 + 0.03, inner * 1.02)]];
}
const lerp = (a, b, k) => a + (b - a) * k;

const chunks = [], head = { scale: SCALE, cars: {} }; let at = 0; const push = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); chunks.push(b); at += b.length; if (at % 4) { chunks.push(Buffer.alloc(4 - at % 4)); at += 4 - at % 4; } };
for (const [id, c] of Object.entries(CARS)) {
  const parts = read(c.dir), list = [], rims = []; let tire; let lo = 9, hi = -9, top = 0;
  for (const p of parts) { if (!LOOK[p.m] || p.g === 'caliper') continue;
    if (p.g === 'wheel') { if (p.m === 'tire') tire = p; else if (LOOK[p.m][0] === 'rim') rims.push(p); continue; }
    { list.push({ m: p.m, P: p.P, N: p.N, I: p.I }); if (p.g === 'door' && c.both) list.push(flip(p)); if (p.m === 'paint') for (let i = 0; i < p.P.length; i += 3) { lo = Math.min(lo, p.P[i + 2]); hi = Math.max(hi, p.P[i + 2]); top = Math.max(top, p.P[i + 1]); } } }
  const vis = visible(list), by = {}; for (const p of vis) { const k = p.m; (by[k] ||= []).push(p); }
  const total = Object.entries(by).map(([m, ps]) => [m, LEVELS.map((l) => weld(ps, l.turns)), ps.reduce((s, p) => s + p.seen, 0)]); const rec = head.cars[id] = { L: +(hi - lo).toFixed(3), z: +((hi + lo) / 2).toFixed(3), H: +top.toFixed(3), wb: c.wb, r: c.r, lod: [] };
  for (const [lv, { tris, err, w: nw }] of LEVELS.entries()) {
    const need = total.map(([m, g, s]) => [m, g[lv], Math.sqrt(s) * Math.sqrt(g[lv].I.length) ]), sum = need.reduce((s, x) => s + x[2], 0), P = [], N = [], C = [], I = [];
    for (const [m, g, w] of need) { const [kind, col] = LOOK[m], q = simplify(g, tris * w / sum, err, nw), M = new Map(); for (const i of q.I) { let k = M.get(i); if (k === undefined) { M.set(i, k = P.length / 4); const x = g.P[i * 3], y = g.P[i * 3 + 1], z = g.P[i * 3 + 2]; P.push(Math.round(x * SCALE), Math.round(y * SCALE), Math.round(z * SCALE), KIND[kind]); N.push(...[0, 1, 2].map((j) => Math.round(Math.max(-1, Math.min(1, g.N[i * 3 + j])) * 127)), 0); C.push(...col.map((v) => Math.round(Math.sqrt(v) * 255)), 255); } I.push(k); } }
    const put = (kind, col, g, x0, y0, z0, s) => { const o = P.length / 4; for (let i = 0; i < g.P.length; i += 3) { P.push(Math.round((g.P[i] * s + x0) * SCALE), Math.round((g.P[i + 1] + y0) * SCALE), Math.round((g.P[i + 2] + z0) * SCALE), KIND[kind]); N.push(Math.round(g.N[i] * s * 127), Math.round(g.N[i + 1] * 127), Math.round(g.N[i + 2] * 127), 0); C.push(...col.map((v) => Math.round(Math.sqrt(v) * 255)), 255); } for (let i = 0; i < g.I.length; i += 3) I.push(o + g.I[i], o + g.I[i + (s > 0 ? 1 : 2)], o + g.I[i + (s > 0 ? 2 : 1)]); };
    for (const [m, g] of wheel(tire, rims, c.r, lv)) { const M = new Map(), q = { P: [], N: [], I: [] }; for (const i of g.I) { let k = M.get(i); if (k === undefined) { M.set(i, k = q.P.length / 3); q.P.push(...g.P.slice(i * 3, i * 3 + 3)); q.N.push(...g.N.slice(i * 3, i * 3 + 3)); } q.I.push(k); } for (const [x, z] of [[c.tf / 2, c.wb / 2], [-c.tf / 2, c.wb / 2], [c.tr / 2, -c.wb / 2], [-c.tr / 2, -c.wb / 2]]) put(LOOK[m][0], LOOK[m][1], q, x, c.r, z, Math.sign(x)); }
    rec.lod.push({ v: P.length / 4, i: I.length, at }); push(Int16Array.from(P)); push(Int8Array.from(N)); push(Uint8Array.from(C)); push(Uint16Array.from(I));
  }
  console.log(id, JSON.stringify(rec), Object.fromEntries(total.map(([m, g]) => [m, g[0].I.length / 3])));
}
const h = Buffer.from(JSON.stringify(head)), padded = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]), len = Buffer.alloc(4); len.writeUInt32LE(padded.length); fs.writeFileSync(path.join(OUT, 'cars.bin'), Buffer.concat([len, padded, ...chunks])); console.log(at, 'octeți');
