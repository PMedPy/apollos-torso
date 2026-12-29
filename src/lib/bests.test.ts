import { describe, expect, it } from 'vitest'
import type { Exercise, SetEntry } from '../db/model'
import { computeBests, recentSets } from './bests'

const DAY = 24 * 3600 * 1000
const bench: Exercise = {
  id: 'bench', kind: 'dynamic', bodyweight: false, bodyweightFactor: 0,
  primaryMuscles: ['chest'], secondaryMuscles: [], createdAt: 0, archived: false,
}
const plank: Exercise = { ...bench, id: 'plank', kind: 'isometric' }

let n = 0
/** Satz im Training `session` an Tag `day`; 30 Wdh, damit e1RM = 2 × Gewicht. */
const set = (session: string, day: number, kg: number, p: Partial<SetEntry> = {}): SetEntry => ({
  id: String(n++), sessionId: session, exerciseId: 'bench', exercisePosition: 1, setNumber: 1,
  start: day * DAY + n * 1000, end: day * DAY + n * 1000 + 500,
  reps: 30, addedWeightKg: kg, deload: false, warmup: false, ...p,
})
const best = (sets: SetEntry[], open?: string) => computeBests(bench, sets, [], open)

describe('A.4 Bestwert der letzten 5 Ausführungen', () => {
  it('nimmt das Maximum der letzten 5, ältere zählen nur noch für den Allzeit-Bestwert', () => {
    const sets = [100, 60, 70, 65, 62, 61].map((kg, i) => set(`s${i}`, i, kg))
    const b = best(sets)
    expect(b.current).toBeCloseTo(140)
    expect(b.allTime).toBeCloseTo(200)
  })

  it('eine schwache Woche drückt den Bestwert nicht', () => {
    const strong = [set('a', 0, 80), set('b', 3, 82)]
    const before = best(strong).current
    expect(best([...strong, set('c', 7, 60), set('d', 10, 55)]).current).toBe(before)
  })

  it('auch eine lange Pause ändert den Bestwert nicht', () => {
    expect(best([set('a', 0, 80), set('b', 200, 50)]).current).toBeCloseTo(160)
  })

  it('Übung nur zum Aufwärmen: kein Einfluss auf den Wert und kein Platz im Fenster', () => {
    const main = [80, 70, 70, 70, 70].map((kg, i) => set(`m${i}`, i, kg))
    const warm = [10, 11, 12].map((d) => set(`w${d}`, d, 200, { warmup: true }))
    expect(best([...main, ...warm]).current).toBeCloseTo(160)
    expect(best([...main, ...warm]).allTime).toBeCloseTo(160)
  })

  it('Aufwärmsätze in einem gemischten Block zählen nicht, die Arbeitssätze schon', () => {
    expect(best([set('a', 0, 100, { warmup: true }), set('a', 0, 70)]).current).toBeCloseTo(140)
  })

  it('Deload-Sätze zählen nicht', () => {
    expect(best([set('a', 0, 70), set('b', 1, 90, { deload: true })]).current).toBeCloseTo(140)
  })

  it('zweimal im selben Training sind zwei Ausführungen', () => {
    const sets = [
      set('a', 0, 100),
      set('b', 1, 60, { exercisePosition: 1 }),
      set('b', 1, 61, { exercisePosition: 4 }),
      set('c', 2, 62, { exercisePosition: 1 }),
      set('c', 2, 63, { exercisePosition: 3 }),
      set('c', 2, 64, { exercisePosition: 5 }),
    ]
    expect(best(sets).current).toBeCloseTo(128) // 100 kg ist die sechstletzte
  })

  it('mehrere Sätze einer Ausführung belegen nur einen Platz', () => {
    const sets = [set('a', 0, 90), ...[1, 2, 3, 4].flatMap((d) => [set(`s${d}`, d, 60), set(`s${d}`, d, 60), set(`s${d}`, d, 60)])]
    expect(best(sets).current).toBeCloseTo(180)
  })

  it('im laufenden Training verdrängt der erste Satz nicht die älteste Ausführung', () => {
    const sets = [90, 60, 60, 60, 60].map((kg, i) => set(`s${i}`, i, kg))
    const today = set('heute', 9, 50)
    expect(best([...sets, today], 'heute').current).toBeCloseTo(180)
    // nach dem Training rutscht das Fenster weiter
    expect(best([...sets, today]).current).toBeCloseTo(120)
  })

  it('ein neuer Bestwert im laufenden Training zählt sofort', () => {
    expect(best([set('a', 0, 60), set('heute', 1, 70)], 'heute').current).toBeCloseTo(140)
  })

  it('ohne Sätze 0, Reihenfolge der Eingabe egal', () => {
    expect(best([]).current).toBe(0)
    const sets = [100, 60, 70, 65, 62, 61].map((kg, i) => set(`s${i}`, i, kg))
    expect(best([...sets].reverse()).current).toBe(best(sets).current)
    expect(recentSets(sets)).toHaveLength(5)
  })

  it('isometrisch: Haltezeiten kommen aus demselben Fenster', () => {
    const sets = [90, 40, 45, 50, 42, 41].map((sec, i) => set(`s${i}`, i, 0, { exerciseId: 'plank', reps: undefined, seconds: sec }))
    const b = computeBests(plank, sets, [])
    expect(b.current).toBe(50)
    expect(b.allTime).toBe(90)
    expect(b.holds).toHaveLength(5)
  })

  it('Workouts haben keinen Bestwert', () => {
    expect(computeBests({ ...bench, kind: 'workout' }, [set('a', 0, 50)], []).allTime).toBe(0)
  })
})
