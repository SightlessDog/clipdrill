// The Studio for a learner without a class or an account. Needs the dev server on port 5199.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.setDefaultTimeout(4000); p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); failed++ })
p.on('dialog', d => d.accept())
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
ok('a solo learner loads nothing from Firebase', google.length === 0)
if (google.length) console.log(google.slice(0, 3).join('\n'))
await p.screenshot({ path: (process.argv[2] ?? '.') + '/studio.png' })
await browser.close()
console.log(failed ? `studio: ${failed} failed` : 'studio ok')
process.exit(failed ? 1 : 0)
