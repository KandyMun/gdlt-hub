import Money from '../../shared/currency/Money'
import { parseCardKey, sellValue, type CardSettings } from './rules'
import type { CardLevel } from './data'
import CardView from './CardView'
import TypeDots from './TypeDots'

// The cards that are about to be sold, the most expensive ones first. Equal cards are
// shown as one, with how many of them go and the price of each.
export default function SellList({ keys, levels, settings }: {
  keys: string[] // the card of every copy
  levels: Map<number, CardLevel>
  settings: CardSettings
}) {
  const counts = new Map<string, number>()
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1)
  const cards = [...counts].flatMap(([key, count]) => {
    const card = parseCardKey(key)
    const level = card && levels.get(card.levelId)
    return card && level ? [{ key, count, card, level, price: sellValue(settings, card) }] : []
  }).sort((a, b) => b.price - a.price || a.level.name.localeCompare(b.level.name))
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3 max-h-[45vh] overflow-y-auto overflow-x-hidden scheme-dark rounded-xl border border-neutral-800 bg-neutral-950/40 p-3 text-left">
      {cards.map(({ key, count, card, level, price }) => (
        <li key={key}>
          <CardView card={card} level={level} />
          <div className="flex flex-wrap items-center gap-x-1.5 mt-1 text-xs text-neutral-400">
            <span className="text-white font-bold">×{count}</span>
            <TypeDots types={card.types} />
            <span className="ml-auto text-neutral-200"><Money n={price} /></span>
          </div>
        </li>
      ))}
    </ul>
  )
}
