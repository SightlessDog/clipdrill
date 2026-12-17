import {
  CLAP, HAT, HIGH_CONGA, KICK, LOW_CONGA, OPEN_HAT, SHAKER, SIDE_STICK, TAMBOURINE, SYNTH_DEFAULTS, initialState, reduce, steps,
  type Action, type Clip, type DawState, type Device, type Kind, type Note, type Track,
} from '../daw/model.ts'

/** A UI element to point at: its `data-t` id, optionally with the action label shown next to it. */
export type Target = string | [id: string, label: string]

// `log` holds only actions taken since the current step became active.
export interface Step {
  /** Stable progress key. Existing steps default to their original index. Pin keys before reordering. */
  key?: string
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
  /** Optional fixed mix for a course export. Studio sets remain unrestricted. */
  reference?: { checkpoints?: ((s: DawState) => boolean)[]; matches: (s: DawState) => boolean; file: string }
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
// The mix is checked by scripts/e2e/music.mjs. The editor labels MIDI note 60 as C3.
export const TEMPO = 124
/** A clip from one list of notes per bar. */
export const bars = (name: string, list: Note[][]) => clip(name, list.flatMap((b, i) => b.map(x => ({ ...x, step: x.step + i * 16 }))), list.length)
const four = (vel: number) => every(KICK, [0, 4, 8, 12], 1, vel)

// Drums: kick on every beat, a softer clap on 2 and 4, closed hats on the offbeats with accents.
export const BEAT = clip('Beat', [...four(112), n(CLAP, 4, 1, 69), n(CLAP, 12, 1, 75), n(HAT, 2, 1, 84), n(HAT, 6, 1, 70), n(HAT, 10, 1, 88), n(HAT, 14, 1, 74)])
/** The same beat as a machine plays it: every hat equally loud. For lessons where the learner fixes that. */
export const BEAT_FLAT = clip('Beat', [...four(112), n(CLAP, 4, 1, 69), n(CLAP, 12, 1, 75), ...every(HAT, [2, 6, 10, 14])])
// The second beat: quiet 16th hats between the accents, and an open hat that lifts into the next bar.
export const BEAT_B = clip('Beat B', [...four(112), n(CLAP, 4, 1, 72), n(CLAP, 12, 1, 77), n(HAT, 2, 1, 88), n(HAT, 6, 1, 74), n(HAT, 10, 1, 90),
  n(HAT, 3, 1, 44), n(HAT, 7, 1, 50), n(HAT, 11, 1, 44), n(HAT, 13, 1, 48), n(OPEN_HAT, 14, 1, 60)])

// Let the kick speak before the bass swells. The rising octave in bar three answers bar one.
export const ROOTS = [36, 32, 39, 34] // C1, Ab0, Eb1, Bb0
const [c, ab, eb, bb] = ROOTS
const bassPhrase = [
  [n(c, 0, 5, 85), n(c, 6, 3, 92), n(c + 7, 11, 2, 70), n(c, 14, 2, 74)],
  [n(ab, 0, 6, 89), n(ab, 7, 4, 84), n(ab + 7, 13, 2, 69)],
  [n(eb, 0, 5, 85), n(eb, 6, 3, 90), n(eb + 12, 11, 2, 62), n(eb + 7, 14, 2, 71)],
  [n(bb, 0, 6, 87), n(bb, 7, 5, 83), n(c, 15, 1, 61)],
]
export const BASS = bars('Bass', bassPhrase)
/** The first half of the progression (Cm, Ab) and the second (Eb, Bb), for sets with two scenes. */
export const BASS_A = bars('Bass', bassPhrase.slice(0, 2)), BASS_B = bars('Bass B', bassPhrase.slice(2))

// Spread the lower voices. Let the top note arrive late, then answer it in the gaps.
export const VOICINGS = [[55, 63, 70, 74], [55, 63, 70, 72], [55, 62, 65, 70], [53, 62, 65, 72]]
// Roll the inner voices up to the melody. Its last answer leads back into Cm9.
const answers = [
  [n(75, 12, 2, 58), n(70, 14, 2, 51)],
  [n(67, 13, 3, 54)],
  [n(74, 12, 3, 62)],
  [n(70, 12, 2, 59), n(65, 15, 1, 46)],
]
const pianoPhrase = VOICINGS.map(([low, mid, high, top], i) => [
  n(low, 0, 14, 56), n(mid, i % 2 ? 2 : 1, 12, 61), n(high, i % 2 ? 5 : 3, 9, 55),
  n(top, i % 2 ? 7 : 6, 6, 73),
  ...answers[i],
])
const stabBar = (v: number[]) => [...v.map((p, i) => n(p, 0, 2, [72, 68, 74, 84][i])), ...v.map((p, i) => n(p, 10, 2, [60, 58, 62, 70][i]))]
export const KEYS = bars('Chords', pianoPhrase)
export const KEYS_A = bars('Chords', pianoPhrase.slice(0, 2)), KEYS_B = bars('Chords', pianoPhrase.slice(2))
/** The same chords as short stabs: the gaps are what a delay fills. */
export const STABS = bars('Chords', VOICINGS.map(stabBar))
/** One bar for the lessons that name the chords: C minor, then F minor (Cm7 and Fm7 with C at the bottom). */
export const KEYS_CF = clip('Chords', [...[60, 63, 67, 70].map((p, i) => n(p, 0, 7, [62, 60, 64, 72][i])), ...[60, 63, 65, 68].map((p, i) => n(p, 8, 7, [62, 60, 64, 72][i]))])

// A falling fourth, a step back up and a pause for the dotted-eighth echo.
export const HOOK = [
  [n(79, 2, 4, 87), n(74, 8, 3, 71), n(75, 11, 3, 79)],
  [n(72, 3, 6, 84), n(67, 11, 3, 64), n(70, 15, 1, 55)],
  [n(79, 2, 4, 83), n(77, 8, 2, 68), n(74, 11, 4, 76)],
  [n(72, 3, 3, 75), n(70, 6, 5, 80)],
]
export const KALIMBA = bars('Kalimba', HOOK), KALIMBA_A = bars('Kalimba', HOOK.slice(0, 2)), KALIMBA_B = bars('Kalimba', HOOK.slice(2))

// A lower, slowly moving inner voice under the piano.
export const STRINGS_A = clip('Strings', [n(63, 0, 30, 55), n(67, 6, 25, 56)], 2)
export const STRINGS_B = clip('Strings', [n(62, 0, 31, 52), n(67, 0, 14, 54), n(65, 16, 15, 58)], 2)
export const STRINGS = clip('Strings', [...STRINGS_A.notes, ...STRINGS_B.notes.map(x => ({ ...x, step: x.step + 32 }))], 4)

// Percussion: shaker 16ths with the offbeat 8ths accented, and a two-bar conga figure that stays off beats 2 and 4.
const shaker = [34, 21, 64, 32, 27, 24, 49, 21, 36, 22, 68, 40, 26, 22, 53, 31].map((velocity, step) => n(SHAKER, step, 1, velocity))
export const SHAKE = clip('Shaker', shaker)
export const PERC = bars('Perc', [
  [...shaker, n(LOW_CONGA, 3, 1, 69), n(HIGH_CONGA, 11, 1, 54), n(SIDE_STICK, 14, 1, 45)],
  [...shaker, n(HIGH_CONGA, 3, 1, 58), n(LOW_CONGA, 7, 1, 68), n(TAMBOURINE, 12, 1, 37), n(LOW_CONGA, 14, 1, 62), n(HIGH_CONGA, 15, 1, 43)],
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
export const LEVELS: Record<Kind, [volume: number, pan: number]> = { drums: [-4, 0], bass: [-9, 0], keys: [-7, 0], synth: [-8, 0], perc: [-11, 18], pluck: [-3.5, -14], strings: [-13, 8] }
const echo = (id: number): Device[] => [
  { id, type: 'Delay', on: true, p: { time: 3, feedback: 0.4, mix: 0.25 } },
  { id: id + 1, type: 'Reverb', on: true, p: { decay: 3.2, mix: 0.24 } },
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

/** The backing mix for the early performance and mixing lessons. Keep the effects exercises dry. */
export function ensemble(...args: Parameters<typeof band>) {
  const make = band(...args)
  return () => {
    const s = make()
    const [, bass, keys] = s.tracks
    bass.synth = { ...SYNTH_DEFAULTS.bass, cutoff: 130, env: 1.8, attack: 0.016, sustain: 0.8, release: 0.13 }
    keys.devices = [{ id: 9100, type: 'Reverb', on: true, p: { decay: 2.8, mix: 0.22 } }]
    return s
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
