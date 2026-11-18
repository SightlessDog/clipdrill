import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'

const STAR = 'M12 0C13 8 16 11 24 12 16 13 13 16 12 24 11 16 8 13 0 12 8 11 11 8 12 0Z'
const COLORS = ['var(--amber)', 'var(--signal)', 'var(--led)', '#fff']
/** When the dots reach the counter, in seconds. The counter in the nav starts to climb at the same moment (XP_LAND_MS). */
const LAND = 0.55
export const XP_LAND_MS = LAND * 1000

const vars = (v: Record<string, string | number>) => v as CSSProperties

function Spark({ i, n, near, far, delay, size = 1, ox = 0, oy = 0 }: { i: number; n: number; near: number; far: number; delay: number; size?: number; ox?: number; oy?: number }) {
  // Spread evenly around the circle, with every second one thrown further, so the burst is round but not regular.
  const angle = (i / n) * Math.PI * 2 + (i % 2 ? 0.35 : -0.2), dist = i % 2 ? far : near
  return (
    <svg className="xp-spark" viewBox="0 0 24 24" style={vars({
      '--ox': `${ox}px`, '--oy': `${oy}px`, '--sx': `${Math.cos(angle) * dist}px`, '--sy': `${Math.sin(angle) * dist}px`,
      '--r': `${i % 2 ? 90 : -90}deg`, '--s': `${(i % 3 === 0 ? 28 : 18) * size}px`, '--d': `${delay + (i % 3) * 0.04}s`, color: COLORS[i % COLORS.length],
    })}>
      <path d={STAR} />
    </svg>
  )
}

/**
 * XP collected: sparkles where it was earned, dots that fly to the XP counter in the nav, sparkles where they land.
 * Put it inside the element the XP comes from. It draws on the page, not in that element, and takes no clicks.
 * With "reduce motion" it draws nothing; the counter then changes at once.
 */
export function XpBurst() {
  const anchor = useRef<HTMLSpanElement>(null)
  const [at, setAt] = useState<{ x: number; y: number; dx: number; dy: number; land: boolean } | null>(null)
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const el = anchor.current?.parentElement
    if (!el) return
    // The element's own box is wrong while the box around it is still popping in (scaled about its centre): that
    // put the sparkles 20 px beside the XP amount. The centre of the popping box does not move, and the place of
    // the element inside it comes from the layout, which a scale does not change.
    const host = el.offsetParent instanceof HTMLElement ? el.offsetParent : null
    const box = (host ?? el).getBoundingClientRect()
    const inside = (size: 'Width' | 'Height', start: 'Left' | 'Top') => (host ? host[`client${start}`] + el[`offset${start}`] + el[`offset${size}`] / 2 - host[`offset${size}`] / 2 : 0)
    const x = box.left + box.width / 2 + inside('Width', 'Left'), y = box.top + box.height / 2 + inside('Height', 'Top')
    const to = document.querySelector('.xp-chip .xp-n')?.getBoundingClientRect()
    const land = !!to && to.width > 0
    setAt({ x, y, dx: land ? to!.left + to!.width / 2 - x : 0, dy: land ? to!.top + to!.height / 2 - y : 0, land })
  }, [])
  return (
    <>
      <span ref={anchor} hidden />
      {at && createPortal(
        <div className="xp-burst" aria-hidden style={{ left: at.x, top: at.y }}>
          {Array.from({ length: 12 }, (_, i) => <Spark key={`a${i}`} i={i} n={12} near={52} far={96} delay={0} />)}
          {at.land && Array.from({ length: 5 }, (_, i) => (
            <i key={`d${i}`} className="xp-dot" style={vars({ '--kx': `${(i - 2) * 9}px`, '--ky': `${i % 2 ? -10 : 6}px`, '--dx': `${at.dx}px`, '--dy': `${at.dy}px`, '--d': `${i * 0.05}s` })} />
          ))}
          {at.land && Array.from({ length: 8 }, (_, i) => <Spark key={`b${i}`} i={i} n={8} near={24} far={44} delay={LAND} size={0.75} ox={at.dx} oy={at.dy} />)}
        </div>,
        document.body,
      )}
    </>
  )
}
