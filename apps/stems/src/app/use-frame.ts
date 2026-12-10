import { useContext, useEffect, useRef } from 'react'
import { FrameCallback, FrameContext } from './engine-context'

export const useFrame = (cb: FrameCallback) => {
  const callbacks = useContext(FrameContext)
  const ref = useRef(cb)
  ref.current = cb
  useEffect(() => {
    const fn: FrameCallback = (p, m) => ref.current(p, m)
    callbacks.add(fn)
    return () => {
      callbacks.delete(fn)
    }
  }, [callbacks])
}
