# Legal texts: points for the lawyer

The imprint, privacy policy, terms and withdrawal information (`src/legal.ts`, pages `#/imprint`, `#/privacy`,
`#/terms`), the consent box on the pricing page and the cancellation page (`#/cancel`) were drafted without a
lawyer on 2026-11-17. Check these points first.

1. **Seller of record.** Stripe Managed Payments is on by default in the Stripe account: Link (Stripe) then sells
   the access as reseller. The terms (§ 3) and the privacy policy (§ 7) cover both cases. Decide which one applies,
   then fix who the contract party is for the purchase, the withdrawal and the invoices.
2. **Withdrawal.** Lifetime is treated as digital content (§ 356 (5) BGB: the right ends at the start of access
   after consent, acknowledgement and confirmation). Subscriptions are treated as a digital service (§ 356 (4),
   value compensation under § 357a (2) BGB). Is that classification right for an interactive course?
3. **Confirmation on a durable medium** (§ 312f BGB). The consent is stored in the Stripe metadata (`terms`,
   `consent_at`), but no e-mail repeats it to the buyer yet. Stripe's receipt does not include it.
4. **Annual plan after the first year** (§ 309 Nr. 9 BGB). The terms say: indefinite term, one month's notice, refund
   of the rest. Stripe renews the plan for a full year; the cancellation page flags these cases for manual handling.
5. **Cancellation button** (§ 312k BGB). `#/cancel` works without sign-in, labels "Verträge hier kündigen" and
   "Jetzt kündigen", shows the confirmation on screen. No confirmation e-mail is sent yet: the law asks for one
   in text form.
6. **Lifetime.** "For as long as we run Clipdrill" with three months' notice before a shutdown. Enough?
7. **Liability clause, warranty, changes** (§ 327r BGB): standard wording, not tailored.
8. **Privacy:** processor agreements with Google (Firebase) and Stripe are accepted in their consoles; check that
   they are in place. Namecheap's transfer basis for the e-mail forwarding is not verified.
9. **Imprint:** § 5 DDG data, § 18 (2) MStV. No ODR link (the EU platform closed in July 2025).
