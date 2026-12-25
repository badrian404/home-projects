// Snow: the uncut field, the pieces moving through the machine, the plume, and the oil streams.
import * as THREE from 'three';
import { V, AUG, IMP, CHUTE, CHUTE_H, DEFL_L, DRAIN, FILL, MUFF, chuteBack, deflAngle } from './machine.js?v=3';
const R = Math.random, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };

export class SnowField {
  constructor(scene) {
    const xs = [-420, -260]; for (let x = -150; x < -30; x += 12) xs.push(x); for (let x = -30; x < -12.5; x += 2.2) xs.push(x); xs.push(-12.35, -12.1); for (let x = -10.8; x < 11; x += 1.2) xs.push(x); xs.push(12.1, 12.35, 20, 37, 39, 42, 46, 54, 70, 100, 150, 260, 420);
    this.D = 4; this.slide = []; for (let z = -160; z <= 252; z += this.D) this.slide.push(z); this.band = []; for (let z = 25.6; z < 29; z += .4) this.band.push(z); this.ends = [-420, -260, 340, 700]; const zs = Array(this.slide.length + this.band.length + this.ends.length).fill(0);
    this.xs = xs; this.zs = zs; const n = xs.length * zs.length, idx = []; this.pos = new Float32Array(n * 3); for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.uv = new Float32Array(n * 2); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2)); g.setIndex(idx);
    { const c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d'); q.fillStyle = '#f4f7fa'; q.fillRect(0, 0, 512, 512); const dab = (n, r0, r1, col) => { for (let i = 0; i < n; i++) { const r = r0 + R() * r1, x = R() * 512, y = R() * 512; q.fillStyle = col(); for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { q.beginPath(); q.ellipse(x + ox, y + oy, r, r * .7, 0, 0, 7); q.fill(); } } }; dab(150, 8, 20, () => `rgba(150,178,205,${.05 + R() * .07})`); dab(420, 1.2, 3, () => `rgba(120,150,182,${.18 + R() * .25})`); this.stex = new THREE.CanvasTexture(c); this.stex.colorSpace = THREE.SRGBColorSpace; this.stex.wrapS = this.stex.wrapT = THREE.RepeatWrapping; this.stex.anisotropy = 4; }
    this.m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.stex, color: '#d8e3ee', roughness: .95, side: THREE.DoubleSide })); this.m.receiveShadow = true; this.m.frustumCulled = false; scene.add(this.m); this.depth = 0; this.gap = 0; this.bite = 1; this.last = '';
    const c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d'); q.fillStyle = '#5d656c'; q.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const v = 70 + R() * 70; q.fillStyle = `rgba(${v},${v + 6},${v + 12},.5)`; q.fillRect(R() * 512, R() * 512, 1 + R() * 2.5, 1 + R() * 2.5); } for (let i = 0; i < 60; i++) { q.fillStyle = `rgba(235,242,248,${.1 + R() * .25})`; q.beginPath(); q.ellipse(R() * 512, R() * 512, 2 + R() * 7, 2 + R() * 4, R() * 3, 0, 7); q.fill(); }
    q.fillStyle = '#3d444a'; q.fillRect(0, 250, 512, 5); // a joint across the driveway every 90 inches
    this.stakes = Array.from({ length: 7 }, () => { const g = new THREE.Group(), or = new THREE.MeshStandardMaterial({ color: '#ff6a1a', roughness: .5 }), wh = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .4 }); const a = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 30, 10), or), b = new THREE.Mesh(new THREE.CylinderGeometry(.52, .52, 4, 10), wh); a.position.y = 15; b.position.y = 25; a.castShadow = true; g.add(a, b); scene.add(g); return g; });
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping; this.tex.repeat.set(10, 10); this.tex.anisotropy = 4; const p = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ map: this.tex, roughness: .95 })); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; scene.add(p);
  }
  h(x, z, dist) { // height of the snow at a point beside or ahead of the machine
    const w = z + dist, lawn = 5 + 2.5 * noise(x * .05, w * .05), full = this.depth * (1 + .22 * (noise(x * .16 + 9, w * .16) - .5));
    if (x > 38) return Math.max(lawn, full) * clamp((x - 38) / 6); if (x > 12.2) return -.2; const lawnR = x < -58 ? lawn * clamp((-58 - x) / 6) : 0;
    if (x < -12.2) return Math.max(full, lawnR) || -.2; if (x > -12 + 24 * this.bite) return -.2; if (full < .3) return -.2; const face = this.gap + 26.3 + .9 * noise(x * .5, w * .7); return z > face ? full : -.2; }
  update(s, dist, dt) {
    const k = dt ? 1 - Math.exp(-dt * 3) : 1; this.depth += (s.depth - this.depth) * k; this.bite = s.bite; this.gap = s.gap; const key = [this.depth.toFixed(2), dist.toFixed(2), s.bite, s.gap.toFixed(2)].join(); if (key === this.last) return; this.last = key;
    // Rows ride along with the snow, so the surface keeps its shape while it slides past. Only the band at the cut face stays with the machine.
    const off = ((dist % this.D) + this.D) % this.D, zs = this.zs; let j = 0; for (const z of this.slide) zs[j++] = z - off; for (const z of this.band) zs[j++] = z + s.gap; for (const z of this.ends) zs[j++] = z; zs.sort((a, b) => a - b);
    let q = 0, u = 0; const T = 72, wrap = dist % (T * 1000); for (const z of zs) for (const x of this.xs) { this.pos[q] = x; this.pos[q + 1] = this.h(x, z, dist); this.pos[q + 2] = z; q += 3; this.uv[u++] = x / T; this.uv[u++] = (z + wrap) / T; } this.g.attributes.position.needsUpdate = this.g.attributes.uv.needsUpdate = true; this.g.computeVertexNormals(); this.tex.offset.y = -dist / 90;
    this.stakes.forEach((o, i) => { const P = 72, L = P * this.stakes.length, w = i * P - dist; o.position.set(-34, 0, ((w + 170) % L + L) % L - 170); });
  }
}

class Sprites {
  constructor(scene, n) { this.n = n; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.z = new Float32Array(n); const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('aS', new THREE.BufferAttribute(this.z, 1));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 800 } }, vertexShader: 'attribute vec4 aC;attribute float aS;varying vec4 vC;uniform float uH;void main(){vC=aC;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=aC.a<=0.?0.:aS*uH*projectionMatrix[1][1]*.5/-m.z;}', fragmentShader: 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);a*=a;if(a*vC.a<.004)discard;gl_FragColor=vec4(vC.rgb,vC.a*a);\n#include <colorspace_fragment>\n}' });
    const o = new THREE.Points(g, this.m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o); this.o = o; }
  set(i, p, s, r, g, b, a) { this.p[i * 3] = p.x; this.p[i * 3 + 1] = p.y; this.p[i * 3 + 2] = p.z; this.z[i] = s; const q = i * 4; this.c[q] = r; this.c[q + 1] = g; this.c[q + 2] = b; this.c[q + 3] = a; }
  hide(i) { this.c[i * 4 + 3] = 0; }
  push() { for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true; }
}

const G = 386, SLOW = .55; // flight is shown at just over half speed
export class SnowFlow {
  constructor(scene, field) {
    this.field = field; this.N = 2200; this.L = []; this.acc = 0; this.mist = new Sprites(scene, 240); this.mi = 0; this.ml = Array.from({ length: 240 }, () => ({ life: 0, p: V(0, 0, 0), v: V(0, 0, 0) })); this.puffAcc = 0;
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .9, flatShading: true, emissive: '#8fa9c0', emissiveIntensity: .18 }); this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat, this.N); this.mesh.frustumCulled = false; scene.add(this.mesh); this.o = new THREE.Object3D();
    this.pack = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.15, 0), mat, 170); this.pack.frustumCulled = false; scene.add(this.pack); this.pk = Array.from({ length: 170 }, (_, i) => ({ h: -5 + 20 * i / 170, w: R() * 2 - 1, d: R(), r: R() * 6, s: .7 + R() * .5 }));
    const om = new THREE.MeshPhysicalMaterial({ color: '#2a1606', roughness: .1 }); this.drain = new THREE.Mesh(new THREE.CylinderGeometry(.16, .24, 1, 10), om); this.pour = new THREE.Mesh(new THREE.CylinderGeometry(.13, .1, 1, 10), new THREE.MeshPhysicalMaterial({ color: '#d79a35', roughness: .1 })); scene.add(this.drain, this.pour);
  }
  clear() { this.L.length = 0; for (const m of this.ml) m.life = 0; }
  chutePoint(h, back, w, yaw, defl) { // point at height h above the chute base, distance `back` in from the back wall
    const dx = Math.sin(yaw), dz = Math.cos(yaw); let u, y; if (h <= CHUTE_H) { u = chuteBack(Math.max(0, h)) + back; y = h; } else { const a = deflAngle(defl), k = h - CHUTE_H, sa = Math.sin(a), ca = Math.cos(a); u = chuteBack(CHUTE_H) + sa * k + ca * back; y = CHUTE_H + ca * k - sa * back; }
    return V(CHUTE.x + dx * u + dz * w, CHUTE.y + y, CHUTE.z + dz * u - dx * w); }
  mistAdd(p, v, s, a, c = [1, 1, 1], life = 1.4) { const m = this.ml[this.mi = (this.mi + 1) % this.ml.length]; m.p.copy(p); m.v.copy(v); m.s = s; m.a = a; m.c = c; m.t = 0; m.life = life; }
  step(s, r, dt, spinImp, spinAug, dist, dDist) {
    const yaw = s.yaw * Math.PI / 180, size = [.27, .36, .5, .58][s.type], rate = clamp(r.tph / 55, 0, 1.25) * 520 * (r.impRpm > 300 ? 1 : 0); this.acc += rate * dt; const L = this.L;
    while (this.acc > 1) { this.acc--; if (L.length >= this.N) continue; const lo = -11.3, hi = Math.min(-12 + 24 * s.bite, s.shear ? -1 : 99, 11.3); L.push({ k: 0, u: 0, x0: lo + R() * (hi - lo), y0: R() * s.depth, a: 1.2 + R() * .9, r: 3.6 + R() * 2, z: R(), w: R() * 2 - 1, b: .25 + R() * R() * 2.2, s: size * (.55 + R() * .9), q: R() * 6, p: V(0, 0, 0), v: V(0, 0, 0) }); }
    const on = r.impRpm > 200, stuck = s.jam > .5, wI = Math.max(3, spinImp);
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i];
      if (p.k === 0) { if (on) { p.u += dt / (.5 + Math.abs(p.x0) * .07); p.a += spinAug * dt; } const u = p.u, a = p.a, xi = p.x0 * (1 - .82 * clamp(u * 1.15)), e = clamp(u * 4), ay = AUG.y + p.r * Math.cos(a), az = AUG.z + p.r * Math.sin(a), t = clamp((u - .72) / .28); p.p.set(xi * (1 - t) + t * p.w * 2.5, (p.y0 * (1 - e) + ay * e) * (1 - t) + (IMP.y - 2.4 + p.w) * t, ((27 + p.z) * (1 - e) + az * e) * (1 - t) + 13.4 * t); if (p.p.y < .3) p.p.y = .3; if (u >= 1) { p.k = 1; p.th = Math.atan2(p.p.y - IMP.y, p.p.x); if (p.th > 0) p.th -= 6.283; p.rr = Math.hypot(p.p.x, p.p.y - IMP.y); p.zz = 10 + p.z * 2.9; } }
      else if (p.k === 1) { if (on) { p.th += wI * dt; p.rr += (5.5 - p.b * .6 - p.rr) * Math.min(1, dt * 7); } p.p.set(p.rr * Math.cos(p.th), IMP.y + p.rr * Math.sin(p.th), p.p.z + (p.zz - p.p.z) * Math.min(1, dt * 9)); if (p.th > .15 + p.b * .12) { p.k = 2; p.p.y += R() * dt * 90; p.h = p.p.y - CHUTE.y; p.h0 = p.h; p.f = p.p.clone(); } }
      else if (p.k === 2) { if (!stuck) p.h += dt * (95 + p.h * 3); const t = clamp((p.h - p.h0) / (1 - p.h0)), c = this.chutePoint(Math.max(p.h, .01), p.b, p.w * 2.5, yaw, s.defl); if (p.h < 1) { p.p.set(p.f.x + (c.x - p.f.x) * t * t, CHUTE.y + p.h, p.f.z + (c.z - p.f.z) * t * t); } else p.p.copy(c); if (p.h > CHUTE_H + DEFL_L) { p.k = 3; const el = r.elev + (R() - .5) * .16, v = (r.throwV * 39.37 || 400) * (.82 + R() * .3), y2 = yaw + (R() - .5) * .16; p.v.set(Math.sin(y2) * Math.cos(el) * v, Math.sin(el) * v, Math.cos(y2) * Math.cos(el) * v); p.p.addScaledVector(p.v, R() * dt * SLOW); if (R() < .35) this.mistAdd(p.p, p.v.clone().multiplyScalar(.3), 7 + R() * 7, [.32, .2, .1, .12][s.type]); } if (stuck && R() < dt * 2) L.splice(i, 1); }
      else if (p.k === 3) { const d = dt * SLOW, sp = p.v.length(), dr = [.0024, .0013, .0015, .0014][s.type]; p.v.multiplyScalar(Math.max(0, 1 - dr * sp * d)); p.v.y -= G * d; p.p.addScaledVector(p.v, d); p.p.z -= dDist; const gh = Math.max(0, this.field.h(p.p.x, p.p.z, dist)); if (p.p.y < gh + .1) { p.p.y = gh + .1; p.k = 4; p.u = 0; if (R() < .1) this.mistAdd(p.p, V(0, 8, 0), 9, .16); } }
      else { p.u += dt; p.p.z -= dDist; if (p.u > 1.6) { L.splice(i, 1); continue; } }
    }
    this.puffAcc += dt * (s.run > .5 ? 7 + r.load * 9 : 0); while (this.puffAcc > 1) { this.puffAcc--; const c = s.foul ? [.2, .2, .21] : [.86, .89, .92]; this.mistAdd(MUFF.clone().add(V(0, .3, .4)), V(4 + R() * 6, 9 + R() * 8, 14 + R() * 8), 3, s.foul ? .5 : .2, c, 1.6); }
    for (const m of this.ml) if (m.life > 0) { m.t += dt; if (m.t > m.life) { m.life = 0; continue; } m.p.addScaledVector(m.v, dt); m.v.multiplyScalar(1 - 1.2 * dt); m.p.z -= dDist; }
  }
  draw(s, time) {
    const o = this.o, L = this.L, n = L.length; for (let i = 0; i < n; i++) { const p = L[i]; o.position.copy(p.p); o.rotation.set(p.q + time, p.q * 2, 0); o.scale.setScalar(p.k === 4 ? p.s * (1 - p.u / 1.7) : p.s); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); } this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
    const k = Math.round(s.pack * 170); this.pack.count = k; const yaw = s.yaw * Math.PI / 180; for (let i = 0; i < k; i++) { const p = this.pk[i]; if (p.h < 0) o.position.set(CHUTE.x + 1.6 + p.w * 1.6, CHUTE.y + p.h * 1.3, CHUTE.z + (p.d - .5) * 3); else o.position.copy(this.chutePoint(p.h, .7 + p.d * 3.2, p.w * 2.4, yaw, s.defl)); o.rotation.set(p.r, p.r * 2, 0); o.scale.setScalar(p.s); o.updateMatrix(); this.pack.setMatrixAt(i, o.matrix); } this.pack.instanceMatrix.needsUpdate = true;
    this.ml.forEach((m, i) => { if (m.life > 0) { const k2 = m.t / m.life; this.mist.set(i, m.p, m.s * (1 + k2 * 2.4), ...m.c, m.a * (1 - k2)); } else this.mist.hide(i); }); this.mist.push();
    const bar = (m, on, a, b, w) => { m.visible = on; if (!on) return; m.position.copy(a).lerp(b, .5); m.scale.set(w, a.distanceTo(b), w); m.quaternion.setFromUnitVectors(V(0, -1, 0), b.clone().sub(a).normalize()); }; const wob = 1 + .14 * Math.sin(time * 23);
    bar(this.drain, s.flow > .5, DRAIN.clone().add(V(0, -.1, -.1)), V(DRAIN.x, .5, DRAIN.z - 1.1), wob); bar(this.pour, s.pour > .5, FILL.clone().add(V(.1, 1.7, 0)), FILL.clone().add(V(-.1, -.6, 0)), wob);
  }
}

/** Wet snow that sticks to the auger ribbons, spokes and tube. Turns with each auger. */
export class AugerCake {
  constructor(spin) {
    const mat = new THREE.MeshStandardMaterial({ color: '#f2f7fc', roughness: .95, emissive: '#8fa9c0', emissiveIntensity: .12 }), geo = new THREE.IcosahedronGeometry(1, 1), o = new THREE.Object3D(); this.o = o; this.last = -1;
    this.sides = [['augL', 1, 0], ['augR', -1, 1.1]].map(([id, s, phase]) => { const N = 330, x0 = 2.4, x1 = 11.4, k = 1.45 * 2 * Math.PI / (x1 - x0), L = []; // same helix as the ribbon in machine.js
      for (let i = 0; i < N; i++) { const kind = i % 10, e = R(); let x, a, r, z; if (kind < 7) { x = x0 + (x1 - x0) * R(); a = phase + k * (x - x0) - .06 - R() * .2; r = 3.7 + R() * 1.9; z = .42 + R() * .5; } else if (kind < 9) { const q = Math.floor(R() * 6); x = x0 + .25 + (x1 - x0 - .5) * q / 5 + (R() - .5) * .9; a = phase + k * (x0 + .25 + (x1 - x0 - .5) * q / 5 - x0) - .12; r = 1.2 + R() * 2.8; z = .35 + R() * .42; } else { x = x0 + .8 + (x1 - x0 - 1) * R(); if (Math.abs(x - 4.2) < 1) x += 2; a = R() * 6.28; r = .95; z = .35 + R() * .35; }
        L.push({ x: s * x, a, r, z, t: e * .7, f: .6 + R() * .3 }); }
      const m = new THREE.InstancedMesh(geo, mat, N); m.frustumCulled = false; m.receiveShadow = true; spin[id].add(m); return { m, L }; });
  }
  set(c) { if (Math.abs(c - this.last) < .008) return; this.last = c; const o = this.o; for (const { m, L } of this.sides) { m.visible = c > .01; L.forEach((p, i) => { const g = clamp((c - p.t) * 3.3); o.position.set(p.x, p.r * Math.cos(p.a), p.r * Math.sin(p.a)); o.rotation.set(p.a, 0, 0); o.scale.set(p.z * p.f * g + 1e-4, p.z * g + 1e-4, p.z * g + 1e-4); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; } }
}
