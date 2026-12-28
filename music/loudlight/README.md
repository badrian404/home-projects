# Loudlight

29 visuals that move to music, in the browser. Live at https://badrian404.github.io/home-projects/music/loudlight/

## Sound sources

- **Playing on this computer:** Chrome or Edge on a computer. The browser asks what to share: pick a tab and turn on its audio switch, or on Windows pick the entire screen with system audio. Phones and other browsers do not offer this.
- **Microphone:** or any other audio input, with the voice-call filters off. This mode never opens the speakers, so it does not interrupt music playing in other apps.
- **Tesla browser:** detected automatically and offers only the microphone, with larger buttons. Needs software 2026.26 or newer. Add `?car` to the address to see it elsewhere.
- **Music files:** choose or drop several and they play in order.
- **Demo track:** made by the page.

Sound is analysed in the page and never recorded or sent.

## Options

- **Visual:** 3 to 7 sliders of its own for each visual, plus sharpness and detail.
- **Look:** rainbow colors on any visual, 17 palettes (or the one made for each visual), mirror and kaleidoscope, glow, trails, color split, beat flash, speed and camera.
- **Sound:** sensitivity, bass boost, smoothness, beat sensitivity, calm mode.
- **Auto:** change visual on a timer or on big drops, shuffle, random looks.

Settings stay in the browser. Add `#black-hole` or another visual's id to the address to open it directly.

## Spectrum Lab

A measuring view: live level (yellow), peak hold (red) and a scrolling spectrogram from 20 Hz to 20 kHz. Choose the range with the presets, the two number boxes, by dragging, or by pinching or scrolling. Double-click shows everything. Tap or point to read a frequency, its note and its level. Levels are relative to the input's maximum (dBFS), not calibrated sound pressure.

## Files

- `scope.js`: the Spectrum Lab.
- `audio.js`: sources, frequency bands, automatic level and beat detection.
- `glsl.js`: shader code every visual shares.
- `scenes.js`: the visuals. Each `add(...)` holds the name, camera, sliders and shaders. A slider's key is also a shader uniform.
- `main.js`: renderer, effects, camera, options and controls.
- `shots/<id>.webp`: list pictures, 320x200.

When you change a `.js` or `.css` file, raise the `?v=` number in `index.html`, `main.js` and `scenes.js` so browsers don't mix old and new files.

`?test` in the address exposes `window.LL` for automated checks.
