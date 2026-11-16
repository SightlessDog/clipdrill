import { LESSONS } from '../lessons.ts'
import { update, useProgress } from '../progress.ts'
import { fill } from '../i18n/index.ts'
import { useT } from '../i18n/useT.ts'

// The name must not contain a third-party trademark (Ableton's brand guidelines forbid it in product names).
const CERT = 'Clipdrill Music Production Fundamentals'

export function Certificate() {
  const p = useProgress()
  const t = useT()
  const left = LESSONS.length - p.done.length
  if (left > 0) return (
    <div className="page-pad cert-locked">
      <span className="tag">{t("CERTIFICATE")}</span>
      <h1>{left === 1 ? t('1 lesson to go.') : fill(t('{n} lessons to go.'), { n: left })}</h1>
      <p>{t("Finish every lesson to unlock a certificate you can add to LinkedIn.")}</p>
      <a className="btn btn-signal" href="#/learn">{t('Back to the course')} →</a>
    </div>
  )
  const date = new Date()
  const body = fill(t('completed all {n} lessons of {cert}: transport, clips, beat programming, MIDI editing, mixing, effects, music basics and ear training.'), { n: LESSONS.length }).split('{cert}')
  const linkedIn = `https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(CERT)}&organizationName=Clipdrill&issueYear=${date.getFullYear()}&issueMonth=${date.getMonth() + 1}`
  return (
    <div className="page-pad cert-page">
      <label className="cert-name-input">{t('Name on certificate')}
        <input value={p.name} placeholder={t('Your name')} onChange={e => update(x => ({ ...x, name: e.target.value }))} />
      </label>
      <div className="cert">
        <div className="cert-pads" aria-hidden>{LESSONS.map(l => <i key={l.id} />)}</div>
        <span className="tag">{t("CERTIFICATE OF COMPLETION")}</span>
        <h1>{p.name || t('Your name')}</h1>
        <p>{body[0]}<b>{CERT}</b>{body[1]}</p>
        <div className="cert-foot"><span>{date.toLocaleDateString(p.lang, { dateStyle: 'long' })}</span><span>{p.xp} XP</span><span>clipdrill</span></div>
      </div>
      <div className="cert-actions">
        <a className="btn btn-signal" href={linkedIn} target="_blank" rel="noreferrer">{t('Add to LinkedIn')}</a>
        <button className="btn btn-ghost" onClick={() => print()}>{t('Print / save PDF')}</button>
      </div>
    </div>
  )
}
