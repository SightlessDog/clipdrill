// The demo and the course use one score. Each exercise starts from a fresh copy.
import { autoAt, STEPS_PER_BAR as BAR, type DawState } from '../daw/model.ts'
import { demoSong } from '../pages/demo-song.ts'
import { device, used, type Lesson, type Move } from './kit.ts'

const section = 8 * BAR
/** Shore, bars 17–24. All intersecting clips start on a loop boundary at bar 17.
 * Keep the automation at both cut points, even when they fall between breakpoints. */
export function groove() {
  const s = demoSong()
  const start = 2 * section, end = start + section
  s.arr = s.arr.map(lane => lane.flatMap(c => {
    const from = Math.max(start, c.start), to = Math.min(end, c.start + c.len)
    if (from >= to) return []
    if ((from - c.start) % (c.clip.bars * BAR)) throw new Error('Shore excerpt must start on a clip boundary')
    return [{ ...c, start: from - start, len: to - from }]
  }))
  s.auto = s.auto.map((lane, t) => Object.fromEntries(Object.entries(lane).map(([id, points]) => [id, [
    { step: 0, v: autoAt(s, t, id, start)! },
    ...points.filter(p => p.step > start && p.step < end).map(p => ({ ...p, step: p.step - start })),
    { step: section, v: autoAt(s, t, id, end)! },
  ]])))
  // Two identical four-bar blocks let the learner rebuild the second half with Duplicate.
  const beat = s.arr[0][0]
  s.arr[0] = [0, section / 2].map(start => ({ ...beat, start, len: section / 2 }))
  return s
}

function mixSetup(completed = 0) {
  const s = groove()
  if (completed < 1) s.arr[0].pop()
  if (completed < 2) device(s, 1, 'Compressor')!.p.sc = -1
  if (completed < 3) device(s, 2, 'Reverb')!.on = false
  s.detail = 'devices'
  return s
}

function finishSetup(completed = 0) {
  const s = demoSong()
  // Add three eight-bar clips in the rests. Delete them to recover the score exactly.
  const drums = s.arr[0][0], bass = s.arr[1][0]
  if (completed < 1) s.arr[0].unshift({ ...drums, start: 0 })
  if (completed < 3) s.arr[0].push({ ...drums, start: 4 * section })
  s.arr[0].sort((a, b) => a.start - b.start)
  if (completed < 2) s.arr[1].unshift({ ...bass, start: 0 })
  return s
}

// Compare the inputs to the renderer. Selection, transport, history and open panels do not affect a WAV.
const score = ({ tempo, tracks, arr, auto, over, playingSlot }: DawState) =>
  JSON.stringify({ tempo, tracks: tracks.map(({ kind, volume, pan, mute, solo, devices, synth }) =>
    ({ kind, volume, pan, mute, solo, devices, synth })), arr, auto, over, playingSlot })
// Build each expected score once, on first use. A wrong edit must not pass a later step.
function checkpoint(make: () => DawState) {
  let expected: string | undefined
  return (s: DawState) => score(s) === (expected ??= score(make()))
}
export const matchesShore = checkpoint(demoSong)
export const matchesGroove = checkpoint(groove)
const mix = [checkpoint(() => mixSetup()), checkpoint(() => mixSetup(1)), checkpoint(() => mixSetup(2)), matchesGroove]
const finish = [checkpoint(() => finishSetup()), checkpoint(() => finishSetup(1)), checkpoint(() => finishSetup(2)), matchesShore]

const indexAt = (s: DawState, t: number, start: number) => s.arr[t]?.findIndex(c => c.start === start) ?? -1
const remove = (t: number, start: number): Move[] => [
  s => ({ type: 'arrSelect', t, i: indexAt(s, t, start) }), { type: 'arrDelete', via: 'kbd' },
]
const play: Move[] = [{ type: 'stop' }, { type: 'insert', step: 0 }, { type: 'togglePlay' }]

export const shoreSolutions: Record<string, Move[][]> = {
  capstone: [
    [{ type: 'arrSelect', t: 0, i: 0 }, { type: 'arrDuplicate', via: 'kbd' }],
    [{ type: 'select', t: 1, s: 0 }, s => ({ type: 'param', t: 1, id: device(s, 1, 'Compressor')!.id, key: 'sc', value: 0 })],
    [{ type: 'select', t: 2, s: 0 }, s => ({ type: 'toggleDevice', t: 2, id: device(s, 2, 'Reverb')!.id })],
    play,
  ],
  finish: [
    remove(0, 0), remove(1, 0), remove(0, 4 * section), play,
    [{ type: 'stop' }, { type: 'mark', value: 'export-open' }, { type: 'mark', value: 'exported' }],
  ],
}

export const shoreLessons: Lesson[] = [
  {
    id: 'capstone', title: 'Mix the Shore groove', blurb: 'Rebuild bars 17 to 24 of Shore.',
    inLive: ['Duplicate the four-bar beat. Route the drums to the bass compressor. Turn on the piano reverb.'],
    setup: mixSetup, reference: { checkpoints: mix, matches: matchesGroove, file: 'Shore-groove.wav' },
    steps: [
      { key: 'shore-beat', target: groove, text: 'Select Current on Drums. Press [[Cmd+D]] to fill bars 5 to 8.', hint: 'Click the first drum clip on the timeline.',
        check: mix[1], at: () => ['arr-clip-0-0'] },
      { key: 'shore-duck', text: 'Select Bass. In Compressor, set Audio From to 1 Drums.', hint: 'Click 2 Bass on the right. Open Devices below.',
        why: 'Each kick lowers the bass for a moment.',
        check: mix[2],
        at: s => s.sel?.t !== 1 ? ['arr-track-1'] : s.detail === 'devices' ? ['sidechain-1'] : ['tab-devices'] },
      { key: 'shore-space', text: 'Select Keys and turn on Reverb.', hint: 'Click 3 Keys. Click the round switch next to Reverb in Devices.',
        check: matchesGroove,
        at: s => s.sel?.t !== 2 ? ['arr-track-2'] : s.detail === 'devices' ? ['device-2-2'] : ['tab-devices'] },
      { key: 'shore-listen', text: 'Click bar 1. Compare your mix with the excerpt you exported.', hint: 'Listen for the piano tail and the dip in the bass.',
        check: (s, log) => s.playing && s.insert === 0 && log.some(x => x === 'insert' || x.startsWith('togglePlay')) && matchesGroove(s), at: () => ['arr-bar-1'] },
    ],
  },
  {
    id: 'finish', title: 'Finish Shore', blurb: 'Shape the intro and break. Export all 64 bars.',
    inLive: ['Leave the first eight bars free of drums and bass. Remove the drums in bars 33 to 40. Export all 64 bars at 112 BPM.'],
    setup: finishSetup, reference: { checkpoints: finish, matches: matchesShore, file: 'Shore.wav' },
    steps: [
      { key: 'shore-intro', text: 'Delete the Drums clip in bars 1 to 8.', hint: 'Click the first Pulse clip. Press [[Delete]].',
        check: finish[1], at: () => ['arr-clip-0-0'] },
      { key: 'shore-bass', text: 'Delete the Bass clip in bars 1 to 8.', hint: 'Select the first Sub clip. Press [[Delete]].',
        why: 'The piano and kalimba introduce the melody. The bass enters at bar 9.',
        check: finish[2], at: () => ['arr-clip-1-0'] },
      { key: 'shore-break', text: 'Delete the Drums clip in bars 33 to 40.', hint: 'Scroll right to bar 33. Delete Pulse just after Space.',
        why: 'The break leaves room for the melody before the rhythm returns.',
        check: matchesShore, at: s => [`arr-clip-0-${indexAt(s, 0, 4 * section)}`] },
      { key: 'shore-play', text: 'Click bar 1 to play Shore from the start.', hint: 'Scroll left. Listen for the drums and bass at bar 9.',
        check: (s, log) => s.playing && s.insert === 0 && log.some(x => x === 'insert' || x.startsWith('togglePlay')) && matchesShore(s), at: () => ['arr-bar-1'] },
      { key: 'shore-export', text: 'Stop playback. Export Shore as a 64-bar WAV.', hint: 'Press [[Space]]. Click Export twice. Check the length before the second click.',
        check: (s, log) => !s.playing && used(log, 'mark:exported') && matchesShore(s),
        at: s => s.playing ? ['stop'] : ['export-go', 'export'] },
    ],
  },
]
