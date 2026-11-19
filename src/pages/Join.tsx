// Students join a class with the teacher's code. No account, no email: an anonymous identity in this browser.
import { useEffect, useState, type FormEvent } from 'react'
import './classroom.css'
import { CONFIGURED, joinClass, signOutTeacher, useAccount, useClass, useSession } from '../classroom.ts'
import { fill } from '../i18n/index.ts'
import { useT } from '../i18n/useT.ts'
import { CrewPicker } from '../crew.tsx'
import { isCrew } from '../game.ts'
import { update, useProgress } from '../progress.ts'
import { LeaveButton, LoadFailed, Lost, NotConfigured, classErrorText, type ErrText, type Tr } from './Teach.tsx'

/** The code as typed or pasted: capitals and digits, eight at most. Shown as ABCD EFGH, stored without the space. */
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
const shown = (c: string) => (c.length > 4 ? `${c.slice(0, 4)} ${c.slice(4)}` : c)

export function Join({ code: given }: { code: string }) {
  const t = useT()
  const session = useSession(), { lost } = useClass(), acct = useAccount()
  const [code, setCode] = useState(() => norm(given))
  const [name, setName] = useState('')
  const { avatar } = useProgress()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ErrText | null>(null)
  useEffect(() => { if (given) setCode(norm(given)) }, [given]) // a join link opened while this page is up

  if (!CONFIGURED) return <NotConfigured />
  if (acct.failed && !acct.ready) return <LoadFailed />
  if (session && lost) return <Lost session={session} />
  const teacher = session?.role === 'teacher' || (!session && !!acct.user && !acct.user.anonymous)
  if (session || teacher) return (
    <div className="page-pad cls-page cls-narrow">
      <span className="tag">{t('CLASS')}</span>
      {session && <h1 className="cls-title">{session.className}</h1>}
      <p className="cls-lede">{teacher
        ? t('You are signed in as a teacher in this browser. To join a class as a student, sign out first or use another browser.')
        : fill(t('You are in this class as {name}.'), { name: session!.name })}</p>
      <div className="cls-actions">
        {teacher
          ? <><a className="btn btn-signal" href="#/teach">{t('Open your classes')} →</a><button className="btn btn-ghost" onClick={() => signOutTeacher().catch(() => {})}>{t('Sign out')}</button></>
          : <><a className="btn btn-signal" href="#/learn">{t('Open the course')} →</a><LeaveButton session={session!} /></>}
      </div>
    </div>
  )

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr(null)
    try {
      await joinClass(code, name, isCrew(avatar) ? avatar : 'kick')
      location.hash = '#/learn'
    } catch (x) { setErr(() => (t: Tr) => classErrorText(x, t, t('Check the code and your name.'))); setBusy(false) }
  }
  return (
    <div className="page-pad cls-page cls-narrow">
      <span className="tag">{t('JOIN A CLASS')}</span>
      <h1 className="cls-title">{t('Join your class.')}</h1>
      <p className="cls-lede">{t('Type the code your teacher gives you. You need no e-mail and no password.')}</p>
      <form className="cls-card cls-form" onSubmit={submit}>
        <label className="cls-field">{t('Class code')}
          <input className="cls-code-input" value={shown(code)} onChange={e => setCode(norm(e.target.value))} required maxLength={9}
            autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD EFGH" autoFocus={!given} aria-describedby="code-help" />
          <small id="code-help">{t('Eight letters and digits. Spaces do not matter.')}</small>
        </label>
        <label className="cls-field">{t('Your name')}
          <input value={name} onChange={e => setName(e.target.value)} maxLength={40} required autoComplete="given-name" autoFocus={!!given} />
          <small>{t('Use your first name or a nickname, not your full name. Your teacher sees it in the class list.')}</small>
        </label>
        <div className="cls-field">{t('Your studio buddy')}
          <CrewPicker value={avatar} onPick={id => update(x => ({ ...x, avatar: id }))} label={t('Your studio buddy')} />
        </div>
        <div className="cls-small cls-join-privacy">
          <p><b>{t('What your teacher sees')}</b></p>
          <p>{t('The name you type, the studio buddy you pick, when you joined, your finished lessons and XP (also from before you joined), your lesson and step now, how long you are on that step, when you were last active and if you are online.')}</p>
          <p>{t('Your teacher can watch your simulator while you are in a lesson, and can take control of it to help you. You see a notice when that happens. Nothing is recorded.')}</p>
          <p>{t('This site makes a random code in this browser, so that the class knows it is you. The code does not say who you are.')}</p>
          <p>{t('When you leave the class, your data in the class and the random code are deleted. If your teacher removes you, your data is deleted too, and the class keeps the random code on a block list. A class with no activity for 180 days is deleted.')}</p>
        </div>
        {err && <p className="cls-err" role="alert">{err(t)}</p>}
        <button className="btn btn-signal" aria-busy={busy} disabled={busy || code.length !== 8 || !name.trim()}>{busy ? t('Joining…') : t('Join class')}</button>
        <p className="cls-small">{t('Are you a teacher?')} <a href="#/teach">{t('Create a class')}</a></p>
      </form>
    </div>
  )
}
