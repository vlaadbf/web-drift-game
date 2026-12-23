// Legătura dintre doi jucători, fără server propriu. Se găsesc printr-un broker MQTT public, apoi telefoanele vorbesc direct (WebRTC).
// Dacă rețeaua nu lasă legătura directă, poziția merge mai rar, tot prin broker. Mesajele de pe broker sunt criptate cu secretul din link.
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const enc = new TextEncoder(), dec = new TextDecoder(), ALIVE = 7000;
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const newSecret = () => hex(10);

/** Client MQTT 3.1.1 minimal, peste WebSocket: un singur subiect, fără confirmări. Se reconectează singur. */
class Mqtt {
  constructor(url, topic, onData) { this.url = url; this.topic = enc.encode(topic); this.onData = onData; this.ready = false; this.tries = 0; this.open(); }
  open() {
    clearTimeout(this.retry); this.buf = new Uint8Array(0); let ws; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { this.again(); return; } ws.binaryType = 'arraybuffer';
    const guard = setTimeout(() => ws.close(), 9000);
    ws.onopen = () => { const id = enc.encode('drift' + hex(8)); this.packet(0x10, [0, 4, 77, 81, 84, 84, 4, 2, 0, 40, 0, id.length, ...id]); };
    ws.onmessage = (e) => { if (ws === this.ws) this.read(new Uint8Array(e.data), guard); };
    ws.onclose = () => { clearTimeout(guard); if (ws !== this.ws) return; this.ready = false; clearInterval(this.ping); this.again(); };
  }
  again() { if (!this.closed) this.retry = setTimeout(() => this.open(), Math.min(20000, 800 * 2 ** this.tries++) * (0.7 + Math.random() * 0.6)); }
  packet(type, body) {
    if (this.ws.readyState !== 1) return; const len = []; let n = body.length; do { len.push(n % 128 + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n);
    const p = new Uint8Array(1 + len.length + body.length); p[0] = type; p.set(len, 1); p.set(body, 1 + len.length); this.ws.send(p);
  }
  read(chunk, guard) {
    const b = new Uint8Array(this.buf.length + chunk.length); b.set(this.buf); b.set(chunk, this.buf.length); let o = 0;
    while (o + 2 <= b.length) {
      let n = 0, k = 0, c = 128; while (c & 128 && k < 4 && o + 1 + k < b.length) { c = b[o + 1 + k]; n += (c & 127) * 128 ** k++; } const at = o + 1 + k; if (c & 128 || at + n > b.length) break;
      const type = b[o] >> 4;
      if (type === 2) { if (b[at + 1]) { this.ws.close(); return; } const T = this.topic; this.packet(0x82, [0, 1, T.length >> 8, T.length & 255, ...T, 0]); }
      else if (type === 9) { clearTimeout(guard); this.ready = true; this.tries = 0; clearInterval(this.ping); this.ping = setInterval(() => this.packet(0xc0, []), 25000); }
      else if (type === 3) this.onData(b.slice(at + 2 + (b[at] << 8 | b[at + 1]), at + n), this);
      o = at + n;
    }
    this.buf = b.slice(o);
  }
  publish(data) { const T = this.topic, p = new Uint8Array(2 + T.length + data.length); p[0] = T.length >> 8; p[1] = T.length & 255; p.set(T, 2); p.set(data, 2 + T.length); this.packet(0x30, p); }
  close() { this.closed = true; clearTimeout(this.retry); clearInterval(this.ping); this.ws?.close(); }
}

/** O cameră de doi. `hello()` dă datele trimise periodic (hartă, culoare); `on` primește: hello, state, up, down, full. */
export class Room {
  constructor(secret, id, hello, on, brokers = BROKERS) {
    Object.assign(this, { id, hello, on, peer: null, seen: -1e9, boot: hex(4), n: Date.now() * 1000, top: 0, dup: new Set(), links: [], via: null, tries: 0, full: false }); this.start(secret, brokers);
  }
  async start(secret, brokers) {
    const h = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s + secret)));
    this.key = await crypto.subtle.importKey('raw', await h('cheie:'), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const topic = 'web-drift/' + [...(await h('camera:')).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join(''); if (this.closed) return;
    this.links = brokers.map((u) => new Mqtt(u, topic, (d, l) => this.fromBroker(d, l))); this.beat = setInterval(() => this.tick(), 500);
    this.wake = () => { if (!document.hidden) for (const l of this.links) if (l.ws?.readyState > 1) { l.tries = 0; l.open(); } }; document.addEventListener('visibilitychange', this.wake); addEventListener('online', this.wake);
  }
  get alive() { return !!this.peer && performance.now() - this.seen < ALIVE; }
  get direct() { return this.dc?.readyState === 'open'; }
  get online() { return this.links.some((l) => l.ready); }

  tick() {
    // dacă telefonul meu a stat (aplicație în fundal), nu celălalt a dispărut: îi mai dau timp să se audă
    const now = performance.now(); if (now - (this.last ?? now) > 2000) this.seen = Math.max(this.seen, now - ALIVE + 3000); this.last = now; if (this.peer && !this.alive) this.lose();
    if (now - (this.said ?? -1e9) > (this.alive ? 3000 : 1400)) { this.greet(); }
    // unul singur cheamă, ca să nu se încrucișeze: cel cu numele mai mic
    if (this.alive && this.heard && !this.direct && this.id < this.peer && now > (this.callAt || 0) && this.tries < 6) { this.callAt = now + 10000 + 3000 * this.tries++; this.call(); }
  }
  greet() { this.said = performance.now(); return this.send('hello', { b: this.boot, p: this.peerBoot, q: this.peer, ...this.hello() }); }
  lose() { this.peer = null; this.peerBoot = null; this.heard = false; this.tries = 0; this.callAt = 0; this.hang(); this.on('down'); }

  /* ---------- brokerul ---------- */
  async send(k, m = {}) {
    const msg = { ...m, k, f: this.id, n: this.n++ }; if (this.direct && k !== 'sdp' && k !== 'ice') { try { this.dc.send(JSON.stringify(msg)); if (k !== 'hello') return; } catch { /* merge prin broker */ } }
    if (!this.key || !this.online) return; const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, enc.encode(JSON.stringify(msg)))), out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    const up = this.links.filter((l) => l.ready), one = k === 'state' && (up.includes(this.via) ? this.via : up[0]); for (const l of one ? [one] : up) l.publish(out);
  }
  async fromBroker(d, link) {
    let m; try { m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, this.key, d.slice(12)))); } catch { return; }
    if (m.f === this.id) return; if (m.f === this.peer) this.via = link; this.receive(m);
  }
  receive(m) {
    if (this.closed || this.dup.has(m.n)) return; this.dup.add(m.n); if (this.dup.size > 400) this.dup.delete(this.dup.values().next().value); // același mesaj vine pe ambele brokere
    if (this.alive && m.f !== this.peer) return;
    if (!this.alive) {
      if (m.k !== 'hello') return; if (m.q && m.q !== this.id) { if (!this.full) { this.full = true; this.on('full'); } return; } // joacă deja cu altcineva
      if (this.peer) this.lose(); this.peer = m.f; this.peerBoot = m.b; this.full = false; this.said = -1e9; this.top = 0; this.seen = performance.now(); this.on('up');
    }
    if (m.k === 'bye') { this.lose(); return; }
    this.seen = performance.now();
    if (m.k === 'hello') { if (m.b !== this.peerBoot) { this.peerBoot = m.b; this.heard = false; this.hang(); this.tries = 0; this.callAt = 0; this.said = -1e9; } if (m.p === this.boot && !this.heard) { this.heard = true; this.callAt = 0; } this.on('hello', m); }
    else if (m.k === 'state') { if (m.n > this.top) { this.top = m.n; this.on('state', m.s); } }
    else if (m.k === 'sdp' || m.k === 'ice') this.signal(m).catch(() => {});
  }

  /* ---------- legătura directă ---------- */
  hang() { const p = this.pc; this.pc = this.dc = null; p?.close(); }
  connect(a) {
    this.hang(); if (!window.RTCPeerConnection) return null; const pc = this.pc = new RTCPeerConnection({ iceServers: ICE }); this.attempt = a; this.early = [];
    pc.onicecandidate = (e) => { if (e.candidate && pc === this.pc) this.send('ice', { a, c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc === this.pc && /failed|closed/.test(pc.connectionState)) this.hang(); };
    pc.ondatachannel = (e) => this.channel(e.channel, pc); return pc;
  }
  channel(dc, pc) {
    dc.onopen = () => { if (pc === this.pc) { this.dc = dc; this.tries = 0; } }; dc.onclose = () => { if (pc === this.pc) this.hang(); };
    dc.onmessage = (e) => { try { this.receive(JSON.parse(e.data)); } catch { /* mesaj stricat */ } };
  }
  async call() {
    const pc = this.connect(hex(4)); if (!pc) return; const a = this.attempt; this.channel(pc.createDataChannel('joc', { ordered: false, maxRetransmits: 0 }), pc);
    await pc.setLocalDescription(await pc.createOffer()); this.send('sdp', { a, d: pc.localDescription.toJSON() });
  }
  async signal(m) {
    if (m.k === 'ice') { if (m.a !== this.attempt || !this.pc) { (this.stray ||= []).push(m); if (this.stray.length > 40) this.stray.shift(); return; } if (this.pc.remoteDescription) await this.pc.addIceCandidate(m.c); else this.early.push(m.c); return; }
    let pc = this.pc; if (m.d.type === 'offer') { pc = this.connect(m.a); if (!pc) return; for (const s of this.stray || []) if (s.a === m.a) this.early.push(s.c); this.stray = []; } else if (m.a !== this.attempt || !pc) return;
    await pc.setRemoteDescription(m.d); if (m.d.type === 'offer') { await pc.setLocalDescription(await pc.createAnswer()); this.send('sdp', { a: m.a, d: pc.localDescription.toJSON() }); }
    for (const c of this.early.splice(0)) await pc.addIceCandidate(c).catch(() => {});
  }
  close() { this.send('bye').finally(() => { this.closed = true; this.hang(); for (const l of this.links) l.close(); }); clearInterval(this.beat); document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake); }
}
