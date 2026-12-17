// Set check: reads the learner's own set and names the arrangement and mix problems a teacher would point at first.
// Every rule looks at the project state only (clips, arrangement, devices, faders), never at the audio.
import { HAT, KICK, STEPS_PER_BAR, type Clip, type DawState } from './daw/model.ts'

/** English title and body per rule. Titles are fixed (lessons show them as progress); bodies have {placeholders}: translate first, then fill in the finding's `vars`. */
const TEXT = {
  loop: ['Your idea is still a loop', 'Nothing is in the Arrangement yet. Record your scenes into it one after the other to turn the loop into a song.'],
  short: ['Try a longer arrangement', 'Your arrangement has {bars} bars. Copy a section. Change one part in the copy.'],
  start: ['Try a staggered intro', 'All parts start in bar 1. Try bringing the bass in later.'],
  same: ['Compare your sections', 'The same tracks appear in each eight-bar section. Try removing one part before it returns.'],
  static: ['Try automation', 'No automation points yet. Try a filter sweep or fade.'],
  duck: ['Compare kick and bass', 'Try a Compressor on {track}. Select the drums as the sidechain source. Compare with the effect off.'],
  lowcut: ['Check the low notes', 'Try a low cut on {track} with EQ Eight. Start at 100 Hz. Keep it only if the bass sounds clearer.'],
  hot: ['A fader is above 0 dB', '{track} is at +{db} dB. Turn the other tracks down instead, so the Main output keeps headroom.'],
  reverb: ['Compare the reverb level', 'Dry/Wet on {track} is {pct}%. Try 20%. Which setting fits the part?'],
  hats: ['Try softer hi-hats', 'The closed hats in {clip} have equal velocity. Lower every second hit and compare.'],
  solo: ['Check Solo', 'Solo is on for {track}. Turn off Solo to hear the full mix.'],
} as const
export type Rule = keyof typeof TEXT
export interface Finding { id: Rule; title: string; body: string; vars: Record<string, string | number>; lesson: string }
/** Every text a rule can produce, for the translation test. */
export const COACH_STRINGS: string[] = Object.values(TEXT).flat()

const SECTION = 8 * STEPS_PER_BAR // dance music thinks in 8-bar sections
const has = (c: Clip | null) => !!c?.notes.length

export function review(s: DawState, mode: 'studio' | 'exercise' = 'studio'): Finding[] {
  const out: Finding[] = []
  const add = (id: Rule, lesson: string, vars: Finding['vars'] = {}) => out.push({ id, title: TEXT[id][0], body: TEXT[id][1], lesson, vars })
  const arranged = s.arr.some(lane => lane.some(a => has(a.clip)))
  const T = s.tracks.map((tr, t) => {
    const clips = arranged ? s.arr[t].map(a => a.clip) : tr.clips
    return { tr, t, clips: clips.filter(has) as Clip[] }
  })
  const used = T.filter(x => x.clips.length)
  if (!used.length) return out

  // ---- arrangement: the "stuck in the loop" problems ----
  const placed = T.filter(x => s.arr[x.t].length)
  const end = Math.max(0, ...s.arr.flat().map(a => a.start + a.len))
  if (!placed.length) add('loop', 'arr-record')
  else {
    const bars = Math.ceil(end / STEPS_PER_BAR)
    if (bars < 32) add('short', 'arr-edit', { bars })
    if (placed.length > 1 && placed.every(x => s.arr[x.t].some(a => a.start === 0 && has(a.clip)))) add('start', 'arr-edit')
    if (end >= 2 * SECTION) {
      const playing = (from: number) => placed.filter(x => s.arr[x.t].some(a => a.start < from + SECTION && a.start + a.len > from)).map(x => x.t).join()
      const sections = Array.from({ length: Math.ceil(end / SECTION) }, (_, i) => playing(i * SECTION))
      if (sections.every(v => v === sections[0])) add('same', 'arr-edit')
      if (!s.auto.some(lanes => Object.values(lanes).some(p => p.length))) add('static', 'auto-filter')
    }
  }

  // ---- mix: the problems forum feedback names most ----
  // In the Studio, ignore muted tracks and parts that never play together.
  // Exercise mode checks the requested techniques even on high chord voicings.
  const exercise = mode === 'exercise'
  const mix = used.filter(x => exercise || !x.tr.mute)
  const together = (a: number, b: number) => exercise || !arranged ||
    s.arr[a].some(left => has(left.clip) && s.arr[b].some(right => has(right.clip) &&
      left.start < right.start + right.len && right.start < left.start + left.len))
  const drums = mix.filter(x => x.tr.kind === 'drums' && x.clips.some(c => c.notes.some(n => n.pitch === KICK)))
  const basses = mix.filter(x => x.tr.kind === 'bass')
  const ducked = (t: number) => s.tracks[t].devices.some(d => d.type === 'Compressor' && d.on && drums.some(x => x.t === d.p.sc))
  const loose = basses.find(x => !ducked(x.t) && drums.some(d => together(x.t, d.t)))
  if (drums.length && loose) add('duck', 'sidechain', { track: loose.tr.name })
  const muddy = mix.find(x => x.tr.kind === 'keys' && basses.some(b => together(x.t, b.t)) &&
    (exercise || x.clips.some(c => c.notes.some(n => n.pitch < 60))) &&
    !x.tr.devices.some(d => d.type === 'EQ Eight' && d.on && d.p.lowcut >= 100))
  if (muddy) add('lowcut', 'eq', { track: muddy.tr.name })
  const hot = used.find(x => !x.tr.mute && x.tr.volume > 0.5)
  if (hot) add('hot', 'volume', { track: hot.tr.name, db: hot.tr.volume.toFixed(1) })
  for (const x of mix) {
    const wet = x.tr.devices.find(d => d.type === 'Reverb' && d.on && d.p.mix >= 0.5)
    if (wet) { add('reverb', 'reverb', { track: x.tr.name, pct: Math.round(wet.p.mix * 100) }); break }
  }
  const flat = mix.filter(x => x.tr.kind === 'drums').flatMap(x => x.clips).find(c => {
    const v = c.notes.filter(n => n.pitch === HAT).map(n => n.vel)
    return v.length >= 4 && v.every(x => x === v[0])
  })
  if (flat) add('hats', 'velocity', { clip: flat.name })
  const solo = s.tracks.find(tr => tr.solo)
  if (solo) out.unshift({ id: 'solo', lesson: 'mute-solo', title: TEXT.solo[0], body: TEXT.solo[1], vars: { track: solo.name } })
  return out
}
