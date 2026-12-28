// Spectrum Lab: a measuring view instead of a 3D scene. Live level graph on top, scrolling spectrogram below.
// History is kept for the whole 20 Hz to 20 kHz range, so changing the range also redraws what already went by.
import * as T from 'three';
export const F0 = 20, F1 = 20000, DB0 = -150;
const ROWS = 2048, RATE = 60, L = Math.log(F1 / F0), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = f => { const m = Math.round(69 + 12 * Math.log2(f / 440)); return NOTES[(m % 12 + 12) % 12] + (Math.floor(m / 12) - 1); };
export const hz = f => f >= 10000 ? (f / 1000).toFixed(2) + ' kHz' : f >= 1000 ? Math.round(f).toLocaleString('en-US') + ' Hz' : f.toFixed(f < 100 ? 1 : 0) + ' Hz';

export class Scope {
  constructor(gl, canvas, cols, get) {
    Object.assign(this, { gl, cv: canvas, g: canvas.getContext('2d'), N: cols, get, head: 0, acc: 0, paused: false, mark: null, hover: null, top: 60 });
    this.live = new Float32Array(cols).fill(DB0); this.avg = this.live.slice(); this.peak = this.live.slice(); this.row = new Uint16Array(cols);
    const F = { format: T.RedFormat, type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    this.rowT = new T.DataTexture(this.row, cols, 1, T.RedFormat, T.HalfFloatType); this.rowT.minFilter = this.rowT.magFilter = T.NearestFilter;
    this.rt = new T.WebGLRenderTarget(cols, ROWS, { ...F, depthBuffer: false, wrapT: T.RepeatWrapping, generateMipmaps: false });
    const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', quad = m => { const s = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); return s; };
    this.cam = new T.Camera();
    this.copy = quad(new T.ShaderMaterial({ uniforms: { t: { value: this.rowT } }, vertexShader: VS, fragmentShader: 'uniform sampler2D t;varying vec2 vUv;void main(){gl_FragColor=vec4(texture2D(t,vec2(vUv.x,.5)).r,0.,0.,1.);}', depthTest: false, depthWrite: false }));
    this.u = { t: { value: this.rt.texture }, uPal: { value: null }, uRect: { value: new T.Vector4() }, uF: { value: new T.Vector3() }, uDb: { value: new T.Vector2() }, uHead: { value: 0 }, uSpan: { value: 1 }, uPx: { value: new T.Vector2() }, uMap: { value: 0 }, uHue: { value: 0 }, uFade: { value: 1 }, uGam: { value: 1 } };
    this.view = quad(new T.ShaderMaterial({ uniforms: this.u, vertexShader: VS, depthTest: false, depthWrite: false, fragmentShader: `
      uniform sampler2D t,uPal;uniform vec4 uRect;uniform vec3 uF;uniform vec2 uDb,uPx;uniform float uHead,uSpan,uMap,uHue,uFade,uGam;varying vec2 vUv;
      float col(float x){float f=uF.z>.5?mix(uF.x,uF.y,x):uF.x*pow(uF.y/uF.x,x);return log(f/${F0}.)/${L.toFixed(6)};}
      vec3 heat(float v){vec3 a[8];a[0]=vec3(0.,.004,.02);a[1]=vec3(.03,.10,.16);a[2]=vec3(.13,.21,.38);a[3]=vec3(.34,.27,.60);a[4]=vec3(.66,.34,.65);a[5]=vec3(.88,.47,.56);a[6]=vec3(.97,.74,.52);a[7]=vec3(1.,.99,.86);float p=v*7.;int i=int(min(6.,floor(p)));return mix(a[i],a[i+1],p-float(i));}
      vec3 map(float v){if(uMap<.5)return heat(v);if(uMap>1.5){vec3 c=clamp(abs(fract(.72-v*.78+vec3(0.,.6667,.3333))*6.-3.)-1.,0.,1.);return c*smoothstep(0.,.22,v)+smoothstep(.92,1.,v)*.8;}
        vec3 c=pow(max(texture2D(uPal,vec2(v*.62+uHue,.5)).rgb,0.),vec3(.4545));return mix(c*smoothstep(0.,.55,v),vec3(1.),smoothstep(.82,1.,v)*.85);}
      float val(float s){return pow(clamp((s*${-DB0}.+(${DB0}.)-uDb.x)/(uDb.y-uDb.x),0.,1.),uGam);}
      void main(){vec2 p=(vUv-uRect.xy)/(uRect.zw-uRect.xy);vec3 c=vec3(0.);
        if(p.y>=0.&&p.y<=1.){if(p.x>=0.&&p.x<=1.){float v=0.;for(int j=0;j<2;j++){float age=((1.-p.y)+(float(j)-.5)*.5*uPx.y)*uSpan;float y=(uHead-1.5-max(age,0.))/${ROWS}.;float m=0.;for(int i=0;i<5;i++)m=max(m,texture2D(t,vec2(col(p.x+(float(i)-2.)*.2*uPx.x),y)).r);v+=m*.5;}c=map(val(v));}
          else if(p.x<0.&&vUv.x>uRect.x-uRect.x*.17)c=map(p.y);}
        gl_FragColor=vec4(c*uFade,1.);}` }));
  }
  layout() {
    const w = innerWidth, h = innerHeight, small = w < 700, gut = small ? 44 : 58, { p } = this.get(), top = this.top, bot = h, axis = 30, H = bot - top - axis, gh = Math.round(H * p.pSplit);
    return { w, h, small, x0: gut, x1: w - (small ? 6 : 14), y0: top, y1: top + gh, s0: top + gh + axis, s1: bot };
  }
  range() { const { S } = this.get(); return [S.fLo, S.fHi, S.fLin]; }
  setRange(lo, hi) { const { S, save } = this.get(); lo = clamp(lo, F0, F1 / 1.03); hi = clamp(hi, lo * 1.03, F1); S.fLo = lo; S.fHi = hi; save(); this.onRange?.(); }
  fOf(px) { const l = this.layout(), [a, b, lin] = this.range(), u = clamp((px - l.x0) / (l.x1 - l.x0), 0, 1); return lin ? a + (b - a) * u : a * Math.pow(b / a, u); }
  xOf(f) { const l = this.lay, [a, b, lin] = this.range(); return l.x0 + (l.x1 - l.x0) * (lin ? (f - a) / (b - a) : Math.log(f / a) / Math.log(b / a)); }
  zoom(k, px) { const [a, b, lin] = this.range(), f = this.fOf(px); if (lin) this.setRange(f - (f - a) / k, f + (b - f) / k); else this.setRange(f * Math.pow(a / f, 1 / k), f * Math.pow(b / f, 1 / k)); }
  pan(dx) { const l = this.layout(), [a, b, lin] = this.range(), u = -dx / (l.x1 - l.x0); if (lin) { let d = (b - a) * u; d = clamp(d, F0 - a, F1 - b); this.setRange(a + d, b + d); } else { let q = Math.pow(b / a, u); q = clamp(q, F0 / a, F1 / b); this.setRange(a * q, b * q); } }
  at(arr, f) { const c = clamp(Math.log(f / F0) / L, 0, 1) * (this.N - 1), i = Math.min(this.N - 2, Math.floor(c)); return arr[i] + (arr[i + 1] - arr[i]) * (c - i); }
  // Forget everything, so a new source does not scroll in above the old one.
  reset() {
    for (const a of [this.live, this.avg, this.peak]) a.fill(DB0); this.top1 = null; const { gl, rt } = this, c = new T.Color(), al = gl.getClearAlpha(); gl.getClearColor(c);
    rt.scissorTest = false; rt.viewport.set(0, 0, this.N, ROWS); gl.setRenderTarget(rt); gl.setClearColor(0, 1); gl.clear(true, false, false); gl.setRenderTarget(null); gl.setClearColor(c, al);
  }
  clearPeaks() { this.peak.set(this.avg); }
  step(dt, snd) {
    if (this.paused) return; const { p } = this.get(), { N, live, avg, peak, row } = this;
    const [, hi] = this.range(); snd.readScope(live, p.pFocus + (hi <= 600 ? 1 : 0)); // looking only at bass: favour pitch
    const k = p.pAvg > .01 ? 1 - Math.exp(-dt / (p.pAvg * .5)) : 1, fall = p.pFall * dt;
    for (let i = 0; i < N; i++) { avg[i] += (live[i] - avg[i]) * k; peak[i] = Math.max(live[i], peak[i] - fall); row[i] = T.DataUtils.toHalfFloat(clamp((live[i] - DB0) / -DB0, 0, 1.1)); }
    this.acc += dt * RATE; let n = Math.min(8, Math.floor(this.acc)); this.acc -= Math.floor(this.acc); if (!n) return;
    this.rowT.needsUpdate = true; const { gl, rt } = this, ac = gl.autoClear; gl.autoClear = false; rt.scissorTest = true;
    while (n--) { rt.viewport.set(0, this.head, N, 1); rt.scissor.set(0, this.head, N, 1); gl.setRenderTarget(rt); gl.render(this.copy, this.cam); this.head = (this.head + 1) % ROWS; }
    gl.setRenderTarget(null); gl.autoClear = ac;
  }
  draw(fade, pal) {
    const l = this.lay = this.layout(), { p, S } = this.get(), u = this.u, [lo, hi, lin] = this.range();
    u.uRect.value.set(l.x0 / l.w, 1 - l.s1 / l.h, l.x1 / l.w, 1 - l.s0 / l.h); u.uF.value.set(lo, hi, lin ? 1 : 0); u.uDb.value.set(p.pLow, Math.max(p.pLow + 10, p.pHigh)); u.uHead.value = this.head + (this.paused ? 0 : this.acc);
    u.uSpan.value = p.pSecs * RATE; u.uPx.value.set(1 / ((l.x1 - l.x0) * devicePixelRatio), 1 / Math.max(1, l.s1 - l.s0) / devicePixelRatio); u.uMap.value = S.rain ? 2 : S.pal === 'Auto' ? 0 : 1; u.uPal.value = pal; u.uHue.value = S.hue; u.uFade.value = fade; u.uGam.value = p.pCon;
    this.gl.setRenderTarget(null); this.gl.render(this.view, this.cam); this.lines(l, p, lo, hi, lin, fade);
  }
  ticks(lo, hi, lin, px) {
    const out = [];
    if (lin || hi / lo < 5) { const raw = (hi - lo) / (px / 74), m = Math.pow(10, Math.floor(Math.log10(raw))), s = m * [1, 2, 5, 10].find(v => v * m >= raw); for (let f = Math.ceil(lo / s) * s; f <= hi; f += s) { out.push([f, 1]); } for (let f = Math.ceil(lo / s * 5) * s / 5; f <= hi; f += s / 5) out.push([f, 0]); }
    else for (let d = 10; d <= 10000; d *= 10) for (let i = 1; i < 10; i++) { const f = d * i; if (f >= lo && f <= hi) out.push([f, i === 1 ? 2 : i === 2 || i === 3 || i === 5 ? 1 : 0]); }
    return out;
  }
  lines(l, p, lo, hi, lin, fade) {
    const r = Math.min(3, devicePixelRatio), { cv, g } = this, W = Math.round(l.w * r), Hh = Math.round(l.h * r); if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, l.w, l.h); g.globalAlpha = fade; const font = l.small ? 12 : 13; g.font = `${font}px system-ui, sans-serif`;
    const dH = Math.max(p.pLow + 10, p.pHigh), Y = d => l.y0 + (dH - d) / (dH - p.pLow) * (l.y1 - l.y0), hair = v => Math.round(v * r) / r + .5 / r;
    // Level grid
    const gap = (l.y1 - l.y0) / (dH - p.pLow) * 10, ds = gap > 24 ? 10 : 20; g.textAlign = 'right'; g.textBaseline = 'middle'; g.lineWidth = 1 / r;
    for (let d = Math.floor(dH / 5) * 5; d >= p.pLow; d -= 5) { const y = hair(Y(d)), big = d % ds === 0; g.strokeStyle = big ? '#4a4f5c' : '#23262f'; g.beginPath(); g.moveTo(l.x0, y); g.lineTo(l.x1, y); g.stroke(); if (big && y > l.y0 + 6 && y < l.y1 - 4) { g.fillStyle = '#a9b2c6'; g.fillText(d + (d === Math.floor(dH / ds) * ds ? ' dB' : ''), l.x0 - 7, y); } }
    // Frequency grid
    const tk = this.ticks(lo, hi, lin, l.x1 - l.x0); g.textAlign = 'center'; const used = [];
    for (const [f, k] of tk) { const x = hair(this.xOf(f)); g.strokeStyle = k ? '#4a4f5c' : '#23262f'; g.beginPath(); g.moveTo(x, l.y0); g.lineTo(x, l.y1); g.stroke(); }
    const step = tk.length > 1 && (lin || hi / lo < 5) ? 1 : 0;
    for (const want of [2, 1]) for (const [f, k] of tk) if (k === want) { const t = f >= 1000 ? +(f / 1000).toFixed(step ? 3 : 1) + 'k' : +f.toFixed(1) + '', w = g.measureText(t).width / 2 + 7, x = this.xOf(f); if (x - w < l.x0 - 10 || x + w > l.x1 + 4 || used.some(q => Math.abs(q[0] - x) < q[1] + w)) continue; used.push([x, w]); g.fillStyle = '#c5ccdb'; g.fillText(t, x, l.y1 + 15); }
    // Curves: every pixel shows the loudest value it covers, so narrow tones never disappear
    const n = Math.round((l.x1 - l.x0) * r), idx = i => { const u = i / n, f = lin ? lo + (hi - lo) * u : lo * Math.pow(hi / lo, u); return Math.log(f / F0) / L * (this.N - 1); };
    const curve = (a, color, fill) => { g.save(); g.beginPath(); g.rect(l.x0, l.y0, l.x1 - l.x0, l.y1 - l.y0); g.clip(); g.beginPath(); let c = idx(0); for (let i = 0; i <= n; i++) { const e = idx(i + 1); let v; if (e - c < 1) { const q = Math.min(this.N - 2, Math.floor(c)); v = a[q] + (a[q + 1] - a[q]) * (c - q); } else { v = DB0; for (let q = Math.floor(c); q < e && q < this.N; q++) v = Math.max(v, a[q]); } const x = l.x0 + i / r, y = Y(v); i ? g.lineTo(x, y) : g.moveTo(x, y); c = e; }
      g.strokeStyle = color; g.lineWidth = 1.4; g.lineJoin = 'round'; g.stroke(); if (fill) { g.lineTo(l.x1, l.y1); g.lineTo(l.x0, l.y1); g.closePath(); g.fillStyle = fill; g.fill(); } g.restore(); };
    curve(this.peak, '#ff3b62'); curve(this.avg, '#ffd21f', 'rgba(255,210,31,.10)');
    // Time scale beside the spectrogram
    const sh = l.s1 - l.s0, ss = [1, 2, 5, 10].find(v => v / p.pSecs * sh > 42) || 10; g.textAlign = 'right'; g.fillStyle = '#a9b2c6'; for (let t = 0; t < p.pSecs; t += ss) { const y = l.s0 + t / p.pSecs * sh; if (y > l.s1 - 10) break; g.fillText(t ? t + ' s' : 'now', l.x0 - 14, y + (t ? 0 : 7)); }
    // Readouts: the strongest tone in view, and the frequency under the pointer or the last tap
    let best = -1, bv = DB0; const a0 = Math.ceil(idx(0)), a1 = Math.floor(idx(n)); for (let i = Math.max(1, a0); i < Math.min(this.N - 1, a1); i++) if (this.avg[i] > bv) { bv = this.avg[i]; best = i; }
    if (best > 0) { const a = this.avg[best - 1], c = this.avg[best + 1], d = clamp((a - c) / (2 * (a - 2 * bv + c) || 1), -.5, .5); this.top1 = [F0 * Math.exp((best + d) / (this.N - 1) * L), bv]; }
    const tag = (f, d, color, name, full) => { const x = this.xOf(f), y = clamp(Y(d), l.y0, l.y1); if (x < l.x0 - 1 || x > l.x1 + 1) return null; g.strokeStyle = color; g.lineWidth = 1.5; if (full) { g.globalAlpha = fade * .8; g.beginPath(); g.moveTo(hair(x), l.y0); g.lineTo(hair(x), l.y1); g.moveTo(hair(x), l.s0); g.lineTo(hair(x), l.s1); g.stroke(); g.globalAlpha = fade; } g.beginPath(); g.arc(x, y, 6, 0, 7); g.stroke();
      const t = `${name}${hz(f)}  ${noteName(f)}  ${d.toFixed(0)} dB`; g.font = `600 ${font + 1}px system-ui, sans-serif`; const w = g.measureText(t).width + 16; return { t, w, x: clamp(x - w / 2, l.x0 + 4, l.x1 - w - 4), y, color }; };
    const box = (b, y) => { g.fillStyle = 'rgba(8,10,17,.88)'; g.beginPath(); g.roundRect(b.x, y, b.w, 25, 7); g.fill(); g.strokeStyle = b.color; g.lineWidth = 1; g.stroke(); g.fillStyle = b.color; g.textAlign = 'left'; g.fillText(b.t, b.x + 8, y + 13); };
    if (this.top1 && bv > p.pLow + 6) { const b = tag(this.top1[0], this.top1[1], '#ffd21f', ''); if (b) box(b, clamp(b.y - 38, l.y0 + 34, l.y1 - 30)); }
    const m = this.hover ?? this.mark; if (m) { const b = tag(m, this.at(this.avg, m), '#4cc9ff', '', 1); if (b) box(b, l.y0 + 5); }
    g.globalAlpha = 1;
  }
}
