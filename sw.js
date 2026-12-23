// Ține jocul în memorie ca să pornească și fără internet; versiunile noi se iau din rețea când există conexiune.
const CACHE = 'drift-e30-v32';
const FILES = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'vendor/three.module.min.js',
  ...['sky.jpg', 'asphalt.jpg', 'asphalt_n.jpg', 'grass.jpg', 'dirt.jpg', 'bark_oak.jpg', 'bark_pine.jpg', 'leaves.webp', 'fir.webp', 'blades.webp', 'snow.jpg', 'snow_n.webp', 'pack_n.jpg'].map((f) => `assets/${f}`),
  'assets/ui/cars/m3.webp', 'assets/ui/cars/r34.webp', ...['topraisar', 'agigea', 'industriala', 'mamaia', 'constanta'].map((f) => `assets/ui/${f}.webp`), 'assets/city/constanta.json', ...['industriala', 'topraisar', 'agigea', 'mamaia'].map((f) => `assets/city/${f}.json`), 'assets/sound/motor.mp3',
  ...['human.bin', 'skin.webp', 'jacket.webp', 'jacket_n.webp', 'shoes.webp', 'hair.webp', 'eyes.webp', 'brows.webp', 'lashes.webp'].map((f) => `assets/human/${f}`),
  ...['car.bin', ...['paint_ao', 'lens', 'lens_n', 'tail_e', 'lamp', 'emblems', 'rim', 'rim_n', 'rim_orm', 'tire', 'tire_n', 'brake', 'brake_n', 'caliper'].map((f) => f + '.webp')].map((f) => `assets/car/${f}`),
  ...['car.bin', ...['mesh', 'tail', 'lens', 'lens_n', 'emblems', 'tire'].map((f) => f + '.webp')].map((f) => `assets/r34/${f}`),
  ...['golf4', 'e46', 'e36', 'e90', 'f30', 'a4', 'e92'].flatMap((f) => [`assets/ui/cars/${f}.webp`, `assets/${f}/car.bin`]), ...['tail', 'tire', 'emblems'].map((f) => `assets/e36/${f}.webp`), ...['tail', 'tire', 'emblems', 'badge2'].map((f) => `assets/e46/${f}.webp`),
  ...['main', 'geo', 'car', 'r34', 'fleet', 'street', 'physics', 'textures', 'world', 'maps', 'story', 'tuning', 'shop', 'looks', 'city', 'facades', 'landmarks', 'traffic', 'strip', 'drag', 'life', 'human', 'fx', 'film', 'audio', 'input', 'net', 'duo', 'friends'].map((f) => `src/${f}.js`),
  ...['golf4', 'e46', 'e36', 'e90', 'f30', 'a4'].flatMap((f) => [`assets/ui/cars/${f}.webp`, `assets/${f}/car.bin`]), ...['tail', 'tire', 'emblems'].map((f) => `assets/e36/${f}.webp`), ...['tail', 'tire', 'emblems', 'badge2'].map((f) => `assets/e46/${f}.webp`),
  ...['main', 'geo', 'car', 'r34', 'fleet', 'street', 'physics', 'textures', 'world', 'maps', 'story', 'tuning', 'shop', 'looks', 'city', 'facades', 'landmarks', 'traffic', 'strip', 'drag', 'route', 'tour', 'life', 'human', 'fx', 'film', 'audio', 'input', 'net', 'duo', 'friends'].map((f) => `src/${f}.js`),
  ...['utils/BufferGeometryUtils', 'geometries/RoundedBoxGeometry', 'postprocessing/EffectComposer', 'postprocessing/RenderPass', 'postprocessing/Pass', 'postprocessing/MaskPass', 'postprocessing/ShaderPass', 'postprocessing/UnrealBloomPass', 'shaders/CopyShader', 'shaders/LuminosityHighPassShader'].map((f) => `vendor/jsm/${f}.js`)];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('drift-e30-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // rețeaua întâi, ca fișierele să fie mereu din aceeași versiune; fără semnal, memoria locală
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000), r = await fetch(e.request, { signal: ctl.signal, cache: 'no-cache' }); clearTimeout(t);
      if (r.ok) c.put(e.request, r.clone()); return r;
    } catch { return (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || Response.error(); }
  })());
});
