// Mașinile din trafic și cele parcate: versiuni ușoare ale modelelor reale (tools/build_traffic.mjs), desenate toate din câteva apeluri.
import * as THREE from 'three';
import { snowOn } from './world.js';

const V = new THREE.Vector3(), M = new THREE.Matrix4();

export async function loadStreetCars() {
  const r = await fetch(new URL('../assets/trafic/cars.bin', import.meta.url)); if (!r.ok) throw new Error('cars.bin'); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  return Object.entries(head.cars).map(([id, c]) => ({ id, ...c, lod: c.lod.map(({ v, i, at }) => {
    let o = 4 + n + at; const g = new THREE.BufferGeometry(), raw = new Int16Array(b, o, v * 4), P = new Float32Array(v * 3), K = new Float32Array(v), A = new Float32Array(v * 3); o += v * 8;
    // pentru roți se ține minte și centrul lor, ca să se poată învârti în shader
    for (let q = 0; q < v; q++) { for (let j = 0; j < 3; j++) P[q * 3 + j] = raw[q * 4 + j] / head.scale; K[q] = raw[q * 4 + 3]; if (K[q] > 4) { A[q * 3] = Math.sign(P[q * 3]) * 0.72; A[q * 3 + 1] = c.r; A[q * 3 + 2] = Math.sign(P[q * 3 + 2]) * c.wb / 2; } }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o, v * 4), 4, true)); o += v * 4;
    g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(b, o, v * 4), 4, true)); o += v * 4; g.setAttribute('kind', new THREE.BufferAttribute(K, 1)); g.setAttribute('axle', new THREE.BufferAttribute(A, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, i), 1)); return g;
  }) }));
}

/** Un singur material pentru toată mașina: `kind` spune dacă e vopsea, plastic, geam, far, stop, cauciuc sau jantă. */
function carMaterial(night) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float kind; attribute vec4 tint, st; attribute vec3 axle; varying vec3 vTint; varying vec4 vSt; varying float vKind;
      vec3 spin(vec3 v){ float c=cos(st.x), s=sin(st.x); v.yz=vec2(c*v.y-s*v.z, s*v.y+c*v.z); if(axle.z>0.){ c=cos(st.y); s=sin(st.y); v.xz=vec2(c*v.x+s*v.z, c*v.z-s*v.x); } return v; }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif(kind>4.5) objectNormal = spin(objectNormal); vTint = tint.rgb*tint.rgb; vKind = kind; vSt = st;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif(kind>4.5) transformed = axle+spin(transformed-axle);')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nif(kind>.5) vColor.rgb = vec3(1.);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec4 vSt; varying float vKind;')
      .replace('#include <map_fragment>', 'int k = int(vKind+.5); if(k>0) diffuseColor.rgb = vTint;')
      .replace('#include <roughnessmap_fragment>', 'float shine = step(.3, vTint.g)*step(vTint.r, vTint.b+.01), roughnessFactor = k==0?.27:k==1?mix(.55,.16,shine):k==2?.05:k==3?.12:k==4?.16:k==5?.88:.34;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = k==0?.22:k==1?shine*.95:k==3?.55:k==6?.75:0.;')
      .replace('#include <emissivemap_fragment>', `if(k==3) totalEmissiveRadiance += vec3(1.,.93,.8)*vSt.w*${night ? '6.' : '1.2'}; if(k==4) totalEmissiveRadiance += vec3(1.,.02,.012)*(vSt.w*.5+vSt.z*2.6);`);
  };
  m.customProgramCacheKey = () => 'trafic' + night; if (night) snowOn(m, 0.95); return m;
}

/** Un lot de mașini: begin(), apoi add() pentru fiecare, apoi end(). Coordonatele se țin față de un reper din apropiere, ca departe de centrul hărții să nu tremure. */
export class CarBatch {
  constructor(scene, types, night, max, still) {
    this.m = carMaterial(night); this.at = new THREE.Vector3(); this.L = types.map((t) => t.lod.map((src, lv) => {
      const g = new THREE.BufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); const st = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); st.setUsage(still ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage); g.setAttribute('st', st);
      const I = new THREE.InstancedMesh(g, this.m, max); I.setColorAt(0, new THREE.Color()); I.count = 0; I.frustumCulled = false; I.castShadow = !night && !lv; I.receiveShadow = true; I.visible = false; scene.add(I); return I;
    }));
  }
  begin(x, z) { this.at.set(Math.round(x / 256) * 256, 0, Math.round(z / 256) * 256); for (const l of this.L) for (const I of l) I.count = 0; }
  add(type, lod, matrix, color, roll = 0, steer = 0, brake = 0, light = 0) {
    const I = this.L[type][lod], k = I.count; if (k >= I.instanceMatrix.count) return; I.count++; M.copy(matrix); M.elements[12] -= this.at.x; M.elements[14] -= this.at.z; I.setMatrixAt(k, M); I.setColorAt(k, color); I.geometry.attributes.st.setXYZW(k, roll, steer, brake, light);
  }
  end() { for (const l of this.L) for (const I of l) { I.visible = I.count > 0; if (!I.count) continue; I.position.copy(this.at); for (const a of [I.instanceMatrix, I.instanceColor, I.geometry.attributes.st]) { a.clearUpdateRanges(); a.addUpdateRange(0, I.count * a.itemSize); a.needsUpdate = true; } } }
}

/** Noaptea: lumina farurilor pe drum și halourile lămpilor. */
export class CarLights {
  constructor(scene, max) {
    const add = (g, vs, fs, extra) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {}, vertexShader: vs, fragmentShader: fs, ...extra }), I = new THREE.InstancedMesh(g, m, max); I.count = 0; I.frustumCulled = false; I.renderOrder = 7; scene.add(I); return I; };
    this.pool = add(new THREE.PlaneGeometry(9, 22, 1, 6).rotateX(-Math.PI / 2).translate(0, 0.07, 12.5), 'varying vec2 u; varying float f; void main(){ u=uv; vec4 q=modelViewMatrix*instanceMatrix*vec4(position,1.); f=exp(-.00012*dot(q.xyz,q.xyz)); gl_Position=projectionMatrix*q; }',
      'varying vec2 u; varying float f; void main(){ float y=1.-u.y, a=abs(u.x-.5)*2.; float w=mix(.35,1.,y); float k=smoothstep(w,0.,a)*smoothstep(0.,.12,y)*pow(1.-y,1.6); gl_FragColor=vec4(vec3(1.,.93,.78)*k*.3*f,1.); }', { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    this.glow = add(new THREE.PlaneGeometry(1, 1), 'varying vec2 u; varying vec3 c; void main(){ u=uv-.5; vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); vec3 n=normalize((modelViewMatrix*instanceMatrix*vec4(0.,0.,1.,0.)).xyz); float k=max(0.,dot(n,normalize(-p.xyz))); float red=length(instanceMatrix[0].xyz); c=(red>1.5?vec3(1.,.05,.03)*.5:vec3(1.,.93,.8))*pow(k,3.); float s=(red>1.5?.8:1.7)*(1.+length(p.xyz)*.012); p.xy+=position.xy*s; p.z+=.25; gl_Position=projectionMatrix*p; }',
      'varying vec2 u; varying vec3 c; void main(){ float d=length(u)*2.; gl_FragColor=vec4(c*(pow(max(0.,1.-d),3.)*.8+smoothstep(.16,.0,d)),1.); }'); this.glow.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(max * 64), 16);
  }
  begin(at) { this.at = at; this.pool.count = this.glow.count = 0; }
  add(car, m) {
    M.copy(m); M.elements[12] -= this.at.x; M.elements[14] -= this.at.z; this.pool.setMatrixAt(this.pool.count++, M); const e = M.elements;
    for (const [s, y, z] of [[1, 0.64, car.z + car.L / 2], [-1, 0.64, car.z + car.L / 2], [1, 0.78, car.z - car.L / 2], [-1, 0.78, car.z - car.L / 2]]) { V.set(s * 0.6, y, z).applyMatrix4(M); const back = z < 0, k = back ? -1 : 1, w = back ? 2 : 1, a = this.glow.instanceMatrix.array, o = this.glow.count++ * 16; a.set([w * e[0], w * e[1], w * e[2], 0, e[4], e[5], e[6], 0, k * e[8], k * e[9], k * e[10], 0, V.x, V.y, V.z, 1], o); }
  }
  end() { for (const I of [this.pool, this.glow]) { I.position.copy(this.at); I.instanceMatrix.needsUpdate = true; I.visible = I.count > 0; } }
}
