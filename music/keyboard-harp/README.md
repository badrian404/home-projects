# Keyboard Harp

A chord harp played from a computer keyboard, made for a non-profit project to promote the science of music. The two-handed idea is inspired by instruments such as the Neoharp and the Omnichord. It is not affiliated with either.

Live at https://badrian404.github.io/home-projects/music/keyboard-harp/

## Play

- Chords use 9 columns and 4 rows, in the same order as the NeoHarp: major, minor, seventh and second seventh from the top (`1`-`9`, `Q`-`O`, `A`-`L`, `Z`-`.`). In the key of C the columns run from F to C sharp.
- Counting rows from the top, holding 1 + 2 in one column gives sus4, 1 + 3 major 7, 2 + 3 minor 7 and 1 + 2 + 3 diminished.
- Strings: drag across the harp, press Space to strum them all, or use the leftover keys (`/`, `;`, `'`, `P`, `[`, `]`, `0`, `-`, `=`) or the number pad. Backspace silences them.
- Computer keyboard > "5 chord columns and strum keys" splits the keyboard in two instead, with four rows of strings on the right (`6`-`=` down to `N`-`/`).
- Arrow keys change key and octave.

## Second keyboard (Windows)

One USB keyboard can play only the harp while the other works in any program, even with the harp in the background. Press "Connect second keyboard" on the page and open the file it offers, `harp-second-keyboard.cmd`.

- The file is a batch script with C# source inside. It compiles itself with the compiler built into Windows into `%LOCALAPPDATA%\KeyboardHarp` and starts a small window.
- On first use it downloads [usbipd-win](https://github.com/dorssel/usbipd-win) 5.3.0 from its official release, checks the file's SHA-256, installs it, turns off its firewall opening, and shares the one chosen keyboard. This needs one administrator approval, and sometimes a restart.
- While the page is connected, the program holds that keyboard as a USB/IP client on `127.0.0.1:3240` and passes key positions to the page over `ws://127.0.0.1:47821`. It accepts only the live site and `localhost`. When either one closes, Windows gets the keyboard back.
- F1 to F12 on that keyboard play strings 1 to 12, so sliding along the row strums. They keep their normal jobs on the main keyboard.
- "Dedicated keyboard, 12 columns" is a layout made for that keyboard: every major, minor and seventh chord, F1 to F12 as twelve strings, and function keys for the metronome, arpeggio, sustain, string tuning and sounds.
- The window's Remove button undoes everything.

Limits: the harp keyboard must be USB (its own cable or receiver), in the same port each time. A mouse on the same receiver stops while the harp is connected.

An earlier version used the Interception driver. Don't use that: it has an old-style signature that Windows 11 is phasing out, and a blocked keyboard filter can stop every keyboard and mouse from working. To remove it, run `install-interception /uninstall` as administrator and restart.

## Sound, tempo and chord details

- The strings section names the current chord and lists its bass and chord notes with octave, MIDI number, frequency, ratio and tuning. Each string shows its own note and frequency.
- Volume sliders: chords, harp, bass, metronome and overall. The first three also send MIDI CC 7 on channels 2, 1 and 3.
- Piano, Guitar and Organ change the chord instrument only, and send a program change on channel 2.
- The arpeggio has its own tempo (40 to 200 BPM). If it equals the metronome's, the two stay in step.
- String scales: Ionian for major, Aeolian for minor, Mixolydian for sevenths, Dorian for minor sevenths.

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
