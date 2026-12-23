// Pregătește habitaclurile făcute de autorii modelelor: assets/<id>/cabin.bin, în același format ca car.bin.
// Rulare: node tools/build_cabins.mjs <id> <model.glb> [rădăcina proiectului]
// Cere aceleași pachete ca build_cars.mjs. Autorii și licențele (CC BY 4.0) sunt în README.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const [id, src, root = process.cwd()] = process.argv.slice(2), SCALE = 13000;
const inside = (c, x0, x1, y0, y1, z0, z1) => c.lo[0] >= x0 && c.hi[0] <= x1 && c.lo[1] >= y0 && c.hi[1] <= y1 && c.lo[2] >= z0 && c.hi[2] <= z1;

/* Axele jocului: +X stânga (șoferul), +Y sus, +Z înainte. `flip(piesă)` mută piesa pe partea cealaltă, pentru modelele cu volanul pe dreapta.
   `wheel` e locul și înclinarea volanului. piece(material, piesă, nod) întoarce [grup, material] sau null; paint(centrul triunghiului, normala, material, piesă) poate schimba materialul triunghiului. */
const side = (x, c, half) => Math.abs(Math.abs(x) - c) < half;
/** Pielea sau stofa scaunului: mijlocul pe o parte, marginile pe alta. */
const seams = (c, y0, z1, x, half) => c.lo[1] > y0 && c.hi[2] < z1 && c.hi[2] - c.lo[2] > 0.1 ? [x - half, x + half, -x - half, -x + half] : [];
const seatOf = ([x, y, z], n, c, half) => side(x, c, half) && (n[2] > 0.25 || n[1] > 0.45) ? 'grey' : 'dark2';
const RECIPES = {
  // „BMW 3 Series (F30)” de szymonpasterczyk (Merc_TV): bordul e cu volanul pe dreapta, volanul e deja pe stânga
  f30: {
    map: ([x, y, z]) => [-z, y - 0.0148, x], flip: (c) => !inside(c, 0.14, 0.54, 0.72, 1.1, 0.19, 0.37), ratio: 0.36, err: 0.004, wheel: [[0.34, 0.908, 0.279], 0.35], keep: { cabWheel: 0.72 }, cuts: (c) => c.lo[2] < -0.8 ? seams(c, 0.38, -0.4, 0.33, 0.17) : seams(c, 0.38, 0.37, 0.343, 0.135),
    piece(m, c, node) {
      if (m === 'headliner') return ['shell', 'headliner'];
      if (m === 'under' || m !== 'interior') return /trim|satin/.test(m) && inside(c, -0.7, 0.7, 0.7, 0.83, -1, 0.4) && c.n > 20 ? ['shell', 'alu'] : null;
      if (inside(c, 0.14, 0.54, 0.72, 1.1, 0.19, 0.37)) return ['cabWheel', 'leather'];
      if (inside(c, -0.14, 0.14, 1.2, 1.3, 0.17, 0.24)) return null; // oglinda: jocul o are pe a lui
      if (inside(c, -0.04, 0.04, 0.67, 0.78, 0.23, 0.31)) return null; // și schimbătorul
      return ['shell', 'soft'];
    },
    paint([g, m], o, n, c, mat) {
      const [x, y, z] = o, ax = Math.abs(x);
      if (g === 'cabWheel') { const u = x - 0.34, v = (y - 0.908) * 0.939 + (z - 0.279) * 0.343, r = Math.hypot(u, v); return [g, r > 0.148 ? 'leather' : r < 0.068 ? 'soft2' : v < -0.05 && Math.abs(u) < 0.034 ? 'gloss' : Math.abs(u) > 0.075 && Math.abs(v) < 0.045 ? 'piano' : 'soft2']; }
      if (m === 'headliner' || mat !== 'interior') return [g, m];
      const big = c.n > 3000;
      if (big && c.lo[1] > 0.8 && c.hi[1] > 1.4) return [g, y < 1.02 && n[1] > 0.4 ? 'soft2' : 'headliner'];
      if (c.hi[2] < -0.05 && c.lo[1] > 0.38 || inside(c, -0.61, 0.61, 0.38, 0.56, -0.2, 0.36)) return [g, z < -0.5 ? seatOf(o, n, 0.33, 0.17) : seatOf(o, n, 0.343, 0.135)];
      if (ax > 0.55 && z < 0.63 && c.lo[2] < 0.45 && !(big && z > 0.4)) return [z < 0.62 && z > -0.36 && x > 0 ? 'cabDoor' : g, y > 0.86 ? 'soft' : c.n < 260 ? 'piano' : y > 0.62 && y < 0.8 ? 'dark2' : 'soft2'];
      if (z > 0.5 && ax < 0.1 && y > 0.94 && y < 1.07 && n[2] < -0.8) return [g, 'gloss'];
      if (x > 0.17 && x < 0.51 && y > 0.86 && z > 0.525 && n[2] < -0.7) return [g, 'dark'];
      if (ax < 0.17 && y > 0.735 && y < 0.93 && z < 0.5) return [g, y > 0.838 || c.n < 700 ? 'piano' : 'gloss'];
      if (c.n < 700 && y > 0.7) return [g, y > 1.15 ? 'headliner' : 'piano'];
      if (ax < 0.17 && y < 0.735 && z < 0.5) return [g, c.n < 700 ? 'piano' : n[1] > 0.75 && y > 0.6 ? 'decor' : 'soft2'];
      return [g, y < 0.36 ? 'carpet' : y > 0.8 ? 'soft' : 'soft2'];
    },
  },
  // „BMW 3 Series (E90) 2004-2012” de szymonpasterczyk734: tot habitaclul e oglindit, ca volanul să ajungă pe stânga
  e90: {
    map: ([x, y, z]) => [z - 1, y, 2.136 - x], flip: () => true, ratio: 0.36, err: 0.004, seat: [[0.1, 0.66, -0.75, 0.42], [0.405, 0.03, 0.22]], wheel: [[0.366, 0.877, 0.299], 0.35], keep: { cabWheel: 0.8 }, cuts: (c) => c.n < 4000 ? [] : c.lo[2] < -1 ? seams(c, 0.3, -0.4, 0.33, 0.18) : seams(c, 0.2, 0.31, 0.405, 0.14),
    piece(m, c) {
      if (inside(c, -0.14, 0.14, 1.15, 1.35, 0.1, 0.3) || inside(c, -0.05, 0.05, 0.57, 0.7, 0.14, 0.21)) return null; // oglinda și maneta schimbătorului
      if (/^interior/.test(m)) return m === 'interior_1' && inside(c, 0.17, 0.56, 0.7, 1.08, 0.18, 0.35) && c.n > 1000 ? ['cabWheel', 'leather'] : ['shell', m];
      return m === 'aluminium' && inside(c, -0.76, 0.76, 0.2, 1.3, -1.4, 0.8) ? ['shell', 'alu'] : null;
    },
    paint([g, m], o, n, c) {
      const [x, y, z] = o, ax = Math.abs(x);
      if (g === 'cabWheel') { const u = x - 0.366, v = (y - 0.877) * 0.939 + (z - 0.299) * 0.343, r = Math.hypot(u, v); return [g, r > 0.15 ? 'leather' : v < -0.075 && Math.abs(u) < 0.05 ? 'decor' : 'soft2']; }
      const door = g === 'shell' && ax > 0.55 && z < 0.72 && z > -0.36 && x > 0 && y < 0.95 && c.lo[2] > -1.4 && c.n > 200; const G = door && (c.lo[0] > 0.5) ? 'cabDoor' : g;
      if (m === 'alu') return [G, 'alu'];
      if (m === 'interior_1' && c.lo[2] > 0.28 && !(ax > 0.58 && c.n < 5000) || c.n > 10000) g = 'cabDash'; // bordul stă separat: alte mașini iau doar scaunele, ușile și podeaua
      if (m === 'interior_1') { if (c.n > 5000) return [g, n[2] < -0.8 && x > 0.18 && x < 0.55 && y > 0.86 && z > 0.53 ? 'dark' : y < 0.86 && z < 0.46 ? (y < 0.803 && ax < 0.16 ? 'dark' : 'decor') : 'soft']; return [g, inside(c, 0.05, 0.1, 0.38, 0.55, -0.3, 0.02) || inside(c, -0.1, 0.1, 0.5, 0.6, 0.05, 0.26) ? 'leather' : y > 0.94 && ax > 0.6 ? 'soft' : 'piano']; }
      if (c.lo[1] > 0.2 && c.hi[2] < 0.31 && c.n > 300 && c.lo[0] < c.hi[0] && (c.n > 4000 || c.lo[1] > 0.95) && !(c.lo[0] > 0.52)) return [g, z < -0.6 || c.lo[2] < -1 ? seatOf(o, n, 0.33, 0.18) : seatOf(o, n, 0.405, 0.14)];
      if (c.hi[1] > 1.3) return [G, c.hi[1] > 1.4 ? (y < 0.5 ? 'carpet' : y < 0.95 ? 'soft2' : 'headliner') : y > 0.95 ? 'headliner' : y > 0.86 ? 'soft' : y > 0.62 && y < 0.8 ? 'dark2' : 'soft2'];
      return [G === 'shell' ? g : G, 'soft2'];
    },
  },
  // „Volkswagen Golf MK4” de szymonpasterczyk734; volanul din model e prea colțuros, îl desenează jocul
  golf4: {
    map: ([x, y, z]) => [x, y, z + 0.2535], ratio: 1, cuts: (c) => c.n > 900 ? [0.5, 0.16, -0.5, -0.16] : c.n > 500 && c.hi[1] < 0.95 ? seams(c, 0.2, 0.44, 0.3635, 0.13) : [],
    piece(m, c, node) {
      if (inside(c, 0.2, 0.53, 0.69, 1.02, 0.31, 0.47) || inside(c, -0.12, 0.12, 1.17, 1.3, 0.34, 0.45)) return null;
      return /^Golf4_(int|ints)$/.test(m) ? ['shell', m] : m === 'chrome' && !/wheel/.test(node) && inside(c, -0.76, 0.76, 0.2, 1.17, -1.4, 0.8) && !inside(c, 0.28, 0.45, 0.7, 1, 0.2, 0.5) ? ['shell', 'chrome'] : null;
    },
    paint([g, m], o, n, c) {
      const [x, y, z] = o, ax = Math.abs(x);
      if (m === 'Golf4_ints') return [g, 'gloss']; const G = ax > 0.5 && x > 0 && z > -0.395 && z < 0.77 && c.lo[2] > -0.4 ? 'cabDoor' : g; if (m === 'chrome') return [G, m];
      if (c.n > 900) return [g, y > 0.93 ? 'headliner' : y < 0.46 ? 'carpet' : ax < 0.15 && z > -0.45 ? 'soft2' : z < -0.55 ? seatOf(o, n, 0.33, 0.17) : 'soft2'];
      if (c.n === 594 || c.n === 590 || c.n === 82) return [g, seatOf(o, n, 0.3635, 0.13)];
      if (c.hi[2] > 0.76 && c.lo[2] < -0.3 && c.lo[2] > -0.5) return [G, y > 0.9 ? 'headliner' : y > 0.64 && y < 0.8 && ax < 0.74 ? 'grey' : 'soft2'];
      if (c.n === 628) return [g, y > 0.8 ? 'soft' : 'soft2']; if (c.lo[2] > 0.55 && ax < 0.55 && ax > 0.2 && y > 0.8) return [g, 'dark'];
      return [G, y > 1.1 ? 'headliner' : c.n < 40 && y > 0.5 ? 'piano' : 'soft2'];
    },
  },
};
const R = RECIPES[id]; if (!R) throw new Error('habitaclu necunoscut: ' + id);
await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(src);
const count = {}, bins = new Map(), bin = (g, m) => { const k = g + ' ' + m; if (!bins.has(k)) bins.set(k, { g, m, P: [], N: [], T: [] }); return bins.get(k); };

function pieces(P, T) {
  const ids = new Map(), w = new Int32Array(P.length / 3); for (let i = 0; i < w.length; i++) { const k = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`; if (!ids.has(k)) ids.set(k, ids.size); w[i] = ids.get(k); }
  const up = Int32Array.from({ length: ids.size }, (_, i) => i), find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < T.length; i += 3) { const a = find(w[T[i]]); up[find(w[T[i + 1]])] = a; up[find(w[T[i + 2]])] = a; }
  const out = new Map(); for (let i = 0; i < T.length; i += 3) { const r = find(w[T[i]]); let c = out.get(r); if (!c) out.set(r, c = { T: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); for (let j = 0; j < 3; j++) { const v = T[i + j]; c.T.push(v); for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], P[v * 3 + k]); c.hi[k] = Math.max(c.hi[k], P[v * 3 + k]); } } }
  return [...out.values()];
}

const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], lerp = (a, b, t) => a + (b - a) * t, unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix(), at = (e) => R.map([0, 1, 2].map((k) => M[k] * e[0] + M[4 + k] * e[1] + M[8 + k] * e[2] + M[12 + k])), O = at([0, 0, 0]);
  const B = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => at(e).map((v, k) => v - O[k])), C = [X(B[1], B[2]), X(B[2], B[0]), X(B[0], B[1])], sg = dot(B[0], C[0]) < 0 ? -1 : 1;
  for (const p of mesh.listPrimitives()) {
    const a = p.getAttribute('POSITION'), b = p.getAttribute('NORMAL'), n = a.getCount(), P = new Float64Array(n * 3), N = new Float64Array(n * 3), e = [], mat = p.getMaterial()?.getName() || '';
    for (let i = 0; i < n; i++) { a.getElement(i, e); P.set(at(e), i * 3); if (b) { b.getElement(i, e); N.set(unit([0, 1, 2].map((k) => (C[0][k] * e[0] + C[1][k] * e[1] + C[2][k] * e[2]) * sg)), i * 3); } }
    const T = p.getIndices() ? Array.from(p.getIndices().getArray()) : Array.from({ length: n }, (_, i) => i), V = (A, v) => [A[v * 3], A[v * 3 + 1], A[v * 3 + 2]];
    for (const c of pieces(P, T)) {
      const s = R.flip?.(c) ? -1 : 1; if (s < 0) [c.lo[0], c.hi[0]] = [-c.hi[0], -c.lo[0]]; c.n = c.T.length / 3; const r = R.piece(mat, c, node.getName()); if (!r) continue;
      const w = { P: [], N: [], T: [] }; // piesa, în axele jocului
      for (let i = 0; i < c.T.length; i += 3) {
        const t = c.T.slice(i, i + 3), q = t.map((v) => V(P, v)), f = X(q[1].map((v, k) => v - q[0][k]), q[2].map((v, k) => v - q[0][k])); if (Math.hypot(...f) < 1e-12) continue; const nn = t.map((v) => b ? V(N, v) : unit(f)), sum = [0, 1, 2].map((k) => nn[0][k] + nn[1][k] + nn[2][k]);
        const turned = dot(f, sum) < 0 !== s < 0; for (const j of turned ? [0, 2, 1] : [0, 1, 2]) { w.T.push(w.P.length / 3); w.P.push(q[j][0] * s, q[j][1], q[j][2]); w.N.push(nn[j][0] * s, nn[j][1], nn[j][2]); }
      }
      const l = thin(weld(w), R.keep?.[r[0]] ?? R.ratio), before = c.T.length / 3; count[r[0]] = (count[r[0]] || 0) + before;
      for (const x of R.cuts?.(c) || []) slice(l, x);
      for (let i = 0; i < l.T.length; i += 3) { // fiecare triunghi își primește materialul după loc
        const t = l.T.slice(i, i + 3), o0 = [0, 1, 2].map((k) => (l.P[t[0] * 3 + k] + l.P[t[1] * 3 + k] + l.P[t[2] * 3 + k]) / 3), fn = unit([0, 1, 2].map((k) => l.N[t[0] * 3 + k] + l.N[t[1] * 3 + k] + l.N[t[2] * 3 + k])), [g, m] = R.paint?.(r, o0, fn, c, mat) || r; if (!m) continue;
        const o = bin(g, m), W = g === 'cabWheel' && R.wheel, turn = (v, O) => { if (!W) return v; const y = v[1] - O[1], z = v[2] - O[2], C = Math.cos(W[1]), S = Math.sin(W[1]); return [v[0] - O[0], y * C + z * S, z * C - y * S]; }; // volanul stă în jurul axului lui, ca să se poată roti
        for (const v of t) { o.T.push(o.P.length / 3); o.P.push(...turn(V(l.P, v), W && W[0])); o.N.push(...turn(V(l.N, v), [0, 0, 0])); }
      }
    }
  }
}
/** Taie triunghiurile în dreptul unui plan x = X, ca linia dintre două materiale să iasă dreaptă. */
function slice(o, X) {
  const T = [], mid = (a, b) => { const t = (X - o.P[a * 3]) / (o.P[b * 3] - o.P[a * 3]), n = unit([0, 1, 2].map((k) => lerp(o.N[a * 3 + k], o.N[b * 3 + k], t))), i = o.P.length / 3; o.P.push(...[0, 1, 2].map((k) => lerp(o.P[a * 3 + k], o.P[b * 3 + k], t))); o.N.push(...n); return i; };
  for (let i = 0; i < o.T.length; i += 3) {
    const t = o.T.slice(i, i + 3), d = t.map((v) => o.P[v * 3] - X); if (d.every((v) => v >= -1e-5) || d.every((v) => v <= 1e-5)) { T.push(...t); continue; }
    const A = [], B = []; t.forEach((v, j) => { const w = t[(j + 1) % 3], e = d[(j + 1) % 3]; (d[j] >= 0 ? A : B).push(v); if (d[j] >= 0 !== e >= 0) { const m = mid(v, w); A.push(m); B.push(m); } }); for (const q of [A, B]) for (let j = 1; j + 1 < q.length; j++) T.push(q[0], q[j], q[j + 1]);
  } o.T = T;
}
function thin(o, k) {
  if (!(k < 1) || o.T.length < 90) return o; const [t] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(o.T), new Float32Array(o.P), 3, new Float32Array(o.N), 3, [0.3, 0.3, 0.3], null, Math.floor(o.T.length * k / 3) * 3, R.err / Math.max(0.05, MeshoptSimplifier.getScale(new Float32Array(o.P), 3)), ['Prune']); return { ...o, T: Array.from(t) };
}
function weld(o) {
  const ids = new Map(), P = [], N = [], T = [], idx = (v) => { const k = [0, 1, 2].map((j) => Math.round(o.P[v * 3 + j] * SCALE)).join() + '|' + [0, 1, 2].map((j) => Math.round(o.N[v * 3 + j] * 40)).join(); let i = ids.get(k); if (i === undefined) { ids.set(k, i = P.length / 3); for (let j = 0; j < 3; j++) { P.push(o.P[v * 3 + j]); N.push(o.N[v * 3 + j]); } } return i; };
  for (let i = 0; i < o.T.length; i += 3) { const a = idx(o.T[i]), b = idx(o.T[i + 1]), c = idx(o.T[i + 2]); if (a !== b && b !== c && a !== c) T.push(a, b, c); } return { ...o, P, N, T };
}
/** Scrie grupurile în formatul compact citit de unpack() din src/car.js. */
function write(list, file) {
  const parts = [], blob = []; let at = 0, tris = 0;
  for (let o of list) {
    o = weld(o); const n = o.P.length / 3; if (n > 65535) throw new Error(`${o.g} ${o.m}: prea multe puncte (${n})`);
    const buf = [Buffer.from(Int16Array.from({ length: n * 4 }, (_, i) => i % 4 === 3 ? 0 : Math.round(o.P[(i >> 2) * 3 + i % 4] * SCALE)).buffer), Buffer.from(Int8Array.from({ length: n * 4 }, (_, i) => i % 4 === 3 ? 0 : Math.round(o.N[(i >> 2) * 3 + i % 4] * 127)).buffer), Buffer.from(Uint16Array.from(o.T).buffer)];
    let len = buf.reduce((s, b) => s + b.length, 0); if (len % 4) { buf.push(Buffer.alloc(4 - len % 4)); len += 4 - len % 4; }
    parts.push({ g: o.g, m: o.m, v: n, i: o.T.length, uv: 0, fine: 0, at }); blob.push(...buf); at += len; tris += o.T.length / 3; console.log(o.g, o.m, o.T.length / 3);
  }
  let head = Buffer.from(JSON.stringify({ scale: SCALE, parts })); head = Buffer.concat([head, Buffer.alloc((4 - (head.length + 4) % 4) % 4, ' ')]); const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.concat([len, head, ...blob])); console.log(path.basename(file), Math.round((at + head.length) / 1024), 'KB,', tris, 'triunghiuri');
}
const sorted = [...bins.values()].sort((a, b) => (a.g + a.m < b.g + b.m ? -1 : 1));
write(sorted, path.join(root, 'assets', id, 'cabin.bin')); console.log('din', JSON.stringify(count));
if (R.seat) { // scaunul șoferului, singur, cu mijlocul în origine: îl folosesc mașinile cu habitaclul din cod
  const [[x0, x1, z0, z1], O] = R.seat, out = [];
  for (const o of sorted) {
    if (o.g !== 'shell' || !['grey', 'dark2'].includes(o.m)) continue; const T = [], fits = (v) => { const [x, y, z] = o.P.slice(v * 3, v * 3 + 3); return x > x0 && x < x1 && z > z0 && z < z1 && (z > -0.5 || y > 0.62); }; for (let i = 0; i < o.T.length; i += 3) if (o.T.slice(i, i + 3).every(fits)) T.push(...o.T.slice(i, i + 3));
    out.push({ ...o, g: 'seat', P: o.P.map((v, i) => v - O[i % 3]), T });
  }
  write(out, path.join(root, 'assets', 'seat', 'seat.bin'));
}
