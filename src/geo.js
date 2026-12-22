// Unelte de geometrie: panouri de caroserie, profile măturate, unire pe materiale.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from '../vendor/jsm/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3;

/** Interpolare Catmull-Rom monotonă prin perechi [x, y] sortate crescător după x. */
export function curve(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0]);
  const n = p.length;
  const m = p.map((_, i) => {
    if (i === 0) return (p[1][1] - p[0][1]) / (p[1][0] - p[0][0]);
    if (i === n - 1) return (p[n - 1][1] - p[n - 2][1]) / (p[n - 1][0] - p[n - 2][0]);
    const a = (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0]);
    const b = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0;
    while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i]
      + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

/** Puncte pe un arc de cerc (unghiuri în radiani). */
export function arc(cx, cy, r, a0, a1, n = 20) {
  const o = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return o;
}

/** Rotunjește colțurile unui poligon; r poate fi număr sau listă pe colțuri. */
export function roundPoly(pts, r, seg = 5) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const rr = Array.isArray(r) ? r[i] : r;
    if (!rr) { out.push(p); continue; }
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const k = Math.min(rr, da * 0.48, db * 0.48);
    const s = [p[0] + (a[0] - p[0]) / da * k, p[1] + (a[1] - p[1]) / da * k];
    const e = [p[0] + (b[0] - p[0]) / db * k, p[1] + (b[1] - p[1]) / db * k];
    for (let j = 0; j <= seg; j++) {
      const t = j / seg, u = 1 - t;
      out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]);
    }
  }
  return out;
}

const signedArea = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

function splitAt(p, lines) {
  const o = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], ts = [];
    for (const ax of [0, 1]) for (const c of lines[ax]) { const t = (c - a[ax]) / (b[ax] - a[ax]); if (t > 1e-4 && t < 1 - 1e-4) ts.push(t); }
    ts.sort((x, y) => x - y); o.push(a);
    for (const t of ts) o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return o;
}

function cutTri(t, ax, c) {
  const d = t.map((p) => { const q = p[ax] - c; return Math.abs(q) < 1e-6 ? 0 : q; });
  if (d.every((q) => q >= 0) || d.every((q) => q <= 0)) return [t];
  const A = [], B = [];
  for (let i = 0; i < 3; i++) {
    const p = t[i], q = t[(i + 1) % 3], dp = d[i], dq = d[(i + 1) % 3];
    if (dp >= 0) A.push(p); if (dp <= 0) B.push(p);
    if (dp * dq < 0) { const k = dp / (dp - dq), m = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; m[ax] = c; A.push(m); B.push(m); }
  }
  const fan = (P) => { const r = []; for (let i = 1; i < P.length - 1; i++) r.push([P[0], P[i], P[i + 1]]); return r; };
  return [...fan(A), ...fan(B)];
}

/** Celulele acoperite complet devin două triunghiuri curate; doar cele de pe margine rămân tăiate. */
function mergeCells(tris, lines, o) {
  const L = lines.map((l, ax) => [Math.min(...o.map((p) => p[ax])) - 1e-9, ...l.slice().sort((a, b) => a - b), Math.max(...o.map((p) => p[ax])) + 1e-9]);
  const find = (l, x) => { let a = 0, b = l.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (l[m] <= x) a = m; else b = m; } return a; };
  const cells = new Map();
  for (const t of tris) {
    const ar = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2;
    if (ar < 1e-10) continue;
    const i = find(L[0], (t[0][0] + t[1][0] + t[2][0]) / 3), j = find(L[1], (t[0][1] + t[1][1] + t[2][1]) / 3), k = i * 10000 + j;
    let c = cells.get(k); if (!c) cells.set(k, c = { i, j, ar: 0, t: [] });
    c.ar += ar; c.t.push(t);
  }
  const out = [];
  for (const c of cells.values()) {
    const [x0, x1, y0, y1] = [L[0][c.i], L[0][c.i + 1], L[1][c.j], L[1][c.j + 1]];
    if (c.t.length > 2 && Math.abs(c.ar - (x1 - x0) * (y1 - y0)) < 1e-7) out.push([[x0, y0], [x1, y0], [x1, y1]], [[x0, y0], [x1, y1], [x0, y1]]);
    else out.push(...c.t);
  }
  return out;
}

/**
 * Panou: contur 2D (u,v) + găuri, așezat pe suprafața map(u,v) -> Vector3.
 * Normalele se calculează analitic din suprafață, deci reflexiile rămân curate.
 */
export function panel(outline, map, { holes = [], edge = 0.07, flip = false, flange = 0.02, uv = null, uCuts = [], vCuts = [] } = {}) {
  let o = outline.slice(); if (signedArea(o) < 0) o.reverse();
  const hs = holes.map((h) => { const q = h.slice(); if (signedArea(q) > 0) q.reverse(); return q; });
  const pre = (p) => { const q = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.22); for (let j = 0; j < n; j++) q.push([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n)]); }); return q; };
  o = pre(o); for (let i = 0; i < hs.length; i++) hs[i] = pre(hs[i]);
  const toV = (a) => a.map((p) => new THREE.Vector2(p[0], p[1]));
  const faces = THREE.ShapeUtils.triangulateShape(toV(o), hs.map(toV));
  const all = o.concat(...hs);
  let tris = faces.map((f) => f.map((i) => all[i]));
  // tăiem triunghiurile după o grilă: rezultă o plasă regulată, fără triunghiuri-așchii în reflexii
  const lines = [uCuts, vCuts].map((extra, ax) => {
    const q = o.map((p) => p[ax]), lo = Math.min(...q), hi = Math.max(...q), l = extra.filter((c) => c > lo && c < hi);
    for (let c = Math.ceil(lo / edge) * edge; c < hi; c += edge) if (!extra.some((e) => Math.abs(e - c) < edge * 0.35)) l.push(c);
    return l;
  });
  for (const ax of [0, 1]) for (const c of lines[ax]) tris = tris.flatMap((t) => cutTri(t, ax, c));
  tris = mergeCells(tris, lines, o);
  o = splitAt(o, lines); for (let i = 0; i < hs.length; i++) hs[i] = splitAt(hs[i], lines);
  const pos = [], nor = [], uvs = [], cache = new Map(), e = 0.0015;
  const du = new V3(), dv = new V3();
  const at = (p) => {
    const k = p[0].toFixed(5) + ',' + p[1].toFixed(5);
    let r = cache.get(k);
    if (!r) {
      const P = map(p[0], p[1]);
      du.subVectors(map(p[0] + e, p[1]), map(p[0] - e, p[1]));
      dv.subVectors(map(p[0], p[1] + e), map(p[0], p[1] - e));
      const N = new V3().crossVectors(du, dv).normalize(); if (flip) N.negate();
      r = { P, N }; cache.set(k, r);
    }
    return r;
  };
  const put = (P, N, q) => { pos.push(P.x, P.y, P.z); nor.push(N.x, N.y, N.z); const w = uv ? uv(q[0], q[1]) : q; uvs.push(w[0], w[1]); };
  for (const t of tris) for (const i of flip ? [0, 2, 1] : [0, 1, 2]) { const r = at(t[i]); put(r.P, r.N, t[i]); }
  if (flange > 0) {
    for (const ring of [o, ...hs]) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], A = at(a), B = at(b);
        const A2 = A.P.clone().addScaledVector(A.N, -flange), B2 = B.P.clone().addScaledVector(B.N, -flange);
        const N = new V3().subVectors(B.P, A.P).cross(A.N).normalize(); if (flip) N.negate();
        const q = flip ? [[A.P, a], [B.P, b], [B2, b], [A.P, a], [B2, b], [A2, a]] : [[A.P, a], [B2, b], [B.P, b], [A.P, a], [A2, a], [B2, b]];
        // muchia îndoită a panoului e marcată în uv, ca materialul s-o întunece: așa se citesc rosturile
        for (const [P, w] of q) put(P, N, uv ? w : [-9, P === A.P || P === B.P ? 0.45 : 1]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

/** Bandă (chedere, ornamente) de-a lungul unui contur așezat pe suprafață. */
export function trim(line, map, width, lift, { closed = true, flip = false } = {}) {
  const n = line.length, rows = [], e = 0.002;
  for (let i = 0; i < n; i++) {
    const p = line[i], a = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const N = new V3().crossVectors(map(p[0] + e, p[1]).sub(map(p[0] - e, p[1])), map(p[0], p[1] + e).sub(map(p[0], p[1] - e))).normalize();
    if (flip) N.negate();
    const q = [[-1, -0.004], [-0.8, lift], [0.8, lift], [1, -0.004]].map(([s, h]) => map(p[0] - ty * s * width / 2, p[1] + tx * s * width / 2).addScaledVector(N, h));
    rows.push(q);
  }
  return gridStrip(rows, closed, flip);
}

function gridStrip(rows, closed, flip) {
  const pos = [], n = rows.length, m = rows[0].length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const A = rows[i], B = rows[(i + 1) % n];
    for (let j = 0; j < m - 1; j++) {
      const q = flip ? [A[j], B[j + 1], B[j], A[j], A[j + 1], B[j + 1]] : [A[j], B[j], B[j + 1], A[j], B[j + 1], A[j + 1]];
      for (const P of q) pos.push(P.x, P.y, P.z);
    }
  }
  return finish(pos);
}

function finish(pos, crease = 0.7) {
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g = toCreasedNormals(g, crease);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}

/** Profil [ieșire, y] măturat de-a lungul unui traseu [x, z] în plan orizontal. */
export function sweepPlan(path, profile, { closed = false, capEnds = true, crease = 0.6 } = {}) {
  const n = path.length, rows = [];
  for (let i = 0; i < n; i++) {
    const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    rows.push(profile.map(([o, y]) => new V3(path[i][0] + tz * o, y, path[i][1] - tx * o)));
  }
  const pos = [], m = profile.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < m; j++) {
    const A = rows[i], B = rows[(i + 1) % n], k = (j + 1) % m;
    for (const P of [A[j], A[k], B[k], A[j], B[k], B[j]]) pos.push(P.x, P.y, P.z);
  }
  if (capEnds && !closed) {
    const f = THREE.ShapeUtils.triangulateShape(profile.map((p) => new THREE.Vector2(p[0], p[1])), []);
    for (const t of f) { for (const i of [t[0], t[2], t[1]]) { const P = rows[0][i]; pos.push(P.x, P.y, P.z); } for (const i of t) { const P = rows[n - 1][i]; pos.push(P.x, P.y, P.z); } }
  }
  return finish(pos, crease);
}

export function tube(points, r, seg = 24, rad = 8, closed = false) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new V3(...p)), closed, 'catmullrom', 0.3);
  return new THREE.TubeGeometry(c, seg, r, rad, closed);
}

/** Formă solidă din secțiuni eliptice (membre, torso): [centru, rx, rz] pe axa Y. */
export function limb(sections, rad = 14) {
  const pos = [], idx = [], uv = [];
  sections.forEach(([y, rx, rz, ox = 0, oz = 0, pow = 2], i) => {
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 2 / pow;
      pos.push(ox + Math.sign(c) * Math.abs(c) ** k * rx, y, oz + Math.sign(s) * Math.abs(s) ** k * rz);
      uv.push(j / rad, i / (sections.length - 1));
    }
  });
  const w = rad + 1;
  for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < rad; j++) { const a = i * w + j; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  // coase normalele la îmbinare
  const N = g.attributes.normal;
  for (let i = 0; i < sections.length; i++) {
    const a = i * w, b = a + rad, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1;
    N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

export function mirrorX(g) {
  const o = (g.index ? g.toNonIndexed() : g.clone());
  const p = o.attributes.position, n = o.attributes.normal, u = o.attributes.uv;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
  for (const a of [p, n, u]) if (a) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) {
    const t = a.array[(i + 1) * a.itemSize + k]; a.array[(i + 1) * a.itemSize + k] = a.array[(i + 2) * a.itemSize + k]; a.array[(i + 2) * a.itemSize + k] = t;
  }
  return o;
}

/** Adună geometrii pe materiale și le unește, ca să fie puține apeluri de desenare. */
export class Kit {
  constructor(mats) { this.mats = mats; this.parts = {}; }
  add(mat, g, { at, rot, scale, both = false } = {}) {
    let q = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    q.morphAttributes = {};
    if (!q.attributes.uv) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2));
    if (at || rot || scale) {
      q.applyMatrix4(new THREE.Matrix4().compose(new V3(...(at || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), new V3(...(scale || [1, 1, 1]))));
    }
    q.clearGroups();
    (this.parts[mat] ||= []).push(q);
    if (both) this.parts[mat].push(mirrorX(q));
    return this;
  }
  build(target = new THREE.Group(), { cast = true, receive = true } = {}) {
    for (const [k, list] of Object.entries(this.parts)) {
      if (!this.mats[k]) throw new Error('Material lipsă: ' + k);
      const m = new THREE.Mesh(mergeGeometries(list, false), this.mats[k]);
      m.name = k; m.castShadow = cast && !this.mats[k].transparent; m.receiveShadow = receive;
      target.add(m);
    }
    return target;
  }
}
