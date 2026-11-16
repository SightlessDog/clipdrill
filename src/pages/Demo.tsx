// Internal preview, not linked from the site: the "target song" for a song-based curriculum, played on today's engine
// (3 tracks, synthesized sounds, 3 effects) so its sound can be judged before any curriculum work. Open #/demo.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Daw } from '../daw/Daw.tsx'
import { audio } from '../daw/audio.ts'
import { CLAP, HAT, KICK, OPEN_HAT, SNARE, initialState, reduce, type Action, type Clip, type DawState, type Dispatch, type Note } from '../daw/model.ts'

const TEMPO = 122
const n = (pitch: number, step: number, len = 1, vel = 100): Note => ({ pitch, step, len, vel })
/** Four bars from a function of the bar number. */
const bars4 = (name: string, bar: (b: number) => Note[]): Clip =>
  ({ name, bars: 4, notes: [0, 1, 2, 3].flatMap(b => bar(b).map(x => ({ ...x, step: x.step + b * 16 }))) })

// ---- drums ----
const kick = () => [0, 4, 8, 12].map(s => n(KICK, s, 1, 112))
const clap = () => [4, 12].map(s => n(CLAP, s, 1, 76))
const hats = (b: number, vel = 1) => [
  ...[2, 6, 10].map(s => n(HAT, s, 1, 84 * vel)),
  b % 2 ? n(OPEN_HAT, 14, 1, 54 * vel) : n(HAT, 14, 1, 80 * vel),
  ...[[5, 36], [9, 28], [11, 40], [15, 32]].map(([s, v]) => n(HAT, s, 1, v * vel)),
]
// Quiet snare hits between the beats stand in for hand percussion.
const ghosts = (b: number) => (b % 2 ? [n(SNARE, 3, 1, 30), n(SNARE, 10, 1, 40)] : [n(SNARE, 7, 1, 34)])
const fill = (b: number) => (b === 3 ? [n(SNARE, 13, 1, 46), n(SNARE, 15, 1, 62)] : [])
const D_INTRO = bars4('Perc', b => [...hats(b, 0.8), ...ghosts(b)])
const D_GROOVE = bars4('Groove', b => [...kick(), ...hats(b), ...ghosts(b)])
const D_FULL = bars4('Full', b => [...kick(), ...clap(), ...hats(b), ...ghosts(b), ...fill(b)])
const D_BREAK = bars4('Air', b => [n(HAT, 6, 1, 30), n(HAT, 14, 1, 36), ...(b === 3 ? [n(OPEN_HAT, 14, 1, 50), ...fill(b)] : [])])
const D_OUTRO = bars4('Out', b => [...kick(), ...hats(b, 0.85)])

// ---- harmony: A minor, one chord per bar: Am7, Fmaj7, Cmaj7, Gadd9 ----
const ROOTS = [33, 29, 36, 31]
const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 60, 64], [55, 57, 59, 62]]

// Bass sits between the kicks, so the two never mask each other (the engine has no sidechain).
const B_SIMPLE = bars4('Bass', b => [n(ROOTS[b], 2, 3, 96), n(ROOTS[b], 10, 3, 92)])
const B_FULL = bars4('Bass roll', b => [
  n(ROOTS[b], 2, 2, 100), n(ROOTS[b], 6, 1, 92), n(ROOTS[b] + 12, 7, 1, 58), n(ROOTS[b], 10, 2, 100), n(ROOTS[b], 14, 2, 88),
])

const pad = (b: number, vel: number) => CHORDS[b].map(p => n(p, 0, 15, vel))
const PLUCK: [step: number, tone: number, vel: number][] = [[0, 0, 90], [3, 1, 58], [6, 2, 76], [9, 3, 60], [12, 2, 84], [14, 1, 54]]
const pluck = (b: number, vel = 1, only = PLUCK) => only.map(([s, i, v]) => n(CHORDS[b][i] + 12, s, 1, v * vel))
const MELODY: [pitch: number, step: number, len: number][][] = [
  [[76, 0, 6], [79, 8, 4], [76, 12, 4]],
  [[74, 0, 6], [72, 8, 8]],
  [[76, 0, 6], [79, 6, 2], [81, 8, 6], [79, 14, 2]],
  [[74, 0, 10], [71, 12, 4]],
]
const melody = (b: number) => MELODY[b].map(([p, s, l]) => n(p, s, l, 86))
const K_PAD = bars4('Pad', b => pad(b, 54))
const K_PLUCK = bars4('Pluck', b => [...pad(b, 42), ...pluck(b)])
const K_BREAK = bars4('Theme', b => [...pad(b, 50), ...melody(b)])
const K_DROP = bars4('Theme + pluck', b => [...pad(b, 38), ...pluck(b, 0.8), ...melody(b)])
const K_OUTRO = bars4('Pad out', b => [...pad(b, 50), ...pluck(b, 0.7, [PLUCK[0], PLUCK[2]])])

// One scene per song section, top to bottom, as a learner would build it in the Session grid.
const SECTIONS: { name: string; bars: number; clips: (Clip | null)[] }[] = [
  { name: 'Intro', bars: 8, clips: [D_INTRO, null, K_PAD] },
  { name: 'Groove', bars: 8, clips: [D_GROOVE, B_SIMPLE, K_PAD] },
  { name: 'Pluck', bars: 8, clips: [D_FULL, B_FULL, K_PLUCK] },
  { name: 'Break', bars: 8, clips: [D_BREAK, null, K_BREAK] },
  { name: 'Drop', bars: 16, clips: [D_FULL, B_FULL, K_DROP] },
  { name: 'Outro', bars: 8, clips: [D_OUTRO, B_SIMPLE, K_OUTRO] },
]
const STARTS = SECTIONS.map((_, i) => SECTIONS.slice(0, i).reduce((a, s) => a + s.bars, 0))
const TOTAL = STARTS[STARTS.length - 1] + SECTIONS[SECTIONS.length - 1].bars
const sectionAt = (bar: number) => Math.max(0, STARTS.filter(s => s <= bar).length - 1)

const FILTER = 9001
/** Cutoff of the filter on the keys, per bar: closed in the intro, opening through the break, closing in the outro. */
function cutoff(bar: number) {
  const i = sectionAt(bar), x = (bar - STARTS[i]) / SECTIONS[i].bars
  const sweep = (a: number, b: number) => a * (b / a) ** x
  return [sweep(450, 3500), sweep(3500, 9000), 12000, sweep(900, 15000), 18000, sweep(18000, 600)][i]
}

function song(): DawState {
  const s = initialState()
  SECTIONS.forEach((sec, slot) => sec.clips.forEach((c, t) => { s.tracks[t].clips[slot] = c && structuredClone(c) }))
  const [drums, bass, keys] = s.tracks
  // Levels leave headroom: the engine has no limiter on the master.
  drums.volume = -4; bass.volume = -6; keys.volume = -6; keys.pan = 6
  drums.devices = [{ id: 9000, type: 'Compressor', on: true, p: { threshold: -18, ratio: 3 } }]
  keys.devices = [
    { id: FILTER, type: 'Auto Filter', on: true, p: { freq: cutoff(0), res: 0.12 } },
    { id: 9002, type: 'Reverb', on: true, p: { decay: 3.6, mix: 0.34 } },
  ]
  return { ...s, tempo: TEMPO, sel: { t: 2, s: 4 }, detail: 'clip' }
}

/** What happens at which 16th step. The engine schedules one step ahead, so each change is sent half a step
 *  before the end of a bar: the last step of that bar is already scheduled, the first of the next is not. */
function timeline(): { at: number; act: Action }[] {
  const list: { at: number; act: Action }[] = []
  for (let bar = 1; bar < TOTAL; bar++) {
    const at = bar * 16 - 0.5
    if (STARTS.includes(bar)) list.push({ at, act: { type: 'scene', s: STARTS.indexOf(bar) } })
    list.push({ at, act: { type: 'param', t: 2, id: FILTER, key: 'freq', value: cutoff(bar) } })
  }
  list.push({ at: TOTAL * 16 - 0.5, act: { type: 'stop' } })
  return list
}

const clock = (bars: number) => { const s = Math.round((bars * 4 * 60) / TEMPO); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

export function Demo() {
  const [state, raw] = useReducer(reduce, undefined, song)
  const dispatch: Dispatch = useCallback((a, via) => raw({ ...a, via }), [])
  const [bar, setBar] = useState(-1) // -1: not playing
  const timer = useRef(0)
  useEffect(() => () => clearInterval(timer.current), [])

  const stop = () => { clearInterval(timer.current); setBar(-1); dispatch({ type: 'stop' }) }
  const play = () => {
    clearInterval(timer.current)
    dispatch({ type: 'load', state: song() })
    dispatch({ type: 'scene', s: 0 })
    const c = audio(), stepDur = 60 / TEMPO / 4, queue = timeline()
    // The engine starts 60 ms after its next 25 ms tick.
    const t0 = c.currentTime + 0.08
    setBar(0)
    timer.current = window.setInterval(() => {
      const pos = (c.currentTime - t0) / stepDur
      while (queue.length && pos >= queue[0].at) dispatch(queue.shift()!.act)
      if (!queue.length) { clearInterval(timer.current); return setBar(-1) }
      setBar(Math.max(0, Math.floor(pos / 16)))
    }, 20)
  }

  const now = bar < 0 ? -1 : sectionAt(bar)
  return (
    <div className="player demo">
      <div className="demo-bar">
        <button className="btn btn-signal" onClick={bar < 0 ? play : stop}>{bar < 0 ? '▶ Play the song' : '■ Stop'}</button>
        <ol className="demo-sections">
          {SECTIONS.map((s, i) => <li key={s.name} className={i === now ? 'now' : ''} style={{ flexGrow: s.bars }}>{s.name}<small>{clock(STARTS[i])}</small></li>)}
        </ol>
        <span className="demo-pos">{bar < 0 ? `${TOTAL} bars · ${clock(TOTAL)} · ${TEMPO} BPM` : `bar ${bar + 1} / ${TOTAL}`}</span>
      </div>
      <section className="stage"><Daw state={state} dispatch={dispatch} /></section>
    </div>
  )
}
