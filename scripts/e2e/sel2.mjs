import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.setDefaultTimeout(4000)
p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)))
const base = 'http://localhost:5199/'
await p.goto(base); await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: 'lifetime', name: '', guide: false, lang: 'en', voice: false })))
// Same situation as the owner's screenshot: a new 4-bar drum clip with one kick.
await p.goto(base + '#/lesson/first-clip'); await p.reload(); await p.waitForTimeout(500)
await p.dblclick('[data-t="slot-0-0"]'); await p.waitForTimeout(300); await p.selectOption('.clip-props select', '4'); await p.waitForTimeout(200)
await p.dblclick('button[aria-label^="Kick step 1"]'); await p.waitForTimeout(200)
await p.click('[data-t="stoptrack-0"]'); await p.waitForTimeout(100)    // click elsewhere in the simulator (the session area; a selector, not a pixel position)
const box = async (row, step) => p.locator(`button[aria-label^="${row} step ${step}"]`).first().boundingBox()
const picked = () => p.locator('.cell.picked').count()
const drag = async (a, b, shot) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 5 }); await p.mouse.move(...b, { steps: 5 }); if (shot) await p.screenshot({ path: 'shots/' + shot }); await p.mouse.up(); await p.waitForTimeout(150) }
const k = await box('Kick', 1), k4 = await box('Kick', 4), oh = await box('Open Hat', 1)
console.log('before:', await picked())
await p.mouse.click(k4.x + 5, k4.y + 60); await p.waitForTimeout(100)           // deselect via the empty area
console.log('click in empty area deselects:', await picked())
await drag([k4.x + 5, k4.y + 70], [oh.x + 4, oh.y + 2], 'marquee-empty.png')     // start BELOW the rows, drag up-left over the kick
console.log('drag starting in the empty area below the rows selects the kick:', await picked())
await p.keyboard.press('Escape'); await p.waitForTimeout(100)
await drag([k4.x + 5, oh.y + 3], [k.x - 300, k.y + 200])                          // start on the grid, release far outside the editor
console.log('drag that ends outside the editor still selects:', await picked())
await browser.close()
