// Exercise the production queue locally. No script is fetched.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'
const source = readFileSync(new URL('../../src/analytics.ts', import.meta.url), 'utf8')
const script = stripTypeScriptTypes(source.replace('export const track', 'const track').replace('import.meta.env', 'env'))
const env = { VITE_UMAMI_SRC: 'local', VITE_UMAMI_ID: 'test' }
const location = { origin: 'https://example.test', hash: '#/lesson/launch', search: '?utm_source=test&extra=ignore' }
let tag, navigate
const events = [], window = {}
const document = { createElement: () => ({ dataset: {} }), head: { append: s => { tag = s } } }
const context = { window, env, location, document, URL, URLSearchParams, addEventListener: (_, f) => { navigate = f } }
runInNewContext(script, context)
runInNewContext("track('Lesson 1 started')", context)
location.hash = '#/lesson/transport'
navigate()
window.umami = { track: f => { const { url, name } = f({}); events.push([url.slice(location.origin.length), name]) } }
tag.onload()
for (const path of ['beat', 'join', 'teach/watch']) {
  location.hash = '#/' + path + '/example'
  navigate()
}
assert.deepEqual(events, [
  ['/lesson/launch?utm_source=test', undefined], ['/lesson/launch', 'Lesson 1 started'],
  ['/lesson/transport', undefined], ['/beat', undefined], ['/join', undefined], ['/teach/watch', undefined],
])
console.log('ok: delayed analytics, campaign tags and route labels')
