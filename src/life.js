// Viața de pe lângă pistă: spectatori care reacționează la drift, steaguri și frunze în vânt, mașini parcate, corturi și scule.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { Human } from './human.js';
import { Kit } from './geo.js';
import { canvasTexture, rng } from './textures.js';
import { snowOn, WIND, windy } from './world.js';
import { standSpots } from './strip.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/* ---------- spectatorii ---------- */
const COLS = 16, ROWS = 4, CW = 96, CH = 192, TALL = 2.24, POSES = 4;
const COATS = [[1, 1, 1], [2.6, 0.62, 0.55], [0.6, 0.85, 1.7], [2.9, 2.8, 2.7]], LEGS = [[1, 1, 1], [0.5, 0.5, 0.55], [1.5, 1.4, 1.2], [0.8, 0.85, 0.9]], HAIR = [[1, 1, 1], [0.4, 0.36, 0.34], [1.9, 1.5, 1], [0.7, 0.55, 0.5]];

/** Personajul jocului, desenat o singură dată în 64 de ipostaze; publicul e făcut din aceste imagini, deci costă foarte puțin. */
function crowdAtlas(renderer, human) {
  const rt = new THREE.WebGLRenderTarget(COLS * CW, ROWS * CH, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }); rt.texture.anisotropy = 4;
  const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-TALL * CW / CH / 2, TALL * CW / CH / 2, TALL, 0, 0.1, 20), sun = new THREE.DirectionalLight(0xffecd0, 2.1), old = human.root.parent;
  s.add(human.root, sun, new THREE.HemisphereLight(0xc8d8f0, 0x5a564c, 2)); sun.position.set(-3, 5, 5); human.root.position.set(0, 0, 0); human.root.rotation.set(0, 0, 0);
  const phone = new THREE.Mesh(B(0.15, 0.075, 0.012), new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.4 })); s.add(phone);
  const pose = (n, k) => {
    const p = Human.stand(n * 3 + k * 0.6), a = k / 4 * 2 * PI, w = Math.sin(a); p.hip.y -= 0.004; phone.visible = n === 3;
    if (n === 0) { p.handL = V(0.2, 0.99, 0.13); p.handR = V(-0.2, 0.99, 0.13); p.hip.x += w * 0.022; p.tilt = -w * 0.03; p.lookYaw = w * 0.35; } // mâinile în buzunare
    if (n === 1) { const o = 0.05 + 0.11 * (0.5 + 0.5 * w); p.handL = V(o, 1.3, 0.34); p.handR = V(-o, 1.3, 0.34); p.dirL = V(0, 0.75, 0.6); p.dirR = V(0, 0.75, 0.6); p.palmL = V(-1, 0, 0); p.palmR = V(1, 0, 0); p.grip = 0; } // aplaudă
    if (n === 2) { const j = Math.max(0, w) * 0.07; p.hip.y += j; for (const f of ['footL', 'footR']) p[f].y += j; p.handL = V(0.34 + w * 0.06, 1.98 + j + Math.cos(a) * 0.05, 0.08); p.handR = V(-0.36 + w * 0.06, 1.96 + j - Math.cos(a) * 0.05, 0.1); p.dirL = V(0.1, 1, 0); p.dirR = V(-0.1, 1, 0); p.palmL = V(0, 0, 1); p.palmR = V(0, 0, 1); p.grip = k % 2; p.look = -0.12; } // brațele sus
    if (n === 3) { p.handL = V(0.085, 1.54 + w * 0.008, 0.36); p.handR = V(-0.085, 1.54 + w * 0.008, 0.36); p.dirL = V(-0.3, 0.9, 0.2); p.dirR = V(0.3, 0.9, 0.2); p.palmL = V(-0.8, 0, 0.3); p.palmR = V(0.8, 0, 0.3); p.grip = 0.5; p.look = 0.05; phone.position.set(0, 1.61 + w * 0.008, 0.42); } // filmează
    return p;
  };
  cam.position.set(0, 0, 8); const M = human.M, hc = M.hair.color.clone(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), tm = renderer.toneMapping, sh = renderer.shadowMap.enabled;
  // haina și blugii sunt aceeași plasă: le colorăm separat, după înălțimea din poza de repaus
  const coat = { value: new THREE.Color() }, legs = { value: new THREE.Color() }, jacket = M.jacket.clone(); human.mesh.jacket.material = jacket;
  jacket.onBeforeCompile = (q) => { Object.assign(q.uniforms, { coat, legs }); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float rY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrY = position.y;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float rY; uniform vec3 coat, legs;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= diffuseColor.b > diffuseColor.r*1.25 || rY < .8 ? legs : coat;'); };
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = false; renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(rt); rt.scissorTest = false; renderer.clear(); renderer.autoClear = false;
  for (let v = 0; v < ROWS; v++) for (let n = 0; n < POSES; n++) for (let k = 0; k < 4; k++) {
    coat.value.setRGB(...COATS[v]); legs.value.setRGB(...LEGS[v]); M.hair.color.setRGB(...HAIR[v]); human.apply(pose(n, k)); rt.viewport.set((n * 4 + k) * CW, v * CH, CW, CH); renderer.setRenderTarget(rt); renderer.render(s, cam);
  }
  renderer.autoClear = true; renderer.setRenderTarget(null); renderer.toneMapping = tm; renderer.shadowMap.enabled = sh; renderer.setClearColor(cc, ca); human.mesh.jacket.material = M.jacket; jacket.dispose(); M.hair.color.copy(hc); old?.add(human.root); return rt.texture;
}

export function crowd(renderer, scene, human, spots, night, lamps) {
  const g = new THREE.InstancedBufferGeometry(), w = TALL * CW / CH / 2, r = rng(5), n = spots.length, at = new Float32Array(n * 4), id = new Float32Array(n * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, w, TALL, 0, -w, TALL, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  spots.forEach((p, i) => { let l = night ? 0.05 : 0.62 + r() * 0.3; if (night) for (const q of lamps) l += 0.75 / (1 + ((q.x - p[0]) ** 2 + (q.z - p[2]) ** 2) / 55); at.set([p[0], p[1], p[2], 0.9 + r() * 0.16], i * 4); id.set([Math.floor(r() * ROWS), r(), r() * 8, Math.min(night ? 0.6 : 1.2, l)], i * 4); });
  g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('who', new THREE.InstancedBufferAttribute(id, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { t: { value: crowdAtlas(renderer, human) }, time: WIND, hype: { value: 0 }, dodge: { value: 0 }, head: { value: new THREE.Vector4() }, dir: { value: V() }, fogC: { value: scene.fog.color }, fogD: { value: scene.fog.density } },
    vertexShader: `attribute vec4 at, who; uniform float time, hype, dodge; uniform vec4 head; uniform vec3 dir; varying vec2 u; varying float d, L;
      void main(){ vec3 at3=at.xyz; vec2 lat=vec2(dir.z,-dir.x), dc=at.xz-head.xz; float al=dot(dc,dir.xz), sd=dot(dc,lat); at3.xz+=lat*(sd<0.?-1.:1.)*dodge*max(0.,1.9*smoothstep(7.,2.5,al)*smoothstep(-7.,-5.,al)-abs(sd)); /* se dau la o parte din fața mașinii */ vec3 c=cameraPosition-at3; vec2 f=normalize(c.xz); vec3 p=at3+vec3(f.y,0.,-f.x)*position.x*at.w+vec3(0.,position.y*at.w,0.);
        float pose = who.y<.26?3.:who.y<.36?1.:0.; if(pose<2.5 && hype>who.y*.85+.12) pose = fract(who.y*7.)>.4?2.:1.;
        float k=floor(mod(time*(pose>2.5||pose<.5?.7:pose<1.5?9.:6.5)+who.z,4.));
        u=(vec2(pose*4.+k,who.x)+vec2(position.x/${(TALL * CW / CH).toFixed(4)}+.5,position.y/${TALL.toFixed(2)}))/vec2(${COLS}.,${ROWS}.);
        vec3 h=at.xyz+vec3(0.,1.,0.)-head.xyz; float e=length(h); L=who.w+head.w*smoothstep(.8,.97,dot(h/e,dir))*min(1.6,220./(e*e+30.));
        vec4 q=viewMatrix*vec4(p,1.); d=length(q.xyz); gl_Position=projectionMatrix*q; }`,
    fragmentShader: `uniform sampler2D t; uniform vec3 fogC; uniform float fogD; varying vec2 u; varying float d, L;
      void main(){ vec4 c=texture2D(t,u); if(c.a<.4) discard; vec3 o=c.rgb/c.a*L*${night ? 'vec3(.8,.88,1.)' : 'vec3(1.)'}; float f=1.-exp(-fogD*fogD*d*d); gl_FragColor=vec4(mix(o,fogC,f),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; scene.add(o); m.mesh = o; return m;
}

/* ---------- mașini parcate ---------- */
/** Unește vârfurile apropiate care privesc în aceeași direcție: mașina parcată are de câteva ori mai puține triunghiuri. */
export function simplify(g, cell) {
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, map = new Map(), P = [], N = [], U = [], C = [], id = new Uint32Array(p.count), I = [];
  for (let i = 0; i < p.count; i++) {
    const k = [Math.round(p.getX(i) / cell), Math.round(p.getY(i) / cell), Math.round(p.getZ(i) / cell), Math.round(n.getX(i) * 1.3), Math.round(n.getY(i) * 1.3), Math.round(n.getZ(i) * 1.3)].join(); let j = map.get(k);
    if (j === undefined) { j = C.length; map.set(k, j); C.push(0); P.push(0, 0, 0); N.push(0, 0, 0); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
    C[j]++; P[j * 3] += p.getX(i); P[j * 3 + 1] += p.getY(i); P[j * 3 + 2] += p.getZ(i); N[j * 3] += n.getX(i); N[j * 3 + 1] += n.getY(i); N[j * 3 + 2] += n.getZ(i); id[i] = j;
  }
  C.forEach((c, j) => { for (let k = 0; k < 3; k++) P[j * 3 + k] /= c; const l = Math.hypot(N[j * 3], N[j * 3 + 1], N[j * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[j * 3 + k] /= l; });
  const x = g.index, c = x ? x.count : p.count, seen = new Set(); for (let i = 0; i < c; i += 3) { const a = id[x ? x.getX(i) : i], b = id[x ? x.getX(i + 1) : i + 1], d = id[x ? x.getX(i + 2) : i + 2]; if (a === b || b === d || a === d) continue; const k = [a, b, d].sort((q, w) => q - w).join(); if (seen.has(k)) continue; seen.add(k); I.push(a, b, d); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); o.setIndex(I); return o;
}

function parked(scene, car, spots, night) {
  if (!spots.length) return; car.root.updateMatrixWorld(true); const inv = car.root.matrixWorld.clone().invert(), by = new Map(), skip = new Set(['vinyl', 'vinyl2', 'fabric', 'gauge', 'needle', 'mirror'].map((k) => car.M[k]));
  car.root.traverse((o) => {
    if (!o.isMesh || !o.visible || o.isSprite || skip.has(o.material) || Array.isArray(o.material) || !o.geometry.attributes.normal || o.material.isShaderMaterial || o.material.isMeshBasicMaterial || (o.material.transparent && o.material !== car.M.glass)) return;
    const g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); const s = simplify(g, o.material === car.M.paint ? 0.045 : 0.05); if (s.index.count) { if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(s); }
  });
  const o = new THREE.Object3D(), c = new THREE.Color(), group = new THREE.Group(), cols = Object.values(car.spec.paints).map((p) => p.color); cols.push(0x1d4a2a, 0xb8860b);
  for (const [m, L] of by) {
    let q = m.clone(); if (m === car.M.paint) { q.color.setHex(0xffffff); q.aoMap = null; } else if (m === car.M.glass) q = new THREE.MeshStandardMaterial({ color: 0x07090b, roughness: 0.08, metalness: 0.3 }); if (night) snowOn(q, 0.95);
    const I = new THREE.InstancedMesh(mergeGeometries(L), q, spots.length); spots.forEach((s, i) => { o.position.set(s[0], s[1], s[2]); o.rotation.set(s[4] || 0, s[3], 0, 'YXZ'); o.updateMatrix(); I.setMatrixAt(i, o.matrix); if (m === car.M.paint) I.setColorAt(i, c.setHex(cols[(i * 2 + 1) % cols.length])); });
    I.castShadow = !night; I.receiveShadow = true; I.computeBoundingSphere(); group.add(I);
  }
  scene.add(group);
}

/* ---------- steaguri, corturi, scule ---------- */
function flags(scene, list, height, night) {
  if (!list.length) return; const names = ['DRIFT', 'ARENA', 'E30', 'SIDEWAYS'], cols = ['#c4210f', '#15181d', '#f2f2ee', '#f0b400'];
  const map = canvasTexture(512, 512, (g) => cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 128, 0, 128, 512); g.save(); g.translate(i * 128 + 64, 256); g.rotate(-PI / 2); g.fillStyle = i > 1 ? '#111' : '#fff'; g.font = 'italic 900 88px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(names[i], 0, 4, 460); g.restore(); }));
  const cloth = windy(new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8 }), 'flag'), metal = new THREE.MeshStandardMaterial({ color: 0x8b9095, roughness: 0.4, metalness: 0.7 }), o = new THREE.Object3D();
  const mk = (g, m, L) => { const I = new THREE.InstancedMesh(g, m, L.length); L.forEach((p, i) => { o.position.set(p[0], height(p[0], p[1]), p[1]); o.rotation.y = p[2]; o.updateMatrix(); I.setMatrixAt(i, o.matrix); }); I.castShadow = !night; I.receiveShadow = true; I.computeBoundingSphere(); scene.add(I); };
  mk(new THREE.CylinderGeometry(0.018, 0.03, 4.4, 6).translate(0, 2.2, 0), metal, list);
  for (let c = 0; c < 4; c++) {
    const L = list.filter((_, i) => i % 4 === c); if (!L.length) continue; const g = new THREE.PlaneGeometry(0.85, 3.3, 8, 10), p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const t = u.getY(i), k = u.getX(i), edge = 1 - 0.62 * t ** 5 - 0.25 * (1 - t) ** 3; p.setXYZ(i, 0, 1 + t * 3.35, k * 0.85 * edge); u.setX(i, (c + k * edge) / 4); } g.computeVertexNormals(); mk(g, cloth, L);
  }
}

function tent(k, x, y, z, r, m) {
  const c = Math.cos(r), s = Math.sin(r), P = (l, f) => [x + l * c + f * s, z - l * s + f * c], a = (mat, g, l, h, f, ry = 0) => { const [px, pz] = P(l, f); k.add(mat, g, { at: [px, y + h, pz], rot: [0, r + ry, 0] }); };
  for (const l of [-1.5, 1.5]) for (const f of [-1.5, 1.5]) a('post', B(0.05, 2.2, 0.05), l, 1.1, f);
  a(m, new THREE.ConeGeometry(2.2, 0.85, 4, 1, true).rotateY(PI / 4), 0, 2.72, 0); for (const f of [-1.53, 1.53]) a(m, B(3.1, 0.28, 0.02), 0, 2.2, f); for (const l of [-1.53, 1.53]) a(m, B(0.02, 0.28, 3.1), l, 2.2, 0);
  a('white', B(1.7, 0.04, 0.65), 0.45, 0.76, -1); for (const l of [-0.3, 1.2]) a('post', B(0.04, 0.75, 0.55), l, 0.38, -1); a('red', B(0.4, 0.2, 0.24), 0.9, 0.88, -1); a('dark', B(0.32, 0.03, 0.22), 0.2, 0.79, -1);
  a('red', B(0.68, 0.72, 0.45), -1.05, 0.5, -1); for (let i = 0; i < 4; i++) a('post', B(0.6, 0.015, 0.01), -1.05, 0.27 + i * 0.16, -0.77); for (const l of [-1.32, -0.78]) a('dark', new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10).rotateZ(PI / 2), l, 0.08, -1); // dulap de scule
  for (let i = 0; i < 4; i++) a('rubber', new THREE.TorusGeometry(0.235, 0.09, 8, 18).rotateX(PI / 2), 1.05, 0.1 + i * 0.19, 0.95); a('contA', new THREE.CylinderGeometry(0.17, 0.17, 0.42, 14), -1.1, 0.21, 0.6); a('red', B(0.34, 0.42, 0.18), -0.55, 0.21, 0.75);
}

/** Pune toate acestea pe hartă. Întoarce update(dt, stare). */
export function createLife({ renderer, scene, world, human, car, night, map, Q }) {
  const r = rng(77), F = world.field, WALL = world.wall, h = world.height, strip = map.strip, flat = map.flat && !strip, group = new THREE.Group(), S = (o) => new THREE.MeshStandardMaterial(o), spots = [], poles = [], cars = [];
  // public în tribună (Arena) și pe marginea pistei, în grupuri
  if (flat) for (let i = 0; i < 7; i++) for (let x = 6; x < 38; x += 0.72) if (r() < 0.5) spots.push([x + r() * 0.2, 0.45 * (i + 1), -49 + i * 0.95 - 0.1]);
  if (strip) spots.push(...standSpots(map, r));
  const near = spots.length; for (let t = 0; t < 30000 && spots.length < near + Q.crowd - 90; t++) {
    const p = F.S[Math.floor(r() * F.n)], s = r() < 0.5 ? 1 : -1, e = p.w + WALL + 0.75 + r() * 1.7, x = p.x + p.tz * s * e, z = p.z - p.tx * s * e, d = world.wallD(x, z);
    if (d < 0.55 || d > 2.6 || !world.free(x, z, 0.5) || (strip && (Math.abs(x - strip.start - 60) > 110 || Math.abs(z) > 11.2)) || (flat && (Math.abs(p.k) < 0.012 || (Math.abs(x - 22) < 19 && Math.abs(z + 46) < 8))) || Math.sin(p.x * 0.13 + p.z * 0.17 + s) < 0.1 || spots.some((q) => (q[0] - x) ** 2 + (q[2] - z) ** 2 < 0.45)) continue; spots.push([x, h(x, z), z]);
  }
  const people = crowd(renderer, scene, human, spots, night, world.lamps);

  const mats = { post: S({ color: 0x7c8186, roughness: 0.5, metalness: 0.6 }), white: S({ color: 0xdcdbd6, roughness: 0.7 }), red: S({ color: 0xa31a12, roughness: 0.45 }), dark: S({ color: 0x17181a, roughness: 0.7 }), rubber: S({ color: 0x141414, roughness: 0.9 }), contA: S({ color: 0x1f4d78, roughness: 0.5 }), yellow: S({ color: 0xd9a100, roughness: 0.6 }), top1: S({ color: 0xa81d14, roughness: 0.8, side: THREE.DoubleSide }), top2: S({ color: 0xe4e3de, roughness: 0.8, side: THREE.DoubleSide }), top3: S({ color: 0x1b3f77, roughness: 0.8, side: THREE.DoubleSide }), sign: S({ roughness: 0.6, map: canvasTexture(256, 128, (g) => ['100', '50'].forEach((t, i) => { g.fillStyle = '#f4f4f0'; g.fillRect(i * 128, 0, 128, 128); g.fillStyle = '#111'; g.font = '900 62px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, i * 128 + 64, 68); })) }) };
  if (night) for (const k of ['white', 'red', 'dark', 'rubber', 'contA', 'top1', 'top2', 'top3']) snowOn(mats[k], 0.95);
  const k = new Kit(mats), solid = (x, z, a, hx, hz) => world.solids.push({ x, z, s: Math.sin(a), c: Math.cos(a), hx, hz });
  if (flat) {
    for (const [x, a] of [[-52, 0.04], [-48.4, -0.03], [-44.8, 0.02], [-8, 0.05], [-4.4, -0.04], [2.8, 0.03]].slice(0, Q.cars)) cars.push([x, 0, -120.6, a]);
    [[-37, 0.02, 'top1'], [-32.6, -0.03, 'top2'], [-15, 0.03, 'top3']].forEach(([x, a, m]) => { tent(k, x, 0, -121.4, a, m); solid(x, -121.4, a, 1.75, 1.75); });
    for (let i = 0; i < 9; i++) poles.push([-54 + i * 7.6, -117.4 - (i % 2) * 0.3, 0.3]);
  } else if (strip) {
    for (const [x, z, a] of [[-345, 16.6, PI], [-341.4, 16.7, PI + 0.04], [-326, 16.6, PI - 0.03]]) { cars.push([x, 0, z + 2.6, a]); solid(x, z + 2.6, a, 0.92, 2.2); }
    [[-334, 19.4, PI, 'top1'], [-338, -19.4, 0, 'top2'], [-328, -19.4, 0.03, 'top3']].forEach(([x, z, a, m]) => tent(k, x, 0, z, a, m));
    for (const x of [strip.start, strip.start + strip.length]) for (const s of [1, -1]) for (let i = 0; i < 4; i++) poles.push([x + 3 + i * 3.2, s * 10, 0]);
  } else {
    // în spatele zidului, pe loc drept, cât mai aproape de padoc
    const P = map.pad; for (let t = 0; t < 6000 && cars.length < Q.cars; t++) { const q = 10 + t / 6000 * 90, a = r() * 2 * PI, x = P.x + Math.cos(a) * q, z = P.z + Math.sin(a) * q, d = world.wallD(x, z); if (d < 2.6 || d > 11 || !world.free(x, z, 2.7) || cars.some((c) => Math.hypot(c[0] - x, c[2] - z) < 3.4)) continue; const g = world.grad(x, z), y = Math.atan2(-g[0], -g[1]), s = Math.sin(y), c = Math.cos(y), f = h(x + s * 1.3, z + c * 1.3), b = h(x - s * 1.3, z - c * 1.3), l = Math.abs(h(x + c * 0.7, z - s * 0.7) - h(x - c * 0.7, z + s * 0.7)); if (Math.abs(f - b) < 0.45 && l < 0.12) cars.push([x, (f + b) / 2, z, y, -Math.atan2(f - b, 2.6)]); }
    let n = 0; for (let t = 0; t < 6000 && n < 2; t++) { const a = r() * 2 * PI, q = 9 + t / 200, x = P.x + Math.cos(a) * q, z = P.z + Math.sin(a) * q, d = world.wallD(x, z); if (d < 2.4 || d > 9 || !world.free(x, z, 2.2) || cars.some((c) => Math.hypot(c[0] - x, c[2] - z) < 5) || Math.abs(h(x - 1.5, z) - h(x + 1.5, z)) + Math.abs(h(x, z - 1.5) - h(x, z + 1.5)) > 0.35) continue; tent(k, x, h(x, z), z, a, n++ ? 'top3' : 'top1'); }
  }
  if (map.flat && !strip) cars.forEach(([x, , z, a]) => solid(x, z, a, 0.92, 2.2)); parked(scene, car, cars, night);
  // panouri de frânare și stâlpi galbeni la vârful virajelor
  for (let i = 0, last = -99; i < F.n; i++) {
    const a = F.S[(i + F.n - 1) % F.n], p = F.S[i], b = F.S[(i + 1) % F.n], K = Math.abs(p.k); if (K < (flat ? 0.03 : 0.07) || K < Math.abs(a.k) || K < Math.abs(b.k) || i - last < 14) continue; last = i; const s = Math.sign(p.k);
    for (const o of [-1.2, 0, 1.2]) { const e = p.w + 1.35, x = p.x + p.tz * s * e + p.tx * o, z = p.z - p.tx * s * e + p.tz * o; if (world.wallD(x, z) < -0.3) k.add('yellow', new THREE.CylinderGeometry(0.045, 0.055, 0.8, 8), { at: [x, h(x, z) + 0.4, z] }).add('white', new THREE.CylinderGeometry(0.052, 0.053, 0.12, 8), { at: [x, h(x, z) + 0.62, z] }); }
    [50, 25].forEach((m, j) => { const q = F.S[((i - m) % F.n + F.n) % F.n], e = q.w + WALL + 0.5, x = q.x - q.tz * s * e, z = q.z + q.tx * s * e, d = world.wallD(x, z); if (d < 0.3 || d > 1.4 || !world.free(x, z, 0.4)) return; const y = h(x, z), g = new THREE.PlaneGeometry(0.9, 0.9), u = g.attributes.uv; for (let c = 0; c < 4; c++) u.setX(c, (j + u.getX(c)) / 2); const a2 = Math.atan2(-q.tx, -q.tz); k.add('sign', g, { at: [x, y + 1.7, z], rot: [0, a2, 0] }).add('dark', B(0.94, 0.94, 0.03), { at: [x + q.tx * 0.03, y + 1.7, z + q.tz * 0.03], rot: [0, a2, 0] }).add('post', B(0.06, 1.3, 0.06), { at: [x + q.tx * 0.03, y + 0.6, z + q.tz * 0.03] }); });
    if (flat) for (const o of [-9, -3, 3, 9]) { const e = p.w + WALL + 0.9, x = p.x - p.tz * s * e + p.tx * o, z = p.z + p.tx * s * e + p.tz * o, d = world.wallD(x, z); if (d > 0.4 && d < 2 && world.free(x, z, 0.4)) poles.push([x, z, Math.atan2(p.tx, p.tz)]); }
  }
  k.build(group, { cast: !night }); scene.add(group); flags(scene, poles, h, night); group.updateMatrixWorld(true);
  let hype = 0;
  return { spots, cars, poles, solids: world.solids, update(dt, { score = 0, x, z, h: yaw, on }) {
    WIND.value += dt; const t = Math.min(1, score / 900); hype += (t - hype) * Math.min(1, dt * (t > hype ? 1.6 : 0.35)); const u = people.uniforms; u.hype.value = hype; u.head.value.set(x + Math.sin(yaw) * 2, h(x, z) + 0.7, z + Math.cos(yaw) * 2, night && on ? 1 : 0); u.dir.value.set(Math.sin(yaw), 0, Math.cos(yaw));
  } };
}
