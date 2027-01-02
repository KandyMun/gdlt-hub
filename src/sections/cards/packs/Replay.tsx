import { useState } from 'react'
import { exactChance, ltclPack, type CardSettings, type PoolCard } from '../rules'
import type { CardLevel, DrawnCard } from '../data'
import PackOpening from './PackOpening'

// Shows again how one card looks when it is drawn from a pack: it turns over and gets its types,
// with their sounds and the show of a special one.
export default function Replay({ card, level, pools, settings, onClose }: {
  card: DrawnCard
  level: CardLevel
  pools: PoolCard[][] // what each pack holds, for the chance
  settings: CardSettings
  onClose: () => void
}) {
  const [cards] = useState([card])
  const [levels] = useState(() => new Map([[level.levelId, level]]))
  const [n, setN] = useState(0)
  // Nobody remembers which pack it came from, so the chance is the same as in the card's window.
  const chance = (pool: PoolCard[]) => exactChance(pool, settings, card)
  const pool = [...pools].sort((a, b) => chance(b) - chance(a))[0] ?? []
  return (
    <PackOpening
      key={n} pack={ltclPack(0)} pool={pool} size={1} cards={cards} levels={levels} settings={settings}
      replay={() => setN(n + 1)} onClose={onClose}
    />
  )
}
