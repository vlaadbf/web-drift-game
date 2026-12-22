// Pilotul: combinezon, cască, mănuși. Toate membrele sunt mutate prin cinematică inversă
// (dai poziția mâinii / tălpii, cotul și genunchiul se calculează), deci același corp merge, urcă și conduce.
import * as THREE from 'three';
import { Kit, lerp, limb, smooth } from './geo.js';
import { CAR } from './car.js';
import { canvasTexture } from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const UA = 0.285, FA = 0.265, TH = 0.44, SH = 0.43;

export const lerpPose = (a, b, t) => {
  const o = {}; for (const k in a) o[k] = a[k].isVector3 ? a[k].clone().lerp(b[k], t) : lerp(a[k], b[k], t); return o;
};
/** Mută o poză din spațiul personajului în alt spațiu (de ex. al mașinii). */
export const placePose = (p, base, yaw) => {
  const o = {}; for (const k in p) o[k] = p[k].isVector3 ? p[k].clone().applyAxisAngle(V(0, 1, 0), yaw).add(base) : p[k]; o.yaw = p.yaw + yaw; return o;
};

export class Human {
  constructor() {
    const suit = canvasTexture(256, 256, (g) => {
      g.fillStyle = '#1b1d22'; g.fillRect(0, 0, 256, 256); g.globalAlpha = 0.12; for (let i = 0; i < 2600; i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 1); }
      g.globalAlpha = 1; g.fillStyle = '#b3140f'; g.fillRect(0, 0, 14, 256); g.fillRect(242, 0, 14, 256); g.fillRect(114, 0, 28, 256); g.fillStyle = '#e8e6e0'; g.fillRect(14, 0, 4, 256); g.fillRect(238, 0, 4, 256); g.fillRect(110, 0, 4, 256); g.fillRect(142, 0, 4, 256);
    });
    const S = (o) => new THREE.MeshStandardMaterial(o);
    const M = this.M = { suit: S({ map: suit, roughness: 0.88 }), plain: S({ color: 0x1b1d22, roughness: 0.9 }), glove: S({ color: 0x131313, roughness: 0.7 }), red: S({ color: 0xa3120e, roughness: 0.75 }), helmet: new THREE.MeshPhysicalMaterial({ color: 0xe9e9e6, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }), visor: new THREE.MeshPhysicalMaterial({ color: 0x07090c, roughness: 0.05, metalness: 0.5, clearcoat: 1 }), sole: S({ color: 0xd8d6cf, roughness: 0.8 }), black: S({ color: 0x0b0b0c, roughness: 0.7 }) };
    this.root = new THREE.Group();
    const mk = (f) => { const k = new Kit(M), g = new THREE.Group(); f(k); k.build(g); this.root.add(g); return g; };
    // trunchi, originea la șold
    this.torso = mk((k) => {
      k.add('plain', limb([[-0.13, 0.02, 0.02], [-0.12, 0.13, 0.1, 0, 0, 2.4], [-0.03, 0.172, 0.128, 0, 0, 2.6], [0.05, 0.168, 0.122, 0, 0, 2.6], [0.1, 0.158, 0.113, 0, 0, 2.5]], 24));
      k.add('suit', limb([[0.09, 0.157, 0.112, 0, 0, 2.5], [0.17, 0.164, 0.12, 0, 0.004, 2.5], [0.28, 0.186, 0.135, 0, 0.008, 2.6], [0.38, 0.204, 0.138, 0, 0.004, 2.7], [0.45, 0.196, 0.118, 0, -0.004, 2.5], [0.5, 0.14, 0.085, 0, -0.01, 2.2], [0.535, 0.066, 0.063, 0, -0.008], [0.57, 0.06, 0.06, 0, 0]], 28));
      k.add('red', limb([[0.085, 0.163, 0.118, 0, 0, 2.5], [0.12, 0.163, 0.118, 0, 0, 2.5]], 24));
      for (const s of [1, -1]) k.add('plain', new THREE.SphereGeometry(0.066, 16, 12), { at: [s * 0.172, 0.425, -0.006], scale: [1.05, 1, 1.05] });
    });
    this.head = mk((k) => {
      const h = new THREE.SphereGeometry(0.142, 32, 24); h.scale(0.93, 1.02, 1.12); k.add('helmet', h, { at: [0, 0.15, 0.008] });
      k.add('helmet', limb([[0.02, 0.1, 0.12, 0, 0.02, 2.3], [0.06, 0.122, 0.15, 0, 0.016, 2.3], [0.11, 0.13, 0.158, 0, 0.012, 2.2]], 28));
      const v = new THREE.SphereGeometry(0.1435, 32, 12, PI * 0.12, PI * 0.76, PI * 0.36, PI * 0.2); v.scale(0.945, 1.02, 1.135); k.add('visor', v, { at: [0, 0.15, 0.011] });
      k.add('red', new THREE.BoxGeometry(0.03, 0.012, 0.24), { at: [0, 0.294, 0] }); k.add('black', limb([[-0.05, 0.062, 0.062], [0.03, 0.085, 0.09]], 18));
    });
    const seg = (mat, secs) => mk((k) => k.add(mat, limb(secs.map(([y, r, r2]) => [-y, r, r2 ?? r]).reverse(), 14)));
    this.ua = [0, 1].map(() => seg('suit', [[-0.055, 0.025], [-0.035, 0.05], [0, 0.066], [0.08, 0.067], [0.2, 0.057], [UA, 0.051], [UA + 0.025, 0.035]]));
    this.fa = [0, 1].map(() => seg('suit', [[-0.025, 0.033], [0, 0.051], [0.07, 0.054], [0.2, 0.042], [FA, 0.036]]));
    this.th = [0, 1].map(() => seg('suit', [[-0.05, 0.06], [0, 0.097, 0.108], [0.12, 0.096, 0.104], [0.3, 0.078], [TH, 0.065], [TH + 0.035, 0.04]]));
    this.sh = [0, 1].map(() => seg('suit', [[-0.035, 0.04], [0, 0.064], [0.1, 0.069], [0.25, 0.057], [SH - 0.04, 0.05], [SH - 0.02, 0.053]]));
    this.hand = [1, -1].map((s) => mk((k) => {
      // pumn strâns pe volan: palmă, patru degete îndoite, deget mare
      k.add('red', limb([[-0.02, 0.035, 0.03], [0.025, 0.037, 0.032]], 14)); k.add('glove', limb([[-0.085, 0.034, 0.02, 0, 0, 2.6], [-0.05, 0.04, 0.022, 0, 0, 2.6], [-0.01, 0.031, 0.024]], 14));
      for (let i = 0; i < 4; i++) { const x = -0.03 + i * 0.02; k.add('glove', new THREE.CapsuleGeometry(0.0105, 0.03, 3, 8), { at: [x, -0.093, 0.014], rot: [1.1, 0, 0] }).add('glove', new THREE.CapsuleGeometry(0.01, 0.022, 3, 8), { at: [x, -0.078, 0.036], rot: [2.6, 0, 0] }); }
      k.add('glove', new THREE.CapsuleGeometry(0.0115, 0.035, 3, 8), { at: [-s * 0.037, -0.05, 0.026], rot: [0.9, 0, s * 0.3] });
    }));
    this.foot = [0, 1].map(() => mk((k) => { k.add('black', limb([[-0.055, 0.045, 0.125, 0, 0.055, 2.5], [-0.03, 0.045, 0.12, 0, 0.05, 2.5], [0.0, 0.04, 0.07, 0, 0.012, 2.3], [0.05, 0.043, 0.047], [0.1, 0.045, 0.047]], 18)); k.add('sole', limb([[-0.075, 0.047, 0.13, 0, 0.056, 2.5], [-0.054, 0.047, 0.128, 0, 0.055, 2.5]], 18)); k.add('sole', limb([[-0.076, 0.01, 0.01, 0, 0.056], [-0.075, 0.047, 0.13, 0, 0.056, 2.5]], 18)); }));
    this.phase = 0; this.move = 0; this.tmp = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  }

  /** În vederea din interior ascundem capul și trunchiul, rămân brațele și picioarele. */
  firstPerson(on) { this.head.visible = !on; this.torso.visible = !on; for (const u of this.ua) u.visible = !on; }

  seg(g, a, b, fwd) {
    const y = a.clone().sub(b).normalize(), x = fwd.clone().cross(y); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize().negate(); const z = x.clone().cross(y);
    g.position.copy(a); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }

  ik(a, t, l1, l2, pole) {
    const d = t.clone().sub(a); let L = d.length(); if (L > l1 + l2 - 0.004) { d.multiplyScalar((l1 + l2 - 0.004) / L); L = l1 + l2 - 0.004; }
    const n = d.clone().normalize(), c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), s = Math.sqrt(Math.max(0, 1 - c * c));
    const p = pole.clone().addScaledVector(n, -pole.dot(n)).normalize();
    return { mid: a.clone().addScaledVector(n, l1 * c).addScaledVector(p, l1 * s), end: a.clone().add(d) };
  }

  apply(p) {
    const Y = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), p.yaw), f = V(0, 0, 1).applyQuaternion(Y), r = V(1, 0, 0).applyQuaternion(Y);
    const q = Y.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.lean, p.twist || 0, p.tilt || 0)));
    this.torso.position.copy(p.hip); this.torso.quaternion.copy(q);
    const off = (x, y, z) => V(x, y, z).applyQuaternion(q).add(p.hip);
    this.head.position.copy(off(0, 0.56, 0)); this.head.quaternion.copy(Y).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p.look, p.lookYaw || 0, 0, 'YXZ')));
    [1, -1].forEach((s, i) => {
      const sh = off(s * 0.19, 0.43, -0.005), pole = r.clone().multiplyScalar(s * (0.35 + p.elbow)).add(V(0, -1, 0)).addScaledVector(f, -0.7 + p.elbow * 0.5);
      const T = i ? p.handR : p.handL, A = this.ik(sh, T, UA, FA, pole);
      this.seg(this.ua[i], sh, A.mid, f); this.seg(this.fa[i], A.mid, A.end, f);
      this.hand[i].position.copy(A.end); this.hand[i].quaternion.copy(this.fa[i].quaternion); if (p.grip > 0) this.hand[i].rotateX(-p.grip * 0.6);
      const hp = V(s * 0.092, -0.04, 0).applyQuaternion(Y).add(p.hip), F = i ? p.footR : p.footL, K = this.ik(hp, F, TH, SH, f.clone().addScaledVector(r, s * 0.12).add(V(0, 0.25, 0)));
      this.seg(this.th[i], hp, K.mid, f); this.seg(this.sh[i], K.mid, K.end, f);
      this.foot[i].position.copy(K.end); this.foot[i].quaternion.copy(Y).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(i ? p.toeR : p.toeL, 0, 0)));
    });
  }

  static stand(t = 0) {
    const b = Math.sin(t * 1.7) * 0.004;
    return { yaw: 0, hip: V(0, 0.93 + b, 0), lean: 0.02, look: 0.02, handL: V(0.255, 0.86 + b, 0.06), handR: V(-0.255, 0.86 + b, 0.06), footL: V(0.1, 0.076, 0.02), footR: V(-0.1, 0.076, -0.02), toeL: 0, toeR: 0, elbow: 0.1, grip: 0 };
  }

  walk(dt, speed, t) {
    this.move += (Math.min(1, speed / 1.2) - this.move) * Math.min(1, dt * 9);
    const run = smooth(2.4, 4.5, speed), stride = lerp(0.31, 0.52, run); this.phase += dt * speed / (stride * 4) * 2 * PI * lerp(1, 0.78, run);
    const p = Human.stand(t), w = { ...p }, a = this.phase, s = Math.sin(a), c = Math.cos(a);
    w.hip = V(Math.sin(a) * 0.012, 0.905 - run * 0.03 + Math.abs(c) * lerp(0.028, 0.055, run), 0); w.lean = lerp(0.05, 0.2, run); w.look = -0.03;
    const foot = (sn, cs, x) => [V(x, 0.076 + Math.max(0, cs) * lerp(0.11, 0.26, run), sn * stride - run * 0.08), cs > 0 ? 0.55 * cs * (sn < 0 ? 1 : -0.3) : Math.max(0, -sn - 0.6) * 0.9];
    [w.footL, w.toeL] = foot(s, c, 0.085); [w.footR, w.toeR] = foot(-s, -c, -0.085);
    const arm = lerp(0.2, 0.27, run), up = run * 0.22;
    w.handL = V(0.25 - run * 0.05, 0.87 + up + Math.abs(s) * 0.05, -s * arm + 0.07 + run * 0.1); w.handR = V(-0.25 + run * 0.05, 0.87 + up + Math.abs(s) * 0.05, s * arm + 0.07 + run * 0.1); w.twist = -s * 0.1;
    this.apply({ ...lerpPose({ ...p, twist: 0 }, w, this.move) });
  }

  /** Poza de condus, în spațiul caroseriei. */
  static drive({ wheel = 0, throttle = 0, brake = 0, clutch = 0, shift = 0, hand = 0, side = 0 }) {
    const C = CAR, R = 0.178, ct = Math.cos(C.wheelTilt), st = Math.sin(C.wheelTilt);
    const rim = (a) => V(C.wheelPos.x + Math.cos(a) * R, C.wheelPos.y + Math.sin(a) * R * ct, C.wheelPos.z + Math.sin(a) * R * st - 0.03);
    // mâinile urmează volanul până la ~100°, apoi îl lasă să alunece printre degete (ca la contravirare)
    const w = Math.max(-0.95, Math.min(0.95, wheel)), grab = (a) => rim(a).addScaledVector(V(0, -0.05, -0.05), 1);
    let hr = grab(PI - 0.3 + w); const gearP = V(0.03, 0.72, 0.03), hbP = V(0.03, 0.72, -0.1 - hand * 0.05);
    hr.lerp(gearP, smooth(0, 1, shift)); if (shift < 0.5) hr.lerp(hbP, smooth(0, 1, hand));
    return {
      yaw: 0, hip: V(C.seat.x, C.seat.y + 0.05, C.seat.z - 0.03), lean: -0.27, look: 0.02, lookYaw: 0, tilt: side, handL: grab(0.3 + w), handR: hr, elbow: 0.55, grip: 1, twist: 0,
      footL: V(0.47, 0.35, 0.56 + clutch * 0.06), footR: V(lerp(0.25, 0.34, brake > throttle ? 1 : 0), 0.35, 0.56 + Math.max(throttle, brake) * 0.05), toeL: -0.75 + clutch * 0.2, toeR: -0.75 + Math.max(throttle, brake) * 0.3,
    };
  }
}
