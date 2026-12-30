import { useState } from 'react'
import { RARITIES, exactChance, likelihood, type CardSettings, type PoolCard } from '../rules'
import { typeNames, type CardLevel, type DrawnCard } from '../data'
import { txt } from '../text'
import { RarityName } from '../ui'
import CardView from '../CardView'
import { oneIn, percent } from './odds'

// The cards at the end of an opening. One pack: in the order they were drawn, with the
// rarest one marked. Several packs: the rarest one, then by rarity, with a card of its
// own only for what is new or has a type; the rest lie in one pile per rarity.

export interface Opened { card: DrawnCard; level: CardLevel }

const rank = (c: DrawnCard) => RARITIES.findIndex((r) => r.id === c.rarity)

// Sorts the rarest card first: the one that was the least likely to be drawn, counting
// both its rarity and its types. Of equally likely ones a new card is rarer.
const byRarest = (settings: CardSettings) => (a: Opened, b: Opened) =>
  likelihood(settings, a.card, !!a.level.animation) - likelihood(settings, b.card, !!b.level.animation) ||
  Number(b.card.isNew) - Number(a.card.isNew)

export function Caption({ card }: { card: DrawnCard }) {
  return (
    <>
      <RarityName id={card.rarity} />
      {card.types.length > 0 && ` · ${typeNames(card.types)}`}
      {card.isNew && <b className="block text-emerald-400">{txt.isNew}</b>}
    </>
  )
}

const special = ({ card }: Opened) => card.isNew || card.types.length > 0

// Every entry is one card or, with more in it, a pile.
function sorted(cards: Opened[], settings: CardSettings, spread: string[]): Opened[][] {
  return [...RARITIES].reverse().flatMap(({ id }) => {
    const same = cards.filter((c) => c.card.rarity === id)
      .sort(byRarest(settings))
    const rest = same.filter((c) => !special(c))
    return [
      ...same.filter(special).map((c) => [c]),
      ...(spread.includes(id) ? rest.map((c) => [c]) : rest.length ? [rest] : []),
    ]
  })
}

export default function OpenedCards({ cards, pool, settings, many }: {
  cards: Opened[]
  pool: PoolCard[]
  settings: CardSettings
  many: boolean
}) {
  const [spread, setSpread] = useState<string[]>([]) // rarities whose pile was laid out
  const rarest = cards.length < 2 ? undefined : [...cards].sort(byRarest(settings))[0]
  const best = rarest?.card.id
  const chance = rarest ? exactChance(pool, settings, rarest.card) : 0
  const tiles = !many ? cards.map((c) => [c])
    : [...(rarest ? [[rarest]] : []), ...sorted(cards.filter((c) => c !== rarest), settings, spread)]

  return (
    <div
      className="po-row"
      data-marked={best && !many ? '' : undefined}
      style={{ '--count': tiles.length, '--each': `${Math.min(0.07, 0.8 / tiles.length)}s` } as React.CSSProperties}
    >
      {tiles.map((tile, i) => {
        const [{ card, level }] = tile
        const colour = RARITIES[rank(card)]?.color
        return (
          <div
            key={card.id}
            className="po-item"
            data-rarest={card.id === best ? '' : undefined}
            style={{ '--i': i, '--rarity': colour } as React.CSSProperties}
          >
            {card.id === best && <span className="po-rarest">{txt.rarest}</span>}
            {tile.length > 1 ? (
              <button
                type="button"
                className="po-pile"
                title={txt.spread}
                aria-label={`${txt.spread}: ${RARITIES[rank(card)]?.name}, ${txt.copiesOwned(tile.length)}`}
                onClick={() => setSpread([...spread, card.rarity])}
              >
                <CardView card={card} copyId={card.id} level={level} />
                <span className="po-times">×{tile.length}</span>
              </button>
            ) : <CardView card={card} copyId={card.id} level={level} />}
            <p className="text-xs text-neutral-400 min-h-8 mt-2">
              <Caption card={card} />
              {tile.length > 1 && <span className="block">{txt.copiesOwned(tile.length)}</span>}
              {card.id === best && chance > 0 && (
                <span title={txt.chanceTitle} className="block text-white font-semibold">{txt.chance(oneIn(chance), percent(chance))}</span>
              )}
            </p>
          </div>
        )
      })}
    </div>
  )
}
