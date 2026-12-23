// Habitaclurile desenate din cod după fotografii de presă ale mașinilor adevărate: BMW E30 M3, E36, E46, Audi A4 B6, VW Passat B6, Golf 5 GTI, Alfa Romeo 159 și Nissan Skyline R34.
// Fiecare are bordul, consola, ceasurile, volanul și ușile ei; scaunul e o piesă comună (assets/seat/seat.bin), cu alte materiale la fiecare.
// Axele sunt ale habitaclului: +X stânga (șoferul), +Y sus, +Z înainte; volanul stă la (0,36, 0,86, 0,1).
import * as THREE from 'three';
import { bmwKnob, golfKnob, panelAt } from './cabin.js';
import { box, canvasTex, cyl } from './car.js';
import { Kit, lerp, smooth } from './geo.js';
import { pad, r34Screen, rear, skin, vent } from './r34.js';
import { grain } from './street.js';

const PI = Math.PI, V2 = (p) => new THREE.Vector2(...p);

/* ---------- panou cu butoane: aceeași așezare dă și formele, și scrisul luminat ---------- */
class Board {
  constructor(k, c, rx = 0, ry = 0) { this.k = k; this.P = panelAt(c, rx, ry); this.ink = []; }
  add(m, g, x, y, z = 0) { this.k?.add(m, g, this.P.put(x, y, z)); return this; }
  text(t, x, y, s, c) { if (t) this.ink.push([t, x, y, s, c]); return this; }
  key(x, y, w, h, t, s = 0.0055, c, m = 'gloss') { return this.add(m, box(w, h, 0.008, 0.0018), x, y, -0.004).text(t, x, y, s, c); }
  /** Rând de taste: n taste de lățime w, cu pasul p, de la stânga șoferului spre dreapta. */
  row(x, y, n, p, w, h, t = [], s, c) { for (let i = 0; i < n; i++) this.key(x + ((n - 1) / 2 - i) * p, y, w, h, t[i], s, c); return this; }
  win(x, y, w, h, m = 'gloss') { return this.add(m, box(w, h, 0.005, 0.002), x, y, -0.0025); }
  knob(x, y, r, { ring, h = 0.018, m = 'piano', mark = true } = {}) {
    if (!this.k) return this; if (ring) this.k.add(ring, cyl(r + 0.0025, 0.005, 36), this.P.knob(x, y, -0.0025)); this.k.add(m, cyl(r, h, 32, r * 0.93), this.P.knob(x, y, -h / 2)); if (mark) this.k.add('cage', box(0.0018, r * 0.6, 0.002, 0.0006, 1), this.P.put(x, y + r * 0.58, -h - 0.0002)); return this;
  }
  /** Gură de aer dreptunghiulară cu n lamele și o clapetă. */
  vent(x, y, w, h, n = 5, m = 'piano') {
    this.add(m, box(w, h, 0.012, 0.005, 3), x, y).add('dark', box(w - 0.012, h - 0.012, 0.004, 0.001, 1), x, y, -0.0055); if (!this.k) return this;
    for (let i = 0; i < n; i++) { const q = this.P.put(x, y + (i - (n - 1) / 2) * (h - 0.014) / n, -0.0075); q.rot = [q.rot[0] - 0.4, q.rot[1], q.rot[2]]; this.k.add('rubber', box(w - 0.014, 0.0032, 0.013, 0.001, 1), q); }
    return this.add('gloss', box(0.022, 0.008, 0.008, 0.002), x, y, -0.013);
  }
  /** Gură de aer cu contur rotunjit: edge(y) dă marginile din stânga și din dreapta la fiecare înălțime. */
  slats(edge, y0, y1, n, m = 'piano') {
    if (!this.k) return this; const N = 24, L = [], R = []; for (let i = 0; i <= N; i++) { const y = lerp(y0, y1, i / N), [a, b] = edge(y); L.push([a, y]); R.unshift([b, y]); }
    const s = new THREE.Shape([...L, ...R].map(V2)), g = new THREE.ShapeGeometry(s); g.rotateY(PI); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i)); } g.index.array.reverse(); g.computeVertexNormals(); this.add('dark', g, 0, 0, -0.001);
    const rim = [...L, ...R], c = new THREE.CatmullRomCurve3(rim.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'catmullrom', 0.1); this.add(m, new THREE.TubeGeometry(c, 90, 0.0035, 8, true), 0, 0, -0.003);
    for (let i = 0; i < n; i++) { const y = lerp(y0, y1, (i + 0.5) / n), [a, b] = edge(y); if (Math.abs(a - b) < 0.02) continue; const q = this.P.put((a + b) / 2, y, -0.004); q.rot = [q.rot[0] - 0.4, q.rot[1], q.rot[2]]; this.k.add('rubber', box(Math.abs(a - b), 0.0036, 0.014, 0.001, 1), q); } return this;
  }
  /** Scrisul, pe un plan care se adună la lumină. */
  glow(c0, w = 0.32, h = 0.36, R = 1900) {
    const t = canvasTex(Math.round(w * R), Math.round(h * R), (g, W, H) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [s, x, y, z, c] of this.ink) { g.fillStyle = c || c0; g.font = `bold ${z * R}px Arial`; if (typeof s === 'function') s(g, W / 2 - x * R, H / 2 - y * R, R); else g.fillText(s, W / 2 - x * R, H / 2 - y * R); } });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(...this.P.f(0, 0, -0.0092)); m.rotation.set(...this.P.rot); m.rotateY(PI); m.renderOrder = 2; return m;
  }
}

/* ---------- forme comune ---------- */
/** Bordul: secțiunea pasagerului trece lin în cea a șoferului, după b(x) între 0 și 1. Secțiunile sunt liste de [z, y] cu același număr de puncte; pe `hard` rămân muchii. */
function sweep(k, m, x0, x1, b, P0, P1, nu = 110, per = 3) {
  const n = P0.length - 1; k.add(m, skin(nu, n * per, (u, v) => { const x = lerp(x0, x1, u), q = b(x), t = v * n, i = Math.min(n - 1, Math.floor(t)), f = t - i, at = (P, j) => lerp(P[i][j], P[i + 1][j], f), arch = q[1] ?? 0; return [x, lerp(at(P0, 1), at(P1, 1), q[0]) - q[0] * arch * smooth(0.93, 0.99, at(P1, 1)), lerp(at(P0, 0), at(P1, 0), q[0])]; }));
}
const far = (spec, y = 0.92) => Math.max(0.8, spec.ws.z(y + spec.cabin.y, 0) - spec.cabin.z - 0.03);
/** Placă groasă cu muchii rotunjite, din contur în planul panoului. */
const slab = (pts, d, r = 0.004) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(V2)), { depth: d, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 3, curveSegments: 12 }); return g; };
/** Contur neted trecut prin puncte, oglindit față de axa verticală. */
const mirrored = (half, n = 90) => { const c = new THREE.CatmullRomCurve3([...half, ...half.slice().reverse().filter(([x]) => Math.abs(x) > 1e-6).map(([x, y]) => [-x, y])].map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal'); return c.getSpacedPoints(n).slice(0, -1).map((p) => [p.x, p.y]); };
const seats = (k, seat) => { for (const s of [1, -1]) for (const [m, g] of seat) { const q = g.clone(); if (s < 0) { q.scale(-1, 1, 1); const x = q.index.array; for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]]; } k.add(m, q, { at: [s * 0.36, -0.015, 0.1] }); } for (const s of [1, -1]) { k.add('piano', box(0.03, 0.09, 0.022, 0.006), { at: [s * 0.1, 0.43, -0.3], rot: [-0.2, 0, 0] }); k.add('red', box(0.022, 0.012, 0.01, 0.002), { at: [s * 0.1, 0.478, -0.308], rot: [-0.2, 0, 0] }); k.add('soft2', box(0.42, 0.1, 0.42, 0.02), { at: [s * 0.36, 0.285, -0.1] }); } };
function boot(k, w, m, at = [0, 0.452, 0.1], h = 0.006) { k.add(m, box(w, h, w * 1.1, 0.0028), { at }); k.add('leather', pad(w - 0.02, w * 1.1 - 0.02, 0.03, { crown: 0.02, r: 0.6 }), { at: [at[0], at[1] + h / 2, at[2]], rot: [-PI / 2, 0, 0] }); }
/** Podeaua, coloana, pedalele, centurile, parasolarele: la fel la toate. */
function common(k, spec, { alu = false } = {}) {
  const { look = {} } = spec, top = spec.ws.y[1] - spec.cabin.y, zt = spec.ws.z(spec.ws.y[1], 0) - spec.cabin.z, post = look.post ?? -0.585;
  k.add('carpet', box(1.4, 0.03, 2.1, 0.01), { at: [0, 0.235, -0.15] }); k.add('carpet', box(1.4, 0.5, 0.03, 0.01), { at: [0, 0.48, 0.88], rot: [0.25, 0, 0] }); k.add('dark', box(1.4, 0.24, 0.02, 0.005), { at: [0, 0.72, 0.9] }); k.add('soft2', box(0.03, 0.09, 1.6, 0.01), { at: [0.69, 0.27, 0.05], both: true }); k.add('carpet', box(0.24, 0.17, 1.5, 0.06, 3), { at: [0, 0.31, -0.15] });
  k.add('piano', box(0.1, 0.095, 0.22, 0.035, 4), { at: [0.36, 0.805, 0.215], rot: [spec.wheelTilt, 0, 0] }); for (const s of [1, -1]) { k.add('piano', cyl(0.0065, 0.15, 10), { at: [0.36 + s * 0.105, 0.86, 0.175], rot: [0, 0, s * 1.38] }); k.add('piano', cyl(0.011, 0.035, 14), { at: [0.36 + s * 0.17, 0.872, 0.175], rot: [0, 0, s * 1.38] }); } k.add('steel', cyl(0.014, 0.01, 16), { at: [0.3, 0.8, 0.2], rot: [0, 0, 1.2] });
  for (const [x, w, h, y] of [[0.24, 0.05, 0.17, 0.36], [0.35, 0.065, 0.06, 0.4], [0.46, 0.065, 0.06, 0.4], [0.58, 0.07, 0.17, 0.34]]) { k.add(alu ? 'alu' : 'rubber', box(w, h, 0.012, 0.004), { at: [x, y, 0.68], rot: [0.55, 0, 0] }); for (let i = 0; i < 3; i++) k.add(alu ? 'rubber' : 'dark', box(w * 0.8, 0.006, 0.004, 0.001, 1), { at: [x, y + (i - 1) * h * 0.24, 0.6725 + (i - 1) * h * 0.147], rot: [0.55, 0, 0] }); if (x < 0.5) k.add('dark', box(0.014, 0.24, 0.014, 0.004), { at: [x, 0.5, 0.74], rot: [0.25, 0, 0] }); }
  k.add('dark', box(0.004, 0.62, 0.046, 0.001, 1), { at: [0.674, 0.72, post], both: true }); k.add('piano', box(0.016, 0.06, 0.05, 0.006), { at: [0.668, 1.05, post], both: true }); k.add('soft2', box(0.02, 0.62, 0.42, 0.008), { at: [0.725, 0.56, 0.82], both: true });
  k.add('headliner', box(0.36, 0.14, 0.014, 0.006), { at: [0.33, top - 0.004 + (look.visor || 0), zt - 0.13], rot: [1.5, 0, 0], both: true }); k.add('piano', box(0.13, 0.02, 0.09, 0.008), { at: [0, top, zt - 0.13] });
}
/** Panourile laterale din spate, la mașinile fără bare de protecție. */
function sides(k, spec) {
  const { look = { sill: 0.72, doors: 2, card: 'grey' } } = spec, rz = look.rear ?? 0, b = spec.door[1] - spec.cabin.z - 0.03, e = -1.32 + rz, L = b - e, m = (b + e) / 2;
  k.add('soft2', skin(8, 12, (u, v) => { const t = lerp(0.3, 0.93, v), y = t > 0.6 ? 0.6 + (t - 0.6) * look.sill : t; return [0.735 - 0.02 * smooth(0.5, 0.62, t) * (1 - smooth(0.7, 0.86, t)) + 0.04 * smooth(0.9, 0.93, t), y, lerp(e, b, u)]; }), { both: true });
  k.add(look.card || 'dark2', pad(L * 0.7, 0.16, 0.03, { crown: 0.006, r: 0.12 }), { at: [0.705, 0.74, m], rot: [0, -PI / 2, 0], both: true }); k.add('soft', box(0.06, 0.05, L * 0.6, 0.022, 4), { at: [0.695, 0.63, m], both: true }); if (look.doors === 4) k.add('chrome', box(0.012, 0.022, 0.09, 0.006), { at: [0.695, 0.79, b - 0.16], both: true });
}
/** Fața ușii: panou cu adâncitură, cotieră curbată, mânere și difuzor. `pull`: cum e mânerul de tras. */
function doorCard(k, spec, { insert = 'dark2', strip = 0, pull = 'soft', open = 'chrome', keys = 3 } = {}) {
  const dz = spec.cabin.z, a = spec.door[0], b = spec.door[1], m = (a + b) / 2, L = a - b - 0.05, z = (u) => lerp(b + 0.02, a - 0.02, u);
  k.add('soft', skin(36, 24, (u, v) => { const y = lerp(0.3, 0.975, v), arm = 0.045 * Math.exp(-(((y - lerp(0.665, 0.735, smooth(0.45, 1, u))) / 0.03) ** 2)) * smooth(0.04, 0.16, u) * (1 - smooth(0.86, 0.98, u)); return [0.735 + 0.045 * smooth(0.945, 0.975, y) - 0.024 * smooth(0.8, 0.93, y) - 0.02 * smooth(0.5, 0.64, y) * (1 - smooth(0.66, 0.72, y)) - arm, y, z(u)]; }));
  const card = pad(L * 0.8, 0.115, 0.024, { crown: 0.004, r: 0.12 }), uv = card.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L * 1.6, uv.getY(i) * 0.23); // aceeași desime a stofei ca pe scaun
  k.add(insert, card, { at: [0.722, 0.79, m - 0.03], rot: [0, -PI / 2, 0.05] });
  if (strip) k.add('decor', box(0.01, strip, L * 0.9, 0.004, 3), { at: [0.7, 0.868, m] });
  { const c = new THREE.CatmullRomCurve3([[0.69, 0.83, m + 0.36], [0.672, 0.76, m + 0.27], [0.667, 0.7, m + 0.13], [0.668, 0.682, m - 0.06], [0.675, 0.676, m - 0.24]].map((p) => new THREE.Vector3(...p))); k.add(pull, new THREE.TubeGeometry(c, 40, 0.0095, 12), {}); for (const t of [0, 1]) k.add(pull, new THREE.SphereGeometry(0.0095, 12, 8), { at: c.getPoint(t).toArray() }); }
  k.add('dark', pad(0.13, 0.05, 0.012, { r: 0.4 }), { at: [0.708, 0.845, m + 0.25], rot: [0, -PI / 2, 0] }); k.add(open, box(0.01, 0.018, 0.085, 0.007, 3), { at: [0.7, 0.847, m + 0.25] });
  for (let i = 0; i < keys; i++) k.add('gloss', box(0.02, 0.01, 0.024, 0.003), { at: [0.69, 0.706 + i * 0.002, m + 0.0 + i * 0.034] });
  k.add('soft2', box(0.05, 0.13, 0.55, 0.022), { at: [0.703, 0.4, m - 0.05] }); k.add('piano', cyl(0.085, 0.012, 32), { at: [0.708, 0.48, m + 0.42 - Math.max(0, 0.42 + 0.09 - (a - m))], rot: [0, 0, PI / 2] });
}

/* ---------- ceasurile ---------- */
const A0 = PI * 0.78, A1 = PI * 2.22, S0 = PI * 1.1, S1 = PI * 1.9;
/** Placa ceasurilor după fotografie; `night` desenează doar ce luminează. */
function plate(C, o, night) {
  const W = 1024, H = C.h, ink = night ? C.glow : C.ink || '#f3f1ea', D = C.at;
  return canvasTex(W, H, (g) => {
    g.save(); C.shape(g, W, H); g.clip(); if (night) g.fillStyle = '#000'; else { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, C.bg[0]); q.addColorStop(1, C.bg[1]); g.fillStyle = q; } g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
    const txt = (t, x, y, s, c = ink, f = 'bold') => { g.fillStyle = c; g.font = `${f} ${s}px Arial`; g.fillText(t, x, y); }, disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const ticks = ([x, y, r], a0, a1, n, big, label, red = n + 1, size = r * 0.18) => { for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), M = i % big === 0, c = Math.cos(a), s = Math.sin(a), R = r - 5, l = M ? R * 0.14 : R * 0.08; g.strokeStyle = i >= red ? '#ff3420' : ink; g.lineWidth = M ? 5.5 : 2.6; g.beginPath(); g.moveTo(x + c * R, y + s * R); g.lineTo(x + c * (R - l), y + s * (R - l)); g.stroke(); const t = M && label(i / big); if (t !== false && t !== undefined) txt(t, x + c * R * 0.71, y + s * R * 0.71, size); } };
    if (!night) for (const [n, [x, y, r]] of Object.entries(D)) { if (C.ring && !(C.inset && r < 60)) { const q = g.createLinearGradient(x, y - r - 12, x, y + r + 12); q.addColorStop(0, '#f0f2f4'); q.addColorStop(0.5, C.ring); q.addColorStop(1, '#5b5e62'); disc(x, y, r + (r > 100 ? 9 : 6), q); disc(x, y, r + 3, '#1b1c1e'); } disc(x, y, r, C.face || '#0a0b0c'); }
    const kn = o.kmh / o.step, [sx, sy, sr] = D.speed, [rx, ry, rr] = D.rpm;
    ticks(D.speed, A0, A1, kn * 2, 2, (i) => i && !(kn > 13 && i % 2) ? String(i * o.step) : false, 999, sr * 0.145); txt('km/h', sx, sy - sr * 0.36, 17);
    ticks(D.rpm, A0, A1, o.rpm * 4, 4, String, 999, rr * 0.19); txt('1/min', rx, ry - rr * 0.38, 15); txt('x1000', rx, ry - rr * 0.26, 15);
    g.strokeStyle = '#e8351c'; g.lineWidth = 13; g.beginPath(); g.arc(rx, ry, rr - 12, lerp(A0, A1, o.red / o.rpm), A1); g.stroke(); // zona roșie
    if (D.fuel[2]) { ticks(D.fuel, S0, S1, 4, 2, () => false); ticks(D.temp, S0, S1, 4, 2, () => false); { const [x, y, r] = D.fuel; disc(x - r * 0.72, y - r * 0.02, r * 0.07, '#ff3420'); txt('⛽', x, y - r * 0.32, r * 0.36, ink, ''); (C.fuel || ['0', '', '60']).forEach((t, i) => txt(t, x + (i - 1) * r * 0.62, y + (i === 1 ? -r * 0.62 : r * 0.26), r * 0.25)); } { const [x, y, r] = D.temp; g.lineWidth = r * 0.12; for (const [a, b, c] of [[S0, S0 + 0.35, '#3f8fe0'], [S1 - 0.35, S1, '#ff3420']]) { g.strokeStyle = c; g.beginPath(); g.arc(x, y, r * 0.86, a, b); g.stroke(); } txt('°C', x, y - r * 0.32, r * 0.3); } }
    if (C.oil) { const [x, y, r] = [rx, ry, rr]; if (!night) { g.fillStyle = '#121314'; g.beginPath(); g.arc(x, y, r - 1, PI * 0.31, PI * 0.69); g.fill(); } for (let i = 0; i <= 8; i++) { const a = lerp(PI * 0.68, PI * 0.32, i / 8), l = i % 4 ? 8 : 15; g.strokeStyle = ink; g.lineWidth = i % 4 ? 2 : 4; g.beginPath(); g.moveTo(x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6)); g.lineTo(x + Math.cos(a) * (r - 6 - l), y + Math.sin(a) * (r - 6 - l)); g.stroke(); } ['50', '100', '150'].forEach((t, i) => txt(t, x + (i - 1) * r * 0.44, y + r * (i === 1 ? 0.7 : 0.62), r * 0.105)); if (!night) { g.strokeStyle = '#ff3a1c'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - r * 0.1, y + r * 0.86); g.lineTo(x - r * 0.03, y + r * 0.5); g.stroke(); } }
    C.more(g, { txt, ink, night, disc }); g.restore();
  });
}
const M_STRIPE = (g, x, y, w, h) => { ['#3f8fd8', '#1b2c66', '#d8261c'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(x + i * w * 0.17 + w * 0.1, y); g.lineTo(x + (i + 0.8) * w * 0.17 + w * 0.1, y); g.lineTo(x + (i + 0.8) * w * 0.17, y + h); g.lineTo(x + i * w * 0.17, y + h); g.fill(); }); g.fillStyle = '#e8eaec'; g.font = `italic 900 ${h * 1.15}px Arial`; g.fillText('M', x + w * 0.78, y + h * 0.55); };
const strip = (g, x, y, w, h, n, night, signs) => { if (!night) { g.fillStyle = '#17181a'; g.strokeStyle = '#08090a'; g.lineWidth = 3; g.beginPath(); g.roundRect(x, y, w, h, 7); g.fill(); g.stroke(); } g.font = `${h * 0.62}px Arial`; signs.forEach((s, i) => { g.fillStyle = night ? 'rgba(90,40,16,.5)' : '#55524c'; g.fillText(s, x + w * (i + 0.5) / signs.length, y + h * 0.54); }); };
const SIGNS = ['⛭', '(!)', 'ABS', '⊖', 'CHECK', '🜂', '(P)', '⌁'], round = (r0, r1) => (g, W, H) => { g.beginPath(); g.moveTo(r1, H); g.quadraticCurveTo(0, H, 0, H - r1); g.quadraticCurveTo(4, r0 * 0.55, r0, 26); g.quadraticCurveTo(W / 2, -26, W - r0, 26); g.quadraticCurveTo(W - 4, r0 * 0.55, W, H - r1); g.quadraticCurveTo(W, H, W - r1, H); g.closePath(); };
const PLATES = {
  m3: { h: 366, w: 0.345, y: 0.924, bg: ['#2a2724', '#1b1917'], face: '#0c0c0c', glow: '#ff9a52', at: { speed: [350, 158, 136], rpm: [664, 158, 136], fuel: [122, 226, 68], temp: [896, 226, 68] }, oil: true, fuel: ['0', '', '1'], shape(g, W, H) { g.beginPath(); g.moveTo(8, H); g.lineTo(8, 236); g.quadraticCurveTo(12, 150, 78, 108); g.lineTo(210, 14); g.quadraticCurveTo(230, 2, 262, 2); g.lineTo(W - 262, 2); g.quadraticCurveTo(W - 230, 2, W - 210, 14); g.lineTo(W - 78, 108); g.quadraticCurveTo(W - 12, 150, W - 8, 236); g.lineTo(W - 8, H); g.closePath(); },
    more(g, { txt, night }) { strip(g, 20, 316, 984, 42, 8, night, ['⛭', '(!)', '', '', 'ABS', '⊖', '(P)', '⌁']); M_STRIPE(g, 482, 262, 54, 16); if (!night) { for (const [x, y, t] of [[350, 124, '002577'], [350, 196, '400.8']]) { g.fillStyle = '#000'; g.fillRect(x - 44, y - 12, 88, 24); txt(t, x, y + 1, 20, '#e8e4d8', '600'); } txt('VDO', 350, 222, 12); } } },
  e36: { h: 392, w: 0.35, y: 0.92, bg: ['#4a4c50', '#2c2e31'], face: '#0d1013', glow: '#ff8a3a', at: { speed: [351, 190, 148], rpm: [673, 190, 148], fuel: [104, 246, 82], temp: [920, 246, 82] }, oil: true, fuel: ['0', '30', '60'], shape: round(250, 70),
    more(g, { txt, night }) { strip(g, 66, 338, 892, 40, 8, night, SIGNS); if (!night) { g.fillStyle = '#08090b'; g.fillRect(272, 268, 158, 52); } txt('148213', 351, 282, 22, night ? '#ff8a3a' : '#c8b8a0'); txt('213.4', 351, 306, 18, night ? '#ff8a3a' : '#c8b8a0'); if (!night) { g.fillStyle = '#15171a'; g.fillRect(450, 12, 124, 36); } } },
  e46: { h: 400, w: 0.352, y: 0.92, bg: ['#1d1e20', '#101113'], ring: '#a4a8ad', face: '#0a0b0d', glow: '#ff8336', at: { speed: [346, 198, 150], rpm: [678, 198, 150], fuel: [100, 246, 76], temp: [924, 246, 76] }, fuel: ['0', '', '1'], shape: round(260, 80),
    more(g, { txt, night }) { if (!night) { g.fillStyle = '#060708'; g.beginPath(); g.roundRect(420, 336, 184, 52, 8); g.fill(); } txt('148213', 512, 350, 22, '#ff7a2c'); txt('+7.5 °C  22:46', 512, 374, 18, '#ff7a2c'); strip(g, 96, 346, 300, 34, 4, night, SIGNS.slice(0, 4)); strip(g, 628, 346, 300, 34, 4, night, SIGNS.slice(4)); txt('l/100km', 678, 304, 14); } },
  a4: { h: 392, w: 0.355, y: 0.921, bg: ['#141517', '#0b0c0d'], ring: '#c3c7cb', face: '#090a0b', glow: '#ff2a1c', at: { rpm: [316, 192, 144], speed: [708, 192, 144], temp: [104, 256, 80], fuel: [920, 256, 80] }, fuel: ['0', '1/2', '1'], shape: round(240, 90),
    more(g, { txt, night }) { if (!night) { g.fillStyle = '#120405'; g.beginPath(); g.roundRect(466, 66, 92, 236, 6); g.fill(); } [['22:46', 24], ['FM 98.4', 18], ['+7.5°C', 20], ['OK', 26], ['148213', 19], ['213.4', 19]].forEach(([t, s], i) => txt(t, 512, 88 + i * 37, s, '#ff2a1c')); strip(g, 250, 346, 524, 36, 8, night, SIGNS); } },
  passat: { h: 388, w: 0.355, y: 0.92, bg: ['#17181a', '#0c0d0e'], ring: '#c3c7cb', face: '#090a0b', glow: '#dfe9ff', at: { rpm: [262, 196, 162], speed: [762, 196, 162], temp: [262, 288, 48], fuel: [762, 288, 48] }, inset: true, shape: round(200, 90),
    more(g, { txt, night }) { if (!night) { g.fillStyle = '#060708'; g.beginPath(); g.roundRect(442, 70, 140, 210, 8); g.fill(); } [['22:46', 30], ['+7.5 °C', 26], ['8.4 l/100', 23], ['148213', 25], ['213.4', 23]].forEach(([t, s], i) => txt(t, 512, 96 + i * 40, s, '#ff5a3c')); strip(g, 440, 300, 144, 34, 3, night, ['⛭', 'ABS', '(P)']); } },
};
PLATES.a159 = { h: 392, w: 0.355, y: 0.922, bg: ['#101113', '#08090a'], ring: '#b9bdc2', face: '#0b0c0e', glow: '#ff3a24', at: { speed: [266, 196, 168], rpm: [758, 196, 168], fuel: [512, 196, 0], temp: [512, 196, 0] }, shape: round(200, 90),
  more(g, { txt, night }) { if (!night) { g.fillStyle = '#060708'; g.beginPath(); g.roundRect(456, 96, 112, 200, 8); g.fill(); } [['22:46', 28], ['+7.5 °C', 23], ['9.2 l/100', 21], ['128406', 23]].forEach(([t, s], i) => txt(t, 512, 124 + i * 47, s, '#ff4a34')); txt('giri/min', 758, 262, 17); strip(g, 452, 312, 120, 34, 3, night, ['⛭', 'ABS', '(P)']); } };
PLATES.golf5 = { ...PLATES.passat, glow: '#6aa2ff' };
const clusterOf = (id) => { const C = PLATES[id], w = C.w, k = w / 1024, r = (n) => C.at[n][2] * k * 0.86; return { at: [0.357, C.y, 0.327], w, h: C.h * k, needle: { speed: r('speed'), rpm: r('rpm'), fuel: r('fuel'), temp: r('temp') }, pos: (n) => [(C.at[n][0] - 512) * k, (C.h / 2 - C.at[n][1]) * k] }; };

/* ---------- volanele ---------- */
function rim(k, thick, stitch, r = 0.182) { k.add('leather', new THREE.TorusGeometry(r, thick, 16, 72)); if (stitch) k.add('stitch', new THREE.TorusGeometry(r - thick + 0.0006, 0.0011, 6, 72), { at: [0, 0, -0.004] }); }
/** Butucul cu spițe dintr-o bucată, după contur; z negativ e spre șofer. */
const web = (k, m, half, d = 0.012, r = 0.006, z = -0.004) => k.add(m, slab(mirrored(half), d, r), { at: [0, 0, z] });
const roundel = (k, r, z, y = 0) => { k.add('chrome', new THREE.TorusGeometry(r, 0.0016, 8, 40), { at: [0, y, z + 0.001] }); k.add('badge', new THREE.CircleGeometry(r, 36), { at: [0, y, z], rot: [0, PI, 0] }); };

/* ---------- mașinile ---------- */
const E30S = [[-0.03, 0.795, 0.288], 0.05, 0.15], E36S = [[-0.02, 0.81, 0.272], 0.06, 0.3], E46S = [[-0.01, 0.79, 0.282], 0.12, 0.12], A4S = [[0, 0.79, 0.284], 0.12, 0], R34S = [[0, 0.765, 0.286], 0.1, 0.12];
const CARS = {
  m3: {
    paint: { soft: 0x262627, soft2: 0x232426, side: 0x2c2d30, stitch: 0x303236, roof: 0x8b887f },
    // sus gurile de aer, sub ele comutatoarele, radioul cu casetă și calculatorul de bord, jos căldura
    board(k) {
      const B = new Board(k, ...E30S), rd = '#ff4a30'; B.add('piano', box(0.29, 0.262, 0.014, 0.006), 0, -0.006, 0.0075); for (const s of [-1, 1]) B.vent(s * 0.0685, 0.092, 0.13, 0.054, 6); B.add('soft', box(0.292, 0.008, 0.016, 0.003), 0, 0.056, -0.004);
      B.key(0.118, 0.038, 0.034, 0.017, '◀)', 0.008).key(0.078, 0.038, 0.034, 0.017, '△', 0.011, rd).key(0.036, 0.038, 0.034, 0.017, '▥', 0.009).key(-0.006, 0.038, 0.034, 0.017, '');
      B.win(0.052, 0.002, 0.172, 0.046, 'gloss').add('dark', box(0.1, 0.011, 0.002, 0.0008, 1), 0.052, -0.009, -0.0055).add('piano', box(0.066, 0.014, 0.003, 0.001), 0.05, 0.014, -0.005).text('97.4', 0.048, 0.014, 0.01, rd).text('BMW BAVARIA', 0.11, 0.015, 0.0045).text('ELECTRONIC', 0.0, 0.0135, 0.0042).row(0.0, 0.002, 4, 0.0115, 0.0095, 0.0055).row(0.052, -0.0172, 8, 0.02, 0.016, 0.005, ['1', '2', '3', '4', '5', '6', 'FM', 'SC'], 0.004); // radioul
      B.win(-0.091, 0.043, 0.074, 0.018).text('6:55 UHR', -0.091, 0.043, 0.0115, rd); for (let i = 0; i < 4; i++) B.row(-0.091, 0.025 - i * 0.0115, 3, 0.0235, 0.0205, 0.0078, [['VERBR', 'GESCHW', 'LIMIT'], ['REICHW', 'ANKUNFT', 'ZEIT'], ['TEMP', 'DIST', 'STOP'], ['CODE', 'UHR', 'SET/RES']][i], 0.0034); // calculatorul de bord
      B.add('gloss', box(0.276, 0.076, 0.004, 0.003), 0, -0.076, -0.001).knob(0.106, -0.076, 0.0205, { h: 0.02 }).knob(-0.103, -0.076, 0.0205, { h: 0.02 }).text((g, x, y, R) => { g.strokeStyle = '#ff2a1c'; g.lineWidth = 0.004 * R; g.beginPath(); g.arc(x, y, 0.026 * R, PI * 1.25, PI * 2.1); g.stroke(); g.strokeStyle = '#4a9be8'; g.beginPath(); g.arc(x, y, 0.026 * R, PI * 0.85, PI * 1.12); g.stroke(); }, 0.106, -0.076, 0.01).text('TEMP', 0.106, -0.107, 0.0055).text('0', -0.073, -0.076, 0.006).text('4', -0.132, -0.082, 0.006);
      for (let i = 0; i < 3; i++) B.add('dark', box(0.1, 0.0045, 0.003, 0.001, 1), 0.008, -0.054 - i * 0.021, -0.003).add('cage', box(0.004, 0.012, 0.012, 0.0012), [0.03, -0.012, 0.045][i], -0.054 - i * 0.021, -0.008).text(['▲', '◆', '▼'][i], -0.054, -0.054 - i * 0.021, 0.006); return B;
    },
    interior(k, spec) {
      const F = far(spec), b = (x) => [smooth(0.045, 0.15, x) * (1 - smooth(0.57, 0.62, x)), 0.5 * Math.max(0, Math.abs(x - 0.355) - 0.12)];
      sweep(k, 'soft', 0.74, -0.74, b, [[F, 0.68], [F - 0.03, 0.885], [0.6, 0.94], [0.44, 0.95], [0.34, 0.948], [0.316, 0.94], [0.308, 0.925], [0.312, 0.87], [0.318, 0.855], [0.332, 0.835], [0.335, 0.8], [0.34, 0.76], [0.35, 0.72], [0.42, 0.62]], [[F, 0.68], [F - 0.03, 0.885], [0.6, 0.955], [0.44, 0.985], [0.27, 1.008], [0.232, 1.006], [0.224, 0.994], [0.232, 0.98], [0.343, 0.975], [0.345, 0.855], [0.29, 0.848], [0.272, 0.838], [0.276, 0.8], [0.4, 0.66]]);
      for (const s of [1, -1]) { const v = new Board(k, [s * 0.665, 0.893, 0.307], 0.02); v.vent(0, 0, 0.098, 0.05, 6); } k.add('piano', cyl(0.013, 0.02, 24), { at: [0.63, 0.81, 0.318], rot: [PI / 2, 0, 0] });
      k.add('dark', box(0.47, 0.003, 0.004, 0.001, 1), { at: [-0.42, 0.857, 0.309] }); k.add('soft2', box(0.45, 0.13, 0.026, 0.01, 3), { at: [-0.42, 0.765, 0.33], rot: [0.08, 0, 0] }); k.add('gloss', box(0.075, 0.02, 0.01, 0.003), { at: [-0.42, 0.805, 0.313], rot: [0.08, 0, 0] });
      k.add('soft2', box(0.5, 0.15, 0.04, 0.012, 3), { at: [0.4, 0.725, 0.345], rot: [0.2, 0, 0] }); // sub coloană
      const B = this.board(k); B.add('soft', box(0.315, 0.3, 0.12, 0.012, 3), 0, -0.006, 0.075);
      // consola: raftul deschis, bricheta, burduful, butoanele geamurilor
      for (const s of [-1, 1]) k.add('soft2', box(0.016, 0.19, 0.24, 0.006), { at: [s * 0.125 - 0.012, 0.56, 0.24], rot: [0.32, 0, 0] }); k.add('dark', box(0.25, 0.02, 0.2, 0.004), { at: [-0.012, 0.55, 0.3], rot: [-0.25, 0, 0] }); k.add('soft2', box(0.25, 0.1, 0.56, 0.018, 4), { at: [0, 0.402, 0.05] }); k.add('soft2', box(0.24, 0.05, 0.12, 0.012, 3), { at: [-0.006, 0.462, 0.24], rot: [-0.3, 0, 0] });
      k.add('gloss', box(0.13, 0.004, 0.055, 0.004), { at: [-0.03, 0.4895, 0.242], rot: [-0.3, 0, 0] }); k.add('piano', cyl(0.014, 0.012, 24), { at: [0.082, 0.49, 0.24], rot: [-0.3, 0, 0] }); k.add('chrome', cyl(0.0105, 0.013, 24), { at: [0.082, 0.4905, 0.24], rot: [-0.3, 0, 0] }); boot(k, 0.125, 'piano');
      for (const s of [-1, 1]) for (const z of [0.13, 0.17]) { k.add('gloss', box(0.028, 0.012, 0.032, 0.003), { at: [s * 0.094, 0.455, z] }); } k.add('soft2', box(0.16, 0.05, 0.3, 0.02, 4), { at: [0, 0.44, -0.22] }); k.add('leather', pad(0.055, 0.17, 0.05, { crown: 0.012, r: 0.6 }), { at: [0.0, 0.468, -0.2], rot: [-PI / 2, 0, 0] });
    },
    door: { insert: 'grey', keys: 0, pull: 'soft2' },
    wheel(k) { // M-Technic I: trei spițe late, cu pernițe cu nituri și dunga celor trei culori
      rim(k, 0.0172); web(k, 'leather', [[0, 0.062], [0.04, 0.058], [0.075, 0.04], [0.12, 0.036], [0.172, 0.034], [0.177, 0.012], [0.176, -0.012], [0.13, -0.012], [0.082, -0.022], [0.05, -0.052], [0.034, -0.095], [0.029, -0.14], [0.031, -0.176], [0, -0.177]], 0.012, 0.007, -0.006); k.add('leather', new THREE.SphereGeometry(0.06, 32, 20), { at: [0, 0, -0.004], scale: [1.05, 0.98, 0.3] });
      roundel(k, 0.024, -0.0235); for (const [x, y, n, m] of [[0.133, 0.014, 4, 6], [-0.133, 0.014, 4, 6], [0, -0.108, 6, 4]]) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.add('soft2', new THREE.SphereGeometry(0.0017, 6, 4), { at: [x + (i - (n - 1) / 2) * 0.0058, y + (j - (m - 1) / 2) * 0.0058, -0.0133] }); k.add('stripe', new THREE.PlaneGeometry(0.06, 0.011), { at: [0, -0.128, -0.0134], rot: [0, PI, 0] });
    },
    knob: bmwKnob,
  },
  e36: {
    board(k) { // consola întoarsă spre șofer, cu gura de aer curbată sus; jos rândul de comutatoare și calculatorul de bord
      const B = new Board(k, ...E36S), R = (y) => lerp(-0.112, 0.0, Math.max(0, (y - 0.0) / 0.142) ** 2.6), out = [[0.098, -0.128], [0.098, 0.138], [0.088, 0.146]]; for (let i = 0; i <= 14; i++) { const y = lerp(0.144, 0, i / 14); out.push([R(y) - 0.004, y]); } out.push([-0.114, -0.12], [-0.104, -0.128]);
      B.add('soft', slab(out.map(([x, y]) => [x * 1.13, y * 1.09 + 0.004]), 0.14, 0.012), 0, 0, 0.012).add('piano', slab(out, 0.012, 0.003), 0, 0, -0.0005); B.slats((y) => [0.086, Math.min(0.07, R(y) + 0.012)], 0.034, 0.132, 7);
      B.win(-0.008, 0.007, 0.178, 0.04).text('BMW BUSINESS', 0.05, 0.02, 0.0045).add('dark', box(0.092, 0.01, 0.002, 0.0008, 1), 0.0, 0.019, -0.0055).text('FM 98.4', -0.008, 0.007, 0.0095).row(-0.008, -0.0065, 6, 0.0175, 0.0145, 0.007, ['1', '2', '3', '4', '5', '6'], 0.0052).knob(0.068, 0.006, 0.0085, { h: 0.012 }).knob(-0.084, 0.006, 0.0085, { h: 0.012 }); // radioul
      for (let i = 0; i < 3; i++) B.knob(0.054 - i * 0.061, -0.052, 0.0185, { h: 0.02, ring: 'gloss' }); const arc = (g, x, y, R, a, b, c) => { g.strokeStyle = c; g.lineWidth = 0.0032 * R; g.beginPath(); g.arc(x, y, 0.0245 * R, a, b); g.stroke(); }; B.text((g, x, y, R) => { arc(g, x, y, R, PI * 0.85, PI * 1.45, '#3f94ea'); arc(g, x, y, R, PI * 1.55, PI * 2.15, '#ff3420'); }, 0.054, -0.052, 0.01).text((g, x, y, R) => { arc(g, x, y, R, PI * 0.85, PI * 1.45, '#3f94ea'); arc(g, x, y, R, PI * 1.55, PI * 2.15, '#ff3420'); }, -0.068, -0.052, 0.01); ['0', '1', '2', '3', '4'].forEach((t, i) => { const a = PI * (1 + i / 4); B.text(t, -0.007 - Math.cos(a) * 0.0255, -0.052 - Math.sin(a) * 0.0255, 0.0055); });
      B.row(-0.007, -0.0905, 6, 0.028, 0.025, 0.0105, ['A/C', '⟲', '▥', '▤', '♨', '♨'], 0.0058); B.win(0.04, -0.111, 0.088, 0.014).text('22:46  +7.5', 0.04, -0.111, 0.0085).row(-0.055, -0.111, 4, 0.0215, 0.019, 0.0125, ['BC', 'KM', 'H', 'SET'], 0.0046); return B;
    },
    interior(k, spec) {
      const F = far(spec), b = (x) => [smooth(-0.13, 0.13, x) * (1 - smooth(0.6, 0.7, x)), 0.42 * Math.max(0, Math.abs(x - 0.33) - 0.1) ** 1.35];
      sweep(k, 'soft', 0.74, -0.74, b, [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.925], [0.5, 0.935], [0.41, 0.93], [0.36, 0.915], [0.335, 0.888], [0.332, 0.872], [0.345, 0.862], [0.347, 0.842], [0.332, 0.832], [0.328, 0.78], [0.35, 0.72], [0.42, 0.62]], [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.95], [0.46, 0.99], [0.29, 1.008], [0.248, 1.003], [0.236, 0.99], [0.243, 0.974], [0.34, 0.968], [0.345, 0.855], [0.29, 0.846], [0.274, 0.836], [0.28, 0.8], [0.4, 0.66]]);
      // șoferul: gura de aer curbată, în oglindă, și comutatorul de lumini
      const L = new Board(k, [0.625, 0.905, 0.3], 0.05, -0.12), l = (y) => lerp(0.055, 0.0, Math.max(0, (y + 0.04) / 0.1) ** 2.4); L.add('piano', slab([[-0.047, -0.055], [0.06, -0.055], ...Array.from({ length: 11 }, (_, i) => { const y = lerp(-0.05, 0.062, i / 10); return [l(y) + 0.006, y]; }), [-0.047, 0.066]], 0.012, 0.003), 0, 0, 0); L.slats((y) => [Math.max(-0.028, l(y) - 0.004), -0.038], -0.044, 0.052, 7); k.add('piano', box(0.12, 0.05, 0.02, 0.006), { at: [0.625, 0.815, 0.295] }); k.add('gloss', cyl(0.014, 0.018, 24), { at: [0.61, 0.815, 0.282], rot: [PI / 2, 0, 0] });
      // pasagerul: gura de aer și ornamentul în aceeași nișă, torpedoul dedesubt
      const Q = new Board(k, [-0.44, 0.866, 0.338], 0.1); Q.vent(0.155, 0, 0.1, 0.046, 5).add('decor', box(0.31, 0.03, 0.01, 0.004, 3), -0.06, 0.004, -0.002); k.add('soft2', box(0.5, 0.13, 0.035, 0.016, 4), { at: [-0.42, 0.765, 0.322], rot: [0.14, 0, 0] }); k.add('gloss', box(0.085, 0.02, 0.012, 0.005), { at: [-0.42, 0.818, 0.302], rot: [0.14, 0, 0] });
      k.add('soft2', box(0.48, 0.15, 0.04, 0.016, 3), { at: [0.41, 0.725, 0.345], rot: [0.2, 0, 0] }); this.board(k);
      // consola: rama ornamentului în jurul burdufului pătrat, scrumiera
      for (const s of [-1, 1]) k.add('soft2', box(0.022, 0.24, 0.2, 0.01), { at: [s * 0.1 - 0.012, 0.56, 0.26], rot: [0.35, 0, 0] }); k.add('dark', box(0.2, 0.03, 0.17, 0.006), { at: [-0.012, 0.56, 0.3], rot: [-0.3, 0, 0] }); k.add('soft2', box(0.225, 0.1, 0.62, 0.03, 4), { at: [0, 0.4, 0.02] }); k.add('decor', box(0.2, 0.012, 0.27, 0.006, 3), { at: [0, 0.449, 0.115], rot: [-0.04, 0, 0] }); boot(k, 0.115, 'piano', [0, 0.458, 0.1]); k.add('gloss', cyl(0.013, 0.01, 24), { at: [0.07, 0.462, 0.21] });
      for (const s of [-1, 1]) k.add('gloss', box(0.022, 0.01, 0.034, 0.003), { at: [s * 0.078, 0.457, 0.06] }); k.add('red', box(0.022, 0.0105, 0.018, 0.003), { at: [0.078, 0.457, 0.1] }); k.add('decor', box(0.09, 0.008, 0.075, 0.004), { at: [-0.03, 0.452, -0.075] }); k.add('soft2', box(0.16, 0.09, 0.32, 0.03, 4), { at: [0, 0.46, -0.34] });
    },
    door: { insert: 'grey', keys: 0, pull: 'soft2', open: 'piano' },
    wheel(k) { // volanul M cu airbag: trei spițe, cea de jos despicată
      rim(k, 0.0168, true); web(k, 'soft2', [[0, 0.05], [0.045, 0.046], [0.09, 0.036], [0.172, 0.03], [0.177, 0.01], [0.172, -0.012], [0.11, -0.014], [0.07, -0.034], [0.052, -0.08], [0.05, -0.13], [0.052, -0.17], [0.03, -0.173], [0.026, -0.12], [0.012, -0.095], [0, -0.092]], 0.01, 0.006, -0.004); const h = pad(0.142, 0.112, 0.046, { crown: 0.012, r: 0.5, taper: -0.12 }); h.rotateY(PI); k.add('soft', h, { at: [0, -0.012, 0] }); roundel(k, 0.0235, -0.0415, -0.002);
      for (const s of [-1, 1]) k.add('piano', cyl(0.0088, 0.006, 20), { at: [s * 0.098, 0.012, -0.011], rot: [PI / 2, 0, 0] });
    },
    knob: bmwKnob,
  },
  e46: {
    board(k) { // gurile de aer pe toată lățimea, radioul Business, climatizarea automată
      const B = new Board(k, ...E46S); B.add('piano', slab([[0.108, -0.135], [0.13, 0.13], [-0.13, 0.13], [-0.108, -0.135]], 0.012, 0.004), 0, 0, 0); for (const s of [-1, 1]) B.vent(s * 0.07, 0.094, 0.108, 0.058, 5); B.key(0, 0.108, 0.022, 0.017, '△', 0.011, '#ff4a30').key(0, 0.086, 0.022, 0.017, '⚿', 0.009);
      B.add('decor', box(0.244, 0.007, 0.01, 0.003), 0, 0.055, -0.003).win(0, 0.024, 0.206, 0.052).add('dark', box(0.12, 0.004, 0.002, 0.0006, 1), 0, 0.0445, -0.0055).win(-0.002, 0.033, 0.112, 0.013, 'piano').text('FM  98.4 MHz', 0, 0.033, 0.0105).knob(0.088, 0.024, 0.0112, { h: 0.014 }).row(-0.002, 0.0145, 6, 0.0195, 0.0165, 0.0075, ['1', '2', '3', '4', '5', '6'], 0.0055).row(-0.088, 0.0335, 1, 0.02, 0.02, 0.009, ['▸'], 0.006).row(-0.088, 0.0145, 1, 0.02, 0.02, 0.009, ['◂'], 0.006).row(0, 0.0025, 6, 0.026, 0.023, 0.006, ['FM', 'AM', 'TONE', 'SC', 'TAPE', 'CD'], 0.0045);
      B.win(0, -0.042, 0.206, 0.058, 'gloss').win(0.0, -0.028, 0.07, 0.02, 'piano').text('21.0°  21.0°', 0, -0.028, 0.0105).row(0, -0.0505, 5, 0.0185, 0.016, 0.0095, ['A/C', '⟲', 'AUTO', '▥', '▤'], 0.0048).row(0, -0.0635, 5, 0.0185, 0.016, 0.0085, ['✣−', '▮▮▯', '✣+', 'OFF', 'MAX'], 0.0046); for (const s of [-1, 1]) B.knob(s * 0.078, -0.042, 0.0175, { ring: 'gloss', h: 0.017 }).text('16', s * 0.078 + 0.018, -0.062, 0.0046).text('32', s * 0.078 - 0.018, -0.062, 0.0046);
      B.row(0, -0.086, 6, 0.032, 0.029, 0.014, ['DSC', '♨', 'PDC', '⌂', '♨', '◱'], 0.0058); B.add('dark', box(0.19, 0.03, 0.006, 0.004), 0, -0.114, -0.0025).add('decor', box(0.19, 0.005, 0.01, 0.002), 0, -0.1305, -0.004); return B;
    },
    interior(k, spec) {
      const F = far(spec), b = (x) => [smooth(0.09, 0.17, x) * (1 - smooth(0.56, 0.64, x)), 1.1 * Math.max(0, Math.abs(x - 0.357) - 0.09) ** 1.6];
      sweep(k, 'soft', 0.74, -0.74, b, [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.92], [0.5, 0.932], [0.4, 0.928], [0.345, 0.915], [0.322, 0.9], [0.315, 0.875], [0.325, 0.85], [0.33, 0.835], [0.33, 0.815], [0.335, 0.77], [0.35, 0.72], [0.42, 0.62]], [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.945], [0.46, 0.985], [0.28, 1.01], [0.232, 1.004], [0.222, 0.99], [0.232, 0.972], [0.34, 0.968], [0.345, 0.855], [0.29, 0.846], [0.27, 0.836], [0.276, 0.8], [0.4, 0.66]]);
      k.add('soft', skin(36, 8, (u, v) => { const x = lerp(0.2, -0.21, u), e = Math.min(1, (1 - Math.abs(u * 2 - 1)) * 5); return [x, lerp(0.79, 0.937, v) , lerp(0.42, lerp(0.302, 0.292, v), Math.sqrt(e)) + 0.13 * v ** 6]; }));
      for (const s of [1, -1]) { const v = new Board(k, [s * 0.655, 0.884, 0.31], 0.02); v.vent(0, 0, 0.105, 0.058, 5); }
      // ornamentul argintiu: de la ușă la ușă, întrerupt de volan și de consolă
      for (const [x, w] of [[-0.435, 0.52], [0.64, 0.2]]) k.add('decor', box(w, 0.03, 0.014, 0.006, 3), { at: [x, 0.834, 0.324], rot: [0.08, 0, 0] }); k.add('piano', box(0.1, 0.05, 0.02, 0.006), { at: [0.63, 0.785, 0.318], rot: [0.15, 0, 0] }); k.add('decor', cyl(0.0155, 0.018, 28), { at: [0.61, 0.787, 0.307], rot: [PI / 2 + 0.15, 0, 0] });
      k.add('soft2', box(0.5, 0.15, 0.035, 0.018, 4), { at: [-0.42, 0.735, 0.33], rot: [0.14, 0, 0] }); k.add('gloss', box(0.09, 0.02, 0.012, 0.006), { at: [-0.42, 0.79, 0.311], rot: [0.14, 0, 0] }); k.add('soft2', box(0.48, 0.15, 0.04, 0.016, 3), { at: [0.41, 0.72, 0.345], rot: [0.2, 0, 0] });
      const B = this.board(k); B.add('soft2', slab([[0.12, -0.16], [0.145, 0.13], [-0.145, 0.13], [-0.12, -0.16]], 0.12, 0.01), 0, 0, 0.022);
      k.add('soft2', box(0.235, 0.1, 0.62, 0.03, 4), { at: [0, 0.4, 0.02] }); k.add('soft2', box(0.215, 0.18, 0.13, 0.03, 4), { at: [0, 0.52, 0.29], rot: [-0.5, 0, 0] }); k.add('decor', box(0.2, 0.012, 0.3, 0.008, 3), { at: [0, 0.449, 0.1], rot: [-0.03, 0, 0] }); boot(k, 0.115, 'piano', [0, 0.458, 0.1]);
      for (let i = 0; i < 4; i++) k.add('gloss', box(0.03, 0.01, 0.018, 0.003), { at: [(1.5 - i) * 0.036, 0.459, 0.205], rot: [-0.03, 0, 0] }); for (const s of [-1, 1]) for (const z of [-0.005, 0.025]) k.add('gloss', box(0.03, 0.009, 0.022, 0.003), { at: [s * 0.062, 0.454, z] }); k.add('soft2', box(0.15, 0.13, 0.3, 0.04, 5), { at: [0, 0.48, -0.32] }); k.add('decor', box(0.13, 0.008, 0.1, 0.004), { at: [0, 0.4495, -0.1] });
    },
    door: { insert: 'dark2', pull: 'decor', strip: 0.02 },
    wheel(k) { // trei spițe, cu taste și cu ornament argintiu în spița de jos
      rim(k, 0.0178, true); web(k, 'soft2', [[0, 0.05], [0.05, 0.045], [0.1, 0.034], [0.172, 0.03], [0.177, 0.008], [0.172, -0.018], [0.11, -0.022], [0.066, -0.045], [0.044, -0.09], [0.038, -0.135], [0.042, -0.172], [0, -0.176]], 0.01, 0.006, -0.004); const h = pad(0.148, 0.12, 0.05, { crown: 0.012, r: 0.6, taper: -0.1 }); h.rotateY(PI); k.add('soft', h, { at: [0, -0.012, 0] }); roundel(k, 0.0235, -0.0435, -0.004);
      k.add('decor', slab([[-0.011, -0.158], [-0.017, -0.105], [0, -0.1], [0.017, -0.105], [0.011, -0.158], [0, -0.16]], 0.003, 0.002), { at: [0, 0, -0.0125] }); for (const s of [-1, 1]) { k.add('piano', pad(0.044, 0.034, 0.012, { r: 0.5 }), { at: [s * 0.103, 0.006, -0.0075], rot: [0, PI, s * 0.06] }); for (const [x, y] of [[-0.01, 0.007], [0.01, 0.007], [-0.01, -0.007], [0.01, -0.007]]) k.add('gloss', box(0.015, 0.0105, 0.004, 0.0015), { at: [s * 0.103 + x, 0.006 + y, -0.0145] }); }
    },
    knob: bmwKnob,
  },
  a4: {
    board(k) { // Audi A4 B6: gurile de aer, radioul Symphony pe două rânduri, climatizarea cu trei afișaje
      const B = new Board(k, ...A4S), rd = '#ff2a1c'; B.add('piano', box(0.256, 0.272, 0.014, 0.014, 4), 0, -0.004, 0.0068); for (const s of [-1, 1]) B.add('decor', box(0.114, 0.063, 0.01, 0.008, 3), s * 0.066, 0.094, -0.001).vent(s * 0.066, 0.094, 0.107, 0.056, 5); B.key(0, 0.094, 0.014, 0.03, '△', 0.0095, rd);
      B.win(0, 0.0125, 0.212, 0.092).win(0, 0.036, 0.13, 0.028, 'piano').text('FM1   98.4', 0, 0.041, 0.0105, rd).text('KISS   ▮▮▮▯', 0, 0.028, 0.007, rd).add('dark', box(0.13, 0.005, 0.002, 0.0006, 1), 0, 0.0155, -0.0055).row(0, -0.0005, 6, 0.0215, 0.0185, 0.011, ['1', '2', '3', '4', '5', '6'], 0.0062, rd).row(0, -0.0185, 6, 0.0215, 0.0185, 0.011, ['FM', 'AM', 'CD', 'TAPE', 'RDS', 'TP'], 0.0048, rd); for (const s of [-1, 1]) B.knob(s * 0.0875, 0.031, 0.0128, { ring: 'decor', h: 0.016 }).key(s * 0.0875, -0.0005, 0.024, 0.011, s > 0 ? 'BASS' : '▲', 0.0048, rd).key(s * 0.0875, -0.0185, 0.024, 0.011, s > 0 ? 'BAL' : '▼', 0.0048, rd);
      B.win(0, -0.073, 0.212, 0.062); for (const [x, t] of [[0.07, '21.0'], [0, '✣ ▮▮▯'], [-0.07, '21.0']]) B.win(x, -0.056, 0.052, 0.017, 'piano').text(t, x, -0.056, 0.0105, rd); B.row(0, -0.0755, 7, 0.0285, 0.0255, 0.0115, ['+', '▥', '⟲', 'AUTO', '▤', 'ECON', '+'], 0.0055, rd).row(0, -0.0925, 7, 0.0285, 0.0255, 0.0115, ['−', '♨', '✣−', '⇡', '✣+', '♨', '−'], 0.0055, rd); B.add('decor', box(0.21, 0.005, 0.01, 0.002), 0, -0.112, -0.003).row(0, -0.124, 5, 0.041, 0.038, 0.012, ['ESP', '', '⌂', '', '♨'], 0.0055, rd); return B;
    },
    interior(k, spec) {
      const F = far(spec), b = (x) => [smooth(0.085, 0.17, x) * (1 - smooth(0.56, 0.64, x)), 1.15 * Math.max(0, Math.abs(x - 0.357) - 0.1) ** 1.6];
      sweep(k, 'soft', 0.74, -0.74, b, [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.925], [0.5, 0.94], [0.4, 0.938], [0.34, 0.926], [0.318, 0.908], [0.312, 0.88], [0.318, 0.858], [0.33, 0.85], [0.33, 0.82], [0.325, 0.78], [0.345, 0.72], [0.42, 0.62]], [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.95], [0.46, 0.985], [0.28, 1.01], [0.235, 1.004], [0.225, 0.99], [0.234, 0.972], [0.34, 0.968], [0.345, 0.855], [0.29, 0.846], [0.27, 0.836], [0.276, 0.8], [0.4, 0.66]]);
      for (const s of [1, -1]) { const v = new Board(k, [s * 0.66, 0.885, 0.307], 0.02); v.add('decor', box(0.103, 0.06, 0.01, 0.008, 3), 0, 0, -0.001).vent(0, 0, 0.096, 0.053, 5); }
      for (const [x, w] of [[-0.435, 0.53], [0.645, 0.19]]) k.add('decor', box(w, 0.026, 0.014, 0.004, 3), { at: [x, 0.835, 0.323] }); k.add('piano', cyl(0.0235, 0.014, 32), { at: [0.625, 0.785, 0.316], rot: [PI / 2, 0, 0] }); k.add('decor', cyl(0.0175, 0.02, 32), { at: [0.625, 0.785, 0.313], rot: [PI / 2, 0, 0] });
      k.add('soft2', box(0.5, 0.15, 0.035, 0.018, 4), { at: [-0.42, 0.74, 0.328], rot: [0.14, 0, 0] }); k.add('decor', box(0.075, 0.018, 0.012, 0.006), { at: [-0.42, 0.795, 0.309], rot: [0.14, 0, 0] }); k.add('soft2', box(0.48, 0.15, 0.04, 0.016, 3), { at: [0.41, 0.72, 0.345], rot: [0.2, 0, 0] });
      const B = this.board(k); B.add('soft2', box(0.29, 0.3, 0.12, 0.024, 4), 0, -0.012, 0.078);
      k.add('soft2', box(0.235, 0.1, 0.62, 0.03, 4), { at: [0, 0.4, 0.02] }); k.add('soft2', box(0.215, 0.18, 0.13, 0.03, 4), { at: [0, 0.52, 0.29], rot: [-0.5, 0, 0] }); k.add('piano', box(0.19, 0.012, 0.32, 0.008, 3), { at: [0, 0.449, 0.09], rot: [-0.03, 0, 0] }); boot(k, 0.12, 'decor', [0, 0.457, 0.1]); k.add('gloss', box(0.12, 0.006, 0.06, 0.004), { at: [0, 0.462, 0.21], rot: [-0.03, 0, 0] }); k.add('decor', box(0.12, 0.0065, 0.006, 0.002), { at: [0, 0.462, 0.178], rot: [-0.03, 0, 0] }); k.add('soft2', box(0.15, 0.13, 0.3, 0.04, 5), { at: [0, 0.48, -0.32] }); for (const x of [0.035, -0.035]) k.add('dark', cyl(0.031, 0.006, 32), { at: [x, 0.453, -0.09] });
    },
    door: { insert: 'dark2', pull: 'decor', strip: 0.026, open: 'chrome', keys: 4 },
    wheel(k) { // patru spițe, cu airbagul trapezoidal
      rim(k, 0.0178); web(k, 'soft2', [[0, 0.046], [0.055, 0.044], [0.1, 0.034], [0.172, 0.03], [0.177, 0.01], [0.172, -0.012], [0.12, -0.016], [0.088, -0.034], [0.088, -0.07], [0.106, -0.115], [0.126, -0.128], [0.112, -0.143], [0.088, -0.156], [0.076, -0.13], [0.052, -0.088], [0.03, -0.078], [0, -0.076]], 0.01, 0.006, -0.004); const h = pad(0.168, 0.118, 0.05, { crown: 0.012, r: 0.42, taper: -0.06 }); h.rotateY(PI); k.add('soft', h, { at: [0, -0.012, 0] }); k.add('badge', new THREE.CircleGeometry(0.031, 36), { at: [0, -0.006, -0.0435], rot: [0, PI, 0] }); for (const s of [-1, 1]) k.add('stitch', box(0.0016, 0.07, 0.002, 0.0006, 1), { at: [s * 0.062, -0.012, -0.0225] });
    },
    knob(k) { k.add('leather', new THREE.LatheGeometry([[0.05, 0], [0.043, 0.012], [0.044, 0.018], [0.031, 0.036], [0.032, 0.042], [0.018, 0.066], [0.012, 0.085]].map(V2), 24)); k.add('steel', cyl(0.0065, 0.06, 12), { at: [0, 0.09, 0] }); k.add('decor', cyl(0.0125, 0.012, 24), { at: [0, 0.104, 0] }); k.add('leather', new THREE.LatheGeometry([[0.0115, 0.108], [0.0145, 0.115], [0.021, 0.132], [0.0245, 0.148], [0.0215, 0.16], [0.013, 0.1665], [0, 0.168]].map(V2), 28)); k.add('alu', cyl(0.0135, 0.003, 28), { at: [0, 0.1675, 0] }); },
  },
  passat: {
    board(k) { // VW Passat B6: gurile de aer înrămate, radioul RCD 300, climatizarea Climatronic
      const B = new Board(k, ...A4S), w = '#ff4a34'; B.add('piano', box(0.256, 0.272, 0.014, 0.012, 4), 0, -0.004, 0.0068); for (const s of [-1, 1]) B.add('alu', box(0.119, 0.069, 0.01, 0.009, 3), s * 0.0635, 0.092, -0.001).vent(s * 0.0635, 0.092, 0.111, 0.061, 5); B.row(0, 0.047, 5, 0.043, 0.04, 0.014, ['ESP', '♨', '△', '♨', 'P'], 0.0068, w);
      B.win(0, -0.0015, 0.212, 0.074).win(0, 0.013, 0.124, 0.034, 'piano').text('FM1  98.4 MHz', 0, 0.019, 0.0105, w).text('Constanța   TP', 0, 0.006, 0.0075, w); for (const s of [-1, 1]) B.knob(s * 0.0845, -0.024, 0.0125, { ring: 'alu', h: 0.015 }).key(s * 0.0845, 0.021, 0.03, 0.011, s > 0 ? 'FM/AM' : 'CD', 0.0052, w).key(s * 0.0845, 0.0065, 0.03, 0.011, s > 0 ? 'SCAN' : 'TONE', 0.0052, w); B.row(0, -0.0255, 6, 0.0215, 0.0185, 0.0125, ['1', '2', '3', '4', '5', '6'], 0.0068, w);
      B.win(0, -0.074, 0.212, 0.052).win(0, -0.062, 0.1, 0.018, 'piano').text('21.0   AUTO   21.0', 0, -0.062, 0.0088, w); for (const s of [-1, 1]) B.knob(s * 0.0815, -0.074, 0.0195, { ring: 'alu', h: 0.018 }); B.row(0, -0.087, 6, 0.0195, 0.017, 0.0125, ['AUTO', '▥', '✣−', '✣+', '⟲', 'A/C'], 0.0045, w).add('decor', box(0.21, 0.02, 0.01, 0.004, 3), 0, -0.118, -0.002); return B;
    },
    interior(k, spec) {
      const F = far(spec), b = (x) => [smooth(0.085, 0.17, x) * (1 - smooth(0.56, 0.64, x)), 1.1 * Math.max(0, Math.abs(x - 0.357) - 0.1) ** 1.6];
      sweep(k, 'soft', 0.74, -0.74, b, [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.93], [0.5, 0.948], [0.4, 0.945], [0.335, 0.93], [0.312, 0.91], [0.308, 0.88], [0.318, 0.86], [0.33, 0.85], [0.33, 0.82], [0.325, 0.78], [0.345, 0.72], [0.42, 0.62]], [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.955], [0.46, 0.988], [0.28, 1.01], [0.235, 1.004], [0.225, 0.99], [0.234, 0.972], [0.34, 0.968], [0.345, 0.855], [0.29, 0.846], [0.27, 0.836], [0.276, 0.8], [0.4, 0.66]]);
      for (const s of [1, -1]) { const v = new Board(k, [s * 0.66, 0.885, 0.305], 0.02); v.add('alu', box(0.104, 0.062, 0.01, 0.008, 3), 0, 0, -0.001).vent(0, 0, 0.096, 0.054, 5); }
      for (const [x, w] of [[-0.435, 0.53], [0.645, 0.19]]) { k.add('decor', box(w, 0.036, 0.014, 0.004, 3), { at: [x, 0.836, 0.322] }); k.add('alu', box(w, 0.0035, 0.016, 0.0012), { at: [x, 0.8155, 0.3205] }); } k.add('piano', cyl(0.0265, 0.014, 32), { at: [0.625, 0.783, 0.316], rot: [PI / 2, 0, 0] }); k.add('alu', cyl(0.0185, 0.02, 32), { at: [0.625, 0.783, 0.313], rot: [PI / 2, 0, 0] });
      k.add('soft2', box(0.5, 0.15, 0.035, 0.018, 4), { at: [-0.42, 0.737, 0.328], rot: [0.14, 0, 0] }); k.add('alu', box(0.08, 0.018, 0.012, 0.006), { at: [-0.42, 0.79, 0.309], rot: [0.14, 0, 0] }); k.add('soft2', box(0.48, 0.15, 0.04, 0.016, 3), { at: [0.41, 0.72, 0.345], rot: [0.2, 0, 0] });
      const B = this.board(k); B.add('soft2', box(0.29, 0.3, 0.12, 0.024, 4), 0, -0.012, 0.078);
      k.add('soft2', box(0.235, 0.1, 0.62, 0.03, 4), { at: [0, 0.4, 0.02] }); k.add('soft2', box(0.215, 0.18, 0.13, 0.03, 4), { at: [0, 0.52, 0.29], rot: [-0.5, 0, 0] }); k.add('decor', box(0.19, 0.012, 0.32, 0.008, 3), { at: [0, 0.449, 0.09], rot: [-0.03, 0, 0] }); boot(k, 0.12, 'alu', [0, 0.457, 0.1]); k.add('soft2', box(0.15, 0.13, 0.3, 0.04, 5), { at: [0, 0.48, -0.32] }); for (const x of [0.035, -0.035]) k.add('dark', cyl(0.031, 0.006, 32), { at: [x, 0.453, -0.09] });
    },
    door: { insert: 'dark2', pull: 'alu', strip: 0.034, keys: 4 },
    wheel(k) { // patru spițe subțiri, cele de jos argintii
      rim(k, 0.0178); web(k, 'soft2', [[0, 0.046], [0.055, 0.044], [0.1, 0.022], [0.17, 0.008], [0.174, -0.016], [0.168, -0.034], [0.115, -0.03], [0.086, -0.044], [0.05, -0.078], [0, -0.08]], 0.01, 0.006, -0.004); for (const s of [-1, 1]) k.add('alu', slab([[-0.012, 0.05], [-0.0145, 0.166], [0.0145, 0.166], [0.012, 0.05]], 0.008, 0.004), { at: [0, 0, -0.003], rot: [0, 0, PI + s * 0.5] });
      const h = pad(0.164, 0.128, 0.05, { crown: 0.012, r: 0.5, taper: -0.14 }); h.rotateY(PI); k.add('soft', h, { at: [0, -0.012, 0] }); roundel(k, 0.027, -0.0435, -0.006); for (const s of [-1, 1]) for (const [x, y] of [[-0.008, 0.008], [0.008, 0.008], [-0.008, -0.006], [0.008, -0.006]]) k.add('gloss', box(0.0145, 0.0125, 0.006, 0.002), { at: [s * 0.112 + x, 0.002 + y, -0.0125] });
    },
    knob(k, spec) { CARS.a4.knob(k, spec); },
  },
  golf5: {
    board(k) { // VW Golf 5 GTI: gurile de aer cu colțuri rotunde, radioul RCD 300, climatizarea Climatic cu trei butoane
      const B = new Board(k, ...A4S), w = '#6aa2ff', r = '#ff4a34'; B.add('piano', box(0.25, 0.272, 0.014, 0.022, 4), 0, -0.004, 0.0068); for (const s of [-1, 1]) B.vent(s * 0.0615, 0.092, 0.109, 0.064, 5, 'gloss'); B.row(0, 0.046, 5, 0.041, 0.038, 0.014, ['♨', 'ESP', '△', '▥', '♨'], 0.0068, r);
      B.win(0, -0.0025, 0.206, 0.072).win(0, 0.012, 0.12, 0.034, 'piano').text('FM1  98.4 MHz', 0, 0.018, 0.0105, r).text('Constanța   TP', 0, 0.005, 0.0075, r); for (const s of [-1, 1]) B.knob(s * 0.082, -0.0245, 0.0125, { ring: 'gloss', h: 0.015 }).key(s * 0.082, 0.02, 0.03, 0.011, s > 0 ? 'FM/AM' : 'CD', 0.0052, r).key(s * 0.082, 0.0055, 0.03, 0.011, s > 0 ? 'SCAN' : 'TONE', 0.0052, r); B.row(0, -0.0265, 6, 0.0215, 0.0185, 0.0125, ['1', '2', '3', '4', '5', '6'], 0.0068, r);
      B.win(0, -0.0755, 0.206, 0.056); for (let i = -1; i <= 1; i++) B.knob(i * 0.066, -0.0755, 0.0195, { ring: 'alu', h: 0.02 }); B.text((g, x, y, R) => { g.lineWidth = 0.003 * R; for (const [a, b, c] of [[0.8, 1.45, '#3f94ea'], [1.55, 2.2, '#ff3420']]) { g.strokeStyle = c; g.beginPath(); g.arc(x, y, 0.0255 * R, a * PI, b * PI); g.stroke(); } }, 0.066, -0.0755, 0.01); ['0', '1', '2', '3', '4'].forEach((t, i) => { const a = PI * (1 + i / 4); B.text(t, -Math.cos(a) * 0.0262, -0.0755 - Math.sin(a) * 0.0262, 0.0055, w); }); ['▤', '▥', '⇡'].forEach((t, i) => { const a = PI * (1.1 + i * 0.4); B.text(t, -0.066 - Math.cos(a) * 0.0262, -0.0755 - Math.sin(a) * 0.0262, 0.006, w); }); B.key(0.033, -0.114, 0.05, 0.013, 'A/C', 0.0065, w).key(-0.033, -0.114, 0.05, 0.013, '⟲', 0.0075, w); return B;
    },
    interior(k, spec) { CARS.passat.interior.call(this, k, spec); },
    door: { insert: 'dark2', pull: 'soft2', strip: 0.018, open: 'chrome', keys: 2 },
    wheel(k) { // volanul GTI: turtit jos, trei spițe cu insert argintiu
      const g = new THREE.TorusGeometry(0.182, 0.0182, 16, 72), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.13) p.setY(i, -0.13 + (y + 0.13) * 0.55); } g.computeVertexNormals(); k.add('leather', g);
      web(k, 'soft2', [[0, 0.048], [0.05, 0.045], [0.1, 0.034], [0.17, 0.028], [0.175, 0.006], [0.17, -0.02], [0.11, -0.026], [0.07, -0.046], [0.052, -0.085], [0.05, -0.12], [0.052, -0.146], [0.026, -0.147], [0.022, -0.105], [0, -0.092]], 0.01, 0.006, -0.004); for (const s of [-1, 1]) { k.add('alu', slab([[-0.006, 0.075], [-0.0085, 0.14], [0.0085, 0.14], [0.006, 0.075]], 0.004, 0.003), { at: [s * 0.0385, 0, -0.013], rot: [0, 0, PI] }); k.add('alu', slab([[-0.008, 0.08], [-0.013, 0.15], [0.013, 0.15], [0.008, 0.08]], 0.004, 0.003), { at: [0, 0.004, -0.013], rot: [0, 0, -s * PI / 2] }); }
      const h = pad(0.15, 0.13, 0.05, { crown: 0.012, r: 0.6, taper: -0.12 }); h.rotateY(PI); k.add('soft', h, { at: [0, -0.01, 0] }); roundel(k, 0.027, -0.0435, -0.004); k.add('red', box(0.024, 0.006, 0.003, 0.001), { at: [0, -0.137, -0.0125] });
    },
    knob: golfKnob,
  },
  a159: {
    board(k) { // Alfa Romeo 159, după manualul ei: gurile de aer, cele trei cadrane (benzină, apă, ulei), radioul, climatizarea pe două zone; totul e întors spre șofer
      const B = new Board(k, [-0.015, 0.79, 0.28], 0.1, 0.2), w = '#ff4a34'; B.add('decor', slab([[0.112, -0.138], [0.13, 0.05], [0.128, 0.132], [-0.128, 0.132], [-0.13, 0.05], [-0.112, -0.138]], 0.012, 0.005), 0, 0, 0.001); for (const s of [-1, 1]) B.vent(s * 0.062, 0.103, 0.112, 0.05, 5);
      const marks = ['BENZINA', 'ACQUA', 'OLIO'], set = [0.72, 0.48, 0.42]; for (let i = 0; i < 3; i++) { const x = (1 - i) * 0.079; k?.add('piano', new THREE.CylinderGeometry(0.0345, 0.029, 0.022, 40, 1, true).rotateX(PI / 2), B.P.put(x, 0.041, -0.013)); k?.add('chrome', new THREE.TorusGeometry(0.0345, 0.002, 8, 40), B.P.put(x, 0.041, -0.024)); k?.add('gloss', cyl(0.0325, 0.004, 36), B.P.knob(x, 0.041, -0.005)); B.text((g, X, Y, R) => { const r = 0.0285 * R; g.strokeStyle = g.fillStyle = '#f0ece4'; for (let j = 0; j <= 8; j++) { const a = lerp(PI * 1.05, PI * 1.95, j / 8), l = j % 4 ? 0.84 : 0.72; g.strokeStyle = (i ? j > 6 : j < 1) ? '#ff3420' : '#f0ece4'; g.lineWidth = j % 4 ? 2 : 4; g.beginPath(); g.moveTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); g.lineTo(X + Math.cos(a) * r * l, Y + Math.sin(a) * r * l); g.stroke(); } g.font = `bold ${0.0062 * R}px Arial`; g.fillText(marks[i], X, Y + r * 0.5); const a = lerp(PI * 1.05, PI * 1.95, set[i]); g.strokeStyle = '#ff3420'; g.lineWidth = 5; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * r * 0.8, Y + Math.sin(a) * r * 0.8); g.stroke(); }, x, 0.041, 0.01); }
      B.win(0, -0.025, 0.206, 0.05).win(0, -0.0145, 0.12, 0.018, 'piano').text('FM  98.4   RDS', 0, -0.0145, 0.0095, w).row(0, -0.034, 6, 0.0215, 0.0185, 0.0125, ['1', '2', '3', '4', '5', '6'], 0.0065, w); for (const s of [-1, 1]) B.knob(s * 0.0845, -0.024, 0.0135, { ring: 'chrome', h: 0.015 });
      B.win(0, -0.088, 0.206, 0.06).win(0, -0.074, 0.088, 0.02, 'piano').text('21.0  AUTO  21.0', 0, -0.074, 0.0085, w).row(0, -0.0925, 5, 0.0185, 0.016, 0.0105, ['✣−', '✣+', 'AUTO', 'OFF', '⟲'], 0.0045, w).row(0, -0.106, 5, 0.0185, 0.016, 0.0105, ['▥', '▤', '⇡', 'MAX', 'A/C'], 0.0045, w); for (const s of [-1, 1]) B.knob(s * 0.077, -0.087, 0.0215, { ring: 'chrome', h: 0.02 }); return B;
    },
    interior(k, spec) {
      const F = far(spec), b = (x) => [smooth(0.085, 0.16, x) * (1 - smooth(0.565, 0.64, x)), 1.3 * Math.max(0, Math.min(Math.abs(x - 0.442), Math.abs(x - 0.272)) - 0.045) ** 1.35];
      sweep(k, 'soft', 0.74, -0.74, b, [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.925], [0.5, 0.945], [0.4, 0.942], [0.335, 0.924], [0.31, 0.9], [0.306, 0.875], [0.316, 0.855], [0.33, 0.848], [0.33, 0.82], [0.325, 0.78], [0.345, 0.72], [0.42, 0.62]], [[F, 0.68], [F - 0.03, 0.885], [0.62, 0.95], [0.46, 0.985], [0.27, 1.012], [0.222, 1.006], [0.212, 0.99], [0.224, 0.972], [0.34, 0.968], [0.345, 0.855], [0.285, 0.846], [0.268, 0.836], [0.276, 0.8], [0.4, 0.66]]);
      const c = 0.355 / 1024; for (const px of [266, 758]) { const at = (z) => [0.357 - (px - 512) * c, 0.922, z]; k.add('piano', new THREE.CylinderGeometry(0.0675, 0.062, 0.075, 56, 1, true).rotateX(PI / 2), { at: at(0.29) }); k.add('chrome', new THREE.TorusGeometry(0.0672, 0.0019, 8, 56), { at: at(0.2525) }); } // cele două tuburi adânci ale ceasurilor
      for (const s of [1, -1]) { const v = new Board(k, [s * 0.66, 0.88, 0.303], 0.02); if (!k) continue; k.add('piano', cyl(0.044, 0.016, 40), v.P.knob(0, 0, 0)); k.add('chrome', new THREE.TorusGeometry(0.044, 0.0032, 10, 44), v.P.put(0, 0, -0.008)); for (let i = -2; i <= 2; i++) v.add('rubber', box(2 * Math.sqrt(0.042 ** 2 - (i * 0.0145) ** 2) - 0.006, 0.0036, 0.013, 0.001, 1), 0, i * 0.0145, -0.01); v.add('gloss', cyl(0.009, 0.01, 20).rotateX(PI / 2), 0, 0, -0.016); }
      k.add('decor', box(0.53, 0.03, 0.014, 0.005, 3), { at: [-0.435, 0.835, 0.32] }); k.add('soft2', box(0.5, 0.15, 0.035, 0.018, 4), { at: [-0.42, 0.737, 0.328], rot: [0.14, 0, 0] }); k.add('chrome', box(0.075, 0.016, 0.012, 0.006), { at: [-0.42, 0.79, 0.309], rot: [0.14, 0, 0] }); k.add('soft2', box(0.48, 0.15, 0.04, 0.016, 3), { at: [0.41, 0.72, 0.345], rot: [0.2, 0, 0] });
      // cheia și butonul START/STOP, lângă volan
      k.add('decor', cyl(0.0205, 0.012, 32), { at: [0.165, 0.79, 0.268], rot: [PI / 2, 0, 0] }); k.add('red', cyl(0.0165, 0.016, 32), { at: [0.165, 0.79, 0.265], rot: [PI / 2, 0, 0] });
      const B = this.board(k); B.add('soft2', box(0.29, 0.3, 0.12, 0.024, 4), 0, -0.006, 0.08);
      k.add('soft2', box(0.235, 0.1, 0.62, 0.03, 4), { at: [0, 0.4, 0.02] }); k.add('soft2', box(0.215, 0.18, 0.13, 0.03, 4), { at: [0, 0.52, 0.29], rot: [-0.5, 0, 0] }); k.add('decor', box(0.19, 0.012, 0.32, 0.012, 3), { at: [0, 0.449, 0.09], rot: [-0.03, 0, 0] }); boot(k, 0.12, 'piano', [0, 0.457, 0.1]); k.add('soft2', box(0.15, 0.13, 0.3, 0.04, 5), { at: [0, 0.48, -0.32] });
    },
    door: { insert: 'dark2', pull: 'decor', strip: 0.024, keys: 4 },
    wheel(k) { // trei spițe subțiri, butuc rotund cu scudetto, taste pe spițe
      rim(k, 0.018, true); web(k, 'soft2', [[0, 0.05], [0.045, 0.045], [0.1, 0.028], [0.172, 0.022], [0.176, 0.004], [0.172, -0.016], [0.11, -0.022], [0.062, -0.046], [0.036, -0.09], [0.026, -0.135], [0.03, -0.172], [0, -0.176]], 0.01, 0.006, -0.004); k.add('decor', slab([[-0.01, -0.166], [-0.013, -0.09], [0.013, -0.09], [0.01, -0.166]], 0.003, 0.002), { at: [0, 0, -0.012] });
      k.add('soft', new THREE.LatheGeometry([[0.066, 0], [0.065, 0.012], [0.06, 0.02], [0.046, 0.026], [0, 0.029]].map(V2), 48), { at: [0, -0.004, -0.008], rot: [-PI / 2, 0, 0] }); roundel(k, 0.026, -0.0385, -0.004); for (const s of [-1, 1]) for (const [x, y] of [[-0.009, 0.006], [0.009, 0.006], [-0.009, -0.007], [0.009, -0.007]]) k.add('gloss', box(0.0155, 0.0105, 0.006, 0.003), { at: [s * 0.112 + x, 0.003 + y, -0.0125] });
    },
    knob(k, spec) { CARS.a4.knob(k, spec); },
  },
  r34: {
    own: true, // ceasurile și ecranul rămân cele din r34.js
    paint: { soft: 0x26282d, soft2: 0x2a2c32, side: 0x1b1d23, stitch: 0xb01818, decor: 0x8f8c86 },
    board(k) { // gurile de aer, climatizarea cu butonul portocaliu, casetofonul, buzunarul
      const B = new Board(k, ...R34S), a = '#ffb45c'; B.add('soft2', box(0.272, 0.142, 0.014, 0.008, 3), 0, 0.082, 0.0062).add('decor', slab([[0.132, -0.165], [0.136, 0.012], [-0.136, 0.012], [-0.132, -0.165]], 0.012, 0.003), 0, 0, 0.001);
      B.vent(0.079, 0.116, 0.1, 0.054, 6).vent(-0.029, 0.116, 0.1, 0.054, 6).add('soft', box(0.036, 0.054, 0.01, 0.004), -0.107, 0.116, -0.001).key(-0.107, 0.116, 0.023, 0.046, '△', 0.012, '#ff4a30', 'piano');
      B.win(0, 0.051, 0.25, 0.062, 'piano').win(0.026, 0.066, 0.146, 0.018).text('22.5°  AUTO', 0.026, 0.066, 0.0115, a).row(0.026, 0.0485, 5, 0.0295, 0.0265, 0.0105, ['✣', '▲', 'MODE', 'AUTO', '⟲'], 0.0055, a).row(0.026, 0.0345, 5, 0.0295, 0.0265, 0.0105, ['▥', '▼', 'A/C', 'OFF', '▤'], 0.0055, a).key(0.112, 0.0485, 0.02, 0.0105, '⛆', 0.006, a).key(0.112, 0.0345, 0.02, 0.0105, '▥', 0.006, a).knob(-0.094, 0.05, 0.0185, { ring: 'gloss', m: 'alu', h: 0.02 }).text((g, x, y, R) => { g.lineWidth = 0.004 * R; for (const [p, q, c] of [[0.8, 1.45, '#3f94ea'], [1.55, 2.2, '#ff6a20']]) { g.strokeStyle = c; g.beginPath(); g.arc(x, y, 0.0232 * R, p * PI, q * PI); g.stroke(); } }, -0.094, 0.05, 0.01);
      B.win(0, -0.021, 0.228, 0.054, 'gloss').win(0.06, -0.008, 0.075, 0.018, 'piano').text('FM 98.4', 0.06, -0.008, 0.0105, '#5cc8ff').add('dark', box(0.09, 0.009, 0.002, 0.0008, 1), -0.035, -0.0055, -0.0055).row(0.018, -0.0245, 7, 0.0225, 0.02, 0.0085, ['◂◂', '▸▸', 'PROG', '1', '2', '3', 'TAPE'], 0.0045, '#8fd4ff').row(0.018, -0.0375, 7, 0.0225, 0.02, 0.0085, ['▲', '▼', '■', '4', '5', '6', 'CD'], 0.0045, '#8fd4ff').knob(-0.091, -0.024, 0.0112, { m: 'alu', h: 0.013 });
      B.add('dark', box(0.224, 0.046, 0.008, 0.004), 0, -0.075, -0.0015).add('gloss', box(0.224, 0.004, 0.018, 0.0015), 0, -0.099, -0.006).add('decor', box(0.15, 0.04, 0.008, 0.007, 3), -0.028, -0.131, -0.0035).add('dark', box(0.155, 0.045, 0.004, 0.007, 3), -0.028, -0.131, -0.001); return B;
    },
    interior(k, spec) {
      const F = far(spec), b = (x) => [smooth(0.09, 0.16, x) * (1 - smooth(0.565, 0.645, x)), 1.05 * Math.max(0, Math.abs(x - 0.355) - 0.08) ** 1.6];
      sweep(k, 'soft', 0.74, -0.74, b, [[F, 0.68], [F - 0.02, 0.915], [0.62, 0.94], [0.5, 0.945], [0.4, 0.948], [0.33, 0.935], [0.305, 0.915], [0.302, 0.88], [0.312, 0.845], [0.322, 0.835], [0.328, 0.82], [0.33, 0.78], [0.345, 0.72], [0.42, 0.62]], [[F, 0.68], [F - 0.02, 0.915], [0.62, 0.955], [0.46, 0.985], [0.28, 1.008], [0.232, 1.002], [0.222, 0.988], [0.232, 0.97], [0.335, 0.966], [0.34, 0.852], [0.29, 0.846], [0.27, 0.836], [0.276, 0.8], [0.4, 0.66]]);
      for (const s of [1, -1]) { k.add('soft2', box(0.115, 0.1, 0.03, 0.012, 3), { at: [s * 0.665, 0.875, 0.312] }); const v = new Board(k, [s * 0.665, 0.877, 0.294], 0.02); v.vent(0, 0, 0.078, 0.076, 8); }
      k.add('dark', box(0.5, 0.0035, 0.005, 0.001, 1), { at: [-0.42, 0.838, 0.313] }); k.add('soft2', box(0.5, 0.15, 0.035, 0.018, 4), { at: [-0.42, 0.75, 0.322], rot: [0.12, 0, 0] }); k.add('gloss', box(0.085, 0.022, 0.012, 0.006), { at: [-0.42, 0.802, 0.303], rot: [0.12, 0, 0] }); k.add('soft2', box(0.48, 0.15, 0.04, 0.016, 3), { at: [0.41, 0.72, 0.345], rot: [0.2, 0, 0] }); for (let i = 0; i < 3; i++) k.add('piano', box(0.026, 0.02, 0.012, 0.003), { at: [0.56 + i * 0.034, 0.785, 0.31], rot: [0.1, 0, 0] });
      const B = this.board(k); B.add('soft', box(0.312, 0.36, 0.11, 0.02, 4), 0, -0.02, 0.07);
      // ecranul multifuncțional, în locașul lui; joystickul rotund e în dreapta
      const mfd = (x, y, z) => ({ at: [x * Math.cos(0.12) + z * Math.sin(0.12), 0.998 + y, 0.4 - x * Math.sin(0.12) + z * Math.cos(0.12)], rot: [0, 0.12, 0] }); k.add('soft2', slab([[-0.134, -0.075], [-0.12, 0.05], [-0.11, 0.057], [0.11, 0.057], [0.12, 0.05], [0.134, -0.075]], 0.13, 0.006), mfd(-0.004, 0, -0.054)); k.add('piano', box(0.226, 0.104, 0.008, 0.008, 3), mfd(-0.005, 0, -0.0645)); k.add('soft2', box(0.236, 0.009, 0.03, 0.004, 3), mfd(-0.004, 0.0585, -0.072));
      k.add('gloss', cyl(0.0165, 0.006, 32), { ...mfd(-0.09, -0.022, -0.072), rot: [PI / 2, 0, -0.12] }); k.add('alu', cyl(0.0115, 0.01, 32), { ...mfd(-0.09, -0.022, -0.076), rot: [PI / 2, 0, -0.12] }); k.add('piano', cyl(0.006, 0.014, 20), { ...mfd(-0.09, -0.022, -0.079), rot: [PI / 2, 0, -0.12] }); k.add('piano', box(0.014, 0.01, 0.006, 0.002), mfd(-0.09, 0.012, -0.072)); for (let i = 0; i < 3; i++) k.add('piano', box(0.024, 0.006, 0.006, 0.0015), mfd(0.05 - i * 0.032, -0.0505, -0.071));
      // tunelul: rama argintie coboară din consolă și înconjoară burduful
      k.add('soft', box(0.27, 0.11, 0.62, 0.03, 4), { at: [0, 0.395, 0.03] }); k.add('soft', box(0.25, 0.17, 0.13, 0.03, 4), { at: [0, 0.52, 0.29], rot: [-0.5, 0, 0] }); k.add('decor', slab([[-0.112, -0.2], [-0.12, 0.13], [0.12, 0.13], [0.112, -0.2]], 0.006, 0.003), { at: [0, 0.452, 0.09], rot: [PI / 2 - 0.03, 0, 0] }); k.add('decor', box(0.228, 0.12, 0.008, 0.004), { at: [0, 0.516, 0.232], rot: [0.75, 0, 0] }); k.add('dark', box(0.128, 0.004, 0.17, 0.012), { at: [-0.012, 0.4595, 0.09] }); k.add('soft2', box(0.165, 0.14, 0.32, 0.035, 4), { at: [0, 0.46, -0.36] });
    },
    door: { insert: 'grey', pull: 'soft2', open: 'alu', keys: 4 },
    wheel(k) { // trei spițe late, cu butucul mare și rotund, cusătură roșie
      rim(k, 0.0182, true); web(k, 'leather', [[0, 0.056], [0.05, 0.05], [0.09, 0.036], [0.172, 0.034], [0.177, 0.01], [0.174, -0.02], [0.115, -0.024], [0.07, -0.046], [0.046, -0.09], [0.036, -0.13], [0.036, -0.17], [0, -0.177]], 0.012, 0.007, -0.006); for (const s of [-1, 1]) k.add('dark', box(0.0022, 0.05, 0.003, 0.0008, 1), { at: [s * 0.11, 0.006, -0.0128] }); k.add('dark', box(0.068, 0.0022, 0.003, 0.0008, 1), { at: [0, -0.142, -0.0128] });
      k.add('leather', new THREE.LatheGeometry([[0.062, 0], [0.061, 0.012], [0.056, 0.019], [0.044, 0.024], [0, 0.026]].map(V2), 48), { at: [0, 0, -0.008], rot: [-PI / 2, 0, 0] }); k.add('steel', new THREE.TorusGeometry(0.0255, 0.0024, 10, 44), { at: [0, 0, -0.034] }); k.add('badge', new THREE.CircleGeometry(0.0245, 36), { at: [0, 0, -0.0352], rot: [0, PI, 0] });
    },
    knob(k) { k.add('leather', new THREE.LatheGeometry([[0.054, 0], [0.047, 0.014], [0.048, 0.02], [0.034, 0.04], [0.035, 0.046], [0.02, 0.07], [0.014, 0.09]].map(V2), 24)); k.add('piano', cyl(0.0135, 0.022, 24), { at: [0, 0.098, 0] }); k.add('alu', new THREE.LatheGeometry([[0.0125, 0.108], [0.015, 0.113], [0.0225, 0.132], [0.0245, 0.147], [0.022, 0.159], [0.0135, 0.1665], [0, 0.168]].map(V2), 32)); },
  },
};
const weave = (draw, rep, n = 128) => { const t = canvasTex(n, n, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t; };
const cloth = { // stofele din mijlocul scaunelor
  m3: () => weave((g) => { g.fillStyle = '#17181a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#4c4d50'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = i * 32, y = j * 32; g.fillRect(x, y, 16, 16); for (let q = 0; q < 2; q++) { g.beginPath(); g.moveTo(x + 16 + q * 8, y + 8 - q * 8); g.lineTo(x + 24 + q * 8, y); g.lineTo(x + 24 + q * 8 - 0, y + 8); g.lineTo(x + 16, y + 16 - q * 4); g.fill(); g.beginPath(); g.moveTo(x, y + 16 + q * 8); g.lineTo(x + 8, y + 16 + q * 8); g.lineTo(x, y + 24 + q * 8); g.fill(); } } }, 12), // pepita
  e36: () => weave((g) => { g.fillStyle = '#222326'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) { g.fillStyle = `rgba(${(x + y) % 8 ? '96,100,108' : '20,20,22'},${0.15 + Math.random() * 0.3})`; g.fillRect(x, y, 3, 3); } g.fillStyle = 'rgba(70,78,96,.35)'; for (let i = 0; i < 4; i++) g.fillRect(i * 32, 0, 3, 128); }, 6),
  r34: () => weave((g) => { g.fillStyle = '#2a2d35'; g.fillRect(0, 0, 128, 128); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = i * 16 + (j % 2) * 8, y = j * 16 + 8; for (const d of [0, 128]) { g.fillStyle = '#474d59'; g.beginPath(); g.ellipse(x + 4 - d + 4, y, 5.5, 4, 0, 0, 7); g.ellipse(x + 8, y, 5.5, 4, 0, 0, 7); g.fill(); } } }, 9),
};
/** Materialele acestor habitacluri, puse peste cele ale mașinii. */
export function dashMaterials(m, spec) {
  const C = CARS[spec.id]; if (!C) return; const S = (o) => new THREE.MeshStandardMaterial(o), p = C.paint || {}, { look = {} } = spec;
  if (C.paint) Object.assign(m, { soft: S({ color: p.soft, roughness: 0.86, side: THREE.DoubleSide }), soft2: S({ color: p.soft2, roughness: 0.9 }), gloss: S({ color: 0x08090a, roughness: 0.25 }), piano: S({ color: 0x141517, roughness: 0.5 }), alu: S({ color: 0x94979b, roughness: 0.4, metalness: 0.75 }), dark2: S({ color: p.side, roughness: 0.95 }), stitch: S({ color: p.stitch, roughness: 0.7 }), decor: S({ color: p.decor ?? 0x1b1c1e, roughness: 0.42, metalness: 0.7 }) });
  if (cloth[spec.id]) m.grey = S({ map: cloth[spec.id](), roughness: 0.96 });
  for (const n of ['soft', 'soft2', 'dark2', 'leather', 'decor']) if (!m[n].map) { if (n === 'decor') continue; m[n].bumpMap = grain(); m[n].bumpScale = 0.45; }
  if (!C.paint && look.dash === undefined) { m.soft.color.setHex(0x252628); m.soft2.color.setHex(0x222326); }
  m.stripe = S({ map: canvasTex(96, 16, (g) => { g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, 96, 16); ['#3f8fd8', '#1b2c66', '#d8261c'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(18 + i * 20 + 8, 0); g.lineTo(18 + i * 20 + 28, 0); g.lineTo(18 + i * 20 + 20, 16); g.lineTo(18 + i * 20, 16); g.fill(); }); }), roughness: 0.5 });
  if (spec.id === 'r34') m.badge = S({ map: canvasTex(256, 256, (g) => { g.fillStyle = '#0b0b0d'; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#d9dcdf'; g.font = '900 92px Arial'; g.save(); g.translate(128, 84); g.scale(1.2, 0.8); g.fillText('GT', 0, 0); g.restore(); g.save(); g.translate(128, 168); g.scale(1.5, 1); g.fillText('R', 0, 0); g.restore(); }), roughness: 0.3, transparent: true });
  if (!C.own) m.gauge = S({ map: plate(PLATES[spec.id], spec.dial, false), emissiveMap: plate(PLATES[spec.id], spec.dial, true), roughness: 0.5, alphaTest: 0.5, emissive: 0xffffff, emissiveIntensity: 0.1 });
  if (!look.dials) m.needle.color.setHex(0xff3a10);
}
/** Piesele cerute de createCar, pentru mașinile de aici; `seat` e scaunul comun. */
export function dashTrim(spec, seat) {
  const C = CARS[spec.id]; if (!C) return null; const own = C.own;
  return {
    interior: (M) => { const k = new Kit(M); common(k, spec, { alu: own || spec.look?.sport }); C.interior(k, spec); seats(k, seat); rear(k, spec.look?.rear ?? 0, own); k.add('soft2', box(1.3, 0.62, 0.02, 0.006), { at: [0, 0.61, -1.36 + (spec.look?.rear ?? 0)], rot: [-0.38, 0, 0] }); if (spec.id === 'm3') { k.add('soft2', box(0.02, 0.66, 0.2, 0.008), { at: [0.735, 0.62, -0.53], both: true }); k.add('soft2', box(0.03, 0.2, 1.5, 0.01), { at: [0.745, 0.33, 0.1], both: true }); } if (!own) sides(k, spec); else { k.add('headliner', box(0.03, 0.2, 0.13, 0.012), { at: [0.71, 0.99, -0.57], both: true }); k.add('headliner', box(0.03, 0.22, 0.12, 0.012), { at: [0.69, 1.18, -0.56], both: true }); } return k; },
    door: (M) => { const k = new Kit(M); doorCard(k, spec, C.door); return k; },
    wheel: (M) => { const k = new Kit(M); C.wheel(k); return k.build(); },
    knob: (k) => C.knob(k, spec), con: () => C.board(null).glow(spec.look?.dials.glow || '#ffb070'), ...(own ? {} : { cluster: clusterOf(spec.id), screen: null }), ...(own ? { screen: r34Screen } : {}),
  };
}
export const DASHED = new Set(Object.keys(CARS));
