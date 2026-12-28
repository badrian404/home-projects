import * as THREE from 'three';
import { FireSlice, SLICE, NOZZLES, TIP } from './fluid.js';
import { PATHS, CAPS, CUT, POUR, isIron } from './boiler.js';
import { ZONES } from './sim.js';
const R = Math.random, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

class Sprites {
  constructor(scene, n, additive, order) {
    this.n = n; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.z = new Float32Array(n);
    const g = this.g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('aS', new THREE.BufferAttribute(this.z, 1));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uH: { value: 800 }, uP: { value: new THREE.Vector4(0, 0, 0, 1) } },
      vertexShader: 'attribute vec4 aC;attribute float aS;varying vec4 vC;uniform float uH;uniform vec4 uP;void main(){vC=aC;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=aC.a<=0.||dot(position,uP.xyz)+uP.w<0.?0.:aS*uH*projectionMatrix[1][1]*.5/-m.z;}',
      fragmentShader: 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);a*=a;if(a*vC.a<.003)discard;gl_FragColor=vec4(vC.rgb,vC.a*a);\n#include <colorspace_fragment>\n}' });
    const o = new THREE.Points(g, this.m); o.frustumCulled = false; o.renderOrder = order; scene.add(o); this.o = o;
  }
  set(i, p, s, c, a) { const k = i * 3, q = i * 4; this.p[k] = p.x; this.p[k + 1] = p.y; this.p[k + 2] = p.z; this.z[i] = s; this.c[q] = c[0] ** 2.2; this.c[q + 1] = c[1] ** 2.2; this.c[q + 2] = c[2] ** 2.2; this.c[q + 3] = a; }
  hide(i) { this.c[i * 4 + 3] = 0; }
  push() { for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true; }
}
// Dots that ride along drawn paths. col(u) gives colour along the way.
class Stream {
  constructor(spr, from, n, curves, o) { Object.assign(this, { spr, from, n, curves, o }); this.len = curves.map(c => c.getLength()); this.d = Array.from({ length: n }, (_, i) => ({ u: R(), c: i % curves.length, j: new THREE.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(o.jit || 0), s: .7 + R() * .6 })); this.v = new THREE.Vector3(); }
  frame(dt, on, speed, alpha = 1) {
    for (let i = 0; i < this.n; i++) { const d = this.d[i], k = this.from + i; if (!on) { this.spr.hide(k); continue; }
      d.u += dt * speed * d.s / this.len[d.c]; if (d.u > 1) { d.u -= 1; d.s = .7 + R() * .6; }
      this.curves[d.c].getPointAt(clamp(d.u), this.v); const w = this.o.wide ? this.o.wide(d.u) : 1; this.v.addScaledVector(d.j, w); if (this.cp && this.cp.distanceToPoint(this.v) < 0) { this.spr.hide(k); continue; } this.spr.set(k, this.v, this.o.size, (this.col || this.o.col)(d.u), this.o.a * alpha * Math.min(1, d.u * 8, (1 - d.u) * 8)); } }
}
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * clamp(t));
const COLD = [.2, .55, 1], MID = [.80, .42, .86], HOT = [1, .3, .12];
export const heatCol = t => t < 125 ? mix(COLD, MID, (t - 50) / 75) : mix(MID, HOT, (t - 125) / 50);     // water colour by temperature
// Water on the floor: one sheet whose puddles grow from each spill and run together, plus the falling streams and splashes.
const G = 150, LAND = POUR.map(([p, v]) => { const t = (v[1] + Math.sqrt(v[1] * v[1] + 2 * G * p[1])) / G; return { t, x: p[0] + v[0] * t, z: p[2] + v[2] * t }; });
class Floor {
  constructor(scene) {
    this.u = { uS: { value: POUR.map((_, i) => new THREE.Vector4(LAND[i].x, LAND[i].z, 0, 0)) }, uT: { value: 0 } };
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `varying vec3 vW;uniform vec4 uS[7];uniform float uT;
float field(vec2 p){float f=0.,a=atan(p.y,p.x);for(int i=0;i<7;i++){if(uS[i].z<.3)continue;vec2 d=p-uS[i].xy;float an=atan(d.y,d.x);float r=uS[i].z*(1.+.09*sin(an*3.+float(i)*2.)+.06*sin(an*5.+1.7*float(i))+.035*sin(an*9.));f+=r*r/(dot(d,d)+.01);}return f;}
float wave(vec2 p){float h=0.;for(int i=0;i<7;i++){if(uS[i].w<.02)continue;float d=length(p-uS[i].xy);h+=sin(d*1.1-uT*11.)*exp(-d*.07)*min(1.,.35+uS[i].w*.2);}return h+.12*sin(p.x*.35+uT*.9)*sin(p.y*.3-uT*.7);}
void main(){vec2 p=vW.xz;float f=field(p);if(f<1.)discard;float e=.15,w=wave(p);vec3 n=normalize(vec3((wave(p+vec2(e,0.))-w)*-.9,1.,(wave(p+vec2(0.,e))-w)*-.9));float rim=1.-smoothstep(1.,1.12,f);n=normalize(n+vec3(0.,-rim*.35,0.));
vec3 v=normalize(cameraPosition-vW),l=normalize(vec3(.45,.75,.65));float fr=pow(1.-max(dot(n,v),0.),3.),sp=pow(max(dot(reflect(-l,n),v),0.),60.);vec3 c=mix(vec3(.07,.24,.32),vec3(.45,.62,.68),fr*.8+rim*.35)+sp*.8;gl_FragColor=vec4(c,.62+fr*.25+rim*.12);
#include <colorspace_fragment>
}` });
    const o = this.o = new THREE.Mesh(new THREE.PlaneGeometry(530, 221), this.m); o.rotation.x = -Math.PI / 2; o.position.set(35, .07, 79.5); o.renderOrder = 1; scene.add(o); o.visible = false;
    this.n = 110; this.sp = new Sprites(scene, 7 * this.n, false, 5); this.d = Array.from({ length: 7 * this.n }, () => ({ a: R() * 1.2, s: 0 })); this.v = new THREE.Vector3(); this.wm = new THREE.MeshStandardMaterial({ color: '#a9dcf0', roughness: .08, transparent: true, opacity: .6, depthWrite: false, emissive: '#3b7f9c', emissiveIntensity: .25 });
    this.jet = POUR.map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), this.wm); m.visible = false; m.renderOrder = 4; scene.add(m); return m; }); this.q = POUR.map(() => -1);
  }
  at(i, t) { const [p, v] = POUR[i]; return this.v.set(p[0] + v[0] * t, p[1] + v[1] * t - G * t * t / 2, p[2] + v[2] * t); }
  show(v) { this.on = v; if (!v) { this.o.visible = false; this.jet.forEach(j => j.visible = false); this.sp.o.visible = false; } else this.sp.o.visible = true; }
  frame(dt, s) {
    if (this.on === false) return; this.u.uT.value = s.time % 600; let any = false; const U = this.u.uS.value;
    for (let i = 0; i < 7; i++) { const g = s.fl[i], q = s.lk[i]; U[i].z = g > .002 ? 24.8 * Math.sqrt(g) : 0; U[i].w = q; if (U[i].z > .3) any = true;
      const qq = Math.round(Math.min(12, q) * 8); if (qq !== this.q[i]) { this.q[i] = qq; this.jet[i].visible = q > .12; if (q > .12) { this.jet[i].geometry.dispose(); const T = LAND[i].t; this.jet[i].geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => this.at(i, T * k / 8).clone())), 26, .1 + .13 * Math.sqrt(q), 8); } }
      for (let k = 0; k < this.n; k++) { const n = i * this.n + k, d = this.d[n]; if (q < .004 && !d.s) { this.sp.hide(n); d.a = R(); continue; } d.a += dt;
        if (!d.s) { if (k > 8 + 100 * Math.min(1, q / 3)) { this.sp.hide(n); continue; } const T = LAND[i].t; if (d.a >= T) { d.s = 1; d.a = 0; const a = R() * 6.283, w = 5 + R() * 13 * Math.min(1, .4 + q / 5); d.x = LAND[i].x; d.z = LAND[i].z; d.vx = Math.cos(a) * w; d.vz = Math.sin(a) * w; d.vy = 16 + R() * 26 * Math.min(1, .4 + q / 5); } else { this.at(i, d.a); const j = (.15 + .1 * Math.sqrt(q)) * (1 + d.a); this.v.x += Math.sin(k * 7.1) * j; this.v.z += Math.cos(k * 5.3) * j; this.sp.set(n, this.v, .55 + .22 * Math.sqrt(q), [.72, .9, 1], .75); } }
        else { const y = d.vy * d.a - G * d.a * d.a / 2; if (y < 0) { d.s = 0; d.a = R() * .25; this.sp.hide(n); } else { this.v.set(d.x + d.vx * d.a, y + .1, d.z + d.vz * d.a); this.sp.set(n, this.v, .5 + R() * .15, [.8, .94, 1], .7); } } } }
    this.o.visible = any; this.sp.push();
  }
}
export class Flows {
  constructor(scene, spin) {
    this.floor = new Floor(scene); this.wet = new Sprites(scene, 2080, false, 4); this.air = new Sprites(scene, 480, false, 5); this.gas = new Sprites(scene, 200, false, 5); this.fog = new Sprites(scene, 220, true, 6); this.fl = new Sprites(scene, 520, true, 7); this.dust = new Sprites(scene, 276, false, 5); this.all = [this.dust, this.wet, this.air, this.gas, this.fog, this.fl]; this.spin = spin; this.look = 'cut'; this.ff = Array.from({ length: 520 }, () => ({ age: 9, life: 0 })); this.dr = Array.from({ length: 220 }, () => ({ d: 9 }));
    let at = 0; const w = (n, p, o) => { const s = new Stream(this.wet, at, n, p, o); at += n; return s; };
    this.zones = PATHS.zone.map(p => w(130, [p], { size: 3.3, a: .95, jit: .3 }));
    this.main = w(60, [PATHS.main], { size: 2.7, a: .95, jit: .7 }); this.ret = w(76, [PATHS.ret], { size: 2.7, a: .95, jit: .7 }); this.inside = w(100, PATHS.inside, { size: 1.3, a: .8, jit: .6 });
    const T = { size: 1.6, a: .95, jit: .25 }; this.cold = w(60, [PATHS.cold], { ...T, col: () => COLD }); this.coil = w(90, [PATHS.coil], { size: .85, a: 1, jit: 0 }); this.hot = w(34, [PATHS.hot], T); this.cmix = w(16, [PATHS.coldmix], { ...T, col: () => COLD }); this.tap = w(60, [PATHS.tap], { ...T, size: 2.2 });
    const oil = () => [1, .25, .2]; this.oilA = w(120, [PATHS.oilA], { size: 1.05, a: 1, jit: 0, col: oil }); this.oilB = w(120, [PATHS.oilB], { size: 1.05, a: 1, jit: 0, col: oil }); this.filt = w(14, [PATHS.filt], { size: .95, a: 1, jit: 0, col: oil }); this.filtIn = [0, 5].map(a => { const P = PATHS.filtIn.slice(a, a + 5), turn = P.reduce((m, c) => { let u = .2; while (u < 1 && Math.abs(c.getPointAt(u).x + 9.5) > .7) u += .01; return m + u / 5; }, 0); return w(35, P, { size: .34, a: .95, jit: .12, col: u => u < turn ? [.55, .17, .08] : [1, .5, .36] }); }); this.pump = w(24, [PATHS.pump], { size: .6, a: 1, jit: 0, col: oil }); this.fill = w(60, [PATHS.fill], { size: 2.4, a: .95, jit: .9, col: oil }); this.over = w(30, [PATHS.over], { size: 2.2, a: .95, jit: .9, col: oil }); this.drip = w(16, [PATHS.relief], { size: 1.8, a: .9, jit: .3, col: () => [.6, .85, 1] });
    const E = { size: 1.15, a: 1, jit: 0, col: () => [1, .82, .15] }; this.fx = PATHS.fx.map(p => w(22, [p], { size: 2, a: .95, jit: .2 })); this.fxd = PATHS.fxd.map((p, k) => k < 2 ? w(40, [p], { size: 1.1, a: .85, jit: 13, wide: u => .25 + u * .75 }) : k > 2 ? w(12, [p], { size: 1.2, a: .9, jit: .5 }) : null);
    this.elec = PATHS.elec.map(p => w(27, [p], E)); this.feed = w(50, [PATHS.feed], { ...T, col: () => COLD }); this.xin = w(8, [PATHS.xin], { size: .8, a: .95, jit: .1, col: () => MID }); this.xout = w(8, [PATHS.xout], { size: .8, a: .95, jit: .1, col: () => MID }); this.hdr = w(10, [PATHS.hdr], T);
    this.sight = new Stream(this.air, 440, 40, PATHS.sight, { size: .5, a: .95, jit: 0, col: () => [1, .8, .3] }); this.cool = new Stream(this.air, 380, 60, PATHS.cool, { size: .42, a: .95, jit: .12, col: () => [.55, .84, 1] }); this.intake = new Stream(this.air, 0, 110, PATHS.air, { size: 1.1, a: .7, jit: 1.6, wide: u => u < .3 ? 2 : .7, col: () => [.62, .86, 1] }); this.flue = new Stream(this.air, 110, 150, PATHS.flue, { size: 3.4, a: .5, jit: 3 }); this.vent = new Stream(this.air, 260, 110, [PATHS.vent], { size: 1.5, a: .85, jit: .8, wide: u => u < .045 ? .25 : 1, col: () => [.9, .95, 1] });
    this.f = new FireSlice(isIron); this.fa = 0; this.setNozzle('W'); this.paint(0);
  }
  setNozzle(k) { this.noz = NOZZLES[k]; this.f.setNozzle(k); }
  // A direction inside the spray cone, picked with the nozzle's own spread. In the cutaway only the far half is drawn.
  aim(p) { let t; do t = Math.sqrt(R()); while (R() > this.noz.f(t)); const a = t * this.noz.half * Math.PI / 180; let f = R() * 6.2832; let x = Math.sin(a) * Math.cos(f); if (this.look === 'cut') x = -Math.abs(x); p.vx = x; p.vy = Math.sin(a) * Math.sin(f); p.vz = -Math.cos(a); }
  fire(dt, s) {
    const on = s.flame && this.look, V = this.v ??= new THREE.Vector3(), L = this.noz.len;
    this.ff.forEach((p, i) => { p.age += dt; if (p.age >= p.life) { if (!on) { p.life = 0; p.age = R() * .4; return this.fl.hide(i); } this.aim(p); const v = L * 4.1 * (.4 + .6 * clamp(s.feed)) * (.85 + R() * .3); p.vx *= v; p.vy *= v; p.vz *= v; const e = .9 + R() * .5; p.x = CUT + p.vx / v * e; p.y = TIP.y + p.vy / v * e; p.z = TIP.z + p.vz / v * e; p.age = 0; p.life = .26 + R() * .24; p.s = .8 + R() * .5; }
      const u = p.age / p.life, k = Math.exp(-dt * 1.6); p.vx *= k; p.vy = p.vy * k + dt * 34 * u; p.vz *= k; if (p.z < -4.3) { p.vz *= .3; p.vy += dt * 90; } if (p.y < 5) p.vy = Math.abs(p.vy) * .4; p.x += p.vx * dt; p.y += p.vy * dt; p.z = Math.max(-4.8, p.z + p.vz * dt); if (this.look === 'cut' && p.x > CUT) p.x = CUT;
      V.set(p.x, p.y, p.z); const c = u < .45 ? mix([1, .93, .62], [1, .66, .2], u / .45) : mix([1, .66, .2], [.85, .22, .06], (u - .45) / .55); this.fl.set(i, V, p.s * (.7 + u * 2.3), c, .2 * Math.min(1, u * 7) * (1 - u) ** .8); });
    const sp = s.valve && s.burnN > .05 && this.look; this.dr.forEach((p, i) => { if (!sp) { p.d = R() * 2.6; if (!p.vz) this.aim(p); return this.fog.hide(i); } p.d += dt * 17; if (p.d > 2.7) { p.d = R() * .2; this.aim(p); } V.set(CUT + p.vx * p.d, TIP.y + p.vy * p.d, TIP.z + p.vz * p.d); this.fog.set(i, V, .13 + p.d * .05, [1, .8, .5], .75 * (1 - p.d / 2.9)); });
  }
  clip(p, all) { this.inside.cp = this.coil.cp = p; for (const s of [this.wet, this.air, this.gas]) s.m.uniforms.uP.value.set(...(p && all ? [p.normal.x, p.normal.y, p.normal.z, p.constant] : [0, 0, 0, 1])); for (const s of [this.fl, this.fog]) s.m.uniforms.uP.value.set(...(p ? [p.normal.x, p.normal.y, p.normal.z, p.constant] : [0, 0, 0, 1])); }
  setSize(h) { this.floor.sp.m.uniforms.uH.value = h; for (const s of this.all) s.m.uniforms.uH.value = h; }
  visible(v) { this.floor.show(v); for (const s of this.all) s.o.visible = v; }
  // Dirt in the filter: specks ride in with the oil, the heavy ones sink into the bowl and the rest stop in the felt
  dirt(dt, run, fd) {
    const W = this.dv ??= new THREE.Vector3(), N = 46, H = 230, X = -9.5, Z = 23.2, D = this.ds ??= Array.from({ length: N }, () => ({ u: R(), p: this.speck() }));
    D.forEach((d, i) => { if (run > 0) d.u += dt * run * d.p.v; if (d.u > 1.35) { d.u = 0; d.p = this.speck(); } const p = d.p, u = d.u; let x, y, z = Z;
      if (u < .3) { const q = u / .3; x = -11.7 + (X - 1.66 + 11.7) * Math.min(1, q * 1.4); y = q < .7 ? 9.7 : 9.7 - (q - .7) * 3; } else if (u < .75) { const q = (u - .3) / .45, a = p.side > 0 ? Math.min(1, q * 2) * Math.PI : 0; x = X - 1.68 * Math.cos(a); z = p.side > 0 && q < .5 ? 23 - 1.68 * Math.sin(a) : Z; y = 8.8 + (p.y - 8.8) * q; } else { const q = Math.min(1, (u - .75) / .25); if (p.sink) { x = X + p.side * (1.68 + (p.r * 1.3 - 1.68) * q); y = p.y + (3.98 - p.y) * q; } else { x = X + p.side * (1.68 + (1.42 - p.r * .3 - 1.68) * q); y = p.y; } }
      W.set(x, y, z); this.dust.set(i, W, p.s * 2, [.1, .055, .03], .95 * Math.min(1, u * 9) * clamp((1.35 - u) * 6)); });
    // what the felt has already caught, more of it and deeper as it clogs
    const n = Math.round(12 + fd * (H - 12)) * (fd > .004 ? 1 : 0); for (let i = 0; i < H; i++) { if (i >= n) { this.dust.hide(N + i); continue; } const a = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, b = Math.abs(Math.sin(i * 78.233) * 12543.123) % 1, c = Math.abs(Math.sin(i * 39.42) * 9871.77) % 1; W.set(X + (i % 2 ? 1 : -1) * (1.47 - c * c * (.12 + fd * .55)), 4.85 + a * 3.7, Z); this.dust.set(N + i, W, .2 + b * .28, [.11, .065, .035], .9); }
  }
  speck() { const sink = R() < .3; return { sink, side: R() < .5 ? -1 : 1, y: sink ? 4.6 + R() * 1.4 : 5 + R() * 3.4, r: R(), s: sink ? .24 + R() * .16 : .13 + R() * .13, v: .1 + R() * .08 }; }
  // Flame and gas picture on the cut face, straight from the fluid solver.
  paint(vis) {
    const { nx, ny } = SLICE, d = this.spin.fire.d, f = this.f; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const k = i * ny + j, q = (j * nx + nx - 1 - i) * 4; if (!f.s[k] || i < 2) { d[q + 3] = 0; if (!f.s[k]) { d[q] = 60; d[q + 1] = 40; d[q + 2] = 30; } continue; }
      const T = f.T[k], x = clamp((T - .34) / .75), g = clamp(T / .34); d[q] = 255 * clamp(.35 + g * .35 + x * 1.2); d[q + 1] = 255 * clamp(.2 + g * .06 + x ** 1.7 * .78); d[q + 2] = 255 * clamp(.2 - g * .05 + x ** 5 * .5); d[q + 3] = 255 * clamp(.12 + g * .3 + x * 1.3); }
    this.spin.fire.tex.needsUpdate = true;
  }
  burn(dt, s) { this.fa += dt; let it = 0; while (this.fa > 1 / 40 && it++ < 2) { this.f.drive(1 / 40, s.motor, s.flame, s.time); this.fa -= 1 / 40; } if (it >= 2) this.fa = 0; if (it) this.paint(1); this.fire(dt, s); }
  settle(s, sec) { for (let t = 0; t < sec; t += .05) this.burn(.05, { ...s, time: s.time + t }); }
  frame(dt, s, o) {
    const on = o.water && s.circ, hot = heatCol(s.tb), v = 5 + s.gpmN * 1.5;
    this.zones.forEach((z, k) => { const [a, b] = PATHS.zoneHot[k], c = heatCol(s.zwN[k]); z.col = u => u < a ? hot : u > b ? c : mix(hot, c, (u - a) / (b - a)); const q = Math.max(s.zq[k], s.lk[k]); z.frame(dt, o.water && (s.circ && s.zq[k] > .05 || s.lk[k] > .1), Math.min(8 + q * 7, 2 + q * 13)); });
    const back = heatCol(s.ret); this.main.col = () => hot; this.ret.col = () => back; this.inside.col = u => mix(back, hot, u * 1.3); const mv = on && s.gpmN > .05; this.main.frame(dt, mv, v); this.ret.frame(dt, mv, v); this.inside.frame(dt, mv, v * .5); this.feed.frame(dt, o.water && s.feedw > .05, 3 + s.feedw * 6); this.xin.frame(dt, o.water && s.dxt > 2e-5, 3); this.xout.frame(dt, o.water && s.dxt < -2e-5, 3); this.floor.frame(dt, s); this.elec.forEach((q, i) => q.frame(dt, o.water && s.pumpV > 0 && this.feedSeen && !!i === !!this.cutOpen, 13));
    const d = o.tap && s.draw > .03, dk = clamp(s.draw / 2, .15, 1.6), tc = heatCol(s.tc), tp = heatCol(s.tap); this.coil.col = u => mix(COLD, tc, u); this.hot.col = () => tc; this.tap.col = () => tp; this.hdr.col = () => tp; this.cold.frame(dt, d, 16 * dk); const hf = s.hotf; this.coil.frame(dt, d, 2 + 20 * dk * hf); this.hot.frame(dt, d, 2 + 20 * dk * hf); this.cmix.frame(dt, d && hf < .985, 1.5 + 26 * dk * (1 - hf)); this.tap.frame(dt, d && s.sh > .02, 16 * clamp(s.sh / 2, .15, 1)); this.hdr.frame(dt, d && s.hd > .02, 16); this.fx.forEach((q, k) => { const on = d && this.house && s.fq[k] > .03, c = () => tp; q.col = c; q.frame(dt, on, 8 + 12 * s.fq[k]); const e = this.fxd[k]; if (e) { e.col = c; e.frame(dt, on, k < 2 ? 55 : 14); } });
const ob = o.oil && s.burnN > .03, k = s.burnN / 1.53; this.oilA.frame(dt, ob && s.qa > .01, 14 * k * clamp(s.qa * 1.85, .1, 1.4)); this.oilB.frame(dt, ob && s.qa < .99, 14 * k * clamp((1 - s.qa) * 2.2, .1, 1.4)); this.filt.frame(dt, ob, 7 * k); this.pump.frame(dt, ob, 7 * k); this.filtIn.forEach(q => q.frame(dt, ob, 5 * k)); this.dirt(dt, ob ? k : 0, s.vp.fd); this.fill.frame(dt, o.oil && s.truck, 60); this.over.frame(dt, o.oil && s.over, 40); this.vent.frame(dt, o.oil && s.truck, 45); this.drip.frame(dt, s.relief || s.rvq > .02, 40);
    this.intake.frame(dt, o.air && s.motor && !this.quiet, 14); this.sight.frame(dt, s.flame && this.cutOpen, 9, this.eye ? 1 : .55); this.cool.frame(dt, o.air && s.motor && this.cutOpen, 9); const fk = clamp((s.stackR - 150) / 350), soot = s.flame ? clamp((.93 - s.feed) / .3) : 0; this.flue.col = u => mix(mix([.95, .5, .25], [.62, .58, .55], u * 1.4 + (1 - fk) * .5), [.05, .045, .04], soot * .92); this.flue.frame(dt, o.air && (s.motor || s.stackR > 230), s.motor ? 26 : 5, s.flame ? 1 + soot : .35); this.burn(dt, s);
    for (const q of this.all) q.push();
  }
}
