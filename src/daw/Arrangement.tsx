import { useRef } from 'react'
import { STEPS_PER_BAR, pitchRows, type ArrClip, type DawState, type Dispatch, type Kind } from './model.ts'

/** Lit while a track follows the Session instead of the Arrangement (manual, Session View: "Recording Sessions into the Arrangement"). */
export function BackToArr({ state, dispatch }: { state: DawState; dispatch: Dispatch }) {
  const lit = state.over.some(Boolean)
  return (
    <button className={`back-arr ${lit ? 'on' : ''}`} data-t="back-arr" aria-label="Back to Arrangement" aria-pressed={lit}
      title="Back to Arrangement: the tracks play the Arrangement again, not the Session clips" onClick={() => dispatch({ type: 'backToArr' })}>
      <svg viewBox="0 0 14 12" width="13" height="11" aria-hidden><path d="M5 1h8M5 6h8M5 11h8M1 3.5L3.5 6 1 8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  )
}

/** The song's length shown: at least 16 bars, always some empty bars after the last clip. */
const barsShown = (s: DawState) => Math.max(16, Math.ceil((Math.max(0, ...s.arr.flat().map(c => c.start + c.len)) / STEPS_PER_BAR + 4) / 4) * 4)

/**
 * Arrangement View: time runs left to right, tracks are stacked, track names sit on the right, as in Live.
 * ponytail: clips and the insert marker snap to bars, and clips stay on their track. No time selection, no automation.
 */
export function Arrangement({ state, dispatch, pos }: { state: DawState; dispatch: Dispatch; pos: number }) {
  const bars = barsShown(state), total = bars * STEPS_PER_BAR
  const pct = (steps: number) => `${(steps / total) * 100}%`
  const lanes = useRef<HTMLDivElement>(null)
  const stepAt = (clientX: number, el: HTMLElement) => { const r = el.getBoundingClientRect(); return ((clientX - r.left) / r.width) * total }
  const head = state.playing && pos >= 0 ? state.insert + pos : -1
  return (
    <div className="arrangement" style={{ '--bars': bars } as React.CSSProperties}>
      <div className="arr-scroll">
        <div className="arr-time" ref={lanes} style={{ minWidth: bars * 44 }}>
          {/* Scrub area: "Clicking anywhere in the scrub area launches playback from that point." */}
          <div className="arr-ruler" title="Click a bar to play from there">
            {Array.from({ length: bars }, (_, i) => (
              <button key={i} data-t={`arr-bar-${i + 1}`} onClick={() => { dispatch({ type: 'insert', step: i * STEPS_PER_BAR }); if (!state.playing) dispatch({ type: 'togglePlay' }) }}>{i + 1}</button>
            ))}
          </div>
          {state.tracks.map((tr, t) => (
            <div key={t} className="arr-lane" data-t={`arr-lane-${t}`} style={{ '--tc': tr.color } as React.CSSProperties}
              title="Click to set the insert marker: playback starts there"
              onClick={e => { if (e.target === e.currentTarget) dispatch({ type: 'insert', step: Math.floor(stepAt(e.clientX, e.currentTarget) / STEPS_PER_BAR) * STEPS_PER_BAR }) }}>
              {state.arr[t].map((c, i) => (
                <ArrBlock key={`${c.start}-${i}`} c={c} kind={tr.kind} sel={state.arrSel?.t === t && state.arrSel.i === i} id={`arr-clip-${t}-${i}`}
                  left={pct(c.start)} width={pct(c.len)}
                  onPick={() => dispatch({ type: 'arrSelect', t, i })}
                  onDrag={dx => dispatch({ type: 'arrMove', t, i, start: c.start + (dx / lanes.current!.getBoundingClientRect().width) * total })} />
              ))}
            </div>
          ))}
          <span className="arr-insert" style={{ left: pct(state.insert) }} aria-hidden />
          {head >= 0 && head < total && <span className="arr-head" style={{ left: pct(head) }} aria-hidden />}
        </div>
      </div>
      <div className="arr-names">
        <div className="arr-corner"><BackToArr state={state} dispatch={dispatch} /></div>
        {state.tracks.map((tr, t) => <div key={t} className="arr-name" style={{ '--tc': tr.color } as React.CSSProperties}>{tr.name}</div>)}
      </div>
      {!state.arr.flat().length && <p className="arr-note">The Arrangement is empty. Go to Session View (<kbd>Tab</kbd>), press the Arrangement Record button and launch scenes: they are written here.</p>}
    </div>
  )
}

function ArrBlock({ c, kind, sel, id, left, width, onPick, onDrag }: { c: ArrClip; kind: Kind; sel: boolean; id: string; left: string; width: string; onPick: () => void; onDrag: (dx: number) => void }) {
  const from = useRef<number | null>(null)
  let rows = pitchRows(kind)
  if (kind !== 'drums' && c.clip.notes.length) {
    const ps = c.clip.notes.map(x => x.pitch), hi = Math.max(...ps), lo = Math.min(Math.min(...ps), hi - 11)
    rows = rows.filter(r => r.pitch >= lo && r.pitch <= hi)
  }
  const loop = c.clip.bars * STEPS_PER_BAR
  return (
    <div className={`arr-clip ${sel ? 'sel' : ''}`} data-t={id} role="button" tabIndex={-1} aria-label={`${c.clip.name}, bar ${c.start / STEPS_PER_BAR + 1}`} style={{ left, width }}
      title="Click to select · drag to move · Delete removes · Cmd/Ctrl+D duplicates"
      onPointerDown={e => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = e.clientX; onPick() }}
      onPointerUp={e => { if (from.current !== null && Math.abs(e.clientX - from.current) > 6) onDrag(e.clientX - from.current); from.current = null }}>
      <span className="arr-clip-name">{c.clip.name}</span>
      <svg viewBox={`0 0 ${c.len} ${rows.length}`} preserveAspectRatio="none" aria-hidden>
        {Array.from({ length: Math.ceil(c.len / loop) }, (_, rep) => c.clip.notes.map((x, i) => {
          const r = rows.findIndex(y => y.pitch === x.pitch), at = rep * loop + x.step
          return r < 0 || at >= c.len ? null : <rect key={`${rep}-${i}`} x={at} y={r} width={Math.max(0.8, Math.min(x.len, c.len - at) - 0.2)} height={0.8} />
        }))}
      </svg>
    </div>
  )
}
