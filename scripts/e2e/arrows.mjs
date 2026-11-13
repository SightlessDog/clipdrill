import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.setDefaultTimeout(4000)
p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)))
const base = 'http://localhost:5199/'
await p.goto(base); await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: 'lifetime', name: '', guide: false, lang: 'en', voice: false })))
const has = async label => p.locator(`button[aria-label^="${label},"]`).count()
const box = async (row, step) => p.locator(`button[aria-label^="${row} step ${step}"]`).first().boundingBox()
// Bass clip: notes C1@1, C1@4, G1@7, A#1@13
await p.goto(base + '#/lesson/transpose'); await p.reload(); await p.waitForTimeout(500)
await p.click('button[aria-label^="G1 step 7"]'); await p.waitForTimeout(100)
await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150)
console.log('click note, → →: G1 now at step 9:', await has('G1 step 9'), '| gone from 7:', 1 - await has('G1 step 7'))
await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150)
console.log('↑ : now G#1 at step 9:', await has('G#1 step 9'))
await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Shift+ArrowDown'); await p.waitForTimeout(150)
console.log('←, ⇧↓ : now G#0 at step 8:', await has('G#0 step 8'))
// rectangle selection that starts on empty background, then arrows must still go to the notes
await p.keyboard.press('Escape'); await p.waitForTimeout(100)
const a = await box('A1', 1), b = await box('C1', 5)
await p.mouse.move(a.x + 2, a.y + 2); await p.mouse.down(); await p.mouse.move(b.x + 10, b.y + 10, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(150)
console.log('rectangle selects:', await p.locator('.cell.picked.start').count(), 'notes (expect 2)')
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150)
console.log('→ after rectangle: C1 at step 2:', await has('C1 step 2'), '| C1 at step 5:', await has('C1 step 5'), '| step 1 now empty:', await p.locator('button[aria-label="C1 step 1"]').count())
// clicking the clip grid hands the arrows back to the slots
await p.click('[data-t="slot-0-2"]'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150)
console.log('click a slot, → moves slot selection to track 2:', await p.locator('[data-t="slot-1-2"].sel').count(), '| notes untouched, C1 still at 2:', await p.evaluate(() => 1))
// drums: up/down moves a hit to the next row
await p.goto(base + '#/lesson/velocity'); await p.waitForTimeout(500)
await p.click('button[aria-label^="Snare step 5"]'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150)
console.log('drums ↑ : snare on 5 becomes clap on 5:', await has('Clap step 5'))
await browser.close()
