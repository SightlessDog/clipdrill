// Run: npm run test:functions (plain Node: next() is pure)
import assert from 'node:assert/strict'
import { isPlan, next, subActive, type Stored } from './plan.ts'

const sub = (id: string, status: string, plan: 'monthly' | 'annual' = 'monthly') => ({ kind: 'sub' as const, id, plan, status })
const monthly: Stored = { plan: 'monthly', sub: 'sub_1' }

assert.deepEqual(next(null, sub('sub_1', 'active')), monthly, 'a paid subscription gives its plan')
assert.deepEqual(next(monthly, sub('sub_1', 'active')), monthly, 'the same event twice changes nothing')
assert.deepEqual(next(monthly, sub('sub_1', 'past_due')), monthly, 'access stays while Stripe retries the card')
assert.equal(next(monthly, sub('sub_1', 'canceled')), null, 'a cancelled subscription ends the access')
assert.equal(next(monthly, sub('sub_1', 'unpaid')), null)
assert.equal(next(null, sub('sub_1', 'incomplete')), null, 'an unpaid first invoice gives nothing')
assert.deepEqual(next({ plan: 'annual', sub: 'sub_2' }, sub('sub_1', 'canceled')), { plan: 'annual', sub: 'sub_2' }, 'an old subscription that ends does not cancel the new one')
assert.deepEqual(next(monthly, sub('sub_2', 'active', 'annual')), { plan: 'annual', sub: 'sub_2' }, 'a new subscription replaces the old plan')
assert.deepEqual(next(monthly, { kind: 'lifetime' }), { plan: 'lifetime' })
assert.deepEqual(next({ plan: 'lifetime' }, sub('sub_1', 'canceled')), { plan: 'lifetime' }, 'lifetime survives the end of a subscription')
assert.deepEqual(next({ plan: 'lifetime' }, sub('sub_1', 'active')), { plan: 'lifetime' })
assert.equal(next({ plan: 'lifetime' }, { kind: 'refund' }), null, 'a refunded lifetime payment ends the access')
assert.deepEqual(next(monthly, { kind: 'refund' }), monthly, 'a refund of something else leaves a subscription alone')
assert.ok(subActive('trialing') && !subActive('incomplete_expired') && !subActive('paused'))
assert.ok(isPlan('annual') && isPlan('teacher') && !isPlan('pro') && !isPlan(undefined))
// Teacher plan next to a lifetime purchase: both survive each other.
const teach = (id: string, status: string) => ({ kind: 'sub' as const, id, plan: 'teacher' as const, status })
assert.deepEqual(next({ plan: 'lifetime' }, teach('sub_t', 'active')), { plan: 'teacher', sub: 'sub_t', lifetime: true }, 'a lifetime buyer can add the teacher plan')
assert.deepEqual(next({ plan: 'teacher', sub: 'sub_t', lifetime: true }, teach('sub_t', 'canceled')), { plan: 'lifetime' }, 'the end of the teacher plan leaves lifetime')
assert.equal(next({ plan: 'teacher', sub: 'sub_t' }, teach('sub_t', 'canceled')), null, 'a teacher without lifetime loses access')
assert.deepEqual(next({ plan: 'teacher', sub: 'sub_t' }, { kind: 'lifetime' }), { plan: 'teacher', sub: 'sub_t', lifetime: true }, 'a teacher who buys lifetime keeps teaching')
assert.deepEqual(next({ plan: 'teacher', sub: 'sub_t', lifetime: true }, { kind: 'refund' }), { plan: 'teacher', sub: 'sub_t' }, 'a refund takes only the lifetime part')
assert.deepEqual(next({ plan: 'teacher', sub: 'sub_t', lifetime: true }, teach('sub_t', 'active')), { plan: 'teacher', sub: 'sub_t', lifetime: true }, 'a repeated event keeps the lifetime part')
console.log('ok plan: 21 checks')
