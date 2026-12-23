// Pregătește mașinile din poveste pentru joc: assets/<id>/car.bin și texturile lor.
// Rulare: node tools/build_cars.mjs <id> <model.glb>
// Cere pachetele @gltf-transform/core, @gltf-transform/extensions, meshoptimizer și sharp (npm install, în afara proiectului; NODE_PATH nu merge la module ES, deci copiază fișierul lângă node_modules).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [id, src, root = process.cwd()] = process.argv.slice(2), OUT = path.join(root, 'assets', id), SCALE = 13000;
const within = (c, lo, hi) => lo.every((v, k) => v === null || c.lo[k] >= v - 1e-6) && hi.every((v, k) => v === null || c.hi[k] <= v + 1e-6);

/* ---------- rețete: cum ajunge fiecare model la dimensiunile mașinii adevărate și ce rol are fiecare piesă ----------
   Axele jocului: +X stânga, +Y sus, +Z înainte, originea la sol, la jumătatea ampatamentului.
   piece(material, piesă) întoarce [grup, material din joc] sau null; piesa are lo, hi (cutia ei) și n (câte triunghiuri). */
export const CARS = {
  // „Volkswagen Golf MK4 1.6/1.9TDI/GTI/R32” de szymonpasterczyk734, CC BY 4.0
  golf4: {
    map: ([x, y, z]) => [x, y, z + 0.2535], wheel: [0.733, 0.321, 1.2585],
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
        return Math.abs(c.lo[2]) < 1.2 && c.hi[2] < 0.6 && side < 0.3 ? ['cabin', 'chrome'] : ['body', 'chrome'];
      }
      if (m === 'glass') return ['body', 'lens'];
      if (m === 'material') return ['body', 'windows'];
      if (/^taillamp$|_RR/.test(m)) return ['body', 'tail'];
      if (m === 'taillamp_ind') return ['body', 'tail2'];
      if (m === 'taillamp_rev') return ['body', 'tailw'];
      if (m === 'lampback') return ['body', 'tailback'];
      if (/_F[LR]$/.test(m)) return ['body', 'amber'];
      if (/_(int|gray|silver|povR|sho)|cabin/.test(m)) return front ? ['body', m === 'Golf4_sho' ? 'lamphi' : 'plastic'] : ['cabin', { Golf4_silver: 'steel', Golf4_ints: 'vinyl2', Golf4_gray: 'vinyl2', cabin_trim: 'vinyl2', Golf4_sho: 'headliner' }[m] || 'vinyl'];
      if (m === 'grilleback') return ['body', 'blackout'];
      return ['body', m === 'paint' ? 'paint' : 'plastic'];
    },
    simplify: { paint: 0.42, plastic: 0.32, rim: 0.7, chrome: 0.5 },
  },
  // „BMW E46 MSport” de Ricy (ngon_3d), CC BY 4.0
  e46: {
    map: ([x, y, z]) => { const k = 2.725 / 7.482; return [-(x - 0.1245) * k, (y + 0.0313) * k, -(z + 1.239) * k]; }, turn: true, wheel: [0.7565, 0.3265, 1.3625], lining: true,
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

/* ---------- citirea modelului ---------- */
const car = CARS[id]; if (!car) throw new Error('mașină necunoscută: ' + id);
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

for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix();
  const at = (e) => car.map([0, 1, 2].map((k) => M[k] * e[0] + M[4 + k] * e[1] + M[8 + k] * e[2] + M[12 + k])), O = at([0, 0, 0]), B = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => at(e).map((v, k) => v - O[k]));
  const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], C = [X(B[1], B[2]), X(B[2], B[0]), X(B[0], B[1])], det = B[0].reduce((s, v, k) => s + v * C[0][k], 0), flip = det < 0;
  for (const p of mesh.listPrimitives()) {
    const a = p.getAttribute('POSITION'), b = p.getAttribute('NORMAL') ?? null, u = p.getAttribute('TEXCOORD_0'), n = a.getCount(), P = new Float64Array(n * 3), N = new Float64Array(n * 3), U = new Float64Array(n * 2), e = [], mat = p.getMaterial()?.getName() || '';
    for (let i = 0; i < n; i++) {
      a.getElement(i, e); P.set(at(e), i * 3); if (b) b.getElement(i, e); const q = [0, 1, 2].map((k) => (C[0][k] * e[0] + C[1][k] * e[1] + C[2][k] * e[2]) * (flip ? -1 : 1)), l = Math.hypot(...q) || 1; N.set(q.map((v) => v / l), i * 3);
      if (u) { u.getElement(i, e); U[i * 2] = e[0]; U[i * 2 + 1] = 1 - e[1]; }
    }
    const T = p.getIndices() ? Array.from(p.getIndices().getArray()) : Array.from({ length: n }, (_, i) => i); if (flip) for (let i = 0; i < T.length; i += 3) [T[i + 1], T[i + 2]] = [T[i + 2], T[i + 1]];
    const [P2, N2, U2, T2] = b ? [P, N, U, T] : normals(P, U, T);
    for (const c of pieces(P2, T2)) {
      c.n = c.T.length / 3; const r = car.piece(mat, c, node.getName(), mesh.getName()); if (!r) continue;
      const o = bin(...r), base = r[0] === 'wheel' || r[0] === 'caliper' ? car.wheel : [0, 0, 0], map = new Map();
      for (const v of c.T) { if (!map.has(v)) { map.set(v, o.P.length / 3); for (let k = 0; k < 3; k++) { o.P.push(P2[v * 3 + k] - base[k]); o.N.push(N2[v * 3 + k]); } o.U.push(U2[v * 2], U2[v * 2 + 1]); } o.T.push(map.get(v)); }
    }
  }
}

if (car.lining) { // căptușeala: pielea plafonului și a stâlpilor, împinsă spre interior
  const s = bins.get('body paint'), o = bin('body', 'headliner'), V = (i) => [s.P[i * 3], s.P[i * 3 + 1], s.P[i * 3 + 2]], L = car.liningBox || { y: 0.93, z: [-1.75, 0.95] };
  for (let i = 0; i < s.T.length; i += 3) {
    const t = [s.T[i], s.T[i + 1], s.T[i + 2]], p = t.map(V), c = [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3), n = [0, 1, 2].map((k) => (s.N[t[0] * 3 + k] + s.N[t[1] * 3 + k] + s.N[t[2] * 3 + k]) / 3);
    if (Math.min(...p.map((q) => q[1])) < L.y || Math.min(...p.map((q) => q[2])) < L.z[0] || Math.max(...p.map((q) => q[2])) > L.z[1] || Math.abs(c[0]) > 0.8 || n[0] * c[0] + n[1] * (c[1] - 0.95) + n[2] * (c[2] + 0.35) <= 0) continue;
    for (const v of [t[0], t[2], t[1]]) { o.T.push(o.P.length / 3); o.P.push(s.P[v * 3] * 0.955, s.P[v * 3 + 1] - 0.016, s.P[v * 3 + 2]); o.N.push(-s.N[v * 3], -s.N[v * 3 + 1], -s.N[v * 3 + 2]); o.U.push(0, 0); }
  }
}

/* ---------- scrierea ---------- */
function weld(o, uv, nq) {
  const ids = new Map(), P = [], N = [], U = [], T = [], idx = (v) => {
    const k = [0, 1, 2].map((j) => Math.round(o.P[v * 3 + j] * SCALE)).join() + '|' + [0, 1, 2].map((j) => Math.round(o.N[v * 3 + j] * nq)).join() + (uv ? '|' + Math.round(o.U[v * 2] * 4096) + ',' + Math.round(o.U[v * 2 + 1] * 4096) : '');
    let i = ids.get(k); if (i === undefined) { ids.set(k, i = P.length / 3); for (let j = 0; j < 3; j++) { P.push(o.P[v * 3 + j]); N.push(o.N[v * 3 + j]); } U.push(o.U[v * 2], o.U[v * 2 + 1]); } return i;
  };
  for (let i = 0; i < o.T.length; i += 3) { const a = idx(o.T[i]), b = idx(o.T[i + 1]), c = idx(o.T[i + 2]); if (a !== b && b !== c && a !== c) T.push(a, b, c); }
  return { ...o, P, N, U, T };
}
const parts = [], blob = []; let at = 0, tris = 0;
for (let o of [...bins.values()].sort((a, b) => (a.g + a.m < b.g + b.m ? -1 : 1))) {
  const uv = TEX.has(o.m), fine = ['paint', 'windows'].includes(o.m) || !!car.fine?.includes(o.m); o = weld(o, uv, fine ? 2000 : 127); const before = o.T.length / 3;
  const ratio = o.g === 'cabin' ? 1 : car.simplify?.[o.m];
  if (ratio && ratio < 1) { const attr = new Float32Array(o.N), [t] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(o.T), new Float32Array(o.P), 3, attr, 3, [0.35, 0.35, 0.35], null, Math.floor(o.T.length * ratio / 3) * 3, car.err?.[o.m] ?? 0.004, []); o.T = Array.from(t); o = weld(o, uv, fine ? 2000 : 127); }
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
