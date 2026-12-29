/**
 * Bestwerte pro Übung (ME-01 bis ME-05, TR-06). Reine Funktionen über Rohdaten.
 */
import type { BodyWeightEntry, Exercise, SetEntry } from '../db/model'
import { dayKey } from './ids'
import { effectiveLoad, estimate1RM } from './formulas'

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

/** So viele letzte Ausführungen einer Übung bestimmen den Bestwert (A.4). */
export const BEST_WINDOW = 5

/** Zählt für Bestwerte: keine Aufwärmsätze und keine Deload-Sätze. */
export function countsForBest(s: SetEntry): boolean {
  return !s.warmup && !s.deload
}

/**
 * A.4 – Sätze der letzten n Ausführungen einer Übung.
 *
 * Eine Ausführung ist ein zusammenhängender Block von Sätzen dieser Übung
 * (gleiches Training, gleiche Übungsposition). Kommt die Übung in einem Training
 * zweimal vor, sind das zwei Ausführungen. Blöcke, die nur aus Aufwärm- oder
 * Deload-Sätzen bestehen, belegen keinen Platz im Fenster.
 *
 * Die laufende Ausführung (letzter Block im offenen Training) zählt zusätzlich
 * zu den n abgeschlossenen. Sonst würde schon ihr erster Satz die älteste
 * Ausführung verdrängen und das Ziel könnte mitten im Training sinken.
 *
 * @param sets Sätze EINER Übung
 */
export function recentSets(sets: SetEntry[], openSessionId?: string, n = BEST_WINDOW): SetEntry[] {
  const blocks = new Map<string, SetEntry[]>()
  for (const s of sets) {
    if (!countsForBest(s)) continue
    const key = `${s.sessionId}/${s.exercisePosition}`
    const block = blocks.get(key)
    if (block) block.push(s)
    else blocks.set(key, [s])
  }
  const startOf = (b: SetEntry[]) => Math.min(...b.map((s) => s.start))
  const sorted = [...blocks.values()].sort((a, b) => startOf(b) - startOf(a))
  const running = openSessionId !== undefined && sorted[0]?.[0].sessionId === openSessionId
  return sorted.slice(0, running ? n + 1 : n).flat()
}

export interface Bests {
  /** Allzeit-Bestwert (e1RM in kg bzw. Sekunden bei isometrisch) */
  allTime: number
  /** aktueller Bestwert: Maximum der letzten 5 Ausführungen (A.4) */
  current: number
  /** für isometrische Übungen: Haltezeiten der letzten 5 Ausführungen für A.9 */
  holds: { load: number; seconds: number }[]
}

export function computeBests(ex: Exercise, sets: SetEntry[], entries: BodyWeightEntry[], openSessionId?: string): Bests {
  if (ex.kind === 'workout') return { allTime: 0, current: 0, holds: [] }
  const value = (s: SetEntry) =>
    ex.kind === 'isometric' ? (s.seconds ?? 0) : estimate1RM(setLoad(s, ex, entries), s.reps ?? 0)
  const best = (list: SetEntry[]) => list.reduce((m, s) => Math.max(m, value(s)), 0)
  const recent = recentSets(sets, openSessionId)
  return {
    allTime: best(sets.filter(countsForBest)),
    current: best(recent),
    holds: ex.kind === 'isometric' ? recent.map((s) => ({ load: setLoad(s, ex, entries), seconds: s.seconds ?? 0 })) : [],
  }
}
