import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExercisePicker } from '../components/ExercisePicker'
import { RestChips } from '../components/RestChips'
import { RestRing } from '../components/RestRing'
import { Sheet } from '../components/Sheet'
import { Stepper } from '../components/Stepper'
import { useDb } from '../db/DbContext'
import type { BodyWeightEntry, Exercise, SetEntry } from '../db/model'
import { computeBests, setLoad, type Bests } from '../lib/bests'
import { exerciseName } from '../lib/exercises'
import { formatClock, formatKg } from '../lib/format'
import { formatSetValues } from '../lib/setText'
import { deloadTarget, estimate1RM, holdToBeat, repsToBeat } from '../lib/formulas'
import type { LiveState } from '../lib/live'
import { useNow } from '../lib/live'
import { countTransitions, exerciseSequences, recommend } from '../lib/recommend'
import { useSettings } from '../lib/settings'
import { nextTemplateExercise } from '../lib/templates'
import {
  defaultsForNextSet,
  deleteSession,
  deleteSet,
  finishSession,
  previousSessionSets,
  saveSet,
  sessionSets,
  type SetValues,
} from '../lib/training'

const DEFAULT_SET_REST_SEC = 90

interface Props {
  live: LiveState
  patch: (p: Partial<LiveState>) => void
  onMinimize: () => void
  /** Training ist vorbei; optional mit Hinweis für den Nutzer */
  onFinished: (message: string | null) => void
  toast: (msg: string) => void
}

type EntryMode = { kind: 'new' } | { kind: 'edit'; set: SetEntry }

/** Trainingsseite (TR-03 bis TR-14, PZ-01 bis PZ-06, EM-01 bis EM-03). */
export function TrainingPage({ live, patch, onMinimize, onFinished, toast }: Props) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const db = useDb()
  const settings = useSettings()
  const now = useNow(500)

  const setsQ = useLiveQuery(() => sessionSets(db, live.sessionId), [db, live.sessionId])
  const allSetsQ = useLiveQuery(() => db.sets.toArray(), [db])
  const bodyWeightsQ = useLiveQuery(() => db.bodyWeights.orderBy('date').toArray(), [db])
  const sets = useMemo(() => setsQ ?? [], [setsQ])
  const allSets = useMemo(() => allSetsQ ?? [], [allSetsQ])
  const bodyWeights = useMemo(() => bodyWeightsQ ?? [], [bodyWeightsQ])
  const exercises = useLiveQuery(() => db.exercises.toArray(), [db])
  const session = useLiveQuery(() => db.sessions.get(live.sessionId), [db, live.sessionId])
  const template = useLiveQuery(
    async () => (session?.templateId ? await db.templates.get(session.templateId) : undefined),
    [db, session?.templateId],
  )
  const exMap = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises])

  const current = live.currentExerciseId ? exMap.get(live.currentExerciseId) : undefined
  const next = live.nextExerciseId ? exMap.get(live.nextExerciseId) : undefined
  const focus = live.transition ? next : current

  const previous =
    useLiveQuery(
      () => (focus ? previousSessionSets(db, focus.id, live.sessionId) : Promise.resolve([])),
      [db, focus?.id, live.sessionId],
    ) ?? []
  const todayOf = (id: string | undefined) => sets.filter((s) => s.exerciseId === id)
  const focusToday = todayOf(focus?.id)
  const defaults = focus ? defaultsForNextSet(focus, previous, focusToday) : null

  // Zerfall nur minutengenau neu rechnen, nicht jede halbe Sekunde
  const minute = Math.floor(now / 60000)
  const bests = useMemo(
    () =>
      focus
        ? computeBests(focus, allSets.filter((s) => s.exerciseId === focus.id), bodyWeights, minute * 60000, settings.decayTauDays)
        : null,
    [focus, allSets, bodyWeights, settings.decayTauDays, minute],
  )

  // ── Empfehlung der nächsten Übung (EM-01, A.13) bzw. nächste Template-Übung (TR-03) ──
  const recommendations = useMemo(() => {
    if (!live.transition) return []
    const history = allSets.filter((s) => s.sessionId !== live.sessionId)
    const counts = countTransitions(exerciseSequences(history))
    const candidates = (exercises ?? []).filter((e) => !e.archived).map((e) => e.id)
    const done = new Set(sets.map((s) => s.exerciseId))
    return recommend(counts, live.currentExerciseId, candidates, done)
  }, [live.transition, live.sessionId, live.currentExerciseId, allSets, exercises, sets])
  // erst entscheiden, wenn Training und ggf. Template geladen sind
  const ready = session !== undefined && setsQ !== undefined && (!session?.templateId || template !== undefined)
  const templateNext = nextTemplateExercise(template, sets)
  const autoNext = ready ? (templateNext ?? recommendations[0]?.exerciseId ?? null) : null

  useEffect(() => {
    if (ready && live.transition && !live.nextExerciseId && autoNext && exMap.has(autoNext)) {
      patch({ nextExerciseId: autoNext, nextSource: templateNext ? 'template' : 'suggestion' })
    }
  }, [ready, live.transition, live.nextExerciseId, autoNext, templateNext, exMap, patch])

  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerDismissed, setPickerDismissed] = useState(false)
  const [entry, setEntry] = useState<EntryMode | null>(null)
  const [rating, setRating] = useState(false)
  const [showToday, setShowToday] = useState(false)

  // Zu Beginn ohne Vorschlag direkt die Suche öffnen (bis sie einmal geschlossen wurde)
  const autoPicker =
    !pickerDismissed &&
    exercises !== undefined &&
    ready &&
    live.transition &&
    !live.currentExerciseId &&
    !live.nextExerciseId &&
    !autoNext
  const closePicker = () => {
    setPickerOpen(false)
    setPickerDismissed(true)
  }

  const entryOpen = entry !== null || live.pendingEnd !== null
  const entryMode: EntryMode = entry ?? { kind: 'new' }
  const deloadOn = current ? (live.deloadIds ?? []).includes(current.id) : false

  // ── Pausen-Timer ──────────────────────────────────────────
  const restElapsed = live.restStartedAt ? (now - live.restStartedAt) / 1000 : 0
  const resting =
    live.setStartedAt === null &&
    live.pendingEnd === null &&
    live.restStartedAt !== null &&
    (live.transition || todayOf(current?.id).length > 0)
  useRestAlarm(live.restStartedAt, live.restTargetSec, restElapsed, live.setStartedAt === null)

  const setRestTarget = (sec: number | null) => {
    patch({ restTargetSec: sec })
    const last = sets[sets.length - 1]
    if (last) void db.sets.update(last.id, { plannedRestSec: sec })
    // Satzpause pro Übung merken (PZ-04); die Wechselpause gilt nur für diese Pause
    if (!live.transition && current) void db.exercises.update(current.id, { defaultSetRestSec: sec })
  }

  // ── Aktionen ──────────────────────────────────────────────
  const startSet = () => patch({ setStartedAt: Date.now(), pendingEnd: null })
  const finishSet = () => patch({ pendingEnd: Date.now() })
  const fire = () => {
    if (!next) return
    patch({
      currentExerciseId: next.id,
      nextExerciseId: null,
      nextSource: undefined,
      transition: false,
      setStartedAt: Date.now(),
      pendingEnd: null,
    })
  }
  const toTransition = () =>
    patch({
      transition: true,
      nextExerciseId: null,
      nextSource: undefined,
      restTargetSec: live.restStartedAt ? settings.transitionRestSec : live.restTargetSec,
    })
  const backToCurrent = () => patch({ transition: false, nextExerciseId: null, nextSource: undefined })
  const loadNext = (id: string) => patch({ nextExerciseId: id, nextSource: 'manual' })
  const toggleDeload = () => {
    if (!current) return
    const ids = new Set(live.deloadIds ?? [])
    if (ids.has(current.id)) ids.delete(current.id)
    else ids.add(current.id)
    patch({ deloadIds: [...ids] })
  }

  const onPick = (ex: Exercise) => {
    closePicker()
    if (live.transition) loadNext(ex.id)
    else patch({ currentExerciseId: ex.id })
  }

  const askFinish = () => {
    if (live.setStartedAt !== null) return toast(t('training.finishBlocked'))
    setRating(true)
  }
  const finish = async (value: number | undefined) => {
    setRating(false)
    const kept = await finishSession(db, live.sessionId, value)
    onFinished(kept ? null : t('training.emptyDiscarded'))
  }
  const discardTraining = async () => {
    if (!window.confirm(t('training.discardConfirm'))) return
    setRating(false)
    await deleteSession(db, live.sessionId)
    onFinished(t('training.discarded'))
  }

  // ── Ansichten ─────────────────────────────────────────────
  const header = (
    <div className="training-top">
      <button type="button" className="icon-btn" aria-label={t('training.minimize')} onClick={onMinimize}>
        ‹
      </button>
      {template && <span className="muted small">{template.name}</span>}
      <button type="button" className="link-btn" onClick={askFinish}>
        {t('training.finish')}
      </button>
    </div>
  )

  let body: React.ReactNode
  if (live.setStartedAt !== null && current) {
    // Satz läuft
    const elapsed = ((live.pendingEnd ?? now) - live.setStartedAt) / 1000
    body = (
      <>
        <ExerciseTitle ex={current} lang={lang} sub={t('training.setN', { n: todayOf(current.id).length + 1 })} />
        <div className="training-center">
          <div className="muted small">{t('training.running')}</div>
          <div className="big-clock">{formatClock(elapsed)}</div>
          {defaults && current.kind !== 'workout' && (
            <div className="muted small">
              {t('training.next')}: {formatSetValues({ addedWeightKg: defaults.weightKg, reps: defaults.reps, seconds: defaults.seconds }, current, lang)}
            </div>
          )}
        </div>
        <button type="button" className="btn-primary btn-big" onClick={finishSet}>
          {t('training.done')}
        </button>
      </>
    )
  } else if (live.transition) {
    // Pausenansicht mit Laden (TR-11a, Skizze C)
    const alternatives = recommendations.filter((r) => r.exerciseId !== next?.id).slice(0, 3)
    body = (
      <>
        <div className="exercise-title">
          <h1 className="ex-name">{live.restStartedAt ? t('training.pause') : t('app.name')}</h1>
          <p className="muted small">
            {current ? t('training.after', { name: exerciseName(current, lang) }) : t('app.motto')}
          </p>
        </div>
        <div className="training-center">
          {live.restStartedAt && (
            <>
              <RestRing elapsedSec={restElapsed} targetSec={live.restTargetSec} />
              <RestChips value={live.restTargetSec} onChange={setRestTarget} />
            </>
          )}
        </div>
        {next ? (
          <div className="loaded-card">
            <div className="muted small">
              {live.nextSource === 'template'
                ? t('training.fromTemplate')
                : live.nextSource === 'suggestion'
                  ? t('training.suggested')
                  : t('training.loaded')}
            </div>
            <div className="loaded-row">
              <span className="loaded-name">{exerciseName(next, lang)}</span>
              <button type="button" className="link-btn" onClick={() => setPickerOpen(true)}>
                {t('training.change')}
              </button>
            </div>
            <LastTime previous={previous} lang={lang} ex={next} />
            {!template && alternatives.length > 0 && (
              <div className="alt-chips">
                {alternatives.map((r) => (
                  <button key={r.exerciseId} type="button" className="chip" onClick={() => loadNext(r.exerciseId)}>
                    {exerciseName(exMap.get(r.exerciseId), lang)}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <button type="button" className="btn-secondary btn-big" onClick={() => setPickerOpen(true)}>
            {current ? t('training.loadNext') : t('training.loadFirst')}
          </button>
        )}
        {next && (
          <button type="button" className="btn-primary btn-big" onClick={fire}>
            {t('training.fire')}
          </button>
        )}
        {current && (
          <button type="button" className="link-btn center" onClick={backToCurrent}>
            {t('training.backTo', { name: exerciseName(current, lang) })}
          </button>
        )}
      </>
    )
  } else if (current) {
    // Vollbild-Übung (TR-11, Skizze A)
    const today = todayOf(current.id)
    const targetSets = template?.items.find((i) => i.exerciseId === current.id)?.targetSets ?? 0
    const planned = Math.max(previous.filter((s) => !s.warmup).length, today.length + 1, targetSets)
    body = (
      <>
        <ExerciseTitle
          ex={current}
          lang={lang}
          sub={current.primaryMuscles.concat(current.secondaryMuscles).map((m) => t(`muscle.${m}`)).join(' · ')}
        />
        <div className={`training-center${resting ? ' is-compact' : ''}`}>
          {resting && <RestRing elapsedSec={restElapsed} targetSec={live.restTargetSec} compact />}
          <div className="muted small">{t('training.setN', { n: today.length + 1 })}</div>
          {defaults && <NextSetBig ex={current} values={defaults} lang={lang} />}
          {defaults && bests && (
            <BestLine
              ex={current}
              bests={bests}
              planned={defaults}
              bodyWeights={bodyWeights}
              deload={deloadOn}
              deloadFactor={settings.deloadFactor}
              now={now}
              lang={lang}
            />
          )}
          <div className="set-dots" aria-hidden="true">
            {Array.from({ length: planned }, (_, i) => (
              <span key={i} className={`dot${i < today.length ? ' is-done' : ''}`} />
            ))}
          </div>
          <LastTime previous={previous} lang={lang} ex={current} />
        </div>

        {today.length > 0 && (
          <div className="today-sets">
            <button type="button" className="link-btn" onClick={() => setShowToday((v) => !v)}>
              {t('training.todaySets', { count: today.length })} {showToday ? '▴' : '▾'}
            </button>
            {showToday && (
              <div className="today-list">
                {today.map((s) => (
                  <div key={s.id} className="today-row">
                    <span>
                      {s.warmup && <span aria-label={t('training.warmup')}>🚀 </span>}
                      {t('training.setN', { n: s.setNumber })}
                    </span>
                    <span>{formatSetValues(s, current, lang)}</span>
                    <span className="today-actions">
                      <button type="button" className="link-btn" onClick={() => setEntry({ kind: 'edit', set: s })}>
                        {t('common.edit')}
                      </button>
                      <button
                        type="button"
                        className="link-btn danger"
                        onClick={() => window.confirm(t('training.deleteConfirm')) && void deleteSet(db, s)}
                      >
                        {t('common.delete')}
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="exercise-tools">
          {current.kind !== 'workout' && (
            <button type="button" className={`chip deload-chip${deloadOn ? ' is-active' : ''}`} aria-pressed={deloadOn} onClick={toggleDeload}>
              {t('training.deload')}
            </button>
          )}
          <RestChips value={live.restTargetSec} onChange={setRestTarget} />
        </div>
        <button type="button" className="btn-primary btn-big" onClick={startSet}>
          {t('training.start')}
        </button>
        <button type="button" className="link-btn center" onClick={toTransition}>
          {t('training.loadNext')}
        </button>
      </>
    )
  } else {
    body = null
  }

  const entryExercise = entryMode.kind === 'edit' ? exMap.get(entryMode.set.exerciseId) : current

  return (
    <div className={`training${resting ? ' is-resting' : ''}`}>
      {header}
      <div className="training-body">{body}</div>

      <ExercisePicker
        open={pickerOpen || autoPicker}
        onClose={closePicker}
        onPick={onPick}
        suggestedIds={live.transition ? recommendations.slice(0, 5).map((r) => r.exerciseId) : []}
      />

      {entryOpen && entryExercise && (
        <EntrySheet
          key={entryMode.kind === 'edit' ? entryMode.set.id : `new-${live.pendingEnd}`}
          mode={entryMode}
          exercise={entryExercise}
          defaults={defaults}
          bests={bests}
          bodyWeights={bodyWeights}
          deload={deloadOn}
          now={now}
          setNumber={entryMode.kind === 'edit' ? entryMode.set.setNumber : todayOf(current?.id).length + 1}
          durationSec={
            entryMode.kind === 'edit'
              ? (entryMode.set.end - entryMode.set.start) / 1000
              : ((live.pendingEnd ?? now) - (live.setStartedAt ?? now)) / 1000
          }
          weightStep={settings.weightStepKg}
          onCancel={() => {
            setEntry(null)
            if (entryMode.kind === 'new') patch({ pendingEnd: null })
          }}
          onDiscard={
            entryMode.kind === 'new'
              ? () => {
                  setEntry(null)
                  patch({ setStartedAt: null, pendingEnd: null })
                }
              : undefined
          }
          onSave={async (v) => {
            if (entryMode.kind === 'edit') {
              await db.sets.update(entryMode.set.id, {
                addedWeightKg: v.weightKg,
                reps: v.reps,
                seconds: v.seconds,
                warmup: v.warmup,
              })
              setEntry(null)
              return
            }
            if (!current || live.setStartedAt === null) return
            const end = live.pendingEnd ?? Date.now()
            const restTarget =
              current.defaultSetRestSec !== undefined ? current.defaultSetRestSec : DEFAULT_SET_REST_SEC
            await saveSet(db, {
              sessionId: live.sessionId,
              exerciseId: current.id,
              start: live.setStartedAt,
              end,
              weightKg: v.weightKg,
              reps: v.reps,
              seconds: v.seconds,
              warmup: v.warmup,
              deload: deloadOn,
              plannedRestSec: restTarget,
            })
            setEntry(null)
            patch({ setStartedAt: null, pendingEnd: null, restStartedAt: end, restTargetSec: restTarget })
          }}
        />
      )}

      <Sheet open={rating} onClose={() => setRating(false)} label={t('training.rateTitle')}>
        <div className="stack">
          <h2>{t('training.rateTitle')}</h2>
          <div className="rating-grid">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className="rating-btn" onClick={() => void finish(n)}>
                {n}
              </button>
            ))}
          </div>
          <button type="button" className="link-btn center" onClick={() => void finish(undefined)}>
            {t('training.rateSkip')}
          </button>
          <button type="button" className="link-btn danger center" onClick={() => void discardTraining()}>
            {t('training.discardTraining')}
          </button>
        </div>
      </Sheet>
    </div>
  )
}

// ── Bausteine ───────────────────────────────────────────────────────────────

function ExerciseTitle({ ex, lang, sub }: { ex: Exercise; lang: string; sub: string }) {
  return (
    <div className="exercise-title">
      <h1 className="ex-name">{exerciseName(ex, lang)}</h1>
      <p className="muted small">{sub}</p>
    </div>
  )
}

function NextSetBig({ ex, values, lang }: { ex: Exercise; values: SetValues; lang: string }) {
  const { t } = useTranslation()
  if (ex.kind === 'workout') {
    return values.seconds > 0 ? (
      <div className="next-big">
        <span className="next-num">{formatClock(values.seconds)}</span>
        <span className="next-unit">{t('training.lastTime')}</span>
      </div>
    ) : null
  }
  return (
    <div className="next-big">
      <span className="next-num">{ex.kind === 'isometric' ? `${values.seconds} s` : values.reps}</span>
      <span className="next-unit">
        {ex.kind === 'isometric' ? '' : t('common.reps')}
        {ex.bodyweight && values.weightKg === 0 ? '' : ` · ${formatKg(values.weightKg, lang)} ${t('common.kg')}`}
      </span>
    </div>
  )
}

/** Bestwert und Ziel für den nächsten Satz (TR-06, TR-07, A.2, A.9, A.10). */
function BestLine({
  ex,
  bests,
  planned,
  bodyWeights,
  deload,
  deloadFactor,
  now,
  lang,
}: {
  ex: Exercise
  bests: Bests
  planned: SetValues
  bodyWeights: BodyWeightEntry[]
  deload: boolean
  deloadFactor: number
  now: number
  lang: string
}) {
  const { t } = useTranslation()
  if (ex.kind === 'workout' || bests.allTime <= 0) return null
  const load = setLoad({ addedWeightKg: planned.weightKg, start: now }, ex, bodyWeights)
  if (ex.kind === 'isometric') {
    const best = holdToBeat(bests.holds, load)
    if (best <= 0) return null
    const target = deload ? Math.round(deloadTarget(best, deloadFactor)) : best + 1
    return (
      <div className="best-line">
        {deload ? t('training.deloadTarget', { value: `${target} s` }) : t('training.targetHold', { value: `${target} s` })}
      </div>
    )
  }
  const target1RM = deload ? deloadTarget(bests.current, deloadFactor) : bests.current
  const reps = repsToBeat(target1RM, load)
  return (
    <div className="best-line">
      <span>{t('training.best', { value: `${formatKg(Math.round(bests.current * 10) / 10, lang)} kg` })}</span>
      <span className="best-target">
        {Number.isFinite(reps)
          ? deload
            ? t('training.deloadTarget', { value: `${reps} ${t('common.reps')}` })
            : t('training.targetReps', { count: reps })
          : ''}
      </span>
    </div>
  )
}

function LastTime({ previous, lang, ex }: { previous: SetEntry[]; lang: string; ex: Exercise }) {
  const { t } = useTranslation()
  if (previous.length === 0) return <div className="muted small">{t('training.noHistory')}</div>
  return (
    <div className="muted small last-time">
      {t('training.lastTime')}: {previous.map((s) => `${s.warmup ? '🚀' : ''}${formatSetValues(s, ex, lang)}`).join(', ')}
    </div>
  )
}

interface EntryProps {
  mode: EntryMode
  exercise: Exercise
  defaults: SetValues | null
  bests: Bests | null
  bodyWeights: BodyWeightEntry[]
  deload: boolean
  now: number
  setNumber: number
  durationSec: number
  weightStep: number
  onCancel: () => void
  onDiscard?: () => void
  onSave: (v: { weightKg: number; reps?: number; seconds?: number; warmup: boolean }) => Promise<void>
}

/** Eingabeblatt nach „Fertig“ (TR-04, TR-13). Workouts: nur die Dauer (UE-02a). */
function EntrySheet({
  mode,
  exercise,
  defaults,
  bests,
  bodyWeights,
  deload,
  now,
  setNumber,
  durationSec,
  weightStep,
  onCancel,
  onDiscard,
  onSave,
}: EntryProps) {
  const { t } = useTranslation()
  const kind = exercise.kind
  const timed = kind === 'isometric' || kind === 'workout'
  const init =
    mode.kind === 'edit'
      ? { weightKg: mode.set.addedWeightKg, reps: mode.set.reps ?? 0, seconds: mode.set.seconds ?? 0, warmup: mode.set.warmup }
      : {
          weightKg: kind === 'workout' ? 0 : (defaults?.weightKg ?? 0),
          reps: defaults?.reps ?? 8,
          seconds: Math.round(durationSec),
          warmup: false,
        }
  const [weight, setWeight] = useState(init.weightKg)
  const [reps, setReps] = useState(init.reps)
  const [seconds, setSeconds] = useState(init.seconds)
  const [warmup, setWarmup] = useState(init.warmup)
  const [saving, setSaving] = useState(false)

  // Live-Hinweis auf neuen Bestwert (ab P2)
  let newBest = false
  if (bests && bests.allTime > 0 && !warmup && !deload && mode.kind === 'new') {
    const load = setLoad({ addedWeightKg: weight, start: now }, exercise, bodyWeights)
    if (kind === 'dynamic') newBest = estimate1RM(load, reps) > bests.allTime + 1e-9
    if (kind === 'isometric') newBest = seconds > holdToBeat(bests.holds, load)
  }

  return (
    <Sheet open onClose={onCancel} label={t('training.entryTitle', { n: setNumber })}>
      <div className="stack">
        <div className="sheet-head">
          <h2>{t(mode.kind === 'edit' ? 'training.editTitle' : 'training.entryTitle', { n: setNumber })}</h2>
          <span className="muted small">{t('training.setTime', { time: formatClock(durationSec) })}</span>
        </div>
        {kind !== 'workout' && (
          <Stepper label={t('training.weight')} value={weight} step={weightStep} decimals={2} max={1000} onChange={setWeight} />
        )}
        {timed ? (
          <Stepper
            label={`${kind === 'workout' ? t('training.durationLabel') : t('training.secondsLabel')} · ${formatClock(seconds)}`}
            value={seconds}
            step={kind === 'workout' ? 15 : 5}
            max={4 * 3600}
            onChange={setSeconds}
          />
        ) : (
          <Stepper label={t('training.repsLabel')} value={reps} step={1} max={500} onChange={setReps} />
        )}
        <div className="entry-row">
          {onDiscard ? (
            <button type="button" className="link-btn danger" onClick={onDiscard}>
              {t('training.discard')}
            </button>
          ) : (
            <span />
          )}
          {newBest && <span className="new-best">🏆 {t('training.newBest')}</span>}
          {kind !== 'workout' ? (
            <button
              type="button"
              className={`rocket${warmup ? ' is-active' : ''}`}
              aria-pressed={warmup}
              aria-label={t('training.warmup')}
              title={t('training.warmup')}
              onClick={() => setWarmup((w) => !w)}
            >
              🚀
            </button>
          ) : (
            <span />
          )}
        </div>
        <button
          type="button"
          className="btn-primary btn-big"
          disabled={saving}
          onClick={async () => {
            setSaving(true)
            await onSave({
              weightKg: kind === 'workout' ? 0 : weight,
              reps: timed ? undefined : reps,
              seconds: timed ? seconds : undefined,
              warmup: kind === 'workout' ? false : warmup,
            })
          }}
        >
          {mode.kind === 'edit' ? t('common.save') : t('training.saveAndRest')}
        </button>
      </div>
    </Sheet>
  )
}

/** Vibration (Android) und kurzer Ton, wenn die Pause abgelaufen ist und die App offen ist (PZ-05). */
function useRestAlarm(restStartedAt: number | null, target: number | null, elapsed: number, active: boolean) {
  const fired = useRef<string | null>(null)
  useEffect(() => {
    if (!active || !restStartedAt || !target) return
    const id = `${restStartedAt}-${target}`
    if (elapsed >= target && elapsed < target + 5 && fired.current !== id) {
      fired.current = id
      navigator.vibrate?.([200, 100, 200])
      beep()
    }
  }, [active, restStartedAt, target, elapsed])
}

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.4)
    osc.onended = () => void ctx.close()
  } catch {
    /* kein Ton möglich */
  }
}
