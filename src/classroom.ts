// Classroom link. One writer per simulator: each participant publishes snapshots of their own state,
// the server relays them to whoever watches. Server-Sent Events down, POST up (see server/index.ts).
import { useSyncExternalStore } from 'react'
import type { Action, DawState } from './daw/model.ts'
import { getProgress } from './progress.ts'

export interface Session { role: 'teacher' | 'student'; code: string; id: string; key: string; name: string; className: string; teacher: string }
export interface Student { id: string; name: string; online: boolean; done: string[]; xp: number; lesson: string | null; step: number; stepSince: number; lastSeen: number }
/** Pointer position as fractions of the control `t` it is over (or of the whole simulator), so it lands right at any window size. `d`: button down. */
export interface Cursor { x: number; y: number; t?: string; d?: boolean }
export interface Live { from: string; lesson: string | null; step: number; state: DawState; cursor: Cursor | null }
export interface ClassStatus { connected: boolean; roster: Student[]; watched: boolean; control: boolean; presenting: boolean; /** The teacher closed the class to new students. */ locked: boolean; /** The server no longer knows this class or this member. */ lost: boolean }

// ponytail: one class per browser. A teacher with several classes needs a list here and a class switcher.
const KEY = 'clipdrill:class:v1'
const IDLE: ClassStatus = { connected: false, roster: [], watched: false, control: false, presenting: false, locked: false, lost: false }

function stored(): Session | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}

let session = stored()
let status = IDLE
const subs = new Set<() => void>()
const liveSubs = new Set<(l: Live) => void>()
const actSubs = new Set<(a: unknown[]) => void>()
const emit = () => subs.forEach(f => f())
const sub = (f: () => void) => (subs.add(f), () => subs.delete(f))
const setStatus = (p: Partial<ClassStatus>) => { status = { ...status, ...p }; emit() }

export const useSession = () => useSyncExternalStore(sub, () => session)
export const useClass = () => useSyncExternalStore(sub, () => status)
export const onLive = (f: (l: Live) => void) => (liveSubs.add(f), () => void liveSubs.delete(f))
export const onAct = (f: (a: unknown[]) => void) => (actSubs.add(f), () => void actSubs.delete(f))

function setSession(s: Session | null) {
  session = s
  try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY) } catch { /* private mode: keep in memory */ }
  status = IDLE
  acts = []; nextLive = null // nothing queued for the old class may reach the new one
  emit()
  connect()
}
// Another tab joined or left a class.
addEventListener('storage', e => { if (e.key === KEY) { session = stored(); status = IDLE; emit(); connect() } })

/** Failures the pages translate: 'not-found' | 'full' | 'locked' | 'rate' | 'invalid' | 'network'. */
export class ClassError extends Error {}
const REASON: Record<number, string> = { 400: 'invalid', 401: 'not-found', 403: 'invalid', 404: 'not-found', 409: 'full', 423: 'locked', 429: 'rate' }

async function call(method: string, path: string, body?: unknown, s = session): Promise<Response> {
  let r: Response
  try {
    r = await fetch('/api/classes' + path, {
      method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(s ? { Authorization: 'Bearer ' + s.key } : {}) },
    })
  } catch { throw new ClassError('network') }
  if (!r.ok) throw new ClassError(REASON[r.status] ?? 'network')
  return r
}
// Watch, present and progress calls go out one at a time: "stop" then "start" must arrive in that order.
let chain: Promise<unknown> = Promise.resolve()
const inOrder = (method: string, path: string, body: unknown) => { chain = chain.then(() => call(method, path, body)).catch(() => {}) }

export async function createClass(name: string, teacher: string) {
  const r = await (await call('POST', '', { name, teacher }, null)).json()
  setSession({ ...r, name: teacher })
}
export async function joinClass(code: string, name: string) {
  const r = await (await call('POST', `/${encodeURIComponent(code.trim().toUpperCase())}/join`, { name }, null)).json()
  setSession({ ...r, name })
  reportProgress(null, 0)
}
/** Student: delete my record on the server. Teacher: delete the class and every student in it. */
export async function leaveClass() {
  if (!session) return
  await call('DELETE', session.role === 'teacher' ? `/${session.code}` : `/${session.code}/students/me`).catch(e => { if (e.message !== 'not-found') throw e })
  setSession(null)
}
/** Drop the class from this browser only. For a class the server no longer knows (`lost`). */
export const forgetClass = () => setSession(null)
export const lockClass = (on: boolean) => call('POST', `/${session!.code}/lock`, { on })
export const removeStudent = (id: string) => call('DELETE', `/${session!.code}/students/${id}`)
export const watch = (id: string | null, control = false) => { if (session) inOrder('POST', `/${session.code}/watch`, { id, control }) }
export const present = (on: boolean) => { if (session?.role === 'teacher') inOrder('POST', `/${session.code}/present`, { on }) }
export function reportProgress(lesson: string | null, step: number) {
  if (session?.role !== 'student') return
  const { done, xp } = getProgress()
  inOrder('POST', `/${session.code}/progress`, { done, xp, lesson, step })
}

// ---- upstream queue: one request in flight, so order holds. Snapshots coalesce (latest wins), actions never drop. ----
let busy = false
let nextLive: Omit<Live, 'from'> | null = null
let acts: { id: string; a: Action }[] = []
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

async function pump() {
  if (busy) return
  busy = true
  for (let refused = 0; session && (acts.length || nextLive);) {
    try {
      if (acts.length) {
        const id = acts[0].id, n = acts.findIndex(x => x.id !== id), batch = acts.slice(0, Math.min(n < 0 ? 50 : n, 50))
        try { await call('POST', `/${session.code}/act`, { id, actions: batch.map(x => x.a) }) }
        // 409: "take control" has not reached the server yet. Try again shortly, then give up on this batch.
        catch (e) { if ((e as Error).message === 'full' && ++refused < 5) { await wait(200); continue } }
        refused = 0
        acts.splice(0, batch.length)
      } else {
        const l = nextLive!
        nextLive = null
        await call('POST', `/${session.code}/live`, l)
        await wait(80) // ponytail: full snapshots at ~10 per second; relay single actions if bandwidth matters
      }
    } catch { await wait(1000) } // dropped: the next snapshot carries the whole state anyway
  }
  busy = false
}
// Only the tab the person looks at publishes: a forgotten second tab must not show up on the teacher's screen.
export function publish(l: Omit<Live, 'from'>) { if (document.visibilityState === 'visible') { nextLive = l; pump() } }
export function sendActions(id: string, a: Action[]) { acts.push(...a.map(x => ({ id, a: x }))); pump() }

// ---- downstream: fetch stream, not EventSource, so the key travels in a header and never in a URL ----
let conn: AbortController | null = null

async function connect() {
  conn?.abort()
  const s = session
  if (!s) return
  const ctl = conn = new AbortController()
  while (!ctl.signal.aborted) {
    try {
      const r = await fetch(`/api/classes/${s.code}/events`, { headers: { Authorization: 'Bearer ' + s.key }, signal: ctl.signal })
      // The server does not know this member: removed, class deleted, or a server fault. Keep the key (it is the only
      // way to delete the class) and let the person decide: the pages offer "forget this class".
      if (r.status === 401 || r.status === 404) return setStatus({ connected: false, lost: true })
      if (!r.ok || !r.body) throw 0
      setStatus({ connected: true })
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
      for (let buf = ''; ;) {
        const { value, done } = await reader.read()
        if (done) break
        const blocks = (buf + value).split('\n\n')
        buf = blocks.pop()!
        for (const b of blocks) {
          // Split on \n only: a regex with `.` or `$` would also stop at U+2028 inside the JSON.
          const lines = b.split('\n'), event = lines.find(l => l.startsWith('event: '))?.slice(7), data = lines.find(l => l.startsWith('data: '))?.slice(6)
          try { if (event && data) handle(event, JSON.parse(data)) } catch { /* one bad event must not end the stream */ }
        }
      }
    } catch { /* network drop or abort: fall through to retry */ }
    if (ctl.signal.aborted) return
    setStatus({ connected: false })
    await wait(2000)
  }
}

// Server events are data from other people: every field is read defensively by the pages that render it.
function handle(event: string, d: any) {
  if (event === 'roster') setStatus({ roster: Array.isArray(d.students) ? d.students : [], locked: !!d.locked })
  else if (event === 'watch') setStatus({ watched: !!d.on, control: !!d.control })
  else if (event === 'present') setStatus({ presenting: !!d.on })
  else if (event === 'live') liveSubs.forEach(f => f(d))
  else if (event === 'act' && Array.isArray(d.actions)) actSubs.forEach(f => f(d.actions))
  else if (event === 'removed') { conn?.abort(); setStatus({ ...IDLE, lost: true }) } // keep the entry until the person has read why
}

connect()
