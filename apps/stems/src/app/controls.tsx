import { KeyboardEvent, PointerEvent, useEffect, useRef } from 'react'
import { MAX_DB, MIN_DB } from './audio/engine'
import styles from './app.module.css'

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v))

/**
 * Fader taper: square-root curve so the useful range (-20..+6 dB) gets most of the
 * travel, as on a hardware console. 0 dB sits at ~83% of the throw.
 */
const RANGE = MAX_DB - MIN_DB
export const dbToFader = (db: number) =>
  Math.pow(clamp((db - MIN_DB) / RANGE, 0, 1), 2)
export const faderToDb = (p: number) => {
  const db = MIN_DB + RANGE * Math.sqrt(clamp(p, 0, 1))
  return Math.round(db * 2) / 2
}

/** Non-passive wheel listener (React's onWheel can't preventDefault). */
const useWheel = (
  ref: React.RefObject<HTMLElement>,
  handler: (dy: number) => void
) => {
  const h = useRef(handler)
  h.current = handler
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      h.current(e.deltaY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref])
}

const FADER_INSET = 6 // px; matches .vFaderSlot top/bottom in CSS
const faderBottom = (p: number) =>
  `calc(${FADER_INSET}px + ${p} * (100% - ${2 * FADER_INSET}px))`

export const VerticalFader = ({
  db,
  onChange,
  label,
}: {
  db: number
  onChange: (db: number) => void
  label: string
}) => {
  const track = useRef<HTMLDivElement>(null)
  const setFromY = (clientY: number) => {
    const rect = track.current?.getBoundingClientRect()
    if (!rect) return
    const travel = rect.height - 2 * FADER_INSET
    onChange(faderToDb(1 - (clientY - rect.top - FADER_INSET) / travel))
  }
  const nudge = (deltaDb: number) =>
    onChange(clamp(db + deltaDb, MIN_DB, MAX_DB))
  useWheel(track, (dy) => nudge(dy < 0 ? 0.5 : -0.5))
  return (
    <div
      ref={track}
      className={styles.vFader}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={MIN_DB}
      aria-valuemax={MAX_DB}
      aria-valuenow={db}
      title="Drag, scroll or use arrow keys. Double-click resets to 0 dB."
      onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setFromY(e.clientY)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) setFromY(e.clientY)
      }}
      onDoubleClick={() => onChange(0)}
      onKeyDown={(e: KeyboardEvent) => {
        const step = e.shiftKey ? 3 : 0.5
        if (e.key === 'ArrowUp') nudge(step)
        else if (e.key === 'ArrowDown') nudge(-step)
        else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div className={styles.vFaderSlot} />
      <div
        className={styles.vFaderZero}
        style={{ bottom: faderBottom(dbToFader(0)) }}
      />
      <div
        className={styles.vFaderCap}
        style={{ bottom: faderBottom(dbToFader(db)) }}
      />
    </div>
  )
}

/** Rotary knob for -1..1 (pan). Drag vertically, scroll, or arrow keys; double-click centers. */
export const PanKnob = ({
  value,
  onChange,
  label,
}: {
  value: number
  onChange: (v: number) => void
  label: string
}) => {
  const el = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; v: number } | null>(null)
  const set = (v: number) => onChange(Math.round(clamp(v, -1, 1) * 100) / 100)
  useWheel(el, (dy) => set(value + (dy < 0 ? 0.05 : -0.05)))
  const angle = value * 135
  const r = 13
  const arc = (a: number) => {
    const rad = ((a - 90) * Math.PI) / 180
    return [16 + r * Math.cos(rad), 16 + r * Math.sin(rad)]
  }
  const [x0, y0] = arc(0)
  const [x1, y1] = arc(angle)
  return (
    <div
      ref={el}
      className={styles.knob}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={value}
      title="Drag up/down. Double-click to center."
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { y: e.clientY, v: value }
      }}
      onPointerMove={(e) => {
        if (drag.current)
          set(drag.current.v + (drag.current.y - e.clientY) / 100)
      }}
      onPointerUp={() => {
        drag.current = null
      }}
      onDoubleClick={() => set(0)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') set(value + 0.05)
        else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft')
          set(value - 0.05)
        else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <svg viewBox="0 0 32 32" width="32" height="32">
        <circle cx="16" cy="16" r={r} className={styles.knobTrack} />
        {Math.abs(angle) > 0.5 && (
          <path
            d={`M ${x0} ${y0} A ${r} ${r} 0 0 ${angle > 0 ? 1 : 0} ${x1} ${y1}`}
            className={styles.knobArc}
          />
        )}
        <line x1="16" y1="16" x2={x1} y2={y1} className={styles.knobPointer} />
      </svg>
    </div>
  )
}
