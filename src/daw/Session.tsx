import { useEffect, useRef, useState } from 'react'
import type { Engine } from './audio.ts'
import { Knob } from './Knob.tsx'
import { BackToArr } from './Arrangement.tsx'
import { BASE_TRACKS, MAX_TRACKS, SCENES, STEPS_PER_BAR, isKit, pitchRows, selectedSlot, selectedTrack, volumeAt, type Clip, type DawState, type DeviceType, type Dispatch, type Kind, type Track } from './model.ts'

const fmtPan = (p: number) => (p === 0 ? 'C' : `${Math.abs(p)}${p < 0 ? 'L' : 'R'}`)
const fmtDb = (db: number) => (db <= -60 ? '-inf' : `${db > 0 ? '+' : ''}${db.toFixed(1)}`)

export function dropDevice(e: React.DragEvent, add: (t: DeviceType) => void) {
  const type = e.dataTransfer.getData('text/x-device') as DeviceType
  if (type) { e.preventDefault(); add(type) }
}


export function Session({ onBrowse, state, dispatch, pos, at, engine }: { onBrowse: () => void; state: DawState; dispatch: Dispatch; pos: number; at: number; engine: Engine | null }) {
  const [dropT, setDropT] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const room = state.tracks.length < MAX_TRACKS
  return (
    <div className="session" style={{ gridTemplateColumns: `repeat(${state.tracks.length}, minmax(114px, 1fr)) ${room ? '84px ' : ''}108px` }}>
      {state.tracks.map((tr, t) => (
        <div key={t} className={`track ${dropT === t ? 'drop' : ''} ${state.sel?.t === t ? 'focus' : ''} ${tr.mute ? 'off' : ''}`} style={{ '--tc': tr.color } as React.CSSProperties}
          onDragOver={e => { if (!e.dataTransfer.types.includes('text/x-device')) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDropT(t) }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropT(null) }}
          onDrop={e => { setDropT(null); dropDevice(e, type => dispatch({ type: 'addDevice', t, device: type })) }}>
          <button className={`track-head ${selectedTrack(state.sel, t) ? 'sel' : ''}`} data-t={`track-${t}`} title={t >= BASE_TRACKS ? "Select track · Delete removes it" : "Select track"}
            onClick={e => dispatch({ type: 'select', t, s: state.sel?.s ?? 0, track: true, extend: e.shiftKey })}>
            <span className="track-name">{tr.name}</span>
            {tr.devices.length > 0 && <span className="fx-count" title={`${tr.devices.length} audio effect(s)`}>{tr.devices.length} fx</span>}
          </button>
          {/* In Live: select the track's title bar and press Delete. The course's own three tracks stay. */}
          {t >= BASE_TRACKS && <button className="track-x" data-t={`deltrack-${t}`} aria-label={`Delete track ${tr.name}`} title="Delete this track" onClick={() => dispatch({ type: 'deleteTrack', t })}>×</button>}
          {dropT === t && <div className="drop-hint">Drop to add to {tr.name}</div>}
          <div className="slots">
            {tr.clips.map((c, s) => <Slot key={s} state={state} dispatch={dispatch} t={t} s={s} clip={c} track={tr} pos={pos} />)}
          </div>
          <div className="stop-row">
            <button className="stop-btn" data-t={`stoptrack-${t}`} aria-label={`Stop ${tr.name}`} title="Stop this track" onClick={() => dispatch({ type: 'stopTrack', t })} />
          </div>
          <div className="track-fill" />
          <Mixer tr={tr} t={t} dispatch={dispatch} engine={engine} auto={!!state.auto[t].volume} db={state.playing && at >= 0 ? volumeAt(state, t, at) : tr.volume} />
        </div>
      ))}
      {room && (
        // Live: "Drop Files and Devices Here". An instrument dropped here gets a new MIDI track.
        <div className={`track drop-zone ${adding ? 'drop' : ''}`} data-t="track-drop"
          onDragOver={e => { if (!e.dataTransfer.types.includes('text/x-instrument')) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setAdding(true) }}
          onDragLeave={() => setAdding(false)}
          onDrop={e => { setAdding(false); const kind = e.dataTransfer.getData('text/x-instrument') as Kind; if (kind) { e.preventDefault(); dispatch({ type: 'addTrack', kind }) } }}>
          <button onClick={onBrowse} title="Browse instruments or drop one here">
            <svg width="20" height="20" aria-hidden><path stroke="currentColor" strokeWidth="1.6" d="M3 10h14M10 3v14" /></svg>
            Add track
          </button>
        </div>
      )}
      <div className="track master">
        <div className="track-head"><span className="track-name">Main</span><BackToArr state={state} dispatch={dispatch} /></div>
        <div className="slots">
          {Array.from({ length: SCENES }, (_, s) => {
            const live = state.playing && state.playingSlot.some(p => p === s) && state.playingSlot.every(p => p === s || p === null)
            return (
              <button key={s} className={`slot scene ${live ? 'live' : ''}`} data-t={`scene-${s}`} aria-label={`Scene ${s + 1}`} title={`Scene ${s + 1}: launch every clip in this row`} onClick={() => dispatch({ type: 'scene', s })}>
                <span className="scene-tri" />Scene {s + 1}
              </button>
            )
          })}
        </div>
        <div className="stop-row"><button className="stop-all" data-t="stop-all" title="Stop all clips" onClick={() => dispatch({ type: 'stopAll' })}>Stop All Clips</button></div>
        <div className="track-fill" />
        <div className="mixer master-mix">
          <div className="fader-wrap">
            <div className="strip" style={{ height: FADER_H }}><Meter engine={engine} t={-1} /></div>
            <span className="mix-label">Main</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function Slot({ state, dispatch, t, s, clip, track, pos }: { state: DawState; dispatch: Dispatch; t: number; s: number; clip: Clip | null; track: Track; pos: number }) {
  const sel = selectedSlot(state.sel, t, s)
  const [over, setOver] = useState(false)
  // A clip dragged from this track may land here. The dragged slot travels as "track,slot".
  const mine = (e: React.DragEvent) => e.dataTransfer.types.includes(`text/x-clip-${t}`)
  if (!clip) return (
    <div className={`slot empty ${sel ? 'sel' : ''} ${over ? 'drop-ok' : ''}`} data-t={`slot-${t}-${s}`} aria-label={`${track.name} slot ${s + 1}, empty`} role="button" aria-pressed={sel} tabIndex={-1}
      title="Click to select · double-click to create a MIDI clip · drop a clip here to move it · Cmd/Ctrl+V pastes a clip"
      onDragOver={e => { if (!mine(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={e => { setOver(false); if (!mine(e)) return; e.preventDefault(); dispatch({ type: 'moveClip', t, from: +e.dataTransfer.getData(`text/x-clip-${t}`), to: s }, 'mouse') }}
      onClick={e => dispatch({ type: 'select', t, s, extend: e.shiftKey })}
      onDoubleClick={() => dispatch({ type: 'createClip', t, s }, 'mouse')}>
      <button className="slot-stop" aria-label="Stop track" tabIndex={-1} onClick={() => dispatch({ type: 'stopTrack', t })} />
    </div>
  )
  const total = clip.bars * STEPS_PER_BAR
  const isPlaying = state.playingSlot[t] === s && state.playing
  const progress = isPlaying && pos >= 0 ? (pos % total) / total : 0
  return (
    <div className={`slot clip ${sel ? 'sel' : ''} ${isPlaying ? 'playing' : ''}`} data-t={`slot-${t}-${s}`} role="button" aria-pressed={sel} tabIndex={-1}
      aria-label={`${track.name} clip ${clip.name}`} title="Click to edit · Shift-click for a range · Enter or ▶ to launch · drag to another slot to move · Cmd/Ctrl+C copies, Cmd/Ctrl+X cuts"
      draggable onDragStart={e => { e.dataTransfer.setData(`text/x-clip-${t}`, String(s)); e.dataTransfer.effectAllowed = 'move' }}
      onClick={e => dispatch({ type: 'select', t, s, extend: e.shiftKey })}
      onDoubleClick={() => dispatch({ type: 'detail', to: 'clip' })}>
      <button className="slot-launch" data-t={`launch-${t}-${s}`} aria-label={`Launch ${clip.name}`} tabIndex={-1}
        onClick={e => { e.stopPropagation(); dispatch({ type: 'launch', t, s }) }} />
      <span className="slot-name">{clip.name}</span>
      <ClipPreview clip={clip} kind={track.kind} />
      {isPlaying && <span className="slot-progress" style={{ width: `${progress * 100}%` }} />}
    </div>
  )
}

/** Tiny piano-roll thumbnail so a full grid reads at a glance, like Live's clip overview. */
function ClipPreview({ clip, kind }: { clip: Clip; kind: Kind }) {
  // A kit shows its fixed rows; melodic clips zoom to the range their notes use (at least an octave).
  let rows = pitchRows(kind)
  if (!isKit(kind) && clip.notes.length) {
    const ps = clip.notes.map(x => x.pitch), hi = Math.max(...ps), lo = Math.min(Math.min(...ps), hi - 11)
    rows = rows.filter(r => r.pitch >= lo && r.pitch <= hi)
  }
  const total = clip.bars * STEPS_PER_BAR
  return (
    <svg className="slot-preview" viewBox={`0 0 ${total} ${rows.length}`} preserveAspectRatio="none" aria-hidden>
      {clip.notes.map((n, i) => {
        const r = rows.findIndex(x => x.pitch === n.pitch)
        return r < 0 ? null : <rect key={i} x={n.step} y={r} width={Math.max(0.8, n.len - 0.2)} height={0.8} />
      })}
    </svg>
  )
}

// Fader geometry, shared by the handle, the scale and the native input's thumb (see .fader in styles.css).
// The thumb's centre travels between CAP/2 and FADER_H - CAP/2; 99px over 66 dB = 1.5 px/dB, so every mark lands on a whole pixel.
const FADER_H = 106, CAP = 7, TRAVEL = FADER_H - CAP
const DB_MARKS = [6, 0, -12, -24, -36, -60]
/** Top of the handle (whole px) for a level; its middle pixel row is capTop + 3. */
const capTop = (db: number) => Math.round(((6 - db) / 66) * TRAVEL)

/** `db`: the level to show. It is the fader's, or the volume envelope's value while the song plays. */
function Mixer({ tr, t, dispatch, engine, auto, db }: { tr: Track; t: number; dispatch: Dispatch; engine: Engine | null; auto: boolean; db: number }) {
  return (
    <div className="mixer">
      <div className={`fader-wrap ${auto ? 'automated' : ''}`} data-t={`fader-${t}`}>
        <div className="strip" style={{ height: FADER_H }}>
          <Meter engine={engine} t={t} />
          <input type="range" className="fader" aria-label={`${tr.name} volume`} title="Volume: drag, arrows, double-click resets to 0 dB" min={-60} max={6} step={0.1} value={db}
            onChange={e => dispatch({ type: 'volume', t, db: +e.target.value })}
            onDoubleClick={() => dispatch({ type: 'volume', t, db: 0 })} />
          <span className="fader-cap" style={{ top: capTop(db) }} aria-hidden />
          <span className="db-scale" aria-hidden>{DB_MARKS.map(d => <i key={d} style={{ top: capTop(d) + (CAP - 1) / 2 - 4 }}>{Math.abs(d)}</i>)}</span>
        </div>
        <span className="db">{fmtDb(db)} dB</span>
      </div>
      <div className="mix-btns">
        <Knob label="Pan" dataT={`pan-${t}`} size={30} value={tr.pan} min={-50} max={50} def={0} format={fmtPan} onChange={v => dispatch({ type: 'pan', t, pan: v })} />
        <button className={`activator ${tr.mute ? '' : 'on'}`} data-t={`activator-${t}`} aria-label={`${tr.name} active`} aria-pressed={!tr.mute} title="Track Activator: click to mute (0 with the track's title selected)" onClick={() => dispatch({ type: 'mute', t })}>{t + 1}</button>
        <button className={`solo ${tr.solo ? 'on' : ''}`} data-t={`solo-${t}`} aria-label={`Solo ${tr.name}`} aria-pressed={tr.solo} title="Solo (S solos the selected track)" onClick={() => dispatch({ type: 'solo', t })}>S</button>
        <button className="arm" disabled title="Arm for recording (not part of this course yet)">●</button>
      </div>
    </div>
  )
}

/** Peak meter driven by the track's analyser. Writes to the DOM directly so it never re-renders React. t = -1 is master (max of tracks). */
function Meter({ engine, t }: { engine: Engine | null; t: number }) {
  const bar = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!engine) return
    let raf = 0, level = 0
    const loop = () => {
      const now = t < 0 ? Math.max(...Array.from({ length: MAX_TRACKS }, (_, i) => engine.level(i))) : engine.level(t)
      level = Math.max(now, level * 0.9) // fast attack, smooth release
      if (bar.current) bar.current.style.transform = `scaleY(${Math.min(1, Math.sqrt(level))})`
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [engine, t])
  return <span className="meter" aria-hidden><span ref={bar} /></span>
}
