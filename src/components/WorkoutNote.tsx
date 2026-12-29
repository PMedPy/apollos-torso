import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate } from '../lib/format'
import { isWritten, MAX_TITLE } from '../lib/journal'
import { clampOffset, swipeCloses } from '../lib/swipe'
import type { NoteValues } from '../lib/workoutNote'

/** Kleiner Punkt am Rand der Trainingsseite, gefüllt sobald etwas notiert ist (TB-01). */
export function NoteDot({
  note,
  open,
  dotRef,
  onOpen,
}: {
  note: NoteValues | null
  open: boolean
  dotRef: RefObject<HTMLSpanElement | null>
  onOpen: () => void
}) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      className={`note-dot${note && isWritten(note) ? ' is-written' : ''}${open ? ' is-open' : ''}`}
      aria-label={t('journal.openNote')}
      disabled={!note}
      onClick={onOpen}
    >
      <span ref={dotRef}>
        <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 19l1-4L16.5 4.5l3 3L9 18z" />
        </svg>
      </span>
    </button>
  )
}

interface PanelProps {
  note: NoteValues
  start: number
  /** der Punkt, aus dem die Fläche aufploppt und in den sie zurückschrumpft */
  dotRef: RefObject<HTMLSpanElement | null>
  onChange: (p: Partial<NoteValues>) => void
  onClose: () => void
}

/** Nur wischen, wo der Finger nicht gerade den Text scrollt. */
function textScrolls(area: HTMLTextAreaElement, dx: number, dy: number): boolean {
  if (Math.abs(dx) > Math.abs(dy)) return false
  if (dy > 0) return area.scrollTop > 0
  return area.scrollTop + area.clientHeight < area.scrollHeight - 1
}

/** So lange still gehalten heißt: Text markieren, nicht wischen. */
const LONG_PRESS_MS = 400

/** Schwebende Notizfläche über zwei Dritteln des Bildschirms (TB-01, TB-03). */
export function NotePanel({ note, start, dotRef, onChange, onClose }: PanelProps) {
  const { t, i18n } = useTranslation()
  const panel = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLTextAreaElement>(null)
  const offset = useRef({ x: 0, y: 0 })
  const closing = useRef(false)
  const done = useRef(onClose)
  useEffect(() => {
    done.current = onClose
  })

  const place = (x: number, y: number) => {
    offset.current = { x, y }
    if (panel.current) panel.current.style.transform = `translate(${x}px, ${y}px)`
  }

  /** Transformation, mit der die Fläche genau auf dem Punkt liegt */
  const onDot = useCallback((): Keyframe => {
    const el = panel.current
    const dot = dotRef.current?.getBoundingClientRect()
    if (!el || !dot || !el.offsetWidth) return { transform: 'scale(0.1)', opacity: 0 }
    const x = dot.left + dot.width / 2 - (el.offsetLeft + el.offsetWidth / 2)
    const y = dot.top + dot.height / 2 - (el.offsetTop + el.offsetHeight / 2)
    return {
      transform: `translate(${x}px, ${y}px) scale(${dot.width / el.offsetWidth}, ${dot.height / el.offsetHeight})`,
      borderRadius: '50%',
      opacity: 0.4,
    }
  }, [dotRef])

  const shrink = useCallback(() => {
    const el = panel.current
    if (closing.current) return
    closing.current = true
    if (!el) return done.current()
    text.current?.blur()
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.style.transition = 'none'
    const run = el.animate([{ transform: getComputedStyle(el).transform }, onDot()], {
      duration: calm ? 1 : 240,
      easing: 'cubic-bezier(0.4, 0, 0.6, 1)',
      fill: 'forwards',
    })
    run.onfinish = () => done.current()
  }, [onDot])

  // Handytastatur: Fläche mittig in den sichtbaren Teil des Bildschirms setzen
  useLayoutEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    let height = vv.height
    const fit = () => {
      panel.current?.style.setProperty('--visible', `${vv.height}px`)
      panel.current?.style.setProperty('--visible-top', `${vv.offsetTop}px`)
      if (vv.height !== height) place(0, 0)
      height = vv.height
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
    }
  }, [])

  // Aus dem Punkt aufploppen
  useLayoutEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const run = panel.current?.animate([onDot(), { transform: 'none', opacity: 1 }], {
      duration: calm ? 1 : 340,
      easing: 'cubic-bezier(0.34, 1.25, 0.5, 1)',
    })
    return () => run?.cancel()
  }, [onDot])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && shrink()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shrink])

  // Eigene Listener, weil React touchmove passiv anmeldet und preventDefault dann nicht wirkt
  useEffect(() => {
    const el = panel.current
    if (!el) return
    let from: { x: number; y: number; at: number; base: { x: number; y: number }; inText: boolean } | null = null
    let dragging = false

    const begin = (x: number, y: number, at: number, inText: boolean) => {
      dragging = false
      from = closing.current ? null : { x, y, at, base: offset.current, inText }
    }
    /** true = die Fläche folgt dem Finger */
    const move = (x: number, y: number, at: number): boolean => {
      if (!from) return false
      const dx = x - from.x
      const dy = y - from.y
      if (!dragging) {
        if (Math.hypot(dx, dy) < 6) return false
        if (from.inText && text.current && (at - from.at > LONG_PRESS_MS || textScrolls(text.current, dx, dy))) {
          from = null
          return false
        }
        dragging = true
        el.style.transition = 'none'
      }
      place(from.base.x + dx, from.base.y + dy)
      return true
    }
    const end = (at: number) => {
      if (!from || !dragging) return void (from = null)
      const { x, y } = offset.current
      const closes = swipeCloses(x - from.base.x, y - from.base.y, at - from.at)
      from = null
      dragging = false
      if (closes) return shrink()
      el.style.transition = ''
      place(
        clampOffset(x, el.offsetLeft, el.offsetWidth, window.innerWidth),
        clampOffset(y, el.offsetTop, el.offsetHeight, window.innerHeight),
      )
    }
    const cancel = () => {
      if (from && dragging) place(from.base.x, from.base.y)
      from = null
      dragging = false
      el.style.transition = ''
    }

    const touchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return cancel()
      begin(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp, e.target === text.current)
    }
    const touchMove = (e: TouchEvent) => {
      if (move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp) && e.cancelable) e.preventDefault()
    }
    const touchEnd = (e: TouchEvent) => end(e.timeStamp)
    // Maus: am Rand und an der Kopfzeile ziehen, in den Textfeldern markiert sie wie gewohnt
    const mouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('input, textarea, button')) return
      e.preventDefault()
      begin(e.clientX, e.clientY, e.timeStamp, false)
    }
    const mouseMove = (e: MouseEvent) => void move(e.clientX, e.clientY, e.timeStamp)
    const mouseUp = (e: MouseEvent) => end(e.timeStamp)

    el.addEventListener('touchstart', touchStart, { passive: true })
    el.addEventListener('touchmove', touchMove, { passive: false })
    el.addEventListener('touchend', touchEnd)
    el.addEventListener('touchcancel', cancel)
    el.addEventListener('mousedown', mouseDown)
    window.addEventListener('mousemove', mouseMove)
    window.addEventListener('mouseup', mouseUp)
    return () => {
      el.removeEventListener('touchstart', touchStart)
      el.removeEventListener('touchmove', touchMove)
      el.removeEventListener('touchend', touchEnd)
      el.removeEventListener('touchcancel', cancel)
      el.removeEventListener('mousedown', mouseDown)
      window.removeEventListener('mousemove', mouseMove)
      window.removeEventListener('mouseup', mouseUp)
    }
  }, [shrink])

  return (
    <div className="note-backdrop" onClick={shrink}>
      <div
        ref={panel}
        className="note-panel"
        role="dialog"
        aria-modal="true"
        aria-label={t('journal.noteTitle')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <input
            className="note-title"
            maxLength={MAX_TITLE}
            aria-label={t('journal.titleLabel')}
            placeholder={formatDate(start, i18n.language)}
            value={note.title}
            onChange={(e) => onChange({ title: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && text.current?.focus()}
          />
          <button type="button" className="note-min" aria-label={t('journal.minimize')} onClick={shrink}>
            <span />
          </button>
        </div>
        <textarea
          ref={text}
          className="note-text"
          aria-label={t('journal.noteTitle')}
          placeholder={t('journal.placeholder')}
          value={note.text}
          onChange={(e) => onChange({ text: e.target.value })}
        />
      </div>
    </div>
  )
}
