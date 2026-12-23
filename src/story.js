// Povestea: de la Topraisar la București, o cursă după alta. Cine câștigă ia mașina adversarului.
// Doar date și reguli, fără grafică, deci se poate testa în Node.
export const TITLE = 'Kilometrul Zero';

/** Locurile, în ordinea drumului. `id` e și cheia hărții din maps.js. */
export const PLACES = [
  { id: 'topraisar', name: 'Topraisar' },
  { id: 'agigea', name: 'Agigea' },
  { id: 'industriala', name: 'Industrială', full: 'Strada Industrială, Constanța' },
  { id: 'mamaia', name: 'Mamaia' },
  { id: 'bucuresti', name: 'București', soon: true },
];

/** Mașina de început. Cât timp modelul ei lipsește din joc, se pornește cu a doua. */
export const FIRST = ['golf4', 'm3'];

/** Cursele. `car`: mașina adversarului și premiul; `kind`: drag, cursa (cursă normală) sau drift; `says`: ce spune înainte de start; `lost`: ce spune când pierde. */
export const RACES = [
  { car: 'e46', place: 'topraisar', kind: 'drag', who: 'Nelu', says: 'Cu Golful ăla vii la mine? Hai, până la capătul satului.', lost: 'Na, cheile. Ai grijă de el.' },
  { car: 'a4', place: 'topraisar', kind: 'cursa', who: 'Alex', says: 'Are douăzeci și ceva de ani și încă trage. Hai să vezi.', lost: 'Ia-l. Dar schimbă-i uleiul la timp.' },
  { car: 'golf5', place: 'topraisar', kind: 'drag', who: 'Minerva', says: 'L-ai prins pe Nelu obosit. Eu nu dorm.', lost: 'Bine, mă. Du-te la Agigea, acolo se merge tare.' },
  { car: 'passat', place: 'agigea', kind: 'cursa', who: 'Costel', says: 'Pe drumul ăsta fac naveta în fiecare zi. Îl știu pe de rost.', lost: 'Mâine merg cu autobuzul.' },
  { car: 'e36', place: 'agigea', kind: 'drift', who: 'Sorin', says: 'E mai bătrână decât tine și tot nu mă ajungi.', lost: 'Ține-o la turații, așa îi place.' },
  { car: 'a159', place: 'industriala', kind: 'cursa', who: 'Dani', says: 'Aici nu mai ești la țară. Aici e Industriala.', lost: 'Ai grijă de ea. Nu găsești alta neagră ca asta.' },
  { car: 'e90', place: 'industriala', kind: 'drift', who: 'Virgil', says: 'Pe strada asta n-am pierdut niciodată.', lost: 'Până în seara asta.' },
  { car: 'f30', place: 'mamaia', kind: 'drag', who: 'Vlad', says: 'Ai venit din Topraisar până aici ca să pierzi?', lost: 'E a ta. Roșu îți stă bine.' },
  { car: 'm3', place: 'mamaia', kind: 'drift', who: 'Vali', says: 'Asta nu e mașină, e istorie. Nu o dau ușor.', lost: 'Istoria merge mai departe cu tine.' },
  { car: 'e92', place: 'mamaia', kind: 'cursa', who: 'Andy', says: 'Virgil mi-a zis de tine. La mine nu merge așa ușor.', lost: 'Frumos mers. Mai ai unul, și ăla nu iartă.' },
  { car: 'r34', place: 'mamaia', kind: 'drag', who: 'Radu', says: 'Ultimul care m-a bătut aici s-a mutat la București.', lost: 'Ești cel mai tare de pe litoral. La București te așteaptă alții.' },
];

/** Numele felurilor de curse, pentru meniu. */
export const KINDS = { drag: 'Drag', cursa: 'Cursă', drift: 'Drift' };

const mix = (a, b, k) => a + (b - a) * k;

/** Povestea pentru mașinile (`cars`) și hărțile (`maps`) care există în joc. `opt.won` ține mașinile câștigate, `opt.race` cursa aleasă. */
export class Story {
  constructor(opt, cars, maps) {
    this.opt = opt; this.maps = maps; this.start = FIRST.find((id) => cars[id]); opt.won = (Array.isArray(opt.won) ? opt.won : []).filter((id) => typeof id === 'string');
    this.races = RACES.filter((r) => cars[r.car] && r.car !== this.start);
    // dificultatea: cu câte secunde vine adversarul după un șofer aproape perfect, cu mașina la care te aștepți să fi ajuns
    this.races.forEach((r, i, a) => { const k = a.length > 1 ? i / (a.length - 1) : 0; Object.assign(r, { i, ride: i ? a[i - 1].car : this.start, margin: mix(1.3, 0.4, k), react: mix(0.65, 0.3, k) }); });
    if (!this.owns(opt.car)) opt.car = this.best;
  }

  owns(id) { return id === this.start || this.opt.won.includes(id) && this.races.some((r) => r.car === id); }
  /** Mașinile în ordinea în care se câștigă. */
  get cars() { return [this.start, ...this.races.map((r) => r.car)]; }
  get best() { return this.cars.filter((id) => this.owns(id)).pop(); }
  /** Prima cursă necâștigată; null când povestea e terminată. */
  get next() { return this.races.find((r) => !this.owns(r.car)) || null; }
  open(r) { return this.owns(r.car) || r === this.next; }
  /** Cursa aleasă: una deja câștigată (revanșă) sau cea la care s-a ajuns. */
  get race() { const r = this.races.find((x) => x.car === this.opt.race); return r && this.open(r) ? r : this.next || this.races[this.races.length - 1]; }
  by(car) { return this.races.find((r) => r.car === car); }
  at(place) { return this.races.filter((r) => r.place === place); }
  place(r) { return PLACES.find((p) => p.id === r.place); }
  /** Harta cursei. Cursele normale și de drift au harta lor, `<loc>-<fel>`; cât timp lipsește, se aleargă drag pe strada locului. */
  map(r) { return [r.kind !== 'drag' && `${r.place}-${r.kind}`, r.place, 'industriala'].find((id) => id && (this.maps[id]?.strip || this.maps[id]?.route)); }
  /** Felul în care se aleargă acum cursa: drag, cursa sau drift. */
  kind(r) { return this.maps[this.map(r)]?.route ? r.kind : 'drag'; }
  /** Starea unui loc pe drum: soon, locked, now, done. */
  state(p) { const all = this.at(p.id); return p.soon || !all.length ? 'soon' : all.every((r) => this.owns(r.car)) ? 'done' : all.some((r) => this.open(r)) ? 'now' : 'locked'; }
  /** A câștigat cursa: întoarce true dacă primește o mașină nouă. */
  win(r) { if (r !== this.next) return false; this.opt.won.push(r.car); this.opt.race = this.next?.car ?? r.car; return true; }
}
