// Oamenii de pe margine: 135 de înfățișări vara și alte 135 iarna (tools/build_people.py), fiecare cu ce are de făcut. Se bucură de drift și se feresc mereu din calea mașinii.
import * as THREE from 'three';
import { WIND } from './world.js';

const KINDS = 135, PER = 9, FRAMES = 6, ROWS = KINDS / PER, TALL = 2.35, WIDE = TALL * 72 / 160;

export async function loadCrowd(night) { const t = await new THREE.TextureLoader().loadAsync(new URL(`../assets/oameni/${night ? 'iarna' : 'vara'}.webp`, import.meta.url).href); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

/** Al câtelea om stă într-un loc: vecinii sunt mereu diferiți. */
export const who = (i, seed) => (i * 37 + Math.abs(seed) * 11) % KINDS;

export function crowd(scene, tex, max, night, world) {
  const g = new THREE.InstancedBufferGeometry(), w = WIDE / 2, at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), id = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, w, TALL, 0, -w, TALL, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', at); g.setAttribute('who', id); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { t: { value: tex }, time: WIND, hype: { value: 0 }, head: { value: new THREE.Vector4() }, dir: { value: new THREE.Vector3() }, fogC: { value: scene.fog.color }, fogD: { value: scene.fog.density } },
    vertexShader: `attribute vec4 at, who; uniform float time, hype; uniform vec4 head; uniform vec3 dir; varying vec2 u; varying float d, L;
      void main(){ vec4 b=modelViewMatrix*vec4(at.xyz,1.); vec3 c=(vec4(-b.xyz,0.)*viewMatrix).xyz; vec2 f=normalize(c.xz); vec3 p=vec3(f.y,0.,-f.x)*position.x*at.w+vec3(0.,position.y*at.w,0.);
        float k=floor(mod(time*(.55+who.y*.4)+who.z,4.)); if(hype>who.y*.85+.12) k=4.+floor(mod(time*(5.+who.y*3.)+who.z,2.));
        u=vec2((mod(who.x,${PER}.)*${FRAMES}.+k+position.x/${WIDE.toFixed(4)}+.5)/${PER * FRAMES}., 1.-(floor(who.x/${PER}.+.001)+1.-position.y/${TALL})/${ROWS}.);
        vec3 h=(modelMatrix*vec4(at.xyz,1.)).xyz+vec3(0.,1.,0.)-head.xyz; float e=length(h); L=who.w+head.w*smoothstep(.8,.97,dot(h/e,dir))*min(1.6,220./(e*e+30.));
        vec4 q=b+viewMatrix*vec4(p,0.); d=length(q.xyz); gl_Position=projectionMatrix*q; }`,
    fragmentShader: `uniform sampler2D t; uniform vec3 fogC; uniform float fogD; varying vec2 u; varying float d, L;
      void main(){ vec4 c=texture2D(t,u); if(c.a<.45) discard; vec3 o=c.rgb*L*${night ? 'vec3(.8,.88,1.)' : 'vec3(1.)'}; float f=1.-exp(-fogD*fogD*d*d); gl_FragColor=vec4(mix(o,fogC,f),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; scene.add(o);
  let P = []; // { x, z: locul lui; ox, oz: cât s-a dat la o parte; gone: nu are unde să se ferească }
  const put = (i) => { const p = P[i], x = p.x + p.ox, z = p.z + p.oz; at.setXYZW(i, x - o.position.x, p.ox || p.oz ? world.ground(x, z) : p.y, z - o.position.z, p.gone ? 0 : 1); }, free = (x, z) => world.wallD(x, z) < -0.25;
  return { uniforms: m.uniforms, mesh: o, get list() { return P; },
    /** list: [x, y, z, _, omul, întâmplare], cei mai apropiați primii. Cine tocmai s-a ferit rămâne unde a ajuns. */
    place(list, x, z) {
      const old = new Map(P.filter((p) => p.ox || p.oz || p.gone).map((p) => [p.key, p])); o.position.set(Math.round(x / 256) * 256, 0, Math.round(z / 256) * 256);
      P = list.slice(0, max).map((q) => old.get(q) || { key: q, x: q[0], y: q[1], z: q[2], ox: 0, oz: 0, gone: false }); P.forEach((p, i) => { const q = p.key; put(i); id.setXYZW(i, q[4], q[5], q[3] * 8, night ? 0.24 : 0.78 + q[3] * 0.22); }); g.instanceCount = P.length; at.needsUpdate = id.needsUpdate = true;
    },
    /** Nimeni nu poate fi lovit: cine e pe drumul mașinii pleacă la timp, iar lângă caroserie rămâne mereu loc liber. */
    dodge(dt, c) {
      const v = Math.hypot(c.vx, c.vz), s = Math.sin(c.yaw), k = Math.cos(c.yaw), HX = c.hx, HZ = c.hz; let moved = false; const dx0 = v > 0.8 ? c.vx / v : s, dz0 = v > 0.8 ? c.vz / v : k, side = Math.abs(dx0 * k - dz0 * s), half = HX * Math.sqrt(1 - side * side) + HZ * side, nose = HZ * Math.sqrt(1 - side * side) + HX * side;
      for (let i = 0; i < P.length; i++) {
        const p = P[i]; let x = p.x + p.ox, z = p.z + p.oz; const rx = x - c.x, rz = z - c.z; if (rx * rx + rz * rz > (18 + v * 1.4) ** 2) { if (p.gone || p.ox || p.oz) { p.ox = p.oz = 0; p.gone = false; put(i); moved = true; } continue; }
        const x0 = x, z0 = z, ahead = rx * dx0 + rz * dz0, lat = rx * dz0 - rz * dx0, room = half + 0.9;
        if (v > 0.8 && ahead > -nose && ahead < nose + 2 + v * 1.3 && Math.abs(lat) < room) { // pe drumul mașinii: la o parte, destul de repede cât să ajungă înaintea ei
          const T = Math.max(0.05, (ahead - nose - 0.5) / v), go = (sg) => { const need = room - lat * sg, m = Math.min(need, Math.max(2.6, need / T * 1.4) * dt); return [x + dz0 * sg * m, z - dx0 * sg * m, x + dz0 * sg * need, z - dx0 * sg * need]; }, sg = lat >= 0 ? 1 : -1; let q = go(sg); if (!free(q[2], q[3])) { const r = go(-sg); if (free(r[2], r[3]) && T > 0.6) q = r; } x = q[0]; z = q[1];
        } else if (p.ox || p.oz) { const l = Math.hypot(p.ox, p.oz), m = Math.max(0, 1 - 1.1 * dt / l), nx = p.x + p.ox * m, nz = p.z + p.oz * m, a = nx - c.x, b = nz - c.z; if (Math.max(Math.abs(a * k - b * s) - HX, Math.abs(a * s + b * k) - HZ) > 0.9 && (v < 0.8 || Math.hypot(a, b) > 9)) { x = nx; z = nz; if (l < 0.05) { x = p.x; z = p.z; } } }
        // ultima siguranță: distanța până la caroserie nu scade niciodată sub 45 cm
        const a = x - c.x, b = z - c.z, l = a * k - b * s, f = a * s + b * k, gl = Math.abs(l) - HX, gf = Math.abs(f) - HZ; if (gl < 0.45 && gf < 0.45) { let L = l, F = f; if (gl > gf || Math.abs(c.vx * s + c.vz * k) > 1) L = (l < 0 ? -1 : 1) * (HX + 0.45); else F = (f < 0 ? -1 : 1) * (HZ + 0.45); x = c.x + L * k + F * s; z = c.z - L * s + F * k; }
        const out = !free(x, z) && (x !== p.x || z !== p.z); if (x === x0 && z === z0 && out === p.gone) continue; p.gone = out; p.ox = x - p.x; p.oz = z - p.z; put(i); moved = true;
      }
      if (moved) at.needsUpdate = true;
    } };
}
