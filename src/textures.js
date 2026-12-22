// Texturi desenate din cod: fum, bannere și unelte comune. Fotografiile stau în assets/.
import * as THREE from 'three';

export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Zgomot periodic pe n×n cu celule de mărimea n/f. */
function tileNoise(n, f, rand) {
  const g = new Float32Array(f * f).map(rand), o = new Float32Array(n * n), k = f / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x * k, v = y * k, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    const i1 = (i + 1) % f, j1 = (j + 1) % f;
    o[y * n + x] = (g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b;
  }
  return o;
}

function toTex(n, fn, srgb, aniso) {
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const c = fn(i); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = c[3] ?? 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

function canvas(w, h, draw, mip = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = mip; t.anisotropy = 4; return t;
}
export { canvas as canvasTexture };

/** Zgomot comun pentru shadere: o citire de textură în locul a patru calcule de hash. */
const noise = (() => { const r = rng(77), d = new Uint8Array(256 * 256).map(() => r() * 256), t = new THREE.DataTexture(d, 256, 256, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
export const NOISE = { value: noise };
export const NOISE_GLSL = `uniform sampler2D tNoise; float vn(vec2 p){ vec2 i=floor(p), f=p-i; return texture2D(tNoise,(i+f*f*(3.-2.*f)+.5)/256.).r; }`;

export function smokeTexture() {
  const n = 128, r = rng(21), a = tileNoise(n, 4, r), b = tileNoise(n, 8, r), c = tileNoise(n, 16, r);
  return toTex(n, (i) => {
    const x = (i % n) / n * 2 - 1, y = ((i / n) | 0) / n * 2 - 1, d = Math.hypot(x, y), q = a[i] * 0.5 + b[i] * 0.32 + c[i] * 0.18;
    const v = Math.max(0, Math.min(1, (1 - d) * 1.7)) * Math.max(0, Math.min(1, q * 1.9 - 0.32 + (1 - d) * 0.35)); return [255, 255, 255, 255 * v];
  }, false, 1);
}

export function bannerTexture() {
  const words = [['DRIFT ARENA', '#b3140f', '#fff'], ['E30 LEGENDS', '#0d1b3a', '#fff'], ['OVERSTEER', '#f0b400', '#111'], ['TOUGE CLUB', '#f4f4f2', '#b3140f'], ['SIDEWAYS', '#111315', '#f0b400'], ['ANVELOPE & FUM', '#0f5a3a', '#fff']];
  return canvas(2048, 64, (g) => words.forEach(([w, bg, fg], i) => { const x = i * 2048 / 6; g.fillStyle = bg; g.fillRect(x, 0, 2048 / 6 + 1, 64); g.fillStyle = fg; g.font = 'italic 900 40px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(w, x + 1024 / 6, 34, 300); }));
}
