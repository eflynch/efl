import type { TrackInfo } from './engine'

/**
 * Persistent browser cache for stem audio (Cache Storage), so revisits load from
 * disk instead of re-downloading. URLs carry the track's content version, so
 * re-encoded audio gets new URLs and stale entries are pruned.
 */
const CACHE_NAME = 'stems-audio-v1'

const absolute = (url: string) => new URL(url, document.baseURI).href

const openCache = async (): Promise<Cache | undefined> => {
  try {
    return 'caches' in window ? await caches.open(CACHE_NAME) : undefined
  } catch {
    return undefined // e.g. storage disabled or insecure context
  }
}

export const stemUrl = (baseUrl: string, track: TrackInfo, stemId: string) =>
  `${baseUrl}${track.id}/${stemId}.m4a${
    track.version ? `?v=${track.version}` : ''
  }`

export const trackUrls = (baseUrl: string, track: TrackInfo) =>
  track.stems.map((s) => stemUrl(baseUrl, track, s))

/** Fetch audio bytes, from the persistent cache when possible. */
export const fetchAudio = async (
  url: string,
  signal?: AbortSignal
): Promise<ArrayBuffer> => {
  const key = absolute(url)
  const cache = await openCache()
  const hit = await cache?.match(key).catch(() => undefined)
  if (hit) return hit.arrayBuffer()
  const res = await fetch(key, { signal })
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`)
  if (cache) {
    // Store a copy; ignore quota errors.
    await cache.put(key, res.clone()).catch(() => undefined)
  }
  return res.arrayBuffer()
}

/** Download files into the cache (if missing) without decoding them. */
export const prefetchAudio = async (urls: string[], signal: AbortSignal) => {
  const cache = await openCache()
  if (!cache) return
  for (const url of urls) {
    if (signal.aborted) return
    const key = absolute(url)
    if (await cache.match(key).catch(() => undefined)) continue
    try {
      const res = await fetch(key, { signal })
      if (res.ok) await cache.put(key, res)
    } catch {
      return // aborted or offline; try again another time
    }
  }
}

/** Drop cached files that are no longer referenced by the manifest. */
export const pruneAudioCache = async (validUrls: string[]) => {
  const cache = await openCache()
  if (!cache) return
  const valid = new Set(validUrls.map(absolute))
  for (const req of await cache.keys()) {
    if (!valid.has(req.url)) await cache.delete(req)
  }
}
