import { SOUNDS } from './sounds.js?v=5';
import { Tuner } from './worklet.js?v=5';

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
  modUrl ||= URL.createObjectURL(new Blob([await (await fetch(new URL('./worklet.js?v=5', import.meta.url))).text()], { type: 'text/javascript' }));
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

// Move each sound: onto its nearest sixteenth note, or to where it belongs at another speed.
export function moveSounds(x, onsets, n, place) {
  const o = new Float32Array(n), pre = 240, f = 160, N = x.length, s = onsets.filter(v => v > -pre && v < N - 200).sort((a, b) => a - b);
  for (let i = 0; i < s.length; i++) {
    const a = Math.max(0, s[i] - pre), b = i + 1 < s.length ? s[i + 1] - pre : N, at = Math.round(place(s[i])) - (s[i] - a);
    for (let j = a; j < b; j++) o[(((at + j - a) % n) + n) % n] += x[j] * Math.min(1, (j - a) / f, (b - j) / f);
  }
  return o;
}
// Change the length of a sung or spoken part without changing its pitch.
export function stretch(x, n) {
  const N = 2048, H = N / 2, S = 480, k = x.length / n, o = new Float32Array(n), g = i => x[i] || 0; let last = -1;
  for (let i = -1; i * H < n; i++) {
    const want = Math.round(i * H * k); let at = want;
    if (last > -1) { const nat = last + H; let bs = -1e9; const sc = (p, st) => { let ab = 0, bb = 1e-6; for (let j = 0; j < H; j += st) { const q = g(p + j); ab += g(nat + j) * q; bb += q * q; } return ab / Math.sqrt(bb); };
      for (let d = -S; d <= S; d += 6) { const v = sc(want + d, 6); if (v > bs) { bs = v; at = want + d; } } const c = at; bs = -1e9; for (let d = -5; d <= 5; d++) { const v = sc(c + d, 3); if (v > bs) { bs = v; at = c + d; } } }
    for (let j = 0; j < N; j++) { const q = i * H + j; if (q >= 0 && q < n) o[q] += g(at + j) * (0.5 - 0.5 * Math.cos(2 * Math.PI * j / N)); }
    last = at;
  }
  return o;
}
// How much of a recording is a held note, and which one.
export function pitchOf(x, sr) {
  const t = new Tuner(sr), o = new Float32Array(128), f = []; let loud = 0;
  for (let i = 0, k = 0; i + 128 <= x.length; i += 128) { t.process(x.subarray(i, i + 128), o); if (++k % 3 === 0 && t.level > 0.012) { loud++; if (t.freq) f.push(t.freq); } }
  f.sort((a, b) => a - b); return { voiced: loud ? f.length / loud : 0, f: f[f.length >> 1] || 0, secs: loud * 384 / sr };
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
export const DRUMS = ['beat', 'kick', 'snare', 'hats'];
export const MAX_LAYERS = 8, MAX_TAKES = 8;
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
    this.phones = true; this.hear = true; this.hist = []; this.hits = []; this.bufs = {}; this.teach = {}; this.snap = false; this.level = 0; this.id = 1; this.fin = []; this.held = null; this.song = null; this.listen = false; this.deaf = 0; this.noise = 0.004;
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  async start() {
    if (this.ready) { if (this.ctx.state !== 'running') this.ctx.resume(); return this.ready; }
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.ctx.resume(); if (this.sink) this.setOut(this.sink).catch(() => this.emit('noout'));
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
  // Which speakers or headphones to play on; '' is the computer's default.
  async setOut(id) { this.sink = id; if (this.ctx?.setSinkId) await this.ctx.setSinkId(id); }
  toBuf(x) { const b = this.ctx.createBuffer(1, x.length, this.sr); b.copyToChannel(x, 0); return b; }
  barAt(bpm) { return Math.round(240 / bpm * this.sr / 16) * 16; }
  get barN() { return this.barAt(this.bpm); }
  get bar() { return this.barN / this.sr; }
  get outLat() { return Math.min(0.4, (this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0)); }
  get lat() { return this.outLat + Math.min(0.1, this.inLat || 0.012); }
  // Song position in bars as the listener hears it now; negative during the count-in.
  get pos() { return this.playing ? (this.ctx.currentTime - this.outLat - this.T0) / this.bar : 0; }

  // ---- Microphone ----
  async mic(phones, device = '') {
    await this.start(); this.phones = phones;
    this.stream?.getTracks().forEach(t => t.stop()); this.src?.disconnect(); this.ear?.port.postMessage('end');
    this.stream = null;
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !phones, noiseSuppression: false, autoGainControl: false, channelCount: 1, ...(device && { deviceId: { exact: device } }) } });
    this.stream = st; this.inLat = st.getAudioTracks()[0].getSettings().latency;
    st.getAudioTracks()[0].onended = () => { if (this.stream !== st) return; this.stream = null; this.level = 0; this.listen = false; if (this.rec) this.stop(); this.emit('mic'); this.emit('unplugged'); };
    this.src = this.ctx.createMediaStreamSource(st);
    const ear = this.ear = new AudioWorkletNode(this.ctx, 'ear', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit', processorOptions: { ch: 1, hits: true } });
    ear.port.onmessage = e => this.heard(e.data);
    this.src.connect(ear); this.rebuildLive(); this.emit('mic');
  }
  heard(m) {
    if (m.data) {
      const d = m.data[0]; let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
      this.level = p; this.hist.push({ frame: m.frame, d }); if (this.hist.length > 45 * this.sr / 1024) this.hist.shift();
      if (this.listen) this.catch(p, m.frame);
    } else {
      const f = features(m.piece, this.sr), h = { frame: m.hit, f, type: sortHit(f, this.teach), t: m.hit / this.sr };
      this.hits.push(h); if (this.hits.length > 600) this.hits.shift(); this.emit('hit', h);
    }
  }
  // Sound Lab: cut every sound out of the microphone by itself.
  catch(p, frame) {
    this.noise += (Math.min(p, this.noise * 3) - this.noise) * (p < this.noise ? 0.3 : 0.01); this.noise = Math.max(0.002, this.noise);
    const on = Math.max(0.03, this.noise * 5), g = this.gate;
    if (this.ctx.currentTime < this.deaf) { this.gate = null; return; }
    if (!g) { if (p > on) this.gate = { a: frame - 1024, end: frame + 1024, top: p }; return; }
    g.top = Math.max(g.top, p); if (p > Math.max(on * 0.5, g.top * 0.05)) g.end = frame + 1024;
    if (frame - g.end > this.sr * 0.2 || frame - g.a > this.sr * 4) { this.gate = null; if (g.end - g.a > this.sr * 0.03) this.idea(this.slice(g.a, g.end - g.a + 1024)); }
  }
  async idea(x) {
    let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); let a = x.findIndex(v => Math.abs(v) > m * 0.1), b = x.length; while (b > a && Math.abs(x[b - 1]) < m * 0.03) b--;
    a = Math.max(0, a - Math.round(this.sr * 0.006)); const y = x.slice(a, Math.min(x.length, b + Math.round(this.sr * 0.03))), g = 0.8 / m; for (let i = 0; i < y.length; i++) y[i] *= g * Math.min(1, i / 60, (y.length - i) / 200);
    const q = pitchOf(y, this.sr), head = new Float32Array(2048); head.set(y.subarray(0, 2048));
    const type = q.voiced > 0.5 && q.secs > 0.12 ? (q.f < 150 ? 'low' : 'note') : sortHit(features(head, this.sr), this.teach);
    this.emit('idea', await this.clipRender({ id: 'c' + Date.now() + this.id++, raw: y, voice: clean(), type, f: q.f }));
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
    const n = t.bars * this.barAt(t.bpm), m = Math.round(MARGIN * this.sr) + t.nudge, f = Math.round(this.sr * 0.004), g = this.barAt(t.bpm) / 16, N = t.bars * this.barN, on = t.onsets.map(o => o.at - t.nudge);
    let x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = (t.raw[i + m] || 0) * Math.min(1, i / f, (n - i) / f);
    if (N !== n && DRUMS.includes(t.role) && on.length) return moveSounds(x, on, N, v => (t.tight ? Math.round(v / g) * g : v) * N / n);
    if (t.tight && on.length) x = moveSounds(x, on, n, v => Math.round(v / g) * g);
    return N === n ? x : stretch(x, N);
  }
  async prepare(t) {
    const my = t.job = (t.job || 0) + 1, k = t.bpm / this.bpm, b = await this.render(this.dry(t), t.voice, t.bars * this.barN, t.hits.map(h => ({ ...h, t: h.t * k })));
    if (t.job !== my) return; t.buf = b; if (this.playing && this.tracks.includes(t) && this.held !== t) this.run(t); this.emit('track', t);
  }
  async setBpm(b) {
    const was = this.playing && !this.rec && !this.song; this.stop(); this.bpm = b; const my = this.bj = (this.bj || 0) + 1;
    await Promise.all(this.tracks.map(t => this.prepare(t))); if (was && my === this.bj) this.play();
  }
  run(t, at = 0) {
    const c = this.ctx, w = Math.max(at, this.T0, c.currentTime + 0.03), g = c.createGain(), s = c.createBufferSource();
    this.stopTrack(t, w); if (!t.buf) return;
    s.buffer = t.buf; s.loop = true; const n = t.bars * this.barN, off = ((Math.round((w - this.T0) * this.sr) % n) + n) % n;
    g.gain.setValueAtTime(0, w); g.gain.linearRampToValueAtTime(1, w + (off < 64 ? 0.001 : 0.008));
    t.out ||= c.createGain(); t.door ||= c.createGain(); t.out.connect(t.door); t.door.connect(this.loopBus); t.out.gain.value = t.mute ? 0 : t.vol;
    s.connect(g).connect(t.out); s.start(w, off / this.sr); t.play = { s, g };
  }
  stopTrack(t, w = this.ctx.currentTime) { if (!t.play) return; const { s, g } = t.play; g.gain.setTargetAtTime(0, w, 0.004); s.stop(w + 0.05); t.play = null; }
  mix(t) { t.out?.gain.setTargetAtTime(t.mute ? 0 : t.vol, this.ctx.currentTime, 0.015); }

  // ---- Playing and recording ----
  // song: {secs, from} plays the song map; otherwise all layers repeat.
  play(count = false, song = null) {
    if (this.playing) return;
    this.song = song; this.playing = true; this.T0 = Math.ceil((this.ctx.currentTime + 0.12 + (count ? this.bar : 0)) * this.sr) / this.sr; this.next = count ? -16 : 0;
    this.tracks.forEach(t => this.run(t)); this.doors(); this.rebuildLive(); this.emit('state');
  }
  // Open and close each layer at the right sections.
  doors() {
    const now = this.ctx.currentTime;
    for (const t of this.tracks) { const p = t.door?.gain; if (!p) continue; p.cancelScheduledValues(0); if (this.song) automate(p, this.song.secs.slice(this.song.from), t.id, this.T0, this.bar, now); else p.setValueAtTime(1, now); }
  }
  stop() {
    const f = this.fin; this.rec = null; this.held = null; this.fin = []; this.early1 = null; if (!this.playing) return; this.playing = false; this.song = null;
    this.tracks.forEach(t => this.stopTrack(t)); if (this.tmp) { this.stopTrack(this.tmp); this.tmp = null; } (this.sched || []).forEach(s => { try { s.stop(); } catch {} }); this.sched = []; f.forEach(r => this.finish(r)); this.emit('state');
  }
  // into: the layer that gets another take. again: keep recording take after take.
  record({ bars, into = null, role = null, again = false }) {
    if (this.rec) return this.cancel(); if (this.song) this.stop();
    let start; if (this.playing) { const L = bars * this.bar; start = this.T0 + Math.max(0, Math.ceil((this.ctx.currentTime + 0.3 - this.T0) / L)) * L; } else { this.play(true); start = this.T0; }
    const ses = { into, role, voice: structuredClone(into ? into.voice : this.live), n: 0 };
    this.rec = { start, bars, hits: [], again, ses, bpm: this.bpm }; if (into) { this.held = into; this.stopTrack(into, start); } this.emit('state');
  }
  cancel() {
    const r = this.rec; if (!r || r.near) return; this.rec = null; this.held = null; const t = r.ses.into; if (t && !this.fin.length && this.playing) this.run(t); this.emit('state'); if (r.again && r.ses.n) this.emit('rolled', t);
  }
  // Copy a take out of the running microphone history and line it up with the beat.
  capture(r) {
    const n = r.bars * this.barN, a = Math.round((r.start + this.lat - MARGIN) * this.sr), k = { raw: null, nudge: 0, auto: undefined, moved: 0, onsets: [], hits: r.hits, bars: r.bars, bpm: r.bpm };
    if (this.stream) {
      k.raw = this.slice(a, n + Math.round((MARGIN + POST) * this.sr));
      const s0 = Math.round((r.start + this.lat) * this.sr);
      k.onsets = this.hits.filter(h => h.frame > s0 - MARGIN * this.sr * 0.5 && h.frame < s0 + n).map(h => ({ at: h.frame - s0, type: h.type }));
      const g = this.barN / 16; let cx = 0, cy = 0; for (const o of k.onsets) { cx += Math.cos(o.at / g * 2 * Math.PI); cy += Math.sin(o.at / g * 2 * Math.PI); }
      k.nudge = k.onsets.length > 2 && Math.hypot(cx, cy) / k.onsets.length > 0.5 ? Math.round(Math.atan2(cy, cx) / 2 / Math.PI * g) : 0;
      if (!k.onsets.length && rms(k.raw) < 0.004) k.raw = null;
    }
    return k;
  }
  async early(r) {
    r.near = true; const u = this.newTrack({ ...this.capture(r), voice: r.ses.voice, role: r.ses.role || 'beat', vol: r.ses.into?.vol ?? 0.9 });
    // Get the loop ready just before the bar ends so it carries straight on.
    const b = await this.render(this.dry(u), u.voice, u.bars * this.barN, u.hits); if (!this.playing || r.done) return;
    u.buf = b; this.tmp = u; this.run(u, r.start + r.bars * this.bar);
  }
  async finish(r) {
    r.done = true; const k = this.capture(r), s = r.ses; let t = s.into; const u = this.tmp; this.tmp = null;
    if (!k.raw && !k.hits.length) { if (u) this.stopTrack(u); if (!r.again) { this.held = null; if (t && this.playing) this.run(t); this.emit('state'); this.emit('empty'); } return; }
    if (!t) { t = s.into = this.newTrack({ voice: s.voice, role: s.role || this.guess(k) }); this.tracks.push(t); if (this.rec?.ses === s) this.held = t; }
    // Recording over an example layer: keep the example as the first take, and name the layer after its role.
    if (!t.takes.length && t.hits.length && !t.seq) t.takes.push({ raw: null, nudge: 0, moved: 0, onsets: [], hits: t.hits, bars: t.bars, bpm: t.bpm });
    t.name = ''; if (t.takes.length >= MAX_TAKES) t.takes.shift(); t.takes.push(k); this.useTake(t, t.takes.length - 1, false); s.n++;
    if (!r.again) this.held = null; this.emit('state'); await this.prepare(t); if (u) this.stopTrack(u, this.ctx.currentTime + 0.03); this.emit('recorded', { t, again: r.again });
  }
  guess(k) { if (!k.raw) return 'extra'; const p = pitchOf(k.raw, this.sr); return p.voiced > 0.35 ? (p.f < 110 ? 'bass' : 'vocal') : 'beat'; }
  useTake(t, i, go = true) { const old = t.takes[t.at]; if (old && go) Object.assign(old, { nudge: t.nudge, auto: t.auto, moved: t.moved }); t.at = i; Object.assign(t, t.takes[i]); return go ? this.prepare(t) : null; }
  newTrack(o) { return { id: this.id++, name: '', role: 'extra', takes: [], at: -1, seq: null, bpm: this.bpm, bars: 1, raw: null, nudge: 0, onsets: [], hits: [], voice: clean(), tight: false, vol: 0.9, mute: false, ...o }; }
  remove(t) { this.stopTrack(t); this.tracks = this.tracks.filter(x => x !== t); this.emit('state'); }

  tick() {
    if (!this.playing) return;
    const c = this.ctx, now = c.currentTime, st = this.bar / 16, r = this.rec;
    if (now - (this.T0 + this.next * st) > 1) this.next = Math.ceil((now - this.T0) / st);
    while (this.T0 + this.next * st < now + 0.12) {
      const at = this.T0 + this.next * st, n = ((this.next % 16) + 16) % 16, recNow = this.rec && at >= this.rec.start - 0.01, quiet = !this.phones && recNow;
      if (n % 4 === 0 && ((this.click && !this.song) || this.next < 0) && !quiet) this.tone(n ? 1100 : 1650, at, this.next < 0 ? 0.5 : 0.22);
      if (this.guide && this.guideOn && !this.song && this.next >= 0 && !quiet) { const q = this.guide[n], id = { b: 'boots', t: 'hat', k: 'cats' }[q]; if (id) this.hit(id, at, 0.5); }
      this.next++;
    }
    if (this.song && now > this.T0 + this.song.secs.slice(this.song.from).reduce((a, x) => a + x.bars, 0) * this.bar + 0.15) return this.stop();
    const late = this.lat + 0.12, endOf = q => q.start + q.bars * this.bar;
    if (r) {
      const end = endOf(r);
      if (r.again) { if (now > end) { this.fin.push(r); r.ses.count = (r.ses.count || 0) + 1; if (r.ses.count < MAX_TAKES) this.rec = { ...r, start: end, hits: [] }; else { this.rec = null; this.held = null; this.emit('rolled', r.ses.into); } this.emit('state'); } }
      else { if (!r.near && now > end - Math.min(0.4, r.bars * this.bar * 0.3)) this.early(r); if (now > end + late) { this.rec = null; this.finish(r); } }
    }
    while (this.fin.length && now > endOf(this.fin[0]) + late) this.finish(this.fin.shift());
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

  async clipRender(c) { c.buf = await this.render(c.raw, c.voice, c.raw.length, [], false); return c; }

  // Steps for one sound: a layer drawn on the grid instead of recorded.
  seqHits(on, src, clip) { const st = 240 / this.bpm / 16; return on.flatMap((g, i) => g ? [{ id: src, t: i * st, g: 0.8, data: clip ? clip.buf.getChannelData(0).slice() : undefined }] : []); }
  seqLayer(src, clip, on, role = 'extra', name = '') { const t = this.newTrack({ role, name, seq: { src, on: [...on] }, hits: this.seqHits(on, src, clip) }); this.tracks.push(t); return this.prepare(t).then(() => t); }
  seqSet(t, clip) { t.bpm = this.bpm; t.hits = this.seqHits(t.seq.on, t.seq.src, clip); return this.prepare(t); }

  // ---- Saving ----
  async mapWav(secs) {
    const T = this.tracks.filter(t => t.buf && !t.mute), sec = secs.reduce((a, x) => a + x.bars, 0) * this.bar, c = new OfflineAudioContext(2, Math.ceil((sec + 0.6) * this.sr), this.sr), l = c.createDynamicsCompressor(), e = c.createGain();
    l.threshold.value = -8; l.ratio.value = 12; l.attack.value = 0.003; l.release.value = 0.12; e.gain.value = 0.68; l.connect(e).connect(c.destination);
    for (const t of T) { const s = c.createBufferSource(), g = c.createGain(), d = c.createGain(); s.buffer = t.buf; s.loop = true; g.gain.value = t.vol; automate(d.gain, secs, t.id, 0, this.bar, 0); s.connect(g).connect(d).connect(l); s.start(0); }
    return wav(await c.startRendering());
  }
  async song4(repeats, build) {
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

function automate(p, secs, id, t0, bar, now) {
  let at = t0, was = null;
  for (const s of secs) { const v = s.on.includes(id) ? 1 : 0;
    if (at <= now + 0.01) p.setValueAtTime(v, now); else if (v !== was) { p.setValueAtTime(was ?? v, Math.max(now, at - 0.008)); p.linearRampToValueAtTime(v, at); }
    was = v; at += s.bars * bar; }
  if (was) { p.setValueAtTime(1, at - 0.004); p.linearRampToValueAtTime(0, at + 0.12); }
}
