import { SOUNDS } from './sounds.js?v=1';

export const clean = () => ({ tune: false, key: 9, scale: 'minor', speed: 30, strength: 1, shift: 0, fx: 'none', amt: 0.6 });
export const FX = [
  ['none', 'None', ''], ['robot', 'Robot', 'Metal'], ['monster', 'Monster', 'How deep'], ['chipmunk', 'Chipmunk', 'How high'],
  ['choir', 'Choir', 'Extra singers'], ['wobble', 'Wobble', 'How deep'], ['chop', 'Chopper', 'How hard'], ['radio', 'Old radio', 'Crackle'],
  ['echo', 'Echo', 'How long'], ['space', 'Big hall', 'How big'], ['reverse', 'Backwards', ''],
];
const SHIFTERS = ['robot', 'monster', 'chipmunk', 'choir'];
const needsTuner = v => v.tune || !!v.shift || SHIFTERS.includes(v.fx);
export const isClean = v => !needsTuner(v) && v.fx === 'none';

const curve = d => { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * d) / Math.tanh(d); } return c; };
let irs = {};
function impulse(ctx, sec) {
  const id = sec.toFixed(1) + ctx.sampleRate;
  if (!irs[id]) { const n = Math.round(ctx.sampleRate * sec), b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: ctx.sampleRate });
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (Math.random() * 2 - 1 - l) * (0.75 - 0.6 * t); d[i] = l * Math.pow(1 - t, 3); } }
    irs[id] = b; }
  return irs[id];
}

let modUrl;
async function addModule(ctx) {
  modUrl ||= URL.createObjectURL(new Blob([await (await fetch(new URL('./worklet.js?v=1', import.meta.url))).text()], { type: 'text/javascript' }));
  await ctx.audioWorklet.addModule(modUrl);
}

// The chain from raw microphone sound to finished voice. The same chain runs live and when a loop is prepared.
export function voiceChain(ctx, v, bpm, phase = 0, tell = false) {
  const input = ctx.createGain(), out = ctx.createGain(), nodes = [], osc = [], a = v.amt;
  const G = g => { const n = ctx.createGain(); n.gain.value = g; return n; };
  const F = (type, f, q = 0.7, g = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = g; return n; };
  const O = (type, f) => { const n = ctx.createOscillator(); n.type = type; n.frequency.value = f; n.start(phase); osc.push(n); return n; };
  const S = d => { const n = ctx.createWaveShaper(); n.curve = curve(d); return n; };
  const T = extra => { const n = new AudioWorkletNode(ctx, 'tuner', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit',
    processorOptions: { on: v.tune, key: v.key, scale: v.scale, speed: v.speed, strength: v.strength, shift: v.shift, tell, ...extra } }); nodes.push(n); return n; };
  let x = input;
  const to = n => { x.connect(n); x = n; };
  if (needsTuner(v)) {
    const e = v.fx === 'monster' ? { shift: v.shift - Math.round(3 + a * 9) } : v.fx === 'chipmunk' ? { shift: v.shift + Math.round(3 + a * 9) } : v.fx === 'robot' ? { lock: true } : {};
    to(T(e));
  }
  const beat = 60 / bpm;
  if (v.fx === 'robot') { const m = G(1 - a * 0.5), o = O('sine', 55), d = G(a * 0.5); o.connect(d).connect(m.gain); to(m); const c = ctx.createDelay(0.1), fb = G(0.35 + a * 0.3), s = G(0.8); c.delayTime.value = 0.0072; x.connect(c); c.connect(fb).connect(c); x.connect(s); c.connect(s); x = s; }
  if (v.fx === 'monster') { to(F('lowshelf', 180, 0.7, 7)); to(S(1.5 + a * 2)); to(G(0.45)); }
  if (v.fx === 'choir') { const s = G(0.8); x.connect(s); [[2, -0.6, 0.9], [4, 0.6, 0.8], [-3, 0.1, 0.6]].forEach(([h, p, g], i) => { const t = T({ harmony: h, tell: false }), d = ctx.createDelay(0.1), pan = ctx.createStereoPanner(); d.delayTime.value = 0.008 + i * 0.007; pan.pan.value = p; input.connect(t).connect(d).connect(G(g * (0.3 + a))).connect(pan); pan.connect(s); }); x = s; }
  if (v.fx === 'wobble') { to(S(2.5)); const f = F('lowpass', 900, 5), o = O('sine', 1 / beat * 2), d = G(2600 * (0.35 + a * 0.65)); o.connect(d).connect(f.detune); to(f); to(G(0.55)); }
  if (v.fx === 'chop') { const g = G(1 - a / 2), o = O('sine', 1 / beat * 2), sh = S(12), d = G(a / 2); o.connect(sh).connect(d).connect(g.gain); to(g); }
  if (v.fx === 'radio') { to(F('highpass', 520, 0.9)); to(F('lowpass', 2700, 1.2)); to(S(1.5 + a * 14)); to(G(0.6 - a * 0.3)); }
  x.connect(out);
  if (v.fx === 'echo') { const d = ctx.createDelay(2), fb = G(0.2 + a * 0.5), lp = F('lowpass', 3200); d.delayTime.value = Math.min(1.9, beat * 0.75); x.connect(d); d.connect(lp).connect(fb).connect(d); lp.connect(G(0.75)).connect(out); }
  if (v.fx === 'space') { const c = ctx.createConvolver(); c.buffer = impulse(ctx, 0.8 + a * 2.4); x.connect(c).connect(G(0.35 + a * 0.5)).connect(out); }
  return { input, out, nodes, kill() { nodes.forEach(n => { n.port.postMessage('end'); n.disconnect(); }); osc.forEach(o => o.stop()); out.disconnect(); } };
}

// Put each sound on its nearest sixteenth note.
export function tighten(x, onsets, step) {
  const o = new Float32Array(x.length), pre = 240, f = 160, N = x.length;
  const s = onsets.filter(v => v > -pre && v < N - 200).sort((a, b) => a - b);
  if (!s.length) return x;
  for (let i = 0; i < s.length; i++) {
    const a = Math.max(0, s[i] - pre), b = i + 1 < s.length ? s[i + 1] - pre : N, at = Math.round(s[i] / step) * step - (s[i] - a);
    for (let j = a; j < b; j++) o[(((at + j - a) % N) + N) % N] += x[j] * Math.min(1, (j - a) / f, (b - j) / f);
  }
  return o;
}

export function wav(buf) {
  const n = buf.length, c = buf.numberOfChannels, d = new DataView(new ArrayBuffer(44 + n * c * 2)), s = (o, t) => [...t].forEach((q, i) => d.setUint8(o + i, q.charCodeAt(0)));
  s(0, 'RIFF'); d.setUint32(4, 36 + n * c * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, c, true);
  d.setUint32(24, buf.sampleRate, true); d.setUint32(28, buf.sampleRate * c * 2, true); d.setUint16(32, c * 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * c * 2, true);
  const ch = Array.from({ length: c }, (_, i) => buf.getChannelData(i));
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < c; k++, o += 2) d.setInt16(o, Math.max(-1, Math.min(1, ch[k][i])) * 32767, true);
  return new Blob([d], { type: 'audio/wav' });
}

// ---- Sorting a mouth sound into boots (b), and (t) or cats (k) ----
export function features(p, sr) {
  const N = 2048, re = Float32Array.from(p), im = new Float32Array(N);
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
  for (let L = 2; L <= N; L <<= 1) for (let k = 0, h = L >> 1; k < h; k++) { const c = Math.cos(-2 * Math.PI * k / L), s = Math.sin(-2 * Math.PI * k / L); for (let i = k; i < N; i += L) { const a = re[i + h] * c - im[i + h] * s, b = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - a; im[i + h] = im[i] - b; re[i] += a; im[i] += b; } }
  let all = 1e-12, low = 0, high = 0, cen = 0;
  for (let i = 1; i < N / 2; i++) { const f = i * sr / N; if (f < 40) continue; const e = re[i] * re[i] + im[i] * im[i]; all += e; cen += e * Math.log2(f); if (f < 350) low += e; if (f > 5000) high += e; }
  return [cen / all, 3 * Math.sqrt(low / all), 3 * Math.sqrt(high / all)];
}
export const TEACH0 = { b: [7.6, 2.6, 0.3], t: [12.8, 0.2, 2.7], k: [11.2, 1, 1.2] };
export function sortHit(f, teach) {
  let best = 'k', bd = 1e9;
  for (const k of 'btk') { const c = teach[k] || TEACH0[k], d = Math.hypot(...f.map((v, i) => v - c[i])); if (d < bd) { bd = d; best = k; } }
  return best;
}

const MARGIN = 0.25, POST = 0.3;
export class Engine extends EventTarget {
  constructor() {
    super(); this.bpm = 90; this.tracks = []; this.playing = false; this.counting = false; this.rec = null; this.click = true; this.guide = null; this.guideOn = true; this.live = clean();
    this.phones = true; this.hear = true; this.hist = []; this.hits = []; this.bufs = {}; this.teach = {}; this.snap = false; this.level = 0; this.id = 1;
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  async start() {
    if (this.ready) { if (this.ctx.state !== 'running') this.ctx.resume(); return this.ready; }
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.ctx.resume();
    return this.ready = (async () => {
      const c = this.ctx; this.sr = c.sampleRate;
      await addModule(c);
      this.master = c.createGain(); this.loopBus = c.createGain(); this.loopBus.connect(this.master); this.lim = c.createDynamicsCompressor();
      Object.assign(this.lim.threshold, { value: -8 }); this.lim.ratio.value = 12; this.lim.attack.value = 0.003; this.lim.release.value = 0.12;
      this.end = c.createGain(); this.end.gain.value = 0.68; this.master.connect(this.lim).connect(this.end).connect(c.destination);
      this.mon = c.createGain(); this.mon.gain.value = 0; this.mon.connect(this.master);
      for (const k in SOUNDS) this.bufs[k] = this.toBuf(SOUNDS[k].make(this.sr));
      setInterval(() => this.tick(), 25);
    })();
  }
  toBuf(x) { const b = this.ctx.createBuffer(1, x.length, this.sr); b.copyToChannel(x, 0); return b; }
  get barN() { return Math.round(240 / this.bpm * this.sr / 16) * 16; }
  get bar() { return this.barN / this.sr; }
  get outLat() { return Math.min(0.4, (this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0)); }
  get lat() { return this.outLat + Math.min(0.1, this.inLat || 0.012); }
  // Song position in bars as the listener hears it now; negative during the count-in.
  get pos() { return this.playing ? (this.ctx.currentTime - this.outLat - this.T0) / this.bar : 0; }

  // ---- Microphone ----
  async mic(phones) {
    await this.start(); this.phones = phones;
    this.stream?.getTracks().forEach(t => t.stop()); this.src?.disconnect(); this.ear?.port.postMessage('end');
    this.stream = null;
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !phones, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    this.stream = st; this.inLat = st.getAudioTracks()[0].getSettings().latency;
    st.getAudioTracks()[0].onended = () => { this.stream = null; this.emit('mic'); };
    this.src = this.ctx.createMediaStreamSource(st);
    const ear = this.ear = new AudioWorkletNode(this.ctx, 'ear', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit', processorOptions: { ch: 1, hits: true } });
    ear.port.onmessage = e => this.heard(e.data);
    this.src.connect(ear); this.rebuildLive(); this.emit('mic');
  }
  heard(m) {
    if (m.data) {
      const d = m.data[0]; let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
      this.level = p; this.hist.push({ frame: m.frame, d }); if (this.hist.length > 45 * this.sr / 1024) this.hist.shift();
    } else {
      const f = features(m.piece, this.sr), h = { frame: m.hit, f, type: sortHit(f, this.teach), t: m.hit / this.sr };
      this.hits.push(h); if (this.hits.length > 600) this.hits.shift(); this.emit('hit', h);
    }
  }
  slice(from, n) {
    const o = new Float32Array(n);
    for (const { frame, d } of this.hist) { const a = Math.max(from, frame), b = Math.min(from + n, frame + d.length); if (a < b) o.set(d.subarray(a - frame, b - frame), a - from); }
    return o;
  }
  rebuildLive() {
    this.chain?.kill(); this.chain = null; if (!this.stream) return;
    let ph = 0; if (this.playing) { const p = this.bar / 8; ph = this.T0 + Math.ceil((this.ctx.currentTime + 0.01 - this.T0) / p) * p; }
    this.chain = voiceChain(this.ctx, this.live, this.bpm, Math.max(0, ph), true);
    if (this.chain.nodes[0]) this.chain.nodes[0].port.onmessage = e => this.emit('pitch', e.data);
    this.src.connect(this.chain.input); this.chain.out.connect(this.mon); this.setHear();
  }
  setHear() { if (this.mon) this.mon.gain.setTargetAtTime(this.phones && this.hear ? 1 : 0, this.ctx.currentTime, 0.02); }

  // ---- Preparing loops ----
  async render(x, v, len, hits = [], loop = true) {
    const tail = Math.round(this.sr * 2.6), sr = this.sr, off = needsTuner(v) ? Math.round(sr * 0.006) + 16 : 0;
    const c = new OfflineAudioContext(2, len + tail + off, sr);
    if (needsTuner(v)) await addModule(c);
    if (x) {
      if (v.fx === 'reverse') x = Float32Array.from(x).reverse();
      const b = c.createBuffer(1, x.length, sr); b.copyToChannel(x, 0);
      const s = c.createBufferSource(), ch = voiceChain(c, v, this.bpm); s.buffer = b; s.connect(ch.input); ch.out.connect(c.destination); s.start();
    }
    for (const h of hits) { const b = h.data ? this.toBuf(h.data) : this.bufs[h.id]; if (!b) continue; const s = c.createBufferSource(), g = c.createGain(); g.gain.value = h.g ?? 0.8; s.buffer = b; s.connect(g).connect(c.destination); s.start((Math.round(h.t * sr) + off) / sr); }
    const r = await c.startRendering();
    let end = len; if (!loop) { end = len + tail; const d = r.getChannelData(0); while (end > sr * 0.05 && Math.abs(d[end + off - 1]) < 0.0008) end--; }
    const o = this.ctx.createBuffer(2, end, sr);
    for (let k = 0; k < 2; k++) { const s = r.getChannelData(k), d = o.getChannelData(k); for (let i = 0; i < end; i++) d[i] = s[i + off]; if (loop) for (let i = len; i < len + tail; i++) d[i % len] += s[i + off]; }
    return o;
  }
  dry(t) {
    if (!t.raw) return null;
    const n = t.bars * this.barN, m = Math.round(MARGIN * this.sr) + t.nudge, f = Math.round(this.sr * 0.004);
    let x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = (t.raw[i + m] || 0) * Math.min(1, i / f, (n - i) / f);
    if (t.tight) x = tighten(x, t.onsets.map(o => o.at - t.nudge), this.barN / 16);
    return x;
  }
  async prepare(t) {
    const my = t.job = (t.job || 0) + 1, b = await this.render(this.dry(t), t.voice, t.bars * this.barN, t.hits);
    if (t.job !== my) return; t.buf = b; if (this.playing && this.tracks.includes(t)) this.run(t); this.emit('track', t);
  }
  run(t, at = 0) {
    const c = this.ctx, w = Math.max(at, this.T0, c.currentTime + 0.03), g = c.createGain(), s = c.createBufferSource();
    this.stopTrack(t, w); if (!t.buf) return;
    s.buffer = t.buf; s.loop = true; const n = t.bars * this.barN, off = ((Math.round((w - this.T0) * this.sr) % n) + n) % n;
    g.gain.setValueAtTime(0, w); g.gain.linearRampToValueAtTime(1, w + (off < 64 ? 0.001 : 0.008));
    t.out ||= c.createGain(); t.out.connect(this.loopBus); t.out.gain.value = t.mute ? 0 : t.vol;
    s.connect(g).connect(t.out); s.start(w, off / this.sr); t.play = { s, g };
  }
  stopTrack(t, w = this.ctx.currentTime) { if (!t.play) return; const { s, g } = t.play; g.gain.setTargetAtTime(0, w, 0.004); s.stop(w + 0.05); t.play = null; }
  mix(t) { t.out?.gain.setTargetAtTime(t.mute ? 0 : t.vol, this.ctx.currentTime, 0.015); }

  // ---- Playing and recording ----
  play(count = false) {
    if (this.playing) return;
    this.playing = true; this.T0 = Math.ceil((this.ctx.currentTime + 0.12 + (count ? this.bar : 0)) * this.sr) / this.sr; this.next = count ? -16 : 0;
    this.tracks.forEach(t => this.run(t)); this.rebuildLive(); this.emit('state');
  }
  stop() { this.rec = null; if (!this.playing) return; this.playing = false; this.tracks.forEach(t => this.stopTrack(t)); (this.sched || []).forEach(s => { try { s.stop(); } catch {} }); this.sched = []; this.emit('state'); }
  record(bars) {
    if (this.rec) return this.cancel();
    if (this.playing) { const L = bars * this.bar, k = Math.max(0, Math.ceil((this.ctx.currentTime + 0.3 - this.T0) / L)); this.rec = { start: this.T0 + k * L }; }
    else { this.play(true); this.rec = { start: this.T0 }; }
    const v = structuredClone(this.live); Object.assign(this.rec, { bars, hits: [], voice: v }); this.emit('state');
  }
  cancel() { if (this.rec?.track) return; this.rec = null; this.emit('state'); }
  // Copy the last take out of the running microphone history, then line it up with the beat.
  take(r, t) {
    const n = r.bars * this.barN, a = Math.round((r.start + this.lat - MARGIN) * this.sr);
    if (this.stream) {
      t.raw = this.slice(a, n + Math.round((MARGIN + POST) * this.sr));
      const s0 = Math.round((r.start + this.lat) * this.sr);
      t.onsets = this.hits.filter(h => h.frame > s0 - MARGIN * this.sr * 0.5 && h.frame < s0 + n).map(h => ({ at: h.frame - s0, type: h.type }));
      const g = this.barN / 16; let cx = 0, cy = 0; for (const o of t.onsets) { cx += Math.cos(o.at / g * 2 * Math.PI); cy += Math.sin(o.at / g * 2 * Math.PI); }
      t.nudge = t.onsets.length > 2 && Math.hypot(cx, cy) / t.onsets.length > 0.5 ? Math.round(Math.atan2(cy, cx) / 2 / Math.PI * g) : 0;
    }
    t.hits = r.hits;
  }
  async early(r) {
    const t = r.track = this.newTrack({ bars: r.bars, voice: r.voice }); this.take(r, t);
    // Get the loop ready just before the bar ends so it carries straight on.
    const b = await this.render(this.dry(t), t.voice, t.bars * this.barN, t.hits); if (!this.playing) return;
    t.buf = b; this.run(t, r.start + r.bars * this.bar);
  }
  async finish(r) {
    this.rec = null; const t = r.track; this.take(r, t); const quiet = !t.hits.length && (!t.raw || !t.onsets.length && rms(t.raw) < 0.004);
    if (quiet) { this.stopTrack(t); this.emit('state'); this.emit('empty'); return; }
    this.tracks.push(t); this.emit('state'); await this.prepare(t); this.emit('recorded', t);
  }
  newTrack(o) { return { id: this.id++, name: '', bars: 1, raw: null, nudge: 0, onsets: [], hits: [], voice: clean(), tight: false, vol: 0.9, mute: false, ...o }; }
  remove(t) { this.stopTrack(t); this.tracks = this.tracks.filter(x => x !== t); this.emit('state'); }

  tick() {
    if (!this.playing) return;
    const c = this.ctx, now = c.currentTime, st = this.bar / 16, r = this.rec;
    if (now - (this.T0 + this.next * st) > 1) this.next = Math.ceil((now - this.T0) / st);
    while (this.T0 + this.next * st < now + 0.12) {
      const at = this.T0 + this.next * st, n = ((this.next % 16) + 16) % 16, recNow = this.rec && at >= this.rec.start - 0.01, quiet = !this.phones && recNow;
      if (n % 4 === 0 && (this.click || this.next < 0) && !quiet) this.tone(n ? 1100 : 1650, at, this.next < 0 ? 0.5 : 0.22);
      if (this.guide && this.guideOn && this.next >= 0 && !quiet) { const q = this.guide[n], id = { b: 'boots', t: 'hat', k: 'cats' }[q]; if (id) this.hit(id, at, 0.5); }
      this.next++;
    }
    if (r) {
      const end = r.start + r.bars * this.bar;
      if (!r.track && now > end - Math.min(0.4, r.bars * this.bar * 0.3)) this.early(r);
      if (now > end + this.lat + 0.12) this.finish(r);
    }
  }
  tone(f, at, g) { const c = this.ctx, o = c.createOscillator(), e = c.createGain(); o.frequency.value = f; e.gain.setValueAtTime(g, at); e.gain.exponentialRampToValueAtTime(0.001, at + 0.05); o.connect(e).connect(this.master); o.start(at); o.stop(at + 0.06); (this.sched ||= []).push(o); if (this.sched.length > 60) this.sched.splice(0, 20); }
  hit(id, at = 0, g = 0.8, buf) { const s = this.ctx.createBufferSource(), e = this.ctx.createGain(); s.buffer = buf || this.bufs[id]; e.gain.value = g; s.connect(e).connect(this.master); s.start(at); return s; }
  // A pad press. While recording, it becomes part of the loop.
  pad(id, clip) {
    const c = this.ctx, st = this.bar / 16, now = c.currentTime; let at = 0;
    if (this.playing && this.snap) { const k = (now - this.T0) / st, q = k - Math.floor(k) < 0.35 ? 0 : 1; at = q ? this.T0 + Math.ceil(k) * st : 0; }
    this.hit(id, at, 0.8, clip?.buf);
    const r = this.rec;
    if (r) { const L = r.bars * this.bar; let t = (at || now - this.outLat) - r.start; if (this.snap) t = Math.round(t / st) * st; if (t > -0.12 && t < L) r.hits.push({ id, t: Math.max(0, t) % L, data: clip ? clip.buf.getChannelData(0).slice() : undefined }); }
  }

  // ---- Own sounds ----
  clipStart() { this.clipAt = Math.round(this.ctx.currentTime * this.sr); }
  async clipEnd() {
    const n = Math.min(4 * this.sr, Math.round(this.ctx.currentTime * this.sr) - this.clipAt), x = this.slice(this.clipAt, n); this.clipAt = null;
    let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); if (m < 0.01) return null;
    let a = x.findIndex(v => Math.abs(v) > m * 0.12), b = x.length; while (b > a && Math.abs(x[b - 1]) < m * 0.03) b--;
    a = Math.max(0, a - Math.round(this.sr * 0.006)); const y = x.slice(a, Math.min(x.length, b + Math.round(this.sr * 0.03))), g = 0.8 / m; for (let i = 0; i < y.length; i++) y[i] *= g * Math.min(1, i / 60, (y.length - i) / 200);
    return this.clipRender({ id: 'c' + this.id++, raw: y, voice: structuredClone(this.live) });
  }
  async clipRender(c) { c.buf = await this.render(c.raw, c.voice, c.raw.length, [], false); return c; }

  // ---- Saving ----
  async song(repeats, build) {
    const T = this.tracks.filter(t => t.buf && !t.mute), big = Math.max(...T.map(t => t.bars)) * this.barN, steps = build ? T.length - 1 : 0, n = big * (repeats + steps);
    const c = new OfflineAudioContext(2, n + this.sr, this.sr), l = c.createDynamicsCompressor(); l.threshold.value = -8; l.ratio.value = 12; l.attack.value = 0.003; l.release.value = 0.12; const e = c.createGain(); e.gain.value = 0.68; l.connect(e).connect(c.destination);
    T.forEach((t, i) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = t.buf; s.loop = true; g.gain.value = t.vol; g.gain.setValueAtTime(t.vol, n / this.sr); g.gain.linearRampToValueAtTime(0, n / this.sr + 0.3); s.connect(g).connect(l); s.start(build ? i * big / this.sr : 0); s.stop(n / this.sr + 0.35); });
    return wav(await c.startRendering());
  }
  takeStart() { const e = this.tap = new AudioWorkletNode(this.ctx, 'ear', { numberOfOutputs: 0, processorOptions: { ch: 2 } }); this.tapd = []; e.port.onmessage = m => this.tapd.push(m.data.data); this.end.connect(e); this.tapAt = this.ctx.currentTime; }
  async takeEnd() {
    await new Promise(r => setTimeout(r, 80)); this.end.disconnect(this.tap); this.tap.port.postMessage('end'); this.tap = null;
    const d = this.tapd, b = this.ctx.createBuffer(2, Math.max(1, d.length * 1024), this.sr); d.forEach((p, i) => { b.copyToChannel(p[0], 0, i * 1024); b.copyToChannel(p[1], 1, i * 1024); }); this.tapd = null; return wav(b);
  }
}
export const rms = x => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
