// Run: npm run test:functions (plain Node, no emulator: sweep() is pure)
import assert from 'node:assert/strict'
import { DAY, cleanClasses, lastActivity, staleAnonymous, sweep, type AuthUser, type ClassNode, type CleanupIo, type Update } from './retention.ts'

const now = Date.UTC(2026, 10, 14)
const old = now - 181 * DAY
const recent = now - 10 * DAY
let cases = 0
const test = async (name: string, fn: () => void | Promise<void>) => { cases++; await fn(); console.log(`ok ${name}`) }
const meta = (created: number, owner = 't1', code = 'AAAAAAAA') => ({ owner, code, created })

await test('activity is the newest of created and every lastSeen', () => {
  assert.equal(lastActivity({ meta: meta(5), progress: { a: { lastSeen: 9 }, b: { lastSeen: 7 } } }), 9)
  assert.equal(lastActivity({ meta: meta(5) }), 5)
  assert.equal(lastActivity({}), 0)
  assert.equal(lastActivity({ meta: meta(5), seen: 11, progress: { a: { lastSeen: 9 } } }), 11)
})

await test('a class idle for more than 180 days goes with its code and index entry', () => {
  assert.deepEqual(sweep({ c1: { meta: meta(old), progress: { s: { lastSeen: old } }, presence: { s: { x: true } } } }, now, { AAAAAAAA: 'c1' }), {
    'classes/c1': null, 'codes/AAAAAAAA': null, 'teachers/t1/classes/c1': null,
  })
})

await test('the code of an expired class goes only while it still points at that class', () => {
  const c1 = { meta: meta(old) }
  assert.deepEqual(sweep({ c1 }, now, { AAAAAAAA: 'other' }), { 'classes/c1': null, 'teachers/t1/classes/c1': null })
  assert.deepEqual(sweep({ c1 }, now, { AAAAAAAA: null }), { 'classes/c1': null, 'teachers/t1/classes/c1': null })
  assert.deepEqual(sweep({ c1 }, now), { 'classes/c1': null, 'teachers/t1/classes/c1': null })
})

await test('180 days exactly is kept; one student active recently keeps an old class', () => {
  assert.deepEqual(sweep({ c1: { meta: meta(now - 180 * DAY), presence: { t1: {} } } }, now), {})
  assert.deepEqual(sweep({ c1: { meta: meta(old), progress: { a: { lastSeen: old }, b: { lastSeen: recent } }, presence: { t1: {} }, members: { a: {}, b: {} } } }, now), {})
})

await test('an old class whose teacher opened the dashboard recently is kept', () => {
  assert.deepEqual(sweep({ c1: { meta: meta(old), seen: recent, progress: { s: { lastSeen: old } }, presence: { t1: {} }, members: { s: {} } } }, now), {})
  assert.deepEqual(sweep({ c1: { meta: meta(old), seen: old } }, now, { AAAAAAAA: 'c1' }), { 'classes/c1': null, 'codes/AAAAAAAA': null, 'teachers/t1/classes/c1': null })
})

await test('a class without meta and without progress goes', () => {
  assert.deepEqual(sweep({ c1: { live: { x: {} } } }, now), { 'classes/c1': null })
})

await test('nobody connected: live, liveAt, acts, watch and present are cleared, the rest stays', () => {
  const c: ClassNode = {
    meta: meta(recent), members: { s: {} }, progress: { s: { lastSeen: recent } },
    live: { s: {}, t1: {} }, liveAt: { s: 1 }, acts: { s: { a: {} } }, watch: { s: { control: true } }, present: true,
  }
  assert.deepEqual(sweep({ c1: c }, now), { 'classes/c1/live': null, 'classes/c1/liveAt': null, 'classes/c1/acts': null, 'classes/c1/watch': null, 'classes/c1/present': null })
  assert.deepEqual(sweep({ c1: { meta: meta(recent) } }, now), {})
})

await test('someone connected: only what may be published now is kept', () => {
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

await test('someone connected: data of uids that are no longer members goes, the owner\'s presence stays', () => {
  const c: ClassNode = {
    meta: meta(recent), members: { s1: {} },
    presence: { t1: { x: true }, gone: { y: true } },
    progress: { s1: { lastSeen: recent }, gone: { lastSeen: recent } },
    watch: { gone: { control: false } }, live: { gone: {} }, liveAt: { gone: 1, s1: 1, t1: 1 },
  }
  assert.deepEqual(sweep({ c1: c }, now), {
    'classes/c1/live/gone': null, 'classes/c1/progress/gone': null, 'classes/c1/presence/gone': null, 'classes/c1/watch/gone': null,
    'classes/c1/liveAt/gone': null,
  })
})

await test('several classes in one update, no path is an ancestor of another', () => {
  const u = sweep({ a: { meta: meta(old, 't1', 'AAAAAAAA') }, b: { meta: meta(recent, 't2', 'BBBBBBBB'), present: true }, c: { meta: meta(recent), presence: { t1: {} } } }, now, { AAAAAAAA: 'a' })
  assert.deepEqual(u, { 'classes/a': null, 'codes/AAAAAAAA': null, 'teachers/t1/classes/a': null, 'classes/b/present': null })
  const keys = Object.keys(u)
  for (const k of keys) for (const j of keys) if (k !== j) assert.ok(!j.startsWith(k + '/'), `${k} is an ancestor of ${j}`)
})

// ---- cleanClasses: the loop over all classes, with fake I/O
function fakeIo(classes: Record<string, ClassNode | 'throw'>, codes: Record<string, string> = {}, failWrite = new Set<string>()) {
  const writes: Update[] = [], warnings: string[] = [], reads: string[] = []
  const io: CleanupIo = {
    async readClass(id) {
      reads.push(id)
      const c = classes[id]
      if (c === 'throw' || !c) throw new Error(`cannot read ${id}`)
      return c
    },
    async readCode(code) { return codes[code] ?? null },
    async write(u) {
      if (Object.keys(u).some((k) => [...failWrite].some((id) => k.startsWith(`classes/${id}`)))) throw new Error('write failed')
      writes.push(u)
    },
    warn(message, data) { warnings.push(`${message} ${data.id}`) },
  }
  return { io, writes, warnings, reads }
}

await test('cleanClasses visits every class in batches, writes per class, collects members of kept classes', async () => {
  const classes: Record<string, ClassNode> = {}
  for (let i = 0; i < 45; i++) classes[`k${String(i).padStart(2, '0')}`] = { meta: meta(recent), members: { [`s${i}`]: {} }, presence: { [`s${i}`]: {} } }
  classes.k07 = { meta: meta(old, 't1', 'CCCCCCCC'), members: { gone: {} } }
  const f = fakeIo(classes, { CCCCCCCC: 'k07' })
  const r = await cleanClasses(Object.keys(classes), f.io, now, 10)
  assert.equal(f.reads.length, 45)
  assert.deepEqual(new Set(f.reads), new Set(Object.keys(classes)))
  assert.equal(r.classes, 45)
  assert.equal(r.failed, 0)
  assert.deepEqual(f.writes, [{ 'classes/k07': null, 'codes/CCCCCCCC': null, 'teachers/t1/classes/k07': null }])
  assert.equal(r.paths, 3)
  assert.equal(r.members.size, 44)
  assert.ok(r.members.has('s44') && !r.members.has('gone')) // members of a deleted class are not kept
  const empty = await cleanClasses([], fakeIo({}).io, now)
  assert.deepEqual([empty.classes, empty.failed], [0, 0])
})

await test('one class that cannot be read or written does not stop the rest', async () => {
  const f = fakeIo({
    a: { meta: meta(old, 't1', 'AAAAAAAA') },
    huge: 'throw',
    b: { meta: meta(old, 't2', 'BBBBBBBB') },
    stuck: { meta: meta(old, 't3', 'DDDDDDDD') },
    c: { meta: meta(recent), members: { s: {} }, presence: { s: {} } },
  }, { AAAAAAAA: 'a', BBBBBBBB: 'b', DDDDDDDD: 'stuck' }, new Set(['stuck']))
  const r = await cleanClasses(['a', 'huge', 'b', 'stuck', 'c'], f.io, now, 2)
  assert.equal(r.failed, 2)
  assert.equal(r.classes, 3)
  assert.deepEqual(f.warnings, ['dailyCleanup: class skipped huge', 'dailyCleanup: class skipped stuck'])
  assert.deepEqual(f.writes.map((u) => Object.keys(u)[0]).sort(), ['classes/a', 'classes/b'])
  assert.ok(r.members.has('s'))
})

// ---- staleAnonymous: which Auth users go
const user = (uid: string, o: Partial<AuthUser> = {}): AuthUser => ({ uid, anonymous: true, created: now - 2 * DAY, lastActive: now - DAY, ...o })

await test('anonymous users of no class go a day after creation; members stay', () => {
  const users = [user('member'), user('loner'), user('newLoner', { created: now - DAY + 60_000, lastActive: now }), user('dayOld', { created: now - DAY })]
  assert.deepEqual(staleAnonymous(users, new Set(['member']), true, now), ['loner'])
})

await test('anonymous users inactive for 180 days go, members too; 180 days exactly stays', () => {
  const users = [user('idle', { created: old, lastActive: now - 181 * DAY }), user('edge', { created: old, lastActive: now - 180 * DAY }), user('active', { created: old, lastActive: recent })]
  assert.deepEqual(staleAnonymous(users, new Set(['idle', 'edge', 'active']), true, now), ['idle'])
})

await test('teachers are never selected', () => {
  const users = [user('teacher', { anonymous: false, created: old, lastActive: old })]
  assert.deepEqual(staleAnonymous(users, new Set(), true, now), [])
})

await test('membership unknown (a class was skipped): only inactivity counts', () => {
  const users = [user('loner'), user('idle', { created: old, lastActive: now - 181 * DAY })]
  assert.deepEqual(staleAnonymous(users, new Set(), false, now), ['idle'])
})

console.log(`${cases} cases passed`)
