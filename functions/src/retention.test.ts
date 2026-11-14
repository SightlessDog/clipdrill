// Run: npm run test:functions (plain Node, no emulator: sweep() is pure)
import assert from 'node:assert/strict'
import { DAY, afterDisconnect, lastActivity, sweep, type ClassNode } from './retention.ts'

const now = Date.UTC(2026, 10, 14)
const old = now - 181 * DAY
const recent = now - 10 * DAY
let cases = 0
const test = (name: string, fn: () => void) => { cases++; fn(); console.log(`ok ${name}`) }
const meta = (created: number, owner = 't1', code = 'AAAAAAAA') => ({ owner, code, created })

test('activity is the newest of created and every lastSeen', () => {
  assert.equal(lastActivity({ meta: meta(5), progress: { a: { lastSeen: 9 }, b: { lastSeen: 7 } } }), 9)
  assert.equal(lastActivity({ meta: meta(5) }), 5)
  assert.equal(lastActivity({}), 0)
  assert.equal(lastActivity({ meta: meta(5), seen: 11, progress: { a: { lastSeen: 9 } } }), 11)
})

test('a class idle for more than 180 days goes with its code and index entry', () => {
  assert.deepEqual(sweep({ c1: { meta: meta(old), progress: { s: { lastSeen: old } }, presence: { s: { x: true } } } }, now), {
    'classes/c1': null, 'codes/AAAAAAAA': null, 'teachers/t1/classes/c1': null,
  })
})

test('180 days exactly is kept; one student active recently keeps an old class', () => {
  assert.deepEqual(sweep({ c1: { meta: meta(now - 180 * DAY), presence: { t1: {} } } }, now), {})
  assert.deepEqual(sweep({ c1: { meta: meta(old), progress: { a: { lastSeen: old }, b: { lastSeen: recent } }, presence: { t1: {} }, members: { a: {}, b: {} } } }, now), {})
})

test('an old class whose teacher opened the dashboard recently is kept', () => {
  assert.deepEqual(sweep({ c1: { meta: meta(old), seen: recent, progress: { s: { lastSeen: old } }, presence: { t1: {} }, members: { s: {} } } }, now), {})
  assert.deepEqual(sweep({ c1: { meta: meta(old), seen: old } }, now), { 'classes/c1': null, 'codes/AAAAAAAA': null, 'teachers/t1/classes/c1': null })
})

test('a class without meta and without progress goes', () => {
  assert.deepEqual(sweep({ c1: { live: { x: {} } } }, now), { 'classes/c1': null })
})

test('nobody connected: live, acts, watch and present are cleared, the rest stays', () => {
  const c: ClassNode = {
    meta: meta(recent), members: { s: {} }, progress: { s: { lastSeen: recent } },
    live: { s: {}, t1: {} }, acts: { s: { a: {} } }, watch: { s: { control: true } }, present: true,
  }
  assert.deepEqual(sweep({ c1: c }, now), { 'classes/c1/live': null, 'classes/c1/acts': null, 'classes/c1/watch': null, 'classes/c1/present': null })
  assert.deepEqual(sweep({ c1: { meta: meta(recent) } }, now), {})
})

test('someone connected: only what may be published now is kept', () => {
  const c: ClassNode = {
    meta: meta(recent), presence: { t1: { x: true }, s1: { y: true } },
    members: { s1: {}, s2: {}, s3: {} },
    watch: { s1: { control: true }, s2: { control: false } },
    live: { t1: {}, s1: {}, s2: {}, s3: {} },
    acts: { s1: { a: {} }, s2: { a: {} }, s3: { a: {} } },
  }
  assert.deepEqual(sweep({ c1: c }, now), {
    'classes/c1/live/t1': null, // not presenting
    'classes/c1/live/s3': null, // not watched
    'classes/c1/acts/s2': null, // watched without control
    'classes/c1/acts/s3': null,
  })
  assert.deepEqual(sweep({ c1: { ...c, present: true } }, now)['classes/c1/live/t1'], undefined)
})

test('someone connected: data of uids that are no longer members goes, the owner\'s presence stays', () => {
  const c: ClassNode = {
    meta: meta(recent), members: { s1: {} },
    presence: { t1: { x: true }, gone: { y: true } },
    progress: { s1: { lastSeen: recent }, gone: { lastSeen: recent } },
    watch: { gone: { control: false } }, live: { gone: {} },
  }
  assert.deepEqual(sweep({ c1: c }, now), {
    'classes/c1/live/gone': null, 'classes/c1/progress/gone': null, 'classes/c1/presence/gone': null, 'classes/c1/watch/gone': null,
  })
})

test('several classes in one update, no path is an ancestor of another', () => {
  const u = sweep({ a: { meta: meta(old, 't1', 'AAAAAAAA') }, b: { meta: meta(recent, 't2', 'BBBBBBBB'), present: true }, c: { meta: meta(recent), presence: { t1: {} } } }, now)
  assert.deepEqual(u, { 'classes/a': null, 'codes/AAAAAAAA': null, 'teachers/t1/classes/a': null, 'classes/b/present': null })
  const keys = Object.keys(u)
  for (const k of keys) for (const j of keys) if (k !== j) assert.ok(!j.startsWith(k + '/'), `${k} is an ancestor of ${j}`)
})

test('after the last connection: student and owner', () => {
  assert.deepEqual(afterDisconnect('s1', 't1'), { 'live/s1': null, 'acts/s1': null })
  assert.deepEqual(afterDisconnect('t1', 't1'), { 'live/t1': null, present: null, watch: null, acts: null })
})

console.log(`${cases} cases passed`)
