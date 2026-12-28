# Beat Labs

Build a whole song with your mouth, in the browser. Live at https://badrian404.github.io/home-projects/music/beat-labs/

It was first called Boots & Cats; `music/boots-and-cats/` forwards here.

- **Song guide:** ten steps, from a vocal idea to style, kick, snare, hi-hats, bass, melody, a sound of your own, arranging and saving. Each step gives ideas and sets a fitting voice effect.
- **Takes:** Roll takes records one take after another into the same layer, up to eight, to compare and choose from.
- **Sound Lab:** listens and cuts out every sound you make by itself. Bend them with effects, draw where they play on a 16-step grid and add them as a layer.
- **Song map:** which layers play in each part of the song. A first arrangement is suggested from the kinds of layers.
- **Song files:** Save a Beat Labs file (`.beatlabs`) keeps every layer, take, lab sound, effect and the song map. Open song, or dropping the file on the page, loads it to continue editing.
- **Learn the sounds:** lessons that listen through the microphone and learn what your kick, hi-hat and snare sound like.
- **Voice:** auto-tune with key, scale, speed and strength, plus ten effects. Layers keep the untouched recording, so voice and speed can be changed at any time without changing the pitch.

Headphones give the best result. Recordings stay in the browser (IndexedDB, still named `boots-and-cats` so older recordings load) and are never uploaded.

## Files

- `worklet.js`: audio thread. `Tuner` finds the pitch (YIN) and shifts it; `Hits` finds the start of each mouth sound.
- `audio.js`: `Engine` handles the microphone, timing, layers, takes, song playback and export. `voiceChain()` is the effect chain, used live and for layers. `stretch()` and `moveSounds()` fit recordings to a new speed.
- `project.js`: the `.beatlabs` file: the mark `BEATLABS`, then gzipped JSON and 16-bit recordings. Files are checked field by field, and recordings are converted to this computer's sound rate.
- `guide.js`: the guide's words, styles, sound prompts and arrangement rules.
- `sounds.js`: the built-in sounds. `lessons.js`: the lessons. `mouth.js`: the drawn mouth. `app.js`: the page.

After changing a file, raise the `?v=` number on every import so browsers fetch the new one. `window.beatlabs` exposes the engine for automated checks.
