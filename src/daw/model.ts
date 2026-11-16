// Pure state model of the simulated DAW. No DOM, no audio: lessons check this state.

export type Kind = 'drums' | 'bass' | 'keys'
export interface Note { pitch: number; step: number; len: number; vel: number }
export interface Clip { name: string; bars: number; notes: Note[] }
export type DeviceType = 'Auto Filter' | 'Compressor' | 'Delay' | 'EQ Eight' | 'Reverb'
export interface Device { id: number; type: DeviceType; on: boolean; p: Record<string, number> }
export interface Track {
  name: string; kind: Kind; color: string
  clips: (Clip | null)[]
  volume: number // dB, -60..6
  pan: number // -50 (L) .. 50 (R)
  mute: boolean; solo: boolean
  devices: Device[]
}
export interface Sel { t: number; s: number }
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
  log: string[] // action trail, lets lessons demand a specific technique (e.g. a shortcut)
}

export const SCENES = 8
export const STEPS_PER_BAR = 16

export const DRUM_ROWS = [
  { pitch: 46, name: 'Open Hat' },
  { pitch: 42, name: 'Closed Hat' },
  { pitch: 39, name: 'Clap' },
  { pitch: 38, name: 'Snare' },
  { pitch: 36, name: 'Kick' },
]
export const KICK = 36, SNARE = 38, CLAP = 39, HAT = 42, OPEN_HAT = 46

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const noteName = (p: number) => NOTE_NAMES[p % 12] + (Math.floor(p / 12) - 2)

/** The octave a fresh clip opens on. */
export const homePitch = (kind: Kind) => (kind === 'bass' ? 42 : 66)

export function pitchRows(kind: Kind): { pitch: number; name: string }[] {
  if (kind === 'drums') return DRUM_ROWS
  // Three octaves per instrument, scrollable in the editor. Lessons use the middle one (C1.. for bass, C3.. for keys).
  const low = kind === 'bass' ? 24 : 48 // C0 / C2 in Live's octave naming
  return Array.from({ length: 37 }, (_, i) => low + 36 - i).map(p => ({ pitch: p, name: noteName(p) }))
}

export const DEVICE_DEFAULTS: Record<DeviceType, Record<string, number>> = {
  'Auto Filter': { freq: 20000, res: 0.2 },
  Compressor: { threshold: -12, ratio: 2 },
  // Delay in Sync mode: the time is a number of sixteenth notes (manual, Delay: "tempo-synced beat divisions").
  Delay: { time: 4, feedback: 0.5, mix: 0.5 },
  // ponytail: two of EQ Eight's eight filters, a 12 dB low cut and one peak. Add bands when a lesson needs them.
  'EQ Eight': { lowcut: 20, freq: 1000, gain: 0 },
  Reverb: { decay: 2, mix: 0.3 },
}

const emptySlots = () => Array<Clip | null>(SCENES).fill(null)
const track = (name: string, kind: Kind, color: string): Track =>
  ({ name, kind, color, clips: emptySlots(), volume: 0, pan: 0, mute: false, solo: false, devices: [] })

export function initialState(): DawState {
  return {
    view: 'session', detail: 'clip', playing: false, tempo: 120, metronome: false,
    tracks: [track('1 Drums', 'drums', '#ff7a3d'), track('2 Bass', 'bass', '#58c4a7'), track('3 Keys', 'keys', '#8fa8ff')],
    playingSlot: [null, null, null], sel: null, selNotes: [], draw: false, loopSel: false, log: [],
  }
}

export type Action =
  | { type: 'togglePlay' } | { type: 'stop' }
  | { type: 'tempo'; bpm: number }
  | { type: 'metronome' }
  | { type: 'toggleView' } | { type: 'toggleDetail' } | { type: 'detail'; to: 'clip' | 'devices' }
  | { type: 'select'; t: number; s: number }
  | { type: 'createClip'; t?: number; s?: number }
  | { type: 'deleteClip' } | { type: 'duplicateClip' }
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
  | { type: 'addDevice'; t: number; device: DeviceType }
  | { type: 'removeDevice'; t: number; id: number }
  | { type: 'toggleDevice'; t: number; id: number }
  | { type: 'param'; t: number; id: number; key: string; value: number }
  | { type: 'answer'; value: string } // quiz answer: only leaves a log entry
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

let deviceIds = 1

function apply(s: DawState, a: Action): DawState {
  switch (a.type) {
    case 'togglePlay': return { ...s, playing: !s.playing }
    case 'stop': return { ...s, playing: false }
    case 'tempo': return { ...s, tempo: clamp(Math.round(a.bpm * 100) / 100, 20, 999) }
    case 'metronome': return { ...s, metronome: !s.metronome }
    case 'toggleView': return { ...s, view: s.view === 'session' ? 'arrangement' : 'session' }
    case 'toggleDetail': return { ...s, detail: s.detail === 'clip' ? 'devices' : 'clip' }
    case 'detail': return { ...s, detail: a.to }
    case 'select': return { ...s, sel: { t: a.t, s: a.s }, selNotes: [] }
    case 'createClip': {
      const t = a.t ?? s.sel?.t, slot = a.s ?? s.sel?.s
      if (t === undefined || slot === undefined || s.tracks[t].clips[slot]) return s
      const next = withTrack(s, t, tr => ({ ...tr, clips: tr.clips.map((c, i) => (i === slot ? { name: 'MIDI Clip', bars: 1, notes: [] } : c)) }))
      return { ...next, sel: { t, s: slot }, selNotes: [], detail: 'clip' }
    }
    case 'deleteClip': {
      const sel = s.sel
      if (!sel || !s.tracks[sel.t].clips[sel.s]) return s
      const next = withTrack(s, sel.t, tr => ({ ...tr, clips: tr.clips.map((c, i) => (i === sel.s ? null : c)) }))
      return { ...next, selNotes: [], playingSlot: s.playingSlot.map((p, i) => (i === sel.t && p === sel.s ? null : p)) }
    }
    case 'moveClip': {
      // Live: clips move around the Session grid by drag and drop. ponytail: same track and empty target only;
      // the manual does not say what a drop on a filled slot does, so we refuse it instead of guessing.
      const tr = s.tracks[a.t], c = tr?.clips[a.from]
      if (!c || a.from === a.to || a.to < 0 || a.to >= SCENES || tr.clips[a.to]) return s
      const next = withTrack(s, a.t, x => ({ ...x, clips: x.clips.map((y, i) => (i === a.to ? c : i === a.from ? null : y)) }))
      return { ...next, sel: { t: a.t, s: a.to }, selNotes: [], playingSlot: s.playingSlot.map((p, i) => (i === a.t && p === a.from ? a.to : p)) }
    }
    case 'duplicateClip': {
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
      return { ...s, playing: true, playingSlot: s.playingSlot.map((p, i) => (i === a.t ? a.s : p)) }
    case 'stopTrack': return { ...s, playingSlot: s.playingSlot.map((p, i) => (i === a.t ? null : p)) }
    case 'scene':
      return { ...s, playing: true, playingSlot: s.tracks.map(tr => (tr.clips[a.s] ? a.s : null)) }
    case 'stopAll': return { ...s, playingSlot: s.tracks.map(() => null) }
    case 'toggleNote': {
      const c = selectedClip(s)
      if (!c || a.step < 0 || a.step >= c.bars * STEPS_PER_BAR) return s
      const hit = c.notes.findIndex(n => n.pitch === a.pitch && a.step >= n.step && a.step < n.step + n.len)
      if (hit >= 0) return { ...withClip(s, cl => ({ ...cl, notes: cl.notes.filter((_, i) => i !== hit) })), selNotes: [] }
      const len = s.tracks[s.sel!.t].kind === 'drums' ? 1 : 2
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
    case 'deleteNote':
      if (!s.selNotes.length) return s
      return { ...withClip(s, c => ({ ...c, notes: c.notes.filter((_, j) => !s.selNotes.includes(j)) })), selNotes: [] }
    case 'velocity':
      if (!s.selNotes.length) return s
      return withClip(s, c => ({ ...c, notes: c.notes.map((n, j) => (s.selNotes.includes(j) ? { ...n, vel: clamp(Math.round(a.vel), 1, 127) } : n)) }))
    case 'clipName': return withClip(s, c => ({ ...c, name: a.name }))
    case 'clipBars': {
      const bars = clamp(a.bars, 1, 4)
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
      if (!c || c.bars >= 4) return s
      const shift = c.bars * STEPS_PER_BAR
      return { ...withClip(s, cl => ({ ...cl, bars: cl.bars * 2, notes: [...cl.notes, ...cl.notes.map(n => ({ ...n, step: n.step + shift }))] })), selNotes: [] }
    }
    case 'transpose': {
      // Like Live: arrows move the selected notes. Drum rows are fixed sounds, so drums don't transpose.
      const c = selectedClip(s)
      if (!c || !s.selNotes.length || s.tracks[s.sel!.t].kind === 'drums') return s
      return withClip(s, cl => ({ ...cl, notes: cl.notes.map((n, j) => (s.selNotes.includes(j) ? { ...n, pitch: clamp(n.pitch + a.semis, 0, 127) } : n)) }))
    }
    case 'volume': return withTrack(s, a.t, tr => ({ ...tr, volume: clamp(a.db, -60, 6) }))
    case 'pan': return withTrack(s, a.t, tr => ({ ...tr, pan: clamp(Math.round(a.pan), -50, 50) }))
    case 'mute': return withTrack(s, a.t, tr => ({ ...tr, mute: !tr.mute }))
    case 'solo': return withTrack(s, a.t, tr => ({ ...tr, solo: !tr.solo }))
    case 'addDevice': {
      const d: Device = { id: deviceIds++, type: a.device, on: true, p: { ...DEVICE_DEFAULTS[a.device] } }
      return { ...withTrack(s, a.t, tr => ({ ...tr, devices: [...tr.devices, d] })), detail: 'devices', sel: { t: a.t, s: s.sel?.t === a.t ? s.sel.s : 0 }, selNotes: s.sel?.t === a.t ? s.selNotes : [] }
    }
    case 'removeDevice': return withTrack(s, a.t, tr => ({ ...tr, devices: tr.devices.filter(d => d.id !== a.id) }))
    case 'toggleDevice': return withTrack(s, a.t, tr => ({ ...tr, devices: tr.devices.map(d => (d.id === a.id ? { ...d, on: !d.on } : d)) }))
    case 'param':
      return withTrack(s, a.t, tr => ({ ...tr, devices: tr.devices.map(d => (d.id === a.id ? { ...d, p: { ...d.p, [a.key]: a.value } } : d)) }))
    case 'answer': return { ...s }
    case 'load': return a.state
    default: return s // an action type this build does not know (a teacher on a newer build)
  }
}

const CONTINUOUS = new Set(['tempo', 'velocity', 'velocityBy', 'selectNotes', 'moveNotes', 'resizeNotes', 'clipName', 'volume', 'pan', 'param'])
// Selecting anything else deselects the loop brace.
const DESELECTS_LOOP = new Set(['select', 'selectNote', 'selectNotes', 'selectAll', 'toggleNote', 'createClip', 'deleteClip', 'duplicateClip', 'moveClip'])

export function reduce(s: DawState, a: Action & { via?: string }): DawState {
  let next = apply(s, a)
  if (s.loopSel && DESELECTS_LOOP.has(a.type)) next = { ...next, loopSel: false }
  if (next === s || a.type === 'load') return next
  // Continuous controls fire many times per drag; log them once per run.
  const entry = a.type === 'answer' ? 'answer:' + a.value : a.type + (a.via ? ':' + a.via : '')
  const repeat = CONTINUOUS.has(a.type) && s.log[s.log.length - 1] === entry
  const log = repeat ? s.log : [...s.log, entry] // ponytail: unbounded, fine for one lesson session
  return { ...next, log }
}

// ---- query helpers shared by lessons and tests ----
export const steps = (c: Clip | null, pitch: number) =>
  (c?.notes ?? []).filter(n => n.pitch === pitch).map(n => n.step).sort((a, b) => a - b)

export const sameSteps = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i])

// ---- data from other people's browsers (classroom) ----
const PARAM_RANGE: Record<DeviceType, Record<string, [number, number]>> = {
  'Auto Filter': { freq: [20, 20000], res: [0, 1] },
  Compressor: { threshold: [-60, 0], ratio: [1, 20] },
  Delay: { time: [1, 8], feedback: [0, 0.95], mix: [0, 1] },
  'EQ Eight': { lowcut: [20, 2000], freq: [50, 15000], gain: [-15, 15] },
  Reverb: { decay: [0.2, 10], mix: [0, 1] },
}
const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def)
const int = (v: unknown, lo: number, hi: number, def: number) => Math.round(num(v, lo, hi, def))
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

/**
 * Rebuild a state that came over the network into one that is safe to draw and to play: fixed tracks,
 * every number in the range the controls allow, nothing unknown kept. Returns null when it is not a state at all.
 * A valid state comes back unchanged in value (the test checks this for every lesson).
 */
export function sanitize(x: unknown, log: string[] = []): DawState | null {
  const s = obj(x)
  if (!Array.isArray(s.tracks)) return null
  const tracks = initialState().tracks.map((base, i): Track => {
    const t = obj((s.tracks as unknown[])[i])
    const clips = base.clips.map((_, j): Clip | null => {
      const raw = (Array.isArray(t.clips) ? t.clips : [])[j]
      if (!raw || typeof raw !== 'object') return null
      const c = obj(raw), bars = [1, 2, 4].includes(c.bars as number) ? (c.bars as number) : 1, total = bars * STEPS_PER_BAR
      const notes = (Array.isArray(c.notes) ? c.notes : []).slice(0, 1024).map(obj).map(n => {
        const step = int(n.step, 0, total - 1, 0)
        return { pitch: int(n.pitch, 0, 127, 60), step, len: int(n.len, 1, total - step, 1), vel: int(n.vel, 1, 127, 100) }
      })
      return { name: String(c.name ?? '').slice(0, 60), bars, notes }
    })
    const devices = (Array.isArray(t.devices) ? t.devices : []).slice(0, 8).map(obj).filter(d => Object.hasOwn(PARAM_RANGE, d.type as string)).map((d, k): Device => {
      const type = d.type as DeviceType, p = obj(d.p)
      return { id: int(d.id, 0, 1e9, k), type, on: d.on !== false, p: Object.fromEntries(Object.entries(PARAM_RANGE[type]).map(([key, [lo, hi]]) => [key, num(p[key], lo, hi, DEVICE_DEFAULTS[type][key])])) }
    })
    // Name, kind and colour never change in the course: take ours, not theirs.
    return { ...base, clips, devices, volume: num(t.volume, -60, 6, 0), pan: int(t.pan, -50, 50, 0), mute: t.mute === true, solo: t.solo === true }
  })
  const rawSel = s.sel && typeof s.sel === 'object' ? obj(s.sel) : null
  const sel = rawSel && { t: int(rawSel.t, 0, tracks.length - 1, 0), s: int(rawSel.s, 0, SCENES - 1, 0) }
  const count = sel ? tracks[sel.t].clips[sel.s]?.notes.length ?? 0 : 0
  return {
    view: s.view === 'arrangement' ? 'arrangement' : 'session', detail: s.detail === 'devices' ? 'devices' : 'clip',
    playing: s.playing === true, tempo: num(s.tempo, 20, 999, 120), metronome: s.metronome === true, tracks,
    playingSlot: tracks.map((_, i) => { const v = (Array.isArray(s.playingSlot) ? s.playingSlot : [])[i]; return typeof v === 'number' ? int(v, 0, SCENES - 1, 0) : null }),
    sel, selNotes: (Array.isArray(s.selNotes) ? s.selNotes : []).filter((i): i is number => Number.isInteger(i) && i >= 0 && i < count).slice(0, 1024),
    draw: s.draw === true, loopSel: s.loopSel === true, log,
  }
}

/** Apply an action that came over the network (the teacher has control). A bad one changes nothing. */
export function reduceRemote(s: DawState, a: unknown): DawState {
  const act = obj(a)
  if (typeof act.type !== 'string' || act.type === 'load' || act.type === 'answer') return s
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
