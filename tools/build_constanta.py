#!/usr/bin/env python3
"""Pregătește orașul Constanța din date reale și scrie assets/city/constanta.json.

Străzile, clădirile, plajele, trecerile de pietoni și copacii vin din Overture Maps (în cea mai mare parte OpenStreetMap),
relieful din plăcile de altitudine Terrarium. Rulare:
  pip install numpy pillow shapely pyarrow && python3 tools/build_constanta.py [dosar pentru datele descărcate]
Toate coordonatele din fișier sunt în decimetri: x spre est, z spre sud, cu originea în centrul hărții.
"""
import io, json, math, os, random, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter
from shapely import wkb, STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import substring, transform, unary_union

HERE = os.path.dirname(os.path.abspath(__file__)); TMP = sys.argv[1] if len(sys.argv) > 1 else '/tmp/constanta'
RELEASE, BOX = '2026-12-16.0', (28.615, 44.155, 28.675, 44.215)
LON0, LAT0 = 28.648, 44.18525
KX, KY = math.cos(math.radians(LAT0)) * 111320, 111120
HX, HZ, CH = 1664, 2048, 128           # jumătățile hărții și latura unui pătrat, în metri
xz = lambda x, y, z=None: ((x - LON0) * KX, -(y - LAT0) * KY)
rnd = random.Random(7); dm = lambda v: int(round(v * 10))
MAP = box(-HX, -HZ, HX, HZ)


# ---------- date ----------
def download(theme, kind):
    """Citește din fișierele publice Overture doar grupurile de rânduri care ating orașul."""
    out = os.path.join(TMP, kind + '.parquet')
    if os.path.exists(out): return out
    import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY')); W, S, E, N = BOX
    files = [f.path for f in s3.get_file_info(fs.FileSelector(f'overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}')) if f.path.endswith('.parquet')]
    def scan(path):
        f = pq.ParquetFile(path, filesystem=s3); m = f.metadata; ix = {m.schema.column(i).path: i for i in range(m.num_columns)}
        st = lambda g, c: m.row_group(g).column(ix['bbox.' + c]).statistics
        rows = [g for g in range(m.num_row_groups) if st(g, 'xmin').min < E and st(g, 'xmax').max > W and st(g, 'ymin').min < N and st(g, 'ymax').max > S]
        if not rows: return None
        t = f.read_row_groups(rows); b = lambda c: pc.struct_field(t['bbox'], c)
        return t.filter(pc.and_(pc.and_(pc.less(b('xmin'), E), pc.greater(b('xmax'), W)), pc.and_(pc.less(b('ymin'), N), pc.greater(b('ymax'), S))))
    with ThreadPoolExecutor(16) as ex: L = [t for t in ex.map(scan, files) if t is not None and t.num_rows]
    os.makedirs(TMP, exist_ok=True); pq.write_table(pa.concat_tables(L, promote_options='permissive'), out); return out


def rows(theme, kind):
    import pyarrow.parquet as pq
    L = pq.read_table(download(theme, kind)).to_pylist()
    for r in L: r['g'] = transform(xz, wkb.loads(r['geometry'])); r['name'] = (r['names'] or {}).get('primary') if 'names' in r else None
    return [r for r in L if r['g'].intersects(MAP)]


def polys(g):
    if g.is_empty: return []
    return [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon']


# ---------- relief ----------
ZOOM = 14
def tile_xy(lon, lat):
    n = 2 ** ZOOM; return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
def load_dem():
    a, b = tile_xy(BOX[0], BOX[3]), tile_xy(BOX[2], BOX[1]); X, Y, X1, Y1 = int(a[0]), int(a[1]), int(b[0]), int(b[1])
    def get(q):
        u = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{q[0]}/{q[1]}.png'
        m = np.array(Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=60).read())).convert('RGB')).astype(np.float32); return m[..., 0] * 256 + m[..., 1] + m[..., 2] / 256 - 32768
    with ThreadPoolExecutor(8) as ex: t = list(ex.map(get, [(i, j) for j in range(Y, Y1 + 1) for i in range(X, X1 + 1)]))
    w = X1 - X + 1; return X, Y, np.vstack([np.hstack(t[j * w:j * w + w]) for j in range(Y1 - Y + 1)])


segs, blds, water, land, use, infra = (rows(*a) for a in (('transportation', 'segment'), ('buildings', 'building'), ('base', 'water'), ('base', 'land'), ('base', 'land_use'), ('base', 'infrastructure')))
sea = unary_union([r['g'].buffer(0) for r in water if r['class'] in ('ocean', 'lake', 'dock', 'pond')]).intersection(box(-HX - 300, -HZ - 300, HX + 300, HZ + 300)).simplify(0.6)
sea = unary_union([p for p in polys(sea) if p.area > 400]); shore = MAP.difference(sea)

# ---------- clădiri ----------
LAND = {'Cazinoul Constanța': 1, 'Moscheea Carol I': 2, 'Catedrala Ortodoxă „Sfinții Apostoli Petru și Pavel”': 3, 'Muzeul de Istorie Națională și Arheologie': 4}
peninsula = Polygon([xz(*p) for p in ((28.6525, 44.1790), (28.6660, 44.1790), (28.6680, 44.1690), (28.6575, 44.1690), (28.6520, 44.1750))])
B = []
for r in blds:
    if r['is_underground'] or r['class'] in ('roof', 'shed', 'greenhouse', 'bunker', 'kiosk'): continue
    for p in polys(r['g'].buffer(0)):
        if p.area < 14: continue
        B.append({'p': p, 'r': r, 'lm': LAND.get(r['name'], 0)})

# ---------- străzi ----------
#        semilățime cu dublu sens, cu sens unic, rang
ROAD = {'primary': (7, 5.2, 5), 'secondary': (6.4, 4.6, 4), 'tertiary': (4.6, 3.8, 3), 'residential': (3.3, 3, 2), 'unclassified': (3.3, 3, 2), 'living_street': (3, 2.8, 2), 'service': (2.3, 2.1, 1), 'unknown': (2.3, 2.1, 1), 'pedestrian': (2.6, 2.6, 0)}
names, NI = [''], {'': 0}
raw = []
for r in segs:
    if r['subtype'] != 'road' or r['class'] not in ROAD or r['g'].geom_type != 'LineString': continue
    if any((q['value'] or 0) < 0 for q in r['level_rules'] or []): continue
    one = 0
    for a in r['access_restrictions'] or []:
        w = a.get('when') or {}
        if a['access_type'] == 'denied' and w.get('heading') and not w.get('mode') and not w.get('using') and not a.get('between'): one = 1 if w['heading'] == 'backward' else -1
    line = r['g'] if one >= 0 else LineString(r['g'].coords[::-1]); L = line.length; cs = sorted((c['at'] if one >= 0 else 1 - c['at'], c['connector_id']) for c in r['connectors'])
    for (a, i), (b, j) in zip(cs, cs[1:]):
        g = substring(line, a, b, normalized=True)
        if g.geom_type != 'LineString' or g.length < 0.5 or not MAP.contains(g): continue
        raw.append({'g': g, 'c': r['class'], 'one': abs(one), 'a': i, 'b': j, 'n': r['name'] or ''})
# clădirile care ating carosabilul se retrag; pasajele pe sub clădiri dispar
tree = STRtree([b['p'] for b in B]); E = []
for e in raw:
    w0, w1, rank = ROAD[e['c']]; w = w1 if e['one'] else w0; hit = [int(k) for k in tree.query(e['g'].buffer(w + 1.2))]
    if any(B[k]['p'].intersection(e['g']).length > 1.5 for k in hit) and rank < 2: continue
    d = min([B[k]['p'].distance(e['g']) for k in hit] or [99]); e['w'] = round(max(min(w, d - 0.9), 2.6 if rank > 1 else 1.7), 1); e['k'] = rank; E.append(e)
print('străzi', len(E), round(sum(e['g'].length for e in E) / 1000, 1), 'km')
rt = STRtree([e['g'] for e in E]); keep = []
for b in B:
    p = b['p']
    if not b['lm']:
        for k in rt.query(p.buffer(9)):
            e = E[int(k)]
            if e['g'].distance(p) < e['w'] + 0.7: p = p.difference(e['g'].buffer(e['w'] + 0.75, cap_style='flat', join_style='mitre'))
        p = max(polys(p), key=lambda q: q.area, default=None)
        if p is None: continue
        p = Polygon(p.exterior).simplify(0.35)
        if p.area < 14 or p.buffer(-0.8).is_empty or not MAP.contains(p): continue
    b['p'] = p; keep.append(b)
B = keep
deg = {}
for e in E:
    for k in 'ab': deg.setdefault(e[k], []).append(e)
NID = {k: i for i, k in enumerate(deg)}

def style(b):
    """stil: 0 casă, 1 clădire veche din centru, 2 bloc, 3 sticlă și birouri, 4 hală, 5 clădire publică; plus numărul de etaje"""
    r, a, c = b['r'], b['p'].area, b['r']['class']; f = r['num_floors'] or (round(r['height'] / 3) if r['height'] else 0); h = (int(b['p'].centroid.x * 7.3) ^ int(b['p'].centroid.y * 3.1)) & 255
    if b['lm']: return 6, 3
    mr = b['p'].minimum_rotated_rectangle.exterior.coords; s1, s2 = math.dist(mr[0], mr[1]), math.dist(mr[1], mr[2])
    if c in ('apartments', 'dormitory') or f >= 5: return 2, f or (10 if min(s1, s2) > 14 and h % 3 == 0 else 5)
    if c in ('industrial', 'warehouse', 'garages', 'garage', 'silo', 'hangar'): return 4, f or (1 if a < 200 else 2)
    if c in ('retail', 'commercial', 'office', 'hotel') or (r['name'] and 'Mall' in r['name']): return 3, f or (2 if a < 900 else 3)
    if c in ('school', 'kindergarten', 'university', 'hospital', 'government', 'public', 'civic', 'library', 'college', 'train_station', 'church', 'mosque', 'fire_station'): return 5, f or 2
    if a > 1500: return 3, f or 2
    if b['p'].centroid.within(peninsula) or (a > 260 and h % 2): return 1, f or 2 + h % 2
    return 0, f or (1 if a < 110 or h % 3 else 2)

bt = STRtree([b['p'] for b in B]); roadsG = [e['g'] for e in E]; rt = STRtree(roadsG)
def free(p, r):    # loc liber: fără clădiri la r metri, fără apă
    q = Point(p); return MAP.contains(q) and not len(bt.query(q, 'dwithin', r)) and shore.contains(q)
def offroad(p, r): # metri până la cel mai apropiat carosabil
    q = Point(p); return all(E[int(k)]['g'].distance(q) > E[int(k)]['w'] + r for k in rt.query(q.buffer(10 + r)))

# ---------- suprafețe ----------
green = [r['g'] for r in use if r['class'] in ('garden', 'grass', 'park', 'cemetery', 'village_green', 'flowerbed', 'farmland', 'greenfield', 'allotments')] + [r['g'] for r in land if r['class'] in ('grassland', 'grass', 'scrub', 'forest', 'heath')]
paved = [r['g'] for r in use if r['class'] in ('pedestrian', 'industrial', 'commercial', 'retail', 'school', 'railway', 'pitch', 'playground')] + [r['g'] for r in infra if r['class'] in ('pier', 'breakwater')]
park = [p for r in infra if r['class'] == 'parking' for p in polys(r['g'].buffer(0)) if p.area > 60]
sand = [r['g'] for r in land if r['class'] in ('beach', 'sand')]
clip = lambda L, amin=25, tol=0.5: [p for g in L if g.geom_type in ('Polygon', 'MultiPolygon') for p in polys(g.buffer(0).intersection(shore).simplify(tol)) if p.area > amin]
foot = [r['g'].simplify(0.4) for r in segs if r['subtype'] == 'road' and r['class'] in ('footway', 'path', 'cycleway') and r['subclass'] not in ('sidewalk', 'crosswalk') and r['g'].geom_type == 'LineString' and MAP.contains(r['g'])]
GREEN = unary_union(clip(green)); gt = STRtree(polys(GREEN))
ingreen = lambda p: len(gt.query(Point(p), 'within')) > 0
sandU = unary_union(clip(sand))

# ---------- obiecte ----------
trees, lamps, cars, cross, lights, stops, benches = [], [], [], [], [], [], []
def far(L, p, d, grid={}):
    g = grid.setdefault(id(L), {}); c = (int(p[0] // d), int(p[1] // d))
    for i in range(-1, 2):
        for j in range(-1, 2):
            if any(math.dist(q, p) < d for q in g.get((c[0] + i, c[1] + j), [])): return False
    g.setdefault(c, []).append(p); return True
T = []; LP = []; PC = []
def addtree(p, kind, sp=4.5):
    if free(p, 2.1) and offroad(p, 0.7) and not sandU.dwithin(Point(p), 1) and far(T, p, sp): trees.append((p, kind))
for r in land:
    if r['class'] == 'tree': addtree((r['g'].x, r['g'].y), 0, 2)
    if r['class'] == 'tree_row':
        for k in range(int(r['g'].length // 7) + 1): q = r['g'].interpolate(k * 7); addtree((q.x, q.y), 0)
def at(e, s, o):
    q, a, b = e['g'].interpolate(s), e['g'].interpolate(max(0, s - 1)), e['g'].interpolate(min(e['g'].length, s + 1)); l = math.dist((a.x, a.y), (b.x, b.y)) or 1; tx, tz = (b.x - a.x) / l, (b.y - a.y) / l
    return (q.x + tz * o, q.y - tx * o), math.atan2(tx, tz)      # o > 0: la stânga sensului de mers
junction = lambda e, s, m: (len(deg[e['a']]) > 2 and s < m) or (len(deg[e['b']]) > 2 and e['g'].length - s < m)
CW = [Point(r['g'].centroid) for r in infra if r['class'] == 'crossing']; ct = STRtree(CW)
near = lambda p, r: len(ct.query(Point(p), 'dwithin', r)) > 0
for n, e in enumerate(E):
    L, w = e['g'].length, e['w']
    if e['k'] >= 1:
        step = 30 if e['k'] > 1 else 44; side = 1
        for i in range(int(L // step) + 1):
            s = min(L, step * (i + .5));
            if s >= L and L < 12: continue
            side = -side; p, a = at(e, s, side * (w + 0.7))
            if free(p, 0.5) and offroad(p, 0.35) and far(LP, p, 17): lamps.append((p, a - side * math.pi / 2))
    if e['k'] >= 2:
        for side in (1, -1):
            if e['one'] and side == 1 and e['k'] > 3: pass
            for i in range(int(L // 8)):
                p, _ = at(e, 8 * i + 4, side * (w + 1.5))
                if rnd.random() < (0.55 if e['k'] > 2 else 0.3): addtree(p, 0, 7)
        # mașini parcate lângă bordură, doar unde rămâne loc de trecere
        if e['k'] == 2 and w >= 2.9 or e['k'] == 3 and w > 4.2:
            for side in ((-1, 1) if w > 3.2 else ((-1,) if n % 2 else (1,))):
                if rnd.random() < 0.25: continue
                for i in range(int(L // 5.8)):
                    s = 5.8 * i + 2.9; p, a = at(e, s, side * (w + 0.35))
                    if rnd.random() < 0.42 or junction(e, s, 9) or near(p, 7) or not free(p, 1.5) or not far(PC, p, 5.2): continue
                    if all(f is e or f['g'].distance(Point(p)) > f['w'] + 1 for f in (E[int(k)] for k in rt.query(Point(p).buffer(9)))): cars.append((p, a + (math.pi if side > 0 and not e['one'] else 0) + rnd.uniform(-.03, .03)))
for p in park:
    q = p.minimum_rotated_rectangle.exterior.coords; u, v = ((q[1][0] - q[0][0], q[1][1] - q[0][1]), (q[2][0] - q[1][0], q[2][1] - q[1][1])); lu, lv = math.hypot(*u), math.hypot(*v)
    if lu < lv: q = [q[1], q[2]]; u, v, lu, lv = v, (-u[0], -u[1]), lv, lu
    else: q = [q[0], q[1]]
    if lv < 4.5 or lu < 6: continue
    ux, uz, vx, vz = u[0] / lu, u[1] / lu, v[0] / lv, v[1] / lv
    for row, off in enumerate((2.7, lv - 2.7) if lv > 12 else (lv / 2,)):
        for i in range(int((lu - 1) // 2.7)):
            s = 1.8 + 2.7 * i; c = (q[0][0] + ux * s + vx * off, q[0][1] + uz * s + vz * off)
            if rnd.random() < 0.45 and p.contains(Point(c)) and free(c, 2.2) and all(E[int(k)]['g'].distance(Point(c)) > 4 for k in rt.query(Point(c).buffer(6))) and far(PC, c, 2.5): cars.append((c, math.atan2(vx, vz) + rnd.choice((0, math.pi)) + rnd.uniform(-.04, .04)))
for p in polys(GREEN):
    for _ in range(min(900, int(p.area / 75))):
        a, b, c, d = p.bounds; q = (rnd.uniform(a, c), rnd.uniform(b, d))
        if p.contains(Point(q)): addtree(q, 1 if rnd.random() < 0.16 else 0, 5.5)
blocks = [b for b in B if style(b)[0] == 2]
for b in blocks:
    a, z, c, d = b['p'].buffer(12).bounds
    for _ in range(int(b['p'].area / 90)): addtree((rnd.uniform(a, c), rnd.uniform(z, d)), 0, 7)
def road_at(p, r=14):
    L = [E[int(k)] for k in rt.query(Point(p).buffer(r)) if E[int(k)]['k'] >= 1]; return min(L, key=lambda e: e['g'].distance(Point(p)) - e['k'] * .5, default=None)
XW = []
for r in infra:
    if r['class'] not in ('crossing', 'traffic_signals', 'bus_stop', 'bench') or not MAP.contains(r['g']): continue
    p = r['g'].centroid; p = (p.x, p.y); e = road_at(p)
    if r['class'] == 'bench':
        if free(p, 0.7) and offroad(p, 0.5): benches.append((p, at(e, e['g'].project(Point(p)), 0)[1] if e else rnd.random() * 6.28))
        continue
    if not e: continue
    s = e['g'].project(Point(p)); q, a = at(e, s, 0)
    if r['class'] == 'crossing' and e['k'] >= 2 and e['g'].distance(Point(p)) < 3 and far(XW, q, 5): cross.append((q, a, e['w']))
    if r['class'] == 'traffic_signals':
        for o in range(12):    # la colț, lângă toate străzile intersecției
            c, a = at(e, s, -(e['w'] + .7 + o * .6))
            if free(c, .4) and offroad(c, .3): lights.append((c, a)); break
    if r['class'] == 'bus_stop':
        side = 1 if (p[0] - q[0]) * math.cos(a) - (p[1] - q[1]) * math.sin(a) > 0 else -1; c, _ = at(e, s, side * (e['w'] + 2.1))
        if free(c, 1.6) and offroad(c, 0.9): stops.append((c, a - side * math.pi / 2)); trees[:] = [t for t in trees if math.dist(t[0], c) > 3.2]
trees = [t for t in trees if all(math.dist(t[0], c[0]) > 2.6 for c in cars if abs(c[0][0] - t[0][0]) < 3)]

# ---------- înălțimi ----------
TX, TY, D = load_dem()
def dem(x, z):
    a, b = tile_xy(LON0 + x / KX, LAT0 - z / KY); a = min(D.shape[1] - 1.01, max(0, (a - TX) * 256 - .5)); b = min(D.shape[0] - 1.01, max(0, (b - TY) * 256 - .5)); i, j = int(a), int(b); a -= i; b -= j
    return float((D[j, i] * (1 - a) + D[j, i + 1] * a) * (1 - b) + (D[j + 1, i] * (1 - a) + D[j + 1, i + 1] * a) * b)
ST = 16; nx, nz = 2 * HX // ST + 1, 2 * HZ // ST + 1
G = np.array([[dem(i * ST - HX, j * ST - HZ) for i in range(nx)] for j in range(nz)])
from shapely import points, distance, prepare
P = points(np.stack(np.meshgrid(np.arange(nx) * ST - HX, np.arange(nz) * ST - HZ), -1).reshape(-1, 2)); prepare(sea)
ds = distance(P, sea).reshape(nz, nx)
# satelitul vede și acoperișurile: netezim, dar numai peste uscat, ca faleza să nu coboare în mare
def blur(M, s):
    r = int(s * 3); k = np.exp(-(np.arange(-r, r + 1) / s) ** 2 / 2); f = lambda A: np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, 'edge'), k / k.sum(), 'valid'), 0, np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, 'edge'), k / k.sum(), 'valid'), 1, A)); return f(M)
W = (ds > 0).astype(float); H = blur(np.clip(G, 0, 80) * W, 1.7) / np.maximum(blur(W, 1.7), 1e-3)
H = np.maximum(H, 1.6); H = np.where(ds < 90, 1.8 + (H - 1.8) * np.clip((ds - 8) / 82, 0, 1), H)
for _ in range(300):    # panta maximă, ca străzile să rămână de condus
    m = 0.13 * ST
    for ax in (0, 1):
        q = np.diff(H, axis=ax); x = q - np.clip(q, -m, m); H[tuple(slice(None, -1) if a == ax else slice(None) for a in (0, 1))] += x * .4; H[tuple(slice(1, None) if a == ax else slice(None) for a in (0, 1))] -= x * .4
# la plajă uscatul coboară lin sub apă; în rest malul e un cheu
dn = distance(P, sandU).reshape(nz, nx); H = np.where(dn < 14, np.where(ds > 0, np.minimum(H, .1 + ds * .035), -.9), H)
print('relief', H.min(), H.max(), 'panta', max(abs(np.diff(H, axis=0)).max(), abs(np.diff(H, axis=1)).max()) / ST)

# ---------- scriere ----------
flat = lambda c: [dm(v) for p in c for v in p[:2]]
ring = lambda p: flat(list(p.exterior.coords)[:-1])
def name(n):
    if n not in NI: NI[n] = len(names); names.append(n)
    return NI[n]
def objs(L): return [v for p, a in L for v in (dm(p[0]), dm(p[1]), int(round((a % (2 * math.pi)) * 100)))]
sty = [style(b) for b in B]
data = {
    'half': [HX, HZ], 'names': names,
    'roads': [[NID[e['a']], NID[e['b']], e['k'], dm(e['w']), e['one'], name(e['n']), flat(e['g'].simplify(0.15).coords)] for e in E],
    'buildings': [[s, f, ring(b['p']) if not b['lm'] else ring(b['p'].simplify(0.8)), *([b['lm']] if b['lm'] else [])] for b, (s, f) in zip(B, sty)],
    'sea': [[flat(list(r.coords)[:-1]) for r in (p.exterior, *p.interiors) if Polygon(r).area > 60] for p in polys(sea)],
    'green': [ring(p) for p in polys(GREEN)], 'paved': [ring(p) for p in clip(paved, 60)], 'sand': [ring(p) for p in clip(sand)], 'parking': [ring(p.simplify(.3)) for p in park if MAP.contains(p)],
    'paths': [flat(g.coords) for g in foot if g.length > 6],
    'trees': [v for p, k in trees for v in (dm(p[0]), dm(p[1]), k)], 'lamps': objs(lamps), 'cars': objs(cars), 'lights': objs(lights), 'stops': objs(stops), 'benches': objs(benches),
    'cross': [v for p, a, w in cross for v in (dm(p[0]), dm(p[1]), int(round(a % math.pi * 100)), dm(w))],
    'dem': {'step': ST, 'nx': nx, 'nz': nz, 'h': [int(round(v * 20)) for v in H.reshape(-1)]},
}
out = os.path.join(HERE, '..', 'assets', 'city', 'constanta.json')
json.dump(data, open(out, 'w'), separators=(',', ':'), ensure_ascii=False)
import gzip; print(os.path.getsize(out) // 1024, 'KB, comprimat', len(gzip.compress(open(out, 'rb').read())) // 1024, 'KB', {k: len(v) for k, v in data.items()}, 'stiluri', {s: sum(1 for q in sty if q[0] == s) for s in range(7)})
