// GPS: rețeaua de drumuri a județului, cel mai rapid traseu și indicațiile de pe drum.
let net = null, wait = null;
const KMH = [0, 0, 36, 52, 66, 82, 125]; // viteza cu care socotim fiecare rang de drum

/** Descarcă o singură dată rețeaua și o pregătește pentru căutare. */
export function roads() {
  return wait ||= (async () => {
    const r = await fetch(new URL('../assets/judet/drumuri.json', import.meta.url)); if (!r.ok) throw new Error('Harta lipsește');
    const { names, edges } = await r.json(), out = []; let n = 0;
    const list = edges.map(([a, b, k, name, d], id) => {
      const P = new Float32Array(d.length); let x = 0, z = 0, len = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < d.length; i += 2) { x += d[i]; z += d[i + 1]; P[i] = x; P[i + 1] = z; if (i) len += Math.hypot(d[i], d[i + 1]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      n = Math.max(n, a + 1, b + 1); const e = { id, a, b, k: k >> 1, one: k & 1, name: names[name], P, len, x0, x1, z0, z1 }; (out[a] ||= []).push(e); if (!e.one) (out[b] ||= []).push(e); return e;
    });
    const X = new Float32Array(n), Z = new Float32Array(n); for (const e of list) { X[e.a] = e.P[0]; Z[e.a] = e.P[1]; X[e.b] = e.P[e.P.length - 2]; Z[e.b] = e.P[e.P.length - 1]; }
    const back = []; for (const e of list) { (back[e.b] ||= []).push(e.a); if (!e.one) (back[e.a] ||= []).push(e.b); }
    const reach = (i, next) => { const seen = new Uint8Array(n), q = [i]; seen[i] = 1; let c = 1; while (q.length) for (const j of next(q.pop())) if (!seen[j]) { seen[j] = 1; c++; q.push(j); } return c > n / 2 && seen; };
    for (const { a } of list) { const to = reach(a, (i) => (out[i] || []).map((e) => e.a === i ? e.b : e.a)), of = to && reach(a, (i) => back[i] || []); if (of) { for (const e of list) e.lost = !(to[e.a] && to[e.b] && of[e.a] && of[e.b]); break; } } // străzile rupte de restul rețelei nu intră în trasee
    return net = { list, out, X, Z, n };
  })().catch((e) => { wait = null; throw e; });
}

/** Cel mai apropiat drum: { e, s (metri de la capătul a), d, x, z }. */
export function snap(x, z, far = 4000, skip = null, linked = false) {
  let o = null, m = far; for (const e of net.list) { if ((linked && e.lost) || skip?.includes(e) || x < e.x0 - m || x > e.x1 + m || z < e.z0 - m || z > e.z1 + m) continue; let s = 0; const P = e.P; for (let i = 2; i < P.length; i += 2) { const ax = P[i - 2], az = P[i - 1], ex = P[i] - ax, ez = P[i + 1] - az, l = Math.hypot(ex, ez) || 1, t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / l / l)), d = Math.hypot(x - ax - ex * t, z - az - ez * t); if (d < m) { m = d; o = { e, s: s + t * l, d, x: ax + ex * t, z: az + ez * t, tx: ex / l, tz: ez / l }; } s += l; } } return o;
}
const cut = (e, s0, s1) => { // bucata de drum dintre s0 și s1, în ordinea mersului
  const P = e.P, L = [], back = s1 < s0, lo = Math.min(s0, s1), hi = Math.max(s0, s1); let s = 0; const at = (i, l, q) => { const t = l ? (q - s) / l : 0; return [P[i - 2] + (P[i] - P[i - 2]) * t, P[i - 1] + (P[i + 1] - P[i - 1]) * t]; };
  for (let i = 2; i < P.length; i += 2) { const l = Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]); if (s + l >= lo && s <= hi) { if (!L.length) L.push(at(i, l, Math.max(lo, s))); L.push(at(i, l, Math.min(hi, s + l))); } s += l; } return back ? L.reverse() : L;
};

/** Cel mai rapid drum de la un loc la altul, respectând sensurile unice; heading: încotro e întors jucătorul. */
export function route(x, z, tx, tz, heading) {
  const A = snap(x, z, 9000, null, true), ends = [snap(tx, tz, 9000, null, true)]; if (!A || !ends[0]) return null;
  while (ends.length < 4 && ends[ends.length - 1].e.one) { const q = snap(tx, tz, ends[0].d + 40, ends.map((b) => b.e), true); if (!q) break; ends.push(q); } // la drumurile cu două căi, bună e și cealaltă
  let o = null; for (const B of ends) { const R = search(A, B, heading); if (R && (!o || R.time < o.time - 60)) o = R; } return o;
}
function search(A, B, heading) {
  const { out, X, Z, n } = net, cost = new Float64Array(n).fill(Infinity), from = new Array(n), heap = [], v = (e) => KMH[e.k] / 3.6, goal = (i) => Math.hypot(X[i] - B.x, Z[i] - B.z) / (KMH[6] / 3.6);
  const push = (f, i) => { heap.push([f, i]); let c = heap.length - 1; while (c) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } }, pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let p = 0; for (;;) { let c = p * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } } return t; };
  const face = heading === undefined ? 0 : (A.tx * Math.sin(heading) + A.tz * Math.cos(heading)) * 6; // întoarcerea pe loc costă câteva secunde
  let best = Infinity, last = null; if (A.e === B.e && (!A.e.one || B.s >= A.s)) { best = Math.abs(B.s - A.s) / v(A.e) + ((B.s >= A.s ? face : -face) < 0 ? 12 : 0); last = 'direct'; }
  const start = (i, c, p) => { if (c < cost[i]) { cost[i] = c; from[i] = p; push(c + goal(i), i); } }; start(A.e.b, (A.e.len - A.s) / v(A.e) + (face < 0 ? 12 : 0), null); if (!A.e.one) start(A.e.a, A.s / v(A.e) + (face > 0 ? 12 : 0), null);
  while (heap.length) {
    const [f, i] = pop(); if (f >= best) break; const c = cost[i]; if (f > c + goal(i) + 1e-6) continue;
    if (i === B.e.a && c + B.s / v(B.e) < best) { best = c + B.s / v(B.e); last = [i, 0]; } if (i === B.e.b && !B.e.one && c + (B.e.len - B.s) / v(B.e) < best) { best = c + (B.e.len - B.s) / v(B.e); last = [i, B.e.len]; }
    for (const e of out[i] || []) { const j = e.a === i ? e.b : e.a, q = c + e.len / v(e) + 1.5; if (q < cost[j]) { cost[j] = q; from[j] = [e, i]; push(q + goal(j), j); } }
  }
  if (!last) return null; const L = []; // bucățile, în ordine
  if (last === 'direct') L.push([A.e, cut(A.e, A.s, B.s)]); else { let i = last[0]; const mid = []; while (from[i]) { const [e, p] = from[i]; mid.push([e, e.a === p ? cut(e, 0, e.len) : cut(e, e.len, 0)]); i = p; } L.push([A.e, cut(A.e, A.s, i === A.e.b && !(A.e.a === A.e.b && face < 0 && !A.e.one) ? A.e.len : 0)], ...mid.reverse(), [B.e, cut(B.e, last[1], B.s)]); }
  return follow(L, best);
}

/** Traseul gata de urmat: punctele, distanțele și locurile unde se cotește. */
function follow(L, time) {
  const P = [], S = [], joints = []; for (const [e, pts] of L) { if (P.length) joints.push([S[S.length - 1], e]); for (const p of pts) { const q = P[P.length - 1]; if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.4) continue; S.push(q ? S[S.length - 1] + Math.hypot(p[0] - q[0], p[1] - q[1]) : 0); P.push(p); } }
  if (P.length < 2) { P.push([P[0][0] + 1, P[0][1]]); S.push(1); } const len = S[S.length - 1];
  const at = (s) => { let a = 0, b = S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; S[m] <= s ? a = m : b = m; } const t = Math.min(1, Math.max(0, (s - S[a]) / (S[b] - S[a] || 1))); return [P[a][0] + (P[b][0] - P[a][0]) * t, P[a][1] + (P[b][1] - P[a][1]) * t]; };
  const dir = (s, e) => { const a = at(Math.max(0, s)), b = at(Math.min(len, e)); return Math.atan2(b[0] - a[0], b[1] - a[1]); }, turns = [];
  for (const [s, e] of joints) { if ((net.out[e.a]?.length || 0) < 2 && (net.out[e.b]?.length || 0) < 2) continue; const t = dir(s - 22, s - 2) - dir(s + 2, s + 22), a = Math.atan2(Math.sin(t), Math.cos(t)); const wide = dir(s - 110, s - 50) - dir(s + 50, s + 110), straight = Math.abs(Math.atan2(Math.sin(wide), Math.cos(wide))) < 0.5; if (Math.abs(a) > 0.6 && !straight && !(turns.length && s - turns[turns.length - 1].s < 18)) turns.push({ s, a, name: e.name }); } // a > 0: la dreapta; un sens giratoriu trecut drept înainte nu e viraj
  let i = 0; const R = { P, S, len, time, turns, s: 0, off: 0,
    /** Unde e jucătorul pe traseu; caută mai întâi în jurul ultimului loc. */
    locate(x, z) { let o = 1e9, q = i, s = 0; const scan = (a, b) => { for (let k = Math.max(1, a); k < Math.min(P.length, b); k++) { const ax = P[k - 1][0], az = P[k - 1][1], ex = P[k][0] - ax, ez = P[k][1] - az, l2 = ex * ex + ez * ez || 1, t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / l2)), d = Math.hypot(x - ax - ex * t, z - az - ez * t); if (d < o - 0.01) { o = d; q = k; s = S[k - 1] + t * Math.sqrt(l2); } } }; scan(i - 6, i + 40); if (o > 40) scan(1, P.length); i = q; R.s = s; R.off = o; return o; },
    next() { return turns.find((t) => t.s > R.s - 4) || null; } };
  return R;
}
export const km = (m) => m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString('ro-RO', { maximumFractionDigits: m < 9950 ? 1 : 0 })} km`;
export const network = () => net;
