# Home projects

Models, notes and builds for things around the house. Live at **https://badrian404.github.io/home-projects/**.

| Project | What it is |
|---|---|
| [pellet-stove](pellet-stove/) ([open it](https://badrian404.github.io/home-projects/pellet-stove/)) | Interactive 3D working model of a cabinet pellet stove, with airflow, controller steps and power graphs |
| [snow-blower](snow-blower/) ([open it](https://badrian404.github.io/home-projects/snow-blower/)) | Interactive 3D working model of a two-stage snow blower: clearing snow, clogs, shear bolts, oil and spark plug changes, fuel estimate |
| [generator](generator/) ([open it](https://badrian404.github.io/home-projects/generator/)) | Interactive 3D working model of a 6,250 W portable generator, with engine, alternator, appliance loads, faults and power graphs |
| [oil-boiler](oil-boiler/) ([open it](https://badrian404.github.io/home-projects/oil-boiler/)) | Interactive 3D working model of an oil boiler, with burner controls, four zones, tankless hot water, two oil tanks, faults and a parts list |

### Music

| Project | What it is |
|---|---|
| [keyboard-harp](music/keyboard-harp/) ([open it](https://badrian404.github.io/home-projects/music/keyboard-harp/)) | Chord harp played from a computer keyboard, with virtual MIDI output and the science behind each chord |
| [loudlight](music/loudlight/) ([open it](https://badrian404.github.io/home-projects/music/loudlight/)) | 28 adjustable 3D music visuals driven by computer sound, a microphone or music files |
| [twinplate](music/twinplate/) ([open it](https://badrian404.github.io/home-projects/music/twinplate/)) | Two-deck DJ mixer for your own songs, with beat matching, effects, transitions and a guided lesson |

## Adding a project

1. Copy `template/` to a new folder with a short lowercase name. It already has the [GoatCounter](https://badrian404.goatcounter.com/) visitor counter; keep that tag on every page.
2. Add an entry to `projects.json`. The front page builds its cards from that file. Music projects go in `music/<name>/`, with `"folder": "music/<name>"` and `"section": "Music"`.
3. Optional pictures: `home/shots/<folder>.webp` (800x500) and `home/icons/<folder>.svg`.
4. Add a row to the table above.

A push to `main` updates the site.
