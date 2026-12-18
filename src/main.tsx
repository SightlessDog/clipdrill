import { lazy, Suspense, Component, StrictMode, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import * as Sentry from '@sentry/react'
import { flushSync } from 'react-dom'
// Fonts are served from our own origin: no request to Google Fonts (GDPR).
import '@fontsource-variable/bricolage-grotesque/opsz.css'
import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/jetbrains-mono'
import './styles.css'
import './pages/classroom.css'
import { track } from './analytics.ts'
import { Landing } from './pages/Landing.tsx'
import { Learn } from './pages/Learn.tsx'
import { XP_LAND_MS } from './pages/XpBurst.tsx'
import { PricingPage } from './pages/Pricing.tsx'
import { Crew } from './crew.tsx'
import { atRisk, dayKey, streakNow } from './game.ts'
import { isDocId } from './legal-routes.ts'
import { level, useProgress } from './progress.ts'
import { LESSONS } from './lessons.ts'
import { LANGS } from './i18n/index.ts'
import { useT } from './i18n/useT.ts'
import { update } from './progress.ts'
import { AFTER_SIGN_IN, EMULATOR, useAccount, useClass, usePlan, useSession } from './classroom.ts'
import { UiHost } from './ui.tsx'

const Account = lazy(() => import('./pages/Account.tsx').then(m => ({ default: m.Account })))
const Teach = lazy(() => import('./pages/Teach.tsx').then(m => ({ default: m.Teach })))
const LessonPage = lazy(() => import('./pages/LessonPage.tsx').then(m => ({ default: m.LessonPage })))
const Present = lazy(() => import('./pages/Live.tsx').then(m => ({ default: m.Present })))
const Watch = lazy(() => import('./pages/Live.tsx').then(m => ({ default: m.Watch })))
const Studio = lazy(() => import('./pages/Studio.tsx').then(m => ({ default: m.Studio })))
const Beat = lazy(() => import('./pages/Beat.tsx').then(m => ({ default: m.Beat })))
const Daily = lazy(() => import('./pages/Daily.tsx').then(m => ({ default: m.Daily })))
const Demo = lazy(() => import('./pages/Demo.tsx').then(m => ({ default: m.Demo })))
const Join = lazy(() => import('./pages/Join.tsx').then(m => ({ default: m.Join })))
const CancelPage = lazy(() => import('./pages/Legal.tsx').then(m => ({ default: m.CancelPage })))
const LegalPage = lazy(() => import('./pages/Legal.tsx').then(m => ({ default: m.LegalPage })))
const Certificate = lazy(() => import('./pages/Certificate.tsx').then(m => ({ default: m.Certificate })))

// A route change cross-fades the page (View Transitions, src/styles.css "Motion"). Browsers without them, and people
// who ask for less motion, get the plain switch.
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const useHash = () =>
  useSyncExternalStore(f => {
    const go = () => {
      // The landing page and lessons are heavy to render: there the fade would start late, so they switch at once.
      const to = location.hash.slice(1) || '/'
      if (!('startViewTransition' in document) || calm.matches || to === '/' || to.startsWith('/lesson/')) return f()
      document.startViewTransition(() => flushSync(f))
    }
    addEventListener('hashchange', go)
    return () => removeEventListener('hashchange', go)
  }, () => location.hash.slice(1) || '/')

/** Flags for the language switch, drawn here: emoji flags do not render on Windows. */
const FLAG = {
  en: <svg viewBox="0 0 60 40" aria-hidden><path fill="#012169" d="M0 0h60v40H0z" /><path stroke="#fff" strokeWidth="8" d="M0 0l60 40M60 0L0 40" /><path stroke="#c8102e" strokeWidth="3" d="M0 0l60 40M60 0L0 40" /><path stroke="#fff" strokeWidth="13" d="M30 0v40M0 20h60" /><path stroke="#c8102e" strokeWidth="7" d="M30 0v40M0 20h60" /></svg>,
  es: <svg viewBox="0 0 60 40" aria-hidden><path fill="#aa151b" d="M0 0h60v40H0z" /><path fill="#f1bf00" d="M0 10h60v20H0z" /></svg>,
  de: <svg viewBox="0 0 60 40" aria-hidden><path d="M0 0h60v40H0z" /><path fill="#d00" d="M0 13.3h60V40H0z" /><path fill="#ffce00" d="M0 26.7h60V40H0z" /></svg>,
}

export function Logo() {
  return (
    <a href="#/" className="logo" aria-label="Clipdrill home">
      <span className="logo-pads" aria-hidden><i /><i /><i /><i /></span>
      <span className="logo-word">clipdrill</span>
    </a>
  )
}

/** A number that climbs to its new value, starting when the XP dots land on it. A lower value and "reduce motion" change it at once. */
function useCountUp(value: number, delay = XP_LAND_MS, ms = 450) {
  const [shown, setShown] = useState(value)
  const last = useRef(value)
  useEffect(() => {
    const start = last.current
    last.current = value
    if (value <= start || matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(value); return }
    let raf = 0
    const t0 = performance.now() + delay
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ms))
      setShown(Math.round(start + (value - start) * k))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, delay, ms])
  return shown
}

function Nav({ path }: { path: string }) {
  const p = useProgress()
  const xpShown = useCountUp(p.xp)
  const xpAtLoad = useRef(p.xp) // the counter jumps only for XP earned on this page, not when the page loads
  const t = useT()
  const lv = level(p.xp)
  const next = LESSONS.find(l => !p.done.includes(l.id)) ?? LESSONS[0]
  const session = useSession()
  const cls = useClass()
  const teaching = session?.role === 'teacher'
  const plan = usePlan()
  const acct = useAccount()
  const signedIn = !!acct.user && !acct.user.anonymous
  const today = dayKey(), streak = streakNow(p.streak, today), risk = atRisk(p.streak, today)
  const followCta = session?.role === 'student' && cls.presenting && path !== '/class/live'
  return (
    <nav className="nav">
      <Logo />
      <div className="nav-links">
        <a href="#/learn" aria-current={path === '/learn'}>{t('Course')}</a>
        <a href="#/studio" aria-current={path === '/studio'}>{t('Studio')}</a>
        <a href="#/daily" aria-current={path === '/daily'}>{t('Daily beat')}</a>
        {!plan && <a href="#/pricing" aria-current={path === '/pricing'}>{t('Pricing')}</a>}
        <a href="#/teach" aria-current={path === '/teach'}>{t('Teach')}</a>
        {p.done.length === LESSONS.length && <a href="#/certificate">{t('Certificate')}</a>}
      </div>
      <div className="nav-right">
        <div className="lang" role="group" aria-label={t('Course language')} title={t('Course language')}>
          {LANGS.map(l => <button key={l.id} aria-pressed={p.lang === l.id} aria-label={l.label} title={l.label} onClick={() => update(x => ({ ...x, lang: l.id }))}>{FLAG[l.id]}</button>)}
        </div>
        {streak > 0 && (
          <a href="#/daily" className={`streak-chip ${risk ? 'risk' : ''}`} title={t(risk ? 'Your streak ends at midnight. One check keeps it.' : 'Days in a row with a finished step or a daily beat')}>
            <Crew id={p.avatar || 'metro'} mood={risk ? 'sleep' : 'idle'} size={22} />
            <span>{streak}</span>
          </a>
        )}
        {p.xp > 0 && (
          <a href="#/learn" className="xp-chip" title={`${lv.title}: ${lv.into}/${lv.span} XP to next level`}>
            <span className="xp-lv">LV{lv.n}</span>
            <span className="xp-bar"><i style={{ width: `${(lv.into / lv.span) * 100}%` }} /></span>
            <span className={p.xp === xpAtLoad.current ? 'xp-n' : 'xp-n bump'} key={p.xp}>{xpShown} XP</span>
          </a>
        )}
        {session && !followCta && (
          <a href={teaching ? '#/teach' : '#/learn'} className="class-chip" title={session.className}>
            <span className="class-chip-k">{t(teaching ? 'TEACHING' : 'CLASS')}</span>
            <span className="class-chip-name">{session.className}</span>
          </a>
        )}
        {followCta
          ? <a href="#/class/live" className="btn btn-signal follow-cta"><span className="follow-dot" aria-hidden />{t('Your teacher is presenting: Watch')}</a>
          : <>
            <a href={`#/lesson/${next.id}`} className="btn btn-ink desktop-start">{t(p.done.length ? 'Continue' : 'Start free')}</a>
            <a href="#/daily" className="btn btn-ink phone-start">{t('Daily beat')}</a>
          </>}
        <a href="#/account" className="acct-chip" aria-current={path === '/account'} aria-label={t(signedIn ? 'Your account' : 'Sign in')} title={signedIn ? acct.user?.email ?? undefined : undefined}>
          <svg viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="5.5" r="3" /><path d="M2.5 14.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" /></svg>
          <span className="acct-label">{t(signedIn ? 'Account' : 'Sign in')}</span>
          {plan && <span className="pro-badge">PRO</span>}
        </a>
      </div>
    </nav>
  )
}

function Footer() {
  const t = useT(), plan = usePlan()
  return (
    <footer className="footer">
      <div className="footer-mark">clipdrill</div>
      <div className="footer-cols">
        <div><b>{t('Learn')}</b><a href="#/learn">{t('Course map')}</a><a href={`#/lesson/${LESSONS[0].id}`}>{t('First lesson')}</a><a href="#/certificate">{t('Certificate')}</a></div>
        <div><b>{t('Product')}</b>{!plan && <a href="#/pricing">{t('Pricing')}</a>}<a href="#/teach">{t('For teachers')}</a><a href="#/join">{t('Join a class')}</a><a href="#/account">{t('Your account')}</a><a href="mailto:hello@clipdrill.app">{t('Contact')}</a></div>
        <div><b>{t('Legal')}</b><a href="#/imprint">{t('Legal notice')}</a><a href="#/privacy">{t('Privacy policy')}</a><a href="#/terms">{t('Terms and withdrawal')}</a><a href="#/cancel">{t('Cancel contracts here')}</a></div>
        <p className="footer-legal">{t('Clipdrill is an independent learning tool and is not affiliated with, sponsored or endorsed by Ableton AG. Ableton and Ableton Live are trademarks of Ableton AG.')}</p>
      </div>
    </footer>
  )
}

/** A page that throws must not leave a blank screen: progress is saved, so a reload brings the learner back. */
class Crash extends Component<{ children: ReactNode; text: string; reload: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: unknown) { console.error(e) }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="page-pad" role="alert"><h1>{this.props.text}</h1><button className="btn btn-signal" onClick={() => location.reload()}>{this.props.reload}</button></div>
  }
}

function App() {
  const path = useHash()
  const { lang } = useProgress()
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  useEffect(() => { if (!path.startsWith('/lesson/')) scrollTo(0, 0) }, [path])
  // A page sent the visitor to sign in (the pricing page before a purchase): go back there once the account is in.
  const acct = useAccount(), plan = usePlan(), t = useT()
  useEffect(() => {
    if (!acct.user || acct.user.anonymous) return
    try { const to = localStorage.getItem(AFTER_SIGN_IN); if (to) { localStorage.removeItem(AFTER_SIGN_IN); location.hash = to } } catch { /* private mode */ }
  }, [acct.user])
  // Back from Stripe's payment page (?paid=1): the webhook unlocks the lessons a few seconds later.
  const [paid, setPaid] = useState(() => new URLSearchParams(location.search).has('paid'))
  useEffect(() => { if (paid) { track('Purchase'); history.replaceState(null, '', location.pathname + location.hash) } }, [paid])
  const [, route, arg, arg2] = path.split('/')
  // Full-height pages with a simulator: no footer, no page scroll.
  const live = route === 'teach' && arg === 'present' ? <Present /> : route === 'teach' && arg === 'watch' ? <Watch key={arg2} id={arg2 ?? ''} /> : route === 'class' ? <Watch id="teacher" /> : route === 'demo' && import.meta.env.DEV ? <Demo /> : route === 'studio' ? <Studio /> : null
  const page = live ??
    (route === 'learn' ? <Learn /> :
    route === 'teach' ? <Teach /> :
    route === 'join' ? <Join code={arg ?? ''} /> :
    route === 'lesson' ? <LessonPage key={arg} id={arg} /> :
    route === 'pricing' ? <PricingPage /> :
    route === 'daily' ? <Daily /> :
    route === 'beat' ? <Beat key={arg} code={arg ?? ''} /> :
    route === 'account' ? <Account /> :
    route === 'certificate' ? <Certificate /> :
    isDocId(route) ? <LegalPage key={route} id={route} /> :
    route === 'cancel' ? <CancelPage /> :
    <Landing />)
  const isLesson = route === 'lesson' || !!live
  return (
    <>
      <Nav path={path} />
      {paid && <div className="paid-note" role="status">{plan ? t('Payment received. Thank you! Every lesson is unlocked.') : t('Payment received. Thank you! Your lessons unlock in a few seconds.')} <button className="link-btn" onClick={() => setPaid(false)}>{t('Close')}</button></div>}
      <main className={isLesson ? 'main-lesson' : ''}><Crash key={path} text={t('Something went wrong. Your progress is saved.')} reload={t('Reload the page')}><Suspense fallback={<div role="status" aria-label={t('Loading…')} className="boot inline"><span className="boot-pads" aria-hidden><i /><i /><i /><i /></span></div>}>{page}</Suspense></Crash></main>
      {!isLesson && <Footer />}
      {EMULATOR && <div className="emulator-mark" role="note">EMULATOR</div>}
      <UiHost />
    </>
  )
}

// Error reports to Sentry, EU region (privacy policy section 13). Off on the dev server and when VITE_SENTRY_DSN is unset.
// No user fields (so no IP), no cookies, no headers, and no query strings: an e-mail sign-in link carries its one-time code there.
const reportErrors = !!import.meta.env.VITE_SENTRY_DSN && !import.meta.env.DEV
if (reportErrors) Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN, release: __RELEASE__, environment: 'production',
  // Page-load and request timing for one visit in ten (privacy policy section 13).
  integrations: [Sentry.browserTracingIntegration()], tracesSampleRate: 0.1,
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, urlQueryParams: false },
  // The page as a tag, cut to its first part: "#/join/CODE" sends only "join".
  beforeSend: e => ({ ...e, tags: { ...e.tags, page: location.hash.split('/')[1] || 'home' } }) })
const onError = reportErrors ? Sentry.reactErrorHandler((e, info) => console.error(e, info.componentStack)) : undefined
createRoot(document.getElementById('root')!, { onUncaughtError: onError, onCaughtError: onError }).render(<StrictMode><App /></StrictMode>)
