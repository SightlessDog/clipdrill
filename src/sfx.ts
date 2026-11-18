// Reward sounds: short synthesized chimes for collected XP. No files, no library.
// They play on the simulator's audio context but not through its mixer, so the learner's faders, the Main limiter
// and the voice-over ducking leave them alone, and they are never part of an export.
import { audio } from './daw/audio.ts'
import { XP_LAND_MS } from './pages/XpBurst.tsx'

/** Overall level of the reward sounds (0..1). Kept low: they sit on top of the learner's music. Tune by ear. */
const LEVEL = 0.16

// C major, high: C6 E6 G6 C7 E7 G7. The course's material is in A minor and C major, where these notes fit.
const C6 = 1046.5, E6 = 1318.5, G6 = 1568, C7 = 2093, E7 = 2637, G7 = 3136

/** One bell-like blip: a sine with a quieter octave above it, a fast attack and an exponential fall. */
function blip(c: AudioContext, out: AudioNode, freq: number, t: number, decay: number, amp: number) {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(amp, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
  for (const [mul, level] of [[1, 1], [2, 0.3]] as const) {
    const o = c.createOscillator(), og = c.createGain()
    o.type = 'sine'; o.frequency.value = freq * mul; og.gain.value = level
    o.connect(og).connect(g); o.start(t); o.stop(t + decay + 0.02)
  }
  g.connect(out)
}

export type Reward = 'step' | 'lesson' | 'level'

/**
 * Play the sound for collected XP. 'step': three quick notes as the sparkles burst, one more when the dots land on
 * the counter. 'lesson': a longer rising run for a finished lesson. 'level': the run with a held chord on top.
 */
export function rewardSound(kind: Reward) {
  let c: AudioContext
  try { c = audio(); void c.resume() } catch { return } // no audio in this browser: the animation is enough
  const out = c.createGain()
  out.gain.value = LEVEL
  out.connect(c.destination)
  const t = c.currentTime + 0.02, land = t + XP_LAND_MS / 1000
  if (kind === 'step') {
    [E6, G6, C7].forEach((f, i) => blip(c, out, f, t + i * 0.055, 0.16, 0.7))
    blip(c, out, E7, land, 0.32, 0.9)
  } else {
    [C6, E6, G6, C7, E7].forEach((f, i) => blip(c, out, f, t + i * 0.07, 0.22, 0.7))
    const top = kind === 'level' ? [C7, E7, G7] : [C7, G7]
    top.forEach(f => blip(c, out, f, land, kind === 'level' ? 1.1 : 0.6, 0.6))
    if (kind === 'level') [G6, C7, E7, G7].forEach((f, i) => blip(c, out, f, land + 0.16 + i * 0.06, 0.5, 0.5))
  }
  setTimeout(() => out.disconnect(), 2500)
}
