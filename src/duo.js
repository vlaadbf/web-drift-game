// Celălalt jucător: mașina și omul lui, mișcate lin din pozițiile primite prin rețea, plus ciocnirea cu el.
import * as THREE from 'three';
import { CARS, createCar } from './car.js';
import { SPECS } from './physics.js';
import { dress } from './looks.js';
import { cleanTune } from './tuning.js';
import { Hands, Human, placePose } from './human.js';
import { Sound } from './audio.js';
import { smooth } from './geo.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, clamp = THREE.MathUtils.clamp, ang = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), mix = (a, b, k) => a + (b - a) * k;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const round = (x) => Math.round(x * 1000) / 1000, ENGINE = ['off', 'crank', 'run'], MODES = ['foot', 'enter', 'drive'];
// pozițiile din pachet; cele din LERP se amestecă între două pachete, restul se iau ca atare
const KEYS = ['t', 'mode', 'x', 'z', 'h', 'wx', 'wz', 'steer', 'wf', 'wr', 'heave', 'pitch', 'roll', 'engine', 'rpm', 'gear', 'throttle', 'brake', 'hand', 'lights', 'ign', 'load', 's0', 's1', 's2', 's3', 'px', 'pz', 'yaw', 'pv', 'seq', 'beta', 'boost'];
const LERP = ['steer', 'wf', 'wr', 'heave', 'pitch', 'roll', 'rpm', 'throttle', 'brake', 'hand', 'load', 'px', 'pz', 'pv', 'seq', 'beta', 'boost'];

/** Starea mea, împachetată pentru trimis. */
export function pack(p, me, { mode, seq, lights, still }) {
  const s = Math.sin(p.h), c = Math.cos(p.h), W = p.wheels, k = still ? 0 : 1;
  return [Math.round(performance.now()), Math.max(0, MODES.indexOf(mode)), p.x, p.z, p.h, (s * p.vx + c * p.vy) * k, (c * p.vx - s * p.vy) * k, p.steer, (p.wf[0] + p.wf[1]) / 2 * k, p.wr * k, p.heave, p.pitch, p.roll,
    ENGINE.indexOf(p.engine), Math.round(p.rpm), p.gear, p.throttle, p.brake, p.hand, lights ? 1 : 0, p.ignition ? 1 : 0, p.load, ...W.map((w) => (w.slip > 1.05 && w.vs > 1.6 ? clamp((w.vs - 1.4) / 9, 0, 1) * clamp(w.load / 3200, 0.3, 1.4) : 0) * k), me.x, me.z, me.yaw, me.v * k, seq, p.beta, p.boost || 0].map(round);
}

export class Mate {
  /** env: scene, land, smoke, skids, night, side (deplasare laterală), files(id) → datele mașinii, enterPose(t, from, spec) → { pose, door } */
  constructor(body3d, env) {
    this.env = env; const near = {};
    // aceeași geometrie, dar cu decupaj propriu: la mine capul dispare în vederea din interior, la el nu
    for (const k in body3d.parts) { const a = body3d.parts[k], g = near[k] = new THREE.BufferGeometry(); g.attributes = a.attributes; g.index = a.index; g.userData = a.userData; }
    this.human = new Human({ ...body3d, parts: near }); this.human.root.traverse((o) => o.layers.enable(1)); this.hands = new Hands(); this.sound = new Sound(false); this.list = []; this.off = null; this.late = 60; this.s = null; this.acc = [0, 0, 0, 0]; this.wheelAng = 0; this.mode = -1; this.t = 0; this.visible = false; this.car = null; this.garage = {};
  }
  /** Mașina și culoarea lui; un model nou se descarcă întâi, apoi îl înlocuiește pe cel vechi. */
  async dress(id, paint, tune) {
    if (!CARS[id]) id = 'm3'; this.want = id; let car; try { const data = await this.env.files(id); car = this.garage[id] ||= this.build(data); } catch { return; } // rămâne mașina veche; următorul mesaj încearcă iar
    if (this.want !== id) return; if (paint) car.setPaint(paint); dress(car, cleanTune(tune), this.env.night); if (car === this.car) return;
    this.car?.root.removeFromParent(); this.car = car; this.close = null; this.mode = -1; if (this.visible) this.env.scene.add(car.root);
  }
  build(data) {
    const { night } = this.env, car = createCar(data), lights = [];
    // luminile lui nu intră în scenă: fiecare lumină în plus încetinește toate materialele; farurile și stopurile se văd oricum aprinse
    car.root.traverse((o) => { if (o.isLight) lights.push(o); }); if (night) car.setNight(256); for (const l of lights) l.removeFromParent(); car.drops.visible = false;
    // de departe interiorul nu se vede, iar umbra lui e oricum în umbra caroseriei
    const inner = new Set(['vinyl', 'vinyl2', 'fabric', 'carpet', 'headliner', 'cage', 'leather', 'red', 'gauge', 'needle', 'steel', 'badge'].map((k) => car.M[k])); car.inner = []; car.body.traverse((o) => { if (o.isMesh && (inner.has(o.material) || o.material.isMeshBasicMaterial && o !== car.con)) { o.castShadow = false; if (o !== car.drops) car.inner.push(o); } });
    car.root.traverse((o) => o.layers.enable(1)); return car; // se vede și în oglindă
  }
  hide() { this.visible = false; this.list = []; this.s = null; this.off = null; this.mode = -1; this.car?.root.removeFromParent(); this.human.root.removeFromParent(); this.sound.setMuted(true); }

  push(a) {
    if (!Array.isArray(a) || a.length !== KEYS.length || !a.every(Number.isFinite)) return; const q = {}; KEYS.forEach((k, i) => { q[k] = a[i]; }); q.z += this.env.side; q.pz += this.env.side; // la drag, amândoi conduc pe culoarul întâi; pe celălalt îl arăt pe al doilea
    const L = this.list, last = L[L.length - 1], d = performance.now() - q.t; if (last && q.t <= last.t) return;
    // ceasurile telefoanelor diferă: diferența cea mai mică văzută e drumul fără întârziere; crește încet, ca să se corecteze
    this.off = this.off === null || Math.abs(d - this.off) > 4000 ? d : Math.min(d, this.off + 0.05);
    const gap = last ? Math.min(300, q.t - last.t) : 50, need = d - this.off + gap; this.late = need > this.late ? mix(this.late, need, 0.4) : mix(this.late, need, 0.015);
    L.push(q); if (L.length > 40) L.shift();
  }

  sample() {
    const L = this.list, t = performance.now() - this.off - clamp(this.late + 8, 30, 450); while (L.length > 2 && L[1].t <= t) L.shift();
    const a = L[0], b = L[1]; if (!b || t <= a.t || t >= b.t || Math.hypot(b.x - a.x, b.z - a.z) > 12) {
      const q = b && (t >= b.t || Math.hypot(b.x - a.x, b.z - a.z) > 12) ? b : a, e = clamp((t - q.t) / 1000, 0, 0.3), o = { ...q }; o.x += q.wx * e; o.z += q.wz * e; if (e) { const p = L.length > 1 ? a : q, w = p !== q ? clamp(ang(q.h, p.h) / (q.t - p.t) * 1000, -3, 3) : 0; o.h += w * e; } return o;
    }
    // curbă prin două puncte, cu vitezele lor: rămâne lină și când pachetele vin rar
    const T = (b.t - a.t) / 1000, k = (t - a.t) / (b.t - a.t), k2 = k * k, k3 = k2 * k, h00 = 2 * k3 - 3 * k2 + 1, h10 = k3 - 2 * k2 + k, h01 = 3 * k2 - 2 * k3, h11 = k3 - k2, o = { ...a };
    for (const [p, v] of [['x', 'wx'], ['z', 'wz']]) { o[p] = h00 * a[p] + h10 * T * a[v] + h01 * b[p] + h11 * T * b[v]; o[v] = mix(a[v], b[v], k); }
    for (const n of LERP) o[n] = mix(a[n], b[n], k); for (let i = 0; i < 4; i++) o['s' + i] = mix(a['s' + i], b['s' + i], k); for (const n of ['h', 'yaw']) o[n] = a[n] + ang(b[n], a[n]) * k; return o;
  }

  world(l, f) { const s = this.s, S = Math.sin(s.h), C = Math.cos(s.h); return [s.x + l * C + f * S, s.z - l * S + f * C]; }
  local(x, z) { const s = this.s, dx = x - s.x, dz = z - s.z, S = Math.sin(s.h), C = Math.cos(s.h); return [dx * C - dz * S, dx * S + dz * C]; }

  update(dt, camera, ear) {
    if (!this.list.length || !this.car) return; const CAR = this.car.spec, { scene, land, night } = this.env, s = this.s = this.sample(), car = this.car, H = this.human; this.t += dt;
    if (!this.visible) { this.visible = true; scene.add(car.root); this.sound.setMuted(ear.muted); }
    // planul roților pe teren, ca la mașina mea
    const P = car.wheels.map((w) => this.world(w.base.x, w.base.z)), y = P.map(([x, z]) => land(x, z)), f = (y[0] + y[1] - y[2] - y[3]) / 2 / (CAR.zF - CAR.zR), l = ((y[0] - y[1]) / CAR.trackF + (y[2] - y[3]) / CAR.trackR) / 2, y0 = (y[0] + y[1] + y[2] + y[3]) / 4 - f * (CAR.zF + CAR.zR) / 2;
    car.root.position.set(s.x, y0, s.z); car.root.rotation.set(-Math.atan(f), s.h, Math.atan(l), 'YXZ'); car.body.position.y = CAR.drop + s.heave - (car.low || 0); car.body.rotation.set(s.pitch, 0, s.roll);
    car.wheels.forEach((w, i) => { w.hub.position.y = w.base.y + clamp(y[i] - y0 - f * w.base.z - l * w.base.x, -0.05, 0.05); w.hub.rotation.y = w.front ? s.steer : 0; w.ang = (w.ang || 0) + (w.front ? s.wf : s.wr) * dt; w.spin.rotation.x = w.ang * w.dir; w.hub.rotation.z = (w.dir > 0 ? 1 : -1) * (w.front ? 0.045 : 0.025); });
    this.wheelAng += clamp((-s.steer * 7.5 - this.wheelAng) * (1 - Math.exp(-dt * 13)), -17 * dt, 17 * dt); car.steerSpin.rotation.z = this.wheelAng;
    car.setLights(!!s.lights && (!night || !!s.ign || MODES[s.mode] !== 'drive'), !!s.ign && s.brake > 0.1 && s.gear !== 0, !!s.ign, false);
    if (night) { const to = camera.position.clone().sub(car.root.position).normalize(), face = car.lights ? Math.max(0, to.x * Math.sin(s.h) + to.z * Math.cos(s.h)) ** 3 : 0; for (const q of car.flares) { q.visible = face > 0.01; q.material.opacity = face * 1.6; } }

    // omul: pe jos, la ușă sau la volan
    const mode = MODES[s.mode];
    if (s.mode !== this.mode) {
      const was = MODES[this.mode]; this.mode = s.mode;
      if (mode === 'foot') { scene.add(H.root); H.move = 0; } else { car.body.add(H.root); H.root.position.set(0, 0, 0); H.root.rotation.set(0, 0, 0); }
      if (mode === 'enter') { const [a, b] = this.local(s.px, s.pz), out = was !== 'foot'; let yaw = out ? -1.35 : ang(s.yaw, s.h); if (yaw > PI / 2 + 0.3) yaw -= 2 * PI; this.from = placePose(Human.stand(this.t), out ? V(1.75 + CAR.out, (car.low || 0) - CAR.drop, -0.95) : V(a, (car.low || 0) - CAR.drop, b), yaw); }
    }
    let door = 0;
    if (mode === 'foot') { const w = ang(s.yaw, this.yaw ?? s.yaw) / Math.max(dt, 1e-3); this.yaw = s.yaw; H.walk(dt, s.pv, this.t, w, night); H.root.position.set(s.px, land(s.px, s.pz), s.pz); H.root.rotation.y = s.yaw; }
    else if (mode === 'enter') { const e = this.env.enterPose(s.seq, this.from, CAR, car.low); door = e.door; H.apply(e.pose); }
    else {
      this.hand = damp(this.hand || 0, s.hand > 0.3 ? 1 : 0, 14, dt); car.hbrake.rotation.x = CAR.brake.lie - smooth(0.5, 1, this.hand) * CAR.brake.pull;
      H.apply(Human.drive({ car: CAR, wheel: this.wheelAng, hands: this.hands.update(dt, this.wheelAng, s.hand > 0.3), throttle: s.throttle, brake: s.brake, hand: this.hand, pull: smooth(0.5, 1, this.hand), side: clamp(-s.roll * 0.6, -0.1, 0.1) }));
    }
    car.doorL.rotation.y = door;

    const close = camera.position.distanceTo(car.root.position) < 24; if (close !== this.close) { this.close = close; for (const o of car.inner) o.visible = close; for (const k of ['eyes', 'brows', 'lashes']) H.mesh[k].visible = close; }

    this.marks(dt); const v = Math.hypot(s.wx, s.wz), slip = Math.max(s.s0, s.s1, s.s2, s.s3), S = this.sound;
    if (!S.ctx && ear.sound.ctx) S.share(ear.sound);
    if (S.ctx) S.update({ rpm: s.rpm, engine: ENGINE[s.engine], load: s.load, speed: v, wr: s.wr, boost: s.boost, gear: s.gear, tone: SPECS[car.id].tone }, { inside: ear.inside, dist: camera.position.distanceTo(car.root.position), slip, dirt: 0, kerb: 0, snow: night, other: true });
  }

  marks(dt) {
    const s = this.s, { smoke, skids, land, night } = this.env, S = Math.sin(s.h), C = Math.cos(s.h);
    this.car.wheels.forEach((w, i) => {
      const [x, z] = this.world(w.base.x, w.base.z), a = s['s' + i]; skids.add(4 + i, x, z, s.wx, s.wz, a > 0.03 ? clamp(0.18 + a * 0.75, 0, 0.85) * (night ? 0.4 : 1) : 0);
      this.acc[i] += dt * a * (i < 2 ? 9 : 26); const j = () => (Math.random() - 0.5) * 0.9, spin = i < 2 ? 0 : 1.2;
      while (this.acc[i] > 1) { this.acc[i]--; smoke.emit(x + j() * 0.25, 0.14 + land(x, z), z + j() * 0.25, s.wx * 0.28 - S * spin + j(), 0.45 + Math.random() * 0.7, s.wz * 0.28 - C * spin + j(), night ? { size: 0.1 + Math.random() * 0.12, grow: 0.75, life: 0.55 + Math.random() * 0.7, alpha: 0.13 + a * 0.2, fall: 3.2 } : { size: 0.28, grow: 1.35 + a * 1.1, life: 1.5 + Math.random() * 1.3 + a, alpha: 0.2 + a * 0.3 }); }
    });
  }

  /** Ciocnire între mașini de aceeași greutate: fiecare telefon își mută doar mașina lui, cu jumătate din efect. */
  collide(p) {
    if (!this.s || !this.visible) return; const s = this.s, R = 0.9, Q = [-1.35, 0, 1.35]; if (Math.hypot(p.x - s.x, p.z - s.z) > 5.5) return;
    let best = null; const S = Math.sin(p.h), C = Math.cos(p.h);
    for (const a of Q) for (const b of Q) { const x = p.x + S * a, z = p.z + C * a, [u, w] = this.world(0, b), dx = x - u, dz = z - w, d = Math.hypot(dx, dz) || 1e-3, pen = 2 * R - d; if (pen > 0 && (!best || pen > best.pen)) best = { pen, nx: dx / d, nz: dz / d, x: (x + u) / 2, z: (z + w) / 2 }; }
    if (!best) return; const v = [p.vx, p.vy, p.r], ox = S * s.wx + C * s.wz, oy = C * s.wx - S * s.wz; p.vx -= ox; p.vy -= oy; const r = [p.vx, p.vy];
    p.hit(best.x, best.z, best.nx, best.nz, Math.min(best.pen * 0.5, 0.25)); p.vx = v[0] + (p.vx - r[0]) / 2; p.vy = v[1] + (p.vy - r[1]) / 2; p.r = v[2] + (p.r - v[2]) / 2;
  }
  /** Pe jos nu trec prin mașina lui. */
  keepOut(x, z) {
    if (!this.s || !this.visible) return [x, z]; const [l, f] = this.local(x, z), hx = 1.12 + this.car.spec.out, hz = 2.42; if (Math.abs(l) >= hx || Math.abs(f) >= hz) return [x, z];
    return hx - Math.abs(l) < hz - Math.abs(f) ? this.world(Math.sign(l || 1) * hx, f) : this.world(l, Math.sign(f) * hz);
  }
}
