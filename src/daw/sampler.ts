// Sampled instruments. SpessaSynth (Apache-2.0) plays a SoundFont in an AudioWorklet; each MIDI channel comes out
// dry on its own output, so a track's sound still runs through the simulator's own devices, fader and export.
// The library and the SoundFont load on first use and are never part of the main bundle.
// Keys play the piano, Drums the 808/909 kit, Percussion an acoustic kit, and Kalimba and Strings their own presets.
import type { WorkletSynthesizer } from 'spessasynth_lib'
import processorUrl from 'spessasynth_lib/dist/spessasynth_processor.min.js?url'
// Cut from GeneralUser GS by scripts/sf.ts. Imported, so the build gives the file a hashed name and it is cached for good.
import soundFontUrl from './clipdrill.sf2?url'
import { isKit, type Kind } from './model.ts'

/** Program in our own SoundFont per track kind (set in scripts/sf.ts). A kind that is not listed keeps its synthesized sound. */
export const PROGRAM: Partial<Record<Kind, number>> = { keys: 0, drums: 1, perc: 2, pluck: 3, strings: 4 }
/**
 * Level of a sampled track. 3 gives one piano note the peak of one synthesized note. The later kinds are set against
 * the first two, from peaks measured at velocity 100 (docs/instruments-spec.md, section 6): the loudest Percussion row
 * peaks like the kick, a Kalimba note like a piano note, and a held three-note Strings chord is about as loud (rms) as
 * the first 100 ms of one piano note. Nobody has tuned any of them by ear.
 */
export const TRIM: Partial<Record<Kind, number>> = { keys: 3, drums: 3, perc: 2, pluck: 1.7, strings: 2 }
/** A hit of a kit is held this long, so its sample rings out however short the step is. The closed hat still cuts the open hat. */
const DRUM_HOLD = 0.6

/** `?synth=old` in the address keeps every built-in sound, to compare by ear. */
const OLD = new URLSearchParams(location.search).get('synth') === 'old'
export const builtInOnly = () => OLD
export const sampled = (kind: Kind) => PROGRAM[kind] !== undefined && !builtInOnly()

export interface Sampler {
  /** Send the dry sound of MIDI channel `ch` into `to`. Returns the function that takes it out again. */
  route(ch: number, to: AudioNode): () => void
  /** `patch`: the track's synth patch (model.ts, SYNTH_PARAMS), for an instrument that has one. */
  note(ch: number, kind: Kind, pitch: number, vel: number, t: number, dur: number, patch?: Patch | null): void
  /** The patch of a channel changed while it may be sounding: apply it to the notes that ring. */
  tune?(ch: number, kind: Kind, patch: Patch): void
}
export type Patch = Record<string, number>

/** One note for an offline render, in seconds from the start. */
export interface SampledNote { ch: number; kind: Kind; pitch: number; vel: number; t: number; dur: number; patch?: Patch | null }

let bank: Promise<ArrayBuffer> | null = null
const soundBank = () => (bank ??= fetch(soundFontUrl).then(r => {
  if (!r.ok) throw new Error(`SoundFont: HTTP ${r.status}`)
  return r.arrayBuffer()
}))

// The per-channel outputs are not in the library's public types: output 0 is the mix with its own effects,
// outputs 2..17 are the 16 channels without them (see `getMergedOutput` in spessasynth_lib).
function worklet(s: WorkletSynthesizer) {
  const node = (s as unknown as { worklet?: AudioWorkletNode }).worklet
  // A library update that changes this fails here, at load, and the built-in sound stays.
  if (!node || node.numberOfOutputs < 18) throw new Error('SpessaSynth: the per-channel outputs are not where they were')
  return node
}

/** `level(ch, kind)` sets the gain of a routed channel to the trim of the kind that plays on it. */
function router(c: BaseAudioContext, synth: WorkletSynthesizer) {
  const gains = new Map<number, GainNode>()
  return {
    route(ch: number, to: AudioNode) {
      const g = c.createGain()
      worklet(synth).connect(g, ch + 2)
      g.connect(to)
      gains.set(ch, g)
      return () => { worklet(synth).disconnect(g, ch + 2); g.disconnect(); gains.delete(ch) }
    },
    level(ch: number, kind: Kind) { const g = gains.get(ch); if (g) g.gain.value = TRIM[kind] ?? 1 },
  }
}

let live: Sampler | null = null
let loading: Promise<Sampler | null> | null = null
/** The sampler of the live audio context, once it has loaded. */
export const sampler = () => live

/** Load the library and the SoundFont once. Resolves to null when either fails: the engine then keeps its synthesized sound. */
export function loadSampler(c: AudioContext): Promise<Sampler | null> {
  return (loading ??= (async () => {
    try {
      const [{ WorkletSynthesizer }, sf] = await Promise.all([import('spessasynth_lib'), soundBank(), c.audioWorklet.addModule(processorUrl)])
      const synth = new WorkletSynthesizer(c)
      await synth.soundBankManager.addSoundBank(sf.slice(0), 'main')
      await synth.isReady
      worklet(synth) // check the outputs now, not on the first note
      synth.midiChannels[9].setDrums(false) // General MIDI makes channel 10 a drum kit; here every channel is a track
      const set = new Map<number, Kind>(), out = router(c, synth)
      live = {
        route(ch, to) {
          const un = out.route(ch, to)
          const kind = set.get(ch)
          if (kind) out.level(ch, kind)
          return un
        },
        note(ch, kind, pitch, vel, t, dur) {
          if (set.get(ch) !== kind) { synth.programChange(ch, PROGRAM[kind]!, { time: t }); set.set(ch, kind) }
          out.level(ch, kind)
          synth.noteOn(ch, pitch, vel, { time: t })
          synth.noteOff(ch, pitch, { time: t + (isKit(kind) ? DRUM_HOLD : dur) })
        },
      }
    } catch (e) {
      console.warn('A library instrument (SpessaSynth) is not available, using the built-in sound.', e)
    }
    return live
  })())
}

const TICKS = 480 // per quarter note

/**
 * Sampled notes inside an offline render. The library renders offline only from a MIDI sequence that it gets
 * before the render starts (Chromium drops later messages to an offline worklet), so the notes arrive as one list.
 */
export async function offlineSampler(c: OfflineAudioContext, notes: SampledNote[], tempo: number): Promise<Sampler['route']> {
  if (!live) throw new Error('SpessaSynth has not loaded') // keeps the export on the sound the learner heard
  const [{ WorkletSynthesizer }, { MIDIBuilder, BasicMIDI }, sf] = await Promise.all([import('spessasynth_lib'), import('spessasynth_core'), soundBank(), c.audioWorklet.addModule(processorUrl)])
  const ticks = (seconds: number) => Math.round((seconds * tempo * TICKS) / 60)
  const midi = new MIDIBuilder({ timeDivision: TICKS, initialTempo: tempo })
  const events = notes.flatMap(n => [{ at: ticks(n.t), on: true, n }, { at: Math.max(ticks(n.t) + 1, ticks(n.t + (isKit(n.kind) ? DRUM_HOLD : n.dur))), on: false, n }])
    .sort((a, b) => a.at - b.at || Number(a.on) - Number(b.on))
  for (const [ch, kind] of new Map(notes.map(n => [n.ch, n.kind]))) midi.programChange(0, 0, ch, PROGRAM[kind]!)
  for (const { at, on, n } of events) on ? midi.noteOn(at, 0, n.ch, n.pitch, n.vel) : midi.noteOff(at, 0, n.ch, n.pitch)
  midi.flush()
  // The builder holds a TextEncoder, which cannot be posted to the worklet: write the file and read it back as plain data.
  const midiSequence = BasicMIDI.fromArrayBuffer(midi.writeMIDI())
  const synth = new WorkletSynthesizer(c)
  await synth.startOfflineRender({ midiSequence, loopCount: 0, soundBankList: [{ bankOffset: 0, soundBankBuffer: sf.slice(0) }], sequencerOptions: { skipToFirstNoteOn: false } })
  const out = router(c, synth), kinds = new Map(notes.map(n => [n.ch, n.kind]))
  return (ch, to) => { const un = out.route(ch, to); out.level(ch, kinds.get(ch)!); return un }
}

// These modules hold the audio context and the loaded instruments. A hot update would leave the page with two copies
// of that state (seen: a silent instrument until the next reload), so a change here reloads the page in development.
if (import.meta.hot) import.meta.hot.accept(() => location.reload())
