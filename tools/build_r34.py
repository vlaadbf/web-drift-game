"""Pregătește „Nissan Skyline R34 GT-R” de Lexyc16 (sketchfab.com, CC Attribution 4.0) pentru joc.
Intrare: folderul glTF dezarhivat (scene.gltf, scene.bin, textures/). Ieșire: assets/r34/.
Rulare: python -I tools/build_r34.py <folder>   (cere pachetele numpy și pillow)
"""
import json, os, struct, sys
import numpy as np
from PIL import Image

SRC = sys.argv[-1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'r34'); os.makedirs(OUT, exist_ok=True)
SCALE = 13000; K = 1.377  # modelul are 1,93 unități între punți; mașina adevărată are 2,665 m
doc = json.load(open(f'{SRC}/scene.gltf')); raw = open(f'{SRC}/scene.bin', 'rb').read()


def acc(i):
    a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]; w = int(t[2])
    return np.ndarray((a['count'], n), t, raw, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', 0) or n * w, w)).copy()


def parts(P, T):  # piese legate între ele
    w = np.unique(np.round(P, 5), axis=0, return_inverse=True)[1].ravel()[T]; par = np.arange(w.max() + 1); e = np.concatenate([w[:, :2], w[:, 1:]])
    while True:
        lo = np.minimum(par[e[:, 0]], par[e[:, 1]]); q = par.copy(); np.minimum.at(q, e[:, 0], lo); np.minimum.at(q, e[:, 1], lo); q = q[q]
        if (q == par).all(): return par[w[:, 0]]
        par = q


def inside(poly, z, y):
    r = np.zeros(len(z), bool)
    for (az, ay), (bz, by) in zip(poly, poly[1:] + poly[:1]):
        with np.errstate(divide='ignore', invalid='ignore'): r ^= ((ay > y) != (by > y)) & (z < (bz - az) * (y - ay) / (by - ay) + az)
    return r


# rostul din jurul ușii, citit de pe model (z spre față, y în sus); deasupra liniei geamului ușa se oprește
DOOR = [(.668, .905), (.658, .892), (.692, .863), (.714, .82), (.74, .74), (.754, .66), (.76, .59), (.752, .48), (.738, .40), (.718, .35), (.652, .297), (-.41, .305), (-.492, .373), (-.55, .48), (-.58, .58), (-.597, .70), (-.594, .85), (-.576, .916), (-.57, .96), (.64, .96)]
groups = {}
def put(g, m, P, N, U, tri): 
    if len(tri): groups.setdefault((g, m), []).append((P[tri.ravel()], N[tri.ravel()], U[tri.ravel()]))


for mesh in doc['meshes']:
    p = mesh['primitives'][0]; at = p['attributes']; mat = doc['materials'][p['material']]['name']; P, N, U = acc(at['POSITION']), acc(at['NORMAL']), acc(at['TEXCOORD_0']); T = acc(p['indices']).reshape(-1, 3).astype(int)
    P = np.stack([P[:, 0] - 1.7693, P[:, 2] - .2652, -P[:, 1] - .7847], 1) * K; N = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); U = np.stack([U[:, 0], 1 - U[:, 1]], 1)
    c = parts(P, T)
    for r in np.unique(c):
        t = T[c == r]; q = P[t.ravel()]; lo, hi = q.min(0), q.max(0); m = (lo + hi) / 2; side = abs(m[0]) > .4; left = m[0] > 0
        # roțile: păstrăm una singură, cea din stânga față, mutată în origine; tamburul negru din spatele spițelor lipsește, jocul pune acolo discul și etrierul
        if mat in ('Material.010', 'Material.012') or mat == 'Material.003' and side and hi[1] < .56 and abs(abs(m[2]) - 1.33) < .03 and abs(hi[0] - lo[0]) < .01:
            if left and m[2] > 0 and not (mat == 'Material.010' and len(t) < 500 or mat == 'Material.003' and len(t) < 100): put('wheel', {'Material.010': 'tire', 'Material.012': 'rim', 'Material.003': 'rimback'}[mat], P - [.7145, .3235, 1.3305], N, U, t)
            continue
        if mat == 'Material.001':
            if len(t) > 5000:
                C = P[t].mean(1); d = (C[:, 0] > .55) & inside(DOOR, C[:, 2], C[:, 1]); dr = (C[:, 0] < -.55) & inside(DOOR, C[:, 2], C[:, 1])
                put('door', 'paint', P, N, U, t[d]); put('body', 'paint', P, N, U, t[~d & ~dr])
                # căptușeala: pielea plafonului și a stâlpilor, împinsă spre interior
                y, z = P[t][:, :, 1].min(1), P[t][:, :, 2]; out = (N[t].mean(1) * (C - [0, .93, -.35])).sum(1) > 0; h = t[(y > .94) & (z.min(1) > -1.65) & (z.max(1) < .72) & out & (np.abs(C[:, 0]) < .8)]
                put('body', 'headliner', P * [.955, 1, 1] - [0, .016, 0], -N, U, h[:, ::-1])
            elif side and hi[1] < 1.05 and lo[2] > -.6 and hi[2] < .65: # mânerul și oglinda
                if left: put('door', 'paint', P, N, U, t)
            else: put('body', 'paint', P, N, U, t)
            continue
        name = {'Material': 'lens', 'Material.002': 'plastic', 'Material.003': 'plastic', 'Material.004': 'chrome', 'Material.005': 'chrome', 'Material.006': 'windows', 'Material.008': 'mesh', 'Material.009': 'tail', 'Material.011': 'amber', 'Material.013': 'plastic', 'Material.015': 'red', 'Material.032': 'emblems'}[mat]
        if mat == 'Material.005' and len(t) == 160: name = 'plastic'  # lama eleronului
        if mat in ('Material.004', 'Material.005') and m[2] > 1.6 and abs(m[0]) > .3: name = 'lamp' if mat == 'Material.004' and len(t) in (96, 59) else 'lamphi'
        if mat == 'Material.006' and len(t) == 48:
            if left: put('door', 'side_mirror', P, N, U, t)
            continue
        if mat == 'Material.006' and side and len(t) == 148 or mat == 'Material.003' and len(t) == 96 and side:  # geamul ușii, triunghiul de la oglindă
            if left: put('door', name, P, N, U, t)
            continue
        if mat == 'Material.002' and len(t) == 702:  # rama geamurilor laterale: partea din față merge cu ușa
            z = P[t][:, :, 2].mean(1)
            if left: put('door', name, P, N, U, t[z > -.508])
            put('body', name, P, N, U, t[z <= -.508]); continue
        put('body', name, P, N, U, t)

TEX = {'mesh', 'tail', 'amber', 'tire', 'emblems'}
blob, meta = b'', []
for (g, mat), items in sorted(groups.items()):
    P, N, U = (np.concatenate([i[k] for i in items]) for k in range(3)); uv = mat in TEX; fine = mat in ('paint', 'windows'); e = {}
    a = [np.round(P * SCALE).astype('<i2'), np.round(N * (32767 if fine else 127)).astype('<i2')]
    if uv: lo = U.min(0); rg = np.maximum(U.max(0) - lo, 1e-6); a.append(np.round((U - lo) / rg * 65535).astype('<u2').view('<i2')); e = dict(uvo=lo.round(5).tolist(), uvs=rg.round(5).tolist())
    q, inv = np.unique(np.concatenate(a, 1), axis=0, return_inverse=True); inv = inv.reshape(-1, 3); inv = inv[(inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])]; assert len(q) < 65536
    pad = np.zeros((len(q), 1)); by = np.concatenate([q[:, :3], pad], 1).astype('<i2').tobytes() + np.concatenate([q[:, 3:6], pad], 1).astype('<i2' if fine else 'i1').tobytes()
    if uv: by += q[:, 6:8].astype('<i2').tobytes()
    by += inv.astype('<u2').tobytes(); by += b'\0' * (-len(by) % 4)
    meta.append(dict(g=g, m=mat, v=len(q), i=int(inv.size), uv=int(uv), fine=int(fine), at=len(blob), **e)); blob += by; print(g, mat, len(q), len(inv), P.min(0).round(3), P.max(0).round(3))
hd = json.dumps(dict(scale=SCALE, parts=meta), separators=(',', ':')).encode(); hd += b' ' * (-(len(hd) + 4) % 4)
open(f'{OUT}/car.bin', 'wb').write(struct.pack('<I', len(hd)) + hd + blob); print('car.bin', len(blob))

for src, name, size, mode in (('008_baseColor', 'mesh', 256, 'RGBA'), ('009_baseColor', 'tail', 256, 'RGB'), ('010_baseColor', 'tire', 1024, 'RGB'), ('011_baseColor', 'lens', 512, 'RGB'), ('011_normal', 'lens_n', 512, 'RGB'), ('032_baseColor', 'emblems', 256, 'RGB')):
    i = Image.open(f'{SRC}/textures/Material.{src}.png').convert(mode); i.resize((size, size * i.height // i.width), Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=84, method=6)
