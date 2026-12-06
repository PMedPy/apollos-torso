import type { Exercise, SetEntry } from '../db/model'
import { formatClock, formatKg } from './format'

/** Satz als Text: „10 × 56 kg“, „45 s“ (isometrisch), „5:00“ (Workout). */
export function formatSetValues(
  s: Pick<SetEntry, 'addedWeightKg' | 'reps' | 'seconds'>,
  ex: Pick<Exercise, 'kind' | 'bodyweight'> | undefined,
  lang: string,
): string {
  if (ex?.kind === 'workout') return formatClock(s.seconds ?? 0)
  const amount = ex?.kind === 'isometric' ? `${s.seconds ?? 0} s` : `${s.reps ?? 0}`
  const weight = ex?.bodyweight && s.addedWeightKg === 0 ? '' : ` × ${formatKg(s.addedWeightKg, lang)} kg`
  return `${amount}${weight}`
}
