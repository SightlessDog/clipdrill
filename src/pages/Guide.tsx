import { createPortal } from 'react-dom'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DawState } from '../daw/model.ts'
import type { Step, Target } from '../lessons.ts'
import { isMac } from '../daw/Daw.tsx'
import { useT } from '../i18n/useT.ts'

const KEY_LABEL: Record<string, string> = isMac ? { Cmd: '⌘', Shift: '⇧' } : { Cmd: 'Ctrl' }

// Default action label per kind of control, when the lesson doesn't give one.
const DEFAULT_LABEL: [RegExp, string][] = [
  [/^cell-/, 'Click'], [/^launch-/, 'Click ▶'], [/^(scene|slot|track|solo|activator|metronome|play|stop)/, 'Click'],
  [/^(knob|pan|fader)-/, 'Drag ↕'], [/^browser-/, 'Drag or double-click'], [/^tab-/, 'Click or ⇧Tab'], [/^views$/, 'Press Tab'],
]

interface Ring { x: number; y: number; w: number; h: number; label?: string }

/** Which ids to point at when the step's own targets are not on screen (wrong view or panel). */
function fallback(state: DawState, ids: string[]): Target[] {
  if (state.view !== 'session' && ids.some(id => /^(slot|launch|scene|track|stop|solo|activator|fader|pan)/.test(id))) return [['views', 'Press Tab to go back']]
  if (state.view === 'session' && ids.some(id => /^(arr-(clip|lane|bar)|auto-)/.test(id))) return [['views', 'Press Tab']]
  if (!state.autoMode && ids.some(id => /^auto-(\d|show|lane)/.test(id))) return [['auto-mode', 'Press A']]
  if (state.detail !== 'clip' && ids.some(id => /^(cell|clip|velocity|roll)/.test(id))) return [['tab-clip', 'Open Clip view']]
  if (state.detail !== 'devices' && ids.some(id => /^(knob|power|sidechain)/.test(id))) return [['tab-devices', 'Open Device view']]
  // A Browser item that is not on screen: its category is not open.
  const item = ids.find(id => id.startsWith('browser-'))
  if (item) return [[item === 'browser-Drum Kit' ? 'cat-Drums' : /^browser-(Bass|Keys)$/.test(item) ? 'cat-Instruments' : 'cat-Audio Effects', 'Click']]
  return []
}

/** Coach marks: rings + labels on the exact controls a step needs, plus a live keycap prompt for shortcuts. */
export function Guide({ state, step, container }: { state: DawState; step: Step | undefined; container: React.RefObject<HTMLElement | null> }) {
  const t = useT()
  const [tabs, setTabs] = useState<Element | null>(null)
  useEffect(() => { setTabs(container.current?.querySelector('.detail-tabs') ?? null) }, [container])
  const [rings, setRings] = useState<Ring[]>([])
  const last = useRef('')
  const scrolledFor = useRef('')
  const targets = useRef<Target[]>([])

  const list = step?.at?.(state) ?? []
  targets.current = list
  const key = JSON.stringify(list)

  useEffect(() => {
    let raf = 0
    const measure = () => {
      raf = 0
      const box = container.current
      if (!box) return
      const find = (id: string) => box.querySelector<HTMLElement>(`[data-t="${CSS.escape(id)}"]`)
      const norm = (t: Target) => (typeof t === 'string' ? { id: t, label: undefined } : { id: t[0], label: t[1] })
      // Shortcut sheet open: stay out of the way.
      let items = box.querySelector('.sheet-bg') ? [] : targets.current.map(norm).map(t => ({ ...t, el: find(t.id) })).filter(t => t.el)
      if (!items.length && targets.current.length && !box.querySelector('.sheet-bg'))
        items = fallback(state, targets.current.map(t => norm(t).id)).map(norm).map(t => ({ ...t, el: find(t.id) })).filter(t => t.el)
      // Bring the first target into view once per new target set (e.g. step 31 in a 2-bar clip).
      const first = items[0]?.el
      if (first && scrolledFor.current !== key) { scrolledFor.current = key; first.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }
      const b = box.getBoundingClientRect()
      const next = items.flatMap(({ el, id, label }, i): Ring[] => {
        const r = el!.getBoundingClientRect()
        // Skip targets scrolled out of their pane.
        const pane = el!.closest('.roll, .session, .chain, .browser')?.getBoundingClientRect()
        if (pane && (r.right < pane.left || r.left > pane.right || r.bottom < pane.top || r.top > pane.bottom)) return []
        const lbl = i === 0 ? label ?? DEFAULT_LABEL.find(([re]) => re.test(id))?.[1] : label
        return [{ x: r.left - b.left + box.scrollLeft, y: r.top - b.top + box.scrollTop, w: r.width, h: r.height, label: lbl }]
      })
      // One label per distinct instruction: eight rings saying "Click" is noise.
      const seen = new Set<string>()
      for (const r of next) { if (r.label && seen.has(r.label)) r.label = undefined; else if (r.label) seen.add(r.label) }
      const sig = JSON.stringify(next.map(r => [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h), r.label]))
      if (sig !== last.current) { last.current = sig; setRings(next) }
    }
    const box = container.current
    if (!box) return
    const schedule = () => { if (!raf) raf = requestAnimationFrame(measure) }
    const resize = new ResizeObserver(schedule)
    resize.observe(box)
    const changes = new MutationObserver(schedule)
    const daw = box.querySelector('.daw')
    if (daw) {
      resize.observe(daw)
      const editor = daw.querySelector('.detail')
      if (editor) resize.observe(editor)
      const velocity = daw.querySelector('.lane-key')
      if (velocity) resize.observe(velocity)
      changes.observe(daw, { childList: true, subtree: true })
    }
    box.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    schedule()
    return () => {
      cancelAnimationFrame(raf)
      resize.disconnect()
      changes.disconnect()
      box.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
    }
    // `state` is read inside fallback; re-subscribe when it changes so the closure stays current.
  }, [container, key, state])

  const combos = [...(step?.text.matchAll(/\[\[(.+?)\]\]/g) ?? [])].map(m => m[1])

  return (
    <div className="guide" aria-hidden>
      {rings.map((r, i) => (
        <div key={i} className="ring" style={{ left: r.x - 4, top: r.y - 4, width: r.w + 8, height: r.h + 8 }}>
          {r.label && <Label text={t(r.label)} ring={r} />}
        </div>
      ))}
      {combos.length > 0 && tabs && createPortal(<KeyPrompt combos={combos} />, tabs)}
    </div>
  )
}

/** Label above its ring (below if no room), shifted sideways so it stays inside the stage; the arrow keeps pointing at the ring. */
function Label({ text, ring }: { text: string; ring: Ring }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    // Computed from the ring's target box, not the DOM: the ring may still be sliding there (CSS transition).
    const el = ref.current!
    const stage = el.closest('.stage')!
    const pad = 8, gap = 13 // ring outset 4 + arrow 9
    const half = el.offsetWidth / 2, cx = ring.x + ring.w / 2
    const min = stage.scrollLeft + pad + half, max = stage.scrollLeft + stage.clientWidth - pad - half
    el.style.setProperty('--dx', `${Math.round(Math.min(Math.max(cx, min), max) - cx)}px`)
    el.classList.toggle('below', ring.y - gap - el.offsetHeight < stage.scrollTop + pad)
  }, [text, ring.x, ring.y, ring.w, ring.h])
  return <span ref={ref} className="ring-label">{text}</span>
}

const norm = (e: KeyboardEvent) => {
  if (e.key === 'Meta' || e.key === 'Control') return 'Cmd'
  if (e.key === ' ') return 'Space'
  if (e.key === 'Backspace') return 'Delete'
  return { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key)
}

/** Inline "Press ⌘ ⇧ M" panel whose keycaps light up while held. */
function KeyPrompt({ combos }: { combos: string[] }) {
  const t = useT()
  const [down, setDown] = useState<Set<string>>(new Set())
  useEffect(() => {
    const on = (e: KeyboardEvent) => setDown(s => new Set(s).add(norm(e)))
    const off = (e: KeyboardEvent) => setDown(s => { const n = new Set(s); n.delete(norm(e)); if (e.key === 'Meta') n.clear(); return n })
    const clear = () => setDown(new Set())
    addEventListener('keydown', on, true); addEventListener('keyup', off, true); addEventListener('blur', clear)
    return () => { removeEventListener('keydown', on, true); removeEventListener('keyup', off, true); removeEventListener('blur', clear) }
  }, [])
  return (
    <div className="key-prompt" aria-hidden>
      <span>{t('Press')}</span>
      {combos.map((c, i) => (
        <span key={i} className="combo">
          {i > 0 && <span className="then">{t('then')}</span>}
          {c.split('+').map((k, j) => <Fragment key={j}><kbd className={down.has(k) ? 'down' : ''}>{KEY_LABEL[k] ?? k}</kbd></Fragment>)}
        </span>
      ))}
    </div>
  )
}
