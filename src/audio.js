// Motorul: înregistrări reale (pornire, ralanti și șase turații), derulate după turometru. Restul sunetelor sunt sintetizate,
// ca și motorul de rezervă folosit până se încarcă înregistrarea.

// assets/sound/motor.mp3: un impuls de reper la 0,1 s, apoi bucle cu turație constantă [turație, început, durată] și pornirea.
const REC = { url: 'assets/sound/motor.mp3', mark: 0.1, start: [13.14556, 3.2], loops: [[940, 0.42, 2.8085], [1756, 3.51385, 1.36701], [2644, 5.16621, 1.28583], [3568, 6.73739, 1.28909], [4600, 8.31184, 1.34796], [5768, 9.94515, 1.3176], [6703, 11.5481, 1.43211]] };

export class Sound {
  constructor(own = true) { this.ctx = null; this.muted = false; this.rec = null; this.lit = -9; this.file = own ? fetch(REC.url).then((r) => r.ok ? r.arrayBuffer() : null).catch(() => null) : null; }

  /** Trebuie chemat dintr-o atingere sau tastă (regula browserelor). */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* opțional */ }
    this.build(new AC({ latencyHint: 'interactive' })); this.ctx.resume();
  }

  /** A doua mașină cântă în același context și cu aceleași bucle, deja calculate. */
  share(from) { const synth = from.synth; this.ready = from.ready; this.dry = true; this.engineLoop = (r) => synth[r]; this.crunchLoop = () => from.crunch.s.buffer; this.noise = () => from.white; this.build(from.ctx); }

  build(c) {
    this.ctx = c;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.85; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; this.master.connect(comp).connect(c.destination);
    this.cabin = c.createBiquadFilter(); this.cabin.type = 'lowpass'; this.cabin.frequency.value = 18000; this.cabin.connect(this.master);
    this.engLP = c.createBiquadFilter(); this.engLP.type = 'lowpass'; this.engLP.frequency.value = 1200; this.engLP.Q.value = 0.6;
    this.engG = c.createGain(); this.engG.gain.value = 0; this.engLP.connect(this.engG).connect(this.cabin);
    this.layers = [850, 1700, 2700, 3900, 5200, 6700].map((r) => { const s = c.createBufferSource(); s.buffer = (this.synth ||= {})[r] = this.engineLoop(r); s.loop = true; const g = c.createGain(); g.gain.value = 0; s.connect(g).connect(this.engLP); s.start(); return { r, s, g }; });
    this.white = this.noise(2); this.loadEngine();
    // spațiul: habitaclul mic și înfundat sau ecoul pădurii
    const room = (sec, k, lp) => { if (this.dry) return c.createGain(); /* ecoul costă mult: rămâne doar la mașina mea */ const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { y += (Math.random() * 2 - 1 - y) * lp; d[i] = y * Math.exp(-i / n * k); } } const v = c.createConvolver(), g = c.createGain(); v.buffer = b; g.gain.value = 0; this.cabin.connect(v).connect(g).connect(this.master); return g; };
    this.roomG = room(0.11, 5, 0.35); this.echoG = room(1.7, 6, 0.12);
    const loop = (type, f, q, dest = this.cabin) => { const s = c.createBufferSource(); s.buffer = this.white; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(dest); s.start(0, Math.random()); return { b, g, s }; };
    this.squeal = loop('bandpass', 950, 14); this.squeal2 = loop('bandpass', 1480, 18); this.scrub = loop('bandpass', 380, 0.8); this.wind = loop('lowpass', 500, 0.3); this.road = loop('lowpass', 160, 0.5); this.dirt = loop('bandpass', 260, 0.6);
    this.crunch = loop('bandpass', 700, 0.5); this.crunch.s.stop(); { const s = c.createBufferSource(); s.buffer = this.crunchLoop(); s.loop = true; s.connect(this.crunch.b); s.start(); this.crunch.s = s; }
    this.turbo = loop('bandpass', 5000, 22); // turbinele: un șuierat subțire care urcă odată cu presiunea
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 60; this.diffG = c.createGain(); this.diffG.gain.value = 0; const df = c.createBiquadFilter(); df.type = 'bandpass'; df.frequency.value = 700; df.Q.value = 2; o.connect(df).connect(this.diffG).connect(this.cabin); o.start(); this.whine = o;
  }

  /** Înlocuiește motorul sintetizat cu cel înregistrat. */
  async loadEngine() {
    const c = this.ctx, rec = await (this.ready ||= this.decode()); if (!rec) return; const { b, off } = rec, old = this.layers, t = c.currentTime + 0.05;
    this.layers = REC.loops.map(([r, a, n]) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = a + off; s.loopEnd = a + off + n; g.gain.value = 0; s.connect(g).connect(this.engLP); s.start(t, a + off); return { r, s, g }; });
    this.rec = rec; for (const l of old) { l.g.gain.setTargetAtTime(0, t, 0.05); l.s.stop(t + 0.4); }
  }
  async decode() {
    const data = await this.file; if (!data) return null; let b; try { b = await this.ctx.decodeAudioData(data); } catch { return null; }
    // unele browsere adaugă câteva milisecunde la decodare: reperul arată exact cât
    const d = b.getChannelData(0), end = Math.min(d.length, Math.floor(b.sampleRate * 0.25)); let m = 0; for (let i = 1; i < end; i++) if (Math.abs(d[i]) > Math.abs(d[m])) m = i;
    return { b, off: m / b.sampleRate - REC.mark };
  }

  noise(sec) { const c = this.ctx, b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }

  /** Zăpadă strivită: mii de grăunțe scurte, inegale. */
  crunchLoop() {
    const sr = this.ctx.sampleRate, n = sr * 2, b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    for (let k = 0; k < 900; k++) { const at = Math.floor(Math.random() * n), L = Math.floor(sr * (0.002 + Math.random() * 0.011)), a = Math.random() ** 3 * 1.6 + 0.08; for (let i = 0; i < L; i++) d[(at + i) % n] += (Math.random() * 2 - 1) * a * Math.exp(-i / L * 4); }
    return b;
  }

  /** Buclă de motor la o turație: șase aprinderi pe ciclu, fiecare excită rezonanțele evacuării. */
  engineLoop(rpm) {
    const sr = this.ctx.sampleRate, cyc = Math.round(sr * 120 / rpm), reps = Math.max(4, Math.round(sr * 0.9 / cyc)), n = cyc * reps, x = new Float32Array(n);
    const cylAmp = [1, 0.86, 0.95, 0.9, 1.04, 0.83], hi = rpm / 6700;
    for (let r = 0; r < reps; r++) for (let k = 0; k < 6; k++) {
      const at = Math.floor((r + k / 6) * cyc + (Math.random() - 0.5) * cyc * 0.004), A = cylAmp[k] * (0.92 + Math.random() * 0.16), L = Math.floor(sr * 0.012);
      for (let i = 0; i < L; i++) { const t = i / L; x[(at + i + n) % n] += A * (Math.exp(-t * 7) * Math.sin(Math.PI * Math.min(1, t * 9)) + (Math.random() * 2 - 1) * Math.exp(-t * 9) * (0.12 + hi * 0.16)); }
    }
    // rezonatoare fixe (galerie, toba, caroserie), trecute de două ori ca bucla să se închidă
    const out = new Float32Array(n), bank = [[72, 6, 1.0], [148, 7, 0.85], [265, 8, 0.6], [430, 7, 0.5 + hi * 0.25], [780, 6, 0.28 + hi * 0.35], [1450, 5, 0.12 + hi * 0.3], [2600, 4, 0.05 + hi * 0.18]];
    for (const [f, q, g] of bank) {
      const w = 2 * Math.PI * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) { const y = b0 * (x[i] - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; if (p) out[i] += y * g * 3; }
    }
    let m = 0; for (let i = 0; i < n; i++) { out[i] = Math.tanh((out[i] + x[i] * 0.08) * 2.6); m += out[i] * out[i]; } m = 0.26 / Math.sqrt(m / n);
    const b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = out[i] * m; return b;
  }

  update(p, { inside, dist, slip, dirt, kerb, snow, other = false }) {
    if (!this.ctx) return; const t = this.ctx.currentTime, set = (a, v, k = 0.04) => a.setTargetAtTime(v, t, k), rpm = Math.max(300, p.rpm), run = p.engine === 'run';
    const L = this.layers, tone = rpm * (p.tone || 1); let i = 0; while (i < L.length - 2 && tone > L[i + 1].r) i++; const f = Math.min(1, Math.max(0, (tone - L[i].r) / (L[i + 1].r - L[i].r)));
    L.forEach((l, j) => { const w = j === i ? Math.cos(f * 1.5708) : j === i + 1 ? Math.sin(f * 1.5708) : 0; set(l.g.gain, w, 0.03); set(l.s.playbackRate, Math.min(this.rec ? 8 : 2.4, tone / l.r), 0.02); });
    const att = 1 / (1 + (dist / 9) ** 1.5), ld = p.load;
    // după pornire, ralantiul din înregistrarea pornirii trece treptat în bucla de mers
    if (this.first) { if (run && this.lit < 0) this.lit = t; if (p.engine === 'off') { this.first.g.gain.setTargetAtTime(0, t, 0.06); this.first.s.stop(t + 0.5); this.first = null; } }
    const born = this.rec && this.lit >= 0 ? Math.max(Math.min(1, Math.max(0, (t - this.lit - 0.5) / 1.4)), Math.min(1, ld * 1.5), Math.min(1, Math.max(0, (rpm - 1500) / 1500))) : 1;
    set(this.engG.gain, run ? born * (0.32 + 0.5 * ld + 0.22 * rpm / 6700) * att * (inside ? 0.85 : 1) : 0, 0.03); set(this.engLP.frequency, (this.rec ? 900 + ld * 8000 + rpm * 0.8 : 420 + ld * 3300 + rpm * 0.45) * (inside ? 0.62 : 1), 0.03);
    set(this.cabin.frequency, inside ? 3600 : 18000, 0.08);
    const v = p.speed, sl = Math.min(1, slip), sq = snow ? 0 : sl;
    // pe zăpadă cauciucul nu scârțâie: scrâșnește și foșnește
    set(this.crunch.g.gain, snow ? (Math.min(0.55, v * 0.05) + sl * 0.5) * (other ? att : 0.35 + 0.65 * att) : 0); set(this.crunch.s.playbackRate, 0.55 + Math.min(1.3, v * 0.055 + sl * 0.3)); set(this.crunch.b.frequency, 650 + v * 22 + sl * 500);
    set(this.roomG.gain, inside ? 0.5 : 0, 0.1); set(this.echoG.gain, inside ? 0 : 0.22, 0.1);
    set(this.squeal.g.gain, sq * 0.62 * att); set(this.squeal.b.frequency, 830 + v * 9 + Math.sin(t * 23) * 25); set(this.squeal2.g.gain, sq * sq * 0.34 * att); set(this.squeal2.b.frequency, 1320 + v * 13 + Math.sin(t * 17) * 40); set(this.scrub.g.gain, (snow ? sl * 0.4 + Math.min(0.1, v * 0.008) : sq * 0.3) * att);
    set(this.wind.g.gain, other ? 0 : Math.min(0.32, v * v * 0.00028) * (inside ? 0.7 : 1)); set(this.road.g.gain, Math.min(0.5, v * 0.018) * att); set(this.dirt.g.gain, (dirt * Math.min(1, v / 8) * 0.55 + kerb * 0.5 * Math.min(1, v / 6)) * att);
    const bo = run ? p.boost || 0 : 0; set(this.turbo.g.gain, bo * bo * (inside ? 0.5 : 0.34) * att, 0.05); set(this.turbo.b.frequency, 2600 + bo * 3600 + rpm * 0.18, 0.05); if (p.bov > 0) { this.blowoff(p.bov * att); p.bov = 0; }
    set(this.whine.frequency, Math.min(1800, Math.abs(p.wr) * 9)); set(this.diffG.gain, inside && !other ? Math.min(0.018, Math.abs(p.wr) * 0.0002) : 0);
  }

  burst({ f = 200, q = 1, type = 'lowpass', dur = 0.15, gain = 0.5, when = 0, sweep = 1 }) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + when, s = c.createBufferSource(); s.buffer = this.white; const b = c.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f * sweep), t + dur); b.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(b).connect(g).connect(this.cabin); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  thump(f, dur, gain, when = 0) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime + when, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + dur); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g).connect(this.cabin); o.start(t); o.stop(t + dur); }
  doorOpen() { this.burst({ f: 2600, type: 'bandpass', q: 3, dur: 0.05, gain: 0.7 }); this.burst({ f: 900, type: 'bandpass', q: 2, dur: 0.08, gain: 0.6, when: 0.05 }); }
  doorClose() { this.thump(115, 0.22, 0.9); this.burst({ f: 700, dur: 0.13, gain: 0.9 }); this.burst({ f: 2200, type: 'bandpass', q: 3, dur: 0.05, gain: 0.5, when: 0.03 }); }
  key() { this.burst({ f: 3800, type: 'bandpass', q: 5, dur: 0.03, gain: 0.5 }); this.burst({ f: 3000, type: 'bandpass', q: 5, dur: 0.03, gain: 0.5, when: 0.09 }); }
  starter(dur) {
    if (!this.ctx) return;
    if (this.rec) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.rec.b; g.gain.value = 1; s.connect(g).connect(this.cabin); s.start(0, REC.start[0] + this.rec.off, REC.start[1]); this.first = { s, g }; this.lit = -9; s.onended = () => { if (this.first && this.first.s === s) this.first = null; }; return; }
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(190, t); o.frequency.linearRampToValueAtTime(265, t + 0.25); o2.frequency.value = 88; l.frequency.value = 5.6; lg.gain.value = 0.13; l.connect(lg).connect(g.gain); f.type = 'bandpass'; f.frequency.value = 850; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.24, t); g.gain.setValueAtTime(0.24, t + dur - 0.03); g.gain.linearRampToValueAtTime(0, t + dur); lg.gain.setValueAtTime(0.13, t + dur - 0.03); lg.gain.linearRampToValueAtTime(0, t + dur); o.connect(f); o2.connect(f); f.connect(g).connect(this.cabin); for (const q of [o, o2, l]) { q.start(t); q.stop(t + dur); }
    for (let i = 0; i < dur * 5.6; i++) this.thump(70, 0.13, 0.4, i / 5.6);
  }
  fire() { if (this.first) return; this.burst({ f: 420, dur: 0.4, gain: 0.8, sweep: 0.5 }); this.thump(90, 0.3, 0.6); }
  pop() { this.burst({ f: 1500, dur: 0.07, gain: 0.8, sweep: 0.3 }); this.thump(130, 0.06, 0.6); }
  shift() { this.burst({ f: 1500, type: 'bandpass', q: 2, dur: 0.05, gain: 0.3 }); this.thump(150, 0.05, 0.25); }
  /** Supapa turbinelor: „pșșt” când ridici piciorul de pe accelerație. */
  blowoff(g) { if (this.ctx.currentTime - (this.bovT || -1) < 0.35) return; this.bovT = this.ctx.currentTime; this.burst({ f: 3400, type: 'bandpass', q: 0.9, dur: 0.32, gain: 0.5 * g, sweep: 0.45 }); this.burst({ f: 6200, type: 'bandpass', q: 2, dur: 0.16, gain: 0.3 * g, sweep: 0.6 }); }
  wiper(back) { this.burst({ f: back ? 900 : 1250, type: 'bandpass', q: 1.2, dur: 0.6, gain: 0.07, sweep: back ? 1.5 : 0.7 }); this.thump(75, 0.09, 0.12, 0.58); }
  creak(g) { this.burst({ f: 420 + Math.random() * 900, type: 'bandpass', q: 9, dur: 0.05, gain: g }); }
  crash(v) { const g = Math.min(1.4, 0.25 + v * 0.12); this.thump(85, 0.3, g); this.burst({ f: 1900, dur: 0.35, gain: g, sweep: 0.2 }); this.burst({ f: 4200, type: 'bandpass', q: 1, dur: 0.25, gain: g * 0.4, when: 0.03 }); }
  step(run, snow) { if (snow) { for (let i = 0; i < 5; i++) this.burst({ f: 900 + Math.random() * 1500, type: 'bandpass', q: 1.5, dur: 0.05, gain: (run ? 0.34 : 0.2) * (0.5 + Math.random() * 0.5), when: i * 0.022 + Math.random() * 0.01 }); return; } this.burst({ f: 650 + Math.random() * 250, dur: 0.07, gain: run ? 0.3 : 0.17, sweep: 0.4 }); }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.03); }
}
