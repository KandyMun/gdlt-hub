import { CARD_TYPES, RARITIES, rarityOdds, type CardId, type CardSettings, type PoolCard } from '../rules'

// The chances shown on the packs page, 0 to 1, for one drawn card. They come from
// the same settings the server draws with.
export function packOdds(pool: PoolCard[], settings: CardSettings) {
  const rarities = rarityOdds(pool, settings)

  // Special cards exist only for levels with an animation, so their real chance
  // depends on how likely such a level is to be drawn.
  const animated = RARITIES.reduce((sum, r) => {
    const same = pool.filter((c) => c.rarity === r.id)
    return same.length ? sum + rarities[r.id] * (same.filter((c) => c.hasAnimation).length / same.length) : sum
  }, 0)
  const types = Object.fromEntries(CARD_TYPES.map((t) => [
    t.id, (settings.types[t.id].chance / 100) * (t.needsAnimation ? animated : 1),
  ]))
  const anyType = 1 - CARD_TYPES.reduce((none, t) => none * (1 - types[t.id]), 1)
  return { rarities, types, anyType }
}

// How likely it is to draw a card of this rarity with exactly these types. Only for
// comparing cards with each other: the smaller, the rarer. Which level it is doesn't
// count, or a common card would be rare just because there are many common levels.
export function likelihood(settings: CardSettings, card: CardId, hasAnimation: boolean): number {
  const chance = (id: string) => Math.min(1, settings.types[id].chance / 100)
  const usable = CARD_TYPES.filter((t) => !t.needsAnimation || hasAnimation || card.types.includes(t.id))
  const alone = usable.find((t) => t.exclusive && card.types.includes(t.id))
  const types = alone ? chance(alone.id)
    : usable.reduce((p, t) => p * (card.types.includes(t.id) ? chance(t.id) : 1 - chance(t.id)), 1)
  return (settings.rarities[card.rarity]?.weight ?? 0) * types
}

// The chance (0 to 1) that one drawn card is exactly this one: its rarity, then its level
// among the others of that rarity, then all of its types and none of the other ones.
// 0 for a card that packs no longer hold.
export function exactChance(pool: PoolCard[], settings: CardSettings, card: CardId): number {
  const same = pool.filter((c) => c.rarity === card.rarity)
  const level = same.find((c) => c.levelId === card.levelId)
  if (!level || CARD_TYPES.some((t) => t.needsAnimation && card.types.includes(t.id) && !level.hasAnimation)) return 0
  const weight = settings.rarities[card.rarity].weight
  if (weight === 0) return 0
  return (rarityOdds(pool, settings)[card.rarity] / same.length) * (likelihood(settings, card, level.hasAnimation) / weight)
}

// "1 in how many" of a chance: "7,5", "1 234", "1 250 000".
export const oneIn = (chance: number) =>
  (1 / chance).toLocaleString('lt-LT', { maximumFractionDigits: chance > 0.1 ? 1 : 0 })

export type PackOdds = ReturnType<typeof packOdds>

// A chance (0 to 1) as text. From 1 % up it has one decimal place; smaller ones keep
// their first two digits that aren't zero: "14,6 %", "0,38 %", "0,00054 %".
export function percent(chance: number): string {
  const n = chance * 100
  const rounding = n < 1 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 1 }
  return `${n.toLocaleString('lt-LT', rounding)}\u00a0%`
}
