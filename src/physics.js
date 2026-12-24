// Fizica mașinii: model cu 4 roți, transfer de greutate, anvelope cu alunecare combinată,
// ambreiaj, cutie și diferențial blocat pe spate. Datele fiecărei mașini sunt în SPECS. Fără dependențe, deci se poate testa în Node.
const G = 9.81, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (x) => x * x * (3 - 2 * x), PI = Math.PI;

// drive: 'fwd' = tracțiune față, cu diferențial deschis; fără el, tracțiune spate. tone: turația la care cântă înregistrarea (6 cilindri) față de cea a motorului
// susp: suspensie de drift, arcuri în N/m (față, spate), amortizoare în N·s/m la comprimare și la revenire
// torque: cuplu la sarcină plină (Nm), înmulțit cu power; turbo: cât din cuplu vine doar când turbinele au presiune
/** Mașinile de stradă: cuplul din fișa tehnică e măsurat la volantă, deci peste el se adaugă frecarea pe care o scade modelul motorului. */
const net = (list) => list.map(([rpm, nm]) => [rpm, nm && nm + 14 + rpm * 0.0058]);
/** Suspensie de serie: mai moale și cu mai mult ruliu decât la mașinile pregătite de drift. front: cât din greutate stă pe față. */
const street = (mass, front = 0.5, firm = 1) => { const k = mass / 1240 * firm; return { mass: mass * 0.885, Ix: mass * 0.34, Iy: mass * 1.27, k: [36500 * front * k, 36500 * (1 - front) * k], bar: [10500 * k, 5600 * k], bump: 1650 * k, rebound: 2750 * k, travel: 0.075, droop: 0.085, stop: 150000 * k, anti: 0.22 }; };
const SIX = [-3.99, 0, 3.36, 2.09, 1.47, 1.1, 0.87, 0.73]; // cutia VW 02Q; treptele 5 și 6 au alt grup final, aici sunt aduse la același

export const SPECS = {
  golf4: { // 1.8 T 20V de serie: 150 CP la 5700, 210 Nm la 1750
    mass: 1345, inertia: 1950, a: 1.0, b: 1.515, h: 0.52, tf: 0.733, tr: 0.733, R: 0.321, drive: 'fwd', tone: 2 / 3,
    gears: [-3.06, 0, 3.3, 1.94, 1.31, 1.03, 0.84], final: 3.94, clutch: 420, bite: 1300,
    idle: 820, redline: 6500, Ie: 0.17, Iaxle: 2.1, Ifw: 1.25, maxSteer: 0.62, power: 1.08, turbo: 0.3, help: 1, slide: 2.1, tc: 0.35,
    susp: street(1345, 0.6), torque: net([[0, 0], [500, 90], [1000, 135], [1750, 210], [4600, 210], [5700, 185], [6300, 158], [6800, 90], [7100, 0]]),
  },
  e46: { // 320i, M54B22 de serie: 170 CP la 6100, 210 Nm la 3500
    mass: 1465, inertia: 2150, a: 1.35, b: 1.375, h: 0.49, tf: 0.757, tr: 0.757, R: 0.3265,
    gears: [-3.75, 0, 4.23, 2.52, 1.66, 1.22, 1.0], final: 3.46, clutch: 440, bite: 1300,
    idle: 750, redline: 6500, Ie: 0.17, Iaxle: 2.6, Ifw: 1.15, maxSteer: 0.76, power: 1.08, turbo: 0, help: 1.05, slide: 3.3, tc: 0.25,
    susp: street(1465, 0.5, 1.05), torque: net([[0, 0], [500, 90], [1000, 148], [2000, 182], [3000, 204], [3500, 210], [4500, 207], [5500, 203], [6100, 196], [6500, 178], [6900, 90], [7200, 0]]),
  },
  e36: { // 328i, M52B28 de serie: 193 CP la 5300, 280 Nm la 3950
    mass: 1470, inertia: 2100, a: 1.34, b: 1.36, h: 0.48, tf: 0.71, tr: 0.726, R: 0.3235,
    gears: [-3.75, 0, 4.2, 2.49, 1.66, 1.24, 1.0], final: 2.93, clutch: 520, bite: 1200,
    idle: 750, redline: 6500, Ie: 0.17, Iaxle: 2.6, Ifw: 1.15, maxSteer: 0.8, power: 1.05, turbo: 0, help: 1.05, slide: 3.9, tc: 0.22,
    susp: street(1470, 0.5, 1.12), torque: net([[0, 0], [500, 110], [1000, 185], [2000, 242], [3000, 268], [3950, 280], [4800, 268], [5300, 256], [6000, 218], [6500, 186], [6900, 90], [7200, 0]]),
  },
  e90: { // 325i cu motorul N53 de 3 litri: 218 CP la 6100, 270 Nm la 2400–4200
    mass: 1580, inertia: 2450, a: 1.36, b: 1.402, h: 0.49, tf: 0.745, tr: 0.745, R: 0.318,
    gears: [-3.93, 0, 4.35, 2.5, 1.66, 1.23, 1.0, 0.85], final: 3.23, clutch: 560, bite: 1200,
    idle: 700, redline: 7000, Ie: 0.17, Iaxle: 2.7, Ifw: 1.2, maxSteer: 0.76, power: 1.12, turbo: 0, help: 1.1, slide: 3.0, tc: 0.25,
    susp: street(1580, 0.5, 1.12), torque: net([[0, 0], [500, 120], [1000, 205], [1700, 250], [2400, 270], [4200, 270], [5000, 263], [6100, 251], [6700, 226], [7100, 120], [7400, 0]]),
  },
  golf5: { // GTI cu 2.0 TFSI: 200 CP la 5100, 280 Nm de la 1800
    mass: 1340, inertia: 2050, a: 1.05, b: 1.528, h: 0.5, tf: 0.767, tr: 0.76, R: 0.318, drive: 'fwd', tone: 2 / 3,
    gears: SIX, final: 3.94, clutch: 520, bite: 1300,
    idle: 760, redline: 6500, Ie: 0.17, Iaxle: 2.1, Ifw: 1.2, maxSteer: 0.64, power: 1.08, turbo: 0.35, help: 1, slide: 1.9, tc: 0.35,
    susp: street(1340, 0.55), torque: net([[0, 0], [500, 110], [1000, 170], [1800, 280], [5000, 280], [6000, 232], [6500, 195], [6900, 100], [7100, 0]]),
  },
  a159: { // 1.75 TBi: 200 CP la 4750, 320 Nm la 1400; cutie F40 cu 6 trepte
    mass: 1430, inertia: 2400, a: 1.1, b: 1.6, h: 0.49, tf: 0.79, tr: 0.78, R: 0.325, drive: 'fwd', tone: 2 / 3,
    gears: [-3.55, 0, 3.82, 2.16, 1.48, 1.07, 0.88, 0.74], final: 3.73, clutch: 560, bite: 1200,
    idle: 780, redline: 6200, Ie: 0.17, Iaxle: 2.2, Ifw: 1.25, maxSteer: 0.62, power: 1.08, turbo: 0.32, help: 1, slide: 2.2, tc: 0.35,
    susp: street(1430, 0.55), torque: net([[0, 0], [500, 120], [1000, 220], [1400, 320], [3000, 320], [4750, 296], [5500, 250], [6200, 195], [6600, 100], [6800, 0]]),
  },
  passat: { // 2.0 TFSI: 200 CP la 5100, 280 Nm de la 1800
    mass: 1480, inertia: 2450, a: 1.14, b: 1.57, h: 0.52, tf: 0.775, tr: 0.775, R: 0.324, drive: 'fwd', tone: 2 / 3,
    gears: SIX, final: 3.94, clutch: 520, bite: 1300,
    idle: 760, redline: 6500, Ie: 0.17, Iaxle: 2.2, Ifw: 1.25, maxSteer: 0.62, power: 1.08, turbo: 0.35, help: 1, slide: 2.6, tc: 0.35,
    susp: street(1480, 0.6), torque: net([[0, 0], [500, 110], [1000, 170], [1800, 280], [5000, 280], [6000, 232], [6500, 195], [6900, 100], [7100, 0]]),
  },
  a4: { // 1.8 T de serie: 150 CP la 5700, 210 Nm la 1750
    mass: 1420, inertia: 2250, a: 1.12, b: 1.53, h: 0.5, tf: 0.757, tr: 0.757, R: 0.32, drive: 'fwd', tone: 2 / 3,
    gears: [-3.44, 0, 3.78, 2.18, 1.43, 1.03, 0.84], final: 3.85, clutch: 420, bite: 1300,
    idle: 820, redline: 6500, Ie: 0.17, Iaxle: 2.1, Ifw: 1.25, maxSteer: 0.62, power: 1.08, turbo: 0.3, help: 1, slide: 2.3, tc: 0.35,
    susp: street(1420, 0.6), torque: net([[0, 0], [500, 90], [1000, 135], [1750, 210], [4600, 210], [5700, 185], [6300, 158], [6800, 90], [7100, 0]]),
  },
  e92: { // M3 cu S65, V8 aspirat de 4 litri: 420 CP la 8300, 400 Nm la 3900
    mass: 1655, inertia: 2550, a: 1.33, b: 1.407, h: 0.47, tf: 0.77, tr: 0.77, R: 0.334, tone: 4 / 3,
    gears: [-3.68, 0, 4.06, 2.4, 1.58, 1.19, 1.0, 0.87], final: 3.85, clutch: 760, bite: 1500,
    idle: 850, redline: 8300, Ie: 0.17, Iaxle: 2.9, Ifw: 1.05, maxSteer: 0.8, power: 1.22, turbo: 0, help: 1.25, slide: 3.6, tc: 0.22,
    susp: street(1655, 0.5, 1.3), torque: net([[0, 0], [500, 150], [1000, 250], [2000, 330], [3000, 375], [3900, 400], [5500, 395], [7000, 378], [8300, 355], [8500, 180], [8700, 0]]),
  },
  f30: { // 328i, N20 de 2 litri cu turbină: 245 CP la 5000–6500, 350 Nm la 1250–4800
    mass: 1505, inertia: 2380, a: 1.39, b: 1.42, h: 0.48, tf: 0.772, tr: 0.79, R: 0.34, tone: 2 / 3,
    gears: [-3.73, 0, 4.11, 2.32, 1.54, 1.18, 1.0, 0.85], final: 3.23, clutch: 680, bite: 1300,
    idle: 750, redline: 7000, Ie: 0.17, Iaxle: 2.8, Ifw: 1.25, maxSteer: 0.76, power: 1.05, turbo: 0.3, help: 1.15, slide: 2.8, tc: 0.25,
    susp: street(1505, 0.5, 1.18), torque: net([[0, 0], [500, 130], [1000, 230], [1400, 350], [4800, 350], [5500, 313], [6500, 264], [7000, 215], [7200, 110], [7500, 0]]),
  },
  m3: { // M20B25 de serie are 226 Nm și 171 CP; cutie Getrag cu 5 trepte
    mass: 1240, inertia: 1750, a: 1.24, b: 1.33, h: 0.47, tf: 0.705, tr: 0.71, R: 0.311,
    gears: [-3.46, 0, 3.83, 2.2, 1.4, 1.0, 0.81], final: 3.91, clutch: 520, bite: 800,
    idle: 850, redline: 6700, Ie: 0.17, Iaxle: 2.6, Ifw: 1.1, maxSteer: 0.86, power: 1.45, turbo: 0, help: 1, slide: 3.4, tc: 0.2,
    susp: { mass: 1100, Ix: 420, Iy: 1550, k: [21000, 19000], bar: [17000, 8000], bump: 1900, rebound: 2900, travel: 0.065, droop: 0.075, stop: 160000, anti: 0.22 },
    torque: [[0, 0], [500, 110], [1000, 158], [2000, 192], [3000, 212], [4000, 226], [5000, 218], [5800, 207], [6500, 178], [7200, 120], [7600, 0]],
  },
  r34: { // RB26DETT de serie: 392 Nm la 4400, 280 CP la 6800, două turbine; cutie Getrag cu 6 trepte. Pregătit de drift: tracțiune doar pe spate
    mass: 1500, inertia: 2250, a: 1.25, b: 1.412, h: 0.46, tf: 0.71, tr: 0.71, R: 0.3235,
    gears: [-3.28, 0, 3.827, 2.36, 1.685, 1.312, 1.0, 0.793], final: 3.545, clutch: 760, bite: 1900,
    idle: 950, redline: 7900, Ie: 0.18, Iaxle: 3, Ifw: 1.3, maxSteer: 0.86, power: 1.35, turbo: 0.25, help: 1.35, slide: 4.1, tc: 0.15,
    susp: { mass: 1330, Ix: 510, Iy: 2000, k: [25500, 23000], bar: [20500, 9700], bump: 2300, rebound: 3500, travel: 0.065, droop: 0.075, stop: 190000, anti: 0.22 },
    torque: [[0, 0], [500, 120], [1000, 185], [2000, 255], [3000, 335], [4000, 385], [4400, 392], [5500, 372], [6800, 296], [7600, 250], [8200, 150], [8600, 0]],
  },
};
export function engineTorque(rpm, curve = SPECS.m3.torque) {
  for (let i = 1; i < curve.length; i++) if (rpm < curve[i][0]) { const [a, b] = [curve[i - 1], curve[i]]; return a[1] + (b[1] - a[1]) * (rpm - a[0]) / (b[0] - a[0]); }
  return 0;
}

// curba anvelopei: maxim la alunecare 1, apoi scade treptat când cauciucul patinează
const grip = (s) => s < 1 ? s * (2 - s) : 0.8 + 0.2 / (1 + 0.55 * (s - 1) ** 1.25);

/** Aderența după temperatură: maximă pe la 80-100 °C. */
export const tyreGrip = (t) => t < 80 ? 1 - 0.1 * Math.min(1, (80 - t) / 65) ** 2 : t < 100 ? 1 : 1 - 0.17 * Math.min(1, (t - 100) / 80) ** 1.5;

export const SURF = { asphalt: 0, kerb: 1, grass: 2 };
/** Cât se adaugă la aderență în viraj, cu asistența pornită. */
const CORNER = 0.48;
/** Cât pierd din aderență roțile din spate imediat după frâna de mână. */
const LOOSE = 0.2;
/** Cu cât ține asistența mai tare unghiul când roțile din spate nu sunt învârtite de motor. */
const HOLD = 2.5;
/** Cât de strâns merge mașina după săgeată cu frâna de mână trasă, în m/s². */
const SWING = 8.5;
const MU = [1.0, 0.94, 0.52], ROLL = [0.013, 0.02, 0.09];

export class CarPhysics {
  constructor(surfaceAt = () => 0, id = 'm3') {
    this.surfaceAt = surfaceAt; this.setCar(id); this.grip = 1; this.rough = 1; this.assist = true; this.auto = true; this.ambient = 22; this.cold = false; this.gx = 0; this.gy = 0; // gx, gy: accelerația gravitației de-a lungul pantei, în axele mașinii
    this.reset(0, 0, 0);
  }

  /** Schimbă mașina; poziția și viteza rămân, motorul se oprește. spec: datele cu piesele montate (tuning.js). */
  setCar(id, spec = SPECS[id]) { this.id = id; this.fit(spec); this.boost = 0; this.bov = 0; if (this.wheels) { this.stopEngine(); this.we = 0; this.gear = 1; } }

  /** Aceeași mașină, cu alte piese. */
  fit(spec) { this.spec = spec; this.power = spec.power; }

  reset(x, z, h) {
    Object.assign(this, { x, z, h, vx: 0, vy: 0, r: 0, ax: 0, ay: 0, steer: 0, gear: 1, shiftT: 0, sinceShift: 9, revT: 0 });
    this.we = 0; this.wr = 0; this.wf = [0, 0]; this.engine = 'off'; this.crank = 0; this.ignition = false; this.cut = 0;
    this.roll = 0; this.rollV = 0; this.pitch = 0; this.pitchV = 0; this.heave = 0; this.heaveV = 0; this.dist = 0;
    this.wheels = [0, 1, 2, 3].map(() => ({ slip: 0, side: 0, load: this.spec.mass * G / 4, surf: 0, vs: 0, fx: 0, fy: 0, bump: 0, bumpV: 0, comp: 0, temp: this.cold ? this.ambient : 62 }));
    this.throttle = 0; this.brake = 0; this.hand = 0; this.load = 0; this.beta = 0; this.impact = 0; this.pop = 0; this.clutch = 1;
    this.stick = 0; this.swing = 0; this.drift = 0; this.driftT = 0; this.boost = 0; this.bov = 0; this.tc = 1; this.want = 0; this.hold = 0; this.tail = 0;
  }

  get rpm() { return this.we * 60 / (2 * PI); }
  get speed() { return Math.hypot(this.vx, this.vy); }

  startEngine() { if (this.engine === 'off') { this.engine = 'crank'; this.crank = 0; this.ignition = true; } }
  stopEngine() { this.engine = 'off'; this.ignition = false; }

  shift(d) {
    const g = clamp(this.gear + d, 0, this.spec.gears.length - 1);
    if (g === this.gear || this.shiftT > 0) return false;
    if (g === 0 && this.vx > 2.5) return false;
    // protecție la supraturare când retrogradezi
    if (d < 0 && g > 1 && Math.abs(this.wd * this.spec.gears[g] * this.spec.final) * 9.55 > this.spec.redline + 700) return false;
    this.gear = g; this.shiftT = g === 1 ? 0.05 : this.spec.shift || 0.2; this.sinceShift = 0; return true;
  }

  /** Turația roților motoare; tonul la care se aude motorul. */
  get wd() { return this.spec.drive === 'fwd' ? (this.wf[0] + this.wf[1]) / 2 : this.wr; }
  get tone() { return this.spec.tone || 1; }

  /** c: { steer -1..1 (stânga +), throttle, brake, hand, clutch } */
  step(dt, c) {
    const S = this.spec, spd = this.speed;
    let thr = clamp(c.throttle, 0, 1), brk = clamp(c.brake, 0, 1);
    if (this.auto && this.engine === 'run') this.autoGear(dt, c);
    if (this.auto && this.gear === 0) { [thr, brk] = [brk, thr]; }
    // cu volanul întors, frâna lasă roților destulă aderență cât să și vireze, ca un ABS bun
    if (this.assist && this.vx > 1) brk *= 1 - 0.5 * Math.min(1, Math.abs(c.steer) * 1.3) * (this.drift ? 0 : 1);
    this.throttle += clamp(thr - this.throttle, -dt * 9, dt * 7); this.brake += clamp(brk - this.brake, -dt * 9, dt * 7);
    this.hand += clamp(c.hand - this.hand, -dt * 10, dt * 14);

    // direcție: unghiul de comandă scade cu viteza, iar asistența contravirează spre direcția de mers, ca un caster mare
    const fwd = Math.max(Math.abs(this.vx), 0.1), rearBeta = Math.atan2(this.vy - this.r * S.b, fwd);
    this.beta = spd > 2 ? Math.atan2(this.vy, fwd) : 0;
    const lim = S.maxSteer * (0.36 + 0.64 / (1 + (spd / 13) ** 2));
    let target = c.steer * lim;
    if (this.assist) target = this.helm(dt, c, target, spd);
    else if (this.vx > 3) target += 0.5 * Math.sign(rearBeta) * Math.max(0, Math.abs(rearBeta) - 0.045) * clamp((spd - 3) / 5, 0, 1);
    target = clamp(target, -S.maxSteer, S.maxSteer);
    // în viraj, asistența dă cauciucurilor aderență în plus: mașina intră mai strâns și nu mai fuge în afară. La derapaj dispare imediat, ca driftul să rămână la fel
    const corner = this.assist && !this.drift && c.hand < 0.05 && !c.clutch ? CORNER * Math.min(1, Math.abs(c.steer) * 1.4) * clamp((spd - 3) / 6, 0, 1) : 0; this.stick += (corner - this.stick) * Math.min(1, dt * (corner > this.stick ? 9 : this.drift || c.hand > 0.05 ? 40 : 4));
    this.steer += clamp(target - this.steer, -dt * 5, dt * 5);

    this.swing += (clamp(this.hand * 1.2, 0, 1) - this.swing) * Math.min(1, dt * (this.hand > 0.3 ? 12 : 3));

    if (this.engine === 'crank') { this.crank += dt; if (this.crank > 0.95) { this.engine = 'run'; this.we = 130; } }
    this.shiftT = Math.max(0, this.shiftT - dt); this.sinceShift += dt; this.pop = Math.max(0, this.pop - dt);

    this.road(dt); const n = Math.max(1, Math.ceil(dt / 0.0021)), h = dt / n;
    for (let i = 0; i < n; i++) this.sub(h, c);
  }

  /** Asistența la drift. Mașina ține drumul până când driftul e cerut (frână de mână sau ambreiaj);
   *  din acel moment volanul cere un unghi, iar contravirajul și accelerația îl țin, ca un pilot bun. */
  helm(dt, c, target, spd) {
    const S = this.spec, W = this.wheels, fwd = S.drive === 'fwd', slip = fwd ? Math.max(W[0].slip, W[1].slip) : Math.max(W[2].slip, W[3].slip);
    // la viteză mică, un viraj strâns arată și el ca o derapare; acolo contează doar cât alunecă roțile din spate
    const slide = lerp(Math.abs(Math.atan2(this.vy - this.r * S.b, Math.max(this.vx, 0.5))), Math.abs(this.beta), clamp((spd - 5) / 4, 0, 1));
    if (this.vx > 3 && (this.hand > 0.3 || c.clutch && this.throttle > 0.3 && Math.abs(c.steer) > 0.3)) { this.drift = 1; this.driftT = 0.9; } else if (slide > 0.4 && this.vx > 3) { this.drift = 1; this.driftT = Math.max(this.driftT, 0.2); }
    else { if (slide > 0.13) this.driftT = Math.max(this.driftT, 0.35); this.driftT -= dt; if (this.driftT <= 0 || spd < 3) this.drift = 0; }
    const dir = Math.abs(this.beta) > 0.06 ? -Math.sign(this.beta) : Math.sign(c.steer);
    // După frâna de mână, spatele rămâne aruncat și revine treptat, în timpul propriu fiecărei mașini (slide, în secunde).
    // Accelerația îl ține mai mult, iar contravirajul, frâna și viteza mică îl adună mai repede.
    const against = c.steer * dir < -0.15;
    if (this.hand > 0.3 && this.vx > 3) this.tail = 1;
    else this.tail = Math.max(0, this.tail - dt / S.slide * (1.3 - 0.3 * this.throttle + (against ? 1.2 : 0) + this.brake + clamp((7 - spd) / 3, 0, 1)));
    if (this.tail < 0.3 && Math.abs(this.beta) < 0.08) this.tail = 0; // s-a îndreptat: volanul e iar normal
    if (this.tail > 0 && spd > 3) { this.drift = 1; this.driftT = Math.max(this.driftT, 0.2); }
    const tail = smooth(this.tail);
    let limit = 1.15;
    if (this.drift && this.vx > 1) {
      const gas = (0.35 + 0.65 * Math.max(this.throttle, this.hand)) * (this.hand > 0.3 ? 1 : lerp(0.35, 1, clamp((spd - 5) / 5, 0, 1))) * (fwd && this.hand < 0.3 ? lerp(0.2, 1, tail) : 1); // la viteză mică cere mai puțin unghi, ca mașina să prindă viteză
      // Unghiul cerut crește și scade lin, ca la un om. Fără săgeată, driftul se mai ține puțin din accelerație, apoi se stinge;
      // săgeata opusă îl micșorează întâi și abia apoi trece mașina pe partea cealaltă.
      const push = Math.abs(c.steer) > 0.15; this.hold = push || this.hand > 0.3 ? 1 : Math.max(0, this.hold - dt / 1.9);
      let w = -clamp(c.steer * 0.42 + dir * (0.16 + (push ? 0 : 0.2 * smooth(this.hold))), -0.56, 0.56) * (this.hand > 0.3 ? 1.22 : 1) * gas * (push ? 1 : 0.25 + 0.75 * smooth(this.hold));
      if (!against && this.hand < 0.3) w = -dir * Math.max(-w * dir, 0.56 * tail);
      const rate = (w * this.want < 0 || Math.abs(w) < Math.abs(this.want) ? lerp(1.5, 0.6, tail) : 2.4) * dt;
      this.want += clamp(w - this.want, -rate, rate);
      const front = Math.atan2(this.vy + this.r * S.a, Math.max(this.vx, 1)), turn = (this.ay + this.gy) / Math.max(spd, 4) - this.r;
      target = front + clamp((this.beta - this.want) * 1.5 + turn * 0.28, -0.42, 0.42);
      // peste unghiul cerut, piciorul se ridică puțin de pe accelerație
      limit = Math.min(12, 3.5 + Math.abs(W[2].side) * 1.6) * (1 - clamp((slide - Math.abs(this.want) - 0.12) * 3, 0, 0.6));
    } else if (this.vx <= 3 && this.gear > 1) {
      // la pornire: volanul nu merge până la capăt cât timp accelerezi, iar roțile din spate au voie să patineze puțin
      const lock = S.maxSteer - 0.36 * this.throttle; target = clamp(target, -lock, lock); limit = 2.4;
    } else if (this.vx > 3) {
      this.want = this.beta; const front = Math.atan2(this.vy + this.r * S.a, this.vx); // roțile din față nu trec mult peste unghiul de aderență maximă
      target = clamp(target + this.beta * 0.6, front - 0.17, front + 0.17);
      limit = 1.15 - clamp((slide - 0.07) * 6, 0, 0.5);
    }
    this.tc += (clamp(1 - (slip - limit) * 1.1, this.drift ? 0.12 : S.tc, 1) - this.tc) * Math.min(1, dt * (this.drift ? 14 : 7));
    return target;
  }

  autoGear(dt, c) {
    const S = this.spec, rpm = this.rpm;
    if (this.gear >= 2 || this.gear === 1) {
      if (Math.abs(this.vx) < 0.8 && c.brake > 0.2 && c.throttle < 0.05) { this.revT += dt; if (this.revT > 0.28) { this.gear = 0; this.shiftT = 0.2; this.revT = 0; } } else this.revT = 0;
    }
    if (this.gear === 0) { if (c.throttle > 0.05 && c.brake < 0.1 && this.vx > -1.2) { this.gear = 2; this.shiftT = 0.15; } return; }
    if (this.gear === 1) { if (c.throttle > 0.03) { this.gear = 2; this.shiftT = 0.12; } return; }
    if (this.sinceShift < 0.55 || this.hand > 0.2) return;
    const at = (g) => Math.abs(this.wd) * S.gears[g] * S.final * 9.55;
    const sliding = Math.abs(this.beta) > 0.17, ground = Math.max(0, this.vx) / S.R * 9.55 * S.final;
    if (rpm > S.redline - 350 && this.gear < S.gears.length - 1 && (!sliding || ground * S.gears[this.gear + 1] > 3000)) this.shift(1);
    else if (this.gear > 2 && (this.gear > 3 || this.vx < 5) && at(this.gear) < (this.throttle > 0.7 ? 3300 : 2100) && at(this.gear - 1) < S.redline - 1000 && ground * S.gears[this.gear - 1] < S.redline - 800) this.shift(-1);
  }

  sub(dt, c) {
    const S = this.spec, W = this.wheels, sinS = Math.sin(this.steer), cosS = Math.cos(this.steer);
    const m = S.mass, km = m / 1240, kj = S.inertia / 1750 * S.help; // reglajele asistenței sunt făcute pe E30, restul mașinilor le primesc după greutate
    let FX = 0, FY = 0, scrub = 0, MZ = 0, axleT = 0, axleK = 0; const fwd = S.drive === 'fwd', Iw = [0, 0], bf = [0, 0];
    const brakeF = this.brake * 2100 * km, brakeR = this.brake * 1150 * km + this.hand * 3400 * km;

    const free = this.tail * (1 - this.hand) * (fwd ? 1 : 1 - this.throttle); // roți din spate trase doar de mers: singure ar prinde imediat aderență
    const open = fwd ? 1 : this.assist && !this.drift && this.hand < 0.05 ? clamp((7 - this.speed) / 4, 0, 1) : 0; // la viteză mică diferențialul lasă roata din exterior să meargă mai repede, altfel cele două se frânează între ele
    for (let i = 0; i < 4; i++) {
      const w = W[i], front = i < 2, pa = front ? S.a : -S.b, pb = (i % 2 ? -1 : 1) * (front ? S.tf : S.tr);
      const sinH = Math.sin(this.h), cosH = Math.cos(this.h);
      w.surf = this.surfaceAt(this.x + sinH * pa + cosH * pb, this.z + cosH * pa - sinH * pb);
      const Fz = Math.max(60, w.load);
      const ux = this.vx - this.r * pb, uy = this.vy + this.r * pa;
      const vl = front ? ux * cosS + uy * sinS : ux, vt = front ? -ux * sinS + uy * cosS : uy;
      const om = front ? this.wf[i] : this.wr + this.r * pb * -open / S.R, den = Math.max(Math.abs(vl), Math.abs(om * S.R) * 0.5, 2.2);
      const kx = 0.105, ky = front ? 0.135 : 0.15;
      const sx = (om * S.R - vl) / den / kx, sy = -vt / Math.max(Math.abs(vl), 2.2) / ky, s = Math.hypot(sx, sy) || 1e-6;
      const mu = this.grip * (1 + this.stick * (front ? 1 : 1.12)) * (S.grip || 1) * MU[w.surf] * (front ? 1.02 : this.assist ? 1.07 - (0.16 + LOOSE * free) * this.tail : 1.03) * (this.cold ? 1 : tyreGrip(w.temp)) * (1 - 0.000018 * (Fz - 3000));
      const F = mu * Fz * grip(s);
      // la patinare mare, forța urmează direcția reală de alunecare
      let dx = sx / s, dy = sy / s;
      if (s > 1) { const q = Math.min(1, (s - 1) / 3), gx = om * S.R - vl, gy = -vt, g = Math.hypot(gx, gy) || 1; dx = dx * (1 - q) + gx / g * q; dy = dy * (1 - q) + gy / g * q; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; }
      let fx = F * dx, fy = F * dy;
      const K = 2 * mu * Fz / (den * kx) * S.R * S.R; // rigiditate pentru integrare implicită
      w.slip = s; w.side = sy; w.vs = Math.hypot(om * S.R - vl, vt); w.fx = fx; w.fy = fy; this.heat(w, F * w.vs, dt);
      const rr = -ROLL[w.surf] * Fz * clamp(vl, -1, 1);
      if (front) {
        let T = -fx * S.R; const I = S.Ifw + dt * K; let nw = om + T * dt / I;
        const bt = brakeF * dt / I / 2; Iw[i] = I; bf[i] = bt; if (!fwd) nw = Math.abs(nw) < bt ? 0 : nw - Math.sign(nw) * bt; this.wf[i] = nw; // la tracțiunea față, frâna vine după motor
        fx += rr;
        const bx = fx * cosS - fy * sinS, by = fx * sinS + fy * cosS; FX += bx; FY += by; scrub += Math.max(0, Math.abs(fy) * Math.abs(sinS)); MZ += pa * by - pb * bx;
      } else { axleT -= fx * S.R; axleK += K; fx += rr; FX += fx; FY += fy; MZ += pa * fy - pb * fx; }
    }

    // motor și ambreiaj
    const rpm = this.rpm, run = this.engine === 'run';
    let Te = 0, demand = this.shiftT > 0 && this.sinceShift < 0.2 ? 0.15 : this.throttle * (this.assist ? this.tc : 1);
    if (rpm > S.redline) { this.cut = 0.045; if (this.throttle > 0.5) this.pop = 0.08; }
    if (this.cut > 0) { this.cut -= dt; demand = 0; }
    const idle = run ? clamp((S.idle - rpm) / 260 + 0.12, 0, 0.75) : 0;
    demand = Math.max(demand, idle); this.load = run ? demand : 0;
    const fr = 14 + rpm * 0.0058 + (1 - demand) * rpm * 0.0042;
    if (S.turbo) { // turbinele se învârt cu întârziere și își pierd presiunea când ridici piciorul
      const want = run ? demand * smooth(clamp((rpm - 1800) / 2200, 0, 1)) : 0; if (this.boost > 0.55 && want < 0.2) this.bov = this.boost; this.boost += (want - this.boost) * Math.min(1, dt * (want > this.boost ? 3.2 : 9));
    }
    if (run) Te = engineTorque(rpm, S.torque) * (1 - S.turbo * (1 - this.boost)) * this.power * demand;
    if (this.engine === 'crank') this.we += (26 + 7 * Math.sin(this.crank * 34) - this.we) * Math.min(1, dt * 14);
    else { this.we += (Te - (this.we > 0 ? fr : 0)) / S.Ie * dt; this.we = Math.max(0, this.we); }

    const Ir = S.Iaxle + dt * axleK; let wr = this.wr + axleT * dt / Ir, wd = fwd ? this.wd : wr;
    const Ia = fwd ? 4 / (1 / Iw[0] + 1 / Iw[1]) : Ir; // diferențialul deschis împarte cuplul egal la cele două roți din față
    const ratio = S.gears[this.gear] * S.final;
    let eng = this.gear === 1 || this.shiftT > 0 || c.clutch ? 0 : 1;
    if (this.hand > 0.3) eng = 0; // șoferul apasă ambreiajul odată cu frâna de mână
    if (run && eng) { const sync = Math.abs(wd * ratio) * 9.55; if (sync < S.bite + 500) eng *= clamp((rpm - S.bite) / 1500, 0, 1) * clamp(0.25 + this.throttle, 0, 1); }
    this.clutch = eng;
    if (eng > 0 && ratio) {
      const cap = S.clutch * eng, e = this.we - wd * ratio, J = clamp(e / (1 / S.Ie + ratio * ratio / Ia), -cap * dt, cap * dt);
      if (this.engine !== 'crank') { this.we = Math.max(0, this.we - J / S.Ie); const T = J * ratio * 0.93; if (fwd) for (const i of [0, 1]) this.wf[i] += T / 2 / Iw[i]; else wr += T / Ia; }
    }
    if (fwd) for (const i of [0, 1]) { const w = this.wf[i]; this.wf[i] = Math.abs(w) < bf[i] ? 0 : w - Math.sign(w) * bf[i]; }
    const bt = brakeR * dt / Ir; this.wr = Math.abs(wr) < bt ? 0 : wr - Math.sign(wr) * bt;

    const v = this.speed; FX -= 0.42 * this.vx * v; FY -= 0.9 * this.vy * v;
    if (this.assist && this.vx > 2) { // corecție mică de direcție, cât ar face un pilot cu greutatea și cu frâna
      const turn = (this.ay + this.gy) / Math.max(v, 4) - this.r, on = clamp((v - 2) / 5, 0, 1);
      MZ += on * kj * (this.drift ? clamp((this.beta - this.want) * 9000 * (1 + HOLD * free) + turn * 3200 * (1 + 1.5 * free), -5200 * (1 + free), 5200 * (1 + free)) : clamp(turn * 1500 + this.beta * 3000, -3000, 3000));
    }
    // cu frâna de mână trasă mașina se rotește, dar ar aluneca drept înainte; asistența îi curbează și drumul spre săgeată
    if (this.assist && this.swing > 0.01 && v > 2) {
      const s = Math.sign(c.steer), now = (this.vx * FY - this.vy * FX) / v / m * s, f = Math.max(0, SWING * this.grip * Math.abs(c.steer) * MU[W[2].surf] - now) * this.swing * clamp((v - 2) / 4, 0, 1) * m * s;
      FX -= f * this.vy / v; FY += f * this.vx / v;
    }
    // În viraj obișnuit, roțile bracate frânează mașina, iar asistența taie din accelerație. Fără compensare se simte ca o frână de mână trasă.
    if (this.assist && !this.drift && this.vx > 0.2 && this.gear > 1 && this.brake < 0.05 && this.hand < 0.05) FX += this.throttle * clamp(scrub * 0.9 + (1 - this.tc) * 2600 * km * this.grip, 0, 3400 * km * this.grip) * clamp(1.5 - v / 40, 0, 1) * (run ? 1 : 0);
    const axn = FX / m, ayn = FY / m;
    this.suspension(dt, axn, ayn);
    const held = v < 0.15 && (this.hand > 0.5 || this.brake > 0.3) ? 0 : 1; // frâna ține mașina pe loc în pantă
    this.vx += (axn + this.gx * held + this.vy * this.r) * dt; this.vy += (ayn + this.gy * held - this.vx * this.r) * dt; this.r += MZ / S.inertia * dt;
    const kf = Math.min(1, dt * 16); this.ax += (axn - this.ax) * kf; this.ay += (ayn - this.ay) * kf;
    if (v < 0.35 && this.throttle < 0.02) { const d = Math.exp(-dt * 9); this.vx *= d; this.vy *= d; this.r *= d; }
    this.h += this.r * dt;
    const sh = Math.sin(this.h), ch = Math.cos(this.h);
    this.x += (sh * this.vx + ch * this.vy) * dt; this.z += (ch * this.vx - sh * this.vy) * dt; this.dist += v * dt;
  }

  /** Denivelările de sub fiecare roată, pentru cadrul curent. */
  road(dt) {
    const v = this.speed;
    this.wheels.forEach((w, i) => {
      const p = this.dist, amp = w.surf === 2 ? 0.02 : w.surf === 1 ? 0.012 : 0.0016 * this.rough;
      const f = w.surf === 1 ? Math.abs(Math.sin(p * 5.2 + i)) : Math.sin(p * 2.3 + i * 1.7) * 0.6 + Math.sin(p * 5.1 + i * 2.9) * 0.4;
      const was = w.bump; w.bump += (f * amp * Math.min(1, v / 5) - w.bump) * Math.min(1, dt * 40); w.bumpV = (w.bump - was) / dt;
    });
  }

  /** Suspensia: arc, amortizor, limitator și bară stabilizatoare la fiecare colț. Caroseria se ridică, se apleacă și se ruliază liber,
   *  iar apăsarea pe anvelope iese de aici, deci greutatea ajunge pe roți cu întârzierea și balansul unei mașini adevărate. */
  suspension(dt, axn, ayn) {
    const S = this.spec, U = S.susp, W = this.wheels, L = S.a + S.b, m = S.mass, comp = [0, 0, 0, 0];
    const geoX = m * axn * S.h * U.anti / L / 2, geoY = m * ayn * S.h * U.anti / (S.tf + S.tr), shake = this.engine === 'crank' ? Math.sin(this.crank * 60) * 900 : 0;
    let lift = 0, mp = -m * axn * S.h * (1 - U.anti), mr = m * ayn * S.h * (1 - U.anti) + shake;
    for (let i = 0; i < 4; i++) { const pa = i < 2 ? S.a : -S.b, pb = (i % 2 ? -1 : 1) * (i < 2 ? S.tf : S.tr); comp[i] = W[i].bump - (this.heave + this.roll * pb - this.pitch * pa); }
    for (let i = 0; i < 4; i++) {
      const f = i < 2, pa = f ? S.a : -S.b, side = i % 2 ? -1 : 1, pb = side * (f ? S.tf : S.tr), c = comp[i], cv = W[i].bumpV - (this.heaveV + this.rollV * pb - this.pitchV * pa);
      const rest = m * G * (f ? S.b : S.a) / L / 2, other = comp[i ^ 1];
      let F = U.k[f ? 0 : 1] * c + (cv > 0 ? U.bump : U.rebound) * cv + U.bar[f ? 0 : 1] * (c - other);
      if (c > U.travel) F += (c - U.travel) * U.stop; else if (c < -U.droop) F += (c + U.droop) * U.stop;
      F = Math.max(-rest, F); lift += F; mp -= pa * F; mr += pb * F;
      const Fz = Math.max(0, rest + F + (f ? -1 : 1) * geoX - side * geoY); W[i].load = Fz; W[i].comp = c;
    }
    this.heaveV += lift / U.mass * dt; this.pitchV += mp / U.Iy * dt; this.rollV += mr / U.Ix * dt;
    this.heave += this.heaveV * dt; this.pitch += this.pitchV * dt; this.roll += this.rollV * dt;
  }

  /** Cauciucul se încălzește din frecare și se răcește în vânt. Rece ține mai puțin, prea fierbinte se înmoaie. */
  heat(w, power, dt) {
    const v = this.speed, cool = (70 + 9 * v) * (this.cold ? 5 : 1);
    w.temp += (power * (this.cold ? 0.5 : 0.85) - cool * (w.temp - this.ambient)) / 9500 * dt;
  }

  /** Coliziune cu un punct de contact: n = normala care împinge mașina înapoi, pen = adâncimea. */
  hit(px, pz, nx, nz, pen) {
    this.x += nx * pen; this.z += nz * pen;
    const sh = Math.sin(this.h), ch = Math.cos(this.h);
    let wx = sh * this.vx + ch * this.vy, wz = ch * this.vx - sh * this.vy;
    const rx = px - this.x, rz = pz - this.z, cvx = wx + this.r * rz, cvz = wz - this.r * rx, vn = cvx * nx + cvz * nz;
    if (vn >= 0) return 0;
    const rn = rz * nx - rx * nz, j = -(1.22) * vn / (1 / this.spec.mass + rn * rn / this.spec.inertia);
    const tx = -nz, tz = nx, vt = cvx * tx + cvz * tz, rt = rz * tx - rx * tz, jt = clamp(-vt / (1 / this.spec.mass + rt * rt / this.spec.inertia), -0.28 * j, 0.28 * j);
    const ix = nx * j + tx * jt, iz = nz * j + tz * jt;
    wx += ix / this.spec.mass; wz += iz / this.spec.mass; this.r += (rz * ix - rx * iz) / this.spec.inertia;
    this.vx = sh * wx + ch * wz; this.vy = ch * wx - sh * wz;
    this.impact = Math.max(this.impact, -vn); return -vn;
  }
}
