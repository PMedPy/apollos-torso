/** Ab dieser Strecke verkleinert der Wisch das Notizfeld (TB-03): bewusst großzügig. */
export const SWIPE_CLOSE_PX = 140
/** Ein schneller Wisch darf kürzer sein. */
export const FLICK_MIN_PX = 80
export const FLICK_PX_PER_MS = 0.7

/** Entscheidet beim Loslassen, ob ein Wisch (Richtung egal) das Feld verkleinert oder nur verschiebt. */
export function swipeCloses(dx: number, dy: number, ms: number): boolean {
  const way = Math.hypot(dx, dy)
  if (way >= SWIPE_CLOSE_PX) return true
  return way >= FLICK_MIN_PX && way / Math.max(ms, 1) >= FLICK_PX_PER_MS
}

/** Höchstens so viel der Fläche darf nach dem Verschieben aus dem Bild ragen. */
const MAX_OUTSIDE = 0.3

/**
 * Begrenzt die Verschiebung entlang einer Achse, damit die Fläche greifbar bleibt.
 * @param start Abstand der unverschobenen Fläche vom Rand
 */
export function clampOffset(offset: number, start: number, size: number, screen: number): number {
  const out = size * MAX_OUTSIDE
  return Math.min(screen - size + out - start, Math.max(-out - start, offset))
}
