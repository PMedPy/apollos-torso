import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDb } from '../db/DbContext'
import type { Template, TemplateItem } from '../db/model'
import { exerciseName } from '../lib/exercises'
import { generateItems, GENERATE_FROM } from '../lib/templates'
import { Sheet } from './Sheet'
import { TemplateEditor } from './TemplateEditor'

interface Props {
  open: boolean
  onClose: () => void
  /** ohne Id: freies Training */
  onStart: (templateId?: string) => void
}

type Editing = { template: Template | null; draft?: TemplateItem[] }

/** Auswahl beim Tippen auf „+“: freies Training oder Template (TR-01, TR-02, TP-01 bis TP-03). */
export function StartSheet({ open, onClose, onStart }: Props) {
  const { t, i18n } = useTranslation()
  const db = useDb()
  const [editing, setEditing] = useState<Editing | null>(null)
  const templates = useLiveQuery(() => db.templates.orderBy('name').toArray(), [db]) ?? []
  const exercises = useLiveQuery(() => db.exercises.toArray(), [db]) ?? []
  const generated =
    useLiveQuery(async () => {
      if (!open) return null
      const sessions = (await db.sessions.orderBy('start').reverse().toArray()).filter((s) => s.end !== undefined).slice(0, GENERATE_FROM)
      const sets = await db.sets.where('sessionId').anyOf(sessions.map((s) => s.id)).toArray()
      const active = (await db.exercises.toArray()).filter((e) => !e.archived).map((e) => e.id)
      return { count: sessions.length, items: generateItems(sets, active) }
    }, [db, open]) ?? null

  const names = (tpl: Template) =>
    tpl.items.map((it) => exerciseName(exercises.find((e) => e.id === it.exerciseId), i18n.language)).join(' · ')

  return (
    <>
      <Sheet open={open && !editing} onClose={onClose} label={t('templates.startTitle')}>
        <div className="stack">
          <h2>{t('templates.startTitle')}</h2>
          <button type="button" className="btn-primary btn-big" onClick={() => onStart()}>
            {t('templates.free')}
          </button>
          <h2 className="section-title">{t('templates.title')}</h2>
          {templates.length === 0 && <p className="muted small">{t('templates.startEmpty')}</p>}
          {templates.map((tpl) => (
            <div key={tpl.id} className="start-row">
              <button type="button" className="start-tpl" onClick={() => onStart(tpl.id)}>
                <strong>{tpl.name}</strong>
                <span className="muted small list-sub">{names(tpl)}</span>
              </button>
              <button
                type="button"
                className="link-btn"
                aria-label={`${tpl.name}: ${t('common.edit')}`}
                onClick={() => setEditing({ template: tpl })}
              >
                {t('common.edit')}
              </button>
            </div>
          ))}
          <button type="button" className="btn-secondary" onClick={() => setEditing({ template: null })}>
            {t('templates.new')}
          </button>
          {generated && generated.items.length > 0 && (
            <button type="button" className="btn-secondary" onClick={() => setEditing({ template: null, draft: generated.items })}>
              {t('templates.generate', { count: generated.count })}
            </button>
          )}
        </div>
      </Sheet>
      {editing && <TemplateEditor template={editing.template} draft={editing.draft} onClose={() => setEditing(null)} />}
    </>
  )
}
