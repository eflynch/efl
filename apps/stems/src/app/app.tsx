import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlbumManifest, MixState, StemEngine, TrackInfo } from './audio/engine'
import {
  EngineContext,
  FrameCallback,
  FrameContext,
  useEngine,
  useEngineState,
} from './engine-context'
import { formatTime } from './format'
import { CommentLane, Playhead, Ruler, Scrollbar, Waveform } from './lanes'
import { Fader, Meter, StemStrip } from './mixer-strip'
import { CommentsPanel, Draft } from './comments-panel'
import { MixerPanel } from './mixer-panel'
import { TrackTabs } from './track-tabs'
import { prefetchAudio, pruneAudioCache, trackUrls } from './audio/audio-cache'
import { Comment, useComments, useDisplayName } from './use-comments'
import { useFrame } from './use-frame'
import { clampView, useView, View, ViewContext, zoomView } from './view'
import styles from './app.module.css'

const STEMS_BASE = 'assets/stems/'

const mixKey = (albumId: string) => `stems:mix:${albumId}`

const loadMix = (albumId: string): MixState | undefined => {
  try {
    const raw = window.localStorage.getItem(mixKey(albumId))
    return raw ? JSON.parse(raw) : undefined
  } catch {
    return undefined
  }
}

const saveMix = (albumId: string, mix: MixState) => {
  try {
    window.localStorage.setItem(mixKey(albumId), JSON.stringify(mix))
  } catch {
    // ignore
  }
}

/** Track id from the URL hash (#track-id), so links can point at a track. */
const trackFromHash = (album: AlbumManifest) => {
  const id = decodeURIComponent(window.location.hash.slice(1))
  return album.tracks.find((t) => t.id === id) ?? album.tracks[0]
}

const Clock = () => {
  const { duration } = useEngineState()
  const ref = useRef<HTMLSpanElement>(null)
  useFrame((position) => {
    if (ref.current) ref.current.textContent = formatTime(position)
  })
  return (
    <span className={styles.clock}>
      <span ref={ref}>0:00</span> / {formatTime(duration)}
    </span>
  )
}

const ZOOM_STEP = 1.5

const ZoomControls = () => {
  const engine = useEngine()
  const { duration } = useEngineState()
  const { view, setView } = useView()
  const zoomAt = (factor: number) => {
    // Keep the playhead fixed if visible, otherwise zoom around the view center.
    const p = engine.position
    const anchor =
      p >= view.start && p <= view.start + view.duration
        ? p
        : view.start + view.duration / 2
    setView(zoomView(view, factor, anchor, duration))
  }
  const level = duration > 0 ? duration / view.duration : 1
  return (
    <div className={styles.zoom}>
      <button
        onClick={() => zoomAt(ZOOM_STEP)}
        disabled={level <= 1}
        title="Zoom out (-)"
      >
        −
      </button>
      <span className={styles.zoomLevel}>
        {level < 10 ? level.toFixed(1) : Math.round(level)}×
      </span>
      <button onClick={() => zoomAt(1 / ZOOM_STEP)} title="Zoom in (+)">
        +
      </button>
      <button
        onClick={() => setView({ start: 0, duration })}
        disabled={level <= 1}
        title="Fit (0)"
      >
        Fit
      </button>
    </div>
  )
}

const MIXER_OPEN_KEY = 'stems:mixerOpen'

const useMixerOpen = () => {
  const [open, setOpen] = useState(() => {
    try {
      return window.localStorage.getItem(MIXER_OPEN_KEY) !== 'false'
    } catch {
      return true
    }
  })
  const toggle = useCallback(() => {
    setOpen((o) => {
      try {
        window.localStorage.setItem(MIXER_OPEN_KEY, String(!o))
      } catch {
        // ignore
      }
      return !o
    })
  }, [])
  return [open, toggle] as const
}

const Transport = ({
  title,
  mixerOpen,
  onToggleMixer,
}: {
  title: string
  mixerOpen: boolean
  onToggleMixer: () => void
}) => {
  const engine = useEngine()
  const { playing, mix, loading } = useEngineState()
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>{title}</h1>
      <div className={styles.transport}>
        <button
          className={styles.transportButton}
          onClick={() => engine.seek(0)}
          title="Back to start"
        >
          ⏮
        </button>
        <button
          className={`${styles.transportButton} ${styles.play}`}
          onClick={() => engine.toggle()}
          disabled={loading !== null}
          title="Play/Pause (space)"
        >
          {playing ? '❚❚' : '▶'}
        </button>
        <Clock />
      </div>
      <ZoomControls />
      <div className={styles.master}>
        <span className={styles.masterLabel}>Master</span>
        <Fader
          label="Master volume"
          db={mix.masterDb}
          onChange={(db) => engine.setMasterDb(db)}
        />
        <Meter id="master" />
      </div>
      <button
        className={`${styles.toggle} ${mixerOpen ? styles.toggleOn : ''}`}
        onClick={onToggleMixer}
        aria-pressed={mixerOpen}
        title="Show/hide mixer (X)"
      >
        Mixer
      </button>
    </header>
  )
}

const LoadingOverlay = ({ title }: { title: string }) => {
  const { loading } = useEngineState()
  if (!loading) return null
  return (
    <div className={styles.lanesLoading}>
      <div>Loading {title}…</div>
      <div className={styles.progress}>
        <div
          style={{
            width: loading.total
              ? `${(loading.loaded / loading.total) * 100}%`
              : '0%',
          }}
        />
      </div>
      <div className={styles.progressText}>
        {loading.loaded} / {loading.total} stems
      </div>
    </div>
  )
}

/** One track's timeline, stems, comments and mixer. Remounted per track. */
const TrackView = ({
  album,
  track,
  onSelectTrack,
}: {
  album: AlbumManifest
  track: TrackInfo
  onSelectTrack: (id: string) => void
}) => {
  const engine = useEngine()
  const duration = track.duration
  const stems = useMemo(
    () => album.stems.filter((s) => track.stems.includes(s.id)),
    [album.stems, track.stems]
  )
  const [name, setName] = useDisplayName()
  const { comments, uid, add, remove, error, enabled } = useComments(
    `${album.id}-${track.id}`,
    name
  )
  const [draft, setDraft] = useState<Draft | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mixerOpen, toggleMixer] = useMixerOpen()
  const { playing } = useEngineState()

  const [view, setViewRaw] = useState<View>({ start: 0, duration })
  const setView = useCallback(
    (v: View) => setViewRaw(clampView(v, duration)),
    [duration]
  )
  const viewRef = useRef(view)
  viewRef.current = view
  const viewValue = useMemo(() => ({ view, setView }), [view, setView])
  const lanesRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)

  const stepTrack = useCallback(
    (delta: number) => {
      const i = album.tracks.findIndex((t) => t.id === track.id)
      const next = album.tracks[i + delta]
      if (next) onSelectTrack(next.id)
    },
    [album.tracks, onSelectTrack, track.id]
  )

  // Wheel over the lanes:
  // - horizontal swipe or shift+wheel scrolls in time (anywhere);
  // - trackpad pinch (ctrl+wheel) zooms around the cursor (anywhere);
  // - plain vertical scroll zooms only over the frozen timeline header, and
  //   otherwise scrolls the stem list normally.
  useEffect(() => {
    const el = lanesRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const v = viewRef.current
      const rect = el.getBoundingClientRect()
      // Normalize line/page delta modes (Firefox) to pixels.
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1
      const deltaX = e.deltaX * unit
      const deltaY = e.deltaY * unit
      const horizontal = e.shiftKey || Math.abs(deltaX) > Math.abs(deltaY)
      const overHead = headRef.current?.contains(e.target as Node) ?? false
      if (!horizontal && !e.ctrlKey && !overHead) return // let the page scroll
      e.preventDefault()
      if (horizontal) {
        const dx = deltaX || deltaY
        setView({
          start: v.start + (dx / rect.width) * v.duration,
          duration: v.duration,
        })
        return
      }
      // Pinch arrives as ctrl+wheel with small deltas; plain wheel deltas are larger,
      // so use a gentler sensitivity for them (~1.2x per mouse-wheel notch).
      const sensitivity = e.ctrlKey ? 0.01 : 0.002
      const anchor =
        v.start + ((e.clientX - rect.left) / rect.width) * v.duration
      setView(zoomView(v, Math.exp(deltaY * sensitivity), anchor, duration))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [duration, setView])

  // While playing, page the view forward when the playhead runs off the right edge.
  const lastPosition = useRef(0)
  useFrame((position) => {
    const v = viewRef.current
    const end = v.start + v.duration
    if (
      playing &&
      v.duration < duration &&
      lastPosition.current < end &&
      position >= end
    ) {
      setView({ start: position, duration: v.duration })
    }
    lastPosition.current = position
  })

  const startDraft = useCallback(
    (t: number, stemId: string | null) => {
      if (!enabled) return
      setDraft({ t, stemId })
      setSelectedId(null)
    },
    [enabled]
  )
  const select = useCallback(
    (c: Comment) => {
      setSelectedId(c.id)
      engine.seek(c.t)
    },
    [engine]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') return
      if (e.code === 'Space') {
        e.preventDefault()
        engine.toggle()
      } else if (e.key === '+' || e.key === '=') {
        setView(
          zoomView(viewRef.current, 1 / ZOOM_STEP, engine.position, duration)
        )
      } else if (e.key === '-' || e.key === '_') {
        setView(zoomView(viewRef.current, ZOOM_STEP, engine.position, duration))
      } else if (e.key === '0') {
        setView({ start: 0, duration })
      } else if (e.key === ']') {
        stepTrack(1)
      } else if (e.key === '[') {
        stepTrack(-1)
      } else if (e.key === 'x' || e.key === 'X') {
        toggleMixer()
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault()
        startDraft(engine.position, null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine, startDraft, setView, duration, toggleMixer, stepTrack])

  return (
    <ViewContext.Provider value={viewValue}>
      <div className={styles.app}>
        <Transport
          title={album.title}
          mixerOpen={mixerOpen}
          onToggleMixer={toggleMixer}
        />
        <TrackTabs
          tracks={album.tracks}
          currentId={track.id}
          onSelect={onSelectTrack}
        />
        <div className={styles.body}>
          <main className={styles.tracks}>
            <div className={styles.strips}>
              <div className={styles.stickyHead}>
                <div className={styles.rulerSpacer} />
                <div className={styles.songLaneLabel}>Track comments</div>
              </div>
              {stems.map((stem, i) => (
                <StemStrip key={stem.id} stem={stem} index={i} />
              ))}
            </div>
            <div className={styles.lanes} ref={lanesRef}>
              <div
                className={styles.stickyHead}
                ref={headRef}
                title="Scroll here to zoom"
              >
                <Scrollbar />
                <Ruler />
                <CommentLane
                  comments={comments}
                  stemId={null}
                  selectedId={selectedId}
                  onAdd={startDraft}
                  onSelect={select}
                />
              </div>
              {stems.map((stem) => (
                <div key={stem.id} className={styles.stemLane}>
                  <Waveform stemId={stem.id} color={stem.color ?? '#aaa'} />
                  <CommentLane
                    comments={comments}
                    stemId={stem.id}
                    color={stem.color}
                    selectedId={selectedId}
                    onAdd={startDraft}
                    onSelect={select}
                  />
                </div>
              ))}
              <Playhead />
              <LoadingOverlay title={track.title} />
            </div>
          </main>
          <CommentsPanel
            stems={stems}
            comments={comments}
            uid={uid}
            enabled={enabled}
            error={error}
            draft={draft}
            selectedId={selectedId}
            name={name}
            onNameChange={setName}
            onSelect={select}
            onDraftCancel={() => setDraft(null)}
            onAdd={add}
            onDelete={remove}
          />
        </div>
        {mixerOpen && <MixerPanel stems={stems} />}
      </div>
    </ViewContext.Provider>
  )
}

export function App() {
  const [album, setAlbum] = useState<AlbumManifest | null>(null)
  const [engine, setEngine] = useState<StemEngine | null>(null)
  const [trackId, setTrackId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const frameCallbacks = useMemo(() => new Set<FrameCallback>(), [])

  // Load the album manifest and create the engine.
  useEffect(() => {
    let cancelled = false
    let created: StemEngine | null = null
    ;(async () => {
      try {
        const res = await fetch(STEMS_BASE + 'album.json')
        const manifest: AlbumManifest = await res.json()
        if (cancelled) return
        const e = new StemEngine(manifest.stems, loadMix(manifest.id))
        created = e
        e.subscribe(() => saveMix(manifest.id, e.getState().mix))
        setAlbum(manifest)
        setEngine(e)
        pruneAudioCache(
          manifest.tracks.flatMap((t) => trackUrls(STEMS_BASE, t))
        )
        setTrackId(trackFromHash(manifest)?.id ?? null)
      } catch (e) {
        if (!cancelled) setError(String(e))
      }
    })()
    return () => {
      cancelled = true
      created?.dispose()
    }
  }, [])

  // Load the selected track's audio and reflect it in the URL.
  const track = album?.tracks.find((t) => t.id === trackId)
  useEffect(() => {
    if (!engine || !track) return
    if (window.location.hash.slice(1) !== track.id) {
      window.history.replaceState(null, '', `#${track.id}`)
    }
    // Once this track is ready, download the next one in the background so
    // moving forward through the album is quick. Abandoned if the track changes.
    const prefetch = new AbortController()
    engine
      .loadTrack(STEMS_BASE, track)
      .then(() => {
        const i = album?.tracks.indexOf(track) ?? -1
        const next = album?.tracks[i + 1]
        if (next && !prefetch.signal.aborted) {
          prefetchAudio(trackUrls(STEMS_BASE, next), prefetch.signal)
        }
      })
      .catch((e) => setError(String(e)))
    return () => prefetch.abort()
  }, [engine, track, album])

  // Follow back/forward and manually edited hashes.
  useEffect(() => {
    if (!album) return
    const onHash = () => setTrackId(trackFromHash(album)?.id ?? null)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [album])

  const selectTrack = useCallback((id: string) => {
    window.history.pushState(null, '', `#${id}`)
    setTrackId(id)
  }, [])

  useEffect(() => {
    if (!engine) return
    let raf = 0
    const tick = () => {
      const position = engine.position
      const meters = engine.getMeters()
      frameCallbacks.forEach((cb) => cb(position, meters))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [engine, frameCallbacks])

  if (error) return <div className={styles.loading}>Error: {error}</div>
  if (!album || !engine) return <div className={styles.loading}>Loading…</div>
  if (!track) return <div className={styles.loading}>No tracks.</div>

  return (
    <EngineContext.Provider value={engine}>
      <FrameContext.Provider value={frameCallbacks}>
        <TrackView
          key={track.id}
          album={album}
          track={track}
          onSelectTrack={selectTrack}
        />
      </FrameContext.Provider>
    </EngineContext.Provider>
  )
}

export default App
