"""Pregătește caroseria din „[FREE] BMW M3 E30” de TinoD2 (sketchfab.com, CC Attribution 4.0) pentru joc.
Intrare: folderul dezarhivat cu E30_Final01.blend și BMW_E30_M3_TEXTURES. Ieșire: assets/car/.
Rulare: python -I tools/build_car.py <folder>   (cere pachetele bpy, numpy, pillow)
"""
import json, os, struct, sys
import bpy, numpy as np
from PIL import Image

SRC = sys.argv[-1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'car'); os.makedirs(OUT, exist_ok=True)
TX = f'{SRC}/BMW_E30_M3_TEXTURES'; SHIFT = -0.055; SCALE = 13000
bpy.ops.wm.open_mainfile(filepath=f'{SRC}/E30_Final01.blend', load_ui=False, use_scripts=False)


def game(p):  # Blender (x stânga, -y înainte, z sus) -> joc (x stânga, y sus, z înainte)
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)


def read(name):
    o = bpy.data.objects[name]; m = o.data; M = np.array(o.matrix_world); n = len(m.vertices)
    P = np.empty(n * 3); m.vertices.foreach_get('co', P); P = game(P.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])
    N = np.empty(len(m.loops) * 3); m.corner_normals.foreach_get('vector', N); N = game(N.reshape(-1, 3) @ np.linalg.inv(M[:3, :3])); N /= np.linalg.norm(N, axis=1, keepdims=True)
    U = np.empty(len(m.loops) * 2); m.uv_layers.active.data.foreach_get('uv', U); U = U.reshape(-1, 2)
    m.calc_loop_triangles(); T = np.array([t.loops[:] for t in m.loop_triangles]); mi = np.array([t.material_index for t in m.loop_triangles])
    V = np.array([l.vertex_index for l in m.loops]); mats = [s.name.replace('BMW_E30_M3_', '') for s in o.material_slots]
    # piese legate între ele
    par = np.arange(n)
    e = np.array([x.vertices[:] for x in m.edges])
    while True:
        lo = np.minimum(par[e[:, 0]], par[e[:, 1]]); q = par.copy(); np.minimum.at(q, e[:, 0], lo); np.minimum.at(q, e[:, 1], lo); q = q[q]
        if (q == par).all(): break
        par = q
    return dict(P=P, N=N, U=U, T=T, V=V, mat=np.array(mats)[mi], part=par[V[T[:, 0]]], root=par)


b = read('BMW_E30_M3_BODY'); b['P'][:, 2] += SHIFT
groups = {}
def put(group, mat, d, tri, uv=True, shell=0.0):
    if len(tri): groups.setdefault((group, mat), []).append((d, tri, uv, shell))

for r in np.unique(b['part']):
    sel = b['part'] == r; q = b['P'][b['root'] == r]; lo, hi = q.min(0), q.max(0); c = (lo + hi) / 2; ax = min(abs(lo[0]), abs(hi[0])) if lo[0] * hi[0] > 0 else 0
    isdoor = ax > 0.45 and lo[2] > -0.61 and hi[2] < 0.75 and lo[1] > 0.25
    if isdoor and c[0] < 0: continue  # ușa dreaptă e ușa stângă în oglindă
    g = 'door' if isdoor else 'body'
    for mat in np.unique(b['mat'][sel]):
        t = b['T'][sel & (b['mat'] == mat)]; name = mat.lower()
        if mat == 'BLACKOUT' and lo[1] > 0.7: continue  # cutia neagră din habitaclu: avem interior adevărat
        if mat == 'BLACKOUT' and lo[0] > 0.12 and hi[0] < 0.51 and lo[1] > 0.65 and lo[2] > 0.15 and hi[2] < 0.37: continue  # volanul simplu al modelului: avem volanul nostru, care se învârte
        if mat == 'LENS':
            name = 'tail' if c[2] < 0 else 'amber' if c[1] < 0.5 else 'lens'
        elif mat == 'HEADLIGHT_REFLECTOR': name = 'lamp' if abs(c[0]) > 0.5 else 'lamphi'
        elif mat == 'TAILLIGHT_REFLECTOR': continue  # e ascuns în spatele dispersorului opac
        elif mat == 'PLASTIC' and c[2] > 0.6 and lo[1] > 0.83 and hi[1] < 1.0 and abs(c[0]) < 0.62: name = 'wiper'
        put(g, name, b, t, mat in ('PAINT', 'EMBLEMS', 'LENS', 'HEADLIGHT_REFLECTOR'))
        if mat == 'PAINT' and not isdoor:  # căptușeala: pielea plafonului și a stâlpilor, împinsă spre interior
            y = b['P'][b['V'][t]][:, :, 1].min(1); z = b['P'][b['V'][t]][:, :, 2]; ny = b['N'][t].mean(1); C = b['P'][b['V'][t]].mean(1)
            out = (ny * (C - [0, 0.95, -0.4])).sum(1) > 0
            if hi[1] > 1.3: put('body', 'headliner', b, t[(y > 0.9) & (z.min(1) > -1.75) & (z.max(1) < 0.9) & out], False, 0.018)

W = {}
for k, n in dict(rim='BMW_E30_M3_RIM.001', tire='BMW_E30_M3_TIRE.001', brake='Brake_disc.001', caliper='Brembo_Calipers.001').items():
    d = read(n); L = np.array(bpy.data.objects[n].location); d['P'] -= game(L[None])[0]; put('caliper' if k == 'caliper' else 'wheel', k, d, d['T'])

blob, meta = b'', []
for (g, mat), items in sorted(groups.items()):
    P, N, U = [], [], []
    for d, t, uv, sh in items:
        t = t.reshape(-1); p = d['P'][d['V'][t]]; n = d['N'][t]
        if sh: p = p * [0.955, 1, 1] - [0, sh, 0]; n = -n; k = np.arange(len(t)).reshape(-1, 3)[:, ::-1].reshape(-1); p, n, t = p[k], n[k], t[k]
        P.append(p); N.append(n); u = d['U'][t].reshape(-1, 3, 2); U.append((u - np.floor(u.mean(1, keepdims=True))).reshape(-1, 2))  # insulele mutate cu un pătrat întreg revin în 0..1
    P, N, U = map(np.concatenate, (P, N, U)); uv = items[0][2]; fine = mat in ('paint', 'windows')
    # vopseaua are normale pe 16 biți, altfel reflexiile fac trepte
    a = [np.round(P * SCALE).astype('<i2'), np.round(N * (32767 if fine else 127)).astype('<i2')] + ([np.round(np.clip(U, 0, 1) * 65535).astype('<u2').view('<i2')] if uv else [])
    q, inv = np.unique(np.concatenate(a, 1), axis=0, return_inverse=True); inv = inv.reshape(-1, 3)
    inv = inv[(inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])]; assert len(q) < 65536
    pad = np.zeros((len(q), 1)); by = np.concatenate([q[:, :3], pad], 1).astype('<i2').tobytes()
    by += np.concatenate([q[:, 3:6], pad], 1).astype('<i2' if fine else 'i1').tobytes()
    if uv: by += q[:, 6:8].astype('<i2').tobytes()
    by += inv.astype('<u2').tobytes(); by += b'\0' * (-len(by) % 4)
    meta.append(dict(g=g, m=mat, v=len(q), i=int(inv.size), uv=int(uv), fine=int(fine), at=len(blob))); blob += by
    print(g, mat, len(q), len(inv), P.min(0).round(3), P.max(0).round(3))
hd = json.dumps(dict(scale=SCALE, parts=meta), separators=(',', ':')).encode(); hd += b' ' * (-(len(hd) + 4) % 4)
open(f'{OUT}/car.bin', 'wb').write(struct.pack('<I', len(hd)) + hd + blob); print('car.bin', len(blob))


# ---- texturi ----
def im(p): 
    i = Image.open(f'{TX}/{p}'); return Image.fromarray((np.asarray(i) / 257).astype('u1')) if i.mode.startswith('I') else i
def save(i, name, size, q=82): i.convert('RGB').resize((size, size), Image.LANCZOS).save(f'{OUT}/{name}.webp', quality=q, method=6)
def mul(a, b): a = np.asarray(a.convert('RGB'), float); return Image.fromarray((a * (np.asarray(b.convert('L').resize((a.shape[1], a.shape[0])), float)[..., None] / 255)).astype('u1'))
def orm(ao, r, m=None):  # G = rugozitate, B = metal
    r = im(r).convert('L'); return Image.merge('RGB', (Image.new('L', r.size, 255), r, im(m).convert('L') if m else Image.new('L', r.size, 0)))

save(im('BMW_E30_M3_AO/BMW_E30_M3_PAINT_ambient_occlusion.png'), 'paint_ao', 1024, 80)
save(im('BMW_E30_M3_LENS/BMW_E30_M3_LENS_COLOR.png'), 'lens', 512, 88); save(im('BMW_E30_M3_LENS/BMW_E30_M3_LENS_NORMAL.png'), 'lens_n', 1024, 86)
save(im('BMW_E30_M3_EMBLEMS/BMW_E30_M3_EMBLEMS_COLOR.png'), 'emblems', 512, 88)
save(im('BMW_E30_M3_HEADLIGHT_REFLECTOR/BMW_E30_M3_HEADLIGHT_REFLECTOR_EMISSION.png'), 'lamp', 256, 85)
for n, d, size in (('rim', 'BMW E30_Wheel_Textures/E30_Rim/BMW_E30_M3_RIM', 1024), ('tire', 'BMW E30_Wheel_Textures/E30_Tire/BMW_E30_M3_TIRE', 1024)):
    save(mul(im(f'{d}_Base_color.png'), im(f'{d}_Mixed_AO.png')), n, size); save(im(f'{d}_Normal_OpenGL.png'), n + '_n', size, 86)
d = 'BMW E30_Wheel_Textures/E30_Rim/BMW_E30_M3_RIM'; save(orm(None, f'{d}_Roughness.png', f'{d}_Metallic.png'), 'rim_orm', 512, 85)
save(im('Brake_Disc_Textures/Brake_Disc_Base_color.png'), 'brake', 256); save(im('Brake_Disc_Textures/Brake_Disc_Normal_OpenGL.png'), 'brake_n', 512)
save(mul(im('Calipers_Textures/Caliper_Bake_Base_color_Red.png'), im('Calipers_Textures/Caliper_Bake_Mixed_AO.png')), 'caliper', 256)
# stopuri aprinse: doar sticla roșie, fără mersul înapoi și semnalizatoare
a = np.asarray(im('BMW_E30_M3_LENS/BMW_E30_M3_LENS_COLOR.png').convert('RGB'), float); red = np.clip((a[..., 0] - 2.6 * a[..., 1]) / 60, 0, 1) * a[..., 0]
save(Image.fromarray(np.stack([red, red * 0.13, red * 0.05], -1).astype('u1')), 'tail_e', 512, 85)
