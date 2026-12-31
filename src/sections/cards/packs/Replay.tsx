import { useState } from 'react'
import type { CardSettings, PoolCard } from '../rules'
import type { CardLevel, DrawnCard } from '../data'
import PackOpening from './PackOpening'
import { PACKS } from './packs'

// Shows again how one card looks when it is drawn from a pack: it turns over and gets its types,
// with their sounds and the show of a special one.
export default function Replay({ card, level, pool, settings, onClose }: {
  card: DrawnCard
  level: CardLevel
  pool: PoolCard[] // everything packs hold, for the chance
  settings: CardSettings
  onClose: () => void
}) {
  const [cards] = useState([card])
  const [levels] = useState(() => new Map([[level.levelId, level]]))
  const [n, setN] = useState(0)
  return (
    <PackOpening
      key={n} pack={PACKS[0]} size={1} cards={cards} levels={levels} settings={settings}
      replay={{ pool, again: () => setN(n + 1) }} onClose={onClose}
    />
  )
}
