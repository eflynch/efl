import { createContext, useContext, useSyncExternalStore } from 'react'
import { StemEngine } from './audio/engine'

export const EngineContext = createContext<StemEngine | null>(null)

export const useEngine = () => {
  const engine = useContext(EngineContext)
  if (!engine) throw new Error('No engine')
  return engine
}

export const useEngineState = () => {
  const engine = useEngine()
  return useSyncExternalStore(engine.subscribe, engine.getState)
}

/**
 * Elements that need per-frame updates (playhead, clock, meters) register here
 * so we can drive them from one requestAnimationFrame loop without re-rendering React.
 */
export type FrameCallback = (
  position: number,
  meters: Record<string, number>
) => void

export const FrameContext = createContext<Set<FrameCallback>>(new Set())
