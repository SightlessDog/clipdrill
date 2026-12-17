// A 64-bar original arrangement. All parts stay editable in the simulator.
import { CLAP, HAT, KICK, OPEN_HAT, SYNTH_DEFAULTS, initialState, reduce, type ArrClip, type Clip, type DawState, type Device, type Kind, type Point } from '../daw/model.ts'
import { LEVELS, PERC, SHAKE, bars, clip, n } from '../lessons/kit.ts'

export const TEMPO = 112
const BAR = 16
export const SECTIONS = [
  { name: 'Intro', bars: 8 }, { name: 'Build', bars: 8 }, { name: 'Groove', bars: 8 }, { name: 'Lift', bars: 8 },
  { name: 'Break', bars: 8 }, { name: 'Rise', bars: 8 }, { name: 'Drop', bars: 8 }, { name: 'Outro', bars: 8 },
]
export const TOTAL = SECTIONS.reduce((a, s) => a + s.bars, 0)

// The top line moves by step over changing bass notes. Let the ninth hang across the bar.
const harmony = [
  [32, 51, 60, 67, 70], // Abmaj9
  [32, 51, 60, 67, 72],
  [36, 55, 63, 70, 74], // Cm9
  [34, 53, 62, 67, 72], // Bb6/9
  [29, 48, 56, 63, 67], // Fm9
  [32, 51, 60, 67, 70],
  [36, 55, 63, 70, 74],
  [31, 50, 58, 65, 67], // Gm7
]
const keys = (open: boolean) => bars(open ? 'Drift' : 'Felt', harmony.map(([, low, mid, high, top], i) => [
  n(low, 0, 14, 53), n(mid, i % 2 ? 2 : 0, 11, 58),
  n(high, i % 2 ? 5 : 3, 10, 52), n(top, i % 2 ? 9 : 6, 6, open ? 67 : 59),
  ...(open && i % 2 === 0 ? [n(mid, 13, 3, 44)] : []),
]))
const felt = keys(false), drift = keys(true)
const end = clip('Still', [n(48, 0, 25, 50), n(55, 1, 25, 54), n(63, 3, 20, 53), n(74, 6, 14, 53), n(67, 13, 12, 47)], 2)
const tide = bars('Tide', harmony.map(([, , mid, high], i) => [
  n(mid, i % 2 ? 0 : 3, i % 2 ? 15 : 13, 54), n(high, 0, 15, 58),
]))
const bassLine = (full: boolean) => bars(full ? 'Undertow' : 'Sub', harmony.map(([root], i) => [
  n(root, 0, full ? 5 : 10, 91),
  ...(full ? [n(root, 6, i % 2 ? 6 : 4, 94), n(root + (i % 2 ? 7 : 12), 13, 2, 65)] : []),
]))
const sub = bassLine(false), bassPart = bassLine(true)

// The same three notes find different resolutions. Leave the last bar for the delay return.
const motif = [
  [n(79, 3, 4, 89), n(74, 9, 2, 65), n(75, 11, 4, 81)],
  [n(72, 2, 6, 86), n(67, 10, 3, 65)],
  [], [n(70, 6, 3, 71), n(72, 11, 4, 77)],
  [n(79, 3, 4, 83), n(74, 9, 2, 63), n(75, 11, 4, 79)],
  [n(77, 2, 5, 85), n(75, 10, 3, 69)],
  [n(74, 3, 4, 75), n(67, 11, 4, 68)], [],
]
const hint = bars('Trace', [motif[0], motif[1], [], []])
const theme = bars('Shore', motif)
const answer = bars('Return', [...motif.slice(0, 5),
  [n(77, 2, 4, 82), n(79, 9, 3, 75), n(82, 12, 3, 65)],
  [n(79, 1, 5, 89), n(75, 7, 3, 75), n(74, 11, 4, 70)],
  [n(70, 3, 4, 69), n(67, 10, 4, 57)],
])
// A muted pulse, with the accents displaced against the 4/4 kick.
const pulse = bars('Ripple', harmony.map(([, , mid, high, top], i) => [
  n(mid, 1, 2, 71), n(high, 4, 2, 53), n(top, 7, 2, 78), n(high, 10, 2, 61),
  ...(i % 2 ? [n(mid, 14, 2, 68)] : [n(top, 13, 2, 55)]),
]))
const spark = bars('Spark', harmony.slice(4).map(([, , mid, high]) => [n(mid, 1, 2, 65), n(high, 7, 2, 72)]))
// In the last eight bars the pulse opens into a second melody above the plucked part.
const crest = bars('Crest', [
  [n(72, 1, 4, 79), n(75, 7, 3, 73), n(79, 10, 5, 83)],
  [n(75, 1, 4, 68), n(70, 7, 5, 78)],
  [n(67, 1, 5, 76), n(70, 7, 3, 68), n(74, 10, 6, 82)],
  [n(72, 1, 6, 83), n(65, 10, 3, 64)],
  [n(68, 1, 3, 81), n(72, 4, 3, 67), n(75, 7, 6, 79)],
  [n(72, 1, 4, 72), n(70, 7, 4, 68), n(67, 13, 3, 63)],
  [n(63, 1, 5, 75), n(67, 7, 3, 69), n(70, 10, 5, 73)],
  [n(65, 1, 6, 75), n(62, 10, 4, 59)],
])
const soft = bars('Pulse', [
  [n(KICK, 0, 1, 98), n(KICK, 10, 1, 85), n(HAT, 6, 1, 54)],
  [n(KICK, 0, 1, 96), n(KICK, 7, 1, 65), n(KICK, 10, 1, 89), n(HAT, 14, 1, 56)],
])
const beat = bars('Current', [0, 1, 2, 3].map(i => [
  n(KICK, 0, 1, 108), n(KICK, 4, 1, 100), n(KICK, 8, 1, 106), n(KICK, 12, 1, 102),
  n(CLAP, 4, 1, 64), n(CLAP, 12, 1, 72),
  n(HAT, 2, 1, 67), n(HAT, 6, 1, 53), n(HAT, 10, 1, 73), n(i % 2 ? OPEN_HAT : HAT, 14, 1, 57),
  ...(i === 3 ? [n(KICK, 11, 1, 63)] : [n(HAT, 7, 1, 33)]),
]))
// A broken kick leads back to straight quarters in the second half of the drop.
const broken = bars('Ebb', [0, 1].map(i => [
  n(KICK, 0, 1, 110), n(KICK, 6, 1, 94), n(KICK, 10, 1, 104), n(KICK, i ? 14 : 13, 1, 78),
  n(CLAP, 4, 1, 71), n(CLAP, 12, 1, 78), n(HAT, 2, 1, 72), n(HAT, 5, 1, 38),
  n(HAT, 7, 1, 54), n(HAT, 10, 1, 67), n(OPEN_HAT, 14, 1, 49),
]))
const stop = clip('Space', [n(KICK, 0, 1, 103), n(HAT, 2, 1, 59), n(CLAP, 4, 1, 67)])
const tops = clip('Air', [n(HAT, 2, 1, 54), n(HAT, 7, 1, 38), n(HAT, 10, 1, 64), n(OPEN_HAT, 14, 1, 37)])

/** [first bar, bars, clip] rows into Arrangement clips. Bars count from 0. */
const lane = (...rows: [number, number, Clip][]): ArrClip[] => rows.map(([start, len, c]) => ({ start: start * BAR, len: len * BAR, clip: structuredClone(c) }))
// Envelope values (0..1) of the controls that are automated.
const vol = (db: number) => (db + 60) / 66
const hz = (f: number) => Math.log(f / 20) / Math.log(1000)
const line = (...pts: [bar: number, v: number][]): Point[] => pts.map(([bar, v]) => ({ step: Math.round(bar * 4) * 4, v }))

const F_KEYS = 9301, F_BASS = 9302, ECHO = 9303, F_PAD = 9305
const duck = (id: number, threshold: number, ratio: number): Device => ({ id, type: 'Compressor', on: true, p: { threshold, ratio, sc: 0 } })

export function demoSong(): DawState {
  let s = initialState()
  for (const kind of ['perc', 'pluck', 'strings', 'synth'] as Kind[]) s = reduce(s, { type: 'addTrack', kind })
  const [drums, bass, keys, percussion, kalimba, strings, synth] = s.tracks
  s.tracks.forEach(tr => { [tr.volume, tr.pan] = LEVELS[tr.kind] })
  drums.volume = -2.5
  percussion.volume = -10
  bass.volume = -9
  bass.synth = { ...SYNTH_DEFAULTS.bass, cutoff: 116, env: 1.7, attack: 0.012, sustain: 0.84, release: 0.16 }
  keys.pan = -12; keys.volume = -4
  kalimba.volume = -2; kalimba.pan = 19
  strings.volume = -10; strings.pan = -18
  synth.volume = -10; synth.pan = 9
  synth.synth = { ...SYNTH_DEFAULTS.synth, wave: 2, cutoff: 520, env: 1.1, attack: 0.022, sustain: 0.22, release: 0.46 }
  // Sidechain: the kick pushes bass, piano, strings and synth down for a moment. The thresholds are above the level
  // the hats reach in the sidechain, so only kick and clap move them.
  bass.devices = [{ id: F_BASS, type: 'Auto Filter', on: true, p: { freq: 20000, res: 0.15 } }, duck(9310, -20, 4)]
  keys.devices = [{ id: F_KEYS, type: 'Auto Filter', on: true, p: { freq: 20000, res: 0.1 } }, duck(9311, -16, 3), { id: 9312, type: 'Reverb', on: true, p: { decay: 3.8, mix: 0.28 } }]
  kalimba.devices = [{ id: 9307, type: 'Auto Filter', on: true, p: { freq: 2300, res: 0.08 } }, { id: ECHO, type: 'Delay', on: true, p: { time: 3, feedback: 0.4, mix: 0.25 } }, { id: 9304, type: 'Reverb', on: true, p: { decay: 4.2, mix: 0.33 } }]
  strings.devices = [
    { id: F_PAD, type: 'Auto Filter', on: true, p: { freq: 1500, res: 0.1 } },
    { id: 9306, type: 'Chorus-Ensemble', on: true, p: { rate: 0.23, amount: 0.58, chowet: 0.44 } },
    duck(9313, -16, 4), { id: 9314, type: 'Reverb', on: true, p: { decay: 4.8, mix: 0.4 } },
  ]
  synth.devices = [duck(9315, -16, 3), { id: 9316, type: 'Chorus-Ensemble', on: true, p: { rate: 0.9, amount: 0.5, chowet: 0.35 } }, { id: 9317, type: 'Delay', on: true, p: { time: 3, feedback: 0.3, mix: 0.18 } }]

  const arr: ArrClip[][] = [
    lane([8, 8, soft], [16, 15, beat], [31, 1, stop], [40, 4, tops], [44, 3, soft], [48, 4, broken], [52, 4, beat], [56, 4, soft]),
    lane([8, 8, sub], [16, 15, bassPart], [40, 7, sub], [48, 8, bassPart], [56, 4, sub]),
    lane([0, 16, felt], [16, 16, drift], [32, 16, felt], [48, 8, drift], [56, 6, felt], [62, 2, end]),
    lane([6, 6, SHAKE], [12, 19, PERC], [38, 6, SHAKE], [44, 3, PERC], [48, 8, PERC], [56, 2, SHAKE]),
    lane([0, 4, hint], [8, 8, theme], [16, 4, hint], [24, 8, answer], [32, 8, theme], [44, 4, hint], [48, 8, answer], [56, 4, hint]),
    lane([0, 8, tide], [16, 24, tide], [40, 7, tide], [48, 14, tide]),
    lane([12, 4, spark], [24, 8, pulse], [40, 7, pulse], [48, 8, crest]),
  ]
  const [vKeys, vKal, vStr] = [keys, kalimba, strings].map(tr => vol(tr.volume))
  const auto: DawState['auto'] = [
    {},
    // The bass comes in dull and opens into the Groove, and again into the Drop.
    { [`${F_BASS}:freq`]: line([8, hz(260)], [16, hz(12000)], [39, hz(12000)], [40, hz(260)], [48, hz(12000)]) },
    // The piano starts behind a closed filter, opens over the Intro and the Build, closes for the Break and opens again.
    { [`${F_KEYS}:freq`]: line([0, hz(950)], [8, hz(1100)], [16, hz(4600)], [31, hz(4600)], [32, hz(1400)], [40, hz(1800)], [48, hz(4600)], [56, hz(4600)], [64, hz(700)]), volume: line([0, vKeys], [56, vKeys], [64, vol(-16)]) },
    {},
    // More echo in the Break, where there is room for it. A fade at the end.
    { [`${ECHO}:mix`]: line([31, 0.25], [32, 0.4], [47, 0.4], [48, 0.25]), [`${ECHO}:feedback`]: line([31, 0.4], [32, 0.55], [47, 0.55], [48, 0.4]), volume: line([0, vKal], [60, vKal], [64, vol(-24)]) },
    // Strings fade in, come 3 dB forward in the Break and fade out.
    { [`${F_PAD}:freq`]: line([0, hz(650)], [7, hz(2100)], [16, hz(850)], [31, hz(2600)], [32, hz(700)], [39, hz(1800)], [47, hz(3200)], [48, hz(1100)], [56, hz(2400)], [62, hz(600)]),
      volume: line([0, vol(-30)], [4, vStr], [31, vStr], [32, vStr + 3 / 66], [47, vStr + 3 / 66], [48, vStr], [58, vStr], [64, vol(-30)]) },
    { volume: line([0, vol(-12)], [24, vol(-10)], [40, vol(-13)], [47, vol(-8)], [48, vol(-7)], [55, vol(-7)], [56, vol(-15)]) },
  ]
  return { ...s, tempo: TEMPO, view: 'arrangement', detail: 'clip', sel: null, selNotes: [], log: [], arr, auto, autoShow: s.autoShow.map((x, i) => (i === 1 ? `${F_BASS}:freq` : i === 2 ? `${F_KEYS}:freq` : x)) }
}
