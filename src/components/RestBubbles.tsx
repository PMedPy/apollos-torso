import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { arcLayout, isSettled, stepBubbles, type Bubble, type Point } from '../lib/bubbles'
import { DEFAULTS } from '../lib/defaults'
import { formatClock } from '../lib/format'

interface Props {
  value: number | null
  onChange: (sec: number | null) => void
}

const SIZE = 62
/** ab dieser Strecke ist es Ziehen, kein Tippen */
const DRAG_PX = 8

/**
 * Pausen-Auswahl als Bubbles (PZ-01, DS-05). null = offene Stoppuhr ohne Ziel (PZ-03).
 */
export function RestBubbles({ value, onChange }: Props) {
  const { t } = useTranslation()
  const trigger = useRef<HTMLButtonElement>(null)
  const [origin, setOrigin] = useState<Point | null>(null)
  // im Trainingsbereich bleiben, damit die Pausenfarbe gilt
  const [host, setHost] = useState<Element | null>(null)
  const label = value === null ? t('training.restOpen') : formatClock(value)

  const open = () => {
    const el = trigger.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setHost(el.closest('.training') ?? document.body)
    setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
  }
  const close = () => {
    setOrigin(null)
    trigger.current?.focus()
  }

  return (
    <>
      <button ref={trigger} type="button" className="chip rest-trigger" aria-haspopup="dialog" aria-expanded={origin !== null} onClick={open}>
        <span className="rest-trigger-dot" aria-hidden="true" />
        {t('training.restSelected', { time: label })}
      </button>
      {origin &&
        host &&
        createPortal(
          <BubbleMenu
            origin={origin}
            value={value}
            onClose={close}
            onPick={(v) => {
              close()
              onChange(v)
            }}
          />,
          host,
        )}
    </>
  )
}

function BubbleMenu({
  origin,
  value,
  onPick,
  onClose,
}: {
  origin: Point
  value: number | null
  onPick: (sec: number | null) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const presets: (number | null)[] = [null, ...DEFAULTS.restPresetsSec]
  const isCustom = value !== null && !DEFAULTS.restPresetsSec.includes(value as never)
  const count = presets.length + 1

  const [homes] = useState(() => arcLayout(count, origin, { width: window.innerWidth, height: window.innerHeight }, SIZE))
  const [start] = useState<Bubble[]>(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const from = calm ? 1 : 0.1
    return homes.map((h) => ({ x: origin.x + (h.x - origin.x) * from, y: origin.y + (h.y - origin.y) * from, vx: 0, vy: 0 }))
  })
  const state = useRef(start)
  const els = useRef<(HTMLButtonElement | null)[]>([])
  const drag = useRef<{ index: number; dx: number; dy: number; from: Point; moved: boolean } | null>(null)
  const frame = useRef(0)

  // Positionen direkt ins DOM schreiben: kein React-Rendern pro Bild (NF-04)
  const place = () =>
    state.current.forEach((b, i) => {
      const el = els.current[i]
      if (el) el.style.transform = `translate(${b.x - SIZE / 2}px, ${b.y - SIZE / 2}px)`
    })
  const animate = () => {
    cancelAnimationFrame(frame.current)
    let last = performance.now()
    const tick = (now: number) => {
      state.current = stepBubbles(state.current, homes, drag.current?.index ?? null, (now - last) / 1000, SIZE)
      last = now
      place()
      if (drag.current || !isSettled(state.current, homes)) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  useEffect(() => {
    place()
    animate()
    els.current[0]?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame.current)
      window.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Öffnen
  }, [])

  const pick = (i: number) => {
    if (i < presets.length) return onPick(presets[i])
    const input = window.prompt(t('training.restCustomPrompt'), value ? String(value) : '150')
    if (input === null) return
    const n = Math.round(Number(input.replace(',', '.')))
    if (Number.isFinite(n) && n > 0 && n <= 3600) onPick(n)
  }

  return (
    <div className="bubble-layer" role="dialog" aria-modal="true" aria-label={t('training.pause')} onClick={onClose}>
      {homes.map((_, i) => {
        const preset = presets[i]
        const active = i < presets.length ? value === preset : isCustom
        const text =
          i === presets.length ? (isCustom ? formatClock(value) : t('training.restCustom')) : preset === null ? t('training.restOpen') : formatClock(preset)
        return (
          <button
            key={i}
            ref={(el) => {
              els.current[i] = el
            }}
            type="button"
            aria-pressed={active}
            className={`bubble${active ? ' is-active' : ''}`}
            style={{ width: SIZE, height: SIZE }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              const b = state.current[i]
              drag.current = { index: i, dx: b.x - e.clientX, dy: b.y - e.clientY, from: { x: e.clientX, y: e.clientY }, moved: false }
              animate()
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d || d.index !== i) return
              if (Math.hypot(e.clientX - d.from.x, e.clientY - d.from.y) > DRAG_PX) d.moved = true
              if (d.moved) state.current[i] = { x: e.clientX + d.dx, y: e.clientY + d.dy, vx: 0, vy: 0 }
            }}
            onPointerUp={() => {
              // `moved` bis zum folgenden click merken
              const moved = drag.current?.moved ?? false
              drag.current = null
              els.current[i]?.toggleAttribute('data-dragged', moved)
            }}
            onPointerCancel={() => {
              drag.current = null
            }}
            onClick={(e) => {
              e.stopPropagation()
              const el = e.currentTarget
              if (el.hasAttribute('data-dragged')) return el.removeAttribute('data-dragged')
              pick(i)
            }}
          >
            {text}
          </button>
        )
      })}
    </div>
  )
}
