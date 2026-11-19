// Toasts and the confirm dialog of the design system (canvas boards 5c). One host, mounted in main.tsx.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useT } from './i18n/useT.ts'

export type ToastKind = 'done' | 'info' | 'check' | 'error' | 'xp'
interface Toast { id: number; kind: ToastKind; text: string; tag?: string }
interface Ask { text: string; yes: string; danger: boolean; done: (yes: boolean) => void }

let state: { toasts: Toast[]; ask: Ask | null } = { toasts: [], ask: null }
const subs = new Set<() => void>()
const set = (next: typeof state) => { state = next; subs.forEach(f => f()) }
let ids = 0

/** How long a toast stays. An error stays until it is closed. */
export const TOAST_MS = 4000
/** Show a toast. One is on screen at a time; the next waits. `tag`: the word beside the lamp, when the kind's own does not fit. */
export function toast(kind: ToastKind, text: string, tag?: string) {
  if (state.toasts.some(x => x.kind === kind && x.text === text)) return // the same message is not queued twice
  set({ ...state, toasts: [...state.toasts, { id: ++ids, kind, text, tag }] })
}
const close = (id: number) => set({ ...state, toasts: state.toasts.filter(x => x.id !== id) })

/** Ask before something is lost. Resolves to true when the person confirms. `yes`: the label of the confirming button. */
export function ask(text: string, yes: string, danger = true): Promise<boolean> {
  state.ask?.done(false)
  return new Promise(done => set({ ...state, ask: { text, yes, danger, done } }))
}
/**
 * Share text or a link: the phone's own share sheet on a touch screen, else the clipboard and a toast that says so.
 * `copied`: the toast text, already translated.
 */
export async function shareOrCopy(data: { text?: string; url?: string; title?: string }, copied: string) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { return void await navigator.share(data) } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  try {
    await navigator.clipboard.writeText([data.text, data.url].filter(Boolean).join('\n'))
    toast('done', copied)
  } catch { toast('error', COPY_FAILED) }
}
/** Shown when the browser refuses the clipboard. Translated in src/i18n/site.ts; ui.tsx sets it from the course language. */
let COPY_FAILED = 'Copying did not work in this browser. Try another browser.'

const answer = (yes: boolean) => { const a = state.ask; set({ ...state, ask: null }); a?.done(yes) }

export function UiHost() {
  const s = useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => state)
  const t = useT()
  const first = s.toasts[0]
  useEffect(() => {
    if (!first || first.kind === 'error') return
    const timer = setTimeout(() => close(first.id), TOAST_MS)
    return () => clearTimeout(timer)
  }, [first])
  const dialog = useRef<HTMLDialogElement>(null)
  // The native dialog keeps the focus inside, closes on Escape and dims the page.
  // The focus starts on Cancel: Enter must not confirm a deletion by accident.
  useEffect(() => { if (s.ask && !dialog.current?.open) { dialog.current?.showModal(); dialog.current?.querySelector<HTMLElement>('[data-t="ask-no"]')?.focus() } }, [s.ask])
  COPY_FAILED = t('Copying did not work in this browser. Try another browser.')
  const TAG: Record<ToastKind, string> = { done: t('DONE'), info: t('INFO'), check: t('CHECK'), error: t('ERROR'), xp: 'XP' }
  return (
    <>
      {first && (
        <div className={`toast toast-${first.kind}`} role={first.kind === 'error' ? 'alert' : 'status'} data-t="toast" key={first.id}>
          <i className="toast-lamp" aria-hidden />
          <b className="toast-tag">{first.tag ?? TAG[first.kind]}</b>
          <span className="toast-text">{first.text}</span>
          <button className="toast-x" aria-label={t('Close')} onClick={() => close(first.id)}>×</button>
        </div>
      )}
      {s.ask && (
        <dialog className="modal ask" ref={dialog} data-t="ask" onCancel={e => { e.preventDefault(); answer(false) }}>
          <p>{s.ask.text}</p>
          <div className="modal-actions">
            <button className={`btn ${s.ask.danger ? 'btn-danger' : 'btn-ink'}`} data-t="ask-yes" onClick={() => answer(true)}>{s.ask.yes}</button>
            <button className="btn btn-ghost" data-t="ask-no" onClick={() => answer(false)}>{t('Cancel')}</button>
          </div>
        </dialog>
      )}
    </>
  )
}
