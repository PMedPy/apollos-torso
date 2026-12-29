import { describe, expect, it } from 'vitest'
import type { SetEntry, Template } from '../db/model'
import { generateItems, itemsFromSets, nextTemplateExercise } from './templates'

let t = 0
const s = (exerciseId: string, warmup = false): SetEntry => ({
  id: String(t),
  sessionId: 's',
  exerciseId,
  exercisePosition: 1,
  setNumber: 1,
  start: t++,
  end: t,
  addedWeightKg: 0,
  deload: false,
  warmup,
})

describe('Templates', () => {
  it('übernimmt Reihenfolge und Satzzahl ohne Aufwärmsätze', () => {
    const items = itemsFromSets([s('bank', true), s('bank'), s('bank'), s('dips'), s('dips')])
    expect(items).toEqual([
      { exerciseId: 'bank', targetSets: 2 },
      { exerciseId: 'dips', targetSets: 2 },
    ])
  })

  it('lädt die erste noch nicht begonnene Übung', () => {
    const tpl: Template = {
      id: 't',
      name: 'Push',
      createdAt: 0,
      items: [
        { exerciseId: 'bank', targetSets: 3 },
        { exerciseId: 'dips', targetSets: 3 },
      ],
    }
    expect(nextTemplateExercise(tpl, [])).toBe('bank')
    expect(nextTemplateExercise(tpl, [s('bank')])).toBe('dips')
    expect(nextTemplateExercise(tpl, [s('bank'), s('dips')])).toBeNull()
  })
})

describe('TP-03 Template aus den letzten Trainings', () => {
  /** Training aus Übungen mit Satzzahl, z.B. ['bank', 3] */
  const training = (id: string, blocks: [string, number][]) =>
    blocks.flatMap(([ex, n]) => Array.from({ length: n }, () => ({ ...s(ex), sessionId: id })))
  const all = ['bank', 'dips', 'rudern', 'curls']

  it('nimmt die häufigste Reihenfolge und den Median der Sätze', () => {
    const sets = [
      ...training('1', [['bank', 3], ['rudern', 3], ['dips', 2]]),
      ...training('2', [['bank', 4], ['rudern', 3], ['dips', 2]]),
      ...training('3', [['bank', 3], ['dips', 5], ['curls', 1]]),
    ]
    expect(generateItems(sets, all)).toEqual([
      { exerciseId: 'bank', targetSets: 3 },
      { exerciseId: 'rudern', targetSets: 3 },
      { exerciseId: 'dips', targetSets: 2 },
    ])
  })

  it('keine Übung doppelt, auch wenn sie im Training zweimal vorkam', () => {
    const items = generateItems(training('1', [['bank', 2], ['dips', 2], ['bank', 1]]), all)
    expect(items).toEqual([
      { exerciseId: 'bank', targetSets: 3 },
      { exerciseId: 'dips', targetSets: 2 },
    ])
  })

  it('archivierte Übungen fehlen, ohne Daten bleibt es leer', () => {
    expect(generateItems(training('1', [['bank', 2], ['dips', 2]]), ['dips'])).toEqual([{ exerciseId: 'dips', targetSets: 2 }])
    expect(generateItems([], all)).toEqual([])
    expect(generateItems(training('1', [['bank', 2]]), [])).toEqual([])
  })
})
