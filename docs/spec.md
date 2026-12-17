# Clipdrill specification

Status: 2026-11-17, branch `develop`, version 0.4.0 plus three unreleased commits (`a5cb7ff`, `79d099a`, `2e846f2`).
This document records what was built between 2026-11-13 and 2026-11-17, how it works, which decisions were made and
what is still open. It describes the code as it is, not a plan. The business side is in `docs/business-plan.md`.

Words used here: **simulator** is the browser DAW, **set** is one simulator project, **drill** is one checked step
of a lesson, **Pro** is paid access.

## 1. Product

Clipdrill teaches Ableton Live through drills in a browser simulator. A learner reads one task, does it in the
simulator with the real shortcuts, and the step turns green when the simulator state proves the task was done.

- Site: https://clipdrill.app (Firebase project `clipdrill-e36a2`).
- 41 lessons, 162 drills, 9 modules. Modules 01 and 02 (6 lessons) are free with no sign-up.
- Languages: English, Spanish, German.
- Three parts: the course, the Studio (the simulator as a free DAW, with a set check), and classroom mode for teachers.
- Prices, VAT included: Monthly €19.99, Annual €59.99, Lifetime €129.

Clipdrill is not affiliated with Ableton AG. The footer carries the disclaimer.

## 2. Timeline

| Date | Version | What was built |
|---|---|---|
| 2026-11-13 | 0.1.0 | Project scaffold, simulator model and audio engine, 27 lessons, ES and DE, lesson player, site pages, voice-over, lesson replay test and browser playthroughs |
| 2026-11-14 | | Classroom mode: first on an own relay server, then moved to Firebase Auth and Realtime Database. Teacher dashboard, watch, take control, present. "Show me the solution". Hardening of rules, hosting headers, privacy text |
| 2026-11-16 | 0.2.0 | Production Firebase project, classroom merged, first business plan |
| 2026-11-16 | 0.3.0 | Certificate renamed, simulator restyled with its own look, speed run, lessons put in teaching order, note length, EQ Eight, Delay, Arrangement View, automation, WAV export, sidechain, up to 8 tracks, Studio with saved sets |
| 2026-11-16 | 0.4.0 | Stripe billing: checkout, customer portal, webhook, plan stored on the server |
| 2026-11-17 | unreleased | Domain clipdrill.app, legal pages, checkout consent, cancellation page, set check, two more lessons, landing repositioned, audit and its fixes (section 12) |

## 3. Course

Order is set by `PLAN` in `src/lessons.ts`. Lesson sources: `src/lessons.ts` (core), `src/lessons/ear.ts`,
`theory.ts`, `more.ts`, `shore.ts`. Shared helpers and the standard starting sets are in `src/lessons/kit.ts`.

| Module | Access | Lessons | Drills | Lesson ids |
|---|---|---|---|---|
| 01 First sounds | free | 3 | 11 | launch, transport, first-clip |
| 02 Clips | free | 3 | 15 | draw, duplicate, views |
| 03 Beats | Pro | 5 | 16 | backbeat, velocity, length, th-groove, ear-beat |
| 04 Bass & Harmony | Pro | 5 | 19 | bassline, transpose, th-major-minor, chords, note-length |
| 05 Music basics | Pro | 4 | 15 | th-scales, th-bass-kick, ear-bass, add-track |
| 06 Mixing | Pro | 4 | 12 | mute-solo, volume, pan, ear-mix |
| 07 Effects | Pro | 8 | 34 | filter, eq, reverb, delay, compressor, sidechain, fx-order, ear-ab |
| 08 Arrangement | Pro | 7 | 31 | arr-record, arr-edit, arr-loop, subtract, auto-fade, auto-filter, export |
| 09 Capstone | Pro | 2 | 9 | capstone, finish |

### Shore as the course endpoint

On 16 December 2026 we chose one final song for all learners. A common arrangement lets a student
compare their work with the demo and lets a teacher identify the same passage in every submission.
Earlier exercises still teach individual skills at the course tempo. Students can write original music in the Studio.

| Lesson | Student task | Result |
|---|---|---|
| Export the Shore groove | Listen to bars 17–24 and export the excerpt | `Shore-groove.wav`, eight bars |
| Mix the Shore groove | Duplicate the beat, route Drums to the bass compressor and enable the piano reverb | The same eight bars, ready to compare by ear |
| Finish Shore | Remove drums and bass from bars 1–8 and drums from bars 33–40. Play from bar 1 and export | `Shore.wav`, seven tracks, 64 bars at 112 BPM, about 2 min 17 s |

Each lesson opens a fresh copy. Students can enter directly or repeat a lesson without importing a file.
The final lesson starts with the completed mix. The student shapes the arrangement and exports it.
`demoSong()` in [demo-song.ts](../src/pages/demo-song.ts) supplies the score for the demo and
[the lessons](../src/lessons/shore.ts). Change the score there, then check the excerpt boundaries and exercises.

Checks compare the clips, tempo, instruments, mixer, devices, automation and Session overrides.
Panel selection and playback position do not affect the mix. **Reset this step** restores the last checkpoint.
The final check requires a successful export. A demonstration still counts as Shown, with credit on retry.
Previous lesson completions stay valid. The new capstone tasks have their own progress keys.

Reference exports use the library instruments with normalization off. A missing instrument blocks the
reference export. Studio exports retain the built-in fallback. The goal is the same musical result.
Reverb and browser audio processing can cause small differences between WAV files.

### Step model

A step has these fields:

- `check(state, log)`: true when the task is done. `log` is the trail of actions, so a step can demand a technique
  (a shortcut) and not only a result.
- `at`: the controls that get a guide ring while "Show me where" is on.
- `why`: one sentence on the musical or practical reason. It is also spoken.
- `target`: a loop the learner must rebuild by ear.
- `quiz`: an A/B listening question.
- `progress`: partial feedback such as "Kick: 3 of 4 right".

A lesson also has a spoken `intro` (`src/lessons/intros.ts`), a list `inLive` ("Now do it in Live") and a solution
(`src/lessons/solutions.ts`).

### Lesson player (`src/pages/LessonPage.tsx`)

- The home page and the end of Launching clips link directly to Four on the floor. After the beat, the
  learner can return to the first unfinished lesson. The course order stays the same.
- Nine lessons offer two-bar Before and After examples. These play separate sets built from the lesson moves.
  The examples cannot pass a drill. The learner can switch examples or stop playback with the same button.
- In the Studio, Set check uses the Arrangement when it contains notes. Mix suggestions ignore muted tracks
  and check for overlapping clip ranges. The Shore lessons use the reference mix for grading.
- Open [the beginner test kit](beginner-test.html) locally to time and record five sessions. Export the results
  before closing. These are moderator notes. Keep them out of source control.
- Hint: costs half the XP of the step.
- A demonstration marks a step Shown. The learner can continue or retry. A shown step gives no XP.
- A learner earns Assisted with a hint and Mastered without one. Both count for lesson completion.
  The lesson bonus requires credit for all steps. Replays cannot pay twice. Previous completions stay valid.
- Screens up to 900 px wide offer Daily Beat and a lesson link for use on a computer.
- Speed run: a finished lesson can be repeated from memory with no rings and no hints, against a clock. The best
  time per lesson is stored.
- XP and six levels (150 XP each), a course map with one pad per lesson.
- Voice-over on or off, and speed 0.75×, 1×, 1.25×, 1.5×.
- Certificate "Clipdrill Music Production Fundamentals" after the last lesson, printed from the browser. It has no
  server record and is a keepsake, not proof.

## 4. Simulator (`src/daw/`)

`model.ts` is a pure reducer over `DawState`. `audio.ts` is the Web Audio engine. It uses a SoundFont,
Tone.js and built-in synthesizers. The React parts are `Daw.tsx`, `Session.tsx`, `Arrangement.tsx`, `ClipEditor.tsx`, `Devices.tsx`,
`Knob.tsx`.

**Rule: the simulator behaves like Live 12 and looks like Clipdrill.** Every control and gesture is checked against
the Live 12 manual before it is added. The look is Clipdrill's own since 2026-11-16, because Ableton's brand
guidelines forbid imitating its user interface. Only CSS changed in the restyle: layout, behaviour, shortcuts and
the `data-t` ids stayed.

What it has:

- Session View: tracks, clip slots, scenes, Stop All Clips, clip launch in time.
- Control Bar: tempo, metronome, transport, position, Session/Arrangement switch, Export.
- Browser: Drums, Instruments, Audio Effects. Up to 8 tracks; the three course tracks are fixed.
- MIDI note editor: double-click adds or deletes a note, B is Draw Mode, rectangle selection, Shift adds to the
  selection, drag or arrow keys move notes, note length by edge drag or Shift+Left/Right, loop brace and
  Duplicate Loop, Velocity Editor.
- Mixer: fader, pan, Track Activator, Solo, a safety limiter on Main.
- Devices: Auto Filter, EQ Eight (low cut and one peak), Compressor with sidechain, Reverb, Delay (synced).
- Arrangement View: Arrangement Record, Back to Arrangement, ruler click, insert marker, select, delete, duplicate
  and drag clips, automation with breakpoints.
- Export to WAV by offline render.

State that comes from another browser (classroom) goes through `sanitize` and `reduceRemote` in `model.ts`.

Known gaps against Live: return tracks and sends, sampled sounds and audio clips, warping, quantize (notes sit on
the 16th grid), recording automation by moving a control, a File menu.

## 5. Studio and set check

`#/studio` (`src/pages/Studio.tsx`) is the simulator with no lesson around it, free for everyone.

- One working set is saved in the browser.
- A signed-in teacher saves up to 20 sets in the account and can start presenting from one.
- A student in a class can be watched and controlled in the Studio, as in a lesson.

**Set check** (`src/coach.ts`): 11 rules that read the set's state and name what a teacher would point at first.
Each finding links the lesson that teaches the fix.

| Area | Findings |
|---|---|
| Arrangement | still a loop, song too short, everything starts at once, every section the same, nothing moves over time |
| Mix | kick and bass fight, keys crowd the bass, fader above 0 dB, too much reverb, hi-hats with one velocity, Solo left on |

Limits, stated on the site: it reads sets built in Clipdrill, not Live projects; it does not listen to audio; it
cannot judge taste. Free users see the first finding, Pro users see all.

## 6. Classroom mode

Runs on Firebase Auth and Realtime Database (europe-west1), with no own server. Client: `src/classroom.ts` is a
facade with no Firebase import; `src/firebase.ts` holds the SDK and loads only on classroom pages, with a class
session, or with a known account. A solo learner downloads no Firebase code.

- Teachers sign in with Google or an e-mail link and own several classes.
- Students join with an 8-character code as anonymous users. They need no account.
- Routes: `#/teach` (dashboard), `#/join`, `#/teach/watch/<uid>` (watch and take control), `#/teach/present`,
  `#/class/live` (students follow the teacher).
- The dashboard shows each student's lesson, step, time on the step and XP, live.
- A teacher can close a class to new students and remove a student.
- Retention: a watched simulator is shown live and is not recorded. The function `dailyCleanup` (03:00
  Europe/Berlin) deletes classes with no activity for 180 days, leftover live data, and stale anonymous users.

**Access for class members.** Class members get the free modules and the Studio. A class gets every lesson only
when `classes/{classId}/pro` is `true`. No client can write that node; the project owner sets it in the Firebase
console for pilot teachers (`docs/firebase-setup.md`). A paid teacher plan is not built.

## 7. Accounts, billing and progress

### Accounts

One Firebase account serves teachers and buyers: Google or e-mail link. `#/account` shows the plan and opens
Stripe's customer portal. Account deletion is on the Teach page.

### Billing (`functions/src/billing.ts`, `functions/src/plan.ts`)

The browser never decides who has paid.

| Function | Caller | Does |
|---|---|---|
| `createCheckout` | Upgrade button, signed-in buyer with a confirmed e-mail | Creates the Stripe customer once, returns Stripe's payment page. Stores the buyer's consent with the payment |
| `billingPortal` | Account page | Returns the customer portal address |
| `stripeWebhook` | Stripe | Checks the signature, writes `users/{uid}/plan` in a transaction |
| `cancelRequest` | Cancellation page, no sign-in | Ends matching subscriptions at the end of the term and stores the request |
| `userDeleted` | Firebase Auth | Cancels running subscriptions, removes `users/{uid}` |

Plan rules are pure and tested (`plan.ts`): a subscription gives access while active, in trial or late with a
payment; Lifetime survives the end of a subscription; a full refund of the Lifetime payment ends the access.

The pricing page shows "Available soon" until the build has `VITE_BILLING=1`. The seller of record is Link (Stripe
Managed Payments). Go-live steps are in `docs/stripe-setup.md`.

### `cancelRequest` protections

It must work without sign-in (§ 312k BGB), so it trusts only the e-mail address. It can at worst stop a renewal,
which the owner can undo in the portal. It returns the same receipt for every request, so it does not reveal whether
an address has a subscription. It accepts one request per address, kind and contract per hour. It can enforce
App Check through the parameter `APPCHECK_ENFORCE` (off today, because App Check is off).

### Progress (`src/progress.ts`, `src/account-progress.ts`)

Progress is in the browser's localStorage for everyone. For a signed-in account it is also stored under
`users/{uid}/progress` and merged on sign-in: union of finished lessons, the higher XP, the better time per lesson,
and the highest grade per step. Deploy the database rules before the client that writes grades.
Language, voice and guide settings stay local. The plan is never synced.

## 8. Legal pages

Texts are in `src/legal.ts`, in German, English and Spanish: imprint (`#/imprint`), privacy policy (`#/privacy`),
terms with withdrawal information (`#/terms`), and the cancellation page (`#/cancel`). The pricing page has a
consent box that must be ticked before checkout. The texts were drafted without a lawyer; the points to check are in
`docs/legal-review.md`.

## 9. Languages and voice-over

- English strings are the keys. Course packs: `src/i18n/es.ts`, `de.ts`. Site strings: `src/i18n/site.ts`.
  Classroom strings: `src/i18n/classroom.ts`. `npm test` fails when a translation is missing.
- The language switch shows flag icons, drawn as SVG.
- Voice-over is generated ahead of time with ElevenLabs by `npm run vo` into `public/vo`. `manifest.json` maps the
  hash of the on-screen text to a clip, so a line with no clip is skipped. 93 clips exist per language. Lessons and
  lines added after 2026-11-13 have no clip yet.
- Spanish and German texts and voices have not been reviewed by a native speaker.

## 10. Site and design

- Vite, React 19 and TypeScript. Runtime dependencies: React, Firebase, three self-hosted fonts. No request goes to
  a font or analytics service.
- Hash routes, rendered in the browser. `src/main.tsx` holds the router, navigation, footer and the crash screen.
- Landing page: playable drum machine, three-step explanation, set-check demo that runs the real rules, course map,
  pricing, FAQ, teacher strip.
- The simulator needs a keyboard and a wide screen. On a phone the course pages work and the simulator shows a note.

## 11. Data model and security

Realtime Database, rules in `database.rules.json`:

| Node | Holds | Who writes |
|---|---|---|
| `codes/{code}` | class code to class id | the class owner |
| `teachers/{uid}` | class list, up to 20 saved sets | that teacher |
| `users/{uid}/plan`, `customer` | paid plan, Stripe customer | functions only |
| `users/{uid}/progress` | synced progress, four capped fields | that signed-in user |
| `classes/{id}` | meta, members, progress, presence, live state, watch and control, `locked`, `pro` | owner and members, each on their own part; `pro` nobody |
| `cancellations`, `cancelThrottle` | cancellation requests, throttle | functions only |

Other measures: strict Content Security Policy and security headers in `firebase.json`; every key and value a user
writes is bounded; App Check is wired and off; lesson content ships in the site's JavaScript, so the paywall stops
normal use and not a person who reads the code.

## 12. Audit of 2026-11-17 and what followed

The audit found the product not ready to sell. Fixed the same day:

| Finding | Fix |
|---|---|
| Any class member got every Pro lesson, and anyone could create a class | `classes/{id}/pro`, section 6 |
| `cancelRequest` revealed subscribers and had no limit | Neutral receipt, throttle, App Check parameter, section 7 |
| Progress lived in one browser only | Account sync, section 7 |
| A page error left a blank screen | Crash screen with reload |
| No CI | `.github/workflows/ci.yml`: tests, build, database rules |
| No `robots.txt`, no tags for shared links | Added |
| Landing claimed the set check sees "your project" | Now says it works on songs built in the Studio |
| "Installs 0" in the hero | Removed |
| €199 Lifetime against 3 to 4 hours of drills | Lowered to €129 |
| Cables on the landing page missed the jacks; drum machine changed size with the language | Fixed |
| Business plan out of date | Draft 2 |

## 13. Tests

| Command | Checks |
|---|---|
| `npm test` | Replays every lesson through the reducer, translation completeness, progress merge |
| `npx tsc --noEmit`, `npm run build` | Types, production build |
| `npm run test:functions` | Retention (16 cases), plan rules (15 checks) |
| `npm run test:rules` | Database rules on the emulator (46 cases) |
| `npm run test:e2e` | Two browsers on the emulators: a full class session (132 checks) |
| `npm run test:hosting` | The built site under the real Content Security Policy |
| `scripts/e2e/play.mjs`, `play2.mjs`, `play3.mjs`, `stuck.mjs`, `studio.mjs` | Real-UI playthrough of every lesson, the solution button and the Studio. Need the dev server on port 5199 |

The reducer test alone has missed real UI bugs several times, so the playthroughs run after every UI change. On
this Mac the emulator suites run under `caffeinate -dims`.

## 14. Deployment state

- Deployed on `clipdrill-e36a2`: hosting, database rules, and the functions `dailyCleanup`, `createCheckout`,
  `billingPortal`, `stripeWebhook`, `cancelRequest`, `userDeleted`. The Stripe secret that is set belongs to the
  sandbox.
- The live site is behind `develop`. Not deployed: the set check, the two newest lessons, the repositioned landing
  page, and everything in section 12. The deployed `cancelRequest` is still the old version.
- Database rules, functions and hosting must be deployed together: progress sync and the class flag fail silently
  under the old rules.
- Releases: Conventional Commits, enforced by `.githooks/commit-msg`; `npm run release` bumps the version and tags.

## 15. Decisions

| Date | Decision | Reason |
|---|---|---|
| 2026-11-14 | Managed services only; classroom on Firebase, no own server | The product will be sold and used by schools |
| 2026-11-16 | Match Live's behaviour, keep an own look; do not write to Ableton | Ableton's brand guidelines |
| 2026-11-16 | Certificate without a third-party mark, no LinkedIn angle | Same guidelines; "this is music" |
| 2026-11-16 | Song-based course rebuild parked; the 27 lessons stay and grow | The demo song was too basic |
| 2026-11-16 | Teacher sample upload is a later milestone; sidechain and 8 tracks first | The engine cannot play audio files yet |
| 2026-11-16 | Studio is free | Default, not confirmed as final |
| 2026-11-17 | Stripe Managed Payments stays on, Link is the seller | Invoices and VAT handled by the reseller |
| 2026-11-17 | Monthly plan stays | Owner's choice |
| 2026-11-17 | Class members get the free modules; full access by owner's grant | Closes the paywall hole until a teacher plan exists |
| 2026-11-17 | Lifetime €129 | Price against the amount of content |
| 2026-12-16 | [Use Shore for the last three lessons](#shore-as-the-course-endpoint) | All students finish the same song. This revises the 16 November decision for these lessons only. |

## 16. Not verified

- No real learner has used the product.
- Audio quality and voice-over pronunciation: the owner must listen.
- No purchase, cancellation or refund has been run against Stripe, in the sandbox or live. The new `cancelRequest`
  throttle is type-checked only.
- On the production project: e-mail link sign-in, Google sign-in, a full class session, the scheduled cleanup,
  progress sync, the class `pro` flag.
- The CI workflow has not run.

## 17. Open work

For the owner:

1. Say when to push and deploy.
2. Stripe: sandbox test, then live keys, live prices (Lifetime €129), webhook, `VITE_BILLING=1`.
3. Choose an analytics and an error-reporting service; the privacy policy says "no analytics" today.
4. Use Ableton Learn for one hour.
5. Five real beginners through the free modules.
6. One lawyer hour for the legal texts and the referential use of "Ableton Live".

To build:

1. Real URLs and server-rendered pages for search, with a sitemap.
2. A hero that shows the simulator; navigation and "send me the link" on phones.
3. Voice-over for the lessons added after 2026-11-13; native review of Spanish and German.
4. Teacher plan.
5. Simulator gaps listed in section 4.
