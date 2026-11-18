// Live classroom views: the teacher looks over one student's shoulder (and can take control),
// students follow the teacher's simulator, and the teacher's presenting sandbox.
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode, type RefObject } from 'react'
import './live.css'
import { Daw } from '../daw/Daw.tsx'
import { initialState, reduce, sanitize, type DawState, type Dispatch, unpack } from '../daw/model.ts'
import { LESSONS, lessonById } from '../lessons.ts'
import { onLive, present, publish, sendActions, useClass, usePlan, useSession, watch, type Cursor, type Live, STUDIO, listSets, type SavedSet } from '../classroom.ts'
import { fill } from '../i18n/index.ts'
import { useT } from '../i18n/useT.ts'
import { Guide } from './Guide.tsx'
import { Instr } from './LessonPage.tsx'

/** While `on`, publish this simulator's state and pointer to whoever watches. */
export function useBroadcast(on: boolean, stage: RefObject<HTMLElement | null>, lesson: string | null, step: number, state: DawState) {
  const cur = useRef<Cursor | null>(null)
  // The log is this learner's lesson history: the viewer does not need it. Same object until the state changes,
  // so a pointer move does not count as a new state. A late viewer reads the last state from the database.
  const shown = useMemo(() => ({ ...state, log: [] }), [state])
  const latest = useRef({ lesson, step, state: shown })
  latest.current = { lesson, step, state: shown }
  const send = useCallback(() => publish({ ...latest.current, cursor: cur.current }), [])
  useEffect(() => { if (on) send() }, [on, lesson, step, shown, send])
  useEffect(() => () => publish(null), []) // this simulator is gone: no tab publishes it, none applies the teacher's actions to it
  useEffect(() => {
    const box = stage.current
    if (!on || !box) return
    const move = (e: PointerEvent) => {
      const el = (e.target as Element).closest('[data-t]') ?? box.querySelector('.daw')
      if (!el) return
      const r = el.getBoundingClientRect()
      cur.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, t: el.getAttribute('data-t') ?? undefined, d: e.buttons > 0 }
      send()
    }
    const leave = () => { cur.current = null; send() }
    for (const ev of ['pointermove', 'pointerdown', 'pointerup'] as const) box.addEventListener(ev, move)
    box.addEventListener('pointerleave', leave)
    return () => {
      for (const ev of ['pointermove', 'pointerdown', 'pointerup'] as const) box.removeEventListener(ev, move)
      box.removeEventListener('pointerleave', leave)
    }
  }, [on, stage, send])
}

/** The other person's pointer, placed on the same control in this window. */
function Pointer({ cursor, stage, name }: { cursor: Cursor | null; stage: RefObject<HTMLElement | null>; name: string }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  useLayoutEffect(() => {
    const box = stage.current
    const x = Number(cursor?.x), y = Number(cursor?.y)
    if (!box || !cursor || !Number.isFinite(x) || !Number.isFinite(y)) return setAt(null)
    const el = (typeof cursor.t === 'string' && box.querySelector(`[data-t="${CSS.escape(cursor.t)}"]`)) || box.querySelector('.daw')
    if (!el) return setAt(null)
    if (cursor.d) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }) // follow the hand to where it works
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect()
    setAt({ x: r.left + x * r.width - b.left + box.scrollLeft, y: r.top + y * r.height - b.top + box.scrollTop })
  }, [cursor, stage])
  if (!at) return null
  return <div className={`peer-cursor ${cursor?.d ? 'down' : ''}`} style={{ transform: `translate(${at.x}px, ${at.y}px)` }} aria-hidden><i /><span>{name}</span></div>
}

/** A snapshot comes from another person's browser: if it cannot be drawn, show a notice and try the next one. */
class Safe extends Component<{ seq: number; fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidUpdate(prev: { seq: number }) { if (this.state.failed && prev.seq !== this.props.seq) this.setState({ failed: false }) }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}
const noop: Dispatch = () => {}

/** `id`: a student id (teacher looks over their shoulder) or 'teacher' (a student follows the presentation). */
function NeedsPlan() {
  const t = useT()
  return <div className="page-pad live-wait" data-t="teach-paywall"><h1>{t('Teaching needs a Pro plan.')}</h1><a className="btn btn-signal" href="#/pricing">{t('See the plans')}</a></div>
}

export function Watch({ id }: { id: string }) {
  const session = useSession(), cls = useClass(), t = useT()
  const [frame, setFrame] = useState<Live | 'hidden' | null>(null)
  const seq = useRef(0) // counts snapshots, so the error boundary tries again on the next one
  const [control, setControl] = useState(false)
  const relay: Dispatch = useCallback((a, via) => sendActions(id, [{ ...a, via } as never]), [id])
  const stage = useRef<HTMLElement>(null)
  const toTeacher = id === 'teacher'
  const plan = usePlan()
  const role = !!session && (toTeacher ? session.role === 'student' : session.role === 'teacher')
  const allowed = role && (toTeacher || !!plan) // watching a student is teaching: it needs a paid plan
  const entry = cls.roster.find(s => s.id === id)
  const showing = toTeacher ? cls.presenting : !!entry?.lesson && entry.online
  const active = allowed && cls.connected && (toTeacher || showing)
  const on = active && showing

  useEffect(() => { if (active) watch(id, control) }, [active, id, control])
  useEffect(() => () => watch(null), [id])
  // The snapshot comes from another browser: rebuild it into a safe state before anything draws or plays it.
  // A pointer move brings the same state object again: rebuild only a new one.
  const safe = useRef<{ raw: unknown; state: DawState | null }>({ raw: null, state: null })
  // Subscribing again after a reconnect replays the last frame: the database sends nothing for data that did not change.
  useEffect(() => {
    if (!on) return setFrame(null)
    return onLive((from, l) => {
      if (from !== id) return
      if (!l || l === 'hidden') return setFrame(l)
      if (l.state !== safe.current.raw) { safe.current = { raw: l.state, state: sanitize(l.state) }; seq.current++ }
      const state = safe.current.state
      if (state) setFrame({ ...l, state, step: Math.max(0, Math.round(Number(l.step)) || 0) })
    })
  }, [id, on])
  const live = frame === 'hidden' ? null : frame
  // Control ends when the student goes offline, not when they move on to the next lesson.
  useEffect(() => { if (!entry?.online) setControl(false) }, [entry?.online])

  const back = toTeacher ? '#/learn' : '#/teach'
  if (role && !allowed) return <NeedsPlan />
  if (!allowed) return <div className="page-pad live-wait"><h1>{t('This page needs a class.')}</h1><a className="btn btn-ink" href="#/join">{t('Join a class')}</a></div>

  const name = toTeacher ? session.teacher : entry?.name ?? ''
  const lesson = typeof live?.lesson === 'string' ? lessonById(live.lesson) : undefined
  const step = lesson?.steps[live!.step]
  return (
    <div className="live">
      <header className="live-bar">
        <a className="live-back" href={back}>← {t(toTeacher ? 'Back to the course' : 'Back to the class')}</a>
        <span className={`live-dot ${live ? 'on' : ''}`} aria-hidden />
        <b>{name}</b>
        {live?.lesson === STUDIO && <span className="live-step">{t('Studio')}</span>}
        {lesson && (
          <span className="live-step">
            {t(lesson.title)}
            {!toTeacher && <> · {step ? <>{fill(t('Step {n} of {m}'), { n: live!.step + 1, m: lesson.steps.length })}: <Instr text={t(step.text)} /></> : t('Lesson finished')}</>}
          </span>
        )}
        {!toTeacher && live && (
          <button className={`live-control ${control ? 'on' : ''}`} aria-pressed={control} onClick={() => setControl(c => !c)}
            title={t('While you have control, your clicks and keys work in the student’s simulator.')}>
            {t(control ? 'Give control back' : 'Take control')}
          </button>
        )}
      </header>
      {!live ? (
        <div className="live-wait">
          <h1>{frame === 'hidden' ? fill(t('{name} is in another tab now.'), { name })
            : toTeacher ? t(cls.presenting ? 'Connecting to your teacher…' : 'Your teacher is not presenting now.')
            : !entry ? t('This student is not in the class.')
            : fill(t(!entry.online ? '{name} is offline.' : !entry.lesson ? '{name} is not in a lesson now.' : 'Connecting to {name}…'), { name: entry.name })}</h1>
          <p>{t('This page updates by itself.')}</p>
        </div>
      ) : (
        <section className={`stage live-stage ${control ? 'control' : 'view-only'}`} ref={stage}>
          <Safe seq={seq.current} fallback={<p className="live-wait">{t('This view could not be shown. Waiting for the next update.')}</p>}>
            <Daw state={live.state} dispatch={control ? relay : noop} />
            {!toTeacher && step && <Guide state={live.state} step={step} container={stage} />}
          </Safe>
          <Pointer cursor={live.cursor} stage={stage} name={name} />
        </section>
      )}
    </div>
  )
}

/** The teacher's own simulator, shown live to every student who opens the presentation. */
export function Present() {
  const session = useSession(), cls = useClass(), t = useT()
  const [state, raw] = useReducer(reduce, undefined, initialState)
  const dispatch: Dispatch = useCallback((a, via) => raw({ ...a, via }), [])
  const [from, setFrom] = useState('')
  const stage = useRef<HTMLElement>(null)
  const plan = usePlan()
  const teacher = session?.role === 'teacher' && !!plan // presenting is teaching: it needs a paid plan
  // The teacher's saved sets (Studio) can be the starting point too.
  const [sets, setSets] = useState<SavedSet[]>([])
  useEffect(() => { if (teacher) listSets().then(setSets, () => {}) }, [teacher])
  // Say "presenting" again after every reconnect: the server drops the flag when the teacher's connection closes.
  useEffect(() => { if (teacher && cls.connected) present(true) }, [teacher, cls.connected])
  useEffect(() => () => present(false), [])
  useBroadcast(!!teacher, stage, from.startsWith('set:') ? null : from || null, 0, state)

  if (session?.role === 'teacher' && !plan) return <NeedsPlan />
  if (!teacher) return <div className="page-pad live-wait"><h1>{t('Only the teacher of a class can present.')}</h1><a className="btn btn-ink" href="#/teach">{t('Create a class')}</a></div>
  const start = (id: string) => {
    setFrom(id)
    const set = id.startsWith('set:') ? sets.find(s => s.id === id.slice(4)) : undefined
    raw({ type: 'load', state: (set && unpack(set.json)) ?? lessonById(id)?.setup?.() ?? initialState() })
  }
  return (
    <div className="live">
      <header className="live-bar presenting">
        <a className="live-back" href="#/teach">■ {t('Stop presenting')}</a>
        <span className={`live-dot ${cls.connected ? 'on' : ''}`} aria-hidden />
        <b>{fill(t(cls.connected ? 'Presenting to {name}' : 'Reconnecting to {name}…'), { name: session.className })}</b>
        <label className="live-from">{t('Start from')}
          <select value={from} onChange={e => start(e.target.value)}>
            <option value="">{t('An empty set')}</option>
            {sets.length > 0 && <optgroup label={t('My sets')}>{sets.map(s => <option key={s.id} value={`set:${s.id}`}>{s.name}</option>)}</optgroup>}
            <optgroup label={t('Lessons')}>{LESSONS.map(l => <option key={l.id} value={l.id}>{l.module.n} · {t(l.title)}</option>)}</optgroup>
          </select>
        </label>
      </header>
      <section className="stage live-stage" ref={stage}><Daw state={state} dispatch={dispatch} /></section>
    </div>
  )
}
