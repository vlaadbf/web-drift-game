// Depărtarea: relieful județului până la orizont, ogoarele și turbinele eoliene.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { WIND } from './world.js';

const CH = 128, PI = Math.PI;

/** Parcelele din câmp, aceleași de aproape și din depărtare. Tiparul se repetă exact la 4096 m, ca marginile să nu se vadă. */
export const FIELD_GLSL = `
  float fh1(float n){ return fract(sin(n*12.9898)*43758.5453); }
  vec3 fields(vec2 p, float near){
    vec2 q = vec2(p.x*4.+p.y, p.y*4.-p.x), id = floor(q/vec2(2048.,512.)), f = fract(q/vec2(2048.,512.));
    float n = mod(16.*id.x+6.*id.y, 80.)*.5, a = fh1(n+1.), b = fh1(n+51.);
    vec3 c = a<.3 ? vec3(.50,.40,.20) : a<.52 ? vec3(.23,.31,.10) : a<.72 ? vec3(.26,.19,.125) : a<.86 ? vec3(.38,.36,.17) : vec3(.33,.38,.13);
    c *= .82+.36*b; float w = a<.3 ? 9. : a<.72 ? 3.2 : 5.; c *= 1.-near*.22*(.5+.5*sin(q.y*6.28318/w))*(b<.5?1.:.6);
    float m = min(min(f.x,1.-f.x)*2048., min(f.y,1.-f.y)*512.); return mix(vec3(.27,.30,.13), c, smoothstep(6.,16.,m));
  }`;

const COVER = [[0, 0, 0, 0], [0.085, 0.125, 0.045, 1], [0.34, 0.27, 0.21, 0.8], [0.07, 0.17, 0.2, 1], [0.3, 0.3, 0.14, 0.85], [0.2, 0.27, 0.09, 0.9]];

/** Plasă de 128 m în jurul jucătorului; lipsesc din ea pătratele construite deja în detaliu. */
export function horizon({ D, night, group, built }) {
  if (night) return { update() {}, dirty() {} };
  const N = 84, V = N + 1, pos = new Float32Array(V * V * 3), cov = new Float32Array(V * V * 4), g = new THREE.BufferGeometry(), I0 = D.i0 * 16, J0 = D.j0 * 16, W = D.kind[0].length, H = D.kind.length;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('cov', new THREE.BufferAttribute(cov, 4)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * V * 3), 3)); const ix = new Uint16Array(N * N * 6); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const at = (i, j) => i < I0 || j < J0 || i > I0 + W || j > J0 + H ? 0 : D.h[(j - J0) * D.nx + i - I0], kind = (i, j) => +(D.kind[j - J0]?.[i - I0] ?? 0), dens = (i, j) => +(D.dens[j - J0]?.[i - I0] ?? 0) / 9;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), orm = { value: new THREE.Vector2() };
  m.onBeforeCompile = (s) => { s.uniforms.orm = orm; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cov; varying vec4 vCov; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCov = cov; vP = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vCov; varying vec2 vP; uniform vec2 orm; ${FIELD_GLSL}`).replace('#include <map_fragment>', 'diffuseColor.rgb = mix(fields(vP+orm, 0.)*1.05, vCov.rgb/max(vCov.a,.01), vCov.a);'); };
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5.1; mesh.frustumCulled = false; mesh.layers.enable(1); group.add(mesh); let ci = null, cj = 0, stale = true, wait = 0;
  function centre(i0, j0) {
    ci = i0; cj = j0; mesh.position.set(i0 * CH, 0, j0 * CH); orm.value.set(((i0 * CH) % 4096 + 4096) % 4096, ((j0 * CH) % 4096 + 4096) % 4096); const n = g.attributes.normal, v = new THREE.Vector3();
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const a = i0 + i, b = j0 + j, k = j * V + i; let forest = 0; const c = [0, 0, 0, 0]; for (const [u, w] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const q = kind(a + u, b + w); if (q === 1) forest++; let e = COVER[q]; if (q === 0) { const d = dens(a + u, b + w); e = [COVER[2][0], COVER[2][1], COVER[2][2], Math.min(0.8, d * 2)]; } for (let z = 0; z < 3; z++) c[z] += e[z] * e[3] / 4; c[3] += e[3] / 4; }
      pos[k * 3] = i * CH; pos[k * 3 + 1] = at(a, b) + (forest === 4 ? 6.5 : 0); pos[k * 3 + 2] = j * CH; cov.set(c, k * 4); v.set(at(a - 1, b) - at(a + 1, b), 2 * CH, at(a, b - 1) - at(a, b + 1)).normalize(); n.setXYZ(k, v.x, v.y, v.z); }
    for (const k of ['position', 'cov', 'normal']) g.attributes[k].needsUpdate = true; stale = true;
  }
  function cells() { let n = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * V + i; if (built(ci + i, cj + j) || (pos[k * 3 + 1] < 0 && pos[k * 3 + 4] < 0 && pos[(k + V) * 3 + 1] < 0 && pos[(k + V) * 3 + 4] < 0)) continue; ix[n++] = k; ix[n++] = k + V; ix[n++] = k + 1; ix[n++] = k + 1; ix[n++] = k + V; ix[n++] = k + V + 1; } g.setDrawRange(0, n); g.index.needsUpdate = true; stale = false; }
  return { mesh, dirty() { stale = true; }, update(x, z) { const i = Math.round(x / CH / 4) * 4 - N / 2, j = Math.round(z / CH / 4) * 4 - N / 2; if (i !== ci || j !== cj) centre(i, j); if (stale && ++wait > 6) { wait = 0; cells(); } } };
}

/** Turbinele eoliene din Dobrogea, la locul lor; elicele se învârt pe placa video. */
export function turbines({ D, group, height, night }) {
  const MAX = 110, white = new THREE.MeshStandardMaterial({ color: night ? 0x1a1c20 : 0xe9ebec, roughness: 0.5 }), spin = white.clone();
  spin.onBeforeCompile = (s) => { s.uniforms.wT = WIND; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wT;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat ra = wT*1.15+instanceMatrix[3].x*.7, rc = cos(ra), rs = sin(ra); objectNormal.xy = mat2(rc,rs,-rs,rc)*objectNormal.xy;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xy = mat2(rc,rs,-rs,rc)*transformed.xy;'); };
  const blade = new THREE.CylinderGeometry(0.15, 1.15, 45, 4, 1).scale(1, 1, 0.22).translate(0, 23, 0), rotor = mergeGeometries([0, 1, 2].map((k) => blade.clone().rotateZ(k * 2 * PI / 3)).concat(new THREE.SphereGeometry(1.7, 10, 8))), body = mergeGeometries([new THREE.CylinderGeometry(1.25, 2.1, 95, 14).translate(0, 47.5, 0), new THREE.BoxGeometry(3.2, 3.4, 10).translate(0, 96, -2)]);
  const L = [[body, white], [rotor, spin]].map(([g, m]) => { const I = new THREE.InstancedMesh(g, m, MAX); I.frustumCulled = false; I.count = 0; I.layers.enable(1); group.add(I); return I; }); if (night) { const I = new THREE.InstancedMesh(new THREE.SphereGeometry(1.1, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.08, 0.04), fog: false }), MAX); I.frustumCulled = false; I.count = 0; group.add(I); L.push(I); }
  let at = null; const o = new THREE.Object3D();
  return { update(p) {
    if (L[2]) L[2].visible = WIND.value % 1.6 < 0.9; if (at && Math.hypot(at.x - p.x, at.z - p.z) < 400) return; at = { x: Math.round(p.x), z: Math.round(p.z) }; const S = []; for (let i = 0; i < D.turbines.length; i += 2) { const x = D.turbines[i] - at.x, z = D.turbines[i + 1] - at.z, d = Math.hypot(x, z); if (d < 7000) S.push([d, x, z]); } S.sort((a, b) => a[0] - b[0]); const n = Math.min(MAX, S.length);
    for (const I of L) I.position.set(at.x, 0, at.z); for (let i = 0; i < n; i++) { const [, x, z] = S[i], y = height(x + at.x, z + at.z) - 0.4; o.rotation.set(0, 0.6, 0); o.position.set(x, y, z); o.updateMatrix(); L[0].setMatrixAt(i, o.matrix); if (L[2]) { o.position.y = y + 99; o.updateMatrix(); L[2].setMatrixAt(i, o.matrix); } o.position.set(x + Math.sin(0.6) * 4.2, y + 96, z + Math.cos(0.6) * 4.2); o.updateMatrix(); L[1].setMatrixAt(i, o.matrix); } for (const I of L) { I.count = n; I.instanceMatrix.needsUpdate = true; }
  } };
}
