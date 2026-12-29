import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

const DURATION_MS = 1500

/** Kurzer Splash bei jedem Start (EE-02). Ein Tap überspringt ihn. */
export function Splash({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  useEffect(() => {
    const id = window.setTimeout(onDone, DURATION_MS)
    return () => window.clearTimeout(id)
  }, [onDone])
  return (
    <div className="splash" onPointerDown={onDone}>
      <p>{t('app.motto')}</p>
    </div>
  )
}
