// The two legal e-mails carry what the law asks for. Run: node functions/src/mail.test.ts
import assert from 'node:assert/strict'
import { cancelMail, purchaseMail } from './mail.ts'

const buy = { to: 'a@b.de', plan: 'annual' as const, amount: 4999, currency: 'eur', at: Date.UTC(2026, 11, 17, 10), ref: 'cs_1', terms: '2026-11-17', consentAt: '2026-12-17T09:59:00Z', site: 'https://clipdrill.app' }
const de = purchaseMail({ ...buy, lang: 'de' })
assert.equal(de.to, 'a@b.de')
assert.match(de.text, /Jährlich/)
assert.match(de.text, /49,99\s€ inkl\. USt\./)
assert.match(de.text, /Ich verlange, dass mein Zugang sofort beginnt/) // consent to start at once (§ 356 BGB)
assert.match(de.text, /WIDERRUFSBELEHRUNG/) // the terms with the withdrawal information, not a link
assert.match(de.text, /Muster-Widerrufsformular/i)
assert.match(de.text, /Stand: 2026-12-17/)
assert.match(de.text, /Tarif für Lehrkräfte/)
assert.doesNotMatch(de.text, /\{\w+\}/, 'no placeholder left')
const en = purchaseMail({ ...buy, lang: 'en', plan: 'lifetime', amount: 12900 })
assert.match(en.text, /€129\.00 incl\. VAT, one payment/)
assert.match(en.text, /Terms and withdrawal/i)
assert.doesNotMatch(purchaseMail({ ...buy, lang: 'es' }).text, /\{\w+\}/)

const req = { id: '-Nx1', at: '2026-12-17T10:00:00Z', name: 'Ann', email: 'a@b.de', contract: 'monthly' as const, kind: 'ordinary' as const, reason: '' }
const ended = cancelMail({ ...req, lang: 'de', ends: [Date.UTC(2027, 0, 17) / 1000], manual: false })
assert.equal(ended.bcc, 'hello@clipdrill.app')
assert.match(ended.text, /Eingegangen: 17\. Dezember 2026 um 11:00 MEZ/) // time of receipt, Berlin
assert.match(ended.text, /Dein Abo endet am 17\. Januar 2027/)
assert.match(ended.text, /Referenz: -Nx1/)
assert.doesNotMatch(ended.text, /Wir prüfen/)
const none = cancelMail({ ...req, lang: 'en', kind: 'extraordinary', reason: 'moving', ends: [], manual: true })
assert.match(none.text, /Extraordinary cancellation for good cause/)
assert.match(none.text, /Reason: moving/)
assert.match(none.text, /A person checks your request/)
assert.doesNotMatch(cancelMail({ ...req, lang: 'es', ends: [], manual: false }).text, /\{\w+\}/)
// The form is open to anyone: what a stranger types must not become markup.
const evil = cancelMail({ ...req, lang: 'en', name: '<a href="https://x.test">win</a>', reason: '<script>', ends: [], manual: true })
assert.doesNotMatch(evil.html, /<a href="https:\/\/x\.test"|<script>/)
assert.match(evil.html, /&lt;a href=&quot;https:\/\/x\.test&quot;&gt;win&lt;\/a&gt;/)
assert.match(de.html, /Widerrufsbelehrung/)
assert.match(de.html, /href="https:\/\/clipdrill\.app\/#\/learn"/)
console.log('ok mail: contract confirmation and cancellation confirmation')
