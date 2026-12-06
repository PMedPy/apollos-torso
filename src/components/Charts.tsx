/**
 * Schlanke SVG-Diagramme für Belvedere (ohne Chart-Bibliothek, offline-fähig).
 */
import { useState } from 'react'

export interface LinePoint {
  x: number
  y: number
  label: string
}

/** Liniendiagramm mit Punkten; Antippen eines Punkts zeigt seinen Wert. */
export function LineChart({ points, format }: { points: LinePoint[]; format: (y: number) => string }) {
  const [active, setActive] = useState<number | null>(null)
  if (points.length === 0) return null
  const W = 320
  const H = 150
  const pad = { l: 8, r: 8, t: 16, b: 22 }
  const ys = points.map((p) => p.y)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const span = maxY - minY || Math.max(1, maxY * 0.1)
  const lo = minY - span * 0.15
  const hi = maxY + span * 0.15
  const xs = points.map((p) => p.x)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const px = (x: number) => (maxX === minX ? W / 2 : pad.l + ((x - minX) / (maxX - minX)) * (W - pad.l - pad.r))
  const py = (y: number) => pad.t + (1 - (y - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join(' ')
  const shown = active ?? points.length - 1

  return (
    <div className="chart">
      <div className="chart-readout">
        <strong>{format(points[shown].y)}</strong> <span className="muted small">{points[shown].label}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Verlauf">
        <line x1={pad.l} x2={W - pad.r} y1={py(maxY)} y2={py(maxY)} className="chart-grid" />
        <line x1={pad.l} x2={W - pad.r} y1={py(minY)} y2={py(minY)} className="chart-grid" />
        <path d={path} className="chart-line" />
        {points.map((p, i) => (
          <circle
            key={i}
            cx={px(p.x)}
            cy={py(p.y)}
            r={i === shown ? 6 : 4}
            className={`chart-dot${i === shown ? ' is-active' : ''}`}
            onClick={() => setActive(i)}
          />
        ))}
        <text x={pad.l} y={H - 6} className="chart-axis">
          {points[0].label}
        </text>
        <text x={W - pad.r} y={H - 6} className="chart-axis" textAnchor="end">
          {points[points.length - 1].label}
        </text>
      </svg>
    </div>
  )
}

export interface BarRow {
  key: string
  label: string
  value: number
}

/** Horizontale Balken mit optionalem Richtwert-Band (z.B. 10–20 Sätze pro Woche). */
export function BarList({ rows, max, band, format }: { rows: BarRow[]; max: number; band?: [number, number]; format: (v: number) => string }) {
  const scale = Math.max(max, 1)
  return (
    <div className="bar-list">
      {rows.map((r) => (
        <div key={r.key} className="bar-row">
          <span className="bar-label">{r.label}</span>
          <span className="bar-track">
            {band && (
              <span
                className="bar-band"
                style={{ left: `${(band[0] / scale) * 100}%`, width: `${(Math.min(band[1], scale) - band[0]) / scale * 100}%` }}
              />
            )}
            <span className="bar-fill" style={{ width: `${Math.min(100, (r.value / scale) * 100)}%` }} />
          </span>
          <span className="bar-value">{format(r.value)}</span>
        </div>
      ))}
    </div>
  )
}

export interface StackRow {
  key: string
  label: string
  parts: number[]
}

/** Gestapelte Balken (z.B. Satzzeit / Satzpausen / Wechsel pro Training). */
export function StackedBars({ rows, legend }: { rows: StackRow[]; legend: string[] }) {
  const max = Math.max(1, ...rows.map((r) => r.parts.reduce((a, b) => a + b, 0)))
  return (
    <div className="stack-bars">
      <div className="stack-legend">
        {legend.map((l, i) => (
          <span key={l} className="small muted">
            <span className={`stack-swatch part-${i}`} /> {l}
          </span>
        ))}
      </div>
      {rows.map((r) => (
        <div key={r.key} className="bar-row">
          <span className="bar-label">{r.label}</span>
          <span className="bar-track">
            {r.parts.map((p, i) => (
              <span key={i} className={`stack-part part-${i}`} style={{ width: `${(p / max) * 100}%` }} />
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}
