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
      transparent: true, depthWrite: false, uniforms: { t: { value: smokeTexture() }, sun: { value: sun }, tint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 ia, ib; varying vec2 u; varying vec4 k; varying vec3 L; uniform vec3 sun;
        void main(){ float c=cos(ib.x), s=sin(ib.x); u=position.xy*.5+.5; vec2 q=mat2(c,-s,s,c)*position.xy*ia.w; vec4 v=viewMatrix*vec4(ia.xyz,1.); v.xy+=q; k=vec4(ib.yzw,length(v.xyz)); L=(viewMatrix*vec4(sun,0.)).xyz; L.xy=L.xy; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform sampler2D t; varying vec2 u; varying vec4 k; varying vec3 L; uniform vec3 tint;
        void main(){ float a=texture2D(t,u).a*k.x; a*=smoothstep(.35,1.6,k.w); if(a<.004) discard; vec2 n=u*2.-1.; float li=.5+.5*clamp(dot(vec3(n,.75),L),-1.,1.);
          vec3 c=mix(vec3(.36,.38,.42),vec3(.98,.94,.88),li)*mix(1.,.62,k.y); c=mix(c,vec3(.33,.25,.16),k.z); gl_FragColor=vec4(c*tint,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    this.list = Array.from({ length: max }, () => ({ life: 0 }));
  }

  emit(x, y, z, vx, vy, vz, { size = 0.35, grow = 1.6, life = 1.8, alpha = 0.4, dirt = 0, shade = 0, fall = 0 } = {}) {
    const p = this.list[this.i]; this.i = (this.i + 1) % this.max;
    Object.assign(p, { x, y, z, vx, vy, vz, s: size, grow, life, max: life, alpha, dirt, shade, fall, r: Math.random() * 6.28, w: (Math.random() - 0.5) * 0.9 });
  }

  update(dt, cam) {
    const L = [];
    for (const p of this.list) {
      if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) continue;
      const d = Math.exp(-dt * 1.7); p.vx = p.vx * d + 0.35 * dt; p.vz = p.vz * d + 0.2 * dt; p.vy = p.vy * d + (0.35 - p.fall) * dt; p.x += p.vx * dt; p.y = Math.max(p.s * 0.35 + (this.floor ? this.floor(p.x, p.z) : 0), p.y + p.vy * dt); p.z += p.vz * dt;
      p.s += p.grow * dt * (0.35 + 0.65 * p.life / p.max); p.r += p.w * dt; p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2; L.push(p);
    }
    L.sort((a, b) => b.d - a.d);
    L.forEach((p, i) => { const t = 1 - p.life / p.max; this.a.setXYZW(i, p.x, p.y, p.z, p.s); this.b.setXYZW(i, p.r, p.alpha * Math.min(1, t * 9) * (1 - t) ** 1.4, p.shade, p.dirt); });
    this.mesh.geometry.instanceCount = L.length; this.mesh.visible = L.length > 0; this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

export class Skids {
  constructor(max, ground = () => 0) {
    this.max = max; this.i = 0; this.ground = ground; this.last = [null, null, null, null];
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
    [[L[0], L[1]], [L[2], L[3]], [a[0], a[1]], [a[2], a[3]]].forEach(([u, v], j) => this.pos.setXYZ(i * 4 + j, u, y + this.ground(u, v), v));
    for (let j = 0; j < 4; j++) this.col.setXYZW(i * 4 + j, ...c, j < 2 ? L[4] : alpha);
    this.pos.addUpdateRange(i * 12, 12); this.col.addUpdateRange(i * 16, 16); this.pos.needsUpdate = this.col.needsUpdate = true;
    this.i = (i + 1) % this.max; this.last[w] = a;
  }
}

/** Ninsoare în jurul camerei: fulgi alungiți de viteză, luminați de faruri. */
export class Snowfall {
  constructor(n) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('s', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.u = { cam: { value: new THREE.Vector3() }, off: { value: new THREE.Vector3() }, rel: { value: new THREE.Vector3() }, head: { value: new THREE.Vector3() }, dir: { value: new THREE.Vector3(0, 0, 1) }, on: { value: 0 }, car: { value: new THREE.Matrix4() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: `attribute vec4 s; uniform vec3 cam, off, rel, head, dir; uniform float on; uniform mat4 car; varying vec2 u; varying float b;
        void main(){ vec3 B=vec3(34.,13.,34.); vec3 p=mod(s.xyz*B+off*(.75+.5*s.w)-cam,B)-B*.5; p.y+=2.; vec3 w=cam+p;
          vec3 q=(car*vec4(w,1.)).xyz; float in_=step(abs(q.x),.86)*step(-2.25,q.z)*step(q.z,2.1)*step(q.y,1.42);
          vec3 h=w-head; float d=length(h); float beam=smoothstep(.80,.97,dot(h/d,dir))*on*2.6/(1.+d*d*.035);
          b=(.035+beam)*(1.-in_)*smoothstep(17.,9.,length(p)); vec4 v=viewMatrix*vec4(w,1.); vec3 rv=(viewMatrix*vec4(rel,0.)).xyz*.011;
          vec2 a=rv.xy-v.xy/min(v.z,-.3)*rv.z*1.; float l=length(a); vec2 t=l>1e-4?a/l:vec2(0.,1.); float r=.006+.009*s.w; l=min(l,.35);
          v.xy+=vec2(t.y,-t.x)*position.x*r+t*position.y*(r+l*.5); b*=r/(r+l*.35); u=position.xy; if(v.z>-.6) b=0.; gl_Position=b<=0.0005?vec4(2.,2.,2.,1.):projectionMatrix*v; }`,
      fragmentShader: `varying vec2 u; varying float b; void main(){ float a=smoothstep(1.,.15,length(u)); gl_FragColor=vec4(vec3(.92,.96,1.)*b,min(1.,a*(.3+b)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }

  update(dt, camera, body, dir, vx, vz, on) {
    const U = this.u; U.cam.value.copy(camera.position); U.off.value.x += 1.1 * dt; U.off.value.y -= 1.7 * dt; U.off.value.z += 0.5 * dt; U.rel.value.set(1.1 - vx, -1.7, 0.5 - vz);
    U.head.value.set(0, 0.68, 1.9); body.localToWorld(U.head.value); U.dir.value.copy(dir); U.on.value = on ? 1 : 0; U.car.value.copy(body.matrixWorld).invert();
  }
}
