import { useEffect, useRef, useState } from 'react'
import { useEngine } from './useEngine.ts'
import { useT } from '../i18n/useT.ts'
import { render, wav } from './audio.ts'
import { HeightDivider } from './HeightDivider.tsx'
import { ClipEditor } from './ClipEditor.tsx'
import { DeviceChain, DeviceGlyph } from './Devices.tsx'
import { Session } from './Session.tsx'
import { Arrangement } from './Arrangement.tsx'
import { Menu, type MenuAt, type MenuItem } from './Menu.tsx'
import { BASE_TRACKS, INSTRUMENTS, MAX_DEVICES, MAX_TRACKS, SCENES, STEPS_PER_BAR, historyLog, isKit, selectedClip, selectedSlot, sessionRange, selectedTrack, arrangementRange, type Action, type Clip, type DawState, type DeviceType, type Dispatch, type Kind, type Note } from './model.ts'

const CATEGORIES = ['Drums', 'Instruments', 'Audio Effects']
const EFFECTS: { type: DeviceType; desc: string }[] = [
  { type: 'Auto Filter', desc: 'Sweepable low-pass filter' },
  { type: 'Chorus-Ensemble', desc: 'Thickens a sound with moving copies of itself' },
  { type: 'Compressor', desc: 'Controls dynamics' },
  { type: 'Delay', desc: 'Echoes in time with the song' },
  { type: 'EQ Eight', desc: 'Cuts or boosts frequency ranges' },
  { type: 'Reverb', desc: 'Adds room and space' },
  { type: 'Saturator', desc: 'Adds warmth, grit or distortion' },
  { type: 'Utility', desc: 'Sets the gain and the stereo width' },
]

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const MOD = isMac ? '⌘' : 'Ctrl'
const ALT = isMac ? '⌥' : 'Alt'

type Zone = 'session' | 'clip' | 'devices' | 'browser'
const zoneOf = (el: Element): Zone =>
  el.closest('.roll, .clip-props') ? 'clip' : el.closest('.chain') ? 'devices' : el.closest('.browser') ? 'browser' : 'session'

/** What Undo restores. Transport, selection, view and launch state are not part of it, as in Live. */
type Doc = Pick<DawState, 'tracks' | 'arr' | 'auto' | 'tempo'>
const docOf = (s: DawState): Doc => ({ tracks: s.tracks, arr: s.arr, auto: s.auto, tempo: s.tempo })
// By reference first. The deep check is for a state rebuilt by `sanitize` (teacher control), where every object is new.
const sameDoc = (a: DawState, b: DawState) =>
  (a.tracks === b.tracks && a.arr === b.arr && a.auto === b.auto && a.tempo === b.tempo) || JSON.stringify(docOf(a)) === JSON.stringify(docOf(b))
const UNDO_STEPS = 100

const ARROWS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }

/** `synth`: false hides the synth panel (lessons, whose steps are about Live's own devices). */
type Reference = { matches: (state: DawState) => boolean; file: string }
export function Daw({ state, dispatch, synth = true, reference, guided = false }: { state: DawState; dispatch: Dispatch; synth?: boolean; guided?: boolean; reference?: Reference }) {
  const { engine, pos, at: song } = useEngine(state)
  useEffect(() => { engine?.warm() }, [engine]) // library instruments: wanted wherever the whole simulator is on screen
  const [velocityHeight, setVelocityHeight] = useState<number | null>(null)
  const [category, setCategory] = useState('Audio Effects')
  const browse = (cat: string) => {
    setCategory(cat)
    dispatch({ type: 'mark', value: `cat:${cat}` })
  }
  const root = useRef<HTMLDivElement>(null)
  const browseInstruments = () => {
    browse('Instruments')
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('.browser li')?.focus())
  }
  const nameInput = useRef<HTMLInputElement>(null)
  const [sheet, setSheet] = useState<false | 'keys' | 'export'>(false)
  const clicked = useRef<Zone>('session') // the area the learner clicked last
  const typed = useRef('') // digits typed for "set velocity"
  const titleT = useRef<number | null>(null) // the track whose title was clicked last, until something else is clicked (Safari does not focus a clicked button)
  // The note editor's insert marker (manual, Editing MIDI: "Clicking in the MIDI Note Editor selects a point in time,
  // represented by a flashing insert marker"). Paste lands there. It belongs to one clip; another clip starts at 0.
  const [mark, setMark] = useState<{ t: number; s: number; step: number } | null>(null)
  const markStep = mark && state.sel && mark.t === state.sel.t && mark.s === state.sel.s ? mark.step : 0
  const [menu, setMenu] = useState<MenuAt | null>(null)
  const live = useRef({ state, sheet, markStep, menu })
  live.current = { state, sheet, markStep, menu }
  const markAt = (step: number) => { const sel = live.current.state.sel; if (sel) setMark({ ...sel, step }) }
  // Edit > Cut / Copy / Paste. The clipboard is the simulator's own: not in the state and not the system clipboard.
  const clipboard = useRef<{ notes?: Note[]; clip?: Clip; range?: (Clip | null)[][] }>({})
  /** Cut, Copy or Paste in the note editor (`notes`) or on the selected Session slot. One path for the shortcut and the context menu. True when it did something. */
  const edit = (key: 'x' | 'c' | 'v', notes: boolean, via?: 'kbd') => {
    const st = live.current.state, c = selectedClip(st), board = clipboard.current
    if (notes) {
      // Selected notes; Paste starts at the insert marker (manual, Editing MIDI, "Moving Notes").
      if (key === 'v') { if (board.notes) dispatch({ type: 'pasteNotes', notes: board.notes, at: live.current.markStep }, via); return !!board.notes }
      const picked = c ? st.selNotes.map(i => c.notes[i]).filter(Boolean) : []
      if (!picked.length) return false
      board.notes = picked
      if (key === 'x') dispatch({ type: 'cutNotes' }, via)
      return true
    }
    if (st.view !== 'session' || st.sel?.track) return false
    // The selected Session clip (manual, Session View: clips move "by using Copy and Paste"); Paste fills the selected empty slot.
    if (key === 'v' && board.range) { dispatch({ type: 'pasteRange', clips: board.range }, via); return true }
    if (key === 'v') { if (board.clip) dispatch({ type: 'pasteClip', clip: board.clip }, via); return !!board.clip }
    if (st.sel?.anchor && !st.sel.track) {
      const { clips } = sessionRange(st)
      if (!clips.flat().some(Boolean)) return false
      board.range = clips
      board.clip = undefined
    } else {
      if (!c) return false
      board.clip = c
      board.range = undefined
    }
    if (key === 'x') dispatch({ type: 'cutClip' }, via)
    return true
  }
  const rename = () => { dispatch({ type: 'detail', to: 'clip' }); requestAnimationFrame(() => nameInput.current?.select()) }

  // Undo history (Edit > Undo / Redo). It lives here and not in the state, so saved sets, class sync and lesson checks keep their shape.
  const hist = useRef({ undo: [] as Doc[], redo: [] as Doc[], prev: state, cut: true, pending: null as { state: DawState; dir: 'undo' | 'redo' } | null })
  const [can, setCan] = useState({ undo: false, redo: false })
  useEffect(() => {
    const h = hist.current, prev = h.prev
    h.prev = state
    if (state === prev) return
    if (h.pending?.state === state) {
      // Our own undo or redo arrived: move the step to the other stack.
      const { dir } = h.pending
      ;(dir === 'undo' ? h.undo : h.redo).pop()
      ;(dir === 'undo' ? h.redo : h.undo).push(docOf(prev))
    } else if (state.log[prev.log.length] === 'undo:kbd' && state.log.at(-1)?.startsWith('undo:kbd:note:')) {
      // A demonstrated undo also needs a redo entry for the learner's next step.
      h.undo.pop()
      h.redo.push(docOf(prev))
    } else if (state.log !== prev.log && !(state.log.length >= prev.log.length && prev.log.every((x, i) => x === state.log[i]))) {
      // The action trail was replaced, not continued: a `load` from outside (New set, open a set, lesson reset, solution replay).
      h.undo = []; h.redo = []
    } else if (!sameDoc(prev, state)) {
      // One gesture is one step: `reduce` logs a run of a continuous action once, so an unchanged trail means the same
      // drag. A new press of the pointer or of a key always starts a new step (two drags of one fader are two steps).
      if (h.cut || state.log !== prev.log) { h.undo.push(docOf(prev)); if (h.undo.length > UNDO_STEPS) h.undo.shift() }
      h.redo = []
      h.cut = false
    }
    h.pending = null
    setCan(c => (c.undo === !!h.undo.length && c.redo === !!h.redo.length ? c : { undo: !!h.undo.length, redo: !!h.redo.length }))
  }, [state])
  const step = (dir: 'undo' | 'redo', via?: 'kbd') => {
    const h = hist.current, st = live.current.state, d = (dir === 'undo' ? h.undo : h.redo).at(-1)
    if (!d) return
    // The old document under the current transport, view and selection. Selections that point into the document are
    // cleared. ponytail: when the number of tracks changes, the launched clips stop and the lanes show Volume again.
    const n = d.tracks.length, same = n === st.tracks.length
    const next: DawState = {
      ...st, ...d, selNotes: [], arrSel: null, loopSel: false, sel: st.sel && { t: Math.min(st.sel.t, n - 1), s: st.sel.s },
      playingSlot: d.tracks.map((tr, i) => { const p = same ? st.playingSlot[i] : null; return p !== null && tr.clips[p] ? p : null }),
      over: d.tracks.map((_, i) => same && st.over[i]), autoShow: d.tracks.map((tr, i) => (same && (st.autoShow[i] === 'volume' || tr.devices.some(x => st.autoShow[i].startsWith(x.id + ':'))) ? st.autoShow[i] : 'volume')),
      log: historyLog(st, { ...st, ...d }, dir, via),
    }
    // ponytail: `load` is refused over the network, so a teacher in control of a student's simulator cannot undo there.
    // To lift it, send undo as its own action and keep the history where the state lives.
    h.pending = { state: next, dir }
    dispatch({ type: 'load', state: next })
  }
  // Arrangement recording: while Record is on, every stretch of a launched Session clip is written to the timeline.
  // Stretches start and end on bar lines, which is what Live's default 1 Bar launch quantization gives.
  // The engine does not loop while Record is on (audio.ts, `advance`), so this position only moves forward during a recording.
  const at = useRef(0) // last known song position in steps
  if (song >= 0) at.current = song
  const open = useRef<({ slot: number; start: number } | null)[]>([])
  useEffect(() => {
    const bar = (x: number) => Math.round(x / STEPS_PER_BAR) * STEPS_PER_BAR
    if (state.playing && pos < 0) at.current = state.insert // playback just started
    state.tracks.forEach((_, t) => {
      const was = open.current[t], slot = state.rec && state.playing ? state.playingSlot[t] : null
      if (was && was.slot !== slot) {
        dispatch({ type: 'arrRecord', t, slot: was.slot, start: was.start, len: Math.max(STEPS_PER_BAR, bar(at.current) - was.start) })
        open.current[t] = null
      }
      if (slot !== null && !open.current[t]) open.current[t] = { slot, start: bar(at.current) }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.rec, state.playing, state.playingSlot, dispatch])

  /**
   * The context menu of what `target` is in, opened at x, y. False when that place has none. As in Live, it first
   * selects what it was opened on. Every entry sends what the shortcut, button or double-click for it already sends.
   */
  const openMenu = (target: Element, x: number, y: number) => {
    const st = live.current.state, board = clipboard.current
    const ids = (el: HTMLElement | null, re: RegExp) => re.exec(el?.dataset.t ?? '')?.slice(1).map(Number)
    const focusT = (id: string) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-t="${id}"]`)?.focus())
    const control = target.closest<HTMLElement>('.knob, .fader-wrap'), ctl = control?.querySelector<HTMLElement>('[role="slider"], .fader')
    const head = target.closest<HTMLElement>('[data-t^="device-head-"]')
    const title = target.closest<HTMLElement>('[data-t^="track-"], [data-t^="arr-track-"]')
    const slot = target.closest<HTMLElement>('[data-t^="slot-"]')
    const block = target.closest<HTMLElement>('[data-t^="arr-clip-"]')
    let focus: HTMLElement | null = null, items: MenuItem[], n: number[] | undefined
    if (control && ctl) {
      focus = ctl
      // "Return to Default" (manual, "Adjusting Values"). The control resets on a double-click already (Knob.tsx, the
      // fader in Session.tsx), so the entry sends it that double-click. An automated control gets no more entries.
      items = [{ label: 'Return to Default', keys: control.matches('.knob') ? 'Delete' : undefined, run: () => ctl.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) }]
    } else if ((n = ids(head, /^device-head-(\d+)-(\d+)$/))) {
      const [t, i] = n, list = st.tracks[t].devices, d = list[i]
      if (!d) return false
      focus = head
      const picked = [...(root.current?.querySelectorAll<HTMLElement>('.device.selected[data-dev]') ?? [])].map(el => Number(el.dataset.dev))
      const group = picked.includes(d.id) ? picked : [d.id]
      const at = list.findIndex(item => group.includes(item.id))
      items = [
        { label: d.on ? 'Deactivate' : 'Activate', run: () => dispatch({ type: 'toggleDevice', t, id: d.id }) },
        { label: 'Duplicate', keys: `${MOD} D`, disabled: list.length + group.length > MAX_DEVICES, run: () => { dispatch({ type: 'duplicateDevice', t, id: d.id, ids: group }); focusT(`device-head-${t}-${at + group.length}`) } },
        { label: 'Delete', keys: 'Delete', run: () => { dispatch({ type: 'removeDevice', t, id: d.id, ids: group }); focusT(`device-head-${t}-${Math.min(at, list.length - group.length - 1)}`) } },
      ]
    } else if ((n = ids(title, /^(?:arr-)?track-(\d+)$/))) {
      const [t] = n
      if (!selectedTrack(st.sel, t)) dispatch({ type: 'select', t, s: st.sel?.s ?? 0, track: true })
      focus = title
      items = [
        { label: 'Solo', keys: 'S', run: () => dispatch({ type: 'solo', t }) },
        { label: st.tracks[t].mute ? 'Activate' : 'Deactivate', keys: '0', run: () => dispatch({ type: 'mute', t }) },
        { label: 'Delete', keys: 'Delete', disabled: t < BASE_TRACKS, run: () => dispatch({ type: 'deleteTrack', t, group: true }) }, // the course's own three tracks stay
      ]
    } else if ((n = ids(slot, /^slot-(\d+)-(\d+)$/))) {
      const [t, s] = n, clips = st.tracks[t].clips
      if (!selectedSlot(st.sel, t, s)) dispatch({ type: 'select', t, s })
      focus = slot
      items = clips[s] ? [
        { label: 'Launch', keys: 'Enter', run: () => dispatch({ type: 'launch', t, s }) },
        { label: 'Cut', keys: `${MOD} X`, run: () => edit('x', false) },
        { label: 'Copy', keys: `${MOD} C`, run: () => edit('c', false) },
        { label: 'Duplicate', keys: `${MOD} D`, disabled: !clips.some((c, i) => i > s && !c), run: () => dispatch({ type: 'duplicateClip' }) },
        { label: 'Delete', keys: 'Delete', run: () => dispatch({ type: 'deleteClip' }) },
        { label: 'Rename', keys: `${MOD} R`, run: rename },
      ] : [
        { label: 'Insert MIDI Clip', keys: `${MOD} ⇧ M`, run: () => dispatch({ type: 'createClip', t, s }, 'mouse') },
        { label: 'Paste', keys: `${MOD} V`, disabled: !board.clip && !board.range, run: () => edit('v', false) },
      ]
    } else if ((n = ids(block, /^arr-clip-(\d+)-(\d+)$/))) {
      const [t, i] = n
      if (!arrangementRange(st)?.includes(t, st.arr[t][i])) dispatch({ type: 'arrSelect', t, i })
      focus = block
      items = [
        { label: 'Duplicate', keys: `${MOD} D`, run: () => dispatch({ type: 'arrDuplicate' }) },
        { label: 'Delete', keys: 'Delete', run: () => dispatch({ type: 'arrDelete' }) },
      ]
    } else if (target.closest('.roll') && !target.closest('.roll-key, .loop-brace, .lane, .lane-key, .roll-num, .roll-corner')) {
      const c = selectedClip(st), cell = target.closest<HTMLElement>('.cell')
      if (!c) return false
      let picked = st.selNotes.length > 0
      if ((n = ids(cell, /^cell-(\d+)-(\d+)$/))) {
        // On a note: select it, unless it is part of the selection. On the grid: the insert marker goes there, as on a click.
        const [pitch, at] = n, i = c.notes.findIndex(x => x.pitch === pitch && at >= x.step && at < x.step + x.len)
        if (i < 0) markAt(at)
        else if (!st.selNotes.includes(i)) { dispatch({ type: 'selectNotes', ids: [i] }); picked = true }
        focus = cell
      }
      items = [
        { label: 'Cut', keys: `${MOD} X`, disabled: !picked, run: () => edit('x', true) },
        { label: 'Copy', keys: `${MOD} C`, disabled: !picked, run: () => edit('c', true) },
        { label: 'Paste', keys: `${MOD} V`, disabled: !board.notes, run: () => edit('v', true) },
        { label: 'Delete', keys: 'Delete', disabled: !picked, run: () => dispatch({ type: 'deleteNote' }) },
        { label: 'Select All', keys: `${MOD} A`, disabled: !c.notes.length, run: () => dispatch({ type: 'selectAll' }) },
      ]
    } else return false
    focus?.focus({ preventScroll: true })
    setMenu({ x, y, items, back: focus ?? (document.activeElement as HTMLElement | null) })
    return true
  }
  const closeMenu = (run?: () => void) => {
    const back = live.current.menu?.back
    setMenu(null)
    ;(back?.isConnected ? back : root.current)?.focus({ preventScroll: true })
    if (!run) return
    hist.current.cut = true // an entry is a new undo step, like a new press of a key
    run()
    // An entry may remove the element that had focus (a deleted track): the keyboard stays in the simulator.
    requestAnimationFrame(() => { if (document.activeElement === document.body) root.current?.focus({ preventScroll: true }) })
  }

  const clip = selectedClip(state)
  const focusTrack = Math.min(state.sel?.t ?? 0, state.tracks.length - 1)

  useEffect(() => { root.current?.focus({ preventScroll: true }) }, [])

  useEffect(() => {
    const q = (sel: string) => root.current?.querySelector<HTMLElement>(sel) ?? null
    const byT = (id: string) => q(`[data-t="${CSS.escape(id)}"]`)
    const focusSlot = () => { const s = live.current.state.sel; (byT(`slot-${s?.t ?? 0}-${s?.s ?? 0}`) ?? root.current)?.focus() }

    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null
      // Body counts as "in the simulator" so shortcuts keep working after an input blurs.
      if (!el || (el !== document.body && !root.current?.contains(el))) return
      const { state: st, sheet: sheetOpen } = live.current
      const t = e.target as HTMLElement
      const typing = t.tagName === 'SELECT' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range')
      const mod = e.metaKey || e.ctrlKey
      // Keys go to the area that was clicked last (Live's focus), even when the click landed on no control.
      const zone = t === document.body || t === root.current ? clicked.current : zoneOf(t)
      const kbd = (a: Action) => { e.preventDefault(); dispatch(a, 'kbd') }

      // Manual, "Using Live's Context Menu": "The context menu can also be opened using the shortcut Menu or Shift+F10 on Windows".
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
        const r = el.getBoundingClientRect()
        if (!sheetOpen && openMenu(el, r.left + r.width / 2, r.top + r.height / 2)) e.preventDefault()
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        if (sheetOpen) return setSheet(false)
        if (typing) return root.current?.focus()
        if (zone === 'clip' && st.selNotes.length) return dispatch({ type: 'selectNote', i: null }, 'kbd')
        if (zone !== 'session') return focusSlot()
        if (st.arrSel?.anchor) return kbd({ type: 'arrSelect', t: st.arrSel.t, i: st.arrSel.i })
        if (st.sel?.anchor) return kbd({ type: 'select', t: st.sel.t, s: st.sel.s, track: st.sel.track })
        document.querySelector<HTMLElement>('[data-focus-out]')?.focus()
        return
      }
      if (typing) { if (mod && /^[rda]$/i.test(e.key)) e.preventDefault(); return }
      if (e.key === '?') return setSheet(v => (v ? false : 'keys'))
      const key = e.key.toLowerCase()
      // Manual, Live Keyboard Shortcuts, "Editing": Undo is Ctrl+Z / Cmd+Z, Redo is Ctrl+Y (Win) / Cmd+Shift+Z (Mac).
      if (mod && key === 'z') { e.preventDefault(); return step(e.shiftKey ? 'redo' : 'undo', 'kbd') }
      if (e.ctrlKey && key === 'y') { e.preventDefault(); return step('redo', 'kbd') }
      // Manual, "Keyboard Focus and Navigation": Alt/Option + 0 to 5 move focus to the Control Bar, Session View,
      // Arrangement View, Clip View, Device View and Browser. `code`, because Option changes the character on a Mac.
      // The manual does not say what happens when the view is hidden; here it is shown first.
      const area = e.altKey && !mod && !e.shiftKey ? /^Digit([0-5])$/.exec(e.code)?.[1] : undefined
      if (area) {
        e.preventDefault()
        const view = area === '1' ? 'session' : area === '2' ? 'arrangement' : null
        if (view && st.view !== view) dispatch({ type: 'toggleView' }, 'kbd')
        if (area === '3' || area === '4') dispatch({ type: 'detail', to: area === '3' ? 'clip' : 'devices' }, 'kbd')
        clicked.current = area === '3' ? 'clip' : area === '4' ? 'devices' : area === '5' ? 'browser' : 'session'
        const sel = st.sel ?? { t: 0, s: 0 }
        const target: Record<string, () => HTMLElement | null> = {
          0: () => byT('play'),
          1: () => byT(`slot-${sel.t}-${sel.s}`),
          2: () => byT(`arr-track-${sel.t}`),
          3: () => q('.roll [data-r="0"][data-c="0"]') ?? byT('tab-clip'),
          4: () => q('.chain [data-nav]') ?? byT('tab-devices'),
          5: () => q('.browser li'),
        }
        requestAnimationFrame(() => target[area]()?.focus())
        return
      }
      // Manual, "Editing": Cut, Copy and Paste are Ctrl/Cmd + X, C and V. They act on the area that has focus.
      if (mod && !e.shiftKey && (key === 'c' || key === 'x' || key === 'v') && zone !== 'devices' && zone !== 'browser') {
        if (key === 'c' && !window.getSelection()?.isCollapsed) return // text of the page is selected: the browser copies it
        if (edit(key, zone === 'clip', 'kbd')) e.preventDefault()
        return
      }
      // Manual, "Commands for Tracks": "Solo Selected Tracks: S" and "Deactivate Selected Track: 0" (the track's title is selected).
      if (!mod && !e.altKey && key === 's' && zone === 'session' && st.sel) return kbd({ type: 'solo', t: st.sel.t })
      const title = !mod && !e.altKey && e.key === '0' ? /^(?:arr-)?track-(\d+)$/.exec(t.dataset.t ?? '') : null
      if (title) return kbd({ type: 'mute', t: +title[1] })
      // Manual: Home is "Move Insert Marker to Beginning" (Transport; Clip View MIDI Note Editor) and, in the Session
      // View, "Jump to the First Track of the Current Scene".
      if (e.key === 'Home' && !mod) {
        e.preventDefault()
        if (zone === 'clip') return markAt(0)
        if (zone !== 'session') return
        if (st.view === 'arrangement') { if (st.insert) dispatch({ type: 'insert', step: 0 }, 'kbd'); return }
        dispatch({ type: 'select', t: 0, s: st.sel?.s ?? 0 }, 'kbd')
        return byT(`slot-0-${st.sel?.s ?? 0}`)?.focus()
      }
      if (e.key === ' ') return kbd({ type: 'togglePlay' })
      if (e.key === 'Tab') {
        if (!e.shiftKey) return kbd({ type: 'toggleView' })
        kbd({ type: 'toggleDetail' })
        // Follow the panel with keyboard focus so arrows work there right away.
        requestAnimationFrame(() => (q('.roll [data-r="0"][data-c="0"]') ?? q('.chain [data-nav]'))?.focus())
        return
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'm') return kbd({ type: 'createClip' })
      // Manual, Arrangement View, "The Arrangement Loop": Loop Selection is Ctrl L (Win) / Cmd L (Mac).
      if (mod && !e.shiftKey && key === 'l' && st.view === 'arrangement' && zone === 'session') return kbd({ type: 'loopSelection' })
      // Cmd+D duplicates whatever is selected: the loop brace (Duplicate Loop) or the clip.
      if (mod && e.key.toLowerCase() === 'd') {
        // Live: Cmd+D acts on what has focus. Loop brace selected: Duplicate Loop. Session grid: duplicate the clip.
        // In the note editor without the brace it must never copy the Session clip, so it does nothing.
        if (st.loopSel) return kbd({ type: 'dupLoop' })
        if (zone === 'session' && st.view === 'arrangement') return kbd({ type: 'arrDuplicate' })
        if (zone === 'session' && !st.sel?.track) return kbd({ type: 'duplicateClip' })
        return e.preventDefault()
      }
      if (!mod && e.key.toLowerCase() === 'b') return kbd({ type: 'toggleDraw' })
      // A toggles Automation Mode in the Arrangement (View menu).
      if (!mod && e.key.toLowerCase() === 'a' && st.view === 'arrangement') return kbd({ type: 'autoMode' })
      // With notes selected: type a velocity (0-127) and press Enter, as in Live.
      if (zone === 'clip' && st.selNotes.length && !mod && /^\d$/.test(e.key)) { e.preventDefault(); typed.current = (typed.current + e.key).slice(-3); return }
      if (e.key === 'Enter' && typed.current) {
        e.preventDefault()
        dispatch({ type: 'velocity', vel: Math.min(127, +typed.current) }, 'kbd')
        typed.current = ''
        return
      }
      if (e.key !== 'Shift') typed.current = ''
      if (mod && e.key.toLowerCase() === 'a') return kbd({ type: 'selectAll' })
      if (mod && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        return rename()
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        if (e.repeat) return
        // Manual, Live Keyboard Shortcuts, "Commands for Tracks": a track is deleted by selecting its title bar and pressing Delete.
        // The reducer keeps the course's own three tracks. A selected title never deletes the clip below it.
        const head = /^(?:arr-)?track-(\d+)$/.exec(t.dataset.t ?? '')
        const track = head ? +head[1] : t === document.body || t === root.current ? titleT.current : null
        if (track !== null) { titleT.current = null; return dispatch({ type: 'deleteTrack', t: track, group: true }, 'kbd') }
        if (zone === 'clip' && st.selNotes.length) return dispatch({ type: 'deleteNote' }, 'kbd')
        if (zone === 'session') dispatch({ type: st.view === 'arrangement' ? 'arrDelete' : 'deleteClip' }, 'kbd')
        return
      }

      const arrow = ARROWS[e.key]
      // Knobs own ↑/↓ themselves; ←/→ on a knob still navigates.
      if (arrow && t.tagName !== 'INPUT' && !(t.getAttribute('role') === 'slider' && arrow[1])) {
        e.preventDefault()
        const [dx, dy] = arrow
        if (st.braceSel && st.view === 'arrangement' && zone === 'session') {
          // Manual, "The Arrangement Loop", with the brace selected: "The left and right arrow keys nudge the loop brace
          // to the left or right based on the current grid settings", "The up and down arrow keys shift the loop brace
          // left or right in steps based on the loop brace length", "Ctrl (Win) / Cmd (Mac) + the left and right arrow
          // keys shortens or lengthens the loop by the current grid settings" and "+ the up and down arrow keys doubles
          // or halves the loop length". The grid here is one bar. The manual does not say which of up and down goes
          // which way: up moves the brace later, as we know it from Live, and doubles. ponytail: a loop of an odd
          // number of bars is not halved, since the brace stays on bars.
          const B = STEPS_PER_BAR, a = st.loopStart, n = st.loopLen
          const len = !mod ? n : dx ? n + dx * B : dy < 0 ? n * 2 : n / 2
          if (len % B === 0) dispatch({ type: 'loopSet', start: mod ? a : a + (dx ? dx * B : -dy * n), len }, 'kbd')
          return
        }
        if (zone === 'clip') {
          // Cmd+Up/Down adjusts the velocity of the selected notes.
          if (mod && dy && st.selNotes.length) return dispatch({ type: 'velocityBy', delta: -dy }, 'kbd')
          // Live: arrows move selected notes; with nothing selected they move the cursor.
          // Manual, "Selecting Notes and Timeline": selected notes are "moved on the timeline (left and right arrow keys)
          // or transposed (up and down arrow keys)". Shift + up/down moves by an octave.
          if (st.selNotes.length) {
            // Shift + left/right changes the length of the selected notes (manual: "Changing Note Length").
            if (dx && e.shiftKey) return dispatch({ type: 'resizeNotes', dEnd: dx }, 'kbd')
            if (dx) return dispatch({ type: 'moveNotes', dRow: 0, dStep: dx }, 'kbd')
            const drums = st.sel !== null && isKit(st.tracks[st.sel.t].kind)
            // Drum rows are separate sounds, so up/down moves a hit to the next row.
            return dispatch(drums ? { type: 'moveNotes', dRow: dy, dStep: 0 } : { type: 'transpose', semis: -dy * (e.shiftKey ? 12 : 1) }, 'kbd')
          }
          // Nothing selected: move the keyboard cursor between cells (a course aid for keyboard-only use).
          if (t.dataset.r === undefined) return
          // Manual: "You can also move the insert marker to a specific location with the left and right arrow keys".
          const cell = q(`.roll [data-r="${+t.dataset.r + dy}"][data-c="${+(t.dataset.c ?? 0) + dx}"]`)
          if (cell) { cell.focus(); markAt(+cell.dataset.c!) }
          return
        }
        if (zone === 'devices' || zone === 'browser') {
          const list = [...(root.current?.querySelectorAll<HTMLElement>(zone === 'devices' ? '.chain [data-nav]' : '.browser li') ?? [])]
          const i = list.indexOf(t)
          list[Math.max(0, Math.min(list.length - 1, i + (zone === 'devices' ? dx : dy)))]?.focus()
          return
        }
        if (st.view !== 'session') return
        // Session grid: move through slots; the column right of the last track is the scene column.
        const id = t.dataset.t ?? ''
        const m = id.match(/^(?:slot|launch)-(\d+)-(\d+)$/) ?? id.match(/^scene-(\d+)$/)
        let tr = st.sel?.t ?? 0, sc = st.sel?.s ?? 0
        if (m) { if (id.startsWith('scene')) { tr = st.tracks.length; sc = +m[1] } else { tr = +m[1]; sc = +m[2] } }
        else if (!st.sel) { dispatch({ type: 'select', t: 0, s: 0 }); return byT('slot-0-0')?.focus() }
        tr = Math.max(0, Math.min(st.tracks.length, tr + dx))
        sc = Math.max(0, Math.min(SCENES - 1, sc + dy))
        if (tr === st.tracks.length) return byT(`scene-${sc}`)?.focus()
        dispatch({ type: 'select', t: tr, s: sc, extend: e.shiftKey })
        byT(`slot-${tr}-${sc}`)?.focus()
        return
      }
      if (e.key === 'Enter' && zone === 'session') {
        const m = (t.dataset.t ?? '').match(/^slot-(\d+)-(\d+)$/)
        if (m && st.tracks[+m[1]].clips[+m[2]]) kbd({ type: 'launch', t: +m[1], s: +m[2] })
      }
    }
    // Space on a focused button would also "click" it on keyup.
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' && root.current?.contains(document.activeElement) && (e.target as HTMLElement).tagName !== 'INPUT') e.preventDefault()
    }
    // The simulator owns the keyboard on this page: a mouse click anywhere else (hint, replay, toggles)
    // hands focus straight back, so Space and the shortcuts always act on the simulator.
    // Links and text fields keep their focus. Esc is the deliberate way out for keyboard users.
    const reclaim = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      // An entry of the context menu is gone from the page by now; its focus is already where it belongs.
      if (t.closest('.menu') || root.current?.contains(t) || t.closest('a[href], select, textarea, input:not([type=checkbox])')) return
      requestAnimationFrame(() => root.current?.focus({ preventScroll: true }))
    }
    document.addEventListener('click', reclaim)
    const mark = (e: PointerEvent) => { const el = e.target as Element; hist.current.cut = true; const head = /^(?:arr-)?track-(\d+)$/.exec(el.closest<HTMLElement>('[data-t]')?.dataset.t ?? ''); titleT.current = head ? +head[1] : null; if (root.current?.contains(el) && !el.closest('.menu')) clicked.current = zoneOf(el) }
    document.addEventListener('pointerdown', mark, true)
    window.addEventListener('keydown', onKey)
    // A new key press is a new undo step. In the capture phase: a knob stops its keys before they reach `onKey`.
    // A character typed into a text field continues the step, so a typed name is one step.
    const cut = (e: KeyboardEvent) => { if (!e.repeat && !((e.target as HTMLElement).tagName === 'INPUT' && e.key.length === 1)) hist.current.cut = true }
    window.addEventListener('keydown', cut, true)
    window.addEventListener('keyup', onKeyUp)
    return () => { document.removeEventListener('click', reclaim); document.removeEventListener('pointerdown', mark, true); window.removeEventListener('keydown', onKey); window.removeEventListener('keydown', cut, true); window.removeEventListener('keyup', onKeyUp) }
    // `step`, `markAt`, `edit`, `rename` and `openMenu` read refs only, so the handler from the first render stays right.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch])

  return (
    <div className="daw" ref={root} tabIndex={-1} onContextMenu={e => { if (openMenu(e.target as Element, e.clientX, e.clientY)) e.preventDefault() }}>
      <ControlBar state={state} dispatch={dispatch} at={song} onKeys={() => setSheet(v => (v ? false : 'keys'))} onExport={() => { setSheet('export'); dispatch({ type: 'mark', value: 'export-open' }) }} can={can} onStep={step} />
      <div className="daw-main">
        <Browser cat={category} chainFull={state.tracks[focusTrack].devices.length >= MAX_DEVICES} onLoad={type => dispatch({ type: 'addDevice', t: focusTrack, device: type })} target={state.tracks[focusTrack].name}
          onAdd={kind => dispatch({ type: 'addTrack', kind })} onCat={browse} full={state.tracks.length >= MAX_TRACKS} />
        {state.view === 'session'
          ? <Session onBrowse={browseInstruments} state={state} dispatch={dispatch} pos={pos} at={song} engine={engine} />
          : <Arrangement state={state} dispatch={dispatch} at={song} />}
      </div>
      <div className="detail">
        <EditorDivider />
        <div className="detail-tabs" role="tablist">
          <button role="tab" data-t="tab-clip" aria-selected={state.detail === 'clip'} onClick={() => dispatch({ type: 'detail', to: 'clip' })}>
            Clip{clip && <span className="tab-chip" style={{ background: state.tracks[state.sel!.t].color }}>{clip.name}</span>}
          </button>
          <button role="tab" data-t="tab-devices" aria-selected={state.detail === 'devices'} onClick={() => dispatch({ type: 'detail', to: 'devices' })}>
            Devices<span className="tab-chip" style={{ background: state.tracks[focusTrack].color }}>{state.tracks[focusTrack].name}</span>
          </button>
          <span className="detail-hint"><kbd>⇧</kbd><kbd>Tab</kbd> switch panel · <kbd>Esc</kbd> back to grid</span>
        </div>
        {state.detail === 'clip'
          ? clip
            ? <ClipEditor velocityHeight={velocityHeight} setVelocityHeight={setVelocityHeight} state={state} dispatch={dispatch} pos={pos} nameInput={nameInput} mark={markStep} onMark={markAt} onPreview={p => engine?.preview(state.tracks[state.sel!.t].kind, state.sel!.t, p)} />
            : <div className="detail-empty"><EmptyClip state={state} dispatch={dispatch} guided={guided} /></div>
          : <DeviceChain t={focusTrack} state={state} at={state.playing && song >= 0 ? song : null} dispatch={dispatch} synth={synth} />}
      </div>
      {menu && <Menu at={menu} onClose={closeMenu} />}
      {sheet === 'keys' && <ShortcutSheet onClose={() => setSheet(false)} />}
      {sheet === 'export' && <ExportDialog state={state} reference={reference} onClose={() => setSheet(false)} onDone={() => { dispatch({ type: 'mark', value: 'exported' }); setSheet(false) }} />}
    </div>
  )
}

// Panel size belongs to this workspace, outside undo history and classroom state.
function EditorDivider() {
  const grip = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ height: 180, max: 180 })
  useEffect(() => {
    const panel = grip.current!.parentElement!
    const main = panel.previousElementSibling!
    const observer = new ResizeObserver(() => {
      setSize({ height: panel.offsetHeight, max: panel.offsetHeight + main.clientHeight - 150 })
    })
    observer.observe(panel)
    observer.observe(main)
    return () => observer.disconnect()
  }, [])
  const resize = (height: number | null) => {
    const panel = grip.current!.parentElement!
    panel.style.height = height === null ? '' : `${height}px`
    panel.classList.toggle('resized', height !== null)
  }
  return <HeightDivider className="editor-divider" ref={grip} label="Editor height"
    min={180} max={size.max} height={size.height} resize={resize} />
}

function EmptyClip({ state, dispatch, guided }: { state: DawState; dispatch: Dispatch; guided: boolean }) {
  if (state.view === 'arrangement') return <p>Switch to Session to create and edit MIDI clips.</p>
  const { sel, tracks } = state
  // Leave clip creation to the gestures being taught during a lesson.
  if (guided && sel) return <p>Double-click this slot or press <kbd>{MOD} ⇧ M</kbd> to create a MIDI clip.</p>
  if (!sel && (guided || tracks.some(tr => tr.clips.some(Boolean)))) {
    return <p>Select a clip to edit its notes, or double-click an empty slot to create one.</p>
  }
  return <>
    <p>{sel ? `${tracks[sel.t].name} · Slot ${sel.s + 1}` : 'Double-click an empty slot to create a MIDI clip.'}</p>
    <button onClick={() => dispatch({ type: 'createClip', t: sel?.t ?? 0, s: sel?.s ?? 0 }, 'mouse')}>
      {sel ? 'Create MIDI clip' : 'Create drum clip'} {sel && <kbd>{MOD} ⇧ M</kbd>}
    </button>
  </>
}

function ControlBar({ state, dispatch, at, onKeys, onExport, can, onStep }: { state: DawState; dispatch: Dispatch; at: number; onKeys: () => void; onExport: () => void; can: { undo: boolean; redo: boolean }; onStep: (dir: 'undo' | 'redo') => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const drag = useRef<{ y: number; bpm: number } | null>(null)
  const commit = () => { if (draft !== null && !isNaN(+draft) && draft.trim()) dispatch({ type: 'tempo', bpm: +draft }); setDraft(null) }
  const p = state.playing && at >= 0 ? at : state.insert
  const where = p > 0 ? `${Math.floor(p / STEPS_PER_BAR) + 1}. ${Math.floor((p % STEPS_PER_BAR) / 4) + 1}. ${(p % 4) + 1}` : '1. 1. 1'
  return (
    <div className="ctl">
      <div className="ctl-group">
        <label className="lcd" data-t="tempo" title="Tempo: click to type, drag up/down to change">
          <span className="lcd-label">BPM</span>
          <input
            aria-label="Tempo in BPM" inputMode="decimal"
            value={draft ?? state.tempo.toFixed(2)}
            onFocus={e => e.target.select()}
            onChange={e => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={e => { if (e.key === 'Enter') { commit(); (e.target as HTMLInputElement).blur() } }}
            onPointerDown={e => { drag.current = { y: e.clientY, bpm: state.tempo } }}
            onPointerMove={e => {
              if (!drag.current || !(e.buttons & 1)) return
              const d = Math.round((drag.current.y - e.clientY) / 4)
              if (d) { e.currentTarget.setPointerCapture(e.pointerId); setDraft(null); dispatch({ type: 'tempo', bpm: drag.current.bpm + d }) }
            }}
            onPointerUp={e => { if (drag.current && drag.current.bpm !== state.tempo) e.currentTarget.blur(); drag.current = null }}
          />
        </label>
        <span className="lcd sig" title="Time signature">4 / 4</span>
        <button className={`ctl-btn ${state.draw ? 'on' : ''}`} data-t="draw-mode" aria-pressed={state.draw} aria-label="Draw Mode" title="Draw Mode (B): click to draw notes" onClick={() => dispatch({ type: 'toggleDraw' })}>
          <svg viewBox="0 0 12 12" width="13" height="13" aria-hidden><path d="M1 11l.6-2.6L8.2 1.8l2 2L3.6 10.4z" fill="currentColor" /></svg><span className="draw-label">Draw</span>
        </button>
        <button className={`ctl-btn ${state.metronome ? 'on' : ''}`} data-t="metronome" aria-pressed={state.metronome} title="Metronome" onClick={() => dispatch({ type: 'metronome' })}>
          <span className="metro-dot" /><span className="metro-dot" />
        </button>
      </div>
      <div className="ctl-group transport">
        <span className="lcd pos" aria-label="Song position" title="Bar. Beat. Sixteenth"><span className="lcd-label">POS</span><b>{where}</b></span>
        <button className={`ctl-btn play ${state.playing ? 'on' : ''}`} data-t="play" aria-label="Play" aria-pressed={state.playing} title="Play (Space)" onClick={() => { if (!state.playing) dispatch({ type: 'togglePlay' }) }}><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path fill="currentColor" d="M2 1L11 6 2 11Z"/></svg></button>
        <button className="ctl-btn" data-t="stop" aria-label="Stop" title="Stop (Space)" onClick={() => dispatch({ type: 'stop' })}><svg width="12" height="12" aria-hidden><rect x="1" y="1" width="10" height="10" rx="1" fill="currentColor"/></svg></button>
        <button className={`ctl-btn rec ${state.rec ? 'on' : ''}`} data-t="arr-rec" aria-pressed={state.rec} aria-label="Arrangement Record" title="Arrangement Record: writes the clips you launch into the Arrangement" onClick={() => dispatch({ type: 'arrRec' })}><svg width="12" height="12" aria-hidden><circle cx="6" cy="6" r="5" fill="currentColor"/></svg></button>
        {/* Manual, Arrangement View, "The Arrangement Loop": "activate the Arrangement Loop using the toggle in the Control Bar".
            Live also has Loop Start and Loop Length fields there; here the loop brace alone shows and sets them. */}
        <button className={`ctl-btn ${state.loop ? 'on' : ''}`} data-t="loop" aria-pressed={state.loop} aria-label="Arrangement Loop" title={`Arrangement Loop: the part of the Arrangement under the loop brace repeats (${MOD}+L in the Arrangement View)`} onClick={() => dispatch({ type: 'loop' })}>
          <svg viewBox="0 0 14 12" width="13" height="11" aria-hidden><path d="M4 3h6a3 3 0 0 1 0 6H4a3 3 0 0 1 0-6zM7.5 1L10 3 7.5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <div className="ctl-group views" data-t="views" role="group" aria-label="Main view">
        <button className={state.view === 'session' ? 'on' : ''} aria-pressed={state.view === 'session'} onClick={() => state.view !== 'session' && dispatch({ type: 'toggleView' })}>Session</button>
        <button className={state.view === 'arrangement' ? 'on' : ''} aria-pressed={state.view === 'arrangement'} onClick={() => state.view !== 'arrangement' && dispatch({ type: 'toggleView' })}>Arrangement</button>
        <kbd title="Tab toggles the view">Tab</kbd>
      </div>
      {/* Live has no such buttons: the commands are Edit > Undo and Edit > Redo. The simulator has no menu bar. */}
      <button className="ctl-btn keys-btn" data-t="undo" disabled={!can.undo} onClick={() => onStep('undo')} title={`Undo. In Live: Edit menu, or ${MOD}+Z`}>Undo</button>
      <button className="ctl-btn keys-btn" data-t="redo" disabled={!can.redo} onClick={() => onStep('redo')} title={`Redo. In Live: Edit menu, or ${isMac ? '⌘+Shift+Z' : 'Ctrl+Y'}`}>Redo</button>
      {/* Live has no such button: the command is File > Export Audio/Video. The simulator has no menu bar. */}
      <button className="ctl-btn keys-btn" data-t="export" onClick={onExport} title="Export Audio/Video. In Live: File menu, or Cmd/Ctrl+Shift+R">Export</button>
      <button className="ctl-btn keys-btn" onClick={onKeys} title="Keyboard shortcuts (?)">Keys <kbd>?</kbd></button>
    </div>
  )
}

/** Which instruments a Browser category lists. Only categories with available items are shown. */
const LISTS: Record<string, Kind[]> = { Drums: ['drums', 'perc'], Instruments: ['bass', 'keys', 'synth', 'pluck', 'strings'] }

function Browser({ cat, chainFull, onLoad, onAdd, onCat, target, full }: { cat: string; chainFull: boolean; onLoad: (t: DeviceType) => void; onAdd: (kind: Kind) => void; onCat: (c: string) => void; target: string; full: boolean }) {
  const blocked = cat === 'Audio Effects' ? chainFull : full
  return (
    <aside className="browser" aria-label="Browser">
      <div className="browser-side">
        {CATEGORIES.map(c => (
          <button key={c} className="browser-cat" data-t={`cat-${c}`} aria-pressed={c === cat} onClick={() => onCat(c)}>
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d={c === 'Drums' ? 'M2 2h5v5H2zM9 2h5v5H9zM2 9h5v5H2zM9 9h5v5H9z'
                : c === 'Instruments' ? 'M1 3h14v10H1zM5 3v6M8 3v6M11 3v6' : 'M1 8h2l2-6 3 12 3-10 2 4h2'} />
            </svg>{c}
          </button>
        ))}
      </div>
      <div className="browser-list">
        <ul>
          {cat === 'Audio Effects' ? EFFECTS.map(fx => (
            <li key={fx.type} data-t={`browser-${fx.type}`} draggable tabIndex={0} title={`${fx.desc}. Drag onto a track, or double-click / Enter to load on ${target}`}
              onDragStart={e => { e.dataTransfer.setData('text/x-device', fx.type); e.dataTransfer.effectAllowed = 'copy' }}
              onDoubleClick={() => !blocked && onLoad(fx.type)}
              onKeyDown={e => { if (!blocked && e.key === 'Enter' && e.currentTarget === e.target) onLoad(fx.type) }}>
              <DeviceGlyph type={fx.type} />{fx.type}
              <button disabled={blocked} aria-label={`Add ${fx.type} to ${target}`} title={`Add ${fx.type} to ${target}`}
                onDoubleClick={e => e.stopPropagation()} onClick={e => { if (e.detail < 2) onLoad(fx.type) }}>
                <svg width="12" height="12" aria-hidden><path stroke="currentColor" strokeWidth="1.5" d="M1 6h10M6 1v10" /></svg>
              </button>
            </li>
          )) : INSTRUMENTS.filter(x => LISTS[cat].includes(x.kind)).map(x => (
            <li key={x.kind} data-t={`browser-${x.name}`} draggable tabIndex={0} title={`${x.desc}. Drag into the empty area next to the tracks, or double-click / Enter: a new track is made for it`}
              onDragStart={e => { e.dataTransfer.setData('text/x-instrument', x.kind); e.dataTransfer.effectAllowed = 'copy' }}
              onDoubleClick={() => !blocked && onAdd(x.kind)}
              onKeyDown={e => { if (!blocked && e.key === 'Enter' && e.currentTarget === e.target) onAdd(x.kind) }}>
              <svg className="fx-icon" viewBox="0 0 14 14" aria-hidden><path d="M2 3h10v8H2zM5 3v5M9 3v5" /></svg>{x.name}
              <button disabled={blocked} aria-label={`Add ${x.name} track`} title={`Add ${x.name} track`}
                onDoubleClick={e => e.stopPropagation()} onClick={e => { if (e.detail < 2) onAdd(x.kind) }}>
                <svg width="12" height="12" aria-hidden><path stroke="currentColor" strokeWidth="1.5" d="M1 6h10M6 1v10" /></svg>
              </button>
            </li>
          ))}
        </ul>
        <p className="browser-tip">{cat === 'Audio Effects'
          ? chainFull ? <>{target} already has {MAX_DEVICES} effects.</> : <>Drag to a track or click + to add to <b>{target}</b>.</>
          : full ? <>The set has {MAX_TRACKS} tracks, the most this simulator holds.</> : <>Click + or double-click an instrument to add a track.</>}</p>
      </div>
    </aside>
  )
}

const SHEET: [string, [string, string][]][] = [
  ['Everywhere', [['Space', 'Play / stop'], ['Tab', 'Session ↔ Arrangement'], ['⇧ Tab', 'Clip ↔ Device panel'], ['Right-click', 'Context menu: the actions for a clip, track, note, device or control'], ['⇧ F10', 'Context menu of the focused element'], ['Esc', 'Back one level'], [`${MOD} Z`, 'Undo'], [isMac ? '⌘ ⇧ Z' : 'Ctrl Y', 'Redo'], [`${ALT} 0`, 'Focus the Control Bar'], [`${ALT} 1 / 2`, 'Focus the Session / Arrangement View'], [`${ALT} 3 / 4`, 'Focus the Clip / Device View'], [`${ALT} 5`, 'Focus the Browser'], ['?', 'This sheet']]],
  ['Clip grid', [['← → ↑ ↓', 'Move between slots and scenes'], ['Enter', 'Launch clip / scene'], [`${MOD} ⇧ M`, 'New MIDI clip'], [`${MOD} D`, 'Duplicate clip'], [`${MOD} C / X`, 'Copy / cut clip'], [`${MOD} V`, 'Paste clip into the selected empty slot'], [`${MOD} R`, 'Rename clip'], ['Delete', 'Delete clip'], ['Delete', 'Delete the track (its title selected)'], ['Home', 'First track of the scene'], ['S', 'Solo the selected track'], ['0', 'Deactivate the track (its title selected)']]],
  ['Clip editor', [['Double-click', 'Add a note / delete a note'], ['B', 'Draw Mode: click to draw'], ['Shift + click', 'Select a range of notes, velocities, clips, tracks or devices'], [`${MOD} + click`, 'Toggle one note in the selection'], ['Drag', 'Select the notes inside the rectangle'], ['Drag a note', 'Move the selection'], ['Click a key', 'Select all notes on that pitch'], [`${MOD} A`, 'Select all notes'], ['Click the grid', 'Set the insert marker'], [`${MOD} C / X`, 'Copy / cut selected notes'], [`${MOD} V`, 'Paste notes at the insert marker'], ['Home', 'Insert marker to the start'], ['← →', 'Move selection in time'], ['⇧ ← →', 'Note length of selection'], ['Drag a note edge', 'Change its length'], ['↑ ↓', 'Transpose selection'], ['⇧ ↑ ↓', 'Transpose by octave'], [`${MOD} ↑ ↓`, 'Velocity of selection'], ['0-127, Enter', 'Set velocity of selection'], [`${MOD} D`, 'Duplicate loop (loop brace selected)'], ['Delete', 'Delete selected notes']]],
  ['Arrangement', [['Click a bar number', 'Play from that bar'], ['Click a track', 'Set the insert marker'], ['Click a clip', 'Select it'], ['Drag a clip', 'Move it in time'], [`${MOD} D`, 'Duplicate clip'], ['Delete', 'Delete clip'], [`${MOD} L`, 'Loop the selected clip; again, or with no clip: loop on / off'], ['Click the loop brace', 'Select it'], ['Drag the brace / an end', 'Move the loop / change its length'], ['← → / ↑ ↓', 'Brace: move by a bar / by its length'], [`${MOD} ← → / ↑ ↓`, 'Brace: shorter, longer / double, halve'], ['Stop twice', 'Back to bar 1'], ['Home', 'Insert marker to the start'], ['S', 'Solo the selected track'], ['A', 'Automation Mode'], ['Double-click (A on)', 'New breakpoint'], ['Drag a breakpoint', 'Move it'], ['Click a breakpoint', 'Delete it']]],
  ['Devices & mixer', [['← →', 'Next control'], ['↑ ↓', 'Turn knob (⇧ = coarse)'], ['Drag', 'Knobs and faders move vertically'], ['⇧ Drag', 'Turn a knob in fine steps'], ['0-9, Enter', 'Type a knob value (Esc cancels)'], ['Double-click', 'Reset to default'], ['Delete', 'Reset the focused knob to default'], ['Click a title bar', 'Select the device'], ['Delete', 'Remove the selected device'], [`${MOD} D`, 'Duplicate the selected device'], ['Drag a title bar', 'Change the order of devices']]],
]

/** Length of the song in bars: to the end of the last Arrangement clip, or 8 bars of the playing Session clips. */
const songBars = (s: DawState) => Math.ceil(Math.max(0, ...s.arr.flat().map(c => c.start + c.len)) / STEPS_PER_BAR) || 8

/** Export Audio/Video (manual, Managing Files and Sets). ponytail: Main track, whole song, 16-bit WAV at 44.1 kHz only. */
function ExportDialog({ state, reference, onClose, onDone }: { state: DawState; reference?: Reference; onClose: () => void; onDone: () => void }) {
  const [normalize, setNormalize] = useState(false)
  const [busy, setBusy] = useState(false)
  const t = useT()
  const [failed, setFailed] = useState(false)
  const blocked = reference && (state.playing || !reference.matches(state))
  const bars = songBars(state)
  const go = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const url = URL.createObjectURL(wav(await render(state, bars, !!reference), normalize))
      const a = Object.assign(document.createElement('a'), { href: url, download: reference?.file ?? 'clipdrill-song.wav' })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
      onDone()
    } catch {
      setBusy(false)
      setFailed(true)
    }
  }
  return (
    <div className="dialog-bg" onClick={onClose}>
      <div className="sheet export" role="dialog" aria-label="Export Audio/Video" onClick={e => e.stopPropagation()}>
        <header><b>Export Audio/Video</b><button onClick={onClose} aria-label="Close">×</button></header>
        <dl>
          <dt>Rendered Track</dt><dd>Main</dd>
          <dt>Render Start</dt><dd>1. 1. 1</dd>
          <dt>Render Length</dt><dd>{bars}. 0. 0</dd>
          <dt>File Type</dt><dd>WAV</dd>
          <dt>Sample Rate</dt><dd>44100</dd>
          <dt>Bit Depth</dt><dd>16</dd>
          <dt>Normalize</dt><dd><label><input type="checkbox" disabled={busy || !!reference} checked={normalize} onChange={e => setNormalize(e.target.checked)} /> {normalize ? 'On' : 'Off'}</label></dd>
        </dl>
        <p>{state.arr.flat().length ? 'The whole Arrangement is rendered.' : 'The Arrangement is empty: 8 bars of the playing Session clips are rendered.'}</p>
        {blocked && <p role="status">{t('Complete the mix and stop playback before you export.')}</p>}
        {failed && <p role="alert">{t('The audio could not load. Close this window and try again.')}</p>}
        <div className="export-actions">
          <button className="ctl-btn" onClick={onClose}>Cancel</button>
          <button className="ctl-btn on" data-t="export-go" disabled={busy || blocked} onClick={go}>{busy ? 'Rendering…' : 'Export'}</button>
        </div>
      </div>
    </div>
  )
}

function ShortcutSheet({ onClose }: { onClose: () => void }) {
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Keyboard shortcuts" onClick={e => e.stopPropagation()}>
        <header><b>Keyboard</b><button onClick={onClose} aria-label="Close">×</button></header>
        <div className="sheet-cols">
          {SHEET.map(([title, rows]) => (
            <section key={title}>
              <h4>{title}</h4>
              {rows.map(([k, d]) => <div key={k + d} className="sheet-row"><kbd>{k}</kbd><span>{d}</span></div>)}
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
