import { CARD_TYPES, RARITIES, rarityOdds, type CardSettings, type PoolCard } from '../rules'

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
