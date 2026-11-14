// Cleanup functions that keep the privacy promise: "A watched simulator is shown live and is not recorded.
// A class with no activity for 180 days is deleted." Region europe-west1, where the database instance lives.
import { initializeApp } from 'firebase-admin/app'
import { getDatabase } from 'firebase-admin/database'
import { logger } from 'firebase-functions'
import { onValueDeleted } from 'firebase-functions/v2/database'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { afterDisconnect, sweep, type ClassNode } from './retention.ts'

initializeApp()
const region = 'europe-west1'
const PAGE = 200 // classes per read: bounds memory and the size of one update

// Daily: delete expired classes, and clear live data that nobody may see (see sweep()).
export const dailyCleanup = onSchedule(
  { schedule: 'every day 03:00', timeZone: 'Europe/Berlin', region, timeoutSeconds: 540, memory: '512MiB', retryCount: 1 },
  async () => {
    const db = getDatabase()
    let after: string | null = null
    let classes = 0, paths = 0
    for (;;) {
      const q = db.ref('classes').orderByKey().limitToFirst(PAGE)
      const snap = await (after === null ? q : q.startAfter(after)).get()
      const page: Record<string, ClassNode> = {}
      snap.forEach((child) => { page[child.key!] = child.val(); after = child.key })
      const n = Object.keys(page).length
      const update = sweep(page, Date.now())
      paths += Object.keys(update).length
      if (Object.keys(update).length) await db.ref().update(update)
      classes += n
      if (n < PAGE) break
    }
    logger.info('dailyCleanup done', { classes, paths })
  },
)

// When a uid's last connection in a class goes (presence/{uid} deleted by onDisconnect, leave or removal),
// remove what it published at once instead of waiting for the daily run.
export const presenceGone = onValueDeleted({ ref: '/classes/{classId}/presence/{uid}', region }, async (event) => {
  const cls = getDatabase().ref(`classes/${event.params.classId}`)
  const [presence, owner] = await Promise.all([cls.child(`presence/${event.params.uid}`).get(), cls.child('meta/owner').get()])
  if (presence.exists()) return // reconnected meanwhile (page reload)
  if (!owner.exists()) return // the class itself was deleted
  await cls.update(afterDisconnect(event.params.uid, owner.val()))
})
