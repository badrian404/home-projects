import { Engine, FX, clean, MAX_LAYERS } from './audio.js?v=6';
import { SOUNDS, PADS } from './sounds.js?v=6';
import { mouth } from './mouth.js?v=6';
import { startLesson, PATTERNS } from './lessons.js?v=6';
import { pack, unpack, toRate } from './project.js?v=6';
import { ROLES, STYLES, STEPS, PROMPTS, FILLS, WHY, lane, suggestMap, placeLayer } from './guide.js?v=6';

const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids.filter(k => k != null && k !== false)); return e; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const E = new Engine(), lips = mouth($('#lips'));
const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'], COL = { b: '#ff4f7b', t: '#ffcc1f', k: '#43dcec' }, LET = { b: 'B', t: 'T', k: 'K' };
const KIND = { b: ['Kick', 'kick'], t: ['Hi-hat', 'hats'], k: ['Snare', 'snare'], low: ['Low hum', 'bass'], note: ['Note', 'tune'] };
const S = { bars: 2, target: 'mic', clips: [], view: 'layers', guide: true, step: 0, idea: 0, style: 0, styled: false, prompt: 0, snd: null, draft: Array(16).fill(0), map: null, auto: true, title: '' };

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
      try { await openMic(b.value === '1'); done(true); }
      catch (e) { toast(e.name === 'NotFoundError' ? 'No microphone found. Plug one in and try again.' : e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it in the address bar, then try again.' : 'The microphone could not start. Another app may be using it.'); done(false); }
    });
  });
}
E.addEventListener('mic', () => { paint(); inputs(); });
E.addEventListener('unplugged', () => toast('The microphone was disconnected. Plug it back in or choose another one.'));
// Which microphone to use. Browsers only tell the names once the microphone has been allowed.
let input = { id: '', name: '' }; try { input = JSON.parse(localStorage.getItem('beat-labs-input')) || input; } catch { }
async function openMic(phones) {
  await inputs();
  try { await E.mic(phones, input.id); }
  catch (e) { if (!input.id || !['OverconstrainedError', 'NotFoundError', 'NotReadableError'].includes(e.name)) throw e;
    const was = input.name; await E.mic(phones); toast(`${was || 'The chosen microphone'} is not available, so the default one is on.`); }
}
async function inputs() {
  let all = [], every = []; try { every = await navigator.mediaDevices.enumerateDevices(); all = every.filter(d => d.kind === 'audioinput'); } catch { }
  outputs(every.filter(d => d.kind === 'audiooutput'));
  const named = all.some(d => d.label), usual = all.find(d => d.deviceId === 'default')?.label.replace(/^Default - /, ''), list = all.filter(d => d.label && !['default', 'communications'].includes(d.deviceId)), box = $('#input');
  $('#find').hidden = named; box.hidden = !named; if (!named) return;
  // Device ids can change between visits, so fall back to the name.
  if (input.id && !list.some(d => d.deviceId === input.id)) { const same = list.find(d => d.label === input.name); if (same) input.id = same.deviceId; }
  box.replaceChildren(el('option', { value: '', textContent: usual ? `Default (${usual})` : 'Default microphone' }), ...list.map(d => el('option', { value: d.deviceId, textContent: d.label })));
  if (input.id && !list.some(d => d.deviceId === input.id)) box.append(el('option', { value: input.id, textContent: `${input.name} (not connected)` }));
  // Show the one that is really in use, which can differ when the chosen one is missing.
  const live = E.stream?.getAudioTracks()[0].getSettings().deviceId; box.value = live && live !== input.id && list.every(d => d.deviceId !== input.id) ? '' : input.id;
}
// Where the music plays. Only some browsers let a page choose.
let output = { id: '', name: '' }; try { output = JSON.parse(localStorage.getItem('beat-labs-output')) || output; } catch { }
const canOut = 'setSinkId' in (window.AudioContext || class { }).prototype; $('#outrow').hidden = !canOut;
async function useOut(id) { try { await E.setOut(id); return true; } catch { await E.setOut('').catch(() => { }); return false; } }
function outputs(all) {
  if (!canOut) return;
  const named = all.some(d => d.label), usual = all.find(d => d.deviceId === 'default')?.label.replace(/^Default - /, ''), list = all.filter(d => d.label && !['default', 'communications'].includes(d.deviceId)), box = $('#output');
  $('#findout').hidden = named; box.hidden = !named; if (!named) return;
  let there = list.find(d => d.deviceId === output.id); if (output.id && !there && (there = list.find(d => d.label === output.name))) output.id = there.deviceId;
  box.replaceChildren(el('option', { value: '', textContent: usual ? `Default (${usual})` : 'Default speakers' }), ...list.map(d => el('option', { value: d.deviceId, textContent: d.label })));
  const want = there ? output.id : ''; box.value = want;
  if ((E.sink || '') !== want) { if (E.sink && !want && E.stream && E.phones && E.hear) { E.hear = false; E.mon.gain.value = 0; E.setHear(); $('#hear').ariaPressed = 'false'; } if (E.sink && !want) toast(`${output.name} was disconnected, so the music plays on the default device.`); useOut(want); }
}
E.addEventListener('noout', () => { E.setOut('').catch(() => { }); $('#output').value = ''; });
$('#findout').onclick = async () => {
  try { const m = await navigator.mediaDevices.getUserMedia({ audio: true }); await inputs(); m.getTracks().forEach(t => t.stop()); $('#output').focus(); }
  catch { toast('Browsers only list speakers after the microphone is allowed. Allow it in the address bar, then try again.'); }
};
$('#output').onchange = async e => {
  const o = e.target.selectedOptions[0], mic = E.stream;
  // Headphones may have become speakers, so close the microphone before the sound moves, then ask again.
  if (mic) { E.stream = null; mic.getTracks().forEach(t => t.stop()); E.level = 0; E.listen = false; E.rebuildLive(); }
  if (await useOut(o.value)) { output = { id: o.value, name: o.value ? o.textContent : '' }; try { localStorage.setItem('beat-labs-output', JSON.stringify(output)); } catch { } }
  else { output = { id: '', name: '' }; e.target.value = ''; toast('That device could not play. The default one is on.'); }
  paint(); if (mic) await getMic();
};
$('#find').onclick = getMic;
$('#input').onchange = async e => {
  const o = e.target.selectedOptions[0]; input = { id: o.value, name: o.value ? o.textContent.replace(/ \(not connected\)$/, '') : '' }; try { localStorage.setItem('beat-labs-input', JSON.stringify(input)); } catch { }
  if (!E.stream) return; e.target.disabled = true;
  try { await openMic(E.phones); } catch { toast('That microphone could not start. Another app may be using it.'); paint(); } finally { e.target.disabled = false; inputs(); }
};
navigator.mediaDevices?.addEventListener?.('devicechange', inputs); inputs();
$('#micb').onclick = async () => { if (E.stream) { E.stream.getTracks().forEach(t => t.stop()); E.stream = null; E.level = 0; E.listen = false; E.rebuildLive(); paint(); } else await getMic(); };
$('#hear').onclick = () => { if (!E.phones) return toast('This needs headphones, or the speakers would howl. Turn the microphone off and on to change your answer.'); E.hear = !E.hear; E.setHear(); paint(); };

// ---- Recording and playing ----
const step = () => S.guide ? STEPS[S.step] : null;
const layerOf = role => E.tracks.find(t => t.role === role && !t.seq);
async function record(again = false, role = step()?.role) {
  if (E.rec) return E.cancel();
  const into = role ? layerOf(role) : null;
  if (!into && E.tracks.length >= MAX_LAYERS) return toast(`${MAX_LAYERS} layers is the limit. Delete one to record another.`);
  await E.start(); listen(false);
  if (!E.stream && !(await getMic())) { if (!E.stream) toast('Without a microphone you can still record the ready-made sounds.', 'Record those', () => { select('mic'); E.record({ bars: S.bars, role: 'extra' }); }); return; }
  S.target = 'mic'; show2('layers'); setGuide(role === 'beat' ? 'all' : null); E.record({ bars: S.bars, into, role, again });
}
$('#rec').onclick = () => record(false);
const mapPlay = from => { if (E.playing) E.stop(); E.play(false, { secs: S.map, from }); };
$('#play').onclick = async () => { await E.start(); if (E.playing) return E.stop(); if (!E.phones) listen(false); S.view === 'song' && S.map ? mapPlay(0) : E.play(); };
$$('[data-bars]').forEach(b => b.onclick = () => { S.bars = +b.dataset.bars; paint(); save(); });
$('#click').onclick = () => { E.click = !E.click; paint(); };
let bt; function speed(v) { $('#bpm').value = v; $('#bpmv').textContent = v + ' BPM'; clearTimeout(bt); if (!E.ready) { E.bpm = v; return save(); } bt = setTimeout(async () => { await E.setBpm(v); save(); }, 150); }
$('#bpm').oninput = e => speed(+e.target.value);
$('#guide').append(el('option', { value: '', textContent: 'None' }), ...PATTERNS.map((p, i) => el('option', { value: i, textContent: p.name })));
$('#guide').onchange = async e => { const p = PATTERNS[e.target.value]; setGuide(); if (p) { if (!E.tracks.length && !E.playing) { E.bpm = p.bpm; paint(); } await E.start(); if (!E.playing) E.play(); } };
const steps = Array.from({ length: 16 }, () => el('i')); $('#steps').append(...steps);
// The letters to copy: from the guide's current step, or from the menu.
function setGuide(all) {
  const s = step(), l = all || s?.lane, had = E.guide; E.guide = l ? lane(STYLES[S.style], l) : PATTERNS[$('#guide').value]?.steps || null;
  $('#grow').hidden = !!l; steps.forEach((x, i) => { const q = E.guide?.[i]; x.className = LET[q] ? q : ''; x.textContent = LET[q] || ''; }); if (had !== E.guide) quietGuide();
}
function quietGuide() { const s = step(); E.guideOn = !s?.lane || s.id !== 'bass' && (!!E.rec || !E.tracks.some(t => t.role === s.role)); }

E.addEventListener('state', () => { quietGuide(); paint(); });
E.addEventListener('empty', () => { paint(); toast(E.stream ? 'That take was silent, so it was not kept. Move closer to the microphone.' : 'Nothing was played, so nothing was kept.'); });
E.addEventListener('recorded', e => { save(); paint(); });
E.addEventListener('rolled', () => { setTimeout(() => { paint(); const t = S.guide && layerOf(step().role) || E.tracks.at(-1); if (t?.takes.length > 1) toast(`${t.takes.length} takes recorded. Tap their numbers to compare them.`); }, 500); });
E.addEventListener('track', e => drawWave(e.detail));

// ---- Guide ----
function goStep(i) {
  S.step = Math.max(0, Math.min(STEPS.length - 1, i)); S.guide = true; const s = step(), st = STYLES[S.style]; S.idea = 0; S.target = 'mic';
  E.live = { ...clean(), key: E.live.key, scale: S.styled ? st.scale : E.live.scale, ...s.voice }; if (E.ctx) E.rebuildLive();
  S.view = s.id === 'extra' ? 'lab' : s.id === 'map' || s.id === 'done' ? 'song' : 'layers'; if (S.view !== 'lab') E.listen = false; setGuide(); quietGuide(); paint(); save();
}
const doneStep = s => s.role ? E.tracks.some(t => t.role === s.role) || ['kick', 'snare', 'hats'].includes(s.id) && !!layerOf('beat') : s.id === 'style' ? S.styled : s.id === 'extra' ? E.tracks.some(t => t.role === 'extra') : s.id === 'map' ? !!S.map : false;
function drawGuide() {
  const D = $('#gdots'), B = $('#gbody'), s = STEPS[S.step]; $('.guide').classList.toggle('shut', !S.guide);
  if (!S.guide) { D.replaceChildren(); return B.replaceChildren(el('div', { className: 'hd' }, el('h2', { id: 'gh', textContent: 'Song guide' }), el('button', { className: 'pop', textContent: 'Show the guide', onclick: () => goStep(S.step) }))); }
  D.replaceChildren(...STEPS.map((q, i) => el('button', { className: (i === S.step ? 'on' : '') + (doneStep(q) ? ' done' : ''), textContent: q.role ? ROLES[q.role] : { style: 'Style', extra: 'Own sound', map: 'Arrange', done: 'Save' }[q.id], onclick: () => goStep(i) })));
  const A = el('div', { className: 'btns' }), t = s.role && layerOf(s.role), r = E.rec, add = (textContent, onclick, className = '') => A.append(el('button', { textContent, onclick, className }));
  let note = '';
  if (r) { add(r.again ? 'Stop rolling' : 'Cancel', () => E.cancel(), 'pop'); note = r.again ? `Take ${(r.ses.count || 0) + 1}. Keep going, each pass is saved as a new take.` : ''; }
  else if (s.role) {
    add('Roll takes', () => record(true), doneStep(s) ? '' : 'pop'); add('Record once', () => record(false));
    if (s.lane && s.role !== 'bass' && !E.tracks.some(q => q.role === s.role)) add('Use a ready-made one', () => ready(s));
    if (s.id === 'kick' && !layerOf('beat')) add('Do the whole beat in one go', () => record(false, 'beat'));
    if (s.lesson) add('How do I make this sound?', () => lesson(s.lesson));
    note = t ? t.takes.length > 1 ? `You have ${t.takes.length} takes. Tap a number on the layer to compare, or roll more.` : 'Got it. Roll more takes, or go on.' : s.id === 'vocal' ? 'Roll takes keeps recording, one take after another, until you stop it.' : '';
  } else if (s.id === 'extra') { add(E.listen ? 'Listening' : 'Start listening', () => listen(!E.listen), doneStep(s) ? '' : 'pop'); add('Give me an idea', () => { S.prompt = (S.prompt + 1 + Math.floor(Math.random() * (PROMPTS.length - 1))) % PROMPTS.length; paint(); }); }
  else if (s.id === 'map') { add('Suggest again', suggest); add('Play the song', () => $('#play').click(), 'pop'); }
  else if (s.id === 'done') { add(E.song ? 'Stop' : 'Play the song', () => $('#play').click()); add('Save song', () => $('#save').click(), 'pop'); }
  const nav = el('div', { className: 'gnav' }, el('button', { textContent: 'Back', disabled: !S.step, onclick: () => goStep(S.step - 1) }), S.step < STEPS.length - 1 && el('button', { textContent: doneStep(s) || s.id === 'map' ? 'Next' : 'Skip', className: doneStep(s) ? 'pop' : '', onclick: () => goStep(S.step + 1) }), el('button', { className: 'ghost', textContent: 'Hide guide', onclick() { S.guide = false; setGuide(); paint(); save(); } }));
  B.replaceChildren(el('div', { className: 'hd' }, el('h2', { id: 'gh', textContent: `${S.step + 1}. ${s.title}` }), nav), el('p', { textContent: s.text }),
    s.ideas ? el('div', { className: 'idea' }, el('span', {}, el('b', { textContent: 'Try this: ' }), s.ideas[S.idea % s.ideas.length]), el('button', { textContent: 'Another idea', onclick() { S.idea++; drawGuide(); } })) : '',
    s.id === 'style' ? el('div', { className: 'styles' }, ...STYLES.map((q, i) => el('button', { ariaPressed: String(S.styled && S.style === i), onclick: () => style(i) }, q.name, el('small', { textContent: `${q.bpm} BPM, ${q.about}` })))) : '', A, note ? el('p', { className: 'small', textContent: note }) : '');
}
async function style(i) {
  const s = STYLES[i]; S.style = i; S.styled = true; E.live.scale = s.scale; await E.start(); await E.setBpm(s.bpm);
  // Let them hear the style's drums under what they have so far.
  E.guide = lane(s, 'all'); steps.forEach((x, k) => { const q = E.guide[k]; x.className = LET[q] ? q : ''; x.textContent = LET[q] || ''; }); E.guideOn = true; if (!E.playing) E.play(); E.guideOn = !['beat', 'kick', 'snare', 'hats'].some(r => E.tracks.some(t => t.role === r)); paint(); save();
}
async function ready(s) { if (E.tracks.length >= MAX_LAYERS) return toast(`${MAX_LAYERS} layers is the limit.`); await E.start(); const src = { b: 'boots', k: 'cats', t: 'hat' }[s.lane]; await E.seqLayer(src, null, [...STYLES[S.style][s.lane]].map(c => +(c === 'x')), s.role); quietGuide(); if (!E.playing) E.play(); paint(); save(); }
const lesson = at => { E.stop(); listen(false); startLesson({ E, getMic, save, el, guide() { $('#lesson').close(); goStep(0); }, copy(i) { $('#lesson').close(); S.guide = false; $('#guide').value = i; paint(); $('#guide').onchange({ target: $('#guide') }); } }, at); };
$('#learn').onclick = () => lesson();

// ---- Layers ----
const tname = t => { if (t.name) return t.name; const same = E.tracks.filter(q => q.role === t.role && !q.name), i = same.indexOf(t); return ROLES[t.role] + (i > 0 ? ' ' + (i + 1) : ''); };
function drop(t) { const at = E.tracks.indexOf(t); if (S.target === t) S.target = 'mic'; E.remove(t); quietGuide(); paint(); save(); toast('Layer deleted.', 'Undo', () => { E.tracks.splice(at, 0, t); if (E.playing && !E.song) E.run(t); paint(); save(); }); }
function drawTracks() {
  const box = $('#tracks'); box.replaceChildren(); $('#clear').hidden = !E.tracks.length;
  if (!E.tracks.length) return box.append(el('div', { className: 'empty' }, el('p', { textContent: `Each part you record becomes a layer that repeats on the beat. Stack up to ${MAX_LAYERS}.` }), el('button', { textContent: 'Hear an example song', onclick: demo })));
  E.tracks.forEach(t => {
    const cv = el('canvas', { onclick: () => select(t) }); cv.setAttribute('aria-hidden', 'true'); const n = tname(t);
    const fx = FX.find(f => f[0] === t.voice.fx), sub = [t.voice.tune && 'Auto-tune', t.voice.fx !== 'none' && fx[1], t.tight && 'timing fixed'].filter(Boolean).join(', ') || (t.bars === 1 ? '1 bar' : t.bars + ' bars');
    const row = el('div', { className: 'track' + (S.target === t ? ' sel' : '') + (t.mute ? ' mute' : '') },
      el('button', { className: 'nm', onclick: () => select(t), title: 'Change how this layer sounds' }, n, el('small', { textContent: sub })), cv,
      el('div', { className: 'ct' }, el('input', { type: 'range', min: 0, max: 1.4, step: .02, value: t.vol, ariaLabel: `${n} volume`, title: 'Volume', oninput() { t.vol = +this.value; E.mix(t); save(); } }),
        el('button', { textContent: 'Mute', ariaPressed: String(t.mute), onclick() { t.mute = !t.mute; E.mix(t); drawTracks(); save(); } }),
        el('button', { textContent: '×', ariaLabel: `Delete ${n}`, title: 'Delete', onclick: () => drop(t) })),
      t.takes.length > 1 && el('div', { className: 'takes', role: 'group', ariaLabel: 'Takes' }, el('span', { textContent: 'Takes' }), ...t.takes.map((k, i) => el('button', { textContent: i + 1, ariaLabel: `Take ${i + 1}`, ariaPressed: String(i === t.at), onclick() { E.useTake(t, i); paint(); save(); } })),
        el('button', { className: 'ghost', textContent: `Delete take ${t.at + 1}`, onclick() { const i = t.at; t.takes.splice(i, 1); t.at = -1; E.useTake(t, Math.min(i, t.takes.length - 1)); paint(); save(); } })));
    t.cv = cv; box.append(row); drawWave(t);
  });
}
function drawWave(t) {
  const c = t.cv; if (!c?.isConnected || !t.buf || !c.clientWidth) return; const w = c.width = c.clientWidth * devicePixelRatio, h = c.height = c.clientHeight * devicePixelRatio, g = c.getContext('2d', { willReadFrequently: true }), d = t.buf.getChannelData(0), n = Math.max(1, Math.floor(w / (4 * devicePixelRatio))), k = d.length / n;
  t.peaks = []; let top = 0.05; for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * k); j < (i + 1) * k; j += 8) m = Math.max(m, Math.abs(d[j])); t.peaks.push(m); top = Math.max(top, m); }
  g.fillStyle = '#32278a'; for (let i = 1; i < t.bars * 4; i++) g.fillRect(Math.round(i * w / t.bars / 4), 0, (i % 4 ? 1 : 3) * devicePixelRatio, h);
  const marks = [], q = t.bpm / E.bpm, sung = ['vocal', 'bass', 'tune'].includes(t.role), own = { kick: 'b', snare: 'k', hats: 't' }[t.role]; if (!sung) t.onsets.forEach(o => marks.push([(o.at - t.nudge) / E.sr * q, own || o.type])); t.hits.forEach(x => marks.push([x.t * q, own || SOUNDS[x.id]?.kind || 'd'])); marks.sort((a, b) => a[0] - b[0]); t.marks = marks;
  let mi = -1; t.peaks.forEach((m, i) => { const at = (i + 1) * k / E.sr; while (mi + 1 < marks.length && marks[mi + 1][0] < at) mi++; g.fillStyle = COL[marks[Math.max(0, mi)]?.[1]] || '#b79bff'; const y = Math.max(2, m / top * h * .9); g.fillRect(i * w / n, (h - y) / 2, w / n * .7, y); });
  t.img = g.getImageData(0, 0, w, h);
}
$('#clear').onclick = () => { const old = E.tracks, m = S.map; E.stop(); E.tracks = []; S.map = null; S.auto = true; const name = S.title; S.title = ''; goStep(0); toast('Everything cleared.', 'Undo', () => { E.tracks = old; S.map = m; S.title = name; paint(); save(); }); };

async function demo() {
  await E.start(); E.stop(); E.tracks = []; S.style = 0; S.styled = true; await E.setBpm(88); const st = STYLES[0], on = p => [...p].map(c => +(c === 'x')), quiet = (t, v) => { t.vol = v; };
  await E.seqLayer('boots', null, on(st.b), 'kick'); await E.seqLayer('cats', null, on(st.k), 'snare'); quiet(await E.seqLayer('hat', null, on(st.t), 'hats'), .6);
  const q = E.bar / 16, H = (s, id, g) => ({ id, t: s * q, g }), more = [E.newTrack({ role: 'bass', bars: 2, hits: [H(0, 'wub', .5), H(16, 'wub', .5), H(24, 'wub', .4)], vol: .7 }), E.newTrack({ role: 'extra', name: 'Bubbles', bars: 1, hits: [H(6, 'bubble', .7), H(11, 'bubble', .5)], vol: .6 }), E.newTrack({ role: 'vocal', bars: 4, hits: [H(0, 'crowd', .7), H(60, 'suck', .5)], vol: .5 })];
  E.tracks.push(...more); await Promise.all(more.map(t => E.prepare(t))); S.map = null; S.auto = true; if (S.guide) goStep(STEPS.findIndex(q => q.id === 'map')); show2('song'); mapPlay(0); save();
}

// ---- Views ----
function show2(v) { S.view = v; if (v !== 'lab') E.listen = false; paint(); }
$$('[data-v]').forEach(b => b.onclick = () => { if (E.song && b.dataset.v !== 'song') E.stop(); show2(b.dataset.v); save(); });

// ---- Voice ----
const cur = () => S.target === 'mic' ? E.live : S.target.voice;
function select(t) { S.target = t; paint(); }
function playClip(c) { if (!c?.buf) return; E.hit(null, 0, .8, c.buf); if (!E.phones) E.deaf = E.ctx.currentTime + c.buf.duration + .25; }
let vt; function changed() {
  const t = S.target; paintVoice(); clearTimeout(vt);
  vt = setTimeout(async () => {
    if (t === 'mic') E.rebuildLive(); else if (t.bars) { await E.prepare(t); drawTracks(); }
    else { await E.clipRender(t); if (!(E.playing && inSong(t.id))) playClip(t); await Promise.all(E.tracks.filter(q => q.seq?.src === t.id).map(q => E.seqSet(q, t))); drawIdeas(); }
    save(); }, 140);
}
$('#fx').append(...FX.map(([id, name]) => { const b = el('button', { textContent: name, onclick() { cur().fx = id; changed(); } }); b.dataset.fx = id; return b; }));
$('#amtr').oninput = e => { cur().amt = +e.target.value; changed(); };
$('#tune').onclick = () => { cur().tune = !cur().tune; changed(); };
$('#key').append(...NOTES.map((n, i) => el('option', { value: i, textContent: n })));
$('#role').append(...Object.entries(ROLES).map(([value, textContent]) => el('option', { value, textContent })));
$('#role').onchange = e => { S.target.role = e.target.value; S.target.name = ''; changed(); paint(); };
const TP = { soft: { speed: 120, strength: .7 }, pop: { speed: 30, strength: 1 }, hard: { speed: 0, strength: 1 } };
$$('[data-t]').forEach(b => b.onclick = () => { Object.assign(cur(), TP[b.dataset.t]); changed(); });
const bind = (q, k, num = true) => $(q).addEventListener('input', e => { cur()[k] = num ? +e.target.value : e.target.value; changed(); });
bind('#key', 'key'); bind('#scale', 'scale', false); bind('#tspeed', 'speed'); bind('#tstr', 'strength'); bind('#shift', 'shift');
$('#tight').onclick = () => { S.target.tight = !S.target.tight; changed(); };
$('#nudge').oninput = e => { const t = S.target; t.auto ??= t.nudge; t.nudge = t.auto - Math.round(e.target.value / 1000 * E.sr); t.moved = +e.target.value; changed(); };
function paintVoice() {
  const v = cur(), t = S.target, f = FX.find(q => q[0] === v.fx), idea = S.clips.includes(t);
  const box = $('#target'); box.replaceChildren(t === 'mic' ? (v.fx === 'reverse' ? 'Plays backwards once recorded' : 'For my next recording') : `Changing ${idea ? t.name : tname(t)}`); if (t !== 'mic') box.append(el('button', { textContent: 'Done', onclick: () => select('mic') }));
  $('.voice').hidden = S.view === 'song' || S.view === 'lab' && !idea || t !== 'mic' && !idea && !t.raw && !t.hits.length;
  $$('[data-fx]').forEach(b => { b.ariaPressed = String(b.dataset.fx === v.fx); }); $('#amt').hidden = !f[2]; $('#amt label').textContent = f[2]; $('#amtr').value = v.amt;
  $('#tune').ariaPressed = String(v.tune); $('#tset').classList.toggle('off', !v.tune);
  $('#key').value = v.key; $('#scale').value = v.scale; $('#tspeed').value = v.speed; $('#tspeed').nextSibling.textContent = v.speed ? v.speed + ' ms' : 'Instant'; $('#tstr').value = v.strength; $('#tstr').nextSibling.textContent = Math.round(v.strength * 100) + '%';
  $('#shift').value = v.shift; $('#shift').nextSibling.textContent = v.shift ? (v.shift > 0 ? '+' : '−') + Math.abs(v.shift) + ' notes' : 'Normal';
  $$('[data-t]').forEach(b => { const p = TP[b.dataset.t]; b.ariaPressed = String(p.speed === v.speed && p.strength === v.strength); });
  const loop = t !== 'mic' && !!t.bars; $('#lset').hidden = !loop; if (loop) { $('#role').value = t.role; $('#tight').hidden = $('#nudge').parentElement.hidden = !t.raw; $('#tight').ariaPressed = String(t.tight); $('#nudge').value = t.moved || 0; $('#nudge').nextSibling.textContent = (t.moved || 0) + ' ms'; }
  $('#pitch').hidden = t !== 'mic'; $('#pitch').textContent = E.stream ? 'Sing a note' : 'Turn the mic on to see notes';
}
const nn = m => NOTES[((Math.round(m) % 12) + 12) % 12]; let pAt = 0;
E.addEventListener('pitch', e => { const { f, note } = e.detail; if (!f || note == null || !E.live.tune) return; pAt = performance.now(); const m = 69 + 12 * Math.log2(f / 440), c = Math.round((m - Math.round(m)) * 100); $('#pitch').textContent = `You ${nn(m)}${c ? ` ${c > 0 ? '+' : '−'}${Math.abs(c)}` : ''}, tuned to ${nn(note)}`; });

// ---- Sound Lab ----
const inSong = id => E.tracks.find(t => t.seq?.src === id);
async function listen(on) {
  if (on) { if (!E.stream && !(await getMic())) return paint(); if (!E.phones) E.stop(); if (E.rec) E.cancel(); E.gate = null; }
  if (E.listen === on) return; E.listen = on; if (on) { S.view = 'lab'; if (S.target === 'mic') { E.live = clean(); E.rebuildLive(); } } paint();
}
$('#listen').onclick = () => listen(!E.listen);
E.addEventListener('idea', e => {
  const c = e.detail; if (S.clips.length >= 24) { listen(false); return toast('The lab holds 24 sounds. Delete some to make room.'); }
  const base = c.type === 'note' ? `Note ${nn(69 + 12 * Math.log2(c.f / 440))}` : KIND[c.type][0]; let n = 1; while (S.clips.some(q => q.name === `${base} ${n}`)) n++; c.name = `${base} ${n}`;
  if (S.want) { Object.assign(c.voice, S.want); E.clipRender(c); }
  S.clips.push(c); pickSound(c); save();
});
function pickSound(x) { S.snd = x; const id = typeof x === 'string' ? x : x?.id, t = inSong(id); S.draft = t ? [...t.seq.on] : Array(16).fill(0); S.target = typeof x === 'string' || !x ? 'mic' : x; paint(); }
const KEYS = [...'12345678qwertyui'], CK = [...'asdfghjk'], padEl = {};
$('#pads').append(...PADS.map((id, i) => { const s = SOUNDS[id], b = padEl[KEYS[i]] = padBtn(s.name, KEYS[i], () => press(id, b)); b.dataset.pad = id; b.style.setProperty('--c', COL[s.kind] || '#b79bff'); return b; }));
function padBtn(name, key, fn) { return el('button', { onpointerdown(e) { if (!e.button) fn(); }, onkeydown(e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); fn(); } } }, name, key && el('kbd', { textContent: key.toUpperCase() })); }
const flash = b => { b?.classList.add('hit'); setTimeout(() => b?.classList.remove('hit'), 130); };
async function press(id, b) { flash(b); await E.start(); E.pad(id); if (!E.phones) E.deaf = E.ctx.currentTime + E.bufs[id].duration + .2; const k = SOUNDS[id].kind; if (k && k !== 'd') show(k); if (S.view === 'lab' && S.snd !== id && !E.rec) pickSound(id); }
async function tapIdea(c) { await E.start(); E.pad(c.id, c); if (!E.phones) E.deaf = E.ctx.currentTime + c.buf.duration + .25; if (S.view === 'lab' && S.snd !== c && !E.rec) pickSound(c); flash($(`[data-idea="${c.id}"]`)); }
$('#snap').onclick = () => { E.snap = !E.snap; paint(); };
function drawIdeas() {
  $('#listen').ariaPressed = String(E.listen); $('#listen').textContent = E.listen ? 'Stop listening' : 'Start listening'; $('#listen').className = E.listen ? '' : 'pop';
  const p = PROMPTS[S.prompt];
  $('#prompt').replaceChildren(el('div', { className: 'idea' }, el('span', {}, el('b', { textContent: `${p.s}: ` }), p.t), el('button', { textContent: S.want === p.v ? 'Effect on' : 'Use its effect', ariaPressed: String(S.want === p.v), title: 'New sounds get the effect that suits this idea', onclick() { S.want = S.want === p.v ? null : p.v; paint(); } }), el('button', { textContent: 'Another idea', onclick() { S.prompt = (S.prompt + 1) % PROMPTS.length; S.want = null; paint(); } })));
  $('#ideas').replaceChildren(...(S.clips.length ? S.clips.map((c, i) => { const b = padBtn(c.name, CK[i], () => tapIdea(c)); b.dataset.idea = c.id; b.style.setProperty('--c', COL[c.type] || '#b79bff');
    return el('div', { className: 'cl' + (S.snd === c ? ' sel' : '') }, b, el('button', { className: 'del', textContent: '×', ariaLabel: `Delete ${c.name}`, onclick() { S.clips.splice(i, 1); if (S.snd === c) pickSound(null); else paint(); save(); toast(`${c.name} deleted.`, 'Undo', () => { S.clips.splice(i, 0, c); paint(); save(); }); } })); })
    : [el('p', { className: 'small', textContent: E.listen ? 'Make any noise. Each one is caught and saved here by itself.' : 'Press Start listening and make noises. Every sound is caught by itself, so you can try ten in a row.' })]));
}
function drawEditor() {
  const x = S.snd, X = $('#editor'); if (!x) return X.replaceChildren(); const own = typeof x !== 'string', id = own ? x.id : x, name = own ? x.name : SOUNDS[x].name, t = inSong(id);
  const set = async on => { S.draft = on; if (t) { t.seq.on = [...on]; await E.seqSet(t, own ? x : null); save(); } drawEditor(); };
  X.replaceChildren(el('div', { className: 'hd' }, own ? el('input', { type: 'text', value: name, maxLength: 24, ariaLabel: 'Name of this sound', onchange() { x.name = this.value.trim() || name; const q = inSong(id); if (q) q.name = x.name; paint(); save(); } }) : el('h3', { textContent: name }), own && el('button', { textContent: 'Surprise me', title: 'A random mix of effects', onclick() { Object.assign(x.voice, clean(), { fx: pick(FX.slice(1))[0], amt: .3 + Math.random() * .7, shift: pick([-12, -7, -5, 0, 0, 0, 5, 7, 12]) }); changed(); paintVoice(); } }), own && el('button', { textContent: 'Plain again', onclick() { x.voice = clean(); changed(); } })),
    el('p', { className: 'small', textContent: 'Tap the squares where it should play. One row is one bar.' }),
    el('div', { className: 'grid' }, ...S.draft.map((v, i) => el('button', { ariaPressed: String(!!v), ariaLabel: `Step ${i + 1}`, onclick() { const d = [...S.draft]; d[i] = v ? 0 : 1; if (!v && !E.playing) own ? playClip(x) : E.hit(x); set(d); } }))),
    el('div', { className: 'chips' }, ...FILLS.map(([n, p]) => el('button', { textContent: n, onclick: () => set([...p].map(c => +(c === 'x'))) })), el('button', { textContent: 'Empty', onclick: () => set(Array(16).fill(0)) })),
    el('div', { className: 'btns' }, t ? el('button', { textContent: 'Remove from the song', onclick: () => drop(t) }) : el('button', { className: 'pop', textContent: 'Add to the song', async onclick() {
      if (E.tracks.length >= MAX_LAYERS) return toast(`${MAX_LAYERS} layers is the limit. Delete one first.`); await E.start(); if (!S.draft.some(Boolean)) S.draft = [...FILLS[own ? { b: 0, k: 1, t: 2 }[x.type] ?? 5 : 5][1]].map(c => +(c === 'x'));
      await E.seqLayer(id, own ? x : null, S.draft, own && STEPS[S.step].id !== 'extra' ? KIND[x.type][1] : 'extra', name); if (!E.phones) listen(false); if (!E.playing) E.play(); paint(); save(); toast(`${name} is in the song.`); } }), !t && E.tracks.length > 0 && el('span', { className: 'small', textContent: E.playing ? '' : 'It starts playing with your other layers.' })));
}

// ---- Song map ----
function suggest() { S.map = suggestMap(E.tracks); S.auto = true; if (E.song) mapPlay(0); paint(); save(); }
$('#resug').onclick = suggest;
let seen = ''; function syncMap() {
  const ids = E.tracks.map(t => t.id + t.role).join(); if (!E.tracks.length) { S.map = null; seen = ''; return; }
  if (!S.map) { if (S.view === 'song') { S.map = suggestMap(E.tracks); S.auto = true; } } else if (seen !== ids) { if (S.auto) { const m = suggestMap(E.tracks); S.map.splice(0, S.map.length, ...m); } else { const was = new Set(S.map.known || []); S.map.forEach(s => s.on = s.on.filter(i => E.tracks.some(t => t.id === i))); E.tracks.filter(t => !was.has(t.id)).forEach(t => placeLayer(S.map, t)); } if (E.song) E.doors(); }
  if (S.map) S.map.known = E.tracks.map(t => t.id); seen = ids;
}
const secsLen = () => S.map.reduce((a, s) => a + s.bars, 0) * 240 / E.bpm, mmss = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
function touch(re) { S.auto = false; if (E.song) re ? E.stop() : E.doors(); paint(); save(); }
function drawMap() {
  const M = $('#map'); $('#resug').hidden = !E.tracks.length; if (!S.map) { $('#slen').textContent = ''; return M.replaceChildren(el('div', { className: 'empty' }, el('p', { textContent: 'Record a layer or two first. Then this map shows which ones play in each part of the song.' }), el('button', { textContent: 'Hear an example song', onclick: demo }))); }
  $('#slen').textContent = mmss(secsLen());
  const t = el('div', { className: 'mg' }); t.style.setProperty('--n', S.map.length);
  t.append(el('span'), ...S.map.map((s, i) => { const h = el('div', { className: 'sh' }, el('button', { className: 'nm', textContent: s.name, title: 'Play from here', onclick: async () => { await E.start(); mapPlay(i); } }), el('button', { textContent: `${s.bars} bars`, title: 'Change the length', onclick() { s.bars = s.bars === 4 ? 8 : s.bars === 8 ? 16 : 4; touch(true); } })); h.dataset.sec = i; return h; }));
  E.tracks.forEach(q => t.append(el('span', { className: 'ln', textContent: tname(q) }), ...S.map.map(s => { const on = s.on.includes(q.id), c = el('button', { className: 'cell', ariaPressed: String(on), ariaLabel: `${tname(q)} in ${s.name}`, onclick() { s.on = on ? s.on.filter(i => i !== q.id) : [...s.on, q.id]; touch(); } }); c.style.setProperty('--c', { vocal: '#ff8fae', beat: COL.b, kick: COL.b, snare: COL.k, hats: COL.t, bass: '#7dffa8', tune: '#b79bff', extra: '#ff9f43' }[q.role]); return c; })));
  t.append(el('span'), ...S.map.map((s, i) => el('div', { className: 'sf' }, el('button', { textContent: 'Copy', onclick() { S.map.splice(i + 1, 0, { ...s, on: [...s.on] }); touch(true); } }), S.map.length > 1 && el('button', { textContent: '×', ariaLabel: `Delete ${s.name}`, onclick() { S.map.splice(i, 1); touch(true); } }))));
  M.replaceChildren(el('div', { className: 'mw' }, t), el('p', { id: 'why', className: 'small', textContent: 'Tap a square to bring a layer in or take it out. Tap a part\'s name to play from there.' }));
}

addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || /^(SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.type === 'text') return;
  const k = e.key.toLowerCase(), i = KEYS.indexOf(k), c = S.clips[CK.indexOf(k)];
  if (i >= 0) press(PADS[i], padEl[k]); else if (c) tapIdea(c);
  else if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('#play').click(); } else if (k === 'n') $('#rec').click();
});

// ---- Saving ----
$$('dialog .x').forEach(b => b.onclick = () => b.closest('dialog').close());
const down = (blob, name) => { const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
async function busy(b, fn) { const t = b.textContent; b.disabled = true; b.textContent = 'Mixing'; try { await fn(); $('#savebox').close(); toast('Saved to your downloads.'); } finally { b.disabled = false; b.textContent = t; } }
$('#save').onclick = () => {
  if (E.tap) return $('#show').click(); const any = E.tracks.some(t => t.buf && !t.mute); if (any && !S.map) S.map = suggestMap(E.tracks);
  $('#title').value = S.title; $('#sbs').hidden = $('#sbl').hidden = !any; $('#sbp').hidden = !E.tracks.length && !S.clips.length; if (any) $('#sbt').textContent = `Your song map: ${S.map.map(s => s.name).join(', ')}. ${mmss(secsLen())} long, saved as a WAV file.`; $('#savebox').showModal();
};
$('#title').oninput = e => { S.title = e.target.value.trim(); save(); };
const fname = (end) => (S.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'My song') + end;
const saveProject = async () => down(await pack(snapshot()), fname('.beatlabs'));
$('#dlp').onclick = e => busy(e.target, saveProject);
$('#open').onclick = () => { $('#file').value = ''; $('#file').click(); };
$('#file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); };
addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', e => { const f = e.dataTransfer?.files[0]; if (!f) return; e.preventDefault(); if (!E.rec && !document.querySelector('dialog[open]')) openFile(f); });
async function openFile(f) {
  if (E.rec) return toast('Finish recording first.');
  let o; try { o = await unpack(f); } catch (e) { return toast(e.friendly ? e.message : 'That file could not be opened.'); }
  if (E.tracks.length || S.clips.length) {
    const d = $('#askopen'), a = await new Promise(y => { d.returnValue = ''; d.querySelectorAll('button').forEach(b => b.onclick = () => d.close(b.value)); d.onclose = () => y(d.returnValue); d.showModal(); });
    if (!a) return; if (a === 'save') await saveProject();
  }
  try { await E.start(); E.stop(); listen(false); S.snd = null; S.target = 'mic'; S.want = null; o.title ||= f.name.replace(/\.beatlabs$/i, '').slice(0, 40); await restore(o); setGuide(); quietGuide(); paint(); save(); toast(`${S.title} is open. Press Play to hear it.`); }
  catch (e) { console.error(e); toast('That song could not be loaded.'); }
}
$('#dlm').onclick = e => busy(e.target, async () => down(await E.mapWav(S.map), fname('.wav')));
$('#dl').onclick = e => busy(e.target, async () => down(await E.song4(+$('#reps').value, $('#build').checked), fname(' loop.wav')));
$('#show').onclick = async () => { await E.start(); if (E.tap) { down(await E.takeEnd(), fname(' live.wav')); toast('Show saved to your downloads.'); } else { E.takeStart(); $('#savebox').close(); toast('Recording the show. Press Stop and save when you finish.'); } paint(); };

// Everything is kept in this browser so a reload doesn't lose it. The database keeps the app's first name.
const db = () => new Promise((y, n) => { const r = indexedDB.open('boots-and-cats', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); });
function snapshot() {
  const few = (t, k) => Object.fromEntries(k.map(q => [q, t[q]])), keep = ['id', 'name', 'role', 'takes', 'at', 'seq', 'bpm', 'bars', 'raw', 'nudge', 'auto', 'moved', 'onsets', 'hits', 'voice', 'tight', 'vol', 'mute'];
  E.tracks.forEach(t => { const k = t.takes[t.at]; if (k) Object.assign(k, few(t, ['nudge', 'auto', 'moved'])); });
  return { sr: E.sr, title: S.title, bpm: E.bpm, bars: S.bars, live: E.live, tracks: E.tracks.map(t => few(t, keep)), clips: S.clips.map(c => few(c, ['id', 'name', 'type', 'raw', 'voice'])), ui: few(S, ['guide', 'step', 'style', 'styled', 'view', 'auto']), map: S.map && S.map.map(s => ({ name: s.name, bars: s.bars, on: [...s.on] })) };
}
let st; function save() { clearTimeout(st); st = setTimeout(async () => { if (!loaded) return; try {
  const o = { ...snapshot(), teach: E.teach };
  const d = await db(); d.transaction('s', 'readwrite').objectStore('s').put(o, 'now'); } catch (e) { console.warn(e); } }, 500); }
async function restore(o) {
  E.bpm = o.bpm; S.bars = o.bars; E.live = { ...clean(), ...o.live }; S.title = o.title || ''; Object.assign(S, o.ui); const clips = (o.clips || []).filter(Boolean);
  if (!o.tracks.length && !clips.length) { E.tracks = []; S.clips = []; S.map = null; return; }
  await E.start(); await toRate(o, E.sr);
  E.id = 1 + Math.max(0, ...o.tracks.map(t => t.id || 0)); let old = !o.ui;
  E.tracks = o.tracks.map(t => { const q = E.newTrack({ bpm: o.bpm, ...t }); if (t.id) q.id = t.id; if (!t.seq && t.role !== 'extra') q.name = ''; if (old) { q.role = t.raw ? t.onsets.length > t.bars * 2 ? 'beat' : 'vocal' : 'extra'; if (t.raw) { q.takes = [{ raw: t.raw, nudge: t.nudge, auto: t.auto, moved: t.moved, onsets: t.onsets, hits: t.hits, bars: t.bars, bpm: o.bpm }]; q.at = 0; } } return q; });
  S.clips = clips.map((c, i) => ({ type: 'k', name: `My sound ${i + 1}`, ...c })); S.map = o.map || null; if (S.map) { S.map.known = E.tracks.map(t => t.id); seen = E.tracks.map(t => t.id + t.role).join(); }
  await Promise.all([...E.tracks.map(t => E.prepare(t)), ...S.clips.map(c => E.clipRender(c))]);
}
let loaded = false;
async function load() { try {
  const d = await db(), o = await new Promise((y, n) => { const r = d.transaction('s').objectStore('s').get('now'); r.onsuccess = () => y(r.result); r.onerror = n; }); if (!o) return;
  E.teach = o.teach || {}; await restore(o);
} catch (e) { console.warn(e); } finally { loaded = true; } }

// ---- Moving parts ----
function show(type) { lips.hit(type); const f = $('#fly'); if (f.childElementCount > 7) f.firstChild.remove(); const a = (Math.random() - .5) * 2.2, b = el('b', { textContent: LET[type] || '!' }); b.style.cssText = `color:${COL[type] || '#b79bff'};--x:${Math.sin(a) * 170}px;--y:${-Math.cos(a) * 95 - 20}px;--r:${a * 22}deg`; b.onanimationend = () => b.remove(); f.append(b); }
E.addEventListener('hit', e => { if (!$('#lesson').open && E.ctx.currentTime > E.deaf) show(e.detail.type); });
let last = 0, prev = 0, lv = 0, sec = -1;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; if (!E.ready || !E.ctx) return;
  lv = Math.max(E.level, lv - dt * 3); for (const b of [$('#micb'), $('#listen')]) b.style.setProperty('--lv', E.stream ? Math.min(1, lv * 1.6) : 0);
  const p = E.pos, sing = E.stream && performance.now() - pAt < 120 ? Math.min(1, lv * 2) : 0; lips.step(dt, sing);
  const s = E.playing ? ((Math.floor(p * 16) % 16) + 16) % 16 : -1; steps.forEach((x, i) => x.classList.toggle('now', i === s));
  if (S.view === 'lab') $$('.grid button').forEach((x, i) => x.classList.toggle('now', i === s));
  let ns = -1; if (E.song && p >= 0) { let a = 0; ns = E.song.from; while (ns < E.song.secs.length && p >= a + E.song.secs[ns].bars) a += E.song.secs[ns++].bars; } if (ns !== sec) { sec = ns; $$('[data-sec]').forEach(x => x.classList.toggle('on', +x.dataset.sec === ns)); }
  if (E.playing) {
    const q = E.song?.secs[ns]; if (q) say(`${q.name}. ${WHY[q.name] || ''}`);
    if (E.rec) { const r = E.rec, left = r.start - (E.ctx.currentTime - E.outLat); if (left > 0 && !r.ses.count) { const b = Math.ceil(left / E.bar * 4); say(b <= 4 ? `Get ready: ${b}` : 'Recording starts when the loop comes around.'); } else say(`${r.again ? `Take ${(r.ses.count || 0) + 1}` : 'Recording'}. ${Math.max(1, Math.min(r.bars * 4, Math.ceil(r.bars * 4 + left / E.bar * 4)))} beats left.`); }
    for (const t of E.tracks) { const w = ((p % t.bars) + t.bars) % t.bars; if (t.cv?.isConnected && t.img && S.view === 'layers') { const c = t.cv, g = c.getContext('2d'); g.putImageData(t.img, 0, 0); g.fillStyle = '#fff'; g.fillRect(w / t.bars * c.width, 0, 3 * devicePixelRatio, c.height); }
      // The mouth joins in with the layers it plays.
      if (!t.mute && E.held !== t && (!q || q.on.includes(t.id)) && !$('#lesson').open && p > 0) { const a = (((prev % t.bars) + t.bars) % t.bars) * E.bar, b = w * E.bar; for (const [m, k] of t.marks || []) if (k !== 'd' && (a <= b ? m >= a && m < b : m >= a || m < b)) lips.hit(k); } }
    prev = p;
  }
}
requestAnimationFrame(frame);

function paint() {
  const rec = !!E.rec, s = step(); $('#rec').classList.toggle('on', rec); $('#rec span').textContent = rec ? E.rec.again ? 'Stop rolling' : 'Cancel' : 'Record'; $('#play').textContent = E.playing ? 'Stop' : S.view === 'song' && S.map ? 'Play song' : 'Play'; $('#play').disabled = !E.playing && !E.tracks.length && !E.guide;
  $$('[data-bars]').forEach(b => { b.ariaPressed = String(+b.dataset.bars === S.bars); b.disabled = rec; }); $('#click').ariaPressed = String(E.click);
  document.title = (S.title ? S.title + ', ' : '') + 'Beat Labs'; $('#open').disabled = rec; $('#bpm').value = E.bpm; $('#bpm').disabled = $('#input').disabled = $('#output').disabled = rec; $('#bpmv').textContent = E.bpm + ' BPM';
  $('#micb').textContent = E.stream ? 'Microphone on' : 'Turn microphone on'; $('#hear').ariaPressed = String(E.phones && E.hear); $('#snap').ariaPressed = String(E.snap); $('#save').textContent = E.tap ? 'Stop and save' : 'Save song'; $('#save').classList.toggle('pop', !!E.tap);
  if (!rec && !E.song) say(E.listen ? 'Listening. Make any noise.' : s?.role ? `${doneStep(s) ? 'Record another take' : 'Next'}: ${ROLES[s.role].toLowerCase()}.` : s ? { style: 'Pick a style to hear it.', extra: 'Time to make strange noises.', map: 'Shape the song.', done: 'Play it from the start.' }[s.id] : !E.tracks.length ? 'Press Record and make a beat with your mouth.' : 'Press Record to add a layer.');
  if (S.target !== 'mic' && !E.tracks.includes(S.target) && !S.clips.includes(S.target)) S.target = 'mic'; if (S.view !== 'lab' && S.clips.includes(S.target)) S.target = 'mic'; if (S.view === 'lab' && S.target === 'mic' && S.clips.includes(S.snd)) S.target = S.snd;
  $$('[data-v]').forEach(b => b.ariaPressed = String(b.dataset.v === S.view)); $$('[data-view]').forEach(c => c.hidden = !c.dataset.view.includes(S.view)); $$('[data-pad]').forEach(b => b.classList.toggle('sel', b.dataset.pad === S.snd));
  document.body.dataset.at = S.view; syncMap(); drawGuide(); if (S.view === 'layers') drawTracks(); if (S.view === 'lab') { drawIdeas(); drawEditor(); } if (S.view === 'song') { drawMap(); sec = -2; } paintVoice();
}
addEventListener('resize', () => E.tracks.forEach(drawWave));
load().then(() => { S.want = null; setGuide(); quietGuide(); paint(); }); paint();
window.beatlabs = { E, S, select, changed, demo, show, goStep };
