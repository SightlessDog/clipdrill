// Classroom end to end, in real browsers against the Firebase emulators: a teacher who signs in with an e-mail link,
// creates classes, watches, takes control and presents; students who join with the code.
// Run: npm run test:e2e (starts the auth and database emulators around this file). The script starts its own Vite
// dev server on a free port and stops it at the end. Screenshots go to e2e-shots/.
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../..', import.meta.url))
const SHOTS = root + 'e2e-shots'
const AUTH = 'http://127.0.0.1:9099', DB = 'http://127.0.0.1:9000', NS = 'demo-clipdrill-default-rtdb'
mkdirSync(SHOTS, { recursive: true })

// Empty Firebase config: the app uses the demo project on the emulators, whatever a local .env holds.
for (const k of ['API_KEY', 'AUTH_DOMAIN', 'DATABASE_URL', 'PROJECT_ID', 'APP_ID']) process.env['VITE_FIREBASE_' + k] = ''
process.env.VITE_APPCHECK_SITE_KEY = ''
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } })
await server.listen()
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })

let failed = 0
const ok = (name, cond) => { console.log(cond ? 'ok  ' : 'FAIL', name); if (!cond) failed++ }
const until = (p, fn, arg, timeout = 5000) => p.waitForFunction(fn, arg, { timeout }).then(() => true, () => false)
const has = (p, sel, timeout) => until(p, s => !!document.querySelector(s), sel, timeout)
const gone = (p, sel, timeout) => until(p, s => !document.querySelector(s), sel, timeout)
const text = (p, re, timeout) => until(p, r => new RegExp(r).test(document.body.textContent), re.source, timeout)

async function person(name) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('clipdrill:v1')) localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: null, name: '', guide: true, lang: 'en', voice: false }))
  })
  const p = await ctx.newPage()
  p.on('pageerror', e => { console.log('PAGEERROR', name, String(e).slice(0, 300)); failed++ })
  p.on('dialog', d => d.accept())
  if (process.env.E2E_DEBUG) p.on('console', m => console.log(`[${name}] ${m.type()}: ${m.text().slice(0, 400)}`))
  return p
}
async function shot(p, name) {
  for (const [width, height] of [[1440, 900], [1024, 700]]) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(200)
    await p.screenshot({ path: `${SHOTS}/${name}-${width}.png`, fullPage: true })
  }
  await p.setViewportSize({ width: 1440, height: 900 })
}

/** Teacher sign-in through the UI: ask for the link, read it from the Auth emulator, open it as the e-mail would. */
async function signIn(p, email, shotName) {
  await p.goto(base + '#/teach')
  await p.fill('input[type=email]', email)
  await p.click('button:has-text("E-mail me a sign-in link")')
  const asked = await text(p, /Check your inbox/)
  if (shotName) await shot(p, shotName)
  const { oobCodes } = await (await fetch(`${AUTH}/emulator/v1/projects/demo-clipdrill/oobCodes`)).json()
  const link = new URL(oobCodes.filter(c => c.email === email && c.requestType === 'EMAIL_SIGNIN').at(-1).oobLink)
  // Firebase's action handler sends the browser to the continue URL with these parameters added.
  const to = new URL(link.searchParams.get('continueUrl'))
  for (const k of ['apiKey', 'oobCode', 'mode', 'lang']) if (link.searchParams.has(k)) to.searchParams.set(k, link.searchParams.get(k))
  await p.goto(to.href)
  return asked && await has(p, '.cls-account', 10000) && await until(p, e => document.querySelector('.cls-account')?.textContent.includes(e), email)
}
async function createClassUI(p, name, teacher) {
  await p.fill('input[placeholder="Music production, group B"]', name)
  await p.fill('input[placeholder="Ms Rivera"]', teacher)
  await p.click('button:has-text("Create class")')
  await p.waitForSelector('.cls-code', { timeout: 10000 })
  return (await p.textContent('.cls-code')).replace(/\s/g, '')
}
async function joinUI(p, code, name, shotName) {
  await p.goto(base + '#/join')
  await p.fill('.cls-code-input', code)
  await p.fill('input[autocomplete="given-name"]', name)
  if (shotName) await shot(p, shotName)
  await p.click('button:has-text("Join class")')
}
const watchHref = async (T, name) => {
  await until(T, n => [...document.querySelectorAll('.cls-table tr')].some(r => r.textContent.includes(n) && r.querySelector('a[href^="#/teach/watch/"]')), name)
  return T.locator('.cls-table tr', { hasText: name }).locator('a[href^="#/teach/watch/"]').getAttribute('href')
}
const openClassUI = async (p, name) => { await p.locator('.cls-list tr', { hasText: name }).locator('button:has-text("Open")').click(); await p.waitForSelector('.cls-code') }

const EMAIL = 'rivera@school.example'

// The steps run in order and share state; a step that throws ends the run as a failure, and cleanup still happens.
async function run() {
  // ---- signed out: the teacher page, in two languages; Google opens its sign-in window ----
  const G = await person('guest')
  await G.goto(base + '#/teach')
  ok('signed out: sign-in card', await has(G, 'button.cls-google'))
  await shot(G, 'teach-signed-out-en')
  await G.click('.lang button:has-text("DE")')
  ok('teacher page in German', await text(G, /Mit Google anmelden/))
  await shot(G, 'teach-signed-out-de')
  await G.click('.lang button:has-text("EN")')
  const [popup] = await Promise.all([G.waitForEvent('popup', { timeout: 5000 }).catch(() => null), G.click('button.cls-google')])
  ok('Google sign-in opens the emulator sign-in window', !!popup && popup.url().includes('127.0.0.1:9099'))
  await popup?.close()
  await G.context().close()

  // ---- teacher: e-mail link sign-in, create a class ----
  const T = await person('teacher')
  ok('teacher signs in with the e-mail link', await signIn(T, EMAIL, 'teach-check-inbox'))
  ok('sign-in link is removed from the address bar', await T.evaluate(() => location.search === '' && location.hash === '#/teach'))
  ok('a new teacher has no classes', await text(T, /No classes yet/))
  const code = await createClassUI(T, 'Music 9b', 'Ms Rivera')
  ok('class created through the UI, 8-character code', /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/.test(code))

  // ---- student joins with the code from the dashboard ----
  const S = await person('Sam')
  await joinUI(S, code, 'Sam', 'join-code')
  ok('student joined through the UI', await until(S, () => location.hash === '#/learn') && await has(S, '.class-chip'))
  ok('dashboard lists the student', await until(T, () => /Sam/.test(document.querySelector('.cls-table')?.textContent ?? '')))

  // A pro lesson opens for a class member without a plan.
  await S.goto(base + '#/lesson/backbeat')
  ok('class member is not paywalled', await gone(S, '.locked') && await has(S, '.player'))

  // ---- look over the shoulder ----
  await S.goto(base + '#/lesson/transport'); await S.waitForSelector('.daw')
  const sam = await watchHref(T, 'Sam')
  ok('dashboard offers to watch the student in a lesson', !!sam)
  await T.goto(base + sam)
  ok('teacher sees the student simulator', await has(T, '.live-stage .daw'))
  ok('teacher sees lesson and step', await until(T, () => /Press play.*Step 1 of 4/.test(document.querySelector('.live-step')?.textContent ?? '')))
  ok('teacher sees the guide ring for the student step', await has(T, '.live-stage .guide'))
  ok('student is told the teacher watches', await has(S, '.watched-chip:not(.control)'))

  await S.click('.daw'); await S.keyboard.press('Space')
  ok('student plays: teacher view shows play', await has(T, '.live-stage .ctl-btn.play.on'))
  ok('student passed step 1: teacher sees step 2', await until(T, () => /Step 2 of 4/.test(document.querySelector('.live-step')?.textContent ?? '')))

  await T.click('.live-stage [data-t="metronome"]', { force: true }).catch(() => {})
  await T.waitForTimeout(400)
  ok('view-only: teacher click changes nothing', await S.locator('[data-t="metronome"].on').count() === 0)

  await S.hover('[data-t="scene-2"]')
  ok('teacher sees the student pointer on the same control', await until(T, () => {
    const c = document.querySelector('.peer-cursor i')?.getBoundingClientRect(), r = document.querySelector('.live-stage [data-t="scene-2"]')?.getBoundingClientRect()
    return !!c && !!r && c.left + 7 >= r.left && c.left + 7 <= r.right && c.top + 7 >= r.top && c.top + 7 <= r.bottom
  }))
  await shot(T, 'watch')

  // ---- take control ----
  await T.click('.live-control')
  ok('student is told the teacher has control', await has(S, '.watched-chip.control'))
  await T.click('.live-stage [data-t="metronome"]')
  ok('teacher click works in the student simulator', await has(S, '[data-t="metronome"].on'))
  ok('teacher action completed the student step 2', await until(S, () => document.querySelectorAll('.tape-steps li.done').length === 2))
  ok('teacher view echoes the change', await has(T, '.live-stage [data-t="metronome"].on'))
  await T.click('.live-stage .daw'); await T.keyboard.press('Space')
  ok('teacher keyboard works in the student simulator', await gone(S, '.ctl-btn.play.on'))
  await T.click('.live-control')
  ok('control handed back', await has(S, '.watched-chip:not(.control)'))

  // Student leaves the lesson: the teacher view says so; the teacher leaves: the chip goes.
  await S.goto(base + '#/learn')
  ok('teacher is told the student left the lesson', await until(T, () => /not in a lesson/.test(document.querySelector('.live-wait')?.textContent ?? '')))
  await S.goto(base + '#/lesson/transport'); await S.waitForSelector('.daw')
  ok('view resumes when the student returns', await has(T, '.live-stage .daw'))
  await T.goto(base + '#/teach')
  ok('chip goes when the teacher stops watching', await gone(S, '.watched-chip'))

  // ---- present ----
  await S.goto(base + '#/class/live')
  ok('student sees "not presenting"', await until(S, () => /not presenting/.test(document.querySelector('.live-wait')?.textContent ?? '')))
  await T.goto(base + '#/teach/present'); await T.waitForSelector('.daw')
  ok('student gets the teacher simulator', await has(S, '.live-stage .daw'))
  await T.click('[data-t="metronome"]')
  ok('student sees the teacher change', await has(S, '.live-stage [data-t="metronome"].on'))
  await S.click('.live-stage [data-t="metronome"]', { force: true }).catch(() => {})
  await S.waitForTimeout(400)
  ok('student cannot change the teacher simulator', await T.locator('[data-t="metronome"].on').count() === 1)
  await T.selectOption('.live-from select', 'backbeat')
  ok('teacher loads a lesson set: student sees its title', await until(S, () => (document.querySelector('.live-step')?.textContent ?? '').length > 3))
  await S.goto(base + '#/learn')
  ok('nav offers the presentation to the student', await has(S, '.follow-cta'))
  await S.click('.follow-cta')
  ok('late viewer gets the stored state at once', await has(S, '.live-stage .daw') && await until(S, () => (document.querySelector('.live-step')?.textContent ?? '').length > 3))
  await T.reload(); await T.waitForSelector('.daw')
  ok('presentation survives a teacher reload', await has(S, '.live-stage .daw'))
  await T.goto(base + '#/teach')
  ok('presentation ends when the teacher leaves', await until(S, () => /not presenting/.test(document.querySelector('.live-wait')?.textContent ?? '')))

  // ---- lock ----
  await T.click('button:has-text("Close the class")')
  ok('dashboard shows the class as closed', await text(T, /Closed to new students/))
  const L = await person('Late')
  await joinUI(L, code, 'Late')
  ok('locked class refuses a new student', await until(L, () => /closed to new students/.test(document.querySelector('.cls-err')?.textContent ?? '')))
  await L.context().close()
  await T.click('button:has-text("Open the class")')
  ok('dashboard shows the class as open', await text(T, /Open to new students/))

  // ---- a hostile name and a hostile snapshot ----
  // A line-separator character in a name must not break the roster, and a crafted snapshot (negative tempo while
  // playing froze the audio scheduler) must not hang the teacher's tab.
  const E = await person('Evil')
  await joinUI(E, code, 'Ev il')
  ok('student with a U+2028 name joins', await until(E, () => location.hash === '#/learn'))
  ok('roster survives a U+2028 name', await until(T, () => /Ev[^]il/.test(document.querySelector('.cls-table')?.textContent ?? '')))
  await E.goto(base + '#/lesson/transport'); await E.waitForSelector('.daw')
  await shot(T, 'dashboard')
  await T.goto(base + await watchHref(T, 'il'))
  ok('teacher watches the third student', await has(T, '.live-stage .daw') && await has(E, '.watched-chip'))
  await E.evaluate(async () => {
    const state = { tracks: [{ clips: [{ name: 'x', bars: 1e6, notes: [] }], devices: [{ type: 'Reverb', id: 1, on: true, p: { decay: 5000, mix: 2 } }] }, {}, {}], tempo: -120, playing: true, sel: { t: 0, s: 0 }, detail: 'clip' }
    const { publish } = await import('/src/classroom.ts') // the same module the app runs: what a modified client could send
    publish({ lesson: 'transport', step: 0, state, cursor: null })
  })
  ok('crafted snapshot is drawn clamped, tab stays alive', await until(T, () => document.querySelector('.live-stage .ctl-btn.play.on') && /20/.test(document.querySelector('.live-stage [data-t="tempo"]')?.textContent + document.querySelector('.live-stage [data-t="tempo"] input')?.value)))
  ok('teacher tab still responds', await T.evaluate(() => 1 + 1) === 2)
  await T.goto(base + '#/teach')
  await E.context().close()
  ok('student offline shows as offline on the dashboard', await until(T, () => [...document.querySelectorAll('.cls-table tr.off')].some(r => /Ev[^]il/.test(r.textContent)), undefined, 10000))

  // ---- a teacher tab that closes without saying goodbye: the database clears watch and present ----
  await S.goto(base + '#/lesson/transport'); await S.waitForSelector('.daw')
  const T2 = await person('teacher, second computer')
  ok('sign-in on another computer brings the classes back', await signIn(T2, EMAIL) && await text(T2, /Music 9b/))
  await openClassUI(T2, 'Music 9b')
  await T2.goto(base + await watchHref(T2, 'Sam'))
  ok('second teacher tab watches the student', await has(S, '.watched-chip'))
  await T2.context().close()
  ok('teacher tab closed: watch cleared by the database', await gone(S, '.watched-chip', 10000))
  const T3 = await person('teacher, third computer')
  await signIn(T3, EMAIL); await openClassUI(T3, 'Music 9b')
  await S.goto(base + '#/class/live')
  await T3.goto(base + '#/teach/present'); await T3.waitForSelector('.daw')
  ok('third teacher tab presents', await has(S, '.live-stage .daw'))
  await T3.context().close()
  ok('teacher tab closed: presenting cleared by the database', await until(S, () => /not presenting/.test(document.querySelector('.live-wait')?.textContent ?? ''), undefined, 10000))

  // ---- several classes ----
  await T.click('button:has-text("All your classes")')
  ok('class list shows the class', await text(T, /Music 9b/))
  const code2 = await createClassUI(T, 'Music 10a', 'Ms Rivera')
  ok('second class has its own code', code2 !== code && /Music 10a/.test(await T.textContent('.cls-title')))
  await T.click('button:has-text("All your classes")')
  ok('class list shows both classes', await until(T, () => document.querySelectorAll('.cls-list tr').length === 2))
  await shot(T, 'class-list')
  await openClassUI(T, 'Music 9b')
  ok('switch back: dashboard of the first class with its students', /Music 9b/.test(await T.textContent('.cls-title')) && await text(T, /Sam/))

  // ---- sign out, sign in again ----
  await T.click('.cls-account button:has-text("Sign out")')
  ok('signed out: sign-in card again', await has(T, 'button.cls-google') && await T.evaluate(() => !localStorage.getItem('clipdrill:class:v2')))
  ok('sign in again', await signIn(T, EMAIL))
  ok('signed in again: both classes are back', await until(T, () => document.querySelectorAll('.cls-list tr').length === 2))
  await openClassUI(T, 'Music 9b')

  // ---- removal ----
  await T.locator('.cls-table tr', { hasText: 'Sam' }).locator('button:has-text("Remove")').click()
  await S.goto(base + '#/join')
  ok('removed student is told so', await text(S, /no longer in this class/))
  await S.click('.cls-actions .btn')
  ok('removed student can drop the class from the browser', await until(S, () => !localStorage.getItem('clipdrill:class:v2')))
  await S.goto(base + '#/lesson/backbeat')
  ok('paywall is back after leaving the class', await has(S, '.locked'))
  await joinUI(S, code, 'Sam again')
  ok('removed student cannot join again', await until(S, () => /removed you/.test(document.querySelector('.cls-err')?.textContent ?? '')))

  // ---- delete a class through the UI ----
  await T.click('button:has-text("All your classes")')
  await openClassUI(T, 'Music 10a')
  await T.click('.cls-danger button')
  ok('deleted class leaves the class list', await until(T, () => document.querySelectorAll('.cls-list tr').length === 1 && !/Music 10a/.test(document.querySelector('.cls-list').textContent), undefined, 10000))
  await joinUI(S, code2, 'Kim')
  ok('code of a deleted class finds nothing', await until(S, () => /No class has this code/.test(document.querySelector('.cls-err')?.textContent ?? '')))

  // ---- a class deleted elsewhere (retention clean-up, another device): the teacher is told ----
  await openClassUI(T, 'Music 9b')
  const { classId } = await T.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:class:v2')))
  const del = await fetch(`${DB}/.json?ns=${NS}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ [`classes/${classId}`]: null, [`codes/${code}`]: null }) })
  ok('admin deletes the class', del.ok)
  ok('deleted class: teacher is told so', await text(T, /does not know this class/))
}
await run().catch(e => { console.log('FAIL run aborted:', String(e).split('\n')[0]); failed++ })

await browser.close()
await server.close()
console.log(failed ? `${failed} FAILED` : 'classroom ok')
process.exit(failed ? 1 : 0)
