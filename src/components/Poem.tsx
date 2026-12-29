import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { POEM, POEM_AUTHOR, POEM_TITLE } from '../data/poem'

/** Zeilen vor jeder Strophe, für das zeilenweise Einblenden */
const LINES_BEFORE = POEM.map((_, s) => POEM.slice(0, s).flat().length)

interface Props {
  onClose: () => void
  /** erster Start: Zeile für Zeile einblenden */
  slow?: boolean
}

/** Rilkes Gedicht im Vollbild (EE-01 beim ersten Start, EE-03 als Easter Egg). */
export function Poem({ onClose, slow }: Props) {
  const { t } = useTranslation()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const step = slow ? 0.55 : 0.05
  return (
    <div className="poem" role="dialog" aria-modal="true" aria-label={POEM_TITLE}>
      <div className="poem-text" lang="de">
        <h1>{POEM_TITLE}</h1>
        {POEM.map((stanza, s) => (
          <p key={stanza[0]}>
            {stanza.map((text, i) => (
              <span key={text} className="poem-line" style={{ animationDelay: `${((LINES_BEFORE[s] + i) * step + 0.3).toFixed(2)}s` }}>
                {text}
              </span>
            ))}
          </p>
        ))}
        <p className="muted small">{POEM_AUTHOR}, 1908</p>
      </div>
      <button type="button" className="btn-secondary" onClick={onClose}>
        {t(slow ? 'poem.continue' : 'poem.close')}
      </button>
    </div>
  )
}
