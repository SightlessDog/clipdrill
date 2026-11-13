import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)))
const base = 'http://localhost:5199/'
await p.goto(base); await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: 'lifetime', name: '', guide: true, lang: 'en', voice: false })))
await p.goto(base + '#/lesson/transport'); await p.reload(); await p.waitForTimeout(500)
const playing = () => p.locator('.ctl-btn.play.on').count()
await p.click('.task .link-btn'); await p.waitForTimeout(150)                 // "Show hint" in the lesson panel
await p.keyboard.press('Space'); await p.waitForTimeout(200)
console.log('after clicking hint, Space starts transport:', await playing(), '| focus in daw:', await p.evaluate(() => !!document.activeElement.closest('.daw')))
await p.click('.guide-toggle >> nth=0'); await p.waitForTimeout(150); await p.keyboard.press('Space'); await p.waitForTimeout(200)
console.log('after toggling guide, Space stops transport:', await playing())
await p.click('.tape-title'); await p.waitForTimeout(150); await p.keyboard.press('Tab'); await p.waitForTimeout(200)
console.log('after clicking panel text, Tab switches view:', await p.locator('.arrangement').count())
await p.keyboard.press('Tab'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(150)
console.log('after Esc, focus is outside the simulator:', await p.evaluate(() => !document.activeElement.closest('.daw')))
await browser.close()
