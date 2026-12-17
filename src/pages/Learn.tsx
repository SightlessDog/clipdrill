import { useOnce } from '../motion.ts'
import { ASSISTED, SHOWN, grade } from '../mastery.ts'
import { LESSONS, MODULES } from '../lessons.ts'
import { level, update, useProgress } from '../progress.ts'
import { CrewPicker } from '../crew.tsx'
import { dailyNumber, dayKey, streakNow } from '../game.ts'
import { useT } from '../i18n/useT.ts'
import { fill } from '../i18n/index.ts'
import { useClassPro, usePlan } from '../classroom.ts'

export function CourseGrid({ compact = false }: { compact?: boolean }) {
  const p = useProgress()
  const t = useT()
  const nextId = LESSONS.find(l => !p.done.includes(l.id))?.id
  const inClass = useClassPro(), plan = usePlan()
  // A playhead passes once per page load over the first 15 pads, the ones on screen on arrival (src/styles.css, "Motion").
  const [ref, pass] = useOnce<HTMLDivElement>('course-map', 1400)
  let n = 0
  return (
    <div ref={ref} className={`seq ${compact ? 'compact' : ''} ${pass ? 'pass' : ''}`}>
      {MODULES.map(m => (
        <div key={m.n} className="seq-row">
          <div className="seq-label">
            <span className="seq-n">{m.n}</span>
            <span className="seq-title">{t(m.title)}</span>
            <span className={`seq-tag ${m.free ? 'free' : ''}`}>{t(m.free ? 'FREE' : 'PRO')}</span>
          </div>
          <div className="seq-pads">
            {m.lessons.map(l => {
              const done = p.done.includes(l.id)
              const locked = !m.free && !plan && !inClass
              return (
                <a key={l.id} href={`#/lesson/${l.id}`} style={{ '--i': n } as React.CSSProperties} className={`seq-pad ${n++ < 15 ? 'p' : ''} ${done ? 'done' : ''} ${l.id === nextId ? 'next' : ''} ${locked ? 'locked' : ''}`}>
                  <span className="pad-led" aria-hidden />
                  <span className="pad-title">{t(l.title)}</span>
                  {!compact && <span className="pad-blurb">{t(l.blurb)}</span>}
                  <span className="pad-meta">{done ? t('Done') : l.steps.some((_, i) => grade(p, l, i) === SHOWN) ? t('Retry shown steps') : l.id === nextId ? t('Up next') : `${l.steps.length} ${t('drills')}`}{locked ? ` · ${t('Pro')}` : ''}</span>
                </a>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

export function Learn() {
  const p = useProgress()
  const t = useT()
  const lv = level(p.xp)
  const totalSteps = LESSONS.reduce((n, l) => n + l.steps.length, 0)
  const doneSteps = LESSONS.reduce((n, l) => n + l.steps.filter((_, i) => grade(p, l, i) >= ASSISTED).length, 0)
  const next = LESSONS.find(l => !p.done.includes(l.id))
  const today = dayKey(), streak = streakNow(p.streak, today), dailyDone = p.daily.day === today && p.daily.over
  return (
    <div className="page-pad learn">
      <header className="learn-head">
        <div>
          <span className="tag">{t('THE COURSE')}</span>
          <h1>{t('Your pattern.')}</h1>
          <p>{t('Each pad is a lesson. Light them all up to earn your certificate.')}</p>
        </div>
        <div className="stats">
          <div className="stat"><b>LV{lv.n}</b><span>{lv.title}</span></div>
          <div className="stat"><b>{p.xp}</b><span>XP</span></div>
          <div className="stat"><b>{p.done.length}/{LESSONS.length}</b><span>{t('Lessons')}</span></div>
          <div className="leds" aria-label={`${doneSteps} of ${totalSteps} drills done`}>
            {Array.from({ length: totalSteps }, (_, i) => <i key={i} className={i < doneSteps ? 'on' : ''} />)}
          </div>
          {next && <a className="btn btn-signal" href={`#/lesson/${next.id}`}>{t(p.done.length ? 'Continue' : 'Start')}: {t(next.title)} →</a>}
        </div>
      </header>
      <div className="learn-extras">
        <section className="crew-panel">
          <h2>{t('Your studio buddy')}</h2>
          <p>{t('It guides you through the lessons and cheers when a step is right.')}</p>
          <CrewPicker value={p.avatar} onPick={id => update(x => ({ ...x, avatar: id }))} label={t('Your studio buddy')} />
        </section>
        <a className="daily-card" href="#/daily">
          <span className="tag">{fill(t('DAILY BEAT #{n}'), { n: dailyNumber(today) })}</span>
          <b>{t(dailyDone ? 'Done for today. Come back tomorrow.' : 'Rebuild today’s beat by ear.')}</b>
          <span>{streak > 0 ? fill(t('{n}-day streak'), { n: streak }) : t('Start a streak: one beat a day.')}</span>
        </a>
      </div>
      <CourseGrid />
      {/* Announced only: the synth course is planned for later (docs/identity.md, section 7). No date, no sign-up. */}
      <section className="soon-card" aria-label={t('Synth course')}>
        <span className="tag">{t('COMING LATER')}</span>
        <b>{t('Synth course')}</b>
        <p>{t('Hear a sound, then rebuild it on a synth. A second course for when you finish this one.')}</p>
      </section>
    </div>
  )
}
