import { useRef } from 'react'

interface Props {
  label: string
  value: number
  min: number
  max: number
  def: number // double-click resets here, as in Live
  log?: boolean
  format: (v: number) => string
  onChange: (v: number) => void
  size?: number
  dataT?: string // guide target id
  auto?: boolean // the control has an automation envelope: Live shows a small LED on it
  ariaLabel?: string // when two knobs on screen share a visible label, the name that tells them apart
}

// Rotary control: drag vertically, ↑/↓ (Shift = coarse), double-click to reset. ←/→ are left to the zone navigation.
export function Knob({ label, value, min, max, def, log, format, onChange, size = 40, dataT, auto, ariaLabel = label }: Props) {
  const toN = (v: number) => (log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min))
  const fromN = (n: number) => {
    const c = Math.min(1, Math.max(0, n))
    return log ? min * (max / min) ** c : min + c * (max - min)
  }
  const drag = useRef<{ y: number; n: number } | null>(null)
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

  return (
    <div className={`knob ${auto ? 'automated' : ''}`} data-t={dataT} title={`${label}: drag up/down, double-click to reset`}>
      <div
        role="slider" tabIndex={0} data-nav aria-label={ariaLabel} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={format(value)}
        style={{ width: size, height: size }}
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, n } }}
        onPointerMove={e => { if (drag.current) onChange(fromN(drag.current.n + (drag.current.y - e.clientY) / 150)) }}
        onPointerUp={() => { drag.current = null }}
        onDoubleClick={() => onChange(def)}
        onKeyDown={e => {
          const step = e.shiftKey ? 0.1 : 0.01
          const to = { ArrowUp: n + step, ArrowDown: n - step, PageUp: n + 0.1, PageDown: n - 0.1, Home: 0, End: 1 }[e.key]
          if (to === undefined) return
          e.preventDefault(); e.stopPropagation()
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
      <span className="knob-value">{format(value)}</span>
    </div>
  )
}
