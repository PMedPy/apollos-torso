import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CATALOG_BY_ID } from '../data/catalog'
import { useDb } from '../db/DbContext'
import type { Exercise } from '../db/model'
import { categoryOf, exerciseName } from '../lib/exercises'
import { ExerciseForm } from './ExerciseForm'
import { Sheet } from './Sheet'

/** Übungen verwalten: umbenennen, Kategorie, Tags, Faktor f, archivieren (UE-09). */
export function ExerciseManager({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const db = useDb()
  const lang = i18n.language
  const exercises = useLiveQuery(() => db.exercises.toArray(), [db]) ?? []
  const [editing, setEditing] = useState<Exercise | null>(null)

  const sorted = [...exercises].sort(
    (a, b) => Number(a.archived) - Number(b.archived) || exerciseName(a, lang).localeCompare(exerciseName(b, lang)),
  )

  if (editing) {
    const catalog = editing.catalogId ? CATALOG_BY_ID.get(editing.catalogId) : undefined
    return (
      <Sheet open onClose={() => setEditing(null)} label={t('exercises.edit')} tall>
        <ExerciseForm
          key={editing.id}
          title={t('exercises.edit')}
          initial={{
            name: editing.name ?? '',
            kind: editing.kind,
            bodyweight: editing.bodyweight,
            bodyweightFactor: editing.bodyweightFactor,
            primaryMuscles: editing.primaryMuscles,
            secondaryMuscles: editing.secondaryMuscles,
          }}
          namePlaceholder={catalog ? (lang === 'de' ? catalog.name.de : catalog.name.en) : undefined}
          nameOptional={!!catalog}
          showFactor
          submitLabel={t('common.save')}
          onCancel={() => setEditing(null)}
          onSubmit={async (v) => {
            await db.exercises.update(editing.id, {
              name: v.name || undefined,
              kind: v.kind,
              bodyweight: v.bodyweight,
              bodyweightFactor: v.bodyweightFactor,
              primaryMuscles: v.primaryMuscles,
              secondaryMuscles: v.secondaryMuscles,
            })
            setEditing(null)
          }}
          extra={
            <button
              type="button"
              className="btn-secondary"
              onClick={async () => {
                await db.exercises.update(editing.id, { archived: !editing.archived })
                setEditing(null)
              }}
            >
              {editing.archived ? t('exercises.unarchive') : t('exercises.archive')}
            </button>
          }
        />
      </Sheet>
    )
  }

  return (
    <Sheet open onClose={onClose} label={t('exercises.title')} tall>
      <div className="picker">
        <div className="sheet-head">
          <h2>{t('exercises.title')}</h2>
          <button type="button" className="link-btn" onClick={onClose}>
            {t('common.back')}
          </button>
        </div>
        <p className="muted small">{t('exercises.hint')}</p>
        <div className="picker-list">
          {sorted.length === 0 && <p className="muted small pad">{t('exercises.empty')}</p>}
          {sorted.map((ex) => (
            <button
              key={ex.id}
              type="button"
              className={`list-row${ex.archived ? ' is-archived' : ''}`}
              onClick={() => setEditing(ex)}
            >
              <span>{exerciseName(ex, lang)}</span>
              <span className="muted small">
                {t(`picker.${categoryOf(ex)}`)}
                {ex.archived ? ` · ${t('exercises.archived')}` : ''}
              </span>
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  )
}
