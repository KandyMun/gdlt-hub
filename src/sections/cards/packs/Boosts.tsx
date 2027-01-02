import { useEffect, useState } from 'react'
import { clock } from '../../../shared/clock'
import { CARD_TYPES, RARITIES, type Effect } from '../rules'
import type { ActiveBoost } from '../data'
import { txt } from '../text'

const NAMES = [...RARITIES, ...CARD_TYPES]

// What a boost does, in one line: "−20 % · Mistinė ×2".
export function BoostText({ effect }: { effect: Pick<Effect, 'discount' | 'times'> }) {
  const parts = [
    ...(effect.discount ? [txt.discount(effect.discount)] : []),
    ...NAMES.filter((x) => effect.times[x.id] > 1).map((x) => `${x.name} ×${effect.times[x.id].toLocaleString('lt-LT')}`),
  ]
  return <span>{parts.join(' · ')}</span>
}

// Counts down to a moment (ms).
export function TimeLeft({ until }: { until: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return <span className="tabular-nums whitespace-nowrap">{clock(until - now)}</span>
}

// Above the packs: what makes the chosen one cheaper or better now, and for how long.
export default function Boosts({ boosts }: { boosts: ActiveBoost[] }) {
  return boosts.map((b) => (
    <p key={b.id} className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-0.5 px-4 py-2 text-sm text-center text-white bg-violet-600/40 border-b border-violet-500/40">
      <span className="font-bold">{b.name || (b.mine ? txt.boostMine : txt.boostAll)}</span>
      <BoostText effect={b} />
      <span className="text-violet-200">{txt.boostLeft} <TimeLeft until={b.until} /></span>
    </p>
  ))
}
