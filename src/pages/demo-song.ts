// The reference song of #/demo: 64 bars in the Arrangement, built from the course's own material (src/lessons/kit.ts)
// with everything the simulator has: seven tracks, sidechain from the kick, automation, and a few effects.
// Nobody has heard it. Its levels are measured in scripts/e2e/music.mjs; whether it is good, a person must say.
import { CLAP, HAT, KICK, OPEN_HAT, initialState, reduce, type ArrClip, type Clip, type DawState, type Device, type Kind, type Point } from '../daw/model.ts'
import { BASS, BEAT_B, HOOK, KALIMBA, KEYS, LEVELS, PERC, ROOTS, SHAKE, STRINGS, TEMPO, VOICINGS, bars, clip, every, n } from '../lessons/kit.ts'

export { TEMPO }
const BAR = 16
export const SECTIONS = [
  { name: 'Intro', bars: 8 }, { name: 'Build', bars: 8 }, { name: 'Groove', bars: 8 }, { name: 'Lift', bars: 8 },
  { name: 'Break', bars: 8 }, { name: 'Rise', bars: 8 }, { name: 'Drop', bars: 8 }, { name: 'Outro', bars: 8 },
]
export const TOTAL = SECTIONS.reduce((a, s) => a + s.bars, 0)

// ---- drums ----
const kicks = every(KICK, [0, 4, 8, 12], 1, 112)
const hats = [n(HAT, 2, 1, 84), n(HAT, 6, 1, 70), n(HAT, 10, 1, 88), n(HAT, 14, 1, 74)]
const ghosts = [n(HAT, 3, 1, 44), n(HAT, 7, 1, 50), n(HAT, 11, 1, 44), n(HAT, 13, 1, 48)]
/** Claps on every 16th of the last two beats, getting louder: the roll that leads into a new section. */
const roll = [44, 48, 54, 60, 68, 76, 86, 96].map((v, i) => n(CLAP, 8 + i, 1, v))
// The Build's kick is softer than the one of the full sections, so the Groove arrives with more weight.
const D_BUILD = clip('Kick', [...every(KICK, [0, 4, 8, 12], 1, 98), ...hats])
const D_FILL = clip('Fill', [...every(KICK, [0, 4, 8, 12], 1, 98), ...hats.slice(0, 3), ...roll, n(OPEN_HAT, 14, 1, 76)])
// Two bars: the course's second beat, and in bar 2 one more open hat on the "and" of beat 2.
const D_FULL = bars('Beat', [BEAT_B.notes, [...BEAT_B.notes.filter(x => !(x.pitch === HAT && x.step === 6)), n(OPEN_HAT, 6, 1, 60)]])
// The last bar before the break: the beat stops after beat 2 and leaves a hole.
const D_STOP = clip('Stop', [n(KICK, 0, 1, 112), n(KICK, 4, 1, 112), n(CLAP, 4, 1, 86), n(HAT, 2, 1, 88), n(HAT, 6, 1, 74), n(OPEN_HAT, 14, 1, 70)])
const D_OUT = clip('Kick', [...kicks, ...hats])
const D_RISE = clip('Tops', [...every(CLAP, [4, 12], 1, 72), ...hats, ...ghosts])
const D_RISE_FILL = clip('Fill', [n(CLAP, 4, 1, 72), ...hats.slice(0, 3), ...ghosts.slice(0, 2), ...roll, n(OPEN_HAT, 14, 1, 76)])

// ---- bass ----
// The simple line leaves every beat to the kick: two notes between the beats and the octave pickup.
const B_SIMPLE = bars('Bass', ROOTS.map(r => [n(r, 3, 2, 96), n(r, 10, 2, 96), n(r + 12, 14, 1, 74)]))
const B_STOP = clip('Bass', [n(34, 0, 1, 92), n(34, 3, 2, 100), n(34, 6, 2, 96)])

// ---- synth: short chords between the beats, three notes of the piano's chord an octave higher ----
const S_STABS = bars('Stabs', VOICINGS.map(v => [[2, 72], [6, 58], [11, 66], [14, 56]].flatMap(([s, vel]) => v.slice(0, 3).map(p => n(p + 12, s, 1, vel)))))

// ---- kalimba ----
const K_HINT = bars('Hint', [HOOK[0].slice(0, 3), [], [...HOOK[2].slice(0, 3), n(87, 10, 4, 96)], []])
// The hook with another last bar: instead of the rest, G Bb C climb into the next section.
const K_TURN = bars('Hook, turn', [...HOOK.slice(0, 3), [n(82, 0, 2, 92), n(79, 3, 2, 76), n(77, 6, 3, 88), n(79, 10, 2, 70), n(82, 12, 2, 78), n(84, 14, 2, 88)]])
const K_LAST = clip('Last', [n(79, 0, 2, 88), n(82, 3, 2, 72), n(84, 6, 10, 92)], 4)

// ---- the end: Cm9, Abmaj9, Ebmaj9 and back to Cm9, held ----
const chord = (v: number[], len: number, vel: number) => v.map((p, i) => n(p, 0, len, vel + [0, -4, 2, 10][i]))
const KEYS_END = bars('Chords, end', [chord(VOICINGS[0], 14, 62), chord(VOICINGS[1], 14, 60), chord(VOICINGS[2], 14, 58), chord(VOICINGS[0], 16, 56)])
const STRINGS_END = clip('Strings, end', [n(75, 0, 32, 56), n(79, 0, 32, 62), n(74, 32, 16, 54), n(79, 32, 16, 58), n(75, 48, 16, 52), n(79, 48, 16, 56)], 4)

/** [first bar, bars, clip] rows into Arrangement clips. Bars count from 0. */
const lane = (...rows: [number, number, Clip][]): ArrClip[] => rows.map(([start, len, c]) => ({ start: start * BAR, len: len * BAR, clip: structuredClone(c) }))
// Envelope values (0..1) of the controls that are automated.
const vol = (db: number) => (db + 60) / 66
const hz = (f: number) => Math.log(f / 20) / Math.log(1000)
const line = (...pts: [bar: number, v: number][]): Point[] => pts.map(([bar, v]) => ({ step: Math.round(bar * 4) * 4, v }))

const F_KEYS = 9301, F_BASS = 9302, ECHO = 9303
const duck = (id: number, threshold: number, ratio: number): Device => ({ id, type: 'Compressor', on: true, p: { threshold, ratio, sc: 0 } })

export function demoSong(): DawState {
  let s = initialState()
  for (const kind of ['perc', 'pluck', 'strings', 'synth'] as Kind[]) s = reduce(s, { type: 'addTrack', kind })
  const [, bass, keys, , kalimba, strings, synth] = s.tracks
  // 1.5 dB over the lessons' faders: with the sidechain, bass and chords are down when the kick hits, so the sum has that room.
  s.tracks.forEach(tr => { [tr.volume, tr.pan] = LEVELS[tr.kind]; tr.volume += 1.5 })
  // A Compressor makes a mono track 3 dB louder (it always puts out two channels), so the bass fader is 3 dB lower than in the lessons.
  bass.volume = -9.5; strings.pan = -8; synth.volume = -12.5; synth.pan = 10
  // Sidechain: the kick pushes bass, piano, strings and synth down for a moment. The thresholds are above the level
  // the hats reach in the sidechain, so only kick and clap move them.
  bass.devices = [{ id: F_BASS, type: 'Auto Filter', on: true, p: { freq: 20000, res: 0.15 } }, duck(9310, -20, 4)]
  keys.devices = [{ id: F_KEYS, type: 'Auto Filter', on: true, p: { freq: 20000, res: 0.1 } }, duck(9311, -16, 3), { id: 9312, type: 'Reverb', on: true, p: { decay: 2.4, mix: 0.16 } }]
  kalimba.devices = [{ id: ECHO, type: 'Delay', on: true, p: { time: 3, feedback: 0.4, mix: 0.25 } }, { id: 9304, type: 'Reverb', on: true, p: { decay: 2.6, mix: 0.22 } }]
  strings.devices = [duck(9313, -16, 4), { id: 9314, type: 'Reverb', on: true, p: { decay: 3.2, mix: 0.25 } }]
  synth.devices = [duck(9315, -16, 3), { id: 9316, type: 'Chorus-Ensemble', on: true, p: { rate: 0.9, amount: 0.5, chowet: 0.35 } }, { id: 9317, type: 'Delay', on: true, p: { time: 3, feedback: 0.3, mix: 0.18 } }]

  const arr: ArrClip[][] = [
    // Drums: no kick in the intro and in the break; a roll into each full section; a hole before the break.
    lane([8, 7, D_BUILD], [15, 1, D_FILL], [16, 15, D_FULL], [31, 1, D_STOP], [40, 7, D_RISE], [47, 1, D_RISE_FILL], [48, 8, D_FULL], [56, 4, D_OUT]),
    lane([8, 8, B_SIMPLE], [16, 15, BASS], [31, 1, B_STOP], [44, 4, B_SIMPLE], [48, 8, BASS], [56, 4, B_SIMPLE]),
    lane([0, 60, KEYS], [60, 4, KEYS_END]),
    lane([0, 12, SHAKE], [12, 20, PERC], [36, 4, SHAKE], [40, 16, PERC], [56, 8, SHAKE]),
    lane([4, 4, K_HINT], [8, 16, KALIMBA], [24, 8, K_TURN], [32, 16, KALIMBA], [48, 4, KALIMBA], [52, 4, K_TURN], [56, 4, K_HINT], [60, 4, K_LAST]),
    lane([0, 60, STRINGS], [60, 4, STRINGS_END]),
    // The synth is the layer the Lift adds, and it comes back for the Drop.
    lane([24, 8, S_STABS], [48, 8, S_STABS]),
  ]
  const [vKeys, vKal, vStr] = [keys, kalimba, strings].map(tr => vol(tr.volume))
  const auto: DawState['auto'] = [
    {},
    // The bass comes in dull and opens into the Groove, and again into the Drop.
    { [`${F_BASS}:freq`]: line([8, hz(260)], [16, hz(12000)], [43, hz(12000)], [44, hz(260)], [48, hz(12000)]) },
    // The piano starts behind a closed filter, opens over the Intro and the Build, closes for the Break and opens again.
    { [`${F_KEYS}:freq`]: line([0, hz(380)], [8, hz(1100)], [16, hz(14000)], [31, hz(14000)], [32, hz(1400)], [40, hz(1800)], [48, hz(14000)], [56, hz(14000)], [64, hz(700)]), volume: line([0, vKeys], [56, vKeys], [64, vol(-16)]) },
    {},
    // More echo in the Break, where there is room for it. A fade at the end.
    { [`${ECHO}:mix`]: line([31, 0.25], [32, 0.4], [47, 0.4], [48, 0.25]), [`${ECHO}:feedback`]: line([31, 0.4], [32, 0.55], [47, 0.55], [48, 0.4]), volume: line([0, vKal], [60, vKal], [64, vol(-24)]) },
    // Strings fade in, come 3 dB forward in the Break and fade out.
    { volume: line([0, vol(-30)], [4, vStr], [31, vStr], [32, vStr + 3 / 66], [47, vStr + 3 / 66], [48, vStr], [58, vStr], [64, vol(-30)]) },
    {},
  ]
  return { ...s, tempo: TEMPO, view: 'arrangement', detail: 'clip', sel: null, selNotes: [], log: [], arr, auto, autoShow: s.autoShow.map((x, i) => (i === 1 ? `${F_BASS}:freq` : i === 2 ? `${F_KEYS}:freq` : x)) }
}
