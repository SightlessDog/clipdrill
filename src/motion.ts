// Motion helpers for the marketing pages. CSS does the animating (src/styles.css, "Motion"); this only says when.
import { useEffect, useRef, useState } from 'react'

/** The route change in progress (main.tsx): entrances wait for it, so they never play under the cross-fade. */
let settled: Promise<unknown> = Promise.resolve()
export const routeChanging = (p: Promise<unknown>) => { settled = p.catch(() => {}) }

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * When the element came into view: 'now' if it was on screen on arrival (it arrives with the page), 'later' if it was
 * scrolled to. Without IntersectionObserver, or with less motion asked for, it is 'now' at once: nothing stays hidden.
 */
export function useInView<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState<false | 'now' | 'later'>(() => (typeof IntersectionObserver === 'undefined' || calm() ? 'now' : false))
  useEffect(() => {
    if (seen || !ref.current) return
    let first = true
    const io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) { io.disconnect(); setSeen(first ? 'now' : 'later') }
      first = false
    }, { rootMargin: '0px 0px -12% 0px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [seen])
  return [ref, seen] as const
}

const played = new Set<string>()
/**
 * A one-time sequence per page load (`key`), started when the element is in view and the route change has settled,
 * and switched off after `ms`, so later state changes (a pad turned on, a lesson finished) never restart it.
 */
export function useOnce<T extends Element>(key: string, ms: number) {
  const [ref, seen] = useInView<T>()
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!seen || calm()) return
    settled.then(() => {
      if (played.has(key)) return
      played.add(key); setOn(true)
      setTimeout(() => setOn(false), ms)
    })
  }, [seen, key, ms])
  return [ref, on] as const
}
