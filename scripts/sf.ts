// Cuts a General MIDI SoundFont down to the presets the simulator plays, so the browser loads a few MB, not 30.
// Usage: node scripts/sf.ts <GeneralUser-GS.sf2>   (source and licence: github.com/mrbumpy409/GeneralUser-GS)
import { readFileSync, writeFileSync } from 'node:fs'
import { SoundBankLoader } from 'spessasynth_core'

/**
 * Presets to keep. `as` is the program number in our file (bank 0), which src/daw/sampler.ts uses.
 * A drum kit is stored as a normal preset: any channel can then play it after a program change, and several drum
 * tracks need no drum-channel setup. `keys` keeps only the zones that play these notes.
 */
const range = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
const KEEP: { drum: boolean; program: number; as: number; keys?: number[]; stretch?: boolean }[] = [
  { drum: false, program: 0, as: 0 }, // Grand Piano
  { drum: true, program: 25, as: 1, keys: [36, 38, 39, 42, 46] }, // 808/909 kit: kick, snare, clap, closed hat, open hat
  { drum: true, program: 0, as: 2, keys: [37, 54, 63, 64, 82] }, // Standard kit: side stick, tambourine, high conga (open), low conga, shaker
  // Melodic presets keep the samples of the three octaves the editor shows (pitchRows in src/daw/model.ts). `stretch`:
  // the lowest and the highest kept zone then take the keys below and above, so a note transposed out of the rows still sounds.
  { drum: false, program: 108, as: 3, keys: range(60, 96), stretch: true }, // Kalimba
  { drum: false, program: 49, as: 4, keys: range(48, 84), stretch: true }, // Slow Strings
]

const src = process.argv[2]
if (!src) throw new Error('Pass the path of the source .sf2 file')
const file = readFileSync(src)
const bank = SoundBankLoader.fromArrayBuffer(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
const kept: string[] = []
// A key sounds where a preset zone and a zone of its instrument both cover it. A range that is not set is {-1, ...}: every key.
const inside = (r: { min: number; max: number }, key: number) => r.min < 0 || (key >= r.min && key <= r.max)
type Inst = (typeof bank.presets)[number]['zones'][number]['instrument']
// Two presets can share an instrument, so the keys an instrument must still play are collected over all presets first.
const wanted = new Map<Inst, { keys: Set<number>; stretch: boolean } | null>() // null: keep every zone
for (const p of [...bank.presets]) {
  const k = KEEP.find(k => (k.drum ? p.isGMGSDrum : !p.isGMGSDrum && p.bankMSB === 0 && p.bankLSB === 0) && k.program === p.program)
  if (!k) { bank.deletePreset(p); continue }
  if (k.keys) for (let i = p.zones.length - 1; i >= 0; i--) if (!k.keys.some(key => inside(p.zones[i].keyRange, key))) p.deleteZone(i)
  for (const z of p.zones) {
    const w = wanted.get(z.instrument)
    if (!k.keys || w === null) { wanted.set(z.instrument, null); continue }
    const set = w ?? { keys: new Set<number>(), stretch: true }
    k.keys.filter(key => inside(z.keyRange, key)).forEach(key => set.keys.add(key))
    set.stretch &&= k.stretch === true
    wanted.set(z.instrument, set)
  }
  kept.push(`${p.name} -> program ${k.as}`)
  p.isGMGSDrum = false; p.bankMSB = 0; p.bankLSB = 0; p.program = k.as
}
for (const [inst, w] of wanted) {
  if (!w) continue
  for (let i = inst.zones.length - 1; i >= 0; i--) if (![...w.keys].some(key => inside(inst.zones[i].keyRange, key))) inst.deleteZone(i, true) // forced: `wanted` already holds every use
  const set = inst.zones.map(z => z.keyRange).filter(r => r.min >= 0)
  if (!w.stretch || !set.length) continue
  const lo = Math.min(...set.map(r => r.min)), hi = Math.max(...set.map(r => r.max))
  for (const z of inst.zones) if (z.keyRange.min >= 0) z.keyRange = { min: z.keyRange.min === lo ? 0 : z.keyRange.min, max: z.keyRange.max === hi ? 127 : z.keyRange.max }
}
// A preset zone that now plays none of its preset's keys goes too (its instrument was kept for another preset).
for (const p of bank.presets) {
  const keys = KEEP.find(k => k.as === p.program)!.keys
  for (let i = p.zones.length - 1; i >= 0; i--) {
    const z = p.zones[i]
    if (keys ? !keys.some(key => inside(z.keyRange, key) && z.instrument.zones.some(iz => inside(iz.keyRange, key))) : !z.instrument.zones.length) p.deleteZone(i)
  }
}
bank.removeUnusedElements()
if (bank.presets.length !== KEEP.length) throw new Error(`Expected ${KEEP.length} presets, kept ${bank.presets.length}`)
const out = Buffer.from(bank.writeSF2())
writeFileSync('src/daw/clipdrill.sf2', out)
console.log(kept.join(', '), `-> src/daw/clipdrill.sf2, ${(out.length / 1e6).toFixed(1)} MB`)
