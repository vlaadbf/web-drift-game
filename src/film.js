// Aspect de filmare: estomparea mișcării calculată din adâncime (habitaclul rămâne clar), granulație, vignetă.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from '../vendor/jsm/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export class MotionBlurPass extends Pass {
  constructor(camera, taps) {
    super(); this.camera = camera; this.prev = new THREE.Matrix4(); this.cur = new THREE.Matrix4(); this.first = true;
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, z: { value: null }, inv: { value: new THREE.Matrix4() }, prev: { value: this.prev }, k: { value: 0 }, near: { value: 0.1 }, far: { value: 1000 }, own: { value: 0 } }, vertexShader: VS,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t, z; uniform mat4 inv, prev; uniform float k, near, far, own;
        float dist(float d){ return near*far/(far-d*(far-near)); }
        void main(){ float d=texture2D(z,vUv).x, e=dist(d); vec4 c=min(texture2D(t,vUv),vec4(7.)); if(e<own||k<=0.){ gl_FragColor=c; return; }
          vec4 w=inv*vec4(vec3(vUv,d)*2.-1.,1.); w/=w.w; vec4 p=prev*w; vec2 v=(vUv-(p.xy/p.w*.5+.5))*k; float l=length(v); v*=min(1.,.07/max(l,1e-5)); if(l<.0006){ gl_FragColor=c; return; }
          float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453), s=1.; vec3 a=c.rgb;
          for(int i=0;i<${taps};i++){ vec2 q=vUv+v*((float(i)+n)/${taps}.-.5); if(dist(texture2D(z,q).x)<own) continue; a+=min(texture2D(t,q).rgb,vec3(7.)); s+=1.; }
          gl_FragColor=vec4(a/s,1.); }` });
    this.q = new FullScreenQuad(this.m);
  }

  /** dt = durata cadrului; own = distanța până la care obiectele țin de mașină și rămân clare. */
  tick(dt, own) { this.dt = dt; this.own = own; }
  render(r, write, read) {
    const u = this.m.uniforms, c = this.camera; this.cur.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    u.t.value = read.texture; u.z.value = read.depthTexture; u.inv.value.copy(this.cur).invert(); u.near.value = c.near; u.far.value = c.far; u.own.value = this.own || 0; u.k.value = this.first ? 0 : Math.min(1.6, 0.017 / Math.max(this.dt || 0.016, 0.004)); this.first = false;
    r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); this.prev.copy(this.cur);
  }
  dispose() { this.m.dispose(); this.q.dispose(); }
}

export class GrainPass extends Pass {
  constructor() {
    super(); this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, s: { value: 0 }, g: { value: 1 } }, vertexShader: VS,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform float s, g; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)+s); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        void main(){ vec2 c=vUv-.5; float r=dot(c,c); vec2 o=c*r*.006*g; vec3 q=vec3(texture2D(t,vUv+o).r,texture2D(t,vUv).g,texture2D(t,vUv-o).b);
          float l=dot(q,vec3(.3,.6,.1)), n=h(floor(gl_FragCoord.xy/1.5))-.5; q+=n*.075*g*(.25+sqrt(l))*(1.-l*.6); q*=1.-r*.75*g; q=mix(vec3(l),q,1.-.12*g); gl_FragColor=vec4(q,1.); }` });
    this.q = new FullScreenQuad(this.m);
  }
  render(r, write, read) { this.m.uniforms.t.value = read.texture; this.m.uniforms.s.value = Math.random(); r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
  dispose() { this.m.dispose(); this.q.dispose(); }
}
