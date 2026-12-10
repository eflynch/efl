export const formatTime = (seconds: number) => {
  if (!isFinite(seconds) || seconds < 0) seconds = 0
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export const formatDb = (db: number) =>
  db <= -60 ? '-∞' : `${db > 0 ? '+' : ''}${db.toFixed(1)}`

export const formatPan = (pan: number) => {
  if (Math.abs(pan) < 0.005) return 'C'
  const pct = Math.round(Math.abs(pan) * 100)
  return `${pct}${pan < 0 ? 'L' : 'R'}`
}
