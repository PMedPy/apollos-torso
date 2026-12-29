/**
 * Web Push ohne Inhalt: Der Server schickt nur „jetzt klingeln“, den Text kennt
 * allein das Handy. Deshalb braucht es keine Payload-Verschlüsselung, nur die
 * VAPID-Signatur (RFC 8292).
 */

/** Längste erlaubte Pause; entspricht der Grenze der eigenen Pausenzeit in der App. */
export const MAX_DELAY_SEC = 3600

/** Nur echte Push-Dienste, damit der Worker nicht als offener Proxy taugt. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Android
  /^([a-z0-9-]+\.)*push\.apple\.com$/, // iOS, Safari
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)*notify\.windows\.com$/, // Edge
]

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.port === '' && !url.username && !url.password && PUSH_HOSTS.some((h) => h.test(url.hostname))
  } catch {
    return false
  }
}

export function isDelay(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= MAX_DELAY_SEC
}

export function base64Url(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export interface VapidKeys {
  privateJwk: JsonWebKey
  /** unkomprimierter Punkt, base64url – applicationServerKey für den Browser */
  publicKey: string
}

export async function generateVapidKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair
  return {
    privateJwk: (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey,
    publicKey: base64Url((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer),
  }
}

/** Authorization-Header nach RFC 8292. `subject` ist die Adresse der App selbst. */
export async function vapidHeader(endpoint: string, subject: string, keys: VapidKeys, nowMs: number): Promise<string> {
  const text = new TextEncoder()
  const part = (o: object) => base64Url(text.encode(JSON.stringify(o)))
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(nowMs / 1000) + 12 * 3600,
    sub: subject,
  })}`
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(unsigned))
  return `vapid t=${unsigned}.${base64Url(signature)}, k=${keys.publicKey}`
}

export async function sendPush(endpoint: string, subject: string, keys: VapidKeys, nowMs = Date.now()): Promise<number> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidHeader(endpoint, subject, keys, nowMs),
      // Nach zwei Minuten ist die Meldung wertlos und wird verworfen.
      TTL: '120',
      Urgency: 'high',
      'Content-Length': '0',
    },
  })
  return res.status
}
