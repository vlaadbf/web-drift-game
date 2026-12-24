#!/usr/bin/env python3
"""Găsește copacii județului în harta înălțimii coroanelor (Meta și World Resources Institute, „Canopy Height Maps v2”, 1 m, CC BY 4.0)
și scrie copaci.npy: longitudine, latitudine, înălțime în metri, cât de des e pâlcul (0..1).  Rulare:
  pip install numpy scipy rasterio && python3 tools/canopy.py [dosar pentru datele descărcate]
"""
import math, os, sys, urllib.error, urllib.request
from concurrent.futures import ProcessPoolExecutor
import numpy as np, rasterio
from rasterio.windows import Window
from scipy import ndimage

TMP = sys.argv[1] if len(sys.argv) > 1 else '/tmp/judet'
URL = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/'
R, STEP, PAD = 20037508.342789244, 4096, 24


def tiles(west, south, east, north, z=10):
    f = lambda lon, lat: (int((lon + 180) / 360 * 2 ** z), int((.5 - math.asinh(math.tan(math.radians(lat))) / (2 * math.pi)) * 2 ** z))
    a, b = f(west, north), f(east, south)
    return [''.join(str((x >> i & 1) + 2 * (y >> i & 1)) for i in range(z - 1, -1, -1)) for y in range(a[1], b[1] + 1) for x in range(a[0], b[0] + 1)]


def crowns(key):
    path = os.path.join(TMP, f'chm_{key}.tif'); out = [np.zeros((0, 4))]
    if not os.path.exists(path):
        try: urllib.request.urlretrieve(URL + key + '.tif', path + '.part')
        except urllib.error.HTTPError: return out[0]      # numai mare: nu există placă
        os.rename(path + '.part', path)
    with rasterio.open(path) as d:
        for j in range(0, d.height, STEP):
            for i in range(0, d.width, STEP):
                A = d.read(1, window=Window(i - PAD, j - PAD, STEP + 2 * PAD, STEP + 2 * PAD), boundless=True, fill_value=0).astype(np.float32)
                if A.max() < 3: continue
                g = ndimage.gaussian_filter(A, 1.6); y, x = np.nonzero((g == ndimage.maximum_filter(g, size=7)) & (g > 2.2)); k = (y >= PAD) & (x >= PAD) & (y < STEP + PAD) & (x < STEP + PAD); y, x = y[k], x[k]
                X = d.transform.c + (i + x - PAD + .5) * d.transform.a; Y = d.transform.f + (j + y - PAD + .5) * d.transform.e
                out.append(np.stack([X / R * 180, np.degrees(2 * np.arctan(np.exp(Y / R * math.pi)) - math.pi / 2), ndimage.maximum_filter(A, size=5)[y, x], ndimage.uniform_filter((A > 2).astype(np.float32), 21)[y, x]], 1))
    return np.concatenate(out)


if __name__ == '__main__':
    os.makedirs(TMP, exist_ok=True)
    with ProcessPoolExecutor(3) as ex: A = np.concatenate(list(ex.map(crowns, tiles(27.25, 43.70, 28.80, 44.80))))
    np.save(os.path.join(TMP, 'copaci.npy'), A); print(len(A), 'copaci')
