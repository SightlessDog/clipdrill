import { useRef, useState } from 'react'

interface Props {
  label: string
  value: number
  min: number
  max: number
  def: number // double-click or Delete resets here, as in Live
  log?: boolean
  format: (v: number) => string
  onChange: (v: number) => void
  size?: number
  dataT?: string // guide target id
  auto?: boolean // the control has an automation envelope: Live shows a small LED on it
  ariaLabel?: string // when two knobs on screen share a visible label, the name that tells them apart
}

/**
 * Rotary control: drag vertically, ↑/↓ (Shift = coarse), double-click to reset. ←/→ are left to the zone navigation.
 * From the Live 12 manual, Keyboard Shortcuts, "Adjusting Values": "Finer Resolution When Dragging: Shift",
 * "Return to Default: Delete", "Type In Value: 0…9", "Confirm Value Entry: Enter", "Cancel Value Entry: Esc".
 */
export function Knob({ label, value, min, max, def, log, format, onChange, size = 40, dataT, auto, ariaLabel = label }: Props) {
  const toN = (v: number) => (log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min))
  const fromN = (n: number) => {
    const c = Math.min(1, Math.max(0, n))
    return log ? min * (max / min) ** c : min + c * (max - min)
  }
  const drag = useRef<{ y: number; n: number } | null>(null)
  const knob = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const [typed, setTyped] = useState<string | null>(null) // the value being typed, or null
  const n = toN(value)
  const angle = -135 + n * 270
  const r = size / 2 - 4
  const arc = (a0: number, a1: number) => {
    const p = (a: number) => [size / 2 + r * Math.sin((a * Math.PI) / 180), size / 2 - r * Math.cos((a * Math.PI) / 180)]
    const [x0, y0] = p(a0), [x1, y1] = p(a1)
    return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`
  }
  // Bipolar knobs (pan) draw their arc from the center.
  const zero = min < 0 && max > 0 ? -135 + toN(0) * 270 : -135
  /**
   * A typed number counts in the unit the knob shows ("50" on a "30 %" knob is 50 %). The factor between the shown
   * number and the stored value is read from the display at the ends of the range, where rounding does not hide it.
   * A knob whose unit changes over its range (Hz, kHz) stores the small unit: "k" multiplies by 1000, and so does a
   * plain number below the minimum ("2" on a 20 Hz to 20 kHz knob is 2 kHz). "L" is the left side of a pan knob.
   */
  const commit = (text: string) => {
    let x = parseFloat(text.replace(',', '.'))
    if (!Number.isFinite(x)) return
    const [atMax, atMin] = [max, min].map(v => Math.abs(parseFloat(format(v)) / v)).map(f => (Number.isFinite(f) && f > 0 ? f : 0))
    if (atMax && atMin && Math.abs(atMax / atMin - 1) > 0.01) { if (/k/i.test(text) || x < min) x *= 1000 }
    else x /= atMax || atMin || 1
    if (/l\s*$/i.test(text)) x = -Math.abs(x)
    onChange(Math.min(max, Math.max(min, x)))
  }
  const close = () => { setTyped(null); knob.current?.focus() }

  return (
    <div className={`knob ${auto ? 'automated' : ''} ${dragging ? 'dragging' : ''}`} data-t={dataT}
      title={`${label}: drag up/down (Shift = fine) · type a value, Enter · double-click or Delete resets`}>
      <div
        ref={knob} role="slider" tabIndex={0} data-nav aria-label={ariaLabel} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={format(value)}
        style={{ width: size, height: size }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, n }; setDragging(true) }}
        onPointerMove={e => {
          const d = drag.current
          if (!d) return
          // Each move adds to the position, so Shift can be pressed and let go in the middle of a drag.
          d.n = Math.min(1, Math.max(0, d.n + ((d.y - e.clientY) / 150) * (e.shiftKey ? 0.1 : 1)))
          d.y = e.clientY
          onChange(fromN(d.n))
        }}
        onPointerUp={() => { drag.current = null; setDragging(false) }}
        onPointerCancel={() => { drag.current = null; setDragging(false) }}
        onDoubleClick={() => onChange(def)}
        onKeyDown={e => {
          if (e.metaKey || e.ctrlKey || e.altKey) return
          // Stop here: the simulator's own key handler would delete notes, or read the digits as a velocity.
          const own = () => { e.preventDefault(); e.stopPropagation() }
          if (e.key === 'Delete' || e.key === 'Backspace') { own(); return onChange(def) }
          if (/^[0-9.,-]$/.test(e.key)) { own(); return setTyped(e.key) }
          const step = e.shiftKey ? 0.1 : 0.01
          const to = { ArrowUp: n + step, ArrowDown: n - step, PageUp: n + 0.1, PageDown: n - 0.1, Home: 0, End: 1 }[e.key]
          if (to === undefined) return
          own()
          onChange(fromN(to))
        }}
      >
        <svg width={size} height={size}>
          <path d={arc(-135, 135)} className="knob-track" />
          {Math.abs(angle - zero) > 0.5 && <path d={angle > zero ? arc(zero, angle) : arc(angle, zero)} className="knob-val" />}
          <line x1={size / 2} y1={size / 2} x2={size / 2 + (r - 3) * Math.sin((angle * Math.PI) / 180)} y2={size / 2 - (r - 3) * Math.cos((angle * Math.PI) / 180)} className="knob-needle" />
        </svg>
      </div>
      <span className="knob-label">{label}</span>
      {typed === null ? <span className="knob-value">{format(value)}</span> : (
        <input className="knob-entry" autoFocus inputMode="decimal" aria-label={`${ariaLabel} value`} value={typed}
          onFocus={e => e.target.setSelectionRange(typed.length, typed.length)} onChange={e => setTyped(e.target.value)} onBlur={() => setTyped(null)}
          onKeyDown={e => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return
            e.preventDefault(); e.stopPropagation()
            if (e.key === 'Enter') commit(typed)
            close()
          }} />
      )}
    </div>
  )
}
