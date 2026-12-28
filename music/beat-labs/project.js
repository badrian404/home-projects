// The Beat Labs song file: a short mark, then one gzipped block with the song as JSON followed by its recordings as 16-bit sound.
import { FX, clean, MAX_LAYERS, MAX_TAKES } from './audio.js?v=6';
import { SOUNDS } from './sounds.js?v=6';
import { SCALES } from './worklet.js?v=6';
import { ROLES, STYLES, STEPS } from './guide.js?v=6';
const MARK = 'BEATLABS', VERSION = 1, LIMIT = 300e6;
const bad = m => Object.assign(new Error(m), { friendly: true });

export async function pack(song) {
  const list = [], seen = new Map();
  // Each recording is written once, however many places use it.
  const add = x => { if (seen.has(x)) return seen.get(x); let i = list.findIndex(y => y.length === x.length && y.every((v, k) => v === x[k])); if (i < 0) i = list.push(x) - 1; seen.set(x, i); return i; };
  const head = JSON.stringify({ v: VERSION, ...song }, (k, v) => v instanceof Float32Array ? { $: add(v) } : v), info = [], parts = [];
  for (const x of list) { let g = 1e-9; for (const v of x) g = Math.max(g, Math.abs(v)); const o = new Int16Array(x.length); for (let i = 0; i < x.length; i++) o[i] = Math.round(x[i] / g * 32767); info.push([x.length, g]); parts.push(o); }
  const text = new TextEncoder().encode(JSON.stringify({ song: JSON.parse(head), info })), size = new DataView(new ArrayBuffer(4)); size.setUint32(0, text.length, true);
  const body = new Blob([size, text, ...parts]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([MARK, await new Response(body).blob()], { type: 'application/octet-stream' });
}

export async function unpack(file) {
  if (await file.slice(0, 8).text() !== MARK) throw bad('That is not a Beat Labs song file.');
  const chunks = []; let n = 0;
  try { const r = file.slice(8).stream().pipeThrough(new DecompressionStream('gzip')).getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > LIMIT) { r.cancel(); throw bad('That song file is too large to open.'); } chunks.push(value); } }
  catch (e) { throw e.friendly ? e : bad('That song file is damaged. Ask for it to be sent again.'); }
  try {
    const buf = await new Blob(chunks).arrayBuffer(), len = new DataView(buf).getUint32(0, true), { song, info } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))); let at = 4 + len;
    if (song.v > VERSION) throw bad('That song was made with a newer Beat Labs. Reload this page and try again.');
    const audio = info.map(([n, g]) => { const d = new Int16Array(buf.slice(at, at + n * 2)); if (d.length !== n) throw 0; at += n * 2; g = num(g, 0, 8, 1); return Float32Array.from(d, v => v / 32767 * g); });
    return check(song, audio);
  } catch (e) { throw e.friendly ? e : bad('That song file is damaged. Ask for it to be sent again.'); }
}

// Files can come from anyone, so only known fields with sensible values get through.
const num = (v, lo, hi, or) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or, one = (v, all, or) => all.includes(v) ? v : or, arr = (v, n) => Array.isArray(v) ? v.slice(0, n) : [], txt = v => typeof v === 'string' ? v.slice(0, 40) : '';
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
function check(o, audio) {
  const sr = num(o.sr, 8000, 96000, 48000), snd = x => audio[x?.$] || null, S = 1e8;
  const voice = v => ({ tune: !!v?.tune, key: Math.round(num(v?.key, 0, 11, 9)), scale: has(SCALES, v?.scale) ? v.scale : 'minor', speed: num(v?.speed, 0, 200, 30), strength: num(v?.strength, 0, 1, 1), shift: Math.round(num(v?.shift, -12, 12, 0)), fx: one(v?.fx, FX.map(f => f[0]), 'none'), amt: num(v?.amt, 0, 1, 0.6) });
  const clipId = new Map(), clips = arr(o.clips, 24).map((c, i) => { const raw = snd(c?.raw); if (!raw?.length) return null; const id = 'f' + i; clipId.set(c.id, id); return { id, raw, name: txt(c.name) || `My sound ${i + 1}`, type: one(c.type, ['b', 't', 'k', 'low', 'note'], 'k'), voice: voice(c.voice) }; }).filter(Boolean);
  const src = id => has(SOUNDS, id) ? id : clipId.get(id);
  const part = t => ({ raw: snd(t?.raw), nudge: Math.round(num(t?.nudge, -S, S, 0)), auto: Number.isFinite(t?.auto) ? Math.round(num(t.auto, -S, S, 0)) : undefined, moved: num(t?.moved, -120, 120, 0), bars: one(t?.bars, [1, 2, 4], 1), bpm: num(t?.bpm, 60, 180, 90),
    onsets: arr(t?.onsets, 2000).map(h => ({ at: Math.round(num(h?.at, -S, S, 0)), type: one(h?.type, ['b', 't', 'k'], 'k') })),
    hits: arr(t?.hits, 500).map(h => ({ id: src(h?.id) || 'gone', t: num(h?.t, 0, 60, 0), g: num(h?.g, 0, 1.5, 0.8), data: snd(h?.data) || undefined })).filter(h => h.data || h.id !== 'gone') });
  const trackId = new Map(), tracks = arr(o.tracks, MAX_LAYERS).map((t, i) => { trackId.set(t?.id, i + 1); const takes = arr(t?.takes, MAX_TAKES).map(part), s = src(t?.seq?.src);
    return { ...part(t), id: i + 1, name: txt(t?.name), role: has(ROLES, t?.role) ? t.role : 'extra', takes, at: takes.length ? Math.round(num(t.at, 0, takes.length - 1, 0)) : -1, seq: s ? { src: s, on: Array.from({ length: 16 }, (_, k) => +!!t.seq.on?.[k]) } : null, voice: voice(t?.voice), tight: !!t?.tight, vol: num(t?.vol, 0, 1.4, 0.9), mute: !!t?.mute }; });
  const map = arr(o.map, 40).map(s => ({ name: txt(s?.name) || 'Part', bars: one(s?.bars, [4, 8, 16], 8), on: arr(s?.on, 20).map(i => trackId.get(i)).filter(Boolean) })), u = o.ui || {};
  return { sr, title: txt(o.title), bpm: Math.round(num(o.bpm, 60, 180, 90)), bars: one(o.bars, [1, 2, 4], 2), live: { ...clean(), ...voice(o.live) }, clips, tracks, map: map.length ? map : null,
    ui: { guide: u.guide !== false, step: Math.round(num(u.step, 0, STEPS.length - 1, 0)), style: Math.round(num(u.style, 0, STYLES.length - 1, 0)), styled: !!u.styled, view: one(u.view, ['layers', 'lab', 'song'], 'layers'), auto: !!u.auto } };
}

// Computers run sound at different rates, so fit the recordings and their time marks to this one.
export async function toRate(o, to) {
  const from = o.sr || to; if (from === to) return o; const k = to / from, done = new Map();
  const fit = async x => { if (!x) return x; if (!done.has(x)) done.set(x, (async () => { const c = new OfflineAudioContext(1, Math.max(1, Math.round(x.length * k)), to), b = new AudioBuffer({ length: x.length, sampleRate: from }), s = c.createBufferSource(); b.copyToChannel(x, 0); s.buffer = b; s.connect(c.destination); s.start(); return (await c.startRendering()).getChannelData(0).slice(); })()); return done.get(x); };
  const part = async t => { t.raw = await fit(t.raw); t.nudge = Math.round((t.nudge || 0) * k); if (t.auto != null) t.auto = Math.round(t.auto * k); t.onsets = (t.onsets || []).map(h => ({ ...h, at: Math.round(h.at * k) })); t.hits = await Promise.all((t.hits || []).map(async h => h.data ? { ...h, data: await fit(h.data) } : h)); };
  for (const t of o.tracks) { await part(t); for (const q of t.takes || []) await part(q); } for (const c of o.clips || []) if (c) c.raw = await fit(c.raw);
  o.sr = to; return o;
}
