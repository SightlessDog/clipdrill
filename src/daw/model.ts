// Pure state model of the simulated DAW. No DOM, no audio: lessons check this state.

export type Kind = 'drums' | 'bass' | 'keys' | 'synth' | 'perc' | 'pluck' | 'strings'
export interface Note { pitch: number; step: number; len: number; vel: number }
export interface Clip { name: string; bars: number; notes: Note[] }
/** The longest clip, in bars. The lengths offered double from 1 bar up to this. */
export const MAX_BARS = 32
export type DeviceType = 'Auto Filter' | 'Chorus-Ensemble' | 'Compressor' | 'Delay' | 'EQ Eight' | 'Reverb' | 'Saturator' | 'Utility'
export interface Device { id: number; type: DeviceType; on: boolean; p: Record<string, number> }
export interface Track {
  name: string; kind: Kind; color: string
  clips: (Clip | null)[]
  volume: number // dB, -60..6
  pan: number // -50 (L) .. 50 (R)
  mute: boolean; solo: boolean
  devices: Device[]
  /** The patch of the track's synth, when the learner changed it (see SYNTH_PARAMS). Not set: the default of the kind. */
  synth?: Record<string, number>
}
interface Slot { t: number; s: number }
export interface Sel extends Slot { anchor?: Slot; track?: boolean }
interface Block { t: number; i: number }
interface ArrSelection extends Block { anchor?: Block }
/** One automation breakpoint: a song position in steps and a value from 0 (control at minimum) to 1 (maximum). */
export interface Point { step: number; v: number }
/** A clip on the Arrangement timeline: a copy of a Session clip, looped over `len` steps from `start`. */
export interface ArrClip { start: number; len: number; clip: Clip }
export interface DawState {
  view: 'session' | 'arrangement'
  detail: 'clip' | 'devices'
  playing: boolean
  tempo: number
  metronome: boolean
  tracks: Track[]
  playingSlot: (number | null)[]
  sel: Sel | null
  selNotes: number[] // indices into the selected clip's notes
  draw: boolean // Draw Mode (B): single clicks add and delete notes
  loopSel: boolean // the clip's loop brace is selected (Cmd+D then duplicates the loop)
  // Arrangement View (manual: "Arrangement View" and Session View, "Recording Sessions into the Arrangement").
  arr: ArrClip[][] // per track, sorted by start
  arrSel: ArrSelection | null
  insert: number // insert marker in steps: where playback starts
  // Automation (manual: "Automation and Editing Envelopes"). Per track: envelopes by control id, 'volume' or '<device id>:<param>'.
  auto: Record<string, Point[]>[]
  autoShow: string[] // per track: the control whose envelope the lane shows
  autoMode: boolean // Automation Mode (A): envelopes are shown on the Arrangement tracks
  rec: boolean // Arrangement Record button
  over: boolean[] // per track: the Session has taken over from the Arrangement, until Back to Arrangement
  // The Arrangement Loop (manual, Arrangement View, 6.6 "The Arrangement Loop"): the switch in the Control Bar and the
  // loop brace. Start and length in steps, always whole bars. Saved with the set; not a part of what Undo restores.
  loop: boolean
  loopStart: number
  loopLen: number
  braceSel: boolean // the Arrangement's loop brace is selected: the arrow keys act on it (`loopSel` is the clip's brace)
  log: string[] // action trail, lets lessons demand a specific technique (e.g. a shortcut)
}

export const SCENES = 8
export const MAX_TRACKS = 8
/** The first three tracks are the course's set and stay. More tracks can be added and removed. */
export const BASE_TRACKS = 3
export const INSTRUMENTS: { kind: Kind; name: string; desc: string }[] = [
  { kind: 'drums', name: 'Drum Kit', desc: 'Kick, snare, clap and hats' },
  { kind: 'perc', name: 'Percussion', desc: 'Shaker, tambourine, congas and side stick' },
  { kind: 'bass', name: 'Bass', desc: 'A low synth bass' },
  { kind: 'keys', name: 'Keys', desc: 'A soft keyboard sound' },
  { kind: 'synth', name: 'Synth', desc: 'A synth you shape yourself: waveform, filter and envelopes' },
  { kind: 'pluck', name: 'Kalimba', desc: 'A short, woody plucked sound for melodies' },
  { kind: 'strings', name: 'Strings', desc: 'A soft string ensemble for long chords' },
]
const TRACK_COLORS = ['#ff7a3d', '#58c4a7', '#8fa8ff', '#f2c14e', '#e58fb8', '#9bd45c', '#5cc8e8', '#c9a2ff']
const TRACK_LABEL: Record<Kind, string> = { drums: 'Drums', bass: 'Bass', keys: 'Keys', synth: 'Synth', perc: 'Percussion', pluck: 'Kalimba', strings: 'Strings' }

/**
 * The synth: Clipdrill's own instrument, not a Live device. Its sound is a flat record of numbers (a patch), so a
 * saved set holds it, a class syncs it and a lesson can compare it. A track kind listed in SYNTH_DEFAULTS has one.
 * `wave`: 0 saw, 1 square, 2 triangle, 3 sine. Times in seconds, `cutoff` in Hz, `env` in octaves, `level` in dB.
 */
export const SYNTH_PARAMS: { key: string; label: string; group: 'Osc' | 'Filter' | 'Amp'; min: number; max: number; log?: boolean; step?: number; fmt: (v: number) => string }[] = [
  { key: 'wave', label: 'Wave', group: 'Osc', min: 0, max: 3, step: 1, fmt: v => ['Saw', 'Square', 'Triangle', 'Sine'][Math.round(v)] },
  { key: 'cutoff', label: 'Cutoff', group: 'Filter', min: 40, max: 8000, log: true, fmt: v => (v >= 1000 ? `${(v / 1000).toFixed(2)} kHz` : `${Math.round(v)} Hz`) },
  { key: 'reso', label: 'Resonance', group: 'Filter', min: 0.5, max: 15, log: true, fmt: v => v.toFixed(1) },
  { key: 'env', label: 'Envelope', group: 'Filter', min: 0, max: 6, fmt: v => `${v.toFixed(1)} oct` },
  { key: 'fdecay', label: 'Env Decay', group: 'Filter', min: 0.02, max: 2, log: true, fmt: v => `${Math.round(v * 1000)} ms` },
  { key: 'attack', label: 'Attack', group: 'Amp', min: 0.001, max: 1, log: true, fmt: v => `${Math.round(v * 1000)} ms` },
  { key: 'decay', label: 'Decay', group: 'Amp', min: 0.02, max: 2, log: true, fmt: v => `${Math.round(v * 1000)} ms` },
  { key: 'sustain', label: 'Sustain', group: 'Amp', min: 0, max: 1, fmt: v => `${Math.round(v * 100)} %` },
  { key: 'release', label: 'Release', group: 'Amp', min: 0.02, max: 3, log: true, fmt: v => `${Math.round(v * 1000)} ms` },
  { key: 'level', label: 'Level', group: 'Amp', min: -24, max: 6, fmt: v => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
]
export const SYNTH_DEFAULTS: Partial<Record<Kind, Record<string, number>>> = {
  // A plucked saw bass: the filter opens on each note and settles, so the note also carries on small speakers.
  bass: { wave: 0, cutoff: 155, reso: 0.9, env: 2.5, fdecay: 0.14, attack: 0.007, decay: 0.26, sustain: 0.7, release: 0.095, level: 0 },
  // A soft saw pluck for chords and melodies.
  synth: { wave: 0, cutoff: 720, reso: 0.8, env: 2, fdecay: 0.28, attack: 0.014, decay: 0.32, sustain: 0.48, release: 0.34, level: -6 },
}
/** The patch a track plays: its own, or the default of its kind. Null: the kind has no synth. */
export const synthOf = (tr: Pick<Track, 'kind' | 'synth'>): Record<string, number> | null => (SYNTH_DEFAULTS[tr.kind] ? tr.synth ?? SYNTH_DEFAULTS[tr.kind]! : null)
export const STEPS_PER_BAR = 16
const MAX_NOTES = 1024 // per clip

export const DRUM_ROWS = [
  { pitch: 46, name: 'Open Hat' },
  { pitch: 42, name: 'Closed Hat' },
  { pitch: 39, name: 'Clap' },
  { pitch: 38, name: 'Snare' },
  { pitch: 36, name: 'Kick' },
]
export const KICK = 36, SNARE = 38, CLAP = 39, HAT = 42, OPEN_HAT = 46
/** The Percussion kit. Pitches are the General MIDI percussion keys; none is a pitch of DRUM_ROWS. */
export const PERC_ROWS = [
  { pitch: 82, name: 'Shaker' },
  { pitch: 54, name: 'Tambourine' },
  { pitch: 63, name: 'High Conga' },
  { pitch: 64, name: 'Low Conga' },
  { pitch: 37, name: 'Side Stick' },
]
export const SHAKER = 82, TAMBOURINE = 54, HIGH_CONGA = 63, LOW_CONGA = 64, SIDE_STICK = 37
/** A kit: fixed rows of separate sounds. A hit is one step long, rings out and does not transpose. */
export const isKit = (kind: Kind) => kind === 'drums' || kind === 'perc'

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const noteName = (p: number) => NOTE_NAMES[p % 12] + (Math.floor(p / 12) - 2)

/** The octave a fresh clip opens on. */
export const homePitch = (kind: Kind) => (kind === 'bass' ? 42 : kind === 'pluck' ? 78 : 66)

export function pitchRows(kind: Kind): { pitch: number; name: string }[] {
  if (kind === 'drums') return DRUM_ROWS
  if (kind === 'perc') return PERC_ROWS
  // Three octaves per instrument, scrollable in the editor. Lessons use the middle one (C1.. for bass, C3.. for keys).
  // The Kalimba sits an octave above the keys: its samples are high notes (scripts/sf.ts keeps the same three octaves).
  const low = kind === 'bass' ? 24 : kind === 'pluck' ? 60 : 48 // C0 / C3 / C2 in Live's octave naming
  return Array.from({ length: 37 }, (_, i) => low + 36 - i).map(p => ({ pitch: p, name: noteName(p) }))
}

export const DEVICE_DEFAULTS: Record<DeviceType, Record<string, number>> = {
  'Auto Filter': { freq: 20000, res: 0.2 },
  // sc: external sidechain source, a track index, or -1 for none (manual, Compressor: "Sidechain Parameters").
  Compressor: { threshold: -12, ratio: 2, sc: -1 },
  // Delay in Sync mode: the time is a number of sixteenth notes (manual, Delay: "tempo-synced beat divisions").
  Delay: { time: 4, feedback: 0.5, mix: 0.5 },
  // ponytail: two of EQ Eight's eight filters, a 12 dB low cut and one peak. Add bands when a lesson needs them.
  'EQ Eight': { lowcut: 20, freq: 1000, gain: 0 },
  Reverb: { decay: 2, mix: 0.3 },
  // Manual, Audio Effect Reference, "Saturator". ponytail: the Analog Clip curve and three of its controls (Drive and
  // Output in dB, Dry/Wet). No Curve Type chooser, colour filters or Post Clip Mode. Add them when a lesson needs them.
  Saturator: { drive: 0, output: 0, satwet: 1 },
  // Manual, "Chorus-Ensemble". ponytail: Chorus mode only (two modulated delay lines) and three of its controls:
  // Rate in Hz, Amount, Dry/Wet. No Ensemble or Vibrato mode, Feedback, Width, Warmth or Output.
  'Chorus-Ensemble': { rate: 0.9, amount: 0.5, chowet: 0.5 },
  // Manual, "Utility". ponytail: Gain (dB; the lowest value is -inf) and Width (1 = 100 %) only.
  Utility: { utilgain: 0, width: 1 },
}
/** A track holds at most this many devices (what a saved set keeps). */
export const MAX_DEVICES = 8
/**
 * Saturator's shaping curve. Manual: Analog Clip stays "linear for signal levels below the clipping point" and has
 * "a smoother transition around the clipping point". The knee at half of full scale is our choice: the manual gives no number.
 */
export const analogClip = (x: number) => { const a = Math.abs(x); return a <= 0.5 ? x : Math.sign(x) * (0.5 + 0.5 * Math.tanh((a - 0.5) / 0.5)) }

const emptySlots = () => Array<Clip | null>(SCENES).fill(null)
const track = (name: string, kind: Kind, color: string): Track =>
  ({ name, kind, color, clips: emptySlots(), volume: 0, pan: 0, mute: false, solo: false, devices: [] })

export function initialState(): DawState {
  return {
    view: 'session', detail: 'clip', playing: false, tempo: 120, metronome: false,
    tracks: [track('1 Drums', 'drums', '#ff7a3d'), track('2 Bass', 'bass', '#58c4a7'), track('3 Keys', 'keys', '#8fa8ff')],
    playingSlot: [null, null, null], sel: null, selNotes: [], draw: false, loopSel: false,
    arr: [[], [], []], arrSel: null, insert: 0, rec: false, over: [false, false, false],
    auto: [{}, {}, {}], autoShow: ['volume', 'volume', 'volume'], autoMode: false,
    // The manual gives no numbers for a new set's loop. Off, from bar 1, four bars long is our choice.
    loop: false, loopStart: 0, loopLen: 4 * STEPS_PER_BAR, braceSel: false, log: [],
  }
}

export type Action =
  | { type: 'togglePlay' } | { type: 'stop' }
  | { type: 'tempo'; bpm: number }
  | { type: 'metronome' }
  | { type: 'toggleView' } | { type: 'toggleDetail' } | { type: 'detail'; to: 'clip' | 'devices' }
  | { type: 'select'; t: number; s: number; extend?: boolean; track?: boolean }
  | { type: 'createClip'; t?: number; s?: number }
  | { type: 'deleteClip' } | { type: 'duplicateClip' }
  | { type: 'cutClip' } | { type: 'pasteClip'; clip: Clip } | { type: 'pasteRange'; clips: (Clip | null)[][] } // Edit > Cut / Paste; the clipboard itself lives in the Daw component
  | { type: 'cutNotes' } | { type: 'pasteNotes'; notes: Note[]; at: number }
  | { type: 'moveClip'; t: number; from: number; to: number }
  | { type: 'launch'; t: number; s: number } | { type: 'stopTrack'; t: number }
  | { type: 'scene'; s: number } | { type: 'stopAll' }
  | { type: 'toggleNote'; pitch: number; step: number }
  | { type: 'selectNote'; i: number | null; add?: boolean } | { type: 'selectAll' } | { type: 'deleteNote' }
  | { type: 'velocity'; vel: number }
  | { type: 'clipName'; name: string } | { type: 'clipBars'; bars: number } | { type: 'dupLoop' }
  | { type: 'selectNotes'; ids: number[] } | { type: 'moveNotes'; dRow: number; dStep: number }
  | { type: 'toggleDraw' } | { type: 'selectLoop' } | { type: 'velocityBy'; delta: number }
  | { type: 'transpose'; semis: number }
  | { type: 'resizeNotes'; dStart?: number; dEnd?: number }
  | { type: 'volume'; t: number; db: number } | { type: 'pan'; t: number; pan: number }
  | { type: 'mute'; t: number } | { type: 'solo'; t: number }
  | { type: 'addDevice'; t: number; device: DeviceType; at?: number } // at: place in the chain, default the end
  | { type: 'moveDevice'; t: number; id: number; ids?: number[]; to: number } // to: the gap in the chain it is dropped into (0 = before the first device)
  | { type: 'duplicateDevice'; t: number; id: number; ids?: number[] }
  | { type: 'removeDevice'; t: number; id: number; ids?: number[] }
  | { type: 'toggleDevice'; t: number; id: number }
  | { type: 'param'; t: number; id: number; key: string; value: number }
  | { type: 'synth'; t: number; key: string; value: number }
  | { type: 'arrRec' } | { type: 'backToArr' } | { type: 'insert'; step: number }
  | { type: 'arrRecord'; t: number; slot: number; start: number; len: number } // sent by the simulator while recording
  | { type: 'arrSelect'; t: number; i: number; extend?: boolean } | { type: 'arrDelete' } | { type: 'arrDuplicate' }
  | { type: 'arrMove'; t: number; i: number; start: number }
  | { type: 'loop' } | { type: 'loopSelect' } | { type: 'loopSelection' } // the Loop switch, a click on the brace, Edit > Loop Selection
  | { type: 'loopSet'; start: number; len: number } // the brace dragged or moved with the arrow keys
  | { type: 'autoMode' } | { type: 'autoShow'; t: number; id: string }
  | { type: 'autoPoint'; t: number; id: string; step: number; v: number }
  | { type: 'autoMove'; t: number; id: string; i: number; step: number; v: number }
  | { type: 'autoDelete'; t: number; id: string; i: number }
  | { type: 'addTrack'; kind: Kind } | { type: 'deleteTrack'; t: number; group?: boolean }
  | { type: 'answer'; value: string } // quiz answer: only leaves a log entry
  | { type: 'mark'; value: string } // something the simulator did outside the state (e.g. an export): only leaves a log entry
  | { type: 'load'; state: DawState }

// `via` marks how the action was triggered ('kbd' for shortcuts) so lessons can require one.
export type Dispatch = (a: Action, via?: 'kbd' | 'mouse') => void

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function selectedClip(s: DawState): Clip | null {
  return s.sel ? s.tracks[s.sel.t].clips[s.sel.s] : null
}

function withTrack(s: DawState, t: number, fn: (tr: Track) => Track): DawState {
  return { ...s, tracks: s.tracks.map((tr, i) => (i === t ? fn(tr) : tr)) }
}

function withClip(s: DawState, fn: (c: Clip) => Clip): DawState {
  const sel = s.sel
  if (!sel) return s
  const c = s.tracks[sel.t].clips[sel.s]
  if (!c) return s
  return withTrack(s, sel.t, tr => ({ ...tr, clips: tr.clips.map((x, i) => (i === sel.s ? fn(c) : x)) }))
}

/** An id no device of the set has, and no envelope of a device that is gone. Read from the state, so a set that was
 *  loaded (a reload, a class) never gets the same id twice, and two browsers that apply the same action agree. */
const nextDeviceId = (s: DawState) => 1 + Math.max(0, ...s.tracks.flatMap(tr => tr.devices.map(d => d.id)), ...s.auto.flatMap(a => Object.keys(a).map(k => parseInt(k) || 0)))
const insertAt = <T,>(list: T[], at: number, x: T) => [...list.slice(0, at), x, ...list.slice(at)]

const BAR = STEPS_PER_BAR
/** Put a clip on a track's timeline. ponytail: a clip that starts inside the new range is removed and one that
 *  reaches into it is cut short; Live would also keep the part after the range. Fine while edits snap to bars. */
function place(list: ArrClip[], c: ArrClip): ArrClip[] {
  const end = c.start + c.len
  return [...list.filter(e => e.start < c.start || e.start >= end).map(e => (e.start < c.start && e.start + e.len > c.start ? { ...e, len: c.start - e.start } : e)), c]
    .sort((a, b) => a.start - b.start)
}
const AUTO_ID = /^(volume|\d{1,10}:[a-z]{1,12})$/
const BEAT = 4 // breakpoints snap to beats
const withAuto = (s: DawState, t: number, id: string, fn: (pts: Point[]) => Point[]): DawState => {
  if (!s.auto[t] || !AUTO_ID.test(id)) return s
  const pts = fn(s.auto[t][id] ?? []).map(p => ({ step: clamp(Math.round(p.step / BEAT) * BEAT, 0, 512 * BAR), v: clamp(p.v, 0, 1) })).sort((a, b) => a.step - b.step)
  // One breakpoint per position: the later one wins.
  const one = pts.filter((p, i) => pts[i + 1]?.step !== p.step).slice(0, 128)
  const { [id]: _, ...rest } = s.auto[t]
  return { ...s, auto: s.auto.map((a, i) => (i === t ? (one.length ? { ...rest, [id]: one } : rest) : a)) }
}
/** A loop brace on whole bars inside the song: at least one bar long. What is not a number becomes the default. */
const loopOf = (start: unknown, len: unknown) => {
  const loopStart = Math.round(num(start, 0, 511 * BAR, 0) / BAR) * BAR
  return { loopStart, loopLen: clamp(Math.round(num(len, BAR, 512 * BAR, 4 * BAR) / BAR) * BAR, BAR, 512 * BAR - loopStart) }
}
const withArr = (s: DawState, t: number, fn: (list: ArrClip[]) => ArrClip[]): DawState => ({ ...s, arr: s.arr.map((l, i) => (i === t ? fn(l) : l)) })

const between = (v: number, a: number, b: number) => v >= Math.min(a, b) && v <= Math.max(a, b)
export const selectedTrack = (sel: Sel | null, t: number) =>
  !!sel && between(t, sel.t, sel.track ? sel.anchor?.t ?? sel.t : sel.t)
export const selectedSlot = (sel: Sel | null, t: number, slot: number) =>
  !!sel && !sel.track && between(t, sel.t, sel.anchor?.t ?? sel.t) && between(slot, sel.s, sel.anchor?.s ?? sel.s)

export function sessionRange(s: DawState) {
  const end = s.sel!, start = end.anchor ?? end
  const t = Math.min(start.t, end.t), row = Math.min(start.s, end.s)
  const clips = s.tracks.slice(t, Math.max(start.t, end.t) + 1).map(tr => tr.clips.slice(row, Math.max(start.s, end.s) + 1))
  return { t, row, clips }
}

// Check the entire destination before writing. A group never overwrites existing clips.
function pasteRange(s: DawState, t: number, row: number, clips: (Clip | null)[][]) {
  const height = clips[0]?.length
  if (!height || !clips.flat().some(Boolean) || row < 0 || row + height > SCENES || t < 0 || t + clips.length > s.tracks.length) return s
  let next = s
  for (const [x, column] of clips.entries()) {
    if (column.length !== height) return s
    for (const [y, clip] of column.entries()) {
      if (!clip) continue
      const sel = { t: t + x, s: row + y }
      const target = { ...next, sel }
      next = apply(target, { type: 'pasteClip', clip })
      if (next === target) return s
    }
  }
  return { ...next, sel: { t: t + clips.length - 1, s: row + height - 1, anchor: { t, s: row } } }
}

export function arrangementRange(s: DawState) {
  const end = s.arrSel, start = end?.anchor ?? end
  if (!start || !end) return null
  const a = s.arr[start.t]?.[start.i], b = s.arr[end.t]?.[end.i]
  if (!a || !b) return null
  const left = Math.min(a.start, b.start), right = Math.max(a.start + a.len, b.start + b.len)
  return { left, right, includes: (t: number, c: ArrClip) =>
    between(t, start.t, end.t) && c.start < right && c.start + c.len > left }
}

// Move or copy a time range together, preserving offsets between tracks.
function shiftArrangement(s: DawState, delta?: number) {
  const x = s.arrSel, range = arrangementRange(s)
  if (!range || !x?.anchor) return s
  const picked = s.arr.map((lane, t) => lane.filter(c => range.includes(t, c)))
  const blocks = picked.flat()
  const left = Math.min(...blocks.map(c => c.start))
  const shift = delta === undefined ? Math.max(...blocks.map(c => c.start + c.len)) - left : Math.max(-left, delta)
  if (!shift) return s
  const arr = s.arr.map((lane, t) => {
    const keep = delta === undefined ? lane : lane.filter(c => !range.includes(t, c))
    return picked[t].reduce((out, b) => place(out, { ...b, start: b.start + shift }), keep)
  })
  const shifted = (p: Block) => ({ t: p.t, i: arr[p.t].findIndex(b => b.start === s.arr[p.t][p.i].start + shift) })
  return { ...s, arr, arrSel: { ...shifted(x), anchor: shifted(x.anchor) } }
}

function apply(s: DawState, a: Action): DawState {
  switch (a.type) {
    // Stopping ends an Arrangement recording ("To finish recording, press the Arrangement Record button again, or stop playback").
    case 'togglePlay': return { ...s, playing: !s.playing, rec: s.playing ? false : s.rec }
    // Stop while stopped goes back to the start of the song (Live: double-click Stop).
    case 'stop': return s.playing ? { ...s, playing: false, rec: false } : s.insert ? { ...s, insert: 0 } : s
    case 'arrRec': return s.rec ? { ...s, rec: false } : { ...s, rec: true, playing: true }
    // "Arrangement playback does not resume until you explicitly tell Live to resume by clicking the Back to Arrangement button."
    case 'backToArr': return s.over.some(Boolean) ? { ...s, over: s.over.map(() => false), playingSlot: s.playingSlot.map(() => null) } : s
    case 'insert': return { ...s, insert: clamp(Math.round(a.step / BAR) * BAR, 0, 512 * BAR), arrSel: null }
    case 'arrRecord': {
      // "Live has copied the clips you launched during recording into the Arrangement."
      const c = s.tracks[a.t]?.clips[a.slot]
      if (!c || a.len < 1 || a.start < 0) return s
      return withArr(s, a.t, l => place(l, { start: a.start, len: a.len, clip: { ...c, notes: c.notes.map(n => ({ ...n })) } }))
    }
    // Manual 6.6: "To repeatedly play a section of the Arrangement, activate the Arrangement Loop using the toggle in the Control Bar."
    case 'loop': return { ...s, loop: !s.loop }
    // "Clicking on the loop brace is a shortcut for executing the Edit menu's Select Loop command, which selects all
    // material within the loop." ponytail: the brace itself is selected; there is no time selection here to put on the material.
    case 'loopSelect': return s.braceSel ? s : { ...s, braceSel: true, arrSel: null }
    // "dragging from the left or right edge adjusts the loop start/end points, while dragging the brace bar horizontally
    // moves the loop without changing its length". ponytail: the grid is one bar.
    case 'loopSet': {
      const r = loopOf(a.start, a.len)
      return r.loopStart === s.loopStart && r.loopLen === s.loopLen && s.braceSel ? s : { ...s, ...r, braceSel: true, arrSel: null }
    }
    case 'loopSelection': {
      // "The Loop Selection command in the Edit menu can be used to turn on the Arrangement loop and set the loop brace
      // to the current time selection. The corresponding shortcut for this command is Ctrl L (Win) / Cmd L (Mac), which
      // can also be used toggle the Arrangement loop on or off when a clip or time is selected." The selection here is
      // the selected clip, rounded to bars. Nothing selected: the switch only (Live Keyboard Shortcuts, Arrangement
      // View: "Toggle Loop Brace"). Pressed again on a clip that is looped already, it switches the loop off.
      const range = arrangementRange(s)
      if (!range) return { ...s, loop: !s.loop }
      const r = loopOf(range.left, range.right - range.left)
      return s.loop && r.loopStart === s.loopStart && r.loopLen === s.loopLen ? { ...s, loop: false } : { ...s, ...r, loop: true }
    }
    case 'autoMode': return { ...s, autoMode: !s.autoMode }
    case 'autoShow': return s.autoShow[a.t] !== undefined && AUTO_ID.test(a.id) ? { ...s, autoShow: s.autoShow.map((x, i) => (i === a.t ? a.id : x)) } : s
    // "Double-click anywhere in the envelope display" creates a breakpoint; "Click and drag a breakpoint to move it"; clicking one deletes it.
    case 'autoPoint': return withAuto(s, a.t, a.id, p => [...p.filter(x => x.step !== Math.round(a.step / BEAT) * BEAT), { step: a.step, v: a.v }])
    case 'autoMove': return withAuto(s, a.t, a.id, p => p.map((x, i) => (i === a.i ? { step: a.step, v: a.v } : x)))
    case 'autoDelete': return withAuto(s, a.t, a.id, p => p.filter((_, i) => i !== a.i))
    // Selecting a clip also selects its track, so the Devices panel follows.
    case 'addTrack': {
      // Live: dropping an instrument on the empty area next to the tracks makes a new MIDI track with it.
      const i = s.tracks.length
      if (i >= MAX_TRACKS || !Object.hasOwn(TRACK_LABEL, a.kind)) return s
      return {
        ...s, tracks: [...s.tracks, track(`${i + 1} ${TRACK_LABEL[a.kind]}`, a.kind, TRACK_COLORS[i])], playingSlot: [...s.playingSlot, null],
        arr: [...s.arr, []], over: [...s.over, false], auto: [...s.auto, {}], autoShow: [...s.autoShow, 'volume'], sel: { t: i, s: s.sel?.s ?? 0 }, selNotes: [], detail: 'clip',
      }
    }
    case 'deleteTrack': {
      if (a.group && s.sel?.track && s.sel.anchor && selectedTrack(s.sel, a.t)) {
        let next: DawState = { ...s, sel: { t: s.sel.t, s: s.sel.s } }
        for (let i = s.tracks.length - 1; i >= BASE_TRACKS; i--) {
          if (selectedTrack(s.sel, i)) next = apply(next, { type: 'deleteTrack', t: i })
        }
        return next
      }
      const t = a.t
      if (!Number.isInteger(t) || t < BASE_TRACKS || t >= s.tracks.length) return s
      const cut = <T,>(l: T[]) => l.filter((_, i) => i !== t)
      // A sidechain that listened to the deleted track has no input now; later tracks move one place to the left.
      const tracks = cut(s.tracks).map((tr, i) => ({
        ...tr, name: i >= t ? tr.name.replace(/^\d+ /, `${i + 1} `) : tr.name, color: i >= t ? TRACK_COLORS[i] : tr.color,
        devices: tr.devices.map(d => (d.type !== 'Compressor' || d.p.sc < t ? d : { ...d, p: { ...d.p, sc: Math.round(d.p.sc) === t ? -1 : d.p.sc - 1 } })),
      }))
      return {
        ...s, tracks, playingSlot: cut(s.playingSlot), arr: cut(s.arr), over: cut(s.over), auto: cut(s.auto), autoShow: cut(s.autoShow),
        sel: s.sel && { t: s.sel.t >= t ? Math.max(0, s.sel.t - 1) : s.sel.t, s: s.sel.s }, selNotes: [], arrSel: null,
      }
    }
    case 'arrSelect': {
      if (!s.arr[a.t]?.[a.i]) return s
      const anchor = a.extend && s.arrSel && (s.arrSel.anchor ?? s.arrSel)
      const arrSel = { t: a.t, i: a.i, ...(anchor && { anchor }) }
      return { ...s, arrSel, sel: { t: a.t, s: s.sel?.s ?? 0 }, selNotes: s.sel?.t === a.t ? s.selNotes : [] }
    }
    case 'arrDelete': {
      const range = arrangementRange(s)
      return range ? { ...s, arr: s.arr.map((lane, t) => lane.filter(c => !range.includes(t, c))), arrSel: null } : s
    }
    case 'arrDuplicate': {
      // Edit > Duplicate (Cmd+D): the copy goes right after the selected clip.
      const x = s.arrSel, c = x && s.arr[x.t][x.i]
      if (!x || !c) return s
      if (x.anchor) return shiftArrangement(s)
      const copy = { ...c, start: c.start + c.len }, next = withArr(s, x.t, l => place(l, copy))
      return { ...next, arrSel: { t: x.t, i: next.arr[x.t].indexOf(copy) } }
    }
    case 'arrMove': {
      // "Dragging a clip moves it to another song position". ponytail: same track only, snapped to bars.
      const c = s.arr[a.t]?.[a.i], start = Math.max(0, Math.round(a.start / BAR) * BAR)
      if (!c || start === c.start) return s
      if (s.arrSel?.anchor && arrangementRange(s)?.includes(a.t, c)) return shiftArrangement(s, start - c.start)
      const moved = { ...c, start }, next = withArr(s, a.t, l => place(l.filter(e => e !== c), moved))
      return { ...next, arrSel: { t: a.t, i: next.arr[a.t].indexOf(moved) } }
    }
    case 'tempo': return { ...s, tempo: clamp(Math.round(a.bpm * 100) / 100, 20, 999) }
    case 'metronome': return { ...s, metronome: !s.metronome }
    case 'toggleView': return { ...s, arrSel: null, sel: s.sel && { t: s.sel.t, s: s.sel.s }, view: s.view === 'session' ? 'arrangement' : 'session' }
    case 'toggleDetail': return { ...s, detail: s.detail === 'clip' ? 'devices' : 'clip' }
    case 'detail': return { ...s, detail: a.to }
    case 'select': {
      const start = a.extend && s.sel && !!s.sel.track === !!a.track && (s.sel.anchor ?? s.sel)
      const sel = { t: a.t, s: a.s, ...(a.track && { track: true }), ...(start && { anchor: { t: start.t, s: start.s } }) }
      return { ...s, sel, selNotes: [], arrSel: null }
    }
    case 'createClip': {
      const t = a.t ?? s.sel?.t, slot = a.s ?? s.sel?.s
      if (t === undefined || slot === undefined || s.tracks[t].clips[slot]) return s
      const next = withTrack(s, t, tr => ({ ...tr, clips: tr.clips.map((c, i) => (i === slot ? { name: 'MIDI Clip', bars: 1, notes: [] } : c)) }))
      return { ...next, sel: { t, s: slot }, selNotes: [], detail: 'clip' }
    }
    case 'deleteClip': case 'cutClip': {
      const sel = s.sel
      if (sel?.track) return s
      if (sel?.anchor) {
        const tracks = s.tracks.map((tr, t) => ({ ...tr, clips: tr.clips.map((c, i) => selectedSlot(sel, t, i) ? null : c) }))
        return { ...s, tracks, sel: { t: sel.t, s: sel.s }, selNotes: [],
          playingSlot: s.playingSlot.map((p, t) => p !== null && selectedSlot(sel, t, p) ? null : p) }
      }
      if (!sel || !s.tracks[sel.t].clips[sel.s]) return s
      const next = withTrack(s, sel.t, tr => ({ ...tr, clips: tr.clips.map((c, i) => (i === sel.s ? null : c)) }))
      return { ...next, selNotes: [], playingSlot: s.playingSlot.map((p, i) => (i === sel.t && p === sel.s ? null : p)) }
    }
    case 'moveClip': {
      // Live: clips move around the Session grid by drag and drop. ponytail: same track and empty target only;
      // the manual does not say what a drop on a filled slot does, so we refuse it instead of guessing.
      const tr = s.tracks[a.t], c = tr?.clips[a.from]
      if (!c || a.from === a.to || a.to < 0 || a.to >= SCENES || tr.clips[a.to]) return s
      if (s.sel?.anchor && selectedSlot(s.sel, a.t, a.from)) {
        const { clips, row, t } = sessionRange(s), delta = a.to - a.from
        const cleared = apply(s, { type: 'deleteClip' })
        const moved = pasteRange(cleared, t, row + delta, clips)
        if (moved === cleared) return s
        return { ...moved, playingSlot: s.playingSlot.map((p, i) => p !== null && selectedSlot(s.sel, i, p) ? p + delta : p) }
      }
      const next = withTrack(s, a.t, x => ({ ...x, clips: x.clips.map((y, i) => (i === a.to ? c : i === a.from ? null : y)) }))
      return { ...next, sel: { t: a.t, s: a.to }, selNotes: [], playingSlot: s.playingSlot.map((p, i) => (i === a.t && p === a.from ? a.to : p)) }
    }
    case 'pasteRange': return s.sel ? pasteRange(s, s.sel.t, s.sel.s, a.clips) : s
    case 'pasteClip': {
      // Manual, Session View: clips move "by using Copy and Paste". ponytail: an empty slot only, as in moveClip: the
      // manual does not say what a paste on a filled slot does. Notes the target instrument has no key for are left out.
      const sel = s.sel, c = cleanClip(a.clip)
      if (!sel || !c || s.tracks[sel.t].clips[sel.s]) return s
      const rows = new Set(pitchRows(s.tracks[sel.t].kind).map(r => r.pitch))
      const copy = { ...c, notes: c.notes.filter(n => rows.has(n.pitch)) }
      return { ...withTrack(s, sel.t, tr => ({ ...tr, clips: tr.clips.map((x, i) => (i === sel.s ? copy : x)) })), selNotes: [], detail: 'clip' }
    }
    case 'pasteNotes': {
      // Manual, Editing MIDI, "Moving Notes": "Notes in the clipboard will be pasted starting at the location of the insert marker."
      // The first pasted note starts at `at`. What does not fit in the clip is left out or cut short; the pasted notes are selected.
      // ponytail: a note already on a pasted note's key and time is removed whole; Live would keep the part that does not overlap.
      const c = selectedClip(s), src = cleanClip({ bars: 4, notes: a.notes })!.notes
      if (!c || !src.length || !Number.isFinite(a.at)) return s
      const total = c.bars * STEPS_PER_BAR, rows = new Set(pitchRows(s.tracks[s.sel!.t].kind).map(r => r.pitch))
      const shift = clamp(Math.round(a.at), 0, total - 1) - Math.min(...src.map(n => n.step))
      const fit = src.map(n => ({ ...n, step: n.step + shift })).filter(n => n.step < total && rows.has(n.pitch)).map(n => ({ ...n, len: Math.min(n.len, total - n.step) }))
      const keep = c.notes.filter(o => !fit.some(n => n.pitch === o.pitch && n.step < o.step + o.len && o.step < n.step + n.len))
      const added = fit.slice(0, MAX_NOTES - keep.length)
      if (!added.length) return s
      return { ...withClip(s, cl => ({ ...cl, notes: [...keep, ...added] })), selNotes: added.map((_, i) => keep.length + i) }
    }
    case 'duplicateClip': {
      if (s.sel?.anchor && !s.sel.track) {
        const { t, row, clips } = sessionRange(s)
        for (let dest = row + clips[0].length; dest + clips[0].length <= SCENES; dest++) {
          const next = pasteRange(s, t, dest, clips)
          if (next !== s) return next
        }
        return s
      }
      // Live copies the clip into the slot below; we use the next free slot below.
      const sel = s.sel, c = selectedClip(s)
      if (!sel || !c) return s
      const target = s.tracks[sel.t].clips.findIndex((x, i) => i > sel.s && !x)
      if (target < 0) return s
      const copy = { ...c, notes: c.notes.map(n => ({ ...n })) }
      const next = withTrack(s, sel.t, tr => ({ ...tr, clips: tr.clips.map((x, i) => (i === target ? copy : x)) }))
      return { ...next, sel: { t: sel.t, s: target }, selNotes: [] }
    }
    case 'launch':
      if (!s.tracks[a.t].clips[a.s]) return s
      // "When a Session clip is launched, Live stops playing back that track's Arrangement in favor of the Session clip."
      return { ...s, playing: true, playingSlot: s.playingSlot.map((p, i) => (i === a.t ? a.s : p)), over: s.over.map((o, i) => o || i === a.t) }
    case 'stopTrack': return { ...s, playingSlot: s.playingSlot.map((p, i) => (i === a.t ? null : p)), over: s.over.map((o, i) => o || i === a.t) }
    case 'scene':
      return { ...s, playing: true, playingSlot: s.tracks.map(tr => (tr.clips[a.s] ? a.s : null)), over: s.over.map(() => true) }
    case 'stopAll': return { ...s, playingSlot: s.tracks.map(() => null), over: s.over.map(() => true) }
    case 'toggleNote': {
      const c = selectedClip(s)
      if (!c || a.step < 0 || a.step >= c.bars * STEPS_PER_BAR) return s
      const hit = c.notes.findIndex(n => n.pitch === a.pitch && a.step >= n.step && a.step < n.step + n.len)
      if (hit >= 0) return { ...withClip(s, cl => ({ ...cl, notes: cl.notes.filter((_, i) => i !== hit) })), selNotes: [] }
      const len = isKit(s.tracks[s.sel!.t].kind) ? 1 : 2
      const room = c.bars * STEPS_PER_BAR - a.step
      return { ...withClip(s, cl => ({ ...cl, notes: [...cl.notes, { pitch: a.pitch, step: a.step, len: Math.min(len, room), vel: 100 }] })), selNotes: [c.notes.length] }
    }
    case 'selectNote':
      if (a.i === null) return s.selNotes.length ? { ...s, selNotes: [] } : s
      return { ...s, selNotes: a.add ? [...new Set([...s.selNotes, a.i])] : [a.i] }
    case 'selectAll': {
      const c = selectedClip(s)
      return c && c.notes.length ? { ...s, selNotes: c.notes.map((_, i) => i) } : s
    }
    case 'deleteNote': case 'cutNotes':
      if (!s.selNotes.length) return s
      return { ...withClip(s, c => ({ ...c, notes: c.notes.filter((_, j) => !s.selNotes.includes(j)) })), selNotes: [] }
    case 'velocity':
      if (!s.selNotes.length) return s
      return withClip(s, c => ({ ...c, notes: c.notes.map((n, j) => (s.selNotes.includes(j) ? { ...n, vel: clamp(Math.round(a.vel), 1, 127) } : n)) }))
    case 'clipName': return withClip(s, c => ({ ...c, name: a.name }))
    case 'clipBars': {
      const bars = clamp(a.bars, 1, MAX_BARS)
      return { ...withClip(s, c => ({ ...c, bars, notes: c.notes.filter(n => n.step < bars * STEPS_PER_BAR) })), selNotes: [] }
    }
    case 'selectNotes': {
      const same = a.ids.length === s.selNotes.length && a.ids.every(i => s.selNotes.includes(i))
      return same ? s : { ...s, selNotes: a.ids }
    }
    case 'moveNotes': {
      // Dragging selected notes: vertical = pitch (by editor row), horizontal = time. The whole selection must fit.
      const c = selectedClip(s)
      if (!c || !s.selNotes.length || (!a.dRow && !a.dStep)) return s
      const rows = pitchRows(s.tracks[s.sel!.t].kind), total = c.bars * STEPS_PER_BAR
      const moved = c.notes.map((n, j) => {
        if (!s.selNotes.includes(j)) return n
        const r = rows.findIndex(x => x.pitch === n.pitch) + a.dRow
        return r < 0 || r >= rows.length || n.step + a.dStep < 0 || n.step + a.dStep + n.len > total ? null : { ...n, pitch: rows[r].pitch, step: n.step + a.dStep }
      })
      return moved.includes(null) ? s : withClip(s, cl => ({ ...cl, notes: moved as Note[] }))
    }
    case 'resizeNotes': {
      // Live manual, Editing MIDI, "Changing Note Length": "click on a note's left or right edge and drag it", and
      // "Shift plus the left or right arrow keys extends or shortens the duration of selected notes, according to the grid".
      // ponytail: the whole selection must fit (as in moveNotes), and a longer note does not cut a note it now overlaps.
      const c = selectedClip(s), dS = a.dStart ?? 0, dE = a.dEnd ?? 0
      if (!c || !s.selNotes.length || (!dS && !dE)) return s
      const total = c.bars * STEPS_PER_BAR
      const sized = c.notes.map((n, j) => {
        if (!s.selNotes.includes(j)) return n
        const step = n.step + dS, end = n.step + n.len + dE
        return step < 0 || end > total || end - step < 1 ? null : { ...n, step, len: end - step }
      })
      return sized.includes(null) ? s : withClip(s, cl => ({ ...cl, notes: sized as Note[] }))
    }
    case 'toggleDraw': return { ...s, draw: !s.draw }
    case 'selectLoop': return selectedClip(s) ? { ...s, loopSel: true, selNotes: [] } : s
    case 'velocityBy':
      if (!s.selNotes.length) return s
      return withClip(s, c => ({ ...c, notes: c.notes.map((n, j) => (s.selNotes.includes(j) ? { ...n, vel: clamp(n.vel + a.delta, 1, 127) } : n)) }))
    case 'dupLoop': {
      // Live: with the loop brace selected, Cmd+D (Edit > Duplicate Loop) doubles the loop and repeats its notes.
      const c = selectedClip(s)
      if (!c || c.bars * 2 > MAX_BARS) return s
      const shift = c.bars * STEPS_PER_BAR
      return { ...withClip(s, cl => ({ ...cl, bars: cl.bars * 2, notes: [...cl.notes, ...cl.notes.map(n => ({ ...n, step: n.step + shift }))] })), selNotes: [] }
    }
    case 'transpose': {
      // Like Live: arrows move the selected notes. The rows of a kit are fixed sounds, so a kit does not transpose.
      const c = selectedClip(s)
      if (!c || !s.selNotes.length || isKit(s.tracks[s.sel!.t].kind)) return s
      return withClip(s, cl => ({ ...cl, notes: cl.notes.map((n, j) => (s.selNotes.includes(j) ? { ...n, pitch: clamp(n.pitch + a.semis, 0, 127) } : n)) }))
    }
    // "Clicking on a track's mixer or device controls will display this control's envelope on the clip track."
    case 'volume': return { ...withTrack(s, a.t, tr => ({ ...tr, volume: clamp(a.db, -60, 6) })), autoShow: s.autoShow.map((x, i) => (i === a.t ? 'volume' : x)) }
    case 'pan': return withTrack(s, a.t, tr => ({ ...tr, pan: clamp(Math.round(a.pan), -50, 50) }))
    case 'mute': case 'solo': {
      const group = s.sel?.track && selectedTrack(s.sel, a.t)
      const value = !s.tracks[a.t][a.type]
      return { ...s, tracks: s.tracks.map((tr, t) => t === a.t || (group && selectedTrack(s.sel, t)) ? { ...tr, [a.type]: value } : tr) }
    }
    case 'addDevice': {
      const n = s.tracks[a.t]?.devices.length ?? 0
      if (n >= MAX_DEVICES) return s
      const d: Device = { id: nextDeviceId(s), type: a.device, on: true, p: { ...DEVICE_DEFAULTS[a.device] } }
      const at = typeof a.at === 'number' && Number.isFinite(a.at) ? clamp(Math.round(a.at), 0, n) : n
      return { ...withTrack(s, a.t, tr => ({ ...tr, devices: insertAt(tr.devices, at, d) })), detail: 'devices', sel: { t: a.t, s: s.sel?.t === a.t ? s.sel.s : 0 }, selNotes: s.sel?.t === a.t ? s.selNotes : [] }
    }
    case 'removeDevice': {
      // The envelopes of the device's controls go with it, so a later device can never inherit them.
      if (!s.tracks[a.t]?.devices.some(d => d.id === a.id)) return s
      const ids = new Set(a.ids ?? [a.id])
      const mine = (id: string) => ids.has(Number(id.split(':')[0]))
      return {
        ...withTrack(s, a.t, tr => ({ ...tr, devices: tr.devices.filter(d => !ids.has(d.id)) })),
        auto: s.auto.map((lanes, i) => (i === a.t ? Object.fromEntries(Object.entries(lanes).filter(([id]) => !mine(id))) : lanes)),
        autoShow: s.autoShow.map((id, i) => (i === a.t && mine(id) ? 'volume' : id)),
      }
    }
    case 'moveDevice': {
      // Manual, Using Devices: "To change the order of devices, drag a device by its title bar and drop it next to any
      // of the other devices". The device keeps its id, so its envelopes follow it.
      const list = s.tracks[a.t]?.devices ?? [], from = list.findIndex(d => d.id === a.id)
      if (from < 0 || !Number.isFinite(a.to)) return s
      const picked = list.filter(d => a.ids?.includes(d.id) ?? d.id === a.id)
      const rest = list.filter(d => !picked.includes(d))
      const at = list.slice(0, clamp(Math.round(a.to), 0, list.length)).filter(d => !picked.includes(d)).length
      const devices = [...rest.slice(0, at), ...picked, ...rest.slice(at)]
      return list.every((d, i) => devices[i] === d) ? s : withTrack(s, a.t, tr => ({ ...tr, devices }))
    }
    case 'duplicateDevice': {
      const list = s.tracks[a.t]?.devices ?? []
      const picked = list.filter(d => a.ids?.includes(d.id) ?? d.id === a.id)
      if (!picked.length || list.length + picked.length > MAX_DEVICES) return s
      const at = list.indexOf(picked[picked.length - 1]) + 1, id = nextDeviceId(s)
      const copies = picked.map((d, i) => ({ ...d, id: id + i, p: { ...d.p } }))
      return withTrack(s, a.t, tr => ({ ...tr, devices: [...list.slice(0, at), ...copies, ...list.slice(at)] }))
    }
    case 'toggleDevice': return withTrack(s, a.t, tr => ({ ...tr, devices: tr.devices.map(d => (d.id === a.id ? { ...d, on: !d.on } : d)) }))
    case 'param':
      return { ...withTrack(s, a.t, tr => ({ ...tr, devices: tr.devices.map(d => (d.id === a.id ? { ...d, p: { ...d.p, [a.key]: a.value } } : d)) })), autoShow: s.autoShow.map((x, i) => (i === a.t && AUTO_ID.test(`${a.id}:${a.key}`) ? `${a.id}:${a.key}` : x)) }
    case 'synth': {
      const def = SYNTH_PARAMS.find(p => p.key === a.key), tr = s.tracks[a.t]
      if (!def || !tr || !SYNTH_DEFAULTS[tr.kind] || !Number.isFinite(a.value)) return s
      const value = clamp(def.step ? Math.round(a.value / def.step) * def.step : a.value, def.min, def.max)
      return withTrack(s, a.t, t => ({ ...t, synth: { ...synthOf(t)!, [a.key]: value } }))
    }
    case 'answer': case 'mark': return { ...s }
    case 'load': return a.state
    default: return s // an action type this build does not know (a teacher on a newer build)
  }
}

const CONTINUOUS = new Set(['arrMove', 'loopSet', 'insert', 'autoMove', 'tempo', 'velocity', 'velocityBy', 'selectNotes', 'moveNotes', 'resizeNotes', 'clipName', 'volume', 'pan', 'param', 'synth'])
// Selecting anything else deselects the loop brace.
const DESELECTS_LOOP = new Set(['select', 'selectNote', 'selectNotes', 'selectAll', 'toggleNote', 'createClip', 'deleteClip', 'duplicateClip', 'moveClip', 'cutClip', 'pasteClip', 'pasteNotes'])

export function reduce(s: DawState, a: Action & { via?: string }): DawState {
  let next = apply(s, a)
  if (s.loopSel && DESELECTS_LOOP.has(a.type)) next = { ...next, loopSel: false }
  // One thing is selected at a time: a clip, a track or the insert marker takes the selection from the Arrangement's brace.
  if (s.braceSel && (a.type === 'arrSelect' || a.type === 'insert' || a.type === 'select')) next = { ...next, braceSel: false }
  if (next === s || a.type === 'load') return next
  // Continuous controls fire many times per drag; log them once per run.
  const entry = a.type === 'answer' || a.type === 'mark' ? `${a.type}:${a.value}` : a.type + (a.via ? ':' + a.via : '')
  const repeat = CONTINUOUS.has(a.type) && s.log[s.log.length - 1] === entry
  const log = repeat ? s.log : [...s.log, entry] // ponytail: unbounded, fine for one lesson session
  return { ...next, log }
}

// ---- automation values ----
const LOG_PARAMS = new Set(['Auto Filter:freq', 'Compressor:ratio', 'Reverb:decay', 'EQ Eight:lowcut', 'EQ Eight:freq', 'Chorus-Ensemble:rate']) // knobs with a logarithmic scale (as in Devices.tsx)
/** Envelope value (0..1) at a song position, or null when the control has no automation. Straight lines between breakpoints. */
export function autoAt(s: DawState, t: number, id: string, at: number): number | null {
  const pts = s.auto[t]?.[id]
  if (!pts?.length) return null
  const j = pts.findIndex(p => p.step > at)
  if (j === 0) return pts[0].v
  if (j < 0) return pts[pts.length - 1].v
  const a = pts[j - 1], b = pts[j]
  return a.v + ((b.v - a.v) * (at - a.step)) / (b.step - a.step)
}
/** Where a control stands now, as 0..1 on its own scale: the height of its envelope before the first breakpoint is set. */
export function controlNorm(s: DawState, t: number, id: string): number {
  if (id === 'volume') return (s.tracks[t].volume + 60) / 66
  const [dev, key] = id.split(':'), d = s.tracks[t].devices.find(x => String(x.id) === dev), r = d && PARAM_RANGE[d.type][key]
  if (!d || !r) return 0
  return LOG_PARAMS.has(`${d.type}:${key}`) ? Math.log(d.p[key] / r[0]) / Math.log(r[1] / r[0]) : (d.p[key] - r[0]) / (r[1] - r[0])
}
/** Track volume in dB at a song position: the envelope's value, or the fader's when there is no automation. */
export const volumeAt = (s: DawState, t: number, at: number) => { const v = autoAt(s, t, 'volume', at); return v === null ? s.tracks[t].volume : -60 + v * 66 }
/** A device with its automated parameters set to their value at a song position. */
export function deviceAt(s: DawState, t: number, d: Device, at: number): Device {
  let p = d.p
  for (const [key, [lo, hi]] of Object.entries(PARAM_RANGE[d.type])) {
    const v = autoAt(s, t, `${d.id}:${key}`, at)
    if (v !== null) p = { ...p, [key]: LOG_PARAMS.has(`${d.type}:${key}`) ? lo * (hi / lo) ** v : lo + v * (hi - lo) }
  }
  return p === d.p ? d : { ...d, p }
}

// ---- query helpers shared by lessons and tests ----
export const steps = (c: Clip | null, pitch: number) =>
  (c?.notes ?? []).filter(n => n.pitch === pitch).map(n => n.step).sort((a, b) => a - b)

export const sameSteps = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i])

// ---- data from other people's browsers (classroom) ----
const PARAM_RANGE: Record<DeviceType, Record<string, [number, number]>> = {
  'Auto Filter': { freq: [20, 20000], res: [0, 1] },
  Compressor: { threshold: [-60, 0], ratio: [1, 20], sc: [-1, 7] },
  Delay: { time: [1, 8], feedback: [0, 0.95], mix: [0, 1] },
  'EQ Eight': { lowcut: [20, 2000], freq: [50, 15000], gain: [-15, 15] },
  Reverb: { decay: [0.2, 10], mix: [0, 1] },
  // The manual gives no range for Saturator's and Chorus-Ensemble's controls, and for Utility only "-infinite dB to
  // +35 dB" for Gain and "values above 100%" for Width. The other limits are our choice. -60 dB stands for -inf.
  Saturator: { drive: [0, 36], output: [-36, 0], satwet: [0, 1] },
  'Chorus-Ensemble': { rate: [0.1, 10], amount: [0, 1], chowet: [0, 1] },
  Utility: { utilgain: [-60, 35], width: [0, 2] },
}
const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def)
const int = (v: unknown, lo: number, hi: number, def: number) => Math.round(num(v, lo, hi, def))
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

/**
 * Rebuild a state that came over the network into one that is safe to draw and to play: fixed tracks,
 * every number in the range the controls allow, nothing unknown kept. Returns null when it is not a state at all.
 * A valid state comes back unchanged in value (the test checks this for every lesson).
 */
function cleanClip(raw: unknown, arrangement = false): Clip | null {
  if (!raw || typeof raw !== 'object') return null
  const c = obj(raw), bars = (arrangement ? [1, 2, 4, 8] : [1, 2, 4]).includes(c.bars as number) ? (c.bars as number) : 1, total = bars * STEPS_PER_BAR
  const notes = (Array.isArray(c.notes) ? c.notes : []).slice(0, MAX_NOTES).map(obj).map(n => {
    const step = int(n.step, 0, total - 1, 0)
    return { pitch: int(n.pitch, 0, 127, 60), step, len: int(n.len, 1, total - step, 1), vel: int(n.vel, 1, 127, 100) }
  })
  return { name: String(c.name ?? '').slice(0, 60), bars, notes }
}

export function sanitize(x: unknown, log: string[] = []): DawState | null {
  const s = obj(x)
  if (!Array.isArray(s.tracks)) return null
  const first = initialState().tracks
  const tracks = Array.from({ length: clamp(s.tracks.length, BASE_TRACKS, MAX_TRACKS) }, (_, i): Track => {
    const t = obj((s.tracks as unknown[])[i])
    // Added tracks bring their own instrument and name; the colour follows the position.
    const kind: Kind = Object.hasOwn(TRACK_LABEL, t.kind as string) ? (t.kind as Kind) : 'keys'
    const base = first[i] ?? track(String(t.name ?? '').slice(0, 24) || `${i + 1} ${TRACK_LABEL[kind]}`, kind, TRACK_COLORS[i])
    const clips = base.clips.map((_, j) => cleanClip((Array.isArray(t.clips) ? t.clips : [])[j]))
    const devices = (Array.isArray(t.devices) ? t.devices : []).slice(0, MAX_DEVICES).map(obj).filter(d => Object.hasOwn(PARAM_RANGE, d.type as string)).map((d, k): Device => {
      const type = d.type as DeviceType, p = obj(d.p)
      return { id: int(d.id, 0, 1e9, k), type, on: d.on !== false, p: Object.fromEntries(Object.entries(PARAM_RANGE[type]).map(([key, [lo, hi]]) => [key, num(p[key], lo, hi, DEVICE_DEFAULTS[type][key])])) }
    }).filter((d, k, all) => all.findIndex(x => x.id === d.id) === k) // one device per id: envelopes and the chain tell devices apart by it
    // Name, kind and colour of the course's own tracks never change: take ours, not theirs.
    // A patch only where the kind has a synth and the state brought one: a track on the default patch keeps no key.
    const patch = SYNTH_DEFAULTS[base.kind] && t.synth && typeof t.synth === 'object' ? obj(t.synth) : null
    const synth = patch ? { synth: Object.fromEntries(SYNTH_PARAMS.map(p => [p.key, num(patch[p.key], p.min, p.max, SYNTH_DEFAULTS[base.kind]![p.key])])) } : {}
    return { ...base, clips, devices, ...synth, volume: num(t.volume, -60, 6, 0), pan: int(t.pan, -50, 50, 0), mute: t.mute === true, solo: t.solo === true }
  })
  const rawSel = s.sel && typeof s.sel === 'object' ? obj(s.sel) : null
  const slot = (v: Record<string, unknown>) => ({ t: int(v.t, 0, tracks.length - 1, 0), s: int(v.s, 0, SCENES - 1, 0) })
  const sel = rawSel && { ...slot(rawSel), ...(rawSel.track === true && { track: true }),
    ...(rawSel.anchor && typeof rawSel.anchor === 'object' ? { anchor: slot(obj(rawSel.anchor)) } : {}) }
  const count = sel ? tracks[sel.t].clips[sel.s]?.notes.length ?? 0 : 0
  const arr = tracks.map((_, i) => (Array.isArray(s.arr) && Array.isArray(s.arr[i]) ? (s.arr[i] as unknown[]) : []).slice(0, 64).map(obj).flatMap((e): ArrClip[] => {
    const clip = cleanClip(e.clip, true)
    return clip ? [{ start: int(e.start, 0, 512 * BAR, 0), len: int(e.len, 1, 512 * BAR, BAR), clip }] : []
  }))
  const block = (v: unknown) => {
    const { t, i } = obj(v)
    return typeof t === 'number' && typeof i === 'number' && arr[t]?.[i] ? { t, i } : null
  }
  const end = block(s.arrSel), anchor = block(obj(s.arrSel).anchor)
  return {
    view: s.view === 'arrangement' ? 'arrangement' : 'session', detail: s.detail === 'devices' ? 'devices' : 'clip',
    playing: s.playing === true, tempo: num(s.tempo, 20, 999, 120), metronome: s.metronome === true, tracks,
    playingSlot: tracks.map((_, i) => { const v = (Array.isArray(s.playingSlot) ? s.playingSlot : [])[i]; return typeof v === 'number' ? int(v, 0, SCENES - 1, 0) : null }),
    sel, selNotes: (Array.isArray(s.selNotes) ? s.selNotes : []).filter((i): i is number => Number.isInteger(i) && i >= 0 && i < count).slice(0, 1024),
    draw: s.draw === true, loopSel: s.loopSel === true,
    arr, arrSel: end && { ...end, ...(anchor && { anchor }) },
    auto: tracks.map((_, i) => Object.fromEntries(Object.entries(obj((Array.isArray(s.auto) ? s.auto : [])[i])).filter(([id, pts]) => AUTO_ID.test(id) && Array.isArray(pts) && pts.length).slice(0, 16)
      .map(([id, pts]) => [id, (pts as unknown[]).slice(0, 128).map(obj).map(p => ({ step: int(p.step, 0, 512 * BAR, 0), v: num(p.v, 0, 1, 0) }))]))),
    autoShow: tracks.map((_, i) => { const id = (Array.isArray(s.autoShow) ? s.autoShow : [])[i]; return typeof id === 'string' && AUTO_ID.test(id) ? id : 'volume' }),
    autoMode: s.autoMode === true,
    loop: s.loop === true, ...loopOf(s.loopStart, s.loopLen), braceSel: s.braceSel === true, // a set from before the loop: off, bar 1, four bars
    insert: int(s.insert, 0, 512 * BAR, 0), rec: s.rec === true, over: tracks.map((_, i) => (Array.isArray(s.over) ? s.over : [])[i] === true), log,
  }
}

/** A set as text, for saving: the state without the action trail, stopped. */
export const pack = (s: DawState) => JSON.stringify({ ...s, log: [], playing: false, rec: false })
/** A saved set back into a state that is safe to draw and play, or null when the text is not a set. */
export function unpack(json: string): DawState | null {
  try { return sanitize(JSON.parse(json)) } catch { return null }
}

/** Apply an action that came over the network (the teacher has control). A bad one changes nothing. */
export function reduceRemote(s: DawState, a: unknown): DawState {
  const act = obj(a)
  if (typeof act.type !== 'string' || act.type === 'load' || act.type === 'answer' || act.type === 'mark') return s
  try {
    const next = reduce(s, act as never)
    return next === s ? s : sanitize(next, next.log) ?? s
  } catch { return s }
}

/** Same key: the later action makes the earlier one redundant (absolute values set during a drag). */
function sameTarget(a: Action): string | null {
  switch (a.type) {
    case 'tempo': case 'velocity': case 'selectNotes': case 'clipName': return a.type
    case 'volume': case 'pan': return `${a.type}:${a.t}`
    case 'param': return `param:${a.t}:${a.id}:${a.key}`
    case 'synth': return `synth:${a.t}:${a.key}`
    default: return null
  }
}
/**
 * Shorten a queue of actions for the network without changing the result: in a run of the same continuous action,
 * keep only the last absolute value, and add up same-direction velocity nudges. Order is kept and no other action
 * is dropped. `moveNotes` stays as it is: a refused move in the middle of a drag makes the sum differ.
 */
export function coalesce<T extends Action>(list: T[]): T[] {
  const out: T[] = []
  for (const a of list) {
    const prev = out[out.length - 1]
    const key = sameTarget(a)
    if (prev && key && sameTarget(prev) === key) out[out.length - 1] = a
    else if (prev?.type === 'velocityBy' && a.type === 'velocityBy' && Math.sign(prev.delta) === Math.sign(a.delta)) out[out.length - 1] = { ...a, delta: prev.delta + a.delta }
    else out.push(a)
  }
  return out
}

// Both real history and solution replays describe the note the shortcut actually changed.
export function historyLog(before: DawState, after: DawState, dir: 'undo' | 'redo', via?: 'kbd') {
  const entry = dir + (via ? ':' + via : '')
  const log = [...before.log, entry]
  const [withNote, without] = dir === 'undo' ? [before, after] : [after, before]
  const a = selectedClip(withNote), b = selectedClip(without)
  if (a && b && a.notes.length === b.notes.length + 1) {
    const added = a.notes.filter(n => !b.notes.some(m => m.pitch === n.pitch && m.step === n.step))
    if (added.length === 1) log.push(`${entry}:note:${withNote.sel?.t}:${withNote.sel?.s}:${added[0].pitch}:${added[0].step}`)
  }
  return log
}
