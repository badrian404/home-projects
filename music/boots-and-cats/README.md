# Boots & Cats

A beatbox helper that runs in the browser. Live at https://badrian404.github.io/home-projects/music/boots-and-cats/

Never beatboxed? Press **Learn to beatbox** for eight short steps. The app listens through the microphone, counts your sounds and learns what your kick, hi-hat and snare sound like.

- **Loops:** record 1, 2 or 4 bars, up to six on top of each other. Each one is lined up with the beat automatically, and Fix my timing moves every sound onto its nearest sixteenth note.
- **Voice:** auto-tune with key, scale, speed and strength, plus ten effects. Loops keep the untouched recording, so their voice can be changed at any time.
- **Sounds:** 16 pads made in code and four pads for your own recordings. Pads pressed while recording become part of the loop.
- **Save:** a WAV of the loops, or a live recording of everything you hear.

Headphones give the best result. Recordings stay in the browser (IndexedDB) and are never uploaded.

## Files

- `worklet.js`: audio thread. `Tuner` finds the pitch (YIN) and shifts it; `Hits` finds the start of each mouth sound.
- `audio.js`: `Engine` handles the microphone, timing, loops and export. `voiceChain()` is the effect chain, used both live and for loops.
- `sounds.js`: the built-in sounds. `lessons.js`: the lessons and beat patterns. `mouth.js`: the drawn mouth. `app.js`: the page.

After changing a file, raise the `?v=` number on every import so browsers fetch the new one. `window.bnc` exposes the engine for automated checks.
