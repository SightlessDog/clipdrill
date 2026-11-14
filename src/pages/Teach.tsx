// Classroom: create a class, then follow every student from one dashboard.
import { useEffect, useState, type FormEvent } from 'react'
import './classroom.css'
import { ClassError, createClass, forgetClass, leaveClass, lockClass, removeStudent, useClass, useSession, type Session, type Student } from '../classroom.ts'
import { LESSONS, lessonById } from '../lessons.ts'
import { useProgress } from '../progress.ts'
import { fill } from '../i18n/index.ts'
import { useT } from '../i18n/useT.ts'

const HELP_AFTER = 3 * 60_000

export type Tr = (s: string) => string
/** An error message as a function of the translator, so it follows a language switch. */
export type ErrText = (t: Tr) => string

/** Plain words for a failed class request. `invalid`: what to say when the server rejects the input. */
export function classErrorText(e: unknown, t: Tr, invalid: string) {
  const r = e instanceof ClassError ? e.message : 'network'
  return r === 'not-found' ? t('No class has this code. Check the code with your teacher.')
    : r === 'full' ? t('This class is full. Ask your teacher.')
    : r === 'locked' ? t('This class is closed to new students. Ask your teacher to open it.')
    : r === 'rate' ? t('Too many attempts. Wait a minute and try again.')
    : r === 'invalid' ? invalid
    : t('No connection to the class server. Check your internet connection and try again.')
}

export function Teach() {
  const session = useSession(), { lost } = useClass()
  if (session && lost) return <Lost session={session} />
  if (session?.role === 'teacher') return <Dashboard session={session} />
  if (session) return <StudentHere session={session} />
  return <CreateClass />
}

/** The server answered "unknown" for this class or member: say so, and let the person drop it from this browser. */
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

function CreateClass() {
  const t = useT()
  const [name, setName] = useState('')
  const [teacher, setTeacher] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ErrText | null>(null)
  const pitch = [
    [t('Class code'), t('You get a six-character code. Students type it on the site and they are in.')],
    [t('Live roster'), t('See the lesson, step and XP of every student while they work. Students who are stuck show first.')],
    [t('Over the shoulder'), t('Open the simulator of any student and see their screen and pointer as they work.')],
    [t('Take control'), t('Click and type in the simulator of a student to show them the move.')],
    [t('Present'), t('Play your own simulator to the whole class. Students follow it on their screens.')],
    [t('No accounts'), t('Students need no account and no email. The class keeps only a display name and lesson progress.')],
  ]
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    try { await createClass(name.trim(), teacher.trim()) } catch (x) { setErr(() => (t: Tr) => classErrorText(x, t, t('Check the class name and your name.'))); setBusy(false) }
  }
  return (
    <div className="page-pad cls-page">
      <header className="section-head">
        <span className="tag">{t('FOR TEACHERS')}</span>
        <h1>{t('Teach Live to a whole class.')}</h1>
        <p>{t('Create a class, give your students the code and follow each of them in the same simulator.')}</p>
      </header>
      <div className="cls-split">
        <table className="manual-table">
          <tbody>{pitch.map(([k, v]) => <tr key={k}><th>{t(k)}</th><td>{t(v)}</td></tr>)}</tbody>
        </table>
        <form className="cls-card cls-form" onSubmit={submit}>
          <h2>{t('Create a class')}</h2>
          <label className="cls-field">{t('Class name')}
            <input value={name} onChange={e => setName(e.target.value)} maxLength={60} required placeholder={t('Music production, group B')} />
          </label>
          <label className="cls-field">{t('Your name, as students see it')}
            <input value={teacher} onChange={e => setTeacher(e.target.value)} maxLength={40} required placeholder={t('Ms Rivera')} />
          </label>
          {err && <p className="cls-err" role="alert">{err(t)}</p>}
          <button className="btn btn-signal" disabled={busy || !name.trim() || !teacher.trim()}>{t(busy ? 'Creating…' : 'Create class')}</button>
          <p className="cls-small">{t('Are you a student?')} <a href="#/join">{t('Join a class')}</a></p>
        </form>
      </div>
    </div>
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
  const leave = () => {
    if (!confirm(fill(t('Leave {name}? Your teacher no longer sees your progress. Your progress in this browser stays.'), { name: session.className }))) return
    leaveClass().catch(x => setErr(() => (t: Tr) => classErrorText(x, t, t('You could not leave the class. Try again.'))))
  }
  return (
    <>
      <button className="btn btn-ghost" onClick={leave}>{t('Leave class')}</button>
      {err && <p className="cls-err" role="alert">{err(t)}</p>}
    </>
  )
}

// ---- teacher dashboard ----

interface Row { id: string; name: string; online: boolean; done: number; xp: number; lesson?: ReturnType<typeof lessonById>; step: number; since: number; lastSeen: number; help: boolean }
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)

/** Roster entries come from other people's browsers: keep only what can be shown, in range. */
function toRow(s: Student, now: number): Row | null {
  if (!s || typeof s.id !== 'string' || !s.id) return null
  const done = Array.isArray(s.done) ? LESSONS.filter(l => s.done.includes(l.id)).length : 0
  const lesson = typeof s.lesson === 'string' ? lessonById(s.lesson) : undefined
  const step = Math.max(0, Math.floor(num(s.step)))
  const since = num(s.stepSince)
  const online = s.online === true
  const help = online && !!lesson && step < lesson.steps.length && since > 0 && now - since > HELP_AFTER
  return { id: s.id, name: typeof s.name === 'string' ? s.name : '', online, done, xp: Math.max(0, Math.round(num(s.xp))), lesson, step, since, lastSeen: num(s.lastSeen), help }
}

const minutes = (ms: number) => Math.max(0, Math.floor(ms / 60_000))

function Dashboard({ session }: { session: Session }) {
  const t = useT()
  const { lang } = useProgress()
  const cls = useClass()
  const [now, setNow] = useState(Date.now)
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState<ErrText | null>(null)
  // Timers and the "needs help" flag move without server events.
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(i) }, [])
  useEffect(() => { if (!copied) return; const i = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(i) }, [copied])

  const rows = (Array.isArray(cls.roster) ? cls.roster : []).map(s => toRow(s, now)).filter(r => r !== null)
    .sort((a, b) => +b.help - +a.help || +b.online - +a.online || a.name.localeCompare(b.name))
  const link = `${location.origin}${location.pathname}#/join/${session.code}`
  const copy = () => (navigator.clipboard?.writeText(link) ?? Promise.reject()).then(() => setCopied(true), () => prompt(t('Copy this join link:'), link))
  const ago = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' })
  const avg = rows.length ? rows.reduce((n, r) => n + r.done, 0) / rows.length : 0
  const helpN = rows.filter(r => r.help).length

  const remove = (r: Row) => {
    if (!confirm(fill(t('Remove {name} from the class? Their progress in this class is deleted.'), { name: r.name }))) return
    setErr(null)
    removeStudent(r.id).catch(x => setErr(() => (t: Tr) => classErrorText(x, t, t('This student could not be removed.'))))
  }
  const del = () => {
    if (!confirm(fill(t('Delete {name}? This deletes the class and the data of every student in it. This cannot be undone.'), { name: session.className }))) return
    setErr(null)
    leaveClass().catch(x => setErr(() => (t: Tr) => classErrorText(x, t, t('The class could not be deleted.'))))
  }

  const seen = (ms: number) => {
    const m = minutes(ms)
    return m < 60 ? ago.format(-m, 'minute') : m < 1440 ? ago.format(-Math.floor(m / 60), 'hour') : ago.format(-Math.floor(m / 1440), 'day')
  }
  const where = (r: Row) => {
    if (!r.online) return r.lastSeen > 0 ? fill(t('Offline, seen {time}'), { time: seen(now - r.lastSeen) }) : t('Offline')
    if (!r.lesson) return t('Not in a lesson')
    return <><b>{t(r.lesson.title)}</b><span>{r.step >= r.lesson.steps.length ? t('Lesson finished') : fill(t('Step {n} of {m}'), { n: r.step + 1, m: r.lesson.steps.length })}</span></>
  }
  const onStep = (r: Row) => {
    if (!r.online || !r.lesson || r.step >= r.lesson.steps.length || r.since <= 0) return '–'
    const m = minutes(now - r.since)
    return m < 1 ? t('< 1 min') : fill(t('{n} min'), { n: m })
  }

  return (
    <div className="page-pad cls-page">
      <header className="cls-head">
        <div className="cls-head-main">
          <span className="tag">{t('YOUR CLASS')}</span>
          <h1 className="cls-title">{session.className}</h1>
          <p className="cls-conn">
            <span className={`cls-led ${cls.connected ? 'on' : ''}`} aria-hidden />
            {t(cls.connected ? 'Connected' : 'Connecting…')}
            <span className="cls-sep">·</span>
            {fill(t('Teacher: {name}'), { name: session.teacher || session.name })}
            <span className="cls-sep">·</span>
            {t(cls.locked ? 'Closed to new students' : 'Open to new students')}
            <button className="link-btn" onClick={() => lockClass(!cls.locked).catch(() => {})}>{t(cls.locked ? 'Open the class' : 'Close the class')}</button>
          </p>
        </div>
        <div className="cls-codebox">
          <span className="cls-label">{t('JOIN CODE')}</span>
          <b className="cls-code" aria-label={session.code.split('').join(' ')}>{session.code}</b>
          <div className="cls-codebox-actions">
            <button className="btn cls-copy" onClick={copy} aria-live="polite">{t(copied ? 'Copied' : 'Copy join link')}</button>
            <a className="btn btn-signal" href="#/teach/present">{t('Present my simulator')} →</a>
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

      {rows.length === 0 ? (
        <section className="cls-card cls-empty">
          <h2>{t('No students yet.')}</h2>
          <ol>
            <li>{fill(t('Students open {site} on a laptop or desktop.'), { site: location.host })}</li>
            <li>{t('They click “Join a class” at the bottom of the page.')}</li>
            <li>{t('They type this code and a first name or nickname:')} <b className="cls-code-inline">{session.code}</b></li>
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
                const canWatch = r.online && !!r.lesson
                return (
                  <tr key={r.id} className={r.help ? 'help' : r.online ? '' : 'off'}>
                    <td>
                      <div className="cls-who">
                        <span className={`cls-led ${r.online ? 'on' : ''}`} title={t(r.online ? 'Online' : 'Offline')} />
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
                      {canWatch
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

      <p className="cls-small cls-privacy">{t('Privacy: for each student the class stores a display name, lesson progress and the time of the last activity. No email, no account. A watched simulator is shown live and is not recorded. A class with no activity for 180 days is deleted.')}</p>

      <section className="cls-danger">
        <div>
          <h2>{t('Delete class')}</h2>
          <p>{t('This deletes the class and all student data on the server. Students keep the progress in their own browsers.')}</p>
        </div>
        <button className="btn cls-btn-danger" onClick={del}>{t('Delete class')}</button>
      </section>
    </div>
  )
}
