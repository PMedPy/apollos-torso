/**
 * Statistik für Belvedere (Lastenheft 6.6, ME-06 bis ME-12). Reine Funktionen über Rohdaten.
 */
import { MUSCLE_GROUPS, REGIONS, type BodyWeightEntry, type Exercise, type MuscleGroup, type Region, type Session, type SetEntry } from '../db/model'
import { setLoad } from './bests'
import { dayKey } from './ids'
import { estimate1RM } from './formulas'

const DAY_MS = 24 * 60 * 60 * 1000

// ── Wochen ──────────────────────────────────────────────────────────────────

/** Montag der Woche (lokale Zeit) als YYYY-MM-DD. */
export function weekStart(ts: number): string {
  const d = new Date(ts)
  const offset = (d.getDay() + 6) % 7 // Montag = 0
  d.setHours(12, 0, 0, 0) // Mittag: robust gegen Zeitumstellung
  d.setDate(d.getDate() - offset)
  return dayKey(d.getTime())
}

/** Die letzten n Wochenanfänge bis einschließlich der aktuellen Woche, älteste zuerst. */
export function lastWeeks(now: number, n: number): string[] {
  const weeks: string[] = []
  const base = new Date(`${weekStart(now)}T12:00:00`)
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base)
    d.setDate(base.getDate() - 7 * i)
    weeks.push(dayKey(d.getTime()))
  }
  return weeks
}

// ── Was zählt wofür ─────────────────────────────────────────────────────────

/**
 * Ein „Satz“ in der Statistik: ohne Aufwärmsätze und ohne Workouts.
 * Workouts (z.B. Dehnen) würden sonst Muskel- und Wochensätze verzerren.
 */
export function countsAsSet(s: SetEntry, ex: Exercise | undefined): boolean {
  return !s.warmup && !!ex && ex.kind !== 'workout'
}

// ── A.5 Volumen ─────────────────────────────────────────────────────────────

/** A.5 – Volumen eines Satzes: effektive Last × Wiederholungen (nur dynamische Übungen). */
export function setVolume(s: SetEntry, ex: Exercise, bw: BodyWeightEntry[]): number {
  if (ex.kind !== 'dynamic' || s.warmup) return 0
  return setLoad(s, ex, bw) * (s.reps ?? 0)
}

// ── Wochen- und Monatswerte (ST-05, O-6) ────────────────────────────────────

export interface PeriodStats {
  sessions: number
  sets: number
  volumeKg: number
  trainingSec: number
}

export function periodStats(
  sessions: Session[],
  sets: SetEntry[],
  exMap: Map<string, Exercise>,
  bw: BodyWeightEntry[],
  from: number,
  to: number,
): PeriodStats {
  const inRange = (t: number) => t >= from && t < to
  const ses = sessions.filter((s) => s.end !== undefined && inRange(s.start))
  const ids = new Set(ses.map((s) => s.id))
  const r: PeriodStats = { sessions: ses.length, sets: 0, volumeKg: 0, trainingSec: 0 }
  for (const s of ses) r.trainingSec += ((s.end ?? s.start) - s.start) / 1000
  for (const s of sets) {
    if (!ids.has(s.sessionId)) continue
    const ex = exMap.get(s.exerciseId)
    if (!ex) continue
    if (countsAsSet(s, ex)) r.sets += 1
    r.volumeKg += setVolume(s, ex, bw)
  }
  return r
}

/** Sätze pro Woche für die Wochen-Matrix (ST-08). */
export function weeklySetCounts(sets: SetEntry[], exMap: Map<string, Exercise>): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of sets) {
    if (!countsAsSet(s, exMap.get(s.exerciseId))) continue
    const w = weekStart(s.start)
    m.set(w, (m.get(w) ?? 0) + 1)
  }
  return m
}

/**
 * Schwellen der vier Grünstufen (ST-08).
 * Ab 8 Wochen mit Training: Quartile der eigenen Trainingswochen, also persönlich kalibriert.
 * Vorher feste Stufen, kalibriert an echten Daten (~30 Sätze pro Training):
 * 1–29 · 30–59 · 60–89 · ab 90 Sätze.
 */
export const FIXED_LEVELS = [1, 30, 60, 90] as const

export function heatThresholds(weekValues: number[]): number[] {
  const active = weekValues.filter((v) => v > 0).sort((a, b) => a - b)
  if (active.length < 8) return [...FIXED_LEVELS]
  const q = (p: number) => active[Math.min(active.length - 1, Math.floor(p * active.length))]
  return [1, Math.max(2, q(0.25)), Math.max(3, q(0.5)), Math.max(4, q(0.75))]
}

/** Stufe 0 (kein Training) bis 4 (tiefgrün). */
export function heatLevel(value: number, thresholds: number[]): number {
  let level = 0
  thresholds.forEach((t, i) => {
    if (value >= t) level = i + 1
  })
  return level
}

// ── A.12 Sätze pro Muskelgruppe ─────────────────────────────────────────────

/** A.12 – Haupt-Tag 1, Neben-Tag 0,5; ohne Aufwärmsätze und Workouts. */
export function muscleSets(sets: SetEntry[], exMap: Map<string, Exercise>): Record<MuscleGroup, number> {
  const r = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Record<MuscleGroup, number>
  for (const s of sets) {
    const ex = exMap.get(s.exerciseId)
    if (!ex || !countsAsSet(s, ex)) continue
    for (const m of ex.primaryMuscles) r[m] += 1
    for (const m of ex.secondaryMuscles) if (!ex.primaryMuscles.includes(m)) r[m] += 0.5
  }
  return r
}

export function regionSets(muscles: Record<MuscleGroup, number>): Record<Region, number> {
  const r = {} as Record<Region, number>
  for (const [region, groups] of Object.entries(REGIONS) as [Region, readonly MuscleGroup[]][]) {
    r[region] = groups.reduce((sum, m) => sum + muscles[m], 0)
  }
  return r
}

// ── A.6 Ermüdungsfaktor (Platzhalter) ───────────────────────────────────────

/** A.6 – PLATZHALTER bis zur Schätzung aus eigenen Daten (P5). */
export const FATIGUE = { a: 0.002, b: 0.01, fMax: 1.15 } as const

/**
 * Ermüdungsfaktor F für einen Satz: systemische Vorbelastung (alle Sätze vorher)
 * und lokale (Sätze vorher auf denselben Muskeln, Haupt 1 / Neben 0,5).
 * Aufwärmsätze zählen mit, weil sie real ermüden (ME-10).
 */
export function fatigueFactor(set: SetEntry, sessionSets: SetEntry[], exMap: Map<string, Exercise>): number {
  const ex = exMap.get(set.exerciseId)
  if (!ex) return 1
  const target = new Set([...ex.primaryMuscles, ...ex.secondaryMuscles])
  let total = 0
  let local = 0
  for (const s of sessionSets) {
    if (s.start >= set.start) continue
    const other = exMap.get(s.exerciseId)
    if (!other || other.kind === 'workout') continue
    total += 1
    if (other.primaryMuscles.some((m) => target.has(m))) local += 1
    else if (other.secondaryMuscles.some((m) => target.has(m))) local += 0.5
  }
  return Math.min(Math.exp(FATIGUE.a * total + FATIGUE.b * local), FATIGUE.fMax)
}

// ── Übungsverlauf (ST-02) ───────────────────────────────────────────────────

export interface ProgressPoint {
  sessionId: string
  at: number
  /** bester Wert des Trainings: e1RM (kg) bzw. Haltezeit (s) */
  best: number
  /** ermüdungsbereinigt (A.6) */
  bestAdjusted: number
  volumeKg: number
}

/** Bester Satzwert: e1RM bei dynamisch, Sekunden bei isometrisch. */
function setValue(s: SetEntry, ex: Exercise, bw: BodyWeightEntry[]): number {
  if (ex.kind === 'isometric') return s.seconds ?? 0
  return estimate1RM(setLoad(s, ex, bw), s.reps ?? 0)
}

export function progression(
  ex: Exercise,
  sets: SetEntry[],
  exMap: Map<string, Exercise>,
  bw: BodyWeightEntry[],
): ProgressPoint[] {
  if (ex.kind === 'workout') return []
  const bySession = new Map<string, SetEntry[]>()
  for (const s of sets) {
    const list = bySession.get(s.sessionId) ?? []
    list.push(s)
    bySession.set(s.sessionId, list)
  }
  const points: ProgressPoint[] = []
  for (const [sessionId, list] of bySession) {
    const own = list.filter((s) => s.exerciseId === ex.id && !s.warmup && !s.deload)
    if (own.length === 0) continue
    let best = 0
    let bestAdjusted = 0
    let volumeKg = 0
    for (const s of own) {
      const v = setValue(s, ex, bw)
      best = Math.max(best, v)
      bestAdjusted = Math.max(bestAdjusted, v * fatigueFactor(s, list, exMap))
      volumeKg += setVolume(s, ex, bw)
    }
    points.push({ sessionId, at: Math.min(...own.map((s) => s.start)), best, bestAdjusted, volumeKg })
  }
  return points.sort((a, b) => a.at - b.at)
}

// ── A.11 Top-Übungsmetrik ───────────────────────────────────────────────────

export interface Change {
  exerciseId: string
  value: number
  mean3: number
  /** Δ% gegenüber dem Mittel der letzten drei Trainings mit dieser Übung */
  pct: number
}

/** A.11 – für jede Übung des Trainings: heute vs. Mittel der letzten drei Male. */
export function changesForSession(
  sessionId: string,
  allSets: SetEntry[],
  exMap: Map<string, Exercise>,
  bw: BodyWeightEntry[],
  adjusted: boolean,
): Change[] {
  const sessionSets = allSets.filter((s) => s.sessionId === sessionId)
  const exerciseIds = [...new Set(sessionSets.map((s) => s.exerciseId))]
  const changes: Change[] = []
  for (const id of exerciseIds) {
    const ex = exMap.get(id)
    if (!ex || ex.kind === 'workout') continue
    const points = progression(ex, allSets, exMap, bw)
    const idx = points.findIndex((p) => p.sessionId === sessionId)
    if (idx < 1) continue
    const pick = (p: ProgressPoint) => (adjusted ? p.bestAdjusted : p.best)
    const prev = points.slice(Math.max(0, idx - 3), idx).map(pick)
    const mean3 = prev.reduce((a, b) => a + b, 0) / prev.length
    if (mean3 <= 0) continue
    const value = pick(points[idx])
    changes.push({ exerciseId: id, value, mean3, pct: ((value - mean3) / mean3) * 100 })
  }
  return changes
}

// ── Pausen (ST-04) ──────────────────────────────────────────────────────────

/** Durchschnittliche Satzpause pro Übung in Sekunden (Pausen über 15 min werden ignoriert). */
export function averageSetRest(sets: SetEntry[]): Map<string, number> {
  const bySession = new Map<string, SetEntry[]>()
  for (const s of sets) {
    const list = bySession.get(s.sessionId) ?? []
    list.push(s)
    bySession.set(s.sessionId, list)
  }
  const sum = new Map<string, { total: number; n: number }>()
  for (const list of bySession.values()) {
    list.sort((a, b) => a.start - b.start)
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1]
      const cur = list[i]
      if (prev.exerciseId !== cur.exerciseId) continue
      const gap = (cur.start - prev.end) / 1000
      if (gap < 0 || gap > 900) continue
      const e = sum.get(cur.exerciseId) ?? { total: 0, n: 0 }
      e.total += gap
      e.n += 1
      sum.set(cur.exerciseId, e)
    }
  }
  return new Map([...sum].map(([id, e]) => [id, e.total / e.n]))
}

export const startOfMonth = (now: number) => {
  const d = new Date(now)
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}
export const startOfWeek = (now: number) => new Date(`${weekStart(now)}T00:00:00`).getTime()
export { DAY_MS }
