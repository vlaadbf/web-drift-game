// Traseul unei curse cu viraje: linia de mers, viteza potrivită pe fiecare metru, adversarul care conduce singur și regulile cursei.
// Fără grafică, deci se poate testa în Node.
import { CarPhysics } from './physics.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const LINE = 24, RUNOUT = 40; // linia de start, față de începutul traseului; cât drum rămâne după sosire
/** Drumul curbat dintre punctele date, din metru în metru. */
export function makeRoute(pts) {
  let P = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l)); for (let j = 0; j < n; j++) P.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); } P.push(pts[pts.length - 1]);
  const soft = (r) => { const n = P.length; P = P.map((p, i) => { const w = Math.min(r, i, n - 1 - i); let x = 0, z = 0; for (let j = -w; j <= w; j++) { x += P[i + j][0]; z += P[i + j][1]; } return [x / (2 * w + 1), z / (2 * w + 1)]; }); }; soft(7); soft(5);
  const n = P.length, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const H = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; return Math.atan2(b[0] - a[0], b[1] - a[1]); });
  const K = P.map((p, i) => { const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3); return wrap(H[b] - H[a]) / Math.max(1, S[b] - S[a]); }); // curbura, cu plus spre stânga
  const R = {
    pts, P, S, H, K, n, total: S[n - 1], line: LINE, end: S[n - 1] - RUNOUT, length: S[n - 1] - RUNOUT - LINE,
    index(s) { let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] > s) b = m; else a = m; } return a; },
    /** Punctul de la s metri, cu `side` metri la dreapta. */
    at(s, side = 0) { const i = R.index(s), t = (s - S[i]) / (S[i + 1] - S[i] || 1), h = H[i] + wrap(H[i + 1] - H[i]) * clamp(t, 0, 1); return { x: P[i][0] + (P[i + 1][0] - P[i][0]) * t - Math.cos(h) * side, z: P[i][1] + (P[i + 1][1] - P[i][1]) * t + Math.sin(h) * side, h, k: K[i] }; },
    /** Unde a ajuns cineva aflat la `s` data trecută: { s, side, d }. Se caută doar în apropiere, deci nu se poate scurta drumul. */
    find(x, z, s, back = 12, ahead = 30) { let m = 1e9, o = 0; for (let i = R.index(Math.max(0, s - back)), e = Math.min(n - 1, R.index(Math.min(R.total, s + ahead)) + 1); i <= e; i++) { const d = (P[i][0] - x) ** 2 + (P[i][1] - z) ** 2; if (d < m) { m = d; o = i; } } const h = H[o], dx = x - P[o][0], dz = z - P[o][1]; return { s: clamp(S[o] + dx * Math.sin(h) + dz * Math.cos(h), 0, R.total), side: dz * Math.sin(h) - dx * Math.cos(h), d: Math.sqrt(m) }; },
    /** Locurile de pe grilă: câte două pe rând. */
    grid(slot) { const g = R.at(LINE - 4 - (slot >> 1) * 7, slot % 2 ? -1.7 : 1.7); return [g.x, g.z, g.h]; },
  }; return R;
}

/** Viteza cu care se poate merge pe fiecare metru, după aderență. */
function speeds(R, grip, last = R.end) {
  const lat = 7.2 * grip, slow = 5.2 * grip, V = R.K.map((k, i) => R.S[i] > last ? 60 : Math.min(60, Math.sqrt(lat / Math.max(1e-4, Math.abs(k)))));
  for (let i = R.n - 2; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 2 * slow * (R.S[i + 1] - R.S[i]))); return V;
}

/** Șoferul calculatorului: ține linia, frânează din timp și ocolește mașina din față. */
export class Driver {
  constructor(R, p, pace = 1) { Object.assign(this, { R, p, pace, V: speeds(R, p.grip) }); this.reset(0); }
  reset(s) { this.s = s; this.side = this.R.find(this.p.x, this.p.z, s).side; this.want = 0; this.off = 0; this.slow = 0; }
  /** other: { s, side, v } pentru mașina de care se ferește; boost: corecție mică de ritm. */
  control(dt, other = null, boost = 1) {
    const { R, p } = this, f = R.find(p.x, p.z, this.s); this.s = f.s; this.off = f.d; const v = Math.max(0, p.vx), i = R.index(f.s); let top = this.V[Math.min(R.n - 1, i + 2)] * this.pace * boost, want = 0;
    if (other) { const gap = other.s - f.s; if (gap > -4 && gap < 6 + v * 0.8 && Math.abs(gap) < 28) { want = clamp(other.side + (f.side >= other.side ? 2.2 : -2.2), -2.4, 2.4); if (gap > 3.5 && gap < 8 && Math.abs(other.side - f.side) < 1.7) top = Math.min(top, other.v + 0.5); } }
    this.want += clamp(want - this.want, -dt * 2.2, dt * 2.2);
    const g = R.at(Math.min(R.total, f.s + 4.5 + v * 0.42), this.want), e = wrap(Math.atan2(g.x - p.x, g.z - p.z) - p.h);
    const steer = clamp(e * (2.3 + v * 0.06) - p.r * 0.1, -1, 1), over = v - top;
    return { steer, throttle: over < -0.6 ? 1 : over < 0.4 ? 0.45 : 0, brake: over > 0.6 ? clamp(over * 0.35, 0.15, 1) : 0, hand: 0, clutch: 0 };
  }
}

const ready = (p, g) => { p.reset(...g); p.auto = true; p.gear = 2; p.engine = 'run'; p.ignition = true; p.we = 90; };
/** Timpul unui parcurs făcut fără grafică și fără adversari. */
export function lap(R, id, env, pace) {
  const p = Object.assign(new CarPhysics(() => 0, id), env); ready(p, R.grid(0)); p.power = p.spec.power * Math.min(1.1, pace * pace); const D = new Driver(R, p, pace); D.reset(LINE - 4);
  let t = 0; while (D.s < R.end && t < 240) { p.step(1 / 60, D.control(1 / 60)); t += 1 / 60; } return t;
}
/** Cât de repede merge adversarul, ca să ajungă la `margin` trepte după un șofer bun cu mașina `ride`. Vezi rivalPower din drag.js. */
export function rivalPace({ route, ride, car, margin, env }) {
  const goal = lap(route, ride, env, 0.95) * (1.05 + 0.07 * margin); let pace = 0.9; for (let i = 0; i < 3; i++) pace = clamp(pace * (lap(route, car, env, pace) / goal) ** 1.15, 0.5, 1.1); return pace;
}

/** Punctele de drift: unghiul ori viteza, cu multiplicator cât timp nu se întrerupe. */
export class DriftScore {
  constructor() { this.total = this.cur = this.time = this.idle = this.dir = this.best = this.angle = 0; this.mult = 1; }
  /** on: mașina e pe traseu și înaintează; învârtitul pe loc nu aduce puncte. */
  tick(p, dt, on = true) {
    if (p.impact > 1.1) { const lost = this.cur > 50; this.drop(); return lost ? 'hit' : null; }
    const a = this.angle = Math.abs(p.beta), ok = on && p.vx > 4.5 && a > 0.2 && a < 1.75 && p.wheels.filter((w) => w.surf < 2).length > 2;
    if (ok) { this.idle = 0; this.time += dt; this.cur += dt * p.speed * a * 34; this.mult = Math.min(5, 1 + Math.floor(this.time / 2.5) * 0.5); const d = Math.sign(p.beta); if (this.dir && d !== this.dir) this.cur += 150; this.dir = d; } else if ((this.idle += dt) > 1.25 && this.cur) return this.bank();
    return null;
  }
  bank() { const n = Math.round(this.cur * this.mult); this.drop(); if (n < 50) return null; this.total += n; this.best = Math.max(this.best, n); return n; }
  drop() { this.cur = this.time = this.dir = 0; this.mult = 1; }
}

/** Regulile: „wait” (pe grilă), „tree” (galben), „run”, „done”. kind: 'cursa' pe timp, 'drift' pe puncte. */
export class TourRace {
  constructor(route, kind, me, rival = null) { Object.assign(this, { route, kind, me, rival, foul: false }); this.limit = kind === 'drift' ? Math.round(route.length / 9.5) : 0; this.reset(0); }
  reset(slot = 0, alone = false) {
    const R = this.route; this.state = 'wait'; this.t = 0; this.lights = 0; this.win = null; this.go = false; this.mark = { t: 0, s: LINE }; this.score = new DriftScore();
    ready(this.me, R.grid(slot)); this.cars = [{ p: this.me, s: LINE - 4 - (slot >> 1) * 7, side: 0, off: 0, time: null }];
    if (this.rival && !alone) { ready(this.rival, R.grid(1)); this.cars.push({ p: this.rival, s: LINE - 4, side: 0, off: 0, time: null }); }
  }
  get progress() { return clamp(this.cars[0].s - LINE, 0, this.route.length); }
  /** auto: semaforul pornește singur; altfel așteaptă go. */
  tick(dt, auto = true) {
    const ev = []; this.t += dt;
    if (this.state === 'wait') { if (this.go || auto && this.t > 1) { this.state = 'tree'; this.t = 0; this.lights = 1; ev.push('amber'); } }
    else if (this.state === 'tree') { const n = Math.min(3, 1 + Math.floor(this.t / 0.7)); if (n > this.lights) { this.lights = n; ev.push('amber'); } if (this.t >= 2.1) { this.t -= 2.1; this.state = 'run'; this.lights = 4; ev.push('green'); } }
    return ev;
  }
  /** După pasul de fizică. */
  after(dt) {
    const ev = [], R = this.route, [a, b] = this.cars;
    for (const c of this.cars) { const f = R.find(c.p.x, c.p.z, c.s), s0 = c.s; c.off = f.d; c.side = f.side; if (f.d < 14) c.s = f.s; if (this.state === 'run' && c.time === null && c.s >= R.end) { c.time = this.t - dt * clamp((c.s - R.end) / Math.max(1e-3, c.s - s0), 0, 1); c.speed = c.p.speed; ev.push(c === a ? 'finish' : 'rival'); } }
    if (this.state !== 'run') return ev;
    if (this.kind === 'drift') { if (a.s > this.mark.s + 8) this.mark = { t: this.t, s: a.s }; const n = this.score.tick(a.p, dt, a.off < 10 && this.t - this.mark.t < 4); if (n) ev.push(n); if (a.time === null && this.t >= this.limit) { a.time = this.limit; ev.push('finish'); } if (a.time !== null) { const m = this.score.bank(); if (m) ev.push(m); } }
    else if (b?.time != null && a.time === null && this.t > b.time + 25) ev.push('finish'); // adversarul a ajuns de mult
    if (ev.includes('finish')) { this.state = 'done'; if (b) this.win = a.time !== null && (b.time === null || a.time < b.time); }
    return ev;
  }
}
/** Scoate din datele orașului mașinile parcate, copacii și stâlpii care ar strâmta traseul. */
export function clearRoute(plan, R) {
  const near = (x, z, d) => R.P.some((p, i) => i % 3 === 0 && (p[0] - x) ** 2 + (p[1] - z) ** 2 < d * d), keep = (a, d) => { const o = []; for (let i = 0; i < a.length; i += 3) if (!near(a[i] / 10, a[i + 1] / 10, d)) o.push(a[i], a[i + 1], a[i + 2]); return o; };
  return { ...plan, cars: keep(plan.cars, 6.5), trees: keep(plan.trees, 3.6), lamps: keep(plan.lamps, 3.2) };
}
export { ready };
