// Audio-thread code: the voice tuner and the microphone listener.
// Also loaded by the tests in plain Node, so nothing here touches the page.

export const SCALES = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  blues: [0, 3, 5, 6, 7, 10],
};

// Nearest allowed note, preferring the previous one so the result doesn't flicker between two.
export function nearestNote(midi, key, scale, prev) {
  let best = 0, bd = 99;
  for (let n = Math.floor(midi) - 4; n <= midi + 5; n++) {
    if (!scale.includes((((n - key) % 12) + 12) % 12)) continue;
    const d = Math.abs(n - midi) - (n === prev ? 0.25 : 0);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
// Move a scale note up or down by scale steps (used for the choir).
export function scaleStep(note, steps, key, scale) {
  const s = scale.length === 12 ? SCALES.major : scale;
  let n = note, left = Math.abs(steps);
  const dir = Math.sign(steps);
  while (left > 0) { n += dir; if (s.includes((((n - key) % 12) + 12) % 12)) left--; }
  return n;
}

const DEC = 4, WIN = 320;
export class Tuner {
  constructor(sr) {
    this.sr = sr; this.size = 16384; this.mask = this.size - 1;
    this.buf = new Float32Array(this.size); this.w = 0;
    this.xf = Math.round(sr * 0.006);
    this.dsr = sr / DEC; this.maxLag = Math.ceil(this.dsr / 70); this.minLag = Math.floor(this.dsr / 900);
    this.dn = new Float32Array(WIN + this.maxLag + 2); this.lin = new Float32Array(this.dn.length); this.dw = 0;
    this.yin = new Float32Array(this.maxLag + 2);
    this.acc = 0; this.ac = 0; this.lp = 0; this.hop = 0;
    this.p = { on: false, key: 0, scale: 'chromatic', speed: 20, strength: 1, shift: 0, harmony: 0, lock: false };
    this.freq = 0; this.note = null; this.corr = 0; this.ratio = 1; this.goal = 1; this.level = 0; this.quiet = 0;
    this.base = this.xf + 16; this.r = -this.base; this.r2 = 0; this.fade = 0;
  }
  set(p) { Object.assign(this.p, p); }

  // YIN pitch detection on a quarter-rate copy of the voice.
  detect() {
    const L = this.lin, n = L.length, y = this.yin;
    for (let i = 0; i < n; i++) L[i] = this.dn[(this.dw + i) % n];
    let e = 0; for (let i = 0; i < n; i++) e += L[i] * L[i];
    this.level = Math.sqrt(e / n);
    if (this.level < 0.006) return 0;
    let sum = 0, at = 0; y[0] = 1;
    for (let t = 1; t <= this.maxLag; t++) {
      let d = 0;
      for (let i = 0; i < WIN; i++) { const q = L[i] - L[i + t]; d += q * q; }
      sum += d; y[t] = sum > 0 ? d * t / sum : 1;
    }
    for (let t = this.minLag; t < this.maxLag; t++) {
      if (y[t] < 0.15) { while (t + 1 < this.maxLag && y[t + 1] < y[t]) t++; at = t; break; }
    }
    if (!at) return 0;
    const a = y[at - 1], b = y[at], c = y[at + 1], den = a - 2 * b + c;
    return this.dsr / (at + (den ? 0.5 * (a - c) / den : 0));
  }

  update(hop) {
    const p = this.p, f = this.detect();
    this.freq = f;
    const voiced = f > 0;
    if (voiced && (p.on || p.lock || p.harmony)) {
      const m = 69 + 12 * Math.log2(f / 440), sc = SCALES[p.scale] || SCALES.chromatic;
      const was = this.note;
      let to;
      if (p.lock) { to = p.key + 48; while (to - m > 6) to -= 12; while (m - to > 6) to += 12; this.note = to; }
      else { this.note = nearestNote(m, p.key, sc, this.note); to = p.harmony ? scaleStep(this.note, p.harmony, p.key, sc) : this.note; }
      const strength = p.lock ? 1 : p.on ? p.strength : 0;
      const want = p.harmony ? to - this.note + (this.note - m) * strength : (to - m) * strength;
      const ms = p.lock || !p.on ? 0 : p.speed;
      // A new sound starts on its note; within a sound the pull takes `speed` milliseconds.
      if (was === null && ms < 60) this.corr = want;
      else this.corr += (want - this.corr) * (ms < 1 ? 1 : 1 - Math.exp(-hop / this.sr * 1000 / ms));
      this.goal = Math.pow(2, (this.corr + p.shift) / 12);
    } else {
      if (!voiced) { this.note = null; this.corr = 0; }
      this.goal = Math.pow(2, p.shift / 12);
    }
  }

  // Find the best place to jump the read head to, so the wave carries on smoothly.
  search(from, dir) {
    const lo = Math.round(this.sr * 0.004), hi = Math.round(this.sr * 0.0145), N = this.xf, b = this.buf, k = this.mask;
    const s = Math.floor(from);
    const score = (lag, st) => {
      let ab = 0, bb = 1e-9;
      for (let i = 0; i < N; i += st) { const q = b[(s + dir * lag + i) & k]; ab += b[(s + i) & k] * q; bb += q * q; }
      return ab / Math.sqrt(bb);
    };
    let best = lo, bs = -1e9;
    for (let lag = lo; lag <= hi; lag += 3) { const v = score(lag, 4) - lag * 1e-7; if (v > bs) { bs = v; best = lag; } }
    const c = best; bs = -1e9;
    for (let lag = c - 3; lag <= c + 3; lag++) { const v = score(lag, 2); if (v > bs) { bs = v; best = lag; } }
    return best;
  }

  process(inp, out) {
    const b = this.buf, k = this.mask, sr = this.sr;
    const read = (r) => { const i = Math.floor(r), f = r - i, a = b[(i - 1) & k], c = b[i & k], d = b[(i + 1) & k], e = b[(i + 2) & k];
      const c1 = 0.5 * (d - a), c2 = a - 2.5 * c + 2 * d - 0.5 * e, c3 = 0.5 * (e - a) + 1.5 * (c - d); return ((c3 * f + c2) * f + c1) * f + c; };
    for (let i = 0; i < inp.length; i++) {
      const x = inp[i];
      b[this.w & k] = x; this.w++;
      this.lp += 0.35 * (x - this.lp); this.acc += this.lp;
      if (++this.ac === DEC) { this.dn[this.dw] = this.acc / DEC; this.dw = (this.dw + 1) % this.dn.length; this.acc = 0; this.ac = 0; }
      if (++this.hop >= 384) { this.update(this.hop); this.hop = 0; }
      this.ratio += (this.goal - this.ratio) * 0.01;
      const ax = Math.abs(x); this.quiet = ax > 0.003 ? 0 : this.quiet + 1;

      this.r += this.ratio;
      if (this.fade > 0) this.r2 += this.ratio;
      const xfNeed = this.xf * Math.max(0, this.ratio - 1), min = 6 + xfNeed, delay = this.w - this.r;
      if (this.fade <= 0) {
        // In silence, return to the shortest delay so every sound starts on time.
        if (this.quiet > sr * 0.01 && Math.abs(delay - this.base) > 2) { this.r2 = this.r; this.r = this.w - this.base; this.fade = this.xf; }
        else if (delay < min) { const j = this.search(this.r - this.xf, -1); this.r2 = this.r; this.r -= j; this.fade = this.xf; }
        else if (delay > this.base + sr * 0.0155 + this.xf) { const j = this.search(this.r, 1); this.r2 = this.r; this.r += j; this.fade = this.xf; }
      }
      let y = read(this.r);
      if (this.fade > 0) { const g = this.fade / this.xf; y = y * (1 - g) + read(this.r2) * g; this.fade--; }
      out[i] = y;
    }
  }
}

// Hears the start of each mouth sound and keeps a short piece of it for sorting.
export class Hits {
  constructor(sr) { this.sr = sr; this.fast = 0; this.slow = 0; this.floor = 0.004; this.wait = 0; this.got = -1; this.piece = new Float32Array(2048); this.pre = new Float32Array(256); this.pi = 0; this.sens = 1; }
  process(inp, frame, emit) {
    const f = 1 - Math.exp(-1 / (this.sr * 0.0015)), fr = 1 - Math.exp(-1 / (this.sr * 0.012)), s = 1 - Math.exp(-1 / (this.sr * 0.05));
    for (let i = 0; i < inp.length; i++) {
      const x = inp[i], a = Math.abs(x);
      this.fast += (a - this.fast) * (a > this.fast ? f : fr); this.slow += (a - this.slow) * s;
      this.floor += (Math.min(a, this.floor * 4) - this.floor) * 0.000004 * (a < this.floor ? 8 : 1); if (this.floor < 0.0006) this.floor = 0.0006;
      if (this.got >= 0) {
        this.piece[this.got++] = x;
        if (this.got === this.piece.length) { emit(this.start, this.piece.slice()); this.got = -1; }
      } else if (this.wait > 0) this.wait--;
      else if (this.fast > Math.max(0.018 / this.sens, this.floor * 7) && this.fast > this.slow * 2.2) {
        this.start = frame + i - Math.round(this.sr * 0.0015);
        for (let j = 0; j < 256; j++) this.piece[j] = this.pre[(this.pi + j) & 255];
        this.got = 256; this.wait = Math.round(this.sr * 0.06);
      }
      this.pre[this.pi] = x; this.pi = (this.pi + 1) & 255;
    }
  }
}

if (typeof registerProcessor === 'function') {
  registerProcessor('tuner', class extends AudioWorkletProcessor {
    constructor(o) {
      super(); this.t = new Tuner(sampleRate); this.t.set(o.processorOptions || {}); this.n = 0; this.tell = !!(o.processorOptions || {}).tell;
      this.port.onmessage = e => { if (e.data === 'end') this.done = true; else this.t.set(e.data); };
    }
    process(i, o) {
      const x = i[0][0], y = o[0][0];
      this.t.process(x || new Float32Array(y.length), y);
      if (this.tell && ++this.n % 12 === 0) this.port.postMessage({ f: this.t.freq, note: this.t.note });
      return !this.done;
    }
  });
  // Sends the sound to the page in blocks with exact times.
  registerProcessor('ear', class extends AudioWorkletProcessor {
    constructor(o) { super(); this.ch = o.processorOptions.ch || 1; this.h = o.processorOptions.hits ? new Hits(sampleRate) : null; this.N = 1024; this.b = this.mk(); this.n = 0; this.port.onmessage = e => { if (e.data === 'end') this.done = true; else if (this.h && e.data.sens) this.h.sens = e.data.sens; }; }
    mk() { return Array.from({ length: this.ch }, () => new Float32Array(this.N)); }
    process(i) {
      const inp = i[0], L = 128; if (!this.n) this.at = currentFrame;
      for (let c = 0; c < this.ch; c++) if (inp.length) this.b[c].set(inp[Math.min(c, inp.length - 1)], this.n);
      if (this.h && inp[0]) this.h.process(inp[0], currentFrame, (frame, piece) => this.port.postMessage({ hit: frame, piece }));
      this.n += L;
      if (this.n === this.N) { this.port.postMessage({ frame: this.at, data: this.b }, this.b.map(x => x.buffer)); this.b = this.mk(); this.n = 0; }
      return !this.done;
    }
  });
}
