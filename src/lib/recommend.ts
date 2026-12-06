/**
 * Empfehlung der nächsten Übung (EM-01 bis EM-03, Formel A.13).
 *
 * Markov-Kette erster Ordnung: Gezählt wird, wie oft Übung j direkt auf
 * Übung i folgte (Übungsblöcke innerhalb eines Trainings). „START“ steht für
 * den Trainingsbeginn. Logit z = ln(n + 1), Wahrscheinlichkeit per Softmax.
 */
import type { SetEntry } from '../db/model'

export const START = '__start__'

export type TransitionCounts = Map<string, Map<string, number>>

/** Reihenfolge der Übungen pro Training: aufeinanderfolgende Sätze derselben Übung bilden einen Block. */
export function exerciseSequences(sets: SetEntry[]): string[][] {
  const bySession = new Map<string, SetEntry[]>()
  for (const s of sets) {
    const list = bySession.get(s.sessionId) ?? []
    list.push(s)
    bySession.set(s.sessionId, list)
  }
  const sequences: string[][] = []
  for (const list of bySession.values()) {
    list.sort((a, b) => a.start - b.start)
    const seq: string[] = []
    for (const s of list) if (seq[seq.length - 1] !== s.exerciseId) seq.push(s.exerciseId)
    sequences.push(seq)
  }
  return sequences
}

export function countTransitions(sequences: string[][]): TransitionCounts {
  const counts: TransitionCounts = new Map()
  const add = (from: string, to: string) => {
    const row = counts.get(from) ?? new Map<string, number>()
    row.set(to, (row.get(to) ?? 0) + 1)
    counts.set(from, row)
  }
  for (const seq of sequences) {
    seq.forEach((id, i) => add(i === 0 ? START : seq[i - 1], id))
  }
  return counts
}

export interface Recommendation {
  exerciseId: string
  p: number
  count: number
}

/**
 * Empfehlungen nach Wahrscheinlichkeit sortiert.
 *
 * @param from aktuelle Übung oder null beim Trainingsbeginn
 * @param candidates Übungen, die infrage kommen (nicht archiviert)
 * @param exclude heute schon gemachte Übungen
 * @param temperature T aus A.13; beeinflusst p, nicht die Reihenfolge
 */
export function recommend(
  counts: TransitionCounts,
  from: string | null,
  candidates: string[],
  exclude: Set<string>,
  temperature = 1,
): Recommendation[] {
  const row = counts.get(from ?? START)
  // Rückfall (EM-03): ohne Übergänge von hier → wie oft eine Übung überhaupt gemacht wurde
  const usage = new Map<string, number>()
  for (const r of counts.values()) for (const [to, n] of r) usage.set(to, (usage.get(to) ?? 0) + n)
  const source = row && [...row.keys()].some((k) => !exclude.has(k)) ? row : usage

  const pool = candidates.filter((id) => !exclude.has(id) && (source.get(id) ?? 0) > 0)
  if (pool.length === 0) return []
  const logits = pool.map((id) => Math.log((source.get(id) ?? 0) + 1) / temperature)
  const maxZ = Math.max(...logits)
  const exps = logits.map((z) => Math.exp(z - maxZ))
  const sum = exps.reduce((a, b) => a + b, 0)
  return pool
    .map((id, i) => ({ exerciseId: id, p: exps[i] / sum, count: source.get(id) ?? 0 }))
    .sort((a, b) => b.p - a.p)
}
