// The music of the course as numbers: every lesson's set, every "hear the target" and every A/B state is rendered
// offline and measured, and so is the reference song at #/demo. Needs a freshly started dev server (PORT, default 5199).
// Usage: PORT=5199 node music.mjs [lesson id ...]. Exits with 1 when a check fails.
// It cannot hear. It checks: not silent; the peak in front of the Main limiter stays MARGIN dB under the limiter's
// threshold; every pitched note is in C natural minor (or is a listed exception); no two states of a quiz are the
// same; no backing track peaks above the part the learner works on. Whether any of it sounds good, only a person can say.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell', args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); process.exitCode = 1 })
p.on('console', m => { if (m.type() === 'warning' && /library instrument|built-in sound/.test(m.text())) { console.log('FAIL a library instrument did not load:', m.text().slice(0, 200)); process.exitCode = 1 } })
const base = `http://localhost:${process.env.PORT ?? 5199}/`
p.on('crash', () => { console.log('FAIL the page crashed'); process.exit(1) })
/** A fresh page with the instruments loaded and the measuring functions in `window.music`. Every render keeps a
 *  SoundFont synth alive until the page goes, so the script starts again from a fresh page every few lessons. */
async function fresh() {
// The Studio loads the sampled instruments and the synth; an offline render uses them only once they are there.
await p.goto(base + '#/learn'); await p.evaluate(() => localStorage.clear()); await p.goto(base + '#/studio'); await p.reload()
await p.waitForSelector('.daw'); await p.waitForTimeout(3000)

await p.evaluate(async () => {
  // The render ends in the Main limiter. To read the level in front of it, the offline context gets two more
  // channels and the signal that goes into the limiter is also sent to them: channels 0 and 1 are the export,
  // channels 2 and 3 are the mix before the limiter. Nothing in the application is changed.
  const Orig = window.OfflineAudioContext
  window.OfflineAudioContext = class extends Orig { constructor(_, len, rate) { super(4, len, rate) } }
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof DynamicsCompressorNode && dest.ratio.value === 20 && dest.threshold.value === -4 && this.context instanceof Orig) {
      const c = this.context, split = c.createChannelSplitter(2), merge = c.createChannelMerger(4)
      connect.call(this, split); connect.call(split, merge, 0, 2); connect.call(split, merge, 1, 3); connect.call(merge, c.destination)
    }
    return connect.call(this, dest, ...rest)
  }
  const { initialState, reduce, pack, isKit } = await import('/src/daw/model.ts'), { render } = await import('/src/daw/audio.ts')
  const { LESSONS } = await import('/src/lessons.ts'), { SOLUTIONS } = await import('/src/lessons/solutions.ts'), demo = await import('/src/pages/demo-song.ts')
  const dB = v => +(20 * Math.log10(Math.max(v, 1e-6))).toFixed(1)
  /** Peak and rms in dBFS of the mix before the limiter, over the whole render and per block of `block` bars. */
  const level = (buf, tempo, block = 0, from = 0) => {
    const a = buf.getChannelData(2).subarray(from), b = buf.getChannelData(3).subarray(from)
    const part = (from, to) => { let m = 0, q = 0; for (let i = from; i < to; i++) { m = Math.max(m, Math.abs(a[i]), Math.abs(b[i])); q += a[i] * a[i] + b[i] * b[i] } return { peak: dB(m), rms: dB(Math.sqrt(q / Math.max(1, to - from) / 2)) } }
    const per = Math.round((block * 4 * 60 * buf.sampleRate) / tempo)
    return { ...part(0, a.length), blocks: block ? Array.from({ length: Math.round(a.length / per) }, (_, i) => part(i * per, Math.min(a.length, (i + 1) * per))) : [] }
  }
  const songEnd = s => Math.max(0, ...s.arr.flat().map(c => c.start + c.len))
  /** What a learner hears from this state: the Arrangement when it holds the song, or else the launched clips, or else the first clip of every track. */
  const heard = s => {
    const session = s.playingSlot.some(x => x !== null) || s.over.some(Boolean)
    if (songEnd(s) && !session) return { song: true, s: { ...s, over: s.over.map(() => false) }, bars: Math.min(64, Math.ceil(songEnd(s) / 16)) }
    // The scene: the row most launched clips are in, or else the row with the most clips. Each track plays its launched
    // clip, or else its clip in that row.
    const count = list => Array.from({ length: 8 }, (_, r) => list.filter(x => x === r).length)
    const rows = s.playingSlot.some(x => x !== null) ? count(s.playingSlot) : count(s.tracks.flatMap(tr => tr.clips.flatMap((c, r) => (c?.notes.length ? [r] : []))))
    const row = rows.indexOf(Math.max(...rows))
    const playingSlot = s.tracks.map((tr, i) => s.playingSlot[i] ?? (tr.clips[row]?.notes.length ? row : null))
    const clips = s.tracks.map((tr, i) => (playingSlot[i] === null ? null : tr.clips[playingSlot[i]]))
    return { s: { ...s, playingSlot, over: s.over.map(() => true), tracks: s.tracks.map(tr => ({ ...tr, solo: false })) }, bars: Math.max(1, ...clips.map(c => (c?.notes.length ? c.bars : 0))) }
  }
  const notes = s => s.tracks.flatMap((tr, t) => [...tr.clips, ...s.arr[t].map(a => a.clip)].flatMap(c => (c ? c.notes.map(x => ({ ...x, kind: tr.kind })) : [])))
  const MINOR = [0, 2, 3, 5, 7, 8, 10]
  window.music = {
    demo: () => ({ state: demo.demoSong(), sections: demo.SECTIONS }),
    lessons: LESSONS.map(l => ({ id: l.id, steps: l.steps.map(st => ({ target: !!st.target, quiz: st.quiz?.length ?? 0 })) })),
    /** One state of a lesson: 'setup', 'solved' (the setup after the known solution), or a target or quiz state of a step. */
    state(id, which, step, k) {
      const l = LESSONS.find(x => x.id === id)
      if (which === 'target') return l.steps[step].target()
      if (which === 'quiz') return l.steps[step].quiz[k]()
      let s = l.setup?.() ?? initialState()
      if (which === 'solved') for (const moves of SOLUTIONS[id]) for (const m of moves) s = reduce(s, typeof m === 'function' ? m(s) : m)
      return s
    },
    async measure(state, { stems = false, block = 0 } = {}) {
      const { s, bars, song } = heard(state), all = notes(s)
      // A loop is rendered twice and measured on its second pass: that is how it sounds once echoes and tails have
      // come around. A song is rendered once. In both, the render's first moments are not measured: a fader takes
      // about 50 ms to come down from 0 dB at the start of an export (audio.ts sets it with a time constant).
      const length = song ? bars : bars * 2, skip = song ? 4410 : Math.round((bars * 4 * 60 * 44100) / s.tempo)
      const sound = async x => level(await render(x, length), s.tempo, block, skip)
      const out = { tempo: s.tempo, tracks: s.tracks.length, bars, notes: all.length, size: pack(state).length, outside: [...new Set(all.filter(x => !isKit(x.kind) && !MINOR.includes(x.pitch % 12)).map(x => x.pitch))] }
      if (!all.length) return out
      const mix = await sound(s)
      Object.assign(out, { peak: mix.peak, rms: mix.rms, blocks: mix.blocks })
      // Each track alone, with every other track muted: its own peak and rms in the mix.
      if (stems) { out.stems = []; for (let t = 0; t < s.tracks.length; t++) { const one = await sound({ ...s, tracks: s.tracks.map((tr, i) => ({ ...tr, mute: tr.mute || i !== t })) }); out.stems.push({ name: s.tracks[t].name, peak: one.peak, rms: one.rms }) } }
      return out
    },
  }
})
}
await fresh()

const THRESHOLD = -4 // the Main limiter (src/daw/audio.ts)
const MARGIN = 3 // dB the peak must stay under the threshold
// Sets that are too loud on purpose: turning them down is the task. Their solved state must pass.
const LOUD = { volume: 'bass and keys start at 0 dB', 'ear-mix': 'the bass starts at +6 dB' }
// Solved sets that are louder because the task makes them so.
const LOUD_SOLVED = { 'fx-order': 'the Saturator drives the drums 12 dB or more', filter: 'the resonance the learner turns up adds a peak to the bass', 'add-track': 'the track the learner adds comes in at 0 dB' }
// Notes outside C natural minor that a lesson needs: by lesson, the states they may be in.
const OUTSIDE = { 'th-major-minor': 'the major chord of the question and of the task', 'th-scales': 'the major scale of the question', transpose: 'the learner moves the bass up a fifth' }
// The track the learner works on, where the set's selection does not say it.
const WORK = { chords: 2, capstone: 2, 'th-scales': 2, 'add-track': 3 }
// Lessons about the program, not about a part: their sets hold no notes.
const EMPTY = ['first-clip', 'views']
let failed = 0
const fail = (id, what) => { failed++; console.log(`FAIL ${id}: ${what}`) }
const f = v => (v === undefined ? '   -  ' : String(v.toFixed(1)).padStart(6))
const only = process.argv.slice(2)
const { lessons } = await p.evaluate(() => ({ lessons: window.music.lessons }))
let largest = { size: 0 }

console.log(`limit: peak <= ${THRESHOLD - MARGIN} dBFS in front of the Main limiter (threshold ${THRESHOLD} dB, margin ${MARGIN} dB). Levels in dBFS: peak / rms.`)
let count = 0
for (const l of lessons) {
  if (only.length && !only.includes(l.id)) continue
  if (count++ % 3 === 2) await fresh()
  const run = (which, opts = {}, step, k) => p.evaluate(([id, which, step, k, opts]) => window.music.measure(window.music.state(id, which, step, k), opts), [l.id, which, step, k, opts])
  const check = (name, m, { loud = false, scale = true } = {}) => {
    if (m.size > largest.size) largest = { size: m.size, id: l.id, name }
    if (m.size > 200000) fail(l.id, `${name}: the set is ${m.size} characters, over the class limit`)
    if (m.peak === undefined) return
    if (m.rms < -60) fail(l.id, `${name} is silent (rms ${m.rms})`)
    if (!loud && m.peak > THRESHOLD - MARGIN) fail(l.id, `${name} peaks at ${m.peak} dBFS`)
    if (scale && m.outside.length && !OUTSIDE[l.id]) fail(l.id, `${name} has notes outside C minor: ${m.outside}`)
  }
  const setup = await run('setup'), solved = await run('solved', { stems: true })
  check('setup', setup, { loud: !!LOUD[l.id] }); check('solved', solved, { loud: !!LOUD_SOLVED[l.id], scale: false })
  if (solved.peak === undefined && !EMPTY.includes(l.id)) fail(l.id, 'the solved set has no notes')
  // Backing: the tracks after the three course tracks. None may peak above the track the learner works on, or, in a
  // lesson without one, above the loudest course track.
  const sel = await p.evaluate(id => window.music.state(id, 'setup').sel?.t ?? null, l.id), work = WORK[l.id] ?? sel
  const stems = solved.stems ?? [], ref = work !== null && stems[work] ? stems[work].peak : Math.max(...stems.slice(0, 3).map(s => s.peak))
  const over = stems.filter((s, i) => i !== work && i >= 3 && s.peak > ref)
  if (over.length) fail(l.id, `louder than the part the learner works on (${stems[work]?.name ?? 'the course tracks'}, peak ${ref}): ${over.map(s => `${s.name} ${s.peak}`).join(', ')}`)
  console.log(`${l.id.padEnd(15)} ${String(setup.tempo).padStart(3)} BPM ${setup.tracks} tracks  setup ${f(setup.peak)} /${f(setup.rms)}${LOUD[l.id] ? '*' : ' '} solved ${f(solved.peak)} /${f(solved.rms)}${LOUD_SOLVED[l.id] ? '*' : ' '} ${solved.bars} bars  stems ${stems.map(s => `${s.name.slice(2, 6)} ${s.peak}`).join(' ')}`)
  for (const [i, st] of l.steps.entries()) {
    if (st.target) { const m = await run('target', {}, i); check(`target of step ${i + 1}`, m); console.log(`  step ${i + 1} target        ${f(m.peak)} /${f(m.rms)}`) }
    const states = []
    for (let k = 0; k < st.quiz; k++) {
      const m = await run('quiz', {}, i, k)
      check(`quiz ${'ABC'[k]} of step ${i + 1}`, m)
      const json = await p.evaluate(([id, i, k]) => JSON.stringify(window.music.state(id, 'quiz', i, k)), [l.id, i, k])
      if (states.includes(json)) fail(l.id, `step ${i + 1}: quiz state ${'ABC'[k]} is the same as another one`)
      states.push(json)
      console.log(`  step ${i + 1} quiz ${'ABC'[k]}        ${f(m.peak)} /${f(m.rms)}  ${m.tempo} BPM`)
    }
  }
}
// ---- the reference song ----
if (!only.length || only.includes('demo')) {
  await fresh()
  const { m, sections } = await p.evaluate(async () => { const d = window.music.demo(); return { m: await window.music.measure(d.state, { block: 8, stems: true }), sections: d.sections } })
  console.log(`\ndemo song: ${m.tempo} BPM, ${m.tracks} tracks, ${m.bars} bars, ${m.size} characters. Whole song ${f(m.peak)} /${f(m.rms)}`)
  m.blocks.forEach((b, i) => console.log(`  bars ${String(i * 8 + 1).padStart(2)}-${String(i * 8 + 8).padEnd(2)} ${(sections[i]?.name ?? '').padEnd(7)} ${f(b.peak)} /${f(b.rms)}  ${'#'.repeat(Math.max(0, Math.round(b.rms + 45)))}`))
  console.log(`  tracks alone: ${m.stems.map(s => `${s.name.slice(2)} ${s.peak}/${s.rms}`).join(', ')}`)
  if (m.bars !== 64) { failed++; console.log(`FAIL demo: the song is ${m.bars} bars long`) }
  if (m.peak > THRESHOLD - MARGIN) { failed++; console.log(`FAIL demo: peaks at ${m.peak} dBFS`) }
  if (m.outside.length) { failed++; console.log(`FAIL demo: notes outside C minor: ${m.outside}`) }
  if (m.blocks.some(b => b.rms < -60)) { failed++; console.log('FAIL demo: a section is silent') }
  // The shape: the sections without a kick are quieter than the full ones next to them, and the Drop is not below the Groove.
  const r = m.blocks.map(b => b.rms)
  if (!(r[0] < r[1] && r[1] < r[2] && r[4] < r[3] && r[4] < r[6] && r[6] >= r[2] - 1 && r[7] < r[6])) { failed++; console.log('FAIL demo: the levels of the sections do not follow the plan') }
}
for (const id of Object.keys(LOUD)) console.log(`* ${id}, setup: ${LOUD[id]}`)
for (const id of Object.keys(LOUD_SOLVED)) console.log(`* ${id}, solved: ${LOUD_SOLVED[id]}`)
for (const id of Object.keys(OUTSIDE)) console.log(`outside C minor on purpose, ${id}: ${OUTSIDE[id]}`)
if (largest.size) console.log(`largest set: ${largest.size} characters (${largest.id}, ${largest.name}); the class limit is 200000`)

await browser.close()
console.log(failed ? `${failed} check(s) failed` : 'all checks passed')
process.exit(failed || process.exitCode ? 1 : 0)
