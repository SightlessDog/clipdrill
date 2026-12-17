import { useReducer } from 'react'
import { useEngine } from '../daw/useEngine.ts'
import { Knob } from '../daw/Knob.tsx'
import { CLAP, HAT, KICK, OPEN_HAT, initialState, reduce, type DawState } from '../daw/model.ts'
import { LESSONS, MODULES } from '../lessons.ts'
import { BASS, BEAT, KEYS, rig } from '../lessons/kit.ts'
import { review } from '../coach.ts'
import { fill } from '../i18n/index.ts'
import { CourseGrid } from './Learn.tsx'
import { Faq, PricingCards } from './Pricing.tsx'
import { useT } from '../i18n/useT.ts'
import { useOnce } from '../motion.ts'
import { usePlan } from '../classroom.ts'

const ROWS = [{ p: OPEN_HAT, n: 'OH' }, { p: HAT, n: 'HH' }, { p: CLAP, n: 'CP' }, { p: KICK, n: 'BD' }]

const HERO_TEMPO = 114
function heroState(): DawState {
  const s = reduce(initialState(), { type: 'addDevice', t: 0, device: 'Auto Filter' })
  const hits = (pitch: number, ...pairs: [number, number][]) => pairs.map(([step, vel]) => ({ pitch, step, len: 1, vel }))
  s.tracks[0].clips[0] = { name: 'Demo', bars: 1, notes: [
    ...hits(KICK, [0, 108], [4, 98], [8, 105], [11, 64], [12, 96]),
    ...hits(CLAP, [4, 72], [12, 81]),
    ...hits(HAT, [2, 73], [5, 36], [6, 61], [10, 80], [13, 40]),
    ...hits(OPEN_HAT, [14, 58]),
  ] }
  return { ...s, sel: { t: 0, s: 0 }, playingSlot: [0, null, null], tempo: HERO_TEMPO, log: [] }
}

/** The hero toy: a real playable 16-step drum machine running on the lesson engine. */
function HeroMachine() {
  const [s, dispatch] = useReducer(reduce, undefined, heroState)
  const { pos } = useEngine(s, 'built-in')
  const clip = s.tracks[0].clips[0]!
  const filter = s.tracks[0].devices[0]
  const head = s.playing && pos >= 0 ? pos % 16 : -1
  // On arrival a playhead runs once across the 16 steps and lights the demo beat (src/styles.css, "Motion").
  const [ref, boot] = useOnce<HTMLDivElement>('hero-machine', 1400)
  return (
    <div ref={ref} className={`machine ${boot ? 'boot' : ''}`} aria-label="Playable drum machine demo">
      <div className="machine-top">
        <span className="machine-brand">CD–16</span>
        <span className="machine-lcd">{s.playing ? `▶ ${String(Math.floor(head / 4) + 1)}.${(head % 4) + 1}` : '■ STOP'}<small>{s.tempo} BPM</small></span>
      </div>
      <div className="machine-grid">
        {ROWS.map(r => (
          <div key={r.p} className="machine-row">
            <span className="machine-name">{r.n}</span>
            {Array.from({ length: 16 }, (_, step) => {
              const on = clip.notes.some(n => n.pitch === r.p && n.step === step)
              return <button key={step} aria-label={`${r.n} step ${step + 1}`} aria-pressed={on} style={{ '--c': step } as React.CSSProperties}
                className={`mpad ${on ? 'on' : ''} ${step === head ? 'head' : ''} ${step % 4 === 0 ? 'beat' : ''}`}
                onClick={() => dispatch({ type: 'toggleNote', pitch: r.p, step })} />
            })}
          </div>
        ))}
      </div>
      <div className="machine-bottom">
        <button className={`machine-play ${s.playing ? 'on' : ''}`} onClick={() => dispatch({ type: 'togglePlay' })}>{s.playing ? '■ Stop' : '▶ Play'}</button>
        <Knob label="Tempo" value={s.tempo} min={70} max={170} def={HERO_TEMPO} size={44} format={v => `${Math.round(v)}`} onChange={v => dispatch({ type: 'tempo', bpm: Math.round(v) })} />
        <Knob label="Cutoff" value={filter.p.freq} min={80} max={20000} def={20000} log size={44} format={v => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`)} onChange={v => dispatch({ type: 'param', t: 0, id: filter.id, key: 'freq', value: v })} />
      </div>
    </div>
  )
}

/** The real set check, run on a typical first song: a loop copied over 32 bars with every part from bar 1. */
const DEMO = (() => {
  const s = rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]])()
  return review({ ...s, arr: s.tracks.map(tr => [{ start: 0, len: 32 * 16, clip: tr.clips[0]! }]) })
})(), SHOWN = 3

function SetCheckDemo() {
  const t = useT()
  return (
    <aside className="set-check set-check-demo" aria-label={t('Set check')}>
      <header><b>{t('Set check')}</b></header>
      <ol>{DEMO.slice(0, SHOWN).map(f => <li key={f.id}><b>{t(f.title)}</b><p>{fill(t(f.body), f.vars)}</p></li>)}</ol>
      {DEMO.length > SHOWN && <p className="set-check-more">{fill(t('{n} more findings in your set.'), { n: DEMO.length - SHOWN })}</p>}
    </aside>
  )
}

function Flow() {
  const nodes = [
    { k: 'IN', t: 'Read one task', d: '“Duplicate the clip with ⌘D.” One skill per step, no 40-minute video.' },
    { k: 'FX', t: 'Do it for real', d: 'Click, drag and use the real shortcuts in a working Live-style simulator. With sound.' },
    { k: 'OUT', t: 'Instant check', d: 'Get instant feedback. If you watch a solution, try the step yourself to earn credit.' },
  ]
  const t = useT()
  return (
    <div className="flow">
      {nodes.map((n, i) => (
        <div key={n.k} className="flow-node">
          <span className="jack" aria-hidden />
          {/* A cable from this jack to the next one: it lives in the node, so it ends on both jacks at any width. */}
          {i < nodes.length - 1 && <svg className="cable" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden><path d="M0 60 C 12 -18, 88 -18, 100 60" /></svg>}
          <span className="flow-k">{String(i + 1).padStart(2, '0')} / {n.k}</span>
          <h3>{t(n.t)}</h3>
          <p>{t(n.d)}</p>
        </div>
      ))}
    </div>
  )
}

export function Landing() {
  const drills = LESSONS.reduce((n, l) => n + l.steps.length, 0)
  const freeLessons = MODULES.filter(m => m.free).flatMap(m => m.lessons).length
  const t = useT(), plan = usePlan()
  const [h1a, h1mark, h1b] = t('Learn Ableton Live by {playing} it.').split(/[{}]/)
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="tag">{t("INTERACTIVE ABLETON LIVE COURSE")}</span>
          <h1>{h1a}<mark>{h1mark}</mark>{h1b}</h1>
          <p className="lede">{t("Bite-size drills in a browser simulator of Live, checked as you work. Learn the real shortcuts, then turn your loop into a finished song with feedback on your own set.")}</p>
          <div className="hero-ctas">
            <a className="btn btn-signal btn-lg phone-start" href="#/daily">{t('Play Daily Beat')} →</a>
            <a className="btn btn-signal btn-lg desktop-start" href={`#/lesson/${LESSONS[0].id}`}>{t('Start the first lesson')} →</a>
            <a className="btn btn-ghost btn-lg desktop-start" href="#/lesson/draw">{t('Make your first beat')}</a>
            <a className="btn btn-ghost btn-lg phone-start" href="#/learn">{t("See the course")}</a>
            <a className="hero-daily" href="#/daily">{t('Or play today’s daily beat: rebuild a beat by ear, on any screen')} →</a>
          </div>
          <dl className="spec">
            <div><dt>{t('Lessons')}</dt><dd>{LESSONS.length}</dd></div>
            <div><dt>{t('Drills')}</dt><dd>{drills}</dd></div>
            <div><dt>{t('Free lessons')}</dt><dd>{freeLessons}</dd></div>
          </dl>
        </div>
        <div className="hero-toy">
          <HeroMachine />
          <p className="toy-caption">{t("↑ This is live. Press play, tap pads, turn the cutoff.")}</p>
        </div>
      </section>

      <div className="band-wrap"><section className="band">
        <div className="band-track" aria-hidden>
          {Array.from({ length: 2 }, (_, k) => (
            <span key={k}>Session View · Clip launching · ⌘⇧M · Four on the floor · Ghost notes · Piano roll · Gain staging · Sidechain · Arrangement · Automation · Set check · Export · </span>
          ))}
        </div>
      </section></div>

      <section className="page-pad section">
        <header className="section-head">
          <span className="tag">{t("HOW IT WORKS")}</span>
          <h2>{t('Tutorials make you watch.')}<br />{t('Clipdrill makes you do.')}</h2>
        </header>
        <Flow />
      </section>

      <section className="page-pad section feedback">
        <div>
          <span className="tag">{t('SET CHECK')}</span>
          <h2>{t('Stuck in the 8-bar loop?')}<br />{t('Clipdrill shows what your song is missing.')}</h2>
          <p>{t('Most producers have folders full of loops and no finished songs. The set check reads your arrangement, devices and faders, names the next fix and links the lesson that teaches it. It works on the songs you build in the Clipdrill Studio.')}</p>
          <a className="btn btn-ink" href="#/studio">{t('Try it in the Studio')} →</a>
        </div>
        <SetCheckDemo />
      </section>

      <section className="page-pad section">
        <header className="section-head row">
          <div>
            <span className="tag">{t("THE COURSE")}</span>
            <h2>{MODULES.length} {t('modules. One pattern.')}</h2>
          </div>
          <p>{t("From pressing play to an exported song: the tool, your ears and the music behind it. Modules 01 and 02 are free, no sign-up.")}</p>
        </header>
        <CourseGrid compact />
      </section>

      <section className="page-pad section manual">
        <div className="manual-side">
          <span className="tag">{t("SPEC SHEET")}</span>
          <h2>{t("Built for people who learn with their hands.")}</h2>
        </div>
        <table className="manual-table">
          <tbody>
            <tr><th>{t("Format")}</th><td>{t("Interactive drills in the browser. Real shortcuts, real sound.")}</td></tr>
            <tr><th>{t("Pace")}</th><td>{t("Three to six drills per lesson. About five minutes each.")}</td></tr>
            <tr><th>{t("Feedback")}</th><td>{t("Instant. Every step checks what you did, not what you watched. The set check reviews the songs you make yourself.")}</td></tr>
            <tr><th>{t("Ears")}</th><td>{t("Rebuild loops by ear, answer A/B listening questions, fix a bad mix.")}</td></tr>
            <tr><th>{t("Music")}</th><td>{t("Every step says why: scales, chords, groove, bass and kick.")}</td></tr>
            <tr><th>{t("Progress")}</th><td>{t("XP, levels and a lit-up course map. Hints cost half the XP.")}</td></tr>
            <tr><th>{t("Proof")}</th><td>{t("Certificate of completion you can print or save as PDF.")}</td></tr>
            <tr><th>{t("Requires")}</th><td>{t("A laptop or desktop with a keyboard. No Live licence needed.")}</td></tr>
          </tbody>
        </table>
      </section>

      {!plan && <section className="page-pad section" id="pricing">
        <header className="section-head">
          <span className="tag">{t("PRICING")}</span>
          <h2>{t("Start free. Upgrade when you are hooked.")}</h2>
        </header>
        <PricingCards />
      </section>}

      <section className="page-pad section">
        <Faq />
      </section>

      <section className="page-pad section">
        <div className="cls-strip">
          <span className="tag">{t('FOR TEACHERS')}</span>
          <div>
            <h2>{t('Teaching a class?')}</h2>
            <p>{t('Create a class and give your students an eight-character code. Follow every student live, look over a shoulder or present your own simulator.')}</p>
          </div>
          <a className="btn btn-ink" href="#/teach">{t('Create a class')} →</a>
        </div>
      </section>

      <section className="final-cta">
        <h2>{t("Your first beat is four clicks away.")}</h2>
        <a className="btn btn-signal btn-lg phone-start" href="#/daily">{t('Play Daily Beat')} →</a>
        <a className="btn btn-signal btn-lg desktop-start" href={`#/lesson/${LESSONS[0].id}`}>{t('Start free')} →</a>
      </section>
    </>
  )
}
