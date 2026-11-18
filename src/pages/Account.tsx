// The buyer's account: sign in, see the plan, open Stripe's customer portal (invoices, card, cancel).
import { useState } from 'react'
import { ClassError, billingPortal, signOutTeacher, useAccount, usePlan } from '../classroom.ts'
import { useT } from '../i18n/useT.ts'
import { SignIn } from './Teach.tsx'

/** Where to go after the sign-in: set by the page that sent the person here, read once in main.tsx. */
export const AFTER_SIGN_IN = 'clipdrill:after-signin'
/** Plan names, as on the pricing page (translated there). */
const NAME = { monthly: 'Monthly', annual: 'Annual', lifetime: 'Lifetime' } as const

export function Account() {
  const t = useT(), acct = useAccount(), plan = usePlan()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const signedIn = !!acct.user && !acct.user.anonymous
  const portal = async () => {
    setBusy(true); setErr('')
    try { location.assign(await billingPortal()) } catch (e) {
      const offline = e instanceof ClassError && e.message === 'network'
      setErr(offline ? t('No connection to the server. Try again.') : t('That did not work. Try again.'))
      setBusy(false)
    }
  }
  if (!signedIn) return (
    <div className="page-pad account">
      <header className="section-head">
        <span className="tag">{t('ACCOUNT')}</span>
        <h1>{t('Sign in to your account.')}</h1>
        <p>{t('Your plan belongs to your account, so every lesson is unlocked on any computer you sign in on.')}</p>
      </header>
      <SignIn title={t('Sign in')} why={t('Use the e-mail address you want your receipts sent to.')} />
    </div>
  )
  return (
    <div className="page-pad account">
      <header className="section-head">
        <span className="tag">{t('ACCOUNT')}</span>
        <h1>{plan ? t('You are Pro.') : t('You are on the free plan.')}</h1>
        <p>{t('Signed in as')} <b>{acct.user!.email}</b></p>
      </header>
      <div className="account-card">
        <p><b>{t('Plan')}:</b> {plan ? t(NAME[plan]) : t('Free')}</p>
        {plan && plan !== 'lifetime' && <p>{t('Your subscription renews by itself until you cancel it. You cancel in two clicks, with effect at the end of the paid period.')}</p>}
        <div className="account-actions">
          {plan
            ? <button className="btn btn-ink" aria-busy={busy} disabled={busy} onClick={portal}>{plan === 'lifetime' ? t('Invoices and receipts') : t('Manage or cancel subscription')}</button>
            : <a className="btn btn-signal" href="#/pricing">{t('See the plans')} →</a>}
          <button className="btn btn-ghost" onClick={() => signOutTeacher().catch(() => {})}>{t('Sign out')}</button>
        </div>
        {err && <p className="cls-err" role="alert">{err}</p>}
        <p className="cls-small">{t('To delete your account and its data, open the Teach page: the button is at the end of your class list.')}</p>
      </div>
    </div>
  )
}
