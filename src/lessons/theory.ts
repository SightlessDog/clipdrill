// Module "Music basics": the minimum theory a beginner producer needs, taught by ear and by doing.
import { CLAP, HAT, KICK, noteName, steps, type Action, type Clip } from '../daw/model.ts'
import { BEAT, KEYS_CF, PERC, PERCUSSION, STRINGS_A, answered, band, clip, work, every, hasChord, inClip, inScale, missing, n, rig, type Module, type Move } from './kit.ts'

// ---- local helpers ----
const chord = (pitches: number[], step: number, len: number) => pitches.map(p => n(p, step, len))
const pitchesAt = (c: Clip | null, step: number) => (c?.notes ?? []).filter(x => x.step === step).map(x => x.pitch).sort((a, b) => a - b)
const ordered = (c: Clip | null) => [...(c?.notes ?? [])].sort((a, b) => a.step - b.step || a.pitch - b.pitch)
const names = (ps: number[]) => ps.map(noteName).join(', ')
const letter = (p: number) => noteName(p).replace(/-?\d+$/, '')
/** 'major' / 'minor' for a three-note root-position triad, else null. */
function quality(ps: number[]) {
  if (ps.length !== 3 || ps[2] - ps[0] !== 7) return null
  return ps[1] - ps[0] === 3 ? 'minor' : ps[1] - ps[0] === 4 ? 'major' : null
}
/** "F#3 is outside C minor." or "" */
function outsideText(c: Clip | null) {
  const out = ordered(c).filter(x => !inScale(x.pitch, 0)).map(x => x.pitch)
  return out.length ? `${names(out)} ${out.length > 1 ? 'are' : 'is'} outside C minor.` : ''
}
/** Open tasks list what is still wrong. Empty list = done. */
const done = (problems: string[]) => problems.filter(Boolean).length === 0
const report = (problems: string[]) => problems.filter(Boolean).join(' ') || 'All rules met.'

const C_MINOR = [60, 62, 63, 65, 67, 68, 70, 72]
const C_MAJOR = [60, 62, 64, 65, 67, 69, 71, 72]
const run = (ps: number[]) => ps.map((p, i) => n(p, i * 2, 2))
const KICKS = [0, 4, 8, 12]
const ANDS = [2, 6, 10, 14]

function melodyProblems(c: Clip | null) {
  const ns = ordered(c)
  const dup = ns.find((x, i) => i > 0 && ns[i - 1].step === x.step)
  return [
    ns.length < 6 ? `${ns.length} of 6 notes.` : '',
    outsideText(c),
    dup ? `Two notes start on step ${dup.step + 1}. Play one note at a time.` : '',
    ns.length && ns[0].pitch % 12 ? `It starts on ${noteName(ns[0].pitch)}. Start on C3 or C4.` : '',
    ns.length && ns[ns.length - 1].pitch % 12 ? `It ends on ${noteName(ns[ns.length - 1].pitch)}. End on C3 or C4.` : '',
  ]
}

function bassProblems(c: Clip | null) {
  const ns = ordered(c)
  const onKick = ns.filter(x => KICKS.includes(x.step))
  const a = ns.find(x => x.step < 8), b = ns.find(x => x.step >= 8)
  return [
    ns.length < 4 ? `${ns.length} of 4 notes.` : '',
    outsideText(c),
    onKick.length ? `${onKick.map(x => `${noteName(x.pitch)} on step ${x.step + 1}`).join(', ')} ${onKick.length > 1 ? 'hit' : 'hits'} the kick.` : '',
    !a ? 'Add a note in steps 1 to 8, under C minor.' : a.pitch % 12 !== 0 ? `The first note under C minor is ${noteName(a.pitch)}. Make it a C.` : '',
    !b ? 'Add a note from step 9 on, under F minor.' : b.pitch % 12 !== 5 ? `The first note under F minor is ${noteName(b.pitch)}. Make it an F.` : '',
  ]
}

function hatProblems(c: Clip | null) {
  const hats = steps(c, HAT)
  const got = ANDS.filter(x => hats.includes(x)).length
  const on = hats.filter(x => x % 4 === 0)
  return [
    got < 4 ? `Off-beat hats: ${got} of 4 (steps 3, 7, 11, 15).` : '',
    on.length ? `${on.length > 1 ? "Hats" : "Hat"} still on a beat: ${on.length > 1 ? "steps" : "step"} ${on.map(x => x + 1).join(', ')}.` : '',
  ]
}

function kickProblems(c: Clip | null) {
  const kicks = steps(c, KICK)
  const onBeat = KICKS.filter(x => kicks.includes(x)).length
  const off = kicks.filter(x => x % 4 !== 0)
  return [
    onBeat < 4 ? `Keep the kick on every beat: ${onBeat} of 4.` : '',
    off.length === 0 ? 'No kick off the beat yet.' : off.length > 2 ? `${off.length} off-beat kicks. Keep it to one or two.` : '',
  ]
}

function ghostProblems(c: Clip | null) {
  const hats = (c?.notes ?? []).filter(x => x.pitch === HAT)
  const weak = hats.filter(x => x.step % 2 === 1)
  const loud = weak.filter(x => x.vel >= 70)
  const soft = hats.filter(x => x.step % 4 === 2 && x.vel < 90)
  return [
    weak.length < 2 ? `Hats on even steps: ${weak.length} of 2.` : '',
    ...loud.map(x => `Hat on step ${x.step + 1} is at ${x.vel}. Set it below 70.`),
    soft.length ? `Keep the hats on step ${soft.map(x => x.step + 1).join(', ')} at 90 or more.` : '',
  ]
}

// ---- reference clips for quizzes ----
const STRAIGHT = clip('Beat', [...every(KICK, KICKS), ...every(CLAP, [4, 12]), ...every(HAT, KICKS)])
const GROOVY = clip('Beat', [...every(KICK, [0, 4, 8, 10, 12]), ...every(CLAP, [4, 12]), ...every(HAT, ANDS), ...[3, 7, 11, 15].map(st => n(HAT, st, 1, 45))])
const BASS_ON = clip('Bass', [n(36, 0, 2), n(36, 4, 2), n(41, 8, 2), n(41, 12, 2)])
const BASS_OFF = clip('Bass', [n(36, 2, 2), n(36, 6, 2), n(41, 10, 2), n(41, 14, 2)])
/** Strings for one bar of C minor, then F minor: Eb and G, then F and Ab. */
const STRINGS_CF = clip('Strings', [n(75, 0, 8, 56), n(79, 0, 8, 62), n(77, 8, 8, 56), n(80, 8, 8, 60)])

export const THEORY: Module[] = [
  {
    n: '', title: 'Music basics', free: false,
    lessons: [
      {
        id: 'th-major-minor', title: 'Major and minor', blurb: 'One note decides the mood.',
        setup: band(rig([[2, 0, clip('Chord', [])]], { sel: { t: 2, s: 0 } })),
        inLive: [
          'In the MIDI Note Editor, count semitones on the piano keys at the left: +4 and +7 for major, +3 and +7 for minor.',
          'Select a note and press ↑ or ↓ to move it one semitone.',
        ],
        steps: [
          {
            text: 'Play A and Play B. Both are chords built on C. Which one is the minor chord?',
            hint: 'Minor sounds darker or sadder. Major sounds brighter. Play each one twice if you are unsure.',
            why: 'Most chords in pop and electronic music are major or minor. When you hear the difference, you can choose the mood of a track on purpose.',
            quiz: [band(rig([[2, 0, clip('Major', [...chord([60, 64, 67], 0, 8), ...chord([60, 64, 67], 8, 8)])]])),
              band(rig([[2, 0, clip('Minor', [...chord([60, 63, 67], 0, 8), ...chord([60, 63, 67], 8, 8)])]]))],
            check: (_, log) => answered(log, 'b'),
          },
          {
            text: 'Build C major on step 1: C3, E3 and G3.',
            hint: 'Three notes in the same column play together. E3 is 4 rows above C3. G3 is 7 rows above.',
            why: 'A major chord is a root plus the notes 4 and 7 semitones above it. Count the rows from C3: E3 is +4, G3 is +7.',
            check: s => hasChord(work(s, 2, 0), 0, [60, 64, 67]),
            at: s => [60, 64, 67].flatMap(p => missing(s, 2, 0, p, [0])),
          },
          {
            text: 'Make it minor. Click E3 to select it, then press [[↓]] once to move it to D#3.',
            hint: 'A single click selects a note. It does not delete it. The arrow moves the selected note one semitone.',
            why: 'The middle note is the third. One semitone down, the gap from the root shrinks from 4 to 3 and bright turns dark. Root and fifth stay. The simulator writes E flat as D#.',
            check: s => hasChord(work(s, 2, 0), 0, [60, 63, 67]) && !pitchesAt(work(s, 2, 0), 0).includes(64),
            at: s => {
              const i = work(s, 2, 0)?.notes.findIndex(x => x.pitch === 64 && x.step === 0) ?? -1
              return inClip(s, 2, 0, i >= 0 && s.selNotes.includes(i) ? [['roll', 'Press ↓']] : [['cell-64-0', 'Click to select']])
            },
          },
          {
            text: 'Now build any minor chord on step 9. Pick a root from C3 to F3 and add the notes 3 and 7 semitones above it.',
            hint: 'Example: F3, G#3 and C4 make F minor. Count rows up from your root: +3, then +7.',
            why: 'You learned a formula, not three note names. Root, +3, +7 builds a minor chord on any key, and root, +4, +7 builds a major one.',
            check: s => quality(pitchesAt(work(s, 2, 0), 8)) === 'minor',
            progress: s => {
              const ps = pitchesAt(work(s, 2, 0), 8)
              if (!ps.length) return 'Step 9 is empty. Start with a root note.'
              const q = quality(ps)
              if (q === 'minor') return `${names(ps)}: ${letter(ps[0])} minor.`
              if (q === 'major') return `${names(ps)}: that is ${letter(ps[0])} major. Move the middle note down one semitone.`
              return `Step 9 holds ${names(ps)}. From the lowest note you need +3 and +7, and nothing else.`
            },
          },
        ],
      },
      {
        id: 'th-scales', title: 'Scales: the safe notes', blurb: 'Write a melody that stays in key.',
        // Scene 2 has a band on C minor for the learner's melody: drums, the low C, percussion and strings on Eb and G.
        setup: band(rig([[2, 0, clip('C minor scale', [])], [2, 1, clip('Melody', [])], [1, 1, clip('C bass', [n(36, 0, 7, 96), n(36, 8, 7, 90)])], [0, 1, BEAT]], { sel: { t: 2, s: 0 } }),
          [['perc', [null, PERC]], ['strings', [null, STRINGS_A]]]),
        inLive: [
          'In Live 12, turn on Scale Mode in Clip View and pick C Minor. The MIDI Note Editor then highlights the scale notes.',
          'Write the melody, then loop it over the bass and chords. Start and end phrases on the root.',
        ],
        steps: [
          {
            text: 'Play A and Play B. Each plays a scale from C3 up to C4. Which one is C minor?',
            hint: 'Listen to the third note. In minor it sits lower and sounds darker, like the chord in the last lesson.',
            why: 'A scale is the set of notes a key uses. C minor and C major share C, D, F and G. C minor has D#, G# and A# where C major has E, A and B.',
            quiz: [band(rig([[2, 0, clip('A', run(C_MINOR))]])), band(rig([[2, 0, clip('B', run(C_MAJOR))]]))],
            check: (_, log) => answered(log, 'a'),
          },
          {
            text: 'Draw the C minor scale, one note every 2 steps: C3, D3, D#3, F3, G3, G#3, A#3, C4 on steps 1, 3, 5 and so on to 15.',
            hint: 'The notes climb like stairs from the bottom left to the top right.',
            why: 'Count the gaps as you draw: 2, 1, 2, 2, 1, 2, 2 semitones. That pattern makes a scale minor. Start it on any root and you get that root\'s minor scale.',
            check: s => C_MINOR.every((p, i) => steps(work(s, 2, 0), p).includes(i * 2)),
            at: s => C_MINOR.flatMap((p, i) => missing(s, 2, 0, p, [i * 2])),
          },
          {
            text: 'Open the Melody clip in slot 2. Write a melody of at least 6 notes, one at a time, using only C minor notes. Start and end on a C.',
            hint: 'Use the notes from your scale clip. Moves to the next scale note sound smooth. Jumps sound bolder. Repeated notes are fine.',
            why: 'Inside the scale, no note sounds out of key, so you can try ideas freely. Starting and ending on C, the root, makes the melody sound finished, because the ear hears the root as home.',
            check: s => done(melodyProblems(work(s, 2, 1))),
            progress: s => report(melodyProblems(work(s, 2, 1))),
            at: s => inClip(s, 2, 1, []),
          },
          {
            text: 'Launch Scene 2 to hear your melody over a low C.',
            hint: 'Scene buttons are in the Main column on the right.',
            why: 'Over a C bass, C, D# and G sound at rest because they form the C minor chord. The other scale notes add tension that pulls back toward them. Listen for where your melody rests.',
            check: s => s.playingSlot[1] === 1 && s.playingSlot[2] === 1,
            at: () => [['scene-1', 'Click']],
          },
        ],
      },
      {
        id: 'th-bass-kick', title: 'Bass meets kick', blurb: 'Roots, low end and space.',
        setup: band(rig([[0, 0, BEAT], [1, 0, clip('Bass', [])], [2, 0, KEYS_CF]], { sel: { t: 1, s: 0 } }), [PERCUSSION, ['strings', [STRINGS_CF]]]),
        inLive: [
          'Select the drum clip and the bass clip together to see both in the MIDI Note Editor (Live 11 and later).',
          'If the bass must hit with the kick, put a Compressor on the bass and sidechain it from the kick.',
        ],
        steps: [
          {
            text: 'The chords play C minor, then F minor. Draw their roots in the bass: C1 on step 1 and F1 on step 9.',
            hint: 'Find C1 on the keys at the left. F1 is 5 rows above it.',
            why: 'The root is the note a chord is named after. When the bass plays the root, the chord sounds solid and the listener hears clearly which chord it is.',
            check: s => steps(work(s, 1, 0), 36).includes(0) && steps(work(s, 1, 0), 41).includes(8),
            at: s => [...missing(s, 1, 0, 36, [0]), ...missing(s, 1, 0, 41, [8])],
          },
          {
            text: 'Play A and Play B. In one, the bass hits with the kick. In the other, it plays between the kicks. Which one has the bass between the kicks?',
            hint: 'Listen to the low end only. When bass and kick start together, they merge into one thump.',
            why: 'Kick and bass share the same low frequencies. When both start at once, they blur together and the kick loses its punch.',
            quiz: [band(rig([[0, 0, BEAT], [1, 0, BASS_ON], [2, 0, KEYS_CF]])), band(rig([[0, 0, BEAT], [1, 0, BASS_OFF], [2, 0, KEYS_CF]]))],
            check: (_, log) => answered(log, 'b'),
          },
          {
            text: 'Rewrite the bassline so it stays out of the kick\'s way. At least 4 notes, all in C minor, none on a kick step (1, 5, 9, 13). The first note in steps 1 to 8 is a C. The first note from step 9 on is an F.',
            hint: 'Double-click a note to delete it. Steps 3, 7, 11 and 15 sit exactly between the kicks.',
            why: 'With a kick on every beat, house and techno put the bass between the kicks. Both parts stay clear and the roots still follow the chords. In styles with fewer kicks, the bass often hits with the kick, and a sidechain compressor makes room.',
            check: s => done(bassProblems(work(s, 1, 0))),
            progress: s => report(bassProblems(work(s, 1, 0))),
          },
          {
            text: 'Launch Scene 1 to hear drums, bass and chords together.',
            hint: 'Scene buttons are in the Main column on the right.',
            why: 'Judge a bassline with the drums playing. On its own, any bassline sounds fine. A clash with the kick only shows when both play.',
            check: s => s.playingSlot.every(p => p === 0),
            at: () => [['scene-0', 'Click']],
          },
        ],
      },
      {
        id: 'th-groove', title: 'Groove', blurb: 'On-beat, off-beat and feel.',
        setup: band(rig([[0, 0, STRAIGHT]], { sel: { t: 0, s: 0 } })),
        inLive: [
          'Select notes in the MIDI Note Editor and drag their bars in the Velocity lane.',
          'For swing, drag a groove from the Browser\'s Grooves folder onto the clip.',
        ],
        steps: [
          {
            text: 'Play A and Play B. One puts every sound on the beat. The other adds sounds between the beats. Which one has groove?',
            hint: 'Tap your foot along. In the groovy one, some sounds land between your taps.',
            why: 'On-beat steps are where you tap your foot: steps 1, 5, 9 and 13. Off-beat steps fall between them. Groove comes from the off-beats pulling against the steady beat.',
            quiz: [band(rig([[0, 0, GROOVY]])), band(rig([[0, 0, STRAIGHT]]))],
            check: (_, log) => answered(log, 'a'),
          },
          {
            text: 'Move the hats off the beat. Put closed hats on all four "and" steps (3, 7, 11, 15) and leave no hat on a beat.',
            hint: 'Double-click a hat to delete it. Count "1 and 2 and": the "and" is halfway between two beats.',
            why: 'Hats on the "and" fill the gaps between kicks. The pattern now alternates kick, hat, kick, hat, and the beat starts to move.',
            check: s => done(hatProblems(work(s, 0, 0))),
            progress: s => report(hatProblems(work(s, 0, 0))),
          },
          {
            text: 'Add one or two kicks off the beat. Keep the four kicks on the beat.',
            hint: 'Try step 11 or step 15. Listen to how each one changes the feel.',
            why: 'Syncopation puts an accent where the listener does not expect it. The four steady kicks hold the pulse, so one surprise kick adds bounce without losing the beat.',
            check: s => done(kickProblems(work(s, 0, 0))),
            progress: s => report(kickProblems(work(s, 0, 0))),
          },
          {
            text: 'Add at least 2 hats on even steps (2, 4, 6 and so on) and set each one below velocity 70. Keep the hats on 3, 7, 11 and 15 at 90 or more.',
            hint: 'A new note is selected right after you draw it. Lower it in the Velocity Editor, or type a value and press Enter, before you draw the next one.',
            why: 'Each beat has a strength order: the beat, then the "and", then the 16th steps in between. Soft hats on the weakest steps add motion without crowding the beat. Drummers call them ghost notes.',
            check: s => done(ghostProblems(work(s, 0, 0))),
            progress: s => report(ghostProblems(work(s, 0, 0))),
          },
        ],
      },
    ],
  },
]

// ---- solutions, replayed by src/lessons.test.ts ----
const k = (a: Action): Move => ({ ...a, via: 'kbd' })
const draw = (pitch: number, list: number[]): Move[] => list.map(step => ({ type: 'toggleNote', pitch, step }))
const pick = (t: number, slot: number, pitch: number, step: number): Move =>
  s => ({ type: 'selectNote', i: s.tracks[t].clips[slot]!.notes.findIndex(x => x.pitch === pitch && x.step === step) })
const answer = (value: string): Move[] => [{ type: 'answer', value }]

export const THEORY_SOLUTIONS: Record<string, Move[][]> = {
  'th-major-minor': [answer('b'), [60, 64, 67].flatMap(p => draw(p, [0])), [pick(2, 0, 64, 0), k({ type: 'transpose', semis: -1 })],
    [65, 68, 72].flatMap(p => draw(p, [8]))],
  'th-scales': [answer('a'), C_MINOR.flatMap((p, i) => draw(p, [i * 2])),
    [{ type: 'select', t: 2, s: 1 }, ...[60, 63, 67, 65, 63, 62, 60].flatMap((p, i) => draw(p, [i * 2]))], [{ type: 'scene', s: 1 }]],
  'th-bass-kick': [[...draw(36, [0]), ...draw(41, [8])], answer('b'), [...draw(36, [0, 2, 6]), ...draw(41, [8, 10, 14])], [{ type: 'scene', s: 0 }]],
  'th-groove': [answer('a'), draw(HAT, [0, 4, 8, 12, 2, 6, 10, 14]), draw(KICK, [10]),
    [...draw(HAT, [3]), { type: 'velocity', vel: 45 }, ...draw(HAT, [11]), { type: 'velocity', vel: 45 }]],
}
