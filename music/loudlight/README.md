# Loudlight

28 3D visuals that move to music, in the browser. Live at https://badrian404.github.io/home-projects/music/loudlight/

## Sound sources

- **Playing on this computer:** Chrome or Edge on a computer. The browser asks what to share: pick a tab and turn on its audio switch, or on Windows pick the entire screen with system audio. Phones and other browsers do not offer this.
- **Microphone:** or any other audio input, with the voice-call filters off. This mode never opens the speakers, so it does not interrupt music playing in other apps.
- **Tap the beat:** no microphone and no speakers. You tap the tempo and the visuals follow a made-up band at that speed.
- **Tesla browser:** detected automatically, with larger buttons and only Tap the beat and Microphone. Using the microphone makes the car switch its audio to the browser, which stops other music apps. Add `?car` to the address to see it elsewhere.
- **Music files:** choose or drop several and they play in order.
- **Demo track:** made by the page.

Sound is analysed in the page and never recorded or sent.

## Options

- **Visual:** 3 to 7 sliders of its own for each visual, plus sharpness and detail.
- **Look:** rainbow colors on any visual, 17 palettes (or the one made for each visual), mirror and kaleidoscope, glow, trails, color split, beat flash, speed and camera.
- **Sound:** sensitivity, bass boost, smoothness, beat sensitivity, calm mode.
- **Auto:** change visual on a timer or on big drops, shuffle, random looks.

Settings stay in the browser. Add `#black-hole` or another visual's id to the address to open it directly.

## Files

- `audio.js`: sources, frequency bands, automatic level and beat detection.
- `glsl.js`: shader code every visual shares.
- `scenes.js`: the visuals. Each `add(...)` holds the name, camera, sliders and shaders. A slider's key is also a shader uniform.
- `main.js`: renderer, effects, camera, options and controls.
- `shots/<id>.webp`: list pictures, 320x200.

When you change a `.js` or `.css` file, raise the `?v=` number in `index.html`, `main.js` and `scenes.js`, and the version shown on the start screen, so browsers don't mix old and new files.

`?test` in the address exposes `window.LL` for automated checks.
