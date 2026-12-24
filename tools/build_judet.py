#!/usr/bin/env python3
"""Pregătește tot județul Constanța din date reale și scrie assets/judet: un fișier pe careu de 2048 m plus județul văzut de sus (judet.json).

Drumurile, clădirile, apele, pădurile, viile, turbinele eoliene și liniile electrice vin din Overture Maps (în cea mai mare parte OpenStreetMap),
relieful din plăcile de altitudine Terrarium. Rulare:
  pip install numpy scipy pillow shapely pyarrow && python3 tools/build_judet.py [dosar pentru datele descărcate]
Coordonatele: x spre est, z spre sud, în metri față de originea din orașul Constanța; în fișiere, în decimetri față de colțul careului,
iar șirurile de puncte păstrează doar diferența față de punctul dinainte.
"""
import io, json, math, os, random, shutil, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union

HERE = os.path.dirname(os.path.abspath(__file__)); TMP = sys.argv[1] if len(sys.argv) > 1 else '/tmp/judet'; OUT = os.path.join(HERE, '..', 'assets', 'judet')
RELEASE, BOX = '2026-12-16.0', (27.20, 43.68, 28.95, 44.85)
LON0, LAT0 = 28.648, 44.18525
KX, KY = math.cos(math.radians(LAT0)) * 111320, 111120
CH, TL, ST = 128, 2048, 16                       # latura unui pătrat, a unui careu și pasul reliefului, în metri
I0, I1, J0, J1 = -54, 6, -34, 25                 # careurile județului
X0, Z0, NI, NJ = I0 * TL, J0 * TL, I1 - I0, J1 - J0
dm = lambda v: int(round(v * 10)); T0 = time.time()
say = lambda *a: print(f'{time.time() - T0:5.0f}s', *a, flush=True)


# ---------- date ----------
def download(theme, kind):
    """Citește din fișierele publice Overture doar grupurile de rânduri care ating județul."""
    out = os.path.join(TMP, kind + '.parquet')
    if os.path.exists(out): return out
    import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY')); W, S, E, N = BOX
    files = [f.path for f in s3.get_file_info(fs.FileSelector(f'overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}')) if f.path.endswith('.parquet')]
    def scan(path):
        f = pq.ParquetFile(path, filesystem=s3); m = f.metadata; ix = {m.schema.column(i).path: i for i in range(m.num_columns)}; L = []
        st = lambda g, c: m.row_group(g).column(ix['bbox.' + c]).statistics
        for g in range(m.num_row_groups):
            if not (st(g, 'xmin').min < E and st(g, 'xmax').max > W and st(g, 'ymin').min < N and st(g, 'ymax').max > S): continue
            t = f.read_row_group(g); b = lambda c: pc.struct_field(t['bbox'], c)
            L.append(t.filter(pc.and_(pc.and_(pc.less(b('xmin'), E), pc.greater(b('xmax'), W)), pc.and_(pc.less(b('ymin'), N), pc.greater(b('ymax'), S)))))
        return pa.concat_tables(L) if L else None
    with ThreadPoolExecutor(12) as ex: L = [t for t in ex.map(scan, files) if t is not None and t.num_rows]
    os.makedirs(TMP, exist_ok=True); pq.write_table(pa.concat_tables(L, promote_options='permissive'), out); return out


def rows(theme, kind, cols):
    import pyarrow.parquet as pq
    L = pq.read_table(download(theme, kind), columns=['geometry', 'names', *cols]).to_pylist()
    G = shapely.transform(shapely.from_wkb([r.pop('geometry') for r in L]), lambda c: np.column_stack(((c[:, 0] - LON0) * KX, (LAT0 - c[:, 1]) * KY)))
    for r, g in zip(L, G): r['g'] = g; r['name'] = (r['names'] or {}).get('primary')
    return L


def polys(g):
    if g is None or g.is_empty: return []
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon']
whole = lambda g: g if g.is_valid else g.buffer(0)
isP = lambda g: g.geom_type in ('Polygon', 'MultiPolygon')

segs = rows('transportation', 'segment', ['subtype', 'class', 'subclass', 'connectors', 'road_flags', 'rail_flags', 'road_surface', 'level_rules', 'access_restrictions', 'routes', 'speed_limits', 'sources'])
water = rows('base', 'water', ['class']); land = rows('base', 'land', ['class']); use = rows('base', 'land_use', ['class']); infra = rows('base', 'infrastructure', ['class', 'source_tags'])
county = max((r for r in rows('divisions', 'division_area', ['region', 'subtype']) if r['region'] == 'RO-CT' and r['subtype'] == 'region'), key=lambda r: r['g'].area)['g']
divs = [r for r in rows('divisions', 'division', ['subtype', 'class', 'population']) if county.contains(r['g'])]; places = [r for r in divs if r['subtype'] == 'locality']; quarters = [r for r in divs if r['subtype'] in ('macrohood', 'neighborhood')]
say('citit', len(segs), 'segmente')

# ---------- ape ----------
WET = [r for r in water if isP(r['g']) and r['class'] in ('ocean', 'lake', 'dock', 'pond', 'water', 'river', 'canal', 'reservoir', 'lagoon', 'salt_pond', 'basin')]
FRAME = box(X0 - 400, Z0 - 400, X0 + NI * TL + 400, Z0 + NJ * TL + 400)
sea = [p for p in polys(unary_union([whole(r['g']) for r in WET]).intersection(FRAME).simplify(0.6)) if p.area > 400]
ocean = [p for r in WET if r['class'] == 'ocean' for p in polys(whole(r['g']))]
bridged = lambda r: [f['between'] or [0, 1] for f in (r['road_flags'] or r['rail_flags'] or []) if 'is_bridge' in f['values']]
SEA = STRtree(sea); OC = unary_union(ocean); shapely.prepare(OC)
SEAF = [p.representative_point().within(OC) or p.intersection(OC).area > 1e6 for p in sea]
sand = [r['g'] for r in land if r['class'] in ('beach', 'sand') and isP(r['g'])]
NX, NZ = NI * TL // ST + 1, NJ * TL // ST + 1

def raster(L, scale=ST, fill=None, dtype='L'):
    """Desenează poligoanele pe o imagine a județului, un pixel la `scale` metri."""
    im = Image.new('I' if dtype == 'I' else 'L', (NI * TL // scale + 1, NJ * TL // scale + 1)); d = ImageDraw.Draw(im); q = lambda r: [((x - X0) / scale, (z - Z0) / scale) for x, z in r.coords]
    for n, g in enumerate(L):
        for p in polys(whole(g)):
            d.polygon(q(p.exterior), fill=fill[n] if fill else 255)
            for r in p.interiors: d.polygon(q(r), fill=0)
    return np.array(im)

# ---------- relief ----------
ZOOM = 13
def tile_xy(lon, lat):
    n = 2 ** ZOOM; return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n
def load_dem():
    c = os.path.join(TMP, f'dem{ZOOM}.npy'); a, b = tile_xy(LON0 + X0 / KX, LAT0 - Z0 / KY), tile_xy(LON0 + (X0 + NI * TL) / KX, LAT0 - (Z0 + NJ * TL) / KY); X, Y, X1, Y1 = int(a[0]), int(a[1]), int(b[0]), int(b[1])
    if os.path.exists(c): return X, Y, np.load(c)
    def get(q):
        u = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{q[0]}/{q[1]}.png'
        for k in range(4):
            try: m = np.array(Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=60).read())).convert('RGB')).astype(np.float32); return m[..., 0] * 256 + m[..., 1] + m[..., 2] / 256 - 32768
            except OSError: time.sleep(2 ** k)
        raise SystemExit('relief lipsă ' + u)
    with ThreadPoolExecutor(24) as ex: t = list(ex.map(get, [(i, j) for j in range(Y, Y1 + 1) for i in range(X, X1 + 1)]))
    w = X1 - X + 1; D = np.vstack([np.hstack(t[j * w:j * w + w]) for j in range(Y1 - Y + 1)]); np.save(c, D); return X, Y, D
TX, TY, D = load_dem()
gx, _ = tile_xy(LON0 + (X0 + np.arange(NX) * ST) / KX, LAT0); _, gz = tile_xy(LON0, LAT0 - (Z0 + np.arange(NZ) * ST) / KY)
G = ndimage.map_coordinates(D, np.meshgrid((gz - TY) * 256 - .5, (gx - TX) * 256 - .5, indexing='ij'), order=1, mode='nearest').astype(np.float32); del D
say('relief', G.shape, G.min(), G.max())
wid = raster(sea, fill=[n + 1 for n in range(len(sea))], dtype='I'); wet = wid > 0
# nivelul apei: marea la 0; în rest mediana reliefului din apropiere, netezită de-a lungul apei
WL = np.zeros((NZ, NX), np.float32); M = np.zeros((NZ, NX), np.float32); C = M.copy()
salt = np.isin(wid, [n + 1 for n, s in enumerate(SEAF) if s]); fresh = wet & ~salt
for n, s in enumerate(SEAF):
    if s: continue
    a, b, c, d = sea[n].bounds; J = slice(max(0, int((b - Z0) / ST)), int((d - Z0) / ST) + 2); I = slice(max(0, int((a - X0) / ST)), int((c - X0) / ST) + 2); m = wid[J, I] == n + 1; g = G[J, I]
    if not m.any(): continue
    if max(c - a, d - b) < 6000: v = np.full(m.shape, max(0, float(np.percentile(g[m], 40))), np.float32)
    else:      # ape lungi (Dunărea, canalul): nivelul coboară lin
        k = ndimage.uniform_filter; s1 = 95; g2 = np.minimum(g, np.percentile(g[m], 90)); f = m.astype(np.float32); v = np.maximum(0, k(g2 * f, s1) / np.maximum(k(f, s1), 1e-4)); v = k(v * f, s1) / np.maximum(k(f, s1), 1e-4)
    WL[J, I][m] = v[m]
near = ndimage.distance_transform_edt(~wet, return_distances=False, return_indices=True); WN = WL[near[0], near[1]]; SN = salt[near[0], near[1]]; del near
# distanța până la mal: exactă lângă apă, aproximativă în rest
ds = ndimage.distance_transform_edt(~wet).astype(np.float32) * ST; q = np.argwhere((ds < 60) & ~ndimage.binary_erosion(wet, iterations=2)); P = shapely.points(X0 + q[:, 1] * ST, Z0 + q[:, 0] * ST)
def nearest_d(tree, P): return tree.query_nearest(P, return_distance=True, all_matches=False)[1]
ds[q[:, 0], q[:, 1]] = nearest_d(SEA, P)
wetx = np.zeros(len(P), bool); wetx[SEA.query(P, 'within')[0]] = True; ds[q[:, 0], q[:, 1]] = np.where(wetx, 0, np.maximum(ds[q[:, 0], q[:, 1]], .01))
say('ape', len(sea))
# satelitul vede și acoperișurile: netezim, dar numai peste uscat, ca faleza să nu coboare în mare
W = (ds > 0).astype(np.float32); B2 = lambda A: ndimage.gaussian_filter(A, 1.7, truncate=3, mode='nearest')
H = B2(np.clip(G, 0, 600) * W) / np.maximum(B2(W), 1e-3); LOW = np.where(SN, 1.6, WN + 0.9)
bank = np.where(SN, 1.8, WN + 1.1)
H = np.where(ds < 200, np.maximum(H, LOW), np.maximum(H, 1.2)); H = np.where(ds < 90, bank + (H - bank) * np.clip((ds - 8) / 82, 0, 1), H).astype(np.float32); keepH = np.where(ds < 200, LOW, -9).astype(np.float32)
for _ in range(110):    # panta maximă, ca drumurile să rămână de condus
    m = 0.13 * ST
    for ax in (0, 1):
        q = np.diff(H, axis=ax); x = q - np.clip(q, -m, m); H[tuple(slice(None, -1) if a == ax else slice(None) for a in (0, 1))] += x * .4; H[tuple(slice(1, None) if a == ax else slice(None) for a in (0, 1))] -= x * .4
H = np.where(ds > 0, np.maximum(H, keepH), H)
# la plajă uscatul coboară lin sub apă; în rest malul e un cheu sau o taluză
dn = ndimage.distance_transform_edt(raster(sand) == 0) * ST; q = np.argwhere(dn < 48); SD = STRtree([p for g in sand for p in polys(whole(g))]); dn = np.full(H.shape, 99., np.float32); dn[q[:, 0], q[:, 1]] = nearest_d(SD, shapely.points(X0 + q[:, 1] * ST, Z0 + q[:, 0] * ST))
H = np.where(dn < 14, np.where(ds > 0, np.minimum(H, WN + .1 + ds * .035), WN - .9), H)
H = np.where((ds == 0) & (dn >= 14), WN - 2.2 + np.where(salt, 4., 0), H).astype(np.float32)   # sub apă; la mare fundul e ascuns de cheu
del G, W, M, C
def ground(x, z):
    u, v = (np.asarray(x) - X0) / ST, (np.asarray(z) - Z0) / ST; i, j = np.clip(u.astype(int), 0, NX - 2), np.clip(v.astype(int), 0, NZ - 2); a, b = u - i, v - j
    return np.where(a + b <= 1, H[j, i] + (H[j, i + 1] - H[j, i]) * a + (H[j + 1, i] - H[j, i]) * b, H[j + 1, i + 1] + (H[j + 1, i] - H[j + 1, i + 1]) * (1 - a) + (H[j, i + 1] - H[j + 1, i + 1]) * (1 - b))
def level(x, z): j, i = int(np.clip(round((z - Z0) / ST), 0, NZ - 1)), int(np.clip(round((x - X0) / ST), 0, NX - 1)); return float(WN[j, i]), float(ds[j, i])
say('relief gata', H.min(), H.max(), 'panta', np.abs(np.diff(H, axis=0)).max() / ST)

# ---------- careurile ----------
SHORE = unary_union(ocean); GRID = [['.'] * NI for _ in range(NJ)]
for j in range(NJ):
    for i in range(NI):
        b = box(X0 + i * TL, Z0 + j * TL, X0 + (i + 1) * TL, Z0 + (j + 1) * TL)
        if SHORE.contains(b): GRID[j][i] = 's' if b.centroid.x < 14000 + (b.centroid.y < -30000) * 20000 else '.'
        elif county.intersects(b): GRID[j][i] = 'x'
tiles = [(i, j) for j in range(NJ) for i in range(NI) if GRID[j][i] == 'x']; TS = set(tiles); inmap = lambda x, z: (int((x - X0) // TL), int((z - Z0) // TL)) in TS
say('careuri', len(tiles))

# ---------- clădiri ----------
LAND = {'Cazinoul Constanța': 1, 'Moscheea Carol I': 2, 'Catedrala Ortodoxă „Sfinții Apostoli Petru și Pavel”': 3, 'Muzeul de Istorie Națională și Arheologie': 4}
xz = lambda x, y: ((x - LON0) * KX, (LAT0 - y) * KY)
peninsula = Polygon([xz(*p) for p in ((28.6525, 44.1790), (28.6660, 44.1790), (28.6680, 44.1690), (28.6575, 44.1690), (28.6520, 44.1750))]); shapely.prepare(peninsula)
CITY = box(-6500, -9500, 3000, 4500)              # Constanța cu Mamaia și Palazu
TOWNS = [(r['g'].x, r['g'].y, 3600 if r['class'] == 'city' else 2400) for r in places if r['class'] in ('city', 'town')]
urban = lambda x, z: CITY.bounds[0] < x < CITY.bounds[2] and CITY.bounds[1] < z < CITY.bounds[3] or any(math.hypot(x - a, z - b) < r for a, b, r in TOWNS)
B = []
for r in rows('buildings', 'building', ['subtype', 'class', 'height', 'num_floors', 'is_underground']):
    if r['is_underground'] or r['class'] in ('roof', 'shed', 'greenhouse', 'bunker', 'kiosk', 'hut'): continue
    r.pop('names'); g = r.pop('g')
    for p in polys(whole(g)):
        if p.area >= 14 and inmap(*p.centroid.coords[0]): B.append({'p': p, 'r': r, 'lm': LAND.get(r['name'], 0) if CITY.contains(p) else 0})
for r in infra:
    if r['class'] in ('storage_tank', 'silo', 'gasometer') and isP(r['g']): B += [{'p': p, 'r': {'class': 'tank', 'subtype': None, 'height': None, 'num_floors': None, 'name': None}, 'lm': 0} for p in polys(whole(r['g'])) if p.area > 20 and inmap(*p.centroid.coords[0])]
for lon, lat, k in ((28.45288, 44.01060, 5), (28.45406, 44.01055, 6)):      # biserica și geamia din Topraisar
    q = Point(xz(lon, lat)); b = min((b for b in B if b['p'].area > 100 and b['p'].distance(q) < 60), key=lambda b: b['p'].centroid.distance(q)); b['lm'] = k
B = [b for b in B if not (b['r']['subtype'] == 'religious' and b['p'].area < 60 and b['p'].distance(Point(xz(28.45287, 44.01081))) < 12)]      # clopotnița e desenată odată cu biserica
say('clădiri', len(B)); BT = STRtree([b['p'] for b in B])
# cât de construit e fiecare pătrat, 0..1
dens = np.zeros((NJ * 16, NI * 16), np.float32); c = shapely.get_coordinates(shapely.centroid([b['p'] for b in B])); np.add.at(dens, (((c[:, 1] - Z0) // CH).astype(int), ((c[:, 0] - X0) // CH).astype(int)), np.minimum(shapely.area([b['p'] for b in B]), 2500))
dens = np.clip(ndimage.uniform_filter(dens, 3) / CH ** 2 * 14, 0, 1)

# ---------- drumuri ----------
#        semilățime cu dublu sens, cu sens unic, rang
ROAD = {'motorway': (5.6, 5.6, 6), 'trunk': (4.6, 4.8, 5), 'primary': (4.4, 4.8, 5), 'secondary': (3.8, 4.2, 4), 'tertiary': (3.4, 3.4, 3), 'residential': (3, 2.8, 2), 'unclassified': (3, 2.8, 2), 'living_street': (2.9, 2.7, 2), 'service': (2.3, 2.1, 1), 'unknown': (2.3, 2.1, 1), 'pedestrian': (2.6, 2.6, 0), 'track': (1.7, 1.7, 0)}
WIDE = {'primary': (7, 5.2), 'secondary': (6.4, 4.6), 'tertiary': (4.6, 3.8), 'residential': (3.3, 3), 'unclassified': (3.3, 3), 'living_street': (3, 2.8)}   # în orașe
def cut(cs):
    """Taie o linie la marginile careurilor."""
    out, cur = [], [cs[0]]
    for a, b in zip(cs, cs[1:]):
        t = sorted({(k * TL - a[u]) / (b[u] - a[u]) for u in (0, 1) if a[u] != b[u] for k in range(math.ceil(min(a[u], b[u]) / TL), math.floor(max(a[u], b[u]) / TL) + 1)} - {0, 1})
        for q in t:
            if not 1e-6 < q < 1 - 1e-6: continue
            p = (a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q); cur.append(p); out.append(cur); cur = [p]
        cur.append(b)
    out.append(cur); return out
mid = lambda g: g.interpolate(.5, normalized=True).coords[0]
TAGS = json.load(open(os.path.join(TMP, 'osm_tags.json')))      # etichetele OpenStreetMap ale drumurilor mari (tools/osm_tags.py)
def lanes(r, u, one, rev):
    """Câte benzi are drumul în dreptul fracției u și câte merg în sensul liniei; 0 unde nu se știe."""
    w = [s['record_id'].split('@')[0][1:] for s in r['sources'] or [] if (s['record_id'] or '')[:1] == 'w' and (not s['between'] or s['between'][0] <= u <= s['between'][1])]
    t = next((TAGS[k] for k in w if k in TAGS), {}); n = lambda k: int(t[k]) if t.get(k, '').isdigit() else 0
    a = min(n('lanes'), 8); f, b = n('lanes:forward'), n('lanes:backward')
    if one: return a, a
    if a < 2: return 0, 0
    f = f or (a - b if b else a // 2); f = min(max(f, 1), a - 1); return a, a - f if rev else f
raw, rails = [], []
for r in segs:
    if r['g'].geom_type != 'LineString': continue
    rail = r['subtype'] == 'rail'
    if rail and (r['class'] not in ('standard_gauge', 'unknown') or any(set(f['values']) & {'is_disused', 'is_abandoned', 'is_tunnel', 'is_under_construction'} for f in r['rail_flags'] or [])): continue
    if not rail and (r['subtype'] != 'road' or r['class'] not in ROAD): continue
    if any((q['value'] or 0) < 0 for q in r['level_rules'] or []) and not bridged(r): continue
    one = 0
    for a in r['access_restrictions'] or []:
        w = a.get('when') or {}
        if a['access_type'] == 'denied' and w.get('heading') and not w.get('mode') and not w.get('using') and not a.get('between'): one = 1 if w['heading'] == 'backward' else -1
    if r['class'] == 'motorway' and not one: one = 1
    fl = lambda s: s if one >= 0 else 1 - s
    line = r['g'] if one >= 0 else r['g'].reverse(); cs = sorted((fl(c['at']), c['connector_id']) for c in r['connectors']); br = [sorted((fl(a), fl(b))) for a, b in bridged(r)]; N = {round(a, 7): i for a, i in cs}
    if line.length * max(b - a for a, b in br) < 7 if br else False: br = []
    for a, b in br:
        for v in (a, b):
            if min(abs(v - k) for k in N) * line.length > 1.5: N[round(v, 7)] = f'{cs[0][1]}{r["class"]}{v}'
    at = sorted(N); ref = next((q['ref'] for q in sorted(r['routes'] or [], key=lambda q: (not (q['ref'] or 'E').startswith(('A', 'D')), q['ref'] or '')) if q['ref']), '')
    lim = [q for q in r['speed_limits'] or [] if q['max_speed']]
    surf = (r['road_surface'] or [{}])[0].get('value') in ('dirt', 'gravel', 'unpaved')
    for a, b in zip(at, at[1:]):
        g = substring(line, a, b, normalized=True)
        if g.geom_type != 'LineString' or g.length < 0.5: continue
        vl = next((int(q['max_speed']['value']) for q in lim if not q['between'] or q['between'][0] <= fl((a + b) / 2) <= q['between'][1]), 0); isb = any(x - 1e-4 <= (a + b) / 2 <= y + 1e-4 for x, y in br); L = cut(list(g.coords))
        for n, c in enumerate(L):
            g = LineString(c)
            if g.length < .05 or not inmap(*mid(g)): continue
            (rails if rail else raw).append({'g': g, 'c': r['class'], 'sub': r['subclass'], 'one': abs(one), 'a': N[a] if n == 0 else f'{N[a]}|{N[b]}|{n}', 'b': N[b] if n == len(L) - 1 else f'{N[a]}|{N[b]}|{n + 1}', 'n': r['name'] or '', 'ref': ref, 'vl': vl, 'br': isb, 'dirt': surf or r['class'] == 'track', 'ln': (0, 0) if rail else lanes(r, fl((a + b) / 2), one, one < 0)})
say('muchii', len(raw), 'cale ferată', len(rails))

def widen(k):
    """Lățimea fiecărei străzi; clădirile care ating carosabilul o îngustează, iar trecerile pe sub clădiri dispar."""
    out = []
    for n in range(k, len(raw), 16):
        e = raw[n]; w0, w1, rank = ROAD[e['c']]; x, z = mid(e['g']); u = urban(x, z)
        if u and e['c'] in WIDE and (CITY.contains(Point(x, z)) or rank < 4): w0, w1 = WIDE[e['c']]
        w = w1 if e['one'] else w0
        n_, wide = e['ln'][0], 3.5 if rank > 3 and not u else 3.25      # lățimea reală: benzi plus acostament sau rigolă
        if n_ and rank > 2: w = n_ * wide / 2 + (1.5 if rank > 5 else .75 if rank > 3 and not u else .4) + (1 if n_ == 1 else 0)
        elif e['sub'] == 'link': w = 3.2 if e['one'] else 4
        if e['sub'] in ('driveway', 'alley'): w = 1.9
        hit = [B[int(i)]['p'] for i in BT.query(e['g'].buffer(w + 1.2))] if not e['br'] else []
        if any(p.intersection(e['g']).length > 1.5 for p in hit) and rank < 2: continue
        d = min([p.distance(e['g']) for p in hit] or [99]); near = len(BT.query(e['g'].buffer(45))) if rank else 0
        out.append((n, round(max(min(w, d - 0.9), 2.6 if rank > 1 else 1.5), 1), rank, bool(u or near > max(1, e['g'].length / 70))))
    return out
with Pool(4) as pool: W = [t for L in pool.map(widen, range(16), 1) for t in L]
E = []
for n, w, k, live in sorted(W): e = raw[n]; e.update(w=w, k=k, live=live); E.append(e)
deg = {}
for e in E:
    for k in 'ab': deg.setdefault(e[k], []).append(e)
say('străzi', len(E), round(sum(e['g'].length for e in E) / 1000), 'km'); del raw

# ---------- poduri ----------
def settle(S, top):
    """Unde rampa se leagă de un drum de pe pământ, coboară lin exact până la el, fără prag."""
    flat = {n for e in S if 'y' not in e for n in (e['a'], e['b'])}
    for e in S:
        if 'y' not in e: continue
        c = list(e['g'].coords); L = e['g'].length; d = 0; B = min(28, L * .9)
        for i, p in enumerate(c):
            if i: d += math.dist(c[i - 1], p)
            for n, t in ((e['a'], d), (e['b'], L - d)):
                if n in flat and t < B: q = c[0] if n == e['a'] else c[-1]; e['y'][i] -= (top[n] - float(ground(*q)) - .05) * (1 - t / B) ** 2 * (1 + 2 * t / B)


def decks(E, slope, top):
    """Înălțimea podurilor: drept între capete, ridicat cât să treacă peste apă sau peste alt drum, cu rampe pe drumurile legate de el."""
    adj, D0 = {}, {}
    for e in E:
        for k in 'ab': adj.setdefault(e[k], []).append(e)
    seen = set(); lift = {}
    gy = lambda p: float(ground(*p))
    for s in E:
        if not s['br'] or id(s) in seen: continue
        chain, todo = [], [s]; seen.add(id(s))
        while todo:
            e = todo.pop(); chain.append(e)
            for k in 'ab':
                for f in adj[e[k]]:
                    if f['br'] and id(f) not in seen: seen.add(id(f)); todo.append(f)
        nodes = {}
        for e in chain: nodes[e['a']] = e['g'].coords[0]; nodes[e['b']] = e['g'].coords[-1]
        free = {n for n in nodes if any(not f['br'] for f in adj[n]) or len(adj[n]) == 1}; hi = {n: gy(p) for n, p in nodes.items()}
        for n, p in nodes.items():
            l, d = level(*p)
            if d < 30: hi[n] = max(hi[n], l + 2)
        if free:
            for n in nodes:
                if n not in free: hi[n] = sum(hi[f] for f in free) / len(free)
            for _ in range(300):
                for n in nodes:
                    if n in free: continue
                    t = [(hi[e['b'] if e['a'] == n else e['a']], 1 / max(e['g'].length, .1)) for e in chain if n in (e['a'], e['b'])]; hi[n] = sum(a * b for a, b in t) / sum(b for a, b in t)
        need = 0
        for e in chain:
            L = e['g'].length; e['lin'] = (hi[e['a']], hi[e['b']])
            for i in range(int(L // 6) + 1):
                p = e['g'].interpolate(i * 6 + 1).coords[0]; l, d = level(*p); h = hi[e['a']] + (hi[e['b']] - hi[e['a']]) * min(1, (i * 6 + 1) / L)
                if d == 0: need = max(need, l + 4.5 - h)
            for k in XT.query(e['g'], 'crosses'):
                f = XE[int(k)]
                if f['br'] or f is e or {f['a'], f['b']} & {e['a'], e['b']}: continue
                q = e['g'].intersection(f['g']).representative_point().coords[0]; t = e['g'].project(Point(q)) / L; need = max(need, gy(q) + (5.3 if f.get('k', 5) else 2.6) - (hi[e['a']] + (hi[e['b']] - hi[e['a']]) * t))
        need = min(need, top)
        for n in nodes: lift[n] = max(lift.get(n, 0), need)
    import heapq
    Q = [(-v, n) for n, v in lift.items() if v > .3]; heapq.heapify(Q); fixed = dict(lift)
    while Q:
        v, n = heapq.heappop(Q); v = -v
        if v < fixed.get(n, 0) - 1e-6: continue
        for e in adj[n]:
            m = e['b'] if e['a'] == n else e['a']; u = v if e['br'] else v - slope * e['g'].length
            if u > .3 and u > fixed.get(m, 0): fixed[m] = u; heapq.heappush(Q, (-u, m))
    cnt = 0
    for e in E:
        a, b = fixed.get(e['a'], 0), fixed.get(e['b'], 0)
        if not e['br'] and max(a, b) <= .3: continue
        L = e['g'].length; g = shapely.segmentize(e['g'], 8.); cs = list(g.coords); s = [0]
        for p, q in zip(cs, cs[1:]): s.append(s[-1] + math.dist(p, q))
        # terenul cel mai înalt de sub toată lățimea, ca pământul să nu iasă prin asfalt
        w = e.get('w', 1.4) + .8; gr = []
        for i, p in enumerate(cs): q, u = cs[max(0, i - 1)], cs[min(len(cs) - 1, i + 1)]; l = math.dist(q, u) or 1; ux, uz = (u[1] - q[1]) / l * w, -(u[0] - q[0]) / l * w; gr.append(max(gy((p[0] + ux * k, p[1] + uz * k)) for k in (-1, -.5, 0, .5, 1)) + .06)
        if e['br']: h = [e['lin'][0] + a + (e['lin'][1] + b - e['lin'][0] - a) * t / L for t in s]
        else: h = [y + max(0, a - slope * t, b - slope * (L - t)) for y, t in zip(gr, s)]
        h = [max(x, y) if level(*p)[1] > 0 else x for x, y, p in zip(h, gr, cs)]
        for R in (range(1, len(h)), range(len(h) - 2, -1, -1)):
            for i in R: o = i - R.step; h[i] = max(h[i], h[o] - slope * 1.6 * abs(s[i] - s[o]))
        e['g'], e['y'] = g, h; cnt += 1
    return cnt
XE = E + rails; XT = STRtree([e['g'] for e in XE]); n1 = decks(E, .05, 6.5); n2 = decks(rails, .015, 6.5); say('poduri și rampe', n1, n2)
# capetele care se ating trebuie să aibă aceeași înălțime
for S in (E, rails):
    top = {}
    for e in S:
        if 'y' in e:
            for k, i in (('a', 0), ('b', -1)): top[e[k]] = max(top.get(e[k], -99), e['y'][i])
    for e in S:
        if 'y' in e: e['y'][0] = top[e['a']]; e['y'][-1] = top[e['b']]
    settle(S, top)

# ---------- suprafețe ----------
P2 = lambda L, *c: [r['g'] for r in L if r['class'] in c and isP(r['g'])]
wood = P2(land, 'forest', 'wood') + P2(use, 'orchard', 'plant_nursery'); vine = P2(use, 'vineyard'); parks = P2(use, 'garden', 'park', 'cemetery', 'grave_yard', 'village_green', 'flowerbed', 'allotments')
grass = P2(use, 'grass', 'greenfield', 'meadow', 'recreation_ground', 'golf_course') + P2(land, 'grassland', 'grass', 'scrub', 'heath', 'wetland')
paved = P2(use, 'pedestrian', 'industrial', 'commercial', 'retail', 'school', 'railway', 'pitch', 'playground', 'farmyard') + P2(infra, 'pier', 'breakwater')
width = lambda r: next((float(v) for k, v in r['source_tags'] or [] if k == 'width' and v.replace('.', '').isdigit()), 0)
soft = lambda r: any(k == 'surface' and v in ('grass', 'dirt', 'ground', 'unpaved') for k, v in r['source_tags'] or [])
strips = [r['g'].buffer((width(r) or (30 if r['class'] == 'runway' else 15)) / 2, cap_style='flat') for r in infra if r['class'] in ('runway', 'taxiway') and r['g'].geom_type == 'LineString' and not soft(r)] + [r['g'] for r in infra if r['class'] in ('apron', 'runway', 'helipad') and isP(r['g']) and not soft(r)]
lots = P2(infra, 'parking'); foot = [r['g'] for r in segs if r['subtype'] == 'road' and r['class'] in ('footway', 'path', 'cycleway') and r['subclass'] not in ('sidewalk', 'crosswalk') and r['g'].geom_type == 'LineString']
SURF = {'wood': (wood, 200, 1), 'vine': (vine, 200, 1), 'green': (parks + grass, 25, .5), 'paved': (paved, 60, .5), 'sand': (sand, 25, .5), 'parking': (lots + strips, 60, .3)}
SURF = {k: ([p for g in L for p in polys(whole(g))], a, t) for k, (L, a, t) in SURF.items()}; ST2 = {k: STRtree(v[0]) for k, v in SURF.items()}; PARK = [p for g in parks for p in polys(whole(g))]; PT = STRtree(PARK); LOTS = [p for g in lots for p in polys(whole(g))]; LT = STRtree(LOTS)
FT = STRtree(foot); trees0 = [r for r in land if r['class'] in ('tree', 'tree_row') and r['g'].geom_type in ('Point', 'LineString')]; T0T = STRtree([r['g'] for r in trees0]); PTS = [r for r in infra if r['class'] in ('crossing', 'traffic_signals', 'bus_stop', 'bench', 'stop', 'give_way')]; PTT = STRtree([r['g'].centroid for r in PTS])
RT = STRtree([e['g'] for e in E]); LINES = [(p, r['class']) for r in infra if r['class'] in ('power_line', 'minor_line') and r['g'].geom_type == 'LineString' for p in [list(r['g'].coords)]]
WIRE = {}
for p, k in LINES:
    for a, b in zip(p, p[1:]):
        l = math.dist(a, b)
        if 25 < l < 900 and inmap(*a): WIRE.setdefault((int((a[0] - X0) // TL), int((a[1] - Z0) // TL)), []).append((a, b, 1 if k == 'power_line' and l > 110 else 0))
RL = {}
for e in rails: x, z = mid(e['g']); RL.setdefault((int((x - X0) // TL), int((z - Z0) // TL)), []).append(e)
NID = {k: i for i, k in enumerate(deg)}
for e in E:      # limita de viteză: cea din date sau cea legală
    e['vl'] = e['vl'] or (130 if e['c'] == 'motorway' and e['sub'] != 'link' else 50 if e['live'] or e['k'] < 3 or e['sub'] == 'link' else 100 if e['c'] == 'trunk' else 90)
PXZ = np.array([(r['g'].x, r['g'].y) for r in places]); PNM = [r['name'] for r in places]
# cartierele Constanței: numele curate, fără dubluri și repere mărunte
DROP = {'Crețoiu', 'Vile Noi', 'C.E.T.', 'Inel II', 'Inel I', 'Veterani', 'Schitu', 'Boreal'}; FIX = {'Km 5': 'KM 5', 'Km 4': 'KM 4', 'Km 4-5': 'KM 4-5', 'Tomis 1': 'Tomis I', 'Tomis 2': 'Tomis II', 'Tomis 3': 'Tomis III', 'Gară': 'Gara', 'Faleza Sud': 'Faleza Sud', 'Faleză Sud': 'Faleza Sud', 'Faleză Nord': 'Faleza Nord'}
ALSO = {'Mamaia', 'Mamaia Nord', 'Palazu Mare', 'Coiciu', 'Delfinariu', 'Centrul Vechi', 'Inel 1', 'Inel 2', 'Abator', 'Badea Cârțan', 'Trocadero', 'Tabacariei', 'Portul Tomis', 'Zona Comercială Vest', 'Veterani'}
ZONES = {}
for r in quarters:
    x, z = r['g'].x, r['g'].y; n = r['name']
    if (r['subtype'] == 'macrohood' and n not in DROP or n in ALSO) and CITY.buffer(3500).contains(r['g']): n = {'Tabacariei': 'Tăbăcărie'}.get(FIX.get(n, n), FIX.get(n, n)); ZONES.setdefault(n, (x, z))
say('suprafețe', {k: len(v[0]) for k, v in SURF.items()})

# copacii văzuți din satelit (tools/canopy.py), împărțiți pe careuri
_c = np.load(os.path.join(TMP, 'copaci.npy')); _c = np.column_stack(((_c[:, 0] - LON0) * KX, (LAT0 - _c[:, 1]) * KY, _c[:, 2:])); _k = np.floor((_c[:, 0] - X0) / TL).astype(int) * 1000 + np.floor((_c[:, 1] - Z0) / TL).astype(int)
_o = np.argsort(_k, kind='stable'); _c, _k = _c[_o].astype(np.float32), _k[_o]; crowns = lambda ti, tj: _c[np.searchsorted(_k, ti * 1000 + tj):np.searchsorted(_k, ti * 1000 + tj, 'right')]
say('copaci', len(_c)); del _o

# firmele, după felul locului; numerele sunt cele din SIGNS (src/city.js)
SHOP = {k: n for n, L in ((0, 'pharmacy_and_drug_store'), (2, 'cafe coffee_shop'), (4, 'flowers_and_gifts_store'), (6, 'personal_or_beauty_service'), (7, 'convenience_store shopping'), (8, 'fast_food_restaurant casual_eatery'), (10, 'hotel bed_and_breakfast lodging'),
    (16, 'restaurant'), (17, 'bar dance_club lounge'), (18, 'food_and_beverage_store'), (19, 'government_office'), (20, 'high_school elementary_school middle_school'), (21, 'preschool'), (22, 'automotive_service'), (23, 'vehicle_parts_store'), (24, 'hardware_home_and_garden_store'), (25, 'animal_or_pet_service'),
    (26, 'outpatient_care_facility'), (27, 'gas_station fueling_station'), (28, 'library cultural_center'), (31, 'dental_clinic')) for k in L.split()}
SHOPS = [(r['g'], SHOP[r['basic_category']]) for r in rows('places', 'place', ['basic_category', 'confidence', 'operating_status']) if r['basic_category'] in SHOP and r['confidence'] > .6 and r['operating_status'] in (None, 'open')]; SHT = STRtree([g for g, _ in SHOPS])

RELIG = {'church', 'cathedral', 'chapel', 'religious', 'monastery'}
def style(b):
    """stil: 0 casă, 1 clădire veche din centru, 2 bloc, 3 sticlă și birouri, 4 hală, 5 clădire publică, 6 clădire-simbol, 7 biserică, 8 moschee, 9 rezervor; plus numărul de etaje"""
    r, p, a, c = b['r'], b['p'], b['p'].area, b['r']['class']; f = r['num_floors'] or (round(r['height'] / 3) if r['height'] else 0); x, z = p.centroid.coords[0]; h = (int(x * 7.3) ^ int(z * 3.1)) & 255
    if b['lm']: return 6, 3
    if c == 'tank': return 9, 3 if a > 300 else 2
    if c == 'mosque' or (r['name'] or '').startswith(('Geamia', 'Moscheea')): return 8, 2
    if (c in RELIG or r['subtype'] == 'religious') and 40 < a < 1500: return 7, 2
    mr = p.minimum_rotated_rectangle.exterior.coords if p.area > 1 else [(0, 0)] * 4; s1, s2 = math.dist(mr[0], mr[1]), math.dist(mr[1], mr[2]); u = urban(x, z)
    if c == 'hotel': return 3, f or (3 + h % 6 if a > 350 else 3)
    if c in ('apartments', 'dormitory') or f >= 5: return 2, min(f, 20) or (10 if u and min(s1, s2) > 14 and h % 3 == 0 else 4 if not u else 5)
    if c in ('industrial', 'warehouse', 'garages', 'garage', 'silo', 'hangar', 'farm_auxiliary', 'manufacture', 'barn'): return 4, min(f, 6) or (1 if a < 200 else 2)
    if c in ('retail', 'commercial', 'office', 'supermarket') or (r['name'] and 'Mall' in r['name']): return 3, f or (2 if a < 900 else 3)
    if c in ('school', 'kindergarten', 'university', 'hospital', 'government', 'public', 'civic', 'library', 'college', 'train_station', 'fire_station'): return 5, f or 2
    if not u: return (4, 1) if a > 330 else (0, min(f, 3) or (2 if a > 140 and h % 4 == 0 else 1))
    if a > 1500: return 3, f or 2
    if peninsula.contains(p.centroid) or (a > 260 and h % 2): return 1, f or 2 + h % 2
    return 0, f or (1 if a < 110 or h % 3 else 2)


def build(t):
    """Scrie un careu; întoarce câteva cifre despre el."""
    ti, tj = t; tx, tz = X0 + ti * TL, Z0 + tj * TL; BX = box(tx, tz, tx + TL, tz + TL); rnd = random.Random(ti * 1009 + tj); mine = lambda p: tx <= p[0] < tx + TL and tz <= p[1] < tz + TL
    clip = lambda L, pad=20: [p for g in L for p in polys(g.intersection(box(*BX.buffer(pad).bounds)))]
    wet = clip([sea[int(i)] for i in SEA.query(BX.buffer(60))], 24); shore = STRtree(wet)
    cand = [E[int(i)] for i in RT.query(BX.buffer(80))]; rt = STRtree([e['g'] for e in cand]); own = [e for e in cand if mine(mid(e['g']))]
    # clădirile: se retrag de pe carosabil
    bl = []
    for i in BT.query(BX.buffer(40)):
        b = B[int(i)]; p = b['p']
        if not b['lm']:
            for k in rt.query(p.buffer(9)):
                e = cand[int(k)]
                if e['g'].distance(p) < e['w'] + 0.7 and not e['br']: p = p.difference(e['g'].buffer(e['w'] + 0.75, cap_style='flat', join_style='mitre'))
            p = max(polys(p), key=lambda q: q.area, default=None)
            if p is None: continue
            p = Polygon(p.exterior).simplify(0.35)
            if p.area < 14 or p.buffer(-0.8).is_empty: continue
        bl.append({**b, 'p': p})
    bt = STRtree([b['p'] for b in bl]); mybl = [b for b in bl if mine(b['p'].centroid.coords[0])]
    free = lambda p, r: not len(bt.query(Point(p), 'dwithin', r)) and not len(shore.query(Point(p), 'dwithin', .3))
    offroad = lambda p, r: all(cand[int(k)]['g'].distance(Point(p)) > cand[int(k)]['w'] + r for k in rt.query(Point(p).buffer(10 + r)))
    S = {}
    for k, (L, amin, tol) in SURF.items(): S[k] = [q for i in ST2[k].query(BX.buffer(20)) for q in clip([L[int(i)].simplify(tol)]) if q.is_valid and q.area > amin]
    sd = STRtree(S['sand']); grids = {}
    def far(name, p, d):
        g = grids.setdefault(name, {}); c = (int(p[0] // d), int(p[1] // d))
        if any(math.dist(q, p) < d for i in (-1, 0, 1) for j in (-1, 0, 1) for q in g.get((c[0] + i, c[1] + j), ())): return False
        g.setdefault(c, []).append(p); return True
    trees, lamps, cars, cross, lights, stops, benches = [], [], [], [], [], [], []
    def addtree(p, kind, tall=0):      # tall: înălțimea coroanei în metri, 0 unde nu se știe
        if mine(p) and free(p, 2.1) and offroad(p, 0.7) and not len(sd.query(Point(p), 'dwithin', 1)) and far('t', p, 5): trees.append((p, kind | min(15, int(round(tall / 2))) << 1))
    for i in T0T.query(BX):
        g = trees0[int(i)]['g']
        if g.geom_type == 'Point': addtree((g.x, g.y), 0)
        else:
            for k in range(int(g.length // 7) + 1): addtree(g.interpolate(k * 7).coords[0], 0)
    K = crowns(ti, tj)
    if len(K):      # restul copacilor, unde îi vede satelitul; pădurile din hartă cresc singure în joc
        q = shapely.points(K[:, 0], K[:, 1]); deep = np.zeros(len(K), bool); wd = STRtree(S['wood']); deep[wd.query(q, 'within')[0]] = True; near = np.zeros(len(K), bool); near[rt.query(q, 'dwithin', 45)[0]] = True
        for (x, z, h, d), a, b in zip(K.tolist(), deep, near):
            if not a and (b or d < .55 or far('u', (x, z), 8)): addtree((x, z), 1 if (int(x) * 31 + int(z) * 17) % 23 == 0 else 0, h)
    def at(e, s, o):
        q, a, b = e['g'].interpolate(s), e['g'].interpolate(max(0, s - 1)), e['g'].interpolate(min(e['g'].length, s + 1)); l = math.dist((a.x, a.y), (b.x, b.y)) or 1; ux, uz = (b.x - a.x) / l, (b.y - a.y) / l
        return (q.x + uz * o, q.y - ux * o), math.atan2(ux, uz)      # o > 0: la stânga sensului de mers
    junction = lambda e, s, m: (len(deg[e['a']]) > 2 and s < m) or (len(deg[e['b']]) > 2 and e['g'].length - s < m)
    signs = []
    def sign(e, s, fwd, kind, val=0, gap=9):
        """Un indicator pe dreapta sensului de mers (fwd: 1 în sensul liniei, -1 invers), cu fața spre șoferul care vine."""
        s = min(max(s, 0), e['g'].length); p, a = at(e, s, -fwd * (e['w'] + (1.1 if e['live'] else 1.9))); a += 0 if fwd > 0 else math.pi
        if 'y' in e or not mine(p) or not free(p, .5) or not offroad(p, .4) or not far(('s', kind), p, gap): return False
        signs.append((p, a + math.pi, kind, val)); return True
    place = lambda p: PNM[int(np.argmin(((PXZ - p) ** 2).sum(1)))]
    for e in own:
        if e['k'] < 2: continue
        L, x = e['g'].length, mid(e['g']); incity = CITY.contains(Point(x))
        for n, fwd in (('b', 1), ('a', -1)):      # fwd: mergem spre nodul n
            if e['one'] and fwd < 0: continue
            o = [f for f in deg[e[n]] if f is not e]; top = max([f['k'] for f in o] or [0]); end = lambda d: L - d if fwd > 0 else d
            if len(o) > 1 and top > e['k'] and top > 2 and L > 14: sign(e, end(max(f['w'] for f in o) + 2.5), fwd, 1, gap=11)
            if len(o) > 1 and e['k'] > 3 and top <= e['k'] and L > 60 and not incity: sign(e, end(45), fwd, 2, gap=250)
            if len(o) == 1 and e['k'] > 2 and not e['br']:
                f = o[0]
                if f['live'] != e['live'] and e['k'] > 2 and f['k'] > 2: sign(e, end(2), fwd, 5 if f['live'] else 6, place(e['g'].coords[-1 if fwd > 0 else 0]), 700)
                elif f['vl'] != e['vl']: sign(e, end(1), fwd, 3, f['vl'], 90)
            if len(o) == 1 and o[0]['one'] and not e['one'] and o[0][n if n == 'b' else 'a'] == e[n]: sign(e, end(1), fwd, 7)
        if e['k'] > 2 and not e['live'] and L > 60:      # curbe periculoase
            c = e['g']; hd = [math.atan2(*[(c.interpolate(min(L, s + 8)).coords[0][i] - c.interpolate(s).coords[0][i]) for i in (0, 1)]) for s in range(0, int(L - 8), 8)]
            for i in range(len(hd) - 7):
                t = math.remainder(hd[i + 7] - hd[i], 2 * math.pi)
                if abs(t) > .85: sign(e, i * 8 - 70, 1, 8 if t > 0 else 9, gap=300); (e['one'] or sign(e, i * 8 + 126, -1, 9 if t > 0 else 8, gap=300)); break
    pts = [PTS[int(i)] for i in PTT.query(BX)]; ct = STRtree([r['g'].centroid for r in pts if r['class'] == 'crossing'])
    for n, e in enumerate(own):
        L, w = e['g'].length, e['w']; x, z = mid(e['g']); incity = CITY.contains(Point(x, z))
        if e['br'] or 'y' in e or e['c'] == 'track': continue
        if e['k'] >= 1 and e['live'] and (e['k'] > 1 or incity):
            step = 30 if e['k'] > 1 and incity else 40; side = 1
            for i in range(int(L // step) + 1):
                s = min(L, step * (i + .5))
                if s >= L and L < 12: continue
                side = -side if incity else 1; p, a = at(e, s, side * (w + 0.7))
                if mine(p) and free(p, 0.5) and offroad(p, 0.35) and far('l', p, 17 if incity else 26): lamps.append((p, (a - side * math.pi / 2) % (2 * math.pi) + (0 if urban(x, z) else 10)))      # +10: stâlp de beton cu fire, ca la sat
        if e['k'] >= 2:
            # mașini parcate lângă bordură, doar unde rămâne loc de trecere
            if e['live'] and urban(x, z) and (e['k'] == 2 and w >= 2.9 or e['k'] == 3 and w > 4.2):
                for side in ((-1, 1) if w > 3.2 else ((-1,) if n % 2 else (1,))):
                    if rnd.random() < 0.25: continue
                    for i in range(int(L // 5.8)):
                        s = 5.8 * i + 2.9; p, a = at(e, s, side * (w + 0.35))
                        if rnd.random() < (0.42 if incity else .72) or not mine(p) or junction(e, s, 9) or len(ct.query(Point(p), 'dwithin', 7)) or not free(p, 1.5) or not far('c', p, 5.2): continue
                        if all(f is e or f['g'].distance(Point(p)) > f['w'] + 1 for f in (cand[int(k)] for k in rt.query(Point(p).buffer(9)))): cars.append((p, a + (math.pi if side > 0 and not e['one'] else 0) + rnd.uniform(-.03, .03)))
    for i in LT.query(BX, 'intersects'):
        p = LOTS[int(i)]
        if p.area < 60: continue
        q = p.minimum_rotated_rectangle.exterior.coords; u, v = ((q[1][0] - q[0][0], q[1][1] - q[0][1]), (q[2][0] - q[1][0], q[2][1] - q[1][1])); lu, lv = math.hypot(*u), math.hypot(*v)
        if lu < lv: q = [q[1], q[2]]; u, v, lu, lv = v, (-u[0], -u[1]), lv, lu
        if lv < 4.5 or lu < 6: continue
        ux, uz, vx, vz = u[0] / lu, u[1] / lu, v[0] / lv, v[1] / lv
        for off in (2.7, lv - 2.7) if lv > 12 else (lv / 2,):
            for i in range(int((lu - 1) // 2.7)):
                s = 1.8 + 2.7 * i; c = (q[0][0] + ux * s + vx * off, q[0][1] + uz * s + vz * off)
                if rnd.random() < 0.45 and mine(c) and p.contains(Point(c)) and free(c, 2.2) and all(cand[int(k)]['g'].distance(Point(c)) > 4 for k in rt.query(Point(c).buffer(6))) and far('c', c, 2.5): cars.append((c, math.atan2(vx, vz) + rnd.choice((0, math.pi)) + rnd.uniform(-.04, .04)))
    sty = [style(b) for b in mybl]
    shops = []      # firmele: pe peretele dinspre drum al clădirii celei mai apropiate; altele decât cele din orașe, unde le pune jocul
    for i in SHT.query(BX.buffer(30)):
        q, kind = SHOPS[int(i)]; near = [int(k) for k in bt.query(q, 'dwithin', 28) if bl[int(k)]['lm'] == 0 and bl[int(k)]['p'].area > 30]
        if not near or urban(q.x, q.y): continue
        b = bl[min(near, key=lambda k: bl[k]['p'].distance(q))]['p']; e = min((cand[int(k)] for k in rt.query(b.buffer(45)) if cand[int(k)]['k'] > 1), key=lambda e: e['g'].distance(b), default=None)
        if e is None: continue
        c = list(shapely.geometry.polygon.orient(b).exterior.coords); best = None
        for (x0, z0), (x1, z1) in zip(c, c[1:]):
            l = math.dist((x0, z0), (x1, z1)); m = ((x0 + x1) / 2, (z0 + z1) / 2)
            if l < 3.4: continue
            nx, nz = (z1 - z0) / l, -(x1 - x0) / l; d = e['g'].distance(Point(m[0] + nx * 2, m[1] + nz * 2))
            if best is None or d < best[0]: best = d, m, math.atan2(nx, nz)
        if best and mine(best[1]) and far('f', best[1], 3.5): shops.append((best[1], best[2] % (2 * math.pi) + 10 * kind))
    def road_at(p, r=14): return min((e for e in (cand[int(k)] for k in rt.query(Point(p).buffer(r))) if e['k'] >= 1), key=lambda e: e['g'].distance(Point(p)) - e['k'] * .5, default=None)
    for r in pts:
        p = r['g'].centroid.coords[0]; e = road_at(p)
        if not mine(p): continue
        if r['class'] == 'bench':
            if free(p, 0.7) and offroad(p, 0.5): benches.append((p, at(e, e['g'].project(Point(p)), 0)[1] if e else rnd.random() * 6.28))
            continue
        if not e or 'y' in e: continue
        s = e['g'].project(Point(p)); q, a = at(e, s, 0)
        if r['class'] in ('stop', 'give_way'):
            fwd = 1 if e['one'] or e['g'].length - s < s else -1; sign(e, s, fwd, 0 if r['class'] == 'stop' else 1)
        if r['class'] == 'crossing' and e['k'] >= 2 and e['g'].distance(Point(p)) < 3 and far('x', q, 5): cross.append((q, a, e['w'])); e['k'] > 2 and [sign(e, s - f * 3.2, f, 4) for f in ((1,) if e['one'] else (1, -1))]
        if r['class'] == 'traffic_signals':
            for o in range(12):    # la colț, lângă toate străzile intersecției
                c, a = at(e, s, -(e['w'] + .7 + o * .6))
                if free(c, .4) and offroad(c, .3): lights.append((c, a)); break
        if r['class'] == 'bus_stop':
            side = 1 if (p[0] - q[0]) * math.cos(a) - (p[1] - q[1]) * math.sin(a) > 0 else -1; c, _ = at(e, s, side * (e['w'] + 2.1))
            if free(c, 1.6) and offroad(c, 0.9): stops.append((c, a - side * math.pi / 2)); trees[:] = [t for t in trees if math.dist(t[0], c) > 3.2]
    trees = [t for t in trees if all(math.dist(t[0], c[0]) > 2.6 for c in cars if abs(c[0][0] - t[0][0]) < 3)]

    # ---------- scriere ----------
    def flat(c):
        out, a, b = [], 0, 0
        for p in c: x, z = dm(p[0] - tx), dm(p[1] - tz); out += [x - a, z - b]; a, b = x, z
        return out
    ring = lambda p: flat(list(p.exterior.coords)[:-1]); X = lambda p: (dm(p[0] - tx), dm(p[1] - tz)); objs = lambda L: [v for p, a in L for v in (*X(p), int(round((a % (2 * math.pi)) * 100)))]
    raised = lambda L: [v for p, a in L for v in (*X(p), int(round(a * 100)))]
    names, ni = [''], {'': 0}
    def name(n):
        if n not in ni: ni[n] = len(names); names.append(n)
        return ni[n]
    roads = []
    for e in own:
        lab = e['ref'] if e['ref'] and (not e['live'] or not e['n'] or e['k'] > 5) else e['n']; y = e.get('y'); g = e['g'] if y else e['g'].simplify(0.15)
        roads.append([NID[e['a']], NID[e['b']], e['k'], dm(e['w']), e['one'] | e['ln'][0] << 1 | e['ln'][1] << 5, name(lab), (0 if e['live'] else 1) | (2 if e['br'] else 4 if y else 0) | (8 if e['dirt'] else 0), e['vl'], flat(g.coords)] + ([[int(round(v * 20)) for v in y]] if y else []))
    wl = {}
    for p in wet:      # nivelul apei pe fiecare pătrat care o atinge
        for cz in range(16):
            for cx in range(16):
                if (cx, cz) in wl: continue
                q = p.intersection(box(tx + cx * CH - 2, tz + cz * CH - 2, tx + cx * CH + CH + 2, tz + cz * CH + CH + 2)) if p.intersects(box(tx + cx * CH - 2, tz + cz * CH - 2, tx + cx * CH + CH + 2, tz + cz * CH + CH + 2)) else None
                if q is not None and not q.is_empty: wl[(cx, cz)] = level(*q.representative_point().coords[0])[0]
    j0, i0 = tj * TL // ST, ti * TL // ST; h = H[j0:j0 + 129, i0:i0 + 129].astype(float).copy()
    fine = bool(wet) or len(mybl) > 250 or bool(S['sand'])
    for A in (h[0], h[-1], h[:, 0], h[:, -1]): A[1::2] = (A[:-1:2] + A[2::2]) / 2     # la margine doar puncte pe care le au și vecinii cu relief mai rar
    if not fine: h = h[::2, ::2]
    v = np.rint(h * 20).astype(int); v = np.diff(v, axis=1, prepend=0); v[1:, 0] = np.diff(np.cumsum(v, axis=1)[:, 0])
    dat = {'names': names, 'roads': roads,
        'buildings': [[s, f, ring(b['p']) if not b['lm'] else ring(b['p'].simplify(0.8)), *([b['lm']] if b['lm'] else [])] for b, (s, f) in zip(mybl, sty)],
        'sea': [[flat(list(r.coords)[:-1]) for r in (p.exterior, *p.interiors) if Polygon(r).area > 60] for p in wet], 'wl': [v for (cx, cz), y in wl.items() if y > .02 for v in (cz * 16 + cx, int(round(y * 20)))],
        **{k: [ring(p) for p in L] for k, L in S.items()},
        'paths': [flat(g.coords) for i in FT.query(BX) for g in [foot[int(i)].intersection(BX).simplify(.4)] if g.geom_type == 'LineString' and g.length > 6],
        'trees': [v for p, k in trees for v in (*X(p), k)], 'lamps': raised(lamps), 'shops': raised(shops), 'cars': objs(cars), 'lights': objs(lights), 'stops': objs(stops), 'benches': objs(benches), 'cross': [v for p, a, w in cross for v in (*X(p), int(round(a % math.pi * 100)), dm(w))],
        'signs': [v for p, a, k, q in signs for v in (*X(p), int(round((a % (2 * math.pi)) * 100)), k, name(q) if isinstance(q, str) else q)],
        'rails': [[flat(e['g'].simplify(.2).coords) if 'y' not in e else flat(e['g'].coords), *([[int(round(v * 20)) for v in e['y']], int(e['br'])] if 'y' in e else [])] for e in RL.get(t, [])],
        'wires': [v for a, b, k in WIRE.get(t, []) for v in (*X(a), *X(b), k)],
        'dem': [16 if fine else 32, v.reshape(-1).tolist()]}
    dat = {k: v for k, v in dat.items() if v}; s = json.dumps(dat, separators=(',', ':'), ensure_ascii=False); open(os.path.join(OUT, f'{ti + I0}_{tj + J0}.json'), 'w').write(s)
    import gzip; return len(s), len(gzip.compress(s.encode())), len(mybl), len(trees), sum(e['g'].length for e in own)


def graph():
    """Rețeaua de drumuri pentru GPS și harta mare: [capăt, capăt, rang*2 + sens unic, nume, puncte în metri, ca diferențe]."""
    G = {}; used = set(); names, out, nid = {'': 0}, [], {}
    for e in E:
        if e['k'] > 1:
            for k in 'ab': G.setdefault(e[k], []).append(e)
    same = lambda e, f: e is not f and e['k'] == f['k'] and e['one'] == f['one'] and e['n'] == f['n'] and e['ref'] == f['ref']
    def follow(e, end):      # prelungește drumul peste punctele unde nu se desparte
        L = []; n = e[end]
        while len(G[n]) == 2:
            f = G[n][0] if G[n][1] is e else G[n][1]
            if id(f) in used or not same(e, f): break
            back = f['b'] == n if end == 'b' else f['a'] == n
            if back and e['one']: break
            c = list(f['g'].coords); used.add(id(f)); L.append(c[::-1] if back else c); e = f; n = f['a' if back else 'b'] if end == 'b' else f['b' if back else 'a']
            if back: break      # după o linie întoarsă, drumul continuă ca muchie nouă
        return L, n
    for e in E:
        if e['k'] < 2 or id(e) in used: continue
        used.add(id(e)); A, a = follow(e, 'a'); B2, b = follow(e, 'b'); c = [p for q in A[::-1] for p in q] + list(e['g'].coords) + [p for q in B2 for p in q]; c = [p for i, p in enumerate(c) if not i or p != c[i - 1]]
        g = [(round(x), round(z)) for x, z in LineString(c).simplify(1.5).coords] if len(c) > 1 else [(round(x), round(z)) for x, z in e['g'].coords]; f = [*g[0]]
        for p, q in zip(g, g[1:]): f += [q[0] - p[0], q[1] - p[1]]
        n = ' · '.join(dict.fromkeys(v for v in (e['ref'] if e['k'] > 3 else '', e['n']) if v)); out.append([nid.setdefault(a, len(nid)), nid.setdefault(b, len(nid)), e['k'] * 2 + e['one'], names.setdefault(n, len(names)), f])
    json.dump({'names': list(names), 'edges': out}, open(os.path.join(OUT, 'drumuri.json'), 'w'), separators=(',', ':'), ensure_ascii=False); say('rețeaua GPS', len(out), 'drumuri,', len(nid), 'intersecții,', os.path.getsize(os.path.join(OUT, 'drumuri.json')) // 1000, 'KB')


if __name__ == '__main__':
    shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
    with Pool(4) as pool: R = np.array(pool.map(build, tiles, 4))
    say('careuri', len(R), 'MB', R[:, 0].sum() / 1e6, 'comprimat', R[:, 1].sum() / 1e6, 'cel mai mare', R[:, 1].max() / 1e3, 'KB; clădiri', R[:, 2].sum(), 'copaci', R[:, 3].sum(), 'km', R[:, 4].sum() / 1000)
    graph()
    # ---------- județul văzut de sus ----------
    m = lambda L, s=32: raster(L, s)[:-1, :-1].reshape(NJ * 16, 4, NI * 16, 4).mean((1, 3)) / 255
    wo, vi, wa, gr = m(wood), m(vine), m(sea), m(grass)
    kind = np.where(wa > .55, 3, np.where(wo > .45, 1, np.where(dens > .3, 2, np.where(vi > .45, 5, np.where(gr > .5, 4, 0))))); lod = np.where(ds[::8, ::8] > 0, H[::8, ::8], np.where(salt[::8, ::8], -3, WN[::8, ::8]))
    has = ndimage.binary_dilation(np.kron(np.array([[c == 'x' for c in r] for r in GRID]), np.ones((16, 16), bool)), iterations=40); kind[~has] = 0; lod[:-1, :-1][~has] = 0; lod[-1], lod[:, -1] = lod[-2], lod[:, -2]
    q = np.rint(lod * 5).astype(int); q = np.diff(q, axis=1, prepend=0)
    turb = [v for r in infra if r['class'] == 'generator' and r['g'].geom_type == 'Point' and ('generator:method', 'wind_turbine') in [tuple(t) for t in r['source_tags'] or []] and inmap(r['g'].x, r['g'].y) for v in (round(r['g'].x), round(r['g'].y))]
    P = sorted(places, key=lambda r: -(r['population'] or 0))
    json.dump({'i0': I0, 'j0': J0, 'grid': [''.join(r) for r in GRID], 'dem': [x for r in q for x in r.tolist()], 'kind': [''.join(map(str, r)) for r in kind.tolist()], 'dens': [''.join('0123456789'[min(9, int(v * 9.99))] for v in r) for r in dens],
        'places': [[r['name'], round(r['g'].x), round(r['g'].y), 2 if r['class'] == 'city' else 1 if r['class'] == 'town' else 0] for r in P], 'zones': [[n, round(x), round(z)] for n, (x, z) in ZONES.items()], 'turbines': turb}, open(os.path.join(OUT, 'judet.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    np.savez_compressed(os.path.join(TMP, 'harta.npz'), H=H[::4, ::4], wet=wet[::4, ::4], wood=raster(wood, 64), dens=dens); json.dump([[e['k'], [[round(a), round(b)] for a, b in e['g'].simplify(30).coords]] for e in E if e['k'] > 2], open(os.path.join(TMP, 'harta.json'), 'w'))
    say('gata', len(turb) // 2, 'turbine', len(P), 'localități')
    # ---------- harta mică pentru drumul rapid ----------
    w, n = 1536, NI * TL / 1536; im = np.zeros((NJ * TL // 80, NI * TL // 80, 3), np.float32); h = ndimage.zoom(H[::5, ::5], 1, order=0)[:im.shape[0], :im.shape[1]]; gyx = np.gradient(h); sh = np.clip(1 + (gyx[1] + gyx[0]) * .035, .7, 1.35)[..., None]
    im[:] = (74, 80, 58); wd = raster(wood, 80)[:im.shape[0], :im.shape[1]]; im[wd > 0] = (44, 66, 38); im *= sh; de = np.kron(dens, np.ones((2, 2)))[:, :]; de = np.array(Image.fromarray((dens * 255).astype(np.uint8)).resize((im.shape[1], im.shape[0]), Image.BILINEAR))[..., None] / 255.; im = im * (1 - de * .7) + np.array((176, 150, 128)) * de * .7
    im[raster(sea, 80)[:im.shape[0], :im.shape[1]] > 0] = (30, 72, 96); out = np.kron(np.array([[c == '.' for c in r] for r in GRID]), np.ones((TL // 80 + 1, TL // 80 + 1), bool)); out = np.array(Image.fromarray(out.astype(np.uint8) * 255).resize((im.shape[1], im.shape[0]), Image.NEAREST)) > 0; im[out] *= .35
    im = Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).resize((w * 2, round(NJ * TL / n) * 2), Image.BICUBIC); d = ImageDraw.Draw(im)
    for lo, col, wi in ((3, (150, 146, 132), 2), (4, (206, 200, 180), 3), (5, (250, 214, 120), 5), (6, (240, 120, 70), 7)):
        for e in E:
            if e['k'] == lo: d.line([((x - X0) / n * 2, (z - Z0) / n * 2) for x, z in e['g'].coords], fill=col, width=wi)
    im.resize((w, im.height // 2), Image.LANCZOS).save(os.path.join(HERE, '..', 'assets', 'ui', 'judet.webp'), quality=72, method=6); say('harta mică')
