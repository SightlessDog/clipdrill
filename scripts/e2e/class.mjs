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

const admin = { Authorization: 'Bearer owner' }
const dbGet = async path => (await fetch(`${DB}/${path}.json?ns=${NS}`, { headers: admin })).json()
/** Every uid in the Auth emulator (its admin API: accounts:query with the owner token). */
async function authUids() {
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/demo-clipdrill/accounts:query`, { method: 'POST', headers: { ...admin, 'Content-Type': 'application/json' }, body: '{}' })
  return ((await res.json()).userInfo ?? []).map(u => u.localId)
}
const sessionOf = p => p.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:class:v2')))
/**
 * Headless Chromium keeps every page 'visible' (bringToFront does not change it), so a background tab is emulated:
 * document.visibilityState is overridden and a visibilitychange event dispatched, as the browser does.
 */
const setHidden = (p, hidden) => p.evaluate(h => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
  document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
}, hidden)
const frame = (p, timeout) => has(p, '.live-stage .daw', timeout)
/** Poll a Node-side condition (database, Auth emulator). */
async function poll(fn, timeout = 5000) {
  for (const end = Date.now() + timeout; Date.now() < end; await new Promise(r => setTimeout(r, 200))) if (await fn().catch(() => false)) return true
  return false
}
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'
const waiting = (p, re, timeout) => until(p, r => new RegExp(r).test(document.querySelector('.live-wait')?.textContent ?? ''), re.source, timeout)

async function person(name, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts })
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('clipdrill:v1')) localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: null, name: '', guide: true, lang: 'en', voice: false }))
  })
  return tab(ctx, name)
}
async function tab(ctx, name) {
  const p = await ctx.newPage()
  p.on('pageerror', e => { console.log('PAGEERROR', name, String(e).slice(0, 300)); failed++ })
  // The confirm dialog is part of the page (src/ui.tsx): confirm it as soon as it shows, and keep its text.
  await p.addInitScript(() => new MutationObserver(() => { const y = document.querySelector('[data-t="ask-yes"]'); if (y) { window.__lastDialog = document.querySelector('[data-t="ask"] p')?.textContent; y.click() } }).observe(document, { childList: true, subtree: true }))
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
async function signIn(p, email, shotName, storedEmail) {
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
  if (storedEmail) await p.evaluate(e => localStorage.setItem('clipdrill:signin-email', e), storedEmail)
  await p.goto(to.href)
  if (storedEmail) {
    if (!await text(p, /Confirm your e-mail/)) return false
    await shot(p, 'teach-confirm-email')
    await p.fill('input[type=email]', email)
    await p.click('form button:has-text("Sign in")')
  }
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
  // ---- the Firebase part does not load: an error and a retry, not "Connecting…" for ever ----
  const F = await person('guest, offline')
  await F.route('**/src/firebase.ts*', r => r.abort())
  await F.goto(base + '#/teach')
  ok('Firebase chunk fails: the teacher page says so', await text(F, /could not be loaded/))
  await shot(F, 'teach-load-failed-en')
  await F.click('.lang button:nth-child(3)'); await text(F, /Noch mal versuchen/); await shot(F, 'teach-load-failed-de'); await F.click('.lang button:nth-child(1)')
  await F.goto(base + '#/join')
  ok('Firebase chunk fails: the join page says so', await text(F, /could not be loaded/))
  await F.unroute('**/src/firebase.ts*')
  await F.click('button:has-text("Try again")')
  ok('retry loads the classroom', await has(F, '.cls-code-input'))
  await F.context().close()

  // ---- signed out: the teacher page, in two languages; Google opens its sign-in window ----
  // As Safari, where Firebase's popup resolver used to load an iframe and apis.google.com at page load.
  const G = await person('guest', { userAgent: SAFARI })
  const early = []
  G.on('request', q => early.push(q.url()))
  await G.goto(base + '#/teach')
  ok('signed out: sign-in card', await has(G, 'button.cls-google'))
  await G.waitForTimeout(1500)
  ok('no Google request before the Google button', early.length > 0 && !early.some(u => /google|gstatic|firebaseapp\.com|\/auth\/iframe/.test(u)))
  await shot(G, 'teach-signed-out-en')
  await G.click('.lang button:nth-child(3)')
  ok('teacher page in German', await text(G, /Mit Google anmelden/))
  await shot(G, 'teach-signed-out-de')
  await G.click('.lang button:nth-child(1)')
  const [popup] = await Promise.all([G.waitForEvent('popup', { timeout: 5000 }).catch(() => null), G.click('button.cls-google')])
  ok('Google sign-in opens the emulator sign-in window', !!popup && popup.url().includes('127.0.0.1:9099'))
  await popup?.close()
  await G.context().close()

  // ---- teacher: e-mail link sign-in, create a class ----
  const T = await person('teacher')
  ok('teacher signs in with the e-mail link', await signIn(T, EMAIL, 'teach-check-inbox'))
  ok('sign-in link is removed from the address bar', await T.evaluate(() => location.search === '' && location.hash === '#/teach'))
  ok('a new teacher has no classes', await text(T, /No classes yet/))
  const W = await person('teacher, wrong stored address')
  ok('wrong stored e-mail address: the link asks for the address and signs in', await signIn(W, EMAIL, null, 'wrong@school.example'))
  await W.context().close()
  // ---- teaching needs a paid plan: without one there is no form, with one the form comes without a reload ----
  const accounts = await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/demo-clipdrill/accounts:query`, { method: 'POST', headers: { ...admin, 'Content-Type': 'application/json' }, body: '{}' })).json()
  const payer = accounts.userInfo.find(u => u.email === EMAIL).localId
  const planPut = v => fetch(`${DB}/users/${payer}/plan.json?ns=${NS}`, { method: v ? 'PUT' : 'DELETE', headers: admin, body: v ? JSON.stringify(v) : undefined })
  ok('a teacher without a plan gets the paywall, not the form', await has(T, '[data-t="teach-paywall"]') && await T.locator('button:has-text("Create class")').count() === 0)
  ok('the rules refuse a class from a teacher without a plan', await T.evaluate(async () => { const { createClass } = await import('/src/classroom.ts'); try { await createClass('Sneaky', 'T'); return false } catch { return true } }))
  await planPut({ plan: 'annual', sub: 'sub_test' })
  ok('the plan arrives: the form shows', await has(T, 'input[placeholder="Ms Rivera"]', 10000))
  const code = await createClassUI(T, 'Music 9b', 'Ms Rivera')
  ok('class created through the UI, 8-character code', /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/.test(code))

  // ---- a mistyped code leaves no anonymous user behind ----
  const before = await authUids()
  const M = await person('Mistyped')
  await joinUI(M, 'ZZZZ2222', 'Max')
  ok('mistyped code: the student is told so', await until(M, () => /No class has this code/.test(document.querySelector('.cls-err')?.textContent ?? '')))
  await M.click('.lang button:nth-child(3)'); await text(M, /Was deine Lehrkraft sieht/); await shot(M, 'join-de'); await M.click('.lang button:nth-child(1)')
  const after = await authUids()
  ok('mistyped code leaves no anonymous user behind', before.length > 0 && after.length === before.length && after.every(u => before.includes(u)))
  await M.context().close()

  // ---- student joins with the code from the dashboard ----
  const S = await person('Sam')
  await joinUI(S, code, 'Sam', 'join-code')
  ok('student joined through the UI', await until(S, () => location.hash === '#/learn') && await has(S, '.class-chip'))
  ok('dashboard lists the student', await until(T, () => /Sam/.test(document.querySelector('.cls-table')?.textContent ?? '')))

  // Being in a class unlocks nothing (anyone can create one): only the flag that Clipdrill sets for the class does.
  await S.goto(base + '#/lesson/backbeat')
  ok('class member of a plain class is paywalled', await has(S, '.locked'))
  const proClass = (await sessionOf(S)).classId
  const classPro = v => fetch(`${DB}/classes/${proClass}/pro.json?ns=${NS}`, { method: v ? 'PUT' : 'DELETE', headers: admin, body: v ? 'true' : undefined })
  await classPro(true)
  ok('the server gives the class every lesson: the paywall goes without a reload', await gone(S, '.locked') && await has(S, '.player'))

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

  // ---- two tabs of one student: presence holds while one tab is open, also when both took the same slot ----
  const sam1 = await sessionOf(S), C = sam1.classId
  const slotS = await S.evaluate(() => sessionStorage.getItem('clipdrill:presence-slot'))
  ok('presence: one slot c0..c9 per tab', /^c[0-9]$/.test(slotS) && (await dbGet(`classes/${C}/presence/${sam1.uid}`))?.[slotS] === true)
  const S2 = await tab(S.context(), 'Sam, second tab')
  await S2.addInitScript(sl => sessionStorage.setItem('clipdrill:presence-slot', sl), slotS)
  await S2.goto(base + '#/learn'); await S2.waitForSelector('.class-chip')
  // The chip shows before Firebase connects: wait until this tab is connected and has registered its slot.
  ok('second tab connects', await poll(() => S2.evaluate(async () => (await import('/src/classroom.ts')).store.status().connected), 15000))
  await S2.waitForTimeout(1000)
  const s2slot = await S2.evaluate(() => sessionStorage.getItem('clipdrill:presence-slot'))
  await S2.close()
  const slotGone = await poll(async () => !(await dbGet(`classes/${C}/presence/${sam1.uid}`))?.[slotS], 5000)
  if (!slotGone) console.log(`     (slots: first tab ${slotS}, second tab ${s2slot}; presence now ${JSON.stringify(await dbGet(`classes/${C}/presence/${sam1.uid}`))})`)
  ok('second tab with the same slot closes: the slot goes', slotGone)
  const back = Date.now()
  const slotBack = await poll(async () => (await dbGet(`classes/${C}/presence/${sam1.uid}`))?.[slotS] === true, 15000)
  if (!slotBack) {
    const late = await poll(async () => (await dbGet(`classes/${C}/presence/${sam1.uid}`))?.[slotS] === true, 70000)
    console.log(`     (slot back: ${late ? `after ${Math.round((Date.now() - back) / 1000)} s` : 'not within 85 s'}; student tab ${await S.evaluate(() => document.visibilityState + (document.hasFocus() ? ', focused' : ', not focused'))})`)
  }
  ok('the open tab sets its slot again (re-assert)', slotBack)
  ok('the dashboard shows the student online', await until(T, () => [...document.querySelectorAll('.cls-table tr')].some(r => /Sam/.test(r.textContent) && !r.classList.contains('off'))))

  // ---- a hidden student tab while the teacher has control: actions are never applied late ----
  await T.goto(base + sam)
  ok('teacher watches again', await frame(T, 15000))
  await T.click('.live-control')
  await has(S, '.watched-chip.control')
  await setHidden(S, true)
  ok('student tab in the background: the teacher is told so', await waiting(T, /Sam is in another tab now/))
  await shot(T, 'watch-hidden')
  await T.click('.lang button:nth-child(3)'); await waiting(T, /anderen Tab/); await shot(T, 'watch-hidden-de'); await T.click('.lang button:nth-child(1)')
  const S3 = await tab(S.context(), 'Sam, lesson in a second tab')
  await S3.goto(base + '#/lesson/transport'); await S3.waitForSelector('.daw')
  ok('the tab in front shows its simulator to the teacher', await frame(T))
  await T.click('.live-stage [data-t="metronome"]')
  ok('teacher action runs in the tab in front', await has(S3, '[data-t="metronome"].on'))
  await S.waitForTimeout(800)
  ok('the hidden tab does not apply it', await S.locator('[data-t="metronome"].on').count() === 0)
  ok('every action is removed from the queue', await poll(async () => (await dbGet(`classes/${C}/acts/${sam1.uid}`)) === null))
  await setHidden(S3, true)
  await setHidden(S, false)
  await S.waitForTimeout(800)
  ok('hidden tab back in front: the action is not applied late', await S.locator('[data-t="metronome"].on').count() === 0)
  ok('teacher sees that tab again', await until(T, () => !!document.querySelector('.live-stage .daw') && !document.querySelector('.live-stage [data-t="metronome"].on')))
  await S3.close()
  await S.reload(); await S.waitForSelector('.daw')
  await S.waitForTimeout(1000)
  ok('reload replays no old action', await S.locator('[data-t="metronome"].on').count() === 0)
  ok('after the reload the teacher sees the simulator', await frame(T, 15000))
  // A reload reuses the slot; the old page's onDisconnect can remove it after the new page set it. The re-assert brings it back.
  ok('after the reload the student is online (at the latest after the re-assert)', await poll(async () => !!(await dbGet(`classes/${C}/presence/${sam1.uid}`)), 15000) && await frame(T, 15000))
  if (await T.getAttribute('.live-control', 'aria-pressed') === 'true') await T.click('.live-control')
  ok('control handed back again', await has(S, '.watched-chip:not(.control)'))

  // ---- frozen frame: the live state goes, or a second teacher tab on the same student closes ----
  await fetch(`${DB}/classes/${C}/live/${sam1.uid}/state.json?ns=${NS}`, { method: 'DELETE', headers: admin })
  ok('live state removed: the frame goes, the view waits', await waiting(T, /Connecting to Sam/, 3000))
  ok('the student tab publishes again (re-assert)', await frame(T, 15000))
  const T4 = await tab(T.context(), 'teacher, second tab')
  await T4.goto(base + sam)
  ok('second teacher tab watches the same student', await frame(T4))
  await T4.close()
  ok('second teacher tab closed: its onDisconnect removes the watch', await poll(async () => (await dbGet(`classes/${C}/watch/${sam1.uid}`)) === null, 5000))
  ok('the open teacher tab sets the watch again and sees the simulator', await poll(async () => !!(await dbGet(`classes/${C}/watch/${sam1.uid}`)), 5000) && await frame(T, 10000) && await has(S, '.watched-chip'))

  // ---- network drops: presence, watch and the view come back without a reload ----
  await S.context().setOffline(true)
  let t0 = Date.now()
  ok('student offline: the server removes the presence', await poll(async () => !(await dbGet(`classes/${C}/presence/${sam1.uid}`)), 90000))
  console.log(`     (server noticed the student drop after ${Math.round((Date.now() - t0) / 1000)} s)`)
  ok('student offline: the teacher sees it', await waiting(T, /Sam is offline/, 10000))
  await S.context().setOffline(false)
  ok('student back online: presence, watch notice and teacher view come back', await poll(async () => !!(await dbGet(`classes/${C}/presence/${sam1.uid}`)), 30000) && await frame(T, 15000) && await has(S, '.watched-chip'))
  await T.context().setOffline(true)
  ok('teacher offline: the view waits', await has(T, '.live-wait', 10000))
  t0 = Date.now()
  ok('teacher offline: the server ends the watch', await poll(async () => (await dbGet(`classes/${C}/watch/${sam1.uid}`)) === null, 90000) && await gone(S, '.watched-chip'))
  console.log(`     (server noticed the teacher drop after ${Math.round((Date.now() - t0) / 1000)} s)`)
  await T.context().setOffline(false)
  ok('teacher back online: watch and view come back', await has(S, '.watched-chip', 30000) && await frame(T, 15000))
  await T.goto(base + '#/teach')
  ok('chip goes when the teacher stops watching (after the drops)', await gone(S, '.watched-chip'))

  // ---- Studio: the free simulator. The teacher sees a student in it; a teacher saves sets to the account. ----
  await S.goto(base + '#/studio'); await S.waitForSelector('.daw')
  await S.click('[data-t="metronome"]')
  await T.goto(base + '#/teach')
  ok('dashboard shows the student in the Studio', await until(T, () => [...document.querySelectorAll('.cls-table tr')].some(r => /Sam/.test(r.textContent) && /Studio/.test(r.textContent))))
  await T.goto(base + await watchHref(T, 'Sam'))
  ok('teacher sees the student\'s Studio set', await has(T, '.live-stage [data-t="metronome"].on', 15000) && /Studio/.test(await T.textContent('.live-step')))
  const heads = p => p.locator('.session .track-name').count() // tracks + Main
  await T.goto(base + '#/studio'); await T.waitForSelector('.daw')
  await T.fill('.studio-name input', 'Warm-up beat')
  await T.click('[data-t="cat-Instruments"]'); await T.dblclick('[data-t="browser-Bass"]')
  await T.click('button:has-text("Save to my account")')
  ok('teacher saves a set to the account', await text(T, /Saved to your account/))
  const mySets = await dbGet(`teachers/${(await sessionOf(T)).uid}/sets`)
  ok('the set is stored in the first slot', mySets?.s0?.name === 'Warm-up beat' && mySets.s0.json.length > 100)
  await T.click('button:has-text("New set")')
  ok('New set: the three course tracks again', await until(T, () => document.querySelectorAll('.session .track-name').length === 4))
  await T.reload(); await T.waitForSelector('.daw')
  await until(T, () => document.querySelectorAll('.studio-bar select option').length > 1)
  await T.selectOption('.studio-bar select', { label: 'Warm-up beat' })
  ok('the saved set opens after a reload, with its fourth track', await until(T, () => document.querySelectorAll('.session .track-name').length === 5) && await T.inputValue('.studio-name input') === 'Warm-up beat')
  await shot(T, 'studio-teacher')
  await T.goto(base + '#/teach/present'); await T.waitForSelector('.daw')
  await until(T, () => !!document.querySelector('.live-from optgroup option'))
  await T.selectOption('.live-from select', { label: 'Warm-up beat' })
  ok('a saved set can start a presentation', await heads(T) === 5)
  await T.goto(base + '#/teach')

  // ---- paid plan: only the record the server wrote counts; the browser cannot write it ----
  ok('the plan from the server shows as the PRO badge', await has(T, '.pro-badge', 10000))
  await T.goto(base + '#/account')
  ok('account page shows the plan and the way to cancel', await text(T, /You are Pro/) && await text(T, /Annual/) && await text(T, /Manage or cancel subscription/))
  await shot(T, 'account-pro')
  // That a browser cannot write users/{uid}/plan is proved in firebase/rules.test.ts.
  await planPut(null)
  ok('the server takes the plan away: free plan again', await text(T, /You are on the free plan/) && await T.locator('.pro-badge').count() === 0)
  await T.goto(base + '#/teach')
  ok('plan gone: the class page offers the plans, not presenting', await has(T, '[data-t="teach-paywall"]') && await T.locator('a[href="#/teach/present"]').count() === 0)
  await T.goto(base + '#/teach/present')
  ok('plan gone: the present page is closed', await text(T, /Teaching needs a Pro plan/))
  await planPut({ plan: 'annual', sub: 'sub_test' })
  await T.goto(base + '#/teach')
  ok('plan back: presenting is offered again', await has(T, 'a[href="#/teach/present"]', 10000))
  // ---- progress follows the account: users/{uid}/progress, merged both ways, the plan never part of it ----
  const local = () => T.evaluate(() => JSON.parse(localStorage.getItem('clipdrill:v1') ?? '{}'))
  const edit = fn => T.evaluate(async f => { (await import('/src/progress.ts')).update(new Function('p', `return (${f})(p)`)) }, fn.toString())
  await fetch(`${DB}/users/${payer}/progress.json?ns=${NS}`, { method: 'PUT', headers: admin, body: JSON.stringify({ done: 'transport', xp: 30, best: '{"transport":50}', name: '' }) })
  ok('progress stored with the account reaches this browser', await poll(async () => { const p = await local(); return p.done?.includes('transport') && p.xp === 30 && p.best?.transport === 50 }))
  await edit(p => ({ ...p, xp: 60, done: [...p.done, 'views'], best: { ...p.best, transport: 20 } }))
  ok('progress made here reaches the account', await poll(async () => { const p = await dbGet(`users/${payer}/progress`); return p?.done === 'transport,views' && p.xp === 60 && p.best === '{"transport":20}' && !('plan' in p) }))
  // Leave this browser and the account as they were: the checks below expect a learner without progress.
  await fetch(`${DB}/users/${payer}/progress.json?ns=${NS}`, { method: 'DELETE', headers: admin })
  await T.waitForTimeout(300)
  await T.evaluate(() => { const p = JSON.parse(localStorage.getItem('clipdrill:v1')); localStorage.setItem('clipdrill:v1', JSON.stringify({ ...p, done: [], xp: 0, best: {} })) })
  await T.reload()
  await fetch(`${DB}/users/${payer}/progress.json?ns=${NS}`, { method: 'DELETE', headers: admin })
  await planPut(null) // the buy button is for people without a plan
  await T.goto(base + '#/pricing')
  ok('prices are shown in euro with the VAT note', await text(T, /€59\.99/) && await text(T, /Prices include VAT/))
  await T.click('.cart.hot .cart-cta')
  ok('payment service not reachable: a message, not a dead button', await has(T, '.cls-err', 15000))
  await planPut({ plan: 'annual', sub: 'sub_test' })
  const BUY = await person('guest, wants to buy')
  await BUY.goto(base + '#/pricing'); await BUY.click('.cart.hot .cart-cta')
  ok('a visitor without an account is sent to sign in first', await until(BUY, () => location.hash === '#/account') && await has(BUY, 'input[type=email]', 10000))
  await BUY.context().close()
  await T.goto(base + '#/teach')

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
  await T.context().setOffline(true)
  ok('teacher offline while presenting: the bar says so', await text(T, /Reconnecting to/, 10000))
  ok('teacher offline while presenting: the server ends it', await poll(async () => (await dbGet(`classes/${C}/present`)) === null, 90000) && await until(S, () => /not presenting/.test(document.querySelector('.live-wait')?.textContent ?? '')))
  await T.context().setOffline(false)
  ok('teacher back online: the presentation comes back', await has(S, '.live-stage .daw', 30000))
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

  // ---- leave class: the class data and the anonymous user go ----
  const K = await person('Kim')
  await joinUI(K, code, 'Kim')
  await until(K, () => location.hash === '#/learn')
  const kim = await sessionOf(K)
  ok('a student who joins gets an anonymous user', (await authUids()).includes(kim.uid))
  await K.goto(base + '#/join')
  await K.click('button:has-text("Leave class")')
  ok('leave class: the student is out of the class', await poll(async () => (await dbGet(`classes/${C}/members/${kim.uid}`)) === null))
  ok('leave class deletes the anonymous user', await poll(async () => !(await authUids()).includes(kim.uid)))
  await K.context().close()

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
  ok('remove dialog says how to keep the student out', /close the class to new students/.test(await T.evaluate(() => window.__lastDialog ?? '')))
  await S.goto(base + '#/join')
  ok('removed student is told so', await text(S, /no longer in this class/))
  // What the ban guarantees: this browser, while it keeps its identifier, cannot join again (rules refuse the uid).
  ok('removed: the same browser identity cannot join again', await S.evaluate(async c => {
    const m = await import('/src/classroom.ts')
    try { await m.joinClass(c, 'Sam again', 'kick'); return 'joined' } catch (e) { return e.message }
  }, code) === 'closed')
  await S.click('.cls-actions .btn')
  ok('removed student can drop the class from the browser', await until(S, () => !localStorage.getItem('clipdrill:class:v2')))
  ok('dropping the class deletes the anonymous user', await poll(async () => !(await authUids()).includes(sam1.uid)))
  await S.goto(base + '#/lesson/backbeat')
  ok('paywall is back after leaving the class', await has(S, '.locked'))
  // A fresh identifier (here, or a private window) is a new student: only a closed class keeps it out.
  await T.click('button:has-text("Close the class")')
  await text(T, /Closed to new students/)
  await joinUI(S, code, 'Sam again')
  ok('a closed class refuses the removed student with a fresh identifier', await until(S, () => /closed to new students/.test(document.querySelector('.cls-err')?.textContent ?? '')))
  await T.click('button:has-text("Open the class")')
  await text(T, /Open to new students/)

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

  // ---- the teacher deletes the account: classes, index, codes and the Auth user go ----
  await T.click('.cls-actions .btn')
  await has(T, '.cls-list')
  const code3 = await createClassUI(T, 'Music 11c', 'Ms Rivera')
  const { classId: c3, uid: tUid } = await sessionOf(T)
  await T.click('button:has-text("All your classes")')
  await has(T, '.cls-danger')
  await shot(T, 'class-list-en')
  await T.click('.lang button:nth-child(3)'); await text(T, /Mein Konto löschen/); await shot(T, 'class-list-de'); await T.click('.lang button:nth-child(1)')
  await T.click('.cls-danger button:has-text("Delete my account")')
  ok('account deletion: back to the sign-in card', await has(T, 'button.cls-google', 10000))
  ok('account deletion removes the classes', await poll(async () => (await dbGet(`classes/${c3}`)) === null && (await dbGet(`codes/${code3}`)) === null && (await dbGet(`teachers/${tUid}`)) === null))
  ok('account deletion removes the account', !(await authUids()).includes(tUid))
  ok('account deletion clears this browser', await T.evaluate(() => !localStorage.getItem('clipdrill:class:v2') && !localStorage.getItem('clipdrill:signin-email')))
}
await run().catch(e => { console.log('FAIL run aborted:', String(e).split('\n')[0]); failed++ })

await browser.close()
await server.close()
console.log(failed ? `${failed} FAILED` : 'classroom ok')
process.exit(failed ? 1 : 0)
