// Web Audio engine. It synthesizes its sounds; a library instrument (sampler.ts, tonejs.ts) takes over a track kind once it has loaded.
import { CLAP, HAT, HIGH_CONGA, KICK, LOW_CONGA, OPEN_HAT, SHAKER, SIDE_STICK, SNARE, STEPS_PER_BAR, TAMBOURINE, analogClip, deviceAt, isKit, synthOf, volumeAt, type DawState, type Device, type Kind } from './model.ts'
import { loadSampler, offlineSampler, sampled, sampler, type Patch, type SampledNote } from './sampler.ts'
import { loadTone, offlineTone, toned, toneSynth } from './tonejs.ts'

/** Library instruments. Each takes the track kinds it has a sound for; every other kind keeps the built-in sound. */
const SOURCES = [
  { has: sampled, live: sampler, load: loadSampler, offline: offlineSampler },
  { has: toned, live: toneSynth, load: loadTone, offline: offlineTone },
]

let ctx: AudioContext | null = null
export const audio = () => (ctx ??= new AudioContext())

// Every engine plays into one bus, so voice-over can duck all simulator sound at once.
let busNode: GainNode | null = null
function bus() {
  const c = audio()
  if (!busNode) { busNode = c.createGain(); busNode.connect(c.destination) }
  return busNode
}
export function duck(on: boolean) {
  if (ctx) bus().gain.setTargetAtTime(on ? 0.25 : 1, ctx.currentTime, 0.08)
}

let noiseBuf: AudioBuffer | null = null
function noise(c: BaseAudioContext) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = c.createBufferSource()
  src.buffer = noiseBuf
  return src
}

function env(c: BaseAudioContext, t: number, peak: number, decay: number, attack = 0.002) {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  return g
}

function drum(c: BaseAudioContext, out: AudioNode, pitch: number, t: number, amp: number) {
  if (amp <= 0) return
  if (pitch === KICK) {
    // Fast beater, then a low body. A quiet second harmonic carries the hit on small speakers.
    for (const [ratio, level, tail] of [[1, 0.84, 0.39], [2, 0.16, 0.16]]) {
      const o = c.createOscillator(), g = c.createGain()
      o.frequency.setValueAtTime(190 * ratio, t)
      o.frequency.exponentialRampToValueAtTime(69 * ratio, t + 0.026)
      o.frequency.exponentialRampToValueAtTime(50 * ratio, t + 0.12)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(amp * level, t + 0.002)
      g.gain.exponentialRampToValueAtTime(amp * level * 0.45, t + tail * 0.26)
      g.gain.exponentialRampToValueAtTime(0.0001, t + tail)
      o.connect(g).connect(out); o.start(t); o.stop(t + tail)
    }
    return
  }
  if (pitch === HIGH_CONGA || pitch === LOW_CONGA) {
    // A struck skin: a sine that falls a little in pitch.
    const o = c.createOscillator(), low = pitch === LOW_CONGA, f = low ? 190 : 290, g = env(c, t, amp * 0.8, low ? 0.22 : 0.16)
    o.frequency.setValueAtTime(f * 1.25, t)
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03)
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.3)
    return
  }
  if (pitch === CLAP) {
    // Hands do not all strike at once. Three small bursts lead into a wider tail.
    const n = noise(c), f = c.createBiquadFilter(), g = c.createGain()
    f.type = 'bandpass'; f.frequency.value = 1450; f.Q.value = 0.8
    for (const [delay, level] of [[0, 0.65], [0.011, 0.48], [0.022, 0.55], [0.034, 0.42]]) {
      g.gain.setValueAtTime(0, t + delay)
      g.gain.linearRampToValueAtTime(amp * level, t + delay + 0.001)
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + (delay < 0.03 ? 0.011 : 0.28))
    }
    n.connect(f).connect(g).connect(out)
    n.start(t, Math.random() * 0.5); n.stop(t + 0.32)
    return
  }
  if (pitch === SNARE) {
    const o = c.createOscillator(), og = env(c, t, amp * 0.5, 0.1)
    o.type = 'triangle'; o.frequency.setValueAtTime(190, t)
    o.connect(og).connect(out); o.start(t); o.stop(t + 0.15)
  }
  const n = noise(c), f = c.createBiquadFilter()
  const cfg: Record<number, [type: BiquadFilterType, freq: number, decay: number, gain: number, attack?: number]> = {
    [SNARE]: ['highpass', 1200, 0.18, 0.6],
    [HAT]: ['highpass', 6800, 0.09, 0.29],
    [OPEN_HAT]: ['highpass', 6500, 0.48, 0.23],
    [SHAKER]: ['bandpass', 6000, 0.07, 0.5, 0.02],
    [TAMBOURINE]: ['highpass', 9000, 0.16, 0.3],
    [SIDE_STICK]: ['bandpass', 1800, 0.03, 0.9],
  }
  const [type, freq, decay, gain, attack] = cfg[pitch] ?? cfg[HAT]
  f.type = type; f.frequency.value = freq
  const g = env(c, t, amp * gain, decay, attack)
  n.connect(f).connect(g).connect(out)
  n.start(t, Math.random() * 0.5); n.stop(t + decay + 0.05)
}

const hz = (p: number) => 440 * 2 ** ((p - 69) / 12)

function tone(c: BaseAudioContext, out: AudioNode, kind: Kind, pitch: number, t: number, dur: number, amp: number) {
  if (kind === 'pluck') {
    // A struck tine: a sine that dies away by itself, with a short overtone on the attack.
    for (const [ratio, level, decay] of [[1, 0.4, 0.5], [3, 0.1, 0.08]]) {
      const o = c.createOscillator(), g = env(c, t, amp * level, decay)
      o.frequency.value = hz(pitch) * ratio
      o.connect(g).connect(out); o.start(t); o.stop(t + decay + 0.05)
    }
    return
  }
  if (kind === 'keys') {
    // A soft key strike. Upper partials fade sooner than the fundamental.
    for (const [ratio, level, decay] of [[1, 0.24, 1.7], [2.002, 0.095, 0.7], [3.007, 0.035, 0.28]]) {
      const o = c.createOscillator(), g = c.createGain()
      o.frequency.value = hz(pitch) * ratio
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(amp * level, t + 0.004)
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, amp * level * Math.exp(-dur / decay)), t + dur)
      g.gain.setTargetAtTime(0, t + dur, 0.065)
      o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.55)
    }
    return
  }
  // Strings swell in and fade out slowly; the oscillators run until the fade is over.
  const strings = kind === 'strings', tail = strings ? 1 : 0.4
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  // A straight line for the swell: an exponential one from near silence would stay inaudible for half of its time.
  if (strings) g.gain.linearRampToValueAtTime(amp * 0.12, t + Math.min(0.25, dur))
  else g.gain.exponentialRampToValueAtTime(amp * (kind === 'bass' ? 0.5 : 0.22), t + 0.008)
  g.gain.setTargetAtTime(0.0001, t + dur, strings ? 0.12 : 0.06)
  if (kind === 'bass') {
    const o = c.createOscillator(), f = c.createBiquadFilter()
    o.type = 'sawtooth'; o.frequency.value = hz(pitch)
    f.type = 'lowpass'; f.Q.value = 0.9
    f.frequency.setValueAtTime(880, t); f.frequency.exponentialRampToValueAtTime(240, t + 0.14)
    o.connect(f).connect(g); o.start(t); o.stop(t + dur + 0.4)
  } else {
    // Strings: two detuned saws behind a low-pass. Every other kind: a soft keyboard tone.
    let into: AudioNode = g
    if (strings) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; f.connect(g); into = f }
    for (const [type, detune] of strings ? ([['sawtooth', -8], ['sawtooth', 8]] as const) : ([['triangle', -6], ['sine', 7]] as const)) {
      const o = c.createOscillator()
      o.type = type; o.frequency.value = hz(pitch); o.detune.value = detune
      o.connect(into); o.start(t); o.stop(t + dur + tail)
    }
  }
  g.connect(out)
}

function impulse(c: BaseAudioContext, seconds: number) {
  const len = Math.max(1, Math.floor(c.sampleRate * seconds))
  const b = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
  }
  return b
}

/** `when`: the context time the settings apply from (now for the live engine, the step's time in an offline render). */
interface DeviceNodes {
  in: AudioNode; out: AudioNode; update(d: Device, tempo: number, when: number): void
  /** External sidechain: the source track played a sound of `level` (0..1) at time `t`. */
  duck?(d: Device, t: number, level: number): void
  /** Stop what runs on its own (an LFO), when the live engine drops the device. */
  dispose?(): void
}

const db = (v: number) => 10 ** (v / 20)
// The shaper's table covers inputs up to SAT_SPAN times full scale, so a driven signal still lands on the curve.
const SAT_SPAN = 8
let satCurve: Float32Array<ArrayBuffer> | null = null

/**
 * Mono or stereo in, always stereo out, as loud as the input itself is on the track. The track's pan node plays a
 * signal that arrives on one channel 3 dB quieter than the same signal on two equal channels (measured in
 * scripts/e2e/devices.mjs), so a device that always puts out two channels would make a mono instrument 3 dB louder.
 * A channel splitter fills the missing channel of a mono input with silence, and that tells the two cases apart:
 * left = L - k R + k r and right = (1 - k) R + k r, where L and R are the input mixed up to stereo, r is the
 * splitter's second channel and k = 1 - 1 / sqrt(2). Stereo in: left = L, right = R. Mono in: both are the input / sqrt(2).
 */
function stereo(c: BaseAudioContext): { in: AudioNode; out: AudioNode } {
  const input = c.createGain(), up = c.createGain(), mixed = c.createChannelSplitter(2), raw = c.createChannelSplitter(2), out = c.createChannelMerger(2)
  const k = 1 - Math.SQRT1_2, minus = c.createGain(), rest = c.createGain(), fill = c.createGain()
  up.channelCount = 2; up.channelCountMode = 'explicit'
  minus.gain.value = -k; rest.gain.value = 1 - k; fill.gain.value = k
  input.connect(up).connect(mixed); input.connect(raw)
  mixed.connect(out, 0, 0); mixed.connect(minus, 1).connect(out, 0, 0); mixed.connect(rest, 1).connect(out, 0, 1)
  raw.connect(fill, 1); fill.connect(out, 0, 0); fill.connect(out, 0, 1)
  return { in: input, out }
}

function buildDevice(c: BaseAudioContext, d: Device): DeviceNodes {
  if (d.type === 'Auto Filter') {
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    return { in: f, out: f, update: (d, _, when) => { f.frequency.setTargetAtTime(d.p.freq, when, 0.02); f.Q.setValueAtTime(0.7 + d.p.res * 14, when) } }
  }
  if (d.type === 'Compressor') {
    const k = c.createDynamicsCompressor()
    // ponytail: the Web Audio compressor has no sidechain input. With an external source the gain is turned down by
    // the amount a compressor would apply to a signal of the trigger's level, then released. Real detection needs an AudioWorklet.
    const duck = c.createGain()
    k.connect(duck)
    return {
      in: k, out: duck,
      update: (d, _, when) => {
        const ext = d.p.sc >= 0
        k.threshold.setValueAtTime(ext ? 0 : d.p.threshold, when); k.ratio.setValueAtTime(ext ? 1 : d.p.ratio, when)
      },
      duck: (d, t, level) => {
        const over = 20 * Math.log10(Math.max(level, 0.001)) - d.p.threshold
        if (over <= 0) return
        duck.gain.setTargetAtTime(10 ** ((-over * (1 - 1 / d.p.ratio)) / 20), t, 0.004)
        duck.gain.setTargetAtTime(1, t + 0.05, 0.08)
      },
    }
  }
  if (d.type === 'EQ Eight') {
    const cut = c.createBiquadFilter(), peak = c.createBiquadFilter()
    cut.type = 'highpass'; peak.type = 'peaking'; peak.Q.value = 1.2
    cut.connect(peak)
    return { in: cut, out: peak, update: (d, _, when) => { cut.frequency.setTargetAtTime(d.p.lowcut, when, 0.02); peak.frequency.setTargetAtTime(d.p.freq, when, 0.02); peak.gain.setTargetAtTime(d.p.gain, when, 0.02) } }
  }
  if (d.type === 'Delay') {
    const input = c.createGain(), out = c.createGain(), dry = c.createGain(), wet = c.createGain(), line = c.createDelay(5), fb = c.createGain()
    input.connect(dry).connect(out)
    input.connect(line).connect(wet).connect(out)
    line.connect(fb).connect(line)
    return {
      in: input, out,
      update: (d, tempo, when) => {
        line.delayTime.setTargetAtTime((Math.round(d.p.time) * 60) / tempo / 4, when, 0.05)
        fb.gain.setValueAtTime(d.p.feedback, when); dry.gain.setValueAtTime(1 - d.p.mix, when); wet.gain.setValueAtTime(d.p.mix, when)
      },
    }
  }
  if (d.type === 'Saturator') {
    // Manual, Saturator: Drive is "the gain applied to the input signal before it is processed", Output "attenuates the
    // signal level of Saturator's final output", Dry/Wet "sets the balance between dry and processed signals".
    // ponytail: no oversampling, so hard drive on high notes aliases (Live has a Hi-Quality mode). Oversampling in a
    // WaveShaperNode delays the wet signal, which would comb against the dry one.
    const input = c.createGain(), out = c.createGain(), dry = c.createGain(), wet = c.createGain(), drive = c.createGain(), shaper = c.createWaveShaper()
    satCurve ??= Float32Array.from({ length: 4097 }, (_, i) => analogClip(SAT_SPAN * (i / 2048 - 1)))
    shaper.curve = satCurve
    input.connect(dry).connect(out)
    input.connect(drive).connect(shaper).connect(wet).connect(out)
    const set = (d: Device, to: (p: AudioParam, v: number) => void) => { to(drive.gain, db(d.p.drive) / SAT_SPAN); to(wet.gain, d.p.satwet); to(dry.gain, 1 - d.p.satwet); to(out.gain, db(d.p.output)) }
    set(d, (p, v) => { p.value = v })
    return { in: input, out, update: (d, _, when) => set(d, (p, v) => p.setTargetAtTime(v, when, 0.01)) }
  }
  if (d.type === 'Chorus-Ensemble') {
    // Manual, Chorus-Ensemble: "Chorus mode creates a thickened sound by adding two time-modulated delayed signals to
    // the input." Rate "sets the modulation rate in Hertz", Amount "adjusts the amplitude of the modulation signals
    // that affects delay times". The delay times and the depth are our choice, and so is the placing of the two
    // delayed signals: one on the left, one on the right, moving in opposite directions.
    const input = stereo(c), out = c.createGain(), dry = c.createGain(), wet = c.createGain(), mono = c.createGain(), sides = c.createChannelMerger(2), lfo = c.createOscillator()
    mono.channelCount = 1; mono.channelCountMode = 'explicit'
    input.out.connect(dry).connect(out)
    input.out.connect(mono)
    const depths = [1, -1].map((dir, side) => {
      const line = c.createDelay(0.05), depth = c.createGain()
      line.delayTime.value = 0.011 + side * 0.005
      lfo.connect(depth).connect(line.delayTime)
      mono.connect(line).connect(sides, 0, side)
      return { gain: depth.gain, dir }
    })
    sides.connect(wet).connect(out)
    // Equal power: the delayed copies do not add up with the dry signal like identical ones, so a linear mix would sound quieter.
    const set = (d: Device, to: (p: AudioParam, v: number) => void) => {
      to(lfo.frequency, d.p.rate); to(dry.gain, Math.cos((d.p.chowet * Math.PI) / 2)); to(wet.gain, Math.sin((d.p.chowet * Math.PI) / 2))
      for (const x of depths) to(x.gain, x.dir * d.p.amount * 0.004)
    }
    set(d, (p, v) => { p.value = v })
    lfo.start() // from the start of an offline render, or from now in the live engine
    return { in: input.in, out, update: (d, _, when) => set(d, (p, v) => p.setTargetAtTime(v, when, 0.02)), dispose: () => lfo.stop() }
  }
  if (d.type === 'Utility') {
    // Manual, Utility: Width "0% yields a mono signal whereas values above 100% create a widened stereo panorama";
    // "The Gain control adjusts the level of the input signal". Width scales the side signal (left minus right):
    // each output is its own channel times (1 + w) / 2 plus the other one times (1 - w) / 2.
    const input = stereo(c), split = c.createChannelSplitter(2), merge = c.createChannelMerger(2), out = c.createGain()
    input.out.connect(split)
    const own = [0, 1].map(ch => { const g = c.createGain(); split.connect(g, ch); g.connect(merge, 0, ch); return g.gain })
    const other = [0, 1].map(ch => { const g = c.createGain(); split.connect(g, 1 - ch); g.connect(merge, 0, ch); return g.gain })
    merge.connect(out)
    const set = (d: Device, to: (p: AudioParam, v: number) => void) => {
      to(out.gain, d.p.utilgain <= -60 ? 0 : db(d.p.utilgain))
      for (const p of own) to(p, (1 + d.p.width) / 2)
      for (const p of other) to(p, (1 - d.p.width) / 2)
    }
    set(d, (p, v) => { p.value = v })
    return { in: input.in, out, update: (d, _, when) => set(d, (p, v) => p.setTargetAtTime(v, when, 0.01)) }
  }
  const input = c.createGain(), out = c.createGain(), dry = c.createGain(), wet = c.createGain(), conv = c.createConvolver()
  let decay = -1
  input.connect(dry).connect(out)
  input.connect(conv).connect(wet).connect(out)
  return {
    in: input, out,
    update: (d, _, when) => {
      if (d.p.decay !== decay) { decay = d.p.decay; conv.buffer = impulse(c, decay) }
      dry.gain.setValueAtTime(1 - d.p.mix, when); wet.gain.setValueAtTime(d.p.mix * 1.6, when)
    },
  }
}

/** Safety limiter on the Main output: loud mixes get squeezed, not cut off into digital distortion.
 *  Live has none by default; the browser would clip hard, and so would an exported file. */
function limiter(c: BaseAudioContext) {
  const k = c.createDynamicsCompressor()
  k.threshold.value = -4; k.knee.value = 4; k.ratio.value = 20; k.attack.value = 0.002; k.release.value = 0.12
  return k
}

interface Strip { input: GainNode; vol: GainNode; pan: StereoPannerNode; meter: AnalyserNode; shape: string; devices: DeviceNodes[]; unroute: (undefined | (() => void))[] }
type Channel = Pick<Strip, 'input' | 'vol' | 'devices'>

/** Volume and device settings of one track at song position `at` (in steps). While the song runs, automated controls take their envelope's value. */
function levels(s: DawState, i: number, st: Channel, at: number, when: number, running: boolean) {
  const tr = s.tracks[i]
  const auto = running && Object.keys(s.auto[i]).length > 0
  tr.devices.filter(d => d.on).forEach((d, j) => st.devices[j]?.update(auto ? deviceAt(s, i, d, at) : d, s.tempo, when))
  const audible = !tr.mute && (!s.tracks.some(t => t.solo) || tr.solo)
  const gain = audible ? 10 ** ((auto ? volumeAt(s, i, at) : tr.volume) / 20) : 0
  // The first sample of an export must already respect mute, solo and fader positions.
  if (when === 0) st.vol.gain.setValueAtTime(gain, 0)
  else st.vol.gain.setTargetAtTime(gain, when, 0.01)
}

/** How loud a sidechain hears one note, 0..1: an estimate from the track kind and the row, not a measurement of the signal. */
const trigger = (kind: Kind, pitch: number) =>
  kind === 'strings' ? 0.25 : !isKit(kind) ? 0.4 : pitch === KICK ? 1 : [HAT, OPEN_HAT, SHAKER, TAMBOURINE].includes(pitch) ? 0.15 : 0.5

/** Plays one note of track `i` on a library instrument. False: none took it, so the built-in sound plays. */
type Sample = (i: number, kind: Kind, pitch: number, vel: number, t: number, dur: number, patch: Patch | null) => boolean
const midiVel = (v: number) => Math.max(1, Math.min(127, Math.round(v)))

/**
 * Start every note of one 16th step at context time `t`. `sample` gets each pitched note first.
 * `step` counts the steps since playback started: Session clips loop on it. `at` is the song position: the Arrangement
 * and automation read it. The two differ by the insert marker and by every jump of the Arrangement Loop.
 */
function playStep(c: BaseAudioContext, s: DawState, strips: Channel[], step: number, at: number, t: number, stepDur: number, sample?: Sample) {
  s.tracks.forEach((tr, i) => {
    const slot = s.playingSlot[i], st = strips[i]
    if (!st) return
    if (Object.keys(s.auto[i]).length) levels(s, i, st, at, t, true)
    // A track plays its Session clip, or, when the Session has not taken it over, the Arrangement at the song position.
    const arr = slot === null && !s.over[i] ? s.arr[i].find(e => at >= e.start && at < e.start + e.len) : undefined
    const clip = arr ? arr.clip : slot === null ? null : tr.clips[slot]
    if (!clip) return
    const pos = (arr ? at - arr.start : step) % (clip.bars * STEPS_PER_BAR)
    let loud = 0 // loudest sound this track starts on this step: what a sidechain listening to it reacts to
    for (const n of clip.notes) {
      if (n.step !== pos) continue
      const amp = n.vel / 127
      if (sample?.(i, tr.kind, n.pitch, midiVel(n.vel), t, n.len * stepDur, synthOf(tr))) { /* a library instrument plays it */ }
      else if (isKit(tr.kind)) drum(c, st.input, n.pitch, t, amp)
      else tone(c, st.input, tr.kind, n.pitch, t, n.len * stepDur, amp)
      loud = Math.max(loud, amp * trigger(tr.kind, n.pitch))
    }
    if (loud) s.tracks.forEach((other, j) => other.devices.filter(d => d.on).forEach((d, k) => {
      if (j !== i && d.type === 'Compressor' && Math.round(d.p.sc) === i) strips[j]?.devices[k]?.duck?.(d, t, loud)
    }))
  })
}

// The sampler has 16 channels and a set has up to 8 tracks, so two engines at a time can have library instruments:
// the simulator's and one "hear the target" audition. A third engine at the same time plays the built-in sounds.
const freeBlocks = [0, 8]

// The lightweight pad games use the same kit for the target and answer, even after a Studio visit.
export type InstrumentMode = 'auto' | 'built-in'

export class Engine {
  private strips: Strip[] = []
  private base = freeBlocks.shift() ?? -1
  private warmed = false
  private master: GainNode
  private timer = 0
  private nextTime = 0
  private step = 0 // steps scheduled since playback started
  private at = 0 // song position of the next step to schedule
  private insert = 0 // the insert marker playback last started or jumped to
  // Where the song position left the straight line `step + off`: at the start and at every jump. Steps are scheduled a
  // little ahead of time, so the playhead reads the entry that holds for the step that sounds now.
  private jumps = [{ step: 0, off: 0 }]
  private startTime = 0
  private wasPlaying = false
  private get: () => DawState

  private instruments: InstrumentMode
  constructor(get: () => DawState, instruments: InstrumentMode = 'auto') {
    this.instruments = instruments
    this.get = get
    const c = audio()
    this.master = c.createGain()
    this.master.gain.value = 0.8
    this.master.connect(limiter(c)).connect(bus())
    this.timer = window.setInterval(() => this.tick(), 25)
  }

  /**
   * Start loading the library instruments (several MB, once per page). The simulator and an audition call this.
   * An engine without a simulator around it (the drum machine on the landing page) never does: it has only drums.
   */
  warm() {
    if (this.instruments === 'built-in' || this.warmed || this.base < 0) return
    this.warmed = true
    for (const src of SOURCES) void src.load(audio()).then(() => this.route())
  }

  /**
   * Connect every loaded library instrument to the input of every track. Only while the engine is stopped:
   * an instrument that finishes loading in the middle of a song takes over at the next start, not mid-phrase.
   */
  private route() {
    if (this.instruments === 'built-in' || !this.timer || this.base < 0 || this.wasPlaying) return
    SOURCES.forEach((src, k) => {
      const inst = src.live()
      if (inst) this.strips.forEach((st, i) => { st.unroute[k] ??= inst.route(this.base + i, st.input) })
    })
  }

  /** Play a note of track `i` on the library instrument of its kind, when that is connected to the track. */
  private sample: Sample = (i, kind, ...note) => {
    const k = SOURCES.findIndex(src => src.has(kind)), inst = SOURCES[k]?.live()
    if (!inst || !this.strips[i]?.unroute[k]) return false
    inst.note(this.base + i, kind, ...note)
    return true
  }

  /** Current 16th-step position for playhead drawing, or -1 when stopped. */
  position(): number {
    if (!this.wasPlaying || !ctx) return -1
    const stepDur = 60 / this.get().tempo / 4
    return Math.max(0, Math.floor((ctx.currentTime - this.startTime) / stepDur))
  }

  /** Song position in steps of the step that sounds now, or -1 when stopped. With the Arrangement Loop on it stays inside the loop. */
  song(): number {
    const p = this.position()
    if (p < 0) return -1
    let off = this.jumps[0].off
    for (const j of this.jumps) if (j.step <= p) off = j.off
    return p + off
  }

  private jump(at: number) {
    this.at = at
    this.jumps.push({ step: this.step, off: at - this.step })
    if (this.jumps.length > 8) this.jumps.shift()
  }

  /**
   * Count `n` steps on. Manual, Arrangement View, "The Arrangement Loop": "To repeatedly play a section of the
   * Arrangement, activate the Arrangement Loop". When the song position reaches the loop's end, the next step is the
   * loop's start: the step after the last one of the loop is scheduled one step later on the same clock, so there is
   * no gap and no step plays twice. Session clips count `step` and keep their own loop.
   * The manual does not say what happens outside the brace. Here playback that is at or after the loop's end runs on
   * (it started there, or the brace was moved behind it), which is what we know from Live.
   * While Arrangement Record is on the loop is ignored: a recording is written along a song position that only moves
   * forward, so a stretch never ends before it starts. (Live records every pass of the loop; that is not built.)
   */
  private advance(s: DawState, n: number) {
    const before = this.at, end = s.loopStart + s.loopLen
    this.step += n
    this.at += n
    if (s.loop && !s.rec && before < end && this.at >= end) this.jump(s.loopStart + ((this.at - end) % s.loopLen))
  }

  /** Must be called whenever state changes (cheap when nothing structural changed). */
  sync(s: DawState) {
    const c = audio()
    s.tracks.forEach((tr, i) => {
      const shape = tr.devices.map(d => `${d.id}:${d.on}`).join(',')
      let st = this.strips[i]
      if (!st || st.shape !== shape) {
        if (st) { st.input.disconnect(); st.devices.forEach(d => { d.out.disconnect(); d.dispose?.() }) }
        const input = st?.input ?? c.createGain()
        const vol = st?.vol ?? c.createGain()
        const pan = st?.pan ?? (() => { const p = c.createStereoPanner(); vol.connect(p).connect(this.master); return p })()
        const meter = st?.meter ?? (() => { const m = c.createAnalyser(); m.fftSize = 512; pan.connect(m); return m })()
        const devices = tr.devices.filter(d => d.on).map(d => buildDevice(c, d))
        let node: AudioNode = input
        for (const d of devices) { node.connect(d.in); node = d.out }
        node.connect(vol)
        st = this.strips[i] = { input, vol, pan, meter, shape, devices, unroute: st?.unroute ?? [] }
      }
      levels(s, i, st, this.at, c.currentTime, s.playing)
      st.pan.pan.setTargetAtTime(tr.pan / 50, c.currentTime, 0.01)
    })
    // Channels of deleted tracks stay silent until a new track takes their place.
    this.strips.slice(s.tracks.length).forEach(st => st.vol.gain.setTargetAtTime(0, c.currentTime, 0.01))
    this.route()
    // A turned synth knob reaches the notes that ring now, not only the next ones.
    s.tracks.forEach((tr, i) => {
      const patch = synthOf(tr), k = SOURCES.findIndex(src => src.has(tr.kind))
      if (patch && this.strips[i]?.unroute[k]) SOURCES[k].live()?.tune?.(this.base + i, tr.kind, patch)
    })
    if (s.playing) c.resume()
  }

  private tick() {
    const s = this.get(), c = audio()
    if (!s.playing) {
      if (this.wasPlaying) { this.wasPlaying = false; this.route() }
      return
    }
    if (!this.wasPlaying) {
      this.wasPlaying = true
      this.step = 0
      this.at = this.insert = s.insert
      this.jumps = [{ step: 0, off: s.insert }]
      this.startTime = this.nextTime = c.currentTime + 0.06
    }
    // The insert marker moved while the song runs (a click in the scrub area "launches playback from that point"): go on from there.
    if (s.insert !== this.insert) this.jump(this.insert = s.insert)
    const stepDur = 60 / s.tempo / 4
    if (this.nextTime < c.currentTime) {
      const skip = Math.ceil((c.currentTime - this.nextTime) / stepDur)
      this.advance(s, skip)
      this.nextTime += skip * stepDur
    }
    while (this.nextTime < c.currentTime + 0.12) {
      this.play(s, this.step, this.at, this.nextTime, stepDur)
      this.advance(s, 1)
      this.nextTime += stepDur
    }
    // Keep position() consistent if tempo changes mid-play.
    this.startTime = this.nextTime - this.step * stepDur
  }

  private play(s: DawState, step: number, at: number, t: number, stepDur: number) {
    const c = audio()
    if (s.metronome && step % 4 === 0) {
      const o = c.createOscillator(), g = env(c, t, 0.25, 0.03)
      o.frequency.value = step % STEPS_PER_BAR === 0 ? 1760 : 1320
      o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.05)
    }
    playStep(c, s, this.strips, step, at, t, stepDur, this.sample)
  }

  private buf = new Float32Array(512)
  /** Post-fader peak level per track, 0..1, for the mixer meters. */
  level(t: number): number {
    const m = this.strips[t]?.meter
    if (!m) return 0
    m.getFloatTimeDomainData(this.buf)
    let peak = 0
    for (const v of this.buf) peak = Math.max(peak, Math.abs(v))
    return Math.min(1, peak)
  }

  /** Audition one note immediately (used when the learner clicks a cell). */
  preview(kind: Kind, t: number, pitch: number) {
    const c = audio()
    c.resume()
    const st = this.strips[t]
    if (!st) return
    const tr = this.get().tracks[t]
    const dur = kind === 'strings' ? 0.6 : 0.2 // strings swell in: a shorter note would hardly be heard
    if (this.sample(t, kind, pitch, 100, c.currentTime + 0.01, dur, tr ? synthOf(tr) : null)) { /* a library instrument plays it */ }
    else if (isKit(kind)) drum(c, st.input, pitch, c.currentTime + 0.01, 0.8)
    else tone(c, st.input, kind, pitch, c.currentTime + 0.01, dur, 0.8)
  }

  dispose() {
    if (!this.timer) return // an audition is disposed by its timer and again by its stop function: give the block back once
    clearInterval(this.timer)
    this.timer = 0
    if (this.base >= 0) freeBlocks.push(this.base)
    this.strips.forEach(st => { st.unroute.forEach(un => un?.()); st.devices.forEach(d => d.dispose?.()) })
    this.master.disconnect()
  }
}

/** Play a reference state for a few bars on its own engine (for "hear the target" and A/B questions). Returns a stop function. */
export function audition(state: DawState, bars = 2, instruments: InstrumentMode = 'auto'): () => void {
  const first = (i: number) => { const j = state.tracks[i].clips.findIndex(Boolean); return j < 0 ? null : j }
  const s: DawState = { ...state, playing: true, metronome: false, playingSlot: state.tracks.map((_, i) => state.playingSlot[i] ?? first(i)) }
  const e = new Engine(() => s, instruments)
  e.warm()
  e.sync(s)
  const t = window.setTimeout(() => e.dispose(), (bars * 4 * 60000) / s.tempo + 200)
  return () => { clearTimeout(t); e.dispose() }
}

/**
 * Render the song to audio, faster than real time: what Live's Export Audio/Video does for the Main track
 * (manual, Managing Files and Sets: "The post-fader signal at the Main track's output").
 * The Arrangement Loop is ignored: the song is rendered once from bar 1 over `bars` bars, the range the export dialog
 * shows as Render Start and Render Length. (The manual names these two fields; it does not say that they follow the loop.)
 */
export async function render(state: DawState, bars: number, requireLibrary = false): Promise<AudioBuffer> {
  // A graded reference export must use the same instruments even on a cold page.
  if (requireLibrary) {
    const ready = await Promise.all(SOURCES.map(src => src.load(audio())))
    if (!ready.every(Boolean) || state.tracks.some(tr => !SOURCES.some(src => src.has(tr.kind)))) {
      throw new Error('Reference instruments unavailable')
    }
  }
  const s: DawState = { ...state, playing: true, insert: 0, metronome: false }
  const rate = 44100, stepDur = 60 / s.tempo / 4, steps = bars * STEPS_PER_BAR
  const c = new OfflineAudioContext(2, Math.ceil(steps * stepDur * rate), rate)
  const master = c.createGain()
  master.gain.value = 0.8
  master.connect(limiter(c)).connect(c.destination)
  const strips = s.tracks.map((tr, i): Channel => {
    const input = c.createGain(), vol = c.createGain(), pan = c.createStereoPanner(), devices = tr.devices.filter(d => d.on).map(d => buildDevice(c, d))
    let node: AudioNode = input
    for (const d of devices) { node.connect(d.in); node = d.out }
    node.connect(vol).connect(pan).connect(master)
    pan.pan.value = tr.pan / 50
    const st = { input, vol, devices }
    levels(s, i, st, 0, 0, true)
    return st
  })
  // Notes for library instruments are collected first: an offline instrument needs all of them before the render starts.
  const notes: SampledNote[] = []
  for (let step = 0; step < steps; step++) {
    playStep(c, s, strips, step, step, step * stepDur, stepDur, (ch, kind, pitch, vel, t, dur, patch) => SOURCES.some(src => src.has(kind)) && notes.push({ ch, kind, pitch, vel, t, dur, patch }) > 0)
  }
  for (const src of SOURCES) {
    const mine = notes.filter(n => src.has(n.kind))
    if (!mine.length) continue
    try {
      const route = await src.offline(c, mine, s.tempo)
      for (const ch of new Set(mine.map(n => n.ch))) route(ch, strips[ch].input)
    } catch (e) {
      if (requireLibrary) throw e
      console.warn('A library instrument is not available for the export, using the built-in sound.', e)
      for (const n of mine) isKit(n.kind) ? drum(c, strips[n.ch].input, n.pitch, n.t, n.vel / 127) : tone(c, strips[n.ch].input, n.kind, n.pitch, n.t, n.dur, n.vel / 127)
    }
  }
  return c.startRendering()
}

/** 16-bit PCM WAV file from an audio buffer. `normalize` raises the loudest sample to full scale. */
export function wav(buf: AudioBuffer, normalize: boolean): Blob {
  const ch = [0, 1].map(i => buf.getChannelData(Math.min(i, buf.numberOfChannels - 1))), n = buf.length
  let peak = 0
  for (const d of ch) for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]))
  const gain = normalize && peak > 0 ? 0.98 / peak : 1
  const v = new DataView(new ArrayBuffer(44 + n * 4))
  const str = (at: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(at + i, t.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true)
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true)
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) v.setInt16(44 + i * 4 + k * 2, Math.max(-1, Math.min(1, ch[k][i] * gain)) * 32767, true)
  return new Blob([v], { type: 'audio/wav' })
}

// These modules hold the audio context and the loaded instruments. A hot update would leave the page with two copies
// of that state (seen: a silent instrument until the next reload), so a change here reloads the page in development.
if (import.meta.hot) import.meta.hot.accept(() => location.reload())
