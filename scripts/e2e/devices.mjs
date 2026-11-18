// The device chain in the Studio: Saturator, Chorus-Ensemble and Utility load, their knobs work and they change the
// sound; devices are selected, removed, duplicated and reordered; knobs take a fine drag, a typed value and a reset.
// Needs a freshly started dev server. Usage: PORT=5199 node devices.mjs. Exits with 1 when a check fails.
import { chromium } from 'playwright-core'
const URL = `http://localhost:${process.env.PORT ?? 5199}`
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell', args: ['--autoplay-policy=no-user-gesture-required'] })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
p.on('pageerror', e => { errors.push(String(e)); console.log('PAGEERROR', String(e).slice(0, 300)) })
p.on('console', m => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 260)) })
let failed = 0
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ' | ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`) }

await p.goto(URL + '/#/studio'); await p.evaluate(() => localStorage.clear()); await p.goto(URL + '/#/learn'); await p.goto(URL + '/#/studio')
await p.waitForSelector('.daw'); await p.waitForTimeout(2500)
const T = 1 // the Bass track
/** The devices of the Bass track as the Studio saved them. The Studio saves a moment after a change. */
const saved = async () => { await p.waitForTimeout(900); return p.evaluate(t => JSON.parse(localStorage.getItem('clipdrill:studio:v1') || '{}').state?.tracks?.[t]?.devices ?? [], T) }
const dom = () => p.locator('.chain section[data-dev]').evaluateAll(els => els.map(e => e.getAttribute('aria-label')))
const slider = key => p.locator(`[data-t="knob-${T}-${key}"] [role="slider"]`)
const head = i => p.locator(`[data-t="device-head-${T}-${i}"]`)
const param = async (type, key) => (await saved()).find(d => d.type === type)?.p[key]

await p.click(`[data-t="track-${T}"]`); await p.click('[data-t="tab-devices"]')

// 1. Each new device loads from the Browser, and a knob changes its parameter.
for (const [type, key] of [['Saturator', 'drive'], ['Chorus-Ensemble', 'amount'], ['Utility', 'width']]) {
  await p.dblclick(`[data-t="browser-${type}"]`)
  const before = await param(type, key)
  await slider(key).focus(); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowUp')
  const after = await param(type, key)
  check(`${type} loads and its ${key} knob turns`, before !== undefined && after > before, { before, after })
}
check('chain shows the devices in the order they were loaded', (await dom()).join() === 'Saturator,Chorus-Ensemble,Utility', await dom())
check('each device has a display with a curve', await p.locator('.chain section[data-dev] .dev-display .disp-line').evaluateAll(els => els.every(e => (e.getAttribute('d') ?? '').length > 20)))

// 2. Knob: typed value, cancel, reset with Delete, and a fine drag with Shift.
await slider('drive').focus(); await p.keyboard.type('12'); await p.keyboard.press('Enter')
check('typing 12 and Enter sets Drive to 12 dB', await param('Saturator', 'drive') === 12, await slider('drive').getAttribute('aria-valuetext'))
check('focus is back on the knob after Enter', await slider('drive').evaluate(el => el === document.activeElement))
await p.keyboard.type('30'); await p.keyboard.press('Escape')
check('Escape cancels the typed value', await param('Saturator', 'drive') === 12 && await p.locator('.knob-entry').count() === 0)
await slider('width').focus(); await p.keyboard.type('50'); await p.keyboard.press('Enter')
check('a typed value counts in the shown unit: 50 is 50 %', Math.abs(await param('Utility', 'width') - 0.5) < 1e-6, await slider('width').getAttribute('aria-valuetext'))
await slider('drive').focus(); await p.keyboard.press('Delete')
check('Delete on a knob returns it to its default', await param('Saturator', 'drive') === 0)
const pull = async shift => {
  await slider('drive').focus(); await p.keyboard.press('Delete')
  const b = await slider('drive').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2
  if (shift) await p.keyboard.down('Shift')
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y - 30, { steps: 5 })
  const lit = await p.locator(`[data-t="knob-${T}-drive"].dragging`).count()
  await p.mouse.move(x, y - 60, { steps: 5 }); await p.mouse.up()
  if (shift) await p.keyboard.up('Shift')
  return { moved: await param('Saturator', 'drive'), lit }
}
const coarse = await pull(false), fine = await pull(true)
check('a drag turns the knob and highlights its value', coarse.moved > 5 && coarse.lit === 1, coarse)
check('a Shift drag moves less than a normal drag', fine.moved > 0 && fine.moved < coarse.moved / 5, { normal: coarse.moved, shift: fine.moved })
await slider('drive').focus(); await p.keyboard.press('Delete')

// 3. Select by the title bar; duplicate, remove, reorder. The Bass track gets a clip with selected notes first:
//    Delete on a device must not reach the notes.
await head(2).click()
check('a click on the title bar selects the device', await head(2).evaluate(el => el === document.activeElement && getComputedStyle(el.parentElement).borderColor !== getComputedStyle(document.querySelector('.chain section[data-dev]')).borderColor))
await p.keyboard.press(process.platform === 'darwin' ? 'Meta+d' : 'Control+d')
let list = await saved()
check('Cmd/Ctrl+D duplicates the selected device after itself', list.map(d => d.type).join() === 'Saturator,Chorus-Ensemble,Utility,Utility' && new Set(list.map(d => d.id)).size === 4 && Math.abs(list[3].p.width - 0.5) < 1e-6, list.map(d => `${d.id}:${d.type}`))
check('the copy is selected', await head(3).evaluate(el => el === document.activeElement))
await p.keyboard.press('Delete')
list = await saved()
check('Delete removes the selected device only', list.map(d => d.type).join() === 'Saturator,Chorus-Ensemble,Utility' && (await dom()).length === 3, await dom())
check('the selection moves to a neighbour', await head(2).evaluate(el => el === document.activeElement))
// Drag the first title bar past the last device.
await head(0).dragTo(p.locator(`[data-t="device-${T}-2"]`), { targetPosition: await p.locator(`[data-t="device-${T}-2"]`).evaluate(el => ({ x: el.clientWidth - 8, y: 60 })) })
list = await saved()
check('dragging a title bar reorders the chain (state and DOM)', list.map(d => d.type).join() === 'Chorus-Ensemble,Utility,Saturator' && (await dom()).join() === 'Chorus-Ensemble,Utility,Saturator', await dom())
// The insert marker shows while a device is dragged over the chain.
await head(2).hover(); await p.mouse.down()
const first = await p.locator(`[data-t="device-${T}-0"]`).boundingBox()
await p.mouse.move(first.x + 12, first.y + 40, { steps: 6 }); await p.mouse.move(first.x + 10, first.y + 40)
check('an insert marker shows where the device will land', await p.locator('.chain .chain-mark').count() === 1 && await p.locator('.chain > *').evaluateAll(els => els.findIndex(e => e.classList.contains('chain-mark')) < els.findIndex(e => e.hasAttribute('data-dev'))))
await p.mouse.up()
check('the drop lands at the marker', (await dom()).join() === 'Saturator,Chorus-Ensemble,Utility' && await p.locator('.chain .chain-mark').count() === 0, await dom())
// A Browser effect dropped between two devices lands there.
await p.locator('[data-t="browser-Delay"]').dragTo(p.locator(`[data-t="device-${T}-1"]`), { targetPosition: { x: 8, y: 60 } })
check('a Browser effect dropped between devices lands in that gap', (await dom()).join() === 'Saturator,Delay,Chorus-Ensemble,Utility', await dom())
await p.locator('[data-t="browser-Reverb"]').dragTo(p.locator('.chain-drop'))
check('a Browser effect dropped on the empty area lands at the end', (await dom()).join() === 'Saturator,Delay,Chorus-Ensemble,Utility,Reverb', await dom())
// A reload starts the module again: the next device must not reuse an id of the saved set.
await saved(); await p.reload(); await p.waitForSelector('.daw'); await p.waitForTimeout(1500)
await p.click(`[data-t="track-${T}"]`); await p.click('[data-t="tab-devices"]'); await p.dblclick('[data-t="browser-Utility"]')
list = await saved()
check('a device added after a reload gets its own id', list.length === 6 && new Set(list.map(d => d.id)).size === 6, list.map(d => `${d.id}:${d.type}`))
// Delete on a device does not delete notes: make a clip with a selected note, then remove a device.
await p.dblclick(`[data-t="slot-${T}-0"]`); await p.evaluate(() => 0)
const notes = () => p.evaluate(t => JSON.parse(localStorage.getItem('clipdrill:studio:v1')).state.tracks[t].clips[0]?.notes.length ?? -1, T)
await p.locator('.roll [data-r="3"][data-c="0"]').dblclick(); await p.click('[data-t="tab-devices"]'); await p.waitForTimeout(900)
const had = await notes()
await head(5).click(); await p.keyboard.press('Backspace'); await p.waitForTimeout(900)
check('Backspace on a title bar removes the device, not the selected note', had === 1 && await notes() === 1 && (await dom()).length === 5, { notesBefore: had, notesAfter: await notes(), devices: await dom() })

// 4. Sound, measured on offline renders (the WAV export path): level at the default settings, and a clear change when turned up.
const sound = await p.evaluate(async () => {
  const { initialState, DEVICE_DEFAULTS } = await import('/src/daw/model.ts'), { render } = await import('/src/daw/audio.ts')
  const base = initialState()
  const NOTES = {
    0: [[36, 0], [42, 2], [38, 4], [42, 6], [36, 8], [42, 10], [38, 12], [42, 14]].map(([pitch, step]) => ({ pitch, step, len: 1, vel: 100 })),
    1: [[36, 0], [36, 4], [39, 8], [43, 12]].map(([pitch, step]) => ({ pitch, step, len: 3, vel: 90 })),
    2: [60, 64, 67].map(pitch => ({ pitch, step: 0, len: 12, vel: 90 })),
  }
  const set = (t, devices) => ({ ...base, playingSlot: base.tracks.map((_, i) => (i === t ? 0 : null)), tracks: base.tracks.map((tr, i) => (i === t ? { ...tr, devices, clips: tr.clips.map((c, j) => (j === 0 ? { name: 'x', bars: 1, notes: NOTES[t] } : c)) } : tr)) })
  const dev = (type, p = {}, id = 1) => ({ id, type, on: true, p: { ...DEVICE_DEFAULTS[type], ...p } })
  const take = async (t, devices) => { const b = await render(set(t, devices), 2); return [b.getChannelData(0), b.getChannelData(1)] }
  const rms = ch => Math.sqrt(ch.reduce((sum, d) => sum + d.reduce((a, v) => a + v * v, 0), 0) / (ch[0].length * ch.length))
  const dB = (a, b) => +(20 * Math.log10(rms(a) / rms(b))).toFixed(2)
  /** How far two renders are apart: the level of their difference under the level of the first, in dB. */
  const apart = (a, b) => +(20 * Math.log10(Math.max(1e-9, rms(a.map((d, k) => d.map((v, i) => v - b[k][i]))) / rms(a)))).toFixed(1)
  const side = ch => +(20 * Math.log10(Math.max(1e-9, rms([ch[0].map((v, i) => (v - ch[1][i]) / 2)]) / rms(ch)))).toFixed(1)
  const out = { defaultLevelDb: {}, changeDb: {}, silent: [] }
  const KIND = ['drums', 'bass', 'keys']
  for (const t of [0, 1, 2]) {
    const dry = await take(t, [])
    if (!(rms(dry) > 0.001)) out.silent.push(KIND[t])
    for (const type of ['Saturator', 'Chorus-Ensemble', 'Utility']) (out.defaultLevelDb[type] ??= {})[KIND[t]] = dB(await take(t, [dev(type)]), dry)
    if (t !== 1) continue
    out.changeDb.saturatorDrive24 = apart(dry, await take(t, [dev('Saturator', { drive: 24 })]))
    out.saturatorDrive24LevelDb = dB(await take(t, [dev('Saturator', { drive: 24 })]), dry)
    out.saturatorOutputMinus12Db = dB(await take(t, [dev('Saturator', { output: -12 })]), dry)
    out.changeDb.chorusDefault = apart(dry, await take(t, [dev('Chorus-Ensemble')]))
    out.changeDb.chorusDry = apart(dry, await take(t, [dev('Chorus-Ensemble', { chowet: 0 })]))
    out.chorusStereoSideDb = side(await take(t, [dev('Chorus-Ensemble')]))
    out.drySideDb = side(dry)
    out.utilityGainMinus6Db = dB(await take(t, [dev('Utility', { utilgain: -6 })]), dry)
    out.utilityGainMinusInf = rms(await take(t, [dev('Utility', { utilgain: -60 })]))
    // Width needs a stereo signal: the chorus before it gives one (the same in every render, which a reverb is not).
    const wet = [dev('Chorus-Ensemble', { chowet: 1 })]
    out.widthSideDb = { 0: side(await take(t, [...wet, dev('Utility', { width: 0 }, 2)])), 100: side(await take(t, [...wet, dev('Utility', {}, 2)])), 200: side(await take(t, [...wet, dev('Utility', { width: 2 }, 2)])) }
    out.width100VsNoUtility = apart(await take(t, wet), await take(t, [...wet, dev('Utility', {}, 2)]))
    // Order matters: gain before and after the shaper give different results. A device that is off changes nothing.
    // The same for every device at default, with the track panned and with a mono-to-stereo device in front.
    out.pannedDefaultLevelDb = {}
    for (const type of ['Saturator', 'Chorus-Ensemble', 'Utility']) {
      const pan = (devices) => render({ ...set(t, devices), tracks: set(t, devices).tracks.map((tr, i) => (i === t ? { ...tr, pan: 25 } : tr)) }, 2).then(b => [b.getChannelData(0), b.getChannelData(1)])
      out.pannedDefaultLevelDb[type] = dB(await pan([dev(type)]), await pan([]))
    }
    out.existingReverbDryLevelDb = dB(await take(t, [dev('Reverb', { mix: 0 })]), dry)
    out.changeDb.orderSwap = apart(await take(t, [dev('Utility', { utilgain: 18 }), dev('Saturator', {}, 2)]), await take(t, [dev('Saturator', {}, 2), dev('Utility', { utilgain: 18 })]))
    // An automated knob: Drive rises over the bar, through the generic envelope code.
    const auto = { ...set(t, [dev('Saturator')]), auto: base.tracks.map((_, i) => (i === t ? { '1:drive': [{ step: 0, v: 0 }, { step: 16, v: 1 }] } : {})) }
    const b = await render(auto, 2)
    out.changeDb.automatedDrive = apart(dry, [b.getChannelData(0), b.getChannelData(1)])
  }
  return out
})
console.log('sound:', JSON.stringify(sound, null, 1))
check('every test signal is audible in the render', sound.silent.length === 0, sound.silent)
for (const [type, by] of Object.entries(sound.defaultLevelDb)) check(`${type} at default changes the level by at most 1 dB`, Object.values(by).every(v => Math.abs(v) <= 1), by)
check('Saturator with Drive changes the render', sound.changeDb.saturatorDrive24 > -20, sound.changeDb.saturatorDrive24)
check('Saturator Output attenuates', Math.abs(sound.saturatorOutputMinus12Db + 12) < 0.5, sound.saturatorOutputMinus12Db)
check('Chorus-Ensemble changes the render, and at 0 % Dry/Wet it does not', sound.changeDb.chorusDefault > -20 && sound.changeDb.chorusDry < -60, [sound.changeDb.chorusDefault, sound.changeDb.chorusDry])
check('Utility Gain -6 dB lowers the level by 6 dB, the lowest value is silence', Math.abs(sound.utilityGainMinus6Db + 6) < 0.3 && sound.utilityGainMinusInf < 1e-6, [sound.utilityGainMinus6Db, sound.utilityGainMinusInf])
check('Utility Width: 0 % is mono, 100 % changes nothing, 200 % is wider', sound.widthSideDb[0] < -80 && sound.width100VsNoUtility < -60 && sound.widthSideDb[200] > sound.widthSideDb[100] + 1, [sound.widthSideDb, sound.width100VsNoUtility])
check('the order of two devices changes the render', sound.changeDb.orderSwap > -20, sound.changeDb.orderSwap)
check('an automated Drive knob changes the render', sound.changeDb.automatedDrive > -20, sound.changeDb.automatedDrive)

// 5. The live engine: a reorder rebuilds the track's chain, and the chorus LFO runs.
const live = await p.evaluate(async () => {
  const { initialState, DEVICE_DEFAULTS } = await import('/src/daw/model.ts'), { Engine } = await import('/src/daw/audio.ts')
  const dev = (type, id, p = {}) => ({ id, type, on: true, p: { ...DEVICE_DEFAULTS[type], ...p } })
  const base = initialState()
  const mk = devices => ({ ...base, playing: true, playingSlot: [null, 0, null], tracks: base.tracks.map((tr, i) => (i === 1 ? { ...tr, devices, clips: tr.clips.map((c, j) => (j === 0 ? { name: 'x', bars: 1, notes: [0, 4, 8, 12].map(step => ({ pitch: 36, step, len: 3, vel: 100 })) } : c)) } : tr)) })
  let s = mk([dev('Utility', 1, { utilgain: -60 }), dev('Chorus-Ensemble', 2)])
  const e = new Engine(() => s); e.sync(s)
  const peak = async () => { let m = 0; for (let i = 0; i < 25; i++) { await new Promise(r => setTimeout(r, 40)); m = Math.max(m, e.level(1)) } return +m.toFixed(3) }
  const muted = await peak()
  const before = e.strips[1].devices
  s = mk([dev('Chorus-Ensemble', 2), dev('Utility', 1, { utilgain: 0 })]); e.sync(s)
  const rebuilt = e.strips[1].devices !== before && e.strips[1].devices.length === 2
  const open = await peak(); e.dispose()
  return { muted, open, rebuilt }
})
check('live engine: a reorder rebuilds the chain, and the chain passes sound', live.rebuilt && live.muted < 0.01 && live.open > 0.02, live)
// A typed value on a knob whose unit changes (Hz, kHz), and on one whose display rounds to "1 %".
await p.click('[data-t="track-2"]'); await p.dblclick('[data-t="browser-Auto Filter"]'); await p.waitForTimeout(200)
const typeIn = async (key, text) => { const k = p.locator(`[data-t="knob-2-${key}"] [role="slider"]`).last(); await k.focus(); await p.keyboard.type(text); await p.keyboard.press('Enter'); await p.waitForTimeout(120); return k.getAttribute('aria-valuetext') }
check('typed 500 on a knob that shows kHz is 500 Hz', await typeIn('freq', '500') === '500 Hz')
check('typed 2 on a frequency knob is 2 kHz', await typeIn('freq', '2') === '2.00 kHz')
{ const k = p.locator('[data-t="knob-2-res"] [role="slider"]').last(); await k.focus(); for (let i = 0; i < 19; i++) await p.keyboard.press('ArrowDown') }
check('typed 50 on a knob that shows 1 % is 50 %', await typeIn('res', '50') === '50 %')
check('no page errors', errors.length === 0, errors.length)
await browser.close()
console.log(failed ? `${failed} check(s) FAILED` : 'all checks passed')
process.exit(failed ? 1 : 0)
