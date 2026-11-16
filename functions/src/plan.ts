// What a learner has paid for, as stored in users/{uid}/plan. Pure: the Stripe webhook turns each event into a
// Change, and next() decides the stored value. Tested in plan.test.ts without Stripe.
export const PLAN_IDS = ['monthly', 'annual', 'lifetime'] as const
export type PlanId = (typeof PLAN_IDS)[number]
export const isPlan = (x: unknown): x is PlanId => PLAN_IDS.includes(x as PlanId)

/** `sub`: the Stripe subscription that gives the access (none for lifetime). */
export interface Stored { plan: PlanId; sub?: string }
export type Change =
  | { kind: 'lifetime' } // the one-time payment went through
  | { kind: 'refund' } // the one-time payment was refunded in full
  | { kind: 'sub'; id: string; plan: PlanId; status: string }

/** A subscription that is late with a payment keeps access while Stripe retries the card. */
export const subActive = (status: string) => status === 'active' || status === 'trialing' || status === 'past_due'

/** The stored plan after a change. Events can arrive late or twice: the result depends only on `cur` and `c`. */
export function next(cur: Stored | null, c: Change): Stored | null {
  if (c.kind === 'lifetime') return { plan: 'lifetime' }
  if (c.kind === 'refund') return cur?.plan === 'lifetime' ? null : cur
  if (cur?.plan === 'lifetime') return cur // a subscription that ends takes nothing from a lifetime buyer
  if (subActive(c.status)) return { plan: c.plan, sub: c.id }
  // An ended subscription removes only the access it gave: an older one must not cancel a newer one.
  return cur && cur.sub && cur.sub !== c.id ? cur : null
}
