# Other Projects

Everything I make that is not a game: tools, music makers and working models of machines around the house. Live at **https://badrian404.github.io/home-projects/**.

The address keeps its first name, `home-projects`, so old links still work.

### Tools

| Project | What it is |
|---|---|
| [blipscope](tools/blipscope/) ([open it](https://badrian404.github.io/home-projects/tools/blipscope/)) | Live internet latency and packet-loss monitor |
| [blipscope-drive](tools/blipscope-drive/) ([open it](https://badrian404.github.io/home-projects/tools/blipscope-drive/)) | Scores your internet on every drive and shows the route as a 3D map |

Both moved here from the [blipscope](https://github.com/badrian404/blipscope) repo, which has their earlier history and redirects old links.

### Around the house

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
| [loudlight](music/loudlight/) ([open it](https://badrian404.github.io/home-projects/music/loudlight/)) | 29 adjustable music visuals driven by computer sound, a microphone or music files |
| [twinplate](music/twinplate/) ([open it](https://badrian404.github.io/home-projects/music/twinplate/)) | Two-deck DJ mixer for your own songs, with beat matching, effects, transitions and a guided lesson |
| [beat-labs](music/beat-labs/) ([open it](https://badrian404.github.io/home-projects/music/beat-labs/)) | Song builder for beatboxers: a layer-by-layer guide, quick takes, a sound lab, auto-tune, a song map and lessons that listen |

## Adding a project

1. Copy `template/` to a new folder with a short lowercase name. It already has the [GoatCounter](https://badrian404.goatcounter.com/) visitor counter; keep that tag on every page.
2. Add an entry to `projects.json`. The front page is a house built from that file: each `section` is a floor and each project is a room. Tools go in `tools/<name>/` with `"section": "Tools"` (the attic), music in `music/<name>/` with `"section": "Music"`, and an entry without a section goes on the ground floor. A new section name adds a floor. `label` is an optional shorter name for the room.
3. Pictures: `home/shots/<folder>.webp` (800x500) is the preview and `home/icons/<folder>.svg` the icon. To furnish the room, add a drawing to `home/rooms.js`; without one the room shows the icon.
4. Add a row to the table above.

A push to `main` updates the site.
