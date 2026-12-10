import { createContext, useContext } from 'react'

/** The visible time window of the timeline, in seconds. */
export interface View {
  start: number
  duration: number
}

export const MIN_VIEW_DURATION = 0.5

export const clampView = (view: View, total: number): View => {
  const duration = Math.max(
    Math.min(MIN_VIEW_DURATION, total),
    Math.min(total, view.duration)
  )
  const start = Math.max(0, Math.min(total - duration, view.start))
  return { start, duration }
}

/** Zoom by `factor` (<1 zooms in) keeping time `anchor` at the same screen position. */
export const zoomView = (
  view: View,
  factor: number,
  anchor: number,
  total: number
): View => {
  const duration = view.duration * factor
  const start = anchor - (anchor - view.start) * (duration / view.duration)
  return clampView({ start, duration }, total)
}

export const timeToPercent = (t: number, view: View) =>
  ((t - view.start) / view.duration) * 100

export const inView = (t: number, view: View) =>
  t >= view.start && t <= view.start + view.duration

interface ViewContextValue {
  view: View
  setView: (v: View) => void
}

export const ViewContext = createContext<ViewContextValue>({
  view: { start: 0, duration: 1 },
  setView: () => undefined,
})

export const useView = () => useContext(ViewContext)
