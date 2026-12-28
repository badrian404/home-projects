import { Engine, FX, clean } from './audio.js?v=1';
import { SOUNDS, PADS } from './sounds.js?v=1';
import { mouth } from './mouth.js?v=1';
import { startLesson, PATTERNS } from './lessons.js?v=1';

const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
const E = new Engine(), lips = mouth($('#lips'));
const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], COL = { b: '#ff4f7b', t: '#ffcc1f', k: '#43dcec' }, LET = { b: 'B', t: 'T', k: 'K' };
const S = { bars: 2, target: 'mic', clips: [null, null, null, null], asked: false };


const say = t => { if ($('#say').textContent !== t) $('#say').textContent = t; };
let tt; function toast(t, act, fn) { const b = $('#toast'); b.replaceChildren(t); if (act) b.append(el('button', { textContent: act, onclick() { b.classList.remove('show'); fn(); } })); b.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => b.classList.remove('show'), act ? 7000 : 4500); }

// ---- Microphone ----
function getMic() {
  if (E.stream) return Promise.resolve(true);
  return new Promise(done => {
    const d = $('#askmic'); let used = false; d.showModal();
    d.onclose = () => { if (!used) done(false); };
    d.querySelectorAll('.btns button').forEach(b => b.onclick = async () => {
      used = true; d.close();
      try { await E.mic(b.value === '1'); done(true); }
      catch (e) { toast(e.name === 'NotFoundError' ? 'No microphone found. Plug one in and try again.' : e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it in the address bar, then try again.' : 'The microphone could not start. Another app may be using it.'); done(false); }
    });
  });
}
E.addEventListener('mic', paint);
$('#micb').onclick = async () => { if (E.stream) { E.stream.getTracks().forEach(t => t.stop()); E.stream = null; E.level = 0; E.rebuildLive(); paint(); } else await getMic(); };
$('#hear').onclick = () => { if (!E.phones) return toast('This needs headphones, or the speakers would howl. Turn the microphone off and on to change your answer.'); E.hear = !E.hear; E.setHear(); paint(); };

// ---- Transport ----
$('#rec').onclick = async () => {
  if (E.rec) return E.cancel();
  if (E.tracks.length >= 6) return toast('Six loops is the limit. Remove one to record another.');
  await E.start(); if (!E.stream && !(await getMic())) { if (!E.stream) toast('Without a microphone you can still record the sound pads.', 'Record pads', () => { select('mic'); E.record(S.bars); }); return; }
  select('mic'); E.record(S.bars);
};
$('#play').onclick = async () => { await E.start(); E.playing ? E.stop() : E.play(); };
$$('[data-bars]').forEach(b => b.onclick = () => { S.bars = +b.dataset.bars; paint(); save(); });
$('#click').onclick = () => { E.click = !E.click; paint(); };
$('#bpm').oninput = e => { E.bpm = +e.target.value; $('#bpmv').textContent = E.bpm + ' BPM'; if (E.playing) { E.stop(); E.play(); } save(); };
$('#guide').append(el('option', { value: '', textContent: 'None' }), ...PATTERNS.map((p, i) => el('option', { value: i, textContent: p.name })));
$('#guide').onchange = async e => { const p = PATTERNS[e.target.value]; E.guide = p?.steps || null; drawSteps(); if (p) { if (!E.tracks.length && !E.playing) { E.bpm = p.bpm; paint(); } await E.start(); if (!E.playing) E.play(); } };
const steps = Array.from({ length: 16 }, () => el('i')); $('#steps').append(...steps);
function drawSteps() { steps.forEach((s, i) => { const q = E.guide?.[i]; s.className = LET[q] ? q : ''; s.textContent = LET[q] || ''; }); }

E.addEventListener('state', () => paint());
E.addEventListener('empty', () => { paint(); toast(E.stream ? 'That take was silent, so it was not kept. Move closer to the microphone.' : 'Nothing was played, so nothing was kept.'); });
E.addEventListener('recorded', e => { save(); if (E.tracks.length === 1) toast('That is your first loop. Record another on top, or tap it to change its voice.'); });
E.addEventListener('track', e => { drawWave(e.detail); });

// ---- Loops ----
const tname = t => t.name || (t.raw && t.onsets.length > t.bars * 2 ? 'Mouth' : t.raw ? 'Voice' : 'Pads');
function drawTracks() {
  const box = $('#tracks'); box.replaceChildren(); $('#clear').hidden = !E.tracks.length;
  if (!E.tracks.length) return box.append(el('div', { className: 'empty' }, el('p', { textContent: 'Every recording lands here and repeats on the beat. Stack up to six: a beat first, then a bass hum, then a tune.' }), el('button', { textContent: 'Try an example beat', onclick: demo })));
  E.tracks.forEach((t, i) => {
    const cv = el('canvas', { onclick: () => select(t) }); cv.setAttribute('aria-hidden', 'true');
    const fx = FX.find(f => f[0] === t.voice.fx), sub = [t.voice.tune && 'Auto-tune', t.voice.fx !== 'none' && fx[1], t.tight && 'timing fixed'].filter(Boolean).join(', ') || (t.bars === 1 ? '1 bar' : t.bars + ' bars');
    const row = el('div', { className: 'track' + (S.target === t ? ' sel' : '') + (t.mute ? ' mute' : '') },
      el('button', { className: 'nm', onclick: () => select(t), title: 'Change this loop\'s voice' }, `${i + 1}. ${tname(t)}`, el('small', { textContent: sub })), cv,
      el('div', { className: 'ct' }, el('input', { type: 'range', min: 0, max: 1.4, step: .02, value: t.vol, ariaLabel: `Loop ${i + 1} volume`, title: 'Volume', oninput() { t.vol = +this.value; E.mix(t); save(); } }),
        el('button', { textContent: 'Mute', ariaPressed: String(t.mute), onclick() { t.mute = !t.mute; E.mix(t); drawTracks(); save(); } }),
        el('button', { textContent: '×', ariaLabel: `Delete loop ${i + 1}`, title: 'Delete', onclick() { const at = E.tracks.indexOf(t); if (S.target === t) S.target = 'mic'; E.remove(t); paint(); save(); toast('Loop deleted.', 'Undo', () => { E.tracks.splice(at, 0, t); if (E.playing) E.run(t); paint(); save(); }); } })));
    t.cv = cv; box.append(row); drawWave(t);
  });
}
function drawWave(t) {
  const c = t.cv; if (!c?.isConnected || !t.buf) return; const w = c.width = c.clientWidth * devicePixelRatio, h = c.height = c.clientHeight * devicePixelRatio, g = c.getContext('2d', { willReadFrequently: true }), d = t.buf.getChannelData(0), n = Math.max(1, Math.floor(w / (4 * devicePixelRatio))), k = d.length / n;
  t.peaks = []; let top = 0.05; for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * k); j < (i + 1) * k; j += 8) m = Math.max(m, Math.abs(d[j])); t.peaks.push(m); top = Math.max(top, m); }
  g.fillStyle = '#32278a'; for (let i = 1; i < t.bars * 4; i++) g.fillRect(Math.round(i * w / t.bars / 4), 0, (i % 4 ? 1 : 3) * devicePixelRatio, h);
  const marks = []; t.onsets.forEach(o => marks.push([(o.at - t.nudge) / E.sr, o.type])); t.hits.forEach(q => marks.push([q.t, SOUNDS[q.id]?.kind || 'd'])); marks.sort((a, b) => a[0] - b[0]); t.marks = marks;
  let mi = -1; t.peaks.forEach((m, i) => { const at = (i + 1) * k / E.sr; while (mi + 1 < marks.length && marks[mi + 1][0] < at) mi++; g.fillStyle = COL[marks[Math.max(0, mi)]?.[1]] || '#b79bff'; const q = Math.max(2, m / top * h * .9); g.fillRect(i * w / n, (h - q) / 2, w / n * .7, q); });
  t.img = g.getImageData(0, 0, w, h);
}
$('#clear').onclick = () => { const old = E.tracks; old.forEach(t => E.stopTrack(t)); E.tracks = []; S.target = 'mic'; E.stop(); paint(); save(); toast('All loops cleared.', 'Undo', () => { E.tracks = old; paint(); save(); }); };

async function demo() {
  await E.start(); E.stop(); E.bpm = 92; const st = E.bar / 16, H = (s, id, g) => ({ id, t: s * st, g });
  const beat = [], add = (p, id, o = 0) => [...p].forEach((c, i) => c === 'x' && beat.push(H(i + o, id)));
  for (const o of [0, 16]) { add('x.....x..xx.....', 'boots', o); add('....x.......x...', 'cats', o); }
  const hats = []; for (let i = 0; i < 32; i += 2) hats.push(H(i, 'hat', i % 4 ? .7 : .4)); hats.push(H(15, 'hat', .4), H(29, 'hat', .4), H(31, 'hat', .4));
  E.tracks = [E.newTrack({ name: 'Boots & cats', bars: 2, hits: beat }), E.newTrack({ name: 'And, and, and', bars: 2, hits: hats, vol: .7 }), E.newTrack({ name: 'Bubbles', bars: 1, hits: [H(6, 'bubble'), H(11, 'bubble', .5)], vol: .5, voice: clean() }), E.newTrack({ name: 'Crowd', bars: 4, hits: [H(48, 'suck', .5), H(0, 'crowd', .5)], vol: .5 })];
  await Promise.all(E.tracks.map(t => E.prepare(t))); paint(); E.play(); save();
}

// ---- Voice ----
const cur = () => S.target === 'mic' ? E.live : S.target.voice;
function select(t) { S.target = t; paint(); }
let vt; function changed() {
  const t = S.target; paintVoice(); clearTimeout(vt);
  vt = setTimeout(async () => { if (t === 'mic') E.rebuildLive(); else if (t.bars) { await E.prepare(t); drawTracks(); } else await E.clipRender(t); save(); }, 140);
}
$('#fx').append(...FX.map(([id, name]) => { const b = el('button', { textContent: name, onclick() { cur().fx = id; changed(); } }); b.dataset.fx = id; return b; }));
$('#amtr').oninput = e => { cur().amt = +e.target.value; changed(); };
$('#tune').onclick = () => { cur().tune = !cur().tune; changed(); };
$('#key').append(...NOTES.map((n, i) => el('option', { value: i, textContent: n })));
const TP = { soft: { speed: 120, strength: .7 }, pop: { speed: 30, strength: 1 }, hard: { speed: 0, strength: 1 } };
$$('[data-t]').forEach(b => b.onclick = () => { Object.assign(cur(), TP[b.dataset.t]); changed(); });
const bind = (q, k, num = true) => $(q).addEventListener('input', e => { cur()[k] = num ? +e.target.value : e.target.value; changed(); });
bind('#key', 'key'); bind('#scale', 'scale', false); bind('#tspeed', 'speed'); bind('#tstr', 'strength'); bind('#shift', 'shift');
$('#tight').onclick = () => { S.target.tight = !S.target.tight; changed(); };
$('#nudge').oninput = e => { const t = S.target; t.auto ??= t.nudge; t.nudge = t.auto - Math.round(e.target.value / 1000 * E.sr); t.moved = +e.target.value; changed(); };
function paintVoice() {
  const v = cur(), t = S.target, i = E.tracks.indexOf(t), f = FX.find(q => q[0] === v.fx);
  const box = $('#target'); box.replaceChildren(t === 'mic' ? (v.fx === 'reverse' ? 'Plays backwards once recorded' : 'For my next recording') : i >= 0 ? `Changing loop ${i + 1}` : 'Changing my sound'); if (t !== 'mic') box.append(el('button', { textContent: 'Done', onclick: () => select('mic') }));
  $$('[data-fx]').forEach(b => { b.ariaPressed = String(b.dataset.fx === v.fx); }); $('#amt').hidden = !f[2]; $('#amt label').textContent = f[2]; $('#amtr').value = v.amt;
  $('#tune').ariaPressed = String(v.tune); $('#tset').classList.toggle('off', !v.tune);
  $('#key').value = v.key; $('#scale').value = v.scale; $('#tspeed').value = v.speed; $('#tspeed').nextSibling.textContent = v.speed ? v.speed + ' ms' : 'Instant'; $('#tstr').value = v.strength; $('#tstr').nextSibling.textContent = Math.round(v.strength * 100) + '%';
  $('#shift').value = v.shift; $('#shift').nextSibling.textContent = v.shift ? (v.shift > 0 ? '+' : '−') + Math.abs(v.shift) + ' notes' : 'Normal';
  $$('[data-t]').forEach(b => { const p = TP[b.dataset.t]; b.ariaPressed = String(p.speed === v.speed && p.strength === v.strength); });
  const loop = t !== 'mic' && !!t.bars && !!t.raw; $('#lset').hidden = !loop; if (loop) { $('#tight').ariaPressed = String(t.tight); $('#nudge').value = t.moved || 0; $('#nudge').nextSibling.textContent = (t.moved || 0) + ' ms'; }
  $('#pitch').hidden = t !== 'mic'; $('#pitch').textContent = E.stream ? 'Sing a note' : 'Turn the mic on to see notes';
}
const nn = m => NOTES[((Math.round(m) % 12) + 12) % 12]; let pAt = 0;
E.addEventListener('pitch', e => { const { f, note } = e.detail; if (!f || note == null || !E.live.tune) return; pAt = performance.now(); const m = 69 + 12 * Math.log2(f / 440), c = Math.round((m - Math.round(m)) * 100); $('#pitch').textContent = `You ${nn(m)}${c ? ` ${c > 0 ? '+' : '−'}${Math.abs(c)}` : ''}, tuned to ${nn(note)}`; });

// ---- Pads ----
const KEYS = [...'12345678qwertyui'], CK = [...'zxcv'], padEl = {};
$('#pads').append(...PADS.map((id, i) => { const s = SOUNDS[id], b = padEl[KEYS[i]] = el('button', { onpointerdown(e) { if (e.button) return; press(id, b); }, onkeydown(e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); press(id, b); } } }, s.name, el('kbd', { textContent: KEYS[i].toUpperCase() })); b.style.setProperty('--c', COL[s.kind] || '#b79bff'); return b; }));
async function press(id, b) { b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 130); await E.start(); E.pad(id); const k = SOUNDS[id].kind; if (k && k !== 'd') show(k); }
$('#snap').onclick = () => { E.snap = !E.snap; paint(); };
let clipOn = -1, clipT;
function drawClips() {
  $('#clips').replaceChildren(...S.clips.map((c, i) => {
    const on = clipOn === i, b = padEl[CK[i]] = el('button', { onpointerdown(e) { if (e.button) return; clipTap(i, b); }, onkeydown(e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); clipTap(i, b); } } }, on ? 'Recording, tap to stop' : c ? `My sound ${i + 1}` : 'Empty', el('kbd', { textContent: CK[i].toUpperCase() }));
    const w = el('div', { className: 'cl' + (on ? ' on' : c ? '' : ' none') }, b); if (c && !on) w.append(el('button', { className: 'del', textContent: '×', ariaLabel: `Delete my sound ${i + 1}`, onclick() { S.clips[i] = null; if (S.target === c) S.target = 'mic'; paint(); save(); toast('Sound deleted.', 'Undo', () => { S.clips[i] = c; paint(); save(); }); } })); return w;
  }));
}
async function clipTap(i, b) {
  if (clipOn === i) return clipStop();
  if (S.clips[i]) { await E.start(); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 130); if (S.target !== S.clips[i]) select(S.clips[i]); return E.pad(null, S.clips[i]); }
  if (clipOn >= 0) return; if (!E.stream && !(await getMic())) return;
  if (E.playing && !E.phones) E.stop(); clipOn = i; E.clipStart(); drawClips(); clipT = setTimeout(clipStop, 4000);
}
async function clipStop() { clearTimeout(clipT); const i = clipOn; if (i < 0) return; await new Promise(r => setTimeout(r, 60)); clipOn = -1; const c = await E.clipEnd(); if (c) { S.clips[i] = c; E.hit(null, 0, .8, c.buf); save(); } else toast('Nothing was heard. Move closer and try again.'); drawClips(); }

addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || /^(SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase(), i = KEYS.indexOf(k), c = CK.indexOf(k);
  if (i >= 0) press(PADS[i], padEl[k]); else if (c >= 0) clipTap(c, padEl[k]);
  else if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('#play').click(); } else if (k === 'n') $('#rec').click();
});

// ---- Saving ----
$$('dialog .x').forEach(b => b.onclick = () => b.closest('dialog').close());
const down = (blob, name) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
$('#save').onclick = async () => { if (E.tap) return $('#show').click(); $('#sbl').hidden = !E.tracks.some(t => t.buf && !t.mute); $('#savebox').showModal(); };
$('#dl').onclick = async () => { const b = $('#dl'); b.disabled = true; b.textContent = 'Mixing'; try { down(await E.song(+$('#reps').value, $('#build').checked), 'boots-and-cats-song.wav'); $('#savebox').close(); toast('Song saved to your downloads.'); } finally { b.disabled = false; b.textContent = 'Save as a WAV file'; } };
$('#show').onclick = async () => { await E.start(); if (E.tap) { down(await E.takeEnd(), 'boots-and-cats-live.wav'); toast('Show saved to your downloads.'); } else { E.takeStart(); $('#savebox').close(); toast('Recording the show. Press Stop and save when you finish.'); } paint(); };

// Everything is kept in this browser so a reload doesn't lose it.
const db = () => new Promise((y, n) => { const r = indexedDB.open('boots-and-cats', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); });
let st; function save() { clearTimeout(st); st = setTimeout(async () => { try {
  const pick = t => ({ name: t.name, bars: t.bars, raw: t.raw, nudge: t.nudge, auto: t.auto, moved: t.moved, onsets: t.onsets, hits: t.hits, voice: t.voice, tight: t.tight, vol: t.vol, mute: t.mute });
  const o = { sr: E.sr, bpm: E.bpm, bars: S.bars, live: E.live, teach: E.teach, tracks: E.tracks.map(pick), clips: S.clips.map(c => c && { id: c.id, raw: c.raw, voice: c.voice }) };
  const d = await db(); d.transaction('s', 'readwrite').objectStore('s').put(o, 'now'); } catch { } }, 500); }
async function load() { try {
  const d = await db(), o = await new Promise((y, n) => { const r = d.transaction('s').objectStore('s').get('now'); r.onsuccess = () => y(r.result); r.onerror = n; }); if (!o) return;
  E.bpm = o.bpm; S.bars = o.bars; E.live = { ...clean(), ...o.live }; E.teach = o.teach || {}; if (!o.tracks.length && !o.clips.some(Boolean)) return;
  await E.start(); if (o.sr && o.sr !== E.sr) return; // recorded at another sound rate
  E.tracks = o.tracks.map(t => E.newTrack(t)); S.clips = o.clips; paint();
  await Promise.all([...E.tracks.map(t => E.prepare(t)), ...S.clips.filter(Boolean).map(c => E.clipRender(c))]); paint();
} catch (e) { console.warn(e); } }

// ---- Moving parts ----
function show(type) { lips.hit(type); const f = $('#fly'); if (f.childElementCount > 7) f.firstChild.remove(); const a = (Math.random() - .5) * 2.2, b = el('b', { textContent: LET[type] || '!' }); b.style.cssText = `color:${COL[type] || '#b79bff'};--x:${Math.sin(a) * 170}px;--y:${-Math.cos(a) * 95 - 20}px;--r:${a * 22}deg`; b.onanimationend = () => b.remove(); f.append(b); }
E.addEventListener('hit', e => { if (!$('#lesson').open) show(e.detail.type); });
let last = 0, prev = 0, lv = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; if (!E.ready || !E.ctx) return;
  lv = Math.max(E.level, lv - dt * 3); $('#micb').style.setProperty('--lv', Math.min(1, lv * 1.6));
  const p = E.pos; let sing = E.stream && performance.now() - pAt < 120 ? Math.min(1, lv * 2) : 0; lips.step(dt, sing);
  const s = E.playing ? ((Math.floor(p * 16) % 16) + 16) % 16 : -1; steps.forEach((x, i) => x.classList.toggle('now', i === s));
  if (E.playing) {
    if (E.rec) { const left = E.rec.start - (E.ctx.currentTime - E.outLat); if (left > 0) { const b = Math.ceil(left / E.bar * 4); say(b <= 4 ? `Get ready: ${b}` : 'Recording starts when the loop comes around.'); } else say(`Recording. ${Math.max(1, Math.ceil(E.rec.bars * 4 + left / E.bar * 4))} beats left.`); }
    for (const t of E.tracks) if (t.cv?.isConnected && t.img) { const c = t.cv, g = c.getContext('2d'), q = ((p % t.bars) + t.bars) % t.bars; g.putImageData(t.img, 0, 0); g.fillStyle = '#fff'; g.fillRect(q / t.bars * c.width, 0, 3 * devicePixelRatio, c.height);
      // The mouth joins in with the loops it plays.
      if (!t.mute && !$('#lesson').open && p > 0) { const a = (((prev % t.bars) + t.bars) % t.bars) * E.bar, b = q * E.bar; for (const [m, k] of t.marks || []) if (k !== 'd' && (a <= b ? m >= a && m < b : m >= a || m < b)) lips.hit(k); } }
    prev = p;
  }
}
requestAnimationFrame(frame);

function paint() {
  const rec = !!E.rec; $('#rec').classList.toggle('on', rec); $('#rec span').textContent = rec ? 'Cancel' : 'Record'; $('#play').textContent = E.playing ? 'Stop' : 'Play'; $('#play').disabled = !E.playing && !E.tracks.length && !E.guide;
  $$('[data-bars]').forEach(b => b.ariaPressed = String(+b.dataset.bars === S.bars)); $('#click').ariaPressed = String(E.click);
  const lock = E.tracks.length > 0; $('#bpm').value = E.bpm; $('#bpm').disabled = lock || rec; $('#bpmv').textContent = E.bpm + ' BPM' + (lock ? ' (set)' : ''); $('#bpmv').title = lock ? 'Your loops were recorded at this speed. Clear them to change it.' : '';
  $('#micb').textContent = E.stream ? 'Microphone on' : 'Turn microphone on'; if (!E.stream) $('#micb').style.setProperty('--lv', 0); $('#hear').ariaPressed = String(E.phones && E.hear); $('#snap').ariaPressed = String(E.snap); $('#save').textContent = E.tap ? 'Stop and save' : 'Save song'; $('#save').classList.toggle('pop', !!E.tap);
  if (!rec) say(!E.tracks.length ? 'Press Record and make a beat with your mouth.' : E.playing ? 'Press Record to add another loop.' : 'Press Play to hear your loops.');
  if (S.target !== 'mic' && !E.tracks.includes(S.target) && !S.clips.includes(S.target)) S.target = 'mic';
  drawTracks(); drawClips(); paintVoice();
}
addEventListener('resize', () => E.tracks.forEach(drawWave));
$('#learn').onclick = () => { E.stop(); startLesson({ E, getMic, save, el, record() { $('#lesson').close(); $('#rec').click(); }, copy(i) { $('#lesson').close(); $('#guide').value = i; $('#guide').onchange({ target: $('#guide') }); } }); };
drawSteps(); paint(); load().then(paint);
window.bnc = { E, S, select, changed, demo, show, lips };
