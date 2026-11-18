# Library instruments: specification

Status: 2026-11-18. Two spike branches, not merged, not pushed, not deployed:
`spike/spessasynth` (commit `252a531`, sampled piano) and `spike/tone` (on top of it, Tone.js bass).
`develop` and production are unchanged: there, every sound is still synthesized by `src/daw/audio.ts`.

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
| Drums | built-in | built-in | none | n/a |
| Bass | built-in (saw + low-pass) | Tone.js `MonoSynth` | `src/daw/tonejs.ts` | one note at a time |
| Keys | built-in (triangle + sine) | General MIDI program 0, Grand Piano | `src/daw/sampler.ts` | full |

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

**Channels.** A channel is one track of one engine. The simulator's engine uses channels 0 to 7. Every other engine
(a "hear the target" audition) uses 8 to 15. SpessaSynth has 16 channels, which sets this limit. Two auditions at the
same time would share channels; this does not happen today and is marked in the code.

**Live path.** `new Engine()` starts `load()` of every source. When a source has loaded, the engine routes each
track's channel to the track input. `playStep` offers every pitched note to the source of its track kind. If the
source has not loaded, or has failed, the built-in sound plays that note.

**Export path.** `render()` first collects all notes for sources, then asks each source for an offline instance in
the engine's own `OfflineAudioContext`, routes it, and renders with the browser's `startRendering()`. If a source
fails here, its notes are rendered with the built-in sound and a warning is logged.

**Loading.** Both libraries and the SoundFont are loaded with dynamic imports and are not in the main bundle.

## 4. Source: SpessaSynth (`sampler.ts`)

- Packages `spessasynth_lib` 4.4.8 and `spessasynth_core` 4.4.10, Apache-2.0. A SoundFont player in an AudioWorklet.
- One synthesizer instance for the page. Worklet output 0 is the mix with the library's own effects. Outputs 2 to 17
  are the 16 channels without effects; these are used. They are not in the library's public types, so `sampler.ts`
  reads the worklet node through a cast. Check this on every library update.
- The library's reverb, chorus and MIDI file player are not used.
- MIDI channel 10 is a drum kit by default. It is switched to a normal channel after load.
- `PROGRAM` maps a track kind to a General MIDI program. `TRIM` (3) is the gain of a sampled channel.
- **Export:** the library renders offline only from a MIDI sequence that it receives before the render starts.
  `offlineSampler` builds that sequence from the collected notes (480 ticks per quarter note, the set's tempo,
  `skipToFirstNoteOn: false`). The built sequence is written to bytes and read back, because the builder object
  cannot be posted to the worklet.
- **SoundFont:** `public/sf/clipdrill.sf2`, 2.2 MB, one preset. `node scripts/sf.ts <GeneralUser-GS.sf2>` cuts it from
  GeneralUser GS 2.0.3 (32 MB). To add an instrument, add its program number to `KEEP` in that script and to `PROGRAM`.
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

- One `MonoSynth` per channel, made on the channel's first note and connected to the track input.
- `PATCH` maps a track kind to a patch. A patch is the plain options object of the voice (`Patch` type), so it is
  data, not code. `LEVEL_DB` (-6) is the voice level.
- **Export:** a Tone.js `OfflineContext` wraps the engine's `OfflineAudioContext`. All notes are scheduled before the
  render. The engine renders as before. The export uses Tone.js only when the live instance loaded, so the file has
  the sound the learner heard.

## 6. Measured results

`scripts/e2e/sounds.mjs`, headless Chromium, one note at step 4 at 120 BPM (0.5 s), 17 checks, all pass.

| Check | Keys, SpessaSynth | Bass, Tone.js |
|---|---|---|
| Export: note starts at | 0.509 s | 0.507 s |
| Export: muted track peak | 0 | 0 |
| Export: fader at -12 dB, level ratio (expected 0.251) | 0.251 | 0.251 |
| Export: peak against the built-in sound | 0.91 | 1.02 |
| Live: track meter moves | yes | yes |

The built-in sounds start at 0.510 s by the same threshold, so the three agree to about 3 ms.

Cost, production build:

| Part | Size | Loaded |
|---|---|---|
| Main bundle | 758 kB (753 kB on `develop`), 250 kB gzip | always |
| Tone.js chunks | 215 kB, 55 kB gzip | on first simulator |
| SpessaSynth library | 847 kB, 264 kB gzip | on first simulator |
| SpessaSynth worklet | 816 kB | on first simulator |
| Piano SoundFont | 2.2 MB | on first simulator |

Other suites on `spike/tone`: lesson replay (39 lessons, 144 steps), `play.mjs` (19), `play2.mjs` (8), `play3.mjs` (12),
`studio.mjs` (13) and the hosting suite under the real CSP (7 cases) pass. The hosting suite has a new case: the
Studio loads both libraries with no CSP violation and no load warning.

## 7. Findings and limits

1. **Nobody has listened.** All checks measure level and timing. Sound quality, the levels `TRIM` and `LEVEL_DB`, and
   the bass patch need the owner's ears.
2. **Tone.js `PolySynth` is silent in the engine's export.** Probe: a three-note chord, `PolySynth` in a wrapped
   offline context. Rendered with the browser's `startRendering()`: peak 0. Rendered with Tone.js's own
   `OfflineContext.render()`: peak 1.35, start at 0.502 s. Cause: `PolySynth` defers future notes with a Tone.js timer,
   and only Tone.js's render advances that timer. `MonoSynth` schedules directly and needs no timer.
3. **`PolySynth` live needs `lookAhead` above the clock interval.** With `lookAhead: 0` (today's value) its deferred
   notes would fire at, not before, their time. Not measured; read from its source.
4. **Bass is monophonic now.** Two bass notes on one step: the built-in bass played both, the `MonoSynth` plays the
   last. No lesson was found to fail on this, because lesson checks read the state, not the audio.
5. **The libraries load wherever a simulator appears, the landing page included.** About 4 MB more, before compression, for a
   first visitor, after the page has rendered. Not acceptable for production as it is.
6. **SoundFont origin.** GeneralUser GS allows commercial software use. Its author states that he cannot be fully
   sure of the origin of every sample. Licence text: `public/sf/GeneralUser-GS-LICENSE.txt`.
7. **Browsers.** Only headless Chromium was tested. Safari and Firefox were not.
8. **Caching.** `clipdrill.sf2` has no hash in its name; its cache headers were not checked.
9. **Limits of Tone.js for a full synth:** no oscillator hard sync, and its filter is the browser's biquad, not an
   analog-style ladder.
10. **Voice-over and translations** are not affected: no text changed.

## 8. Proposal: synth device (next step, not built)

Goal: one instrument a learner can shape, inside the current course, to test the engine and the demand before a
whole synth course.

**Voice.** A Clipdrill voice class made from Tone.js parts, not one stock Tone.js synth: two oscillators
(`OmniOscillator`: waveform, pulse width, unison, detune), sub oscillator, noise, one low-pass filter with its own
envelope, amp envelope, one LFO with a target chooser, glide. Stock `MonoSynth` has one oscillator.

**Polyphony.** Decide before building, because of finding 2. Options:

| Option | Export | Cost |
|---|---|---|
| A. A fixed pool of mono voices, allocated by the engine | works with today's render | about 20 lines of own code, full control of voice stealing |
| B. Tone.js `PolySynth` | needs Tone.js's `render()` for the whole export, and `lookAhead` 0.1 live | no own allocation code; the export path changes for every track |

Recommendation: A. It keeps one render path, and allocation by the engine is the same live and offline, so a lesson
target sounds the same in both.

**Patch as data.** A patch is a flat record of numbers and enum strings with fixed ranges, in `DawState`, per track.
Reasons, all existing mechanisms:

- `sanitize` in `model.ts` can clamp it when it arrives from another browser (classroom mode).
- Saved sets and the Studio autosave hold it without new code paths.
- Automation can address a control by key, as it does for device parameters.
- A lesson check can compare it to a target.

**State and UI.** The synth is a device at the start of the track's chain, shown in the device row like the audio
effects, with the existing `Knob`. Every change goes through the reducer and the action log.

**Lesson method.** The existing `target` step: the learner hears a reference and rebuilds it. The check compares the
learner's patch to the target patch, control by control, with a tolerance per control (wider for continuous controls
such as cutoff, exact for waveform). Controls that the step has not introduced are locked to the target's values.
The check reads state and does not listen to audio.

**Naming.** The device is Clipdrill's own instrument with its own name. It is not presented as a Live device. This
uses decision 4 in section 1. Lessons that teach it must say so.

## 9. Proposal: synth course (later, not planned in detail)

- A second product for the same buyer, after the first course has paying customers.
- Method: hear a patch, rebuild it; one new control per lesson; a patch library the learner fills.
- Needs from section 8: the voice, patches as data, the tolerance check. Needs in addition: more effects on the voice
  (chorus, distortion: Tone.js has both), a patch browser, many target patches.
- Open: price, name, whether it is part of Pro or sold alone.

## 10. Before either spike goes to `develop`

1. The owner listens to both sounds and to `?synth=old`, and sets or rejects the levels.
2. Decide on `'wasm-unsafe-eval'` in the CSP.
3. Decide on the SoundFont (keep GeneralUser GS, or one with a known origin).
4. Load the libraries on first play or first note, not on every page with a simulator.
5. Test in Safari and Firefox, and on a phone.
6. Hash or cache-control for the SoundFont file.
7. Decide whether Bass stays monophonic.
8. Re-record nothing: voice-over is unaffected. Update section 4 of `docs/spec.md` ("all sounds are synthesized").

## 11. Tests

- `scripts/e2e/sounds.mjs`: both sources, live and export, one audio context, no `blob:` request. Needs a freshly
  started dev server on port 5199: after a hot update the page and the script load two copies of a module.
- `firebase/hosting.test.mjs`: the Studio under the real CSP.
- A source that fails to load is covered by the code path, and was seen once for real during the build (the export
  fell back to the built-in sound). There is no automated test that forces the failure.
