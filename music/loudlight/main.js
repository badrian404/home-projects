import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sound, BANDS, ROWS, WAVE, FINE, FROWS } from './audio.js?v=8';
import { Scope, F0, F1 } from './scope.js?v=8';
import { scenes, kit } from './scenes.js?v=8';

const $ = id => document.getElementById(id);
const el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
// The Tesla browser names itself. ?car in the address forces the car screen, ?car=0 turns it off.
const carQ = new URLSearchParams(location.search).get('car'), car = carQ !== null ? carQ !== '0' : /Tesla\/\d|TESLA_AUTO|QtCarBrowser/.test(navigator.userAgent);
const phone = car || matchMedia('(pointer: coarse)').matches, still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- Settings ----
const PALS = { Sunset: 'ff2e63 ff7b2e ffd166 c2347f', Neon: '00f0ff 7a3cff ff2bd6 2b6bff', Aurora: '19ffa3 13b5ff 6b4dff 1be7c0', Ember: 'ff3b0a ffb000 fff0b0 a50f2d', Ocean: '0a5cff 00d0ff b8fff2 0a8fb8', Candy: 'ff7ac6 ffd27a 8affc1 8ab6ff', Rainbow: 'ff2d2d ffb52d 6dff2d 2dffe0 3f5bff e02dff', Toxic: 'b6ff00 00ff85 f2ff5e 0fa958', Royal: '6a00ff c300ff ffc34d 3015c9', Ice: 'dff6ff 7cc7ff 4c7dff a8f0ff', Rose: 'ff4d6d ffc2d1 ff8fab c9184a', Copper: 'ff9e5e 2ec4b6 ffe0b5 14746f', Vapor: 'ff71ce 01cdfe 05ffa1 b967ff', Mono: 'ffffff 8d99ae edf2f4 6c757d', Festival: '19d3e6 3f7bff 9a4dff ff4fb8 ff8a2b 19d3a2', 'Oil slick': 'e86bd0 f2c45a 4fd1b5 4b7bff 9a5bff', Reef: '35f0a0 2fc3ff 8a6bff ff7a6b 4dffcf b06bff' };
const G = [ // key, label, min, max, default, step, tab, heading
  ['bloom', 'Glow', 0, 2, .8, .05, 'Look', 'Effects'], ['trails', 'Trails', 0, .97, .35, .01, 'Look'], ['aberr', 'Color split', 0, 2, .3, .05, 'Look'], ['bright', 'Brightness', .3, 2, 1, .05, 'Look'], ['flash', 'Beat flash', 0, 1, .15, .05, 'Look'],
  ['speed', 'Motion speed', .1, 3, 1, .05, 'Look', 'Motion and camera'], ['orbit', 'Camera orbit', -4, 4, 1, .1, 'Look'], ['zoom', 'Zoom', .4, 2.5, 1, .05, 'Look'], ['punch', 'Camera punch on beats', 0, 2, .6, .05, 'Look'],
  ['sens', 'Sensitivity', .3, 3, 1, .05, 'Sound', 'Response'], ['bass', 'Bass boost', 0, 2.5, 1.1, .05, 'Sound'], ['smooth', 'Smoothness', 0, .95, .4, .05, 'Sound'], ['beat', 'Beat sensitivity', .4, 2.5, 1, .05, 'Sound']
];
const SEL = {
  rain: ['Rainbow colors', 0, [[0, 'Off'], [1, 'Sweep across'], [2, 'Rings from the middle'], [3, 'Spinning wheel'], [4, 'By brightness']]],
  mirror: ['Mirror', 0, [[0, 'Off'], [1, 'Left and right'], [2, 'Four corners'], [5, 'Kaleidoscope 5'], [6, 'Kaleidoscope 6'], [8, 'Kaleidoscope 8'], [12, 'Kaleidoscope 12']]],
  auto: ['Change visual', 0, [[0, 'Only when I choose'], [15, 'Every 15 seconds'], [30, 'Every 30 seconds'], [60, 'Every minute'], [180, 'Every 3 minutes'], [-1, 'On big drops in the music']]],
  res: ['Sharpness', 0, [[0, 'Automatic'], [.5, 'Fastest'], [.75, 'Balanced'], [1, 'Sharp'], [2, 'Sharpest']]],
  detail: ['Particle and mesh detail', phone ? .6 : 1, [[.4, 'Low'], [.6, 'Medium'], [1, 'High'], [1.6, 'Ultra']]]
};
const defaults = () => ({ ...Object.fromEntries(G.map(g => [g[0], g[4]])), ...Object.fromEntries(Object.entries(SEL).map(([k, s]) => [k, s[1]])), pal: 'Auto', rainMix: 1, rainN: 1.2, v: 2, fLo: 20, fHi: 20000, fLin: false, hue: 0, cycle: .3, shuffle: true, autoLook: false, calm: still, per: {}, last: scenes[0].id });
let S = defaults();
try { const s = JSON.parse(localStorage.getItem('loudlight') || '{}'); if (!s.v) { delete s.pal; delete s.hue; } S = { ...S, ...s, v: 2 }; if (!PALS[S.pal]) S.pal = 'Auto'; } catch (e) {}
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('loudlight', JSON.stringify(S)); } catch (e) {} }, 300); };

// ---- Renderer ----
let gl;
try { gl = new T.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance', antialias: false }); }
catch (e) { $('start').querySelector('.lede').textContent = 'This browser could not start 3D graphics (WebGL). Try turning on hardware acceleration, or use another browser.'; $('start').querySelector('.src').hidden = true; throw e; }
gl.toneMapping = T.ACESFilmicToneMapping;
const stage = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .05, 400); stage.background = new T.Color(0);
const half = (w, h, wrap) => { const t = new T.DataTexture(new Uint16Array(w * h), w, h, T.RedFormat, T.HalfFloatType); t.minFilter = t.magFilter = T.LinearFilter; t.wrapT = wrap || T.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
const spec = half(BANDS, 1), histT = half(BANDS, ROWS, T.RepeatWrapping), waveT = half(WAVE, 1), fineT = half(FINE, FROWS, T.RepeatWrapping), palT = new T.DataTexture(new Uint16Array(256 * 4), 256, 1, T.RGBAFormat, T.HalfFloatType);
palT.wrapS = T.RepeatWrapping; palT.minFilter = palT.magFilter = T.LinearFilter;
const U = {}; for (const k of ['Time', 'Flow', 'Bass', 'Mid', 'Treb', 'Level', 'Beat', 'Row', 'Px', 'Hue', 'Kick', 'Spd']) U['u' + k] = { value: 0 };
Object.assign(U, { uSpec: { value: spec }, uHist: { value: histT }, uWave: { value: waveT }, uFine: { value: fineT }, uFRow: { value: 0 }, uPal: { value: palT }, uCamP: { value: new T.Vector3() }, uCamR: { value: new T.Matrix3() }, uFov: { value: new T.Vector2() } });
const H = T.DataUtils.toHalfFloat;
function setPalette() {
  const cs = (PALS[S.pal] || PALS[scenes[at].cam.pal]).split(' ').map(h => new T.Color('#' + h)), c = new T.Color(), d = palT.image.data;
  for (let i = 0; i < 256; i++) { const x = i / 256 * cs.length, k = Math.floor(x); let f = x - k; f = f * f * (3 - 2 * f); c.copy(cs[k]).lerp(cs[(k + 1) % cs.length], f); d.set([H(c.r), H(c.g), H(c.b), H(1)], i * 4); }
  palT.needsUpdate = true;
}

const comp = new EffectComposer(gl, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: phone ? 0 : 4 }));
const after = new AfterimagePass(.5), bloom = new UnrealBloomPass(new T.Vector2(4, 4), .6, .42, .12);
const fx = new ShaderPass(new T.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, uM: { value: 0 }, uAsp: { value: 1 }, uAb: { value: 0 }, uFl: { value: new T.Vector3() }, uFade: { value: 1 }, uBr: { value: 1 }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uM,uAsp,uAb,uFade,uBr,uT;uniform vec3 uFl;varying vec2 vUv;
    vec2 fold(vec2 p){if(uM<.5)return p;if(uM<1.5)return vec2(abs(p.x),p.y);if(uM<2.5)return abs(p);float a=atan(p.y,p.x)+uT*.05,s=6.2831853/uM;a=abs(mod(a,s)-s*.5);return vec2(cos(a),sin(a))*length(p);}
    vec3 tex(vec2 p){p.x/=uAsp;p=abs(mod(p+.5,2.)-1.);return texture2D(tDiffuse,1.-p).rgb;}
    void main(){vec2 p=(vUv-.5)*vec2(uAsp,1.);float r=length(p);p*=1.+(1.-uFade)*.35;p=fold(p);vec2 d=p*uAb*.012*(.3+r);vec3 c=uAb<.01?tex(p):vec3(tex(p+d).r,tex(p).g,tex(p-d).b);
    c=c*uBr*(1.-.28*r*r)+uFl*(1.-r*.6);gl_FragColor=vec4(max(c,0.)*uFade*uFade,1.);}`
}));
// One broken pixel (NaN or infinity) would be spread into big white blocks by the glow and kept by the trails, so drop them first.
const clean = new ShaderPass(new T.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uMode: { value: 0 }, uMix: { value: 1 }, uN: { value: 1 }, uT: { value: 0 }, uAsp: { value: 1 }, uB: { value: 0 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  // Rainbow mode recolors the finished picture, so it works on every visual: brightness and highlights stay, only the hue changes.
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uMode,uMix,uN,uT,uAsp,uB;varying vec2 vUv;
    vec3 rainbow(vec3 c){float v=max(c.r,max(c.g,c.b));if(v<1e-5)return c;float lo=min(c.r,min(c.g,c.b)),s=(v-lo)/v;float l=dot(c,vec3(.3,.5,.2));l=l/(1.+l);vec2 p=(vUv-.5)*vec2(uAsp,1.);float h;
      if(uMode<1.5)h=(p.x+p.y*.45)*.62;else if(uMode<2.5)h=length(p)*1.15-uB*.08;else if(uMode<3.5)h=atan(p.y,p.x)/6.2831853*max(1.,floor(uN+.5))/uN;else h=l*1.1;h=h*uN+l*.18-uT;
      vec3 r=clamp(abs(fract(h+vec3(0.,.6667,.3333))*6.-3.)-1.,0.,1.);r=r*r*(3.-2.*r);r/=.55+.45*dot(r,vec3(.45,1.,.35));float sat=mix(s,1.,.45)*(1.-.55*smoothstep(1.2,4.,v));return mix(vec3(v)*.85,r*v,sat);}
    float ok(float x){return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u?0.:clamp(x,0.,40.);}
    void main(){vec4 c=texture2D(tDiffuse,vUv);vec3 o=vec3(ok(c.r),ok(c.g),ok(c.b));if(uMode>.5)o=mix(o,rainbow(o),uMix);gl_FragColor=vec4(o,1.);}` }));
comp.addPass(new RenderPass(stage, cam)); comp.addPass(clean); comp.addPass(after); comp.addPass(bloom); comp.addPass(fx); comp.addPass(new OutputPass());

let scale = 1; const scaleFor = {};
function size() {
  const w = innerWidth, h = innerHeight, r = S.res ? Math.min(devicePixelRatio, 3) * Math.min(1, S.res) * (S.res > 1 ? 1.25 : 1) : (cur?.s.cam.flat ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1.75) * scale);
  gl.setPixelRatio(r); gl.setSize(w, h, false); comp.setPixelRatio(r); comp.setSize(w, h);
  cam.aspect = w / h; fx.uniforms.uAsp.value = w / h;
}
addEventListener('resize', size);

// ---- Spectrum Lab ----
const flat = () => !!cur?.s.cam.flat, scope = new Scope(gl, $('scope'), phone ? 2048 : 4096, () => ({ S, save, p: Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.value])) }));
const BANDSET = [['All', 20, 20000], ['Bass', 20, 250], ['Voice', 80, 4000], ['Mids', 250, 4000], ['Highs', 4000, 20000], ['Birds', 1000, 10000]];
function labUI() {
  $('lab').hidden = !flat(); $('scope').hidden = !flat(); if (!flat()) return; const r = v => Math.round(v);
  if (document.activeElement !== $('fLo')) $('fLo').value = r(S.fLo); if (document.activeElement !== $('fHi')) $('fHi').value = r(S.fHi);
  [...$('bandset').children].forEach((b, i) => b.setAttribute('aria-pressed', r(S.fLo) === BANDSET[i][1] && r(S.fHi) === BANDSET[i][2]));
  $('fLin').replaceChildren(S.fLin ? 'Even' : 'Music', el('span', { textContent: '\u00a0scale' })); $('fLin').setAttribute('aria-label', S.fLin ? 'Even scale' : 'Music scale'); const pl = scope.paused ? 'Resume' : 'Pause'; $('fPause').setAttribute('aria-label', pl); $('fPause').lastElementChild.textContent = pl; $('fPause').querySelector('path').setAttribute('d', scope.paused ? 'M8 5l11 7-11 7z' : 'M8 5v14M16 5v14'); scope.top = $('lab').offsetTop + $('lab').offsetHeight + 8;
}
scope.onRange = labUI;
$('bandset').append(...BANDSET.map(([t, a, b]) => el('button', { textContent: t, onclick: () => scope.setRange(a, b) })));
const typed = () => { const a = +$('fLo').value, b = +$('fHi').value; if (a > 0 && b > 0) scope.setRange(Math.min(a, b), Math.max(a, b)); document.activeElement.blur(); labUI(); };
for (const i of ['fLo', 'fHi']) { $(i).onchange = typed; $(i).onfocus = e => e.target.select(); }
$('fLin').onclick = () => { S.fLin = !S.fLin; save(); labUI(); }; $('fPause').onclick = () => { scope.paused = !scope.paused; labUI(); }; $('fClear').onclick = () => { scope.clearPeaks(); scope.mark = null; };
addEventListener('resize', () => setTimeout(labUI, 60));
// ---- Scenes ----
let cur = null, at = 0, P = {}, look = { yaw: 0, pitch: 0, vy: 0, vp: 0, zoom: 1, drag: false }, spinT = 0;
const val = (s, p) => S.per[s.id]?.[p.k] ?? p.def;
function build() {
  const s = scenes[at];
  if (cur) { stage.remove(cur.k.group); cur.k.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
  P = Object.fromEntries(s.params.map(p => [p.k, { value: val(s, p) }]));
  const k = kit(U, P, S.detail); cur = { k, s, step: s.make(k) }; stage.add(k.group);
}
let next = null, fade = 0, shown = 0;
function go(i, quick) { next = (i + scenes.length) % scenes.length; if (quick) { swap(); fade = 1; } }
function swap() {
  at = next; next = null; const s = scenes[at]; setPalette(); build(); look.yaw = 0; look.pitch = 0; look.zoom = 1; spinT = 0; shown = 0; slowN = 0; after.uniforms.damp.value = 0;
  scale = scaleFor[s.id] || 1; size(); S.last = s.id; save(); history.replaceState(null, '', '#' + s.id);
  scope.paused = false; scope.hover = scope.mark = null; labUI(); $('visName').textContent = s.name; $('title').children[0].textContent = s.name; $('title').children[1].textContent = s.blurb;
  if ($('start').hidden) { $('title').classList.add('on'); clearTimeout(titleT); titleT = setTimeout(() => $('title').classList.remove('on'), 3800); }
  document.querySelectorAll('#grid button').forEach((b, i) => b.setAttribute('aria-current', i === at)); if (tab === 'Visual' || tab === 'Look') drawTab();
}
let titleT, slowN = 0;
const bag = []; const nextAuto = () => { if (!S.shuffle) return at + 1; if (!bag.length) bag.push(...[...scenes.keys()].filter(i => !scenes[i].cam.flat)); let i; do i = bag.splice(Math.floor(Math.random() * bag.length), 1)[0]; while (i === at && bag.length); return i === at ? at + 1 : i; };

// ---- Frame ----
const snd = new Sound(); let last = performance.now(), rowN = 0, rowAcc = 0, frames = 0, spent = 0;
function step(dt) {
  snd.read(dt, S);
  const calm = S.calm ? .4 : 1, sp = S.speed * (S.calm ? .6 : 1), sm = (u, v, r) => { U[u].value += (v - U[u].value) * (1 - Math.exp(-dt * r)); };
  U.uTime.value += dt * sp; U.uFlow.value += dt * sp * (.35 + 1.5 * snd.bass + 1.1 * snd.level); U.uSpd.value = sp;
  sm('uBass', Math.min(1.1, snd.bass), 24); sm('uMid', Math.min(1.1, snd.mid), 14); sm('uTreb', Math.min(1.1, snd.treb), 24); sm('uLevel', snd.level, 10); U.uBeat.value = snd.beat * calm;
  if (snd.drop) kick = 1; else if (snd.hit) kick = Math.max(kick, .22 + snd.bass * .3); kick *= Math.exp(-dt * 1.9); sm('uKick', kick * calm, 14);
  U.uHue.value = (S.hue + U.uTime.value * .02 * S.cycle * 2) % 1;
  for (let i = 0; i < BANDS; i++) spec.image.data[i] = H(Math.min(1.3, snd.bands[i]));
  for (let i = 0; i < WAVE; i++) waveT.image.data[i] = H(snd.wave[i]);
  spec.needsUpdate = waveT.needsUpdate = true;
  rowAcc += dt * 52; let n = Math.min(12, Math.floor(rowAcc)); rowAcc -= Math.floor(rowAcc); if (n) { while (n--) { rowN = (rowN + 1) % ROWS; histT.image.data.set(spec.image.data, rowN * BANDS); } histT.needsUpdate = true; }
  U.uRow.value = (rowN - .5 + rowAcc) / ROWS;
  if (cur.s.cam.fine) {
    snd.readFine(dt, S); fAcc += dt * 60 * sp; let m = Math.min(16, Math.floor(fAcc)); fAcc -= Math.floor(fAcc);
    if (m) { for (let i = 0; i < FINE; i++) fineRow[i] = H(Math.min(2, snd.fine[i])); while (m--) { fRow = (fRow + 1) % FROWS; fineT.image.data.set(fineRow, fRow * FINE); } fineT.needsUpdate = true; }
    U.uFRow.value = (fRow - .5 + fAcc) / FROWS;
  }
  if (flat()) { scope.step(dt, snd); return; }
  if (cur.step) cur.step(dt * sp, snd);
  // Camera
  const c = cur.s.cam, a = cam.aspect; look.vy *= Math.exp(-dt * 4); look.vp *= Math.exp(-dt * 4); if (!look.drag) { look.yaw += look.vy * dt; look.pitch += look.vp * dt; }
  const shove = snd.beat * S.punch * calm, z = S.zoom * look.zoom; spinT += dt * sp * S.orbit;
  if (c.fly) {
    if (!look.drag) { const b = Math.exp(-dt * .35); look.yaw *= b; look.pitch *= b; }
    look.pitch = Math.max(-1.3, Math.min(1.3, look.pitch)); cam.position.set(Math.sin(spinT * .21) * .25, c.y + Math.sin(spinT * .3) * .08, 0);
    cam.rotation.set(c.p + look.pitch + shove * .008, look.yaw + Math.sin(spinT * .17) * .06, Math.sin(spinT * .13) * .035, 'YXZ');
    cam.fov = Math.min(110, (a < 1 ? 78 : 62) / Math.sqrt(z) * (1 - shove * .035));
  } else {
    const yaw = look.yaw + (c.swing ? Math.sin(spinT * .12) * c.swing : spinT * c.s); let p = c.p + look.pitch + (c.swing ? 0 : Math.sin(spinT * .11) * .12);
    const lo = c.min ?? (c.swing ? .02 : -1.45), cl = Math.max(lo, Math.min(1.5, p)); look.pitch += cl - p; p = cl;
    const d = c.d * (a < 1 ? Math.min(2, .35 + .65 / a) : 1) / z * (1 - shove * .045); cam.fov = 50;
    cam.position.set(Math.sin(yaw) * Math.cos(p) * d, Math.sin(p) * d + (c.y || 0), Math.cos(yaw) * Math.cos(p) * d); cam.lookAt(0, c.y || 0, 0);
  }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const t = Math.tan(cam.fov * Math.PI / 360); U.uFov.value.set(t * a, t); U.uCamP.value.copy(cam.position); U.uCamR.value.setFromMatrix4(cam.matrixWorld); U.uPx.value = gl.domElement.height / 2 / t;
  const q = clean.uniforms; q.uMode.value = S.rain; q.uMix.value = S.rainMix; q.uN.value = S.rainN; q.uT.value = (U.uTime.value * .06) % 1; q.uAsp.value = cam.aspect; q.uB.value = snd.beat * calm;
  // Effects. Flashes come at most twice a second, whatever the beat does.
  flashAge += dt; if (snd.hit && flashAge > .5) flashAge = 0;
  after.enabled = S.trails > .01; after.uniforms.damp.value = shown < .1 ? 0 : Math.pow(S.trails, dt * 60);
  bloom.enabled = S.bloom > .01; bloom.strength = S.bloom * (c.glow || 1) * (.5 + .22 * snd.beat * calm);
  const f = fx.uniforms, g = S.calm ? 0 : S.flash * Math.exp(-flashAge * 14) * .3 * (cur.s.cam.flash ?? 1); f.uM.value = S.mirror; f.uAb.value = S.aberr * (1 + 2.5 * snd.beat * calm); f.uBr.value = S.bright * 1.15; f.uT.value = U.uTime.value; f.uFade.value = fade;
  const pi = Math.floor(((U.uHue.value + .1) % 1) * 256) * 4, pd = palT.image.data; f.uFl.value.set(T.DataUtils.fromHalfFloat(pd[pi]), T.DataUtils.fromHalfFloat(pd[pi + 1]), T.DataUtils.fromHalfFloat(pd[pi + 2])).multiplyScalar(g);
}
const fineRow = new Uint16Array(FINE); let fRow = 0, fAcc = 0;
let kick = 0, flashAge = 9;
const draw = () => flat() ? scope.draw(fade, palT) : comp.render(.016);
function frame(now) {
  requestAnimationFrame(frame); if (window.LL?.hold) { last = now; return; }
  const raw = (now - last) / 1000, dt = Math.min(.1, Math.max(.001, raw)); last = now; shown += Math.min(raw, 1);
  if (next !== null) { fade -= dt * 4; if (fade <= 0) { fade = 0; swap(); } } else if (fade < 1) fade = Math.min(1, fade + dt * 2.5);
  step(dt); draw(); pads(dt); $('meter').style.setProperty('--b', snd.beat.toFixed(2));
  if (snd.kind && $('start').hidden && S.auto && next === null && ((S.auto > 0 && shown > S.auto) || (S.auto < 0 && snd.drop && shown > 10))) { if (S.autoLook) randomLook(); go(nextAuto()); }
  // Automatic sharpness: lower it when frames come late, separately for each visual.
  if (!S.res && shown > 1.2 && raw < .25) { frames++; spent += raw; if (frames >= 40) { const avg = spent / frames; frames = spent = 0; slowN = avg > .0225 ? slowN + 1 : 0; if (slowN > 1 && scale > .46) { scale = scaleFor[scenes[at].id] = Math.max(.45, scale * (avg > .035 ? .7 : .85)); slowN = 0; size(); } } }
  if (snd.kind === 'mic' || snd.kind === 'device') { if (snd.quiet > 6 && !warned) { warned = true; note(snd.kind === 'mic' ? 'The microphone is on but very quiet. Turn the music up, or pick another input under Choose sound.' : 'Nothing is coming through yet. Start the music, or share again and check that the audio switch is on.', 7000); } }
}

// ---- Options panel ----
let tab = 'Visual';
const slider = (label, min, max, stepV, value, on) => { const id = 'c' + Math.random().toString(36).slice(2), out = el('output', { textContent: +(+value).toFixed(2) }), r = el('input', { type: 'range', id, min, max, step: stepV }); r.value = value; r.oninput = () => { out.textContent = +(+r.value).toFixed(2); on(+r.value); }; const d = el('div', { className: 'ctl' }, el('label', { htmlFor: id, textContent: label }), out, r); return d; };
const pick = (k, on) => { const [label, , list] = SEL[k], s = el('select', { id: 's' + k }, ...list.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = S[k]; s.onchange = () => { S[k] = +s.value; save(); on?.(); }; return el('div', { className: 'ctl sel' }, el('label', { htmlFor: s.id, textContent: label }), s); };
const check = (k, label, on) => { const c = el('input', { type: 'checkbox', checked: S[k] }); c.onchange = () => { S[k] = c.checked; save(); on?.(); }; return el('label', { className: 'chk' }, c, label); };
const wide = (t, f) => el('button', { className: 'wide', textContent: t, onclick: f });
let rebuildT;
function drawTab() {
  const o = [], s = scenes[at]; const group = t => G.filter(g => g[6] === t).forEach(g => { if (g[7]) o.push(el('h3', { textContent: g[7] })); o.push(slider(g[1], g[2], g[3], g[5], S[g[0]], v => { S[g[0]] = v; save(); })); });
  if (tab === 'Visual') {
    o.push(el('h3', { textContent: s.name }));
    s.params.forEach(p => o.push(slider(p.label, p.min, p.max, p.step, val(s, p), v => { (S.per[s.id] ||= {})[p.k] = v; if (p.rebuild) { clearTimeout(rebuildT); rebuildT = setTimeout(build, 120); } else P[p.k].value = v; save(); })));
    o.push(wide('Reset ' + s.name, () => { delete S.per[s.id]; build(); drawTab(); save(); }));
    o.push(el('h3', { textContent: 'Quality' }), pick('res', () => { scale = 1; size(); }), pick('detail', build));
  } else if (tab === 'Look') {
    const g = el('div', { className: 'pals' }); for (const n of ['Auto', ...Object.keys(PALS)]) { const c = (PALS[n] || PALS[scenes[at].cam.pal]).split(' ').map(h => '#' + h), b = el('button', { onclick: () => { S.pal = n; setPalette(); save(); g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); } }, el('i'), n === 'Auto' ? 'Made for this visual' : n); b.firstChild.style.background = `linear-gradient(90deg,${c.join()},${c[0]})`; b.setAttribute('aria-pressed', S.pal === n); g.append(b); }
    o.push(el('h3', { textContent: 'Rainbow' }), pick('rain', rainBtn), slider('Rainbow strength', 0, 1, .05, S.rainMix, v => { S.rainMix = v; save(); }), slider('Rainbow repeats', .3, 5, .1, S.rainN, v => { S.rainN = v; save(); }), el('h3', { textContent: 'Colors' }), g, slider('Shift colors', 0, 1, .01, S.hue, v => { S.hue = v; save(); }), slider('Color drift', 0, 2, .05, S.cycle, v => { S.cycle = v; save(); }));
    if (flat()) o.push(el('p', { className: 'small', textContent: 'Glow, trails, mirror and camera settings apply to the 3D visuals.' })); else { group('Look'); o.splice(o.findIndex(e => e.textContent === 'Effects') + 1, 0, pick('mirror')); }
  } else if (tab === 'Sound') { group('Sound'); o.push(check('calm', 'Calm mode: softer pulses, no flashes or shaking', () => $('calm').checked = S.calm), wide('Change sound source', openStart)); }
  else {
    o.push(el('h3', { textContent: 'Hands-free show' }), pick('auto'), check('shuffle', 'Shuffle the order'), check('autoLook', 'New random look with each change'), wide('Surprise me now', randomLook), wide('Reset every setting', () => { const l = S.last; S = { ...defaults(), last: l }; $('calm').checked = S.calm; setPalette(); rainBtn(); scale = 1; size(); build(); drawTab(); save(); note('All settings are back to normal.'); }));
    o.push(el('h3', { textContent: 'Shortcuts' }), el('p', { className: 'small', textContent: 'Left and right arrows change the visual. R random look, C rainbow colors, O options, G all visuals, F full screen, M calm mode, Space pauses your music files. A game controller works too: shoulder buttons change the visual, A gives a random look and the sticks move the camera.' }));
  }
  $('pane').replaceChildren(...o); $('tabs').replaceChildren(...['Visual', 'Look', 'Sound', 'Auto'].map(t => { const b = el('button', { textContent: t, onclick: () => { tab = t; drawTab(); $('pane').scrollTop = 0; $('tabs').querySelector('[aria-selected=true]').focus(); } }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t === tab); return b; }));
}
function randomLook() {
  const R = (a, b) => a + Math.random() * (b - a), ks = Object.keys(PALS), s = scenes[at];
  if (s.cam.flat) { S.pal = ks[Math.floor(Math.random() * ks.length)]; S.hue = Math.random(); setPalette(); drawTab(); save(); return; }
  S.pal = ks[Math.floor(Math.random() * ks.length)]; S.hue = Math.random(); S.trails = Math.random() < .5 ? R(0, .5) : R(.5, .85); S.bloom = R(.4, 1.3); S.aberr = Math.random() < .5 ? .2 : R(.2, 1.2);
  S.mirror = Math.random() < .3 ? SEL.mirror[2][1 + Math.floor(Math.random() * 6)][0] : 0; S.per[s.id] = {};
  s.params.forEach(p => { const span = (p.max - p.min) * .32, v = Math.min(p.max, Math.max(p.min, p.def + R(-span, span))); S.per[s.id][p.k] = +(p.min + Math.round((v - p.min) / p.step) * p.step).toFixed(3); });
  setPalette(); build(); drawTab(); save();
}

// ---- Buttons, keys, pointer, controller ----
let rainLast = S.rain || 1; const rainBtn = () => { $('bRain').setAttribute('aria-pressed', !!S.rain); if (S.rain) rainLast = S.rain; };
const rainbow = () => { S.rain = S.rain ? 0 : rainLast; rainBtn(); save(); if (!$('opts').hidden) drawTab(); };
$('bRain').onclick = rainbow; rainBtn();
const note = (t, ms = 5000) => { $('note').textContent = t; $('note').classList.add('on'); clearTimeout(note.t); note.t = setTimeout(() => $('note').classList.remove('on'), ms); };
const toggle = (id, on = $(id).hidden) => { ['opts', 'all'].forEach(x => $(x).hidden = x !== id || !on); if (on) $('title').classList.remove('on'); if (on && id === 'opts') drawTab(); if (on && id === 'all') $('grid').children[at].scrollIntoView({ block: 'nearest' }); wake(); };
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => note('This browser does not allow full screen here.'));
const calmSet = v => { S.calm = $('calm').checked = v; save(); if (!$('opts').hidden) drawTab(); };
let idleT; function wake() { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if ($('start').hidden && $('opts').hidden && $('all').hidden && !document.querySelector('#bar :focus-visible') && (phone || !$('bar').matches(':hover'))) document.body.classList.add('idle'); }, 3200); }
['pointermove', 'pointerdown', 'keydown'].forEach(e => addEventListener(e, wake));
$('bPrev').onclick = () => go((next ?? at) - 1); $('bNext').onclick = () => go((next ?? at) + 1); $('bOpt').onclick = () => toggle('opts'); $('bAll').onclick = () => toggle('all'); $('bRand').onclick = randomLook; $('bFull').onclick = full; $('bSource').onclick = openStart;
if (!document.documentElement.requestFullscreen) $('bFull').hidden = true;
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => toggle(b.closest('.panel').id, false));
scenes.forEach((s, i) => $('grid').append(el('button', { onclick: () => { go(i); toggle('all', false); } }, el('img', { src: `shots/${s.id}.webp`, alt: '', loading: 'lazy', width: 320, height: 200 }), el('span', { textContent: s.name }))));
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || (/SELECT|TEXTAREA|AUDIO/.test(e.target.tagName) || e.target.type === 'number')) return; const inRange = e.target.type === 'range', k = e.key.toLowerCase();
  if (k === 'escape') { if (!$('start').hidden && snd.kind) closeStart(); else toggle('opts', false); return; } if (!$('start').hidden) return;
  if (k === 'arrowright' && !inRange) go((next ?? at) + 1); else if (k === 'arrowleft' && !inRange) go((next ?? at) - 1); else if (k === 'r') randomLook(); else if (k === 'p' && flat()) $('fPause').click(); else if (k === 'c') rainbow(); else if (k === 'o') toggle('opts'); else if (k === 'g') toggle('all'); else if (k === 'f') full(); else if (k === 'm') { calmSet(!S.calm); note(S.calm ? 'Calm mode on' : 'Calm mode off', 1800); }
  else if (k === ' ' && snd.kind === 'file' && e.target.tagName !== 'BUTTON') { e.preventDefault(); snd.audio.paused ? snd.audio.play() : snd.audio.pause(); }
});
const pts = new Map(), cv = $('view'); let pinch = 0, moved = 0;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); look.drag = true; look.vy = look.vp = 0; pinch = 0; if (pts.size === 1) moved = 0; });
cv.addEventListener('pointermove', e => {
  if (flat() && e.pointerType === 'mouse') scope.hover = pts.size ? null : scope.fOf(e.clientX);
  const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
  moved += Math.hypot(dx, dy);
  if (flat()) { if (pts.size === 1) { if (moved > 6) scope.pan(dx); } else { const [a, b] = [...pts.values()], d = Math.max(24, Math.abs(a[0] - b[0])), mid = (a[0] + b[0]) / 2; if (pinch) { scope.pan(dx / 2); scope.zoom(d / pinch, mid); } pinch = d; } return; }
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) look.zoom = Math.min(4, Math.max(.35, look.zoom * d / pinch)); pinch = d; return; }
  const s = cur.s.cam.fly ? .003 : -.005, v = cur.s.cam.fly ? .003 : .005; look.yaw += dx * s; look.pitch += dy * v; look.vy = dx * s * 30; look.vp = dy * v * 30;
});
cv.addEventListener('pointerleave', () => { scope.hover = null; });
const up = e => { if (flat() && e.type === 'pointerup' && pts.size === 1 && moved < 7) { const f = scope.fOf(e.clientX); scope.mark = scope.mark && Math.abs(Math.log2(f / scope.mark)) < .02 ? null : f; } pts.delete(e.pointerId); look.drag = pts.size > 0; pinch = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); if (flat()) { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) scope.pan(-e.deltaX); else scope.zoom(Math.exp(-e.deltaY * .0016), e.clientX); return; } look.zoom = Math.min(4, Math.max(.35, look.zoom * Math.exp(-e.deltaY * .001))); }, { passive: false }); cv.addEventListener('dblclick', () => flat() ? scope.setRange(F0, F1) : full());
const held = {}; function pads(dt) {
  for (const p of navigator.getGamepads?.() || []) { if (!p) continue; const on = (i, f) => { const k = p.index + '-' + i, d = p.buttons[i]?.pressed; if (d && !held[k]) { f(); wake(); } held[k] = d; }, ax = i => Math.abs(p.axes[i] || 0) > .15 ? p.axes[i] : 0;
    if ($('start').hidden) { on(4, () => go((next ?? at) - 1)); on(5, () => go((next ?? at) + 1)); on(14, () => go((next ?? at) - 1)); on(15, () => go((next ?? at) + 1)); on(0, randomLook); on(9, () => toggle('opts')); on(3, () => calmSet(!S.calm)); }
    look.yaw += (ax(0) + ax(2)) * dt * 1.8 * (cur.s.cam.fly ? -1 : 1); look.pitch += ax(3) * dt * 1.4 * (cur.s.cam.fly ? -1 : 1); look.zoom = Math.min(4, Math.max(.35, look.zoom * Math.exp(-ax(1) * dt * 1.2))); }
}

// ---- Sound sources ----
let warned = false, lock;
const label = { mic: 'Microphone', device: 'Shared sound', demo: 'Demo track' };
function openStart() { toggle('opts', false); $('startX').hidden = !snd.kind; $('start').hidden = false; $('bar').hidden = true; $('title').classList.remove('on'); wake(); }
function closeStart() { $('start').hidden = true; $('bar').hidden = false; document.activeElement?.blur(); wake(); }
$('startX').onclick = closeStart;
async function use(fn) {
  try { await fn(); } catch (e) {
    const m = { NotAllowedError: 'The browser did not get permission. Press the button again and allow it.', NotFoundError: 'No microphone was found on this device.', NoMicSupport: car ? 'This car’s browser doesn’t offer the microphone. It needs Tesla software 2026.26 or newer, and cars with the older Intel computer may not get it.' : 'This browser doesn’t offer the microphone to web pages.', NoSharedAudio: 'The share worked but had no sound in it. Try again and turn on “Also share tab audio” or “Also share system audio” in that window.', NotReadableError: 'Another program is using that input. Close it and try again.', NotSupportedError: 'This browser can’t share or play that sound. Try Chrome or Edge, or another file.' };
    note(m[e.name] || 'That sound could not be opened. Try another source.', 9000); refresh(); return;
  }
  scope.reset(); warned = false; snd.quiet = 0; $('note').classList.remove('on'); refresh(); closeStart(); shown = 0; $('title').classList.add('on'); clearTimeout(titleT); titleT = setTimeout(() => $('title').classList.remove('on'), 3800);
  try { lock ||= await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => lock = null); } catch (e) {}
}
document.addEventListener('visibilitychange', async () => { if (!document.hidden && snd.kind) { snd.ctx?.resume(); try { lock ||= await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => lock = null); } catch (e) {} } });
async function refresh() {
  $('srcName').textContent = snd.kind === 'file' ? snd.files[snd.fileAt].name : label[snd.kind] || 'Choose sound'; $('player').replaceChildren(...(snd.kind === 'file' ? [snd.audio] : []));
  $('micRow').hidden = snd.kind !== 'mic'; if (snd.kind !== 'mic') return;
  const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'), id = snd.stream?.getAudioTracks()[0].getSettings().deviceId;
  $('micSel').replaceChildren(...list.map((d, i) => el('option', { value: d.deviceId, textContent: d.label || 'Input ' + (i + 1), selected: d.deviceId === id })));
}
snd.audio.addEventListener('play', () => snd.kind === 'file' && ($('srcName').textContent = snd.files[snd.fileAt].name));
snd.audio.addEventListener('error', () => { if (snd.kind === 'file') note('This browser can’t play “' + snd.files[snd.fileAt].name + '”.'); });
snd.onEnd = k => { refresh(); note(k === 'mic' ? 'The microphone was turned off.' : 'Sharing stopped. Press Choose sound to start again.'); };
$('sMic').onclick = () => use(() => snd.mic()); $('micSel').onchange = e => use(() => snd.mic(e.target.value)); $('sDemo').onclick = () => use(() => snd.demo()); $('sDevice').onclick = () => use(() => snd.device());
$('sFile').onclick = () => $('file').click(); const load = fs => { const a = [...fs].filter(f => /^(audio|video)\//.test(f.type) || /\.(mp3|flac|m4a|ogg|opus|wav|aac)$/i.test(f.name)); a.length ? use(() => snd.load(a)) : note('Those files are not music this page can play.'); };
$('file').onchange = e => { if (e.target.files.length) load(e.target.files); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) load(e.dataTransfer.files); });
$('calm').checked = S.calm; $('calm').onchange = e => calmSet(e.target.checked);
// Only Chromium browsers on a computer can pass along sound that is already playing.
const chromium = /Chrome\//.test(navigator.userAgent) && !/Mobile|Android/.test(navigator.userAgent) && navigator.mediaDevices?.getDisplayMedia;
if (!chromium) { $('sDevice').disabled = true; if (phone) $('sDevice').firstElementChild.textContent = 'Playing in another app'; $('devText').textContent = phone ? 'Phones don’t let web pages listen to other apps. Play the music out loud and use Microphone.' : 'Needs Chrome or Edge on a computer. In this browser, use Microphone or Music files.'; $('sDevice').parentNode.append($('sDevice')); }

if (car) {
  document.body.classList.add('car'); ['sDevice', 'sFile', 'sDemo'].forEach(i => $(i).hidden = true);
  $('sMic').firstElementChild.textContent = 'Listen with the microphone'; $('sMic').lastElementChild.textContent = 'Your car may pause the music app when this starts. If it does, press play in that app again.';
  document.querySelector('.lede').textContent = '29 visuals that move to the music in your car. Use it while parked.';
}
const from = id => scenes.findIndex(s => s.id === id); next = Math.max(0, from(location.hash.slice(1)) >= 0 ? from(location.hash.slice(1)) : from(S.last)); swap(); $('bar').hidden = true;
addEventListener('hashchange', () => { const i = from(location.hash.slice(1)); if (i >= 0 && i !== at) go(i); });
if (/[?&]test/.test(location.search)) window.LL = { scope, get S() { return S; }, scenes, step, draw, go, snd, gl, build, size, set fade(v) { fade = v; }, hold: false };
requestAnimationFrame(frame);
