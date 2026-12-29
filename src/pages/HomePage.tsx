import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Journal } from '../components/Journal'
import { RenameSheet } from '../components/NameSheets'
import { Segmented } from '../components/Segmented'
import { useDb } from '../db/DbContext'
import type { Exercise, Session, SetEntry } from '../db/model'
import { exerciseName } from '../lib/exercises'
import { formatClock, formatDate, formatTime } from '../lib/format'
import { isWritten } from '../lib/journal'
import { formatSetValues } from '../lib/setText'
import { saveTemplateFromSession } from '../lib/templates'
import { useLongPress } from '../lib/longPress'
import { deleteSession, getActiveSession, timeSplit } from '../lib/training'

interface Props {
  running: boolean
  onOpenTraining: () => void
  toast: (msg: string) => void
  /** langes Drücken auf das Logo zeigt das Gedicht (EE-03) */
  onLogoHold: () => void
}

/** Startseite mit laufendem Training und Verlauf, umschaltbar auf das Tagebuch (TB-05). */
export function HomePage({ running, onOpenTraining, toast, onLogoHold }: Props) {
  const { t, i18n } = useTranslation()
  const db = useDb()
  const [view, setView] = useState<'training' | 'journal'>('training')
  const lang = i18n.language
  const hold = useLongPress(onLogoHold)
  const active = useLiveQuery(() => getActiveSession(db), [db])
  const runningSince = running && active ? active.start : null

  const data = useLiveQuery(async () => {
    const sessions = (await db.sessions.orderBy('start').reverse().toArray()).filter((s) => s.end !== undefined)
    const sets = await db.sets.toArray()
    const exercises = await db.exercises.toArray()
    return { sessions, sets, exercises }
  }, [db])

  const exMap = new Map((data?.exercises ?? []).map((e) => [e.id, e]))
  const setsBySession = new Map<string, SetEntry[]>()
  for (const s of data?.sets ?? []) {
    const list = setsBySession.get(s.sessionId) ?? []
    list.push(s)
    setsBySession.set(s.sessionId, list)
  }
  for (const list of setsBySession.values()) list.sort((a, b) => a.start - b.start)

  return (
    <section className="page">
      <header className="page-header">
        <h1 className="wordmark is-holdable" {...hold}>{t('app.name')}</h1>
        <p className="motto">{t('app.motto')}</p>
      </header>

      <Segmented
        label={t('journal.switch')}
        value={view}
        onChange={setView}
        options={[
          { value: 'training', label: t('journal.viewTraining') },
          { value: 'journal', label: t('journal.viewJournal') },
        ]}
      />

      {runningSince !== null && (
        <button type="button" className="card running-card" onClick={onOpenTraining}>
          <span className="running-dot" aria-hidden="true" />
          <span>
            <strong>{t('home.running')}</strong>
            <span className="muted small"> · {t('home.runningSince', { time: formatTime(runningSince, lang) })}</span>
          </span>
          <span aria-hidden="true">›</span>
        </button>
      )}

      {view === 'journal' ? (
        <Journal />
      ) : (
        <>
          {data && data.sessions.length === 0 && runningSince === null && (
            <div className="card">
              <h2>{t('home.emptyTitle')}</h2>
              <p className="muted">{t('home.emptyText')}</p>
            </div>
          )}

          {data && data.sessions.length > 0 && <h2 className="section-title">{t('home.history')}</h2>}
          {data?.sessions.map((s) => (
            <SessionCard key={s.id} session={s} sets={setsBySession.get(s.id) ?? []} exMap={exMap} lang={lang} toast={toast} />
          ))}
        </>
      )}
    </section>
  )
}

function SessionCard({
  session,
  sets,
  exMap,
  lang,
  toast,
}: {
  session: Session
  sets: SetEntry[]
  exMap: Map<string, Exercise>
  lang: string
  toast: (msg: string) => void
}) {
  const { t } = useTranslation()
  const db = useDb()
  const [open, setOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const duration = ((session.end ?? session.start) - session.start) / 1000
  const split = timeSplit(sets)

  const remove = async () => {
    const note = await db.journal.get(session.id)
    const hint = note && isWritten(note) ? ` ${t('journal.staysHint')}` : ''
    if (window.confirm(t('home.deleteConfirm') + hint)) await deleteSession(db, session.id)
  }

  // Sätze nach Übungsposition gruppieren
  const groups: { position: number; exercise?: Exercise; sets: SetEntry[] }[] = []
  for (const s of sets) {
    const g = groups.find((x) => x.position === s.exercisePosition)
    if (g) g.sets.push(s)
    else groups.push({ position: s.exercisePosition, exercise: exMap.get(s.exerciseId), sets: [s] })
  }

  return (
    <div className="card session-card">
      <button type="button" className="session-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>
          <strong>{session.name ?? formatDate(session.start, lang)}</strong>
          <span className="muted small">
            {' '}
            · {session.name && `${formatDate(session.start, lang)} · `}
            {formatTime(session.start, lang)} · {formatClock(duration)}
          </span>
        </span>
        <span className="muted small">
          {t('home.exercises', { count: groups.length })} · {t('home.sets', { count: sets.length })}
          {session.rating ? ` · ${session.rating}/10` : ''}
        </span>
      </button>
      {open && (
        <div className="session-detail">
          <div className="time-split">
            <span>
              {t('home.work')} {formatClock(split.workSec)}
            </span>
            <span>
              {t('home.setRest')} {formatClock(split.setRestSec)}
            </span>
            <span>
              {t('home.transition')} {formatClock(split.transitionSec)}
            </span>
          </div>
          {groups.map((g) => (
            <div key={g.position} className="session-group">
              <div className="group-name">{exerciseName(g.exercise, lang)}</div>
              <div className="muted small">
                {g.sets.map((s) => `${s.warmup ? '🚀 ' : ''}${s.deload ? '↓ ' : ''}${formatSetValues(s, g.exercise, lang)}`).join(' · ')}
              </div>
            </div>
          ))}
          <div className="session-actions">
            <button type="button" className="link-btn" onClick={() => setRenaming(true)}>
              {t('naming.rename')}
            </button>
            <button
              type="button"
              className="link-btn"
              onClick={async () => {
                const name = window.prompt(t('templates.namePrompt'), session.name ?? formatDate(session.start, lang))
                if (!name?.trim()) return
                await saveTemplateFromSession(db, session.id, name)
                toast(t('templates.saved', { name: name.trim() }))
              }}
            >
              {t('templates.saveFromSession')}
            </button>
            <button
              type="button"
              className="link-btn danger"
              onClick={() => void remove()}
            >
              {t('home.deleteTraining')}
            </button>
          </div>
        </div>
      )}
      {renaming && <RenameSheet sessionId={session.id} initial={session.name ?? ''} onClose={() => setRenaming(false)} />}
    </div>
  )
}
