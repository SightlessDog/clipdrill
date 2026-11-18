import { chromium } from 'playwright-core'
const OUT = process.argv[2]
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
p.setDefaultTimeout(4000); p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300))); p.on('console', m => m.type() === 'error' && errors.push(m.text()))
const base = 'http://localhost:5199/'
await p.goto(base); await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: 'lifetime', name: '' })))
const W = (ms = 120) => p.waitForTimeout(ms)
const key = async k => { await p.keyboard.press(k); await W() }
const click = async sel => { await p.click(sel); await W() }
// Live gestures: double-click adds a note, a single click selects an existing one.
const cell = async (row, step) => { const b = p.locator(`button[aria-label^="${row} step ${step}"]`).first(); ((await b.getAttribute('aria-label')) ?? '').includes('note') ? await b.click() : await b.dblclick(); await W() }
const setVel = async v => { await p.keyboard.type(String(v)); await key('Enter') }
const repeat = async (k, n) => { for (let i = 0; i < n; i++) await p.keyboard.press(k); await W() }
const knob = (label) => p.locator(`[role=slider][aria-label="${label}"]`)
const fx = async name => { await p.dblclick(`.browser li:has-text("${name}")`); await W() }

const L = {
  transport: async () => { await key('Space'); await click('button[title=Metronome]'); await p.click('input[aria-label="Tempo in BPM"]'); await p.keyboard.type('124'); await key('Enter'); await key('Space') },
  views: async () => { await key('Tab'); await key('Tab'); await key('Shift+Tab'); await key('Shift+Tab') },
  launch: async () => { await click('button[aria-label="Launch Beat"]'); await click('button[aria-label="Launch Bass"]'); await click('[data-t="scene-1"]'); await click('button.stop-all') },
  'first-clip': async () => { await click('[aria-label="1 Drums slot 1, empty"]'); await key('Meta+Shift+M'); await key('Meta+r'); await p.keyboard.type('Beat'); await key('Enter') },
  draw: async () => { await key('b'); for (const s of [1, 5, 9, 13]) await click(`button[aria-label^="Kick step ${s}"]`); for (const s of [5, 13]) await click(`button[aria-label^="Clap step ${s}"]`); await click('button[aria-label^="Kick step 11"]'); await key('Meta+z'); await key('Meta+Shift+z'); await click('button[aria-label="Launch Beat"]') },
  duplicate: async () => { await click('[aria-label="1 Drums clip Beat"]'); await key('Meta+d'); await cell('Open Hat', 15); await click('button[aria-label="Launch Beat"] >> nth=0'); await click('button[aria-label="Launch Beat"] >> nth=1'); await click('[data-t="slot-0-1"]'); await key('Meta+c'); await click('[data-t="slot-0-2"]'); await key('Meta+v'); await click('[data-t="slot-0-0"]'); await key('Delete') },
  backbeat: async () => { for (const s of [5, 13]) await cell('Snare', s); for (const s of [1, 3, 5, 7, 9, 11, 13, 15]) await cell('Closed Hat', s); await p.dblclick('button[aria-label^="Closed Hat step 15"]'); await W(); await cell('Open Hat', 15) },
  velocity: async () => { await cell('Snare', 8); await setVel(40); for (const s of [3, 7, 11, 15]) { await cell('Closed Hat', s); await setVel(60) } },
  length: async () => { await click('[data-t="loop-brace"]'); await key('Meta+d'); await cell('Kick', 31); await cell('Kick', 32); await click('button[aria-label="Launch Beat"]') },
  bassline: async () => { await cell('C1', 1); await cell('C1', 9); await cell('G1', 7); await cell('A#1', 13); await click('[data-t="scene-0"]') },
  transpose: async () => { await cell('C1', 1); await key('Meta+a'); await key('Shift+ArrowUp'); await key('Shift+ArrowDown'); await repeat('ArrowUp', 7) },
  chords: async () => { await p.dblclick('[aria-label="3 Keys slot 1, empty"]'); await W(); for (const n of ['C3', 'D#3', 'G3']) await cell(n, 1); for (const n of ['F3', 'G#3', 'C4']) await cell(n, 9); await cell('C3', 1); for (const n of ['D#3', 'G3']) await p.click(`button[aria-label^="${n} step 1"]`, { modifiers: ['Shift'] }); await key('Meta+c'); await click('[data-t="cell-67-4"]'); await key('Meta+v') },
  'mute-solo': async () => { await click('[data-t="scene-0"]'); await click('.track:nth-child(2) button.solo'); await click('.track:nth-child(2) button.solo'); await click('.track:nth-child(3) button.activator') },
  volume: async () => { const f = p.locator('input[aria-label="3 Keys volume"]'); await f.focus(); await repeat('PageDown', 2); const b = p.locator('input[aria-label="2 Bass volume"]'); await b.focus(); await repeat('ArrowDown', 40); await click('[data-t="scene-0"]') },
  pan: async () => { const k3 = knob('Pan').nth(2); await k3.focus(); await repeat('Shift+ArrowUp', 4); const k1 = knob('Pan').nth(0); await k1.focus(); await repeat('ArrowDown', 15); await k1.dblclick(); await W() },
  filter: async () => { await fx('Auto Filter'); await knob('Frequency').focus(); await repeat('Shift+ArrowDown', 6); await knob('Resonance').focus(); await repeat('Shift+ArrowUp', 4); await click('button.power'); await click('button.power') },
  reverb: async () => { await fx('Reverb'); await knob('Decay').focus(); await repeat('Shift+ArrowUp', 3); await knob('Dry/Wet').focus(); await repeat('Shift+ArrowUp', 3); await click('button[aria-label="Launch Chords"]'); await knob('Decay').click(); await p.keyboard.type('1.5'); await key('Enter'); await knob('Dry/Wet').click(); await key('Delete') },
  compressor: async () => { await fx('Compressor'); await knob('Threshold').focus(); await repeat('Shift+ArrowDown', 3); await knob('Ratio').focus(); await repeat('Shift+ArrowUp', 3) },
  capstone: async () => {
    await p.dblclick('[aria-label="1 Drums slot 1, empty"]'); await W(); for (const s of [1, 5, 9, 13]) await cell('Kick', s)
    await p.dblclick('[aria-label="2 Bass slot 1, empty"]'); await W(); for (const s of [1, 5, 9, 13]) await cell('C1', s)
    await p.dblclick('[aria-label="3 Keys slot 1, empty"]'); await W(); for (const n of ['C3', 'D#3', 'G3']) await cell(n, 1)
    await fx('Reverb'); await click('[data-t="scene-0"]') },
}
const results = []
for (const [id, run] of Object.entries(L)) {
  await p.goto(base + '#/lesson/' + id); await p.reload(); await W(400)
  try { await run(); await W(300) } catch (e) { console.log(`${id}: THREW ${String(e).split('\n')[0]}`); await p.screenshot({ path: `${OUT}/threw-${id}.png` }); continue }
  const ok = await p.isVisible('.complete')
  const stuck = ok ? '' : await p.locator('.tape-steps li.now .tape-text').innerText().catch(() => '?')
  console.log(`${id}: ${ok ? 'OK' : 'STUCK -> ' + stuck}`); results.push(`${id}: ${ok ? 'OK' : 'STUCK at -> ' + stuck}`)
  if (!ok) await p.screenshot({ path: `${OUT}/stuck-${id}.png` })
}
await browser.close()
