// Real-UI playthrough of the lessons in src/lessons/more.ts. Needs the dev server on port 5199.
// Run: node play3.mjs ../../e2e-shots
import { chromium } from 'playwright-core'
const OUT = process.argv[2]
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.setDefaultTimeout(4000); p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)))
const base = 'http://localhost:5199/'
await p.goto(base); await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: 'lifetime', name: '', voice: false })))
const W = (ms = 120) => p.waitForTimeout(ms)
const key = async k => { await p.keyboard.press(k); await W() }
const click = async sel => { await p.click(sel); await W() }
const repeat = async (k, n) => { for (let i = 0; i < n; i++) await key(k) }
const box = (row, step) => p.locator(`button[aria-label^="${row} step ${step}"]`).first().boundingBox()
/** Drag the right edge of the note that ends on `from` to the end of step `to`. */
const dragEnd = async (row, from, to) => {
  const a = await box(row, from), b = await box(row, to)
  await p.mouse.move(a.x + a.width - 2, a.y + a.height / 2); await p.mouse.down()
  await p.mouse.move(b.x + b.width - 2, b.y + b.height / 2, { steps: 6 }); await p.mouse.up(); await W()
}

const knob = async (label, k, times) => { await p.locator(`[role=slider][aria-label="${label}"]`).focus(); await repeat(k, times) }
const fx = async name => { await p.dblclick(`.browser li:has-text("${name}")`); await W() }

/** Double-click where the lesson guide would point: bottom ('lo') or top ('hi') of a bar line on a track. */
const env = async (t, bar, k) => { const b = await p.locator(`[data-t="auto-${t}-${bar}-${k}"]`).boundingBox(); await p.mouse.dblclick(b.x + b.width / 2 + (bar === 1 ? 3 : 0), b.y + b.height / 2); await W() }

const L = {
  subtract: async () => {
    await click('[data-t="arr-clip-0-0"]'); await key('Delete'); await click('[data-t="arr-clip-1-0"]'); await key('Delete')
    await click('[data-t="arr-clip-0-1"]'); await key('Delete') // bars 17 to 24: the second Drums clip left
    await p.screenshot({ path: `${OUT}/subtract.png` }); await click('[data-t="arr-bar-1"]')
  },
  finish: async () => {
    // 1. Mix: sidechain on the bass, low cut on the keys, one softer hat.
    await click('[data-t="track-1"]'); await fx('Compressor'); await p.selectOption('[data-t="sidechain-1"] select', { label: '1 Drums' }); await W()
    await click('[data-t="track-2"]'); await fx('EQ Eight'); await knob('Low Cut', 'Shift+ArrowUp', 6)
    await click('[data-t="slot-0-0"]'); await click('[data-t="tab-clip"]'); await click('button[aria-label^="Closed Hat step 3"]'); await repeat('Meta+ArrowDown', 3)
    // 2. Record 8 bars of Scene 1, then copy every track's clip three times: 32 bars.
    await click('[data-t="arr-rec"]'); await click('[data-t="scene-0"]'); await W(16600); await key('Space'); await key('Tab')
    for (const t of [0, 1, 2]) { await click(`[data-t="arr-clip-${t}-0"]`); await repeat('Meta+d', 3) }
    // 3. Sections: no drums in the intro and in the third block.
    await click('[data-t="arr-clip-0-2"]'); await key('Delete'); await click('[data-t="arr-clip-0-0"]'); await key('Delete')
    // 4. Automation: a fade on the keys.
    await key('a'); await env(2, 1, 'lo'); await env(2, 5, 'hi')
    await p.screenshot({ path: `${OUT}/finish.png` })
    // 5. Listen, then export.
    await click('[data-t="arr-bar-1"]'); await W(600); await key('Space'); await click('[data-t="export"]')
    await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('[data-t="export-go"]')])
  },
  'add-track': async () => {
    await click('[data-t="cat-Instruments"]'); await p.dragAndDrop('[data-t="browser-Keys"]', '[data-t="track-drop"]'); await W()
    await p.dblclick('[data-t="slot-3-0"]'); await W()
    for (const [row, step] of [['C4', 1], ['D#4', 5], ['G4', 9], ['F4', 13]]) { await p.dblclick(`button[aria-label^="${row} step ${step}"]`); await W() }
    await p.screenshot({ path: `${OUT}/add-track.png` }); await click('[data-t="scene-0"]')
  },
  sidechain: async () => {
    await fx('Compressor'); await p.selectOption('[data-t="sidechain-1"] select', { label: '1 Drums' }); await W(); await click('[data-t="scene-0"]')
    await knob('Threshold', 'Shift+ArrowDown', 4); await p.screenshot({ path: `${OUT}/sidechain.png` }); await knob('Ratio', 'Shift+ArrowUp', 4)
  },
  export: async () => {
    await click('[data-t="arr-bar-1"]'); await W(600); await key('Space'); await click('[data-t="export"]'); await p.screenshot({ path: `${OUT}/export.png` })
    const [file] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('[data-t="export-go"]')])
    // 8 bars at 124 BPM (the tempo of the course's music) of 16-bit stereo at 44.1 kHz, and it must not be silence.
    const { statSync, readFileSync } = await import('node:fs'), path = await file.path(), size = statSync(path).size, data = new Int16Array(readFileSync(path).buffer.slice(44))
    let peak = 0; for (let i = 0; i < data.length; i += 97) peak = Math.max(peak, Math.abs(data[i]))
    if (file.suggestedFilename() !== 'clipdrill-song.wav' || Math.abs(size - (44 + Math.ceil(((8 * 4 * 60) / 124) * 44100) * 4)) > 8 || peak < 3000) throw new Error(`bad export: ${file.suggestedFilename()} ${size} bytes, peak ${peak}`)
    console.log(`  export file: ${size} bytes, peak ${peak} of 32767`)
  },
  'auto-fade': async () => { await key('a'); await env(2, 1, 'lo'); await env(2, 5, 'hi'); await p.screenshot({ path: `${OUT}/auto-fade.png` }); await click('[data-t="arr-bar-1"]') },
  'auto-filter': async () => { await p.selectOption('[data-t="auto-show-2"]', { label: 'Auto Filter: Frequency' }); await W(); await env(2, 1, 'lo'); await env(2, 9, 'hi'); await click('[data-t="arr-bar-1"]') },
  'arr-record': async () => {
    await click('[data-t="arr-rec"]'); await click('[data-t="scene-0"]'); await W(4100); await click('[data-t="scene-1"]'); await W(2200)
    await key('Space'); await key('Tab'); await p.screenshot({ path: `${OUT}/arr-record.png` }); await click('.arr-corner .back-arr'); await click('[data-t="arr-bar-1"]')
  },
  'arr-edit': async () => {
    await click('[data-t="arr-clip-0-0"]'); await key('Delete'); await click('[data-t="arr-clip-1-0"]'); await key('Delete')
    await click('[data-t="arr-clip-2-3"]'); await key('Meta+d')
    const b = await p.locator('[data-t="arr-clip-0-2"]').boundingBox(), bar = (await p.locator('.arr-time').boundingBox()).width / 16
    await p.mouse.move(b.x + 20, b.y + 20); await p.mouse.down(); await p.mouse.move(b.x + 20 + bar * 2, b.y + 20, { steps: 5 }); await p.mouse.up(); await W()
    await p.screenshot({ path: `${OUT}/arr-edit.png` }); await click('[data-t="arr-bar-1"]')
  },
  eq: async () => {
    await fx('EQ Eight'); await click('[data-t="scene-0"]'); await knob('Low Cut', 'Shift+ArrowUp', 6)
    await knob('Gain', 'Shift+ArrowUp', 3); await knob('Freq', 'Shift+ArrowUp', 2); await p.screenshot({ path: `${OUT}/eq.png` })
    await knob('Gain', 'Shift+ArrowDown', 4)
  },
  delay: async () => {
    await fx('Delay'); await click('[data-t="scene-0"]'); await knob('Delay Time', 'Shift+ArrowDown', 1)
    await knob('Feedback', 'Shift+ArrowUp', 2); await p.screenshot({ path: `${OUT}/delay.png` }); await knob('Dry/Wet', 'Shift+ArrowDown', 3)
  },
  'note-length': async () => {
    await click('button[aria-label="Launch Chords"]')
    await click('button[aria-label^="C3 step 1"]'); await key('Meta+a'); await repeat('Shift+ArrowRight', 6)
    await click('[aria-label="2 Bass clip Bass"]'); await dragEnd('C1', 2, 3)
    await dragEnd('A#1', 14, 13)
  },
}
let failed = 0
for (const [id, run] of Object.entries(L)) {
  await p.goto(base + '#/lesson/' + id); await p.reload(); await W(400)
  try { await run(); await W(300) } catch (e) { failed++; console.log(`${id}: THREW ${String(e).split('\n')[0]}`); await p.screenshot({ path: `${OUT}/threw-${id}.png` }); continue }
  const ok = await p.isVisible('.complete')
  if (!ok) { failed++; await p.screenshot({ path: `${OUT}/stuck-${id}.png` }) }
  console.log(`${id}: ${ok ? 'OK' : 'STUCK -> ' + await p.locator('.tape-steps li.now .tape-text').innerText().catch(() => '?')}`)
}
await browser.close()
process.exit(failed ? 1 : 0)
