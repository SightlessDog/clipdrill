// The Arrangement Loop in the Studio: the Loop switch, the loop brace, Loop Selection, and playback at the seam.
// Needs a freshly started dev server (PORT, default 5199). Usage: node loop.mjs. It cannot hear: it reads positions and counts scheduled notes.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell', args: ['--autoplay-policy=no-user-gesture-required'] })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
let failed = 0
p.setDefaultTimeout(4000); p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); failed++ })
const ok = (name, v, info = '') => { console.log(v ? 'ok  ' : 'FAIL', name, v ? '' : info); if (!v) failed++ }
const base = `http://localhost:${process.env.PORT ?? 5199}/`
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control'
const key = async k => { await p.keyboard.press(k); await p.waitForTimeout(120) }
const t = id => `[data-t="${id}"]`
const box = id => p.locator(t(id)).boundingBox()
const near = (a, b) => Math.abs(a - b) < 2
/** The brace as [first bar, bars, on, selected], read from what the page shows. */
const brace = async () => {
  const el = p.locator(t('arr-loop')), m = /from bar (\d+), (\d+) bars? long, loop (on|off)/.exec(await el.getAttribute('aria-label'))
  return [+m[1], +m[2], m[3] === 'on', await el.evaluate(e => e.classList.contains('sel'))].join()
}
const pressed = id => p.getAttribute(t(id), 'aria-pressed')
const playing = () => p.$eval(t('play'), e => e.classList.contains('on'))
/** Song position in steps from the Control Bar ("Bar. Beat. Sixteenth"). */
const pos = async () => { const [b, q, s] = (await p.textContent('.lcd.pos b')).split('.').map(Number); return (b - 1) * 16 + (q - 1) * 4 + s - 1 }
const watch = async ms => { const out = []; for (const end = Date.now() + ms; Date.now() < end;) { out.push(await pos()); await p.waitForTimeout(40) } return out }
const stored = () => p.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:studio:v1') || '{}').state)

// A set saved before the loop existed: a 2-bar drum clip, four bars of it in the Arrangement, at a fast tempo.
const clip = { name: 'Beat', bars: 2, notes: [0, 31].map(step => ({ pitch: 36, step, len: 1, vel: 100 })) }
const old = {
  view: 'arrangement', tempo: 240, tracks: [{ clips: [clip] }, {}, {}],
  arr: [[{ start: 0, len: 64, clip }], [], []],
}
await p.goto(base + '#/studio'); await p.evaluate(s => { localStorage.clear(); localStorage.setItem('clipdrill:studio:v1', JSON.stringify({ name: 'Old', id: null, state: s })) }, old)
await p.reload() // the Studio reads the stored set when the page starts
await p.waitForSelector('.arrangement'); await p.waitForSelector(t('arr-clip-0-0'))
ok('a set saved without the loop fields loads: loop off, bar 1, four bars', await brace() === '1,4,false,false' && await pressed('loop') === 'false')
{
  const b = await box('arr-loop'), first = await box('arr-bar-1'), last = await box('arr-bar-4')
  ok('the brace is drawn over bars 1 to 4, above the bar numbers', near(b.x, first.x) && near(b.x + b.width, last.x + last.width) && b.y + b.height <= first.y + 1)
}

// 1. The Loop switch.
await p.click(t('loop')); ok('the Loop switch turns the loop on', await pressed('loop') === 'true' && await brace() === '1,4,true,false')
await p.click(t('loop')); ok('and off again', await pressed('loop') === 'false' && await brace() === '1,4,false,false')
ok('the switch has the name Live gives it', await p.getAttribute(t('loop'), 'aria-label') === 'Arrangement Loop')

// 2. A click selects the brace and does not start playback.
await p.click(t('arr-loop')); ok('a click selects the brace', await brace() === '1,4,false,true')
ok('and does not play from that bar', !(await playing()))

// 3. Drag the body to move, drag an end to change the length. Distances come from the bar numbers' boxes.
const barW = (await box('arr-bar-1')).width
const drag = async (id, bars) => {
  const b = await box(id), x = b.x + b.width / 2, y = b.y + b.height / 2
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + bars * barW / 2, y, { steps: 4 }); await p.mouse.move(x + bars * barW, y, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(120)
}
await drag('arr-loop', 2); ok('dragging the brace moves it by whole bars and keeps its length', await brace() === '3,4,false,true')
await drag('arr-loop-end', -2); ok('dragging the right end changes the length', await brace() === '3,2,false,true')
await drag('arr-loop-start', -1); ok('dragging the left end moves the start, the end stays', await brace() === '2,3,false,true')
await drag('arr-loop-start', 9); ok('the brace keeps at least one bar', await brace() === '4,1,false,true')
await drag('arr-loop', -9); ok('and does not go before bar 1', await brace() === '1,1,false,true')
ok('no drag started playback', !(await playing()))
{
  const b = await box('arr-loop'), first = await box('arr-bar-1')
  ok('the drawn brace follows', near(b.x, first.x) && near(b.width, first.width))
}

// 4. With the brace selected, the arrow keys act on it.
await key('ArrowRight'); ok('Right nudges it one bar later', await brace() === '2,1,false,true')
await key('ArrowLeft'); ok('Left nudges it back', await brace() === '1,1,false,true')
await key(`${MOD}+ArrowRight`); ok('Cmd/Ctrl+Right makes it one bar longer', await brace() === '1,2,false,true')
await key(`${MOD}+ArrowUp`); ok('Cmd/Ctrl+Up doubles it', await brace() === '1,4,false,true')
await key(`${MOD}+ArrowLeft`); ok('Cmd/Ctrl+Left makes it one bar shorter', await brace() === '1,3,false,true')
await key(`${MOD}+ArrowDown`); ok('three bars are not halved', await brace() === '1,3,false,true')
await key(`${MOD}+ArrowLeft`); await key('ArrowUp'); ok('Up moves it by its own length', await brace() === '3,2,false,true')
await key('ArrowDown'); await key(`${MOD}+ArrowDown`); ok('Down moves it back, Cmd/Ctrl+Down halves it', await brace() === '1,1,false,true')

// 5. Loop Selection (Cmd/Ctrl+L) on the selected clip; a selected clip takes the selection from the brace.
await p.click(t('arr-clip-0-0')); ok('selecting a clip deselects the brace', await brace() === '1,1,false,false')
await key('ArrowRight'); ok('the arrow keys leave a brace alone that is not selected', await brace() === '1,1,false,false')
await key(`${MOD}+l`); ok('Cmd/Ctrl+L puts the brace on the clip and turns the loop on', await brace() === '1,4,true,false' && await pressed('loop') === 'true')
await key(`${MOD}+l`); ok('Cmd/Ctrl+L again turns it off', await brace() === '1,4,false,false')

// 6. Undo leaves the loop alone: it is not part of the undo history.
ok('nothing so far can be undone', await p.isDisabled(t('undo')))
await key(`${MOD}+d`); ok('duplicating the clip can be undone', await p.locator('.arr-clip').count() === 2 && !(await p.isDisabled(t('undo'))))
await p.click(t('arr-loop')); await key(`${MOD}+ArrowLeft`); await key(`${MOD}+ArrowLeft`); await p.click(t('loop'))
ok('a two-bar loop at bar 1, on', await brace() === '1,2,true,true')
await key(`${MOD}+z`); ok('undo takes back the clip, not the loop', await p.locator('.arr-clip').count() === 1 && await brace() === '1,2,true,true' && await p.isDisabled(t('undo')))

// 7. Playback with the loop on: the position wraps at the end of bar 2 and stays inside, for more than three passes.
await p.click(t('arr-bar-1')); await p.waitForTimeout(150)
let seen = await watch(7500) // one pass is 2 s at 240 BPM
let wraps = seen.filter((v, i) => i && v < seen[i - 1])
ok('the position stays inside the loop', seen.every(v => v >= 0 && v < 32), `max ${Math.max(...seen)}`)
ok('it wraps at least three times, each time from the end to the start', wraps.length >= 3 && seen.every((v, i) => !i || v >= seen[i - 1] || (seen[i - 1] >= 24 && v <= 8)), JSON.stringify(seen))
{
  const head = await p.locator('.arr-head').boundingBox(), b = await box('arr-loop')
  ok('the playhead is drawn inside the brace', head && head.x >= b.x - 2 && head.x <= b.x + b.width + 2)
}
// Loop off while it plays: playback runs on past the brace.
await p.click(t('loop')); seen = await watch(2600)
ok('with the loop off the song plays through', seen.at(-1) >= 32 && seen.every((v, i) => !i || v >= seen[i - 1]), JSON.stringify(seen.slice(-5)))
await p.click(t('stop')); await p.click(t('loop'))

// 8. Playback that starts after the loop does not jump back into it.
await p.click(t('arr-bar-5')); await p.waitForTimeout(150); seen = await watch(1500)
ok('starting after the loop end plays on from there', seen.every((v, i) => v >= 64 && (!i || v >= seen[i - 1])) && seen.at(-1) > 70, JSON.stringify(seen.slice(0, 5)))
await p.click(t('stop')); await p.click(t('stop'))
// Playback that starts before the loop runs into it and then repeats it.
await p.click(t('arr-loop')); await key('ArrowUp'); ok('brace on bars 3 and 4', await brace() === '3,2,true,true')
await p.click(t('arr-bar-1')); await p.waitForTimeout(150); seen = await watch(5200)
wraps = seen.filter((v, i) => i && v < seen[i - 1])
ok('starting before the loop plays into it, then stays in it', seen[0] < 32 && seen.every(v => v < 64) && wraps.length >= 1 && seen.slice(seen.findIndex((v, i) => i && v < seen[i - 1])).every(v => v >= 32), JSON.stringify(seen))
await p.click(t('stop')); await p.click(t('stop'))

// 9. The loop is saved with the working set and comes back after a reload.
await p.waitForTimeout(1200)
const saved = await stored()
ok('the set in this browser holds the loop', saved.loop === true && saved.loopStart === 32 && saved.loopLen === 32, JSON.stringify([saved.loop, saved.loopStart, saved.loopLen]))
await p.reload(); await p.waitForSelector(t('arr-loop')); ok('and a reload brings it back', (await brace()).startsWith('3,2,true'))

// 10. The seam, on an engine of its own with the built-in sounds: every note start is recorded with its time.
// A kick is one sine oscillator, a bass note one sawtooth oscillator. Kicks sit on the first and the last step of the
// two-bar loop; a bass Session clip of four bars with one note in bar 4 runs over the looping Arrangement.
const run = async loop => p.evaluate(async loop => {
  const { initialState } = await import('/src/daw/model.ts'), { Engine, audio } = await import('/src/daw/audio.ts')
  const starts = [], real = OscillatorNode.prototype.start
  OscillatorNode.prototype.start = function (when) { starts.push({ type: this.type, t: when }); return real.call(this, when) }
  const base = initialState(), kicks = { name: 'k', bars: 2, notes: [0, 31].map(step => ({ pitch: 36, step, len: 1, vel: 100 })) }
  const bass = { name: 'b', bars: 4, notes: [{ pitch: 40, step: 48, len: 1, vel: 100 }] }
  const s = {
    ...base, tempo: 240, playing: true, loop, loopStart: 0, loopLen: 32, arr: [[{ start: 0, len: 64, clip: kicks }], [], []],
    tracks: base.tracks.map((tr, i) => (i === 1 ? { ...tr, clips: tr.clips.map((c, j) => (j === 0 ? bass : c)) } : tr)), playingSlot: [null, 0, null], over: [false, true, false],
  }
  let state = s
  // Two engines at a time can have the library instruments (audio.ts, freeBlocks): the Studio's and one more. `hold`
  // takes that place, so the engine under test plays the built-in sounds, whose oscillators are counted here.
  const hold = new Engine(() => base), e = new Engine(() => state)
  e.sync(s); await audio().resume()
  const song = []
  for (const end = performance.now() + 7300; performance.now() < end;) { await new Promise(r => setTimeout(r, 30)); song.push(e.song()) }
  state = { ...s, playing: false }; await new Promise(r => setTimeout(r, 80)); e.dispose(); hold.dispose()
  OscillatorNode.prototype.start = real
  const d = 60 / 240 / 4, t0 = Math.min(...starts.map(x => x.t))
  const at = type => starts.filter(x => x.type === type).map(x => (x.t - t0) / d)
  return { kicks: at('sine'), bass: at('sawtooth'), song: song.filter(v => v >= 0) }
}, loop)
const whole = l => l.every(v => Math.abs(v - Math.round(v)) < 1e-6)
{
  const on = await run(true), k = on.kicks.map(Math.round), passes = Math.floor((k.at(-1) + 1) / 32)
  const want = Array.from({ length: passes }, (_, i) => [i * 32, i * 32 + 31]).flat()
  ok('loop on: every note start is on the step grid of one clock', whole(on.kicks), JSON.stringify(on.kicks.slice(0, 6)))
  ok(`loop on: at the seam the last and the first kick play once each, one step apart (${passes} passes)`, passes >= 3 && JSON.stringify(k.slice(0, want.length)) === JSON.stringify(want), JSON.stringify(k))
  ok('loop on: the song position of the engine stays inside the loop', on.song.every(v => v < 32) && on.song.some((v, i) => i && v < on.song[i - 1]))
  ok('a Session clip over the looping Arrangement keeps its own four-bar loop', whole(on.bass) && on.bass.length > 0 && on.bass.every(v => Math.round(v) % 64 === 48), JSON.stringify(on.bass))
  const off = await run(false)
  ok('loop off: the four bars of the clip play once and then nothing', off.kicks.map(Math.round).join() === '0,31,32,63' && Math.max(...off.song) > 64, JSON.stringify(off.kicks))
}

await browser.close()
console.log(failed ? `${failed} FAILED` : 'all ok')
process.exit(failed ? 1 : 0)
