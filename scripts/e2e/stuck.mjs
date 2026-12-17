// A learner who went off the path is not stuck: Cmd+D in the note editor leaves the Session clip alone,
// clips drag to empty slots, checks follow a moved clip, and "Show me the solution" finishes any step.
// Needs the dev server on port 5199.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
let failed = 0
const ok = (name, cond) => { console.log(cond ? 'ok  ' : 'FAIL', name); if (!cond) failed++ }
p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); failed++ })
const base = 'http://localhost:5199/'
// A learner without a class must never load the Firebase SDK or contact its servers.
const firebaseRequests = []
p.on('request', r => { if (/firebase|googleapis|:9000|:9099/.test(r.url())) firebaseRequests.push(r.url()) })
const until = (fn, arg) => p.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false)
const clips = () => p.locator('.track >> nth=0').locator('.slot.clip').count()
await p.goto(base); await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: 'lifetime', name: '', guide: true, lang: 'en', voice: false })))
await p.goto(base + '#/lesson/ear-beat'); await p.reload(); await p.waitForSelector('.roll')
const mod = process.platform === 'darwin' ? 'Meta' : 'Control'

await p.dblclick('[data-t="cell-36-0"]')
await p.keyboard.press(`${mod}+d`); await p.waitForTimeout(200)
ok('Cmd+D in the note editor does not copy the Session clip', await clips() === 1)
await p.click('[data-t="slot-0-0"]'); await p.keyboard.press(`${mod}+d`); await p.waitForTimeout(200)
ok('Cmd+D on the Session clip duplicates it', await clips() === 2)

// Reproduce the report: delete the original, keep working in the copy.
await p.click('[data-t="slot-0-0"]'); await p.keyboard.press('Delete'); await p.waitForTimeout(150)
await p.click('[data-t="slot-0-1"]'); await p.waitForSelector('.roll')
ok('progress line reads the copy in slot 2', await until(() => /Kick: 1 of 3/.test(document.querySelector('.task-progress')?.textContent ?? '')))

await p.dragAndDrop('[data-t="slot-0-1"]', '[data-t="slot-0-4"]'); await p.waitForTimeout(200)
ok('a clip drags to an empty slot', await p.locator('[data-t="slot-0-4"].clip').count() === 1 && await p.locator('[data-t="slot-0-1"].empty').count() === 1)
ok('progress still follows the clip', await until(() => /Kick: 1 of 3/.test(document.querySelector('.task-progress')?.textContent ?? '')))

await p.click('.task .link-btn')                                  // Show hint
ok('hint offers the solution', await until(() => /Show me the solution/.test(document.querySelector('.task')?.textContent ?? '')))
await p.click('.task .link-btn')                                  // Show me the solution
ok('solution plays and the step is marked shown', await until(() => document.querySelectorAll('.tape-steps li.shown').length === 1))
ok('no XP for a shown step', await p.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:v1')).xp) === 0)
// Step 2 by solution as well, then finish step 3 by hand from where the solution left the set.
await p.click('.task .link-btn'); await p.click('.task .link-btn')
ok('second step completes the same way', await until(() => document.querySelectorAll('.tape-steps li.shown').length === 2))
ok('simulator takes clicks again after the solution', await until(() => !document.querySelector('.stage.demo')))
await p.goto(base + '#/learn'); await p.waitForTimeout(500)
ok('a solo learner loads nothing from Firebase', firebaseRequests.length === 0)
if (firebaseRequests.length) console.log('     ', firebaseRequests.slice(0, 3))
if (process.argv[2]) await p.screenshot({ path: process.argv[2] + '/stuck.png' })
await browser.close()
console.log(failed ? `${failed} FAILED` : 'stuck ok'); process.exit(failed ? 1 : 0)
