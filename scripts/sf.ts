// Cuts a General MIDI SoundFont down to the presets the simulator plays, so the browser loads a few MB, not 30.
// Usage: node scripts/sf.ts <GeneralUser-GS.sf2>   (source and licence: github.com/mrbumpy409/GeneralUser-GS)
import { readFileSync, writeFileSync } from 'node:fs'
import { SoundBankLoader } from 'spessasynth_core'

/**
 * Presets to keep. `as` is the program number in our file (bank 0), which src/daw/sampler.ts uses.
 * A drum kit is stored as a normal preset: any channel can then play it after a program change, and several drum
 * tracks need no drum-channel setup. `keys` keeps only the zones that play these notes.
 */
const KEEP: { drum: boolean; program: number; as: number; keys?: number[] }[] = [
  { drum: false, program: 0, as: 0 }, // Grand Piano
  { drum: true, program: 25, as: 1, keys: [36, 38, 39, 42, 46] }, // 808/909 kit: kick, snare, clap, closed hat, open hat
]

const src = process.argv[2]
if (!src) throw new Error('Pass the path of the source .sf2 file')
const file = readFileSync(src)
const bank = SoundBankLoader.fromArrayBuffer(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
const kept: string[] = []
for (const p of [...bank.presets]) {
  const k = KEEP.find(k => (k.drum ? p.isGMGSDrum : !p.isGMGSDrum && p.bankMSB === 0 && p.bankLSB === 0) && k.program === p.program)
  if (!k) { bank.deletePreset(p); continue }
  if (k.keys) {
    // A key sounds where a preset zone and a zone of its instrument both cover it. A range that is not set is {-1, ...}: every key.
    const inside = (r: { min: number; max: number }, key: number) => r.min < 0 || (key >= r.min && key <= r.max)
    for (let i = p.zones.length - 1; i >= 0; i--) if (!k.keys.some(key => inside(p.zones[i].keyRange, key))) p.deleteZone(i)
    const wanted = new Map<object, Set<number>>() // instrument -> the keys it must still play
    for (const z of p.zones) {
      const set = wanted.get(z.instrument) ?? new Set<number>()
      k.keys.filter(key => inside(z.keyRange, key)).forEach(key => set.add(key))
      wanted.set(z.instrument, set)
    }
    for (const z of p.zones) {
      const inst = z.instrument, keys = [...wanted.get(inst)!]
      for (let i = inst.zones.length - 1; i >= 0; i--) if (!keys.some(key => inside(inst.zones[i].keyRange, key))) inst.deleteZone(i)
    }
    for (let i = p.zones.length - 1; i >= 0; i--) if (!p.zones[i].instrument.zones.length) p.deleteZone(i)
  }
  kept.push(`${p.name} -> program ${k.as}`)
  p.isGMGSDrum = false; p.bankMSB = 0; p.bankLSB = 0; p.program = k.as
}
bank.removeUnusedElements()
if (bank.presets.length !== KEEP.length) throw new Error(`Expected ${KEEP.length} presets, kept ${bank.presets.length}`)
const out = Buffer.from(bank.writeSF2())
writeFileSync('src/daw/clipdrill.sf2', out)
console.log(kept.join(', '), `-> src/daw/clipdrill.sf2, ${(out.length / 1e6).toFixed(1)} MB`)
