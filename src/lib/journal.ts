/**
 * Trainingstagebuch (Lastenheft 6.12). Eine Notiz pro Training, abgelegt unter der Id des Trainings.
 */
import type { ApollosDb } from '../db/db'
import type { JournalEntry } from '../db/model'

/** Längster Titel eines Eintrags */
export const MAX_TITLE = 60

/** Ein Tagebucheintrag existiert erst, wenn wirklich etwas geschrieben wurde (TB-04). */
export const isWritten = (e: Pick<JournalEntry, 'text'>): boolean => e.text.trim().length > 0

/**
 * Speichert die Notiz eines Trainings. Während des Trainings darf der Text noch leer sein,
 * damit ein zuerst eingetippter Titel nicht verloren geht; closeNote räumt danach auf.
 */
export async function saveNote(
  db: ApollosDb,
  sessionId: string,
  start: number,
  values: { title: string; text: string },
): Promise<void> {
  await db.journal.put({
    sessionId,
    start,
    title: values.title.trim().slice(0, MAX_TITLE) || undefined,
    text: values.text,
    updatedAt: Date.now(),
  })
}

/** Am Ende eines Trainings: löscht eine leere Notiz. true = es gibt einen Tagebucheintrag. */
export async function closeNote(db: ApollosDb, sessionId: string): Promise<boolean> {
  return db.transaction('rw', db.journal, async () => {
    const entry = await db.journal.get(sessionId)
    if (!entry) return false
    if (isWritten(entry)) return true
    await db.journal.delete(sessionId)
    return false
  })
}

/** Alle geschriebenen Einträge, neueste zuerst. */
export async function journalEntries(db: ApollosDb): Promise<JournalEntry[]> {
  return (await db.journal.orderBy('start').reverse().toArray()).filter(isWritten)
}
