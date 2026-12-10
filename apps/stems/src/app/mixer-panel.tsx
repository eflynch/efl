import { SongManifest, StemInfo } from './audio/engine'
import { PanKnob, VerticalFader } from './controls'
import { useEngine, useEngineState } from './engine-context'
import { formatDb, formatPan } from './format'
import { Meter } from './mixer-strip'
import styles from './app.module.css'

const Channel = ({ stem }: { stem: StemInfo }) => {
  const engine = useEngine()
  const { mix } = useEngineState()
  const m = mix.stems[stem.id]
  if (!m) return null
  const anySolo = Object.values(mix.stems).some((s) => s.solo)
  const silenced = m.mute || (anySolo && !m.solo)
  return (
    <div className={`${styles.channel} ${silenced ? styles.silenced : ''}`}>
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
        <button
          className={`${styles.ms} ${m.mute ? styles.muteOn : ''}`}
          onClick={() => engine.setStemMix(stem.id, { mute: !m.mute })}
          title="Mute"
        >
          M
        </button>
        <button
          className={`${styles.ms} ${m.solo ? styles.soloOn : ''}`}
          onClick={() => engine.setStemMix(stem.id, { solo: !m.solo })}
          title="Solo"
        >
          S
        </button>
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

export const MixerPanel = ({ song }: { song: SongManifest }) => (
  <section className={styles.mixer} aria-label="Mixer">
    <div className={styles.channels}>
      {song.stems.map((stem) => (
        <Channel key={stem.id} stem={stem} />
      ))}
    </div>
    <MasterChannel />
  </section>
)
