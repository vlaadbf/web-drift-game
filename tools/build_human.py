"""Construiește personajul din datele MakeHuman (CC0): corp, haine, păr, schelet redus, texturi.

    python3 tools/build_human.py <makehuman/data> assets/human [om.json]

om.json schimbă trupul și hainele (morphs, height, wear); îl folosește tools/build_people.py pentru trecători.

Scrie human.bin (antet JSON + vârfuri compacte) și texturile .webp folosite de src/human.js.
"""
import json, os, struct, sys
import numpy as np
from PIL import Image

D, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
CFG = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else {}
HEIGHT = CFG.get('height', 1.79)
MORPHS = {
    'macrodetails/caucasian-male-young': 1.0,
    'macrodetails/universal-male-young-averagemuscle-averageweight': 0.75,
    'macrodetails/universal-male-young-maxmuscle-averageweight': 0.25,
    'macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions': 0.35,
}
MORPHS = CFG.get('morphs', MORPHS)


def load(path):
    b = np.load(path, allow_pickle=True)
    return b['coord'].astype(float), b['texco'].astype(float), b['fvert'].astype(int), b['fuvs'].astype(int), b


base, uv, fv, fu, raw = load(f'{D}/3dobjs/base.npz')
targets = np.load(f'{D}/targets.npz', allow_pickle=True)
for name, k in MORPHS.items():
    base[targets[f'targets/{name}.index']] += targets[f'targets/{name}.vector'] * 1e-3 * k

names = raw['fgstr'].tobytes()
starts = list(raw['fgidx']) + [len(names)]
groups = [names[starts[i]:starts[i + 1]].decode().strip('\0') for i in range(len(starts) - 1)]
body = raw['group'] == groups.index('body')

# ---- schelet: 163 de oase reduse la cele pe care le mișcă jocul ----
SIDE = ['L', 'R']
BONES = ['hips', 'spine1', 'spine2', 'chest', 'neck', 'head']
HEADS = ['root', 'spine04', 'spine02', 'spine01', 'neck01', 'head']
for s in SIDE:
    BONES += [f'{b}{s}' for b in ('clav', 'ua1', 'ua2', 'fa1', 'fa2', 'hand', 'thigh', 'shin', 'foot', 'toe')]
    HEADS += [f'{b}.{s}' for b in ('clavicle', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', 'upperleg01', 'lowerleg01', 'foot', 'toe1-1')]
    for f in range(1, 6):
        for j in range(1, 4):
            BONES.append(f'f{f}{j}{s}'); HEADS.append(f'finger{f}-{j}.{s}')


def reduce(name):
    side = name[-1] if name[-2:] in ('.L', '.R') else ''
    n = name[:-2] if side else name
    if n in ('root', 'pelvis', 'spine05'): return 'hips'
    if n in ('spine04', 'spine03'): return 'spine1'
    if n == 'spine02': return 'spine2'
    if n in ('spine01', 'breast'): return 'chest'
    if n.startswith('neck'): return 'neck'
    if n in ('clavicle', 'shoulder01'): return 'clav' + side
    if n.startswith('finger'): return f'f{n[6]}{n[8]}{side}'
    if n.startswith('toe'): return 'toe' + side
    m = {'upperarm01': 'ua1', 'upperarm02': 'ua2', 'lowerarm01': 'fa1', 'lowerarm02': 'fa2', 'wrist': 'hand', 'foot': 'foot'}
    if n in m: return m[n] + side
    if n.startswith('metacarpal'): return 'hand' + side
    if n.startswith('upperleg'): return 'thigh' + side
    if n.startswith('lowerleg'): return 'shin' + side
    return 'head'


W = np.zeros((len(base), len(BONES)))
for name, lst in json.load(open(f'{D}/rigs/default_weights.mhw'))['weights'].items():
    if not lst: continue
    a = np.array(lst); W[a[:, 0].astype(int), BONES.index(reduce(name))] += a[:, 1]
rig = json.load(open(f'{D}/rigs/default.mhskel'))
joint = lambda n, e='head': base[rig['joints'][rig['bones'][n][e]]].mean(0)
heads = np.array([joint(n) for n in HEADS])
tails = np.array([joint(n, 'tail') for n in HEADS])


# ---- haine, păr, ochi: fiecare vârf e legat de trei vârfuri ale corpului ----
def garment(path):
    folder = os.path.dirname(path); scale = np.ones(3); refs, ws, off, gone, obj = [], [], [], set(), None; mode = None
    for line in open(path):
        t = line.split()
        if not t or t[0].startswith('#'): continue
        if t[0] == 'obj_file': obj = t[1]
        elif t[0] in ('x_scale', 'y_scale', 'z_scale'):
            ax = 'xyz'.index(t[0][0]); scale[ax] = abs(base[int(t[1])][ax] - base[int(t[2])][ax]) / float(t[3])
        elif t[0] == 'verts': mode = 'v'
        elif t[0] in ('delete_verts', 'delete'): mode = 'd'
        elif not t[0].lstrip('-').isdigit(): mode = mode if not refs else None
        elif mode == 'v':
            if len(t) == 1: refs.append([int(t[0])] * 3); ws.append([1, 0, 0]); off.append([0, 0, 0])
            else: refs.append([int(q) for q in t[:3]]); ws.append([float(q) for q in t[3:6]]); off.append([float(q) for q in t[6:9]])
        elif mode == 'd':
            i = 0
            while i < len(t):
                a = int(t[i])
                if i + 2 < len(t) and t[i + 1] == '-': gone.update(range(a, int(t[i + 2]) + 1)); i += 3
                else: gone.add(a); i += 1
    refs, ws, off = np.array(refs), np.array(ws), np.array(off)
    co = (base[refs] * ws[..., None]).sum(1) + off * scale
    _, t, f, u, _ = load(f'{folder}/{obj[:-4]}.npz')
    w = (W[refs] * np.clip(ws, 0, None)[..., None]).sum(1)
    return dict(co=co, uv=t, fv=f, fu=u, w=w, gone=gone)


parts = {
    'jacket': garment(f'{D}/clothes/male_casualsuit05/male_casualsuit05.mhclo'),
    'shoes': garment(f'{D}/clothes/shoes02/shoes02.mhclo'),
    'hair': garment(f'{D}/hair/short02/short02.mhclo'),
    'eyes': garment(f'{D}/eyes/low-poly/low-poly.mhclo'),
    'brows': garment(f'{D}/eyebrows/eyebrow001/eyebrow001.mhclo'),
    'lashes': garment(f'{D}/eyelashes/eyelashes01/eyelashes01.mhclo'),
}
if 'wear' in CFG: parts |= {k: garment(f'{D}/{p}.mhclo') for k, p in CFG['wear'].items()}
gone = set().union(*(p['gone'] for p in parts.values()))
hidden = np.zeros(len(base), bool); hidden[list(gone)] = True
keep = body & ~hidden[fv].all(1)
parts = {'skin': dict(co=base, uv=uv, fv=fv[keep], fu=fu[keep], w=W, all=fv[body])} | parts

lo = min(p['co'][p['fv']].reshape(-1, 3)[:, 1].min() for p in parts.values())
hi = base[fv[body]].reshape(-1, 3)[:, 1].max()
K = HEIGHT / (hi - lo)
fit = lambda c: (c - [0, lo, 0]) * K


def normals(co, faces):
    n = np.zeros_like(co); q = co[faces]; c = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1])
    for i in range(4): np.add.at(n, faces[:, i], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


blobs, meta = b'', []
for name, p in parts.items():
    co, f, u = fit(p['co']), p['fv'], p['fu']
    N = normals(co, p.get('all', f)); pair = np.stack([f, u], -1).reshape(-1, 2)
    uniq, inv = np.unique(pair, axis=0, return_inverse=True); q = inv.reshape(-1, 4)
    tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    v, t = uniq[:, 0], uniq[:, 1]; w = p['w'][v]; idx = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, idx, 1); s = ww.sum(1, keepdims=True); ww = np.where(s > 0, ww / np.maximum(s, 1e-9), [1, 0, 0, 0]); idx = np.where(s > 0, idx, BONES.index('head') if name in ('hair', 'eyes', 'brows', 'lashes') else 0)
    if name in ('hair', 'eyes', 'brows', 'lashes'): idx[:] = BONES.index('head'); ww[:] = [1, 0, 0, 0]
    wb = np.floor(ww * 255).astype(int); wb[:, 0] += 255 - wb.sum(1)
    # la vederea din interior se ascund capul, gulerul și umerii: triunghiurile lor vin la urmă
    dom = np.array(BONES)[idx[:, 0]]; core = np.isin(dom, ['head', 'neck', 'chest', 'clavL', 'clavR', 'spine2']); ct = core[tri].any(1); tri = np.concatenate([tri[~ct], tri[ct]])
    arr = [np.round(co[v] * 16384).astype('<i2'), np.zeros((len(v), 1), '<i2'), ]
    P = np.concatenate(arr, 1).tobytes(); Nn = np.concatenate([np.round(N[v] * 127), np.zeros((len(v), 1))], 1).astype('i1').tobytes()
    tc = p['uv'][t].copy(); T = np.round(np.clip(tc, 0, 1) * 65535).astype('<u2').tobytes()
    I = idx.astype('u1').tobytes(); Wb = wb.astype('u1').tobytes(); X = tri.astype('<u2').tobytes(); X += b'\0' * (-len(X) % 4)
    meta.append(dict(name=name, verts=len(v), index=int(tri.size), near=int((~ct).sum() * 3), at=len(blobs))); blobs += P + Nn + T + I + Wb + X
    print(name, len(v), len(tri), tc.min(0), tc.max(0))
hd = json.dumps(dict(bones=BONES, heads=np.round(fit(heads), 5).tolist(), tails=np.round(fit(tails), 5).tolist(), parts=meta), separators=(',', ':')).encode(); hd += b' ' * (-(len(hd) + 4) % 4)
open(f'{OUT}/human.bin', 'wb').write(struct.pack('<I', len(hd)) + hd + blobs)


if CFG: sys.exit()  # hainele trecătorilor își au texturile în build_people.py


# ---- texturi ----
def tex(src, dst, size, q=80, ao=None, used=None, box=None):
    im = Image.open(f'{D}/{src}'); im = im.convert('RGBA' if im.mode == 'RGBA' else 'RGB')
    if ao: a = np.asarray(Image.open(f'{D}/{ao}').convert('L').resize(im.size), float)[..., None] / 255; im = Image.fromarray((np.asarray(im) * (0.25 + 0.75 * a)).astype('u1'))
    if used is not None:
        from PIL import ImageDraw, ImageFilter
        m = Image.new('L', im.size); d = ImageDraw.Draw(m)
        for f in used: d.polygon([(x * im.width, (1 - y) * im.height) for x, y in f], fill=255)
        m = m.filter(ImageFilter.MaxFilter(21)); flat = Image.new('RGB', im.size, tuple(int(c) for c in np.asarray(im)[np.asarray(m) > 0].mean(0))); im = Image.composite(im, flat, m)
    im.resize((size, size), Image.LANCZOS).save(f'{OUT}/{dst}.webp', quality=q, method=6)


s = parts['skin']
tex('skins/textures/young_lightskinned_male_diffuse2.png', 'skin', 2048, 82, used=s['uv'][s['fu']])
c = 'clothes/male_casualsuit05/male_casualsuit05'
tex(f'{c}_diffuse.png', 'jacket', 1024, 82, ao=f'{c}_ao.png'); tex(f'{c}_normal.png', 'jacket_n', 1024, 84)
tex('clothes/shoes02/shoes02_diffuse.png', 'shoes', 512); tex('hair/short02/short02_diffuse.png', 'hair', 1024, 80); tex('eyes/materials/brown_eye.png', 'eyes', 512, 85)
tex('eyelashes/eyelashes01/eyelashes01.png', 'lashes', 256, 80)
tex('eyebrows/eyebrow001/eyebrow001.png', 'brows', 256, 80)
