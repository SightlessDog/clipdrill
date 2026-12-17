// Cleanup that keeps the privacy promise: "A watched simulator is shown live and is not recorded. A class with no
// activity for 180 days is deleted." Region europe-west1, where the database instance lives.
//
// There is no trigger on disconnect: the client registers onDisconnect removals for live, present and watch, which
// the database server runs even when the browser crashes, and this daily run removes what is left within 24 hours.
import { initializeApp } from 'firebase-admin/app'
import { getAuth, type UserRecord } from 'firebase-admin/auth'
import { getDatabase } from 'firebase-admin/database'
import { logger } from 'firebase-functions'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { cleanClasses, staleAnonymous, type AuthUser, type ClassNode } from './retention.ts'

const app = initializeApp()
const region = 'europe-west1'

/**
 * Keys of a node without its values (REST `shallow=true`; the Admin SDK has no shallow read). undefined when the
 * node does not exist. Uses the same credential as the Admin SDK, or the emulator's admin token.
 */
async function keys(path: string): Promise<Record<string, unknown> | undefined> {
  const base = new URL(app.options.databaseURL ?? `https://${process.env.GCLOUD_PROJECT}-default-rtdb.firebaseio.com`)
  const emulator = process.env.FIREBASE_DATABASE_EMULATOR_HOST
  const url = new URL(`${emulator ? `http://${emulator}` : base.origin}/${path}.json`)
  url.searchParams.set('ns', base.searchParams.get('ns') ?? base.hostname.split('.')[0])
  url.searchParams.set('shallow', 'true')
  const token = emulator ? 'owner' : (await app.options.credential!.getAccessToken()).access_token
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(`shallow read of ${path}: HTTP ${res.status}`)
  return (await res.json()) ?? undefined
}

/** Only what sweep() needs: key sets for the lists that grow with members, values for the small nodes. */
async function readClass(id: string): Promise<ClassNode> {
  const db = getDatabase()
  const at = `classes/${id}`
  const val = async (p: string) => (await db.ref(`${at}/${p}`).get()).val() ?? undefined
  const [meta, seen, present, watch, members, progressKeys, presence, live, liveAt, acts, newest] = await Promise.all([
    val('meta'), val('seen'), val('present'), val('watch'),
    keys(`${at}/members`), keys(`${at}/progress`), keys(`${at}/presence`), keys(`${at}/live`), keys(`${at}/liveAt`), keys(`${at}/acts`),
    db.ref(`${at}/progress`).orderByChild('lastSeen').limitToLast(1).get(), // indexed in database.rules.json
  ])
  let progress: ClassNode['progress']
  if (progressKeys) {
    progress = Object.fromEntries(Object.keys(progressKeys).map((k) => [k, {}]))
    newest.forEach((p) => { progress![p.key!] = { lastSeen: Number(p.child('lastSeen').val()) || 0 } })
  }
  return { meta, seen, present, watch, members, progress, presence, live, liveAt, acts }
}

const time = (s: string | null | undefined) => (s ? Date.parse(s) || 0 : 0)
const toUser = (u: UserRecord): AuthUser => ({
  uid: u.uid,
  anonymous: u.providerData.length === 0,
  created: time(u.metadata.creationTime),
  // An anonymous user signs in once and then only refreshes its token: the refresh is its real activity.
  lastActive: Math.max(time(u.metadata.lastSignInTime), time(u.metadata.lastRefreshTime)),
})

export async function cleanup(now = Date.now()) {
  const db = getDatabase()
  const ids = Object.keys((await keys('classes')) ?? {}).sort() // ponytail: one request for all class ids; page by key past ~1M classes
  const r = await cleanClasses(ids, {
    readClass,
    readCode: async (code) => (await db.ref(`codes/${code}`).get()).val(),
    write: (u) => db.ref().update(u),
    warn: (message, data) => logger.warn(message, data),
  }, now)

  // Auth: anonymous users (students) that belong to no class, or were not active for 180 days.
  const auth = getAuth()
  const stale: string[] = []
  let pageToken: string | undefined
  do {
    const page = await auth.listUsers(1000, pageToken)
    stale.push(...staleAnonymous(page.users.map(toUser), r.members, r.failed === 0, now))
    pageToken = page.pageToken
  } while (pageToken)
  let deleted = 0, notDeleted = 0
  for (let i = 0; i < stale.length; i += 1000) {
    if (i) await new Promise((ok) => setTimeout(ok, 1100)) // deleteUsers is limited to 1 call per second
    const res = await auth.deleteUsers(stale.slice(i, i + 1000))
    deleted += res.successCount
    notDeleted += res.failureCount
  }
  logger.info('dailyCleanup done', { classes: r.classes, paths: r.paths, skipped: r.failed, usersDeleted: deleted, usersNotDeleted: notDeleted })
  return { ...r, deleted, notDeleted }
}

// Daily: delete expired classes, clear live data that nobody may see (see sweep()), delete stale anonymous users.
export const dailyCleanup = onSchedule(
  { schedule: 'every day 03:00', timeZone: 'Europe/Berlin', region, timeoutSeconds: 540, memory: '512MiB', retryCount: 1 },
  async () => { await cleanup() },
)

export { billingPortal, cancelRequest, classCreated, createCheckout, stripeWebhook, userDeleted } from './billing.ts'
