import Money from '../../shared/currency/Money'
import { parseCardKey, sellValue, type CardSettings, type CopyRef } from './rules'
import type { CardLevel } from './data'
import CardView from './CardView'
import { SignedTag } from './Marks'
import TypeDots from './TypeDots'

// The cards that are about to be sold, the most expensive ones first. Equal cards are
// shown as one, with how many of them go and the price of each; a signed one stands by itself.
export default function SellList({ cards: sold, levels, settings }: {
  cards: CopyRef[]
  levels: Map<number, CardLevel>
  settings: CardSettings
}) {
  const kinds = new Map<string, CopyRef & { count: number }>()
  for (const copy of sold) {
    const kind = copy.signed ? copy.id : copy.key
    kinds.set(kind, { ...copy, count: (kinds.get(kind)?.count ?? 0) + 1 })
  }
  const cards = [...kinds].flatMap(([kind, { key, signed, count }]) => {
    const card = parseCardKey(key)
    const level = card && levels.get(card.levelId)
    return card && level ? [{ kind, count, card, signed, level, price: sellValue(settings, { ...card, signed }) }] : []
  }).sort((a, b) => b.price - a.price || a.level.name.localeCompare(b.level.name))
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3 max-h-[45vh] overflow-y-auto overflow-x-hidden scheme-dark rounded-xl border border-neutral-800 bg-neutral-950/40 p-3 text-left">
      {cards.map(({ kind, count, card, signed, level, price }) => (
        <li key={kind}>
          <CardView card={card} copyId={signed && kind} signed={signed} level={level} />
          <div className="flex flex-wrap items-center gap-x-1.5 mt-1 text-xs text-neutral-400">
            <span className="text-white font-bold">×{count}</span>
            <TypeDots types={card.types} />
            <SignedTag signed={signed} level={level} />
            <span className="ml-auto text-neutral-200"><Money n={price} /></span>
          </div>
        </li>
      ))}
    </ul>
  )
}
