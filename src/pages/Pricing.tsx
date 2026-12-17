import { useEffect, useRef, useState } from 'react'
import { AFTER_SIGN_IN, ClassError, checkout, useAccount, usePlan, type PlanId } from '../classroom.ts'
import { LESSONS, MODULES } from '../lessons.ts'
import { fill } from '../i18n/index.ts'
import { TERMS_VERSION } from '../legal-routes.ts'
import { useT } from '../i18n/useT.ts'
import { track } from '../analytics.ts'
import { useInView } from '../motion.ts'

const DRILLS = LESSONS.reduce((n, l) => n + l.steps.length, 0)
const FREE = MODULES.filter(m => m.free).flatMap(m => m.lessons)

// The prices shown here must be the prices of the Stripe price ids in functions/.env.<project> (docs/stripe-setup.md).
// On sale since 2026-12-17: one payment for learners, a monthly plan for teachers (functions/src/plan.ts).
const PLANS: { id: 'lifetime' | 'teacher'; name: string; price: string; per: string; note: string; tag?: string; color: string; included: string[] }[] = [
  { id: 'lifetime', name: 'Lifetime', price: '€29.95', per: 'once', note: 'Pay once. Every lesson, forever.', tag: 'For learners', color: 'var(--signal)',
    included: ['All {n} lessons and {d} drills', 'The full set check in the Studio', 'Every new module we ship', 'Certificate of completion', 'Replay any lesson, any time'] },
  { id: 'teacher', name: 'Teacher', price: '€19.99', per: '/ month', note: 'Cancel any time.', color: 'var(--cobalt)',
    included: ['Every lesson for you', 'Every lesson for all your classes', 'Students join free with a class code', 'Watch and present simulators live', 'Class progress and leaderboard'] },
]
/**
 * What a person can still buy. A buyer never sees a plan they have: a learner with Lifetime sees only the teacher
 * plan, and a teacher sees nothing (a teacher already has every lesson). functions/src/billing.ts refuses the rest.
 */
const forSale = (plan: PlanId | null) => PLANS.filter(p => !plan || (plan === 'lifetime' && p.id === 'teacher'))

/** Payments are switched on by the build (VITE_BILLING=1) once Stripe is set up: until then nobody can start a purchase that cannot finish. */
const SELLING = import.meta.env.VITE_BILLING === '1' || import.meta.env.DEV

export function PricingCards() {
  const plan = usePlan(), acct = useAccount()
  const plans = forSale(plan)
  // Scrolled to, the cartridges slot in; on screen on arrival, they come with the page (src/styles.css, "Motion").
  const [slot, seated] = useInView<HTMLDivElement>()
  const cards = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!cards.current || !SELLING || !plans.length || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        track('Pricing seen')
        observer.disconnect()
      }
    })
    observer.observe(cards.current)
    return () => observer.disconnect()
  }, [plan])
  const t = useT()
  const [busy, setBusy] = useState<PlanId | null>(null)
  const [err, setErr] = useState('')
  // Consent before the payment page: terms, and the start of access within the withdrawal period (§ 356 BGB).
  const [agreed, setAgreed] = useState(false)
  // Stripe hosts the payment page. A plan belongs to an account, so the buyer signs in first and comes back here.
  const buy = async (id: PlanId) => {
    if (!acct.user || acct.user.anonymous) {
      try { localStorage.setItem(AFTER_SIGN_IN, '#/pricing') } catch { /* private mode */ }
      location.hash = '#/account'
      return
    }
    if (!agreed) { setErr(t('Tick the box above the plans first.')); return }
    setBusy(id); setErr('')
    track('Checkout started')
    try { location.assign(await checkout(id, TERMS_VERSION)) } catch (e) {
      const why = e instanceof ClassError ? e.message : ''
      setErr(why === 'exists' ? t('You have a plan already. Open your account to change it.') : why === 'network' ? t('No connection to the server. Try again.') : t('The payment page could not be opened. Try again in a moment.'))
      setBusy(null)
    }
  }
  if (!plans.length) return null
  return (
    <>
      {SELLING && (
        <label className="consent">
          <input type="checkbox" checked={agreed} onChange={e => { setAgreed(e.target.checked); setErr('') }} />
          <span>
            {t('I accept the')} <a href="#/terms">{t('terms')}</a>. {t('I ask that my access starts at once. I know that with Lifetime my right of withdrawal ends when access starts, and that if I withdraw from a subscription I pay for the time I used.')}
          </span>
        </label>
      )}
      <div ref={el => { cards.current = el; slot.current = el }} className={`carts ${seated === 'later' ? 'seated' : seated ? '' : 'unseated'}`}>
        {plans.map(p => (
          <article key={p.id} className={`cart ${p.tag ? 'hot' : ''}`} style={{ '--cc': p.color } as React.CSSProperties}>
            <div className="cart-label">
              <span>{t(p.name)}</span>
              {p.tag && <em>{t(p.tag)}</em>}
            </div>
            <div className="cart-price"><b>{p.price}</b><span>{t(p.per)}</span></div>
            <p className="cart-note">{t(p.note)}</p>
            <ul>{p.included.map(i => <li key={i}>{fill(t(i), { n: LESSONS.length, d: DRILLS })}</li>)}</ul>
            <button className={`btn cart-cta ${p.tag ? 'btn-signal' : 'btn-ink'}`} disabled={busy !== null || !SELLING} onClick={() => buy(p.id)}>{!SELLING ? t('Available soon') : busy === p.id ? t('Opening the payment page…') : t('Upgrade')}</button>
          </article>
        ))}
      </div>
      <div className="assure">
        <span><b>{t('Try first')}</b> {t('Modules 01 and 02 are free, no sign-up.')}</span>
        <span><b>{t('Cancel')}</b> {t('from your account in two clicks.')}</span>
      </div>
      {err && <p className="cls-err" role="alert">{err}</p>}
      <p className="cart-legal">{t('Prices include VAT. Payment is handled by Stripe. The teacher plan renews every month until you cancel.')} <a href="#/terms">{t('Terms and withdrawal')}</a> · <a href="#/cancel">{t('Cancel contracts here')}</a></p>
    </>
  )
}

export function PricingPage() {
  const t = useT(), plan = usePlan()
  // A teacher has everything: no prices, only where to go next.
  if (plan && !forSale(plan).length) return (
    <div className="page-pad pricing-page">
      <header className="section-head">
        <span className="tag">PRO</span>
        <h1>{t('You have every lesson.')}</h1>
        <p>{t('Your plan is active on every computer you sign in on.')}</p>
      </header>
      <div className="account-actions">
        <a className="btn btn-signal" href="#/learn">{t('Course map')} →</a>
        <a className="btn btn-ghost" href="#/account">{t('Your account')}</a>
      </div>
    </div>
  )
  // A learner with Lifetime: only the teacher plan, for someone who wants to teach.
  if (plan) return (
    <div className="page-pad pricing-page">
      <header className="section-head">
        <span className="tag">{t('FOR TEACHERS')}</span>
        <h1>{t('Teach with Clipdrill.')}</h1>
        <p>{t('Your Lifetime access stays. The teacher plan adds classes, and every student gets every lesson.')}</p>
      </header>
      <PricingCards />
    </div>
  )
  return (
    <div className="page-pad pricing-page">
      <header className="section-head">
        <span className="tag">{t("PRICING")}</span>
        <h1>{t('Start free. Upgrade when you are hooked.')}</h1>
        <p>{fill(t('Modules 01 and 02 are free with no sign-up: {n} lessons, {d} drills. Pro unlocks the rest.'), { n: FREE.length, d: FREE.reduce((n, l) => n + l.steps.length, 0) })}</p>
      </header>
      <PricingCards />
      <div className="cls-strip">
        <span className="tag">{t('FOR TEACHERS')}</span>
        <div>
          <h2>{t('For teachers')}</h2>
          <p>{t('With the teacher plan you create classes, and every student gets every lesson. Students join free with a class code, without an account.')}</p>
        </div>
        <a className="btn btn-ink" href="#/teach">{t('Create a class')} →</a>
      </div>
      <Faq />
    </div>
  )
}

const FAQ = [
  ['Do I need Ableton Live installed?', 'No. Every lesson runs in a browser simulator that behaves like Live: same views, same shortcuts, same workflow. When you open the real thing, your hands already know where to go.'],
  ['Which version of Live does this teach?', 'The core workflow shared by Live 11 and Live 12: Session View, clips, MIDI editing, mixer and audio effects. Intro, Standard and Suite all have these.'],
  ['Is the free tier a trial?', 'No. Modules 01 and 02 stay free forever. Your progress saves in this browser.'],
  ['How does the set check work?', 'It reads your set the way a teacher would: arrangement, notes, devices and faders. It names problems such as a song that never leaves the loop or a bass that fights the kick, and links the lesson with the fix. It does not listen to the audio, and it cannot judge your taste.'],
  ['Does it work on a phone?', 'The course pages do. The simulator needs a keyboard, so lessons work best on a laptop or desktop.'],
  ['Can I get a refund?', 'Try the free modules first: they show exactly how the course works. You have the legal right of withdrawal. With Lifetime it ends when you start using Pro, because you agree to that at checkout. If you withdraw from a subscription within 14 days, we refund the payment minus the days you used.'],
]

export function Faq() {
  const t = useT()
  return (
    <section className="faq">
      <h2>{t("Questions")}</h2>
      {FAQ.map(([q, a]) => (
        <details key={q}>
          <summary>{t(q)}</summary>
          <p>{t(a)}</p>
        </details>
      ))}
    </section>
  )
}
