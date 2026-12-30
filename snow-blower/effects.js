// Snow: the uncut field, the pieces moving through the machine, the plume, and the oil streams.
import * as THREE from 'three';
import { V, AUG, IMP, CHUTE, CHUTE_H, DEFL_L, DRAIN, FILL, MUFF, chuteBack, deflAngle } from './machine.js?v=6';
const R = Math.random, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };

// The yard is a real map of snow heights, 128 ft square (it repeats beyond that). The machine drives over it:
// cells in front of the auger are emptied, and thrown snow is added where it lands. Slopes too steep to stand slide down.
const CELL = 3, NG = 512, SPAN = CELL * NG, WIN = 208, STEEP = 2.6, mod = (a, n) => ((a % n) + n) % n;
export class SnowField {
  constructor(scene) {
    this.nat = new Float32Array(NG * NG); this.lawn = new Float32Array(NG * NG); this.cut = new Uint8Array(NG * NG); this.pile = new Float32Array(NG * NG);
    const pn = (x, z, p) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), H = (a, b) => hash(mod(a, p), mod(b, p)); return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v; };
    for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const k = j * NG + i; let x = i * CELL; if (x > SPAN / 2) x -= SPAN; this.nat[k] = 1 + .2 * (pn(i / 4, j / 4, NG / 4) - .5) + .16 * (pn(i / 16, j / 16, NG / 16) - .5); const edge = clamp(Math.max((x - 38) / 6, (-58 - x) / 6)); this.lawn[k] = edge * (4.6 + 2.6 * pn(i / 8, j / 8, NG / 8)); }
    this.P = { x: 0, z: 0, a: 0 }; this.depth = 0; this.vol = 0; this.g = new THREE.Group(); scene.add(this.g);
    // snow surface: a grid that stays locked to the yard, lifted by a small height texture
    const n = WIN, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx = new Uint32Array((n - 1) * (n - 1) * 6); let q = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; pos[k * 3] = (i - n / 2) * CELL; pos[k * 3 + 2] = (j - n / 2) * CELL; nor[k * 3 + 1] = 1; uv[k * 2] = i; uv[k * 2 + 1] = j; if (i < n - 1 && j < n - 1) { idx.set([k, k + n, k + 1, k + 1, k + n, k + n + 1], q); q += 6; } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.data = new Float32Array(n * n); this.ht = new THREE.DataTexture(this.data, n, n, THREE.RedFormat, THREE.FloatType); this.ht.needsUpdate = true; this.uO = { value: new THREE.Vector2() };
    { const c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d'); q.fillStyle = '#f4f7fa'; q.fillRect(0, 0, 512, 512); const dab = (n, r0, r1, col) => { for (let i = 0; i < n; i++) { const r = r0 + R() * r1, x = R() * 512, y = R() * 512; q.fillStyle = col(); for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { q.beginPath(); q.ellipse(x + ox, y + oy, r, r * .7, 0, 0, 7); q.fill(); } } }; dab(150, 8, 20, () => `rgba(150,178,205,${.05 + R() * .07})`); dab(420, 1.2, 3, () => `rgba(120,150,182,${.18 + R() * .25})`); this.stex = new THREE.CanvasTexture(c); this.stex.colorSpace = THREE.SRGBColorSpace; this.stex.wrapS = this.stex.wrapT = THREE.RepeatWrapping; this.stex.anisotropy = 4; }
    const mat = new THREE.MeshStandardMaterial({ map: this.stex, color: '#d8e3ee', roughness: .95 }); mat.onBeforeCompile = sh => { sh.uniforms.hT = { value: this.ht }; sh.uniforms.uO = this.uO;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSl;uniform sampler2D hT;uniform vec2 uO;float hA(ivec2 c){return texelFetch(hT,clamp(c,ivec2(0),ivec2(' + (n - 1) + ')),0).r;}').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=(position.xz+uO)/72.;').replace('#include <beginnormal_vertex>', `ivec2 hc=ivec2(uv+.5);vec3 objectNormal=normalize(vec3(hA(hc-ivec2(1,0))-hA(hc+ivec2(1,0)),${(CELL * 2).toFixed(1)},hA(hc-ivec2(0,1))-hA(hc+ivec2(0,1))));`).replace('#include <begin_vertex>', 'vec3 transformed=position;transformed.y=hA(hc);vSl=1.-objectNormal.y;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSl;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=mix(vec3(1.),vec3(.6,.74,.9),smoothstep(.015,.3,vSl));'); };
    this.m = new THREE.Mesh(geo, mat); this.m.receiveShadow = true; this.m.frustumCulled = false; this.g.add(this.m);
    // far snow beyond the grid
    const e = n / 2 * CELL - CELL, sh = new THREE.Shape([[-900, -900], [900, -900], [900, 900], [-900, 900]].map(p => new THREE.Vector2(...p))); sh.holes.push(new THREE.Path([[-e, -e], [-e, e - CELL], [e - CELL, e - CELL], [e - CELL, -e]].map(p => new THREE.Vector2(p[0], -p[1])))); this.far = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshStandardMaterial({ color: '#d2deea', roughness: .95 })); this.far.rotation.x = -Math.PI / 2; this.g.add(this.far);
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#5d656c'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const v = 70 + R() * 70; x.fillStyle = `rgba(${v},${v + 6},${v + 12},.5)`; x.fillRect(R() * 512, R() * 512, 1 + R() * 2.5, 1 + R() * 2.5); } for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(235,242,248,${.1 + R() * .25})`; x.beginPath(); x.ellipse(R() * 512, R() * 512, 2 + R() * 7, 2 + R() * 4, R() * 3, 0, 7); x.fill(); }
    x.fillStyle = '#3d444a'; x.fillRect(0, 250, 512, 5); // a joint across the driveway every 90 inches
    this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping; this.tex.repeat.set(8, 8); this.tex.anisotropy = 4; this.ground = new THREE.Mesh(new THREE.PlaneGeometry(720, 720), new THREE.MeshStandardMaterial({ map: this.tex, roughness: .95 })); this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true; this.g.add(this.ground);
    // landmarks: driveway stakes and a few trees
    const or = new THREE.MeshStandardMaterial({ color: '#ff6a1a', roughness: .5 }), wh = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .4 }), gr = new THREE.MeshStandardMaterial({ color: '#2f5a48', roughness: .9, flatShading: true }), br = new THREE.MeshStandardMaterial({ color: '#5b4433', roughness: .95 }); this.marks = []; const put = (o, wx, wz) => { this.g.add(o); this.marks.push({ o, wx, wz }); };
    for (let i = 0; i < 12; i++) { const o = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 34, 10), or), b = new THREE.Mesh(new THREE.CylinderGeometry(.52, .52, 4, 10), wh); a.position.y = 17; b.position.y = 29; a.castShadow = true; o.add(a, b); put(o, -62, i * 128); }
    for (const [tx, tz, k] of [[-150, 60, 1], [-190, 190, 1.3], [-165, -70, .85], [-230, -190, 1.2], [-175, 330, 1], [-215, 470, 1.25], [-160, 610, .9], [-190, 760, 1.1], [-150, -330, 1], [-220, -470, 1.3], [-170, -620, 1], [250, 150, 1.1], [270, -160, 1], [260, 480, 1.2], [255, -500, 1]]) { const o = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 16, 8), br); t.position.y = 8; o.add(t); for (let q = 0; q < 3; q++) { const l = new THREE.Mesh(new THREE.ConeGeometry(27 - q * 7, 34, 9), gr), sn = new THREE.Mesh(new THREE.ConeGeometry(13 - q * 3.6, 16.4, 9), wh); l.position.y = 28 + q * 21; sn.position.y = l.position.y + 9.4; o.add(l, sn); } o.scale.setScalar(k); put(o, tx, tz); }
    this.reset();
  }
  /** Fresh snow everywhere except the strip already cleared beside and behind the machine. */
  reset() { this.P = { x: 0, z: 0, a: 0 }; this.ri = this.rj = 0; this.cut.fill(0); this.pile.fill(0); this.vol = 0; for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) { const x = i * CELL > SPAN / 2 ? i * CELL - SPAN : i * CELL, z = j * CELL > SPAN / 2 ? j * CELL - SPAN : j * CELL; if (x > -12.4 && x < 39 && (x > 12.4 || z < 26)) this.cut[j * NG + i] = 1; } }
  world(x, z) { const { P } = this, c = Math.cos(P.a), s = Math.sin(P.a); return [P.x + c * x + s * z, P.z - s * x + c * z]; } // machine position to yard position
  cell(wx, wz) { return mod(Math.round(wz / CELL), NG) * NG + mod(Math.round(wx / CELL), NG); }
  at(k) { return (this.cut[k] ? 0 : Math.max(this.lawn[k], this.nat[k] * this.depth)) + this.pile[k]; }
  h(x, z) { const w = this.world(x, z); return this.at(this.cell(w[0], w[1])); }
  drop(wx, wz, vol) { // add snow, letting it roll downhill until the slope can hold it
    const lift = vol / 9 / (CELL * CELL); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { let i = mod(Math.round(wx / CELL) + a, NG), j = mod(Math.round(wz / CELL) + b, NG), k = j * NG + i, h = this.at(k); for (let n = 0; n < 24; n++) { let best = -1, bi = 0, bj = 0, lo = h - STEEP; const o = R() * 4 | 0; for (let q = 0; q < 4; q++) { const d = (q + o) & 3, ni = mod(i + (d === 0 ? 1 : d === 1 ? -1 : 0), NG), nj = mod(j + (d === 2 ? 1 : d === 3 ? -1 : 0), NG), nk = nj * NG + ni, nh = this.at(nk); if (nh < lo) { lo = nh; best = nk; bi = ni; bj = nj; } } if (best < 0) break; k = best; i = bi; j = bj; h = lo; } if (h < 70) this.pile[k] += lift; } }
  scoop(x0, x1, z0, z1) { let v = 0; for (let z = z0; z <= z1; z += 1.4) for (let x = x0; x <= x1; x += 1.4) { const w = this.world(x, z), k = this.cell(w[0], w[1]), h = this.at(k); if (h > 0) { v += h * CELL * CELL; this.cut[k] = 1; this.pile[k] = 0; } } return v; }
  /** Endless run: the far side of the map is always covered with fresh snow before the machine gets there. */
  renew(all) { const P = this.P, ci = Math.round(P.x / CELL), cj = Math.round(P.z / CELL), H = NG / 2; if (all) { for (let j = -H; j < H; j++) for (let i = -H; i < H; i++) if (Math.max(Math.abs(i), Math.abs(j)) > WIN / 2 + 2) { const k = mod(cj + j, NG) * NG + mod(ci + i, NG); this.cut[k] = 0; this.pile[k] = 0; } } else { for (let c = Math.min(ci, this.ri ?? ci) - 1; c <= Math.max(ci, this.ri ?? ci) + 1; c++) for (let j = 0, i = mod(c + H, NG); j < NG; j++) { this.cut[j * NG + i] = 0; this.pile[j * NG + i] = 0; } for (let c = Math.min(cj, this.rj ?? cj) - 1; c <= Math.max(cj, this.rj ?? cj) + 1; c++) { const o = mod(c + H, NG) * NG; this.cut.fill(0, o, o + NG); this.pile.fill(0, o, o + NG); } } this.ri = ci; this.rj = cj; }
  /** Average snow height right in front of the auger. */
  ahead() { let s = 0, n = 0; for (let z = 28.5; z < 33; z += 2) for (let x = -11; x <= 11; x += 2) { s += this.h(x, z); n++; } return s / n; }
  drive(d, da) { const P = this.P; P.a += da; P.x += Math.sin(P.a) * d; P.z += Math.cos(P.a) * d; }
  update(s, dt, eating) {
    const want = s.natural ?? s.depth; this.depth += (want - this.depth) * (dt ? 1 - Math.exp(-dt * 3) : 1); if (s.bite < 1 && this.lastBite !== s.bite) { this.vol = 0; this.scoop(-12 + 24 * s.bite, 12.4, 14, 330); } this.lastBite = s.bite;
    const v = this.scoop(-12.2, -12.2 + 24.4, 13, 26.2); this.scoop(-12.2, 12.2, -8, 13); if (dt) { if (eating) this.vol += v; else if (v > 0) { const deep = this.ahead() > 11; for (let i = 0; i < 6; i++) { const w = this.world(deep ? (R() < .5 ? -1 : 1) * (15 + R() * 4) : (R() - .5) * 22, deep ? 22 + R() * 6 : 29 + R() * 5); this.drop(w[0], w[1], v / 6); } } }
    // copy the part of the yard around the machine into the height texture
    const P = this.P, ci = Math.round(P.x / CELL), cj = Math.round(P.z / CELL), n = WIN, D = this.data, flat = this.flat = Math.max(5.6, this.depth); for (let j = 0, k = 0; j < n; j++) { const gj = mod(cj + j - n / 2, NG) * NG, ej = Math.min(j, n - 1 - j); for (let i = 0; i < n; i++, k++) { let h = this.at(gj + mod(ci + i - n / 2, NG)); const e = Math.min(ej, i, n - 1 - i); if (e < 12) h = flat + (h - flat) * Math.max(0, e - 2) / 10; D[k] = h < .22 ? -.5 : h; } } this.ht.needsUpdate = true;
    const X = ci * CELL, Z = cj * CELL; this.m.position.set(X, 0, Z); this.uO.value.set(mod(X, 72), mod(Z, 72)); this.far.position.set(X, flat, Z); this.ground.position.set(Math.round(P.x / 90) * 90, 0, Math.round(P.z / 90) * 90); for (const { o, wx, wz } of this.marks) o.position.set(P.x + mod(wx - P.x + SPAN / 2, SPAN) - SPAN / 2, 0, P.z + mod(wz - P.z + SPAN / 2, SPAN) - SPAN / 2);
    const c = Math.cos(P.a), q = Math.sin(P.a); this.g.rotation.y = -P.a; this.g.position.set(-(c * P.x - q * P.z), 0, -(q * P.x + c * P.z)); // the machine stays at the origin, the yard moves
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

const NEAR = .42; // thrown snow leaves slower than real so it lands within view, at about a third of the true distance
const PACK = 1.8; // piles grow about 3 times faster than real
const G = 386, SLOW = .55; // flight is shown at just over half speed
export class SnowFlow {
  constructor(scene, field) {
    this.field = field; this.N = 2200; this.L = []; this.acc = 0; this.mist = new Sprites(scene, 240); this.mi = 0; this.ml = Array.from({ length: 240 }, () => ({ life: 0, p: V(0, 0, 0), v: V(0, 0, 0) })); this.puffAcc = 0;
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .9, flatShading: true, emissive: '#8fa9c0', emissiveIntensity: .18 }); this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat, this.N); this.mesh.frustumCulled = false; scene.add(this.mesh); this.o = new THREE.Object3D();
    this.pack = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.15, 0), mat, 170); this.pack.frustumCulled = false; scene.add(this.pack); this.pk = Array.from({ length: 170 }, (_, i) => ({ h: -5 + 20 * i / 170, w: R() * 2 - 1, d: R(), r: R() * 6, s: .7 + R() * .5 }));
    const om = new THREE.MeshPhysicalMaterial({ color: '#2a1606', roughness: .1 }); this.drain = new THREE.Mesh(new THREE.CylinderGeometry(.16, .24, 1, 10), om); this.pour = new THREE.Mesh(new THREE.CylinderGeometry(.13, .1, 1, 10), new THREE.MeshPhysicalMaterial({ color: '#d79a35', roughness: .1 })); scene.add(this.drain, this.pour);
  }
  share() { const f = this.field, v = f.vol * .05; f.vol -= v; return v; }
  clear() { this.L.length = 0; for (const m of this.ml) m.life = 0; }
  chutePoint(h, back, w, yaw, defl) { // point at height h above the chute base, distance `back` in from the back wall
    const dx = Math.sin(yaw), dz = Math.cos(yaw); let u, y; if (h <= CHUTE_H) { u = chuteBack(Math.max(0, h)) + back; y = h; } else { const a = deflAngle(defl), k = h - CHUTE_H, sa = Math.sin(a), ca = Math.cos(a); u = chuteBack(CHUTE_H) + sa * k + ca * back; y = CHUTE_H + ca * k - sa * back; }
    return V(CHUTE.x + dx * u + dz * w, CHUTE.y + y, CHUTE.z + dz * u - dx * w); }
  mistAdd(p, v, s, a, c = [1, 1, 1], life = 1.4) { const m = this.ml[this.mi = (this.mi + 1) % this.ml.length]; m.p.copy(p); m.v.copy(v); m.s = s; m.a = a; m.c = c; m.t = 0; m.life = life; }
  step(s, r, dt, spinImp, spinAug, dDist, dA) {
    const cA = Math.cos(dA), sA = Math.sin(dA), carry = p => { const x = p.x, z = p.z - dDist; p.x = cA * x - sA * z; p.z = sA * x + cA * z; }, swing = v => { const x = v.x, z = v.z; v.x = cA * x - sA * z; v.z = sA * x + cA * z; }; // keep airborne snow fixed to the yard while the machine moves and turns
   
    const yaw = s.yaw * Math.PI / 180, size = [.27, .36, .5, .58][s.type], rate = clamp(r.tph / 55, 0, 1.25) * 520 * (r.impRpm > 300 ? 1 : 0); this.acc += rate * dt; const L = this.L;
    while (this.acc > 1) { this.acc--; if (L.length >= this.N) continue; const lo = -11.3, hi = Math.min(-12 + 24 * s.bite, s.shear ? -1 : 99, 11.3); L.push({ k: 0, u: 0, x0: lo + R() * (hi - lo), y0: R() * s.depth, a: 1.2 + R() * .9, r: 3.6 + R() * 2, z: R(), w: R() * 2 - 1, b: .25 + R() * R() * 2.2, s: size * (.55 + R() * .9), q: R() * 6, p: V(0, 0, 0), v: V(0, 0, 0), m: this.share() }); }
    const dead = s.shearI > .5 || s.shear > .5 && s.shearR > .5, on = r.impRpm > 200 && !dead, stuck = s.jam > .5 || s.shearI > .5, wI = Math.max(3, spinImp);
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; if (dead && p.k < 3 && R() < dt * 1.6) { L.splice(i, 1); continue; }
      if (p.k === 0) { if (on) { p.u += dt / (.5 + Math.abs(p.x0) * .07); p.a += spinAug * dt; } const u = p.u, a = p.a, xi = p.x0 * (1 - .82 * clamp(u * 1.15)), e = clamp(u * 4), ay = AUG.y + p.r * Math.cos(a), az = AUG.z + p.r * Math.sin(a), t = clamp((u - .72) / .28); p.p.set(xi * (1 - t) + t * p.w * 2.5, (p.y0 * (1 - e) + ay * e) * (1 - t) + (IMP.y - 2.4 + p.w) * t, ((27 + p.z) * (1 - e) + az * e) * (1 - t) + 13.4 * t); if (p.p.y < .3) p.p.y = .3; if (u >= 1) { p.k = 1; p.th = Math.atan2(p.p.y - IMP.y, p.p.x); if (p.th > 0) p.th -= 6.283; p.rr = Math.hypot(p.p.x, p.p.y - IMP.y); p.zz = 10 + p.z * 2.9; } }
      else if (p.k === 1) { if (on) { p.th += wI * dt; p.rr += (5.5 - p.b * .6 - p.rr) * Math.min(1, dt * 7); } p.p.set(p.rr * Math.cos(p.th), IMP.y + p.rr * Math.sin(p.th), p.p.z + (p.zz - p.p.z) * Math.min(1, dt * 9)); if (p.th > .15 + p.b * .12) { p.k = 2; p.p.y += R() * dt * 90; p.h = p.p.y - CHUTE.y; p.h0 = p.h; p.f = p.p.clone(); } }
      else if (p.k === 2) { if (!stuck) p.h += dt * (95 + p.h * 3); const t = clamp((p.h - p.h0) / (1 - p.h0)), c = this.chutePoint(Math.max(p.h, .01), p.b, p.w * 2.5, yaw, s.defl); if (p.h < 1) { p.p.set(p.f.x + (c.x - p.f.x) * t * t, CHUTE.y + p.h, p.f.z + (c.z - p.f.z) * t * t); } else p.p.copy(c); if (p.h > CHUTE_H + DEFL_L) { p.k = 3; const el = r.elev + (R() - .5) * .08, v = (r.throwV * 39.37 || 400) * (.94 + R() * .12) * NEAR, y2 = yaw + (R() - .5) * .1; p.v.set(Math.sin(y2) * Math.cos(el) * v, Math.sin(el) * v, Math.cos(y2) * Math.cos(el) * v); p.p.addScaledVector(p.v, R() * dt * SLOW); if (R() < .15) this.mistAdd(p.p, p.v.clone().multiplyScalar(.3), 7 + R() * 7, [.32, .2, .1, .12][s.type]); } if (stuck && R() < dt * 2) L.splice(i, 1); }
      else if (p.k === 3) { const d = dt * SLOW, sp = p.v.length(), dr = [.0024, .0013, .0015, .0014][s.type]; p.v.multiplyScalar(Math.max(0, 1 - dr * sp * d)); p.v.y -= G * d; p.p.addScaledVector(p.v, d); carry(p.p); swing(p.v); const gh = Math.max(0, this.field.h(p.p.x, p.p.z)); if (p.p.y < gh + .1) { p.p.y = gh + .1; p.k = 4; p.u = 0; { const w = this.field.world(p.p.x, p.p.z); this.field.drop(w[0], w[1], p.m * PACK); } if (R() < .1) this.mistAdd(p.p, V(0, 8, 0), 9, .16); } }
      else { p.u += dt; carry(p.p); if (p.u > .5) { L.splice(i, 1); continue; } }
    }
    this.puffAcc += dt * (s.run > .5 ? 7 + r.load * 9 : 0); while (this.puffAcc > 1) { this.puffAcc--; const c = s.foul ? [.2, .2, .21] : [.86, .89, .92]; this.mistAdd(MUFF.clone().add(V(0, .3, .4)), V(4 + R() * 6, 9 + R() * 8, 14 + R() * 8), 3, s.foul ? .5 : .2, c, 1.6); }
    for (const m of this.ml) if (m.life > 0) { m.t += dt; if (m.t > m.life) { m.life = 0; continue; } m.p.addScaledVector(m.v, dt); m.v.multiplyScalar(1 - 1.2 * dt); carry(m.p); }
  }
  draw(s, time) {
    const o = this.o, L = this.L, n = L.length; for (let i = 0; i < n; i++) { const p = L[i]; o.position.copy(p.p); o.rotation.set(p.q + time, p.q * 2, 0); o.scale.setScalar(p.k === 4 ? p.s * (1 - p.u / .55) : p.s); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); } this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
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
