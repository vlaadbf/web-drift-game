// Lumina, cerul, zăpada, vântul și copacii, folosite de toate locurile din joc.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { lerp } from './geo.js';
import { rng, NOISE, NOISE_GLSL } from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export const vnoise = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let a = x - i, b = z - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); };

/* ---------- cer ---------- */
export const SUN = V(-0.56, 0.72, 0.62).normalize();
// Cerul e o fotografie panoramică (jumătatea de sus), rotită ca soarele ei să cadă pe direcția SUN.
const SUN_U = 0.6006, SKY_OFF = SUN_U - (Math.atan2(SUN.z, SUN.x) / (2 * PI) + 0.5);
const HORIZON = new THREE.Color(0.74, 0.76, 0.77);
export function skyMaterial(tex, boost = 0) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { tex: { value: tex }, hor: { value: HORIZON }, boost: { value: 0.8 + boost } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = vec4(p.xy, p.w*.99999, p.w); }',
    fragmentShader: `varying vec3 d; uniform sampler2D tex; uniform vec3 hor; uniform float boost;
      void main(){ vec3 r=normalize(d); float u=atan(r.z,r.x)/6.2831853+.5+${SKY_OFF.toFixed(5)}, v=1.-(.5-asin(clamp(r.y,-.06,1.))/3.14159265)/.53125;
        vec3 col=texture2D(tex,vec2(fract(u),v)).rgb; float l=dot(col,vec3(.3,.6,.1)); col=col*1.3+col*pow(l,5.)*boost;
        col=mix(hor,col,smoothstep(-.01,.13,r.y)*.9+.1*step(.0,r.y));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Fotografiile din assets/ (Poly Haven, CC0). */
export async function loadAssets(aniso, night) {
  const L = new THREE.TextureLoader(), url = (f) => new URL('../assets/' + f, import.meta.url).href;
  const get = async (f, { srgb = true, repeat = true, mip = true } = {}) => { const t = await L.loadAsync(url(f)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = mip ? aniso : 1; if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } return t; };
  // se descarcă doar texturile vremii alese
  const flat = { srgb: false }, card = { repeat: false }, day = (f, o) => night ? null : get(f, o), win = (f, o) => night ? get(f, o) : null;
  const [asphalt, oakBark, pineBark, oak, pine, sky, normal, grass, dirt, blades, snow, snowN, packN] = await Promise.all([get('asphalt.jpg', flat), get('bark_oak.jpg'), get('bark_pine.jpg'), get('leaves.webp', card), get('fir.webp', card),
    day('sky.jpg', { repeat: false, mip: false }), day('asphalt_n.jpg', flat), day('grass.jpg'), day('dirt.jpg'), day('blades.webp', card), win('snow.jpg', flat), win('snow_n.webp', flat), win('pack_n.jpg', flat)]);
  if (sky) sky.wrapS = THREE.RepeatWrapping; return { sky, asphalt, normal, grass, dirt, snow, snowN, packN, bark: { oak: oakBark, pine: pineBark }, leaf: { oak, pine }, blades };
}

/** Cer de noapte: aproape negru, cu ceața luminată în direcția farurilor. */
export function nightSky() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { fog: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, dir: { value: V(0, 0, 1) } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = vec4(p.xy, p.w*.99999, p.w); }',
    fragmentShader: `varying vec3 d; uniform vec3 fog, glow, dir;
      void main(){ vec3 r=normalize(d); float h=exp(-max(r.y,0.)*2.6), b=pow(max(dot(normalize(r.xz),normalize(dir.xz)),0.),6.);
        gl_FragColor=vec4(mix(vec3(.0062,.0064,.0076),fog,h)+glow*b*exp(-max(r.y,0.)*3.6),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Zăpadă așezată pe fețele orientate în sus, pentru orice material standard. */
/** Timpul vântului, comun frunzelor, ierbii și steagurilor. */
export const WIND = { value: 0 };
export function windy(m, kind) {
  const prev = m.onBeforeCompile, k = { leaf: `float a = min(1.,position.y*.13)*.09; transformed.xz += a*(vec2(sin(wT*1.3+wP.x*.09+wP.z*.05),cos(wT*1.1+wP.z*.08))+.35*vec2(sin(wT*4.1+position.x*3.+wP.x),cos(wT*3.7+position.z*3.)));`,
    grass: `float a = max(0.,position.y)*.3; transformed.xz += a*vec2(sin(wT*2.2+wP.x*.35+wP.z*.2),cos(wT*1.9+wP.z*.33));`,
    flag: `float a = position.z; transformed.x += a*(sin(wT*6.5-a*7.+position.y*1.3+wP.x+wP.z)*.2+sin(wT*2.1+wP.x)*.28); transformed.z *= .96;` }[kind];
  m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); s.uniforms.wT = WIND; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wT;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 wP = vec3(0.);\n#ifdef USE_INSTANCING\nwP = instanceMatrix[3].xyz;\n#endif\n${k} }`); };
  m.customProgramCacheKey = () => 'vânt' + kind + (prev ? 'p' : '') + (kind === 'grass' ? 'g' : ''); return m;
}

export function snowOn(m, amount = 1, leafy = false) {
  const prev = m.onBeforeCompile, was = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : prev ? 'f' : '';
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); s.uniforms.tNoise = NOISE;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 sWp; varying vec3 sWn;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 sP = vec4(transformed,1.); vec3 sN = objectNormal;
      #ifdef USE_INSTANCING
        sP = instanceMatrix*sP; sN = mat3(instanceMatrix)*sN;
      #endif
      sWp = (modelMatrix*sP).xyz; sWn = mat3(modelMatrix)*sN;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 sWp; varying vec3 sWn; ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float n = vn(sWp.xz*${leafy ? '3.1' : '2.2'}+sWp.y*1.7)*.6+vn(sWp.zx*9.+sWp.y*5.)*.4; float k = smoothstep(${leafy ? '.1,.75' : '.35,.75'}, normalize(sWn).y+(n-.5)*${leafy ? '1.1' : '.5'})*${amount.toFixed(2)}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8,.83,.88), k); }`);
  };
  m.customProgramCacheKey = () => 'snow' + amount + leafy + (was || ''); return m;
}

export const NIGHT_SNOW = `
      float mid = nn(wp*1.7), aa = fwidth(fd.r)+.015; gAsp = 1.-smoothstep(-aa,aa,fd.r+(mid-.5)*.22+(nn(wp*7.)-.5)*.12);
      vec4 a1 = texture2D(tAsp, wp*.36); float s1 = texture2D(tSnow, wp*.21).r, s2 = texture2D(tSnow, wp.yx*.057+.3).r, s = (s1*.62+s2*.38)*1.7;
      float lump = nn(wp*.9)*.6+nn(wp*2.7)*.4;
      // zăpadă bătătorită pe pistă, cu făgașe lucioase; pe margine zăpadă adâncă, călcată
      float lane = fd.g+nn(wp*.13)*1.6, rut = smoothstep(.45,.0,abs(abs(mod(lane,3.4)-1.7)-.75))*step(fd.g,-.6);
      float bare = smoothstep(.52,.78,nn(wp*.16+3.)*.5+nn(wp*.7)*.2+rut*.34+(1.-s1)*.12)*gAsp;
      vec3 packed = vec3(.60,.63,.68)*(.7+lump*.26)*(.55+s*.45)*(1.-rut*.24)*(.9+a1.r*.14);
      vec3 grs = vec3(.80,.83,.88)*(.82+lump*.16)*(.5+s*.5), asp = mix(packed, vec3(.10,.105,.115)*(.6+a1.r*.7), bare*.8);
      grs += step(.9965,hh(floor(wp*90.)))*.8/(1.+vViewPosition.z*.15); gWet = max(rut*.55, bare);`;

export function environment(renderer, A, night, size = 256) {
  // hartă de reflexii făcută din același cer + o linie de copaci și sol
  const s = new THREE.Scene(), m = night ? nightSky() : skyMaterial(A.sky, 5), dome = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), m); m.toneMapped = false; s.add(dome); if (night) m.uniforms.fog.value.setRGB(0.03, 0.032, 0.036);
  const g = new THREE.Mesh(new THREE.CircleGeometry(58, 40), new THREE.MeshBasicMaterial({ color: night ? new THREE.Color(0.02, 0.021, 0.024) : new THREE.Color(0.13, 0.13, 0.125) })); g.rotation.x = -PI / 2; g.position.y = -1.2; s.add(g);
  const N = 120, pos = []; const top = (i) => 1.3 + vnoise(i * 0.7, 3) * 3.2 + vnoise(i * 0.13, 9) * 3.5;
  for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, b = (i + 1) / N * 2 * PI, p = [Math.cos(a) * 50, Math.sin(a) * 50, Math.cos(b) * 50, Math.sin(b) * 50], h0 = top(i % N), h1 = top((i + 1) % N); pos.push(p[0], -2, p[1], p[2], -2, p[3], p[2], h1, p[3], p[0], -2, p[1], p[2], h1, p[3], p[0], h0, p[1]); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.add(new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: night ? new THREE.Color(0.004, 0.004, 0.005) : new THREE.Color(0.05, 0.075, 0.035), side: THREE.DoubleSide })));
  // noaptea, lămpile pistei dau sclipiri pe vopsea și pe geamuri
  if (night) for (let i = 0; i < 11; i++) { const a = i / 11 * 2 * PI + vnoise(i, 5) * 0.4, l = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(26, 27, 29) })); l.position.set(Math.cos(a) * 46, 7 + vnoise(i, 2) * 7, Math.sin(a) * 46); s.add(l); }
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, 0, 0.1, 100, { size }); p.dispose(); return rt.texture;
}

/** Ziua, vopseaua oglindește locul adevărat: scena văzută de la înălțimea mașinii, pe linia dreaptă. */
export function probe(renderer, scene, sky, size, x, y, z) {
  const b = sky.material.uniforms.boost, was = b.value; b.value = 5.8; sky.position.set(x, y, z);
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(scene, 0, 0.3, 1500, { size, position: V(x, y + 1.1, z) }); p.dispose(); b.value = was; return rt.texture;
}


/** Drum de cursă: aceeași noapte cu zăpadă, dar carosabilul e curățat. */
export const CLEARED = NIGHT_SNOW.replace('*gAsp;\n      vec3 packed', '*gAsp; bare = max(bare, smoothstep(-1.1,-2.6,fd.g+(nn(wp*.6)-.5)*1.6)*(.86+.14*s1)*gAsp);\n      vec3 packed');

/** Haloul lămpilor aprinse, câte un punct pentru fiecare. */
export const lampGlow = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 800 } },
      vertexShader: 'uniform float h; varying float k; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); float d=length(v.xyz); k=exp(-d*.011); gl_Position=projectionMatrix*v; gl_PointSize=min(500.,h*(7./d+.035)); }',
      fragmentShader: 'varying float k; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p); float a=exp(-r*r*260.)*14.+exp(-r*9.)*1.1+pow(max(0.,1.-r),3.)*.09+exp(-abs(p.y)*70.)*exp(-abs(p.x)*4.5)*.5; a*=smoothstep(1.,.75,r); gl_FragColor=vec4(vec3(.93,.96,1.)*a*k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });

/** Copacii: coroană din planuri cu frunze, trunchi și, pentru depărtare, imaginea randată a aceluiași copac. */
export function treeKit(renderer, T, night, leaves) {
  const S = (o) => new THREE.MeshStandardMaterial(o);
  // frunzele sunt planuri subțiri: păstrăm normala dinspre exterior pe ambele fețe, altfel spatele iese negru
  const foliage = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; return m; };
  const leafMat = (kind) => windy(foliage(S({ map: T.leaf[kind], alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, color: night ? new THREE.Color(0.75, 0.75, 0.75) : kind === 'oak' ? new THREE.Color(1.35, 1.5, 1.2) : new THREE.Color(1.3, 1.35, 1.25) })), 'leaf');
  const lm = { oak: leafMat('oak'), pine: leafMat('pine') }, bark = { oak: S({ map: T.bark.oak, roughness: 1 }), pine: S({ map: T.bark.pine, color: 0xb0a8a0, roughness: 1 }) };
  const cards = (kind) => {
    const g = [], r = rng(kind === 'oak' ? 9 : 17), q = new THREE.Object3D();
    if (kind === 'oak') for (let i = 0; i < leaves; i++) {
      const u = r() * 2 - 1, a = r() * 2 * PI, rr = 0.62 + 0.38 * r(), s = Math.sqrt(1 - u * u), c = V(Math.cos(a) * s * 2.7 * rr, 5.4 + u * 2.35 * rr, Math.sin(a) * s * 2.7 * rr);
      const p = new THREE.PlaneGeometry(2.1, 2.1); q.position.copy(c); q.rotation.set(r() * 6, r() * 6, r() * 6); q.updateMatrix(); p.applyMatrix4(q.matrix);
      const n = p.attributes.normal, w = p.attributes.position; for (let j = 0; j < 4; j++) { const d = V(w.getX(j), (w.getY(j) - 4.6) * 1.1, w.getZ(j)).normalize(); n.setXYZ(j, d.x, d.y, d.z); } g.push(p);
    } else for (let l = 0; l < 15; l++) {
      const t = l / 15, cnt = Math.round(lerp(8, 4, t)), len = lerp(2.7, 0.7, t);
      for (let i = 0; i < cnt; i++) { const a = (i + r() * 0.5) / cnt * 2 * PI + l, p = new THREE.PlaneGeometry(len * 0.95, len * 1.15).translate(0, len * 0.55, 0); q.position.set(0, 1.5 + t * 8.2, 0); q.rotation.set(1.75 + r() * 0.35, 0, 0); q.rotation.order = 'YXZ'; q.rotation.y = a; q.updateMatrix(); p.applyMatrix4(q.matrix); const n = p.attributes.normal, w = p.attributes.position; for (let j = 0; j < 4; j++) { const d = V(w.getX(j), 0.9, w.getZ(j)).normalize(); n.setXYZ(j, d.x, d.y, d.z); } g.push(p); }
    }
    return mergeGeometries(g);
  };
  const trunkG = { oak: mergeGeometries([new THREE.CylinderGeometry(0.1, 0.24, 5, 7).translate(0, 2.4, 0), ...[0, 2.1, 4.2].map((a) => new THREE.CylinderGeometry(0.04, 0.1, 2.6, 5).translate(0, 1.2, 0).rotateZ(0.7).rotateY(a).translate(0, 3.3, 0))]), pine: new THREE.CylinderGeometry(0.03, 0.2, 10, 7).translate(0, 5, 0) };
  if (night) { snowOn(lm.oak, 0.95, true); snowOn(lm.pine, 0.95, true); }
  const cardG = { oak: cards('oak'), pine: cards('pine') };
  const setT = (o, p) => { o.position.set(p[0], p[1], p[2]); o.rotation.y = p[3]; o.scale.setScalar(p[4]); };
  const far = (kind) => {
    // pădurea îndepărtată: imaginea randată a aceluiași copac, pusă pe planuri încrucișate
    const ts = new THREE.Scene(); ts.add(new THREE.Mesh(cardG[kind], lm[kind]), new THREE.Mesh(trunkG[kind], bark[kind]), new THREE.HemisphereLight(0xc4d6f0, 0x4a4a30, 1.6)); const dl = new THREE.DirectionalLight(0xffe6c0, 2.6); dl.position.set(-3, 5, 6); ts.add(dl);
    const h = kind === 'oak' ? 9 : 10.6, rt = new THREE.WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
    const cam = new THREE.OrthographicCamera(-h / 2, h / 2, h, 0, 0.1, 60); cam.position.set(0, 0, 25); const old = renderer.getClearAlpha(), oc = renderer.getClearColor(new THREE.Color()); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0x2c3a1c, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(ts, cam); renderer.setRenderTarget(null); renderer.setClearColor(oc, old); renderer.toneMapping = tm;
    const q1 = new THREE.PlaneGeometry(h, h).translate(0, h / 2, 0), ig = mergeGeometries([q1, q1.clone().rotateY(PI / 2)]); if (night) { const n = ig.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); }
    const im = night ? new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.35, side: THREE.DoubleSide, color: 0xb0b4ba }) : new THREE.MeshBasicMaterial({ map: rt.texture, alphaTest: 0.35, side: THREE.DoubleSide, color: 0xc8c8c8 });
    // imaginea are culoarea înmulțită cu transparența; o împărțim la loc, altfel copacii au contur negru
    im.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb /= max(diffuseColor.a, .05);'); };
    return { ig, im };
  };
  return { foliage, lm, bark, cardG, trunkG, setT, far };
}

