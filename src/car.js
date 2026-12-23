// Mașinile. BMW E30 M3: assets/car/ (model de TinoD2, CC BY 4.0). Nissan Skyline GT-R R34: assets/r34/ (model de Lexyc16, CC BY 4.0). Celelalte: fleet.js, cu autorii în README.
// Caroseria și roțile vin din model, interiorul e construit din cod. Fiecare instanță își ține dimensiunile în car.spec, deci pot sta mai multe în scenă.
// Axe locale: +X = stânga (partea șoferului), +Y = sus, +Z = înainte. Originea e la jumătatea ampatamentului, la sol.
import * as THREE from 'three';
import { NOISE, NOISE_GLSL } from './textures.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { r34Console, r34Door, r34Interior, r34Materials, R34_CLUSTER, r34Screen, r34Wheel } from './r34.js';
import { FLEET } from './fleet.js';
import { streetCluster, streetConsole, streetDoor, streetInterior, streetKnob, streetMaterials, streetScreen, streetWheel } from './street.js';
import { cabinInterior, CABINS } from './cabin.js';
import { curve, Kit, lerp, panel, roundPoly, smooth, tube } from './geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI;

/* ---------- vopsele ---------- */
const PAINTS_M3 = {
  rosu: { name: 'Brillantrot', color: 0x970a08, metal: 0 },
  alb: { name: 'Alpinweiß', color: 0xe6e8e6, metal: 0 },
  negru: { name: 'Diamantschwarz', color: 0x0c0d10, metal: 0.35 },
  argintiu: { name: 'Lachssilber', color: 0x9c9690, metal: 0.6 },
  albastru: { name: 'Mauritiusblau', color: 0x0c2352, metal: 0.45 },
};
const PAINTS_R34 = {
  albastru: { name: 'Bayside Blue', color: 0x0a44a6, metal: 0.45 },
  alb: { name: 'White Pearl', color: 0xe4e6e8, metal: 0.05 },
  negru: { name: 'Black Pearl', color: 0x0b0c0f, metal: 0.35 },
  argintiu: { name: 'Sonic Silver', color: 0x8d9298, metal: 0.65 },
  rosu: { name: 'Active Red', color: 0xa00c0a, metal: 0 },
};

/* ---------- dimensiuni ---------- */
// ws: suprafața parbrizului (z după înălțime și lățime), lățimea și înălțimea lui jos și sus; cabin: cât e mutat interiorul față de cel de E30;
// slim: cât se strânge interiorul spre geamuri, după înălțime; hull: jumătatea lățimii, botul și spatele, pentru coliziuni.
/** Cât de sus e mânerul pe frâna de mână, măsurat de la axul ei. */
export const BRAKE_GRIP = 0.4;

export const CARS = {
  m3: {
    id: 'm3', name: 'BMW E30 M3', dir: 'car', paints: PAINTS_M3, tex: ['paint_ao', 'lens', 'lens_n', 'tail_e', 'lamp', 'emblems', 'rim', 'rim_n', 'rim_orm', 'tire', 'tire_n', 'brake', 'brake_n', 'caliper'],
    wheelbase: 2.59, zF: 1.295, zR: -1.295, trackF: 1.41, trackR: 1.42, wheelR: 0.311, drop: -0.02, cabin: V(0, 0, 0),
    seat: V(0.36, 0.47, -0.36), eye: V(0.36, 1.115, -0.3), hood: V(0, 1.12, 0.62), wheelPos: V(0.36, 0.86, 0.1), wheelTilt: 0.42,
    hinge: V(0.765, 0, 0.7), handle: V(0.88, 0.79, -0.36), out: 0, hull: [0.8, 2.02, -2.18], exhaust: V(-0.46, 0.27, -2.3),
    ws: { z: (y, x) => 0.862 - (y - 0.905) * 1.557 - 0.33 * x * x, x: [0.63, 0.5], y: [0.9, 1.288], bow: [0.05, 0.05] }, slim: [[0.2, 1], [0.6, 0.95], [0.85, 0.89], [1.1, 0.86], [1.3, 0.83]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.71, -0.51], arch: 1.285, plate: 'B 30 DRF', plates: [[0.402, 2.0725, 0, 0], [0.632, -2.1745, 0.2, 1]], lamp: V(0.5, 0.62, 2), beam: 2, dial: { kmh: 240, step: 20, rpm: 7, red: 6.4 },
  },
  r34: {
    id: 'r34', name: 'Nissan Skyline GT-R R34', dir: 'r34', paints: PAINTS_R34, tex: ['mesh', 'tail', 'lens', 'lens_n', 'emblems', 'tire'],
    wheelbase: 2.662, zF: 1.3305, zR: -1.3305, trackF: 1.42, trackR: 1.42, wheelR: 0.3235, drop: 0, cabin: V(0, -0.035, 0.02),
    seat: V(0.36, 0.435, -0.34), eye: V(0.36, 1.085, -0.28), hood: V(0, 1.08, 0.72), wheelPos: V(0.36, 0.825, 0.12), wheelTilt: 0.42,
    hinge: V(0.8, 0, 0.72), handle: V(0.9, 0.82, -0.39), out: 0.07, hull: [0.84, 2.17, -2.24], exhaust: V(0.4, 0.27, -2.32),
    ws: { z: (y, x) => 0.927 - (y - 0.95) * (1.984 + 0.403 * (y - 0.95) - 0.17 * x * x) - 0.502 * x * x, x: [0.62, 0.49], y: [0.95, 1.25], bow: [0.045, 0.15] }, slim: [[0.2, 1.05], [0.6, 1.05], [0.85, 1], [1.1, 0.9], [1.3, 0.8]],
    brake: { at: V(0.12, 0.47, 0.1), lie: 0.22, pull: 0.22 }, door: [0.735, -0.56], arch: 1.33, plate: 'B 34 GTR', plates: [[0.5, 2.262, 0, 0], [0.665, -2.3, 0, 1]], lamp: V(0.6, 0.65, 2), beam: 2.3, dial: { kmh: 300, step: 30, rpm: 10, red: 8 },
  },
  ...FLEET,
};

/* ---------- parbrizul ---------- */
// suprafața geamului din model, ca funcție: u pe lățime, t de jos în sus
const windshield = ({ ws }) => (u, t) => { const x = u * lerp(ws.x[0], ws.x[1], t), y = lerp(ws.y[0], ws.y[1], t) - lerp(ws.bow[0], ws.bow[1], t) * x * x; return V(x, y, ws.z(y, x)); };
const SQ = (r = 0.02) => roundPoly([[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => [a * (1 - r), lerp(r, 1 - r, b)]), 0.09, 6);

/* ---------- texturi desenate ---------- */
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function gaugeTexture(o) {
  return canvasTex(1024, 384, (g, W, H) => {
    g.fillStyle = '#060606'; g.fillRect(0, 0, W, H);
    const dial = (cx, cy, r, max, step, label, a0, a1, red, div = 2) => {
      g.strokeStyle = '#1c1c1c'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, r + 8, 0, 7); g.stroke();
      if (red) { g.strokeStyle = '#d02a1c'; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, r - 5, a0 + (a1 - a0) * red / max, a1); g.stroke(); }
      g.strokeStyle = g.fillStyle = '#f4f1e6'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const n = max / step * div;
      for (let i = 0; i <= n; i++) {
        const a = a0 + (a1 - a0) * i / n, M = i % div === 0; g.lineWidth = M ? 5 : 2.4;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * (r - (M ? 19 : 11)), cy + Math.sin(a) * (r - (M ? 19 : 11))); g.stroke();
        if (M && r > 70) { g.font = `bold ${r * 0.155}px Arial`; g.fillText(String(i / div * step), cx + Math.cos(a) * (r - 38), cy + Math.sin(a) * (r - 38)); }
      }
      g.font = `${Math.max(13, r * 0.11)}px Arial`; g.fillText(label, cx, cy + r * 0.45);
    };
    const A0 = PI * 0.78, A1 = PI * 2.22;
    dial(345, 192, 158, o.kmh, o.step, 'km/h', A0, A1);
    dial(700, 192, 158, o.rpm, 1, '1/min x1000', A0, A1, o.red, o.rpm > 8 ? 2 : 5);
    dial(110, 192, 62, 4, 1, 'BENZIN', PI * 1.1, PI * 1.9, 0, 1);
    dial(928, 192, 62, 4, 1, '°C', PI * 1.1, PI * 1.9, 3.4, 1);
  });
}

function badgeTexture(id) {
  // emblemă rotundă generică în patru sferturi, fără marcă înregistrată
  if (id === 'r34') return canvasTex(128, 128, (g) => { g.fillStyle = '#0b0b0d'; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill(); g.font = 'italic bold 40px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#d9dcdf'; g.fillText('GT', 46, 66); g.fillStyle = '#d0201a'; g.fillText('R', 92, 66); });
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#0b0b0d'; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill();
    g.strokeStyle = '#c9ccd0'; g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 61, 0, 7); g.stroke();
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f3f5f7' : '#2f7fc4'; g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 38, i * PI / 2, (i + 1) * PI / 2); g.fill(); }
    g.beginPath(); g.arc(64, 64, 38, 0, 7); g.stroke();
  });
}

function plateTexture(no) {
  return canvasTex(512, 112, (g, W, H) => {
    g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, W, H); g.strokeStyle = '#111'; g.lineWidth = 7; g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#123a94'; g.fillRect(9, 9, 48, H - 18); g.fillStyle = '#fff'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText('RO', 33, 92);
    g.fillStyle = '#111'; g.font = 'bold 82px Arial'; g.textBaseline = 'middle'; g.fillText(no, 285, 60);
  });
}

export function weaveTexture(a, b, n = 64) {
  const t = canvasTex(n, n, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 4) for (let x = 0; x < n; x += 4) { g.fillStyle = (x + y) % 8 ? b : a; g.globalAlpha = 0.35 + Math.random() * 0.5; g.fillRect(x, y, 3, 3); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); return t;
}

/** Urmele drumului pe caroserie: praf sau sare jos, zăpadă pe fețele orizontale, umbrire dedesubt, vopsea ușor neuniformă. */
const WEATHER = { snow: { value: 0 }, salt: { value: new THREE.Color(0.1, 0.085, 0.07) }, dirt: { value: 0.35 } };
function weather(m, { snow = 0, coat = false, arch = 1.285 } = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { wSnow: WEATHER.snow, wSalt: WEATHER.salt, wDirt: WEATHER.dirt, tNoise: NOISE });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wB, wW, wN; varying float wF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwF=uv.x<-5. ? uv.y : 0.; wB=position; wW=(modelMatrix*vec4(position,1.)).xyz; wN=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      #define ARCH ${arch.toFixed(3)}
      varying vec3 wB, wW, wN; varying float wF; uniform float wSnow, wDirt; uniform vec3 wSalt; float wK, wS;
      ${NOISE_GLSL} float wn(vec3 p){ return vn(p.xy+p.z*vec2(.83,.61)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float n1=wn(wB*7.), n2=wn(wB*31.), n3=wn(vec3(wB.x*60.,wB.y*9.,wB.z*60.)), arch=min(length(wB.zy-vec2(ARCH,.3)),length(wB.zy-vec2(-ARCH,.3)));
        wK=clamp((smoothstep(.78,.16,wW.y+(n1-.5)*.3)+smoothstep(.62,.36,arch)*.45)*(.45+n2*.45+n3*.35)*wDirt,0.,.9); diffuseColor.rgb=mix(diffuseColor.rgb,wSalt,wK);
        float up=wN.y; wS=wSnow*${snow.toFixed(2)}*smoothstep(.72,.95,up)*smoothstep(.4,.6,n1*.5+n2*.3+wn(wB*vec3(3.,3.,1.6))*.42-smoothstep(.75,1.5,wB.z)*.12); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.9),wS); diffuseColor.rgb*=1.-wF*.93;${arch !== 1.285 && coat ? ' if(!gl_FrontFacing) diffuseColor.rgb=vec3(.03);' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,max(wK,wS));')
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>\n${coat ? 'clearcoatNormal=normalize(clearcoatNormal+(vec3(wn(wB*110.),wn(wB*110.+9.),wn(wB*110.+17.))-.5)*.005);' : ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${coat ? 'material.clearcoat*=(1.-max(wK*1.05,wS))*(1.-wF);' : ''}`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float ao=mix(.3,1.,smoothstep(-.95,.15,wN.y))*mix(.55,1.,smoothstep(.12,.55,wW.y))*(1.-wF*.92); reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=mix(ao,1.,.25*(1.-wF)); reflectedLight.directSpecular*=1.-wF;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect=mix(vec3(dot(clearcoatSpecularIndirect,vec3(.3,.6,.1))),clearcoatSpecularIndirect,.45);\n#endif\n}');
  };
  m.customProgramCacheKey = () => 'weather' + snow + coat + arch; return m;
}

/** Sticla reflectă mai mult la unghi mic, iar reflexia rămâne plină deși geamul e transparent. */
function glassy(m) {
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '{ float a0=diffuseColor.a, sp=clamp(dot(totalSpecular,vec3(.3,.6,.1))*1.1,0.,.92), a=max(a0,1.-(1.-a0)*(1.-sp)); outgoingLight=(totalDiffuse*a0+totalSpecular)/max(a,.02); diffuseColor.a=a; }\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'glassy'; return m;
}

/** Fasciculul farurilor: două pete, limită netă sus (fază scurtă), mai lungă spre dreapta. */
function beamTexture() {
  const t = canvasTex(256, 256, (g, W, H) => {
    const im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W * 2 - 1, v = y / H * 2 - 1, cut = -0.05 - Math.max(0, u) * 0.16; // v negativ = sus
      const top = smooth(cut - 0.05, cut + 0.035, v), sp = (a, b, sx, sy) => Math.exp(-(((u - a) / sx) ** 2) - ((v - b) / sy) ** 2);
      let q = (sp(-0.16, -0.01, 0.24, 0.07) + sp(0.17, -0.04, 0.27, 0.08)) * 0.95 + sp(0, 0.12, 0.62, 0.2) * 0.17; q *= 0.9 + 0.1 * Math.sin(u * 70 + Math.sin(v * 21) * 2);
      const r = Math.hypot(u, v), c = Math.round(255 * Math.min(1, (q * top + 0.018) * (1 - smooth(0.75, 0.98, r)))), i = (y * W + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = c; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }, false); return t;
}

/** Stropi și fulgi topiți pe parbriz. */
function dropsTexture() {
  return canvasTex(1024, 512, (g, W, H) => {
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * W, y = Math.random() * H, r = 0.6 + Math.random() ** 3 * 3.2, q = g.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x, y, r);
      q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(0.5, 'rgba(170,185,200,.35)'); q.addColorStop(1, 'rgba(120,130,140,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  });
}

/** Iluminarea consolei: butoane, radio, reglajele de căldură. */
function consoleTexture() {
  return canvasTex(512, 576, (g, W) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, 576); const am = '#ffb070', rd = '#ff4a26'; g.textAlign = 'center'; g.font = 'bold 20px Arial';
    ['≣', '▥', '△', '❄'].forEach((t, i) => { g.fillStyle = i === 2 ? rd : am; g.font = 'bold 34px Arial'; g.fillText(t, 70 + i * 122, 46); });
    g.fillStyle = rd; g.font = 'bold 34px monospace'; g.fillText('21:46', 418, 122); g.font = 'bold 18px Arial'; g.fillStyle = '#ff6a40'; g.fillText('FM 98.4', 250, 118);
    for (let i = 0; i < 6; i++) { g.fillStyle = am; g.fillRect(58 + i * 52, 158, 22, 4); g.font = '15px Arial'; g.fillText(i + 1, 69 + i * 52, 186); } for (let i = 0; i < 4; i++) { g.fillStyle = rd; g.fillRect(392, 156 + i * 13, 50, 4); }
    [[92, 390], [256, 390], [420, 390]].forEach(([x, y], k) => { for (let i = 0; i <= 14; i++) { const a = PI * 0.8 + i / 14 * PI * 1.4; g.strokeStyle = i > 9 && k === 0 ? rd : '#e9e2d6'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + Math.cos(a) * 58, y + Math.sin(a) * 58); g.lineTo(x + Math.cos(a) * 68, y + Math.sin(a) * 68); g.stroke(); } g.fillStyle = am; g.font = 'bold 19px Arial'; g.fillText(['☼', '✣', '≋'][k], x, y + 94); });
  });
}

/* ---------- materiale ---------- */
function materials(T, spec) {
  for (const k of CARS.m3.tex) T[k] ??= null;
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const m = {
    paint: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, specularIntensity: 0.3, clearcoat: 1, clearcoatRoughness: 0.02, aoMap: T.paint_ao, side: THREE.DoubleSide }),
    plastic: S({ color: 0x101113, roughness: 0.62 }),
    rubber: S({ color: 0x090909, roughness: 0.8 }),
    chrome: S({ color: 0xd9dcdf, roughness: 0.12, metalness: 1 }),
    dark: S({ color: 0x050506, roughness: 0.95 }),
    steel: S({ color: 0x74777b, roughness: 0.42, metalness: 0.9 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0f1a18, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.3, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false }),
    // piese din model
    trim: S({ color: 0x0b0c0d, roughness: 0.42, side: THREE.DoubleSide }), blackout: S({ color: 0x030303, roughness: 1, side: THREE.DoubleSide }),
    emblem: S({ map: T.emblems, roughness: 0.28, metalness: 0.35 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.06, normalMap: T.lens_n, transparent: true, opacity: 0.2, envMapIntensity: 1.3, depthWrite: false }),
    lamp: S({ color: 0xc9ccd0, roughness: 0.2, metalness: 1, emissiveMap: T.lamp, emissive: 0xfff1d0, emissiveIntensity: 0, side: THREE.DoubleSide }), lampHi: S({ color: 0xc9ccd0, roughness: 0.2, metalness: 1, side: THREE.DoubleSide }),
    tail: new THREE.MeshPhysicalMaterial({ map: T.lens, normalMap: T.lens_n, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, emissiveMap: T.tail_e, emissive: 0xffffff, emissiveIntensity: 0 }),
    amber: new THREE.MeshPhysicalMaterial({ map: T.lens, color: new THREE.Color(1.7, 2.6, 1), normalMap: T.lens_n, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.2, clearcoat: 1 }),
    rim: S({ map: T.rim, color: new THREE.Color(1.7, 1.73, 1.78), normalMap: T.rim_n, roughnessMap: T.rim_orm, metalnessMap: T.rim_orm, metalness: 1 }), rubberT: S({ map: T.tire, color: 0xd0d0d0, normalMap: T.tire_n, roughness: 0.9 }),
    brake: S({ map: T.brake, normalMap: T.brake_n, roughness: 0.35, metalness: 0.9 }), caliper: S({ map: T.caliper, roughness: 0.4 }),
    plate: S({ map: plateTexture(spec.plate), roughness: 0.5 }),
    badge: S({ map: badgeTexture(spec.id), roughness: 0.25, transparent: true }),
    mirror: S({ color: 0xcfd6dc, roughness: 0.02, metalness: 1 }),
    vinyl: S({ color: 0x17181a, roughness: 0.78 }),
    vinyl2: S({ color: 0x232426, roughness: 0.85 }),
    fabric: S({ map: weaveTexture('#1b1c1f', '#34363b'), roughness: 0.96 }),
    carpet: S({ color: 0x131315, roughness: 1 }),
    headliner: S({ color: 0x8b887f, roughness: 1 }),
    cage: S({ color: 0xd8d9d6, roughness: 0.4 }),
    leather: S({ color: 0x0d0d0e, roughness: 0.5 }),
    red: S({ color: 0x9b0f0f, roughness: 0.6 }),
    gauge: S({ map: gaugeTexture(spec.dial), roughness: 0.6, emissive: 0xffc68a, emissiveIntensity: 0.1 }),
    needle: S({ color: 0xff3a10, emissive: 0xff2a00, emissiveIntensity: 0.7, roughness: 0.5 }),
    disc: S({ color: 0x8b8d90, roughness: 0.35, metalness: 0.95 }),
  };
  m.gauge.emissiveMap = m.gauge.map;
  if (spec.id === 'r34') {
    // stopurile rotunde, farurile limpezi, jantele argintii și etrierii aurii ai lui R34
    Object.assign(m, {
      tail: new THREE.MeshPhysicalMaterial({ map: T.tail, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, emissiveMap: T.tail, emissive: 0xffffff, emissiveIntensity: 0, side: THREE.DoubleSide }),
      amber: new THREE.MeshPhysicalMaterial({ map: T.lens, normalMap: T.lens_n, roughness: 0.2, clearcoat: 1, side: THREE.DoubleSide }), mesh: S({ map: T.mesh, alphaTest: 0.5, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide }),
      emblem: S({ map: T.emblems, roughness: 0.25, metalness: 0.6 }), rim: S({ color: 0xa4a8ad, roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide }), rubberT: S({ map: T.tire, color: 0x6a6a6a, roughness: 0.9 }),
      brake: S({ color: 0x3a3c3f, roughness: 0.5, metalness: 0.8, side: THREE.DoubleSide }), rimback: S({ color: 0x17181a, roughness: 0.7, metalness: 0.5, side: THREE.DoubleSide }), caliper: S({ color: 0xb8892c, roughness: 0.4, metalness: 0.5 }),
    });
    r34Materials(m);
    m.lamp.emissiveMap = null; m.chrome.side = THREE.DoubleSide;
  } else if (spec.look) streetMaterials(m, T, spec);
  const { arch } = spec; weather(m.paint, { snow: 1, coat: true, arch }); weather(m.trim, { snow: 0.7, arch }); weather(m.rubberT); weather(m.rim); weather(m.chrome); glassy(m.glass); glassy(m.lens);
  return m;
}

export const box = (w, h, d, r = 0.01, s = 2) => s === 1 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const cyl = (r, h, n = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);

/* ---------- caroserie ---------- */
/** Piesele dintr-un fișier compact, pe grupuri. `weave`: habitaclul n-are coordonate de textură, așa că țesătura se așază după poziție. */
function unpack(bin, weave = false) {
  const n = new DataView(bin).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))), parts = {};
  for (const p of head.parts) {
    let o = 4 + n + p.at; const g = new THREE.BufferGeometry();
    const take = (A, k, div) => { const raw = new A(bin, o, p.v * 4), f = new Float32Array(p.v * 3); o += raw.byteLength; for (let i = 0; i < p.v; i++) for (let j = 0; j < 3; j++) f[i * 3 + j] = raw[i * 4 + j] / div; g.setAttribute(k, new THREE.BufferAttribute(f, 3)); };
    take(Int16Array, 'position', head.scale); take(p.fine ? Int16Array : Int8Array, 'normal', p.fine ? 32767 : 127);
    if (p.uv) {
      const raw = new Uint16Array(bin, o, p.v * 2); o += p.v * 4;
      g.setAttribute('uv', p.uvs ? new THREE.BufferAttribute(Float32Array.from(raw, (v, i) => v / 65535 * p.uvs[i % 2] + p.uvo[i % 2]), 2) : new THREE.BufferAttribute(raw, 2, true));
    }
    if (weave) { const P = g.attributes.position, N = g.attributes.normal, f = new Float32Array(p.v * 2); for (let i = 0; i < p.v; i++) { const x = Math.abs(N.getX(i)), y = Math.abs(N.getY(i)), z = Math.abs(N.getZ(i)); f[i * 2] = 2 * (x > y && x > z ? P.getZ(i) : P.getX(i)); f[i * 2 + 1] = 2 * (y > x && y > z ? P.getZ(i) : P.getY(i)); } g.setAttribute('uv', new THREE.BufferAttribute(f, 2)); }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, o, p.i), 1)); (parts[p.g] ||= []).push([p.m, g]);
  }
  return parts;
}
/** Descarcă modelul compact: poziții și normale întregi, desfăcute o dată în numere reale. */
export async function loadCar(aniso, id = 'm3') {
  const spec = CARS[id], url = (f) => new URL(`../assets/${spec.dir}/` + f, import.meta.url).href, L = new THREE.TextureLoader(), T = {};
  const tex = async (n) => { const t = await L.loadAsync(url(n + '.webp')); if (!/_(n|orm|ao)$/.test(n)) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; T[n] = t; };
  const get = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); }), cab = CABINS[id];
  const [bin, inner] = await Promise.all([get(url('car.bin')), cab && get(new URL(`../assets/${cab.file}/cabin.bin`, import.meta.url).href), ...spec.tex.map(tex)]), parts = unpack(bin);
  if (inner) {
    Object.assign(parts, unpack(inner, true));
    for (const [, g] of parts.body) for (const [lo, hi] of cab.clear || []) { // resturi din habitaclul modelului, lipite de caroserie
      const P = g.attributes.position, x = g.index.array, ok = [], K = ['getX', 'getY', 'getZ'], q = (v) => K.every((f, k) => P[f](v) > lo[k] && P[f](v) < hi[k]);
      for (let i = 0; i < x.length; i += 3) if (!(q(x[i]) && q(x[i + 1]) && q(x[i + 2]))) ok.push(x[i], x[i + 1], x[i + 2]); if (ok.length < x.length) g.setIndex(new THREE.BufferAttribute(Uint16Array.from(ok), 1));
    }
  }
  if (T.mesh) T.mesh.wrapS = T.mesh.wrapT = THREE.RepeatWrapping;
  return { parts, T, spec };
}
const PART_MAT = { plastic: 'trim', grille: 'mesh', emblems: 'emblem', windows: 'glass', side_mirror: 'mirror', lamphi: 'lampHi', tire: 'rubberT' };
function addParts(M, list, target = new THREE.Group(), flip = false) {
  for (const [k, g] of list) { const m = new THREE.Mesh(flip ? mirrorIndexed(g) : g, M[PART_MAT[k] || k]); m.name = k; m.castShadow = !m.material.transparent; m.receiveShadow = true; target.add(m); }
  return target;
}
function mirrorIndexed(g) {
  const o = g.clone(); for (const k of ['position', 'normal']) { const a = o.attributes[k]; for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
  const x = o.index.array; for (let i = 0; i < x.length; i += 3) { const t = x[i + 1]; x[i + 1] = x[i + 2]; x[i + 2] = t; } return o;
}
/** Interiorul e desenat pentru un habitaclu mai lat; îl strângem spre geamuri doar pe margini. */
function squeeze(k, spec, sill = 1) {
  const slim = curve(spec.slim), { y: dy, z: dz } = spec.cabin;
  for (const list of Object.values(k.parts)) for (const g of list) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i); if (sill < 1 && y > 0.6) p.setY(i, y = 0.6 + (y - 0.6) * sill); x *= lerp(1, slim(y), smooth(0.42, 0.62, Math.abs(x))); p.setX(i, x); if (y > 0.84) p.setZ(i, Math.min(p.getZ(i), spec.ws.z(y + dy, x) - dz - 0.05 - 0.07 * x * x)); } }
  return k;
}

/* ---------- ușă (partea stângă) ---------- */
function door(M, spec, k = new Kit(M)) {
  const [a, b] = spec.door;
  // fața interioară
  k.add('vinyl', panel([[a - 0.02, 0.3], [a - 0.02, 0.93], [b + 0.02, 0.93], [b + 0.02, 0.3]], (z, y) => V(0.735 - 0.02 * smooth(0.8, 0.95, y), y, z), { flip: false, edge: 0.2, flange: -0.05 }));
  k.add('fabric', box(0.02, 0.22, 0.85, 0.01), { at: [0.715, 0.72, 0.03] });
  k.add('vinyl2', box(0.075, 0.06, 0.42, 0.025, 3), { at: [0.695, 0.66, -0.05] });
  k.add('vinyl2', box(0.05, 0.12, 0.6, 0.02), { at: [0.7, 0.4, 0.15] });
  k.add('chrome', box(0.014, 0.025, 0.09, 0.006), { at: [0.7, 0.76, 0.3] });
  k.add('plastic', cyl(0.07, 0.012, 24), { at: [0.707, 0.47, 0.43], rot: [0, 0, PI / 2] });
  k.add('plastic', cyl(0.012, 0.05, 10), { at: [0.69, 0.6, 0.12], rot: [0, 0, PI / 2] });
  return k;
}

/* ---------- interior ---------- */
function seat(k, x, z) {
  const at = (p) => ({ at: [x + p[0], p[1], z + p[2]], rot: p[3] || [0, 0, 0] });
  k.add('fabric', box(0.36, 0.12, 0.47, 0.05, 4), at([0, 0.37, 0.04, [-0.12, 0, 0]]));
  for (const s of [1, -1]) {
    k.add('vinyl2', box(0.085, 0.16, 0.46, 0.04, 4), at([s * 0.205, 0.39, 0.04, [-0.12, 0, s * 0.12]]));
    k.add('vinyl2', box(0.085, 0.5, 0.15, 0.04, 4), at([s * 0.2, 0.71, -0.265, [-0.3, s * 0.3, 0]]));
  }
  k.add('fabric', box(0.36, 0.58, 0.11, 0.05, 4), at([0, 0.7, -0.29, [-0.3, 0, 0]]));
  k.add('vinyl2', box(0.42, 0.62, 0.05, 0.025, 3), at([0, 0.69, -0.335, [-0.3, 0, 0]]));
  k.add('fabric', box(0.25, 0.16, 0.09, 0.04, 4), at([0, 1.075, -0.405, [-0.2, 0, 0]]));
  k.add('steel', box(0.36, 0.05, 0.4, 0.01), at([0, 0.265, 0.02]));
  k.add('red', box(0.045, 0.5, 0.012, 0.004), at([0.09, 0.73, -0.222, [-0.3, 0, 0]])).add('red', box(0.045, 0.5, 0.012, 0.004), at([-0.09, 0.73, -0.222, [-0.3, 0, 0]]));
}

function interior(M, spec) {
  const k = new Kit(M);
  k.add('carpet', box(1.4, 0.03, 1.9, 0.01), { at: [0, 0.235, -0.1] });
  k.add('carpet', box(0.24, 0.17, 1.5, 0.06, 3), { at: [0, 0.31, -0.15] });
  k.add('carpet', box(1.4, 0.5, 0.03, 0.01), { at: [0, 0.48, 0.88], rot: [0.25, 0, 0] });
  k.add('carpet', box(0.03, 0.09, 1.6, 0.01), { at: [0.69, 0.27, 0.05], both: true });
  k.add('vinyl', box(0.05, 0.55, 0.62, 0.02), { at: [0.71, 0.65, -0.86], both: true });
  // bord: secțiune constantă, măturată pe lățime
  const prof = [[0.88, 0.62], [0.72, 0.945], [0.6, 0.952], [0.4, 0.94], [0.33, 0.915], [0.325, 0.89], [0.36, 0.78], [0.37, 0.71], [0.42, 0.62]];
  const sh = new THREE.Shape(prof.map(([z, y]) => new THREE.Vector2(-z, y)));
  const dg = new THREE.ExtrudeGeometry(sh, { depth: 1.42, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, steps: 1 }); dg.rotateY(PI / 2); dg.translate(-0.71, 0, 0);
  k.add('vinyl', dg);
  // cozorocul ceasurilor
  const hood = new THREE.Shape(roundPoly([[-0.195, 0], [0.195, 0], [0.182, 0.143], [-0.182, 0.143]], 0.03).map((p) => new THREE.Vector2(...p)));
  hood.holes.push(new THREE.Path(roundPoly([[-0.177, 0.01], [0.177, 0.01], [0.168, 0.131], [-0.168, 0.131]], 0.02).map((p) => new THREE.Vector2(...p))));
  k.add('vinyl', new THREE.ExtrudeGeometry(hood, { depth: 0.2, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 }), { at: [0.36, 0.856, 0.235], rot: [-0.05, 0, 0] });
  // consola centrală, întoarsă spre șofer
  k.add('vinyl', box(0.32, 0.36, 0.12, 0.02, 3), { at: [0.0, 0.76, 0.33], rot: [-0.16, 0.16, 0] });
  k.add('plastic', box(0.2, 0.055, 0.02, 0.006), { at: [0.012, 0.76, 0.268], rot: [-0.16, 0.16, 0] });
  k.add('steel', box(0.09, 0.014, 0.004, 0.001), { at: [0.012, 0.77, 0.2565], rot: [-0.16, 0.16, 0] });
  for (const s of [-0.08, 0.1]) k.add('steel', cyl(0.011, 0.016, 16), { at: [s, 0.758, 0.262], rot: [PI / 2 - 0.16, 0, 0.16] });
  for (let i = 0; i < 3; i++) { k.add('plastic', cyl(0.021, 0.03, 20), { at: [-0.06 + i * 0.072, 0.675, 0.252], rot: [PI / 2 - 0.16, 0, 0] }); k.add('cage', box(0.003, 0.016, 0.003, 0.001, 1), { at: [-0.06 + i * 0.072, 0.683, 0.236] }); }
  for (const s of [-0.055, 0.075]) for (let i = 0; i < 6; i++) k.add('plastic', box(0.115, 0.004, 0.015, 0.001, 1), { at: [s, 0.83 + i * 0.012, 0.264 + i * 0.002], rot: [-0.5, 0.16, 0] });
  for (const s of [0.64, -0.64]) { k.add('plastic', box(0.09, 0.055, 0.02, 0.006), { at: [s, 0.86, 0.335] }); for (let i = 0; i < 4; i++) k.add('steel', box(0.08, 0.002, 0.006, 0.0008, 1), { at: [s, 0.843 + i * 0.011, 0.322] }); }
  k.add('vinyl2', box(0.42, 0.13, 0.02, 0.01), { at: [-0.42, 0.745, 0.355], rot: [0.08, 0, 0] });
  k.add('vinyl2', box(0.17, 0.07, 0.6, 0.02), { at: [0, 0.42, 0.02] });
  k.add('leather', new THREE.CylinderGeometry(0.018, 0.062, 0.1, 16), { at: [0, 0.485, 0.1] });
  // coloană + manete
  k.add('plastic', box(0.09, 0.09, 0.24, 0.03, 3), { at: [0.36, 0.805, 0.21], rot: [spec.wheelTilt, 0, 0] });
  k.add('plastic', cyl(0.006, 0.17, 8), { at: [0.47, 0.855, 0.17], rot: [0, 0, 1.35] }).add('plastic', cyl(0.006, 0.17, 8), { at: [0.25, 0.855, 0.17], rot: [0, 0, -1.35] });
  k.add('steel', cyl(0.014, 0.01, 16), { at: [0.305, 0.8, 0.2], rot: [0, 0, 1.2] });
  // pedale
  for (const [x, w] of [[0.24, 0.05], [0.35, 0.065], [0.46, 0.065]]) { k.add('steel', box(w, x < 0.3 ? 0.17 : 0.06, 0.012, 0.004), { at: [x, x < 0.3 ? 0.36 : 0.4, 0.68], rot: [0.55, 0, 0] }); k.add('dark', box(0.014, 0.24, 0.014, 0.004), { at: [x, 0.5, 0.74], rot: [0.25, 0, 0] }); }
  seat(k, 0.36, -0.36); seat(k, -0.36, -0.36);
  // spate golit + bare de protecție
  k.add('carpet', box(1.3, 0.35, 0.05, 0.02), { at: [0, 0.5, -1.02], rot: [-0.25, 0, 0] });
  k.add('vinyl', box(1.36, 0.03, 0.5, 0.01), { at: [0, 0.915, -1.36] });
  const c = 0.019;
  k.add('cage', tube([[0.6, 0.26, -0.76], [0.61, 0.8, -0.77], [0.555, 1.2, -0.78], [0.44, 1.275, -0.78], [0, 1.285, -0.78], [-0.44, 1.275, -0.78], [-0.555, 1.2, -0.78], [-0.61, 0.8, -0.77], [-0.6, 0.26, -0.76]], c, 80, 10));
  k.add('cage', tube([[0.57, 0.3, -0.76], [0, 0.78, -0.775], [-0.52, 1.21, -0.78]], c, 20, 10)).add('cage', tube([[0.6, 0.8, -0.77], [-0.6, 0.8, -0.77]], c, 4, 10));
  k.add('cage', tube([[0.5, 1.245, -0.78], [0.5, 0.95, -1.35]], c, 6, 10), { both: true });
  // parasolare, plafonieră
  k.add('headliner', box(0.36, 0.13, 0.014, 0.006), { at: [0.33, 1.292, 0.0], rot: [1.35, 0, 0], both: true });
  return k;
}

function steeringWheel(M) {
  const k = new Kit(M), r = 0.182;
  k.add('leather', new THREE.TorusGeometry(r, 0.0155, 14, 56));
  for (const a of [-PI / 2, 0.14, PI - 0.14]) k.add('leather', box(0.04, r - 0.03, 0.013, 0.006), { at: [Math.cos(a) * r / 2, Math.sin(a) * r / 2, 0.012], rot: [-0.0, 0, a - PI / 2] });
  k.add('leather', cyl(0.055, 0.035, 28, 0.048), { at: [0, 0, 0.008], rot: [-PI / 2, 0, 0] });
  k.add('badge', new THREE.CircleGeometry(0.024, 24), { at: [0, 0, -0.011], rot: [0, PI, 0] });
  for (const [i, c] of [['red', PI / 2 - PI]]) k.add(i, cyl(0.004, 0.012, 8), { at: [Math.cos(c) * 0.09, Math.sin(c) * 0.09, 0.004], rot: [PI / 2, 0, 0] });
  k.add('red', box(0.012, 0.034, 0.034, 0.004), { at: [0, r, 0] });
  return k.build();
}

const blobTexture = () => canvasTex(128, 256, (g, W, H) => {
  const im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = Math.abs(x / (W - 1) * 2 - 1), v = Math.abs(y / (H - 1) * 2 - 1);
    im.data[(y * W + x) * 4 + 3] = 205 * (1 - smooth(0.5, 1, u)) * (1 - smooth(0.72, 1, v));
  }
  g.putImageData(im, 0, 0);
});

/* ---------- ansamblul ---------- */
/** Interiorul fiecărei mașini: habitaclu, ușă, volan, ceasuri, consola luminată și ecranul. */
const trimOf = (spec) => spec.id === 'r34' ? { interior: r34Interior, door: r34Door, wheel: r34Wheel, cluster: R34_CLUSTER, con: r34Console, screen: r34Screen }
  : spec.look ? { interior: streetInterior, door: streetDoor, wheel: streetWheel, cluster: streetCluster(spec), con: streetConsole, screen: streetScreen, knob: streetKnob } : { interior, door, wheel: steeringWheel };
export function createCar({ parts, T, spec = CARS.m3 }) {
  const M = materials(T, spec), CAR = spec, wsMap = windshield(spec), CB = parts.shell && CABINS[spec.id], X = CB ? { ...trimOf(spec), ...CB.trim(spec) } : trimOf(spec), CL = X.cluster;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  body.position.y = CAR.drop;
  const cab = new THREE.Group(); cab.position.copy(CAR.cabin); body.add(cab);
  addParts(M, parts.body.filter(([k]) => k !== 'wiper' && !(CB && !CB.skip && k === 'headliner')), body);
  const inner = new THREE.Group(); // piesele habitaclului din model, în axele caroseriei lui
  if (CB) { body.add(inner); inner.position.set(...(CB.shift || [0, 0, 0])); inner.scale.x = CB.wide || 1; addParts(M, [...parts.shell.filter(([k]) => !CB.skip?.includes(k)), ...(CB.own ? [] : parts.cabDash || [])], inner); cabinInterior(M, spec).build(inner); } else squeeze(X.interior(M, spec), spec).build(cab);
  for (const [y, z, tilt, back] of CAR.plates) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.114), M.plate); p.position.set(0, y, z); p.rotation.set(tilt, back ? PI : 0, 0); body.add(p);
  }

  for (const [y, z, tilt, r = 0.041] of CAR.badges || []) { const b = new THREE.Mesh(new THREE.CircleGeometry(r, 32), M.badge); b.position.set(0, y, z); b.rotation.set(tilt, z < 0 ? PI : 0, 0, 'YXZ'); body.add(b); }

  const mkDoor = (s) => {
    const p = new THREE.Group(), in_ = new THREE.Group(); p.position.set(s * CAR.hinge.x, 0, CAR.hinge.z);
    const d = CB ? addParts(M, (parts.cabDoor || []).filter(([k]) => !CB.skip?.includes(k)), new THREE.Group()) : squeeze(X.door(M, spec), spec, spec.look?.sill ?? 0.72).build();
    if (s < 0) for (const m of d.children) m.geometry = mirrorGeo(m.geometry);
    if (parts.door && (s > 0 || !spec.look)) addParts(M, parts.door, d, s < 0); // mașinile de stradă au decupată doar ușa șoferului
    if (CB?.shift) for (const m of d.children) if (parts.cabDoor.some(([, g]) => g === m.geometry)) m.position.set(...CB.shift), m.scale.x = CB.wide || 1;
    if (CB?.door) { const k = new Kit(M); CB.door(k); k.build(d); } 
    d.position.set(-s * CAR.hinge.x, 0, -CAR.hinge.z); in_.add(d); p.add(in_); body.add(p); return p;
  };
  const doorL = mkDoor(1), doorR = mkDoor(-1);

  const steer = new THREE.Group(); steer.position.copy(CAR.wheelPos).sub(CAR.cabin); steer.rotation.x = CAR.wheelTilt;
  const steerSpin = CB && parts.cabWheel && !CB.wheel ? addParts(M, parts.cabWheel) : X.wheel(M, spec); if (CB && parts.cabWheel && !CB.wheel) CB.badge?.(steerSpin, M); steer.add(steerSpin); cab.add(steer);

  // ceasuri cu ace care se mișcă
  const cluster = new THREE.Group(); cluster.position.set(...(CL ? CL.at : [0.36, 0.932, 0.316])); cluster.rotation.set(CL?.tilt || 0, PI, 0, 'YXZ');
  const cw = CL ? CL.w : 0.33;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(cw, CL ? CL.h : cw * 384 / 1024), M.gauge);
  cluster.add(face);
  const needles = {};
  const needle = (px, r) => {
    const n = new THREE.Group(), l = new THREE.Mesh(box(r * 1.15, 0.0022, 0.001, 0.0004, 1), M.needle); l.position.x = r * 0.42; n.add(l);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 14), M.plastic); c.rotation.x = PI / 2; n.add(c);
    n.position.set((px / 1024 - 0.5) * cw, 0, 0.004); cluster.add(n); return n;
  };
  needles.speed = needle(345, 0.045); needles.rpm = needle(700, 0.045); needles.fuel = needle(110, 0.017); needles.temp = needle(928, 0.017);
  if (CL) for (const n in needles) { const [x, y] = CL.pos(n); needles[n].position.set(x, y, 0.004); needles[n].scale.setScalar(CL.needle[n] / (n === 'speed' || n === 'rpm' ? 0.045 : 0.017)); }
  const dot = (x, y, c) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.0032, 12), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, 0.004); cluster.add(m); return m; };
  const warn = [dot(-0.011, -0.03, 0xff2211), dot(0.0, -0.03, 0xff8800), dot(0.011, -0.03, 0xff2211)];
  const lightOn = dot(0.0, 0.03, 0x22ff55);
  cab.add(cluster);

  // consola luminată, stropii de pe parbriz, reflexia roșie a bordului
  const con = X.con ? X.con(spec) : new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.3), new THREE.MeshBasicMaterial({ map: consoleTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); if (!X.con) con.position.set(0.006, 0.752, 0.236), con.rotation.set(0.16, PI + 0.16, 0); (CB ? inner : cab).add(con);
  // ștergătoarele se rotesc pe planul parbrizului; în urma lor sticla e curată, apoi se umple iar de stropi
  const g0 = wsMap(0, 0.03), wUp = wsMap(0, 0.9).sub(g0).normalize(), wN = new THREE.Vector3(-1, 0, 0).cross(wUp).normalize(); if (wN.z < 0) wN.negate();
  const piv = [0.5, -0.06].map((x) => wsMap(x / spec.ws.x[0], 0.03).addScaledVector(wN, 0.014)), wipers = piv.map((p) => {
    const f = new THREE.Group(), g = new THREE.Group(); f.position.copy(p); f.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), wUp, new THREE.Vector3(-1, 0, 0).cross(wUp)));
    const arm = new THREE.Mesh(box(0.34, 0.012, 0.007, 0.002, 1), M.plastic), bl = new THREE.Mesh(box(0.44, 0.007, 0.011, 0.002, 1), M.plastic); arm.position.set(0.17, 0.006, 0); bl.position.set(0.31, -0.004, 0); g.add(arm, bl); f.add(g); body.add(f); return g;
  });
  const wu = { ang: { value: 0 }, age: { value: 9 }, up: { value: wUp }, p0: { value: piv[0] }, p1: { value: piv[1] } }, dropsMat = new THREE.MeshBasicMaterial({ map: dropsTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide });
  dropsMat.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, { wAng: wu.ang, wAge: wu.age, wUp: wu.up, wP0: wu.p0, wP1: wu.p1 }); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 dP;').replace('#include <begin_vertex>', '#include <begin_vertex>\ndP = position;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 dP; uniform float wAng, wAge; uniform vec3 wUp, wP0, wP1;
      float wiped(vec3 c){ vec3 d=dP-c; vec2 q=vec2(-d.x,dot(d,wUp)); float r=length(q), a=atan(q.y,q.x); return step(.09,r)*step(r,.53)*step(.02,a)*step(a,1.72)*(wAge<=0.?step(a,wAng):1.); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { float h=fract(sin(dot(floor(vMapUv*vec2(150.,75.)),vec2(12.99,78.23)))*43758.5); diffuseColor.a*=mix(1.,step(h,max(wAge,0.)*.085),max(wiped(wP0),wiped(wP1))); }`);
  };
  const drops = new THREE.Mesh(panel(SQ(0.012), (u, t) => wsMap(u, t).add(V(0, -0.006, -0.004)), { edge: 0.16, flange: 0, uv: (u, t) => [u * 0.5 + 0.5, t] }), dropsMat); drops.renderOrder = 7; drops.visible = false; body.add(drops);

  // schimbător și frână de mână
  const lever = new THREE.Group(); lever.position.set(...(CB?.lever || [0, 0.46, 0.1])); if (CB) lever.position.sub(CAR.cabin);
  { const k = new Kit(M); if (X.knob) X.knob(k, spec); else k.add('steel', cyl(0.006, 0.2, 10), { at: [0, 0.1, 0] }).add('leather', new THREE.SphereGeometry(0.024, 18, 14), { at: [0, 0.205, 0], scale: [1, 1.15, 1] }); k.build(lever); }
  const hbrake = new THREE.Group(); hbrake.position.copy(CAR.brake.at);
  // manetă hidraulică de drift, înaltă, lângă volan: șoferul o vede și ajunge repede la ea
  { const k = new Kit(M); k.add('steel', cyl(0.0095, 0.34, 12), { at: [0, 0.17, 0] }).add('leather', cyl(0.0165, 0.135, 18), { at: [0, BRAKE_GRIP, 0] }).add('steel', cyl(0.0185, 0.008, 18), { at: [0, BRAKE_GRIP - 0.071, 0] }).add('red', cyl(0.0175, 0.014, 18), { at: [0, BRAKE_GRIP + 0.074, 0] }); k.build(hbrake); }
  { const k = new Kit(M), b = new THREE.Group(); k.add('steel', box(0.05, 0.05, 0.1, 0.006, 2), { at: [0, -0.005, 0.01] }).add('steel', cyl(0.013, 0.09, 14), { at: [0, 0.035, 0.05], rot: [PI / 2, 0, 0] }); k.build(b); b.position.copy(CAR.brake.at); cab.add(b); }
  hbrake.rotation.x = CAR.brake.lie; cab.add(lever, hbrake);

  // oglinda interioară
  const mirror = new THREE.Group(); mirror.position.set(0.0, 1.235, spec.look ? spec.ws.z(1.235 + CAR.cabin.y, 0) - CAR.cabin.z - 0.09 : 0.13); mirror.rotation.y = 0.24; if (CB?.mirror) mirror.position.set(...CB.mirror).sub(CAR.cabin);
  mirror.add(new THREE.Mesh(box(0.235, 0.066, 0.025, 0.012, 3), M.plastic));
  const mirrorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.218, 0.052), M.mirror); mirrorFace.rotation.y = PI; mirrorFace.position.z = -0.0132; mirror.add(mirrorFace); cab.add(mirror);

  // roți
  const wheels = [], calG = parts.caliper || [['caliper', caliper().translate(CAR.disc || 0, 0, 0)]], calL = addParts(M, calG), calR = addParts(M, calG, new THREE.Group(), true);
  for (const [x, z, front] of [[CAR.trackF / 2, CAR.zF, 1], [-CAR.trackF / 2, CAR.zF, 1], [CAR.trackR / 2, CAR.zR, 0], [-CAR.trackR / 2, CAR.zR, 0]]) {
    const hub = new THREE.Group(), spin = addParts(M, calG === parts.caliper ? parts.wheel : [...parts.wheel, ...brakes().map(([k, g]) => [k, k === 'rimback' ? g : g.translate(CAR.disc || 0, 0, 0)])]); hub.position.set(x, CAR.wheelR, z);
    const flipG = new THREE.Group(); if (x < 0) flipG.rotation.y = PI; flipG.add(spin); hub.add(flipG);
hub.add((x < 0 ? calR : calL).clone());
    root.add(hub); wheels.push({ hub, spin, dir: x < 0 ? -1 : 1, front: !!front, base: hub.position.clone() });
  }

  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 4.65), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  blob.rotation.x = -PI / 2; blob.position.y = 0.012; blob.renderOrder = 1; root.add(blob);

  // lumini reale (doar farurile proiectează lumină)
  const head = new THREE.SpotLight(0xfff0d6, 0, 60, 0.55, 0.7, 1.4); head.position.set(0, CAR.lamp.y, CAR.beam); head.target.position.set(0, 0.1, 14); body.add(head, head.target);

  // o singură lumină roșie: din habitaclu e bordul, din afară sunt stopurile
  const red = new THREE.PointLight(0xff1a08, 0, 9, 2); body.add(red);
  // orbirea farurilor privite din față, doar noaptea
  const flareT = canvasTex(256, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); const q = g.createRadialGradient(128, 128, 0, 128, 128, 128); [[0, '#fff'], [0.05, '#d8d2c4'], [0.14, '#4a4538'], [0.4, '#12100c'], [1, '#000']].forEach(([a, c]) => q.addColorStop(a, c)); g.fillStyle = q; g.fillRect(0, 0, 256, 256); });
  const flares = [CAR.lamp.x, -CAR.lamp.x].map((x) => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })); f.position.set(x, CAR.lamp.y - 0.02, CAR.lamp.z); f.scale.setScalar(1.9); f.visible = false; body.add(f); return f; });
  const car = { id: spec.id, spec, root, flares, drops, con, body, M, doorL, doorR, steerSpin, steer, needles, warn, lightOn, lever, hbrake, wheels, mirrorFace, head, lights: false };
  car.setPaint = (id) => { const p = spec.paints[id] || Object.values(spec.paints)[0]; M.paint.color.setHex(p.color); M.paint.metalness = p.metal; M.paint.roughness = p.metal ? 0.36 : 0.45; };
  /** t = secunde în ciclul ștergătoarelor (o cursă dus-întors ține 1,3 s, apoi pauză). */
  car.setWipers = (t) => { const k = t < 1.3 ? 0.5 - 0.5 * Math.cos(t / 1.3 * PI * 2) : 0, a = 0.05 + k * 1.66; for (const w of wipers) w.rotation.z = a; wu.ang.value = a; wu.age.value = t < 0.65 ? 0 : t - 0.65; };
  car.setWipers(9);
  /** Noaptea: faruri cu fascicul și umbre, bord roșu-portocaliu ca la mașinile BMW vechi. */
  car.setNight = (shadow) => {
    car.night = true; root.traverse((o) => { if (o.isMesh) o.castShadow = false; }); // noaptea singura umbră e a farurilor, iar mașina e în spatele lor
    WEATHER.snow.value = 1; WEATHER.salt.value.setRGB(0.3, 0.3, 0.31); WEATHER.dirt.value = 0.75; M.gauge.color.setHex(0x1a1a1a); M.gauge.emissive.setHex(0xff5a30); M.needle.emissiveIntensity = 2.6; drops.visible = true;
    head.angle = 0.72; head.penumbra = 0.3; head.distance = 130; head.decay = 1.15; head.color.setHex(0xffe9c8); head.target.position.set(0, 0.0, 14); head.castShadow = true; head.map = beamTexture(); head.shadow.mapSize.set(shadow, shadow); head.shadow.camera.near = 0.6; head.shadow.bias = -0.0015; head.shadow.normalBias = 0.02;
  };
  car.setLights = (on, brake, ign, inside) => {
    const nt = car.night; con.visible = (nt || !!X.con) && ign; red.position.set(inside ? 0.36 : 0, inside ? 1 + CAR.cabin.y : 0.7, inside ? -0.02 : -2.6); red.intensity = !nt ? 0 : inside ? (ign ? 0.007 : 0) : (on ? 0.7 : 0) + (brake ? 4 : 0); drops.material.color.setScalar(nt ? (on ? 0.95 : 0.25) : 1);
    car.lights = on; M.lamp.emissiveIntensity = on ? 3.2 : 0; M.tail.emissiveIntensity = (on ? 0.55 : 0) + (brake ? 2.4 : 0);
    M.gauge.emissiveIntensity = nt ? (ign ? 2.6 : 0) : on ? 0.85 : ign ? 0.22 : 0.06; head.intensity = on ? (nt ? 780 : 90) : 0; lightOn.visible = on;
  };
  // ecranul multifuncțional de pe bordul lui R34
  const mfd = X.screen ? X.screen(cab, spec) : null;
  const dialA = (t) => -(PI * 0.78 + PI * 1.44 * Math.min(1.02, Math.max(0, t)));
  const smallA = (t) => -(PI * 1.1 + PI * 0.8 * t);
  car.setGauges = (kmh, rpm, ign, run, boost = 0, load = 0) => {
    needles.speed.rotation.z = dialA(kmh / CAR.dial.kmh); needles.rpm.rotation.z = dialA(rpm / 1000 / CAR.dial.rpm); if (mfd) mfd(ign, boost, rpm, load);
    needles.fuel.rotation.z = smallA(ign ? 0.72 : 0); needles.temp.rotation.z = smallA(ign ? 0.48 : 0);
    warn.forEach((w) => { w.visible = ign && !run; });
  };
  car.setGauges(0, 0, false, false); car.setLights(false, false, false); car.setPaint();
  return car;
}

/** Discul de frână și interiorul jantei, pentru modelele care nu le au. */
function brakes() {
  const turn = (g) => g.rotateZ(PI / 2);
  return [['disc', turn(cyl(0.172, 0.024, 48)).translate(0.035, 0, 0)], ['brake', turn(cyl(0.085, 0.05, 32)).translate(0.045, 0, 0)], ['rimback', turn(new THREE.CylinderGeometry(0.243, 0.243, 0.25, 48, 1, true)).translate(-0.03, 0, 0)]];
}
/** Etrier simplu: un sector de inel peste disc. */
function caliper() {
  const s = new THREE.Shape(); s.absarc(0, 0, 0.2, -0.5, 0.5, false); s.absarc(0, 0, 0.12, 0.45, -0.45, true); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14 }); g.rotateY(-PI / 2); g.translate(0.07, 0, 0); g.rotateX(0.25); return mergeVertices(g);
}

function mirrorGeo(g) {
  const o = g.clone(), p = o.attributes.position, n = o.attributes.normal;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
  for (const a of [p, n, o.attributes.uv]) for (let i = 0; i < a.count; i += 3) for (let c = 0; c < a.itemSize; c++) {
    const A = (i + 1) * a.itemSize + c, B = (i + 2) * a.itemSize + c, t = a.array[A]; a.array[A] = a.array[B]; a.array[B] = t;
  }
  return o;
}
