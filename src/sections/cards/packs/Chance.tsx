import { useEffect, useRef, useState } from 'react'
import { txt } from '../text'
import { oneIn, percent } from './odds'

const SECONDS = 0.6

// The chance (0 to 1) of drawing the card in front, exactly as it looks now. When it gets a
// type, the number runs to the new chance. Give it a new `key` for another card.
export default function Chance({ of }: { of: number }) {
  const [shown, setShown] = useState(of)
  const from = useRef(of)
  useEffect(() => {
    const start = from.current
    if (start === of) return
    const began = performance.now()
    let frame = requestAnimationFrame(function run(now) {
      const t = Math.min(1, Math.max(0, now - began) / (SECONDS * 1000))
      // Every moment makes it as many times smaller, because the chances differ in many digits.
      from.current = t === 1 ? of : start * (of / start) ** (1 - (1 - t) ** 3)
      setShown(from.current)
      if (t < 1) frame = requestAnimationFrame(run)
    })
    return () => cancelAnimationFrame(frame)
  }, [of])
  return (
    <span key={of} title={txt.chanceTitle} aria-label={txt.chance(oneIn(of), percent(of))} className="po-chance-number">
      1 iš <b>{oneIn(shown)}</b> <small>({percent(shown)})</small>
    </span>
  )
}
