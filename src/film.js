// Aspect de filmare, în cât mai puține treceri peste ecran:
// 1. aer și umbrire (jumătate de rezoluție): lumina farurilor și a stâlpilor în ninsoare, umbra din colțuri
// 2. estomparea mișcării din adâncime, care adaugă și pasul 1
// 3. (bloom) apoi un singur pas final: culoare, claritate, granulație, vignetă, mărire la rezoluția ecranului
import * as THREE from 'three';
import { Pass, FullScreenQuad } from '../vendor/jsm/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quadMat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: VS, fragmentShader });
const U = (value) => ({ value });

export class CameraPass extends Pass {
  constructor(camera, { taps, air, ao, night, count = 3 }) {
    super(); this.camera = camera; this.prev = new THREE.Matrix4(); this.cur = new THREE.Matrix4(); this.first = true; this.air = true; this.night = night;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    const v3 = () => new THREE.Vector3(), lamps = Array.from({ length: count }, () => new THREE.Vector4());
    this.a = quadMat({ z: U(null), near: U(0.1), far: U(1000), cam: U(v3()), F: U(v3()), X: U(v3()), Y: U(v3()), L: U(v3()), D: U(v3()), up: U(v3()), on: U(0), lamps: U(lamps), aspect: U(1), px: U(new THREE.Vector2()) },
      `varying vec2 vUv; uniform sampler2D z; uniform float near, far, on, aspect; uniform vec3 cam, F, X, Y, L, D, up; uniform vec4 lamps[${count}]; uniform vec2 px;
        float lin(vec2 u){ float d=texture2D(z,u).x; return near*far/(far-d*(far-near)); }
        vec3 ray(vec2 u){ u=u*2.-1.; return F+X*u.x+Y*u.y; }
        void main(){
          float d=lin(vUv); vec3 r=ray(vUv), P=r*d; vec2 g=mod(floor(gl_FragCoord.xy),4.); float n=fract((g.x+g.y*4.)*.618+.1);
          float ao=1.;
          ${ao ? `if(d<60.){
            float dx1=lin(vUv+vec2(px.x,0.)), dx0=lin(vUv-vec2(px.x,0.)), dy1=lin(vUv+vec2(0.,px.y)), dy0=lin(vUv-vec2(0.,px.y));
            vec3 ex=abs(dx1-d)<abs(dx0-d)?ray(vUv+vec2(px.x,0.))*dx1-P:P-ray(vUv-vec2(px.x,0.))*dx0, ey=abs(dy1-d)<abs(dy0-d)?ray(vUv+vec2(0.,px.y))*dy1-P:P-ray(vUv-vec2(0.,px.y))*dy0;
            vec3 N=normalize(cross(ex,ey)); float R=mix(.16,.7,smoothstep(1.,7.,d)), s=min(R/(d*length(Y)*2.),.11), o=0.;
            for(int i=0;i<${ao};i++){ float k=(float(i)+n)/${ao}., t=(float(i)+n)*2.4; vec2 q=vUv+vec2(cos(t)/aspect,sin(t))*s*sqrt(k); vec3 v=ray(q)*lin(q)-P; float vv=dot(v,v); o+=max(0.,dot(v,N)-.012*d)*max(0.,1.-vv/(R*R))/(vv+.0009*R)*R; }
            ao=clamp(1.-o*${(0.95 / ao).toFixed(4)},.25,1.); ao=mix(ao,1.,smoothstep(35.,60.,d)); }` : ''}
          vec3 s=vec3(0.); ${air ? `float len=length(r), T=min(d*len,42.); vec3 e=r/len;
          if(on>0.){ float acc=0.; for(int i=0;i<${air};i++){ float k=(float(i)+n)/${air}., t=T*k*k; vec3 h=cam+e*t-L; float l=length(h); vec3 q=h/l; float c=dot(q,D), v=dot(q,up)-dot(D,up); acc+=smoothstep(.83,.985,c)*smoothstep(.1,-.02,v)*2.*k/(1.+l*l*.018); } s+=vec3(1.,.93,.8)*acc*T/${air}.*.0075*on; }
          for(int i=0;i<${count};i++){ vec3 q=cam-lamps[i].xyz; float b=dot(q,e), h=sqrt(max(dot(q,q)-b*b,.12)); s+=vec3(.86,.92,1.)*lamps[i].w*(atan((T+b)/h)-atan(b/h))/h; }` : ''}
          gl_FragColor=vec4(s,ao); }`);
    this.m = quadMat({ t: U(null), z: U(null), air: U(this.rt.texture), hp: U(new THREE.Vector2()), inv: U(new THREE.Matrix4()), prev: U(this.prev), k: U(0), near: U(0.1), far: U(1000), own: U(0), use: U(1) },
      `varying vec2 vUv; uniform sampler2D t, z, air; uniform mat4 inv, prev; uniform float k, near, far, own, use; uniform vec2 hp;
        float dist(float d){ return near*far/(far-d*(far-near)); }
        vec3 fin(vec3 c){ if(use<.5) return c; vec4 a=(texture2D(air,vUv+hp*vec2(-1.,-1.))+texture2D(air,vUv+hp*vec2(1.,-1.))+texture2D(air,vUv+hp*vec2(-1.,1.))+texture2D(air,vUv+hp))*.25; return c*mix(1.,a.a,1./(1.+dot(c,vec3(.25))))+a.rgb; }
        void main(){ float d=texture2D(z,vUv).x, e=dist(d); vec3 c=min(texture2D(t,vUv).rgb,vec3(7.)); if(e<own||k<=0.){ gl_FragColor=vec4(fin(c),1.); return; }
          vec4 w=inv*vec4(vec3(vUv,d)*2.-1.,1.); w/=w.w; vec4 p=prev*w; vec2 v=(vUv-(p.xy/p.w*.5+.5))*k; float l=length(v); v*=min(1.,.07/max(l,1e-5)); if(l<.0012){ gl_FragColor=vec4(fin(c),1.); return; }
          float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), s=1.; vec3 a=c;
          for(int i=0;i<${taps};i++){ vec2 q=vUv+v*((float(i)+n)/${taps}.-.5); if(dist(texture2D(z,q).x)<own) continue; a+=min(texture2D(t,q).rgb,vec3(7.)); s+=1.; }
          gl_FragColor=vec4(fin(a/s),1.); }`);
    this.q = new FullScreenQuad(this.m); this.qa = new FullScreenQuad(this.a);
  }

  setSize(w, h) { const x = Math.max(1, w >> 1), y = Math.max(1, h >> 1); this.rt.setSize(x, y); this.a.uniforms.px.value.set(1 / x, 1 / y); this.m.uniforms.hp.value.set(1 / x, 1 / y); }
  /** dt = durata cadrului; own = distanța până la care obiectele țin de mașină și rămân clare. */
  tick(dt, own) { this.dt = dt; this.own = own; }
  render(r, write, read) {
    const u = this.m.uniforms, c = this.camera, a = this.a.uniforms, e = c.matrixWorld.elements; this.cur.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    u.use.value = this.air ? 1 : 0;
    if (this.air) {
      const h = Math.tan(c.fov * Math.PI / 360); a.z.value = read.depthTexture; a.near.value = c.near; a.far.value = c.far; a.aspect.value = c.aspect; a.cam.value.setFromMatrixPosition(c.matrixWorld);
      a.X.value.set(e[0], e[1], e[2]).multiplyScalar(h * c.aspect); a.Y.value.set(e[4], e[5], e[6]).multiplyScalar(h); a.F.value.set(-e[8], -e[9], -e[10]); r.setRenderTarget(this.rt); this.qa.render(r);
    }
    u.t.value = read.texture; u.z.value = read.depthTexture; u.inv.value.copy(this.cur).invert(); u.near.value = c.near; u.far.value = c.far; u.own.value = this.own || 0; u.k.value = this.first ? 0 : Math.min(1.6, 0.017 / Math.max(this.dt || 0.016, 0.004)); this.first = false;
    r.setRenderTarget(write); this.q.render(r); this.prev.copy(this.cur);
  }
  dispose() { this.m.dispose(); this.a.dispose(); this.rt.dispose(); this.q.dispose(); this.qa.dispose(); }
}

/** Ultimul pas: scena, randată la rezoluția internă, e mărită, accentuată și colorată pentru ecran. */
export class ScreenPass extends Pass {
  constructor(exposure, grain, sharp) {
    super(); this.m = quadMat({ t: U(null), s: U(0), g: U(grain), sharp: U(sharp), px: U(new THREE.Vector2()), toneMappingExposure: U(exposure) },
      `#ifndef saturate
        #define saturate(a) clamp(a,0.,1.)
        #endif
        varying vec2 vUv; uniform sampler2D t; uniform float s, g, sharp; uniform vec2 px;
        #include <tonemapping_pars_fragment>
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)+s); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        void main(){ vec2 c=vUv-.5; float r=dot(c,c); vec3 q=texture2D(t,vUv).rgb, a=texture2D(t,vUv+vec2(px.x,0.)).rgb, b=texture2D(t,vUv-vec2(px.x,0.)).rgb, d=texture2D(t,vUv+vec2(0.,px.y)).rgb, e=texture2D(t,vUv-vec2(0.,px.y)).rgb;
          vec3 lo=min(q,min(min(a,b),min(d,e))), hi=max(q,max(max(a,b),max(d,e))); q=clamp(q+(q-(a+b+d+e)*.25)*sharp,lo,hi);
          q=sRGBTransferOETF(vec4(ACESFilmicToneMapping(q),1.)).rgb;
          float l=dot(q,vec3(.3,.6,.1)), n=h(floor(gl_FragCoord.xy/1.5))-.5; q+=n*.07*g*(.25+sqrt(l))*(1.-l*.6); q*=1.-r*.75*g; q=mix(vec3(l),q,1.-.12*g); gl_FragColor=vec4(q,1.); }`);
    this.q = new FullScreenQuad(this.m);
  }
  render(r, write, read) { const u = this.m.uniforms; u.t.value = read.texture; u.px.value.set(1 / read.width, 1 / read.height); u.s.value = Math.random(); r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
  dispose() { this.m.dispose(); this.q.dispose(); }
}
