import { type CopyRef } from './rules'
import { txt } from './text'

// What a card of a trade means for the visitor: one they don't have yet, their last copy, or
// how many they will have afterwards. `owned` is how many they have now.
export type Mark = (key: string) => [text: string, colour: string]
export function marks(owned: (key: string) => number, give: CopyRef[], get: CopyRef[]): { give: Mark; get: Mark } {
  const times = (cards: CopyRef[], key: string) => cards.filter((c) => c.key === key).length
  const after = (key: string) => owned(key) - times(give, key) + times(get, key)
  return {
    give: (key) => (after(key) > 0 ? [txt.markLeft(after(key)), 'text-neutral-400']
      : [times(give, key) > 1 ? txt.markNone : txt.markLast, 'text-amber-400 font-semibold']),
    get: (key) => (owned(key) === 0 ? [txt.isNew, 'text-emerald-400 font-semibold']
      : [txt.markHave(after(key)), 'text-neutral-400']),
  }
}
