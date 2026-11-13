// Pre-generates voice-over with ElevenLabs: per language, each lesson's intro, every step's "why" and the sign-offs.
//   npm run vo -- --dry        count lines and characters, call nothing
//   npm run vo -- --quota      show how many characters the account has left
//   npm run vo -- --lang=en    one language only
//   npm run vo -- --say=de     print the exact text sent to the voice (to check pronunciation respellings)
//   npm run vo -- --keep-old   generate nothing new for lines that still have a first-run clip (saves quota)
//   npm run vo                 generate what is missing, delete clips nothing points to
// Needs ELEVENLABS_API_KEY in .env.
// A clip is named by the hash of (spoken text, voice, model, settings), so a line is only paid for again
// when one of those changes. manifest.json maps the hash of the on-screen text to the clip.
import { existsSync } from 'node:fs'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { LANGS, hashText, translate, type Lang } from '../src/i18n/index.ts'
import { LESSONS } from '../src/lessons.ts'
import { OUTROS } from '../src/lessons/intros.ts'

const VOICES: Record<Lang, string> = { en: 'xd8j2LFPw16XKmJ5qeBK', de: 'gSZiss4v1BGsE1cTgoWF', es: 'tomkxGQGz4b1kE0EM722' }
const MODEL = process.env.ELEVENLABS_MODEL ?? 'eleven_multilingual_v2'
// Higher stability gives calmer delivery and firmer sentence endings; style 0 avoids theatrical upswings.
const SETTINGS = { stability: 0.62, similarity_boost: 0.8, style: 0, use_speaker_boost: true, speed: 0.96 }

// What the voice reads can differ from what the learner sees: product names, units and note names
// are respelled per language so they are pronounced correctly. On-screen text is never changed.
const DE_SHARP: Record<string, string> = { C: 'Cis', D: 'Dis', F: 'Fis', G: 'Gis', A: 'Ais' }
const SAY: Record<Lang, [RegExp, string | ((...m: string[]) => string)][]> = {
  en: [
    [/\bLive\b/g, 'Lyve'], [/([A-G])#/g, '$1 sharp '], [/(\d+):1\b/g, '$1 to 1'],
    [/(\d) ?dB\b/g, '$1 decibels'], [/(\d) ?kHz\b/g, '$1 kilohertz'], [/(\d) ?Hz\b/g, '$1 hertz'],
  ],
  es: [
    [/\bLive\b/g, 'Laiv'], [/([A-G])#/g, '$1 sostenido '], [/(\d+):1\b/g, '$1 a 1'],
    [/(\d) ?dB\b/g, '$1 decibelios'], [/(\d) ?kHz\b/g, '$1 kilohercios'], [/(\d) ?Hz\b/g, '$1 hercios'],
  ],
  de: [
    [/\bLive\b/g, 'Laiv'], [/([A-G])#/g, (_m, n) => (DE_SHARP[n] ?? n) + ' '], [/(\d+):1\b/g, '$1 zu 1'],
    [/(\d) ?dB\b/g, '$1 Dezibel'], [/(\d) ?kHz\b/g, '$1 Kilohertz'], [/(\d) ?Hz\b/g, '$1 Hertz'],
  ],
}
function spoken(lang: Lang, text: string) {
  let s = text.replace(/\[\[(.+?)\]\]/g, '$1').replace(/Dry\/Wet/g, 'Dry Wet').replace(/(\d)-(?=\d)/g, '$1, ')
  for (const [re, to] of SAY[lang]) s = s.replace(re, to as string)
  s = s.replace(/ {2,}/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim()
  return /[.!?]$/.test(s) ? s : s + '.' // a clip that does not end on a full stop sounds unfinished
}

const dry = process.argv.includes('--dry')
const keepOld = process.argv.includes('--keep-old')
const only = process.argv.find(a => a.startsWith('--lang='))?.slice(7)
const say = process.argv.find(a => a.startsWith('--say='))?.slice(6) as Lang | undefined
const key = process.env.ELEVENLABS_API_KEY
const OUT = new URL('../public/vo/', import.meta.url).pathname

if (process.argv.includes('--quota')) {
  const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key ?? '' } })
  if (!r.ok) throw new Error(`quota: HTTP ${r.status} ${await r.text()}`)
  const q = await r.json()
  console.log(`plan ${q.tier}: ${q.character_limit - q.character_count} of ${q.character_limit} characters left`)
  process.exit(0)
}

const source = [...new Set([
  ...LESSONS.flatMap(l => [l.intro, ...l.steps.map(s => s.why)]),
  ...OUTROS.map(o => o[0]),
].filter((x): x is string => !!x))]

const manifest: Record<string, Record<string, string>> = {}
let made = 0, chars = 0

for (const { id: lang } of LANGS) {
  const dir = OUT + lang + '/'
  await mkdir(dir, { recursive: true })
  const lines = source.map(en => ({ en, text: translate(lang, en) })).filter(l => lang === 'en' || l.text !== l.en)
  if (lines.length < source.length) console.warn(`${lang}: ${source.length - lines.length} lines have no translation and are skipped`)
  const jobs = lines.map(l => {
    const speech = spoken(lang, l.text)
    return { key: hashText(l.text), speech, same: speech === l.text, file: hashText(JSON.stringify([speech, VOICES[lang], MODEL, SETTINGS])) }
  }).map(j => {
    // --keep-old: until a line is regenerated, keep using the clip from the first run (named by the on-screen text).
    // Lines that need a pronunciation respelling are always regenerated.
    const useOld = keepOld && j.same && !existsSync(`${dir}${j.file}.mp3`) && existsSync(`${dir}${j.key}.mp3`)
    return useOld ? { ...j, file: j.key } : j
  })
  if (say === lang) for (const j of jobs) console.log(j.speech)
  const missing = jobs.filter(j => !existsSync(`${dir}${j.file}.mp3`))
  const need = missing.reduce((n, j) => n + j.speech.length, 0)
  if (!only || only === lang) { console.log(`${lang}: ${jobs.length} lines, ${missing.length} to generate (${need} characters)`); chars += need }
  if (!dry && !say && (!only || only === lang)) {
    if (missing.length && !key) throw new Error('Set ELEVENLABS_API_KEY in .env')
    for (const j of missing) {
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICES[lang]}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': key!, 'content-type': 'application/json' },
        body: JSON.stringify({ text: j.speech, model_id: MODEL, voice_settings: SETTINGS }),
      })
      if (!res.ok) throw new Error(`${lang} "${j.speech.slice(0, 40)}...": HTTP ${res.status} ${await res.text()}`)
      await writeFile(`${dir}${j.file}.mp3`, Buffer.from(await res.arrayBuffer()))
      made++
    }
    const wanted = new Set(jobs.map(j => j.file + '.mp3'))
    for (const f of await readdir(dir)) if (f.endsWith('.mp3') && !wanted.has(f)) await rm(dir + f)
  }
  manifest[lang] = Object.fromEntries(jobs.filter(j => existsSync(`${dir}${j.file}.mp3`)).map(j => [j.key, j.file]))
}

if (!dry && !say) await writeFile(OUT + 'manifest.json', JSON.stringify(manifest))
if (!say) console.log(dry ? `dry run: ${chars} characters would be sent` : `done: ${made} clips generated`)
