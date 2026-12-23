// Cursa pe stradă: liniile de start și de sosire, urmele de cauciuc, bannerul, gardurile și publicul de pe margine.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { Kit } from './geo.js';
import { canvasTexture, rng } from './textures.js';
import { snowOn } from './world.js';

const PI = Math.PI, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

export function raceDecor({ world, scene, map, night }) {
  const S = map.strip, end = S.start + S.length, mid = world.nearest(S.start, 0, 3), half = mid?.r.w ?? 4.9, r = rng(31), G = new THREE.Group(), h = world.height;
  const Std = (o) => new THREE.MeshStandardMaterial(o), M = { post: Std({ color: 0x8b9095, roughness: 0.45, metalness: 0.7 }), red: Std({ color: 0xa31a12, roughness: 0.5 }), white: Std({ color: 0xdcdbd6, roughness: 0.6 }) };
  if (night) for (const m of [M.red, M.white]) snowOn(m, 0.7); const k = new Kit(M);

  // vopsea pe asfalt: linia de start pe fiecare culoar, tabla de șah la sosire
  const quad = (x0, x1, z0, z1, y = 0.024) => new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2), white = [], black = [], lw = Math.min(1.6, S.lanes[0] - 0.15);
  for (const z of S.lanes) white.push(quad(S.start - 0.12, S.start + 0.12, z - lw, z + lw), quad(S.start - 0.95, S.start - 0.88, z - lw, z + lw));
  const n = Math.floor(half * 4) - 1; for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) { const z = (j - n / 2) * 0.5; ((i + j) % 2 ? black : white).push(quad(end + i * 0.5, end + i * 0.5 + 0.5, z, z + 0.5)); }
  const paint = (color, o = {}) => Std({ color, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...o });
  const lay = (list, m, order) => { const o = new THREE.Mesh(mergeGeometries(list), m); o.receiveShadow = true; o.renderOrder = order; G.add(o); };
  lay(white, paint(night ? 0xb9bcc0 : 0xc9c8c2), 5.4); lay(black, paint(0x0c0c0d), 5.4);
  // cauciucul lăsat la plecare: două dungi pe culoar, tari la linie și tot mai slabe spre 150 m
  const rub = canvasTexture(256, 32, (g) => { const q = g.createLinearGradient(0, 0, 256, 0); [[0, 'rgba(8,8,9,0)'], [0.03, 'rgba(8,8,9,.9)'], [0.3, 'rgba(8,8,9,.62)'], [1, 'rgba(8,8,9,0)']].forEach(([a, c]) => q.addColorStop(a, c)); g.fillStyle = q; g.fillRect(0, 0, 256, 32); g.globalCompositeOperation = 'destination-in'; const v = g.createLinearGradient(0, 0, 0, 32); [[0, 'rgba(0,0,0,0)'], [0.25, '#000'], [0.75, '#000'], [1, 'rgba(0,0,0,0)']].forEach(([a, c]) => v.addColorStop(a, c)); g.fillStyle = v; g.fillRect(0, 0, 256, 32); });
  const marks = []; for (const z of S.lanes) for (const t of [-0.71, 0.71]) marks.push(quad(S.start - 9, S.start + 150, z + t - 0.2, z + t + 0.2, 0.02));
  lay(marks, paint(0xffffff, { map: rub, transparent: true, depthWrite: false, roughness: 0.42, polygonOffsetFactor: -3, polygonOffsetUnits: -3, opacity: night ? 0.7 : 0.9 }), 5.3);

  // bannerul de sosire, întins peste drum între doi stâlpi
  const cloth = canvasTexture(1024, 96, (g) => { g.fillStyle = '#b3140f'; g.fillRect(0, 0, 1024, 96); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f3f1ec'; for (const x of [0, 1024 - 192]) if (i < 8) g.fillRect(x + i * 24, j * 24, 24, 24); } g.fillStyle = '#fff'; g.font = 'italic 900 54px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const x of [310, 714]) g.fillText('SOSIRE', x, 52); /* de două ori: la mijloc, pe ecran, e cronometrul */ });
  const W = half + 1.1; for (const s of [1, -1]) k.add('post', new THREE.CylinderGeometry(0.05, 0.07, 6.3, 8), { at: [end, h(end, s * W) + 3.1, s * W] });
  { const p = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, W * 0.19, 16, 1), Std({ map: cloth, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xffffff, emissiveMap: cloth, emissiveIntensity: night ? 0.35 : 0.1 })), q = p.geometry.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) - 0.28 * (1 - (q.getX(i) / W) ** 2)); p.position.set(end, 5.6, 0); p.rotation.y = -PI / 2; p.castShadow = !night; G.add(p); }

  // garduri mobile pe trotuar, cu întreruperi unde intră alte străzi
  const side = half + 0.75, fence = (x, s) => { const z = s * side, y = h(x, z) + 0.1; for (const q of [0.15, 1.05]) k.add('post', B(2.2, 0.035, 0.035), { at: [x, y + q, z] }); for (let i = 0; i <= 8; i++) k.add('post', B(0.018, 0.9, 0.018), { at: [x - 1.1 + i * 0.275, y + 0.6, z] }); for (const e of [-0.8, 0.8]) k.add('post', B(0.05, 0.03, 0.6), { at: [x + e, y + 0.03, z] }); };
  const open = (x, s) => world.wallD(x, s * side) < -0.35 && world.fieldAt(x, s * side, 0) > 0.35 && world.chunkAt(x, s * side).roads.every((q) => q.P.every((b, i) => { const a = q.P[i - 1]; if (!a || (Math.abs(a[1]) < 1.5 && Math.abs(b[1]) < 1.5)) return true; const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (s * side - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - s * side) > q.w + 1.6; }));
  for (const s of [1, -1]) for (const [a, b] of [[S.start - 8, S.start + 64], [end - 16, end + 14]]) for (let x = a; x < b; x += 2.3) if (open(x, s)) fence(x, s);

  // publicul: des la start și la sosire, rar pe parcurs
  for (const s of [1, -1]) for (const [a, b, m] of [[S.start - 14, S.start + 66, 60], [end - 24, end + 20, 24], [S.start + 70, end - 30, 14]]) for (let i = 0; i < m; i++) world.fans.push([a + r() * (b - a), s * (side + 0.45 + r() ** 1.6 * 2)]);
  k.build(G, { cast: !night }); G.updateMatrixWorld(true); G.traverse((o) => { o.matrixAutoUpdate = false; }); scene.add(G);
}
