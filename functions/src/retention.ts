// Pure selection logic for the cleanup functions in index.ts. No Firebase imports, so it is tested with plain Node.
export const DAY = 24 * 60 * 60 * 1000
export const RETENTION_DAYS = 180

export interface ClassNode {
  meta?: { owner?: string; code?: string; created?: number }
  progress?: Record<string, { lastSeen?: number }>
  members?: Record<string, unknown>
  presence?: Record<string, unknown>
  watch?: Record<string, { control?: boolean }>
  live?: Record<string, unknown>
  acts?: Record<string, unknown>
  present?: boolean
  seen?: number
}
export type Update = Record<string, null>

/** Newest of meta/created, seen (the owner's last dashboard visit) and every progress/{uid}/lastSeen. */
export const lastActivity = (c: ClassNode) =>
  Math.max(c.meta?.created ?? 0, c.seen ?? 0, ...Object.values(c.progress ?? {}).map((p) => p?.lastSeen ?? 0))

/**
 * One multi-path update (paths from the database root) for a page of classes:
 * - a class with no activity for RETENTION_DAYS goes, with its code and the owner's index entry;
 * - a class with nobody connected (no presence) loses live, acts, watch and present: nothing live is kept;
 * - a class with someone connected keeps live/{uid} only while that uid may publish (owner presenting, member
 *   watched), acts/{uid} only while the teacher controls that student, and nothing of uids that are no longer members.
 * ponytail: a write between the read and this update can lose one live frame or one fresh progress write of a
 * student who rejoined in that second; the client rewrites both on its next change.
 */
export function sweep(classes: Record<string, ClassNode>, now: number): Update {
  const out: Update = {}
  for (const [id, c] of Object.entries(classes)) {
    const at = `classes/${id}`
    const owner = c.meta?.owner
    if (lastActivity(c) < now - RETENTION_DAYS * DAY) {
      out[at] = null
      if (c.meta?.code) out[`codes/${c.meta.code}`] = null
      if (owner) out[`teachers/${owner}/classes/${id}`] = null
      continue
    }
    if (!c.presence) {
      for (const k of ['live', 'acts', 'watch', 'present'] as const) if (c[k] != null) out[`${at}/${k}`] = null
      continue
    }
    const member = (uid: string) => c.members?.[uid] != null
    for (const uid of Object.keys(c.live ?? {})) {
      const mayPublish = uid === owner ? c.present === true : member(uid) && c.watch?.[uid] != null
      if (!mayPublish) out[`${at}/live/${uid}`] = null
    }
    for (const uid of Object.keys(c.acts ?? {})) if (c.watch?.[uid]?.control !== true) out[`${at}/acts/${uid}`] = null
    for (const k of ['progress', 'presence', 'watch'] as const) {
      for (const uid of Object.keys(c[k] ?? {})) if (uid !== owner && !member(uid)) out[`${at}/${k}/${uid}`] = null
    }
  }
  return out
}

/**
 * Update (paths relative to classes/{classId}) once a uid has no connection left in a class: its live node goes;
 * for the owner also presenting, watching and every queued action; for a student its queued actions.
 */
export const afterDisconnect = (uid: string, owner: string | null): Update =>
  uid === owner
    ? { [`live/${uid}`]: null, present: null, watch: null, acts: null }
    : { [`live/${uid}`]: null, [`acts/${uid}`]: null }
