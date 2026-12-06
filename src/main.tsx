import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './i18n'
import './styles/tokens.css'
import './index.css'
import Root from './App.tsx'

// Service Worker: macht die App offline-fähig (RB-03). Beim Zurückkehren in die App
// und stündlich wird aktiv nach einer neuen Version gesucht; sie lädt dann automatisch.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    const check = () => {
      if (navigator.onLine) void registration.update()
    }
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    window.setInterval(check, 60 * 60 * 1000)
  },
})

// Beständigen Speicher anfragen, damit der Browser die Daten nicht bei Platzmangel löscht.
void navigator.storage?.persist?.()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
