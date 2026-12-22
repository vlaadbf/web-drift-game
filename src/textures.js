// Texturi procedurale (asfalt, iarbă, frunze, fum), generate la pornire ca jocul să rămână mic și să meargă offline.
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

export function groundTextures(n, aniso) {
  const r = rng(7), a = tileNoise(n, n / 2, r), b = tileNoise(n, n / 4, r), c = tileNoise(n, n / 16, r), d = tileNoise(n, 8, r), e = tileNoise(n, n / 2, r);
  const h = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) h[i] = Math.max(0, a[i] - 0.45) * 1.3 + b[i] * 0.6 + c[i] * 0.25;
  // rgb = culoarea pietrei, a = înălțime
  const asphalt = toTex(n, (i) => { const s = 0.62 + h[i] * 0.33 + (e[i] > 0.93 ? 0.35 : 0) - (a[i] < 0.12 ? 0.2 : 0), v = 255 * Math.min(1, s * (0.86 + d[i] * 0.2)); return [v, v * 0.99, v * 0.965, h[i] * 150]; }, false, aniso);
  const normal = toTex(n, (i) => {
    const x = i % n, y = (i / n) | 0, dx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x], l = Math.hypot(dx, dy, 1.1);
    return [128 - 127 * dx / l, 128 - 127 * dy / l, 128 + 127 * 1.1 / l];
  }, false, aniso);
  const g1 = tileNoise(n, n / 2, r), g2 = tileNoise(n, n / 8, r), g3 = tileNoise(n, 6, r);
  const grass = toTex(n, (i) => { const s = 0.45 + g1[i] * 0.4 + g2[i] * 0.3, y = g3[i] * 0.6 + g2[i] * 0.4; return [255 * s * (0.4 + 0.24 * y), 255 * s * (0.52 + 0.1 * y), 255 * s * 0.24]; }, false, aniso);
  return { asphalt, normal, grass };
}

function canvas(w, h, draw, mip = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = mip; t.anisotropy = 4; return t;
}
export { canvas as canvasTexture };

export function leafTexture(kind) {
  const r = rng(kind === 'pine' ? 5 : 3);
  return canvas(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    if (kind === 'pine') {
      // ramură de brad: rămurele laterale, fiecare cu ace
      for (let i = 0; i < 46; i++) {
        const t = i / 46, y = 246 - t * 228, side = i % 2 ? 1 : -1, len = ((1 - t) * 92 + 16) * (0.75 + r() * 0.35);
        for (let j = 0; j < len; j += 1.6) {
          const x = 128 + side * j, yy = y - j * 0.42, v = 44 + r() * 52 + t * 14;
          g.strokeStyle = `rgb(${v * 0.6},${v},${v * 0.52})`; g.lineWidth = 1.7;
          for (const q of [-1, 1]) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + side * 5, yy + q * (4 + r() * 5)); g.stroke(); }
        }
      }
      g.strokeStyle = '#3a2c1d'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 256); g.lineTo(128, 14); g.stroke();
    } else for (let i = 0; i < 330; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, v = 62 + r() * 75;
      g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.fillStyle = `rgb(${v * (0.62 + r() * 0.25)},${v},${v * 0.28})`;
      g.beginPath(); g.ellipse(0, 0, 11 + r() * 5, 5 + r() * 2.5, 0, 0, 7); g.fill(); g.restore();
    }
  });
}

export function grassBladeTexture() {
  const r = rng(11);
  return canvas(128, 64, (g) => {
    for (let i = 0; i < 70; i++) { const x = r() * 128, h = 20 + r() * 42, v = 70 + r() * 70; g.fillStyle = `rgb(${v * 0.78},${v},${v * 0.34})`; g.beginPath(); g.moveTo(x - 2, 64); g.quadraticCurveTo(x, 64 - h / 2, x + (r() - 0.5) * 18, 64 - h); g.quadraticCurveTo(x + 2, 64 - h / 2, x + 2, 64); g.fill(); }
  });
}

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
