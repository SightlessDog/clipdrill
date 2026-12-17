// Imprint, privacy policy, terms (texts in src/legal.ts) and the cancellation page required by § 312k BGB.
import { useState } from 'react'
import { ClassError, billingPortal, requestCancel, useAccount, usePlan, type CancelForm, type CancelReceipt } from '../classroom.ts'
import { LEGAL_DRAFT, legalDoc, type DocId } from '../legal.ts'
import { useProgress } from '../progress.ts'
import { useT } from '../i18n/useT.ts'

export function LegalPage({ id }: { id: DocId }) {
  const { lang } = useProgress()
  const doc = legalDoc(id, lang)
  return (
    <article className="page-pad legal">
      <header className="section-head"><h1>{doc.title}</h1></header>
      {LEGAL_DRAFT && <p className="legal-draft" role="note">DRAFT: owner details missing.</p>}
      {doc.blocks.map((b, i) =>
        typeof b === 'string' ? <p key={i}>{b}</p>
        : 'h' in b ? <h2 key={i}>{b.h}</h2>
        : 'list' in b ? <ul key={i}>{b.list.map((x, j) => <li key={j}>{x}</li>)}</ul>
        : <div key={i} className="legal-box">{b.box.map((x, j) => <p key={j}>{x}</p>)}</div>)}
    </article>
  )
}

/** "Cancel contracts here": reachable without signing in, two steps, confirmation on screen. */
export function CancelPage() {
  const t = useT(), acct = useAccount(), plan = usePlan()
  const signedIn = !!acct.user && !acct.user.anonymous
  const [f, setF] = useState<CancelForm>({ name: '', email: signedIn ? acct.user!.email ?? '' : '', contract: 'any', kind: 'ordinary', reason: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<CancelReceipt | null>(null)
  const set = (k: keyof CancelForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('')
    try { setDone(await requestCancel(f)) } catch (x) {
      const why = x instanceof ClassError ? x.message : ''
      setErr(why === 'invalid' ? t('Check your name and e-mail address.') : why === 'network' ? t('No connection to the server. Try again.') : t('That did not work. Try again, or write to hello@clipdrill.app.'))
    }
    setBusy(false)
  }
  if (done) return (
    <div className="page-pad account">
      <header className="section-head">
        <span className="tag">{t('CANCELLATION')}</span>
        <h1>{t('We received your cancellation.')}</h1>
      </header>
      <div className="account-card">
        <p><b>{t('Received')}:</b> {new Date(done.at).toLocaleString()}</p>
        <p><b>{t('Reference')}:</b> {done.id}</p>
        <p><b>{t('Name')}:</b> {f.name} · <b>{t('E-mail')}:</b> {f.email}</p>
        <p><b>{t('Type')}:</b> {f.kind === 'ordinary' ? t('Ordinary cancellation') : t('Extraordinary cancellation')}</p>
        <p>{t('A subscription under this e-mail address ends at the end of its current term, and you keep access until then. If we find none, or your request needs a person, we answer by e-mail.')}</p>
        <p className="cls-small">{t('We also sent this confirmation to your e-mail address. Save or print this page as well.')}</p>
        <div className="account-actions"><button className="btn btn-ghost" onClick={() => print()}>{t('Print')}</button></div>
      </div>
    </div>
  )
  return (
    <div className="page-pad account">
      <header className="section-head">
        <span className="tag">{t('CANCELLATION')}</span>
        <h1>{t('Cancel contracts here')}</h1>
        <p>{t('No sign-in needed. Use the e-mail address of your Clipdrill account.')}</p>
      </header>
      {signedIn && plan && plan !== 'lifetime' && (
        <p className="account-card">{t('Signed in? You can also cancel in the customer portal:')} <button className="link-btn" onClick={() => billingPortal().then(u => location.assign(u), () => setErr(t('That did not work. Try again.')))}>{t('Manage or cancel subscription')}</button></p>
      )}
      <form className="account-card cancel-form" onSubmit={send}>
        <label className="cls-field">{t('Your name')}<input value={f.name} onChange={set('name')} required maxLength={120} autoComplete="name" /></label>
        <label className="cls-field">{t('E-mail address of your account')}<input type="email" value={f.email} onChange={set('email')} required maxLength={200} autoComplete="email" /></label>
        <label className="cls-field">{t('Contract')}
          <select value={f.contract} onChange={set('contract')}>
            <option value="any">{t('All my subscriptions')}</option>
            <option value="monthly">{t('Monthly')}</option>
            <option value="annual">{t('Annual')}</option>
          </select>
        </label>
        <fieldset className="cancel-kind">
          <label><input type="radio" name="kind" checked={f.kind === 'ordinary'} onChange={() => setF({ ...f, kind: 'ordinary' })} /> {t('Ordinary cancellation, at the earliest possible date')}</label>
          <label><input type="radio" name="kind" checked={f.kind === 'extraordinary'} onChange={() => setF({ ...f, kind: 'extraordinary' })} /> {t('Extraordinary cancellation for good cause')}</label>
        </fieldset>
        {f.kind === 'extraordinary' && <label className="cls-field">{t('Reason')}<textarea value={f.reason} onChange={set('reason')} maxLength={2000} rows={3} required /></label>}
        <button className="btn btn-signal" aria-busy={busy} disabled={busy}>{busy ? t('Sending…') : t('Cancel now')}</button>
        {err && <p className="cls-err" role="alert">{err}</p>}
      </form>
    </div>
  )
}
