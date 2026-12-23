// Oamenii de pe margine: trecători și spectatori care reacționează la drift.
import * as THREE from 'three';
import { Human } from './human.js';
import { rng } from './textures.js';
import { WIND } from './world.js';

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





