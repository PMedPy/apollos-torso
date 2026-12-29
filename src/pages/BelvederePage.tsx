import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BarList, LineChart, StackedBars } from '../components/Charts'
import { Segmented } from '../components/Segmented'
import { useDb } from '../db/DbContext'
import { MUSCLE_GROUPS, REGIONS, type Exercise, type Region } from '../db/model'
import { computeBests } from '../lib/bests'
import { exerciseName } from '../lib/exercises'
import { formatClock, formatDate, formatKg } from '../lib/format'
import { useNow } from '../lib/live'
import {
  averageSetRest,
  changesForSession,
  heatLevel,
  heatThresholds,
  lastWeeks,
  muscleSets,
  periodStats,
  progression,
  regionSets,
  startOfMonth,
  startOfWeek,
  weekStart,
  weeklySetCounts,
  DAY_MS,
} from '../lib/stats'
import { timeSplit } from '../lib/training'

const WEEKS = 52
const PER_ROW = 13

/** Belvedere – die schöne Aussicht auf den eigenen Fortschritt (Lastenheft 6.6). */
export function BelvederePage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const db = useDb()
  const now = useNow(60_000)

  const data = useLiveQuery(async () => {
    const [sessions, sets, exercises, bodyWeights] = await Promise.all([
      db.sessions.toArray(),
      db.sets.toArray(),
      db.exercises.toArray(),
      db.bodyWeights.orderBy('date').toArray(),
    ])
    const done = new Set(sessions.filter((s) => s.end !== undefined).map((s) => s.id))
    return {
      sessions: sessions.filter((s) => s.end !== undefined).sort((a, b) => a.start - b.start),
      sets: sets.filter((s) => done.has(s.sessionId)).sort((a, b) => a.start - b.start),
      exercises,
      bodyWeights,
    }
  }, [db])

  const exMap = useMemo(() => new Map((data?.exercises ?? []).map((e) => [e.id, e])), [data])
  const [period, setPeriod] = useState<'week' | 'month'>('week')
  const [muscleWeek, setMuscleWeek] = useState<'this' | 'last'>('this')
  const [muscleView, setMuscleView] = useState<'muscles' | 'regions'>('muscles')
  const [adjusted, setAdjusted] = useState(false)
  const [selectedWeek, setSelectedWeek] = useState<string | null>(null)
  const [exerciseId, setExerciseId] = useState<string | null>(null)

  if (!data) return null
  const { sessions, sets, bodyWeights } = data

  if (sessions.length === 0) {
    return (
      <section className="page">
        <BelvedereHeader />
        <div className="card">
          <p className="muted">{t('belvedere.empty')}</p>
        </div>
      </section>
    )
  }

  // ── Kennzahlen (O-6) ──────────────────────────────────────
  const from = period === 'week' ? startOfWeek(now) : startOfMonth(now)
  const kpi = periodStats(sessions, sets, exMap, bodyWeights, from, now + DAY_MS)

  // ── Wochen-Matrix (ST-08) ─────────────────────────────────
  const weeks = lastWeeks(now, WEEKS)
  const counts = weeklySetCounts(sets, exMap)
  const thresholds = heatThresholds([...counts.values()])
  const personal = [...counts.values()].filter((v) => v > 0).length >= 8
  const rows: string[][] = []
  for (let i = 0; i < weeks.length; i += PER_ROW) rows.push(weeks.slice(i, i + PER_ROW))
  const detailWeek = selectedWeek ?? weekStart(now)
  const detailFrom = new Date(`${detailWeek}T00:00:00`).getTime()
  const detail = periodStats(sessions, sets, exMap, bodyWeights, detailFrom, detailFrom + 7 * DAY_MS)

  // ── Sätze pro Muskelgruppe (A.12) ─────────────────────────
  const thisWeekFrom = startOfWeek(now)
  const mFrom = muscleWeek === 'this' ? thisWeekFrom : thisWeekFrom - 7 * DAY_MS
  const mSets = muscleSets(
    sets.filter((s) => s.start >= mFrom && s.start < mFrom + 7 * DAY_MS),
    exMap,
  )
  const muscleRows =
    muscleView === 'muscles'
      ? MUSCLE_GROUPS.map((m) => ({ key: m, label: t(`muscle.${m}`), value: mSets[m] }))
      : (Object.keys(REGIONS) as Region[]).map((r) => ({ key: r, label: t(`region.${r}`), value: regionSets(mSets)[r] }))
  const muscleMax = Math.max(muscleView === 'muscles' ? 20 : 40, ...muscleRows.map((r) => r.value))

  // ── Letztes Training (A.11) ───────────────────────────────
  const lastSession = sessions[sessions.length - 1]
  const changes = changesForSession(lastSession.id, sets, exMap, bodyWeights, adjusted)

  // ── Übungsverlauf (ST-02) ─────────────────────────────────
  const trackable = data.exercises
    .filter((e) => e.kind !== 'workout' && sets.some((s) => s.exerciseId === e.id && !s.warmup))
    .sort((a, b) => exerciseName(a, lang).localeCompare(exerciseName(b, lang)))
  const sessionCount = (id: string) => new Set(sets.filter((s) => s.exerciseId === id).map((s) => s.sessionId)).size
  const mostTrained = [...trackable].sort((a, b) => Number(b.kind === 'dynamic') - Number(a.kind === 'dynamic') || sessionCount(b.id) - sessionCount(a.id))[0]
  const chosen: Exercise | undefined = exMap.get(exerciseId ?? '') ?? mostTrained
  const points = chosen ? progression(chosen, sets, exMap, bodyWeights) : []
  const unit = chosen?.kind === 'isometric' ? 's' : 'kg'
  // wie auf der Trainingsseite: letzte 5 Ausführungen, nicht ermüdungsbereinigt (A.4)
  const recentBest = chosen && !adjusted ? computeBests(chosen, sets.filter((s) => s.exerciseId === chosen.id), bodyWeights).current : 0
  const fmtValue = (v: number) => (unit === 's' ? `${Math.round(v)} s` : `${formatKg(Math.round(v * 10) / 10, lang)} kg`)

  // ── Zeit (ST-03, ST-04) ───────────────────────────────────
  const recent = sessions.slice(-6).reverse()
  const timeRows = recent.map((s) => {
    const split = timeSplit(sets.filter((x) => x.sessionId === s.id))
    return { key: s.id, label: shortDate(s.start, lang), parts: [split.workSec, split.setRestSec, split.transitionSec] }
  })
  const rests = [...averageSetRest(sets)]
    .map(([id, sec]) => ({ id, sec, ex: exMap.get(id) }))
    .filter((r) => r.ex && r.ex.kind !== 'workout')
    .sort((a, b) => exerciseName(a.ex, lang).localeCompare(exerciseName(b.ex, lang)))

  return (
    <section className="page belvedere">
      <BelvedereHeader />

      {/* Kennzahlen */}
      <div className="card stack">
        <Segmented<'week' | 'month'>
          label={t('belvedere.period')}
          value={period}
          options={[
            { value: 'week', label: t('belvedere.thisWeek') },
            { value: 'month', label: t('belvedere.thisMonth') },
          ]}
          onChange={setPeriod}
        />
        <div className="kpi-grid">
          <Kpi label={t('belvedere.trainings')} value={String(kpi.sessions)} />
          <Kpi label={t('belvedere.sets')} value={String(kpi.sets)} />
          <Kpi label={t('belvedere.volume')} value={`${formatKg(Math.round(kpi.volumeKg / 100) / 10, lang)} t`} />
          <Kpi label={t('belvedere.time')} value={formatHours(kpi.trainingSec)} />
        </div>
      </div>

      {/* Wochen-Matrix */}
      <div className="card stack">
        <h2>{t('belvedere.weeksTitle')}</h2>
        <div className="heatmap" role="grid" aria-label={t('belvedere.weeksTitle')}>
          {rows.map((row) => (
            <div key={row[0]} className="heat-row" role="row">
              <span className="heat-month">{monthLabel(row[0], lang)}</span>
              {row.map((w) => {
                const v = counts.get(w) ?? 0
                const isFuture = new Date(`${w}T00:00:00`).getTime() > now
                return (
                  <button
                    key={w}
                    type="button"
                    role="gridcell"
                    className={`heat-cell level-${heatLevel(v, thresholds)}${w === detailWeek ? ' is-selected' : ''}`}
                    disabled={isFuture}
                    aria-label={`${formatDate(new Date(`${w}T12:00:00`).getTime(), lang)}: ${v}`}
                    onClick={() => setSelectedWeek(w)}
                  />
                )
              })}
            </div>
          ))}
        </div>
        <div className="heat-legend small muted">
          <span>{t('belvedere.less')}</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className={`heat-cell level-${l} is-legend`} />
          ))}
          <span>{t('belvedere.more')}</span>
        </div>
        <p className="small muted">
          {personal
            ? t('belvedere.levelsPersonal')
            : t('belvedere.levelsFixed', { a: thresholds[1], b: thresholds[2], c: thresholds[3] })}
        </p>
        <div className="week-detail">
          <strong>{weekRange(detailWeek, lang)}</strong>
          <span className="muted small">
            {t('belvedere.sets')} {detail.sets} · {t('belvedere.trainings')} {detail.sessions} · {formatHours(detail.trainingSec)}
          </span>
        </div>
      </div>

      {/* Sätze pro Muskelgruppe */}
      <div className="card stack">
        <h2>{t('belvedere.muscleTitle')}</h2>
        <div className="seg-row">
          <Segmented<'this' | 'last'>
            label={t('belvedere.muscleTitle')}
            value={muscleWeek}
            options={[
              { value: 'this', label: t('belvedere.thisWeek') },
              { value: 'last', label: t('belvedere.lastWeek') },
            ]}
            onChange={setMuscleWeek}
          />
          <Segmented<'muscles' | 'regions'>
            label={t('belvedere.muscleView')}
            value={muscleView}
            options={[
              { value: 'muscles', label: t('belvedere.muscles') },
              { value: 'regions', label: t('belvedere.regions') },
            ]}
            onChange={setMuscleView}
          />
        </div>
        <BarList
          rows={muscleRows}
          max={muscleMax}
          band={muscleView === 'muscles' ? [10, 20] : undefined}
          format={(v) => formatKg(v, lang)}
        />
        {muscleView === 'muscles' && <p className="small muted">{t('belvedere.muscleHint')}</p>}
      </div>

      {/* Letztes Training im Vergleich */}
      <div className="card stack">
        <div className="row-between">
          <h2>{t('belvedere.lastTitle')}</h2>
          <span className="muted small">
            {lastSession.name && `${lastSession.name} · `}
            {formatDate(lastSession.start, lang)}
          </span>
        </div>
        <AdjustToggle adjusted={adjusted} onChange={setAdjusted} />
        {changes.length === 0 && <p className="muted small">{t('belvedere.lastEmpty')}</p>}
        {changes.map((c) => {
          const pct = Math.round(c.pct * 10) / 10 || 0
          const dir = Math.abs(pct) < 2 ? 'flat' : pct > 0 ? 'up' : 'down'
          return (
            <div key={c.exerciseId} className="change-row">
              <span>{exerciseName(exMap.get(c.exerciseId), lang)}</span>
              <span className={`change-pct is-${dir}`}>
                {dir === 'up' ? '▲' : dir === 'down' ? '▼' : '▶'} {pct > 0 ? '+' : ''}
                {pct.toFixed(1).replace('.', lang === 'de' ? ',' : '.')} %
              </span>
            </div>
          )
        })}
        <p className="small muted">{t('belvedere.lastHint')}</p>
      </div>

      {/* Übungsverlauf */}
      {trackable.length > 0 && chosen && (
        <div className="card stack">
          <h2>{t('belvedere.progressTitle')}</h2>
          <select className="text-input" value={chosen.id} onChange={(e) => setExerciseId(e.target.value)} aria-label={t('belvedere.progressTitle')}>
            {trackable.map((e) => (
              <option key={e.id} value={e.id}>
                {exerciseName(e, lang)}
              </option>
            ))}
          </select>
          <AdjustToggle adjusted={adjusted} onChange={setAdjusted} />
          <LineChart
            points={points.map((p) => ({ x: p.at, y: adjusted ? p.bestAdjusted : p.best, label: formatDate(p.at, lang) }))}
            format={fmtValue}
          />
          <p className="small muted">
            {chosen.kind === 'isometric' ? t('belvedere.progressHintIso') : t('belvedere.progressHint')}
            {recentBest > 0 && ` · ${t('belvedere.recentBest')}: ${fmtValue(recentBest)}`}
            {points.length > 0 && ` · ${t('belvedere.allTime')}: ${fmtValue(Math.max(...points.map((p) => (adjusted ? p.bestAdjusted : p.best))))}`}
          </p>
        </div>
      )}

      {/* Zeit */}
      <div className="card stack">
        <h2>{t('belvedere.timeTitle')}</h2>
        <StackedBars rows={timeRows} legend={[t('home.work'), t('home.setRest'), t('home.transition')]} />
        {rests.length > 0 && (
          <>
            <h3 className="sub-title">{t('belvedere.restTitle')}</h3>
            {rests.map((r) => (
              <div key={r.id} className="change-row">
                <span>{exerciseName(r.ex, lang)}</span>
                <span className="muted">{formatClock(r.sec)}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  )
}

function BelvedereHeader() {
  const { t } = useTranslation()
  return (
    <header className="page-header">
      <h1 className="wordmark">{t('nav.belvedere')}</h1>
      <p className="motto">{t('belvedere.subtitle')}</p>
    </header>
  )
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
    </div>
  )
}

function AdjustToggle({ adjusted, onChange }: { adjusted: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <Segmented<'raw' | 'adjusted'>
      label={t('belvedere.adjust')}
      value={adjusted ? 'adjusted' : 'raw'}
      options={[
        { value: 'raw', label: t('belvedere.raw') },
        { value: 'adjusted', label: t('belvedere.adjusted') },
      ]}
      onChange={(v) => onChange(v === 'adjusted')}
    />
  )
}

function formatHours(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.round((sec % 3600) / 60)
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`
}

function monthLabel(week: string, lang: string): string {
  return new Date(`${week}T12:00:00`).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { month: 'short' })
}

function weekRange(week: string, lang: string): string {
  const start = new Date(`${week}T12:00:00`)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  const f = (d: Date) => d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { day: 'numeric', month: 'short' })
  return `${f(start)} – ${f(end)}`
}

function shortDate(ts: number, lang: string): string {
  return new Date(ts).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { day: '2-digit', month: '2-digit' })
}
