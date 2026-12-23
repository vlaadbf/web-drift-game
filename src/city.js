// Constanța: oraș deschis, încărcat pe pătrate de 128 m în jurul jucătorului. Datele reale vin din assets/city (tools/build_constanta.py).
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { Kit, lerp } from './geo.js';
import { facadeMaterial, LAYER as L } from './facades.js';
import { landmark } from './landmarks.js';
import { canvasTexture, NOISE, NOISE_GLSL, rng } from './textures.js';
import { CLEARED, lampGlow, NIGHT_SNOW, nightSky, skyMaterial, snowOn, SUN, treeKit, WIND } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const CH = 128, FN = 131, IN = 262, PAD = 1; // pătratul de oraș; câmpul de distanțe la 1 m; imaginea suprafețelor la 0,5 m
const CELL = 16;

export async function loadCity(name = 'constanta') { const r = await fetch(new URL(`../assets/city/${name}.json`, import.meta.url)); if (!r.ok) throw new Error('Harta lipsește'); return r.json(); }

const pairs = (a) => { const o = new Array(a.length / 2); for (let i = 0; i < o.length; i++) o[i] = [a[i * 2] / 10, a[i * 2 + 1] / 10]; return o; };
const bounds = (P) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, z] of P) { if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > d) d = z; } return [a, b, c, d]; };
const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** Vârfuri adunate direct în liste: mult mai rapid decât unirea a mii de geometrii mici. */
class Buf {
  constructor() { this.p = []; this.n = []; this.u = []; this.f = []; this.i = []; }
  quad(a, b, c, d, n, uv, f) { const k = this.p.length / 3; for (const v of [a, b, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.f.push(f[0], f[1], f[2], f[3]); } this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  tri(a, b, c, uv, f) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], q = c[0] - a[0], w = c[1] - a[1], e = c[2] - a[2], n = [y * e - z * w, z * q - x * e, x * w - y * q], l = Math.hypot(...n) || 1, k = this.p.length / 3; [a, b, c].forEach((v, i) => { this.p.push(v[0], v[1], v[2]); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(uv[i][0], uv[i][1]); this.f.push(f[0], f[1], f[2], f[3]); }); this.i.push(k, k + 1, k + 2); }
  box(x, y, z, w, h, d, ang, f, lay = L.plain) { // cutie rotită, fără fața de jos
    const c = Math.cos(ang), s = Math.sin(ang), g = [f[0], f[1], f[2], lay], P = (l, q, v) => [x + l * c + q * s, y + v, z - l * s + q * c], W = w / 2, D = d / 2;
    for (const [l0, q0, l1, q1, n] of [[-W, D, W, D, [s, 0, c]], [W, D, W, -D, [c, 0, -s]], [W, -D, -W, -D, [-s, 0, -c]], [-W, -D, -W, D, [-c, 0, s]]]) this.quad(P(l0, q0, 0), P(l1, q1, 0), P(l1, q1, h), P(l0, q0, h), n, [0, 0.4, 1, 0.9], g);
    this.quad(P(-W, D, h), P(W, D, h), P(W, -D, h), P(-W, -D, h), [0, 1, 0], [0, 0.4, 1, 0.9], g);
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.n, (v) => v * 127), 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('fac', new THREE.BufferAttribute(Uint8Array.from(this.f), 4, true)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

const PASTEL = [[238, 226, 196], [236, 214, 170], [226, 205, 180], [240, 238, 230], [214, 224, 226], [232, 196, 164], [222, 222, 206], [238, 206, 178], [206, 214, 200], [244, 236, 214]], PANEL = [[214, 210, 200], [226, 216, 190], [204, 208, 208], [222, 200, 172], [232, 226, 212], [196, 204, 196]];
const SIGNS = ['FARMACIE', 'COVRIGI', 'CAFEA', 'PÂINE CALDĂ', 'FLORI', 'SHAORMA', 'COAFOR', 'MAGAZIN MIXT', 'PIZZA', 'OPTICĂ', 'PENSIUNE', 'PESCĂRIE', 'LIBRĂRIE', 'GELATO', 'BIJUTERIE', 'PATISERIE'];

export function createCity(renderer, Q, T, night, map, D) {
  const group = new THREE.Group(), [HX, HZ] = D.half, SEA = D.level ?? 0, /* înălțimea mării; la curse, zero e asfaltul */ NCX = HX * 2 / CH, NCZ = HZ * 2 / CH, S = (o) => new THREE.MeshStandardMaterial(o), RANGE = night ? 250 : Q.lod ? 420 : 500, NEAR = night ? 170 : Q.lod ? 175 : 210;

  /* ---------- relief: mașina calcă exact pe triunghiurile desenate ---------- */
  const { step: ST, nx, nz, h: DH } = D.dem;
  const height = (x, z) => {
    const u = Math.min(nx - 1.0001, Math.max(0, (x + HX) / ST)), v = Math.min(nz - 1.0001, Math.max(0, (z + HZ) / ST)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * nx + i, A = DH[k], d = DH[k + 1], b0 = DH[k + nx], c = DH[k + nx + 1];
    return (a + b <= 1 ? A + (d - A) * a + (b0 - A) * b : c + (b0 - c) * (1 - a) + (d - c) * (1 - b)) / 20;
  };

  /* ---------- indexuri ---------- */
  const chunks = []; for (let j = 0; j < NCZ; j++) for (let i = 0; i < NCX; i++) chunks.push({ i, j, x0: i * CH - HX, z0: j * CH - HZ, roads: [], near: [], own: [], park: [], green: [], paved: [], sand: [], paths: [], trees: [], lamps: [], cars: [], cross: [], lights: [], stops: [], benches: [], level: 0 });
  const chunkAt = (x, z) => { const i = Math.floor((x + HX) / CH), j = Math.floor((z + HZ) / CH); return i < 0 || j < 0 || i >= NCX || j >= NCZ ? null : chunks[j * NCX + i]; };
  const spread = (b, pad, key, o) => { for (let j = Math.max(0, Math.floor((b[2] - pad + HZ) / CH)); j <= Math.min(NCZ - 1, Math.floor((b[3] + pad + HZ) / CH)); j++) for (let i = Math.max(0, Math.floor((b[0] - pad + HX) / CH)); i <= Math.min(NCX - 1, Math.floor((b[1] + pad + HX) / CH)); i++) chunks[j * NCX + i][key].push(o); };
  const nodes = [], roads = D.roads.map(([a, b, k, w, one, name, pts], id) => {
    const P = pairs(pts), s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const r = { id, a, b, k, w: w / 10, one, name: D.names[name], P, s, len: s[s.length - 1], box: bounds(P) };
    (nodes[a] ||= []).push(r); if (b !== a) (nodes[b] ||= []).push(r); spread(r.box, 24, 'roads', r); return r;
  });
  const builds = D.buildings.map(([st, fl, pts, lm], id) => { let P = pairs(pts); if (area(P) < 0) P.reverse(); const b = { id, st, fl, lm, P, box: bounds(P), r: rng(id * 7 + 3) }; spread(b.box, 45, 'near', b); const c = chunkAt((b.box[0] + b.box[1]) / 2, (b.box[2] + b.box[3]) / 2); if (c) c.own.push(b); return b; });
  // P e parcurs astfel încât în afara clădirii să fie direcția (dz, -dx)
  for (const [key, list] of [['park', D.parking], ['green', D.green], ['paved', D.paved], ['sand', D.sand]]) for (const p of list) { const P = pairs(p); spread(bounds(P), 14, key, P); }
  for (const p of D.paths) { const P = pairs(p); spread(bounds(P), 3, 'paths', P); }
  const sea = D.sea.map((rings) => rings.map(pairs)), coast = []; for (const rings of sea) for (const R of rings) for (let i = 0; i < R.length; i++) coast.push([R[i], R[(i + 1) % R.length]]);
  const put = (key, a, n, f) => { for (let i = 0; i < a.length; i += n) { const c = chunkAt(a[i] / 10, a[i + 1] / 10); if (c) c[key].push(f(a, i)); } };
  put('trees', D.trees, 3, (a, i) => [a[i] / 10, a[i + 1] / 10, a[i + 2]]); for (const k of ['lamps', 'cars', 'lights', 'stops', 'benches']) put(k, D[k], 3, (a, i) => [a[i] / 10, a[i + 1] / 10, a[i + 2] / 100]); put('cross', D.cross, 4, (a, i) => [a[i] / 10, a[i + 1] / 10, a[i + 2] / 100, a[i + 3] / 10]);

  // obstacole: clădiri (poligoane), mașini parcate și stații (dreptunghiuri), stâlpi și copaci (cercuri)
  const GX = HX * 2 / CELL, grid = new Map(), into = (b, pad, o) => { for (let j = Math.floor((b[2] - pad + HZ) / CELL); j <= Math.floor((b[3] + pad + HZ) / CELL); j++) for (let i = Math.floor((b[0] - pad + HX) / CELL); i <= Math.floor((b[1] + pad + HX) / CELL); i++) { const k = j * GX + i; let l = grid.get(k); if (!l) grid.set(k, l = { b: [], s: [], c: [] }); l[o.P ? 'b' : o.r ? 'c' : 's'].push(o); } };
  const cellAt = (x, z) => grid.get(Math.floor((z + HZ) / CELL) * GX + Math.floor((x + HX) / CELL));
  for (const b of builds) into(b.box, 2.5, b);
  const solid = (x, z, a, hx, hz) => { const r = Math.hypot(hx, hz), o = { x, z, s: Math.sin(a), c: Math.cos(a), hx, hz }; into([x - r, x + r, z - r, z + r], 3, o); return o; }, round = (x, z, r) => into([x, x, z, z], 3, { x, z, r });
  for (const c of chunks) { for (const p of c.lamps) round(p[0], p[1], 0.12); for (const p of c.trees) round(p[0], p[1], 0.2); for (const p of c.lights) round(p[0], p[1], 0.1); for (const p of c.cars) solid(p[0], p[1], p[2], 0.86, 2.1); for (const p of c.stops) solid(p[0] + Math.sin(p[2]) * -0.7, p[1] + Math.cos(p[2]) * -0.7, p[2], 1.9, 0.12); }

  const polyD = (b, x, z) => { // pozitiv în interior
    const P = b.P; let c = false, m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j][0], az = P[j][1], ex = P[i][0] - ax, ez = P[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), q = (x - ax - ex * t) ** 2 + (z - az - ez * t) ** 2; if (q < m) m = q; if ((P[i][1] > z) !== (az > z) && x < ex * (z - az) / ez + ax) c = !c; }
    return c ? Math.sqrt(m) : -Math.sqrt(m);
  };
  const boxD = (o, x, z) => { const dx = x - o.x, dz = z - o.z, a = Math.abs(dx * o.c - dz * o.s) - o.hx, b = Math.abs(dx * o.s + dz * o.c) - o.hz; return -(a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)); };
  const houseD = (x, z) => { let d = -9; const l = cellAt(x, z); if (l) for (const b of l.b) { const q = b.box; if (x < q[0] - 2.5 || x > q[1] + 2.5 || z < q[2] - 2.5 || z > q[3] + 2.5) continue; const e = polyD(b, x, z); if (e > d) d = e; } return d; };
  const fieldAt = (x, z, ch) => { const c = chunkAt(x, z); if (!c || !c.F) return ch === 0 ? 0 : -9; const u = Math.min(FN - 1.001, Math.max(0, x - c.x0 + PAD)), v = Math.min(FN - 1.001, Math.max(0, z - c.z0 + PAD)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * FN + i) * 4 + ch, F = c.F; return (F[k] * (1 - a) + F[k + 4] * a) * (1 - b) + (F[k + FN * 4] * (1 - a) + F[k + FN * 4 + 4] * a) * b; };
  const wallD = (x, z) => { let d = Math.max(houseD(x, z), fieldAt(x, z, 1) + 0.7, Math.abs(x) - HX + 6, Math.abs(z) - HZ + 6); const l = cellAt(x, z); if (l) for (const o of l.s) d = Math.max(d, boxD(o, x, z)); return d; };
  const grad = (x, z) => { const e = 0.25, gx = wallD(x + e, z) - wallD(x - e, z), gz = wallD(x, z + e) - wallD(x, z - e), l = Math.hypot(gx, gz); return l < 1e-6 ? [0, 1] : [gx / l, gz / l]; };

  /** Cel mai apropiat punct de pe o stradă: { r, i, t, d, x, z, tx, tz }. */
  const nearest = (x, z, minK = 0) => {
    const c = chunkAt(x, z); let m = 1e9, o = null; if (!c) return null;
    for (const r of c.roads) { if (r.k < minK) continue; for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1, t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / l2)), px = a[0] + ex * t, pz = a[1] + ez * t, d = Math.hypot(x - px, z - pz) - r.w * 0.5; if (d < m) { const l = Math.sqrt(l2); m = d; o = { r, d: d + r.w * 0.5, x: px, z: pz, tx: ex / l, tz: ez / l, s: r.s[i - 1] + l * t }; } } } return o;
  };

  /* ---------- materiale ---------- */
  const aniso = Math.min(Q.aniso, 8), fac = facadeMaterial(night, aniso), tk = treeKit(renderer, T, night, Q.lod ? 44 : 62), headAt = { value: new THREE.Vector2() };
  const M = { post: S({ color: 0x5f6669, roughness: 0.55, metalness: 0.6 }), dark: S({ color: 0x1b1d20, roughness: 0.7 }), glass: S({ color: 0x4b6470, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.38 }), wood: S({ color: 0x7a4d2a, roughness: 0.8 }), blue: S({ color: 0x1d4f8c, roughness: 0.5 }), amber: S({ color: 0xffb020, emissive: 0xff9a10, emissiveIntensity: night ? 5 : 1.6 }), stone: S({ color: 0xb8b0a0, roughness: 0.95 }), bronze: S({ color: 0x46594d, roughness: 0.55, metalness: 0.5 }), white: S({ color: 0xe6e3da, roughness: 0.7 }) };
  if (night) for (const k of ['stone', 'wood', 'bronze', 'white', 'dark']) snowOn(M[k], 0.95);
  const kerbM = S({ color: 0xa6a49d, roughness: 0.95 }), quayM = S({ color: 0x8a867c, roughness: 0.95 }), mark = S({ color: 0xd9d8d2, roughness: 0.75, transparent: true, opacity: night ? 0.16 : 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }); if (night) { snowOn(kerbM, 0.9); snowOn(quayM, 0.9); }
  const signTex = canvasTexture(1024, 512, (g) => SIGNS.forEach((t, i) => { const x = (i % 4) * 256, y = (i >> 2) * 128, c = ['#0f6b3c', '#8d1b14', '#2a2320', '#b5651d', '#7d2553', '#16365f', '#1c1c1f', '#a3271c'][i % 8]; g.fillStyle = c; g.fillRect(x, y, 256, 128); g.fillStyle = '#fff'; g.font = '800 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 128, y + 66, 226); }));
  const signM = S({ map: signTex, roughness: 0.5, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: night ? 1.1 : 0.08 });

  const groundMat = (tF, tI, c) => {
    const m = S({ color: 0xffffff, roughness: 1, normalMap: night ? T.snowN : T.normal, normalScale: new THREE.Vector2(0.55, 0.55) });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tField: { value: tF }, tInfo: { value: tI }, org: { value: new THREE.Vector2(c.x0, c.z0) }, tAsp: { value: T.asphalt }, tGrass: { value: T.grass }, tDirt: { value: T.dirt }, tNoise: NOISE, tSnow: { value: T.snow }, tPack: { value: T.packN }, uHead: headAt });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wq;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwq = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 wq; uniform vec2 uHead, org; uniform sampler2D tField, tInfo, tAsp, tGrass, tDirt, tSnow, tPack; float gAsp, gWet, gSun;
        float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        ${NOISE_GLSL}
        #define nn vn
        #define wp wq.xz`)
        .replace('#include <map_fragment>', `
        vec4 fq = texture2D(tField, (wp-org+${(PAD + 0.5).toFixed(1)})/${FN}.), inf = texture2D(tInfo, (wp-org+${PAD.toFixed(1)})/${FN}.); if(fq.g>0. && wq.y>${(SEA + 0.32).toFixed(2)}) discard;
        ${night ? `vec4 fd = vec4(fq.r, fq.r, 0., 0.); ${map.strip ? CLEARED : NIGHT_SNOW} gSun = 1.; grs *= mix(1., .82, smoothstep(2.4,2.2,fq.a));`
    : `gSun = inf.r; float big = nn(wp*.07)*.6+nn(wp*.31)*.4, mid = nn(wp*1.7), aa = fwidth(fq.r)+.015; gAsp = 1.-smoothstep(-aa,aa,fq.r);
        vec4 a1 = texture2D(tAsp, wp*.36), a2 = texture2D(tAsp, wp.yx*.083+.3);
        vec3 asp = vec3(.104,.103,.101)*(.4+a1.r*1.0)*(.74+a2.r*.42)*(.8+big*.34);
        vec2 cell=floor(wp/vec2(13.,9.)); float pt=step(.72,hh(cell)); vec2 cf=abs(fract(wp/vec2(13.,9.))-.5); pt*=step(cf.x,.26+.1*hh(cell+3.))*step(cf.y,.2+.15*hh(cell+7.)); asp*=1.-pt*.24;
        float cr=abs(nn(wp*.42+nn(wp*2.3)*.5)-.5); asp*=1.-.3*smoothstep(.004+fwidth(wq.x)*.03,.0,cr)*smoothstep(.5,.7,nn(wp*.09+4.)); asp*=1.-.25*smoothstep(-.9,-.1,fq.r); gWet = 0.;
        vec3 g1 = texture2D(tGrass, wp*.31).rgb, g2 = texture2D(tGrass, wp.yx*.071+.2).rgb, grass = mix(g1, g2, .35+.3*big)*mix(vec3(.5,.7,.34), vec3(.68,.74,.44), big)*(.72+mid*.25), dirt = texture2D(tDirt, wp*.4).rgb;
        // curți: beton vechi, pământ și iarbă; trotuar: dale; plajă: nisip
        vec3 yard = mix(vec3(.27,.245,.2)*(.5+a1.r*.7), dirt*vec3(.86,.78,.66), smoothstep(.5,.56,nn(wp*.12+9.)+(mid-.5)*.07+(nn(wp*6.)-.5)*.05)); yard = mix(yard, grass, smoothstep(.47,.52,nn(wp*.09+31.)+(mid-.5)*.07+(nn(wp*6.)-.5)*.05));
        yard = mix(yard, grass, smoothstep(.3,.6,inf.g+(mid-.5)*.3)); vec2 tl = fract(wp*2.5), tf = fwidth(wp)*2.5; float gr = max(smoothstep(.06+tf.x,.0,min(tl.x,1.-tl.x)), smoothstep(.06+tf.y,.0,min(tl.y,1.-tl.y)))/(1.+max(tf.x,tf.y)*7.);
        vec3 tile = mix(vec3(.33,.315,.29), vec3(.36,.29,.25), step(.62,nn(floor(wp/90.)*7.3)))*(.6+a1.r*.55)*(.9+.2*hh(floor(wp*2.5)))*(1.-gr*.35)*(.82+big*.3);
        float walk = max(smoothstep(2.5,2.44,fq.a), smoothstep(.06,-.06,fq.b)); vec3 grs = mix(yard, tile, walk);
        vec3 snd = vec3(.62,.52,.37)*(.72+.3*a2.r+.16*mid)*mix(.62,1.,smoothstep(${(SEA + 0.1).toFixed(2)},${(SEA + 0.5).toFixed(2)},wq.y)); grs = mix(grs, snd, smoothstep(.35,.65,inf.b+(mid-.5)*.2)*(1.-walk*.6));`}
        diffuseColor.rgb = mix(grs, asp, gAsp);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(1., mix(${night ? '.8,.3' : '.88,.64'},gWet)-a1.r*.06, gAsp);`)
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSun;'))
        .replace('#include <emissivemap_fragment>', night ? 'totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.84,.62)*inf.r*inf.r*.13;' : 'diffuseColor.rgb *= .55+.45*gSun*.4+.27;')
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', night ? 'vec3 pk = texture2D(tPack, wp*.55).xyz*2.-1.; float nf = 1./(1.+vViewPosition.z*vViewPosition.z*.0008); mapN.xy = (mapN.xy*mix(1.35,.5,gAsp)+pk.xy*mix(.25,.62,gAsp)*(1.-gWet*.8))*nf;' : 'mapN.xy *= normalScale*mix(1.1,.8,gAsp);') + (night ? '\n{ vec2 hd = uHead-wp; normal = normalize(normal+normalize((viewMatrix*vec4(hd.x, 0., hd.y, 0.)).xyz)*.13*smoothstep(3., 14., length(hd))); }' : ''));
    }; m.customProgramCacheKey = () => 'oraș' + night; return m;
  };

  /* ---------- un pătrat de oraș, construit pe etape ---------- */
  const F16 = THREE.DataUtils.toHalfFloat, cv = document.createElement('canvas'); cv.width = cv.height = IN; const cx = cv.getContext('2d', { willReadFrequently: true });
  const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const rowHits = (rings, z) => { const X = []; for (const P of rings) for (let i = 0, q = P.length - 1; i < P.length; q = i++) if ((P[i][1] > z) !== (P[q][1] > z)) X.push((P[q][0] - P[i][0]) * (z - P[i][1]) / (P[q][1] - P[i][1]) + P[i][0]); return X.sort((a, b) => a - b); };
  function buildField(c) {
    // canale: 0 carosabil, 1 mare, 2 alei, 3 străzi cu trotuar
    const F = c.F = new Float32Array(FN * FN * 4), ox = c.x0 - PAD, oz = c.z0 - PAD; for (let i = 0; i < F.length; i += 4) { F[i] = F[i + 2] = F[i + 3] = 20; F[i + 1] = -12; }
    const seg = (a, b, w, R, chs, sg = 1) => {
      const i0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - R - ox)), i1 = Math.min(FN - 1, Math.ceil(Math.max(a[0], b[0]) + R - ox)), j0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - R - oz)), j1 = Math.min(FN - 1, Math.ceil(Math.max(a[1], b[1]) + R - oz)), ex = b[0] - a[0], ez = b[1] - a[1], el = ex * ex + ez * ez || 1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i + ox - a[0], dz = j + oz - a[1], t = Math.min(1, Math.max(0, (dx * ex + dz * ez) / el)), d = Math.hypot(dx - ex * t, dz - ez * t) - w, k = (j * FN + i) * 4; for (const q of chs) if (sg > 0 ? d < F[k + q] : -d > F[k + q]) F[k + q] = sg * d; }
    };
    for (const r of c.roads) { const chs = r.k > 1 ? [0, 3] : r.k ? [0] : [2]; for (let i = 1; i < r.P.length; i++) seg(r.P[i - 1], r.P[i], r.w, 13, chs); }
    for (const p of c.paths) for (let i = 1; i < p.length; i++) seg(p[i - 1], p[i], 1, 4, [2]);
    // suprafață închisă: distanța până la contur, cu minus în interior
    const tmp = new Float32Array(FN * FN), area2 = (P, ch) => {
      const b = bounds(P), i0 = Math.max(0, Math.floor(b[0] - ox) - 3), i1 = Math.min(FN - 1, Math.ceil(b[1] - ox) + 3), j0 = Math.max(0, Math.floor(b[2] - oz) - 3), j1 = Math.min(FN - 1, Math.ceil(b[3] - oz) + 3); if (i0 > i1 || j0 > j1) return;
      for (let j = j0; j <= j1; j++) tmp.fill(9, j * FN + i0, j * FN + i1 + 1);
      for (let e = 0, q = P.length - 1; e < P.length; q = e++) { const a = P[q], d = P[e], ex = d[0] - a[0], ez = d[1] - a[1], el = ex * ex + ez * ez || 1, x0 = Math.max(i0, Math.floor(Math.min(a[0], d[0]) - 3 - ox)), x1 = Math.min(i1, Math.ceil(Math.max(a[0], d[0]) + 3 - ox)), z0 = Math.max(j0, Math.floor(Math.min(a[1], d[1]) - 3 - oz)), z1 = Math.min(j1, Math.ceil(Math.max(a[1], d[1]) + 3 - oz)); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const dx = i + ox - a[0], dz = j + oz - a[1], t = Math.min(1, Math.max(0, (dx * ex + dz * ez) / el)), m = Math.sqrt((dx - ex * t) ** 2 + (dz - ez * t) ** 2), k = j * FN + i; if (m < tmp[k]) tmp[k] = m; } }
      for (let j = j0; j <= j1; j++) { const X = rowHits([P], j + oz); let n = 0; for (let i = i0; i <= i1; i++) { while (n < X.length && X[n] < i + ox) n++; const d = n & 1 ? -tmp[j * FN + i] : tmp[j * FN + i], k = (j * FN + i) * 4 + ch; if (d < F[k]) F[k] = d; } }
    };
    for (const P of c.park) area2(P, 0); for (const P of c.paved) area2(P, 2);
    // marea: distanța cu semn față de mal
    const X1 = ox + FN, Z1 = oz + FN, edge = coast.filter(([a, b]) => Math.min(a[0], b[0]) < X1 + 12 && Math.max(a[0], b[0]) > ox - 12 && Math.min(a[1], b[1]) < Z1 + 12 && Math.max(a[1], b[1]) > oz - 12); c.edge = edge;
    const wet = (x, z) => sea.some((R) => { let q = false; for (const P of R) if (inside(P, x, z)) q = !q; return q; });
    if (edge.length) {
      for (const [a, b] of edge) seg(a, b, 0, 12, [1], -1);
      for (let j = 0; j < FN; j++) { const X = rowHits(sea.flat(), j + oz); let n = 0; for (let i = 0; i < FN; i++) { while (n < X.length && X[n] < i + ox) n++; if (n & 1) F[(j * FN + i) * 4 + 1] *= -1; } }
    } else if (wet(c.x0 + CH / 2, c.z0 + CH / 2)) { for (let i = 1; i < F.length; i += 4) F[i] = 12; c.sea = true; }
  }
  function buildGround(c) {
    if (c.sea) return; const ox = c.x0 - PAD, oz = c.z0 - PAD, X1 = ox + FN, Z1 = oz + FN, { F, edge } = c;
    // imaginea suprafețelor: roșu = soare (ziua) sau lumina stâlpilor (noaptea), verde = iarbă, albastru = nisip
    const poly = (P) => { cx.beginPath(); P.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); cx.closePath(); };
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.fillStyle = night ? '#000' : '#f00'; cx.fillRect(0, 0, IN, IN); cx.setTransform(2, 0, 0, 2, -ox * 2, -oz * 2);
    cx.globalCompositeOperation = 'lighter'; cx.fillStyle = '#0f0'; for (const P of c.green) { poly(P); cx.fill(); } cx.fillStyle = '#00f'; for (const P of c.sand) { poly(P); cx.fill(); }
    if (night) { for (const n of around(c)) for (const p of n.lamps) { const x = p[0] + Math.sin(p[2]) * 1.8, z = p[1] + Math.cos(p[2]) * 1.8, g = cx.createRadialGradient(x, z, 0, x, z, 15); g.addColorStop(0, 'rgb(190,0,0)'); g.addColorStop(0.35, 'rgb(96,0,0)'); g.addColorStop(1, 'rgb(0,0,0)'); cx.fillStyle = g; cx.fillRect(x - 15, z - 15, 30, 30); } } else {
      cx.globalCompositeOperation = 'multiply'; cx.strokeStyle = '#c0ffff'; for (const w of [5, 2.2]) { cx.lineWidth = w; for (const b of c.near) { poly(b.P); cx.stroke(); } }
      cx.fillStyle = '#0ff'; const kx = -SUN.x / SUN.y, kz = -SUN.z / SUN.y;
      for (const b of c.near) { const h = tall(b), sx = kx * h, sz = kz * h; if (b.box[1] + Math.max(0, sx) < ox || b.box[0] + Math.min(0, sx) > X1 || b.box[3] + Math.max(0, sz) < oz || b.box[2] + Math.min(0, sz) > Z1) continue; poly(b.P.map(([x, z]) => [x + sx, z + sz])); cx.fill(); b.P.forEach((p, i) => { const q = b.P[(i + 1) % b.P.length]; poly([p, q, [q[0] + sx, q[1] + sz], [p[0] + sx, p[1] + sz]]); cx.fill(); }); }
    }
    c.I = cx.getImageData(0, 0, IN, IN).data;
    const tI = new THREE.DataTexture(new Uint8Array(c.I.buffer.slice(0)), IN, IN); tI.magFilter = THREE.LinearFilter; tI.minFilter = THREE.LinearMipmapLinearFilter; tI.generateMipmaps = true; tI.needsUpdate = true;
    const tF = new THREE.DataTexture(Uint16Array.from(F, F16), FN, FN, THREE.RGBAFormat, THREE.HalfFloatType); tF.magFilter = tF.minFilter = THREE.LinearFilter; tF.needsUpdate = true;
    const g = new THREE.PlaneGeometry(CH, CH, CH / ST, CH / ST), p = g.attributes.position, u = g.attributes.uv; g.rotateX(-PI / 2); const N = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + c.x0 + CH / 2, z = p.getZ(i) + c.z0 + CH / 2, e = ST; p.setXYZ(i, x, height(x, z), z); u.setXY(i, x * 0.36, z * 0.36); const n = V(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); N.setXYZ(i, n.x, n.y, n.z); }
    const m = new THREE.Mesh(g, groundMat(tF, tI, c)); m.receiveShadow = true; m.renderOrder = 5; c.base.add(m); c.trash.push(tI, tF, m.material);
    // cheul: perete până sub apă
    if (edge.length) { const b = new Buf(), f = [255, 255, 255, 0]; for (const [p0, q0] of edge) { const l = Math.hypot(q0[0] - p0[0], q0[1] - p0[1]), n = Math.max(1, Math.ceil(l / 6)); for (let i = 0; i < n; i++) { const p = [lerp(p0[0], q0[0], i / n), lerp(p0[1], q0[1], i / n)], q = [lerp(p0[0], q0[0], (i + 1) / n), lerp(p0[1], q0[1], (i + 1) / n)]; if (chunkAt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) !== c) continue; const y0 = height(...p), y1 = height(...q); if (Math.min(y0, y1) < SEA + 0.5) continue; const nx0 = (q[1] - p[1]) / l * n, nz0 = -(q[0] - p[0]) / l * n, o = 0.45; b.quad([p[0], SEA - 1.5, p[1]], [q[0], SEA - 1.5, q[1]], [q[0], y1 + o, q[1]], [p[0], y0 + o, p[1]], [nx0, 0, nz0], [0, 0, 1, 1], f); for (const s of [1, -1]) { const a = [p[0] + nx0 * 0.4 * s, p[1] + nz0 * 0.4 * s], e = [q[0] + nx0 * 0.4 * s, q[1] + nz0 * 0.4 * s]; b.quad([p[0], y0 + o, p[1]], [q[0], y1 + o, q[1]], [e[0], y1 + o, e[1]], [a[0], y0 + o, a[1]], [0, 1, 0], [0, 0, 1, 1], f); b.quad([a[0], y0 - 0.3, a[1]], [e[0], y1 - 0.3, e[1]], [e[0], y1 + o, e[1]], [a[0], y0 + o, a[1]], [nx0 * s, 0, nz0 * s], [0, 0, 1, 1], f); } } } if (b.i.length) { const w = new THREE.Mesh(b.build(), quayTwo); w.receiveShadow = true; c.base.add(w); } }
  }
  const quayTwo = quayM.clone(); quayTwo.onBeforeCompile = quayM.onBeforeCompile; quayTwo.customProgramCacheKey = quayM.customProgramCacheKey; quayTwo.side = THREE.DoubleSide;
  const around = (c) => { const o = []; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = c.i + i, b = c.j + j; if (a >= 0 && b >= 0 && a < NCX && b < NCZ) o.push(chunks[b * NCX + a]); } return o; };

  const FH = [3, 3.7, 2.85, 3.6, 4.2, 3.6, 4]; // înălțimea unui etaj pe stiluri
  const tall = (b) => b.lm ? [0, 15, 14, 14, 17][b.lm] : b.fl * FH[b.st] + (b.st === 2 ? 0.6 : 0.4);
  const offset = (P, d) => P.map((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, n1x = (p[1] - a[1]) / l1, n1z = -(p[0] - a[0]) / l1, n2x = (b[1] - p[1]) / l2, n2z = -(b[0] - p[0]) / l2, k = Math.max(0.45, 1 + n1x * n2x + n1z * n2z); return [p[0] + (n1x + n2x) / k * d, p[1] + (n1z + n2z) / k * d]; });
  const cap = (b, P, y, f, k = 0.25) => { const t = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p[0], p[1])), []); for (const [i, j, q] of t) { const v = [i, j, q].map((n) => [P[n][0], y, P[n][1]]); const s = (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) - (v[2][0] - v[0][0]) * (v[1][2] - v[0][2]); if (s > 0) v.reverse(); b.tri(v[0], v[1], v[2], v.map((p) => [p[0] * k, p[2] * k]), f); } };
  /** Bandă orizontală ieșită din perete (cornișă, brâu, streașină). */
  const band = (b, P, y0, y1, d, f) => { const O = offset(P, d); P.forEach((p, i) => { const j = (i + 1) % P.length, q = P[j], a = O[i], e = O[j], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], uv = [0, 0.4, 1, 0.5]; b.quad([e[0], y0, e[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [e[0], y1, e[1]], n, uv, f); b.quad([e[0], y1, e[1]], [a[0], y1, a[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], [0, 1, 0], uv, f); b.quad([a[0], y0, a[1]], [e[0], y0, e[1]], [q[0], y0, q[1]], [p[0], y0, p[1]], [0, -1, 0], uv, f); }); };

  const UP = [L.house, L.old, L.panel, L.glass, L.hall, L.public];
  function buildHouses(c) {
    const b = new Buf(); c.fronts = [];
    for (const h of c.own) {
      const P = h.P, r = rng(h.id * 13 + 1), ys = P.map((p) => height(p[0], p[1])), lo = Math.min(...ys), y0 = Math.min(Math.max(...ys), lo + 1.4) + (h.st === 0 ? 0.35 : 0.1);
      if (h.lm) { h.y = lo; continue; }
      const col = (h.st === 2 ? PANEL : PASTEL)[Math.floor(r() * (h.st === 2 ? 6 : 10))].map((v) => Math.min(255, v * (0.9 + r() * 0.14))), tint = h.st === 3 ? [200, 206, 210] : h.st === 4 ? [[196, 200, 200], [176, 190, 206], [206, 192, 170]][Math.floor(r() * 3)] : col, fh = FH[h.st], top = y0 + h.fl * fh, f = (lay, m = 1) => [tint[0] * m, tint[1] * m, tint[2] * m, lay], step = h.st === 2 ? 3 : h.st === 3 ? 2.8 : h.st === 4 ? 6 : 3.3, seed = Math.floor(r() * 900) * 2;
      Object.assign(h, { y: y0, top }); let front = null;
      P.forEach((p, i) => {
        const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.05) return; const n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], m = Math.max(1, Math.round(l / step)), A = (y) => [q[0], y, q[1]], C = (y) => [p[0], y, p[1]], u = seed + i * 40;
        b.quad(A(lo - 0.6), C(lo - 0.6), C(y0), A(y0), n, [0, -0.2, l / 3, 0.35], f(L.plain, 0.72));
        if (l < 1.9) { b.quad(A(y0), C(y0), C(top), A(top), n, [0, 0, l / 3, h.fl], f(L.plain)); return; }
        const mx = (p[0] + q[0]) / 2 + n[0] * 3, mz = (p[1] + q[1]) / 2 + n[2] * 3, w = l > 3 && h.st !== 4 ? fieldAt(mx, mz, 3) : 20, shop = w < 7 && (h.st === 1 || h.st === 3 || (h.st === 2 && w < 6 && (nearest(mx, mz, 3)?.d ?? 99) < 22)) && (h.id + i) % 5 !== 0;
        if (l > 4 && (!front || w < front.w - 0.5 || (w < front.w + 0.5 && l > front.l))) front = { w, l, i, p, q, n, m };
        let ground = 0;
        if (shop) { b.quad(A(y0), C(y0), C(y0 + fh), A(y0 + fh), n, [u, 0, u + m, 1], f(L.shop)); ground = 1; c.fronts.push({ p, q, n, m, l, y: y0, fh, k: h.id * 3 + i }); } else if (h.st === 2) { for (let j = 0; j < m; j++) { const a = (t) => [lerp(q[0], p[0], t / m), lerp(q[1], p[1], t / m)], e = a(j), g = a(j + 1), d = j % 5 === 2 && l > 9; b.quad([e[0], y0, e[1]], [g[0], y0, g[1]], [g[0], y0 + fh, g[1]], [e[0], y0 + fh, e[1]], n, [u + j, 0, u + j + 1, 1], f(d ? L.door : L.panel, d ? 1 : 0.94)); } ground = 1; }
        if (h.fl > ground) {
          const lay = h.st === 2 && l > 14 && (h.id & 3) === 0 ? L.loggia : UP[h.st]; b.quad(A(y0 + ground * fh), C(y0 + ground * fh), C(top), A(top), n, [u, ground, u + m, h.fl], f(lay));
        }
      });
      if (front && h.st < 2) { const { p, q, n, l, m } = front, t = ((h.id % m) + 0.5) / m, x = lerp(p[0], q[0], t) + n[0] * 0.03, z = lerp(p[1], q[1], t) + n[2] * 0.03, a = Math.atan2(n[0], n[2]); if (!c.fronts.some((e) => e.p === p)) { const w = 0.75, tx = (q[0] - p[0]) / l * w, tz = (q[1] - p[1]) / l * w; b.quad([x + tx, y0 - 0.3, z + tz], [x - tx, y0 - 0.3, z - tz], [x - tx, y0 + 2.4, z - tz], [x + tx, y0 + 2.4, z + tz], n, [0.2, 0, 0.8, 0.92], [235, 230, 222, L.door]); b.box(x + n[0] * 0.5, y0 + 2.5, z + n[2] * 0.5, 1.9, 0.09, 1, a, [150, 146, 140]); } }
      // acoperișul
      const ar = Math.abs(area(P)), small = h.st === 0 || (h.st === 1 && h.id % 3), red = [[255, 255, 255], [225, 225, 230], [190, 176, 170]][h.id % 3];
      if (small && ar < 420) {
        const O = offset(P, 0.4); band(b, P, top - 0.1, top + 0.08, 0.4, [214, 208, 198, L.plain]); const ey = top + 0.08;
        const slope = (a, e, A2, E2, y) => { const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, n = V((e[1] - a[1]) / l, 0.9, -(e[0] - a[0]) / l).normalize(), k = b.p.length / 3, sl = Math.hypot(A2[0] - a[0], A2[1] - a[1], y - ey) / 2.2; for (const [v, yy, uu, vv] of [[e, ey, 0, 0], [a, ey, l / 2.2, 0], [A2, y, l / 2.2, sl], [E2, y, 0, sl]]) { b.p.push(v[0], yy, v[1]); b.n.push(n.x, n.y, n.z); b.u.push(uu, vv); b.f.push(...red, L.tiles); } b.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
        if (P.length === 4) { const d = (i) => Math.hypot(O[(i + 1) % 4][0] - O[i][0], O[(i + 1) % 4][1] - O[i][1]), s = d(0) + d(2) > d(1) + d(3) ? 0 : 1, w = (d(s + 1) + d((s + 3) % 4)) / 2, ln = (d(s) + d(s + 2)) / 2, y = ey + Math.min(3.4, w * 0.34), k = Math.min(0.49, w * 0.5 / ln), mid = (a, e) => [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], m0 = mid(O[s], O[(s + 3) % 4]), m1 = mid(O[s + 1], O[(s + 2) % 4]), r0 = [lerp(m0[0], m1[0], k), lerp(m0[1], m1[1], k)], r1 = [lerp(m0[0], m1[0], 1 - k), lerp(m0[1], m1[1], 1 - k)]; slope(O[s], O[s + 1], r0, r1, y); slope(O[s + 1], O[(s + 2) % 4], r1, r1, y); slope(O[(s + 2) % 4], O[(s + 3) % 4], r1, r0, y); slope(O[(s + 3) % 4], O[s], r0, r0, y); if (r() < 0.6) b.box(lerp(r0[0], r1[0], 0.7), y - 0.7, lerp(r0[1], r1[1], 0.7), 0.6, 1.5, 0.5, 0.4, [176, 120, 96]); }
        else { let d = Math.min(2.6, Math.sqrt(ar) * 0.24), I = offset(O, -d); if (area(I) < ar * 0.12 || I.some((p, i) => { const q = I[(i + 1) % I.length], a = O[i], e = O[(i + 1) % I.length]; return (q[0] - p[0]) * (e[0] - a[0]) + (q[1] - p[1]) * (e[1] - a[1]) < 0; })) { d = 0.5; I = offset(O, -d); } const y = ey + d * 0.55; O.forEach((a, i) => { const j = (i + 1) % O.length; slope(a, O[j], I[i], I[j], y); }); cap(b, I, y, [...red, L.tiles], 0.4); }
      } else {
        const lid = [150, 146, 140, L.flat]; if (h.st === 1) { band(b, P, top - 0.5, top + 0.15, 0.42, f(L.plain, 1.04)); band(b, P, y0 + fh - 0.12, y0 + fh + 0.12, 0.14, f(L.plain, 1.04)); cap(b, P, top + 0.12, lid, 0.12); } else { band(b, P, top - 0.25, top + (h.st === 2 ? 0.55 : 0.3), 0.12, f(L.plain, 0.86)); cap(b, P, top + (h.st === 2 ? 0.5 : 0.25), lid, 0.12); }
        if (h.st === 2 && ar > 120) { const e = P[0], g = P[Math.floor(P.length / 2)]; for (const t of [0.35, 0.65]) { const x = lerp(e[0], g[0], t), z = lerp(e[1], g[1], t); if (polyD(h, x, z) > 2.6) b.box(x, top + 0.4, z, 4, 2.6, 3.4, Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]) * -1, col); } }
      }
      if (h.st === 2 && (h.id & 3)) c.balc = (c.balc || []).concat([[h, tint, step, fh]]);
    }
    if (b.i.length) { const m = new THREE.Mesh(b.build(), fac); m.castShadow = m.receiveShadow = true; m.layers.enable(1); c.base.add(m); }
    for (const h of c.own) if (h.lm) { const g = landmark(h, { M, fac, Buf, band, cap, offset, night, height, S }); g.traverse((o) => { o.layers.enable(1); if (o.isMesh) o.castShadow = o.receiveShadow = true; }); c.base.add(g); }
  }

  const o3 = new THREE.Object3D(), col3 = new THREE.Color(), far = { oak: tk.far('oak'), pine: tk.far('pine') };
  const inst = (g, m, list, set, tint, cast = true) => { const I = new THREE.InstancedMesh(g, m, list.length); list.forEach((p, i) => { o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1); set(o3, p, i); o3.updateMatrix(); I.setMatrixAt(i, o3.matrix); if (tint) I.setColorAt(i, tint(i)); }); I.castShadow = cast; I.receiveShadow = true; I.computeBoundingSphere(); return I; };
  const treeList = (c) => { const r = rng(c.i * 91 + c.j * 7 + 5); c.T ||= c.trees.map(([x, z, k]) => [x, height(x, z) - 0.1, z, r() * 6.28, (k ? 0.75 : 0.62) + r() * 0.45, k]); return c.T; };
  const drawTrees = (c, near) => {
    const G = new THREE.Group(), all = treeList(c), cut = near ? Q.lod ? 60 : 110 : 0;
    for (const [kind, k] of [['oak', 0], ['pine', 1]]) {
      const L2 = all.filter((t) => t[5] === k), A = L2.slice(0, cut), Z = L2.slice(cut);
      if (A.length) { G.add(inst(tk.cardG[kind], tk.lm[kind], A, tk.setT, (i) => { const q = 0.8 + (i * 0.37 % 1) * 0.4; return col3.setRGB(q * (0.95 + (i * 0.71 % 1) * 0.3), q, q * 0.85); }), inst(tk.trunkG[kind], tk.bark[kind], A, tk.setT, null, false)); }
      if (Z.length) { const I = inst(far[kind].ig, far[kind].im, Z, tk.setT, (i) => { const q = 0.66 + (i * 0.37 % 1) * 0.36; return col3.setRGB(q, q, q * 0.95); }, false); I.receiveShadow = false; I.layers.enable(1); G.add(I); }
    } return G;
  };

  /** Panglică vopsită pe asfalt, așezată pe relief: de la s0 la s1 pe stradă, la distanța o de ax. */
  const along = (r, s) => { let i = 1; while (i < r.s.length - 1 && r.s[i] < s) i++; const a = r.P[i - 1], b = r.P[i], l = r.s[i] - r.s[i - 1] || 1, t = (s - r.s[i - 1]) / l; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  function markings(c) {
    const p = [], idx = [], quad = (q) => { const k = p.length / 3; for (const [x, z] of q) p.push(x, height(x, z) + 0.018, z); idx.push(k, k + 2, k + 1, k, k + 3, k + 2); };
    const line = (r, s0, s1, o, w) => { for (let s = s0; s < s1 - 0.05; s += 2) { const a = along(r, s), b = along(r, Math.min(s1, s + 2)); if (chunkAt(a[0], a[1]) !== c) continue; const A = (q, d) => [q[0] + q[3] * d, q[1] - q[2] * d]; quad([A(a, o + w), A(b, o + w), A(b, o - w), A(a, o - w)]); } };
    const X = around(c).flatMap((n) => n.cross), clear = (r, s) => { const a = along(r, s); return !X.some((q) => (q[0] - a[0]) ** 2 + (q[1] - a[1]) ** 2 < 20); };
    for (const r of c.roads) {
      if (r.k < 3) continue; const e0 = nodes[r.a].length > 2 ? r.w * 0.9 : 0, e1 = r.len - (nodes[r.b].length > 2 ? r.w * 0.9 : 0), lanes = r.one ? Math.max(1, Math.round(r.w * 2 / 3.3)) : Math.max(2, Math.round(r.w / 3.3) * 2), lw = r.w * 2 / lanes;
      for (let i = 1; i < lanes; i++) { const o = -r.w + i * lw, mid = !r.one && i === lanes / 2; if (mid && r.k > 3) { for (const d of [-0.11, 0.11]) for (let s = e0; s < e1; s += 4) if (clear(r, s) && clear(r, Math.min(e1, s + 4))) line(r, s, Math.min(e1, s + 4), d, 0.06); } else for (let s = e0; s < e1 - 1; s += 9) if (clear(r, s) && clear(r, Math.min(e1, s + 3))) line(r, s, Math.min(e1, s + 3), o, 0.07); }
    }
    for (const [x, z, a, w] of c.cross) { const s = Math.sin(a), k = Math.cos(a); for (let o = -w + 0.45; o < w - 0.2; o += 1) { const A = (l, f) => [x + l * k + f * s, z - l * s + f * k]; quad([A(o + 0.25, -1.5), A(o + 0.25, 1.5), A(o - 0.25, 1.5), A(o - 0.25, -1.5)]); } }
    if (!p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); const m = new THREE.Mesh(g, mark); m.receiveShadow = true; m.renderOrder = 5.2; return m;
  }

  /** Bordurile: conturul câmpului de distanțe, ridicat ca o piatră de 11 cm. */
  function kerbs(c) {
    const F = c.F, p = [], N = [], f = (i, j) => F[(j * FN + i) * 4], st = (i, j) => F[(j * FN + i) * 4 + 3], PR = [[-0.02, 0], [0.01, 0.11], [0.19, 0.11], [0.24, 0]], nor = [[-1, 0.15], [0, 1], [1, 0.4]];
    const g2 = (x, z) => { const e = 0.8, a = fieldAt(x + e, z, 0) - fieldAt(x - e, z, 0), b = fieldAt(x, z + e, 0) - fieldAt(x, z - e, 0), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
    for (let j = PAD; j < PAD + CH; j++) for (let i = PAD; i < PAD + CH; i++) {
      const v = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)]; let n = 0; for (const q of v) if (q < 0) n++; if (!n || n === 4 || Math.abs(st(i, j) - v[0]) > 0.4 || Math.abs(st(i + 1, j + 1) - v[2]) > 0.4) continue;
      const C = [[0, 0], [1, 0], [1, 1], [0, 1]], pts = []; for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if ((a < 0) !== (b < 0)) { const t = a / (a - b), A = C[k], B2 = C[(k + 1) % 4]; pts.push([c.x0 - PAD + i + lerp(A[0], B2[0], t), c.z0 - PAD + j + lerp(A[1], B2[1], t)]); } } if (pts.length !== 2) continue;
      let [a, b] = pts; const ga = g2(...a), gb = g2(...b); if ((b[0] - a[0]) * ga[1] - (b[1] - a[1]) * ga[0] < 0) [a, b] = [b, a]; const na = g2(...a), nb = g2(...b), ya = height(...a), yb = height(...b);
      for (let k = 0; k < 3; k++) { const [o0, h0] = PR[k], [o1, h1] = PR[k + 1], A = [a[0] + na[0] * o0, ya + h0, a[1] + na[1] * o0], B1 = [b[0] + nb[0] * o0, yb + h0, b[1] + nb[1] * o0], C1 = [b[0] + nb[0] * o1, yb + h1, b[1] + nb[1] * o1], D1 = [a[0] + na[0] * o1, ya + h1, a[1] + na[1] * o1]; for (const [P, q] of [[A, na], [C1, nb], [B1, nb], [A, na], [D1, na], [C1, nb]]) { p.push(...P); const l = Math.hypot(nor[k][0], nor[k][1]); N.push(q[0] * nor[k][0] / l, nor[k][1] / l, q[1] * nor[k][0] / l); } }
    }
    if (!p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); const m = new THREE.Mesh(g, kerbM); m.receiveShadow = true; return m;
  }

  const lampG = mergeGeometries([new THREE.CylinderGeometry(0.05, 0.1, 8.2, 7).translate(0, 4.1, 0).toNonIndexed(), B(0.07, 0.07, 1.9).translate(0, 8.15, 0.9).toNonIndexed(), B(0.24, 0.1, 0.6).translate(0, 8.1, 1.8).toNonIndexed()]);
  function details(c, step) {
    const G = c.detail;
    if (step < 2) { const a = step ? kerbs(c) : markings(c); if (a) G.add(a); return; }
    if (step === 2) { if (c.trees.length) { c.far.visible = false; G.add(drawTrees(c, true)); } if (c.lamps.length) G.add(inst(lampG, M.post, c.lamps, (o, p) => { o.position.set(p[0], height(p[0], p[1]), p[1]); o.rotation.y = p[2]; })); return; }
    const b = new Buf(), sp = [], sn = [], su = [], r = rng(c.i * 31 + c.j);
    for (const [h, tint, st, fh] of c.balc || []) h.P.forEach((p, i) => {
      const q = h.P[(i + 1) % h.P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 8) return; const n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], m = Math.round(l / st), a = Math.atan2(n[0], n[1]); if (houseD((p[0] + q[0]) / 2 + n[0] * 1.6, (p[1] + q[1]) / 2 + n[1] * 1.6) > -0.2) return;
      for (let j = 0; j < m; j++) { if ((j + h.id) % 3 === 1) continue; const t = (j + 0.5) / m, x = lerp(p[0], q[0], t), z = lerp(p[1], q[1], t), closed = (h.id * 7 + j * 5) % 11 > 6; for (let k = 1; k < h.fl; k++) { const y = h.y + k * fh; b.box(x + n[0] * 0.55, y - 0.12, z + n[1] * 0.55, st * 0.92, 0.14, 1.1, a, [170, 168, 162]); b.box(x + n[0] * 1.06, y, z + n[1] * 1.06, st * 0.92, 0.95, 0.07, a, tint.map((v) => v * 0.92)); if (closed && (k * 3 + j) % 4) { const w = st * 0.46, tx = -n[1] * w, tz = n[0] * w, X = x + n[0] * 1.08, Z = z + n[1] * 1.08, y1 = y + 0.95, y2 = y + fh - 0.12; b.quad([X - tx, y1, Z - tz], [X + tx, y1, Z + tz], [X + tx, y2, Z + tz], [X - tx, y2, Z - tz], [n[0], 0, n[1]], [j, k + 0.35, j + 1, k + 0.86], [225, 225, 222, L.loggia]); } } }
    });
    // aparate de aer condiționat, firme și copertine
    for (const h of c.own) if (!h.lm && h.st < 3 && h.y !== undefined) h.P.forEach((p, i) => { const q = h.P[(i + 1) % h.P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 6) return; const n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], st = h.st === 2 ? 3 : 3.3, m = Math.round(l / st), a = Math.atan2(n[0], n[1]); for (let j = 0; j < m; j++) for (let k = 1; k < h.fl; k++) if (r() < 0.12) { const t = (j + 1) / m - 0.12 / m; b.box(lerp(p[0], q[0], t) + n[0] * 0.18, h.y + k * FH[h.st] + 0.5, lerp(p[1], q[1], t) + n[1] * 0.18, 0.75, 0.52, 0.3, a, [226, 226, 222]); } });
    for (const e of c.fronts || []) for (let j = 0; j < e.m; j += 2) {
      const w = Math.min(2, e.m - j), t = (j + w / 2) / e.m, x = lerp(e.p[0], e.q[0], t), z = lerp(e.p[1], e.q[1], t), hw = e.l / e.m * w * 0.44, tx = (e.q[0] - e.p[0]) / e.l * hw, tz = (e.q[1] - e.p[1]) / e.l * hw, k = (e.k + j * 5) % 16, X = x + e.n[0] * 0.13, Z = z + e.n[2] * 0.13, y0 = e.y + e.fh * 0.785, y1 = e.y + e.fh * 0.965; if (r() < 0.12) continue;
      for (const [s, y, uu, vv] of [[1, y0, 0, 0], [-1, y0, 1, 0], [-1, y1, 1, 1], [1, y0, 0, 0], [-1, y1, 1, 1], [1, y1, 0, 1]]) { sp.push(X + tx * s, y, Z + tz * s); sn.push(...e.n); su.push(((k % 4) + uu) / 4, 1 - ((k >> 2) + 1 - vv) / 4); }
      if ((e.k + j) % 3 === 0) { const c1 = [[150, 40, 32], [38, 92, 70], [214, 196, 150], [40, 66, 110]][e.k & 3], y = e.y + e.fh * 0.76, d = 1.15; b.quad([X + tx + e.n[0] * d, y - 0.5, Z + tz + e.n[2] * d], [X - tx + e.n[0] * d, y - 0.5, Z - tz + e.n[2] * d], [X - tx, y, Z - tz], [X + tx, y, Z + tz], [e.n[0] * 0.4, 0.9, e.n[2] * 0.4], [0, 0.4, 1, 0.9], [...c1, L.plain]); b.quad([X + tx + e.n[0] * d, y - 0.75, Z + tz + e.n[2] * d], [X - tx + e.n[0] * d, y - 0.75, Z - tz + e.n[2] * d], [X - tx + e.n[0] * d, y - 0.5, Z - tz + e.n[2] * d], [X + tx + e.n[0] * d, y - 0.5, Z + tz + e.n[2] * d], e.n, [0, 0.4, 1, 0.9], [...c1, L.plain]); }
    }
    if (b.i.length) { const m = new THREE.Mesh(b.build(), fac); m.castShadow = m.receiveShadow = true; G.add(m); }
    if (sp.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); G.add(new THREE.Mesh(g, signM)); }
    // stații, bănci, semafoare
    const k = new Kit(M), at = (m, g, [x, z, a], l, y, f) => k.add(m, g, { at: [x + l * Math.cos(a) + f * Math.sin(a), height(x, z) + y, z - l * Math.sin(a) + f * Math.cos(a)], rot: [0, a, 0] });
    for (const p of c.stops) { for (const l of [-1.8, 1.8]) at('post', B(0.07, 2.4, 0.07), p, l, 1.2, -0.7), at('post', B(0.07, 2.4, 0.07), p, l, 1.2, 0.5); at('glass', B(3.6, 1.8, 0.02), p, 0, 1.25, -0.7); at('dark', B(4, 0.09, 1.6), p, 0, 2.42, -0.1); at('wood', B(2.6, 0.06, 0.4), p, -0.3, 0.48, -0.42); at('dark', B(0.06, 0.45, 0.35), p, -1.4, 0.23, -0.42); at('dark', B(0.06, 0.45, 0.35), p, 0.8, 0.23, -0.42); at('blue', B(0.5, 0.5, 0.04), p, 2.4, 2.45, 0.5); at('post', B(0.05, 2.5, 0.05), p, 2.4, 1.2, 0.5); }
    for (const p of c.benches) { at('wood', B(1.7, 0.05, 0.42), p, 0, 0.45, 0); at('wood', B(1.7, 0.36, 0.04), p, 0, 0.74, -0.22); for (const l of [-0.65, 0.65]) at('dark', B(0.05, 0.45, 0.4), p, l, 0.22, 0); }
    for (const p of c.lights) { at('post', new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8), p, 0, 1.8, 0); at('dark', B(0.3, 0.86, 0.22), p, 0, 3.4, -0.08); at('amber', new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14).rotateX(PI / 2), p, 0, 3.4, -0.2); }
    k.build(G); G.traverse((o) => { if (o.material === M.glass) o.castShadow = false; });
  }

  /* ---------- încărcare în jurul jucătorului ---------- */
  const active = new Set(), hooks = []; let jobs = [];
  const dist = (c, x, z) => Math.hypot(Math.max(0, Math.abs(c.x0 + CH / 2 - x) - CH / 2), Math.max(0, Math.abs(c.z0 + CH / 2 - z) - CH / 2));
  const freeze = (g) => { g.updateMatrixWorld(true); g.traverse((o) => { o.matrixAutoUpdate = false; }); };
  const wipe = (g) => { g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh) o.geometry.dispose(); }); g.removeFromParent(); };
  function work(c, x, z) { // face următoarea etapă lipsă; întoarce false când pătratul e gata
    if (c.level === 0 && !c.F) { buildField(c); return true; }
    if (c.level === 0) { c.base = new THREE.Group(); c.trash = []; buildGround(c); c.level = 1; group.add(c.base); active.add(c); freeze(c.base); return true; }
    if (c.sea) return false;
    if (c.level === 1) { buildHouses(c); c.far = drawTrees(c, false); c.base.add(c.far); c.level = 2; freeze(c.base); return true; }
    if (dist(c, x, z) < NEAR && c.level < 6) { if (c.level === 2) { c.detail = new THREE.Group(); group.add(c.detail); } details(c, c.level - 2); c.level++; freeze(c.detail); if (c.level === 6) hooks.forEach((h) => h(c, true)); return true; }
    return false;
  }
  const drop = (c, all) => { if (c.level > 2) { if (c.level === 6) hooks.forEach((h) => h(c, false)); wipe(c.detail); c.detail = null; c.level = 2; c.far.visible = true; } if (!all) return; wipe(c.base); c.trash.forEach((t) => t.dispose()); c.F = c.I = c.T = c.base = c.far = c.edge = c.balc = null; c.level = 0; active.delete(c); };
  const lamps = [], points = new THREE.Points(new THREE.BufferGeometry(), lampGlow()); lamps.points = points; points.frustumCulled = false; points.renderOrder = 6; points.visible = night; group.add(points);
  let lit = { x: 1e9, z: 0 };
  function relight(x, z) { lit = { x, z }; lamps.length = 0; const P = []; for (const c of chunks) if (dist(c, x, z) < 230) for (const p of c.lamps) { const v = V(p[0] + Math.sin(p[2]) * 1.8, height(p[0], p[1]) + 8, p[1] + Math.cos(p[2]) * 1.8); v.k = 125; P.push(v); if (Math.hypot(v.x - x, v.z - z) < 90) lamps.push(v); } while (lamps.length < 6) lamps.push(V(x + 400 + lamps.length, 0, z)); points.geometry.dispose(); points.geometry = new THREE.BufferGeometry().setFromPoints(P); }
  let seen = null;
  /** Se cheamă la fiecare cadru; budget = milisecunde puse deoparte pentru construit. */
  function stream(x, z, budget = 3) {
    if (!seen || Math.hypot(seen.x - x, seen.z - z) > 12) {
      seen = { x, z }; jobs = chunks.filter((c) => dist(c, x, z) < RANGE).sort((a, b) => dist(a, x, z) - dist(b, x, z)); for (const c of [...active]) { const d = dist(c, x, z); if (d > RANGE + 70) drop(c, true); else if (d > NEAR + 50) drop(c, false); }
      if (night && Math.hypot(lit.x - x, lit.z - z) > 25) relight(x, z);
    }
    const t = performance.now(); let k = 0; while (jobs.length && (k++ === 0 || performance.now() - t < budget)) if (!work(jobs[0], x, z)) jobs.shift();
    return jobs.length;
  }

  /* ---------- cerul și marea ---------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), night ? nightSky() : skyMaterial(T.sky)); sky.renderOrder = 6; sky.frustumCulled = false; group.add(sky);
  const seaM = S({ color: night ? 0x05080b : 0x12404a, roughness: night ? 0.25 : 0.16, metalness: 0.05 });
  seaM.onBeforeCompile = (s) => {
    s.uniforms.wT = WIND; s.uniforms.tNoise = NOISE; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp = (modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 wp; uniform float wT; ${NOISE_GLSL}
      float wv(vec2 p){ return vn(p*.13+vec2(wT*.14,wT*.05))*1.1+vn(p.yx*.31-vec2(wT*.21,wT*.1))*.5+vn(p*.9+wT*.4)*.16; }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ float e=.35, a=wv(wp), k=1./(1.+vViewPosition.z*.012); vec3 n=normalize(vec3((a-wv(wp+vec2(e,0.)))/e*k, 1., (a-wv(wp+vec2(0.,e)))/e*k)); normal=normalize((viewMatrix*vec4(n,0.)).xyz); }')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb += vec3(${night ? '.03' : '.5'})*smoothstep(.62,.8,vn(wp*vec2(.5,.9)+wT*.12))*smoothstep(.55,.8,vn(wp*2.3+wT*.3))*smoothstep(.45,.7,vn(wp*.05+wT*.02));`);
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-PI / 2), seaM); water.position.y = SEA; water.visible = D.sea.length > 0; water.renderOrder = 5.5; water.layers.enable(1); group.add(water);

  const surfaceAt = (x, z) => { const r = fieldAt(x, z, 0); if (r < 0) return 0; const a = fieldAt(x, z, 3); if (a < 0.28 && a - r < 0.4) return 1; if (a < 2.4 || fieldAt(x, z, 2) < 0) return 0; const c = chunkAt(x, z); if (!c || !c.I) return 0; const k = (Math.min(IN - 1, Math.max(0, Math.floor((z - c.z0 + PAD) * 2))) * IN + Math.min(IN - 1, Math.max(0, Math.floor((x - c.x0 + PAD) * 2)))) * 4; return c.I[k + 1] > 120 || c.I[k + 2] > 120 ? 2 : 0; };

  /** Cât se poate depărta camera de mașină până dă de o clădire (0..1). */
  const sight = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dz), n = Math.ceil(l / 0.5); for (let i = 1; i <= n; i++) { const t = i / n, q = cellAt(a.x + dx * t, a.z + dz * t); if (!q || !q.b.length) continue; if (houseD(a.x + dx * t, a.z + dz * t) > -0.35 && a.y + dy * t < 26) return Math.max(0.12, (i - 1) / n); } return 1; };
  const movers = [], NONE = { b: [], s: [], c: [] };
  return {
    group, map, city: true, wall: 0, wallD, grad, houseD, height, fieldAt, surfaceAt, nearest, along, sky, lamps, headAt, sight, stream, chunkAt, active, chunks, roads, nodes, hooks, movers, solids: movers, fans: [],
    /** Obstacolele din jurul unui punct: dreptunghiuri (și mașinile din trafic) și cercuri. */
    around: (x, z) => { const l = cellAt(x, z) || NONE; return { boxes: movers.length ? l.s.concat(movers.filter((m) => (m.x - x) ** 2 + (m.z - z) ** 2 < 64)) : l.s, rounds: l.c }; },
    boxD, free: (x, z, m) => houseD(x, z) < -m, cones: [], resetCones() {}, updateCones() { water.position.x = sky.position.x; water.position.z = sky.position.z; },
  };
}
