// Game features in a real browser: buddy picker, daily beat, streak, share links, the shared-beat page, the phone layout.
// Needs the dev server: PORT=5199 (default). Run: node scripts/e2e/game.mjs [screenshot folder]
import { chromium } from 'playwright-core'
const BASE = `http://localhost:${process.env.PORT ?? 5199}/`
const OUT = process.argv[2]
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
let failed = 0
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) failed++ }
const shot = async (p, name) => { if (OUT) await p.screenshot({ path: `${OUT}/${name}.png` }) }

async function page(viewport = { width: 1280, height: 800 }, mobile = false) {
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, permissions: ['clipboard-read', 'clipboard-write'] })
  const p = await ctx.newPage()
  p.on('pageerror', e => { console.log('page error:', e.message); failed++ })
  return p
}
const today = p => p.evaluate(async () => { const g = await import('/src/game.ts'); const pz = g.puzzle(g.dayKey()); return { cells: g.puzzleCells(pz), n: pz.n } })
const ROW = { 36: 'Kick', 38: 'Snare', 39: 'Clap', 42: 'Closed Hat', 46: 'Open Hat' }
const pad = (p, pitch, step) => p.click(`button[aria-label="${ROW[pitch]} step ${step + 1}"]`)

// ---- desktop: buddy, daily beat, streak, share ----
{
  const p = await page()
  await p.goto(BASE + '#/learn')
  await p.click('.crew-pick:has-text("Sine")')
  ok(await p.getAttribute('.crew-pick:has-text("Sine")', 'aria-pressed') === 'true', 'buddy picker: Sine is pressed')
  ok((await p.textContent('.crew-trait')).includes('sharp edge'), 'buddy picker: the trait shows')
  await shot(p, 'game-learn')

  await p.goto(BASE + '#/daily')
  const { cells, n } = await today(p)
  ok((await p.textContent('.daily-head .tag')).includes(`#${n}`), `daily: number #${n}`)
  ok(await p.isDisabled('.daily-check'), 'daily: Check is off with empty pads')
  await pad(p, 36, 0)
  await p.click('.daily-check')
  ok(await p.locator('.daily-grid li').count() === 1, 'daily: one row after one check')
  ok((await p.locator('.daily-parts li').first().textContent()).includes('right'), 'daily: per-part feedback')
  ok(await p.locator('.task-crew, .daily-host .crew').count() > 0, 'daily: the buddy is there')
  const xp0 = await p.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:v1')).xp)
  for (const [pitch, step] of cells) if (!(pitch === 36 && step === 0)) await pad(p, pitch, step)
  await p.click('.daily-check')
  await p.waitForSelector('.daily-done')
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:v1')))
  ok(saved.daily.rows.at(-1) === 'gggg' && saved.daily.over, 'daily: solved on the second check')
  ok(saved.xp === xp0 + 20, `daily: +20 XP (${saved.xp - xp0})`)
  ok(saved.streak.n === 1, 'streak: 1 after the daily beat')
  ok((await p.textContent('.streak-chip')).includes('1'), 'streak: chip in the nav')
  await p.click('.daily-done .btn-signal')
  const text = await p.evaluate(() => navigator.clipboard.readText())
  ok(text.startsWith(`Clipdrill daily beat #${n} · 2/6`) && text.includes('🟩🟩🟩🟩') && text.endsWith('/#/daily'), 'daily: share text copied')
  await p.reload()
  ok(await p.locator('.daily-grid li').count() === 2 && await p.locator('.daily-check').count() === 0, 'daily: a reload keeps the result; no more checks today')
  await shot(p, 'game-daily')

  // Lesson: the buddy sits on the task card; a finished step keeps the streak at 1 on the same day.
  await p.goto(BASE + '#/lesson/' + (await p.evaluate(async () => (await import('/src/lessons.ts')).LESSONS[0].id)))
  ok(await p.locator('.task-crew svg').count() === 1, 'lesson: buddy on the task card')
  await p.click('button[aria-label="Launch Beat"]')
  await p.waitForSelector('.tape-steps li.done')
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:v1')).streak.n) === 1, 'streak: a step on the same day does not count twice')
  await shot(p, 'game-lesson')

  // Studio: an empty set refuses to share, a set with a clip shares a link that plays.
  await p.goto(BASE + '#/studio')
  await p.click('text=Share as a link')
  ok((await p.textContent('[data-t="toast"]')).includes('Make a clip first'), 'studio: empty set is not shared')
  const code = await p.evaluate(async () => {
    const [g, k] = await Promise.all([import('/src/game.ts'), import('/src/lessons/kit.ts')])
    return g.encodeBeat(k.rig([[0, 0, k.BEAT], [1, 0, k.BASS], [2, 0, k.KEYS]])(), 'hat')
  })
  await p.goto(BASE + '#/beat/' + code)
  await p.waitForSelector('.beat-play')
  ok((await p.textContent('.beat-meta')).includes('3 tracks'), 'beat page: three tracks')
  await p.click('.beat-play')
  ok(await p.getAttribute('.beat-play', 'aria-pressed') === 'true', 'beat page: plays')
  await p.waitForTimeout(600)
  ok(await p.locator('.beat-bar i.on').count() === 1, 'beat page: the bar lights move')
  await p.click('.beat-play')
  await p.click('.beat-remix')
  await p.waitForSelector('.studio')
  ok(await p.locator('[data-t="ask"]').count() === 0, 'studio was empty: no question before replacing')
  ok(await p.inputValue('.studio-name input') === 'Shared beat', 'beat opens in the Studio')
  await p.waitForTimeout(500)
  await p.click('text=Share as a link')
  await p.waitForFunction(async () => (await navigator.clipboard.readText()).includes('/#/beat/'), null, { timeout: 5000 }).catch(() => {})
  const link = await p.evaluate(() => navigator.clipboard.readText())
  ok(/\/#\/beat\/[A-Za-z0-9_-]+$/.test(link), 'studio: share copies a beat link')

  await p.goto(BASE + '#/beat/brokenlink')
  await p.waitForSelector('.beat-card h1')
  ok((await p.textContent('.beat-card h1')).includes('broken'), 'beat page: a broken link says so')
  await p.context().close()

  // Stuck: one check, then "Show the solution" ends the day and the pads show the beat.
  {
    const s = await page()
    await s.goto(BASE + '#/daily')
    const { cells } = await today(s)
    ok(await s.locator('.daily-reveal').count() === 0, 'reveal: hidden before the first check')
    await pad(s, 39, 15)
    await s.click('.daily-check')
    const xp0 = await s.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:v1')).xp)
    await s.click('.daily-reveal')
    await s.click('[data-t="ask-yes"]')
    await s.waitForSelector('.daily-done')
    const on = await s.$$eval('.daily-machine .mpad.on', b => b.length)
    ok(on === cells.length, `reveal: the pads show the solution (${on} of ${cells.length})`)
    ok(await s.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:v1')).xp) === xp0, 'reveal: no XP')
    ok(await s.locator('.daily-check').count() === 0, 'reveal: no more checks today')
    await shot(s, 'game-daily-reveal')
    await s.context().close()
  }

  // ---- phone: daily and beat page work with touch, no sideways scroll ----
  const m = await page({ width: 390, height: 844 }, true)
  await m.goto(BASE + '#/daily')
  await m.waitForSelector('.daily-machine')
  const size = await m.$eval('.daily-machine .mpad', b => b.getBoundingClientRect().width)
  ok(size >= 30, `phone: daily pads are ${Math.round(size)} px wide`)
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: daily has no sideways scroll')
  await m.tap('button[aria-label="Kick step 1"]')
  ok(await m.getAttribute('button[aria-label="Kick step 1"]', 'aria-pressed') === 'true', 'phone: a tap sets a pad')
  await shot(m, 'game-daily-phone')
  await m.goto(BASE + '#/beat/' + code)
  await m.waitForSelector('.beat-play')
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone: beat page has no sideways scroll')
  ok(await m.isVisible('.beat-play') && !(await m.isVisible('.beat-remix')), 'phone: Play shows, "Open it in the Studio" does not')
  await shot(m, 'game-beat-phone')
  await m.goto(BASE + '#/lesson/' + (await m.evaluate(async () => (await import('/src/lessons.ts')).LESSONS[0].id)))
  ok(await m.isVisible('.small-screen'), 'phone: a lesson says it needs a laptop')
  await m.context().close()
}

await browser.close()
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
