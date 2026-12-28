// What the controls do, written as steps. The order and named timings follow the control manuals.
// The control makers don't publish their code: this lists the behaviour the manuals describe and the model follows.
import { DT, ZONES, STATES, VALVES, FIX } from './sim.js';
const onoff = v => v ? 'on' : 'off';
export const PROGRAM = [
  ['h', 'THERMOSTAT AND ZONE VALVE'],
  [1, 'Room below setting: power that zone valve', s => s.nz + ' calling'],
  [2, 'Valve fully open: its end switch closes', s => s.call ? 'closed' : 'open'],
  ['h', 'HYDROSTAT 3200-PLUS'],
  [3, 'Water low? Block the burner', s => s.water ? 'water ok' : 'LOW'],
  [4, 'Heat call: burner on below 170 °F, off at 189 °F', s => s.tbR + ' °F'],
  [5, 'No call: burner on below 148 °F, off at 167 °F', s => s.tbR + ' °F'],
  [6, 'Heat call and water over 125 °F: circulator on', s => s.circ ? 'on' : s.hold ? 'holding' : 'off'],
  ['h', 'GENISYS 7565 BURNER CONTROL'],
  [7, 'Standby: no flame seen, wait for power', s => s.state === 0 ? 'waiting' : ''],
  [8, 'Valve-on delay: motor and igniter on', s => s.state === 1 ? s.timer + ' s' : ''],
  [9, 'Trial for ignition: open oil valve, 15 s to see flame', s => s.state === 2 ? s.timer + ' s' : ''],
  [10, 'Ignition carryover: igniter stays on', s => s.state === 3 ? s.timer + ' s' : ''],
  [11, 'Run: igniter off, keep watching the flame', s => s.flame ? 'flame seen' : ''],
  [12, 'Motor-off delay: oil shut, fan clears the gas', s => s.state === 5 ? s.timer + ' s' : ''],
  ['h', 'PROTECTION'],
  ['A', 'Flame lost: all off, wait 60 s, retry up to 3 times', s => s.state === 6 ? s.timer + ' s' : 'ok'],
  ['B', 'No flame in 15 s: lock out until reset', s => s.state === 7 ? 'LOCKED' : 'ok'],
  ['C', 'Repeated lockouts: hard lockout, technician only', s => s.state === 8 ? 'LOCKED' : 'ok'],
  ['D', 'Pressure at 30 psi: relief valve opens', s => s.psi + ' psi'],
];
export function setLimits(o) { PROGRAM.find(p => p[0] === 4)[1] = `Heat call: burner on below ${o.hl - o.hdf} °F, off at ${o.hl} °F`; PROGRAM.find(p => p[0] === 5)[1] = o.ll ? `No call: burner on below ${o.ll - o.ldf} °F, off at ${o.ll} °F` : 'No call: low limit is off, stay cold'; }
export function pcAt(S, i) {
  if (!S.water[i]) return 3; if (S.relief[i]) return 'D'; const s = S.state[i]; if (s === 8) return 'C'; if (s === 7) return 'B'; if (s === 6) return 'A'; if (s >= 1 && s <= 3) return 7 + s; if (s === 5) return 12;
  for (let k = 0; k < 4; k++) if (S.want[k][i] && S.zv[k][i] < .95) return 1; const p = Math.max(0, i - 24); if (S.call[i] && !S.call[p]) return S.circ[i] ? 6 : 2; if (s === 4) return Math.floor(i * DT / 20) % 2 ? 11 : S.call[i] ? 4 : 5; if (S.hold[i]) return 6; return S.call[i] ? 4 : Math.floor(i * DT / 30) % 2 ? 5 : 7;
}
export function executionLog(S, events) {
  const L = [], add = (i, pc, x) => L.push({ t: i * DT, pc, x }), o = S.o;
  for (const e of o.events || []) { const v = VALVES.find(q => q.id === e.k); if (v && v.id !== 'shower') add(Math.round(e.t / DT), 7, v.id === 'fd' ? (e.v < .01 ? 'New filter cartridge fitted' : `Filter cartridge ${Math.round(e.v * 100)}% clogged`) : `${v.name} set to ${v.id === 'mixT' ? e.v + ' °F' : e.v < .005 ? 'closed' : Math.round(e.v * 100) + '% open'}`); { const q = FIX.find(q => q.id === e.k); if (q && q.id !== 'shower') add(Math.round(e.t / DT), 5, `${q.name} ${e.v ? q.id === 'wash' ? 'started' : 'hot water on' : q.id === 'wash' ? 'stopped' : 'off'}`); } if (e.k === 'held') add(Math.round(e.t / DT), 7, e.v ? 'Reset button held down: burner off' : 'Reset button released'); if (e.k === 'mop') add(Math.round(e.t / DT), 7, 'Floor mopped, tub emptied'); }
  for (let i = 1; i < S.n; i++) {
    const s = S.state[i], p = S.state[i - 1], tb = Math.round(S.tb[i]);
    for (let k = 0; k < 4; k++) { if (S.set[k][i] !== S.set[k][i - 1]) add(i, 1, `${ZONES[k].name} thermostat set to ${S.set[k][i]} °F`); if (S.want[k][i] && !S.want[k][i - 1]) add(i, 1, `${ZONES[k].name} calls at ${S.room[k][i].toFixed(1)} °F`); if (!S.want[k][i] && S.want[k][i - 1]) add(i, 1, `${ZONES[k].name} satisfied at ${S.room[k][i].toFixed(1)} °F`); }
    if (S.call[i] !== S.call[i - 1]) add(i, 2, S.call[i] ? 'End switch closed: heat call' : 'Last zone valve closed: heat call ends');
    if (S.circ[i] !== S.circ[i - 1]) add(i, 6, S.circ[i] ? `Circulator on, water ${tb} °F` : 'Circulator off');
    if (s !== p) { if (s === 1) add(i, 8, `Burner starts at ${tb} °F: motor and igniter on`); if (s === 2) add(i, 9, 'Oil valve opens'); if (s === 3) add(i, 10, `Flame seen ${S.timer[i - 1].toFixed(1)} s after the oil valve opened`); if (s === 4) add(i, 11, 'Igniter off, running on flame alone'); if (s === 5) add(i, 12, S.power[i] && S.water[i] && S.call[i] && tb >= o.hl - 1 ? `High limit reached at ${tb} °F: oil valve shut` : !S.call[i] && tb >= o.ll - 1 ? `Low limit satisfied at ${tb} °F: oil valve shut` : `Burner call ends at ${tb} °F: oil valve shut`); if (s === 0 && p === 5) add(i, 7, 'Motor off, back to standby'); if (s === 6) add(i, 'A', 'Flame lost: 60 s recycle wait'); if (s >= 7) add(i, s === 8 ? 'C' : 'B', STATES[s] + ': no flame within 15 s'); if (s === 0 && p >= 7) add(i, 7, 'Control reset'); }
    if (S.shv[i] !== S.shv[i - 1]) add(i, 5, S.shv[i] ? `Shower on: ${Math.min(2 * S.shv[i], S.sh[i]).toFixed(1)} gpm through the coil and mixing valve` : 'Shower off'); if (S.floor[i] > .05 && !(S.floor[i - 1] > .05)) add(i, 7, 'Water reaches the floor'); if (S.psi[i] < 6 && S.psi[i - 1] >= 6 && S.water[i]) add(i, 3, 'Pressure under 6 psi: water no longer reaches the top floor');
    if (S.truck[i] !== S.truck[i - 1]) add(i, 7, S.truck[i] ? 'Oil truck starts pumping into the back tank' : S.marks.full !== undefined && Math.abs(S.marks.full - i * DT) < 2 ? `Whistle stops: front tank full, ${Math.round(S.v1[i] + S.v2[i])} gal in total` : `Delivery done: ${Math.round(S.v1[i] + S.v2[i])} gal in total, back tank ${Math.round(S.h2[i] - S.h1[i])} in. higher`); if (S.raw[i] > .05 && !(S.raw[i - 1] > .05) && S.truck[i]) add(i, 7, 'Back tank full: oil crosses over into the front tank');
    if (S.relief[i] && !S.relief[i - 1]) add(i, 'D', 'Relief valve opens at 30 psi'); if (S.power[i] !== S.power[i - 1]) add(i, 7, S.power[i] ? 'Power back on' : 'Emergency switch off'); if (S.water[i] !== S.water[i - 1]) add(i, 3, S.water[i] ? 'Water level restored' : 'Low water: burner blocked');
  }
  return L.sort((a, b) => a.t - b.t);
}
