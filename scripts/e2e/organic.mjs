// The sampled Percussion, Kalimba and Strings: from the Browser to a track, live and in the export, and their built-in
// sounds with ?synth=old or when the SoundFont cannot load. Needs a freshly started dev server (PORT, default 5199):
// the script loads the engine modules straight from it, and after a hot update the page would hold two copies.
// The browser runs with --disable-audio-output: the audio graph then renders into a null output, so the live checks
// also hold on a machine or in a sandbox without an audio device (there the context's clock would stand still).
// Usage: PORT=5199 node organic.mjs. Exits with 1 when a check fails. Nothing here judges how a sound sounds to a person.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell', args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] })
const base = `http://localhost:${process.env.PORT ?? 5199}/`
let failed = 0
const ok = (name, v, info = '') => { console.log(v ? 'ok  ' : 'FAIL', name, info); if (!v) failed++ }
const f = v => v.toFixed(3)

// Per kind: the Browser entry, its category, the track label, and the pitches to test (first: the one the UI test clicks).
const KINDS = {
  perc: { name: 'Percussion', cat: 'Drums', pitches: [82, 54, 63, 64, 37], rows: ['Shaker', 'Tambourine', 'High Conga', 'Low Conga', 'Side Stick'] },
  pluck: { name: 'Kalimba', cat: 'Instruments', pitches: [78, 60, 96], chord: [78, 82, 85], more: 1.25 },
  strings: { name: 'Strings', cat: 'Instruments', pitches: [66, 48, 84], chord: [60, 64, 67, 71], more: 1.5, late: 0.06 }, // it swells in, so it crosses the onset threshold later
}
// Levels the new sounds are set against (TRIM in src/daw/sampler.ts): a piano note and the kick.
const REFS = { keys: [66], drums: [36] }

async function page(query, block = false) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const log = { warnings: [], sf: false }
  p.on('request', r => { if (/clipdrill.*\.sf2/.test(r.url())) log.sf = true })
  p.on('pageerror', e => { console.log('PAGEERROR', String(e).slice(0, 300)); failed++ })
  // The recorder below is a ScriptProcessorNode, and Chromium says so in the console: that line is the test's own.
  p.on('console', m => { if ((m.type() === 'warning' || m.type() === 'error') && !m.text().includes('ScriptProcessorNode') && !m.text().startsWith('Failed to load resource')) log.warnings.push(m.text().slice(0, 200)) })
  // Not counted: font files under /@fs/. The dev server refuses them (403) when node_modules is a link to a folder outside the project, as in a git worktree.
  p.on('response', r => { if (r.status() >= 400 && !/\/@fs\/.*@fontsource/.test(r.url())) log.warnings.push(`HTTP ${r.status()} ${r.url().slice(0, 160)}`) })
  // Record what the page sends to its audio output, so the live sound can be compared with the export.
  await p.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode && to.context instanceof AudioContext) {
        const c = to.context
        if (!c.__tap) {
          c.__tap = c.createScriptProcessor(4096, 1, 1)
          c.__tap.onaudioprocess = e => { if (window.__rec) window.__rec.push(e.inputBuffer.getChannelData(0).slice()) }
          connect.call(c.__tap, to) // a script node only runs while it is connected; it puts out silence
        }
        connect.call(this, c.__tap)
      }
      return connect.call(this, to, ...rest)
    }
  })
  if (block) await p.route(/clipdrill[^?]*\.sf2$/, r => r.abort())
  // Empty the saved Studio set on a page without a simulator, then open the Studio in the same document: leaving a
  // page that loads the SoundFont would end that download and log the warning this script counts.
  await p.goto(`${base}${query}#/learn`); await p.evaluate(() => localStorage.clear()); await p.goto(`${base}${query}#/studio`)
  await p.waitForSelector('.daw'); await p.click('.daw')
  return { p, log }
}

/** Through the Studio's own controls: add the three tracks, write notes, launch the clips, read the mixer meters. */
async function ui(query) {
  const { p, log } = await page(query)
  await p.waitForTimeout(2500) // the libraries load; an instrument takes over only while the song is stopped
  const t = id => `[data-t="${id}"]`
  const list = async cat => { await p.click(t(`cat-${cat}`)); return p.locator('.browser-list li').allTextContents() }
  const lists = { Drums: await list('Drums'), Instruments: await list('Instruments') }
  const out = { lists, tracks: {}, warnings: log.warnings }
  let i = 3
  for (const [kind, k] of Object.entries(KINDS)) {
    await p.click(t(`cat-${k.cat}`)); await p.dblclick(t(`browser-${k.name}`)); await p.waitForSelector(t(`track-${i}`))
    const head = (await p.locator(t(`track-${i}`)).textContent()).trim()
    await p.dblclick(t(`slot-${i}-0`)); await p.waitForSelector(t('roll'))
    const rows = await p.locator(`${t('roll')} [data-c="0"]`).count()
    const labels = kind === 'perc' ? await Promise.all(k.rows.map(name => p.locator(`[data-c="0"][aria-label^="${name} step 1"]`).count())) : []
    for (const [n, pitch] of (kind === 'perc' ? k.pitches : [k.pitches[0]]).entries()) await p.dblclick(t(`cell-${pitch}-${n * 3}`))
    const preview = await p.locator('.slot-preview rect').count()
    await p.click(t(`launch-${i}-0`))
    let meter = 0
    for (let n = 0; n < 30; n++) {
      await p.waitForTimeout(50)
      meter = Math.max(meter, await p.locator(`${t(`fader-${i}`)} .meter span`).evaluate(el => +(/scaleY\(([\d.e-]+)\)/.exec(el.style.transform)?.[1] ?? 0)))
    }
    await p.click(t('stop'))
    out.tracks[kind] = { head, rows, labels, preview, meter }
    i++
  }
  await p.waitForTimeout(900) // the Studio saves the set a moment after the last change
  // The set as the Studio saved it, read back the way a reload does, then rendered: what Export Audio would write.
  out.saved = await p.evaluate(async () => {
    const { sanitize } = await import('/src/daw/model.ts'), { render } = await import('/src/daw/audio.ts')
    const raw = JSON.parse(localStorage.getItem('clipdrill:studio:v1') ?? '{}').state, s = sanitize(raw, [])
    if (!s) return null
    const peaks = []
    for (const i of [3, 4, 5]) {
      const d = (await render({ ...s, playingSlot: s.tracks.map((_, j) => (j === i ? 0 : null)), tracks: s.tracks.map(tr => ({ ...tr, solo: false, mute: false })) }, 1)).getChannelData(0)
      let peak = 0
      for (const v of d) peak = Math.max(peak, Math.abs(v))
      peaks.push(peak)
    }
    return { kinds: s.tracks.map(tr => tr.kind), notes: s.tracks.map(tr => tr.clips[0]?.notes.length ?? 0), peaks }
  })
  await p.close()
  return out
}

/** Straight on the engine: every test note in the export and live, on the eighth track of a second engine (MIDI channel 16). */
async function measure(query, { block = false, long = false } = {}) {
  const { p, log } = await page(query, block)
  const r = await p.evaluate(async ({ KINDS, REFS, long }) => {
    const { initialState, reduce } = await import('/src/daw/model.ts')
    const { render, Engine, audio } = await import('/src/daw/audio.ts')
    const loaded = (await (await import('/src/daw/sampler.ts')).loadSampler(audio())) !== null
    await audio().resume()
    const T = 7
    const set = (kind, notes, bars = 1) => {
      let s = initialState()
      for (const k of ['keys', 'keys', 'keys', 'keys', kind]) s = reduce(s, { type: 'addTrack', kind: k })
      return { ...s, tempo: 120, playingSlot: s.playingSlot.map((_, i) => (i === T ? 0 : null)), tracks: s.tracks.map((t, i) => (i === T ? { ...t, clips: t.clips.map((c, j) => (j === 0 ? { name: 'x', bars, notes } : c)) } : t)) }
    }
    const note = (pitch, step = 4, len = 4) => ({ pitch, step, len, vel: 100 })
    // In-place radix-2 FFT, then the level in third-octave bands from 80 Hz to 12.5 kHz: a coarse picture of the timbre.
    function bands(d, rate, from) {
      const N = 32768, re = new Float64Array(N), im = new Float64Array(N), n = Math.min(Math.round(0.3 * rate), d.length - from)
      for (let i = 0; i < n; i++) re[i] = d[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n))
      for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t } }
      for (let len = 2; len <= N; len <<= 1) {
        const ang = (-2 * Math.PI) / len
        for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
          const wr = Math.cos(ang * k), wi = Math.sin(ang * k), a = i + k, b = a + len / 2
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi
        }
      }
      return Array.from({ length: 23 }, (_, b) => {
        const lo = 80 * 2 ** ((b - 0.5) / 3), hi = 80 * 2 ** ((b + 0.5) / 3)
        let sum = 0
        for (let k = Math.ceil((lo * N) / rate); k < (hi * N) / rate; k++) sum += re[k] * re[k] + im[k] * im[k]
        return Math.sqrt(sum)
      })
    }
    const rmsOf = (d, a, b) => { let s = 0; for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, b - a)) }
    function stats(d, rate) {
      let peak = 0, at = -1
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); peak = Math.max(peak, v); if (at < 0 && v > 0.003) at = i }
      if (at < 0) return { peak, onset: -1, rms: 0, early: 0, head: [], bands: [], wave: [] }
      const w = Math.round(0.1 * rate), h = at + Math.round(0.05 * rate)
      return { peak, onset: at / rate, rms: rmsOf(d, at, Math.min(d.length, at + 3 * w)), early: rmsOf(d, at, Math.min(d.length, at + w)), head: Array.from(d.slice(h, h + 10)), bands: bands(d, rate, at), wave: Array.from(d.slice(at, at + Math.round(0.45 * rate))) }
    }
    const exported = async (s, bars = 1) => (await render(s, bars)).getChannelData(0)
    /** Play the set on a second engine, record the page's audio output, and read the track's own meter. */
    async function live(s, seconds) {
      window.__rec = []
      const st = { ...s, playing: true }, e = new Engine(() => st)
      e.sync(st)
      let meter = 0
      for (let i = 0; i < seconds * 20; i++) { await new Promise(r => setTimeout(r, 50)); e.sync(st); meter = Math.max(meter, e.level(T)) }
      e.dispose()
      await new Promise(r => setTimeout(r, 250)) // the last blocks arrive
      const parts = window.__rec; window.__rec = null
      const d = new Float32Array(parts.reduce((n, x) => n + x.length, 0))
      parts.reduce((at, x) => (d.set(x, at), at + x.length), 0)
      return { d, meter }
    }
    const out = { loaded, rate: audio().sampleRate, notes: {}, chords: {}, state: audio().state }
    for (const [kind, pitches] of [...Object.entries(KINDS).map(([kind, k]) => [kind, k.pitches]), ...Object.entries(REFS)]) {
      for (const pitch of pitches) {
        const s = set(kind, [note(pitch)])
        const exp = stats(await exported(s), 44100), muted = stats(await exported({ ...s, tracks: s.tracks.map((t, i) => (i === T ? { ...t, mute: true } : t)) }), 44100).peak
        const l = await live(s, 1.4)
        out.notes[`${kind}:${pitch}`] = { exp, muted, live: stats(l.d, audio().sampleRate), meter: l.meter }
      }
      const chord = KINDS[kind]?.chord
      if (chord) out.chords[kind] = stats(await exported(set(kind, chord.map(p => note(p)))), 44100).rms / stats(await exported(set(kind, [note(chord[0])])), 44100).rms
    }
    if (long) {
      // One Strings note of four bars (8 s at 120 BPM) in a clip of eight bars, so the end of the note is in the picture too.
      const s = set('strings', [note(60, 0, 64)], 8)
      const shape = (d, rate) => {
        const at = stats(d, rate).onset, sec = (a, b) => rmsOf(d, Math.round((at + a) * rate), Math.min(d.length, Math.round((at + b) * rate)))
        const step = (a, b) => { let m = 0; for (let i = Math.round((at + a) * rate) + 1; i < Math.min(d.length, Math.round((at + b) * rate)); i++) m = Math.max(m, Math.abs(d[i] - d[i - 1])); return m }
        return { early: sec(0, 0.1), second: sec(1, 2), middle: sec(4, 5), last: sec(7, 7.9), after: sec(9.4, 9.9), stepHeld: step(7, 7.95), stepOff: step(7.95, 9.4) }
      }
      out.long = { exp: shape(await exported(s, 5), 44100), live: shape((await live(s, 10.4)).d, audio().sampleRate) }
    }
    return out
  }, { KINDS, REFS, long })
  await p.close()
  return { ...r, warnings: log.warnings, sf: log.sf }
}

const cos = (a, b) => { const dot = a.reduce((s, v, i) => s + v * b[i], 0), n = v => Math.sqrt(v.reduce((s, x) => s + x * x, 0)); return a.length && b.length ? dot / (n(a) * n(b) || 1) : 0 }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
/**
 * How alike two recordings of a note are as waveforms, 0..1: the largest normalized correlation over shifts of up to
 * 30 ms. The sampler plays the same samples live and in the export, so those two agree almost sample for sample; a
 * synthesized note of the same pitch does not. (Levels in frequency bands cannot tell a kalimba from a sine.)
 */
function alike(a, rateA, b) {
  if (rateA !== 44100) a = Array.from({ length: Math.floor((a.length * 44100) / rateA) }, (_, i) => { const x = (i * rateA) / 44100, k = Math.floor(x); return a[k] + ((a[k + 1] ?? a[k]) - a[k]) * (x - k) })
  const n = Math.min(a.length, b.length) - 1400
  if (n < 4000) return 0
  let best = 0
  for (let lag = -1300; lag <= 1300; lag++) {
    let dot = 0, aa = 0, bb = 0
    for (let i = 1300; i < n; i++) { const x = a[i], y = b[i + lag]; dot += x * y; aa += x * x; bb += y * y }
    best = Math.max(best, Math.abs(dot) / (Math.sqrt(aa * bb) || 1))
  }
  return best
}

// ---- 1. the Studio's own controls ----
for (const query of ['', '?synth=old']) {
  const u = await ui(query)
  console.log(query ? 'Studio with ?synth=old (built-in sounds)' : 'Studio (sampled sounds)')
  if (!query) {
    ok('  the Browser lists two entries under Drums', same(u.lists.Drums, ['Drum Kit', 'Percussion']), u.lists.Drums.join(', '))
    ok('  and five under Instruments', same(u.lists.Instruments, ['Bass', 'Keys', 'Synth', 'Kalimba', 'Strings']), u.lists.Instruments.join(', '))
  }
  for (const [n, [kind, k]] of Object.entries(KINDS).entries()) {
    const x = u.tracks[kind]
    ok(`  ${k.name}: a double-click in the Browser adds the track`, x.head.includes(`${n + 4} ${k.name}`), x.head)
    ok(`  ${k.name}: its editor has ${kind === 'perc' ? 'the five named rows' : 'three octaves'}, and the clip shows its notes`, x.rows === (kind === 'perc' ? 5 : 37) && x.labels.every(c => c === 1) && x.preview >= 1, `rows ${x.rows}, notes drawn ${x.preview}`)
    ok(`  ${k.name}: the launched clip moves the track meter`, x.meter > 0.1, `meter ${f(x.meter)}`)
    ok(`  ${k.name}: the saved set keeps the track and its export sounds`, u.saved?.kinds[n + 3] === kind && u.saved.notes[n + 3] === (kind === 'perc' ? 5 : 1) && u.saved.peaks[n] > 0.02, `export peak ${f(u.saved?.peaks[n] ?? 0)}`)
  }
  ok('  no console warning or error', u.warnings.length === 0, u.warnings.join(' | '))
}

// ---- 2. the engine: export against live, sampled against built-in ----
const neu = await measure('', { long: true }), old = await measure('?synth=old'), broken = await measure('', { block: true })
ok('the SoundFont loads, and the audio context runs', neu.loaded && neu.sf && neu.state === 'running', `context ${neu.state}, ${neu.rate} Hz`)
ok('no console warning with the sampled sounds, none with ?synth=old', neu.warnings.length === 0 && old.warnings.length === 0, [...neu.warnings, ...old.warnings].join(' | '))
ok('a blocked SoundFont logs one warning at load (and one for each export)', broken.warnings.filter(w => w.includes('(SpessaSynth) is not available')).length === 1 && !broken.loaded, `${broken.warnings.length} warnings`)
for (const [kind, k] of Object.entries(KINDS)) {
  console.log(`${k.name} (${kind})`)
  for (const pitch of k.pitches) {
    const n = neu.notes[`${kind}:${pitch}`], o = old.notes[`${kind}:${pitch}`], b = broken.notes[`${kind}:${pitch}`]
    const like = alike(n.live.wave, neu.rate, n.exp.wave), unlike = alike(n.live.wave, neu.rate, o.exp.wave)
    const heard = x => Math.max(x.meter, x.live.peak) > 0.01 // the meter is read every 50 ms and can miss a hit of 30 ms
    console.log(`  pitch ${pitch}: export peak ${f(n.exp.peak)}, rms ${f(n.exp.rms)}, rms of the first 100 ms ${f(n.exp.early)}; built-in peak ${f(o.exp.peak)}`)
    ok('    export: the note sounds, on its step (0.5 s)', n.exp.peak > 0.02 && Math.abs(n.exp.onset - 0.5) < (k.late ?? 0.03), `peak ${f(n.exp.peak)}, onset ${n.exp.onset.toFixed(4)} s`)
    ok('    export: a muted track is silent, so the sound runs through the track', n.muted < 0.0005, `peak ${n.muted}`)
    ok('    live: the note reaches the track meter or the output', heard(n) && n.live.peak > 0.01, `meter ${f(n.meter)}, output peak ${f(n.live.peak)}`)
    ok('    export: it is not the built-in sound', !same(n.exp.head, o.exp.head))
    ok('    the export is the live instrument, not the built-in sound', like > 0.9 && like > unlike + 0.05, `waveform likeness: live to export ${f(like)}, live to built-in ${f(unlike)}`)
    ok('    ?synth=old: the built-in sound plays, live and in the export', o.exp.peak > 0.02 && Math.abs(o.exp.onset - 0.5) < (k.late ?? 0.03) && heard(o), `export peak ${f(o.exp.peak)}, meter ${f(o.meter)}, output peak ${f(o.live.peak)}`)
    ok('    SoundFont blocked: the built-in sound plays, live and in the export', b.exp.peak > 0.02 && heard(b) && cos(b.exp.bands, o.exp.bands) > 0.9, `export peak ${f(b.exp.peak)}, meter ${f(b.meter)}, output peak ${f(b.live.peak)}`)
  }
  if (kind === 'perc') {
    const rows = k.pitches.map(p => neu.notes[`perc:${p}`].exp)
    const pairs = rows.flatMap((a, i) => rows.slice(i + 1).map(b => [a, b]))
    ok('  the five rows are five sounds', pairs.every(([a, b]) => !same(a.head, b.head) && cos(a.bands, b.bands) < 0.98), `largest band likeness of two rows ${f(Math.max(...pairs.map(([a, b]) => cos(a.bands, b.bands))))}`)
  } else {
    ok(`  ${k.chord.length} notes on one step all sound`, neu.chords[kind] > k.more, `level against one note ${f(neu.chords[kind])}`)
  }
}
{
  const { exp, live } = neu.long
  console.log('Strings: one note of four bars at 120 BPM (8 s)')
  for (const [where, x] of [['export', exp], ['live', live]]) {
    ok(`  ${where}: it holds to the end of the note`, x.second > 0.01 && x.middle > 0.5 * x.second && x.last > 0.5 * x.second, `rms at 1-2 s ${f(x.second)}, 4-5 s ${f(x.middle)}, 7-7.9 s ${f(x.last)}`)
    ok(`  ${where}: it swells in`, x.early < 0.5 * x.second, `rms of the first 100 ms ${f(x.early)}`)
    ok(`  ${where}: it is silent 1.4 s after the note ends`, x.after < 0.02 * x.last, `rms ${x.after.toExponential(1)}`)
    ok(`  ${where}: no click at the end: no step between two samples larger than while the note held`, x.stepOff <= 1.2 * x.stepHeld, `largest step held ${x.stepHeld.toFixed(4)}, after ${x.stepOff.toFixed(4)}`)
  }
}
{
  const peak = id => neu.notes[id].exp.peak, early = id => neu.notes[id].exp.early
  console.log('Levels (export, velocity 100, one note): what TRIM in src/daw/sampler.ts is set by')
  console.log(`  piano F#3 peak ${f(peak('keys:66'))}, rms of the first 100 ms ${f(early('keys:66'))}; kick peak ${f(peak('drums:36'))}`)
  console.log(`  Percussion peaks against the kick: ${KINDS.perc.pitches.map((p, i) => `${KINDS.perc.rows[i]} ${f(peak(`perc:${p}`) / peak('drums:36'))}`).join(', ')}`)
  console.log(`  Kalimba peaks against the piano: ${KINDS.pluck.pitches.map(p => `${p}: ${f(peak(`pluck:${p}`) / peak('keys:66'))}`).join(', ')}`)
  console.log(`  Strings: held rms (4-5 s) ${f(neu.long.exp.middle)} of one note; times 1.73 for three notes: ${f(neu.long.exp.middle * 1.73)} against the piano's first 100 ms ${f(early('keys:66'))}`)
}
await browser.close()
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0)
