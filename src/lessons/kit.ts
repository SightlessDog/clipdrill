import {
  CLAP, HAT, KICK, OPEN_HAT, SNARE, initialState, sameSteps, steps,
  type Action, type Clip, type DawState, type Note,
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
export const every = (pitch: number, list: number[], len = 1) => list.map(s => n(pitch, s, len))

export const BEAT = clip('Beat', [...every(KICK, [0, 4, 8, 12]), ...every(CLAP, [4, 12]), ...every(HAT, [2, 6, 10, 14])])
export const BEAT_B = clip('Beat B', [...every(KICK, [0, 4, 8, 10, 12]), ...every(SNARE, [4, 12]), ...every(HAT, [0, 2, 4, 6, 8, 10, 12, 14]), n(OPEN_HAT, 14)])
export const BASS = clip('Bass', [n(36, 0, 2), n(36, 3, 1), n(43, 6, 2), n(46, 12, 2)])
export const BASS_B = clip('Bass B', [n(41, 0, 3), n(41, 6, 2), n(44, 10, 2), n(39, 14, 2)])
export const KEYS = clip('Chords', [n(60, 0, 8), n(63, 0, 8), n(67, 0, 8), n(65, 8, 8), n(68, 8, 8), n(72, 8, 8)])

/** Build a state with clips placed at [track, slot]. */
export function rig(clips: [number, number, Clip][], patch: Partial<DawState> = {}): () => DawState {
  return () => {
    const s = initialState()
    for (const [t, slot, c] of clips) s.tracks[t].clips[slot] = structuredClone(c)
    return { ...s, ...patch }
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
export const BASS_PITCHES = BASS.notes.map(x => x.pitch)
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
