// Undo/redo, the clipboard and the focus keys in the Studio. Needs the dev server (PORT, default 5199). Usage: node edit.mjs
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
let failed = 0
p.setDefaultTimeout(4000); p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); failed++ })
// The confirm dialog is part of the page (src/ui.tsx): confirm it as soon as it shows.
await p.addInitScript(() => new MutationObserver(() => document.querySelector('[data-t="ask-yes"]')?.click()).observe(document, { childList: true, subtree: true }))
const ok = (name, v) => { console.log(v ? 'ok  ' : 'FAIL', name); if (!v) failed++ }
const base = `http://localhost:${process.env.PORT ?? 5199}/`
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control'
const key = async k => { await p.keyboard.press(k); await p.waitForTimeout(120) }
const t = id => `[data-t="${id}"]`
// Where the notes of the open clip start, as "pitch-step", and which of them are selected.
const notes = () => p.$$eval('.roll .cell.start', l => l.map(c => c.dataset.t.slice(5)).sort().join(' '))
const picked = () => p.$$eval('.roll .cell.start.picked', l => l.map(c => c.dataset.t.slice(5)).sort().join(' '))
const can = async id => !(await p.isDisabled(t(id)))
const focus = () => p.evaluate(() => { const a = document.activeElement; return { t: a?.dataset?.t ?? '', zone: a?.closest('.roll') ? 'clip' : a?.closest('.chain, [role=tablist]') ? 'devices' : a?.closest('.browser') ? 'browser' : a?.closest('.ctl') ? 'bar' : 'main', ring: a?.matches(':focus-visible') ?? false } })

await p.goto(base + '#/studio'); await p.evaluate(() => localStorage.clear()); await p.goto(base + '#/learn'); await p.goto(base + '#/studio')
await p.waitForSelector('.daw')
ok('a fresh set has nothing to undo or redo', !(await can('undo')) && !(await can('redo')))

// 1. Draw notes, undo, redo: by key and by button.
await p.dblclick(t('slot-0-0')); await p.dblclick(t('cell-36-0')); await p.dblclick(t('cell-36-4'))
ok('two notes drawn', await notes() === '36-0 36-4')
await key(`${MOD}+z`); ok('Cmd/Ctrl+Z takes back the last note', await notes() === '36-0' && await can('redo'))
await key(`${MOD}+z`); ok('again: the first note', await notes() === '')
await key(`${MOD}+Shift+z`); ok('Cmd/Ctrl+Shift+Z brings one back', await notes() === '36-0')
await key('Control+y'); ok('Ctrl+Y brings the other back', await notes() === '36-0 36-4' && !(await can('redo')))
await p.click(t('undo')); ok('the Undo button', await notes() === '36-0')
await p.click(t('redo')); ok('the Redo button', await notes() === '36-0 36-4')
ok('the buttons say where the command is in Live', /In Live: Edit menu/.test(await p.getAttribute(t('undo'), 'title')) && /In Live: Edit menu/.test(await p.getAttribute(t('redo'), 'title')))

// 2. Copy and paste notes: the paste starts at the insert marker, which a click in the grid sets.
await p.click(t('cell-36-0')); await key(`${MOD}+a`); await key(`${MOD}+c`)
await p.click(t('cell-42-8'))
ok('a click in the grid sets the insert marker and deselects', await p.$eval(t('note-mark'), e => [...e.parentElement.querySelectorAll('.roll-num')].indexOf(e)) === 8 && await picked() === '')
await key(`${MOD}+v`)
ok('paste puts the notes at the marker and selects them', await notes() === '36-0 36-12 36-4 36-8' && await picked() === '36-12 36-8')
await key(`${MOD}+z`); ok('one undo removes the whole paste', await notes() === '36-0 36-4')
await key(`${MOD}+Shift+z`); ok('redo pastes again', await notes() === '36-0 36-12 36-4 36-8')

// 3. One drag is one undo step: drag the two pasted notes three steps to the right, cell by cell.
await p.click(t('cell-36-8')); await p.keyboard.down('Shift'); await p.click(t('cell-36-12')); await p.keyboard.up('Shift')
const mid = async id => { const b = await p.locator(t(id)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
await p.mouse.move(...await mid('cell-36-8')); await p.mouse.down()
for (const c of [9, 10, 11]) await p.mouse.move(...await mid(`cell-36-${c}`), { steps: 3 })
await p.mouse.up(); await p.waitForTimeout(120)
ok('the drag moved both notes', await notes() === '36-0 36-11 36-15 36-4')
await key(`${MOD}+z`); ok('one undo takes back the whole drag', await notes() === '36-0 36-12 36-4 36-8')
await key(`${MOD}+z`); ok('the next undo is the paste, not a part of the drag', await notes() === '36-0 36-4')
// Cut is copy and delete; the cut notes paste back.
await p.click(t('cell-36-4')); await key(`${MOD}+x`); ok('cut removes the selected note', await notes() === '36-0')
await p.click(t('cell-42-10')); await key(`${MOD}+v`); ok('and it pastes at the marker', await notes() === '36-0 36-10')

// 4. Copy, cut and paste a clip in the Session grid.
const clips = () => p.$$eval('.slot.clip', l => l.map(c => c.dataset.t.slice(5)).sort().join(' '))
await p.click(t('slot-0-0')); await key(`${MOD}+c`)
await key(`${MOD}+v`); ok('a filled slot refuses the paste', await clips() === '0-0')
await p.click(t('slot-0-2')); await key(`${MOD}+v`); ok('paste fills the selected empty slot', await clips() === '0-0 0-2' && await notes() === '36-0 36-10')
await key(`${MOD}+z`); ok('undo removes the pasted clip', await clips() === '0-0')
await key(`${MOD}+Shift+z`); ok('redo puts it back', await clips() === '0-0 0-2')
await p.click(t('slot-0-2')); await key(`${MOD}+x`); ok('cut empties the slot', await clips() === '0-0')
await key('ArrowDown'); await key(`${MOD}+v`); ok('the cut clip pastes one slot down', await clips() === '0-0 0-3')

// 5. Focus keys: Alt/Option + 0 to 5.
await key('Alt+Digit0'); let f = await focus(); ok('Alt+0: Control Bar', f.zone === 'bar' && f.ring)
await key('Alt+Digit1'); f = await focus(); ok('Alt+1: Session View, on the selected slot', f.t === 'slot-0-3' && f.ring)
await key('Alt+Digit2'); f = await focus(); ok('Alt+2: Arrangement View', await p.locator('.arrangement').count() === 1 && f.t === 'arr-track-0' && f.ring)
await key('Alt+Digit1'); f = await focus(); ok('Alt+1 shows the Session View again', await p.locator('.session').count() === 1 && f.t === 'slot-0-3')
await key('Alt+Digit3'); f = await focus(); ok('Alt+3: Clip View', f.zone === 'clip' && f.ring)
await key('ArrowRight'); await key('ArrowRight'); ok('arrows move the insert marker there', await p.$eval(t('note-mark'), e => [...e.parentElement.querySelectorAll('.roll-num')].indexOf(e)) === 2)
await key('Home'); ok('Home moves it to the start', await p.$eval(t('note-mark'), e => [...e.parentElement.querySelectorAll('.roll-num')].indexOf(e)) === 0)
await key('Alt+Digit4'); f = await focus(); ok('Alt+4: Device View', f.zone === 'devices' && await p.getAttribute(t('tab-devices'), 'aria-selected') === 'true')
await key('Alt+Digit5'); f = await focus(); ok('Alt+5: Browser', f.zone === 'browser' && f.ring)
await key('Alt+Digit1')

// 6. Track keys: S solos the selected track, 0 deactivates a track whose title is selected, Home jumps to the first track.
const on = id => p.$eval(t(id), e => e.classList.contains('on'))
await key('s'); ok('S solos the selected track', await on('solo-0'))
await key('s'); ok('S again takes the solo off', !(await on('solo-0')))
await p.click(t('track-1')); await key('0'); ok('0 on a track title deactivates the track', !(await on('activator-1')) && await on('activator-0'))
await key(`${MOD}+z`); ok('and undo activates it again', await on('activator-1'))
await p.click(t('slot-2-3')); await key('Home'); ok('Home: first track of the scene', await p.$eval(t('slot-0-3'), e => e.classList.contains('sel')))

// 7. A set from outside starts a new history.
ok('there is something to undo', await can('undo'))
await p.click('button:has-text("New set")'); await p.waitForTimeout(200)
ok('New set clears the undo history', await clips() === '' && !(await can('undo')) && !(await can('redo')))

// Two actions in one render (a click on a bar of the Arrangement sets the marker and starts playback) keep the history.
await p.dblclick(t('slot-0-0')); await p.dblclick(t('cell-36-0')); await key('Tab'); await p.click(t('arr-bar-2')); await p.waitForTimeout(200)
ok('a click on an Arrangement bar keeps the undo history', await can('undo'))
await key('Space'); await key('Tab')

// Delete on a selected track title deletes the track; on one of the course's three tracks it does nothing, and never deletes a clip.
const tracks = () => p.locator('.session .track-head[data-t^="track-"]').count()
await p.click(t('cat-Instruments')); await p.dblclick(t('browser-Synth')); await p.waitForTimeout(150)
const before = await tracks()
await p.click(t('track-3')); await key('Delete')
ok('Delete on the selected title of an added track deletes the track', before === 4 && await tracks() === 3)
await key(`${MOD}+z`)
ok('and undo brings the track back', await tracks() === 4)
await p.click(t('slot-0-0')); await p.click(t('track-0')); await key('Delete')
ok('Delete on the title of a course track keeps the track and its clip', await tracks() === 4 && await p.locator(t('slot-0-0') + '.clip').count() === 1)

await browser.close()
console.log(failed ? `${failed} FAILED` : 'all ok')
process.exit(failed ? 1 : 0)
