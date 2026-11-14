// Run: npm test. Replays a known solution for every lesson and asserts each step passes in order.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CLAP, HAT, KICK, OPEN_HAT, SNARE, initialState, reduce, reduceRemote, sanitize, type Action, type DawState } from './daw/model.ts'
import { LESSONS, MODULES } from './lessons.ts'
import { UI_STRINGS, isCovered, translate, type Lang } from './i18n/index.ts'
import { EAR_SOLUTIONS } from './lessons/ear.ts'
import { THEORY_SOLUTIONS } from './lessons/theory.ts'

type A = Action & { via?: 'kbd' | 'mouse' }
const k = (a: Action): A => ({ ...a, via: 'kbd' })
const draw = (pitch: number, list: number[]): A[] => list.map(step => ({ type: 'toggleNote', pitch, step }))
const dev = (s: DawState, t: number) => s.tracks[t].devices[s.tracks[t].devices.length - 1].id
const param = (t: number, key: string, value: number) => (s: DawState): A => ({ type: 'param', t, id: dev(s, t), key, value })

type Move = A | ((s: DawState) => A)
const SOLUTIONS: Record<string, Move[][]> = {
  transport: [[k({ type: 'togglePlay' })], [{ type: 'metronome' }], [{ type: 'tempo', bpm: 124 }], [k({ type: 'togglePlay' })]],
  views: [[k({ type: 'toggleView' })], [k({ type: 'toggleView' })], [k({ type: 'toggleDetail' })], [k({ type: 'toggleDetail' })]],
  launch: [[{ type: 'launch', t: 0, s: 0 }], [{ type: 'launch', t: 1, s: 0 }], [{ type: 'scene', s: 1 }], [{ type: 'stopAll' }]],
  'first-clip': [[{ type: 'select', t: 0, s: 0 }], [k({ type: 'createClip' })], [{ type: 'clipName', name: 'Beat' }]],
  draw: [[k({ type: 'toggleDraw' })], draw(KICK, [0, 4, 8, 12]), draw(CLAP, [4, 12]), [{ type: 'launch', t: 0, s: 0 }]],
  duplicate: [[k({ type: 'duplicateClip' })], draw(OPEN_HAT, [14]), [{ type: 'launch', t: 0, s: 0 }, { type: 'launch', t: 0, s: 1 }],
    [{ type: 'select', t: 0, s: 0 }, k({ type: 'deleteClip' })]],
  backbeat: [draw(SNARE, [4, 12]), draw(HAT, [0, 2, 4, 6, 8, 10, 12, 14]), [...draw(HAT, [14]), ...draw(OPEN_HAT, [14])]],
  velocity: [draw(SNARE, [7]), [{ type: 'velocity', vel: 30 }],
    [2, 6, 10, 14].map(st => (s: DawState): A => ({ type: 'selectNote', i: s.tracks[0].clips[0]!.notes.findIndex(n => n.pitch === HAT && n.step === st) }))
      .flatMap(sel => [sel, { type: 'velocity', vel: 60 } as A])],
  length: [[{ type: 'selectLoop' }, k({ type: 'dupLoop' })], draw(KICK, [30, 31]), [{ type: 'launch', t: 0, s: 0 }]],
  bassline: [draw(36, [0, 8]), [...draw(43, [6]), ...draw(46, [12])], [{ type: 'scene', s: 0 }]],
  transpose: [[{ type: 'selectNote', i: 0 }, k({ type: 'selectAll' })], [k({ type: 'transpose', semis: 12 })], [k({ type: 'transpose', semis: -12 })], Array(7).fill(k({ type: 'transpose', semis: 1 }))],
  chords: [[{ type: 'createClip', t: 2, s: 0 }], [...draw(60, [0]), ...draw(63, [0]), ...draw(67, [0])], [...draw(65, [8]), ...draw(68, [8]), ...draw(72, [8])]],
  'mute-solo': [[{ type: 'scene', s: 0 }], [{ type: 'solo', t: 1 }], [{ type: 'solo', t: 1 }, { type: 'mute', t: 2 }]],
  volume: [[{ type: 'volume', t: 2, db: -12 }], [{ type: 'volume', t: 1, db: -4 }], [{ type: 'scene', s: 0 }]],
  pan: [[{ type: 'pan', t: 2, pan: 35 }], [{ type: 'pan', t: 0, pan: -15 }], [{ type: 'pan', t: 0, pan: 0 }]],
  filter: [[{ type: 'addDevice', t: 1, device: 'Auto Filter' }], [param(1, 'freq', 400)], [param(1, 'res', 0.7)],
    [s => ({ type: 'toggleDevice', t: 1, id: dev(s, 1) }), s => ({ type: 'toggleDevice', t: 1, id: dev(s, 1) })]],
  reverb: [[{ type: 'addDevice', t: 2, device: 'Reverb' }], [param(2, 'decay', 5)], [param(2, 'mix', 0.6), { type: 'launch', t: 2, s: 0 }]],
  compressor: [[{ type: 'addDevice', t: 0, device: 'Compressor' }], [param(0, 'threshold', -30)], [param(0, 'ratio', 6)]],
  capstone: [[{ type: 'createClip', t: 0, s: 0 }, ...draw(KICK, [0, 4, 8, 12])], [{ type: 'createClip', t: 1, s: 0 }, ...draw(36, [0, 4, 8, 12])],
    [{ type: 'createClip', t: 2, s: 0 }, ...draw(60, [0]), ...draw(63, [0]), ...draw(67, [0])], [{ type: 'addDevice', t: 2, device: 'Reverb' }, { type: 'scene', s: 0 }]],
}

// Generated lines (progress feedback, guide labels) seen while replaying; they need translations too.
const dynamic = new Set<string>()
function see(step: (typeof LESSONS)[number]['steps'][number], s: DawState) {
  if (step.progress) dynamic.add(step.progress(s))
  for (const t of step.at?.(s) ?? []) if (typeof t !== 'string') dynamic.add(t[1])
}

const ALL: Record<string, Move[][]> = { ...SOLUTIONS, ...THEORY_SOLUTIONS, ...EAR_SOLUTIONS }
for (const lesson of LESSONS) {
  const sol = ALL[lesson.id]
  assert.ok(sol, `missing solution for ${lesson.id}`)
  assert.equal(sol.length, lesson.steps.length, `${lesson.id}: solution/step count mismatch`)
  let s = lesson.setup?.() ?? initialState()
  lesson.steps.forEach((step, i) => {
    const logStart = s.log.length
    assert.equal(step.check(s, []), false, `${lesson.id} step ${i + 1} passes before the learner acts`)
    see(step, s)
    for (const m of sol[i]) { s = reduce(s, typeof m === 'function' ? m(s) : m); see(step, s) }
    assert.ok(step.check(s, s.log.slice(logStart)), `${lesson.id} step ${i + 1} not solvable: ${step.text}`)
  })
}

// Transpose acts on the selection only, like Live.
{
  const s0 = LESSONS.find(l => l.id === 'transpose')!.setup!()
  assert.equal(reduce(s0, { type: 'transpose', semis: 12 }), s0, 'transpose without selection must be a no-op')
}

// Every guide target function runs on the setup state without throwing.
for (const l of LESSONS) { const s = l.setup?.() ?? initialState(); l.steps.forEach(st => st.at?.(s)) }

// Shortcut-required steps must reject the mouse path.
{
  const views = LESSONS.find(l => l.id === 'views')!
  const s = reduce(initialState(), { type: 'toggleView' })
  assert.equal(views.steps[0].check(s, s.log), false)
}

for (const l of LESSONS) assert.ok(l.intro, `${l.id}: no spoken intro in src/lessons/intros.ts`)

// ---- translations: every course string exists in every language ----
// I18N_LANG=es limits the check to one language; I18N_DUMP=1 prints what is missing instead of failing.
{
  const fixed = new Set<string>(UI_STRINGS)
  for (const m of MODULES) fixed.add(m.title)
  for (const l of LESSONS) {
    fixed.add(l.title); fixed.add(l.blurb); l.inLive?.forEach(x => fixed.add(x))
    for (const st of l.steps) { fixed.add(st.text); fixed.add(st.hint); if (st.why) fixed.add(st.why) }
  }
  dynamic.delete('')
  const keys = (x: string) => (x.match(/\[\[.+?\]\]/g) ?? []).sort().join()
  const langs = (process.env.I18N_LANG ? [process.env.I18N_LANG] : ['es', 'de']) as Exclude<Lang, 'en'>[]
  for (const lang of langs) {
    const missing = [...fixed].filter(x => !isCovered(lang, x))
    const missingDyn = [...dynamic].filter(x => !fixed.has(x) && translate(lang, x) === x && !isCovered(lang, x))
    const badKeys = [...fixed].filter(x => isCovered(lang, x) && keys(translate(lang, x)) !== keys(x))
    if (process.env.I18N_DUMP) { console.log(JSON.stringify({ lang, missing, generatedLinesWithoutPattern: missingDyn, shortcutTokensChanged: badKeys }, null, 1)); continue }
    assert.deepEqual(missing, [], `${lang}: untranslated strings`)
    assert.deepEqual(missingDyn, [], `${lang}: generated lines without a pattern`)
    assert.deepEqual(badKeys, [], `${lang}: [[shortcut]] tokens must be kept unchanged`)
  }
}

// ---- page strings: every literal inside a t(...) call, ternaries included, exists in every language ----
{
  /** Each quoted literal between `t(` and its closing parenthesis. */
  const literalsInT = (src: string) => {
    const out = new Set<string>()
    for (const m of src.matchAll(/\bt\(/g)) {
      for (let i = m.index + 2, depth = 1; depth && i < src.length;) {
        const lit = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/y
        lit.lastIndex = i
        const q = lit.exec(src)
        if (q) { out.add(q[1] ?? q[2]); i = lit.lastIndex; continue }
        if (src[i] === '(') depth++
        else if (src[i] === ')') depth--
        i++
      }
    }
    return out
  }
  const files = ['pages/Teach.tsx', 'pages/Join.tsx', 'pages/Live.tsx', 'pages/LessonPage.tsx', 'pages/Landing.tsx', 'pages/Pricing.tsx', 'main.tsx']
  const strings = new Set(files.flatMap(f => [...literalsInT(readFileSync(new URL(f, import.meta.url), 'utf8'))]))
  assert.ok(strings.has('Your teacher is watching this simulator') && strings.has('Take control'), 'page string scan finds nothing')
  for (const lang of ['es', 'de'] as const) {
    const missing = [...strings].filter(s => translate(lang, s) === s && !isCovered(lang, s))
    if (process.env.I18N_DUMP) console.log(lang, JSON.stringify(missing, null, 1)); else assert.deepEqual(missing, [], `${lang}: page strings without a translation`)
  }
}

// ---- classroom: states and actions from other browsers ----
{
  // A real state passes through sanitize unchanged, for every lesson's setup and its solved end state.
  for (const l of LESSONS) { const s0 = l.setup?.() ?? initialState(); assert.deepEqual(sanitize(s0, s0.log), s0, `${l.id}: sanitize changed a valid state`) }
  let s = initialState()
  for (const a of [{ type: 'createClip', t: 0, s: 0 }, { type: 'toggleNote', pitch: 36, step: 0 }, { type: 'addDevice', t: 0, device: 'Reverb' }, { type: 'clipBars', bars: 2 }, { type: 'launch', t: 0, s: 0 }] as const) s = reduce(s, a)
  assert.deepEqual(sanitize(s, s.log), s, 'sanitize changed an edited state')
  // Hostile input is forced into range or refused.
  assert.equal(sanitize(null), null); assert.equal(sanitize({ tracks: 1 }), null)
  const bad = sanitize({ tracks: [{ clips: [{ bars: 1e6, notes: [{ pitch: 'x', step: -5, len: 1e9, vel: NaN }] }], devices: [{ type: 'Reverb', p: { decay: 5000 } }, { type: 'X' }], volume: 1e9 }, 7], tempo: -120, playing: true, sel: { t: 9, s: 99 }, selNotes: [0, 5, 'a'], playingSlot: [99] })!
  assert.equal(bad.tempo, 20); assert.equal(bad.tracks.length, 3); assert.equal(bad.tracks[0].clips[0]!.bars, 1)
  assert.deepEqual(bad.tracks[0].clips[0]!.notes, [{ pitch: 60, step: 0, len: 16, vel: 100 }])
  assert.equal(bad.tracks[0].devices.length, 1); assert.equal(bad.tracks[0].devices[0].p.decay, 10); assert.equal(bad.tracks[0].volume, 6)
  assert.deepEqual(bad.sel, { t: 2, s: 7 }); assert.deepEqual(bad.selNotes, []); assert.deepEqual(bad.playingSlot, [7, null, null])
  // Remote actions: unknown, forbidden or crashing ones change nothing; a normal one works.
  const s1 = initialState()
  for (const a of [null, 5, {}, { type: 'nope' }, { type: 'load', state: {} }, { type: 'answer', value: 'a' }, { type: 'select', t: 9, s: 0 }, { type: 'addDevice', t: 5, device: 'Reverb' }])
    assert.doesNotThrow(() => sanitize(reduceRemote(s1, a)), `remote action ${JSON.stringify(a)}`)
  assert.equal(reduceRemote(s1, { type: 'nope' }), s1); assert.equal(reduceRemote(s1, { type: 'load', state: {} }), s1)
  assert.equal(reduceRemote(s1, { type: 'addDevice', t: 0, device: 'X' }).tracks[0].devices.length, 0)
  assert.equal(reduceRemote(s1, { type: 'metronome' }).metronome, true)
}

console.log(`ok: ${LESSONS.length} lessons, ${LESSONS.reduce((n, l) => n + l.steps.length, 0)} steps`)
