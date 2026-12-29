import { useEffect, useRef } from 'react'
import type { LiveState } from './live'
import { cancelRestPush, clearRestNotification, scheduleRestPush } from './push'

/** Zeitpunkt, zu dem die laufende Pause abläuft; null = keine Pause oder offene Stoppuhr. */
export function restEndsAt(live: LiveState | null): number | null {
  if (!live || live.setStartedAt !== null || !live.restStartedAt || !live.restTargetSec) return null
  return live.restStartedAt + live.restTargetSec * 1000
}

/**
 * Alarm zum Pausenende (PZ-05, PZ-08), egal welche Seite der App offen ist:
 * Ton und Vibration bei offener App, sonst die Push-Benachrichtigung.
 */
export function useRestAlarm(live: LiveState | null) {
  const endsAt = restEndsAt(live)
  const armed = useRef(false)

  useEffect(() => {
    const ms = endsAt === null ? 0 : endsAt - Date.now()
    if (endsAt === null || ms <= 0) {
      if (armed.current) cancelRestPush()
      armed.current = false
      // nächster Satz läuft: eine alte Meldung ist erledigt
      if (endsAt === null) void clearRestNotification()
      return
    }
    armed.current = true
    scheduleRestPush(ms / 1000)
    const id = window.setTimeout(() => {
      armed.current = false
      // Nach dem Entsperren holt der Browser den Timer verspätet nach: dann nicht mehr piepen.
      if (document.visibilityState !== 'visible' || Date.now() > endsAt + 5000) return
      navigator.vibrate?.([200, 100, 200])
      beep()
    }, ms)
    return () => window.clearTimeout(id)
  }, [endsAt])
}

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.4)
    osc.onended = () => void ctx.close()
  } catch {
    /* kein Ton möglich */
  }
}
