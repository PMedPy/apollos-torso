import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDb } from '../db/DbContext'
import { MAX_NAME, renameSession } from '../lib/training'
import { Sheet } from './Sheet'

interface RenameProps {
  sessionId: string
  /** vorausgefüllter Name */
  initial: string
  onClose: () => void
}

/** Namen eines Trainings ändern (TR-16). Leer lassen entfernt den Namen. */
export function RenameSheet({ sessionId, initial, onClose }: RenameProps) {
  const { t } = useTranslation()
  const db = useDb()
  const [name, setName] = useState(initial)
  return (
    <Sheet open onClose={onClose} label={t('naming.title')}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void renameSession(db, sessionId, name).then(onClose)
        }}
      >
        <h2>{t('naming.title')}</h2>
        <input
          className="text-input"
          autoFocus
          maxLength={MAX_NAME}
          aria-label={t('naming.title')}
          placeholder={t('naming.placeholder')}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn-primary btn-big">
          {t('common.save')}
        </button>
        <button type="button" className="link-btn center" onClick={onClose}>
          {t('common.cancel')}
        </button>
      </form>
    </Sheet>
  )
}

/** Nach dem Training: „Training benennen?“ mit Ja und Nein (TR-17). Das Training ist da schon gespeichert. */
export function AskNameSheet({ sessionId, initial, onClose }: RenameProps) {
  const { t } = useTranslation()
  const [yes, setYes] = useState(false)
  if (yes) return <RenameSheet sessionId={sessionId} initial={initial} onClose={onClose} />
  return (
    <Sheet open onClose={onClose} label={t('naming.ask')}>
      <div className="stack">
        <h2>{t('naming.ask')}</h2>
        <div className="yes-no">
          <button type="button" className="btn-secondary btn-big" onClick={onClose}>
            {t('naming.no')}
          </button>
          <button type="button" className="btn-primary btn-big" onClick={() => setYes(true)}>
            {t('naming.yes')}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
