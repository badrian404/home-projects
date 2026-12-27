import * as THREE from 'three';
import { FireSlice, SLICE, NOZZLES, TIP } from './fluid.js';
import { PATHS, CAPS, CUT, isIron } from './boiler.js';
import { ZONES } from './sim.js';
const R = Math.random, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

class Sprites {
  constructor(scene, n, additive, order) {
    this.n = n; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.z = new Float32Array(n);
    const g = this.g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('aS', new THREE.BufferAttribute(this.z, 1));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uH: { value: 800 } },
      vertexShader: 'attribute vec4 aC;attribute float aS;varying vec4 vC;uniform float uH;void main(){vC=aC;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=aC.a<=0.?0.:aS*uH*projectionMatrix[1][1]*.5/-m.z;}',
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
      this.curves[d.c].getPointAt(clamp(d.u), this.v); const w = this.o.wide ? this.o.wide(d.u) : 1; this.v.addScaledVector(d.j, w); this.spr.set(k, this.v, this.o.size, (this.col || this.o.col)(d.u), this.o.a * alpha * Math.min(1, d.u * 8, (1 - d.u) * 8)); } }
}
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * clamp(t));
const COLD = [.2, .55, 1], MID = [.80, .42, .86], HOT = [1, .3, .12];
export const heatCol = t => t < 125 ? mix(COLD, MID, (t - 50) / 75) : mix(MID, HOT, (t - 125) / 50);     // water colour by temperature
export class Flows {
  constructor(scene, spin) {
    this.wet = new Sprites(scene, 1400, false, 4); this.air = new Sprites(scene, 380, false, 5); this.gas = new Sprites(scene, 200, false, 5); this.fog = new Sprites(scene, 220, true, 6); this.fl = new Sprites(scene, 520, true, 7); this.all = [this.wet, this.air, this.gas, this.fog, this.fl]; this.spin = spin; this.look = 'cut'; this.ff = Array.from({ length: 520 }, () => ({ age: 9, life: 0 })); this.dr = Array.from({ length: 220 }, () => ({ d: 9 }));
    let at = 0; const w = (n, p, o) => { const s = new Stream(this.wet, at, n, p, o); at += n; return s; };
    this.zones = PATHS.zone.map(p => w(130, [p], { size: 3.3, a: .95, jit: .3 }));
    this.main = w(60, [PATHS.main], { size: 2.7, a: .95, jit: .7 }); this.ret = w(60, [PATHS.ret], { size: 2.7, a: .95, jit: .7 }); this.inside = w(100, PATHS.inside, { size: 1.3, a: .8, jit: .6 });
    const T = { size: 1.6, a: .95, jit: .25 }; this.cold = w(60, [PATHS.cold], { ...T, col: () => COLD }); this.coil = w(90, [PATHS.coil], { size: .85, a: 1, jit: 0 }); this.hot = w(34, [PATHS.hot], T); this.cmix = w(16, [PATHS.coldmix], { ...T, col: () => COLD }); this.tap = w(60, [PATHS.tap], { ...T, size: 2.2 });
    const oil = () => [1, .25, .2]; this.oilA = w(120, [PATHS.oilA], { size: 1.05, a: 1, jit: 0, col: oil }); this.oilB = w(120, [PATHS.oilB], { size: 1.05, a: 1, jit: 0, col: oil }); this.filt = w(14, [PATHS.filt], { size: .95, a: 1, jit: 0, col: oil }); this.pump = w(24, [PATHS.pump], { size: .6, a: 1, jit: 0, col: oil }); this.fill = w(60, [PATHS.fill], { size: 2.4, a: .95, jit: .9, col: oil }); this.over = w(30, [PATHS.over], { size: 2.2, a: .95, jit: .9, col: oil }); this.drip = w(16, [PATHS.relief], { size: 1.8, a: .9, jit: .3, col: () => [.6, .85, 1] });
    this.intake = new Stream(this.air, 0, 110, PATHS.air, { size: 1.1, a: .7, jit: 1.6, wide: u => u < .3 ? 2 : .7, col: () => [.62, .86, 1] }); this.flue = new Stream(this.air, 110, 150, PATHS.flue, { size: 3.4, a: .5, jit: 3 }); this.vent = new Stream(this.air, 260, 110, [PATHS.vent], { size: 1.5, a: .85, jit: .8, wide: u => u < .045 ? .25 : 1, col: () => [.9, .95, 1] });
    this.f = new FireSlice(isIron); this.fa = 0; this.setNozzle('W'); this.paint(0);
  }
  setNozzle(k) { this.noz = NOZZLES[k]; this.f.setNozzle(k); }
  // A direction inside the spray cone, picked with the nozzle's own spread. In the cutaway only the far half is drawn.
  aim(p) { let t; do t = Math.sqrt(R()); while (R() > this.noz.f(t)); const a = t * this.noz.half * Math.PI / 180; let f = R() * 6.2832; let x = Math.sin(a) * Math.cos(f); if (this.look === 'cut') x = -Math.abs(x); p.vx = x; p.vy = Math.sin(a) * Math.sin(f); p.vz = -Math.cos(a); }
  fire(dt, s) {
    const on = s.flame && this.look, V = this.v ??= new THREE.Vector3(), L = this.noz.len;
    this.ff.forEach((p, i) => { p.age += dt; if (p.age >= p.life) { if (!on) { p.life = 0; p.age = R() * .4; return this.fl.hide(i); } this.aim(p); const v = L * 4.1 * (.85 + R() * .3); p.vx *= v; p.vy *= v; p.vz *= v; const e = .9 + R() * .5; p.x = CUT + p.vx / v * e; p.y = TIP.y + p.vy / v * e; p.z = TIP.z + p.vz / v * e; p.age = 0; p.life = .26 + R() * .24; p.s = .8 + R() * .5; }
      const u = p.age / p.life, k = Math.exp(-dt * 1.6); p.vx *= k; p.vy = p.vy * k + dt * 34 * u; p.vz *= k; if (p.z < -4.3) { p.vz *= .3; p.vy += dt * 90; } if (p.y < 5) p.vy = Math.abs(p.vy) * .4; p.x += p.vx * dt; p.y += p.vy * dt; p.z = Math.max(-4.8, p.z + p.vz * dt); if (this.look === 'cut' && p.x > CUT) p.x = CUT;
      V.set(p.x, p.y, p.z); const c = u < .45 ? mix([1, .93, .62], [1, .66, .2], u / .45) : mix([1, .66, .2], [.85, .22, .06], (u - .45) / .55); this.fl.set(i, V, p.s * (.7 + u * 2.3), c, .2 * Math.min(1, u * 7) * (1 - u) ** .8); });
    const sp = s.valve && s.burnN > .05 && this.look; this.dr.forEach((p, i) => { if (!sp) { p.d = R() * 2.6; if (!p.vz) this.aim(p); return this.fog.hide(i); } p.d += dt * 17; if (p.d > 2.7) { p.d = R() * .2; this.aim(p); } V.set(CUT + p.vx * p.d, TIP.y + p.vy * p.d, TIP.z + p.vz * p.d); this.fog.set(i, V, .13 + p.d * .05, [1, .8, .5], .75 * (1 - p.d / 2.9)); });
  }
  setSize(h) { for (const s of this.all) s.m.uniforms.uH.value = h; }
  visible(v) { for (const s of this.all) s.o.visible = v; }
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
    this.zones.forEach((z, k) => { const [a, b] = PATHS.zoneHot[k], c = heatCol(s.zwN[k]); z.col = u => u < a ? hot : u > b ? c : mix(hot, c, (u - a) / (b - a)); z.frame(dt, on && s.zq[k] > .05, 8 + s.zq[k] * 7); });
    const back = heatCol(s.ret); this.main.col = () => hot; this.ret.col = () => back; this.inside.col = u => mix(back, hot, u * 1.3); this.main.frame(dt, on, v); this.ret.frame(dt, on, v); this.inside.frame(dt, on, v * .5);
    const d = o.tap && s.draw > 0, tc = heatCol(s.tc), tp = heatCol(s.tap); this.coil.col = u => mix(COLD, tc, u); this.hot.col = () => tc; this.tap.col = () => tp; this.cold.frame(dt, d, 16); this.coil.frame(dt, d, 14); this.hot.frame(dt, d, 14); this.cmix.frame(dt, d, 8); this.tap.frame(dt, d, 16);
    this.oilA.frame(dt, o.oil && s.burnN > .05 && !s.ev.tv1 && s.v1 > 1, 14); this.oilB.frame(dt, o.oil && s.burnN > .05 && !s.ev.tv2 && s.v2 > 1, 14); this.filt.frame(dt, o.oil && s.burnN > .05, 7); this.pump.frame(dt, o.oil && s.burnN > .05, 7); this.fill.frame(dt, o.oil && s.truck, 60); this.over.frame(dt, o.oil && s.over, 40); this.vent.frame(dt, o.oil && s.truck, 45); this.drip.frame(dt, s.relief, 40);
    this.intake.frame(dt, o.air && s.motor, 14); const fk = clamp((s.stackR - 150) / 350); this.flue.col = u => mix([.95, .5, .25], [.62, .58, .55], u * 1.4 + (1 - fk) * .5); this.flue.frame(dt, o.air && (s.motor || s.stackR > 230), s.motor ? 26 : 5, s.flame ? 1 : .35); this.burn(dt, s);
    for (const q of this.all) q.push();
  }
}
