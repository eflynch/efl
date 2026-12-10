export interface StemInfo {
  id: string
  name: string
  file: string
  color?: string
}

export interface SongManifest {
  id: string
  title: string
  stems: StemInfo[]
}

export interface StemMix {
  volumeDb: number // -Infinity .. +6
  pan: number // -1 .. 1
  mute: boolean
  solo: boolean
}

export interface MixState {
  stems: Record<string, StemMix>
  masterDb: number
}

export interface EngineState {
  playing: boolean
  duration: number
  mix: MixState
}

/**
 * Min/max summary of a stem at a fixed resolution (bucketSize samples per bucket),
 * plus the raw channel data for drawing when zoomed in past bucket resolution.
 */
export interface Peaks {
  min: Float32Array
  max: Float32Array
  bucketSize: number
  sampleRate: number
  channels: Float32Array[]
}

interface StemChannel {
  info: StemInfo
  buffer: AudioBuffer
  peaks: Peaks
  gain: GainNode
  panner: StereoPannerNode
  analyser: AnalyserNode
  source?: AudioBufferSourceNode
}

export const MIN_DB = -60
export const MAX_DB = 6
const PEAK_BUCKET_SIZE = 256
const START_DELAY = 0.05
const RAMP_TIME_CONSTANT = 0.015

export const dbToGain = (db: number) => (db <= MIN_DB ? 0 : Math.pow(10, db / 20))

export const defaultStemMix = (): StemMix => ({
  volumeDb: 0,
  pan: 0,
  mute: false,
  solo: false,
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
 * Plays a set of equal-length stems in sample-accurate sync through a simple
 * mixer graph: source -> gain -> panner -> analyser -> master -> destination.
 */
export class StemEngine {
  readonly ctx: AudioContext
  private channels: StemChannel[] = []
  private master: GainNode
  private masterAnalyser: AnalyserNode
  private scratch: Float32Array
  private listeners = new Set<() => void>()

  private startedAt = 0 // ctx time at which offset 0 of the current run would play
  private offset = 0 // position when paused
  private state: EngineState

  constructor(initialMix?: MixState) {
    this.ctx = new AudioContext()
    this.master = this.ctx.createGain()
    this.masterAnalyser = this.ctx.createAnalyser()
    this.masterAnalyser.fftSize = 1024
    this.master.connect(this.masterAnalyser)
    this.masterAnalyser.connect(this.ctx.destination)
    this.scratch = new Float32Array(1024)
    this.state = {
      playing: false,
      duration: 0,
      mix: initialMix ?? { stems: {}, masterDb: 0 },
    }
  }

  async load(
    baseUrl: string,
    stems: StemInfo[],
    onProgress?: (loaded: number, total: number) => void
  ) {
    let loaded = 0
    onProgress?.(0, stems.length)
    this.channels = await Promise.all(
      stems.map(async (info) => {
        const res = await fetch(baseUrl + info.file)
        if (!res.ok) throw new Error(`Failed to load ${info.file}: ${res.status}`)
        const buffer = await this.ctx.decodeAudioData(await res.arrayBuffer())
        const gain = this.ctx.createGain()
        const panner = this.ctx.createStereoPanner()
        const analyser = this.ctx.createAnalyser()
        analyser.fftSize = 1024
        gain.connect(panner)
        panner.connect(analyser)
        analyser.connect(this.master)
        onProgress?.(++loaded, stems.length)
        return { info, buffer, peaks: computePeaks(buffer), gain, panner, analyser }
      })
    )
    const stemMix = { ...this.state.mix.stems }
    for (const ch of this.channels) {
      stemMix[ch.info.id] = { ...defaultStemMix(), ...stemMix[ch.info.id] }
    }
    this.state = {
      ...this.state,
      duration: Math.max(0, ...this.channels.map((c) => c.buffer.duration)),
      mix: { ...this.state.mix, stems: stemMix },
    }
    this.applyMix(true)
    this.emit()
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

  // --- transport ----------------------------------------------------------

  get position(): number {
    if (!this.state.playing) return this.offset
    return Math.min(this.state.duration, this.ctx.currentTime - this.startedAt)
  }

  getPeaks(stemId: string): Peaks | undefined {
    return this.channels.find((c) => c.info.id === stemId)?.peaks
  }

  async play() {
    if (this.state.playing || this.channels.length === 0) return
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    if (this.offset >= this.state.duration) this.offset = 0
    const when = this.ctx.currentTime + START_DELAY
    const offset = this.offset
    this.startedAt = when - offset
    for (const ch of this.channels) {
      const src = this.ctx.createBufferSource()
      src.buffer = ch.buffer
      src.connect(ch.gain)
      if (offset < ch.buffer.duration) src.start(when, offset)
      ch.source = src
    }
    // Detect natural end of the song using the longest source.
    const longest = this.channels.reduce((a, b) =>
      a.buffer.duration >= b.buffer.duration ? a : b
    )
    const endedSource = longest.source
    if (endedSource) {
      endedSource.onended = () => {
        if (longest.source === endedSource && this.state.playing) {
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
          // source may not have started yet
        }
        ch.source.disconnect()
        ch.source = undefined
      }
    }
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

  private applyMix(immediate = false) {
    const { stems, masterDb } = this.state.mix
    const anySolo = Object.values(stems).some((s) => s.solo)
    const now = this.ctx.currentTime
    const set = (param: AudioParam, value: number) => {
      if (immediate) param.value = value
      else param.setTargetAtTime(value, now, RAMP_TIME_CONSTANT)
    }
    for (const ch of this.channels) {
      const m = stems[ch.info.id] ?? defaultStemMix()
      const audible = anySolo ? m.solo && !m.mute : !m.mute
      set(ch.gain.gain, audible ? dbToGain(m.volumeDb) : 0)
      set(ch.panner.pan, m.pan)
    }
    set(this.master.gain, dbToGain(masterDb))
  }

  // --- meters -------------------------------------------------------------

  /** RMS levels (linear, 0..~1) per stem id plus 'master'. Cheap enough per frame. */
  getMeters(): Record<string, number> {
    const out: Record<string, number> = {}
    for (const ch of this.channels) out[ch.info.id] = rms(ch.analyser, this.scratch)
    out['master'] = rms(this.masterAnalyser, this.scratch)
    return out
  }

  dispose() {
    this.stopSources()
    this.listeners.clear()
    this.ctx.close()
  }
}
