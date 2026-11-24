import { useLayoutEffect, useRef, useState } from 'react'
import { STEPS_PER_BAR, homePitch, isKit, pitchRows, type DawState, type Dispatch } from './model.ts'

const EDGE = 5 // px at each end of a note that grab its edge; mirrored in .cell.on::before/::after (styles.css)

/** `mark`: the insert marker in steps, where Paste lands; `onMark` moves it (a click in the grid, as in Live). */
export function ClipEditor({ state, dispatch, pos, nameInput, onPreview, mark, onMark }: {
  state: DawState; dispatch: Dispatch; pos: number; mark: number; onMark: (step: number) => void
  nameInput: React.RefObject<HTMLInputElement | null>; onPreview: (pitch: number) => void
}) {
  const sel = state.sel!
  const tr = state.tracks[sel.t]
  const clip = tr.clips[sel.s]!
  const rows = pitchRows(tr.kind)
  const total = clip.bars * STEPS_PER_BAR
  const playing = state.playing && state.playingSlot[sel.t] === sel.s && pos >= 0
  const head = playing ? pos % total : -1
  const picked = state.selNotes.map(i => clip.notes[i]).filter(Boolean)
  const velDrag = useRef<HTMLElement | null>(null)
  const roll = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const live = useRef({ clip, sel: state.selNotes })
  live.current = { clip, sel: state.selNotes }
  // Mouse gestures in the note grid, as in Live's MIDI Note Editor (manual: Editing MIDI, "Selecting Notes and Timeline").
  const dragged = useRef(false) // a rectangle was drawn during this press, so the release is not a plain click
  const [marquee, setMarquee] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  // The focused cell. When it is part of a note, the focus ring is drawn around the whole note (styles.css: .cell.foc).
  const [foc, setFoc] = useState<{ r: number; c: number } | null>(null)
  // Grid geometry from the first cell, so a pointer position maps to a row and step even outside the cells
  // (the empty area under the rows, or beyond the editor's edge while dragging).
  const geom = () => {
    const first = inner.current?.querySelector<HTMLElement>('[data-r="0"][data-c="0"]')?.getBoundingClientRect()
    return first ? { x0: first.left, y0: first.top, cw: first.width, ch: first.height } : null
  }
  const clampN = (v: number, hi: number) => Math.max(0, Math.min(hi, v))
  const noteIn = (r: number, c: number) => live.current.clip.notes.findIndex(n => n.pitch === rows[r].pitch && c >= n.step && c < n.step + n.len)
  const onDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement
    if (e.button !== 0 || target.closest('.roll-key, .loop-brace, .stem, .lane, .lane-key, .roll-num, .roll-corner')) return
    const g = geom()
    if (!g) return
    dragged.current = false
    const cell = target.closest<HTMLElement>('.cell')
    const r = cell ? +cell.dataset.r! : -1, c = cell ? +cell.dataset.c! : -1
    const i = cell ? noteIn(r, c) : -1
    let kind: 'marquee' | 'move' | 'paint' | 'dStart' | 'dEnd' = 'marquee'
    const base = e.shiftKey ? live.current.sel : []
    if (state.draw) {
      if (!cell) return
      // Draw Mode: press to draw (or delete a note), drag along the row to draw more.
      dispatch({ type: 'toggleNote', pitch: rows[r].pitch, step: c })
      if (i >= 0) return
      onPreview(rows[r].pitch)
      kind = 'paint'
    } else if (i >= 0) {
      // Press on a note: select it (Shift toggles it in the selection), then dragging moves the selection.
      const sel = live.current.sel
      if (e.shiftKey) dispatch({ type: 'selectNotes', ids: sel.includes(i) ? sel.filter(x => x !== i) : [...sel, i] })
      else if (!sel.includes(i)) dispatch({ type: 'selectNotes', ids: [i] })
      // Press near a note's left or right edge: dragging changes its length (manual: "Changing Note Length").
      const note = live.current.clip.notes[i], box = cell!.getBoundingClientRect()
      kind = c === note.step + note.len - 1 && box.right - e.clientX <= EDGE ? 'dEnd' : c === note.step && e.clientX - box.left <= EDGE ? 'dStart' : 'move'
    }
    const sx = e.clientX, sy = e.clientY
    let lr = r, lc = c
    const move = (ev: PointerEvent) => {
      const rowF = (ev.clientY - g.y0) / g.ch, colF = (ev.clientX - g.x0) / g.cw
      const cr = clampN(Math.floor(rowF), rows.length - 1), cc = clampN(Math.floor(colF), total - 1)
      if (kind === 'paint') {
        if (cc !== lc && noteIn(r, cc) < 0) { lc = cc; dispatch({ type: 'toggleNote', pitch: rows[r].pitch, step: cc }) }
      } else if (kind === 'dStart' || kind === 'dEnd') {
        if (cc !== lc) { dispatch({ type: 'resizeNotes', [kind]: cc - lc }); lc = cc }
      } else if (kind === 'move') {
        if (cr !== lr || cc !== lc) { dispatch({ type: 'moveNotes', dRow: cr - lr, dStep: cc - lc }); lr = cr; lc = cc }
      } else {
        // Background drag: a selection rectangle. Every note it touches is selected (Shift keeps the earlier selection).
        if (!dragged.current && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return
        dragged.current = true
        const box = inner.current!.getBoundingClientRect()
        const left = Math.min(sx, ev.clientX), top = Math.min(sy, ev.clientY), right = Math.max(sx, ev.clientX), bottom = Math.max(sy, ev.clientY)
        setMarquee({ left: left - box.left, top: top - box.top, width: right - left, height: bottom - top })
        const r0 = (top - g.y0) / g.ch, r1 = (bottom - g.y0) / g.ch, c0 = (left - g.x0) / g.cw, c1 = (right - g.x0) / g.cw
        const hit = live.current.clip.notes.map((n, idx) => ({ n, idx }))
          .filter(({ n }) => { const nr = rows.findIndex(x => x.pitch === n.pitch); return nr + 1 > r0 && nr < r1 && n.step + n.len > c0 && n.step < c1 })
          .map(x => x.idx)
        dispatch({ type: 'selectNotes', ids: [...new Set([...base, ...hit])] })
      }
    }
    // Listen on the window so the drag keeps working when the pointer leaves the editor.
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      setMarquee(null)
      // "Clicking in the MIDI Note Editor selects a point in time, represented by a flashing insert marker."
      if (kind === 'marquee' && !dragged.current && cell) onMark(c)
      // A plain click on the background (no drag) deselects, as in Live.
      if (kind === 'marquee' && !dragged.current && !e.shiftKey && live.current.sel.length) dispatch({ type: 'selectNote', i: null })
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }

  // Open each clip centred on its notes (or on the instrument's home octave), like Live's fold-to-content.
  useLayoutEffect(() => {
    const el = roll.current
    if (!el || isKit(tr.kind)) return
    const ps = clip.notes.map(x => x.pitch)
    const mid = ps.length ? (Math.min(...ps) + Math.max(...ps)) / 2 : homePitch(tr.kind)
    const row = rows.findIndex(r => r.pitch <= mid)
    const ROW = 15, HEAD = 25, LANE = 60
    el.scrollTop = Math.max(0, row * ROW - (el.clientHeight - HEAD - LANE) / 2 + ROW / 2)
    // Only when another clip is opened, not on every note edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel.t, sel.s])

  const noteAt = (pitch: number, step: number) => clip.notes.findIndex(n => n.pitch === pitch && step >= n.step && step < n.step + n.len)
  const setVelFromPointer = (e: React.PointerEvent) => {
    const lane = velDrag.current
    if (!lane) return
    const r = lane.getBoundingClientRect()
    dispatch({ type: 'velocity', vel: ((r.bottom - e.clientY) / r.height) * 127 })
  }

  return (
    <div className="clip-editor" style={{ '--tc': tr.color } as React.CSSProperties}>
      <div className="clip-props">
        <div className="clip-title"><i style={{ background: tr.color }} />{tr.name}</div>
        <label data-t="clip-name">Name
          <input ref={nameInput} value={clip.name} onChange={e => dispatch({ type: 'clipName', name: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
        </label>
        <label data-t="clip-length">Length
          <select value={clip.bars} onChange={e => dispatch({ type: 'clipBars', bars: +e.target.value })}>
            {[1, 2, 4].map(b => <option key={b} value={b}>{b} bar{b > 1 ? 's' : ''}</option>)}
          </select>
        </label>
        <div className={`vel-readout ${picked.length ? '' : 'disabled'}`} title="Velocity of the selected notes. Drag a marker in the Velocity Editor, or type a value and press Enter.">
          Velocity <b>{picked.length ? Math.round(picked.reduce((a, n) => a + n.vel, 0) / picked.length) : '–'}</b>{picked.length > 1 && <small> · {picked.length} notes</small>}
        </div>
        <p className="props-tip">
          {state.draw ? <>Draw Mode: click adds, click on a note deletes</> : <>Double-click: add / delete<br />Drag: select · drag a note: move<br />Drag a note edge: length</>}<br />
          <kbd>B</kbd> Draw Mode
          {!isKit(tr.kind) && <><br /><kbd>↑</kbd><kbd>↓</kbd> move selection · <kbd>⇧</kbd> octave</>}
        </p>
      </div>
      <div className={`roll ${state.draw ? 'drawing' : ''}`} ref={roll} onPointerDown={onDown} data-t="roll" role="grid" aria-label={`${clip.name} notes`}>
        <div className="roll-inner" ref={inner}
          onFocus={e => { const d = (e.target as HTMLElement).dataset; setFoc(d.r !== undefined ? { r: +d.r, c: +d.c! } : null) }}
          onBlur={() => setFoc(null)} style={{ gridTemplateColumns: `68px repeat(${total}, minmax(22px, 1fr))`, gridTemplateRows: `10px 15px repeat(${rows.length}, 15px) minmax(0, 1fr) repeat(4, 15px)` }}>
          <span className="roll-corner brace-corner" />
          <button className={`loop-brace ${state.loopSel ? 'sel' : ''}`} data-t="loop-brace" tabIndex={-1} aria-pressed={state.loopSel}
            title="Loop brace: click to select, then Cmd/Ctrl+D duplicates the loop" style={{ gridColumn: '2 / -1' }}
            onClick={() => dispatch({ type: 'selectLoop' })} />
          <span className="roll-corner" />
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`roll-num ${i % 4 === 0 ? 'beat' : ''} ${i % 16 === 0 ? 'bar' : ''} ${i === head ? 'head' : ''} ${i === mark ? 'mark' : ''}`} data-t={i === mark ? 'note-mark' : undefined}>
              {i % 16 === 0 ? `${i / 16 + 1}` : i % 4 === 0 ? `${Math.floor(i / 16) + 1}.${(i % 16) / 4 + 1}` : ''}
            </span>
          ))}
          {(() => { const fi = foc && rows[foc.r] ? noteAt(rows[foc.r].pitch, foc.c) : -1; return rows.map((r, ri) => (
            <Row key={r.pitch} name={r.name} black={!isKit(tr.kind) && r.name.includes('#')}
              onPick={shift => {
                // Clicking a key plays it and selects every note in that key track; Shift adds to the selection.
                onPreview(r.pitch)
                const ids = clip.notes.map((n, i) => (n.pitch === r.pitch ? i : -1)).filter(i => i >= 0)
                dispatch({ type: 'selectNotes', ids: shift ? [...new Set([...state.selNotes, ...ids])] : ids })
              }}>
              {Array.from({ length: total }, (_, step) => {
                const i = noteAt(r.pitch, step)
                const note = i >= 0 ? clip.notes[i] : null
                const cls = ['cell', step % 4 === 0 ? 'beat' : '', step % 16 === 0 ? 'bar' : '', step === head ? 'head' : '',
                  !isKit(tr.kind) && r.name.includes('#') ? 'blk' : '', !isKit(tr.kind) && /^C-?\d/.test(r.name) ? 'oct' : '', note ? 'on' : '', note && note.step === step ? 'start' : '', note && note.step + note.len - 1 === step ? 'end' : '',
                  i >= 0 && state.selNotes.includes(i) ? 'picked' : '', i >= 0 && i === fi ? 'foc' : ''].join(' ')
                return (
                  <button key={step} className={cls} role="gridcell" data-t={`cell-${r.pitch}-${step}`} data-r={ri} data-c={step} tabIndex={-1}
                    aria-label={`${r.name} step ${step + 1}${note ? `, note velocity ${note.vel}` : ''}`}
                    style={note ? { '--vel': 0.35 + (note.vel / 127) * 0.65 } as React.CSSProperties : undefined}
                    onClick={e => {
                      // Mouse presses are handled on the grid (select, move, draw). This covers the keyboard (Enter on the cursor).
                      if (e.detail !== 0) return
                      if (state.draw) dispatch({ type: 'toggleNote', pitch: r.pitch, step })
                      else dispatch({ type: 'selectNote', i: i >= 0 ? i : null })
                    }}
                    onDoubleClick={() => {
                      if (state.draw) return
                      // Draw Mode off: double-click adds a note, double-click on a note deletes it.
                      dispatch({ type: 'toggleNote', pitch: r.pitch, step })
                      if (i < 0) onPreview(r.pitch)
                    }} />
                )
              })}
            </Row>
          )) })()}
          {marquee && <div className="marquee" style={marquee} />}
          <span className="lane-key" title="Velocity Editor: one marker per note">Velocity</span>
          {Array.from({ length: total }, (_, step) => {
            const here = clip.notes.map((n, i) => ({ n, i })).filter(x => x.n.step === step)
            return (
              <div key={step} className={`lane ${step % 4 === 0 ? 'beat' : ''}`}>
                {here.map(({ n, i }) => (
                  <span key={i} data-t={`vel-${n.pitch}-${n.step}`} className={`stem ${state.selNotes.includes(i) ? 'picked' : ''}`} style={{ height: `${(n.vel / 127) * 100}%` }}
                    title={`Velocity ${n.vel}: drag up/down`}
                    onPointerDown={e => {
                      e.currentTarget.setPointerCapture(e.pointerId)
                      velDrag.current = e.currentTarget.parentElement
                      if (!state.selNotes.includes(i)) dispatch({ type: 'selectNote', i })
                    }}
                    onPointerMove={e => { if (velDrag.current) setVelFromPointer(e) }}
                    onPointerUp={() => { velDrag.current = null }} />
                ))}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Row({ name, black, children, onPick }: { name: string; black: boolean; children: React.ReactNode; onPick: (shift: boolean) => void }) {
  return (
    <>
      <button className={`roll-key ${black ? 'black' : ''}`} tabIndex={-1} title="Click: hear it and select its notes" onClick={e => onPick(e.shiftKey)}>{name}</button>
      {children}
    </>
  )
}
