# Working oil boiler

An interactive 3D model of a home oil heating system: a Peerless WBV-04-150 boiler with a Carlin EZ-1HP burner, a Beckett GeniSys 7565 burner control, a HydroStat 3200-Plus, four heating zones, a tankless hot water coil and two joined oil tanks. Step from standby through ignition, a shower, zone calls and an oil delivery, change the thermostats and limits, or cause a fault. Every valve opens and closes by percent, with the oil, pressure, heat and spilled water following along. The cutting plane can be moved from the side, front or top, and the expansion tank is cut open to show its membrane. The boiler can also be taken apart into its numbered repair parts, shaped after the drawings in its manual. The pump, burner motor and oil filter are cut open too, the flame sensor can be watched and blinded, and the filter can be clogged or changed.

Live at https://badrian404.github.io/home-projects/oil-boiler/

## Run it on your computer

From this folder:

    python -m http.server 8000

Then open http://localhost:8000. It needs an internet connection, because three.js and the fonts load from the web.

## Files

| File | What it does |
|---|---|
| `index.html` | Page layout and text |
| `main.js` | 3D scene, controls, free camera, charts |
| `boiler.js` | Shape and description of every part, and the pipe routes |
| `parts.js` | Part numbers and where each one comes from |
| `sim.js` | Burner sequence, water and room temperatures, pressure, tap water, oil levels |
| `logic.js` | The written control steps and the log |
| `fluid.js` | 2D fluid solver for the firebox, and the nozzle spray patterns |
| `effects.js` | Flame, water, oil and air |

The chart under the model shows boiler water, the electricity used by the burner motor and the circulator (watts or amps), or both.

The first stage, Free play, has no script: set the four thermostats and run two showers, a washing machine and five sinks to see whether the boiler keeps up. Right-click a valve (press and hold on a phone) to turn it in place.

## What is estimated

- Ratings, control steps and limits come from the equipment plates and manuals. The manuals are not included here.
- House heat loss, radiator sizes, pump flow, flue temperature, watts, flame length and the burner's start and stop delays are estimates.
- How much each valve passes, how fast water spills, and the tub and expansion tank sizes are estimates too.
- The tanks are drawn beside the boiler, and some pipe routes are simplified. Do not use it for repairs.
