// Pure selection logic for the cleanup function in index.ts. No Firebase imports, so it is tested with plain Node.
export const DAY = 24 * 60 * 60 * 1000
export const RETENTION_DAYS = 180

/**
 * What dailyCleanup reads of one class. members, presence, live, acts and liveAt are key sets (values unused);
 * progress holds every key and the newest lastSeen; meta, seen, present and watch are read whole.
 */
export interface ClassNode {
  meta?: { owner?: string; code?: string; created?: number }
  progress?: Record<string, { lastSeen?: number }>
  members?: Record<string, unknown>
  presence?: Record<string, unknown>
  watch?: Record<string, { control?: boolean }>
  live?: Record<string, unknown>
  liveAt?: Record<string, unknown>
  acts?: Record<string, unknown>
  present?: boolean
  seen?: number
}
export type Update = Record<string, null>

/** Newest of meta/created, seen (the owner's last dashboard visit) and every progress/{uid}/lastSeen. */
export const lastActivity = (c: ClassNode) =>
  Math.max(c.meta?.created ?? 0, c.seen ?? 0, ...Object.values(c.progress ?? {}).map((p) => p?.lastSeen ?? 0))
export const expired = (c: ClassNode, now: number) => lastActivity(c) < now - RETENTION_DAYS * DAY

/**
 * One multi-path update (paths from the database root) for a set of classes:
 * - a class with no activity for RETENTION_DAYS goes (banned, liveAt and everything else in it go with the node),
 *   with the owner's index entry, and with codes/{code} only while that code still points at this class
 *   (`codes`: the current value of codes/{code} for each expired class);
 * - a class with nobody connected (no presence) loses live, liveAt, acts, watch and present: nothing live is kept;
 * - a class with someone connected keeps live/{uid} only while that uid may publish (owner presenting, member
 *   watched), acts/{uid} only while the teacher controls that student, and nothing of uids that are no longer members.
 * ponytail: a write between the read and this update can lose one live frame or one fresh progress write of a
 * student who rejoined in that second; the client rewrites both on its next change.
 */
export function sweep(classes: Record<string, ClassNode>, now: number, codes: Record<string, string | null> = {}): Update {
  const out: Update = {}
  for (const [id, c] of Object.entries(classes)) {
    const at = `classes/${id}`
    const owner = c.meta?.owner
    if (expired(c, now)) {
      out[at] = null
      if (c.meta?.code && codes[c.meta.code] === id) out[`codes/${c.meta.code}`] = null
      if (owner) out[`teachers/${owner}/classes/${id}`] = null
      continue
    }
    if (!c.presence) {
      for (const k of ['live', 'liveAt', 'acts', 'watch', 'present'] as const) if (c[k] != null) out[`${at}/${k}`] = null
      continue
    }
    const member = (uid: string) => c.members?.[uid] != null
    for (const uid of Object.keys(c.live ?? {})) {
      const mayPublish = uid === owner ? c.present === true : member(uid) && c.watch?.[uid] != null
      if (!mayPublish) out[`${at}/live/${uid}`] = null
    }
    for (const uid of Object.keys(c.acts ?? {})) if (c.watch?.[uid]?.control !== true) out[`${at}/acts/${uid}`] = null
    for (const k of ['progress', 'presence', 'watch', 'liveAt'] as const) {
      for (const uid of Object.keys(c[k] ?? {})) if (uid !== owner && !member(uid)) out[`${at}/${k}/${uid}`] = null
    }
  }
  return out
}

export interface CleanupIo {
  readClass(id: string): Promise<ClassNode>
  /** Current value of codes/{code}. */
  readCode(code: string): Promise<string | null>
  write(update: Update): Promise<void>
  warn(message: string, data: Record<string, unknown>): void
}
export interface CleanupResult { classes: number; paths: number; failed: number; members: Set<string> }

/**
 * Run sweep() over every class id, `batch` classes at a time. Each class is read, swept and written on its own: one
 * class that cannot be read or written (too large, a timeout) is logged and skipped, and the run goes on.
 * Returns the member uids of every class that stays, for the Auth cleanup; it is complete only when failed == 0.
 */
export async function cleanClasses(ids: string[], io: CleanupIo, now: number, batch = 20): Promise<CleanupResult> {
  const r: CleanupResult = { classes: 0, paths: 0, failed: 0, members: new Set() }
  const one = async (id: string) => {
    try {
      const c = await io.readClass(id)
      const code = c.meta?.code
      const codes = expired(c, now) && code ? { [code]: await io.readCode(code) } : {}
      const update = sweep({ [id]: c }, now, codes)
      if (Object.keys(update).length) await io.write(update)
      r.paths += Object.keys(update).length
      if (!(`classes/${id}` in update)) for (const uid of Object.keys(c.members ?? {})) r.members.add(uid)
      r.classes++
    } catch (e) {
      r.failed++
      io.warn('dailyCleanup: class skipped', { id, error: String((e as Error)?.message ?? e) })
    }
  }
  for (let i = 0; i < ids.length; i += batch) await Promise.all(ids.slice(i, i + batch).map(one))
  return r
}

/** An Auth user as staleAnonymous needs it. Times in ms; lastActive is the newest of last sign-in and token refresh. */
export interface AuthUser { uid: string; anonymous: boolean; created: number; lastActive: number }

/**
 * Anonymous users (students) to delete: those that are no member of any class and were created more than a day ago,
 * and those not active for RETENTION_DAYS. Teachers (any sign-in provider) are never selected.
 * `membersKnown` is false when the class scan skipped a class: then membership is unknown and only inactivity counts.
 * ponytail: a user created over a day ago who joins a class while the job runs can be selected; that is a student
 * who signed in yesterday without joining (wrong code) and joins at 03:00. They join again.
 */
export function staleAnonymous(users: AuthUser[], members: Set<string>, membersKnown: boolean, now: number): string[] {
  return users.filter((u) => u.anonymous && (
    u.lastActive < now - RETENTION_DAYS * DAY ||
    (membersKnown && !members.has(u.uid) && u.created < now - DAY)
  )).map((u) => u.uid)
}
