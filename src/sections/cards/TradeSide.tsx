import { cardPoints, parseCardKey, type CopyRef } from './rules'
import { useCardSettings, type CardLevel } from './data'
import { txt } from './text'
import CardView from './CardView'
import { SignedTag } from './Marks'
import type { Mark } from './tradeMarks'

// The cards of one side of a trade, each one a single copy, big enough to be read. Very many of them are smaller.
export default function TradeSide({ items, levels, mark, onRemove }: {
  items: CopyRef[]
  levels: Map<number, CardLevel>
  mark?: Mark
  onRemove?: (id: string) => void
}) {
  const settings = useCardSettings()
  if (items.length === 0) return <p className="text-neutral-600 text-sm py-2">{txt.tradeEmptySide}</p>
  return (
    <div className="grid gap-x-4 gap-y-5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${items.length > 8 ? 8 : 11}rem, 45%), 1fr))` }}>
      {items.map(({ key, id, signed }) => {
        const card = parseCardKey(key)
        const level = card && levels.get(card.levelId)
        if (!card || !level) return null
        const [text, colour] = mark?.(key) ?? []
        return (
          <div key={id} className="w-full max-w-60 mx-auto text-center">
            <CardView card={card} copyId={id} signed={signed} level={level} />
            <SignedTag signed={signed} level={level} className="text-sm mt-1.5" />
            <p title={txt.valueTitle} className="text-sm leading-tight mt-1.5 text-white font-semibold">{txt.valueOf(cardPoints(settings, { ...card, signed }))}</p>
            {text && <p className={`text-sm leading-tight mt-1 ${colour}`}>{text}</p>}
            <div className="text-xs mt-1 text-neutral-400 font-mono whitespace-nowrap">
              {id}
              {onRemove && (
                <button type="button" onClick={() => onRemove(id)} aria-label={`${txt.remove} ${id}`} className="block mx-auto px-2 text-xs text-neutral-500 hover:text-red-400">✕</button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
