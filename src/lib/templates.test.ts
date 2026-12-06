import { describe, expect, it } from 'vitest'
import type { SetEntry, Template } from '../db/model'
import { itemsFromSets, nextTemplateExercise } from './templates'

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
