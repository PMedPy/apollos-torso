import { useTranslation } from 'react-i18next'
import { BelvedereIcon, HomeIcon, PlusIcon, SettingsIcon } from './Icons'

export type Page = 'home' | 'belvedere' | 'settings'

interface Props {
  page: Page
  /** Training läuft: „+“ öffnet es statt ein neues zu starten */
  running: boolean
  onNavigate: (page: Page) => void
  onNewTraining: () => void
}

/**
 * Untere Menüleiste aus Kreisen (DS-04). Benachbarte, nicht ausgewählte Kreise
 * verschmelzen zu einer Pille. Reine Formanimation über Radius und Abstand.
 */
export function BottomNav({ page, running, onNavigate, onNewTraining }: Props) {
  const { t } = useTranslation()
  const items: { id: Page; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: t('nav.home'), icon: <HomeIcon /> },
    { id: 'belvedere', label: t('nav.belvedere'), icon: <BelvedereIcon /> },
    { id: 'settings', label: t('nav.settings'), icon: <SettingsIcon /> },
  ]
  const selected = items.findIndex((i) => i.id === page)
  // das „+“ (letzter Platz) ist nie ausgewählt und verschmilzt mit
  const shape = (i: number) =>
    `nav-cell${i === selected ? ' is-active' : ''}${i > 0 && i !== selected && i - 1 !== selected ? ' join-left' : ''}${
      i < items.length && i !== selected && i + 1 !== selected ? ' join-right' : ''
    }`

  return (
    <nav className="bottom-nav" aria-label="Navigation">
      {items.map((item, i) => (
        <button
          key={item.id}
          type="button"
          className={shape(i)}
          aria-label={item.label}
          aria-current={page === item.id ? 'page' : undefined}
          onClick={() => onNavigate(item.id)}
        >
          {item.icon}
        </button>
      ))}
      <button
        type="button"
        className={shape(items.length)}
        aria-label={running ? t('nav.openTraining') : t('nav.newTraining')}
        onClick={onNewTraining}
      >
        <span className={`nav-plus${running ? ' is-running' : ''}`}>
          <PlusIcon />
        </span>
      </button>
    </nav>
  )
}
