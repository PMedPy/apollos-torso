import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CATALOG, type CatalogEntry } from '../data/catalog'
import { useDb } from '../db/DbContext'
import type { Exercise } from '../db/model'
import { addCustom, addFromCatalog, exerciseName } from '../lib/exercises'
import { searchBy } from '../lib/search'
import { ExerciseForm } from './ExerciseForm'
import { Sheet } from './Sheet'

interface Props {
  open: boolean
  onClose: () => void
  onPick: (exercise: Exercise) => void
  /** empfohlene Übungen (EM-01), werden ohne Suchtext zuerst gezeigt */
  suggestedIds?: string[]
}

/** Übung laden (TR-03): eigene Übungen, Katalogvorschläge (UE-05, UE-07) und eigene anlegen (UE-01). */
export function ExercisePicker({ open, onClose, onPick, suggestedIds = [] }: Props) {
  const { t, i18n } = useTranslation()
  const db = useDb()
  const lang = i18n.language
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)

  const mine = useLiveQuery(
    async () => (await db.exercises.toArray()).filter((e) => !e.archived).sort((a, b) => b.createdAt - a.createdAt),
    [db],
  )

  const suggested = useMemo(
    () => suggestedIds.map((id) => (mine ?? []).find((e) => e.id === id)).filter((e): e is Exercise => !!e),
    [suggestedIds, mine],
  )

  const { myHits, catalogHits } = useMemo(() => {
    const own = mine ?? []
    const ownCatalogIds = new Set(own.map((e) => e.catalogId).filter(Boolean))
    const catalogRest = CATALOG.filter((c) => !ownCatalogIds.has(c.id))
    const ownTexts = (e: Exercise) => {
      const c = e.catalogId ? CATALOG.find((x) => x.id === e.catalogId) : undefined
      return c ? [c.name.de, c.name.en, ...c.aliases] : [e.name ?? '']
    }
    const catTexts = (c: CatalogEntry) => [c.name.de, c.name.en, ...c.aliases]
    if (!query.trim()) {
      const suggestedSet = new Set(suggestedIds)
      return { myHits: own.filter((e) => !suggestedSet.has(e.id)), catalogHits: [] }
    }
    return {
      myHits: searchBy(query, own, ownTexts, 10),
      catalogHits: searchBy(query, catalogRest, catTexts, 12),
    }
  }, [query, mine, suggestedIds])

  const close = () => {
    setQuery('')
    setCreating(false)
    onClose()
  }
  const pick = (ex: Exercise) => {
    setQuery('')
    setCreating(false)
    onPick(ex)
  }

  return (
    <Sheet open={open} onClose={close} label={t('picker.title')} tall>
      {creating ? (
        <ExerciseForm
          title={t('picker.create')}
          initial={{
            name: query.trim(),
            kind: 'dynamic',
            bodyweight: false,
            bodyweightFactor: 0,
            primaryMuscles: [],
            secondaryMuscles: [],
          }}
          submitLabel={t('picker.add')}
          onCancel={() => setCreating(false)}
          onSubmit={async (v) => pick(await addCustom(db, v))}
        />
      ) : (
        <div className="picker">
          <div className="sheet-head">
            <h2>{t('picker.title')}</h2>
            <button type="button" className="link-btn" onClick={close}>
              {t('common.cancel')}
            </button>
          </div>
          <input
            className="text-input"
            type="search"
            autoFocus
            placeholder={t('picker.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <div className="picker-list">
            {!query.trim() && suggested.length > 0 && <div className="list-label">{t('picker.suggested')}</div>}
            {!query.trim() &&
              suggested.map((ex) => (
                <button key={ex.id} type="button" className="list-row" onClick={() => pick(ex)}>
                  <span>{exerciseName(ex, lang)}</span>
                  <span className="muted small list-sub">{ex.primaryMuscles.map((m) => t(`muscle.${m}`)).join(' · ')}</span>
                </button>
              ))}
            {myHits.length > 0 && <div className="list-label">{t('picker.mine')}</div>}
            {myHits.map((ex) => (
              <button key={ex.id} type="button" className="list-row" onClick={() => pick(ex)}>
                <span>{exerciseName(ex, lang)}</span>
                <span className="muted small list-sub">{ex.primaryMuscles.map((m) => t(`muscle.${m}`)).join(' · ')}</span>
              </button>
            ))}

            {catalogHits.length > 0 && <div className="list-label">{t('picker.catalog')}</div>}
            {catalogHits.map((c) => (
              <button
                key={c.id}
                type="button"
                className="list-row"
                onClick={async () => pick(await addFromCatalog(db, c))}
              >
                <span>{lang === 'de' ? c.name.de : c.name.en}</span>
                <span className="muted small list-sub">{c.primary.map((m) => t(`muscle.${m}`)).join(' · ')}</span>
              </button>
            ))}

            {query.trim() && myHits.length === 0 && catalogHits.length === 0 && (
              <p className="muted small pad">{t('picker.noResults')}</p>
            )}

            <button type="button" className="list-row is-create" onClick={() => setCreating(true)}>
              {query.trim() ? t('picker.createNamed', { name: query.trim() }) : t('picker.create')}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  )
}
