// Tastatură, mouse, atingere și gamepad, aduse la aceleași comenzi.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** Cât de departe tragi cercul ca omul să alerge, din 1. */
export const RUN = 0.66;

export class Input {
  constructor(canvas, act) {
    this.keys = new Set(); this.act = act; this.look = { x: 0, y: 0 }; this.pads = {}; this.kSteer = 0; this.enabled = false; this.pad0 = [];
    this.touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && !matchMedia('(pointer: fine)').matches;
    document.body.classList.toggle('is-touch', this.touch);
    const map = { KeyF: 'use', KeyG: 'engine', KeyC: 'camera', KeyL: 'lights', KeyR: 'reset', Space: 'shift', Escape: 'menu' };
    addEventListener('keydown', (e) => {
      if (!this.enabled && e.code !== 'Escape') return; if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(Arrow|Space|Key[WASD])/.test(e.code)) e.preventDefault();
      if (!e.repeat && map[e.code]) act(map[e.code]); this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.pads = {}; });
    // la atingere reacționăm direct pe apăsare: browserul nu mai trimite „click” când alt deget ține volanul
    document.querySelectorAll('[data-act]').forEach((b) => {
      let touched = -1e9;
      b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { touched = e.timeStamp; act(b.dataset.act); } });
      b.addEventListener('click', (e) => { if (e.timeStamp - touched > 900) act(b.dataset.act); b.blur(); });
    });

    // privit în jur: tragi pe ecran
    let look = null;
    canvas.addEventListener('pointerdown', (e) => { look = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer deja eliberat */ } });
    canvas.addEventListener('pointermove', (e) => { if (!look || e.pointerId !== look.id) return; const k = this.touch ? 0.0065 : 0.0045; this.look.x += (e.clientX - look.x) * k; this.look.y += (e.clientY - look.y) * k; look.x = e.clientX; look.y = e.clientY; });
    for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { look = null; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault());

    // degetul care urcă de pe accelerație pe frâna de mână ține și accelerația, ca să le poți apăsa deodată
    // săgeți și pedale: un singur deget poate aluneca de pe una pe alta sau poate apăsa două odată, dacă e între ele
    for (const zone of [document.getElementById('pedals'), document.getElementById('arrows')]) {
    const pts = new Map(), scan = () => {
      for (const p of zone.children) {
        const r = p.getBoundingClientRect(), hand = p.dataset.pad === 'hand'; let on = false;
        for (const q of pts.values()) {
          if (q.x < r.left - 9 || q.x > r.right + 9) continue;
          if (hand) on ||= q.y > r.top - 40 && q.y < r.bottom;
          else if (q.y < r.bottom + 40 && q.y > r.top - 5) on = q.held = true;
          else on ||= !!q.held && q.y < r.top;
        }
        p.classList.toggle('on', on); this.pads[p.dataset.pad] = on ? 1 : 0;
      }
    };
    zone.addEventListener('pointerdown', (e) => { e.preventDefault(); try { zone.setPointerCapture(e.pointerId); } catch { /* pointer deja eliberat */ } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); scan(); });
    zone.addEventListener('pointermove', (e) => { const q = pts.get(e.pointerId); if (q) { q.x = e.clientX; q.y = e.clientY; scan(); } });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, (e) => { pts.delete(e.pointerId); scan(); });
    }
    // pe jos: cercul dă direcția și viteza; de la două treimi în afară omul aleargă
    this.stick = { x: 0, y: 0 }; const st = document.getElementById('stick'), knob = st.querySelector('b');
    const tilt = (x, y) => { const l = Math.hypot(x, y), on = l > 0.14; this.stick = on ? { x, y } : { x: 0, y: 0 }; knob.style.transform = `translate(${x * 40}px, ${-y * 40}px)`; st.classList.toggle('fast', l > RUN); };
    this.drag(st, (px, py, el) => { const r = el.getBoundingClientRect(), x = (px - (r.left + r.right) / 2) / 52, y = -(py - (r.top + r.bottom) / 2) / 52, l = Math.max(1, Math.hypot(x, y)); el.classList.add('on'); tilt(x / l, y / l); }, (el) => { el.classList.remove('on'); tilt(0, 0); });
  }

  drag(el, move, end) {
    let id = null;
    el.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch { /* pointer deja eliberat */ } move(e.clientX, e.clientY, el); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e.clientX, e.clientY, el); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, (e) => { if (e.pointerId === id) { id = null; end(el); } });
  }

  read(dt, speed) {
    const K = this.keys, k = (...c) => c.some((q) => K.has(q)) ? 1 : 0, o = { throttle: k('KeyW', 'ArrowUp'), brake: k('KeyS', 'ArrowDown'), hand: k('Space'), clutch: k('KeyV'), run: k('ShiftLeft', 'ShiftRight') };
    const L = k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight') + (this.pads.left || 0) - (this.pads.right || 0); o.mx = -clamp(L, -1, 1);
    // tastele sunt 0/1, deci volanul virează progresiv, mai lent la viteză mare
    const rate = (L === 0 || Math.sign(L) !== Math.sign(this.kSteer) ? 8 : 3.4) / (1 + speed * 0.018); this.kSteer += clamp(L - this.kSteer, -rate * dt, rate * dt);
    o.steer = this.kSteer;
    o.throttle = Math.max(o.throttle, this.pads.gas || 0); o.brake = Math.max(o.brake, this.pads.brake || 0); o.hand = Math.max(o.hand, this.pads.hand || 0);
    o.my = o.throttle - o.brake; o.stick = this.stick.x || this.stick.y ? Math.hypot(this.stick.x, this.stick.y) : 0; if (o.stick) { o.mx = this.stick.x; o.my = this.stick.y; }
    const g = [...(navigator.getGamepads?.() || [])].find((q) => q && q.connected);
    if (g) {
      const ax = (i) => Math.abs(g.axes[i] || 0) > 0.09 ? g.axes[i] : 0, b = (i) => g.buttons[i]?.value || 0;
      o.steer -= ax(0); o.mx += ax(0); o.my -= ax(1); o.throttle = Math.max(o.throttle, b(7)); o.brake = Math.max(o.brake, b(6)); o.hand = Math.max(o.hand, b(0)); this.look.x += ax(2) * dt * 2.4; this.look.y += ax(3) * dt * 1.6;
      const M = { 1: 'use', 3: 'camera', 9: 'engine', 8: 'reset', 0: 'shift' }; for (const i in M) { const on = b(i) > 0.5; if (on && !this.pad0[i] && this.enabled) this.act(M[i]); this.pad0[i] = on; } if (b(10) > 0.5) o.run = 1;
    }
    o.steer = clamp(o.steer, -1, 1);
    if (!this.enabled) Object.assign(o, { throttle: 0, brake: 0, hand: 0, steer: 0, mx: 0, my: 0, stick: 0 });
    return o;
  }
  takeLook() { const l = { ...this.look }; this.look.x = this.look.y = 0; return l; }
}
