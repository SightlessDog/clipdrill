// Writes public/third-party-notices.txt: the licence texts that the audio libraries and the SoundFont ask to be
// passed on with the site. Run `node scripts/notices.ts` after updating one of them.
// ponytail: covers the audio libraries only (added 2026-11-18); React, Firebase and the fonts are not listed here.
import { readFileSync, writeFileSync } from 'node:fs'

const PARTS: [name: string, file: string][] = [
  ['tone', 'node_modules/tone/LICENSE.md'],
  ['standardized-audio-context (used by tone)', 'node_modules/standardized-audio-context/LICENSE'],
  ['automation-events (used by tone)', 'node_modules/automation-events/LICENSE'],
  ['tslib (used by tone)', 'node_modules/tslib/LICENSE.txt'],
  ['spessasynth_lib and spessasynth_core', 'node_modules/spessasynth_lib/LICENSE'],
  ['Sampled sounds (piano, both drum kits, kalimba, strings): cut from GeneralUser GS by S. Christian Collins', 'src/daw/clipdrill.sf2.LICENSE.txt'],
]
const version = (pkg: string) => JSON.parse(readFileSync(`node_modules/${pkg}/package.json`, 'utf8')).version
const head = `Clipdrill uses the following third-party software and sounds.\ntone ${version('tone')}, spessasynth_lib ${version('spessasynth_lib')}, spessasynth_core ${version('spessasynth_core')}\n`
writeFileSync('public/third-party-notices.txt', head + PARTS.map(([name, file]) => `\n${'='.repeat(78)}\n${name}\n${'='.repeat(78)}\n\n${readFileSync(file, 'utf8').trim()}\n`).join(''))
console.log('public/third-party-notices.txt written')
