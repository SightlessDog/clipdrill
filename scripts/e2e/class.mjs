// Classroom, two real browsers: a student in a lesson, a teacher who watches, takes control and presents.
// Needs `npm run server` (port 8787) and the dev server on port 5199.
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })
const base = 'http://localhost:5199/'
let failed = 0
const ok = (name, cond) => { console.log(cond ? 'ok  ' : 'FAIL', name); if (!cond) failed++ }
const api = async (path, body, key) => (await fetch('http://localhost:8787/api/classes' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) })).json()

const teacher = await api('', { name: 'Music 9b', teacher: 'Ms Rivera' })
const student = await api(`/${teacher.code}/join`, { name: 'Sam' })

async function open(session, name) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const p = await ctx.newPage()
  p.on('pageerror', e => { console.log('PAGEERROR', name, String(e).slice(0, 300)); failed++ })
  await p.goto(base)
  await p.evaluate(([s, n]) => {
    localStorage.setItem('clipdrill:class:v1', JSON.stringify({ ...s, name: n }))
    localStorage.setItem('clipdrill:v1', JSON.stringify({ done: [], xp: 0, plan: null, name: '', guide: true, lang: 'en', voice: false }))
  }, [session, name])
  return p
}
const T = await open(teacher, 'Ms Rivera'), S = await open(student, 'Sam')
const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 5000 }).then(() => true, () => false)
const has = (p, sel) => until(p, s => !!document.querySelector(s), sel)
const gone = (p, sel) => until(p, s => !document.querySelector(s), sel)

// A pro lesson opens for a class member without a plan.
await S.goto(base + '#/lesson/backbeat'); await S.reload()
ok('class member is not paywalled', await gone(S, '.locked') && await has(S, '.player'))

// ---- look over the shoulder ----
await S.goto(base + '#/lesson/transport'); await S.reload(); await S.waitForSelector('.daw')
await T.goto(base + `#/teach/watch/${student.id}`); await T.reload()
ok('teacher sees the student simulator', await has(T, '.live-stage .daw'))
ok('teacher sees lesson and step', await until(T, () => /Press play.*Step 1 of 4/.test(document.querySelector('.live-step')?.textContent ?? '')))
ok('teacher sees the guide ring for the student step', await has(T, '.live-stage .guide'))
ok('student is told the teacher watches', await has(S, '.watched-chip:not(.control)'))

await S.click('.daw'); await S.keyboard.press('Space')
ok('student plays: teacher view shows play', await has(T, '.live-stage .ctl-btn.play.on'))
ok('student passed step 1: teacher sees step 2', await until(T, () => /Step 2 of 4/.test(document.querySelector('.live-step')?.textContent ?? '')))

await T.click('.live-stage [data-t="metronome"]', { force: true, trial: false }).catch(() => {})
await T.waitForTimeout(400)
ok('view-only: teacher click changes nothing', await S.locator('[data-t="metronome"].on').count() === 0)

await S.hover('[data-t="scene-2"]')
ok('teacher sees the student pointer on the same control', await until(T, () => {
  const c = document.querySelector('.peer-cursor i')?.getBoundingClientRect(), r = document.querySelector('.live-stage [data-t="scene-2"]')?.getBoundingClientRect()
  return !!c && !!r && c.left + 7 >= r.left && c.left + 7 <= r.right && c.top + 7 >= r.top && c.top + 7 <= r.bottom
}))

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
await T.reload(); await T.waitForSelector('.daw')
ok('presentation survives a teacher reload', await has(S, '.live-stage .daw'))
await T.goto(base + '#/teach')
ok('presentation ends when the teacher leaves', await until(S, () => /not presenting/.test(document.querySelector('.live-wait')?.textContent ?? '')))

// ---- lock, hostile data, removal ----
const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + teacher.key }
await fetch(`http://localhost:8787/api/classes/${teacher.code}/lock`, { method: 'POST', headers: H, body: JSON.stringify({ on: true }) })
const late = await fetch(`http://localhost:8787/api/classes/${teacher.code}/join`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Late' }) })
ok('locked class refuses a new student', late.status === 423)
ok('dashboard shows the class as closed', await until(T, () => /Closed to new students/.test(document.body.textContent)))

// A student with a line-separator character in the name must not break the teacher's stream, and a
// crafted snapshot (negative tempo while playing froze the audio scheduler) must not hang the teacher's tab.
await fetch(`http://localhost:8787/api/classes/${teacher.code}/lock`, { method: 'POST', headers: H, body: JSON.stringify({ on: false }) })
const evil = await api(`/${teacher.code}/join`, { name: 'Ev\u2028il' })
ok('roster survives a U+2028 name', await until(T, () => /Ev[^]il/.test(document.querySelector('.cls-table')?.textContent ?? '')))
const E = await open(evil, 'Evil')
await E.goto(base + '#/lesson/transport'); await E.reload(); await E.waitForSelector('.daw')
await T.goto(base + `#/teach/watch/${evil.id}`)
ok('teacher watches the third student', await has(T, '.live-stage .daw'))
await E.evaluate(async ([code, key]) => {
  const state = { tracks: [{ clips: [{ name: 'x', bars: 1e6, notes: [] }], devices: [{ type: 'Reverb', id: 1, on: true, p: { decay: 5000, mix: 2 } }] }, {}, {}], tempo: -120, playing: true, sel: { t: 0, s: 0 }, detail: 'clip' }
  await fetch(`/api/classes/${code}/live`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify({ lesson: 'transport', step: 0, state, cursor: null }) })
}, [evil.code, evil.key])
ok('crafted snapshot is drawn clamped, tab stays alive', await until(T, () => document.querySelector('.live-stage .ctl-btn.play.on') && /20/.test(document.querySelector('.live-stage [data-t="tempo"]')?.textContent + document.querySelector('.live-stage [data-t="tempo"] input')?.value)))
ok('teacher tab still responds', await T.evaluate(() => 1 + 1) === 2)
await E.close()

await T.goto(base + '#/teach')
await fetch(`http://localhost:8787/api/classes/${teacher.code}/students/${student.id}`, { method: 'DELETE', headers: H })
await S.goto(base + '#/join')
ok('removed student is told so', await until(S, () => /no longer in this class/.test(document.body.textContent)))
await S.click('.cls-actions .btn')
ok('removed student can drop the class from the browser', await until(S, () => !localStorage.getItem('clipdrill:class:v1')))
await S.goto(base + '#/lesson/backbeat')
ok('paywall is back after leaving the class', await has(S, '.locked'))
await fetch(`http://localhost:8787/api/classes/${teacher.code}`, { method: 'DELETE', headers: H })
ok('deleted class: teacher is told so', await until(T, () => /does not know this class/.test(document.body.textContent)))

if (process.argv[2]) { await T.screenshot({ path: process.argv[2] + '/class-teacher.png' }); await S.screenshot({ path: process.argv[2] + '/class-student.png' }) }
await browser.close()
console.log(failed ? `${failed} FAILED` : 'classroom ok')
process.exit(failed ? 1 : 0)
