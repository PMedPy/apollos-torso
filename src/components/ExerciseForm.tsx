import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ExerciseKind, MuscleGroup } from '../db/model'
import { categoryOf, type Category } from '../lib/exercises'
import { parseNumber } from '../lib/format'
import { MuscleChips } from './MuscleChips'
import { Segmented } from './Segmented'

export interface ExerciseFormValues {
  name: string
  kind: ExerciseKind
  bodyweight: boolean
  bodyweightFactor: number
  primaryMuscles: MuscleGroup[]
  secondaryMuscles: MuscleGroup[]
}

interface Props {
  title: string
  initial: ExerciseFormValues
  /** Platzhalter für den Namen, z.B. der Katalogname */
  namePlaceholder?: string
  /** bei Katalogübungen darf der Name leer bleiben (dann gilt der Katalogname) */
  nameOptional?: boolean
  /** Faktor f bearbeitbar (nur in „Übungen verwalten“) */
  showFactor?: boolean
  submitLabel: string
  onCancel: () => void
  onSubmit: (v: ExerciseFormValues) => void
  extra?: React.ReactNode
}

/** Formular für eigene Übungen (UE-01) und „Übungen verwalten“ (UE-09). */
export function ExerciseForm({
  title,
  initial,
  namePlaceholder,
  nameOptional,
  showFactor,
  submitLabel,
  onCancel,
  onSubmit,
  extra,
}: Props) {
  const { t } = useTranslation()
  const [name, setName] = useState(initial.name)
  const [category, setCategory] = useState<Category>(categoryOf(initial))
  const [kind, setKind] = useState<'dynamic' | 'isometric'>(initial.kind === 'isometric' ? 'isometric' : 'dynamic')
  const [factor, setFactor] = useState(String(initial.bodyweightFactor || 1))
  const [primary, setPrimary] = useState<MuscleGroup[]>(initial.primaryMuscles)
  const [secondary, setSecondary] = useState<MuscleGroup[]>(initial.secondaryMuscles)
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    if (!nameOptional && !name.trim()) return setError(t('picker.needName'))
    if (primary.length === 0) return setError(t('picker.needPrimary'))
    const f = parseNumber(factor)
    if (category === 'bodyweight' && (f === null || f <= 0 || f > 1.5)) return setError(t('exercises.badFactor'))
    onSubmit({
      name: name.trim(),
      kind: category === 'workout' ? 'workout' : kind,
      bodyweight: category === 'bodyweight',
      bodyweightFactor: category === 'bodyweight' ? (f ?? 1) : 0,
      primaryMuscles: primary,
      secondaryMuscles: secondary.filter((m) => !primary.includes(m)),
    })
  }

  return (
    <div className="picker stack">
      <div className="sheet-head">
        <h2>{title}</h2>
        <button type="button" className="link-btn" onClick={onCancel}>
          {t('common.back')}
        </button>
      </div>
      <div className="form-scroll stack">
        <label className="field">
          <span>{t('picker.name')}</span>
          <input
            className="text-input"
            value={name}
            placeholder={namePlaceholder ?? t('picker.namePlaceholder')}
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
          />
        </label>
        <div className="field">
          <span>{t('picker.category')}</span>
          <Segmented<Category>
            label={t('picker.category')}
            value={category}
            options={[
              { value: 'weighted', label: t('picker.weighted') },
              { value: 'bodyweight', label: t('picker.bodyweight') },
              { value: 'workout', label: t('picker.workout') },
            ]}
            onChange={setCategory}
          />
          {category === 'workout' && <span className="muted small">{t('picker.workoutHint')}</span>}
        </div>
        {category !== 'workout' && (
          <div className="field">
            <span>{t('picker.kind')}</span>
            <Segmented<'dynamic' | 'isometric'>
              label={t('picker.kind')}
              value={kind}
              options={[
                { value: 'dynamic', label: t('picker.dynamic') },
                { value: 'isometric', label: t('picker.isometric') },
              ]}
              onChange={setKind}
            />
          </div>
        )}
        {showFactor && category === 'bodyweight' && (
          <label className="field">
            <span>{t('exercises.factor')}</span>
            <input className="text-input" inputMode="decimal" value={factor} onChange={(e) => setFactor(e.target.value)} />
            <span className="muted small">{t('exercises.factorHint')}</span>
          </label>
        )}
        <div className="field">
          <span>{t('picker.primary')}</span>
          <MuscleChips
            label={t('picker.primary')}
            value={primary}
            onChange={(v) => {
              setPrimary(v)
              setSecondary((s) => s.filter((m) => !v.includes(m)))
              setError(null)
            }}
          />
        </div>
        <div className="field">
          <span>{t('picker.secondary')}</span>
          <MuscleChips label={t('picker.secondary')} value={secondary} disabled={primary} onChange={setSecondary} />
        </div>
        {extra}
      </div>
      {error && <p className="error-text">{error}</p>}
      <button type="button" className="btn-primary" onClick={submit}>
        {submitLabel}
      </button>
    </div>
  )
}
