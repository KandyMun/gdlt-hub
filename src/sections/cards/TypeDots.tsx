import { CARD_TYPES } from './rules'
import { TYPE_COLOURS, dotOf } from './effects'

// A small coloured dot for each type of a card, in the same colours as in the filters.
export default function TypeDots({ types }: { types: string[] }) {
  const shown = CARD_TYPES.filter((t) => types.includes(t.id))
  if (shown.length === 0) return null
  return (
    <span className="flex items-center gap-1 shrink-0">
      {shown.map((t) => (
        <span
          key={t.id}
          role="img"
          aria-label={t.name}
          title={t.name}
          className="size-3 rounded-full ring-1 ring-white/25"
          style={{ background: dotOf(TYPE_COLOURS[t.id]) }}
        />
      ))}
    </span>
  )
}
