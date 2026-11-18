// Hosting headers and the Content Security Policy, in headless Chromium against the hosting emulator.
// Run: npm run test:hosting (builds with VITE_FIREBASE_EMULATOR=1, so the classroom uses the local emulators, then
// starts the hosting, auth and database emulators around this file). Do not deploy that build: `firebase deploy`
// rebuilds first (predeploy in firebase.json).
//
// The production CSP has no localhost origins, so the browser would refuse the emulator connection. The test adds
// exactly the emulator origins to connect-src of the page it loads; everything else is the header Hosting served,
// and the test checks that this header is the one in firebase.json.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

const BASE = 'http://127.0.0.1:5005'
const EMULATORS = 'http://127.0.0.1:9000 ws://127.0.0.1:9000 http://127.0.0.1:9099'
const config = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'firebase.json'), 'utf8'))
const CSP = config.hosting.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value
const browser = await chromium.launch({ executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-mac-arm64/chrome-headless-shell' })

let cases = 0
const failures = []
async function test(name, fn) {
  cases++
  try { await fn(); console.log(`ok ${name}`) } catch (e) { failures.push(name); console.error(`FAIL ${name}: ${e.message}`) }
}

// ---- headers, from Hosting itself
const head = async (p) => (await fetch(BASE + p)).headers
const asset = fs.readdirSync(path.join(import.meta.dirname, '..', 'dist', 'assets')).find((f) => f.endsWith('.js'))

await test('the page is revalidated on every load: /, /index.html, /?x=1, the sign-in link', async () => {
  for (const p of ['/', '/index.html', '/?x=1', '/?mode=signIn&oobCode=abc&apiKey=k']) {
    const h = await head(p)
    assert.equal(h.get('cache-control'), 'no-cache', p)
    assert.equal(h.get('content-security-policy'), CSP, p)
    assert.equal(h.get('x-frame-options'), 'DENY', p)
  }
})

await test('hashed assets are immutable; the voice manifest is revalidated', async () => {
  assert.ok(asset, 'no .js file in dist/assets: build first')
  assert.equal((await head(`/assets/${asset}`)).get('cache-control'), 'public, max-age=31536000, immutable')
  assert.equal((await head('/vo/manifest.json')).get('cache-control'), 'no-cache')
})

// ---- pages: no CSP violation, no page error
async function open(hash, { emulators = true } = {}) {
  const page = await browser.newPage()
  const problems = [], sockets = []
  page.on('console', (m) => { if (/Content Security Policy|A library instrument/.test(m.text())) problems.push(`console: ${m.text()}`) })
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`))
  page.on('websocket', (ws) => sockets.push(ws.url()))
  await page.exposeFunction('__csp', (v) => problems.push(`violation: ${v}`))
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => window.__csp(`${e.violatedDirective} ${e.blockedURI}`)))
  if (emulators) {
    await page.route(`${BASE}/**`, async (route) => {
      if (route.request().resourceType() !== 'document') return route.fallback()
      const res = await route.fetch()
      const headers = res.headers()
      headers['content-security-policy'] = headers['content-security-policy'].replace('connect-src ', `connect-src ${EMULATORS} `)
      await route.fulfill({ response: res, headers })
    })
  }
  await page.goto(BASE + '/' + hash, { waitUntil: 'networkidle' })
  return { page, problems, sockets }
}

for (const hash of ['', '#/teach', '#/join']) {
  await test(`/${hash} loads without CSP violation or page error`, async () => {
    const { page, problems, sockets } = await open(hash)
    try {
      if (hash) {
        // The classroom pages load the Firebase SDK, which connects to the database emulator over WebSocket.
        if (!sockets.length) await page.waitForEvent('websocket', { timeout: 10_000 }).catch(() => {})
        assert.ok(sockets.some((u) => u.startsWith('ws://127.0.0.1:9000/')), `no database connection: ${sockets.join(', ') || 'none'}`)
      }
      await page.waitForTimeout(1000)
      assert.deepEqual(problems, [])
    } finally { await page.close() }
  })
}

// ---- the sampled instrument: its worklet script and its SoundFont load under the real CSP
await test('/#/studio loads the sampler worklet and the SoundFont without CSP violation', async () => {
  const { page, problems } = await open('#/studio', { emulators: false })
  try {
    // A failed worklet script or SoundFont ends in the console warning that `open` collects (Playwright does not report the worklet's own fetch).
    const sf = page.waitForResponse((r) => /\/assets\/clipdrill-[\w-]+\.sf2$/.test(r.url()), { timeout: 10_000 })
    await page.reload({ waitUntil: 'networkidle' })
    assert.equal((await sf).status(), 200)
    assert.match((await sf).headers()['cache-control'], /immutable/)
    await page.waitForTimeout(1500)
    assert.deepEqual(problems, [])
  } finally { await page.close() }
})

await test('the landing page loads neither audio library nor the SoundFont', async () => {
  const page = await browser.newPage()
  try {
    const heavy = []
    page.on('request', (r) => { if (/\.sf2$|spessasynth|MonoSynth|\/assets\/dist-/.test(r.url())) heavy.push(new URL(r.url()).pathname) })
    await page.goto(BASE + '/', { waitUntil: 'networkidle' })
    await page.click('.machine button').catch(() => {})
    await page.waitForTimeout(1500)
    assert.deepEqual(heavy, [])
  } finally { await page.close() }
})

// ---- the reCAPTCHA paths App Check needs are allowed, and nothing next to them
await test('CSP allows the reCAPTCHA Enterprise script and frame paths, and refuses others', async () => {
  const { page, problems } = await open('', { emulators: false })
  // No real Google request: answer every outside request here. CSP decides before a request is made.
  await page.context().route(/^https:\/\//, (route) => route.fulfill({
    status: 200, contentType: route.request().resourceType() === 'script' ? 'text/javascript' : 'text/html', body: '',
  }))
  const load = (kind, url) => page.evaluate(([kind, url]) => new Promise((done) => {
    const el = document.createElement(kind)
    el.src = url
    el.onload = el.onerror = () => done()
    document.body.append(el)
    setTimeout(done, 1000) // a refused frame fires neither event
  }), [kind, url])
  const allowed = [
    ['script', 'https://www.google.com/recaptcha/enterprise.js?render=key'],
    ['script', 'https://www.gstatic.com/recaptcha/releases/abc/recaptcha__en.js'],
    ['iframe', 'https://www.google.com/recaptcha/enterprise/anchor?k=key'],
    ['iframe', 'https://recaptcha.google.com/recaptcha/api2/bframe'],
  ]
  for (const [k, u] of allowed) await load(k, u)
  await page.waitForTimeout(500)
  assert.deepEqual(problems, [], 'an allowed reCAPTCHA URL was refused')
  const refused = [
    ['script', 'https://www.google.com/other.js'],
    ['script', 'https://www.gstatic.com/other.js'],
    ['script', 'https://some-project-default-rtdb.europe-west1.firebasedatabase.app/.lp?start=t'],
    ['iframe', 'https://www.google.com/maps'],
    ['iframe', 'https://some-project-default-rtdb.europe-west1.firebasedatabase.app/.lp?dframe=t'],
  ]
  try {
    for (const [k, u] of refused) {
      const before = problems.filter((p) => p.startsWith('violation')).length
      await load(k, u)
      // A refused frame fires load before the violation event arrives: wait for it.
      for (let t = 0; t < 20 && problems.filter((p) => p.startsWith('violation')).length === before; t++) await page.waitForTimeout(100)
      assert.ok(problems.filter((p) => p.startsWith('violation')).length > before, `${k} ${u} was not refused`)
    }
  } finally { await page.close() }
})

await browser.close()
console.log(`${cases} cases, ${failures.length} failed${failures.length ? ': ' + failures.join('; ') : ''}`)
process.exit(failures.length ? 1 : 0)
