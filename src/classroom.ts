// Classroom state for the pages. No Firebase import here: the SDK lives in src/firebase.ts and loads only when this
// browser is in a class, or the person opens #/teach or #/join. Marketing pages and solo lessons never download it.
import { useSyncExternalStore } from 'react'
import { useProgress } from './progress.ts'
import type { Action, DawState } from './daw/model.ts'

/**
 * The active class in this browser. A cache for the first paint: the database is the truth.
 * Identity is the Firebase user (`uid`): a student is an anonymous user, a teacher a signed-in one.
 */
export interface Session { role: 'teacher' | 'student'; uid: string; classId: string; code: string; className: string; teacher: string; name: string }
export interface Student { id: string; name: string; /** Studio crew id, checked against the list. */ avatar: string; online: boolean; done: string[]; xp: number; lesson: string | null; step: number; stepSince: number; lastSeen: number }
/** Pointer position as fractions of the control `t` it is over (or of the whole simulator), so it lands right at any window size. `d`: button down. */
export interface Cursor { x: number; y: number; t?: string; d?: boolean }
export interface Live { from: string; lesson: string | null; step: number; state: DawState; cursor: Cursor | null }
export interface ClassStatus { connected: boolean; roster: Student[]; watched: boolean; control: boolean; presenting: boolean; /** The teacher closed the class to new students. */ locked: boolean; /** Clipdrill gave this class every lesson (classes/{id}/pro: no teacher or student can write it). */ pro: boolean; /** This class, or this member, no longer exists. */ lost: boolean }
export interface Account { uid: string; email: string | null; anonymous: boolean; verified: boolean; name: string | null }
/** `link`: state of an e-mail sign-in link opened in this browser ('busy', 'ask' for the e-mail, or a ClassError reason). */
export interface AuthState { ready: boolean; user: Account | null; link: string | null; /** The Firebase part did not load (offline, blocked). */ failed: boolean }
/** A paid plan, as the server stores it (functions/src/plan.ts). */
export type PlanId = 'monthly' | 'annual' | 'lifetime' | 'teacher'
/** What the dashboard and the live view get as "lesson" while a student works in the Studio (the free simulator). */
export const STUDIO = 'studio'
/** A set a teacher saved from the Studio: the simulator's state as JSON. */
export interface SavedSet { id: string; name: string; json: string; at: number }
export interface ClassInfo { id: string; name: string; code: string; teacher: string; created: number }

/** Any build against the local emulators (demo project), for tests only. The pages show an "EMULATOR" marker. */
export const EMULATOR = import.meta.env.VITE_FIREBASE_EMULATOR === '1'
/** Firebase config is set (production), or this is the dev server or an emulator build, which talk to the local emulators. */
export const CONFIGURED = !!import.meta.env.VITE_FIREBASE_API_KEY || import.meta.env.DEV || EMULATOR

const KEY = 'clipdrill:class:v2'
const IDLE: ClassStatus = { connected: false, roster: [], watched: false, control: false, presenting: false, locked: false, pro: false, lost: false }

function stored(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return s && typeof s.uid === 'string' && typeof s.classId === 'string' ? s : null
  } catch { return null }
}
try { localStorage.removeItem('clipdrill:class:v1') } catch { /* prototype sessions point at a server that is gone */ }

let session = stored()
let status = IDLE
let auth: AuthState = { ready: false, user: null, link: null, failed: false }
let classes: ClassInfo[] | null = null
let offset = 0
const subs = new Set<() => void>()
const sessionSubs = new Set<() => void>()
/** A frame, 'hidden' (the other person's tab is in the background) or null (nothing to show). */
export type LiveFrame = Live | 'hidden' | null
const liveSubs = new Set<(from: string, l: LiveFrame) => void>()
const actSubs = new Set<(a: unknown[]) => void>()
const lastLive = new Map<string, Live | 'hidden'>() // a view that opens later starts from the last frame, not from the next change
const emit = () => subs.forEach(f => f())
const sub = (f: () => void) => (subs.add(f), () => void subs.delete(f))

const PLAN_KEY = 'clipdrill:plan', ACCOUNT_KEY = 'clipdrill:account'
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
/** An account signed in here before: its plan must be asked from the server, so the Firebase part loads. */
const hasAccount = () => read(ACCOUNT_KEY) === '1'
// The remembered plan counts only with a remembered account: then the server is asked, and its answer replaces this.
let plan: PlanId | null = hasAccount() ? (['monthly', 'annual', 'lifetime', 'teacher'] as const).find(p => p === read(PLAN_KEY)) ?? null : null
export const useSession = () => useSyncExternalStore(sub, () => session)
export const useClass = () => useSyncExternalStore(sub, () => status)
export const useAccount = () => useSyncExternalStore(sub, () => auth)
/** This browser is in a class that has every lesson. Being in a class alone unlocks nothing: anyone can create one. */
export const useClassPro = () => { const s = useSession(), c = useClass(); return !!s && !c.lost && c.pro }
/**
 * The plan this person has paid for, or null. The server is the only source (users/{uid}/plan, written by the Stripe
 * webhook). The last answer is kept in this browser so that a paying learner does not see the paywall for a moment
 * on every page load; the server's answer replaces it as soon as it arrives.
 * A dev server or an emulator build also takes the plan stored with the progress: the tests unlock lessons that way.
 */
export const usePlan = (): PlanId | null => {
  const server = useSyncExternalStore(sub, () => plan)
  const local = useProgress().plan
  return server ?? (import.meta.env.DEV || EMULATOR ? local : null)
}
/** The signed-in teacher's classes, newest first. null until loaded. */
export const useClasses = () => useSyncExternalStore(sub, () => classes)
export function onLive(f: (from: string, l: LiveFrame) => void) {
  liveSubs.add(f)
  lastLive.forEach((l, from) => f(from, l))
  return () => void liveSubs.delete(f)
}
export const onAct = (f: (a: unknown[]) => void) => (actSubs.add(f), () => void actSubs.delete(f))
/** Server time, from the local clock corrected by the database's offset. */
export const serverNow = () => Date.now() + offset

// ---- for src/firebase.ts only ----
export const store = {
  session: () => session,
  status: () => status,
  setStatus(p: Partial<ClassStatus>) { status = { ...status, ...p }; emit() },
  resetStatus(p: Partial<ClassStatus> = {}) { status = { ...IDLE, ...p }; emit() },
  setAuth(p: Partial<AuthState>) { auth = { ...auth, ...p }; emit() },
  setClasses(c: ClassInfo[] | null) { classes = c; emit() },
  /** `signedIn`: an account (not an anonymous student) is signed in in this browser. */
  setPlan(p: PlanId | null, signedIn: boolean) {
    plan = p
    try {
      p ? localStorage.setItem(PLAN_KEY, p) : localStorage.removeItem(PLAN_KEY)
      signedIn ? localStorage.setItem(ACCOUNT_KEY, '1') : localStorage.removeItem(ACCOUNT_KEY)
    } catch { /* private mode */ }
    emit()
  },
  setOffset(ms: number) { offset = ms },
  onSession: (f: () => void) => (sessionSubs.add(f), () => void sessionSubs.delete(f)),
  live(from: string, l: LiveFrame) { if (l) lastLive.set(from, l); else lastLive.delete(from); liveSubs.forEach(f => f(from, l)) },
  acts: (a: unknown[]) => actSubs.forEach(f => f(a)),
}

export function setSession(s: Session | null) {
  session = s
  try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY) } catch { /* private mode: keep in memory */ }
  status = IDLE
  emit()
  sessionSubs.forEach(f => f())
}
// Another tab joined, left or switched class.
addEventListener('storage', e => { if (e.key === KEY) { session = stored(); status = IDLE; emit(); sessionSubs.forEach(f => f()); if (session) start().catch(() => {}) } })

/**
 * Failures the pages translate: 'not-found' | 'closed' | 'invalid' | 'network' | 'rate' | 'teacher' | 'popup' | 'link'
 * | 'unverified' | 'config' | 'auth' | 'recent' (account deletion wants a fresh sign-in) | 'size' | 'full' (saved sets).
 */
export class ClassError extends Error {}

type Net = typeof import('./firebase.ts')
let net: Promise<Net> | null = null
/** Load the Firebase part. Safe to call often. */
export function start(): Promise<Net> {
  if (!CONFIGURED) return Promise.reject(new ClassError('config'))
  return (net ??= import('./firebase.ts').catch(() => {
    net = null
    if (!auth.ready) { auth = { ...auth, failed: true }; emit() }
    throw new ClassError('network')
  }))
}
// Background calls never load Firebase by themselves: a solo learner's lesson page calls publish() and must not
// download the SDK or contact Google. They run when Firebase is loaded already, or this page has a reason to load it.
const later = (f: (m: Net) => void) => { if (net || (CONFIGURED && wanted())) start().then(f, () => {}) }

// An e-mail sign-in link opens the site root with ?mode=signIn&oobCode=…: show the teacher page while it completes.
const q = new URLSearchParams(location.search)
const emailLink = q.get('mode') === 'signIn' && q.has('oobCode')
if (emailLink) history.replaceState(null, '', location.search + '#/teach')
const wanted = () => !!session || emailLink || hasAccount() || /^#\/(teach|join|class|account)(\/|$)/.test(location.hash)
if (CONFIGURED && wanted()) start().catch(() => {})
addEventListener('hashchange', () => { if (CONFIGURED && wanted()) start().catch(() => {}) })

// ---- actions where a person waits for the answer: they reject with a ClassError ----
export const createClass = async (name: string, teacher: string) => (await start()).createClass(name, teacher)
export const joinClass = async (code: string, name: string, avatar: string) => (await start()).joinClass(code, name, avatar)
/** Student: leave the class. Teacher: delete the class and every student's data in it. */
export const leaveClass = async () => (await start()).leaveClass()
export const lockClass = async (on: boolean) => (await start()).lockClass(on)
export const removeStudent = async (id: string) => (await start()).removeStudent(id)
export const signInWithGoogle = async () => (await start()).signInWithGoogle()
export const sendSignInLink = async (email: string) => (await start()).sendSignInLink(email)
export const finishSignInLink = async (email: string) => (await start()).finishSignInLink(email)
export const signOutTeacher = async () => (await start()).signOutTeacher()
/** Teacher: delete every class they own, then the account. */
export const deleteAccount = async () => (await start()).deleteAccount()
/** Teacher: the sets saved in the account. They reject with a ClassError: 'auth' | 'network' | 'size' | 'full' | 'invalid'. */
export const listSets = async () => (await start()).listSets()
export const saveSet = async (id: string | null, name: string, json: string) => (await start()).saveSet(id, name, json)
export const deleteSet = async (id: string) => (await start()).deleteSet(id)
/** Address of Stripe's payment page for a plan. Rejects with a ClassError: 'auth' | 'network' | 'exists' | 'config'. */
export const checkout = async (p: PlanId, terms: string) => (await start()).checkout(p, terms)
/** What the cancellation page sends, and what the server confirms. */
export interface CancelForm { name: string; email: string; contract: 'monthly' | 'annual' | 'teacher' | 'any'; kind: 'ordinary' | 'extraordinary'; reason: string }
/** The same for every request: the server never says whether the address has a subscription. */
export interface CancelReceipt { id: string; at: string }
/** Cancellation without signing in. Rejects with a ClassError: 'invalid' | 'network' | 'config'. */
export const requestCancel = async (d: CancelForm) => (await start()).requestCancel(d)
/** Address of Stripe's customer portal: invoices, card, cancel. */
export const billingPortal = async () => (await start()).billingPortal()
/** Teacher: make one of their classes the active one. */
export const openClass = (c: ClassInfo) => setSession({ role: 'teacher', uid: auth.user?.uid ?? '', classId: c.id, code: c.code, className: c.name, teacher: c.teacher, name: c.teacher })
/**
 * Drop the active class from this browser only: a teacher goes back to the class list; a lost class is forgotten, and a
 * student's anonymous identity goes with it.
 */
export function forgetClass() {
  const student = session?.role === 'student'
  setSession(null)
  if (student) later(m => m.dropAnonymous())
}

// ---- background: never throw, fail quietly ----
export const watch = (id: string | null, control = false) => later(m => m.watch(id, control))
export const present = (on: boolean) => later(m => m.present(on))
/** Publish this simulator to whoever watches. Skipped in a hidden tab: a forgotten second tab must not show up. */
export const publish = (l: Omit<Live, 'from'> | null) => later(m => m.publish(l))
export const sendActions = (id: string, a: Action[]) => later(m => m.sendActions(id, a))
export const reportProgress = (lesson: string | null, step: number) => { if (session?.role === 'student') later(m => m.reportProgress(lesson, step)) }

/** Where to go after the sign-in: set by the page that sent the person here, read once in main.tsx. */
export const AFTER_SIGN_IN = 'clipdrill:after-signin'
