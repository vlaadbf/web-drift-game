// Ce se vede de la drum în afara orașului: poduri și rampe, cale ferată, garduri, semne de circulație, linii electrice și vii.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { LAYER as L } from './facades.js';
import { canvasTexture, rng } from './textures.js';

const PI = Math.PI, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/* ---------- poduri ---------- */
/** Tablierul drumurilor ridicate: asfalt, borduri, parapet, iar dedesubt piloni (pod) sau pereți până la pământ (rampă). */
export function deckMesh(c, { Buf, fac, deckM, height, fieldAt, inside }) {
  const top = new Buf(), b = new Buf(), con = [186, 184, 178, L.plain], steel = [150, 156, 160, L.plain], G = new THREE.Group();
  // parapetul se oprește unde se desprinde sau se lipește alt drum la aceeași înălțime
  const joined = (r, x, y, z) => c.decks.some((q) => { if (q === r) return false; for (let i = 1; i < q.P.length; i++) { const a = q.P[i - 1], b = q.P[i], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) < q.w + 0.5 && Math.abs(q.y[i - 1] + (q.y[i] - q.y[i - 1]) * t - y) < 1.6) return true; } return false; }) || (y - height(x, z) < 0.7 && fieldAt(x, z, 0) < 0.4);
  const box = (x, y, z, w, h, d, a, f) => { const k = Math.cos(a), s = Math.sin(a), P = (l, q, v) => [x + l * k + q * s, y + v, z - l * s + q * k], W = w / 2, D = d / 2; for (const [l0, q0, l1, q1, n, L2] of [[-W, D, W, D, [s, 0, k], w], [W, D, W, -D, [k, 0, -s], d], [W, -D, -W, -D, [-s, 0, -k], w], [-W, -D, -W, D, [-k, 0, s], d]]) b.quad(P(l0, q0, 0), P(l1, q1, 0), P(l1, q1, h), P(l0, q0, h), n, [0, 0, L2 / 3, h / 3], f); };
  for (const r of c.decks) {
    const { P, y, w } = r, N = P.map((_, i) => { const a = P[Math.max(0, i - 1)], e = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1; return [(e[1] - a[1]) / l, -(e[0] - a[0]) / l]; });
    for (let i = 1; i < P.length; i++) {
      const p = P[i - 1], q = P[i]; if (!inside((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) continue;
      const at = (k, o, h) => [P[k][0] + N[k][0] * o, y[k] + h, P[k][1] + N[k][1] * o], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = N[i], S0 = r.s[i - 1] * 0.36, S1 = r.s[i] * 0.36, f = [255, 255, 255, 0];
      top.quad(at(i - 1, -w, 0), at(i, -w, 0), at(i, w, 0), at(i - 1, w, 0), [0, 1, 0], [0, 0, 1, 1], f); const u = top.u.length - 8; top.u.splice(u, 8, w * 0.72, S0, w * 0.72, S1, 0, S1, 0, S0);
      // bandă dreaptă între două distanțe de ax și două înălțimi
      const bar = (o0, o1, h0, h1, col) => { const uv = [0, 0, l / 3, Math.max(0.1, (h1 - h0) / 3)]; b.quad(at(i - 1, o0, h1), at(i, o0, h1), at(i, o1, h1), at(i - 1, o1, h1), [0, 1, 0], uv, col); b.quad(at(i, o1, h0), at(i - 1, o1, h0), at(i - 1, o1, h1), at(i, o1, h1), [n[0], 0, n[1]], uv, col); b.quad(at(i - 1, o0, h0), at(i, o0, h0), at(i, o0, h1), at(i - 1, o0, h1), [-n[0], 0, -n[1]], uv, col); };
      const lo = Math.min(height(...p), height(...q)), deep = r.bridge ? -1 : Math.min(-0.2, lo - Math.min(y[i - 1], y[i]) - 0.6);
      for (const s of [1, -1]) { const e = at(i - 1, s * (w + 0.6), 0), g2 = at(i, s * (w + 0.6), 0); if (joined(r, (e[0] + g2[0]) / 2, (e[1] + g2[1]) / 2, (e[2] + g2[2]) / 2)) continue; const o = (a, e, h0, h1, col) => s > 0 ? bar(a, e, h0, h1, col) : bar(-e, -a, h0, h1, col); o(w, w + 0.75, deep, 0.16, con); if (r.bridge || y[i] - height(...q) > 1.2) { o(w + 0.55, w + 0.63, 0.94, 1.02, steel); o(w + 0.56, w + 0.62, 0.5, 0.56, steel); const m = at(i, s * (w + 0.59), 0.1); b.box(m[0], m[1], m[2], 0.08, 0.9, 0.08, 0, steel); } }
      if (r.bridge) { b.quad(at(i - 1, w, -1), at(i, w, -1), at(i, -w, -1), at(i - 1, -w, -1), [0, -1, 0], [0, 0.4, 1, 0.6], con); if (Math.floor(r.s[i] / 26) !== Math.floor(r.s[i - 1] / 26) && y[i] - height(...q) > 3) { const g = height(...q) - 1; box(q[0], g, q[1], w * 1.5, y[i] - 1 - g, 1.1, Math.atan2(-n[1], n[0]), con); } }
    }
  }
  if (!top.i.length) return null; for (const [q, m] of [[top, deckM], [b, fac]]) { const k = new THREE.Mesh(q.build(), m); k.receiveShadow = true; k.castShadow = q === b; k.layers.enable(1); G.add(k); } return G;
}

/* ---------- cale ferată ---------- */
export function railTexture() {
  return canvasTexture(256, 128, (g, w, h) => { const r = rng(4); for (let i = 0; i < 2600; i++) { const v = 90 + r() * 70; g.fillStyle = `rgb(${v},${v * 0.96},${v * 0.9})`; g.fillRect(r() * 256, r() * 128, 5, 4); } g.fillStyle = '#8d877c'; for (const y of [18, 82]) g.fillRect(38, y, 180, 24); g.fillStyle = '#4a3a30'; for (const x of [66, 180]) g.fillRect(x - 3, 0, 16, 128); g.fillStyle = '#c4c2be'; for (const x of [66, 180]) g.fillRect(x, 0, 8, 128); }, { repeat: true });
}
export function railMesh(c, height, m, CH) {
  const p = [], u = [], idx = []; let deck = false;
  for (const { P, y } of c.rails) { let s = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.01) continue; const n = Math.max(1, Math.ceil(l / 8)), nx = (b[1] - a[1]) / l * 1.6, nz = -(b[0] - a[0]) / l * 1.6; for (let k = 0; k < n; k++) { const e = [k / n, (k + 1) / n].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, t]), mx = (e[0][0] + e[1][0]) / 2 - c.x0, mz = (e[0][1] + e[1][1]) / 2 - c.z0; if (mx < 0 || mz < 0 || mx >= CH || mz >= CH) continue; const o = p.length / 3; for (const [x, z, t] of e) for (const d of [1, -1]) { p.push(x + nx * d, (y ? y[i - 1] + (y[i] - y[i - 1]) * t : height(x, z)) + 0.07, z + nz * d); u.push(d > 0 ? 0 : 1, (s + l * t) / 1.3); } idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } s += l; } }
  if (!p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.receiveShadow = true; return o;
}

/* ---------- garduri ---------- */
const SHEET = [[122, 40, 34], [52, 84, 60], [98, 66, 46], [70, 82, 96], [150, 148, 140]];
export function fenceMesh(list, height, Buf, fac) {
  const b = new Buf(); list.forEach(([x, z, a, l, kind, gate], n) => {
    const cx = Math.cos(a) * l / 2, cz = -Math.sin(a) * l / 2, y = Math.min(height(x + cx, z + cz), height(x - cx, z - cz)) - 0.08, col = SHEET[(kind + Math.abs(Math.round(x + z)) % 2) % 5], con = [196, 192, 182];
    b.box(x + cx, y, z + cz, 0.18, 1.85, 0.18, a, kind === 2 ? [110, 86, 62] : con);
    if (gate) { b.box(x, y + 0.12, z, l - 0.3, 1.55, 0.06, a, col, L.hall); return; }
    if (kind === 0) { b.box(x, y, z, l, 1.6, 0.08, a, con); for (const h of [0.5, 1.05]) b.box(x, y + h, z, l, 0.05, 0.12, a, [170, 166, 158]); } else if (kind === 1) { b.box(x, y, z, l, 0.42, 0.2, a, con); b.box(x, y + 0.42, z, l, 1.15, 0.05, a, col, L.hall); } else if (kind === 2) { for (let k = 0; k < 9; k++) { const t = (k + 0.5) / 9 - 0.5; b.box(x + cx * 2 * t, y, z + cz * 2 * t, l / 9 * 0.72, 1.25 + (k % 2) * 0.08, 0.04, a, [142, 112, 80]); } for (const h of [0.35, 0.95]) b.box(x, y + h, z, l, 0.09, 0.05, a, [120, 94, 68]); } else if (kind === 3) { b.box(x, y, z, l, 1.45, 0.2, a, [228, 216, 190]); b.box(x, y + 1.45, z, l, 0.08, 0.32, a, [160, 84, 62]); } else { b.box(x, y, z, l, 0.4, 0.18, a, con); for (let k = 0; k < 14; k++) { const t = (k + 0.5) / 14 - 0.5; b.box(x + cx * 2 * t, y + 0.4, z + cz * 2 * t, 0.03, 1.05, 0.03, a, [44, 46, 48]); } b.box(x, y + 1.36, z, l, 0.05, 0.05, a, [44, 46, 48]); }
  });
  if (!b.i.length) return null; const m = new THREE.Mesh(b.build(), fac); m.castShadow = m.receiveShadow = true; return m;
}

/* ---------- semne de circulație ---------- */
const LIMITS = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130], COLS = 8, CELL = 128;
const limitAt = (v) => 8 + LIMITS.reduce((m, q, i) => Math.abs(q - v) < Math.abs(LIMITS[m] - v) ? i : m, 0);
function atlas() {
  return canvasTexture(COLS * CELL, 4 * CELL, (g) => {
    g.clearRect(0, 0, COLS * CELL, 4 * CELL); const cell = (n, f) => { g.save(); g.translate((n % COLS) * CELL + 64, Math.floor(n / COLS) * CELL + 64); f(); g.restore(); }, poly = (P, c) => { g.fillStyle = c; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill(); }, disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }, text = (t, s, c, y = 3) => { g.fillStyle = c; g.font = `800 ${s}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, y); };
    const oct = (r) => Array.from({ length: 8 }, (_, i) => [Math.cos((i + 0.5) * PI / 4) * r, Math.sin((i + 0.5) * PI / 4) * r]), tri = (r, up) => [-90, 30, 150].map((d) => [Math.cos(d * PI / 180) * r, Math.sin(d * PI / 180) * r * up]);
    cell(0, () => { poly(oct(62), '#fff'); poly(oct(57), '#c8141e'); text('STOP', 38, '#fff'); });
    cell(1, () => { g.translate(0, -12); poly(tri(70, -1), '#c8141e'); poly(tri(40, -1), '#fff'); });
    cell(2, () => { g.rotate(PI / 4); g.fillStyle = '#fff'; g.fillRect(-43, -43, 86, 86); g.fillStyle = '#111'; g.fillRect(-40, -40, 80, 80); g.fillStyle = '#fff'; g.fillRect(-38, -38, 76, 76); g.fillStyle = '#f4b400'; g.fillRect(-27, -27, 54, 54); });
    cell(4, () => { g.fillStyle = '#fff'; g.fillRect(-58, -58, 116, 116); g.fillStyle = '#1550a8'; g.fillRect(-54, -54, 108, 108); poly([[0, -46], [46, 40], [-46, 40]], '#fff'); g.strokeStyle = '#111'; g.lineWidth = 7; g.lineCap = 'round'; g.fillStyle = '#111'; g.beginPath(); g.arc(2, -16, 6, 0, 7); g.fill(); g.beginPath(); g.moveTo(1, -8); g.lineTo(-2, 10); g.lineTo(-13, 26); g.moveTo(-2, 10); g.lineTo(11, 26); g.moveTo(-11, 5); g.lineTo(0, -4); g.lineTo(11, 5); g.stroke(); g.fillRect(-32, 31, 64, 4); });
    cell(7, () => { disc(60, '#fff'); disc(56, '#c8141e'); g.fillStyle = '#fff'; g.fillRect(-40, -10, 80, 20); });
    for (const [n, s] of [[5, 1], [6, -1]]) cell(n, () => { g.translate(0, 14); poly(tri(72, 1), '#c8141e'); poly(tri(47, 1), '#fff'); g.scale(s, 1); g.strokeStyle = '#111'; g.lineWidth = 9; g.beginPath(); g.moveTo(8, 20); g.lineTo(8, 4); g.quadraticCurveTo(8, -8, -6, -10); g.stroke(); poly([[-6, -21], [-6, 1], [-20, -10]], '#111'); });
    LIMITS.forEach((v, i) => cell(8 + i, () => { disc(61, '#fff'); disc(58, '#c8141e'); disc(43, '#fff'); text(v, v > 99 ? 42 : 52, '#111'); }));
  });
}
const NAMES = 24, nameSlots = new Map(); let nameC = null, nameT = null, slot = 0, mats = null;
/** Tăblița cu numele localității: albă cu chenar la intrare, tăiată cu roșu la ieșire. */
function nameCell(name, out) {
  const key = name + out; if (nameSlots.has(key)) return nameSlots.get(key); const n = slot++ % NAMES; for (const [k, v] of nameSlots) if (v === n) nameSlots.delete(k); nameSlots.set(key, n);
  const g = nameC.getContext('2d'), x = (n % 2) * 512, y = (n >> 1) * 128; g.fillStyle = '#fff'; g.fillRect(x, y, 512, 128); g.strokeStyle = '#111'; g.lineWidth = 7; g.strokeRect(x + 10, y + 10, 492, 108); g.fillStyle = '#111'; g.font = '700 60px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, x + 256, y + 68, 460); if (out) { g.strokeStyle = '#c8141e'; g.lineWidth = 11; g.beginPath(); g.moveTo(x + 18, y + 110); g.lineTo(x + 494, y + 18); g.stroke(); } nameT.needsUpdate = true; return n;
}
export function signMesh(list, height, night) {
  if (!mats) { nameC = document.createElement('canvas'); nameC.width = 1024; nameC.height = 128 * NAMES / 2; nameT = new THREE.CanvasTexture(nameC); nameT.colorSpace = THREE.SRGBColorSpace; nameT.anisotropy = 4; const t = atlas(), M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.45, ...o }), glow = night ? 0.35 : 0.06; mats = { plate: M({ map: t, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow }), name: M({ map: nameT, emissive: 0xffffff, emissiveMap: nameT, emissiveIntensity: glow }), grey: M({ color: 0x8c9194, metalness: 0.5 }) }; }
  const parts = { plate: [[], [], [], []], name: [[], [], [], []] }, grey = [], G = new THREE.Group();
  const quad = (k, C, n, uv) => { const [p, m, u, ix] = parts[k], o = p.length / 3; C.forEach((v) => { p.push(...v); m.push(n[0], 0, n[1]); }); u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const [x, z, a, kind, val] of list) {
    const n = [Math.sin(a), Math.cos(a)], rx = n[1], rz = -n[0], y = height(x, z), town = kind === 5 || kind === 6, w = town ? 0.95 : 0.36, h = town ? 0.24 : 0.36, cy = y + (town ? 2.15 : 2.35);
    const plate = (off, W, H, Y) => [[x + n[0] * off - rx * W, Y - H, z + n[1] * off - rz * W], [x + n[0] * off + rx * W, Y - H, z + n[1] * off + rz * W], [x + n[0] * off + rx * W, Y + H, z + n[1] * off + rz * W], [x + n[0] * off - rx * W, Y + H, z + n[1] * off - rz * W]];
    if (town) { const s = nameCell(val, kind === 6), u = (s % 2) / 2, v = 1 - (s >> 1) / (NAMES / 2); quad('name', plate(0.05, w, h, cy), n, [u, v - 2 / NAMES, u + 0.5, v]); } else { const c = kind === 3 ? limitAt(val) : kind === 8 ? 5 : kind === 9 ? 6 : kind, u = (c % COLS) / COLS, v = 1 - Math.floor(c / COLS) / 4; quad('plate', plate(0.05, w, h, cy), n, [u, v - 0.25, u + 1 / COLS, v]); }
    for (const l of town ? [-0.7, 0.7] : [0]) grey.push(new THREE.CylinderGeometry(0.032, 0.032, cy - y + 0.3, 6).translate(x + rx * l, y + (cy - y + 0.3) / 2 - 0.15, z + rz * l)); if (town || kind === 3 || kind === 7) grey.push((town ? B(w * 2, h * 2, 0.02) : new THREE.CylinderGeometry(h * 0.93, h * 0.93, 0.02, 18).rotateX(PI / 2)).rotateY(a).translate(x + n[0] * 0.035, cy, z + n[1] * 0.035));
  }
  for (const [k, [p, n, u, ix]] of Object.entries(parts)) if (p.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); G.add(new THREE.Mesh(g, mats[k])); }
  const m = new THREE.Mesh(mergeGeometries(grey), mats.grey); m.castShadow = true; G.add(m); return G;
}

/* ---------- linii electrice ---------- */
let tower = null;
const towerGeo = () => { // stâlp cu zăbrele: patru picioare, trei console, contravântuiri
  const g = [], rod = (a, b, t = 0.12) => { const d = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a)), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.push(B(t, l, t).translate(0, l / 2, 0).applyQuaternion(q).translate(...a)); };
  const H = [0, 7, 13, 18, 22], W = [2.6, 1.75, 1.15, 0.75, 0.6]; for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { const c = (n, j) => [[W[n], W[n]], [-W[n], W[n]], [-W[n], -W[n]], [W[n], -W[n]]][j % 4], a = c(k, i), b = c(k + 1, i), d = c(k + 1, i + 1); rod([a[0], H[k], a[1]], [b[0], H[k + 1], b[1]], 0.16); rod([a[0], H[k], a[1]], [d[0], H[k + 1], d[1]], 0.08); }
  rod([0, 22, 0], [0, 29, 0], 0.5); for (const [y, l] of [[21.5, 5.2], [25, 4], [28, 3]]) { rod([-l, y, 0], [l, y, 0], 0.2); rod([-l, y, 0], [0, y + 1.6, 0], 0.09); rod([l, y, 0], [0, y + 1.6, 0], 0.09); } return mergeGeometries(g);
};
export function pylons(t, W, height, night) {
  tower ||= { big: towerGeo(), pole: mergeGeometries([new THREE.CylinderGeometry(0.12, 0.2, 9.6, 7).translate(0, 4.8, 0), B(2.2, 0.12, 0.12).translate(0, 9.1, 0)]), steel: new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.6, metalness: 0.4 }), concrete: new THREE.MeshStandardMaterial({ color: 0xa29d92, roughness: 0.95 }), wire: new THREE.LineBasicMaterial({ color: night ? 0x050506 : 0x30343a, transparent: true, opacity: 0.75 }) };
  const G = new THREE.Group(), feet = [], seen = new Map(), line = []; G.position.set(t.x0, 0, t.z0);
  for (let i = 0; i < W.length; i += 5) {
    const a = [W[i] / 10, W[i + 1] / 10], b = [W[i + 2] / 10, W[i + 3] / 10], k = W[i + 4], ang = Math.atan2(b[0] - a[0], b[1] - a[1]), ya = height(a[0] + t.x0, a[1] + t.z0), yb = height(b[0] + t.x0, b[1] + t.z0), key = W[i] + '_' + W[i + 1]; if (!seen.has(key)) seen.set(key, [a[0], ya, a[1], ang, k]);
    const c = Math.cos(ang), s = -Math.sin(ang), L2 = Math.hypot(b[0] - a[0], b[1] - a[1]), sag = k ? L2 * L2 / 9000 : L2 * L2 / 5200; for (const [o, y] of k ? [[-5, 20.6], [5, 20.6], [-3.8, 24.1], [3.8, 24.1], [-2.8, 27.1], [2.8, 27.1]] : [[-0.95, 9.2], [0, 9.3], [0.95, 9.2]]) { const n = k ? 10 : 5, q = (u) => [a[0] + (b[0] - a[0]) * u + c * o, ya + (yb - ya) * u + y - sag * 4 * u * (1 - u), a[1] + (b[1] - a[1]) * u + s * o]; for (let j = 0; j < n; j++) line.push(...q(j / n), ...q((j + 1) / n)); }
  }
  const o = new THREE.Object3D(); for (const k of [1, 0]) { const T = [...seen.values()].filter((p) => p[4] === k); if (!T.length) continue; const I = new THREE.InstancedMesh(k ? tower.big : tower.pole, k ? tower.steel : tower.concrete, T.length); T.forEach((p, i) => { o.position.set(p[0], p[1] - 0.2, p[2]); o.rotation.y = p[3]; o.updateMatrix(); I.setMatrixAt(i, o.matrix); if (k) for (const u of [2.6, -2.6]) for (const v of [2.6, -2.6]) feet.push([p[0] + t.x0 + Math.cos(p[3]) * u + Math.sin(p[3]) * v, p[2] + t.z0 - Math.sin(p[3]) * u + Math.cos(p[3]) * v, 0.2]); else feet.push([p[0] + t.x0, p[2] + t.z0, 0.2]); }); I.computeBoundingSphere(); I.castShadow = true; G.add(I); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(line, 3)); const l = new THREE.LineSegments(g, tower.wire); l.userData.own = true; G.add(l); G.userData.feet = feet; return G;
}

/** Un butuc de vie lung de 4 m: frunze pe spalier. */
export function vineGeometry() {
  const r = rng(12), g = []; for (let i = 0; i < 9; i++) { const p = new THREE.PlaneGeometry(1.25, 1.15); p.rotateY((r() - 0.5) * 1.1); p.rotateX((r() - 0.5) * 0.5); p.translate(-1.8 + i * 0.45, 0.75 + r() * 0.5, (r() - 0.5) * 0.3); const n = p.attributes.normal; for (let j = 0; j < 4; j++) n.setXYZ(j, 0, 0.8, j & 1 ? 0.6 : -0.6); g.push(p); } return mergeGeometries(g);
}
