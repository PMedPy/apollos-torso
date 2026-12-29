/*
 * Teil des Service Workers: Pausen-Benachrichtigung (PZ-08).
 * Die Push-Nachricht ist leer. Titel und Text hat die App vorher auf dem Gerät
 * abgelegt (src/lib/push.ts), sie verlassen das Handy also nie.
 */
const TEXT_CACHE = 'apollos-torso-push'
const TAG = 'rest'

async function restText() {
  try {
    const res = await (await caches.open(TEXT_CACHE)).match('/push-text')
    if (res) return await res.json()
  } catch {
    /* Standardtext */
  }
  return { title: 'Pause vorbei', body: 'Zeit für den nächsten Satz.' }
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window' })
      const visible = windows.some((c) => c.visibilityState === 'visible')
      // App offen: sie piept und vibriert selbst. iOS verlangt trotzdem immer eine Meldung.
      const mustShow = /iphone|ipad|ipod|macintosh.*safari/i.test(self.navigator.userAgent)
      if (visible && !mustShow) return
      const { title, body } = await restText()
      await self.registration.showNotification(title, {
        body,
        tag: TAG,
        renotify: true,
        icon: '/icons/icon-192.png',
        vibrate: [200, 100, 200],
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (open) await open.focus()
      else await self.clients.openWindow('/')
    })(),
  )
})
