import { DEFAULT_DUCK_DB, DUCK_RANGE, StemInfo } from './audio/engine'
import { PanKnob, VerticalFader } from './controls'
import { useEngine, useEngineState } from './engine-context'
import { formatDb, formatPan } from './format'
import { Meter, StemButtons, statusClass, useStemStatus } from './mixer-strip'
import styles from './app.module.css'

const Channel = ({ stem }: { stem: StemInfo }) => {
  const engine = useEngine()
  const { mix } = useEngineState()
  const status = useStemStatus(stem.id)
  const m = mix.stems[stem.id]
  if (!m) return null
  return (
    <div className={`${styles.channel} ${statusClass(status)}`}>
      <div
        className={styles.channelColor}
        style={{ background: stem.color ?? '#888' }}
      />
      <PanKnob
        label={`${stem.name} pan`}
        value={m.pan}
        onChange={(pan) => engine.setStemMix(stem.id, { pan })}
      />
      <span className={styles.channelReadout}>{formatPan(m.pan)}</span>
      <div className={styles.channelButtons}>
        <StemButtons stem={stem} />
      </div>
      <div className={styles.channelFader}>
        <VerticalFader
          label={`${stem.name} volume`}
          db={m.volumeDb}
          onChange={(volumeDb) => engine.setStemMix(stem.id, { volumeDb })}
        />
        <Meter id={stem.id} vertical />
      </div>
      <span className={styles.channelReadout}>{formatDb(m.volumeDb)}</span>
      <span className={styles.channelName} title={stem.name}>
        {stem.name}
      </span>
    </div>
  )
}

const MasterChannel = () => {
  const engine = useEngine()
  const { mix } = useEngineState()
  return (
    <div className={`${styles.channel} ${styles.masterChannel}`}>
      <div
        className={styles.channelColor}
        style={{ background: 'var(--accent)' }}
      />
      <label
        className={styles.duck}
        title="How far Focus turns down the other stems. Double-click to reset."
      >
        <span className={styles.duckLabel}>
          Duck <span className={styles.duckValue}>{mix.duckDb} dB</span>
        </span>
        <input
          type="range"
          aria-label="Focus duck amount"
          min={DUCK_RANGE.min}
          max={DUCK_RANGE.max}
          step={1}
          value={mix.duckDb}
          onChange={(e) => engine.setDuckDb(Number(e.target.value))}
          onDoubleClick={() => engine.setDuckDb(DEFAULT_DUCK_DB)}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </label>
      <div className={styles.channelFader}>
        <VerticalFader
          label="Master volume"
          db={mix.masterDb}
          onChange={(db) => engine.setMasterDb(db)}
        />
        <Meter id="master" vertical />
      </div>
      <span className={styles.channelReadout}>{formatDb(mix.masterDb)}</span>
      <span className={styles.channelName}>Master</span>
    </div>
  )
}

export const MixerPanel = ({ stems }: { stems: StemInfo[] }) => (
  <section className={styles.mixer} aria-label="Mixer">
    <div className={styles.channels}>
      {stems.map((stem) => (
        <Channel key={stem.id} stem={stem} />
      ))}
    </div>
    <MasterChannel />
  </section>
)
