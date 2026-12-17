// The daily beat: hear a one-bar beat, rebuild it on the pads, six checks, a new beat every day. Free, no account,
// works on a phone. It is Clipdrill's own game (principle 3), not a move of Live, so it uses its own pad grid.
// The result is shared as a grid of coloured squares that gives no notes away.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useEngine } from '../daw/useEngine.ts'
import { audition } from '../daw/audio.ts'
import { DRUM_ROWS, type DawState } from '../daw/model.ts'
import { clip, n, rig } from '../lessons/kit.ts'
import { LESSONS, XP_PER_STEP } from '../lessons.ts'
import { MAX_TRIES, PARTS, atRisk, dayKey, grade, puzzle, puzzleCells, shareText, solved, streakNow, type Cells, type PartResult } from '../game.ts'
import { getProgress, markActive, update, useProgress } from '../progress.ts'
import { Crew, type Mood } from '../crew.tsx'
import { rewardSound } from '../sfx.ts'
import { fill } from '../i18n/index.ts'
import { useT } from '../i18n/useT.ts'
import { ask, shareOrCopy, toast } from '../ui.tsx'

/** XP for a solved daily beat, once a day. */
export const DAILY_XP = 2 * XP_PER_STEP

const stateOf = (cells: Cells, tempo: number, playing: boolean): DawState =>
  ({ ...rig([[0, 0, clip('Daily', cells.map(([p, s]) => n(p, s)))]], { tempo })(), playing, playingSlot: [0, null, null] })

/** Minutes until local midnight, ticking once a minute. */
function useUntilMidnight() {
  const left = () => { const d = new Date(), m = new Date(d); m.setHours(24, 0, 0, 0); return Math.ceil((m.getTime() - d.getTime()) / 60000) }
  const [min, setMin] = useState(left)
  useEffect(() => { const i = setInterval(() => setMin(left()), 30000); return () => clearInterval(i) }, [])
  return min
}

export function Daily() {
  const t = useT()
  const p = useProgress()
  const [today, setToday] = useState(dayKey)
  const left = useUntilMidnight()
  useEffect(() => { if (dayKey() !== today) setToday(dayKey()) }, [left, today]) // the page stayed open past midnight
  const pz = useMemo(() => puzzle(today), [today])
  const mine = p.daily.day === today ? p.daily : { day: today, rows: [], cells: [] as Cells, over: false }
  const won = mine.rows.some(solved)
  const cells: Cells = mine.over && !won ? puzzleCells(pz) : mine.cells
  const save = (patch: Partial<typeof mine>) => update(x => ({ ...x, daily: { ...mine, ...patch } }))

  const [playing, setPlaying] = useState(false)
  const state = useMemo(() => stateOf(cells, pz.tempo, playing), [cells, pz.tempo, playing])
  const { engine, pos } = useEngine(state, 'built-in')
  const head = playing && pos >= 0 ? pos % 16 : -1

  // The target plays on its own engine for four bars, like "Hear the target" in a lesson.
  const stopTarget = useRef<(() => void) | null>(null)
  const targetTimer = useRef(0)
  const [hearing, setHearing] = useState(false)
  const endTarget = () => { stopTarget.current?.(); stopTarget.current = null; clearTimeout(targetTimer.current); setHearing(false) }
  useEffect(() => endTarget, [])
  const hear = () => {
    if (hearing) return endTarget()
    setPlaying(false)
    stopTarget.current = audition(stateOf(puzzleCells(pz), pz.tempo, false), 4, 'built-in')
    setHearing(true)
    targetTimer.current = window.setTimeout(() => setHearing(false), (4 * 4 * 60000) / pz.tempo + 200)
  }
  const playMine = () => { endTarget(); setPlaying(!playing) }

  const toggle = (pitch: number, step: number) => {
    if (mine.over) return
    const on = cells.some(c => c[0] === pitch && c[1] === step)
    if (!on) engine?.preview('drums', 0, pitch)
    save({ cells: on ? cells.filter(c => !(c[0] === pitch && c[1] === step)) : [...cells, [pitch, step]] })
  }

  const [last, setLast] = useState<PartResult[] | null>(null)
  const check = () => {
    if (mine.over) return
    const result = grade(cells, pz), marks = result.map(r => r.mark).join('')
    const rows = [...mine.rows, marks], win = solved(marks), over = win || rows.length >= MAX_TRIES
    save({ rows, over })
    setLast(result)
    markActive()
    if (win) {
      update(x => ({ ...x, xp: x.xp + DAILY_XP }))
      if (getProgress().sfx) rewardSound('lesson')
      toast('xp', t('You rebuilt the beat.'), `+${DAILY_XP} XP`)
    }
  }

  // Stuck: end today's beat early. The pads then show the solution, as after six wrong checks.
  const reveal = async () => {
    if (mine.over || !(await ask(t('Show the solution? Today’s beat ends, and it gives no XP.'), t('Show it'), false))) return
    endTarget()
    save({ over: true })
  }

  const streak = streakNow(p.streak, today)
  const share = () => shareOrCopy({
    text: shareText({ title: t('Clipdrill daily beat'), n: pz.n, rows: mine.rows, won, streak: streak > 1 ? fill(t('{n}-day streak'), { n: streak }) : '', url: `${location.origin}/#/daily` }),
  }, t('Result copied. Paste it anywhere.'))

  const mood: Mood = won ? 'happy' : mine.over || (last && !won) ? 'puzzled' : !mine.rows.length && atRisk(p.streak, today) ? 'sleep' : 'idle'
  const say = won ? fill(t('Solved in {n} of {max}.'), { n: mine.rows.length, max: MAX_TRIES })
    : mine.over ? t('Not this time. The pads show the beat now. Press Play and listen.')
    : mood === 'sleep' ? t('Your streak ends at midnight. One check keeps it.')
    : mine.rows.length ? t('Green: that part is right. Yellow: some of it. Grey: none of it.')
    : t('Hear the beat. Tap it into the pads. Then check.')
  const partName = (i: number) => (i === 1 ? t('Backbeat') : PARTS[i])

  return (
    <div className="page-pad daily">
      <header className="daily-head">
        <span className="tag">{fill(t('DAILY BEAT #{n}'), { n: pz.n })}</span>
        <h1>{t('Rebuild today’s beat by ear.')}</h1>
        <p>{t('One bar, five drums, six checks. A new beat every day at midnight. Free, no sign-up, works on a phone.')}</p>
      </header>

      <div className="daily-host">
        <Crew id={p.avatar || 'metro'} mood={mood} size={72} />
        <p className="daily-say" aria-live="polite">{say}</p>
      </div>

      <div className="machine daily-machine">
        <div className="machine-top">
          <span className="machine-brand">#{pz.n}</span>
          <span className="machine-lcd">{playing && head >= 0 ? `▶ ${Math.floor(head / 4) + 1}.${(head % 4) + 1}` : hearing ? `▶ ${t('TARGET')}` : '■ STOP'}<small>{pz.tempo} BPM · {Math.min(mine.rows.length + (mine.over ? 0 : 1), MAX_TRIES)}/{MAX_TRIES}</small></span>
        </div>
        <div className="machine-grid">
          {DRUM_ROWS.map(r => (
            <div key={r.pitch} className="machine-row daily-row">
              <span className="machine-name">{r.name}</span>
              {Array.from({ length: 16 }, (_, step) => {
                const on = cells.some(c => c[0] === r.pitch && c[1] === step)
                return <button key={step} aria-label={`${r.name} ${t('step')} ${step + 1}`} aria-pressed={on} disabled={mine.over}
                  className={`mpad ${on ? 'on' : ''} ${step === head ? 'head' : ''} ${step % 4 === 0 ? 'beat' : ''}`} onClick={() => toggle(r.pitch, step)} />
              })}
            </div>
          ))}
        </div>
        <div className="machine-bottom daily-actions">
          <button className={`machine-play ${hearing ? 'on' : ''}`} onClick={hear}>{hearing ? `■ ${t('Stop')}` : `▶ ${t('Hear the beat')}`}</button>
          <button className={`machine-play ghost ${playing ? 'on' : ''}`} onClick={playMine}>{playing ? `■ ${t('Stop')}` : `▶ ${t('Play mine')}`}</button>
          {!mine.over && <button className="btn btn-signal daily-check" onClick={check} disabled={!cells.length}>{t('Check')}</button>}
        </div>
      </div>

      {mine.rows.length > 0 && (
        <div className="daily-result">
          <ol className="daily-grid" aria-label={t('Your checks')}>
            {mine.rows.map((row, i) => (
              <li key={i}>{[...row].map((m, j) => <i key={j} className={`sq ${m}`} title={partName(j)} />)}</li>
            ))}
          </ol>
          {last && !mine.over && (
            <ul className="daily-parts">
              {last.map((r, i) => (
                <li key={i}><i className={`sq ${r.mark}`} aria-hidden /> <b>{partName(i)}</b> {fill(t('{right} of {total} right'), { right: r.right, total: r.total })}{r.extra ? ` · ${fill(t('{n} extra'), { n: r.extra })}` : ''}{r.sound ? ` · ${t('right steps, wrong sound')}` : ''}</li>
              ))}
            </ul>
          )}
          {!mine.over && <button className="daily-reveal" onClick={reveal}>{t('Stuck? Show the solution')}</button>}
          {mine.over && (
            <div className="daily-done">
              <button className="btn btn-signal" onClick={share}>{t('Share your result')}</button>
              {streak > 0 && <span className="daily-streak">{fill(t('{n}-day streak'), { n: streak })}</span>}
              <span className="daily-next">{fill(t('Next beat in {h} h {m} min'), { h: Math.floor(left / 60), m: left % 60 })}</span>
            </div>
          )}
        </div>
      )}

      <aside className="daily-learn">
        <b>{t('Want to make beats like this one?')}</b>
        <p>{t('The course teaches it step by step in a simulator of Ableton Live. The first two modules are free.')}</p>
        <a className="btn btn-ink" href={`#/lesson/${LESSONS[0].id}`}>{t('Start the first lesson')}</a>
      </aside>
    </div>
  )
}
