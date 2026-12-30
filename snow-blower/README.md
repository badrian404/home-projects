# Working snow blower

An interactive 3D model of a 24-inch two-stage snow blower, based on the Husqvarna ST 224 parts list (96191008702).

Live at https://badrian404.github.io/home-projects/snow-blower/

It covers clearing light and heavy snow, a stick stuck in the chute, a broken shear bolt, a big log that breaks all four bolts, an oil change, a spark plug change, and a fuel estimate for your own driveway. "Drive it yourself" gives you the levers: steer around the yard, aim the chute, build snow piles, and switch the lights and heated grips on.

## Run it on your computer

From this folder:

    python -m http.server 8000

Then open http://localhost:8000. It needs an internet connection, because three.js and the fonts load from the web.

## Files

| File | What it does |
|---|---|
| `index.html` | Page layout and text |
| `main.js` | 3D scene, controls, graph and gauges |
| `machine.js` | Shape, part numbers and description of every part |
| `sim.js` | Snow load, engine and fuel model, and the script of every step |
| `effects.js` | Snow field, snow moving through the machine, exhaust and oil |

## What is estimated

- Power, fuel use, throw distance, ground speeds, impeller and auger speeds, and the shear bolt's breaking force.
- Internal dimensions. Do not use this to make parts.
- Oil capacity: the published manuals disagree (16 to 32 oz). The model uses 20 oz. On a real machine, go by the dipstick.
