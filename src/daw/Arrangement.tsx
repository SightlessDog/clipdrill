import { useRef } from 'react'
import { PARAMS } from './Devices.tsx'
import { STEPS_PER_BAR, arrangementRange, selectedTrack, controlNorm, isKit, pitchRows, type ArrClip, type DawState, type Dispatch, type Kind, type Point } from './model.ts'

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
const barsShown = (s: DawState) => Math.max(16, Math.ceil((Math.max(s.loopStart + s.loopLen, ...s.arr.flat().map(c => c.start + c.len)) / STEPS_PER_BAR + 4) / 4) * 4)

/**
 * Arrangement View: time runs left to right, tracks are stacked, track names sit on the right, as in Live.
 * ponytail: clips and the insert marker snap to bars, and clips stay on their track. No time selection, no automation.
 */
export function Arrangement({ state, dispatch, at }: { state: DawState; dispatch: Dispatch; at: number }) {
  const range = arrangementRange(state)
  const bars = barsShown(state), total = bars * STEPS_PER_BAR
  const pct = (steps: number) => `${(steps / total) * 100}%`
  const lanes = useRef<HTMLDivElement>(null)
  const stepAt = (clientX: number, el: HTMLElement) => { const r = el.getBoundingClientRect(); return ((clientX - r.left) / r.width) * total }
  const head = state.playing ? at : -1
  return (
    <div className={`arrangement ${state.autoMode ? 'auto-on' : ''}`} style={{ '--bars': bars } as React.CSSProperties}>
      <div className="arr-scroll">
        <div className="arr-time" ref={lanes} style={{ minWidth: bars * 44 }}>
          <LoopBrace state={state} dispatch={dispatch} left={pct(state.loopStart)} width={pct(state.loopLen)} stepsOf={dx => (dx / lanes.current!.getBoundingClientRect().width) * total} />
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
                <ArrBlock key={`${c.start}-${i}`} c={c} kind={tr.kind} sel={!!range?.includes(t, c)} id={`arr-clip-${t}-${i}`}
                  left={pct(c.start)} width={pct(c.len)}
                  onPick={extend => dispatch({ type: 'arrSelect', t, i, extend })}
                  onDrag={dx => dispatch({ type: 'arrMove', t, i, start: c.start + (dx / lanes.current!.getBoundingClientRect().width) * total })} />
              ))}
              {state.autoMode && <Envelope pts={state.auto[t][state.autoShow[t]] ?? []} rest={controlNorm(state, t, state.autoShow[t])} total={total} bars={bars} t={t}
                onInsert={step => dispatch({ type: 'insert', step })}
                send={a => dispatch({ ...a, t, id: state.autoShow[t] })} />}
            </div>
          ))}
          <span className="arr-insert" style={{ left: pct(state.insert) }} aria-hidden />
          {head >= 0 && head < total && <span className="arr-head" style={{ left: pct(head) }} aria-hidden />}
        </div>
      </div>
      <div className="arr-names">
        <div className="arr-corner">
          <button className={`auto-mode ${state.autoMode ? 'on' : ''}`} data-t="auto-mode" aria-pressed={state.autoMode} aria-label="Automation Mode" title="Automation Mode (A): show and edit automation envelopes" onClick={() => dispatch({ type: 'autoMode' })}>
            <svg viewBox="0 0 14 12" width="13" height="11" aria-hidden><path d="M1 10L5 3l4 5 4-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <BackToArr state={state} dispatch={dispatch} />
        </div>
        {state.tracks.map((tr, t) => (
          <div key={t} className={`arr-name ${selectedTrack(state.sel, t) ? 'sel' : ''}`} style={{ '--tc': tr.color } as React.CSSProperties}>
            <button data-t={`arr-track-${t}`} title="Select track: the Devices panel shows its effects" onClick={e => dispatch({ type: 'select', t, s: state.sel?.s ?? 0, track: true, extend: e.shiftKey })}>{tr.name}</button>
            {/* Live has a device chooser and a control chooser; one list does both here. */}
            {state.autoMode && (
              <select data-t={`auto-show-${t}`} aria-label={`${tr.name}: automated control shown`} title="The control whose envelope this track shows" value={state.autoShow[t]} onChange={e => dispatch({ type: 'autoShow', t, id: e.target.value })}>
                <option value="volume">Mixer: Track Volume</option>
                {tr.devices.flatMap(d => PARAMS[d.type].map(p => <option key={`${d.id}:${p.key}`} value={`${d.id}:${p.key}`}>{d.type}: {p.label}</option>))}
              </select>
            )}
          </div>
        ))}
      </div>
      {!state.arr.flat().length && <p className="arr-note">The Arrangement is empty. Go to Session View (<kbd>Tab</kbd>), press the Arrangement Record button and launch scenes: they are written here.</p>}
    </div>
  )
}

/**
 * The Arrangement's loop brace (manual, Arrangement View, "The Arrangement Loop"): "dragging from the left or right edge
 * adjusts the loop start/end points, while dragging the brace bar horizontally moves the loop without changing its
 * length", and a click selects it. It has its own row above the bar numbers, so a click on it never starts playback.
 * ponytail: snaps to bars. No context menu (Live's has Set Song Start Time Here).
 */
function LoopBrace({ state, dispatch, left, width, stepsOf }: { state: DawState; dispatch: Dispatch; left: string; width: string; stepsOf: (dx: number) => number }) {
  const drag = useRef<{ x: number; start: number; len: number; part: string } | null>(null)
  const bar = (n: number) => n / STEPS_PER_BAR
  return (
    <div className="arr-loop-row">
      <div className={`arr-loop ${state.loop ? 'on' : ''} ${state.braceSel ? 'sel' : ''}`} data-t="arr-loop" role="button" tabIndex={-1} style={{ left, width }}
        aria-label={`Loop brace, from bar ${bar(state.loopStart) + 1}, ${bar(state.loopLen)} ${state.loopLen > STEPS_PER_BAR ? 'bars' : 'bar'} long, loop ${state.loop ? 'on' : 'off'}`}
        title="Loop brace: click to select · drag to move · drag an end to change the length · with it selected, the arrow keys move it"
        onPointerDown={e => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, start: state.loopStart, len: state.loopLen, part: (e.target as HTMLElement).dataset.part ?? '' }
          dispatch({ type: 'loopSelect' })
        }}
        onPointerMove={e => {
          const d = drag.current
          if (!d) return
          const by = Math.round(stepsOf(e.clientX - d.x) / STEPS_PER_BAR) * STEPS_PER_BAR, end = d.start + d.len
          // The other end stays where it is; the brace keeps at least one bar.
          const start = d.part === 'start' ? Math.max(0, Math.min(end - STEPS_PER_BAR, d.start + by)) : d.part === 'end' ? d.start : Math.max(0, d.start + by)
          dispatch({ type: 'loopSet', start, len: d.part === 'start' ? end - start : d.part === 'end' ? Math.max(STEPS_PER_BAR, d.len + by) : d.len })
        }}
        onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
        <i data-t="arr-loop-start" data-part="start" /><i data-t="arr-loop-end" data-part="end" />
      </div>
    </div>
  )
}

/** One control's automation envelope over a track (manual: "Drawing and Editing Automation"). */
function Envelope({ pts, rest, total, bars, t, send, onInsert }: {
  pts: Point[]; rest: number; total: number; bars: number; t: number; onInsert: (step: number) => void
  send: (a: { type: 'autoPoint'; step: number; v: number } | { type: 'autoMove'; i: number; step: number; v: number } | { type: 'autoDelete'; i: number }) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ i: number; moved: boolean; x: number; y: number } | null>(null)
  const where = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect()
    return { step: ((e.clientX - r.left) / r.width) * total, v: 1 - (e.clientY - r.top) / r.height }
  }
  const x = (step: number) => (step / total) * 100, y = (v: number) => (1 - v) * 100
  // Flat before the first and after the last breakpoint; without breakpoints, the control's own value.
  const line = pts.length ? [[0, pts[0].v], ...pts.map(p => [p.step, p.v]), [total, pts[pts.length - 1].v]] : [[0, rest], [total, rest]]
  return (
    <div className="auto" ref={box} data-t={`auto-lane-${t}`} title="Double-click: new breakpoint · drag a breakpoint to move it · click a breakpoint to delete it"
      onClick={e => { if (e.target === e.currentTarget) onInsert(Math.floor(where(e).step / STEPS_PER_BAR) * STEPS_PER_BAR) }}
      onDoubleClick={e => { if (e.target === e.currentTarget) send({ type: 'autoPoint', ...where(e) }) }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <polyline points={line.map(([s, v]) => `${x(s)},${y(v)}`).join(' ')} className={pts.length ? '' : 'idle'} />
      </svg>
      {/* Places the lesson guide can point at: the bottom and the top of every bar line. */}
      {Array.from({ length: bars }, (_, b) => ['lo', 'hi'].map(k => <i key={`${b}${k}`} data-t={`auto-${t}-${b + 1}-${k}`} style={{ left: `${x(b * STEPS_PER_BAR)}%`, top: k === 'lo' ? '88%' : '12%' }} />))}
      {pts.map((p, i) => (
        <b key={i} role="button" aria-label={`Breakpoint, bar ${Math.floor(p.step / STEPS_PER_BAR) + 1}, ${Math.round(p.v * 100)} %`} style={{ left: `${x(p.step)}%`, top: `${y(p.v)}%` }}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { i, moved: false, x: e.clientX, y: e.clientY } }}
          onPointerMove={e => {
            const d = drag.current
            if (!d || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4)) return
            d.moved = true
            // Stay between the neighbours, so the breakpoint keeps its place in the line.
            const w = where(e), lo = (pts[i - 1]?.step ?? -4) + 4, hi = (pts[i + 1]?.step ?? total + 4) - 4
            send({ type: 'autoMove', i, step: Math.max(lo, Math.min(hi, w.step)), v: w.v })
          }}
          onPointerUp={() => { if (drag.current && !drag.current.moved) send({ type: 'autoDelete', i }); drag.current = null }} />
      ))}
    </div>
  )
}

function ArrBlock({ c, kind, sel, id, left, width, onPick, onDrag }: { c: ArrClip; kind: Kind; sel: boolean; id: string; left: string; width: string; onPick: (extend: boolean) => void; onDrag: (dx: number) => void }) {
  const from = useRef<number | null>(null)
  let rows = pitchRows(kind)
  if (!isKit(kind) && c.clip.notes.length) {
    const ps = c.clip.notes.map(x => x.pitch), hi = Math.max(...ps), lo = Math.min(Math.min(...ps), hi - 11)
    rows = rows.filter(r => r.pitch >= lo && r.pitch <= hi)
  }
  const loop = c.clip.bars * STEPS_PER_BAR
  return (
    <div className={`arr-clip ${sel ? 'sel' : ''}`} data-t={id} role="button" tabIndex={-1} aria-label={`${c.clip.name}, bar ${c.start / STEPS_PER_BAR + 1}`} style={{ left, width }}
      aria-pressed={sel} title="Click to select · Shift-click for a range · drag to move · Delete removes · Cmd/Ctrl+D duplicates"
      onPointerDown={e => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = e.clientX; if (e.shiftKey || !sel) onPick(e.shiftKey) }}
      onPointerUp={e => {
        if (from.current === null) return
        if (Math.abs(e.clientX - from.current) > 6) onDrag(e.clientX - from.current)
        else if (!e.shiftKey && sel) onPick(false)
        from.current = null
      }}>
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
