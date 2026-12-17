// A beat someone shared: the set travels inside the link (src/game.ts), so no server stores what learners make.
// The page plays it on a phone too, and leads to the first lesson.
import { useEffect, useMemo, useState } from 'react'
import { useEngine } from '../daw/useEngine.ts'
import { STEPS_PER_BAR, type DawState } from '../daw/model.ts'
import { decodeBeat, encodeBeat, hasNotes, isCrew, type CrewId } from '../game.ts'
import { LESSONS } from '../lessons.ts'
import { getProgress } from '../progress.ts'
import { Crew } from '../crew.tsx'
import { openInStudio } from './Studio.tsx'
import { fill } from '../i18n/index.ts'
import { useT } from '../i18n/useT.ts'
import { shareOrCopy, toast } from '../ui.tsx'

/** Share a set as a link. `t` translates the toasts. */
export async function shareBeat(state: DawState, t: (s: string) => string) {
  if (!hasNotes(state)) return toast('info', t('Make a clip first. An empty set has nothing to share.'))
  const crew: CrewId = isCrew(getProgress().avatar) ? (getProgress().avatar as CrewId) : 'kick'
  const code = await encodeBeat({ ...state, playing: false }, crew).catch(() => null)
  if (!code) return toast('error', t('This set is too large for a link. Delete some clips and try again.'))
  await shareOrCopy({ title: t('Listen to my beat'), text: t('I made this beat in Clipdrill. Listen:'), url: `${location.origin}/#/beat/${code}` }, t('Link copied. Paste it anywhere.'))
}

/** First clip of each track, as an audition plays it. */
const launched = (s: DawState, playing: boolean): DawState =>
  ({ ...s, playing, metronome: false, playingSlot: s.tracks.map(tr => { const j = tr.clips.findIndex(Boolean); return j < 0 ? null : j }) })

export function Beat({ code }: { code: string }) {
  const t = useT()
  const [beat, setBeat] = useState<{ state: DawState; crew: CrewId } | null | undefined>(undefined)
  useEffect(() => { decodeBeat(code).then(setBeat) }, [code])
  if (beat === undefined) return <div className="page-pad beat-page" aria-busy="true" />
  if (!beat) return (
    <div className="page-pad beat-page">
      <div className="beat-card">
        <Crew id="cable" mood="puzzled" size={96} />
        <h1>{t('This beat link is broken.')}</h1>
        <p>{t('A part of the link is missing. Ask for the link again, or make your own beat.')}</p>
        <div className="beat-actions"><a className="btn btn-signal" href={`#/lesson/${LESSONS[0].id}`}>{t('Make your own beat')}</a><a className="btn btn-ghost" href="#/daily">{t('Play the daily beat')}</a></div>
      </div>
    </div>
  )
  return <Player state={beat.state} crew={beat.crew} />
}

function Player({ state: set, crew }: { state: DawState; crew: CrewId }) {
  const t = useT()
  const [playing, setPlaying] = useState(false)
  const state = useMemo(() => launched(set, playing), [set, playing])
  const { engine, pos } = useEngine(state)
  const bars = Math.max(1, ...set.tracks.flatMap(tr => tr.clips.map(c => c?.bars ?? 1)))
  const sounding = set.tracks.filter((tr, i) => tr.clips.some(c => c?.notes.length) || set.arr[i]?.length)
  const step = playing && pos >= 0 ? pos % (bars * STEPS_PER_BAR) : -1
  const play = () => { engine?.warm(); setPlaying(!playing) }
  const remix = async () => { if (await openInStudio(set, t)) location.hash = '#/studio' }
  return (
    <div className="page-pad beat-page">
      <div className="beat-card">
        <Crew id={crew} mood={playing ? 'happy' : 'idle'} size={112} label={t('The studio crew')} />
        <span className="tag">{t('A BEAT MADE IN CLIPDRILL')}</span>
        <h1>{t('Someone made this beat and sent it to you.')}</h1>
        <p className="beat-meta">{fill(t('{tempo} BPM · {tracks} tracks'), { tempo: Math.round(set.tempo), tracks: sounding.length })}</p>
        <button className={`beat-play ${playing ? 'on' : ''}`} onClick={play} aria-pressed={playing}>{playing ? `■ ${t('Stop')}` : `▶ ${t('Play the beat')}`}</button>
        <div className="beat-tracks" aria-hidden>
          {sounding.map(tr => <span key={tr.name} style={{ background: tr.color }} className={playing ? 'on' : ''}>{tr.name.replace(/^\d+ /, '')}</span>)}
        </div>
        <div className="beat-bar" aria-hidden>{Array.from({ length: bars * 4 }, (_, i) => <i key={i} className={step >= 0 && Math.floor(step / 4) === i ? 'on' : ''} />)}</div>
      </div>
      <div className="beat-cta">
        <h2>{t('Your first beat is four clicks away.')}</h2>
        <p>{t('Clipdrill teaches music production in a simulator of Ableton Live. Each step is a task, and each task is checked. The first two modules are free, no sign-up.')}</p>
        <div className="beat-actions">
          <a className="btn btn-signal" href={`#/lesson/${LESSONS[0].id}`}>{t('Make your own beat')}</a>
          <button className="btn btn-ghost beat-remix" onClick={remix}>{t('Open it in the Studio')}</button>
          <a className="btn btn-ghost" href="#/daily">{t('Play the daily beat')}</a>
        </div>
        <p className="beat-note">{t('The lessons and the Studio need a laptop or desktop. The beat plays on any screen.')}</p>
      </div>
    </div>
  )
}
