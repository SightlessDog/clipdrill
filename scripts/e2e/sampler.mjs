// Sampled instrument (SpessaSynth): the Keys track plays the piano through the track's own chain, live and in the export.
// Needs the dev server on port 5199. It loads the engine modules straight from the dev server.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell', args: ['--autoplay-policy=no-user-gesture-required'] })
let failed = 0
const ok = (name, v, info = '') => { console.log(v ? 'ok  ' : 'FAIL', name, info); if (!v) failed++ }

/** One C3 on the Keys track at step 4 (0.5 s at 120 BPM), rendered offline and played live. */
async function measure(query) {
  const p = await browser.newPage()
  const requests = []
  p.on('request', r => requests.push(r.url()))
  p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); failed++ })
  p.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') console.log('  console:', m.text().slice(0, 200)) })
  await p.goto(`http://localhost:5199/${query}#/studio`); await p.waitForSelector('.daw'); await p.click('.daw')
  const r = await p.evaluate(async () => {
    const { initialState } = await import('/src/daw/model.ts')
    const { render, Engine, audio } = await import('/src/daw/audio.ts')
    const { loadSampler } = await import('/src/daw/sampler.ts')
    const loaded = (await loadSampler(audio())) !== null
    const base = initialState()
    const set = (over = {}) => ({
      ...base, tempo: 120, playingSlot: base.playingSlot.map((_, i) => (i === 2 ? 0 : null)),
      tracks: base.tracks.map((t, i) => (i === 2 ? { ...t, ...over, clips: t.clips.map((c, j) => (j === 0 ? { name: 'x', bars: 1, notes: [{ pitch: 60, step: 4, len: 4, vel: 100 }] } : c)) } : t)),
    })
    const stats = async s => {
      const d = (await render(s, 1)).getChannelData(0)
      let peak = 0, onset = -1, sum = 0
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); peak = Math.max(peak, v); sum += v * v; if (onset < 0 && v > 0.003) onset = i / 44100 }
      return { peak, onset, rms: Math.sqrt(sum / d.length), head: Array.from(d.slice(22050 + 2205, 22050 + 2215)) }
    }
    const plain = await stats(set()), muted = await stats(set({ mute: true })), quiet = await stats(set({ volume: -12 }))
    // Live: play the clip and watch the track's own meter, which sits after its devices and fader.
    const s = { ...set(), playing: true }
    const e = new Engine(() => s); e.sync(s)
    let live = 0
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 50)); e.sync(s); live = Math.max(live, e.level(2)) }
    e.dispose()
    return { loaded, plain, muted, quiet, live, state: audio().state }
  })
  await p.close()
  return { ...r, sf: requests.some(u => u.includes('/sf/clipdrill.sf2')), worklet: requests.some(u => u.includes('spessasynth_processor')) }
}

const neu = await measure(''), old = await measure('?synth=old')
console.log('  sampled:', JSON.stringify({ ...neu, plain: { ...neu.plain, head: undefined } }))
console.log('  synth:  ', JSON.stringify({ ...old, plain: { ...old.plain, head: undefined } }))
ok('the SoundFont and the worklet load', neu.loaded && neu.sf && neu.worklet)
ok('export: the sampled note sounds', neu.plain.peak > 0.02, `peak ${neu.plain.peak.toFixed(3)}`)
ok('export: it starts on its step (0.5 s)', Math.abs(neu.plain.onset - 0.5) < 0.02, `onset ${neu.plain.onset.toFixed(4)} s`)
ok('export: it is not the synthesized sound', JSON.stringify(neu.plain.head) !== JSON.stringify(old.plain.head))
ok('export: the old sound still works with ?synth=old', old.plain.peak > 0.02 && Math.abs(old.plain.onset - 0.5) < 0.02, `peak ${old.plain.peak.toFixed(3)}, onset ${old.plain.onset.toFixed(4)} s`)
ok('export: a muted track is silent, so the sample runs through the track', neu.muted.peak < 0.0005, `peak ${neu.muted.peak}`)
ok('export: the fader at -12 dB gives about a quarter of the level', Math.abs(neu.quiet.rms / neu.plain.rms - 0.25) < 0.04, `ratio ${(neu.quiet.rms / neu.plain.rms).toFixed(3)}`)
ok('live: the track meter moves', neu.live > 0.01, `peak ${neu.live.toFixed(3)}, context ${neu.state}`)
console.log(`  level, sampled against synthesized (rms): ${(neu.plain.rms / old.plain.rms).toFixed(2)}`)
await browser.close()
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0)
