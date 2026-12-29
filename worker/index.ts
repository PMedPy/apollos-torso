/**
 * Pausen-Wecker (PZ-08). Einziger Server-Teil der App.
 *
 * Liegt ein Handy gesperrt in der Tasche, hält das Betriebssystem die App an.
 * Deshalb stellt die App beim Start einer Pause hier einen Wecker, und der
 * Worker schickt zum Ende eine Push-Nachricht.
 *
 * Gespeichert wird nur bis zum Klingeln: die Push-Adresse des Geräts. Keine
 * Übungen, keine Gewichte, keine Namen (RB-02, NF-03).
 *
 *   GET    /api/push/key    öffentlicher Schlüssel für die Anmeldung
 *   POST   /api/push/rest   { endpoint, delaySec }  Wecker stellen (ersetzt den alten)
 *   DELETE /api/push/rest   { endpoint }            Wecker löschen
 */
import { base64Url, generateVapidKeys, isDelay, isPushEndpoint, sendPush, type VapidKeys } from './push.ts'
import type { Context, DurableState, Env } from './types.ts'

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)

    if (url.pathname === '/api/push/key' && request.method === 'GET') {
      const keys = await loadKeys(ctx.exports)
      return json({ publicKey: keys.publicKey })
    }

    if (url.pathname === '/api/push/rest' && (request.method === 'POST' || request.method === 'DELETE')) {
      // Nur die App selbst, keine fremden Webseiten
      if (request.headers.get('Origin') !== url.origin) return json({ error: 'origin' }, 403)
      const body = (await request.json().catch(() => null)) as { endpoint?: unknown; delaySec?: unknown } | null
      if (!isPushEndpoint(body?.endpoint)) return json({ error: 'endpoint' }, 400)
      const setting = request.method === 'POST'
      if (setting && !isDelay(body.delaySec)) return json({ error: 'delaySec' }, 400)

      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.endpoint))
      const timers = ctx.exports.RestTimer
      return timers.get(timers.idFromName(`timer:${base64Url(hash)}`)).fetch('https://timer/', {
        method: request.method,
        body: setting ? JSON.stringify({ endpoint: body.endpoint, delaySec: body.delaySec, origin: url.origin }) : undefined,
      })
    }
    return json({ error: 'notFound' }, 404)
  },
}

async function loadKeys(exports: Context['exports']): Promise<VapidKeys> {
  const ns = exports.VapidStore
  return (await ns.get(ns.idFromName('vapid')).fetch('https://vapid/')).json() as Promise<VapidKeys>
}

/** Erzeugt das Schlüsselpaar beim ersten Aufruf selbst; es muss nirgends eingetragen werden. */
export class VapidStore {
  private state: DurableState
  constructor(state: DurableState) {
    this.state = state
  }
  async fetch(): Promise<Response> {
    const keys = await this.state.blockConcurrencyWhile(async () => {
      const stored = await this.state.storage.get<VapidKeys>('keys')
      if (stored) return stored
      const fresh = await generateVapidKeys()
      await this.state.storage.put('keys', fresh)
      return fresh
    })
    return json(keys)
  }
}

interface Job {
  endpoint: string
  origin: string
}

/** Ein Wecker pro Gerät. */
export class RestTimer {
  private state: DurableState
  constructor(state: DurableState) {
    this.state = state
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method === 'DELETE') {
      await this.clear()
      return json({ ok: true })
    }
    const { endpoint, origin, delaySec } = (await request.json()) as Job & { delaySec: number }
    await this.state.storage.put<Job>('job', { endpoint, origin })
    await this.state.storage.setAlarm(Date.now() + delaySec * 1000)
    return json({ ok: true })
  }

  async alarm(): Promise<void> {
    const job = await this.state.storage.get<Job>('job')
    if (!job) return
    try {
      const keys = await loadKeys(this.state.exports)
      const status = await sendPush(job.endpoint, job.origin, keys)
      // Host statt ganzer Adresse: die Adresse ist geheim und gehört nicht ins Log
      if (status >= 400) console.warn(`Push abgelehnt: ${status} von ${new URL(job.endpoint).host}`)
    } catch (e) {
      console.warn(`Push fehlgeschlagen: ${(e as Error).message}`)
    }
    // Kein zweiter Versuch: eine verspätete Pausenmeldung hilft niemandem.
    // Nur löschen, wenn inzwischen kein neuer Wecker gestellt wurde.
    if ((await this.state.storage.getAlarm()) === null) await this.clear()
  }

  private async clear() {
    await this.state.storage.deleteAlarm()
    await this.state.storage.deleteAll()
  }
}
