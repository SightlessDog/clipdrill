import {
  CLAP, HAT, HIGH_CONGA, KICK, LOW_CONGA, OPEN_HAT, SHAKER, SIDE_STICK, TAMBOURINE, initialState, reduce, steps,
  type Action, type Clip, type DawState, type Device, type Kind, type Note, type Track,
} from '../daw/model.ts'

/** A UI element to point at: its `data-t` id, optionally with the action label shown next to it. */
export type Target = string | [id: string, label: string]

// `log` holds only actions taken since the current step became active.
export interface Step {
  text: string
  hint: string
  check: (s: DawState, log: string[]) => boolean
  /** Where the guide points for this step. Recomputed on every state change. Leave out for ear drills. */
  at?: (s: DawState) => Target[]
  /** One or two sentences on the musical reason. Always shown under the task. */
  why?: string
  /** Reference sound for "rebuild by ear" steps. The learner hears it with one button, the state is never shown. */
  target?: () => DawState
  /** Listening question: each option is a state the learner can audition (A, B, C...). Check with `answered(log, 'b')`. */
  quiz?: (() => DawState)[]
  /** Live feedback for open tasks, e.g. "Kick: 3 of 4 hits match". Shown under the task. */
  progress?: (s: DawState) => string
}
export interface Lesson {
  id: string; title: string; blurb: string; setup?: () => DawState; steps: Step[]
  /** Spoken and shown when the lesson opens: a welcome and what the lesson is for. Filled in from intros.ts. */
  intro?: string
  /** Shown at completion: the same skill, repeated in the real program. */
  inLive?: string[]
}
/** A reducer move for the solution replay in the test: an action, or a function of the state. */
export type Move = (Action & { via?: 'kbd' | 'mouse' }) | ((s: DawState) => Action & { via?: 'kbd' | 'mouse' })
export interface Module { n: string; title: string; free: boolean; lessons: Lesson[] }

export const n = (pitch: number, step: number, len = 1, vel = 100): Note => ({ pitch, step, len, vel })
export const clip = (name: string, notes: Note[], bars = 1): Clip => ({ name, bars, notes })
export const every = (pitch: number, list: number[], len = 1, vel = 100) => list.map(s => n(pitch, s, len, vel))

// ---- the course's music: C minor, 124 BPM, one chord per bar over four bars: Cm9, Abmaj9, Ebmaj9, Bbadd9 ----
// Nobody has heard these parts. They are written by the rules of harmony and groove and set by measured levels
// (scripts/e2e/music.mjs). Pitches are MIDI numbers; the simulator names 60 "C3".
export const TEMPO = 124
/** A clip from one list of notes per bar. */
export const bars = (name: string, list: Note[][]) => clip(name, list.flatMap((b, i) => b.map(x => ({ ...x, step: x.step + i * 16 }))), list.length)
const four = (vel: number) => every(KICK, [0, 4, 8, 12], 1, vel)

// Drums: kick on every beat, a softer clap on 2 and 4, closed hats on the offbeats with accents.
export const BEAT = clip('Beat', [...four(112), ...every(CLAP, [4, 12], 1, 84), n(HAT, 2, 1, 84), n(HAT, 6, 1, 70), n(HAT, 10, 1, 88), n(HAT, 14, 1, 74)])
/** The same beat as a machine plays it: every hat equally loud. For lessons where the learner fixes that. */
export const BEAT_FLAT = clip('Beat', [...four(112), ...every(CLAP, [4, 12], 1, 84), ...every(HAT, [2, 6, 10, 14])])
// The second beat: quiet 16th hats between the accents, and an open hat that lifts into the next bar.
export const BEAT_B = clip('Beat B', [...four(112), ...every(CLAP, [4, 12], 1, 86), n(HAT, 2, 1, 88), n(HAT, 6, 1, 74), n(HAT, 10, 1, 90),
  n(HAT, 3, 1, 44), n(HAT, 7, 1, 50), n(HAT, 11, 1, 44), n(HAT, 13, 1, 48), n(OPEN_HAT, 14, 1, 72)])

// Bass: the root, short on beat 1 under the kick, then between the beats, and an octave pickup into the next bar.
export const ROOTS = [36, 32, 39, 34] // C1, Ab0, Eb1, Bb0
const bassBar = (r: number, i: number) => [n(r, 0, 1, 92), n(r, 3, 2, 100), n(r, 6, 2, 96), n(r, 10, 2, 100), ...(i % 2 ? [n(r + 7, 12, 1, 72)] : []), n(r + 12, 14, 1, 80)]
export const BASS = bars('Bass', ROOTS.map(bassBar))
/** The first half of the progression (Cm, Ab) and the second (Eb, Bb), for sets with two scenes. */
export const BASS_A = bars('Bass', ROOTS.slice(0, 2).map(bassBar)), BASS_B = bars('Bass B', ROOTS.slice(2).map(bassBar))

// Piano: close voicings without the root, top line D, C, D, C. Held, with a softer push on the "and" of beat 3.
export const VOICINGS = [[63, 67, 70, 74], [63, 67, 70, 72], [65, 67, 70, 74], [62, 65, 70, 72]]
const keysBar = (v: number[]) => [...v.map((p, i) => n(p, 0, 10, [64, 60, 66, 74][i])), ...v.slice(1).map((p, i) => n(p, 10, 5, [50, 54, 62][i]))]
const stabBar = (v: number[]) => [...v.map((p, i) => n(p, 0, 2, [72, 68, 74, 84][i])), ...v.map((p, i) => n(p, 10, 2, [60, 58, 62, 70][i]))]
export const KEYS = bars('Chords', VOICINGS.map(keysBar))
export const KEYS_A = bars('Chords', VOICINGS.slice(0, 2).map(keysBar)), KEYS_B = bars('Chords', VOICINGS.slice(2).map(keysBar))
/** The same chords as short stabs: the gaps are what a delay fills. */
export const STABS = bars('Chords', VOICINGS.map(stabBar))
/** One bar for the lessons that name the chords: C minor, then F minor (Cm7 and Fm7 with C at the bottom). */
export const KEYS_CF = clip('Chords', [...[60, 63, 67, 70].map((p, i) => n(p, 0, 7, [62, 60, 64, 72][i])), ...[60, 63, 65, 68].map((p, i) => n(p, 8, 7, [62, 60, 64, 72][i]))])

// Kalimba: the hook, in C minor pentatonic. Bars 1 and 2 ask (G Bb C, then down from C), bar 3 repeats the question
// and climbs to Eb, bar 4 answers downwards to F and leaves the rest of the bar empty.
export const HOOK = [
  [n(79, 0, 2, 92), n(82, 3, 2, 74), n(84, 6, 3, 98), n(82, 11, 2, 70), n(79, 14, 2, 84)],
  [n(84, 0, 2, 94), n(82, 3, 2, 74), n(79, 6, 4, 90), n(77, 12, 1, 66), n(79, 14, 2, 78)],
  [n(79, 0, 2, 92), n(82, 3, 2, 74), n(84, 6, 3, 96), n(87, 10, 3, 102), n(84, 14, 2, 80)],
  [n(82, 0, 2, 92), n(79, 3, 2, 76), n(77, 6, 4, 88)],
]
export const KALIMBA = bars('Kalimba', HOOK), KALIMBA_A = bars('Kalimba', HOOK.slice(0, 2)), KALIMBA_B = bars('Kalimba', HOOK.slice(2))

// Strings: two long notes under the piano's level. Eb and G over the first two bars, then D and G, then D and F.
export const STRINGS_A = clip('Strings', [n(75, 0, 32, 56), n(79, 0, 32, 62)], 2)
export const STRINGS_B = clip('Strings', [n(74, 0, 16, 56), n(79, 0, 16, 60), n(74, 16, 16, 56), n(77, 16, 16, 60)], 2)
export const STRINGS = clip('Strings', [...STRINGS_A.notes, ...STRINGS_B.notes.map(x => ({ ...x, step: x.step + 32 }))], 4)

// Percussion: shaker 16ths with the offbeat 8ths accented, and a two-bar conga figure that stays off beats 2 and 4.
const shaker = Array.from({ length: 16 }, (_, s) => n(SHAKER, s, 1, s % 4 === 2 ? 76 : s % 4 === 0 ? 46 : 40))
export const SHAKE = clip('Shaker', shaker)
export const PERC = bars('Perc', [
  [...shaker, n(HIGH_CONGA, 3, 1, 70), n(HIGH_CONGA, 6, 1, 60), n(LOW_CONGA, 10, 1, 78), n(HIGH_CONGA, 11, 1, 52), n(TAMBOURINE, 12, 1, 44), n(SIDE_STICK, 14, 1, 60)],
  [...shaker, n(HIGH_CONGA, 3, 1, 70), n(LOW_CONGA, 7, 1, 66), n(SIDE_STICK, 9, 1, 56), n(HIGH_CONGA, 10, 1, 72), n(TAMBOURINE, 12, 1, 44), n(LOW_CONGA, 14, 1, 80), n(HIGH_CONGA, 15, 1, 54)],
])

/** Build a state with clips placed at [track, slot]. The tempo is the course's unless the patch sets one. */
export function rig(clips: [number, number, Clip][], patch: Partial<DawState> = {}): () => DawState {
  return () => {
    const s = initialState()
    for (const [t, slot, c] of clips) s.tracks[t].clips[slot] = structuredClone(c)
    return { ...s, tempo: TEMPO, ...patch }
  }
}

/** Fader (dB) and pan per instrument, set so that the full band stays under the Main limiter (measured in scripts/e2e/music.mjs). */
export const LEVELS: Record<Kind, [volume: number, pan: number]> = { drums: [-4, 0], bass: [-9, 0], keys: [-7, 0], synth: [-8, 0], perc: [-10, 18], pluck: [-1, -14], strings: [-6, 8] }
const echo = (id: number): Device[] => [
  { id, type: 'Delay', on: true, p: { time: 3, feedback: 0.4, mix: 0.25 } },
  { id: id + 1, type: 'Reverb', on: true, p: { decay: 2.2, mix: 0.2 } },
]
export const PERCUSSION: [Kind, (Clip | null)[]] = ['perc', [PERC]], HOOKS: [Kind, (Clip | null)[]] = ['pluck', [KALIMBA]], PAD: [Kind, (Clip | null)[]] = ['strings', [STRINGS]]
/**
 * The band around a lesson: backing tracks after the three course tracks, each with its clips by scene row, and the
 * mix. `armed`: tracks whose first clip is launched already while the transport stands still, so they play as soon as
 * the learner starts the transport or launches a clip. `mix`: per track, what differs from LEVELS.
 */
export function band(make: () => DawState, layers: [Kind, (Clip | null)[]][] = [], opts: { armed?: number[]; mix?: Partial<Track>[] } = {}): () => DawState {
  return () => {
    const first = make()
    let s = first
    for (const [kind, clips] of layers) {
      s = reduce(s, { type: 'addTrack', kind })
      const tr = s.tracks[s.tracks.length - 1]
      clips.forEach((c, slot) => { tr.clips[slot] = c && structuredClone(c) })
      // The Kalimba's echo. Ids far from the ones a lesson's own devices get.
      if (kind === 'pluck') tr.devices = echo(9200 + 10 * s.tracks.length)
    }
    s.tracks.forEach((tr, i) => { [tr.volume, tr.pan] = LEVELS[tr.kind]; Object.assign(tr, opts.mix?.[i]) })
    const playingSlot = s.tracks.map((tr, i) => (opts.armed?.includes(i) && tr.clips[0] ? 0 : first.playingSlot[i] ?? null))
    return { ...s, playingSlot, sel: first.sel, selNotes: first.selNotes, detail: first.detail, log: first.log }
  }
}

export const used = (log: string[], entry: string) => log.includes(entry)
export const clipAt = (s: DawState, t: number, slot: number) => s.tracks[t].clips[slot]
/** The slot a lesson works in: its own, or, when the learner moved or duplicated the clip away, the slot of the only clip left on the track. */
export function workSlot(s: DawState, t: number, slot: number) {
  const clips = s.tracks[t].clips
  if (clips[slot]) return slot
  const rest = clips.flatMap((c, i) => (c ? [i] : []))
  return rest.length === 1 ? rest[0] : slot
}
/** The clip a lesson asks the learner to edit, wherever it sits now (see workSlot). */
export const work = (s: DawState, t: number, slot: number) => clipAt(s, t, workSlot(s, t, slot))
export const hasChord = (c: Clip | null, step: number, pitches: number[]) =>
  pitches.every(p => c?.notes.some(x => x.pitch === p && x.step === step))
export const device = (s: DawState, t: number, type: string) => s.tracks[t].devices.find(d => d.type === type)
export const pitchesOf = (c: Clip | null) => (c?.notes ?? []).map(x => x.pitch).sort((a, b) => a - b).join()
/** The bass the Transpose lesson starts from. */
export const BASS_PITCHES = BASS_A.notes.map(x => x.pitch)
export const shifted = (c: Clip | null, semis: number) => pitchesOf(c) === BASS_PITCHES.map(p => p + semis).sort((a, b) => a - b).join()

// ---- guide helpers ----
/** Point at targets inside a clip's editor, or at the clip itself when another clip is open. */
export const inClip = (s: DawState, t: number, slot: number, targets: Target[]): Target[] => {
  const at = workSlot(s, t, slot)
  return s.sel?.t === t && s.sel.s === at ? targets : [[`slot-${t}-${at}`, 'Click to open this clip']]
}
/** Grid cells still missing a note. */
export const missing = (s: DawState, t: number, slot: number, pitch: number, list: number[], label?: string): Target[] =>
  inClip(s, t, slot, list.filter(st => !steps(work(s, t, slot), pitch).includes(st)).map((st, i) => (i === 0 ? [`cell-${pitch}-${st}`, label ?? (s.draw ? 'Click' : 'Double-click')] : `cell-${pitch}-${st}`)))
/** Device controls live in the selected track's chain. */
export const onTrack = (s: DawState, t: number, targets: Target[]): Target[] =>
  (s.sel?.t ?? 0) === t ? targets : [[`track-${t}`, 'Select this track']]


// ---- ear-drill helpers ----
/** True when the learner's most recent quiz answer is `letter` ('a', 'b', ...). */
export const answered = (log: string[], letter: string) => log.filter(e => e.startsWith('answer:')).pop() === 'answer:' + letter
/** Compare the hits of one pitch in a clip against a target list of steps. */
export function hits(c: Clip | null, pitch: number, want: number[]) {
  const have = steps(c, pitch)
  return { right: want.filter(x => have.includes(x)).length, extra: have.filter(x => !want.includes(x)).length, total: want.length }
}
export const hitsDone = (c: Clip | null, pitch: number, want: number[]) => { const h = hits(c, pitch, want); return h.right === h.total && h.extra === 0 }
/** "Kick: 3 of 4 right, 1 extra" */
export const hitsText = (label: string, c: Clip | null, pitch: number, want: number[]) => {
  const h = hits(c, pitch, want)
  return `${label}: ${h.right} of ${h.total} right` + (h.extra ? `, ${h.extra} extra` : '')
}
const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11] }
/** Is `pitch` in the scale? root is a pitch class 0..11 (C = 0). */
export const inScale = (pitch: number, root: number, scale: keyof typeof SCALES = 'minor') => SCALES[scale].includes((((pitch - root) % 12) + 12) % 12)
