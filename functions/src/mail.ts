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

export interface Mail { to: string; subject: string; text: string; html: string; bcc?: string }

/** Sends one e-mail. The key makes a repeat (a webhook delivered twice) a no-op at Resend for 24 hours. */
export async function send(mail: Mail, key: string) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND.value()}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: FROM.value(), reply_to: OWNER.email, to: [mail.to], ...(mail.bcc && { bcc: [mail.bcc] }), subject: mail.subject, text: mail.text, html: mail.html }),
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
    head: 'You’re in. Every lesson is unlocked.', cta: 'Open the course',
    cHead: 'Cancellation received', outcomeHead: 'What happens next', termsTitle: 'Terms and withdrawal information',
    intro: 'Thank you for your order. This e-mail confirms your contract. Please keep it.',
    plan: 'Plan', price: 'Price', ordered: 'Ordered', ref: 'Order reference',
    vat: 'incl. VAT', every: { monthly: 'per month, renews monthly', annual: 'per year, renews yearly', lifetime: 'one payment', teacher: 'per month, renews monthly' },
    names: { monthly: 'Monthly', annual: 'Annual', lifetime: 'Lifetime', teacher: 'Teacher' },
    consentHead: 'Your declaration at checkout',
    consent: 'I accept the terms (version {terms}). I ask that my access starts at once. I know that with Lifetime my right of withdrawal ends when access starts, and that if I withdraw from a subscription I pay for the time I used.',
    cancelHow: 'Cancel at any time in your account, on {site}/#/cancel or by e-mail to {email}.',
    termsHead: 'Below are the terms and the withdrawal information in force when you ordered (version {version}), with the model withdrawal form.',
    cSubject: 'Clipdrill: we received your cancellation',
    cHello: 'Hello {name},',
    cIntro: 'We received your cancellation. This e-mail confirms it.',
    cref: 'Reference', received: 'Received', name: 'Name', mail: 'E-mail', contract: 'Contract', type: 'Type', reason: 'Reason',
    contracts: { monthly: 'Monthly', annual: 'Annual', teacher: 'Teacher', any: 'All subscriptions under this e-mail address' },
    kinds: { ordinary: 'Ordinary cancellation, at the earliest possible date', extraordinary: 'Extraordinary cancellation for good cause' },
    ends: 'Your subscription ends on {date}. You keep access until then.',
    check: 'A person checks your request and confirms the end of the contract by e-mail.',
    bye: 'Clipdrill',
  },
  de: {
    subject: 'Clipdrill Pro: Bestätigung deines Vertrags',
    hello: 'Hallo,',
    head: 'Du bist dabei. Alle Lektionen sind freigeschaltet.', cta: 'Zum Kurs',
    cHead: 'Kündigung eingegangen', outcomeHead: 'Wie es weitergeht', termsTitle: 'AGB und Widerrufsbelehrung',
    intro: 'Danke für deine Bestellung. Diese E-Mail bestätigt deinen Vertrag. Bitte bewahre sie auf.',
    plan: 'Tarif', price: 'Preis', ordered: 'Bestellt am', ref: 'Bestellnummer',
    vat: 'inkl. USt.', every: { monthly: 'pro Monat, verlängert sich monatlich', annual: 'pro Jahr, verlängert sich jährlich', lifetime: 'einmalige Zahlung', teacher: 'pro Monat, verlängert sich monatlich' },
    names: { monthly: 'Monatlich', annual: 'Jährlich', lifetime: 'Lifetime', teacher: 'Lehrkräfte' },
    consentHead: 'Deine Erklärung bei der Bestellung',
    consent: 'Ich akzeptiere die AGB (Stand {terms}). Ich verlange, dass mein Zugang sofort beginnt. Mir ist bekannt, dass bei Lifetime mein Widerrufsrecht mit Beginn des Zugangs erlischt und dass ich bei Widerruf eines Abos die genutzte Zeit bezahle.',
    cancelHow: 'Du kannst jederzeit kündigen: in deinem Konto, auf {site}/#/cancel oder per E-Mail an {email}.',
    termsHead: 'Unten stehen die AGB und die Widerrufsbelehrung, die bei deiner Bestellung galten (Stand {version}), mit dem Muster-Widerrufsformular.',
    cSubject: 'Clipdrill: Eingang deiner Kündigung',
    cHello: 'Hallo {name},',
    cIntro: 'Wir haben deine Kündigung erhalten. Diese E-Mail bestätigt sie.',
    cref: 'Referenz', received: 'Eingegangen', name: 'Name', mail: 'E-Mail', contract: 'Vertrag', type: 'Art', reason: 'Grund',
    contracts: { monthly: 'Monatlich', annual: 'Jährlich', teacher: 'Lehrkräfte', any: 'Alle Abos unter dieser E-Mail-Adresse' },
    kinds: { ordinary: 'Ordentliche Kündigung zum nächstmöglichen Zeitpunkt', extraordinary: 'Außerordentliche Kündigung aus wichtigem Grund' },
    ends: 'Dein Abo endet am {date}. Bis dahin behältst du deinen Zugang.',
    check: 'Wir prüfen deine Kündigung und bestätigen dir das Vertragsende per E-Mail.',
    bye: 'Clipdrill',
  },
  es: {
    subject: 'Clipdrill Pro: confirmación de tu contrato',
    hello: 'Hola:',
    head: 'Ya estás dentro. Todas las lecciones están desbloqueadas.', cta: 'Ir al curso',
    cHead: 'Cancelación recibida', outcomeHead: 'Qué pasa ahora', termsTitle: 'Condiciones y desistimiento',
    intro: 'Gracias por tu pedido. Este correo confirma tu contrato. Guárdalo.',
    plan: 'Plan', price: 'Precio', ordered: 'Pedido', ref: 'Referencia del pedido',
    vat: 'IVA incluido', every: { monthly: 'al mes, se renueva cada mes', annual: 'al año, se renueva cada año', lifetime: 'pago único', teacher: 'al mes, se renueva cada mes' },
    names: { monthly: 'Mensual', annual: 'Anual', lifetime: 'Lifetime', teacher: 'Docentes' },
    consentHead: 'Tu declaración al hacer el pedido',
    consent: 'Acepto las condiciones (versión {terms}). Pido que mi acceso empiece de inmediato. Sé que con Lifetime mi derecho de desistimiento termina cuando empieza el acceso, y que si desisto de una suscripción pago el tiempo que he usado.',
    cancelHow: 'Puedes cancelar en cualquier momento en tu cuenta, en {site}/#/cancel o por correo a {email}.',
    termsHead: 'Debajo están las condiciones y la información sobre el desistimiento vigentes cuando hiciste el pedido (versión {version}), con el formulario de desistimiento.',
    cSubject: 'Clipdrill: hemos recibido tu cancelación',
    cHello: 'Hola, {name}:',
    cIntro: 'Hemos recibido tu cancelación. Este correo la confirma.',
    cref: 'Referencia', received: 'Recibida', name: 'Nombre', mail: 'Correo', contract: 'Contrato', type: 'Tipo', reason: 'Motivo',
    contracts: { monthly: 'Mensual', annual: 'Anual', teacher: 'Docentes', any: 'Todas las suscripciones de este correo' },
    kinds: { ordinary: 'Cancelación ordinaria, en la fecha más próxima posible', extraordinary: 'Cancelación extraordinaria por causa justificada' },
    ends: 'Tu suscripción termina el {date}. Mantienes el acceso hasta entonces.',
    check: 'Una persona revisa tu solicitud y te confirma el fin del contrato por correo.',
    bye: 'Clipdrill',
  },
} as const

/** One e-mail, before it becomes text and HTML. Every string is plain text: the HTML escapes it. */
interface Parts {
  lang: Lang; subject: string; hello: string; head: string; intro: string
  facts: [string, string][]
  quote?: { title: string; text: string }
  /** A highlighted box, for what happens next. */
  box?: { title: string; lines: string[] }
  notes: string[]
  cta?: { label: string; url: string }
  /** The legal text the e-mail must carry, below the card. */
  appendix?: { lead: string; title: string; blocks: Block[] }
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
const MONO = "ui-monospace, Menlo, Consolas, monospace"
// Brand colours, as in src/styles.css: paper, ink, the pink signal, the green "right" LED.
const C = { paper: '#efebe3', card: '#fffdf8', ink: '#141311', ink2: '#4a463f', ink3: '#7a746a', line: '#cbc3b4', signal: '#ff2e7e', led: '#3ee58f', ledTint: '#e4f8ec' }

function text(m: Parts) {
  return [
    m.hello, m.intro,
    m.facts.map(([k, v]) => `${k}: ${v}`).join('\n'),
    ...(m.quote ? [`${m.quote.title}:\n"${m.quote.text}"`] : []),
    ...(m.box ? [m.box.lines.join('\n')] : []),
    ...m.notes,
    ...(m.cta ? [`${m.cta.label}: ${m.cta.url}`] : []),
    'Clipdrill',
    ...(m.appendix ? ['────────────────────────────────────────', m.appendix.lead, `${m.appendix.title.toUpperCase()}\n\n${plain(m.appendix.blocks)}`] : []),
  ].join('\n\n')
}

function html(m: Parts) {
  const p = (t: string, css = '') => `<p style="margin:0 0 16px;${css}">${esc(t)}</p>`
  const facts = m.facts.map(([k, v]) => `<tr><td style="padding:9px 12px 9px 0;border-bottom:1px solid ${C.line};font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:${C.ink3};white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:9px 0;border-bottom:1px solid ${C.line};font-weight:600;color:${C.ink}">${esc(v)}</td></tr>`).join('')
  const quote = m.quote ? `<div style="margin:24px 0;padding:14px 16px;background:${C.paper};border-radius:8px"><div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:${C.ink3};margin-bottom:6px">${esc(m.quote.title)}</div><div style="font-style:italic;color:${C.ink2}">“${esc(m.quote.text)}”</div></div>` : ''
  const box = m.box ? `<div style="margin:24px 0;padding:14px 16px;background:${C.ledTint};border:2px solid ${C.ink};border-radius:8px"><div style="font-weight:800;margin-bottom:6px"><span style="color:${C.led}">●</span> ${esc(m.box.title)}</div>${m.box.lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>` : ''
  const cta = m.cta ? `<p style="margin:24px 0 8px"><a href="${esc(m.cta.url)}" style="display:inline-block;background:${C.signal};color:${C.ink};font-weight:800;text-decoration:none;padding:13px 22px;border:2px solid ${C.ink};border-radius:10px">${esc(m.cta.label)} →</a></p>` : ''
  const block = (b: Block) => typeof b === 'string' ? p(b)
    : 'h' in b ? `<h3 style="margin:22px 0 8px;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:${C.ink}">${esc(b.h)}</h3>`
      : 'list' in b ? `<ul style="margin:0 0 16px;padding-left:20px">${b.list.map(x => `<li style="margin-bottom:6px">${esc(x)}</li>`).join('')}</ul>`
        : `<div style="margin:0 0 16px;padding:14px 16px 0;border:1px solid ${C.line};border-radius:8px;background:${C.card}">${b.box.map(x => p(x)).join('')}</div>`
  const appendix = m.appendix ? `<tr><td style="padding:32px 8px 0;font:13px/1.55 ${FONT};color:${C.ink2}">${p(m.appendix.lead, `color:${C.ink3}`)}<h2 style="margin:8px 0 4px;font-size:18px;color:${C.ink}">${esc(m.appendix.title)}</h2>${m.appendix.blocks.map(block).join('')}</td></tr>` : ''
  return `<!doctype html><html lang="${m.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(m.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};color:${C.ink}">
<div style="display:none;max-height:0;overflow:hidden">${esc(m.intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper}"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
<tr><td style="padding:0 6px 14px;font:800 24px/1 ${FONT};letter-spacing:-.04em;color:${C.ink}">Clipdrill<span style="color:${C.signal}">.</span></td></tr>
<tr><td style="background:${C.card};border:2px solid ${C.ink};border-radius:14px;padding:28px 26px;font:16px/1.5 ${FONT};color:${C.ink}">
${p(m.hello, `color:${C.ink2}`)}<h1 style="margin:0 0 14px;font:800 30px/1.12 ${FONT};letter-spacing:-.035em;color:${C.ink}">${esc(m.head)}</h1>${p(m.intro)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 0;font:15px/1.4 ${FONT}">${facts}</table>
${quote}${box}${m.notes.map(n => p(n, `color:${C.ink2};font-size:15px`)).join('')}${cta}
<p style="margin:24px 0 0;font-weight:800">Clipdrill<span style="color:${C.signal}">.</span></p>
</td></tr>
${appendix}
<tr><td style="padding:28px 8px;font:12px/1.5 ${FONT};color:${C.ink3}">${esc(`${OWNER.name} · ${OWNER.street}, ${OWNER.city} · ${OWNER.email}`)}</td></tr>
</table></td></tr></table></body></html>`
}

const build = (to: string, m: Parts, bcc?: string): Mail => ({ to, subject: m.subject, text: text(m), html: html(m), ...(bcc && { bcc }) })

export interface Purchase { lang: Lang; to: string; plan: PlanId; amount: number; currency: string; at: number; ref: string; terms: string; consentAt: string; site: string }

/** § 312f BGB: the contract, the consent to start at once and the terms with the withdrawal information. */
export function purchaseMail(p: Purchase): Mail {
  const w = W[p.lang]
  const price = new Intl.NumberFormat(LOCALE[p.lang], { style: 'currency', currency: p.currency.toUpperCase() }).format(p.amount / 100)
  return build(p.to, {
    lang: p.lang, subject: w.subject, hello: w.hello, head: w.head, intro: w.intro,
    facts: [[w.plan, `Clipdrill Pro, ${w.names[p.plan]}`], [w.price, `${price} ${w.vat}, ${w.every[p.plan]}`], [w.ordered, when(p.lang, p.at)], [w.ref, p.ref]],
    quote: { title: `${w.consentHead} (${when(p.lang, Date.parse(p.consentAt))})`, text: fill(w.consent, { terms: p.terms }) },
    notes: [fill(w.cancelHow, { site: p.site, email: OWNER.email })],
    cta: { label: w.cta, url: `${p.site}/#/learn` },
    appendix: { lead: fill(w.termsHead, { version: TERMS_VERSION }), title: legalDoc('terms', p.lang).title, blocks: legalDoc('terms', p.lang).blocks },
  })
}

export interface Cancellation {
  lang: Lang; id: string; at: string; name: string; email: string
  contract: 'monthly' | 'annual' | 'teacher' | 'any'; kind: 'ordinary' | 'extraordinary'; reason: string
  /** End of each subscription that was set to end (seconds, as Stripe gives them). */
  ends: number[]
  /** true when a person must answer: extraordinary, an annual plan after its first year, or no subscription found. */
  manual: boolean
}

/** § 312k (4) BGB: the content of the cancellation, the time it was received and when the contract ends. */
export function cancelMail(c: Cancellation): Mail {
  const w = W[c.lang]
  const outcome = [...c.ends.map(s => fill(w.ends, { date: day(c.lang, s * 1000) })), ...(c.manual || !c.ends.length ? [w.check] : [])]
  // The owner gets a copy: the cases a person must handle arrive in the inbox, not only in the database.
  return build(c.email, {
    lang: c.lang, subject: w.cSubject, hello: fill(w.cHello, { name: c.name }), head: w.cHead, intro: w.cIntro,
    facts: [[w.received, when(c.lang, Date.parse(c.at))], [w.cref, c.id], [w.name, c.name], [w.mail, c.email], [w.contract, w.contracts[c.contract]], [w.type, w.kinds[c.kind]], ...(c.reason ? [[w.reason, c.reason] as [string, string]] : [])],
    box: { title: w.outcomeHead, lines: outcome },
    notes: [],
  }, OWNER.email)
}
