import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { HeightDivider } from './HeightDivider.tsx'
import { MAX_BARS, STEPS_PER_BAR, homePitch, isKit, pitchRows, type DawState, type Dispatch } from './model.ts'

const EDGE = 5 // px at each end of a note that grab its edge; mirrored in .cell.on::before/::after (styles.css)

/** `mark`: the insert marker in steps, where Paste lands; `onMark` moves it (a click in the grid, as in Live). */
export function ClipEditor({ velocityHeight, setVelocityHeight, state, dispatch: send, pos, nameInput, onPreview: hear, mark, onMark }: {
  velocityHeight: number | null; setVelocityHeight: (height: number | null) => void
  state: DawState; dispatch: Dispatch; pos: number; mark: number; onMark: (step: number) => void
  nameInput: React.RefObject<HTMLInputElement | null>; onPreview: (pitch: number) => void
}) {
  const sel = state.sel!
  const tr = state.tracks[sel.t]
  const clip = tr.clips[sel.s]!
  const rows = useMemo(() => pitchRows(tr.kind), [tr.kind])
  const total = clip.bars * STEPS_PER_BAR
  // The note grid is up to 37 rows x 512 steps (32 bars). It is built again only when the notes, the selection or the
  // focus change, never for the playhead (drawn as one column on top). So the callbacks it holds read the latest
  // dispatch and preview through a ref: the parent passes new functions on every render.
  const latest = useRef({ send, hear })
  latest.current = { send, hear }
  const dispatch = useCallback<Dispatch>((a, via) => latest.current.send(a, via), [])
  const onPreview = useCallback((pitch: number) => latest.current.hear(pitch), [])
  const playing = state.playing && state.playingSlot[sel.t] === sel.s && pos >= 0
  const head = playing ? pos % total : -1
  const picked = state.selNotes.map(i => clip.notes[i]).filter(Boolean)
  const keyAnchor = useRef<number | null>(null)
  const velDrag = useRef<HTMLElement | null>(null)
  const roll = useRef<HTMLDivElement>(null)
  // Measure the visible grid, excluding the horizontal scrollbar on long clips.
  const [visibleHeight, setVisibleHeight] = useState(0)
  useLayoutEffect(() => {
    const grid = roll.current!
    const measure = () => setVisibleHeight(grid.clientHeight)
    const observer = new ResizeObserver(measure)
    observer.observe(grid)
    measure()
    return () => observer.disconnect()
  }, [])
  const kit = isKit(tr.kind)
  const maxLane = Math.max(26, visibleHeight - 25 - (kit ? rows.length * 14 : 60))
  const laneHeight = Math.min(maxLane, velocityHeight ?? (kit && visibleHeight < 195 ? 36 : 60))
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
  // Keep the first selected note as the anchor even when extending backwards.
  const selectTo = (i: number, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }, velocity = false) => {
    const ids = state.selNotes, a = clip.notes[ids[0]], b = clip.notes[i]
    if (e.shiftKey && a && b) {
      const row = (pitch: number) => rows.findIndex(r => r.pitch === pitch)
      const lo = Math.min(row(a.pitch), row(b.pitch)), hi = Math.max(row(a.pitch), row(b.pitch))
      const range = clip.notes.flatMap((note, j) =>
        j !== ids[0] && note.step >= Math.min(a.step, b.step) && note.step <= Math.max(a.step, b.step)
          && (velocity || (row(note.pitch) >= lo && row(note.pitch) <= hi)) ? [j] : [])
      dispatch({ type: 'selectNotes', ids: [ids[0], ...range] })
    } else if (e.ctrlKey || e.metaKey) {
      dispatch({ type: 'selectNotes', ids: ids.includes(i) ? ids.filter(j => j !== i) : [...ids, i] })
    } else dispatch({ type: 'selectNote', i })
  }
  const onDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement
    if (e.button !== 0 || target.closest('.roll-key, .loop-brace, .stem, .lane, .lane-key, .roll-num, .roll-corner')) return
    keyAnchor.current = null
    const g = geom()
    if (!g) return
    dragged.current = false
    const cell = target.closest<HTMLElement>('.cell')
    const r = cell ? +cell.dataset.r! : -1, c = cell ? +cell.dataset.c! : -1
    const i = cell ? noteIn(r, c) : -1
    let kind: 'marquee' | 'move' | 'paint' | 'dStart' | 'dEnd' = 'marquee'
    const base = e.shiftKey ? live.current.sel : []
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      if (i >= 0) { selectTo(i, e); return }
      if (state.draw) return
    }
    if (state.draw) {
      if (!cell) return
      // Draw Mode: press to draw (or delete a note), drag along the row to draw more.
      dispatch({ type: 'toggleNote', pitch: rows[r].pitch, step: c })
      if (i >= 0) return
      onPreview(rows[r].pitch)
      kind = 'paint'
    } else if (i >= 0) {
      // Preserve the group until release so dragging any selected note moves all of them.
      if (!live.current.sel.includes(i)) dispatch({ type: 'selectNotes', ids: [i] })
      // Press near a note's left or right edge: dragging changes its length (manual: "Changing Note Length").
      const note = live.current.clip.notes[i], box = cell!.getBoundingClientRect()
      kind = c === note.step + note.len - 1 && box.right - e.clientX <= EDGE ? 'dEnd' : c === note.step && e.clientX - box.left <= EDGE ? 'dStart' : 'move'
    }
    const sx = e.clientX, sy = e.clientY
    let lr = r, lc = c
    const move = (ev: PointerEvent) => {
      if (kind !== 'marquee' && Math.hypot(ev.clientX - sx, ev.clientY - sy) >= 4) dragged.current = true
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
      if (kind !== 'marquee' && i >= 0 && !dragged.current && live.current.sel.length > 1) dispatch({ type: 'selectNote', i })
      // "Clicking in the MIDI Note Editor selects a point in time, represented by a flashing insert marker."
      if (kind === 'marquee' && !dragged.current && cell) onMark(c)
      // A plain click on the background (no drag) deselects, as in Live.
      if (kind === 'marquee' && !dragged.current && !e.shiftKey && live.current.sel.length) dispatch({ type: 'selectNote', i: null })
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }

  // Open each clip centred on its notes (or on the instrument's home octave), like Live's fold-to-content.
  useLayoutEffect(() => {
    keyAnchor.current = null
    const el = roll.current
    if (!el || isKit(tr.kind)) return
    const ps = clip.notes.map(x => x.pitch)
    const mid = ps.length ? (Math.min(...ps) + Math.max(...ps)) / 2 : homePitch(tr.kind)
    const row = rows.findIndex(r => r.pitch <= mid)
    const ROW = 15, HEAD = 25, LANE = Math.min(velocityHeight ?? 60, Math.max(26, el.clientHeight - 85))
    el.scrollTop = Math.max(0, row * ROW - (el.clientHeight - HEAD - LANE) / 2 + ROW / 2)
    // Only when another clip is opened, not on every note edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel.t, sel.s])

  // Follow the playhead on long clips: when it leaves the view, turn the page so it is at the left edge (past the 68px keys).
  const headEl = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = roll.current, h = headEl.current
    if (!el || !h) return
    const r = h.getBoundingClientRect(), v = el.getBoundingClientRect()
    if (r.left < v.left + 68 || r.right > v.right) el.scrollLeft += r.left - v.left - 68
  }, [head])

  const noteAt = (pitch: number, step: number) => clip.notes.findIndex(n => n.pitch === pitch && step >= n.step && step < n.step + n.len)
  const setVelFromPointer = (e: React.PointerEvent) => {
    const lane = velDrag.current
    if (!lane) return
    const r = lane.getBoundingClientRect()
    dispatch({ type: 'velocity', vel: ((r.bottom - e.clientY) / (r.height - 11)) * 127 })
  }

  const grid = useMemo(() => { const fi = foc && rows[foc.r] ? noteAt(rows[foc.r].pitch, foc.c) : -1; return rows.map((r, ri) => (
    <Row key={r.pitch} name={r.name} black={!isKit(tr.kind) && r.name.includes('#')}
      onPick={shift => {
        onPreview(r.pitch)
        const anchor = shift ? keyAnchor.current ?? ri : ri
        keyAnchor.current = anchor
        const pitches = new Set(rows.slice(Math.min(anchor, ri), Math.max(anchor, ri) + 1).map(row => row.pitch))
        const ids = clip.notes.flatMap((note, i) => pitches.has(note.pitch) ? [i] : [])
        dispatch({ type: 'selectNotes', ids })
      }}>
      {Array.from({ length: total }, (_, step) => {
        const i = noteAt(r.pitch, step)
        const note = i >= 0 ? clip.notes[i] : null
        const cls = ['cell', step % 8 >= 4 ? 'alt-beat' : '', step % 4 === 0 ? 'beat' : '', step % 16 === 0 ? 'bar' : '', !isKit(tr.kind) && r.name.includes('#') ? 'blk' : '', !isKit(tr.kind) && /^C-?\d/.test(r.name) ? 'oct' : '', note ? 'on' : '', note && note.step === step ? 'start' : '', note && note.step + note.len - 1 === step ? 'end' : '',
          i >= 0 && state.selNotes.includes(i) ? 'picked' : '', i >= 0 && i === fi ? 'foc' : ''].join(' ')
        return (
          <button key={step} className={cls} role="gridcell" data-t={`cell-${r.pitch}-${step}`} data-r={ri} data-c={step} tabIndex={-1}
            aria-selected={i >= 0 && state.selNotes.includes(i)} aria-label={`${r.name} step ${step + 1}${note ? `, note velocity ${note.vel}` : ''}`}
            style={note ? { '--vel': 0.35 + (note.vel / 127) * 0.65 } as React.CSSProperties : undefined}
            onClick={e => {
              // Mouse presses are handled on the grid (select, move, draw). This covers the keyboard (Enter on the cursor).
              if (e.detail !== 0) return
              if (e.shiftKey || e.ctrlKey || e.metaKey) { if (i >= 0) selectTo(i, e); return }
              if (state.draw) dispatch({ type: 'toggleNote', pitch: r.pitch, step })
              else dispatch({ type: 'selectNote', i: i >= 0 ? i : null })
            }}
            onDoubleClick={e => {
              if (state.draw || e.shiftKey || e.ctrlKey || e.metaKey) return
              // Draw Mode off: double-click adds a note, double-click on a note deletes it.
              dispatch({ type: 'toggleNote', pitch: r.pitch, step })
              if (i < 0) onPreview(r.pitch)
            }} />
        )
      })}
    </Row>
  )) }, [clip, rows, state.selNotes, state.draw, foc, total, kit]) // eslint-disable-line react-hooks/exhaustive-deps
  const lanes = useMemo(() => Array.from({ length: total }, (_, step) => {
    const here = clip.notes.map((n, i) => ({ n, i })).filter(x => x.n.step === step)
    return (
      <div key={step} className={`lane ${step % 4 === 0 ? 'beat' : ''}`}>
        {here.map(({ n, i }) => (
          <span key={i} data-t={`vel-${n.pitch}-${n.step}`} className={`stem ${state.selNotes.includes(i) ? 'picked' : ''}`} style={{ height: `${(n.vel / 127) * 100}%` }}
            title={`Velocity ${n.vel}: drag up/down · Shift-click for a range`}
            onPointerDown={e => {
              if (e.button !== 0) return
              if (e.shiftKey || e.ctrlKey || e.metaKey) { selectTo(i, e, true); return }
              e.currentTarget.setPointerCapture(e.pointerId)
              velDrag.current = e.currentTarget.parentElement
              if (!state.selNotes.includes(i)) dispatch({ type: 'selectNote', i })
            }}
            onPointerMove={e => { if (velDrag.current) setVelFromPointer(e) }}
            onLostPointerCapture={() => { velDrag.current = null }} />
        ))}
      </div>
    )
  }), [clip, state.selNotes, total]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="clip-editor" style={{ '--tc': tr.color, '--velocity-height': `${laneHeight}px` } as React.CSSProperties}>
      <div className="clip-props">
        <div className="clip-title"><i style={{ background: tr.color }} />{tr.name}</div>
        <label data-t="clip-name">Name
          <input ref={nameInput} value={clip.name} onChange={e => dispatch({ type: 'clipName', name: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
        </label>
        <label data-t="clip-length">Length
          <select value={clip.bars} onChange={e => dispatch({ type: 'clipBars', bars: +e.target.value })}>
            {[1, 2, 4, 8, 16, MAX_BARS].map(b => <option key={b} value={b}>{b} bar{b > 1 ? 's' : ''}</option>)}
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
      <HeightDivider className="velocity-divider" label="Velocity lane height" min={26} max={maxLane}
        height={laneHeight} resize={setVelocityHeight} style={{ top: visibleHeight - laneHeight }} />
      <div className={`roll ${isKit(tr.kind) ? 'kit-roll' : ''} ${state.draw ? 'drawing' : ''}`} ref={roll} onPointerDown={onDown} data-t="roll" role="grid" aria-label={`${clip.name} notes`}>
        <div className="roll-inner" ref={inner}
          onFocus={e => { const d = (e.target as HTMLElement).dataset; setFoc(d.r !== undefined ? { r: +d.r, c: +d.c! } : null) }}
          onBlur={() => setFoc(null)} style={{ gridTemplateColumns: `68px repeat(${total}, minmax(22px, 1fr))`, gridTemplateRows: `10px 15px repeat(${rows.length}, ${isKit(tr.kind) ? 'minmax(14px, 1fr)' : '15px'}) ${isKit(tr.kind) ? '0px' : 'minmax(0, 1fr)'} var(--velocity-height)` }}>
          <span className="roll-corner brace-corner" />
          <button className={`loop-brace ${state.loopSel ? 'sel' : ''}`} data-t="loop-brace" tabIndex={-1} aria-pressed={state.loopSel}
            title="Loop brace: click to select, then Cmd/Ctrl+D duplicates the loop" style={{ gridColumn: '2 / -1' }}
            onClick={() => dispatch({ type: 'selectLoop' })} />
          <span className="roll-corner" />
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`roll-num ${i % 4 === 0 ? 'beat' : ''} ${i % 16 === 0 ? 'bar' : ''} ${i === head ? 'head' : ''} ${i === mark ? 'mark' : ''}`} data-t={i === mark ? 'note-mark' : undefined}>
              {isKit(tr.kind) ? i + 1 : i % 16 === 0 ? `${i / 16 + 1}` : i % 4 === 0 ? `${Math.floor(i / 16) + 1}.${(i % 16) / 4 + 1}` : ''}
            </span>
          ))}
          {head >= 0 && <span ref={headEl} className="roll-head" aria-hidden style={{ gridColumn: `${head + 2} / span 1`, gridRow: `3 / ${rows.length + 3}` }} />}
          {grid}
          {marquee && <div className="marquee" style={marquee} />}
          <span className="lane-key" title="Velocity Editor: one marker per note">Velocity</span>
          {lanes}
        </div>
      </div>
    </div>
  )
}

function Row({ name, black, children, onPick }: { name: string; black: boolean; children: React.ReactNode; onPick: (shift: boolean) => void }) {
  return (
    <>
      <button className={`roll-key ${black ? 'black' : ''}`} tabIndex={-1} title="Click to hear and select notes · Shift-click for a range of rows" onClick={e => onPick(e.shiftKey)}>{name}</button>
      {children}
    </>
  )
}
