import { mouth } from './mouth.js?v=1';
export const PATTERNS = [
  { name: 'Boots and cats', bpm: 80, steps: 'b.t.k.t.b.t.k.t.' },
  { name: 'Hip-hop nod', bpm: 88, steps: 'b.t.k..b.bt.k.t.' },
  { name: 'House party', bpm: 118, steps: 'b.t.b.t.b.t.k.t.' },
  { name: 'Trap roll', bpm: 70, steps: 'b.t.t.b.k.t.ttt.' },
  { name: 'Reggaeton', bpm: 92, steps: 'b..kb.k.b..kb.k.' },
  { name: 'Drum and bass', bpm: 160, steps: 'b.t.k.t.t.b.k.t.' },
];
const LET = { b: 'B', t: 'T', k: 'K' };
const L = [
  { h: 'Warm up', body: ['Beatboxing is three small mouth sounds in a row. You can make a real beat in about five minutes.', ['Drink some water. A dry mouth can\'t click.', 'Blow through loose lips like a horse, a few times.', 'Hold the microphone about a hand\'s width away, a little to the side so your breath misses it.', 'Stay quiet. Good sounds come from pressure in the mouth, not from the throat. If anything hurts, stop.']] },
  { h: 'Boots: the kick drum', type: 'b', snd: 'boots', body: ['Say the letter B, but only the pop. No voice, no "buh".', ['Press your lips together.', 'Push a little air up behind them until they want to open.', 'Let them pop, then close them again fast.']], tip: 'Too soft? Press the lips tighter. Too breathy? Use less air.' },
  { h: 'And: the hi-hat', type: 't', snd: 'hat', body: ['Say the letter T, but whisper it: a short, sharp "ts".', ['Close your teeth lightly.', 'Put the tip of your tongue right behind your top teeth.', 'Flick it away. Keep it tiny.']], tip: 'For an open hi-hat, let it ring: "tsss".' },
  { h: 'Cats: the snare', type: 'k', snd: 'cats', body: ['Whisper a hard "Ka" with a burst of air behind it.', ['Lift the back of your tongue to the roof of your mouth.', 'Build pressure, then let it burst out.', 'Stop the air quickly so it snaps.']], tip: 'Another way is "Pff": pop your lips like the kick, then blow through them.' },
  { h: 'Put it together', play: true, body: ['Whisper "boots and cats and", then drop the vowels: B T K T. Listen for one bar, then copy it in the next. This happens four times.'] },
  { h: 'Where to breathe', body: ['New beatboxers run out of air after a few bars. Two tricks fix that:', ['Take tiny sips of air through your nose on the hi-hats.', 'Make the snare while breathing in: suck air sharply past the side of your tongue. It takes practice, and then you never have to stop.', 'Slow down. A steady slow beat sounds better than a messy fast one.']] },
  { h: 'Make your first loop', body: ['You have everything you need. Record it like this:', ['Do "boots and cats and" for the first loop. Four ticks count you in.', 'Add a second loop: hum a low note with Monster on.', 'Add a third: sing "ooh" with Auto-tune on.', 'Tap a loop and turn on Fix my timing if it wobbles.']], end: 'loop' },
  { h: 'Beats to try next', body: ['Pick one to hear it and see its letters light up. Copy it slowly first.'], end: 'beats', tips: ['Five minutes every day beats one long session.', 'Record yourself and listen back. You hear things you can\'t notice while doing them.', 'Change one sound at a time, such as the last snare in a bar.'] },
];

let at = 0, done = new Set();
export function startLesson(X) {
  const { E, el } = X, D = document.querySelector('#lesson'), $ = q => D.querySelector(q); let off = [], raf = 0;
  const clear = () => { off.forEach(f => f()); off = []; cancelAnimationFrame(raf); };
  const list = a => el('ul', {}, ...a.map(t => el('li', { textContent: t })));
  function go(i) {
    clear(); at = i; const s = L[i], B = $('#lbody'); $('#lh').textContent = s.h; B.replaceChildren(); D.scrollTop = 0;
    $('#ldots').replaceChildren(...L.map((q, j) => el('button', { className: j === i ? 'on' : done.has(j) || j < i ? 'done' : '', ariaLabel: q.h, title: q.h, onclick: () => go(j) })));
    s.body.forEach(b => B.append(Array.isArray(b) ? list(b) : el('p', { textContent: b })));
    if (s.type) sound(s, B, i); if (s.play) practice(B, i);
    if (s.end === 'loop') B.append(el('button', { className: 'pop', textContent: 'Record my first loop', onclick: X.record }));
    if (s.end === 'beats') { const r = el('div', { className: 'btns' }); PATTERNS.forEach((p, j) => r.append(el('button', { textContent: p.name, onclick: () => X.copy(j) }))); B.append(r, el('h3', { textContent: 'Getting better' }), list(s.tips)); }
    $('#lback').style.visibility = i ? '' : 'hidden'; $('#lnext').textContent = i === L.length - 1 ? 'Finish' : 'Next';
  }
  // One sound: see it, hear it, make it four times. The app also learns how yours sounds.
  function sound(s, B, i) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'lmouth'); svg.setAttribute('viewBox', '-200 -120 400 250'); svg.setAttribute('aria-hidden', 'true');
    const m = mouth(svg), cells = Array.from({ length: 4 }, () => el('i')), res = el('p', { className: 'res', textContent: 'Listen first, then make the sound four times.' }); let got = [], on = false, t0 = performance.now();
    const tick = n => { raf = requestAnimationFrame(tick); m.step(Math.min(.05, (n - t0) / 1000)); t0 = n; }; raf = requestAnimationFrame(tick);
    const hear = async () => { await E.start(); mute = performance.now() + 500; E.hit(s.snd); m.hit(s.type); }; let mute = 0;
    const btn = el('button', { className: 'pop', textContent: 'My turn', async onclick() { if (!(await X.getMic())) return; got = []; on = true; cells.forEach(c => { c.className = ''; c.textContent = ''; }); res.textContent = 'Go. Leave a small gap between them.'; btn.textContent = 'Start again'; } });
    B.append(svg, el('div', { className: 'try' }, el('div', { className: 'btns', style: 'margin:0' }, el('button', { textContent: 'Hear it', onclick: hear }), btn), el('div', { className: 'count' }, ...cells), res), el('p', { className: 'small', textContent: s.tip }));
    const f = e => { if (!on || performance.now() < mute || got.length > 3) return; const c = cells[got.length]; got.push(e.detail.f); c.className = s.type; c.textContent = LET[s.type]; m.hit(s.type);
      if (got.length === 4) { on = false; done.add(i); const mean = [0, 1, 2].map(k => got.map(g => g[k]).sort((a, b) => a - b).slice(1, 3).reduce((a, b) => a + b) / 2); E.teach[s.type] = mean; X.save(); res.textContent = advice(s.type, mean); } };
    E.addEventListener('hit', f); off.push(() => E.removeEventListener('hit', f));
  }
  function advice(t, [cen, low, high]) {
    if (t === 'b' && cen > 10.6) return 'Got all four. They sound airy, so try a tighter lip pop with less breath for more boom.';
    if (t === 't' && cen < 11.3) return 'Got all four. They sound dull, so close your teeth more and let only the hiss out.';
    if (t === 'k' && low > 2.3) return 'Got all four. They sound a lot like a kick, so whisper more air into the "ka".';
    return 'Got all four, and they sound right. The app now knows your version of this sound.';
  }
  // Listen for a bar, then copy it for a bar, four times over.
  function practice(B, i) {
    const pat = PATTERNS[0].steps, lights = Array.from({ length: 2 }, () => [...pat].map(c => el('i', { className: LET[c] ? c : '', textContent: LET[c] || '' }))), res = el('p', { className: 'res', textContent: 'Say it with the lights.' }), who = el('p', { className: 'res', textContent: ' ' });
    let bpm = 70, run = null;
    const sp = el('div', { className: 'seg' }, ...[['Slow', 60], ['Medium', 75], ['Fast', 95]].map(([n, v]) => el('button', { textContent: n, ariaPressed: String(v === 60), onclick() { bpm = v; [...sp.children].forEach(b => b.ariaPressed = String(b === this)); } }))); bpm = 60;
    const btn = el('button', { className: 'pop', textContent: 'Start', async onclick() {
      if (run) return end(true); if (!(await X.getMic())) return; const st = 15 / bpm, t0 = E.ctx.currentTime + .4, src = []; E.hits.length = 0; const hear = E.hear; E.hear = false; E.setHear();
      for (let r = 0; r < 4; r++) [...pat].forEach((c, k) => { const id = { b: 'boots', t: 'hat', k: 'cats' }[c]; if (id) src.push(E.hit(id, t0 + (r * 32 + k) * st, .8)); });
      run = { t0, st, src, hear, ok: 0 }; btn.textContent = 'Stop'; res.textContent = ' '; tick();
    } });
    const line = el('div', { className: 'lsteps' }, ...lights[0]);
    B.append(el('div', { className: 'try' }, sp, line, who, btn, res));
    // Compare what was heard with the pattern. The first guess at lateness is refined from the hits themselves.
    function score() {
      const { t0, st } = run, all = E.hits.map(h => ({ p: (h.t - E.lat - t0) / st, type: h.type })).filter(h => ((h.p + 1) % 32 + 32) % 32 >= 16 && h.p < 129), d = all.map(h => (h.p - Math.round(h.p / 2) * 2) * st).sort((a, b) => a - b), mid = d.length ? d[d.length >> 1] : 0;
      let land = 0, right = 0; const miss = {}; for (let r = 0; r < 4; r++) [...pat].forEach((c, k) => { if (!LET[c]) return; const want = r * 32 + 16 + k; let best = null; for (const h of all) { const q = Math.abs((h.p - want) * st - mid); if (q < .09 && (!best || q < best.q)) best = { q, h }; } if (best) { land++; if (best.h.type === c) right++; else miss[c] = (miss[c] || 0) + 1; } });
      return { land, right, miss, extra: Math.max(0, all.length - land), heard: all.length };
    }
    function end(early) {
      const s = !early && score(); run.src.forEach(q => { try { q.stop(); } catch { } }); E.hear = run.hear; E.setHear(); run = null; cancelAnimationFrame(raf); btn.textContent = 'Go again'; who.textContent = ' '; lights[0].forEach(x => x.classList.remove('now', 'ok')); if (!s) return;
      const worst = Object.entries(s.miss).sort((a, b) => b[1] - a[1])[0], nm = { b: 'boots', t: '"and"', k: 'cats' }; if (s.land >= 24) done.add(i);
      res.textContent = !s.heard ? 'The microphone heard nothing. Move closer and go again.' : `${s.land} of 32 sounds landed on the beat. ` + (s.land < 16 ? 'Try a slower speed and tap your foot.' : worst && worst[1] > 2 ? `Your ${nm[worst[0]]} sounded like another sound ${worst[1]} times, so make it stand out more.` : s.land < 26 ? 'Nearly there. Keep the gaps even.' : 'That is a real beat.');
    }
    function tick() {
      raf = requestAnimationFrame(tick); if (!run) return; const p = (E.ctx.currentTime - E.outLat - run.t0) / run.st, k = Math.floor(p); if (p > 129) return end();
      if (p < 0) return void (who.textContent = 'Get ready'); const you = Math.floor(k / 16) % 2; who.textContent = k < 128 ? you ? 'Your turn' : `Listen, round ${Math.floor(k / 32) + 1} of 4` : ' '; lights[0].forEach((x, j) => { x.classList.toggle('now', j === k % 16); if (k % 16 === 0) x.classList.remove('ok'); });
      if (you) for (const h of E.hits) { if (h.lit) continue; h.lit = true; const q = Math.round(((h.t - E.lat - run.t0) / run.st) / 2) * 2; if (Math.floor(q / 16) % 2) lights[0][q % 16]?.classList.add('ok'); }
    }
    off.push(() => { if (run) end(true); });
  }
  $('#lback').onclick = () => go(at - 1); $('#lnext').onclick = () => at === L.length - 1 ? D.close() : go(at + 1);
  D.onclose = clear; D.showModal(); go(at === L.length - 1 ? 0 : at);
}
