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
export function settle(v1, v2, hours = 10) {
  const o = []; for (let m = 0; m <= hours * 60; m++) { const d1 = depth(v1 / TB), d2 = depth(v2 / TS); o.push([m / 60, d1, d2, gauge(d1), v1 + v2]); const q = LEVEL * (d2 - d1); v1 += q; v2 -= q; } return o;
}

// Taco 007 curve (about 10 ft at no flow, 22 gpm wide open, est) against whichever zone loops are open.
const memo = new Map();
function flows(open) {
  const key = open.map(o => Math.round(o * 20)).join(); if (memo.has(key)) return memo.get(key);
  const q = h => open.map((o, i) => o > .02 ? o * Math.sqrt(h / ZONES[i].k) : 0); let a = 0, b = 10;
  for (let n = 0; n < 24; n++) { const h = (a + b) / 2, Q = q(h).reduce((x, y) => x + y, 0); 10 * (1 - Math.min(1, Q / 22) ** 1.5) > h ? a = h : b = h; } const r = q(a); memo.set(key, r); return r;
}
export function coil(Tb, draw, cold = 45, set = 120) {                 // tankless coil plus anti-scald valve
  if (draw <= 0) return { q: 0, tc: Tb, out: set, thru: 0 }; let g = draw, tc = Tb;
  for (let n = 0; n < 12; n++) { const e = 1 - Math.exp(-1925 * Math.sqrt(Math.max(.2, g) / 3.5) / (500 * Math.max(.2, g))); tc = cold + e * (Tb - cold); g = .5 * g + .5 * draw * clamp((set - cold) / Math.max(1, tc - cold)); }
  const out = Math.min(set, cold + (tc - cold) * g / draw); return { q: g * 500 * (tc - cold), tc, out, thru: g };
}
export const KEYS = ['tb', 'iron', 'ret', 'gpm', 'psi', 'stack', 'state', 'timer', 'req', 'call', 'motor', 'ign', 'valve', 'flame', 'circ', 'hold', 'cad', 'draw', 'thru', 'tc', 'tap', 'used', 'h1', 'h2', 'v1', 'v2', 'truck', 'relief', 'oilp', 'out', 'spill', 'power', 'water', 'burnW', 'raw'];
export const DEFAULTS = { hl: 189, hdf: 19, ll: 167, ldf: 19, outside: 25, oil: 300, drop: 0 };

export function simulate(o = {}) {
  o = { ...DEFAULTS, ...o }; const T = { shower: 900, showerEnd: 1380, first: 1800, all: 4200 }, max = Math.ceil(5.2 * 3600 / DT);
  const S = Object.fromEntries(KEYS.map(k => [k, new Float32Array(max)])); S.g = Object.fromEntries(GROUPS.map(([k]) => [k, new Float32Array(max)])); S.e = Object.fromEntries(ELEC.map(([k]) => [k, new Float32Array(max)]));
  S.zv = ZONES.map(() => new Float32Array(max)); S.room = ZONES.map(() => new Float32Array(max)); S.set = ZONES.map(() => new Float32Array(max)); S.zw = ZONES.map(() => new Float32Array(max)); S.zq = ZONES.map(() => new Float32Array(max)); S.want = ZONES.map(() => new Float32Array(max));
  const user = [...(o.events || [])].sort((a, b) => a.t - b.t), sc = [[T.first, 'z0', ZONES[0].day], [T.all, 'z1', ZONES[1].day], [T.all + 30, 'z2', ZONES[2].day], [T.all + 60, 'z3', ZONES[3].day], [T.shower, 'shower', 1], [T.showerEnd, 'shower', 0]];
  // Once you change a thermostat or tap yourself, the script leaves it alone.
  const ev = [...sc.filter(([t, k]) => !user.some(e => e.k === k && e.t <= t)).map(([t, k, v]) => ({ t, k, v })), ...user].sort((a, b) => a.t - b.t);
  const f = {}, set = ZONES.map(z => z.night), room = ZONES.map(z => z.t0), zw = ZONES.map(() => 82), zv = [0, 0, 0, 0], want = [0, 0, 0, 0], M = { shower: T.shower, first: T.first, all: T.all };
  let tb = Math.min(o.ll > 0 ? o.ll - o.ldf + .5 : 150, o.hl), iron = tb, b = 0, st = 0, tm = 0, flame = 0, feed = 1, retries = 0, locks = 0, stack = 210, circ = 0, hold0 = -1, used = 0, spill = 0, ei = 0, truck = 0, relief = 0, i = 0, lost = 0, dv = 0, poured = 0, fillT = Infinity, end = Infinity;
  const h0 = (() => { let a = 0, c = H; for (let q = 0; q < 26; q++) { const m = (a + c) / 2; fillAt(m) * (TB + TS) < o.oil ? a = m : c = m; } return a; })(); let v1 = fillAt(h0) * TB, v2 = fillAt(h0) * TS;
  const RATE = gph(150), OUT = RATE * HV * EFF, h = DT / 3600; const mark = (k, t) => { M[k] ??= t; };
  for (i = 0; i < max; i++) {
    const t = i * DT; while (ei < ev.length && ev[ei].t <= t) { const e = ev[ei++], z = ZONES.findIndex(q => q.id === e.k); if (z >= 0) set[z] = e.v; else if (e.k === 'reset') { if (st === 7) { st = 0; tm = 0; retries = 0; } } else if (e.k === 'hard') { if (st >= 7) { st = 0; tm = 0; locks = retries = 0; } } else if (e.k === 'truck') { truck = 1; mark('truckU', t); } else f[e.k] = e.v; }
    const pw = !f.power, on1 = !f.tv1, on2 = !f.tv2, dry = !!f.empty || (on1 ? v1 : 0) + (on2 ? v2 : 0) < 1.5;
    // Thermostats open zone valves. An open valve's end switch is the heat call to the HydroStat.
    let call = 0; const open = ZONES.map((z, k) => { if (room[k] < set[k] - .5) want[k] = 1; else if (room[k] >= set[k] + .3) want[k] = 0; const on = pw && want[k] || (k === 0 && f.stuck); zv[k] = clamp(zv[k] + (on ? DT / 15 : -DT / 5)); if (zv[k] > .95 && pw) call = 1; return zv[k]; });
    // HydroStat: high limit during a heat call, low limit the rest of the time, circulator held until 125 F.
    if (call) { if (tb < o.hl - o.hdf) b = 1; if (tb >= o.hl) { if (b) mark('hl', t); b = 0; } } else { if (o.ll > 0) { if (tb < Math.min(o.ll, o.hl) - o.ldf) b = 1; if (tb >= Math.min(o.ll, o.hl)) b = 0; } else b = 0; }
    if (f.lowwater) b = 0; if (!pw) b = 0;
    if (!call) { circ = 0; hold0 = -1; } else { if (hold0 < 0) hold0 = t; if (tb >= 125 || t - hold0 > 900) circ = 1; else if (tb < 115) circ = 0; }
    const run = circ && pw && !f.pump, req = b;
    // GeniSys burner control
    tm += DT; const go = s => { st = s; tm = 0; }; const oil = !f.oiloff && !dry; feed = clamp(feed + (oil ? DT / 1.5 : -DT / 5)); const sprays = (st === 2 || st === 3 || st === 4) && feed > .15;
    if (flame && (!sprays)) flame = 0; if (!flame && sprays && st <= 3 && !f.spark && tm >= 1) flame = 1;
    const sees = flame && !f.cad;
    if (!pw) { if (st < 7) go(0); flame = 0; }
    else if (st === 0) { if (req) { go(1); mark('start', t); } }
    else if (st === 1) { if (!req) go(0); else if (tm >= VOD) { go(2); mark('valve', t); } }
    else if (st === 2) { if (!req) go(5); else if (sees) { if (tm >= 1.5) { go(3); mark('flame', t); } } else if (tm >= TFI) { flame = 0; locks++; go(locks >= 3 ? 8 : 7); lost++; } }
    else if (st === 3) { if (!sees) { flame = 0; go(6); retries++; } else if (!req) go(5); else if (tm >= CARRY) { go(4); mark('run', t); } }
    else if (st === 4) { if (!sees) { flame = 0; retries++; if (retries > 3) { locks++; go(locks >= 3 ? 8 : 7); } else go(6); } else if (!req) { go(5); mark('off', t); retries = locks = 0; } }
    else if (st === 5) { flame = 0; if (tm >= MOD) go(0); }
    else if (st === 6) { if (tm >= RECYCLE) go(1); }
    const motor = pw && st >= 1 && st <= 5 ? 1 : 0, ign = pw && st >= 1 && st <= 3 ? 1 : 0, valve = pw && st >= 2 && st <= 4 ? 1 : 0;
    // Oil: two tanks joined at the bottom by the feed line and at the top by the 2 in. crossover.
    const burn = sprays ? RATE * Math.min(1, feed) : 0; if (!dry || f.empty) { used += burn * h; if (!flame) spill += burn * h; else spill = Math.max(0, spill - burn * h * .2); }
    if (f.empty) { v1 = .7; v2 = .6; } else { const s1 = on1 && on2 ? v1 / (v1 + v2 + 1e-6) : on1 ? 1 : 0; v1 = Math.max(0, v1 - burn * h * s1); v2 = Math.max(0, v2 - burn * h * (1 - s1)); }
    if (truck === 1 && t > 0) { v2 += 80 / 60 * DT; poured += 80 / 60 * DT; const full = depth(v1 / TB) >= FULL; if (full || o.drop > 0 && poured >= o.drop) { truck = 0; if (full) M.full = t; M.done = t; poured = 0; end = Math.min(end, t + 420); } if (f.empty) f.empty = 0; }
    let d1 = depth(v1 / TB), d2 = depth(v2 / TS); const q = !(on1 && on2) ? 0 : LEVEL / 60 * DT * (d2 - d1); v2 -= q; v1 += q;
    let over = 0; if (d2 > CROSS) { const x = v2 - fillAt(CROSS) * TS; v2 -= x; v1 += x; over = x / DT; } d1 = depth(v1 / TB); d2 = depth(v2 / TS);
    // Heat: flame to iron to water; water to zones, tap water and losses.
    const heat = flame ? OUT * Math.min(1, feed) : 0, itw = 12000 * (iron - tb), draw = f.shower ? 2 : 0, C = coil(tb, draw), qz = run ? flows(open) : [0, 0, 0, 0]; let Q = 0, back = 0, qBoil = 0; const g = [0, 0, 0, 0];
    ZONES.forEach((z, k) => { const m = qz[k] * 500, mid = m > 0 ? (tb + zw[k]) / 2 : zw[k], e = z.bb * Math.max(0, (mid - room[k]) / 115) ** 1.4; if (m > 0) { Q += qz[k]; back += qz[k] * zw[k]; qBoil += m * (tb - zw[k]); } zw[k] += (m * (tb - zw[k]) - e) * h / (z.gal * 8.34); g[k] = e; room[k] += (e - z.ua * (room[k] - o.outside)) * h / z.c; });
    const loss = 3000 * Math.max(0, tb - 65) / 95 * (f.lowwater ? .8 : 1); iron += (heat - itw) * h / 60; tb += (itw - qBoil - C.q - loss) * h / 123;
    stack += ((flame ? 330 + tb * .85 : motor ? tb + 15 : tb + 25) - stack) * DT / (flame ? 70 : 160);
    // Pressure: water swells as it warms and squeezes the air in the expansion tank.
    const mean = (tb * 18 + zw.reduce((a, x) => a + x, 0) / 4 * 17) / 35, swell = 35 * 1.75e-6 * Math.max(0, mean - 50) * (mean + 20), air = f.wlog ? .9 : 12.6; let psi = 29.7 * air / Math.max(.2, air - swell + dv) - 14.7; if (f.lowwater) psi = 2;
    if (psi >= 30) { relief = 1; dv += (swell - dv) - (air - 29.7 * air / 44.6); psi = 30; } else if (psi < 29.2) relief = 0;
    if (t > T.all + 120 && !want.some(Boolean)) mark('sat', t); if (M.sat !== undefined && fillT === Infinity && !user.some(e => e.k === 'truck')) { fillT = M.sat + 700; } if (t >= Math.min(fillT, 4.7 * 3600) && M.truck === undefined && M.truckU === undefined) { M.truck = t; truck = 1; }
    if (M.truckU !== undefined && end === Infinity && t > Math.max(M.truckU, M.sat ?? 1e9) + 900) end = t;
    const V = { tb, iron, ret: Q ? back / Q : tb, gpm: Q, psi, stack, state: st, timer: tm, req, call, motor, ign, valve, flame, circ: run ? 1 : 0, hold: call && !circ ? 1 : 0, cad: sees ? 1 : 0, draw, thru: C.thru, tc: C.tc, tap: draw ? C.out : 0, used, h1: d1, h2: d2, v1, v2, truck, relief, oilp: motor ? (st === 1 || st === 5 ? 150 : 150 * Math.min(1, feed)) : 0, out: heat, spill, power: pw ? 1 : 0, water: f.lowwater ? 0 : 1, burnW: burn, raw: over };
    for (const k of KEYS) S[k][i] = V[k]; for (let k = 0; k < 4; k++) { S.g['z' + k][i] = g[k]; S.zv[k][i] = zv[k]; S.room[k][i] = room[k]; S.set[k][i] = set[k]; S.zw[k][i] = zw[k]; S.zq[k][i] = qz[k]; S.want[k][i] = want[k]; } S.g.dhw[i] = C.q; S.g.loss[i] = loss;
    S.e.motor[i] = motor * 170; S.e.ign[i] = ign * 45; S.e.circ[i] = circ && pw ? (f.pump ? 60 : 80) : 0; S.e.ctl[i] = pw ? 9 + (valve ? 9 : 0) + zv.reduce((a, x) => a + (x > .02 ? 6 : 0), 0) : 0;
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
