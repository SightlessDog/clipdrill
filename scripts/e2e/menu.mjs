// The context menus of the simulator in the Studio: each one opens on a right-click, its entries do what their
// shortcuts do, and the keyboard belongs to the menu while it is open. Needs the dev server (PORT, default 5199).
// Usage: PORT=5199 node menu.mjs. Exits with 1 when a check fails.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell', args: ['--autoplay-policy=no-user-gesture-required'] })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
let failed = 0
p.setDefaultTimeout(4000); p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); failed++ })
// Was the browser's own menu held back? The last contextmenu event tells.
await p.addInitScript(() => window.addEventListener('contextmenu', e => { window.__held = e.defaultPrevented }))
const ok = (name, v, detail = '') => { console.log(v ? 'ok  ' : 'FAIL', name, v || detail === '' ? '' : '| ' + JSON.stringify(detail)); if (!v) failed++ }
const base = `http://localhost:${process.env.PORT ?? 5199}/`
const MOD = process.platform === 'darwin' ? '⌘' : 'Ctrl'
const key = async k => { await p.keyboard.press(k); await p.waitForTimeout(120) }
const t = id => `[data-t="${id}"]`
const ITEM = '[role="menu"] [role="menuitem"]'
/** Right-click a target. The menu must then be inside the viewport. */
let inside = true
const rc = async id => {
  await p.click(t(id), { button: 'right' }); await p.waitForTimeout(120)
  const b = await p.locator('[role="menu"]').boundingBox().catch(() => null)
  if (b && (b.x < 0 || b.y < 0 || b.x + b.width > 1440 || b.y + b.height > 900)) inside = false
}
/** The open menu as "Label [keys]|…"; a disabled entry ends with *. Empty when no menu is open. */
const menu = () => p.$$eval(ITEM, l => l.map(e => e.querySelector('span').textContent + (e.querySelector('kbd') ? ` [${e.querySelector('kbd').textContent}]` : '') + (e.getAttribute('aria-disabled') === 'true' ? '*' : '')).join('|'))
const pick = async label => { await p.locator(ITEM, { has: p.locator(`span:text-is("${label}")`) }).click(); await p.waitForTimeout(120) }
const open = () => p.locator('[role="menu"]').count()
const focusT = () => p.evaluate(() => document.activeElement?.dataset?.t ?? document.activeElement?.closest('[data-t]')?.dataset.t ?? '')
const has = (id, cls) => p.$eval(t(id), (e, c) => e.classList.contains(c), cls)
const playing = () => has('play', 'on')
const clips = () => p.$$eval('.slot.clip', l => l.map(c => c.dataset.t.slice(5)).sort().join(' '))
const notes = () => p.$$eval('.roll .cell.start', l => l.map(c => c.dataset.t.slice(5)).sort().join(' '))
const picked = () => p.$$eval('.roll .cell.start.picked', l => l.map(c => c.dataset.t.slice(5)).sort().join(' '))
const markAt = () => p.$eval(t('note-mark'), e => [...e.parentElement.querySelectorAll('.roll-num')].indexOf(e))

await p.goto(base + '#/studio'); await p.evaluate(() => localStorage.clear()); await p.goto(base + '#/learn'); await p.goto(base + '#/studio')
await p.waitForSelector('.daw')

// 1. An empty slot: the menu, its roles, and the keyboard while it is open.
await rc('slot-0-0')
ok('empty slot: Insert MIDI Clip and Paste (disabled, nothing copied)', await menu() === `Insert MIDI Clip [${MOD} ⇧ M]|Paste [${MOD} V]*`, await menu())
ok('the right-click selected the slot first', await has('slot-0-0', 'sel'))
ok('the browser menu is held back there', await p.evaluate(() => window.__held) === true)
ok('role menu holds the focus on its first entry', await p.evaluate(() => document.activeElement?.getAttribute('role') === 'menuitem' && !!document.activeElement.closest('[role="menu"]')))
await key('Space'); ok('Space activates the entry and does not start playback', !(await playing()) && await clips() === '0-0' && await open() === 0, await clips())
await rc('slot-0-0'); await key('Delete'); await key('Backspace'); await key('Tab')
ok('Delete and Tab do nothing behind an open menu', await clips() === '0-0' && await p.locator('.session').count() === 1)
await p.click(t('slot-0-0')); await rc('slot-0-0'); await key('Escape')
ok('Escape closes it and focus is back on the slot', await open() === 0 && await focusT() === 'slot-0-0', await focusT())
await key('Space'); ok('after that Space plays again', await playing()); await key('Space')
await rc('scene-0'); ok('a place without a menu keeps the browser menu', await open() === 0 && await p.evaluate(() => window.__held) === false)
await key('Escape')

// 2. Left click and double-click on a slot work as before; a press outside closes the menu.
await rc('slot-0-0'); await p.click(t('slot-1-1')); ok('a press outside closes the menu, and the click still selects', await open() === 0 && await has('slot-1-1', 'sel'))
await p.dblclick(t('slot-1-1')); ok('a double-click still makes a clip', await clips() === '0-0 1-1' && await open() === 0)
await p.dblclick(t('slot-0-0')); ok('a double-click on a clip still opens it', await p.getAttribute(t('tab-clip'), 'aria-selected') === 'true' && await p.locator('.roll').count() === 1)

// 3. A filled slot, entry by entry.
await rc('slot-1-1')
ok('filled slot: six entries with their shortcuts', await menu() === `Launch [Enter]|Cut [${MOD} X]|Copy [${MOD} C]|Duplicate [${MOD} D]|Delete [Delete]|Rename [${MOD} R]`, await menu())
await pick('Launch'); ok('Launch plays the clip', await playing() && await has('slot-1-1', 'playing'))
await p.click(t('stop')); await p.click(t('stop-all'))
await rc('slot-1-1'); await pick('Copy'); await rc('slot-1-3')
ok('after Copy, Paste is enabled on an empty slot', await menu() === `Insert MIDI Clip [${MOD} ⇧ M]|Paste [${MOD} V]`, await menu())
await pick('Paste'); ok('Paste fills the slot', await clips() === '0-0 1-1 1-3')
await rc('slot-1-3'); await pick('Cut'); ok('Cut empties the slot', await clips() === '0-0 1-1')
await p.click(t('slot-1-5')); await key(process.platform === 'darwin' ? 'Meta+v' : 'Control+v'); ok('the shortcut pastes what the menu cut: one clipboard', await clips() === '0-0 1-1 1-5')
await rc('slot-1-5'); await pick('Duplicate'); ok('Duplicate copies into the next free slot below', await clips() === '0-0 1-1 1-5 1-6')
await rc('slot-1-6'); await pick('Delete'); ok('Delete removes the clip', await clips() === '0-0 1-1 1-5')
await p.dblclick(t('slot-1-7')); await rc('slot-1-7'); ok('Duplicate is disabled on the last slot', /Duplicate \[.+\]\*/.test(await menu()), await menu())
await pick('Rename'); await p.waitForTimeout(150); ok('Rename puts the cursor in the Name field', await focusT() === 'clip-name', await focusT())
await key('Escape')

// 4. Keyboard only: Shift+F10 on the focused slot, arrows, Enter, Escape.
await p.click(t('slot-2-0')); await key('Shift+F10')
ok('Shift+F10 opens the menu of the focused slot', await menu() === `Insert MIDI Clip [${MOD} ⇧ M]|Paste [${MOD} V]`, await menu())
const label = () => p.evaluate(() => document.activeElement?.querySelector('span')?.textContent ?? '')
await key('ArrowDown'); const down = await label(); await key('ArrowDown'); const wrap = await label(); await key('ArrowUp'); const up = await label()
ok('Down and Up move through the entries and wrap', down === 'Paste' && wrap === 'Insert MIDI Clip' && up === 'Paste', [down, wrap, up])
await key('ArrowUp'); await key('Enter'); ok('Enter activates: a clip is made', (await clips()).includes('2-0') && await focusT() === 'slot-2-0', await focusT())
await key('ContextMenu'); ok('the Menu key opens it too', (await menu()).startsWith('Launch'), await menu())
await key('ArrowDown'); await key('ArrowDown'); await key('ArrowDown'); await key('ArrowDown'); await key('Enter'); ok('fifth entry by keyboard: Delete', !(await clips()).includes('2-0'))

// 5. Track title.
await rc('track-1')
ok('track title: Solo, Deactivate, Delete (disabled on a course track)', await menu() === 'Solo [S]|Deactivate [0]|Delete [Delete]*', await menu())
ok('the track is selected', await has('track-1', 'sel'))
await pick('Solo'); ok('Solo solos the track', await has('solo-1', 'on'))
await key('s'); ok('and S takes it off again', !(await has('solo-1', 'on')))
await rc('track-1'); await pick('Deactivate'); ok('Deactivate mutes the track', !(await has('activator-1', 'on')))
await rc('track-1'); ok('then the entry reads Activate', (await menu()).includes('Activate [0]'), await menu()); await pick('Activate'); ok('Activate brings it back', await has('activator-1', 'on'))
await p.click(t('cat-Instruments')); await p.dblclick('.browser li >> nth=0'); await p.waitForTimeout(200)
ok('a fourth track was added', await p.locator(t('track-3')).count() === 1)
await rc('track-3'); ok('Delete is enabled on an added track', (await menu()).endsWith('|Delete [Delete]'), await menu())
await pick('Delete'); ok('Delete removes the track', await p.locator(t('track-3')).count() === 0)
await p.click(t('cat-Audio Effects'))

// 6. Note editor.
await p.dblclick(t('slot-0-0')); await p.dblclick(t('cell-36-0')); await p.dblclick(t('cell-36-4')); await p.click(t('cell-42-12'))
ok('two notes, none selected', await notes() === '36-0 36-4' && await picked() === '')
await rc('cell-42-2')
ok('grid, nothing selected or copied: only Select All is enabled', await menu() === `Cut [${MOD} X]*|Copy [${MOD} C]*|Paste [${MOD} V]*|Delete [Delete]*|Select All [${MOD} A]`, await menu())
ok('the insert marker went to the pointer', await markAt() === 2)
await key('Escape')
await rc('cell-36-0')
ok('on a note: the note is selected, Cut, Copy and Delete are enabled', await picked() === '36-0' && await menu() === `Cut [${MOD} X]|Copy [${MOD} C]|Paste [${MOD} V]*|Delete [Delete]|Select All [${MOD} A]`, await menu())
await key('Delete'); ok('the Delete key does not delete the note behind the menu', await notes() === '36-0 36-4')
await pick('Copy'); await rc('cell-42-8'); await pick('Paste'); ok('Paste puts the copy at the insert marker', await notes() === '36-0 36-4 36-8', await notes())
await rc('cell-42-2'); await pick('Select All'); ok('Select All selects every note', await picked() === '36-0 36-4 36-8')
await rc('cell-36-4'); ok('a right-click on a selected note keeps the selection', await picked() === '36-0 36-4 36-8')
await pick('Delete'); ok('Delete removes the selected notes', await notes() === '')
await p.dblclick(t('cell-38-0')); await rc('cell-38-0'); await pick('Cut'); ok('Cut removes the note', await notes() === '')
await rc('cell-38-6'); await pick('Paste'); ok('and Paste brings it back at the marker', await notes() === '38-6', await notes())
ok('focus is back in the note editor', (await focusT()).startsWith('cell-'), await focusT())

// 7. Device title bar.
await p.click(t('track-1')); await p.click(t('tab-devices')); await p.dblclick(t('browser-Saturator'))
const devices = () => p.locator('.chain section[data-dev]').evaluateAll(els => els.map(e => e.getAttribute('aria-label') + (e.classList.contains('off') ? ':off' : '')).join())
await rc('device-head-1-0')
ok('device title bar: Deactivate, Duplicate, Delete', await menu() === `Deactivate|Duplicate [${MOD} D]|Delete [Delete]`, await menu())
await key('Escape'); ok('Escape leaves the title bar focused: the device is selected', await focusT() === 'device-head-1-0', await focusT())
await rc('device-head-1-0'); await pick('Deactivate'); ok('Deactivate switches the device off', await devices() === 'Saturator:off', await devices())
await rc('device-head-1-0'); ok('then the entry reads Activate', (await menu()).startsWith('Activate|')); await pick('Activate'); ok('Activate switches it on', await devices() === 'Saturator')
await rc('device-head-1-0'); await pick('Duplicate'); await p.waitForTimeout(100)
ok('Duplicate puts a copy after it and selects the copy', await devices() === 'Saturator,Saturator' && await focusT() === 'device-head-1-1', await focusT())
await rc('device-head-1-1'); await pick('Delete'); ok('Delete removes the device', await devices() === 'Saturator')
for (let i = 0; i < 7; i++) await key(process.platform === 'darwin' ? 'Meta+d' : 'Control+d')
await rc('device-head-1-0'); ok('Duplicate is disabled on a full chain', (await p.locator('.chain section[data-dev]').count()) === 8 && /Duplicate \[.+\]\*/.test(await menu()), await menu())
await key('Escape')

// 8. Knob and fader.
const drive = p.locator(`${t('knob-1-drive')} [role="slider"] >> nth=0`)
await drive.focus(); for (let i = 0; i < 5; i++) await key('ArrowUp')
const turned = +(await drive.getAttribute('aria-valuenow'))
await p.click(`${t('knob-1-drive')} >> nth=0`, { button: 'right' }); await p.waitForTimeout(120)
ok('knob: Return to Default', await menu() === 'Return to Default [Delete]', await menu())
await pick('Return to Default'); ok('it resets the knob', turned > 0 && +(await drive.getAttribute('aria-valuenow')) === 0, turned)
ok('focus is back on the knob', await drive.evaluate(el => el === document.activeElement))
const fader = p.locator(`${t('fader-1')} input`)
await fader.focus(); for (let i = 0; i < 5; i++) await key('ArrowDown')
const moved = +(await fader.inputValue())
await rc('fader-1'); ok('fader: Return to Default', await menu() === 'Return to Default', await menu())
await pick('Return to Default'); ok('it resets the fader to 0 dB', moved < 0 && +(await fader.inputValue()) === 0, moved)

// 9. Arrangement clip: record one bar of a Session clip, then duplicate and delete it.
await p.click(t('arr-rec')); await p.click(t('launch-0-0')); await p.waitForTimeout(900); await p.click(t('stop')); await p.click(t('arr-rec'))
await p.click(t('slot-0-0')); await key('Tab')
const blocks = () => p.locator('.arr-clip').count()
ok('the Arrangement holds one clip', await blocks() === 1, await blocks())
await rc('arr-clip-0-0')
ok('Arrangement clip: Duplicate and Delete', await menu() === `Duplicate [${MOD} D]|Delete [Delete]`, await menu())
ok('the clip is selected', await has('arr-clip-0-0', 'sel'))
await pick('Duplicate'); ok('Duplicate adds a copy', await blocks() === 2)
await rc('arr-clip-0-0'); await pick('Delete'); ok('Delete removes the clip', await blocks() === 1)
await rc('arr-track-1'); ok('a track name in the Arrangement has the track menu', await menu() === 'Solo [S]|Deactivate [0]|Delete [Delete]*', await menu())
await key('Escape'); await key('Tab')

ok('every menu stayed inside the viewport', inside)
await p.click('button:has-text("Keys")'); ok('the Keys sheet lists the context menu', await p.locator('.sheet-row:has-text("Context menu")').count() >= 1)

await browser.close()
console.log(failed ? `${failed} FAILED` : 'all ok')
process.exit(failed ? 1 : 0)
