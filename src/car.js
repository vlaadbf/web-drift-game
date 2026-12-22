// BMW E30 325i coupé, construit integral din cod.
// Axe locale: +X = stânga (partea șoferului), +Y = sus, +Z = înainte. Originea e la jumătatea ampatamentului, la sol.
import * as THREE from 'three';
import { NOISE, NOISE_GLSL } from './textures.js';
import { RoundedBoxGeometry } from '../vendor/jsm/geometries/RoundedBoxGeometry.js';
import { arc, curve, Kit, lerp, mirrorX, panel, roundPoly, smooth, sweepPlan, trim, tube } from './geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PI = Math.PI;

export const CAR = {
  wheelbase: 2.57, zF: 1.285, zR: -1.285, trackF: 1.43, trackR: 1.44, wheelR: 0.3, drop: -0.022,
  seat: V(0.36, 0.47, -0.36), eye: V(0.36, 1.115, -0.3), wheelPos: V(0.36, 0.86, 0.1), wheelTilt: 0.42,
  doorStand: V(1.45, 0, -0.1), hinge: V(0.79, 0, 0.64),
};

/* ---------- suprafețele caroseriei ---------- */
const halfW = curve([[-2.2, 0.738], [-2.16, 0.753], [-2.05, 0.774], [-1.7, 0.803], [-1.1, 0.82], [0, 0.8225], [1.1, 0.818], [1.6, 0.8], [1.88, 0.778], [1.95, 0.763], [1.985, 0.747], [2.02, 0.71]]);
const inset = curve([[0.15, 0.05], [0.28, 0.022], [0.42, 0.006], [0.55, 0.0], [0.655, 0.002], [0.69, 0.009], [0.715, 0.001], [0.74, 0.004], [0.84, 0.016], [0.96, 0.036]]);
const belt = curve([[-2.2, 0.905], [-1.9, 0.925], [-1.5, 0.94], [-0.6, 0.932], [0.3, 0.922], [0.75, 0.912], [1.3, 0.872], [1.8, 0.822], [2.02, 0.79]]);
const crownH = curve([[-2.2, 0.022], [-1.5, 0.03], [0.75, 0.05], [1.5, 0.046], [2.02, 0.03]]);
const R = 0.042;
const ARCH_R = 0.335, ARCH_Y = 0.3;

function sideX(z, y) {
  const plain = Math.max(smooth(1.72, 1.94, z), smooth(-1.95, -2.15, z)); // muchia laterală se stinge spre colțuri
  let x = halfW(z) - lerp(inset(y), 0.004 + 0.03 * smooth(0.6, 1.0, y), plain);
  for (const c of [1.285, -1.285]) {
    const d = Math.hypot(z - c, y - ARCH_Y);
    x += 0.014 * (1 - smooth(ARCH_R + 0.004, ARCH_R + 0.13, d));
  }
  return x;
}
function topY(x, z) {
  const e = 0.72, k = Math.min(1.1, Math.abs(x) / e);
  let y = belt(z) + crownH(z) * (1 - k ** 2.4);
  if (z > 0.6) {
    // cutele capotei, care coboară spre „rinichi”
    const c = lerp(0.2, 0.3, smooth(2.0, 0.8, z));
    y += 0.007 * (1 - smooth(c, c + 0.035, Math.abs(x)));
    const n = Math.max(0, z - 1.93); y -= 2.6 * n * n;
  }
  return y;
}
// desfășurata lateralei: v = înălțime, apoi rotunjirea umărului, apoi platbanda de sus
function side(z, v) {
  const b = belt(z), y1 = b - R;
  if (v <= y1) return V(sideX(z, v), v, z);
  const s = v - y1, L = R * PI / 2, a = Math.min(1, s / L) * PI / 2, X0 = sideX(z, y1);
  let x = X0 - R * (1 - Math.cos(a)), y = y1 + R * Math.sin(a);
  if (s > L) { x -= s - L; y += (topY(x, z) - topY(X0 - R, z)); }
  return V(x, y, z);
}
const vTop = (z, xIn) => belt(z) - R + R * PI / 2 + Math.max(0, sideX(z, belt(z) - R) - R - xIn);
const hoodX = curve([[0.7, 0.7], [1.6, 0.685], [2.02, 0.655]]);
const trunkX = () => 0.665;

const zR = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => { const z = lerp(a, b, i / n); return [z, f(z)]; });

/* ---------- cabina de sticlă ---------- */
const railY = curve([[-1.1, 1.29], [-0.9, 1.318], [-0.4, 1.334], [0.0, 1.322], [0.14, 1.298]]);
const ghX = (y, z) => {
  const t = (y - 0.92) / 0.41;
  return lerp(0.747, 0.592, t) + 0.016 * Math.sin(PI * Math.min(1, Math.max(0, t))) - 0.03 * smooth(-1.0, -1.6, z) - 0.022 * smooth(0.2, 0.8, z);
};
const gh = (z, y) => V(ghX(y, z), y, z);
const roofY = (x, z) => railY(z) + 0.05 * (1 - Math.min(1, Math.abs(x) / 0.6) ** 2.6);
const wsBase = (x) => V(x, topY(x, 0.72) + 0.004, 0.8 - 0.1 * (x / 0.72) ** 2);
const wsTop = (x) => { const z = 0.14 - 0.05 * (x / 0.58) ** 2; return V(x, roofY(x, z), z); };
const rwBase = (x) => V(x, topY(x, -1.55) + 0.004, -1.6 + 0.09 * (x / 0.68) ** 2);
const rwTop = (x) => { const z = -1.06 + 0.05 * (x / 0.58) ** 2; return V(x, roofY(x, z), z); };
const glassMap = (B, T, wb, wt, bow) => (u, t) => {
  const b = B(u * wb), q = T(u * wt), p = b.lerp(q, t);
  p.y += bow * Math.sin(PI * Math.min(1, Math.max(0, t))); return p;
};
const wsMap = glassMap(wsBase, wsTop, 0.712, 0.572, 0.02);
const rwMap = glassMap(rwBase, rwTop, 0.685, 0.572, 0.022);

const SQ = (r = 0.02) => roundPoly([[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => [a * (1 - r), lerp(r, 1 - r, b)]), 0.09, 6);

/* ---------- texturi desenate ---------- */
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function gaugeTexture() {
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
    dial(345, 192, 158, 240, 20, 'km/h', A0, A1);
    dial(700, 192, 158, 7, 1, '1/min x1000', A0, A1, 6.4, 5);
    dial(110, 192, 62, 4, 1, 'BENZIN', PI * 1.1, PI * 1.9, 0, 1);
    dial(928, 192, 62, 4, 1, '°C', PI * 1.1, PI * 1.9, 3.4, 1);
  });
}

function badgeTexture() {
  // emblemă rotundă generică în patru sferturi, fără marcă înregistrată
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#0b0b0d'; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill();
    g.strokeStyle = '#c9ccd0'; g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 61, 0, 7); g.stroke();
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f3f5f7' : '#2f7fc4'; g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 38, i * PI / 2, (i + 1) * PI / 2); g.fill(); }
    g.beginPath(); g.arc(64, 64, 38, 0, 7); g.stroke();
  });
}

function plateTexture() {
  return canvasTex(512, 112, (g, W, H) => {
    g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, W, H); g.strokeStyle = '#111'; g.lineWidth = 7; g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#123a94'; g.fillRect(9, 9, 48, H - 18); g.fillStyle = '#fff'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText('RO', 33, 92);
    g.fillStyle = '#111'; g.font = 'bold 82px Arial'; g.textBaseline = 'middle'; g.fillText('B 30 DRF', 285, 60);
  });
}

function weaveTexture(a, b, n = 64) {
  const t = canvasTex(n, n, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 4) for (let x = 0; x < n; x += 4) { g.fillStyle = (x + y) % 8 ? b : a; g.globalAlpha = 0.35 + Math.random() * 0.5; g.fillRect(x, y, 3, 3); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); return t;
}

function tailTexture() {
  return canvasTex(256, 160, (g, W, H) => {
    g.fillStyle = '#8e0b0b'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#d9700f'; g.fillRect(0, 0, W, 48);
    g.fillStyle = '#d8d8d4'; g.fillRect(150, 52, 106, 48);
    g.globalAlpha = 0.22; for (let i = 0; i < W; i += 6) { g.fillStyle = i % 12 ? '#fff' : '#000'; g.fillRect(i, 0, 2, H); }
    g.globalAlpha = 1; g.fillStyle = '#160505'; g.fillRect(0, 47, W, 4); g.fillRect(0, 100, W, 4); g.fillRect(147, 47, 4, 56);
  });
}

/** Lumina stopurilor: un bec în fiecare cameră, cu prisme mici în dispersor. */
function tailGlow() {
  return canvasTex(256, 160, (g, W, H) => {
    g.fillStyle = '#1c0402'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    for (const [x, y, r, c] of [[70, 76, 92, '#ff2a12'], [70, 134, 80, '#d81c0c'], [200, 134, 80, '#c0160a']]) { const q = g.createRadialGradient(x, y, 2, x, y, r); q.addColorStop(0, c); q.addColorStop(0.35, '#8a1208'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 50, W, H - 50); }
    g.globalCompositeOperation = 'multiply'; for (let y = 50; y < H; y += 5) for (let x = 0; x < W; x += 5) { g.fillStyle = (x + y) % 10 ? '#b8b8b8' : '#fff'; g.fillRect(x, y, 5, 5); } g.fillStyle = '#000'; g.fillRect(150, 52, 106, 48);
  });
}

/** Inscripțiile și nervurile de pe flancul anvelopei. */
function sidewallTexture() {
  return canvasTex(1024, 1024, (g, W) => {
    g.clearRect(0, 0, W, W); g.translate(W / 2, W / 2); g.strokeStyle = 'rgba(70,70,72,.8)'; for (const [r, w] of [[372, 3], [380, 2], [486, 4], [500, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    g.lineWidth = 1.5; for (let i = 0; i < 240; i++) { const a = i / 240 * PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * 462, Math.sin(a) * 462); g.lineTo(Math.cos(a) * 480, Math.sin(a) * 480); g.stroke(); }
    g.fillStyle = 'rgba(96,96,98,.95)'; g.textAlign = 'center'; const ring = (t, a0, size) => { g.font = `bold ${size}px Arial`; let a = a0; for (const c of t) { const w = g.measureText(c).width; a += w / 2 / 420; g.save(); g.rotate(a); g.translate(0, -404); g.fillText(c, 0, 0); g.restore(); a += (w / 2 + 3) / 420; } };
    ring('ANVELOPA SPORT', -0.75, 52); ring('ANVELOPA SPORT', PI - 0.75, 52); ring('195/50 R15 82V', 1.12, 30); ring('TUBELESS RADIAL', 1.12 + PI, 30);
  });
}

/** Far cu volum: raza de privire intră prin dispersorul striat și se oprește pe reflectorul parabolic, cu becul în centru. */
function deepLamp(m) {
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 lX, lY, lZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nlX=normalMatrix*vec3(1.,0.,0.); lY=normalMatrix*vec3(0.,1.,0.); lZ=normalMatrix*vec3(0.,0.,1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 lX, lY, lZ; vec2 lP; float lR;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 lV=normalize(vViewPosition), lT=vec3(dot(lV,normalize(lX)),dot(lV,normalize(lY)),max(dot(lV,normalize(lZ)),.15)); vec2 p0=vUv*2.-1., dv=-lT.xy/lT.z; dv.x+=sin(p0.x*46.)*.22; dv.y+=step(.5,fract(p0.y*3.5))*.05;
        float t=0.; const float LH=.72; for(int i=0;i<12;i++){ vec2 q=p0+dv*t; t+=(LH*(1.-dot(q,q))-t)*.55; } lP=p0+dv*t; lR=length(lP);
        float bulb=smoothstep(.2,.16,lR); diffuseColor.rgb=mix(vec3(.82,.85,.88)*(.72+.28*step(.5,fract(atan(lP.y,lP.x)*3.8))),vec3(.55,.53,.48),bulb); diffuseColor.rgb*=smoothstep(1.03,.9,length(p0))*.8+.2; diffuseColor.rgb*=.86+.14*sin(p0.x*92.);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normalize(lX)*(-1.44*lP.x+sin(p0.x*92.)*.12)+normalize(lY)*(-1.44*lP.y)+normalize(lZ));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=.22+3.2*exp(-lR*lR*9.)+.35*step(.5,fract(p0.x*7.3));');
  };
  return m;
}

/** Urmele drumului pe caroserie: praf sau sare jos, zăpadă pe fețele orizontale, umbrire dedesubt, vopsea ușor neuniformă. */
const WEATHER = { snow: { value: 0 }, salt: { value: new THREE.Color(0.1, 0.085, 0.07) }, dirt: { value: 0.35 } };
function weather(m, { snow = 0, coat = false } = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { wSnow: WEATHER.snow, wSalt: WEATHER.salt, wDirt: WEATHER.dirt, tNoise: NOISE });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wB, wW, wN; varying float wF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwF=uv.x<-5. ? uv.y : 0.; wB=position; wW=(modelMatrix*vec4(position,1.)).xyz; wN=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wB, wW, wN; varying float wF; uniform float wSnow, wDirt; uniform vec3 wSalt; float wK, wS;
      ${NOISE_GLSL} float wn(vec3 p){ return vn(p.xy+p.z*vec2(.83,.61)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float n1=wn(wB*7.), n2=wn(wB*31.), n3=wn(vec3(wB.x*60.,wB.y*9.,wB.z*60.)), arch=min(length(wB.zy-vec2(1.285,.3)),length(wB.zy-vec2(-1.285,.3)));
        wK=clamp((smoothstep(.78,.16,wW.y+(n1-.5)*.3)+smoothstep(.62,.36,arch)*.45)*(.45+n2*.45+n3*.35)*wDirt,0.,.9); diffuseColor.rgb=mix(diffuseColor.rgb,wSalt,wK);
        float up=wN.y; wS=wSnow*${snow.toFixed(2)}*smoothstep(.72,.95,up)*smoothstep(.4,.6,n1*.5+n2*.3+wn(wB*vec3(3.,3.,1.6))*.42-smoothstep(.75,1.5,wB.z)*.12); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.9),wS); diffuseColor.rgb*=1.-wF*.93;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,max(wK,wS));')
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>\n${coat ? 'clearcoatNormal=normalize(clearcoatNormal+(vec3(wn(wB*110.),wn(wB*110.+9.),wn(wB*110.+17.))-.5)*.005);' : ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${coat ? 'material.clearcoat*=(1.-max(wK*1.05,wS))*(1.-wF);' : ''}`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float ao=mix(.3,1.,smoothstep(-.95,.15,wN.y))*mix(.55,1.,smoothstep(.12,.55,wW.y))*(1.-wF*.92); reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=mix(ao,1.,.25*(1.-wF)); reflectedLight.directSpecular*=1.-wF;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect=mix(vec3(dot(clearcoatSpecularIndirect,vec3(.3,.6,.1))),clearcoatSpecularIndirect,.45);\n#endif\n}');
  };
  m.customProgramCacheKey = () => 'weather' + snow + coat; return m;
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
export const PAINTS = {
  rosu: { name: 'Brillantrot', color: 0x970a08, metal: 0 },
  alb: { name: 'Alpinweiß', color: 0xe6e8e6, metal: 0 },
  negru: { name: 'Diamantschwarz', color: 0x0c0d10, metal: 0.35 },
  argintiu: { name: 'Lachssilber', color: 0x9c9690, metal: 0.6 },
  albastru: { name: 'Mauritiusblau', color: 0x0c2352, metal: 0.45 },
};

function materials() {
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const m = {
    paint: new THREE.MeshPhysicalMaterial({ color: PAINTS.rosu.color, roughness: 0.5, metalness: 0, specularIntensity: 0.3, clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide }),
    plastic: S({ color: 0x101113, roughness: 0.62 }),
    rubber: S({ color: 0x090909, roughness: 0.8 }),
    chrome: S({ color: 0xd9dcdf, roughness: 0.12, metalness: 1 }),
    alloy: S({ color: 0xb9bdc2, roughness: 0.27, metalness: 0.92 }),
    lip: S({ color: 0xe2e4e6, roughness: 0.1, metalness: 1 }),
    dark: S({ color: 0x050506, roughness: 0.95 }),
    steel: S({ color: 0x74777b, roughness: 0.42, metalness: 0.9 }),
    tire: S({ color: 0x141414, roughness: 0.92 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0f1a18, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.3, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false }),
    lampGlass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.16, envMapIntensity: 1.4, depthWrite: false }),
    lamp: S({ roughness: 0.14, metalness: 0.92, emissive: 0xfff1d0, emissiveIntensity: 0 }),
    lampHi: S({ roughness: 0.14, metalness: 0.92 }),
    wall: S({ map: sidewallTexture(), roughness: 0.8, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    amber: S({ color: 0xc45c08, roughness: 0.2, emissive: 0xff7a00, emissiveIntensity: 0.05 }),
    tail: new THREE.MeshPhysicalMaterial({ map: tailTexture(), roughness: 0.16, clearcoat: 1, emissive: 0xff1808, emissiveIntensity: 0 }),
    plate: S({ map: plateTexture(), roughness: 0.5 }),
    model: S({ map: canvasTex(256, 64, (g) => { g.clearRect(0, 0, 256, 64); g.font = 'italic 900 62px Arial'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('325i', 128, 54); }), color: 0xd9dcdf, metalness: 0.9, roughness: 0.2, transparent: true }),
    badge: S({ map: badgeTexture(), roughness: 0.25, transparent: true }),
    mirror: S({ color: 0xcfd6dc, roughness: 0.02, metalness: 1 }),
    vinyl: S({ color: 0x17181a, roughness: 0.78 }),
    vinyl2: S({ color: 0x232426, roughness: 0.85 }),
    fabric: S({ map: weaveTexture('#1b1c1f', '#34363b'), roughness: 0.96 }),
    carpet: S({ color: 0x131315, roughness: 1 }),
    headliner: S({ color: 0x8b887f, roughness: 1 }),
    cage: S({ color: 0xd8d9d6, roughness: 0.4 }),
    leather: S({ color: 0x0d0d0e, roughness: 0.5 }),
    red: S({ color: 0x9b0f0f, roughness: 0.6 }),
    gauge: S({ map: gaugeTexture(), roughness: 0.6, emissive: 0xffc68a, emissiveIntensity: 0.1 }),
    needle: S({ color: 0xff3a10, emissive: 0xff2a00, emissiveIntensity: 0.7, roughness: 0.5 }),
    disc: S({ color: 0x8b8d90, roughness: 0.35, metalness: 0.95 }),
  };
  m.gauge.emissiveMap = m.gauge.map; m.tail.emissiveMap = tailGlow(); for (const k of ['lamp', 'lampHi']) deepLamp(m[k]);
  weather(m.paint, { snow: 1, coat: true }); weather(m.rubber, { snow: 0.7 }); weather(m.tire); weather(m.alloy); weather(m.lip); weather(m.chrome); glassy(m.glass); glassy(m.lampGlass);
  return m;
}

const box = (w, h, d, r = 0.01, s = 2) => s === 1 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const cyl = (r, h, n = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);

/* ---------- caroserie ---------- */
// linii suplimentare de tăiere acolo unde suprafața se îndoaie: muchia laterală și umărul
const SIDE = { flip: true, edge: 0.04, vCuts: [0.655, 0.668, 0.68, 0.69, 0.7, 0.708, 0.715, 0.724, 0.735, 0.75, ...Array.from({ length: 24 }, (_, i) => 0.765 + i * 0.0105)] };
const CREASE = [0.2, 0.212, 0.224, 0.236, 0.25, 0.262, 0.274, 0.286, 0.3, 0.312, 0.324, 0.336];
function bodyShell(M) {
  const k = new Kit(M), F = SIDE, both = { both: true };
  const g = 0.0028; // jumătate din rostul dintre panouri

  // aripă față
  const zN = 1.985, sill = 0.285;
  const aF = arc(1.285, ARCH_Y, ARCH_R, PI + 0.05, -0.12, 30);
  k.add('paint', panel([
    [0.655 + g, sill], [0.655 + g, vTop(0.655, 0.7)],
    ...zR(0.66, zN, 22, (z) => vTop(z, hoodX(z) + g)),
    [zN, 0.33], ...aF.reverse(), [0.955, sill],
  ], side, F), both);
  // aripă spate
  const aR = arc(-1.285, ARCH_Y, ARCH_R, PI + 0.12, -0.05, 30).reverse();
  k.add('paint', panel([
    [-0.51 - g, sill], [-0.955, sill], ...aR, [-2.185, 0.34],
    ...zR(-2.185, -1.62, 10, (z) => vTop(z, trunkX(z) + g)),
    ...zR(-1.6, -0.51 - g, 14, (z) => vTop(z, 0.70)),
  ], side, F), both);
  // buza îndoită a aripilor
  for (const [c, a, b] of [[1.285, PI + 0.02, -0.1], [-1.285, PI + 0.1, -0.03]]) k.add('paint', trim(arc(c, ARCH_Y, ARCH_R + 0.008, a, b, 34), side, 0.02, 0.0045, { closed: false, flip: true }), both);
  // clapeta rezervorului, pe dreapta
  k.add('dark', mirrorX(trim(roundPoly([[-1.62, 0.735], [-1.47, 0.735], [-1.47, 0.865], [-1.62, 0.865]], 0.02), side, 0.0055, 0.0006, { flip: true })));
  // prag
  k.add('paint', panel([[0.95, 0.175], [0.95, sill - g], [-0.95, sill - g], [-0.95, 0.175]], side, { ...F, flange: 0.05 }), both);
  // ornament lateral negru și linia de deasupra lui
  const strip = (a, b) => k.add('rubber', trim([[a, 0.5], [(a + b) / 2, 0.5], [b, 0.5]].flatMap((p, i, q) => i < 2 ? Array.from({ length: 8 }, (_, j) => [lerp(p[0], q[i + 1][0], j / 8), 0.5]) : [p]), side, 0.034, 0.011, { closed: false, flip: true }), both);
  strip(0.93, 0.662); strip(-0.515, -0.94); strip(-1.64, -1.98); strip(1.9, 1.64);
  // semnalizator lateral
  k.add('amber', box(0.012, 0.022, 0.05, 0.004), { at: [sideX(0.82, 0.62), 0.62, 0.82], both: true });

  // capotă, portbagaj, plafon
  const top = (x, z) => V(x, topY(x, z), z);
  const nose = Array.from({ length: 15 }, (_, i) => { const x = lerp(0.62, -0.62, i / 14); return [x, 2.012 - 0.022 * (x / 0.657) ** 4]; });
  const hood = [...zR(0.8, 1.985, 16, hoodX).map(([z, x]) => [x - g, z]), ...nose, ...zR(1.985, 0.8, 16, hoodX).map(([z, x]) => [-x + g, z])];
  for (let i = 1; i < 14; i++) { const x = lerp(-0.69, 0.69, i / 14); hood.push([x, 0.8 + 0.115 * (1 - (x / 0.7) ** 2)]); }
  k.add('paint', panel(hood, top, { flip: true, edge: 0.06, uCuts: [...CREASE, ...CREASE.map((x) => -x)], vCuts: [1.93, 1.945, 1.96, 1.975, 1.99, 2.0] }));
  const tr = [[0.66, -2.17], [0.66, -1.63]]; for (let i = 1; i < 12; i++) { const x = lerp(0.66, -0.66, i / 12); tr.push([x, -1.63 - 0.09 * (1 - (x / 0.66) ** 2)]); } tr.push([-0.66, -1.63], [-0.66, -2.17]);
  k.add('paint', panel(tr, top, { flip: true, edge: 0.08 }));
  const roofOut = [];
  for (let i = 0; i <= 12; i++) { const x = lerp(0.592, -0.592, i / 12); roofOut.push([x, wsTop(x).z]); }
  for (let i = 0; i <= 12; i++) { const x = lerp(-0.592, 0.592, i / 12); roofOut.push([x, rwTop(x).z]); }
  const roof = panel(roofOut, (x, z) => V(x, roofY(x, z), z), { flip: true, edge: 0.08 });
  k.add('paint', roof);
  k.add('headliner', panel(roofOut, (x, z) => V(x * 0.97, roofY(x, z) - 0.028, z), { flip: false, edge: 0.12, flange: 0 }));

  // stâlpi: contur cu geamul lateral spate decupat
  const back = [[-1.02, 1.303], [-1.2, 1.2], [-1.4, 1.06], [-1.575, 0.935]];
  const quarter = roundPoly([[-0.565, 0.965], [-0.545, 1.272], [-0.9, 1.255], [-1.17, 1.03], [-1.105, 0.965]], [0.02, 0.03, 0.05, 0.055, 0.03]);
  k.add('paint', panel([[-0.513, 0.925], [-0.513, 1.291], ...zR(-0.513, -1.02, 8, (z) => railY(z) - 0.001), ...back.slice(1)], gh, { holes: [quarter], flip: true, edge: 0.06 }), both);
  k.add('glass', panel(quarter, (z, y) => V(ghX(y, z) - 0.008, y, z), { flip: true, edge: 0.12, flange: 0 }), both);
  k.add('rubber', trim(quarter, gh, 0.017, 0.004, { flip: true }), both);
  // stâlp A + ramă superioară
  k.add('paint', panel([[0.735, 0.915], [0.664, 0.915], [0.1, 1.283], [-0.513, 1.296], ...zR(-0.513, 0.085, 8, (z) => railY(z))], gh, { flip: true, edge: 0.05 }), both);
  // jgheab de ploaie
  const gutter = [[0.7, 0.94], [0.4, 1.123], [0.095, 1.303], ...zR(0.02, -1.0, 8, (z) => railY(z) - 0.004), [-1.2, 1.205], [-1.4, 1.066], [-1.55, 0.955]];
  k.add('rubber', trim(gutter, gh, 0.014, 0.011, { closed: false, flip: true }), both);

  // parbriz și lunetă
  k.add('glass', panel(SQ(0.012), wsMap, { edge: 0.16, flange: 0 }));
  k.add('rubber', trim(SQ(0.012), wsMap, 0.078, 0.004, {}));
  const rwIn = roundPoly([[-0.86, 0.085], [0.86, 0.085], [0.835, 0.93], [-0.835, 0.93]], 0.1, 6), rwSkin = (u, t) => rwMap(u, t);
  k.add('paint', panel([[-1.015, -0.02], [1.015, -0.02], [1.015, 1.0], [-1.015, 1.0]], rwSkin, { holes: [rwIn], flip: true, edge: 0.09, flange: 0.012 }));
  k.add('glass', panel(rwIn, (u, t) => rwMap(u, t).add(V(0, -0.004, 0.003)), { edge: 0.16, flange: 0, flip: true }));
  k.add('rubber', trim(rwIn, rwMap, 0.05, 0.004, { flip: true }));
  for (let i = 0; i < 9; i++) { const t = 0.16 + i * 0.085; k.add('rubber', trim(Array.from({ length: 13 }, (_, j) => [lerp(-0.8, 0.8, j / 12), t]), rwMap, 0.0022, 0.0005, { closed: false, flip: true })); }
  // tabla de sub lunetă și de sub parbriz, ca să nu rămână goluri la colțuri
  k.add('paint', panel([[-0.7, -1.76], [0.7, -1.76], [0.7, -1.45], [-0.7, -1.45]], (x, z) => V(x, topY(x, z) - 0.005, z), { flip: true, edge: 0.1, flange: 0 }));
  // grila de sub parbriz
  for (let i = 0; i < 5; i++) k.add('plastic', trim(Array.from({ length: 13 }, (_, j) => { const x = lerp(-0.6, 0.6, j / 12); return [x, 0.812 + i * 0.016 - 0.09 * (x / 0.7) ** 2]; }), (x, z) => V(x, topY(x, z) - 0.008, z), 0.007, 0.003, { closed: false, flip: true }));
  k.add('dark', panel([[-0.7, 0.62], [0.7, 0.62], [0.69, 0.815], [0.35, 0.89], [0, 0.915], [-0.35, 0.89], [-0.69, 0.815]], (x, z) => V(x, topY(x, z) - 0.012, z), { flip: true, edge: 0.12, flange: 0 }));

  // fața: panou negru, faruri, „rinichi”
  const faceZ = (x, y) => 1.965 + 0.045 * (1 - (x / 0.72) ** 2) + (y - 0.6) * 0.09;
  const face = (x, y) => V(x, y, faceZ(x, y));
  k.add('plastic', panel(roundPoly([[-0.742, 0.55], [0.742, 0.55], [0.742, 0.775], [-0.742, 0.775]], 0.01), (x, y) => V(x, y, faceZ(x, y) - 0.035), { edge: 0.12, flange: 0 }));
  // lamele adânci între „rinichi” și faruri, abia schițate în spatele farurilor
  for (let i = 0; i < 9; i++) for (const [xs, d] of [[[0.73, 0.62, 0.45, 0.3], 0.007], [[0.322, 0.21, 0.1], 0.024]]) k.add('plastic', sweepPlan(xs.map((x) => [x, faceZ(x, 0.61 + i * 0.019) - (d < 0.01 ? 0.042 : 0.034)]), [[0, -0.003], [d, -0.002], [d, 0.002], [0, 0.003]].map(([a, b]) => [a, b + 0.607 + i * 0.0195])), both);
  // muchia aripii se întoarce spre grilă, fără gol între ele
  k.add('paint', panel([[0, 0.5], [1, 0.5], [1, 0.79], [0, 0.79]], (u, y) => { const a = side(zN, y); return V(lerp(0.728, a.x - 0.001, u), y, lerp(faceZ(0.735, y) - 0.03, zN - 0.001, smooth(0, 0.85, u))); }, { edge: 0.12, flange: 0 }), both);
  k.add('paint', panel(roundPoly([[-0.735, 0.5], [0.735, 0.5], [0.725, 0.583], [-0.725, 0.583]], 0.006), (x, y) => V(x, y, faceZ(x, y) - 0.006), { edge: 0.12 }));
  for (const [x, r] of [[0.592, 0.079], [0.408, 0.079]]) {
    const y = 0.683, z = faceZ(x, y) - 0.012, tilt = [PI / 2 - 0.06, 0, 0];
    k.add('plastic', new THREE.TorusGeometry(r + 0.003, 0.009, 8, 40), { at: [x, y, z + 0.004], both: true });
    k.add('chrome', new THREE.TorusGeometry(r - 0.005, 0.0035, 6, 40), { at: [x, y, z + 0.006], both: true });
    const disc = new THREE.CircleGeometry(r - 0.004, 36);
    k.add(x > 0.5 ? 'lamp' : 'lampHi', disc, { at: [x, y, z - 0.008], both: true });
    const dome = new THREE.SphereGeometry(0.19, 28, 6, 0, PI * 2, 0, Math.asin((r - 0.004) / 0.19)); dome.rotateX(PI / 2); dome.translate(0, 0, -Math.sqrt(0.19 ** 2 - (r - 0.004) ** 2));
    k.add('lampGlass', dome, { at: [x, y, z], both: true });
  }
  const kid = roundPoly([[0.008, 0.602], [0.094, 0.602], [0.1, 0.75], [0.094, 0.772], [0.008, 0.772]], [0.022, 0.026, 0.02, 0.02, 0.012]);
  const kz = (x, y) => V(x, y, faceZ(x, y) + 0.012);
  k.add('chrome', trim(kid, kz, 0.014, 0.012), both);
  k.add('dark', panel(kid, (x, y) => V(x, y, faceZ(x, y) - 0.02), { edge: 0.1, flange: 0 }), both);
  for (let i = 0; i < 7; i++) k.add('plastic', box(0.0035, 0.155, 0.02, 0.001, 1), { at: [0.0195 + i * 0.0112, 0.687, faceZ(0, 0.687) + 0.002], rot: [-0.09, 0, 0], both: true });
  k.add('badge', new THREE.CircleGeometry(0.036, 32), { at: [0, topY(0, 1.955) + 0.0035, 1.955], rot: [-PI / 2 + 0.17, 0, 0] });

  // bară față (plastic, facelift) + prelungire
  const fb = [[0.822, 1.655], [0.82, 1.78], [0.806, 1.88], [0.775, 1.96], [0.72, 2.012], [0.6, 2.045], [0.4, 2.068], [0.2, 2.08], [0, 2.084]];
  const fbp = [...fb, ...fb.slice(0, -1).reverse().map(([x, z]) => [-x, z])];
  const fbx = curve(fb.slice(4).map(([x, z]) => [x, z]));
  k.add('paint', sweepPlan(fbp, [[-0.12, 0.335], [-0.008, 0.335], [0.0, 0.36], [0.004, 0.44], [0.002, 0.494], [-0.004, 0.51], [-0.015, 0.521], [-0.032, 0.526], [-0.12, 0.528]], { crease: 0.9 }));
  k.add('rubber', sweepPlan(fbp, [[-0.02, 0.446], [0.02, 0.45], [0.024, 0.462], [0.024, 0.486], [0.02, 0.498], [-0.02, 0.502]]));
  k.add('plastic', sweepPlan(fbp, [[-0.13, 0.17], [0.012, 0.165], [0.022, 0.172], [0.004, 0.2], [-0.014, 0.235], [-0.14, 0.235]]));
  k.add('paint', sweepPlan(fbp, [[-0.15, 0.228], [-0.014, 0.228], [-0.006, 0.25], [-0.006, 0.268], [-0.15, 0.268]]));
  k.add('dark', sweepPlan(fbp, [[-0.18, 0.22], [-0.06, 0.22], [-0.06, 0.36], [-0.18, 0.36]]));
  // colțurile barei, pline, cu gura de aer doar la mijloc
  k.add('paint', sweepPlan(fb.slice(0, 5).concat([[0.648, 2.035]]), [[-0.1, 0.23], [-0.012, 0.23], [-0.004, 0.25], [-0.004, 0.34], [-0.1, 0.34]]), both);
  // numărul din față și capacul cârligului de remorcare
  k.add('plastic', box(0.535, 0.125, 0.012, 0.004), { at: [0, 0.43, fbx(0) + 0.029] });
  k.add('plate', new THREE.PlaneGeometry(0.52, 0.114), { at: [0, 0.43, fbx(0) + 0.0358] });
  k.add('dark', trim(roundPoly([[0.3, 0.36], [0.37, 0.36], [0.37, 0.43], [0.3, 0.43]], 0.012), (x, y) => V(x, y, fbx(x) + 0.0045), 0.003, 0.0004), { at: [0.0, 0, 0] });
  for (const x of [0.36, 0.64, 0.12]) k.add('paint', box(0.03, 0.075, 0.05, 0.008), { at: [x, 0.302, fbx(x) - 0.034], both: true });
  for (let i = 0; i < 3; i++) k.add('plastic', sweepPlan(fbp.filter((p) => Math.abs(p[0]) < 0.63), [[-0.05, 0.282 + i * 0.02], [-0.03, 0.283 + i * 0.02], [-0.03, 0.287 + i * 0.02], [-0.05, 0.288 + i * 0.02]]));
  k.add('amber', box(0.17, 0.052, 0.03, 0.008), { at: [0.53, 0.39, fbx(0.53) - 0.008], rot: [0, 0.14, 0], both: true });
  k.add('plastic', cyl(0.05, 0.03, 28), { at: [0.5, 0.302, fbx(0.5) - 0.045], rot: [PI / 2, 0, 0], both: true });
  k.add('lampHi', new THREE.CircleGeometry(0.043, 28), { at: [0.5, 0.302, fbx(0.5) - 0.028], both: true });

  // spatele
  const tailZ = (x, y) => -2.19 + 0.03 * (x / 0.7) ** 4 + 0.02 * ((y - 0.75) / 0.15) - 0.012;
  const tl = [[0.4, 0.655], [0.715, 0.655], [0.715, 0.85], [0.4, 0.85]];
  const rear = (x, y) => V(x, y, tailZ(x, y) + 0.03 * smooth(0.87, 0.93, y));
  k.add('paint', panel(roundPoly([[-0.728, 0.5], [0.728, 0.5], [0.724, 0.86], [0.69, 0.91], [-0.69, 0.91], [-0.724, 0.86]], 0.02), rear, { flip: true, edge: 0.09, holes: [tl, tl.map(([x, y]) => [-x, y])] }));
  // colțul dintre aripă și panoul din spate
  k.add('paint', panel([[0, 0.5], [1, 0.5], [1, 0.9], [0, 0.9]], (u, y) => { const a = side(-2.185, Math.min(y, belt(-2.185) - 0.012)), h = smooth(0.84, 0.9, y); return V(lerp(0.722 - h * 0.045, a.x - 0.001, u), y, lerp(tailZ(0.72, y) + 0.004 + 0.03 * smooth(0.87, 0.93, y), -2.184, smooth(0, 0.9, u))); }, { flip: true, edge: 0.1, flange: 0 }), both);
  // rosturile capotei portbagajului, broasca și sigla modelului
  k.add('dark', trim(Array.from({ length: 12 }, (_, i) => [0.386, lerp(0.545, 0.905, i / 11)]), rear, 0.006, 0.0008, { closed: false, flip: true }), both);
  k.add('dark', trim(Array.from({ length: 9 }, (_, i) => [lerp(-0.386, 0.386, i / 8), 0.572]), rear, 0.006, 0.0008, { closed: false, flip: true }));
  k.add('steel', cyl(0.011, 0.008, 16), { at: [0, 0.632, tailZ(0, 0.632) - 0.002], rot: [PI / 2, 0, 0] });
  k.add('model', new THREE.PlaneGeometry(0.15, 0.0375), { at: [-0.285, 0.872, tailZ(0.285, 0.872) - 0.004], rot: [0.08, PI, 0] });
  k.add('tail', panel(roundPoly(tl, 0.012), (x, y) => V(x, y, tailZ(x, y) - 0.006), { flip: true, edge: 0.1, flange: 0.02, uv: (x, y) => [1 - (x - 0.4) / 0.315, (y - 0.655) / 0.195] }), both);
  k.add('rubber', trim(roundPoly(tl, 0.012), (x, y) => V(x, y, tailZ(x, y)), 0.014, 0.008, { flip: true }), both);
  k.add('plastic', panel(roundPoly([[-0.34, 0.655], [0.34, 0.655], [0.34, 0.83], [-0.34, 0.83]], 0.015), (x, y) => V(x, y, tailZ(x, y) - 0.004), { flip: true, edge: 0.2, flange: 0.01 }));
  k.add('plate', new THREE.PlaneGeometry(0.52, 0.114), { at: [0, 0.735, tailZ(0, 0.735) - 0.009], rot: [0.1, PI, 0] });
  k.add('badge', new THREE.CircleGeometry(0.034, 32), { at: [0, 0.872, tailZ(0, 0.872) - 0.003], rot: [0, PI, 0] });
  k.add('rubber', trim(Array.from({ length: 15 }, (_, i) => [lerp(-0.7, 0.7, i / 14), 0.905]), rear, 0.004, 0.0015, { closed: false, flip: true }));
  // eleron de cauciuc
  const sp = Array.from({ length: 17 }, (_, i) => { const x = lerp(-0.655, 0.655, i / 16); return [x, -2.165 + 0.03 * (x / 0.66) ** 4]; });
  k.add('plastic', sweepPlan(sp, [[-0.15, 0.925], [0.03, 0.905], [0.047, 0.955], [0.043, 0.964], [-0.02, 0.945], [-0.09, 0.945]].map(([a, b]) => [a, b + 0.005]), { crease: 1 }));
  const rb = [[-0.822, -1.655], [-0.82, -1.85], [-0.812, -2.02], [-0.785, -2.13], [-0.73, -2.19], [-0.6, -2.222], [-0.3, -2.24], [0, -2.244]];
  const rbp = [...rb, ...rb.slice(0, -1).reverse().map(([x, z]) => [-x, z])];
  k.add('paint', sweepPlan(rbp, [[-0.14, 0.3], [-0.012, 0.305], [0, 0.34], [0.004, 0.44], [0.002, 0.514], [-0.004, 0.53], [-0.016, 0.542], [-0.034, 0.548], [-0.14, 0.55]], { crease: 0.9 }));
  k.add('rubber', sweepPlan(rbp, [[-0.02, 0.446], [0.02, 0.45], [0.024, 0.462], [0.024, 0.486], [0.02, 0.498], [-0.02, 0.502]]));
  k.add('plastic', sweepPlan(rbp, [[-0.2, 0.2], [-0.05, 0.215], [-0.03, 0.3], [-0.2, 0.3]]));
  for (const x of [-0.5, -0.42]) k.add('chrome', new THREE.LatheGeometry([[0.026, 0], [0.031, 0], [0.031, 0.19], [0.026, 0.19], [0.026, 0.02]].map((p) => new THREE.Vector2(...p)), 24), { at: [x, 0.262, -2.09], rot: [-PI / 2, 0, 0] });
  k.add('dark', cyl(0.025, 0.02, 16), { at: [-0.5, 0.262, -2.2], rot: [PI / 2, 0, 0] }).add('dark', cyl(0.025, 0.02, 16), { at: [-0.42, 0.262, -2.2], rot: [PI / 2, 0, 0] });

  // podea, pasaje de roată, mecanică
  k.add('dark', box(1.42, 0.06, 1.86, 0.01), { at: [0, 0.2, 0] });
  k.add('dark', box(0.98, 0.32, 0.98, 0.02), { at: [0, 0.4, 1.4] }).add('dark', box(0.98, 0.32, 1.1, 0.02), { at: [0, 0.42, -1.55] });
  for (const z of [1.285, -1.285]) {
    const w = new THREE.CylinderGeometry(ARCH_R + 0.012, ARCH_R + 0.012, 0.32, 30, 1, true, -0.35, PI + 0.7); w.rotateZ(PI / 2);
    k.add('wellDark', w, { at: [0.64, ARCH_Y, z], both: true });
    k.add('wellDark', new THREE.CircleGeometry(ARCH_R + 0.012, 24, -0.35, PI + 0.7), { at: [0.49, ARCH_Y, z], rot: [0, PI / 2, 0], both: true });
    k.add('steel', box(0.5, 0.05, 0.07), { at: [0.35, 0.27, z], both: true });
  }
  k.add('steel', cyl(0.028, 2.2, 10), { at: [-0.15, 0.19, -0.5], rot: [PI / 2, 0, 0] });
  k.add('steel', box(0.42, 0.15, 0.24, 0.05), { at: [-0.4, 0.27, -1.88] });
  k.add('steel', new THREE.SphereGeometry(0.12, 14, 10), { at: [0, 0.29, -1.285] });
  // antenă
  k.add('plastic', cyl(0.0022, 0.55, 5, 0.0012), { at: [-0.62, 1.16, -1.72], rot: [-0.55, 0, 0] });
  return k;
}

/* ---------- ușă (partea stângă) ---------- */
function door(M, k = new Kit(M)) {
  const g = 0.0028, a = 0.655 - g, b = -0.51 + g, F = SIDE;
  const sh = [[a, 0.29], ...zR(a, b, 14, (z) => vTop(z, 0.722)), [b, 0.29]];
  k.add('paint', panel(sh, side, F));
  k.add('rubber', trim(Array.from({ length: 16 }, (_, i) => [lerp(a - 0.006, b + 0.006, i / 15), 0.5]), side, 0.034, 0.011, { closed: false, flip: true }));
  const glass = roundPoly([[0.555, 0.965], [0.08, 1.262], [-0.475, 1.274], [-0.487, 0.965]], [0.02, 0.05, 0.03, 0.02]);
  k.add('paint', panel([[0.655, 0.925], [0.096, 1.281], [-0.508, 1.293], [-0.508, 0.925]], gh, { holes: [glass], flip: true, edge: 0.06 }));
  k.add('glass', panel(glass, (z, y) => V(ghX(y, z) - 0.008, y, z), { flip: true, edge: 0.12, flange: 0 }));
  k.add('rubber', trim(glass, gh, 0.017, 0.004, { flip: true }));
  k.add('rubber', trim(Array.from({ length: 12 }, (_, i) => [lerp(0.66, -0.5, i / 11), 0.938]), gh, 0.02, 0.006, { closed: false, flip: true }));
  // mâner
  const hx = sideX(-0.36, 0.79);
  k.add('plastic', box(0.012, 0.045, 0.19, 0.005), { at: [hx + 0.001, 0.79, -0.36], rot: [0, 0, 0.1] });
  k.add('plastic', box(0.026, 0.02, 0.15, 0.008), { at: [hx + 0.017, 0.798, -0.355] });
  k.add('steel', cyl(0.009, 0.01, 12), { at: [hx + 0.008, 0.79, -0.445], rot: [0, 0, PI / 2] });
  // oglindă
  k.add('plastic', box(0.09, 0.035, 0.05, 0.012), { at: [0.755, 0.965, 0.5] });
  k.add('paint', box(0.17, 0.108, 0.085, 0.032, 4), { at: [0.875, 1.005, 0.51], rot: [0, -0.18, 0] });
  k.add('mirror', new THREE.PlaneGeometry(0.145, 0.085), { at: [0.868, 1.005, 0.4655], rot: [0, PI - 0.18, 0] });
  // fața interioară
  k.add('vinyl', panel([[a - 0.02, 0.3], [a - 0.02, 0.93], [b + 0.02, 0.93], [b + 0.02, 0.3]], (z, y) => V(0.725 - 0.02 * smooth(0.8, 0.95, y), y, z), { flip: false, edge: 0.2, flange: -0.05 }));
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

function interior(M) {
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
  // îmbrăcămintea stâlpilor A
  k.add('vinyl', tube([[0.7, 0.9, 0.735], [0.638, 1.1, 0.42], [0.572, 1.3, 0.09]], 0.033, 12, 8), { both: true });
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
  k.add('plastic', box(0.09, 0.09, 0.24, 0.03, 3), { at: [0.36, 0.805, 0.21], rot: [CAR.wheelTilt, 0, 0] });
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

/* ---------- roată ---------- */
function wheelGeo(M) {
  // axa roții = X, fața spre +X
  const k = new Kit(M), R0 = CAR.wheelR, rim = 0.197;
  const lathe = (pts, n = 56) => { const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n); g.rotateZ(-PI / 2); return g; };
  const w = 0.105;
  k.add('tire', lathe([[rim - 0.004, -w + 0.012], [rim + 0.03, -w - 0.004], [R0 - 0.035, -w - 0.006], [R0 - 0.012, -w + 0.008], [R0 - 0.002, -w + 0.026], [R0, -0.03], [R0, 0.03], [R0 - 0.002, w - 0.026], [R0 - 0.012, w - 0.008], [R0 - 0.035, w + 0.006], [rim + 0.03, w + 0.004], [rim - 0.004, w - 0.012]]));
  { const r = new THREE.RingGeometry(rim + 0.012, R0 - 0.014, 64, 3), q = r.attributes.position, uv = r.attributes.uv; for (let i = 0; i < q.count; i++) { const l = Math.hypot(q.getX(i), q.getY(i)); uv.setXY(i, 0.5 + q.getX(i) / R0 / 2, 0.5 + q.getY(i) / R0 / 2); q.setZ(i, 0.0075 * smooth(rim, rim + 0.03, l) - 0.012 * smooth(R0 - 0.036, R0 - 0.012, l)); } r.computeVertexNormals(); k.add('wall', r, { at: [w, 0, 0], rot: [0, PI / 2, 0] }); }
  for (const x of [-0.062, -0.022, 0.022, 0.062]) { const t = new THREE.TorusGeometry(R0 - 0.0015, 0.0035, 4, 56); t.rotateY(PI / 2); k.add('dark', t, { at: [x, 0, 0] }); }
  for (let i = 0; i < 64; i++) { const a = i / 64 * PI * 2; k.add('dark', box(0.024, 0.003, 0.005, 0.001, 1), { at: [0.066, Math.cos(a) * (R0 - 0.005), Math.sin(a) * (R0 - 0.005)], rot: [a, 0, 0] }); }
  k.add('lip', lathe([[rim - 0.004, w - 0.014], [rim + 0.007, w - 0.006], [rim + 0.007, w], [rim, w + 0.002], [rim - 0.01, w - 0.006], [rim - 0.018, w - 0.03], [rim - 0.02, w - 0.062], [rim - 0.03, w - 0.068]]));
  k.add('steel', lathe([[rim - 0.022, w - 0.06], [rim - 0.03, 0], [rim - 0.012, -w + 0.01], [rim, -w + 0.01]]));
  // spițe încrucișate
  for (let i = 0; i < 16; i++) for (const s of [1, -1]) {
    const a = i / 16 * PI * 2, b = a + s * PI / 16 * 1.0;
    const p0 = V(0.056, Math.cos(a) * 0.062, Math.sin(a) * 0.062), p1 = V(0.044, Math.cos(b) * (rim - 0.018), Math.sin(b) * (rim - 0.018));
    const d = p1.clone().sub(p0), g = box(0.017, d.length(), 0.0075, 0.003, 1), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
    g.applyQuaternion(q); g.translate(...p0.add(p1).multiplyScalar(0.5).toArray()); k.add('alloy', g);
  }
  k.add('alloy', lathe([[0.0, 0.068], [0.03, 0.068], [0.034, 0.062], [0.066, 0.058], [0.072, 0.046], [0.072, 0.03]], 32));
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; k.add('steel', cyl(0.008, 0.012, 6), { at: [0.063, Math.cos(a) * 0.05, Math.sin(a) * 0.05], rot: [0, 0, PI / 2] }); }
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * PI * 2; k.add('lip', cyl(0.004, 0.006, 6), { at: [0.052, Math.cos(a) * (rim - 0.025), Math.sin(a) * (rim - 0.025)], rot: [0, 0, PI / 2] }); }
  k.add('badge', new THREE.CircleGeometry(0.026, 24), { at: [0.0695, 0, 0], rot: [0, PI / 2, 0] });
  k.add('disc', lathe([[0.07, 0.012], [0.135, 0.012], [0.135, -0.01], [0.07, -0.01]], 40));
  return k;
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
export function createCar() {
  const M = materials();
  M.wellDark = new THREE.MeshStandardMaterial({ color: 0x040405, roughness: 1, side: THREE.DoubleSide });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  body.position.y = CAR.drop;
  bodyShell(M).build(body); interior(M).build(body);

  const mkDoor = (s) => {
    const p = new THREE.Group(), in_ = new THREE.Group(); p.position.set(s * CAR.hinge.x, 0, CAR.hinge.z);
    const d = door(M).build();
    if (s < 0) for (const m of d.children) m.geometry = mirrorGeo(m.geometry);
    d.position.set(-s * CAR.hinge.x, 0, -CAR.hinge.z); in_.add(d); p.add(in_); body.add(p); return p;
  };
  const doorL = mkDoor(1), doorR = mkDoor(-1);

  const steer = new THREE.Group(); steer.position.copy(CAR.wheelPos); steer.rotation.x = CAR.wheelTilt;
  const steerSpin = steeringWheel(M); steer.add(steerSpin); body.add(steer);

  // ceasuri cu ace care se mișcă
  const cluster = new THREE.Group(); cluster.position.set(0.36, 0.932, 0.316); cluster.rotation.set(0, PI, 0);
  const cw = 0.33;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(cw, cw * 384 / 1024), M.gauge);
  cluster.add(face);
  const needles = {};
  const needle = (px, r) => {
    const n = new THREE.Group(), l = new THREE.Mesh(box(r * 1.15, 0.0022, 0.001, 0.0004, 1), M.needle); l.position.x = r * 0.42; n.add(l);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 14), M.plastic); c.rotation.x = PI / 2; n.add(c);
    n.position.set((px / 1024 - 0.5) * cw, 0, 0.004); cluster.add(n); return n;
  };
  needles.speed = needle(345, 0.045); needles.rpm = needle(700, 0.045); needles.fuel = needle(110, 0.017); needles.temp = needle(928, 0.017);
  const dot = (x, y, c) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.0032, 12), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, 0.004); cluster.add(m); return m; };
  const warn = [dot(-0.011, -0.03, 0xff2211), dot(0.0, -0.03, 0xff8800), dot(0.011, -0.03, 0xff2211)];
  const lightOn = dot(0.0, 0.03, 0x22ff55);
  body.add(cluster);

  // consola luminată, stropii de pe parbriz, reflexia roșie a bordului
  const con = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.3), new THREE.MeshBasicMaterial({ map: consoleTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); con.position.set(0.006, 0.752, 0.236); con.rotation.set(0.16, PI + 0.16, 0); body.add(con);
  // ștergătoarele se rotesc pe planul parbrizului; în urma lor sticla e curată, apoi se umple iar de stropi
  const g0 = wsMap(0, 0.03), wUp = wsMap(0, 0.9).sub(g0).normalize(), wN = new THREE.Vector3(-1, 0, 0).cross(wUp).normalize(); if (wN.z < 0) wN.negate();
  const piv = [0.42, -0.2].map((x) => wsMap(x / 0.7, 0.03).addScaledVector(wN, 0.014)), wipers = piv.map((p) => {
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
  const lever = new THREE.Group(); lever.position.set(0, 0.46, 0.1);
  { const k = new Kit(M); k.add('steel', cyl(0.006, 0.2, 10), { at: [0, 0.1, 0] }).add('leather', new THREE.SphereGeometry(0.024, 18, 14), { at: [0, 0.205, 0], scale: [1, 1.15, 1] }); k.build(lever); }
  const hbrake = new THREE.Group(); hbrake.position.set(0.02, 0.44, -0.12);
  { const k = new Kit(M); k.add('steel', cyl(0.01, 0.24, 10), { at: [0, 0.12, 0] }).add('leather', cyl(0.016, 0.12, 14), { at: [0, 0.27, 0] }).add('red', cyl(0.008, 0.015, 10), { at: [0, 0.335, 0] }); k.build(hbrake); }
  hbrake.rotation.x = 0.35; body.add(lever, hbrake);

  // oglinda interioară
  const mirror = new THREE.Group(); mirror.position.set(0.0, 1.235, 0.13); mirror.rotation.y = 0.24;
  mirror.add(new THREE.Mesh(box(0.235, 0.066, 0.025, 0.012, 3), M.plastic));
  const mirrorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.218, 0.052), M.mirror); mirrorFace.rotation.y = PI; mirrorFace.position.z = -0.0132; mirror.add(mirrorFace); body.add(mirror);

  // roți
  const wk = wheelGeo(M).build(), wheels = [];
  for (const [x, z, front] of [[CAR.trackF / 2, CAR.zF, 1], [-CAR.trackF / 2, CAR.zF, 1], [CAR.trackR / 2, CAR.zR, 0], [-CAR.trackR / 2, CAR.zR, 0]]) {
    const hub = new THREE.Group(), spin = wk.clone(); hub.position.set(x, CAR.wheelR, z);
    const flipG = new THREE.Group(); if (x < 0) flipG.rotation.y = PI; flipG.add(spin); hub.add(flipG);
    const cal = new THREE.Mesh(box(0.05, 0.1, 0.06, 0.012), M.red); cal.position.set(0, 0.03, front ? -0.115 : 0.115); hub.add(cal);
    root.add(hub); wheels.push({ hub, spin, dir: x < 0 ? -1 : 1, front: !!front, base: hub.position.clone() });
  }

  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 4.65), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  blob.rotation.x = -PI / 2; blob.position.y = 0.012; blob.renderOrder = 1; root.add(blob);

  // lumini reale (doar farurile proiectează lumină)
  const head = new THREE.SpotLight(0xfff0d6, 0, 60, 0.55, 0.7, 1.4); head.position.set(0, 0.68, 2.0); head.target.position.set(0, 0.1, 14); body.add(head, head.target);

  // o singură lumină roșie: din habitaclu e bordul, din afară sunt stopurile
  const red = new THREE.PointLight(0xff1a08, 0, 9, 2); body.add(red);
  // orbirea farurilor privite din față, doar noaptea
  const flareT = canvasTex(256, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); const q = g.createRadialGradient(128, 128, 0, 128, 128, 128); [[0, '#fff'], [0.05, '#d8d2c4'], [0.14, '#4a4538'], [0.4, '#12100c'], [1, '#000']].forEach(([a, c]) => q.addColorStop(a, c)); g.fillStyle = q; g.fillRect(0, 0, 256, 256); });
  const flares = [0.5, -0.5].map((x) => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })); f.position.set(x, 0.66, 2.08); f.scale.setScalar(1.9); f.visible = false; body.add(f); return f; });
  const car = { root, flares, drops, con, body, M, doorL, doorR, steerSpin, steer, needles, warn, lightOn, lever, hbrake, wheels, mirrorFace, head, lights: false };
  car.setPaint = (id) => { const p = PAINTS[id] || PAINTS.rosu; M.paint.color.setHex(p.color); M.paint.metalness = p.metal; M.paint.roughness = p.metal ? 0.36 : 0.45; };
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
    const nt = car.night; con.visible = nt && ign; red.position.set(inside ? 0.36 : 0, inside ? 1 : 0.7, inside ? -0.02 : -2.6); red.intensity = !nt ? 0 : inside ? (ign ? 0.007 : 0) : (on ? 0.7 : 0) + (brake ? 4 : 0); drops.material.color.setScalar(nt ? (on ? 0.95 : 0.25) : 1);
    car.lights = on; M.lamp.emissiveIntensity = on ? 3.2 : 0; M.tail.emissiveIntensity = (on ? 0.55 : 0) + (brake ? 2.4 : 0);
    M.gauge.emissiveIntensity = nt ? (ign ? 2.6 : 0) : on ? 0.85 : ign ? 0.22 : 0.06; head.intensity = on ? (nt ? 780 : 90) : 0; lightOn.visible = on;
  };
  const dialA = (t) => -(PI * 0.78 + PI * 1.44 * Math.min(1.02, Math.max(0, t)));
  const smallA = (t) => -(PI * 1.1 + PI * 0.8 * t);
  car.setGauges = (kmh, rpm, ign, run) => {
    needles.speed.rotation.z = dialA(kmh / 240); needles.rpm.rotation.z = dialA(rpm / 7000);
    needles.fuel.rotation.z = smallA(ign ? 0.72 : 0); needles.temp.rotation.z = smallA(ign ? 0.48 : 0);
    warn.forEach((w) => { w.visible = ign && !run; });
  };
  car.setGauges(0, 0, false, false); car.setLights(false, false, false); car.setPaint('rosu');
  return car;
}

function mirrorGeo(g) {
  const o = g.clone(), p = o.attributes.position, n = o.attributes.normal;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
  for (const a of [p, n, o.attributes.uv]) for (let i = 0; i < a.count; i += 3) for (let c = 0; c < a.itemSize; c++) {
    const A = (i + 1) * a.itemSize + c, B = (i + 2) * a.itemSize + c, t = a.array[A]; a.array[A] = a.array[B]; a.array[B] = t;
  }
  return o;
}
