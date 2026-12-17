import { preview, previewCue } from './lessons/preview.ts'
import { historyLog } from './daw/model.ts'
import { recordStep, SHOWN, MASTERED, ASSISTED, grade as stepGrade } from './mastery.ts'
// Run: npm test. Replays a known solution for every lesson and asserts each step passes in order.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CLAP, DRUM_ROWS, HAT, KICK, OPEN_HAT, PERC_ROWS, SIDE_STICK, SNARE, TAMBOURINE, coalesce, homePitch, initialState, isKit, pitchRows, reduce, reduceRemote, sanitize, type Action, type DawState } from './daw/model.ts'
import { LESSONS, MODULES, lessonById } from './lessons.ts'
import { COACH_STRINGS, review } from './coach.ts'
import { fromAccount, merge, toAccount } from './account-progress.ts'
import { UI_STRINGS, isCovered, translate, type Lang } from './i18n/index.ts'
import { SOLUTIONS as ALL } from './lessons/solutions.ts'
import { CREW_IDS, CREW_TRAITS, MAX_LINK, NO_STREAK, atRisk, bump, dailyNumber, decodeBeat, encodeBeat, grade, puzzle, puzzleCells, shareText, solved, streakNow, type Cells } from './game.ts'
import { groove, matchesGroove, matchesShore } from './lessons/shore.ts'
import { demoSong, TOTAL } from './pages/demo-song.ts'
import { rig, BEAT, BASS, KEYS } from './lessons/kit.ts'

// Generated lines (progress feedback, guide labels) seen while replaying; they need translations too.
const dynamic = new Set<string>()
function see(step: (typeof LESSONS)[number]['steps'][number], s: DawState) {
  if (step.progress) dynamic.add(step.progress(s))
  for (const t of step.at?.(s) ?? []) if (typeof t !== 'string') dynamic.add(t[1])
}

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

// Tracks can be added up to the limit and removed again; a sidechain follows its source track.
{
  let s = initialState()
  for (let i = 0; i < 9; i++) s = reduce(s, { type: 'addTrack', kind: 'bass' })
  assert.equal(s.tracks.length, 8, 'no more than 8 tracks')
  assert.deepEqual([s.playingSlot.length, s.arr.length, s.over.length, s.auto.length, s.autoShow.length], [8, 8, 8, 8, 8])
  assert.deepEqual(sanitize(s, s.log), s, 'a set with added tracks survives the network check')
  s = reduce(s, { type: 'addDevice', t: 1, device: 'Compressor' })
  const id = s.tracks[1].devices[0].id
  s = reduce(s, { type: 'param', t: 1, id, key: 'sc', value: 5 })
  s = reduce(s, { type: 'deleteTrack', t: 3 })
  assert.equal(s.tracks.length, 7); assert.equal(s.tracks[1].devices[0].p.sc, 4, 'sidechain source moved with its track')
  assert.equal(s.tracks[3].name, '4 Bass', 'later tracks are renumbered')
  s = reduce(s, { type: 'deleteTrack', t: 4 })
  assert.equal(s.tracks[1].devices[0].p.sc, -1, 'sidechain source deleted: no input')
  assert.equal(reduce(s, { type: 'deleteTrack', t: 0 }), s, "the course's own tracks cannot be deleted")
}

// Device chain: every device survives the network check, devices reorder and duplicate, and ids never repeat.
{
  const types = ['Auto Filter', 'Chorus-Ensemble', 'Compressor', 'Delay', 'EQ Eight', 'Reverb', 'Saturator', 'Utility'] as const
  let s = initialState()
  for (const device of types) s = reduce(s, { type: 'addDevice', t: 0, device })
  assert.deepEqual(sanitize(s, s.log), s, 'a set with every device survives the network check')
  assert.equal(reduce(s, { type: 'addDevice', t: 0, device: 'Reverb' }), s, 'no more than 8 devices on a track')
  const order = (x: DawState, t = 0) => x.tracks[t].devices.map(d => d.type).join()
  const ids = (x: DawState) => x.tracks.flatMap(tr => tr.devices.map(d => d.id))
  assert.equal(new Set(ids(s)).size, 8)

  // Reorder: `to` is the gap the device is dropped into. The id stays, so the envelope follows the device.
  let m = initialState()
  for (const device of ['Saturator', 'Utility', 'Reverb'] as const) m = reduce(m, { type: 'addDevice', t: 1, device })
  const [sat, util, rev] = m.tracks[1].devices.map(d => d.id)
  m = reduce(m, { type: 'autoPoint', t: 1, id: `${sat}:drive`, step: 0, v: 0.5 })
  const moved = reduce(m, { type: 'moveDevice', t: 1, id: sat, to: 3 })
  assert.equal(order(moved, 1), 'Utility,Reverb,Saturator'); assert.equal(moved.tracks[1].devices[2].id, sat); assert.ok(moved.auto[1][`${sat}:drive`])
  assert.equal(order(reduce(m, { type: 'moveDevice', t: 1, id: rev, to: 0 }), 1), 'Reverb,Saturator,Utility')
  assert.equal(order(reduce(m, { type: 'moveDevice', t: 1, id: util, to: 0 }), 1), 'Utility,Saturator,Reverb')
  for (const to of [0, 1, NaN]) assert.equal(reduce(m, { type: 'moveDevice', t: 1, id: sat, to }), m, 'a drop next to itself changes nothing')
  assert.equal(reduce(m, { type: 'moveDevice', t: 1, id: 999, to: 0 }), m); assert.equal(reduce(m, { type: 'moveDevice', t: 9, id: sat, to: 0 }), m)
  assert.deepEqual(sanitize(moved, moved.log), moved)
  // A device from the Browser lands in the gap it was dropped into.
  assert.equal(order(reduce(m, { type: 'addDevice', t: 1, device: 'Delay', at: 1 }), 1), 'Saturator,Delay,Utility,Reverb')
  // Duplicate: the copy follows the original, with the same settings and its own id.
  const dup = reduce(reduce(m, { type: 'param', t: 1, id: util, key: 'width', value: 0.5 }), { type: 'duplicateDevice', t: 1, id: util })
  assert.equal(order(dup, 1), 'Saturator,Utility,Utility,Reverb'); assert.equal(dup.tracks[1].devices[2].p.width, 0.5); assert.equal(new Set(ids(dup)).size, 4)
  // Removing a device removes its envelopes, so the next device cannot inherit them.
  const gone = reduce(reduce(m, { type: 'autoShow', t: 1, id: `${sat}:drive` }), { type: 'removeDevice', t: 1, id: sat })
  assert.deepEqual(gone.auto[1], {}); assert.equal(gone.autoShow[1], 'volume')

  // A set that was loaded (a reload starts the module again) gets a fresh id for the next device, on any track.
  const loaded = sanitize(JSON.parse(JSON.stringify(m)))!
  const after = reduce(reduce(loaded, { type: 'addDevice', t: 1, device: 'Delay' }), { type: 'addDevice', t: 0, device: 'Delay' })
  assert.equal(new Set(ids(after)).size, 5, 'a device added after a load has its own id')
  // Two devices with one id in data from outside: one is kept.
  assert.equal(sanitize({ tracks: [{ devices: [{ id: 3, type: 'Reverb' }, { id: 3, type: 'Delay' }] }] })!.tracks[0].devices.length, 1)
}

// The Arrangement Loop: the switch, the brace on whole bars, Loop Selection, and sets from before the loop.
{
  const B = 16, s0 = initialState()
  assert.deepEqual([s0.loop, s0.loopStart, s0.loopLen, s0.braceSel], [false, 0, 4 * B, false])
  const brace = (x: DawState) => [x.loopStart / B, x.loopLen / B]
  const on = reduce(s0, { type: 'loop' })
  assert.equal(on.loop, true); assert.equal(reduce(on, { type: 'loop' }).loop, false)
  let s = reduce(s0, { type: 'loopSet', start: 2 * B + 5, len: 3 * B - 7 })
  assert.deepEqual(brace(s), [2, 3], 'the brace snaps to bars'); assert.equal(s.braceSel, true, 'a moved brace is selected')
  assert.deepEqual(brace(reduce(s, { type: 'loopSet', start: -99, len: 0 })), [0, 1], 'not before bar 1, at least one bar')
  assert.deepEqual(brace(reduce(s, { type: 'loopSet', start: 1e9, len: 1e9 })), [511, 1], 'not past the end of the song')
  assert.deepEqual(brace(reduce(s, { type: 'loopSet', start: 500 * B, len: 100 * B })), [500, 12])
  assert.equal(reduce(s, { type: 'loopSet', start: 2 * B, len: 3 * B }), s, 'the same brace changes nothing')
  assert.equal(reduce(s, { type: 'loopSet', start: 4 * B, len: 3 * B }).log.length, s.log.length, 'one drag is one log entry')
  assert.equal(reduce(s, { type: 'insert', step: B }).braceSel, false, 'the insert marker takes the selection')
  assert.deepEqual(sanitize(s, s.log), s, 'sanitize changed a set with a loop')
  // Loop Selection: the selected clip becomes the loop and the loop goes on; again switches it off; no clip: the switch.
  s = reduce(reduce(reduce(s0, { type: 'createClip', t: 0, s: 0 }), { type: 'arrRecord', t: 0, slot: 0, start: 4 * B, len: 2 * B }), { type: 'arrSelect', t: 0, i: 0 })
  const sel = reduce(s, { type: 'loopSelection' })
  assert.deepEqual([sel.loop, ...brace(sel)], [true, 4, 2]); assert.equal(reduce(sel, { type: 'loopSelection' }).loop, false)
  assert.deepEqual([reduce(s0, { type: 'loopSelection' }).loop, ...brace(reduce(s0, { type: 'loopSelection' }))], [true, 0, 4])
  assert.equal(reduce(sel, { type: 'loopSelect' }).arrSel, null, 'the brace takes the selection from the clip')
  // A set saved before the loop existed, and one with bad values.
  const { loop: _a, loopStart: _b, loopLen: _c, braceSel: _d, ...old } = sel
  const back = sanitize(JSON.parse(JSON.stringify(old)))!
  assert.deepEqual([back.loop, back.loopStart, back.loopLen, back.braceSel], [false, 0, 4 * B, false], 'a set without the loop fields loads with the defaults')
  const bad = sanitize({ tracks: [], loop: 'yes', loopStart: 37, loopLen: 'x' })!
  assert.deepEqual([bad.loop, bad.loopStart, bad.loopLen], [false, 2 * B, 4 * B])
  assert.doesNotThrow(() => reduceRemote(s0, { type: 'loopSet', start: 'a', len: null }))
}

// Every guide target function runs on the setup state without throwing.
for (const l of LESSONS) { const s = l.setup?.() ?? initialState(); l.steps.forEach(st => st.at?.(s)) }

// Shortcut-required steps must reject the mouse path.
{
  const views = LESSONS.find(l => l.id === 'views')!
  const s = reduce(initialState(), { type: 'toggleView' })
  assert.equal(views.steps[0].check(s, s.log), false)
  // Undo by the button is not the shortcut the step teaches.
  const draw = LESSONS.find(l => l.id === 'draw')!, undo = draw.steps.find(x => x.text.includes('[[Cmd+Z]]'))!
  const beat = [0, 4, 8, 12].reduce((x, step) => reduce(x, { type: 'toggleNote', pitch: KICK, step }), draw.setup!())
  assert.equal(undo.check(beat, ['toggleNote', 'undo']), false); assert.equal(undo.check(beat, ['toggleNote', 'undo:kbd']), false)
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
  const files = ['pages/Account.tsx', 'pages/Studio.tsx', 'pages/Teach.tsx', 'pages/Join.tsx', 'pages/Live.tsx', 'pages/LessonPage.tsx', 'pages/Landing.tsx', 'pages/Pricing.tsx', 'pages/Legal.tsx', 'main.tsx', 'ui.tsx', 'pages/Daily.tsx', 'pages/Beat.tsx', 'pages/Learn.tsx', 'crew.tsx']
  const strings = new Set(files.flatMap(f => [...literalsInT(readFileSync(new URL(f, import.meta.url), 'utf8'))]))
  assert.ok(strings.has('Your teacher is watching this simulator') && strings.has('Take control'), 'page string scan finds nothing')
  for (const lang of ['es', 'de'] as const) {
    const missing = [...strings].filter(s => translate(lang, s) === s && !isCovered(lang, s))
    if (process.env.I18N_DUMP) console.log(lang, JSON.stringify(missing, null, 1)); else assert.deepEqual(missing, [], `${lang}: page strings without a translation`)
  }
}

// ---- set check: each rule fires on the problem and goes quiet once it is fixed ----
{
  const ids = (s: DawState) => review(s).map(f => f.id).sort().join()
  assert.equal(ids(initialState()), '', 'an empty set has no findings')
  for (const lang of ['es', 'de'] as const) assert.deepEqual(COACH_STRINGS.filter(x => !isCovered(lang, x)), [], `${lang}: set check strings without a translation`)
  for (const l of LESSONS) for (const f of review(l.setup?.() ?? initialState())) assert.ok(lessonById(f.lesson), `set check links to a missing lesson: ${f.lesson}`)

  // A loop: drums with flat hats, a bass, keys. Nothing in the Arrangement.
  const BAR = 16, beat = { name: 'Beat', bars: 1, notes: [KICK, HAT, HAT, HAT, HAT].map((p, i) => ({ pitch: p, step: i * 4 % 16, len: 1, vel: 100 })) }
  const line = (pitch: number) => ({ name: 'Line', bars: 1, notes: [{ pitch, step: 0, len: 4, vel: 100 }] })
  let s = initialState()
  s.tracks[0].clips[0] = beat; s.tracks[1].clips[0] = line(36); s.tracks[2].clips[0] = line(48)
  assert.equal(ids(s), 'duck,hats,loop,lowcut')

  const muted = reduce(s, { type: 'mute', t: 1 })
  assert.equal(ids(muted), 'hats,loop')
  const high = structuredClone(s)
  high.tracks[2].clips[0] = line(74)
  assert.equal(ids(high), 'duck,hats,loop')
  const apart = { ...s, arr: [[{ start: 0, len: BAR, clip: beat }], [{ start: BAR, len: BAR, clip: line(36) }], []] }
  assert.equal(ids(apart), 'hats,short', 'separate parts and unused Session clips should not prompt EQ or ducking')
  // Into an 8-bar Arrangement where everything starts at once.
  s = { ...s, arr: s.tracks.map(tr => [{ start: 0, len: 8 * BAR, clip: tr.clips[0]! }]) }
  assert.equal(ids(s), 'duck,hats,lowcut,short,start')
  // 64 bars, every section the same, no automation.
  s = { ...s, arr: s.tracks.map(tr => [{ start: 0, len: 64 * BAR, clip: tr.clips[0]! }]) }
  assert.equal(ids(s), 'duck,hats,lowcut,same,start,static')

  // Fix it: drums enter after 8 bars, a filter is automated, sidechain on the bass, low cut on the keys, softer offbeat hats.
  s.arr[0] = [{ start: 8 * BAR, len: 56 * BAR, clip: s.tracks[0].clips[0]! }]
  s = reduce(s, { type: 'autoPoint', t: 2, id: 'volume', step: 0, v: 0.5 })
  s = reduce(s, { type: 'addDevice', t: 1, device: 'Compressor' })
  s = reduce(s, { type: 'param', t: 1, id: s.tracks[1].devices[0].id, key: 'sc', value: 0 })
  s = reduce(s, { type: 'addDevice', t: 2, device: 'EQ Eight' })
  s = reduce(s, { type: 'param', t: 2, id: s.tracks[2].devices[0].id, key: 'lowcut', value: 200 })
  s.arr[0][0].clip = s.tracks[0].clips[0] = { ...beat, notes: beat.notes.map((n, i) => ({ ...n, vel: i % 2 ? 70 : 100 })) }
  assert.equal(ids(s), '', 'a fixed set passes')

  // Mix slips: a hot fader, a wet reverb, a forgotten solo.
  s = reduce(s, { type: 'volume', t: 2, db: 4 })
  s = reduce(s, { type: 'addDevice', t: 2, device: 'Reverb' })
  s = reduce(s, { type: 'param', t: 2, id: s.tracks[2].devices[1].id, key: 'mix', value: 0.7 })
  s = reduce(s, { type: 'solo', t: 1 })
  assert.equal(ids(s), 'hot,reverb,solo')
}

// ---- a learner who duplicated or moved the working clip is not stuck ----
{
  const l = LESSONS.find(x => x.id === 'ear-beat')!
  let s = l.setup!()
  s = reduce(s, { type: 'duplicateClip' })                                   // copy lands in slot 2 and is selected
  s = reduce(reduce(s, { type: 'select', t: 0, s: 0 }), { type: 'deleteClip' }) // original deleted
  s = reduce(s, { type: 'select', t: 0, s: 1 })
  for (const m of ALL['ear-beat'][0]) s = reduce(s, typeof m === 'function' ? m(s) : m)
  assert.ok(l.steps[0].check(s, s.log), 'ear-beat: the check must follow the clip to slot 2')
  // Drag and drop moves a clip to an empty slot of its track, and nowhere else.
  const moved = reduce(s, { type: 'moveClip', t: 0, from: 1, to: 0 })
  assert.ok(moved.tracks[0].clips[0] && !moved.tracks[0].clips[1]); assert.deepEqual(moved.sel, { t: 0, s: 0 })
  assert.equal(reduce(moved, { type: 'moveClip', t: 0, from: 0, to: 0 }), moved)
  assert.equal(reduce(moved, { type: 'moveClip', t: 0, from: 3, to: 4 }), moved)
  const two = reduce(moved, { type: 'duplicateClip' })
  assert.equal(reduce(two, { type: 'moveClip', t: 0, from: 0, to: 1 }), two, 'a filled slot refuses the drop')
}

// ---- clipboard: paste stays inside the clip and the note cap, selects what it pasted, and passes the network check ----
{
  const note = (pitch: number, step: number, len = 2) => ({ pitch, step, len, vel: 90 })
  let s = reduce(initialState(), { type: 'createClip', t: 2, s: 0 }) // keys, 1 bar
  s = reduce(reduce(s, { type: 'toggleNote', pitch: 60, step: 0 }), { type: 'toggleNote', pitch: 64, step: 4 })
  // The first pasted note starts at the insert marker; the note that would start after the clip's end is left out, the last one is cut short.
  const p = reduce(s, { type: 'pasteNotes', notes: [note(67, 2), note(69, 5, 4), note(72, 9)], at: 12 })
  assert.deepEqual(p.tracks[2].clips[0]!.notes.slice(2), [note(67, 12), note(69, 15, 1)])
  assert.deepEqual(p.selNotes, [2, 3]); assert.equal(p.log.at(-1), 'pasteNotes')
  assert.deepEqual(sanitize(p, p.log), p, 'sanitize changed a state after a paste')
  // A paste on top of a note replaces it; a key the instrument does not have is left out; nothing to paste changes nothing.
  const over = reduce(s, { type: 'pasteNotes', notes: [note(60, 8, 3), note(10, 8)], at: 1 })
  assert.deepEqual(over.tracks[2].clips[0]!.notes, [{ pitch: 64, step: 4, len: 2, vel: 100 }, note(60, 1, 3)]); assert.deepEqual(over.selNotes, [1])
  assert.equal(reduce(s, { type: 'pasteNotes', notes: [], at: 0 }), s); assert.equal(reduce(s, { type: 'pasteNotes', notes: [note(10, 0)], at: 0 }), s)
  assert.equal(reduce(s, { type: 'pasteNotes', notes: [note(60, 0)], at: NaN }), s)
  // The note cap holds, and hostile notes from the network are forced into range.
  const many = reduce(s, { type: 'pasteNotes', notes: Array.from({ length: 2000 }, (_, i) => note(48 + (i % 37), 8 + (i % 8), 1)), at: 8 })
  assert.ok(many.tracks[2].clips[0]!.notes.length <= 1024); assert.deepEqual(sanitize(many, many.log), many)
  const hostile = reduceRemote(s, { type: 'pasteNotes', notes: [{ pitch: 'x', step: -9, len: 1e9, vel: NaN }, 7, null], at: 1e9 })
  assert.deepEqual(sanitize(hostile, hostile.log), hostile); assert.doesNotThrow(() => reduceRemote(s, { type: 'pasteNotes', notes: 'no', at: 'x' }))
  // Cut removes the selection as Delete does, under its own name in the trail.
  const cut = reduce(reduce(s, { type: 'selectAll' }), { type: 'cutNotes' })
  assert.equal(cut.tracks[2].clips[0]!.notes.length, 0); assert.equal(cut.log.at(-1), 'cutNotes')
  // A clip pastes into the selected empty slot only, as a copy, and only with the notes the target instrument has keys for.
  const clip = s.tracks[2].clips[0]!
  assert.equal(reduce(s, { type: 'pasteClip', clip }), s, 'a filled slot refuses the paste')
  const there = reduce(reduce(s, { type: 'select', t: 2, s: 3 }), { type: 'pasteClip', clip })
  assert.deepEqual(there.tracks[2].clips[3], clip); assert.notEqual(there.tracks[2].clips[3]!.notes, clip.notes); assert.deepEqual(there.sel, { t: 2, s: 3 })
  assert.deepEqual(sanitize(there, there.log), there, 'sanitize changed a state after a clip paste')
  const drums = reduce(reduce(s, { type: 'select', t: 0, s: 0 }), { type: 'pasteClip', clip })
  assert.deepEqual(drums.tracks[0].clips[0]!.notes, [], 'keys notes have no drum row')
  const gone = reduce(s, { type: 'cutClip' })
  assert.equal(gone.tracks[2].clips[0], null); assert.deepEqual(reduce(gone, { type: 'pasteClip', clip }).tracks[2].clips[0], clip, 'cut then paste puts the clip back')
  assert.equal(reduceRemote(gone, { type: 'pasteClip', clip: 5 }), gone); assert.doesNotThrow(() => reduceRemote(gone, { type: 'pasteClip', clip: { bars: 9, notes: [{}] } }))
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
  // Coalescing a teacher's drag for the network keeps order, keeps every discrete action and the end result.
  const drag: Action[] = [{ type: 'tempo', bpm: 121 }, { type: 'tempo', bpm: 122 }, { type: 'metronome' }, { type: 'tempo', bpm: 123 },
    { type: 'volume', t: 0, db: -1 }, { type: 'volume', t: 1, db: -2 }, { type: 'volume', t: 1, db: -3 },
    { type: 'velocityBy', delta: 2 }, { type: 'velocityBy', delta: 3 }, { type: 'velocityBy', delta: -1 }, { type: 'moveNotes', dRow: 0, dStep: 1 }, { type: 'moveNotes', dRow: 0, dStep: 1 }]
  assert.deepEqual(coalesce(drag), [{ type: 'tempo', bpm: 122 }, { type: 'metronome' }, { type: 'tempo', bpm: 123 }, { type: 'volume', t: 0, db: -1 }, { type: 'volume', t: 1, db: -3 },
    { type: 'velocityBy', delta: 5 }, { type: 'velocityBy', delta: -1 }, { type: 'moveNotes', dRow: 0, dStep: 1 }, { type: 'moveNotes', dRow: 0, dStep: 1 }])
  const play = (list: Action[]) => list.reduce((s, a) => reduce(s, a), LESSONS.find(l => l.id === 'velocity')!.setup!())
  assert.deepEqual({ ...play(coalesce(drag)), log: [] }, { ...play(drag), log: [] }, 'coalesced actions give another state')
}

// ---- the added instruments: Percussion is a kit like Drums; Kalimba and Strings are pitched ----
{
  let s = initialState()
  for (const kind of ['perc', 'pluck', 'strings'] as const) s = reduce(s, { type: 'addTrack', kind })
  assert.deepEqual(s.tracks.slice(3).map(t => [t.name, t.kind]), [['4 Percussion', 'perc'], ['5 Kalimba', 'pluck'], ['6 Strings', 'strings']])
  // One note per new track, on the lowest row and on the highest.
  for (const [t, kind] of [[3, 'perc'], [4, 'pluck'], [5, 'strings']] as const) {
    const rows = pitchRows(kind)
    for (const a of [{ type: 'createClip', t, s: 0 }, { type: 'toggleNote', pitch: rows[0].pitch, step: 0 }, { type: 'toggleNote', pitch: rows.at(-1)!.pitch, step: 4 }] as const) s = reduce(s, a)
    assert.deepEqual(s.tracks[t].clips[0]!.notes.map(n => n.len), kind === 'perc' ? [1, 1] : [2, 2], `${kind}: a kit hit is one step long, a note two`)
    assert.equal(rows.length, kind === 'perc' ? 5 : 37); assert.ok(kind === 'perc' || rows.some(r => r.pitch === homePitch(kind)))
  }
  assert.deepEqual(sanitize(s, s.log), s, 'sanitize changed a set with the added instruments')
  assert.deepEqual(sanitize(JSON.parse(JSON.stringify(s)), s.log), s, 'a set with the added instruments does not survive JSON')
  assert.equal(sanitize({ ...s, tracks: s.tracks.map((t, i) => (i === 3 ? { ...t, kind: 'gong' } : t)) })!.tracks[3].kind, 'keys', 'an unknown kind becomes keys')
  // A kit refuses transpose, and its hits move by row; a pitched track transposes.
  const sel = (t: number) => reduce(reduce(s, { type: 'select', t, s: 0 }), { type: 'selectAll' })
  for (const t of [0, 3]) { const k = t === 0 ? reduce(reduce(sel(0), { type: 'createClip', t: 0, s: 0 }), { type: 'toggleNote', pitch: KICK, step: 0 }) : sel(3); assert.ok(k.selNotes.length); assert.equal(reduce(k, { type: 'transpose', semis: 1 }), k, `track ${t}: a kit must not transpose`) }
  assert.deepEqual(reduce(reduce(sel(3), { type: 'selectNote', i: 0 }), { type: 'moveNotes', dRow: 1, dStep: 0 }).tracks[3].clips[0]!.notes.map(n => n.pitch), [TAMBOURINE, SIDE_STICK], 'a Percussion hit moves to the next row')
  for (const t of [4, 5]) assert.deepEqual(reduce(sel(t), { type: 'transpose', semis: -1 }).tracks[t].clips[0]!.notes.map(n => n.pitch), s.tracks[t].clips[0]!.notes.map(n => n.pitch - 1))
  // The two kits share no pitch, so the engine tells every row apart by its pitch alone; the Drums rows are the lessons' rows.
  assert.equal(new Set([...DRUM_ROWS, ...PERC_ROWS].map(r => r.pitch)).size, 10)
  assert.deepEqual(DRUM_ROWS.map(r => r.pitch), [OPEN_HAT, HAT, CLAP, SNARE, KICK]); assert.deepEqual(DRUM_ROWS.map(r => r.pitch), [46, 42, 39, 38, 36])
  assert.ok(isKit('drums') && isKit('perc') && !isKit('pluck') && !isKit('strings') && !isKit('keys') && !isKit('bass') && !isKit('synth'))
}

// ---- account progress: merging two devices loses nothing, converges, and never trusts what the database holds ----
{
  const a = { done: ['views', 'transport'], xp: 90, best: { views: 40, transport: 12 }, name: 'Ann' }
  const b = { done: ['transport', 'backbeat'], xp: 120, best: { views: 55, backbeat: 30 }, name: 'Bob' }
  const m = merge(a, b)
  assert.deepEqual([...m.done].sort(), ['backbeat', 'transport', 'views'])
  assert.deepEqual([m.xp, m.best, m.name], [120, { views: 40, transport: 12, backbeat: 30 }, 'Ann'])
  assert.equal(merge({ ...a, name: '' }, b).name, 'Bob', 'an empty local name takes the account\'s')
  assert.deepEqual({ ...toAccount(merge(a, b)), name: '' }, { ...toAccount(merge(b, a)), name: '' }, 'the order of the devices changes the result')
  assert.deepEqual(toAccount(merge(m, b)), toAccount(m), 'merging again changes the result')
  assert.deepEqual(fromAccount(toAccount(m)), { ...m, done: [...m.done].sort() }, 'the stored form does not read back')
  assert.deepEqual(fromAccount({ done: 'views,<script>,views', xp: 'NaN', best: '{"views":-1,"x y":3,"ok":2,"__proto__":1}', name: 7, plan: 'lifetime' }), { done: ['views'], xp: 0, best: { ok: 2 }, name: '' })
  assert.deepEqual(fromAccount(null), { done: [], xp: 0, best: {}, name: '' })
  assert.deepEqual(fromAccount({ best: 'not json', xp: 1e9 }), { done: [], xp: 100000, best: {}, name: '' })
}


// ---- game: streak, daily beat, shared beat link ----
{
  let s = bump(NO_STREAK, '2026-11-19')
  assert.deepEqual(s, { day: '2026-11-19', n: 1, best: 1 })
  assert.equal(bump(s, '2026-11-19'), s, 'a second activity on one day counts twice')
  s = bump(bump(s, '2026-11-20'), '2026-11-21')
  assert.equal(s.n, 3, 'three days in a row')
  assert.ok(atRisk(s, '2026-11-22') && streakNow(s, '2026-11-22') === 3, 'the day after: the streak holds and is at risk')
  assert.equal(streakNow(s, '2026-11-23'), 0, 'a missed day shows 0')
  assert.deepEqual(bump(s, '2026-11-24'), { day: '2026-11-24', n: 1, best: 3 }, 'a missed day starts again, best stays')
  assert.equal(bump(s, '2026-11-01'), s, 'a clock set back changes the streak')
  assert.equal(bump({ day: '2026-12-31', n: 4, best: 4 }, '2027-01-01').n, 5, 'the streak breaks at the new year')

  assert.equal(dailyNumber('2026-11-19'), 1)
  assert.deepEqual(puzzle('2027-03-05'), puzzle('2027-03-05'), 'the same day gives another beat')
  const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 10, 19 + i)).toISOString().slice(0, 10))
  const beats = new Set(days.map(d => JSON.stringify(puzzleCells(puzzle(d)))))
  assert.ok(beats.size >= 50, `60 days give only ${beats.size} different beats`)
  for (const d of days) {
    const p = puzzle(d), cells = puzzleCells(p)
    assert.ok(p.kick.includes(0) && p.back.length && p.hat.length, `${d}: a beat with no kick on 1, no backbeat or no hats`)
    assert.ok(!p.hat.some(st => p.open.includes(st)), `${d}: open and closed hat on one step`)
    assert.ok(solved(grade(cells, p).map(r => r.mark).join('')), `${d}: the answer does not solve the beat`)
    assert.equal(grade([], p).map(r => r.mark).join(''), p.open.length ? 'xxxx' : 'xxxg', `${d}: empty pads`)
  }
  const p = { n: 1, tempo: 120, kick: [0, 4, 8, 12], back: [4, 12], backPitch: SNARE, hat: [2, 6, 10, 14], open: [] }
  const right = puzzleCells(p)
  const swapped: Cells = right.map(([pitch, st]) => [pitch === SNARE ? CLAP : pitch, st])
  const g = grade(swapped, p)
  assert.equal(g[1].mark, 'y', 'a clap on the snare steps is half right'); assert.ok(g[1].sound)
  assert.deepEqual(grade([...right, [OPEN_HAT, 14], [KICK, 3]], p).map(r => r.mark).join(''), 'ygg' + 'x', 'extra kick or an open hat that the beat has not')
  assert.deepEqual(grade([[KICK, 0], [KICK, 4]], p)[0], { mark: 'y', right: 2, total: 4, extra: 0, sound: false })
  const text = shareText({ title: 'Clipdrill daily beat', n: 7, rows: ['xyyg', 'gggg'], won: true, streak: '3-day streak', url: 'https://clipdrill.app/#/daily' })
  assert.equal(text, 'Clipdrill daily beat #7 · 2/6\n⬛🟨🟨🟩\n🟩🟩🟩🟩\n3-day streak\nhttps://clipdrill.app/#/daily')
  assert.ok(!/\b(36|38|39|42|46)\b/.test(text.split('\n').slice(1, 3).join()), 'the share text gives notes away')

  // A shared beat: what goes into the link comes back, and a bad link gives nothing.
  const set = rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]])()
  const code = await encodeBeat(reduce(set, { type: 'addDevice', t: 2, device: 'Reverb' }), 'metro')
  assert.ok(code && code.length < 4000, `a three-track set makes a link of ${code?.length} characters`)
  const back = await decodeBeat(code!)
  assert.equal(back?.crew, 'metro')
  assert.deepEqual(back?.state.tracks.map(tr => tr.clips[0]?.notes.length), set.tracks.map(tr => tr.clips[0]?.notes.length))
  assert.equal(back?.state.tracks[2].devices[0].type, 'Reverb'); assert.equal(back?.state.tempo, set.tempo); assert.equal(back?.state.playing, false)
  for (const bad of ['', 'not base64!', 'AAAA', code!.slice(0, 40), 'A'.repeat(MAX_LINK + 1)]) assert.equal(await decodeBeat(bad), null, `bad link "${bad.slice(0, 20)}" opens`)
  // A link that inflates to a huge text (a zip bomb) is refused before it is parsed.
  const bomb = new Uint8Array(await new Response(new Blob(['{"v":1,"s":"' + 'a'.repeat(3_000_000) + '"}']).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
  assert.equal(await decodeBeat(btoa(String.fromCharCode(...bomb)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')), null, 'a zip bomb opens')

  for (const lang of ['es', 'de'] as const) assert.deepEqual(CREW_IDS.map(id => CREW_TRAITS[id]).filter(x => !isCovered(lang, x)), [], `${lang}: crew traits without a translation`)
}


{
  const lesson = LESSONS[0]
  let book: { done: string[], grades?: Record<string, number> } = { done: [] }
  for (const i of lesson.steps.keys()) {
    const next = recordStep(book, lesson, i, SHOWN)
    assert.equal(next.gain, 0)
    book = next
  }
  assert.deepEqual(book.done, [])
  const base = { ...book, xp: 0, name: '', best: {} }
  assert.deepEqual(fromAccount(toAccount(base)).grades, book.grades)
  for (const i of lesson.steps.keys()) {
    const next = recordStep(book, lesson, i, i ? MASTERED : ASSISTED)
    assert.equal(next.gain, i === 3 ? 60 : i ? 10 : 5)
    book = next
  }
  assert.deepEqual(book.done, ['launch'])
  assert.equal(recordStep(book, lesson, 3, MASTERED).gain, 0)
  assert.equal(stepGrade(merge(base, { ...base, ...book }), lesson, 0), ASSISTED)
  assert.equal(stepGrade({ done: ['launch'] }, lesson, 0), MASTERED)
  assert.equal(stepGrade(recordStep(book, lesson, 1, SHOWN), lesson, 1), MASTERED)
}
{
  const draw = LESSONS.find(l => l.id === 'draw')!
  const beat = [0, 4, 8, 12].reduce((x, step) => reduce(x, { type: 'toggleNote', pitch: KICK, step }), draw.setup!())
  for (const step of [1, 10]) {
    const extra = reduce(beat, { type: 'toggleNote', pitch: KICK, step })
    const log = historyLog(extra, beat, 'undo', 'kbd').slice(beat.log.length)
    assert.equal(draw.steps[3].check(beat, log), step === 10)
    assert.equal(draw.steps[4].check(extra, historyLog(beat, extra, 'redo', 'kbd')), step === 10)
  }
}
for (const lesson of LESSONS) {
  const cue = previewCue(lesson.id)
  if (!cue) continue
  for (const lang of ['es', 'de'] as const) assert.ok(isCovered(lang, cue))
  const original = lesson.setup!()
  const before = preview(lesson, false), after = preview(lesson, true)
  assert.notDeepEqual(before.tracks, after.tracks, lesson.id)
  assert.deepEqual(original, lesson.setup!(), 'preview changed the lesson')
  assert.deepEqual(after.log, [])
}
// The final two solutions reconstruct the shared score from independent lesson starts.
{
  const excerpt = groove(), song = demoSong()
  assert.equal(song.tempo, 112)
  assert.equal(TOTAL, 64)
  assert.equal(song.tracks.length, 7)
  assert.ok(matchesShore(sanitize(song)!))
  assert.ok(matchesGroove(sanitize(excerpt)!))
  for (const [id, expected] of [['capstone', excerpt], ['finish', song]] as const) {
    const lesson = lessonById(id)!
    let s = lesson.setup!()
    assert.ok(!lesson.reference!.matches(s))
    for (const [i, moves] of ALL[id].entries()) {
      assert.ok((lesson.reference!.checkpoints?.[i] ?? lesson.reference!.matches)(s))
      for (const m of moves) s = reduce(s, typeof m === 'function' ? m(s) : m)
    }
    assert.deepEqual(s.arr, expected.arr)
    assert.deepEqual(s.tracks, expected.tracks)
    assert.deepEqual(s.auto, expected.auto)
    assert.ok(lesson.reference!.matches(s))
    assert.ok(!lesson.reference!.matches(reduce(s, { type: 'mute', t: 1 })))
  }
  const last = lessonById('finish')!.steps.at(-1)!
  assert.ok(!last.check(song, []))
  for (const edit of [
    { type: 'tempo', bpm: 124 }, { type: 'mute', t: 0 }, { type: 'solo', t: 1 },
    { type: 'arrMove', t: 0, i: 0, start: 0 }, { type: 'autoPoint', t: 2, id: 'volume', step: 0, v: 0.1 },
    { type: 'stopAll' },
  ] as const) assert.ok(!last.check(reduce(song, edit), ['mark:exported']), edit.type)
}

// Keep the full demo playable and editable after changes to the score.
{
  const song = demoSong()
  assert.equal(song.arr.length, song.tracks.length)
  song.arr.forEach((lane, i) => {
    const pitches = new Set(pitchRows(song.tracks[i].kind).map(row => row.pitch))
    for (const { start, len, clip } of lane) {
      assert.ok(start + len <= TOTAL * 16)
      for (const note of clip.notes) {
        assert.ok(pitches.has(note.pitch), clip.name)
        assert.ok(note.step + note.len <= clip.bars * 16, clip.name)
      }
    }
    for (const line of Object.values(song.auto[i])) {
      assert.ok(line.every(point => point.v >= 0 && point.v <= 1), song.tracks[i].name)
    }
  })
}
console.log(`ok: ${LESSONS.length} lessons, ${LESSONS.reduce((n, l) => n + l.steps.length, 0)} steps`)
