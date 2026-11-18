// Learner progress, kept in this browser. For a signed-in account src/firebase.ts also keeps lessons, XP, times and the
// name under users/{uid}/progress (src/account-progress.ts), so they follow the learner to another computer.
import { useSyncExternalStore } from 'react'
import type { Lang } from './i18n/index.ts'

export type Plan = 'monthly' | 'annual' | 'lifetime'
export interface Progress { done: string[]; xp: number; plan: Plan | null; name: string; guide: boolean; lang: Lang; voice: boolean; /** Voice-over speed, 1 = as recorded. */ rate: number; /** Reward sounds when XP is collected. */ sfx: boolean; best: Record<string, number> } // best: fastest speed run per lesson, in seconds

const KEY = 'clipdrill:v1'
const browserLang = (typeof navigator !== 'undefined' ? navigator.language : 'en').slice(0, 2)
const EMPTY: Progress = { done: [], xp: 0, plan: null, name: '', guide: true, lang: browserLang === 'es' || browserLang === 'de' ? browserLang : 'en', voice: true, rate: 1, sfx: true, best: {} }

function read(): Progress {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return EMPTY }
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
