// The studio crew: eight pieces of studio gear with a face (owner's decision, 2026-11-18; drawn on the "Clipdrill look"
// canvas, board "The studio crew"). Flat 2D, one outline weight, dot eyes. Only the eyes and the mouth change with the
// mood. They live in the lesson guide, the daily beat, a shared beat, the class list and empty states, never on a
// control of the simulator.
import type { ReactNode } from 'react'
import { CREW_IDS, CREW_TRAITS, type CrewId } from './game.ts'
import { useT } from './i18n/useT.ts'

export type Mood = 'idle' | 'happy' | 'puzzled' | 'sleep'
const INK = '#141311', CREAM = '#ebe6da'

interface Member {
  name: string
  body: ReactNode | ((mood: Mood) => ReactNode)
  /** The two eyes: x, y. */
  eyes: [number, number, number, number]
  r: number
  ink: string
  /** Where the mouth sits; null: this member has no drawn mouth (the Speaker's cone, the Hat's cymbals). */
  mouth: [number, number] | null
  /** The mouth when nothing happens. */
  rest?: ReactNode
  /** The part that carries the face and moves with it (the Fader's cap, the Hat's top cymbal). Drawn after `body`. */
  front?: ReactNode
}

const s3 = { strokeWidth: 3 }

/**
 * Sine's body as a wave that travels along it in place: the tail swings, the head (where the face is) stays still.
 * Eight frames of one period, each the same path shape, so SVG can morph between them. SMIL, not CSS: Safari cannot
 * animate a path's shape from CSS.
 */
const WAVE_FRAMES = 8
function wavePath(phase: number) {
  const pts = Array.from({ length: 17 }, (_, i) => {
    const x = 18 + i * 5, env = Math.min(1, (98 - x) / 36) // full swing along the body, fading out at the head
    // Wavelength 96, height 15: the bend stays rounder (radius about 16) than half the body is thick (14), so no kink.
    return [x, 58 + 15 * env * Math.sin(((x - 18) / 96) * 2 * Math.PI - phase)]
  })
  // Catmull-Rom through the points, as cubic Béziers.
  let d = `M${pts[0][0]} ${pts[0][1].toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1].toFixed(1)}`
  }
  return d
}
const WAVE = Array.from({ length: WAVE_FRAMES + 1 }, (_, i) => wavePath((i / WAVE_FRAMES) * 2 * Math.PI))
const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
function Wave({ stroke, width, mood }: { stroke: string; width: number; mood: Mood }) {
  return (
    <path d={WAVE[0]} stroke={stroke} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {mood !== 'sleep' && !still() && <animate key={mood} attributeName="d" dur={mood === 'happy' ? '0.7s' : '1.6s'} repeatCount="indefinite" values={WAVE.join(';')} />}
    </path>
  )
}
export const CREW: Record<CrewId, Member> = {
  kick: {
    name: 'Kick', eyes: [46, 50, 74, 50], r: 4, ink: INK, mouth: [60, 70],
    body: <>
      <path d="M48 94v16M72 94v16M40 110h10M70 110h10" stroke={INK} strokeWidth={4} strokeLinecap="round" />
    </>,
    front: <circle cx="60" cy="56" r="40" fill="#ff2e7e" stroke={INK} {...s3} />,
    rest: <ellipse cx="60" cy="68" rx="9" ry="7" fill={INK} />,
  },
  knob: {
    name: 'Knob', eyes: [48, 62, 72, 62], r: 4, ink: CREAM, mouth: [61, 78],
    body: <>
      <circle cx="60" cy="62" r="40" fill="#36332e" stroke={INK} {...s3} />
      <circle cx="60" cy="62" r="29" fill="#4a463f" />
      <line className="crew-needle" x1="71.8" y1="36.5" x2="77.6" y2="23.8" stroke={CREAM} strokeWidth={6} strokeLinecap="round" />
    </>,
    rest: <path d="M50 76Q62 84 72 73" stroke={CREAM} strokeWidth={3.5} fill="none" strokeLinecap="round" />,
  },
  sine: {
    name: 'Sine', eyes: [92, 52, 102, 53], r: 3.2, ink: '#fff', mouth: [97, 62],
    body: mood => <>
      <Wave stroke={INK} width={28} mood={mood} />
      <Wave stroke="#2747f5" width={22} mood={mood} />
    </>,
    rest: <path d="M92 61Q97 65 102 62" stroke="#fff" strokeWidth={2.5} fill="none" strokeLinecap="round" />,
  },
  fader: {
    name: 'Fader', eyes: [48, 55, 72, 55], r: 4, ink: INK, mouth: [60, 67],
    body: <>
      <rect x="52" y="10" width="16" height="100" rx="8" fill="#2c2a26" stroke={INK} {...s3} />
    </>,
    front: <rect x="28" y="40" width="64" height="38" rx="11" fill={CREAM} stroke={INK} {...s3} />,
    rest: <path d="M49 63Q60 78 71 63Z" fill={INK} stroke={INK} strokeWidth={2} strokeLinejoin="round" />,
  },
  hat: {
    name: 'Hat', eyes: [47, 42, 71, 38], r: 4, ink: INK, mouth: null,
    body: <>
      <path d="M60 62v42M60 104l-18 8M60 104l18 8" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <ellipse cx="60" cy="64" rx="46" ry="10" fill="#ffc53d" stroke={INK} {...s3} />
    </>,
    front: <ellipse cx="60" cy="42" rx="46" ry="11" fill="#ffc53d" stroke={INK} transform="rotate(-9 60 42)" {...s3} />,
  },
  cable: {
    name: 'Cable', eyes: [72, 27, 87, 27], r: 3.6, ink: INK, mouth: [79.5, 38],
    body: <>
      <path d="M16 100C16 62 52 104 56 72S34 46 60 36" stroke={INK} strokeWidth={9} fill="none" strokeLinecap="round" />
    </>,
    front: <>
      <rect x="98" y="26" width="14" height="9" rx="3" fill="#dcd5c7" stroke={INK} {...s3} />
      <rect x="58" y="14" width="42" height="32" rx="10" fill="#3ee58f" stroke={INK} {...s3} />
    </>,
    rest: <path d="M73 36Q79 41 86 36" stroke={INK} strokeWidth={3} fill="none" strokeLinecap="round" />,
  },
  metro: {
    name: 'Metro', eyes: [51, 66, 66, 70], r: 4, ink: INK, mouth: [57, 84],
    body: <>
      <path d="M36 106L50 16h20l14 90Z" fill="#dcd5c7" stroke={INK} strokeLinejoin="round" {...s3} />
      <g className="crew-swing">
        <line x1="60" y1="96" x2="80" y2="28" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
        <circle cx="74" cy="48" r="6" fill="#ff2e7e" stroke={INK} strokeWidth={2.5} />
      </g>
    </>,
    rest: <circle cx="57" cy="84" r="4" fill="none" stroke={INK} {...s3} />,
  },
  speaker: {
    name: 'Speaker', eyes: [48, 38, 76, 38], r: 4.5, ink: INK, mouth: null,
    body: <>
      <rect x="24" y="10" width="72" height="100" rx="14" fill={INK} />
      <circle cx="46" cy="36" r="10" fill={CREAM} />
      <circle cx="74" cy="36" r="10" fill={CREAM} />
      <circle cx="60" cy="78" r="22" fill="#36332e" stroke={CREAM} {...s3} />
      <circle className="crew-cone" cx="60" cy="78" r="9" fill={CREAM} />
    </>,
  },
}

/** Eyes and mouth for a mood, scaled to the member's eye size. */
function Face({ m, mood }: { m: Member; mood: Mood }) {
  const [x1, y1, x2, y2] = m.eyes, k = m.r / 4, line = { stroke: m.ink, strokeWidth: 3.5 * k, fill: 'none', strokeLinecap: 'round' as const }
  const arc = (x: number, y: number, up: boolean) => <path d={`M${x - 6 * k} ${y + (up ? 2 : 0) * k}Q${x} ${y + (up ? -6 : 6) * k} ${x + 6 * k} ${y + (up ? 2 : 0) * k}`} {...line} />
  const [mx, my] = m.mouth ?? [0, 0]
  if (mood === 'happy') return <>{arc(x1, y1, true)}{arc(x2, y2, true)}{m.mouth && <path d={`M${mx - 14 * k} ${my - 4 * k}Q${mx} ${my + 18 * k} ${mx + 14 * k} ${my - 4 * k}Z`} fill={m.ink} />}</>
  if (mood === 'sleep') return <>
    {arc(x1, y1, false)}{arc(x2, y2, false)}
    {m.mouth && <circle cx={mx} cy={my} r={4 * k} fill={m.ink} />}
    <path className="crew-z" d="M92 6h12L92 20h12" stroke={INK} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
  if (mood === 'puzzled') return <>
    <g className="crew-eyes"><circle cx={x1} cy={y1 + 2 * k} r={m.r} fill={m.ink} /><circle cx={x2} cy={y2 - 3 * k} r={m.r * 1.35} fill={m.ink} /></g>
    {m.mouth && <path d={`M${mx - 12 * k} ${my}Q${mx - 6 * k} ${my - 5 * k} ${mx} ${my}T${mx + 12 * k} ${my}`} {...line} />}
  </>
  return <><g className="crew-eyes"><circle cx={x1} cy={y1} r={m.r} fill={m.ink} /><circle cx={x2} cy={y2} r={m.r} fill={m.ink} /></g>{m.rest}</>
}

/** One crew member. `label`: the accessible name; leave it out where the name is written next to it. */
export function Crew({ id, mood = 'idle', size = 48, label }: { id: string; mood?: Mood; size?: number; label?: string }) {
  const key: CrewId = (CREW_IDS as readonly string[]).includes(id) ? (id as CrewId) : 'kick', m = CREW[key]
  return (
    <svg className={`crew crew-${mood} crew-is-${key}`} viewBox="0 0 120 120" width={size} height={size} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {typeof m.body === 'function' ? m.body(mood) : m.body}
      <g className="crew-front">{m.front}<Face m={m} mood={mood} /></g>
    </svg>
  )
}

export const crewName = (id: string) => CREW[(CREW_IDS as readonly string[]).includes(id) ? (id as CrewId) : 'kick'].name

/** Pick a crew member: eight buttons, the chosen one pressed, its trait under them. */
export function CrewPicker({ value, onPick, label }: { value: string; onPick: (id: CrewId) => void; label: string }) {
  const t = useT()
  const chosen = (CREW_IDS as readonly string[]).includes(value) ? value as CrewId : null
  return (
    <div className="crew-picker">
      <div className="crew-row" role="group" aria-label={label}>
        {CREW_IDS.map(id => (
          <button key={id} type="button" className="crew-pick" aria-pressed={value === id} onClick={() => onPick(id)}>
            <Crew id={id} mood={value === id ? 'happy' : 'idle'} size={52} />
            <span>{CREW[id].name}</span>
          </button>
        ))}
      </div>
      <p className="crew-trait" aria-live="polite">{chosen ? <><b>{CREW[chosen].name}.</b> {t(CREW_TRAITS[chosen])}</> : t('Pick one. You can change it any time.')}</p>
    </div>
  )
}
