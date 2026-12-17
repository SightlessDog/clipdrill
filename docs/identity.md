# Clipdrill: product identity

Status: 2026-11-19. Owner: Elyess Eleuch.

This document says what Clipdrill is, who it is for and which decisions bind future work. Read it before you add a
feature, a page, a price or a line of marketing copy.

**How to use it**

- Sections 1 to 6 record decisions the owner took. Each has a date. Work that conflicts with one of them does not
  start: first the owner changes the decision here, with the date and the reason.
- Section 7 is what the owner wants next. Section 8 is what an assistant proposed and the owner has **not** decided.
  Do not treat section 8 as agreed.
- Facts about the code are in `docs/spec.md`. Numbers, prices and the market are in `docs/business-plan.md`.
  Legal open points are in `docs/legal-review.md`. This document does not repeat them; it sets the direction.

## 1. Clipdrill in one sentence

**Clipdrill teaches music production in Ableton Live through short drills that the learner does in a browser
simulator, and each drill is checked.**

The promise on the site: "Tutorials make you watch. Clipdrill makes you do."

## 2. What the application does

| Part | What the learner or teacher gets |
|---|---|
| Course | 41 lessons, 162 checked drills, 9 modules: first sounds, clips, beats, bass and harmony, music basics, mixing, effects, arrangement, capstone. Each drill names one action, shows where it is, says why it matters in music, and checks the result |
| Simulator | A browser DAW that works like Live: Session View, MIDI editing, mixer, audio effects, sidechain, Arrangement View, automation, up to 8 tracks, export to WAV |
| Ear and theory | Hear a target and rebuild it; A/B listening questions; music basics inside the tool |
| Studio | The simulator with no lesson around it. One set is saved in the browser |
| Set check | Reads a set made in Clipdrill, names the next fix and links the lesson that teaches it |
| Speed run | Repeat a finished lesson from memory against the clock |
| Daily beat | One drum beat a day to rebuild by ear on pads, six checks, a result grid to share. Free, no account, works on a phone. Clipdrill's own game, not a move of Live |
| Sharing and streak | "Share your beat" puts a set into a link that plays on any screen (no server keeps it). A streak counts days with a finished step or a daily beat. The studio crew guides the lessons, and the teacher sees a class leaderboard |
| Classroom mode | A teacher creates a class with a code. Students join without an account. The teacher sees progress live, watches a student's simulator, takes control or presents |
| Certificate | "Clipdrill Music Production Fundamentals", a printable page |
| Languages | English, Spanish, German, each complete |

A learner can do the free lessons with no account. An account (Google or e-mail link) is needed only to buy.

**What Clipdrill is not:** a replacement for Live, a video library, or a product of Ableton. A learner still needs
Live to make music for release.

## 3. Business idea

The model is excelexercises.com, moved to music production: free hands-on drills bring people in, and a share of
them pays for the full course.

- **Free:** modules 01 and 02 (six lessons) and the first finding of the set check. No sign-up. The Studio is free
  today; the owner has not confirmed that as final.
- **Pro, for individuals:** €9.99 per month, €49.99 per year, €129 once for lifetime. Prices include VAT.
- **Seller:** Link (Stripe Managed Payments) sells the access and issues the invoice.
- **Refund:** the legal right of withdrawal.
- **Teachers:** teaching needs a paid plan (any Pro plan): creating a class, watching a student's simulator and
  presenting. Students join free. Class members get the free modules; the owner grants full access to a class by hand.
- **Later products:** a synth course (section 7).
- **Operation:** one owner, managed services, low fixed cost. The site is live on clipdrill.app with real billing
  since 2026-11-17.

## 4. Target group

**Primary: the beginner who owns Live or plans to buy it.** An adult hobby producer. They have watched tutorials
and cannot repeat the moves alone. They want to make their own music, not pass an exam.

**Also served:**

| Group | Their problem | What they use |
|---|---|---|
| Self-taught producers with gaps | They cannot name or hear what they do; they have loops and no finished songs | Ear training, music basics, arrangement lessons, set check |
| Music teachers (school, music school, private) | Many students, one teacher, no view of who is stuck | Classroom mode, the Studio as a simple DAW for teaching |
| German and Spanish speakers | Most material is English video | The full course in their language |

**Not the target:** professional producers; people who want a free DAW to release music with; people who want to
watch, not do.

## 5. Principles

Each principle comes from a decision of the owner. The words in quotes are his.

1. **Do, not watch.** Every lesson is a task with a check. No lesson is only a video or only text.
2. **Teach real habits.** "The flow in the online DAW should be very very similar to ableton we are learning
   ableton." What a lesson teaches as a Live move (a shortcut, a gesture, the name of a control) follows the Live 12
   manual. A control that does not exist in Live is never taught as one.
3. **Sounds and instruments are our own ground.** "The simulator doesn't have to follow live we can deviate from it
   here a bit more" (2026-11-18). Sounds, instruments, playing aids and extras may differ from Live. An extra with no
   equivalent in Live is marked as Clipdrill's own.
4. **Own look, own name.** The simulator looks like Clipdrill, not like Live. No Ableton mark in the product name,
   the domain or the certificate. "Ableton Live" appears only to say what the course teaches, with the disclaimer.
5. **"This is music."** No career or LinkedIn angle. The reward is a finished piece of music and the skill to make
   the next one.
6. **Production grade.** "Everything needs to be production grade and ready, nothing diy it has to be really
   reliable and high quality." Infrastructure runs on managed services.
7. **Do not build what is already built.** Use a maintained library with a licence that fits a closed commercial
   product before writing own code. GPL code does not fit.
8. **No artist names.** Never put the name of an artist in the product, the copy or the code.
9. **Three languages, always complete.** English, Spanish and German ship together. A text without a translation
   fails the tests.
10. **Learning is free of barriers.** The free lessons need no account. The site has no ads and no tracking cookies.
11. **Say what is verified.** A feature is described as tested only when it was tested, and audio is judged by a
    person who listens.

## 6. Decision log

| Date | Decision |
|---|---|
| 2026-11-13 | The product is an interactive Ableton Live course in the browser, modelled on excelexercises.com, and it will be sold |
| 2026-11-13 | The simulator follows Live's workflow; every control is checked against the Live 12 manual |
| 2026-11-14 | Production grade, managed services, nothing hand-rolled for infrastructure |
| 2026-11-14 | Classroom mode on Firebase (Auth, Realtime Database), no own server |
| 2026-11-16 | Do not write to Ableton. Rename the certificate. Give the simulator its own look and keep its behaviour |
| 2026-11-16 | No LinkedIn on the certificate or in the copy |
| 2026-11-16 | Never name an artist |
| 2026-11-16 | A course built around one finished song is parked. The existing lessons stay and grow |
| 2026-11-16 | The simulator must also work as "a simple DAW for teachers to teach students" |
| 2026-11-16 | Sidechain and up to 8 tracks: built. Sample upload for teachers: a later milestone |
| 2026-11-17 | The name stays Clipdrill; the domain is clipdrill.app, with clipdrill.de as a redirect |
| 2026-11-17 | Seller of record is Link (Stripe Managed Payments) |
| 2026-11-17 | The Monthly plan stays |
| 2026-11-17 | Lifetime costs €129 |
| 2026-11-17 | Class members get the free modules; full access for a class is the owner's grant |
| 2026-11-17 | Billing is live; the imprint carries the owner's real address |
| 2026-11-18 | "Being a teacher on clipdrill requires a paid account." Classroom mode is no longer a free beta |
| 2026-11-18 | Sounds and instruments may differ from Live (principle 3) |
| 2026-11-18 | Prefer existing libraries to own code (principle 7) |
| 2026-11-18 | Tone.js is the library for synth sounds. The sampled piano stays next to it |
| 2026-11-18 | A synth course in the style of Syntorial is planned for later |
| 2026-11-18 | The brand colour is hot pink `#ff2e7e`. It replaces the orange, which was too close to the brand of getpress, the owner's employer. Clipdrill is a private project with no relation to getpress |
| 2026-11-18 | Avatars are the studio crew: 2D, "cute and funny", animated. Eight pieces of studio gear with a face and one trait each |
| 2026-11-18 | More game feel: animations when XP is collected, with sparkles and sound (built the same day) |
| 2026-11-18 | The synth's sound is editable "like a normal synth": a synth panel on the Bass track and a Synth instrument |
| 2026-11-19 | "Build the game mechanics" and put the avatars in: daily beat, share card and beat link, streak, class leaderboard, studio crew in the lessons (built the same day). The leaderboard is for the teacher only; students never see each other's data |
| 2026-11-24 | No donation model. Individuals keep paying for Pro; the idea of a free course with donations and only teachers and businesses paying is dropped |
| 2026-11-24 | Monthly €9.99 (was €19.99), annual €49.99 (was €59.99), lifetime stays €129. The owner first asked for €5 / €50 and chose this after the per-customer value at €5 was shown to be about €4 |
| 2026-11-24 | Marketing starts: cookieless analytics (no ad pixels, no cookie banner; the privacy policy changes to "no tracking cookies, anonymous visit counts"), one paid test of €200 to €300, 2 to 4 owner hours per week. Plan in `docs/marketing-plan.md` |
| 2026-12-17 | Learners pay €29.95 once for every lesson (was €9.99 monthly, €49.99 annual, €129 lifetime). Teachers pay €19.99 a month: teaching needs this plan, and it unlocks every lesson for the teacher's classes. A lifetime buyer can add the teacher plan and keeps lifetime when it ends |

## 7. Where the owner wants to go

In his words or close to them. None of this has a date or a plan yet.

- **A synth course**, "later like syntorial": hear a sound, rebuild it on a synth. A second product for the same learner.
- **A simple DAW for teachers**, beyond the fixed lessons.
- **Sample upload** for teachers and Pro users, after the engine can play audio files.
- **A course that ends in a complete song that sounds good.** Parked until the sound of the simulator is good enough.

## 8. Proposed by the assistant, not decided

The owner has seen these and has not said yes. They are here so nobody takes them for decisions.

| Proposal | Where it is argued |
|---|---|
| One promise for the beginner, "learn Live by doing"; the set check is the end of the course, not a second product | `docs/business-plan.md`, section 2 |
| Growth through one search page per skill with the drill embedded; this needs real URLs and server-rendered pages | `docs/business-plan.md`, section 8.1 |
| Cookieless analytics and error reporting; the privacy policy says "no analytics" today, so this needs the owner's choice | `docs/business-plan.md`, section 7 |
| A flat teacher plan, €129 per year, up to 60 students; 20 pilot teachers first | `docs/business-plan.md`, section 5 |
| No piano course; a "keys for producers" module inside the course | conversation of 2026-11-18 |
| A synth device inside the current course before a whole synth course | `docs/instruments-spec.md` (branch `spike/tone`) |
| Lead the pricing page with Lifetime | conversation of 2026-11-18 |

Open risks the owner knows about: Ableton's own free lessons (learn.ableton.com), the referential use of "Ableton
Live" in the headline, one hour with a trademark lawyer, and that no real learner has been watched using the product.

## 9. Look and voice

### What exists today (in `src/styles.css`)

| Role | Value | Use |
|---|---|---|
| Paper | `#efebe3` | Page background: warm, not white |
| Ink | `#141311` | Text, dark buttons |
| Signal | `#ff2e7e` | Hot pink, the one loud colour: main buttons, the marked word in a headline. Text on it is ink, not white (contrast 5.3 against 3.5) |
| Signal ink | `#e0115f` | The pink as a text colour on paper, for large text only |
| Cobalt | `#2747f5` | Second accent, used rarely |
| LED green | `#3ee58f` | "Playing", "correct", focus in the simulator |
| Amber | `#ffc53d` | Solo, warnings, highlights |
| Device dark | `#1a1917` to `#2c2a26` | The simulator: warm charcoal, never blue-black |

Type: Bricolage Grotesque for headlines, Instrument Sans for text, JetBrains Mono for numbers and labels.

The idea behind it: **paper and hardware.** The site is a printed manual; the simulator is a piece of studio
hardware lying on it, with round pads, pill switches, cream keys and a green LCD.

### Voice

- Short sentences. Say what the learner does and why it matters in music.
- Speak to one person. No hype, no "master", no "unlock".
- A musical reason in every drill ("why"), in plain words.
- Humour is dry and rare.

### Direction for the future (draft, not decided)

A visual draft is on a design canvas: https://claude.ai/artifact/LyEGi99Abmb7Gs3y1TEsyh (private to the owner's
account). It shows these ideas:

1. **Keep paper and hardware.** It is already unlike Live and unlike the purple gradients of music-software sites.
2. **One colour per product line**, so a learner knows where they are. The first draft gave orange to the Live
   course, cobalt to the synth course and amber to ear training and challenges; pink has now replaced the orange as the brand colour, so the colour of each line must be set again. Green stays the colour of "right" and "playing" everywhere.
3. **Avatars: the studio crew** (decided, section 6): Kick, Knob, Sine, Fader, Hat, Cable, Metro, Speaker. Flat 2D,
   one outline weight, dot eyes; only eyes and mouth change with the mood. They live in the lesson guide, the class
   list, the share card and empty states, never on a control of the simulator. An earlier idea, not chosen: a round pad with a waveform on it (sine, saw,
   square, triangle, noise, pulse). A learner picks a waveform and a colour. They fit an adult hobby producer and a
   school class alike, need no image generator, stay sharp at 24 pixels, and belong to the synth course by nature.
4. **Levels as hardware, not as badges**: a row of LEDs that light up, a counter on the LCD.
5. **Motion that sounds**: an element moves when something plays, and stays still otherwise. 3D is not part of
   this draft; it costs load time next to the audio engine.

## 10. Changing this document

Only the owner changes sections 1 to 7. A change gets a line in the decision log with its date. Proposals go to
section 8 and move up only when the owner says yes.
