// Banii și modificările mașinilor: cât câștigi, ce poți cumpăra și cum schimbă piesele datele din SPECS. Fără grafică, deci se poate testa în Node.
import { SPECS } from './physics.js';

/* ---------- bani ---------- */
export const START_MONEY = 1000;
const count = (n, one, many) => n === 1 ? one : `${n === 2 && many === 'bastoane' ? 'două' : n.toLocaleString('ro-RO')} ${n % 100 > 0 && n % 100 < 20 ? '' : 'de '}${many}`;
/** Moneda din joc: până la 99 sunt lei, suta e un baston. 100 = „un baston”, 250 = „două bastoane și 50 de lei”. */
export function cash(n) {
  n = Math.max(0, Math.round(n)); const b = Math.floor(n / 100), l = n % 100;
  if (!b) return l ? count(l, 'un leu', 'lei') : '0 lei'; return count(b, 'un baston', 'bastoane') + (l ? ` și ${count(l, 'un leu', 'lei')}` : '');
}
/** Un drift ținut bine 10 secunde face în jur de 7000 de puncte, adică aproape trei bastoane. */
export const driftPay = (points) => Math.round(points / 25);
/** level: a câta cursă e, de la 0; again: cursa a mai fost câștigată o dată. */
export const racePay = ({ won, foul, level = 0, again = false }) => foul ? 0 : won ? Math.round((1500 + level * 500) * (again ? 0.5 : 1)) : 250;

/* ---------- piese ---------- */
// Performanță: treptele se cumpără pe rând și rămân montate. Fiecare treaptă înlocuiește efectul celei dinainte.
export const UPGRADES = {
  motor: { name: 'Motor', steps: [
    { name: 'Evacuare și soft', price: 2000, power: 1.1 }, { name: 'Turbină mare', price: 5500, power: 1.25 }, { name: 'Motor forjat', price: 12000, power: 1.42 }] },
  cauciucuri: { name: 'Cauciucuri', steps: [
    { name: 'Sport', price: 1200, grip: 1.04 }, { name: 'Semi-slick', price: 3500, grip: 1.08 }, { name: 'Slick de concurs', price: 8000, grip: 1.12 }] },
  suspensie: { name: 'Suspensie', steps: [
    { name: 'Arcuri sport', price: 1200, stiff: 1.15, low: 0.012 }, { name: 'Reglabilă', price: 3500, stiff: 1.3, low: 0.024 }, { name: 'De concurs', price: 8000, stiff: 1.45, low: 0.035 }] },
  cutie: { name: 'Cutie de viteze', steps: [
    { name: 'Manetă scurtă', price: 1000, shift: 0.15 }, { name: 'Cutie sport', price: 3000, shift: 0.11 }, { name: 'Secvențială', price: 7500, shift: 0.07 }] },
  greutate: { name: 'Greutate', steps: [
    { name: 'Fără bancheta din spate', price: 1000, mass: 0.96 }, { name: 'Capotă din carbon', price: 4000, mass: 0.92 }, { name: 'Pregătită de concurs', price: 9000, mass: 0.88 }] },
};
// Aspect: cumperi o dată, apoi schimbi oricând între ce ai.
export const LOOKS = {
  jante: { name: 'Jante', items: {
    serie: { name: 'De serie', price: 0 }, negre: { name: 'Negre', price: 800, color: [0.07, 0.07, 0.075] }, aurii: { name: 'Aurii', price: 1200, color: [0.62, 0.42, 0.13] }, bronz: { name: 'Bronz', price: 1200, color: [0.3, 0.17, 0.08] }, albe: { name: 'Albe', price: 800, color: [0.85, 0.86, 0.87], metal: 0 } } },
  geamuri: { name: 'Geamuri', items: { serie: { name: 'De serie', price: 0 }, fumurii: { name: 'Fumurii', price: 600, opacity: 0.62 }, negre: { name: 'Negre', price: 900, opacity: 0.88 } } },
  eleron: { name: 'Eleron', items: { serie: { name: 'De serie', price: 0 }, gt: { name: 'GT din carbon', price: 2500 } }, not: ['r34'] }, // R34 are deja aripa ei mare
};

/** Piesele citite din salvare sau primite de la prieten, fără valori greșite. */
export const cleanTune = (t) => {
  const o = { parts: {}, look: {}, own: {} };
  for (const k in UPGRADES) o.parts[k] = Math.min(UPGRADES[k].steps.length, Math.max(0, t?.parts?.[k] | 0));
  for (const k in LOOKS) { const I = LOOKS[k].items; o.own[k] = (Array.isArray(t?.own?.[k]) ? t.own[k] : []).filter((i) => Object.hasOwn(I, i) && I[i].price); const l = t?.look?.[k]; o.look[k] = o.own[k].includes(l) ? l : 'serie'; }
  return o;
};

/** Portofelul și piesele, peste obiectul salvat al jocului: opt.money și opt.tune[id mașină]. */
export class Workshop {
  constructor(opt, save = () => {}) { this.opt = opt; this.save = save; if (!Number.isFinite(opt.money) || opt.money < 0) opt.money = START_MONEY; if (!opt.tune || typeof opt.tune !== 'object') opt.tune = {}; for (const id in opt.tune) opt.tune[id] = cleanTune(opt.tune[id]); }
  get money() { return this.opt.money; }
  earn(n) { n = Math.max(0, Math.round(n)) || 0; if (n) { this.opt.money += n; this.save(); } return n; }
  pay(n) { if (n > this.opt.money) return false; this.opt.money -= n; return true; }
  of(id) { return this.opt.tune[id] ||= cleanTune(); }
  /** Treapta următoare a unei piese, sau null dacă e deja la maximum. */
  next(id, part) { return UPGRADES[part].steps[this.of(id).parts[part]] || null; }
  upgrade(id, part) { const n = this.next(id, part); if (!n || !this.pay(n.price)) return false; this.of(id).parts[part]++; this.save(); return true; }
  owns(id, kind, item) { return item === 'serie' || this.of(id).own[kind].includes(item); }
  /** Montează un aspect; dacă nu e al tău, îl cumpără întâi. */
  wear(id, kind, item) { const t = this.of(id); if (!this.owns(id, kind, item)) { if (!this.pay(LOOKS[kind].items[item].price)) return false; t.own[kind].push(item); } t.look[kind] = item; this.save(); return true; }
  spec(id) { return tunedSpec(SPECS[id], this.opt.tune[id]); }
}

/** Efectele pieselor montate, adunate; fără piese, toate sunt neutre. */
export function effects(tune) {
  const e = { power: 1, grip: 1, stiff: 1, low: 0, shift: 0.2, mass: 1 };
  for (const k in UPGRADES) { const s = UPGRADES[k].steps[(tune?.parts?.[k] | 0) - 1]; if (s) for (const f in e) if (f in s) e[f] = s[f]; }
  return e;
}
/** Datele mașinii cu piesele montate; SPECS rămâne neatins. */
export function tunedSpec(S, tune) {
  const e = effects(tune), U = S.susp;
  return { ...S, mass: S.mass * e.mass, inertia: S.inertia * e.mass, power: S.power * e.power, clutch: S.clutch * e.power, h: S.h - e.low * 0.6, grip: (S.grip || 1) * e.grip, shift: e.shift, low: e.low,
    susp: { ...U, mass: U.mass * e.mass, Ix: U.Ix * e.mass, Iy: U.Iy * e.mass, k: U.k.map((v) => v * e.stiff), bar: U.bar.map((v) => v * e.stiff), bump: U.bump * Math.sqrt(e.stiff), rebound: U.rebound * Math.sqrt(e.stiff) } };
}
