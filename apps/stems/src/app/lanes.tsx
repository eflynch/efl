import { PointerEvent, useEffect, useRef } from 'react'
import { useEngine, useEngineState } from './engine-context'
import { formatTime } from './format'
import { useFrame } from './use-frame'
import { Comment } from './use-comments'
import { clampView, inView, timeToPercent, useView, View } from './view'
import styles from './app.module.css'

const fractionFromEvent = (e: PointerEvent<HTMLElement>) => {
  const rect = e.currentTarget.getBoundingClientRect()
  return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
}

const timeFromEvent = (e: PointerEvent<HTMLElement>, view: View) =>
  view.start + fractionFromEvent(e) * view.duration

/** Click or drag to seek. */
const useSeekHandlers = () => {
  const engine = useEngine()
  const { view } = useView()
  return {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      engine.seek(timeFromEvent(e, view))
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        engine.seek(timeFromEvent(e, view))
      }
    },
  }
}

const TICK_STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300]

const formatTick = (t: number, step: number) => {
  if (step >= 1) return formatTime(t)
  const frac = (t % 1).toFixed(step < 0.5 ? 2 : 1).slice(1)
  return formatTime(t) + frac
}

export const Ruler = () => {
  const { view } = useView()
  const seek = useSeekHandlers()
  const step = TICK_STEPS.find((c) => view.duration / c <= 14) ?? 600
  const ticks = []
  const end = view.start + view.duration
  // Use integer multiples of step to avoid floating point drift.
  for (let i = Math.ceil(view.start / step); i * step <= end; i++)
    ticks.push(i * step)
  return (
    <div className={styles.ruler} {...seek}>
      {ticks.map((t) => (
        <span
          key={t}
          className={styles.tick}
          style={{ left: `${timeToPercent(t, view)}%` }}
        >
          {formatTick(t, step)}
        </span>
      ))}
    </div>
  )
}

/** Overview bar: shows the visible window within the song; drag to scroll, click to jump. */
export const Scrollbar = () => {
  const { duration } = useEngineState()
  const { view, setView } = useView()
  const drag = useRef<{ x: number; start: number; width: number } | null>(null)
  const zoomed = view.duration < duration
  return (
    <div
      className={styles.scrollbar}
      onPointerDown={(e) => {
        if (!zoomed) return
        const rect = e.currentTarget.getBoundingClientRect()
        e.currentTarget.setPointerCapture(e.pointerId)
        let start = view.start
        if (e.target === e.currentTarget) {
          // Clicked outside the thumb: center the view there.
          start =
            ((e.clientX - rect.left) / rect.width) * duration -
            view.duration / 2
          setView(clampView({ start, duration: view.duration }, duration))
        }
        drag.current = { x: e.clientX, start, width: rect.width }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const start = d.start + ((e.clientX - d.x) / d.width) * duration
        setView(clampView({ start, duration: view.duration }, duration))
      }}
      onPointerUp={() => {
        drag.current = null
      }}
    >
      {zoomed && (
        <div
          className={styles.scrollThumb}
          style={{
            left: `${(view.start / duration) * 100}%`,
            width: `${(view.duration / duration) * 100}%`,
          }}
        />
      )}
    </div>
  )
}

export const Playhead = () => {
  const { view } = useView()
  const ref = useRef<HTMLDivElement>(null)
  useFrame((position) => {
    if (!ref.current) return
    ref.current.style.display = inView(position, view) ? 'block' : 'none'
    ref.current.style.left = `${timeToPercent(position, view)}%`
  })
  return <div ref={ref} className={styles.playhead} />
}

export const CommentLane = ({
  comments,
  stemId,
  color,
  selectedId,
  onAdd,
  onSelect,
}: {
  comments: Comment[]
  stemId: string | null
  color?: string
  selectedId: string | null
  onAdd: (t: number, stemId: string | null) => void
  onSelect: (c: Comment) => void
}) => {
  const { view } = useView()
  const mine = comments.filter(
    (c) => c.stemId === stemId && c.parentId === null && inView(c.t, view)
  )
  return (
    <div
      className={`${styles.commentLane} ${
        stemId === null ? styles.songLane : ''
      }`}
      title="Click to comment at this time"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onAdd(timeFromEvent(e, view), stemId)
      }}
    >
      {mine.map((c) => (
        <button
          key={c.id}
          className={`${styles.marker} ${
            c.id === selectedId ? styles.markerSelected : ''
          }`}
          style={{ left: `${timeToPercent(c.t, view)}%`, background: color }}
          title={`${formatTime(c.t)} ${c.authorName}: ${c.text}`}
          onClick={() => onSelect(c)}
        />
      ))}
    </div>
  )
}

type PeakFn = (t0: number, t1: number) => [number, number]

const drawWaveform = (
  canvas: HTMLCanvasElement,
  peakRange: PeakFn,
  view: View,
  color: string
) => {
  const dpr = window.devicePixelRatio || 1
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx || width === 0) return
  ctx.scale(dpr, dpr)
  ctx.fillStyle = color
  const mid = height / 2
  const secondsPerPixel = view.duration / width
  for (let x = 0; x < width; x++) {
    const t0 = view.start + x * secondsPerPixel
    const [lo, hi] = peakRange(t0, t0 + secondsPerPixel)
    const top = mid - hi * mid
    const bottom = mid - lo * mid
    ctx.fillRect(x, top, 1, Math.max(1, bottom - top))
  }
}

export const Waveform = ({
  stemId,
  color,
}: {
  stemId: string
  color: string
}) => {
  const engine = useEngine()
  const { detailVersion } = useEngineState()
  const { view } = useView()
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewRef = useRef(view)
  viewRef.current = view
  const seek = useSeekHandlers()

  // Redraw on resize.
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const peaks: PeakFn = (t0, t1) => engine.peakRange(stemId, t0, t1)
    const ro = new ResizeObserver(() =>
      drawWaveform(el, peaks, viewRef.current, color)
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [engine, stemId, color])

  // Redraw on view change, or when a track's audio loads.
  useEffect(() => {
    if (!canvas.current) return
    drawWaveform(
      canvas.current,
      (t0, t1) => engine.peakRange(stemId, t0, t1),
      view,
      color
    )
  }, [engine, stemId, view, color, detailVersion])

  return (
    <div className={styles.waveform} {...seek}>
      <canvas ref={canvas} />
    </div>
  )
}
