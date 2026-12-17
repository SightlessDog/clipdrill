// Transactional e-mails through Resend: the contract confirmation after a purchase (§ 312f BGB) and the
// confirmation of a cancellation (§ 312k (4) BGB). Plain text: it is the durable medium, so it carries the whole
// terms and withdrawal text, not a link to a page that can change.
//
// Setup (docs/stripe-setup.md): secret RESEND_API_KEY, domain clipdrill.app verified in Resend, MAIL_FROM optional.
import { defineSecret, defineString } from 'firebase-functions/params'
import { OWNER, TERMS_VERSION, legalDoc, type Block } from '../../src/legal.ts'
import { fill, type Lang } from '../../src/i18n/core.ts'
import type { PlanId } from './plan.ts'

export const RESEND = defineSecret('RESEND_API_KEY')
const FROM = defineString('MAIL_FROM', { default: `Clipdrill <${OWNER.email}>` })

export interface Mail { to: string; subject: string; text: string; bcc?: string }

/** Sends one e-mail. The key makes a repeat (a webhook delivered twice) a no-op at Resend for 24 hours. */
export async function send(mail: Mail, key: string) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND.value()}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: FROM.value(), reply_to: OWNER.email, to: [mail.to], ...(mail.bcc && { bcc: [mail.bcc] }), subject: mail.subject, text: mail.text }),
  })
  if (!res.ok) throw new Error(`resend ${res.status}: ${(await res.text()).slice(0, 300)}`)
}

export const asLang = (x: unknown): Lang => (x === 'de' || x === 'es' ? x : 'en')
const LOCALE: Record<Lang, string> = { en: 'en-GB', de: 'de-DE', es: 'es-ES' }
const when = (lang: Lang, ms: number) =>
  new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin', timeZoneName: 'short' }).format(ms)
const day = (lang: Lang, ms: number) => new Intl.DateTimeFormat(LOCALE[lang], { dateStyle: 'long', timeZone: 'Europe/Berlin' }).format(ms)

/** A legal document as plain text, for the body of an e-mail. */
function plain(blocks: Block[]) {
  return blocks.map(b => typeof b === 'string' ? b
    : 'h' in b ? b.h.toUpperCase()
      : 'list' in b ? b.list.map(x => `- ${x}`).join('\n')
        : b.box.map(x => `  ${x}`).join('\n\n')).join('\n\n')
}

const W = {
  en: {
    subject: 'Clipdrill Pro: confirmation of your contract',
    hello: 'Hello,',
    intro: 'Thank you for your order. This e-mail confirms your contract. Please keep it.',
    plan: 'Plan', price: 'Price', ordered: 'Ordered', ref: 'Order reference',
    vat: 'incl. VAT', every: { monthly: 'per month, renews monthly', annual: 'per year, renews yearly', lifetime: 'one payment' },
    names: { monthly: 'Monthly', annual: 'Annual', lifetime: 'Lifetime' },
    consentHead: 'Your declaration at checkout',
    consent: 'I accept the terms (version {terms}). I ask that my access starts at once. I know that with Lifetime my right of withdrawal ends when access starts, and that if I withdraw from a subscription I pay for the time I used.',
    cancelHow: 'Cancel at any time in your account, on {site}/#/cancel or by e-mail to {email}.',
    termsHead: 'Below are the terms and the withdrawal information in force when you ordered (version {version}), with the model withdrawal form.',
    cSubject: 'Clipdrill: we received your cancellation',
    cHello: 'Hello {name},',
    cIntro: 'We received your cancellation. This e-mail confirms it.',
    cref: 'Reference', received: 'Received', name: 'Name', mail: 'E-mail', contract: 'Contract', type: 'Type', reason: 'Reason',
    contracts: { monthly: 'Monthly', annual: 'Annual', any: 'All subscriptions under this e-mail address' },
    kinds: { ordinary: 'Ordinary cancellation, at the earliest possible date', extraordinary: 'Extraordinary cancellation for good cause' },
    ends: 'Your subscription ends on {date}. You keep access until then.',
    check: 'A person checks your request and confirms the end of the contract by e-mail.',
    bye: 'Clipdrill',
  },
  de: {
    subject: 'Clipdrill Pro: Bestätigung deines Vertrags',
    hello: 'Hallo,',
    intro: 'Danke für deine Bestellung. Diese E-Mail bestätigt deinen Vertrag. Bitte bewahre sie auf.',
    plan: 'Tarif', price: 'Preis', ordered: 'Bestellt am', ref: 'Bestellnummer',
    vat: 'inkl. USt.', every: { monthly: 'pro Monat, verlängert sich monatlich', annual: 'pro Jahr, verlängert sich jährlich', lifetime: 'einmalige Zahlung' },
    names: { monthly: 'Monatlich', annual: 'Jährlich', lifetime: 'Lifetime' },
    consentHead: 'Deine Erklärung bei der Bestellung',
    consent: 'Ich akzeptiere die AGB (Stand {terms}). Ich verlange, dass mein Zugang sofort beginnt. Mir ist bekannt, dass bei Lifetime mein Widerrufsrecht mit Beginn des Zugangs erlischt und dass ich bei Widerruf eines Abos die genutzte Zeit bezahle.',
    cancelHow: 'Du kannst jederzeit kündigen: in deinem Konto, auf {site}/#/cancel oder per E-Mail an {email}.',
    termsHead: 'Unten stehen die AGB und die Widerrufsbelehrung, die bei deiner Bestellung galten (Stand {version}), mit dem Muster-Widerrufsformular.',
    cSubject: 'Clipdrill: Eingang deiner Kündigung',
    cHello: 'Hallo {name},',
    cIntro: 'Wir haben deine Kündigung erhalten. Diese E-Mail bestätigt sie.',
    cref: 'Referenz', received: 'Eingegangen', name: 'Name', mail: 'E-Mail', contract: 'Vertrag', type: 'Art', reason: 'Grund',
    contracts: { monthly: 'Monatlich', annual: 'Jährlich', any: 'Alle Abos unter dieser E-Mail-Adresse' },
    kinds: { ordinary: 'Ordentliche Kündigung zum nächstmöglichen Zeitpunkt', extraordinary: 'Außerordentliche Kündigung aus wichtigem Grund' },
    ends: 'Dein Abo endet am {date}. Bis dahin behältst du deinen Zugang.',
    check: 'Wir prüfen deine Kündigung und bestätigen dir das Vertragsende per E-Mail.',
    bye: 'Clipdrill',
  },
  es: {
    subject: 'Clipdrill Pro: confirmación de tu contrato',
    hello: 'Hola:',
    intro: 'Gracias por tu pedido. Este correo confirma tu contrato. Guárdalo.',
    plan: 'Plan', price: 'Precio', ordered: 'Pedido', ref: 'Referencia del pedido',
    vat: 'IVA incluido', every: { monthly: 'al mes, se renueva cada mes', annual: 'al año, se renueva cada año', lifetime: 'pago único' },
    names: { monthly: 'Mensual', annual: 'Anual', lifetime: 'Lifetime' },
    consentHead: 'Tu declaración al hacer el pedido',
    consent: 'Acepto las condiciones (versión {terms}). Pido que mi acceso empiece de inmediato. Sé que con Lifetime mi derecho de desistimiento termina cuando empieza el acceso, y que si desisto de una suscripción pago el tiempo que he usado.',
    cancelHow: 'Puedes cancelar en cualquier momento en tu cuenta, en {site}/#/cancel o por correo a {email}.',
    termsHead: 'Debajo están las condiciones y la información sobre el desistimiento vigentes cuando hiciste el pedido (versión {version}), con el formulario de desistimiento.',
    cSubject: 'Clipdrill: hemos recibido tu cancelación',
    cHello: 'Hola, {name}:',
    cIntro: 'Hemos recibido tu cancelación. Este correo la confirma.',
    cref: 'Referencia', received: 'Recibida', name: 'Nombre', mail: 'Correo', contract: 'Contrato', type: 'Tipo', reason: 'Motivo',
    contracts: { monthly: 'Mensual', annual: 'Anual', any: 'Todas las suscripciones de este correo' },
    kinds: { ordinary: 'Cancelación ordinaria, en la fecha más próxima posible', extraordinary: 'Cancelación extraordinaria por causa justificada' },
    ends: 'Tu suscripción termina el {date}. Mantienes el acceso hasta entonces.',
    check: 'Una persona revisa tu solicitud y te confirma el fin del contrato por correo.',
    bye: 'Clipdrill',
  },
} as const

export interface Purchase { lang: Lang; to: string; plan: PlanId; amount: number; currency: string; at: number; ref: string; terms: string; consentAt: string; site: string }

/** § 312f BGB: the contract, the consent to start at once and the terms with the withdrawal information. */
export function purchaseMail(p: Purchase): Mail {
  const w = W[p.lang]
  const price = new Intl.NumberFormat(LOCALE[p.lang], { style: 'currency', currency: p.currency.toUpperCase() }).format(p.amount / 100)
  const terms = legalDoc('terms', p.lang)
  const text = [
    w.hello, w.intro,
    [`${w.plan}: Clipdrill Pro, ${w.names[p.plan]}`, `${w.price}: ${price} ${w.vat}, ${w.every[p.plan]}`, `${w.ordered}: ${when(p.lang, p.at)}`, `${w.ref}: ${p.ref}`].join('\n'),
    `${w.consentHead} (${when(p.lang, Date.parse(p.consentAt))}):\n"${fill(w.consent, { terms: p.terms })}"`,
    fill(w.cancelHow, { site: p.site, email: OWNER.email }),
    w.bye,
    '────────────────────────────────────────',
    fill(w.termsHead, { version: TERMS_VERSION }),
    `${terms.title.toUpperCase()}\n\n${plain(terms.blocks)}`,
  ].join('\n\n')
  return { to: p.to, subject: w.subject, text }
}

export interface Cancellation {
  lang: Lang; id: string; at: string; name: string; email: string
  contract: 'monthly' | 'annual' | 'any'; kind: 'ordinary' | 'extraordinary'; reason: string
  /** End of each subscription that was set to end (seconds, as Stripe gives them). */
  ends: number[]
  /** true when a person must answer: extraordinary, an annual plan after its first year, or no subscription found. */
  manual: boolean
}

/** § 312k (4) BGB: the content of the cancellation, the time it was received and when the contract ends. */
export function cancelMail(c: Cancellation): Mail {
  const w = W[c.lang]
  const facts = [
    `${w.received}: ${when(c.lang, Date.parse(c.at))}`, `${w.cref}: ${c.id}`, `${w.name}: ${c.name}`, `${w.mail}: ${c.email}`,
    `${w.contract}: ${w.contracts[c.contract]}`, `${w.type}: ${w.kinds[c.kind]}`, ...(c.reason ? [`${w.reason}: ${c.reason}`] : []),
  ].join('\n')
  const outcome = [...c.ends.map(s => fill(w.ends, { date: day(c.lang, s * 1000) })), ...(c.manual || !c.ends.length ? [w.check] : [])].join('\n')
  // The owner gets a copy: the cases a person must handle arrive in the inbox, not only in the database.
  return { to: c.email, bcc: OWNER.email, subject: w.cSubject, text: [fill(w.cHello, { name: c.name }), w.cIntro, facts, outcome, w.bye].join('\n\n') }
}
