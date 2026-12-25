import * as THREE from 'three';
import { ExhaustFlow } from './fluid.js';
import { PATHS, OUTLET } from './generator.js';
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
  set(i, p, s, c, a) { const k = i * 3, q = i * 4; this.p[k] = p.x; this.p[k + 1] = p.y; this.p[k + 2] = p.z; this.z[i] = s; this.c[q] = c[0]; this.c[q + 1] = c[1]; this.c[q + 2] = c[2]; this.c[q + 3] = a; }
  hide(i) { this.c[i * 4 + 3] = 0; }
  push() { for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true; }
}
// Dots that ride along drawn paths. col(u) gives colour along the way.
class Stream {
  constructor(spr, from, n, curves, o) { Object.assign(this, { spr, from, n, curves, o }); this.len = curves.map(c => c.getLength()); this.d = Array.from({ length: n }, (_, i) => ({ u: R(), c: i % curves.length, j: new THREE.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(o.jit || 0), s: .7 + R() * .6 })); this.v = new THREE.Vector3(); }
  frame(dt, on, speed, alpha = 1) {
    for (let i = 0; i < this.n; i++) { const d = this.d[i], k = this.from + i; if (!on) { this.spr.hide(k); continue; }
      d.u += dt * speed * d.s / this.len[d.c]; if (d.u > 1) { d.u -= 1; d.s = .7 + R() * .6; }
      this.curves[d.c].getPointAt(clamp(d.u), this.v); const w = this.o.wide ? this.o.wide(d.u) : 1; this.v.addScaledVector(d.j, w); this.spr.set(k, this.v, this.o.size, this.o.col(d.u), this.o.a * alpha * Math.min(1, d.u * 8, (1 - d.u) * 8)); } }
}
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * clamp(t));
export class Flows {
  constructor(scene) {
    this.air = new Sprites(scene, 620, false, 4); this.glow = new Sprites(scene, 330, true, 6); this.gas = new Sprites(scene, 520, false, 5); this.all = [this.air, this.glow, this.gas];
    const blue = [.35, .68, 1], red = [1, .42, .2];
    this.st = {
      cool: new Stream(this.air, 0, 200, PATHS.cool, { size: .75, a: .75, jit: 1.6, wide: u => u < .15 ? 2.4 : 1, col: u => mix(blue, red, (u - .35) * 1.7) }),
      alt: new Stream(this.air, 200, 150, PATHS.alt, { size: .7, a: .75, jit: 1, wide: u => u < .2 ? 2 : .8, col: u => mix(blue, [1, .75, .3], (u - .3) * 1.5) }),
      intake: new Stream(this.air, 350, 130, PATHS.intake, { size: .62, a: .8, jit: .7, wide: u => u < .3 ? 2.5 : .7, col: u => u < .62 ? [.6, .9, 1] : [.95, .8, .35] }),
      fuel: new Stream(this.air, 480, 60, PATHS.fuel, { size: .5, a: .95, jit: .12, col: () => [1, .66, .16] }),
      ex: new Stream(this.glow, 0, 150, PATHS.exhaust, { size: 1, a: .5, jit: .8, col: u => mix([1, .5, .16], [.55, .3, .22], u) }),
    };
    this.f = new ExhaustFlow(6.4); this.fa = 0; this.pp = Array.from({ length: 520 }, () => ({ on: 0 })); this.next = 0; this.emit = 0; this.v = new THREE.Vector3();
  }
  setSize(h) { for (const s of this.all) s.m.uniforms.uH.value = h; }
  visible(v) { for (const s of this.all) s.o.visible = v; }
  puff(s) { const p = this.pp[this.next]; this.next = (this.next + 1) % this.pp.length; Object.assign(p, { on: 1, x: .9 + R() * .5, y: 12 + (R() - .5) * 1, z: (R() - .5) * .8, vz: (R() - .5) * 3, age: 0, life: 2.5 + R() * 2.5, k: s.smoke }); }
  plume(dt, s) {
    const run = s.fire ? clamp(.4 + .6 * s.pct / 100) * clamp(s.rpm / 3000) : 0;
    this.fa += dt; let it = 0; while (this.fa > 1 / 45 && it++ < 2) { this.f.drive(1 / 45, run, s.fire ? .9 : 0, s.smoke, s.time); this.fa -= 1 / 45; } if (it >= 2) this.fa = 0;
    if (s.fire) { this.emit += dt * 95; while (this.emit > 1) { this.puff(s); this.emit--; } }
    const base = mix([.80, .84, .86], [.16, .16, .17], (s.smoke - .3) * 2.2);
    this.pp.forEach((p, i) => { if (!p.on) return this.gas.hide(i); p.age += dt; p.x += this.f.velX(p.x, p.y) * dt; p.y += this.f.velY(p.x, p.y) * dt; p.z += p.vz * dt; if (p.age > p.life || p.x > 46 || p.y > 44) { p.on = 0; return this.gas.hide(i); }
      const q = p.age / p.life; this.v.set(OUTLET.x + p.z, Math.max(.3, p.y), OUTLET.z - p.x); this.gas.set(i, this.v, 1.5 + q * 7, base, clamp(p.k * .55 + .05, 0, .5) * Math.min(1, p.age * 14) * (1 - q)); });
  }
  settle(s, sec) { for (const p of this.pp) p.on = 0; for (let t = 0; t < sec; t += .05) this.plume(.05, s); }
  frame(dt, s, o) {
    const k = clamp(s.rpm / 3600), st = this.st;
    st.cool.frame(dt, o.cool && k > .05, 26 * k); st.alt.frame(dt, o.cool && k > .05, 20 * k); st.intake.frame(dt, o.gas && k > .05, 9 + 20 * k * s.thr); st.fuel.frame(dt, o.gas && s.valve && s.tank > 0 && (s.fire || !s.full), 3 + s.burn * 6);
    st.ex.frame(dt, o.gas && s.fire, 16 + 16 * s.pct / 100); this.plume(dt, s);
    // Current. AC sways back and forth in step with the rotor; the DC to the rotor goes round one way.
    const n = 110, sway = Math.sin(s.ang * Math.PI / 180) * .014, a = [s.a1, s.a2]; this.dc = ((this.dc || 0) + dt * .1 * s.field) % 1;
    for (let i = 0; i < n; i++) { const L = i % 2, amp = a[L], u = (i + .5) / n + sway * (L ? -1 : 1) * clamp(.4 + amp / 20); if (!o.power || amp < .3 || u < 0 || u > 1) { this.glow.hide(150 + i); continue; } PATHS.power.getPointAt(u, this.v); this.v.y += L ? .16 : -.16; this.glow.set(150 + i, this.v, .55 + amp * .022, L ? [1, .78, .2] : [1, .42, .16], .95); }
    for (let i = 0; i < 60; i++) { if (!o.power || s.field < .05) { this.glow.hide(260 + i); continue; } PATHS.excite.getPointAt((i / 60 + this.dc) % 1, this.v); this.glow.set(260 + i, this.v, .4, [.25, .95, .82], clamp(.3 + s.field * .4)); }
    for (const q of this.all) q.push();
  }
}
