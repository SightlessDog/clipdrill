import { reduce, type DawState } from '../daw/model.ts'
import type { Lesson } from './kit.ts'
import { SOLUTIONS } from './solutions.ts'

// Use the same clips, settings and moves as the drill. Isolate the relevant parts.
const examples: Record<string, { tracks: number[]; moves: number; cue: string }> = {
  draw: { tracks: [0, 1, 2], moves: 3, cue: 'Listen for the kick and clap.' },
  velocity: { tracks: [0], moves: 3, cue: 'Listen for softer hits between beats.' },
  pan: { tracks: [2], moves: 1, cue: 'Listen to the keys move right.' },
  filter: { tracks: [1], moves: 2, cue: 'Listen for a darker bass sound.' },
  eq: { tracks: [2], moves: 2, cue: 'Listen for less bass in the chords.' },
  reverb: { tracks: [2], moves: 3, cue: 'Listen to the space after each chord.' },
  delay: { tracks: [2], moves: 4, cue: 'Listen for the echoes between chords.' },
  compressor: { tracks: [0], moves: 3, cue: 'Compare the loudest drum hits.' },
  sidechain: { tracks: [0, 1], moves: 4, cue: 'Listen to the bass dip on each kick.' },
}
export const previewCue = (id: string) => examples[id]?.cue
export function preview(lesson: Lesson, after: boolean): DawState {
  const { tracks, moves } = examples[lesson.id]
  let s = lesson.setup!()
  if (after) {
    for (const move of SOLUTIONS[lesson.id].slice(0, moves).flat()) {
      s = reduce(s, typeof move === 'function' ? move(s) : move)
    }
  }
  return {
    ...s, playing: true, log: [],
    playingSlot: s.tracks.map((_, i) => tracks.includes(i) ? 0 : null),
    tracks: s.tracks.map((tr, i) => ({ ...tr, mute: !tracks.includes(i) })),
  }
}
