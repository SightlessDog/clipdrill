import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.setDefaultTimeout(4000)
p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)))
const base = 'http://localhost:5199/'
await p.goto(base); await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: 'lifetime', name: '', guide: false, lang: 'en', voice: false })))
await p.goto(base + '#/lesson/velocity'); await p.reload(); await p.waitForTimeout(500)   // drum clip: kicks 1,5,9,13; snares 5,13; hats on 8ths
const c = async (row, step) => { const b = await p.locator(`button[aria-label^="${row} step ${step}"]`).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
const picked = () => p.locator('.cell.picked').count()
const drag = async (a, b, opts = {}) => { await p.mouse.move(...a); if (opts.shift) await p.keyboard.down('Shift'); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await p.mouse.move(...b, { steps: 4 }); if (opts.shot) await p.screenshot({ path: 'shots/marquee.png' }); await p.mouse.up(); if (opts.shift) await p.keyboard.up('Shift'); await p.waitForTimeout(150) }
// 1. rectangle from Clap step 2 down to Kick step 8: encloses snare 5, kick 5 (clap row empty)
await drag(await c('Clap', 2), await c('Kick', 8), { shot: true })
console.log('marquee over Clap..Kick, steps 2-8 selects:', await picked(), '(expect 2: snare 5, kick 5)')
// 2. shift-drag adds the hats on steps 9-15
await drag(await c('Open Hat', 9), await c('Closed Hat', 16), { shift: true })
console.log('shift-drag adds hats 9,11,13,15:', await picked(), '(expect 6)')
// 3. plain click on empty background deselects
await p.mouse.click(...(await c('Open Hat', 2))); await p.waitForTimeout(150)
console.log('click on background deselects:', await picked(), '(expect 0)')
// 4. click the Kick key selects all kicks
await p.click('.roll-key:has-text("Kick")'); await p.waitForTimeout(150)
console.log('click Kick key selects all kicks:', await picked(), '(expect 4)')
// 5. drag a selected kick one step right: all four move
await drag(await c('Kick', 1), await c('Kick', 2))
console.log('after dragging right, kick now on step 2:', await p.locator('button[aria-label^="Kick step 2,"]').count(), '| step 1 empty:', await p.locator('button[aria-label="Kick step 1"]').count(), '| still selected:', await picked())
// 6. Draw Mode: press B, drag along the Clap row steps 1-4 draws 4 notes
await p.keyboard.press('b'); await drag(await c('Clap', 1), await c('Clap', 4))
console.log('draw-drag on Clap 1..4 notes:', await p.locator('button[aria-label^="Clap step"][aria-label*="note"]').count(), '(expect 4)')
await p.screenshot({ path: 'shots/sel-end.png' })
await browser.close()
