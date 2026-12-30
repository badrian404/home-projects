// Working model of the machine: snow load, engine, fuel, and the step-by-step scripts.
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const SNOW = [
  { name: 'Fresh powder', rho: 95, throwK: .8, cut: 18 },
  { name: 'Settled snow', rho: 210, throwK: 1, cut: 24 },
  { name: 'Heavy wet snow', rho: 350, throwK: .82, cut: 30 },
  { name: 'Plow pile', rho: 450, throwK: .8, cut: 42 },
]; // rho kg/m3, cut J/kg spent by the auger
export const MPH = { 1: .6, 2: .95, 3: 1.3, 4: 1.7, 5: 2.1, 6: 2.5, '-1': .9 };
export const TANK = 0.713, WIDTH = 24, INTAKE = 23, PMAX = 4.4, BREAK = 140;
const HP = 1.341, KG_GAL = 2.82, IMP_RATIO = .32, AUG_RATIO = 1 / 10;
const THROW_DEG = d => 48 - 42 * d;

/** Everything the gauges show, worked out from the lever positions and the snow. */
export function solve(s) {
  const sn = SNOW[s.type], on = s.auger > .5 && s.run > .05, jam = s.jam > .5, mps = s.drive > .5 && s.run > .05 ? MPH[s.gear] * .447 : 0;
  const depth = Math.min(s.depth, INTAKE), feed = on && !jam && s.gear > 0 ? sn.rho * (WIDTH * .0254) * s.bite * (depth * .0254) * mps * (s.shear ? .55 : 1) : 0;
  let mdot = feed; const tip0 = 3600 * IMP_RATIO / 60 * Math.PI * .3048;
  const need = r => { const tip = tip0 * r; return { imp: mdot * .5 * tip * tip * 1.25 / 1000 + (on && !jam ? .14 * r * r : 0), aug: mdot * sn.cut / 1000 * (1 + .3 * s.cake) + (on && !jam ? .06 : 0) + s.jamA * .9, drv: mps ? .05 + .09 * mps / .27 * (.6 + .4 * Math.min(1, depth / 10)) : 0, belt: jam && on ? 2.3 : on ? .16 : .04 }; };
  const sum = q => q.imp + q.aug + q.drv + q.belt, cap = r => PMAX * Math.min(1, r * 1.05); let r = 1;
  if (sum(need(1)) > PMAX) { let lo = .35, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; sum(need(m)) <= cap(m) ? lo = m : hi = m; } r = lo; }
  const p = need(r); if (sum(p) > cap(r) * 1.01) { const k = cap(r) / sum(p); for (const q in p) p[q] *= k; mdot *= k; } const tot = sum(p); // past stalling: it cannot take the snow in
  const load = tot / PMAX, demand = sum(need(1)) / PMAX;
  const rough = s.foul ? .82 : 1, rpm = s.run > .05 ? 3600 * s.run * (1 - .04 * Math.min(1, load)) * r * rough : s.crank * 700, run = s.run > .05 ? 1 : 0;
  for (const k in p) p[k] *= run * HP; const kg = run ? .42 * r * (s.foul ? 1.25 : 1) + .285 * Math.min(PMAX, tot) : 0;
  const impRpm = on && !jam ? rpm * IMP_RATIO : 0, v = impRpm / 60 * Math.PI * .3048 * .78, el = THROW_DEG(s.defl) * Math.PI / 180;
  const throwFt = v * v * Math.sin(2 * el) / 9.81 * .55 * sn.throwK * 3.281 + (v ? 4 : 0);
  const base = on && !jam ? 5 + p.aug / HP * 1000 / 12.5 * .7376 : 0;
  return { rpm, load: run ? (demand > 1 ? 1 : load) : 0, demand: run ? demand : 0, p, hp: p.imp + p.aug + p.drv + p.belt, gph: kg / KG_GAL, impRpm, augRpm: impRpm * AUG_RATIO, mph: mps / .447 * (rpm / 3600 || 0) * (s.gear < 0 ? -1 : 1), wheelRpm: mps / .447 * 1056 / (Math.PI * 15), discRpm: rpm / 3.6 / 1.0 * .8, tph: mdot * 3.968, throwFt: mdot > 0 ? throwFt : 0, throwV: v, elev: el, augTq: s.shear ? base * .5 : Math.min(BREAK + 5, base + s.jamA * 125), bog: demand > 1.02 };
}

export const DEFAULTS = { run: 0, key: 1, boot: 1, choke: 0, prime: 0, crank: 0, cord: 0, auger: 0, drive: 0, gear: 1, depth: 0, type: 1, bite: 1, yaw: -35, defl: .12, jam: 0, pack: 0, stick: -1, tool: 0, stab: 0, shear: 0, jamA: 0, ice: -1, align: 0, peek: 0, bits: 0, fresh: 0, nut: 0, punch: 0, oil: 20, dark: 0, drainOut: 0, pan: 0, flow: 0, dip: 0, bottle: 0, pour: 0, plugOut: 0, wrench: 0, isNew: 1, compare: 0, foul: 0, cake: 0, lights: 1, grips: 0, night: 0, steer: 0 };
const S = (title, text, watch, dur, job, focus, cam, tgt, a) => ({ title, text, watch, dur, job, focus, cam, tgt, a });
const SIDE = [92, 50, 66], ST = [0, 16, 4];

export const CHAPTERS = [
{ id: 'snow', name: 'Clearing snow', view: 'cut', base: { gear: 4, depth: 0 }, steps: [
  S('Start the engine', 'Key in, fuel valve open, choke on full, three presses of the primer. Plug in the extension cord and press the red button for no more than 5 seconds at a time. Once it runs, ease the choke off, then unplug the cord from the outlet first.', 'Watch the red key, the choke knob and the crankshaft.', 12, 3, ['starter', 'controls', 'crank'], [-58, 42, -34], [-2, 20, -1], { cord: 1, choke: 1, prime: [3, .1, .35], crank: u => u > .4 && u < .55 ? 1 : 0, run: [1, .52, .62], choke2: 0 }),
  S('Squeeze the drive lever', 'The left lever swings the spinning disc against the rubber wheel. The rubber wheel turns the hex shaft, and its 7 teeth turn the 80-tooth gear on the axle. The machine walks forward by itself.', 'Watch the rubber wheel press on the disc.', 11, 1, ['disc', 'rubber', 'gear80', 'driveLever'], [40, 30, -26], [1, 11, 1], { drive: 1, gear: 3 }),
  S('Squeeze the auger lever', 'The right lever pulls the idler against the slack belt. The belt grips and the impeller comes up to speed. A worm gear slows that down about ten times for the auger.', 'Watch the front belt go from slack to tight.', 11, .5, ['impBelt', 'impIdler', 'impeller', 'gearbox'], [50, 28, 46], [0, 13, 10], { auger: [1, .15, .16], drive: 0 }),
  S('Light snow, fast pace', 'Five inches of fresh powder. The auger winds snow to the center, the impeller flings it up the chute, and it flies about 30 feet. The engine is only half loaded, so fifth speed is fine.', 'Watch the snow go through both stages.', 16, 14, ['augL', 'impeller', 'chute', 'deflector'], SIDE, [-4, 23, 20], { drive: 1, gear: 5, depth: 5, type: 0 }),
  S('Aim the chute', 'With both levers held, the drive lever locks the auger lever down. That frees your right hand to turn the chute and tilt the deflector. Throw downwind, and never towards people, cars or windows.', 'Watch the chute swing and the throw get shorter, then longer.', 16, 5, ['chuteLever', 'deflLever', 'chute', 'deflector'], [112, 78, 104], [-10, 30, 34], { yaw: u => -35 + 105 * Math.sin(Math.min(1, u * 1.25) * Math.PI) ** 2, defl: u => u > .7 ? .12 + .6 * Math.sin((u - .7) / .3 * Math.PI) : .12 }),
  S('Deep, wet snow', 'Ten inches of heavy snow is several times the weight per foot. Release the drive lever, drop to first speed, then carry on. Wet snow also packs onto the auger. If it stops feeding, let go of both levers, switch off, take the key and clear it with the tool.', 'Watch wet snow build up on the auger.', 16, 16, ['speedLever', 'augL', 'impeller'], [74, 40, 74], [-2, 17, 18], { cake: [.85, .05, .8], gear: 1, depth: 10, type: 2, yaw: -35, defl: .12 }),
  S('The plow pile', 'The ridge at the end of a driveway is dense and full of ice. Taking the full width would overload the engine, so take half-width bites in first speed. This is where shear bolts usually break.', 'Watch the load: half a bite already works the engine hard.', 14, 8, ['augL', 'gearbox', 'bolts'], [60, 34, 78], [0, 12, 14], { depth: 15, type: 3, bite: .5 }),
  S('Run it clear and stop', 'Back away, then let the auger run for a few minutes so leftover snow is thrown out instead of freezing the impeller solid. Release both levers, switch off and take the key.', 'Watch the last snow leave the chute.', 13, 4, ['impeller', 'controls', 'tank'], SIDE, ST, { cake: [.06, .05, .58], drive: 0, depth: 0, bite: 1, auger: [0, .6, .61], run: [0, .82, .92], key: [0, .94, 1] }),
] },
{ id: 'stick', name: 'Stick in the chute', view: 'cut', base: { run: 1, auger: 1, drive: 1, gear: 2, depth: 8, type: 1, stick: 0, cake: .2 }, steps: [
  S('A branch under the snow', 'You are clearing eight inches of settled snow and cannot see the branch lying in it. This is why it pays to walk the driveway before the first storm.', 'Watch the snow in front of the auger.', 9, 1, ['augL', 'impeller', 'chute'], [78, 44, 74], [0, 14, 14], { stick: [1, .1, 1] }),
  S('It jams', 'The auger pulls the branch to the center and the impeller drives it up into the chute, where it wedges. The impeller stops dead, but the engine is still pulling, so the belt slips and burns.', 'Watch the impeller stop while the engine pulley keeps turning.', 9, .2, ['impeller', 'impBelt', 'chute'], [62, 34, 56], [1, 15, 11], { stick: [3, 0, .35], jam: [1, .34, .35], pack: [1, .35, .9] }),
  S('Let go of both levers', 'The auger belt goes slack and the wheels stop. Do this straight away: a slipping belt overheats and glazes quickly.', 'Watch the front belt go slack.', 7, .1, ['augerLever', 'driveLever', 'impBelt', 'impIdler'], [70, 52, 24], [0, 20, -4], { auger: [0, .3, .31], drive: [0, .3, .31] }),
  S('Engine off, key out, wait', 'Switch off and pull the key. Wait at least 10 seconds for everything to stop. Then pull the boot off the spark plug and keep it away from the plug, because you are about to work around the impeller.', 'Watch the key and the spark plug boot come off.', 11, .3, ['controls', 'boot', 'plug', 'muffler'], [44, 48, -40], [1, 21, -1], { run: [0, .05, .2], key: [0, .25, .4], boot: [0, .65, .85] }),
  S('Clear it with the tool', 'Unclip the clean-out tool. Never use your hands: this is how most snow blower injuries happen. Stand clear of the opening and push the packed snow loose from the top. The impeller can still jump when the jam lets go, even with the engine off.', 'Watch the tool work. No hand goes in.', 14, 3, ['tool', 'chute', 'impeller'], [58, 56, 54], [1, 25, 11], { tool: [1, 0, .22], stab: u => u > .25 && u < .95 ? 1 : 0, pack: [0, .3, .85], stick: [3.5, .5, .9] }),
  S('Lever the branch out', 'Once the snow is gone the branch is loose. Hook it with the tool and work it up and out of the top. If it will not move, stop. Take the chute off or get a dealer to do it rather than reaching in.', 'Watch the branch come out of the top of the chute.', 11, 2, ['tool', 'deflector', 'chute'], [70, 62, 62], [2, 28, 11], { stick: [6, .1, .95], jam: 0, tool: [0, .7, 1] }),
  S('Check for damage', 'Look at the impeller blades, both augers and all four shear bolts. If a blade is bent or the machine shook, do not run it until it is repaired.', 'Watch the parts to inspect.', 9, 1, ['impeller', 'bolts', 'augL', 'augR'], [40, 26, 62], [0, 10, 14], {}),
  S('Back to work', 'Boot on, key in, start up. Try the auger for a moment with nothing in front of it, and listen. If it sounds normal, carry on.', 'Watch snow flow through a clear chute again.', 12, 2, ['boot', 'impeller', 'chute'], SIDE, [0, 17, 10], { boot: [1, 0, .15], key: [1, .15, .22], run: [1, .25, .4], auger: [1, .5, .51], drive: [1, .65, .66], depth: 8 }),
] },
{ id: 'shear', name: 'Broken shear bolt', view: 'closed', base: { run: 1, auger: 1, drive: 1, gear: 1, depth: 5, type: 3, bite: 1, ice: 0, cake: .4 }, steps: [
  S('A lump of plow ice', 'There is a frozen lump inside the pile. The left auger is about to hit it. Each auger is joined to its shaft by one weak bolt.', 'Watch the ice near the left auger, on the right of this view.', 8, 1, ['augL', 'bolts', 'gearbox'], [26, 34, 74], [2, 9, 18], { ice: [1, 0, .95] }),
  S('The bolt snaps', 'The ice wedges the auger against the housing. Force on the shaft shoots up, and at about 140 ft-lb the bolt breaks. A cheap bolt has just saved the gearbox. The auger tube is shown see-through so you can see inside.', 'Watch the graph hit the limit and drop.', 9, .1, ['bolts', 'gearbox', 'augL'], [17, 30, 45], [3, 7, 20], { drive: 0, depth: 2.5, peek: 1, jamA: u => u < .45 ? u / .45 : 0, shear: [1, .449, .45] }),
  S('How you notice', 'The engine sounds fine, but one auger stands still while its shaft spins inside it. That side leaves a strip of snow behind. If the auger and impeller both stop throwing, check the two impeller bolts instead.', 'Watch the red line on the shaft turn while the left auger does not.', 10, .5, ['augL', 'augR', 'bolts'], [14, 32, 54], [1, 8, 20], {}),
  S('Make it safe', 'Release both levers and wait for the auger to stop. Switch off, take the key out, and pull the boot off the spark plug. Only now go to the front of the machine.', 'Watch the key and the boot.', 10, .5, ['controls', 'boot', 'plug'], [44, 48, -40], [1, 21, -1], { auger: [0, .1, .11], run: [0, .25, .35], key: [0, .4, .52], boot: [0, .7, .88], align: [1, .15, .3], depth: 0 }),
  S('Clear the ice, drive out the pieces', 'Knock the ice away with the clean-out tool. Turn the auger until its hole lines up with the hole in the shaft, then tap out what is left of the old bolt with a punch.', 'Watch the broken pieces drop out.', 12, 4, ['bolts', 'augL'], [12, 17, 42], [4, 9, 20], { ice: [2, 0, .25], cake: [0, .02, .25], punch: [1, .3, .75], bits: [1, .45, .8], peek: 1 }),
  S('Fit the new bolt', 'Slide in a new 1/4-20 shear bolt and tighten its lock nut firmly. The bag of parts that came with the machine includes spares. Never use an ordinary hardware-store bolt: it will not break, and the gearbox will.', 'Watch the bolt go through the tube and shaft, then the nut.', 12, 4, ['bolts'], [12, 16, 40], [4, 8.4, 20], { punch: 0, fresh: [1, .05, .5], nut: [1, .5, .9] }),
  S('Test it', 'Boot on, key in, start. Squeeze the auger lever with nothing in front. Both sides should turn together. Put a new spare in the tool box.', 'Watch both augers turn.', 10, 1, ['augL', 'augR', 'bolts'], [14, 30, 70], [0, 9, 18], { boot: [1, 0, .15], key: [1, .15, .25], run: [1, .28, .42], shear: 0, peek: 0, align: [0, .5, .51], auger: [1, .52, .53] }),
] },
{ id: 'oil', name: 'Oil change', view: 'cut', base: { run: 1, dark: 1, depth: 0 }, steps: [
  S('Warm it up', 'Run the engine for a few minutes outdoors, on level ground. Warm oil runs out faster and carries the dirt with it.', 'Watch the dark, used oil in the bottom of the engine.', 8, 4, ['crankcase', 'dipstick', 'drain'], [46, 40, -44], [2, 18, -3], {}),
  S('Make it safe', 'Switch off, key out, boot off the spark plug. Keep clear of the muffler, which stays hot enough to burn you for a long time.', 'Watch the key and the boot.', 9, 1, ['controls', 'boot', 'muffler'], [48, 46, -38], [1, 21, -1], { run: [0, .05, .2], key: [0, .3, .45], boot: [0, .6, .8] }),
  S('Drain the old oil', 'Put a pan under the drain tube and clean around the plug. Loosen the filler cap so air can get in, then unscrew the drain plug. If you cannot reach it, the wheel on that side comes off.', 'Watch the oil level fall.', 14, 10, ['drain', 'dipstick'], [42, 26, -46], [4, 13, -6], { pan: [1, 0, .15], dip: [1, .15, .3], drainOut: [1, .3, .42], flow: u => u > .42 && u < .97 ? 1 : 0, oil: [0, .43, .97] }),
  S('Refit the drain plug', 'Check the washer, start the thread by hand and tighten the plug until it is snug. Do not lean on it: the thread is soft aluminum. Wipe up any drips.', 'Watch the plug go back in.', 8, 2, ['drain'], [30, 26, -38], [5, 15, -7], { drainOut: [0, .2, .75], pan: [0, .85, 1], dark: 0 }),
  S('Pour in new 5W-30', 'SAE 5W-30 is right below freezing. Pour in about 14 ounces, wait a minute and then check. The manuals disagree on the total, so do not empty in a whole quart. Trust the dipstick.', 'Watch the clean oil rise.', 13, 4, ['dipstick', 'crankcase'], [36, 42, -34], [4, 21, -4], { bottle: [1, 0, .18], pour: u => u > .2 && u < .9 ? 1 : 0, oil: [14, .22, .9], dip: 1 }),
  S('Check, then top up', 'Wipe the dipstick, put it back, pull it out and read it. Add a little at a time until the oil reaches the upper mark, FULL, and stop there. Too much oil foams and blows out through the breather.', 'Watch the oil mark on the dipstick.', 12, 4, ['dipstick'], [23, 32, -20], [5.6, 24, -4.4], { bottle: 0, dip: u => u < .2 ? 1 - u * 5 : u < .4 ? 0 : Math.min(1, (u - .4) * 5), oil: [20, .6, .95] }),
  S('Run and recheck', 'Cap on, boot on, key in. Run it for a minute, look for drips, switch off and check the level again. Take the old oil to a recycling point. Next change: after 25 hours or one year, whichever comes first.', 'Watch the clean oil in the engine.', 10, 3, ['crankcase', 'drain', 'dipstick'], [46, 40, -44], [2, 18, -3], { dip: [0, 0, .15], boot: [1, .15, .28], key: [1, .28, .36], run: [1, .4, .52] }),
] },
{ id: 'plug', name: 'Spark plug', view: 'cut', base: { run: 1, foul: 1, isNew: 0 }, steps: [
  S('Signs of a bad plug', 'Hard starting, stumbling and black smoke. A sooty plug misses some of its sparks, so fuel goes through unburned. Replace it at the start of each season or every 100 hours, before it gets this far. The chute is hidden here so you can see the engine.', 'Watch some strokes fire orange and some miss.', 11, 1, ['plug', 'piston', 'crank'], [22, 28, 42], [3.5, 20.5, 0], {}),
  S('Stop and let it cool', 'Switch off and take the key. Wait until the engine is cool enough to touch. Unscrewing a plug from a hot aluminum head can strip the thread.', 'Watch the key come out.', 8, 20, ['controls', 'muffler', 'plug'], [48, 46, -38], [1, 21, -1], { run: [0, .05, .2], key: [0, .35, .5] }),
  S('Pull off the boot', 'Twist it a little and pull on the rubber boot, not the wire. Brush or blow away the dirt around the plug so none falls into the cylinder.', 'Watch the boot slide off the plug.', 8, 1, ['boot', 'plug'], [32, 34, 26], [8, 22, 0], { boot: [0, .2, .7] }),
  S('Unscrew the old plug', 'Use a 13/16-inch spark plug socket and turn it counterclockwise. If it feels gritty, turn it back a little and try again.', 'Watch the wrench turn and the plug wind out.', 11, 2, ['plug', 'head'], [30, 34, 26], [9, 22.5, 0], { wrench: u => u < .15 ? u / .15 * .5 : u < .8 ? .5 : .5 + (u - .8) * 2.5, plugOut: [1, .18, .95] }),
  S('Compare and set the gap', 'Old plug on the left, new F6RTC on the right. Slide a 0.030-inch feeler gauge into the gap. It should drag slightly. Bend only the outer electrode to adjust it.', 'Watch the gauge slide into the gap.', 11, 3, ['plug'], [21, 28, 14], [11.4, 24.6, 0], { wrench: 0, compare: [1, 0, .25], isNew: [1, .02, .03] }),
  S('Screw in the new plug', 'Start it by hand for several turns so it cannot cross-thread. When it seats, tighten another 1/4 turn with the socket. That is about 15 to 18 ft-lb.', 'Watch the new plug wind in.', 11, 2, ['plug', 'head'], [30, 34, 26], [9, 22.5, 0], { compare: [0, 0, .12], plugOut: [0, .12, .75], wrench: u => u < .55 ? 0 : u < .92 ? .5 : 0 }),
  S('Boot on and start', 'Push the boot on until it clicks. Put the key in and start the engine. It should run evenly, with a spark on every cycle.', 'Watch every power stroke fire.', 11, 1, ['boot', 'plug', 'piston'], [22, 28, 42], [3.5, 20.5, 0], { boot: [1, 0, .2], key: [1, .22, .3], foul: 0, run: [1, .36, .5] }),
] },
{ id: 'try', name: 'Drive it yourself', view: 'cut', free: true, base: { run: 1, auger: 1, drive: 1, gear: 3, depth: 8, type: 1, yaw: -80, lights: 0 }, steps: [
  S('You have the levers', 'Clear the yard your way. Hold the arrows on the picture to steer. Snow lands where the chute points and piles up there, so keep it off the part you still have to clear.', '', 1e9, 0, ['augL', 'impeller', 'chute'], [112, 108, 92], [-46, 8, 10], {}),
] },
];
for (const c of CHAPTERS) { let t = 0, j = 0; for (const s of c.steps) { s.t0 = t; s.j0 = j; t += s.dur; j += s.job; } c.dur = t; }

/** State of every control and part at time t of a chapter. */
export function stateAt(c, t) {
  const s = { ...DEFAULTS, ...c.base };
  for (const q of c.steps) { if (q.t0 > t && q !== c.steps[0]) break; const u = clamp((t - q.t0) / q.dur), a = q.a;
    for (const k in a) { const v = a[k]; if (typeof v === 'function') s[k] = v(u); else if (Array.isArray(v)) { const f = clamp((u - v[1]) / Math.max(1e-4, v[2] - v[1])); s[k] = s[k] + (v[0] - s[k]) * (f * f * (3 - 2 * f)); } else s[k] = v; } }
  if (c.id === 'snow') { const u = t / c.steps[0].dur; s.choke = u < .62 ? 1 : clamp(1 - (u - .62) / .25); s.cord = u < .93 ? 1 : 0; }
  return s;
}
export const stepAt = (c, t) => { let k = 0; c.steps.forEach((s, i) => { if (t >= s.t0 - 1e-6) k = i; }); return k; };

/** Sampled traces for the graph, with fuel added up over the real job minutes. */
export function trace(c, n = 700) {
  const o = { n, t: [], p: [], y: [], fuel: [], oil: [] }; let f = 0;
  for (let i = 0; i < n; i++) { const t = c.dur * i / (n - 1), s = stateAt(c, t), q = c.steps[stepAt(c, t)], r = solve(s); f += r.gph * (c.dur / (n - 1)) * q.job / q.dur / 60; o.t.push(t); o.p.push(r.p); o.fuel.push(f); o.y.push(c.id === 'shear' ? r.augTq : c.id === 'oil' ? s.oil : c.id === 'plug' ? r.rpm * (s.foul && s.run > .9 ? 1 + .09 * Math.sin(t * 9) * Math.sin(t * 5.3) : 1) : r.hp); }
  return o;
}

/** Whole-driveway estimate: best speed that keeps the engine at or under 90% load. */
export function estimate({ L, W, depth, type, price }) {
  const layers = Math.max(1, Math.ceil(depth / 20)), d = depth / layers; let gear = 1, bite = 1, r;
  const run = (g, b) => solve({ ...DEFAULTS, run: 1, auger: 1, drive: 1, gear: g, depth: d, type, bite: b });
  for (let g = 5; g >= 1; g--) { r = run(g, 1); gear = g; if (r.demand <= .9) break; }
  while (r.demand > .9 && bite > .3) { bite -= .05; r = run(1, bite); }
  const passes = Math.ceil(W * 12 / (22 * bite)) * layers, moving = 1.2 * passes * L / (MPH[gear] * 88), turns = passes * 12 / 60, idle = solve({ ...DEFAULTS, run: 1 }), other = turns + 6;
  const gal = moving / 60 * r.gph + other / 60 * idle.gph; return { gear, bite, layers, passes, minutes: moving + other, gal, cost: gal * price, load: r.demand, tank: gal / TANK, tons: L * W * depth / 12 * SNOW[type].rho * .0624 / 2000 };
}
