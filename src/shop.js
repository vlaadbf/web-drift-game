// Ecranul „Modifică”: piesele și aspectul mașinii alese, cu prețuri. Mașina se vede în stânga și își schimbă înfățișarea pe loc.
import { cash, effects, LOOKS, UPGRADES } from './tuning.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const css = (c) => c ? `rgb(${c.map((v) => Math.round(255 * Math.min(1, v) ** (1 / 2.2))).join(' ')})` : '#a4a8ad';

/** root: elementul gol din pagină; car(): { id, name, info } pentru mașina aleasă; onChange(tune): îmbracă mașina, inclusiv la probă. */
export function createShop(root, { shop, car, onChange, onBuy = () => {}, onClose }) {
  let trial = null; // aspectul probat, încă necumpărat: { kind, item }
  const preview = () => { const t = shop.of(car().id); onChange(trial ? { ...t, look: { ...t.look, [trial.kind]: trial.item } } : t); };
  const done = (ok) => { if (ok) onBuy(); preview(); render(); };

  function part(id, key) {
    const u = UPGRADES[key], lvl = shop.of(id).parts[key], n = shop.next(id, key), row = el('div', 'part'), info = el('div'), pips = el('span', 'pips');
    u.steps.forEach((_, i) => pips.append(el('i', i < lvl ? 'on' : ''))); const h = el('b', '', u.name); h.append(pips); info.append(h, el('small', '', n ? n.name : `${u.steps[lvl - 1].name}, la maximum`)); row.append(info);
    if (n) { const b = el('button', 'buy', cash(n.price)); b.disabled = n.price > shop.money; b.setAttribute('aria-label', `Cumpără ${u.name}: ${n.name}, ${cash(n.price)}`); b.onclick = () => done(shop.upgrade(id, key)); row.append(b); } else row.append(el('span', 'max', 'MAX'));
    return row;
  }
  function look(id, key) {
    const L = LOOKS[key], on = trial?.kind === key ? trial.item : shop.of(id).look[key], row = el('div', 'part look'), info = el('div'), chips = el('div', 'chips'); info.append(el('b', '', L.name), el('small', '', L.items[on].name)); row.append(info, chips);
    for (const [k, it] of Object.entries(L.items)) {
      const b = el('button', k === on ? 'on' : '', key === 'jante' ? '' : it.name); if (key === 'jante') { b.classList.add('dot'); b.style.background = css(it.color); } b.setAttribute('aria-label', `${L.name}: ${it.name}`); b.setAttribute('aria-pressed', k === on);
      b.onclick = () => { if (shop.owns(id, key, k)) { trial = null; done(shop.wear(id, key, k)); } else { trial = { kind: key, item: k }; done(false); } }; chips.append(b);
    }
    if (trial?.kind === key) { const p = L.items[trial.item].price, b = el('button', 'buy', cash(p)); b.disabled = p > shop.money; b.setAttribute('aria-label', `Cumpără ${L.name}: ${L.items[trial.item].name}, ${cash(p)}`); b.onclick = () => { const t = trial; trial = null; done(shop.wear(id, t.kind, t.item)); }; row.append(b); }
    return row;
  }
  function render() {
    const c = car(), e = effects(shop.of(c.id)), top = root.scrollTop, head = el('header'), x = el('button', 'round', '✕'), w = el('p', 'wallet', cash(shop.money)); x.setAttribute('aria-label', 'Închide'); x.onclick = close;
    const t = el('div'); t.append(el('h2', '', c.name)); if (c.info) t.append(el('small', '', `${Math.round(c.info.hp * e.power)} CP · ${Math.round(c.info.kg * e.mass)} kg`)); head.append(t, x);
    root.replaceChildren(head, w, ...Object.keys(UPGRADES).map((k) => part(c.id, k)), ...Object.keys(LOOKS).filter((k) => !LOOKS[k].not?.includes(c.id)).map((k) => look(c.id, k))); root.scrollTop = top;
  }
  function close() { trial = null; preview(); root.hidden = true; onClose(); }
  return { get open() { return !root.hidden; }, show() { trial = null; root.hidden = false; root.scrollTop = 0; render(); }, close };
}
