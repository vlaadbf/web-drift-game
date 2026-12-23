// Personajul: corp uman cu piele, păr și haine (date MakeHuman, CC0; vezi tools/build_human.py), schelet cu 56 de oase.
// Toate mișcările trec prin aceeași poză: poziția mâinilor, a tălpilor și a bazinului; coatele, genunchii și răsucirile
// se calculează prin cinematică inversă, deci același corp merge, urcă în mașină și conduce.
import * as THREE from 'three';
import { lerp, smooth } from './geo.js';
import { CABINS } from './cabin.js';
import { BRAKE_GRIP, CARS } from './car.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI, RAD = PI / 180;
const Q = () => new THREE.Quaternion(), E = (x, y, z, o = 'XYZ') => Q().setFromEuler(new THREE.Euler(x, y, z, o));
const SIDES = ['L', 'R'];

export const lerpPose = (a, b, t) => {
  const o = {}; for (const k in a) o[k] = a[k].isVector3 ? a[k].clone().lerp(b[k], t) : lerp(a[k], b[k], t); return o;
};
/** Mută o poză din spațiul personajului în alt spațiu (de ex. al mașinii). Câmpurile dir*, palm* sunt direcții. */
export const placePose = (p, base, yaw) => {
  const o = {}; for (const k in p) { if (!p[k].isVector3) { o[k] = p[k]; continue; } o[k] = p[k].clone().applyAxisAngle(V(0, 1, 0), yaw); if (!/^(dir|palm)/.test(k)) o[k].add(base); } o.yaw = p.yaw + yaw; return o;
};

/** Încarcă geometria compactă și texturile. */
export async function loadHuman(aniso) {
  const url = (f) => new URL('../assets/human/' + f, import.meta.url).href, L = new THREE.TextureLoader();
  const tex = async (f, srgb = true) => { const t = await L.loadAsync(url(f)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
  const [bin, skin, jacket, jacketN, shoes, hair, eyes, lashes, brows] = await Promise.all([fetch(url('human.bin')).then((r) => { if (!r.ok) throw new Error('human.bin'); return r.arrayBuffer(); }), tex('skin.webp'), tex('jacket.webp'), tex('jacket_n.webp', false), tex('shoes.webp'), tex('hair.webp'), tex('eyes.webp'), tex('lashes.webp'), tex('brows.webp')]);
  const n = new DataView(bin).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))), parts = {};
  for (const p of head.parts) {
    let o = 4 + n + p.at; const g = new THREE.BufferGeometry(), c = p.verts, add = (name, T, size, norm) => { const a = new T(bin, o, c * size); o += a.byteLength; g.setAttribute(name, new THREE.BufferAttribute(a, size, norm)); };
    // pozițiile vin ca întregi (1/16384 m); le desfacem o dată, ca umbrele și razele să vadă metri
    const raw = new Int16Array(bin, o, c * 4), pos = new Float32Array(c * 3); o += raw.byteLength; for (let i = 0; i < c; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = raw[i * 4 + k] / 16384;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); add('normal', Int8Array, 4, true); add('uv', Uint16Array, 2, true); add('skinIndex', Uint8Array, 4, false); add('skinWeight', Uint8Array, 4, true);
    const nn = g.attributes.normal, nf = new Float32Array(c * 3); for (let i = 0; i < c; i++) { nf[i * 3] = nn.getX(i); nf[i * 3 + 1] = nn.getY(i); nf[i * 3 + 2] = nn.getZ(i); } g.setAttribute('normal', new THREE.BufferAttribute(nf, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, o, p.index), 1)); g.userData.near = p.near; parts[p.name] = g;
  }
  return { ...head, parts, tex: { skin, jacket, jacketN, shoes, hair, eyes, lashes, brows } };
}

/* Mersul și alergatul: unghiurile articulațiilor pe un ciclu complet, din analiza mersului uman, la fiecare 10%. */
const GAIT = {
  walk: { hip: [28, 24, 15, 5, -4, -10, -6, 9, 22, 29], knee: [5, 15, 17, 11, 7, 13, 36, 60, 52, 20], ankle: [0, -5, 3, 7, 10, 4, -15, -8, 1, 1], arm: [-22, -19, -10, 1, 11, 16, 13, 3, -9, -18], elbow: [16, 17, 20, 25, 30, 32, 29, 24, 19, 16] },
  run: { hip: [36, 30, 16, 0, -10, -4, 18, 40, 48, 44], knee: [18, 38, 40, 24, 16, 38, 80, 102, 78, 34], ankle: [6, 18, 22, 4, -22, -16, -4, 4, 6, 8], arm: [-38, -30, -12, 8, 26, 34, 26, 6, -16, -34], elbow: [80, 82, 86, 90, 94, 96, 94, 90, 85, 81] },
};
const cyc = (a, t) => { t = ((t % 1) + 1) % 1 * 10; const i = Math.floor(t), f = t - i, p = (k) => a[(i + k + 10) % 10], [q, r, s, u] = [p(-1), p(0), p(1), p(2)]; return r + 0.5 * f * (s - q + f * (2 * q - 5 * r + 4 * s - u + f * (3 * (r - s) + u - q))); };

/** Reper ortonormat cu axa y pe direcția osului și z spre `side`. */
const frame = (dir, side) => { const y = dir.clone().normalize(), x = y.clone().cross(side).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); };
const turn = (rest, dir, side) => frame(dir, side).multiply(rest.clone().invert());

/** Mâinile pe volan, ca la condusul adevărat: se învârt odată cu el, iar când brațul ajunge la capăt, mâna se desprinde
 *  și apucă mai sus, în timp ce cealaltă ține. Când volanul fuge repede singur, la contravirare, îl lasă să alunece printre degete. */
export class Hands {
  constructor() { this.L = { rest: 0.22, lo: -0.75, hi: 1.42, a: 0.22, lift: 0, t: 1 }; this.R = { rest: PI - 0.22, lo: PI - 1.42, hi: PI + 0.75, a: PI - 0.22, lift: 0, t: 1 }; this.w = 0; }
  update(dt, wheel, busy = false) {
    const d = wheel - this.w, rate = d / Math.max(dt, 1e-3), loose = smooth(9, 15, Math.abs(rate)); this.w = wheel;
    for (const [h, o] of [[this.L, this.R], [this.R, this.L]]) {
      if (h === this.R && busy) { h.t = 1; h.lift = 0; h.a += (h.rest - h.a) * Math.min(1, dt * 12); continue; }
      if (h.t < 1) { // în drum spre noua priză
        h.t = Math.min(1, h.t + dt / 0.2); const k = smooth(0, 1, h.t); h.a = lerp(h.from, h.to, k); h.lift = Math.sin(PI * h.t); continue;
      }
      h.lift = 0; h.a += d * (1 - loose);
      const out = h.a > h.hi || h.a < h.lo, back = Math.abs(rate) < 0.5 && Math.abs(h.a - h.rest) > 0.12 && Math.abs(wheel) < 0.35;
      if ((out || back) && o.t >= 1 && !(busy && h === this.L)) { h.from = h.a; h.to = back ? h.rest : h.rest - Math.sign(h.a - h.rest) * 0.55; h.t = 0; }
      h.a = Math.max(h.lo - 0.1, Math.min(h.hi + 0.1, h.a));
    }
    return this;
  }
}

export class Human {
  constructor(data) {
    const T = data.tex, S = (o) => new THREE.MeshStandardMaterial(o); this.root = new THREE.Group();
    this.M = {
      skin: new THREE.MeshPhysicalMaterial({ map: T.skin, roughness: 0.56, specularIntensity: 0.55, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.5, 0.16, 0.1) }),
      jacket: S({ map: T.jacket, normalMap: T.jacketN, roughness: 0.92, side: THREE.DoubleSide }), shoes: S({ map: T.shoes, roughness: 0.75 }),
      hair: S({ map: T.hair, roughness: 0.62, alphaTest: 0.32, side: THREE.DoubleSide }), eyes: new THREE.MeshPhysicalMaterial({ map: T.eyes, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 }),
      brows: S({ map: T.brows, roughness: 0.8, transparent: true, alphaTest: 0.05, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
      lashes: S({ map: T.lashes, roughness: 0.8, transparent: true, alphaTest: 0.08, depthWrite: false, side: THREE.DoubleSide }),
    };
    this.rest = {}; this.tail = {}; data.bones.forEach((b, i) => { this.rest[b] = V(...data.heads[i]); this.tail[b] = V(...data.tails[i]); });
    this.b = {}; const bones = data.bones.map((n) => { const b = new THREE.Bone(); b.name = n; this.b[n] = b; this.root.add(b); return b; });
    const skel = new THREE.Skeleton(bones, data.bones.map((n) => new THREE.Matrix4().makeTranslation(this.rest[n].clone().negate())));
    this.mesh = {}; for (const k in data.parts) { const m = this.mesh[k] = new THREE.SkinnedMesh(data.parts[k], this.M[k]); m.bind(skel, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = !['lashes', 'eyes', 'brows'].includes(k); m.receiveShadow = true; this.root.add(m); }

    // reperele de repaus ale segmentelor
    const R = this.rest, len = (a, b) => R[a].distanceTo(R[b]); this.R = {};
    for (const s of SIDES) {
      const limb = (a, b, c) => { const ax = R[c].clone().sub(R[a]).normalize(), m = R[b].clone().sub(R[a]), pole = m.clone().addScaledVector(ax, -m.dot(ax)); return { l1: len(a, b), l2: len(b, c), a: frame(R[b].clone().sub(R[a]), pole), b: frame(R[c].clone().sub(R[b]), pole) }; };
      const mid = R['f31' + s], w = R['hand' + s], dir = mid.clone().sub(w).normalize(), across = R['f21' + s].clone().sub(R['f51' + s]), palm = dir.clone().cross(across).normalize(), curl = this.tail['f33' + s].clone().sub(mid); if (palm.dot(curl) < 0) palm.negate();
      this.R[s] = { arm: limb('ua1' + s, 'fa1' + s, 'hand' + s), leg: limb('thigh' + s, 'shin' + s, 'foot' + s), hand: frame(dir, palm), axis: dir.clone().cross(palm).normalize(), palm, dir, fore: R['hand' + s].clone().sub(R['fa1' + s]).normalize(), ua2: len('ua1' + s, 'ua2' + s), fa2: len('fa1' + s, 'fa2' + s) };
      const th = this.tail['f13' + s].clone().sub(R['f11' + s]).normalize(); this.R[s].thumb = th.cross(palm.clone().multiplyScalar(0.55).addScaledVector(across.normalize(), -0.8)).normalize();
    }
    this.hipY = R.thighL.y; this.phase = 0; this.move = 0;
  }

  /** În vederea din interior rămân mânecile, mâinile și picioarele; capul, gulerul și umerii sunt chiar la cameră. */
  firstPerson(on) {
    if (this.fp === on) return; this.fp = on; for (const k of ['hair', 'eyes', 'brows', 'lashes']) this.mesh[k].visible = !on;
    for (const k of ['skin', 'jacket']) this.mesh[k].geometry.setDrawRange(0, on ? this.mesh[k].geometry.userData.near : Infinity);
  }

  put(name, pos, q) { const b = this.b[name]; b.position.copy(pos); b.quaternion.copy(q); }
  /** Poziția în poza curentă a unui punct fixat în repaus de osul `bone`. */
  from(bone, point) { const b = this.b[bone]; return point.clone().sub(this.rest[bone]).applyQuaternion(b.quaternion).add(b.position); }

  ik(a, t, l1, l2, pole) {
    const d = t.clone().sub(a), max = (l1 + l2) * 0.998; let L = d.length(); if (L > max) { d.multiplyScalar(max / L); L = max; }
    const n = d.clone().normalize(), c = Math.min(1, (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L)), s = Math.sqrt(Math.max(0, 1 - c * c));
    const p = pole.clone().addScaledVector(n, -pole.dot(n)).normalize();
    return { mid: a.clone().addScaledVector(n, l1 * c).addScaledVector(p, l1 * s), end: a.clone().add(d), pole: p };
  }

  apply(p) {
    const R = this.rest, Y = E(0, p.yaw, 0), f = V(0, 0, 1).applyQuaternion(Y), r = V(1, 0, 0).applyQuaternion(Y);
    // coloana: bazinul ia o parte din înclinare, restul se împarte pe vertebre
    const hq = Y.clone().multiply(E(p.lean * (p.sit ?? 0.35), p.hipYaw || 0, p.hipRoll || 0)), cq = Y.clone().multiply(E(p.lean, p.twist || 0, p.tilt || 0)), nq = Y.clone().multiply(E(p.look, p.lookYaw || 0, -(p.tilt || 0) * 0.5, 'YXZ'));
    const hipC = p.hip.clone().add(V(0, -0.04, 0)), mid = V(0, R.thighL.y, R.thighL.z); this.put('hips', R.hips.clone().sub(mid).applyQuaternion(hq).add(hipC), hq);
    let prev = 'hips'; for (const [n, k] of [['spine1', 0.3], ['spine2', 0.65], ['chest', 1]]) { this.put(n, this.from(prev, R[n]), hq.clone().slerp(cq, k)); prev = n; }
    this.put('neck', this.from('chest', R.neck), cq.clone().slerp(nq, 0.45)); this.put('head', this.from('neck', R.head), nq);

    SIDES.forEach((s, i) => {
      const g = i ? -1 : 1, K = this.R[s], T = p['hand' + s];
      // umărul urmează ușor mâna întinsă înainte sau ridicată
      const reach = T.clone().sub(this.from('chest', R['ua1' + s])), fw = reach.dot(f), up = reach.y; const clav = cq.clone().multiply(E(0, -g * smooth(0.15, 0.55, fw) * 0.16, g * smooth(-0.25, 0.3, up) * 0.22));
      this.put('clav' + s, this.from('chest', R['clav' + s]), clav); const sh = this.from('clav' + s, R['ua1' + s]);
      const pole = r.clone().multiplyScalar(g * (0.25 + p.elbow)).add(V(0, -0.75, 0)).addScaledVector(f, -0.8 + p.elbow * 0.5), A = this.ik(sh, T, K.arm.l1, K.arm.l2, pole);
      const d1 = A.mid.clone().sub(sh).normalize(), d2 = A.end.clone().sub(A.mid).normalize(), qa = turn(K.arm.a, d1, A.pole), qb = turn(K.arm.b, d2, A.pole);
      this.put('ua1' + s, sh, qa); this.put('ua2' + s, this.from('ua1' + s, R['ua2' + s]), qa);
      // palma: direcția degetelor și normala, dacă poza le dă; altfel continuă antebrațul, cu palma spre coapsă
      const own = p['dir' + s], w = own ? Math.min(1, own.length()) : 0, nat = d2.clone().multiplyScalar(0.8).add(V(0, -0.25, 0)), dir = nat.multiplyScalar(1 - w); if (own) dir.add(own);
      const pn = r.clone().multiplyScalar(-g).addScaledVector(f, -0.35).multiplyScalar(1 - w); if (own) pn.add(p['palm' + s]);
      const qh = turn(K.hand, dir, pn), rel = qb.clone().invert().multiply(qh), a = V(rel.x, rel.y, rel.z).dot(K.fore); let tw = 2 * Math.atan2(a, rel.w); if (tw > PI) tw -= 2 * PI; if (tw < -PI) tw += 2 * PI;
      const roll = (k) => qb.clone().multiply(Q().setFromAxisAngle(K.fore, tw * k));
      this.put('fa1' + s, A.mid, roll(0.22)); this.put('fa2' + s, A.mid.clone().addScaledVector(d2, K.fa2), roll(0.68)); this.put('hand' + s, A.end, qh);
      const grip = p['grip' + s] ?? p.grip ?? 0;
      for (let k = 1; k <= 5; k++) {
        let par = 'hand' + s, q = qh.clone(); const c = k === 1 ? [0.2 + grip * 0.18, 0.16 + grip * 0.32, 0.12 + grip * 0.4] : [0.16 + grip * 0.62 + (k - 2) * 0.05, 0.2 + grip * 1.0, 0.12 + grip * 0.62];
        for (let j = 1; j <= 3; j++) { const n = `f${k}${j}${s}`; q = q.clone().multiply(Q().setFromAxisAngle(k === 1 ? K.thumb : K.axis, c[j - 1])); this.put(n, this.from(par, R[n]), q); par = n; }
      }
      // piciorul
      const hp = this.from('hips', R['thigh' + s]), L = this.ik(hp, p['foot' + s], K.leg.l1, K.leg.l2, f.clone().addScaledVector(r, g * (0.1 + (p.knees || 0))).add(V(0, 0.25, 0)));
      this.put('thigh' + s, hp, turn(K.leg.a, L.mid.clone().sub(hp), L.pole)); this.put('shin' + s, L.mid, turn(K.leg.b, L.end.clone().sub(L.mid), L.pole));
      const toe = p['toe' + s], fq = Y.clone().multiply(E(toe, g * 0.06, 0)); this.put('foot' + s, L.end, fq); this.put('toe' + s, this.from('foot' + s, R['toe' + s]), fq.clone().multiply(E(-Math.max(0, p['bend' + s] || 0), 0, 0)));
    });
  }

  static stand(t = 0) {
    // greutatea trece încet de pe un picior pe altul, privirea se plimbă
    const b = Math.sin(t * 1.6) * 0.004, q = Math.sin(t * 0.42), sway = q * (1.4 - 0.4 * q * q) * 0.024, l = Math.sin(t * 0.31) * Math.sin(t * 0.73);
    return { yaw: 0, hip: V(0.012 + sway, 1.004 + b, 0), lean: 0.015 + b, look: 0.03, lookYaw: l * 0.45, tilt: -sway * 1.1, twist: l * 0.09, hipYaw: 0, hipRoll: sway * 1.9, sit: 0.35, knees: 0, handL: V(0.285, 0.935 + b, 0.045), handR: V(-0.275, 0.935 + b, 0.03), dirL: V(0, 0, 0), dirR: V(0, 0, 0), palmL: V(0, 0, 0), palmR: V(0, 0, 0), footL: V(0.125, 0.09, 0.05), footR: V(-0.115, 0.09, -0.03), toeL: 0, toeR: 0, bendL: 0, bendR: 0, elbow: 0.1, grip: 0.12 };
  }

  /** Gesturi când stă pe loc: își freacă mâinile (noaptea, la frig) sau le pune în șold. */
  idle(p, dt, t, cold) {
    const c = t % 13, on = smooth(4, 4.7, c) - smooth(8.4, 9.2, c); this.fidget = (this.fidget || 0) + ((this.move < 0.08 ? on : 0) - (this.fidget || 0)) * Math.min(1, dt * 7); const k = this.fidget; if (k < 0.004) return p;
    const r = Math.sin(t * 13) * 0.035, q = { ...p, elbow: 0.45, grip: 0.1 };
    if (cold) Object.assign(q, { handL: V(0.035, 1.2 + r, 0.3), handR: V(-0.035, 1.2 - r, 0.3), dirL: V(-0.35, 0.7, 0.5), dirR: V(0.35, 0.7, 0.5), palmL: V(-1, 0, 0), palmR: V(1, 0, 0), look: 0.16, lean: 0.05 });
    else Object.assign(q, { handL: V(0.2, 1.06, 0.03), handR: V(-0.2, 1.06, 0.03), dirL: V(-0.7, -0.3, 0.5), dirR: V(0.7, -0.3, 0.5), palmL: V(-0.6, 0, -0.5), palmR: V(0.6, 0, -0.5), elbow: 1.3, twist: Math.sin(t * 0.9) * 0.08 });
    return lerpPose(p, q, k);
  }

  walk(dt, speed, t, turn = 0, cold = false) {
    // corpul se apleacă în față la plecare, pe spate la oprire și spre interior când se întoarce din mers
    const acc = (speed - (this.v0 ?? speed)) / Math.max(dt, 1e-3); this.v0 = speed; this.acc = (this.acc || 0) + (Math.max(-6, Math.min(6, acc)) - (this.acc || 0)) * Math.min(1, dt * 7); this.bank = (this.bank || 0) + (Math.max(-3, Math.min(3, turn)) * Math.min(1, speed / 3) - (this.bank || 0)) * Math.min(1, dt * 6);
    this.move += (Math.min(1, speed / 1.1) - this.move) * Math.min(1, dt * 6);
    const run = smooth(2.3, 4, speed), amp = lerp(lerp(0.72, 1.06, smooth(0.6, 2.2, speed)), 1, run), cycle = lerp(1.42 * amp, 2.75, run); this.phase += dt * speed / cycle * 2 * PI;
    const u = this.phase / (2 * PI), G = (k, x) => lerp(cyc(GAIT.walk[k], x), cyc(GAIT.run[k], x), run) * RAD, base = Human.stand(t), w = { ...base }, L1 = this.R.L.leg.l1, L2 = this.R.L.leg.l2, H = [];
    // cinematică directă pentru picioare; bazinul coboară cât să atingă solul talpa cea mai joasă
    SIDES.forEach((s, i) => {
      const x = u + i * 0.5, h = G('hip', x) * amp, k = G('knee', x), an = G('ankle', x), sh = h - k, z = Math.sin(h) * L1 + Math.sin(sh) * L2, y = -Math.cos(h) * L1 - Math.cos(sh) * L2, pitch = -(sh + an) + run * 0.02;
      const heel = y - 0.09 * Math.cos(pitch) + 0.055 * Math.sin(pitch), ball = y - 0.09 * Math.cos(pitch) - 0.15 * Math.sin(pitch); H.push({ y, z, pitch, low: Math.min(heel, ball) });
    });
    const fly = run * 0.045 * Math.max(0, Math.sin(this.phase * 2 + 2.4)), hipY = -Math.min(H[0].low, H[1].low) + fly, c = Math.cos(this.phase), s2 = Math.sin(this.phase);
    this.hipS = this.hipS === undefined || this.move < 0.2 ? hipY : this.hipS + (hipY - this.hipS) * Math.min(1, dt * 22);
    w.hip = V(-s2 * -0.016 * (1 - run * 0.5), this.hipS + 0.04, 0); w.lean = lerp(0.045, 0.17, run); w.look = 0.02 - run * 0.05; w.lookYaw = 0; w.hipYaw = -c * 0.09; w.twist = c * lerp(0.1, 0.17, run); w.hipRoll = s2 * 0.045; w.tilt = -s2 * 0.022; w.sit = 0.5; w.grip = lerp(0.18, 0.75, run); w.elbow = lerp(0.05, 0.3, run);
    SIDES.forEach((s, i) => {
      const g = i ? -1 : 1, h = H[i], x = u + i * 0.5; w['foot' + s] = V(g * lerp(0.085, 0.06, run), this.hipS + h.y, h.z); w['toe' + s] = h.pitch; w['bend' + s] = Math.max(0, h.pitch) * smooth(0.02, 0.3, h.pitch) * 0.8;
      const sw = G('arm', x) * amp, el = G('elbow', x), A = this.R.L.arm, sy = this.hipS + 0.468, up = V(g * 0.225, sy - Math.cos(sw) * A.l1, Math.sin(sw) * A.l1 + 0.02);
      w['hand' + s] = V(up.x + g * lerp(0.035, -0.09, run), up.y - Math.cos(sw + el) * A.l2, up.z + Math.sin(sw + el) * A.l2 + w.lean * 0.4);
    });
    w.lean += this.acc * 0.022; w.look -= this.acc * 0.012; w.tilt -= this.bank * 0.055; w.hip.x += this.bank * 0.03; w.lookYaw += this.bank * 0.16; w.twist += this.bank * 0.05;
    this.apply(lerpPose(this.idle(base, dt, t, cold), w, this.move));
  }

  /** Poza de condus, în spațiul caroseriei. */
  /** `hand`: cât de aproape e mâna de frâna de mână; `pull`: cât e trasă maneta. */
  static drive({ wheel = 0, hands = null, throttle = 0, brake = 0, clutch = 0, shift = 0, hand = 0, pull = hand, side = 0, car = CARS.m3 }) {
    const C = car, O = C.cabin, at = (x, y, z) => V(x + O.x, y + O.y, z + O.z), CB = CABINS[C.id], R = CB?.rim || 0.182, ct = Math.cos(C.wheelTilt), st = Math.sin(C.wheelTilt), ahead = V(0, -st, ct);
    // mâinile urmează volanul până la ~70°, apoi îl lasă să alunece printre degete (ca la contravirare)
    const w = Math.max(-1.2, Math.min(1.2, wheel)), hold = (a, g) => {
      const o = V(Math.cos(a), Math.sin(a) * ct, Math.sin(a) * st), rim = C.wheelPos.clone().addScaledVector(o, R), tan = V(-Math.sin(a), Math.cos(a) * ct, Math.cos(a) * st).multiplyScalar(g);
      const dir = ahead.clone().multiplyScalar(0.8).addScaledVector(o, 0.32).addScaledVector(tan, 0.42).normalize(), palm = o.clone().multiplyScalar(-0.78).addScaledVector(ahead, 0.36); palm.addScaledVector(dir, -palm.dot(dir)).normalize();
      return { at: rim.addScaledVector(dir, -0.088).addScaledVector(palm, -0.036), dir, palm };
    };
    const L = hands ? hold(hands.L.a, 1) : hold(0.22 + w, 1), Rr = hands ? hold(hands.R.a, -1) : hold(PI - 0.22 + w, -1);
    // mâna care se mută se desprinde spre șofer, cu degetele deschise
    if (hands) for (const [p, h] of [[L, hands.L], [Rr, hands.R]]) p.at.addScaledVector(ahead, -0.075 * h.lift).addScaledVector(p.palm, -0.03 * h.lift);
    const k = smooth(0, 1, shift), h = shift < 0.5 ? smooth(0, 1, hand) : 0;
    const on = (p, at, dir, palm, q) => { p.at.lerp(at, q); p.dir.lerp(dir, q).normalize(); p.palm.lerp(palm, q); p.at.y += Math.sin(q * PI) * 0.05; };
    if (k) on(Rr, CB ? V(CB.lever[0] + 0.03, CB.lever[1] + 0.26, CB.lever[2] - 0.07) : at(0.03, 0.72, 0.03), V(-0.12, -0.42, 0.9), V(0, -0.9, -0.42), k); 
    if (h) { // pumnul strânge mânerul din dreapta și merge odată cu maneta
      const B = C.brake, t = B.lie - pull * B.pull, dir = V(0.3, 0.12 - Math.sin(t), Math.cos(t)).normalize(), palm = V(0.95, 0, -0.3); palm.addScaledVector(dir, -palm.dot(dir)).normalize();
      on(Rr, at(B.at.x, B.at.y + Math.cos(t) * BRAKE_GRIP, B.at.z + Math.sin(t) * BRAKE_GRIP).addScaledVector(dir, -0.088).addScaledVector(palm, -0.036), dir, palm, h);
    }
    return {
      yaw: 0, hip: V(C.seat.x, C.seat.y + 0.05, C.seat.z - 0.03), lean: -0.3, sit: 1.25, look: 0.04, lookYaw: 0, tilt: side, twist: hands ? Math.max(-0.09, Math.min(0.09, wheel * 0.03)) : 0, hipYaw: 0, hipRoll: 0, knees: 0.12, handL: L.at, handR: Rr.at, dirL: L.dir, dirR: Rr.dir, palmL: L.palm, palmR: Rr.palm, elbow: 0.35, grip: 1, gripL: hands ? 1 - 0.75 * hands.L.lift : 1, gripR: hands ? 1 - 0.75 * hands.R.lift : 1,
      footL: at(0.47, 0.35, 0.56 + clutch * 0.06), footR: at(lerp(0.25, 0.34, brake > throttle ? 1 : 0), 0.35, 0.56 + Math.max(throttle, brake) * 0.05), toeL: -0.75 + clutch * 0.2, toeR: -0.75 + Math.max(throttle, brake) * 0.3, bendL: 0, bendR: 0,
    };
  }
}
