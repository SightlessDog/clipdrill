// Library instruments: Drums and Keys on samples (SpessaSynth), Bass on Tone.js voices. Each plays through its
// track's own chain, live and in the export. Needs a freshly started dev server on port 5199 (it loads the engine
// modules straight from it; after a hot update the page and this script would get two copies of a module).
// Usage: node sounds.mjs [chromium|firefox|webkit]   (firefox and webkit need `npx playwright-core install firefox webkit`)
import * as pw from 'playwright-core'
const which = process.argv[2] ?? 'chromium'
const browser = await pw[which].launch(which === 'chromium'
  ? { executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell', args: ['--autoplay-policy=no-user-gesture-required'] }
  : which === 'firefox' ? { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } } : {})
console.log(`browser: ${which} ${browser.version()}`)
let failed = 0
const ok = (name, v, info = '') => { console.log(v ? 'ok  ' : 'FAIL', name, info); if (!v) failed++ }
const KINDS = { drums: { track: 0, pitch: 36, add: [2, 6], more: 0, lib: 'SpessaSynth' }, keys: { track: 2, pitch: 60, add: [7, 16], more: 1.25, lib: 'SpessaSynth' }, bass: { track: 1, pitch: 36, add: [7, 16], more: 1.25, lib: 'Tone.js' } }
// `more`: how much louder three notes on one step must be than one. 0: only check that the audio changed. A snare and a hat add
// little level to a kick, and the Main limiter can even lower it (Firefox), so loudness says nothing for drums.

/** Per kind: one note at step 4 (0.5 s at 120 BPM), rendered offline and played live. `block`: the libraries' files fail to load. */
async function measure(query, block = false) {
  const p = await browser.newPage()
  const requests = []
  p.on('request', r => requests.push(r.url()))
  p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); failed++ })
  p.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') console.log('  console:', m.text().slice(0, 240)) })
  // Count the audio contexts the page makes: a library must use the engine's, not its own.
  await p.addInitScript(() => { window.__ctx = 0; const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); window.__ctx++ } } })
  if (block) await p.route(/clipdrill[^?]*\.sf2$|\/deps\/tone_build/, r => r.abort())
  await p.goto(`http://localhost:5199/${query}#/studio`); await p.waitForSelector('.daw'); await p.click('.daw')
  const r = await p.evaluate(async KINDS => {
    const { initialState } = await import('/src/daw/model.ts')
    const { render, Engine, audio } = await import('/src/daw/audio.ts')
    const loaded = [(await (await import('/src/daw/sampler.ts')).loadSampler(audio())) !== null, (await (await import('/src/daw/tonejs.ts')).loadTone(audio())) !== null]
    const base = initialState()
    const out = {}
    for (const [kind, { track, pitch, add: more }] of Object.entries(KINDS)) {
      const set = (over = {}, add = []) => ({
        ...base, tempo: 120, playingSlot: base.playingSlot.map((_, i) => (i === track ? 0 : null)),
        tracks: base.tracks.map((t, i) => (i === track ? { ...t, ...over, clips: t.clips.map((c, j) => (j === 0 ? { name: 'x', bars: 1, notes: [{ pitch, step: 4, len: 4, vel: 100 }, ...add.map(up => ({ pitch: pitch + up, step: 4, len: 4, vel: 100 }))] } : c)) } : t)),
      })
      const stats = async s => {
        const d = (await render(s, 1)).getChannelData(0)
        let peak = 0, onset = -1, sum = 0
        for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); peak = Math.max(peak, v); sum += v * v; if (onset < 0 && v > 0.003) onset = i / 44100 }
        return { peak, onset, rms: Math.sqrt(sum / d.length), head: Array.from(d.slice(22050 + 2205, 22050 + 2215)) }
      }
      const plain = await stats(set()), muted = await stats(set({ mute: true })), quiet = await stats(set({ volume: -12 })), chord = await stats(set({}, more))
      const first = set({ mute: true })
      first.tracks[track].clips[0].notes[0].step = 0
      const mutedStart = await stats(first)
      // Live: play the clip and watch the track's own meter, which sits after its devices and fader.
      const s = { ...set(), playing: true }
      const e = new Engine(() => s); e.sync(s)
      let live = 0
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 50)); e.sync(s); live = Math.max(live, e.level(track)) }
      e.dispose()
      out[kind] = { plain, muted, mutedStart, quiet, chord, live }
    }
    return { loaded, out, contexts: window.__ctx }
  }, KINDS)
  await p.close()
  return { ...r, sf: requests.some(u => /clipdrill.*\.sf2/.test(u)), worklet: requests.some(u => u.includes('spessasynth_processor')), blob: requests.filter(u => u.startsWith('blob:')).length }
}

const neu = await measure(''), old = await measure('?synth=old'), broken = await measure('', true)
ok('both libraries load, and the SoundFont and the worklet with them', neu.loaded.every(Boolean) && neu.sf && neu.worklet)
ok('the page has one audio context: no library made its own', neu.contexts === 1, `contexts ${neu.contexts}`)
ok('no worker or script from a blob: address (the CSP refuses them)', neu.blob === 0, `blob requests ${neu.blob}`)
for (const [kind, { lib, more }] of Object.entries(KINDS)) {
  const n = neu.out[kind], o = old.out[kind], f = v => v.toFixed(3)
  console.log(`${kind} (${lib})`)
  ok('  export: the note sounds', n.plain.peak > 0.02, `peak ${f(n.plain.peak)}`)
  ok('  export: it starts on its step (0.5 s)', Math.abs(n.plain.onset - 0.5) < 0.02, `onset ${n.plain.onset.toFixed(4)} s`)
  ok('  export: it is not the built-in sound', JSON.stringify(n.plain.head) !== JSON.stringify(o.plain.head))
  ok('  export: the built-in sound still works with ?synth=old', o.plain.peak > 0.02 && Math.abs(o.plain.onset - 0.5) < 0.02, `peak ${f(o.plain.peak)}`)
  ok('  export: a muted track is silent, so the sound runs through the track', n.muted.peak < 0.0005, `peak ${n.muted.peak}`)
  ok('  export: the fader at -12 dB gives about a quarter of the level', Math.abs(n.quiet.rms / n.plain.rms - 0.25) < 0.04, `ratio ${f(n.quiet.rms / n.plain.rms)}`)
  ok('  export: three notes on one step all sound', more ? n.chord.rms / n.plain.rms > more : JSON.stringify(n.chord.head) !== JSON.stringify(n.plain.head), `level against one note ${f(n.chord.rms / n.plain.rms)} (built-in: ${f(o.chord.rms / o.plain.rms)})`)
  ok('  live: the track meter moves', n.live > 0.01, `peak ${f(n.live)}`)
  const b = broken.out[kind]
  ok('  export: a muted note on the first beat stays silent', [n, o, b].every(x => x.mutedStart.peak === 0))
  // Chromium may sum the three keyboard partials in a different order. Allow float rounding below -140 dBFS.
  const sameWave = b.plain.head.length === o.plain.head.length && b.plain.head.every((v, i) => Math.abs(v - o.plain.head[i]) <= 1e-7)
  ok('  when the library cannot load, the built-in sound plays, live and in the export', !broken.loaded.some(Boolean) && sameWave && b.live > 0.01, `export peak ${f(b.plain.peak)}, live peak ${f(b.live)}`)
  console.log(`    level against the built-in sound: peak ${f(n.plain.peak / o.plain.peak)}, rms ${f(n.plain.rms / o.plain.rms)}, live peak ${f(n.live / o.live)}`)
}
await browser.close()
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0)
