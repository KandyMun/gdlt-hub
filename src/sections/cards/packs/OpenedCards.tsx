import { useLayoutEffect, useRef, useState } from 'react'
import { play } from '../../../shared/sounds/sounds'
import { startTogether } from '../../../shared/sounds/together'
import { RARITIES, exactChance, hasSpecialCard, likelihood, type CardSettings, type PoolCard } from '../rules'
import { isExtra, typeNames, type CardLevel, type DrawnCard } from '../data'
import { cardsN, txt } from '../text'
import { RarityName } from '../ui'
import CardView from '../CardView'
import { SignedTag } from '../Marks'
import { calm } from './beats'
import { oneIn, percent } from './odds'

// The cards at the end of an opening. One pack: in the order they were drawn, with the
// rarest one marked. Several packs: the rarest one, then by rarity, with a card of its
// own only for what is new or has a type; the rest lie in one pile per rarity.

export interface Opened { card: DrawnCard; level: CardLevel }

const rank = (c: DrawnCard) => RARITIES.findIndex((r) => r.id === c.rarity)

// Sorts the rarest card first: the one that was the least likely to be drawn, counting
// both its rarity and its types. Of equally likely ones a new card is rarer.
const byRarest = (settings: CardSettings) => (a: Opened, b: Opened) =>
  likelihood(settings, a.card, hasSpecialCard(a.level)) - likelihood(settings, b.card, hasSpecialCard(b.level)) ||
  Number(b.card.isNew) - Number(a.card.isNew)

export function Caption({ card, level }: Opened) {
  return (
    <>
      <RarityName id={card.rarity} />
      {card.types.length > 0 && ` · ${typeNames(card.types)}`}
      {card.signed && <span className="block"><SignedTag signed={card.signed} level={level} /></span>}
      {card.isNew && <b className="block text-emerald-400">{txt.isNew}</b>}
    </>
  )
}

// Cards that appear faster than this one after another don't each get a sound, seconds.
const SOUND_GAP = 0.045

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

  const each = Math.min(0.07, 0.8 / tiles.length) // seconds from one card to the next

  // Every card is heard as it appears.
  const heard = useRef(false)
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (heard.current || !tiles.length || !row.current) return
    return startTogether(row.current, {
      sound: () => {
        heard.current = true
        if (calm()) return void play('cardDisplay')
        const every = Math.ceil(SOUND_GAP / each)
        for (let i = 0; i < tiles.length; i += every) play('cardDisplay', { after: i * each })
      },
    })
  }, [tiles.length, each])

  return (
    <div
      ref={row}
      className="po-row"
      data-marked={best && !many ? '' : undefined}
      style={{ '--count': tiles.length, '--each': `${each}s` } as React.CSSProperties}
    >
      {tiles.map((tile, i) => {
        const [{ card, level }] = tile
        const colour = RARITIES[rank(card)]?.color
        return (
          <div
            key={card.id}
            className="po-item"
            data-rarest={card.id === best ? '' : undefined}
            data-extra={isExtra(card) ? '' : undefined}
            style={{ '--i': i, '--rarity': colour } as React.CSSProperties}
          >
            {card.id === best && <span className="po-rarest">{txt.rarest}</span>}
            {tile.length > 1 ? (
              <button
                type="button"
                className="po-pile"
                title={txt.spread}
                aria-label={`${txt.spread}: ${RARITIES[rank(card)]?.name}, ${cardsN(tile.length)}`}
                onClick={() => setSpread([...spread, card.rarity])}
              >
                <CardView card={card} copyId={card.id} signed={card.signed} level={level} />
                <span className="po-times">×{tile.length}</span>
              </button>
            ) : <CardView card={card} copyId={card.id} signed={card.signed} level={level} />}
            <p className="text-xs text-neutral-400 min-h-8 mt-2">
              <Caption card={card} level={level} />
              {tile.length > 1 && <span className="block">{txt.pileMore(tile.length - 1)}</span>}
              {card.id === best && chance > 0 && !card.signed && (
                <span title={txt.chanceTitle} className="block text-white font-semibold">{txt.chance(oneIn(chance), percent(chance))}</span>
              )}
            </p>
          </div>
        )
      })}
    </div>
  )
}
