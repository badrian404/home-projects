import * as THREE from 'three';
import { FireboxFlow, PlumeFlow } from './fluid.js';
import { POT, AUG_L, AUG_U, CHUTE_A, CHUTE_B, CAP, exhaustPath, intakePaths, convPaths } from './stove.js';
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
  set(i, x, y, z, s, r, g, b, a) { const k = i * 3, q = i * 4; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.z[i] = s; this.c[q] = r; this.c[q + 1] = g; this.c[q + 2] = b; this.c[q + 3] = a; }
  hide(i) { this.c[i * 4 + 3] = 0; }
  push() { for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true; }
}

// ---------- pellets: real falling bodies with pellet-to-pellet and pot contact ----------
const PM = .0024, PR = .19, GRAV = 386;
export class Pellets {
  constructor(scene) {
    this.max = 190; this.list = []; this.n = 0;
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(.13, .13, .72, 8), new THREE.MeshStandardMaterial({ color: '#fff', roughness: .85, emissive: '#000' }), this.max);
    this.glow = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .14, .73, 8), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), this.max);
    this.mesh.castShadow = true; for (const m of [this.mesh, this.glow]) { m.frustumCulled = false; scene.add(m); }
    this.tube = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .14, .7, 7), new THREE.MeshStandardMaterial({ color: '#c79a62', roughness: .85 }), 70); this.tube.frustumCulled = false; scene.add(this.tube);
    this.dir = AUG_U.clone().sub(AUG_L).normalize(); this.len = AUG_L.distanceTo(AUG_U); this.side = new THREE.Vector3(0, 0, 1); this.up = new THREE.Vector3().crossVectors(this.side, this.dir);
    this.tp = Array.from({ length: 70 }, (_, i) => ({ u: i / 70, a: R() * 6.28, r: .25 + R() * .4, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)) }));
    this.o = new THREE.Object3D(); this.col = new THREE.Color(); this.acc = 0; this.rev = 0;
  }
  spawn(where) {
    if (this.list.length >= this.max) return;
    const p = { v: new THREE.Vector3(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)), w: new THREE.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(14), heat: 0, sz: 1, dying: false, s: 0, sv: 12, lat: (R() - .5) * 1.2, len: .75 + R() * .5, tone: R() };
    if (where === 'chute') { p.mode = 0; p.p = CHUTE_A.clone(); }
    else { p.mode = 1; const a = R() * 6.28, r = Math.sqrt(R()) * 1.6; p.p = new THREE.Vector3(POT.x + r * Math.cos(a), 12.8 + R() * 1.9, POT.z + r * Math.sin(a)); p.heat = where; }
    this.list.push(p);
  }
  reset(mass, heat) { this.list = []; const n = Math.round(mass / PM); for (let i = 0; i < n; i++) this.spawn(heat * (.4 + R() * .6)); for (let i = 0; i < 90; i++) this.phys(1 / 240); for (const p of this.list) p.v.set(0, 0, 0); }
  phys(dt) {
    const L = this.list, sl = CHUTE_B.clone().sub(CHUTE_A), len = sl.length(); sl.normalize();
    const acc = GRAV * (-sl.y - .22 * Math.hypot(sl.x, sl.z));
    for (const p of L) {
      if (p.mode === 0) { p.sv += acc * dt; p.s += p.sv * dt; p.p.copy(CHUTE_A).addScaledVector(sl, p.s); p.p.x += p.lat * Math.min(1, p.s); p.p.y += .1 + Math.abs(Math.sin(p.s * 2.1 + p.tone * 6)) * .25; if (p.s > len) { p.mode = 1; p.v.copy(sl).multiplyScalar(p.sv * .8); } }
      else { p.v.y -= GRAV * dt; p.p.addScaledVector(p.v, dt); }
    }
    for (let it = 0; it < 2; it++) {
      for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.mode !== 1) continue;
        for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (b.mode !== 1) continue; const dy = a.p.y - b.p.y, r = PR * (a.sz + b.sz); if (dy > r || dy < -r) continue; const dx = a.p.x - b.p.x, dz = a.p.z - b.p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= r * r || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), k = (r - d) / d * .5, nx = dx / d, ny = dy / d, nz = dz / d; a.p.x += dx * k; a.p.y += dy * k; a.p.z += dz * k; b.p.x -= dx * k; b.p.y -= dy * k; b.p.z -= dz * k;
          const vn = (a.v.x - b.v.x) * nx + (a.v.y - b.v.y) * ny + (a.v.z - b.v.z) * nz; if (vn < 0) { const J = -vn * .6; a.v.x += nx * J; a.v.y += ny * J; a.v.z += nz * J; b.v.x -= nx * J; b.v.y -= ny * J; b.v.z -= nz * J; } } }
      for (const p of L) { if (p.mode !== 1) continue; const fy = 12.45 + PR * p.sz;
        if (p.p.y < fy) { p.p.y = fy; if (p.v.y < 0) p.v.y *= -.25; p.v.x *= .8; p.v.z *= .8; }
        const x = p.p.x - POT.x, z = p.p.z - POT.z, r = Math.hypot(x, z), lim = (p.p.y < 14.8 ? 1.85 + (p.p.y - 12.4) * .22 : 2.6) - PR * p.sz;
        if (r > lim) { const nx = x / r, nz = z / r; if (p.p.y < 14.8 || p.p.z > POT.z) { p.p.x = POT.x + nx * lim; p.p.z = POT.z + nz * lim; const vn = p.v.x * nx + p.v.z * nz; if (vn > 0) { p.v.x -= 1.35 * vn * nx; p.v.z -= 1.35 * vn * nz; } p.v.y *= .96; } } }
    }
    for (const p of L) if (p.mode === 1) p.v.multiplyScalar(1 - 1.6 * dt);
  }
  frame(dt, s, speed) {
    const L = this.list, want = Math.round(s.mass / PM), vis = clamp(speed, 0, 8);
    if (s.feed && speed > 0) { this.rev += dt * .55 * vis; this.acc += dt * Math.min(12, 1.04 * speed); while (this.acc > 1) { this.acc--; this.spawn('chute'); } }
    const alive = L.filter(p => !p.dying); if (Math.abs(alive.length - want) > 60) this.reset(s.mass, s.flame > .05 ? 1 : 0);
    else if (alive.length > want + 2) { const k = alive.find(p => p.mode === 1); if (k) k.dying = true; }
    else if (alive.length < want - 8 && speed > 0) this.spawn(s.flame > .05 ? .5 : 0);
    const n = Math.min(5, Math.max(1, Math.ceil(dt * 240))); for (let i = 0; i < n; i++) this.phys(Math.min(1 / 200, dt / n));
    const o = this.o, tgt = s.flame > .03 ? 1 : clamp(s.smoke) * .45;
    this.list = L.filter(p => p.sz > .12);
    this.list.forEach((p, i) => {
      if (p.dying) p.sz -= dt * 1.4;
      if (p.mode === 1) p.heat += (tgt * (p.p.y < 13.9 ? 1 : .75) - p.heat) * Math.min(1, dt * .5 * Math.max(1, vis * .5));
      const sp = p.v.length(); if (p.mode === 0 || sp > 9) { o.quaternion.setFromAxisAngle(p.w.clone().normalize(), dt * Math.min(14, sp * .5)); p.q.premultiply(o.quaternion); }
      o.position.copy(p.p); o.quaternion.copy(p.q); o.scale.set(p.sz, p.sz * p.len, p.sz); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.glow.setMatrixAt(i, o.matrix);
      this.col.setHSL(.085, .45 * (1 - clamp(p.heat * 2)), .55 - .47 * clamp(p.heat * 2) + p.tone * .06); this.mesh.setColorAt(i, this.col);
      const e = s.flame > .02 ? clamp(p.heat * 1.4 - .5) * (.65 + .35 * Math.sin(s.time * 5 + p.tone * 30)) : 0; this.col.setRGB(e * 1.1, e * .3, e * .05); this.glow.setColorAt(i, this.col);
    });
    this.mesh.count = this.glow.count = Math.min(this.max, this.list.length);
    for (const m of [this.mesh, this.glow]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    const adv = s.feed && speed > 0 ? dt * .55 * vis * 1.5 / this.len : 0;
    this.tp.forEach((p, i) => { p.u += adv; if (p.u > 1) { p.u -= 1; p.a = R() * 6.28; } if (adv) p.a += dt * vis * .5;
      const c = Math.cos(p.a) * p.r, d = Math.sin(p.a) * p.r - .28; o.position.copy(AUG_L).addScaledVector(this.dir, p.u * (this.len - .6)).addScaledVector(this.side, c).addScaledVector(this.up, d); o.quaternion.copy(p.q); o.scale.setScalar(1); o.updateMatrix(); this.tube.setMatrixAt(i, o.matrix); }); this.tube.instanceMatrix.needsUpdate = true;
  }
}

// ---------- flame, smoke and airflow ----------
const mix = (a, b, t) => a + (b - a) * t;
export class Flow {
  constructor(scene) {
    this.fb = new FireboxFlow(); this.pl = new PlumeFlow(CAP.x, CAP.y);
    this.gas = new Sprites(scene, 2600, false, 6); this.fire = new Sprites(scene, 620, true, 8); this.air = new Sprites(scene, 1260, false, 7);
    this.G = Array.from({ length: 2600 }, () => ({ on: 0 })); this.F = Array.from({ length: 620 }, () => ({ l: 0 })); this.gi = 0; this.ga = 0; this.fa = 0;
    this.A = Array.from({ length: 1260 }, (_, i) => i < 860 ? { k: 1, lane: i % 9, u: R(), ox: (R() - .5) * 1.7, oy: (R() - .5) * 1.1, oz: (R() - .5) * .9 } : { k: 0, lane: i % 5, u: R(), ox: (R() - .5) * 1.2, oy: (R() - .5) * 1.2, oz: (R() - .5) * 1.2 });
    this.exL = exhaustPath.getLength(); this.exP = exhaustPath.getSpacedPoints(400); this.inP = intakePaths.map(c => c.getSpacedPoints(200)); this.cvP = convPaths.map(c => c.getSpacedPoints(200));
    this.slice = this.makeSlice(scene);
  }
  makeSlice(scene) {
    const f = this.fb, d = new Uint8Array(f.nx * f.ny * 4), t = new THREE.DataTexture(d, f.nx, f.ny); t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(f.nx * f.h, f.ny * f.h), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.rotation.y = -Math.PI / 2; m.position.set(-.05, f.y0 + f.ny * f.h / 2, f.x0 + f.nx * f.h / 2); m.visible = false; m.renderOrder = 5; scene.add(m);
    const n = 16 * 18, ar = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)), new THREE.LineBasicMaterial({ color: '#fff', transparent: true, opacity: .75 })); ar.frustumCulled = false; ar.visible = false; ar.renderOrder = 9; scene.add(ar);
    return { d, t, m, ar };
  }
  lut(P, u, o) { const x = clamp(u) * (P.length - 1), i = Math.min(P.length - 2, x | 0), f = x - i, a = P[i], b = P[i + 1]; o.x = mix(a.x, b.x, f); o.y = mix(a.y, b.y, f); o.z = mix(a.z, b.z, f); return o; }
  frame(dt, s, opt) {
    dt = Math.min(dt, 1 / 30); const exh = s.exhF, sm = clamp(s.smoke), fl = s.flame;
    this.fb.drive(dt, exh, fl, sm); this.pl.drive(dt, exh, clamp((s.exT - 70) / 350), sm, s.time);
    const G = this.G, tmp = this._t ??= new THREE.Vector3(), fb = this.fb, pl = this.pl, tr = opt.exhaust, gn = G.length;
    this.ga += dt * (exh > .05 ? 60 + 230 * Math.max(sm, tr ? .55 : fl * .3) : 25 * sm); const potTop = 13.4;
    while (this.ga > 1) { this.ga--; const g = G[this.gi = (this.gi + 1) % gn], a = R() * 6.28, r = Math.sqrt(R()) * 1.8; Object.assign(g, { on: 1, x: r * Math.cos(a), y: potTop + R() * .8, z: POT.z + r * Math.sin(a) * .9, u: 0, ox: 0, oy: 0, oz: 0, sm, age: 0, sd: R(), xt: (R() * 2 - 1) * 7.6, hot: Math.max(fl, .15) }); }
    const hotK = clamp((s.exT - 70) / 380);
    for (let i = 0; i < gn; i++) {
      const g = G[i]; if (!g.on) { this.gas.hide(i); continue; } g.age += dt;
      let size, a = g.sm * .55, trA = tr ? .3 : 0;
      if (g.on === 1) {
        const vz = fb.velX(g.z, g.y), vy = fb.velY(g.z, g.y); let nz = g.z + vz * dt, ny = g.y + vy * dt; if (g.y > 25.2) { nz -= dt * 7 * exh; ny -= dt * (g.y - 25.2) * 6 * R(); }
        if (fb.isSolid(nz, g.y)) nz = g.z; if (fb.isSolid(nz, ny)) ny = g.y; g.z = nz; g.y = ny;
        const inGap = g.z < .55; g.x += (inGap ? (5.5 - g.x) * clamp((19 - g.y) / 6) * 2.4 : Math.sin(g.age * 3 + g.sd * 40) * 2.2 + (g.xt - g.x) * .9 * clamp((g.y - 15) / 8)) * dt; g.x = clamp(g.x, -8.2, 8.2);
        size = 1.1 + Math.min(2.2, g.age * .9); if (inGap) size = 1.3;
        if (inGap && g.y < 13.3) { g.on = 2; g.u = 0; g.ox = g.x - 5.5; g.oy = g.y - 13.2; g.oz = g.z + .4; g.r0 = R() * 6.28; g.rr = Math.sqrt(R()) * 1.05; }
        if (g.age > 7) g.on = 0; else if (g.age > 5) { const q = (7 - g.age) / 2; a *= q; trA *= q; }
      } else if (g.on === 2) {
        g.u += dt * (8 + 62 * exh) / this.exL; this.lut(this.exP, g.u, tmp); const k = clamp(1 - g.u * 14), an = g.r0 + g.age * 1.3; g.x = tmp.x + g.ox * k + Math.cos(an) * g.rr * (1 - k) * .9; g.y = tmp.y + g.oy * k + Math.sin(an) * g.rr * (1 - k) * (g.u > .74 ? .15 : .8); g.z = tmp.z + g.oz * k + Math.sin(an + 1) * g.rr * (1 - k) * (g.u > .7 ? .95 : .4); size = 1.35;
        if (g.u >= 1) { g.on = 3; g.pt = 0; g.vz = (R() - .5) * 2.4; g.y = CAP.y + .7; }
      } else {
        g.pt += dt; const vx = pl.velX(g.x, g.y), vy = pl.velY(g.x, g.y); g.x += (vx + (R() - .5) * 5) * dt; g.y += (vy + .8) * dt; g.z += g.vz * dt; size = 1.6 + g.pt * 1.5;
        const fd = clamp(1 - g.pt / 5.5); a = g.sm * .62 * fd; trA *= fd * .8; if (g.pt > 5.5 || g.y > 81 || g.x > 23) g.on = 0;
      }
      const al = Math.max(a, trA), t = al > 0 ? a / Math.max(a + trA, 1e-3) : 1, h = g.on === 1 ? g.hot : hotK;
      this.gas.set(i, g.x, g.y, g.z, size * (a > trA ? 1 : .55), mix(.25 + .75 * h, .62, t), mix(.6 - .32 * h, .63, t), mix(.95 - .88 * h, .64, t), al);
    }
    this.gas.push();
    // flame: hot gas parcels carried by the same velocity field
    const F = this.F, f = clamp(fl, 0, 1.2); this.fa += dt * 620 * Math.pow(f, .55); let fi = 0;
    for (let i = 0; i < F.length; i++) {
      const p = F[i];
      if (p.l <= 0) { if (this.fa > 1 && f > .015) { this.fa--; const a = R() * 6.28, r = Math.sqrt(R()) * (1 + .75 * f); p.x = r * Math.cos(a); p.z = POT.z + r * Math.sin(a) * .95; p.y = 13 + R() * .7; p.l = p.L = (.16 + .36 * R()) * (.45 + .62 * Math.sqrt(f)); p.s = R(); p.vy = 12; } else { this.fire.hide(i); continue; } }
      p.l -= dt; const q = 1 - p.l / p.L; p.vy += dt * 48; p.y += (p.vy + fb.velY(p.z, p.y) * .45) * dt; p.z += fb.velX(p.z, p.y) * .4 * dt + (POT.z - .3 - p.z) * dt * 2.6 + Math.sin(s.time * 9 + p.s * 9 + p.y) * dt * 3; p.x += -p.x * dt * 2.6 + Math.cos(s.time * 8 + p.s * 12 + p.y * 1.2) * dt * 3.4;
      const sz = (1.7 + 1.1 * f) * (1 - q * .6) * (.7 + p.s * .6), al = Math.min(1, q * 7) * (1 - q) * .3;
      this.fire.set(i, p.x, p.y, p.z, sz, 1, mix(.5, .13, Math.pow(q, .7)), mix(.13, .01, Math.min(1, q * 1.6)), al);
    }
    this.fa = Math.min(this.fa, 30); this.fire.push();
    // warmed room air and combustion air
    const cv = s.convF, warm = clamp((s.airT - 70) / 85);
    this.A.forEach((p, i) => {
      if (p.k) { if (!opt.room || cv < .04) return this.air.hide(i); p.u += dt * cv * .3; if (p.u > 1) { p.u -= 1; p.ox = (R() - .5) * 1.7; } this.lut(this.cvP[p.lane], p.u, tmp); const h = clamp((p.u - .4) / .33) * warm, ed = clamp(p.u * 9) * clamp((1 - p.u) * 6), narrow = p.u > .1 && p.u < .4 ? .7 : 1;
        this.air.set(i, tmp.x + p.ox * narrow, tmp.y + p.oy * (p.u > .7 && p.u < .84 ? .7 : 1), tmp.z + p.oz * .7, .62 + (p.u > .8 ? (p.u - .8) * 4 : 0), mix(.35, 1, h), mix(.68, .45, h), mix(1, .22, h), .62 * ed * (p.u > .82 ? .75 : 1)); }
      else { if (!opt.intake || exh < .05) return this.air.hide(i); p.u += dt * exh * .42; if (p.u > 1) p.u -= 1; this.lut(this.inP[p.lane], p.u, tmp); const sp = tmp.z > -.5 && tmp.y > 3 && tmp.y < 11 ? 1.7 : 1; this.air.set(i, tmp.x + p.ox * sp, tmp.y + p.oy * .8, tmp.z + p.oz * sp, .6, .45, .93, .9, .7 * clamp(p.u * 9) * clamp((1 - p.u) * 9)); }
    });
    this.air.push();
    const S = this.slice; S.m.visible = S.ar.visible = opt.slice; if (opt.slice) this.paint();
  }
  paint() {
    const f = this.fb, { d, t, ar } = this.slice, P = ar.geometry.attributes.position; let q = 0;
    for (let i = 0; i < f.nx; i++) for (let j = 0; j < f.ny; j++) { const k = f.id(i, j), o = (j * f.nx + i) * 4; if (!f.s[k]) { d[o] = d[o + 1] = d[o + 2] = 30; d[o + 3] = 0; continue; } const T = clamp(f.T[k]); d[o] = 25 + 230 * Math.pow(T, .45); d[o + 1] = 60 + 150 * Math.pow(T, 1.3); d[o + 2] = 110 * (1 - T); d[o + 3] = 150 + 80 * T; }
    for (let i = 2; i < f.nx - 1; i += 3) for (let j = 2; j < f.ny - 1; j += 3) { if (q >= 288) break; const z = f.x0 + (i + .5) * f.h, y = f.y0 + (j + .5) * f.h, k = f.id(i, j), u = f.s[k] ? f.velX(z, y) : 0, v = f.s[k] ? f.velY(z, y) : 0, c = Math.hypot(u, v) || 1, l = Math.min(1.1, c * .035); P.setXYZ(q * 2, .05, y, z); P.setXYZ(q * 2 + 1, .05, y + v / c * l, z + u / c * l); q++; }
    ar.geometry.setDrawRange(0, q * 2); P.needsUpdate = true; t.needsUpdate = true;
  }
  setSize(h) { for (const k of ['gas', 'fire', 'air']) this[k].m.uniforms.uH.value = h; }
  settle(s, opt, secs = 2.5) { for (const g of this.G) g.on = 0; for (const p of this.F) p.l = 0; for (const f of [this.fb, this.pl]) { f.T.fill(0); f.m.fill(0); } for (let t = 0; t < secs; t += 1 / 30) this.frame(1 / 30, s, opt); }
}
