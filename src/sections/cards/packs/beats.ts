import { CARD_TYPES } from '../rules'
import type { DrawnCard } from '../data'

// What happens to a card after it is turned over: it shows as a plain one first, then gets its
// types one after another, from the most common to the rarest, and at the end it turns around into
// a signed one, if it is.
// This is the order the server draws in too: the rarity, the level, then a chance for every
// type (`drawCard` in functions/src/cards/rules.ts).

export const SPECIAL = 'special'
export const FULL = 'fullart'
export const SHOWN = 'shown' // the end of a special card's own show
export const SIGNED = 'signed'

export const beatsOf = (card: DrawnCard): string[] => [
  ...CARD_TYPES.filter((t) => card.types.includes(t.id)).flatMap((t) => (t.id === SPECIAL ? [SPECIAL, SHOWN] : [t.id])),
  ...(card.signed ? [SIGNED] : []),
]

// How a card is shown after the animation was skipped, when the cards turn over by themselves.
// `hand`: as if the visitor had turned it over: it gets its types one by one and waits for a
// click. `slow`: stays longer. `quick`: only passes by.
export type Pace = 'hand' | 'slow' | 'quick'
const HAND = ['legendary', 'mythic']
const RARE = 1 / 100_000 // less likely than this
const SLOW = 1 / 1000 // less likely than this
// A card that is always shown, even when everything is skipped. Special ones have a show of their own.
export const mustShow = (card: DrawnCard, chance: number) => !!card.signed || card.rarity === 'mythic' || (chance > 0 && chance < RARE)
export function paceOf(card: DrawnCard, chance: number): Pace {
  if (mustShow(card, chance) || HAND.includes(card.rarity) || card.types.length > 1 || card.types.includes(SPECIAL) || card.signed) return 'hand'
  return card.isNew && chance < SLOW ? 'slow' : 'quick'
}

// The card as it looks after the first `done` of them.
export function cardAt(card: DrawnCard, done: number): DrawnCard {
  const past = beatsOf(card).slice(0, done)
  return { ...card, types: card.types.filter((t) => past.includes(t)), signed: past.includes(SIGNED) ? card.signed : undefined }
}

// Whether the visitor asked for no movements; cards are then only shown.
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
