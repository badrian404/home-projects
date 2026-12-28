// Deterministic simulation of the oil boiler, its controls, four heating zones, the tankless coil and two oil tanks.
// Ratings come from the boiler plate and the manuals, control settings from the owner. "est" marks an estimate.
export const DT = .5, HV = 140000, EFF = 178000 / 210000;            // Btu per gallon and output/input, boiler manual table 7.1
export const gph = psi => 1.25 * Math.sqrt(psi / 100);                // 1.25 nozzle, rated at 100 psi, run at 150 psi
export const VOD = 15, TFI = 15, CARRY = 10, MOD = 15, RECYCLE = 60;  // TFI and recycle: control manual. Other delays are programmable, est
export const STATES = ['Standby', 'Valve-on delay', 'Trial for ignition', 'Ignition carryover', 'Run', 'Motor-off delay', 'Recycle wait', 'Lockout', 'Hard lockout'];
// name, heat loss Btu/h per F, heat stored Btu per F, baseboard output Btu/h at 180 F water, loop resistance, loop water gal, night and day thermostat. All est
export const ZONES = [
  { id: 'z0', name: 'First floor', ua: 400, c: 8000, bb: 52000, k: .30, gal: 4.4, night: 63, day: 68, t0: 66 },
  { id: 'z1', name: 'Garage', ua: 280, c: 5600, bb: 20000, k: .34, gal: 2.6, night: 46, day: 50, t0: 49 },
  { id: 'z2', name: 'Second floor', ua: 310, c: 6200, bb: 40000, k: .36, gal: 4, night: 63, day: 68, t0: 66 },
  { id: 'z3', name: 'Master bedroom', ua: 145, c: 2900, bb: 20000, k: .38, gal: 2.8, night: 62, day: 66, t0: 65 },
];
export const GROUPS = [['z0', 'First floor'], ['z1', 'Garage'], ['z2', 'Second floor'], ['z3', 'Master bedroom'], ['dhw', 'Hot tap water'], ['loss', 'Boiler losses']];
export const ELEC = [['motor', 'Burner motor'], ['ign', 'Igniter'], ['circ', 'Circulator'], ['ctl', 'Controls and valves']];
export const TB = 330, TS = 275, H = 44, CROSS = 43.2, FULL = 41.5;   // front tank, back tank, height; crossover and whistle heights est
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// A 44 x 27 in. upright tank: flat sides with half-round top and bottom. Share of the tank filled for a depth in inches.
const R = 13.5, AREA = 27 * 17 + Math.PI * R * R;
const seg = d => { d = clamp(d, 0, R); return R * R * Math.acos(1 - d / R) - (R - d) * Math.sqrt(Math.max(0, 2 * R * d - d * d)); };
export const fillAt = h => { h = clamp(h, 0, H); return (seg(h) + 27 * clamp(h - R, 0, 17) + (h > 30.5 ? Math.PI * R * R / 2 - seg(H - h) : 0)) / AREA; };
const TAB = Array.from({ length: 1001 }, (_, i) => { let a = 0, b = H; for (let q = 0; q < 26; q++) { const m = (a + b) / 2; fillAt(m) < i / 1000 ? a = m : b = m; } return a; });
export const depth = f => { const x = clamp(f) * 1000, i = Math.min(999, Math.floor(x)); return TAB[i] + (TAB[i + 1] - TAB[i]) * (x - i); };

// The thin bottom line: slow flow in proportion to the height difference, gal/min per inch. Pipe size and oil thickness alone suggest
// about 0.02 for 3/8 in. copper. It is set to 0.05 so the tanks level off in a few hours, as the owner sees on the real ones.
export const LEVEL = .05;
// The smart gauge measures the front tank's depth and is set up to report both tanks as if they stood at that level.
export const gauge = h1 => fillAt(h1) * (TB + TS);
export function settle(v1, v2, hours = 10, k = 1) {
  const o = []; for (let m = 0; m <= hours * 60; m++) { const d1 = depth(v1 / TB), d2 = depth(v2 / TS); o.push([m / 60, d1, d2, gauge(d1), v1 + v2]); const q = LEVEL * k * (d2 - d1); v1 += q; v2 -= q; } return o;
}

// Taco 007 curve (about 10 ft at no flow, 22 gpm wide open, est) against whichever zone loops are open.
// Every valve you can turn: id, name, group, part it belongs to, normal opening (0 to 1). Sizes and flow rates are est.
const each = (id, f, g, p, d) => ZONES.map((z, k) => [id + k, f(z.name), g, typeof p === 'string' ? p : p(k), d]);
export const VALVES = [
  ['o0', 'Oil valve at the filter', 'Oil', 'filter', 1], ['fd', 'Dirt in the filter cartridge', 'Oil', 'filter', .15], ['o1', 'Front tank valve', 'Oil', 'tv1', 1], ['o2', 'Back tank valve', 'Oil', 'tv2', 1],
  ['bd', 'Boiler drain', 'Taps that spill', 'retmain', 0], ...each('p', n => `${n} flushing tap`, 'Taps that spill', 'returns', 0), ['hd', 'Hot water drain', 'Taps that spill', 'hotdrain', 0], ['rv', 'Relief valve test lever', 'Taps that spill', 'relief', 0],
  ...each('s', n => `${n} supply valve`, 'Heating pipes', 'manifold', 1), ['sy', 'Second floor supply, upper yellow valve', 'Heating pipes', 'manifold', 1], ...each('r', n => `${n} return valve`, 'Heating pipes', 'returns', 1), ...each('h', n => `${n} zone valve, opened by hand`, 'Heating pipes', k => 'zv' + k, 0),
  ['cm', 'Main cold water valve', 'House water', 'fill', 1], ['cf', 'Fill valve to the boiler', 'House water', 'fill', 1], ['cc', 'Cold water to the coil', 'House water', 'fill', 1], ['mixT', 'Mixing valve setting', 'House water', 'mix', 120], ['shower', 'Shower tap', 'House water', 'hotpipe', 0],
].map(([id, name, group, part, def]) => ({ id, name, group, part, def }));
export const VDEF = Object.fromEntries(VALVES.map(v => [v.id, v.def]));
// Free play: what can run on hot water upstairs, and how much hot water each takes, gal/min. All est
export const FIX = [['shower', 'Shower 1', 2], ['shower2', 'Shower 2', 2], ['wash', 'Washing machine', 3], ...[1, 2, 3, 4, 5].map(k => ['sk' + k, 'Sink ' + k, 1])].map(([id, name, q]) => ({ id, name, q }));
export const WASH = ['Off', 'Filling with hot water', 'Washing', 'Rinsing with cold water', 'Spinning'], WASHT = [240, 1020, 1200, 1500];   // when each step of the washing machine ends, s
const series = (...c) => c.some(x => x <= 1e-4) ? 0 : 1 / Math.sqrt(c.reduce((a, x) => a + 1 / (x * x), 0));   // flow capacity of openings in a row
// Share of a zone's normal flow left when its hand valves are partly shut. A ball valve does little until it is more than half closed.
const throttle = (k, ...v) => { const c2 = 1 / ZONES[k].k; let x = 1; for (const o of v) { if (o < .015) return 0; x += c2 * (1 / (16 * o * o) ** 2 - 1 / 256); } return 1 / Math.sqrt(x); };
export const VT = 14.02, TUB = 9.3;                                       // pressure tank size and tub size, gal, est
export const SPOTS = ['p0', 'p1', 'p2', 'p3', 'bd', 'hd', 'tub'];          // places water can land on the floor
const memo = new Map();
function flows(open) {
  const key = open.map(o => Math.round(o * 40)).join(); if (memo.has(key)) return memo.get(key);
  const q = h => open.map((o, i) => o > .02 ? o * Math.sqrt(h / ZONES[i].k) : 0); let a = 0, b = 10;
  for (let n = 0; n < 24; n++) { const h = (a + b) / 2, Q = q(h).reduce((x, y) => x + y, 0); 10 * (1 - Math.min(1, Q / 22) ** 1.5) > h ? a = h : b = h; } const r = q(a); memo.set(key, r); return r;
}
export function coil(Tb, draw, cold = 45, set = 120) {                 // tankless coil plus anti-scald valve
  if (draw <= 0) return { q: 0, tc: Tb, out: set, thru: 0 }; let g = draw, tc = Tb;
  for (let n = 0; n < 12; n++) { const e = 1 - Math.exp(-1925 * Math.sqrt(Math.max(.2, g) / 3.5) / (500 * Math.max(.2, g))); tc = cold + e * (Tb - cold); g = .5 * g + .5 * draw * clamp((set - cold) / Math.max(1, tc - cold)); }
  const out = Math.min(set, cold + (tc - cold) * g / draw); return { q: g * 500 * (tc - cold), tc, out, thru: g };
}
export const KEYS = ['tb', 'iron', 'ret', 'gpm', 'psi', 'stack', 'state', 'timer', 'req', 'call', 'motor', 'ign', 'valve', 'flame', 'circ', 'hold', 'cad', 'draw', 'thru', 'tc', 'tap', 'used', 'h1', 'h2', 'v1', 'v2', 'truck', 'relief', 'oilp', 'out', 'spill', 'power', 'water', 'burnW', 'raw', 'shv', 'sh', 'hd', 'leak', 'feedw', 'floor', 'tub', 'lvl', 'suck', 'qa', 'lev', 'xt', 'feed', 'rvq'];
export const DEFAULTS = { hl: 189, hdf: 19, ll: 167, ldf: 19, outside: 25, oil: 300, drop: 0 };

export function simulate(o = {}) {
  o = { ...DEFAULTS, ...o }; const T = { shower: 900, showerEnd: 1380, first: 1800, all: 4200 }, max = Math.ceil((o.free || 5.2) * 3600 / DT) + 1; // o.free is the length of a free play session in hours: no script, you do everything
  const S = Object.fromEntries(KEYS.map(k => [k, new Float32Array(max)])); S.g = Object.fromEntries(GROUPS.map(([k]) => [k, new Float32Array(max)])); S.e = Object.fromEntries(ELEC.map(([k]) => [k, new Float32Array(max)]));
  S.zv = ZONES.map(() => new Float32Array(max)); S.room = ZONES.map(() => new Float32Array(max)); S.set = ZONES.map(() => new Float32Array(max)); S.zw = ZONES.map(() => new Float32Array(max)); S.zq = ZONES.map(() => new Float32Array(max)); S.want = ZONES.map(() => new Float32Array(max));
  S.pa = new Float32Array(max); S.fon = new Uint8Array(max); S.wash = new Uint8Array(max); S.fl = SPOTS.map(() => new Float32Array(max)); S.lk = SPOTS.map(() => new Float32Array(max));
  const user = [...(o.events || [])].sort((a, b) => a.t - b.t), sc = o.free ? [] : [[T.first, 'z0', ZONES[0].day], [T.all, 'z1', ZONES[1].day], [T.all + 30, 'z2', ZONES[2].day], [T.all + 60, 'z3', ZONES[3].day], [T.shower, 'shower', 1], [T.showerEnd, 'shower', 0]];
  // Once you change a thermostat or tap yourself, the script leaves it alone.
  const ev = [...sc.filter(([t, k]) => !user.some(e => e.k === k && e.t <= t)).map(([t, k, v]) => ({ t, k, v })), ...user].sort((a, b) => a.t - b.t);
  const f = {}, set = ZONES.map(z => z.night), room = ZONES.map(z => z.t0), zw = ZONES.map(() => 82), zv = [0, 0, 0, 0], want = [0, 0, 0, 0], M = o.free ? { free: 1 } : { shower: T.shower, first: T.first, all: T.all };
  let tb = Math.min(o.ll > 0 ? o.ll - o.ldf + .5 : 150, o.hl), iron = tb, b = 0, st = 0, tm = 0, flame = 0, feed = 1, retries = 0, locks = 0, stack = 210, circ = 0, hold0 = -1, used = 0, spill = 0, ei = 0, truck = 0, relief = 0, i = 0, lost = 0, dv = 0, poured = 0, fillT = Infinity, end = Infinity, psi = 15, wT = 0, vol = 12.6, swell = 0, tub = 0; const fl = SPOTS.map(() => 0), P = id => f[id] ?? VDEF[id];
  const h0 = (() => { let a = 0, c = H; for (let q = 0; q < 26; q++) { const m = (a + c) / 2; fillAt(m) * (TB + TS) < o.oil ? a = m : c = m; } return a; })(); let v1 = fillAt(h0) * TB, v2 = fillAt(h0) * TS;
  const RATE = gph(150), OUT = RATE * HV * EFF, h = DT / 3600; const mark = (k, t) => { M[k] ??= t; };
  for (i = 0; i < max; i++) {
    const t = i * DT; while (ei < ev.length && ev[ei].t <= t) { const e = ev[ei++], z = ZONES.findIndex(q => q.id === e.k); if (z >= 0) set[z] = e.v; else if (e.k === 'reset') { if (st === 7) { st = 0; tm = 0; retries = 0; } } else if (e.k === 'hard') { if (st >= 7) { st = 0; tm = 0; locks = retries = 0; } } else if (e.k === 'mop') { fl.fill(0); tub = 0; } else if (e.k === 'truck') { truck = 1; mark('truckU', t); } else { f[e.k] = e.v; if (e.k === 'wash') wT = t; } }
    const pw = !f.power, on1 = P('o1') > .015, on2 = P('o2') > .015, dry = !!f.empty || (on1 ? v1 : 0) + (on2 ? v2 : 0) < 1.5;
    // Thermostats open zone valves. An open valve's end switch is the heat call to the HydroStat.
    let call = 0; const open = ZONES.map((z, k) => { if (room[k] < set[k] - .5) want[k] = 1; else if (room[k] >= set[k] + .3) want[k] = 0; const on = pw && want[k] || (k === 0 && f.stuck); zv[k] = clamp(zv[k] + (on ? DT / 15 : -DT / 5)); if (zv[k] > .95 && pw) call = 1; return Math.max(zv[k], P('h' + k)); });
    // HydroStat: high limit during a heat call, low limit the rest of the time, circulator held until 125 F.
    if (call) { if (tb < o.hl - o.hdf) b = 1; if (tb >= o.hl) { if (b) mark('hl', t); b = 0; } } else { if (o.ll > 0) { if (tb < Math.min(o.ll, o.hl) - o.ldf) b = 1; if (tb >= Math.min(o.ll, o.hl)) b = 0; } else b = 0; }
    const drained = Math.max(0, vol - VT), lvl = clamp(1 - (drained - 17) / 18), low = f.lowwater || lvl < .92; if (low) b = 0; if (!pw) b = 0;
    if (!call) { circ = 0; hold0 = -1; } else { if (hold0 < 0) hold0 = t; if (tb >= 125 || t - hold0 > 900) circ = 1; else if (tb < 115) circ = 0; }
    const run = circ && pw && !f.pump, req = b;
    // GeniSys burner control
    tm += DT; const go = s => { st = s; tm = 0; }; // Oil: what the open valves can pass, against the 1.53 gal/h the pump wants. Starved, the pump loses pressure and the fire goes out.
    const c1 = on1 && v1 > .8 ? 6 * P('o1') ** 2 : 0, c2 = on2 && v2 > .8 ? 6 * P('o2') ** 2 : 0, cap = dry ? 0 : series(c1 + c2, 6 * P('o0') ** 2, 10 * Math.max(0, 1 - P('fd')) ** 1.5), got = Math.min(1, cap / RATE);
    feed = feed < got ? Math.min(got, feed + DT / 1.5) : Math.max(got, feed - DT / 5); const sprays = (st === 2 || st === 3 || st === 4) && feed > .15;
    if (flame && (!sprays || feed < .55)) flame = 0; if (!flame && sprays && feed >= .55 && st <= 3 && !f.spark && tm >= 1) flame = 1;
    const sees = flame && !f.cad;
    if (!pw || f.held && st > 0 && st < 7) { if (st < 7) go(0); flame = 0; }   // holding the button keeps the burner off, control manual table 2
    else if (st === 0) { if (req && !f.held) { go(1); mark('start', t); } }
    else if (st === 1) { if (!req) go(0); else if (tm >= VOD) { go(2); mark('valve', t); } }
    else if (st === 2) { if (!req) go(5); else if (sees) { if (tm >= 1.5) { go(3); mark('flame', t); } } else if (tm >= TFI) { flame = 0; locks++; go(locks >= 3 ? 8 : 7); lost++; } }
    else if (st === 3) { if (!sees) { flame = 0; go(6); retries++; } else if (!req) go(5); else if (tm >= CARRY) { go(4); mark('run', t); } }
    else if (st === 4) { if (!sees) { flame = 0; retries++; if (retries > 3) { locks++; go(locks >= 3 ? 8 : 7); } else go(6); } else if (!req) { go(5); mark('off', t); retries = locks = 0; } }
    else if (st === 5) { flame = 0; if (tm >= MOD) go(0); }
    else if (st === 6) { if (tm >= RECYCLE) go(1); }
    const motor = pw && st >= 1 && st <= 5 ? 1 : 0, ign = pw && st >= 1 && st <= 3 ? 1 : 0, valve = pw && st >= 2 && st <= 4 ? 1 : 0;
    // Oil: two tanks joined at the bottom by the feed line and at the top by the 2 in. crossover.
    let qa = 0; const burn = sprays ? RATE * Math.min(1, feed) : 0; if (!dry || f.empty) { used += burn * h; if (!flame) spill += burn * h; else spill = Math.max(0, spill - burn * h * .2); }
    if (f.empty) { v1 = .7; v2 = .6; } else { const s1 = c1 + c2 > 0 ? c1 * v1 / (c1 * v1 + c2 * v2 + 1e-6) : 0; qa = s1; v1 = Math.max(0, v1 - burn * h * s1); v2 = Math.max(0, v2 - burn * h * (1 - s1)); }
    if (truck === 1 && t > 0) { v2 += 80 / 60 * DT; poured += 80 / 60 * DT; const full = depth(v1 / TB) >= FULL; if (full || o.drop > 0 && poured >= o.drop) { truck = 0; if (full) M.full = t; M.done = t; poured = 0; if (!o.free) end = Math.min(end, t + 420); } if (f.empty) f.empty = 0; }
    let d1 = depth(v1 / TB), d2 = depth(v2 / TS); const lev = on1 && on2 ? series(P('o1') ** 2, P('o2') ** 2) * Math.SQRT2 : 0, q = lev * LEVEL / 60 * DT * (d2 - d1); v2 -= q; v1 += q;
    let over = 0; if (d2 > CROSS) { const x = v2 - fillAt(CROSS) * TS; v2 -= x; v1 += x; over = x / DT; } d1 = depth(v1 / TB); d2 = depth(v2 / TS);
    let wp = f.wash ? WASHT.findIndex(q => t - wT < q) + 1 : 0; if (f.wash && !wp) f.wash = 0; let need = 0, on = 0; FIX.forEach((q, k) => { const x = q.id === 'wash' ? wp === 1 ? 1 : 0 : f[q.id] || 0; if (x) { need += q.q * x; on |= 1 << k; } }); S.fon[i] = on; S.wash[i] = wp;
    // Heat: flame to iron to water; water to zones, tap water and losses.
    const heat = flame ? OUT * Math.min(1, feed) : 0, itw = 12000 * (iron - tb), main = 12 * P('cm') ** 2, sh0 = need, hd0 = 5 * P('hd') ** 1.5, dem = sh0 + hd0, draw = dem > .01 ? Math.min(dem, series(main, 12 * P('cc') ** 2, dem) * 1.12) : 0, sh = dem ? draw * sh0 / dem : 0, hd = draw - sh, C = coil(tb, draw, 45, P('mixT'));
    const thr = ZONES.map((z, k) => throttle(k, P('s' + k), P('r' + k), ...(k === 2 ? [P('sy')] : []))), wetUp = f.lowwater ? 1 : clamp((psi - 2) / 4);      // below about 6 psi the water no longer reaches the top floor
    const qz = run && wetUp > 0 ? flows(open.map((x, k) => x * thr[k] * wetUp)) : [0, 0, 0, 0];
    // Water leaving through open taps, and the fill valve topping the system up when pressure drops below 14 psi.
    const rem = Math.max(0, 35 - drained), push = Math.sqrt(Math.max(f.lowwater ? 0 : psi, 3 * clamp(rem / 35))), up = Math.sqrt(Math.max(0, psi - 2.5) + clamp((rem - 18) / 17) * 1.5), lk = [0, 0, 0, 0, 0, 0, 0];
    if (rem > .05 && !f.lowwater) { lk[4] = 2.6 * P('bd') ** 1.5 * push; for (let k = 0; k < 4; k++) { const path = Math.max(Math.min(P('s' + k), k === 2 ? P('sy') : 1), Math.min(open[k], P('r' + k))); lk[k] = P('p' + k) > .005 && path > .015 ? series(1.7 * P('p' + k) ** 1.5, 12 * path * path) * up : 0; } }
    const rvq = f.lowwater || rem < 18 ? 0 : 2.4 * P('rv') * Math.sqrt(Math.max(0, psi)), out = lk[0] + lk[1] + lk[2] + lk[3] + lk[4] + rvq, feedw = f.lowwater ? 0 : series(main, 12 * P('cf') ** 2, 6.6) / series(12, 12, 6.6) * 6 * clamp((14 - psi) / 6); lk[5] = hd;
    dv += (out - feedw) * DT / 60; tub += rvq * DT / 60; if (feedw) tb -= feedw * 500 * (tb - 45) * h / 123; let Q = 0, back = 0, qBoil = 0; const g = [0, 0, 0, 0];
    ZONES.forEach((z, k) => { const m = qz[k] * 500, mid = m > 0 ? (tb + zw[k]) / 2 : zw[k], e = z.bb * Math.max(0, (mid - room[k]) / 115) ** 1.4; if (m > 0) { Q += qz[k]; back += qz[k] * zw[k]; qBoil += m * (tb - zw[k]); } zw[k] += ((m + lk[k] * 500) * (tb - zw[k]) - e) * h / (z.gal * 8.34); g[k] = e; room[k] += (e - z.ua * (room[k] - o.outside)) * h / z.c; });
    const loss = 3000 * Math.max(0, tb - 65) / 95 * (f.lowwater ? .8 : 1); iron += (heat - itw) * h / 60; tb += (itw - qBoil - C.q - loss) * h / 123;
    stack += ((flame ? 330 + tb * .85 : motor ? tb + 15 : tb + 25) - stack) * DT / (flame ? 70 : 160);
    // Pressure: water swells as it warms and squeezes the air in the expansion tank.
    const mean = (tb * 18 + zw.reduce((a, x) => a + x, 0) / 4 * 17) / 35, air = f.wlog ? .9 : 12.6; swell = 35 * 1.75e-6 * Math.max(0, mean - 50) * (mean + 20); vol = Math.max(.2, air - swell + dv); const flat = 29.7 * air / 26.7; psi = vol > flat ? Math.max(0, 12 - (vol - flat) * 12) : 29.7 * air / vol - 14.7; if (f.wlog) vol += VT - flat - 12; if (f.lowwater) psi = 2;
    if (psi >= 30) { const d0 = dv; relief = 1; dv += (swell - dv) - (air - 29.7 * air / 44.6); tub += Math.max(0, dv - d0); psi = 30; } else if (psi < 29.2) relief = 0;
    lk[6] = tub > TUB ? (tub - TUB) / DT * 60 : 0; tub = Math.min(TUB, tub); let floor = 0; for (let k = 0; k < 7; k++) { fl[k] += lk[k] * DT / 60; floor += fl[k]; S.fl[k][i] = fl[k]; S.lk[k][i] = lk[k]; }
    if (!o.free) { if (t > T.all + 120 && !want.some(Boolean)) mark('sat', t); if (M.sat !== undefined && fillT === Infinity && !user.some(e => e.k === 'truck')) { fillT = M.sat + 700; } if (t >= Math.min(fillT, 4.7 * 3600) && M.truck === undefined && M.truckU === undefined) { M.truck = t; truck = 1; } }
    if (!o.free && M.truckU !== undefined && end === Infinity && t > Math.max(M.truckU, M.sat ?? 1e9) + 900) end = t;
    const V = { tb, iron, ret: Q ? back / Q : tb, gpm: Q, psi, stack, state: st, timer: tm, req, call, motor, ign, valve, flame, circ: run ? 1 : 0, hold: call && !circ ? 1 : 0, cad: sees ? 1 : 0, draw, thru: C.thru, tc: C.tc, tap: draw ? C.out : 0, used, h1: d1, h2: d2, v1, v2, truck, relief, oilp: motor ? (st === 1 || st === 5 ? 150 : 150 * Math.min(1, feed) ** 2) : 0, out: heat, spill, power: pw ? 1 : 0, water: low ? 0 : 1, burnW: burn, raw: over, shv: f.shower || 0, sh, hd, leak: out + hd, feedw, floor, tub, lvl: f.lowwater ? .7 : lvl, suck: motor ? cap > 0 ? Math.min(25, 1.5 + 6 * (RATE / Math.max(.05, cap)) ** 2 * .5) : 25 : 0, qa, lev, xt: clamp(1 - vol / VT), feed, rvq };
    for (const k of KEYS) S[k][i] = V[k]; for (let k = 0; k < 4; k++) { S.g['z' + k][i] = g[k]; S.zv[k][i] = open[k]; S.room[k][i] = room[k]; S.set[k][i] = set[k]; S.zw[k][i] = zw[k]; S.zq[k][i] = qz[k]; S.want[k][i] = want[k]; } S.g.dhw[i] = C.q; S.g.loss[i] = loss;
    S.e.motor[i] = motor * 170; S.e.ign[i] = ign * 45; S.pa[i] = circ && pw ? (f.pump ? .95 : .58 + .13 * clamp(Q / 9)) : 0; S.e.circ[i] = circ && pw ? (f.pump ? 60 : 115 * S.pa[i] * .98) : 0; S.e.ctl[i] = pw ? 9 + (valve ? 9 : 0) + zv.reduce((a, x) => a + (x > .02 ? 6 : 0), 0) : 0;
    if (t >= end) { i++; break; }
  }
  S.n = i; S.dur = (i - 1) * DT; S.marks = M; S.T = T; S.o = o; S.kwh = 0; for (let k = 0; k < i; k++) for (const [e] of ELEC) S.kwh += S.e[e][k] * DT / 3.6e6;
  S.cycles = 0; S.burnSec = 0; for (let k = 1; k < i; k++) { if (S.flame[k] && !S.flame[k - 1]) S.cycles++; if (S.flame[k]) S.burnSec += DT; } return S;
}
// Average day at a steady outside temperature: house loss, about 50 gal of hot water, and keeping the boiler hot.
export function day(outside, o = DEFAULTS, tapGal = 50) {
  const house = ZONES.reduce((a, z) => a + z.ua * Math.max(0, z.day - 4 - outside), 0) * 24, tap = tapGal * 8.34 * 75, idle = o.ll > 0 ? 3000 * (o.ll - o.ldf / 2 - 65) / 95 * 24 * Math.max(.15, 1 - house / 24 / 150000) : 0;
  return { house: house / HV / EFF, tap: tap / HV / EFF, idle: idle / HV / EFF, gal: (house + tap + idle) / HV / EFF };
}
