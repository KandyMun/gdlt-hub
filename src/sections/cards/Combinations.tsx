import { CARD_TYPES, RARITIES, cardKey, cleanTypes, hasSpecialCard, type CardId } from './rules'
import { typeNames, type CardLevel, type Stack } from './data'
import { signOf } from './effects'
import { txt } from './text'

// Every set of types a card can have, from none to all of them. An exclusive type is only
// ever alone.
function combinations(hasAnimation: boolean): string[][] {
  const usable = CARD_TYPES.filter((t) => !t.needsAnimation || hasAnimation)
  const sets = usable.filter((t) => !t.exclusive)
    .reduce<string[][]>((all, t) => [...all, ...all.map((set) => [...set, t.id])], [[]])
  return [...sets, ...usable.filter((t) => t.exclusive).map((t) => [t.id])].sort((a, b) => a.length - b.length)
}

// A sign for each combination of types of one level: coloured for the owned ones, an empty
// ring for the others. Any of them can be chosen to see the card.
export default function Combinations({ level, rarity, stacks, chosen, onChoose }: {
  level: CardLevel
  rarity: string // of the cards that packs hold now
  stacks: Stack[] // the owned versions of this level
  chosen: string // key of the shown card
  onChoose: (card: CardId) => void
}) {
  const owned = new Set(stacks.map((s) => s.key))
  const cards = combinations(hasSpecialCard(level)).map((types): CardId => ({ levelId: level.levelId, rarity, types: cleanTypes(types) }))
  const listed = new Set(cards.map(cardKey))
  // Owned cards with an earlier rarity of the level, or a type it can no longer have.
  const older = stacks.filter((s) => !listed.has(s.key)).map((s): CardId => ({ levelId: s.levelId, rarity: s.rarity, types: s.types }))
  return (
    <div className="flex flex-col gap-2">
      <p className="text-neutral-400 text-xs font-semibold">{txt.versionsOwned(stacks.length, cards.length + older.length)}</p>
      <div className="flex flex-wrap gap-1 justify-center">
        {[...cards, ...older].map((card) => {
          const key = cardKey(card)
          const has = owned.has(key)
          const old = card.rarity !== rarity && RARITIES.find((r) => r.id === card.rarity)
          const name = `${typeNames(card.types) || txt.noType}${old ? ` (${old.name})` : ''}${has ? '' : `, ${txt.notOwned.toLowerCase()}`}`
          return (
            <button
              key={key} type="button" title={name} aria-label={name} aria-pressed={key === chosen}
              onClick={() => onChoose(card)}
              className={`size-7 grid place-items-center rounded-lg border transition-colors ${
                key === chosen ? 'border-white bg-neutral-700'
                  : has ? 'border-neutral-600 bg-neutral-800 hover:border-neutral-300'
                    : 'border-dashed border-neutral-700 hover:border-neutral-400'
              }`}
              style={old && key !== chosen ? { borderColor: old.color } : undefined}
            >
              {has
                ? <span className="size-4 rounded-full ring-1 ring-white/30" style={{ background: signOf(CARD_TYPES.map((t) => t.id).filter((t) => card.types.includes(t))) }} />
                : <span className="size-2.5 rounded-full border-2 border-neutral-500" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
