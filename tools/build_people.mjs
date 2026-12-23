// Desenează trecătorii pregătiți de tools/build_people.py: fiecare om în șase cadre (patru cu ce face, două când se bucură de un drift).
// Rulare: node tools/build_people.mjs <folder de lucru>   (cere Playwright)   Ieșire: oameni.png în același folder
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.join(import.meta.dirname, '..'), W = process.argv[2];
const TYPE = { js: 'text/javascript', webp: 'image/webp', png: 'image/png', json: 'application/json', bin: 'application/octet-stream' };
const HTML = '<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script><script type="module">import * as THREE from "three"; import { Human } from "/src/human.js"; window.K = { THREE, Human };</script>';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('pageerror', (e) => console.log(e.stack)); p.on('console', (m) => m.type() === 'error' && console.log(m.text()));
await p.route('**/*', (r) => { const u = new URL(r.request().url()).pathname; if (u === '/') return r.fulfill({ contentType: 'text/html', body: HTML }); const f = u.startsWith('/w/') ? path.join(W, u.slice(3)) : path.join(ROOT, u); return fs.existsSync(f) ? r.fulfill({ contentType: TYPE[f.split('.').pop()], body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); });
await p.goto('http://atelier/'); await p.waitForFunction(() => window.K);
const url = await p.evaluate(async () => {
  const { THREE, Human } = K, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), people = await (await fetch('/w/people.json')).json();
  const CW = 72, CH = 160, PER = 9, FR = 6, SS = 3, TALL = 2.35, WIDE = TALL * CW / CH, cols = PER * FR, rows = Math.ceil(people.length / PER);
  const R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(CW * SS, CH * SS); R.setClearColor(0, 0); R.toneMapping = THREE.NoToneMapping;
  const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, TALL, 0, 0.1, 20), sun = new THREE.DirectionalLight(0xffecd0, 2.3), rim = new THREE.DirectionalLight(0xcfe0ff, 0.7); cam.position.set(0, 0, 8); sun.position.set(-3, 5, 5); rim.position.set(4, 3, -4); s.add(sun, rim, new THREE.HemisphereLight(0xc8d8f0, 0x5a564c, 1.9));
  const L = new THREE.TextureLoader(), cache = {}, tex = (n) => cache[n] ||= L.loadAsync(`/w/tex/${n}.png`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
  const S = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o }), box = (w, h, d, c, r = 0.6) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), S({ color: c, roughness: r })), rod = (a, h, c, b2 = a) => new THREE.Mesh(new THREE.CylinderGeometry(b2, a, h, 10), S({ color: c }));
  // recuzita: ce ține omul în mână, prins de un punct al poziției
  const props = { phone: box(0.075, 0.15, 0.012, 0x101114, 0.3), cup: rod(0.032, 0.11, 0xe8e2d4, 0.04), bagL: box(0.1, 0.36, 0.3, 0xd8c39a), bagR: box(0.09, 0.32, 0.26, 0xe9e9ea), cig: rod(0.005, 0.07, 0xf4f0e8), cane: rod(0.012, 0.92, 0x4a2f1c), broom: rod(0.013, 1.35, 0x9a7446), brush: box(0.42, 0.13, 0.07, 0x8c6a2c), ball: new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), S({ color: 0xe8e8e4, roughness: 0.5 })), food: rod(0.03, 0.17, 0xc8b28a, 0.036) };
  props.cap = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 10, 0, 7, 0, 1.75), S({ side: THREE.DoubleSide, roughness: 1 })); props.scarf = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.036, 8, 20).rotateX(1.57), S({ roughness: 1 })); props.pom = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), props.cap.material);
  const grp = new THREE.Group(); s.add(grp); for (const k in props) grp.add(props[k]);
  const out = document.createElement('canvas'); out.width = cols * CW; out.height = rows * CH; const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
  const tone = (c, k) => new THREE.Color().setHSL(c[0], c[1], 0.5).lerp(new THREE.Color(1, 1, 1), 0.25).multiplyScalar(c[2] * k);

  for (const [i, o] of people.entries()) {
    const bin = await (await fetch(`/w/${i}/human.bin`)).arrayBuffer(), n = new DataView(bin).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))), parts = {};
    for (const q of head.parts) { let a = 4 + n + q.at; const G = new THREE.BufferGeometry(), c = q.verts, take = (T, z) => { const x = new T(bin, a, c * z); a += x.byteLength; return x; }, raw = take(Int16Array, 4), nr = take(Int8Array, 4), P = new Float32Array(c * 3), Nn = new Float32Array(c * 3); for (let j = 0; j < c; j++) for (let k = 0; k < 3; k++) { P[j * 3 + k] = raw[j * 4 + k] / 16384; Nn[j * 3 + k] = nr[j * 4 + k] / 127; } G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); G.setAttribute('uv', new THREE.BufferAttribute(take(Uint16Array, 2), 2, true)); G.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, 4), 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, 4), 4, true)); G.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, a, q.index), 1)); G.userData.near = 0; parts[q.name] = G; }
    const T = {}; for (const [k, f] of Object.entries({ skin: o.skin, jacket: o.suit, shoes: o.shoes, hair: o.hair, eyes: 'eyes', brows: 'brows', lashes: 'lashes', hat: 'hat' })) T[k] = await tex(f);
    const H = new Human({ ...head, parts, tex: T }), M = H.M; s.add(H.root); if (H.mesh.hat) { H.mesh.hat.material = M.hat = S({ map: T.hat, side: THREE.DoubleSide }); }
    M.skin.color.setScalar(o.tan); M.hair.alphaTest = 0.25; M.hair.color.setRGB(...o.dye); if (o.gray) for (const m of [M.hair, M.brows]) m.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\nfloat yy = dot(diffuseColor.rgb, vec3(.3,.6,.1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34,.34,.35)+yy*.9, ${o.gray.toFixed(2)});`); }; M.hair.customProgramCacheKey = M.brows.customProgramCacheKey = () => 'g' + o.gray;
    // haina și pantalonii au aceeași textură: culoarea se schimbă separat, după înălțimea din poza de repaus; textura rămâne ca desen
    const dress = /elegantsuit01|worksuit/.test(o.suit), top = tone(o.top, 1), legs = tone(o.legs, 1), split = 0.9 * H.hipY;
    if (!o.keep) { M.jacket.onBeforeCompile = (q) => { q.uniforms.cTop = { value: top }; q.uniforms.cLeg = { value: dress ? top : legs }; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float rY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrY = position.y;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float rY; uniform vec3 cTop, cLeg;').replace('#include <map_fragment>', `#include <map_fragment>\nfloat yy = pow(dot(diffuseColor.rgb, vec3(.3,.6,.1)), .6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(yy)*(rY < ${split.toFixed(3)} ? cLeg : cTop), .82);`); }; M.jacket.customProgramCacheKey = () => 'h' + split.toFixed(3); }
    const kh = (H.hipY + 0.04) / 1.004, ks = H.rest.ua1L.y / 1.45, sx = Math.abs(H.rest.ua1L.x) / 0.18, size = o.tall / 1.79; H.root.scale.setScalar(size); H.root.rotation.y = o.yaw; grp.scale.setScalar(size); grp.rotation.y = o.yaw;
    const pose = (act, k) => {
      const a = k / 4 * 2 * Math.PI, w = Math.sin(a), p = Human.stand(o.seed + k * 0.6), wear = {}; p.lookYaw = -o.yaw * 0.45 + w * 0.12; if (o.age === 'old') { p.lean += 0.12; p.look += 0.04; }
      const h = (s, x, y, z, dir, palm, grip) => { p['hand' + s] = V(x, y, z); if (dir) p['dir' + s] = V(...dir); if (palm) p['palm' + s] = V(...palm); if (grip !== undefined) p['grip' + s] = grip; }, at = (n, x, y, z, rx = 0, rz = 0) => { wear[n] = [x, y, z, rx, rz]; };
      p.hip.x += w * 0.015;
      if (act === 'pockets') { h('L', 0.2, 0.99, 0.13); h('R', -0.2, 0.99, 0.13); }
      else if (act === 'film') { h('L', 0.085, 1.54, 0.36, [-0.3, 0.9, 0.2], [-0.8, 0, 0.3], 0.5); h('R', -0.085, 1.54, 0.36, [0.3, 0.9, 0.2], [0.8, 0, 0.3], 0.5); at('phone', 0, 1.62 + w * 0.006, 0.42, 0, 1.57); }
      else if (act === 'phone') { h('R', -0.1, 1.2 + w * 0.006, 0.33, [0.25, 0.75, 0.45], [0.2, 0.5, -0.8], 0.6); h('L', 0.2, 0.98, 0.13); at('phone', -0.055, 1.31, 0.375, -0.75); p.look = 0.42; p.lookYaw *= 0.3; }
      else if (act === 'call') { h('R', -0.15, 1.52, 0.1, [0.15, 0.95, -0.05], [0.95, 0, 0.1], 0.6); p.elbow = 0.5; at('phone', -0.105, 1.62, 0.07, -0.2, -0.1); p.tilt -= 0.04; if (w > 0.5) h('L', 0.33, 1.15, 0.28, [0.3, 0.3, 0.8], [-0.3, 0.9, 0], 0.1); }
      else if (act === 'crossed') { h('L', -0.13, 1.2, 0.21, [-0.9, 0.15, 0], [0, 0, -1], 0.4); h('R', 0.13, 1.16, 0.24, [0.9, 0.15, 0], [0, 0, -1], 0.4); p.elbow = 0.75; }
      else if (act === 'hips') { h('L', 0.2, 1.06, 0.03, [-0.7, -0.3, 0.5], [-0.6, 0, -0.5]); h('R', -0.2, 1.06, 0.03, [0.7, -0.3, 0.5], [0.6, 0, -0.5]); p.elbow = 1.3; }
      else if (act === 'smoke') { const up = k === 1 || k === 2; if (up) h('R', -0.05, 1.5, 0.21, [0.45, 0.85, 0], [0.3, 0, -0.9], 0.3); else h('R', -0.3, 1.13, 0.27, [0.2, 0.5, 0.8], [0.8, 0, -0.2], 0.3); h('L', 0.2, 0.99, 0.13); up ? at('cig', -0.005, 1.585, 0.25, 1.57) : at('cig', -0.28, 1.25, 0.36, 1); }
      else if (act === 'coffee' || act === 'eat') { const up = k === 2; h('R', up ? -0.07 : -0.17, up ? 1.42 : 1.14, up ? 0.23 : 0.33, [0.35, 0.25, 0.85], [0.75, 0.1, -0.3], 0.55); at(act === 'eat' ? 'food' : 'cup', up ? -0.02 : -0.1, up ? 1.5 : 1.21, up ? 0.29 : 0.42, up ? -0.5 : 0); h('L', 0.2, 0.99, 0.13); if (act === 'eat') p.look = 0.15; }
      else if (act === 'bag') { h('L', 0.29, 0.86, 0.03, [0, -1, 0.05], [-1, 0, 0], 1); at('bagL', 0.31, 0.5, 0.05); if (i % 3) { h('R', -0.29, 0.86, 0.03, [0, -1, 0.05], [1, 0, 0], 1); at('bagR', -0.31, 0.53, 0.05); } }
      else if (act === 'talk') { h('L', 0.24, 1.14 + Math.max(0, w) * 0.16, 0.32, [0.1, 0.5, 0.8], [-0.5, 0.7, 0], 0.15); if (w < 0) h('R', -0.22, 1.16 - w * 0.13, 0.32, [-0.1, 0.5, 0.8], [0.5, 0.7, 0], 0.15); }
      else if (act === 'wave') { h('R', -0.38 + w * 0.09, 1.78, 0.12, [w * 0.35, 1, 0], [0, 0, 1], 0.05); p.look = -0.04; }
      else if (act === 'behind') { h('L', 0.06, 1, -0.19, [-0.9, -0.3, 0], [0, 0, -1], 0.5); h('R', -0.06, 0.97, -0.2, [0.9, -0.3, 0], [0, 0, -1], 0.5); p.elbow = 0.6; }
      else if (act === 'cane') { h('R', -0.29, 0.94, 0.24, [0.1, -0.3, 0.9], [0.1, -0.9, -0.2], 0.9); at('cane', -0.29, 0.44, 0.33, -0.07); }
      else if (act === 'broom') { h('R', -0.12 + w * 0.05, 1.2, 0.3, [0.3, -0.2, 0.8], [0.9, 0, 0], 1); h('L', 0.14 + w * 0.05, 0.98, 0.33, [-0.4, -0.3, 0.8], [-0.9, 0, 0], 1); at('broom', 0.03 + w * 0.09, 0.72, 0.4, 0, -0.35 + w * 0.1); at('brush', 0.27 + w * 0.16, 0.09, 0.4, 0, -0.3); p.lean += 0.14; p.look = 0.25; }
      else if (act === 'ball') { h('L', 0.17, 1.02, 0.24, [-0.4, 0, 0.9], [-0.8, 0.3, 0], 0.2); h('R', -0.17, 1.02, 0.24, [0.4, 0, 0.9], [0.8, 0.3, 0], 0.2); at('ball', 0, 1.05, 0.36); }
      return [p, wear];
    }, cheer = (k) => { const old = o.age === 'old' || o.act === 'bag', p = Human.stand(o.seed + k * 0.6), h = (s, x, y, z, d, m, gr) => { p['hand' + s] = V(x, y, z); p['dir' + s] = V(...d); p['palm' + s] = V(...m); p['grip' + s] = gr; }; p.lookYaw = -o.yaw * 0.5;
      if (old || i % 3 === 0) { const q = k ? 0.15 : 0.05; h('L', q, 1.3, 0.34, [0, 0.75, 0.6], [-1, 0, 0], 0); h('R', -q, 1.3, 0.34, [0, 0.75, 0.6], [1, 0, 0], 0); } else { const j = k * 0.06; p.hip.y += j; p.footL.y += j; p.footR.y += j; h('L', 0.32 + k * 0.05, 1.93 + j, 0.08, [0.1, 1, 0], [0, 0, 1], k); h('R', -0.32 - k * 0.04, 1.93 + j, 0.1, [-0.1, 1, 0], [0, 0, 1], 1 - k); p.look = -0.12; } return [p, {}]; };
    for (let f = 0; f < FR; f++) {
      const [q, wear] = f < 4 ? pose(o.act, f) : cheer(f - 4), hy = (y) => y > 1.05 ? 1.05 * kh + (y - 1.05) * ks / 1 : y * kh; q.hip.y *= kh; for (const h of ['handL', 'handR']) { q[h].y = hy(q[h].y); q[h].x *= Math.max(1, sx); }
      H.apply(q); for (const k in props) { const w = wear[k]; props[k].visible = !!w; if (w) { props[k].position.set(w[0], k === 'cane' || k === 'broom' || k === 'brush' || /bag/.test(k) ? w[1] : hy(w[1]), w[2]); props[k].rotation.set(w[3], 0, w[4]); } }
      props.cap.material.color.copy(tone(o.wool, 0.8)); props.scarf.material.color.copy(tone([(o.wool[0] + 0.3 * (i % 3)) % 1, o.wool[1], o.wool[2]], 0.9));
      const on = (m, bone, y, z, sx, sy, sz) => { const b = H.b[bone]; m.visible = true; m.quaternion.copy(b.quaternion); m.position.set(0, y, z).applyQuaternion(b.quaternion).add(b.position); m.scale.set(sx, sy, sz); };
      if (o.cap) { const top = H.capTop ??= (() => { const a = parts.skin.attributes.position, r = H.rest.head; let y = 0, z0 = 9, z1 = -9; for (let j = 0; j < a.count; j++) { y = Math.max(y, a.getY(j)); } for (let j = 0; j < a.count; j++) if (a.getY(j) > y - 0.09) { z0 = Math.min(z0, a.getZ(j)); z1 = Math.max(z1, a.getZ(j)); } return [y - r.y, (z0 + z1) / 2 - r.z, (z1 - z0) / 2]; })(); on(props.cap, 'head', top[0] - 0.085, top[1] - 0.006, 0.86, 1.02, 1.08); if (i % 4 === 0) on(props.pom, 'head', top[0] + 0.045, top[1] - 0.01, 1, 1, 1); H.mesh.hair.visible = !/afro|bob|short/.test(o.hair); }
      if (o.scarf) on(props.scarf, 'neck', 0.015, 0.012, 1, 1, 1.05);
      R.render(s, cam); g.drawImage(R.domElement, ((i % PER) * FR + f) * CW, Math.floor(i / PER) * CH, CW, CH);
    }
    s.remove(H.root); H.root.traverse((m) => { m.geometry?.dispose(); m.skeleton?.dispose(); }); for (const k in M) M[k].dispose();
  }
  // culoarea se întinde sub marginea transparentă, ca oamenii să nu aibă contur negru
  const D = g.getImageData(0, 0, out.width, out.height), d = D.data, w = out.width, hh = out.height; for (let pass = 0; pass < 4; pass++) { const src = d.slice(); for (let y = 1; y < hh - 1; y++) for (let x = 1; x < w - 1; x++) { const o = (y * w + x) * 4; if (src[o + 3] > 40 + 0 * pass || (pass && src[o] + src[o + 1] + src[o + 2] && src[o + 3] <= 40 && src[o + 3] === 1)) continue; let r = 0, G = 0, b = 0, n = 0; for (const q of [-4, 4, -w * 4, w * 4]) if (src[o + q + 3] > (pass ? 0 : 40)) { r += src[o + q]; G += src[o + q + 1]; b += src[o + q + 2]; n++; } if (n) { d[o] = r / n; d[o + 1] = G / n; d[o + 2] = b / n; if (!d[o + 3]) d[o + 3] = 1; } } }
  g.putImageData(D, 0, 0); return out.toDataURL('image/png');
});
fs.writeFileSync(path.join(W, 'oameni.png'), Buffer.from(url.split(',')[1], 'base64')); await b.close();
