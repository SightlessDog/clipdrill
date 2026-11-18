// Synth voices from Tone.js (MIT). Only its instruments are used: the engine in audio.ts keeps the clock, the mixer,
// the devices and the export, and gives every note an exact time. A voice plays into its track's input, like the sampler.
// Tone.js loads on first use, from its inner modules: its index module makes a second AudioContext when it is imported.
// The sound of a voice is the track's patch (model.ts, SYNTH_PARAMS): the learner edits it in the synth panel.
import type { BaseContext } from 'tone/build/esm/core/context/BaseContext.js'
import type { MonoSynthOptions } from 'tone/build/esm/instrument/MonoSynth.js'
import { SYNTH_DEFAULTS, type Kind } from './model.ts'
import { builtInOnly, type Patch, type SampledNote, type Sampler } from './sampler.ts'

const WAVES = ['sawtooth', 'square', 'triangle', 'sine'] as const
/** Level of a Tone.js voice in dB at patch level 0. -4 gives the default bass the level (rms) of the built-in bass (measured 2026-11-18); nobody has tuned it by ear. */
export const LEVEL_DB = -4
/** Notes one track can sound at the same time. One more note takes the voice that ends first. */
const VOICES = 6

/** A patch as Tone.js options. The filter envelope's attack and sustain are fixed: ten controls are enough to learn on. */
export const toOptions = (p: Patch) => ({
  oscillator: { type: WAVES[Math.round(p.wave)] ?? 'sawtooth' },
  envelope: { attack: p.attack, decay: p.decay, sustain: p.sustain, release: p.release },
  filter: { type: 'lowpass', rolloff: -24, Q: p.reso },
  filterEnvelope: { attack: 0.002, decay: p.fdecay, sustain: 0.32, release: Math.max(0.05, p.release), baseFrequency: p.cutoff, octaves: p.env },
  volume: LEVEL_DB + p.level,
}) as unknown as Partial<MonoSynthOptions>

let broken = false
/** Kinds that play on a Tone.js voice: those with a synth patch. */
export const toned = (kind: Kind) => SYNTH_DEFAULTS[kind] !== undefined && !builtInOnly() && !broken

const lib = () => Promise.all([
  import('tone/build/esm/core/Global.js'), import('tone/build/esm/core/context/Context.js'),
  import('tone/build/esm/core/context/OfflineContext.js'), import('tone/build/esm/instrument/MonoSynth.js'),
])
type Lib = Awaited<ReturnType<typeof lib>>
type Mono = Lib[3]['MonoSynth']
const hz = (p: number) => 440 * 2 ** ((p - 69) / 12)

/**
 * Up to VOICES one-note voices per channel, each made on first need and connected to the node the channel was routed
 * to. The engine picks the voice itself (Tone.js's PolySynth defers notes with its own timer, which does not run in
 * the engine's offline render), so a chord sounds the same live and in the export.
 */
function voices(MonoSynth: Mono, context: BaseContext): Sampler {
  type Voice = { synth: InstanceType<Mono>; until: number }
  const out = new Map<number, AudioNode>(), made = new Map<number, { kind: Kind; key: string; pool: Voice[] }>()
  const drop = (ch: number) => { made.get(ch)?.pool.forEach(v => v.synth.dispose()); made.delete(ch) }
  /** The channel's voices, on this patch. A changed patch is set on the voices that exist, so ringing notes follow the knob. */
  const channel = (ch: number, kind: Kind, patch: Patch) => {
    const key = JSON.stringify(patch)
    let c = made.get(ch)
    if (c?.kind !== kind) { drop(ch); made.set(ch, c = { kind, key, pool: [] }) }
    else if (c.key !== key) { c.key = key; c.pool.forEach(v => v.synth.set(toOptions(patch))) }
    return c
  }
  return {
    route(ch, to) {
      out.set(ch, to)
      return () => { out.delete(ch); drop(ch) }
    },
    tune(ch, kind, patch) { if (made.has(ch)) channel(ch, kind, patch) },
    note(ch, kind, pitch, vel, t, dur, given) {
      const to = out.get(ch), patch = given ?? SYNTH_DEFAULTS[kind]
      if (!to || !patch) return
      const { pool } = channel(ch, kind, patch)
      let v = pool.find(v => v.until <= t)
      if (!v && pool.length < VOICES) {
        v = { synth: new MonoSynth({ ...toOptions(patch), context }), until: 0 }
        v.synth.connect(to)
        pool.push(v)
      }
      v ??= pool.reduce((a, b) => (b.until < a.until ? b : a))
      v.until = t + dur + patch.release + 0.1 // the voice is free again when its release has ended
      v.synth.triggerAttackRelease(hz(pitch), dur, t, vel / 127)
    },
  }
}

/**
 * One silent test note on the default bass, heard only by an analyser. If the voice gives no signal in this browser,
 * Tone.js is switched off for the page and every synth track plays the built-in sound, with a warning that says what
 * was found. Without this, a voice that fails for a reason we do not know leaves a track silent.
 */
function selfTest(MonoSynth: Mono, context: BaseContext, c: AudioContext) {
  const run = () => {
    if (c.state !== 'running') return
    c.removeEventListener('statechange', run)
    const tap = c.createAnalyser(), mute = c.createGain()
    mute.gain.value = 0
    tap.connect(mute).connect(c.destination) // a node that leads nowhere is not processed in every browser
    const v = new MonoSynth({ ...toOptions(SYNTH_DEFAULTS.bass!), context })
    v.connect(tap)
    v.triggerAttackRelease(hz(45), 0.15, c.currentTime + 0.03, 1)
    const buf = new Float32Array(tap.fftSize)
    let peak = 0, n = 0
    const timer = setInterval(() => {
      tap.getFloatTimeDomainData(buf)
      for (const x of buf) peak = Math.max(peak, Math.abs(x))
      if (++n < 12 && peak < 0.01) return
      clearInterval(timer); v.dispose(); tap.disconnect(); mute.disconnect()
      if (peak < 0.01) {
        broken = true
        console.warn(`The synth (Tone.js) gives no sound in this browser, using the built-in sound. Test note peak ${peak}, context ${c.state}, ${c.sampleRate} Hz, base latency ${c.baseLatency}, ${navigator.userAgent}`)
      }
    }, 30)
  }
  c.addEventListener('statechange', run)
  run()
}

let live: Sampler | null = null
let loading: Promise<Sampler | null> | null = null
/** The Tone.js voices of the live audio context, once the library has loaded and while it works. */
export const toneSynth = () => (broken ? null : live)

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
      selfTest(MonoSynth, context, c)
    } catch (e) {
      console.warn('A library instrument (Tone.js) is not available, using the built-in sound.', e)
    }
    return live
  })())
}

/** Tone.js voices inside the engine's own offline render: every note is scheduled before the render starts. */
export async function offlineTone(c: OfflineAudioContext, notes: SampledNote[]): Promise<Sampler['route']> {
  if (!live || broken) throw new Error('Tone.js has not loaded') // also keeps the export on the sound the learner heard
  const [, , { OfflineContext }, { MonoSynth }] = await lib()
  const v = voices(MonoSynth, new OfflineContext(c as never))
  return (ch, to) => {
    const un = v.route(ch, to)
    for (const n of notes) if (n.ch === ch) v.note(n.ch, n.kind, n.pitch, n.vel, n.t, n.dur, n.patch)
    return un
  }
}

// These modules hold the audio context and the loaded instruments. A hot update would leave the page with two copies
// of that state (seen: a silent instrument until the next reload), so a change here reloads the page in development.
if (import.meta.hot) import.meta.hot.accept(() => location.reload())
