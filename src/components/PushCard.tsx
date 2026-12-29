import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { disablePush, enablePush, pushEnabled, pushSupport, scheduleRestPush } from '../lib/push'
import { Segmented } from './Segmented'

/** Einstellung für die Pausen-Benachrichtigung (PZ-08, EI-09). */
export function PushCard({ toast }: { toast: (msg: string) => void }) {
  const { t } = useTranslation()
  const [on, setOn] = useState(pushEnabled)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const support = pushSupport()

  const change = async (value: 'on' | 'off') => {
    if (busy) return
    setError(null)
    if (value === 'off') {
      await disablePush()
      return setOn(false)
    }
    setBusy(true)
    const result = await enablePush()
    setBusy(false)
    setOn(result === 'on')
    if (result !== 'on') setError(t(`push.${result}`))
  }

  return (
    <div className="card stack">
      <h2>{t('push.heading')}</h2>
      {support === 'ok' ? (
        <>
          <Segmented<'on' | 'off'>
            label={t('push.heading')}
            value={on || busy ? 'on' : 'off'}
            options={[
              { value: 'off', label: t('push.off') },
              { value: 'on', label: t('push.on') },
            ]}
            onChange={(v) => void change(v)}
          />
          {on && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                scheduleRestPush(10)
                toast(t('push.testStarted'))
              }}
            >
              {t('push.test')}
            </button>
          )}
          {error && <p className="error-text">{error}</p>}
          <p className="muted small">{t('push.hint')}</p>
        </>
      ) : (
        <p className="muted small">{t(`push.${support}`)}</p>
      )}
    </div>
  )
}
