import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { simulate, engineAt, pressure, gph, LOADS, GROUPS, DT, MODES, RATED, SURGE, TANK, R as CRANK } from './sim.js';
import { PROGRAM, pcAt, executionLog, WHY } from './logic.js';
import { buildGenerator, W, NORMAL, CR, CX, TANK_BOX, PATHS } from './generator.js';
import { Flows } from './effects.js';
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, US = x => Math.round(x).toLocaleString('en-US');
const st = { t: 0, cruise: 5, price: 3.2, fill: 7.5, guard: false, events: [], view: 'cut', playing: !calm, speed: '1', rate: .7, follow: true, folded: false, lock: false, labels: false, zoom: 'all', opt: { gas: true, cool: true, power: true, heat: false } };
let S, stages = [], cur = -1, started = false;

// ---------- stages ----------
const over = (x, u, d, n = 0) => { const a = W(x, u, n), b = a.clone().addScaledVector(NORMAL, d); return [[b.x, b.y, b.z], [a.x, a.y, a.z]]; };       // look straight onto the cutaway
const DEF = [
  ['Parked', () => 0, 'closed', 'The generator sits outdoors on level ground, 20 ft from the house, with the exhaust pointing away. Oil is checked, the tank is full and nothing is switched on.', 'Watch for: the handle, the wheels and the control panel on the front.', ['tank', 'panel', 'recoil', 'housing', 'wheels'], [[24, 25, 38], [3, 12, 1]]],
  ['Fuel and choke', m => m.valve, 'xray', 'Gasoline runs down from the tank by gravity and fills the carburetor bowl. Closing the choke plate cuts off most of the air, so a cold engine gets the rich mix it needs. Then the engine switch goes on.', 'Watch for: orange fuel dots, and the gold choke plate turning across the throat.', ['valve', 'carb', 'air', 'tank', 'switch'], [[-27, 27, 12], [-6, 15, -1]]],
  ['Pull start', m => m.pull, 'cut', 'The first hard pull only draws fuel in. On the second, the flywheel magnets make a spark, the mix catches, and the engine takes over from your arm.', 'Watch for: the rope coming out at the left and the piston moving.', ['recoil', 'flywheel', 'piston', 'magneto', 'plug'], over(-4.6, 3.4, 23)],
  ['Volts appear', m => m.fire, 'cut', 'There is no battery, so how does it begin? The steel rotor keeps a trace of magnetism. That makes a few volts, the regulator feeds them back into the rotor, the magnet gets stronger, and in a few seconds there are 240 V.', 'Watch for: teal dots circling through the brushes, and the red and blue poles lighting up.', ['rotor', 'stator', 'brushes', 'avr'], over(4.4, .5, 19)],
  ['Warm-up', m => m.fire + 9, 'cut', 'Intake, squeeze, burn, push out: four strokes, two turns, one push. The choke opens in two steps as the cylinder warms up. With no load the throttle is almost shut.', 'Watch for: the flash as the piston passes the top, and the valves taking turns.', ['valves', 'piston', 'rod', 'crank', 'carb'], over(-4.2, 4.8, 20)],
  ['First load', m => m.first, 'closed', 'A refrigerator needs 550 W to run but about 1,350 W to get its motor turning. The volts dip, then recover in under a second. That is why you add one appliance at a time.', 'Watch for: the display, and the dip on the volts graph.', ['stat', 'l1430', 'breaker', 'board', 'cord'], [[13, 24, 36], [8, 14, 5]]],
  ['Storm load', m => m.storm, 'cut', 'Furnace fan, lights, laptop and sump pump join in, one by one. Each one loads the rotor, the engine slows a touch, and the governor spring opens the throttle.', 'Watch for: the current swaying in the windings, brighter with every load.', ['governor', 'stator', 'rotor', 'carb', 'board'], over(4, 1.5, 29)],
  ['Half load', m => m.cruise, 'cut', 'About 3,100 W, half of its rating, which is a comfortable place to run. It burns about 0.68 gal an hour here, so a full tank lasts about 11 hours.', 'Watch for: blue cooling air turning red as it crosses the fins and the windings.', ['cylinder', 'piston', 'flywheel', 'rotor', 'stator', 'crank'], over(.4, 3, 27)],
  ['Working hard', m => m.heavy, 'xray', 'Microwave, well pump and TV on top: about 5,200 W, or 83%. The exhaust gets hotter, the muffler glows on the heat view, and there is still some room for a motor to start.', 'Watch for: exhaust going through the muffler chambers and out of the back.', ['muffler', 'head', 'shield', 'housing', 'endcover'], [[30, 26, -28], [3, 13, -4]]],
  ['Loads off', m => m.shed, 'closed', 'Everything is switched off at the appliance first, then the engine runs for a minute with no load. The fans keep blowing and even out the heat.', 'Watch for: the percentage falling to zero while the engine keeps running.', ['stat', 'board', 'l1430', 'panel'], [[13, 24, 36], [8, 14, 5]]],
  ['Shut-down', m => m.off, 'closed', 'Switch off grounds the spark. Then the fuel valve goes off, so nothing can seep into the engine. The muffler stays dangerously hot for a while, so wait before refueling.', 'Watch for: the muffler temperature under Readings, long after the engine stops.', ['switch', 'valve', 'muffler', 'tank'], [[-22, 27, 33], [-1, 14, 1]]],
].map(([title, at, view, text, watch, focus, [cam, tgt]]) => ({ title, at, view, text, watch, focus, cam, tgt }));

function recompute() {
  S = simulate({ cruise: st.cruise, fill: st.fill / TANK, guard: st.guard, events: st.events }); st.t = Math.min(st.t, S.dur);
  stages = DEF.map(d => ({ ...d, a: d.at(S.marks) })); let nx = S.dur;
  for (let i = stages.length - 1; i >= 0; i--) { const s = stages[i]; if (!(s.a >= 0) || s.a > nx) { s.a = undefined; continue; } s.b = i === stages.length - 1 ? S.dur : nx; nx = s.a; }
  buildList(); buildProgram(); cur = -1; charts(); costs();
}
const charts = () => { drawPower(); drawVolts(); };
const stageAt = t => { let k = 0; stages.forEach((s, i) => { if (s.a !== undefined && t >= s.a - 1e-6) k = i; }); return k; };
const autoSpeed = s => clamp((s.b - s.a) / 20, .25, 40);

// ---------- three ----------
const box = $('#stage'), renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
box.prepend(renderer.domElement); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.localClippingEnabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#17434c');
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .6;
const cam = new THREE.PerspectiveCamera(34, 1, 1, 400), ctl = new OrbitControls(cam, renderer.domElement); ctl.enableDamping = true; ctl.minDistance = 8; ctl.maxDistance = 300; ctl.maxPolarAngle = 1.6;
const key = new THREE.DirectionalLight('#fff3e2', 2.2); key.position.set(26, 58, 40); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -34, right: 34, top: 34, bottom: -26, near: 10, far: 150 }); key.shadow.bias = -.0006; key.shadow.normalBias = .05; scene.add(key, new THREE.HemisphereLight('#cfe6ea', '#28434a', .8));
const fill = new THREE.DirectionalLight('#9fd0dc', .8); fill.position.set(-40, 24, -20); scene.add(fill);
const fireLight = new THREE.PointLight('#ffb070', 0, 14, 1.4); fireLight.position.copy(W(CX, 7.3, .6)); scene.add(fireLight);
const floor = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 1, 90), new THREE.MeshStandardMaterial({ color: '#5d3228', roughness: .9 })); floor.position.set(3, -.5, 1); floor.receiveShadow = true; scene.add(floor);
const gen = buildGenerator(scene), { parts, spin, caps } = gen, flow = new Flows(scene);
const base = NORMAL.dot(CR), plane = new THREE.Plane(NORMAL.clone().negate(), base);
for (const l of spin.pins) { const b = (l.userData.k ? 615 : 105) / 2 * Math.PI / 180; l.position.y = .16 * Math.cos(b); l.position.z = .16 * Math.sin(b); }
const sel = new THREE.BoxHelper(parts.panel, '#ff8a45'); sel.visible = false; scene.add(sel); let picked = null;
const anchors = {}; for (const k in parts) anchors[k] = new THREE.Box3().setFromObject(parts[k]).getCenter(new THREE.Vector3());
Object.assign(anchors, { piston: W(CX, 5.9), rod: W(CX, 3), crank: W(-2, 0), valves: W(EX(), 8.6), carb: W(-7.6, 8.35), rotor: W(3.4, 1.4), stator: W(5.6, -3), brushes: W(7.9, 0, 1), flywheel: W(-7.1, -2.6), cylinder: W(CX + 2.3, 4.6), recoil: W(-9.8, 1.5), governor: W(-5.3, 2.5), housing: W(8, -3.4), wheels: new THREE.Vector3(-8.6, 7, 12), cord: PATHS.power.getPointAt(.62), leg: new THREE.Vector3(9, 2, 5), case: W(-1, -3), shroud: W(-7, 3.8), endcover: W(9.9, -1), board: new THREE.Vector3(19.5, 13.5, 10), frame: new THREE.Vector3(12, 9, 9.3), tank: new THREE.Vector3(-3, 24.4, -2), train: W(-1.7, .4, -1) });
function EX() { return -2.7; }
const PANELS = ['switch', 'stat', 'coguard', 'breaker', 'gfci', 'l1430', 'gauge'], OUTER = ['frame', 'wheels', 'leg', 'handle', 'tank', 'gauge', 'ends', 'panel', 'switch', 'stat', 'coguard', 'breaker', 'gfci', 'l1430', 'recoil', 'valve', 'air', 'muffler', 'shield', 'housing', 'endcover', 'cord', 'conduit', 'board', 'case', 'shroud', 'carb'];

function setView(v) { st.view = v; $$('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); applyView(); save(); }
function applyView() {
  const cut = st.view === 'cut', x = st.view === 'xray', ex = +$('#exp').value > .02, cp = cut ? [plane] : null, off = +$('#cut').value;
  const set = (list, clip, o) => { for (const m of list) { m.clippingPlanes = clip; m.transparent = o < 1; m.opacity = o; m.depthWrite = o === 1; m.needsUpdate = true; } };
  set(gen.shellMats, cp, x ? .1 : 1); set(gen.innerMats, cp, x ? .28 : 1); set(gen.topMats, null, x ? .09 : cut && !ex ? .035 : 1);
  for (const k of PANELS) parts[k].visible = !cut || ex; if (!st.guard) parts.coguard.visible = false; spin.fuel.material.opacity = cut && !ex ? .07 : x ? .3 : .55; caps.visible = cut && !ex && Math.abs(off) < .06; plane.constant = base + off;
  const soft = new Set([...gen.shellMats, ...gen.innerMats, ...gen.topMats]); for (const k in parts) parts[k].traverse(o => { if (o.isMesh && soft.has(o.material)) o.castShadow = !x && !(cut && gen.topMats.includes(o.material)); });
  $('#cut').parentElement.style.display = cut ? '' : 'none'; renderer.shadowMap.needsUpdate = true; if (started) mkLabels();
}
function explode(k) { for (const id in parts) parts[id].position.copy(parts[id].userData.ex).multiplyScalar(k); flow.visible(k < .02); renderer.shadowMap.needsUpdate = true; }

let tween = null;
const fit = () => clamp(1.3 / cam.aspect, 1, 2.7); let fitWas = 0; // stand further back on narrow screens
function refit() { const k = fitWas ? fit() / fitWas : 1; fitWas = fit(); if (k === 1 || st.follow) return; // size() already reframes while following
  cam.position.sub(ctl.target).multiplyScalar(k).add(ctl.target); if (tween) { tween.C.sub(tween.T).multiplyScalar(k).add(tween.T); tween.c0.sub(tween.t0).multiplyScalar(k).add(tween.t0); } }
function aim(c, t) { const asp = fit(), T = new THREE.Vector3(...t), C = new THREE.Vector3(...c).sub(T).multiplyScalar(1.62 * asp).add(T); if (!started || calm) { cam.position.copy(C); ctl.target.copy(T); } else tween = { k: 0, c0: cam.position.clone(), t0: ctl.target.clone(), C, T }; }
const setFollow = v => { st.follow = v; $('#follow').setAttribute('aria-pressed', v); };
ctl.addEventListener('start', () => { tween = null; if (st.follow) setFollow(false); });

// ---------- picking ----------
const ray = new THREE.Raycaster(), mp = new THREE.Vector2(); let down = null;
renderer.domElement.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const r = renderer.domElement.getBoundingClientRect(); mp.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(mp, cam);
  const hit = ray.intersectObjects(Object.values(parts).filter(p => p.visible), true).find(h => { const m = h.object.material; if (m.clippingPlanes?.length && plane.distanceToPoint(h.point) < 0) return false; return !(m.transparent && m.opacity < .15); }); pick(hit ? owner(hit.object) : null);
});
const owner = o => { while (o && !o.userData.id) o = o.parent; return o?.userData.id || null; };
function pick(id) { picked = id; if (id) tab('part'); sel.visible = !!id; if (id) sel.setFromObject(parts[id]); mkLabels(); const b = $('#info'); b.replaceChildren(); const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; e.textContent = x; b.append(e); return e; };
  if (!id) return mk('p', 'sub', 'Click any part of the generator to see what it is and what it is doing.'); const u = parts[id].userData; mk('h3', '', u.name); if (u.pn) mk('p', 'sub', `Part ${u.pn}`); mk('p', '', u.text); if (u.live) mk('p', 'live num', ''); }

// ---------- live state ----------
let ang = 40; const STROKES = ['intake', 'compression', 'power', 'exhaust'];
function sample(t) {
  const i = clamp(Math.floor(t / DT), 0, S.n - 1), g = k => S[k][i], r = k => Math.round(g(k)), ev = {}; for (const e of st.events) if (e.t <= t) ev[e.k] = e.v; const en = engineAt(ang);
  return { i, time: performance.now() / 1000, ang, en, stroke: STROKES[en.stroke], inO: en.inl > .05, exO: en.exl > .05, rpm: r('rpm'), hz: (g('rpm') / 60).toFixed(1), thr: g('thr'), thrPct: r('thr') === 1 && !g('fire') ? 100 : Math.round(g('thr') * 100), choke: g('choke'), valve: g('valve'), sw: g('sw'), rope: g('rope'), fire: g('fire'), volt: r('volt'), field: g('field').toFixed(1), outW: US(g('out')), out: g('out'), pct: r('pct'), a1: g('a1').toFixed(1), a2: g('a2').toFixed(1), brk: g('brk'), trip: g('heatB'), burn: g('burn'), used: g('used'), tank: g('tank'), headT: r('headT'), oilT: r('oilT'), exT: r('exT'), mufT: r('mufT'), staT: r('staT'), co: US(g('co')), coN: g('co'), smoke: g('smoke'), why: g('why'), mode: g('mode'), guard: st.guard, full: t > S.T.valve + 4, on: LOADS.map((l, k) => S.w[k][i] > 1), nOn: LOADS.filter((l, k) => S.w[k][i] > 1).length, ev };
}
const css = getComputedStyle(document.documentElement), COL = Object.fromEntries(GROUPS.map(([k]) => [k, css.getPropertyValue('--' + k).trim()]));
$('#rows').innerHTML = GROUPS.map(([k, n]) => `<div class="row" style="grid-template-columns:14px 158px minmax(0,1fr) 62px"><i style="background:${COL[k]}"></i><span>${n}</span><span class="bar"><b id="b-${k}" style="background:${COL[k]}"></b></span><em id="w-${k}"></em></div>`).join('');
$('#loads').innerHTML = LOADS.map(l => `<button class="ld" data-l="${l.id}" aria-pressed="false"><span>${l.name}</span><b></b><small>${l.start > l.run ? `${US(l.run)} W, ${US(l.start)} W to start` : `${US(l.run)} W`}</small><small>${l.leg === 2 ? '240 V' : 'leg ' + (l.leg + 1)}</small></button>`).join('');
$('#loads').onclick = e => { const b = e.target.closest('button'); if (!b) return; const s = sample(st.t), k = LOADS.findIndex(l => l.id === b.dataset.l); act(b.dataset.l, isOn(k, s) ? 0 : 1); };
const isOn = (k, s) => { if (s.on[k]) return true; const id = LOADS[k].id, e = [...S.T.loads.map(([t, k2, v]) => ({ t, k: k2, v, s: 1 })), ...st.events].filter(e => e.k === id && e.t <= st.t).sort((a, b) => a.t - b.t).pop(); return !!(e && e.v && st.events.some(q => q.k === id && q.t <= st.t)); };
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function hud(s) {
  $('#wnow').textContent = s.outW + ' W'; $('#anow').textContent = `${s.pct}% load, ${s.volt} V, ${s.hz} Hz`;
  for (const [k] of GROUPS) { const w = S.g[k][s.i]; $('#w-' + k).textContent = US(w) + ' W'; $('#b-' + k).style.width = clamp(w / 3000) * 100 + '%'; }
  [['l1', s.a1], ['l2', s.a2]].forEach(([k, a]) => { const e = $('#' + k); e.style.width = clamp(a / 36) * 100 + '%'; e.className = a > 30 ? 'hi' : ''; $('#' + k + 't').textContent = `${a} of 30 A`; });
  [...$('#loads').children].forEach((b, k) => { const on = isOn(k, s); b.setAttribute('aria-pressed', on); b.children[1].textContent = on ? s.on[k] ? 'On' : 'No power' : 'Off'; });
  const left = s.burn > .05 ? s.tank / s.burn : 0, rows = [['Session time', fmt(st.t)], ['Engine', s.why ? WHY[s.why] : MODES[s.mode]], ['Speed', s.rpm + ' rpm'], ['Frequency', s.hz + ' Hz'], ['Voltage', `${s.volt} / ${Math.round(s.volt / 2)} V`], ['Throttle', s.thrPct + '%'], ['Rotor current', s.field + ' A'], ['Fuel burn', s.burn.toFixed(2) + ' gal/h'], ['Tank', s.tank.toFixed(2) + ' gal'], ['Hours left at this load', left ? left.toFixed(1) + ' h' : 'engine off'], ['Cylinder head', s.headT + ' °F'], ['Oil', s.oilT + ' °F'], ['Exhaust gas', s.exT + ' °F'], ['Muffler skin', s.mufT + ' °F'], ['Windings', s.staT + ' °F'], ['CO around it', s.co + ' ppm']];
  const g = $('#gauges'); if (g.children.length !== rows.length * 2) g.innerHTML = rows.map(() => '<span></span><b></b>').join(''); rows.forEach((r, i) => { g.children[i * 2].textContent = r[0]; g.children[i * 2 + 1].textContent = r[1]; });
  if (picked) { const l = $('#info .live'); if (l) l.textContent = parts[picked].userData.live(s); }
  const k = stageAt(st.t); if (k !== cur) enter(k); stages.forEach((q, i) => { const b = $('#list').children[i]; if (b) b.lastChild.style.width = q.a === undefined ? 0 : clamp((st.t - q.a) / Math.max(.1, q.b - q.a)) * 100 + '%'; });
  program(s); faults(s); screens(s); drawWave(s); heads.forEach(h => h());
}
function buildList() { $('#list').innerHTML = stages.map((s, i) => `<button data-i="${i}" ${s.a === undefined ? 'disabled' : ''}>${s.title}<i></i></button>`).join(''); }
$('#list').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
function enter(k) { const same = k === cur; cur = k; const s = stages[k]; $('#snum').textContent = `Stage ${k + 1} of ${stages.length}`; $('#stitle').textContent = s.title; $('#stext').textContent = s.text; $('#swatch').textContent = s.watch; [...$('#list').children].forEach((b, i) => { i === k ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
  const b = $('#list').children[k], L = $('#list'); if (b) L.scrollLeft = b.offsetLeft - L.offsetLeft - L.clientWidth / 2 + b.offsetWidth / 2; if (st.follow && !same) { if (!st.lock && +$('#exp').value < .02) setView(s.view); aim(s.cam, s.tgt); } mkLabels(); if (st.zoom === 'stage') charts(); }
let stopAt = null, shown = false;
function go(k) { k = clamp(k, 0, stages.length - 1); const s = stages[k]; if (!s || s.a === undefined) return; st.t = s.a; stopAt = k < stages.length - 1 ? s.b : null; if (st.speed === '1' && !shown) { st.speed = 'auto'; $('#speed').value = 'auto'; } shown = true; setFollow(true); cur = -1; flow.settle(sample(st.t), 1.5); play(true); save(); }
function play(on) { st.playing = on; $('#play').textContent = $('#mini').textContent = on ? 'Pause' : 'Play'; }
$('#play').onclick = () => { if (!st.playing && st.t >= S.dur - .5) return go(0); if (!st.playing) stopAt = null; play(!st.playing); };
const step = d => { let k = stageAt(st.t); do k += d; while (stages[k] && stages[k].a === undefined); if (stages[k]) go(k); else if (d > 0) go(0); };
$('#next').onclick = () => step(1); $('#prev').onclick = () => step(-1);
// "Hide menus" leaves only the machine on screen
const isClean = () => document.body.classList.contains('clean'); function clean(v) { document.body.classList.toggle('clean', v); $('#hide').textContent = v ? 'Show menus' : 'Hide menus'; if (!v) mkLabels(); }
$('#hide').onclick = () => clean(!isClean()); $('#mini').onclick = () => $('#play').click();
addEventListener('keydown', e => { if (!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'h' || e.key === 'H' || e.key === 'Escape' && isClean())) return clean(!isClean()); if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) return; if (e.key === ' ') { e.preventDefault(); $('#play').click(); } if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });

// ---------- drawn screens ----------
let lcdWas = '', brdWas = '';
function screens(s) {
  const on = s.volt > 60, msg = !on ? ['', ''] : s.pct > 100 ? ['OVERLOAD', 'REMOVE LOAD'] : [`TOTAL PWR ${s.pct}%`, `${(st.t / 3600).toFixed(1)} HRS`], blink = s.pct >= 90 && s.pct <= 100 && Math.sin(s.time * 8) < 0, a = msg.join() + blink;
  if (a !== lcdWas) { lcdWas = a; const { k, c } = spin.lcd.userData; k.fillStyle = on ? '#9fd44a' : '#4b5a3c'; k.fillRect(0, 0, c.width, c.height); k.fillStyle = '#16210b'; k.textBaseline = 'middle'; k.textAlign = 'left'; k.font = '700 48px "Barlow Condensed","Arial Narrow",Arial'; if (!blink) k.fillText(msg[0], 18, 42, 350); k.fillText(msg[1], 18, 104, 350); spin.lcd.needsUpdate = true; }
  const b = s.on.join() + s.volt + s.brk; if (b !== brdWas) { brdWas = b; const { k, c } = spin.board.userData; k.fillStyle = '#22383e'; k.fillRect(0, 0, c.width, c.height); k.textBaseline = 'middle'; k.textAlign = 'left'; k.font = '600 40px "Barlow Condensed",Arial'; k.fillStyle = '#f3efe6'; k.fillText(s.volt > 100 ? 'House: on generator' : 'House: no power', 20, 34); k.font = '500 32px Barlow,Arial'; LOADS.forEach((l, i) => { const y = 86 + i * 45; k.fillStyle = s.on[i] ? COL[l.grp] : '#3b5359'; k.beginPath(); k.arc(36, y, 14, 0, 7); k.fill(); k.fillStyle = s.on[i] ? '#fff' : '#8fa8aa'; k.fillText(l.name.split(',')[0], 66, y); }); spin.board.needsUpdate = true; }
}

// ---------- steps and log ----------
let LOG = [], codeEls = {}, pcWas = null, logWas = -2;
function buildProgram() {
  LOG = executionLog(S, st.events); pcWas = null; logWas = -2; codeEls = {}; const c = $('#code'), l = $('#log'); c.replaceChildren(); l.replaceChildren();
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
  const closed = st.view === 'closed' && +$('#exp').value < .02, pool = st.labels ? Object.keys(parts) : [...new Set([...(stages[cur]?.focus || []), ...(picked ? [picked] : [])])], ids = pool.filter(k => parts[k].visible && (!closed || OUTER.includes(k)) && !(st.view === 'cut' && +$('#exp').value < .02 && ['tank', 'panel', 'ends', 'cover'].includes(k))); const w = $('#labs'); w.replaceChildren(); $('#lines').innerHTML = ids.map(() => '<line/><circle r="3.5"/>').join('');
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
  const sp = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200].find(q => (r[1] - r[0]) / q < w / 75) || 1800; c.textAlign = 'center'; for (let q = Math.ceil(r[0] / sp) * sp; q < r[1]; q += sp) { const x = X(q); if (x > L + 8 && x < w - 24) c.fillText(fmt(q), x, H - 9); }
  let lx = -99; stages.forEach(s => { if (s.a === undefined || s.a >= r[1] || s.a < r[0]) return; const x = X(s.a); c.strokeStyle = '#45707a'; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(x, T - 4); c.lineTo(x, H - B); c.stroke(); c.setLineDash([]); const tw = c.measureText(s.title).width, nxt = stages.find(q => q.a > s.a), room = (nxt ? X(nxt.a) : w) - x; if (x > lx && room > tw + 4) { c.fillStyle = '#b3c5c5'; c.textAlign = 'left'; c.fillText(s.title, x + 3, 9); lx = x + tw + 6; } }); return { c, X, Y, L, w, H, Rr }; }
const peak = (a, t0, t1) => { let m = 0; for (let i = clamp(Math.floor(t0 / DT), 0, S.n - 1), j = clamp(Math.ceil(t1 / DT), i + 1, S.n); i < j; i++) if (a[i] > m) m = a[i]; return m; };
function drawPower() { if (!S) return; const r = range(), top = Math.max(9000, peak(S.out, r[0], r[1]) * 1.05), { c, Y, L, w, Rr } = axes('pc', $('#pc'), r, 0, top, [0, 2000, 4000, 6250, 8500], ' W'), n = Math.floor(w - L - Rr), b0 = new Float32Array(n + 1), d = (r[1] - r[0]) / n;
  for (const [k] of GROUPS) { const b1 = new Float32Array(n + 1); for (let i = 0; i <= n; i++) b1[i] = b0[i] + peak(S.g[k], r[0] + i * d, r[0] + (i + 1) * d); c.beginPath(); for (let i = 0; i <= n; i++) c.lineTo(L + i, Y(b1[i])); for (let i = n; i >= 0; i--) c.lineTo(L + i, Y(b0[i])); c.closePath(); c.fillStyle = COL[k]; c.fill(); b0.set(b1); }
  for (const [v, t] of [[RATED, 'Running limit'], [SURGE, 'Starting limit']]) { c.strokeStyle = v === RATED ? '#ff8a45' : '#f3efe6'; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w - Rr, Y(v)); c.stroke(); c.setLineDash([]); c.textAlign = 'right'; c.fillStyle = '#f3efe6'; c.fillText(t, w - Rr - 2, Y(v) + 9); } }
function drawVolts() { if (!S) return; const r = range(), i0 = Math.floor(r[0] / DT), i1 = Math.min(S.n, Math.ceil(r[1] / DT)); let lo = 100; for (let i = i0; i < i1; i++) lo = Math.min(lo, S.volt[i] / 2.4, S.rpm[i] / 36); lo = Math.max(0, Math.floor((lo - 1) / 5) * 5); const sp = lo > 75 ? 5 : lo > 50 ? 10 : 20, tk = []; for (let v = Math.ceil(lo / sp) * sp; v <= 105; v += sp) tk.push(v);
  const { c, Y, L, w, Rr } = axes('vc', $('#vc'), r, lo, 108, tk, '%'), n = Math.floor(w - L - Rr); for (const [k, q, col] of [['rpm', 36, '#3987e5'], ['volt', 2.4, '#ff8a45']]) { c.beginPath(); for (let i = 0; i <= n; i++) { const a = clamp(Math.floor((r[0] + i / n * (r[1] - r[0])) / DT), 0, S.n - 1), b = clamp(Math.floor((r[0] + (i + 1) / n * (r[1] - r[0])) / DT), a + 1, S.n); let m = Infinity; for (let j = a; j < b; j++) m = Math.min(m, S[k][j]); c.lineTo(L + i, Y(m / q)); } c.strokeStyle = col; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); } }
let seen = true; new IntersectionObserver(e => seen = e[0].isIntersecting).observe($('#wc'));
function drawWave(s) { if (!seen) return; const { c, w, H } = prep($('#wc')), L = 84, X = a => L + a / 720 * (w - L - 10), mid = 226, x = clamp(s.pct / 100, 0, 1.2); c.textBaseline = 'middle';
  STROKES.forEach((q, i) => { c.fillStyle = i === s.en.stroke && s.rpm > 0 ? '#28565f' : i % 2 ? '#12363e' : '#0f2f36'; c.fillRect(X(i * 180), 0, X(180) - X(0), H); c.fillStyle = '#f3efe6'; c.textAlign = 'center'; c.font = '600 16px "Barlow Condensed",sans-serif'; c.fillText(['Intake', 'Compression', 'Power', 'Exhaust'][i], X(i * 180 + 90), 13); }); c.font = '500 13px Barlow,sans-serif'; c.textAlign = 'left'; c.fillStyle = '#b3c5c5'; c.fillText('Pressure', 6, 90); c.fillText('in cylinder', 6, 106); c.fillText('Leg 1', 6, mid - 26); c.fillText('Leg 2', 6, mid + 26);
  const P = a => 142 - pressure(a, s.fire ? .25 + .75 * x : 0) * (s.fire ? 1 : .6) * 2.35; c.beginPath(); c.moveTo(X(0), 142); for (let a = 0; a <= 720; a += 3) c.lineTo(X(a), P(a)); c.lineTo(X(720), 142); c.closePath(); c.fillStyle = 'rgba(224,100,44,.35)'; c.fill(); c.beginPath(); for (let a = 0; a <= 720; a += 3) c.lineTo(X(a), P(a)); c.strokeStyle = '#ff8a45'; c.lineWidth = 2; c.stroke();
  c.strokeStyle = '#45707a'; c.lineWidth = 1; c.beginPath(); c.moveTo(L, mid); c.lineTo(w - 10, mid); c.stroke(); const A = 58 * s.volt / 240; for (const [k, col] of [[1, '#ffc233'], [-1, '#e0642c']]) { c.beginPath(); for (let a = 0; a <= 720; a += 3) c.lineTo(X(a), mid - k * A * Math.sin(a * Math.PI / 180)); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); }
  c.strokeStyle = '#f3efe6'; c.beginPath(); c.moveTo(X(s.en.a), 24); c.lineTo(X(s.en.a), H - 6); c.stroke(); }
function wire(id, tipFn) { const cv = $('#' + id), wrap = cv.parentElement, tip = wrap.querySelector('.tip'), ph = document.createElement('div'); ph.style.cssText = 'position:absolute;width:2px;background:#f3efe6;pointer-events:none;top:0;left:0'; wrap.append(ph);
  heads.push(() => { const g = geo[id]; if (!g) return; ph.style.display = st.t >= g.r[0] && st.t <= g.r[1] ? '' : 'none'; ph.style.transform = `translateX(${cv.offsetLeft + g.X(st.t)}px)`; ph.style.top = cv.offsetTop + g.T - 6 + 'px'; ph.style.height = g.H - g.T - g.B + 6 + 'px'; });
  const at = e => { const g = geo[id], b = cv.getBoundingClientRect(); return clamp(g.r[0] + (e.clientX - b.left - g.L) / (g.w - g.L - g.Rr) * (g.r[1] - g.r[0]), 0, S.dur); };
  let drag = false; cv.addEventListener('pointermove', e => { const t = at(e); if (drag) seek(t); tip.style.display = 'block'; tip.textContent = `${fmt(t)}  ${stages[stageAt(t)].title}\n` + tipFn(clamp(Math.floor(t / DT), 0, S.n - 1)); const x = e.clientX - wrap.getBoundingClientRect().left; tip.style.left = clamp(x + 14 + tip.offsetWidth > wrap.clientWidth ? x - tip.offsetWidth - 14 : x + 14, 0, wrap.clientWidth) + 'px'; tip.style.top = cv.offsetTop + 8 + 'px'; });
  cv.addEventListener('pointerleave', () => tip.style.display = 'none'); cv.addEventListener('pointerdown', e => { drag = true; cv.setPointerCapture(e.pointerId); seek(at(e)); }); cv.addEventListener('pointerup', () => drag = false); cv.addEventListener('pointercancel', () => drag = false); }
function seek(t) { st.t = t; stopAt = null; shown = true; }
wire('pc', i => `Total: ${US(S.out[i])} W\n` + GROUPS.filter(([k]) => S.g[k][i] > 1).map(([k, n]) => `${n}: ${US(S.g[k][i])} W`).join('\n'));
wire('vc', i => `${Math.round(S.volt[i])} V\n${Math.round(S.rpm[i])} rpm, ${(S.rpm[i] / 60).toFixed(1)} Hz`);
function costs() {
  $('#et').innerHTML = [0, .25, .5, .75, 1].map(x => { const g = gph(x), k = x * RATED / 1000; return `<tr><td>${x ? `${x * 100}%, ${US(x * RATED)} W` : 'Nothing on'}</td><td>${g.toFixed(2)}</td><td>${(TANK / g).toFixed(1)}</td><td>$${(g * st.price).toFixed(2)}</td><td>${k ? '$' + (g * st.price / k).toFixed(2) : ''}</td></tr>`; }).join('');
  const n = S.n - 1; $('#eday').textContent = `This session used ${S.used[n].toFixed(2)} gal, about $${(S.used[n] * st.price).toFixed(2)}, for ${S.cum[n].toFixed(2)} kWh. Running at half load around the clock takes about ${(gph(.5) * 24).toFixed(0)} gal a day, or $${US(gph(.5) * 24 * st.price)}. Only the half-load line is from the maker; the others are estimates.`;
}

// ---------- controls ----------
function fold(v) { st.folded = v; $('.app').classList.toggle('folded', v); const b = $('#fold'); b.setAttribute('aria-expanded', !v); b.setAttribute('aria-label', v ? 'Open the side menu' : 'Collapse the side menu'); pcWas = null; logWas = -2; try { localStorage.setItem('gen-folded', v ? '1' : ''); } catch { } }
$('#fold').onclick = () => { fold(!st.folded); save(); };
const save = () => window.claude?.hot?.snapshot?.(() => ({ t: st.t, cruise: st.cruise, price: st.price, fill: st.fill, guard: st.guard, view: st.view, folded: st.folded, lock: st.lock, speed: st.speed, rate: st.rate, opt: st.opt, events: st.events, zoom: st.zoom }));
$$('#views button').forEach(b => b.onclick = () => { st.lock = true; setView(b.dataset.v); }); $('#cut').oninput = () => applyView(); let wasEx = false; $('#exp').oninput = e => { const x = +e.target.value > .02; if (x !== wasEx) { wasEx = x; x ? aim([42, 38, 58], [1, 14, 1]) : aim(stages[cur].cam, stages[cur].tgt); } explode(+e.target.value); applyView(); };
$('#rate').oninput = e => { st.rate = +e.target.value; save(); };
$('#labels').onclick = e => { st.labels = !st.labels; e.target.setAttribute('aria-pressed', st.labels); mkLabels(); }; $('#follow').onclick = () => { setFollow(!st.follow); if (st.follow) { st.lock = false; setView(stages[cur].view); aim(stages[cur].cam, stages[cur].tgt); } };
$('#speed').onchange = e => { st.speed = e.target.value; shown = true; save(); };
const syncZoom = () => $$('#zoom button').forEach(b => b.setAttribute('aria-pressed', b.dataset.z === st.zoom)); $$('#zoom button').forEach(b => b.onclick = () => { st.zoom = b.dataset.z; syncZoom(); charts(); save(); });
$$('#flows button').forEach(b => b.onclick = () => { st.opt[b.dataset.o] = !st.opt[b.dataset.o]; b.setAttribute('aria-pressed', st.opt[b.dataset.o]); save(); });
const num = (el, set) => el.addEventListener('change', () => { const v = +el.value; if (el.value !== '' && Number.isFinite(v)) { const c = clamp(v, +el.min, +el.max); el.value = c; set(c); save(); } });
$('#model').onchange = e => { st.guard = e.target.value === '1'; recompute(); applyView(); save(); }; num($('#run'), v => { st.cruise = v; recompute(); }); num($('#fill'), v => { st.fill = v; recompute(); }); num($('#price'), v => { st.price = v; costs(); });
// Anything you do happens now: later actions are dropped and the rest of the session is worked out again.
function act(k, v, more) { st.events = st.events.filter(e => e.t <= st.t); st.events.push({ t: st.t, k, v }, ...(more || []).map(m => ({ t: st.t + m[0], k: m[1], v: 1 }))); stopAt = null; const c = cur; recompute(); cur = c; mkLabels(); play(true); hud(sample(st.t)); save(); }
const FM = { oil: ['Low oil: the float switch grounds the spark and the engine stops itself before the bearings are ruined. Loads go dead with it.', 'Fill the oil', 'Drain the oil'], empty: ['Out of gas: the engine lives on the carburetor bowl for a few seconds, then dies under load. The manual says never to stop with devices on, which is why you refuel before this.', 'Fill the tank', 'Run out of gas'], choke: ['Choke left on: a warm engine drowns in fuel. It smokes, loses power, and with a big load the speed and volts sag together.', 'Open the choke', 'Leave the choke on'], garage: ['', 'Move it back outside', 'Run it in a closed garage'] };
function faults(s) {
  const out = []; $$('[data-f]').forEach(b => { const k = b.dataset.f; if (k === 'reset') { b.disabled = !s.brk; return; } if (k === 'over') { b.disabled = !s.fire || !!s.brk; return; } const on = !!s.ev[k]; b.setAttribute('aria-pressed', on); b.textContent = FM[k][on ? 1 : 2]; b.disabled = on && k !== 'garage' && k !== 'choke'; if (on && k !== 'garage') out.push(FM[k][0]); });
  if (s.brk) out.push('The breaker has tripped. Every outlet is dead while the engine runs on. Switch some loads off, then reset it.'); else if (s.pct > 100) out.push(`Overloaded at ${s.pct}%: the breaker strip is heating up (${Math.round(clamp(s.trip) * 100)}% of the way to tripping).`);
  if (s.ev.garage) out.push(s.why === 1 ? 'CO Guard shut the engine down, but the garage is still full of carbon monoxide. Do not go in: get everyone out into fresh air and call 911.' : `Carbon monoxide is at ${s.co} ppm and rising${s.guard ? '' : ', and this version has nothing to stop it'}. ${s.coN > 800 ? 'At this level it can kill within two to three hours, and sooner as it climbs.' : s.coN > 200 ? 'Headache and dizziness start around here, then confusion.' : 'You would not smell anything.'}`);
  const m = out.join(' '), f = $('#fmsg'); if (f.textContent !== m) f.textContent = m;
}
$$('[data-f]').forEach(b => b.onclick = () => { const k = b.dataset.f, s = sample(st.t); if (k === 'over') return act('heatA', 1, [[2, 'heatB'], [4, 'ac'], [6, 'fridge']]); if (k === 'reset') return act('reset', 1); act(k, s.ev[k] ? 0 : 1); });
$('#fix').onclick = () => { st.events = []; recompute(); applyView(); hud(sample(st.t)); save(); };
function syncForm() { $('#model').value = st.guard ? '1' : '0'; $('#run').value = st.cruise; $('#fill').value = st.fill; $('#price').value = st.price.toFixed(2); $('#speed').value = st.speed; $('#rate').value = st.rate; $$('#flows button').forEach(b => b.setAttribute('aria-pressed', st.opt[b.dataset.o])); syncZoom(); }

// ---------- frame ----------
const cold = new THREE.Color('#3f86c9'), warm = new THREE.Color('#e9c04a'), hotC = new THREE.Color('#e2401f'), tc = new THREE.Color(), GAS = ['#6fbdf5', '#b48be0', '#ff9a3c', '#8d8a86'].map(c => new THREE.Color(c)); const Y = new THREE.Vector3(0, 1, 0), ropeA = W(-9.45, 1.4, .6), v1 = new THREE.Vector3(); let shRope = -1;
function animate(dt, s) {
  const vis = s.rpm > 5 ? Math.max(s.rpm / 3600, .3) * st.rate : 0; ang = (ang + dt * vis * 360) % 720; const a = ang * Math.PI / 180, en = engineAt(ang), hit = clamp(1 - ((ang - 356 + 720) % 720) / 70) * s.fire, x = clamp(s.pct / 100, 0, 1.2);
  for (const o of [spin.crank, spin.fly, spin.rotor, spin.fan, spin.rings]) o.rotation.x = a; if (s.rope > .02) spin.pulley.rotation.x = s.rope * 9;
  spin.rod.position.y = CRANK * Math.cos(a); spin.rod.position.z = CRANK * Math.sin(a); spin.rod.rotation.x = Math.atan2(-CRANK * Math.sin(a), en.pin - CRANK * Math.cos(a)); spin.piston.position.y = en.pin;
  spin.cam.rotation.x = -a / 2; [en.inl, en.exl].forEach((l, i) => { spin.valves[i].v.position.y = -.32 * l; spin.valves[i].coil.scale.y = 1; spin.push[i].p.position.y = .3 * l; spin.push[i].r.rotation.x = -.24 * l; });
  const crown = en.pin + 1.2, h = Math.max(.05, 7.75 - crown); spin.gas.scale.y = h; spin.gas.position.y = crown + h / 2; const gm = spin.gasM; if (s.rpm > 5) { gm.color.copy(GAS[en.stroke]); if (en.stroke === 2) gm.color.lerp(tc.set('#fff0c0'), hit); gm.opacity = .22 + .55 * hit + (en.stroke === 1 ? .18 : 0); } else { gm.color.copy(GAS[0]); gm.opacity = .12; }
  fireLight.intensity = +$('#exp').value > .02 ? 0 : hit * (120 + 260 * x); spin.spark.visible = !!(s.sw && s.rpm > 50 && (en.spark || (ang > 696 && ang < 712)));
  spin.choke.rotation.y = (1 - s.choke) * 1.5; spin.chokeL.rotation.z = -s.choke * 1.1; const th = (1 - clamp(s.thr)) * 1.25 * (s.rpm > 5 ? 1 : 0); spin.thr.rotation.y = 1.45 - th; spin.thrL.rotation.z = .55 - th * .8; spin.gov.rotation.x = a * 1.6; for (const w of spin.wts) w.rotation.z = clamp(s.rpm / 3700) * 1.25;
  const g = spin.grip.position.copy(spin.gripHome).addScaledVector(spin.gripDir, s.rope * 13); v1.copy(g).sub(ropeA); spin.rope.position.copy(ropeA).addScaledVector(v1, .5); spin.rope.scale.y = v1.length(); spin.rope.quaternion.setFromUnitVectors(Y, v1.normalize());
  const lv = clamp(s.tank / TANK) * (TANK_BOX[3] - TANK_BOX[2] - .8); spin.fuel.visible = lv > .02; spin.fuel.scale.y = Math.max(.01, lv); spin.fuel.position.y = TANK_BOX[2] + .35 + lv / 2; spin.needle.rotation.y = 1.1 - 2.2 * s.tank / TANK; spin.tap.rotation.z = s.valve ? 0 : 1.57;
  const ol = s.ev.oil ? .25 : 1; spin.oil.scale.y += (ol - spin.oil.scale.y) * Math.min(1, dt * 3); spin.oil.position.y = 7.47 + .64 * spin.oil.scale.y; spin.float.position.y = 7.55 + 1.2 * spin.oil.scale.y;
  spin.sw.rotation.x = s.sw ? -.22 : .22; spin.brk.rotation.x = s.brk ? .5 : -.4; spin.coled.material.emissiveIntensity = s.why === 1 && Math.sin(s.time * 7) > 0 ? 5 : 0; spin.avrled.material.emissiveIntensity = s.volt > 60 ? 4 : 0;
  const wave = Math.abs(Math.sin(a)); [s.a1, s.a2].forEach((q, i) => spin.wind[i].emissiveIntensity = q / 30 * (.25 + .75 * wave) * .8); spin.wind[2].emissiveIntensity = clamp(s.field / 2.4) * (.3 + .5 * wave); for (const p of spin.poles) p.m.emissiveIntensity = clamp(s.field / 2.2) * .9; spin.coilM.emissiveIntensity = clamp(s.field / 2.4) * .28;
  for (const q of gen.heat) { if (st.opt.heat) { const t = clamp((s[q.key] - 50) / 850); tc.copy(cold).lerp(warm, clamp(t * 2.6)); if (t > .38) tc.copy(warm).lerp(hotC, clamp((t - .38) / .5)); q.mat.color.copy(tc); } else q.mat.color.copy(q.base); }
  const jig = s.fire && !calm && st.rate > 0 ? Math.sin(s.time * 60) * .012 : 0; scene.position.y = jig; const rk = Math.round(s.rope * 12); if (rk !== shRope) { shRope = rk; renderer.shadowMap.needsUpdate = true; }
}
let prev = 0, hudT = 0, slow = 16, eased = false;
function tick(now) { requestAnimationFrame(tick); if (window.__hold) return; const raw = now - prev, dt = Math.min(.05, raw / 1000 || .016); if (raw < 300) slow = slow * .97 + raw * .03; if (slow > 30 && now > 6000 && !eased) { eased = true; renderer.setPixelRatio(1); size(); } prev = now; frame(dt); }
function frame(dt, draw = true) {
  if (st.playing && st.t < S.dur) { const k = stageAt(st.t), v = st.speed === 'auto' ? autoSpeed(stages[k]) : +st.speed; st.t = Math.min(S.dur, st.t + dt * v); if (stopAt !== null && st.t >= stopAt - .01) { st.t = stopAt - .02; stopAt = null; play(false); } } else if (st.playing) play(false);
  const s = sample(st.t); animate(dt, s); if (+$('#exp').value < .02) flow.frame(dt, s, st.opt);
  if (tween) { tween.k = Math.min(1, tween.k + dt / 1.6); const e = tween.k < .5 ? 4 * tween.k ** 3 : 1 - (-2 * tween.k + 2) ** 3 / 2; cam.position.lerpVectors(tween.c0, tween.C, e); ctl.target.lerpVectors(tween.t0, tween.T, e); if (tween.k >= 1) tween = null; }
  ctl.update(); hudT -= dt; if (hudT <= 0) { hudT = .1; hud(s); } if (picked) sel.setFromObject(parts[picked]); if (draw) { placeLabels(); renderer.render(scene, cam); }
}
function size() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.setViewOffset(w, h, 0, Math.min(60, $('.tools').offsetHeight * .45), w, h); cam.updateProjectionMatrix(); flow.setSize(renderer.domElement.height); if (S) charts(); if (st.follow && stages[cur]) { const k = started; started = false; aim(stages[cur].cam, stages[cur].tgt); started = k; } }
function boot(d) {
  try { st.folded = !!localStorage.getItem('gen-folded'); } catch { }
  if (d && typeof d.t === 'number') { for (const k of ['t', 'cruise', 'price', 'fill', 'guard', 'view', 'folded', 'lock', 'speed', 'rate', 'events', 'zoom']) if (d[k] !== undefined) st[k] = d[k]; Object.assign(st.opt, d.opt); }
  recompute(); if (!d || typeof d.t !== 'number') st.t = S.T.cruise + 40; syncForm(); fold(st.folded); setView(st.view); size(); hud(sample(st.t)); size(); started = true; flow.settle(sample(st.t), 3); play(st.playing); mkLabels(); $('#load').remove(); new ResizeObserver(() => { size(); refit(); }).observe(box); document.fonts?.ready.then(() => { charts(); mkLabels(); lcdWas = brdWas = ''; }); requestAnimationFrame(tick);
}
window.__gen = { THREE, st, go, frame, sample, setView, explode, applyView, pick, scene, parts, cam, ctl, aim, act, renderer, get S() { return S; } };
const hot = window.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);
