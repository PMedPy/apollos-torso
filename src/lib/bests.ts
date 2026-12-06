/**
 * Bestwerte pro Übung (ME-01 bis ME-05, TR-06). Reine Funktionen über Rohdaten.
 */
import type { BodyWeightEntry, Exercise, SetEntry } from '../db/model'
import { dayKey } from './ids'
import { currentBest, effectiveLoad, estimate1RM } from './formulas'

/** Körpergewicht an einem Tag: letzter Eintrag bis einschließlich dieses Tages (KG-03). */
export function bodyWeightOnDay(entries: BodyWeightEntry[], day: string): number {
  let kg = entries[0]?.kg ?? 0
  for (const e of entries) {
    if (e.date <= day) kg = e.kg
    else break
  }
  return kg
}

/** Effektive Last eines Satzes (A.3). entries muss nach Datum sortiert sein. */
export function setLoad(set: Pick<SetEntry, 'addedWeightKg' | 'start'>, ex: Exercise, entries: BodyWeightEntry[]): number {
  const bw = ex.bodyweight ? bodyWeightOnDay(entries, dayKey(set.start)) : 0
  return effectiveLoad(ex.bodyweight ? ex.bodyweightFactor : 0, bw, set.addedWeightKg)
}

export interface Bests {
  /** Allzeit-Bestwert (e1RM in kg bzw. Sekunden bei isometrisch) */
  allTime: number
  /** aktueller Bestwert mit Zerfall (A.4) */
  current: number
  /** für isometrische Übungen: Historie für A.9 */
  holds: { load: number; seconds: number }[]
}

/** Zählt für Bestwerte: keine Aufwärmsätze, keine Deload-Sätze, keine Workouts. */
export function countsForBest(s: SetEntry): boolean {
  return !s.warmup && !s.deload
}

export function computeBests(
  ex: Exercise,
  sets: SetEntry[],
  entries: BodyWeightEntry[],
  now: number,
  tauDays: number,
): Bests {
  const valid = sets.filter(countsForBest)
  if (ex.kind === 'workout') return { allTime: 0, current: 0, holds: [] }
  if (ex.kind === 'isometric') {
    const holds = valid.map((s) => ({ load: setLoad(s, ex, entries), seconds: s.seconds ?? 0 }))
    const values = valid.map((s) => ({ value: s.seconds ?? 0, at: s.start }))
    return { allTime: Math.max(0, ...values.map((v) => v.value)), current: currentBest(values, now, tauDays), holds }
  }
  const values = valid.map((s) => ({ value: estimate1RM(setLoad(s, ex, entries), s.reps ?? 0), at: s.start }))
  return {
    allTime: values.reduce((m, v) => Math.max(m, v.value), 0),
    current: currentBest(values, now, tauDays),
    holds: [],
  }
}
