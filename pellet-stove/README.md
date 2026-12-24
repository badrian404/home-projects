# Working pellet stove

An interactive 3D model of a pellet stove, based on the Quadra-Fire CAB50-C owner's manual (7074-804F). Step through the burn cycle from cold start to shutdown and watch the pellets, flame, smoke, airflow, controller steps and electrical power.

Live at https://badrian404.github.io/home-projects/pellet-stove/

## Run it on your computer

The page uses JavaScript modules, so it needs a small local web server. From this folder:

    python -m http.server 8000

Then open http://localhost:8000. It needs an internet connection, because three.js and the fonts load from the web.

## Files

| File | What it does |
|---|---|
| `index.html` | Page layout and text |
| `main.js` | 3D scene, controls, charts |
| `stove.js` | Shape, part numbers and description of every stove part |
| `sim.js` | Controller logic, temperatures and power over one cycle |
| `controller.js` | The written program steps and the execution log |
| `fluid.js` | 2D fluid solver for the firebox and the smoke plume |
| `effects.js` | Pellet physics, flame, smoke and airflow |
| `blender/pellet-stove.glb` | Still model with named parts: in Blender, File > Import > glTF 2.0 |

## What is estimated

- The controller program is rebuilt from the manual's description. It is not Quadra-Fire's firmware.
- Total amps match the nameplate (5.1 A starting, 3.0 A running at 115 V). The split between parts is an estimate, set in `DEFAULT_LOADS` in `sim.js`.
- Temperatures between the manual's set-points and all internal dimensions are approximate. Do not use this to service a stove or make parts.
