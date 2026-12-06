/**
 * Templates (TP-01, TP-02, TR-02).
 */
import type { ApollosDb } from '../db/db'
import type { SetEntry, Template, TemplateItem } from '../db/model'
import { uid } from './ids'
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
