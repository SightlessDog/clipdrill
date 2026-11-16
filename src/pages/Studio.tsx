// The Studio: the simulator as a free DAW, with no lesson around it. Everyone gets one working set that is kept in
// this browser. A signed-in teacher can also save sets to the account and open them on another computer or in Present.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Daw } from '../daw/Daw.tsx'
import { initialState, pack, reduce, reduceRemote, unpack, type Action, type DawState, type Dispatch } from '../daw/model.ts'
import { ClassError, STUDIO, deleteSet, listSets, onAct, reportProgress, saveSet, useAccount, useClass, useSession, type SavedSet } from '../classroom.ts'
import { useBroadcast } from './Live.tsx'
import { fill } from '../i18n/index.ts'
import { useT } from '../i18n/useT.ts'

const KEY = 'clipdrill:studio:v1'
/** Why a save did not work, by ClassError code. The texts are translated in src/i18n/site.ts. */
const WHY: Record<string, string> = {
  size: 'This set is too large to save. Delete some clips or tracks.',
  full: 'All 20 places for sets are taken. Delete a set first.',
  network: 'No connection to the server. Try again.',
}

function stored(): { name: string; id: string | null; state: DawState } {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null'), state = x && unpack(JSON.stringify(x.state))
    if (state) return { name: String(x.name ?? '').slice(0, 60), id: typeof x.id === 'string' ? x.id : null, state }
  } catch { /* nothing stored, or private mode */ }
  return { name: '', id: null, state: initialState() }
}

export function Studio() {
  const t = useT()
  const [first] = useState(stored)
  // `remote`: an action the teacher sent while in control. It comes over the network, so it goes through the guarded reducer.
  const [state, raw] = useReducer((s: DawState, a: (Action & { via?: string }) | { remote: unknown }) => ('remote' in a ? reduceRemote(s, a.remote) : reduce(s, a)), first.state)
  const dispatch: Dispatch = useCallback((a, via) => raw({ ...a, via }), [])
  const [name, setName] = useState(first.name)
  const [id, setId] = useState(first.id) // the account slot this set was opened from or saved to
  const stage = useRef<HTMLElement>(null)

  // Keep the working set in this browser, so a reload or a closed tab loses nothing.
  useEffect(() => {
    const timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify({ name, id, state: JSON.parse(pack(state)) })) } catch { /* private mode or full: keep in memory */ } }, 400)
    return () => clearTimeout(timer)
  }, [state, name, id])

  // In a class: the teacher sees that this student is in the Studio, can look at the set and can take control of it.
  const session = useSession(), cls = useClass()
  useBroadcast(cls.watched, stage, STUDIO, 0, state)
  const controlled = useRef(false)
  controlled.current = cls.control
  useEffect(() => onAct(acts => { if (controlled.current) for (const a of acts) raw({ remote: a }) }), [])
  useEffect(() => { reportProgress(STUDIO, 0) }, [cls.connected])
  useEffect(() => () => reportProgress(null, 0), [])

  // Sets in the teacher's account.
  const account = useAccount()
  const teacher = !!account.user && !account.user.anonymous
  const [sets, setSets] = useState<SavedSet[]>([])
  const [note, setNote] = useState('')
  const failed = (e: unknown) => setNote(t((e instanceof ClassError && WHY[e.message]) || 'That did not work. Try again.'))
  const refresh = useCallback(() => listSets().then(setSets, () => {}), [])
  useEffect(() => { if (teacher) refresh() }, [teacher, refresh])

  const load = (s: DawState, n: string, slot: string | null) => { dispatch({ type: 'load', state: s }); setName(n); setId(slot); setNote('') }
  const save = async () => {
    try {
      const slot = await saveSet(id, name || t('Untitled set'), pack(state))
      setId(slot); if (!name) setName(t('Untitled set'))
      setNote(t('Saved to your account.')); refresh()
    } catch (e) { failed(e) }
  }
  const open = (slot: string) => {
    const set = sets.find(x => x.id === slot), s = set && unpack(set.json)
    if (set && s) load(s, set.name, set.id); else setNote(t('This set could not be opened.'))
  }
  const remove = async () => {
    if (!id || !confirm(fill(t('Delete the set "{name}" from your account?'), { name }))) return
    try { await deleteSet(id); setId(null); setNote(t('Deleted from your account.')); refresh() } catch (e) { failed(e) }
  }

  return (
    <div className="player studio">
      <div className="studio-bar">
        <label className="studio-name">{t('Set')}
          <input value={name} maxLength={60} placeholder={t('Untitled set')} onChange={e => setName(e.target.value)} />
        </label>
        <button className="btn btn-ghost" onClick={() => { if (confirm(t('Start an empty set? The set on screen is replaced.'))) load(initialState(), '', null) }}>{t('New set')}</button>
        {teacher ? (
          <>
            <button className="btn btn-ink" onClick={save}>{t(id ? 'Save' : 'Save to my account')}</button>
            <select aria-label={t('Open a saved set')} value="" onChange={e => open(e.target.value)} disabled={!sets.length}>
              <option value="">{sets.length ? t('Open a saved set') : t('No saved sets yet')}</option>
              {sets.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {id && <button className="link-btn" onClick={remove}>{t('Delete from my account')}</button>}
          </>
        ) : <span className="studio-hint">{t('Your set is kept in this browser.')} {!session && <a href="#/teach">{t('Teachers: sign in to save sets to your account.')}</a>}</span>}
        <span className="studio-note" role="status">{note}</span>
      </div>
      <section className="stage" ref={stage}>
        {cls.watched && <div className={`watched-chip ${cls.control ? 'control' : ''}`} role="status">{t(cls.control ? 'Your teacher has control of this simulator' : 'Your teacher is watching this simulator')}</div>}
        <Daw state={state} dispatch={dispatch} />
        <p className="small-screen">{t('The simulator needs a keyboard and a wider screen. Open this lesson on a laptop or desktop.')}</p>
      </section>
    </div>
  )
}
