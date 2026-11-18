// Cuts a General MIDI SoundFont down to the presets the simulator plays, so the browser loads a few MB, not 30.
// Usage: node scripts/sf.ts <GeneralUser-GS.sf2>   (source and licence: github.com/mrbumpy409/GeneralUser-GS)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { SoundBankLoader } from 'spessasynth_core'

/** General MIDI program numbers to keep (bank 0). 0 = Acoustic Grand Piano. */
const KEEP = [0]

const src = process.argv[2]
if (!src) throw new Error('Pass the path of the source .sf2 file')
const file = readFileSync(src)
const bank = SoundBankLoader.fromArrayBuffer(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
for (const p of [...bank.presets]) {
  if (!(p.bankMSB === 0 && p.bankLSB === 0 && !p.isGMGSDrum && KEEP.includes(p.program))) bank.deletePreset(p)
}
bank.removeUnusedElements()
if (bank.presets.length !== KEEP.length) throw new Error(`Expected ${KEEP.length} presets, kept ${bank.presets.length}`)
const out = Buffer.from(bank.writeSF2())
mkdirSync('public/sf', { recursive: true })
writeFileSync('public/sf/clipdrill.sf2', out)
console.log(bank.presets.map(p => `${p.program} ${p.name}`).join(', '), `-> public/sf/clipdrill.sf2, ${(out.length / 1e6).toFixed(1)} MB`)
