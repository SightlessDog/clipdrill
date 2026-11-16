import { useState } from 'react'
import { update, useProgress, type Plan } from '../progress.ts'
import { LESSONS, MODULES } from '../lessons.ts'
import { fill } from '../i18n/index.ts'
import { useT } from '../i18n/useT.ts'

const DRILLS = LESSONS.reduce((n, l) => n + l.steps.length, 0)
const FREE = MODULES.filter(m => m.free).flatMap(m => m.lessons)

const PLANS: { id: Plan; name: string; price: string; per: string; note: string; tag?: string; color: string }[] = [
  { id: 'monthly', name: 'Monthly', price: '$19.99', per: '/ month', note: 'Cancel any time.', color: 'var(--cobalt)' },
  { id: 'annual', name: 'Annual', price: '$59.99', per: '/ year', note: 'Just $4.99 a month, billed yearly.', tag: 'Most popular · save 75%', color: 'var(--signal)' },
  { id: 'lifetime', name: 'Lifetime', price: '$199', per: 'once', note: 'Pay once. Every future lesson included.', color: 'var(--ink)' },
]

const INCLUDED = ['All {n} lessons and {d} drills', 'Every new module we ship', 'Shareable certificate for LinkedIn', 'Replay any lesson, any time']

export function PricingCards() {
  const { plan } = useProgress()
  const t = useT()
  const [checkout, setCheckout] = useState<Plan | null>(null)
  return (
    <>
      <div className="carts">
        {PLANS.map(p => (
          <article key={p.id} className={`cart ${p.tag ? 'hot' : ''}`} style={{ '--cc': p.color } as React.CSSProperties}>
            <div className="cart-label">
              <span>{t(p.name)}</span>
              {p.tag && <em>{t(p.tag)}</em>}
            </div>
            <div className="cart-price"><b>{p.price}</b><span>{t(p.per)}</span></div>
            <p className="cart-note">{t(p.note)}</p>
            <ul>{INCLUDED.map(i => <li key={i}>{fill(t(i), { n: LESSONS.length, d: DRILLS })}</li>)}</ul>
            {plan === p.id
              ? <span className="btn btn-ghost cart-cta" aria-disabled>{t('Your plan')}</span>
              : <button className={`btn cart-cta ${p.tag ? 'btn-signal' : 'btn-ink'}`} onClick={() => setCheckout(p.id)}>{t('Upgrade')}</button>}
          </article>
        ))}
      </div>
      <div className="assure">
        <span><b>{t('100% refund')}</b> {t('if you are unhappy for any reason.')}</span>
        <span><b>{t('Cancel')}</b> {t('from your profile in two clicks.')}</span>
        <span><b>{t('Teachers:')}</b> {t('free access for your students.')} <a href="mailto:hello@example.com">{t('Email us')}</a>.</span>
      </div>
      {checkout && <Checkout plan={checkout} onClose={() => setCheckout(null)} />}
    </>
  )
}

// ponytail: simulated checkout. Replace with Stripe Checkout + a webhook that sets the plan server-side.
function Checkout({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const p = PLANS.find(x => x.id === plan)!
  const [done, setDone] = useState(false)
  const t = useT()
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal aria-label="Checkout" onClick={e => e.stopPropagation()}>
        {done ? (
          <>
            <h3>{t("You are Pro now.")}</h3>
            <p>{t("Every lesson is unlocked.")}</p>
            <a className="btn btn-signal" href="#/learn" onClick={onClose}>{t('Open the course')} →</a>
          </>
        ) : (
          <>
            <span className="tag">{t("DEMO CHECKOUT")}</span>
            <h3>{t(p.name)} · {p.price} {t(p.per)}</h3>
            <p>{t("Payments are not connected in this build. In production this button opens Stripe Checkout. Click below to simulate a successful payment.")}</p>
            <div className="modal-actions">
              <button className="btn btn-signal" autoFocus onClick={() => { update(x => ({ ...x, plan })); setDone(true) }}>{t('Simulate payment')}</button>
              <button className="btn btn-ghost" onClick={onClose}>{t('Close')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function PricingPage() {
  const t = useT()
  return (
    <div className="page-pad pricing-page">
      <header className="section-head">
        <span className="tag">{t("PRICING")}</span>
        <h1>{t('Start free. Upgrade when you are hooked.')}</h1>
        <p>{fill(t('Modules 01 and 02 are free with no sign-up: {n} lessons, {d} drills. Pro unlocks the rest.'), { n: FREE.length, d: FREE.reduce((n, l) => n + l.steps.length, 0) })}</p>
      </header>
      <PricingCards />
      <div className="cls-strip">
        <span className="tag">{t('CLASSROOM BETA')}</span>
        <div>
          <h2>{t('For teachers')}</h2>
          <p>{t('Classroom mode is free to try during the beta, and class members get every lesson. Per-seat pricing for classes comes later.')}</p>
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
  ['Does it work on a phone?', 'The course pages do. The simulator needs a keyboard, so lessons work best on a laptop or desktop.'],
  ['Can I get a refund?', 'Yes. If you are unhappy for any reason, email us and we refund 100%.'],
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
