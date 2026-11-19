import { CLAP, HAT, KICK, OPEN_HAT, SNARE, steps, sameSteps } from './daw/model.ts'
import {
  BASS, BASS_A, BASS_B, BEAT, BEAT_B, HOOKS, KALIMBA_A, KEYS, KEYS_A, KEYS_B, PAD, PERCUSSION, STRINGS_A, band, n, clip, clipAt, work, device, every, hasChord, inClip, missing, onTrack, rig, shifted, used,
  type Module,
} from './lessons/kit.ts'
import { EAR } from './lessons/ear.ts'
import { THEORY } from './lessons/theory.ts'
import { MORE } from './lessons/more.ts'
import { INTROS, OUTROS } from './lessons/intros.ts'

export type { Lesson, Module, Step, Target } from './lessons/kit.ts'

// One bar in C minor for the lessons where the learner writes or edits a one-bar part: the band stays on C minor.
const VAMP: Parameters<typeof band>[1] = [PERCUSSION, ['pluck', [KALIMBA_A]], ['strings', [STRINGS_A]]]
/** Cm9, then the same chord with C on top: two bars of piano that stay on C minor. */
const KEYS_CM = clip('Chords', [...KEYS_A.notes.filter(x => x.step < 16), ...KEYS_A.notes.filter(x => x.step < 16).map(x => ({ ...x, step: x.step + 16, pitch: x.pitch === 74 ? 72 : x.pitch }))], 2)
/** A bass for one bar of C minor, then F minor: short on the beat, the rest between the kicks. */
const BASS_CF = clip('Bass', [n(36, 0, 1, 92), n(36, 3, 2, 100), n(36, 6, 1, 90), n(41, 8, 1, 92), n(41, 11, 2, 100), n(41, 14, 1, 84)])

const CORE: Module[] = [
  {
    n: '01', title: 'Transport & Views', free: true,
    lessons: [
      {
        id: 'transport', inLive: ["Open Live and press Space to start and stop.", "Double-click the tempo field, type 124, press Enter.", "Turn the metronome on with the button next to the tempo."], title: 'Press play', blurb: 'Space bar, tempo, metronome.',
        // The clips of the last lesson are launched and wait for the transport: Space starts the music.
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]], { tempo: 120 }), [], { armed: [0, 1, 2] }),
        steps: [
          { why: "Space is the key you will press most in Live. Your hands should find it without looking.", text: 'Start the transport with [[Space]].', hint: 'The simulator listens to your keyboard as soon as the lesson opens. If it doesn’t react, click an empty part of it first.', check: (s, log) => s.playing && used(log, 'togglePlay:kbd'), at: () => [['play', 'Or press Space']] },
          { text: 'Turn on the metronome. It is the button with two dots, right of the tempo.', hint: 'The metronome clicks on every beat. Musicians use it to stay in time.', check: s => s.metronome, at: () => [['metronome', 'Click']] },
          { why: "Tempo sets the genre before a single note plays: hip-hop sits near 90, house near 124, drum and bass near 174.", text: 'Set the tempo to 124 BPM. Click the tempo field, type 124, press [[Enter]].', hint: '124 BPM is a classic house tempo. You can also drag the field up or down.', check: s => s.tempo === 124, at: () => [['tempo', 'Click, type 124, Enter']] },
          { text: 'Stop the transport with [[Space]].', hint: 'Same key starts and stops.', check: (s, log) => !s.playing && used(log, 'togglePlay:kbd') },
        ],
      },
      {
        id: 'views', inLive: ["Press Tab to switch between Session and Arrangement.", "Press Shift+Tab to switch between Clip View and Device View."], title: 'Two views, one set', blurb: 'Session vs Arrangement, Clip vs Device.',
        steps: [
          { why: "Session View is for trying ideas in loops. Arrangement View is for laying those ideas out as a song over time.", text: 'Press [[Tab]] to switch to Arrangement View.', hint: 'Arrangement View is the timeline. Session View is the grid of clips for jamming.', check: (s, log) => s.view === 'arrangement' && used(log, 'toggleView:kbd'), at: () => ['views'] },
          { text: 'Press [[Tab]] again to go back to Session View.', hint: 'Tab toggles between the two main views.', check: s => s.view === 'session', at: () => ['views'] },
          { text: 'Press [[Shift+Tab]] to switch the bottom panel to Device View.', hint: 'The bottom panel shows either the selected clip or the track’s effects.', check: s => s.detail === 'devices', at: () => ['tab-devices'] },
          { text: 'Press [[Shift+Tab]] again to return to Clip View.', hint: 'You will toggle this panel a lot. Learn the shortcut now.', check: s => s.detail === 'clip', at: () => ['tab-clip'] },
        ],
      },
      {
        id: 'launch', inLive: ["Open one of Live's demo sets from the Help menu.", "Launch single clips, then a whole scene from the Main track.", "Stop everything with the Stop All Clips button."], title: 'Launching clips', blurb: 'Clips, scenes, stop buttons.',
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS_A], [0, 1, BEAT_B], [1, 1, BASS_B], [2, 1, KEYS_B]])),
        steps: [
          { text: 'Launch the Drums clip in slot 1. Click the ▶ on the left edge of the clip.', hint: 'Each clip has its own launch button. With the keyboard: arrow to the clip and press Enter.', check: s => s.playingSlot[0] === 0, at: () => [['launch-0-0', 'Click ▶']] },
          { why: "Loops on different tracks stay in sync on their own. That is the whole idea of Session View.", text: 'Launch the Bass clip in slot 1 too.', hint: 'Only one clip per track plays at a time. Different tracks play together.', check: s => s.playingSlot[1] === 0, at: () => [['launch-1-0', 'Click ▶']] },
          { why: "A scene is a song section. Verse, chorus and drop are often just three scenes.", text: 'Launch Scene 2 from the Main column on the right.', hint: 'A scene is a horizontal row. Launching it starts every clip in that row at once.', check: (s, log) => used(log, 'scene') && s.playingSlot.every(p => p === 1), at: () => [['scene-1', 'Click']] },
          { text: 'Click Stop All Clips (■ under the scenes).', hint: 'It stops clips but leaves the transport running, like in Live.', check: (s, log) => used(log, 'stopAll') && s.playingSlot.every(p => p === null), at: () => [['stop-all', 'Click']] },
        ],
      },
    ],
  },
  {
    n: '02', title: 'Clips', free: true,
    lessons: [
      {
        id: 'first-clip', inLive: ["Create a MIDI track with Cmd+Shift+T (Ctrl+Shift+T on Windows).", "Select an empty slot and press Cmd+Shift+M to insert a MIDI clip.", "Rename the clip with Cmd+R."], title: 'Your first MIDI clip', blurb: 'Create, select and rename clips.',
        steps: [
          { text: 'Click the empty slot 1 on the Drums track to select it.', hint: 'The top-left slot in the grid. Arrow keys move the selection too.', check: s => s.sel?.t === 0 && s.sel.s === 0, at: () => [['slot-0-0', 'Click']] },
          { text: 'Press [[Cmd+Shift+M]] to insert an empty MIDI clip.', hint: 'If your browser grabs the shortcut, double-click the slot. It does the same thing.', check: s => !!clipAt(s, 0, 0), at: () => [['slot-0-0', 'Or double-click']] },
          { text: 'Rename it: press [[Cmd+R]], type Beat, press [[Enter]].', hint: 'Names matter once a set has 40 clips.', check: s => clipAt(s, 0, 0)?.name.trim().toLowerCase() === 'beat', at: () => ['clip-name'] },
        ],
      },
      {
        id: 'draw', inLive: ["Drag a Drum Rack kit from the Browser onto a MIDI track.", "Double-click an empty slot, press B for Draw Mode and draw kicks on every beat.", "Add claps on beats 2 and 4, then launch the clip.", "Try one more note, then press Cmd+Z to undo it and Cmd+Shift+Z (Ctrl+Y on Windows) to redo it."], title: 'Four on the floor', blurb: 'Draw notes in the clip editor.',
        setup: band(rig([[0, 0, clip('Beat', [])], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 0, s: 0 } }), [PERCUSSION], { armed: [1, 2, 3] }),
        steps: [
          { why: "In Live a double-click adds a single note. Draw Mode lets you place notes with single clicks, which is much faster for drums.",
            text: 'Press [[B]] to switch on Draw Mode.', hint: 'Draw Mode is the pencil button in the control bar. With it on, one click adds a note.',
            check: s => s.draw, at: () => [['draw-mode', 'Or press B']] },
          { why: "A kick on every beat is called four on the floor. It gives dancers a steady pulse to follow.", text: 'Draw a kick on every beat: steps 1, 5, 9 and 13 of the Kick row.', hint: 'In Draw Mode, click a cell to add a note and click a note to delete it. Bold columns mark the beats.', check: s => sameSteps(steps(work(s, 0, 0), KICK), [0, 4, 8, 12]), at: s => missing(s, 0, 0, KICK, [0, 4, 8, 12]) },
          { why: "Beats 2 and 4 are the backbeat. The kick says where the bar is, the clap says where to move.", text: 'Add claps on beats 2 and 4 (steps 5 and 13).', hint: 'Kick on every beat plus clap on 2 and 4 is the base of most house and pop.', check: s => sameSteps(steps(work(s, 0, 0), CLAP), [4, 12]), at: s => missing(s, 0, 0, CLAP, [4, 12]) },
          { why: "Undo makes every idea free to try. If it does not work, one shortcut takes you back to where you were.",
            text: 'Try an idea: add a kick on step 11. Then take it back with [[Cmd+Z]].', hint: 'Step 11 is in the Kick row, two cells before beat 4. Undo takes back your last change. Press the keys: the check wants the shortcut.',
            check: (s, log) => sameSteps(steps(work(s, 0, 0), KICK), [0, 4, 8, 12]) && used(log, 'toggleNote') && used(log, 'undo:kbd'),
            at: s => (steps(work(s, 0, 0), KICK).includes(10) ? [['undo', 'Press ⌘Z']] : missing(s, 0, 0, KICK, [10])) },
          { why: "Undo and Redo together are a switch for your last idea: without it, with it. Listen to both and keep the one that sounds better.",
            text: 'Bring the kick back with Redo: [[Cmd+Shift+Z]].', hint: 'Redo repeats the step that Undo took back. On Windows, Live uses Ctrl+Y for Redo. Both work here.',
            check: (s, log) => steps(work(s, 0, 0), KICK).includes(10) && used(log, 'redo:kbd'), at: () => [['redo', 'Press ⌘⇧Z']] },
          { text: 'Launch the clip and listen.', hint: 'Use the ▶ on the clip in the grid.', check: s => s.playingSlot[0] === 0 && s.playing, at: () => [['launch-0-0', 'Click ▶']] },
        ],
      },
      {
        id: 'duplicate', inLive: ["Select a clip and press Cmd+D to duplicate it.", "Change one note in the copy and compare the two clips.", "Select a clip, press Cmd+C, click another slot and press Cmd+V to paste a copy there.", "Delete a clip with the Delete key."], title: 'Duplicate & delete', blurb: 'Make variations fast.',
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 0, s: 0 } }), [], { armed: [1, 2] }),
        steps: [
          { text: 'Select the clip in slot 1 and press [[Cmd+D]] to duplicate it.', hint: 'The copy lands in the next empty slot below.', check: (s, log) => !!clipAt(s, 0, 1) && used(log, 'duplicateClip:kbd'), at: () => [['slot-0-0', 'Select, then ⌘D']] },
          { why: "Songs are built from small variations. Change one thing in a copy and the loop feels new without losing the groove.", text: 'In the copy, add an open hat on step 15.', hint: 'Make sure the copy (slot 2) is selected before you draw.', check: s => steps(clipAt(s, 0, 1), OPEN_HAT).includes(14), at: s => missing(s, 0, 1, OPEN_HAT, [14]) },
          { text: 'Launch slot 1, then slot 2, and hear the difference.', hint: 'Live switches clips on the next bar so they stay in time.', check: (s, log) => used(log, 'launch') && s.playingSlot[0] === 1, at: s => [[s.playingSlot[0] === 0 ? 'launch-0-1' : 'launch-0-0', 'Click ▶']] },
          { why: "Duplicate always fills the slot below. With Copy and Paste you choose the slot yourself. That is how you build a new scene from parts you already have.",
            text: 'Copy the variation to slot 3. Select the clip in slot 2 and press [[Cmd+C]]. Then click the empty slot 3 and press [[Cmd+V]].', hint: 'Click the name of the clip, not its ▶, to select it. Slot 3 is the third row of the Drums track.',
            check: (s, log) => !!clipAt(s, 0, 2) && used(log, 'pasteClip:kbd'), at: () => [['slot-0-1', 'Select, then ⌘C'], ['slot-0-2', 'Then click here, ⌘V']] },
          { text: 'Select the original in slot 1 and press [[Delete]].', hint: 'Backspace works too.', check: s => !clipAt(s, 0, 0) && !!clipAt(s, 0, 1), at: () => [['slot-0-0', 'Select, then Delete']] },
        ],
      },
    ],
  },
  {
    n: '03', title: 'Beats', free: false,
    lessons: [
      {
        id: 'backbeat', inLive: ["In a Drum Rack clip, add snares on beats 2 and 4.", "Add closed hats on every 8th note and one open hat before the bar ends."], title: 'The backbeat', blurb: 'Snares, hats, open hats.',
        setup: band(rig([[0, 0, clip('Beat', every(KICK, [0, 4, 8, 12], 1, 112))], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 0, s: 0 } }), [HOOKS], { armed: [0, 1, 2, 3] }),
        steps: [
          { why: "Kick on 1 and 3, snare on 2 and 4: your ear hears this as a complete rhythm even with nothing else playing.", text: 'Add snares on beats 2 and 4 (steps 5 and 13).', hint: 'The backbeat. Almost every genre uses it.', check: s => sameSteps(steps(work(s, 0, 0), SNARE), [4, 12]), at: s => missing(s, 0, 0, SNARE, [4, 12]) },
          { why: "Hats fill the space between kick and snare. They set how fast the track feels, even when the tempo stays the same.", text: 'Add closed hats on every 8th note: steps 1, 3, 5, 7, 9, 11, 13, 15.', hint: 'Every second column.', check: s => sameSteps(steps(work(s, 0, 0), HAT), [0, 2, 4, 6, 8, 10, 12, 14]), at: s => missing(s, 0, 0, HAT, [0, 2, 4, 6, 8, 10, 12, 14]) },
          { why: "An open hat just before the bar ends pulls the ear into the next bar.", text: 'Replace the closed hat on step 15 with an open hat.', hint: 'Double-click the closed hat on step 15 to delete it, then double-click the same step in the Open Hat row. Open hats ring longer.', check: s => steps(work(s, 0, 0), OPEN_HAT).includes(14) && !steps(work(s, 0, 0), HAT).includes(14),
            at: s => steps(work(s, 0, 0), HAT).includes(14) ? inClip(s, 0, 0, [['cell-42-14', s.draw ? 'Click to delete' : 'Double-click to delete']]) : missing(s, 0, 0, OPEN_HAT, [14]) },
        ],
      },
      {
        id: 'velocity', inLive: ["Open the Velocity lane under the note editor.", "Select a note and drag its velocity marker down.", "Lower every second hat and listen to the groove change."], title: 'Ghost notes', blurb: 'Velocity gives a beat its feel.',
        setup: band(rig([[0, 0, clip('Beat', [...every(KICK, [0, 4, 8, 12]), ...every(SNARE, [4, 12]), ...every(HAT, [0, 2, 4, 6, 8, 10, 12, 14])])], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 0, s: 0 } }), [], { armed: [0, 1, 2] }),
        steps: [
          { text: 'Add a snare on step 8.', hint: 'Just before beat 3.', check: s => steps(work(s, 0, 0), SNARE).includes(7), at: s => missing(s, 0, 0, SNARE, [7]) },
          { why: "A quiet extra snare is a ghost note. You feel it more than you hear it, and it makes a programmed beat sound played.", text: 'With that note selected, lower its velocity below 50. Drag its marker in the Velocity Editor down, or type 40 and press [[Enter]].', hint: 'A new note is selected automatically. The Velocity Editor under the grid shows one marker per note. [[Cmd+↓]] also lowers the selected note.', check: s => !!work(s, 0, 0)?.notes.some(x => x.pitch === SNARE && x.step === 7 && x.vel < 50),
            at: s => inClip(s, 0, 0, [[`vel-${SNARE}-7`, 'Drag down']]) },
          { why: "A drummer never hits every hat equally hard. Loud and soft in turn is what makes a loop groove.", text: 'Set the hats on steps 3, 7, 11 and 15 to velocity below 80.', hint: 'Select a hat, then lower it. Softer off-beats give the loop movement.', check: s => [2, 6, 10, 14].every(st => work(s, 0, 0)?.notes.some(x => x.pitch === HAT && x.step === st && x.vel < 80)),
            at: s => {
              const c = work(s, 0, 0)
              const next = [2, 6, 10, 14].find(st => !c?.notes.some(x => x.pitch === HAT && x.step === st && x.vel < 80))
              if (next === undefined) return []
              const i = c?.notes.findIndex(x => x.pitch === HAT && x.step === next) ?? -1
              return inClip(s, 0, 0, s.selNotes.includes(i) ? [[`vel-${HAT}-${next}`, 'Drag down']] : [[`cell-${HAT}-${next}`, 'Click to select']])
            } },
        ],
      },
      {
        id: 'length', inLive: ["Click the loop brace and press Cmd+D, or choose Duplicate Loop from the Edit menu.", "Add a short fill in the last beat of bar 2."], title: 'Two-bar loops', blurb: 'Duplicate the loop, add a fill.',
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 0, s: 0 } }), [PERCUSSION, HOOKS], { armed: [1, 2, 3, 4] }),
        steps: [
          { why: "Duplicate Loop doubles the clip and copies the notes, so bar 2 starts as an exact copy of bar 1. You keep the groove and only change the ending.",
            text: 'Click the loop brace above the notes to select it, then press [[Cmd+D]] to duplicate the loop.', hint: 'The loop brace is the bar that spans the clip, just above the beat ruler. The Edit menu in Live has the same command: Duplicate Loop.',
            check: s => work(s, 0, 0)?.bars === 2 && sameSteps(steps(work(s, 0, 0), KICK).filter(x => x >= 16 && x < 30), [16, 20, 24, 28]), at: s => inClip(s, 0, 0, [['loop-brace', s.loopSel ? 'Then press ⌘D' : 'Click']]) },
          { why: "A fill breaks the pattern for a moment, so the return to beat 1 feels like an arrival.", text: 'Bar 2 is now a copy of bar 1. Change only its ending: add kicks on steps 31 and 32.', hint: 'Bar 2 starts at step 17. Steps 31 and 32 are the last two cells of the Kick row. Leave the rest of bar 2 as it is.', check: s => [30, 31].every(st => steps(work(s, 0, 0), KICK).includes(st)), at: s => missing(s, 0, 0, KICK, [30, 31]) },
          { text: 'Launch it and listen to the turnaround.', hint: 'The fill pushes the loop back to the top.', check: s => s.playingSlot[0] === 0 && s.playing, at: () => [['launch-0-0', 'Click ▶']] },
        ],
      },
    ],
  },
  {
    n: '04', title: 'Bass & Harmony', free: false,
    lessons: [
      {
        id: 'bassline', inLive: ["Load a bass sound from Sounds > Bass onto a new MIDI track.", "Draw root notes first, then add one or two other notes from the scale.", "Launch the scene to hear it with your drums."], title: 'A bassline', blurb: 'Piano roll basics.',
        setup: band(rig([[0, 0, BEAT], [1, 0, clip('Bass', [])], [2, 0, KEYS_CM]], { sel: { t: 1, s: 0 } }), VAMP),
        steps: [
          { why: "C is the root note here, the note the track is built on. A bass that keeps returning to the root sounds stable.", text: 'Draw C1 on steps 1 and 9.', hint: 'Rows are pitches. Find C1 on the keys at the left. Scroll up or down for other octaves.', check: s => sameSteps(steps(work(s, 1, 0), 36), [0, 8]), at: s => missing(s, 1, 0, 36, [0, 8]) },
          { why: "G is the fifth of C and A# belongs to C minor. Notes from the scale sound right over the root; other notes sound like mistakes.", text: 'Add G1 on step 7 and A#1 on step 13.', hint: 'G1 is 7 rows above C1. A#1 is 10 rows above.', check: s => steps(work(s, 1, 0), 43).includes(6) && steps(work(s, 1, 0), 46).includes(12), at: s => [...missing(s, 1, 0, 43, [6]), ...missing(s, 1, 0, 46, [12])] },
          { text: 'Launch Scene 1 to hear drums and bass together.', hint: 'Scene buttons are in the Main column.', check: s => s.playingSlot[0] === 0 && s.playingSlot[1] === 0, at: () => [['scene-0', 'Click']] },
        ],
      },
      {
        id: 'transpose', inLive: ["Click in the note editor and press Cmd+A to select all notes.", "Press Shift+Up or Shift+Down to move them by an octave.", "Press Up or Down to move them by one semitone."], title: 'Transpose', blurb: 'Select notes, move them by key.',
        // Drums and percussion only: they have no pitch, so the bass sounds right in every key the learner moves it to.
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS_A]], { sel: { t: 1, s: 0 } }), [PERCUSSION], { armed: [0, 1, 3] }),
        steps: [
          { text: 'Click any note in the editor, then press [[Cmd+A]] to select every note.', hint: 'Selected notes get a white outline. Arrow keys act on the selection.', check: s => { const c = work(s, 1, 0); return !!c && c.notes.length > 0 && s.selNotes.length === c.notes.length }, at: s => inClip(s, 1, 0, [['cell-36-0', 'Click, then ⌘A']]) },
          { why: "An octave up is the same note, higher. The bassline keeps its shape but sits in a different place in the mix.", text: 'Move the selection up one octave with [[Shift+↑]].', hint: 'Shift plus arrow moves notes by 12 semitones.', check: s => shifted(work(s, 1, 0), 12), at: s => inClip(s, 1, 0, ['roll']) },
          { text: 'Bring it back down with [[Shift+↓]].', hint: 'Same idea, other direction.', check: s => shifted(work(s, 1, 0), 0), at: s => inClip(s, 1, 0, ['roll']) },
          { why: "Moving every note by the same amount changes the key but keeps the melody. This is how you fit a loop to a singer or another sample.", text: 'Now move it up a fifth: press [[↑]] seven times.', hint: 'Plain arrows move by one semitone. A fifth is seven semitones.', check: s => shifted(work(s, 1, 0), 7), at: s => inClip(s, 1, 0, ['roll']) },
        ],
      },
      {
        id: 'chords', inLive: ["Load a piano or pad sound on a new MIDI track.", "Draw three notes on the same position: root, 3 semitones up, 7 semitones up.", "Build a second chord the same way on another root.", "Select the notes of a chord, press Cmd+C, click in the note editor where the copy should start and press Cmd+V."], title: 'Chords', blurb: 'Stack notes, build harmony.',
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS_CF]]), [PERCUSSION], { armed: [0, 1, 3] }),
        steps: [
          { text: 'Create a MIDI clip in slot 1 of the Keys track.', hint: 'Double-click the empty slot, or select it and press Cmd+Shift+M.', check: s => !!clipAt(s, 2, 0), at: () => [['slot-2-0', 'Double-click']] },
          { why: "A minor chord is root, minor third (3 semitones up) and fifth (7 up). The minor third gives it the dark colour.", text: 'Draw a C minor chord on step 1: C3, D#3 and G3.', hint: 'Three notes in the same column play together.', check: s => hasChord(work(s, 2, 0), 0, [60, 63, 67]), at: s => [60, 63, 67].flatMap(p => missing(s, 2, 0, p, [0])) },
          { why: "F is the fourth note of C minor. Moving from the chord on the root to the chord on the fourth is one of the most used changes in music.", text: 'Draw an F minor chord on step 9: F3, G#3 and C4.', hint: 'Cm to Fm is a i–iv move. Moody and very common.', check: s => hasChord(work(s, 2, 0), 8, [65, 68, 72]), at: s => [65, 68, 72].flatMap(p => missing(s, 2, 0, p, [8])) },
          { why: "A chord that is played twice gives the bar a rhythm. Copying it is faster than drawing it again, and the copy cannot have a wrong note.",
            text: 'Repeat the first chord on beat 2. Select its three notes and press [[Cmd+C]]. Click the empty grid on step 5, then press [[Cmd+V]].',
            hint: 'Drag a rectangle around the three notes, or click one and Shift-click the others. A click on an empty part of the grid sets the insert marker, and the paste starts there. If Draw Mode is on, press B first to switch it off.',
            check: (s, log) => hasChord(work(s, 2, 0), 4, [60, 63, 67]) && used(log, 'pasteNotes:kbd'),
            at: s => inClip(s, 2, 0, [['cell-60-0', 'Select the chord, then ⌘C'], ['cell-67-4', 'Then click here, ⌘V']]) },
        ],
      },
    ],
  },
  {
    n: '05', title: 'Mixing', free: false,
    lessons: [
      {
        id: 'mute-solo', inLive: ["Click a Track Activator (the numbered button) to mute a track.", "Click S to solo. Cmd-click S to solo several tracks."], title: 'Mute & solo', blurb: 'Focus on one part.',
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]]), [PERCUSSION, HOOKS, PAD]),
        steps: [
          { text: 'Launch Scene 1.', hint: 'Main column, first row.', check: s => s.playingSlot.every(p => p === 0), at: () => [['scene-0', 'Click']] },
          { why: "You cannot fix what you cannot hear. Solo a part to judge it, then judge it again in the full mix.", text: 'Solo the Bass track with its S button.', hint: 'Solo mutes everything else so you can hear one part.', check: s => s.tracks[1].solo, at: () => [['solo-1', 'Click']] },
          { text: 'Unsolo the Bass, then mute the Keys with the numbered Track Activator.', hint: 'In Live, the numbered yellow button is the mute switch.', check: s => !s.tracks[1].solo && s.tracks[2].mute, at: s => [s.tracks[1].solo ? ['solo-1', 'Click to unsolo'] : ['activator-2', 'Click to mute']] },
        ],
      },
      {
        id: 'volume', inLive: ["Start with every fader down, then bring up the drums first.", "Add the bass, then the rest, and keep the Main meter below 0 dB.", "Double-click a fader to reset it to 0 dB."], title: 'Gain staging', blurb: 'Faders and balance.',
        // Bass and keys start too loud: bringing them down is the lesson.
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]]), [PERCUSSION, HOOKS, PAD], { mix: [{}, { volume: 0 }, { volume: 0 }] }),
        steps: [
          { why: "Mixing is mostly turning things down. Each part needs its own level, and not everything can be loud.", text: 'Pull the Keys fader down to -10 dB or lower.', hint: 'Drag the fader, or click it and use the arrow keys.', check: s => s.tracks[2].volume <= -10, at: () => [['fader-2', 'Drag down']] },
          { why: "Leave room below 0 dB. Tracks add up, and a master that goes over 0 dB distorts.", text: 'Set the Bass fader between -6 and -3 dB.', hint: 'Watch the dB readout under the fader.', check: s => s.tracks[1].volume >= -6 && s.tracks[1].volume <= -3, at: () => [['fader-1', 'Drag to −4 dB']] },
          { text: 'Launch Scene 1 and listen to the balance.', hint: 'Drums should lead, bass supports, keys sit behind.', check: s => s.playingSlot.every(p => p === 0), at: () => [['scene-0', 'Click']] },
        ],
      },
      {
        id: 'pan', inLive: ["Pan two parts that play in the same range to opposite sides.", "Keep kick and bass in the centre.", "Double-click a pan knob to reset it."], title: 'Stereo placement', blurb: 'Pan knobs and resets.',
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]]), [PERCUSSION, HOOKS, PAD]),
        steps: [
          { why: "Parts that share the centre mask each other. Moving one to the side makes both easier to hear.", text: 'Pan the Keys to 30R or further right.', hint: 'Drag the pan knob up to turn it right.', check: s => s.tracks[2].pan >= 30, at: () => [['pan-2', 'Drag up']] },
          { why: "Kick and bass normally stay in the centre, because low sounds lose power when they sit on one side.", text: 'Pan the Drums slightly left, between 10L and 20L.', hint: 'Small moves create width without losing the center.', check: s => s.tracks[0].pan <= -10 && s.tracks[0].pan >= -20, at: () => [['pan-0', 'Drag down a little']] },
          { text: 'Double-click the Drums pan knob to reset it to center.', hint: 'Double-click resets most controls to default in Live.', check: s => s.tracks[0].pan === 0, at: () => [['pan-0', 'Double-click']] },
        ],
      },
    ],
  },
  {
    n: '06', title: 'Effects', free: false,
    lessons: [
      {
        id: 'filter', inLive: ["Drag Auto Filter from Audio Effects onto a track.", "Sweep the Frequency while the clip plays.", "Toggle the device with its on/off switch to compare."], title: 'Auto Filter', blurb: 'Your first audio effect.',
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 1, s: 0 } }), [PERCUSSION], { armed: [0, 1, 2, 3] }),
        steps: [
          { text: 'Drag Auto Filter from the Browser onto the Bass track.', hint: 'Or select the Bass track and double-click Auto Filter in the Browser.', check: s => !!device(s, 1, 'Auto Filter'), at: () => [['browser-Auto Filter', 'Drag onto Bass'], 'track-1'] },
          { why: "A low-pass filter removes the highs. Closing and opening it is the classic way to build tension before a drop.", text: 'Turn the Frequency knob below 600 Hz.', hint: 'Drag the knob down. Launch Scene 1 to hear it close.', check: s => (device(s, 1, 'Auto Filter')?.p.freq ?? 1e9) < 600, at: s => onTrack(s, 1, [['knob-1-freq', 'Drag down']]) },
          { why: "Resonance adds a peak at the cutoff. It gives the filter a voice of its own: the sweep you hear in house and techno.", text: 'Raise the Resonance above 50%.', hint: 'Resonance boosts frequencies around the cutoff.', check: s => (device(s, 1, 'Auto Filter')?.p.res ?? 0) > 0.5, at: s => onTrack(s, 1, [['knob-1-res', 'Drag up']]) },
          { why: "Always compare with the effect off. If you cannot hear a clear improvement, remove the effect.", text: 'Switch the device off and on again with its power button.', hint: 'The round button at the top-left of the device. Use it to A/B any effect.', check: (s, log) => log.filter(e => e === 'toggleDevice').length >= 2 && !!device(s, 1, 'Auto Filter')?.on, at: s => onTrack(s, 1, [['power-1', 'Click twice']]) },
        ],
      },
      {
        id: 'reverb', inLive: ["Drag Reverb onto a track with chords or a snare.", "Change the Decay Time and listen to the room size.", "Set Dry/Wet near 20% for a natural amount.", "Click a knob, type a number and press Enter to set an exact value. Press Delete to return the knob to its default."], title: 'Space with reverb', blurb: 'Decay and dry/wet.',
        // A dry rhythm section next to the keys: the room is easier to hear against it.
        setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 2, s: 0 } }), [], { armed: [0, 1] }),
        steps: [
          { text: 'Add Reverb to the Keys track.', hint: 'Drag it from the Browser or double-click it with the Keys track selected.', check: s => !!device(s, 2, 'Reverb'), at: () => [['browser-Reverb', 'Double-click'], 'track-2'] },
          { why: "Reverb places a sound in a room. A long decay pushes it far away, a short one keeps it close.", text: 'Set Decay to 4 s or longer.', hint: 'Longer decay means a bigger room.', check: s => (device(s, 2, 'Reverb')?.p.decay ?? 0) >= 4, at: s => onTrack(s, 2, [['knob-2-decay', 'Drag up']]) },
          { why: "Too much reverb washes a mix out. In real tracks, 10 to 25% is common. 50% here is so you clearly hear it.", text: 'Set Dry/Wet to 50% or more and launch the clip.', hint: 'Wet is the effect. Dry is the original sound.', check: s => (device(s, 2, 'Reverb')?.p.mix ?? 0) >= 0.5 && s.playingSlot[2] === 0,
            at: s => (device(s, 2, 'Reverb')?.p.mix ?? 0) >= 0.5 ? [['launch-2-0', 'Click ▶']] : onTrack(s, 2, [['knob-2-mix', 'Drag up']]) },
          { why: "When you know the number you want, typing is faster and more exact than dragging. A decay between 1 and 2 seconds suits most chords.",
            text: 'That room is huge. Set the Decay to exactly 1.5 s: click the Decay knob, type 1.5 and press [[Enter]].', hint: 'Click the knob first, so that it has the focus. For small changes with the mouse, hold Shift while you drag: the knob moves in finer steps.',
            check: s => device(s, 2, 'Reverb')?.p.decay === 1.5, at: s => onTrack(s, 2, [['knob-2-decay', 'Click, type 1.5, Enter']]) },
          { why: "The default is a safe place to start again when you have turned a control too far.",
            text: 'Return the Dry/Wet to its default: click the Dry/Wet knob and press [[Delete]].', hint: 'A double-click on the knob does the same.',
            check: s => device(s, 2, 'Reverb')?.p.mix === 0.3, at: s => onTrack(s, 2, [['knob-2-mix', 'Click, then Delete']]) },
        ],
      },
      {
        id: 'compressor', inLive: ["Drag Compressor onto your drum track.", "Lower the Threshold until the gain reduction meter moves.", "Raise the Ratio and listen to the drums get tighter."], title: 'Glue the drums', blurb: 'Threshold and ratio.',
        setup: band(rig([[0, 0, BEAT_B], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 0, s: 0 } }), [], { armed: [0, 1, 2] }),
        steps: [
          { text: 'Add a Compressor to the Drums.', hint: 'Browser, Audio Effects, Compressor.', check: s => !!device(s, 0, 'Compressor'), at: () => [['browser-Compressor', 'Double-click'], 'track-0'] },
          { why: "A compressor turns down the loud moments, so the quiet ones seem louder. Drums sound tighter and more even.", text: 'Lower the Threshold to -24 dB or below.', hint: 'Anything louder than the threshold gets compressed.', check: s => (device(s, 0, 'Compressor')?.p.threshold ?? 0) <= -24, at: s => onTrack(s, 0, [['knob-0-threshold', 'Drag down']]) },
          { why: "The ratio is how hard the compressor works. 2:1 is gentle glue, 4:1 is clearly audible, 10:1 and up flattens the sound.", text: 'Set the Ratio to 4:1 or higher.', hint: 'At 4:1, a signal 4 dB over the threshold comes out 1 dB over.', check: s => (device(s, 0, 'Compressor')?.p.ratio ?? 0) >= 4, at: s => onTrack(s, 0, [['knob-0-ratio', 'Drag up']]) },
        ],
      },
    ],
  },
  {
    n: '07', title: 'Capstone', free: false,
    lessons: [
      {
        // No `at` targets on purpose: the guide stays quiet in the exam.
        id: 'capstone', inLive: ["Build the same loop in Live: drums, bass, chords, one effect.", "Then press Tab and record your scenes into Arrangement View to make a first song structure."], title: 'Make a loop from scratch', blurb: 'Everything, no hand-holding.',
        // The band waits on C minor: percussion, the kalimba's hook and strings play along with whatever the learner builds.
        setup: band(rig([]), VAMP, { armed: [3, 4, 5] }),
        steps: [
          { text: 'In Scene 1, make a Drums clip with a kick on every beat.', hint: 'Create the clip, then kicks on steps 1, 5, 9, 13.', check: s => [0, 4, 8, 12].every(st => steps(clipAt(s, 0, 0), KICK).includes(st)) },
          { text: 'In Scene 1, make a Bass clip with at least 4 notes.', hint: 'Start on the root. Repeat it. Then add one passing note.', check: s => (clipAt(s, 1, 0)?.notes.length ?? 0) >= 4 },
          { text: 'In Scene 1, make a Keys clip with at least one three-note chord.', hint: 'Three notes on the same step.', check: s => !!clipAt(s, 2, 0)?.notes.some(a => clipAt(s, 2, 0)!.notes.filter(b => b.step === a.step).length >= 3) },
          { text: 'Put Reverb on the Keys, then launch Scene 1.', hint: 'You know how to do this now.', check: s => !!device(s, 2, 'Reverb') && s.playingSlot.every(p => p === 0) },
        ],
      },
    ],
  },
]

// The course order. Lessons are written in topic files (core, theory, ear); here they are put in teaching order:
// music first (lesson 1 launches clips), theory where the learner needs it, and an ear drill to close a module.
// A lesson may only use what an earlier one taught (e.g. ear-beat needs the sounds from backbeat).
const PLAN: [title: string, free: boolean, ids: string[]][] = [
  ['First sounds', true, ['launch', 'transport', 'first-clip']],
  ['Clips', true, ['draw', 'duplicate', 'views']],
  ['Beats', false, ['backbeat', 'velocity', 'length', 'th-groove', 'ear-beat']],
  ['Bass & Harmony', false, ['bassline', 'transpose', 'th-major-minor', 'chords', 'note-length']],
  ['Music basics', false, ['th-scales', 'th-bass-kick', 'ear-bass', 'add-track']],
  ['Mixing', false, ['mute-solo', 'volume', 'pan', 'ear-mix']],
  ['Effects', false, ['filter', 'eq', 'reverb', 'delay', 'compressor', 'sidechain', 'fx-order', 'ear-ab']],
  ['Arrangement', false, ['arr-record', 'arr-edit', 'arr-loop', 'subtract', 'auto-fade', 'auto-filter', 'export']],
  ['Capstone', false, ['capstone', 'finish']],
]
const WRITTEN = [...[...CORE, ...THEORY, ...EAR].flatMap(m => m.lessons), ...MORE]
const unplaced = WRITTEN.filter(l => PLAN.filter(p => p[2].includes(l.id)).length !== 1).map(l => l.id)
if (unplaced.length) throw new Error(`lessons not placed exactly once in PLAN: ${unplaced}`)

export const MODULES: Module[] = PLAN.map(([title, free, ids], i) =>
  ({ n: String(i + 1).padStart(2, '0'), title, free, lessons: ids.map(id => WRITTEN.find(l => l.id === id)!) }))

export const LESSONS = MODULES.flatMap(m => m.lessons.map(l => ({ ...l, intro: INTROS[l.id]?.[0], module: m })))
/** Spoken sign-off for a lesson (a few variants, so it does not repeat every time). */
export const outroFor = (id: string) => OUTROS[LESSONS.findIndex(l => l.id === id) % OUTROS.length][0]
export const lessonById = (id: string) => LESSONS.find(l => l.id === id)
export const XP_PER_STEP = 10
export const XP_PER_LESSON = 50
