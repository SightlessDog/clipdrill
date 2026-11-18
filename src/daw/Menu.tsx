import { useLayoutEffect, useRef } from 'react'

export interface MenuItem { label: string; keys?: string; disabled?: boolean; run: () => void }
/** `back`: the element that had focus when the menu opened; focus returns there. */
export interface MenuAt { x: number; y: number; items: MenuItem[]; back: HTMLElement | null }

/**
 * The simulator's context menu (manual, Live Keyboard Shortcuts, "Using Live's Context Menu"). One flat list.
 * It takes the keyboard while it is open: no key reaches the simulator's own handler.
 * ponytail: stays open when the page scrolls or the window loses focus; close it there if that ever confuses.
 */
export function Menu({ at, onClose }: { at: MenuAt; onClose: (run?: () => void) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  const enabled = () => [...ref.current!.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')]
  useLayoutEffect(() => {
    const el = ref.current!
    el.showPopover?.() // top layer: no parent can clip it
    const r = el.getBoundingClientRect()
    el.style.left = `${Math.max(4, Math.min(at.x, innerWidth - r.width - 4))}px`
    el.style.top = `${Math.max(4, Math.min(at.y, innerHeight - r.height - 4))}px`
    ;(enabled()[0] ?? el).focus()
    const out = (e: PointerEvent) => { if (!el.contains(e.target as Node)) close.current() }
    document.addEventListener('pointerdown', out, true)
    return () => document.removeEventListener('pointerdown', out, true)
  }, [at])
  return (
    <div ref={ref} className="menu" popover="manual" role="menu" tabIndex={-1} data-t="menu"
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => {
        e.preventDefault(); e.stopPropagation()
        const list = enabled(), i = list.indexOf(document.activeElement as HTMLElement)
        if (e.key === 'Escape' || e.key === 'Tab') onClose()
        else if (e.key === 'ArrowDown') list[(i + 1) % list.length]?.focus()
        else if (e.key === 'ArrowUp') list[i <= 0 ? list.length - 1 : i - 1]?.focus()
        else if ((e.key === 'Enter' || e.key === ' ') && i >= 0) list[i].click()
      }}>
      {at.items.map(it => (
        <div key={it.label} role="menuitem" tabIndex={-1} aria-disabled={!!it.disabled} onClick={() => { if (!it.disabled) onClose(it.run) }}>
          <span>{it.label}</span>{it.keys && <kbd>{it.keys}</kbd>}
        </div>
      ))}
    </div>
  )
}
