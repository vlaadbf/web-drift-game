// Fațadele orașului: o textură cu mai multe straturi (o fereastră × un etaj pe strat) și materialul care le așază pe clădiri.
import * as THREE from 'three';
import { NOISE, NOISE_GLSL, rng } from './textures.js';

export const LAYER = { house: 0, old: 1, panel: 2, loggia: 3, glass: 4, hall: 5, public: 6, shop: 7, door: 8, plain: 9, tiles: 10, flat: 11, arch: 12, balcony: 13, pvc: 14, metal: 15, stair: 16, small: 17, brickwin: 18, brick: 19, newwin: 20, newbalc: 21, smooth: 22 };
const N = 256, COUNT = 23;

/** Desenează straturile. Culoarea e aproape albă, ca să poată fi nuanțată pe clădire; transparența spune unde e sticlă. */
function paint() {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }), m = document.createElement('canvas'); m.width = m.height = N; const q = m.getContext('2d', { willReadFrequently: true });
  const out = new Uint8Array(N * N * 4 * COUNT), r = rng(31);
  const R = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); }, M = (x, y, w, h) => { q.fillStyle = '#fff'; q.fillRect(x, y, w, h); };
  const plaster = (base = 226, amp = 16) => { const im = g.createImageData(N, N); for (let i = 0; i < N * N; i++) { const v = base + (r() - 0.5) * amp; im.data.set([v, v, v * 0.985, 255], i * 4); } g.putImageData(im, 0, 0); };
  const cut = (x, y, w, h) => { q.clearRect(x, y, w, h); };
  /** Fereastră în perete: golul umbrit, rama, ochiurile și pervazul. */
  const win = (x, y, w, h, { cols = 2, top = 0, frame = '#eceae4', bar = 5, sill = true, deep = 7 } = {}) => {
    R(x - 3, y - 3, w + 6, h + 6, 'rgba(0,0,0,.13)'); R(x, y, w, h, '#3d3c3a'); R(x, y + deep, w - deep * 0.5, h - deep, frame);
    const t = y + deep, H = h - deep, W = w - deep * 0.5, a = top ? H * top : 0, cw = (W - bar) / cols;
    const pane = (px, py, pw, ph) => { R(px, py, pw, ph, '#39434a'); const s = g.createLinearGradient(px, py, px + pw, py + ph); s.addColorStop(0, 'rgba(190,210,225,.34)'); s.addColorStop(0.5, 'rgba(120,140,150,.05)'); s.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = s; g.fillRect(px, py, pw, ph); M(px, py, pw, ph); };
    for (let i = 0; i < cols; i++) { pane(x + bar + i * cw, t + a + bar, cw - bar, H - a - bar * 2); if (a) pane(x + bar + i * cw, t + bar, cw - bar, a - bar); }
    if (sill) { R(x - 8, y + h, w + 16, 6, '#cfccc4'); R(x - 8, y + h + 6, w + 16, 5, 'rgba(0,0,0,.28)'); }
  };
  const joints = () => { R(0, 0, N, 4, 'rgba(0,0,0,.34)'); R(0, 0, 4, N, 'rgba(0,0,0,.28)'); };
  /** Balcon văzut din față: parapet jos, deasupra gol umbrit sau geamuri. */
  const balcony = (parapet) => { plaster(206, 16); R(6, 0, 244, 172, '#45433f'); R(6, 0, 244, 14, 'rgba(0,0,0,.4)'); win(30, 40, 84, 132, { cols: 1, sill: false }); win(128, 40, 92, 90, { cols: 2, sill: false }); R(2, 160, 252, 96, parapet); R(2, 160, 252, 7, 'rgba(255,255,255,.35)'); R(2, 246, 252, 10, 'rgba(0,0,0,.35)'); };
  const bricks = () => { const im = g.createImageData(N, N), tone = Array.from({ length: 600 }, () => 0.8 + r() * 0.32); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const row = y >> 3, X = (x + (row & 1) * 12) % N, col = Math.floor(X / 24), gap = (y & 7) === 0 || X % 24 < 1, v = gap ? 214 : 226 * tone[(row * 11 + col) % 600] + (r() - 0.5) * 16; im.data.set([v, v, v, 255], (y * N + x) * 4); } g.putImageData(im, 0, 0); };
  const draw = [
    () => { plaster(); win(82, 62, 92, 112, { cols: 2 }); },
    () => { plaster(222, 14); R(0, 0, N, 14, '#efece4'); R(0, 14, N, 6, 'rgba(0,0,0,.28)'); R(0, 0, 18, N, '#e9e6dd'); R(18, 0, 4, N, 'rgba(0,0,0,.2)'); R(66, 42, 124, 178, '#efece5'); R(186, 42, 5, 178, 'rgba(0,0,0,.2)'); g.fillStyle = '#efece5'; g.beginPath(); g.moveTo(56, 44); g.lineTo(128, 22); g.lineTo(200, 44); g.fill(); R(56, 44, 144, 5, 'rgba(0,0,0,.3)'); win(80, 58, 96, 154, { cols: 2, top: 0.27, frame: '#d8cdb9' }); },
    () => { plaster(206, 20); R(0, 0, N, 4, 'rgba(0,0,0,.4)'); R(0, 0, 4, N, 'rgba(0,0,0,.34)'); win(58, 66, 140, 116, { cols: 3 }); },
    () => { plaster(208, 18); R(0, 0, N, 5, 'rgba(0,0,0,.4)'); R(0, 172, N, 84, '#c9c6bd'); for (let i = 0; i < N; i += 16) R(i, 172, 2, 84, 'rgba(0,0,0,.14)'); win(8, 26, 240, 146, { cols: 4, top: 0.24, frame: '#dedbd3', sill: false, deep: 5 }); },
    () => { plaster(120, 6); win(0, 0, 256, 214, { cols: 2, frame: '#5b6064', bar: 4, sill: false, deep: 2 }); R(0, 214, N, 42, '#70777c'); R(0, 214, N, 2, '#2b2e30'); },
    () => { plaster(196, 10); for (let i = 0; i < N; i += 16) { R(i, 0, 5, N, 'rgba(0,0,0,.16)'); R(i + 8, 0, 3, N, 'rgba(255,255,255,.2)'); } win(20, 28, 216, 52, { cols: 5, frame: '#8c9194', sill: false }); },
    () => { plaster(222, 14); R(0, 226, N, 30, '#cbc7bd'); R(0, 226, N, 3, 'rgba(0,0,0,.25)'); win(40, 38, 176, 164, { cols: 3, top: 0.3 }); },
    () => { plaster(214, 12); R(0, 52, N, 204, '#2c2e30'); win(8, 62, 240, 168, { cols: 2, frame: '#3a3d40', bar: 6, sill: false, deep: 4 }); R(0, 8, N, 46, '#d7d4cc'); R(0, 54, N, 7, 'rgba(0,0,0,.5)'); R(0, 232, N, 24, '#6b6964'); },
    () => { plaster(216, 14); R(70, 40, 116, 216, 'rgba(0,0,0,.35)'); R(78, 48, 100, 208, '#4b3a2c'); R(126, 48, 4, 208, '#231a13'); for (const x of [86, 134]) { R(x, 62, 34, 92, '#2a3036'); M(x, 62, 34, 92); R(x, 170, 34, 70, '#5b4736'); } R(60, 28, 136, 12, '#c9c5bc'); },
    () => plaster(224, 18),
    () => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 0.8 + r() * 0.35, X = x * 32, Y = y * 32, s = g.createLinearGradient(X, 0, X + 32, 0); s.addColorStop(0, `rgb(${92 * v},${44 * v},${32 * v})`); s.addColorStop(0.45, `rgb(${196 * v},${104 * v},${74 * v})`); s.addColorStop(1, `rgb(${96 * v},${46 * v},${34 * v})`); g.fillStyle = s; g.fillRect(X, Y, 32, 32); R(X, Y + 27, 32, 5, 'rgba(0,0,0,.34)'); } },
    () => { plaster(132, 44); R(0, 0, N, 2, 'rgba(0,0,0,.3)'); R(128, 0, 3, N, 'rgba(0,0,0,.22)'); },
    () => { plaster(234, 10); const arch = (x, w, f, k) => { k.fillStyle = f; k.beginPath(); k.arc(128, 104, w / 2, Math.PI, 0); k.lineTo(128 + w / 2, 232); k.lineTo(128 - w / 2, 232); k.fill(); }; arch(0, 184, 'rgba(0,0,0,.2)', g); arch(0, 172, '#f4f1ea', g); arch(0, 148, '#7d7262', g); arch(0, 136, '#36424a', g); arch(0, 136, '#fff', q); for (const x of [94, 126, 158]) { R(x, 36, 5, 196, '#d9d3c6'); cut(x, 36, 5, 196); } for (const y of [102, 168]) { R(60, y, 136, 5, '#d9d3c6'); cut(60, y, 136, 5); } R(24, 236, 208, 10, '#cfcabf'); R(24, 246, 208, 4, 'rgba(0,0,0,.25)'); },
    () => balcony('#d2cec4'),
    () => { balcony('#d2cec4'); win(2, 14, 252, 146, { cols: 4, frame: '#f2f2ef', bar: 6, sill: false, deep: 2 }); },
    () => { balcony('#bdb5a2'); win(2, 14, 252, 146, { cols: 6, top: 0.3, frame: '#8b8272', bar: 5, sill: false, deep: 3 }); },
    () => { plaster(206, 18); joints(); win(84, 20, 88, 74, { cols: 2 }); R(70, 120, 116, 5, 'rgba(0,0,0,.12)'); win(84, 148, 88, 74, { cols: 2 }); },
    () => { plaster(206, 20); joints(); win(88, 74, 80, 84, { cols: 1 }); },
    () => { bricks(); R(50, 50, 156, 14, '#efe9dc'); win(62, 64, 132, 118, { cols: 3, frame: '#f1efe8' }); },
    () => bricks(),
    () => { plaster(232, 7); win(38, 40, 180, 170, { cols: 2, frame: '#3b3f43', bar: 6, sill: false, deep: 5 }); },
    () => { plaster(224, 7); win(14, 26, 228, 206, { cols: 3, frame: '#3b3f43', bar: 6, sill: false, deep: 4 }); R(4, 170, 248, 70, 'rgba(176,196,204,.55)'); R(4, 166, 248, 5, '#4a4e52'); R(0, 240, N, 16, '#c2c2be'); },
    () => { plaster(232, 7); win(58, 62, 140, 118, { cols: 2, frame: '#fafaf7', bar: 8 }); R(58, 62, 136, 12, '#eceae4'); },
  ];
  draw.forEach((f, k) => {
    g.clearRect(0, 0, N, N); q.clearRect(0, 0, N, N); f(); const a = g.getImageData(0, 0, N, N).data, b = q.getImageData(0, 0, N, N).data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const s = (y * N + x) * 4, d = (k * N * N + (N - 1 - y) * N + x) * 4; out[d] = a[s]; out[d + 1] = a[s + 1]; out[d + 2] = a[s + 2]; out[d + 3] = b[s + 3]; }
  });
  return out;
}

export function facadeMaterial(night, aniso) {
  const t = new THREE.DataArrayTexture(paint(), N, N, COUNT); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tFac = { value: t }; s.uniforms.tNoise = NOISE;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fac; varying vec2 fU; varying vec3 fT, fW, fN; flat varying float fL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfU = uv; fT = fac.rgb*fac.rgb; fL = floor(fac.a*255.+.5); fW = position; fN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 fU; varying vec3 fT, fW, fN; flat varying float fL; uniform sampler2DArray tFac; ${NOISE_GLSL}
      float fh(vec2 p){ p=fract(p*vec2(.1234,.4562)+.37); p+=dot(p,p+45.32); return fract(p.x*p.y); }`)
      .replace('#include <map_fragment>', `
      vec2 cell = floor(fU); float lay = fL; if (fL > 12.5 && fL < 13.5) { float own = fh(cell+3.); lay = own < .36 ? 13. : own < .74 ? 14. : 15.; } // fiecare și-a închis balconul cum a vrut
      vec4 fx = texture(tFac, vec3(fU, lay)); float gl = fx.a, h1 = fh(cell), h2 = fh(cell+17.), wallish = step(fL, 9.5)+step(11.5, fL);
      float dirt = .84+.16*vn(fW.xz*.11+fW.y*.05)+.1*vn(vec2((fW.x+fW.z)*1.3, fW.y*.12)); float low = mix(1., smoothstep(-.35, .9, fU.y)*.42+.58, wallish);
      vec3 wallC = fx.rgb*fT*dirt*low;
      // în spatele geamului: întuneric, o perdea sau un stor
      float cur = step(.52, h1)*(step(fL, 3.5)+step(12.5, fL))*smoothstep(.0, .02, fract(fU.y)-(.86-h2*.55)); vec3 inside = mix(fx.rgb*.42, vec3(.62,.6,.55)*(.72+.28*sin(fU.x*150.)*.4), cur*.75);
      float snowK = ${night ? 'smoothstep(.45,.8, fN.y+(vn(fW.xz*2.2)-.5)*.3)' : '0.'}; diffuseColor.rgb = mix(mix(wallC, inside, gl), vec3(.8,.83,.88), snowK); gl *= 1.-snowK;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.92, .07, gl*(1.-cur*.6));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gl*(1.-cur)*.32;')
      .replace('#include <emissivemap_fragment>', night ? `{ float shop = step(6.5,fL)*step(fL,7.5), lit = step(fL > 3.5 && fL < 5.5 ? .8 : .66, h2); lit = max(lit, shop*step(.3, h1)); vec3 warm = mix(vec3(1.,.62,.3), vec3(.85,.92,1.), step(.8, fh(cell+5.)));
        totalEmissiveRadiance += gl*lit*warm*(.16+.5*h1)*(.55+.45*fract(fU.y))*mix(1.,2.1,shop)*(1.-cur*.35);
        // lumina stâlpilor pe partea de jos a fațadelor
        totalEmissiveRadiance += (1.-gl)*diffuseColor.rgb*vec3(1.,.86,.66)*.05*exp(-max(fU.y,0.)*.75)*(.4+.6*vn(fW.xz*.045)); }` : '');
  };
  return m;
}
