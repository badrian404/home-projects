// What the operator does and what the governor, voltage regulator and safety switches do, written as steps, plus the log.
// The generator has no published control program: this lists the behaviour the manual describes and the model follows.
import { DT, LOADS } from './sim.js';
export const WHY = ['', 'CO shutdown', 'Low oil shutdown', 'Out of fuel', '', 'Stalled'];
export const PROGRAM = [
  ['h', 'START-UP (YOU)'],
  [1, 'Outdoors, 20 ft from the house, exhaust pointing away'],
  [2, 'Fuel valve ON', s => s.valve ? 'on' : 'off'],
  [3, 'Choke lever to CHOKE', s => Math.round(s.choke * 100) + '%'],
  [4, 'Engine switch to ON (I)', s => s.sw ? 'on' : 'off'],
  [5, 'Pull slowly to resistance, then pull hard', s => s.rpm + ' rpm'],
  [6, 'Engine warm: choke to half, then RUN', s => s.headT + ' °F'],
  ['h', 'VOLTAGE REGULATOR'],
  [7, 'Leftover magnetism makes a few volts, feed them to the rotor', s => s.volt + ' V'],
  [8, 'Below 240 V: more rotor current. Above: less', s => s.field + ' A'],
  [9, 'Engine dragging: let the volts fall with it', s => s.hz + ' Hz'],
  ['h', 'GOVERNOR'],
  [10, 'Speed drops: spring opens the throttle', s => 'throttle ' + s.thrPct + '%'],
  [11, 'Speed rises: flyweights close the throttle', s => s.rpm + ' rpm'],
  ['h', 'LOADS (YOU)'],
  [12, 'Add one load at a time, let each settle', s => s.outW + ' W'],
  [13, 'Keep the total at or under 100% on the display', s => s.pct + '%'],
  ['h', 'PROTECTION'],
  ['A', 'More than 30 A on a leg for too long: breaker opens', s => s.brk ? 'TRIPPED' : Math.round(s.trip * 100) + '% heat'],
  ['B', 'Oil below the mark: stop the spark', s => s.why === 2 ? 'STOPPED' : 'ok'],
  ['C', 'CO Guard, if fitted: high CO stops the engine', s => s.guard ? s.co + ' ppm' : 'not fitted'],
  ['h', 'SHUT-DOWN (YOU)'],
  [14, 'Switch off every load'],
  [15, 'Run one minute with no load'],
  [16, 'Engine switch OFF (0), then fuel valve OFF', s => s.sw ? 'on' : 'off'],
  [17, 'Wait 2 minutes or more before opening the fuel cap'],
];
export function pcAt(S, i) {
  const t = i * DT, T = S.T, m = S.marks, w = S.why[i]; if (w === 1) return 'C'; if (w === 2) return 'B'; if (S.brk[i]) return 'A';
  if (t < T.valve) return 1; if (t < T.choke) return 2; if (t < T.sw) return 3; if (t < T.sw + 3) return 4; if (m.fire === undefined || t < m.fire) return 5;
  if (t >= T.off + 10 || w) return 17; if (t >= T.off) return 16; if (t >= T.cool) return 15; if (t >= T.shed) return 14;
  if (t < m.fire + 12) return S.volt[i] < 60 ? 7 : S.volt[i] < 236 ? 8 : 11; if (t < T.first) return (t >= T.half && t < T.half + 8) || (t >= T.open && t < T.open + 8) ? 6 : 11;
  const j = Math.max(0, i - 6), k = Math.min(S.n - 1, i + 3); if (S.rpm[i] < 3390) return 9; if (S.volt[i] < 236) return 8; if (S.rpm[k] < S.rpm[j] - 6) return 10; if (S.rpm[k] > S.rpm[j] + 6) return 11; return S.pct[i] > 60 ? 13 : 12;
}
export function executionLog(S, events) {
  const L = [], T = S.T, m = S.marks, add = (t, pc, x) => L.push({ t, pc, x });
  add(T.valve, 2, 'Fuel valve on, carburetor bowl fills'); add(T.choke, 3, 'Choke closed'); add(T.sw, 4, 'Engine switch on, spark allowed'); add(34, 5, 'Slow pull, resistance found'); add(T.pull1, 5, 'First pull: draws fuel in, no start'); add(T.pull2, 5, 'Second pull');
  if (m.fire) { add(m.fire, 5, 'Engine fires'); let i = Math.round(m.fire / DT); while (i < S.n && S.volt[i] < 235) i++; if (i < S.n) add(i * DT, 8, `240 V reached ${(i * DT - m.fire).toFixed(1)} s after firing`); add(T.half, 6, 'Choke to half'); add(T.open, 6, 'Choke to RUN'); }
  let over = 0, was = LOADS.map(() => 0);
  for (let i = 1; i < S.n; i++) {
    LOADS.forEach((l, k) => { const on = S.w[k][i] > 0; if (on !== !!was[k]) { was[k] = on; if (on) { let lo = 999, hz = 999; for (let q = i; q < Math.min(S.n, i + 20); q++) { lo = Math.min(lo, S.volt[q]); hz = Math.min(hz, S.rpm[q] / 60); } add(i * DT, 12, `${l.name} on${l.start > l.run ? `: ${l.start.toLocaleString('en-US')} W surge, ${Math.round(lo)} V and ${hz.toFixed(1)} Hz at the lowest` : ''}`); } else if (!S.brk[i] && S.fire[i]) add(i * DT, i * DT >= T.shed ? 14 : 12, `${l.name} off`); } });
    if (S.brk[i] && !S.brk[i - 1]) add(i * DT, 'A', 'Breaker tripped: all outlets dead, engine still running'); if (!S.brk[i] && S.brk[i - 1]) add(i * DT, 'A', 'Breaker reset');
    if (S.why[i] && !S.why[i - 1]) add(i * DT, { 1: 'C', 2: 'B' }[S.why[i]] || 17, WHY[S.why[i]] + ': engine stopping'); const ov = S.pct[i] > 101 && S.pct[Math.max(0, i - 12)] > 101; if (ov && !over) add(i * DT, 13, 'Over 100%: overload message on the display'); over = ov;
  }
  if (S.fire[Math.round(T.off / DT) - 1]) { add(T.cool, 15, 'No load: one minute to even out the heat'); add(T.off, 16, 'Engine switch off'); add(T.shut, 16, 'Fuel valve off'); }
  const N = { garage: ['Moved back outdoors', 'Moved into a closed garage'], choke: ['Choke freed', 'Choke left on'] }; for (const e of events) if (N[e.k]) add(e.t, 'C', N[e.k][+!!e.v]);
  return L.sort((a, b) => a.t - b.t);
}
