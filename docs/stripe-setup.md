# Stripe setup (owner checklist)

Payments use Stripe Checkout (Stripe hosts the payment page), Stripe's customer portal (invoices, card, cancel) and
three Cloud Functions in `functions/src/billing.ts`. The browser never decides who has paid: the webhook writes
`users/{uid}/plan` in the Realtime Database, which no browser can write (`database.rules.json`).

Do every step in **test mode** first. Then repeat steps 2 to 8 with live keys.

## What only you can do

1. **Stripe account.** Create it at https://dashboard.stripe.com and activate it (business details, bank account).
   Texts for the forms are at the end of this file.
2. **Product and prices.** Product catalogue, currency EUR, tax behaviour "inclusive" (prices since 2026-12-17):
   - Product "Clipdrill Pro": price 29.95, one-off. A price amount cannot be changed in Stripe: add a new price and
     archive the old 129.00 one.
   - Product "Clipdrill for teachers": price 19.99, recurring, monthly.

   Archive the old monthly 9.99 and yearly 49.99 prices: they are no longer sold, and running subscriptions on them
   keep working.

   These must be the prices on the pricing page (`PLANS` in `src/pages/Pricing.tsx`). Copy the three price ids (`price_…`).
3. **Customer portal.** Settings > Billing > Customer portal: allow "Cancel subscriptions" and "Invoice history",
   then save. Without a saved configuration the "Manage or cancel subscription" button fails.
4. **Stripe Tax** (EU VAT). Settings > Tax: add your origin address and your registrations. Skip it for the first
   test; before real sales set `STRIPE_TAX=1`.
5. **Webhook.** Developers > Webhooks > Add endpoint:
   - URL: `https://europe-west1-clipdrill-e36a2.cloudfunctions.net/stripeWebhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
     `customer.subscription.deleted`, `charge.refunded`

   Copy the signing secret (`whsec_…`).
6. **Secrets.** In a terminal in this folder. Each command asks for the value; it is stored in Google Secret Manager
   and never in the repository:

       npx firebase functions:secrets:set STRIPE_SECRET_KEY --project clipdrill-e36a2
       npx firebase functions:secrets:set STRIPE_WEBHOOK_SECRET --project clipdrill-e36a2

   Use a restricted key if you can (write: Customers, Checkout Sessions, Customer portal, Subscriptions).

   **E-mails (Resend).** The contract confirmation after a purchase (§ 312f BGB) and the cancellation confirmation
   (§ 312k BGB) go out through Resend (`functions/src/mail.ts`). At https://resend.com: Domains > Add domain
   `clipdrill.app`, region EU (Ireland). Add the DNS records it shows at Namecheap (Advanced DNS). They sit on the
   `send` subdomain and on `resend._domainkey`, so the e-mail forwarding of `hello@clipdrill.app` keeps working.
   Wait for "Verified". Then API Keys > Create, permission "Sending access", domain `clipdrill.app`, and:

       npx firebase functions:secrets:set RESEND_API_KEY --project clipdrill-e36a2

   The sender is `Clipdrill <hello@clipdrill.app>`; set `MAIL_FROM` in `functions/.env.clipdrill-e36a2` to change it.
   Every cancellation confirmation is also sent to `hello@clipdrill.app` (bcc), so the cases a person must handle
   reach the inbox. At most 30 cancellation e-mails go out per hour, because the cancellation form is open.
7. **Price ids.** Copy `functions/.env.example` to `functions/.env.clipdrill-e36a2` and put in the two price ids
   (`STRIPE_PRICE_LIFETIME`, `STRIPE_PRICE_TEACHER`). Deploy the functions before the site: the site shows the new
   prices, and only the functions decide what Stripe charges.
8. **Deploy and switch on.**

       npx firebase deploy --only functions,database --project clipdrill-e36a2

   Then add `VITE_BILLING=1` to `.env` and deploy the site:

       npx firebase deploy --only hosting --project clipdrill-e36a2

9. **Test** (test mode): sign in on `/#/account`, buy the annual plan with card `4242 4242 4242 4242`, any future date,
   any CVC. Expect: back on the course page, a green note, the PRO badge within a few seconds, a Pro lesson opens.
   Expect the contract confirmation e-mail with the full terms. Then cancel on `/#/cancel` with the same address:
   expect the confirmation e-mail with the end date, and a copy in `hello@clipdrill.app`.
   Then: Account > Manage or cancel subscription > cancel at once: the badge goes. Buy Lifetime, refund the payment
   in the Stripe dashboard: the badge goes.

## What the code does

| Function | Called by | Does |
|---|---|---|
| `createCheckout` | the Upgrade button, signed-in buyers with a confirmed e-mail | makes the Stripe customer once, returns the payment page address |
| `billingPortal` | the account page | returns the customer portal address |
| `stripeWebhook` | Stripe | checks the signature, writes `users/{uid}/plan`, sends the contract confirmation |
| `cancelRequest` | the cancellation page, without sign-in | ends subscriptions at the end of the term, stores the request, sends the confirmation |
| `userDeleted` | Firebase Auth, when an account is deleted | cancels running subscriptions, removes the billing record |

Rules for the stored plan are in `functions/src/plan.ts` (tested by `npm run test:functions`): a subscription gives
access while it is active, in trial or late with a payment; lifetime survives the end of a subscription; a full
refund of the lifetime payment ends the access.

## Known limits

- Lesson content ships in the site's JavaScript. The paywall stops normal use, not a person who reads the code.
- A class unlocks the Pro lessons only with `classes/{classId}/pro = true`, which only the project owner can set
  (docs/firebase-setup.md). Until the teacher plan exists, that flag is given by hand to pilot teachers.
- Not tested against Stripe: no key was available when the code was written. Step 9 is the first real test.
- A refund of a subscription payment does not end the subscription: cancel it in the dashboard too.

## Before real money (Germany): not legal advice, ask a lawyer

- Impressum and privacy policy on the site. Contact address: `hello@clipdrill.app` (Namecheap e-mail forwarding).
- Terms (AGB) and withdrawal information. For digital content the buyer must agree that delivery starts at once
  and that the right of withdrawal ends with it; Stripe Checkout can show a terms checkbox (Settings > Checkout).
- A cancellation button that is easy to find (§ 312k BGB). The footer links "Account and cancellation".
- Prices are shown with VAT included.

## Texts for the Stripe forms

**Business description (what you sell):**
Clipdrill is an online course that teaches music production with Ableton Live. Lessons run in the browser in an
interactive simulator: the learner launches clips, programs beats, mixes, arranges and exports a song, and each step
is checked at once. Customers are hobby musicians, students and music teachers. We sell access to the full course as
a monthly or yearly subscription or a one-time lifetime purchase. Access is given online, immediately after payment.
Clipdrill is independent and not affiliated with Ableton AG.

**Statement descriptor:** `CLIPDRILL` · **Short descriptor:** `CLIPDRILL`

**Product name:** Clipdrill Pro · **Product description:** Every lesson of the Clipdrill course, all future lessons
and the certificate of completion.

**Refund policy:** Statutory right of withdrawal under EU law (14 days). For the lifetime purchase it ends when access starts, because the buyer agrees to the immediate start at checkout. A buyer who withdraws from a subscription within 14 days gets the payment back minus the days used. Details: https://clipdrill.app/#/terms

**Delivery:** Digital, immediately after payment. No physical goods.
