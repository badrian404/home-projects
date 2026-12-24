// Deterministic simulation of one complete stove cycle.
// Control thresholds and nameplate amps come from the CAB50-C owner's manual;
// everything marked "est" is a modelling estimate.
export const DT = 0.5, T_AMB = 70, VOLTS = 115;
export const FEED = {                       // lb/h; low & high follow the manual's 13,100 and 49,900 BTU/h input
  high: { lbh: 5.80, eff: .73, fan: 1.00 },
  med:  { lbh: 3.60, eff: .66, fan: .85 },  // est
  low:  { lbh: 1.52, eff: .57, fan: .70 },
};
export const AUGER_LBH = 9.0;               // est: delivery while the feed motor is turning
export const BTU_LB = 8600;
export const DEFAULT_LOADS = {              // amps sum to the nameplate: 5.1 A start, 3.0 A run
  ign:  { a: 3.4, pf: 1.0 },
  exh:  { a: 1.16,pf: .60 },
  feed: { a: .5,  pf: .60 },
  conv: { a: 1.3, pf: .60 },
  ctl:  { a: .04, pf: 1.0 },
};
export const loadWatts = l => l.a * VOLTS * l.pf;
export const defaultWatts = () => Object.fromEntries(Object.entries(DEFAULT_LOADS).map(([k, l]) => [k, Math.round(loadWatts(l))]));

export const KEYS = ['call','exhF','ign','feed','convF','vac','ignT','potT','hxT','airT','exT','tubeT','mass','flame','smoke','burn','mode','green','red','heat','fuel','ash'];
const MODE = { idle:0, start:1, ramp:2, run:3, burnout:4, cool:5, off:6, lock:7 };
export const MODES = ['Standby','Starting','Fire proven','Running','Burning out','Cooling down','Off','Locked out: press reset'];

export function simulate(o = {}) {
  const level = o.level || 'high', runMin = o.runMin || 35, ev = o.events || [];
  const N = Math.ceil((runMin + 45) * 60 / DT), lead = 20;
  const S = Object.fromEntries(KEYS.map(k => [k, new Float32Array(N)]));
  let mode = MODE.idle, exh = 0, conv = 0, vac = 0, ignT = 70, potT = 70, hx = 70, air = 70, exT = 70, tube = 70;
  let mass = 0, lit = 0, cook = 0, tMode = 0, burnT = 0, convOn = false, fuel = 0, ash = 0, disc2 = false, end = N;
  const marks = { call: lead };
  const flag = { door:false, lid:false, power:false }; let ei = 0;
  const evs = [...ev].sort((a,b) => a.t - b.t);
  for (let i = 0; i < N; i++) {
    const t = i * DT, tc = t - lead;
    while (ei < evs.length && evs[ei].t <= t) { flag[evs[ei].k] = evs[ei].v; ei++; }
    const pw = !flag.power, call = t >= lead && t < lead + runMin * 60;
    const set = (m, name) => { mode = m; tMode = t; if (name && marks[name] === undefined) marks[name] = t; };
    const green = potT >= 200, red = potT >= 600;
    // ---- control box ----
    if (mode === MODE.idle && call) set(MODE.start);
    if (mode === MODE.start) {
      if (!call) set(MODE.cool);
      else if (green && lit > .3) set(MODE.ramp, 'proven');
      else if (tc > 600) set(MODE.lock, 'lock');               // est: give up if there is no proof of fire
    }
    if (mode === MODE.ramp && red && t - marks.proven > 60) { if (marks.red === undefined) marks.red = t; }
    if (mode === MODE.ramp && t - (marks.flame ?? marks.proven) > 240) set(MODE.run, 'run');   // manual: always starts on High, about 4 minutes
    if ((mode === MODE.ramp || mode === MODE.run) && !call) set(MODE.burnout, 'satisfied');
    if ((mode === MODE.ramp || mode === MODE.run) && potT < 200) set(MODE.lock, 'lock');
    if (mode === MODE.burnout && potT < 200) set(MODE.cool, 'out');
    if ((mode === MODE.cool || mode === MODE.lock) && t - tMode > 18 * 60 && !convOn) set(MODE.off, 'off');   // manual: about 18 minutes of exhaust blower
    const lv = mode === MODE.run ? FEED[level] : FEED.high;
    const fanLv = mode === MODE.burnout || mode === MODE.cool || mode === MODE.lock ? FEED.low.fan : lv.fan;
    const exhCmd = pw && mode !== MODE.idle && mode !== MODE.off ? fanLv : 0;
    exh += (exhCmd - exh) * (1 - Math.exp(-DT / 2.5));
    vac = (flag.door ? .01 : .17) * exh * exh;                  // inches W.C., est
    const vacOK = vac > .05;
    // ---- igniter: on until the pot is proven red (600 F) ----
    const ign = pw && (mode === MODE.start || (mode === MODE.ramp && potT < 600));
    ignT += ((ign ? 1650 : 70) - ignT) * DT / (ign ? 35 : 60);
    // ---- feed motor in series with vacuum switch, hopper switch and snap disc 2 ----
    let want = false;
    if (mode === MODE.start) want = t - tMode > 5 && t - tMode < 65;                  // manual: feeds for a minute, then stops
    else if (mode === MODE.ramp || mode === MODE.run) { const per = 20; want = (t % per) < per * lv.lbh / AUGER_LBH && potT < 970; }
    if (air > 175) disc2 = true;
    const feed = pw && want && vacOK && !flag.lid && !disc2;
    if (feed) { mass += AUGER_LBH / 3600 * DT; fuel += AUGER_LBH / 3600 * DT; if (marks.feed === undefined) marks.feed = t; }
    // ---- fire ----
    const o2 = Math.min(1, .35 + exh) * (flag.door ? .8 : 1);
    if (ignT > 900 && mass > .02) cook = Math.min(1, cook + DT / 125 * o2);
    if (cook >= 1 && lit === 0) { lit = .03; marks.flame ??= t; }
    if (lit > 0) lit = mass < .004 ? Math.max(0, lit - DT / 25) : Math.min(1, lit + lit * (1 - lit) * DT / 14 + DT / 900);
    const burn = Math.min(mass / DT, mass * lit * o2 / 170);    // lb/s, 170 s mean pellet burn time (est)
    mass -= burn * DT; ash += burn * DT * .006;
    const lbh = burn * 3600, f = lbh / FEED.high.lbh;
    if (lit === 0 && mass < .005) { cook = 0; mass = Math.max(0, mass - DT * 1e-4); }
    const flame = lit > .02 ? Math.min(1.3, f) * Math.min(1, lit * 1.5) : 0;
    const smoke = Math.max(0, cook - .22) * (lit < .5 ? 1 - lit * 2 : 0) * (mass > .01 ? 1 : 0) + (lit > .3 && f < .22 && f > .01 ? .14 : 0) + (flame > 0 ? (1 - o2) * .8 : 0);
    // ---- temperatures ----
    const potTgt = 70 + 830 * Math.pow(Math.max(f, 0), .26) * Math.min(1, lit * 2) + (ign ? 45 : 0);
    potT += (potTgt - potT) * DT / (potTgt > potT ? 55 : 110);
    const eff = f > .8 ? .73 : f > .45 ? .66 : .57;
    const qIn = lbh * BTU_LB, qOut = qIn * eff, qAir = qOut * .62;
    if (pw) { if (air > 110) convOn = true; else if (air < 90) convOn = false; }     // snap disc 1: F110F-20
    conv += ((pw && convOn ? lv.fan : 0) - conv) * (1 - Math.exp(-DT / 4));
    if (convOn && marks.conv === undefined) marks.conv = t;
    const ua = 9 + 62 * Math.pow(conv, .8), cfm = 220 * conv;
    hx += (qAir - ua * (hx - 70)) / 11 * DT / 3600;
    const airTgt = conv > .3 ? 70 + 62 * Math.pow(conv, .8) * (hx - 70) / (1.08 * cfm) : 70 + .36 * (hx - 70);
    air += (airTgt - air) * DT / 45;
    const exTgt = 70 + qIn * (1 - eff) / (1.08 * 36 * Math.max(.25, exh)) + .1 * (hx - 70);
    exT += (exTgt - exT) * DT / 80;
    tube += (70 + .12 * (potT - 70) - tube) * DT / 240;
    const V = { call:+call, exhF:exh, ign:+ign, feed:+feed, convF:conv, vac, ignT, potT, hxT:hx, airT:air, exT, tubeT:tube, mass, flame, smoke, burn:lbh, mode, green:+green, red:+red, heat:qOut, fuel, ash };
    for (const k of KEYS) S[k][i] = V[k];
    if (mode === MODE.off && t - tMode > 60) { end = i + 1; break; }
    S._cmd = null;
    (S.exhOn ??= new Uint8Array(N))[i] = +(exhCmd > 0); (S.convOn ??= new Uint8Array(N))[i] = +(pw && convOn); (S.pw ??= new Uint8Array(N))[i] = +pw;
  }
  delete S._cmd;
  S.n = end; S.dur = (end - 1) * DT; S.marks = marks; S.level = level;
  return S;
}

// Electrical power by component. Blower watts follow the speed setting.
export function power(S, w) {
  const n = S.n, P = { ign:new Float32Array(n), exh:new Float32Array(n), conv:new Float32Array(n), feed:new Float32Array(n), ctl:new Float32Array(n), total:new Float32Array(n) };
  const cum = new Float64Array(n); let e = 0;
  for (let i = 0; i < n; i++) {
    P.ign[i] = S.ign[i] * w.ign; P.exh[i] = S.exhOn[i] * w.exh * Math.min(1, S.exhF[i]);
    P.conv[i] = S.convOn[i] * w.conv * Math.min(1, S.convF[i]); P.feed[i] = S.feed[i] * w.feed; P.ctl[i] = S.pw[i] * w.ctl;
    P.total[i] = P.ign[i] + P.exh[i] + P.conv[i] + P.feed[i] + P.ctl[i];
    e += P.total[i] * DT / 3.6e6; cum[i] = e;
  }
  P.cum = cum; return P;
}
