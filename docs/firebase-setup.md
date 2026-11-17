# Firebase setup for the classroom

This is the checklist to take the classroom to production. Do the steps in this order. Steps marked "cannot be
changed later" are final.

The code side is in this repository: `database.rules.json` (security rules), `functions/` (daily cleanup),
`firebase.json` (Hosting headers and CSP), `.env.example` (web config). Tests: `npm run test:rules`,
`npm run test:functions`, `npm run test:hosting`.

## 1. Project and billing

1. Create a Firebase project in the Firebase console. Do not turn on Google Analytics: the app does not use it.
2. Change the plan to Blaze (pay as you go). Cloud Functions and the scheduled cleanup need it.
3. In Google Cloud Billing, open Budgets and alerts. Create a budget for this project (for example 50 EUR a month)
   with e-mail alerts at 50 %, 90 % and 100 %. A budget only sends alerts. It does not stop costs.
4. In Project settings > Privacy (or the Google Cloud console), accept the Firebase Data Processing and Security
   Terms for the company account.

## 2. Realtime Database (cannot be changed later)

1. Build > Realtime Database > Create database.
2. Location: **Belgium (europe-west1)**. The location of the default instance cannot be changed later. A wrong
   location means a new project.
3. Start in locked mode. The deploy in step 9 replaces the rules.
4. Copy the database URL. It has this form: `https://<project>-default-rtdb.europe-west1.firebasedatabase.app`.

## 3. Authentication

1. Build > Authentication > Get started.
2. Sign-in method: turn on these providers.
   - **Google**. Set the public project name and the support e-mail.
   - **Email/Password**, with **Email link (passwordless sign-in)** on. Teachers sign in with the link only.
   - **Anonymous**. Students are anonymous users.
3. Settings > Authorized domains: add the Hosting domains (`<project>.web.app`, `<project>.firebaseapp.com`) and
   the custom domain if there is one. Remove `localhost` from the production project.
4. Settings > Sign-up quota (new accounts per IP address per hour): this limits how fast one address can create
   anonymous users and fill an unlocked class. A school often has one public IP address for all its rooms, and a
   class of 30 joins in one minute. Set the quota high enough for the largest school you expect in one hour (for
   example 300), not lower.
5. Templates: set the language and the sender name of the sign-in e-mail. Firebase sends it from
   `noreply@<project>.firebaseapp.com` unless you set a custom domain for e-mail.

### Identity Platform

The app does not need the upgrade to Firebase Authentication with Identity Platform. If you upgrade for other
reasons (SLA, blocking functions), **do not turn on the automatic clean-up of anonymous accounts**. It deletes
anonymous accounts 30 days after creation, which removes students from classes during the school year. The daily
cleanup function deletes anonymous users with the correct rules (section 10).

## 4. App Check (reCAPTCHA Enterprise)

1. In the Google Cloud console, open Security > reCAPTCHA Enterprise. Enable the API. Create a key of type
   **Website**, with the same domains as in step 3.3. Do not use the checkbox challenge.
2. In the Firebase console, open Build > App Check. Register the web app with the **reCAPTCHA Enterprise** provider
   and the key from step 1.
3. Put the key in `VITE_APPCHECK_SITE_KEY` (section 5).
4. Do **not** turn on enforcement at launch. Deploy, then watch App Check > APIs > Realtime Database for one to two
   weeks. Turn on enforcement for the Realtime Database when nearly all requests are "verified". Old clients without
   a token stop working at that moment, so wait until the cached page has reloaded everywhere (it is revalidated on
   every load).
5. The daily cleanup uses the Admin SDK. Enforcement does not affect it.

## 5. Web config (`.env`)

1. Project settings > General > Your apps: add a **Web app**. Do not tick Firebase Hosting setup in the wizard.
2. Copy `.env.example` to `.env` and fill in:
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` from
     the web app config.
   - `VITE_FIREBASE_DATABASE_URL`: the URL from step 2.4.
   - `VITE_APPCHECK_SITE_KEY`: the key from section 4.
3. These values are public. Access is controlled by the rules, the Auth settings and App Check.
4. A production build without these values switches the classroom off and prints a warning.

## 6. Connect the repository

```sh
npx firebase login
npx firebase use --add      # choose the project, alias "prod"
```

This writes `.firebaserc`. Commit it.

## 7. CSP: add the database host

**Since 2026-11-17 the site uses WebSockets only** (`forceWebSockets()` in `src/firebase.ts`). Reason: after one
failed socket the SDK switched to long polling on an `s-...` server host that this policy blocks, and the database
stayed dead in that browser (found when a paid plan did not show after the return from Stripe). A school network
that blocks WebSockets must allow `wss://*.firebasedatabase.app`. The rest of this section explains long polling
and applies only if that decision is reversed.

The Content Security Policy in `firebase.json` allows WebSocket connections to any `*.firebasedatabase.app` host in
`connect-src`. That is enough when WebSockets work.

When a network blocks WebSockets (common in schools), the database SDK falls back to long polling. Long polling
loads data as `<script>` tags from the database host and opens a hidden frame on the same host. So it needs the
host in `script-src` and in `frame-src`. A wildcard there would let any Firebase project serve script to this page,
so the policy names one host only:

1. In `firebase.json`, in the `Content-Security-Policy` value, add the exact database host to `script-src` and to
   `frame-src`, for example:
   `https://<project>-default-rtdb.europe-west1.firebasedatabase.app`
2. Test with WebSockets blocked (section 11). If the browser console shows a CSP refusal for another host (see
   below), add that exact host too.

What the SDK source shows (`@firebase/database` 1.1.6, `BrowserPollConnection` and `repoInfoConnectionURL`):

- Long-polling data arrives through `<script>` elements inside a hidden `about:blank` frame. That frame inherits
  the page CSP, so `script-src` decides. `frame-src` does not apply to `about:blank`.
- A second hidden frame (the disconnect ping) has its `src` on the database host. `frame-src` decides.
- Long polling uses no `fetch` or XHR, so `connect-src` does not decide.
- The URLs use the SDK's "internal host". It starts as the configured host. The server can name another host in its
  handshake (a server name that starts with `s-`). The SDK then uses that host and stores it in `localStorage`.
  If this happens in your project, the exact configured host is not enough. You then see refusals for an `s-...`
  host. Add that host, or accept that the classroom needs WebSockets and tell schools to allow
  `wss://*.firebasedatabase.app`. Do not add a wildcard to `script-src`.

## 8. Functions

The function `dailyCleanup` runs every day at 03:00 Europe/Berlin in `europe-west1`. It needs Node 22 in Cloud
Functions (`functions/package.json`). The first deploy enables the Cloud Functions, Cloud Build, Artifact Registry
and Cloud Scheduler APIs. The default compute service account must keep its roles (Firebase deploy sets them).

## 9. Deploy

```sh
npm ci && npm --prefix functions ci
npm run test:rules && npm run test:functions && npm run test:hosting
npx firebase deploy --only database,functions,hosting
```

The Hosting deploy runs `npm run build` first (`predeploy` in `firebase.json`), so it always deploys a production
build made with `.env`. (`npm run test:hosting` leaves a test build in `dist`.)

## 10. Retention, as the code does it

- A class with no activity for 180 days is deleted with everything in it: members, progress, the banned list,
  live data. Activity is the class creation, the teacher opening the dashboard, or a student's progress.
- Live data (a watched simulator, a presentation) is removed when the browser disconnects, by the database server
  (`onDisconnect`). If that fails, the daily cleanup removes it. Live data is never kept for more than about 24 hours.
- Anonymous users (students) are deleted from Auth when they are in no class and were created more than 24 hours
  ago, or when they were not active for 180 days (last sign-in or last token refresh). If the job could not read
  every class, it deletes only the inactive ones.
- Teacher accounts are not deleted by the code. Delete them on request in the console (Authentication > Users) after
  the teacher deleted their classes.
- Database backups: not turned on. If you turn them on, the backups keep deleted data for their own period. Add
  that period to the privacy notice.

## 11. Test on the real project before launch

The emulators cannot prove these. Test each one on the deployed site:

1. **CSP on real Hosting**: open `/`, `#/teach`, `#/join` with the developer tools open. No CSP message in the
   console. With App Check on, the reCAPTCHA script loads (no refusal for `www.google.com/recaptcha/` or
   `www.gstatic.com/recaptcha/`).
2. **Cache**: `curl -I https://<domain>/` and `curl -I "https://<domain>/?mode=signIn"` show
   `Cache-Control: no-cache`.
3. **E-mail link**: request a link for a school address and a private address. Check that it arrives (also the spam
   folder), opens the site root, and signs in. Open it on a second device: it asks for the address again.
4. **Google popup**: sign in with Google in Chrome, Firefox and Safari. Also with third-party cookies blocked.
5. **WebSockets blocked**: in a network that blocks WebSockets (or with a browser extension or proxy that blocks
   `wss:`), join a class, let the teacher watch the student and present. Fix the CSP as in section 7 if needed.
6. **Scheduled function**: in Google Cloud > Cloud Scheduler, run the `dailyCleanup` job once by hand ("Force
   run"). In Cloud Logging, find `dailyCleanup done` with the counts, and no `class skipped` warning.
7. **App Check**: after enforcement, the classroom still works in Chrome, Firefox, Safari and on a school
   Chromebook.
8. **Rules**: the deployed rules match `database.rules.json` (Realtime Database > Rules).

## 12. Privacy facts for the privacy notice and the lawyer

What is stored, where, and who processes it:

| Data | Where | Kept until |
| --- | --- | --- |
| Teacher account: e-mail address, Google profile name and photo URL (Google sign-in), sign-in times, the sign-in provider | Firebase Authentication | the account is deleted |
| Student account: a random user id and creation, sign-in and token refresh times. No name, no e-mail | Firebase Authentication | see section 10 |
| Class: name, teacher display name, join code, creation time, last dashboard visit | Realtime Database, europe-west1 | class deleted |
| Member: display name the student types (max. 40 characters), join time | Realtime Database, europe-west1 | student leaves or is removed, or class deleted |
| Progress: finished lessons, XP, current lesson and step, last seen time | Realtime Database, europe-west1 | as member |
| Presence: which tabs are open (no device data) | Realtime Database, europe-west1 | disconnect |
| Live simulator state and pointer position, only while the teacher watches or presents | Realtime Database, europe-west1 | disconnect, at most about 24 hours |
| Teacher actions sent to a student's simulator | Realtime Database, europe-west1 | applied by the student |
| Banned user ids of a class | Realtime Database, europe-west1 | class deleted |
| Cleanup logs: counts and class ids | Cloud Logging | the log bucket retention (default 30 days) |

Google services that process data:

- **Firebase Authentication**: account data. Auth user records are **not region-pinned**. They can be stored and
  processed outside the EU, also in the US.
- **Firebase Realtime Database** in europe-west1 (Belgium): class data. Google support and operations can access
  it from outside the EU under the data processing terms.
- **Cloud Functions** in europe-west1: runs the daily cleanup.
- **Firebase Hosting**: serves the site from Google's global CDN. It processes the IP address of every request.
- **Google sign-in**: Google processes the teacher's Google account login.
- **E-mail link sign-in**: Google sends the e-mail with the sign-in link.
- **reCAPTCHA Enterprise** (App Check): collects browser and device signals and the IP address to tell people from
  bots. It runs on every visitor of the classroom pages, also students. Check its terms for use with minors.
- **Cloud Logging**: function logs. The default log bucket is global unless you set a region for it.

Points for the notice:

- Students are minors. They need no e-mail address. Tell teachers to have students use a first name or a nickname.
- The teacher sees each student's progress and, while watching, the student's simulator live. Nothing of the live
  view is recorded.
- The school or teacher decides why the data is processed. Check whether the school is the controller and the
  product is the processor, and sign data processing agreements with schools if so.

## Saved sets (Studio)

A signed-in teacher saves sets from the Studio (`#/studio`) under `teachers/{uid}/sets/s0` to `s19`: 20 slots of up to
200 000 characters each, so at most 4 MB per account. The rule is in `database.rules.json`, the test in
`firebase/rules.test.ts`. Deleting the account removes the sets. After a change to the rules, deploy them:
`npx firebase deploy --only database --project clipdrill-e36a2`. Until then the production database refuses saved sets.

## Every lesson for a class (pilot teachers)

A class gives its members the Pro lessons only when `classes/{classId}/pro` is `true`. No browser can write it: set it
in the Firebase console (Realtime Database > `classes` > the class id, which is in `teachers/{uid}/classes` > add child
`pro` = `true`), and delete the child to end the access. Students see the change without a reload.
