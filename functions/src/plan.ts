// What a person has paid for, as stored in users/{uid}/plan. Pure: the Stripe webhook turns each event into a
// Change, and next() decides the stored value. Tested in plan.test.ts without Stripe.
//
// On sale since 2026-12-17: lifetime (one payment, every lesson) and teacher (monthly, every lesson for the teacher
// and all their classes). monthly and annual are no longer sold; they stay valid for subscriptions bought before.
export const PLAN_IDS = ['monthly', 'annual', 'lifetime', 'teacher'] as const
export type PlanId = (typeof PLAN_IDS)[number]
export const isPlan = (x: unknown): x is PlanId => PLAN_IDS.includes(x as PlanId)
export const ON_SALE = ['lifetime', 'teacher'] as const
export type SaleId = (typeof ON_SALE)[number]
export const onSale = (x: unknown): x is SaleId => ON_SALE.includes(x as SaleId)

/** `sub`: the Stripe subscription that gives the access. `lifetime`: a teacher who also paid once keeps that. */
export interface Stored { plan: PlanId; sub?: string; lifetime?: true }
export type Change =
  | { kind: 'lifetime' } // the one-time payment went through
  | { kind: 'refund' } // the one-time payment was refunded in full
  | { kind: 'sub'; id: string; plan: PlanId; status: string }

/** A subscription that is late with a payment keeps access while Stripe retries the card. */
export const subActive = (status: string) => status === 'active' || status === 'trialing' || status === 'past_due'

const paidOnce = (cur: Stored | null) => cur?.plan === 'lifetime' || cur?.lifetime === true

/** The stored plan after a change. Events can arrive late or twice: the result depends only on `cur` and `c`. */
export function next(cur: Stored | null, c: Change): Stored | null {
  if (c.kind === 'lifetime') return cur?.plan === 'teacher' ? { ...cur, lifetime: true } : { plan: 'lifetime' }
  if (c.kind === 'refund') {
    if (cur?.plan === 'lifetime') return null
    if (cur?.lifetime) { const { lifetime: _, ...rest } = cur; return rest }
    return cur
  }
  // Only the teacher plan adds something to a lifetime purchase: the classes.
  if (cur?.plan === 'lifetime' && c.plan !== 'teacher') return cur
  if (subActive(c.status)) return { plan: c.plan, sub: c.id, ...(paidOnce(cur) && { lifetime: true as const }) }
  // An ended subscription removes only the access it gave: an older one must not cancel a newer one.
  if (cur && cur.sub && cur.sub !== c.id) return cur
  return paidOnce(cur) ? { plan: 'lifetime' } : null
}

/** A plan that may create classes and unlocks every lesson for them. */
export const teaches = (s: Stored | null | undefined) => s?.plan === 'teacher'
