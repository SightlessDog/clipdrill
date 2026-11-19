// Lessons added after the first course: skills every Live course teaches that the first version left out.
// The course order is set in PLAN (src/lessons.ts).
import type { Action, ArrClip, Clip, DawState } from '../daw/model.ts'
import { HAT, reduce } from '../daw/model.ts'
import { review, type Rule } from '../coach.ts'
import {
  BASS, BASS_A, BASS_B, BEAT, BEAT_B, BEAT_FLAT, HOOKS, KALIMBA_A, KALIMBA_B, KEYS, KEYS_A, KEYS_B, PAD, PERC, PERCUSSION, SHAKE, STABS,
  answered, band, clip, device, inClip, n, onTrack, rig, used, work, type Lesson, type Move,
} from './kit.ts'

type A = Action & { via?: 'kbd' | 'mouse' }
const k = (a: Action): A => ({ ...a, via: 'kbd' })
const note = (s: DawState, t: number, pitch: number, step: number) => work(s, t, 0)?.notes.find(x => x.pitch === pitch && x.step === step)
const pick = (t: number, pitch: number, step: number) => (s: DawState): A =>
  ({ type: 'selectNote', i: s.tracks[t].clips[0]!.notes.findIndex(x => x.pitch === pitch && x.step === step) })

const dev = (s: DawState, t: number) => s.tracks[t].devices[s.tracks[t].devices.length - 1].id
const param = (t: number, key: string, value: number) => (s: DawState): A => ({ type: 'param', t, id: dev(s, t), key, value })
const eq = (s: DawState) => device(s, 2, 'EQ Eight')?.p
const delay = (s: DawState) => device(s, 2, 'Delay')?.p

// ---- Arrangement ----
const arrHas = (s: DawState, t: number, name: string) => s.arr[t].some(c => c.clip.name === name)
const arrAt = (s: DawState, t: number, start: number) => s.arr[t].findIndex(c => c.start === start)
const rec = (t: number, slot: number, start: number): A => ({ type: 'arrRecord', t, slot, start, len: 32 })
/** Two bars per clip, from bar 1 on. Null: the track rests for those two bars. */
const lane = (...clips: (Clip | null)[]): ArrClip[] => clips.flatMap((clip, i) => (clip ? [{ start: i * 32, len: 32, clip: structuredClone(clip) }] : []))
// Scene 1 is the first half of the progression (Cm, Ab) with drums, bass and a shaker. Scene 2 is the second half
// (Eb, Bb) and brings in the chords, the congas and the kalimba's answer.
const TWO_SCENES: [number, number, Clip][] = [[0, 0, BEAT], [1, 0, BASS_A], [0, 1, BEAT_B], [1, 1, BASS_B], [2, 1, KEYS_B]]
const scenes = (patch: Partial<DawState> = {}) => band(rig(TWO_SCENES, patch), [['perc', [SHAKE, PERC]], ['pluck', [null, KALIMBA_B]]])
/** The two scenes as an eight-bar song: each half twice. The chords play from bar 1, the kalimba from bar 3. */
const song = (patch: Partial<DawState> = {}) => (): DawState => ({
  ...scenes(patch)(), view: 'arrangement',
  arr: [lane(BEAT, BEAT, BEAT_B, BEAT_B), lane(BASS_A, BASS_A, BASS_B, BASS_B), lane(KEYS_A, KEYS_A, KEYS_B, KEYS_B), lane(SHAKE, SHAKE, PERC, PERC), lane(null, KALIMBA_A, KALIMBA_B, KALIMBA_B)],
})
// ---- automation ----
const FILTER = 9100, FREQ = `${FILTER}:freq`
const pts = (s: DawState, id: string) => s.auto[2][id] ?? []
const low = (s: DawState, id: string) => pts(s, id).some(p => p.step <= 8 && p.v < 0.3)
const high = (s: DawState, id: string, bar: number) => pts(s, id).some(p => Math.abs(p.step - (bar - 1) * 16) <= 8 && p.v > 0.7)
const point = (id: string, bar: number, v: number): A => ({ type: 'autoPoint', t: 2, id, step: (bar - 1) * 16, v })
const PLAY: A[] = [{ type: 'insert', step: 0 }, { type: 'togglePlay' }]

const comp = (s: DawState) => device(s, 1, 'Compressor')?.p
const SUB = clip('Sub', [n(36, 0, 16)])

// ---- loop to song: the set check rules (src/coach.ts) are the step checks ----
const BLOCK = 8 * 16
/** A clip looped in 8-bar blocks, `count` times from bar 1. */
const blocks = (c: Clip, count: number): ArrClip[] => Array.from({ length: count }, (_, i) => ({ start: i * BLOCK, len: BLOCK, clip: structuredClone(c) }))
const songEnd = (s: DawState) => Math.max(0, ...s.arr.flat().map(c => c.start + c.len))
const MIX: Rule[] = ['duck', 'lowcut', 'hats', 'hot', 'reverb', 'solo'], SHAPE: Rule[] = ['loop', 'short', 'start', 'same']
const open = (s: DawState, rules: Rule[]) => review(s).find(f => rules.includes(f.id))
const status = (s: DawState, rules: Rule[]) => open(s, rules)?.title ?? 'All checks pass'

// ---- the Arrangement Loop ----
const B = 16
// ---- device order: the same two devices with the same settings, in the order given ----
const CHAIN = { Saturator: { drive: 18, output: -8 }, Reverb: { decay: 2.5, mix: 0.35 } }
const chained = (...order: (keyof typeof CHAIN)[]) => () => {
  let s = band(rig([[0, 0, BEAT]]))()
  for (const type of order) {
    s = reduce(s, { type: 'addDevice', t: 0, device: type })
    const id = s.tracks[0].devices[s.tracks[0].devices.length - 1].id
    for (const [key, value] of Object.entries(CHAIN[type])) s = reduce(s, { type: 'param', t: 0, id, key, value })
  }
  return s
}
const place = (s: DawState, type: string) => s.tracks[0].devices.findIndex(d => d.type === type)
const idOf = (s: DawState, type: string) => device(s, 0, type)!.id

// One bar of C minor for the lesson on note length: two short chords (C minor, F minor with C at the bottom) and a bass riff.
const PAIR = clip('Chords', [...[60, 63, 67].map((p, i) => n(p, 0, 2, [70, 66, 78][i])), ...[60, 65, 68].map((p, i) => n(p, 8, 2, [68, 72, 76][i]))])
const RIFF = clip('Bass', [n(36, 0, 2, 96), n(36, 3, 1, 88), n(43, 6, 2, 100), n(46, 12, 2, 92)])

export const MORE: Lesson[] = [
  {
    id: 'note-length', title: 'Short and long notes', blurb: 'Change how long a note lasts.',
    inLive: ['Drag the right edge of a note to change its length.', 'Select several notes and press Shift+Right or Shift+Left to change them together.', 'Play the same chords once as short stabs and once as long held notes.'],
    setup: band(rig([[0, 0, BEAT], [1, 0, RIFF], [2, 0, PAIR]], { sel: { t: 2, s: 0 } }), [PERCUSSION], { armed: [0, 1, 3] }),
    steps: [
      { text: 'Launch the Chords clip and listen. Every note lasts 2 steps: short stabs.', hint: 'Click ▶ on the left edge of the Chords clip.', check: s => s.playing && s.playingSlot[2] === 0, at: () => [['launch-2-0', 'Click ▶']] },
      {
        why: 'Length decides the character of a part. Short notes are rhythmic stabs. Long notes become a pad that fills the space.',
        text: 'Click a note in the editor, press [[Cmd+A]] to select all notes, then press [[Shift+→]] until every note lasts 8 steps.',
        hint: 'Shift plus the right arrow makes the selected notes one step longer. Press it six times.',
        check: s => { const c = work(s, 2, 0); return !!c && c.notes.length === 6 && c.notes.every(x => x.len === 8) },
        at: s => inClip(s, 2, 0, ['roll']),
      },
      {
        why: 'In the bass, a long note holds the low end. A short note leaves room for the kick.',
        text: 'Open the Bass clip. Drag the right edge of the first note (C1) to the right until it lasts 3 steps.',
        hint: 'Move the pointer to the right end of the note until the cursor is a double arrow, then drag.',
        check: s => note(s, 1, 36, 0)?.len === 3,
        at: s => inClip(s, 1, 0, [['cell-36-1', 'Drag this edge →']]),
      },
      {
        text: 'Now make the last note (A#1 on step 13) 1 step long. Drag its right edge to the left, or select the note and press [[Shift+←]].',
        hint: 'A note cannot be shorter than one step of the grid.',
        check: s => note(s, 1, 46, 12)?.len === 1,
        at: s => inClip(s, 1, 0, [['cell-46-13', '← Drag this edge']]),
      },
    ],
  },
  {
    id: 'eq', title: 'EQ: make room', blurb: 'Cut what a part does not need.',
    inLive: ['Drag EQ Eight onto a chord or pad track.', 'Switch filter 1 to a low cut and raise its frequency until the part gets thin, then go back a little.', 'Boost one peak filter, sweep its frequency to find a harsh area, then turn the boost into a small cut.'],
    setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 2, s: 0 } }), [PERCUSSION, HOOKS]),
    steps: [
      { text: 'Drag EQ Eight from the Browser onto the Keys track.', hint: 'Or select the Keys track and double-click EQ Eight in the Browser.', check: s => !!eq(s), at: () => [['browser-EQ Eight', 'Drag onto Keys'], 'track-2'] },
      {
        why: 'Chords carry low frequencies that nobody hears as chords. They only fight the bass. A low cut removes them.',
        text: 'Launch Scene 1, then raise the Low Cut above 200 Hz.', hint: 'Drag the Low Cut knob up. The curve in the display falls away on the left.',
        check: s => (eq(s)?.lowcut ?? 0) > 200 && s.playing, at: s => (s.playing ? onTrack(s, 2, [['knob-2-lowcut', 'Drag up']]) : [['scene-0', 'Click']]),
      },
      {
        why: 'A peak filter boosts or cuts one area. A strong boost shows you what lives in that area.',
        text: 'Boost to find: set Gain above +6 dB, then turn Freq to between 2 and 5 kHz.', hint: 'Gain first, then sweep Freq and listen to how the tone changes.',
        check: s => { const p = eq(s); return !!p && p.gain > 6 && p.freq >= 2000 && p.freq <= 5000 }, at: s => onTrack(s, 2, [['knob-2-gain', 'Drag up'], 'knob-2-freq']),
      },
      {
        why: 'Cutting cleans a mix better than boosting. A few dB are enough.',
        text: 'Cut to fix: bring the Gain down to between -6 and -2 dB.', hint: 'Double-click the Gain knob to reset it to 0 dB, then drag down a little.',
        check: s => { const g = eq(s)?.gain ?? 0; return g <= -2 && g >= -6 }, at: s => onTrack(s, 2, [['knob-2-gain', 'Drag down']]),
      },
    ],
  },
  {
    id: 'delay', title: 'Echoes in time', blurb: 'Delay time, feedback and dry/wet.',
    inLive: ['Drag Delay onto a track with short notes.', 'Keep Sync on and try the delay times 3, 4 and 6.', 'Raise Feedback for more repeats, then lower Dry/Wet until the echoes sit behind the part.'],
    // No kalimba here: it has an echo of its own, and the lesson is to hear the one on the keys.
    setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, STABS]], { sel: { t: 2, s: 0 } }), [PERCUSSION]),
    steps: [
      { text: 'Drag Delay from the Browser onto the Keys track.', hint: 'Or select the Keys track and double-click Delay in the Browser.', check: s => !!delay(s), at: () => [['browser-Delay', 'Drag onto Keys'], 'track-2'] },
      {
        why: 'A synced delay repeats the sound in time with the song. Three sixteenths is the classic choice: the echoes fall between the beats.',
        text: 'Launch Scene 1, then set the Delay Time to 3 sixteenths.', hint: 'The knob counts in sixteenth notes. The display shows where each echo falls in the bar.',
        check: s => Math.round(delay(s)?.time ?? 0) === 3 && s.playing, at: s => (s.playing ? onTrack(s, 2, [['knob-2-time', 'Drag down']]) : [['scene-0', 'Click']]),
      },
      {
        why: 'Feedback sends each echo back into the delay. More feedback means more repeats that fade out more slowly.',
        text: 'Raise the Feedback above 60 %.', hint: 'Watch the display: more bars appear.',
        check: s => (delay(s)?.feedback ?? 0) > 0.6, at: s => onTrack(s, 2, [['knob-2-feedback', 'Drag up']]),
      },
      {
        why: 'Echoes that are as loud as the part bury it. Most delays sit well below the dry sound.',
        text: 'Bring the Dry/Wet down below 30 %.', hint: 'Dry is the original sound, wet is the echoes.',
        check: s => (delay(s)?.mix ?? 1) < 0.3, at: s => onTrack(s, 2, [['knob-2-mix', 'Drag down']]),
      },
    ],
  },
  {
    id: 'arr-record', title: 'From loops to a song', blurb: 'Record your scenes into the Arrangement.',
    inLive: ['Build two or three scenes in Session View.', 'Click the Arrangement Record button in the Control Bar and launch the scenes one after the other.', 'Stop, press Tab, click Back to Arrangement and listen to the result.'],
    setup: scenes(),
    steps: [
      { text: 'Click the Arrangement Record button (●) in the Control Bar. The song starts to run.', hint: 'It is the round button to the right of Stop.', check: s => s.rec && s.playing, at: () => [['arr-rec', 'Click']] },
      {
        why: 'In the Session you try ideas. Recording your scene launches turns them into a song with a start and an end.',
        text: 'Launch Scene 1 and let it play for two bars or more. Then launch Scene 2.', hint: 'Scene 1 is your intro. Scene 2 brings in the chords. If the recording stopped, click the Record button again.',
        check: s => s.rec && arrHas(s, 0, 'Beat') && s.playingSlot[0] === 1,
        at: s => (!s.rec ? [['arr-rec', 'Click']] : s.playingSlot[0] === null ? [['scene-0', 'Click']] : [['scene-1', 'After two bars: click']]),
      },
      { text: 'Let Scene 2 play for a few bars, then press [[Space]] to stop.', hint: 'Stopping also ends the recording.', check: s => !s.playing && arrHas(s, 0, 'Beat B'), at: () => ['stop'] },
      {
        why: 'Session View and Arrangement View show the same tracks. One holds loops, the other holds the song on a timeline.',
        text: 'Press [[Tab]] to open the Arrangement View and look at your recording.', hint: 'Each launch became a clip on the timeline.', check: s => s.view === 'arrangement', at: () => ['views'],
      },
      {
        why: 'A track plays its Session clip or the Arrangement, never both. After you launch clips, Live waits until you hand the tracks back.',
        text: 'Click the lit Back to Arrangement button. Then click bar 1 in the ruler to play your song from the start.', hint: 'The button is at the top right, above the track names. It is lit while the Session has control.',
        check: s => s.playing && s.insert === 0 && !s.over.some(Boolean) && s.view === 'arrangement', at: s => (s.over.some(Boolean) ? [['back-arr', 'Click']] : [['arr-bar-1', 'Click']]),
      },
    ],
  },
  {
    id: 'arr-edit', title: 'Shape the song', blurb: 'Delete, duplicate and move clips on the timeline.',
    inLive: ['In Arrangement View, click a clip and press Delete to remove it.', 'Select a clip and press Cmd+D (Ctrl+D on Windows) to duplicate it.', 'Drag clips to a new position and listen from the start again.'],
    setup: song(),
    steps: [
      {
        why: 'An intro gives the listener time to arrive. Start with fewer parts and let the others come in.',
        text: 'Make an intro. Click the first Beat clip (bars 1 to 2) to select it, then press [[Delete]].', hint: 'A selected clip has a light outline.',
        check: s => arrAt(s, 0, 0) < 0, at: s => [[`arr-clip-0-${arrAt(s, 0, 0)}`, 'Click, then Delete']],
      },
      { text: 'Take the bass out of the intro too. Delete the first Bass clip.', hint: 'Click it, then press Delete.', check: s => arrAt(s, 1, 0) < 0, at: s => [[`arr-clip-1-${arrAt(s, 1, 0)}`, 'Click, then Delete']] },
      {
        why: 'Copying a section is the fastest way to make a song longer. After that, you change one detail in the copy.',
        text: 'Make the song longer. Select the last Chords clip (bars 7 to 8) and press [[Cmd+D]] to duplicate it.', hint: 'The copy lands right after the clip.',
        check: s => arrAt(s, 2, 128) >= 0, at: s => [[`arr-clip-2-${arrAt(s, 2, 96)}`, 'Click, then ⌘D']],
      },
      {
        text: 'The new chords have no drums. Drag the last Beat B clip two bars to the right, to bar 9.', hint: 'Clips snap to the bar lines.',
        check: s => arrAt(s, 0, 128) >= 0, at: s => [[`arr-clip-0-${arrAt(s, 0, 96)}`, 'Drag to bar 9 →']],
      },
      { text: 'Click bar 1 in the ruler to hear your song from the start.', hint: 'The ruler is the row of bar numbers above the tracks.', check: s => s.playing && s.insert === 0, at: () => [['arr-bar-1', 'Click']] },
    ],
  },
  {
    id: 'auto-fade', title: 'Automation: a fade-in', blurb: 'Draw how a control moves over time.',
    inLive: ['In Arrangement View, press A to show automation.', 'Click a track volume fader: its envelope appears on the track.', 'Double-click to add breakpoints and drag them. Press A again to hide the envelopes.'],
    setup: song(),
    steps: [
      { text: 'Press [[A]] to switch on Automation Mode.', hint: 'Or click the button with the zigzag line, above the track names.', check: s => s.autoMode, at: () => [['auto-mode', 'Or press A']] },
      {
        why: 'Automation is a control that moves on its own while the song plays. The line on each track shows that control over time. Here it is the track volume.',
        text: 'Fade the chords in. On the Keys track, double-click at bar 1, near the bottom of the track.', hint: 'A breakpoint is a fixed point of the line. The bottom of the track is silence.',
        check: s => low(s, 'volume'), at: () => [['auto-2-1-lo', 'Double-click']],
      },
      { text: 'Now double-click the Keys track at bar 5, near the top. The line rises over four bars.', hint: 'Drag a breakpoint to move it. Click a breakpoint to delete it.', check: s => low(s, 'volume') && high(s, 'volume', 5), at: () => [['auto-2-5-hi', 'Double-click']] },
      {
        why: 'In Session View you can watch the Keys fader move while the song plays. A small red light marks every automated control.',
        text: 'Click bar 1 in the ruler and listen to the chords fade in.', hint: 'The ruler is the row of bar numbers above the tracks.', check: s => s.playing && s.insert === 0, at: () => [['arr-bar-1', 'Click']],
      },
    ],
  },
  {
    id: 'auto-filter', title: 'Automation: a filter sweep', blurb: 'Automate a device control.',
    inLive: ['Put Auto Filter on a chord track and click its Frequency knob.', 'In Automation Mode, set one breakpoint low at the start and one high eight bars later.', 'Play it and watch the knob follow the line.'],
    setup: () => {
      const s = song({ autoMode: true })()
      s.tracks[2].devices = [{ id: FILTER, type: 'Auto Filter', on: true, p: { freq: 20000, res: 0.3 } }]
      return s
    },
    steps: [
      {
        why: 'Every control of a device can be automated. The chooser on a track selects which control the line shows.',
        text: 'On the Keys track, open the chooser under the track name and pick Auto Filter: Frequency.', hint: 'In Live, a click on the Frequency knob selects it too.',
        check: s => s.autoShow[2] === FREQ, at: () => [['auto-show-2', 'Choose Auto Filter: Frequency']],
      },
      {
        why: 'A filter that opens slowly is the classic build-up of electronic music.',
        text: 'Start with the filter closed. Double-click the Keys track at bar 1, near the bottom.', hint: 'The bottom of the track is the lowest frequency.',
        check: s => low(s, FREQ), at: s => (s.autoShow[2] === FREQ ? [['auto-2-1-lo', 'Double-click']] : [['auto-show-2', 'Choose Auto Filter: Frequency']]),
      },
      { text: 'Open it over the whole song. Double-click at bar 9, near the top.', hint: 'The line between two breakpoints is the sweep.', check: s => low(s, FREQ) && high(s, FREQ, 9), at: () => [['auto-2-9-hi', 'Double-click']] },
      { text: 'Click bar 1 in the ruler and listen to the sweep.', hint: 'Click the Keys track name, then open the Devices panel: the Frequency knob follows the line.', check: s => s.playing && s.insert === 0, at: () => [['arr-bar-1', 'Click']] },
    ],
  },
  {
    id: 'export', title: 'Export your song', blurb: 'Turn the Arrangement into an audio file.',
    inLive: ['Play the whole song once and listen for mistakes.', 'Choose Export Audio/Video from the File menu, or press Cmd+Shift+R (Ctrl+Shift+R on Windows).', 'Leave Rendered Track on Main, click Export and choose where to save the file.'],
    setup: song(),
    steps: [
      {
        why: 'An export contains exactly what you hear. Listen from the start before you make the file.',
        text: 'Click bar 1 in the ruler and listen to the song.', hint: 'The ruler is the row of bar numbers above the tracks.', check: s => s.playing && s.insert === 0, at: () => [['arr-bar-1', 'Click']],
      },
      {
        why: 'In Live this command is in the File menu: Export Audio/Video. The simulator has no menu bar, so it has a button.',
        text: 'Press [[Space]] to stop, then click Export in the Control Bar.', hint: 'The Export button is at the top right of the simulator.',
        check: (s, log) => !s.playing && used(log, 'mark:export-open'), at: () => [['export', 'Click']],
      },
      {
        why: 'Main is the sum of all tracks after the mixer. Render Length is the length of your Arrangement.',
        text: 'Leave Rendered Track on Main and click Export. Your browser saves the song as a WAV file.', hint: 'If you closed the dialog, click Export in the Control Bar again.',
        check: (_, log) => used(log, 'mark:exported'), at: () => [['export-go', 'Click'], 'export'],
      },
    ],
  },
  {
    id: 'sidechain', title: 'Sidechain: room for the kick', blurb: 'Let the drums push the bass down.',
    inLive: ['Put Compressor on the bass track and unfold its Sidechain section with the toggle in the title bar.', 'Switch Sidechain on and choose the kick or drum track under Audio From.', 'Lower the Threshold until the bass dips on every kick.'],
    // The bass holds C under all four chords, so the dip on every kick is easy to hear. No kalimba: it would cover that.
    // The fader is lower than elsewhere, because the note never stops.
    setup: band(rig([[0, 0, BEAT], [1, 0, SUB], [2, 0, KEYS]], { sel: { t: 1, s: 0 } }), [PERCUSSION], { mix: [{}, { volume: -13 }] }),
    steps: [
      { text: 'Drag Compressor from the Browser onto the Bass track.', hint: 'Or select the Bass track and double-click Compressor in the Browser.', check: s => !!comp(s), at: () => [['browser-Compressor', 'Drag onto Bass'], 'track-1'] },
      {
        why: 'With a sidechain, another track decides when the compressor works. Here the drums turn the bass down, and the kick gets the low end for itself.',
        text: 'In the Compressor, set Audio From to 1 Drums.', hint: 'The chooser is in the Sidechain section, under the knobs.',
        check: s => Math.round(comp(s)?.sc ?? -1) === 0, at: s => onTrack(s, 1, [['sidechain-1', 'Choose 1 Drums']]),
      },
      {
        why: 'The bass plays one long note. Each drum hit above the threshold pushes it down for a moment. This is the pumping sound of house music.',
        text: 'Launch Scene 1, then pull the Threshold below -30 dB.', hint: 'A lower threshold makes more drum hits trigger the compressor.',
        check: s => (comp(s)?.threshold ?? 0) < -30 && s.playing, at: s => (s.playing ? onTrack(s, 1, [['knob-1-threshold', 'Drag down']]) : [['scene-0', 'Click']]),
      },
      { text: 'Raise the Ratio above 6 for a deeper dip.', hint: 'The ratio sets how far the bass goes down.', check: s => (comp(s)?.ratio ?? 0) > 6, at: s => onTrack(s, 1, [['knob-1-ratio', 'Drag up']]) },
    ],
  },
  {
    id: 'add-track', title: 'A fourth track', blurb: 'Add an instrument and give it a part.',
    inLive: ['Open Instruments in the Browser and drag one into the empty area next to your tracks.', 'Or press Cmd+Shift+T (Ctrl+Shift+T on Windows) for an empty MIDI track and drop an instrument on it.', 'Make a clip on the new track and write a second melody.'],
    // No backing tracks: the track the learner adds must be the fourth one.
    // The loop is 3 dB lower than elsewhere: a new track comes in at 0 dB and needs the room.
    setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]]), [], { mix: [{ volume: -7 }, { volume: -12 }, { volume: -10 }] }),
    steps: [
      {
        why: 'A song needs more than three parts. Every instrument gets a track of its own, with its own clips, fader and effects.',
        text: 'In the Browser, click the Instruments category.', hint: 'The categories are the left column of the Browser.',
        check: (_, log) => used(log, 'mark:cat:Instruments'), at: () => [['cat-Instruments', 'Click']],
      },
      {
        text: 'Drag Keys from the Browser into the empty area to the right of your tracks. A new track appears.', hint: 'A double-click on Keys does the same.',
        check: s => s.tracks.length > 3 && s.tracks[3].kind === 'keys', at: () => [['browser-Keys', 'Drag to the empty area →']],
      },
      {
        why: 'Two parts on the same instrument work when they sit in different ranges. Write this one higher than the chords.',
        text: 'Double-click the first slot of the new track to make a clip. Then draw a melody of 4 notes or more.', hint: 'Double-click in the note editor adds a note.',
        check: s => (s.tracks[3]?.clips[0]?.notes.length ?? 0) >= 4,
        at: s => (!s.tracks[3] ? [] : !s.tracks[3].clips[0] ? [['slot-3-0', 'Double-click']] : s.sel?.t === 3 && s.sel.s === 0 ? ['roll'] : [['slot-3-0', 'Click to open this clip']]),
      },
      { text: 'Launch Scene 1 to hear all four tracks together.', hint: 'Scene buttons are in the Main column.', check: s => s.playing && s.playingSlot.length > 3 && s.playingSlot.every(p => p === 0), at: () => [['scene-0', 'Click']] },
    ],
  },
  {
    id: 'arr-loop', title: 'Loop a section', blurb: 'Repeat one part of the song while you work on it.',
    inLive: ['In Arrangement View, click the Arrangement Loop toggle in the Control Bar.', 'Drag the loop brace above the tracks over the section you work on. Drag its ends to change the length.', 'Select a clip and press Cmd+L (Ctrl+L on Windows): the loop brace jumps to the clip and the loop is on.'],
    setup: song(),
    steps: [
      { text: 'Switch on the Arrangement Loop. Its toggle is in the Control Bar, to the right of the Record button.', hint: 'It is the button with the arrow that runs in a circle.', check: s => s.loop, at: () => [['loop', 'Click']] },
      {
        why: 'You hear a detail only when the same bars come back again and again. The loop does the rewinding for you while you listen and change things.',
        text: 'Click bar 1 in the ruler and listen. The song now repeats bars 1 to 4, the part under the loop brace.', hint: 'The loop brace is the bar above the bar numbers. The song jumps back when it reaches the end of the brace.',
        check: s => s.loop && s.playing && s.insert === 0, at: () => [['arr-bar-1', 'Click']],
      },
      {
        why: 'The brace decides which section you work on. Move it and the song follows without a stop.',
        text: 'The second half of the song has other drums and another bassline. Drag the loop brace to the right until it starts at bar 5.', hint: 'Grab the brace in its middle. A click selects it, and then the arrow keys move it too.',
        check: s => s.loopStart === 4 * B && s.loopLen === 4 * B, at: () => [['arr-loop', 'Drag to bar 5 →']],
      },
      { text: 'Make the loop shorter. Drag the right end of the brace to the left until the loop is 2 bars long.', hint: 'The pointer must be on the end of the brace, not in its middle.', check: s => s.loopLen === 2 * B, at: () => [['arr-loop-end', '← Drag this end']] },
      {
        why: 'A clip is often the section you want to hear. One shortcut sets the loop to the clip and switches the loop on.',
        text: 'Loop the last two bars. Click the last Beat B clip (bars 7 to 8) to select it, then press [[Cmd+L]].', hint: 'Click the clip first, so that the keys go to the Arrangement. In Live this command is Loop Selection in the Edit menu.',
        check: (s, log) => s.loop && s.loopStart === 6 * B && s.loopLen === 2 * B && used(log, 'loopSelection:kbd'), at: s => [[`arr-clip-0-${arrAt(s, 0, 6 * B)}`, 'Click, then ⌘L']],
      },
      { text: 'Switch the Arrangement Loop off again. The song plays on to its end.', hint: 'The toggle in the Control Bar. The brace stays where it is for the next time.', check: s => !s.loop, at: () => [['loop', 'Click']] },
    ],
  },
  {
    id: 'fx-order', title: 'The order of effects', blurb: 'The same devices in another order give another sound.',
    inLive: ['Put Saturator and Reverb on one track.', 'Drag a device by its title bar and drop it on the other side of the device next to it. Listen to the change.', 'Click the title bar of a device and press Delete to remove it from the chain.'],
    setup: band(rig([[0, 0, BEAT], [1, 0, BASS], [2, 0, KEYS]], { sel: { t: 0, s: 0 } })),
    steps: [
      { text: 'Add Saturator to the Drums track.', hint: 'Browser, Audio Effects, Saturator. Double-click it with the Drums track selected, or drag it onto the track.', check: s => place(s, 'Saturator') >= 0, at: () => [['browser-Saturator', 'Double-click'], 'track-0'] },
      {
        why: 'A saturator pushes the sound into soft distortion. Drums get thicker, louder and a little dirty.',
        text: 'Launch Scene 1, then raise the Drive to 12 dB or more.', hint: 'Drag the Drive knob up, or click it, type 12 and press Enter.',
        check: s => (device(s, 0, 'Saturator')?.p.drive ?? 0) >= 12 && s.playing, at: s => (s.playing ? onTrack(s, 0, [['knob-0-drive', 'Drag up']]) : [['scene-0', 'Click']]),
      },
      {
        why: 'The sound runs through the devices from left to right. Each device works on what the device before it sends out. Here the Reverb gets drums that are saturated already.',
        text: 'Add Reverb to the Drums too, to the right of the Saturator.', hint: 'A double-click in the Browser puts a new device at the end of the chain.',
        check: s => place(s, 'Saturator') >= 0 && place(s, 'Reverb') > place(s, 'Saturator'),
        at: s => (place(s, 'Reverb') >= 0 ? onTrack(s, 0, [[`device-head-0-${place(s, 'Reverb')}`, 'Drag to the right of the Saturator →']]) : [['browser-Reverb', 'Double-click'], 'track-0']),
      },
      {
        why: 'Now the Saturator works on the room too. It lifts the quiet reverb tail and makes it rough. No knob has moved, and the sound is another one.',
        text: 'Change the order. Drag the Reverb by its title bar and drop it to the left of the Saturator.', hint: 'The title bar is the strip with the name of the device. A line shows where the device lands.',
        check: s => place(s, 'Reverb') >= 0 && place(s, 'Reverb') < place(s, 'Saturator'), at: s => onTrack(s, 0, [[`device-head-0-${place(s, 'Reverb')}`, '← Drag by the title bar']]),
      },
      {
        why: 'Before you add a device, ask where in the chain it belongs. As a start: shape the sound first, add space last.',
        text: 'Play A and B. Both have the same Saturator and the same Reverb. In which one does the Reverb come first, so that the Saturator works on the room too?',
        hint: 'Listen to the gaps between the drum hits. A Saturator after the Reverb makes the room loud and rough. A Saturator before the Reverb leaves the room soft and in the background.',
        quiz: [chained('Saturator', 'Reverb'), chained('Reverb', 'Saturator')],
        check: (_, log) => answered(log, 'b'),
      },
      {
        why: 'A chain should hold only what the track needs. A device you do not miss when it is gone was not doing anything for the song.',
        text: 'Remove the Reverb. Click its title bar to select the device, then press [[Delete]].', hint: 'The check wants the key. If the Reverb is gone already, add it again from the Browser and use Delete this time.',
        check: (s, log) => place(s, 'Reverb') < 0 && place(s, 'Saturator') >= 0 && used(log, 'removeDevice:kbd'),
        at: s => (place(s, 'Reverb') >= 0 ? onTrack(s, 0, [[`device-head-0-${place(s, 'Reverb')}`, 'Click, then Delete']]) : [['browser-Reverb', 'Double-click']]),
      },
    ],
  },
  {
    // The forums' cure for "stuck in the 8-bar loop": copy the loop over the whole song, then take parts out.
    id: 'subtract', title: 'Loop to song: subtract', blurb: 'Copy the loop over the whole song, then take parts out.',
    inLive: ['Record or copy your full loop over 32 bars or more in Arrangement View.', 'Delete parts in 8-bar blocks: an intro without drums, a breakdown without the beat.', 'Play the song from the start and listen to each new section arrive.'],
    // No backing tracks: the lesson says that the loop never changes and that the intro is the chords alone.
    setup: band(rig(TWO_SCENES, { view: 'arrangement', arr: [BEAT, BASS, KEYS].map(c => blocks(c, 4)) })),
    steps: [
      {
        why: 'Most finished tracks start as one good loop. The fastest way out of the loop: copy it over the whole song, then take parts out. A part that was gone sounds new when it comes back.',
        text: 'The loop runs for 32 bars and never changes. Make an intro: delete the Drums clip in bars 1 to 8.', hint: 'Click the clip, then press Delete.',
        check: s => arrAt(s, 0, 0) < 0, at: s => [[`arr-clip-0-${arrAt(s, 0, 0)}`, 'Click, then Delete']],
      },
      { text: 'Delete the Bass clip in bars 1 to 8 too. The intro is now the chords alone.', hint: 'Click it, then press Delete.', check: s => arrAt(s, 1, 0) < 0, at: s => [[`arr-clip-1-${arrAt(s, 1, 0)}`, 'Click, then Delete']] },
      {
        why: 'A breakdown takes the beat away for a while. When the drums return, the section hits like a drop.',
        text: 'Make a breakdown: delete the Drums clip in bars 17 to 24.', hint: 'The third Drums block.',
        check: s => arrAt(s, 0, 256) < 0, at: s => [[`arr-clip-0-${arrAt(s, 0, 256)}`, 'Click, then Delete']],
      },
      {
        why: 'Each 8-bar section now has its own set of parts. That contrast is what turns a loop into a song.',
        text: 'Click bar 1 in the ruler and listen to the whole song.', hint: 'The ruler is the row of bar numbers above the tracks.', check: s => s.playing && s.insert === 0, at: () => [['arr-bar-1', 'Click']],
      },
    ],
  },
  {
    // Capstone: no rings. The step checks are the Studio's set check rules, so the learner meets the same feedback there.
    id: 'finish', title: 'Finish a song', blurb: 'From a loop to an exported song. The set check marks what is missing.',
    inLive: ['Fix the loop first: sidechain, low cut, softer offbeats.', 'Get it into the Arrangement, at least 32 bars, and give every 8-bar section its own set of parts.', 'Automate one control, listen from the start, then export.'],
    // The hats are flat on purpose: the first step is to fix them.
    setup: band(rig([[0, 0, BEAT_FLAT], [1, 0, BASS], [2, 0, KEYS]]), [PERCUSSION, HOOKS, PAD]),
    steps: [
      {
        why: 'Fix the loop before you copy it. Every copy carries its problems.',
        text: 'Fix the mix of the loop: give the bass a sidechain from the drums, give the keys a low cut, and make some hi-hats softer.',
        hint: 'Compressor on the bass with Audio From set to 1 Drums. EQ Eight on the keys with Low Cut above 100 Hz. Lower the velocity of one or two hats.',
        check: s => !open(s, MIX), progress: s => status(s, MIX),
      },
      {
        text: 'Put the loop into the Arrangement. Make the song at least 32 bars long.', hint: 'Arrangement Record and launch Scene 1, or record a few bars and copy the clips with Cmd+D.',
        check: s => songEnd(s) >= 32 * 16, progress: s => status(s, ['loop', 'short']),
      },
      {
        why: 'A song needs contrast: parts arrive, leave and come back.',
        text: 'Shape the sections. Let the parts start at different times and take a part out somewhere in the middle.', hint: 'Delete clips for an intro and a breakdown, as in Loop to song: subtract. Keep the song at least 32 bars long.',
        check: s => songEnd(s) >= 32 * 16 && !open(s, SHAPE), progress: s => status(s, SHAPE),
      },
      {
        why: 'Movement over time keeps a long song alive.',
        text: 'Automate one control somewhere in the song.', hint: 'Press A for Automation Mode, pick a control on a track and double-click to add breakpoints.',
        check: s => s.auto.some(l => Object.values(l).some(p => p.length > 0)),
      },
      {
        why: 'A song is finished when you can send it to someone.',
        text: 'Listen from bar 1, then export your song.', hint: 'Click Export in the Control Bar, then Export in the dialog.',
        check: (_, log) => used(log, 'mark:exported'),
      },
    ],
  },
]

export const MORE_SOLUTIONS: Record<string, Move[][]> = {
  'arr-loop': [
    [{ type: 'loop' }], PLAY, [{ type: 'loopSet', start: 4 * B, len: 4 * B }], [{ type: 'loopSet', start: 4 * B, len: 2 * B }],
    [s => ({ type: 'arrSelect', t: 0, i: arrAt(s, 0, 6 * B) }), k({ type: 'loopSelection' })], [{ type: 'loop' }],
  ],
  'fx-order': [
    [{ type: 'addDevice', t: 0, device: 'Saturator' }], [{ type: 'scene', s: 0 }, param(0, 'drive', 14)], [{ type: 'addDevice', t: 0, device: 'Reverb' }],
    [s => ({ type: 'moveDevice', t: 0, id: idOf(s, 'Reverb'), to: 0, via: 'mouse' })], [{ type: 'answer', value: 'b' }],
    [s => k({ type: 'removeDevice', t: 0, id: idOf(s, 'Reverb') })],
  ],
  subtract: [
    [{ type: 'arrSelect', t: 0, i: 0 }, k({ type: 'arrDelete' })],
    [{ type: 'arrSelect', t: 1, i: 0 }, k({ type: 'arrDelete' })],
    [s => ({ type: 'arrSelect', t: 0, i: arrAt(s, 0, 256) }), k({ type: 'arrDelete' })],
    PLAY,
  ],
  finish: [
    [{ type: 'addDevice', t: 1, device: 'Compressor' }, param(1, 'sc', 0), { type: 'addDevice', t: 2, device: 'EQ Eight' }, param(2, 'lowcut', 200),
      { type: 'select', t: 0, s: 0 }, pick(0, HAT, 2), { type: 'velocity', vel: 70 }],
    [0, 1, 2, 3, 4, 5].flatMap(t => [0, 1, 2, 3].map((b): A => ({ type: 'arrRecord', t, slot: 0, start: b * BLOCK, len: BLOCK }))),
    [{ type: 'arrSelect', t: 0, i: 0 }, k({ type: 'arrDelete' }), s => ({ type: 'arrSelect', t: 0, i: arrAt(s, 0, 256) }), k({ type: 'arrDelete' })],
    [{ type: 'autoPoint', t: 2, id: 'volume', step: 0, v: 0.3 }, { type: 'autoPoint', t: 2, id: 'volume', step: BLOCK, v: 0.8 }],
    [...PLAY, { type: 'stop' }, { type: 'mark', value: 'export-open' }, { type: 'mark', value: 'exported' }],
  ],
  'note-length': [
    [{ type: 'launch', t: 2, s: 0 }],
    [{ type: 'selectNote', i: 0 }, k({ type: 'selectAll' }), ...Array<A>(6).fill(k({ type: 'resizeNotes', dEnd: 1 }))],
    [{ type: 'select', t: 1, s: 0 }, pick(1, 36, 0), { type: 'resizeNotes', dEnd: 1 }],
    [pick(1, 46, 12), k({ type: 'resizeNotes', dEnd: -1 })],
  ],
  'arr-record': [
    [{ type: 'arrRec' }],
    [{ type: 'scene', s: 0 }, rec(0, 0, 0), rec(1, 0, 0), rec(3, 0, 0), { type: 'scene', s: 1 }],
    [rec(0, 1, 32), rec(1, 1, 32), rec(2, 1, 32), rec(3, 1, 32), rec(4, 1, 32), { type: 'stop' }],
    [k({ type: 'toggleView' })],
    [{ type: 'backToArr' }, { type: 'insert', step: 0 }, { type: 'togglePlay' }],
  ],
  'arr-edit': [
    [{ type: 'arrSelect', t: 0, i: 0 }, k({ type: 'arrDelete' })],
    [{ type: 'arrSelect', t: 1, i: 0 }, k({ type: 'arrDelete' })],
    [s => ({ type: 'arrSelect', t: 2, i: arrAt(s, 2, 96) }), k({ type: 'arrDuplicate' })],
    [s => ({ type: 'arrMove', t: 0, i: arrAt(s, 0, 96), start: 128 })],
    [{ type: 'insert', step: 0 }, { type: 'togglePlay' }],
  ],
  'auto-fade': [[k({ type: 'autoMode' })], [point('volume', 1, 0.1)], [point('volume', 5, 0.8)], PLAY],
  'auto-filter': [[{ type: 'autoShow', t: 2, id: FREQ }], [point(FREQ, 1, 0.1)], [point(FREQ, 9, 0.9)], PLAY],
  export: [PLAY, [{ type: 'stop' }, { type: 'mark', value: 'export-open' }], [{ type: 'mark', value: 'exported' }]],
  sidechain: [[{ type: 'addDevice', t: 1, device: 'Compressor' }], [param(1, 'sc', 0)], [{ type: 'scene', s: 0 }, param(1, 'threshold', -36)], [param(1, 'ratio', 8)]],
  'add-track': [
    [{ type: 'mark', value: 'cat:Instruments' }], [{ type: 'addTrack', kind: 'keys' }],
    [{ type: 'createClip', t: 3, s: 0 }, ...[[79, 0], [82, 3], [84, 6], [82, 11], [79, 14]].map(([pitch, step]): A => ({ type: 'toggleNote', pitch, step }))],
    [{ type: 'scene', s: 0 }],
  ],
  eq: [[{ type: 'addDevice', t: 2, device: 'EQ Eight' }], [{ type: 'scene', s: 0 }, param(2, 'lowcut', 250)], [param(2, 'gain', 9), param(2, 'freq', 3000)], [param(2, 'gain', -4)]],
  delay: [[{ type: 'addDevice', t: 2, device: 'Delay' }], [{ type: 'scene', s: 0 }, param(2, 'time', 3)], [param(2, 'feedback', 0.7)], [param(2, 'mix', 0.25)]],
}
