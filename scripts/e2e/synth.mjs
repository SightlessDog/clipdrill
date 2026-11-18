// The editable synth in the Studio: the panel shows, a knob changes the patch, the patch changes the sound (export and live).
// Needs a freshly started dev server on port 5199. Usage: node synth.mjs <folder for two screenshots>
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell', args: ['--autoplay-policy=no-user-gesture-required'] })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)))
p.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') console.log('console:', m.text().slice(0, 260)) })
await p.goto('http://localhost:5199/#/studio'); await p.evaluate(() => localStorage.clear()); await p.goto('http://localhost:5199/#/learn'); await p.goto('http://localhost:5199/#/studio')
await p.waitForSelector('.daw'); await p.waitForTimeout(2500)
const set = () => p.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:studio:v1') || '{}').state?.tracks?.map(t => t.synth ?? null))
// 1. Bass track: the panel is in the Devices view.
await p.click('[data-t="track-1"]'); await p.click('button:has-text("Devices"), [role="tab"]:has-text("Devices")').catch(async () => { await p.getByText('Devices', { exact: true }).first().click() })
await p.waitForSelector('[data-t="synth-1"]'); console.log('bass track shows the synth panel:', await p.locator('[data-t="synth-1"]').count() === 1, '| knobs', await p.locator('[data-t="synth-1"] .knob').count(), '| waves', await p.locator('[data-t="synth-1"] .synth-waves button').count())
await p.screenshot({ path: (process.argv[2] ?? '.') + '/synth-bass.png' })
// 2. A knob and a wave button change the stored patch.
const knob = p.locator('[data-t="synth-1-cutoff"] [role="slider"]'); await knob.focus(); for (let i = 0; i < 12; i++) await p.keyboard.press('Shift+ArrowUp')
await p.click('[data-t="synth-1-wave-1"]'); await p.waitForTimeout(900)
const after = (await set())?.[1]; console.log('after knob and wave:', JSON.stringify(after))
// 3. The patch changes the sound: the same note with a closed and an open filter.
console.log('sound:', JSON.stringify(await p.evaluate(async () => {
  const { initialState, SYNTH_DEFAULTS } = await import('/src/daw/model.ts'), { render, Engine } = await import('/src/daw/audio.ts')
  const base = initialState()
  const state = (synth, kind = 'bass', pitch = 40, add = []) => ({ ...base, tempo: 120, playingSlot: [null, 0, null], tracks: base.tracks.map((t, i) => i === 1 ? { ...t, kind, ...(synth ? { synth } : {}), clips: t.clips.map((c, j) => j === 0 ? { name: 'x', bars: 1, notes: [pitch, ...add.map(a => pitch + a)].map(q => ({ pitch: q, step: 0, len: 6, vel: 100 })) } : c) } : t) })
  const bright = async s => { const d = (await render(s, 1)).getChannelData(0); let hi = 0, all = 0, prev = 0; for (let i = 0; i < d.length; i++) { all += d[i] * d[i]; const h = d[i] - prev; hi += h * h; prev = d[i] } return { rms: +Math.sqrt(all / d.length).toFixed(4), edge: +Math.sqrt(hi / all).toFixed(4) } }
  const def = SYNTH_DEFAULTS.bass
  const out = { default: await bright(state(null)), closed: await bright(state({ ...def, cutoff: 60, env: 0 })), open: await bright(state({ ...def, cutoff: 6000, env: 2 })), sine: await bright(state({ ...def, wave: 3, cutoff: 6000 })), quiet: await bright(state({ ...def, level: -18 })) }
  out.synthChord = await bright(state(null, 'synth', 60, [4, 7])); out.synthOne = await bright(state(null, 'synth', 60))
  // live: a ringing note follows the knob
  let s = { ...state({ ...def, cutoff: 60, env: 0, sustain: 1 }), playing: true }
  const e = new Engine(() => s); e.sync(s); const lv = async () => { let m = 0; for (let i = 0; i < 8; i++) { await new Promise(r => setTimeout(r, 40)); m = Math.max(m, e.level(1)) } return +m.toFixed(3) }
  await new Promise(r => setTimeout(r, 150)); const closed = await lv()
  s = { ...s, tracks: s.tracks.map((t, i) => i === 1 ? { ...t, synth: { ...t.synth, cutoff: 6000 } } : t) }; e.sync(s); const opened = await lv(); e.dispose()
  out.liveClosedThenOpen = [closed, opened]
  return out
})))
// 4. A Synth track can be added from the Browser and has its own panel.
await p.click('[data-t="cat-Instruments"]'); await p.dblclick('[data-t="browser-Synth"]'); await p.waitForTimeout(300)
await p.click('[data-t="track-3"]'); await p.waitForTimeout(200)
console.log('new Synth track:', await p.locator('.session .track-head, .track-name').nth(3).textContent().catch(() => '?'), '| panel', await p.locator('[data-t="synth-3"]').count())
await p.screenshot({ path: (process.argv[2] ?? '.') + '/synth-track.png' })
await browser.close()
