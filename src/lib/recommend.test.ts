import { describe, expect, it } from 'vitest'
import type { SetEntry } from '../db/model'
import { countTransitions, exerciseSequences, recommend } from './recommend'

let t = 0
const s = (sessionId: string, exerciseId: string): SetEntry => ({
  id: String(t),
  sessionId,
  exerciseId,
  exercisePosition: 1,
  setNumber: 1,
  start: t++,
  end: t,
  addedWeightKg: 0,
  deload: false,
  warmup: false,
})

// drei Trainings: Bank → Dips → Curls, Bank → Dips → Trizeps, Bank → Curls
const sets = [
  s('1', 'bank'), s('1', 'bank'), s('1', 'dips'), s('1', 'curls'),
  s('2', 'bank'), s('2', 'dips'), s('2', 'trizeps'),
  s('3', 'bank'), s('3', 'curls'),
]
const counts = countTransitions(exerciseSequences(sets))
const all = ['bank', 'dips', 'curls', 'trizeps', 'kniebeuge']

describe('Markov-Empfehlung (A.13)', () => {
  it('fasst Sätze derselben Übung zu Blöcken zusammen', () => {
    expect(exerciseSequences(sets)[0]).toEqual(['bank', 'dips', 'curls'])
  })

  it('empfiehlt die häufigste Folgeübung', () => {
    expect(recommend(counts, 'bank', all, new Set(['bank']))[0].exerciseId).toBe('dips')
  })

  it('empfiehlt zum Trainingsbeginn die häufigste erste Übung', () => {
    expect(recommend(counts, null, all, new Set())[0].exerciseId).toBe('bank')
  })

  it('schließt heute gemachte Übungen aus', () => {
    const r = recommend(counts, 'dips', all, new Set(['bank', 'dips', 'curls']))
    expect(r.map((x) => x.exerciseId)).toEqual(['trizeps'])
  })

  it('fällt auf die Gesamthäufigkeit zurück, wenn es keinen Übergang gibt', () => {
    const r = recommend(counts, 'trizeps', all, new Set(['bank', 'trizeps']))
    expect(r[0].exerciseId).toBe('dips') // dips und curls je 2×, dips zuerst in der Kandidatenliste
  })

  it('Wahrscheinlichkeiten summieren sich zu 1', () => {
    const r = recommend(counts, null, all, new Set())
    expect(r.reduce((a, b) => a + b.p, 0)).toBeCloseTo(1)
  })

  it('ohne Daten gibt es keine Empfehlung', () => {
    expect(recommend(new Map(), null, all, new Set())).toEqual([])
  })
})
