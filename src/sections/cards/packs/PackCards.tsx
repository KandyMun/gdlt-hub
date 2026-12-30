import { useMemo, useState } from 'react'
import { RARITIES, type PoolCard } from '../rules'
import type { CardLevel } from '../data'
import { cardsN, txt } from '../text'
import { Dialog } from '../ui'
import CardView from '../CardView'
import { percent, type PackOdds } from './odds'
import type { PackLook } from './packs'

// Everything a pack can hold: a button for every rarity, rarest first, and the cards of
// the chosen one by their place on the list, each with its chance for one drawn card.
export default function PackCards({ pack, pool, levels, odds, onClose }: {
  pack: PackLook
  pool: PoolCard[]
  levels: Map<number, CardLevel>
  odds: PackOdds
  onClose: () => void
}) {
  const groups = useMemo(() => RARITIES.map((rarity) => ({
    rarity,
    cards: pool.filter((c) => c.rarity === rarity.id)
      .flatMap((c) => levels.get(c.levelId) ?? [])
      .sort((a, b) => (a.placement ?? Infinity) - (b.placement ?? Infinity) || a.name.localeCompare(b.name)),
  })).filter((g) => g.cards.length > 0).reverse(), [pool, levels])
  const [chosen, setChosen] = useState<string>()
  const group = groups.find((g) => g.rarity.id === chosen) ?? groups[0]

  return (
    <Dialog wide="full" title={pack.name} onClose={onClose}>
      {pack.about && <p className="text-neutral-400 -mt-1 mb-4">{pack.about}</p>}
      <div role="group" aria-label={txt.rarityLabel} className="flex flex-wrap gap-2 mb-5">
        {groups.map(({ rarity, cards }) => {
          const on = rarity === group.rarity
          return (
            <button
              key={rarity.id}
              type="button"
              aria-pressed={on}
              onClick={() => setChosen(rarity.id)}
              className={`grow sm:grow-0 rounded-xl border px-3 sm:px-4 py-2 text-left transition-colors ${on ? '' : 'border-neutral-800 bg-neutral-800/40 hover:bg-neutral-800'}`}
              style={on ? { borderColor: rarity.color, background: `color-mix(in srgb, ${rarity.color} 22%, transparent)` } : undefined}
            >
              <span className="flex items-center gap-2 text-white font-semibold">
                <span className="size-2.5 rounded-full" style={{ background: rarity.color }} />
                {rarity.name}
              </span>
              <span className="block pl-4.5 text-xs sm:text-sm text-neutral-400 whitespace-nowrap">
                {percent(odds.rarities[rarity.id])} · {cardsN(cards.length)}
              </span>
            </button>
          )
        })}
      </div>
      {group && (
        <ul className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 gap-x-3 sm:gap-x-4 gap-y-5">
          {group.cards.map((level) => (
            <li key={level.levelId}>
              <CardView card={{ levelId: level.levelId, rarity: group.rarity.id, types: [] }} level={level} />
              <p className="mt-2 text-center text-sm font-medium text-neutral-400">
                {percent(odds.rarities[group.rarity.id] / group.cards.length)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
