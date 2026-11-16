// Lessons added after the first course: skills every Live course teaches that the first version left out.
// The course order is set in PLAN (src/lessons.ts).
import type { Action, DawState } from '../daw/model.ts'
import { BASS, BEAT, clip, inClip, n, rig, work, type Lesson, type Move } from './kit.ts'

type A = Action & { via?: 'kbd' | 'mouse' }
const k = (a: Action): A => ({ ...a, via: 'kbd' })
const note = (s: DawState, t: number, pitch: number, step: number) => work(s, t, 0)?.notes.find(x => x.pitch === pitch && x.step === step)
const pick = (t: number, pitch: number, step: number) => (s: DawState): A =>
  ({ type: 'selectNote', i: s.tracks[t].clips[0]!.notes.findIndex(x => x.pitch === pitch && x.step === step) })

const STABS = clip('Chords', [...[60, 63, 67].map(p => n(p, 0, 2)), ...[65, 68, 72].map(p => n(p, 8, 2))])

export const MORE: Lesson[] = [
  {
    id: 'note-length', title: 'Short and long notes', blurb: 'Change how long a note lasts.',
    inLive: ['Drag the right edge of a note to change its length.', 'Select several notes and press Shift+Right or Shift+Left to change them together.', 'Play the same chords once as short stabs and once as long held notes.'],
    setup: rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, STABS]], { sel: { t: 2, s: 0 } }),
    steps: [
      { text: 'Launch the Chords clip and listen. Every note lasts 2 steps: short stabs.', hint: 'Click ▶ on the left edge of the Chords clip.', check: s => s.playing && s.playingSlot[2] === 0, at: () => [['launch-2-0', 'Click ▶']] },
      {
        why: 'Length decides the character of a part. Short notes are rhythmic stabs. Long notes become a pad that fills the space.',
        text: 'Click a note in the editor, press [[Cmd+A]] to select all notes, then press [[Shift+→]] until every note lasts 8 steps.',
        hint: 'Shift plus the right arrow makes the selected notes one step longer. Press it six times.',
        check: s => { const c = work(s, 2, 0); return !!c && c.notes.length === 6 && c.notes.every(x => x.len === 8) },
        at: s => inClip(s, 2, 0, ['roll']),
      },
      {
        why: 'In the bass, a long note holds the low end. A short note leaves room for the kick.',
        text: 'Open the Bass clip. Drag the right edge of the first note (C1) to the right until it lasts 3 steps.',
        hint: 'Move the pointer to the right end of the note until the cursor is a double arrow, then drag.',
        check: s => note(s, 1, 36, 0)?.len === 3,
        at: s => inClip(s, 1, 0, [['cell-36-1', 'Drag this edge →']]),
      },
      {
        text: 'Now make the last note (A#1 on step 13) 1 step long. Drag its right edge to the left, or select the note and press [[Shift+←]].',
        hint: 'A note cannot be shorter than one step of the grid.',
        check: s => note(s, 1, 46, 12)?.len === 1,
        at: s => inClip(s, 1, 0, [['cell-46-13', '← Drag this edge']]),
      },
    ],
  },
]

export const MORE_SOLUTIONS: Record<string, Move[][]> = {
  'note-length': [
    [{ type: 'launch', t: 2, s: 0 }],
    [{ type: 'selectNote', i: 0 }, k({ type: 'selectAll' }), ...Array<A>(6).fill(k({ type: 'resizeNotes', dEnd: 1 }))],
    [{ type: 'select', t: 1, s: 0 }, pick(1, 36, 0), { type: 'resizeNotes', dEnd: 1 }],
    [pick(1, 46, 12), k({ type: 'resizeNotes', dEnd: -1 })],
  ],
}
