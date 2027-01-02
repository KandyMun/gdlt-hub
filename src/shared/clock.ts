// "4:09:57", under an hour "9:57", from a day up "2 d. 4:09:57".
export function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60]
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d ? `${d} d. ` : ''}${d || h ? `${h}:${two(m)}` : m}:${two(s % 60)}`
}
