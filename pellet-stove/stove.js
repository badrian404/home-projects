// Geometry in inches. x = right as you face the stove, y = up, z = towards you.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const POT = V(0, 12.4, 3.8);
export const AUG_L = V(-5, 15.4, -5.8), AUG_U = V(4.6, 21.4, -5.8);
export const CHUTE_A = V(3, 19.7, -5.8), CHUTE_B = V(.8, 15.4, 1.2);
export const CAP = V(2.2, 46, -21);
export const CONV_X = [-6.9, .1];

export const exhaustPath = (() => {
  const p = [V(5.5, 13.2, -.4), V(5.5, 12.7, -3), V(5.5, 11.6, -6.4), V(5.5, 9.8, -6.8)];
  for (let a = 0; a <= 9; a++) { const t = -Math.PI / 2 + a / 9 * Math.PI * 1.5; p.push(V(5.5 + 2.1 * Math.cos(t), 9.5, -6.8 - 2.1 * Math.sin(t))); }
  p.push(V(3, 9.5, -9.5), V(2.2, 9.5, -12), V(2.2, 9.5, -16), V(2.2, 9.6, -19.6), V(2.2, 11, -21), V(2.2, 20, -21), V(2.2, 34, -21), V(2.2, 46.5, -21));
  return new THREE.CatmullRomCurve3(p, false, 'centripetal');
})();
// Combustion air comes from the room: down the gap behind the stove, and along the floor underneath it.
export const intakePaths = [
  [V(-12.5, 7, -14.8), V(-7, 4.6, -14.8)], [V(-4, 15, -14.8), V(-2.6, 8, -14.8)], [V(12, 6, -14.8), V(5, 4.2, -14.8)],
  [V(-6.5, .95, 10), V(-5, .95, -2), V(-3, .95, -12), V(-2, 1.7, -14.6)], [V(6.5, .95, 10), V(4.5, .95, -2), V(1, .95, -12), V(-.8, 1.7, -14.6)],
].map(p => new THREE.CatmullRomCurve3([...p, V(-1.5, 3.7, -13.6), V(-1.5, 3.8, -11), V(-1.5, 3.8, -4), V(-1, 4.4, 0), V(-.4, 8, 3), V(0, 11, 3.8), V(0, 13, 3.8)], false, 'centripetal'));
export const convPaths = [-8, -6, -4, -2, 0, 2, 4, 6, 8].map(x => {
  const w = x < -2.5 ? CONV_X[0] : CONV_X[1], xo = w + (x - w) * .15, xs = Math.max(-8, Math.min(8, x));
  return new THREE.CatmullRomCurve3([V(xs, 15, -22), V(xs, 13, -13), V(xo, 9.2, -10), V(xo, 5.6, -8.8), V(xo, 4.2, -6.6), V(xo, 6.6, -4), V(x, 10, -2.2), V(x, 18, -2.2), V(x, 26, -2.1), V(x, 27.9, 0), V(x, 27.9, 6), V(x, 27.9, 11.6), V(x * 1.12, 28.6, 17), V(x * 1.3, 31, 24)]);
});

export function buildStove(scene) {
  const parts = {}, shellMats = [], innerMats = [], heat = [], spin = {};
  const M = (color, metalness = .55, roughness = .55, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide, ...extra });
  const shell = (c, m, r) => { const x = M(c, m, r); x.userData.op = 1; shellMats.push(x); return x; };
  const inner = (c, m, r, e) => { const x = M(c, m, r, e); x.userData.op = x.opacity; innerMats.push(x); return x; };
  const hot = (mat, key) => { heat.push({ mat, key, base: mat.color.clone() }); return mat; };
  const part = (id, name, item, pn, ex, text, live) => {
    const g = new THREE.Group(); g.name = name; g.userData = { id, name, item, pn, ex: V(...ex), text, live }; scene.add(g); parts[id] = g; return g;
  };
  const add = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  const box = (g, mat, x0, x1, y0, y1, z0, z1) => add(g, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const cyl = (r0, r1, h, n = 32, open = false) => new THREE.CylinderGeometry(r1, r0, h, n, 1, open);
  const rect = (S, x0, x1, y0, y1) => { const p = new S(); p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.closePath(); return p; };
  const plate = (x0, x1, y0, y1, holes, t = .12) => { const s = rect(THREE.Shape, x0, x1, y0, y1); holes.forEach(h => s.holes.push(h.r ? (() => { const p = new THREE.Path(); p.absarc(h.x, h.y, h.r, 0, 6.2832, true); return p; })() : rect(THREE.Path, ...h))); return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 24 }); };
  const mesh = (g, tris, mat) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); b.computeVertexNormals(); const m = new THREE.Mesh(b, mat); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const quad = (a, b, c, d) => [a, b, c, a, c, d];
  const tube = (g, pts, r, mat, seg = 60, rs = 10) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rs), mat);
  const between = (g, a, b, r, mat, open = true) => { const m = add(g, cyl(r, r, a.distanceTo(b), 28, open), mat); m.position.copy(a).lerp(b, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); return m; };

  const iron = () => shell('#50555a', .5, .5), steel = '#a9b0b4', galv = '#c3c8c8';
  const bright = M(steel, .85, .32), dark = M('#2c3033', .5, .6), brass = M('#d6b45c', .8, .35), rubber = M('#1f2224', 0, .9), motorM = M('#8d9497', .8, .4), copper = M('#c4753d', .85, .35);

  // ---------- cabinet ----------
  let g = part('cabinet', 'Cabinet front and base', '', '', [0, 0, 9], 'Painted steel body. The slots across the top front are where the warm room air comes out.');
  const louv = []; for (let i = -4; i <= 4; i++) { const y = 28.4 - Math.abs(i) * .16; louv.push([i * 1.95 - .8, i * 1.95 + .8, y - .55, y + .55]); }
  add(g, plate(-11.5, 11.5, 2.6, 35.2, [[-8, 8, 12, 25.4], [-9.4, 9.4, 3.4, 10.9], ...louv]), iron(), 0, 0, 11.3);
  const sideL = []; for (let i = 0; i < 5; i++) sideL.push([-9 + i * 1.7, -7.7 + i * 1.7, 27.7, 28.7]);
  for (const s of [-1, 1]) add(g, plate(-11.4, 0, 2.6, 35.2, sideL), iron(), s * 11.44, 0, 0, 0, Math.PI / 2);
  const baseM = iron(); box(g, baseM, -12.2, 12.2, 1.9, 2.6, -12.9, 12.6);
  for (const x of [-10.6, 10.6]) for (const z of [-11, 10.8]) box(g, baseM, x - 1.8, x + 1.8, 0, 1.9, z - 1.7, z + 1.7);

  g = part('sideL', 'Left side curtain', '28', 'SRV7074-124', [-11, 0, 0], 'Lifts up and out of its slots once three bolts are loosened. The control box, junction box and room blower are behind it.');
  add(g, plate(0, 12.7, 2.6, 35.2, []), iron(), -11.5, 0, 0, 0, Math.PI / 2);
  g = part('sideR', 'Right side curtain', '28', 'SRV7074-124', [11, 0, 0], 'Lifts out for access to the feed motor, vacuum switch and exhaust blower.');
  add(g, plate(0, 12.7, 2.6, 35.2, []), iron(), 11.38, 0, 0, 0, Math.PI / 2);

  g = part('back', 'Back panel', '', '', [0, 0, -9], 'Perforated so the room blower can draw in room air. The exhaust pipe, power inlet, heat switch and reset button are here.');
  const gr = []; for (let r = 0; r < 9; r++) for (let c = 0; c < 15 - Math.floor(r / 1.5); c++) gr.push([-9.6 + c * 1.12, -8.8 + c * 1.12, 13.2 + r * 1, 13.8 + r * 1]);
  add(g, plate(-11.4, 11.4, 2.6, 35.2, [...gr, { x: 2.2, y: 9.5, r: 1.6 }, { x: -1.5, y: 3.8, r: 1.05 }]), iron(), 0, 0, -12.8);

  g = part('top', 'Top assembly', '3', 'SRV7074-032', [0, 12, 0], 'Steel top with the opening for filling the hopper.');
  const tg = add(g, plate(-12.25, 12.25, -12.6, 12.9, [[-9, 9, -5.8, 10.4]], .9), iron(), 0, 36.1, 0, Math.PI / 2);

  g = part('lid', 'Hopper lid', '1, 2', 'SRV7074-009', [0, 18, 0], 'A magnet in the lid works the hopper switch. Open the lid and the feed motor stops.', s => s.lid ? 'Open: feed motor cut off' : 'Closed');
  const hinge = new THREE.Group(); hinge.position.set(0, 36.2, -5.9); g.add(hinge); spin.lid = hinge;
  const lidM = iron(); add(hinge, new THREE.BoxGeometry(18.6, .3, 16.6), lidM, 0, .1, 8.2); add(hinge, new THREE.BoxGeometry(4.6, .35, 1), dark, 0, .35, 14);

  // ---------- door ----------
  g = part('door', 'Door and ceramic glass', '4', 'SRV7058-014', [0, 0, 17], 'Holds a 5 mm ceramic glass with a rope gasket around it. If the door is open the firebox loses vacuum and the feed stops.', s => s.door ? 'Open: no vacuum' : 'Latched, gasket sealed');
  const dh = new THREE.Group(); dh.position.set(-9, 0, 12); g.add(dh); spin.door = dh; const doorM = shell('#454a4e', .55, .45);
  add(dh, plate(.2, 17.8, 11.2, 26.2, [[2, 16, 13, 24.4]], .7), doorM, 0, 0, -.5);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#ffe9d0', metalness: 0, roughness: .05, transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false });
  const gl = add(dh, new THREE.BoxGeometry(14.4, 11.8, .2), glass, 9, 18.7, -.3); gl.castShadow = false;
  const hd = add(dh, new THREE.SphereGeometry(.75, 20, 14), M('#1b1d1e', .3, .5), 17, 18, 1.1); add(dh, cyl(.25, .25, 1.4), bright, 17, 18, .5, Math.PI / 2);
  for (const y of [15, 22]) add(dh, cyl(.4, .4, 1.4), bright, 0, y, .2);

  // ---------- firebox ----------
  g = part('firebox', 'Firebox and heat exchanger wall', '', '', [0, 0, 0], 'The back wall is the heat exchanger: exhaust gas runs down one side while room air runs up the other. The two never mix.', s => `Heat exchanger wall about ${s.hxT} °F (modelled)`);
  const fb = hot(inner('#5d6163', .45, .65), 'hxT');
  add(g, plate(-8.6, 8.6, 12, 26.6, [[-1.2, 3.8, 14.5, 18.6], [4.2, 6.9, 12.2, 14]], .1), fb, 0, 0, -1.2);
  for (const x of [-8.6, 8.6]) box(g, fb, x - .06, x + .06, 12, 26.6, -1.2, 11.3);
  box(g, fb, -8.6, 8.6, 26.55, 26.67, -1.2, 11.3);
  const fl = plate(-8.6, 8.6, -11.3, 1.2, [{ x: 0, y: -3.8, r: 2.6 }], .12); add(g, fl, fb, 0, 12, 0, -Math.PI / 2);

  g = part('plenum', 'Convection plenum', '', '', [0, 0, -3], 'Channel that carries room air up behind the firebox, over the top and out through the front slots.', s => `Air leaving the slots about ${s.airT} °F (modelled)`);
  const pl = hot(inner('#7b8182', .5, .5), 'airT');
  box(g, pl, -10.8, 10.8, 8, 29.1, -3.42, -3.3); box(g, pl, -10.8, 10.8, 29.05, 29.17, -3.4, 11.2);
  for (const c of CONV_X) mesh(g, [quad([c - 2, 6.4, -4.6], [c + 2, 6.4, -4.6], [c + 2, 8.1, -3.35], [c - 2, 8.1, -3.35]), quad([c - 2, 4, -4.2], [c + 2, 4, -4.2], [c + 2, 6.2, -1.2], [c - 2, 6.2, -1.2])], pl);
  box(g, pl, -10.8, 10.8, 6.2, 12, -1.3, -1.2);

  g = part('baffles', 'Baffles (left, center, right)', '6', 'SRV7059-026', [0, 0, 13], 'Three hanging plates that hide the flue passage. Hot gas has to climb over the top of them, then run down behind, so it stays on the heat exchanger wall longer.', s => `Gas passing about ${Math.round((s.potT * .55 + s.exT * .45))} °F (modelled)`);
  const bf = hot(inner('#777a78', .55, .5), 'exT');
  for (const [a, b, h] of [[-8.4, -3.6, []], [-3.45, 3.45, [[-1.2, 2.9, 14.2, 17.8]]], [3.6, 8.4, []]]) add(g, plate(a, b, 12.2, 24, h, .1), bf, 0, 0, .7);
  add(g, new THREE.TorusGeometry(.9, .14, 8, 16, Math.PI), bright, 0, 23, .85, 0, 0, 0);

  // ---------- fire pot ----------
  g = part('firepot', 'Fire pot', '8', 'SRV7034-072B', [0, -1, 20], 'Ductile iron pot. Combustion air is sucked up through the holes in its floor and through the igniter chamber.', s => `${s.potT} °F at the thermocouple (modelled), ${s.massOz} oz of pellets burning`);
  const pm = hot(inner('#4b4744', .5, .7), 'potT');
  const prof = [[1.8, 0], [2.0, 0], [2.5, 2.3], [3.1, 2.3], [3.1, 2.05], [2.65, 2.0], [2.2, 0]].map(p => new THREE.Vector2(...p));
  add(g, new THREE.LatheGeometry(prof, 48), pm, 0, 12.3, 3.8); add(g, new THREE.TorusGeometry(2.8, .22, 10, 48), pm, 0, 14.6, 3.8, Math.PI / 2);

  g = part('potfloor', 'Pot floor and rail', '10, 13', 'SRV7034-153', [0, -5, 23], 'Sliding perforated floor. Springs hold it tight against the pot so air only comes through the holes.');
  const holes = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j < 7) holes.push({ x: i * .68, y: j * .68, r: .15 });
  const pf = hot(inner('#5a5552', .5, .6), 'potT'); add(g, plate(-2.6, 2.6, -2.6, 2.6, holes, .2), pf, 0, 12.35, 3.8, Math.PI / 2);
  for (const x of [-4.2, 4.2]) { box(g, bright, x - .15, x + .15, 11.5, 11.9, .9, 6.8); for (const z of [1.4, 6.2]) { const c = []; for (let a = 0; a < 40; a++) c.push(V(x + .22 * Math.cos(a * .9), 10.7 + a * .02, z + .22 * Math.sin(a * .9))); tube(g, c, .04, brass, 80, 5); } }
  spin.floor = g;
  g = part('rod', 'Cleaning pull rod', '14', 'SRV7074-141', [9, -5, 14], 'Pull it out with the stove cold and the pot floor slides open, dropping ash into the drawer. Never pull it while the stove is burning.');
  between(g, V(2.4, 11.75, 4.4), V(13, 11.75, 4.4), .16, bright, false); between(g, V(9.4, 11.75, 4.4), V(11.2, 11.75, 4.4), .175, M('#e9dfc4', 0, .6), false); between(g, V(13, 11.8, 4.4), V(13, 9.9, 4.4), .16, bright, false); spin.rod = g;

  g = part('igniter', 'Loop igniter', '9', 'SRV7000-462', [0, -8, 26], 'Electric heating element under the pot. Air sucked across it gets hot enough to light the pellets. It is by far the biggest electrical load, but only for a few minutes.', s => `${s.wIgn} W now, element about ${s.ignT} °F (modelled)`);
  const ig = M('#6d5a50', .5, .5, { emissive: '#ff4a12', emissiveIntensity: 0 }); spin.ign = ig;
  tube(g, [V(3.6, 11.15, 5.6), V(1.5, 11.15, 5.5), V(-1.3, 11.15, 5.5), V(-1.9, 11.15, 4.9), V(-1.3, 11.15, 4.3), V(1.5, 11.15, 4.3), V(3.6, 11.15, 4.5)], .15, ig, 80, 10);
  box(g, bright, 3.4, 4.1, 10.9, 11.4, 4.2, 5.9);
  const chM = inner('#6b7072', .5, .5); box(g, chM, -2.5, 3.3, 10.7, 10.8, 3.7, 6.1); box(g, chM, -2.5, 3.3, 10.7, 11.7, 6.1, 6.2);

  g = part('tc', 'Thermocouple in ceramic tube', '7', '812-4470', [6, 3, 18], 'The flame sensor. At 200 °F the control box light goes green (fire proven). At 600 °F it goes red.', s => `${s.potT} °F (modelled): ${s.potT >= 600 ? 'red light' : s.potT >= 200 ? 'green light' : 'no light yet'}`);
  between(g, V(1.5, 15.1, 4.4), V(4.4, 15.1, 5), .24, M('#efe6d6', 0, .7), false); between(g, V(4.4, 15.1, 5), V(5.4, 14.9, 5.2), .09, bright, false);

  g = part('ashpan', 'Ash drawer', '15', 'SRV7058-013', [0, -3, 28], 'Catches ash from the pot. It has to be in place and shut: combustion air passes through this space on its way to the pot.');
  const ap = iron(); add(g, plate(-9.7, 9.7, 3.1, 11.1, []), ap, 0, 0, 11.7);
  const pan = inner('#8a8f90', .6, .5); box(g, pan, -7.6, 7.6, 3, 3.1, .6, 11.4); for (const x of [-7.6, 7.6]) box(g, pan, x - .05, x + .05, 3, 6.6, .6, 11.4); box(g, pan, -7.6, 7.6, 3, 6.6, .6, .7);
  tube(g, [V(-3, 8, 11.9), V(-2.6, 8, 12.7), V(0, 8, 12.9), V(2.6, 8, 12.7), V(3, 8, 11.9)], .2, bright, 40);
  const ash = add(g, new THREE.SphereGeometry(1, 30, 12, 0, 6.2832, 0, 1.5708), M('#77736c', 0, 1), 0, 3.1, 4.2); ash.scale.set(3.6, .7, 2.6); spin.ash = ash;

  // ---------- hopper ----------
  g = part('hopper', 'Hopper (120 lb)', '', '', [0, 8, -6], 'Holds three 40 lb bags. The floor slopes to the bottom end of the feed tube, where pellets slide in under their own weight.', () => '120 lb capacity');
  const hm = inner('#8f9698', .6, .45), X = 10.6;
  const T1 = [[-X, 35.3, 9.6], [X, 35.3, 9.6], [X, 35.3, -12.2], [-X, 35.3, -12.2]], F = [[-X, 33, 9.6], [X, 33, 9.6]], C = [[-X, 29.3, -3.6], [X, 29.3, -3.6]];
  const B = [[-X, 24, -3.6], [X, 28.6, -3.6], [X, 28.6, -12.2], [-X, 24, -12.2]], Q = [[-6.4, 16.9, -4.6], [-3.6, 16.9, -4.6], [-3.6, 16.9, -7], [-6.4, 16.9, -7]];
  mesh(g, [quad(T1[0], T1[1], F[1], F[0]), quad(F[0], F[1], C[1], C[0]), quad(C[0], C[1], B[1], B[0]), quad(T1[3], T1[2], B[2], B[3]),
    [T1[0], F[0], T1[3], F[0], C[0], T1[3], C[0], B[0], B[3], C[0], B[3], T1[3]], [T1[1], F[1], T1[2], F[1], C[1], T1[2], C[1], B[1], B[2], C[1], B[2], T1[2]],
    quad(B[0], B[1], Q[1], Q[0]), quad(B[1], B[2], Q[2], Q[1]), quad(B[2], B[3], Q[3], Q[2]), quad(B[3], B[0], Q[0], Q[3])], hm);
  const adj = add(g, new THREE.BoxGeometry(.7, 6, .12), brass, -7.4, 23, -3.9); adj.name = 'feed adjustment rod';

  // ---------- feed system ----------
  const dir = AUG_U.clone().sub(AUG_L).normalize();
  g = part('auger', 'Feed tube and spring auger', '26', 'SRV7058-007', [3, 4, -13], 'A hollow spring turns inside this tube and lifts pellets from the hopper to the top of the chute. Gravity does the rest, so fire cannot travel straight back to the hopper.', s => s.feed ? 'Turning: feeding pellets' : 'Stopped');
  const tubeM = M('#cfd6d6', .2, .2, { transparent: true, opacity: .2, depthWrite: false }); const tm = between(g, AUG_L.clone().addScaledVector(dir, -.8), AUG_U.clone().addScaledVector(dir, .4), 1.12, tubeM); tm.castShadow = false;
  for (const p of [AUG_L.clone().addScaledVector(dir, -.8), AUG_U.clone().addScaledVector(dir, .4)]) { const r = add(g, new THREE.TorusGeometry(1.15, .1, 8, 32), bright); r.position.copy(p); r.quaternion.setFromUnitVectors(V(0, 0, 1), dir); }
  const hop = inner(steel, .7, .4); box(g, hop, -6.3, -3.7, 15.9, 17, -6.9, -4.7);
  const sp = [], L = AUG_L.distanceTo(AUG_U) + .8; for (let i = 0; i <= 260; i++) { const a = i / 260 * L / 1.5 * 6.2832; sp.push(V(.82 * Math.cos(a), i / 260 * L, .82 * Math.sin(a))); }
  const spring = new THREE.Group(); const sm = add(spring, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), 520, .13, 7), M('#d9dee0', .9, .25));
  spring.position.copy(AUG_L).addScaledVector(dir, -.6); spring.quaternion.setFromUnitVectors(V(0, 1, 0), dir); g.add(spring); spin.auger = sm;

  g = part('feedmotor', 'Feed motor', '26', '812-4421', [9, 7, -13], 'Geared motor that turns the auger slowly. It only gets power when the vacuum switch, hopper switch and snap disc 2 are all closed.', s => `${s.wFeed} W now`);
  const mg = new THREE.Group(); mg.position.copy(AUG_U).addScaledVector(dir, 1); mg.quaternion.setFromUnitVectors(V(0, 1, 0), dir); g.add(mg);
  add(mg, new THREE.BoxGeometry(2.5, .9, 2.5), motorM, 0, .2, 0); add(mg, cyl(1.15, 1.15, 1.5), dark, 0, 1.4, 0); const fan = new THREE.Group(); fan.position.y = 2.25; mg.add(fan);
  for (let i = 0; i < 6; i++) add(fan, new THREE.BoxGeometry(.9, .06, .3), bright, .5 * Math.cos(i * 1.047), 0, .5 * Math.sin(i * 1.047), 0, -i * 1.047, 0).rotation.x = .4; spin.feedfan = fan;

  g = part('chute', 'Drop chute', '26', 'SRV7058-007', [2, 4, -4], 'Pellets slide down here and drop through the back of the firebox into the pot.');
  const ch = M('#cfd6d6', .3, .3, { transparent: true, opacity: .26, depthWrite: false }), a = CHUTE_A, b = CHUTE_B, w = 1.15, h = 2.1;
  const P0 = [[a.x - w, a.y - .2, a.z - 1], [a.x + w, a.y - .2, a.z - 1], [a.x + w, a.y + h, a.z - 1], [a.x - w, a.y + h, a.z - 1]], P1 = [[b.x - w, b.y - .2, b.z], [b.x + w, b.y - .2, b.z], [b.x + w, b.y + h, b.z], [b.x - w, b.y + h, b.z]];
  mesh(g, [quad(P0[1], P0[2], P1[2], P1[1]), quad(P0[0], P0[3], P1[3], P1[0]), quad(P0[2], P0[3], P1[3], P1[2])], ch).castShadow = false;
  mesh(g, [quad(P0[0], P0[1], P1[1], P1[0])], M(steel, .7, .4));

  // ---------- blowers ----------
  const wheel = (r, len, n, mat, rIn) => { const w = new THREE.Group(), geo = new THREE.BoxGeometry(.08, len, r - rIn), im = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const t = i / n * 6.2832; o.position.set((r + rIn) / 2 * Math.sin(t), 0, (r + rIn) / 2 * Math.cos(t)); o.rotation.set(0, t + .5, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } w.add(im); for (const y of [-len / 2, len / 2]) add(w, new THREE.TorusGeometry(r, .07, 6, 40), mat, 0, y, 0, Math.PI / 2); add(w, cyl(rIn + .1, rIn + .1, .1), mat, 0, -len / 2, 0); return w; };
  g = part('exhaust', 'Exhaust (combustion) blower, 70 CFM', '17', 'SRV7000-602', [13, -1, -4], 'Pulls gas out of the firebox, which keeps the firebox under vacuum. That suction draws in fresh air and stops smoke leaking into the room.', s => `${s.wExh} W now, speed ${s.exhPct}%, vacuum ${s.vac} in. W.C. (modelled)`);
  const vol = hot(M('#8d8f8e', .6, .45, { transparent: true, opacity: .42, depthWrite: false }), 'exT');
  add(g, cyl(2.95, 2.95, 2.1, 48, true), vol, 5.5, 9.5, -6.8); add(g, new THREE.RingGeometry(1.5, 2.95, 48), vol, 5.5, 10.55, -6.8, Math.PI / 2); add(g, new THREE.CircleGeometry(2.95, 48), vol, 5.5, 8.45, -6.8, Math.PI / 2);
  const ew = wheel(2, 1.5, 14, bright, .5); ew.position.set(5.5, 9.4, -6.8); g.add(ew); spin.exh = ew;
  add(g, cyl(1.35, 1.35, 2.1), motorM, 5.5, 6.7, -6.8); add(g, cyl(1.5, 1.5, .35), dark, 5.5, 5.4, -6.8); add(g, new THREE.BoxGeometry(1.3, 1.4, 3), copper, 5.5, 6.8, -6.8); add(g, cyl(.2, .2, 4), bright, 5.5, 7, -6.8);
  const ew2 = wheel(1.2, .3, 8, dark, .3); ew2.position.set(5.5, 5, -6.8); g.add(ew2); spin.exh2 = ew2;

  g = part('exduct', 'Exhaust passage and casting', '19', '180-0190', [9, 2, -9], 'Takes gas from behind the baffles into the blower, then a cast transition turns the square outlet into round vent pipe.', s => `Exhaust gas about ${s.exT} °F (modelled)`);
  const dm = hot(M('#8d8f8e', .5, .5, { transparent: true, opacity: .4, depthWrite: false }), 'exT');
  mesh(g, [quad([4.1, 12.1, -1.1], [6.9, 12.1, -1.1], [6.9, 10.6, -5.2], [4.1, 10.6, -5.2]), quad([4.1, 14, -1.1], [6.9, 14, -1.1], [6.9, 12.6, -8.4], [4.1, 12.6, -8.4]), quad([4.1, 12.6, -8.4], [6.9, 12.6, -8.4], [6.9, 10.6, -8.4], [4.1, 10.6, -8.4]),
    [[4.1, 12.1, -1.1], [4.1, 14, -1.1], [4.1, 12.6, -8.4], [4.1, 12.1, -1.1], [4.1, 12.6, -8.4], [4.1, 10.6, -5.2], [4.1, 10.6, -5.2], [4.1, 12.6, -8.4], [4.1, 10.6, -8.4]], [[6.9, 12.1, -1.1], [6.9, 14, -1.1], [6.9, 12.6, -8.4], [6.9, 12.1, -1.1], [6.9, 12.6, -8.4], [6.9, 10.6, -5.2], [6.9, 10.6, -5.2], [6.9, 12.6, -8.4], [6.9, 10.6, -8.4]]], dm);
  const ring = (cx, cy, cz, r, sq) => Array.from({ length: 33 }, (_, i) => { const t = i / 32 * 6.2832, c = Math.cos(t), s = Math.sin(t), k = sq ? r / Math.max(Math.abs(c), Math.abs(s)) : r; return [cx + c * k, cy + s * k, cz]; });
  const R0 = ring(3.5, 9.5, -8.9, 1.05, 1), R1 = ring(2.2, 9.5, -12.2, 1.5), tr = []; for (let i = 0; i < 32; i++) tr.push(quad(R0[i], R0[i + 1], R1[i + 1], R1[i])); mesh(g, tr, dm);

  g = part('vent', 'Vent pipe and cap', '', '3 or 4 in. type L or PL', [0, 0, -18], 'Pellet vent carries the exhaust through the wall and outdoors. The run shown here is an example, not your installation.', s => `Exhaust gas about ${s.exT} °F (modelled)`);
  const vm = hot(M(galv, .6, .4, { transparent: true, opacity: .5, depthWrite: false }), 'exT');
  between(g, V(2.2, 9.5, -12.2), V(2.2, 9.5, -19.2), 1.55, vm); add(g, new THREE.SphereGeometry(1.95, 28, 18), vm, 2.2, 9.5, -21); between(g, V(2.2, 11, -21), V(2.2, 45, -21), 1.55, vm);
  for (const y of [20, 32, 44]) add(g, cyl(1.7, 1.7, .5, 32, true), bright, 2.2, y, -21); add(g, cyl(2.7, .3, 1.2), bright, 2.2, 48.3, -21); for (const t of [0, 2.1, 4.2]) between(g, V(2.2 + 1.5 * Math.cos(t), 45, -21 + 1.5 * Math.sin(t)), V(2.2 + 1.9 * Math.cos(t), 47.8, -21 + 1.9 * Math.sin(t)), .07, bright, false);

  g = part('intake', 'Combustion air inlet', '', '', [-2, -4, -13], 'Air for the fire is pulled in here from the room, from behind and under the stove, because the firebox is under vacuum. It stays separate from the warmed air. An optional kit (811-0872) can connect this inlet to outdoors, but it is not fitted here.');
  const im = M('#9fc0d8', .3, .4, { transparent: true, opacity: .42, depthWrite: false }); between(g, V(-1.5, 3.8, -13.3), V(-1.5, 3.8, -.6), 1, im);

  g = part('convection', 'Room (convection) blower, 220 CFM', '20', 'SRV7000-108', [-11, -2, -9], 'Two fan wheels on one motor. They push room air up behind the firebox, where it picks up heat, and out of the front slots.', s => `${s.wConv} W now, speed ${s.convPct}%`);
  const cw = []; for (const c of CONV_X) { const hs = M('#5f686b', .5, .5, { transparent: true, opacity: .38, depthWrite: false }); const m = add(g, new THREE.CylinderGeometry(2.6, 2.6, 4, 40, 1, true, -.75, 4.9), hs, c, 5.3, -6.8, 0, 0, Math.PI / 2); m.castShadow = false; const wh = wheel(2.15, 3.7, 34, M('#c6ccce', .8, .35), 1.6); const ax = new THREE.Group(); ax.position.set(c, 5.3, -6.8); ax.rotation.z = Math.PI / 2; ax.add(wh); g.add(ax); cw.push(wh); }
  spin.conv = cw; add(g, cyl(1.5, 1.5, 2.2), motorM, -3.4, 5.3, -6.8, 0, 0, Math.PI / 2); add(g, cyl(.22, .22, 9), bright, -3.4, 5.3, -6.8, 0, 0, Math.PI / 2); add(g, new THREE.BoxGeometry(1.4, 3.4, 1.6), copper, -3.4, 5.3, -6.8); box(g, bright, -4.6, -2.2, 2.6, 3.7, -8, -5.6);

  // ---------- controls ----------
  g = part('control', 'Control box (3-speed)', '23', 'SRV7058-188', [-14, 3, 0], 'Reads the thermostat and thermocouple, then switches the igniter, blowers and feed motor.', s => s.modeName);
  box(g, M('#c9cfd0', .5, .45), -11, -9.2, 11.2, 16.2, -10.6, -5.8); spin.led = add(g, new THREE.SphereGeometry(.28, 16, 12), new THREE.MeshStandardMaterial({ color: '#333', emissive: '#000' }), -9.1, 15.4, -6.4);
  g = part('junction', 'Junction box, fuse and call light', '21', 'SRV7058-150', [-14, -1, 0], 'Power comes in here through a 7 amp fuse. The red light is on whenever the thermostat is calling for heat.', s => s.call ? 'Call light on' : 'Call light off');
  box(g, M('#dde1df', .6, .4), -11, -9.3, 6.4, 11, -10.6, -5.8); spin.call = add(g, new THREE.SphereGeometry(.34, 16, 12), new THREE.MeshStandardMaterial({ color: '#4a1512', emissive: '#ff2a18', emissiveIntensity: 0 }), -10.3, 7.4, -5.7); add(g, cyl(.35, .35, .8), dark, -10.3, 9.6, -5.5, Math.PI / 2);
  g = part('vacsw', 'Vacuum switch', '29', 'SRV7000-531', [14, 3, -4], 'A diaphragm connected to the firebox by a small hose. It lets the feed motor run only while there is vacuum, meaning the door is shut and the flue is clear.', s => s.vacOK ? 'Closed: vacuum present, feed allowed' : 'Open: no vacuum, feed blocked');
  add(g, cyl(1.25, 1.25, .5), M('#24282a', .1, .6), 10.3, 16.6, -9.8, 0, 0, Math.PI / 2); add(g, cyl(1, 1, .55), brass, 9.8, 16.6, -9.8, 0, 0, Math.PI / 2); add(g, cyl(.16, .16, .8), brass, 9.3, 16.6, -9.8, 0, 0, Math.PI / 2);
  tube(g, [V(9, 16.6, -9.8), V(8, 15.4, -8.6), V(7.6, 13.6, -5), V(7.4, 13.4, -1.2)], .13, rubber);
  const disc = (id, n, item, pn, p, ex, txt, live) => { const q = part(id, n, item, pn, ex, txt, live); add(q, cyl(.55, .55, .35), M('#e6e8e6', .4, .4), ...p); add(q, cyl(.32, .32, .55), brass, ...p); return q; };
  disc('disc1', 'Snap disc 1, 110 °F', '24', 'SRV230-1220', [8.6, 19.6, -3.8], [12, 6, -5], 'Turns the room blower on once the plenum is warm, and off again after it cools.', s => s.conv ? 'Closed: room blower on' : 'Open: plenum still cool').children.forEach(m => m.rotation.x = Math.PI / 2);
  disc('disc2', 'Snap disc 2, 175 °F (fuel interrupt)', '25', 'SRV230-1960', [-3.4, 11.4, -3.8], [-4, 3, -14], 'Safety cut-out. Stops the feed if the plenum overheats, for example if the room blower fails. Reset by hand.', () => 'Closed (normal)').children.forEach(m => m.rotation.x = Math.PI / 2);
  disc('disc3', 'Snap disc 3, 250 °F (back-burn)', '27', 'SRV230-1290', [2.6, 21.7, -5.8], [4, 9, -15], 'Safety cut-out on the feed tube. Shuts the whole stove off if fire tries to burn back up the tube. Reset by hand.', s => `Closed (normal), tube about ${s.tubeT} °F (modelled)`);
  g = part('hopsw', 'Hopper lid switch', '30', 'SRV7000-375', [7, 11, -6], 'Magnetic switch in series with the feed motor. It opens when the lid is lifted.', s => s.lid ? 'Open: feed blocked' : 'Closed: feed allowed');
  box(g, M('#e8e3d2', 0, .5), 9.6, 10.4, 34, 35.1, -7.6, -5.9);
  g = part('switches', 'Heat output switch and reset button', '', 'SRV7000-040', [6, 3, -14], 'High, medium or low burn rate. The reset button opens the thermostat circuit for a moment to restart the cycle.', s => `Set to ${s.level}`);
  box(g, dark, 8.7, 9.9, 24.8, 26.8, -13.2, -12.7); add(g, cyl(.45, .45, .6), brass, 9.3, 23.4, -13, Math.PI / 2);
  g = part('power', 'Power inlet, 115 V', '', '812-1180', [-6, -2, -14], 'Nameplate rating: 5.1 A starting, 3.0 A running, at 115 V.', s => `${s.wTot} W now`);
  box(g, dark, -8.6, -6.4, 4, 5.4, -13.2, -12.7); tube(g, [V(-7.5, 4.7, -13), V(-7.5, 4.4, -14.6), V(-8.2, .6, -15), V(-11, .3, -15.4), V(-15, .3, -15.2)], .2, rubber);

  // ---------- wiring (harness colours follow the manual's diagram) ----------
  g = part('wires', 'Wire harness', '21', 'SRV7058-150', [0, 0, 0], 'Wires glow while that circuit is live: black igniter leads, red and orange feed circuit, purple room blower, blue exhaust blower.');
  const wire = (key, c, ...p) => { const m = M(c, .1, .5, { emissive: c, emissiveIntensity: 0 }); tube(g, p.map(q => V(...q)), .1, m, 70, 6); return { key, m }; };
  spin.wires = [
    wire('ign', '#c96b45', [-9.2, 12.4, -7], [-6, 10.4, -4.6], [-3, 9.6, -3.8], [3, 9.4, -3.7], [7.6, 9.6, -2], [7.8, 10.6, 3], [6, 11.1, 5], [4, 11.15, 5.1]),
    wire('feed', '#e2483c', [-9.2, 14, -7.5], [-7, 13.4, -10], [0, 13.4, -11], [7, 14.6, -11], [9.4, 16, -10.2], [9.2, 18, -9], [8.6, 21, -7.8], [7.4, 23.2, -6.6]),
    wire('conv', '#a472d8', [-9.2, 13.2, -8], [-6, 10.6, -9.6], [-3.6, 8, -8.6], [-3.4, 6.8, -7.6]),
    wire('exh', '#4a95ec', [-9.2, 12.8, -9], [-5, 11.6, -11.4], [1, 11.8, -11.2], [7.8, 11.4, -9.8], [7.8, 8, -8.4], [6.6, 6.8, -7.4]),
    wire('conv', '#a472d8', [-9.2, 14.6, -6.8], [-6, 15, -4], [0, 13.2, -3.8], [6, 16.5, -3.9], [8.4, 19.2, -4]),
  ];

  // ---------- pellets in the hopper ----------
  const pg = new THREE.CylinderGeometry(.16, .16, .9, 6), pmx = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .85 });
  const N = 4200, hp = new THREE.InstancedMesh(pg, pmx, N), o = new THREE.Object3D(), col = new THREE.Color(); let c = 0; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const inHop = (x, y, z, e) => { if (y > 29.3) { const zf = -3.6 + (y - 29.3) / 3.7 * 13.2; return Math.abs(x) < X - e && z > -12.2 + e && z < Math.min(9.6, zf) - e; } const yl = 24, yr = 28.6, t0 = (y - 16.9); if (t0 < 0) return false; const xl = -6.4 - Math.min(1, t0 / (yl - 16.9)) * 4.2, xr = -3.6 + Math.min(1, t0 / (yr - 16.9)) * 14.2, f = Math.min(1, t0 / 9); return x > xl + e && x < xr - e && z < -4.6 + f * 1 - e && z > -7 - f * 5.2 + e; };
  const topY = (x, z) => 32.6 - .012 * (x * x + (z + 5) * (z + 5)) + .25 * Math.sin(x * 1.7 + z);
  let guard = 0; while (c < N && guard++ < 400000) { const x = (rnd() * 2 - 1) * X, y = 16.9 + rnd() * 16.5, z = -12.2 + rnd() * 21; if (y > topY(x, z) || !inHop(x, y, z, .45)) continue; if (inHop(x, y, z, 1.35) && y < topY(x, z) - .9) continue; o.position.set(x, y, z); o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); o.updateMatrix(); hp.setMatrixAt(c, o.matrix); col.setHSL(.08 + rnd() * .02, .5, .3 + rnd() * .14); hp.setColorAt(c, col); c++; }
  hp.count = c; hp.castShadow = hp.receiveShadow = true; hp.name = 'pellets'; parts.hopper.add(hp);

  return { parts, shellMats, innerMats, heat, spin, glass };
}
