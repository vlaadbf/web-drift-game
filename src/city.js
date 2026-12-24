// Lumea deschisă, construită pe pătrate de 128 m în jurul jucătorului. Merge cu un singur fișier (un oraș sau o stradă, din assets/city)
// sau cu tot județul Constanța (assets/judet, tools/build_judet.py), din care careurile de 2 km se descarcă din mers.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { Kit, lerp } from './geo.js';
import { balconies, look, walls } from './blocks.js';
import { facadeMaterial, LAYER as L } from './facades.js';
import { deckMesh, fenceMesh, pylons, railMesh, railTexture, signMesh, vineGeometry } from './countryside.js';
import { FIELD_GLSL, horizon, turbines } from './horizon.js';
import { landmark } from './landmarks.js';
import { canvasTexture, NOISE, NOISE_GLSL, rng } from './textures.js';
import { CLEARED, lampGlow, NIGHT_SNOW, nightSky, skyMaterial, snowOn, SUN, treeKit, WIND } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const CH = 128, FN = 131, IN = 262, PAD = 1; // pătratul de oraș; câmpul de distanțe la 1 m; imaginea suprafețelor la 0,5 m
const CELL = 16;

export async function loadCity(name) { const r = await fetch(new URL(`../assets/city/${name}.json`, import.meta.url)); if (!r.ok) throw new Error('Harta lipsește'); return r.json(); }

const undelta = (a, ox, oz) => { const o = new Array(a.length / 2); let x = 0, z = 0; for (let i = 0; i < o.length; i++) { x += a[i * 2]; z += a[i * 2 + 1]; o[i] = [ox + x / 10, oz + z / 10]; } return o; };
const pairs = (a) => { const o = new Array(a.length / 2); for (let i = 0; i < o.length; i++) o[i] = [a[i * 2] / 10, a[i * 2 + 1] / 10]; return o; };
const bounds = (P) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, z] of P) { if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > d) d = z; } return [a, b, c, d]; };
const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** Județul: imaginea de ansamblu; careurile vin pe rând, din `tile`. */
export async function loadCounty() {
  const get = async (n) => { const r = await fetch(new URL(`../assets/judet/${n}.json`, import.meta.url)); if (!r.ok) throw new Error('Harta lipsește'); return r.json(); }, D = await get('judet'), nx = D.grid[0].length * 16 + 1; let v = 0;
  D.h = Float32Array.from(D.dem, (d, i) => { if (i % nx === 0) v = 0; v += d; return v / 5; }); D.dem = null; D.nx = nx; D.nz = D.h.length / nx; D.tile = (i, j) => get(i + '_' + j); return D;
}

/** Vârfuri adunate direct în liste: mult mai rapid decât unirea a mii de geometrii mici. */
export class Buf {
  constructor() { this.p = []; this.n = []; this.u = []; this.f = []; this.i = []; }
  quad(a, b, c, d, n, uv, f) { const k = this.p.length / 3; for (const v of [a, b, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.f.push(f[0], f[1], f[2], f[3]); } this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  tri(a, b, c, uv, f) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], q = c[0] - a[0], w = c[1] - a[1], e = c[2] - a[2], n = [y * e - z * w, z * q - x * e, x * w - y * q], l = Math.hypot(...n) || 1, k = this.p.length / 3; [a, b, c].forEach((v, i) => { this.p.push(v[0], v[1], v[2]); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(uv[i][0], uv[i][1]); this.f.push(f[0], f[1], f[2], f[3]); }); this.i.push(k, k + 1, k + 2); }
  box(x, y, z, w, h, d, ang, f, lay = L.plain) { // cutie rotită, fără fața de jos
    const c = Math.cos(ang), s = Math.sin(ang), g = [f[0], f[1], f[2], lay], P = (l, q, v) => [x + l * c + q * s, y + v, z - l * s + q * c], W = w / 2, D = d / 2;
    for (const [l0, q0, l1, q1, n] of [[-W, D, W, D, [s, 0, c]], [W, D, W, -D, [c, 0, -s]], [W, -D, -W, -D, [-s, 0, -c]], [-W, -D, -W, D, [-c, 0, s]]]) this.quad(P(l0, q0, 0), P(l1, q1, 0), P(l1, q1, h), P(l0, q0, h), n, [0, 0.4, 1, 0.9], g);
    this.quad(P(-W, D, h), P(W, D, h), P(W, -D, h), P(-W, -D, h), [0, 1, 0], [0, 0.4, 1, 0.9], g);
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.n, (v) => v * 127), 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('fac', new THREE.BufferAttribute(Uint8Array.from(this.f), 4, true)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

const PASTEL = [[238, 226, 196], [236, 214, 170], [226, 205, 180], [240, 238, 230], [214, 224, 226], [232, 196, 164], [222, 222, 206], [238, 206, 178], [206, 214, 200], [244, 236, 214]];
const SIGNS = ['FARMACIE', 'COVRIGI', 'CAFEA', 'PÂINE CALDĂ', 'FLORI', 'SHAORMA', 'COAFOR', 'MAGAZIN MIXT', 'PIZZA', 'OPTICĂ', 'PENSIUNE', 'PESCĂRIE', 'LIBRĂRIE', 'GELATO', 'BIJUTERIE', 'PATISERIE',
  'RESTAURANT', 'BAR', 'ALIMENTARĂ', 'PRIMĂRIA', 'ȘCOALA', 'GRĂDINIȚA', 'VULCANIZARE', 'PIESE AUTO', 'MATERIALE CONSTRUCȚII', 'VETERINAR', 'DISPENSAR', 'BENZINĂRIE', 'BIBLIOTECA', 'NOTAR', 'MĂCELĂRIE', 'STOMATOLOG'];

export function createCity(renderer, Q, T, night, map, D) {
  const VILLAGE = map.data === 'topraisar', COUNTY = !!D.grid, SEA = D.level ?? 0, /* înălțimea mării; la curse, zero e asfaltul */ TL = 2048, ST = D.half ? D.dem.step : 16, group = new THREE.Group(), S = (o) => new THREE.MeshStandardMaterial(o), RANGE = night ? 250 : Q.lod ? 420 : 500, NEAR = night ? 170 : Q.lod ? 175 : 210;
  const [HX, HZ] = D.half || [0, 0], BX = COUNTY ? 0 : -HX, BZ = COUNTY ? 0 : -HZ; // colțul pătratului (0, 0)

  /* ---------- careuri: 0 lipsă, 1 se descarcă, 2 se așază în indexuri, 3 gata ---------- */
  const tiles = new Map(), chunks = new Map(), grid = new Map(), nodes = new Map(), roads = [];
  const char = (i, j) => COUNTY ? D.grid[j - D.j0]?.[i - D.i0] || '.' : i || j ? '.' : 'x';
  const tileKey = (i, j) => (i + 500) * 1000 + j + 500, newTile = (i, j) => ({ i, j, x0: COUNTY ? i * TL : -HX, z0: COUNTY ? j * TL : -HZ, w: COUNTY ? TL : HX * 2, d: COUNTY ? TL : HZ * 2, state: 0, chunks: new Set(), cells: new Set(), nodes: new Set(), sea: [], coast: [] });
  let last = null; // aproape toate întrebările cad în același careu
  const tileAt = (x, z) => { if (last && x >= last.x0 && z >= last.z0 && x < last.x0 + last.w && z < last.z0 + last.d) return last; const t = COUNTY ? tiles.get(tileKey(Math.floor(x / TL), Math.floor(z / TL))) : tiles.get(tileKey(0, 0)); if (!t || x < t.x0 || z < t.z0 || x > t.x0 + t.w || z > t.z0 + t.d) return null; return last = t; };
  const chunkKey = (i, j) => (i + 5000) * 10000 + j + 5000;
  const chunk = (i, j, make) => { const k = chunkKey(i, j); let c = chunks.get(k); if (!c && make) { const x0 = i * CH + BX, z0 = j * CH + BZ; chunks.set(k, c = { i, j, x0, z0, roads: [], decks: [], near: [], own: [], park: [], green: [], paved: [], sand: [], paths: [], wood: [], vine: [], rails: [], trees: [], lamps: [], cars: [], cross: [], lights: [], stops: [], benches: [], signs: [], shops: [], level: 0, wl: SEA }); } return c; };
  const ready = (i, j) => { const x = i * CH + BX + CH / 2, z = j * CH + BZ + CH / 2, t = tileAt(x, z); return t ? t.state === 3 : COUNTY && char(Math.floor(x / TL), Math.floor(z / TL)) !== 'x'; };
  const chunkAt = (x, z) => { const t = tileAt(x, z); if (!t || t.state < 3) return null; const i = Math.floor((x - BX) / CH), j = Math.floor((z - BZ) / CH), c = chunk(i, j, true); c.t ||= t; return c; };

  /* ---------- relief: mașina calcă exact pe triunghiurile desenate ---------- */
  const mesh3 = (h, nx, u, v) => { const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * nx + i, A = h[k], d = h[k + 1], b0 = h[k + nx], c = h[k + nx + 1]; return a + b <= 1 ? A + (d - A) * a + (b0 - A) * b : c + (b0 - c) * (1 - a) + (d - c) * (1 - b); };
  const coarse = (x, z) => COUNTY ? mesh3(D.h, D.nx, Math.min(D.nx - 1.001, Math.max(0, x / CH - D.i0 * 16)), Math.min(D.nz - 1.001, Math.max(0, z / CH - D.j0 * 16))) : 0;
  const height = (x, z) => { const t = tileAt(x, z); if (!t || !t.h) return COUNTY || !tiles.size ? coarse(x, z) : height(Math.min(HX, Math.max(-HX, x)), Math.min(HZ, Math.max(-HZ, z))); return mesh3(t.h, t.nx, Math.min(t.nx - 1.0001, Math.max(0, (x - t.x0) / ST)), Math.min(t.nz - 1.0001, Math.max(0, (z - t.z0) / ST))); };
  const cityness = (i, j) => D.dens?.[j - D.j0 * 16]?.[i - D.i0 * 16] / 9 || 0, corner = (i, j) => (cityness(i, j) + cityness(i - 1, j) + cityness(i, j - 1) + cityness(i - 1, j - 1)) / 4;
  const wild = (x, z) => { if (!COUNTY) return 0; const u = x / CH, v = z / CH, i = Math.floor(u), j = Math.floor(v), k = lerp(lerp(corner(i, j), corner(i + 1, j), u - i), lerp(corner(i, j + 1), corner(i + 1, j + 1), u - i), v - j); return 1 - Math.min(1, Math.max(0, (k - 0.04) / 0.2)); };

  /* ---------- indexuri ---------- */
  const CK = (i, j) => (i + 40000) * 100000 + j + 40000;
  const into = (t, b, pad, o) => { o.t = t; for (let j = Math.floor((b[2] - pad - BZ) / CELL); j <= Math.floor((b[3] + pad - BZ) / CELL); j++) for (let i = Math.floor((b[0] - pad - BX) / CELL); i <= Math.floor((b[1] + pad - BX) / CELL); i++) { const k = CK(i, j); let l = grid.get(k); if (!l) grid.set(k, l = { b: [], s: [], c: [] }); t.cells.add(k); l[o.P ? 'b' : o.r ? 'c' : 's'].push(o); } };
  const cellAt = (x, z) => grid.get(CK(Math.floor((x - BX) / CELL), Math.floor((z - BZ) / CELL)));
  const solid = (t, x, z, a, hx, hz) => { const r = Math.hypot(hx, hz), o = { x, z, s: Math.sin(a), c: Math.cos(a), hx, hz }; into(t, [x - r, x + r, z - r, z + r], 3, o); return o; }, round = (t, x, z, r) => into(t, [x, x, z, z], 3, { x, z, r });
  /** Pune un obiect în toate pătratele pe care le atinge; `own` îl ține doar în careul lui, când și vecinul are o copie. */
  const spread = (t, b, pad, key, o, own) => { for (let j = Math.floor((b[2] - pad - BZ) / CH); j <= Math.floor((b[3] + pad - BZ) / CH); j++) for (let i = Math.floor((b[0] - pad - BX) / CH); i <= Math.floor((b[1] + pad - BX) / CH); i++) { const x = i * CH + BX, z = j * CH + BZ, mine = x >= t.x0 && z >= t.z0 && x < t.x0 + t.w && z < t.z0 + t.d; if (!mine && (own || !COUNTY)) continue; const c = chunk(i, j, true), l = c[key]; if (l[l.length - 1] !== o) l.push(o); t.chunks.add(c); } };
  function* index(t, F) { // așază datele careului, cu pauze, ca să nu sacadeze jocul
    const line = COUNTY ? (a) => undelta(a, t.x0, t.z0) : pairs, ox = COUNTY ? t.x0 : 0, oz = COUNTY ? t.z0 : 0, seed = COUNTY ? (t.i + 60) * 9001 + (t.j + 40) * 137 : 0; let n = 0;
    if (COUNTY) { const [st, dem] = F.dem, k = TL / st + 1, m = st / ST, h = t.h = new Float32Array(129 * 129), q = new Float32Array(k * k); t.nx = t.nz = 129; let a = 0, b = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const d = dem[j * k + i]; if (!i) { b += d; a = b; } else a += d; q[j * k + i] = a / 20; } for (let j = 0; j < 129; j++) for (let i = 0; i < 129; i++) { const u = Math.min(k - 1.0001, i / m), v = Math.min(k - 1.0001, j / m); h[j * 129 + i] = m === 1 ? q[j * k + i] : mesh3(q, k, u, v); } yield; } else { t.nx = F.dem.nx; t.nz = F.dem.nz; t.h = Float32Array.from(F.dem.h, (v) => v / 20); }
    for (const [id, R] of (F.roads || []).entries()) {
      const [a, b, k, w, one, name] = R, fl = COUNTY ? R[6] : 0; let P = line(R[COUNTY ? 8 : 6]), H = R[9]; { const n = P.length - 1, keep = P.map((p, i) => i === 0 || i === n || (Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) > 0.6 && Math.hypot(p[0] - P[n][0], p[1] - P[n][1]) > 0.6)); if (keep.includes(false)) { P = P.filter((_, i) => keep[i]); H = H?.filter((_, i) => keep[i]); } } // punctele lipite între ele ar da direcții false
      const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const r = { id: id + seed, a, b, k, w: w / 10, one: one & 1, lanes: one >> 1 & 15, ahead: one >> 5, name: F.names[name], P, s, len: s[s.length - 1], t, open: !!(fl & 1), dirt: !!(fl & 8), bridge: !!(fl & 2), vl: COUNTY ? R[7] : 50, y: H && H.map((v) => v / 20 + 0.04) };
      if (!COUNTY) roads.push(r); for (const q of b === a ? [a] : [a, b]) { let l = nodes.get(q); if (!l) nodes.set(q, l = []); l.push(r); t.nodes.add(q); }
      for (let i = 1; i < P.length; i++) { const e = bounds([P[i - 1], P[i]]); spread(t, e, 24, 'roads', r); if (r.y) spread(t, e, 16, 'decks', r); } if (++n % 120 === 0) yield;
    }
    for (const [id, [st, fl, pts, lm]] of (F.buildings || []).entries()) { let P = line(pts); if (area(P) < 0) P.reverse(); const b = { id: id + seed, st, fl, lm, P, box: bounds(P), t }; spread(t, b.box, 45, 'near', b); into(t, b.box, 2.5, b); const i = Math.floor(((b.box[0] + b.box[1]) / 2 - BX) / CH), j = Math.floor(((b.box[2] + b.box[3]) / 2 - BZ) / CH), c = chunk(i, j, true); t.chunks.add(c); c.own.push(b); if (++n % 90 === 0) yield; }
    // P e parcurs astfel încât în afara clădirii să fie direcția (dz, -dx)
    for (const [key, list] of [['park', F.parking], ['green', F.green], ['paved', F.paved], ['sand', F.sand], ['wood', F.wood], ['vine', F.vine]]) for (const p of list || []) { const P = line(p); P.t = t; spread(t, bounds(P), 14, key, P, true); if (++n % 60 === 0) yield; }
    for (const p of F.paths || []) { const P = line(p); P.t = t; spread(t, bounds(P), 3, 'paths', P); }
    for (const [p, y, br] of F.rails || []) { const P = line(p), o = { P, y: y && y.map((v) => v / 20 + 0.04), br, t }; for (let i = 1; i < P.length; i++) spread(t, bounds([P[i - 1], P[i]]), 0, 'rails', o, true); }
    t.sea = (F.sea || []).map((rings) => rings.map(line)); for (const rings of t.sea) for (const R of rings) for (let i = 0; i < R.length; i++) t.coast.push([R[i], R[(i + 1) % R.length]]);
    for (let i = 0; i < (F.wl || []).length; i += 2) { const k = F.wl[i], c = chunk(t.i * 16 + (k & 15), t.j * 16 + (k >> 4), true); c.wl = F.wl[i + 1] / 20; t.chunks.add(c); } yield;
    const put = (key, m, f) => { const a = F[key] || []; for (let i = 0; i < a.length; i += m) { const x = ox + a[i] / 10, z = oz + a[i + 1] / 10, c = chunk(Math.floor((x - BX) / CH), Math.floor((z - BZ) / CH), true), o = f(x, z, a, i); o.t = t; c[key].push(o); t.chunks.add(c); } }, spot = (x, z, a, i) => [x, z, a[i + 2] / 100];
    put('trees', 3, (x, z, a, i) => { round(t, x, z, 0.2); return COUNTY ? [x, z, a[i + 2] & 1, (a[i + 2] >> 1) * 2] : [x, z, a[i + 2]]; }); yield; put('lamps', 3, (x, z, a, i) => { round(t, x, z, 0.12); const q = a[i + 2] / 100; return [x, z, q % 10, q >= 10 || VILLAGE]; }); put('shops', 3, (x, z, a, i) => [x, z, a[i + 2] / 100 % 10, Math.floor(a[i + 2] / 1000)]); put('lights', 3, (x, z, a, i) => { round(t, x, z, 0.1); return spot(x, z, a, i); }); put('cars', 3, (x, z, a, i) => { solid(t, x, z, a[i + 2] / 100, 0.86, 2.1); return spot(x, z, a, i); }); yield;
    put('stops', 3, (x, z, a, i) => { const q = a[i + 2] / 100; solid(t, x + Math.sin(q) * -0.7, z + Math.cos(q) * -0.7, q, 1.9, 0.12); return [x, z, q]; }); put('benches', 3, spot); put('cross', 4, (x, z, a, i) => [x, z, a[i + 2] / 100, a[i + 3] / 10]);
    put('signs', 5, (x, z, a, i) => { round(t, x, z, 0.06); return [x, z, a[i + 2] / 100, a[i + 3], a[i + 3] === 5 || a[i + 3] === 6 ? F.names[a[i + 4]] : a[i + 4]]; });
    if (F.wires) { yield; t.group = pylons(t, F.wires, height, night); for (const [x, z, r] of t.group.userData.feet) round(t, x, z, r); group.add(t.group); }
    if (COUNTY) for (let i = 0; i < D.turbines.length; i += 2) { const x = D.turbines[i], z = D.turbines[i + 1]; if (x >= t.x0 && z >= t.z0 && x < t.x0 + TL && z < t.z0 + TL) round(t, x, z, 2.3); }
    for (const c of t.chunks) if (c.x0 >= t.x0 && c.z0 >= t.z0 && c.x0 < t.x0 + t.w && c.z0 < t.z0 + t.d) c.t = t; t.state = 3; seen = null;
  }
  const KEYS = ['roads', 'decks', 'near', 'own', 'park', 'green', 'paved', 'sand', 'paths', 'wood', 'vine', 'rails', 'trees', 'lamps', 'cars', 'cross', 'lights', 'stops', 'benches', 'signs', 'shops'];
  function forget(t) {
    const other = (o) => o.t !== t; for (const c of t.chunks) { if (c.level) drop(c, true); let n = 0; for (const k of KEYS) { if (c[k].length) c[k] = c[k].filter(other); n += c[k].length; } if (c.t === t) { c.t = c.folk = null; c.wild = false; c.fences = null; } if (!n && !c.t) chunks.delete(chunkKey(c.i, c.j)); }
    for (const k of t.cells) { const l = grid.get(k); if (!l) continue; l.b = l.b.filter(other); l.s = l.s.filter(other); l.c = l.c.filter(other); if (!l.b.length && !l.s.length && !l.c.length) grid.delete(k); }
    for (const n of t.nodes) { const l = nodes.get(n)?.filter(other); if (l?.length) nodes.set(n, l); else nodes.delete(n); }
    if (t.group) { t.group.traverse((o) => { o.isInstancedMesh && o.dispose(); o.userData.own && o.geometry.dispose(); }); t.group.removeFromParent(); } tiles.delete(tileKey(t.i, t.j)); if (last === t) last = null;
  }
  const away = (t, x, z) => Math.max(t.x0 - x, x - t.x0 - t.w, t.z0 - z, z - t.z0 - t.d, 0); let queue = [], fails = 0;
  function fetchTiles(x, z) {
    if (!COUNTY) return; const R = 1000; for (const t of [...tiles.values()]) if (t.state === 3 && away(t, x, z) > 1900) forget(t);
    const L = []; for (let j = Math.floor((z - R) / TL); j <= Math.floor((z + R) / TL); j++) for (let i = Math.floor((x - R) / TL); i <= Math.floor((x + R) / TL); i++) if (char(i, j) === 'x' && !tiles.has(tileKey(i, j))) { const t = newTile(i, j); if (away(t, x, z) < R) L.push(t); }
    L.sort((a, b) => away(a, x, z) - away(b, x, z)); for (const t of L) { t.state = 1; tiles.set(tileKey(t.i, t.j), t); D.tile(t.i, t.j).then((F) => { fails = 0; if (tiles.get(tileKey(t.i, t.j)) !== t) return; t.state = 2; queue.push([t, index(t, F)]); }, () => { fails++; setTimeout(() => { if (tiles.get(tileKey(t.i, t.j)) === t) tiles.delete(tileKey(t.i, t.j)); seenT = null; }, 1500); }); }
  }
  let seenT = null, seen = null;
  if (!COUNTY) { const t = newTile(0, 0); tiles.set(tileKey(0, 0), t); for (const _ of index(t, D)); }

  const polyD = (b, x, z) => { // pozitiv în interior
    const P = b.P; let c = false, m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j][0], az = P[j][1], ex = P[i][0] - ax, ez = P[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), q = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2; if (q < m) m = q; if ((P[i][1] > z) !== (az > z) && x < ex * (z - az) / ez + ax) c = !c; }
    return c ? Math.sqrt(m) : -Math.sqrt(m);
  };
  const boxD = (o, x, z) => { const dx = x - o.x, dz = z - o.z, a = Math.abs(dx * o.c - dz * o.s) - o.hx, b = Math.abs(dx * o.s + dz * o.c) - o.hz; return -(a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)); };
  const houseD = (x, z) => { let d = -9; const l = cellAt(x, z); if (l) for (const b of l.b) { const q = b.box; if (x < q[0] - 2.5 || x > q[1] + 2.5 || z < q[2] - 2.5 || z > q[3] + 2.5) continue; const e = polyD(b, x, z); if (e > d) d = e; } return d; };
  const fieldAt = (x, z, ch) => { const c = chunkAt(x, z); if (!c || !c.F) return ch === 0 ? 0 : -9; const u = Math.min(FN - 1.001, Math.max(0, x - c.x0 + PAD)), v = Math.min(FN - 1.001, Math.max(0, z - c.z0 + PAD)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * FN + i) * 4 + ch, F = c.F; return (F[k] * (1 - a) + F[k + 4] * a) * (1 - b) + (F[k + FN * 4] * (1 - a) + F[k + FN * 4 + 4] * a) * b; };
  /* poduri și rampe: drumul urcă peste teren; jucătorul e ori pe pod, ori pe sub el */
  const deckAt = (x, z, pad = 1.2) => { const c = chunkAt(x, z); if (!c || !c.decks.length) return null; let o = null, m = 1e9; for (const r of c.decks) for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1, t = ((x - a[0]) * ex + (z - a[1]) * ez) / l2, k = Math.min(1, Math.max(0, t)), d = Math.hypot(x - a[0] - ex * k, z - a[1] - ez * k) - r.w; if (d < pad && d < m) { m = d; o = { r, d, y: lerp(r.y[i - 1], r.y[i], k), off: (t < 0 && i === 1 && loose(r, r.a)) || (t > 1 && i === r.P.length - 1 && loose(r, r.b)) }; } } return o; };
  const loose = (r, n) => !nodes.get(n).some((q) => q !== r && q.y); let onDeck = false;
  /** Se cheamă la fiecare cadru cu poziția mașinii: hotărăște dacă e pe pod. */
  const track = (x, z, force) => { const d = deckAt(x, z); if (force !== undefined) return onDeck = force && !!d; if (!d) onDeck = false; else if (d.off) onDeck = false; else if (!onDeck && (d.y - height(x, z) < 0.45 || fieldAt(x, z, 1) > 0)) onDeck = true; return onDeck; };
  const roadY = (x, z) => { if (onDeck) { const d = deckAt(x, z, 4); if (d && !d.off) return d.y; } return height(x, z); };
  const edge = (x, z) => { if (!COUNTY) return Math.max(Math.abs(x) - HX + 6, Math.abs(z) - HZ + 6); const i = Math.floor(x / TL), j = Math.floor(z / TL), u = x - i * TL, v = z - j * TL; if (u > 8 && v > 8 && u < TL - 8 && v < TL - 8) return -9; let d = -9; if (char(i - 1, j) === '.') d = Math.max(d, 6 - u); if (char(i + 1, j) === '.') d = Math.max(d, u - TL + 6); if (char(i, j - 1) === '.') d = Math.max(d, 6 - v); if (char(i, j + 1) === '.') d = Math.max(d, v - TL + 6); return d; };
  const groundWall = (x, z) => { let d = Math.max(houseD(x, z), fieldAt(x, z, 1) + 0.7, edge(x, z)); const l = cellAt(x, z); if (l) for (const o of l.s) d = Math.max(d, boxD(o, x, z)); return d; };
  const wallD = (x, z) => { const c = chunkAt(x, z); if (c && c.decks.length) { const q = deckAt(x, z, 4); if (q && !q.off) { if (onDeck) return q.d - 0.45; if (!q.r.bridge && q.y - height(x, z) > 0.5) return Math.max(groundWall(x, z), 0.7 - q.d); } } return groundWall(x, z); };
  const grad = (x, z) => { const e = 0.25, gx = wallD(x + e, z) - wallD(x - e, z), gz = wallD(x, z + e) - wallD(x, z - e), l = Math.hypot(gx, gz); return l < 1e-6 ? [0, 1] : [gx / l, gz / l]; };

  /** Cel mai apropiat punct de pe o stradă: { r, i, t, d, x, z, tx, tz }. */
  const nearest = (x, z, minK = 0, wide = 0) => {
    let m = 1e9, o = null; const look = (c) => { for (const r of c.roads) { if (r.k < minK) continue; for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1, t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / l2)), px = a[0] + ex * t, pz = a[1] + ez * t, d = Math.hypot(x - px, z - pz) - r.w * 0.5; if (d < m) { const l = Math.sqrt(l2); m = d; o = { r, d: d + r.w * 0.5, x: px, z: pz, tx: ex / l, tz: ez / l, s: r.s[i - 1] + l * t }; } } } };
    const c = chunkAt(x, z); if (c) look(c);
    for (let n = 1; n <= wide && !o; n++) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (Math.max(Math.abs(i), Math.abs(j)) === n) { const q = chunkAt(x + i * CH, z + j * CH); if (q) look(q); }
    return o;
  };

  /* ---------- materiale ---------- */
  const aniso = Math.min(Q.aniso, 8), fac = facadeMaterial(night, aniso), tk = treeKit(renderer, T, night, Q.lod ? 44 : 62), headAt = { value: new THREE.Vector2() };
  const M = { post: S({ color: 0x5f6669, roughness: 0.55, metalness: 0.6 }), dark: S({ color: 0x1b1d20, roughness: 0.7 }), glass: S({ color: 0x4b6470, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.38 }), wood: S({ color: 0x7a4d2a, roughness: 0.8 }), blue: S({ color: 0x1d4f8c, roughness: 0.5 }), amber: S({ color: 0xffb020, emissive: 0xff9a10, emissiveIntensity: night ? 5 : 1.6 }), stone: S({ color: 0xb8b0a0, roughness: 0.95 }), bronze: S({ color: 0x46594d, roughness: 0.55, metalness: 0.5 }), white: S({ color: 0xe6e3da, roughness: 0.7 }) };
  if (night) for (const k of ['stone', 'wood', 'bronze', 'white', 'dark']) snowOn(M[k], 0.95);
  const kerbM = S({ color: 0xa6a49d, roughness: 0.95 }), quayM = S({ color: 0x8a867c, roughness: 0.95 }), mark = S({ color: 0xd9d8d2, roughness: 0.75, transparent: true, opacity: night ? 0.16 : 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }); if (night) { snowOn(kerbM, 0.9); snowOn(quayM, 0.9); }
  const signTex = canvasTexture(1024, 1024, (g) => SIGNS.forEach((t, i) => { const x = (i % 4) * 256, y = (i >> 2) * 128, c = ['#0f6b3c', '#8d1b14', '#2a2320', '#b5651d', '#7d2553', '#16365f', '#1c1c1f', '#a3271c'][i % 8]; g.fillStyle = c; g.fillRect(x, y, 256, 128); g.fillStyle = '#fff'; g.font = '800 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 128, y + 66, 226); }));
  const signM = S({ map: signTex, roughness: 0.5, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: night ? 1.1 : 0.08 });

  const groundMat = (tF, tI, c) => {
    const m = S({ color: 0xffffff, roughness: 1, normalMap: night ? T.snowN : T.normal, normalScale: new THREE.Vector2(0.55, 0.55) });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tField: { value: tF }, tInfo: { value: tI }, org: { value: new THREE.Vector2(c.x0, c.z0) }, orm: { value: new THREE.Vector2(((c.x0 % 4096) + 4096) % 4096, ((c.z0 % 4096) + 4096) % 4096) }, wl: { value: c.wl }, city: { value: new THREE.Vector4(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => COUNTY ? corner(c.i + a, c.j + b) : 1)) }, tAsp: { value: T.asphalt }, tGrass: { value: T.grass }, tDirt: { value: T.dirt }, tNoise: NOISE, tSnow: { value: T.snow }, tPack: { value: T.packN }, uHead: headAt });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wq;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwq = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 wq; uniform vec2 uHead, org, orm; uniform vec4 city; uniform float wl; uniform sampler2D tField, tInfo, tAsp, tGrass, tDirt, tSnow, tPack; float gAsp, gWet, gSun;
        float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        ${NOISE_GLSL}
        #define nn vn
        ${FIELD_GLSL}
        #define wp (wq.xz+orm)`)
        .replace('#include <map_fragment>', `
        vec4 fq = texture2D(tField, (wq.xz+${(PAD + 0.5).toFixed(1)})/${FN}.), inf = texture2D(tInfo, (wq.xz+${PAD.toFixed(1)})/${FN}.); if(fq.g>0. && wq.y>wl+.32) discard;
        vec2 cq = clamp(wq.xz/128., 0., 1.); float wild = 1.-smoothstep(.04, .24, mix(mix(city.x,city.y,cq.x), mix(city.z,city.w,cq.x), cq.y));
        ${night ? `vec4 fd = vec4(fq.r, fq.r, 0., 0.); ${map.strip || map.cleared ? CLEARED : NIGHT_SNOW} gSun = 1.; grs *= mix(1., .82, smoothstep(2.4,2.2,fq.a));`
    : `gSun = inf.r; float big = nn(wp*.07)*.6+nn(wp*.31)*.4, mid = nn(wp*1.7), aa = fwidth(fq.r)+.015; gAsp = 1.-smoothstep(-aa,aa,fq.r);
        vec4 a1 = texture2D(tAsp, wp*.36), a2 = texture2D(tAsp, wp.yx*.083+.3);
        vec3 asp = vec3(.104,.103,.101)*(.4+a1.r*1.0)*(.74+a2.r*.42)*(.8+big*.34);
        vec2 cell=floor(wp/vec2(13.,9.)); float pt=step(.72,hh(cell)); vec2 cf=abs(fract(wp/vec2(13.,9.))-.5); pt*=step(cf.x,.26+.1*hh(cell+3.))*step(cf.y,.2+.15*hh(cell+7.)); asp*=1.-pt*.24;
        float cr=abs(nn(wp*.42+nn(wp*2.3)*.5)-.5); asp*=1.-.3*smoothstep(.004+fwidth(wq.x)*.03,.0,cr)*smoothstep(.5,.7,nn(wp*.09+4.)); asp*=1.-.25*smoothstep(-.9,-.1,fq.r); gWet = 0.;
        vec3 g1 = texture2D(tGrass, wp*.31).rgb, g2 = texture2D(tGrass, wp.yx*.071+.2).rgb, grass = mix(g1, g2, .35+.3*big)*mix(vec3(.5,.7,.34), vec3(.68,.74,.44), big)*(.72+mid*.25), dirt = texture2D(tDirt, wp*.4).rgb;
        // curți: beton vechi, pământ și iarbă; trotuar: dale; plajă: nisip
        vec3 yard = mix(vec3(.27,.245,.2)*(.5+a1.r*.7), dirt*vec3(.86,.78,.66), smoothstep(.5,.56,nn(wp*.12+9.)+(mid-.5)*.07+(nn(wp*6.)-.5)*.05)); yard = mix(yard, grass, smoothstep(.47,.52,nn(wp*.09+31.)+(mid-.5)*.07+(nn(wp*6.)-.5)*.05));
        yard = mix(yard, grass, smoothstep(.3,.6,inf.g+(mid-.5)*.3)); vec2 tl = fract(wp*2.5), tf = fwidth(wp)*2.5; float gr = max(smoothstep(.06+tf.x,.0,min(tl.x,1.-tl.x)), smoothstep(.06+tf.y,.0,min(tl.y,1.-tl.y)))/(1.+max(tf.x,tf.y)*7.);
        vec3 tile = mix(vec3(.33,.315,.29), vec3(.36,.29,.25), step(.62,nn(floor(wp/90.)*7.3)))*(.6+a1.r*.55)*(.9+.2*hh(floor(wp*2.5)))*(1.-gr*.35)*(.82+big*.3);
        // în câmp: ogoare; pe lângă drum, iarbă și pietriș
        if(wild>0.){ vec3 fc = mix(fields(wp, 1./(1.+vViewPosition.z*.02)), grass, max(smoothstep(.3,.6,inf.g), smoothstep(7.,4.5,fq.r+(mid-.5)*2.))); fc *= .72+a2.r*.35+mid*.2; yard = mix(yard, fc, wild); }
        float walk = max(smoothstep(2.5,2.44,fq.a), smoothstep(.06,-.06,fq.b)); tile = mix(tile, dirt*vec3(1.05,.95,.8), wild); vec3 grs = mix(yard, tile, walk); grs = mix(grs, vec3(.3,.29,.27)*(.5+a1.r*.8), wild*smoothstep(1.1,.2,fq.r)*step(0.,fq.r));
        vec3 snd = vec3(.62,.52,.37)*(.72+.3*a2.r+.16*mid)*mix(.62,1.,smoothstep(.1,.5,wq.y-wl)); grs = mix(grs, snd, smoothstep(.35,.65,inf.b+(mid-.5)*.2)*(1.-walk*.6));`}
        diffuseColor.rgb = mix(grs, asp, gAsp);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(1., mix(${night ? '.8,.3' : '.88,.64'},gWet)-a1.r*.06, gAsp);`)
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSun;'))
        .replace('#include <emissivemap_fragment>', night ? 'totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.84,.62)*inf.r*inf.r*.13;' : 'diffuseColor.rgb *= .55+.45*gSun*.4+.27;')
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', night ? 'vec3 pk = texture2D(tPack, wp*.55).xyz*2.-1.; float nf = 1./(1.+vViewPosition.z*vViewPosition.z*.0008); mapN.xy = (mapN.xy*mix(1.35,.5,gAsp)+pk.xy*mix(.25,.62,gAsp)*(1.-gWet*.8))*nf;' : 'mapN.xy *= normalScale*mix(1.1,.8,gAsp);') + (night ? '\n{ vec2 hd = uHead-org-wq.xz; normal = normalize(normal+normalize((viewMatrix*vec4(hd.x, 0., hd.y, 0.)).xyz)*.13*smoothstep(3., 14., length(hd))); }' : ''));
    }; m.customProgramCacheKey = () => 'oraș' + night; return m;
  };

  /* ---------- un pătrat de oraș, construit pe etape ---------- */
  const F16 = THREE.DataUtils.toHalfFloat, cv = document.createElement('canvas'); cv.width = cv.height = IN; const cx = cv.getContext('2d', { willReadFrequently: true });
  const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const rowHits = (rings, z) => { const X = []; for (const P of rings) for (let i = 0, q = P.length - 1; i < P.length; q = i++) if ((P[i][1] > z) !== (P[q][1] > z)) X.push((P[q][0] - P[i][0]) * (z - P[i][1]) / (P[q][1] - P[i][1]) + P[i][0]); return X.sort((a, b) => a - b); };
  function buildField(c) {
    // canale: 0 carosabil, 1 mare, 2 alei, 3 străzi cu trotuar
    const F = c.F = new Float32Array(FN * FN * 4), ox = c.x0 - PAD, oz = c.z0 - PAD; for (let i = 0; i < F.length; i += 4) { F[i] = F[i + 2] = F[i + 3] = 20; F[i + 1] = -12; }
    const seg = (a, b, w, R, chs, sg = 1) => {
      const i0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - R - ox)), i1 = Math.min(FN - 1, Math.ceil(Math.max(a[0], b[0]) + R - ox)), j0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - R - oz)), j1 = Math.min(FN - 1, Math.ceil(Math.max(a[1], b[1]) + R - oz)), ex = b[0] - a[0], ez = b[1] - a[1], el = ex * ex + ez * ez || 1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i + ox - a[0], dz = j + oz - a[1], t = Math.min(1, Math.max(0, (dx * ex + dz * ez) / el)), d = Math.hypot(dx - ex * t, dz - ez * t) - w, k = (j * FN + i) * 4; for (const q of chs) if (sg > 0 ? d < F[k + q] : -d > F[k + q]) F[k + q] = sg * d; }
    };
    for (const r of c.roads) { if (r.y && r.bridge) continue; const chs = r.dirt ? [2] : r.k > 1 ? r.open ? [0] : [0, 3] : r.k ? [0] : [2]; for (let i = 1; i < r.P.length; i++) seg(r.P[i - 1], r.P[i], r.w, 13, chs); }
    for (const p of c.paths) for (let i = 1; i < p.length; i++) seg(p[i - 1], p[i], 1, 4, [2]);
    // suprafață închisă: distanța până la contur, cu minus în interior
    const tmp = new Float32Array(FN * FN), area2 = (P, ch) => {
      const b = bounds(P), i0 = Math.max(0, Math.floor(b[0] - ox) - 3), i1 = Math.min(FN - 1, Math.ceil(b[1] - ox) + 3), j0 = Math.max(0, Math.floor(b[2] - oz) - 3), j1 = Math.min(FN - 1, Math.ceil(b[3] - oz) + 3); if (i0 > i1 || j0 > j1) return;
      for (let j = j0; j <= j1; j++) tmp.fill(9, j * FN + i0, j * FN + i1 + 1);
      for (let e = 0, q = P.length - 1; e < P.length; q = e++) { const a = P[q], d = P[e], ex = d[0] - a[0], ez = d[1] - a[1], el = ex * ex + ez * ez || 1, x0 = Math.max(i0, Math.floor(Math.min(a[0], d[0]) - 3 - ox)), x1 = Math.min(i1, Math.ceil(Math.max(a[0], d[0]) + 3 - ox)), z0 = Math.max(j0, Math.floor(Math.min(a[1], d[1]) - 3 - oz)), z1 = Math.min(j1, Math.ceil(Math.max(a[1], d[1]) + 3 - oz)); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const dx = i + ox - a[0], dz = j + oz - a[1], t = Math.min(1, Math.max(0, (dx * ex + dz * ez) / el)), m = Math.sqrt((dx - ex * t) ** 2 + (dz - ez * t) ** 2), k = j * FN + i; if (m < tmp[k]) tmp[k] = m; } }
      for (let j = j0; j <= j1; j++) { const X = rowHits([P], j + oz); let n = 0; for (let i = i0; i <= i1; i++) { while (n < X.length && X[n] < i + ox) n++; const d = n & 1 ? -tmp[j * FN + i] : tmp[j * FN + i], k = (j * FN + i) * 4 + ch; if (d < F[k]) F[k] = d; } }
    };
    for (const P of c.park) area2(P, 0); for (const P of c.paved) area2(P, 2);
    // marea: distanța cu semn față de mal
    const { sea, coast } = c.t, X1 = ox + FN, Z1 = oz + FN, edge = coast.filter(([a, b]) => Math.min(a[0], b[0]) < X1 + 12 && Math.max(a[0], b[0]) > ox - 12 && Math.min(a[1], b[1]) < Z1 + 12 && Math.max(a[1], b[1]) > oz - 12); c.edge = edge;
    const wet = (x, z) => sea.some((R) => { let q = false; for (const P of R) if (inside(P, x, z)) q = !q; return q; });
    if (edge.length) {
      for (const [a, b] of edge) seg(a, b, 0, 12, [1], -1);
      for (let j = 0; j < FN; j++) { const X = rowHits(sea.flat(), j + oz); let n = 0; for (let i = 0; i < FN; i++) { while (n < X.length && X[n] < i + ox) n++; if (n & 1) F[(j * FN + i) * 4 + 1] *= -1; } }
    } else if (wet(c.x0 + CH / 2, c.z0 + CH / 2)) { for (let i = 1; i < F.length; i += 4) F[i] = 12; c.sea = true; }
  }
  function buildGround(c) {
    if (c.wl > 0.02 && (c.sea || c.edge.length)) { const w = new THREE.Mesh(lakeG, seaM); w.userData.local = true; w.position.y = c.wl; w.renderOrder = 5.5; w.layers.enable(1); c.base.add(w); }
    if (c.sea) return; const ox = c.x0 - PAD, oz = c.z0 - PAD, X1 = ox + FN, Z1 = oz + FN, { F, edge } = c;
    // imaginea suprafețelor: roșu = soare (ziua) sau lumina stâlpilor (noaptea), verde = iarbă, albastru = nisip
    const poly = (P) => { cx.beginPath(); P.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); cx.closePath(); };
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.fillStyle = night ? '#000' : '#f00'; cx.fillRect(0, 0, IN, IN); cx.setTransform(2, 0, 0, 2, -ox * 2, -oz * 2);
    cx.globalCompositeOperation = 'lighter'; cx.fillStyle = '#0f0'; for (const P of c.green) { poly(P); cx.fill(); } cx.fillStyle = '#00f'; for (const P of c.sand) { poly(P); cx.fill(); }
    if (night) { for (const n of around(c)) for (const p of n.lamps) { const x = p[0] + Math.sin(p[2]) * 1.8, z = p[1] + Math.cos(p[2]) * 1.8, g = cx.createRadialGradient(x, z, 0, x, z, 15); g.addColorStop(0, 'rgb(190,0,0)'); g.addColorStop(0.35, 'rgb(96,0,0)'); g.addColorStop(1, 'rgb(0,0,0)'); cx.fillStyle = g; cx.fillRect(x - 15, z - 15, 30, 30); } } else {
      cx.globalCompositeOperation = 'multiply'; cx.strokeStyle = '#c0ffff'; for (const w of [5, 2.2]) { cx.lineWidth = w; for (const b of c.near) { poly(b.P); cx.stroke(); } }
      cx.fillStyle = '#0ff'; const kx = -SUN.x / SUN.y, kz = -SUN.z / SUN.y;
      for (const b of c.near) { const h = tall(b), sx = kx * h, sz = kz * h; if (b.box[1] + Math.max(0, sx) < ox || b.box[0] + Math.min(0, sx) > X1 || b.box[3] + Math.max(0, sz) < oz || b.box[2] + Math.min(0, sz) > Z1) continue; poly(b.P.map(([x, z]) => [x + sx, z + sz])); cx.fill(); b.P.forEach((p, i) => { const q = b.P[(i + 1) % b.P.length]; poly([p, q, [q[0] + sx, q[1] + sz], [p[0] + sx, p[1] + sz]]); cx.fill(); }); }
    }
    c.I = cx.getImageData(0, 0, IN, IN).data;
    const tI = new THREE.DataTexture(new Uint8Array(c.I.buffer.slice(0)), IN, IN); tI.magFilter = THREE.LinearFilter; tI.minFilter = THREE.LinearMipmapLinearFilter; tI.generateMipmaps = true; tI.needsUpdate = true;
    const tF = new THREE.DataTexture(Uint16Array.from(F, F16), FN, FN, THREE.RGBAFormat, THREE.HalfFloatType); tF.magFilter = tF.minFilter = THREE.LinearFilter; tF.needsUpdate = true;
    const g = new THREE.PlaneGeometry(CH + 2 * ST, CH + 2 * ST, CH / ST + 2, CH / ST + 2), p = g.attributes.position, u = g.attributes.uv; g.rotateX(-PI / 2); const N = g.attributes.normal, lim = (v) => Math.min(CH / 2, Math.max(-CH / 2, v));
    for (let i = 0; i < p.count; i++) { const x = lim(p.getX(i)) + c.x0 + CH / 2, z = lim(p.getZ(i)) + c.z0 + CH / 2, e = ST; p.setXYZ(i, x, height(x, z), z); u.setXY(i, (x - c.x0) * 0.36, (z - c.z0) * 0.36); const n = V(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); N.setXYZ(i, n.x, n.y, n.z); }
    { const n = CH / ST + 3; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (!i || !j || i === n - 1 || j === n - 1) p.setY(j * n + i, p.getY(j * n + i) - 7); } // fustă, ca marginea să nu lase goluri spre orizont
    const m = new THREE.Mesh(g, groundMat(tF, tI, c)); m.receiveShadow = true; m.renderOrder = 5; c.base.add(m); c.trash.push(tI, tF, m.material);
    // cheul: perete până sub apă
    if (edge.length) { const b = new Buf(), mud = new Buf(), f = [255, 255, 255, 0]; for (const [p0, q0] of edge) { const l = Math.hypot(q0[0] - p0[0], q0[1] - p0[1]), n = Math.max(1, Math.ceil(l / 6)); for (let i = 0; i < n; i++) { const p = [lerp(p0[0], q0[0], i / n), lerp(p0[1], q0[1], i / n)], q = [lerp(p0[0], q0[0], (i + 1) / n), lerp(p0[1], q0[1], (i + 1) / n)]; if (chunkAt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) !== c) continue; const y0 = height(...p), y1 = height(...q); if (Math.min(y0, y1) < c.wl + 0.5) continue; const nx0 = (q[1] - p[1]) / l * n, nz0 = -(q[0] - p[0]) / l * n, o = 0.45, Y = c.wl - 1.5; if (wild(p[0], p[1]) > 0.5) { const e = inWater(c, (p[0] + q[0]) / 2 + nx0 * 0.6, (p[1] + q[1]) / 2 + nz0 * 0.6) ? 1.8 : -1.8, k = Math.min(1, (Math.min(y0, y1) - c.wl) / 2) * e, a = [q[0], y1 + 0.02, q[1]], d = [p[0], y0 + 0.02, p[1]], g0 = [p[0] + nx0 * k, Y, p[1] + nz0 * k], g1 = [q[0] + nx0 * k, Y, q[1] + nz0 * k], nn = [nx0 * Math.sign(e) * 0.7, 0.7, nz0 * Math.sign(e) * 0.7]; mud.quad(g0, g1, a, d, nn, [0, 0, 1, 1], f); continue; } b.quad([p[0], Y, p[1]], [q[0], Y, q[1]], [q[0], y1 + o, q[1]], [p[0], y0 + o, p[1]], [nx0, 0, nz0], [0, 0, 1, 1], f); for (const s of [1, -1]) { const a = [p[0] + nx0 * 0.4 * s, p[1] + nz0 * 0.4 * s], e = [q[0] + nx0 * 0.4 * s, q[1] + nz0 * 0.4 * s]; b.quad([p[0], y0 + o, p[1]], [q[0], y1 + o, q[1]], [e[0], y1 + o, e[1]], [a[0], y0 + o, a[1]], [0, 1, 0], [0, 0, 1, 1], f); b.quad([a[0], y0 - 0.3, a[1]], [e[0], y1 - 0.3, e[1]], [e[0], y1 + o, e[1]], [a[0], y0 + o, a[1]], [nx0 * s, 0, nz0 * s], [0, 0, 1, 1], f); } } } if (b.i.length) { const w = new THREE.Mesh(b.build(), quayTwo); w.receiveShadow = true; c.base.add(w); } if (mud.i.length) { const w = new THREE.Mesh(mud.build(), mudM); w.receiveShadow = true; c.base.add(w); } }
  }
  const inWater = (c, x, z) => fieldAt(x, z, 1) > 0, mudM = S({ color: 0x8a7550, roughness: 1, side: THREE.DoubleSide }); if (night) snowOn(mudM, 0.9);
  const lakeG = new THREE.PlaneGeometry(CH, CH).rotateX(-PI / 2).translate(CH / 2, 0, CH / 2);
  const quayTwo = quayM.clone(); quayTwo.onBeforeCompile = quayM.onBeforeCompile; quayTwo.customProgramCacheKey = quayM.customProgramCacheKey; quayTwo.side = THREE.DoubleSide;
  const around = (c) => { const o = []; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = chunk(c.i + i, c.j + j); if (q) o.push(q); } return o; };

  const FH = [3, 3.7, 2.85, 3.6, 4.2, 3.6, 4, 3.4, 3.4, 4]; // înălțimea unui etaj pe stiluri
  const tall = (b) => b.lm ? [0, 15, 14, 14, 17, 9, 5][b.lm] : b.fl * FH[b.st] + (b.st === 2 ? 0.6 : 0.4);
  const offset = (P, d) => P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, n1x = (p[1] - a[1]) / l1, n1z = -(p[0] - a[0]) / l1, n2x = (b[1] - p[1]) / l2, n2z = -(b[0] - p[0]) / l2, k = Math.max(0.45, 1 + n1x * n2x + n1z * n2z); return [p[0] + (n1x + n2x) / k * d, p[1] + (n1z + n2z) / k * d]; });
  const cap = (b, P, y, f, k = 0.25) => { const t = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p[0], p[1])), []); for (const [i, j, q] of t) { const v = [i, j, q].map((n) => [P[n][0], y, P[n][1]]); const s = (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) - (v[2][0] - v[0][0]) * (v[1][2] - v[0][2]); if (s > 0) v.reverse(); b.tri(v[0], v[1], v[2], v.map((p) => [p[0] * k, p[2] * k]), f); } };
  /** Bandă orizontală ieșită din perete (cornișă, brâu, streașină). */
  const band = (b, P, y0, y1, d, f) => { const O = offset(P, d); P.forEach((p, i) => { const j = (i + 1) % P.length, q = P[j], a = O[i], e = O[j], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], uv = [0, 0.4, 1, 0.5]; b.quad([e[0], y0, e[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [e[0], y1, e[1]], n, uv, f); b.quad([e[0], y1, e[1]], [a[0], y1, a[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], [0, 1, 0], uv, f); b.quad([a[0], y0, a[1]], [e[0], y0, e[1]], [q[0], y0, q[1]], [p[0], y0, p[1]], [0, -1, 0], uv, f); }); };

  /** Turla bisericii sau minaretul geamiei, la capătul dinspre vest al clădirii. */
  function steeple(b, h, lo, top) {
    let e = 0, m = 0; h.P.forEach((p, i) => { const q = h.P[(i + 1) % h.P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > m) { m = l; e = i; } }); const p = h.P[e], q = h.P[(e + 1) % h.P.length], ux = (q[0] - p[0]) / m, uz = (q[1] - p[1]) / m, cx0 = (h.box[0] + h.box[1]) / 2, cz0 = (h.box[2] + h.box[3]) / 2, d = ux < 0 ? 1 : -1, ang = Math.atan2(-uz, ux), wall = [240, 234, 220, L.plain], tin = h.id % 2 ? [120, 134, 138] : [150, 60, 48], cone = (x, z, y0, y1, r0, n, c) => { for (let i = 0; i < n; i++) { const a = -i / n * 2 * PI, k = -(i + 1) / n * 2 * PI; b.tri([x + Math.cos(k) * r0, y0, z + Math.sin(k) * r0], [x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0], [x, y1, z], [[0, 0.4], [1, 0.4], [0.5, 0.9]], [...c, L.plain]); } };
    const tower = (x, z, w, H, roof) => { b.box(x, lo - 0.3, z, w, H - lo, w, ang, wall); for (let i = 0; i < 4; i++) { const a = ang + i * PI / 2, nx0 = Math.sin(a), nz0 = Math.cos(a), t = w * 0.22, X = x + nx0 * (w / 2 + 0.03), Z = z + nz0 * (w / 2 + 0.03), y = H - 3.2; b.quad([X - nz0 * t, y, Z + nx0 * t], [X + nz0 * t, y, Z - nx0 * t], [X + nz0 * t, y + 2.1, Z - nx0 * t], [X - nz0 * t, y + 2.1, Z + nx0 * t], [nx0, 0, nz0], [0.2, 0.5, 0.8, 0.9], [60, 52, 46, L.plain]); } b.box(x, H - 0.35, z, w + 0.5, 0.3, w + 0.5, ang, wall); cone(x, z, H - 0.05, H + roof, w * 0.76, 8, tin); b.box(x, H + roof - 0.3, z, 0.1, 1.5, 0.1, ang, [214, 176, 80]); if (h.st === 7) b.box(x, H + roof + 0.5, z, 0.7, 0.1, 0.1, ang, [214, 176, 80]); };
    if (h.st === 8) { const x = cx0 + ux * d * (m / 2 + 0.9), z = cz0 + uz * d * (m / 2 + 0.9); b.box(x, lo - 0.3, z, 2, 6, 2, ang, wall); b.box(x, lo + 5, z, 1.4, 14, 1.4, ang + 0.785, wall); b.box(x, lo + 16, z, 2.4, 0.9, 2.4, ang, wall); cone(x, z, lo + 19, lo + 24, 1.05, 8, [96, 122, 116]); return; }
    const big = Math.abs(area(h.P)) > 130; tower(cx0 + ux * d * m * 0.32, cz0 + uz * d * m * 0.32, big ? 4 : 2.8, top + (big ? 8.5 : 6), big ? 3.4 : 2.6); if (big) tower(cx0 - ux * d * m * 0.16, cz0 - uz * d * m * 0.16, 3.4, top + 5.5, 2.6);
  }
  const UP = [L.house, L.old, L.panel, L.glass, L.hall, L.public, L.public, L.arch, L.arch, L.plain];
  function buildHouses(c) {
    const b = new Buf(); c.fronts = [];
    for (const h of c.own) {
      const P = h.P, r = rng(h.id * 13 + 1), ys = P.map((p) => height(p[0], p[1])), lo = Math.min(...ys), y0 = Math.min(Math.max(...ys), lo + 1.4) + (h.st === 0 ? 0.35 : 0.1);
      if (h.lm) { h.y = lo; continue; }
      if (h.st === 9) { const n = Math.max(12, P.length), a = Math.abs(area(P)), R = Math.sqrt(a / PI), cx0 = (h.box[0] + h.box[1]) / 2, cz0 = (h.box[2] + h.box[3]) / 2, O = Array.from({ length: n }, (_, i) => [cx0 + Math.cos(-i / n * 2 * PI) * R, cz0 + Math.sin(-i / n * 2 * PI) * R]), T = lo + Math.min(16, 5 + R * 0.7), k = [222, 222, 216, L.plain]; if (area(O) < 0) O.reverse(); Object.assign(h, { y: lo, top: T }); O.forEach((p, i) => { const q = O[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); b.quad([q[0], lo - 0.6, q[1]], [p[0], lo - 0.6, p[1]], [p[0], T, p[1]], [q[0], T, q[1]], [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], [0, 0.3, 1, 0.7], k); }); band(b, O, T - 0.2, T + 0.1, 0.15, [170, 172, 170, L.plain]); cap(b, O, T, [200, 200, 196, L.flat], 0.12); continue; }
      const flat = h.st === 2 && look(h), col = flat ? flat.wall : PASTEL[Math.floor(r() * 10)].map((v) => Math.min(255, v * (0.9 + r() * 0.14))), tint = h.st === 7 ? [[240, 234, 220], [236, 220, 190], [224, 214, 206]][h.id % 3] : h.st === 8 ? [240, 236, 224] : h.st === 3 ? [200, 206, 210] : h.st === 4 ? [[196, 200, 200], [176, 190, 206], [206, 192, 170]][Math.floor(r() * 3)] : col, fh = FH[h.st], top = y0 + h.fl * fh, f = (lay, m = 1) => [tint[0] * m, tint[1] * m, tint[2] * m, lay], step = h.st === 3 ? 2.8 : h.st === 4 ? 6 : 3.3, seed = Math.floor(r() * 900) * 2;
      Object.assign(h, { y: y0, top }); let front = null;
      P.forEach((p, i) => {
        const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.05) return; const n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], m = Math.max(1, Math.round(l / step)), A = (y) => [q[0], y, q[1]], C = (y) => [p[0], y, p[1]], u = seed + i * 40;
        b.quad(A(lo - 0.6), C(lo - 0.6), C(y0), A(y0), n, [0, -0.2, l / 3, 0.35], f(L.plain, 0.72));
        if (l < 1.9) { b.quad(A(y0), C(y0), C(top), A(top), n, [0, 0, l / 3, h.fl], f(L.plain)); return; }
        const mx = (p[0] + q[0]) / 2 + n[0] * 3, mz = (p[1] + q[1]) / 2 + n[2] * 3, w = l > 3 && h.st !== 4 && h.st < 7 ? fieldAt(mx, mz, 3) : 20, shop = w < 7 && (h.st === 1 || h.st === 3 || (h.st === 2 && w < 6 && (nearest(mx, mz, 3)?.d ?? 99) < 22)) && (h.id + i) % 5 !== 0;
        if (l > 4 && (!front || w < front.w - 0.5 || (w < front.w + 0.5 && l > front.l))) front = { w, l, i, p, q, n, m };
        let ground = 0;
        if (shop) { b.quad(A(y0), C(y0), C(y0 + fh), A(y0 + fh), n, [u, 0, u + m, 1], f(L.shop)); ground = 1; c.fronts.push({ p, q, n, m, l, y: y0, fh, k: h.id * 3 + i }); }
        if (flat) { const T = walls(b, h, flat, { p, q, n, l, i, u, y0, top, fh, shop }); (c.balc ||= []).push([h, flat, T, { p, q, n: [n[0], n[2]], u, fh, l }]); return; }
        if (h.fl > ground) {
          b.quad(A(y0 + ground * fh), C(y0 + ground * fh), C(top), A(top), n, [u, ground, u + m, h.fl], f(UP[h.st]));
        }
      });
      if (front && h.st < 2) { const { p, q, n, l, m } = front, t = ((h.id % m) + 0.5) / m, x = lerp(p[0], q[0], t) + n[0] * 0.03, z = lerp(p[1], q[1], t) + n[2] * 0.03, a = Math.atan2(n[0], n[2]); if (!c.fronts.some((e) => e.p === p)) { const w = 0.75, tx = (q[0] - p[0]) / l * w, tz = (q[1] - p[1]) / l * w; b.quad([x + tx, y0 - 0.3, z + tz], [x - tx, y0 - 0.3, z - tz], [x - tx, y0 + 2.4, z - tz], [x + tx, y0 + 2.4, z + tz], n, [0.2, 0, 0.8, 0.92], [235, 230, 222, L.door]); b.box(x + n[0] * 0.5, y0 + 2.5, z + n[2] * 0.5, 1.9, 0.09, 1, a, [150, 146, 140]); } }
      // acoperișul
      const ar = Math.abs(area(P)), small = h.st === 0 || h.st > 6 || (h.st === 1 && h.id % 3) || (flat && flat.k === 5 && h.fl < 6), red = [[255, 255, 255], [225, 225, 230], [190, 176, 170]][h.id % 3];
      if (small && ar < (flat ? 900 : 420)) {
        const O = offset(P, 0.4); band(b, P, top - 0.1, top + 0.08, 0.4, [214, 208, 198, L.plain]); const ey = top + 0.08;
        const slope = (a, e, A2, E2, y) => { const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, n = V((e[1] - a[1]) / l, 0.9, -(e[0] - a[0]) / l).normalize(), k = b.p.length / 3, sl = Math.hypot(A2[0] - a[0], A2[1] - a[1], y - ey) / 2.2; for (const [v, yy, uu, vv] of [[e, ey, 0, 0], [a, ey, l / 2.2, 0], [A2, y, l / 2.2, sl], [E2, y, 0, sl]]) { b.p.push(v[0], yy, v[1]); b.n.push(n.x, n.y, n.z); b.u.push(uu, vv); b.f.push(...red, L.tiles); } b.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
        if (P.length === 4) { const d = (i) => Math.hypot(O[(i + 1) % 4][0] - O[i][0], O[(i + 1) % 4][1] - O[i][1]), s = d(0) + d(2) > d(1) + d(3) ? 0 : 1, w = (d(s + 1) + d((s + 3) % 4)) / 2, ln = (d(s) + d(s + 2)) / 2, y = ey + Math.min(3.4, w * 0.34), k = Math.min(0.49, w * 0.5 / ln), mid = (a, e) => [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], m0 = mid(O[s], O[(s + 3) % 4]), m1 = mid(O[s + 1], O[(s + 2) % 4]), r0 = [lerp(m0[0], m1[0], k), lerp(m0[1], m1[1], k)], r1 = [lerp(m0[0], m1[0], 1 - k), lerp(m0[1], m1[1], 1 - k)]; slope(O[s], O[s + 1], r0, r1, y); slope(O[s + 1], O[(s + 2) % 4], r1, r1, y); slope(O[(s + 2) % 4], O[(s + 3) % 4], r1, r0, y); slope(O[(s + 3) % 4], O[s], r0, r0, y); if (r() < 0.6) b.box(lerp(r0[0], r1[0], 0.7), y - 0.7, lerp(r0[1], r1[1], 0.7), 0.6, 1.5, 0.5, 0.4, [176, 120, 96]); }
        else { let d = Math.min(2.6, Math.sqrt(ar) * 0.24), I = offset(O, -d); if (area(I) < ar * 0.12 || I.some((p, i) => { const q = I[(i + 1) % I.length], a = O[i], e = O[(i + 1) % I.length]; return (q[0] - p[0]) * (e[0] - a[0]) + (q[1] - p[1]) * (e[1] - a[1]) < 0; })) { d = 0.5; I = offset(O, -d); } const y = ey + d * 0.55; O.forEach((a, i) => { const j = (i + 1) % O.length; slope(a, O[j], I[i], I[j], y); }); cap(b, I, y, [...red, L.tiles], 0.4); }
      } else {
        const lid = [150, 146, 140, L.flat]; if (h.st === 1) { band(b, P, top - 0.5, top + 0.15, 0.42, f(L.plain, 1.04)); band(b, P, y0 + fh - 0.12, y0 + fh + 0.12, 0.14, f(L.plain, 1.04)); cap(b, P, top + 0.12, lid, 0.12); } else { band(b, P, top - 0.25, top + (h.st === 2 ? 0.55 : 0.3), 0.12, f(L.plain, 0.86)); cap(b, P, top + (h.st === 2 ? 0.5 : 0.25), lid, 0.12); }
        if (h.st === 2 && ar > 120) { const e = P[0], g = P[Math.floor(P.length / 2)]; for (const t of [0.35, 0.65]) { const x = lerp(e[0], g[0], t), z = lerp(e[1], g[1], t); if (polyD(h, x, z) > 2.6) b.box(x, top + 0.4, z, 4, 2.6, 3.4, Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]) * -1, col); } }
      }
      if (h.st === 7 || h.st === 8) steeple(b, h, lo, top);
    }
    if (b.i.length) { const m = new THREE.Mesh(b.build(), fac); m.castShadow = m.receiveShadow = true; m.layers.enable(1); c.base.add(m); }
    for (const h of c.own) if (h.lm) { const g = landmark(h, { M, fac, Buf, band, cap, offset, night, height, S }); g.traverse((o) => { o.layers.enable(1); if (o.isMesh) o.castShadow = o.receiveShadow = true; }); c.base.add(g); }
  }

  const o3 = new THREE.Object3D(), col3 = new THREE.Color(), far = { oak: tk.far('oak'), pine: tk.far('pine') };
  const inst = (g, m, list, set, tint, cast = true) => { const I = new THREE.InstancedMesh(g, m, list.length); list.forEach((p, i) => { o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1); set(o3, p, i); o3.updateMatrix(); I.setMatrixAt(i, o3.matrix); if (tint) I.setColorAt(i, tint(i)); }); I.castShadow = cast; I.receiveShadow = true; I.computeBoundingSphere(); return I; };
  const treeList = (c) => { const r = rng(c.i * 91 + c.j * 7 + 5); c.T ||= c.trees.map(([x, z, k, tall]) => [x, height(x, z) - 0.1, z, r() * 6.28, tall ? Math.min(1.7, 0.36 + tall * 0.055) * (0.9 + r() * 0.2) : (k ? 0.75 : 0.62) + r() * 0.45, k]); return c.T; };
  const drawTrees = (c, near) => {
    const G = new THREE.Group(), all = treeList(c), cut = near ? Q.lod ? 60 : 110 : 0;
    for (const [kind, k] of [['oak', 0], ['pine', 1]]) {
      const L2 = all.filter((t) => t[5] === k), A = L2.slice(0, cut), Z = L2.slice(cut);
      if (A.length) { G.add(inst(tk.cardG[kind], tk.lm[kind], A, tk.setT, (i) => { const q = 0.8 + (i * 0.37 % 1) * 0.4; return col3.setRGB(q * (0.95 + (i * 0.71 % 1) * 0.3), q, q * 0.85); }), inst(tk.trunkG[kind], tk.bark[kind], A, tk.setT, null, false)); }
      if (Z.length) { const I = inst(far[kind].ig, far[kind].im, Z, tk.setT, (i) => { const q = 0.66 + (i * 0.37 % 1) * 0.36; return col3.setRGB(q, q, q * 0.95); }, false); I.receiveShadow = false; I.layers.enable(1); G.add(I); }
    } return G;
  };

  /** Panglică vopsită pe asfalt, așezată pe relief: de la s0 la s1 pe stradă, la distanța o de ax. */
  const along = (r, s) => { let i = 1; while (i < r.s.length - 1 && r.s[i] < s) i++; const a = r.P[i - 1], b = r.P[i], l = r.s[i] - r.s[i - 1] || 1, t = (s - r.s[i - 1]) / l; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), (b[0] - a[0]) / l, (b[1] - a[1]) / l, r.y ? lerp(r.y[i - 1], r.y[i], t) + 0.01 : 0]; };
  const twisty = (r) => r.twist ??= (() => { let m = 0; for (let s = 0; s + 40 < r.len; s += 20) { const a = along(r, s), b = along(r, s + 40); m = Math.max(m, Math.acos(Math.min(1, a[2] * b[2] + a[3] * b[3]))); } return m > 0.28; })();
  const joins = (n) => { const l = nodes.get(n); if (l.length < 3) return false; let k = 0; for (const r of l) if (r.k > 1) k++; return k > 2; };
  /** Cât rămâne în afara benzilor, pe fiecare parte: acostament sau rigolă. */
  const shoulder = (r) => r.lanes ? r.k > 5 ? 1.5 : r.open && r.k > 3 ? 0.65 : 0.3 : r.open && r.k > 3 ? r.k > 5 ? 1.5 : 0.35 : 0;
  function markings(c) {
    const p = [], idx = [], quad = (q, Y = height) => { const k = p.length / 3; for (const [x, z] of q) p.push(x, Y(x, z) + 0.018, z); idx.push(k, k + 2, k + 1, k, k + 3, k + 2); };
    const line = (r, s0, s1, o, w) => { for (let s = s0; s < s1 - 0.05; s += 2) { const a = along(r, s), b = along(r, Math.min(s1, s + 2)); if (chunkAt(a[0], a[1]) !== c) continue; const A = (q, d) => [q[0] + q[3] * d, q[1] - q[2] * d]; const Y = r.y && ((x, z) => Math.hypot(x - a[0], z - a[1]) < Math.hypot(x - b[0], z - b[1]) ? a[4] : b[4]); quad([A(a, o + w), A(b, o + w), A(b, o - w), A(a, o - w)], Y || height); } };
    const X = around(c).flatMap((n) => n.cross), clear = (r, s) => { const a = along(r, s); return !X.some((q) => (q[0] - a[0]) ** 2 + (q[1] - a[1]) ** 2 < 20); };
    for (const r of c.roads) {
      if (r.k < 3 || r.dirt) continue; const e0 = joins(r.a) ? r.w * 0.9 : 0, e1 = r.len - (joins(r.b) ? r.w * 0.9 : 0), lanes = r.lanes || (r.one ? Math.max(1, Math.round(r.w * 2 / 3.3)) : Math.max(2, Math.round(r.w / 3.3) * 2)), verge = shoulder(r), lw = (r.w - verge) * 2 / lanes;
      if (verge && (r.open || lanes > 3)) for (const o of [-1, 1]) line(r, e0, e1, o * (r.w - verge), r.k > 5 ? 0.09 : 0.07); // linia de margine
      for (let i = 1; i < lanes; i++) { const o = -r.w + verge + i * lw, mid = !r.one && i === (r.ahead || lanes / 2); if (mid && (r.open ? lanes > 3 || twisty(r) : r.k > 3)) { if (r.open && lanes < 4) { line(r, e0, e1, 0, 0.07); continue; } for (const d of [-0.11, 0.11]) for (let s = e0; s < e1; s += 4) if (clear(r, s) && clear(r, Math.min(e1, s + 4))) line(r, s, Math.min(e1, s + 4), d, 0.06); } else for (let s = e0; s < e1 - 1; s += 9) if (clear(r, s) && clear(r, Math.min(e1, s + 3))) line(r, s, Math.min(e1, s + 3), o, 0.07); }
    }
    for (const [x, z, a, w] of c.cross) { const s = Math.sin(a), k = Math.cos(a); for (let o = -w + 0.45; o < w - 0.2; o += 1) { const A = (l, f) => [x + l * k + f * s, z - l * s + f * k]; quad([A(o + 0.25, -1.5), A(o + 0.25, 1.5), A(o - 0.25, 1.5), A(o - 0.25, -1.5)]); } }
    if (!p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); const m = new THREE.Mesh(g, mark); m.receiveShadow = true; m.renderOrder = 5.2; return m;
  }

  /** Bordurile: conturul câmpului de distanțe, ridicat ca o piatră de 11 cm. */
  function kerbs(c) {
    const F = c.F, p = [], N = [], f = (i, j) => F[(j * FN + i) * 4], st = (i, j) => F[(j * FN + i) * 4 + 3], PR = [[-0.02, 0], [0.01, 0.11], [0.19, 0.11], [0.24, 0]], nor = [[-1, 0.15], [0, 1], [1, 0.4]];
    const g2 = (x, z) => { const e = 0.8, a = fieldAt(x + e, z, 0) - fieldAt(x - e, z, 0), b = fieldAt(x, z + e, 0) - fieldAt(x, z - e, 0), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
    for (let j = PAD; j < PAD + CH; j++) for (let i = PAD; i < PAD + CH; i++) {
      const v = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)]; let n = 0; for (const q of v) if (q < 0) n++; if (!n || n === 4 || Math.abs(st(i, j) - v[0]) > 0.4 || Math.abs(st(i + 1, j + 1) - v[2]) > 0.4) continue;
      const C = [[0, 0], [1, 0], [1, 1], [0, 1]], pts = []; for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if ((a < 0) !== (b < 0)) { const t = a / (a - b), A = C[k], B2 = C[(k + 1) % 4]; pts.push([c.x0 - PAD + i + lerp(A[0], B2[0], t), c.z0 - PAD + j + lerp(A[1], B2[1], t)]); } } if (pts.length !== 2) continue;
      let [a, b] = pts; const ga = g2(...a), gb = g2(...b); if ((b[0] - a[0]) * ga[1] - (b[1] - a[1]) * ga[0] < 0) [a, b] = [b, a]; const na = g2(...a), nb = g2(...b), ya = height(...a), yb = height(...b);
      for (let k = 0; k < 3; k++) { const [o0, h0] = PR[k], [o1, h1] = PR[k + 1], A = [a[0] + na[0] * o0, ya + h0, a[1] + na[1] * o0], B1 = [b[0] + nb[0] * o0, yb + h0, b[1] + nb[1] * o0], C1 = [b[0] + nb[0] * o1, yb + h1, b[1] + nb[1] * o1], D1 = [a[0] + na[0] * o1, ya + h1, a[1] + na[1] * o1]; for (const [P, q] of [[A, na], [C1, nb], [B1, nb], [A, na], [D1, na], [C1, nb]]) { p.push(...P); const l = Math.hypot(nor[k][0], nor[k][1]); N.push(q[0] * nor[k][0] / l, nor[k][1] / l, q[1] * nor[k][0] / l); } }
    }
    if (!p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); const m = new THREE.Mesh(g, kerbM); m.receiveShadow = true; return m;
  }

  const lampG = mergeGeometries([new THREE.CylinderGeometry(0.05, 0.1, 8.2, 7).translate(0, 4.1, 0).toNonIndexed(), B(0.07, 0.07, 1.9).translate(0, 8.15, 0.9).toNonIndexed(), B(0.24, 0.1, 0.6).translate(0, 8.1, 1.8).toNonIndexed()]);
  // la sat: stâlpi de beton cu consolă, lampă și fire întinse de la unul la altul; pe câte unul e un cuib de barză
  const poleG = mergeGeometries([new THREE.CylinderGeometry(0.13, 0.25, 8.6, 4, 1).rotateY(PI / 4).translate(0, 4.3, 0).toNonIndexed(), B(1.5, 0.1, 0.1).translate(0, 8.15, 0).toNonIndexed(), B(0.06, 0.06, 1.5).rotateX(-0.12).translate(0, 7.35, 0.75).toNonIndexed(), B(0.2, 0.12, 0.5).translate(0, 7.42, 1.7).toNonIndexed(), ...[-0.68, -0.23, 0.23, 0.68].map((x) => B(0.07, 0.16, 0.07).translate(x, 8.28, 0).toNonIndexed())]), poleM = S({ color: 0xa9a498, roughness: 0.95 }), wireM = new THREE.LineBasicMaterial({ color: night ? 0x060607 : 0x2c2e31 }), nestM = S({ color: 0x6b5334, roughness: 1 }); if (night) snowOn(nestM, 0.9);
  function poleWires(c, Z) {
    const line = [], near = around(c).flatMap((n) => n.lamps.filter((p) => p[3])), G = new THREE.Group(), nests = [];
    for (const p of Z) {
      const cs = Math.cos(p[2]), sn = Math.sin(p[2]), hp = height(p[0], p[1]) + 8.34; let q = null, m = 56;
      for (const e of near) { const x = e[0] - p[0], z = e[1] - p[1], d = Math.hypot(x, z); if (d > 12 && d < m && (x * cs - z * sn) / d > 0.9 && Math.cos(e[2] - p[2]) > 0.8) { m = d; q = e; } }
      if (q) { const hq = height(q[0], q[1]) + 8.34, c2 = Math.cos(q[2]), s2 = Math.sin(q[2]); for (const o of [-0.68, -0.23, 0.23, 0.68]) { let a = null; for (let i = 0; i <= 5; i++) { const t = i / 5, e = [lerp(p[0] + sn * 0 + cs * o, q[0] + c2 * o, t), lerp(hp, hq, t) - 4 * t * (1 - t) * m * 0.014, lerp(p[1] - sn * o, q[1] - s2 * o, t)]; if (a) line.push(...a, ...e); a = e; } } }
      if (Math.abs(Math.round(p[0] * 7) + Math.round(p[1] * 13)) % 37 === 0) nests.push([p[0], hp - 0.05, p[1]]);
    }
    if (line.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(line, 3)); const l = new THREE.LineSegments(g, wireM); l.userData.own = true; G.add(l); }
    if (nests.length) G.add(inst(nestG, nestM, nests, (o, p) => o.position.set(...p))); return G.children.length ? G : null;
  }
  const nestG = new THREE.CylinderGeometry(0.75, 0.5, 0.55, 11).translate(0, 0.27, 0);
  const vineG = vineGeometry(), vineM = tk.foliage(S({ map: T.leaf.oak, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, color: night ? 0x9a9a96 : new THREE.Color(1.15, 1.35, 0.85) })); if (night) snowOn(vineM, 0.8, true);
  /** Ce nu e în date, dar se știe sigur că e acolo: copacii din păduri, rândurile de vie, gardurile din fața curților. */
  function grow(c) {
    if (c.wild) return; c.wild = true; const r = rng(Math.abs(c.i * 379 + c.j * 911) + 3), t = c.t, ox = c.x0, oz = c.z0, clear = (x, z, a, b) => fieldAt(x, z, 0) > a && fieldAt(x, z, 2) > b && fieldAt(x, z, 1) < -2 && !deckAt(x, z, 2.5);
    if (c.wood.length) { const g = Q.lod ? 9.5 : 8; for (let z = oz + g / 2; z < oz + CH; z += g) { const X = c.wood.map((P) => [P, rowHits([P], z)]); for (let x = ox + g / 2; x < ox + CH; x += g) { const px = x + (r() - 0.5) * g * 0.8, pz = z + (r() - 0.5) * g * 0.8, k = r(); if (!X.some(([, h]) => { let n = 0; while (n < h.length && h[n] < px) n++; return n & 1; }) || !clear(px, pz, 2, 1)) continue; const o = [px, pz, k < 0.05 ? 1 : 0]; o.t = t; c.trees.push(o); round(t, px, pz, 0.2); } } }
    if (c.vine.length) { c.vines = []; for (let z = oz + 1.5; z < oz + CH; z += 3) { const X = c.vine.map((P) => rowHits([P], z)); for (let x = ox + 2; x < ox + CH; x += 4) if (X.some((h) => { let n = 0; while (n < h.length && h[n] < x) n++; return n & 1; }) && clear(x, z, 3.5, 2)) c.vines.push([x, z, 0, r()]); } }
    c.fences = []; for (const q of c.roads) { if (q.k < 2 || q.k > 4 || q.y || q.dirt && q.open || q.len < 8) continue; for (const o of [1, -1]) { const n = Math.floor(q.len / 6), kind = Math.floor(rng(q.id * 3 + o + 2)() * 40); for (let i = 0; i < n; i++) { const a = along(q, (i + 0.5) * q.len / n), d = (q.w + 2.75) * o, x = a[0] + a[3] * d, z = a[1] - a[2] * d; if (x < ox || z < oz || x >= ox + CH || z >= oz + CH) continue; const ex = a[2] * 3, ez = a[3] * 3; if (!clear(x, z, 2.4, 0.4) || fieldAt(x + ex, z + ez, 0) < 2.4 || fieldAt(x - ex, z - ez, 0) < 2.4) continue;
      const bx = x + a[3] * o * 9, bz = z - a[2] * o * 9; if (!c.near.some((b) => b.st === 0 && bx > b.box[0] - 11 && bx < b.box[1] + 11 && bz > b.box[2] - 11 && bz < b.box[3] + 11) || houseD(x, z) > -0.5 || houseD(x + ex, z + ez) > -0.4 || houseD(x - ex, z - ez) > -0.4) continue; const l = q.len / n, ang = Math.atan2(-a[3], a[2]); if (c.trees.some((p) => Math.abs(p[0] - x) < 3 && Math.abs(p[1] - z) < 3) || c.stops.some((p) => Math.abs(p[0] - x) < 5 && Math.abs(p[1] - z) < 5)) continue; c.fences.push([x, z, ang, l, (kind + (i >> 2)) % 5, i % 4 === 2]); solid(t, x, z, ang, l / 2, 0.08); } } }
  }
  function details(c, step) {
    const G = c.detail;
    if (step < 2) { const a = step ? kerbs(c) : markings(c); if (a) G.add(a); if (step && c.signs.length) G.add(signMesh(c.signs, height, night)); if (step && c.fences?.length) { const f = fenceMesh(c.fences, height, Buf, fac); f && G.add(f); } if (step && c.vines?.length) G.add(inst(vineG, vineM, c.vines, (o, p) => { o.position.set(p[0], height(p[0], p[1]), p[1]); o.rotation.y = p[2]; o.scale.set(1, 0.85 + p[3] * 0.4, 1); }, null, false)); return; }
    if (step === 2) { if (c.trees.length) { c.far.visible = false; G.add(drawTrees(c, true)); } const at = (o, p) => { o.position.set(p[0], height(p[0], p[1]), p[1]); o.rotation.y = p[2]; }, A = c.lamps.filter((p) => !p[3]), Z = c.lamps.filter((p) => p[3]); if (A.length) G.add(inst(lampG, M.post, A, at)); if (Z.length) { G.add(inst(poleG, poleM, Z, at)); const w = poleWires(c, Z); w && G.add(w); } return; }
    const b = new Buf(), sp = [], sn = [], su = [], r = rng(c.i * 31 + c.j);
    for (const [h, flat, T, w] of c.balc || []) if (w.l > 5 && houseD((w.p[0] + w.q[0]) / 2 + w.n[0] * 1.6, (w.p[1] + w.q[1]) / 2 + w.n[1] * 1.6) < -0.2) balconies(b, h, flat, T, w);
    // aparate de aer condiționat, firme și copertine
    for (const h of c.own) if (!h.lm && h.st < 3 && h.y !== undefined) h.P.forEach((p, i) => { const q = h.P[(i + 1) % h.P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 6) return; const n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], st = h.st === 2 ? 3 : 3.3, m = Math.round(l / st), a = Math.atan2(n[0], n[1]); for (let j = 0; j < m; j++) for (let k = 1; k < h.fl; k++) if (r() < 0.12) { const t = (j + 1) / m - 0.12 / m; b.box(lerp(p[0], q[0], t) + n[0] * 0.18, h.y + k * FH[h.st] + 0.5, lerp(p[1], q[1], t) + n[1] * 0.18, 0.75, 0.52, 0.3, a, [226, 226, 222]); } });
    for (const e of c.fronts || []) for (let j = 0; j < e.m; j += 2) {
      const w = Math.min(2, e.m - j), t = (j + w / 2) / e.m, x = lerp(e.p[0], e.q[0], t), z = lerp(e.p[1], e.q[1], t), hw = e.l / e.m * w * 0.44, tx = (e.q[0] - e.p[0]) / e.l * hw, tz = (e.q[1] - e.p[1]) / e.l * hw, k = (e.k + j * 5) % 16, X = x + e.n[0] * 0.13, Z = z + e.n[2] * 0.13, y0 = e.y + e.fh * 0.785, y1 = e.y + e.fh * 0.965; if (r() < 0.12) continue;
      for (const [s, y, uu, vv] of [[1, y0, 0, 0], [-1, y0, 1, 0], [-1, y1, 1, 1], [1, y0, 0, 0], [-1, y1, 1, 1], [1, y1, 0, 1]]) { sp.push(X + tx * s, y, Z + tz * s); sn.push(...e.n); su.push(((k % 4) + uu) / 4, 1 - ((k >> 2) + 1 - vv) / 8); }
      if ((e.k + j) % 3 === 0) { const c1 = [[150, 40, 32], [38, 92, 70], [214, 196, 150], [40, 66, 110]][e.k & 3], y = e.y + e.fh * 0.76, d = 1.15; b.quad([X + tx + e.n[0] * d, y - 0.5, Z + tz + e.n[2] * d], [X - tx + e.n[0] * d, y - 0.5, Z - tz + e.n[2] * d], [X - tx, y, Z - tz], [X + tx, y, Z + tz], [e.n[0] * 0.4, 0.9, e.n[2] * 0.4], [0, 0.4, 1, 0.9], [...c1, L.plain]); b.quad([X + tx + e.n[0] * d, y - 0.75, Z + tz + e.n[2] * d], [X - tx + e.n[0] * d, y - 0.75, Z - tz + e.n[2] * d], [X - tx + e.n[0] * d, y - 0.5, Z - tz + e.n[2] * d], [X + tx + e.n[0] * d, y - 0.5, Z + tz + e.n[2] * d], e.n, [0, 0.4, 1, 0.9], [...c1, L.plain]); }
    }
    for (const [x, z, a, k] of c.shops) { // firmele de pe clădirile adevărate
      const nx = Math.sin(a), nz = Math.cos(a), hw = 1.35, X = x + nx * 0.14, Z = z + nz * 0.14, y0 = height(x + nx, z + nz) + 2.35, y1 = y0 + 0.62; b.box(x + nx * 0.07, y0 - 0.04, z + nz * 0.07, hw * 2 + 0.1, 0.7, 0.12, a, [70, 72, 74]);
      for (const [s, y, uu, vv] of [[-1, y0, 0, 0], [1, y0, 1, 0], [1, y1, 1, 1], [-1, y0, 0, 0], [1, y1, 1, 1], [-1, y1, 0, 1]]) { sp.push(X + nz * hw * s, y, Z - nx * hw * s); sn.push(nx, 0, nz); su.push(((k % 4) + uu) / 4, 1 - ((k >> 2) + 1 - vv) / 8); }
    }
    if (b.i.length) { const m = new THREE.Mesh(b.build(), fac); m.castShadow = m.receiveShadow = true; G.add(m); }
    if (sp.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); G.add(new THREE.Mesh(g, signM)); }
    // stații, bănci, semafoare
    const k = new Kit(M), at = (m, g, [x, z, a], l, y, f) => k.add(m, g, { at: [x + l * Math.cos(a) + f * Math.sin(a), height(x, z) + y, z - l * Math.sin(a) + f * Math.cos(a)], rot: [0, a, 0] });
    for (const p of c.stops) { for (const l of [-1.8, 1.8]) at('post', B(0.07, 2.4, 0.07), p, l, 1.2, -0.7), at('post', B(0.07, 2.4, 0.07), p, l, 1.2, 0.5); at('glass', B(3.6, 1.8, 0.02), p, 0, 1.25, -0.7); at('dark', B(4, 0.09, 1.6), p, 0, 2.42, -0.1); at('wood', B(2.6, 0.06, 0.4), p, -0.3, 0.48, -0.42); at('dark', B(0.06, 0.45, 0.35), p, -1.4, 0.23, -0.42); at('dark', B(0.06, 0.45, 0.35), p, 0.8, 0.23, -0.42); at('blue', B(0.5, 0.5, 0.04), p, 2.4, 2.45, 0.5); at('post', B(0.05, 2.5, 0.05), p, 2.4, 1.2, 0.5); }
    for (const p of c.benches) { at('wood', B(1.7, 0.05, 0.42), p, 0, 0.45, 0); at('wood', B(1.7, 0.36, 0.04), p, 0, 0.74, -0.22); for (const l of [-0.65, 0.65]) at('dark', B(0.05, 0.45, 0.4), p, l, 0.22, 0); }
    for (const p of c.lights) { at('post', new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8), p, 0, 1.8, 0); at('dark', B(0.3, 0.86, 0.22), p, 0, 3.4, -0.08); at('amber', new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14).rotateX(PI / 2), p, 0, 3.4, -0.2); }
    k.build(G); G.traverse((o) => { if (o.material === M.glass) o.castShadow = false; });
  }

  /* ---------- încărcare în jurul jucătorului ---------- */
  const active = new Set(), hooks = []; let jobs = [];
  const dist = (c, x, z) => Math.hypot(Math.max(0, Math.abs(c.x0 + CH / 2 - x) - CH / 2), Math.max(0, Math.abs(c.z0 + CH / 2 - z) - CH / 2));
  /** Mută geometria față de colțul pătratului: la zeci de km de origine, placa video nu mai are precizie pentru coordonate absolute. */
  const settle = (g, c) => { g.position.set(c.x0, 0, c.z0); for (const top of g.children) top.traverse((o) => { if (o.userData.local) return; o.userData.local = true; if (o.isInstancedMesh) { const a = o.instanceMatrix.array; for (let i = 12; i < a.length; i += 16) { a[i] -= c.x0; a[i + 2] -= c.z0; } o.instanceMatrix.needsUpdate = true; if (o.boundingSphere) { o.boundingSphere.center.x -= c.x0; o.boundingSphere.center.z -= c.z0; } } else if (o.isMesh || o.isLine) { o.geometry.translate(-c.x0, 0, -c.z0); o.geometry.computeBoundingSphere(); } }); };
  const freeze = (g, c) => { settle(g, c); g.traverse((o) => { o.matrixAutoUpdate = true; }); thaw(g); };
  const thaw = (g) => { g.updateMatrixWorld(true); g.traverse((o) => { o.matrixAutoUpdate = false; }); };
  const wipe = (g) => { g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if ((o.isMesh || o.isLine) && o.geometry !== lakeG) o.geometry.dispose(); }); g.removeFromParent(); };
  function work(c, x, z) { // face următoarea etapă lipsă; întoarce false când pătratul e gata
    if (c.level === 0 && !c.F) { buildField(c); return true; }
    if (c.level === 0) { c.base = new THREE.Group(); c.trash = []; buildGround(c); c.level = 1; group.add(c.base); active.add(c); freeze(c.base, c); far2?.dirty(); return true; }
    if (c.sea) return false;
    if (c.level === 1 && !c.wild) { grow(c); return true; }
    if (c.level === 1) { buildHouses(c); if (c.decks.length) { const g = deckMesh(c, { Buf, fac, deckM, height, fieldAt, inside: (x, z) => x >= c.x0 && z >= c.z0 && x < c.x0 + CH && z < c.z0 + CH }); g && c.base.add(g); } if (c.rails.length) { const g = railMesh(c, height, railM, CH); g && c.base.add(g); } c.far = drawTrees(c, false); c.base.add(c.far); c.level = 2; freeze(c.base, c); return true; }
    if (dist(c, x, z) < NEAR && c.level < 6) { if (c.level === 2) { c.detail = new THREE.Group(); group.add(c.detail); } details(c, c.level - 2); c.level++; if (c.level === 6) hooks.forEach((h) => h(c, true)); freeze(c.detail, c); return true; }
    return false;
  }
  const drop = (c, all) => { if (c.level > 2) { if (c.level === 6) hooks.forEach((h) => h(c, false)); wipe(c.detail); c.detail = null; c.level = 2; c.far.visible = true; } if (!all) return; wipe(c.base); c.trash.forEach((t) => t.dispose()); c.F = c.I = c.T = c.base = c.far = c.edge = c.balc = null; c.level = 0; active.delete(c); far2?.dirty(); };
  const lamps = [], points = new THREE.Points(new THREE.BufferGeometry(), lampGlow()); lamps.points = points; points.frustumCulled = false; points.renderOrder = 6; points.visible = night; group.add(points);
  let lit = { x: 1e9, z: 0 }, far2 = null; const cityHole = () => false;
  function relight(x, z) { lit = { x, z }; lamps.length = 0; const P = []; for (const c of ring(x, z, COUNTY ? 320 : 230)) for (const p of c.lamps) { const v = V(p[0] + Math.sin(p[2]) * 1.8, height(p[0], p[1]) + 8, p[1] + Math.cos(p[2]) * 1.8); v.k = 125; P.push(v); if (Math.hypot(v.x - x, v.z - z) < 90) lamps.push(v); } while (lamps.length < 6) lamps.push(V(x + 400 + lamps.length, 0, z)); points.geometry.dispose(); points.position.set(Math.round(x), 0, Math.round(z)); points.geometry = new THREE.BufferGeometry().setFromPoints(P.map((v) => v.clone().sub(points.position))); }
  const ring = (x, z, R) => { const L = []; for (let j = Math.floor((z - R - BZ) / CH); j <= Math.floor((z + R - BZ) / CH); j++) for (let i = Math.floor((x - R - BX) / CH); i <= Math.floor((x + R - BX) / CH); i++) { const c = chunkAt(i * CH + BX + CH / 2, j * CH + BZ + CH / 2); if (c && dist(c, x, z) < R) L.push(c); } return L; };
  /** Se cheamă la fiecare cadru; budget = milisecunde puse deoparte pentru construit. */
  function stream(x, z, budget = 3) {
    if (!seen || Math.hypot(seen.x - x, seen.z - z) > 12) {
      seen = { x, z }; jobs = ring(x, z, RANGE).filter((c) => { for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (!ready(c.i + i, c.j + j) && (COUNTY && char(Math.floor((c.i + i) / 16), Math.floor((c.j + j) / 16)) === 'x')) return false; return true; }).sort((a, b) => dist(a, x, z) - dist(b, x, z)); for (const c of [...active]) { const d = dist(c, x, z); if (d > RANGE + 70) drop(c, true); else if (d > NEAR + 50) drop(c, false); }
      if (night && Math.hypot(lit.x - x, lit.z - z) > 25) relight(x, z);
    }
    if (!seenT || Math.hypot(seenT.x - x, seenT.z - z) > 60) { seenT = { x, z }; fetchTiles(x, z); } far2?.update(x, z);
    const t = performance.now(); let k = 0; while (queue.length && (k++ === 0 || performance.now() - t < budget)) { queue.sort((a, b) => away(a[0], x, z) - away(b[0], x, z)); if (!tiles.has(tileKey(queue[0][0].i, queue[0][0].j)) || queue[0][1].next().done) queue.shift(); }
    while (jobs.length && (k++ === 0 || performance.now() - t < budget)) if (!work(jobs[0], x, z)) jobs.shift();
    return jobs.length;
  }

  /** Așteaptă până când locul e gata de condus: la pornire și după un drum rapid spre alt oraș. */
  async function arrive(x, z) { onDeck = false; seen = seenT = null; for (let n = 0; ; n++) { stream(x, z, 40); if (ready(Math.floor((x - BX) / CH), Math.floor((z - BZ) / CH)) && !queue.length && ![...tiles.values()].some((t) => t.state === 1) && seen && !jobs.length) return; if (fails > 6) throw new Error('Harta lipsește'); await new Promise((f) => setTimeout(f, queue.length || jobs.length ? 0 : 60)); } }
  const zone = (x, z) => { if (!COUNTY) return null; let o = null, m = 1; for (const [n, a, b] of D.zones) { const d = Math.hypot(x - a, z - b) / 750; if (d < m) { m = d; o = [n, 'Constanța']; } } if (o) return o; if (cityness(Math.floor(x / CH), Math.floor(z / CH)) < 0.1) return null; m = 1e9; for (const [n, a, b, k] of D.places) { const d = Math.hypot(x - a, z - b) / [1, 1.7, 2.6][k]; if (d < m && d < 2200) { m = d; o = [n, '']; } } return o; };

  /* ---------- cerul și marea ---------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), night ? nightSky() : skyMaterial(T.sky)); sky.renderOrder = 6; sky.frustumCulled = false; group.add(sky);
  const seaM = S({ color: night ? 0x05080b : 0x12404a, roughness: night ? 0.25 : 0.16, metalness: 0.05 });
  seaM.onBeforeCompile = (s) => {
    s.uniforms.wT = WIND; s.uniforms.tNoise = NOISE; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = (modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 wp; uniform float wT; ${NOISE_GLSL}
      float wv(vec2 p){ return vn(p*.13+vec2(wT*.14,wT*.05))*1.1+vn(p.yx*.31-vec2(wT*.21,wT*.1))*.5+vn(p*.9+wT*.4)*.16; }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ float e=.35, a=wv(wp), k=1./(1.+vViewPosition.z*.012); vec3 n=normalize(vec3((a-wv(wp+vec2(e,0.)))/e*k, 1., (a-wv(wp+vec2(0.,e)))/e*k)); normal=normalize((viewMatrix*vec4(n,0.)).xyz); }')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb += vec3(${night ? '.03' : '.5'})*smoothstep(.62,.8,vn(wp*vec2(.5,.9)+wT*.12))*smoothstep(.55,.8,vn(wp*2.3+wT*.3))*smoothstep(.45,.7,vn(wp*.05+wT*.02));`);
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-PI / 2), seaM); water.position.y = SEA; water.visible = COUNTY || D.sea.length > 0; water.renderOrder = 5.5; water.layers.enable(1); group.add(water);

  const surfaceAt = (x, z) => { if (onDeck && deckAt(x, z)) return 0; const r = fieldAt(x, z, 0); if (r < 0) return 0; const a = fieldAt(x, z, 3); if (a < 0.28 && a - r < 0.4) return 1; if (fieldAt(x, z, 2) < 0) return wild(x, z) > 0.5 ? 2 : 0; if (a < 2.4) return 0; if (wild(x, z) > 0.6) return 2; const c = chunkAt(x, z); if (!c || !c.I) return 0; const k = (Math.min(IN - 1, Math.max(0, Math.floor((z - c.z0 + PAD) * 2))) * IN + Math.min(IN - 1, Math.max(0, Math.floor((x - c.x0 + PAD) * 2)))) * 4; return c.I[k + 1] > 120 || c.I[k + 2] > 120 ? 2 : 0; };

  /** Cât se poate depărta camera de mașină până dă de o clădire (0..1). */
  const sight = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dz), n = Math.ceil(l / 0.5); for (let i = 1; i <= n; i++) { const t = i / n, q = cellAt(a.x + dx * t, a.z + dz * t); if (!q || !q.b.length) continue; if (houseD(a.x + dx * t, a.z + dz * t) > -0.35 && a.y + dy * t < 26) return Math.max(0.12, (i - 1) / n); } return 1; };
  const deckM = S({ map: T.asphalt, color: 0xffffff, roughness: 0.95 }), railM = S({ map: railTexture(), roughness: 0.9 }); deckM.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', 'float dk = texture2D(map, vMapUv).r, dl = texture2D(map, vMapUv.yx*.23+.3).r; diffuseColor.rgb = vec3(.104,.103,.101)*(.4+dk)*(.74+dl*.42)*.98;'); }; if (night) { snowOn(deckM, 0.55); snowOn(railM, 0.6); }
  far2 = COUNTY ? horizon({ D, T, night, group, built: (i, j) => (chunk(i, j)?.level || 0) > 0 || cityHole(i, j), corner }) : null; const mills = COUNTY ? turbines({ D, group, height: coarse, night }) : null;
  if (COUNTY && !night) { sky.scale.setScalar(9); water.scale.setScalar(4); }
  const movers = [], NONE = { b: [], s: [], c: [] };
  return {
    group, map, city: true, county: COUNTY, wall: 0, wallD, groundWall, grad, houseD, height: roadY, ground: height, track, deckAt, wild, zone, arrive, ready: (x, z) => !!chunkAt(x, z)?.F, places: D.places, zones: D.zones, tiles, fieldAt, surfaceAt, nearest, along, sky, lamps, headAt, sight, stream, chunkAt, active, nodes, roads, settle, hooks, movers, solids: movers, fans: [],
    /** Obstacolele din jurul unui punct: dreptunghiuri (și mașinile din trafic) și cercuri. */
    around: (x, z) => { const l = onDeck ? NONE : cellAt(x, z) || NONE, y = roadY(x, z); return { boxes: movers.length ? l.s.concat(movers.filter((m) => (m.x - x) ** 2 + (m.z - z) ** 2 < 64 && Math.abs((m.y ?? y) - y) < 2.5)) : l.s, rounds: l.c }; },
    boxD, free: (x, z, m) => houseD(x, z) < -m, follow() { water.position.x = sky.position.x; water.position.z = sky.position.z; mills?.update(sky.position); },
  };
}
