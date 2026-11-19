// One known solution per lesson step, as reducer moves. The test replays them to prove every step can be solved;
// the lesson player performs them when a learner asks to see the solution.
import { CLAP, HAT, KICK, OPEN_HAT, SNARE, reduce, type Action, type DawState } from '../daw/model.ts'
import { EAR_SOLUTIONS } from './ear.ts'
import { THEORY_SOLUTIONS } from './theory.ts'
import { MORE_SOLUTIONS } from './more.ts'
import type { Move } from './kit.ts'

type A = Action & { via?: 'kbd' | 'mouse' }
const k = (a: Action): A => ({ ...a, via: 'kbd' })
const draw = (pitch: number, list: number[]): A[] => list.map(step => ({ type: 'toggleNote', pitch, step }))
const dev = (s: DawState, t: number) => s.tracks[t].devices[s.tracks[t].devices.length - 1].id
/**
 * Undo and Redo are not reducer actions: the simulator keeps the history and loads the older or newer document with
 * 'undo:kbd' or 'redo:kbd' added to the trail (Daw.tsx, `step`). This move does the same: `edit` is the action that
 * leads from the state now to that document.
 */
const history = (dir: 'undo' | 'redo', edit: Action) => (s: DawState): A => ({ type: 'load', state: { ...reduce(s, edit), selNotes: [], log: [...s.log, `${dir}:kbd`] } })
const param = (t: number, key: string, value: number) => (s: DawState): A => ({ type: 'param', t, id: dev(s, t), key, value })

const CORE: Record<string, Move[][]> = {
  transport: [[k({ type: 'togglePlay' })], [{ type: 'metronome' }], [{ type: 'tempo', bpm: 124 }], [k({ type: 'togglePlay' })]],
  views: [[k({ type: 'toggleView' })], [k({ type: 'toggleView' })], [k({ type: 'toggleDetail' })], [k({ type: 'toggleDetail' })]],
  launch: [[{ type: 'launch', t: 0, s: 0 }], [{ type: 'launch', t: 1, s: 0 }], [{ type: 'scene', s: 1 }], [{ type: 'stopAll' }]],
  'first-clip': [[{ type: 'select', t: 0, s: 0 }], [k({ type: 'createClip' })], [{ type: 'clipName', name: 'Beat' }]],
  draw: [[k({ type: 'toggleDraw' })], draw(KICK, [0, 4, 8, 12]), draw(CLAP, [4, 12]),
    [...draw(KICK, [10]), history('undo', { type: 'toggleNote', pitch: KICK, step: 10 })], [history('redo', { type: 'toggleNote', pitch: KICK, step: 10 })], [{ type: 'launch', t: 0, s: 0 }]],
  duplicate: [[k({ type: 'duplicateClip' })], draw(OPEN_HAT, [14]), [{ type: 'launch', t: 0, s: 0 }, { type: 'launch', t: 0, s: 1 }],
    [{ type: 'select', t: 0, s: 1 }, { type: 'select', t: 0, s: 2 }, s => k({ type: 'pasteClip', clip: s.tracks[0].clips[1]! })],
    [{ type: 'select', t: 0, s: 0 }, k({ type: 'deleteClip' })]],
  backbeat: [draw(SNARE, [4, 12]), draw(HAT, [0, 2, 4, 6, 8, 10, 12, 14]), [...draw(HAT, [14]), ...draw(OPEN_HAT, [14])]],
  velocity: [draw(SNARE, [7]), [{ type: 'velocity', vel: 30 }],
    [2, 6, 10, 14].map(st => (s: DawState): A => ({ type: 'selectNote', i: s.tracks[0].clips[0]!.notes.findIndex(n => n.pitch === HAT && n.step === st) }))
      .flatMap(sel => [sel, { type: 'velocity', vel: 60 } as A])],
  length: [[{ type: 'selectLoop' }, k({ type: 'dupLoop' })], draw(KICK, [30, 31]), [{ type: 'launch', t: 0, s: 0 }]],
  bassline: [draw(36, [0, 8]), [...draw(43, [6]), ...draw(46, [12])], [{ type: 'scene', s: 0 }]],
  transpose: [[{ type: 'selectNote', i: 0 }, k({ type: 'selectAll' })], [k({ type: 'transpose', semis: 12 })], [k({ type: 'transpose', semis: -12 })], Array(7).fill(k({ type: 'transpose', semis: 1 }))],
  chords: [[{ type: 'createClip', t: 2, s: 0 }], [...draw(60, [0]), ...draw(63, [0]), ...draw(67, [0])], [...draw(65, [8]), ...draw(68, [8]), ...draw(72, [8])],
    [{ type: 'selectNotes', ids: [0, 1, 2] }, s => k({ type: 'pasteNotes', notes: s.tracks[2].clips[0]!.notes.slice(0, 3), at: 4 })]],
  'mute-solo': [[{ type: 'scene', s: 0 }], [{ type: 'solo', t: 1 }], [{ type: 'solo', t: 1 }, { type: 'mute', t: 2 }]],
  volume: [[{ type: 'volume', t: 2, db: -12 }], [{ type: 'volume', t: 1, db: -6 }], [{ type: 'scene', s: 0 }]],
  pan: [[{ type: 'pan', t: 2, pan: 35 }], [{ type: 'pan', t: 0, pan: -15 }], [{ type: 'pan', t: 0, pan: 0 }]],
  filter: [[{ type: 'addDevice', t: 1, device: 'Auto Filter' }], [param(1, 'freq', 400)], [param(1, 'res', 0.7)],
    [s => ({ type: 'toggleDevice', t: 1, id: dev(s, 1) }), s => ({ type: 'toggleDevice', t: 1, id: dev(s, 1) })]],
  reverb: [[{ type: 'addDevice', t: 2, device: 'Reverb' }], [param(2, 'decay', 5)], [param(2, 'mix', 0.6), { type: 'launch', t: 2, s: 0 }], [param(2, 'decay', 1.5)], [param(2, 'mix', 0.3)]],
  compressor: [[{ type: 'addDevice', t: 0, device: 'Compressor' }], [param(0, 'threshold', -30)], [param(0, 'ratio', 6)]],
  // A loop that fits the band on C minor: four on the floor with claps and offbeat hats, a bass between the beats, and Cm9.
  capstone: [[{ type: 'createClip', t: 0, s: 0 }, ...draw(KICK, [0, 4, 8, 12]), ...draw(CLAP, [4, 12]), ...draw(HAT, [2, 6, 10, 14])], [{ type: 'createClip', t: 1, s: 0 }, ...draw(36, [0, 3, 6, 10]), ...draw(48, [14])],
    [{ type: 'createClip', t: 2, s: 0 }, ...[63, 67, 70, 74].flatMap(p => draw(p, [0]))], [{ type: 'addDevice', t: 2, device: 'Reverb' }, { type: 'scene', s: 0 }]],
}

export const SOLUTIONS: Record<string, Move[][]> = { ...CORE, ...THEORY_SOLUTIONS, ...EAR_SOLUTIONS, ...MORE_SOLUTIONS }
