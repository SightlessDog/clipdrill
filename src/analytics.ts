// Capture routes when actions happen, even if the analytics script loads later.
type Payload = Record<string, unknown>
type Umami = { track: (event: (p: Payload) => Payload) => void }
const { VITE_UMAMI_SRC: SRC, VITE_UMAMI_ID: ID, DEV } = import.meta.env
let enabled = !!(SRC && ID && !DEV)
let client: Umami | undefined
const queue: Payload[] = []

function send(name?: string, landing = false) {
  if (!enabled) return
  const path = (location.hash.slice(1) || '/').split('?')[0].replace(/^\/(beat|join|teach\/watch)\/.*/, '/$1')
  const url = new URL(location.origin)
  url.pathname = path
  if (landing) new URLSearchParams(location.search).forEach((value, key) => {
    if (/^utm_(source|medium|campaign|content|term)$/.test(key)) url.searchParams.set(key, value)
  })
  const event = { url: url.href, ...(name && { name }) }
  if (client) client.track(p => ({ ...p, ...event }))
  else if (queue.length < 100) queue.push(event)
}

export const track = (event: string) => send(event)

if (enabled) {
  send(undefined, true)
  addEventListener('hashchange', () => send())
  const s = document.createElement('script')
  s.defer = true
  s.src = SRC
  s.dataset.websiteId = ID
  s.dataset.autoTrack = 'false'
  s.onload = () => {
    client = (window as unknown as { umami?: Umami }).umami
    for (const event of queue.splice(0)) client?.track(p => ({ ...p, ...event }))
  }
  s.onerror = () => { enabled = false; queue.length = 0 }
  document.head.append(s)
}
