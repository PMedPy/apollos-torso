import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import { ApollosDb } from '../db/db'
import { closeNote, journalEntries, MAX_TITLE, saveNote } from './journal'
import { clampOffset, swipeCloses } from './swipe'
import { deleteSession, startSession } from './training'

const dbs: ApollosDb[] = []
const fresh = () => {
  const db = new ApollosDb(`j-${Math.random()}`)
  dbs.push(db)
  return db
}
afterEach(async () => {
  for (const d of dbs.splice(0)) await d.delete()
})

describe('Trainingstagebuch (TB)', () => {
  it('führt eine Notiz pro Training und sortiert die neuesten nach oben', async () => {
    const db = fresh()
    await saveNote(db, 'a', 100, { title: '', text: 'erste' })
    await saveNote(db, 'b', 200, { title: ' Push ', text: 'zweite' })
    await saveNote(db, 'a', 100, { title: '', text: 'erste, ergänzt' })
    const list = await journalEntries(db)
    expect(list.map((e) => [e.sessionId, e.title, e.text])).toEqual([
      ['b', 'Push', 'zweite'],
      ['a', undefined, 'erste, ergänzt'],
    ])
  })

  it('ohne Text entsteht kein Eintrag, auch nicht mit Titel', async () => {
    const db = fresh()
    await saveNote(db, 'a', 1, { title: 'Nur Titel', text: '  \n ' })
    expect(await journalEntries(db)).toEqual([])
    expect((await db.journal.get('a'))?.title).toBe('Nur Titel') // während des Trainings noch da
    expect(await closeNote(db, 'a')).toBe(false)
    expect(await db.journal.count()).toBe(0)
    expect(await closeNote(db, 'gibt-es-nicht')).toBe(false)
  })

  it('kürzt zu lange Titel', async () => {
    const db = fresh()
    await saveNote(db, 'a', 1, { title: 'x'.repeat(200), text: 't' })
    expect((await db.journal.get('a'))?.title).toHaveLength(MAX_TITLE)
  })

  it('behält den Eintrag, wenn das Training gelöscht wird', async () => {
    const db = fresh()
    const s = await startSession(db)
    await saveNote(db, s.id, s.start, { title: '', text: 'bleibt' })
    await deleteSession(db, s.id)
    expect(await closeNote(db, s.id)).toBe(true)
    expect(await journalEntries(db)).toHaveLength(1)
  })
})

describe('Wisch auf der Notizfläche (TB-03)', () => {
  it('verkleinert bei weitem oder schnellem Wisch in jede Richtung', () => {
    expect(swipeCloses(0, 150, 900)).toBe(true)
    expect(swipeCloses(-150, 0, 900)).toBe(true)
    expect(swipeCloses(100, -100, 900)).toBe(true)
    expect(swipeCloses(-90, 0, 80)).toBe(true)
  })

  it('verschiebt bei kleinen Bewegungen nur', () => {
    expect(swipeCloses(0, 90, 600)).toBe(false)
    expect(swipeCloses(40, 20, 20)).toBe(false)
  })

  it('lässt die Fläche nie weiter als 30 % aus dem Bild ragen', () => {
    expect(clampOffset(50, 16, 300, 360)).toBe(50)
    expect(clampOffset(500, 16, 300, 360)).toBe(134) // rechte Kante bei 450 = 360 + 90
    expect(clampOffset(-500, 16, 300, 360)).toBe(-106) // linke Kante bei -90
  })
})
