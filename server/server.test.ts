// Run: node server/server.test.ts   (real HTTP against an in-memory server)
import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { once } from 'node:events'
import { start, db, sweep } from './index.ts'

// trustProxy: the test picks its client address with X-Forwarded-For (last entry counts).
const srv = await start({ port: 0, dbPath: ':memory:', trustProxy: true })
const BASE = `http://localhost:${srv.port}`
type Json = Record<string, any>

async function api(method: string, p: string, o: { key?: string; body?: unknown; raw?: string; ip?: string } = {}) {
  const headers: Record<string, string> = { 'x-forwarded-for': o.ip ?? '10.0.0.1' }
  if (o.key) headers.authorization = `Bearer ${o.key}`
  if (o.body !== undefined || o.raw !== undefined) headers['content-type'] = 'application/json'
  const res = await fetch(BASE + p, { method, headers, body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)) })
  const t = await res.text()
  return { status: res.status, json: (t ? JSON.parse(t) : null) as Json, headers: res.headers }
}

// Minimal line-based SSE client. wait() returns the next matching event and drops older events of the same name.
async function sse(p: string, key: string) {
  const ctrl = new AbortController()
  const res = await fetch(BASE + p, { headers: { authorization: `Bearer ${key}` }, signal: ctrl.signal })
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'text/event-stream')
  const queue: { event: string; data: Json }[] = []
  let wake = () => {}
  let ended = false
  const pump = (async () => {
    const reader = res.body!.getReader()
    const dec = new TextDecoder()
    let buf = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      let i
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i)
        buf = buf.slice(i + 2)
        const ev = /^event: (.*)$/m.exec(block) // `.` and `$` stop at U+2028, like other line-based parsers
        const data = /^data: (.*)$/m.exec(block)
        if (ev && data) queue.push({ event: ev[1], data: JSON.parse(data[1]) })
      }
      wake()
    }
  })().catch(() => {}).finally(() => { ended = true; wake() })
  return {
    async wait(event: string, pred: (d: Json) => boolean = () => true, ms = 2000): Promise<Json> {
      const deadline = Date.now() + ms
      for (;;) {
        const i = queue.findIndex((e) => e.event === event && pred(e.data))
        if (i >= 0) {
          const hit = queue[i]
          for (let j = i; j >= 0; j--) if (queue[j].event === event) queue.splice(j, 1)
          return hit.data
        }
        if (ended || Date.now() >= deadline) throw new Error(`no "${event}" event; queued: ${JSON.stringify(queue)}`)
        await new Promise<void>((ok) => { wake = ok; setTimeout(ok, 50) })
      }
    },
    has: (event: string, pred: (d: Json) => boolean) => queue.some((e) => e.event === event && pred(e.data)),
    clear: (event: string) => { for (let j = queue.length - 1; j >= 0; j--) if (queue[j].event === event) queue.splice(j, 1) },
    ended: () => pump.then(() => ended),
    close: () => ctrl.abort(),
  }
}
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
const count = (code: string) => (db.prepare('SELECT count(*) AS n FROM students WHERE code = ?').get(code) as { n: number }).n

// --- health, headers, create, validation
const health = await api('GET', '/api/health')
assert.deepEqual(health.json, { ok: true })
assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
assert.equal(health.headers.get('referrer-policy'), 'no-referrer')
assert.equal((await api('GET', '/api/nope')).status, 404)
assert.equal((await api('POST', '/api/classes', { body: { name: '', teacher: 'Ana' } })).status, 400)
assert.equal((await api('POST', '/api/classes', { body: { name: 'X' } })).status, 400)
const badJson = await api('POST', '/api/classes', { raw: '{nope' })
assert.equal(badJson.status, 400)
assert.equal(typeof badJson.json.error, 'string')
assert.equal((await api('POST', '/api/classes', { body: { name: 'x'.repeat(17_000), teacher: 'Ana' } })).status, 413)

const t = await api('POST', '/api/classes', { body: { name: 'Beat Lab', teacher: 'Ana' } })
assert.equal(t.status, 201)
assert.match(t.json.code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/)
assert.match(t.json.key, /^[0-9a-f]{64}$/)
assert.equal(t.json.role, 'teacher')
const code: string = t.json.code
const tk: string = t.json.key
const C = `/api/classes/${code}`
assert.deepEqual((await api('GET', C, { key: tk })).json, { code, className: 'Beat Lab', teacher: 'Ana', role: 'teacher', id: 'teacher', name: 'Ana', locked: false })

// --- no join-code oracle: unknown class and wrong key look the same
const wrongKey = await api('GET', C, { key: 'f'.repeat(64) })
const unknownClass = await api('GET', '/api/classes/ZZZZZZ', { key: tk })
assert.equal(wrongKey.status, 401)
assert.equal(unknownClass.status, 401)
assert.deepEqual(unknownClass.json, wrongKey.json)
assert.deepEqual((await api('GET', C)).json, wrongKey.json)
assert.equal((await api('POST', '/api/classes/ZZZZZZ/join', { body: { name: 'Bo' } })).status, 404)

// --- join (case-insensitive), roster, U+2028 survives SSE framing
const teacher = await sse(`${C}/events`, tk)
assert.deepEqual(await teacher.wait('roster'), { locked: false, students: [] })
assert.equal((await api('POST', `/api/classes/${code.toLowerCase()}/join`, { body: { name: '  ' } })).status, 400)
const NAME = 'Bo\u2028Li\u2029Z' // escapes, not raw characters; trim() would strip them at the ends
const s = await api('POST', `/api/classes/${code.toLowerCase()}/join`, { body: { name: NAME } })
assert.equal(s.status, 201)
assert.equal(s.json.code, code)
assert.equal(s.json.className, 'Beat Lab')
const sk: string = s.json.key
const sid: string = s.json.id
await teacher.wait('roster', (d) => d.students.length === 1 && d.students[0].name === NAME && !d.students[0].online)
assert.deepEqual((await api('GET', C, { key: sk })).json, { code, className: 'Beat Lab', teacher: 'Ana', role: 'student', id: sid, name: NAME, locked: false })
assert.equal((await api('POST', `${C}/present`, { key: sk, body: { on: true } })).status, 403)
assert.equal((await api('DELETE', C, { key: sk })).status, 403)

// --- lock
assert.equal((await api('POST', `${C}/lock`, { key: sk, body: { on: true } })).status, 403)
assert.equal((await api('POST', `${C}/lock`, { key: tk, body: { on: 1 } })).status, 400)
assert.equal((await api('POST', `${C}/lock`, { key: tk, body: { on: true } })).status, 204)
await teacher.wait('roster', (d) => d.locked === true)
const locked = await api('POST', `${C}/join`, { body: { name: 'Late' } })
assert.equal(locked.status, 423)
assert.equal(typeof locked.json.error, 'string')
assert.equal((await api('GET', C, { key: sk })).json.locked, true)
await api('POST', `${C}/lock`, { key: tk, body: { on: false } })
await teacher.wait('roster', (d) => d.locked === false)

// --- online flips, progress
let student = await sse(`${C}/events`, sk)
assert.deepEqual(await student.wait('present', (d) => !d.on), { on: false })
assert.deepEqual(await student.wait('watch'), { on: false, control: false })
await teacher.wait('roster', (d) => d.students[0].online === true)
const prog = (xp: number, step: number) => ({ done: ['intro'], xp, lesson: 'clips', step })
assert.equal((await api('POST', `${C}/progress`, { key: tk, body: prog(0, 0) })).status, 403)
assert.equal((await api('POST', `${C}/progress`, { key: sk, body: prog(0, 51) })).status, 400)
assert.equal((await api('POST', `${C}/progress`, { key: sk, body: { ...prog(0, 0), done: [1] } })).status, 400)
assert.equal((await api('POST', `${C}/progress`, { key: sk, body: prog(10, 2) })).status, 204)
const r1 = (await teacher.wait('roster', (d) => d.students[0].xp === 10)).students[0]
assert.deepEqual([r1.done, r1.lesson, r1.step], [['intro'], 'clips', 2])
await sleep(5)
await api('POST', `${C}/progress`, { key: sk, body: prog(20, 2) })
const r2 = (await teacher.wait('roster', (d) => d.students[0].xp === 20)).students[0]
assert.equal(r2.stepSince, r1.stepSince, 'same lesson/step keeps stepSince')
await sleep(5)
await api('POST', `${C}/progress`, { key: sk, body: prog(20, 3) })
const r3 = (await teacher.wait('roster', (d) => d.students[0].step === 3)).students[0]
assert.ok(r3.stepSince > r1.stepSince, 'step change moves stepSince')
// per-member rate limit: 30 per second per route
await sleep(1000)
const burst = await Promise.all(Array.from({ length: 35 }, () => api('POST', `${C}/progress`, { key: sk, body: prog(20, 3) })))
assert.ok(burst.some((b) => b.status === 429), 'progress burst hits 429')
assert.ok(burst.filter((b) => b.status === 204).length <= 30)
await sleep(1000)

// --- watch + live (no seq; only watched members are cached)
const live = (n: number, cursor: unknown = null) => ({ lesson: 'clips', step: 3, state: { n }, cursor })
assert.equal((await api('POST', `${C}/live`, { key: sk, body: live(1, { x: 1 }) })).status, 400)
assert.equal((await api('POST', `${C}/live`, { key: sk, body: live(1, { x: 1, y: 2, t: 'x'.repeat(81) }) })).status, 400)
assert.equal((await api('POST', `${C}/live`, { key: sk, body: live(1) })).status, 204) // nobody watches: dropped
assert.equal((await api('POST', `${C}/watch`, { key: tk, body: { id: 'nobody' } })).status, 404)
assert.equal((await api('POST', `${C}/watch`, { key: tk, body: { id: sid } })).status, 204)
assert.deepEqual(await student.wait('watch'), { on: true, control: false })
await api('POST', `${C}/live`, { key: sk, body: live(2, { x: 1, y: 2, t: 'Bo', d: true, junk: 1 }) })
assert.deepEqual(await teacher.wait('live'), { from: sid, lesson: 'clips', step: 3, state: { n: 2 }, cursor: { x: 1, y: 2, t: 'Bo', d: true } })
await api('POST', `${C}/watch`, { key: tk, body: { id: null } })
assert.deepEqual(await student.wait('watch'), { on: false, control: false })
await api('POST', `${C}/watch`, { key: tk, body: { id: sid } })
assert.deepEqual((await teacher.wait('live')).state, { n: 2 }, 'late watch gets the cached snapshot')

// --- act targets one student
const act = { id: sid, actions: [{ type: 'play' }] }
assert.equal((await api('POST', `${C}/act`, { key: tk, body: act })).status, 409)
assert.equal((await api('POST', `${C}/act`, { key: sk, body: act })).status, 403)
await api('POST', `${C}/watch`, { key: tk, body: { id: sid, control: true } })
assert.deepEqual(await student.wait('watch', (d) => d.control), { on: true, control: true })
assert.equal((await api('POST', `${C}/act`, { key: tk, body: { id: sid, actions: [{ type: 'load' }] } })).status, 400)
assert.equal((await api('POST', `${C}/act`, { key: tk, body: { id: sid, actions: [{ type: 3 }] } })).status, 400)
assert.equal((await api('POST', `${C}/act`, { key: tk, body: { id: sid, actions: [] } })).status, 400)
assert.equal((await api('POST', `${C}/act`, { key: tk, body: { actions: [{ type: 'play' }] } })).status, 400)
assert.equal((await api('POST', `${C}/act`, { key: tk, body: { ...act, id: 'someone-else' } })).status, 409)
assert.equal((await api('POST', `${C}/act`, { key: tk, body: act })).status, 204)
assert.deepEqual(await student.wait('act'), { actions: act.actions })

// --- a reconnect restores watch state; the last disconnect drops the cached snapshot
const tab2 = await sse(`${C}/events`, sk)
assert.deepEqual(await tab2.wait('watch'), { on: true, control: true })
tab2.close()
await api('POST', `${C}/watch`, { key: tk, body: { id: null } })
student.close()
await teacher.wait('roster', (d) => d.students[0].online === false)
student = await sse(`${C}/events`, sk)
await teacher.wait('roster', (d) => d.students[0].online === true)
teacher.clear('live') // re-watching with control above replayed the cached frame
await api('POST', `${C}/watch`, { key: tk, body: { id: sid } })
await api('POST', `${C}/live`, { key: sk, body: live(3) })
assert.deepEqual((await teacher.wait('live')).state, { n: 3 }, 'no stale snapshot after the student left')

// --- present
assert.equal((await api('POST', `${C}/watch`, { key: sk, body: { id: sid } })).status, 403)
assert.equal((await api('POST', `${C}/watch`, { key: sk, body: { id: 'teacher' } })).status, 204) // allowed any time
assert.equal((await api('POST', `${C}/live`, { key: tk, body: live(10) })).status, 204) // not presenting: dropped
assert.equal((await api('POST', `${C}/present`, { key: tk, body: { on: 'yes' } })).status, 400)
assert.equal((await api('POST', `${C}/present`, { key: tk, body: { on: true } })).status, 204)
assert.deepEqual(await student.wait('present', (d) => d.on), { on: true })
await api('POST', `${C}/live`, { key: tk, body: live(11) })
const fromTeacher = await student.wait('live')
assert.deepEqual([fromTeacher.from, fromTeacher.state], ['teacher', { n: 11 }])
await api('POST', `${C}/present`, { key: tk, body: { on: false } })
assert.deepEqual(await student.wait('present', (d) => !d.on), { on: false })
await api('POST', `${C}/present`, { key: tk, body: { on: true } })
assert.deepEqual(await student.wait('present', (d) => d.on), { on: true })
await api('POST', `${C}/watch`, { key: sk, body: { id: 'teacher' } }) // would replay a stale snapshot if one were cached
await api('POST', `${C}/live`, { key: tk, body: live(12) })
assert.deepEqual((await student.wait('live')).state, { n: 12 }, 'present off drops the teacher snapshot, keeps the watcher')

// --- teacher disconnect clears watch and presenting
student.clear('watch')
teacher.close()
assert.deepEqual(await student.wait('watch'), { on: false, control: false })
assert.deepEqual(await student.wait('present', (d) => !d.on), { on: false })
const teacher2 = await sse(`${C}/events`, tk)
await teacher2.wait('roster')
student.close()
await teacher2.wait('roster', (d) => d.students[0].online === false)

// --- watch/present need an open event stream (no room without a connection)
const solo = await api('POST', '/api/classes', { body: { name: 'Solo', teacher: 'T' } })
const soloS = await api('POST', `/api/classes/${solo.json.code}/join`, { body: { name: 'S' } })
assert.equal((await api('POST', `/api/classes/${solo.json.code}/present`, { key: solo.json.key, body: { on: true } })).status, 409)
assert.equal((await api('POST', `/api/classes/${solo.json.code}/watch`, { key: solo.json.key, body: { id: soloS.json.id } })).status, 409)
assert.equal((await api('POST', `/api/classes/${solo.json.code}/watch`, { key: soloS.json.key, body: { id: 'teacher' } })).status, 409)

// --- at most 3 event streams per member; a slow reader is dropped
{
  const k = await api('POST', '/api/classes', { body: { name: 'Slow', teacher: 'T' } })
  const K = `/api/classes/${k.json.code}`
  const kt = await sse(`${K}/events`, k.json.key)
  const tabs = await api('POST', `${K}/join`, { body: { name: 'Tabs' } })
  const t1 = await sse(`${K}/events`, tabs.json.key)
  await sse(`${K}/events`, tabs.json.key)
  await sse(`${K}/events`, tabs.json.key)
  const t4 = await sse(`${K}/events`, tabs.json.key)
  assert.equal(await t1.ended(), true, 'the 4th stream closes the oldest')
  await t4.wait('watch')

  const slow = await api('POST', `${K}/join`, { body: { name: 'Slow' } })
  const sock = net.connect(srv.port, 'localhost')
  await once(sock, 'connect')
  sock.write(`GET ${K}/events HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer ${slow.json.key}\r\n\r\n`)
  sock.pause() // never read
  const isSlow = (on: boolean) => (d: Json) => d.students.some((x: Json) => x.id === slow.json.id && x.online === on)
  await kt.wait('roster', isSlow(true))
  await api('POST', `${K}/watch`, { key: k.json.key, body: { id: slow.json.id, control: true } })
  const big = { id: slow.json.id, actions: [{ type: 'pad', pad: 'x'.repeat(15_000) }] }
  const deadline = Date.now() + 20_000
  while (!kt.has('roster', isSlow(false))) {
    assert.ok(Date.now() < deadline, 'slow reader was never dropped')
    if ((await api('POST', `${K}/act`, { key: k.json.key, body: big })).status === 429) await sleep(100)
  }
  sock.destroy()
}

// --- deletes
const s2 = await api('POST', `${C}/join`, { body: { name: 'Cy' } })
const s2conn = await sse(`${C}/events`, s2.json.key)
assert.equal((await api('DELETE', `${C}/students/${sid}`, { key: s2.json.key })).status, 403)
assert.equal((await api('DELETE', `${C}/students/${s2.json.id}`, { key: tk })).status, 204)
await s2conn.wait('removed')
assert.equal(await s2conn.ended(), true)
assert.equal((await api('GET', C, { key: s2.json.key })).status, 401)
await teacher2.wait('roster', (d) => d.students.length === 1)

assert.equal((await api('DELETE', `${C}/students/me`, { key: sk })).status, 204)
assert.equal((await api('GET', C, { key: sk })).status, 401)
await teacher2.wait('roster', (d) => d.students.length === 0)

const s3 = await api('POST', `${C}/join`, { body: { name: 'Di' } })
const s3conn = await sse(`${C}/events`, s3.json.key)
assert.equal(count(code), 1)
assert.equal((await api('DELETE', C, { key: tk })).status, 204)
await s3conn.wait('removed')
await teacher2.wait('removed')
assert.equal(await teacher2.ended(), true)
assert.equal(count(code), 0, 'cascade')
assert.equal((await api('GET', C, { key: tk })).status, 401)

// --- failed auth and failed joins: 30 per 10 minutes per address
const bad = { ip: '10.7.7.7', key: 'e'.repeat(64) }
for (let i = 0; i < 29; i++) assert.equal((await api('GET', `/api/classes/${solo.json.code}`, bad)).status, 401)
assert.equal((await api('POST', '/api/classes/ZZZZZZ/join', { ip: bad.ip, body: { name: 'x' } })).status, 404)
assert.equal((await api('GET', `/api/classes/${solo.json.code}`, bad)).status, 429)
assert.equal((await api('GET', `/api/classes/${solo.json.code}`, { ...bad, key: solo.json.key })).status, 429)
assert.equal((await api('GET', `/api/classes/${solo.json.code}`, { key: solo.json.key })).status, 200, 'other addresses unaffected')

// --- class creation limit keys on the LAST X-Forwarded-For entry
for (let i = 0; i < 10; i++) {
  assert.equal((await api('POST', '/api/classes', { ip: `1.1.1.${i}, 10.9.9.9`, body: { name: `c${i}`, teacher: 'T' } })).status, 201)
}
assert.equal((await api('POST', '/api/classes', { ip: '2.2.2.2, 10.9.9.9', body: { name: 'c', teacher: 'T' } })).status, 429)

// --- static files (only when a build exists)
if (fs.existsSync(path.resolve(import.meta.dirname, '..', 'dist', 'index.html'))) {
  const home = await fetch(`${BASE}/some/route`)
  assert.equal(home.headers.get('content-type'), 'text/html; charset=utf-8')
  assert.equal(home.headers.get('content-security-policy'), "frame-ancestors 'none'")
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff')
  await home.text()
  const trav = await fetch(`${BASE}/..%2fpackage.json`)
  await trav.text()
  assert.equal(trav.status, 404)
}

// --- retention sweep (runs last: it deletes every class)
{
  const DAY = 86_400_000
  const now = Date.now()
  const old = await api('POST', '/api/classes', { ip: '10.5.5.5', body: { name: 'Old', teacher: 'T' } })
  const oldS = await api('POST', `/api/classes/${old.json.code}/join`, { body: { name: 'S' } })
  db.prepare('UPDATE students SET last_seen = ? WHERE id = ?').run(now + 100 * DAY, oldS.json.id)
  sweep(now + 179 * DAY)
  assert.equal((await api('GET', `/api/classes/${solo.json.code}`, { key: solo.json.key })).status, 200, 'active class kept')
  sweep(now + 181 * DAY)
  assert.equal((await api('GET', `/api/classes/${solo.json.code}`, { key: solo.json.key })).status, 401, 'idle class deleted')
  assert.equal(count(solo.json.code), 0)
  assert.equal((await api('GET', `/api/classes/${old.json.code}`, { key: old.json.key })).status, 200, 'student activity keeps a class')
  sweep(now + 281 * DAY)
  assert.equal(count(old.json.code), 0)
  assert.equal((await api('GET', `/api/classes/${old.json.code}`, { key: old.json.key })).status, 401)
}

await srv.close()
console.log('server tests passed')
