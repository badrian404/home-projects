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
    this.onEnd = () => {}; this.bpm = 118; this.taps = []; this.at0 = 0;
    this.files = []; this.fileAt = 0; this.onAudio = () => {}; this.audio = this.newAudio();
  }
  newAudio() {
    const a = new Audio(); a.controls = true; a.addEventListener('ended', () => this.files.length && this.playFile((this.fileAt + 1) % this.files.length).catch(() => {}));
    a.addEventListener('play', () => this.onAudio('play')); a.addEventListener('error', () => this.onAudio('error')); return a;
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
  // Tap the beat: no microphone, no speakers, no audio engine at all. The visuals follow a made-up band at the tapped tempo.
  async tapMode() { this.stop(); if (this.audio.src) { this.audio.removeAttribute('src'); this.audio.load(); } if (this.ctx) { const c = this.ctx; this.ctx = this.an = this.an2 = this.elNode = null; try { await c.close(); } catch (e) {} this.audio = this.newAudio(); } this.kind = 'tap'; this.at0 = this.t; }
  tap(now = performance.now() / 1000) {
    const l = this.taps; const gap = now - l[l.length - 1]; if (gap < .15 && gap >= 0) return; if (l.length && !(gap > 0 && gap < 2.2)) l.length = 0; l.push(now); if (l.length > 9) l.shift();
    if (l.length > 1) { let b = 60 * (l.length - 1) / (now - l[0]); while (b > 190) b /= 2; while (b < 55) b *= 2; this.bpm = b; }
    // Keep the bar count, but line the beat up with the finger.
    this.at0 = this.t - Math.round((this.t - this.at0) * this.bpm / 60) * 60 / this.bpm;
  }
  band(x) {
    const b = Math.max(0, (this.t - this.at0) * this.bpm / 60), n = Math.floor(b), p = b - n, e8 = Math.floor(b * 2), p8 = b * 2 - e8, s16 = Math.floor(b * 4), p16 = b * 4 - s16, bar = Math.floor(n / 4), part = Math.floor(n / 32) % 4;
    const rnd = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); }, bump = (c, w) => Math.exp(-Math.pow((x - c) / w, 2)), calm = part === 2 && n % 32 < 24;
    let v = .05 + .03 * Math.sin(x * 40 + b);
    if (!calm) v += 1.05 * Math.exp(-p * 5.5) * Math.exp(-x * 9);
    if (n % 2 && !calm) v += .75 * Math.exp(-p * 9) * (bump(.55, .22) + .4 * bump(.25, .06));
    v += (e8 % 2 ? .6 : .25) * Math.exp(-p8 * 7) * bump(.9, .1);
    const root = .13 + [0, .025, .055, .04][bar % 4]; v += .7 * Math.exp(-p8 * 1.8) * bump(root, .022) + .4 * bump(root + .11, .014) * Math.exp(-p8 * 2);
    for (let h = 0; h < 4; h++) v += (.5 - h * .09) * Math.exp(-p16 * 1.1) * bump(root + .24 + Math.floor(rnd(s16 % 16 + bar % 2 * 16) * 7) * .024 + h * .083, .011) * (part ? 1 : .7);
    for (let c = 0; c < 3; c++) v += .24 * (.6 + .4 * Math.sin(b * .4 + c)) * bump(root + .2 + c * .047, .013);
    if (n % 32 >= 28) v += (n % 32 - 28 + p) / 4 * .5 * bump(.7, .25) * (.6 + .4 * Math.exp(-p16 * 3));
    return clamp(v, 0, 1.2);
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
    if (this.kind === 'tap') { for (let i = 0; i < FINE; i++) fine[i] = this.band(i / FINE) * Math.min(1.5, o.sens) * (.93 + .14 * Math.random()); return; }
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
  read(dt, o) {
    this.t += dt; const { bands, raw, prev, wave } = this; prev.set(raw); let lift = 0;
    if (this.kind === 'tap') {
      const t = this.t; for (let i = 0; i < BANDS; i++) raw[i] = this.band(i / BANDS) * o.sens;
      const k = .35 + .65 * raw[1]; for (let i = 0; i < WAVE; i++) wave[i] = k * (.6 * Math.sin(i * .05 + t * 4) + .3 * Math.sin(i * .13 - t * 7) + .15 * Math.sin(i * .37 + t * 11)); this.quiet = 0;
    } else if (this.kind && this.an) {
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
