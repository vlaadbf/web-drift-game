#!/usr/bin/env python3
"""Citește din planeta OpenStreetMap doar etichetele drumurilor mari din județ (benzi, sensuri), pe care Overture nu le are.

Fișierul planetei e sortat după tip și număr, așa că se caută blocurile potrivite cu cereri pe bucăți, fără să se descarce tot (circa 20 GB din 96).
Rulare, după o primă descărcare făcută de build_judet.py:  python3 tools/osm_tags.py [dosar pentru datele descărcate]
"""
import bisect, json, os, struct, sys, time, zlib
from concurrent.futures import ThreadPoolExecutor
from multiprocessing import Pool
import urllib3

TMP = sys.argv[1] if len(sys.argv) > 1 else '/tmp/judet'
URL = 'https://osm-pds.s3.amazonaws.com/2026/planet-261214.osm.pbf'
MARK, BIG = b'\x0a\x07OSMData', 1 << 60
http = urllib3.ProxyManager(os.environ['HTTPS_PROXY'], maxsize=20) if os.environ.get('HTTPS_PROXY') else urllib3.PoolManager(maxsize=20)
SIZE = 0


def get(a, b):
    for n in range(6):
        try:
            r = http.request('GET', URL, headers={'Range': f'bytes={a}-{b - 1}'}, timeout=60)
            if r.status == 206: return r.data
        except urllib3.exceptions.HTTPError: pass
        time.sleep(1 + n)
    raise SystemExit('planeta nu răspunde')


def varint(b, i):
    s = v = 0
    while True:
        c = b[i]; i += 1; v |= (c & 127) << s; s += 7
        if c < 128: return v, i


def fields(b):
    i = 0
    while i < len(b):
        k, i = varint(b, i); t = k & 7
        if t == 0: v, i = varint(b, i)
        elif t == 2: l, i = varint(b, i); v = b[i:i + l]; i += l
        else: l = 4 if t == 5 else 8; v = b[i:i + l]; i += l
        yield k >> 3, v


def block(off):
    """Primul bloc care începe la off sau după: (început, sfârșit, conținut)."""
    d = get(off, min(SIZE, off + 400000)); p = d.find(MARK)
    while True:
        if p < 4:
            if len(d) > 6e6 or off + len(d) >= SIZE: return None
            d += get(off + len(d), min(SIZE, off + len(d) + 800000)); p = d.find(MARK, 4); continue
        n = struct.unpack('>I', d[p - 4:p])[0]
        if n < 40: break
        p = d.find(MARK, p + 1)
    s = p + n; e = s + dict(fields(d[p:s]))[3]
    if e > len(d): d += get(off + len(d), off + e)
    z = dict(fields(d[s:e])); return off + p - 4, off + e, zlib.decompress(z[3]) if 3 in z else z[1]


def ways(raw, want):
    """(primul număr, ultimul număr, {număr: etichete}); nodurile dau -1, relațiile BIG."""
    lo = hi = None; found = {}; table = b''
    for f, v in fields(raw):
        if f == 1: table = v
        elif f == 2:
            for g, w in fields(v):
                if g == 4: return BIG, BIG, {}
                if g != 3: continue
                it = fields(w); n = next(it)[1]; lo = n if lo is None else lo; hi = n
                if n in want: d = dict(it); found[n] = d.get(2, b''), d.get(3, b'')
    if lo is None: return -1, -1, {}
    if found:
        text = [v for _, v in fields(table)]
        def words(b):
            i, out = 0, []
            while i < len(b): v, i = varint(b, i); out.append(text[v].decode())
            return out
        found = {n: dict(zip(words(a), words(b))) for n, (a, b) in found.items()}
    return lo, hi, found


def part(ids):
    global SIZE
    SIZE = int(http.request('HEAD', URL).headers['content-length']); want, tags = set(ids), {}
    def probe(off):
        b = block(off)
        if not b: return None
        lo, hi, found = ways(b[2], want); tags.update(found); return b[0], b[1], lo, hi
    def solve(job):
        stack, back = [job], {}
        while stack:
            lo, hi, a, b, L = stack.pop(); L = [x for x in L if x not in tags]
            if not L or hi - lo < 200: continue
            f = (L[len(L) // 2] - a) / max(1, b - a); m = lo if hi - lo < 4e6 else max(lo, lo + int((hi - lo) * min(.97, max(0, f))) - back.get(hi, 0)); r = probe(m)
            if (not r or r[0] >= hi) and m > lo: m = lo; r = probe(lo)
            if not r or r[0] >= hi: continue
            s, e, x, y = r; under, over = [q for q in L if q < x], [q for q in L if q > y]
            if under and s > lo and m > lo: back[s] = int(back.get(hi, 0) * 2 + 2.4e6) if s - m < 3e6 else 0; stack.append((lo, s, a, x, under))   # se retrage tot mai mult, ca să nu nimerească același bloc
            if over: stack.append((e, hi, y, b, over))
    with ThreadPoolExecutor(16) as ex:
        P = sorted(r for r in ex.map(probe, [int(SIZE * (.3 + .7 * i / 400)) for i in range(400)]) if r); jobs = []
        for p, q in zip(P, P[1:]):
            if q[2] < 0 or p[3] >= BIG: continue
            L = ids[bisect.bisect_right(ids, p[3]):bisect.bisect_left(ids, q[2])]
            if L: jobs.append((p[1], q[0], max(0, p[3]), q[2] if q[2] < BIG else ids[-1] + 1, L))
        list(ex.map(solve, jobs))
    return tags


if __name__ == '__main__':
    import pyarrow.parquet as pq
    big = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary'}
    rows = pq.read_table(os.path.join(TMP, 'segment.parquet'), columns=['class', 'sources']).to_pylist()
    ids = sorted({int(s['record_id'].split('@')[0][1:]) for r in rows if r['class'] in big for s in r['sources'] if (s['record_id'] or '')[:1] == 'w'})
    with Pool(4) as pool: tags = {k: v for t in pool.map(part, [ids[len(ids) * i // 4:len(ids) * (i + 1) // 4] for i in range(4)]) for k, v in t.items()}
    with open(os.path.join(TMP, 'osm_tags.json'), 'w') as f: json.dump(tags, f, ensure_ascii=False)
    print(len(tags), 'din', len(ids), 'drumuri')
