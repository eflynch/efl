import { useRef } from 'react'
import {
  MAX_DB,
  MIN_DB,
  StemInfo,
  StemStatus,
  stemStatus,
} from './audio/engine'
import { useEngine, useEngineState } from './engine-context'
import { formatDb, formatPan } from './format'
import { useFrame } from './use-frame'
import styles from './app.module.css'

const levelToPercent = (level: number) => {
  // Map RMS to a dB-ish meter scale: -60dB..0dB -> 0..100%
  const db = 20 * Math.log10(Math.max(level, 1e-6))
  return Math.max(0, Math.min(100, ((db + 60) / 60) * 100))
}

export const Meter = ({
  id,
  vertical = false,
}: {
  id: string
  vertical?: boolean
}) => {
  const fill = useRef<HTMLDivElement>(null)
  useFrame((_, meters) => {
    if (!fill.current) return
    const pct = levelToPercent(meters[id] ?? 0)
    if (vertical) fill.current.style.height = `${100 - pct}%`
    else fill.current.style.width = `${pct}%`
  })
  return (
    <div className={vertical ? styles.vMeter : styles.meter}>
      <div
        ref={fill}
        className={vertical ? styles.vMeterFill : styles.meterFill}
      />
    </div>
  )
}

export const Fader = ({
  db,
  onChange,
  label,
}: {
  db: number
  onChange: (db: number) => void
  label: string
}) => (
  <label className={styles.control} title="Double-click to reset">
    <input
      type="range"
      aria-label={label}
      min={MIN_DB}
      max={MAX_DB}
      step={0.5}
      value={db}
      onChange={(e) => onChange(Number(e.target.value))}
      onDoubleClick={() => onChange(0)}
    />
    <span className={styles.readout}>{formatDb(db)} dB</span>
  </label>
)

/** Mute/solo/focus status of a stem, considering only the current track's stems. */
export const useStemStatus = (stemId: string): StemStatus => {
  const { mix, activeStems } = useEngineState()
  return stemStatus(mix, stemId, activeStems)
}

export const statusClass = (status: StemStatus) =>
  status === 'silent'
    ? styles.silenced
    : status === 'ducked'
    ? styles.ducked
    : ''

export const StemButtons = ({ stem }: { stem: StemInfo }) => {
  const engine = useEngine()
  const { mix } = useEngineState()
  const m = mix.stems[stem.id]
  if (!m) return null
  const toggle = (key: 'mute' | 'solo' | 'focus') =>
    engine.setStemMix(stem.id, { [key]: !m[key] })
  return (
    <>
      <button
        className={`${styles.ms} ${m.mute ? styles.muteOn : ''}`}
        onClick={() => toggle('mute')}
        aria-pressed={m.mute}
        title="Mute"
      >
        M
      </button>
      <button
        className={`${styles.ms} ${m.solo ? styles.soloOn : ''}`}
        onClick={() => toggle('solo')}
        aria-pressed={m.solo}
        title="Solo: only soloed stems are heard"
      >
        S
      </button>
      <button
        className={`${styles.ms} ${m.focus ? styles.focusOn : ''}`}
        onClick={() => toggle('focus')}
        aria-pressed={m.focus}
        title={`Focus: other stems are turned down by ${Math.abs(
          mix.duckDb
        )} dB`}
      >
        F
      </button>
    </>
  )
}

export const StemStrip = ({
  stem,
  index,
}: {
  stem: StemInfo
  index: number
}) => {
  const engine = useEngine()
  const { mix } = useEngineState()
  const status = useStemStatus(stem.id)
  const m = mix.stems[stem.id]
  if (!m) return null
  return (
    <div className={`${styles.strip} ${statusClass(status)}`}>
      <div className={styles.stripHeader}>
        <span
          className={styles.swatch}
          style={{ background: stem.color ?? '#888' }}
        />
        <span className={styles.stripIndex}>{index + 1}</span>
        <span className={styles.stripName}>{stem.name}</span>
        <StemButtons stem={stem} />
      </div>
      <Fader
        label={`${stem.name} volume`}
        db={m.volumeDb}
        onChange={(volumeDb) => engine.setStemMix(stem.id, { volumeDb })}
      />
      <label className={styles.control} title="Double-click to center">
        <input
          type="range"
          aria-label={`${stem.name} pan`}
          min={-1}
          max={1}
          step={0.01}
          value={m.pan}
          onChange={(e) =>
            engine.setStemMix(stem.id, { pan: Number(e.target.value) })
          }
          onDoubleClick={() => engine.setStemMix(stem.id, { pan: 0 })}
        />
        <span className={styles.readout}>{formatPan(m.pan)}</span>
      </label>
      <Meter id={stem.id} />
    </div>
  )
}
