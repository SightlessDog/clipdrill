// Classroom over Firebase Auth + Realtime Database. Loaded on demand by src/classroom.ts; every Firebase import of
// the app is in this file. The data contract and its reasons are in database.rules.json.
import { initializeApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import {
  GoogleAuthProvider, browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator, deleteUser, indexedDBLocalPersistence,
  initializeAuth, isSignInWithEmailLink, onAuthStateChanged, sendSignInLinkToEmail, signInAnonymously, signInWithEmailLink, signInWithPopup,
  signOut, type User,
} from 'firebase/auth'
import {
  connectDatabaseEmulator, get, getDatabase, onChildAdded, onDisconnect, onValue, push, ref, remove, serverTimestamp, set,
  update, type DataSnapshot, type Unsubscribe,
} from 'firebase/database'
import { forceWebSockets } from 'firebase/database'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { ClassError, EMULATOR, setSession, store, type PlanId, type CancelForm, type CancelReceipt, type Account, type ClassInfo, type Cursor, type Live, type SavedSet, type Session, type Student } from './classroom.ts'
import { isCrew } from './game.ts'
import { coalesce, type Action, type DawState } from './daw/model.ts'
import { getProgress, onProgress, update as updateProgress } from './progress.ts'
import { fromAccount, merge, toAccount, type Synced } from './account-progress.ts'

const env = import.meta.env
// The demo project on the local emulators: the dev server without config, or any build with VITE_FIREBASE_EMULATOR=1.
const emulate = EMULATOR || (!env.VITE_FIREBASE_API_KEY && env.DEV)
if (!emulate && !env.VITE_FIREBASE_API_KEY) throw new Error('Firebase is not configured: set the VITE_FIREBASE_* variables (see .env.example).')
const app = initializeApp(emulate
  ? { apiKey: 'demo-key', authDomain: 'demo-clipdrill.firebaseapp.com', databaseURL: 'https://demo-clipdrill-default-rtdb.firebaseio.com', projectId: 'demo-clipdrill' }
  : { apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, databaseURL: env.VITE_FIREBASE_DATABASE_URL, projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID })
if (!emulate && env.VITE_APPCHECK_SITE_KEY) initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(env.VITE_APPCHECK_SITE_KEY), isTokenAutoRefreshEnabled: true })
// No popup resolver here: getAuth() would attach it, and on Safari it then loads an iframe from <project>.firebaseapp.com
// and apis.google.com at page load. Google is contacted only when the teacher clicks "Sign in with Google".
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
// WebSockets only. After one failed socket (a page that navigates away while it connects, as the redirect to the
// payment page does) the SDK remembers it and starts with long polling, which loads script from a server host
// (s-….firebasedatabase.app) that the Content Security Policy does not allow: the database then stayed dead in that
// browser, and a paid plan never showed. A network that blocks WebSockets must allow wss://*.firebasedatabase.app.
forceWebSockets()
const db = getDatabase(app)
const fns = getFunctions(app, 'europe-west1')
if (emulate) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectDatabaseEmulator(db, '127.0.0.1', 9000)
  connectFunctionsEmulator(fns, '127.0.0.1', 5001)
}

// ---- helpers ----
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const EMAIL_KEY = 'clipdrill:signin-email'
const SLOT_KEY = 'clipdrill:presence-slot'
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
    pendingLink = link
    if (email) completeLink(link, email).catch(() => {})
    else store.setAuth({ link: 'ask' }) // opened on another device: ask for the address again
  }
}
async function completeLink(link: string, email: string) {
  store.setAuth({ link: 'busy' })
  try {
    await signInWithEmailLink(auth, clean(email), link)
    pendingLink = null
    store.setAuth({ link: null })
  } catch (e) {
    const x = authError(e)
    // A wrong address (also a wrong stored one) can be typed again; any other failure ends this link.
    store.setAuth({ link: x.message === 'invalid' ? 'ask' : x.message })
    if (x.message !== 'invalid') pendingLink = null
    throw x
  } finally {
    try { localStorage.removeItem(EMAIL_KEY) } catch { /* private mode */ }
    if (!pendingLink) history.replaceState(null, '', location.pathname + '#/teach')
  }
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
  try { await signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver) } catch (x) {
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

// ---- paid plan. The server writes users/{uid}/plan (functions/src/billing.ts); this browser only reads it. ----
let stopPlan: Unsubscribe | null = null
function watchPlan() {
  stopPlan?.(); stopPlan = null
  const u = auth.currentUser
  if (!u || u.isAnonymous) return store.setPlan(null, false)
  stopPlan = onValue(r(`users/${u.uid}/plan`), s => {
    const p = s.val()?.plan
    store.setPlan(p === 'monthly' || p === 'annual' || p === 'lifetime' || p === 'teacher' ? p : null, true)
  }, quiet)
}
// ---- progress of an account: users/{uid}/progress, so a learner who signs in finds lessons, XP and times on any computer ----
// Both sides only ever add (src/account-progress.ts), so two devices cannot overwrite each other. The plan is not part of it.
let stopProgress: (() => void) | null = null
function syncAccount() {
  stopProgress?.(); stopProgress = null
  const u = auth.currentUser
  if (!u || u.isAnonymous) return
  const at = r(`users/${u.uid}/progress`)
  const mono = (s: Synced) => JSON.stringify({ ...toAccount(s), name: '' })
  let server: string | null = null, timer = 0 // `server`: what the database holds, null until its first answer
  const save = () => { timer = 0; const mine = toAccount(getProgress()); if (server !== null && JSON.stringify(mine) !== server) set(at, mine).catch(quiet) }
  const soon = () => { clearTimeout(timer); timer = window.setTimeout(save, 1500) }
  const offLocal = onProgress(soon)
  const offServer = onValue(at, snap => {
    const theirs = fromAccount(snap.val()), mine = getProgress(), m = merge(mine, theirs)
    server = JSON.stringify(toAccount(theirs))
    // The server knows more: take it (that change comes back through onProgress and is saved). It knows less: save.
    // A name that differs alone starts no write: two devices with two names would answer each other for ever.
    if (mono(m) !== mono(mine) || m.name !== mine.name) updateProgress(p => ({ ...p, ...m }))
    else if (mono(m) !== mono(theirs)) soon()
  }, quiet)
  stopProgress = () => { offLocal(); offServer(); clearTimeout(timer) }
}

async function call(name: string, data: unknown): Promise<string> {
  if (!isTeacher()) throw new ClassError('auth')
  try {
    return (await httpsCallable<unknown, { url: string }>(fns, name)(data)).data.url
  } catch (e) {
    const code = String((e as { code?: string })?.code ?? '')
    console.warn('billing:', code)
    throw new ClassError(code === 'functions/already-exists' ? 'exists' : code === 'functions/unauthenticated' ? 'auth' : code === 'functions/unavailable' || code === 'functions/deadline-exceeded' ? 'network' : 'config')
  }
}
/** Address of Stripe's payment page for a plan. */
export const checkout = (plan: PlanId, terms: string) => call('createCheckout', { plan, consent: true, terms, lang: getProgress().lang })
/** Cancellation without signing in (§ 312k BGB). Anyone can send one: the server only ends subscriptions at the end of the period. */
export async function requestCancel(d: CancelForm): Promise<CancelReceipt> {
  try { return (await httpsCallable<CancelForm & { lang: string }, CancelReceipt>(fns, 'cancelRequest')({ ...d, lang: getProgress().lang })).data } catch (e) {
    const code = String((e as { code?: string })?.code ?? '')
    throw new ClassError(code === 'functions/invalid-argument' ? 'invalid' : code === 'functions/unavailable' || code === 'functions/deadline-exceeded' ? 'network' : 'config')
  }
}
/** Address of Stripe's customer portal. */
export const billingPortal = () => call('billingPortal', {})

// ---- a teacher's saved sets (Studio). Rules: teachers/{uid}/sets, slots s0..s19. ----
const SET_SLOTS = 20
const setsRef = () => { if (!isTeacher()) throw new ClassError('auth'); return `teachers/${auth.currentUser!.uid}/sets` }
export async function listSets(): Promise<SavedSet[]> {
  const v: Record<string, { name?: unknown; json?: unknown; at?: unknown }> = (await acked(get(r(setsRef())))).val() ?? {}
  return Object.entries(v).map(([id, x]) => ({ id, name: String(x.name ?? ''), json: String(x.json ?? ''), at: Number(x.at) || 0 })).sort((a, b) => b.at - a.at)
}
/** Save into `id`, or into a free slot. Rejects with 'size' (set too large) or 'full' (every slot is taken). Returns the slot. */
export async function saveSet(id: string | null, name: string, json: string): Promise<string> {
  const path = setsRef()
  if (json.length > MAX_JSON) throw new ClassError('size')
  let slot = id
  if (!slot) {
    const used = Object.keys((await acked(get(r(path)))).val() ?? {})
    slot = Array.from({ length: SET_SLOTS }, (_, i) => `s${i}`).find(s => !used.includes(s)) ?? null
    if (!slot) throw new ClassError('full')
  }
  await acked(set(r(`${path}/${slot}`), { name: clean(name).slice(0, 60) || 'Untitled', json, at: serverTimestamp() }))
  return slot
}
export async function deleteSet(id: string) { await acked(remove(r(`${setsRef()}/${id}`))) }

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

export async function joinClass(rawCode: string, name: string, avatar: string) {
  const code = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const n = clean(name)
  if (code.length !== 8 || !n) throw new ClassError('invalid')
  if (isTeacher()) throw new ClassError('teacher')
  // The rules let only signed-in users read codes/{code}: sign in first, and delete that user again if the join fails,
  // so that a mistyped code leaves nothing behind.
  const fresh = !auth.currentUser
  if (fresh) try { await signInAnonymously(auth) } catch (x) { throw authError(x) }
  try {
    const uid = auth.currentUser!.uid
    const id = (await acked(get(r(`codes/${code}`)))).val()
    if (typeof id !== 'string') throw new ClassError('not-found')
    const meta = (await acked(get(r(`classes/${id}/meta`)))).val()
    if (!meta) throw new ClassError('not-found')
    const C = `classes/${id}`
    try {
      await acked(update(r(C), { [`members/${uid}`]: { name: n, joined: serverTimestamp(), ...(isCrew(avatar) ? { avatar } : {}) }, [`progress/${uid}`]: progressNow(null, 0, true) }))
    } catch (e) {
      // Refused: already a member (a second join from this browser), or closed to new students, or removed.
      if ((e as Error).message !== 'invalid') throw e
      const me = await acked(get(r(`${C}/members/${uid}`))).catch(() => null)
      if (!me?.exists()) throw new ClassError('closed')
    }
    setSession({ role: 'student', uid, classId: id, code, className: String(meta.name ?? ''), teacher: String(meta.teacher ?? ''), name: n })
  } catch (e) {
    if (fresh) await dropAnonymous()
    throw e
  }
}

/** Delete the anonymous user of this browser (a student's identity). If the server refuses, at least sign it out here. */
export async function dropAnonymous() {
  const u = auth.currentUser
  if (u?.isAnonymous) await deleteUser(u).catch(e => { console.warn('classroom: the anonymous user was not deleted', e); return signOut(auth) })
}

/** One update, as the rules want: the class, its code and the owner's index entry. Without a class, only the entry. */
const deleteClass = (uid: string, id: string, code: string | null) =>
  acked(update(r(), { ...(code ? { [`classes/${id}`]: null, [`codes/${code}`]: null } : {}), [`teachers/${uid}/classes/${id}`]: null }))
    .then(() => { metas.delete(id) })

export async function leaveClass() {
  const s = store.session()
  if (!s) return
  if (s.role === 'teacher') await deleteClass(s.uid, s.classId, s.code)
  else {
    const C = `classes/${s.classId}`
    await acked(update(r(C), { [`members/${s.uid}`]: null, [`progress/${s.uid}`]: null, [`presence/${s.uid}`]: null, [`live/${s.uid}`]: null, [`acts/${s.uid}`]: null }))
  }
  setSession(null)
  if (s.role === 'student') await dropAnonymous()
}

/** Teacher: delete every class they own, then the account. Rejects with 'recent' when Firebase wants a fresh sign-in. */
export async function deleteAccount() {
  const u = auth.currentUser
  if (!u || u.isAnonymous) throw new ClassError('auth')
  if (store.session()?.role === 'teacher') setSession(null)
  for (const id of Object.keys((await acked(get(r(`teachers/${u.uid}/classes`)))).val() ?? {})) {
    const meta = (await acked(get(r(`classes/${id}/meta`)))).val()
    await deleteClass(u.uid, id, meta?.owner === u.uid ? String(meta.code) : null)
  }
  await acked(remove(r(`teachers/${u.uid}/sets`)))
  try { await deleteUser(u) } catch (x) {
    throw (x as { code?: string })?.code === 'auth/requires-recent-login' ? new ClassError('recent') : authError(x)
  }
  setSession(null)
  try { localStorage.removeItem(EMAIL_KEY) } catch { /* private mode */ }
}

export async function lockClass(on: boolean) {
  const s = teacherSession()
  await acked(set(r(`classes/${s.classId}/locked`), on ? true : null))
}

export async function removeStudent(id: string) {
  const s = teacherSession()
  await acked(update(r(`classes/${s.classId}`), {
    [`members/${id}`]: null, [`progress/${id}`]: null, [`presence/${id}`]: null, [`live/${id}`]: null, [`acts/${id}`]: null,
    [`watch/${id}`]: null, [`liveAt/${id}`]: null, [`banned/${id}`]: true,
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

/** This tab's presence slot, c0 to c9 (the rules allow no more). A reload keeps it. Two tabs can share one: see REASSERT. */
function slot() {
  const pick = () => `c${crypto.getRandomValues(new Uint8Array(1))[0] % 10}`
  try {
    const s = sessionStorage.getItem(SLOT_KEY)
    if (s && /^c[0-9]$/.test(s)) return s
    const n = pick()
    sessionStorage.setItem(SLOT_KEY, n)
    return n
  } catch { return pick() }
}
/**
 * Say "here" again this often. The slot can go while this tab is open: another tab with the same slot closed, or the
 * previous page load of this tab disconnected late. The server's cleanup then also removed what this tab publishes.
 */
const REASSERT = 10_000

function bind(s: Session) {
  const C = `classes/${s.classId}`
  const b: Binding = { s, C, conn: slot(), offs: [], connected: false }
  bound = b
  const on = (path: string, f: (snap: DataSnapshot) => void) => b.offs.push(onValue(r(path), f, () => {}))
  const lose = () => { if (bound === b) { unbind(); store.resetStatus({ lost: true }) } }

  on('.info/connected', snap => {
    b.connected = snap.val() === true
    store.setStatus({ connected: b.connected })
    if (b.connected) connected(b).catch(quiet)
  })
  const tick = setInterval(() => {
    if (bound !== b || !b.connected) return
    set(r(`${C}/presence/${s.uid}/${b.conn}`), true).catch(quiet)
    if (publishing()) { sentState = sentCursor = ''; flushLive() }
  }, REASSERT)
  b.offs.push(() => clearInterval(tick))
  // The class itself: deleted (by the teacher or after 180 days without activity) means lost.
  on(`${C}/meta`, snap => {
    const m = snap.val()
    if (!m || (s.role === 'teacher' && m.owner !== s.uid)) return lose()
    owner = String(m.owner)
    if (s.role === 'student') follow(store.status().presenting)
  })
  on(`${C}/pro`, snap => store.setStatus({ pro: snap.val() === true }))

  if (s.role === 'teacher') {
    let members: Record<string, any> = {}, progress: Record<string, any> = {}, presence: Record<string, any> = {}
    const roster = () => store.setStatus({ roster: Object.entries(members).map(([id, m]) => toStudent(id, m, progress[id], presence[id])) })
    on(`${C}/members`, snap => { members = snap.val() ?? {}; roster() })
    on(`${C}/progress`, snap => { progress = snap.val() ?? {}; roster() })
    on(`${C}/presence`, snap => { presence = snap.val() ?? {}; roster() })
    on(`${C}/locked`, snap => store.setStatus({ locked: snap.val() === true }))
    // Another tab of this teacher stopped watching or presenting, or closed (its onDisconnect ran): this tab still
    // wants it, so it sets it again. The member check ends the loop when the student was removed.
    on(`${C}/watch`, snap => {
      const w = wantWatch
      if (w && b.connected && !snap.child(w.id).exists() && members[w.id]) set(r(`${C}/watch/${w.id}`), { control: w.control }).catch(quiet)
    })
    on(`${C}/present`, snap => {
      if (!wantPresent || !b.connected || snap.exists()) return
      set(r(`${C}/present`), true).catch(quiet)
      sentState = sentCursor = '' // the server's cleanup removes the live node with `present`
      flushLive()
    })
  } else {
    // Removed by the teacher, or the class was deleted: this member's entry goes.
    on(`${C}/members/${s.uid}`, snap => { if (!snap.exists()) lose() })
    let stopActs: Unsubscribe | null = null
    b.offs.push(() => stopActs?.())
    on(`${C}/watch/${s.uid}`, snap => {
      const w = snap.val()
      const was = store.status().watched
      store.setStatus({ watched: !!w, control: w?.control === true })
      if (!w && was) { stopLive(); stopActs?.(); stopActs = null } // nobody looks any more: what this browser published goes
      if (w && !was) {
        // A new watch: actions left from an earlier one (a closed or hidden tab) must not run now.
        remove(r(`${C}/acts/${s.uid}`)).catch(quiet)
        stopActs = onChildAdded(r(`${C}/acts/${s.uid}`), snap => {
          remove(snap.ref).catch(quiet) // every tab removes what it gets: an action is for now or never
          if (!publishing()) return // only the tab that shows its simulator to the teacher applies it
          try { const a = JSON.parse(String(snap.val()?.json)); store.acts(Array.isArray(a) ? a : [a]) } catch { /* not ours to fix */ }
        }, () => {})
        flushLive()
      }
    })
    on(`${C}/present`, snap => { store.setStatus({ presenting: snap.val() === true }); follow(snap.val() === true) })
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
  queue = []; latest = null; sentState = sentCursor = ''; shown = false; sentProgress = null; owner = null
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

/** Roster entries come from other people's browsers: keep only what can be shown, in range. */
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, x) : 0)
function toStudent(id: string, m: any, p: any, presence: unknown): Student {
  return {
    id, name: typeof m?.name === 'string' ? m.name : '', avatar: isCrew(m?.avatar) ? m.avatar : 'kick', online: !!presence && typeof presence === 'object' && Object.keys(presence).length > 0,
    done: typeof p?.done === 'string' && p.done ? p.done.split(',') : [], xp: Math.round(num(p?.xp)), lesson: typeof p?.lesson === 'string' ? p.lesson : null,
    step: Math.floor(num(p?.step)), stepSince: num(p?.stepSince), lastSeen: num(p?.lastSeen),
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
/** Keep equal to live/$uid/state/json in database.rules.json. */
const MAX_JSON = 200_000
/** What a tab writes when it goes to the background after showing its simulator. Inside `json`: the rules allow no other field. */
const HIDDEN = '{"hidden":true}'
let latest: Omit<Live, 'from'> | null = null
let latestState: DawState | null = null, latestJson = ''
let sentState = '', sentCursor = '', retry = 250, big = false
/** This tab's last state write showed its simulator. Only that tab says "in the background" when it is hidden. */
let shown = false
const mayPublish = () => !!bound?.connected && (bound.s.role === 'teacher' ? wantPresent : store.status().watched)
/** This tab shows its simulator to the viewer now. It alone applies the teacher's actions. */
const publishing = () => mayPublish() && document.visibilityState === 'visible' && !!latest
// At most 4 writes a second: the rules refuse a state written less than 150 ms after the previous one, and two
// writes sent 250 ms apart still arrive more than 150 ms apart when the network bunches them a little.
const stateSend = throttle(() => {
  const b = bound
  if (!b || !latest || !mayPublish()) return
  const hidden = document.visibilityState !== 'visible'
  if (hidden && !shown) return
  if (!hidden && latest.state !== latestState) { latestState = latest.state; latestJson = JSON.stringify(latest.state) }
  const v = { step: Math.min(50, Math.max(0, Math.round(latest.step) || 0)), json: hidden ? HIDDEN : latestJson, ...(latest.lesson ? { lesson: latest.lesson.slice(0, 40) } : {}) }
  const key = `${v.lesson ?? ''}|${v.step}|${v.json}`
  if (key === sentState) return
  if (v.json.length > MAX_JSON) {
    if (!big) { big = true; console.warn('classroom: this simulator state is too large to show live') }
    return
  }
  sentState = key; shown = !hidden
  // `at` and liveAt/{uid} carry the same server time in one update: the rules keep 150 ms between two writes there.
  update(r(b.C), { [`live/${b.s.uid}/state`]: { ...v, at: serverTimestamp() }, [`liveAt/${b.s.uid}`]: serverTimestamp() }).then(() => { retry = 250 }, e => {
    // Refused: most often less than 150 ms after the previous write (network jitter, or another tab of this person,
    // which shares liveAt), or the watch ended while the write was on its way. Send the latest state again soon.
    // The wait is capped at 1 s: a long back-off left over from earlier refusals made a later frame arrive seconds late.
    sentState = ''
    quiet(e)
    console.debug('classroom: live state write refused, retry in', retry, 'ms')
    setTimeout(stateSend, retry)
    retry = Math.min(retry * 2, 1000)
  })
}, 250)
const cursorSend = throttle(() => {
  const b = bound
  if (!b || !latest || !publishing()) return
  const c = latest.cursor
  const v = c && Number.isFinite(c.x) && Number.isFinite(c.y) ? { x: c.x, y: c.y, ...(c.t ? { t: c.t.slice(0, 80) } : {}), ...(c.d ? { d: true } : {}) } : null
  const key = JSON.stringify(v)
  if (key === sentCursor) return
  sentCursor = key
  set(r(`${b.C}/live/${b.s.uid}/cursor`), v).catch(e => { sentCursor = ''; quiet(e) })
}, 167)
/** null: this tab no longer shows a simulator (the lesson page closed). */
export function publish(l: Omit<Live, 'from'> | null) { latest = l; flushLive() }
function flushLive() { if (latest) { stateSend(); cursorSend() } }
/** Nobody may look any more: remove what this browser published. The teacher also ends `present`. */
function stopLive(endPresent = false) {
  const b = bound
  if (!b) return
  stateSend.cancel(); cursorSend.cancel()
  sentState = sentCursor = ''; shown = false
  remove(r(`${b.C}/live/${b.s.uid}`)).catch(quiet)
  if (endPresent) remove(r(`${b.C}/present`)).catch(quiet)
}
// Hidden: say so (stateSend writes HIDDEN). Visible again: show the simulator.
addEventListener('visibilitychange', () => { sentState = ''; flushLive() })

// ---- live: receive the watched student (teacher) or the presentation (student) ----
let owner: string | null = null
let stopFollow: (() => void) | null = null
let following: string | null = null
function listenLive(uid: string, from: string): () => void {
  const C = bound!.C
  let state: Omit<Live, 'from' | 'cursor'> | 'hidden' | null = null, cursor: Cursor | null = null
  const emit = () => store.live(from, state === null || state === 'hidden' ? state : { from, ...state, cursor })
  const a = onValue(r(`${C}/live/${uid}/state`), snap => {
    const v = snap.val()
    if (!v) state = null // removed: the frame goes, the view waits
    // JSON text from another person's browser: parse it here, the pages run it through sanitize() before drawing.
    else try {
      const json = JSON.parse(String(v.json))
      state = json?.hidden === true ? 'hidden' : { lesson: typeof v.lesson === 'string' ? v.lesson : null, step: Number(v.step) || 0, state: json }
    } catch { return }
    emit()
  }, () => {})
  const c = onValue(r(`${C}/live/${uid}/cursor`), snap => { const v = snap.val(); cursor = v && typeof v === 'object' ? v : null; if (state && state !== 'hidden') emit() }, () => {})
  return () => { a(); c(); store.live(from, null) }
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

// ---- teacher in control: actions to the student ----
let queue: { id: string; a: Action }[] = []
const actSend = throttle(() => {
  const b = bound, id = wantWatch?.control ? wantWatch.id : null // control handed back meanwhile: drop the rest
  const mine = queue.filter(x => x.id === id).map(x => x.a)
  queue = []
  if (!b || !id) return
  // One push per action. An action longer than the 4000 characters the rules allow cannot be sent.
  for (const a of coalesce(mine)) {
    const json = JSON.stringify(a)
    if (json.length > 4000) quiet(new Error('action too large to send'))
    else push(r(`${b.C}/acts/${id}`), { json }).catch(quiet)
  }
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
  watchPlan()
  syncAccount()
  listClasses()
  reconcile()
})
