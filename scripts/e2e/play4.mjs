// Real-UI playthrough of the lessons that teach undo, copy and paste, typed values, the Arrangement Loop and the
// device order. Each lesson is played to the end in English, Spanish and German (a text that is the same as the
// English one is a missing translation), then "Show me the solution" runs on the undo steps and on the quiz.
// Needs the dev server. Run: PORT=5203 node play4.mjs ../../e2e-shots
import { chromium } from 'playwright-core'
const OUT = process.argv[2] ?? '.'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
p.setDefaultTimeout(15000); p.on('pageerror', e => { errors.push(String(e)); console.log('PAGEERROR', String(e).slice(0, 300)) })
const base = `http://localhost:${process.env.PORT ?? 5199}/`
await p.goto(base)
const profile = (lang, voice = false) => p.evaluate(v => localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: 'lifetime', name: '', ...v })), { lang, voice })
const W = (ms = 120) => p.waitForTimeout(ms)
const key = async k => { await p.keyboard.press(k); await W() }
const click = async (sel, opt) => { await p.click(sel, opt); await W() }
const T = id => `[data-t="${id}"]`
const cell = (row, step) => `button[aria-label^="${row} step ${step}"]`
const add = async (row, step) => { await p.dblclick(cell(row, step)); await W() }
const knob = label => p.locator(`[role=slider][aria-label="${label}"]`)
const fx = async name => { await p.dblclick(T(`browser-${name}`)); await W() }
/** Click a knob, type a value, press Enter. */
const type = async (label, text) => { await knob(label).click(); await p.keyboard.type(text); await key('Enter') }
/** Drag an element sideways by a number of Arrangement bars. The width of a bar is read from the ruler. */
const dragBars = async (id, bars) => {
  const b = await p.locator(T(id)).boundingBox(), barW = (await p.locator(T('arr-bar-1')).boundingBox()).width
  const x = b.x + b.width / 2, y = b.y + b.height / 2
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + bars * barW / 2, y, { steps: 4 }); await p.mouse.move(x + bars * barW, y, { steps: 4 }); await p.mouse.up(); await W()
}
const done = () => p.locator('.tape-steps li.done').count()

// Each lesson as a list of parts, one per step, so a run can stop before a given step.
const L = {
  draw: [
    async () => { await key('b') },
    async () => { for (const s of [1, 5, 9, 13]) await click(cell('Kick', s)) },
    async () => { for (const s of [5, 13]) await click(cell('Clap', s)) },
    async () => { await click(cell('Kick', 11)); await key('Meta+z') },
    async () => { await key('Meta+Shift+z') },
    async () => { await click('button[aria-label="Launch Beat"]') },
  ],
  duplicate: [
    async () => { await click(T('slot-0-0')); await key('Meta+d') },
    async () => { await add('Open Hat', 15) },
    async () => { await click(T('launch-0-0')); await click(T('launch-0-1')) },
    async () => { await click(T('slot-0-1')); await key('Meta+c'); await click(T('slot-0-2')); await key('Meta+v') },
    async () => { await click(T('slot-0-0')); await key('Delete') },
  ],
  chords: [
    async () => { await p.dblclick(T('slot-2-0')); await W() },
    async () => { for (const n of ['C3', 'D#3', 'G3']) await add(n, 1) },
    async () => { for (const n of ['F3', 'G#3', 'C4']) await add(n, 9) },
    async () => {
      await click(cell('C3', 1)); await click(cell('D#3', 1), { modifiers: ['Shift'] }); await click(cell('G3', 1), { modifiers: ['Shift'] }); await key('Meta+c')
      await click(T('cell-67-4')); await key('Meta+v')
    },
  ],
  reverb: [
    async () => { await fx('Reverb') },
    async () => { await knob('Decay').focus(); for (let i = 0; i < 3; i++) await key('Shift+ArrowUp') },
    async () => { await knob('Dry/Wet').focus(); for (let i = 0; i < 3; i++) await key('Shift+ArrowUp'); await click('button[aria-label="Launch Chords"]') },
    async () => { await type('Decay', '1.5') },
    async () => { await knob('Dry/Wet').click(); await key('Delete') },
  ],
  'arr-loop': [
    async () => { await click(T('loop')) },
    async () => { await click(T('arr-bar-1')) },
    async () => { await dragBars('arr-loop', 4) },
    async () => { await dragBars('arr-loop-end', -2) },
    async () => { await click(T('arr-clip-0-3')); await key('Meta+l') },
    async () => { await click(T('loop')) },
  ],
  'fx-order': [
    async () => { await fx('Saturator') },
    async () => { await click(T('scene-0')); await type('Drive', '14') },
    async () => { await fx('Reverb') },
    async () => {
      // A real drag of the Reverb's title bar into the left half of the Saturator.
      const to = p.locator(T('device-0-0'))
      await p.locator(T('device-head-0-1')).dragTo(to, { targetPosition: await to.evaluate(el => ({ x: el.clientWidth / 4, y: el.clientHeight / 2 })) }); await W()
    },
    async () => { await click('.quiz-opt >> nth=0 >> button.listen'); await W(400); await click('.quiz-opt >> nth=0 >> button.listen'); await click('.quiz-opt >> nth=1 >> button.answer') },
    async () => { await click(T('device-head-0-0')); await key('Delete') },
  ],
}
let failed = 0
const fail = msg => { failed++; console.log('FAIL ' + msg) }
const open = async id => { await p.goto(base + '#/lesson/' + id); await p.reload(); await W(400) }

// ---- 1. every lesson to the end, in three languages ----
const texts = {}
for (const lang of ['en', 'es', 'de']) {
  await profile(lang)
  for (const [id, parts] of Object.entries(L)) for (let attempt = 1; attempt <= 2; attempt++) {
    await open(id)
    const seen = [await p.locator('.tape-title').innerText(), await p.locator('.tape-intro').innerText(), ...(await p.locator('.tape-steps .tape-text').allInnerTexts())]
    try {
      for (const [i, part] of parts.entries()) {
        if (await done() !== i) throw new Error(`step ${i + 1} was not reached`)
        // What the page shows for this step: the reason, and the hint behind its button.
        seen.push(...(await p.locator('.task-why').allInnerTexts()))
        await part(); await W(250)
      }
    } catch (e) {
      // The headless page is slow under load and a click can time out. One more try; a second miss is a failure.
      console.log(`${lang} ${id}: attempt ${attempt} threw ${String(e).split('\n')[0]}`)
      if (attempt === 2) { fail(`${lang} ${id}: THREW twice`); await p.screenshot({ path: `${OUT}/threw-${id}-${lang}.png` }) }
      continue
    }
    const ok = await p.isVisible('.complete')
    if (!ok) { fail(`${lang} ${id}: STUCK -> ${await p.locator('.tape-steps li.now .tape-text').innerText().catch(() => '?')}`); await p.screenshot({ path: `${OUT}/stuck-${id}-${lang}.png` }); break }
    seen.push(...(await p.locator('.in-live li').allInnerTexts()))
    texts[`${lang}:${id}`] = seen
    if (lang === 'en') await p.screenshot({ path: `${OUT}/${id}.png` })
    console.log(`${lang} ${id}: OK (${seen.length} lines)`)
    break
  }
}
// A line that reads the same in English is a missing translation. SAME: titles the language packs keep in English on purpose.
const SAME = ['Four on the floor']
for (const lang of ['es', 'de']) for (const id of Object.keys(L)) {
  const en = texts[`en:${id}`] ?? [], tr = texts[`${lang}:${id}`] ?? []
  if (en.length !== tr.length) { fail(`${lang} ${id}: ${tr.length} lines, English has ${en.length}`); continue }
  const same = tr.filter((x, i) => x === en[i] && !SAME.includes(x))
  if (same.length) fail(`${lang} ${id}: not translated: ${JSON.stringify(same)}`)
}
// Hints: every step's hint, read from the page with the hint open, differs from the English one.
const hints = {}
for (const lang of ['en', 'es', 'de']) {
  await profile(lang)
  for (const [id, parts] of Object.entries(L)) for (let attempt = 1; attempt <= 2; attempt++) {
    await open(id)
    const list = []
    try {
      for (const part of parts) { await click('.link-btn >> nth=0'); list.push(await p.locator('.task-hint').innerText()); await part(); await W(250) }
    } catch (e) {
      console.log(`${lang} ${id} hints: attempt ${attempt} threw ${String(e).split('\n')[0]}`)
      if (attempt === 2) fail(`${lang} ${id}: hints THREW twice`)
      continue
    }
    hints[`${lang}:${id}`] = list
    const same = lang === 'en' ? [] : list.filter((x, i) => x === (hints[`en:${id}`] ?? [])[i])
    if (same.length || list.length !== parts.length) fail(`${lang} ${id}: hint not translated: ${JSON.stringify(same)}`)
    break
  }
  console.log(`${lang}: hints read`)
}

// ---- 2. "Show me the solution" on the undo step, the redo step and the quiz ----
await profile('en')
const solve = async (id, at) => {
  await open(id)
  for (const part of L[id].slice(0, at)) { await part(); await W(250) }
  await click('.link-btn >> nth=0'); await click('.link-btn:has-text("Show me the solution")')
  await W(450 * 4 + 400)
  return done()
}
if (await solve('draw', 3) !== 4) fail('draw: the solution of the undo step did not pass the step')
else {
  console.log('draw: solution of the undo step OK')
  // The redo step from here, by its own solution: the kick on step 11 is back at the end.
  await click('.link-btn >> nth=0'); await click('.link-btn:has-text("Show me the solution")'); await W(450 * 3 + 400)
  const kick = (await p.locator(cell('Kick', 11)).getAttribute('aria-label')) ?? ''
  if (await done() !== 5 || !kick.includes('note')) fail(`draw: the solution of the redo step did not pass (${await done()} done, "${kick}")`)
  else console.log('draw: solution of the redo step OK')
  // The history still works after a replay: a real Cmd+Z takes the kick away again.
  await click(cell('Clap', 1)); await key('Meta+z'); await key('Meta+z')
  console.log(`  after two real undos, Kick step 11: "${await p.locator(cell('Kick', 11)).getAttribute('aria-label')}"`)
}
if (await solve('fx-order', 4) !== 5) fail('fx-order: the solution of the quiz did not pass the step'); else console.log('fx-order: solution of the quiz OK')

// ---- 3. a line without a voice-over file: the page shows it without the replay button and without an error ----
await profile('en', true)
await open('arr-loop'); await W(1500)
const say = { 'arr-loop': await p.locator('.tape-intro .say').count() }
await open('chords'); await W(1500); say.chords = await p.locator('.tape-intro .say').count()
console.log(`voice-over: replay buttons on the intro: ${JSON.stringify(say)} (a new lesson has no file, an old one has)`)
if (say['arr-loop'] !== 0 || say.chords !== 1) fail('voice-over: expected no replay button on arr-loop and one on chords')

// ---- 4. the two options of the quiz differ in sound: level between the drum hits, from an offline render ----
const level = await p.evaluate(async () => {
  const { LESSONS } = await import('/src/lessons.ts'), { render } = await import('/src/daw/audio.ts')
  const out = []
  for (const make of LESSONS.find(l => l.id === 'fx-order').steps.find(s => s.quiz).quiz) {
    const s = make(), buf = await render({ ...s, playingSlot: s.tracks.map(tr => (tr.clips[0] ? 0 : null)) }, 2)
    const d = buf.getChannelData(0), step = (60 / s.tempo / 4) * buf.sampleRate
    const rms = (from, to) => { let sum = 0; for (let i = Math.floor(from); i < to; i++) sum += d[i] * d[i]; return Math.sqrt(sum / (to - from)) }
    // Bar 2. Odd steps hold no drum hit: what sounds there is the tail.
    let gaps = 0; for (let k = 17; k < 32; k += 2) gaps += rms((k + 0.5) * step, (k + 1) * step) / 8
    out.push({ order: s.tracks[0].devices.map(x => x.type).join(' > '), all: +rms(16 * step, 32 * step).toFixed(4), gaps: +gaps.toFixed(4) })
  }
  return out
}).catch(e => String(e))
console.log('quiz A and B, RMS of bar 2 and RMS between the hits:', JSON.stringify(level))

if (errors.length) fail(`${errors.length} page errors`)
await browser.close()
process.exit(failed ? 1 : 0)
