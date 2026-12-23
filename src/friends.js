// Jocul cu prietenii: camera comună, cine e în ea, numele de deasupra lor, locul de pornire și butonul de invitație.
import * as THREE from 'three';
import { Mate, pack } from './duo.js';
import { MAX, newSecret, Room } from './net.js';
import { TITLE } from './story.js';

const $ = (s) => document.querySelector(s), clamp = THREE.MathUtils.clamp, SCENES = /^(zi|noapte)$/, COLORS = ['#ffc24a', '#4ac3ff', '#7be06c', '#ff8ad1', '#c79bff'];
const keep = (v) => { try { v ? sessionStorage.setItem('drift-duo', JSON.stringify(v)) : sessionStorage.removeItem('drift-duo'); } catch { /* mod privat */ } };
export const NAME = 14;
/** Numele vine de la alt telefon: scurt, pe un rând, fără caractere de control. */
const cleanName = (s) => String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, NAME) || 'Prieten';

/** Sesiunea din această filă: { secret, id, host, rev }. Un link primit aduce secretul camerei, harta și vremea.
 *  `rev` crește când cineva schimbă harta, iar ceilalți îl urmează. */
export function openSession(opt, MAPS) {
  let duo = null; try { duo = JSON.parse(sessionStorage.getItem('drift-duo')); } catch { /* mod privat */ }
  const q = new URLSearchParams(location.hash.slice(1)), secret = q.get('doi') || '';
  if (/^[0-9a-f]{20}$/.test(secret)) {
    if (duo?.secret !== secret) { duo = { secret, id: newSecret(), host: secret === opt.room, rev: -1 }; if (MAPS[q.get('harta')]) opt.map = q.get('harta'); if (SCENES.test(q.get('vreme'))) opt.scene = q.get('vreme'); keep(duo); }
    history.replaceState(null, '', location.pathname + location.search);
  }
  return duo;
}

/** Locuri libere lângă pornire, cu mașina în aceeași direcție. */
export function* spotsNear(SPAWN, wallD) {
  const [x, z, h] = SPAWN.car, s = Math.sin(h), k = Math.cos(h);
  for (const [l, f] of [[-4.2, 0], [4.8, 0], [0, 6.5], [0, -6.5], [-4.2, 6.5], [4.8, 6.5], [-4.2, -6.5], [4.8, -6.5], [-8.4, 0], [9.4, 0], [0, 13], [0, -13]]) {
    const dx = l * k + f * s, dz = f * k - l * s, free = [[1, 2.3], [-1, 2.3], [1, -2.3], [-1, -2.3], [0, 0], [2, -0.5]].every(([a, b]) => wallD(x + dx + a * k + b * s, z + dz - a * s + b * k) < -0.2);
    if (free && Math.hypot(x + dx - SPAWN.player[0], z + dz - SPAWN.player[1]) > 3.2) yield { car: [x + dx, z + dz, h], player: [x + dx + 1.9 * k - 1.6 * s, z + dz - 1.9 * s - 1.6 * k, h - 0.9] };
  }
}

/** E: ce are nevoie din joc (vezi apelul din main.js). */
export function createFriends(E) {
  const { opt, save, say, G, phys, me, camera, land, sound, input, MAP, MAPS } = E, here = { map: opt.map, scene: opt.scene }, mates = new Map(), spare = [], at = new THREE.Vector3(), ears = [];
  let duo = E.duo, room = null, sentAt = 0, moving = false, copied = false, rankAt = 0, overlapT = 0, placed = !!duo?.host || !duo;
  const all = () => [...mates.values()], seen = () => all().filter((m) => m.visible);

  /* ---------- camera ---------- */
  function join() {
    if (!duo || room || !window.crypto?.subtle) return;
    room = new Room(duo.secret, duo.id, () => ({ rev: duo.rev, host: duo.host, ...(moving ? { map: opt.map, scene: opt.scene } : here), car: opt.car, paint: E.paint(), tune: E.tune(), name: opt.name || '' }), on, window.DRIFT_BROKERS);
  }
  function on(what, id, m) {
    if (what === 'full') { say(`În joc sunt deja ${MAX}`, 5); ui(); return; }
    if (what === 'up') { const x = spare.pop() || make(); x.id = id; x.name = cleanName(m.name); x.race = null; mates.set(id, x); say(`${x.name} a intrat`, 3); pair(); ui(); return; }
    const x = mates.get(id); if (!x) return;
    if (what === 'state') { x.push(m.s); x.race = Array.isArray(m.d) && m.d.length === 6 && m.d.every(Number.isFinite) ? m.d : null; }
    else if (what === 'hello') { const n = cleanName(m.name); if (n !== x.name) { x.name = n; ui(); } x.dress(m.car, m.paint, m.tune); follow(m, id); }
    else if (what === 'down') { mates.delete(id); say(`${x.name} a ieșit`, 3); drop(x); pair(); ui(); }
  }
  function make() { const slot = [0, 1, 2, 3, 4].find((i) => !all().some((m) => m.slot === i) && !spare.some((m) => m.slot === i)) ?? 0, x = new Mate(E.body3d, E.env, slot); x.color = COLORS[slot]; x.tag = tag(x.color); return x; }
  function drop(x) { x.hide(); x.tag.hidden = true; mute(x); for (let i = 0; i < 4; i++) E.env.skids.last[4 + x.slot * 4 + i] = null; spare.push(x); }
  /** Harta e a celui care a schimbat-o ultimul; la început, a celui care a trimis linkul. */
  function follow(m, id) {
    const newer = m.rev > duo.rev || m.rev === duo.rev && !duo.host && (m.host || !moving && duo.rev > 0 && id < duo.id); if (!newer || !MAPS[m.map] || !SCENES.test(m.scene)) return; duo.rev = m.rev; keep(duo);
    if (moving || m.map === here.map && m.scene === here.scene) return; opt.map = m.map; opt.scene = m.scene; save(); E.reload(G.playing);
  }

  /* ---------- drag: pe culoarul al doilea se vede un singur prieten, dar cronometrați sunt toți ---------- */
  function pair() {
    const drag = E.drag(); if (!drag) return; const ids = [duo?.id, ...mates.keys()].sort(), next = mates.get(ids[(ids.indexOf(duo?.id) + 1) % ids.length]); for (const m of all()) { m.alone = m === next; if (!m.alone && m.visible) { m.hide(); m.tag.hidden = true; } }
    drag.versus(next ? { id: duo.id, peers: () => all().map((m) => ({ id: m.id, name: m.name, p: m.race })), x: () => next.s?.x ?? null } : null, G.started);
  }

  /* ---------- fiecare cadru ---------- */
  function update(dt) {
    if (!room) { labels(); return; } const now = performance.now(), menu = G.mode === 'menu';
    if (room.size && now - sentAt > (room.direct ? 30 : 95)) { sentAt = now; room.send('state', { s: pack(phys, me, { mode: menu ? E.before() : G.mode, seq: G.seq, lights: G.lights, still: menu }), d: E.drag()?.report(G.mode === 'drive') }); }
    for (const m of all()) if (!E.drag() || m.alone) m.update(dt, camera);
    // în detaliu, cu sunet cu tot, doar cei mai apropiați doi
    if (now - rankAt > 250) { rankAt = now; seen().sort((a, b) => a.dist - b.dist).forEach((m, i) => { m.detail(i < 2 && m.dist < (m.close ? 27 : 24)); m.near = i < 2 && m.dist < 90; }); listen(); }
    for (const e of ears) if (e.of) e.of.sing(e.s, { inside: G.driving && G.cam === 'cockpit' });
    if (!placed) settle(dt); labels();
  }
  /** Două voci de motor pentru toți: fiecare trece la prietenul apropiat care nu are încă una. */
  function listen() {
    if (!sound.ctx) return; for (const e of ears) if (e.of && !e.of.near) mute(e.of);
    for (const m of seen()) if (m.near && !ears.some((e) => e.of === m)) { let e = ears.find((q) => !q.of); if (!e) { if (ears.length > 1) return; ears.push(e = { s: Mate.voice(sound), of: null }); } e.of = m; e.s.setMuted(opt.sound === 'off'); }
  }
  function mute(m) { for (const e of ears) if (e.of === m) { e.of = null; e.s.setMuted(true); } }
  /** Cine vine prin link pornește pe un loc liber. Dacă doi au nimerit același loc, se mută cel cu identificatorul mai mare. */
  function settle(dt) {
    if (G.started || MAP.strip) { placed = true; return; } const hit = (x, z, m) => Math.hypot(x - m.s.x, z - m.s.z) < 3.6 || m.mode === 0 && Math.hypot(x - m.s.px, z - m.s.pz) < 2.6, on = seen().filter((m) => hit(phys.x, phys.z, m)); if (!on.length) { overlapT = 0; return; }
    if ((overlapT += dt) < (on.some((m) => m.id < duo.id) ? 0.2 : 2.5)) return; overlapT = 0; for (const p of spotsNear(E.SPAWN, E.wallD)) if (!seen().some((m) => hit(p.car[0], p.car[1], m))) { E.warp(p); return; }
  }

  /* ---------- numele ---------- */
  function tag(color) { const el = document.createElement('div'); el.className = 'tag'; el.style.color = color; el.hidden = true; $('#tags').append(el); return el; }
  const mine = tag('#fff'), shown = [];
  function put(el, x, y, z, text, far) {
    at.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); const back = at.z > -0.1, side = at.x; if (back) { if (!far) { el.hidden = true; return; } at.z = -0.1; } at.applyMatrix4(camera.projectionMatrix);
    // cine e în afara ecranului are numele lipit de margine, sub harta mică
    const off = back || Math.abs(at.x) > 0.86; if (off && !far) { el.hidden = true; return; }
    const u = (off ? Math.sign(side || 1) * 0.43 : at.x / 2) * innerWidth + innerWidth / 2, h = (0.5 - (back ? 0 : clamp(at.y, -0.3, 0.6)) / 2) * innerHeight;
    if (el.textContent !== text) { el.textContent = text; el.wide = 0; } el.hidden = false; el.wide ||= el.offsetWidth; const m = el.wide / 2 + 12; shown.push({ el, x: clamp(u, m, innerWidth - m), y: off ? Math.max(h, innerHeight * 0.46) : h });
  }
  /** Numele care s-ar suprapune se așază unul deasupra altuia. */
  function stack() {
    shown.sort((a, b) => b.y - a.y); shown.forEach((q, i) => { for (let j = 0; j < i; j++) { const o = shown[j]; if (Math.abs(q.x - o.x) < (q.el.wide + o.el.wide) / 2 && Math.abs(q.y - o.y) < 19) { q.y = o.y - 19; j = -1; } } q.el.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, -100%)`; }); shown.length = 0;
  }
  function labels() {
    const show = G.mode !== 'menu'; camera.updateMatrixWorld();
    for (const m of all()) { if (!show || !m.visible) { m.tag.hidden = true; continue; } const foot = m.mode === 0, x = foot ? m.s.px : m.s.x, z = foot ? m.s.pz : m.s.z, d = Math.hypot(camera.position.x - x, camera.position.z - z); put(m.tag, x, land(x, z) + (foot ? 1.98 : 1.6), z, d < 20 ? m.name : `${m.name} · ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'}`, true); }
    if (show && opt.name && G.mode === 'foot' && !$('#msg').classList.contains('on')) put(mine, me.x, land(me.x, me.z) + 1.98, me.z, opt.name, false); else mine.hidden = true; stack();
  }

  /* ---------- meniul: numele și invitația, care deschide direct lista de aplicații a telefonului ---------- */
  // numele se cere o singură dată, la primul joc cu prietenii; apoi se schimbă din setări
  const boxes = [$('#name'), $('#myname')], ask = $('#name'); let asking = !!duo && !opt.name;
  for (const b of boxes) {
    b.maxLength = NAME; b.value = opt.name || ''; b.addEventListener('input', () => { opt.name = b.value.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, NAME); save(); for (const o of boxes) if (o !== b) o.value = b.value; });
    b.addEventListener('blur', () => { room?.greet(); if (opt.name) { asking = false; ui(); } }); b.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') b.blur(); });
  }
  function ui() {
    $('#go').classList.toggle('naming', asking);
    const n = mates.size, note = !duo ? '' : room?.full ? `În joc sunt deja ${MAX}` : n ? `Cu tine: ${all().map((m) => m.name).join(', ')}` : copied ? 'Link copiat. Trimite-l prietenilor' : 'Îi aștept pe prietenii tăi…';
    $('#duo').textContent = !duo ? 'Joacă cu prietenii' : n ? 'Mai invită' : 'Trimite linkul'; $('#duo').classList.toggle('on', n > 0); $('#duo').disabled = n >= MAX - 1; $('#duoend').hidden = !duo; $('#duonote').hidden = !note; $('#duonote').textContent = note;
  }
  $('#duo').onclick = async () => {
    const note = (t) => { $('#duonote').hidden = false; $('#duonote').textContent = t; };
    if (!window.crypto?.subtle) { note('Merge doar pe adresa https a jocului'); return; }
    if (!opt.name) { asking = true; ui(); ask.focus(); note('Scrie întâi numele tău, apoi trimite linkul'); return; }
    if (!duo) { opt.room ||= newSecret(); save(); duo = { secret: opt.room, id: newSecret(), host: true, rev: 0 }; keep(duo); placed = true; }
    asking = false; const url = `${location.origin}${location.pathname}#${new URLSearchParams({ doi: duo.secret, harta: opt.map, vreme: opt.scene })}`; join(); ui();
    try { if (input.touch && navigator.share) await navigator.share({ title: TITLE, text: `Hai la o cursă în ${TITLE}`, url }); else { await navigator.clipboard.writeText(url); copied = true; } } catch (e) { if (e.name !== 'AbortError') prompt('Trimite linkul acesta prietenilor:', url); } ui();
  };
  $('#duoend').onclick = () => { room?.close(); room = null; for (const m of all()) drop(m); mates.clear(); duo = null; copied = false; keep(null); pair(); if (E.drag()) E.drag().versus(null, G.started); ui(); };
  addEventListener('pagehide', () => room?.send('bye'));

  return {
    update, join, ui, get room() { return room; }, get list() { return all(); }, ears,
    keepOut(x, z) { for (const m of mates.values()) [x, z] = m.keepOut(x, z); return [x, z]; },
    collide() { for (const m of mates.values()) m.collide(phys); },
    dots(dot) { for (const m of mates.values()) if (m.visible) dot(m.mode === 0 ? m.s.px : m.s.x, m.mode === 0 ? m.s.pz : m.s.z, m.color); },
    mute(off) { for (const e of ears) if (e.of) e.s.setMuted(off); },
    /** Schimb harta: ceilalți află înainte să reîncarc pagina și încarcă odată cu mine. */
    leading() { if (!duo) return; duo.rev = Math.max(0, duo.rev) + 1; keep(duo); moving = true; room?.greet(); },
    /** La încărcare pregătesc un prieten, ca apariția primului să nu oprească jocul. */
    async warm() { if (!duo) return null; join(); const x = make(); spare.push(x); await x.dress(opt.car); return x.car?.root || null; },
  };
}
