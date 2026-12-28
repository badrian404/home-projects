// The song guide: what to add next, and ideas for how. Also the styles, sound prompts and arrangement.
export const ROLES = { vocal: 'Vocal', beat: 'Full beat', kick: 'Kick', snare: 'Snare', hats: 'Hi-hats', bass: 'Bass', tune: 'Melody', extra: 'Special sound' };
export const STYLES = [
  { name: 'Hip-hop', bpm: 88, b: 'x.....x..xx.....', k: '....x.......x...', t: 'x.x.x.x.x.x.x.x.', scale: 'minor', about: 'relaxed, head-nodding' },
  { name: 'Pop', bpm: 104, b: 'x.......x.x.....', k: '....x.......x...', t: 'x.x.x.x.x.x.x.x.', scale: 'major', about: 'simple and bright' },
  { name: 'House', bpm: 120, b: 'x...x...x...x...', k: '....x.......x...', t: '..x...x...x...x.', scale: 'minor', about: 'a kick on every beat' },
  { name: 'Trap', bpm: 70, b: 'x.....x...x.....', k: '........x.......', t: 'x.x.x.x.x.xxx.x.', scale: 'minor', about: 'slow, with fast hi-hats' },
  { name: 'Reggaeton', bpm: 94, b: 'x...x...x...x...', k: '...x..x....x..x.', t: 'x.x.x.x.x.x.x.x.', scale: 'minor', about: 'bouncy, made for dancing' },
  { name: 'Drum and bass', bpm: 168, b: 'x.........x.....', k: '....x.......x...', t: 'x.x.x.x.x.x.x.x.', scale: 'minor', about: 'very fast' },
];
// One lane as letters to copy, or all three merged the way one mouth would do them.
export const lane = (s, l) => l === 'all' ? [...s.b].map((c, i) => s.k[i] === 'x' ? 'k' : c === 'x' ? 'b' : s.t[i] === 'x' ? 't' : '.').join('') : [...s[l]].map(c => c === 'x' ? l : '.').join('');

export const STEPS = [
  { id: 'vocal', title: 'Find a vocal idea', role: 'vocal', text: 'Say, chant or hum something short. It is the hook, and everything else fits around it. Roll a few takes and pick your favorite.',
    ideas: ['Say your name in rhythm, then leave a gap.', 'Hum four notes, then answer them with four more.', 'Chant "hey" on beat 1 and "ho" on beat 3.', 'Ask a question, then answer it.', 'Whisper "boots and cats and" with one funny word swapped in.', 'Say what you had for breakfast, as seriously as you can.', 'Sing "ooh" low, then high, then low.', 'Count "one, two, three, go", and hold the "go".'] },
  { id: 'style', title: 'Give it a structure', text: 'Pick a style. It sets the speed and the drum pattern you will copy next. Your vocal follows the new speed, so try a few.' },
  { id: 'kick', title: 'Add the kick', role: 'kick', lane: 'b', lesson: 1, text: 'The kick is the floor of the song. Pop a "B" every time a pink B lights up, and stay quiet in between.',
    ideas: ['Tap your foot on every tick and let the kick follow it.', 'Fewer kicks sound bigger. Leave space.', 'Stay close to the microphone for more boom.'] },
  { id: 'snare', title: 'Add the snare', role: 'snare', lane: 'k', lesson: 3, text: 'The snare answers the kick. Snap a "K" when the blue K lights up. This is the part people clap to.',
    ideas: ['Try "Pff" instead of "Ka" for a softer snare.', 'Add a second take with one extra snare at the very end.', 'Try Big hall on it for a stadium snare.'] },
  { id: 'hats', title: 'Add the hi-hats', role: 'hats', lane: 't', lesson: 2, text: 'Hi-hats keep the energy moving. Make tiny "ts" sounds on the white T\'s.',
    ideas: ['Make every second one a bit louder.', 'Let the last one ring: "tsss".', 'Breathe in through your nose between them.'] },
  { id: 'bass', title: 'Hum the bass', role: 'bass', lane: 'b', voice: { tune: true, speed: 30, strength: 1, fx: 'monster', amt: 0.45 }, text: 'Hum a low "doom" together with the kick. Monster makes it deeper and auto-tune keeps it on the note, so you don\'t have to sing low.',
    ideas: ['Stay on one note. Change it only at the end.', 'Buzz your lips while humming for a growl.', 'Hold a long note through the first bar and a short one in the second.', 'Try Wobble instead of Monster.'] },
  { id: 'tune', title: 'Add a melody on top', role: 'tune', voice: { tune: true, speed: 30, strength: 1, fx: 'choir', amt: 0.5 }, text: 'Fill the space above the beat. Sing "ooh" or "la", and Choir turns you into a group.',
    ideas: ['Use only three notes.', 'Sing where the vocal is silent.', 'Copy the vocal\'s rhythm with other notes.', 'Switch Choir to Chipmunk for a toy synth.'] },
  { id: 'extra', title: 'Invent a sound of your own', text: 'One odd sound makes a song yours. In the Sound Lab, make lots of noises, bend them with effects and drop the best one into the beat.' },
  { id: 'map', title: 'Arrange the song', text: 'A song is layers coming and going. Start small, grow into the chorus, then take almost everything away so it hits again. A first arrangement is ready for you to change.' },
  { id: 'done', title: 'Listen and save', text: 'Play it from the start and change one thing at a time. If a part feels crowded, take a layer out. If it feels empty, bring one in.' },
];

export const PROMPTS = [
  { t: 'Click your tongue off the roof of your mouth.', s: 'A woodblock', v: { fx: 'space', amt: 0.4 } },
  { t: 'Flutter your lips while humming low.', s: 'A growling bass', v: { fx: 'wobble', amt: 0.7, shift: -5 } },
  { t: 'Say "wicka wicka" in a whisper.', s: 'A record scratch', v: { fx: 'radio', amt: 0.4 } },
  { t: 'Flick your cheek with your mouth shaped like an "O".', s: 'A water drop', v: { fx: 'echo', amt: 0.6 } },
  { t: 'Hiss a long "tssss" and close it with your tongue.', s: 'An open hi-hat', v: { fx: 'none' } },
  { t: 'Say "zwoop", sliding from low to high.', s: 'A riser', v: { fx: 'reverse' } },
  { t: 'Breathe in sharply past the side of your tongue.', s: 'An inward snare', v: { fx: 'none' } },
  { t: 'Hum one note through a closed mouth.', s: 'A synth note', v: { fx: 'robot', amt: 0.6, tune: true } },
  { t: 'Shout "hey" as if across a street.', s: 'A crowd shout', v: { fx: 'choir', amt: 0.8 } },
  { t: 'Pop your lips, then blow: "pfff".', s: 'A big snare', v: { fx: 'space', amt: 0.5 } },
  { t: 'Squeak like a mouse.', s: 'An arcade beep', v: { fx: 'chop', amt: 1 } },
  { t: 'Tap the microphone, the table or a glass.', s: 'Any drum you like', v: { fx: 'monster', amt: 0.6 } },
];
export const FILLS = [['Every beat', 'x...x...x...x...'], ['Claps', '....x.......x...'], ['In between', '..x...x...x...x.'], ['Bouncy', 'x..x..x...x.x...'], ['Once', 'x...............'], ['At the end', '............x.xx']];

const PLAN = [
  ['Intro', 4, ['vocal', 'hats'], 'Set the mood with one or two layers.'],
  ['Verse', 8, ['vocal', 'beat', 'kick', 'snare', 'hats'], 'Bring in the drums, but hold something back.'],
  ['Chorus', 8, null, 'Everything together.'],
  ['Break', 4, ['vocal', 'tune'], 'Drop the drums so the next part hits harder.'],
  ['Chorus', 8, null, 'Everything together.'],
  ['Outro', 4, ['hats', 'bass', 'extra'], 'Let it fall apart, layer by layer.'],
];
export const WHY = Object.fromEntries(PLAN.map(p => [p[0], p[3]]));
export function suggestMap(tracks) {
  return PLAN.map(([name, bars, roles]) => { let on = tracks.filter(t => !roles || roles.includes(t.role)).map(t => t.id); if (!on.length && tracks[0]) on = [tracks[name === 'Outro' ? tracks.length - 1 : 0].id]; return { name, bars, on }; });
}
// Where a layer added later belongs in a map the person already changed.
export function placeLayer(map, t) { for (const s of map) { const p = PLAN.find(q => q[0] === s.name); if (!p || !p[2] || p[2].includes(t.role)) s.on.push(t.id); } }
