// Lessons added after the first course: skills every Live course teaches that the first version left out.
// The course order is set in PLAN (src/lessons.ts).
import type { Action, DawState } from '../daw/model.ts'
import { BASS, BEAT, KEYS, clip, device, inClip, n, onTrack, rig, work, type Lesson, type Move } from './kit.ts'

type A = Action & { via?: 'kbd' | 'mouse' }
const k = (a: Action): A => ({ ...a, via: 'kbd' })
const note = (s: DawState, t: number, pitch: number, step: number) => work(s, t, 0)?.notes.find(x => x.pitch === pitch && x.step === step)
const pick = (t: number, pitch: number, step: number) => (s: DawState): A =>
  ({ type: 'selectNote', i: s.tracks[t].clips[0]!.notes.findIndex(x => x.pitch === pitch && x.step === step) })

const dev = (s: DawState, t: number) => s.tracks[t].devices[s.tracks[t].devices.length - 1].id
const param = (t: number, key: string, value: number) => (s: DawState): A => ({ type: 'param', t, id: dev(s, t), key, value })
const eq = (s: DawState) => device(s, 2, 'EQ Eight')?.p
const delay = (s: DawState) => device(s, 2, 'Delay')?.p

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
  {
    id: 'eq', title: 'EQ: make room', blurb: 'Cut what a part does not need.',
    inLive: ['Drag EQ Eight onto a chord or pad track.', 'Switch filter 1 to a low cut and raise its frequency until the part gets thin, then go back a little.', 'Boost one peak filter, sweep its frequency to find a harsh area, then turn the boost into a small cut.'],
    setup: rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 2, s: 0 } }),
    steps: [
      { text: 'Drag EQ Eight from the Browser onto the Keys track.', hint: 'Or select the Keys track and double-click EQ Eight in the Browser.', check: s => !!eq(s), at: () => [['browser-EQ Eight', 'Drag onto Keys'], 'track-2'] },
      {
        why: 'Chords carry low frequencies that nobody hears as chords. They only fight the bass. A low cut removes them.',
        text: 'Launch Scene 1, then raise the Low Cut above 200 Hz.', hint: 'Drag the Low Cut knob up. The curve in the display falls away on the left.',
        check: s => (eq(s)?.lowcut ?? 0) > 200 && s.playing, at: s => (s.playing ? onTrack(s, 2, [['knob-2-lowcut', 'Drag up']]) : [['scene-0', 'Click']]),
      },
      {
        why: 'A peak filter boosts or cuts one area. A strong boost shows you what lives in that area.',
        text: 'Boost to find: set Gain above +6 dB, then turn Freq to between 2 and 5 kHz.', hint: 'Gain first, then sweep Freq and listen to how the tone changes.',
        check: s => { const p = eq(s); return !!p && p.gain > 6 && p.freq >= 2000 && p.freq <= 5000 }, at: s => onTrack(s, 2, [['knob-2-gain', 'Drag up'], 'knob-2-freq']),
      },
      {
        why: 'Cutting cleans a mix better than boosting. A few dB are enough.',
        text: 'Cut to fix: bring the Gain down to between -6 and -2 dB.', hint: 'Double-click the Gain knob to reset it to 0 dB, then drag down a little.',
        check: s => { const g = eq(s)?.gain ?? 0; return g <= -2 && g >= -6 }, at: s => onTrack(s, 2, [['knob-2-gain', 'Drag down']]),
      },
    ],
  },
  {
    id: 'delay', title: 'Echoes in time', blurb: 'Delay time, feedback and dry/wet.',
    inLive: ['Drag Delay onto a track with short notes.', 'Keep Sync on and try the delay times 3, 4 and 6.', 'Raise Feedback for more repeats, then lower Dry/Wet until the echoes sit behind the part.'],
    setup: rig([[0, 0, BEAT], [2, 0, STABS]], { sel: { t: 2, s: 0 } }),
    steps: [
      { text: 'Drag Delay from the Browser onto the Keys track.', hint: 'Or select the Keys track and double-click Delay in the Browser.', check: s => !!delay(s), at: () => [['browser-Delay', 'Drag onto Keys'], 'track-2'] },
      {
        why: 'A synced delay repeats the sound in time with the song. Three sixteenths is the classic choice: the echoes fall between the beats.',
        text: 'Launch Scene 1, then set the Delay Time to 3 sixteenths.', hint: 'The knob counts in sixteenth notes. The display shows where each echo falls in the bar.',
        check: s => Math.round(delay(s)?.time ?? 0) === 3 && s.playing, at: s => (s.playing ? onTrack(s, 2, [['knob-2-time', 'Drag down']]) : [['scene-0', 'Click']]),
      },
      {
        why: 'Feedback sends each echo back into the delay. More feedback means more repeats that fade out more slowly.',
        text: 'Raise the Feedback above 60 %.', hint: 'Watch the display: more bars appear.',
        check: s => (delay(s)?.feedback ?? 0) > 0.6, at: s => onTrack(s, 2, [['knob-2-feedback', 'Drag up']]),
      },
      {
        why: 'Echoes that are as loud as the part bury it. Most delays sit well below the dry sound.',
        text: 'Bring the Dry/Wet down below 30 %.', hint: 'Dry is the original sound, wet is the echoes.',
        check: s => (delay(s)?.mix ?? 1) < 0.3, at: s => onTrack(s, 2, [['knob-2-mix', 'Drag down']]),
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
  eq: [[{ type: 'addDevice', t: 2, device: 'EQ Eight' }], [{ type: 'scene', s: 0 }, param(2, 'lowcut', 250)], [param(2, 'gain', 9), param(2, 'freq', 3000)], [param(2, 'gain', -4)]],
  delay: [[{ type: 'addDevice', t: 2, device: 'Delay' }], [{ type: 'scene', s: 0 }, param(2, 'time', 3)], [param(2, 'feedback', 0.7)], [param(2, 'mix', 0.25)]],
}
