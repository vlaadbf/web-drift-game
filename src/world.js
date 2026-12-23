// Pista de drift: contur calculat dintr-un câmp de distanțe, din care ies asfaltul, bordurile, parapetul și coliziunile.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { lerp, smooth, sweepPlan, Kit } from './geo.js';
import { MAPS } from './maps.js';
import { japanDecor } from './japan.js';
import { inStands, stripDecor } from './strip.js';
import { bannerTexture, canvasTexture, rng, NOISE, NOISE_GLSL } from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
let X0 = -190, Z0 = -170, NX = 381, NZ = 311, OX = 186, OZ = 166; // grilă de 1 m; o hartă poate cere alta (map.grid)

/** Puncte egale pe o linie [x, z, semilățime, înălțime?], cu lățime, tangentă și curbură. */
function spaced(line, closed, n) {
  const curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => V(x, 0, z)), closed, 'centripetal'); curve.arcLengthDivisions = closed ? 1200 : 200;
  const pts = curve.getSpacedPoints(n).slice(0, closed ? n : n + 1), len = curve.getLength(), ds = len / n, m = pts.length, idx = (i) => closed ? (i + m) % m : Math.min(m - 1, Math.max(0, i));
  const S = pts.map((p, i) => {
    let w = 0, s = 0; for (const [x, z, h] of line) { const q = 1 / ((p.x - x) ** 2 + (p.z - z) ** 2 + 20) ** 2; w += h * q; s += q; }
    const o = { x: p.x, z: p.z, w: w / s, y: 0 };
    if (line[0].length > 3) { const t = curve.getUtoTmapping(i / n) * (closed ? line.length : line.length - 1), k = Math.min(line.length - 1, Math.floor(t)); o.y = lerp(line[k][3], line[closed ? (k + 1) % line.length : Math.min(k + 1, line.length - 1)][3], t - k); }
    return o;
  });
  S.forEach((p, i) => {
    const a = S[idx(i - 6)], b = S[idx(i + 6)], c = S[idx(i + 7)], d = S[idx(i - 7)];
    const t1 = Math.atan2(p.x - a.x, p.z - a.z), t2 = Math.atan2(b.x - p.x, b.z - p.z); let k = t2 - t1; if (k > PI) k -= 2 * PI; if (k < -PI) k += 2 * PI;
    p.k = !closed && (i < 6 || i > m - 7) ? 0 : k / (6 * ds); const tx = c.x - d.x, tz = c.z - d.z, l = Math.hypot(tx, tz); p.tx = tx / l; p.tz = tz / l;
  });
  return { S, len };
}

function buildField(map) {
  const n = map.open ? 899 : 900, { S, len } = spaced(map.loop, !map.open, n), cut = map.cut ? spaced(map.cut, false, 60).S : null;
  const track = new Float32Array(NX * NZ).fill(1e3), all = new Float32Array(NX * NZ), bend = new Float32Array(NX * NZ);
  const R = 70;
  const raster = (S, n, segs) => { for (let q = 0; q < segs; q++) {
    const p = S[q], o = S[(q + 1) % n], ex = o.x - p.x, ez = o.z - p.z, el = ex * ex + ez * ez;
    const i0 = Math.max(0, Math.floor(p.x - R - X0)), i1 = Math.min(NX - 1, Math.ceil(p.x + R - X0)), j0 = Math.max(0, Math.floor(p.z - R - Z0)), j1 = Math.min(NZ - 1, Math.ceil(p.z + R - Z0));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i + X0 - p.x, dz = j + Z0 - p.z, t = Math.min(1, Math.max(0, (dx * ex + dz * ez) / el)), d = Math.hypot(dx - ex * t, dz - ez * t) - lerp(p.w, o.w, t), k = j * NX + i;
      if (d < track[k]) { track[k] = d; bend[k] = Math.abs(p.k); }
    }
  } };
  raster(S, S.length, map.open ? S.length - 1 : n); if (cut) raster(cut, cut.length, cut.length - 1);
  const P = map.pad, ca = Math.cos(P.a), sa = Math.sin(P.a);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, ux = i + X0 - P.x, uz = j + Z0 - P.z, qx = Math.abs(ux * ca + uz * sa) - P.hx + P.r, qz = Math.abs(uz * ca - ux * sa) - P.hz + P.r;
    const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - P.r, t = Math.min(track[k], 90), K = 6;
    const h = Math.max(K - Math.abs(d - t), 0) / K; all[k] = Math.min(d, t) - h * h * K / 4;
  }
  // unde pista e mărginită doar în exterior, golurile dintre bucle rămân deschise, fără zid
  let wall = all;
  if (map.data) {
    wall = all.slice(); const out = new Uint8Array(NX * NZ), stack = [0]; out[0] = 1;
    while (stack.length) { const k = stack.pop(), i = k % NX; for (const q of [i ? k - 1 : -1, i < NX - 1 ? k + 1 : -1, k - NX, k + NX]) if (q >= 0 && q < out.length && !out[q] && all[q] > map.wall) { out[q] = 1; stack.push(q); } }
    for (let k = 0; k < out.length; k++) if (!out[k] && wall[k] > map.wall - 0.6) wall[k] = map.wall - 0.6;
  }
  return { S, cut, n: S.length, len, track, all, wall, bend };
}

const sample = (f, x, z) => {
  const u = Math.min(NX - 1.001, Math.max(0, x - X0)), v = Math.min(NZ - 1.001, Math.max(0, z - Z0)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * NX + i;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + NX] * (1 - a) + f[k + NX + 1] * a) * b;
};

/** Marching squares: curbele închise unde câmpul are valoarea „level”. */
function contours(f, level) {
  const next = new Map(), key = (p) => p.k;
  const edge = (i, j, h) => {
    const a = f[j * NX + i] - level, b = h ? f[j * NX + i + 1] - level : f[(j + 1) * NX + i] - level, t = a / (a - b);
    return { k: (j * NX + i) * 2 + (h ? 0 : 1), x: X0 + i + (h ? t : 0), z: Z0 + j + (h ? 0 : t) };
  };
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const s = [f[j * NX + i] < level, f[j * NX + i + 1] < level, f[(j + 1) * NX + i + 1] < level, f[(j + 1) * NX + i] < level], c = s.reduce((q, b, m) => q | (b ? 1 << m : 0), 0);
    if (!c || c === 15) continue;
    const T = () => edge(i, j, true), Rr = () => edge(i + 1, j, false), B = () => edge(i, j + 1, true), L = () => edge(i, j, false);
    const link = (a, b) => next.set(key(a), { p: a, to: key(b), q: b });
    ({ 1: () => link(L(), T()), 2: () => link(T(), Rr()), 4: () => link(Rr(), B()), 8: () => link(B(), L()), 3: () => link(L(), Rr()), 6: () => link(T(), B()), 12: () => link(Rr(), L()), 9: () => link(B(), T()), 7: () => link(L(), B()), 14: () => link(T(), L()), 13: () => link(Rr(), T()), 11: () => link(B(), Rr()), 5: () => { link(L(), T()); link(Rr(), B()); }, 10: () => { link(T(), Rr()); link(B(), L()); } })[c]();
  }
  const out = [];
  while (next.size) {
    const [k0] = next.keys(), loop = []; let k = k0;
    while (next.has(k)) { const e = next.get(k); next.delete(k); loop.push([e.p.x, e.p.z]); k = e.to; }
    if (loop.length > 30) out.push(resample(loop, 2));
  }
  return out;
}
function resample(p, step) {
  for (let it = 0; it < 4; it++) p = p.map((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
  const o = []; let acc = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc < d) { const t = acc / d; o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); acc += step; } acc -= d; }
  if (o.length > 3 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < step * 0.5) o.pop();
  return o;
}

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export const vnoise = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let a = x - i, b = z - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); };

/* ---------- cer ---------- */
export const SUN = V(-0.56, 0.72, 0.62).normalize();
const HORIZON = new THREE.Color(0.74, 0.76, 0.77);
// Cerul e o fotografie panoramică (jumătatea de sus), rotită ca soarele ei să cadă pe direcția SUN.
const SUN_U = 0.6006, SKY_OFF = SUN_U - (Math.atan2(SUN.z, SUN.x) / (2 * PI) + 0.5);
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

const dayGround = (map) => `
      float big = nn(wp*.07)*.6+nn(wp*.31)*.4, mid = nn(wp*1.7), aa = fwidth(fd.r)+.015;
      float edgeN = (mid-.5)*.22+(nn(wp*7.)-.5)*.12;
      gAsp = 1.-smoothstep(-aa,aa,fd.r+edgeN*step(.3,fd.g*0.+1.));
      vec4 a1 = texture2D(tAsp, wp*.36), a2 = texture2D(tAsp, wp.yx*.083+.3);
      vec3 asp = vec3(.092,.090,.088)*(.36+a1.r*1.05)*(.72+a2.r*.42)*(.8+big*.36);
      // cauciuc depus pe trasa ideală, mai mult în viraje
      float rub = smoothstep(-1.6,-5.,fd.g)*(.32+smoothstep(.012,.035,fd.b)*.5)*(.65+.5*nn(wp*vec2(.5,.45)));
      asp *= 1.-rub*.62; gWet = rub;
      // petice de reparații și fisuri
      vec2 cell=floor(wp/vec2(13.,9.)); float pt=step(.8,hh(cell)); vec2 cf=abs(fract(wp/vec2(13.,9.))-.5); pt*=step(cf.x,.26+.1*hh(cell+3.))*step(cf.y,.2+.15*hh(cell+7.)); asp*=1.-pt*.2;
      float cr=abs(nn(wp*.42+nn(wp*2.3)*.5)-.5); asp*=1.-.3*smoothstep(.004+fwidth(wp.x)*.03,.0,cr)*smoothstep(.55,.7,nn(wp*.09+4.));
      // linii albe pe marginea pistei și locuri de parcare în paddock
      float w = fwidth(fd.g)+.004, ln = smoothstep(.09+w,.09-w,abs(fd.g+.3))*step(fd.r,-.1);
      float w2=fwidth(wp.x)+fwidth(wp.y)+.004;
      ${map.parking ? `vec2 pk = wp-vec2(${map.parking[0].toFixed(1)}, ${map.parking[1].toFixed(1)}); if(abs(pk.x)<30. && abs(pk.y)<2.6 && fd.g>1.) ln=max(ln, smoothstep(.06+w2,.06-w2,abs(mod(pk.x+1.5,3.)-1.5)));` : ''}
      vec2 sl = mat2(${Math.cos(map.start[2]).toFixed(5)},${(-Math.sin(map.start[2])).toFixed(5)},${Math.sin(map.start[2]).toFixed(5)},${Math.cos(map.start[2]).toFixed(5)})*(wp-vec2(${map.start[0].toFixed(1)},${map.start[1].toFixed(1)})); if(abs(sl.x)<.8&&abs(sl.y)<${map.data ? '7.' : '99.'}&&fd.g<-.4) ln=max(ln, step(.5,fract(floor(sl.x/.4)*.5+floor(sl.y/.4)*.5)));
      asp = mix(asp, vec3(.62,.62,.59), ln*(.55+.4*a1.r)*(1.-rub*.45));
      vec3 g1 = texture2D(tGrass, wp*.31).rgb, g2 = texture2D(tGrass, wp.yx*.071+.2).rgb;
      vec3 grs = mix(g1, g2, .35+.3*big); float lum = dot(grs, vec3(.3,.6,.1)); grs = mix(vec3(lum), grs, 1.1)*mix(vec3(.44,.7,.3), vec3(.6,.76,.42), big)*(.72+mid*.25);
      float dirt = smoothstep(2.6,.1,fd.r+(mid-.5)*2.2)*.9; grs = mix(grs, texture2D(tDirt, wp*.4).rgb*vec3(.72,.66,.56), dirt);`;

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

const JP = [['ドリフト', '#b3140f', '#fff'], ['MINAMI 南', '#f4f4f2', '#111'], ['横滑り', '#111315', '#f0b400'], ['TOUGE 峠', '#0d1b3a', '#fff'], ['全開', '#f0b400', '#111'], ['福島 二本松', '#0f5a3a', '#fff']];

/** Relief real: altitudinea pistei lângă asfalt, harta de altitudine a zonei în rest. Mașina calcă exact pe triunghiurile desenate. */
function realLand(F, map, sdf) {
  const D = map.data.dem, half = (D.n - 1) / 2, far = (x, z) => {
    const u = Math.min(D.n - 1.001, Math.max(0, x / D.step + half)), v = Math.min(D.n - 1.001, Math.max(0, z / D.step + half)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * D.n + i;
    return ((D.h[k] * (1 - a) + D.h[k + 1] * a) * (1 - b) + (D.h[k + D.n] * (1 - a) + D.h[k + D.n + 1] * a) * b) / 10;
  };
  const pts = [...F.S.filter((_, i) => i % 2 === 0), ...F.cut];
  const axis = (m) => { const o = []; for (let q = -m; q <= m; q += 2) o.push(q); let s = 2, q = m; while (q < 630) { s *= 1.22; q = Math.min(630, q + s); o.push(q); o.unshift(-q); } return o; };
  const ax = axis(172), az = axis(118), nx = ax.length, nz = az.length, Y = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = ax[i], z = az[j], out = Math.abs(x) > 186 || Math.abs(z) > 136, d = out ? 99 : sdf(x, z), g = far(x, z); let y = g;
    if (d < 30) { let h = 0, s = 0; for (const p of pts) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q > 1600) continue; const w = 1 / (q + 6) ** 3; h += p.y * w; s += w; } if (s) y = lerp(h / s, g, smooth(4, 28, d)); }
    if (d > 9) y += smooth(9, 24, d) * (vnoise(x * 0.09, z * 0.09) - 0.5) * 1.2; Y[j * nx + i] = y;
  }
  const cell = (a, m, v) => { if (Math.abs(v) < m) { const k = a.length / 2 - 0.5 - m / 2 + (v + m) / 2; return Math.min(a.length - 2, Math.max(0, Math.floor(k))); } let lo = 0, hi = a.length - 2; while (lo < hi) { const c = (lo + hi + 1) >> 1; if (a[c] <= v) lo = c; else hi = c - 1; } return lo; };
  const at = (x, z) => {
    const i = cell(ax, 172, x), j = cell(az, 118, z), a = Math.min(1, Math.max(0, (x - ax[i]) / (ax[i + 1] - ax[i]))), b = Math.min(1, Math.max(0, (z - az[j]) / (az[j + 1] - az[j]))), k = j * nx + i, A = Y[k], d = Y[k + 1], B = Y[k + nx], c = Y[k + nx + 1];
    return a + b <= 1 ? A + (d - A) * a + (B - A) * b : c + (B - c) * (1 - a) + (d - c) * (1 - b);
  };
  const mesh = () => { const g = new THREE.PlaneGeometry(1, 1, nx - 1, nz - 1); g.rotateX(-PI / 2); const p = g.attributes.position, u = g.attributes.uv; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; p.setXYZ(k, ax[i], Y[k], az[j]); u.setXY(k, ax[i] * 0.36, az[j] * 0.36); } g.computeVertexNormals(); return g; };

  // clădirile stau pe locul lor real; cele lipite de pistă se trag puțin înapoi, dincolo de zid
  const houses = map.data.buildings.map((poly) => {
    let P = poly.map((p) => p.slice()); if (THREE.ShapeUtils.area(P.map(([x, z]) => new THREE.Vector2(x, z))) < 0) P.reverse();
    const edge = P.flatMap((p, i) => { const q = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3); return Array.from({ length: n }, (_, k) => [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); }).filter(([x, z]) => Math.abs(x) < 186 && Math.abs(z) < 150);
    let ox = 0, oz = 0; const s = (x, z) => sample(F.wall, x, z);
    for (let it = 0; it < 60; it++) { let m = 1e9, e = null; for (const [x, z] of edge) { const d = s(x + ox, z + oz); if (d < m) { m = d; e = [x + ox, z + oz]; } } if (!e || m > map.wall + 1.1) break; const gx = s(e[0] + 1, e[1]) - s(e[0] - 1, e[1]), gz = s(e[0], e[1] + 1) - s(e[0], e[1] - 1), l = Math.hypot(gx, gz) || 1; ox += gx / l * 0.25; oz += gz / l * 0.25; }
    P = P.map(([x, z]) => [x + ox, z + oz]); const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]); return { P, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
  });
  const segD = (x, z, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); };
  const built = (x, z, m) => houses.some(({ P, box }) => {
    if (x < box[0] - m || x > box[1] + m || z < box[2] - m || z > box[3] + m) return false; let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { if (segD(x, z, P[i], P[j]) < m) return true; if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; } return c;
  });
  // celelalte piste și drumurile din jur, doar ca suprafață
  const ways = [...map.data.others.map((o) => [o.p, o.w]), ...map.data.roads.map((p) => [p, 2.4])].flatMap(([p, w]) => p.slice(1).map((q, i) => [p[i], q, w, Math.min(p[i][0], q[0]) - w - 9, Math.max(p[i][0], q[0]) + w + 9, Math.min(p[i][1], q[1]) - w - 9, Math.max(p[i][1], q[1]) + w + 9]));
  const paved = (x, z) => { let d = 9; if (x <= X0 + 1 || z <= Z0 + 1 || x >= X0 + NX - 2 || z >= Z0 + NZ - 2) return d; for (const [a, b, w, x0, x1, z0, z1] of ways) if (x > x0 && x < x1 && z > z0 && z < z1) d = Math.min(d, segD(x, z, a, b) - w); return d; };
  return { at, mesh, houses, built, paved };
}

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

/* ---------- lumea ---------- */
export function createWorld(renderer, quality, T, night = false, map = MAPS.arena) {
  if (map.grid) { [X0, Z0, NX, NZ] = map.grid; OX = -X0 - 4; OZ = -Z0 - 4; }
  const WALL = map.wall, F = buildField(map), scene = new THREE.Group(), rand = rng(42);
  const sdf = (x, z) => sample(F.all, x, z), trackD = (x, z) => sample(F.track, x, z), wallS = (x, z) => sample(F.wall, x, z);
  const land = map.data ? realLand(F, map, sdf) : null;
  const height = land ? land.at : (x, z) => {
    const out = Math.max(0, Math.abs(x) - OX, Math.abs(z) - OZ), d = sdf(x, z) + out;
    if (d < 9) return 0;
    const m = smooth(12, 120, d); return m * (4 + vnoise(x * 0.011 + 5, z * 0.011) * 40 + vnoise(x * 0.035, z * 0.035) * 7) + smooth(9, 22, d) * vnoise(x * 0.09, z * 0.09) * 1.1;
  };

  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), night ? nightSky() : skyMaterial(T.sky)); sky.renderOrder = 6; /* după obiectele pline: se desenează doar unde nu acoperă nimic */ sky.frustumCulled = false; scene.add(sky);

  // textură cu câmpul de distanțe, citită de shaderul solului
  const hf = new Uint16Array(NX * NZ * 4), H = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < NX * NZ; i++) { hf[i * 4] = H(F.all[i]); hf[i * 4 + 1] = H(Math.min(F.track[i], 200)); hf[i * 4 + 2] = H(F.bend[i]); hf[i * 4 + 3] = H(land ? land.paved(i % NX + X0, (i / NX | 0) + Z0) : 1); }
  const field = new THREE.DataTexture(hf, NX, NZ, THREE.RGBAFormat, THREE.HalfFloatType); field.minFilter = field.magFilter = THREE.LinearFilter; field.needsUpdate = true;

  const headAt = { value: new THREE.Vector2() }, gm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, normalMap: night ? T.snowN : T.normal, normalScale: new THREE.Vector2(0.55, 0.55) });
  gm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tField: { value: field }, tAsp: { value: T.asphalt }, tGrass: { value: T.grass }, tDirt: { value: T.dirt }, tNoise: NOISE, tSnow: { value: T.snow }, tPack: { value: T.packN }, uHead: headAt });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 wp; uniform vec2 uHead; uniform sampler2D tField, tAsp, tGrass, tDirt, tSnow, tPack; float gAsp, gWet;
      float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      ${NOISE_GLSL}
      #define nn vn`)
      .replace('#include <map_fragment>', `
      vec4 fd = texture2D(tField, (wp - vec2(${(X0 - 0.5).toFixed(1)}, ${(Z0 - 0.5).toFixed(1)})) / vec2(${NX}., ${NZ}.));
      ${night ? map.strip ? NIGHT_SNOW.replace('*gAsp;\n      vec3 packed', '*gAsp; bare = max(bare, smoothstep(-1.1,-2.6,fd.g+(nn(wp*.6)-.5)*1.6)*(.86+.14*s1)*gAsp);\n      vec3 packed') : NIGHT_SNOW : dayGround(map)}
      ${map.data ? `{ float o = smoothstep(.4,-.4,fd.a+(mid-.5)*.6)*(1.-gAsp); grs = mix(grs, ${night ? 'grs*.86' : 'vec3(.1,.099,.096)*(.5+a1.r*.9)'}, o); }` : ''}
      diffuseColor.rgb = mix(grs, asp, gAsp);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(1., mix(${night ? '.8,.3' : '.88,.64'},gWet)-a1.r*.06, gAsp);`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', night ? 'vec3 pk = texture2D(tPack, wp*.55).xyz*2.-1.; float nf = 1./(1.+vViewPosition.z*vViewPosition.z*.0008); mapN.xy = (mapN.xy*mix(1.35,.5,gAsp)+pk.xy*mix(.25,.62,gAsp)*(1.-gWet*.8))*nf;' : 'mapN.xy *= normalScale*mix(1.6,.8,gAsp);') + (night ? '\n{ vec2 hd = uHead-wp; normal = normalize(normal+normalize((viewMatrix*vec4(hd.x, 0., hd.y, 0.)).xyz)*.13*smoothstep(3., 14., length(hd))); } // zăpada afânată întoarce lumina și la unghi razant' : ''));
  };
  // plasă de teren: deasă aproape, uv în metri
  const tn = 190, tg = land ? land.mesh() : new THREE.PlaneGeometry(1200, 1200, tn, tn); if (!land) tg.rotateX(-PI / 2);
  if (!land) { const p = tg.attributes.position, u = tg.attributes.uv; for (let i = 0; i < p.count; i++) { const w = (q) => q * (0.42 + 0.58 * (Math.abs(q) / 600) ** 1.5), x = w(p.getX(i)), z = w(p.getZ(i)); p.setXYZ(i, x, height(x, z), z); u.setXY(i, x * 0.36, z * 0.36); } tg.computeVertexNormals(); }
  // așază pe teren o geometrie construită la nivelul zero
  const drape = (g) => { if (land) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + height(p.getX(i), p.getZ(i))); g.computeVertexNormals(); } return g; };
  const ground = new THREE.Mesh(tg, gm); ground.receiveShadow = true; ground.renderOrder = 5; scene.add(ground);

  const S = (o) => new THREE.MeshStandardMaterial(o);
  const banner = bannerTexture(map.data ? JP : undefined); banner.wrapS = THREE.RepeatWrapping;
  const corr = canvasTexture(64, 64, (g) => { for (let i = 0; i < 64; i += 16) { const q = g.createLinearGradient(i, 0, i + 16, 0); q.addColorStop(0, '#8f8f8f'); q.addColorStop(0.3, '#fff'); q.addColorStop(0.7, '#c4c4c4'); q.addColorStop(1, '#8f8f8f'); g.fillStyle = q; g.fillRect(i, 0, 16, 64); } }); corr.wrapS = corr.wrapT = THREE.RepeatWrapping;
  const M = {
    rail: S({ color: 0xa9aeb2, roughness: 0.42, metalness: 0.85 }), post: S({ color: 0x6e7377, roughness: 0.6, metalness: 0.6 }),
    white: S({ color: 0xd9d8d2, roughness: 0.75 }), wall: S({ color: 0xb8b4aa, roughness: 0.92 }), roof: S({ color: 0x3a3d41, roughness: 0.6, map: corr }), dark: S({ color: 0x17181a, roughness: 0.8 }),
    door: S({ color: 0x8f979e, roughness: 0.55, map: corr }), red: S({ color: 0x9e1712, roughness: 0.5 }), glass: S({ color: 0x1b2a33, roughness: 0.06, metalness: 0.4 }),
    contA: S({ color: 0x1f4d78, roughness: 0.6, map: corr }), contB: S({ color: 0x9a4a16, roughness: 0.65, map: corr }), banner: S({ map: banner, roughness: 0.7, side: THREE.DoubleSide }), concrete: S({ color: 0x8d8b85, roughness: 0.95 }),
    barrier: S({ color: 0xb9b6ae, roughness: 0.9, map: null }), lampLit: S({ color: 0xffffff, emissive: 0xfff2da, emissiveIntensity: 1.6 }),
  };

  if (night) { for (const k of ['rail', 'post', 'roof', 'concrete', 'wall', 'white', 'red', 'contA', 'contB', 'barrier']) snowOn(M[k], k === 'rail' ? 0.85 : 1); M.lampLit.emissiveIntensity = 7; }

  /* borduri roșu-alb în viraje */
  const kerbPos = [], kerbCol = [], kerbs = new Uint8Array(NX * NZ);
  for (const side of [1, -1]) {
    let run = 0;
    for (let i = 0; i < F.n; i++) {
      const p = F.S[i], q = F.S[(i + 1) % F.n], on = Math.abs(p.k) > map.kerbBend, W = 0.95;
      const at = (s, o) => { const e = s.w + o; return [s.x + s.tz * side * e, s.z - s.tx * side * e]; };
      const m = at(p, 0.5); if (!on || Math.abs(sdf(m[0], m[1]) - 0.5) > 0.35) continue;
      const A = at(p, -0.02), B = at(q, -0.02), C = at(p, W * 0.6), D = at(q, W * 0.6), E = at(p, W), G = at(q, W), h = 0.038;
      const c = Math.floor(run++ / 1.0) % 2 ? [0.72, 0.71, 0.67] : [0.5, 0.035, 0.025];
      const quad = (a, ya, b, yb, cc, yc, d, yd) => { const t = side > 0 ? [[a, ya], [b, yb], [d, yd], [a, ya], [d, yd], [cc, yc]] : [[a, ya], [d, yd], [b, yb], [a, ya], [cc, yc], [d, yd]]; for (const [v, y] of t) { kerbPos.push(v[0], y, v[1]); kerbCol.push(...c); } };
      quad(A, 0.004, B, 0.004, C, h, D, h); quad(C, h, D, h, E, 0, G, 0);
      for (let o = 0; o < 3; o++) { const v = at(p, 0.1 + o * 0.35); kerbs[Math.round(v[1] - Z0) * NX + Math.round(v[0] - X0)] = 1; }
    }
  }
  const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(kerbPos, 3)); kg.setAttribute('color', new THREE.Float32BufferAttribute(kerbCol, 3)); kg.computeVertexNormals();
  const kerbM = S({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }); if (night) snowOn(kerbM, 0.72); const kerb = new THREE.Mesh(drape(kg), kerbM); kerb.receiveShadow = true; scene.add(kerb);

  /* parapet, stâlpi, anvelope, bannere */
  const loops = contours(F.wall, WALL + 0.12), PADDOCK = map.pad, inBuilding = (x, z) => !land && !map.strip && z < PADDOCK.z - 20 && Math.abs(x - PADDOCK.x) < 34;
  const rails = [], posts = [], tyres = [], banners = [];
  for (let L of loops) {
    const mid = L[0], nx = L[1][0] - mid[0], nz = L[1][1] - mid[1]; // „în afară” pentru sweepPlan = (tz, -tx)
    if (wallS(mid[0] + nz * 0.3, mid[1] - nx * 0.3) > wallS(mid[0], mid[1])) L = L.slice().reverse();
    const runs = []; let cur = [];
    const start = Math.max(0, L.findIndex((p) => inBuilding(...p)));
    for (let i = 0; i <= L.length; i++) { const p = L[(i + start) % L.length]; if (inBuilding(...p)) { if (cur.length > 2) runs.push(cur); cur = []; } else cur.push(p); }
    if (cur.length > 2) runs.push(cur);
    for (const r of runs) {
      rails.push(land ? drape(sweepPlan(r, [[0, -0.6], [0.32, -0.6], [0.32, 0.78], [0.27, 0.86], [0.05, 0.86], [0, 0.78]], { crease: 0.9 })) : sweepPlan(r, [[-0.03, 0.42], [0.02, 0.44], [0.055, 0.49], [0.055, 0.52], [0.01, 0.57], [0.01, 0.6], [0.055, 0.65], [0.055, 0.68], [0.02, 0.73], [-0.03, 0.75]], { capEnds: false, crease: 1.2 }));
      let u = 0;
      r.forEach((p, i) => {
        const q = r[Math.min(i + 1, r.length - 1)], a = r[Math.max(0, i - 1)], tx = q[0] - a[0], tz = q[1] - a[1], l = Math.hypot(tx, tz) || 1, ox = tz / l, oz = -tx / l;
        if (!land && i % 2 === 0) posts.push([p[0] - ox * 0.1, p[1] - oz * 0.1, Math.atan2(ox, oz)]);
        const b = sample(F.bend, p[0], p[1]), nearT = Math.abs(trackD(p[0], p[1]) - WALL) < 0.8;
        if (nearT && b > map.tyreBend) for (let k = 0; k < 3; k++) for (let y = 0; y < 3; y++) { const t = k / 3; tyres.push([lerp(p[0], q[0], t) + ox * (land ? -0.24 : 0.36), y * 0.21 + 0.1, lerp(p[1], q[1], t) + oz * (land ? -0.24 : 0.36), (i >> 1) % 2]); }
        else if (nearT && i < r.length - 1 && vnoise(i * 0.08, r.length) > 0.5) { const y0 = land ? 0.1 : 0.8, y1 = land ? 0.72 : 1.55, P = [[p, y0, u], [q, y0, u + 2], [q, y1, u + 2], [p, y0, u], [q, y1, u + 2], [p, y1, u]]; for (const [v, y, w] of P) banners.push([v[0] - ox * (land ? 0.02 : 0.12), y, v[1] - oz * (land ? 0.02 : 0.12), -w / 38.4, (y - y0) / (y1 - y0), ox, oz]); }
        u += 2;
      });
    }
  }
  const rail = new THREE.Mesh(mergeGeometries(rails), land ? M.barrier : M.rail); rail.castShadow = rail.receiveShadow = true; scene.add(rail);
  // obiectele repetate sunt împărțite pe pătrate de teren, ca placa grafică să primească doar ce e în cadru
  const inst = (g, m, list, set, cast = true, cell = 140) => {
    const all = new THREE.Group(), o = new THREE.Object3D(), cells = new Map(), M4 = [], pos = V(0, 0, 0);
    list.forEach((p, i) => { o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); const col = {}; set(o, p, i, { setColorAt: (_, c) => { col.c = c.clone(); } }); o.updateMatrix(); M4[i] = [o.matrix.clone(), col.c]; pos.setFromMatrixPosition(o.matrix); const k = Math.floor(pos.x / cell) + ',' + Math.floor(pos.z / cell); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
    for (const ids of cells.values()) { const I = new THREE.InstancedMesh(g, m, ids.length); ids.forEach((i, j) => { I.setMatrixAt(j, M4[i][0]); if (M4[i][1]) I.setColorAt(j, M4[i][1]); }); I.castShadow = cast; I.receiveShadow = true; I.computeBoundingSphere(); all.add(I); }
    scene.add(all); return all;
  };
  if (posts.length) inst(new THREE.BoxGeometry(0.09, 0.8, 0.14).translate(0, 0.38, 0), M.post, posts, (o, p) => { o.position.set(p[0], 0, p[1]); o.rotation.y = p[2]; });
  { const g = new THREE.TorusGeometry(0.22, 0.105, 4, quality.lod ? 7 : 10).rotateX(PI / 2), c = [new THREE.Color(0x8e1410), new THREE.Color(0xc9c7c0)]; inst(g, night ? snowOn(S({ color: 0xffffff, roughness: 0.85 }), 0.9) : S({ color: 0xffffff, roughness: 0.85 }), tyres, (o, p, i, I) => { o.position.set(p[0], p[1] + height(p[0], p[2]), p[2]); I.setColorAt(i, c[p[3]]); }, false); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(banners.flatMap((b) => b.slice(0, 3)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(banners.flatMap((b) => b.slice(3, 5)), 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(banners.flatMap((b) => [b[5], 0, b[6]]), 3)); drape(g); const m = new THREE.Mesh(g, M.banner); m.castShadow = m.receiveShadow = true; scene.add(m); }

  // nămeți strânși lângă parapet
  if (night) {
    const banks = contours(F.wall, WALL - 0.3).map((L) => { const a = L[0], n = L[1]; if (wallS(a[0] + (n[1] - a[1]) * 0.3, a[1] - (n[0] - a[0]) * 0.3) > wallS(a[0], a[1])) L = L.slice().reverse(); const g = sweepPlan(L.filter((p) => !inBuilding(...p)), [[-0.7, -0.05], [0.95, -0.05], [0.7, 0.13], [0.35, 0.3], [0, 0.38], [-0.4, 0.34], [-0.7, 0.2]], { capEnds: false, crease: 1.5 }); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) * (0.45 + vnoise(p.getX(i) * 0.55, p.getZ(i) * 0.55) * 1.1)); g.computeVertexNormals(); return drape(g); });
    const m = new THREE.Mesh(mergeGeometries(banks), S({ color: 0xc9d0da, roughness: 0.95, normalMap: T.packN, normalScale: new THREE.Vector2(1.3, 1.3) })); m.receiveShadow = true; scene.add(m);
  }

  /* boxe, containere, portal, tribună */
  const k = new Kit(M), B = (w, h, d) => new THREE.BoxGeometry(w, h, d), bz = PADDOCK.z - PADDOCK.hz - WALL - 5, bx = PADDOCK.x;
  if (land) japanDecor({ k, S, M, scene, map, F, height, wallS, inst, night, land });
  else if (map.strip) stripDecor({ k, M, scene, map, night });
  else {
  k.add('wall', B(66, 0.9, 10), { at: [bx, 4.55, bz] }).add('wall', B(66, 5, 0.3), { at: [bx, 2.5, bz - 4.9] }).add('roof', B(67.5, 0.22, 12.4), { at: [bx, 5.1, bz + 0.8] }).add('concrete', B(66, 0.06, 10), { at: [bx, 0.03, bz] });
  k.add('red', B(66.1, 0.3, 0.06), { at: [bx, 4.25, bz + 5.02] });
  for (let i = 0; i <= 8; i++) k.add('wall', B(1.1, 4.2, i % 8 ? 9.8 : 10), { at: [bx - 32.5 + i * 8.125, 2.1, bz] });
  for (let i = 0; i < 8; i++) { const x = bx - 28.4 + i * 8.125, open = i === 3 || i === 4; const g = B(7, open ? 0.7 : 4.1, 0.1); g.rotateZ(0); k.add('door', g, { at: [x, open ? 3.8 : 2.05, bz + 4.7] }); if (open) { k.add('lampLit', B(2.4, 0.05, 0.14), { at: [x, 3.9, bz + 1] }).add('red', B(1.3, 0.95, 0.55), { at: [x - 2.2, 0.55, bz - 4] }).add('dark', B(3, 0.08, 0.7), { at: [x + 1, 0.95, bz - 4.2] }).add('dark', B(0.08, 0.95, 0.6), { at: [x - 0.3, 0.47, bz - 4.2] }).add('dark', B(0.08, 0.95, 0.6), { at: [x + 2.3, 0.47, bz - 4.2] }); for (let q = 0; q < 4; q++) k.add('dark', new THREE.CylinderGeometry(0.3, 0.3, 0.21, 20), { at: [x + 2.8, 0.17 + q * 0.215, bz - 2] }); } }
  k.add('glass', B(26, 2.4, 6), { at: [bx + 16, 6.5, bz - 1] }).add('roof', B(27.4, 0.2, 7.4), { at: [bx + 16, 7.8, bz - 0.8] }); for (let i = 0; i <= 10; i++) k.add('white', B(0.12, 2.4, 6.1), { at: [bx + 3 + i * 2.6, 6.5, bz - 1] });
  const cont = (x, z, r, m, y = 0) => k.add(m, B(6.06, 2.6, 2.44), { at: [x, 1.3 + y, z], rot: [0, r, 0] });
  cont(52, -101, 0.1, 'contA'); cont(52.3, -98.2, 0.06, 'contB'); cont(52, -99.8, 0.09, 'contA', 2.6); cont(-101, -104, 1.5, 'contB');
  // portal la linia de start
  const gx = -8; for (const z of [-68 - 11.4, -68 + 12.0]) k.add('post', B(0.5, 7, 0.5), { at: [gx, 3.5, z] }); k.add('dark', B(0.7, 1.3, 23.9), { at: [gx, 6.6, -67.7] });
  { const g = new THREE.PlaneGeometry(18, 1.1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * 0.5); for (const s of [1, -1]) k.add('banner', g, { at: [gx + s * 0.37, 6.6, -67.7], rot: [0, s * PI / 2, 0] }); }
  // tribună pe interiorul pistei
  { const cx = 22, cz = -49, f = 1; for (let i = 0; i < 7; i++) k.add('concrete', B(34, 0.45 * (i + 1), 0.95), { at: [cx, 0.225 * (i + 1), cz + f * i * 0.95] }), k.add(i % 2 ? 'red' : 'white', B(33, 0.06, 0.4), { at: [cx, 0.45 * (i + 1) + 0.2, cz + f * i * 0.95 + 0.15] }); for (let i = 0; i < 5; i++) k.add('post', B(0.22, 7, 0.22), { at: [cx - 16 + i * 8, 3.5, cz + 6.6] }); k.add('roof', B(36, 0.16, 9.5), { at: [cx, 6.9, cz + 2.8], rot: [-0.09, 0, 0] }); }
  }
  const struct = k.build(new THREE.Group()); scene.add(struct);
  // stâlpi de iluminat
  const poles = []; for (let i = 0; i < map.poles; i++) { const p = F.S[Math.floor(i / map.poles * F.n)], s = i % 2 ? 1 : -1, x = p.x + p.tz * s * (p.w + WALL + 1.6), z = p.z - p.tx * s * (p.w + WALL + 1.6); if (wallS(x, z) > WALL + 0.8 && !land?.built(x, z, 0.6)) poles.push([x, z, Math.atan2(p.x - x, p.z - z)]); }
  inst(mergeGeometries([new THREE.CylinderGeometry(0.07, 0.13, 11, 8).translate(0, 5.5, 0).toNonIndexed(), B(0.1, 0.1, 1.8).translate(0, 10.9, 0.8).toNonIndexed(), B(0.4, 0.14, 0.7).translate(0, 10.85, 1.7).toNonIndexed()]), M.post, poles, (o, p) => { o.position.set(p[0], height(p[0], p[1]), p[1]); o.rotation.y = p[2]; });

  // lămpile aprinse: halou în ceață; luminile reale (puține) le mută bucla jocului la cele mai apropiate
  const lamps = [];
  if (night) {
    poles.forEach(([x, z, r]) => lamps.push(V(x + Math.sin(r) * 1.7, height(x, z) + 10.75, z + Math.cos(r) * 1.7))); if (!land && !map.strip) for (const x of [-60, -12]) { const l = V(x, 5.6, bz + 7); l.low = true; lamps.push(l); }
    const P = new THREE.Points(new THREE.BufferGeometry().setFromPoints(lamps), lampGlow()); P.frustumCulled = false; P.renderOrder = 6; scene.add(P); lamps.points = P;
  }

  /* vegetație */
  const { foliage, lm, bark, cardG, trunkG, setT, far: farTree } = treeKit(renderer, T, night, quality.leaves);
  const near = { oak: [], pine: [] }, far = { oak: [], pine: [] };
  for (let i = 0; i < 26000; i++) {
    const x = (rand() - 0.5) * 760, z = (rand() - 0.5) * 700, out = Math.abs(x) > OX || Math.abs(z) > OZ, d = out ? 99 : sdf(x, z);
    if (land ? (!out && wallS(x, z) < WALL + 2.5) || land.built(x, z, 2.2) || land.paved(x, z) < 2.5 : d < WALL + 3.5 || (map.strip && inStands(map, x, z, 5)) || (Math.abs(x - bx) < 40 && z < bz + 8 && z > bz - 12) || (Math.abs(x - 22) < 21 && Math.abs(z + 46) < 9)) continue;
    const kind = vnoise(x * 0.018, z * 0.018 + 7) + (rand() - 0.5) * 0.35 > (land ? 0.3 : 0.47) ? 'pine' : 'oak', it = [x, height(x, z) - 0.15, z, rand() * 6.28, 0.75 + rand() * 0.75];
    const dens = vnoise(x * 0.03 + 9, z * 0.03) + (land ? 0.22 : 0);
    if (d < 34) { if (near.oak.length + near.pine.length < quality.trees * (land ? 0.8 : 1) && dens > 0.42 && rand() < 0.55) near[kind].push(it); } else if (far.oak.length + far.pine.length < quality.farTrees && dens > 0.4 + (d < 60 ? 0.12 : 0)) far[kind].push(it);
  }
  for (const kind of ['oak', 'pine']) {
    inst(cardG[kind], lm[kind], near[kind], (o, p, i, I) => { setT(o, p); const c = 0.8 + (i * 0.37 % 1) * 0.4; I.setColorAt(i, new THREE.Color(c * (0.9 + (i * 0.71 % 1) * 0.35), c, c * 0.85)); }, true);
    inst(trunkG[kind], bark[kind], near[kind], setT, false);
    const { ig, im } = farTree(kind);
    const I = inst(ig, im, far[kind], (o, p, i, J) => { setT(o, p); const c = 0.62 + (i * 0.37 % 1) * 0.4; J.setColorAt(i, new THREE.Color(c, c, c * 0.95)); }, false, 170); I.children.forEach((q) => { q.receiveShadow = false; q.layers.enable(1); });
  }
  if (quality.grass && !night) {
    const L = []; for (let i = 0; i < quality.grass * 6 && L.length < quality.grass; i++) { const p = F.S[Math.floor(rand() * F.n)], s = rand() < 0.5 ? 1 : -1, e = p.w + 1.4 + rand() ** 1.4 * 13, x = p.x + p.tz * s * e, z = p.z - p.tx * s * e, d = sdf(x, z); if (d > 1.6 && !(land && (land.built(x, z, 0.3) || land.paved(x, z) < 0.5))) L.push([x, d < 9 && !land ? 0 : height(x, z), z, rand() * 6.28, (0.55 + rand() * 0.7) * (d > WALL && !land ? 1.35 : 0.65)]); }
    const g = new THREE.PlaneGeometry(0.75, 0.3).translate(0, 0.14, 0), gg = mergeGeometries([g, g.clone().rotateY(1.57)]), n = gg.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    const bm = foliage(S({ map: T.blades, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1, color: land ? new THREE.Color(2, 2.15, 1.4) : 0xd6dcb8 })), ob = bm.onBeforeCompile;
    // de departe, pixelii transparenți (negri) întunecă firele: împărțim culoarea la transparență
    bm.onBeforeCompile = (q) => { ob(q); q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb /= max(diffuseColor.a, .1);'); }; windy(bm, 'grass');
    inst(gg, bm, L, setT, false);
  }

  /* conuri care se pot lovi */
  const coneG = mergeGeometries([new THREE.CylinderGeometry(0.03, 0.14, 0.52, 16, 4).translate(0, 0.28, 0).toNonIndexed(), B(0.38, 0.04, 0.38).translate(0, 0.02, 0).toNonIndexed()]);
  { const p = coneG.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, w = y > 0.27 && y < 0.42; for (let j = 0; j < 3; j++) c.set(w ? [0.85, 0.85, 0.82] : [0.86, 0.16, 0.02], (i + j) * 3); } coneG.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  const cones = []; if (land) for (let i = 0; i < 5; i++) cones.push([-46 + i * 2.2, 6.6 + i * 1.1]); else if (map.strip) for (let i = 0; i < 8; i++) cones.push([-344 + (i >> 1) * 6, i % 2 ? 9 : -9]); else for (const [cx, cz, n, r] of [[14, -96, 8, 5.5]]) for (let i = 0; i < n; i++) cones.push([cx + Math.cos(i / n * 2 * PI) * r, cz + Math.sin(i / n * 2 * PI) * r]); if (!land && !map.strip) for (let i = 0; i < 6; i++) cones.push([-72 + i * 5, -88 + (i % 2) * 3]);
  const coneMesh = new THREE.InstancedMesh(coneG, S({ vertexColors: true, roughness: 0.6 }), cones.length); coneMesh.castShadow = coneMesh.receiveShadow = true; coneMesh.frustumCulled = false; scene.add(coneMesh);
  const C = cones.map(([x, z]) => ({ x0: x, z0: z })), co = new THREE.Object3D();
  const resetCones = () => C.forEach((c) => Object.assign(c, { x: c.x0, z: c.z0, y: 0, vx: 0, vy: 0, vz: 0, tilt: 0, vt: 0, dir: 0, moved: true })); resetCones();
  const updateCones = (dt) => { let ch = false; C.forEach((c, i) => { if (!c.moved) return; ch = true; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; c.vy -= 9.8 * dt; if (c.y < 0) { c.y = 0; c.vy *= -0.3; c.vx *= 1 - 3 * dt; c.vz *= 1 - 3 * dt; } c.tilt = Math.min(PI / 2 - 0.2, c.tilt + c.vt * dt); if (Math.hypot(c.vx, c.vz) < 0.1 && c.y < 0.01) { c.vx = c.vz = 0; c.moved = false; } co.position.set(c.x, height(c.x, c.z) + c.y + Math.sin(c.tilt) * 0.12, c.z); co.rotation.set(c.tilt, c.dir, 0, 'YXZ'); co.updateMatrix(); coneMesh.setMatrixAt(i, co.matrix); }); if (ch) coneMesh.instanceMatrix.needsUpdate = true; };
  updateCones(0);

  // stratul 1 = ce se vede în oglindă; restul decorului nu se mai mută, deci nu-i mai recalculăm pozițiile
  for (const o of [ground, sky, rail, kerb, lamps.points]) o?.layers.enable(1); scene.children.forEach((o) => { if (o.material === M.banner || o.material === M.wall || o.material === M.door) o.layers.enable(1); });
  scene.updateMatrixWorld(true); scene.traverse((o) => { if (o !== sky && o !== coneMesh && o !== scene) o.matrixAutoUpdate = false; });

  // obstacole pe care le adaugă decorul (mașini parcate, corturi): dreptunghiuri rotite, tratate ca pereți
  const solids = [], wallD = (x, z) => { let d = wallS(x, z) - WALL; for (const o of solids) { const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > 25) continue; const a = Math.abs(dx * o.c - dz * o.s) - o.hx, b = Math.abs(dx * o.s + dz * o.c) - o.hz; d = Math.max(d, -(a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b))); } return d; };
  return {
    group: scene, map, wall: WALL, wallD, solids, free: (x, z, m) => !land || !land.built(x, z, m), sky, lamps, headAt, sdf, trackD, height, cones: C, resetCones, updateCones, field: F,
    grad(x, z) { const e = 0.6, gx = wallD(x + e, z) - wallD(x - e, z), gz = wallD(x, z + e) - wallD(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; },
    surfaceAt(x, z) { const i = Math.round(x - X0), j = Math.round(z - Z0); if (i < 1 || j < 1 || i >= NX || j >= NZ) return 2; const d = sdf(x, z); if (d > -0.1 && d < 1.05 && kerbs[j * NX + i]) return 1; return d < 0 ? 0 : 2; },
  };
}
