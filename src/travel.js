// Harta mare a județului: o muți cu degetul, o mărești cu două, atingi orice loc și alegi GPS sau teleportare.
import { km, network, roads, route, snap } from './gps.js';

const BOX = [-110592, -69632, 12288, 51200]; // marginile imaginii, în metri
const $ = (s) => document.querySelector(s), INK = ['', '', '#c9cbc6', '#e6e4dc', '#f4eeda', '#ffd97c', '#ff9458'];

export function createTravel({ places, zones, map, open, close, go, at, say }) {
  const el = $('#travel'), cv = el.querySelector('canvas'), g = cv.getContext('2d'), card = $('#pick'), title = card.querySelector('b'), info = card.querySelector('span'), gpsB = $('#pickgps'), goB = $('#pickgo'), hint = el.querySelector('p'), hud = $('#gps'), arrow = hud.querySelector('svg'), dist = hud.querySelector('b'), street = hud.querySelector('span');
  const img = new Image(), view = { x: 0, z: 0, s: 0 }, touch = new Map(); let W = 0, H = 0, dpr = 1, pin = null, busy = false, active = null, aim = null, dirty = false, moved = 0, lost = 0, asking = false, tick = 0;
  const px = (x) => (x - view.x) * view.s + W / 2, pz = (z) => (z - view.z) * view.s + H / 2, least = () => Math.min(W / (BOX[2] - BOX[0]), H / (BOX[3] - BOX[1])), clamp = (v, a, b) => a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v));
  const keep = () => { view.s = clamp(view.s, least(), 1.6); const w = W / 2 / view.s, h = H / 2 / view.s; view.x = clamp(view.x, BOX[0] + w, BOX[2] - w); view.z = clamp(view.z, BOX[1] + h, BOX[3] - h); paint(); };
  const zoom = (k, x = W / 2, y = H / 2) => { const wx = view.x + (x - W / 2) / view.s, wz = view.z + (y - H / 2) / view.s; view.s = clamp(view.s * k, least(), 1.6); view.x = wx - (x - W / 2) / view.s; view.z = wz - (y - H / 2) / view.s; keep(); };
  const paint = () => { if (!dirty) { dirty = true; requestAnimationFrame(() => { dirty = false; if (!el.hidden) draw(); }); } };

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0b0e10'; g.fillRect(0, 0, W, H); if (img.complete && img.naturalWidth) { g.globalAlpha = view.s > 0.05 ? 0.55 : 1; g.drawImage(img, px(BOX[0]), pz(BOX[1]), (BOX[2] - BOX[0]) * view.s, (BOX[3] - BOX[1]) * view.s); g.globalAlpha = 1; }
    const net = network(), s = view.s, x0 = view.x - W / 2 / s, x1 = view.x + W / 2 / s, z0 = view.z - H / 2 / s, z1 = view.z + H / 2 / s; g.lineCap = g.lineJoin = 'round';
    if (net && s > 0.009) { const low = s > 0.045 ? 2 : s > 0.02 ? 3 : 4; for (let k = low; k < 7; k++) { g.beginPath(); for (const e of net.list) { if (e.k !== k || e.x1 < x0 || e.x0 > x1 || e.z1 < z0 || e.z0 > z1) continue; const P = e.P; g.moveTo(px(P[0]), pz(P[1])); for (let i = 2; i < P.length; i += 2) g.lineTo(px(P[i]), pz(P[i + 1])); } g.strokeStyle = INK[k]; g.lineWidth = Math.max(0.8, Math.min(9, s * (k > 3 ? 14 : 8)) + (k - 2) * 0.35); g.stroke(); } }
    if (active) line(active, '#2f8cff', Math.max(4, s * 16));
    // numele localităților, întâi cele mari; cele care s-ar suprapune rămân pentru când mărești
    const used = [], label = (name, x, z, size, dot) => { const X = px(x), Y = pz(z); if (X < 8 || X > W - 8 || Y < 14 || Y > H - 8) return; g.font = `700 ${size}px system-ui, sans-serif`; const w = g.measureText(name).width, left = X + w + 14 > W, r = [left ? X - w - 12 : X - 6, Y - size * 0.75, left ? X + 6 : X + w + 12, Y + size * 0.75]; if (used.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) return; used.push(r); if (dot) { g.beginPath(); g.arc(X, Y, dot, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#e0301e'; g.stroke(); } g.textBaseline = 'middle'; g.textAlign = left ? 'right' : 'left'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(8,10,13,.85)'; g.strokeText(name, X + (left ? -9 : 9), Y); g.fillStyle = '#fff'; g.fillText(name, X + (left ? -9 : 9), Y); };
    for (const k of [2, 1, 0]) { if (k === 0 && s < 0.008) continue; for (const p of places) if (p[3] === k) label(p[0], p[1], p[2], [12.5, 13.5, 15][k], [2.5, 3.5, 4.5][k]); } if (s > 0.03) for (const q of zones) label(q[0], q[1], q[2], 12.5, 0);
    const c = at(), dot = (x, z, r, col) => { g.beginPath(); g.arc(px(x), pz(z), r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }; dot(c.x, c.z, 7, '#2f8cff'); const t = pin || aim; if (t) { const X = px(t.x), Y = pz(t.z); g.beginPath(); g.arc(X, Y - 17, 9, Math.PI * 0.85, Math.PI * 0.15); g.lineTo(X, Y); g.closePath(); g.fillStyle = '#e0301e'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); g.beginPath(); g.arc(X, Y - 17, 3, 0, 7); g.fillStyle = '#fff'; g.fill(); }
  }
  const line = (R, col, w) => { g.beginPath(); let lx = 1e9, ly = 1e9; R.P.forEach((p, i) => { const x = px(p[0]), y = pz(p[1]); if (!i) g.moveTo(x, y); else if (i === R.P.length - 1 || Math.hypot(x - lx, y - ly) > 1.5) g.lineTo(x, y); else return; lx = x; ly = y; }); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = w + 3; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  const near = (x, z) => { let o = '', m = 1e9; for (const [n, a, b, k] of places) { const d = Math.hypot(x - a, z - b) / [1, 1.5, 2.4][k]; if (d < m) { m = d; o = n; } } for (const [n, a, b] of zones) { const d = Math.hypot(x - a, z - b); if (d < 900 && d < m * 2) { m = d / 2; o = `${n}, Constanța`; } } return o; };

  /** Alege locul atins: pinul se așază pe cel mai apropiat drum. */
  async function choose(x, z, name) {
    if (busy) return; try { await roads(); } catch { hint.textContent = 'Harta nu s-a descărcat. Verifică internetul și mai încearcă.'; return; }
    const q = snap(x, z, 9000); if (!q) { hint.textContent = 'Aici nu ajunge niciun drum.'; return; } const c = at(); pin = { x: q.x, z: q.z, name: name || q.e.name || near(q.x, q.z) }; title.textContent = pin.name; const p = near(q.x, q.z); info.textContent = [p !== pin.name && p, `la ${km(Math.hypot(c.x - q.x, c.z - q.z))}`].filter(Boolean).join(', '); gpsB.textContent = 'GPS'; gpsB.hidden = goB.hidden = false; card.hidden = false; hint.textContent = ''; paint();
  }
  const cancel = () => { active = aim = null; hud.hidden = true; document.body.classList.remove('nav'); }, rest = () => { pin = null; if (active) { title.textContent = aim.name; info.textContent = `GPS pornit, mai sunt ${km(active.len - active.s)}`; gpsB.textContent = 'Oprește GPS'; goB.hidden = true; card.hidden = false; } else card.hidden = true; paint(); };
  gpsB.onclick = () => {
    if (busy) return; if (!pin) { cancel(); hint.textContent = 'Unde mergem?'; rest(); return; } const c = at(), R = route(c.x, c.z, pin.x, pin.z, c.h); if (!R) { info.textContent = 'Nu am găsit drum până acolo. Poți folosi teleportarea.'; return; }
    active = R; aim = pin; pin = null; lost = tick = 0; hide(); say(`Traseu de ${km(R.len)} până la ${aim.name}`, 3.5);
  };
  goB.onclick = async () => { if (busy || !pin) return; busy = true; hint.textContent = `Mergem la ${pin.name}…`; try { await go(pin.x, pin.z); busy = false; if (aim && Math.hypot(aim.x - pin.x, aim.z - pin.z) < 60) cancel(); else if (active) tick = 0, lost = 9; hide(); } catch { busy = false; hint.textContent = 'Harta nu s-a descărcat. Verifică internetul și mai încearcă.'; } };

  const hide = () => { if (busy) return; el.hidden = true; touch.clear(); close(); };
  const show = () => {
    img.src ||= new URL('../assets/ui/judet.webp', import.meta.url).href; img.onload = paint; el.hidden = false; open(); size(); const c = at(); view.s = Math.max(least() * 2.2, 0.0095); view.x = c.x; view.z = c.z; hint.textContent = active ? '' : 'Unde mergem? Atinge orice loc.'; rest(); keep(); roads().then(paint, () => { hint.textContent = 'Harta nu s-a descărcat. Verifică internetul și mai încearcă.'; });
  };
  const size = () => { W = el.clientWidth; H = el.clientHeight; dpr = Math.min(2, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; };
  addEventListener('resize', () => { if (!el.hidden) { size(); keep(); } });
  $('#mapclose').onclick = hide; $('#mapin').onclick = () => zoom(2); $('#mapout').onclick = () => zoom(0.5); map.addEventListener('click', show);
  addEventListener('keydown', (e) => { if (el.hidden) { if (e.code === 'KeyM' && !e.repeat && !$('#hud').hidden) show(); } else if (e.code === 'Escape' || e.code === 'KeyM') hide(); });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.002), e.clientX, e.clientY); }, { passive: false });
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture?.(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 1) moved = 0; else moved = 99; });
  cv.addEventListener('pointermove', (e) => {
    const p = touch.get(e.pointerId); if (!p) return; const o = [...touch].find(([id]) => id !== e.pointerId)?.[1], x = e.clientX, y = e.clientY, r = cv.getBoundingClientRect();
    if (o) { const d0 = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1, d1 = Math.hypot(x - o[0], y - o[1]); view.x -= (x - p[0]) / 2 / view.s; view.z -= (y - p[1]) / 2 / view.s; zoom(d1 / d0, (x + o[0]) / 2 - r.left, (y + o[1]) / 2 - r.top); } else { moved += Math.hypot(x - p[0], y - p[1]); if (moved > 7) { view.x -= (x - p[0]) / view.s; view.z -= (y - p[1]) / view.s; keep(); } } touch.set(e.pointerId, [x, y]);
  });
  const lift = (e) => {
    if (!touch.delete(e.pointerId) || touch.size || moved > 7 || e.type !== 'pointerup') return; const r = cv.getBoundingClientRect(), X = e.clientX - r.left, Y = e.clientY - r.top, x = view.x + (X - W / 2) / view.s, z = view.z + (Y - H / 2) / view.s;
    let hit = null, m = 20; for (const p of places) { if (p[3] === 0 && view.s < 0.008) continue; const d = Math.hypot(px(p[1]) - X, pz(p[2]) - Y); if (d < m && view.s < 0.06) { m = d; hit = p; } } hit ? choose(hit[1], hit[2], hit[0]) : choose(x, z); // atins aproape de un nume: chiar localitatea
  };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);

  return {
    /** Se cheamă la fiecare cadru: urmărește traseul, îl reface când ieși de pe el și arată următoarea cotitură. */
    update(c, dt, foot) {
      if (!active || (tick -= dt) > 0) return; tick = 0.2; const off = active.locate(c.x, c.z);
      if (off > 38) { if ((lost += 0.2) > 2.4 && !asking) { asking = true; setTimeout(() => { asking = false; lost = 0; if (!active) return; const R = route(c.x, c.z, aim.x, aim.z, c.h); if (R) { active = R; tick = 0; } }, 0); } } else lost = 0;
      const left = active.len - active.s; if (left < (foot ? 12 : 28) && off < 38) { say('Ai ajuns la destinație', 3); cancel(); return; }
      const t = active.next(), d = t ? t.s - active.s : left, far = !t || d > 1500; hud.hidden = false; document.body.classList.add('nav'); arrow.style.transform = `rotate(${far ? 0 : Math.max(-150, Math.min(150, t.a * 57.3))}deg)`; const a = km(d), b = t ? `${t.name ? t.name + ' · ' : ''}${km(left)} rămași` : aim.name; if (dist.textContent !== a) dist.textContent = a; if (street.textContent !== b) street.textContent = b;
    },
    /** Linia albastră de pe harta mică. */
    trace(m, c) { if (!active) return; const P = active.P, S = active.S; m.beginPath(); let on = false; for (let i = 0; i < P.length; i++) { if (S[i] < active.s - 60 || S[i] > active.s + 700) continue; if (!on) { const p = P[Math.max(0, i - 1)]; m.moveTo(p[0], p[1]); on = true; } m.lineTo(P[i][0], P[i][1]); } if (!on) { let i = 1; while (i < P.length - 1 && S[i] < active.s) i++; m.moveTo(P[i - 1][0], P[i - 1][1]); m.lineTo(P[i][0], P[i][1]); } else { const i = S.findIndex((s) => s > active.s + 700); if (i > 0) m.lineTo(P[i][0], P[i][1]); } m.strokeStyle = '#2f8cff'; m.lineWidth = 9; m.stroke(); },
    choose, get active() { return active; }, view, zoom, get aim() { return aim; },
  };
}
