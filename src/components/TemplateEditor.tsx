import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDb } from '../db/DbContext'
import type { Template, TemplateItem } from '../db/model'
import { exerciseName } from '../lib/exercises'
import { uid } from '../lib/ids'
import { ExercisePicker } from './ExercisePicker'
import { Sheet } from './Sheet'

interface Props {
  /** bestehendes Template oder null für ein neues */
  template: Template | null
  /** Vorschlag für ein neues Template (TP-03) */
  draft?: TemplateItem[]
  onClose: () => void
}

/** Template erstellen und bearbeiten (TP-02). */
export function TemplateEditor({ template, draft, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const db = useDb()
  const exercises = useLiveQuery(() => db.exercises.toArray(), [db]) ?? []
  const [name, setName] = useState(template?.name ?? '')
  const [items, setItems] = useState<TemplateItem[]>(template?.items ?? draft ?? [])
  const [picker, setPicker] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const move = (i: number, d: number) =>
    setItems((list) => {
      const j = i + d
      if (j < 0 || j >= list.length) return list
      const copy = [...list]
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
      return copy
    })
  const setTarget = (i: number, n: number) =>
    setItems((list) => list.map((it, k) => (k === i ? { ...it, targetSets: Math.max(1, Math.min(20, n)) } : it)))

  const remove = async () => {
    if (!template || !window.confirm(t('templates.deleteConfirm', { name: template.name }))) return
    await db.templates.delete(template.id)
    onClose()
  }

  const save = async () => {
    if (!name.trim()) return setError(t('templates.needName'))
    if (items.length === 0) return setError(t('templates.needItems'))
    await db.templates.put({
      id: template?.id ?? uid(),
      name: name.trim(),
      items,
      createdAt: template?.createdAt ?? Date.now(),
    })
    onClose()
  }

  return (
    <Sheet open onClose={onClose} label={t('templates.edit')} tall>
      <div className="picker stack">
        <div className="sheet-head">
          <h2>{template ? t('templates.edit') : t('templates.new')}</h2>
          <button type="button" className="link-btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
        </div>
        <input
          className="text-input"
          placeholder={t('templates.namePlaceholder')}
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
        />
        <div className="picker-list">
          {items.map((it, i) => (
            <div key={`${it.exerciseId}-${i}`} className="tpl-row">
              <div className="tpl-order">
                <button type="button" className="mini-btn" aria-label="↑" onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button type="button" className="mini-btn" aria-label="↓" onClick={() => move(i, 1)}>
                  ↓
                </button>
              </div>
              <span className="tpl-name">{exerciseName(exercises.find((e) => e.id === it.exerciseId), i18n.language)}</span>
              <div className="tpl-sets">
                <button type="button" className="mini-btn" onClick={() => setTarget(i, it.targetSets - 1)}>
                  −
                </button>
                <span>{t('templates.sets', { count: it.targetSets })}</span>
                <button type="button" className="mini-btn" onClick={() => setTarget(i, it.targetSets + 1)}>
                  +
                </button>
              </div>
              <button
                type="button"
                className="mini-btn danger"
                aria-label={t('common.delete')}
                onClick={() => setItems((list) => list.filter((_, k) => k !== i))}
              >
                ×
              </button>
            </div>
          ))}
          <button type="button" className="list-row is-create" onClick={() => setPicker(true)}>
            {t('templates.addExercise')}
          </button>
        </div>
        {error && <p className="error-text">{error}</p>}
        <button type="button" className="btn-primary" onClick={() => void save()}>
          {t('common.save')}
        </button>
        {template && (
          <button type="button" className="link-btn danger center" onClick={() => void remove()}>
            {t('templates.delete')}
          </button>
        )}
      </div>
      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(ex) => {
          setPicker(false)
          setItems((list) => [...list, { exerciseId: ex.id, targetSets: 3 }])
          setError(null)
        }}
      />
    </Sheet>
  )
}
