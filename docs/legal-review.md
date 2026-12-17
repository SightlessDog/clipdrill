# Legal texts: points for the lawyer

The imprint, privacy policy, terms and withdrawal information (`src/legal.ts`, pages `#/imprint`, `#/privacy`,
`#/terms`), the consent box on the pricing page and the cancellation page (`#/cancel`) were drafted without a
lawyer on 2026-11-17. Check these points first.

1. **Seller of record.** Decided 2026-11-17: Stripe Managed Payments stays on, so Link (Stripe) sells
   the access as reseller and issues the invoice (terms § 3, privacy § 7). Open: the withdrawal information (terms
   § 6) still names Clipdrill as the party to notify and to refund. Who is the right party under Link's terms, and
   do our consent box and withdrawal text still fit? The owner is a Kleinunternehmer (§ 19 UStG): check how the
   sales to Stripe count for the turnover limit.
2. **Withdrawal.** Lifetime is treated as digital content (§ 356 (5) BGB: the right ends at the start of access
   after consent, acknowledgement and confirmation). Subscriptions are treated as a digital service (§ 356 (4),
   value compensation under § 357a (2) BGB). Is that classification right for an interactive course?
3. **Confirmation on a durable medium** (§ 312f BGB). The consent is stored in the Stripe metadata (`terms`,
   `consent_at`). Since 2026-12-17 the webhook sends a contract confirmation (`functions/src/mail.ts`, via Resend):
   plan, price, order time, the consent text and the full terms with the withdrawal information and model form,
   in the buyer's site language. Check: is the English or Spanish terms text enough for a buyer who used that
   language, given that the German version binds? Does the e-mail need anything else from Art. 246a EGBGB?
4. **Annual plan after the first year** (§ 309 Nr. 9 BGB). The terms say: indefinite term, one month's notice, refund
   of the rest. Stripe renews the plan for a full year; the cancellation page flags these cases for manual handling.
5. **Cancellation button** (§ 312k BGB). `#/cancel` works without sign-in, labels "Verträge hier kündigen" and
   "Jetzt kündigen", shows the confirmation on screen. Since 2026-12-17 an e-mail confirms it too: content, time
   of receipt and the end date of each subscription found. The form is open without sign-in, so at most 30 such
   e-mails go out per hour; above that, none is sent and the function logs an error. Is that limit acceptable?
6. **Lifetime.** "For as long as we run Clipdrill" with three months' notice before a shutdown. Enough?
7. **Liability clause, warranty, changes** (§ 327r BGB): standard wording, not tailored.
8. **Privacy:** processor agreements with Google (Firebase) and Stripe are accepted in their consoles; check that
   they are in place. Namecheap's transfer basis for the e-mail forwarding is not verified.
9. **Imprint:** § 5 DDG data, § 18 (2) MStV. No ODR link (the EU platform closed in July 2025).
10. **Analytics (Umami Cloud, from 2026-11-24).** Cookieless page views and four funnel events, EU data region, legal
    basis Art. 6 (1) (f) GDPR, privacy policy section 12. Umami Software, Inc. is a US company. Its DPA
    (umami.is/dpa, version of 2026-08-02) needs no signature: it applies by creating the account, and it
    incorporates the EU SCCs for transfers. Subprocessors: umami.is/subprocessors. Open: The script reads `localStorage` (`umami.disabled`) to check an opt-out: is that an access under
    § 25 TDDDG that needs consent, or covered? The privacy text quotes Umami that IP addresses are not stored; this
    is Umami's claim, not checked.
11. **Resend (from 2026-12-17)** sends the two e-mails in points 3 and 5. Resend, Inc. is a US company; privacy policy
    sections 8 and 9 name it. Accept its DPA in the Resend dashboard and check its transfer basis.
