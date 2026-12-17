import { useEffect, useRef, useState } from 'react'
import { Engine, type InstrumentMode } from './audio.ts'
import type { DawState } from './model.ts'

/** Engine bound to the latest state; also exposes the playhead step and the song position `at` (re-renders only when a step changes). */
export function useEngine(state: DawState, instruments: InstrumentMode = 'auto') {
  const ref = useRef(state)
  ref.current = state
  const [engine, setEngine] = useState<Engine | null>(null)
  const [pos, setPos] = useState(-1)
  const [at, setAt] = useState(-1)
  useEffect(() => {
    const e = new Engine(() => ref.current, instruments)
    setEngine(e)
    return () => e.dispose()
  }, [instruments])
  useEffect(() => { engine?.sync(state) }, [engine, state])
  useEffect(() => {
    if (!engine) return
    const e = engine
    if (!state.playing) {
      setPos(e.position()); setAt(e.song())
      return
    }
    let raf = 0
    const loop = () => { setPos(e.position()); setAt(e.song()); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [engine, state.playing, state.insert])
  return { engine, pos, at }
}
