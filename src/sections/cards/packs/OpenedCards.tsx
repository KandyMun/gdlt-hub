import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../../../shared/AuthContext'
import { play } from '../../../shared/sounds/sounds'
import { startTogether } from '../../../shared/sounds/together'
import { RARITIES, cardKey, exactChance, hasSpecialCard, likelihood, type CardSettings, type PoolCard } from '../rules'
import { isExtra, typeNames, useSomeStacks, type CardLevel, type DrawnCard } from '../data'
import { cardsN, txt } from '../text'
import { RarityName } from '../ui'
import CardView from '../CardView'
import { SignedTag } from '../Marks'
import { SPECIAL, calm } from './beats'
import { oneIn, percent } from './odds'

// The cards at the end of an opening. One pack: in the order they were drawn, with the
// rarest one, the special and the signed ones marked. Several packs: those first, then by rarity, with a card of its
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

const PAGE = 100 // tiles shown at first; scrolling down adds as many again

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
  // What SellPulled leaves unsold stays bright afterwards.
  const { stacks } = useSomeStacks(useAuth().user?.uid, cards.map((c) => cardKey(c.card)))
  const favorites = new Set(stacks.filter((s) => s.favorite).map((s) => s.key))
  const kept = ({ card }: Opened) => !!card.signed || favorites.has(cardKey(card))
  const [spread, setSpread] = useState<string[]>([]) // rarities whose pile was laid out
  // Signed ones have no chance to compare, so the rarest is one of the others.
  const signed = cards.length < 2 ? [] : cards.filter((c) => c.card.signed)
  const specials = cards.length < 2 ? [] : cards.filter((c) => !c.card.signed && c.card.types.includes(SPECIAL))
  const rarest = cards.length < 2 ? undefined : cards.filter((c) => !c.card.signed).sort(byRarest(settings))[0]
  const best = [...signed, ...specials, ...(rarest && !specials.includes(rarest) ? [rarest] : [])]
  const chance = rarest ? exactChance(pool, settings, rarest.card) : 0
  const tiles = !many ? cards.map((c) => [c])
    : [...best.map((c) => [c]), ...sorted(cards.filter((c) => !best.includes(c)), settings, spread)]

  const [limit, setLimit] = useState(PAGE)
  const first = Math.min(PAGE, tiles.length)
  const each = Math.min(0.07, 0.8 / first) // seconds from one card to the next

  // Every card is heard as it appears.
  const heard = useRef(false)
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (heard.current || !first || !row.current) return
    return startTogether(row.current, {
      sound: () => {
        heard.current = true
        if (calm()) return void play('cardDisplay')
        const every = Math.ceil(SOUND_GAP / each)
        for (let i = 0; i < first; i += every) play('cardDisplay', { after: i * each })
      },
    })
  }, [first, each])

  const end = useRef<HTMLDivElement>(null)
  const more = tiles.length > limit
  useEffect(() => {
    if (!more || !end.current) return
    const sight = new IntersectionObserver(([e]) => { if (e.isIntersecting) setLimit(limit + PAGE) }, { rootMargin: '600px' })
    sight.observe(end.current)
    return () => sight.disconnect()
  }, [more, limit])

  return (
    <div
      ref={row}
      className="po-row"
      data-marked={best.length && !many ? '' : undefined}
      style={{ '--count': first, '--each': `${each}s` } as React.CSSProperties}
    >
      {tiles.slice(0, limit).map((tile, i) => {
        const [{ card, level }] = tile
        const isRarest = tile[0] === rarest
        const colour = RARITIES[rank(card)]?.color
        return (
          <div
            key={card.id}
            className="po-item"
            data-best={best.includes(tile[0]) ? '' : undefined}
            data-extra={isExtra(card) && !kept(tile[0]) ? '' : undefined}
            data-kept={tile.some(kept) ? '' : undefined}
            style={{ '--i': i % PAGE, '--rarity': colour } as React.CSSProperties}
          >
            {best.includes(tile[0]) && <span className="po-label">{card.signed ? txt.signed : specials.includes(tile[0]) ? txt.specialShow : txt.rarest}</span>}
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
              {isRarest && chance > 0 && (
                <span title={txt.chanceTitle} className="block text-white font-semibold">{txt.chance(oneIn(chance), percent(chance))}</span>
              )}
            </p>
          </div>
        )
      })}
      {more && <div ref={end} className="basis-full h-px" />}
    </div>
  )
}
