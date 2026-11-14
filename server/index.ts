// Classroom backend for Clipdrill. Zero dependencies: node:http + node:sqlite, SSE downstream, POST upstream.
// Run: node server/index.ts   (env: PORT, DB_PATH, TRUST_PROXY=1, RETENTION_DAYS)
import http from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, randomInt } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const DIST = path.resolve(import.meta.dirname, '..', 'dist')
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon',
}
const SMALL = 16 * 1024
const BIG = 256 * 1024
const MAX_BUFFER = 1024 * 1024 // per SSE connection; a reader this far behind is dropped
const MAX_STREAMS = 3 // per member
const MAX_STUDENTS = 60
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
// No migrations: there is no production data yet. A database file from an older schema must be deleted.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS classes (code TEXT PRIMARY KEY, name TEXT NOT NULL, teacher TEXT NOT NULL,
  key_hash TEXT NOT NULL, created INTEGER NOT NULL, last_seen INTEGER NOT NULL, locked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS students (id TEXT PRIMARY KEY, code TEXT NOT NULL REFERENCES classes ON DELETE CASCADE,
  name TEXT NOT NULL, key_hash TEXT NOT NULL, done TEXT NOT NULL, xp INTEGER NOT NULL, lesson TEXT,
  step INTEGER NOT NULL, step_since INTEGER NOT NULL, last_seen INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS students_key ON students(code, key_hash);`

type Member = { id: string; role: 'teacher' | 'student'; name: string }
type Cls = { code: string; name: string; teacher: string; locked: number }
type Conn = { id: string; res: ServerResponse }
// Everything live lives here, never in the DB. A room exists only while it holds at least one SSE connection.
// watching: watcher id -> target (one target per member). live: latest serialized snapshot per member.
type Room = {
  conns: Set<Conn>; live: Map<string, string>; watching: Map<string, { id: string; control: boolean }>
  presenting: boolean; rosterTimer?: NodeJS.Timeout
}
type StudentRow = { id: string; name: string; done: string; xp: number; lesson: string | null; step: number; step_since: number; last_seen: number }

export let db: DatabaseSync // exported so the test can check cascades
let trustProxy = false
// ponytail: all live state is per process; a second instance would split classes. Upgrade: sticky routing by class code or a pub/sub (Redis) relay.
const rooms = new Map<string, Room>()
// ponytail: rate limits are fixed windows in memory, per process, reset on restart (a burst can straddle a window edge). Upgrade: limits in the proxy or a shared store.
const hits = new Map<string, { reset: number; n: number }>()

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
function fail(status: number, message: string): never { throw new HttpError(status, message) }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
function text(v: unknown, field: string, max: number): string {
  const s = typeof v === 'string' ? v.trim() : ''
  if (s.length < 1 || s.length > max) fail(400, `${field} must be a string of 1..${max} characters`)
  return s
}
function int(v: unknown, field: string, min: number, max: number): number {
  if (!Number.isSafeInteger(v) || (v as number) < min || (v as number) > max) fail(400, `${field} must be an integer in ${min}..${max}`)
  return v as number
}
function lessonId(v: unknown): string | null {
  if (v === null) return null
  if (typeof v !== 'string' || v.length > 40) fail(400, 'lesson must be a string of up to 40 characters or null')
  return v
}
function bool(v: unknown, field: string): boolean {
  if (typeof v !== 'boolean') fail(400, `${field} must be a boolean`)
  return v
}

function readJson(req: IncomingMessage, cap: number): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length']) > cap) return reject(new HttpError(413, 'body too large'))
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size <= cap) return void chunks.push(c)
      req.removeAllListeners('data').resume() // drain the rest so the 413 can be read
      reject(new HttpError(413, 'body too large'))
    })
    req.on('end', () => {
      let v: unknown
      try { v = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return reject(new HttpError(400, 'invalid JSON')) }
      if (isObj(v)) resolve(v); else reject(new HttpError(400, 'body must be a JSON object'))
    })
    req.on('error', reject)
  })
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const newKey = () => randomBytes(32).toString('hex')

// Fixed-window counter. Returns the count in the current window after adding `add`.
function bump(key: string, ms: number, add = 1): number {
  const now = Date.now()
  let w = hits.get(key)
  if (!w || w.reset <= now) hits.set(key, (w = { reset: now + ms, n: 0 }))
  return (w.n += add)
}
// Rate limits key on the TCP peer address. Behind a reverse proxy every request comes from the proxy, so run with
// TRUST_PROXY=1: then the LAST X-Forwarded-For entry is used, the one the nearest proxy appended. Earlier entries
// are whatever the client sent and must never be trusted.
function addr(req: IncomingMessage): string {
  const xff = trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() : ''
  return xff || req.socket.remoteAddress || '?'
}
const tooManyFailures = (ip: string) => bump(`fail:${ip}`, 10 * MIN, 0) >= 30
const failed = (ip: string) => bump(`fail:${ip}`, 10 * MIN)

// One answer for "unknown class" and "wrong key", so authenticated routes are not a join-code oracle.
function auth(req: IncomingMessage, code: string): { cls: Cls; me: Member } {
  const ip = addr(req)
  if (tooManyFailures(ip)) fail(429, 'too many failed attempts, try again later')
  const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization ?? '')
  const h = m ? sha(m[1]) : ''
  const cls = db.prepare('SELECT code, name, teacher, locked FROM classes WHERE code = ? AND key_hash = ?').get(code, h) as Cls | undefined
  if (cls) return { cls, me: { id: 'teacher', role: 'teacher', name: cls.teacher } }
  const s = db.prepare(`SELECT s.id, s.name AS member, c.code, c.name, c.teacher, c.locked
    FROM students s JOIN classes c ON c.code = s.code WHERE s.code = ? AND s.key_hash = ?`).get(code, h) as (Cls & { id: string; member: string }) | undefined
  if (s) return { cls: s, me: { id: s.id, role: 'student', name: s.member } }
  failed(ip)
  return fail(401, 'unauthorized')
}

function room(code: string): Room {
  let r = rooms.get(code)
  if (!r) rooms.set(code, (r = { conns: new Set(), live: new Map(), watching: new Map(), presenting: false }))
  return r
}
function send(c: Conn, event: string, data: string) {
  const res = c.res
  if (res.writableEnded || res.destroyed) return
  if (res.writableLength > MAX_BUFFER) return void res.destroy() // reader too slow: drop it, the client reconnects
  if (event === 'live' && res.writableNeedDrain) return // a newer frame supersedes this one anyway
  // JSON.stringify leaves U+2028/U+2029 raw, and line-based SSE parsers split on them.
  res.write(`event: ${event}\ndata: ${data.replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')}\n\n`)
}
// data: an object, or an already serialized JSON string (cached live snapshots)
function emit(r: Room, to: string | ((id: string) => boolean), event: string, data: unknown) {
  const s = typeof data === 'string' ? data : JSON.stringify(data)
  for (const c of r.conns) if (typeof to === 'string' ? c.id === to : to(c.id)) send(c, event, s)
}
const online = (r: Room, id: string) => [...r.conns].some((c) => c.id === id)
function closeRoom(code: string) {
  const r = rooms.get(code)
  if (!r) return
  clearTimeout(r.rosterTimer)
  rooms.delete(code) // first, so close handlers see the room is gone
  for (const c of r.conns) { send(c, 'removed', '{}'); c.res.end() }
}

function roster(code: string) {
  const r = rooms.get(code)
  const rows = db.prepare('SELECT id, name, done, xp, lesson, step, step_since, last_seen FROM students WHERE code = ? ORDER BY rowid').all(code) as StudentRow[]
  const cls = db.prepare('SELECT locked FROM classes WHERE code = ?').get(code) as { locked: number } | undefined
  return {
    locked: !!cls?.locked,
    students: rows.map((s) => ({
      id: s.id, name: s.name, online: !!r && online(r, s.id), done: JSON.parse(s.done) as string[], xp: s.xp,
      lesson: s.lesson, step: s.step, stepSince: s.step_since, lastSeen: s.last_seen,
    })),
  }
}
// Coalesce: at most one roster push per class per 250 ms (trailing edge).
function rosterChanged(code: string) {
  const r = rooms.get(code)
  if (!r || r.rosterTimer || !online(r, 'teacher')) return
  r.rosterTimer = setTimeout(() => {
    r.rosterTimer = undefined
    if (rooms.get(code) === r) emit(r, 'teacher', 'roster', roster(code))
  }, 250)
}

function teacherWatch(r: Room, id: string | null, control: boolean) {
  const old = r.watching.get('teacher')
  if (old && old.id !== id) emit(r, old.id, 'watch', { on: false, control: false })
  if (id === null) return void r.watching.delete('teacher')
  r.watching.set('teacher', { id, control })
  emit(r, id, 'watch', { on: true, control })
}
function present(r: Room, on: boolean) {
  r.presenting = on
  if (!on) r.live.delete('teacher') // a student must never get a stale teacher snapshot
  emit(r, (id) => id !== 'teacher', 'present', { on })
}

function events(res: ServerResponse, code: string, me: Member) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' })
  res.flushHeaders()
  const r = room(code)
  const mine = [...r.conns].filter((c) => c.id === me.id)
  if (mine.length >= MAX_STREAMS) mine[0].res.end() // Set keeps insertion order: [0] is the oldest
  const conn: Conn = { id: me.id, res }
  r.conns.add(conn)
  if (me.role === 'teacher') {
    db.prepare('UPDATE classes SET last_seen = ? WHERE code = ?').run(Date.now(), code)
    send(conn, 'roster', JSON.stringify(roster(code)))
  } else {
    const w = r.watching.get('teacher')
    send(conn, 'present', JSON.stringify({ on: r.presenting }))
    send(conn, 'watch', JSON.stringify(w?.id === me.id ? { on: true, control: w.control } : { on: false, control: false }))
  }
  rosterChanged(code)
  res.on('close', () => {
    r.conns.delete(conn)
    if (rooms.get(code) !== r || online(r, me.id)) return // class deleted, or another tab is still open
    r.live.delete(me.id)
    if (me.role === 'teacher') { teacherWatch(r, null, false); if (r.presenting) present(r, false) }
    else db.prepare('UPDATE students SET last_seen = ? WHERE id = ?').run(Date.now(), me.id)
    if (r.conns.size) rosterChanged(code); else closeRoom(code)
  })
}

// Deletes classes with no activity for RETENTION_DAYS. Activity: newest of created, teacher connect, student last_seen.
export function sweep(now = Date.now()): number {
  const cutoff = now - (Number(process.env.RETENTION_DAYS) || 180) * DAY
  const gone = db.prepare(`DELETE FROM classes WHERE max(created, last_seen,
    coalesce((SELECT max(last_seen) FROM students WHERE students.code = classes.code), 0)) < ? RETURNING code`).all(cutoff) as { code: string }[]
  for (const { code } of gone) closeRoom(code)
  return gone.length
}

async function serveStatic(req: IncomingMessage, res: ServerResponse, pathname: string) {
  if (req.method !== 'GET' && req.method !== 'HEAD') fail(404, 'not found')
  let rel: string
  try { rel = decodeURIComponent(pathname) } catch { fail(400, 'bad path') }
  let file = path.resolve(DIST, '.' + rel)
  if (rel.includes('\0') || (file !== DIST && !file.startsWith(DIST + path.sep))) fail(404, 'not found')
  if (fs.statSync(file, { throwIfNoEntry: false })?.isDirectory()) file = path.join(file, 'index.html')
  if (!fs.existsSync(file)) {
    if (path.extname(rel)) fail(404, 'not found')
    file = path.join(DIST, 'index.html') // SPA fallback
  }
  let body: Buffer
  // ponytail: whole file in memory, no ETag or cache headers. Upgrade: stream + immutable caching for hashed assets, or a CDN.
  try { body = await fs.promises.readFile(file) } catch { fail(404, 'not found') }
  const ext = path.extname(file)
  if (ext === '.html') res.setHeader('Content-Security-Policy', "frame-ancestors 'none'")
  res.writeHead(200, { 'Content-Type': TYPES[ext] ?? 'application/octet-stream' }).end(body)
}

const json = (res: ServerResponse, status: number, body: unknown) =>
  void res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
const noContent = (res: ServerResponse) => void res.writeHead(204).end()

async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const parts = url.pathname.split('/').filter(Boolean)
  if (parts[0] !== 'api') return serveStatic(req, res, url.pathname)
  const m = req.method
  if (m === 'GET' && parts.length === 2 && parts[1] === 'health') return json(res, 200, { ok: true })
  if (parts[1] !== 'classes' || parts.length > 5) fail(404, 'not found')

  if (parts.length === 2) {
    if (m !== 'POST') fail(404, 'not found')
    if (bump(`create:${addr(req)}`, HOUR) > 10) fail(429, 'too many requests, try again later')
    const b = await readJson(req, SMALL)
    const name = text(b.name, 'name', 60)
    const teacher = text(b.teacher, 'teacher', 40)
    const key = newKey()
    for (let i = 0; i < 20; i++) {
      const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
      const now = Date.now()
      const ins = db.prepare('INSERT OR IGNORE INTO classes (code, name, teacher, key_hash, created, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
      if (ins.run(code, name, teacher, sha(key), now, now).changes) {
        return json(res, 201, { code, key, id: 'teacher', role: 'teacher', className: name, teacher })
      }
    }
    fail(500, 'could not allocate a class code')
  }

  const code = parts[2].toUpperCase()
  const action = parts.slice(3).join('/')

  if (m === 'POST' && action === 'join') {
    const ip = addr(req)
    if (bump(`join:${ip}`, HOUR) > 120 || tooManyFailures(ip)) fail(429, 'too many requests, try again later')
    const cls = db.prepare('SELECT name, teacher, locked FROM classes WHERE code = ?').get(code) as Cls | undefined
    if (!cls) { failed(ip); fail(404, 'class not found') }
    if (cls.locked) fail(423, 'class is locked')
    const name = text((await readJson(req, SMALL)).name, 'name', 40)
    const { n } = db.prepare('SELECT count(*) AS n FROM students WHERE code = ?').get(code) as { n: number }
    if (n >= MAX_STUDENTS) fail(409, 'class is full')
    const id = randomBytes(8).toString('hex')
    const key = newKey()
    const now = Date.now()
    db.prepare(`INSERT INTO students (id, code, name, key_hash, done, xp, lesson, step, step_since, last_seen)
      VALUES (?, ?, ?, ?, '[]', 0, NULL, 0, ?, ?)`).run(id, code, name, sha(key), now, now)
    rosterChanged(code)
    return json(res, 201, { code, key, id, role: 'student', className: cls.name, teacher: cls.teacher })
  }

  const { cls, me } = auth(req, code)
  const need = (role: Member['role']) => { if (me.role !== role) fail(403, `${role} only`) }
  // 30 requests per second per member per route, for the chatty routes
  const throttle = () => { if (bump(`rate:${code}:${me.id}:${action}`, 1000) > 30) fail(429, 'too many requests, slow down') }

  switch (`${m} ${action}`) {
    case 'GET ':
      return json(res, 200, { code, className: cls.name, teacher: cls.teacher, role: me.role, id: me.id, name: me.name, locked: !!cls.locked })

    case 'GET events':
      return events(res, code, me)

    case 'POST progress': {
      need('student')
      throttle()
      const b = await readJson(req, SMALL)
      const done = b.done
      if (!Array.isArray(done) || done.length > 100 || !done.every((d) => typeof d === 'string' && d.length <= 40)) {
        fail(400, 'done must be an array of up to 100 lesson ids')
      }
      const xp = int(b.xp, 'xp', 0, 100_000)
      const step = int(b.step, 'step', 0, 50)
      const lesson = lessonId(b.lesson)
      const now = Date.now()
      // SET expressions read the old row, so the CASE compares against the previous lesson/step.
      db.prepare(`UPDATE students SET done = ?, xp = ?,
        step_since = CASE WHEN lesson IS ? AND step = ? THEN step_since ELSE ? END,
        lesson = ?, step = ?, last_seen = ? WHERE id = ?`).run(JSON.stringify(done), xp, lesson, step, now, lesson, step, now, me.id)
      rosterChanged(code)
      return noContent(res)
    }

    case 'POST live': {
      throttle()
      const b = await readJson(req, BIG)
      const step = int(b.step, 'step', 0, 50)
      const lesson = lessonId(b.lesson)
      if (!isObj(b.state)) fail(400, 'state must be an object')
      const c = b.cursor
      let cursor: { x: number; y: number; t?: string; d?: boolean } | null = null
      if (c !== null) {
        if (!isObj(c) || !Number.isFinite(c.x) || !Number.isFinite(c.y)
          || (c.t !== undefined && (typeof c.t !== 'string' || c.t.length > 80))
          || (c.d !== undefined && typeof c.d !== 'boolean')) {
          fail(400, 'cursor must be null or {x: number, y: number, t?: string (<= 80), d?: boolean}')
        }
        cursor = { x: c.x as number, y: c.y as number, t: c.t as string | undefined, d: c.d as boolean | undefined }
      }
      // Keep and forward only what someone can see: the sender is connected, and a student is watched or the teacher presents.
      const r = rooms.get(code)
      if (!r || !online(r, me.id)) return noContent(res)
      if (!(me.role === 'teacher' ? r.presenting : [...r.watching.values()].some((t) => t.id === me.id))) return noContent(res)
      const data = JSON.stringify({ from: me.id, lesson, step, state: b.state, cursor })
      r.live.set(me.id, data)
      for (const [w, t] of r.watching) if (t.id === me.id) emit(r, w, 'live', data)
      return noContent(res)
    }

    case 'POST watch': {
      const b = await readJson(req, SMALL)
      const id = b.id === null ? null : typeof b.id === 'string' ? b.id : fail(400, 'id must be a string or null')
      const control = b.control === undefined ? false : bool(b.control, 'control')
      if (me.role === 'student' && id !== null && id !== 'teacher') fail(403, 'students may only watch the teacher')
      if (me.role === 'teacher' && id !== null && !db.prepare('SELECT 1 FROM students WHERE id = ? AND code = ?').get(id, code)) {
        fail(404, 'student not found')
      }
      const r = rooms.get(code)
      if (id !== null && (!r || !online(r, me.id))) fail(409, 'open the event stream first')
      if (!r) return noContent(res)
      if (me.role === 'teacher') teacherWatch(r, id, control)
      else if (id === null) r.watching.delete(me.id)
      else r.watching.set(me.id, { id, control: false })
      const snap = id !== null ? r.live.get(id) : undefined
      if (snap) emit(r, me.id, 'live', snap)
      return noContent(res)
    }

    case 'POST present': {
      need('teacher')
      const on = bool((await readJson(req, SMALL)).on, 'on')
      const r = rooms.get(code)
      if (r && online(r, 'teacher')) present(r, on)
      else if (on) fail(409, 'open the event stream first')
      return noContent(res)
    }

    case 'POST lock': {
      need('teacher')
      const on = bool((await readJson(req, SMALL)).on, 'on')
      db.prepare('UPDATE classes SET locked = ? WHERE code = ?').run(on ? 1 : 0, code)
      rosterChanged(code)
      return noContent(res)
    }

    case 'POST act': {
      need('teacher')
      throttle()
      const b = await readJson(req, SMALL)
      const id = typeof b.id === 'string' ? b.id : fail(400, 'id must be a string')
      const actions = b.actions
      if (!Array.isArray(actions) || actions.length < 1 || actions.length > 50) fail(400, 'actions must be an array of 1..50 objects')
      if (!actions.every((a) => isObj(a) && typeof a.type === 'string' && a.type !== 'load')) {
        fail(400, 'every action needs a string type other than "load"')
      }
      const r = rooms.get(code)
      const w = r?.watching.get('teacher')
      if (!r || w?.id !== id || !w.control) fail(409, 'take control of this student first')
      emit(r, id, 'act', { actions })
      return noContent(res)
    }

    case 'DELETE ': {
      need('teacher')
      db.prepare('DELETE FROM classes WHERE code = ?').run(code) // students go by ON DELETE CASCADE
      closeRoom(code)
      return noContent(res)
    }
  }

  if (m === 'DELETE' && parts[3] === 'students' && parts.length === 5) {
    // Teacher removes any student; a student removes only itself, via the literal id "me".
    const id = me.role === 'teacher' ? parts[4] : parts[4] === 'me' ? me.id : fail(403, 'students may only remove themselves')
    if (!db.prepare('DELETE FROM students WHERE id = ? AND code = ?').run(id, code).changes) fail(404, 'student not found')
    const r = rooms.get(code)
    if (r) {
      r.live.delete(id)
      r.watching.delete(id)
      if (r.watching.get('teacher')?.id === id) r.watching.delete('teacher')
      for (const c of r.conns) if (c.id === id) { send(c, 'removed', '{}'); c.res.end() }
    }
    rosterChanged(code)
    return noContent(res)
  }
  fail(404, 'not found')
}

export async function start(opts: { port?: number; dbPath?: string; trustProxy?: boolean } = {}): Promise<{ port: number; close(): Promise<void> }> {
  const dbPath = opts.dbPath ?? process.env.DB_PATH ?? path.join(import.meta.dirname, 'data', 'clipdrill.db')
  trustProxy = opts.trustProxy ?? process.env.TRUST_PROXY === '1'
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  db = new DatabaseSync(dbPath)
  db.exec('PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON')
  if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  db.exec(SCHEMA)
  sweep()

  const server = http.createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    handle(req, res).catch((err: unknown) => {
      const status = err instanceof HttpError ? err.status : 500
      if (status === 500) console.error(err)
      if (res.headersSent) return void res.destroy()
      if (status === 413) res.setHeader('Connection', 'close')
      json(res, status, { error: status === 500 ? 'internal error' : (err as Error).message })
    })
  })
  const ping = setInterval(() => {
    for (const r of rooms.values()) for (const c of r.conns) if (!c.res.writableEnded && !c.res.destroyed) c.res.write(': ping\n\n')
    const now = Date.now()
    for (const [k, w] of hits) if (w.reset <= now) hits.delete(k)
  }, 20_000)
  const daily = setInterval(sweep, DAY)

  await new Promise<void>((ok) => server.listen(opts.port ?? Number(process.env.PORT ?? 8787), ok))
  return {
    port: (server.address() as AddressInfo).port,
    async close() {
      clearInterval(ping)
      clearInterval(daily)
      for (const r of rooms.values()) { clearTimeout(r.rosterTimer); for (const c of r.conns) c.res.end() }
      rooms.clear()
      hits.clear()
      const closed = new Promise((ok) => server.close(ok))
      server.closeAllConnections()
      await closed
      db.close()
    },
  }
}

if (import.meta.main) {
  const { port } = await start()
  console.log(`clipdrill server listening on http://localhost:${port}`)
}
