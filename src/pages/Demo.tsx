// Internal preview, not linked from the site: the reference song of the course's music, played from the Arrangement
// with automation and sidechain, so its sound can be judged by ear. Open #/demo on the dev server.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Daw } from '../daw/Daw.tsx'
import { audio } from '../daw/audio.ts'
import { reduce, type Dispatch } from '../daw/model.ts'
import { SECTIONS, TEMPO, TOTAL, demoSong } from './demo-song.ts'

const STARTS = SECTIONS.map((_, i) => SECTIONS.slice(0, i).reduce((a, s) => a + s.bars, 0))
const sectionAt = (bar: number) => Math.max(0, STARTS.filter(s => s <= bar).length - 1)
const clock = (bars: number) => { const s = Math.round((bars * 4 * 60) / TEMPO); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

export function Demo() {
  const [state, raw] = useReducer(reduce, undefined, demoSong)
  const dispatch: Dispatch = useCallback((a, via) => raw({ ...a, via }), [])
  const [bar, setBar] = useState(-1) // -1: not playing
  const timer = useRef(0)
  useEffect(() => () => clearInterval(timer.current), [])

  const stop = () => { clearInterval(timer.current); setBar(-1); dispatch({ type: 'stop' }) }
  const play = () => {
    clearInterval(timer.current)
    dispatch({ type: 'load', state: demoSong() })
    dispatch({ type: 'togglePlay' })
    // The engine starts 60 ms after its next 25 ms tick. The song plays from the Arrangement; this clock only shows the bar and stops at the end.
    const c = audio(), stepDur = 60 / TEMPO / 4, t0 = c.currentTime + 0.08
    setBar(0)
    timer.current = window.setInterval(() => {
      const at = Math.floor((c.currentTime - t0) / stepDur / 16)
      if (at >= TOTAL + 1) return stop() // one more bar for the last chord and the echoes
      setBar(Math.max(0, at))
    }, 50)
  }

  const now = bar < 0 ? -1 : sectionAt(Math.min(bar, TOTAL - 1))
  return (
    <div className="player demo">
      <div className="demo-bar">
        <button className="btn btn-signal" onClick={bar < 0 ? play : stop}>{bar < 0 ? '▶ Play the song' : '■ Stop'}</button>
        <ol className="demo-sections">
          {SECTIONS.map((s, i) => <li key={s.name} className={i === now ? 'now' : ''} style={{ flexGrow: s.bars }}>{s.name}<small>{clock(STARTS[i])}</small></li>)}
        </ol>
        <span className="demo-pos">{bar < 0 ? `${TOTAL} bars · ${clock(TOTAL)} · ${TEMPO} BPM` : `bar ${Math.min(bar, TOTAL - 1) + 1} / ${TOTAL}`}</span>
      </div>
      <section className="stage"><Daw state={state} dispatch={dispatch} /></section>
    </div>
  )
}
