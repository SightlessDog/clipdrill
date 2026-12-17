import { useRef, type CSSProperties, type Ref } from 'react'

export function HeightDivider({ className, label, min, max, height, resize, style, ref }: {
  className: string; label: string; min: number; max: number; height: number
  resize: (height: number | null) => void; style?: CSSProperties; ref?: Ref<HTMLDivElement>
}) {
  const drag = useRef<{ y: number; height: number } | null>(null)
  const change = (value: number) => resize(Math.round(Math.max(min, Math.min(max, value))))
  return (
    <div className={className} ref={ref} style={style} role="separator" aria-orientation="horizontal"
      tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max}
      aria-valuenow={height} aria-valuetext={`${height} pixels`}
      title="Drag to resize · Double-click to reset"
      onPointerDown={e => {
        if (e.button !== 0 || !e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { y: e.clientY, height }
      }}
      onPointerMove={e => {
        if (drag.current && e.currentTarget.hasPointerCapture(e.pointerId)) {
          change(drag.current.height + drag.current.y - e.clientY)
        }
      }}
      onLostPointerCapture={() => { drag.current = null }}
      onDoubleClick={() => resize(null)}
      onKeyDown={e => {
        if (e.key === 'ArrowUp') change(height + 16)
        else if (e.key === 'ArrowDown') change(height - 16)
        else if (e.key === 'Enter') resize(null)
        else return
        e.stopPropagation()
        e.preventDefault()
      }}
    />
  )
}
