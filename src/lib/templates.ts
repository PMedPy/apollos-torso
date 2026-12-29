/**
 * Templates (TP-01 bis TP-03, TR-02).
 */
import type { ApollosDb } from '../db/db'
import type { SetEntry, Template, TemplateItem } from '../db/model'
import { uid } from './ids'
import { countTransitions, exerciseSequences, recommend } from './recommend'
import { sessionSets } from './training'

/** Template aus einem abgeschlossenen Training: Übungen in Reihenfolge, Zielsätze ohne Aufwärmsätze. */
export function itemsFromSets(sets: SetEntry[]): TemplateItem[] {
  const items: TemplateItem[] = []
  const sorted = [...sets].sort((a, b) => a.start - b.start)
  for (const s of sorted) {
    let item = items.find((i) => i.exerciseId === s.exerciseId)
    if (!item) {
      item = { exerciseId: s.exerciseId, targetSets: 0 }
      items.push(item)
    }
    if (!s.warmup) item.targetSets += 1
  }
  return items.map((i) => ({ ...i, targetSets: Math.max(1, i.targetSets) }))
}

export async function saveTemplateFromSession(db: ApollosDb, sessionId: string, name: string): Promise<Template> {
  const template: Template = {
    id: uid(),
    name: name.trim(),
    items: itemsFromSets(await sessionSets(db, sessionId)),
    createdAt: Date.now(),
  }
  await db.templates.add(template)
  return template
}

/** Nächste Übung laut Template: die erste, die heute noch nicht begonnen wurde. */
export function nextTemplateExercise(template: Template | undefined, sets: SetEntry[]): string | null {
  if (!template) return null
  const done = new Set(sets.map((s) => s.exerciseId))
  return template.items.find((i) => !done.has(i.exerciseId))?.exerciseId ?? null
}

/** So viele letzte Trainings fließen in ein erzeugtes Template ein (TP-03). */
export const GENERATE_FROM = 10

const median = (values: number[]): number => {
  const v = [...values].sort((a, b) => a - b)
  return Math.round((v[Math.floor((v.length - 1) / 2)] + v[Math.ceil((v.length - 1) / 2)]) / 2)
}

/**
 * Template aus den letzten Trainings (TP-03, A.13): vom Trainingsbeginn aus immer die
 * wahrscheinlichste nächste Übung, jede höchstens einmal. Länge und Zielsätze sind der
 * Median der Trainings.
 *
 * @param sets Sätze der letzten Trainings
 * @param candidates Übungen, die infrage kommen (nicht archiviert)
 */
export function generateItems(sets: SetEntry[], candidates: string[]): TemplateItem[] {
  if (sets.length === 0) return []
  const allowed = new Set(candidates)
  const known = sets.filter((s) => allowed.has(s.exerciseId))
  const counts = countTransitions(exerciseSequences(known))

  // Übungen pro Training und Arbeitssätze pro Übung und Training
  const perSession = new Map<string, TemplateItem[]>()
  for (const id of new Set(known.map((s) => s.sessionId))) {
    perSession.set(id, itemsFromSets(known.filter((s) => s.sessionId === id)))
  }
  if (perSession.size === 0) return []
  const length = median([...perSession.values()].map((items) => items.length))

  const result: TemplateItem[] = []
  const used = new Set<string>()
  let from: string | null = null
  while (result.length < length) {
    const next: string | undefined = recommend(counts, from, candidates, used)[0]?.exerciseId
    if (!next) break
    const targets = [...perSession.values()].flatMap((items) => items.filter((i) => i.exerciseId === next).map((i) => i.targetSets))
    result.push({ exerciseId: next, targetSets: Math.max(1, median(targets)) })
    used.add(next)
    from = next
  }
  return result
}
