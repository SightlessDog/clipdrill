// Learner progress, kept in this browser. For a signed-in account src/firebase.ts also keeps lessons, XP, times and the
// name under users/{uid}/progress (src/account-progress.ts), so they follow the learner to another computer.
import { useSyncExternalStore } from 'react'
import type { Lang } from './i18n/index.ts'
import { NO_STREAK, bump, dayKey, type Streak } from './game.ts'

export type Plan = 'monthly' | 'annual' | 'lifetime' | 'teacher'
export interface Progress { grades?: import('./mastery.ts').Grades; done: string[]; xp: number; plan: Plan | null; name: string; guide: boolean; lang: Lang; voice: boolean; /** Voice-over speed, 1 = as recorded. */ rate: number; /** Reward sounds when XP is collected. */ sfx: boolean; best: Record<string, number>; /** Studio crew member, '' until the learner picks one. */ avatar: string; streak: Streak; /** Today's daily beat: marks per check ('gyxg'), the pads and whether it is over. */ daily: Daily } // best: fastest speed run per lesson, in seconds
export interface Daily { day: string; rows: string[]; cells: [number, number][]; over: boolean }

const KEY = 'clipdrill:v1'
const browserLang = (typeof navigator !== 'undefined' ? navigator.language : 'en').slice(0, 2)
const EMPTY: Progress = { done: [], xp: 0, plan: null, name: '', guide: true, lang: browserLang === 'es' || browserLang === 'de' ? browserLang : 'en', voice: true, rate: 1, sfx: true, best: {}, avatar: '', streak: NO_STREAK, daily: { day: '', rows: [], cells: [], over: false } }

function read(): Progress {
  try {
    const x: Progress = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
    // Fields added later, or edited by hand: fall back to the empty value instead of breaking the nav.
    if (typeof x.streak?.n !== 'number' || typeof x.streak.day !== 'string') x.streak = NO_STREAK
    if (!Array.isArray(x.daily?.rows) || !Array.isArray(x.daily.cells)) x.daily = EMPTY.daily
    return x
  } catch { return EMPTY }
}

let current = read()
const subs = new Set<() => void>()
// Another tab saved progress: adopt it instead of overwriting it on our next save.
addEventListener('storage', e => { if (e.key === KEY) { current = read(); subs.forEach(f => f()) } })

export function update(fn: (p: Progress) => Progress) {
  current = fn(current)
  try { localStorage.setItem(KEY, JSON.stringify(current)) } catch { /* private mode: keep in memory */ }
  subs.forEach(f => f())
}

/** The learner did something today (a finished step, a played daily beat): the streak counts the day. */
export const markActive = () => { const today = dayKey(); if (current.streak.day !== today) update(p => ({ ...p, streak: bump(p.streak, today) })) }

export const useProgress = () =>
  useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => current)

const LEVELS = ['Loop Rookie', 'Clip Launcher', 'Beat Maker', 'Sound Shaper', 'Mix Engineer', 'Producer']
export function level(xp: number) {
  const i = Math.min(LEVELS.length - 1, Math.floor(xp / 150))
  return { n: i + 1, title: LEVELS[i], into: xp % 150, span: 150 }
}

export const getProgress = () => current
/** Every change of the progress, also from another tab. For the account sync. */
export const onProgress = (f: () => void) => (subs.add(f), () => void subs.delete(f))
