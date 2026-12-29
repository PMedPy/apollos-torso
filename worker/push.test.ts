import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { RestTimer, VapidStore } from './index.ts'
import { generateVapidKeys, isDelay, isPushEndpoint, vapidHeader } from './push.ts'
import type { Context, DurableState, Env } from './types.ts'

const FCM = 'https://fcm.googleapis.com/fcm/send/abc:123'
const APP = 'https://apollos-torso.example.workers.dev'

const decode = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

describe('Prüfung der Eingaben', () => {
  it('lässt nur echte Push-Dienste zu', () => {
    expect(isPushEndpoint(FCM)).toBe(true)
    expect(isPushEndpoint('https://web.push.apple.com/QOx')).toBe(true)
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true)
    for (const bad of [
      'http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x',
      'https://evilpush.apple.com/x', 'https://a@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', '', null, 5,
    ]) expect(isPushEndpoint(bad), String(bad)).toBe(false)
  })
  it('begrenzt die Dauer', () => {
    expect(isDelay(90)).toBe(true)
    for (const bad of [0, -1, 3601, Number.NaN, '90', undefined]) expect(isDelay(bad)).toBe(false)
  })
})

describe('VAPID-Signatur', () => {
  it('ist mit dem öffentlichen Schlüssel prüfbar und nennt den richtigen Empfänger', async () => {
    const keys = await generateVapidKeys()
    const now = Date.UTC(2026, 11, 29)
    const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(await vapidHeader(FCM, APP, keys, now))!
    expect(k).toBe(keys.publicKey)
    expect(decode(k)).toHaveLength(65)
    const [h, p, sig] = t.split('.')
    const claims = JSON.parse(new TextDecoder().decode(decode(p)))
    expect(claims).toEqual({ aud: 'https://fcm.googleapis.com', exp: now / 1000 + 12 * 3600, sub: APP })
    const pub = await crypto.subtle.importKey('raw', decode(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    expect(
      await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, decode(sig), new TextEncoder().encode(`${h}.${p}`)),
    ).toBe(true)
  })
})

/** Nachbau der Durable-Object-Umgebung im Speicher. */
function fakeCloudflare() {
  interface Entry {
    obj: { fetch(r: Request): Promise<Response>; alarm?(): Promise<void> }
    data: Map<string, unknown>
    alarm: number | null
  }
  const objects = new Map<string, Entry>()
  const ns = (Cls: new (s: DurableState) => { fetch(r: Request): Promise<Response> }) => ({
    idFromName: (n: string) => n,
    get: (id: unknown) => ({
      fetch: (url: string, init?: RequestInit) => {
        let e = objects.get(id as string)
        if (!e) {
          const data = new Map<string, unknown>()
          const entry = { data, alarm: null } as unknown as Entry
          entry.obj = new Cls({
            exports,
            blockConcurrencyWhile: (fn) => fn(),
            storage: {
              get: async <T,>(k: string) => data.get(k) as T | undefined,
              put: async (k, v) => void data.set(k, v),
              deleteAll: async () => data.clear(),
              getAlarm: async () => entry.alarm,
              setAlarm: async (at) => void (entry.alarm = at),
              deleteAlarm: async () => void (entry.alarm = null),
            },
          })
          objects.set(id as string, entry)
          e = entry
        }
        return e.obj.fetch(new Request(url, init))
      },
    }),
  })
  const exports: Context['exports'] = { RestTimer: ns(RestTimer), VapidStore: ns(VapidStore) }
  const env: Env = { ASSETS: { fetch: async () => new Response('app') } }
  const call = (path: string, method = 'GET', body?: unknown, origin: string | null = APP) =>
    worker.fetch(
      new Request(APP + path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: origin ? { Origin: origin } : {} }),
      env,
      { exports },
    )
  const timer = () => [...objects].find(([id]) => id.startsWith('timer:'))?.[1]
  const ring = async () => {
    const t = timer()!
    t.alarm = null
    await t.obj.alarm!()
  }
  return { call, timer, ring }
}

describe('Pausen-Wecker', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('stellt, klingelt genau einmal und vergisst danach alles', async () => {
    const cf = fakeCloudflare()
    const push = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 201 }))
    vi.stubGlobal('fetch', push)
    const before = Date.now()
    expect((await cf.call('/api/push/rest', 'POST', { endpoint: FCM, delaySec: 90 })).status).toBe(200)
    expect(cf.timer()!.alarm! - before).toBeGreaterThanOrEqual(90_000)
    expect(cf.timer()!.alarm! - before).toBeLessThan(91_000)
    await cf.ring()
    expect(push).toHaveBeenCalledTimes(1)
    expect(push.mock.calls[0][0]).toBe(FCM)
    expect(push.mock.calls[0][1].body).toBeUndefined()
    expect(cf.timer()!.data.size).toBe(0)
  })

  it('neue Pause ersetzt den alten Wecker, Löschen entfernt ihn', async () => {
    const cf = fakeCloudflare()
    await cf.call('/api/push/rest', 'POST', { endpoint: FCM, delaySec: 60 })
    const first = cf.timer()!.alarm!
    await cf.call('/api/push/rest', 'POST', { endpoint: FCM, delaySec: 120 })
    expect(cf.timer()!.alarm!).toBeGreaterThan(first + 50_000)
    await cf.call('/api/push/rest', 'DELETE', { endpoint: FCM })
    expect(cf.timer()!.alarm).toBeNull()
    expect(cf.timer()!.data.size).toBe(0)
  })

  it('ein Fehler des Push-Dienstes wirft nicht (sonst würde Cloudflare wiederholen)', async () => {
    const cf = fakeCloudflare()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', async () => { throw new Error('offline') })
    await cf.call('/api/push/rest', 'POST', { endpoint: FCM, delaySec: 60 })
    await expect(cf.ring()).resolves.toBeUndefined()
  })

  it('weist fremde Seiten, falsche Adressen und falsche Dauern ab', async () => {
    const cf = fakeCloudflare()
    const ok = { endpoint: FCM, delaySec: 60 }
    expect((await cf.call('/api/push/rest', 'POST', ok, 'https://evil.example')).status).toBe(403)
    expect((await cf.call('/api/push/rest', 'POST', ok, null)).status).toBe(403)
    expect((await cf.call('/api/push/rest', 'POST', { ...ok, endpoint: 'https://evil.example' })).status).toBe(400)
    expect((await cf.call('/api/push/rest', 'POST', { ...ok, delaySec: 99999 })).status).toBe(400)
    expect(cf.timer()).toBeUndefined()
  })

  it('der Schlüssel bleibt gleich, der private Teil verlässt den Server nicht', async () => {
    const cf = fakeCloudflare()
    const a = await (await cf.call('/api/push/key')).json()
    const b = await (await cf.call('/api/push/key')).json()
    expect(a).toEqual(b)
    expect(Object.keys(a)).toEqual(['publicKey'])
  })

  it('alles außerhalb von /api/ ist die App', async () => {
    const cf = fakeCloudflare()
    expect(await (await cf.call('/')).text()).toBe('app')
    expect((await cf.call('/api/anderes')).status).toBe(404)
  })
})
