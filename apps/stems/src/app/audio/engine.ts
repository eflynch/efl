import { fetchAudio, stemUrl } from './audio-cache'

export interface StemInfo {
  id: string
  name: string
  color?: string
}

export interface TrackInfo {
  id: string
  title: string
  duration: number
  /** Stems with audio in this track (files at `<track id>/<stem id>.m4a`). */
  stems: string[]
  /** Content hash of the track's files; changes when audio is re-encoded. */
  version?: string
}

export interface AlbumManifest {
  id: string
  title: string
  stems: StemInfo[]
  tracks: TrackInfo[]
}

export interface StemMix {
  volumeDb: number // MIN_DB (silent) .. MAX_DB
  pan: number // -1 .. 1
  mute: boolean
  solo: boolean
  /** When any stem is focused, unfocused stems are turned down by `duckDb`. */
  focus: boolean
}

export interface MixState {
  stems: Record<string, StemMix>
  masterDb: number
  /** Attenuation applied to unfocused stems while any stem is focused. */
  duckDb: number
}

export const DEFAULT_DUCK_DB = -15
export const DUCK_RANGE = { min: -40, max: -3 }

export type StemStatus = 'normal' | 'ducked' | 'silent'

/**
 * How a stem is affected by mute/solo/focus. Only stems in `activeStems` (those
 * playing in the current track) count toward "any solo"/"any focus".
 * Precedence: mute > solo > focus.
 */
export const stemStatus = (
  mix: MixState,
  stemId: string,
  activeStems: string[]
): StemStatus => {
  const m = mix.stems[stemId]
  if (!m || m.mute) return 'silent'
  const active = activeStems.map((id) => mix.stems[id]).filter(Boolean)
  if (active.some((s) => s.solo)) return m.solo ? 'normal' : 'silent'
  if (active.some((s) => s.focus)) return m.focus ? 'normal' : 'ducked'
  return 'normal'
}

export interface LoadProgress {
  loaded: number
  total: number
}

export interface EngineState {
  /** Track whose audio is loaded (or loading). */
  trackId: string | null
  /** Stems that play in the current track. */
  activeStems: string[]
  playing: boolean
  duration: number
  mix: MixState
  /** Non-null while the track's stems are being fetched/decoded. */
  loading: LoadProgress | null
  /** Bumped whenever the decoded audio changes, so waveforms redraw. */
  detailVersion: number
}

/** Min/max summary of a decoded buffer, plus raw data for deep zoom. */
interface Peaks {
  min: Float32Array
  max: Float32Array
  bucketSize: number
  sampleRate: number
  channels: Float32Array[]
}

interface StemChannel {
  info: StemInfo
  gain: GainNode
  panner: StereoPannerNode
  analyser: AnalyserNode
  buffer?: AudioBuffer
  peaks?: Peaks
  source?: AudioBufferSourceNode
}

export const MIN_DB = -60
export const MAX_DB = 6
const PEAK_BUCKET_SIZE = 256
const START_DELAY = 0.05
const RAMP_TIME_CONSTANT = 0.015

export const dbToGain = (db: number) =>
  db <= MIN_DB ? 0 : Math.pow(10, db / 20)

export const defaultStemMix = (): StemMix => ({
  volumeDb: 0,
  pan: 0,
  mute: false,
  solo: false,
  focus: false,
})

const computePeaks = (buffer: AudioBuffer): Peaks => {
  const bucketSize = PEAK_BUCKET_SIZE
  const buckets = Math.ceil(buffer.length / bucketSize)
  const min = new Float32Array(buckets)
  const max = new Float32Array(buckets)
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i)
  )
  for (let b = 0; b < buckets; b++) {
    let lo = 0
    let hi = 0
    const start = b * bucketSize
    const end = Math.min(buffer.length, start + bucketSize)
    for (const data of channels) {
      for (let i = start; i < end; i++) {
        const v = data[i]
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
    }
    min[b] = lo
    max[b] = hi
  }
  return { min, max, bucketSize, sampleRate: buffer.sampleRate, channels }
}

const rms = (analyser: AnalyserNode, scratch: Float32Array) => {
  analyser.getFloatTimeDomainData(scratch)
  let sum = 0
  for (let i = 0; i < scratch.length; i++) sum += scratch[i] * scratch[i]
  return Math.sqrt(sum / scratch.length)
}

/**
 * Plays one track's stems in sample-accurate sync. Each stem has a permanent
 * mixer channel (source -> gain -> panner -> analyser -> master -> destination),
 * so mix settings carry across tracks; loading a track swaps the buffers.
 */
export class StemEngine {
  readonly ctx: AudioContext
  private channels: StemChannel[]
  private master: GainNode
  private masterAnalyser: AnalyserNode
  private scratch = new Float32Array(1024)
  private listeners = new Set<() => void>()

  private startedAt = 0 // ctx time at which offset 0 of the current run would play
  private offset = 0 // position when paused
  private loadToken = 0
  private state: EngineState

  constructor(stems: StemInfo[], initialMix?: MixState) {
    this.ctx = new AudioContext()
    this.master = this.ctx.createGain()
    this.masterAnalyser = this.ctx.createAnalyser()
    this.masterAnalyser.fftSize = 1024
    this.master.connect(this.masterAnalyser)
    this.masterAnalyser.connect(this.ctx.destination)

    this.channels = stems.map((info) => {
      const gain = this.ctx.createGain()
      const panner = this.ctx.createStereoPanner()
      const analyser = this.ctx.createAnalyser()
      analyser.fftSize = 1024
      gain.connect(panner)
      panner.connect(analyser)
      analyser.connect(this.master)
      return { info, gain, panner, analyser }
    })

    const mix: Partial<MixState> = initialMix ?? {}
    const stemMix: Record<string, StemMix> = {}
    for (const s of stems) {
      stemMix[s.id] = { ...defaultStemMix(), ...mix.stems?.[s.id] }
    }
    this.state = {
      trackId: null,
      activeStems: [],
      playing: false,
      duration: 0,
      mix: {
        masterDb: mix.masterDb ?? 0,
        duckDb: mix.duckDb ?? DEFAULT_DUCK_DB,
        stems: stemMix,
      },
      loading: null,
      detailVersion: 0,
    }
    this.applyMix(true)
  }

  // --- subscription -------------------------------------------------------

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }

  getState = () => this.state

  private emit() {
    this.listeners.forEach((fn) => fn())
  }

  private setState(patch: Partial<EngineState>) {
    this.state = { ...this.state, ...patch }
    this.emit()
  }

  // --- loading ------------------------------------------------------------

  /**
   * Stops playback, frees the current track's audio, and loads `track`.
   * If another loadTrack call starts before this one finishes, this one is abandoned.
   */
  async loadTrack(baseUrl: string, track: TrackInfo) {
    const token = ++this.loadToken
    this.stopSources()
    this.offset = 0
    for (const ch of this.channels) {
      ch.buffer = undefined
      ch.peaks = undefined
    }
    let loaded = 0
    const total = track.stems.length
    this.setState({
      trackId: track.id,
      activeStems: track.stems,
      playing: false,
      duration: track.duration,
      loading: { loaded, total },
      detailVersion: this.state.detailVersion + 1,
    })
    this.applyMix(true)

    const results = await Promise.all(
      track.stems.map(async (stemId) => {
        const bytes = await fetchAudio(stemUrl(baseUrl, track, stemId))
        const buffer = await this.ctx.decodeAudioData(bytes)
        if (token === this.loadToken) {
          this.setState({ loading: { loaded: ++loaded, total } })
        }
        return { stemId, buffer, peaks: computePeaks(buffer) }
      })
    )
    if (token !== this.loadToken) return
    for (const { stemId, buffer, peaks } of results) {
      const ch = this.channels.find((c) => c.info.id === stemId)
      if (ch) {
        ch.buffer = buffer
        ch.peaks = peaks
      }
    }
    this.setState({
      loading: null,
      detailVersion: this.state.detailVersion + 1,
    })
  }

  get ready() {
    return this.state.trackId !== null && this.state.loading === null
  }

  // --- transport ----------------------------------------------------------

  get position(): number {
    if (!this.state.playing) return this.offset
    return Math.min(this.state.duration, this.ctx.currentTime - this.startedAt)
  }

  async play() {
    if (this.state.playing || !this.ready) return
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    if (this.offset >= this.state.duration) this.offset = 0
    const when = this.ctx.currentTime + START_DELAY
    const offset = this.offset
    this.startedAt = when - offset
    let longest: StemChannel | undefined
    for (const ch of this.channels) {
      if (!ch.buffer || offset >= ch.buffer.duration) continue
      const src = this.ctx.createBufferSource()
      src.buffer = ch.buffer
      src.connect(ch.gain)
      src.start(when, offset)
      ch.source = src
      if (!longest || ch.buffer.duration > (longest.buffer?.duration ?? 0)) {
        longest = ch
      }
    }
    // Detect the natural end of the track using the longest source.
    const endedSource = longest?.source
    if (longest && endedSource) {
      const ch = longest
      endedSource.onended = () => {
        if (ch.source === endedSource && this.state.playing) {
          this.stopSources()
          this.offset = this.state.duration
          this.setState({ playing: false })
        }
      }
    }
    this.setState({ playing: true })
  }

  pause() {
    if (!this.state.playing) return
    this.offset = this.position
    this.stopSources()
    this.setState({ playing: false })
  }

  toggle() {
    if (this.state.playing) this.pause()
    else this.play()
  }

  seek(seconds: number) {
    const t = Math.max(0, Math.min(this.state.duration, seconds))
    if (this.state.playing) {
      this.stopSources()
      this.offset = t
      this.state = { ...this.state, playing: false }
      this.play()
    } else {
      this.offset = t
      this.emit()
    }
  }

  private stopSources() {
    for (const ch of this.channels) {
      if (ch.source) {
        ch.source.onended = null
        try {
          ch.source.stop()
        } catch {
          // not started yet
        }
        ch.source.disconnect()
        ch.source = undefined
      }
    }
  }

  // --- waveform data ------------------------------------------------------

  /** Min/max sample value of a stem between t0 and t1 (seconds). */
  peakRange(stemId: string, t0: number, t1: number): [number, number] {
    const p = this.channels.find((c) => c.info.id === stemId)?.peaks
    if (!p) return [0, 0]
    const total = p.channels[0]?.length ?? 0
    const s0 = Math.max(0, Math.floor(t0 * p.sampleRate))
    const s1 = Math.min(total, Math.max(s0 + 1, Math.floor(t1 * p.sampleRate)))
    let lo = 0
    let hi = 0
    if (s1 - s0 >= p.bucketSize) {
      const b1 = Math.min(p.min.length, Math.floor(s1 / p.bucketSize))
      for (let b = Math.floor(s0 / p.bucketSize); b < b1; b++) {
        if (p.min[b] < lo) lo = p.min[b]
        if (p.max[b] > hi) hi = p.max[b]
      }
    } else {
      for (const data of p.channels) {
        for (let i = s0; i < s1; i++) {
          if (data[i] < lo) lo = data[i]
          if (data[i] > hi) hi = data[i]
        }
      }
    }
    return [lo, hi]
  }

  // --- mixer --------------------------------------------------------------

  setStemMix(stemId: string, patch: Partial<StemMix>) {
    const current = this.state.mix.stems[stemId] ?? defaultStemMix()
    this.state = {
      ...this.state,
      mix: {
        ...this.state.mix,
        stems: { ...this.state.mix.stems, [stemId]: { ...current, ...patch } },
      },
    }
    this.applyMix()
    this.emit()
  }

  setMasterDb(db: number) {
    this.state = { ...this.state, mix: { ...this.state.mix, masterDb: db } }
    this.applyMix()
    this.emit()
  }

  setDuckDb(db: number) {
    const duckDb = Math.max(DUCK_RANGE.min, Math.min(DUCK_RANGE.max, db))
    this.state = { ...this.state, mix: { ...this.state.mix, duckDb } }
    this.applyMix()
    this.emit()
  }

  private applyMix(immediate = false) {
    const { mix, activeStems } = this.state
    const now = this.ctx.currentTime
    const set = (param: AudioParam, value: number) => {
      if (immediate) param.value = value
      else param.setTargetAtTime(value, now, RAMP_TIME_CONSTANT)
    }
    for (const ch of this.channels) {
      const m = mix.stems[ch.info.id] ?? defaultStemMix()
      const status = stemStatus(mix, ch.info.id, activeStems)
      const factor =
        status === 'silent' ? 0 : status === 'ducked' ? dbToGain(mix.duckDb) : 1
      set(ch.gain.gain, dbToGain(m.volumeDb) * factor)
      set(ch.panner.pan, m.pan)
    }
    set(this.master.gain, dbToGain(mix.masterDb))
  }

  // --- meters -------------------------------------------------------------

  /** RMS levels (linear, 0..~1) per stem id plus 'master'. */
  getMeters(): Record<string, number> {
    const out: Record<string, number> = {}
    for (const ch of this.channels) {
      out[ch.info.id] = rms(ch.analyser, this.scratch)
    }
    out['master'] = rms(this.masterAnalyser, this.scratch)
    return out
  }

  dispose() {
    this.loadToken++
    this.stopSources()
    this.listeners.clear()
    this.ctx.close()
  }
}
