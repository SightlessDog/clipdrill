// The part of a learner's progress that follows the account (users/{uid}/progress), and how two copies become one.
// Pure, no browser or Firebase API: tested in src/lessons.test.ts. Language, voice, guide and the plan stay out: the
// first three belong to the device, and the plan is the server's alone (users/{uid}/plan).
import type { Grades } from './mastery.ts'

function marks(raw: unknown) {
  const entries = Object.entries(raw && typeof raw === 'object' ? raw : {})
    .filter(([key, n]) => /^[a-z0-9-]{1,48}$/.test(key) && [1, 2, 3].includes(n))
    .sort(([a], [b]) => a.localeCompare(b, 'en')).slice(0, 500)
  return entries.length ? { grades: Object.fromEntries(entries) as Grades } : {}
}
export interface Synced { grades?: Grades; done: string[]; xp: number; best: Record<string, number>; name: string }

const ID = /^[a-z0-9-]{1,40}$/ // lesson ids, as in src/lessons.ts
const MAX = 200 // lessons; with the id length it keeps both strings under the caps in database.rules.json
const xp = (n: unknown) => Math.min(100000, Math.max(0, Math.round(Number(n)) || 0))
const times = (b: unknown) => Object.fromEntries(Object.entries(b && typeof b === 'object' ? b : {})
  .filter(([k, n]) => ID.test(k) && typeof n === 'number' && Number.isFinite(n) && n > 0).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, MAX)) as Record<string, number>

/** The stored form: `done` as 'a,b' and `best` as JSON, both sorted, so equal progress is an equal value on every device. */
export const toAccount = (p: Synced) => ({ ...(p.grades && { grades: JSON.stringify(marks(p.grades).grades ?? {}) }), done: [...new Set(p.done.filter(id => ID.test(id)))].sort().slice(0, MAX).join(','), xp: xp(p.xp), best: JSON.stringify(times(p.best)), name: String(p.name ?? '').slice(0, 80) })

/** What the database holds, cut down to valid values: it was written by a browser, not by this code. */
export function fromAccount(x: unknown): Synced {
  const v = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  let best: unknown
  try { best = JSON.parse(typeof v.best === 'string' ? v.best : '{}') } catch { /* not JSON: no times */ }
  let grades: unknown
  try { grades = JSON.parse(String(v.grades ?? '{}')) } catch { /* ignore malformed data */ }
  return { ...marks(grades), done: typeof v.done === 'string' ? [...new Set(v.done.split(',').filter(id => ID.test(id)))].slice(0, MAX) : [], xp: xp(v.xp), best: times(best), name: typeof v.name === 'string' ? v.name.slice(0, 80) : '' }
}

/** Nothing is lost and the order of the two does not matter for lessons, XP and times. A name set on this device stays. */
export function merge(local: Synced, remote: Synced): Synced {
  const best = { ...remote.best }
  for (const [k, n] of Object.entries(local.best)) best[k] = Math.min(n, best[k] ?? Infinity)
  const grades = { ...local.grades }
  for (const [k, n] of Object.entries(remote.grades ?? {})) grades[k] = Math.max(grades[k] ?? 0, n)
  return { ...marks(grades), done: [...new Set([...local.done, ...remote.done])], xp: Math.max(local.xp, remote.xp), best, name: local.name || remote.name }
}
