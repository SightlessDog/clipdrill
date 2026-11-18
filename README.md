# Clipdrill

Interactive Ableton Live lessons in the browser. Same model as excelexercises.com: free lessons with no sign-up, then Pro (Monthly $19.99, Annual $59.99, Lifetime €129; prices in EUR), the legal right of withdrawal and a certificate of completion.

```
npm install
npm run dev     # http://localhost:5173
npm test        # replays a solution for every lesson against the reducer
npm run build
```

**Read `docs/identity.md` first.** It says what Clipdrill is, who it is for and which decisions of the owner bind
future work. `docs/spec.md` describes the code as built, `docs/business-plan.md` the business.

## How it fits together

- `src/daw/model.ts` is the pure state model of the simulated DAW (session grid, clips, notes, mixer, devices) and its reducer. Every user action goes through it and is logged, so a lesson can ask for a specific technique, such as a keyboard shortcut.
- `src/daw/audio.ts` is a Web Audio engine. It synthesizes every sound, so the app ships no samples.
- `src/daw/Daw.tsx` is the simulator UI and its keyboard shortcuts.
- `src/lessons.ts` is the curriculum. A lesson is a list of steps, and each step has a `check(state, log)` function. To add a lesson, add an entry and add its solution in `src/lessons.test.ts`.
- Each step can also have an `at(state)` function. It returns the `data-t` ids of the controls the step needs, and `src/pages/Guide.tsx` draws rings and labels on them. Shortcuts written as `[[Cmd+D]]` in the step text get the live keycap prompt.
- Steps can also carry `why` (the musical reason, always shown), `target` (a reference the learner hears and rebuilds by ear), `quiz` (A/B listening question, checked with `answered(log, 'b')`) and `progress` (live feedback for open tasks). Lessons can carry `inLive`, a checklist for repeating the skill in the real program. Types and helpers are in `src/lessons/kit.ts`; the ear and theory modules are in `src/lessons/ear.ts` and `src/lessons/theory.ts`.
- Keyboard handling lives in `src/daw/Daw.tsx`. The key a learner presses acts in the zone that has focus: the clip grid, the clip editor, the device chain or the Browser.

## Languages and voice-over

- The course and the site exist in English, Spanish and German. English strings are the keys. Course content is in `src/i18n/es.ts` and `de.ts`; site pages are in `src/i18n/site.ts`. `npm test` fails when a course string has no translation.
- Voice-over is pre-generated: `npm run vo` sends every step's "why" line to ElevenLabs and writes `public/vo/<lang>/<hash>.mp3` plus `manifest.json`. A clip is named by the hash of its text, so only new or changed lines are generated. `--dry` counts characters, `--lang=de` does one language. The key is read from `.env` (`ELEVENLABS_API_KEY`); voices are set at the top of `scripts/vo.ts`.
- After you change a "why" line or its translation, run `npm run vo` again before you deploy.

## Commits and releases

- Commit messages follow Conventional Commits, for example `feat(daw): add note resizing` or `fix(course): correct hint in Ghost notes`. A git hook in `.githooks/` rejects any other format. `npm install` activates the hook.
- `npm run release` runs the tests, reads the commits since the last tag, picks the next version (from 1.0.0 on: `fix` gives a patch, `feat` a minor, `!` or `BREAKING CHANGE` a major; while the version is 0.x, `feat` also gives a patch, so pass the version yourself: `npm run release -- --release-as 0.3.0`), updates `package.json` and `CHANGELOG.md`, commits and tags. Push with `git push --follow-tags`.

## Not production yet

- **Payments:** Stripe Checkout, customer portal and webhook are built (`functions/src/billing.ts`, plan stored in `users/{uid}/plan`). They are switched off until the owner has done `docs/stripe-setup.md`; the pricing page then shows "Available soon".
- **Accounts and progress:** progress is stored in `localStorage` (`src/progress.ts`). Move it to a database once you have auth.
- **Paywall:** the paywall runs only in the client. Once lessons are worth protecting, serve the Pro lesson definitions from the server.
