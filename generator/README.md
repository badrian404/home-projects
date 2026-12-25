# Working portable generator

An interactive 3D model of a 6,250 W (8,500 W starting) portable gasoline generator, based on the Briggs & Stratton Storm Responder, models 030592 and 030728. Pull-start it, switch on appliances and watch the engine, alternator, governor and voltage regulator respond.

Live at https://badrian404.github.io/home-projects/generator/

## Run it on your computer

From this folder:

    python -m http.server 8000

Then open http://localhost:8000. It needs an internet connection, because three.js and the fonts load from the web.

## Files

| File | What it does |
|---|---|
| `index.html` | Page layout and text |
| `main.js` | 3D scene, controls, charts |
| `generator.js` | Shape, part numbers and description of every part |
| `sim.js` | Engine, governor, voltage, loads, fuel, temperatures and carbon monoxide over one session |
| `logic.js` | The written steps, control loops and the log |
| `fluid.js` | 2D fluid solver for the exhaust plume |
| `effects.js` | Air, fuel, exhaust and current |

## What is estimated

- Ratings, start and stop steps and appliance watts come from the operator's manual. Part numbers come from the 030728 parts list.
- Fuel use away from half load, voltage dips, governor droop, breaker trip time, rotor current, temperatures and carbon monoxide build-up are estimates.
- Outside shape follows product photos. The inside shows a typical engine and alternator of this kind. Do not use it for repairs.
