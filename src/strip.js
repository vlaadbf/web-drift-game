// Decorul pistei de drag: tribune, turn, portaluri, liniile de pe asfalt, urmele de cauciuc și panourile de distanță.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from './textures.js';

const PI = Math.PI, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ROWS = 7, DEEP = 0.95, LONG = 34, FRONT = 14.2; // tribuna: rânduri, adâncimea unui rând, lungime, distanța primului rând de axă
/** Tribunele [x, partea]: patru la start, două la sosire. */
const stands = ({ strip: s }) => [[24, 1], [24, -1], [62, 1], [62, -1], [s.length - 30, 1], [s.length - 30, -1]].map(([d, side]) => [s.start + d, side]);

export const inStands = (map, x, z, m = 0) => Math.abs(z) < FRONT + 11 + m && (Math.abs(z) < 12 || stands(map).some(([c]) => Math.abs(x - c) < LONG / 2 + 2 + m) || x < map.strip.start + m);

/** Locurile ocupate din tribune. */
export function standSpots(map, r) {
  const o = [];
  stands(map).forEach(([c, side], n) => { for (let i = 0; i < ROWS; i++) for (let x = -LONG / 2 + 1; x < LONG / 2 - 1; x += 0.8) if (r() < (n < 4 ? 0.2 : 0.09)) o.push([c + x + r() * 0.2, 0.45 * (i + 1), side * (FRONT + i * DEEP)]); });
  return o;
}

export function stripDecor({ k, M, scene, map, night }) {
  const S = map.strip, end = S.start + S.length;
  for (const [cx, s] of stands(map)) {
    for (let i = 0; i < ROWS; i++) k.add('concrete', B(LONG, 0.45 * (i + 1), DEEP), { at: [cx, 0.225 * (i + 1), s * (FRONT + i * DEEP)] }).add(i % 2 ? 'red' : 'white', B(LONG - 1, 0.06, 0.4), { at: [cx, 0.45 * (i + 1) + 0.2, s * (FRONT + i * DEEP + 0.15)] });
    for (let i = 0; i < 5; i++) k.add('post', B(0.22, 7, 0.22), { at: [cx - LONG / 2 + 1 + i * 8, 3.5, s * (FRONT + ROWS * DEEP)] });
    k.add('roof', B(LONG + 2, 0.16, 9.5), { at: [cx, 6.9, s * (FRONT + 2.8)], rot: [-0.09 * s, 0, 0] });
  }
  // turnul de cronometrare, în spatele startului
  const tx = S.start - 13, tz = -17.5;
  k.add('wall', B(7, 6, 5), { at: [tx, 3, tz] }).add('glass', B(7.6, 2.2, 5.6), { at: [tx, 7.1, tz] }).add('roof', B(8.6, 0.22, 6.6), { at: [tx, 8.35, tz] }).add('red', B(7.7, 0.35, 5.7), { at: [tx, 5.9, tz] });
  for (let i = 0; i <= 4; i++) k.add('white', B(0.12, 2.2, 5.7), { at: [tx - 3.6 + i * 1.8, 7.1, tz] });

  // portaluri la start și la sosire
  const sign = (text, bg, fg) => { const t = canvasTexture(1024, 96, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 1024, 96); g.fillStyle = fg; g.font = 'italic 900 74px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 52); }); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: night ? 0.55 : 0.12 }); };
  const gate = (x, m) => {
    for (const z of [-10, 10]) k.add('post', B(0.45, 7, 0.45), { at: [x, 3.5, z] }); k.add('dark', B(0.6, 1.5, 20.4), { at: [x, 6.6, 0] });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.31), m); p.position.set(x - 0.32, 6.6, 0); p.rotation.y = -PI / 2; scene.add(p);
  };
  gate(S.start + 1.5, sign('SFERT DE MILĂ', '#15181d', '#f3f1ec')); gate(end, sign('SOSIRE', '#b3140f', '#ffffff'));

  // panouri de distanță, pe ambele părți
  const dist = [100, 200, 300], boards = canvasTexture(384, 128, (g) => dist.forEach((d, i) => { g.fillStyle = '#f0b400'; g.fillRect(i * 128, 0, 128, 128); g.fillStyle = '#111'; g.font = '900 60px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(d, i * 128 + 64, 68); })), bg = [];
  dist.forEach((d, i) => { for (const z of [-9.9, 9.9]) { const g = new THREE.PlaneGeometry(1.2, 1.2), u = g.attributes.uv, x = S.start + d; for (let c = 0; c < 4; c++) u.setX(c, (i + u.getX(c)) / 3); bg.push(g.rotateY(-PI / 2).translate(x, 1.9, z)); k.add('dark', B(0.04, 1.26, 1.26), { at: [x + 0.04, 1.9, z] }).add('post', B(0.07, 1.4, 0.07), { at: [x + 0.04, 0.7, z] }); } });
  scene.add(new THREE.Mesh(mergeGeometries(bg), new THREE.MeshStandardMaterial({ map: boards, roughness: 0.6, emissive: 0xffffff, emissiveMap: boards, emissiveIntensity: night ? 0.25 : 0 })));

  // vopsea pe asfalt: axul întrerupt, linia de start pe fiecare culoar, tabla de șah la sosire
  const quad = (x0, x1, z0, z1, y = 0.016) => new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2), white = [], black = [];
  for (let x = S.start + 4; x < end; x += 9) white.push(quad(x, x + 5, -0.08, 0.08));
  for (const z of S.lanes) white.push(quad(S.start - 0.12, S.start + 0.12, z - 2.7, z + 2.7), quad(S.start - 0.95, S.start - 0.88, z - 2.7, z + 2.7));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 25; j++) ((i + j) % 2 ? black : white).push(quad(end + i * 0.5, end + i * 0.5 + 0.5, -6.25 + j * 0.5, -5.75 + j * 0.5));
  const paint = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...o });
  const lay = (list, m) => { const o = new THREE.Mesh(mergeGeometries(list), m); o.receiveShadow = true; scene.add(o); return o; };
  lay(white, paint(night ? 0xb9bcc0 : 0xc9c8c2)); lay(black, paint(0x0c0c0d));

  // cauciucul lăsat la plecare: două dungi pe culoar, tari la linie și tot mai slabe spre 150 m
  const rub = canvasTexture(256, 32, (g) => { const q = g.createLinearGradient(0, 0, 256, 0); [[0, 'rgba(8,8,9,0)'], [0.03, 'rgba(8,8,9,.9)'], [0.3, 'rgba(8,8,9,.62)'], [1, 'rgba(8,8,9,0)']].forEach(([a, c]) => q.addColorStop(a, c)); g.fillStyle = q; g.fillRect(0, 0, 256, 32); g.globalCompositeOperation = 'destination-in'; const v = g.createLinearGradient(0, 0, 0, 32); [[0, 'rgba(0,0,0,0)'], [0.25, '#000'], [0.75, '#000'], [1, 'rgba(0,0,0,0)']].forEach(([a, c]) => v.addColorStop(a, c)); g.fillStyle = v; g.fillRect(0, 0, 256, 32); });
  const marks = []; for (const z of S.lanes) for (const t of [-0.71, 0.71]) marks.push(quad(S.start - 9, S.start + 150, z + t - 0.2, z + t + 0.2, 0.012));
  lay(marks, paint(0xffffff, { map: rub, transparent: true, depthWrite: false, roughness: 0.42, polygonOffsetFactor: -2, polygonOffsetUnits: -2, opacity: night ? 0.7 : 0.9 }));
}
