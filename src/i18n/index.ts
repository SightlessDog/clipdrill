// Course translations. English strings are the keys (gettext style), so lessons stay readable and
// a missing translation falls back to English instead of breaking.
import { de } from './de.ts'
import { es } from './es.ts'
import { SITE } from './site.ts'
import { CLASSROOM } from './classroom.ts'
import { INTROS, OUTROS } from '../lessons/intros.ts'

export type Lang = 'en' | 'es' | 'de'
/** `label`: the language's own name, read out for the flag button. */
export const LANGS: { id: Lang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'es', label: 'Español' }, { id: 'de', label: 'Deutsch' }]

export interface Pack {
  /** Exact English string -> translation. */
  strings: Record<string, string>
  /** For generated lines ("Kick: 3 of 4 right"). The regex must match the whole line; `t` translates a captured fragment. */
  patterns: [RegExp, (m: RegExpMatchArray, t: (s: string) => string) => string][]
  /** Strings that are deliberately identical to English (e.g. "Tab"). */
  same?: string[]
}

const PACKS: Record<Exclude<Lang, 'en'>, Pack> = { es, de }
const ROWS = [...SITE, ...CLASSROOM, ...Object.values(INTROS), ...OUTROS]
const SITE_MAP = { es: new Map(ROWS.map(r => [r[0], r[1]])), de: new Map(ROWS.map(r => [r[0], r[2]])) }

/** Replace {name} placeholders: fill('{n} lessons', { n: 3 }). */
export const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m))

export function translate(lang: Lang, s: string): string {
  if (lang === 'en' || !s) return s
  const pack = PACKS[lang]
  const hit = pack.strings[s]
  if (hit !== undefined) return hit
  const site = SITE_MAP[lang].get(s)
  if (site !== undefined) return site
  for (const [re, fn] of pack.patterns) {
    const m = s.match(re)
    if (m && m[0] === s) return fn(m, x => translate(lang, x))
  }
  return s
}
export const isCovered = (lang: Exclude<Lang, 'en'>, s: string) => s in PACKS[lang].strings || SITE_MAP[lang].has(s) || !!PACKS[lang].same?.includes(s)

/** Stable short id for a line of text: names the pre-generated voice-over file. FNV-1a, 32 bit. */
export function hashText(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/** Lesson-page and course-page interface strings. Every entry needs a translation in each pack. */
export const UI_STRINGS = [
  'Course', 'Pricing', 'Certificate', 'Continue', 'Start free', 'Course language',
  'Module', 'Now', 'Show hint', '(half XP)', 'Why', 'Hear the target', 'Stop', 'Play', 'It is',
  'Not that one. Listen again and compare.', 'Correct', 'Lesson complete', 'XP lesson bonus.',
  'No XP for repeats, but repetition builds speed.', 'Next', 'Get your certificate', 'Replay', 'Reset lesson',
  'Show me where', 'Voice-over', 'Reward sounds', 'A short chime when you collect XP', 'Play the explanation again', 'Now do it in Live', 'Mouse or keyboard both work.', 'lists shortcuts', 'steps out',
  'The simulator needs a keyboard and a wider screen. Open this lesson on a laptop or desktop.',
  'Lesson not found', 'Back to the course', 'PRO LESSON', 'is part of Clipdrill Pro.',
  'You finished the free modules or skipped ahead. Unlock every lesson, every future lesson and the certificate.',
  'Press', 'then',
  'THE COURSE', 'Your pattern.', 'Each pad is a lesson. Light them all up to earn your certificate.', 'Lessons', 'Start',
  'FREE', 'PRO', 'Done', 'Up next', 'drills', 'Pro',
  'Click', 'Click ▶', 'Drag ↕', 'Drag or double-click', 'Click or ⇧Tab', 'Press Tab', 'Press Tab to go back', 'Open Clip view', 'Open Device view',
]
