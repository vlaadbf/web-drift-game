// Cursa cu viraje și întrecerea de drift, pe drumuri reale: leagă regulile din route.js de joc (adversarul, sunetul, afișajul, clasamentul).
// Aceeași interfață ca createDrag; în plus party, start, leave și report, pentru cursele între prieteni.
import * as THREE from 'three';
import { CarPhysics } from './physics.js';
import { Driver, ready, rivalPace, TourRace } from './route.js';

const clamp = THREE.MathUtils.clamp, $ = (s) => document.querySelector(s), PHASE = { wait: 1, tree: 2, run: 2, done: 3 };
const num = (n) => Math.round(n).toLocaleString('ro-RO');
export const clock = (t) => { const c = Math.round(t * 100), m = Math.floor(c / 6000); return (m ? m + ':' + String(Math.floor(c / 100) % 60).padStart(2, '0') : Math.floor(c / 100)) + ',' + String(c % 100).padStart(2, '0'); };

/** Câte puncte de drift face adversarul. FWD: cu tracțiune față, driftul merge doar din frâna de mână și ține mai puțin; noaptea, pe umed, curbele se iau mai încet. */
export const driftGoal = (route, level, fwd, night) => Math.round(route.length * (0.9 + 1.9 * level) * (fwd ? 0.5 : 1) * (night ? 0.6 : 1) / 10) * 10;

/** Clasamentul: cine a terminat, după rezultat, apoi cine e încă pe drum, după cât a făcut. */
export function ranking(list, kind) {
  const key = (q) => q.out ? [2, 0] : q.phase === 3 ? [0, kind === 'drift' ? -q.result : q.result] : [1, -q.progress];
  return [...list].sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1] || (a.name < b.name ? -1 : 1); });
}

/** rival: { name, car: mașina lui pe ecran, ride, margin, level }; onResult(win) → premiul, ca la drag. */
export function createTour({ scene, phys, world, route, kind, rival, night, smoke, sound, opt, save, say, haptic, bestKey, onReset, onResult, onParty = () => [] }) {
  const car2 = rival.car, S2 = car2.spec, drift = kind === 'drift', land = world.height, env = { grip: phys.grip, rough: phys.rough, ambient: phys.ambient, cold: phys.cold };
  const rp = drift ? null : Object.assign(new CarPhysics((x, z) => world.surfaceAt(x, z), car2.id), env), race = new TourRace(route, kind, phys, rp); opt.times ||= {};
  let driver = null, goal = 0, party = null, showT = 0, helped = 0, next = null, puff = 0, lost = 0, engine = null, stuck = 0, shown = '', flash = 0, note = '';
  if (drift) goal = driftGoal(route, rival.level, phys.spec.drive === 'fwd', night);
  else { const pace = rivalPace({ route, ride: rival.ride, car: car2.id, margin: rival.margin, env }); driver = new Driver(route, rp, pace); rp.power = rp.spec.power * Math.min(1.1, pace * pace); }

  /* mașina adversarului: geamuri fumurii și fără interior, ca la drag */
  {
    const b = car2.body, M = car2.M; for (const o of [car2.steer, car2.con, car2.drops, car2.lever, car2.hbrake, car2.head, car2.head.target, ...car2.flares]) o?.removeFromParent();
    const inner = new Set(['vinyl', 'vinyl2', 'fabric', 'gauge', 'needle', 'mirror', 'leather', 'cage', 'carpet', 'headliner', 'soft', 'soft2', 'grey', 'dark2', 'gloss', 'piano', 'decor', 'alu', 'stitch', 'badge'].map((k) => M[k]).filter(Boolean)), gone = []; b.traverse((o) => { if (o.isLight || o.isMesh && inner.has(o.material)) gone.push(o); }); gone.forEach((o) => o.removeFromParent());
    const tint = new THREE.MeshStandardMaterial({ color: 0x07090b, roughness: 0.08, metalness: 0.3 }), glass = M.glass; b.traverse((o) => { if (o.isMesh && o.material === glass) o.material = tint; if (o.isMesh && night) o.castShadow = false; });
    M.lamp.emissiveIntensity = night ? 3.2 : 0; M.tail.emissiveIntensity = night ? 0.55 : 0; scene.add(car2.root);
  }
  // cutia de care te lovești; bump mută lovitura în fizica lui
  const shell = { a: 0, v: 0, vx: 0, vz: 0, bump() { if (!rp) return; const s = Math.sin(rp.h), k = Math.cos(rp.h); rp.vx = s * shell.vx + k * shell.vz; rp.vy = k * shell.vx - s * shell.vz; rp.r += (Math.random() - 0.5) * 0.4; } };
  const box = { car: shell, hx: 0.88, hz: 2.15, x: 1e6, z: 1e6, s: 0, c: 1 }; world.movers.push(box);
  const parked = () => { const g = route.at(route.line + 7, 0), w = world.nearest(g.x, g.z)?.r.w || 4, q = route.at(route.line + 7, -(w + 1.6)); return [q.x, q.z, q.h]; };

  const pose = { y: 0, f: 0, l: 0 }, wheels = [[S2.trackF / 2, S2.zF], [-S2.trackF / 2, S2.zF], [S2.trackR / 2, S2.zR], [-S2.trackR / 2, S2.zR]];
  /** Așază mașina pe teren, pe cele patru roți. */
  function ground(x, z, h) { const s = Math.sin(h), k = Math.cos(h), y = wheels.map(([l, f]) => land(x + l * k + f * s, z - l * s + f * k)), L = S2.zF - S2.zR; pose.f = (y[0] + y[1] - y[2] - y[3]) / 2 / L; pose.l = ((y[0] - y[1]) / S2.trackF + (y[2] - y[3]) / S2.trackR) / 2; pose.y = (y[0] + y[1] + y[2] + y[3]) / 4 - pose.f * (S2.zF + S2.zR) / 2; }
  function showRival(dt) {
    car2.root.visible = !party; if (party) { box.x = 1e6; return; }
    const p = rp || (([x, z, h]) => ({ x, z, h, heave: 0, pitch: 0, roll: 0, steer: 0, vx: 0, vy: 0 }))(parked()); ground(p.x, p.z, p.h);
    car2.root.position.set(p.x, pose.y, p.z); car2.root.rotation.set(-Math.atan(pose.f), p.h, Math.atan(pose.l), 'YXZ'); car2.body.position.y = S2.drop + p.heave; car2.body.rotation.set(p.pitch, 0, p.roll);
    const s = Math.sin(p.h), k = Math.cos(p.h); Object.assign(box, { x: p.x, z: p.z, s, c: k }); shell.vx = s * p.vx + k * p.vy; shell.vz = k * p.vx - s * p.vy; if (!rp) return;
    car2.wheels.forEach((w, i) => { w.hub.position.y = w.base.y + rp.wheels[i].bump; w.hub.rotation.y = w.front ? rp.steer : 0; w.ang = (w.ang || 0) + (w.front ? rp.wf[i] : rp.wr) * dt; w.spin.rotation.x = w.ang * w.dir; });
    car2.M.tail.emissiveIntensity = (night ? 0.55 : 0) + (rp.brake > 0.1 ? 2.4 : 0);
    const w = rp.wheels.reduce((a, b) => b.vs > a.vs ? b : a), a = w.slip > 1.05 && w.vs > 2 ? clamp((w.vs - 1.8) / 9, 0, 1) : 0; puff = Math.min(6, puff + dt * a * 26);
    while (puff > 1) { puff--; const j = () => (Math.random() - 0.5) * 0.9, q = Math.random() < 0.5 ? 0.7 : -0.7; smoke.emit(p.x + q * k + S2.zR * s, 0.14 + pose.y, p.z - q * s + S2.zR * k, shell.vx * 0.28 + j(), 0.45 + Math.random() * 0.6, shell.vz * 0.28 + j(), night ? { size: 0.12, grow: 0.75, life: 0.8, alpha: 0.14 + a * 0.18, fall: 3.2 } : { size: 0.28, grow: 1.35 + a, life: 1.6, alpha: 0.18 + a * 0.28 }); }
  }
  function hearRival() {
    const c = sound.ctx, src = sound.layers?.[3]; if (!c || !src?.s?.buffer) return; if (engine && engine.src !== src) { engine.s.stop(); engine = null; } if (!engine && (party || !rp)) return;
    if (!engine) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = src.s.buffer; s.loop = true; s.loopStart = src.s.loopStart; s.loopEnd = src.s.loopEnd; f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = 0; s.connect(f).connect(g).connect(sound.cabin); s.start(0, s.loopStart); engine = { src, s, f, g, r: src.r || 3900 }; }
    const t = c.currentTime, far = Math.hypot(rp.x - phys.x, rp.z - phys.z); engine.s.playbackRate.setTargetAtTime(clamp(rp.rpm / engine.r, 0.2, 2.2), t, 0.03); engine.f.frequency.setTargetAtTime(500 + rp.load * 2400, t, 0.03); engine.g.gain.setTargetAtTime(party ? 0 : (0.16 + 0.34 * rp.load) / (1 + (far / 14) ** 1.5), t, 0.05);
  }

  /* startul comun: îl dă telefonul cu identificatorul cel mai mic, iar ceilalți îl urmează, ca la drag */
  let link = null, round = 0, last = [0, 0, 0], waited = 0;
  function meet(dt) {
    if (race.state !== 'wait' || race.go) return; const P = link.peers().filter((q) => q.p); waited += dt; const lead = P.find(({ p }) => p[1] === 2 && p[0] > round && p[5] < 2); if (lead) { round = lead.p[0]; race.go = true; return; }
    const here = P.filter(({ p }) => p[1] === 1), late = waited < 15 && link.peers().some(({ p }) => !p || !p[1]), busy = late || P.some(({ p }) => p[1] === 2 || p[1] === 3 && waited < 12); if (here.length && !busy && race.t > 1.5 && here.every((q) => link.id < q.id)) { round = Math.max(round, ...P.map(({ p }) => p[0])) + 1; race.go = true; }
    else if (!here.length || busy) { if (race.t > 5) { race.t = 0; say('Aștept prietenii pe linia de start', 2.5); } }
  }

  /* afișaj */
  const panel = $('#result'), dots = [...$('#tree').children];
  const lights = () => dots.forEach((d, i) => d.classList.toggle('on', i < 3 ? race.lights > i && race.lights < 4 : i === 3 && race.lights === 4));
  const beep = (f, d) => { const c = sound.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.value = f; g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(sound.master); o.start(t); o.stop(t + d); };
  function restart() {
    if (drift) goal = driftGoal(route, rival.level, phys.spec.drive === 'fwd', night);
    waited = 0; race.reset(party?.slot || 0, !!party); if (party) party.paid = false; driver?.reset(route.line - 4); if (driver) stuck = 0; next = null; showT = lost = flash = 0; shown = ''; panel.hidden = true; $('#tree').hidden = false; onReset(); lights(); showRival(0);
    if (helped++ < 2) say(drift ? (party ? 'Fă cât mai multe puncte din drift până la sosire' : `Fă ${num(goal)} de puncte din drift până la sosire`) : 'Urmează săgețile roșii până la sosire', 4);
  }
  /** Înapoi pe traseu, de pe loc, unde ai rămas. */
  function back() {
    if (race.state !== 'run') return; const c = race.cars[0], g = route.at(Math.max(route.line, c.s - 2)); ready(phys, [g.x, g.z, g.h]); race.score.drop(); lost = 0; onReset();
  }
  function show(title, won, text, rows, again, prize) {
    $('#prize').hidden = !prize?.img; if (prize?.img) $('#prize').src = prize.img;
    $('#verdict').textContent = title; panel.classList.toggle('won', !!won); $('#note').textContent = text; $('#again').textContent = again; panel.hidden = false;
    $('#times').replaceChildren(...rows.flatMap(([k, v]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = k; d.textContent = v; return [t, d]; }));
  }
  const value = (q) => q.out ? 'descalificat' : q.phase !== 3 ? 'pe traseu' : drift ? num(q.result) + ' puncte' : clock(q.result);
  const mine = () => { const a = race.cars[0], phase = PHASE[race.state], progress = Math.round(drift ? race.score.total : race.progress), result = drift ? race.score.total : a.time ?? 0, out = race.state === 'done' && !drift && a.time === null ? 1 : 0; return { me: true, name: opt.name || 'Tu', phase, progress, result, out }; };
  /** Panoul cursei între prieteni: se reface cât timp ceilalți sunt încă pe traseu. */
  function partyResult() {
    const all = ranking([mine(), ...party.others().filter((q) => q.phase)], kind), key = JSON.stringify(all.map((q) => [q.name, q.phase, q.result, q.out])); if (key === shown) return; const first = !shown; shown = key;
    const place = drift && !race.score.total ? all.length : all.findIndex((q) => q.me) + 1, wait = all.some((q) => q.phase !== 3 && !q.out); race.win = !wait && place === 1; if (!wait && !party.paid) { party.paid = true; party.rows = onParty(place, all.length); }
    show(wait ? 'Ai ajuns' : place === 1 ? 'Ai câștigat!' : `Locul ${place}`, race.win, wait ? 'Ceilalți sunt încă pe traseu.' : '', [...all.map((q, i) => [`${i + 1}. ${q.name}`, value(q)]), ...(party.rows || [])], 'ÎNCĂ O DATĂ'); if (first) haptic(40, 0.7);
  }
  function result() {
    if (party) return partyResult();
    const [a, b] = race.cars, key = bestKey(), old = opt.times[key] || 0, rows = []; let text;
    if (drift) {
      race.win = race.score.total > goal; const n = race.score.total, rec = n > old; if (rec) opt.times[key] = n; rows.push(['Punctele tale', num(n) + (rec && old ? ' · record' : '')], [rival.name, num(goal)], ['Cel mai bun drift', num(race.score.best)]); if (!rec && old) rows.push(['Record', num(old)]);
      text = race.win ? `L-ai bătut pe ${rival.name} cu ${num(n - goal)} de puncte.` : `Îți mai trebuiau ${num(goal - n + 1)} de puncte.`;
    } else {
      const rec = a.time !== null && (!old || a.time < old); if (rec) opt.times[key] = a.time; if (a.time !== null) rows.push(['Timpul tău', clock(a.time) + (rec && old ? ' · record' : '')]); if (b.time !== null) rows.push([rival.name, clock(b.time)]); if (!rec && old) rows.push(['Record', clock(old)]);
      text = a.time === null ? `${rival.name} a ajuns de mult.` : race.win ? (b.time === null ? `L-ai lăsat pe ${rival.name} cu ${Math.round(Math.max(1, route.end - b.s))} m în urmă.` : `L-ai bătut pe ${rival.name}.`) : `${rival.name} a ajuns cu ${clock(a.time - b.time)} s înaintea ta.`;
    }
    const prize = onResult(race.win); save(); if (prize?.rows) rows.push(...prize.rows); show(prize?.title || (race.win ? 'Ai câștigat!' : 'Ai pierdut'), race.win, prize?.note || text, rows, prize?.again || 'ÎNCĂ O DATĂ', prize); next = prize?.go || null;
  }
  function on(ev) {
    for (const e of ev) {
      if (e === 'amber') beep(620, 0.14); else if (e === 'green') { beep(1240, 0.4); haptic(40, 0.7); } else if (e === 'finish') { showT = 1.4; beep(980, 0.3); }
      else if (typeof e === 'number') { flash = 1.3; note = '+' + num(e); } else if (e === 'hit') { flash = 1.3; note = 'Lovit!'; }
    } if (ev.includes('amber') || ev.includes('green')) lights();
  }

  const line = new Path2D(); route.P.forEach((p, i) => { if (route.S[i] <= route.end) line[i ? 'lineTo' : 'moveTo'](p[0], p[1]); });
  const api = {
    race, rival: rp, car2, restart, back, kind,
    again() { if (next) next(); else if (party?.again) party.again(); else restart(); },
    shift() {},
    /** Prieteni conectați, prin același pachet ca la drag: [cursa, faza, rezultatul, descalificat, cursa lui, cât a trecut de la primul galben]. */
    versus(l, playing) {
      if (!l) { if (!link) return; link = null; party = null; if (playing) restart(); else { race.reset(0); showRival(0); } return; }
      const had = !!link; link = l; const slot = Math.min(5, l.peers().filter((q) => q.id < l.id).length); if (had && party.slot === slot) return; if (!had) { round = 0; last = [0, 0, 0]; }
      if (had && race.state !== 'wait') { party.slot = slot; return; } // cine e în cursă își termină cursa
      party = { slot, others: () => link.peers().filter((q) => q.p).map(({ name, p }) => p[4] === round && round ? { name, phase: 3, progress: 0, result: p[2], out: p[3] } : { name, phase: p[0] === round && p[1] === 2 ? 2 : 0, progress: p[6] ?? null, result: 0, out: 0 }) };
      if (playing) restart(); else { race.reset(slot, true); showRival(0); }
    },
    /** Cursă între prieteni, fără adversar de la calculator. slot: locul pe grilă, 0-5; others(): [{ name, phase, progress, result, out }]; again: ce face butonul de la final. */
    party(slot, others, again) { party = { slot, others, again }; restart(); },
    /** Pornește semaforul, când sunt toți pe grilă. */
    start() { race.go = true; },
    leave() { if (!party) return; party = null; restart(); },
    /** [faza: 1 pe grilă, 2 în cursă, 3 gata; progresul în metri sau puncte; timpul ori punctele finale; descalificat] */
    report(here) {
      if (link) { const m = mine(); if (race.state === 'done') last = [m.result, m.out, round]; return [round, !here ? 0 : m.phase, ...last, race.state === 'tree' ? race.t : 9, m.progress]; }
      const a = race.cars[0]; return [PHASE[race.state], Math.round(drift ? race.score.total : race.progress), race.state !== 'done' ? 0 : drift ? race.score.total : a.time ?? 0, 0];
    },
    control(dt, c) {
      if (link) meet(dt); on(race.tick(dt, !party)); const a = race.cars[0];
      if (race.state === 'wait' || race.state === 'tree') return { steer: c.steer, throttle: c.throttle, brake: 0, hand: 1, clutch: 1 };
      return race.state === 'done' ? { steer: c.steer, throttle: 0, brake: phys.gear && phys.vx > 0.3 ? 0.7 : 0, hand: phys.vx > 0.3 ? 0 : 1, clutch: 0 } : a.off > 14 ? { ...c, throttle: c.throttle * 0.8 } : c;
    },
    after(dt) {
      if (rp && !party) {
        const b = race.cars[1], a = race.cars[0]; ground(rp.x, rp.z, rp.h); rp.gx = -9.81 * pose.f; rp.gy = -9.81 * pose.l; let c;
        if (race.state === 'wait' || race.state === 'tree') c = { steer: 0, throttle: race.state === 'tree' ? 0.35 : 0, brake: 0, hand: 1, clutch: 1 };
        else if (b.time !== null) { const q = driver.control(dt); c = { ...q, throttle: 0, brake: rp.vx > 0.3 ? 0.6 : 0, hand: rp.vx > 0.3 ? 0 : 1 }; } // după sosire se oprește, tot pe drum
        else c = race.t < rival.react ? { steer: 0, throttle: 0.5, brake: 0, hand: 1, clutch: 1 } : driver.control(dt, { s: a.s, side: a.side, v: phys.vx }, 1 + clamp((a.s - b.s) / 900, -0.05, 0.03));
        rp.step(dt, c); rp.impact = 0;
        if (race.state === 'run' && b.time === null && race.t > 3) { stuck = rp.speed < 1.2 || b.off > 9 ? stuck + dt : 0; if (stuck > 2.5) { stuck = 0; const g = route.at(b.s + 1); ready(rp, [g.x, g.z, g.h]); driver.reset(b.s + 1); } }
      }
      on(race.after(dt)); showRival(dt); if (rp) hearRival(); flash -= dt;
      const off = race.state === 'run' && race.cars[0].off > 14; if (off && (lost -= dt) <= 0) { lost = 4; say(document.body.classList.contains('is-touch') ? 'Ai ieșit de pe traseu. Butonul ↺ te pune înapoi' : 'Ai ieșit de pe traseu. Tasta R te pune înapoi', 3); } if (!off) lost = 0;
      if (showT > 0 && (showT -= dt) <= 0) result(); else if (party && shown) partyResult();
    },
    hud() {
      const [a, b] = race.cars, T = race.score, el = $('#combo'), run = race.state !== 'wait' && race.state !== 'tree', t = a.time ?? (run ? race.t : 0); if (run && race.t > 1.6) $('#tree').hidden = true; let main, sub, small = '', bad = false;
      if (drift) {
        if (flash > 0) { main = note; bad = note === 'Lovit!'; } else if (T.cur > 20) { main = num(T.cur); small = `×${T.mult.toLocaleString('ro-RO')} · ${Math.round(T.angle * 57.3)}°`; } else main = num(T.total);
        sub = `${num(T.total)}${party ? ' puncte' : ` din ${num(goal)} · ${rival.name}`} · ${Math.max(0, Math.ceil(race.limit - t))} s`;
      } else { main = clock(t); if (!party) { const d = a.s - b.s, first = a.time !== null ? race.win : d >= 0; sub = `Locul ${first ? 1 : 2} din 2 · ${rival.name} ${run ? `${d >= 0 ? '−' : '+'}${Math.abs(Math.round(d))} m` : ''}`; } }
      if (party && !drift) { const o = party.others().filter((q) => q.phase), all = ranking([mine(), ...o], kind); sub = o.some((q) => q.progress === null) ? 'Cu prietenii' : `Locul ${all.findIndex((q) => q.me) + 1} din ${all.length}`; }
      el.classList.toggle('bad', bad); el.textContent = main; if (small) el.append(Object.assign(document.createElement('small'), { textContent: small })); $('#total').textContent = sub;
    },
    /** Traseul și adversarul pe harta mică; g e deja mutat în coordonatele orașului. */
    trace(g) {
      g.strokeStyle = '#ffb020'; g.lineWidth = 6; g.stroke(line); const e = route.at(route.end); g.fillStyle = '#fff'; g.beginPath(); g.arc(e.x, e.z, 9, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(e.x, e.z, 4.5, 0, 7); g.fill();
      if (rp && !party) { g.fillStyle = '#fff'; g.beginPath(); g.arc(rp.x, rp.z, 8, 0, 7); g.fill(); g.fillStyle = '#2f8cff'; g.beginPath(); g.arc(rp.x, rp.z, 6, 0, 7); g.fill(); }
    },
    refresh() { lights(); showRival(0); },
  };
  return api;
}
