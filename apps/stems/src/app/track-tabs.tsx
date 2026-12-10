import { useEffect, useRef } from 'react'
import { TrackInfo } from './audio/engine'
import { useEngineState } from './engine-context'
import { formatTime } from './format'
import styles from './app.module.css'

export const TrackTabs = ({
  tracks,
  currentId,
  onSelect,
}: {
  tracks: TrackInfo[]
  currentId: string
  onSelect: (id: string) => void
}) => {
  const { loading, playing } = useEngineState()
  const bar = useRef<HTMLDivElement>(null)

  // Keep the current tab scrolled into view when there are many tracks.
  useEffect(() => {
    bar.current
      ?.querySelector(`[data-track="${CSS.escape(currentId)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [currentId])

  return (
    <nav className={styles.trackTabs} ref={bar} aria-label="Tracks">
      {tracks.map((t, i) => {
        const current = t.id === currentId
        return (
          <button
            key={t.id}
            data-track={t.id}
            className={[
              styles.trackTab,
              current ? styles.trackTabCurrent : '',
              current && playing ? styles.trackTabPlaying : '',
            ].join(' ')}
            aria-current={current ? 'page' : undefined}
            onClick={() => onSelect(t.id)}
            title={`${t.title} (${formatTime(t.duration)})  [ / ] to step`}
          >
            <span className={styles.trackTabIndex}>{i + 1}</span>
            <span className={styles.trackTabName}>{t.title}</span>
            <span className={styles.trackTabTime}>
              {formatTime(t.duration)}
            </span>
            {current && loading && (
              <span
                className={styles.trackTabLoading}
                style={{
                  width: `${
                    loading.total ? (loading.loaded / loading.total) * 100 : 0
                  }%`,
                }}
              />
            )}
          </button>
        )
      })}
    </nav>
  )
}
