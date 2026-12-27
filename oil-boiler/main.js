import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { simulate, day, settle, gauge, ZONES, GROUPS, ELEC, DT, STATES, DEFAULTS, TB, TS, fillAt } from './sim.js';
import { PROGRAM, pcAt, executionLog, setLimits } from './logic.js';
import { buildBoiler, CUT, PATHS, FLAME } from './boiler.js';
import { Flows, heatCol } from './effects.js';
import { LIST, SRC } from './parts.js';
import { NOZZLES } from './fluid.js';
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, US = x => Math.round(x).toLocaleString('en-US');
const st = { t: 0, o: { ...DEFAULTS }, price: 3.75, gal: 50, noz: 'W', events: [], view: 'cut', playing: !calm, speed: 'auto', follow: true, folded: false, lock: false, labels: false, zoom: 'all', opt: { water: true, oil: true, air: true, tap: true, heat: false } };
let S, stages = [], cur = -1, started = false;

// ---------- stages ----------
const DEF = [
  ['Standby', () => 0, 'closed', 'The thermostats are happy and the burner is off, but the boiler is still hot. It has to be: the tap water is heated inside it.', 'Watch for: the HydroStat reading creeping down toward 148 °F.', ['jacket', 'hydro', 'circ', 'burner', 'exptank', 'scoop', 'flue', 'retmain', 'mix', 'hotpipe', 'hotdrain'], [[52, 72, 196], [-4, 50, 0]]],
  ['Burner starts', m => m.start, 'closed', 'The water reaches 148 °F, which is the 167 °F low limit minus 19 °F. The HydroStat powers the burner. Motor and igniter come on first with the oil still shut off, so fresh air sweeps the firebox.', 'Watch for: green MTR and IGN lights on the burner control.', ['primary', 'motor', 'igniter', 'pump', 'filter', 'hydro'], [[34, 36, 96], [-1, 14, 14]]],
  ['Ignition', m => m.valve, 'cut', 'The oil valve opens. Oil at 150 psi leaves the nozzle as fog, a 14,000 volt spark lights it, and the light sensor has 15 seconds to see flame.', 'Watch for: the spray cone, the spark, and fire filling the chamber.', ['nozzle', 'tube', 'target', 'door', 'primary'], [[57, 24, 28], [0, 13.5, 3]]],
  ['Steady fire', m => m.run, 'cut', 'The igniter is off and the flame holds by itself. Hot gas hits the target wall, turns up between the iron sections and gives its heat to the water before it reaches the flue.', 'Watch for: the 60° cone of the W nozzle, brighter toward its edges, then gas climbing through the gaps.', ['block', 'target', 'flue', 'coil', 'nozzle'], [[58, 30, 34], [0, 19, 1]]],
  ['Low limit', m => m.off, 'cut', 'At 167 °F the oil valve snaps shut. The motor runs on for a moment to clear the last gas. The iron is hotter than the water, so the reading still climbs a degree or two.', 'Watch for: the fire dying while the air keeps moving.', ['block', 'burner', 'hydro', 'damper'], [[58, 40, 52], [0, 22, 2]]],
  ['Someone showers', m => m.shower, 'cut', 'Cold water runs once through the copper coil inside the boiler and comes out hot. The mixing valve blends it down to 120 °F. It pulls about 75,000 Btu/h, so the burner soon starts again.', 'Watch for: blue water turning purple as the coil heats it.', ['coil', 'mix', 'hydro', 'fill'], [[36, 34, 10], [-7, 23.5, 7]]],
  ['First floor calls', m => m.first, 'closed', 'Morning: the first floor thermostat goes up to 68 °F. Its zone valve takes about 15 seconds to open, then an end switch inside it closes. That switch is the heat call.', 'Watch for: the first gray valve box lighting up, then the pump.', ['zv0', 'circ', 'hydro', 'returns', 'jbox'], [[62, 76, 112], [20, 56, 14]]],
  ['Heat goes round', m => m.first + 40, 'xray', 'The pump pushes cool return water into the bottom of the boiler. Hot water leaves the top, drops its air bubbles, and runs to the first floor and back.', 'Watch for: red going out on the left, cooler purple coming back on the right.', ['supply', 'scoop', 'manifold', 'retmain', 'circ'], [[40, 104, 262], [-6, 71, 0]]],
  ['High limit', m => m.hl, 'xray', 'One zone takes about 40,000 Btu/h and the burner makes 178,000, so the water shoots up to 189 °F and the burner shuts off. The pump keeps going. At 170 °F it fires again.', 'Watch for: the saw-tooth on the temperature chart.', ['hydro', 'block', 'exptank', 'gauge', 'relief'], [[60, 60, 138], [-2, 39, 0]]],
  ['All four zones', m => m.all, 'xray', 'Garage, second floor and master bedroom join in. Cold water from three idle loops hits the boiler and the temperature dives. Then the burner finally gets a long, steady run.', 'Watch for: all four loops moving, and the burner on far longer than before.', ['zv0', 'zv1', 'zv2', 'zv3', 'circ', 'jbox', 'manifold'], [[62, 116, 258], [-4, 71, 0]]],
  ['Everyone is warm', m => m.sat, 'closed', 'The last zone valve closes, the pump stops, and the burner stays off. The heat left in the boiler covers the hot taps for a while.', 'Watch for: the boiler coasting down slowly from here.', ['hydro', 'circ', 'zv2', 'flue'], [[56, 70, 172], [0, 48, 0]]],
  ['Oil delivery', m => m.truck ?? m.truckU, 'cut', 'Outside the house, the driver unscrews the cap, lets it hang on its chain, and connects the hose to the top of the pipe. Oil goes in through the fill port at 80 gallons a minute, and the air it pushes out comes whistling from the vent right beside it.', 'Watch for: red oil going down the pipe and in through the wall, pale air coming out of the vent.', ['fillport', 'ventcap'], [[112, 126, -132], [77, 104, -44]]],
  ['Tanks fill', m => (m.truck ?? m.truckU) + 50, 'cut', 'The truck pumps 80 gallons a minute into the back tank. The bottom line is too thin to keep up, so the back tank fills first and spills over the top pipe into the front one. ', 'Watch for: the two levels, then oil crossing over the top.', ['tank1', 'tank2', 'fillpipe', 'cross', 'whistle', 'float', 'cap', 'tv1', 'tv2', 'tee'], [[118, 82, 172], [84, 41, 0]]],
  ['Whistle stops', m => m.full - 24, 'cut', 'Air leaving the front tank has to pass through this little brass whistle, so it sings all through the delivery. When the oil climbs to the end of the tube below it, the air is cut off and it falls silent. That is the driver’s signal to stop.', 'Watch for: the oil closing in on the tube, then the sound rings vanishing. Turn the whistle sound on under House to hear it.', ['whistle', 'float', 'ventpipe', 'tank1'], [[73, 60, 50], [79, 52.5, 14]]],
].map(([title, at, view, text, watch, focus, [cam, tgt]]) => ({ title, at, view, text, watch, focus, cam, tgt }));

function recompute() {
  S = simulate({ ...st.o, events: st.events }); st.t = Math.min(st.t, S.dur);
  stages = DEF.map(d => ({ ...d, a: d.at(S.marks) })); let nx = S.dur;
  for (let i = stages.length - 1; i >= 0; i--) { const s = stages[i]; if (!(s.a >= 0) || s.a > nx) { s.a = undefined; continue; } s.b = i === stages.length - 1 ? S.dur : nx; nx = s.a; }
  buildList(); buildProgram(); cur = -1; charts(); costs();
}
const charts = () => { drawTemp(); drawHeat(); drawOil(); drawLevel(); };
const stageAt = t => { let k = 0; stages.forEach((s, i) => { if (s.a !== undefined && t >= s.a - 1e-6) k = i; }); return k; };
const autoSpeed = s => s.title === 'Whistle stops' && S.marks.full && st.t < S.marks.full + 8 ? 2 : clamp((s.b - s.a) / 22, .6, 160);

// ---------- three ----------
const box = $('#stage'), renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
box.prepend(renderer.domElement); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.localClippingEnabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#17434c');
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55;
const cam = new THREE.PerspectiveCamera(34, 1, 2, 1400), ctl = new OrbitControls(cam, renderer.domElement); ctl.enableDamping = true; ctl.minDistance = 16; ctl.maxDistance = 620; ctl.maxPolarAngle = 1.62;
const key = new THREE.DirectionalLight('#fff0dc', 2.1); key.position.set(90, 150, 130); key.target.position.set(30, 40, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -125, right: 125, top: 95, bottom: -95, near: 20, far: 420 }); key.shadow.bias = -.0008; key.shadow.normalBias = .15; scene.add(key, key.target, new THREE.HemisphereLight('#dfeaec', '#4b4640', .85));
const fill = new THREE.DirectionalLight('#9fd0dc', .7); fill.position.set(-100, 60, 60); scene.add(fill);
const fireLight = new THREE.PointLight('#ff8c3a', 0, 60, 1.5); fireLight.position.copy(FLAME); scene.add(fireLight);
const B = buildBoiler(scene), { parts, spin, caps } = B, flow = new Flows(scene, spin), plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), CUT);
const sel = new THREE.BoxHelper(parts.hydro, '#ff8a45'); sel.visible = false; scene.add(sel); let picked = null;
const v3 = (...a) => new THREE.Vector3(...a), anchors = {}; for (const k in parts) anchors[k] = new THREE.Box3().setFromObject(parts[k]).getCenter(new THREE.Vector3());
Object.assign(anchors, { supply: v3(-6, 50, -6), manifold: v3(-46, 58, -4), returns: v3(37, 53, 17), retmain: v3(12, 14, 17), flue: v3(3, 52, -12), mix: v3(-12.6, 20.4, 12.8), hotpipe: v3(-19, 32, 20.4), hotdrain: v3(-18, 5.9, 20.4), fill: v3(4.8, 46.5, 18), relief: v3(-6, 39.5, -3), switch: v3(15.8, 17, 15.8), jacket: v3(6, 35, 4), block: v3(CUT, 22, -2.4), target: v3(CUT, 10, -5.3), door: v3(-6, 18.6, 9.3), coil: v3(-1, 29.4, 9.8), tube: v3(CUT, 11.5, 11), nozzle: v3(CUT, 9.6, 8.6), oilline: v3(20, .8, 27), tee: v3(44, 1.6, 4), tv1: v3(66, 5.6, 14.6), tv2: v3(72, 5.6, -15.4), tank1: v3(112, 46, 27.6), tank2: v3(120, 52, -12), fillpipe: v3(74, 80, -16), ventpipe: v3(78, 74, 14), whistle: v3(79.6, 53.6, 14.6), float: v3(75.2, 58, 14.3), outside: v3(110, 92, -34), fillport: v3(74, 105.4, -44), ventcap: v3(86, 114, -44), cap: v3(90, 56, 14), pump: v3(CUT - 4.4, 7, 20.6), filter: v3(-9.5, 7, 24.8) }); ZONES.forEach((z, k) => anchors['bb' + k] = PATHS.zone[k].p[4].clone().add(v3(26, 1, 0)));
const HIDDEN = ['block', 'target', 'tube', 'nozzle'];

function setView(v) { st.view = v; $$('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); applyView(); save(); }
function applyView() {
  const cut = st.view === 'cut', x = st.view === 'xray', ex = +$('#exp').value > .02, cp = cut && !ex ? [plane] : null;
  const set = (list, clip, o) => { for (const m of list) { m.clippingPlanes = clip; m.transparent = o < 1; m.opacity = o; m.depthWrite = o === 1; m.needsUpdate = true; } };
  set(B.shellMats, cp, x ? .1 : 1); set(B.innerMats, cp, x ? .4 : 1); set(B.tankMats, null, st.view === 'closed' ? 1 : .2); set(B.pipeMats, null, ex ? 1 : x ? .24 : cut ? .5 : 1); parts.gauge.visible = !cut || ex;
  caps.visible = cut && !ex; spin.fire.mesh.visible = (cut || x) && !ex; parts.room.visible = parts.outside.visible = !ex; parts.switch.visible = !cut || ex;
  const soft = new Set([...B.shellMats, ...B.innerMats, ...B.tankMats]); for (const k in parts) parts[k].traverse(o => { if (o.isMesh && soft.has(o.material)) o.castShadow = !x && !(cut && B.tankMats.includes(o.material)); });
  renderer.shadowMap.needsUpdate = true; if (started) mkLabels();
}
function explode(k) { for (const id in parts) parts[id].position.copy(parts[id].userData.ex).multiplyScalar(k); flow.visible(k < .02); renderer.shadowMap.needsUpdate = true; }

let tween = null;
const fit = () => clamp(1.3 / cam.aspect, 1, 2.7); let fitWas = 0; // stand further back on narrow screens
function refit() { const k = fitWas ? fit() / fitWas : 1; fitWas = fit(); if (k === 1 || st.follow || fly.on) return; // size() already reframes while following
  cam.position.sub(ctl.target).multiplyScalar(k).add(ctl.target); if (tween) { tween.C.sub(tween.T).multiplyScalar(k).add(tween.T); tween.c0.sub(tween.t0).multiplyScalar(k).add(tween.t0); } }
function aim(c, t) { const asp = fit(), T = new THREE.Vector3(...t), C = new THREE.Vector3(...c).sub(T).multiplyScalar(asp).add(T); if (!started || calm) { cam.position.copy(C); ctl.target.copy(T); } else tween = { k: 0, c0: cam.position.clone(), t0: ctl.target.clone(), C, T }; }
const setFollow = v => { st.follow = v; $('#follow').setAttribute('aria-pressed', v); };
ctl.addEventListener('start', () => { tween = null; if (st.follow) setFollow(false); });

// ---------- free camera: fly anywhere, through walls too ----------
const fly = { on: false, yaw: 0, pitch: 0, keys: new Set(), v: new THREE.Vector3(), d: new THREE.Vector3(), drag: null }, FK = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyE: 'u', PageUp: 'u', KeyQ: 'd', PageDown: 'd', ShiftLeft: 'x', ShiftRight: 'x' };
const face = () => cam.quaternion.setFromEuler(new THREE.Euler(fly.pitch, fly.yaw, 0, 'YXZ'));
function setFree(v) { if (v === fly.on) return; fly.on = v; fly.keys.clear(); fly.v.set(0, 0, 0); fly.drag = null; tween = null; ctl.enabled = !v; cam.near = v ? .7 : 2; cam.updateProjectionMatrix(); $('#free').setAttribute('aria-pressed', v); $('#fly').hidden = !v; box.classList.toggle('flying', v);
  if (v) { if (st.follow) setFollow(false); const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); fly.yaw = e.y; fly.pitch = e.x; $('#free').blur(); } else { cam.getWorldDirection(fly.d); ctl.target.copy(cam.position).addScaledVector(fly.d, 60); } }
$('#free').onclick = () => setFree(!fly.on);
addEventListener('keydown', e => { if (!fly.on || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') { e.stopImmediatePropagation(); return setFree(false); } const k = FK[e.code]; if (k) { fly.keys.add(k); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
addEventListener('keyup', e => { const k = FK[e.code]; if (k) fly.keys.delete(k); }); addEventListener('blur', () => fly.keys.clear());
renderer.domElement.addEventListener('pointerdown', e => { if (fly.on) { fly.drag = [e.pointerId, e.clientX, e.clientY]; renderer.domElement.setPointerCapture(e.pointerId); } });
renderer.domElement.addEventListener('pointermove', e => { const d = fly.drag; if (!fly.on || !d || d[0] !== e.pointerId) return; fly.yaw += (e.clientX - d[1]) * .0035; fly.pitch = clamp(fly.pitch + (e.clientY - d[2]) * .0035, -1.5, 1.5); d[1] = e.clientX; d[2] = e.clientY; face(); });
for (const n of ['pointerup', 'pointercancel']) renderer.domElement.addEventListener(n, () => fly.drag = null);
renderer.domElement.addEventListener('wheel', e => { if (!fly.on) return; e.preventDefault(); cam.getWorldDirection(fly.d); cam.position.addScaledVector(fly.d, -clamp(e.deltaY, -120, 120) * .08); }, { passive: false });
$$('#fly [data-k]').forEach(b => { b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { } fly.keys.add(b.dataset.k); }; for (const n of ['onpointerup', 'onpointercancel', 'onlostpointercapture']) b[n] = () => fly.keys.delete(b.dataset.k); b.oncontextmenu = e => e.preventDefault(); });
function flyStep(dt) { const K = k => fly.keys.has(k) ? 1 : 0, sp = 55 * (K('x') ? 3 : 1); fly.d.set(K('r') - K('l'), 0, K('b') - K('f')).applyQuaternion(cam.quaternion); fly.d.y += K('u') - K('d'); if (fly.d.lengthSq() > 1) fly.d.normalize(); fly.v.lerp(fly.d.multiplyScalar(sp), 1 - Math.exp(-dt * 9)); cam.position.addScaledVector(fly.v, dt); cam.position.x = clamp(cam.position.x, -260, 330); cam.position.y = clamp(cam.position.y, 1.5, 330); cam.position.z = clamp(cam.position.z, -260, 420); cam.updateMatrixWorld(); }

// ---------- picking ----------
const ray = new THREE.Raycaster(), mp = new THREE.Vector2(); let down = null;
renderer.domElement.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const r = renderer.domElement.getBoundingClientRect(); mp.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(mp, cam);
  const hit = ray.intersectObjects(Object.values(parts).filter(p => p.visible), true).find(h => { const m = h.object.material; if (m.clippingPlanes?.length && plane.distanceToPoint(h.point) < 0) return false; return !(m.transparent && m.opacity < .15); }); pick(hit ? owner(hit.object) : null);
});
const owner = o => { while (o && !o.userData.id) o = o.parent; return o?.userData.id || null; };
function pick(id) { if (id === 'room' || id === 'outside') id = null; picked = id; if (id) tab('part'); sel.visible = !!id; if (id) sel.setFromObject(parts[id]); mkLabels(); const b = $('#info'); b.replaceChildren(); const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; e.textContent = x; b.append(e); return e; };
  if (!id) return mk('p', 'sub', 'Click any part to see what it is and what it is doing.'); const u = parts[id].userData; mk('h3', '', u.name); if (u.pn) mk('p', 'sub', u.pn[0].toUpperCase() + u.pn.slice(1)); mk('p', '', u.text); if (u.live) mk('p', 'live num', '');
  const L = LIST.filter(q => q[0].split(',').includes(id)); if (L.length) { mk('h4', '', 'Part numbers'); for (const q of L) { const d = document.createElement('div'); d.className = 'pno'; for (const [t, x] of [['span', q[2]], ['b', q[3]], ['small', [SRC[q[4]], q[5]].filter(Boolean).join('. ')]]) { const e = document.createElement(t); e.textContent = x; d.append(e); } b.append(d); } } }

// The full list further down the page. Pressing a name shows that part in the model.
{ const tb = $('#plist'); let grp = ''; for (const q of LIST) { if (q[1] !== grp) { grp = q[1]; const r = tb.insertRow(), h = document.createElement('th'); h.colSpan = 3; h.scope = 'rowgroup'; h.textContent = grp; r.append(h); } const r = tb.insertRow(), b = document.createElement('button'); b.textContent = q[2]; b.onclick = () => { setFree(false); setFollow(false); const id = q[0].split(',')[0]; if (HIDDEN.includes(id) && st.view === 'closed') setView('cut'); pick(id); const t = anchors[id]; aim([t.x + 26, t.y + 16, t.z + 44], [t.x, t.y, t.z]); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); }; r.insertCell().append(b); const n = r.insertCell(); n.textContent = q[3]; const s = r.insertCell(); s.textContent = [SRC[q[4]], q[5]].filter(Boolean).join('. '); } }

// ---------- live state ----------
function sample(t) {
  const i = clamp(Math.floor(t / DT), 0, S.n - 1), g = k => S[k][i], r = k => Math.round(g(k)), ev = {}; for (const e of st.events) if (e.t <= t) ev[e.k] = e.v;
  const zw = S.zw.map(a => a[i]), s = { i, time: performance.now() / 1000, ev, tb: g('tb'), tbR: r('tb'), iron: r('iron'), ret: g('ret'), retR: r('ret'), gpmN: g('gpm'), gpm: g('gpm').toFixed(1), psiN: g('psi'), psi: r('psi'), stackR: r('stack'), state: g('state'), stateName: STATES[g('state')], timer: Math.floor(g('timer')), draw: g('draw'), thru: g('thru').toFixed(1), tc: r('tc'), tap: r('tap'), used: g('used'), h1: g('h1'), h2: g('h2'), v1: g('v1'), v2: g('v2'), total: Math.round(g('v1') + g('v2')), gauge: gauge(g('h1')), oilp: r('oilp'), burnN: g('burnW'), burn: g('burnW').toFixed(2), over: g('raw') > .05 && g('truck'), out: g('out'), spill: g('spill'),
    zv: S.zv.map(a => a[i]), rooms: S.room.map(a => a[i]), set: S.set.map(a => a[i]), want: S.want.map(a => a[i]), zq: S.zq.map(a => a[i]), zwN: zw, gk: ZONES.map((z, k) => US(S.g['z' + k][i])), gz: ZONES.map((z, k) => S.g['z' + k][i]), watts: ELEC.reduce((a, [k]) => a + S.e[k][i], 0) };
  for (const k of ['req', 'call', 'motor', 'ign', 'valve', 'flame', 'circ', 'hold', 'cad', 'truck', 'relief', 'power', 'water']) s[k] = g(k); s.nz = s.zv.filter(v => v > .02).length; zw.forEach((v, k) => { s['zw' + k] = v; s['zb' + k] = s.zq[k] > .05 ? (s.tb + v) / 2 : v; }); return s;
}
const css = getComputedStyle(document.documentElement), COL = Object.fromEntries([...GROUPS, ...ELEC].map(([k]) => [k, css.getPropertyValue('--' + k).trim()]));
$('#rows').innerHTML = GROUPS.map(([k, n]) => `<div class="row" style="grid-template-columns:14px 118px minmax(0,1fr) 62px"><i style="background:${COL[k]}"></i><span>${n}</span><span class="bar"><b id="b-${k}" style="background:${COL[k]}"></b></span><em id="w-${k}"></em></div>`).join('');
$('#zones').innerHTML = ZONES.map((z, k) => `<div class="zn"><div><b>${z.name}</b><small id="zs${k}"></small></div><strong class="num" id="zr${k}"></strong><div class="st"><button data-z="${k}" data-d="-1" aria-label="${z.name}: lower the thermostat">−</button><span class="num" id="zt${k}"></span><button data-z="${k}" data-d="1" aria-label="${z.name}: raise the thermostat">+</button></div></div>`).join('');
$('#zones').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = +b.dataset.z, v = clamp(S.set[k][sample(st.t).i] + +b.dataset.d, 40, 80); act('z' + k, v); };
$('#shower').onclick = () => act('shower', sample(st.t).draw ? 0 : 1); // The whistle you hear in the yard: two close tones with a flutter, only while oil is going in.
let AC = null, tone = null, loud = false; function sing(s) { if (!tone) return; const on = loud && st.playing && s.truck && !document.hidden; tone.gain.setTargetAtTime(on ? .035 : 0, AC.currentTime, .05); }
$('#snd').onclick = e => { loud = !loud; e.target.setAttribute('aria-pressed', loud); e.target.textContent = loud ? 'Whistle sound on' : 'Whistle sound off'; try { if (!AC) { AC = new AudioContext(); tone = AC.createGain(); tone.gain.value = 0; tone.connect(AC.destination); for (const f of [1870, 1893]) { const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const l = AC.createOscillator(), a = AC.createGain(); l.frequency.value = 7; a.gain.value = 14; l.connect(a); a.connect(o.frequency); o.connect(tone); o.start(); l.start(); } } AC.resume(); } catch { } };
document.addEventListener('visibilitychange', () => { if (document.hidden && tone) tone.gain.setTargetAtTime(0, AC.currentTime, .02); });
$('#truck').onclick = () => act('truck', 1);
const fmt = s => s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60 % 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function hud(s) {
  $('#wnow').textContent = s.tbR + ' °F'; $('#anow').textContent = s.state === 0 ? `Burner off${s.circ ? `, pump moving ${s.gpm} gal/min` : ''}` : `${s.stateName}${s.flame ? `, burning ${s.burn} gal/h` : ''}`;
  for (const [k] of GROUPS) { const w = S.g[k][s.i]; $('#w-' + k).textContent = US(w); $('#b-' + k).style.width = clamp(w / 80000) * 100 + '%'; }
  ZONES.forEach((z, k) => { $('#zr' + k).textContent = s.rooms[k].toFixed(1) + ' °F'; $('#zt' + k).textContent = s.set[k] + ' °F'; const c = s.want[k] || s.zv[k] > .02; $('#zs' + k).textContent = s.zv[k] > .95 ? 'Valve open' : s.zv[k] > .02 ? s.want[k] ? 'Valve opening' : 'Valve closing' : s.want[k] ? 'Calling, no power' : 'Satisfied'; $('#zones').children[k].classList.toggle('on', !!c); });
  $('#shower').textContent = s.draw ? `Turn the shower off (${s.tap} °F)` : 'Turn a shower on'; $('#shower').setAttribute('aria-pressed', !!s.draw); $('#truck').disabled = !!s.truck; $('#truck').textContent = s.truck ? 'Truck is pumping…' : 'Call the oil truck';
  const lim = s.call ? `${S.o.hl - S.o.hdf} °F to ${S.o.hl} °F` : S.o.ll ? `${S.o.ll - S.o.ldf} °F to ${S.o.ll} °F` : 'cold start', rows = [['Session time', fmt(st.t)], ['Burner', s.stateName], ['HydroStat range now', lim], ['Boiler water', s.tb.toFixed(1) + ' °F'], ['Return water', s.circ ? s.ret.toFixed(1) + ' °F' : 'not moving'], ['System pressure', s.psiN.toFixed(1) + ' psi'], ['Circulator', s.circ ? s.gpm + ' gal/min' : s.hold ? 'held to 125 °F' : 'off'], ['Heat from the fire', US(s.out) + ' Btu/h'], ['Oil pump', s.oilp + ' psi'], ['Oil burn', s.burn + ' gal/h'], ['Flue gas', s.stackR + ' °F'], ['Tap water', s.draw ? s.tap + ' °F' : 'closed'], ['Oil used so far', s.used.toFixed(2) + ' gal'], ['Front tank, 330', `${Math.round(s.v1)} gal, ${s.h1.toFixed(1)} in.`], ['Back tank, 275', `${Math.round(s.v2)} gal, ${s.h2.toFixed(1)} in.`], ['Smart gauge, both tanks', `${Math.round(s.gauge)} gal, ${Math.round(s.gauge / 6.05)}%`], ['Electricity', Math.round(s.watts) + ' W'], ['Unburned oil in firebox', (s.spill * 128).toFixed(1) + ' fl oz']];
  const g = $('#gauges'); if (g.children.length !== rows.length * 2) g.innerHTML = rows.map(() => '<span></span><b></b>').join(''); rows.forEach((r, i) => { g.children[i * 2].textContent = r[0]; g.children[i * 2 + 1].textContent = r[1]; });
  if (picked) { const l = $('#info .live'); if (l) l.textContent = parts[picked].userData.live(s); }
  const k = stageAt(st.t); if (k !== cur) enter(k); stages.forEach((q, i) => { const b = $('#list').children[i]; if (b) b.lastChild.style.width = q.a === undefined ? 0 : clamp((st.t - q.a) / Math.max(.1, q.b - q.a)) * 100 + '%'; });
  program(s); faults(s); screens(s); heads.forEach(h => h());
}
function buildList() { $('#list').innerHTML = stages.map((s, i) => `<button data-i="${i}" ${s.a === undefined ? 'disabled' : ''}>${s.title}<i></i></button>`).join(''); }
$('#list').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
function enter(k) { const same = k === cur; cur = k; const s = stages[k]; $('#snum').textContent = `Stage ${k + 1} of ${stages.length}`; $('#stitle').textContent = s.title; $('#stext').textContent = s.text; $('#swatch').textContent = s.watch; [...$('#list').children].forEach((b, i) => { i === k ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
  const b = $('#list').children[k], L = $('#list'); if (b) L.scrollLeft = b.offsetLeft - L.offsetLeft - L.clientWidth / 2 + b.offsetWidth / 2; if (st.follow && !same) { if (!st.lock && +$('#exp').value < .02) setView(s.view); aim(s.cam, s.tgt); } mkLabels(); if (st.zoom === 'stage') charts(); }
let stopAt = null;
function go(k) { k = clamp(k, 0, stages.length - 1); const s = stages[k]; if (!s || s.a === undefined) return; st.t = s.a; stopAt = k < stages.length - 1 ? s.b : null; setFollow(!fly.on); cur = -1; flow.settle(sample(st.t), 1.5); play(true); save(); }
function play(on) { st.playing = on; $('#play').textContent = $('#mini').textContent = on ? 'Pause' : 'Play'; }
$('#play').onclick = () => { if (!st.playing && st.t >= S.dur - .5) return go(0); if (!st.playing) stopAt = null; play(!st.playing); };
const step = d => { let k = stageAt(st.t); do k += d; while (stages[k] && stages[k].a === undefined); if (stages[k]) go(k); else if (d > 0) go(0); };
$('#next').onclick = () => step(1); $('#prev').onclick = () => step(-1);
// "Hide menus" leaves only the machine on screen
const isClean = () => document.body.classList.contains('clean'); function clean(v) { document.body.classList.toggle('clean', v); $('#hide').textContent = v ? 'Show menus' : 'Hide menus'; if (!v) mkLabels(); }
$('#hide').onclick = () => clean(!isClean()); $('#mini').onclick = () => $('#play').click();
addEventListener('keydown', e => { if (!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'h' || e.key === 'H' || e.key === 'Escape' && isClean())) return clean(!isClean()); if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) return; if (e.key === ' ') { e.preventDefault(); $('#play').click(); } if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });

// ---------- drawn screens and lights ----------
let dispWas = '', dialWas = '';
const LEDC = { g: '#35f06a', r: '#ff3322', y: '#ffc21a' };
function lamp(m, c) { m.color.set(c ? '#ffffff' : '#8b8d87'); m.emissive.set(c ? LEDC[c] : '#000'); m.emissiveIntensity = c ? 3 : 0; if (c) m.color.set(LEDC[c]); }
function screens(s) {
  const d = s.power ? String(s.tbR) : ''; if (d !== dispWas) { dispWas = d; const { k, c } = spin.disp.userData; k.fillStyle = '#071410'; k.fillRect(0, 0, c.width, c.height); k.fillStyle = '#3dff8f'; k.font = `700 ${c.height * .95}px "Barlow Condensed",Arial`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(d, c.width / 2, c.height * .55); spin.disp.needsUpdate = true; }
  const p = s.tbR + '|' + s.psi; if (p !== dialWas) { dialWas = p; const { k, c } = spin.dial.userData, w = c.width, R = w / 2; k.fillStyle = '#1b1d1f'; k.fillRect(0, 0, w, w); k.beginPath(); k.arc(R, R, R * .97, 0, 7); k.fillStyle = '#f3f1ea'; k.fill(); k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = `600 ${w * .085}px Arial`;
    const at = (a, r) => [R + r * Math.cos(a), R + r * Math.sin(a)], T = v => Math.PI + (v - 60) / 190 * Math.PI, P = v => Math.PI - v / 40 * Math.PI; for (let v = 70; v <= 250; v += 30) { k.fillStyle = '#b5281f'; k.fillText(v, ...at(T(v), R * .78)); } for (let v = 0; v <= 40; v += 10) { k.fillStyle = '#1f4f9c'; if (v % 40) k.fillText(v, ...at(P(v), R * .78)); }
    for (const [a, col, l] of [[T(clamp(s.tb, 60, 250)), '#b5281f', .68], [P(clamp(s.psiN, 0, 40)), '#1f4f9c', .62]]) { k.strokeStyle = col; k.lineWidth = w * .022; k.beginPath(); k.moveTo(R, R); k.lineTo(...at(a, R * l)); k.stroke(); } k.fillStyle = '#1b1d1f'; k.beginPath(); k.arc(R, R, w * .04, 0, 7); k.fill(); k.font = `500 ${w * .07}px Arial`; k.fillText('°F', R, R * .62); k.fillText('psi', R, R * 1.36); spin.dial.needsUpdate = true; }
  const on = !!s.power, slowB = Math.sin(s.time * 7) > 0, L = spin.leds, lock = s.state >= 7; [on && 'g', on && s.req && 'g', s.motor && 'g', s.ign && 'g', s.valve && 'g', s.cad ? 'g' : (s.valve && s.timer > 3) || lock ? 'r' : '', '', !on ? '' : s.state === 8 ? 'r' : s.state === 7 ? slowB && 'r' : s.state === 6 ? slowB && 'y' : 'g'].forEach((c, i) => lamp(L[i], on && c));
  const top = s.call ? s.tb >= S.o.hl - S.o.hdf && !s.req : false; [on && 'g', on && top && 'y', on && 'g', on && !s.water && 'r', '', ''].forEach((c, i) => lamp(spin.hleds[i], c));
}

// ---------- steps and log ----------
let LOG = [], codeEls = {}, pcWas = null, logWas = -2;
function buildProgram() {
  LOG = executionLog(S); pcWas = null; logWas = -2; codeEls = {}; setLimits(S.o); const c = $('#code'), l = $('#log'); c.replaceChildren(); l.replaceChildren();
  for (const [n, txt, live] of PROGRAM) { const li = document.createElement('li'); if (n === 'h') { li.className = 'h'; li.textContent = txt; } else { li.innerHTML = '<span></span><span></span><em></em>'; li.children[0].textContent = n; li.children[1].textContent = txt; codeEls[n] = { li, live }; } c.append(li); }
  for (const e of LOG) { const b = document.createElement('button'); b.innerHTML = '<time></time><span></span>'; b.children[0].textContent = fmt(e.t); b.children[1].textContent = e.x; b.onclick = () => { seek(Math.max(0, e.t)); play(false); }; l.append(b); }
}
const reveal = (w, e) => { if (e.offsetTop < w.scrollTop + 10 || e.offsetTop + e.offsetHeight > w.scrollTop + w.clientHeight - 10) w.scrollTop = e.offsetTop - w.clientHeight / 2; };
function program(s) {
  if ($('#t-prog').hidden) return; const pc = pcAt(S, s.i); for (const k in codeEls) { const { li, live } = codeEls[k]; if (live) { const v = live(s); if (li.lastChild.textContent !== v) li.lastChild.textContent = v; } }
  if (pc !== pcWas) { codeEls[pcWas]?.li.classList.remove('on'); const e = codeEls[pc]; if (e) { e.li.classList.add('on'); reveal($('#code'), e.li); } pcWas = pc; }
  let k = -1; LOG.forEach((e, i) => { if (e.t <= st.t + .01) k = i; }); if (k !== logWas) { [...$('#log').children].forEach((b, i) => b.className = i === k ? 'now' : i > k ? 'later' : ''); if (k >= 0) reveal($('#log'), $('#log').children[k]); logWas = k; }
}
const tab = t => { $$('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); for (const k of ['load', 'prog', 'read', 'part']) $('#t-' + k).hidden = k !== t; codeEls[pcWas]?.li.classList.remove('on'); pcWas = null; logWas = -2; };
$$('#tabs button').forEach(b => b.onclick = () => tab(b.dataset.t));

// ---------- labels ----------
let labs = [];
function mkLabels() {
  const closed = st.view === 'closed' && +$('#exp').value < .02, pool = st.labels ? Object.keys(parts) : [...new Set([...(stages[cur]?.focus || []), ...(picked ? [picked] : [])])], ids = pool.filter(k => parts[k].visible && k !== 'room' && k !== 'outside' && (!closed || !HIDDEN.includes(k))); const w = $('#labs'); w.replaceChildren(); $('#lines').innerHTML = ids.map(() => '<line/><circle r="3.5"/>').join('');
  labs = ids.map((id, i) => { const e = document.createElement('div'); e.className = 'lab'; e.textContent = parts[id].userData.name.replace(/ \([^)]*\)/, '').replace(/,.*/, ''); w.append(e); return { id, e, w: e.offsetWidth, h: e.offsetHeight, l: $('#lines').children[i * 2], c: $('#lines').children[i * 2 + 1] }; });
}
const pv = new THREE.Vector3();
function placeLabels() { const W = box.clientWidth, H = box.clientHeight, foot = $('.tools').offsetHeight + 24; for (const l of labs) { pv.copy(anchors[l.id]).add(parts[l.id].position).project(cam); l.x = (pv.x + 1) / 2 * W; l.y = (1 - pv.y) / 2 * H; }
  const mid = labs.map(l => l.x).sort((a, b) => a - b)[Math.floor(labs.length / 2)] ?? W / 2, gap = st.labels ? 24 : 27;
  for (const side of [-1, 1]) { const L = labs.filter(l => (l.x < mid ? -1 : 1) === side).sort((a, b) => a.y - b.y); let y = 74; L.forEach((l, i) => { const ty = Math.max(y, Math.min(l.y - 24, H - foot - (L.length - i) * gap)); y = ty + gap; const tx = clamp(side < 0 ? l.x - l.w - 46 : l.x + 46, 8, W - l.w - 8); l.e.style.transform = `translate(${tx}px,${ty}px)`; const ex = side < 0 ? tx + l.w : tx; l.l.setAttribute('x1', ex); l.l.setAttribute('y1', ty + l.h / 2); l.l.setAttribute('x2', l.x); l.l.setAttribute('y2', l.y); l.c.setAttribute('cx', l.x); l.c.setAttribute('cy', l.y); }); } }

// ---------- charts ----------
const heads = [], geo = {};
function prep(cv) { const w = cv.clientWidth, d = Math.min(2, devicePixelRatio || 1); cv._h ??= +cv.getAttribute('height') || 200; const H = cv._h; cv.style.height = H + 'px'; if (cv.width !== Math.round(w * d)) cv.width = Math.round(w * d); if (cv.height !== H * d) cv.height = H * d; const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, H); c.font = '500 13px Barlow,sans-serif'; return { c, w, H }; }
const range = () => { const s = stages[Math.max(0, cur)]; return st.zoom === 'stage' && s?.a !== undefined ? [s.a, Math.max(s.a + 5, s.b)] : [0, S.dur]; };
function axes(id, cv, r, y0, y1, yt, unit) { const { c, w, H } = prep(cv), L = 58, Rr = 10, T = 22, B = 22, X = t => L + (t - r[0]) / (r[1] - r[0]) * (w - L - Rr), Y = v => H - B - (v - y0) / (y1 - y0) * (H - T - B); geo[id] = { X, L, Rr, T, B, w, H, r };
  c.textBaseline = 'middle'; c.lineWidth = 1; for (const v of yt) { c.strokeStyle = '#2c5259'; c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w - Rr, Y(v)); c.stroke(); c.fillStyle = '#b3c5c5'; c.textAlign = 'right'; c.fillText(US(v) + unit, L - 6, Y(v)); }
  const sp = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800].find(q => (r[1] - r[0]) / q < w / 75) || 1800; c.textAlign = 'center'; for (let q = Math.ceil(r[0] / sp) * sp; q < r[1]; q += sp) { const x = X(q); if (x > L + 8 && x < w - 24) c.fillText(fmt(q), x, H - 9); }
  let lx = -99; stages.forEach(s => { if (s.a === undefined || s.a >= r[1] || s.a < r[0]) return; const x = X(s.a); c.strokeStyle = '#45707a'; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(x, T - 4); c.lineTo(x, H - B); c.stroke(); c.setLineDash([]); const tw = c.measureText(s.title).width, nxt = stages.find(q => q.a > s.a), room = (nxt ? X(nxt.a) : w) - x; if (x > lx && room > tw + 4) { c.fillStyle = '#b3c5c5'; c.textAlign = 'left'; c.fillText(s.title, x + 3, 9); lx = x + tw + 6; } }); return { c, X, Y, L, w, H, Rr }; }
const peak = (a, t0, t1) => { let m = 0; for (let i = clamp(Math.floor(t0 / DT), 0, S.n - 1), j = clamp(Math.ceil(t1 / DT), i + 1, S.n); i < j; i++) if (a[i] > m) m = a[i]; return m; };
const mean = (a, t0, t1) => { let m = 0, i = clamp(Math.floor(t0 / DT), 0, S.n - 1), j = clamp(Math.ceil(t1 / DT), i + 1, S.n), n = j - i; for (; i < j; i++) m += a[i]; return m / n; };
const line = (q, a, r, col, wd = 2, ok) => { const { c, Y, L, w, Rr } = q, n = Math.floor(w - L - Rr); c.beginPath(); let pen = false; for (let i = 0; i <= n; i++) { const k = clamp(Math.floor((r[0] + i / n * (r[1] - r[0])) / DT), 0, S.n - 1); if (ok && !ok(k)) { pen = false; continue; } pen ? c.lineTo(L + i, Y(a[k])) : c.moveTo(L + i, Y(a[k])); pen = true; } c.strokeStyle = col; c.lineWidth = wd; c.lineJoin = 'round'; c.stroke(); };
const dash = (q, v, col, t, dy = -9) => { const { c, Y, L, w, Rr } = q; c.strokeStyle = col; c.lineWidth = 1.5; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w - Rr, Y(v)); c.stroke(); c.setLineDash([]); if (t) { c.textAlign = 'right'; c.fillStyle = '#f3efe6'; c.fillText(t, w - Rr - 2, Y(v) + dy); } };
function drawTemp() { if (!S) return; const r = range(), lo = 80, hi = Math.max(214, S.o.hl + 25), q = axes('pc', $('#pc'), r, lo, hi, [80, 120, 160, 200].filter(v => v <= hi), ' °F'), { c, L, w, H, Rr } = q, n = Math.floor(w - L - Rr), d = (r[1] - r[0]) / n;
  c.fillStyle = 'rgba(255,138,69,.26)'; for (let i = 0; i < n; i++) if (peak(S.flame, r[0] + i * d, r[0] + (i + 1) * d)) c.fillRect(L + i, q.Y(hi), 1.4, q.Y(lo) - q.Y(hi));
  dash(q, S.o.hl, '#ff6a4a', `High limit ${S.o.hl} °F`); if (S.o.ll) dash(q, S.o.ll, '#f3c04a', `Low limit ${S.o.ll} °F`, 10); line(q, S.ret, r, '#7fb2ff', 1.6, k => S.circ[k] && S.gpm[k] > .5); line(q, S.tb, r, '#ff8a45', 2.4); }
function drawHeat() { if (!S) return; const r = range(), q = axes('hc', $('#hc'), r, 0, 190000, [0, 50000, 100000, 150000], ''), { c, Y, L, w, Rr } = q, n = Math.floor(w - L - Rr), b0 = new Float32Array(n + 1), d = (r[1] - r[0]) / n;
  for (const [k] of GROUPS) { const b1 = new Float32Array(n + 1); for (let i = 0; i <= n; i++) b1[i] = b0[i] + mean(S.g[k], r[0] + i * d, r[0] + (i + 1) * d); c.beginPath(); for (let i = 0; i <= n; i++) c.lineTo(L + i, Y(b1[i])); for (let i = n; i >= 0; i--) c.lineTo(L + i, Y(b0[i])); c.closePath(); c.fillStyle = COL[k]; c.fill(); b0.set(b1); } dash(q, 178000, '#ff8a45', 'Burner makes 178,000 when it fires'); }
// What happens after the truck leaves: the two levels creep together through the bottom line.
function drawLevel() { if (!S) return; const i = Math.min(S.n - 1, Math.round((S.marks.done ?? S.dur) / DT) + 1), P = settle(S.v1[i], S.v2[i]), { c, w, H } = prep($('#lc')), L = 58, R = 10, T = 14, B = 24, all = P.flatMap(p => [p[1], p[2]]), lo = Math.floor(Math.min(...all) - 1), hi = Math.ceil(Math.max(...all) + 1), X = h => L + h / 10 * (w - L - R), Y = v => H - B - (v - lo) / (hi - lo) * (H - T - B); c.textBaseline = 'middle'; const sp = hi - lo > 16 ? 5 : hi - lo > 7 ? 2 : 1;
  for (let v = Math.ceil(lo / sp) * sp; v <= hi; v += sp) { c.strokeStyle = '#2c5259'; c.lineWidth = 1; c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w - R, Y(v)); c.stroke(); c.fillStyle = '#b3c5c5'; c.textAlign = 'right'; c.fillText(v + ' in.', L - 6, Y(v)); } c.textAlign = 'center'; for (let h = 0; h <= 10; h += w < 420 ? 2 : 1) c.fillText(h ? h + ' h' : 'Truck leaves', Math.max(L + 30, Math.min(w - 16, X(h))), H - 9);
  for (const [k, col] of [[2, '#7fb2ff'], [1, '#ff8a45']]) { c.beginPath(); P.forEach(p => c.lineTo(X(p[0]), Y(p[k]))); c.strokeStyle = col; c.lineWidth = 2.6; c.stroke(); }
  const a = P[0], ok = P.find(p => Math.abs(p[4] - p[3]) <= 5), lvl = P.find(p => Math.abs(p[2] - p[1]) <= .5), hr = p => p ? p[0] < .1 ? 'right away' : `after about ${p[0].toFixed(1)} hours` : 'after more than 10 hours'; $('#lnote').textContent = `When the truck leaves, the back tank is ${(a[2] - a[1]).toFixed(1)} in. higher. The smart gauge shows ${Math.round(a[3])} gal for both tanks, and there are really ${Math.round(a[4])}. The reading is within 5 gal ${hr(ok)}, and the levels are within half an inch ${hr(lvl)}.`; }
function drawOil() { if (!S) return; const r = range(), q = axes('oc', $('#oc'), r, 0, 46, [0, 11, 22, 33, 44], ' in.'); line(q, S.h1, r, '#ff8a45', 2.6); line(q, S.h2, r, '#7fb2ff', 1.8); }
function wire(id, tipFn) { const cv = $('#' + id), wrap = cv.parentElement, tip = wrap.querySelector('.tip'), ph = document.createElement('div'); ph.style.cssText = 'position:absolute;width:2px;background:#f3efe6;pointer-events:none;top:0;left:0'; wrap.append(ph);
  heads.push(() => { const g = geo[id]; if (!g) return; ph.style.display = st.t >= g.r[0] && st.t <= g.r[1] ? '' : 'none'; ph.style.transform = `translateX(${cv.offsetLeft + g.X(st.t)}px)`; ph.style.top = cv.offsetTop + g.T - 6 + 'px'; ph.style.height = g.H - g.T - g.B + 6 + 'px'; });
  const at = e => { const g = geo[id], b = cv.getBoundingClientRect(); return clamp(g.r[0] + (e.clientX - b.left - g.L) / (g.w - g.L - g.Rr) * (g.r[1] - g.r[0]), 0, S.dur); };
  let drag = false; cv.addEventListener('pointermove', e => { const t = at(e); if (drag) seek(t); tip.style.display = 'block'; tip.textContent = `${fmt(t)}  ${stages[stageAt(t)].title}\n` + tipFn(clamp(Math.floor(t / DT), 0, S.n - 1)); const x = e.clientX - wrap.getBoundingClientRect().left; tip.style.left = clamp(x + 14 + tip.offsetWidth > wrap.clientWidth ? x - tip.offsetWidth - 14 : x + 14, 0, wrap.clientWidth) + 'px'; tip.style.top = cv.offsetTop + 8 + 'px'; });
  cv.addEventListener('pointerleave', () => tip.style.display = 'none'); cv.addEventListener('pointerdown', e => { drag = true; cv.setPointerCapture(e.pointerId); seek(at(e)); }); cv.addEventListener('pointerup', () => drag = false); cv.addEventListener('pointercancel', () => drag = false); }
function seek(t) { st.t = t; stopAt = null; }
wire('pc', i => `Boiler ${S.tb[i].toFixed(0)}°F${S.circ[i] ? `, return ${S.ret[i].toFixed(0)}°F` : ''}\nBurner: ${STATES[S.state[i]]}`);
wire('hc', i => GROUPS.filter(([k]) => S.g[k][i] > 1).map(([k, n]) => `${n}: ${US(S.g[k][i])} Btu/h`).join('\n'));
wire('oc', i => `Front: ${Math.round(S.v1[i])} gal\nBack: ${Math.round(S.v2[i])} gal`);
function costs() {
  $('#et').innerHTML = [60, 45, 30, 15, 0].map(T => { const d = day(T, st.o, st.gal); return `<tr><td>${T} °F</td><td>${d.gal.toFixed(1)}</td><td>$${(d.gal * st.price).toFixed(2)}</td><td>${Math.floor(545 / d.gal)}</td></tr>`; }).join('');
  const d = day(st.o.outside, st.o, st.gal), n = S.n - 1; $('#ehead').textContent = 'What a day costs'; $('#eday').textContent = `This session burned ${S.used[n].toFixed(2)} gal in ${S.cycles} burner starts, averaging ${(S.burnSec / Math.max(1, S.cycles) / 60).toFixed(1)} minutes each, and used ${S.kwh.toFixed(2)} kWh. In a year, keeping the boiler hot just for the taps costs roughly ${US(day(60, st.o, st.gal).idle * 365)} gal. Days on full tanks assume 545 usable gallons.`;
}

// ---------- controls ----------
function fold(v) { st.folded = v; $('.app').classList.toggle('folded', v); const b = $('#fold'); b.setAttribute('aria-expanded', !v); b.setAttribute('aria-label', v ? 'Open the side menu' : 'Collapse the side menu'); pcWas = null; logWas = -2; try { localStorage.setItem('boiler-folded', v ? '1' : ''); } catch { } }
$('#fold').onclick = () => { fold(!st.folded); save(); };
const save = () => window.claude?.hot?.snapshot?.(() => ({ t: st.t, o: st.o, price: st.price, gal: st.gal, noz: st.noz, view: st.view, folded: st.folded, lock: st.lock, speed: st.speed, opt: st.opt, events: st.events, zoom: st.zoom }));
$$('#views button').forEach(b => b.onclick = () => { st.lock = true; setView(b.dataset.v); }); let wasEx = false; $('#exp').oninput = e => { const x = +e.target.value > .02; if (x !== wasEx) { wasEx = x; x ? aim([86, 74, 190], [0, 34, 8]) : aim(stages[cur].cam, stages[cur].tgt); } explode(+e.target.value); applyView(); };
$('#labels').onclick = e => { st.labels = !st.labels; e.target.setAttribute('aria-pressed', st.labels); mkLabels(); }; $('#follow').onclick = () => { setFree(false); setFollow(!st.follow); if (st.follow) { st.lock = false; setView(stages[cur].view); aim(stages[cur].cam, stages[cur].tgt); } };
$('#speed').onchange = e => { st.speed = e.target.value; save(); };
const syncZoom = () => $$('#zoom button').forEach(b => b.setAttribute('aria-pressed', b.dataset.z === st.zoom)); $$('#zoom button').forEach(b => b.onclick = () => { st.zoom = b.dataset.z; syncZoom(); charts(); save(); });
$$('#flows button').forEach(b => b.onclick = () => { st.opt[b.dataset.o] = !st.opt[b.dataset.o]; b.setAttribute('aria-pressed', st.opt[b.dataset.o]); save(); });
const num = (el, set) => el.addEventListener('change', () => { const v = +el.value; if (el.value !== '' && Number.isFinite(v)) { const c = clamp(v, +el.min, +el.max); el.value = c; set(c); save(); } });
for (const k of ['hl', 'hdf', 'll', 'ldf', 'outside', 'oil', 'drop']) num($('#' + k), v => { st.o[k] = v; if (st.o.ll > st.o.hl - 5) { st.o.ll = st.o.hl - 5; syncForm(); } recompute(); }); num($('#price'), v => { st.price = v; costs(); }); num($('#gal'), v => { st.gal = v; costs(); }); $('#noz').innerHTML = Object.entries(NOZZLES).map(([k, n]) => `<option value="${k}">${n.name}</option>`).join(''); $('#noz').onchange = e => { st.noz = e.target.value; flow.setNozzle(st.noz); save(); }; $('#mine').onclick = () => { st.o = { ...DEFAULTS }; syncForm(); recompute(); save(); };
// Anything you do happens now: later actions are dropped and the rest of the session is worked out again.
function act(k, v) { st.events = st.events.filter(e => e.t <= st.t); st.events.push({ t: st.t, k, v }); stopAt = null; const c = cur; recompute(); cur = c; mkLabels(); play(true); hud(sample(st.t)); save(); }
const FM = { oiloff: ['', 'Open the oil valve', 'Shut the oil valve'], empty: ['', 'Refill with the truck', 'Run out of oil'], spark: ['Igniter dead: oil sprays but nothing lights it.', 'Fix the igniter', 'Kill the igniter'], cad: ['Dirty light sensor: the fire is real but the control cannot see it, so it shuts down a good flame.', 'Clean the sensor', 'Soot up the flame sensor'], wlog: ['Expansion tank waterlogged: the swelling water has nothing to push into, so pressure jumps as the boiler warms.', 'Replace the expansion tank', 'Waterlog the expansion tank'], pump: ['Circulator seized: hot water stays in the boiler. It hits the high limit while the rooms cool down.', 'Free the pump', 'Seize the circulator'], stuck: ['First floor zone valve stuck open: its end switch never lets go, so the heat runs and the room overshoots its thermostat.', 'Fix the zone valve', 'Stick a zone valve open'], tv1: ['Front tank valve closed: the burner now lives off the back tank alone, and only that level drops.', 'Open the front tank valve', 'Close the front tank valve'], tv2: ['Back tank valve closed: the burner now lives off the front tank alone, and only that level drops.', 'Open the back tank valve', 'Close the back tank valve'], lowwater: ['Low water: the HydroStat blocks the burner. The model assumes yours has the special probe that can sense this. Never add water to a hot boiler.', 'Restore the water', 'Lose the water'], power: ['Power off: no burner, no pump, no zone valves. Pipes can freeze within hours in hard cold.', 'Turn the power on', 'Hit the red switch'] };
function faults(s) {
  const out = []; $$('[data-f]').forEach(b => { const k = b.dataset.f; if (k === 'reset') { b.disabled = s.state !== 7; return; } if (k === 'hard') { b.hidden = s.state !== 8; return; } const on = !!s.ev[k] && !(k === 'empty' && s.total > 5); b.setAttribute('aria-pressed', on); b.textContent = FM[k][on ? 1 : 2]; if (on && !(k[0] === 't' && s.ev.tv1 && s.ev.tv2)) out.push(FM[k][0]); }); if (s.ev.tv1 && s.ev.tv2) out.push('Both tank valves closed: no oil can reach the burner, however full the tanks are.');
  if (s.state === 6) out.push(`Flame lost. The control waits 60 seconds, then tries again (${60 - s.timer} s left).`); if (s.state === 7) out.push('Locked out: 15 seconds of oil and no flame. Find the cause before resetting. Each try leaves more unburned oil in the firebox, and that is how puff-backs happen.'); if (s.state === 8) out.push('Hard lockout after repeated failures. On the real one this is the point to stop and call your technician.');
  if (s.relief) out.push('30 psi: the relief valve is dumping hot water into the tub.'); const m = out.filter(Boolean).join(' '), f = $('#fmsg'); if (f.textContent !== m) f.textContent = m;
}
$$('[data-f]').forEach(b => b.onclick = () => { const k = b.dataset.f, s = sample(st.t); if (k === 'reset' || k === 'hard') return act(k, 1); if (k === 'empty' && s.ev.empty && s.total < 6) return act('truck', 1); act(k, s.ev[k] && !(k === 'empty') ? 0 : 1); });
$('#fix').onclick = () => { st.events = []; recompute(); hud(sample(st.t)); save(); };
function syncForm() { for (const k of ['hl', 'hdf', 'll', 'ldf', 'outside', 'oil', 'drop']) $('#' + k).value = st.o[k]; $('#gal').value = st.gal; $('#noz').value = st.noz; flow.setNozzle(st.noz); $('#price').value = st.price.toFixed(2); $('#speed').value = st.speed; $$('#flows button').forEach(b => b.setAttribute('aria-pressed', st.opt[b.dataset.o])); syncZoom(); }

// ---------- frame ----------
const cold = new THREE.Color('#3f86c9'), warm = new THREE.Color('#e9c04a'), hotC = new THREE.Color('#e2401f'), tc = new THREE.Color(), sc = [], VW = d => d <= 0 || d >= 44 ? 1 : d < 13.5 ? 2 * Math.sqrt(27 * d - d * d) : d > 30.5 ? 2 * Math.sqrt(Math.max(0, 182.25 - (d - 30.5) ** 2)) : 27;
function animate(dt, s) {
  if (s.motor) { spin.fan.rotation.x += dt * 16; spin.shaft.rotation.x = spin.fan.rotation.x; } if (s.circ) spin.imp.rotation.z -= dt * 12; const fl = s.flame ? 1 : 0, wob = .85 + .15 * Math.sin(s.time * 19) * Math.sin(s.time * 7.3);
  fireLight.intensity = +$('#exp').value > .02 || st.view === 'closed' ? 0 : fl * 260 * wob; spin.target.emissiveIntensity += (fl * .9 - spin.target.emissiveIntensity) * Math.min(1, dt * 2); spin.spark.visible = !!s.ign && Math.sin(s.time * 60) > -.4; spin.spray.visible = !!s.valve && s.burnN > .1; spin.coilM.emissiveIntensity = s.valve ? .5 : 0;
  spin.water.color.setRGB(...heatCol(s.tb), THREE.SRGBColorSpace).multiplyScalar(.75); spin.water2.color.copy(spin.water.color); spin.liner.emissiveIntensity = spin.target.emissiveIntensity; spin.fw.rotation.y = s.ev.oiloff ? 0 : 1.5; spin.tv.forEach((w, k) => { const c = s.ev['tv' + (k + 1)] ? 1 : 0; w.rotation.z += (c * 6.28 - w.rotation.z) * Math.min(1, dt * 3); }); spin.tog.position.y = s.power ? 17.6 : 16.8;
  spin.zv.forEach((z, k) => { z.b.position.x = z.x + (1 - s.zv[k]) * .1 + s.zv[k] * .95; z.m.emissiveIntensity = s.zv[k] > .02 ? .4 + 3 * s.zv[k] : 0; }); spin.bb.forEach((m, k) => m.emissiveIntensity = clamp(s.gz[k] / ZONES[k].bb) * .55);
  spin.flap.rotation.x = -(s.motor ? .5 + .08 * Math.sin(s.time * 3) : .08); spin.tub.scale.y = 1 + (s.ev.wlog ? 2.5 : 0);
  [s.h1, s.h2].forEach((h, k) => { const y = B.TY + .3 + h * .985; spin.oilPlanes[k].constant = y; spin.lids[k].position.y = y - .02; spin.lids[k].scale.y = VW(h) * .97; spin.lids[k].visible = h > .3; }); spin.hose.visible = !!s.truck; spin.fcap.visible = !s.truck; { const top = 51, low = B.TY + s.h1 + .4, show = st.view !== 'closed' && +$('#exp').value < .02 && top - low > 1; spin.ping.forEach((o, k) => { const u = (s.time * .45 + k / 3) % 1, dn = u < .5 ? u * 2 : 2 - u * 2; o.visible = show; o.position.y = top - (top - low) * dn; o.scale.setScalar(.8 + dn * 1.6); o.material.opacity = .9 - .45 * dn; }); } spin.float.position.y = 55 + 4.2 * s.h1 / 44; spin.arm.rotation.z = Math.asin(clamp((B.TY + s.h1 - 30.3) / 20.4, -1, 1)); spin.wave.forEach((o, k) => { const u = (s.time * 1.1 + k / 3) % 1; o.visible = !!s.truck && +$('#exp').value < .02; o.scale.setScalar(2.2 + u * 5); o.material.opacity = .9 * (1 - u); }); sing(s);
  for (const q of B.heat) { if (st.opt.heat) { const t = clamp(((s[q.key] ?? 70) - 65) / (q.key === 'stackR' ? 420 : 135)); tc.copy(cold).lerp(warm, clamp(t * 2)); if (t > .5) tc.copy(warm).lerp(hotC, clamp((t - .5) * 2)); q.mat.color.copy(tc); } else q.mat.color.copy(q.base); }
}
let prev = 0, hudT = 0, slow = 16, eased = false;
function tick(now) { requestAnimationFrame(tick); if (window.__hold) return; const raw = now - prev, dt = Math.min(.05, raw / 1000 || .016); if (raw < 300) slow = slow * .97 + raw * .03; if (slow > 30 && now > 6000 && !eased) { eased = true; renderer.setPixelRatio(1); size(); } prev = now; frame(dt); }
function frame(dt, draw = true) {
  if (st.playing && st.t < S.dur) { const k = stageAt(st.t), v = st.speed === 'auto' ? autoSpeed(stages[k]) : +st.speed; st.t = Math.min(S.dur, st.t + dt * v); if (stopAt !== null && st.t >= stopAt - .01) { st.t = stopAt - .02; stopAt = null; play(false); } } else if (st.playing) play(false);
  const s = sample(st.t); animate(dt, s); flow.look = spin.fire.mesh.visible ? st.view : ''; if (+$('#exp').value < .02) flow.frame(st.playing ? dt : dt * .6, s, st.opt);
  if (tween) { tween.k = Math.min(1, tween.k + dt / 1.6); const e = tween.k < .5 ? 4 * tween.k ** 3 : 1 - (-2 * tween.k + 2) ** 3 / 2; cam.position.lerpVectors(tween.c0, tween.C, e); ctl.target.lerpVectors(tween.t0, tween.T, e); if (tween.k >= 1) tween = null; }
  if (fly.on) flyStep(dt); else ctl.update(); hudT -= dt; if (hudT <= 0) { hudT = .1; hud(s); } if (picked) sel.setFromObject(parts[picked]); if (draw) { placeLabels(); renderer.render(scene, cam); }
}
function size() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.setViewOffset(w, h, 0, Math.min(60, $('.tools').offsetHeight * .45), w, h); cam.updateProjectionMatrix(); flow.setSize(renderer.domElement.height); if (S) charts(); if (st.follow && stages[cur]) { const k = started; started = false; aim(stages[cur].cam, stages[cur].tgt); started = k; } }
function boot(d) {
  try { st.folded = !!localStorage.getItem('boiler-folded'); } catch { }
  if (d && typeof d.t === 'number') { for (const k of ['t', 'price', 'gal', 'noz', 'view', 'folded', 'lock', 'speed', 'events', 'zoom']) if (d[k] !== undefined) st[k] = d[k]; Object.assign(st.o, d.o); Object.assign(st.opt, d.opt); }
  recompute(); if (!d || typeof d.t !== 'number') st.t = S.marks.run + 12; syncForm(); fold(st.folded); setView(st.view); size(); hud(sample(st.t)); size(); started = true; flow.settle(sample(st.t), 3); play(st.playing); mkLabels(); $('#load').remove(); new ResizeObserver(() => { size(); refit(); }).observe(box); document.fonts?.ready.then(() => { charts(); mkLabels(); dispWas = dialWas = ''; }); requestAnimationFrame(tick);
}
window.__sim = { setFree, fly, THREE, st, go, frame, sample, setView, explode, applyView, pick, scene, parts, cam, ctl, aim, act, renderer, stages: () => stages, get S() { return S; } };
const hot = window.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);
