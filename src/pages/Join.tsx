// Students join a class with the teacher's code. No account, no email.
import { useEffect, useState, type FormEvent } from 'react'
import './classroom.css'
import { joinClass, useClass, useSession } from '../classroom.ts'
import { fill } from '../i18n/index.ts'
import { useT } from '../i18n/useT.ts'
import { LeaveButton, Lost, classErrorText, type ErrText, type Tr } from './Teach.tsx'

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)

export function Join({ code: given }: { code: string }) {
  const t = useT()
  const session = useSession(), { lost } = useClass()
  const [code, setCode] = useState(() => norm(given))
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ErrText | null>(null)
  useEffect(() => { if (given) setCode(norm(given)) }, [given]) // a join link opened while this page is up

  if (session && lost) return <Lost session={session} />
  if (session) return (
    <div className="page-pad cls-page cls-narrow">
      <span className="tag">{t('CLASS')}</span>
      <h1 className="cls-title">{session.className}</h1>
      <p className="cls-lede">{session.role === 'teacher'
        ? t('You teach this class in this browser. To join another class as a student, use another browser or delete this class first.')
        : fill(t('You are in this class as {name}.'), { name: session.name })}</p>
      <div className="cls-actions">
        {session.role === 'teacher'
          ? <a className="btn btn-signal" href="#/teach">{t('Open the class dashboard')} →</a>
          : <><a className="btn btn-signal" href="#/learn">{t('Open the course')} →</a><LeaveButton session={session} /></>}
      </div>
    </div>
  )

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    try {
      await joinClass(code, name.trim())
      location.hash = '#/learn'
    } catch (x) { setErr(() => (t: Tr) => classErrorText(x, t, t('Check the code and your name.'))); setBusy(false) }
  }
  return (
    <div className="page-pad cls-page cls-narrow">
      <span className="tag">{t('JOIN A CLASS')}</span>
      <h1 className="cls-title">{t('Join your class.')}</h1>
      <p className="cls-lede">{t('Type the code your teacher gives you. You need no account and no email.')}</p>
      <form className="cls-card cls-form" onSubmit={submit}>
        <label className="cls-field">{t('Class code')}
          <input className="cls-code-input" value={code} onChange={e => setCode(norm(e.target.value))} required minLength={6} maxLength={6}
            autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC123" autoFocus={!given} />
        </label>
        <label className="cls-field">{t('Your name')}
          <input value={name} onChange={e => setName(e.target.value)} maxLength={40} required autoComplete="given-name" autoFocus={!!given} />
          <small>{t('Use your first name or a nickname, not your full name. Your teacher sees it in the class list.')}</small>
        </label>
        <p className="cls-small">{t('In a class, your teacher sees your lesson progress, can look at your simulator while you are in a lesson, and can take control of it to help you. A notice shows when that happens.')}</p>
        {err && <p className="cls-err" role="alert">{err(t)}</p>}
        <button className="btn btn-signal" disabled={busy || code.length !== 6 || !name.trim()}>{t(busy ? 'Joining…' : 'Join class')}</button>
        <p className="cls-small">{t('Are you a teacher?')} <a href="#/teach">{t('Create a class')}</a></p>
      </form>
    </div>
  )
}
