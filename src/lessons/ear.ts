import { CLAP, HAT, KICK, OPEN_HAT, SNARE, reduce, type DawState, type DeviceType, type Track } from '../daw/model.ts'
import { BASS, BASS_A, BEAT, KEYS, KEYS_A, STABS, answered, band, clip, work, every, hits, hitsDone, hitsText, inScale, n, rig, type Module, type Move } from './kit.ts'

// ---- local helpers ----
/** A state with one device on track t, its params set. Device ids come from a counter, so read the id back. */
const fx = (make: () => DawState, t: number, device: DeviceType, p: Record<string, number>) => () => {
  let s = reduce(make(), { type: 'addDevice', t, device })
  const id = s.tracks[t].devices[s.tracks[t].devices.length - 1].id
  for (const [key, value] of Object.entries(p)) s = reduce(s, { type: 'param', t, id, key, value })
  return s
}
/** A state with mixer settings patched per track. rig() builds fresh tracks, so mutating is safe. */
const mixed = (make: () => DawState, patch: Partial<Track>[]) => () => {
  const s = make()
  patch.forEach((p, i) => Object.assign(s.tracks[i], p))
  return s
}

// ---- lesson 1: rebuild a beat ----
const EAR_KICK = [0, 7, 10], EAR_SNARE = [4, 12], EAR_HAT = [0, 2, 4, 6, 8, 10, 12], EAR_OPEN = [14]
const TARGET_BEAT = band(rig([[0, 0, clip('Target', [...every(KICK, EAR_KICK), ...every(SNARE, EAR_SNARE), ...every(HAT, EAR_HAT), ...every(OPEN_HAT, EAR_OPEN)])]]))
const drums = (s: DawState) => work(s, 0, 0)

// ---- lesson 3: fix the mix ----
// Two-bar clips: the target plays for two bars, so the learner's loop and the target are the same music.
const MIX = band(rig([[0, 0, BEAT], [1, 0, BASS_A], [2, 0, KEYS_A]]))
// The target is the course's own mix. A fader passes when it is near the target's: up to 5 dB under it, and up to
// 4 dB (drums) or 3 dB (bass) over it.
const [T_DRUMS, T_BASS] = MIX().tracks.map(tr => tr.volume)
// A quiz plays for two bars too.
const DUO = (patch = {}) => band(rig([[0, 0, BEAT], [1, 0, BASS_A]], patch))
// Short chords with silence after them: there a room is heard best.
const SOLO_KEYS = band(rig([[2, 0, clip('Chords', STABS.notes.filter(x => x.step < 32), 2)]]))
const drumsOk = (s: DawState) => s.tracks[0].volume >= T_DRUMS - 5 && s.tracks[0].volume <= T_DRUMS + 4
const bassOk = (s: DawState) => s.tracks[1].volume >= T_BASS - 5 && s.tracks[1].volume <= T_BASS + 3
const keysOk = (s: DawState) => Math.abs(s.tracks[2].pan) <= 10

// ---- lesson 4: copy a bassline ----
const LINE = [n(36, 0, 2), n(36, 6, 2), n(39, 8, 2), n(43, 12, 2)]
const LINE_B = [...LINE.slice(0, 3), n(46, 12, 2)]
const bassTarget = (notes: typeof LINE) => band(rig([[0, 0, BEAT], [1, 0, clip('Target', notes)]]))
const bass = (s: DawState) => work(s, 1, 0)?.notes ?? []
const RHYTHM = [0, 6, 8, 12]
const rhythmOf = (s: DawState) => [...new Set(bass(s).map(x => x.step))]
const lineScore = (s: DawState, want: typeof LINE) => {
  const have = bass(s)
  const right = want.filter(w => have.some(x => x.pitch === w.pitch && x.step === w.step)).length
  return { right, extra: have.length - right, outside: have.filter(x => !inScale(x.pitch, 0)).length }
}
const lineDone = (s: DawState, want: typeof LINE) => { const r = lineScore(s, want); return r.right === want.length && r.extra === 0 }
const lineText = (s: DawState, want: typeof LINE) => {
  const r = lineScore(s, want)
  return `Notes: ${r.right} of ${want.length} right` + (r.extra ? `, ${r.extra} extra` : '') + (r.outside ? `. ${r.outside} not in C minor` : '')
}

export const EAR: Module[] = [
  {
    n: '', title: 'Ears first', free: false,
    lessons: [
      {
        id: 'ear-beat', title: 'Rebuild a beat by ear', blurb: 'Hear a loop, then copy it.',
        setup: band(rig([[0, 0, clip('Copy', [])]], { sel: { t: 0, s: 0 } })),
        inLive: [
          'Drop a reference loop on one track and make an empty MIDI clip on a second track.',
          'Loop two bars of the reference, then program one drum at a time: kick first.',
          'Mute the reference and play your clip. Switch between the two until you hear no difference.',
        ],
        steps: [
          {
            text: 'Press Hear the target. Listen only to the kick, the deep low thump. Draw the kicks you hear in the Kick row.',
            hint: 'There are three kicks. The first one is on step 1. Tap your foot on the beat and notice which kicks fall between your taps.',
            why: 'The kick sets the groove. Find it first and every other part has something to lock to.',
            target: TARGET_BEAT,
            progress: s => hitsText('Kick', drums(s), KICK, EAR_KICK),
            check: s => hitsDone(drums(s), KICK, EAR_KICK),
          },
          {
            text: 'Now add the backbeat. Is it a snare or a clap? Click a cell in each row to hear the sound, then use the row that matches.',
            hint: 'The backbeat sits on beats 2 and 4. A snare has a hard, tight crack. A clap is wider and softer at the start.',
            why: 'Snare and clap play the same role but give a track a different color. Telling them apart is a basic production skill.',
            target: TARGET_BEAT,
            progress: s => {
              const clap = hits(drums(s), CLAP, EAR_SNARE)
              if (clap.right + clap.extra > 0) return `Backbeat: ${clap.right} of 2 on the right steps, but the sound is wrong. Listen again.`
              return hitsText('Backbeat', drums(s), SNARE, EAR_SNARE)
            },
            check: s => hitsDone(drums(s), SNARE, EAR_SNARE) && hits(drums(s), CLAP, []).extra === 0,
          },
          {
            text: 'Last, the hats. Most of them are closed hats. One is an open hat that rings longer. Draw both.',
            hint: 'The closed hats tick on every second step. Listen to the end of the bar: one hit there rings on. A step with an open hat has no closed hat.',
            why: 'Hats fill the space between kick and snare and set the speed you feel. One open hat at the end of a bar pulls the loop back to the top.',
            target: TARGET_BEAT,
            progress: s => `${hitsText('Closed hat', drums(s), HAT, EAR_HAT)}. ${hitsText('Open hat', drums(s), OPEN_HAT, EAR_OPEN)}`,
            check: s => hitsDone(drums(s), HAT, EAR_HAT) && hitsDone(drums(s), OPEN_HAT, EAR_OPEN),
          },
        ],
      },
      {
        id: 'ear-ab', title: 'A or B', blurb: 'Hear what changed.',
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]])),
        inLive: [
          'Use the power button on a device to switch it off and on while the loop plays.',
          'Duplicate a track, change one setting on the copy, and solo each in turn.',
          'Match the volume of A and B before you compare. Louder always sounds better at first.',
        ],
        steps: [
          {
            text: 'Play A and B. In one of them, a filter on the bass is almost closed. Which one?',
            hint: 'Listen to the bass only. A closed filter takes away the bright, buzzy top. The bass sounds dull, as if behind a wall.',
            why: 'A low-pass filter removes high frequencies. Producers close and open it to build tension and release.',
            quiz: [
              fx(DUO(), 1, 'Auto Filter', { freq: 20000 }),
              fx(DUO(), 1, 'Auto Filter', { freq: 250 }),
            ],
            check: (_, log) => answered(log, 'b'),
          },
          {
            text: 'Play A and B. Which one has more reverb on the chords?',
            hint: 'Listen to the gap after each chord. With reverb, the sound keeps ringing like in a big hall. Without it, the chord stops short.',
            why: 'Reverb puts a sound in a space. Too much pushes it far away, too little makes it sound flat.',
            quiz: [
              fx(SOLO_KEYS, 2, 'Reverb', { decay: 6, mix: 0.8 }),
              SOLO_KEYS,
            ],
            check: (_, log) => answered(log, 'a'),
          },
          {
            text: 'Play A, B and C. Which one is the fastest?',
            hint: 'Tap along to the kick. The fastest one makes you tap quickest.',
            why: 'Tempo shapes the mood more than any other setting. Most house sits near 124 BPM, most hip hop near 90.',
            quiz: [
              DUO({ tempo: 115 }), DUO({ tempo: 90 }), DUO({ tempo: 140 }),
            ],
            check: (_, log) => answered(log, 'c'),
          },
          {
            text: 'Play A and B. In which one is the bass louder?',
            hint: 'Keep the drums as your reference. Ask: does the bass sit under the drums, or next to them?',
            why: 'Mixing is mostly about level. Hearing small level changes against a fixed part is the first mixing skill.',
            quiz: [
              mixed(DUO(), [{}, { volume: -18 }]),
              mixed(DUO(), [{}, { volume: -5 }]),
            ],
            check: (_, log) => answered(log, 'b'),
          },
        ],
      },
      {
        id: 'ear-mix', title: 'Fix the mix', blurb: 'Balance faders and pan by ear.',
        setup: mixed(MIX, [{ volume: -26 }, { volume: 6 }, { pan: -50 }]),
        inLive: [
          'Bounce or import a reference track you like and put it on its own track.',
          'Pull all faders down, then bring them up one by one: drums first, then bass, then the rest.',
          'Switch between your mix and the reference at the same loudness.',
        ],
        steps: [
          {
            text: 'Hear the target, then launch Scene 1. The drums are buried. Raise the Drums fader until the kick is as loud as in the target.',
            hint: 'Move in big steps first, then small ones. Compare with the target after each move. The numbers do not matter, your ears do.',
            why: 'In most dance music the kick is the loudest part. Set it first and balance the rest around it.',
            target: MIX,
            progress: s => (drumsOk(s) ? 'Drums sit right.' : s.tracks[0].volume < T_DRUMS - 5 ? 'Drums are still too quiet.' : 'Drums are now too loud.'),
            check: drumsOk,
          },
          {
            text: 'The bass now covers everything. Pull its fader down until it sits under the drums like in the target.',
            hint: 'Listen to the kick. When the bass is too loud, the kick loses its punch.',
            why: 'Kick and bass share the low end. If the bass is too loud, it hides the kick and the mix sounds muddy.',
            target: MIX,
            progress: s => (bassOk(s) ? 'Bass sits right.' : s.tracks[1].volume > T_BASS + 3 ? 'Bass is still too loud.' : 'Bass is now too quiet.'),
            check: bassOk,
          },
          {
            text: 'Listen to the chords. Where do they come from in the target, and where in your mix? Fix it with the Keys pan knob.',
            hint: 'Use headphones if you can. Double-click a pan knob to reset it.',
            why: 'A part panned hard to one side pulls the whole mix off balance. Keep the main parts near the center.',
            target: MIX,
            progress: s => (keysOk(s) ? 'Keys sit in the center.' : s.tracks[2].pan < -10 ? 'Keys still lean left.' : 'Keys now lean right.'),
            check: keysOk,
          },
        ],
      },
      {
        id: 'ear-bass', title: 'Copy a bassline by ear', blurb: 'Rhythm first, then pitch.',
        setup: band(rig([[0, 0, BEAT], [1, 0, clip('Copy', [])]], { sel: { t: 1, s: 0 } })),
        inLive: [
          'Loop the part of the song you want to copy and set the tempo to match.',
          'Find the rhythm first on one note, then move each note up or down until it matches.',
          'Find the key first. Then most wrong notes are only one or two keys away.',
        ],
        steps: [
          {
            text: 'Hear the target. Find the rhythm first: draw a note on the C1 row each time the bass plays.',
            hint: 'There are four notes. Ignore the pitch for now. Count along: the first note is on step 1.',
            why: 'Rhythm is easier to hear than pitch. With the rhythm in place, you only have one question left per note.',
            target: bassTarget(LINE),
            progress: s => { const st = rhythmOf(s), right = RHYTHM.filter(x => st.includes(x)).length; return `Rhythm: ${right} of 4 right` + (st.length > right ? `, ${st.length - right} extra` : '') },
            check: s => { const st = rhythmOf(s); return st.length === RHYTHM.length && RHYTHM.every(x => st.includes(x)) },
          },
          {
            text: 'Now the pitch. The line is in C minor and starts on C1. Move each note to the pitch you hear.',
            hint: 'C minor uses C, D, D#, F, G, G# and A#. The line goes up. Double-click a note to delete it, or select it and use [[↑]] and [[↓]].',
            why: 'Knowing the key cuts twelve possible notes down to seven. Most basslines move between the root and a few notes of the chord.',
            target: bassTarget(LINE),
            progress: s => lineText(s, LINE),
            check: s => lineDone(s, LINE),
          },
          {
            text: 'The target changed one note. Find it and copy the change.',
            hint: 'Compare your clip and the target note by note. The change is near the end of the bar, and it goes up.',
            why: 'Small changes keep a loop alive. Hearing one changed note is how you learn to spot them in songs.',
            target: bassTarget(LINE_B),
            progress: s => lineText(s, LINE_B),
            check: s => lineDone(s, LINE_B),
          },
        ],
      },
    ],
  },
]

const draw = (pitch: number, list: number[]): Move[] => list.map(step => ({ type: 'toggleNote', pitch, step }))

export const EAR_SOLUTIONS: Record<string, Move[][]> = {
  'ear-beat': [draw(KICK, EAR_KICK), draw(SNARE, EAR_SNARE), [...draw(HAT, EAR_HAT), ...draw(OPEN_HAT, EAR_OPEN)]],
  'ear-ab': ['b', 'a', 'c', 'b'].map(value => [{ type: 'answer', value }]),
  'ear-mix': [[{ type: 'volume', t: 0, db: T_DRUMS }], [{ type: 'volume', t: 1, db: T_BASS }], [{ type: 'pan', t: 2, pan: 0 }]],
  'ear-bass': [draw(36, RHYTHM), [...draw(36, [8, 12]), ...draw(39, [8]), ...draw(43, [12])], [...draw(43, [12]), ...draw(46, [12])]],
}
