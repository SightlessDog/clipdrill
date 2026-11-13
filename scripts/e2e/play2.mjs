import { chromium } from 'playwright-core'
const OUT = process.argv[2]
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.setDefaultTimeout(4000)
p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)))
p.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)))
const base = 'http://localhost:5199/'
await p.goto(base); await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: 'lifetime', name: '', guide: true })))
const W = (ms = 100) => p.waitForTimeout(ms)
// toggle like the reducer's toggleNote: click adds, double-click removes
const tog = async (row, ...stepsList) => { for (const s of stepsList) { const b = p.locator(`button[aria-label^="${row} step ${s}"]`).first(); const has = ((await b.getAttribute('aria-label')) ?? '').includes('note'); await b.dblclick(); await W() } }
const ans = async i => { await p.click(`.answer >> nth=${i}`); await W(250) }
const setRange = async (sel, v) => { await p.locator(sel).evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }, String(v)); await W(200) }
const vel = async () => { await p.keyboard.type('45'); await p.keyboard.press('Enter'); await W() }
const L = {
  'ear-beat': async () => { await tog('Kick', 1, 8, 11); await tog('Snare', 5, 13); await tog('Closed Hat', 1, 3, 5, 7, 9, 11, 13); await tog('Open Hat', 15) },
  'ear-ab': async () => { for (const i of [1, 0, 2, 1]) await ans(i) },
  'ear-mix': async () => { await setRange('input[aria-label="1 Drums volume"]', 0); await setRange('input[aria-label="2 Bass volume"]', -4); await p.locator('[role=slider][aria-label="Pan"]').nth(2).dblclick(); await W(200) },
  'ear-bass': async () => { await tog('C1', 1, 7, 9, 13); await tog('C1', 9, 13); await tog('D#1', 9); await tog('G1', 13); await tog('G1', 13); await tog('A#1', 13) },
  'th-major-minor': async () => { await ans(1); await tog('C3', 1); await tog('E3', 1); await tog('G3', 1); await p.click('button[aria-label^="E3 step 1,"]'); await W(); await p.keyboard.press('ArrowDown'); await W(200); await tog('F3', 9); await tog('G#3', 9); await tog('C4', 9) },
  'th-scales': async () => { await ans(0); const sc = ['C3', 'D3', 'D#3', 'F3', 'G3', 'G#3', 'A#3', 'C4']; for (let i = 0; i < 8; i++) await tog(sc[i], i * 2 + 1)
    await p.click('[data-t="slot-2-1"]'); await W(200); const mel = ['C3', 'D#3', 'G3', 'F3', 'D#3', 'D3', 'C3']; for (let i = 0; i < 7; i++) await tog(mel[i], i * 2 + 1); await p.click('[data-t="scene-1"]'); await W(200) },
  'th-bass-kick': async () => { await tog('C1', 1); await tog('F1', 9); await ans(1); await tog('C1', 1, 3, 7); await tog('F1', 9, 11, 15); await p.click('[data-t="scene-0"]'); await W(200) },
  'th-groove': async () => { await ans(0); await tog('Closed Hat', 1, 5, 9, 13, 3, 7, 11, 15); await tog('Kick', 11); await tog('Closed Hat', 4); await vel(55); await tog('Closed Hat', 12); await vel(55) },
}
for (const [id, run] of Object.entries(L)) {
  await p.goto(base + '#/lesson/' + id); await p.reload(); await W(500)
  try { await run(); await W(300) } catch (e) { console.log(`${id}: THREW ${String(e).split('\n')[0]}`); await p.screenshot({ path: `${OUT}/threw-${id}.png` }); continue }
  const ok = await p.isVisible('.complete')
  console.log(`${id}: ${ok ? 'OK' : 'STUCK -> ' + await p.locator('.tape-steps li.now .tape-text').innerText().catch(() => '?') + ' | ' + await p.locator('.task-progress').innerText().catch(() => '')}`)
  if (!ok) await p.screenshot({ path: `${OUT}/stuck-${id}.png` })
}
await p.goto(base + '#/lesson/th-scales'); await p.reload(); await W(400); await p.click('.answer >> nth=0'); await W(300); await p.screenshot({ path: `${OUT}/t-scales.png` })
await p.goto(base + '#/learn'); await W(300); await p.screenshot({ path: `${OUT}/learn2.png`, fullPage: true })
await browser.close()
