// Set check: reads the learner's own set and names the arrangement and mix problems a teacher would point at first.
// Every rule looks at the project state only (clips, arrangement, devices, faders), never at the audio.
import { HAT, KICK, STEPS_PER_BAR, type Clip, type DawState } from './daw/model.ts'

/** English title and body per rule. Titles are fixed (lessons show them as progress); bodies have {placeholders}: translate first, then fill in the finding's `vars`. */
const TEXT = {
  loop: ['Your idea is still a loop', 'Nothing is in the Arrangement yet. Record your scenes into it one after the other to turn the loop into a song.'],
  short: ['Your song is too short', 'It is {bars} bars long. Most dance tracks run 64 bars or more. Duplicate your best section, then change the copies: take parts out, bring new ones in.'],
  start: ['Everything starts at once', 'All tracks start on the first bar, so the song has no intro. Let one or two parts play alone first and bring the others in every 8 bars.'],
  same: ['Every section sounds the same', 'The same tracks play in every 8-bar section. Take the drums out for a breakdown, or the bass before a drop, so the return hits harder.'],
  static: ['Nothing moves over time', 'No control changes during the song. Automate a filter sweep or a fade into a new section.'],
  duck: ['Kick and bass fight for the low end', 'Both play in the same low range. Put a Compressor on {track} and set Audio From to the drums, so the bass ducks on each kick.'],
  lowcut: ['Keys crowd the bass', '{track} has no low cut, so its low notes sit on top of the bass. Add EQ Eight and raise Low Cut to about 200 Hz.'],
  hot: ['A fader is above 0 dB', '{track} is at +{db} dB. Turn the other tracks down instead, so the Main output keeps headroom.'],
  reverb: ['Too much reverb', 'Dry/Wet on {track} is at {pct} %. Above about 30 % the sound moves far back and smears the mix. Try 15 to 30 %.'],
  hats: ['Your hi-hats sound like a machine', 'All closed hi-hats in the clip {clip} have the same velocity. Make the offbeats softer so the groove breathes.'],
  solo: ['Solo is still on', '{track} is soloed, so you hear nothing else. Switch Solo off before you judge the mix or export.'],
} as const
export type Rule = keyof typeof TEXT
export interface Finding { id: Rule; title: string; body: string; vars: Record<string, string | number>; lesson: string }
/** Every text a rule can produce, for the translation test. */
export const COACH_STRINGS: string[] = Object.values(TEXT).flat()

const SECTION = 8 * STEPS_PER_BAR // dance music thinks in 8-bar sections
const has = (c: Clip | null) => !!c?.notes.length

export function review(s: DawState): Finding[] {
  const out: Finding[] = []
  const add = (id: Rule, lesson: string, vars: Finding['vars'] = {}) => out.push({ id, title: TEXT[id][0], body: TEXT[id][1], lesson, vars })
  const T = s.tracks.map((tr, t) => ({ tr, t, clips: [...tr.clips, ...s.arr[t].map(a => a.clip)].filter(has) as Clip[] }))
  const used = T.filter(x => x.clips.length)
  if (!used.length) return out

  // ---- arrangement: the "stuck in the loop" problems ----
  const placed = T.filter(x => s.arr[x.t].length)
  const end = Math.max(0, ...s.arr.flat().map(a => a.start + a.len))
  if (!placed.length) add('loop', 'arr-record')
  else {
    const bars = Math.ceil(end / STEPS_PER_BAR)
    if (bars < 32) add('short', 'arr-edit', { bars })
    if (placed.length > 1 && placed.every(x => s.arr[x.t][0].start === 0)) add('start', 'arr-edit')
    if (end >= 2 * SECTION) {
      const playing = (from: number) => placed.filter(x => s.arr[x.t].some(a => a.start < from + SECTION && a.start + a.len > from)).map(x => x.t).join()
      const sections = Array.from({ length: Math.ceil(end / SECTION) }, (_, i) => playing(i * SECTION))
      if (sections.every(v => v === sections[0])) add('same', 'arr-edit')
      if (!s.auto.some(lanes => Object.values(lanes).some(p => p.length))) add('static', 'auto-filter')
    }
  }

  // ---- mix: the problems forum feedback names most ----
  const drums = used.filter(x => x.tr.kind === 'drums' && x.clips.some(c => c.notes.some(n => n.pitch === KICK)))
  const basses = used.filter(x => x.tr.kind === 'bass')
  const ducked = (t: number) => s.tracks[t].devices.some(d => d.type === 'Compressor' && d.on && drums.some(x => x.t === d.p.sc))
  const loose = basses.find(x => !ducked(x.t))
  if (drums.length && loose) add('duck', 'sidechain', { track: loose.tr.name })
  const muddy = basses.length ? used.find(x => x.tr.kind === 'keys' && !x.tr.devices.some(d => d.type === 'EQ Eight' && d.on && d.p.lowcut >= 100)) : undefined
  if (muddy) add('lowcut', 'eq', { track: muddy.tr.name })
  const hot = used.find(x => !x.tr.mute && x.tr.volume > 0.5)
  if (hot) add('hot', 'volume', { track: hot.tr.name, db: hot.tr.volume.toFixed(1) })
  for (const x of used) {
    const wet = x.tr.devices.find(d => d.type === 'Reverb' && d.on && d.p.mix >= 0.5)
    if (wet) { add('reverb', 'reverb', { track: x.tr.name, pct: Math.round(wet.p.mix * 100) }); break }
  }
  const flat = used.filter(x => x.tr.kind === 'drums').flatMap(x => x.clips).find(c => {
    const v = c.notes.filter(n => n.pitch === HAT).map(n => n.vel)
    return v.length >= 4 && v.every(x => x === v[0])
  })
  if (flat) add('hats', 'velocity', { clip: flat.name })
  const solo = s.tracks.find(tr => tr.solo)
  if (solo) add('solo', 'mute-solo', { track: solo.name })
  return out
}
