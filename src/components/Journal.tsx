import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDb } from '../db/DbContext'
import type { JournalEntry } from '../db/model'
import { formatDate, formatTime } from '../lib/format'
import { journalEntries, MAX_TITLE, saveNote } from '../lib/journal'
import { Sheet } from './Sheet'

/** Trainingstagebuch auf der Startseite (TB-05). */
export function Journal() {
  const { t } = useTranslation()
  const db = useDb()
  const entries = useLiveQuery(() => journalEntries(db), [db])
  const names = useLiveQuery(async () => new Map((await db.sessions.toArray()).map((s) => [s.id, s.name])), [db])

  if (!entries) return null
  if (entries.length === 0) {
    return (
      <div className="card">
        <h2>{t('journal.emptyTitle')}</h2>
        <p className="muted">{t('journal.emptyText')}</p>
      </div>
    )
  }
  return entries.map((e) => <EntryCard key={e.sessionId} entry={e} sessionName={names?.get(e.sessionId)} />)
}

function EntryCard({ entry, sessionName }: { entry: JournalEntry; sessionName?: string }) {
  const { t, i18n } = useTranslation()
  const db = useDb()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const date = formatDate(entry.start, i18n.language)
  const sub = [entry.title && date, formatTime(entry.start, i18n.language), sessionName].filter(Boolean).join(' · ')

  return (
    <div className="card session-card">
      <button type="button" className="session-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>
          <strong>{entry.title ?? date}</strong>
          <span className="muted small"> · {sub}</span>
        </span>
        <span className={`journal-text${open ? '' : ' is-clipped'}`}>{entry.text.trim()}</span>
      </button>
      {open && (
        <div className="session-detail">
          <div className="session-actions">
            <button type="button" className="link-btn" onClick={() => setEditing(true)}>
              {t('common.edit')}
            </button>
            <button
              type="button"
              className="link-btn danger"
              onClick={() => window.confirm(t('journal.deleteConfirm')) && void db.journal.delete(entry.sessionId)}
            >
              {t('journal.delete')}
            </button>
          </div>
        </div>
      )}
      {editing && <EditSheet entry={entry} datePlaceholder={date} onClose={() => setEditing(false)} />}
    </div>
  )
}

/** Titel und Text nach dem Training ändern (TB-06). */
function EditSheet({ entry, datePlaceholder, onClose }: { entry: JournalEntry; datePlaceholder: string; onClose: () => void }) {
  const { t } = useTranslation()
  const db = useDb()
  const [title, setTitle] = useState(entry.title ?? '')
  const [text, setText] = useState(entry.text)
  return (
    <Sheet open onClose={onClose} label={t('journal.edit')} tall>
      <form
        className="stack journal-edit"
        onSubmit={(e) => {
          e.preventDefault()
          void saveNote(db, entry.sessionId, entry.start, { title, text }).then(onClose)
        }}
      >
        <div className="sheet-head">
          <h2>{t('journal.edit')}</h2>
          <button type="button" className="link-btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
        </div>
        <input
          className="text-input"
          maxLength={MAX_TITLE}
          aria-label={t('journal.titleLabel')}
          placeholder={datePlaceholder}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          className="text-input journal-area"
          aria-label={t('journal.noteTitle')}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn-primary btn-big" disabled={!text.trim()}>
          {t('common.save')}
        </button>
      </form>
    </Sheet>
  )
}
