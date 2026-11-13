// Pure state model of the simulated DAW. No DOM, no audio: lessons check this state.

export type Kind = 'drums' | 'bass' | 'keys'
export interface Note { pitch: number; step: number; len: number; vel: number }
export interface Clip { name: string; bars: number; notes: Note[] }
export type DeviceType = 'Auto Filter' | 'Compressor' | 'Reverb'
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
  | { type: 'launch'; t: number; s: number } | { type: 'stopTrack'; t: number }
  | { type: 'scene'; s: number } | { type: 'stopAll' }
  | { type: 'toggleNote'; pitch: number; step: number }
  | { type: 'selectNote'; i: number | null; add?: boolean } | { type: 'selectAll' } | { type: 'deleteNote' }
  | { type: 'velocity'; vel: number }
  | { type: 'clipName'; name: string } | { type: 'clipBars'; bars: number } | { type: 'dupLoop' }
  | { type: 'selectNotes'; ids: number[] } | { type: 'moveNotes'; dRow: number; dStep: number }
  | { type: 'toggleDraw' } | { type: 'selectLoop' } | { type: 'velocityBy'; delta: number }
  | { type: 'transpose'; semis: number }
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
  }
}

const CONTINUOUS = new Set(['tempo', 'velocity', 'velocityBy', 'selectNotes', 'moveNotes', 'clipName', 'volume', 'pan', 'param'])
// Selecting anything else deselects the loop brace.
const DESELECTS_LOOP = new Set(['select', 'selectNote', 'selectNotes', 'selectAll', 'toggleNote', 'createClip', 'deleteClip', 'duplicateClip'])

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
