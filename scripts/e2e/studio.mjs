// The Studio for a learner without a class or an account. Needs the dev server on port 5199.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.setDefaultTimeout(4000); p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); failed++ })
// The confirm dialog is part of the page (src/ui.tsx): confirm it as soon as it shows.
await p.addInitScript(() => new MutationObserver(() => { const y = document.querySelector('[data-t="ask-yes"]'); if (y) { window.__lastDialog = document.querySelector('[data-t="ask"] p')?.textContent; y.click() } }).observe(document, { childList: true, subtree: true }))
const google = []
p.on('request', r => { if (/firebase|googleapis|gstatic|:9099|:9000/.test(r.url())) google.push(r.url()) })
let failed = 0
const ok = (name, v) => { console.log(v ? 'ok  ' : 'FAIL', name); if (!v) failed++ }
const base = 'http://localhost:5199/'
await p.goto(base); await p.evaluate(() => localStorage.clear())
await p.goto(base + '#/learn'); await p.click('.nav-links a:has-text("Studio")'); await p.waitForSelector('.daw')
ok('the nav opens the Studio with the simulator', await p.locator('.studio-bar').count() === 1)
// Build something: a clip with a note, a fourth track, a name.
await p.dblclick('[data-t="slot-0-0"]'); await p.dblclick('button[aria-label^="Kick step 1"]')
await p.click('[data-t="cat-Instruments"]'); await p.dblclick('[data-t="browser-Keys"]')
await p.fill('.studio-name input', 'My first set'); await p.waitForTimeout(700)
await p.reload(); await p.waitForSelector('.daw')
ok('the set survives a reload: name, fourth track and the note', await p.inputValue('.studio-name input') === 'My first set'
  && await p.locator('.session .track-name').count() === 5 && await p.locator('[data-t="slot-0-0"].clip').count() === 1)
ok('nothing plays or records after the reload', await p.locator('.ctl-btn.play.on, .ctl-btn.rec.on').count() === 0)
await p.keyboard.press('Space'); await p.waitForTimeout(300)
ok('Space plays in the Studio', await p.locator('.ctl-btn.play.on').count() === 1)
await p.keyboard.press('Space')
await p.click('button:has-text("New set")'); await p.waitForTimeout(100)
ok('New set empties the simulator', await p.locator('.session .track-name').count() === 4 && await p.locator('.slot.clip').count() === 0 && await p.inputValue('.studio-name input') === '')
ok('no account: no save buttons, a note that the set stays in this browser', await p.locator('button:has-text("Save")').count() === 0 && /kept in this browser/.test(await p.textContent('.studio-bar')))
// A broken stored set must not break the page.
await p.evaluate(() => localStorage.setItem('clipdrill:studio:v1', '{"state":{"tracks":"x"},"name":5}')); await p.reload(); await p.waitForSelector('.daw')
ok('a damaged stored set gives an empty set, not an error', await p.locator('.session .track-name').count() === 4)
// Set check: reads the learner's own set, updates live, free learners see the first finding.
await p.click('button:has-text("Check my set")')
ok('set check on an empty set asks for a clip', /Your set is empty/.test(await p.textContent('.set-check')))
await p.dblclick('[data-t="slot-0-0"]'); await p.dblclick('button[aria-label^="Kick step 1"]')
await p.dblclick('[data-t="slot-1-0"]'); await p.dblclick('button[aria-label^="C1 step 1"]')
await p.waitForTimeout(100)
ok('set check names the loop first and links its lesson', await p.locator('.set-check li').count() === 1
  && /still a loop/.test(await p.textContent('.set-check li')) && await p.locator('.set-check a[href="#/lesson/arr-record"]').count() === 1)
ok('free learner: the other findings are counted, with a link to Pro', /1 more findings/.test(await p.textContent('.set-check')))
await p.waitForTimeout(700) // the Studio autosaves 400 ms after the last change
await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('clipdrill:v1') ?? '{}'), plan: 'annual' })))
await p.reload(); await p.waitForSelector('.daw'); await p.click('button:has-text("Check my set")')
ok('Pro: every finding, kick and bass clash included', await p.locator('.set-check li').count() === 2 && /Kick and bass/.test(await p.textContent('.set-check')))
await p.screenshot({ path: (process.argv[2] ?? '.') + '/set-check.png' })
await p.click('.set-check button:has-text("Close")')
ok('Close hides the set check', await p.locator('.set-check').count() === 0)
ok('a solo learner loads nothing from Firebase', google.length === 0)
if (google.length) console.log(google.slice(0, 3).join('\n'))
await p.screenshot({ path: (process.argv[2] ?? '.') + '/studio.png' })
await browser.close()
console.log(failed ? `studio: ${failed} failed` : 'studio ok')
process.exit(failed ? 1 : 0)
