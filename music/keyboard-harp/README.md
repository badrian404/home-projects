# Keyboard Harp

A chord harp played from a computer keyboard, made for a non-profit project to promote the science of music. The two-handed idea is inspired by instruments such as the Neoharp and the Omnichord. It is not affiliated with either.

Live at https://badrian404.github.io/home-projects/music/keyboard-harp/

## Play

- Left hand (`1`-`5` down to `Z`-`B`): chords. Two keys in one column give sus4, major 7 or minor 7; the top three rows together give diminished. Rows from the top are major, minor, seventh and second seventh, in the same order as the NeoHarp.
- Right hand (`6`-`=` down to `N`-`/`): strings, tuned to the chord. Slide along a row to strum.
- Arrow keys change key and octave. Space silences the strings.

## MIDI in

Play from a MIDI keyboard, or from another program through a virtual port. Low keys pick chords (one finger, or real chords in any inversion) and high keys strum. Velocity and the sustain pedal work, and the split point can be moved.

## MIDI out

Use Chrome or Edge. Choose a virtual port such as Windows' Default App Loopback, or one made with loopMIDI. Harp is channel 1, chords 2, bass 3. The page has setup steps.

## How it works

The page has an animated flow diagram that follows a note from your hands to the speaker. It runs as a six-step tour, and shows your own notes when you play.

## Languages

English and Polish. The page follows the browser's first language, and the button at the top right switches by hand. Translations are in the `PL` table, keyed by the English text, so change both when you edit a sentence.

## Files

`index.html` holds everything and needs no build step or libraries. You can also download it and open it directly.
