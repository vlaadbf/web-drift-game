// Decorul de la Ebisu: clădirile și tribunele reale (amprentele din OpenStreetMap), portalul, steagurile și automatele din padoc.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { lerp } from './geo.js';
import { canvasTexture } from './textures.js';

const PI = Math.PI;
export function japanDecor({ k, S, M, scene, map, F, height, wallS, inst, night, land }) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const lit = (o, e) => S({ ...o, emissive: 0xffffff, emissiveMap: o.map, emissiveIntensity: night ? e : 0.12 });
  // o placă orizontală cu forma poligonului, între două înălțimi; grow o lățește, pentru streșini
  const slab = (P, y0, y1, grow = 0) => {
    const c = P.reduce((a, p) => [a[0] + p[0] / P.length, a[1] + p[1] / P.length], [0, 0]);
    const Q = P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1; let nx = (p[1] - a[1]) / l1 + (b[1] - p[1]) / l2, nz = -(p[0] - a[0]) / l1 - (b[0] - p[0]) / l2; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; return [p[0] + nx * grow, p[1] + nz * grow]; });
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(Q.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false }); g.rotateX(-PI / 2); g.translate(0, y0, 0); return g;
  };
  const skins = ['wall', 'white', 'door', 'contA', 'wall'];
  land.houses.forEach(({ P, box }, n) => {
    const ys = P.map(([x, z]) => height(x, z)), lo = Math.min(...ys), hi = Math.max(...ys);
    let per = 0, area = Math.abs(THREE.ShapeUtils.area(P.map(([x, z]) => new THREE.Vector2(x, z)))); P.forEach((p, i) => { const q = P[(i + 1) % P.length]; per += Math.hypot(q[0] - p[0], q[1] - p[1]); });
    const stand = Math.min(...P.map(([x, z]) => Math.abs(x) < 185 && Math.abs(z) < 150 ? wallS(x, z) : 99)) < 22 && per * per / area > 34; // lungă și îngustă, lângă pistă: tribună
    if (stand) {
      // acoperiș pe stâlpi, în trepte, ca să urmeze panta
      P.forEach((p, i) => {
        const q = P[(i + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.round(L / 4)), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2;
        const nx = (q[1] - p[1]) / L, nz = -(q[0] - p[0]) / L, front = wallS(mx + nx, mz + nz) < wallS(mx - nx, mz - nz), a = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
        for (let j = 0; j < m; j++) {
          const t = (j + 0.5) / m, x = lerp(p[0], q[0], t), z = lerp(p[1], q[1], t), y = height(x, z), x0 = lerp(p[0], q[0], j / m), z0 = lerp(p[1], q[1], j / m);
          k.add('post', B(0.16, 5, 0.16), { at: [x0, height(x0, z0) + 2, z0] });
          if (front) k.add('post', B(L / m, 0.05, 0.05), { at: [x, y + 2.05, z], rot: [0, a, 0] }).add('post', B(L / m, 0.04, 0.04), { at: [x, y + 1.65, z], rot: [0, a, 0] }).add('concrete', B(L / m, 2.2, 0.3), { at: [x, y + 0.05, z], rot: [0, a, 0] });
          else k.add('door', B(L / m, 5.4, 0.12), { at: [x, y + 1.7, z], rot: [0, a, 0] });
        }
      });
      const len = Math.max(box[1] - box[0], box[3] - box[2]), m = Math.max(1, Math.round(len / 4)), ax = box[1] - box[0] > box[3] - box[2] ? 0 : 1;
      for (let j = 0; j < m; j++) {
        const u0 = box[ax * 2] + len * j / m, u1 = box[ax * 2] + len * (j + 1) / m, cut = clip(clip(P, ax, u0, 1), ax, u1, -1); if (cut.length < 3) continue;
        const y = cut.reduce((s, [x, z]) => s + height(x, z), 0) / cut.length; k.add('concrete', slab(cut, y - 1.5, y + 1.1)); k.add('roof', slab(cut, y + 4.45, y + 4.6, 0)); if (night && j % 3 === 1) { const c = cut.reduce((s, p) => [s[0] + p[0] / cut.length, s[1] + p[1] / cut.length], [0, 0]); k.add('lampLit', B(1.2, 0.06, 0.16), { at: [c[0], y + 4.38, c[1]] }); }
      }
      return;
    }
    const top = hi + (area > 140 ? 5.6 : area > 50 ? 3.6 : 2.7), skin = skins[n % skins.length];
    k.add(skin, slab(P, lo - 0.6, top)).add('roof', slab(P, top, top + 0.22, 0.45));
    // ferestre și uși pe laturile lungi
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 5) return; const a = Math.atan2(-(q[1] - p[1]), q[0] - p[0]), nx = -(q[1] - p[1]) / L, nz = (q[0] - p[0]) / L, m = Math.floor(L / 3.2);
      const s = land.built(p[0] + (q[0] - p[0]) / 2 + nx * 0.5, p[1] + (q[1] - p[1]) / 2 + nz * 0.5, 0.01) ? -1 : 1;
      for (let j = 0; j < m; j++) { const t = (j + 0.5) / m, x = lerp(p[0], q[0], t) + nx * s * 0.03, z = lerp(p[1], q[1], t) + nz * s * 0.03; if ((j + i) % 4 === 0) k.add('door', B(2.4, 2.6, 0.08), { at: [x, height(x, z) + 1.25, z], rot: [0, a, 0] }); else k.add('glass', B(1.7, 1, 0.08), { at: [x, top - 1.35, z], rot: [0, a, 0] }); }
    });
  });

  // portalul de start, perpendicular pe linia dreaptă
  const [sx, sz, sa] = map.start, dx = Math.cos(sa), dz = Math.sin(sa), y0 = height(sx, sz), sign = canvasTexture(1024, 128, (g) => { g.fillStyle = '#f3f1ea'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#b3140f'; g.fillRect(0, 0, 150, 128); g.fillRect(874, 0, 150, 128); g.fillStyle = '#14161a'; g.font = '900 84px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('南コース  MINAMI', 512, 68, 680); });
  M.sign = lit({ map: sign, roughness: 0.6 }, 0.5); const span = 16.6;
  for (const s of [1, -1]) { const x = sx - dz * s * span / 2, z = sz + dx * s * span / 2; k.add('red', B(0.4, 8, 0.4), { at: [x, height(x, z) + 2.6, z], rot: [0, -sa, 0] }); }
  k.add('dark', B(0.5, 1.5, span + 0.6), { at: [sx, y0 + 6.1, sz], rot: [0, -sa, 0] });
  for (const s of [1, -1]) k.add('sign', new THREE.PlaneGeometry(10.4, 1.3), { at: [sx + dx * s * 0.27, y0 + 6.1, sz + dz * s * 0.27], rot: [0, -sa + s * PI / 2, 0] });

  // steaguri nobori de-a lungul zidului, pe linia dreaptă și la ace
  const flagT = canvasTexture(256, 256, (g) => ['#b3140f', '#f4f4f2', '#123a7a', '#f0b400'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 64, 0, 64, 256); g.fillStyle = i % 2 ? '#111' : '#fff'; g.font = '900 46px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';[...['ドリフト', '南コース', '走行会！', '福島二本'][i]].forEach((ch, j) => g.fillText(ch, i * 64 + 32, 38 + j * 60)); }));
  const flags = [], fm = S({ map: flagT, side: THREE.DoubleSide, roughness: 0.85 });
  for (let i = 0; i < F.n; i += 7) { const p = F.S[i], straight = Math.hypot(p.x - sx, p.z - sz) < 46; if (!straight && Math.abs(p.k) < 0.05) continue; for (const s of [1, -1]) { const e = p.w + map.wall + 0.75, x = p.x + p.tz * s * e, z = p.z - p.tx * s * e, d = wallS(x, z) - map.wall; if (d > 0.45 && d < 1.2 && !land.built(x, z, 0.3)) flags.push([x, z, Math.atan2(p.tx, p.tz) + PI / 2 * 0.2, flags.length % 4]); } }
  const pole = mergeGeometries([new THREE.CylinderGeometry(0.018, 0.018, 2.9, 5).translate(0, 1.45, 0), new THREE.CylinderGeometry(0.01, 0.01, 0.56, 4).rotateX(PI / 2).translate(0, 2.82, 0.27)]); inst(pole, M.post, flags, (o, p) => { o.position.set(p[0], height(p[0], p[1]), p[1]); o.rotation.y = p[2]; }, false);
  for (let c = 0; c < 4; c++) { const g = new THREE.PlaneGeometry(0.52, 2.05, 4, 1), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) { p.setZ(i, Math.sin((p.getX(i) + 0.26) * 9) * 0.05); u.setX(i, (c + u.getX(i)) / 4); } g.rotateY(-PI / 2).translate(0, 1.76, 0.29); g.computeVertexNormals(); inst(g, fm, flags.filter((f) => f[3] === c), (o, p) => { o.position.set(p[0], height(p[0], p[1]), p[1]); o.rotation.y = p[2]; }); }

  // automate de băuturi în padoc
  const vend = canvasTexture(256, 256, (g) => { for (const [x, bg, fg] of [[0, '#c21a1a', '#fff'], [128, '#e9eaec', '#1b4fa0']]) { g.fillStyle = bg; g.fillRect(x, 0, 128, 256); g.fillStyle = '#f7fbff'; g.fillRect(x + 12, 14, 104, 128); for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) { g.fillStyle = ['#d33', '#2a7', '#26c', '#e90', '#333', '#7a4', '#a3c'][(r * 3 + c) % 7]; g.fillRect(x + 18 + c * 14, 22 + r * 40, 9, 28); } g.fillStyle = fg; g.font = '900 22px "Hiragino Sans", "Noto Sans JP", sans-serif'; g.textAlign = 'center'; g.fillText('つめた〜い', x + 64, 176, 104); g.fillStyle = '#15171a'; g.fillRect(x + 22, 205, 84, 30); } });
  M.vend = lit({ map: vend, roughness: 0.4 }, 0.85); const P = map.pad, ca = Math.cos(P.a), sn = Math.sin(P.a), pad = (u, v) => [P.x + u * ca - v * sn, P.z + u * sn + v * ca];
  for (let i = 0; i < 2; i++) { const [x, z] = pad(-9 + i * 1.15, P.hz + 1.1), y = height(x, z), g = new THREE.PlaneGeometry(1.02, 1.86), u = g.attributes.uv; for (let j = 0; j < 4; j++) u.setX(j, (i + u.getX(j)) / 2); k.add(i ? 'white' : 'red', B(1.04, 1.9, 0.74), { at: [x, y + 0.95, z], rot: [0, -P.a, 0] }); const [fx, fz] = pad(-9 + i * 1.15, P.hz + 0.72); k.add('vend', g, { at: [fx, y + 0.96, fz], rot: [0, -P.a + PI, 0] }); }
}

/** Taie un poligon cu dreapta coordonata[ax] = v, păstrând partea s. */
function clip(P, ax, v, s) {
  const o = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], a = (p[ax] - v) * s, b = (q[ax] - v) * s; if (a >= 0) o.push(p); if ((a >= 0) !== (b >= 0)) { const t = a / (a - b); o.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]); } }); return o;
}
