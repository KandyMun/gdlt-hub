// Whether the connection is too slow for the usual versions of the videos on special cards, which
// take up to 4.5 Mbit/s together. Some browsers tell how fast it is; for the others it is measured
// on the largest file of the site that this visit had to download.
const ENOUGH = 5 // Mbit/s
const LARGE = 60_000 // bytes: smaller files tell little

interface Connection { saveData?: boolean; effectiveType?: string; downlink?: number }

export function isSlow(): boolean {
  const told = (navigator as { connection?: Connection }).connection
  if (told?.saveData) return true
  if (told?.downlink !== undefined) return told.downlink < ENOUGH || (!!told.effectiveType && told.effectiveType !== '4g')
  const files = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
  const largest = files.reduce<PerformanceResourceTiming | null>((best, f) => (f.transferSize > (best?.transferSize ?? LARGE) ? f : best), null)
  if (!largest) return false
  const ms = largest.responseEnd - largest.responseStart
  return ms > 0 && (largest.transferSize * 8) / ms / 1000 < ENOUGH
}
