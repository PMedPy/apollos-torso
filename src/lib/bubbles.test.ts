import { describe, expect, it } from 'vitest'
import { arcLayout, isSettled, stepBubbles, type Bubble } from './bubbles'

const SIZE = 60
const still = (p: { x: number; y: number }): Bubble => ({ ...p, vx: 0, vy: 0 })
const run = (b: Bubble[], homes: { x: number; y: number }[], seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) b = stepBubbles(b, homes, null, 1 / 60, SIZE)
  return b
}

describe('Bubble-Dropdown', () => {
  it.each([
    [320, 40, 400], [320, 300, 60], [360, 180, 600], [430, 420, 700], [1200, 600, 20],
  ])('alle Bubbles liegen im Bild und überlappen nicht (Breite %i, Ursprung %i/%i)', (width, x, y) => {
    const p = arcLayout(6, { x, y }, { width, height: 800 }, SIZE)
    p.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(SIZE / 2)
      expect(a.x).toBeLessThanOrEqual(width - SIZE / 2)
      expect(a.y).toBeGreaterThanOrEqual(SIZE / 2)
      p.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(SIZE))
    })
    expect([...p].sort((a, b) => a.x - b.x)).toEqual(p)
  })

  it('aus dem Ursprung aufgeploppt findet jede Bubble in unter 2 s ihren Platz', () => {
    const origin = { x: 180, y: 600 }
    const homes = arcLayout(6, origin, { width: 360, height: 800 }, SIZE)
    const end = run(homes.map((h) => still({ x: origin.x + (h.x - origin.x) * 0.1, y: origin.y + (h.y - origin.y) * 0.1 })), homes, 2)
    expect(isSettled(end, homes)).toBe(true)
  })

  it('weggezogen und losgelassen kommt sie zurück', () => {
    const homes = arcLayout(6, { x: 180, y: 600 }, { width: 360, height: 800 }, SIZE)
    const b = homes.map(still)
    b[2] = still({ x: 20, y: 100 })
    expect(isSettled(run(b, homes, 2), homes)).toBe(true)
  })

  it('die gehaltene Bubble bleibt am Finger und schiebt Nachbarn weg', () => {
    const homes = [{ x: 100, y: 100 }, { x: 170, y: 100 }]
    let b = [still({ x: 140, y: 100 }), still(homes[1])]
    for (let i = 0; i < 60; i++) b = stepBubbles(b, homes, 0, 1 / 60, SIZE)
    expect(b[0]).toMatchObject({ x: 140, y: 100 })
    expect(b[1].x).toBeGreaterThan(175)
  })
})
