/**
 * Bubble-Dropdown (DS-05): Anordnung und Bewegung. Reine Funktionen, Einheiten px und Sekunden.
 */
export interface Point {
  x: number
  y: number
}
export interface Bubble extends Point {
  vx: number
  vy: number
}

const EDGE = 8

/**
 * Plätze der Bubbles im Halbkreis um den Ursprungsbutton, von links nach rechts sortiert.
 * Der Bogen öffnet sich nach oben, bei zu wenig Platz nach unten, und bleibt im Bild.
 */
export function arcLayout(n: number, origin: Point, view: { width: number; height: number }, size: number): Point[] {
  const half = size / 2 + EDGE
  const step = Math.PI / Math.max(1, n - 1)
  // Radius so groß, dass sich Nachbarn nicht berühren, aber höchstens so breit wie der Bildschirm
  const wanted = n > 1 ? (size + 10) / (2 * Math.sin(step / 2)) : size * 1.5
  const radius = Math.min(Math.max(wanted, size * 1.5), view.width / 2 - half)
  const cx = Math.min(Math.max(origin.x, radius + half), view.width - radius - half)
  const cy = Math.min(Math.max(origin.y, half), view.height - half)
  const up = cy - radius >= half
  return Array.from({ length: n }, (_, i) => {
    const a = n > 1 ? Math.PI - i * step : Math.PI / 2
    return { x: cx + radius * Math.cos(a), y: cy + (up ? -1 : 1) * radius * Math.sin(a) }
  })
}

/** Anziehung zum eigenen Platz (1/s²) und Dämpfung (1/s): leicht unterdämpft, schwingt einmal nach. */
const PULL = 170
const DAMPING = 17
/** Abstoßung, solange sich zwei Bubbles überlappen */
const PUSH = 900

/** Ein Zeitschritt. Die gezogene Bubble (`held`) folgt dem Finger und schiebt die anderen weg. */
export function stepBubbles(bubbles: Bubble[], homes: Point[], held: number | null, dt: number, size: number): Bubble[] {
  const h = Math.min(dt, 1 / 30)
  return bubbles.map((b, i) => {
    if (i === held) return { ...b, vx: 0, vy: 0 }
    let ax = PULL * (homes[i].x - b.x) - DAMPING * b.vx
    let ay = PULL * (homes[i].y - b.y) - DAMPING * b.vy
    bubbles.forEach((o, j) => {
      if (j === i) return
      const dx = b.x - o.x
      const dy = b.y - o.y
      const d = Math.hypot(dx, dy)
      if (d >= size || d < 1e-6) return
      const f = PUSH * (1 - d / size) * (size / d)
      ax += f * (dx / size) * 10
      ay += f * (dy / size) * 10
    })
    const vx = b.vx + ax * h
    const vy = b.vy + ay * h
    return { x: b.x + vx * h, y: b.y + vy * h, vx, vy }
  })
}

export function isSettled(bubbles: Bubble[], homes: Point[]): boolean {
  return bubbles.every((b, i) => Math.hypot(b.x - homes[i].x, b.y - homes[i].y) < 0.5 && Math.hypot(b.vx, b.vy) < 2)
}
