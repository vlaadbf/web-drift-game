// Blocurile de locuințe: șapte feluri, de la cele de cărămidă din anii '60 până la cele noi, fiecare cu travee, balcoane și intrări proprii.
import { LAYER as L } from './facades.js';
import { rng } from './textures.js';

const lerp = (a, b, t) => a + (b - a) * t, fract = (v) => v - Math.floor(v);
/** Aceeași alegere ca în materialul fațadelor: balcon deschis, închis cu termopan sau închis cu tâmplărie veche. */
export const closed = (u, k) => { let x = fract((u + 3) * 0.1234 + 0.37), y = fract((k + 3) * 0.4562 + 0.37); const d = x * (x + 45.32) + y * (y + 45.32); x += d; y += d; const v = fract(x * y); return v < 0.36 ? 0 : v < 0.74 ? 1 : 2; };

const GREY = [[206, 202, 192], [214, 206, 188], [198, 200, 198], [218, 208, 196], [208, 196, 176]], WARM = [[226, 206, 168], [218, 188, 152], [222, 214, 190], [206, 196, 170], [214, 178, 146]], WHITE = [[240, 238, 232], [232, 232, 230], [238, 230, 216]];
const BRIGHT = [[224, 142, 74], [122, 164, 112], [104, 146, 186], [206, 104, 84], [226, 186, 84], [150, 128, 166]], DARK = [[72, 76, 80], [104, 92, 80], [92, 98, 102]];
// traveele unei scări: F fereastră, m fereastră mică, B balcon, S casa scării cu intrarea la parter, N perete plin
const BAYS = [['F', 'B', 'S', 'B', 'F', 'm'], ['B', 'B', 'S', 'B', 'B', 'F'], ['F', 'B', 'F', 'S', 'F', 'B'], ['B', 'B', 'F', 'S', 'F', 'B', 'B'], ['F', 'B', 'S', 'B', 'F', 'F'], ['F', 'F', 'S', 'F', 'B', 'F'], ['B', 'F', 'F', 'S', 'F', 'B']];
export const NAMES = ['panouri', 'logii', 'turn', 'bulevard', 'reabilitat', 'cărămidă', 'nou'];

/** Felul blocului. Cele dintr-un cartier seamănă între ele; cartierele noi au mai multe blocuri de după 1990. */
export function kindOf(h) {
  if (h.kind !== undefined) return h.kind;
  const x = (h.box[0] + h.box[1]) / 2, z = (h.box[2] + h.box[3]) / 2, area = rng(Math.floor(x / 280) * 7919 + Math.floor(z / 280) * 104729 + 11), own = rng(h.id * 31 + 5), v = own() < 0.66 ? area() : own(), late = own();
  const sea = x > -2700 && x < -700 && z < -2700 && z > -16000, town = x > -6500 && x < 3000 && z > -9500 && z < 5600, fresh = sea ? 0.55 : town ? 0.1 : 0.16, pick = (L2) => { let s = v; for (const [k, p] of L2) if ((s -= p) < 0) return k; return L2[0][0]; };
  return h.kind = late < fresh ? 6 : h.fl < 4 ? (v < 0.3 ? 5 : v < 0.7 ? 0 : 4) : h.fl < 7 ? pick([[0, 0.42], [1, 0.25], [4, 0.26], [5, 0.07]]) : pick([[2, 0.34], [3, 0.3], [4, 0.2], [0, 0.16]]);
}

/** Culorile și cadrul comun al unui bloc, calculate o singură dată. */
export function look(h) {
  const k = kindOf(h), r = rng(h.id * 17 + 3), from = (l) => l[Math.floor(r() * l.length)], v = 0.93 + r() * 0.1, wall = (k === 5 ? [172, 120, 96] : from(k === 0 || k === 2 ? GREY : k === 4 || k === 6 ? WHITE : WARM)).map((c) => Math.min(255, c * v)), accent = k === 4 ? from(BRIGHT) : k === 6 ? from(DARK) : k === 3 ? from(WHITE) : k === 5 ? [226, 220, 206] : from(GREY.concat(WARM));
  let long = 0; h.P.forEach((p, i) => { const q = h.P[(i + 1) % h.P.length]; long = Math.max(long, Math.hypot(q[0] - p[0], q[1] - p[1])); });
  return { k, wall, accent, long, bays: BAYS[k], step: k === 6 ? 3.5 : k === 3 ? 3.3 : 3.05, win: k === 5 ? L.brickwin : k === 6 ? L.newwin : k === 4 ? L.smooth : L.panel, small: k === 5 ? L.brickwin : k === 6 || k === 4 ? L.smooth : L.small, balc: k === 6 ? L.newbalc : L.balcony, plain: k === 5 ? L.brick : L.plain };
}
/** Ce e pe fiecare travee a unui perete; capetele înguste sunt aproape oarbe, ca la blocurile adevărate. */
export function bays(h, s, i, l) {
  const m = Math.max(1, Math.round(l / s.step)); if (l < 5) return Array(m).fill('N');
  if (l < s.long * 0.62 && s.k !== 6 && s.k !== 2) return Array.from({ length: m }, (_, j) => j === (m >> 1) || (m > 5 && j % 3 === 1) ? 'm' : 'N');
  const n = s.bays.length, off = Math.max(0, Math.floor((m % n) / 2)); return Array.from({ length: m }, (_, j) => m < 4 ? (j & 1 ? 'B' : 'F') : s.bays[(((j - off) % n) + n) % n]);
}

/** Pereții: o fâșie pe travee, de la parter la atic. Întoarce traveele, ca balcoanele să cadă la locul lor. */
export function walls(b, h, s, { p, q, n, l, i, u, y0, top, fh, shop }) {
  const T = bays(h, s, i, l), m = T.length, at = (t) => [lerp(q[0], p[0], t / m), lerp(q[1], p[1], t / m)], c = (v, lay, k = 1) => [v[0] * k, v[1] * k, v[2] * k, lay];
  const strip = (j0, j1, y, Y, v0, v1, f) => { const e = at(j0), g = at(j1); b.quad([e[0], y, e[1]], [g[0], y, g[1]], [g[0], Y, g[1]], [e[0], Y, e[1]], n, [u + j0, v0, u + j1, v1], f); };
  for (let j = 0; j < m;) { // traveele la fel, una lângă alta, intră într-o singură fâșie
    let e = j + 1; while (e < m && T[e] === T[j]) e++; const t = T[j], g = y0 + fh, up = s.k === 6 && h.fl > 3 ? h.fl - 1 : h.fl;
    if (!shop) for (let a = j; a < e; a++) strip(a, a + 1, y0, g, 0, 1, t === 'S' ? c([255, 255, 255], L.door) : t === 'N' ? c(s.wall, s.plain, 0.9) : c(s.wall, t === 'm' ? s.small : s.win, 0.92));
    const lay = t === 'B' ? s.balc : t === 'S' ? L.stair : t === 'm' ? s.small : t === 'N' ? s.plain : s.win, tone = (s.k === 4 && (t === 'S' || t === 'N')) || (s.k === 1 && t === 'B') ? s.accent : s.wall;
    if (h.fl > 1) strip(j, e, g, y0 + up * fh, 1, up, c(tone, lay)); if (up < h.fl) strip(j, e, y0 + up * fh, top, up, h.fl, c(s.accent, t === 'N' ? L.plain : L.newwin)); j = e;
  }
  // lizene verticale la turnuri, brâie orizontale pe bulevard și la blocurile de cărămidă
  const ang = Math.atan2(n[0], n[2]), box = (t, y, w, H, d, f) => { const e = at(t); b.box(e[0] + n[0] * d / 2, y, e[1] + n[2] * d / 2, w, H, d, ang, f); };
  if (l > 6 && s.k === 2) for (let j = 0; j <= m; j += 1) if (T[j] !== 'B' || T[j - 1] !== 'B') box(j, y0 + fh, 0.28, top - y0 - fh, 0.24, s.accent);
  if (l > 6 && (s.k === 3 || s.k === 5)) for (let k = 1; k <= h.fl; k += s.k === 3 ? 1 : h.fl) box(m / 2, y0 + k * fh - 0.16, l, 0.22, 0.16, s.accent);
  if (l > 6 && s.k === 0) box(m / 2, top + 0.1, l, 0.4, 0.14, s.accent);
  return T;
}

/** Balcoanele adevărate și copertinele de la intrări, numai lângă jucător. */
export function balconies(b, h, s, T, { p, q, n, u, fh }) {
  const m = T.length, a = Math.atan2(n[0], n[1]), dx = (p[0] - q[0]) / m, dz = (p[1] - q[1]) / m, w = Math.hypot(dx, dz), d = s.k === 1 ? 0.75 : s.k === 6 ? 1.35 : 1.1, up = s.k === 6 && h.fl > 3 ? h.fl - 1 : h.fl;
  for (let j = 0; j < m; j++) {
    const x = q[0] + dx * (j + 0.5), z = q[1] + dz * (j + 0.5);
    if (T[j] === 'S') { b.box(x + n[0] * 0.7, h.y + 2.35, z + n[1] * 0.7, 2.3, 0.14, 1.4, a, [168, 166, 160]); b.box(x + n[0] * 0.6, h.y - 0.6, z + n[1] * 0.6, 1.9, 0.62, 1.2, a, [150, 148, 142]); continue; }
    if (T[j] !== 'B') continue;
    const W = s.k === 3 || s.k === 1 ? w : w * 0.94, X = x + n[0] * d / 2, Z = z + n[1] * d / 2, fx = x + n[0] * d, fz = z + n[1] * d, hx = dx / w * W / 2, hz = dz / w * W / 2;
    for (let k = 1; k < up; k++) {
      const y = h.y + k * fh, c = s.k === 6 || s.k === 4 ? (s.k === 4 ? 1 : 0) : closed(u + j, k), own = 0.94 + ((j * 7 + k * 5 + h.id) % 5) * 0.03, face = s.k === 6 ? [150, 170, 178] : s.k === 5 ? s.accent : c === 2 ? [190 * own, 184 * own, 168 * own] : (s.k === 1 || s.k === 4 ? s.accent : s.wall).map((v) => v * own);
      b.box(X, y - 0.13, Z, W, 0.15, d, a, [172, 170, 164]);
      if (s.k === 6) { const g = [[fx - hx, fz - hz], [fx + hx, fz + hz]]; b.quad([g[0][0], y + 0.06, g[0][1]], [g[1][0], y + 0.06, g[1][1]], [g[1][0], y + 1, g[1][1]], [g[0][0], y + 1, g[0][1]], [n[0], 0, n[1]], [0.1, 0.3, 0.45, 0.55], [205, 225, 230, L.newwin]); b.box(fx, y + 1, fz, W, 0.05, 0.06, a, [70, 74, 78]); continue; }
      b.box(fx - n[0] * 0.04, y, fz - n[1] * 0.04, W, 0.95, 0.08, a, face);
      const top = y + fh - 0.13, lay = c === 1 ? L.pvc : L.metal;
      for (const e of [-1, 1]) { const ex = x + hx * e, ez = z + hz * e, o = [dx / w * e, 0, dz / w * e], A = [ex, ez], F = [ex + n[0] * d, ez + n[1] * d], [g, f] = e > 0 ? [A, F] : [F, A]; b.quad([f[0], y, f[1]], [g[0], y, g[1]], [g[0], y + 0.95, g[1]], [f[0], y + 0.95, f[1]], o, [0, 0.4, 0.4, 0.8], [...face, L.plain]); if (c) b.quad([f[0], y + 0.95, f[1]], [g[0], y + 0.95, g[1]], [g[0], top, g[1]], [f[0], top, f[1]], o, [u + j, k + 0.36, u + j + 0.33, k + 0.95], [235, 235, 232, lay]); }
      if (c) b.quad([fx - hx, y + 0.95, fz - hz], [fx + hx, y + 0.95, fz + hz], [fx + hx, top, fz + hz], [fx - hx, top, fz - hz], [n[0], 0, n[1]], [u + j, k + 0.36, u + j + 1, k + 0.95], [238, 238, 235, lay]);
    }
  }
}
