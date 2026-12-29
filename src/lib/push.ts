/**
 * Pausen-Benachrichtigung bei gesperrtem Handy (PZ-08), Gegenstück zu worker/index.ts.
 * Freiwillig: Ohne Einschalten in den Einstellungen geht keine Anfrage raus.
 * Der Schalter gilt pro Gerät und liegt deshalb im localStorage, nicht im Backup.
 */
const KEY = 'apollos-torso:push'
const TEXT_CACHE = 'apollos-torso-push'

export type PushSupport = 'ok' | 'iosInstall' | 'unsupported'

export function pushSupport(): PushSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok'
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ? 'iosInstall' : 'unsupported'
}

export function pushEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on' && pushSupport() === 'ok' && Notification.permission === 'granted'
  } catch {
    return false
  }
}

const toBase64Url = (data: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

async function subscribe(): Promise<PushSubscription> {
  const registration = await navigator.serviceWorker.ready
  const res = await fetch('/api/push/key')
  if (!res.ok) throw new Error('key')
  const { publicKey } = (await res.json()) as { publicKey: string }
  const existing = await registration.pushManager.getSubscription()
  if (existing) {
    const key = existing.options.applicationServerKey
    if (key && toBase64Url(key) === publicKey) return existing
    await existing.unsubscribe()
  }
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })
}

/** Muss direkt aus einem Tap aufgerufen werden, sonst fragt iOS nicht nach der Erlaubnis. */
export async function enablePush(): Promise<'on' | 'denied' | 'failed'> {
  if ((await Notification.requestPermission()) !== 'granted') return 'denied'
  try {
    // ohne aktiven Service Worker (z.B. Entwicklungsserver) nicht ewig warten
    await Promise.race([subscribe(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 10_000))])
    localStorage.setItem(KEY, 'on')
    return 'on'
  } catch {
    return 'failed'
  }
}

export async function disablePush(): Promise<void> {
  cancelRestPush()
  localStorage.removeItem(KEY)
}

// ── Wecker stellen und löschen ──────────────────────────────────────────────

/**
 * Anfragen laufen nacheinander, und nur der letzte Wunsch zählt. Sonst könnte
 * „löschen“ auf dem Weg ein späteres „stellen“ überholen.
 */
let wanted: { until: number | null } | null = null
let running = false

async function flush() {
  if (running) return
  running = true
  while (wanted) {
    const job = wanted
    wanted = null
    try {
      const registration = await navigator.serviceWorker.ready
      const endpoint = (await registration.pushManager.getSubscription())?.endpoint
      const delaySec = job.until === null ? 0 : (job.until - Date.now()) / 1000
      if (!endpoint || (job.until !== null && delaySec <= 0)) continue
      await fetch('/api/push/rest', {
        method: job.until === null ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(job.until === null ? { endpoint } : { endpoint, delaySec }),
        keepalive: true, // kommt auch an, wenn das Handy sofort gesperrt wird
      })
    } catch {
      /* offline: Ton und Vibration bei offener App bleiben */
    }
  }
  running = false
}

export function scheduleRestPush(delaySec: number) {
  if (!pushEnabled()) return
  wanted = { until: Date.now() + delaySec * 1000 }
  void flush()
}

export function cancelRestPush() {
  if (!pushEnabled()) return
  wanted = { until: null }
  void flush()
}

/** Entfernt eine noch sichtbare Pausenmeldung. */
export async function clearRestNotification(): Promise<void> {
  if (!pushEnabled()) return
  const registration = await navigator.serviceWorker.getRegistration()
  for (const n of (await registration?.getNotifications({ tag: 'rest' })) ?? []) n.close()
}

/** Text der Meldung für den Service Worker ablegen (public/push-sw.js). */
export async function setPushText(text: { title: string; body: string }): Promise<void> {
  try {
    await (await caches.open(TEXT_CACHE)).put('/push-text', new Response(JSON.stringify(text)))
  } catch {
    /* kein Cache: der Service Worker nutzt den deutschen Standardtext */
  }
}
