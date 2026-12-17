// Payments with Stripe Checkout. The browser never decides who has paid: the webhook writes users/{uid}/plan,
// which only this code can write (database.rules.json) and only the owner can read.
//
// Setup (docs/stripe-setup.md): secrets STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET, and the price ids below in
// functions/.env.<project>. Card data never reaches this code: Stripe hosts the payment page and the customer portal.
import { createHash } from 'node:crypto'
import { getDatabase } from 'firebase-admin/database'
import { logger } from 'firebase-functions'
import { defineBoolean, defineSecret, defineString } from 'firebase-functions/params'
import * as v1 from 'firebase-functions/v1'
import { onValueCreated } from 'firebase-functions/v2/database'
import { HttpsError, onCall, onRequest, type CallableRequest } from 'firebase-functions/v2/https'
import Stripe from 'stripe'
import { RESEND, asLang, cancelMail, purchaseMail, send } from './mail.ts'
import { isPlan, next, onSale, teaches, type Change, type SaleId, type Stored } from './plan.ts'

const region = 'europe-west1'
const KEY = defineSecret('STRIPE_SECRET_KEY')
const HOOK = defineSecret('STRIPE_WEBHOOK_SECRET')
const PRICE: Record<SaleId, ReturnType<typeof defineString>> = {
  lifetime: defineString('STRIPE_PRICE_LIFETIME'),
  teacher: defineString('STRIPE_PRICE_TEACHER'),
}
/** Where Stripe sends the buyer back to. No slash at the end. */
const SITE = defineString('SITE_URL', { default: 'https://clipdrill.app' })
/** '1' once Stripe Tax is set up in the Stripe account: Checkout then works out the VAT. */
const TAX = defineString('STRIPE_TAX', { default: '0' })
/** true once App Check is on for the site (docs/firebase-setup.md): the open cancellation form then refuses calls that do not come from it. */
const APPCHECK = defineBoolean('APPCHECK_ENFORCE', { default: false })

const stripe = () => new Stripe(KEY.value())
const user = (uid: string) => getDatabase().ref(`users/${uid}`)

/** A signed-in person with a confirmed e-mail address: Google or e-mail link, never an anonymous class student. */
function buyer(req: CallableRequest): { uid: string; email: string } {
  const t = req.auth?.token
  if (!req.auth || !t?.email || t.email_verified !== true || t.firebase?.sign_in_provider === 'anonymous') throw new HttpsError('unauthenticated', 'sign-in')
  return { uid: req.auth.uid, email: t.email }
}

/** The Stripe customer of a user, created on the first purchase. */
async function customerOf(uid: string, email: string): Promise<string> {
  const known = (await user(uid).child('customer').get()).val()
  if (typeof known === 'string') return known
  const c = await stripe().customers.create({ email, metadata: { uid } })
  await user(uid).child('customer').set(c.id)
  return c.id
}

/** Start a purchase: returns the address of Stripe's payment page for one plan. */
export const createCheckout = onCall({ region, secrets: [KEY] }, async (req) => {
  const { uid, email } = buyer(req)
  const plan: unknown = req.data?.plan
  if (!onSale(plan)) throw new HttpsError('invalid-argument', 'plan')
  // The buyer ticked the box on the pricing page: terms accepted, access starts at once (withdrawal, § 356 BGB).
  const terms: unknown = req.data?.terms
  if (req.data?.consent !== true || typeof terms !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(terms)) throw new HttpsError('failed-precondition', 'consent')
  const cur: Stored | null = (await user(uid).child('plan').get()).val()
  // No second purchase of what the person has. Lifetime and the teacher plan go together, each once; an older
  // monthly or annual subscriber changes plan in the customer portal.
  if (cur && (plan === 'lifetime' ? cur.plan === 'lifetime' || cur.lifetime : cur.plan !== 'lifetime')) throw new HttpsError('already-exists', 'plan')
  const tax = TAX.value() === '1'
  // Stored with the payment: the proof of consent if a withdrawal is disputed.
  const meta = { uid, plan, terms, consent_at: new Date().toISOString(), lang: asLang(req.data?.lang) }
  const session = await stripe().checkout.sessions.create({
    mode: plan === 'lifetime' ? 'payment' : 'subscription',
    customer: await customerOf(uid, email),
    client_reference_id: uid,
    line_items: [{ price: PRICE[plan].value(), quantity: 1 }],
    metadata: meta,
    ...(plan === 'lifetime' ? { payment_intent_data: { metadata: meta } } : { subscription_data: { metadata: meta } }),
    allow_promotion_codes: true,
    ...(tax ? { automatic_tax: { enabled: true }, customer_update: { address: 'auto' as const } } : {}),
    success_url: `${SITE.value()}/?paid=1#/learn`,
    cancel_url: `${SITE.value()}/#/pricing`,
  })
  if (!session.url) throw new HttpsError('internal', 'no-url')
  return { url: session.url }
})

/** Stripe's customer portal: change the card, see invoices, cancel the subscription. */
export const billingPortal = onCall({ region, secrets: [KEY] }, async (req) => {
  const { uid } = buyer(req)
  const customer = (await user(uid).child('customer').get()).val()
  if (typeof customer !== 'string') throw new HttpsError('not-found', 'customer')
  const session = await stripe().billingPortal.sessions.create({ customer, return_url: `${SITE.value()}/#/account` })
  return { url: session.url }
})

const text = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '')

/**
 * The cancellation page (§ 312k BGB): works without signing in, so it trusts nothing but the e-mail address. It only
 * ends subscriptions at the end of the term (a stranger can at worst stop a renewal, which the owner can undo in the
 * portal). Every request is stored under cancellations/ for the record and for the cases a person must handle:
 * extraordinary cancellation, annual plans after their first year, no subscription found.
 *
 * Open to the internet, so:
 * - The answer is the same for every request (a reference and the time): it never says whether the address has a
 *   subscription, or whether this call was throttled.
 * - One request per address, kind and contract per hour (cancelThrottle/{sha256 of the address}): a repeat does
 *   nothing. At most six requests per address and hour reach Stripe, and a person's second, different request (an
 *   extraordinary one after an ordinary one) is still stored.
 * - maxInstances bounds what a flood of made-up addresses can cost; APPCHECK_ENFORCE=true refuses calls from outside the site.
 */
const HOUR = 3_600_000
/** Confirmation e-mails per hour, for all addresses together: the form is open, so it must not become a way to mail strangers. */
const MAILS_PER_HOUR = 30
export const cancelRequest = onCall({ region, secrets: [KEY, RESEND], enforceAppCheck: APPCHECK, maxInstances: 3, timeoutSeconds: 60 }, async (req) => {
  const name = text(req.data?.name, 120), email = text(req.data?.email, 200).toLowerCase(), reason = text(req.data?.reason, 2000)
  const contract: unknown = req.data?.contract, kind: unknown = req.data?.kind
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !['monthly', 'annual', 'teacher', 'any'].includes(contract as string) || !['ordinary', 'extraordinary'].includes(kind as string)) throw new HttpsError('invalid-argument', 'form')
  const now = Date.now(), at = new Date(now).toISOString()
  const ref = getDatabase().ref('cancellations').push() // a reference number, also for a call that stores nothing
  const receipt = { id: ref.key!, at }
  const gate = await getDatabase().ref(`cancelThrottle/${createHash('sha256').update(email).digest('hex')}/${kind}-${contract}`)
    .transaction((last: number | null) => (typeof last === 'number' && now - last < HOUR ? undefined : now))
  if (!gate.committed) return receipt
  const ended: string[] = [], manual: string[] = [], ends: number[] = []
  if (kind === 'ordinary') {
    const yearAgo = now / 1000 - 365 * 86400
    for (const c of (await stripe().customers.list({ email, limit: 10 })).data) {
      for (const s of (await stripe().subscriptions.list({ customer: c.id, status: 'all', limit: 20 })).data) {
        if (!['active', 'trialing', 'past_due'].includes(s.status) || (contract !== 'any' && s.metadata.plan !== contract)) continue
        // Annual after the first year: one month's notice and a refund of the rest (terms § 5). A person does that.
        if (s.metadata.plan === 'annual' && s.start_date < yearAgo) { manual.push(s.id); continue }
        const set = s.cancel_at_period_end ? s : await stripe().subscriptions.update(s.id, { cancel_at_period_end: true, metadata: { cancel_request: at } })
        const end = set.cancel_at ?? set.items.data[0]?.current_period_end
        if (end) ends.push(end)
        ended.push(s.id)
      }
    }
  }
  await ref.set({ at, name, email, contract, kind, reason, ended, manual, done: kind === 'ordinary' && manual.length === 0 && ended.length > 0 })
  logger.info('cancel request', { id: ref.key, kind, ended: ended.length, manual: manual.length })
  // § 312k (4) BGB: the confirmation in text form. A failure is logged, not shown: the request itself is stored.
  const hour = Math.floor(now / HOUR)
  const quota = await getDatabase().ref('cancelMails').transaction((c: { hour: number; n: number } | null) =>
    c?.hour === hour ? (c.n >= MAILS_PER_HOUR ? undefined : { hour, n: c.n + 1 }) : { hour, n: 1 })
  if (!quota.committed) logger.error('cancel mail limit reached, no confirmation sent', { id: ref.key })
  else await send(cancelMail({ lang: asLang(req.data?.lang), id: ref.key!, at, name, email, contract: contract as 'monthly' | 'annual' | 'teacher' | 'any', kind: kind as 'ordinary' | 'extraordinary', reason, ends, manual: kind !== 'ordinary' || manual.length > 0 }), `cancel/${ref.key}`)
    .catch(e => logger.error('cancel mail failed', { id: ref.key, error: String(e) }))
  return receipt
})

/** Apply one change to a user's plan. A transaction: two webhook deliveries at once cannot overwrite each other. */
async function apply(uid: string | null | undefined, change: Change, why: string) {
  if (!uid || !/^[A-Za-z0-9]{1,128}$/.test(uid)) return logger.warn('stripe event without a user id', { why })
  const r = await user(uid).child('plan').transaction((cur: Stored | null) => next(cur ?? null, change))
  logger.info('plan', { uid, why, plan: r.snapshot.val()?.plan ?? null })
  if (change.kind === 'sub' && change.plan === 'teacher') await unlockClasses(uid, teaches(r.snapshot.val()))
}

/**
 * The teacher plan unlocks every lesson for the teacher's classes: classes/{id}/pro, which no browser can write.
 * Set for each class the teacher has, and cleared when the plan ends. A class the owner unlocked by hand for a
 * teacher without the plan is left alone: only a teacher subscription changes calls this.
 */
async function unlockClasses(uid: string, on: boolean) {
  const ids = Object.keys((await getDatabase().ref(`teachers/${uid}/classes`).get()).val() ?? {})
  for (const id of ids) {
    if ((await getDatabase().ref(`classes/${id}/meta/owner`).get()).val() !== uid) continue // gone, or not theirs
    await getDatabase().ref(`classes/${id}/pro`).set(on ? true : null)
  }
  logger.info('classes', { uid, on, classes: ids.length })
}

/** A new class of a teacher with the plan gets every lesson at once. */
export const classCreated = onValueCreated({ ref: '/teachers/{uid}/classes/{classId}', instance: 'clipdrill-e36a2-default-rtdb', region }, async (e) => {
  const { uid, classId } = e.params
  if (!teaches((await user(uid).child('plan').get()).val())) return
  if ((await getDatabase().ref(`classes/${classId}/meta/owner`).get()).val() !== uid) return
  await getDatabase().ref(`classes/${classId}/pro`).set(true)
})
const subChange = (s: Stripe.Subscription): Change | null =>
  isPlan(s.metadata.plan) ? { kind: 'sub', id: s.id, plan: s.metadata.plan, status: s.status } : null

/** Stripe calls this for every payment event. The signature proves that the call comes from Stripe. */
export const stripeWebhook = onRequest({ region, secrets: [KEY, HOOK, RESEND] }, async (req, res) => {
  let event: Stripe.Event
  try {
    event = stripe().webhooks.constructEvent(req.rawBody, String(req.headers['stripe-signature'] ?? ''), HOOK.value())
  } catch {
    res.status(400).send('bad signature')
    return
  }
  // A failure below answers 500, and Stripe sends the event again (for up to three days).
  switch (event.type) {
    case 'checkout.session.completed': {
      const s = event.data.object
      if (s.mode === 'payment' && s.payment_status === 'paid') await apply(s.client_reference_id, { kind: 'lifetime' }, event.type)
      if (s.mode === 'subscription' && typeof s.subscription === 'string') {
        const change = subChange(await stripe().subscriptions.retrieve(s.subscription))
        if (change) await apply(s.client_reference_id, change, event.type)
      }
      // § 312f BGB: the contract confirmation. Sent after the plan is stored; a failure answers 500 and Stripe sends
      // the event again (the plan change is idempotent, and the idempotency key stops a second e-mail for 24 hours).
      const to = s.customer_details?.email ?? s.customer_email, m = s.metadata ?? {}
      if (s.status === 'complete' && to && isPlan(m.plan) && s.amount_total !== null && s.currency) await send(purchaseMail({
        lang: asLang(m.lang), to, plan: m.plan, amount: s.amount_total, currency: s.currency, at: event.created * 1000,
        ref: s.id, terms: m.terms ?? '', consentAt: m.consent_at ?? new Date(s.created * 1000).toISOString(), site: SITE.value(),
      }), `purchase/${s.id}`)
      break
    }
    case 'customer.subscription.created': case 'customer.subscription.updated': case 'customer.subscription.deleted': {
      const change = subChange(event.data.object)
      if (change) await apply(event.data.object.metadata.uid, change, event.type)
      break
    }
    case 'charge.refunded':
      // Only the one-time payment carries the user id on its charge, and only a full refund ends the access.
      if (event.data.object.refunded && event.data.object.metadata.plan === 'lifetime') await apply(event.data.object.metadata.uid, { kind: 'refund' }, event.type)
      break
  }
  res.json({ received: true })
})

/**
 * An account was deleted: cancel what it still pays for and remove its billing record. Without this, a deleted
 * account would keep paying for a subscription that nobody can reach.
 */
export const userDeleted = v1.region(region).runWith({ secrets: ['STRIPE_SECRET_KEY'] }).auth.user().onDelete(async (u) => {
  const data = (await user(u.uid).get()).val()
  if (!data) return
  if (typeof data.customer === 'string') {
    const subs = await stripe().subscriptions.list({ customer: data.customer, status: 'all', limit: 20 })
    for (const s of subs.data) if (!['canceled', 'incomplete_expired'].includes(s.status)) await stripe().subscriptions.cancel(s.id)
  }
  await user(u.uid).remove()
  logger.info('billing record removed', { uid: u.uid })
})

