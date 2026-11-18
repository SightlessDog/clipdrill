// Synth voices from Tone.js (MIT). Only its instruments are used: the engine in audio.ts keeps the clock, the mixer,
// the devices and the export, and gives every note an exact time. A voice plays into its track's input, like the sampler.
// Tone.js loads on first use, from its inner modules: its index module makes a second AudioContext when it is imported.
// One instrument so far: Bass.
import type { BaseContext } from 'tone/build/esm/core/context/BaseContext.js'
import type { MonoSynthOptions } from 'tone/build/esm/instrument/MonoSynth.js'
import type { RecursivePartial } from 'tone/build/esm/core/util/Interface.js'
import type { Kind } from './model.ts'
import { builtInOnly, type SampledNote, type Sampler } from './sampler.ts'

/** A patch is plain data, so a lesson can check it, a class can sync it and a saved set can hold it. */
export type Patch = RecursivePartial<MonoSynthOptions>

/** Patch per track kind. A kind that is not listed keeps its built-in sound. */
export const PATCH: Partial<Record<Kind, Patch>> = {
  // A plucked saw bass. The filter opens to about 2 kHz on each note and settles near 500 Hz, so the note also
  // carries on small speakers, which play nothing below about 150 Hz.
  bass: {
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.004, decay: 0.3, sustain: 0.75, release: 0.08 },
    filter: { type: 'lowpass', rolloff: -24, Q: 4 },
    filterEnvelope: { attack: 0.002, decay: 0.2, sustain: 0.32, release: 0.1, baseFrequency: 260, octaves: 3 },
  },
}
/** Level of a Tone.js voice in dB. -4 gives a bass note the level (rms) of the built-in bass, with more of it above 200 Hz (measured 2026-11-18); nobody has tuned it by ear. */
export const LEVEL_DB = -4
/** Notes one track can sound at the same time. One more note takes the voice that ends first. */
const VOICES = 6

export const toned = (kind: Kind) => PATCH[kind] !== undefined && !builtInOnly()

const lib = () => Promise.all([
  import('tone/build/esm/core/Global.js'), import('tone/build/esm/core/context/Context.js'),
  import('tone/build/esm/core/context/OfflineContext.js'), import('tone/build/esm/instrument/MonoSynth.js'),
])
type Lib = Awaited<ReturnType<typeof lib>>
const hz = (p: number) => 440 * 2 ** ((p - 69) / 12)
/** Seconds a voice still sounds after its note ends (longer than any patch's release), before another note may take it. */
const TAIL = 0.5

/**
 * Up to VOICES one-note voices per channel, each made on first need and connected to the node the channel was routed
 * to. The engine picks the voice itself (Tone.js's PolySynth defers notes with its own timer, which does not run in
 * the engine's offline render), so a chord sounds the same live and in the export.
 */
function voices(MonoSynth: Lib[3]['MonoSynth'], context: BaseContext): Sampler {
  type Voice = { synth: InstanceType<Lib[3]['MonoSynth']>; until: number }
  const out = new Map<number, AudioNode>(), made = new Map<number, { kind: Kind; pool: Voice[] }>()
  const drop = (ch: number) => { made.get(ch)?.pool.forEach(v => v.synth.dispose()); made.delete(ch) }
  return {
    route(ch, to) {
      out.set(ch, to)
      return () => { out.delete(ch); drop(ch) }
    },
    note(ch, kind, pitch, vel, t, dur) {
      const to = out.get(ch)
      if (!to) return
      if (made.get(ch)?.kind !== kind) { drop(ch); made.set(ch, { kind, pool: [] }) }
      const pool = made.get(ch)!.pool
      let v = pool.find(v => v.until <= t)
      if (!v && pool.length < VOICES) {
        v = { synth: new MonoSynth({ ...PATCH[kind], context, volume: LEVEL_DB } as Partial<MonoSynthOptions>), until: 0 }
        v.synth.connect(to)
        pool.push(v)
      }
      v ??= pool.reduce((a, b) => (b.until < a.until ? b : a))
      v.until = t + dur + TAIL
      v.synth.triggerAttackRelease(hz(pitch), dur, t, vel / 127)
    },
  }
}

let live: Sampler | null = null
let loading: Promise<Sampler | null> | null = null
/** The Tone.js voices of the live audio context, once the library has loaded. */
export const toneSynth = () => live

/** Load Tone.js once and bind it to the engine's audio context. Resolves to null when that fails: the built-in sound stays. */
export function loadTone(c: AudioContext): Promise<Sampler | null> {
  return (loading ??= (async () => {
    try {
      const [{ setContext }, { Context }, , { MonoSynth }] = await lib()
      // Every Tone.js node asks for the global context when it is made, so it must be ours before the first node exists.
      // 'timeout': the default clock is a Worker from a blob: address, which the site's CSP refuses. lookAhead 0: times are exact.
      const context = new Context({ context: c as never, clockSource: 'timeout', lookAhead: 0 })
      setContext(context)
      live = voices(MonoSynth, context)
    } catch (e) {
      console.warn('A library instrument (Tone.js) is not available, using the built-in sound.', e)
    }
    return live
  })())
}

/** Tone.js voices inside the engine's own offline render: every note is scheduled before the render starts. */
export async function offlineTone(c: OfflineAudioContext, notes: SampledNote[]): Promise<Sampler['route']> {
  if (!live) throw new Error('Tone.js has not loaded') // also keeps the export on the sound the learner heard
  const [, , { OfflineContext }, { MonoSynth }] = await lib()
  const v = voices(MonoSynth, new OfflineContext(c as never))
  return (ch, to) => {
    const un = v.route(ch, to)
    for (const n of notes) if (n.ch === ch) v.note(n.ch, n.kind, n.pitch, n.vel, n.t, n.dur)
    return un
  }
}

// These modules hold the audio context and the loaded instruments. A hot update would leave the page with two copies
// of that state (seen: a silent instrument until the next reload), so a change here reloads the page in development.
if (import.meta.hot) import.meta.hot.accept(() => location.reload())
