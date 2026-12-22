// Tastatură, mouse, atingere, înclinarea telefonului și gamepad, aduse la aceleași comenzi.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Input {
  constructor(canvas, act) {
    this.keys = new Set(); this.act = act; this.look = { x: 0, y: 0 }; this.stick = { x: 0, y: 0 }; this.touchSteer = 0; this.pads = {}; this.kSteer = 0; this.tilt = null; this.mode = 'arrows'; this.enabled = false; this.pad0 = [];
    this.touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && !matchMedia('(pointer: fine)').matches;
    document.body.classList.toggle('is-touch', this.touch);
    const map = { KeyF: 'use', KeyG: 'engine', KeyC: 'camera', KeyQ: 'down', KeyE: 'up', KeyL: 'lights', KeyR: 'reset', Escape: 'menu' };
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

    this.drag(document.getElementById('stick'), (x, y, el) => { const r = el.getBoundingClientRect(), dx = (x - r.left - r.width / 2) / 46, dy = (y - r.top - r.height / 2) / 46, l = Math.max(1, Math.hypot(dx, dy)); this.stick.x = dx / l; this.stick.y = dy / l; el.firstElementChild.style.transform = `translate(${dx / l * 40}px,${dy / l * 40}px)`; }, (el) => { this.stick.x = this.stick.y = 0; el.firstElementChild.style.transform = ''; });
    let sx = null; const rim = document.getElementById('rim');
    this.drag(document.getElementById('steer'), (x) => { if (sx === null) sx = x; const d = clamp((x - sx) / 78, -1.25, 1.25); if (Math.abs(d) === 1.25) sx = x - d * 78; this.touchSteer = -clamp(d, -1, 1); }, () => { sx = null; this.touchSteer = 0; });
    this.rim = rim;

    // săgeți și pedale: un singur deget poate aluneca de pe una pe alta sau poate apăsa două odată, dacă e între ele
    for (const zone of [document.getElementById('pedals'), document.getElementById('arrows')]) {
    const pts = new Map(), scan = () => { for (const p of zone.children) { const r = p.getBoundingClientRect(), on = [...pts.values()].some(([x, y]) => x > r.left - 9 && x < r.right + 9 && y > r.top - 30 && y < r.bottom + 40); p.classList.toggle('on', on); this.pads[p.dataset.pad] = on ? 1 : 0; } };
    zone.addEventListener('pointerdown', (e) => { e.preventDefault(); try { zone.setPointerCapture(e.pointerId); } catch { /* pointer deja eliberat */ } pts.set(e.pointerId, [e.clientX, e.clientY]); scan(); });
    zone.addEventListener('pointermove', (e) => { if (pts.has(e.pointerId)) { pts.set(e.pointerId, [e.clientX, e.clientY]); scan(); } });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, (e) => { pts.delete(e.pointerId); scan(); });
    }
    this.drag(document.getElementById('run'), (x, y, el) => { this.pads.run = 1; el.classList.add('on'); }, (el) => { this.pads.run = 0; el.classList.remove('on'); });
  }

  drag(el, move, end) {
    let id = null;
    el.addEventListener('pointerdown', (e) => { if (id !== null) return; e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch { /* pointer deja eliberat */ } move(e.clientX, e.clientY, el); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e.clientX, e.clientY, el); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, (e) => { if (e.pointerId === id) { id = null; end(el); } });
  }

  async enableTilt() {
    const D = window.DeviceOrientationEvent; if (!D) return false;
    if (D.requestPermission) { try { if (await D.requestPermission() !== 'granted') return false; } catch { return false; } }
    if (!this.tiltOn) { this.tiltOn = true; addEventListener('deviceorientation', (e) => { if (e.beta === null) return; const a = screen.orientation?.angle ?? window.orientation ?? 0; this.tilt = a === 90 ? -e.beta : a === 270 || a === -90 ? e.beta : -e.gamma; }); }
    return true;
  }

  read(dt, speed) {
    const K = this.keys, k = (...c) => c.some((q) => K.has(q)) ? 1 : 0, o = { throttle: k('KeyW', 'ArrowUp'), brake: k('KeyS', 'ArrowDown'), hand: k('Space'), clutch: k('KeyV'), run: k('ShiftLeft', 'ShiftRight') || this.pads.run };
    const L = k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight') + (this.pads.left || 0) - (this.pads.right || 0); o.mx = clamp(-L + this.stick.x, -1, 1);
    // tastele sunt 0/1, deci volanul virează progresiv, mai lent la viteză mare
    const rate = (L === 0 || Math.sign(L) !== Math.sign(this.kSteer) ? 6.5 : 3.6) / (1 + speed * 0.018); this.kSteer += clamp(L - this.kSteer, -rate * dt, rate * dt);
    o.steer = this.kSteer;
    if (this.touch && this.mode !== 'arrows') { let t = this.touchSteer; if (this.mode === 'tilt' && this.tilt !== null) { const q = this.tilt / 28; t = Math.sign(q) * Math.max(0, Math.abs(q) - 0.05); } o.steer += Math.sign(t) * Math.abs(t) ** 1.25; }
    o.throttle = Math.max(o.throttle, this.pads.gas || 0); o.brake = Math.max(o.brake, this.pads.brake || 0); o.hand = Math.max(o.hand, this.pads.hand || 0);
    o.my = o.throttle - o.brake - this.stick.y; o.turn = this.touch && this.mode === 'arrows';
    const g = [...(navigator.getGamepads?.() || [])].find((q) => q && q.connected);
    if (g) {
      const ax = (i) => Math.abs(g.axes[i] || 0) > 0.09 ? g.axes[i] : 0, b = (i) => g.buttons[i]?.value || 0;
      o.steer -= ax(0); o.mx += ax(0); o.my -= ax(1); o.throttle = Math.max(o.throttle, b(7)); o.brake = Math.max(o.brake, b(6)); o.hand = Math.max(o.hand, b(0)); this.look.x += ax(2) * dt * 2.4; this.look.y += ax(3) * dt * 1.6;
      const M = { 1: 'use', 2: 'down', 3: 'camera', 5: 'up', 4: 'down', 9: 'engine', 8: 'reset' }; for (const i in M) { const on = b(i) > 0.5; if (on && !this.pad0[i] && this.enabled) this.act(M[i]); this.pad0[i] = on; } if (b(10) > 0.5) o.run = 1;
    }
    o.steer = clamp(o.steer, -1, 1); this.rim.setAttribute('transform', `rotate(${-o.steer * 110})`);
    if (!this.enabled) Object.assign(o, { throttle: 0, brake: 0, hand: 0, steer: 0, mx: 0, my: 0 });
    return o;
  }
  takeLook() { const l = { ...this.look }; this.look.x = this.look.y = 0; return l; }
}
