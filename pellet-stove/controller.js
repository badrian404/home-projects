// The control program the model runs, written out as steps, plus the execution log of a finished simulation.
// Reconstructed from the behaviour the owner's manual describes; it is not Quadra-Fire's source code.
import { DT, FEED, AUGER_LBH } from './sim.js';
const onSec = lv => (20 * FEED[lv].lbh / AUGER_LBH).toFixed(1);
export const PROGRAM = [
  ['h', 'STANDBY'],
  [1, 'Read thermostat. If it calls for heat, go to START', s => s.call ? 'calling' : 'open'],
  ['h', 'START'],
  [2, 'Exhaust blower ON, full speed', s => s.exhPct + '%'],
  [3, 'Igniter ON', s => s.ign ? 'on' : 'off'],
  [4, 'Wait until the vacuum switch closes', s => s.vacOK ? 'closed' : 'open'],
  [5, 'Feed motor ON for 60 seconds, then OFF', s => s.feed ? 'feeding' : 'off'],
  [6, 'Wait for thermocouple to reach 200 °F', s => s.potT + ' °F'],
  [7, 'No fire after the time limit: go to LOCKOUT'],
  ['h', 'FIRE PROVEN'],
  [8, 'Green light. Pulse the feed motor at High', s => s.potT >= 200 ? 'green' : 'dark'],
  [9, 'At 600 °F: red light, igniter OFF', s => s.potT + ' °F'],
  [10, 'Hold High for about 4 minutes', s => s.mode === 2 ? 'holding' : ''],
  ['h', 'RUN'],
  [11, 'Read heat switch, set blower speeds', s => s.level],
  [12, 'Pulse feed motor: ON {on} s in every 20 s', s => s.mode === 3 ? (s.feed ? 'ON' : 'off') : ''],
  [13, 'Below 200 °F: fire lost, go to LOCKOUT', s => s.potT + ' °F'],
  [14, 'Thermostat open: go to BURN OUT', s => s.call ? 'calling' : 'open'],
  ['h', 'BURN OUT'],
  [15, 'Feed OFF, exhaust blower to low speed', s => s.feed ? 'feeding' : 'off'],
  [16, 'Wait for thermocouple to fall below 200 °F', s => s.potT + ' °F'],
  ['h', 'COOL DOWN'],
  [17, 'Run exhaust blower 18 more minutes', s => s.exhPct + '%'],
  [18, 'All outputs OFF, back to STANDBY'],
  ['h', 'LOCKOUT'],
  [19, 'Feed and igniter OFF. Wait for the reset button'],
  ['h', 'WIRED SWITCHES, NOT PROGRAM'],
  ['A', 'Feed motor needs: vacuum, lid shut, disc 2 closed', s => s.vacOK && !s.lid ? 'allowed' : 'blocked'],
  ['B', 'Snap disc 1 at 110 °F: room blower ON', s => s.conv ? 'on' : 'off'],
];
export const lineText = (txt, level) => txt.replace('{on}', onSec(level));
export function pcAt(S, i) {
  if (!S.pw[i]) return 0;
  const m = S.mode[i], t = i * DT; let k = i; const since = () => { while (k > 0 && S.mode[k - 1] === m && i - k < 200) k--; return (i - k) * DT; };
  if (m === 0) return 1; if (m === 7) return 19; if (m === 6) return 18; if (m === 5) return 17;
  const d = since();
  if (m === 1) return d < 1 ? 2 : d < 2 ? 3 : d < 5 || (d < 65 && S.vac[i] <= .05) ? 4 : d < 65 ? 5 : 6;
  if (m === 2) return d < 5 ? 8 : S.potT[i] < 600 ? 9 : 10;
  if (m === 3) return d < 3 ? 11 : S.feed[i] ? 12 : Math.floor(t / 5) % 2 ? 13 : 14;
  return d < 5 ? 15 : 16;
}
export function executionLog(S, events) {
  const L = [], add = (i, pc, x) => L.push({ t: i * DT, pc, x }); let first = true, vacWas = false, runFeeds = 0;
  for (let i = 1; i < S.n; i++) {
    const up = k => S[k][i] && !S[k][i - 1], dn = k => !S[k][i] && S[k][i - 1], m = S.mode[i], m0 = S.mode[i - 1];
    if (up('call')) add(i, 1, 'Thermostat calls for heat, call light on');
    if (m !== m0 && m === 1) add(i, 2, 'Exhaust blower on, full speed');
    if (up('ign')) add(i, 3, 'Igniter on');
    const v = S.vac[i] > .05; if (v !== vacWas) { add(i, v ? 4 : 'A', v ? 'Vacuum switch closed, feed allowed' : 'Vacuum switch opened, feed blocked'); vacWas = v; }
    if (m === 1 && up('feed')) add(i, 5, 'First feed started');
    if (m === 1 && dn('feed')) add(i, 5, 'First feed stopped, waiting for fire');
    if (m !== m0 && m === 2) add(i, 8, 'Thermocouple at 200 °F: green light, fire proven');
    if (m === 2 && up('feed') && first) { add(i, 8, 'Feed pulses started at High'); first = false; }
    if (m === 2 && S.potT[i] >= 600 && S.potT[i - 1] < 600) add(i, 9, 'Thermocouple at 600 °F: red light');
    if (dn('ign')) add(i, S.pw[i] ? 9 : 0, 'Igniter off');
    if (m !== m0 && m === 3) add(i, 11, `Now running at ${{ high: 'High', med: 'Medium', low: 'Low' }[S.level]}`);
    if (m === 3 && up('feed') && runFeeds++ < 2) add(i, 12, `Feed pulse, ${onSec(S.level)} s on in every 20 s${runFeeds === 2 ? ' (repeats)' : ''}`);
    if (S.convOn[i] && !S.convOn[i - 1]) add(i, 'B', 'Snap disc 1 closed at 110 °F: room blower on');
    if (!S.convOn[i] && S.convOn[i - 1]) add(i, 'B', 'Room blower off');
    if (m !== m0 && m === 4) add(i, 14, 'Thermostat satisfied: feed off, burning out');
    if (m !== m0 && m === 5) add(i, 16, 'Below 200 °F: fire out, 18-minute timer started');
    if (m !== m0 && m === 6) add(i, 18, 'All outputs off');
    if (m !== m0 && m === 7) add(i, 19, 'LOCKOUT: no fire detected, feed and igniter off');
  }
  const N = { door: ['Firebox door closed', 'Firebox door opened'], lid: ['Hopper lid closed', 'Hopper lid lifted'], power: ['Power restored', 'Power lost'] };
  for (const e of events) L.push({ t: e.t - .01, pc: 'A', x: N[e.k][+e.v] });
  return L.sort((a, b) => a.t - b.t);
}
