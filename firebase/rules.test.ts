// Security rules tests for database.rules.json. Run: npm run test:rules (starts the database emulator around this file).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { setLogLevel } from 'firebase/app'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestContext } from '@firebase/rules-unit-testing'

setLogLevel('silent') // expected permission_denied warnings would bury the result
const env = await initializeTestEnvironment({
  projectId: 'demo-clipdrill',
  database: { rules: fs.readFileSync(path.join(import.meta.dirname, '..', 'database.rules.json'), 'utf8') },
})

// --- users
const verified = (provider: 'google.com' | 'password') => ({ email: 'x@school.de', email_verified: true, firebase: { sign_in_provider: provider } })
const anon = { provider_id: 'anonymous' as const, firebase: { sign_in_provider: 'anonymous' as const } }
const tA = env.authenticatedContext('tA', verified('google.com')) // owner of class A
const tB = env.authenticatedContext('tB', verified('password')) // owner of class B, a stranger to class A
const tUnverified = env.authenticatedContext('tU', { email: 'u@school.de', email_verified: false, firebase: { sign_in_provider: 'password' } })
const s1 = env.authenticatedContext('s1', anon) // member of A
const s2 = env.authenticatedContext('s2', anon) // member of A
const s3 = env.authenticatedContext('s3', anon) // member of nothing
const nobody = env.unauthenticatedContext()

// --- fixture: class A (tA, members s1 s2), class B (tB, no members)
const A = 'classAAAAAAAAAAAAAAA' // 20 chars, push id alphabet
const B = 'classBBBBBBBBBBBBBBB'
const SV = { '.sv': 'timestamp' }
const now = () => Date.now()
const progress = (o: Record<string, unknown> = {}) => ({ done: 'transport,views', xp: 120, lesson: 'launch', step: 2, stepSince: SV, lastSeen: SV, ...o })
function seed() {
  const t = now()
  return {
    codes: { AAAAAAAA: A, BBBBBBBB: B },
    teachers: { tA: { classes: { [A]: true } }, tB: { classes: { [B]: true } } },
    users: { tA: { plan: { plan: 'teacher', sub: 'sub_a' } }, tB: { plan: { plan: 'teacher', sub: 'sub_b', lifetime: true } } }, // both teachers have the teacher plan
    classes: {
      [A]: {
        meta: { name: 'Class A', teacher: 'Ms A', owner: 'tA', code: 'AAAAAAAA', created: t },
        members: { s1: { name: 'Sam', joined: t }, s2: { name: 'Kim', joined: t } },
        progress: { s1: { done: 'transport', xp: 10, lesson: 'views', step: 1, stepSince: t, lastSeen: t }, s2: { done: '', xp: 0, step: 0, stepSince: t, lastSeen: t } },
        presence: { s1: { c1: true }, tA: { c9: true } },
      },
      [B]: { meta: { name: 'Class B', teacher: 'Mr B', owner: 'tB', code: 'BBBBBBBB', created: t } },
    },
  }
}
const admin = (fn: (db: ReturnType<RulesTestContext['database']>) => Promise<unknown>) =>
  env.withSecurityRulesDisabled(async (ctx) => { await fn(ctx.database()) })

// --- tiny runner
let cases = 0, assertions = 0
const failures: string[] = []
const ok = async (p: Promise<unknown>) => { assertions++; await assertSucceeds(p) }
const no = async (p: Promise<unknown>) => { assertions++; await assertFails(p) }
async function test(name: string, fn: () => Promise<void>) {
  cases++
  await env.clearDatabase()
  await admin((db) => db.ref().set(seed()))
  try { await fn() } catch (e) {
    failures.push(name)
    console.error(`FAIL ${name}: ${(e as Error).message}\n${(e as Error).stack?.split('\n').filter((l) => l.includes('rules.test.ts')).join('\n')}`)
  }
}
const db = (c: RulesTestContext) => c.database()
const get = (c: RulesTestContext, p: string) => db(c).ref(p || undefined).get()
const set = (c: RulesTestContext, p: string, v: unknown) => db(c).ref(p).set(v)
const update = (c: RulesTestContext, v: Record<string, unknown>) => db(c).ref().update(v)
const C = (p: string) => `classes/${A}/${p}`

function createClass(c: RulesTestContext, uid: string, id: string, code: string, meta: Record<string, unknown> = {}) {
  return update(c, {
    [`classes/${id}/meta`]: { name: 'New class', teacher: 'Teach', owner: uid, code, created: SV, ...meta },
    [`codes/${code}`]: id,
    [`teachers/${uid}/classes/${id}`]: true,
  })
}
const NEW = 'classNNNNNNNNNNNNNNN'

// ================= listing and root
await test('listing codes, classes, teachers and the root is denied', async () => {
  for (const c of [s1, tA, tB]) {
    await no(get(c, 'codes'))
    await no(get(c, 'classes'))
    await no(get(c, 'teachers'))
    await no(get(c, ''))
  }
  await no(get(s1, `classes/${A}`))
})

await test('unknown top-level and class-level children are denied', async () => {
  await no(set(tA, 'other/x', true))
  await no(set(tA, C('extra'), true))
  await no(update(tA, { [C('meta/name')]: 'Renamed', [C('extra')]: 1 }))
})

// ================= codes
await test('a signed-in user reads one code; unauthenticated is denied', async () => {
  const snap = await get(s3, 'codes/AAAAAAAA')
  assert.equal(snap.val(), A)
  await ok(get(s3, 'codes/ZZZZZZZZ'))
  await no(get(nobody, 'codes/AAAAAAAA'))
})

await test('a teacher creates class, code and index in one update', async () => {
  await ok(createClass(tA, 'tA', NEW, 'CCCCCCCC'))
  const snap = await get(tA, `classes/${NEW}/meta`)
  assert.equal(snap.val().owner, 'tA')
  assert.ok(Math.abs(snap.val().created - now()) < 60_000)
  await ok(get(tA, `teachers/tA/classes/${NEW}`))
  await ok(createClass(tB, 'tB', 'classMMMMMMMMMMMMMMM', 'DDDDDDDD')) // e-mail provider, verified
})

await test('anonymous and unverified users cannot create a class', async () => {
  await no(createClass(s1, 's1', NEW, 'CCCCCCCC'))
  await no(createClass(tUnverified, 'tU', NEW, 'CCCCCCCC'))
  await no(createClass(nobody, 'x', NEW, 'CCCCCCCC'))
})

await test('a class needs its code entry, and a code needs its class', async () => {
  await no(set(tA, `classes/${NEW}/meta`, { name: 'N', teacher: 'T', owner: 'tA', code: 'CCCCCCCC', created: SV }))
  await no(set(tA, 'codes/CCCCCCCC', NEW))
  await no(update(tA, { [`classes/${NEW}/meta`]: { name: 'N', teacher: 'T', owner: 'tA', code: 'CCCCCCCC', created: SV }, 'codes/DDDDDDDD': NEW }))
})

await test('code hijack is denied', async () => {
  await no(set(tB, 'codes/CCCCCCCC', A)) // new code at someone else's class
  await no(set(tB, 'codes/AAAAAAAA', B)) // overwrite an existing code
  await no(set(tA, 'codes/AAAAAAAA', A)) // overwrite, even by the owner with the same value
  await no(createClass(tB, 'tB', NEW, 'AAAAAAAA')) // new class with a taken code
  await no(set(tA, 'codes/CCCCCCCC', A)) // a second code for one's own class
  await no(createClass(tB, 'tA', NEW, 'CCCCCCCC')) // a class in someone else's name
  await no(update(tB, { 'codes/CCCCCCCC': A, [C('meta/code')]: 'CCCCCCCC' }))
  await no(set(tA, 'codes/CCCCCCCC', `${A}/meta`)) // not a class id
})

await test('code format, class id format and server time are enforced at creation', async () => {
  await no(createClass(tA, 'tA', NEW, 'ABCDEFGI')) // I is not in the alphabet
  await no(createClass(tA, 'tA', NEW, 'ABCDEFG')) // 7 chars
  await no(createClass(tA, 'tA', NEW, 'ABCDEFGHJ')) // 9 chars
  await no(createClass(tA, 'tA', NEW, 'abcdefgh'))
  await no(createClass(tA, 'tA', 'short', 'CCCCCCCC'))
  await no(createClass(tA, 'tA', NEW, 'CCCCCCCC', { created: now() - 5000 }))
  await ok(createClass(tA, 'tA', NEW, 'CCCCCCCC'))
})

await test('class meta validation at creation', async () => {
  const bad: Record<string, unknown>[] = [
    { name: '' }, { name: '   ' }, { name: 'x'.repeat(61) }, { name: 5 },
    { teacher: '' }, { teacher: ' \t ' }, { teacher: 'x'.repeat(41) }, { teacher: true },
    { extra: 1 }, { owner: null }, { code: null },
  ]
  for (const m of bad) await no(createClass(tA, 'tA', NEW, 'CCCCCCCC', m))
  await ok(createClass(tA, 'tA', NEW, 'CCCCCCCC', { name: 'x'.repeat(60), teacher: 'y'.repeat(40) }))
})

await test('a code goes only with its class, by the owner', async () => {
  const all = { [`classes/${A}`]: null, 'codes/AAAAAAAA': null, [`teachers/tA/classes/${A}`]: null }
  await no(set(tB, 'codes/AAAAAAAA', null))
  await no(set(s1, 'codes/AAAAAAAA', null))
  await no(set(tA, 'codes/AAAAAAAA', null)) // alone: the class would stay without a code and could never be deleted
  await no(update(tA, { 'codes/AAAAAAAA': null, [`teachers/tA/classes/${A}`]: null }))
  await no(update(tB, { [`classes/${B}`]: null, 'codes/AAAAAAAA': null, [`teachers/tB/classes/${B}`]: null })) // with another class
  await ok(update(tA, all))
})

// ================= teachers index
await test('teachers index: own only, true only, owned classes only', async () => {
  await ok(get(tA, 'teachers/tA'))
  await no(get(tB, 'teachers/tA'))
  await no(get(s1, 'teachers/tA'))
  await no(set(tB, `teachers/tA/classes/${B}`, true))
  await no(set(tA, `teachers/tA/classes/${B}`, true)) // a class tA does not own
  await no(set(tB, `teachers/tB/classes/${B}`, 'yes'))
  await ok(set(tB, `teachers/tB/classes/${B}`, true))
  await no(set(tB, 'teachers/tB', 'flat'))
  await no(set(tB, 'teachers/tB/other', true))
  await ok(set(tB, `teachers/tB/classes/${B}`, null))
})

// ================= meta
await test('any signed-in user reads meta; unauthenticated is denied', async () => {
  await ok(get(s3, C('meta')))
  await ok(get(tB, C('meta')))
  await no(get(nobody, C('meta')))
})

await test('the owner renames; owner, code and created never change', async () => {
  await ok(set(tA, C('meta/name'), 'Class A2'))
  await ok(set(tA, C('meta/teacher'), 'Mrs A'))
  await no(set(tA, C('meta/name'), ''))
  await no(set(tA, C('meta/owner'), 'tB'))
  await no(set(tA, C('meta/code'), 'CCCCCCCC'))
  await no(set(tA, C('meta/created'), 1))
  await no(set(tA, C('meta/extra'), 1))
  await no(set(tB, C('meta/name'), 'Mine now'))
  await no(set(tB, C('meta/owner'), 'tB'))
  await no(set(s1, C('meta/name'), 'Hacked'))
  await no(set(tA, C('meta'), null)) // meta goes only with the whole class
})

// ================= locked, present, banned
await test('locked and present: owner writes true or deletes; members read; others do not', async () => {
  await ok(set(tA, C('locked'), true))
  await ok(set(tA, C('present'), true))
  await no(set(tA, C('locked'), false))
  await no(set(tA, C('present'), 'yes'))
  await no(set(s1, C('locked'), null))
  await no(set(s1, C('present'), true))
  await no(set(tB, C('present'), true))
  await ok(get(s1, C('locked')))
  await ok(get(s1, C('present')))
  await ok(get(tA, C('present')))
  await no(get(s3, C('present')))
  await no(get(s3, C('locked')))
  await no(get(tB, C('present')))
  await ok(set(tA, C('locked'), null))
})

await test('pro: nobody writes it from a browser; members and the owner read it', async () => {
  await no(set(tA, C('pro'), true)) // the owner of the class is not the owner of Clipdrill
  await no(set(s1, C('pro'), true))
  await no(update(tA, { [C('pro')]: true, [C('locked')]: true })) // not inside a multi-path update either
  await no(update(tB, { [`classes/${NEW}/meta`]: { name: 'New class', teacher: 'Teach', owner: 'tB', code: 'NNNNNNNN', created: SV }, 'codes/NNNNNNNN': NEW, [`teachers/tB/classes/${NEW}`]: true, [`classes/${NEW}/pro`]: true })) // nor while creating the class
  await admin((db) => db.ref(C('pro')).set(true))
  await ok(get(s1, C('pro')))
  await ok(get(tA, C('pro')))
  await no(get(s3, C('pro')))
  await no(get(tB, C('pro')))
  await no(get(nobody, C('pro')))
  await no(set(tA, C('pro'), null)) // and the teacher cannot remove it either: it is not theirs
})

await test('seen: the owner writes server time; only the owner reads it', async () => {
  await ok(set(tA, C('seen'), SV))
  await ok(get(tA, C('seen')))
  await no(set(tA, C('seen'), now() + 120_000)) // future
  await no(set(tA, C('seen'), now() - 3_600_000)) // outside the 10-minute window
  await no(set(tA, C('seen'), 'now'))
  await no(set(s1, C('seen'), SV))
  await no(set(tB, C('seen'), SV))
  await no(set(s3, C('seen'), SV))
  await no(get(s1, C('seen')))
  await no(get(tB, C('seen')))
})

await test('banned: owner only, true only, members only', async () => {
  await ok(set(tA, C('banned/s2'), true))
  await no(set(tA, C('banned/x'), true)) // not a member: the list cannot grow with made-up keys
  await no(set(tA, C('banned/' + 'x'.repeat(500)), true))
  await no(set(tA, C('banned/s1'), 1))
  await no(set(tA, C('banned'), 'flat'))
  await no(set(s1, C('banned/s1'), null))
  await no(set(s1, C('banned/s2'), true))
  await no(set(tB, C('banned/s1'), true))
  await ok(get(tA, C('banned')))
  await no(get(s1, C('banned')))
  await no(get(s1, C('banned/s1')))
})

// ================= members
const join = (c: RulesTestContext, uid: string, o: Record<string, unknown> = {}) => set(c, C(`members/${uid}`), { name: 'New kid', joined: SV, ...o })

await test('a signed-in user joins once, as itself, with a valid name', async () => {
  await no(join(nobody, 's3'))
  await no(join(s3, 's4')) // under another uid
  await no(join(s3, 's3', { name: '' }))
  await no(join(s3, 's3', { name: '  \n ' }))
  await no(join(s3, 's3', { name: 'x'.repeat(41) }))
  await no(join(s3, 's3', { name: 7 }))
  await no(join(s3, 's3', { joined: now() - 5000 }))
  await no(join(s3, 's3', { extra: true }))
  await no(join(s3, 's3', { avatar: 'dragon' })) // not a crew member
  await no(join(s3, 's3', { avatar: 3 }))
  await no(set(s3, C('members/s3'), { name: 'No time' }))
  await ok(join(s3, 's3', { name: 'x'.repeat(40), avatar: 'metro' }))
  await ok(get(s3, C('members/s3')))
  await no(join(s3, 's3')) // twice
  await no(set(s3, C('members/s3/name'), 'Renamed')) // no updates
  await no(set(s3, `classes/${NEW}/members/s3`, { name: 'Ghost', joined: SV })) // class does not exist
})

await test('joining a locked class or when banned is denied', async () => {
  await admin((d) => d.ref(C('locked')).set(true))
  await no(join(s3, 's3'))
  await admin((d) => d.ref(C('locked')).remove())
  await admin((d) => d.ref(C('banned/s3')).set(true))
  await no(join(s3, 's3'))
})

await test('member list: the owner reads it; a member reads only its own entry', async () => {
  await ok(get(tA, C('members')))
  await no(get(s1, C('members')))
  await ok(get(s1, C('members/s1')))
  await no(get(s1, C('members/s2')))
  await no(get(s3, C('members/s1')))
  await no(get(tB, C('members')))
  await no(get(tB, C('members/s1')))
})

await test('a student leaves and cleans up in one update', async () => {
  await no(set(s2, C('members/s1'), null)) // not another member
  await ok(update(s1, { [C('members/s1')]: null, [C('progress/s1')]: null, [C('presence/s1')]: null }))
  await no(set(s1, C('progress/s1'), progress()))
  await no(set(s1, C('presence/s1/c2'), true))
  await ok(join(s1, 's1')) // may rejoin: leaving is not a ban
})

await test('the owner removes and bans a student in one update; rejoin is denied', async () => {
  await admin((d) => d.ref().update({ [C('live/s1/cursor')]: { x: 1, y: 2 }, [C('watch/s1')]: { control: true }, [C('acts/s1/a1')]: { json: '{}' } }))
  await no(update(tB, { [C('members/s1')]: null, [C('banned/s1')]: true }))
  await ok(update(tA, {
    [C('members/s1')]: null, [C('banned/s1')]: true, [C('progress/s1')]: null, [C('presence/s1')]: null,
    [C('watch/s1')]: null, [C('live/s1')]: null, [C('acts/s1')]: null,
  }))
  await no(join(s1, 's1'))
  await no(set(s1, C('progress/s1'), progress()))
  await no(update(s1, { [C('members/s1')]: { name: 'Back', joined: SV }, [C('progress/s1')]: progress() }))
  await no(set(s1, C('presence/s1/c1'), true))
})

// ================= progress
await test('progress: written by that member only, with valid fields', async () => {
  await ok(set(s1, C('progress/s1'), progress()))
  await ok(update(s1, { [C('progress/s1/xp')]: 130, [C('progress/s1/lastSeen')]: SV }))
  await ok(update(s1, { [C('progress/s1/lesson')]: null, [C('progress/s1/lastSeen')]: SV }))
  await no(set(s2, C('progress/s1'), progress()))
  await no(set(tA, C('progress/s1'), progress()))
  await no(set(s3, C('progress/s3'), progress()))
  await no(set(tB, C('progress/tB'), progress()))
  await ok(set(s1, C('progress/s1'), progress({ done: 'a,'.repeat(999) + 'bc', xp: 100000, step: 50 })))
  await ok(update(s3, { [C('members/s3')]: { name: 'New', joined: SV }, [C('progress/s3')]: progress(), [C('presence/s3/c1')]: true })) // join + progress + presence in one update
  await no(update(s2, { [C('members/s2')]: null, [C('progress/s2')]: progress() })) // leaving and writing progress
})

await test('progress: types and ranges', async () => {
  const bad: Record<string, unknown>[] = [
    { xp: 1.5 }, { xp: -1 }, { xp: 100001 }, { xp: '10' },
    { step: 51 }, { step: -1 }, { step: 1.5 },
    { done: 'x'.repeat(2001) }, { done: 'transport,,views' }, { done: 'Transport' }, { done: '<script>' }, { done: 3 },
    { lesson: '' }, { lesson: 'x'.repeat(41) }, { lesson: 4 },
    { lastSeen: now() + 120_000 }, { lastSeen: now() - 3_600_000 }, { lastSeen: 'now' },
    { stepSince: now() + 120_000 }, { stepSince: 1 },
    { extra: 1 }, { done: null }, { lastSeen: null },
  ]
  for (const o of bad) await no(set(s1, C('progress/s1'), progress(o)))
})

await test('progress: an unchanged old stepSince is kept, a changed one must be recent', async () => {
  const old = (await get(tA, C('progress/s1/stepSince'))).val()
  await admin((d) => d.ref(C('progress/s1/stepSince')).set(old - 3_600_000))
  await ok(update(s1, { [C('progress/s1/xp')]: 11, [C('progress/s1/lastSeen')]: SV }))
  await no(set(s1, C('progress/s1/stepSince'), old - 7_200_000))
  await ok(set(s1, C('progress/s1/stepSince'), SV))
})

await test('progress reads: own and owner only', async () => {
  await ok(get(s1, C('progress/s1')))
  await no(get(s1, C('progress/s2')))
  await no(get(s1, C('progress')))
  await ok(get(tA, C('progress')))
  await no(get(tB, C('progress/s1')))
  await no(get(s3, C('progress/s1')))
})

await test('progress delete: that uid or the owner', async () => {
  await no(set(s2, C('progress/s1'), null))
  await no(set(tB, C('progress/s1'), null))
  await ok(set(tA, C('progress/s1'), null))
  await ok(set(s2, C('progress/s2'), null))
})

// ================= presence
await test('presence: ten slots c0..c9 per uid, nothing else', async () => {
  for (let i = 0; i < 10; i++) await ok(set(s1, C(`presence/s1/c${i}`), true))
  await no(set(s1, C('presence/s1/c10'), true)) // an 11th key
  await no(set(s1, C('presence/s1/c' + '0'.repeat(500)), true)) // a long key
  await no(set(s1, C('presence/s1/x'), true))
  await no(set(s1, C('presence/s1/C1'), true))
  await no(set(s1, C('presence/s1/-Nabcdefghijklmnopqr'), true)) // a push id, as the old client wrote
  await no(update(s1, Object.fromEntries(Array.from({ length: 20000 }, (_, i) => [C(`presence/s1/k${i}`), true]))))
  await ok(set(tA, C('presence/tA/c0'), true))
  await no(set(tA, C('presence/tA/c11'), true))
})

await test('presence: own connections of members and the owner', async () => {
  await ok(set(s1, C('presence/s1/c2'), true))
  await ok(set(tA, C('presence/tA/c3'), true))
  await no(set(s1, C('presence/s2/c1'), true))
  await no(set(s3, C('presence/s3/c1'), true))
  await no(set(tB, C('presence/tB/c1'), true))
  await no(set(s1, C('presence/s1/c3'), 'yes'))
  await no(set(s1, C('presence/s1'), 'flat'))
  await ok(set(s1, C('presence/s1/c1'), null))
  await ok(get(tA, C('presence')))
  await no(get(s1, C('presence')))
  await no(get(s1, C('presence/s1')))
  await no(get(tB, C('presence')))
  await ok(set(tA, C('presence/s1/c2'), null))
})

// ================= watch
await test('watch: the owner writes it for a member; that student reads it', async () => {
  await ok(set(tA, C('watch/s1'), { control: false }))
  await ok(set(tA, C('watch/s1/control'), true))
  await no(set(tA, C('watch/s3'), { control: false })) // not a member
  await no(set(tA, C('watch/s1'), { control: 'yes' }))
  await no(set(tA, C('watch/s1'), { control: true, extra: 1 }))
  await no(set(tA, C('watch/s1'), { other: 1 }))
  await no(set(s1, C('watch/s1'), { control: false }))
  await no(set(s1, C('watch/s1'), null))
  await no(set(tB, C('watch/s1'), { control: true }))
  await ok(get(s1, C('watch/s1')))
  await no(get(s2, C('watch/s1')))
  await no(get(s1, C('watch')))
  await no(get(tB, C('watch/s1')))
  await ok(get(tA, C('watch')))
  await ok(set(tA, C('watch/s1'), null))
})

// ================= live
const state = (o: Record<string, unknown> = {}) => ({ lesson: 'launch', step: 1, json: '{"tracks":[]}', at: SV, ...o })
/** A state frame as the client sends it: the frame and its rate stamp liveAt/{uid} in one update. */
const publishState = (c: RulesTestContext, uid: string, o: Record<string, unknown> = {}, path = `live/${uid}/state`) =>
  update(c, { [C(path)]: state(o), [C(`liveAt/${uid}`)]: SV })
/** Forget the last frame of a uid, so the 150 ms gap does not decide the next assertion. */
const fresh = (uid: string) => admin((d) => d.ref(C(`liveAt/${uid}`)).remove())
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

await test('live: a student publishes only while watched', async () => {
  await no(publishState(s1, 's1'))
  await admin((d) => d.ref(C('watch/s1')).set({ control: false }))
  await ok(publishState(s1, 's1'))
  await ok(set(s1, C('live/s1/cursor'), { x: 10, y: 20, t: 'Clip 1', d: true }))
  await no(publishState(s2, 's1')) // another uid
  await no(publishState(s2, 's2')) // s2 is not watched
  await ok(get(tA, C('live/s1')))
  await no(get(s2, C('live/s1')))
  await no(get(s1, C('live')))
  await no(get(tB, C('live/s1')))
  await admin((d) => d.ref(C('watch/s1')).remove())
  await no(set(s1, C('live/s1/cursor'), { x: 1, y: 1 }))
  await ok(set(s1, C('live/s1'), null)) // deleting one's own node is always allowed
})

await test('live: a removed student cannot publish even if a watch entry remains', async () => {
  await admin((d) => d.ref().update({ [C('watch/s1')]: { control: false }, [C('members/s1')]: null }))
  await no(publishState(s1, 's1'))
})

await test('live: the teacher publishes only while presenting; members read it, others do not', async () => {
  await no(publishState(tA, 'tA'))
  await ok(update(tA, { [C('present')]: true, [C('live/tA/state')]: state(), [C('liveAt/tA')]: SV }))
  await ok(set(tA, C('live/tA/cursor'), { x: 0, y: 0 }))
  await ok(get(s1, C('live/tA')))
  await no(get(s3, C('live/tA')))
  await no(get(tB, C('live/tA')))
  await no(get(nobody, C('live/tA')))
  await no(set(s1, C('live/tA'), null))
  await ok(set(tA, C('present'), null))
  await no(set(tA, C('live/tA/cursor'), { x: 1, y: 1 }))
  await ok(set(tA, C('live/tA'), null))
})

await test('live: owner deletes any node; a stranger cannot', async () => {
  await admin((d) => d.ref(C('live/s1/cursor')).set({ x: 1, y: 1 }))
  await no(set(s2, C('live/s1'), null))
  await no(set(tB, C('live/s1'), null))
  await ok(set(tA, C('live/s1'), null))
})

await test('live: types, sizes and unknown children', async () => {
  await admin((d) => d.ref(C('watch/s1')).set({ control: false }))
  await ok(publishState(s1, 's1', { json: 'x'.repeat(200000) }))
  await fresh('s1')
  await ok(publishState(s1, 's1', { lesson: null, step: 0, json: '{}' })) // lesson optional
  const badState: Record<string, unknown>[] = [
    { json: 'x'.repeat(200001) }, { json: '' }, { json: 5 }, { step: '1' }, { step: 51 }, { step: 0.5 },
    { lesson: '' }, { lesson: 'x'.repeat(41) }, { extra: 1 }, { json: null },
  ]
  for (const o of badState) { await fresh('s1'); await no(publishState(s1, 's1', o)) }
  const badCursor: unknown[] = [{ x: 1 }, { x: '1', y: 2 }, { x: 1, y: 2, t: '' }, { x: 1, y: 2, t: 'x'.repeat(81) }, { x: 1, y: 2, d: 'no' }, { x: 1, y: 2, z: 3 }, 'flat']
  for (const c of badCursor) await no(set(s1, C('live/s1/cursor'), c))
  await no(set(s1, C('live/s1/other'), 1))
  await no(set(s1, C('live/s1'), 'flat'))
})

await test('live: state needs at == server time and liveAt in the same update', async () => {
  await admin((d) => d.ref(C('watch/s1')).set({ control: false }))
  await no(set(s1, C('live/s1/state'), state())) // no liveAt
  await no(set(s1, C('live/s1/state'), state({ at: null })))
  await no(publishState(s1, 's1', { at: null }))
  await no(publishState(s1, 's1', { at: now() - 5000 }))
  await no(update(s1, { [C('live/s1/state')]: state(), [C('liveAt/s1')]: now() - 5000 }))
  await ok(publishState(s1, 's1'))
})

await test('live: a second state within 150 ms is refused, also after deleting live/{uid}', async () => {
  await admin((d) => d.ref(C('watch/s1')).set({ control: false }))
  await ok(publishState(s1, 's1'))
  await no(publishState(s1, 's1', { step: 2 })) // at once
  await ok(set(s1, C('live/s1'), null)) // delete and recreate does not skip the gap
  await no(publishState(s1, 's1', { step: 3 }))
  await no(set(s1, C('liveAt/s1'), null)) // the student cannot reset the stamp
  await sleep(200)
  await ok(publishState(s1, 's1', { step: 4 }))
  // The 50 x 200 KB burst of the review: one frame per 150 ms at most lands.
  await sleep(200)
  const t0 = now()
  const burst = await Promise.allSettled(Array.from({ length: 50 }, (_, i) => publishState(s1, 's1', { step: i % 50, json: 'x'.repeat(200000) })))
  const landed = burst.filter((r) => r.status === 'fulfilled').length
  assertions++
  assert.ok(landed >= 1 && landed <= 1 + Math.floor((now() - t0) / 150), `${landed} of 50 landed in ${now() - t0} ms`)
  console.log(`  burst: ${landed} of 50 frames of 200 000 characters landed in ${now() - t0} ms`)
})

await test('liveAt: own uid as member or owner, server time, deleted by the owner only', async () => {
  await ok(set(s1, C('liveAt/s1'), SV))
  await ok(set(tA, C('liveAt/tA'), SV))
  await no(set(s1, C('liveAt/s2'), SV)) // another uid
  await no(set(s3, C('liveAt/s3'), SV)) // not a member: no keys from strangers
  await no(set(tB, C('liveAt/tB'), SV))
  await no(set(s2, C('liveAt/s2'), now() - 5000))
  await no(set(s2, C('liveAt/s2'), 'now'))
  await no(set(s1, C('liveAt/s1'), null))
  await no(set(tB, C('liveAt/s1'), null))
  await ok(set(tA, C('liveAt/s1'), null))
  await no(get(s1, C('liveAt/s1'))) // nobody but the owner reads it
})

// ================= acts
const act = (json = '[{"type":"play"}]') => ({ json })
const pid = (n: number) => `act${String(n).padStart(17, '0')}` // 20 characters, like a push id

await test('acts: the owner sends only while in control', async () => {
  await no(db(tA).ref(C('acts/s1')).push(act()).then()) // no watch
  await admin((d) => d.ref(C('watch/s1')).set({ control: false }))
  await no(db(tA).ref(C('acts/s1')).push(act()).then()) // watching without control
  await admin((d) => d.ref(C('watch/s1')).set({ control: true }))
  await ok(db(tA).ref(C('acts/s1')).push(act()).then())
  await ok(set(tA, C(`acts/s1/${pid(1)}`), act()))
  await no(set(tA, C(`acts/s1/${pid(1)}`), act('[]'))) // no update
  await no(set(tA, C(`acts/s2/${pid(1)}`), act())) // not in control of s2
  await no(set(s1, C(`acts/s1/${pid(2)}`), act())) // a student never writes acts
  await no(set(s2, C(`acts/s1/${pid(2)}`), act()))
  await no(set(tB, C(`acts/s1/${pid(2)}`), act()))
  await no(set(tA, C(`acts/s1/${pid(3)}`), act('x'.repeat(4001))))
  await no(set(tA, C(`acts/s1/${pid(3)}`), act('')))
  await no(set(tA, C(`acts/s1/${pid(3)}`), { json: '{}', extra: 1 }))
  await no(set(tA, C(`acts/s1/${pid(3)}`), { json: 1 }))
  await no(set(tA, C('acts/s1/a3'), act())) // not a push id
  await no(set(tA, C('acts/s1/' + 'x'.repeat(500)), act()))
  await ok(set(tA, C(`acts/s1/${pid(3)}`), act('x'.repeat(4000))))
})

await test('acts: read and delete by that student; delete by the owner', async () => {
  await admin((d) => d.ref(C('acts')).set({ s1: { a1: act(), a2: act() }, s2: { a1: act() } }))
  await ok(get(s1, C('acts/s1')))
  await no(get(s2, C('acts/s1')))
  await no(get(s1, C('acts')))
  await no(get(tB, C('acts/s1')))
  await no(set(s2, C('acts/s1/a1'), null))
  await ok(set(s1, C('acts/s1/a1'), null))
  await ok(set(tA, C('acts/s1/a2'), null))
  await ok(set(tA, C('acts/s2'), null))
})

// ================= class deletion and strangers
await test('the owner deletes a class with its code and index in one update', async () => {
  const all = { [`classes/${A}`]: null, 'codes/AAAAAAAA': null, [`teachers/tA/classes/${A}`]: null }
  await no(update(tB, all))
  await no(update(s1, all))
  await no(set(tA, `classes/${A}`, null)) // leaves the code behind
  await no(update(tA, { [`classes/${A}`]: null, 'codes/AAAAAAAA': null })) // leaves the index entry behind
  await admin((d) => d.ref().update({ [C('banned/x')]: true, [C('liveAt/s1')]: 1 }))
  await ok(update(tA, all))
  await admin(async (d) => { assertions++; assert.equal((await d.ref(`classes/${A}`).get()).exists(), false) }) // banned and liveAt went with it
  const left = await get(tA, 'codes/AAAAAAAA')
  assert.equal(left.exists(), false)
  await ok(get(tA, `classes/${A}/meta`))
  assert.equal((await get(tA, `classes/${A}/meta`)).exists(), false)
})

await test('a second teacher cannot read or write inside another teacher\'s class (meta is readable by design)', async () => {
  for (const p of ['', 'members', 'progress', 'presence', 'live', 'liveAt', 'watch', 'acts', 'banned', 'locked', 'present', 'members/s1', 'progress/s1', 'live/tA', 'liveAt/s1', 'watch/s1', 'acts/s1']) {
    await no(get(tB, `classes/${A}${p ? '/' + p : ''}`))
  }
  await no(set(tB, C('locked'), true))
  await no(set(tB, C('banned/s1'), true))
  await no(set(tB, C('members/s1'), null))
  await no(set(tB, C('progress/s1'), null))
  await no(set(tB, C('presence/s1'), null))
  await no(set(tB, C('watch/s1'), { control: true }))
  await no(set(tB, C('acts/s1/x'), act()))
  await no(publishState(tB, 'tB'))
  await no(set(tB, C('liveAt/s1'), null))
  await no(set(tB, `classes/${A}`, null))
})

// ================= saved sets (Studio)
await test('saved sets: own account, teacher accounts only, 20 slots, bounded size', async () => {
  const one = (o: Record<string, unknown> = {}) => ({ name: 'Warm-up', json: '{"tracks":[]}', at: SV, ...o })
  await ok(set(tA, 'teachers/tA/sets/s0', one()))
  await ok(set(tA, 'teachers/tA/sets/s19', one({ json: 'x'.repeat(200000) })))
  await ok(get(tA, 'teachers/tA/sets'))
  await ok(get(tA, `teachers/tA/classes/${A}`)) // the class index is still there
  await no(get(tB, 'teachers/tA/sets/s0'))
  await no(get(s1, 'teachers/tA/sets/s0'))
  await no(set(tB, 'teachers/tA/sets/s1', one()))
  await no(set(tA, 'teachers/tA/sets/s20', one())) // no slot beyond the twenty
  await no(set(tA, 'teachers/tA/sets/mine', one()))
  await no(set(tA, 'teachers/tA/sets/s1', one({ json: 'x'.repeat(200001) })))
  await no(set(tA, 'teachers/tA/sets/s1', one({ name: '' })))
  await no(set(tA, 'teachers/tA/sets/s1', one({ name: 'n'.repeat(61) })))
  await no(set(tA, 'teachers/tA/sets/s1', one({ at: 5 }))) // the server sets the time
  await no(set(tA, 'teachers/tA/sets/s1', one({ extra: 1 })))
  await no(set(tA, 'teachers/tA/sets/s1', { name: 'No json', at: SV }))
  // An anonymous student and an unverified address have no sets.
  await no(set(s1, 'teachers/s1/sets/s0', one()))
  await no(set(tUnverified, 'teachers/tU/sets/s0', one()))
  await ok(set(tA, 'teachers/tA/sets/s0', null))
})

// ================= paid plans
await test('cancellation requests and their rate limit: no browser reads or writes them', async () => {
  await admin((db) => db.ref().update({ 'cancellations/-Nabc': { email: 'x@school.de', kind: 'ordinary' }, 'cancelThrottle/abc123/ordinary-any': 1 }))
  for (const c of [tA, s1, nobody]) {
    await no(get(c, 'cancellations'))
    await no(get(c, 'cancellations/-Nabc'))
    await no(get(c, 'cancelThrottle/abc123'))
    await no(set(c, 'cancellations/-Nxyz', { email: 'y@school.de' }))
    await no(set(c, 'cancelThrottle/abc123/ordinary-any', null))
    await no(set(c, 'cancelThrottle/def456/ordinary-any', 1))
  }
})

await test('account progress: the account writes its own, bounded; plan and customer stay closed', async () => {
  const p = (o: Record<string, unknown> = {}) => ({ done: 'transport,views', xp: 120, best: '{"views":41.5}', name: 'Ann', ...o })
  await ok(set(tA, 'users/tA/progress', p()))
  await ok(set(tA, 'users/tA/progress', p({ grades: '{"launch-0":1}' })))
  await no(set(tA, 'users/tA/progress/grades', 'x'.repeat(28001)))
  await ok(set(tA, 'users/tA/progress', p({ done: '', best: '{}', name: '' })))
  await ok(get(tA, 'users/tA/progress'))
  await no(get(tB, 'users/tA/progress'))
  await no(get(nobody, 'users/tA/progress'))
  await no(set(tB, 'users/tA/progress', p()))
  await no(set(nobody, 'users/tA/progress', p()))
  await no(set(s1, 'users/s1/progress', p())) // an anonymous class student has no account
  await no(set(tA, 'users/tA/progress', p({ plan: 'lifetime' })))
  await no(set(tA, 'users/tA/progress', { done: '', xp: 0 })) // every field, so a reader never meets half a record
  await no(set(tA, 'users/tA/progress/done', 'Not An Id'))
  await no(set(tA, 'users/tA/progress/done', 'a'.repeat(8201)))
  await no(set(tA, 'users/tA/progress/xp', 100001))
  await no(set(tA, 'users/tA/progress/xp', 1.5))
  await no(set(tA, 'users/tA/progress/best', { views: 41 }))
  await no(set(tA, 'users/tA/progress/best', '{' + ' '.repeat(14000) + '}'))
  await no(set(tA, 'users/tA/progress/name', 'x'.repeat(81)))
  // The write right ends at progress: the plan next to it is still the server's.
  await no(update(tA, { 'users/tA/progress': p(), 'users/tA/plan': { plan: 'lifetime' } }))
  await no(set(tA, 'users/tA', { progress: p(), plan: { plan: 'lifetime' } }))
  await no(set(tA, 'users/tA/customer', 'cus_x'))
  await ok(set(tA, 'users/tA/progress', null)) // the learner may delete it
})

await test('plan: the owner reads it, nobody writes it', async () => {
  await admin((db) => db.ref('users/tA').set({ plan: { plan: 'annual', sub: 'sub_1' }, customer: 'cus_1' }))
  await ok(get(tA, 'users/tA/plan'))
  await ok(get(tA, 'users/tA'))
  await no(get(tB, 'users/tA/plan'))
  await no(get(s1, 'users/tA'))
  await no(get(nobody, 'users/tA/plan'))
  await no(get(tA, 'users'))
  await no(set(tA, 'users/tA/plan', { plan: 'lifetime' }))
  await no(set(tA, 'users/tA/plan/plan', 'lifetime'))
  await no(set(tA, 'users/tA', null))
  await no(update(tA, { 'users/tA/plan': { plan: 'lifetime' }, [`teachers/tA/classes/${A}`]: true })) // not inside a multi-path update either
  await no(set(s1, 'users/s1/plan', { plan: 'lifetime' }))
  await no(set(tB, 'users/tB/customer', 'cus_x'))
})

// ================= teaching needs the teacher plan
await test('a teacher without the teacher plan: no new class, no presenting, no watching; ending and deleting still work', async () => {
  await admin((d) => d.ref('users/tA/plan').remove())
  await no(createClass(tA, 'tA', NEW, 'CCCCCCCC'))
  await no(set(tA, C('present'), true))
  await no(set(tA, C('watch/s1'), { control: false }))
  // What a teacher whose plan ended must still be able to do: stop, close, remove a student, delete the class.
  await admin((d) => d.ref().update({ [C('present')]: true, [C('watch/s1')]: { control: true } }))
  await ok(set(tA, C('present'), null))
  await ok(set(tA, C('watch/s1'), null))
  await ok(set(tA, C('locked'), true))
  await ok(update(tA, { [C('members/s1')]: null, [C('progress/s1')]: null }))
  await ok(update(tA, { [`classes/${A}`]: null, 'codes/AAAAAAAA': null, [`teachers/tA/classes/${A}`]: null }))
  // A learner's plan unlocks lessons, not teaching.
  await admin((d) => d.ref('users/tA/plan').set({ plan: 'lifetime' }))
  await no(createClass(tA, 'tA', NEW, 'CCCCCCCC'))
  // The teacher plan comes back: teaching works again.
  await admin((d) => d.ref('users/tA/plan').set({ plan: 'teacher', sub: 'sub_b' }))
  await ok(createClass(tA, 'tA', NEW, 'CCCCCCCC'))
})

// ================= done
await env.cleanup()
console.log(`${cases} cases, ${assertions} rule assertions, ${failures.length} failed${failures.length ? ': ' + failures.join('; ') : ''}`)
process.exit(failures.length ? 1 : 0)
