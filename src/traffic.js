// Viața orașului: mașini parcate, trafic care circulă pe străzile reale și oameni pe trotuare.
import * as THREE from 'three';
import { CarBatch, CarLights } from './cars.js';
import { crowd, who } from './life.js';
import { rng } from './textures.js';
import { WIND } from './world.js';

const PI = Math.PI;
const COLORS = [0xd9d9d6, 0x8f9498, 0x6d7276, 0x1d1f22, 0x0b0c0e, 0x6a0f0c, 0x122a55, 0x33424b, 0x9b9687, 0x14281f, 0xe4e4e1, 0x5f676c, 0x3a0d12, 0x0d1830];

export function createTraffic({ scene, world, faces, types, night, Q }) {
  const h = world.ground, o = new THREE.Object3D(), tones = COLORS.map((c) => new THREE.Color(c)), T = types.length;
  const pose = (x, z, a, y) => { const s = Math.sin(a), c = Math.cos(a), f = h(x + s * 1.3, z + c * 1.3), b = h(x - s * 1.3, z - c * 1.3); o.position.set(x, y ?? (f + b) / 2, z); o.rotation.set(-Math.atan2(f - b, 2.6), a, 0, 'YXZ'); o.updateMatrix(); return o.matrix; };

  /* mașini parcate: apar și dispar odată cu pătratul lor de oraș */
  const parked = new CarBatch(scene, types, night, 160, true), seen = { x: 1e9, z: 0, dirty: true }; // cele apropiate au toate detaliile
  const park = () => { seen.dirty = people.dirty = true; }; world.hooks.push(park);
  const still = (c) => c.still?.n === c.cars.length ? c.still : c.still = Object.assign(c.cars.map((p, i) => [p[0], p[1], pose(p[0], p[1], p[2]).clone(), Math.abs(i * 7 + c.i * 3 + c.j) % T, tones[Math.abs(i * 5 + c.j * 3 + c.i) % tones.length]]), { n: c.cars.length });
  function placeParked(p) {
    seen.x = p.x; seen.z = p.z; seen.dirty = false; const L = []; for (const c of world.active) if (c.level === 6) for (const q of still(c)) { const d = (q[0] - p.x) ** 2 + (q[1] - p.z) ** 2; if (d < 230 ** 2) L.push([d, q]); } L.sort((a, b) => a[0] - b[0]);
    parked.begin(p.x, p.z); L.forEach(([d, q], i) => parked.add(q[3], i < (Q.lod ? 8 : 14) && d < 1156 ? 0 : 1, q[2], q[4])); parked.end();
  }

  /* trafic */
  const N = night ? 12 : Q.lod ? 14 : 18, rand = Math.random, cars = [], moving = new CarBatch(scene, types, night, N, false), beams = night ? new CarLights(scene, N) : null;
  /** Mijlocul benzii față de axul străzii, spre dreapta sensului de mers; side: 0 lângă bordură, 1 spre ax. */
  const lane = (r, dir, side) => {
    if (!r.lanes) return r.one ? (r.w > 4 ? -r.w * 0.42 : 0) : -r.w * 0.5;
    const n = r.one ? r.lanes : dir > 0 ? r.ahead : r.lanes - r.ahead, edge = r.k > 5 ? 1.5 : r.open && r.k > 3 ? 0.65 : 0.3, w = (r.w - edge) * 2 / r.lanes; return -(r.w - edge) + w * (Math.min(n - 1, Math.floor(side * n)) + 0.5);
  };
  const point = (car, s) => { const r = car.r, a = world.along(r, car.dir > 0 ? s : r.len - s), k = car.dir, o2 = lane(r, k, car.side); return [a[0] + a[3] * k * o2, a[1] - a[2] * k * o2, a[2] * k, a[3] * k]; };
  const pick = (r, dir) => { // continuarea la capătul străzii, de preferat drept înainte
    const n = dir > 0 ? r.b : r.a, e = world.along(r, dir > 0 ? r.len : 0), ex = e[2] * dir, ez = e[3] * dir, opts = []; for (const q of world.nodes.get(n) || []) { if (q === r || q.k < 2) continue; for (const d of [1, -1]) { if ((d > 0 ? q.a : q.b) !== n || (q.one && d < 0)) continue; const a = world.along(q, d > 0 ? 0 : q.len), dot = (a[2] * ex + a[3] * ez) * d; if (dot > -0.6) opts.push([q, d, (dot + 1.05) ** 2 * (q.k > 2 ? 2 : 0.6)]); } }
    let t = opts.reduce((s, q) => s + q[2], 0) * rand(); for (const q of opts) if ((t -= q[2]) <= 0) return q; return null;
  };
  function spawn(car, p, any) {
    for (let t = 0; t < 14; t++) {
      const a = rand() * 2 * PI, d = any ? 40 + rand() * 150 : (night ? 110 : 150) + rand() * 70, n = world.nearest(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, rand() < 0.75 ? 3 : 2); if (!n || n.r.len < 12 || world.chunkAt(n.x, n.z)?.level < 3) continue;
      const dir = n.r.one || rand() < 0.5 ? 1 : -1; Object.assign(car, { r: n.r, dir, s: dir > 0 ? n.s : n.r.len - n.s, v: 5, next: null, hit: 0, vx: 0, vz: 0, w: 0, stuck: 0, live: true, side: rand() * rand() }); const q = point(car, car.s); if (Math.hypot(q[0] - p.x, q[1] - p.z) < (any ? 30 : 95) || cars.some((k) => k !== car && k.live && Math.hypot(k.x - q[0], k.z - q[1]) < 12)) { car.live = false; continue; }
      car.x = q[0]; car.z = q[1]; car.a = Math.atan2(q[2], q[3]); return;
    } car.live = false;
  }
  for (let i = 0; i < N; i++) cars.push({ t: i % T, col: tones[(i * 5) % tones.length], live: false, roll: 0, steer: 0, brake: 0, hx: 0.88, hz: types[i % T].L / 2, x: 1e6, z: 1e6, s: 0, c: 1, bump(ix, iz) { this.hit = 5; this.vx += ix; this.vz += iz; this.w += (rand() - 0.5) * 1.2; } });
  // în lista de obstacole intră cu sinusul și cosinusul direcției, ca orice dreptunghi rotit
  const boxes = cars.map((car) => ({ car, hx: car.hx, hz: car.hz, x: 1e6, z: 1e6, s: 0, c: 1 })); world.movers.push(...boxes);

  function step(car, dt, p) {
    if (car.hit > 0) { // lovită: alunecă, se oprește, apoi își reia drumul
      const nx = car.x + car.vx * dt, nz = car.z + car.vz * dt; if (world.houseD(nx, nz) < -1) { car.x = nx; car.z = nz; } else car.vx = car.vz = 0; car.a += car.w * dt; const k = Math.exp(-dt * 2.4); car.vx *= k; car.vz *= k; car.w *= k; car.v = 0; car.hit -= dt; return;
    }
    const top = (car.r.vl ? Math.min(car.r.vl / 3.6, 31) * 0.92 * (car.r.k < 3 ? 0.55 : 1) : car.r.k > 3 ? 13 : car.r.k > 2 ? 11 : 7.5) * (night ? 0.75 : 1); if (car.s > car.r.len - 14 && !car.next) car.next = pick(car.r, car.dir) || 'end';
    if (car.s >= car.r.len) { if (car.next === 'end') { car.live = false; return; } car.s -= car.r.len; car.r = car.next[0]; car.dir = car.next[1]; car.next = null; }
    // ținta e un punct aflat puțin mai în față pe bandă
    const ahead = 4.5 + car.v * 0.35, s2 = car.s + ahead; let q; if (s2 <= car.r.len || !car.next || car.next === 'end') q = point(car, Math.min(s2, car.r.len)); else q = point({ r: car.next[0], dir: car.next[1], side: car.side }, Math.min(car.next[0].len, s2 - car.r.len));
    const want = Math.atan2(q[0] - car.x, q[1] - car.z), da = Math.atan2(Math.sin(want - car.a), Math.cos(want - car.a)); let v = Math.min(top, 12 / (0.75 + Math.abs(da) * 5)); if (car.next === 'end') v = Math.min(v, 1 + (car.r.len - car.s) * 0.5);
    const sn = Math.sin(car.a), cs = Math.cos(car.a), look = (x, z, r) => { const dx = x - car.x, dz = z - car.z, f = dx * sn + dz * cs, l = Math.abs(dx * cs - dz * sn); if (f > 0 && f < 9 + car.v * 1.5 && l < r) v = Math.min(v, Math.max(0, (f - 6.2) * 0.8)); };
    look(p.x, p.z, 2.3); if (p.foot) look(p.foot.x, p.foot.z, 1.6); for (const k of cars) if (k !== car && k.live) { const dot = Math.sin(k.a) * sn + Math.cos(k.a) * cs; if (dot > -0.5) look(k.x, k.z, dot > 0.6 ? 1.6 : 2.1); }
    const dv = Math.max(-9 * dt, Math.min(2.6 * dt, v - car.v)); car.v += dv; car.brake += ((dv < -1.2 * dt || car.v < 0.4 ? 1 : 0) - car.brake) * Math.min(1, dt * 9); car.steer += (Math.max(-0.5, Math.min(0.5, da * 1.1)) - car.steer) * Math.min(1, dt * 6); car.roll = (car.roll + car.v * dt / types[car.t].r) % (2 * PI); car.stuck = car.v < 0.3 ? car.stuck + dt : 0;
    car.a += Math.max(-1, Math.min(1, da * 2.4)) * Math.min(1, car.v / 4) * dt * 1.6; const m = car.v * dt; car.x += Math.sin(car.a) * m; car.z += Math.cos(car.a) * m; car.s += m * Math.max(0.5, Math.cos(da));
  }

  /* oameni pe trotuare, mereu cei mai apropiați */
  const MAX = night ? 90 : Q.lod ? 150 : 220, people = crowd(scene, faces, MAX, night, world); people.dirty = true;
  const folk = (c) => c.folk ||= (() => { const r = rng(Math.abs(c.i * 57 + c.j * 131)), L = []; for (const q of c.roads) { if ((q.k < 2 && q.k !== 0) || q.open || q.dirt || q.y) continue; const dens = q.k === 0 ? 0.07 : q.k > 2 ? 0.075 : 0.034; for (let i = 0; i < q.len * dens; i++) { const s = r() * q.len, a = world.along(q, s), o2 = q.k ? (q.w + 0.8 + r() * 1.3) * (r() < 0.5 ? 1 : -1) : (0.55 + r() * 0.6) * q.w * (r() < 0.5 ? 1 : -1), x = a[0] + a[3] * o2, z = a[1] - a[2] * o2, n = r() < 0.4 ? 2 : 1; for (let j = 0; j < n; j++) { const X = x + j * 0.65, Z = z + j * 0.3; if (world.chunkAt(X, Z) === c && world.wallD(X, Z) < -0.4 && (q.k === 0 || world.fieldAt(X, Z, 0) > 0.4)) r() > (world.county ? world.wild(X, Z) : 0) * 0.8 && L.push([X, h(X, Z), Z, r(), who(L.length, c.i * 7 + c.j * 3), r()]); } } } for (const [x, z] of world.fans) if (world.chunkAt(x, z) === c && world.wallD(x, z) < -0.3) L.push([x, h(x, z), z, r(), who(L.length, c.i * 7 + c.j * 3), r()]); return L; })();
  function placePeople(p) { const L = []; for (const c of world.active) if (c.level === 6) for (const q of folk(c)) L.push(q); L.sort((a, b) => (a[0] - p.x) ** 2 + (a[2] - p.z) ** 2 - (b[0] - p.x) ** 2 - (b[2] - p.z) ** 2); people.place(L, p.x, p.z); }

  const was = { x: 1e9, z: 0 }, car0 = { hx: 0.95, hz: 2.35 }; let hype = 0, at = { x: 1e9, z: 0 }, first = true;
  park(); // pătratele de lângă plecare sunt gata înainte să existe traficul
  return { cars, people, spots: [], solids: world.movers, update(dt, { score = 0, x, z, h: yaw, on: lit, foot, frozen }) {
    WIND.value += dt; const p = { x, z, foot }, t = Math.min(1, score / 900); hype += (t - hype) * Math.min(1, dt * (t > hype ? 1.6 : 0.35)); const u = people.uniforms; u.hype.value = hype; u.fogD.value = scene.fog.density; u.head.value.set(x + Math.sin(yaw) * 2, h(x, z) + 0.7, z + Math.cos(yaw) * 2, night && lit ? 1 : 0); u.dir.value.set(Math.sin(yaw), 0, Math.cos(yaw));
    const f = foot || p; if (people.dirty || Math.hypot(at.x - f.x, at.z - f.z) > 25) { at = { x: f.x, z: f.z }; people.dirty = false; placePeople(f); } if (dt > 0) { const far = Math.hypot(x - was.x, z - was.z) > 30; car0.vx = far ? 0 : (x - was.x) / dt; car0.vz = far ? 0 : (z - was.z) / dt; was.x = x; was.z = z; Object.assign(car0, { x, z, yaw }); people.dodge(dt, car0); }
    if (seen.dirty || Math.hypot(seen.x - f.x, seen.z - f.z) > 6) placeParked(f);
    if (!frozen) cars.forEach((car, i) => { if (!car.live || Math.hypot(car.x - x, car.z - z) > (night ? 210 : 290) || car.stuck > 25) { if (first || rand() < dt * 2) spawn(car, p, first); else if (!car.live || car.stuck > 25) car.live = false; } if (car.live) step(car, dt, p); }); if (!frozen) first = false;
    moving.begin(x, z); beams?.begin(moving.at); cars.forEach((car, i) => { const b = boxes[i]; if (!car.live) { b.x = 1e6; return; } b.x = car.x; b.z = car.z; b.s = Math.sin(car.a); b.c = Math.cos(car.a); const m = car.r.y ? pose(car.x, car.z, car.a, world.along(car.r, Math.min(car.r.len, Math.max(0, car.dir > 0 ? car.s : car.r.len - car.s)))[4]) : pose(car.x, car.z, car.a); b.y = m.elements[13]; const d = Math.hypot(car.x - f.x, car.z - f.z); moving.add(car.t, d < (Q.lod ? 40 : 60) ? 0 : 1, m, car.col, car.roll, car.steer, car.brake, night ? 1 : 0); if (beams && d < 260) beams.add(types[car.t], m); }); moving.end(); beams?.end();
  } };
}
