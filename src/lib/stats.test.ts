import { describe, expect, it } from 'vitest'
import type { Exercise, SetEntry } from '../db/model'
import {
  averageSetRest,
  changesForSession,
  fatigueFactor,
  FIXED_LEVELS,
  heatLevel,
  heatThresholds,
  lastWeeks,
  muscleSets,
  progression,
  regionSets,
  setVolume,
  weekStart,
  weeklySetCounts,
} from './stats'

const ex = (p: Partial<Exercise> & { id: string }): Exercise => ({
  kind: 'dynamic',
  bodyweight: false,
  bodyweightFactor: 0,
  primaryMuscles: ['chest'],
  secondaryMuscles: [],
  createdAt: 0,
  archived: false,
  ...p,
})
let n = 0
const set = (p: Partial<SetEntry> & { exerciseId: string; start: number }): SetEntry => ({
  id: String(n++),
  sessionId: 's1',
  exercisePosition: 1,
  setNumber: 1,
  end: p.start + 30_000,
  reps: 10,
  addedWeightKg: 50,
  deload: false,
  warmup: false,
  ...p,
})

const bench = ex({ id: 'bench', primaryMuscles: ['chest'], secondaryMuscles: ['triceps', 'shoulders'] })
const dips = ex({ id: 'dips', bodyweight: true, bodyweightFactor: 0.96, primaryMuscles: ['chest'], secondaryMuscles: ['triceps'] })
const stretch = ex({ id: 'stretch', kind: 'workout', primaryMuscles: ['hamstrings'] })
const exMap = new Map([bench, dips, stretch].map((e) => [e.id, e]))
const bw = [{ date: '2026-01-01', kg: 80 }]

// Mittwoch, 2. Dezember 2026, 12 Uhr
const WED = new Date('2026-12-02T12:00:00').getTime()

describe('Wochen', () => {
  it('Wochenanfang ist der Montag', () => {
    expect(weekStart(WED)).toBe('2026-11-30')
    expect(weekStart(new Date('2026-12-06T23:30:00').getTime())).toBe('2026-11-30') // Sonntag
    expect(weekStart(new Date('2026-12-07T00:30:00').getTime())).toBe('2026-12-07') // Montag
  })
  it('liefert die letzten Wochen, älteste zuerst', () => {
    expect(lastWeeks(WED, 3)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30'])
  })
})

describe('Wochen-Matrix (ST-08)', () => {
  it('zählt Sätze ohne Aufwärmsätze und Workouts', () => {
    const counts = weeklySetCounts(
      [
        set({ exerciseId: 'bench', start: WED }),
        set({ exerciseId: 'bench', start: WED, warmup: true }),
        set({ exerciseId: 'stretch', start: WED }),
      ],
      exMap,
    )
    expect(counts.get('2026-11-30')).toBe(1)
  })
  it('nutzt feste Stufen bis 8 Trainingswochen, danach Quartile', () => {
    expect(heatThresholds([40, 70, 0])).toEqual([...FIXED_LEVELS])
    const t = heatThresholds([10, 20, 30, 40, 50, 60, 70, 80])
    expect(t).toEqual([1, 30, 50, 70])
    expect(heatLevel(0, t)).toBe(0)
    expect(heatLevel(25, t)).toBe(1)
    expect(heatLevel(80, t)).toBe(4)
  })
})

describe('A.5 Volumen', () => {
  it('rechnet effektive Last × Wdh, ohne Aufwärmsätze', () => {
    expect(setVolume(set({ exerciseId: 'bench', start: 0 }), bench, bw)).toBe(500)
    // Dips: 0,96 · 80 + 20 = 96,8 kg × 10
    expect(setVolume(set({ exerciseId: 'dips', start: 0, addedWeightKg: 20 }), dips, bw)).toBeCloseTo(968)
    expect(setVolume(set({ exerciseId: 'bench', start: 0, warmup: true }), bench, bw)).toBe(0)
  })
})

describe('A.12 Sätze pro Muskelgruppe', () => {
  it('Haupt 1, Neben 0,5, Workouts zählen nicht', () => {
    const m = muscleSets(
      [set({ exerciseId: 'bench', start: 1 }), set({ exerciseId: 'bench', start: 2 }), set({ exerciseId: 'stretch', start: 3 })],
      exMap,
    )
    expect(m.chest).toBe(2)
    expect(m.triceps).toBe(1)
    expect(m.hamstrings).toBe(0)
    expect(regionSets(m).push).toBe(4) // Brust 2 + Trizeps 1 + Schultern 1
  })
})

describe('A.6 Ermüdungsfaktor', () => {
  it('ist 1 am Trainingsanfang und wächst mit Vorbelastung auf denselben Muskeln', () => {
    const s1 = set({ exerciseId: 'bench', start: 1 })
    const s2 = set({ exerciseId: 'bench', start: 2 })
    const s3 = set({ exerciseId: 'dips', start: 3 })
    const list = [s1, s2, s3]
    expect(fatigueFactor(s1, list, exMap)).toBe(1)
    expect(fatigueFactor(s3, list, exMap)).toBeCloseTo(Math.exp(0.002 * 2 + 0.01 * 2))
  })
})

describe('Übungsverlauf und A.11', () => {
  const day = 24 * 3600 * 1000
  const sets = [1, 2, 3, 4].flatMap((i) => [
    set({ sessionId: `s${i}`, exerciseId: 'bench', start: i * day, reps: 10, addedWeightKg: 50 + (i === 4 ? 10 : 0) }),
  ])
  it('ein Punkt pro Training mit bestem e1RM', () => {
    const p = progression(bench, sets, exMap, bw)
    expect(p).toHaveLength(4)
    expect(p[0].best).toBeCloseTo(50 * (1 + 10 / 30))
  })
  it('vergleicht mit dem Mittel der letzten drei Trainings', () => {
    const [c] = changesForSession('s4', sets, exMap, bw, false)
    expect(c.pct).toBeCloseTo(20)
  })
})

describe('Satzpausen', () => {
  it('mittelt Pausen innerhalb einer Übung', () => {
    const r = averageSetRest([
      set({ exerciseId: 'bench', start: 0, end: 30_000 }),
      set({ exerciseId: 'bench', start: 120_000, end: 150_000 }),
      set({ exerciseId: 'bench', start: 210_000, end: 240_000 }),
      set({ exerciseId: 'dips', start: 400_000 }),
    ])
    expect(r.get('bench')).toBe(75)
    expect(r.has('dips')).toBe(false)
  })
})
