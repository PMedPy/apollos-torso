import { useEffect, useState } from 'react'
import { useDb } from '../db/DbContext'
import { saveNote } from './journal'

export interface NoteValues {
  title: string
  text: string
}

/** Notiz des laufenden Trainings. Jede Änderung wird sofort gespeichert (TB-02). */
export function useWorkoutNote(sessionId: string, start: number | undefined) {
  const db = useDb()
  const [note, setNote] = useState<NoteValues | null>(null)
  useEffect(() => {
    let alive = true
    void db.journal.get(sessionId).then((e) => {
      if (alive) setNote({ title: e?.title ?? '', text: e?.text ?? '' })
    })
    return () => {
      alive = false
    }
  }, [db, sessionId])
  const change = (p: Partial<NoteValues>) => {
    if (!note || start === undefined) return
    const next = { ...note, ...p }
    setNote(next)
    void saveNote(db, sessionId, start, next)
  }
  return { note: start === undefined ? null : note, change }
}
