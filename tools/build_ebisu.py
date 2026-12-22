#!/usr/bin/env python3
"""Pregătește mapa Ebisu (cursul de sud, Minami) din date reale și scrie src/ebisu.js.

Traseul, clădirile și iarba vin din OpenStreetMap (extras în tools/ebisu_osm.json), relieful din plăcile de altitudine
Terrarium (Mapzen/Tilezen, în Japonia după GSI). Rulare: pip install numpy pillow && python3 tools/build_ebisu.py
"""
import io, json, math, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(HERE, 'ebisu_osm.json')))
LON0, LAT0, ZOOM = 140.370976, 37.642603, 15   # centrul mapei
KX, KY = math.cos(math.radians(LAT0)) * 111320, 110990
MAX_GRADE = 0.11                               # panta maximă pe pistă; datele de 10 m prind și taluzul de lângă drum
xz = lambda p: ((p[0] - LON0) * KX, -(p[1] - LAT0) * KY)   # metri: x spre est, z spre sud


def tile_xy(lon, lat):
    n = 2 ** ZOOM
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def load_dem():
    tx, ty = (int(v) for v in tile_xy(LON0, LAT0)); X, Y = tx - 1, ty - 1
    def get(a):
        u = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{X + a[0]}/{Y + a[1]}.png'
        m = np.array(Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=60).read())).convert('RGB')).astype(np.float32)
        return m[..., 0] * 256 + m[..., 1] + m[..., 2] / 256 - 32768
    with ThreadPoolExecutor(9) as ex: t = list(ex.map(get, [(i, j) for j in range(3) for i in range(3)]))
    return X, Y, np.vstack([np.hstack(t[j * 3:j * 3 + 3]) for j in range(3)])


TX, TY, E = load_dem()
def dem(x, z):
    a, b = tile_xy(LON0 + x / KX, LAT0 - z / KY); a = (a - TX) * 256 - .5; b = (b - TY) * 256 - .5
    i = min(E.shape[1] - 2, max(0, int(a))); j = min(E.shape[0] - 2, max(0, int(b))); a -= i; b -= j
    return float((E[j, i] * (1 - a) + E[j, i + 1] * a) * (1 - b) + (E[j + 1, i] * (1 - a) + E[j + 1, i + 1] * a) * b)


def split(P, step=12):
    o = []
    for a, b in zip(P, P[1:]):
        n = max(1, math.ceil(math.dist(a, b) / step)); o += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
    return o + [P[-1]]


def heights(P):
    """Altitudinea de-a lungul buclei: netezită și cu panta limitată."""
    n = len(P); s = [0]
    for i in range(n): s.append(s[-1] + math.dist(P[i], P[(i + 1) % n]))
    L = s[-1]; m = int(L / 2); ds = L / m; q = np.arange(m) * ds
    x = np.interp(q, s, [p[0] for p in P] + [P[0][0]]); z = np.interp(q, s, [p[1] for p in P] + [P[0][1]])
    h = np.array([dem(a, b) for a, b in zip(x, z)])
    k = np.exp(-(((np.arange(m) + m // 2) % m - m // 2) * ds / 14) ** 2 / 2); k /= k.sum(); f = np.fft.rfft
    blur = lambda v: np.fft.irfft(f(v) * f(k), m)
    h = blur(h)
    for _ in range(4000):
        d = np.roll(h, -1) - h; e = d - np.clip(d, -MAX_GRADE * ds, MAX_GRADE * ds)
        if abs(e).max() < 1e-3: break
        h += e * .45; h -= np.roll(e, 1) * .45
    h = blur(h); g = np.abs(np.roll(h, -1) - h) / ds
    print(f'bucla {L:.0f} m, altitudine {h.min():.1f}..{h.max():.1f} m, panta maximă {g.max() * 100:.1f}%')
    return [float(np.interp(v, np.append(q, L), np.append(h, h[0]))) for v in s[:-1]]


W = {k: [xz(p) for p in v] for k, v in D['piste'].items()}
low, inner, link, upper, cut = (W[k] for k in ('119769647', '1577098635', '1577098634', '1577098633', '1577098636'))
near = lambda a, b: math.dist(a, b) < 1
loop, wid = [], []
for path, w in ((low, 5.6), (inner, 5.2), (link, 5.8), (upper, 7.2)):
    if loop and not near(loop[-1], path[0]): path = path[::-1]
    assert not loop or near(loop[-1], path[0]), 'bucăți care nu se leagă'
    P = split(path); P = P[1:] if loop else P; loop += P; wid += [w] * len(P)
assert near(loop[0], loop[-1]); loop.pop(); wid.pop()
H = heights(loop); base = min(H)
at = lambda p: min(range(len(loop)), key=lambda i: math.dist(loop[i], p))
C = split(cut); ha, hb = H[at(C[0])], H[at(C[-1])]
r1 = lambda v: round(v, 1)
data = {
    'loop': [[r1(p[0]), r1(p[1]), w, round(h - base, 2)] for p, w, h in zip(loop, wid, H)],
    'cut': [[r1(p[0]), r1(p[1]), 4.6, round(ha + (hb - ha) * i / (len(C) - 1) - base, 2)] for i, p in enumerate(C)],
    'buildings': [], 'others': [], 'roads': [],
}
for b in D['cladiri']:
    P = [xz(p) for p in b[:-1]]
    if max(math.hypot(*p) for p in P) < 330: data['buildings'].append([[r1(x), r1(z)] for x, z in P])
for o in D['alte_piste']:
    P = [xz(p) for p in o['p']]
    if min(math.hypot(*p) for p in P) < 330: data['others'].append({'w': o['w'] / 2, 'p': [[r1(x), r1(z)] for x, z in split(P, 20)]})
for o in D['drumuri']:
    P = [xz(p) for p in o]
    if min(math.hypot(*p) for p in P) < 300: data['roads'].append([[r1(x), r1(z)] for x, z in P])
# relief: 1272 x 1272 m, un punct la 12 m, în decimetri
n, st = 107, 12; T = [round((dem((i - n // 2) * st, (j - n // 2) * st) - base) * 10) for j in range(n) for i in range(n)]
data['dem'] = {'n': n, 'step': st, 'h': T}
out = os.path.join(HERE, '..', 'src', 'ebisu.js')
with open(out, 'w') as f:
    f.write('// Generat de tools/build_ebisu.py. Traseu și clădiri: © OpenStreetMap contributors (ODbL). Relief: Terrain Tiles (Mapzen), GSI Japonia.\n// Coordonate în metri (x spre est, z spre sud); loop și cut: [x, z, semilățime, înălțime].\n')
    f.write('export default ' + json.dumps(data, separators=(',', ':')) + ';\n')
print(os.path.getsize(out) // 1024, 'KB', {k: len(v) for k, v in data.items()}, 'x', min(p[0] for p in loop), max(p[0] for p in loop), 'z', min(p[1] for p in loop), max(p[1] for p in loop), 'baza', base)
