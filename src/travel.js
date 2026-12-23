// Harta județului pe tot ecranul: atingi o localitate și ești acolo.
const BOX = [-110592, -69632, 12288, 51200]; // marginile imaginii, în metri
const TOWNS = [ // punctele de sosire sunt lângă un drum mare; mașina se așază singură pe el
  ['Constanța', 1197, 1625], ['Mamaia', -1727, -5600], ['Năvodari', -2600, -15200], ['Agigea', -2900, 10500], ['Eforie Nord', -1100, 13500], ['Topraisar', -15300, 19300], ['Mangalia', -5100, 41000], ['Vama Veche', -5900, 47900], ['Medgidia', -29900, -7300], ['Cernavodă', -49000, -17000], ['Hârșova', -55500, -55500], ['Adamclisi', -55200, 10800], ['Negru Vodă', -34700, 41000], ['Cogealac', -6900, -40900], ['Ostrov', -102300, 8200]];

export function createTravel({ places, map, open, close, go, at }) {
  const el = document.querySelector('#travel'), chart = el.querySelector('#chart'), note = el.querySelector('p'), img = chart.querySelector('img'), pos = (e, x, z) => { e.style.left = (x - BOX[0]) / (BOX[2] - BOX[0]) * 100 + '%'; e.style.top = (z - BOX[1]) / (BOX[3] - BOX[1]) * 100 + '%'; };
  chart.style.setProperty('--ratio', (BOX[2] - BOX[0]) / (BOX[3] - BOX[1])); const me = document.createElement('i'); chart.append(me); let busy = false;
  const hide = () => { if (busy) return; el.hidden = true; close(); };
  for (const [name, x0, z0] of TOWNS) { const p = name === 'Constanța' || name === 'Mamaia' ? null : places.find((q) => q[0] === name), x = p ? p[1] : x0, z = p ? p[2] : z0, b = document.createElement('button'); b.textContent = name; b.className = name === 'Agigea' ? 'w' : x > -9000 && name !== 'Cogealac' ? 'e' : ''; pos(b, x, z); b.onclick = async () => { if (busy) return; busy = true; note.textContent = `Mergem la ${name}…`; try { await go(x, z); busy = false; hide(); } catch { busy = false; note.textContent = 'Harta nu s-a descărcat. Verifică internetul și mai încearcă.'; } }; chart.append(b); }
  el.querySelector(':scope > button').onclick = hide; addEventListener('keydown', (e) => { if (el.hidden) { if (e.code === 'KeyM' && !e.repeat && !document.querySelector('#hud').hidden) map.click(); } else if (e.code === 'Escape' || e.code === 'KeyM') hide(); });
  map.addEventListener('click', () => { img.src ||= new URL('../assets/ui/judet.webp', import.meta.url).href; note.textContent = 'Unde mergem?'; const c = at(); pos(me, c.x, c.z); el.hidden = false; open(); });
}
