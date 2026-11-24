import { Fragment, useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Daw } from '../daw/Daw.tsx'
import { audition } from '../daw/audio.ts'
import { initialState, reduce, reduceRemote, type Action, type DawState, type Dispatch } from '../daw/model.ts'
import { fill } from '../i18n/index.ts'
import { LESSONS, XP_PER_LESSON, XP_PER_STEP, lessonById, outroFor } from '../lessons.ts'
import { SOLUTIONS } from '../lessons/solutions.ts'
import { getProgress, level, markActive, update, useProgress } from '../progress.ts'
import { Crew } from '../crew.tsx'
import { shareBeat } from './Beat.tsx'
import { rewardSound } from '../sfx.ts'
import { XpBurst } from './XpBurst.tsx'
import { PricingCards } from './Pricing.tsx'
import { Guide } from './Guide.tsx'
import { useT } from '../i18n/useT.ts'
import { hasVoice, setVoiceRate, speak, stopSpeaking, voiceCount } from '../vo.ts'
import { onAct, reportProgress, useClass, useClassPro, usePlan } from '../classroom.ts'
import { useBroadcast } from './Live.tsx'
import { toast } from '../ui.tsx'

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
const KEY_LABEL: Record<string, string> = isMac ? { Cmd: '⌘', Shift: '⇧' } : { Cmd: 'Ctrl' }
const RATES = [0.75, 1, 1.25, 1.5]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Running time of a speed run. */
function Clock({ from }: { from: number }) {
  const [, tick] = useState(0)
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(i) }, [])
  return <>{clock((performance.now() - from) / 1000)}</>
}

/** Renders "Press [[Cmd+D]]" with keycaps, using the learner's platform modifier. */
export function Instr({ text }: { text: string }) {
  return (
    <>
      {text.split(/\[\[(.+?)\]\]/).map((part, i) =>
        i % 2 === 0 ? part : (
          <span key={i} className="keys">
            {part.split('+').map((k, j) => <Fragment key={j}>{j > 0 && '+'}<kbd>{KEY_LABEL[k] ?? k}</kbd></Fragment>)}
          </span>
        ))}
    </>
  )
}

export function LessonPage({ id }: { id: string }) {
  const lesson = lessonById(id)
  const progress = useProgress()
  const t = useT()
  const plan = usePlan(), inClass = useClassPro()
  if (!lesson) return <div className="page-pad"><h1>{t('Lesson not found')}</h1><a href="#/learn">{t('Back to the course')}</a></div>
  const locked = !lesson.module.free && !plan && !inClass
  return locked ? <Locked title={t(lesson.title)} module={t(lesson.module.title)} /> : <Player id={id} />
}

function Locked({ title, module }: { title: string; module: string }) {
  const t = useT()
  return (
    <div className="locked page-pad">
      <div className="locked-head">
        <span className="tag">{t('PRO LESSON')} · {module.toUpperCase()}</span>
        <h1><q>{title}</q> {t('is part of Clipdrill Pro.')}</h1>
        <p>{t('You finished the free modules or skipped ahead. Unlock every lesson, every future lesson and the certificate.')}</p>
      </div>
      <PricingCards />
    </div>
  )
}

function Player({ id }: { id: string }) {
  const lesson = lessonById(id)!
  const idx = LESSONS.findIndex(l => l.id === id)
  const next = LESSONS[idx + 1]
  const progress = useProgress()
  const t = useT()
  // Captured once: finishing the lesson must not flip this mid-session.
  const [alreadyDone] = useState(() => progress.done.includes(id))

  // `remote`: an action the teacher sent while in control. It comes over the network, so it goes through the guarded reducer.
  const [state, raw] = useReducer((s: DawState, a: (Action & { via?: string }) | { remote: unknown }) => ('remote' in a ? reduceRemote(s, a.remote) : reduce(s, a)), undefined, () => lesson.setup?.() ?? initialState())
  const dispatch: Dispatch = useCallback((a, via) => raw({ ...a, via }), [])
  const [stepIdx, setStepIdx] = useState(0)
  const [hint, setHint] = useState(false)
  const [flash, setFlash] = useState<number | null>(null)
  const logStart = useRef(0)
  const stage = useRef<HTMLElement>(null)
  const paid = useRef(-1) // highest step index already paid this visit; Replay/Reset must not pay again
  const [bonus, setBonus] = useState(false)
  const [wrong, setWrong] = useState(false)
  // "Show me the solution": the simulator performs the step's moves itself, for no XP.
  const [demo, setDemo] = useState(false)
  const shown = useRef(false)
  const demoTimer = useRef(0)
  const latest = useRef(state)
  latest.current = state
  useEffect(() => () => clearInterval(demoTimer.current), [])

  // Reference playback for "hear the target" and A/B questions.
  const stopAudition = useRef<(() => void) | null>(null)
  const auditionTimer = useRef(0)
  const [sounding, setSounding] = useState<string | null>(null)
  const listen = (key: string, make: () => DawState) => {
    stopAudition.current?.(); clearTimeout(auditionTimer.current); stopAudition.current = null
    if (sounding === key) return setSounding(null)
    if (state.playing) dispatch({ type: 'stop' })
    const ref = make()
    stopAudition.current = audition(ref)
    setSounding(key)
    auditionTimer.current = window.setTimeout(() => setSounding(null), (8 * 60000) / ref.tempo + 200)
  }
  useEffect(() => () => { stopAudition.current?.(); clearTimeout(auditionTimer.current) }, [])
  const finished = stepIdx >= lesson.steps.length

  // Speed run: a finished lesson again from memory. No rings, no hints, against the clock; the best time is kept.
  const [run, setRun] = useState<{ from: number; time?: number; record?: boolean } | null>(null)
  useEffect(() => {
    if (!finished || !run || run.time !== undefined) return
    const time = (performance.now() - run.from) / 1000, old = progress.best[id]
    setRun({ ...run, time, record: old === undefined || time < old })
    update(p => ({ ...p, best: { ...p.best, [id]: Math.min(time, p.best[id] ?? Infinity) } }))
  }, [finished, run, id, progress.best])

  // Classroom: the teacher sees where this learner is, can look at this simulator, and can take control of it.
  const cls = useClass()
  useBroadcast(cls.watched, stage, id, stepIdx, state)
  const controlled = useRef(false)
  controlled.current = cls.control
  // src/firebase.ts hands actions only to the tab that shows its simulator to the teacher.
  useEffect(() => onAct(acts => { if (controlled.current) for (const a of acts) raw({ remote: a }) }), [])
  useEffect(() => { reportProgress(id, stepIdx) }, [id, stepIdx, progress.xp, progress.done.length, cls.connected])
  useEffect(() => () => reportProgress(null, 0), [])

  useEffect(() => {
    if (finished) return
    const step = lesson.steps[stepIdx]
    if (!step.check(state, state.log.slice(logStart.current))) return
    logStart.current = state.log.length
    markActive()
    const fresh = !alreadyDone && stepIdx > paid.current
    paid.current = Math.max(paid.current, stepIdx)
    const xp = fresh && !shown.current ? (hint ? XP_PER_STEP / 2 : XP_PER_STEP) : 0
    shown.current = false; clearInterval(demoTimer.current); setDemo(false)
    const last = stepIdx === lesson.steps.length - 1
    if (last && fresh) setBonus(true)
    const gain = xp + (last && fresh ? XP_PER_LESSON : 0), before = getProgress()
    const up = level(before.xp + gain).n > level(before.xp).n
    if (gain > 0 && before.sfx) rewardSound(up ? 'level' : last ? 'lesson' : 'step')
    if (up) toast('xp', fill(t('Level {n} reached.'), { n: level(before.xp + gain).n }), `+${gain} XP`)
    update(p => ({
      ...p,
      xp: p.xp + xp + (last && fresh ? XP_PER_LESSON : 0),
      done: last && !p.done.includes(id) ? [...p.done, id] : p.done,
    }))
    setFlash(xp)
    setHint(false); setWrong(false)
    setStepIdx(i => i + 1)
  }, [state, stepIdx, finished, lesson, hint, alreadyDone, id])

  // Keep the current task (or the completion card) in view: on short screens it sits below the step list.
  const tape = useRef<HTMLElement>(null)
  // Layout offsets, not getBoundingClientRect: the cards enter with a scale animation.
  useEffect(() => {
    const box = tape.current, el = box?.querySelector<HTMLElement>('.task, .complete')
    if (!box) return
    if (!stepIdx || !el) return void (box.scrollTop = 0)
    const top = el.offsetTop - 16, bottom = el.offsetTop + el.offsetHeight + 16
    box.scrollTop = Math.min(top, Math.max(box.scrollTop, bottom - box.clientHeight)) // bottom in view, but the top wins
  }, [stepIdx])

  useEffect(() => { if (flash === null) return; const t = setTimeout(() => setFlash(null), 1400); return () => clearTimeout(t) }, [flash])

  const showSolution = () => {
    const moves = SOLUTIONS[id]
    if (!moves?.[stepIdx] || demo) return
    stopAudition.current?.(); setSounding(null)
    // Start from the state the course expects at this step (the learner's own set may have drifted from it),
    // then do the moves one at a time so each one can be seen.
    let s = lesson.setup?.() ?? initialState()
    for (const m of moves.slice(0, stepIdx).flat()) s = reduce(s, typeof m === 'function' ? m(s) : m)
    dispatch({ type: 'load', state: s })
    latest.current = s
    logStart.current = s.log.length
    shown.current = true; setDemo(true); setHint(true)
    const todo = [...moves[stepIdx]]
    demoTimer.current = window.setInterval(() => {
      const m = todo.shift()
      if (!m) { clearInterval(demoTimer.current); return setDemo(false) }
      raw(typeof m === 'function' ? m(latest.current) : m)
    }, 450)
  }

  const restart = () => {
    clearInterval(demoTimer.current); setDemo(false); shown.current = false
    dispatch({ type: 'load', state: lesson.setup?.() ?? initialState() })
    logStart.current = 0
    setStepIdx(0); setHint(false); setBonus(false); setWrong(false); setRun(null)
  }
  const speedRun = () => { restart(); setRun({ from: performance.now() }) }
  const answer = (value: string) => {
    const next = reduce(state, { type: 'answer', value })
    // A wrong answer costs the same as a hint, and shows it.
    if (!lesson.steps[stepIdx].check(next, next.log.slice(logStart.current))) { setWrong(true); if (!run) setHint(true) }
    dispatch({ type: 'answer', value })
  }

  const step = lesson.steps[stepIdx]

  // Voice-over, in the course language: the lesson's welcome first, then each step's "why", then a sign-off.
  const why = step?.why ? t(step.why) : ''
  const intro = lesson.intro ? t(lesson.intro) : ''
  const outro = t(outroFor(id))
  const [, outroHead = outro, outroRest = ''] = outro.match(/^(.+?[.!?])\s+(.+)$/s) ?? []
  const [voiced, setVoiced] = useState({ why: false, intro: false, outro: false })
  const [anyVoice, setAnyVoice] = useState(false)
  const introSaid = useRef(false)
  useEffect(() => { voiceCount(progress.lang).then(n => setAnyVoice(n > 0)) }, [progress.lang])
  useEffect(() => { setVoiceRate(RATES.includes(progress.rate) ? progress.rate : 1) }, [progress.rate])
  useEffect(() => {
    let live = true
    Promise.all([hasVoice(progress.lang, why), hasVoice(progress.lang, intro), hasVoice(progress.lang, outro)]).then(([w, i, o]) => { if (live) setVoiced({ why: w, intro: i, outro: o }) })
    if (progress.voice) (async () => {
      if (finished) return void speak(progress.lang, outro)
      if (stepIdx === 0 && intro && !introSaid.current) {
        await speak(progress.lang, intro)
        if (!live) return // interrupted: say it again if the learner is still on step 1 next time
        introSaid.current = true
      }
      if (why) speak(progress.lang, why)
    })()
    return () => { live = false; stopSpeaking() }
  }, [why, intro, outro, finished, stepIdx, progress.lang, progress.voice])

  return (
    <div className="player">
      <aside className="tape" ref={tape} aria-live="polite" tabIndex={-1} data-focus-out>
        <div className="tape-crumb">
          <a href="#/learn">{t('Course')}</a> / {t('Module')} {lesson.module.n} · {t(lesson.module.title)}
        </div>
        <h1 className="tape-title">{t(lesson.title)}</h1>
        {intro && (
          <p className="tape-intro">
            {intro}
            {voiced.intro && <button className="say" aria-label={t('Play the explanation again')} title={t('Play the explanation again')} onClick={() => speak(progress.lang, intro)}>🔊</button>}
          </p>
        )}
        <ol className="tape-steps">
          {lesson.steps.map((s, i) => (
            <li key={i} className={i < stepIdx ? 'done' : i === stepIdx ? 'now' : ''}>
              <span className="pad">{i < stepIdx ? '✓' : String(i + 1).padStart(2, '0')}</span>
              <span className="tape-text"><Instr text={t(s.text)} /></span>
            </li>
          ))}
        </ol>

        {!finished && (
          <div className="task">
            <span className="task-crew"><Crew id={progress.avatar || 'kick'} mood={flash !== null ? 'happy' : wrong || hint ? 'puzzled' : 'idle'} size={46} /></span>
            <span className="task-label">{run ? <>{t('Speed run')} · <Clock from={run.from} /></> : t('Now')}</span>
            {flash !== null && <div className="flash" key={stepIdx}>✓ {t('Correct')}{flash > 0 && <> · <span className="flash-xp">+{flash} XP<XpBurst /></span></>}</div>}
            <p className="task-text"><Instr text={t(step.text)} /></p>
            {step.target && (
              <button className={`listen ${sounding === 't' ? 'on' : ''}`} onClick={() => listen('t', step.target!)}>{sounding === 't' ? `■ ${t('Stop')}` : `▶ ${t('Hear the target')}`}</button>
            )}
            {step.quiz && (
              <div className="quiz">
                {step.quiz.map((make, i) => {
                  const L = 'abcd'[i]
                  return (
                    <div key={L} className="quiz-opt">
                      <button className={`listen ${sounding === L ? 'on' : ''}`} onClick={() => listen(L, make)}>{sounding === L ? '■' : '▶'} {t('Play')} {L.toUpperCase()}</button>
                      <button className="answer" onClick={() => answer(L)}>{t('It is')} {L.toUpperCase()}</button>
                    </div>
                  )
                })}
                {wrong && <p className="task-wrong">{t('Not that one. Listen again and compare.')}</p>}
              </div>
            )}
            {step.progress && <p className="task-progress">{t(step.progress(state))}</p>}
            {step.why && (
              <p className="task-why">
                <b>{t('Why')}</b>{why}
                {voiced.why && <button className="say" aria-label={t('Play the explanation again')} title={t('Play the explanation again')} onClick={() => speak(progress.lang, why)}>🔊</button>}
              </p>
            )}
            {run ? null : hint
              ? <>
                <p className="task-hint">{t(step.hint)}</p>
                {demo ? <p className="task-progress" role="status">{t('Showing the solution…')}</p>
                  : <button className="link-btn" onClick={showSolution}>{t('Still stuck? Show me the solution')} {alreadyDone ? '' : t('(no XP)')}</button>}
              </>
              : <button className="link-btn" onClick={() => setHint(true)}>{t('Show hint')} {alreadyDone ? '' : t('(half XP)')}</button>}
          </div>
        )}


        {finished && (
          <div className="complete">
            <span className="task-crew"><Crew id={progress.avatar || 'kick'} mood="happy" size={56} /></span>
            {/* The spoken sign-off is the caption: its first sentence is the heading, so the card never says it twice. */}
            <div className="complete-big">
              {outroHead}
              {voiced.outro && <button className="say" aria-label={t('Play the explanation again')} title={t('Play the explanation again')} onClick={() => speak(progress.lang, outro)}>🔊</button>}
            </div>
            {outroRest && <p className="complete-outro">{outroRest}</p>}
            {run?.time !== undefined
              ? <p className="run-time"><b>{clock(run.time)}</b> {run.record ? t('New best time!') : fill(t('Your best: {time}'), { time: clock(progress.best[id]) })}</p>
              : <p>{bonus ? `+${XP_PER_LESSON} ${t('XP lesson bonus.')}` : t('No XP for repeats, but repetition builds speed.')}</p>}
            {lesson.inLive && (
              <div className="in-live">
                <b>{t('Now do it in Live')}</b>
                <ul>{lesson.inLive.map(x => <li key={x}>{t(x)}</li>)}</ul>
              </div>
            )}
            <div className="complete-actions">
              {next ? <a className="btn btn-signal" href={`#/lesson/${next.id}`}>{t('Next')}: {t(next.title)} →</a>
                : <a className="btn btn-signal" href="#/certificate">{t('Get your certificate')} →</a>}
              <button className="btn btn-ghost" onClick={() => shareBeat(state, t)} title={t('Send what you made as a link. It plays on any screen.')}>{t('Share your beat')}</button>
              <button className="btn btn-ghost" onClick={restart}>{t('Replay')}</button>
              <button className="btn btn-ghost" onClick={speedRun} title={t('Do the lesson again from memory: no hints, no rings, against the clock.')}>⏱ {t('Speed run')}{progress.best[id] !== undefined && ` · ${clock(progress.best[id])}`}</button>
            </div>
          </div>
        )}

        <div className="tape-foot">
          <label className="guide-toggle" title="Rings and labels on the controls each step needs">
            <input type="checkbox" checked={progress.guide} onChange={e => update(p => ({ ...p, guide: e.target.checked }))} />
            <span className="switch" aria-hidden />{t('Show me where')}
          </label>
          {anyVoice && (
            <label className="guide-toggle">
              <input type="checkbox" checked={progress.voice} onChange={e => update(p => ({ ...p, voice: e.target.checked }))} />
              <span className="switch" aria-hidden />{t('Voice-over')}
              {progress.voice && (
                <select className="voice-rate" aria-label={t('Voice-over speed')} title={t('Voice-over speed')} value={progress.rate} onChange={e => update(p => ({ ...p, rate: Number(e.target.value) }))}>
                  {RATES.map(r => <option key={r} value={r}>{r}×</option>)}
                </select>
              )}
            </label>
          )}
          <label className="guide-toggle" title={t('A short chime when you collect XP')}>
            <input type="checkbox" checked={progress.sfx} onChange={e => update(p => ({ ...p, sfx: e.target.checked }))} />
            <span className="switch" aria-hidden />{t('Reward sounds')}
          </label>
          <button className="link-btn" onClick={restart}>{t('Reset lesson')}</button>
          {alreadyDone && !run && !finished && <button className="link-btn" onClick={speedRun} title={t('Do the lesson again from memory: no hints, no rings, against the clock.')}>⏱ {t('Speed run')}{progress.best[id] !== undefined && ` · ${clock(progress.best[id])}`}</button>}
          <span>{t('Mouse or keyboard both work.')} <kbd>?</kbd> {t('lists shortcuts')} · <kbd>Esc</kbd> {t('steps out')}</span>
        </div>
      </aside>
      <section className={`stage ${demo ? 'demo' : ''}`} ref={stage}>
        {cls.watched && <div className={`watched-chip ${cls.control ? 'control' : ''}`} role="status">{t(cls.control ? 'Your teacher has control of this simulator' : 'Your teacher is watching this simulator')}</div>}
        <Daw state={state} dispatch={dispatch} synth={false} />
        {progress.guide && !run && !finished && <Guide state={state} step={step} container={stage} />}
        <p className="small-screen">{t('The simulator needs a keyboard and a wider screen. Open this lesson on a laptop or desktop.')}</p>
      </section>
    </div>
  )
}
