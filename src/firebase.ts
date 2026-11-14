// Classroom over Firebase Auth + Realtime Database. Loaded on demand by src/classroom.ts; every Firebase import of
// the app is in this file. The data contract and its reasons are in database.rules.json.
import { initializeApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import {
  GoogleAuthProvider, connectAuthEmulator, getAuth, isSignInWithEmailLink, onAuthStateChanged, sendSignInLinkToEmail,
  signInAnonymously, signInWithEmailLink, signInWithPopup, signOut, type User,
} from 'firebase/auth'
import {
  connectDatabaseEmulator, get, getDatabase, onChildAdded, onDisconnect, onValue, push, ref, remove, serverTimestamp, set,
  update, type DataSnapshot, type Unsubscribe,
} from 'firebase/database'
import { ClassError, setSession, store, type Account, type ClassInfo, type Cursor, type Live, type Session, type Student } from './classroom.ts'
import { coalesce, type Action, type DawState } from './daw/model.ts'
import { getProgress } from './progress.ts'

const env = import.meta.env
const emulate = !env.VITE_FIREBASE_API_KEY
if (emulate && !env.DEV) throw new Error('Firebase is not configured: set the VITE_FIREBASE_* variables (see .env.example).')
const app = initializeApp(emulate
  ? { apiKey: 'demo-key', authDomain: 'demo-clipdrill.firebaseapp.com', databaseURL: 'https://demo-clipdrill-default-rtdb.firebaseio.com', projectId: 'demo-clipdrill' }
  : { apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, databaseURL: env.VITE_FIREBASE_DATABASE_URL, projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID })
if (!emulate && env.VITE_APPCHECK_SITE_KEY) initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(env.VITE_APPCHECK_SITE_KEY), isTokenAutoRefreshEnabled: true })
const auth = getAuth(app)
const db = getDatabase(app)
if (emulate) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectDatabaseEmulator(db, '127.0.0.1', 9000)
}

// ---- helpers ----
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const EMAIL_KEY = 'clipdrill:signin-email'
const r = (path = '') => (path ? ref(db, path) : ref(db))
let warned = false
/** Background writes: a refusal or a drop is expected now and then (removed, class gone). Say it once. */
const quiet = (e: unknown) => { if (!warned) { warned = true; console.warn('classroom: a background write failed', e) } }
const denied = (e: unknown) => /permission.denied/i.test(String((e as Error)?.message ?? e))
/** A write the person waits for. The SDK queues writes while offline and never rejects them: give up after 10 s. */
function acked<T>(p: Promise<T>): Promise<T> {
  return Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new ClassError('network')), 10_000))])
    .catch(e => {
      if (e instanceof ClassError) throw e
      console.warn('classroom:', e)
      throw new ClassError(denied(e) ? 'invalid' : 'network')
    })
}
/** Trim, also Unicode spaces and zero-width spaces, so the rules see the name the person meant. */
const clean = (s: string) => s.replace(/^[\s\u200b]+|[\s\u200b]+$/g, '')
function newCode() {
  const out: string[] = []
  while (out.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && out.length < 8) out.push(CODE_CHARS[b % 31]) // 248 = 8 × 31: no bias
  return out.join('')
}
/** Leading and trailing edge: at most one call per `ms`, and the last call always runs. */
function throttle(fn: () => void, ms: number) {
  let last = 0, timer = 0
  const run = () => { timer = 0; last = Date.now(); fn() }
  const call = () => { if (timer) return; const wait = last + ms - Date.now(); if (wait <= 0) run(); else timer = window.setTimeout(run, wait) }
  call.cancel = () => { clearTimeout(timer); timer = 0 }
  return call
}
function authError(e: unknown): ClassError {
  const code = String((e as { code?: string })?.code ?? '')
  return new ClassError(
    code === 'auth/network-request-failed' ? 'network'
    : code === 'auth/too-many-requests' || code === 'auth/quota-exceeded' ? 'rate'
    : code === 'auth/popup-blocked' ? 'popup'
    : code === 'auth/invalid-email' || code === 'auth/missing-email' ? 'invalid'
    : code === 'auth/invalid-action-code' || code === 'auth/expired-action-code' ? 'link'
    : code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation' || code === 'auth/unauthorized-domain' || code === 'auth/unauthorized-continue-uri' ? 'config'
    : code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' ? 'cancelled'
    : 'auth')
}

// ---- auth ----
const account = (u: User | null): Account | null => u && { uid: u.uid, email: u.email, anonymous: u.isAnonymous, verified: u.emailVerified, name: u.displayName }
const isTeacher = () => !!auth.currentUser && !auth.currentUser.isAnonymous
let authReady = false
let pendingLink: string | null = null
onValue(r('.info/serverTimeOffset'), s => store.setOffset(Number(s.val()) || 0))

// An e-mail sign-in link opened this page (src/classroom.ts already moved it to #/teach).
if (isSignInWithEmailLink(auth, location.href)) {
  const link = location.href
  const cleanUrl = () => history.replaceState(null, '', location.pathname + '#/teach')
  // A student identity in this browser would be replaced by the teacher's: the Teach page asks to leave the class first.
  if (store.session()?.role === 'student') cleanUrl()
  else {
    let email: string | null = null
    try { email = localStorage.getItem(EMAIL_KEY) } catch { /* private mode */ }
    if (email) completeLink(link, email).catch(() => {})
    else { pendingLink = link; store.setAuth({ link: 'ask' }) } // opened on another device: ask for the address again
  }
}
async function completeLink(link: string, email: string) {
  store.setAuth({ link: 'busy' })
  try {
    await signInWithEmailLink(auth, clean(email), link)
    try { localStorage.removeItem(EMAIL_KEY) } catch { /* private mode */ }
    pendingLink = null
    store.setAuth({ link: null })
  } catch (e) {
    const x = authError(e)
    // A wrong address can be typed again; any other failure ends this link.
    store.setAuth({ link: x.message === 'invalid' && pendingLink ? 'ask' : x.message })
    if (x.message !== 'invalid') pendingLink = null
    throw x
  } finally { if (!pendingLink) history.replaceState(null, '', location.pathname + '#/teach') }
}
export async function finishSignInLink(email: string) {
  if (!pendingLink) throw new ClassError('link')
  await completeLink(pendingLink, email)
}
export async function sendSignInLink(email: string) {
  const e = clean(email)
  auth.languageCode = getProgress().lang
  // Hash routing: the link must land on the site root (Firebase appends its query there); classroom.ts routes to #/teach.
  try { await sendSignInLinkToEmail(auth, e, { url: location.origin + location.pathname, handleCodeInApp: true }) } catch (x) { throw authError(x) }
  try { localStorage.setItem(EMAIL_KEY, e) } catch { /* private mode: the link page asks for it again */ }
}
export async function signInWithGoogle() {
  try { await signInWithPopup(auth, new GoogleAuthProvider()) } catch (x) {
    const e = authError(x)
    if (e.message !== 'cancelled') throw e
  }
}
export async function signOutTeacher() {
  if (store.session()?.role === 'teacher') setSession(null)
  await signOut(auth)
}

// The signed-in teacher's classes: the index, with name and code from each class.
let stopList: Unsubscribe | null = null
const metas = new Map<string, ClassInfo>()
function listClasses() {
  stopList?.(); stopList = null
  if (!isTeacher()) return store.setClasses(null)
  const uid = auth.currentUser!.uid
  stopList = onValue(r(`teachers/${uid}/classes`), async snap => {
    const ids = listed = Object.keys(snap.val() ?? {})
    await Promise.all(ids.filter(id => !metas.has(id)).map(id => get(r(`classes/${id}/meta`)).then(m => {
      const v = m.val()
      if (v) metas.set(id, { id, name: String(v.name ?? ''), code: String(v.code ?? ''), teacher: String(v.teacher ?? ''), created: Number(v.created) || 0 })
    }, quiet)))
    if (auth.currentUser?.uid === uid && listed === ids) showList()
  }, quiet)
}
let listed: string[] = []
const showList = () => store.setClasses(listed.map(id => metas.get(id)).filter(c => !!c).sort((a, b) => b.created - a.created))

// ---- class actions ----
export async function createClass(name: string, teacher: string) {
  if (!isTeacher()) throw new ClassError('auth')
  if (!auth.currentUser!.emailVerified) throw new ClassError('unverified')
  const uid = auth.currentUser!.uid, n = clean(name), tn = clean(teacher)
  if (!n || !tn) throw new ClassError('invalid')
  // A taken code is refused by the rules (codes are never overwritten): try a fresh one. 31^8 codes make this rare.
  for (let i = 0; ; i++) {
    const id = push(r('classes')).key!, code = newCode()
    try {
      await acked(update(r(), {
        [`classes/${id}/meta`]: { name: n, teacher: tn, owner: uid, code, created: serverTimestamp() },
        [`codes/${code}`]: id,
        [`teachers/${uid}/classes/${id}`]: true,
      }))
      metas.set(id, { id, name: n, code, teacher: tn, created: Date.now() }) // the list may have asked for it before the write landed
      showList()
      return setSession({ role: 'teacher', uid, classId: id, code, className: n, teacher: tn, name: tn })
    } catch (e) { if (i >= 2 || (e as Error).message !== 'invalid') throw e }
  }
}

export async function joinClass(rawCode: string, name: string) {
  const code = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const n = clean(name)
  if (code.length !== 8 || !n) throw new ClassError('invalid')
  if (isTeacher()) throw new ClassError('teacher')
  if (!auth.currentUser) try { await signInAnonymously(auth) } catch (x) { throw authError(x) }
  const uid = auth.currentUser!.uid
  const id = (await acked(get(r(`codes/${code}`)))).val()
  if (typeof id !== 'string') throw new ClassError('not-found')
  const meta = (await acked(get(r(`classes/${id}/meta`)))).val()
  if (!meta) throw new ClassError('not-found')
  const C = `classes/${id}`
  try {
    await acked(update(r(C), { [`members/${uid}`]: { name: n, joined: serverTimestamp() }, [`progress/${uid}`]: progressNow(null, 0, true) }))
  } catch (e) {
    // Refused: already a member (a second join from this browser), or closed to new students, or removed.
    if ((e as Error).message !== 'invalid') throw e
    const me = await acked(get(r(`${C}/members/${uid}`))).catch(() => null)
    if (!me?.exists()) throw new ClassError('closed')
  }
  setSession({ role: 'student', uid, classId: id, code, className: String(meta.name ?? ''), teacher: String(meta.teacher ?? ''), name: n })
}

export async function leaveClass() {
  const s = store.session()
  if (!s) return
  if (s.role === 'teacher') {
    await acked(update(r(), { [`classes/${s.classId}`]: null, [`codes/${s.code}`]: null, [`teachers/${s.uid}/classes/${s.classId}`]: null }))
    metas.delete(s.classId)
  } else {
    const C = `classes/${s.classId}`
    await acked(update(r(C), { [`members/${s.uid}`]: null, [`progress/${s.uid}`]: null, [`presence/${s.uid}`]: null, [`live/${s.uid}`]: null, [`acts/${s.uid}`]: null }))
  }
  setSession(null)
}

export async function lockClass(on: boolean) {
  const s = teacherSession()
  await acked(set(r(`classes/${s.classId}/locked`), on ? true : null))
}

export async function removeStudent(id: string) {
  const s = teacherSession()
  await acked(update(r(`classes/${s.classId}`), {
    [`members/${id}`]: null, [`progress/${id}`]: null, [`presence/${id}`]: null, [`live/${id}`]: null, [`acts/${id}`]: null,
    [`watch/${id}`]: null, [`banned/${id}`]: true,
  }))
}
function teacherSession() {
  const s = store.session()
  if (s?.role !== 'teacher') throw new ClassError('auth')
  return s
}

// ---- the active class: one binding per session ----
interface Binding { s: Session; C: string; conn: string; offs: Unsubscribe[]; connected: boolean }
let bound: Binding | null = null
store.onSession(reconcile)

function reconcile() {
  const s = store.session()
  if (!authReady) return
  if (s && auth.currentUser?.uid !== s.uid) {
    if (bound?.s === s) unbind()
    // A teacher signs in again and gets the class back from the list. A student's identity is gone with its user.
    if (s.role === 'teacher') return setSession(null)
    if (!store.status().lost) store.resetStatus({ lost: true })
    return
  }
  if (bound?.s === s || (s && store.status().lost)) return // a lost class stays lost until the person drops it
  unbind()
  if (s) bind(s)
}

function bind(s: Session) {
  const C = `classes/${s.classId}`
  const b: Binding = { s, C, conn: push(r(`${C}/presence/${s.uid}`)).key!, offs: [], connected: false }
  bound = b
  const on = (path: string, f: (snap: DataSnapshot) => void) => b.offs.push(onValue(r(path), f, () => {}))
  const lose = () => { if (bound === b) { unbind(); store.resetStatus({ lost: true }) } }

  on('.info/connected', snap => {
    b.connected = snap.val() === true
    store.setStatus({ connected: b.connected })
    if (b.connected) connected(b).catch(quiet)
  })
  // The class itself: deleted (by the teacher or after 180 days without activity) means lost.
  on(`${C}/meta`, snap => {
    const m = snap.val()
    if (!m || (s.role === 'teacher' && m.owner !== s.uid)) return lose()
    owner = String(m.owner)
    if (s.role === 'student') follow(store.status().presenting)
  })

  if (s.role === 'teacher') {
    let members: Record<string, any> = {}, progress: Record<string, any> = {}, presence: Record<string, any> = {}
    const roster = () => store.setStatus({ roster: Object.entries(members).map(([id, m]) => toStudent(id, m, progress[id], presence[id])) })
    on(`${C}/members`, snap => { members = snap.val() ?? {}; roster() })
    on(`${C}/progress`, snap => { progress = snap.val() ?? {}; roster() })
    on(`${C}/presence`, snap => { presence = snap.val() ?? {}; roster() })
    on(`${C}/locked`, snap => store.setStatus({ locked: snap.val() === true }))
  } else {
    // Removed by the teacher, or the class was deleted: this member's entry goes.
    on(`${C}/members/${s.uid}`, snap => { if (!snap.exists()) lose() })
    on(`${C}/watch/${s.uid}`, snap => {
      const w = snap.val()
      const was = store.status().watched
      store.setStatus({ watched: !!w, control: w?.control === true })
      if (!w && was) stopLive() // nobody looks any more: what this browser published goes
      if (w && !was) flushLive()
    })
    on(`${C}/present`, snap => { store.setStatus({ presenting: snap.val() === true }); follow(snap.val() === true) })
    b.offs.push(onChildAdded(r(`${C}/acts/${s.uid}`), snap => {
      // Only the tab the person looks at applies the teacher's actions; a hidden second tab leaves them to it.
      if (document.visibilityState !== 'visible') return
      try { const a = JSON.parse(String(snap.val()?.json)); store.acts(Array.isArray(a) ? a : [a]) } catch { /* not ours to fix */ }
      remove(snap.ref).catch(quiet)
    }, () => {}))
    get(r(`${C}/progress/${s.uid}`)).then(p => { if (bound === b) { sentProgress = p.val() ?? {}; syncProgress() } }, quiet)
  }
}

/** On every (re)connection: what must go when this connection drops, then the presence entry, then state to restore. */
async function connected(b: Binding) {
  const { s, C } = b
  const ops = [onDisconnect(r(`${C}/presence/${s.uid}/${b.conn}`)).remove()]
  // The teacher's live node and `present` exist only while presenting: register them only in the tab that presents,
  // so that closing a second dashboard tab does not end a presentation running in another one.
  if (s.role === 'student' || wantPresent) ops.push(onDisconnect(r(`${C}/live/${s.uid}`)).remove())
  if (s.role === 'teacher' && wantPresent) ops.push(onDisconnect(r(`${C}/present`)).remove())
  if (s.role === 'teacher' && wantWatch) ops.push(onDisconnect(r(`${C}/watch/${wantWatch.id}`)).remove())
  await Promise.all(ops)
  if (bound !== b) return
  await set(r(`${C}/presence/${s.uid}/${b.conn}`), true)
  sentState = sentCursor = '' // onDisconnect removed what was published before the drop
  if (s.role === 'teacher') {
    set(r(`${C}/seen`), serverTimestamp()).catch(quiet)
    if (wantPresent) set(r(`${C}/present`), true).catch(quiet)
    if (wantWatch) set(r(`${C}/watch/${wantWatch.id}`), { control: wantWatch.control }).catch(quiet)
  } else syncProgress()
  flushLive()
}

function unbind() {
  const b = bound
  if (!b) return
  bound = null
  b.offs.forEach(f => f())
  follow(false)
  watchLive(null)
  stateSend.cancel(); cursorSend.cancel()
  queue = []; latest = null; sentState = sentCursor = ''; sentProgress = null; owner = null
  const { s, C } = b
  // Cancel what this connection asked the server to do on disconnect, and take down what it published.
  const gone = [`${C}/presence/${s.uid}/${b.conn}`, `${C}/live/${s.uid}`]
  if (s.role === 'teacher') {
    if (wantPresent) gone.push(`${C}/present`)
    if (wantWatch) gone.push(`${C}/watch/${wantWatch.id}`)
  }
  for (const p of gone) { onDisconnect(r(p)).cancel().catch(quiet); remove(r(p)).catch(() => {}) }
  wantPresent = false; wantWatch = null
  store.resetStatus()
}

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
function toStudent(id: string, m: any, p: any, presence: unknown): Student {
  return {
    id, name: typeof m?.name === 'string' ? m.name : '', online: !!presence && typeof presence === 'object' && Object.keys(presence).length > 0,
    done: typeof p?.done === 'string' && p.done ? p.done.split(',') : [], xp: num(p?.xp), lesson: typeof p?.lesson === 'string' ? p.lesson : null,
    step: num(p?.step), stepSince: num(p?.stepSince), lastSeen: num(p?.lastSeen),
  }
}

// ---- progress (student): written only when it changed ----
let wantProgress: { lesson: string | null; step: number } | null = null
let sentProgress: Record<string, unknown> | null = null
function progressNow(lesson: string | null, step: number, fresh: boolean) {
  const p = getProgress()
  const done = p.done.filter(id => /^[a-z0-9-]{1,40}$/.test(id)).join(',')
  return {
    done, xp: Math.min(100000, Math.max(0, Math.round(p.xp) || 0)), lesson: lesson ? lesson.slice(0, 40) : null, step: Math.min(50, Math.max(0, Math.round(step) || 0)),
    lastSeen: serverTimestamp(), ...(fresh ? { stepSince: serverTimestamp() } : {}),
  }
}
export function reportProgress(lesson: string | null, step: number) { wantProgress = { lesson, step }; syncProgress() }
function syncProgress() {
  const b = bound
  if (!b || b.s.role !== 'student' || !wantProgress || !sentProgress) return
  const next = progressNow(wantProgress.lesson, wantProgress.step, false)
  const old = sentProgress
  if (next.done === old.done && next.xp === old.xp && next.lesson === (old.lesson ?? null) && next.step === old.step) return
  const moved = next.lesson !== (old.lesson ?? null) || next.step !== old.step
  sentProgress = { done: next.done, xp: next.xp, lesson: next.lesson, step: next.step }
  update(r(`${b.C}/progress/${b.s.uid}`), moved ? { ...next, stepSince: serverTimestamp() } : next).catch(quiet)
}

// ---- teacher: watch one student, present ----
let wantWatch: { id: string; control: boolean } | null = null
let wantPresent = false
export function watch(id: string | null, control: boolean) {
  const b = bound
  if (b?.s.role !== 'teacher') return
  const prev = wantWatch
  if ((prev?.id ?? null) === id && (!id || prev?.control === control)) return
  wantWatch = id ? { id, control } : null
  // Writes from one client reach the server in order, so stop-then-start (StrictMode, switching students) ends right.
  if (prev && prev.id !== id) {
    onDisconnect(r(`${b.C}/watch/${prev.id}`)).cancel().catch(quiet)
    remove(r(`${b.C}/watch/${prev.id}`)).catch(quiet)
    queue = []
  }
  if (id) {
    if (prev?.id !== id) onDisconnect(r(`${b.C}/watch/${id}`)).remove().catch(quiet)
    set(r(`${b.C}/watch/${id}`), { control }).catch(quiet)
  }
  if (prev?.id !== id) watchLive(id)
}
export function present(on: boolean) {
  const b = bound
  if (b?.s.role !== 'teacher' || on === wantPresent) return
  wantPresent = on
  for (const p of [`${b.C}/present`, `${b.C}/live/${b.s.uid}`]) (on ? onDisconnect(r(p)).remove() : onDisconnect(r(p)).cancel()).catch(quiet)
  if (on) { set(r(`${b.C}/present`), true).catch(quiet); flushLive() } else stopLive(true)
}

// ---- live: publish this simulator while someone may look ----
let latest: Omit<Live, 'from'> | null = null
let latestState: DawState | null = null, latestJson = ''
let sentState = '', sentCursor = ''
const mayPublish = () => !!bound?.connected && document.visibilityState === 'visible' && (bound.s.role === 'teacher' ? wantPresent : store.status().watched)
const stateSend = throttle(() => {
  const b = bound
  if (!b || !latest || !mayPublish()) return
  if (latest.state !== latestState) { latestState = latest.state; latestJson = JSON.stringify(latest.state) }
  const v = { step: Math.min(50, Math.max(0, Math.round(latest.step) || 0)), json: latestJson, ...(latest.lesson ? { lesson: latest.lesson.slice(0, 40) } : {}) }
  const key = `${v.lesson ?? ''}|${v.step}|${v.json}`
  if (key === sentState) return
  if (v.json.length > 200_000) return quiet(new Error('state too large to publish'))
  sentState = key
  set(r(`${b.C}/live/${b.s.uid}/state`), v).catch(e => { sentState = ''; quiet(e) })
}, 200)
const cursorSend = throttle(() => {
  const b = bound
  if (!b || !latest || !mayPublish()) return
  const c = latest.cursor
  const v = c && Number.isFinite(c.x) && Number.isFinite(c.y) ? { x: c.x, y: c.y, ...(c.t ? { t: c.t.slice(0, 80) } : {}), ...(c.d ? { d: true } : {}) } : null
  const key = JSON.stringify(v)
  if (key === sentCursor) return
  sentCursor = key
  set(r(`${b.C}/live/${b.s.uid}/cursor`), v).catch(e => { sentCursor = ''; quiet(e) })
}, 167)
export function publish(l: Omit<Live, 'from'>) { latest = l; flushLive() }
function flushLive() { if (latest) { stateSend(); cursorSend() } }
/** Nobody may look any more: remove what this browser published. The teacher also ends `present`. */
function stopLive(endPresent = false) {
  const b = bound
  if (!b) return
  stateSend.cancel(); cursorSend.cancel()
  sentState = sentCursor = ''
  remove(r(`${b.C}/live/${b.s.uid}`)).catch(quiet)
  if (endPresent) remove(r(`${b.C}/present`)).catch(quiet)
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') flushLive() })

// ---- live: receive the watched student (teacher) or the presentation (student) ----
let owner: string | null = null
let stopFollow: (() => void) | null = null
let following: string | null = null
function listenLive(uid: string, from: string): () => void {
  const C = bound!.C
  let state: { lesson: string | null; step: number; state: DawState } | null = null, cursor: Cursor | null = null
  const emit = () => { if (state) store.live({ from, ...state, cursor }) }
  const a = onValue(r(`${C}/live/${uid}/state`), snap => {
    const v = snap.val()
    if (!v) return
    // JSON text from another person's browser: parse it here, the pages run it through sanitize() before drawing.
    try { state = { lesson: typeof v.lesson === 'string' ? v.lesson : null, step: Number(v.step) || 0, state: JSON.parse(String(v.json)) } } catch { return }
    emit()
  }, () => {})
  const c = onValue(r(`${C}/live/${uid}/cursor`), snap => { const v = snap.val(); cursor = v && typeof v === 'object' ? v : null; emit() }, () => {})
  return () => { a(); c(); store.dropLive(from) }
}
/** Student: follow the teacher's simulator while presenting. */
function follow(on: boolean) {
  const target = on && bound && owner ? owner : null
  if (target === following) return
  stopFollow?.(); stopFollow = null; following = target
  if (target) stopFollow = listenLive(target, 'teacher')
}
let stopWatchLive: (() => void) | null = null
function watchLive(id: string | null) {
  stopWatchLive?.(); stopWatchLive = null
  if (id && bound) stopWatchLive = listenLive(id, id)
}

// ---- teacher in control: actions to the student, batched ----
let queue: { id: string; a: Action }[] = []
const actSend = throttle(() => {
  const b = bound, id = wantWatch?.control ? wantWatch.id : null // control handed back meanwhile: drop the rest
  const mine = queue.filter(x => x.id === id).map(x => x.a)
  queue = []
  if (!b || !id || !mine.length) return
  // One push per batch, under the 4000-character limit of an act. An action that alone is too long cannot be sent.
  let batch: string[] = []
  const flush = () => { if (batch.length) push(r(`${b.C}/acts/${id}`), { json: `[${batch.join(',')}]` }).catch(quiet); batch = [] }
  for (const a of coalesce(mine)) {
    const j = JSON.stringify(a)
    if (j.length > 3990) { quiet(new Error('action too large to send')); continue }
    if (batch.reduce((n, x) => n + x.length + 1, 2) + j.length > 4000) flush()
    batch.push(j)
  }
  flush()
}, 100)
export function sendActions(id: string, a: Action[]) {
  if (bound?.s.role !== 'teacher' || !wantWatch?.control || wantWatch.id !== id) return
  queue.push(...a.map(x => ({ id, a: x })))
  actSend()
}

// Last: every handler above is in place before the first auth event arrives.
onAuthStateChanged(auth, u => {
  authReady = true
  store.setAuth({ ready: true, user: account(u) })
  listClasses()
  reconcile()
})
