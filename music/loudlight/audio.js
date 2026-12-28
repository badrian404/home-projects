// Sound in, numbers out. Every source ends at one analyser; read() turns it into bands, levels and beats.
export const FINE = 256, FROWS = 512, LOW = 32, HIGH = 15000;
export const BANDS = 64, ROWS = 256, WAVE = 256;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export class Sound {
  constructor() {
    this.ctx = null; this.kind = null; this.nodes = []; this.stream = null;
    this.bands = new Float32Array(BANDS); this.wave = new Float32Array(WAVE);
    this.fine = new Float32Array(FINE); this.finePeak = -30;
    this.raw = new Float32Array(BANDS); this.prev = new Float32Array(BANDS);
    this.bass = this.mid = this.treb = this.level = this.beat = 0;
    this.hit = false; this.drop = false; this.peak = -30; this.quiet = 0;
    this.flux = []; this.sinceBeat = 9; this.slow = 0; this.sinceDrop = 0; this.t = 0;
    this.onEnd = () => {};
    this.audio = new Audio(); this.audio.controls = true; this.files = []; this.fileAt = 0;
    this.audio.addEventListener('ended', () => this.files.length && this.playFile((this.fileAt + 1) % this.files.length).catch(() => {}));
  }
  // silent: listen without ever opening the speakers. An open speaker output can pause music in other apps, on phones and in cars most of all.
  async open(silent = false) {
    const sink = silent ? { type: 'none' } : '';
    if (this.ctx && this.silent !== silent) { this.stop(); try { await this.ctx.setSinkId?.(sink); } catch (e) {} }
    this.silent = silent;
    if (silent && this.audio.src) { this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); }
    if (!this.ctx) {
      const o = { latencyHint: 'interactive' }; if (silent) o.sinkId = sink;
      this.ctx = new (window.AudioContext || window.webkitAudioContext)(o);
      this.an = this.ctx.createAnalyser();
      this.an.fftSize = 2048; this.an.smoothingTimeConstant = 0; this.an.minDecibels = -110;
      // A longer window for the spectrogram: slower, but it separates neighbouring notes.
      this.an2 = this.ctx.createAnalyser(); this.an2.fftSize = 8192; this.an2.smoothingTimeConstant = 0; this.an.connect(this.an2); this.fd2 = new Float32Array(4096);
      this.fd = new Float32Array(1024); this.td = new Float32Array(2048);
      this.edges = Array.from({ length: BANDS + 1 }, (_, i) => 32 * Math.pow(15000 / 32, i / BANDS) / (this.ctx.sampleRate / 2048));
    }
    await this.ctx.resume();
  }
  stop() {
    clearInterval(this.timer);
    this.audio.pause();
    this.nodes.forEach(n => { try { n.disconnect(); } catch (e) {} }); this.nodes = [];
    if (this.stream) { this.stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); this.stream = null; }
    this.kind = null; this.peak = -30;
  }
  attach(stream, kind) {
    this.stop(); this.stream = stream; this.kind = kind;
    const n = this.ctx.createMediaStreamSource(stream); n.connect(this.an); this.nodes = [n];
    stream.getAudioTracks()[0].onended = () => { this.stop(); this.onEnd(kind); };
  }
  // Microphone or any other input. The voice-call filters are off because they eat music.
  async mic(deviceId) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no mic'), { name: 'NoMicSupport' });
    await this.open(true);
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (deviceId) audio.deviceId = { exact: deviceId };
    this.attach(await navigator.mediaDevices.getUserMedia({ audio }), 'mic');
  }
  // Sound already playing: the browser only hands it over through the screen sharing window.
  async device() {
    await this.open(true);
    const s = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 1, width: 320 },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      systemAudio: 'include', windowAudio: 'system', monitorTypeSurfaces: 'include', selfBrowserSurface: 'exclude', surfaceSwitching: 'include'
    });
    if (!s.getAudioTracks().length) { s.getTracks().forEach(t => t.stop()); throw Object.assign(new Error('no audio'), { name: 'NoSharedAudio' }); }
    this.attach(s, 'device');
  }
  async load(files) {
    await this.open(); this.stop();
    this.files.forEach(f => URL.revokeObjectURL(f.url));
    this.files = files.map(f => ({ name: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f) }));
    if (!this.elNode) this.elNode = this.ctx.createMediaElementSource(this.audio);
    this.elNode.connect(this.an); this.elNode.connect(this.ctx.destination);
    this.nodes = [this.elNode]; this.kind = 'file';
    await this.playFile(0);
  }
  playFile(i) { this.fileAt = i; this.audio.src = this.files[i].url; return this.audio.play(); }

  // A small endless track made on the spot, so there is something to look at without any music.
  async demo() {
    await this.open(); this.stop(); this.kind = 'demo';
    const c = this.ctx, out = c.createGain(), comp = c.createDynamicsCompressor(); out.gain.value = .5;
    out.connect(comp); comp.connect(this.an); comp.connect(c.destination); this.nodes = [out, comp];
    const noise = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const osc = (type, f, t, len, vol, cut, to) => {
      const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter();
      o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + .12);
      l.type = 'lowpass'; l.frequency.value = cut;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len);
      o.connect(l).connect(g).connect(out); o.start(t); o.stop(t + len + .02);
    };
    const hiss = (t, len, vol, f) => {
      const s = c.createBufferSource(), g = c.createGain(), h = c.createBiquadFilter(); s.buffer = noise;
      h.type = 'highpass'; h.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
      s.connect(h).connect(g).connect(out); s.start(t, Math.random() * .5, len + .02);
    };
    const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 66]], step = 60 / 118 / 4;
    let n = 0, at = c.currentTime + .08;
    const run = () => {
      if (at < c.currentTime) at = c.currentTime + .05;
      while (at < c.currentTime + .25) {
        const bar = Math.floor(n / 16), s = n % 16, ch = chords[bar % 4], part = Math.floor(bar / 8) % 4, full = part !== 0 || bar < 4;
        if (full && s % 4 === 0) osc('sine', 150, at, .32, .95, 900, 42);
        if (s % 8 === 4 && part > 0) { hiss(at, .16, .4, 1500); osc('triangle', 210, at, .1, .3, 2000, 150); }
        if (s % 4 === 2) hiss(at, .06, .22, 7000); else if (part > 1) hiss(at, .03, .09, 9000);
        if (s % 2 === 0 || part === 3) osc('sawtooth', hz(ch[0] - 24 + (s % 8 === 6 ? 12 : 0)), at, .2, .34, 420 + 260 * part);
        osc('square', hz(ch[(s * 3 + bar) % 4] + 12 + (s % 3 === 0 ? 12 : 0)), at, .18, .07 + .03 * part, 1400 + 900 * Math.sin(n / 40) + 700 * part);
        if (s === 0) ch.forEach(m => osc('sawtooth', hz(m), at, step * 16, .07, 1300));
        if (s === 0 && bar % 8 === 0) hiss(at, 1.4, .3, 3500);
        n++; at += step;
      }
    };
    run(); this.timer = setInterval(run, 60);
  }

  // 256 narrow bands from LOW to HIGH Hz, only worked out while a visual asks for them.
  readFine(dt, o) {
    const { fine } = this;
    if (!this.kind || !this.an2) { for (let i = 0; i < FINE; i++) { const x = i / FINE, t = this.t; let v = 0; for (let h = 1; h < 7; h++) { const c = .12 + .1 * Math.sin(t * .5) + Math.log2(h) * .17 + .012 * Math.sin(t * 5); v += Math.exp(-Math.pow((x - c) * 75, 2)) / Math.sqrt(h); } fine[i] = Math.min(1, v * (.6 + .4 * Math.sin(t * 3)) + .8 * Math.exp(-((t * 1.6) % 1) * 7) * Math.exp(-x * 9) + .06 * Math.random()); } return; }
    const { fd2 } = this, bin = this.ctx.sampleRate / 8192; this.an2.getFloatFrequencyData(fd2); let top = -120;
    for (let i = 0; i < FINE; i++) {
      const a = LOW * Math.pow(HIGH / LOW, i / FINE) / bin, b = LOW * Math.pow(HIGH / LOW, (i + 1) / FINE) / bin; let v = -200;
      if (b - a < 1) { const k = Math.floor(a), f = a - k; v = fd2[k] * (1 - f) + fd2[k + 1] * f; } else for (let k = Math.floor(a); k < b && k < 4096; k++) v = Math.max(v, fd2[k]);
      fine[i] = (isFinite(v) ? v : -200) + i / FINE * 22; top = Math.max(top, fine[i]);
    }
    this.finePeak = top > this.finePeak ? this.finePeak + (top - this.finePeak) * Math.min(1, dt * 6) : Math.max(-72, this.finePeak - dt * 2);
    const gain = Math.log2(o.sens) * 14; for (let i = 0; i < FINE; i++) fine[i] = Math.pow(clamp((fine[i] - this.finePeak + 50 + gain) / 50, 0, 1.15), 2.2) * (i < 60 ? 1 + (o.bass - 1) * (1 - i / 60) : 1);
  }
  // Levels in dB for the Spectrum Lab. Low notes use a long window (sharp pitch), high notes a short one (sharp timing), blended where they meet.
  readScope(out, focus) {
    const N = out.length;
    if (!this.kind || !this.ctx) { const t = this.t, w = 1150 * Math.pow(1.5, Math.sin(t * 1.1) + .4 * Math.sin(t * 3.7)), on = Math.sin(t * 2.3) > -.4 ? 0 : -45; for (let i = 0; i < N; i++) { const x = i / (N - 1), f = 20 * Math.pow(1000, x); let v = -62 - 38 * x + 7 * Math.sin(i * .9 + t * 31) * Math.sin(i * .37 - t * 17) + 3 * Math.random(); for (let h = 1; h < 4; h++) { const d = Math.abs(Math.log2(f / (w * h))) * 48; v = Math.max(v, -24 - h * 9 + 9 + on - d * d * 1.2); } for (const c of [55, 110, 300]) v = Math.max(v, -46 - Math.pow(Math.log2(f / c) * 60, 2)); out[i] = v; } return; }
    const sr = this.ctx.sampleRate; this.sc ||= {};
    const key = N + '/' + focus + '/' + sr; if (this.scKey !== key) { this.scKey = key; const cl = v => Math.min(15, Math.max(10, v));
      this.scMap = Array.from({ length: N }, (_, i) => { const f = 20 * Math.pow(1000, i / (N - 1)), s = Math.min(3, Math.max(0, Math.log2(f / 260) / 2)), k = Math.floor(s), m = Math.min(1, Math.max(0, (s - k - .7) / .3)); return [f, cl(14 - k + focus), cl(13 - k + focus), m, f * Math.log(1000) / (N - 1)]; }); this.scUse = [...new Set(this.scMap.flatMap(m => m[3] ? [m[1], m[2]] : [m[1]]))]; }
    for (const p of this.scUse) { if (!this.sc[p]) { const a = this.ctx.createAnalyser(); a.fftSize = 1 << p; a.smoothingTimeConstant = 0; this.an.connect(a); this.sc[p] = { a, d: new Float32Array(1 << (p - 1)) }; } this.sc[p].a.getFloatFrequencyData(this.sc[p].d); }
    const get = (p, f, w) => { const d = this.sc[p].d, bin = sr / (1 << p), x = f / bin, h = w / bin / 2; if (x >= d.length - 3) return -150; if (h > .75) { let v = -150; for (let k = Math.floor(x - h); k <= x + h; k++) v = Math.max(v, d[k]); return v; }
      const k = Math.floor(x), t = x - k, c = j => Math.max(-150, d[Math.max(0, j)]), a = c(k - 1), b = c(k), e = c(k + 1), g = c(k + 2); return b + .5 * t * (e - a + t * (2 * a - 5 * b + 4 * e - g + t * (3 * (b - e) + g - a))); };
    const G = this.scMap; for (let i = 0; i < N; i++) { const [f, p, q, m, w] = G[i], v = get(p, f, w); out[i] = (m ? v + (get(q, f, w) - v) * m : v) + 13.56; } // 13.56 dB undoes the window and one-sided scaling, so a full-scale tone reads 0
  }
  read(dt, o) {
    this.t += dt; const { bands, raw, prev, wave } = this; prev.set(raw); let lift = 0;
    if (this.kind && this.an) {
      const { fd, td, edges } = this; this.an.getFloatFrequencyData(fd); this.an.getFloatTimeDomainData(td);
      let top = -120;
      for (let i = 0; i < BANDS; i++) {
        const a = edges[i], b = edges[i + 1]; let v;
        if (b - a < 1.5) { const m = (a + b) / 2, k = Math.floor(m), f = m - k; v = fd[k] * (1 - f) + fd[k + 1] * f; }
        else { v = -200; for (let k = Math.ceil(a); k < b && k < 1024; k++) v = Math.max(v, fd[k]); }
        raw[i] = isFinite(v) ? v + (i / BANDS) * 20 : -200; top = Math.max(top, raw[i]);
      }
      // Automatic level: follow the loudest band down slowly and up fast, but never far enough to amplify a silent room.
      this.peak = top > this.peak ? this.peak + (top - this.peak) * Math.min(1, dt * 8) : Math.max(-68, this.peak - dt * 2.5);
      const gain = Math.log2(o.sens) * 14;
      for (let i = 0; i < BANDS; i++) raw[i] = Math.pow(clamp((raw[i] - this.peak + 42 + gain) / 44, 0, 1.25), 1.7);
      let m = 1e-3; for (let i = 0; i < 1024; i++) m = Math.max(m, Math.abs(td[i]));
      this.wm = Math.max(m, (this.wm || m) * (1 - dt)); const wg = Math.min(o.sens / this.wm, 40);
      let z = 0; while (z < 800 && !(td[z] <= 0 && td[z + 1] > 0)) z++;
      for (let i = 0; i < WAVE; i++) wave[i] = td[z + i * 4] * wg;
      this.quiet = m < .002 ? this.quiet + dt : 0;
    } else {
      // Nothing connected yet: a slow made-up pulse keeps the picture alive.
      const t = this.t, k = Math.exp(-((t * 1.6) % 1) * 5);
      for (let i = 0; i < BANDS; i++) { const x = i / BANDS; raw[i] = clamp(.12 + .55 * k * Math.exp(-x * 7) + .3 * Math.pow(.5 + .5 * Math.sin(x * 19 + t * 1.3) * Math.sin(x * 7 - t * .9), 2)) * o.sens; }
      for (let i = 0; i < WAVE; i++) wave[i] = .5 * Math.sin(i * .07 + t * 3) * Math.sin(i * .021 - t) + .2 * Math.sin(i * .19 + t * 5);
      this.quiet = 0;
    }
    for (let i = 0; i < BANDS; i++) {
      if (i < 14) raw[i] *= 1 + (o.bass - 1) * (1 - i / 14);
      lift += Math.max(0, raw[i] - prev[i]) * (i < 12 ? 3 : .6);
      const rate = raw[i] > bands[i] ? 40 - 30 * o.smooth : 14 * (1 - o.smooth) + 1.5;
      bands[i] += (raw[i] - bands[i]) * (1 - Math.exp(-dt * rate));
    }
    const avg = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += bands[i]; return s / (b - a); };
    this.bass = avg(1, 14); this.mid = avg(16, 40); this.treb = avg(42, 62); this.level = avg(0, BANDS);
    lift *= Math.min(2, .0167 / Math.max(dt, .004));
    const mean = this.flux.reduce((a, b) => a + b, 0) / (this.flux.length || 1);
    this.flux.push(lift); if (this.flux.length > 70) this.flux.shift();
    this.sinceBeat += dt; this.sinceDrop += dt;
    this.hit = lift > .7 / o.beat + mean * (1 + 1.1 / o.beat) && this.sinceBeat > (o.calm ? .5 : .3) && this.quiet < .3;
    if (this.hit) { this.sinceBeat = 0; this.beat = 1; } else this.beat *= Math.exp(-dt * 5);
    this.drop = this.hit && this.sinceDrop > 12 && this.level > this.slow * 1.3 + .06; if (this.drop) this.sinceDrop = 0;
    this.slow += (this.level - this.slow) * Math.min(1, dt * .35);
  }
}
