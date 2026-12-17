// Classroom: a teacher signs in, creates or opens a class, then follows every student from one dashboard.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import './classroom.css'
import {
  CONFIGURED, ClassError, createClass, deleteAccount, finishSignInLink, forgetClass, leaveClass, lockClass, openClass, removeStudent, sendSignInLink,
  serverNow, signInWithGoogle, signOutTeacher, useAccount, useClass, useClasses, usePlan, useSession, type Account, type Session, type Student, STUDIO } from '../classroom.ts'
import { LESSONS, lessonById } from '../lessons.ts'
import { useProgress } from '../progress.ts'
import { fill } from '../i18n/index.ts'
import { Crew } from '../crew.tsx'
import { useT } from '../i18n/useT.ts'
import { ask } from '../ui.tsx'

const HELP_AFTER = 3 * 60_000

export type Tr = (s: string) => string
/** An error message as a function of the translator, so it follows a language switch. */
export type ErrText = (t: Tr) => string

/** Plain words for a failed class request. `invalid`: what to say when the database refuses the input. */
export function classErrorText(e: unknown, t: Tr, invalid: string) {
  const r = e instanceof ClassError ? e.message : 'network'
  return r === 'not-found' ? t('No class has this code. Check the code with your teacher.')
    : r === 'closed' ? t('You cannot join this class now. It is closed to new students, or your teacher removed you from it. Ask your teacher.')
    : r === 'rate' ? t('Too many attempts. Wait a minute and try again.')
    : r === 'teacher' ? t('You are signed in as a teacher in this browser. To join a class as a student, sign out first or use another browser.')
    : r === 'popup' ? t('Your browser blocked the sign-in window. Allow pop-ups for this site, or use the e-mail link.')
    : r === 'link' ? t('This sign-in link has expired or was already used. Ask for a new one.')
    : r === 'unverified' ? t('Your e-mail address is not verified. Sign in with an e-mail link.')
    : r === 'config' ? t('The classroom is not set up on this site yet.')
    : r === 'auth' ? t('Sign-in did not work. Try again.')
    : r === 'recent' ? t('Your classes are deleted. To delete your account too, sign out, sign in again and click “Delete my account” once more.')
    : r === 'invalid' ? invalid
    : t('No connection to the class server. Check your internet connection and try again.')
}
const errOf = (x: unknown, invalid: (t: Tr) => string): ErrText => (t: Tr) => classErrorText(x, t, invalid(t))

export function Teach() {
  const session = useSession(), { lost } = useClass(), acct = useAccount()
  if (!CONFIGURED) return <NotConfigured />
  if (acct.failed && !acct.ready) return <LoadFailed />
  if (session && lost) return <Lost session={session} />
  if (session?.role === 'teacher') return <Dashboard session={session} />
  if (session) return <StudentHere session={session} />
  if (acct.user && !acct.user.anonymous) return <Classes user={acct.user} />
  return <Pitch><SignIn /></Pitch>
}

export function NotConfigured() {
  const t = useT()
  return (
    <div className="page-pad cls-page cls-narrow">
      <span className="tag">{t('CLASS')}</span>
      <p className="cls-lede">{t('The classroom is not set up on this site yet.')}</p>
    </div>
  )
}

/** The Firebase part did not load: say so instead of "Connecting…" for ever. A reload fetches it again. */
export function LoadFailed() {
  const t = useT()
  return (
    <div className="page-pad cls-page cls-narrow">
      <span className="tag">{t('CLASS')}</span>
      <p className="cls-lede" role="alert">{t('The classroom could not be loaded. Check your internet connection and try again.')}</p>
      <div className="cls-actions"><button className="btn btn-ink" onClick={() => location.reload()}>{t('Try again')}</button></div>
    </div>
  )
}

/** The class, or this member, no longer exists: say so, and let the person drop it from this browser. */
export function Lost({ session }: { session: Session }) {
  const t = useT()
  return (
    <div className="page-pad cls-page cls-narrow">
      <span className="tag">{t('CLASS')}</span>
      <h1 className="cls-title">{session.className}</h1>
      <p className="cls-lede">{session.role === 'teacher'
        ? t('The class server does not know this class any more. It was deleted, or it had no activity for a long time.')
        : t('You are no longer in this class. Your teacher removed you, or the class was deleted. Your progress in this browser stays.')}</p>
      <div className="cls-actions"><button className="btn btn-ink" onClick={forgetClass}>{t('Remove this class from this browser')}</button></div>
    </div>
  )
}

/** What is stored, for the teacher. The student version is on the join page. */
function Privacy() {
  const t = useT()
  return (
    <div className="cls-small cls-privacy">
      <p><b>{t('Privacy')}</b> · {t('Teachers sign in with Google or with an e-mail link. Google Firebase Authentication stores your e-mail address.')}</p>
      <p>{t('Students need no e-mail and no password. When a student joins, a random anonymous identifier is created in their browser. For each student, the class stores the display name, the join time, lessons done and XP (also from before joining), the current lesson and step, the time on that step, the time of the last activity and whether the student is online.')}</p>
      <p>{t('Watching a simulator is live and is not recorded. When a student leaves, their data in the class and their identifier are deleted. When you remove a student, their data in the class is deleted and the class keeps their identifier on a block list. A class with no activity for 180 days is deleted with all its data.')}</p>
    </div>
  )
}

/** Signed out: what the classroom does, and the sign-in card. */
function Pitch({ children }: { children: ReactNode }) {
  const t = useT()
  const pitch = [
    [t('Class code'), t('You get an eight-character code. Students type it on the site and they are in.')],
    [t('Live roster'), t('See the lesson, step and XP of every student while they work. Students who are stuck show first.')],
    [t('Over the shoulder'), t('Open the simulator of any student and see their screen and pointer as they work.')],
    [t('Take control'), t('Click and type in the simulator of a student to show them the move.')],
    [t('Present'), t('Play your own simulator to the whole class. Students follow it on their screens.')],
    [t('No e-mail for students'), t('Students need no e-mail and no password. They join with the code and a first name or nickname.')],
  ]
  return (
    <div className="page-pad cls-page">
      <header className="section-head">
        <span className="tag">{t('FOR TEACHERS')}</span>
        <h1>{t('Teach Live to a whole class.')}</h1>
        <p>{t('Create a class, give your students the code and follow each of them in the same simulator.')}</p>
      </header>
      <div className="cls-split">
        <table className="manual-table">
          <tbody>{pitch.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody>
        </table>
        {children}
      </div>
      <Privacy />
    </div>
  )
}

/** `title` and `why` (already translated) replace the teacher wording when another page asks for the sign-in. */
export function SignIn({ title, why }: { title?: string; why?: string } = {}) {
  const t = useT(), acct = useAccount()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ErrText | null>(null)
  const linkErr = acct.link && acct.link !== 'busy' && acct.link !== 'ask' ? acct.link : null
  const run = async (f: () => Promise<void>, invalid: (t: Tr) => string) => {
    setBusy(true); setErr(null)
    try { await f() } catch (x) { setErr(() => errOf(x, invalid)) }
    setBusy(false)
  }
  const send = (e: FormEvent) => { e.preventDefault(); run(async () => { await sendSignInLink(email); setSent(email.trim()) }, t => t('Check your e-mail address.')) }
  const finish = (e: FormEvent) => { e.preventDefault(); run(() => finishSignInLink(email), t => t('Check your e-mail address.')) }
  const error = (err || linkErr) && <p className="cls-err" role="alert">{err ? err(t) : classErrorText(new ClassError(linkErr!), t, t('Check your e-mail address.'))}</p>

  if (acct.link === 'busy' || (!acct.ready && !acct.link)) {
    return <div className="cls-card cls-form"><h2>{t('Sign in')}</h2><p className="cls-small" role="status">{acct.link === 'busy' ? t('Signing you in…') : t('Connecting…')}</p></div>
  }
  if (acct.link === 'ask') return (
    <form className="cls-card cls-form" onSubmit={finish}>
      <h2>{t('Confirm your e-mail')}</h2>
      <p className="cls-small">{t('Type the e-mail address that you asked the sign-in link for.')}</p>
      <label className="cls-field">{t('Your e-mail')}
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" autoFocus />
      </label>
      {error}
      <button className="btn btn-signal" aria-busy={busy} disabled={busy || !email.trim()}>{t('Sign in')}</button>
    </form>
  )
  if (sent) return (
    <div className="cls-card cls-form" role="status">
      <h2>{t('Check your inbox')}</h2>
      <p>{fill(t('We sent a sign-in link to {email}. Open it in this browser to continue.'), { email: sent })}</p>
      <p className="cls-small">{t('No e-mail after a few minutes? Look in your spam folder.')}</p>
      <button className="link-btn" onClick={() => { setSent(''); setErr(null) }}>{t('Use another e-mail address')}</button>
    </div>
  )
  return (
    <div className="cls-card cls-form">
      <h2>{title ?? t('Sign in to teach')}</h2>
      <p className="cls-small">{why ?? t('Your classes stay with your account, so you find them again on any computer.')}</p>
      <button className="btn btn-ink cls-google" aria-busy={busy} disabled={busy} onClick={() => run(signInWithGoogle, t => t('Sign-in did not work. Try again.'))}>{t('Sign in with Google')}</button>
      <div className="cls-or" aria-hidden><span>{t('or')}</span></div>
      <form className="cls-form" onSubmit={send}>
        <label className="cls-field">{t('Your e-mail')}
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" placeholder={t('name@school.org')} />
          <small>{t('We e-mail you a link that signs you in. No password.')}</small>
        </label>
        <button className="btn btn-signal" aria-busy={busy} disabled={busy || !email.trim()}>{t('E-mail me a sign-in link')}</button>
      </form>
      {error}
      {!title && <p className="cls-small">{t('Are you a student?')} <a href="#/join">{t('Join a class')}</a></p>}
    </div>
  )
}

/** Who is signed in, with the way out. */
function AccountLine({ email, children }: { email: string | null; children?: ReactNode }) {
  const t = useT()
  return (
    <p className="cls-account">
      <span>{t('Signed in as')} <b>{email ?? '?'}</b></span>
      {children}
      <button className="link-btn" onClick={() => signOutTeacher().catch(() => {})}>{t('Sign out')}</button>
    </p>
  )
}

/** Signed in, no class open: the teacher's classes and a form for a new one. */
function Classes({ user }: { user: Account }) {
  const t = useT(), { lang } = useProgress(), plan = usePlan()
  const classes = useClasses()
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' })
  return (
    <div className="page-pad cls-page">
      <header className="section-head">
        <span className="tag">{t('FOR TEACHERS')}</span>
        <h1>{t('Your classes.')}</h1>
        <AccountLine email={user.email} />
      </header>
      <div className="cls-split">
        <section className="cls-list" aria-label={t('Your classes.')}>
          {classes === null ? <p className="cls-small" role="status">{t('Loading your classes…')}</p>
            : classes.length === 0 ? <p className="cls-lede">{t('No classes yet. Create your first class.')}</p>
            : (
              <table className="manual-table">
                <tbody>{classes.map(c => (
                  <tr key={c.id}>
                    <th><span className="cls-list-code">{c.code.slice(0, 4)} {c.code.slice(4)}</span></th>
                    <td><b className="cls-list-name">{c.name}</b><span className="cls-small">{c.created ? fill(t('Created {date}'), { date: date.format(c.created) }) : ''}</span></td>
                    <td className="cls-list-open"><button className="btn btn-ink" onClick={() => openClass(c)}>{t('Open')}</button></td>
                  </tr>
                ))}</tbody>
              </table>
            )}
        </section>
        {plan === 'teacher' ? <CreateClass name={user.name ?? ''} /> : <TeachPaywall />}
      </div>
      <Privacy />
      <DeleteAccount />
    </div>
  )
}

function DeleteAccount() {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ErrText | null>(null)
  const del = async () => {
    if (!(await ask(t('Delete your account? This deletes all your classes, the data of every student in them and your sign-in account. This cannot be undone.'), t('Delete my account')))) return
    setBusy(true); setErr(null)
    try { await deleteAccount() } catch (x) { setErr(() => errOf(x, t => t('Your account could not be deleted. Try again.'))); setBusy(false) }
  }
  return (
    <section className="cls-danger">
      <div>
        <h2>{t('Delete my account')}</h2>
        <p>{t('This deletes all your classes, the data of every student in them and your sign-in account.')}</p>
        {err && <p className="cls-err" role="alert">{err(t)}</p>}
      </div>
      <button className="btn btn-danger" aria-busy={busy} disabled={busy} onClick={del}>{t('Delete my account')}</button>
    </section>
  )
}

/** Teaching needs the teacher plan (owner's decision, 2026-12-17; before: any paid plan). The database rules refuse the same things. */
function TeachPaywall() {
  const t = useT()
  return (
    <section className="cls-card cls-form" data-t="teach-paywall">
      <h2>{t('Teaching needs the teacher plan.')}</h2>
      <p className="cls-small">{t('For €19.99 a month you create classes, watch a student’s simulator and present your own, and every student gets every lesson. Students join free. Classes you made before stay, and you can delete them at any time.')}</p>
      <a className="btn btn-signal" href="#/pricing">{t('See the plans')}</a>
    </section>
  )
}

function CreateClass({ name: suggested }: { name: string }) {
  const t = useT()
  const [name, setName] = useState('')
  const [teacher, setTeacher] = useState(suggested)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ErrText | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    try { await createClass(name, teacher) } catch (x) { setErr(() => errOf(x, t => t('Check the class name and your name.'))); setBusy(false) }
  }
  return (
    <form className="cls-card cls-form" onSubmit={submit}>
      <h2>{t('Create a class')}</h2>
      <label className="cls-field">{t('Class name')}
        <input value={name} onChange={e => setName(e.target.value)} maxLength={60} required placeholder={t('Music production, group B')} />
      </label>
      <label className="cls-field">{t('Your name, as students see it')}
        <input value={teacher} onChange={e => setTeacher(e.target.value)} maxLength={40} required placeholder={t('Ms Rivera')} />
      </label>
      {err && <p className="cls-err" role="alert">{err(t)}</p>}
      <button className="btn btn-signal" aria-busy={busy} disabled={busy || !name.trim() || !teacher.trim()}>{t(busy ? 'Creating…' : 'Create class')}</button>
    </form>
  )
}

function StudentHere({ session }: { session: Session }) {
  const t = useT()
  return (
    <div className="page-pad cls-page cls-narrow">
      <span className="tag">{t('CLASS')}</span>
      <h1 className="cls-title">{session.className}</h1>
      <p className="cls-lede">{fill(t('This browser is in this class as the student {name}. To create your own class, leave this one first.'), { name: session.name })}</p>
      <div className="cls-actions">
        <a className="btn btn-signal" href="#/learn">{t('Open the course')} →</a>
        <LeaveButton session={session} />
      </div>
    </div>
  )
}

/** Student only: confirm, then delete this browser's record in the class. */
export function LeaveButton({ session }: { session: Session }) {
  const t = useT()
  const [err, setErr] = useState<ErrText | null>(null)
  const leave = async () => {
    if (!(await ask(fill(t('Leave {name}? Your teacher no longer sees your progress. Your progress in this browser stays.'), { name: session.className }), t('Leave class')))) return
    leaveClass().catch(x => setErr(() => errOf(x, t => t('You could not leave the class. Try again.'))))
  }
  return (
    <>
      <button className="btn btn-ghost" onClick={leave}>{t('Leave class')}</button>
      {err && <p className="cls-err" role="alert">{err(t)}</p>}
    </>
  )
}

// ---- teacher dashboard ----

/** The class by XP, for a teacher to show on the projector. Only the teacher sees it: students never read each other's data. */
function Leaderboard({ rows }: { rows: Row[] }) {
  const t = useT()
  const top = [...rows].filter(r => r.xp > 0).sort((a, b) => b.xp - a.xp || b.done - a.done || a.name.localeCompare(b.name)).slice(0, 10)
  return (
    <section className="cls-card cls-board" aria-labelledby="board-h">
      <header><h2 id="board-h">{t('Leaderboard')}</h2><p className="cls-small">{t('The ten students with the most XP. Only you see this list. Show it on the projector at the end of a lesson.')}</p></header>
      <ol>
        {top.map((r, i) => (
          <li key={r.id} className={i < 3 ? `podium p${i + 1}` : ''}>
            <span className="board-rank">{i + 1}</span>
            <Crew id={r.avatar} mood={i === 0 ? 'happy' : 'idle'} size={i < 3 ? 44 : 32} />
            <span className="board-name">{r.name || '?'}</span>
            <span className="board-xp">{r.xp} XP</span>
            <span className="board-done">{fill(t('{n} lessons'), { n: r.done })}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

interface Row { id: string; name: string; avatar: string; online: boolean; done: number; xp: number; lesson?: ReturnType<typeof lessonById>; /** Works in the Studio, the free simulator. */ studio: boolean; step: number; since: number; lastSeen: number; help: boolean }

/** A roster entry (already checked in src/firebase.ts), with what the dashboard shows. */
function toRow(s: Student, now: number): Row {
  const lesson = s.lesson ? lessonById(s.lesson) : undefined
  const help = s.online && !!lesson && s.step < lesson.steps.length && s.stepSince > 0 && now - s.stepSince > HELP_AFTER
  return { ...s, done: LESSONS.filter(l => s.done.includes(l.id)).length, lesson, studio: s.lesson === STUDIO, since: s.stepSince, help }
}

const minutes = (ms: number) => Math.max(0, Math.floor(ms / 60_000))

function Dashboard({ session }: { session: Session }) {
  const t = useT()
  const { lang } = useProgress()
  const cls = useClass(), acct = useAccount()
  const [now, setNow] = useState(serverNow)
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState<ErrText | null>(null)
  // Timers and the "needs help" flag move without server events.
  useEffect(() => { const i = setInterval(() => setNow(serverNow()), 15_000); return () => clearInterval(i) }, [])
  useEffect(() => { if (!copied) return; const i = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(i) }, [copied])

  const rows = cls.roster.map(s => toRow(s, now))
    .sort((a, b) => +b.help - +a.help || +b.online - +a.online || a.name.localeCompare(b.name))
  const link = `${location.origin}${location.pathname}#/join/${session.code}`
  const copy = () => (navigator.clipboard?.writeText(link) ?? Promise.reject()).then(() => setCopied(true), () => prompt(t('Copy this join link:'), link))
  const ago = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' })
  const avg = rows.length ? rows.reduce((n, r) => n + r.done, 0) / rows.length : 0
  const helpN = rows.filter(r => r.help).length

  const plan = usePlan()
  const remove = async (r: Row) => {
    if (!(await ask(fill(t('Remove {name} from the class? Their progress in this class is deleted. They can join again from another browser. To keep them out, close the class to new students first.'), { name: r.name }), t('Remove student')))) return
    setErr(null)
    removeStudent(r.id).catch(x => setErr(() => errOf(x, t => t('This student could not be removed.'))))
  }
  const del = async () => {
    if (!(await ask(fill(t('Delete {name}? This deletes the class and the data of every student in it. This cannot be undone.'), { name: session.className }), t('Delete class')))) return
    setErr(null)
    leaveClass().catch(x => setErr(() => errOf(x, t => t('The class could not be deleted.'))))
  }

  const seen = (ms: number) => {
    const m = minutes(ms)
    return m < 60 ? ago.format(-m, 'minute') : m < 1440 ? ago.format(-Math.floor(m / 60), 'hour') : ago.format(-Math.floor(m / 1440), 'day')
  }
  const where = (r: Row) => {
    if (!r.online) return r.lastSeen > 0 ? fill(t('Offline, seen {time}'), { time: seen(now - r.lastSeen) }) : t('Offline')
    if (r.studio) return <><b>{t('Studio')}</b><span>{t('Works on an own set')}</span></>
    if (!r.lesson) return t('Not in a lesson')
    return <><b>{t(r.lesson.title)}</b><span>{r.step >= r.lesson.steps.length ? t('Lesson finished') : fill(t('Step {n} of {m}'), { n: r.step + 1, m: r.lesson.steps.length })}</span></>
  }
  const onStep = (r: Row) => {
    if (!r.online || !r.lesson || r.step >= r.lesson.steps.length || r.since <= 0) return '–'
    const m = minutes(now - r.since)
    return m < 1 ? t('< 1 min') : fill(t('{n} min'), { n: m })
  }

  const lock = () => { setErr(null); lockClass(!cls.locked).catch(x => setErr(() => errOf(x, t => t('The class could not be opened or closed. Try again.')))) }

  return (
    <div className="page-pad cls-page">
      <AccountLine email={acct.user?.email ?? null}>
        <button className="link-btn" onClick={forgetClass}>{t('All your classes')}</button>
      </AccountLine>
      <header className="cls-head">
        <div className="cls-head-main">
          <span className="tag">{t('YOUR CLASS')}</span>
          <h1 className="cls-title">{session.className}</h1>
          <p className="cls-conn">
            <span className={`cls-led ${cls.connected ? 'on' : ''}`} aria-hidden />
            {t(cls.connected ? 'Connected' : 'Connecting…')}
            <span className="cls-sep">·</span>
            {fill(t('Teacher: {name}'), { name: session.teacher })}
            <span className="cls-sep">·</span>
            {t(cls.locked ? 'Closed to new students' : 'Open to new students')}
            <button className="link-btn" onClick={lock}>{t(cls.locked ? 'Open the class' : 'Close the class')}</button>
          </p>
        </div>
        <div className="cls-codebox">
          <span className="cls-label">{t('JOIN CODE')}</span>
          <b className="cls-code" aria-label={session.code.split('').join(' ')}>{session.code.slice(0, 4)}<span className="cls-code-gap" />{session.code.slice(4)}</b>
          <div className="cls-codebox-actions">
            <button className="btn cls-copy" onClick={copy} aria-live="polite">{t(copied ? 'Copied' : 'Copy join link')}</button>
            {plan === 'teacher' ? <a className="btn btn-signal" href="#/teach/present">{t('Present my simulator')} →</a> : <a className="btn btn-signal" href="#/pricing">{t('See the plans')}</a>}
          </div>
        </div>
      </header>

      <div className="cls-stats">
        <div className="stat"><b>{rows.length}</b><span>{t('Students')}</span></div>
        <div className="stat"><b>{rows.filter(r => r.online).length}</b><span>{t('Online now')}</span></div>
        <div className="stat"><b>{avg.toFixed(1)}<small>/{LESSONS.length}</small></b><span>{t('Average lessons done')}</span></div>
        <div className={`stat ${helpN ? 'warn' : ''}`}><b>{helpN}</b><span>{t('Need help')}</span></div>
      </div>

      {err && <p className="cls-err" role="alert">{err(t)}</p>}
      {plan !== 'teacher' && <TeachPaywall />}

      {rows.length === 0 ? (
        <section className="cls-card cls-empty">
          <h2>{t('No students yet.')}</h2>
          <ol>
            <li>{fill(t('Students open {site} on a laptop or desktop.'), { site: location.host })}</li>
            <li>{t('They click “Join a class” at the bottom of the page.')}</li>
            <li>{t('They type this code and a first name or nickname:')} <b className="cls-code-inline">{session.code.slice(0, 4)} {session.code.slice(4)}</b></li>
          </ol>
          <p className="cls-small">{t('Or send them the join link. Students appear here as soon as they join.')}</p>
        </section>
      ) : (
        <div className="cls-table-wrap">
          <table className="cls-table">
            <thead>
              <tr><th>{t('Student')}</th><th>{t('Lessons')}</th><th>XP</th><th>{t('Now')}</th><th>{t('Time on step')}</th><th><span className="cls-sr">{t('Actions')}</span></th></tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const canWatch = r.online && (!!r.lesson || r.studio)
                return (
                  <tr key={r.id} className={r.help ? 'help' : r.online ? '' : 'off'}>
                    <td>
                      <div className="cls-who">
                        <span className={`cls-led ${r.online ? 'on' : ''}`} title={t(r.online ? 'Online' : 'Offline')} />
                        <Crew id={r.avatar} size={28} />
                        <span className="cls-name">{r.name || '?'}</span>
                        {r.help && <span className="cls-flag">{t('NEEDS HELP')}</span>}
                      </div>
                    </td>
                    <td>
                      <span className="cls-progress" aria-label={fill(t('{n} of {m} lessons done'), { n: r.done, m: LESSONS.length })}>
                        <span className="cls-bar" aria-hidden>{LESSONS.map((l, i) => <i key={l.id} className={i < r.done ? 'on' : ''} />)}</span>
                        <span className="cls-num">{r.done}/{LESSONS.length}</span>
                      </span>
                    </td>
                    <td className="cls-num">{r.xp}</td>
                    <td className="cls-now">{where(r)}</td>
                    <td className="cls-num">{onStep(r)}</td>
                    <td className="cls-row-actions">
                      {canWatch && plan === 'teacher'
                        ? <a className="btn btn-ink" href={`#/teach/watch/${encodeURIComponent(r.id)}`}>{t('Watch')}</a>
                        : <span className="btn btn-ink" aria-disabled="true" title={t('Students can be watched while they are online and in a lesson.')}>{t('Watch')}</span>}
                      <button className="link-btn" onClick={() => remove(r)}>{t('Remove')}</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {rows.some(r => r.xp > 0) && <Leaderboard rows={rows} />}

      <Privacy />

      <section className="cls-danger">
        <div>
          <h2>{t('Delete class')}</h2>
          <p>{t('This deletes the class and all student data on the server. Students keep the progress in their own browsers.')}</p>
        </div>
        <button className="btn btn-danger" onClick={del}>{t('Delete class')}</button>
      </section>
    </div>
  )
}
