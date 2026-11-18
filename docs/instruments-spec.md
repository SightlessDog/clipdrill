# Library instruments: specification

Status: 2026-11-18. Branch `spike/tone` (three commits on top of `develop`: sampled piano, Tone.js bass, production
fixes). Not merged, not pushed, not deployed. `develop` and production are unchanged: there, every sound is still
synthesized by `src/daw/audio.ts`. What is left before a merge needs the owner (section 10).

Sections 1 to 7 describe the code as built and what was measured. Sections 8 and 9 are a proposal for the next steps;
nothing in them is built or decided. `docs/spec.md` describes the rest of the product.

Words used here: **built-in sound** is a sound that `audio.ts` synthesizes itself. A **source** is a library that plays
notes in place of a built-in sound. A **patch** is the full set of control values of one synth sound.

## 1. Decisions by the owner (2026-11-18)

1. Use a maintained library with a permissive licence before own code ("I don't want to build what is already built").
2. Tone.js is the library for synth sounds. A synth course in the style of Syntorial (hear a patch, rebuild it) is
   planned for later.
3. The sampled piano stays next to the Tone.js synth.
4. The simulator may differ from Live "a bit more" for sounds and instruments. What a lesson teaches as a Live habit
   (shortcuts, gestures, names of controls) still follows the Live 12 manual.

Ruled out: Surge XT, Vital, Dexed, Helm (GPL-3.0) and ZynAddSubFX (GPL-2.0). Their licence would oblige Clipdrill to
publish its own source. Licences were read from GitHub on 2026-11-18.

## 2. What exists

| Track kind | develop | spike branches | Source | Polyphony |
|---|---|---|---|---|
| Drums | built-in (noise and sine) | 808/909 kit: 909 kick, 808 snare, clap, closed and open hat | `src/daw/sampler.ts` | full; the closed hat cuts the open hat |
| Bass | built-in (saw + low-pass) | Tone.js `MonoSynth` voices | `src/daw/tonejs.ts` | 6 notes |
| Keys | built-in (triangle + sine) | General MIDI program 0, Grand Piano | `src/daw/sampler.ts` | full |
| Percussion (`perc`) | none | Standard kit: shaker, tambourine, high conga (open), low conga, side stick. General MIDI keys 82, 54, 63, 64, 37 | `src/daw/sampler.ts` | full |
| Kalimba (`pluck`) | none | General MIDI program 108, Kalimba. Rows C3 to C6 in Live's naming (MIDI 60 to 96) | `src/daw/sampler.ts` | full |
| Strings (`strings`) | none | General MIDI program 49, Slow Strings. Rows C2 to C5 (MIDI 48 to 84), as Keys | `src/daw/sampler.ts` | full |

The last three were added on 2026-11-18 for an organic sound next to the 808/909 kit and the synths (section 6a). Each
has a built-in sound of its own in `audio.ts` for `?synth=old` and for a failed load: noise and sine hits for the
Percussion rows, a decaying sine with a short overtone for the Kalimba, two detuned saws behind a low-pass with a slow
attack for the Strings. Percussion is a kit like Drums (`isKit` in `model.ts`): fixed rows, hits of one step that ring
out, no transpose. `DRUM_ROWS` and the `drums` kind are unchanged.

`?synth=old` in the address (before the `#`) keeps every built-in sound, to compare by ear:
`http://localhost:5199/?synth=old#/studio`.

## 3. Architecture

**Rule: the engine stays the owner of time, mixing and export. A source only turns a note into sound.**

- `audio.ts` keeps its scheduler (25 ms timer, notes scheduled up to 120 ms ahead), the track chain
  (input, devices, fader, pan, meter), the Main limiter and the offline render for the WAV export.
- A source gets each note with an exact audio-context time. It never runs a clock of its own.
- A source plays into the **input** of the note's track. Devices, automation, sidechain ducking, mute, solo, the
  meter and the export therefore apply to it with no extra code.

**Contract** (`Sampler` in `sampler.ts`, used by both sources):

```ts
interface Sampler {
  route(ch: number, to: AudioNode): () => void  // send channel ch into a node; returns the undo
  note(ch: number, kind: Kind, pitch: number, vel: number, t: number, dur: number): void
}
```

`audio.ts` holds the list of sources (`SOURCES`). Each entry has four functions: `has(kind)`, `live()` (the loaded
instance or null), `load(context)` and `offline(context, notes, tempo)`. To add a source, add an entry.

**Channels.** A channel is one track of one engine. SpessaSynth has 16 channels and a set has up to 8 tracks, so
two engines at a time get a block of 8: the simulator's and one "hear the target" audition. A third engine at the
same time gets no block and plays the built-in sounds. A block returns to the pool when its engine is disposed.

**Loading.** `Engine.warm()` starts `load()` of every source, once per page. The `Daw` component calls it when it
appears, and so does an audition. The drum machine on the landing page uses an engine without `Daw` and never calls
it, so the landing page loads no library (tested). Both libraries and the SoundFont are separate files, not part of
the main bundle.

**Live path.** When a source has loaded, the engine routes each track's channel to the track input, **but only
while it is stopped**. A source that finishes loading in the middle of a song takes over at the next start, so the
sound never changes mid-phrase. `playStep` offers every pitched note to the source of its track kind; a note goes to
the source only when that source is routed to the note's track. Otherwise the built-in sound plays it.

**Export path.** `render()` first collects all notes for sources, then asks each source for an offline instance in
the engine's own `OfflineAudioContext`, routes it, and renders with the browser's `startRendering()`. A source is
used in the export only when it loaded for live playback, so the file has the sound the learner heard. If a source
fails here, its notes are rendered with the built-in sound and a warning is logged.

**Failure.** A library or the SoundFont that fails to load logs one warning. Every sound stays built-in, live and in
the export (tested by blocking the files).

## 4. Source: SpessaSynth (`sampler.ts`)

- Packages `spessasynth_lib` 4.4.8 and `spessasynth_core` 4.4.10, Apache-2.0. A SoundFont player in an AudioWorklet.
- One synthesizer instance for the page. Worklet output 0 is the mix with the library's own effects. Outputs 2 to 17
  are the 16 channels without effects; these are used. They are not in the library's public types, so `sampler.ts`
  reads the worklet node through a cast and checks at load that it has 18 outputs. If an update moves them, the load
  fails and the built-in sound stays. The library versions are pinned exactly in `package.json` for this reason.
- The library's reverb, chorus and MIDI file player are not used.
- MIDI channel 10 is a drum kit by default. It is switched to a normal channel after load.
- `PROGRAM` maps a track kind to a program in our file. `TRIM` is the gain of a sampled channel per kind (3 for Keys and
  Drums; section 6a for the others).
- **Export:** the library renders offline only from a MIDI sequence that it receives before the render starts.
  `offlineSampler` builds that sequence from the collected notes (480 ticks per quarter note, the set's tempo,
  `skipToFirstNoteOn: false`). The built sequence is written to bytes and read back, because the builder object
  cannot be posted to the worklet.
- **SoundFont:** `src/daw/clipdrill.sf2`, 4.0 MB (2.3 MB before the three organic instruments), five presets:
  program 0 is the Grand Piano (2.17 MB of samples), 1 the 808/909 kit (0.10 MB), 2 the Percussion rows from the
  Standard kit (0.08 MB), 3 the Kalimba (0.02 MB), 4 the Slow Strings (1.59 MB).
  A kit is stored as a normal preset, not as a General MIDI drum kit, so any channel plays it after a program change
  and several drum tracks need no drum-channel setup. Only the zones of a kit's five notes are kept.
  The Kalimba and the Strings keep the samples of the three octaves the editor shows; the lowest and the highest kept
  zone are stretched over the keys outside, so a note transposed out of the rows still sounds (with a sample that is
  further from its own pitch than in the source bank). The Strings are two layers of 14 samples at 32 kHz; a smaller
  file would need fewer samples inside the playable range, which would be heard. The piano and the 808/909 kit are
  unchanged: all 128 piano keys and the five drum notes render sample for sample as from the file before.
  A drum note is held 0.6 s so its sample rings out. It is imported, so the build gives it a hashed name under
  `/assets/`, served with `immutable` caching (tested). `node scripts/sf.ts <GeneralUser-GS.sf2>` cuts it from
  GeneralUser GS 2.0.3 (32 MB). To add an instrument, add an entry to `KEEP` in that script and its program to `PROGRAM`.
  Two presets can share an instrument of the bank (both kits use "Accessory Drums 1"), so the script collects the keys
  of all kept presets before it deletes a zone.
- **CSP:** `script-src` gained `'wasm-unsafe-eval'`. The library compiles a WebAssembly Vorbis decoder when it loads
  and throws without it. The value allows WebAssembly, not JavaScript `eval`.

## 5. Source: Tone.js (`tonejs.ts`)

Package `tone` 15.1.22, MIT. Only instrument classes are used. Four rules, each found by reading or testing the library:

1. **Import inner modules, never the package index.** `import ... from 'tone'` creates a second `AudioContext` and a
   clock when the module loads. `tonejs.ts` imports `tone/build/esm/...` files.
2. **Set the global context first.** Every Tone.js node asks for the global context when it is constructed, even when
   it gets a context option. `loadTone` wraps the engine's context in a Tone.js `Context` and calls `setContext`
   before any node exists. Measured: the page has one `AudioContext`.
3. **`clockSource: 'timeout'`.** The default clock is a Web Worker made from a `blob:` address. The site's CSP refuses
   that. Measured: no `blob:` request, no CSP violation.
4. **Always pass the time.** `triggerAttackRelease(frequency, duration, time, velocity)` with the engine's time.
   Tone.js's Transport is never started.

- Up to 6 `MonoSynth` voices per channel, each made on first need and connected to the track input. The adapter
  picks the voice: a free one, else a new one, else the one that ends first. It does not use `PolySynth` (section 7,
  finding 1). The same code picks voices live and in the export.
- `PATCH` maps a track kind to a patch. A patch is the plain options object of the voice (`Patch` type), so it is
  data, not code. `LEVEL_DB` (-4) is the voice level. The bass patch is a plucked saw: the filter opens to about 2 kHz on
  each note and settles near 500 Hz, so the note also carries on small speakers. A first, darker patch had 50 to 70% of
  the built-in bass's level above 200 Hz, and the owner reported the bass as silent in the Studio (2026-11-18); the
  silence itself was not reproduced (finding 10).
- **Export:** a Tone.js `OfflineContext` wraps the engine's `OfflineAudioContext`. All notes are scheduled before the
  render. The engine renders as before.

## 6. Measured results

`scripts/e2e/sounds.mjs`: one note at step 4 at 120 BPM (0.5 s), 30 checks over drums, keys and bass. All pass in headless Chromium 143,
Firefox 159 and WebKit 27.2 (Playwright builds, on macOS).

| Check (Chromium) | Keys, SpessaSynth | Bass, Tone.js |
|---|---|---|
| Export: note starts at | 0.509 s | 0.507 s |
| Export: muted track peak | 0 | 0 |
| Export: fader at -12 dB, level ratio (expected 0.251) | 0.251 | 0.251 |
| Export: three notes on one step, level against one note (built-in: 1.70) | 1.65 | 2.05 |
| Export: peak against the built-in sound | 0.91 | 1.02 |
| Live: track meter moves | yes | yes |
| Libraries blocked: built-in sound, live and export | yes | yes |

The built-in sounds start at 0.510 s by the same threshold, so the three agree to about 3 ms. In Firefox the bass
peak is 0.73 of the built-in bass, not 1.02: its filter gives a different level. Not judged by ear.

### 6a. Percussion, Kalimba, Strings (2026-11-18)

Chosen by measurement only; **nobody has listened to them**. Source notes were rendered with `spessasynth_core` in
Node at velocity 100, 44.1 kHz, no effects (raw output, before `TRIM` and the track).

| Choice | Measured | Decision |
|---|---|---|
| Strings: program 48 (Fast) or 49 (Slow) | First 100 ms of C3: rms 0.0101 against 0.0046, peak 0.050 against 0.020. Both reach the same level later (peak 0.095). | 49: the slower, softer attack |
| Kalimba (108) or Marimba (12) | Kalimba peak 0.116 to 0.137 over MIDI 60 to 96 (1.4 dB apart), 90 % of the peak after 3 to 14 ms. Marimba peak 0.050 to 0.095 over 48 to 96 (5.6 dB apart). | Kalimba; the fallback was not needed |
| Kalimba rows | One sample (root MIDI 68) serves every key up to 83, so low rows are a slowed-down sample. | Rows MIDI 60 to 96, home row 78: an octave above Keys |
| Percussion keys (Standard kit) | Raw peak: shaker (82) 0.165, tambourine (54) 0.121, high conga open (63) 0.182, low conga (64) 0.175, side stick (37) 0.156. Each key has a zone; none is silent. | These five. Open high conga, not the muted one (62): it rings 0.22 s against 0.06 s |

`TRIM`, from the export of one note at velocity 100 through a track at 0 dB (`scripts/e2e/organic.mjs` prints these):

| Kind | TRIM | Rule | Measured with it |
|---|---|---|---|
| Percussion | 2 | The loudest row peaks like the 808/909 kick (0.349) | High conga 1.00 of the kick, low conga 0.97, side stick 0.84, tambourine 0.49, shaker 0.29 |
| Kalimba | 1.7 | A note peaks like a piano note (F#3: 0.201) | 0.94 (MIDI 78), 1.00 (60), 1.07 (96) of the piano |
| Strings | 2 | A held chord of three notes is about as loud as the start of one piano note | One held note: rms 0.040; times 1.73 for three: 0.070, against 0.088 for the first 100 ms of the piano note. Peak of one note 0.12 to 0.20 |

A Strings note of four bars at 120 BPM (8 s): rms 0.044 at 1 to 2 s, 0.040 at 4 to 5 s, 0.041 at 7 to 7.9 s in the
export (live: 0.042, 0.040, 0.038), so the loop holds. Its first 100 ms have rms 0.011: it swells in. 1.4 s after the
note ends the rms is 0.000003. The largest step between two samples after the note ends (0.014) is smaller than
while it held (0.021): no click. Because of the slow attack, the audition of a clicked cell holds a Strings note
0.6 s, not 0.2 s. A new note in the editor is still two steps long, as for every pitched instrument; a Strings note
that short is quiet.

Live against export: the recorded live output and the export of the same note agree as waveforms (normalized
correlation 0.94 to 1.00 for the eleven test notes), and the built-in sound of the same note agrees less (0.07 to
0.91; the highest is the Kalimba, which is close to a sine like its built-in sound). Tested on the eighth track of a
second engine, which is MIDI channel 16, the last one. The library's voice limit is 350; a Strings note uses four
voices (two layers, two channels).

The sidechain estimate (`trigger` in `audio.ts`): Strings 0.25, Kalimba 0.4 like every pitched kind, shaker and
tambourine 0.15 like the hats, congas and side stick 0.5 like the snare. It is an estimate, as before.

Cost, production build:

| Part | Size | Loaded |
|---|---|---|
| Main bundle | 759 kB (753 kB on `develop`), 250 kB gzip | always |
| Tone.js chunks | 215 kB, 55 kB gzip | when a simulator appears |
| SpessaSynth library | 847 kB, 264 kB gzip | when a simulator appears |
| SpessaSynth worklet | 816 kB | when a simulator appears |
| SoundFont (piano, two kits, kalimba, strings) | 4.0 MB (2.3 MB before the three organic instruments) | when a simulator appears |

Other suites on this branch, all passing: lesson replay (39 lessons, 144 steps), `play.mjs` (19), `play2.mjs` (8),
`play3.mjs` (12), `studio.mjs` (13), the classroom suite on the emulators, and the hosting suite under the real CSP
(8 cases). New hosting cases: the Studio loads both libraries with no CSP violation and no load warning, the
SoundFont is served `immutable`, and the landing page requests neither library nor the SoundFont.

## 7. Findings and limits

1. **Tone.js `PolySynth` is silent in the engine's export.** Probe: a three-note chord, `PolySynth` in a wrapped
   offline context. Rendered with the browser's `startRendering()`: peak 0. Rendered with Tone.js's own
   `OfflineContext.render()`: peak 1.35, start at 0.502 s. Cause: `PolySynth` defers future notes with a Tone.js timer,
   and only Tone.js's render advances that timer. `MonoSynth` schedules directly. This is why the adapter has its own
   voice pool. Live, `PolySynth` would also need `lookAhead` above the clock interval (read from its source, not measured).
2. **Nobody has listened.** All checks measure level and timing. Sound quality, the levels `TRIM` and `LEVEL_DB`, and
   the bass patch need the owner's ears.
3. **Real devices.** The three browser engines were tested headless on one Mac. Safari on an iPhone or iPad, Android
   and slow machines were not. The sampler runs in an audio thread and should hold, but this is not measured.
4. **SoundFont origin.** GeneralUser GS allows commercial software use. Its author states that he cannot be fully
   sure of the origin of every sample. Licence text: `src/daw/clipdrill.sf2.LICENSE.txt`, also in the notices file.
   Since 2026-11-18 five presets come from this one bank, not two: the Percussion rows, the Kalimba and the Strings
   were added. The open question is the same one, and it now covers 44 samples in place of 22.
5. **First seconds.** Until the libraries and the SoundFont (about 5.9 MB together) have loaded, the built-in sounds play, and they stay until the next stop. On a
   slow connection a learner hears the built-in sound first and the library sound from the next start.
6. **SoundFont size.** 4.0 MB of uncompressed samples. The SF3 format (Vorbis) would be about a tenth; it needs an
   encoder in `scripts/sf.ts` and is lossy. Not done.
7. **Limits of Tone.js for a full synth:** no oscillator hard sync, and its filter is the browser's biquad, not an
   analog-style ladder.
8. **Licence notices.** `public/third-party-notices.txt` (from `node scripts/notices.ts`) carries the licence texts of
   Tone.js, its three dependencies, SpessaSynth and the SoundFont. It does not list React, Firebase or the fonts;
   those were shipped without a notices file before this work.
9. **Voice-over and translations** are not affected: no text changed.
10. **A silent bass, reported by the owner in the Studio on his dev server, was not reproduced.** Through the real
    Studio UI the bass track's meter moves in headless Chromium (also on his running server), full Chrome, Firefox
    and WebKit. Two causes were found and fixed without proof that either was his: the first bass patch was dark and
    quiet (section 5), and a hot update of the audio modules left a page with two copies of their state, which gave a
    silent instrument in the tests. `audio.ts`, `sampler.ts` and `tonejs.ts` now reload the page on a hot update.
    Production has no hot updates.
11. **An audition gave its channel block back twice** (its timer and its stop function both disposed the engine), so
    two later engines could share a block. `dispose()` now runs once.
12. **The drum machine on the landing page keeps the built-in drums**, because that page loads no library.

## 8. The synth (built 2026-11-18)

The owner asked for it: "make the sound of the synth editable like a normal synth".

**What it is.** Clipdrill's own instrument, not a Live device; the panel's header says "Clipdrill". The Bass track
has one, and "Synth" is a new instrument in the Browser (a new track kind, `synth`, with the Keys note range).

**Patch.** Ten numbers per track, `Track.synth` in `DawState` (`SYNTH_PARAMS` and `SYNTH_DEFAULTS` in `model.ts`):
waveform (saw, square, triangle, sine), filter cutoff, resonance, filter envelope amount and decay, amp attack,
decay, sustain and release, level. A track on the default patch stores nothing. The action `synth` sets one value;
the reducer clamps it. `sanitize` clamps a patch from another browser, so saved sets, the Studio autosave and classroom
mode carry it with no code of their own.

**Panel.** `SynthPanel` in `Devices.tsx`, first in the track's chain: four waveform buttons, nine knobs in three
groups, a display of both envelopes, and Reset. **Lesson pages hide it** (`<Daw synth={false}>`): their steps are
about Live's own devices, and a second "Resonance" knob next to the Auto Filter confused a lesson test and would
confuse a learner. The Studio and the classroom pages show it.

**Sound.** `toOptions` in `tonejs.ts` turns a patch into Tone.js voice options. A changed patch is set on the voices
that exist, so a ringing note follows the knob. The filter envelope's attack and sustain are fixed.

**Limits.** No automation of synth controls (they are not device parameters, and an offline render applies one patch
per track). No glide: each note takes its own voice. No second oscillator, noise, LFO or unison yet. No lesson
teaches the synth yet. The Keys track is the sampled piano and has no synth.

**Self-test.** When Tone.js has loaded and the audio context runs, one silent test note is checked by an analyser.
No signal: Tone.js is switched off for the page, synth tracks play the built-in sound, and a warning names the
browser, the sample rate and the measured peak. Reason: the owner twice reported a silent bass that no test
reproduced (finding 10).

Measured (`scripts/e2e/synth.mjs`, Chromium): a knob and a waveform button change the stored patch; the same note
with a closed and an open filter differs 14 times in high-frequency content; level -18 dB gives one eighth of the
level; a three-note chord on a Synth track is 1.8 times a single note; a ringing note rises from 0.18 to 0.95 on
the track meter when the cutoff knob opens.

## 9. Proposal: synth course (later, not planned in detail)

Section 8 is its base. A patch as plain numbers makes the lesson check simple: compare the learner's patch with a
target patch, control by control, with a tolerance.


- A second product for the same buyer, after the first course has paying customers.
- Method: hear a patch, rebuild it; one new control per lesson; a patch library the learner fills.
- Needs from section 8: the voice, patches as data, the tolerance check. Needs in addition: more effects on the voice
  (chorus, distortion: Tone.js has both), a patch browser, many target patches.
- Open: price, name, whether it is part of Pro or sold alone.

## 10. Before this goes to `develop`

Done on 2026-11-18: libraries load only where a simulator is (not on the landing page); no change of sound
mid-song; polyphonic bass; sampled drums; a brighter bass; safe channel blocks; hashed, immutable SoundFont file; exact library versions; a check
of the library's internal outputs at load; licence notices; Firefox and WebKit runs; a test with the libraries blocked.

Open, and none of it can be done without the owner:

1. **Listen** to `#/studio` and to `?synth=old#/studio`. Accept or change the piano, the bass patch and the two levels.
2. **`'wasm-unsafe-eval'` in the CSP.** It is in `firebase.json` on this branch. SpessaSynth does not load without it.
   It allows WebAssembly only. Accepting the piano means accepting this entry.
3. **SoundFont origin** (finding 4): keep GeneralUser GS, or ask the lawyer in the planned trademark hour. Three more
   presets from the same bank (Percussion, Kalimba, Strings) now depend on the answer.
4. **One real phone and one real Safari**, by hand, before the deploy.

At the merge: change section 4 of `docs/spec.md` ("all sounds are synthesized"), and deploy hosting only: no
function and no database rule changed.

## 11. Tests

- `scripts/e2e/sounds.mjs [chromium|firefox|webkit]`: both sources, live and export, chords, one audio context, no
  `blob:` request, and the built-in sound when the libraries are blocked. Needs a freshly started dev server on port
  5199: after a hot update the page and the script load two copies of a module. Firefox and WebKit need
  `PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright-core install firefox webkit` once. Without that variable the install
  deletes the cached Chromium 1200 that every e2e script uses (this happened on 2026-11-18; restore it with
  `PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright-core@1.57.0 install chromium chromium-headless-shell`).
- `scripts/e2e/organic.mjs` (`PORT`, default 5199): Percussion, Kalimba and Strings. From the Browser to a track with
  notes and a moving meter in the Studio, with the sampled and with the built-in sounds; each test note in the export
  and live; the export against the recorded live output; five different Percussion rows; the long Strings note; the
  built-in sounds with `?synth=old` and with the SoundFont blocked; no console warning. It starts the browser with
  `--disable-audio-output`, so it also runs where no audio device can be opened: without that flag the audio context
  of a headless browser in such a place reports "running" while its clock stands still, and every live check reads
  silence (seen on 2026-11-18 in a sandboxed shell). Reducer checks for the three kinds are in `src/lessons.test.ts`.
- `firebase/hosting.test.mjs`: the Studio and the landing page under the real CSP and cache headers.
