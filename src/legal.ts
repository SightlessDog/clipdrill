import { TERMS_VERSION, type DocId } from './legal-routes.ts'
export { TERMS_VERSION, isDocId, type DocId } from './legal-routes.ts'
// Legal texts: imprint, privacy policy, terms (with the withdrawal information), in EN, ES and DE.
// DRAFTS written without a lawyer (docs/legal-review.md lists the open points). The German version binds.
// Fill OWNER before the pages go live: every value in [brackets] is a placeholder.
import { fill, type Lang } from './i18n/core.ts'

export const OWNER = {
  name: 'Elyess Eleuch',
  street: 'Grellstraße 10F',
  city: '10409 Berlin, Germany',
  email: 'hello@clipdrill.app',
  /** Data protection authority of the owner's federal state. */
  authority: 'Berliner Beauftragte für Datenschutz und Informationsfreiheit, Alt-Moabit 59–61, 10555 Berlin',
}
/** Date of the terms in force. The checkout stores it with the buyer's consent. */
export const LEGAL_DRAFT = Object.values(OWNER).some(v => v.startsWith('['))

export type Block = string | { h: string } | { list: string[] } | { box: string[] }
export interface Doc { title: string; blocks: Block[] }

// The privacy policy has its own date: it changes without a change to the terms (and without a new consent at checkout).
const PRIVACY_VERSION = '2026-12-18'
const V = { ...OWNER, address: `${OWNER.street}, ${OWNER.city}`, date: TERMS_VERSION, pdate: PRIVACY_VERSION }
const f = (d: Doc): Doc => ({
  title: d.title,
  blocks: d.blocks.map(b => typeof b === 'string' ? fill(b, V) : 'list' in b ? { list: b.list.map(s => fill(s, V)) } : 'box' in b ? { box: b.box.map(s => fill(s, V)) } : b),
})

// ---------------------------------------------------------------- imprint
const IMPRINT: Record<Lang, Doc> = {
  de: { title: 'Impressum', blocks: [
    { h: 'Angaben gemäß § 5 DDG' }, '{name}', '{street}', '{city}',
    { h: 'Kontakt' }, 'E-Mail: {email}',
    { h: 'Umsatzsteuer' }, 'Kleinunternehmer gemäß § 19 UStG.',
    { h: 'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV' }, '{name}, {address}',
    { h: 'Verbraucherstreitbeilegung' }, 'Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.',
    { h: 'Marken' }, 'Clipdrill ist ein unabhängiges Lernangebot und steht in keiner Verbindung zur Ableton AG. Ableton und Ableton Live sind Marken der Ableton AG.',
  ] },
  en: { title: 'Legal notice', blocks: [
    { h: 'Information under § 5 DDG (German Digital Services Act)' }, '{name}', '{street}', '{city}',
    { h: 'Contact' }, 'E-mail: {email}',
    { h: 'VAT' }, 'Small business under § 19 UStG (German VAT Act).',
    { h: 'Responsible for the content under § 18 (2) MStV' }, '{name}, {address}',
    { h: 'Consumer dispute resolution' }, 'We are not willing and not obliged to take part in dispute resolution proceedings before a consumer arbitration board.',
    { h: 'Trademarks' }, 'Clipdrill is an independent learning tool and is not affiliated with Ableton AG. Ableton and Ableton Live are trademarks of Ableton AG.',
  ] },
  es: { title: 'Aviso legal', blocks: [
    { h: 'Información según el § 5 DDG (ley alemana de servicios digitales)' }, '{name}', '{street}', '{city}',
    { h: 'Contacto' }, 'Correo electrónico: {email}',
    { h: 'IVA' }, 'Pequeña empresa según el § 19 UStG (ley alemana del IVA).',
    { h: 'Responsable del contenido según el § 18 (2) MStV' }, '{name}, {address}',
    { h: 'Resolución de litigios de consumo' }, 'No estamos dispuestos ni obligados a participar en procedimientos de resolución de litigios ante una junta arbitral de consumo.',
    { h: 'Marcas' }, 'Clipdrill es una herramienta de aprendizaje independiente y no tiene relación con Ableton AG. Ableton y Ableton Live son marcas de Ableton AG.',
  ] },
}

// ---------------------------------------------------------------- privacy
const PRIVACY: Record<Lang, Doc> = {
  de: { title: 'Datenschutzerklärung', blocks: [
    'Stand: {pdate}',
    { h: '1. Verantwortlicher' }, '{name}, {address}, E-Mail: {email}',
    { h: '2. Kurz gesagt' }, 'Clipdrill verwendet keine Werbung und keine Tracking-Cookies. Besuche zählen wir ohne Cookies mit Umami (Abschnitt 12). Wir verarbeiten nur die Daten, die für den Kurs, die Klassen, die Bezahlung, diese Besuchszählung und Fehlerberichte (Abschnitt 13) nötig sind.',
    { h: '3. Hosting und Server-Logs' }, 'Die Website liegt bei Firebase Hosting (Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland). Beim Aufruf verarbeitet Google technisch notwendige Daten: IP-Adresse, Zeitpunkt, aufgerufene Adresse, Browser-Kennung. Zweck: Auslieferung und Sicherheit der Website. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einem sicheren Betrieb). Google speichert diese Logs nach seinen eigenen Fristen.',
    { h: '4. Daten in deinem Browser' }, 'Dein Lernfortschritt, deine Sprache, deine Studio-Projekte und dein Anmeldestatus werden im Speicher deines Browsers (localStorage, IndexedDB) abgelegt. Das ist für den Dienst, den du aufrufst, unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG). Diese Daten verlassen deinen Browser nicht, solange du dich nicht anmeldest oder einer Klasse beitrittst. Bist du mit einem Konto angemeldet, speichern wir abgeschlossene Lektionen, XP, Bestzeiten und den Namen für das Zertifikat bei deinem Konto (Firebase Realtime Database, Region europe-west1), damit dein Fortschritt auf jedem Computer da ist (Art. 6 Abs. 1 lit. b DSGVO). Sie werden mit dem Konto gelöscht. Du löschst sie, indem du die Website-Daten in deinem Browser löschst.',
    { h: '5. Konto' }, 'Wenn du dich anmeldest (mit Google oder per E-Mail-Link), verarbeiten wir über Firebase Authentication (Google) deine E-Mail-Adresse, bei Google-Anmeldung auch Name und Google-Konto-ID, sowie Anmeldezeitpunkte. Zweck: dein Konto und dein Tarif. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (Vertrag). Wir speichern die Daten, bis du dein Konto löschst.',
    { h: '6. Klassen' }, 'Schülerinnen und Schüler treten einer Klasse ohne Konto bei. Dabei verarbeiten wir eine zufällige Kennung, den Anzeigenamen, den sie selbst eingeben, die Figur, die sie wählen (eine von acht gezeichneten Figuren), und den Fortschritt in der Klasse. Die Daten liegen in der Firebase Realtime Database in der Region europe-west1 (Belgien). Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO gegenüber der Lehrkraft, die die Klasse betreibt, und Art. 6 Abs. 1 lit. f DSGVO. Klassen werden gelöscht, wenn die Lehrkraft sie löscht, spätestens aber nach 180 Tagen ohne Aktivität.',
    { h: '7. Bezahlung' }, 'Zahlungen wickelt Stripe ab (Stripe Payments Europe, Limited, 1 Grand Canal Street Lower, Dublin 2, Irland). Wir übermitteln deine E-Mail-Adresse und deine Nutzerkennung. Deine Zahlungsdaten gibst du direkt bei Stripe ein; wir sehen keine Kartennummern. Link (Stripe) verkauft den Zugang als Wiederverkäufer und verarbeitet deine Daten für den Kauf als eigener Verantwortlicher. Wir speichern deine Stripe-Kundennummer, deinen Tarif und die Abo-Kennung. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO; für Buchungsbelege Art. 6 Abs. 1 lit. c DSGVO mit einer Aufbewahrungsfrist von bis zu 10 Jahren (§ 147 AO, § 257 HGB).',
    { h: '8. E-Mail' }, 'Nachrichten an {email} leitet Namecheap, Inc. (USA) an unser Postfach weiter. Wir verwenden deine Nachricht nur, um sie zu beantworten. Die Vertragsbestätigung nach einem Kauf und die Bestätigung einer Kündigung versenden wir über Resend (Resend, Inc., USA) als Auftragsverarbeiter: deine E-Mail-Adresse, bei einer Kündigung auch Name, Vertrag, Art und Grund der Kündigung. Rechtsgrundlage: Art. 6 Abs. 1 lit. b und c DSGVO (§§ 312f, 312k BGB), für Nachrichten an uns Art. 6 Abs. 1 lit. b und f DSGVO.',
    { h: '9. Übermittlung in Drittländer' }, 'Google, Stripe, Namecheap, Resend, Umami und Sentry können Daten in den USA verarbeiten. Die Übermittlung stützt sich auf den Angemessenheitsbeschluss zum EU-US Data Privacy Framework, soweit der Anbieter zertifiziert ist, sonst auf EU-Standardvertragsklauseln.',
    { h: '10. Deine Rechte' }, 'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15 bis 21 DSGVO). Schreib uns an {email}. Du kannst dich bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel bei: {authority}.',
    { h: '11. Keine automatisierten Entscheidungen' }, 'Wir treffen keine automatisierten Entscheidungen und erstellen keine Profile im Sinne von Art. 22 DSGVO.',
    { h: '12. Besuchszählung (Umami)' }, 'Wir zählen Seitenaufrufe und einige Schritte im Kurs (erste Lektion, Ende der kostenlosen Module, Start der Bezahlung, Kauf) mit Umami Cloud (Umami Software, Inc., 28 Geary St, Suite 650 #243, San Francisco, California, USA). Die Daten liegen in der EU-Region von Umami. Umami setzt keine Cookies und speichert nichts in deinem Browser. Verarbeitet werden die aufgerufene Seite, die verweisende Website, Kampagnen-Kennzeichen im Link (utm), Browser, Betriebssystem, Gerätetyp, Bildschirmgröße, Sprache und das aus der IP-Adresse abgeleitete Land. Nach Angaben von Umami wird die IP-Adresse selbst nicht gespeichert. Zweck: erkennen, welche Seiten und Kanäle beim Lernen und Kaufen helfen, um Kurs und Werbung zu verbessern. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse). Umami verarbeitet die Daten in unserem Auftrag auf Grundlage eines Auftragsverarbeitungsvertrags. Die Daten werden nach 6 Monaten gelöscht.',
    { h: '13. Fehlerberichte (Sentry)' }, 'Wenn auf der Website ein Programmfehler auftritt, sendet dein Browser einen Fehlerbericht an Sentry (Functional Software, Inc., USA). Die Daten liegen in der EU-Region von Sentry. Der Bericht enthält die Fehlermeldung, die Stelle im Programmcode, die aufgerufene Seite, Browser, Betriebssystem und die letzten Schritte vor dem Fehler, zum Beispiel aufgerufene Seiten und Klicks. Wir senden keine E-Mail-Adresse, keinen Namen und keine Nutzerkennung, und die IP-Adresse wird nicht gespeichert, nur der daraus abgeleitete ungefähre Ort (Land und Stadt). Bei etwa jedem zehnten Besuch misst Sentry außerdem, wie lange die Seite und die Anfragen an unsere Server laden. Zweck: Fehler und langsame Stellen finden und beheben. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einer funktionierenden Website). Sentry verarbeitet die Daten in unserem Auftrag auf Grundlage eines Auftragsverarbeitungsvertrags. Die Berichte werden spätestens nach 90 Tagen gelöscht.',
  ] },
  en: { title: 'Privacy policy', blocks: [
    'Version: {pdate}',
    { h: '1. Controller' }, '{name}, {address}, e-mail: {email}',
    { h: '2. In short' }, 'Clipdrill uses no ads and no tracking cookies. We count visits without cookies, with Umami (section 12). We process only the data needed for the course, the classes, the payment, these visit counts and error reports (section 13).',
    { h: '3. Hosting and server logs' }, 'The site is hosted on Firebase Hosting (Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Ireland). When you open a page, Google processes technically necessary data: IP address, time, address requested, browser identifier. Purpose: delivering the site and keeping it secure. Legal basis: Art. 6 (1) (f) GDPR (legitimate interest in secure operation). Google keeps these logs for its own retention periods.',
    { h: '4. Data in your browser' }, 'Your progress, language, Studio projects and sign-in state are kept in your browser\'s storage (localStorage, IndexedDB). This is strictly necessary for the service you request (§ 25 (2) no. 2 TDDDG). The data stays in your browser unless you sign in or join a class. While you are signed in to an account, we store your finished lessons, XP, best times and the name for the certificate with the account (Firebase Realtime Database, region europe-west1), so your progress is there on any computer (Art. 6 (1) (b) GDPR). It is deleted with the account. You delete it by clearing this site\'s data in your browser.',
    { h: '5. Account' }, 'When you sign in (with Google or with an e-mail link), we process through Firebase Authentication (Google) your e-mail address, with Google sign-in also your name and Google account id, and sign-in times. Purpose: your account and your plan. Legal basis: Art. 6 (1) (b) GDPR (contract). We keep the data until you delete your account.',
    { h: '6. Classes' }, 'Students join a class without an account. We process a random id, the display name they type in, the character they pick (one of eight drawn characters), and their progress in the class. The data is stored in the Firebase Realtime Database in region europe-west1 (Belgium). Legal basis: Art. 6 (1) (b) GDPR towards the teacher who runs the class, and Art. 6 (1) (f) GDPR. A class is deleted when the teacher deletes it, and at the latest after 180 days without activity.',
    { h: '7. Payment' }, 'Payments are handled by Stripe (Stripe Payments Europe, Limited, 1 Grand Canal Street Lower, Dublin 2, Ireland). We send your e-mail address and your user id. You enter your payment details on Stripe\'s page; we never see card numbers. Link (Stripe) sells the access as reseller and processes your data for the purchase as an independent controller. We store your Stripe customer id, your plan and the subscription id. Legal basis: Art. 6 (1) (b) GDPR; for accounting records Art. 6 (1) (c) GDPR, kept for up to 10 years (§ 147 AO, § 257 HGB).',
    { h: '8. E-mail' }, 'Messages to {email} are forwarded to our inbox by Namecheap, Inc. (USA). We use your message only to answer it. We send the contract confirmation after a purchase and the confirmation of a cancellation through Resend (Resend, Inc., USA) as our processor: your e-mail address, and for a cancellation also your name, the contract, the type and the reason. Legal basis: Art. 6 (1) (b) and (c) GDPR (§§ 312f, 312k BGB); for messages to us, Art. 6 (1) (b) and (f) GDPR.',
    { h: '9. Transfers outside the EU' }, 'Google, Stripe, Namecheap, Resend, Umami and Sentry may process data in the USA. Transfers rely on the adequacy decision for the EU-US Data Privacy Framework where the provider is certified, and on the EU standard contractual clauses otherwise.',
    { h: '10. Your rights' }, 'You have the right of access, rectification, erasure, restriction, data portability and objection (Art. 15 to 21 GDPR). Write to {email}. You can complain to a data protection authority, for example: {authority}.',
    { h: '11. No automated decisions' }, 'We make no automated decisions and build no profiles within the meaning of Art. 22 GDPR.',
    { h: '12. Visit counts (Umami)' }, 'We count page views and a few steps in the course (first lesson, end of the free modules, start of checkout, purchase) with Umami Cloud (Umami Software, Inc., 28 Geary St, Suite 650 #243, San Francisco, California, USA). The data is stored in Umami\'s EU region. Umami sets no cookies and stores nothing in your browser. It processes the page visited, the referring site, campaign tags in the link (utm), browser, operating system, device type, screen size, language and the country derived from the IP address. According to Umami, the IP address itself is not stored. Purpose: finding out which pages and channels help people learn and buy, to improve the course and our marketing. Legal basis: Art. 6 (1) (f) GDPR (legitimate interest). Umami processes the data on our behalf under a data processing agreement. The data is deleted after 6 months.',
    { h: '13. Error reports (Sentry)' }, 'When a program error happens on the site, your browser sends an error report to Sentry (Functional Software, Inc., USA). The data is stored in Sentry\'s EU region. The report holds the error message, the place in the program code, the page, your browser, your operating system and the last steps before the error, for example pages opened and clicks. We send no e-mail address, no name and no user id, and the IP address is not stored, only the approximate location derived from it (country and city). For about one visit in ten, Sentry also measures how long the page and the requests to our servers take to load. Purpose: to find and fix errors and slow spots. Legal basis: Art. 6 (1) (f) GDPR (legitimate interest in a working website). Sentry processes the data on our behalf under a data processing agreement. Reports are deleted after 90 days at the latest.',
  ] },
  es: { title: 'Política de privacidad', blocks: [
    'Versión: {pdate}',
    { h: '1. Responsable' }, '{name}, {address}, correo electrónico: {email}',
    { h: '2. En resumen' }, 'Clipdrill no usa publicidad ni cookies de seguimiento. Contamos las visitas sin cookies, con Umami (sección 12). Solo tratamos los datos necesarios para el curso, las clases, el pago, este recuento de visitas y los informes de errores (sección 13).',
    { h: '3. Alojamiento y registros del servidor' }, 'El sitio está alojado en Firebase Hosting (Google Ireland Limited, Gordon House, Barrow Street, Dublín 4, Irlanda). Al abrir una página, Google trata datos técnicamente necesarios: dirección IP, hora, dirección solicitada, identificador del navegador. Finalidad: servir el sitio y mantenerlo seguro. Base jurídica: art. 6.1.f RGPD (interés legítimo en un funcionamiento seguro). Google conserva estos registros según sus propios plazos.',
    { h: '4. Datos en tu navegador' }, 'Tu progreso, tu idioma, tus proyectos del Studio y tu estado de sesión se guardan en el almacenamiento de tu navegador (localStorage, IndexedDB). Es estrictamente necesario para el servicio que solicitas (§ 25.2.2 TDDDG). Estos datos no salen de tu navegador salvo que inicies sesión o te unas a una clase. Mientras tengas la sesión iniciada con una cuenta, guardamos con la cuenta las lecciones terminadas, los XP, los mejores tiempos y el nombre del certificado (Firebase Realtime Database, región europe-west1), para que tu progreso esté en cualquier ordenador (art. 6.1.b RGPD). Se borran con la cuenta. Los borras eliminando los datos de este sitio en tu navegador.',
    { h: '5. Cuenta' }, 'Si inicias sesión (con Google o con un enlace por correo), tratamos mediante Firebase Authentication (Google) tu correo electrónico, con Google también tu nombre y el id de tu cuenta de Google, y las horas de inicio de sesión. Finalidad: tu cuenta y tu plan. Base jurídica: art. 6.1.b RGPD (contrato). Conservamos los datos hasta que borres tu cuenta.',
    { h: '6. Clases' }, 'Los alumnos se unen a una clase sin cuenta. Tratamos un id aleatorio, el nombre visible que escriben, el personaje que eligen (uno de ocho personajes dibujados) y su progreso en la clase. Los datos se guardan en Firebase Realtime Database en la región europe-west1 (Bélgica). Base jurídica: art. 6.1.b RGPD frente al profesor que gestiona la clase, y art. 6.1.f RGPD. Una clase se borra cuando el profesor la borra y, como muy tarde, tras 180 días sin actividad.',
    { h: '7. Pago' }, 'Los pagos los gestiona Stripe (Stripe Payments Europe, Limited, 1 Grand Canal Street Lower, Dublín 2, Irlanda). Enviamos tu correo electrónico y tu id de usuario. Introduces tus datos de pago en la página de Stripe; nunca vemos números de tarjeta. Link (Stripe) vende el acceso como revendedor y trata tus datos para la compra como responsable independiente. Guardamos tu id de cliente de Stripe, tu plan y el id de la suscripción. Base jurídica: art. 6.1.b RGPD; para la contabilidad, art. 6.1.c RGPD, con conservación de hasta 10 años (§ 147 AO, § 257 HGB).',
    { h: '8. Correo electrónico' }, 'Los mensajes a {email} los reenvía a nuestro buzón Namecheap, Inc. (EE. UU.). Usamos tu mensaje solo para responderte. La confirmación del contrato tras una compra y la confirmación de una cancelación las enviamos a través de Resend (Resend, Inc., EE. UU.) como encargado del tratamiento: tu correo electrónico y, en una cancelación, también tu nombre, el contrato, el tipo y el motivo. Base jurídica: art. 6.1.b y 6.1.c RGPD (§§ 312f y 312k BGB); para los mensajes que nos envías, art. 6.1.b y 6.1.f RGPD.',
    { h: '9. Transferencias fuera de la UE' }, 'Google, Stripe, Namecheap, Resend, Umami y Sentry pueden tratar datos en EE. UU. Las transferencias se basan en la decisión de adecuación del Marco de Privacidad de Datos UE-EE. UU. cuando el proveedor está certificado y, si no, en las cláusulas contractuales tipo de la UE.',
    { h: '10. Tus derechos' }, 'Tienes derecho de acceso, rectificación, supresión, limitación, portabilidad y oposición (arts. 15 a 21 RGPD). Escríbenos a {email}. Puedes reclamar ante una autoridad de protección de datos, por ejemplo: {authority}.',
    { h: '11. Sin decisiones automatizadas' }, 'No tomamos decisiones automatizadas ni elaboramos perfiles en el sentido del art. 22 RGPD.',
    { h: '12. Recuento de visitas (Umami)' }, 'Contamos las páginas vistas y algunos pasos del curso (primera lección, final de los módulos gratuitos, inicio del pago, compra) con Umami Cloud (Umami Software, Inc., 28 Geary St, Suite 650 #243, San Francisco, California, EE. UU.). Los datos se guardan en la región de la UE de Umami. Umami no usa cookies y no guarda nada en tu navegador. Trata la página visitada, el sitio de procedencia, las etiquetas de campaña del enlace (utm), el navegador, el sistema operativo, el tipo de dispositivo, el tamaño de pantalla, el idioma y el país derivado de la dirección IP. Según Umami, la dirección IP en sí no se guarda. Finalidad: saber qué páginas y canales ayudan a aprender y a comprar, para mejorar el curso y nuestra publicidad. Base jurídica: art. 6.1.f RGPD (interés legítimo). Umami trata los datos por encargo nuestro con un contrato de encargo del tratamiento. Los datos se borran a los 6 meses.',
    { h: '13. Informes de errores (Sentry)' }, 'Cuando se produce un error de programa en el sitio, tu navegador envía un informe de error a Sentry (Functional Software, Inc., EE. UU.). Los datos se guardan en la región de la UE de Sentry. El informe contiene el mensaje de error, el lugar del código, la página visitada, el navegador, el sistema operativo y los últimos pasos antes del error, por ejemplo páginas abiertas y clics. No enviamos correo electrónico, nombre ni id de usuario, y la dirección IP no se guarda, solo la ubicación aproximada derivada de ella (país y ciudad). En aproximadamente una de cada diez visitas, Sentry mide además cuánto tardan en cargar la página y las peticiones a nuestros servidores. Finalidad: encontrar y corregir errores y partes lentas. Base jurídica: art. 6.1.f RGPD (interés legítimo en un sitio que funcione). Sentry trata los datos por encargo nuestro con un contrato de encargo del tratamiento. Los informes se borran como máximo a los 90 días.',
  ] },
}

// ---------------------------------------------------------------- terms + withdrawal
const TERMS: Record<Lang, Doc> = {
  de: { title: 'AGB und Widerrufsbelehrung', blocks: [
    'Stand: {date}',
    { h: '1. Geltungsbereich und Anbieter' }, 'Diese Bedingungen gelten für Clipdrill (clipdrill.app), angeboten von {name}, {address} („wir“). Sie gelten für Verbraucherinnen und Verbraucher und für Unternehmen. Die AGB gibt es auf Deutsch, Englisch und Spanisch; maßgeblich ist die deutsche Fassung.',
    { h: '2. Leistung' }, 'Clipdrill ist ein interaktiver Online-Kurs zur Musikproduktion in einem Simulator im Browser. Die Module 01 und 02 und das Studio sind kostenlos und ohne Konto nutzbar. Clipdrill Pro (Lifetime) schaltet alle Lektionen, künftige Lektionen und das Abschlusszertifikat frei. Der Tarif für Lehrkräfte schaltet dasselbe für die Lehrkraft frei und dazu alle Lektionen für die Klassen, die sie erstellt, solange der Tarif läuft. Clipdrill enthält keine Ableton-Software und steht in keiner Verbindung zur Ableton AG. Du brauchst einen aktuellen Browser und für die Übungen eine Tastatur.',
    { h: '3. Vertragsschluss' }, 'Die Preisseite ist kein bindendes Angebot. Mit dem Klick auf „Upgrade“ und dem Bestätigen der Zahlung auf der Bezahlseite von Stripe gibst du ein Angebot ab. Der Vertrag kommt zustande, wenn die Zahlung bestätigt ist und wir Pro freischalten. Den Kauf wickelt Link (ein Dienst von Stripe) als Wiederverkäufer ab: Link verkauft dir den Zugang, stellt die Rechnung aus und führt die Umsatzsteuer ab. Für Zahlung, Rechnung und Erstattung gelten zusätzlich die Bedingungen von Link, für die Nutzung von Clipdrill gelten diese AGB.',
    { h: '4. Preise und Zahlung' }, 'Es gelten die Preise auf der Preisseite zum Zeitpunkt der Bestellung, einschließlich Umsatzsteuer. Abonnements werden für jeden Zeitraum im Voraus abgerechnet. Die Zahlung läuft über Stripe.',
    { h: '5. Laufzeit und Kündigung' },
    { list: [
      'Lifetime: einmalige Zahlung, Zugang solange wir Clipdrill betreiben. Stellen wir Clipdrill ein, kündigen wir das mindestens drei Monate vorher an.',
      'Tarif für Lehrkräfte: Laufzeit ein Monat. Das Abo verlängert sich um jeweils einen Monat, bis du kündigst. Du kannst jederzeit zum Ende des bezahlten Monats kündigen. Mit dem Ende des Tarifs enden die freigeschalteten Lektionen deiner Klassen.',
      'Monatliche und jährliche Abos, die vor dem 17. Dezember 2026 abgeschlossen wurden, laufen zu den Bedingungen weiter, die bei ihrem Abschluss galten.',
    ] },
    'Du kündigst in deinem Konto, über die Seite „Verträge hier kündigen“ (Link unten auf jeder Seite) oder per E-Mail an {email}. Das Recht zur außerordentlichen Kündigung aus wichtigem Grund bleibt unberührt.',
    { h: '6. Widerrufsbelehrung' },
    { box: [
      'Widerrufsrecht',
      'Du hast das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.',
      'Um dein Widerrufsrecht auszuüben, musst du uns ({name}, {address}, E-Mail: {email}) mittels einer eindeutigen Erklärung (zum Beispiel eine E-Mail) über deinen Entschluss, diesen Vertrag zu widerrufen, informieren. Du kannst dafür das unten stehende Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist. Zur Wahrung der Widerrufsfrist reicht es aus, dass du die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absendest.',
      'Folgen des Widerrufs',
      'Wenn du diesen Vertrag widerrufst, haben wir dir alle Zahlungen, die wir von dir erhalten haben, unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über deinen Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das du bei der ursprünglichen Transaktion eingesetzt hast, es sei denn, mit dir wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden dir wegen dieser Rückzahlung Entgelte berechnet.',
      'Hast du verlangt, dass die Dienstleistung (Abonnement) während der Widerrufsfrist beginnen soll, so hast du uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem du uns von der Ausübung des Widerrufsrechts unterrichtest, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.',
      'Erlöschen des Widerrufsrechts',
      'Lifetime (digitale Inhalte): Dein Widerrufsrecht erlischt, sobald wir mit der Vertragserfüllung begonnen haben, nachdem du ausdrücklich zugestimmt hast, dass wir vor Ablauf der Widerrufsfrist beginnen, du deine Kenntnis davon bestätigt hast, dass du durch deine Zustimmung dein Widerrufsrecht verlierst, und wir dir eine Bestätigung zur Verfügung gestellt haben.',
      'Abonnements (digitale Dienstleistung): Dein Widerrufsrecht erlischt, wenn wir die Dienstleistung vollständig erbracht haben und du vor Beginn ausdrücklich zugestimmt und deine Kenntnis bestätigt hast, dass dein Widerrufsrecht mit vollständiger Erbringung erlischt.',
      'Ende der Widerrufsbelehrung',
    ] },
    { h: 'Muster-Widerrufsformular' },
    { box: [
      '(Wenn du den Vertrag widerrufen willst, fülle bitte dieses Formular aus und sende es zurück.)',
      'An {name}, {address}, E-Mail: {email}:',
      'Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über die Erbringung der folgenden Dienstleistung / die Bereitstellung der folgenden digitalen Inhalte (*): Clipdrill Pro (Tarif: ______)',
      'Bestellt am (*) ______',
      'Name des/der Verbraucher(s) ______',
      'Anschrift des/der Verbraucher(s) ______',
      'E-Mail-Adresse des Kontos ______',
      'Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier) ______',
      'Datum ______',
      '(*) Unzutreffendes streichen.',
    ] },
    { h: '7. Nutzung' }, 'Dein Zugang ist persönlich. Du darfst ihn nicht mit anderen teilen und die Inhalte nicht kopieren, weiterverkaufen oder automatisiert auslesen. Lehrkräfte sind dafür verantwortlich, dass ihre Klasse den Dienst rechtmäßig nutzt.',
    { h: '8. Verfügbarkeit, Änderungen, Gewährleistung' }, 'Wir halten Clipdrill so gut wie möglich verfügbar, garantieren aber keine ununterbrochene Verfügbarkeit. Wir dürfen Lektionen verbessern und ergänzen, soweit der Kern der Leistung erhalten bleibt (§ 327r BGB). Es gelten die gesetzlichen Gewährleistungsrechte für digitale Produkte (§§ 327 ff. BGB).',
    { h: '9. Haftung' }, 'Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei Verletzung von Leben, Körper oder Gesundheit und nach dem Produkthaftungsgesetz. Bei leichter Fahrlässigkeit haften wir nur für die Verletzung wesentlicher Vertragspflichten und begrenzt auf den vorhersehbaren, vertragstypischen Schaden.',
    { h: '10. Schlussbestimmungen' }, 'Es gilt deutsches Recht unter Ausschluss des UN-Kaufrechts. Bist du Verbraucherin oder Verbraucher, bleiben die zwingenden Verbraucherschutzvorschriften des Staates, in dem du lebst, unberührt.',
  ] },
  en: { title: 'Terms and withdrawal', blocks: [
    'Version: {date}. Translation for information; the German version binds.',
    { h: '1. Scope and provider' }, 'These terms apply to Clipdrill (clipdrill.app), offered by {name}, {address} ("we"). They apply to consumers and to businesses.',
    { h: '2. Service' }, 'Clipdrill is an interactive online course in music production, in a simulator in the browser. Modules 01 and 02 and the Studio are free and need no account. Clipdrill Pro (Lifetime) unlocks every lesson, future lessons and the certificate of completion. The teacher plan unlocks the same for the teacher, and every lesson for the classes they create, for as long as the plan runs. Clipdrill contains no Ableton software and is not affiliated with Ableton AG. You need an up-to-date browser and, for the drills, a keyboard.',
    { h: '3. Contract' }, 'The pricing page is not a binding offer. When you click "Upgrade" and confirm the payment on Stripe\'s payment page, you make an offer. The contract is made when the payment is confirmed and we unlock Pro. The purchase is handled by Link (a Stripe service) as reseller: Link sells you access, issues the invoice and pays the VAT. Link\'s terms also apply to payment, invoice and refund; these terms apply to the use of Clipdrill.',
    { h: '4. Prices and payment' }, 'The prices on the pricing page at the time of the order apply, VAT included. Subscriptions are charged in advance for each period. Payment runs through Stripe.',
    { h: '5. Term and cancellation' },
    { list: [
      'Lifetime: one payment, access for as long as we run Clipdrill. If we shut Clipdrill down, we tell you at least three months in advance.',
      'Teacher plan: one month. It renews by one month at a time until you cancel. You can cancel at any time, with effect at the end of the paid month. When the plan ends, your classes lose the unlocked lessons.',
      'Monthly and annual subscriptions made before 17 December 2026 continue under the terms in force when they were made.',
    ] },
    'You cancel in your account, on the page "Cancel contracts here" (link at the bottom of every page) or by e-mail to {email}. The right to terminate for good cause stays unaffected.',
    { h: '6. Right of withdrawal' },
    { box: [
      'Right of withdrawal',
      'You have the right to withdraw from this contract within fourteen days without giving any reason. The withdrawal period is fourteen days from the day the contract is made.',
      'To exercise the right of withdrawal, you must inform us ({name}, {address}, e-mail: {email}) of your decision to withdraw from this contract by a clear statement (for example an e-mail). You may use the model withdrawal form below, but it is not obligatory. To meet the withdrawal deadline, it is sufficient that you send your notice before the withdrawal period has expired.',
      'Effects of withdrawal',
      'If you withdraw from this contract, we reimburse all payments received from you without undue delay and at the latest within fourteen days from the day we receive your notice of withdrawal. We use the same means of payment you used for the original transaction, unless expressly agreed otherwise; you will not incur any fees for the reimbursement.',
      'If you requested that the service (subscription) begin during the withdrawal period, you pay us an amount in proportion to what has been provided until you inform us of your withdrawal, compared with the full coverage of the contract.',
      'When the right of withdrawal ends',
      'Lifetime (digital content): your right of withdrawal ends once we begin performance, after you expressly agreed that we begin before the withdrawal period ends, confirmed that you know you lose your right of withdrawal by this agreement, and we provided you with a confirmation.',
      'Subscriptions (digital service): your right of withdrawal ends when we have fully provided the service, if before the start you expressly agreed and confirmed that you know the right ends with full performance.',
      'End of the withdrawal information',
    ] },
    { h: 'Model withdrawal form' },
    { box: [
      '(Complete and return this form only if you wish to withdraw from the contract.)',
      'To {name}, {address}, e-mail: {email}:',
      'I/We (*) hereby give notice that I/We (*) withdraw from my/our (*) contract for the provision of the following service / digital content (*): Clipdrill Pro (plan: ______)',
      'Ordered on (*) ______',
      'Name of consumer(s) ______',
      'Address of consumer(s) ______',
      'E-mail address of the account ______',
      'Signature of consumer(s) (only if this form is sent on paper) ______',
      'Date ______',
      '(*) Delete as appropriate.',
    ] },
    { h: '7. Use' }, 'Your access is personal. You may not share it with others, and you may not copy, resell or scrape the content. Teachers are responsible for their class using the service lawfully.',
    { h: '8. Availability, changes, warranty' }, 'We keep Clipdrill available as well as we can but do not guarantee uninterrupted availability. We may improve and extend lessons as long as the core of the service stays (§ 327r BGB). The statutory warranty for digital products applies (§§ 327 ff. BGB).',
    { h: '9. Liability' }, 'We are liable without limit for intent and gross negligence, for injury to life, body or health, and under the Product Liability Act. For slight negligence we are liable only for breach of essential contractual duties, limited to the foreseeable damage typical for the contract.',
    { h: '10. Final provisions' }, 'German law applies, excluding the UN Convention on Contracts for the International Sale of Goods. If you are a consumer, the mandatory consumer protection rules of the country where you live stay unaffected.',
  ] },
  es: { title: 'Condiciones y desistimiento', blocks: [
    'Versión: {date}. Traducción informativa; vincula la versión alemana.',
    { h: '1. Ámbito y proveedor' }, 'Estas condiciones se aplican a Clipdrill (clipdrill.app), ofrecido por {name}, {address} («nosotros»). Se aplican a consumidores y a empresas.',
    { h: '2. Servicio' }, 'Clipdrill es un curso interactivo en línea de producción musical, en un simulador en el navegador. Los módulos 01 y 02 y el Studio son gratuitos y no necesitan cuenta. Clipdrill Pro (Lifetime) desbloquea todas las lecciones, las lecciones futuras y el certificado. El plan para docentes desbloquea lo mismo para el docente y, además, todas las lecciones para las clases que crea, mientras el plan esté activo. Clipdrill no contiene software de Ableton y no tiene relación con Ableton AG. Necesitas un navegador actual y, para los ejercicios, un teclado.',
    { h: '3. Contrato' }, 'La página de precios no es una oferta vinculante. Al pulsar «Upgrade» y confirmar el pago en la página de Stripe, haces una oferta. El contrato se celebra cuando se confirma el pago y desbloqueamos Pro. La compra la gestiona Link (un servicio de Stripe) como revendedor: Link te vende el acceso, emite la factura y paga el IVA. Al pago, la factura y el reembolso se aplican también las condiciones de Link; estas condiciones se aplican al uso de Clipdrill.',
    { h: '4. Precios y pago' }, 'Se aplican los precios de la página de precios en el momento del pedido, IVA incluido. Las suscripciones se cobran por adelantado en cada periodo. El pago se realiza a través de Stripe.',
    { h: '5. Duración y cancelación' },
    { list: [
      'Lifetime: un único pago, acceso mientras operemos Clipdrill. Si cerramos Clipdrill, lo avisamos con al menos tres meses de antelación.',
      'Plan para docentes: un mes. Se renueva mes a mes hasta que canceles. Puedes cancelar en cualquier momento, con efecto al final del mes pagado. Cuando termina el plan, tus clases pierden las lecciones desbloqueadas.',
      'Las suscripciones mensuales y anuales contratadas antes del 17 de diciembre de 2026 continúan con las condiciones vigentes cuando se contrataron.',
    ] },
    'Cancelas en tu cuenta, en la página «Cancelar contratos aquí» (enlace al pie de cada página) o por correo a {email}. El derecho a resolver por causa grave no se ve afectado.',
    { h: '6. Derecho de desistimiento' },
    { box: [
      'Derecho de desistimiento',
      'Tienes derecho a desistir del presente contrato en un plazo de catorce días sin necesidad de justificación. El plazo de desistimiento es de catorce días desde el día de la celebración del contrato.',
      'Para ejercer el derecho de desistimiento, debes notificarnos ({name}, {address}, correo: {email}) tu decisión de desistir del contrato mediante una declaración inequívoca (por ejemplo, un correo electrónico). Puedes usar el modelo de formulario de abajo, aunque su uso no es obligatorio. Para cumplir el plazo, basta con que envíes la comunicación antes de que venza el plazo.',
      'Consecuencias del desistimiento',
      'En caso de desistimiento, te devolveremos todos los pagos recibidos sin demora indebida y, en cualquier caso, a más tardar catorce días a partir de la fecha en que recibamos tu decisión de desistir. Usaremos el mismo medio de pago que empleaste en la transacción inicial, salvo acuerdo expreso en contrario; en ningún caso incurrirás en gastos por este reembolso.',
      'Si solicitaste que el servicio (suscripción) comenzara durante el plazo de desistimiento, nos abonarás un importe proporcional a la parte ya prestada hasta que nos comuniques el desistimiento, en relación con el objeto total del contrato.',
      'Cuándo termina el derecho de desistimiento',
      'Lifetime (contenido digital): tu derecho termina cuando empezamos la ejecución, después de que aceptaras expresamente que empecemos antes de que venza el plazo, confirmaras que sabes que con ello pierdes el derecho de desistimiento, y te diéramos una confirmación.',
      'Suscripciones (servicio digital): tu derecho termina cuando hemos prestado el servicio por completo, si antes del inicio lo aceptaste expresamente y confirmaste que sabes que el derecho termina con la prestación completa.',
      'Fin de la información sobre el desistimiento',
    ] },
    { h: 'Modelo de formulario de desistimiento' },
    { box: [
      '(Solo debes cumplimentar y enviar este formulario si deseas desistir del contrato.)',
      'A {name}, {address}, correo: {email}:',
      'Por la presente le comunico/comunicamos (*) que desisto/desistimos (*) de mi/nuestro (*) contrato de prestación del siguiente servicio / suministro del siguiente contenido digital (*): Clipdrill Pro (plan: ______)',
      'Pedido el (*) ______',
      'Nombre del consumidor o de los consumidores ______',
      'Domicilio del consumidor o de los consumidores ______',
      'Correo electrónico de la cuenta ______',
      'Firma del consumidor o de los consumidores (solo si se envía en papel) ______',
      'Fecha ______',
      '(*) Táchese lo que no proceda.',
    ] },
    { h: '7. Uso' }, 'Tu acceso es personal. No puedes compartirlo ni copiar, revender o extraer automáticamente el contenido. Los profesores son responsables de que su clase use el servicio de forma lícita.',
    { h: '8. Disponibilidad, cambios, garantía' }, 'Mantenemos Clipdrill disponible lo mejor posible, pero no garantizamos una disponibilidad ininterrumpida. Podemos mejorar y ampliar lecciones siempre que se mantenga lo esencial del servicio (§ 327r BGB). Se aplica la garantía legal para productos digitales (§§ 327 y ss. BGB).',
    { h: '9. Responsabilidad' }, 'Respondemos sin límite en caso de dolo y negligencia grave, por daños a la vida, el cuerpo o la salud, y según la ley de responsabilidad por productos. En caso de negligencia leve, solo respondemos por el incumplimiento de obligaciones contractuales esenciales, limitado al daño previsible y típico del contrato.',
    { h: '10. Disposiciones finales' }, 'Se aplica el derecho alemán, excluida la Convención de la ONU sobre la compraventa internacional de mercaderías. Si eres consumidor, las normas imperativas de protección del consumidor del país donde vives no se ven afectadas.',
  ] },
}

const DOCS: Record<DocId, Record<Lang, Doc>> = { imprint: IMPRINT, privacy: PRIVACY, terms: TERMS }
export const legalDoc = (id: DocId, lang: Lang): Doc => f(DOCS[id][lang])
