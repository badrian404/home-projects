import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { simulate, power, defaultWatts, DT, MODES, VOLTS } from './sim.js';
import { PROGRAM, lineText, pcAt, executionLog } from './controller.js';
import { buildStove, CAP } from './stove.js';
import { Pellets, Flow } from './effects.js';
const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const st = { t: 0, level: 'high', runMin: 35, price: 18, watts: defaultWatts(), events: [], view: 'cut', playing: !calm, speed: '1', follow: true, labels: false, zoom: 'all', opt: { exhaust: true, room: true, intake: true, slice: false, heat: false } };
let S, P, stages = [], cur = -1, started = false;

// ---------- stages ----------
const DEF = [
  ['Standby', m => 0, 'The hopper is full and the room is warm enough. Nothing is turning and only the control box draws a few watts.', 'Watch for: the call light on the junction box.', ['hopper', 'control', 'junction', 'power'], [36, 30, 40], [0, 17, 0]],
  ['Call for heat', m => m.call, 'The thermostat closes. The exhaust blower starts and pulls the firebox into a slight vacuum. The vacuum switch feels that suction and lets the feed circuit go live. The igniter starts heating at the same moment.', 'Watch for: pale blue air being drawn in from behind and under the stove.', ['exhaust', 'vacsw', 'intake', 'igniter'], [40, 20, 14], [2, 11, -3]],
  ['First feed', m => m.feed, 'The feed motor turns the spring auger for about a minute. Pellets climb the tube, slide down the drop chute and pile up in the fire pot. Then the feed stops and waits for a flame.', 'Watch for: pellets bouncing into the pot, and the igniter turning red.', ['auger', 'feedmotor', 'chute', 'firepot'], [22, 26, 22], [1, 17, -2]],
  ['Ignition', m => m.call + 72, 'Air pulled across the red-hot igniter roasts the bottom pellets. They smoulder and smoke first, then burst into flame. This is the only thick smoke in a healthy cycle, and the power peak.', 'Watch for: smoke rising, going over the baffles and out of the vent cap.', ['igniter', 'baffles', 'tc', 'exhaust'], [40, 34, 38], [2, 28, -8]],
  ['Fire proven', m => m.proven, 'The thermocouple passes 200 °F, so the control box knows there is fire and feeding resumes, always on High at first. At 600 °F the igniter is no longer needed and the power drops sharply.', 'Watch for: the igniter fading, and the drop on the power graph.', ['tc', 'firepot', 'control', 'chute'], [20, 23, 22], [0, 16, 2]],
  ['Room blower', m => m.conv, 'Snap disc 1 closes when the plenum reaches 110 °F. The room blower pushes room air up the back of the hot firebox wall and out through the front slots. Room air and smoke never mix.', 'Watch for: blue air turning red as it climbs behind the firebox.', ['convection', 'disc1', 'plenum', 'firebox'], [35, 24, 30], [0, 15, 0]],
  ['Steady heat', m => m.conv === undefined ? undefined : m.conv + 240, 'The stove settles at the burn rate you chose. The feed motor clicks on and off to meter pellets, and both blowers run. Flames stand about 4 to 8 inches above the pot on High.', 'Watch for: the feed motor switching in short bursts.', ['auger', 'baffles', 'convection', 'exhaust'], [33, 25, 33], [0, 17, -1]],
  ['Burning out', m => m.satisfied, 'The room is warm, so the thermostat opens and the feed stops for good. The last pellets burn away while both blowers keep running to clear the smoke and recover the heat.', 'Watch for: the pile shrinking and the flame dropping.', ['firepot', 'junction', 'tc', 'exhaust'], [21, 24, 22], [0, 16, 1]],
  ['Cooling down', m => m.out ?? m.lock, 'The fire is out. The exhaust blower runs on for about 18 more minutes. The room blower stops once the plenum has cooled, then everything shuts off.', 'Watch for: the power falling step by step to almost nothing.', ['convection', 'exhaust', 'disc1', 'control'], [38, 22, 26], [0, 14, -3]],
  ['Clean pot', m => m.off, 'With the stove cold and off, pull the rod. The pot floor slides open and ash drops into the drawer. Push it fully home afterwards, or the next fire will not light properly.', 'Watch for: the rod sliding out on the right.', ['rod', 'potfloor', 'ashpan', 'firepot'], [22, 16, 26], [1, 10, 5]],
].map(([title, at, text, watch, focus, cam, tgt]) => ({ title, at, text, watch, focus, cam, tgt }));

function recompute() {
  S = simulate({ level: st.level, runMin: st.runMin, events: st.events }); P = power(S, st.watts); st.t = Math.min(st.t, S.dur);
  stages = DEF.map(d => ({ ...d, a: d.at(S.marks) })); let nx = S.dur;
  for (let i = stages.length - 1; i >= 0; i--) { const s = stages[i]; if (s.a === undefined || s.a > nx) { s.a = undefined; continue; } s.b = i === stages.length - 1 ? S.dur : nx; nx = s.a; }
  drawPower(); drawTemps(); energy(); buildList(); buildProgram(); cur = -1;
}
const stageAt = t => { let k = 0; stages.forEach((s, i) => { if (s.a !== undefined && t >= s.a - 1e-6) k = i; }); return k; };
const autoSpeed = s => Math.max(1, Math.min(75, (s.b - s.a) / 20));

// ---------- three ----------
const box = $('#stage'), renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
box.prepend(renderer.domElement); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.localClippingEnabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#17434c');
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55;
const cam = new THREE.PerspectiveCamera(34, 1, 1, 400), ctl = new OrbitControls(cam, renderer.domElement); ctl.enableDamping = true; ctl.minDistance = 8; ctl.maxDistance = 300; ctl.maxPolarAngle = 1.75;
const key = new THREE.DirectionalLight('#fff3e2', 2.1); key.position.set(34, 58, 42); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -36, right: 36, top: 46, bottom: -22, near: 10, far: 150 }); key.shadow.bias = -.0006; key.shadow.normalBias = .05; scene.add(key, new THREE.HemisphereLight('#cfe6ea', '#28434a', .75));
const fill = new THREE.DirectionalLight('#9fd0dc', .7); fill.position.set(-40, 20, 20); scene.add(fill);
const fireLight = new THREE.PointLight('#ff8b3d', 0, 60, 1.6); fireLight.position.set(0, 17.5, 4.4); scene.add(fireLight);
const floor = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 1, 80), new THREE.MeshStandardMaterial({ color: '#5d3228', roughness: .9 })); floor.position.y = -.5; floor.receiveShadow = true; scene.add(floor);
{ const s = new THREE.Shape(); s.moveTo(-24, 0); s.lineTo(24, 0); s.lineTo(24, 43); s.lineTo(-24, 43); const h = new THREE.Path(); h.absarc(2.2, 9.5, 2.1, 0, 6.2832, true); s.holes.push(h); const w = new THREE.Mesh(new THREE.ShapeGeometry(s, 32), new THREE.MeshStandardMaterial({ color: '#1f525c', roughness: 1 })); w.position.z = -16.4; w.receiveShadow = true; scene.add(w); }
const stove = buildStove(scene), { parts, spin } = stove, pellets = new Pellets(scene), flow = new Flow(scene);
const plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), .2);
const ashBits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.14, 0), new THREE.MeshStandardMaterial({ color: '#c9c4ba', roughness: 1 }), 90); ashBits.frustumCulled = false; ashBits.visible = false; scene.add(ashBits); const bits = Array.from({ length: 90 }, () => ({ x: Math.random() * 3 - 1.5, z: Math.random() * 3 - 1.5, d: Math.random() * 1.6, r: .5 + Math.random() }));
const sel = new THREE.BoxHelper(parts.firepot, '#ff8a45'); sel.visible = false; scene.add(sel); let picked = null;
const anchors = {}; for (const k in parts) { const b = new THREE.Box3().setFromObject(parts[k]); anchors[k] = b.getCenter(new THREE.Vector3()); }
Object.assign(anchors, { vacsw: new THREE.Vector3(10.4, 16.6, -9.8), baffles: new THREE.Vector3(-1, 22.5, .8), exhaust: new THREE.Vector3(6.6, 9.6, -5), convection: new THREE.Vector3(1.6, 5.4, -5.6), hopper: new THREE.Vector3(0, 31, -3), vent: new THREE.Vector3(2.2, 40, -21), auger: new THREE.Vector3(-.4, 18.8, -5), rod: new THREE.Vector3(11.5, 11.8, 4.4), power: new THREE.Vector3(-7.5, 4.7, -13.3), firebox: new THREE.Vector3(-3, 25.5, -1), plenum: new THREE.Vector3(-2, 28.2, 4), intake: new THREE.Vector3(-1.5, 3.8, -13), tc: new THREE.Vector3(4, 15.1, 5) });

function setView(v) { st.view = v; $$('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); applyView(); save(); }
function applyView() {
  const loose = st.view !== 'cut' || plane.constant > 8 || +$('#exp').value > .02; parts.hopsw.visible = parts.switches.visible = loose;
  const cp = st.view === 'cut' ? [plane] : null;
  for (const m of [...stove.shellMats, ...stove.innerMats]) { const isS = stove.shellMats.includes(m), x = st.view === 'xray'; m.clippingPlanes = cp; const o = x ? (isS ? .1 : .26) : 1; m.transparent = o < 1; m.opacity = o; m.depthWrite = o === 1; m.needsUpdate = true; }
  stove.glass.clippingPlanes = cp; stove.glass.needsUpdate = true; for (const k in parts) parts[k].traverse(o => { if (o.isMesh && (stove.shellMats.includes(o.material) || stove.innerMats.includes(o.material))) o.castShadow = st.view !== 'xray'; });
  $('#cut').parentElement.style.display = st.view === 'cut' ? '' : 'none'; renderer.shadowMap.needsUpdate = true; if (started) mkLabels();
}
function explode(k) { for (const id in parts) parts[id].position.copy(parts[id].userData.ex).multiplyScalar(k); const on = k < .02; for (const o of [flow.gas.o, flow.fire.o, flow.air.o, pellets.mesh, pellets.glow, pellets.tube]) o.visible = on; renderer.shadowMap.needsUpdate = true; }

let tween = null;
const fit = () => clamp(1.25 / cam.aspect, 1, 2.7); let fitWas = 0; // stand further back on narrow screens
function refit() { const k = fitWas ? fit() / fitWas : 1; fitWas = fit(); if (k === 1 || st.follow) return; // size() already reframes while following
  cam.position.sub(ctl.target).multiplyScalar(k).add(ctl.target); if (tween) { tween.C.sub(tween.T).multiplyScalar(k).add(tween.T); tween.c0.sub(tween.t0).multiplyScalar(k).add(tween.t0); } }
function aim(c, t) { const asp = fit(), T = new THREE.Vector3(...t), C = new THREE.Vector3(...c).sub(T).multiplyScalar(1.62 * asp).add(T); if (!started || calm) { cam.position.copy(C); ctl.target.copy(T); } else tween = { k: 0, c0: cam.position.clone(), t0: ctl.target.clone(), C, T }; }
ctl.addEventListener('start', () => { tween = null; if (st.follow) { st.follow = false; $('#follow').setAttribute('aria-pressed', false); } });

// ---------- picking ----------
const ray = new THREE.Raycaster(), mp = new THREE.Vector2(); let down = null;
renderer.domElement.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const r = renderer.domElement.getBoundingClientRect(); mp.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(mp, cam);
  const hit = ray.intersectObjects(Object.values(parts), true).find(h => { const m = h.object.material; if (h.object.name === 'pellets') return true; if (m.clippingPlanes && h.point.x > plane.constant) return false; return !(m.transparent && m.opacity < .15); }); pick(hit ? owner(hit.object) : null);
});
const owner = o => { while (o && !o.userData.id) o = o.parent; return o?.userData.id || null; };
function pick(id) { picked = id; if (id) tab('part'); sel.visible = !!id; if (id) sel.setFromObject(parts[id]); const b = $('#info'); b.replaceChildren(); const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; e.textContent = x; b.append(e); return e; };
  if (!id) return mk('p', 'sub', 'Click any part of the stove to see what it is and what it is doing.'); const u = parts[id].userData; mk('h3', '', u.name); if (u.item || u.pn) mk('p', 'sub', [u.item && `Drawing item ${u.item}`, u.pn && `part ${u.pn}`].filter(Boolean).join(', ')); mk('p', '', u.text); if (u.live) mk('p', 'live num', ''); }

// ---------- live state ----------
function sample(t) {
  const i = clamp(Math.floor(t / DT), 0, S.n - 1), g = k => S[k][i], r = k => Math.round(g(k)), ev = {}; for (const e of st.events) if (e.t <= t) ev[e.k] = e.v;
  return { i, time: performance.now() / 1000, call: g('call'), exhF: g('exhF'), convF: g('convF'), ign: g('ign'), feed: g('feed'), conv: S.convOn[i], ignT: r('ignT'), potT: r('potT'), hxT: r('hxT'), airT: r('airT'), exT: r('exT'), tubeT: r('tubeT'), mass: g('mass'), massOz: (g('mass') * 16).toFixed(1), flame: g('flame'), smoke: g('smoke'), burn: g('burn'), heat: g('heat'), fuel: g('fuel'), mode: g('mode'), modeName: MODES[g('mode')], vac: g('vac').toFixed(2), vacOK: g('vac') > .05, exhPct: Math.round(g('exhF') * 100), convPct: Math.round(g('convF') * 100),
    wIgn: Math.round(P.ign[i]), wExh: Math.round(P.exh[i]), wConv: Math.round(P.conv[i]), wFeed: Math.round(P.feed[i]), wCtl: Math.round(P.ctl[i]), wTot: Math.round(P.total[i]), level: { high: 'High', med: 'Medium', low: 'Low' }[st.level], door: ev.door, lid: ev.lid, unplugged: ev.power };
}
const LOADS = [['ign', 'Igniter', 'wIgn', '--ign'], ['exh', 'Exhaust blower', 'wExh', '--exh'], ['feed', 'Feed motor', 'wFeed', '--feed'], ['conv', 'Room blower', 'wConv', '--conv'], ['ctl', 'Control box', 'wCtl', '--ctl']];
$('#rows').innerHTML = LOADS.map(([k, n, , c]) => `<div class="row"><i style="background:var(${c})"></i><span>${n}</span><span class="bar"><b id="b-${k}" style="background:var(${c})"></b></span><em id="w-${k}"></em></div>`).join('');
const PF = { ign: 1, exh: .6, feed: .6, conv: .6, ctl: 1 }, css = getComputedStyle(document.documentElement), C = Object.fromEntries(LOADS.map(([k, , , c]) => [k, css.getPropertyValue(c).trim()]));
const fmt = s => { const m = Math.floor(Math.abs(s) / 60); return `${s < 0 ? '-' : ''}${m}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`; };
function hud(s) {
  $('#wnow').textContent = s.wTot + ' W'; $('#anow').textContent = `about ${LOADS.reduce((a, [k, , w]) => a + s[w] / VOLTS / PF[k], 0).toFixed(1)} A, ${(P.cum[s.i] * 1000).toFixed(0)} Wh so far`;
  const top = Math.max(...Object.values(st.watts), 1); for (const [k, , w] of LOADS) { $('#w-' + k).textContent = s[w] + ' W'; $('#b-' + k).style.width = s[w] / top * 100 + '%'; }
  const rows = [['Cycle time', fmt(st.t - S.marks.call)], ['Control box', s.unplugged ? 'No power' : s.modeName], ['Fire pot', s.potT + ' °F'], ['Room air out', s.airT + ' °F'], ['Exhaust gas', s.exT + ' °F'], ['Firebox vacuum', s.vac + ' in. W.C.'], ['Burn rate', s.burn.toFixed(1) + ' lb/h'], ['Heat to room', (Math.round(s.heat / 100) * 100).toLocaleString('en-US') + ' BTU/h']];
  const g = $('#gauges'); if (g.children.length !== rows.length * 2) g.innerHTML = rows.map(() => '<span></span><b></b>').join(''); rows.forEach((r, i) => { g.children[i * 2].textContent = r[0]; g.children[i * 2 + 1].textContent = r[1]; });
  if (picked) { const l = $('#info .live'); if (l) l.textContent = parts[picked].userData.live(s); }
  const k = stageAt(st.t); if (k !== cur) enter(k); stages.forEach((q, i) => { const b = $('#list').children[i]; if (b) b.lastChild.style.width = q.a === undefined ? 0 : clamp((st.t - q.a) / Math.max(.1, q.b - q.a)) * 100 + '%'; });
  program(s); heads.forEach(h => h());
}
function buildList() { $('#list').innerHTML = stages.map((s, i) => `<button data-i="${i}" ${s.a === undefined ? 'disabled' : ''}>${s.title}<i></i></button>`).join(''); }
$('#list').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
function enter(k) { cur = k; const s = stages[k]; $('#snum').textContent = `Stage ${k + 1} of ${stages.length}`; $('#stitle').textContent = s.title; $('#stext').textContent = s.text; $('#swatch').textContent = s.watch; [...$('#list').children].forEach((b, i) => { i === k ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
  const b = $('#list').children[k], L = $('#list'); if (b) L.scrollLeft = b.offsetLeft - L.offsetLeft - L.clientWidth / 2 + b.offsetWidth / 2; if (st.follow) aim(s.cam, s.tgt); mkLabels(); }
let stopAt = null, cleanT = 0, shown = false;
function go(k) { k = clamp(k, 0, stages.length - 1); const s = stages[k]; if (!s || s.a === undefined) return; st.t = s.a + (k === stages.length - 1 ? .5 : 0); stopAt = k < stages.length - 1 ? s.b : null; cleanT = 0; if (st.speed === '1' && !shown) { st.speed = 'auto'; $('#speed').value = 'auto'; } shown = true; st.follow = true; $('#follow').setAttribute('aria-pressed', true); cur = -1; const q = sample(st.t); pellets.reset(q.mass, q.flame > .05 ? 1 : 0); flow.settle(q, st.opt, 1.2); play(true); save(); }
function play(on) { st.playing = on; $('#play').textContent = $('#mini').textContent = on ? 'Pause' : 'Play'; }
$('#play').onclick = () => { if (!st.playing && st.t >= S.dur - 1) return go(0); if (!st.playing) stopAt = null; play(!st.playing); };
const step = d => { let k = stageAt(st.t); do k += d; while (stages[k] && stages[k].a === undefined); if (stages[k]) go(k); else if (d > 0) go(0); };
$('#next').onclick = () => step(1); $('#prev').onclick = () => step(-1);
function fold(v) { $('.app').classList.toggle('folded', v); const b = $('#fold'); b.setAttribute('aria-expanded', !v); b.setAttribute('aria-label', v ? 'Open the side menu' : 'Collapse the side menu'); try { localStorage.setItem('stove-folded', v ? '1' : ''); } catch { } }
$('#fold').onclick = () => fold(!$('.app').classList.contains('folded')); try { if (localStorage.getItem('stove-folded')) fold(true); } catch { }
// "Hide menus" leaves only the machine on screen
const isClean = () => document.body.classList.contains('clean'); function clean(v) { document.body.classList.toggle('clean', v); $('#hide').textContent = v ? 'Show menus' : 'Hide menus'; if (!v) mkLabels(); }
$('#hide').onclick = () => clean(!isClean()); $('#mini').onclick = () => $('#play').click();
addEventListener('keydown', e => { if (!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'h' || e.key === 'H' || e.key === 'Escape' && isClean())) return clean(!isClean()); if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) return; if (e.key === ' ') { e.preventDefault(); $('#play').click(); } if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });

// ---------- controller program and log ----------
let LOG = [], codeEls = {}, pcWas = null, logWas = -2;
function buildProgram() {
  LOG = executionLog(S, st.events); pcWas = null; logWas = -2; codeEls = {}; const c = $('#code'), l = $('#log'); c.replaceChildren(); l.replaceChildren();
  for (const [n, txt, live] of PROGRAM) { const li = document.createElement('li'); if (n === 'h') { li.className = 'h'; li.textContent = txt; } else { li.innerHTML = '<span></span><span></span><em></em>'; li.children[0].textContent = n; li.children[1].textContent = lineText(txt, st.level); codeEls[n] = { li, live }; } c.append(li); }
  for (const e of LOG) { const b = document.createElement('button'); b.innerHTML = '<time></time><span></span>'; b.children[0].textContent = fmt(e.t - S.marks.call); b.children[1].textContent = e.x; b.onclick = () => { seek(Math.max(0, e.t)); flow.settle(sample(st.t), st.opt, 1.2); play(false); }; l.append(b); }
}
const reveal = (w, e) => { if (e.offsetTop < w.scrollTop + 10 || e.offsetTop + e.offsetHeight > w.scrollTop + w.clientHeight - 10) w.scrollTop = e.offsetTop - w.clientHeight / 2; };
function program(s) {
  const pc = pcAt(S, s.i); for (const k in codeEls) { const { li, live } = codeEls[k]; if (live) { const v = live(s); if (li.lastChild.textContent !== v) li.lastChild.textContent = v; } }
  if (pc !== pcWas) { codeEls[pcWas]?.li.classList.remove('on'); const e = codeEls[pc]; if (e) { e.li.classList.add('on'); reveal($('#code'), e.li); } pcWas = pc; }
  let k = -1; LOG.forEach((e, i) => { if (e.t <= st.t + .01) k = i; }); if (k !== logWas) { [...$('#log').children].forEach((b, i) => b.className = i === k ? 'now' : i > k ? 'later' : ''); if (k >= 0) reveal($('#log'), $('#log').children[k]); logWas = k; }
}
const tab = t => { $$('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); for (const k of ['prog', 'read', 'part']) $('#t-' + k).hidden = k !== t; pcWas = null; logWas = -2; };
$$('#tabs button').forEach(b => b.onclick = () => tab(b.dataset.t));

// ---------- labels ----------
let labs = [];
function mkLabels() { const ids = st.labels ? Object.keys(parts).filter(k => !['cabinet', 'wires', 'back', 'sideL', 'sideR', 'plenum', 'exduct'].includes(k)) : (stages[cur]?.focus || []).filter(k => st.view !== 'closed' || +$('#exp').value > .02 || ['door', 'lid', 'top', 'ashpan', 'rod', 'vent'].includes(k)); const w = $('#labs'); w.replaceChildren(); $('#lines').innerHTML = ids.map(() => '<line/><circle r="3.5"/>').join('');
  labs = ids.map((id, i) => { const e = document.createElement('div'); e.className = 'lab'; e.textContent = parts[id].userData.name.replace(/ \([^)]*\)/, '').replace(/,.*/, ''); w.append(e); return { id, e, w: e.offsetWidth, h: e.offsetHeight, l: $('#lines').children[i * 2], c: $('#lines').children[i * 2 + 1] }; }); }
const pv = new THREE.Vector3();
function placeLabels() { const W = box.clientWidth, H = box.clientHeight, used = []; for (const l of labs) { pv.copy(anchors[l.id]).add(parts[l.id].position).project(cam); l.x = (pv.x + 1) / 2 * W; l.y = (1 - pv.y) / 2 * H; }
  for (const side of [-1, 1]) { const mid = labs.map(l => l.x).sort((a, b) => a - b)[Math.floor(labs.length / 2)] ?? W / 2, L = labs.filter(l => (l.x < mid ? -1 : 1) === side).sort((a, b) => a.y - b.y); let y = 74; L.forEach((l, i) => { const ty = Math.max(y, Math.min(l.y - 24, H - 74 - (L.length - i) * 27)); y = ty + 27; const tx = clamp(side < 0 ? l.x - l.w - 46 : l.x + 46, 8, W - l.w - 8); l.e.style.transform = `translate(${tx}px,${ty}px)`; const ex = side < 0 ? tx + l.w : tx; l.l.setAttribute('x1', ex); l.l.setAttribute('y1', ty + l.h / 2); l.l.setAttribute('x2', l.x); l.l.setAttribute('y2', l.y); l.c.setAttribute('cx', l.x); l.c.setAttribute('cy', l.y); }); } }

// ---------- charts ----------
const heads = [];
function prep(cv) { const w = cv.clientWidth, h = +cv.getAttribute('height') || 200, d = Math.min(2, devicePixelRatio || 1); cv._h ??= h; if (cv.width !== Math.round(w * d)) cv.width = Math.round(w * d); const H = cv._h; cv.style.height = H + 'px'; const c = cv.getContext('2d'); c.canvas.height = H * d; c.setAttribute; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, H); c.font = '500 13px Barlow,sans-serif'; return { c, w, H }; }
const range = () => st.zoom === 'start' ? [0, Math.min(S.dur, S.marks.call + 720)] : [0, S.dur];
const geo = {};
function axes(id, cv, r, ymax, yt, unit) { const { c, w, H } = prep(cv), L = 50, Rr = 10, T = 22, B = 22, X = t => L + (t - r[0]) / (r[1] - r[0]) * (w - L - Rr), Y = v => H - B - v / ymax * (H - T - B); geo[id] = { X, L, Rr, T, B, w, H, r };
  c.textBaseline = 'middle'; c.lineWidth = 1; for (const v of yt) { c.strokeStyle = '#2c5259'; c.beginPath(); c.moveTo(L, Y(v)); c.lineTo(w - Rr, Y(v)); c.stroke(); c.fillStyle = '#b3c5c5'; c.textAlign = 'right'; c.fillText(v + unit, L - 6, Y(v)); }
  const m = (r[1] - r[0]) / 60, sp = [1, 2, 5, 10, 15, 20, 30, 60].find(q => m / q < w / 75) || 60; c.textAlign = 'center'; for (let q = 0; q * 60 + S.marks.call < r[1]; q += sp) { const x = X(q * 60 + S.marks.call); if (x < w - 24) c.fillText(q + ' min', x, H - 9); }
  let lx = -99; stages.forEach(s => { if (s.a === undefined || s.a >= r[1]) return; const x = X(s.a); c.strokeStyle = '#45707a'; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(x, T - 4); c.lineTo(x, H - B); c.stroke(); c.setLineDash([]); const tw = c.measureText(s.title).width; const nxt = stages.find(q => q.a > s.a), room = (nxt ? X(nxt.a) : w) - x; if (x > lx && room > tw + 4) { c.fillStyle = '#b3c5c5'; c.textAlign = 'left'; c.fillText(s.title, x + 3, 9); lx = x + tw + 6; } }); return { c, X, Y, L, w, H, Rr }; }
const cumsum = new Map();
function avg(a, t0, t1) { let q = cumsum.get(a); if (!q) { q = new Float64Array(S.n + 1); for (let i = 0; i < S.n; i++) q[i + 1] = q[i] + a[i]; cumsum.set(a, q); } const i = clamp(Math.floor(t0 / DT), 0, S.n - 1), j = clamp(Math.floor(t1 / DT), i + 1, S.n); return (q[j] - q[i]) / (j - i); }
const nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= v); };
function drawPower() { if (!P) return; const r = range(), mx = Math.max(...P.total), stp = nice(mx / 3), ym = Math.max(mx * 1.05, stp * 3), ticks = []; for (let v = 0; v <= ym; v += stp) ticks.push(v); cumsum.clear();
  const { c, X, Y, L, w, Rr } = axes('pc', $('#pc'), r, ym, ticks, ' W'), n = Math.floor(w - L - Rr), base = new Float32Array(n + 1), sm = 20;
  for (const k of ['ctl', 'exh', 'conv', 'feed', 'ign']) { const top = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { const t = r[0] + i / n * (r[1] - r[0]); top[i] = base[i] + (k === 'feed' ? avg(P[k], t - sm / 2, t + sm / 2) : avg(P[k], t, t + (r[1] - r[0]) / n)); }
    c.beginPath(); for (let i = 0; i <= n; i++) c.lineTo(L + i, Y(top[i])); for (let i = n; i >= 0; i--) c.lineTo(L + i, Y(base[i])); c.closePath(); c.fillStyle = C[k]; c.fill(); c.beginPath(); let on = 0; for (let i = 0; i <= n; i++) { if (top[i] - base[i] > 2) { on ? c.lineTo(L + i, Y(top[i])) : c.moveTo(L + i, Y(top[i])); on = 1; } else on = 0; } c.strokeStyle = '#0f2f36'; c.lineWidth = 1.5; c.stroke(); base.set(top); } }
const TL = [['potT', 'Fire pot', '#e0642c'], ['exT', 'Exhaust gas', '#9085e9'], ['hxT', 'Heat exchanger', '#c98500'], ['airT', 'Room air out', '#3987e5']];
function drawTemps() { if (!P) return; const r = range(), { c, X, Y, L, w, Rr } = axes('tc', $('#tc'), r, 1000, [0, 200, 400, 600, 800, 1000], '°'), n = Math.floor(w - L - Rr); c.textAlign = 'right'; c.fillStyle = '#f3efe6'; c.fillText('600° igniter off', w - Rr - 2, Y(600) - 9); c.fillText('200° fire proven', w - Rr - 2, Y(200) - 9);
  for (const [k, , col] of TL) { c.beginPath(); for (let i = 0; i <= n; i += 1) c.lineTo(L + i, Y(S[k][clamp(Math.floor((r[0] + i / n * (r[1] - r[0])) / DT), 0, S.n - 1)])); c.strokeStyle = col; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); } }
function wire(id, tipFn) { const cv = $('#' + id), wrap = cv.parentElement, tip = wrap.querySelector('.tip'), ph = document.createElement('div'); ph.style.cssText = 'position:absolute;width:2px;background:#f3efe6;pointer-events:none;top:0'; wrap.append(ph);
  heads.push(() => { const g = geo[id]; if (!g) return; const x = g.X(st.t), on = st.t <= g.r[1]; ph.style.display = on ? '' : 'none'; ph.style.transform = `translateX(${x}px)`; ph.style.top = cv.offsetTop + g.T - 6 + 'px'; ph.style.height = g.H - g.T - g.B + 6 + 'px'; });
  const at = e => { const g = geo[id], b = cv.getBoundingClientRect(); return clamp(g.r[0] + (e.clientX - b.left - g.L) / (g.w - g.L - g.Rr) * (g.r[1] - g.r[0]), 0, S.dur); };
  let drag = false; cv.addEventListener('pointermove', e => { const t = at(e); if (drag) seek(t); tip.style.display = 'block'; tip.textContent = `${fmt(t - S.marks.call)}  ${stages[stageAt(t)].title}\n` + tipFn(clamp(Math.floor(t / DT), 0, S.n - 1), t); const x = e.clientX - wrap.getBoundingClientRect().left; tip.style.left = clamp(x + 14 + tip.offsetWidth > wrap.clientWidth ? x - tip.offsetWidth - 14 : x + 14, 0, wrap.clientWidth) + 'px'; tip.style.top = cv.offsetTop + 8 + 'px'; });
  cv.addEventListener('pointerleave', () => tip.style.display = 'none'); cv.addEventListener('pointerdown', e => { drag = true; cv.setPointerCapture(e.pointerId); seek(at(e)); }); cv.addEventListener('pointerup', () => drag = false); cv.addEventListener('pointercancel', () => drag = false); }
function seek(t) { st.t = t; stopAt = null; shown = true; const q = sample(t); if (Math.abs(q.mass / .0024 - pellets.list.length) > 12) pellets.reset(q.mass, q.flame > .05 ? 1 : 0); }
wire('pc', (i, t) => LOADS.map(([k, n]) => `${n}: ${Math.round(k === 'feed' ? avg(P[k], t - 10, t + 10) : P[k][i])} W${k === 'feed' ? ' average' : ''}`).join('\n'));
wire('tc', i => TL.map(([k, n]) => `${n}: ${Math.round(S[k][i])} °F`).join('\n'));

function energy() {
  const m = S.marks, idx = t => clamp(Math.round(t / DT), 0, S.n - 1); let ie = idx(m.call); for (let i = 0; i < S.n; i++) if (S.ign[i]) ie = i + 1; const end = idx(m.off ?? S.dur), sat = idx(m.lock ?? m.satisfied ?? S.dur), ph = [['Start-up, igniter on', idx(m.call), ie], ['Running', ie, Math.max(ie, sat)], ['Shut-down', Math.max(ie, sat), end], ['Whole cycle', idx(m.call), end]];
  const val = ph.map(([n, a, b]) => { const k = P.cum[b] - P.cum[a], h = (b - a) * DT / 3600; let pk = 0; for (let i = a; i < b; i++) pk = Math.max(pk, P.total[i]); return [n, h * 60, h ? k / h * 1000 : 0, pk, k]; });
  $('#et').innerHTML = val.map(v => `<tr><td>${v[0]}</td><td>${v[1].toFixed(0)}</td><td>${v[2].toFixed(0)} W</td><td>${v[3].toFixed(0)} W</td><td>${v[4].toFixed(3)}</td><td>${(v[4] * st.price).toFixed(1)}¢</td></tr>`).join('');
  const run = val[1][2], d = run * 24 / 1000; $('#ehead').textContent = `One cycle uses ${val[3][4].toFixed(2)} kWh, about ${(val[3][4] * st.price).toFixed(1)}¢`; $('#eday').textContent = run ? `Left running all day on ${{ high: 'High', med: 'Medium', low: 'Low' }[st.level]}, that is about ${d.toFixed(1)} kWh, or $${(d * st.price / 100).toFixed(2)} of electricity. This cycle also burns about ${S.fuel[S.n - 1].toFixed(1)} lb of pellets.` : '';
}

// ---------- controls ----------
const save = () => window.claude?.hot?.snapshot?.(() => ({ t: st.t, level: st.level, runMin: st.runMin, price: st.price, watts: st.watts, view: st.view, speed: st.speed, opt: st.opt, events: st.events, zoom: st.zoom }));
$$('#views button').forEach(b => b.onclick = () => setView(b.dataset.v)); $('#cut').oninput = e => { plane.constant = +e.target.value; applyView(); }; let wasEx = false; $('#exp').oninput = e => { const x = +e.target.value > .02; if (x !== wasEx) { wasEx = x; x ? aim([52, 34, 56], [0, 20, 1]) : aim(stages[cur].cam, stages[cur].tgt); } explode(+e.target.value); applyView(); };
$('#labels').onclick = e => { st.labels = !st.labels; e.target.setAttribute('aria-pressed', st.labels); mkLabels(); }; $('#follow').onclick = e => { st.follow = !st.follow; e.target.setAttribute('aria-pressed', st.follow); if (st.follow) aim(stages[cur].cam, stages[cur].tgt); };
$('#speed').onchange = e => { st.speed = e.target.value; shown = true; save(); };
const syncZoom = () => $$('#zoom button').forEach(b => b.setAttribute('aria-pressed', b.dataset.z === st.zoom)); $$('#zoom button').forEach(b => b.onclick = () => { st.zoom = b.dataset.z; syncZoom(); drawPower(); drawTemps(); save(); });
$$('#flows button').forEach(b => b.onclick = () => { st.opt[b.dataset.o] = !st.opt[b.dataset.o]; b.setAttribute('aria-pressed', st.opt[b.dataset.o]); save(); });
const num = (el, set) => el.addEventListener('change', () => { const v = +el.value; if (el.value !== '' && Number.isFinite(v)) { const c = clamp(v, +el.min, +el.max); el.value = c; set(c); save(); } });
$('#level').onchange = e => { st.level = e.target.value; recompute(); save(); }; num($('#run'), v => { st.runMin = v; recompute(); }); num($('#price'), v => { st.price = v; energy(); });
$('#wf').innerHTML = LOADS.map(([k, n]) => `<label for="i-${k}">${n}, watts</label><input id="i-${k}" type="number" min="0" max="1500" step="1">`).join(''); LOADS.forEach(([k]) => num($('#i-' + k), v => { st.watts[k] = v; P = power(S, st.watts); drawPower(); energy(); }));
const FM = { door: ['Door open: the vacuum collapses, so the vacuum switch opens and the feed stops.', 'Close the firebox door', 'Open the firebox door'], lid: ['Hopper lid up: the magnetic lid switch cuts the feed motor. The fire keeps burning what is in the pot.', 'Close the hopper lid', 'Lift the hopper lid'], power: ['No power: both blowers stop, smoke lingers and can spill into the room. This is why the manual says never to unplug a hot stove.', 'Plug it back in', 'Pull the plug'] };
function faults() { const s = sample(st.t), on = { door: s.door, lid: s.lid, power: s.unplugged }; $$('[data-f]').forEach(b => { const k = b.dataset.f; b.setAttribute('aria-pressed', !!on[k]); b.textContent = FM[k][on[k] ? 1 : 2]; }); $('#fmsg').textContent = Object.keys(FM).filter(k => on[k]).map(k => FM[k][0]).join(' '); }
$$('[data-f]').forEach(b => b.onclick = () => { const k = b.dataset.f, s = sample(st.t), on = { door: s.door, lid: s.lid, power: s.unplugged }[k]; st.events = st.events.filter(e => e.t <= st.t); st.events.push({ t: st.t, k, v: !on }); stopAt = null; recompute(); play(true); faults(); save(); });
$('#fix').onclick = () => { st.events = []; recompute(); faults(); save(); };
function syncForm() { $('#level').value = st.level; $('#run').value = st.runMin; $('#price').value = st.price; $('#speed').value = st.speed; LOADS.forEach(([k]) => $('#i-' + k).value = st.watts[k]); $$('#flows button').forEach(b => b.setAttribute('aria-pressed', st.opt[b.dataset.o])); syncZoom(); }

// ---------- frame ----------
const cold = new THREE.Color('#3f86c9'), warm = new THREE.Color('#e9c04a'), hotC = new THREE.Color('#e2401f'), tc = new THREE.Color(); let shK = -1, lastFault = '';
function animate(dt, s, spd) {
  const v = clamp(spd ? 1 : 1); if (s.exhF > .02) { const a = dt * 22 * s.exhF * v; spin.exh.rotation.y -= a; spin.exh2.rotation.y -= a; } if (s.convF > .02) for (const w of spin.conv) w.rotation.y += dt * 18 * s.convF;
  if (s.feed && spd > 0) { const a = dt * .55 * Math.min(8, spd) * 6.2832; spin.auger.rotation.y -= a; spin.feedfan.rotation.y += dt * 20; }
  spin.ign.emissiveIntensity = clamp((s.ignT - 500) / 1100) * 4.5; spin.call.material.emissiveIntensity = s.call && !s.unplugged ? 4 : 0; const lm = spin.led.material; lm.emissive.set(s.unplugged ? '#000' : s.potT >= 600 ? '#ff2a18' : s.potT >= 200 ? '#3bff5c' : '#2f7bff'); lm.emissiveIntensity = s.potT < 200 && Math.sin(s.time * 6) < 0 ? .1 : 3;
  const live = { ign: s.wIgn > 0, feed: s.wFeed > 0, conv: s.wConv > 0, exh: s.wExh > 0 }; for (const w of spin.wires) w.m.emissiveIntensity = live[w.key] ? 1.3 : 0;
  spin.door.rotation.y += ((s.door ? -1.7 : 0) - spin.door.rotation.y) * Math.min(1, dt * 5); spin.lid.rotation.x += ((s.lid ? -1.75 : 0) - spin.lid.rotation.x) * Math.min(1, dt * 5); const dk = Math.round((spin.door.rotation.y + spin.lid.rotation.x) * 40); if (dk !== shK) { shK = dk; renderer.shadowMap.needsUpdate = true; }
  for (const h of stove.heat) { if (st.opt.heat) { const x = clamp((s[h.key] - 70) / 780); tc.copy(cold).lerp(warm, clamp(x * 2.4)); if (x > .4) tc.copy(warm).lerp(hotC, clamp((x - .4) / .6)); h.mat.color.copy(tc); } else h.mat.color.copy(h.base); }
  fireLight.intensity = clamp(s.flame, 0, 1.2) * 460 * (.86 + .1 * Math.sin(s.time * 17) + .08 * Math.sin(s.time * 29.3)) * (($('#exp').value > .02) ? 0 : 1);
  const last = cur === stages.length - 1; let pull = 0; ashBits.visible = false; if (last && $('#exp').value < .02) { cleanT += dt; const c = cleanT % 8; pull = clamp((c - 1) / 1) * (1 - clamp((c - 5.5) / 1)); ashBits.visible = c > 1.4 && c < 6; const o = pellets.o; bits.forEach((b, i) => { const tt = Math.max(0, c - 1.5 - b.d); o.position.set(b.x, Math.max(3.4, 13 - 60 * tt * tt), 3.8 + b.z); o.rotation.set(tt * 5, b.d * 9, 0); o.scale.setScalar(b.r); o.updateMatrix(); ashBits.setMatrixAt(i, o.matrix); }); ashBits.instanceMatrix.needsUpdate = true; }
  const ex = +$('#exp').value; parts.rod.position.x = parts.rod.userData.ex.x * ex + pull * 4; parts.potfloor.position.x = parts.potfloor.userData.ex.x * ex + pull * 4;
}
let prev = 0, hudT = 0, slow = 16, eased = false;
function tick(now) {
  requestAnimationFrame(tick); if (window.__hold) return; const raw = now - prev, dt = Math.min(.05, raw / 1000 || .016); if (raw < 300) slow = slow * .97 + raw * .03; if (slow > 30 && now > 6000 && !eased) { eased = true; renderer.setPixelRatio(1); size(); } prev = now; frame(dt);
}
function frame(dt, draw = true) {
  let spd = 0; if (st.playing && st.t < S.dur) { const k = stageAt(st.t); spd = st.speed === 'auto' ? autoSpeed(stages[k]) : +st.speed; st.t = Math.min(S.dur, st.t + dt * spd); if (stopAt !== null && st.t >= stopAt - .01) { st.t = stopAt - .02; stopAt = null; play(false); spd = 0; } }
  const s = sample(st.t); animate(dt, s, spd); if (pellets.mesh.visible) { pellets.frame(dt, s, spd); flow.frame(dt, s, st.opt); }
  if (tween) { tween.k = Math.min(1, tween.k + dt / 1.6); const e = tween.k < .5 ? 4 * tween.k ** 3 : 1 - (-2 * tween.k + 2) ** 3 / 2; cam.position.lerpVectors(tween.c0, tween.C, e); ctl.target.lerpVectors(tween.t0, tween.T, e); if (tween.k >= 1) tween = null; }
  ctl.update(); hudT -= dt; if (hudT <= 0) { hudT = .1; hud(s); const f = `${s.door}${s.lid}${s.unplugged}`; if (f !== lastFault) { lastFault = f; faults(); } } if (picked) sel.setFromObject(parts[picked]); if (draw) { placeLabels(); renderer.render(scene, cam); }
}
function size() { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); flow.setSize(renderer.domElement.height); if (S) { drawPower(); drawTemps(); } if (st.follow && stages[cur]) { const k = started; started = false; aim(stages[cur].cam, stages[cur].tgt); started = k; } }
function boot(d) {
  if (d && typeof d.t === 'number') { for (const k of ['t', 'level', 'runMin', 'price', 'view', 'speed', 'events', 'zoom']) if (d[k] !== undefined) st[k] = d[k]; Object.assign(st.watts, d.watts); Object.assign(st.opt, d.opt); }
  recompute(); if (!d || typeof d.t !== 'number') st.t = stages[6].a + 420; syncForm(); setView(st.view); const s = sample(st.t); size(); hud(s); size(); started = true; pellets.reset(s.mass, s.flame > .05 ? 1 : 0); flow.settle(s, st.opt, 3); play(st.playing); $('#load').remove(); new ResizeObserver(() => { size(); refit(); }).observe(box); document.fonts?.ready.then(() => { drawPower(); drawTemps(); mkLabels(); }); requestAnimationFrame(tick);
}
window.__stove = { THREE, st, go, frame, sample, setView, explode, pick, scene, parts, cam, ctl, aim, renderer };
const hot = window.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);
