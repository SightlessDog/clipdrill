// Game rules with no browser or React in them: the streak, the daily beat and the link that shares a beat.
// Tested in src/lessons.test.ts.
import { CLAP, HAT, KICK, OPEN_HAT, SNARE, pack, sanitize, type DawState } from './daw/model.ts'

// ---- days ----
const pad = (n: number) => String(n).padStart(2, '0')
/** The learner's own calendar day, 'YYYY-MM-DD'. A streak and the daily beat change at local midnight. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/
/** Whole days since 1970 for a day key, NaN for anything else. */
export const dayIndex = (key: string) => { const m = DAY.exec(key); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : NaN }

// ---- streak: days in a row with a finished step or a played daily beat ----
export interface Streak { day: string; n: number; best: number }
export const NO_STREAK: Streak = { day: '', n: 0, best: 0 }

/** The streak after activity on `today`. A missed day starts again at 1. A clock set back changes nothing. */
export function bump(s: Streak, today: string): Streak {
  const gap = dayIndex(today) - dayIndex(s.day)
  if (gap <= 0) return s
  const n = gap === 1 ? s.n + 1 : 1
  return { day: today, n, best: Math.max(s.best, n) }
}
/** What the streak is worth today: it holds until the end of the day after the last activity. */
export const streakNow = (s: Streak, today: string) => (dayIndex(today) - dayIndex(s.day) <= 1 ? s.n : 0)
/** Activity yesterday, none yet today: the streak ends at midnight. */
export const atRisk = (s: Streak, today: string) => s.n > 0 && dayIndex(today) - dayIndex(s.day) === 1

// ---- the daily beat: hear a one-bar beat, rebuild it on five drum rows, six checks ----
/** Daily beat #1. */
export const DAILY_START = '2026-11-19'
export const MAX_TRIES = 6
export const dailyNumber = (day: string) => dayIndex(day) - dayIndex(DAILY_START) + 1

/** The four parts a check grades, in the order of the result grid. The backbeat is a snare or a clap. */
export const PARTS = ['Kick', 'Backbeat', 'Closed Hat', 'Open Hat'] as const
export interface Puzzle { n: number; tempo: number; kick: number[]; back: number[]; backPitch: number; hat: number[]; open: number[] }
export type Mark = 'g' | 'y' | 'x' // all right, some right, nothing right

const KICKS = [[0, 4, 8, 12], [0, 4, 8, 12], [0, 7, 10], [0, 6, 10], [0, 8, 10], [0, 3, 8], [0, 4, 8, 11], [0, 10], [0, 6, 8, 14]]
const BACKS = [[4, 12], [4, 12], [4, 12], [12], [4, 12, 15], [4, 11, 12]]
const HATS = [[0, 2, 4, 6, 8, 10, 12, 14], [2, 6, 10, 14], [2, 6, 10, 14], [0, 2, 3, 4, 6, 8, 10, 11, 12, 14], [0, 4, 8, 12], [2, 4, 6, 10, 12]]
const OPENS = [[], [], [14], [14], [6, 14], [10]]
const TEMPOS = [96, 104, 110, 118, 120, 122, 124, 126, 128]

/** A small seeded random generator (mulberry32): the same day gives the same beat on every device. */
function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function puzzle(day: string): Puzzle {
  const r = random(Math.imul(dayIndex(day), 2654435761))
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)]
  const open = pick(OPENS)
  // A hi-hat cannot be open and closed on one step: the open hat takes the step.
  return { n: dailyNumber(day), tempo: pick(TEMPOS), kick: pick(KICKS), back: pick(BACKS), backPitch: r() < 0.5 ? SNARE : CLAP, hat: pick(HATS).filter(s => !open.includes(s)), open }
}

export type Cells = [pitch: number, step: number][]
export const puzzleCells = (p: Puzzle): Cells => [
  ...p.kick.map(s => [KICK, s] as [number, number]), ...p.back.map(s => [p.backPitch, s] as [number, number]),
  ...p.hat.map(s => [HAT, s] as [number, number]), ...p.open.map(s => [OPEN_HAT, s] as [number, number]),
]

export interface PartResult { mark: Mark; right: number; total: number; extra: number; /** Backbeat on the right steps with the other sound. */ sound: boolean }

/** Grade the learner's cells part by part. */
export function grade(cells: Cells, p: Puzzle): PartResult[] {
  const on = (pitch: number) => [...new Set(cells.filter(c => c[0] === pitch).map(c => c[1]))]
  const part = (have: number[], want: number[], wrongSound: number[] = []): PartResult => {
    const right = have.filter(s => want.includes(s)).length, extra = have.length - right + wrongSound.length
    const sound = wrongSound.some(s => want.includes(s))
    const mark: Mark = right === want.length && extra === 0 ? 'g' : right > 0 || sound ? 'y' : 'x'
    return { mark, right, total: want.length, extra, sound }
  }
  const other = p.backPitch === SNARE ? CLAP : SNARE
  return [part(on(KICK), p.kick), part(on(p.backPitch), p.back, on(other)), part(on(HAT), p.hat), part(on(OPEN_HAT), p.open)]
}
export const solved = (marks: string) => marks === 'gggg'

const SQUARE: Record<string, string> = { g: '🟩', y: '🟨', x: '⬛' }
/** The text a learner shares: the grid of marks, no notes, so it gives nothing away. */
export function shareText(o: { title: string; n: number; rows: string[]; won: boolean; streak: string; url: string }) {
  return [`${o.title} #${o.n} · ${o.won ? o.rows.length : 'X'}/${MAX_TRIES}`, ...o.rows.map(r => [...r].map(c => SQUARE[c] ?? '⬛').join('')), o.streak, o.url].filter(Boolean).join('\n')
}

// ---- a shared beat: the set itself, compressed into the link. No server keeps it ----
export const CREW_IDS = ['kick', 'knob', 'sine', 'fader', 'hat', 'cable', 'metro', 'speaker'] as const
export type CrewId = (typeof CREW_IDS)[number]
/** One trait per crew member, from what the gear does. Translated in src/i18n/site.ts. */
export const CREW_TRAITS: Record<CrewId, string> = {
  kick: 'Knows one word. Says it on every beat.',
  knob: 'Thinks everything sounds better turned up.',
  sine: 'Smooth. Has never had a sharp edge.',
  fader: 'Has its ups and downs.',
  hat: 'Cannot stop talking. Tss tss tss.',
  cable: 'Always tangled. Never knows how.',
  metro: 'Never late. Judges you a little.',
  speaker: 'Has no indoor voice.',
}
export const isCrew = (x: unknown): x is CrewId => CREW_IDS.includes(x as CrewId)

/** Longest link we make or open. Chat apps and browsers handle far more; a set that needs more is not a beat. */
export const MAX_LINK = 24000
const MAX_JSON = 1 << 20 // a link that inflates past 1 MB is not one of ours

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

/** The set as link text: deflate (the browser's own CompressionStream) and base64url. Null when it is too large. */
export async function encodeBeat(state: DawState, crew: CrewId): Promise<string | null> {
  const json = JSON.stringify({ v: 1, a: crew, s: JSON.parse(pack({ ...state, sel: null, selNotes: [], arrSel: null })) })
  const zipped = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
  if (zipped.length > (MAX_LINK * 3) / 4) return null // base64 makes 4 characters of 3 bytes
  return b64url(zipped)
}

/** Link text back to a set that is safe to play, or null. The link comes from anyone, so every value is checked. */
export async function decodeBeat(code: string): Promise<{ state: DawState; crew: CrewId } | null> {
  if (!code || code.length > MAX_LINK || !/^[A-Za-z0-9_-]+$/.test(code)) return null
  try {
    const reader = new Blob([unb64url(code)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    const parts: BlobPart[] = []
    for (let size = 0; ;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > MAX_JSON) { await reader.cancel(); return null }
      parts.push(value)
    }
    const x = JSON.parse(await new Blob(parts).text())
    const state = sanitize(x?.s)
    return state && { state: { ...state, playing: false }, crew: isCrew(x.a) ? x.a : 'kick' }
  } catch { return null }
}

/** Does the set have any note to play? */
export const hasNotes = (s: DawState) => s.tracks.some((tr, i) => tr.clips.some(c => c?.notes.length) || s.arr[i]?.some(a => a.clip.notes.length))
