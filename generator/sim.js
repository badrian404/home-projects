// Deterministic simulation of one generator session: pull start, voltage build-up, loads, cool-down.
// Ratings (6,250 W / 8,500 W / 26 A at 240 V / 7.5 gal / 11 h at half load) come from the operator's manual and
// product page. Appliance watts come from the manual's reference guide. Everything marked "est" is an estimate.
export const DT = .1, AMB = 50, RATED = 6250, SURGE = 8500, TANK = 7.5;
// id, name, running W, starting W, leg (0, 1, or 2 = both, a 240 V load), chart group
export const LOADS = [
  ['fridge', 'Refrigerator', 550, 1350, 0, 'cold'], ['fan', 'Furnace fan, 1/2 hp', 800, 2350, 1, 'fan'],
  ['lights', 'Five 75 W light bulbs', 375, 375, 1, 'small'], ['laptop', 'Laptop', 250, 250, 1, 'small'],
  ['sump', 'Sump pump, 1/3 hp', 1140, 2850, 0, 'sump'], ['well', 'Well pump, 1/3 hp', 575, 1440, 2, 'cold2'],
  ['tv', 'Plasma TV, 50 in', 500, 500, 0, 'small'], ['micro', 'Microwave, 1,000 W', 1000, 1000, 1, 'heat'],
  ['ac', 'Window AC, 10,000 BTU', 1000, 2100, 0, 'cold2'], ['heatA', 'Space heater A', 1500, 1500, 1, 'heat'], ['heatB', 'Space heater B', 1500, 1500, 0, 'heat'],
].map(([id, name, run, start, leg, grp]) => ({ id, name, run, start, leg, grp }));
export const GROUPS = [['cold', 'Refrigerator'], ['fan', 'Furnace fan'], ['sump', 'Sump pump'], ['small', 'Lights, electronics'], ['cold2', 'Well pump and AC'], ['heat', 'Microwave, heaters']];
export const gph = x => .38 + .60 * x;       // .68 gal/h at half load is 7.5 gal over 11 h; the slope is est
export const MODES = ['Stopped', 'Being pulled', 'Running on choke', 'Running', 'Shut down'];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function script(cruise) {
  const c = 300 + cruise * 60, h = c + 180;
  return { valve: 20, choke: 26, sw: 30, pull1: 37, pull2: 41, half: 60, open: 85, first: 150, storm: 200, cruise: 300, heavy: c, shed: h, cool: h + 16, off: h + 78, shut: h + 84, end: h + 480,
    loads: [[150, 'fridge', 1], [200, 'fan', 1], [225, 'lights', 1], [240, 'laptop', 1], [262, 'sump', 1], [c, 'micro', 1], [c + 25, 'well', 1], [c + 50, 'tv', 1],
      [h, 'micro', 0], [h + 2, 'well', 0], [h + 4, 'tv', 0], [h + 6, 'sump', 0], [h + 8, 'fan', 0], [h + 10, 'laptop', 0], [h + 12, 'lights', 0], [h + 14, 'fridge', 0]] };
}
export const KEYS = ['rpm', 'thr', 'choke', 'valve', 'sw', 'rope', 'fire', 'volt', 'field', 'want', 'out', 'pct', 'a1', 'a2', 'brk', 'heatB', 'burn', 'used', 'tank', 'headT', 'oilT', 'exT', 'mufT', 'staT', 'co', 'mode', 'smoke', 'why'];

export function simulate(o = {}) {
  const T = script(o.cruise ?? 5), n = Math.ceil(T.end / DT), user = [...(o.events || [])].sort((a, b) => a.t - b.t);
  const S = Object.fromEntries(KEYS.map(k => [k, new Float32Array(n)])); S.w = LOADS.map(() => new Float32Array(n));
  // Once you touch an appliance yourself, the script stops switching it on. It still switches it off at the end.
  const ev = [...T.loads.filter(([t, k, v]) => !v || !user.some(e => e.k === k && e.t <= t)).map(([t, k, v]) => ({ t, k, v })), ...user].sort((a, b) => a.t - b.t);
  const on = LOADS.map(() => -1), flag = {}, marks = { valve: T.valve, first: T.first, storm: T.storm, cruise: T.cruise, heavy: T.heavy, shed: T.shed, cool: T.cool, off: T.off, pull: 34 };
  let w = 0, thr = 1, E = 0, sag = 0, bowl = 0, prime = 0, fire = 0, tank = TANK * (o.fill ?? 1), used = 0, brk = 0, h1 = 0, h2 = 0, co = 0, why = 0, ei = 0;
  let headT = AMB, oilT = AMB, exT = AMB, mufT = AMB, staT = AMB, coHot = 0; const J = .3, H = .01;
  for (let i = 0; i < n; i++) {
    const t = i * DT;
    while (ei < ev.length && ev[ei].t <= t) { const e = ev[ei++], k = LOADS.findIndex(l => l.id === e.k); if (k >= 0) { if (e.v ? on[k] < 0 : true) on[k] = e.v ? t : -1; } else if (e.k === 'reset') { brk = 0; h1 = h2 = 0; for (let q = 0; q < on.length; q++) if (on[q] >= 0) on[q] = t + q * .8; } else flag[e.k] = e.v; }
    const valve = t >= T.valve && t < T.shut ? 1 : 0, swOn = t >= T.sw && t < T.off;
    const choke = flag.choke ? 1 : t < T.choke ? 0 : t < T.half ? clamp((t - T.choke) / .6) : t < T.open ? 1 - .5 * clamp((t - T.half) / .8) : .5 - .5 * clamp((t - T.open) / .8);
    if (flag.empty && tank > .001) tank = 0;
    const pull = [T.pull1, T.pull2].find(p => t >= p && t < p + .7), tq = pull !== undefined && !fire ? 1 : 0;
    const slowPull = t > 34 && t < 36 ? .25 * Math.sin((t - 34) / 2 * Math.PI) : 0;
    const back = [T.pull1, T.pull2].find(p => t >= p + .7 && t < p + 2);
    const rope = pull !== undefined ? clamp((t - pull) / .6) : back !== undefined ? clamp(1 - (t - back - .7) / 1.3) : slowPull;
    let P = 0, want = 0, S0 = 0, leg = [0, 0], amp = [0, 0];
    const live = !brk && E > 60, dim = Math.min(1, (E / 235) ** 2);     // low volts, less power
    LOADS.forEach((l, k) => {
      let p = 0; if (on[k] >= 0 && t >= on[k]) { const s = t - on[k], x = l.start > l.run ? Math.max(0, 1 - (s / .8) ** 2) : 0; p = (l.run + (l.start - l.run) * x) * dim; want += p; if (live) { S0 += (l.start - l.run) * x; } else { p = 0; if (on[k] < t && !live && w > 50) on[k] = Math.max(on[k], t); } }
      S.w[k][i] = p; P += p; if (l.leg === 2) { leg[0] += p / 2; leg[1] += p / 2; } else leg[l.leg] += p;
    });
    for (let q = 0; q < DT / H - .5; q++) {
      const rpm = w * 9.549;
      bowl = clamp(bowl + (valve && tank > 0 ? H / 3 : 0) - (fire ? H / 14 : 0) * (valve && tank > 0 ? 0 : 1));
      if (tq) prime += w / 6.283 * H * bowl * (choke > .4 || headT > 120 ? 1 : .15);
      const stop = why || !swOn || bowl <= 0;
      if (!fire && !stop && prime > 6.5 && rpm > 300 && t < T.off) { fire = 1; marks.fire ??= t; }
      if (fire && (stop || rpm < 500 && t - marks.fire > 1.5)) { fire = 0; if (!why && swOn) why = bowl <= 0 ? 3 : 5; marks.dead ??= t; prime = 0; }
      const mix = choke > .7 && headT > 170 ? .42 : 1 - .18 * choke * (headT > 120 ? 1 : 0);
      const gov = clamp((3775 - rpm) / 250); thr += (gov - thr) * H / .11;
      const x = rpm / 3600, tmax = 29.5 * clamp(1.12 * x + .25, 0, 1.03) * mix;
      const fric = w > .5 ? 1.6 + 1.4 * x * x : w > 0 ? 1 : 0;
      const Pel = P * (1 - sag) ** 2;
      const load = w > 20 ? (Pel / .87 + 90 * (E / 240) ** 2) / w : 0;
      w = Math.max(0, w + H / J * (fire * thr * tmax + tq * 27 * clamp(1 - rpm / 900) - fric - load));
      const vt = 240 * Math.min(1.0, rpm / 3390) * (rpm > 1100 ? 1 : rpm / 1100 * .4);         // AVR backs the volts off when the engine drags
      E += H * (8 * (E + 4 * x) * (vt - E) / 240); E = Math.max(E, 4.5 * x); if (w < 1) E = 0;
      sag += ((.30 * S0 / 3000) - sag) * H / .06;
      for (const L of [0, 1]) { const a = (brk ? 0 : leg[L] / 120); amp[L] = a; const d = H * ((a / 30) ** 2 - 1.02) / 45; if (L) h2 = Math.max(0, h2 + d); else h1 = Math.max(0, h1 + d); }
      if (!brk && Math.max(h1, h2) >= 1) { brk = 1; marks.trip ??= t; }
    }
    const rpm = w * 9.549, x = P / RATED, sp = rpm / 3600;
    const burn = fire ? gph(x) * clamp(sp, .3, 1.1) * (1 + .35 * choke) : 0; used += burn * DT / 3600; tank = Math.max(0, tank - burn * DT / 3600);
    if (fire && tank <= 0 && !flag.empty) { flag.empty = 1; }
    const go = (cur, tgt, tau) => cur + (tgt - cur) * DT / tau, cl = .35 + .65 * sp;
    headT = go(headT, fire ? 300 + 110 * x : AMB, fire ? 95 : 420); oilT = go(oilT, fire ? 170 + 55 * x : AMB, fire ? 260 : 700);
    exT = go(exT, fire ? 860 + 330 * x : Math.max(AMB, headT * .8), fire ? 4 : 25); mufT = go(mufT, fire ? 480 + 300 * x : AMB, fire ? 60 : 210); staT = go(staT, AMB + 25 * sp + 130 * x * x + 20 * x, fire ? 170 : 420);
    // CO: outdoors it blows away. In a closed two-car garage (120 m3, no wind) about 2,000 g/h builds up. est
    if (flag.garage) co += (fire ? 2000 * (.7 + .5 * x) / 3600 * DT / 120 / 1.165e-3 : 0) - co * DT / 5400; else co += ((fire ? 4 : 0) - co) * DT / 8;
    coHot = co > 400 ? coHot + DT : 0;
    if (!why && fire && o.guard && (co >= 800 || coHot > 600)) { why = 1; marks.co ??= t; }
    if (!why && fire && flag.oil) { why = 2; marks.oil ??= t; }
    const mode = fire ? (choke > .05 ? 2 : 3) : tq || slowPull ? 1 : why || t >= T.off ? 4 : 0;
    const smoke = fire ? .10 + .5 * choke * (headT < 170 ? .6 : 1.2) + .12 * clamp(1 - (t - marks.fire) / 25) + (P > SURGE * .9 ? .3 : 0) : 0;
    const V = { rpm, thr: fire ? thr : rpm > 5 ? thr : 1, choke, valve, sw: +swOn, rope, fire, volt: E * (1 - sag), field: rpm > 200 && E > 20 ? E / 240 * (.9 + 1.3 * x) : 0, want, out: P * (E / 240 > .3 ? 1 : 0), pct: x * 100, a1: amp[0], a2: amp[1], brk, heatB: Math.max(h1, h2), burn, used, tank, headT, oilT, exT, mufT, staT, co, mode, smoke, why };
    for (const k of KEYS) S[k][i] = V[k];
  }
  S.n = n; S.dur = (n - 1) * DT; S.marks = marks; S.T = T; S.cum = new Float64Array(n); S.g = Object.fromEntries(GROUPS.map(([k]) => [k, new Float32Array(n)]));
  for (let i = 0, e = 0; i < n; i++) { e += S.out[i] * DT / 3.6e6; S.cum[i] = e; LOADS.forEach((l, k) => S.g[l.grp][i] += S.w[k][i]); }
  return S;
}
// Four-stroke geometry for a crank angle in degrees over 720. 0 = top dead centre at the start of intake.
export const R = 1.3, ROD = 4.6;
export function engineAt(a) {
  a = ((a % 720) + 720) % 720; const r = a * Math.PI / 180, lift = (s, e) => { let q = a; if (q < s) q += 720; return q > s && q < e ? Math.sin((q - s) / (e - s) * Math.PI) ** 2 : 0; };
  const pin = R * Math.cos(r) + Math.sqrt(ROD * ROD - (R * Math.sin(r)) ** 2);
  return { a, pin, stroke: Math.floor(a / 180), inl: lift(705, 720 + 225), exl: lift(495, 735), spark: a > 336 && a < 352 };
}
export function pressure(a, load) {            // relative cylinder pressure, est
  a = ((a % 720) + 720) % 720; const e = engineAt(a), c = (R + ROD - e.pin) / (2 * R), v = 1 / 8.5 + c * (1 - 1 / 8.5);
  if (a < 200) return .9 - .3 * (1 - load); if (a < 360) return (.55 + .45 * load) * v ** -1.28;
  if (a < 505) return (.55 + .45 * load) * v ** -1.28 * (1 + (1.0 + 1.6 * load) * clamp((a - 352) / 26)); return 1 + .8 * clamp((540 - a) / 40) * load;
}
