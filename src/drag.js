// Cursa de drag: semaforul, adversarul din culoarul doi, schimbatul treptelor, cronometrul și rezultatul.
import * as THREE from 'three';
import { CarPhysics } from './physics.js';

const PI = Math.PI, clamp = THREE.MathUtils.clamp, $ = (s) => document.querySelector(s);
const sec = (t) => t.toFixed(2).replace('.', ',') + ' s';
const WAIT = 0.6; // după atâtea secunde la limitator (unde turația sare în sus și în jos), cutia schimbă singură
/** Fereastra bună pentru schimbat (rot/min), după limitatorul mașinii. */
export const shiftWindow = (p) => ({ from: p.spec.redline - 800, late: p.spec.redline - 80 });
const top = (p) => p.spec.gears.length - 1; // ultima treaptă
const driven = (p) => p.wheels[p.spec.drive === 'fwd' ? 0 : 2]; // o roată motoare

/** Ține mașina pe mijlocul culoarului, cu fața spre +x. */
export const keepLane = (p, z) => clamp((p.z - z) * 0.09 + Math.atan2(Math.sin(PI / 2 - p.h), Math.cos(PI / 2 - p.h)) * 1.6 - p.r * 0.12, -0.5, 0.5);

/** Adversarul de rezervă, când nu vine unul din poveste. */
const DRIVER = { react: 0.4, power: 1 };

/**
 * Cât din puterea mașinii folosește adversarul, ca să ajungă la `margin` secunde după un șofer aproape perfect din mașina `ride`.
 * Cele două mașini aleargă aici fără grafică, pe aceeași vreme, deci cursa rămâne corectă și când se schimbă datele unei mașini.
 */
export function rivalPower({ strip, ride, car, react, margin, env }) {
  const make = (id) => Object.assign(new CarPhysics(() => 0, id), env), me = make(ride), it = make(car);
  const run = (i, power) => {
    const race = new DragRace(strip, me, it, { react, power }); race.reset(() => 0.5); race.state = 'run'; const p = race.cars[i].p, c = race.cars[i];
    for (let n = 0; n < 60 * 40 && c.time === null; n++) { race.tick(1 / 60, race.t > 0.3 ? 1 : 0); p.step(1 / 60, race.controls(i, c.go === null ? 0 : 1)); race.after(i, 1 / 60); if (i === 0 && race.rolling(p) > shiftWindow(p).from + 300) race.shift(0); } return c.time ?? 40;
  };
  const goal = run(0, 1) + margin; let a = 0.35, b = 1.15; for (let n = 0; n < 7; n++) { const m = (a + b) / 2; if (run(1, m) > goal) a = m; else b = m; } return (a + b) / 2;
}

/** Regulile cursei, fără grafică: stări „wait” (așteaptă pe linie), „tree” (galben), „run”, „done”. */
export class DragRace {
  constructor(strip, me, rival, driver = DRIVER) { Object.assign(this, { strip, me, rival, base: driver }); this.reset(); }

  reset(rnd = Math.random) {
    const S = this.strip, D = this.base; this.driver = { react: D.react + (rnd() - 0.5) * 0.12, shiftAt: this.rival.spec.redline - 500 + (rnd() - 0.5) * 300, power: D.power * (1 + (rnd() - 0.5) * 0.02) }; this.state = 'wait'; this.t = 0; this.delay = 1.3 + rnd() * 0.9; this.lights = 0; this.foul = false; this.win = null; this.go = false;
    this.cars = [this.me, this.rival].map((p, i) => {
      p.reset(S.start - 2.1, S.lanes[i], PI / 2); p.auto = false; p.gear = 2; p.engine = 'run'; p.ignition = true; p.we = 90;
      return { p, z: S.lanes[i], x0: p.x, d: 0, go: null, time: null, speed: 0, over: 0 };
    });
    this.rival.power = this.rival.spec.power * this.driver.power;
  }

  /** Întoarce ce s-a întâmplat în acest cadru: amber, green, foul, finish, rival. */
  tick(dt, gas) {
    const ev = []; this.t += dt;
    if (this.state === 'wait') { if (gas && !(this.duel && this.go)) this.t = Math.min(this.t, 0.6); else if (this.duel ? this.go : this.t > this.delay) { this.state = 'tree'; this.t = 0; this.lights = 1; ev.push('amber'); } }
    else if (this.state === 'tree') {
      const n = Math.min(3, 1 + Math.floor(this.t / 0.5)); if (n > this.lights) { this.lights = n; ev.push('amber'); }
      if (gas) { this.foul = true; this.win = false; this.state = 'done'; ev.push('foul'); }
      else if (this.t >= 1.5) { this.state = 'run'; this.t -= 1.5; this.lights = 4; ev.push('green'); }
    }
    const [a, b] = this.cars, live = this.state === 'run' || this.state === 'done' && !this.foul;
    if (live) { if (a.go === null && gas && this.state === 'run') a.go = this.t; if (b.go === null && this.t >= this.driver.react) b.go = this.t; }
    return ev;
  }

  /** Comenzile unei mașini: pe linie motorul se turează cu ambreiajul apăsat, după sosire frânează singură. */
  controls(i, gas) {
    const c = this.cars[i], steer = keepLane(c.p, c.z);
    if (c.time !== null) return { steer, throttle: 0, brake: c.p.vx > 0.3 ? 0.8 : 1, hand: 0, clutch: 1 };
    if (c.go === null) return { steer: 0, throttle: gas, brake: 1, hand: 0, clutch: 1 };
    return { steer, throttle: gas, brake: 0, hand: 0, clutch: 0 };
  }

  /** După pasul de fizică: distanța, trecerea liniei, schimbatul întârziat. */
  after(i, dt) {
    const c = this.cars[i], p = c.p, d = p.x - c.x0, L = this.strip.length, ev = [];
    if (c.go !== null && c.time === null) {
      if (d >= L) { c.time = this.t - dt * (d - L) / Math.max(1e-6, d - c.d); c.speed = p.vx; if (i === 0) { this.state = 'done'; ev.push('finish'); } else ev.push('rival'); const o = this.cars[1 - i]; if (this.win === null && !this.duel) this.win = i === 0 ? o.time === null || c.time < o.time : false; }
      c.over = p.rpm > p.spec.redline - 350 && p.gear < top(p) && p.shiftT <= 0 ? c.over + dt : Math.max(0, c.over - dt * 0.5);
      if (i === 0 ? c.over > WAIT : p.rpm > this.driver.shiftAt && this.rolling(p) > this.driver.shiftAt - 500) if (this.shift(i)) ev.push('shift' + i);
    }
    c.d = d; return ev;
  }

  rolling(p) { return driven(p).slip < 4 && p.gear > 1 && p.clutch > 0 ? p.rpm : 0; }
  shift(i) { const c = this.cars[i]; if (c.go === null || c.time !== null || c.p.gear >= top(c.p) || c.p.sinceShift < 0.3 || !c.p.shift(1)) return false; c.over = 0; return true; }
}

/** Semaforul dintre culoare: trei galbene, verde, roșu. */
function buildTree(strip) {
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.6 }), box = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), dark); m.position.set(x, y, z); g.add(m); };
  box(0.14, 1.2, 0.14, 0, 0.6, 0); box(0.2, 1.75, 0.62, 0, 1.95, 0);
  const lamp = [0xff9a10, 0xff9a10, 0xff9a10, 0x18ff50, 0xff1a10].map((c, i) => { const m = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), G = new THREE.CircleGeometry(0.115, 20).rotateY(-PI / 2); for (const z of [-0.15, 0.15]) { const o = new THREE.Mesh(G, m); o.position.set(-0.105, 2.65 - i * 0.34, z); g.add(o); } return { m, c: new THREE.Color(c) }; });
  g.position.set(strip.start + 9, 0, 0);
  return { group: g, set: (on) => lamp.forEach((l, i) => l.m.color.copy(l.c).multiplyScalar(on(i) ? (i === 3 ? 2.4 : 2.8) : 0.06)) };
}

/** Leagă regulile de joc: mașina adversarului, sunet, afișaj. */
/** rival: { name, car: mașina lui pe ecran, driver: { react, power } }; onResult(win) → ce premiu primește jucătorul (vezi result). */
export function createDrag({ scene, phys, strip, rival, night, smoke, sound, opt, save, say, haptic, bestKey, onReset, onResult, onDuel = () => [] }) {
  const car2 = rival.car, rp = new CarPhysics(() => 0, car2.id); for (const k of ['grip', 'rough', 'ambient', 'cold']) rp[k] = phys[k];
  const race = new DragRace(strip, phys, rp, rival.driver), tree = buildTree(strip); scene.add(tree.group);
  opt.times ||= {};

  /* mașina adversarului: geamuri fumurii, fără interior, deci costă mult mai puțin decât a jucătorului */
  {
    const b = car2.body, M = car2.M; for (const o of [car2.steer, car2.con, car2.drops, car2.lever, car2.hbrake, car2.head, car2.head.target, ...car2.flares]) o.removeFromParent();
    const inner = new Set(['vinyl', 'vinyl2', 'fabric', 'gauge', 'needle', 'mirror', 'leather', 'cage', 'carpet', 'headliner', 'soft', 'soft2', 'grey', 'dark2', 'gloss', 'piano', 'decor', 'alu', 'stitch', 'badge'].map((k) => M[k]).filter(Boolean)), gone = []; b.traverse((o) => { if (o.isLight || o.isMesh && inner.has(o.material)) gone.push(o); }); gone.forEach((o) => o.removeFromParent());
    const tint = new THREE.MeshStandardMaterial({ color: 0x07090b, roughness: 0.08, metalness: 0.3 }), glass = M.glass; b.traverse((o) => { if (o.isMesh && o.material === glass) o.material = tint; if (o.isMesh && night) o.castShadow = false; });
    M.lamp.emissiveIntensity = night ? 3.2 : 0; M.tail.emissiveIntensity = night ? 0.55 : 0; scene.add(car2.root);
  }
  /* cu prieteni: unul se vede în locul adversarului, dar aleargă toți cei de pe linie. Startul îl dă un singur telefon; fiecare își măsoară timpul de la verdele lui,
     deci întârzierea rețelei nu avantajează pe nimeni. Pachetul: [cursa, faza (0 lipsă, 1 pe linie, 2 în cursă, 3 gata), ultimul rezultat: timp, start greșit, cursa; cât a trecut de la start] */
  let duel = null, round = 0, paid = 0, waited = 0, last = [0, 0, 0];
  const peers = () => duel ? duel.peers().filter((q) => q.p) : [];
  function meet(dt) {
    if (race.state !== 'wait' || race.go) return; const P = peers(); waited += dt;
    // altcineva tocmai a dat startul; cine intră în mijlocul cursei o așteaptă pe următoarea
    const lead = P.find(({ p }) => p[1] === 2 && p[0] > round && p[5] < 1.4); if (lead) { round = lead.p[0]; race.go = true; return; }
    const ready = P.filter(({ p }) => p[1] === 1), late = waited < 15 && duel.peers().some(({ p }) => !p || !p[1]), busy = late || P.some(({ p }) => p[1] === 2 || p[1] === 3 && waited < 12); // cui încă i se încarcă harta îi las timp
    if (ready.length && !busy && race.t > race.delay && ready.every((q) => duel.id < q.id)) { round = Math.max(round, ...P.map(({ p }) => p[0])) + 1; race.go = true; return; }
    if (!ready.length || busy) { if (waited > 2 && (hint -= dt) < 0) { hint = 5; say('Aștept prietenii pe linia de start', 2.5); } }
  }
  let hint = 0;
  let puff = 0, engine = null;
  function showRival(dt) {
    car2.root.visible = !duel; if (duel) return;
    car2.root.position.set(rp.x, 0, rp.z); car2.root.rotation.y = rp.h; car2.body.position.y = car2.spec.drop + rp.heave; car2.body.rotation.set(rp.pitch, 0, rp.roll);
    car2.wheels.forEach((w, i) => { w.hub.position.y = w.base.y + rp.wheels[i].bump; w.hub.rotation.y = w.front ? rp.steer : 0; w.ang = (w.ang || 0) + (w.front ? rp.wf[i] : rp.wr) * dt; w.spin.rotation.x = w.ang * w.dir; });
    car2.M.tail.emissiveIntensity = (night ? 0.55 : 0) + (rp.brake > 0.1 ? 2.4 : 0);
    const w = driven(rp), a = w.slip > 1.05 && w.vs > 1.6 ? clamp((w.vs - 1.4) / 9, 0, 1) : 0; puff += dt * a * 40;
    while (puff > 1) { puff--; const j = () => (Math.random() - 0.5) * 0.9, s = Math.random() < 0.5 ? 1 : -1; smoke.emit(rp.x + (rp.spec.drive === 'fwd' ? car2.spec.zF : car2.spec.zR) + j() * 0.3, 0.14, rp.z + s * 0.71, rp.vx * 0.28 - 1.2 + j(), 0.45 + Math.random() * 0.6, j(), night ? { size: 0.12, grow: 0.75, life: 0.8, alpha: 0.14 + a * 0.18, fall: 3.2 } : { size: 0.28, grow: 1.35 + a, life: 1.6 + Math.random(), alpha: 0.18 + a * 0.28 }); }
  }
  // motorul adversarului: una dintre buclele motorului propriu, redată la turația lui
  function hearRival() {
    const c = sound.ctx, src = sound.layers?.[3]; if (!c || !src?.s?.buffer) return;
    if (engine && engine.src !== src) { engine.s.stop(); engine = null; } // sunetul motorului s-a schimbat între timp
    if (!engine) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = src.s.buffer; s.loop = true; s.loopStart = src.s.loopStart; s.loopEnd = src.s.loopEnd; f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = 0; s.connect(f).connect(g).connect(sound.cabin); s.start(0, s.loopStart); engine = { src, s, f, g, r: src.r || 3900 }; }
    const t = c.currentTime, far = Math.hypot(rp.x - phys.x, rp.z - phys.z); engine.s.playbackRate.setTargetAtTime(clamp(rp.rpm / engine.r, 0.2, 2.2), t, 0.03); engine.f.frequency.setTargetAtTime(500 + rp.load * 2400, t, 0.03); engine.g.gain.setTargetAtTime((0.16 + 0.34 * rp.load) / (1 + (far / 14) ** 1.5), t, 0.05);
  }

  /* afișaj */
  const btn = $('#shift'), panel = $('#result'), dots = [...$('#tree').children]; let showT = 0, helped = 0;
  const lights = () => { const on = (i) => i < 3 ? race.lights > i && race.lights < 4 && !race.foul : i === 3 ? race.lights === 4 : race.foul; tree.set(on); dots.forEach((d, i) => d.classList.toggle('on', on(i))); };
  function restart() {
    race.reset(); showT = 0; pending = false; next = null; panel.hidden = true; $('#tree').hidden = false; waited = 0; btn.classList.remove('good'); onReset(); lights(); showRival(0);
    if (helped++ < 2) say(document.body.classList.contains('is-touch') ? 'Apasă accelerația când se face verde' : 'Apasă W sau ↑ când se face verde', 3);
  }
  function result() {
    if (duel) { duelResult(); return; }
    const [a, b] = race.cars, key = bestKey(), old = opt.times[key] || 0, rows = [], prize = onResult(race.win); let note = '';
    if (race.foul) note = 'Ai accelerat înainte de verde.';
    else {
      const rec = !old || a.time < old; if (rec) opt.times[key] = a.time; rows.push(['Timp', sec(a.time) + (rec && old ? ' · record' : '')], ['Reacție', sec(a.go)], ['Viteză', Math.round(a.speed * 3.6) + ' km/h']); if (!rec) rows.push(['Record', sec(old)]);
      note = race.win ? `L-ai bătut pe ${rival.name} cu ${sec(b.time === null ? Math.max(0.01, (strip.length - b.d) / Math.max(5, rp.vx)) : b.time - a.time)}.` : `${rival.name} a ajuns cu ${sec(a.time - b.time)} înaintea ta.`; save();
    }
    if (prize?.rows) rows.push(...prize.rows);
    show(prize?.title || (race.foul ? 'Start greșit' : race.win ? 'Ai câștigat!' : 'Ai pierdut'), race.win, prize?.note || note, rows, prize?.again || 'ÎNCĂ O DATĂ', prize); next = prize?.go || null;
  }
  function duelResult() {
    const a = race.cars[0], key = bestKey(), P = peers(), done = P.filter(({ p }) => p[4] === round), time = (o) => o.foul ? Infinity : o.time;
    pending = P.some(({ p }) => p[1] === 2 && p[0] === round); const board = [{ mine: true, name: opt.name || 'Tu', time: a.time, foul: race.foul }, ...done.map(({ name, p }) => ({ name, time: p[2], foul: !!p[3] }))].sort((x, y) => time(x) - time(y)), place = board.findIndex((o) => o.mine) + 1;
    const stamp = JSON.stringify([pending, board]); if (!panel.hidden && stamp === shown) return; shown = stamp; race.win = !race.foul && place === 1 && done.length > 0;
    const title = race.foul ? 'Start greșit' : pending ? 'Aștept rezultatul' : !done.length ? 'Cursă încheiată' : race.win ? 'Ai câștigat!' : board.length > 2 ? `Locul ${place}` : 'Ai pierdut', note = race.foul ? 'Ai accelerat înainte de verde.' : pending ? 'Mai sunt prieteni pe pistă.' : done.length ? `Reacția ta: ${sec(a.go)} · ${Math.round(a.speed * 3.6)} km/h` : 'Ceilalți nu au terminat cursa.';
    if (!race.foul && (!opt.times[key] || a.time < opt.times[key])) { opt.times[key] = a.time; save(); }
    // banii vin o singură dată, când au terminat toți
    if (!pending && done.length && paid !== round) { paid = round; cashed = onDuel(race.win); }
    show(title, race.win && !pending, note, [...board.map((o, i) => [`${i + 1}. ${o.name}`, o.foul ? 'start greșit' : sec(o.time)]), ...(paid === round ? cashed : [])], 'REVANȘĂ'); next = null;
  }
  let shown = '', cashed = [];
  let pending = false, next = null;
  function show(title, won, note, rows, again, prize) {
    $('#prize').hidden = !prize?.img; if (prize?.img) $('#prize').src = prize.img;
    $('#verdict').textContent = title; panel.classList.toggle('won', !!won); $('#note').textContent = note; $('#again').textContent = again; panel.hidden = false;
    $('#times').replaceChildren(...rows.flatMap(([k, v]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = k; d.textContent = v; return [t, d]; }));
  }
  const beep = (f, d) => { const c = sound.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.value = f; g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(sound.master); o.start(t); o.stop(t + d); };
  const changed = () => { sound.shift(); haptic(18, 0.5); };
  function on(ev) {
    for (const e of ev) {
      if (e === 'amber') beep(620, 0.14); if (e === 'green') { beep(1240, 0.4); haptic(40, 0.7); } if (e === 'foul') { beep(190, 0.6); haptic(120, 1); showT = 1.1; } if (e === 'shift0') changed(); if (e === 'finish') showT = 1.4;
    }
    if (ev.length) lights();
  }

  return {
    race, rival: rp, car2, restart,
    /** Butonul din panoul cu rezultatul: cursa următoare dacă a câștigat-o, altfel încă o dată. */
    again() { if (next) next(); else restart(); },
    /** Schimbă treapta; verde scurt pe buton dacă a fost la momentul bun. */
    shift() { const good = phys.rpm > shiftWindow(phys).from && phys.rpm < shiftWindow(phys).late + 200; if (!race.shift(0)) return; changed(); btn.classList.toggle('good', good); setTimeout(() => btn.classList.remove('good'), 350); },
    /** Intră sau iese prietenul: cursa o ia de la capăt cu noul adversar. */
    versus(link, playing) { const had = !!duel; duel = link; waited = 0; race.duel = !!link; if (had === !!link) return; round = paid = 0; last = [0, 0, 0]; if (playing) restart(); else showRival(0); },
    report(here) { if (race.state === 'done') last = [race.cars[0].time ?? 0, race.foul ? 1 : 0, round]; return [round, !here ? 0 : race.state === 'wait' ? 1 : race.state === 'done' ? 3 : 2, ...last, race.state === 'tree' ? race.t : 9]; },
    /** Înainte de fizica jucătorului: întoarce comenzile lui. */
    control(dt, c) { const gas = c.throttle; if (duel) meet(dt); on(race.tick(dt, gas > 0.1)); if (race.state === 'wait' && gas > 0.1 && race.t >= 0.6) say('Ia degetul de pe accelerație, apoi așteaptă verdele', 0.6); return race.controls(0, gas); },
    after(dt) {
      on(race.after(0, dt)); if (duel) { const x = duel.x(); if (x !== null) race.cars[1].d = x - race.cars[1].x0; if (engine) engine.g.gain.setTargetAtTime(0, sound.ctx.currentTime, 0.05); if (pending) result(); } else { rp.step(dt, race.controls(1, race.cars[1].go === null ? (race.state === 'tree' ? 0.35 : 0) : 1)); on(race.after(1, dt)); showRival(dt); hearRival(); }
      if (showT > 0 && (showT -= dt) <= 0) result();
    },
    hud(g) {
      const a = race.cars[0], run = race.state === 'run', t = a.time ?? (run ? race.t : 0), best = opt.times[bestKey()]; $('#combo').textContent = race.foul ? '' : t.toFixed(2).replace('.', ','); $('#total').textContent = `${duel ? 'Cu prietenii' : `${rival.name}, ${car2.spec.name}`}${best ? ` · Record ${sec(best)}` : ''}`;
      if (run && race.t > 1.6) $('#tree').hidden = true;
      const go = a.go !== null && a.time === null && phys.gear < top(phys) && phys.shiftT <= 0, SHIFT = shiftWindow(phys); btn.classList.toggle('now', go && phys.rpm > SHIFT.from && phys.rpm <= SHIFT.late); btn.classList.toggle('late', go && phys.rpm > SHIFT.late);
      // cele două culoare, de jos (start) în sus (sosire)
      g.clearRect(0, 0, 240, 200); [[150, race.cars[0], '#e0301e'], [90, race.cars[1], '#f3f1ec']].forEach(([x, c, col]) => { g.fillStyle = 'rgba(13,15,18,.55)'; g.fillRect(x - 13, 8, 26, 184); g.fillStyle = 'rgba(243,241,236,.7)'; for (let i = 0; i < 4; i++) g.fillRect(x - 13 + i * 6.5, 8 + (i % 2) * 6, 6.5, 6); g.fillStyle = col; g.beginPath(); g.arc(x, 182 - clamp(c.d / strip.length, 0, 1.02) * 164, 10, 0, 7); g.fill(); });
    },
    refresh() { lights(); showRival(0); },
  };
}
