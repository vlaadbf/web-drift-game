// Clădirile-simbol ale Constanței, construite din cod pe amprenta lor reală: Cazinoul, Moscheea Carol I, Catedrala și Muzeul de Istorie.
import * as THREE from 'three';
import { Kit } from './geo.js';
import { LAYER as L } from './facades.js';
import { snowOn } from './world.js';

const PI = Math.PI, B = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cy = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
let mats = null;

export function landmark(h, { M, fac, Buf, band, cap, night, height, S }) {
  const own = (o) => { const m = S(o); if (night) snowOn(m, 0.95); return m; };
  mats ||= { cream: own({ color: 0xf0e8d6, roughness: 0.8 }), slate: own({ color: 0x5b6468, roughness: 0.55, metalness: 0.3 }), brick: own({ color: 0xb9886a, roughness: 0.95 }), lead: own({ color: 0x4f7a6c, roughness: 0.5, metalness: 0.35 }), gold: S({ color: 0xd8a63a, roughness: 0.3, metalness: 0.8 }), pane: S({ color: 0x25343c, roughness: 0.08, metalness: 0.35, emissive: 0xffb866, emissiveIntensity: night ? 0.75 : 0 }), stone: M.stone, dark: M.dark, bronze: M.bronze };
  const G = new THREE.Group(), b = new Buf(), P = h.P, k = new Kit(mats), y = Math.max(...P.map((p) => height(p[0], p[1])));
  const walls = (Q, y0, floors, fh, layers, tint, step, low = y0) => Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], m = Math.max(1, Math.round(l / step)); if (low < y0) b.quad([q[0], low, q[1]], [p[0], low, p[1]], [p[0], y0, p[1]], [q[0], y0, q[1]], n, [0, 0, l / 3, 0.4], [...tint.map((v) => v * 0.85), L.plain]); for (let f = 0; f < floors; f++) b.quad([q[0], y0 + f * fh, q[1]], [p[0], y0 + f * fh, p[1]], [p[0], y0 + (f + 1) * fh, p[1]], [q[0], y0 + (f + 1) * fh, q[1]], n, [i * 9, f, i * 9 + m, f + 1], [...tint, l < step * 0.6 ? L.plain : layers[f] ?? layers[layers.length - 1]]); });
  // cadru local: u de-a lungul fațadei, v spre în afară
  const frame = (cx, cz, a) => { const c = Math.cos(a), s = Math.sin(a); return (m, g, u, dy, v, ry = 0, rx = 0, rz = 0) => k.add(m, g, { at: [cx + u * c + v * s, y + dy, cz - u * s + v * c], rot: [rx, a + ry, rz] }); };
  const low = Math.min(...P.map((p) => height(p[0], p[1]))) - 1;
  if (h.lm === 1) {
    // Cazinoul: corp crem cu ferestre în arc, terasă spre mare și marele vitraliu în formă de scoică pe ambele fețe
    const T = [246, 240, 226]; walls(P, y + 1.2, 2, 5.4, [L.arch, L.arch], T, 4.1, low); band(b, P, y + 6.4, y + 6.85, 0.35, [...T, L.plain]); band(b, P, y + 11.6, y + 12.5, 0.6, [...T, L.plain]); cap(b, P, y + 12.3, [150, 156, 160, L.flat], 0.12);
    const a = Math.atan2(21.5, 38.8), at = frame(1236.5, 1638.8, a); // u spre nord-est, v spre mare (sud-est)
    P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.floor(l / 0.75); for (let j = 0; j < n; j++) { const t = (j + 0.5) / n; k.add('cream', Cy(0.09, 0.14, 0.8, 7), { at: [p[0] + (q[0] - p[0]) * t, y + 12.9, p[1] + (q[1] - p[1]) * t] }); } k.add('cream', B(l, 0.16, 0.36), { at: [(p[0] + q[0]) / 2, y + 13.35, (p[1] + q[1]) / 2], rot: [0, Math.atan2(-(q[1] - p[1]), q[0] - p[0]), 0] }); k.add('cream', B(0.55, 1.6, 0.55), { at: [p[0], y + 13.1, p[1]] }).add('cream', new THREE.SphereGeometry(0.34, 10, 8), { at: [p[0], y + 14.2, p[1]] }); });
    at('cream', B(17, 11, 22), 0, 5.5, 0);
    for (const s of [1, -1]) {
      const z = s * 11.05, f = s > 0 ? 0 : PI; at('cream', new THREE.CylinderGeometry(8.5, 8.5, 1.2, 40, 1, false, -PI / 2, PI).rotateX(-PI / 2), 0, 11, z - s * 0.6); at('cream', new THREE.TorusGeometry(8.5, 0.35, 8, 40, PI), 0, 11, z); for (let i = 1; i < 12; i++) { const q = i / 12 * PI; at('cream', new THREE.SphereGeometry(0.42, 10, 8), Math.cos(q) * 7.85, 11 + Math.sin(q) * 7.85, z + s * 0.05); } at('cream', B(2.2, 2.4, 0.9), 0, 19.8, z - s * 0.4); at('cream', new THREE.SphereGeometry(0.6, 12, 10), 0, 21.4, z - s * 0.4); at('cream', new THREE.TorusGeometry(7.1, 0.5, 8, 36, PI), 0, 11, z + s * 0.1); at('cream', new THREE.TorusGeometry(6, 0.22, 6, 32, PI), 0, 11, z + s * 0.15);
      at('pane', new THREE.CircleGeometry(6.9, 40, 0, PI), 0, 11, z + s * 0.06, f); at('pane', B(13.6, 5.4, 0.1), 0, 8.2, z); at('cream', B(14.6, 0.5, 0.7), 0, 10.95, z + s * 0.1);
      for (let i = 1; i < 10; i++) { const q = i / 10 * PI; at('cream', B(0.17, 6.7, 0.2).translate(0, 3.45, 0).rotateZ(q - PI / 2), 0, 11, z + s * 0.16); } for (const u of [-6.8, -4.1, -1.4, 1.4, 4.1, 6.8]) at('cream', B(0.45, 5.6, 0.5), u, 8.2, z + s * 0.12);
      at('cream', new THREE.CircleGeometry(1.3, 24, 0, PI), 0, 11.2, z + s * 0.3, f); at('pane', B(4.2, 4.2, 0.1), 0, 3.1, z + s * 0.05); for (const u of [-2.4, 2.4]) at('cream', Cy(0.32, 0.38, 4.6, 14), u, 3.3, z + s * 0.9); at('cream', B(6.6, 0.5, 2), 0, 5.8, z + s * 0.6);
      for (const u of [-8.7, 8.7]) { at('cream', B(2.4, 17, 2.4), u, 8.5, z - s * 0.6); at('cream', B(2.9, 0.5, 2.9), u, 17.1, z - s * 0.6); at('slate', new THREE.SphereGeometry(1.25, 16, 10, 0, 2 * PI, 0, PI / 2), u, 17.3, z - s * 0.6); at('gold', new THREE.ConeGeometry(0.16, 1.9, 8), u, 19.3, z - s * 0.6); }
    }
    at('slate', new THREE.CylinderGeometry(8.2, 8.2, 21, 36, 1, false, -PI / 2, PI).rotateX(-PI / 2), 0, 11.05, 0); // acoperișul boltit
    for (const u of [-16, 16]) { at('cream', B(9, 4.2, 13), u, 14.3, 0); at('slate', new THREE.CylinderGeometry(3.2, 6.8, 3.2, 4, 1).rotateY(PI / 4).scale(1, 1, 1.35), u, 18, 0); for (const s of [1, -1]) { at('pane', new THREE.CircleGeometry(1.25, 24), u, 14.6, s * 6.56, s > 0 ? 0 : PI); at('cream', new THREE.TorusGeometry(1.3, 0.16, 8, 24), u, 14.6, s * 6.58); } }
  } else if (h.lm === 2) {
    // Moscheea Carol I: cărămidă și piatră în benzi, cupolă verzuie și minaretul de 47 m
    const T = [226, 206, 176]; walls(P, y + 0.6, 2, 6, [L.arch, L.old], T, 4.4, low); for (let i = 1; i < 6; i++) band(b, P, y + i * 2.1, y + i * 2.1 + 0.35, 0.06, [178, 112, 84, L.plain]); band(b, P, y + 12.3, y + 13.2, 0.45, [...T, L.plain]); cap(b, P, y + 13, [160, 156, 150, L.flat], 0.12);
    const cx = P.reduce((s, p) => s + p[0], 0) / 4, cz = P.reduce((s, p) => s + p[1], 0) / 4, a = Math.atan2(-(P[1][1] - P[0][1]), P[1][0] - P[0][0]), at = frame(cx, cz, a), c0 = P.reduce((m, p) => p[0] - p[1] < m[0] - m[1] ? p : m), mt = frame(c0[0] + (cx - c0[0]) * 0.16, c0[1] + (cz - c0[1]) * 0.16, a);
    at('stone', Cy(5.6, 5.6, 3.4, 16), 0, 14.6, 0); for (let i = 0; i < 16; i++) { const q = i / 16 * 2 * PI; at('pane', B(0.9, 1.9, 0.12), Math.cos(q) * 5.6, 14.7, Math.sin(q) * 5.6, -q + PI / 2); } at('lead', new THREE.SphereGeometry(5.7, 32, 16, 0, 2 * PI, 0, PI / 2).scale(1, 1.02, 1), 0, 16.3, 0); at('gold', Cy(0.06, 0.16, 2.6, 8), 0, 23.2, 0);
    for (const u of [-1, 1]) for (const v of [-1, 1]) { at('brick', B(2.6, 3, 2.6), u * 7.3, 14.4, v * 7); at('lead', new THREE.SphereGeometry(1.5, 16, 8, 0, 2 * PI, 0, PI / 2), u * 7.3, 15.9, v * 7); }
    mt('stone', B(4.6, 15, 4.6), 0, 7.5, 0); mt('brick', Cy(1.75, 2.05, 19, 16), 0, 24.2, 0); mt('stone', Cy(2.75, 1.8, 1.5, 16), 0, 34, 0); mt('stone', new THREE.TorusGeometry(2.65, 0.09, 6, 24).rotateX(PI / 2), 0, 35.6, 0); for (let i = 0; i < 16; i++) { const q = i / 16 * 2 * PI; mt('stone', Cy(0.05, 0.05, 0.9, 6), Math.cos(q) * 2.65, 35.2, Math.sin(q) * 2.65); }
    mt('brick', Cy(1.3, 1.4, 6.4, 16), 0, 37.8, 0); mt('stone', Cy(1.6, 1.4, 0.4, 16), 0, 41, 0); mt('lead', new THREE.ConeGeometry(1.55, 5, 16), 0, 43.7, 0); mt('gold', Cy(0.04, 0.1, 1.3, 6), 0, 46.6, 0); for (let i = 0; i < 6; i++) mt('stone', Cy(1.98 - i * 0.05, 2.0 - i * 0.05, 0.4, 16), 0, 17 + i * 2.9, 0);
  } else if (h.lm === 3) {
    // Catedrala Sfinții Petru și Pavel: cărămidă presată, turn cu trei trepte peste intrare
    const T = [222, 196, 158]; walls(P, y + 0.8, 2, 6.2, [L.old, L.arch], T, 4, low); for (const q of [3, 7, 11]) band(b, P, y + q, y + q + 0.3, 0.08, [190, 134, 100, L.plain]); band(b, P, y + 13, y + 13.8, 0.4, [...T, L.plain]); cap(b, P, y + 13.6, [150, 146, 140, L.flat], 0.12);
    const at = frame(1036.5, 1550.5, 0.25); at('slate', new THREE.CylinderGeometry(5.6, 5.6, 26, 4, 1).rotateY(PI / 4).rotateZ(PI / 2).scale(1, 0.55, 1), 0, 13.7, 0); const tw = frame(1026.5, 1552.5, 0.25);
    tw('brick', B(7.6, 20, 7.6), 0, 10, 0); tw('stone', B(8.2, 0.6, 8.2), 0, 20.2, 0); tw('brick', B(6.2, 8, 6.2), 0, 24.4, 0); tw('stone', B(6.8, 0.5, 6.8), 0, 28.6, 0); tw('brick', Cy(2.5, 2.6, 3.4, 8), 0, 30.4, 0); tw('slate', new THREE.SphereGeometry(2.8, 20, 12, 0, 2 * PI, 0, PI / 2).scale(1, 1.25, 1), 0, 32, 0); tw('gold', B(0.14, 2.2, 0.14), 0, 36.5, 0); tw('gold', B(1.1, 0.14, 0.14), 0, 36.9, 0);
    for (let i = 0; i < 4; i++) { const q = i * PI / 2; for (const [hh, r] of [[24.4, 3.13], [14, 3.83]]) { tw('pane', B(1.5, 3.4, 0.1), Math.sin(q) * r, hh, Math.cos(q) * r, q); tw('pane', new THREE.CircleGeometry(0.75, 18, 0, PI), Math.sin(q) * (r + 0.05), hh + 1.7, Math.cos(q) * (r + 0.05), q); } }
  } else {
    // Muzeul de Istorie (fosta primărie) și, în piața din fața lui, statuia lui Ovidiu
    const T = [240, 226, 196]; walls(P, y + 0.9, 3, 4.9, [L.arch, L.old, L.old], T, 3.9, low); band(b, P, y + 5.6, y + 6, 0.35, [...T, L.plain]); band(b, P, y + 15.2, y + 16.1, 0.65, [...T, L.plain]); cap(b, P, y + 16, [150, 146, 140, L.flat], 0.12);
    const cx = P.reduce((s, p) => s + p[0], 0) / 4, cz = P.reduce((s, p) => s + p[1], 0) / 4, u = [P[1][0] - P[0][0], P[1][1] - P[0][1]], a = Math.atan2(-u[1], u[0]), at = frame(cx, cz, a);
    const W = Math.hypot(...u), D2 = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]); at('slate', new THREE.CylinderGeometry(0.62, 0.72, 2.6, 4, 1).rotateY(PI / 4).scale(W * 0.96, 1, D2 * 0.96), 0, 17.3, 0);
    for (const s of [1, -1]) { at('stone', B(12, 17.4, 1.6), 0, 8.7, s * (D2 / 2 + 0.6)); for (let i = 0; i < 6; i++) at('cream', Cy(0.42, 0.5, 9.4, 14), -5 + i * 2, 10.6, s * (D2 / 2 + 1.7)); at('cream', B(13, 1.2, 2.6), 0, 15.8, s * (D2 / 2 + 1)); for (let i = 0; i < 5; i++) at('pane', B(1.1, 6.6, 0.1), -4 + i * 2, 10.4, s * (D2 / 2 + 1.42)); at('cream', new THREE.CylinderGeometry(6.4, 6.4, 1.2, 3, 1).rotateX(PI / 2).scale(1, 0.4, 1), 0, 17.6, s * (D2 / 2 + 0.9)); }
    at('cream', B(6.4, 8, 6.4), 0, 21, 0); at('cream', B(7, 0.6, 7), 0, 25.2, 0); at('slate', new THREE.CylinderGeometry(1.4, 4.4, 4.2, 4).rotateY(PI / 4), 0, 27.6, 0); at('gold', Cy(0.05, 0.12, 3, 6), 0, 31, 0); for (let i = 0; i < 4; i++) { const q = i * PI / 2; at('white2', new THREE.CircleGeometry(1.35, 28), Math.sin(q) * 3.23, 21.8, Math.cos(q) * 3.23, q); at('dark', B(0.12, 1, 0.05).translate(0, 0.45, 0), Math.sin(q) * 3.27, 21.8, Math.cos(q) * 3.27, q); at('dark', B(0.09, 0.8, 0.05).translate(0, 0.35, 0).rotateZ(-2), Math.sin(q) * 3.27, 21.8, Math.cos(q) * 3.27, q); }
    const st = statueSpot(P, height); k.add('stone', B(3.4, 0.5, 3.4), { at: [st[0], st[1] + 0.25, st[2]] }).add('stone', B(1.9, 2.8, 1.9), { at: [st[0], st[1] + 1.8, st[2]] }).add('stone', B(2.3, 0.25, 2.3), { at: [st[0], st[1] + 3.3, st[2]] }); const s = (g, dy, dx = 0, dz = 0, r = [0, 0, 0]) => k.add('bronze', g, { at: [st[0] + dx, st[1] + 3.4 + dy, st[2] + dz], rot: r }); s(Cy(0.3, 0.5, 1.5, 14), 0.8); s(Cy(0.36, 0.32, 0.8, 14), 1.8); s(new THREE.SphereGeometry(0.19, 14, 12), 2.48, 0, 0.05); s(Cy(0.09, 0.1, 0.75, 8), 1.95, 0.2, 0.22, [1.1, 0, -0.4]); s(Cy(0.09, 0.1, 0.8, 8), 1.7, -0.36, 0.05, [0.2, 0, 0.12]);
  }
  mats.white2 ||= S({ color: 0xf6f2e4, roughness: 0.6, emissive: 0xffe9bd, emissiveIntensity: night ? 1.2 : 0 });
  k.build(G); G.add(new THREE.Mesh(b.build(), fac)); return G;
}
/** Statuia lui Ovidiu stă în fața muzeului, spre nord-est. */
export const statueSpot = (P, height) => { const x = (P[0][0] + P[3][0]) / 2 + 17, z = (P[0][1] + P[3][1]) / 2 - 16; return [x, height(x, z), z]; };
