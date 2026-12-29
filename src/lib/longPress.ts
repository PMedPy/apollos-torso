import { useCallback, useEffect, useRef } from 'react'

/** Langes Drücken (Standard 650 ms); Bewegen oder Loslassen bricht ab. */
export function useLongPress(action: () => void, ms = 650) {
  const timer = useRef<number | undefined>(undefined)
  const stop = useCallback(() => window.clearTimeout(timer.current), [])
  useEffect(() => stop, [stop])
  return {
    onPointerDown: () => {
      stop()
      timer.current = window.setTimeout(action, ms)
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }
}
