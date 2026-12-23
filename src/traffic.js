// Viața orașului: mașini parcate, trafic care circulă pe străzile reale și oameni pe trotuare.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { lerp } from './geo.js';
import { crowd } from './life.js';
import { rng } from './textures.js';
import { snowOn, WIND } from './world.js';

const PI = Math.PI, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const COLORS = [0xe9e9e6, 0xc3c7ca, 0x8d9296, 0x26282b, 0x101113, 0x7a1a17, 0x1f3f6b, 0x4c5a63, 0xb9b4a6, 0x2f4a3a, 0xf2f2ef, 0x9aa3a8];
const TYPES = [ // lungime, înălțime, capotă, portbagaj, bază parbriz, plafon față, plafon spate, bază lunetă
  { L: 4.3, H: 1.5, hood: 0.92, boot: 0.98, ws: 0.95, rf: 0.25, rr: -0.95, bw: -1.5, W: 0.86 },
  { L: 3.95, H: 1.5, hood: 0.94, boot: 0.98, ws: 0.95, rf: 0.3, rr: -1.45, bw: -1.88, W: 0.85 },
  { L: 4.35, H: 1.68, hood: 1.06, boot: 1.08, ws: 0.95, rf: 0.3, rr: -1.6, bw: -2.05, W: 0.9 }];

/** Mașină obișnuită, din puține triunghiuri: vopseaua separat de geamuri, roți și lumini. */
function carGeometry(t) {
  const pos = [], idx = [], F = t.L / 2, belt = t.hood, gc = t.H > 1.6 ? 0.24 : 0.17;
  // caroseria de jos: secțiuni de-a lungul mașinii [z, lățime, jos, sus]
  const st = [[F, 0.62, 0.42, 0.62], [F - 0.06, 0.8, 0.28, belt - 0.2], [F - 0.28, 0.93, gc, belt - 0.09], [t.ws + 0.3, 1, gc, belt], [t.ws, 1, gc, belt + 0.03], [0, 1, gc, belt + 0.04], [t.bw, 1, gc, t.boot + 0.03], [-F + 0.25, 0.95, gc, t.boot - 0.01], [-F + 0.05, 0.86, 0.3, t.boot - 0.1], [-F, 0.7, 0.44, t.boot - 0.3]];
  const ring = ([z, w, lo, hi]) => { const W = t.W * w, m = lerp(lo, hi, 0.55); return [[W * 0.86, lo], [W, lerp(lo, hi, 0.2)], [W, m], [W * 0.95, hi - 0.05], [W * 0.8, hi], [-W * 0.8, hi], [-W * 0.95, hi - 0.05], [-W, m], [-W, lerp(lo, hi, 0.2)], [-W * 0.86, lo]].map(([x, y]) => [x, y, z]); };
  st.forEach((s) => ring(s).forEach((p) => pos.push(...p))); const n = 10; for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
  for (const [o, s] of [[0, 1], [(st.length - 1) * n, -1]]) for (let j = 1; j < n - 1; j++) s > 0 ? idx.push(o, o + j, o + j + 1) : idx.push(o, o + j + 1, o + j);
  const shell = (P, I) => { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g = g.toNonIndexed(); g.computeVertexNormals(); return g; };
  const body = toCreasedNormals(shell(pos, idx), 0.75), base = [[t.W * 0.93, belt + 0.02], [t.W * 0.7, t.H]];
  const box8 = (z0, z1, z2, z3, y0, y1, w0, w1) => { const p = [[w0, y0, z0], [-w0, y0, z0], [-w0, y0, z3], [w0, y0, z3], [w1, y1, z1], [-w1, y1, z1], [-w1, y1, z2], [w1, y1, z2]].flat(); return shell(p, [0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0, 4, 7, 6, 4, 6, 5]); };
  const y0 = base[0][1], y1 = base[1][1], roof = box8(t.rf + 0.06, t.rf - 0.05, t.rr + 0.05, t.rr - 0.06, y1 - 0.05, y1, base[1][0] + 0.035, base[1][0] - 0.05), pillars = []; // plafonul și stâlpii
  const slant = (z0, z1, x0, x1, w) => { const g = B(w, 1, w), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) + 0.5; p.setXYZ(i, p.getX(i) + lerp(x0, x1, k), lerp(y0, y1 - 0.03, k), p.getZ(i) + lerp(z0, z1, k)); } g.computeVertexNormals(); return g.toNonIndexed(); };
  for (const s of [1, -1]) pillars.push(slant(t.ws, t.rf, s * (base[0][0] - 0.02), s * base[1][0], 0.06), slant(-0.32, -0.36, s * base[0][0], s * (base[1][0] + 0.02), 0.06), slant(t.bw + 0.05, t.rr, s * (base[0][0] - 0.02), s * base[1][0], 0.13));
  for (const s of [1, -1]) pillars.push(B(0.14, 0.12, 0.09).translate(s * (t.W + 0.05), belt + 0.13, t.ws - 0.22).toNonIndexed());
  const strip = (g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g; }, tone = (g, c) => { g = strip(g.index ? g.toNonIndexed() : g); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set(c, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const trim = [tone(box8(t.ws, t.rf, t.rr, t.bw, y0 - 0.02, y1 - 0.03, base[0][0] - 0.02, base[1][0]), [0.022, 0.028, 0.034])];
  const zf = F - 0.74, zr = -F + 0.78; for (const z of [zf, zr]) for (const s of [1, -1]) trim.push(tone(new THREE.CylinderGeometry(0.315, 0.315, 0.2, 16).rotateZ(PI / 2).translate(s * (t.W - 0.09), 0.315, z), [0.016, 0.016, 0.017]), tone(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 10).rotateZ(PI / 2).translate(s * (t.W + 0.015), 0.315, z), [0.4, 0.41, 0.42]), tone(new THREE.CylinderGeometry(0.385, 0.385, 0.03, 18).rotateZ(PI / 2).translate(s * (t.W - 0.012), 0.33, z), [0.012, 0.012, 0.013]));
  trim.push(tone(B(1, 0.12, 0.04).translate(0, 0.52, F - 0.01), [0.02, 0.02, 0.022]), tone(B(0.5, 0.11, 0.03).translate(0, 0.38, F + 0.01), [0.8, 0.8, 0.78]), tone(B(0.5, 0.11, 0.03).translate(0, 0.6, -F - 0.005), [0.8, 0.8, 0.78]), tone(B(t.W * 1.7, 0.1, t.L - 1.2).translate(0, gc + 0.02, 0), [0.012, 0.012, 0.012]));
  const lights = []; for (const s of [1, -1]) lights.push(tone(B(0.34, 0.14, 0.12).translate(s * (t.W * 0.66), belt - 0.27, F - 0.07), [0.95, 0.93, 0.85]), tone(B(0.26, 0.2, 0.1).translate(s * (t.W * 0.7), t.boot - 0.26, -F + 0.04), [0.62, 0.02, 0.015]));
  return { paint: mergeGeometries([body, strip(roof), ...pillars.map(strip)]), trim: mergeGeometries(trim), lights: mergeGeometries(lights) };
}

export function createTraffic({ renderer, scene, world, human, night, Q }) {
  const S = (o) => new THREE.MeshStandardMaterial(o), h = world.ground, geo = TYPES.map(carGeometry), o = new THREE.Object3D(), c3 = new THREE.Color();
  const paint = S({ color: 0xffffff, roughness: 0.34, metalness: 0.2 }), trim = S({ vertexColors: true, roughness: 0.35, metalness: 0.15 }), off = S({ vertexColors: true, roughness: 0.2 }), on = night ? new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(5, 5, 5) }) : off; if (night) { snowOn(paint, 0.95); snowOn(trim, 0.95); }
  const pose = (x, z, a, y) => { const s = Math.sin(a), c = Math.cos(a), f = h(x + s * 1.3, z + c * 1.3), b = h(x - s * 1.3, z - c * 1.3); o.position.set(x, y ?? (f + b) / 2, z); o.rotation.set(-Math.atan2(f - b, 2.6), a, 0, 'YXZ'); o.updateMatrix(); return o.matrix; };

  /* mașini parcate: apar și dispar odată cu pătratul lor de oraș */
  const park = (c, show) => {
    if (show) { const L = [[], [], []]; c.cars.forEach((p, i) => L[Math.abs(i * 7 + c.i) % 5 % 3].push([...p, i])); L.forEach((l, t) => { if (!l.length) return; for (const [g, m] of [[geo[t].paint, paint], [geo[t].trim, trim], [geo[t].lights, off]]) { const I = new THREE.InstancedMesh(g, m, l.length); l.forEach((p, i) => { I.setMatrixAt(i, pose(p[0], p[1], p[2])); if (m === paint) I.setColorAt(i, c3.setHex(COLORS[Math.abs(p[3] * 5 + c.j * 3) % COLORS.length])); }); I.castShadow = m !== off; I.receiveShadow = true; I.computeBoundingSphere(); I.userData.shared = true; I.updateMatrixWorld(); I.matrixAutoUpdate = false; c.detail.add(I); } }); }
    people.dirty = true;
  }; world.hooks.push(park);

  /* trafic */
  const N = night ? 12 : Q.lod ? 14 : 18, rand = Math.random, cars = [], mesh = geo.map((g) => [[g.paint, paint], [g.trim, trim], [g.lights, on]].map(([q, m]) => { const I = new THREE.InstancedMesh(q, m, N); I.count = 0; I.frustumCulled = false; I.castShadow = m !== on && !night; I.receiveShadow = true; scene.add(I); return I; }));
  const lane = (r, dir) => r.one ? (r.w > 4 ? -r.w * 0.42 : 0) : -r.w * 0.5; // față de axul străzii, spre dreapta sensului de mers
  const point = (car, s) => { const r = car.r, a = world.along(r, car.dir > 0 ? s : r.len - s), k = car.dir, o2 = lane(r); return [a[0] + a[3] * k * o2, a[1] - a[2] * k * o2, a[2] * k, a[3] * k]; };
  const pick = (r, dir) => { // continuarea la capătul străzii, de preferat drept înainte
    const n = dir > 0 ? r.b : r.a, e = world.along(r, dir > 0 ? r.len : 0), ex = e[2] * dir, ez = e[3] * dir, opts = []; for (const q of world.nodes.get(n) || []) { if (q === r || q.k < 2) continue; for (const d of [1, -1]) { if ((d > 0 ? q.a : q.b) !== n || (q.one && d < 0)) continue; const a = world.along(q, d > 0 ? 0 : q.len), dot = (a[2] * ex + a[3] * ez) * d; if (dot > -0.6) opts.push([q, d, (dot + 1.05) ** 2 * (q.k > 2 ? 2 : 0.6)]); } }
    let t = opts.reduce((s, q) => s + q[2], 0) * rand(); for (const q of opts) if ((t -= q[2]) <= 0) return q; return null;
  };
  function spawn(car, p, any) {
    for (let t = 0; t < 14; t++) {
      const a = rand() * 2 * PI, d = any ? 40 + rand() * 150 : (night ? 110 : 150) + rand() * 70, n = world.nearest(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, rand() < 0.75 ? 3 : 2); if (!n || n.r.len < 12 || world.chunkAt(n.x, n.z)?.level < 3) continue;
      const dir = n.r.one || rand() < 0.5 ? 1 : -1; Object.assign(car, { r: n.r, dir, s: dir > 0 ? n.s : n.r.len - n.s, v: 5, next: null, hit: 0, vx: 0, vz: 0, w: 0, stuck: 0, live: true }); const q = point(car, car.s); if (Math.hypot(q[0] - p.x, q[1] - p.z) < (any ? 30 : 95) || cars.some((k) => k !== car && k.live && Math.hypot(k.x - q[0], k.z - q[1]) < 12)) { car.live = false; continue; }
      car.x = q[0]; car.z = q[1]; car.a = Math.atan2(q[2], q[3]); return;
    } car.live = false;
  }
  for (let i = 0; i < N; i++) cars.push({ t: i % 5 % 3, col: COLORS[(i * 7) % COLORS.length], live: false, hx: 0.88, hz: 2.15, x: 1e6, z: 1e6, s: 0, c: 1, bump(ix, iz) { this.hit = 5; this.vx += ix; this.vz += iz; this.w += (rand() - 0.5) * 1.2; } });
  // în lista de obstacole intră cu sinusul și cosinusul direcției, ca orice dreptunghi rotit
  const boxes = cars.map((car) => ({ car, hx: car.hx, hz: car.hz, x: 1e6, z: 1e6, s: 0, c: 1 })); world.movers.push(...boxes);

  function step(car, dt, p) {
    if (car.hit > 0) { // lovită: alunecă, se oprește, apoi își reia drumul
      const nx = car.x + car.vx * dt, nz = car.z + car.vz * dt; if (world.houseD(nx, nz) < -1) { car.x = nx; car.z = nz; } else car.vx = car.vz = 0; car.a += car.w * dt; const k = Math.exp(-dt * 2.4); car.vx *= k; car.vz *= k; car.w *= k; car.v = 0; car.hit -= dt; return;
    }
    const top = (car.r.vl ? Math.min(car.r.vl / 3.6, 31) * 0.92 * (car.r.k < 3 ? 0.55 : 1) : car.r.k > 3 ? 13 : car.r.k > 2 ? 11 : 7.5) * (night ? 0.75 : 1); if (car.s > car.r.len - 14 && !car.next) car.next = pick(car.r, car.dir) || 'end';
    if (car.s >= car.r.len) { if (car.next === 'end') { car.live = false; return; } car.s -= car.r.len; car.r = car.next[0]; car.dir = car.next[1]; car.next = null; }
    // ținta e un punct aflat puțin mai în față pe bandă
    const ahead = 4.5 + car.v * 0.35, s2 = car.s + ahead; let q; if (s2 <= car.r.len || !car.next || car.next === 'end') q = point(car, Math.min(s2, car.r.len)); else q = point({ r: car.next[0], dir: car.next[1] }, Math.min(car.next[0].len, s2 - car.r.len));
    const want = Math.atan2(q[0] - car.x, q[1] - car.z), da = Math.atan2(Math.sin(want - car.a), Math.cos(want - car.a)); let v = Math.min(top, 12 / (0.75 + Math.abs(da) * 5)); if (car.next === 'end') v = Math.min(v, 1 + (car.r.len - car.s) * 0.5);
    const sn = Math.sin(car.a), cs = Math.cos(car.a), look = (x, z, r) => { const dx = x - car.x, dz = z - car.z, f = dx * sn + dz * cs, l = Math.abs(dx * cs - dz * sn); if (f > 0 && f < 9 + car.v * 1.5 && l < r) v = Math.min(v, Math.max(0, (f - 6.2) * 0.8)); };
    look(p.x, p.z, 2.3); if (p.foot) look(p.foot.x, p.foot.z, 1.6); for (const k of cars) if (k !== car && k.live) { const dot = Math.sin(k.a) * sn + Math.cos(k.a) * cs; if (dot > -0.5) look(k.x, k.z, dot > 0.6 ? 1.6 : 2.1); }
    car.v += Math.max(-9 * dt, Math.min(2.6 * dt, v - car.v)); car.stuck = car.v < 0.3 ? car.stuck + dt : 0;
    car.a += Math.max(-1, Math.min(1, da * 2.4)) * Math.min(1, car.v / 4) * dt * 1.6; const m = car.v * dt; car.x += Math.sin(car.a) * m; car.z += Math.cos(car.a) * m; car.s += m * Math.max(0.5, Math.cos(da));
  }

  /* oameni pe trotuare, mereu cei mai apropiați */
  const MAX = night ? 90 : Q.lod ? 150 : 220, people = crowd(renderer, scene, human, Array.from({ length: MAX }, () => [0, -50, 0]), night, []), pg = people.mesh.geometry; people.dirty = true; people.uniforms.dodge.value = 1;
  const folk = (c) => c.folk ||= (() => { const r = rng(Math.abs(c.i * 57 + c.j * 131)), L = []; for (const q of c.roads) { if ((q.k < 2 && q.k !== 0) || q.open || q.dirt || q.y) continue; const dens = q.k === 0 ? 0.07 : q.k > 2 ? 0.05 : 0.018; for (let i = 0; i < q.len * dens; i++) { const s = r() * q.len, a = world.along(q, s), o2 = q.k ? (q.w + 0.8 + r() * 1.3) * (r() < 0.5 ? 1 : -1) : (0.55 + r() * 0.6) * q.w * (r() < 0.5 ? 1 : -1), x = a[0] + a[3] * o2, z = a[1] - a[2] * o2, n = r() < 0.4 ? 2 : 1; for (let j = 0; j < n; j++) { const X = x + j * 0.65, Z = z + j * 0.3; if (world.chunkAt(X, Z) === c && world.wallD(X, Z) < -0.4 && (q.k === 0 || world.fieldAt(X, Z, 0) > 0.4)) r() > (world.county ? world.wild(X, Z) : 0) * 0.8 && L.push([X, h(X, Z), Z, r(), r(), r()]); } } } for (const [x, z] of world.fans) if (world.chunkAt(x, z) === c && world.wallD(x, z) < -0.3) L.push([x, h(x, z), z, r(), r(), r()]); return L; })();
  function placePeople(p) { const L = []; for (const c of world.active) if (c.level === 6) for (const q of folk(c)) L.push(q); L.sort((a, b) => (a[0] - p.x) ** 2 + (a[2] - p.z) ** 2 - (b[0] - p.x) ** 2 - (b[2] - p.z) ** 2); const A = pg.attributes.at, W = pg.attributes.who, n = Math.min(MAX, L.length); for (let i = 0; i < n; i++) { const q = L[i]; A.setXYZW(i, q[0], q[1], q[2], 0.9 + q[3] * 0.16); W.setXYZW(i, Math.floor(q[4] * 4), 0.27 + q[5] * 0.73, q[3] * 8, night ? 0.24 : 0.66 + q[4] * 0.24); } pg.instanceCount = n; A.needsUpdate = W.needsUpdate = true; }

  let hype = 0, at = { x: 1e9, z: 0 }, first = true;
  for (const c of world.active) if (c.level === 6) park(c, true); // pătratele de lângă plecare sunt gata înainte să existe traficul
  return { cars, spots: [], solids: world.movers, update(dt, { score = 0, x, z, h: yaw, on: lit, foot, frozen }) {
    WIND.value += dt; const p = { x, z, foot }, t = Math.min(1, score / 900); hype += (t - hype) * Math.min(1, dt * (t > hype ? 1.6 : 0.35)); const u = people.uniforms; u.hype.value = hype; u.head.value.set(x + Math.sin(yaw) * 2, h(x, z) + 0.7, z + Math.cos(yaw) * 2, night && lit ? 1 : 0); u.dir.value.set(Math.sin(yaw), 0, Math.cos(yaw));
    const f = foot || p; if (people.dirty || Math.hypot(at.x - f.x, at.z - f.z) > 25) { at = { x: f.x, z: f.z }; people.dirty = false; placePeople(f); }
    const n = [0, 0, 0]; if (!frozen) cars.forEach((car, i) => { if (!car.live || Math.hypot(car.x - x, car.z - z) > (night ? 210 : 290) || car.stuck > 25) { if (first || rand() < dt * 2) spawn(car, p, first); else if (!car.live || car.stuck > 25) car.live = false; } if (car.live) step(car, dt, p); }); if (!frozen) first = false;
    cars.forEach((car, i) => { const b = boxes[i]; if (!car.live) { b.x = 1e6; return; } b.x = car.x; b.z = car.z; b.s = Math.sin(car.a); b.c = Math.cos(car.a); const m = car.r.y ? pose(car.x, car.z, car.a, world.along(car.r, Math.min(car.r.len, Math.max(0, car.dir > 0 ? car.s : car.r.len - car.s)))[4]) : pose(car.x, car.z, car.a); b.y = m.elements[13]; const I = mesh[car.t], k = n[car.t]++; for (const q of I) q.setMatrixAt(k, m); I[0].setColorAt(k, c3.setHex(car.col)); });
    mesh.forEach((I, i) => I.forEach((q) => { q.count = n[i]; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; }));
  } };
}
