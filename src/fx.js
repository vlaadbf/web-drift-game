// Fum de cauciuc și urme pe asfalt.
import * as THREE from 'three';
import { smokeTexture } from './textures.js';

export class Smoke {
  constructor(max, sun) {
    this.max = max; this.p = []; this.i = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); this.b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('ia', this.a); g.setAttribute('ib', this.b); g.instanceCount = 0;
    this.m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: smokeTexture() }, sun: { value: sun } },
      vertexShader: `attribute vec4 ia, ib; varying vec2 u; varying vec4 k; varying vec3 L; uniform vec3 sun;
        void main(){ float c=cos(ib.x), s=sin(ib.x); u=position.xy*.5+.5; vec2 q=mat2(c,-s,s,c)*position.xy*ia.w; vec4 v=viewMatrix*vec4(ia.xyz,1.); v.xy+=q; k=vec4(ib.yzw,length(v.xyz)); L=(viewMatrix*vec4(sun,0.)).xyz; L.xy=L.xy; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform sampler2D t; varying vec2 u; varying vec4 k; varying vec3 L;
        void main(){ float a=texture2D(t,u).a*k.x; a*=smoothstep(.35,1.6,k.w); if(a<.004) discard; vec2 n=u*2.-1.; float li=.5+.5*clamp(dot(vec3(n,.75),L),-1.,1.);
          vec3 c=mix(vec3(.36,.38,.42),vec3(.98,.94,.88),li)*mix(1.,.62,k.y); c=mix(c,vec3(.33,.25,.16),k.z); gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    this.list = Array.from({ length: max }, () => ({ life: 0 }));
  }

  emit(x, y, z, vx, vy, vz, { size = 0.35, grow = 1.6, life = 1.8, alpha = 0.4, dirt = 0, shade = 0 } = {}) {
    const p = this.list[this.i]; this.i = (this.i + 1) % this.max;
    Object.assign(p, { x, y, z, vx, vy, vz, s: size, grow, life, max: life, alpha, dirt, shade, r: Math.random() * 6.28, w: (Math.random() - 0.5) * 0.9 });
  }

  update(dt, cam) {
    const L = [];
    for (const p of this.list) {
      if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) continue;
      const d = Math.exp(-dt * 1.7); p.vx = p.vx * d + 0.35 * dt; p.vz = p.vz * d + 0.2 * dt; p.vy = p.vy * d + 0.35 * dt; p.x += p.vx * dt; p.y = Math.max(p.s * 0.35, p.y + p.vy * dt); p.z += p.vz * dt;
      p.s += p.grow * dt * (0.35 + 0.65 * p.life / p.max); p.r += p.w * dt; p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2; L.push(p);
    }
    L.sort((a, b) => b.d - a.d);
    L.forEach((p, i) => { const t = 1 - p.life / p.max; this.a.setXYZW(i, p.x, p.y, p.z, p.s); this.b.setXYZW(i, p.r, p.alpha * Math.min(1, t * 9) * (1 - t) ** 1.4, p.shade, p.dirt); });
    this.mesh.geometry.instanceCount = L.length; this.mesh.visible = L.length > 0; this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

export class Skids {
  constructor(max) {
    this.max = max; this.i = 0; this.last = [null, null, null, null];
    const g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(max * 12), 3); this.col = new THREE.BufferAttribute(new Float32Array(max * 16), 4);
    const idx = []; for (let i = 0; i < max; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    g.setAttribute('position', this.pos); g.setAttribute('color', this.col); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 0.5;
  }

  /** Adaugă o bucată de urmă pentru roata w; dir = direcția de mers a roții. */
  add(w, x, z, dx, dz, alpha, dirt = false) {
    const L = this.last[w]; if (alpha < 0.03) { this.last[w] = null; return; }
    const l = Math.hypot(dx, dz) || 1, W = 0.095, a = [x + dz / l * W, z - dx / l * W, x - dz / l * W, z + dx / l * W, alpha, x, z];
    if (!L) { this.last[w] = a; return; }
    const dist = Math.hypot(x - L[5], z - L[6]); if (dist < 0.14) return; if (dist > 3) { this.last[w] = a; return; }
    const i = this.i, y = 0.009, c = dirt ? [0.06, 0.04, 0.02] : [0.006, 0.006, 0.007];
    this.pos.setXYZ(i * 4, L[0], y, L[1]); this.pos.setXYZ(i * 4 + 1, L[2], y, L[3]); this.pos.setXYZ(i * 4 + 2, a[0], y, a[1]); this.pos.setXYZ(i * 4 + 3, a[2], y, a[3]);
    for (let j = 0; j < 4; j++) this.col.setXYZW(i * 4 + j, ...c, j < 2 ? L[4] : alpha);
    this.pos.addUpdateRange(i * 12, 12); this.col.addUpdateRange(i * 16, 16); this.pos.needsUpdate = this.col.needsUpdate = true;
    this.i = (i + 1) % this.max; this.last[w] = a;
  }
}
