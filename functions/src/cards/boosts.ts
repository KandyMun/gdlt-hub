import { CARD_TYPES, RARITIES, rarityOdds, type CardSettings, type PoolCard } from './rules'

// Packs that are cheaper, or better, for a limited time. Used by the Cloud Functions and the website
// alike, so it imports only rules.ts.
//
// Administrators put one in an event, which is for everybody and may also give something to whoever
// comes while it lasts (events are saved with the packs, packRules.ts), or in a promo code. What one
// member has got for themselves is in `boosts` of `cardPlayers/{uid}`.

export interface Effect {
  discount: number // percent off the price
  times: Record<string, number> // by id of a rarity or a type: how many times more often it is drawn
  packs: string[] // ids of the packs it is for; none means all of them
}
// One that can be started, and then lasts this long.
export interface Offer extends Effect { hours: number }
// One that was started.
export interface Boost extends Effect {
  id: string
  name: string // what players see; may be empty
  until: number // ms
}
// Its effect, if it has any, is for everybody from its beginning to its end. But with `hours` only members
// who come to the site meanwhile get it, each for so long after coming (gifts.ts).
export interface SiteEvent extends Boost {
  from: number // ms
  hours: number // 0: for everybody
  urvai: number // for everybody who comes, once
}
// What one member got from an event.
export interface Gift { id: string; name: string; urvai: number; boost: Boost | null }

export const DISCOUNT_MAX = 90 // a pack is never free, or there would be no end of them
export const TIMES_MAX = 100
export const HOURS_MAX = 24 * 30
export const BOOSTS_MAX = 20 // at the same time
export const BOOST_NAME_MAX = 40
export const GIFT_URVAI_MAX = 100_000

const RAISED = [...RARITIES, ...CARD_TYPES].map((x) => x.id)
const between = (v: unknown, min: number, max: number) =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min)

// Null when it would do nothing.
function readEffect(raw: unknown): Effect | null {
  const e = (raw ?? {}) as Partial<Effect>
  const times = Object.fromEntries(RAISED.map((id): [string, number] => [id, between(e.times?.[id], 1, TIMES_MAX)]).filter(([, n]) => n > 1))
  const discount = Math.round(between(e.discount, 0, DISCOUNT_MAX))
  if (!discount && !Object.keys(times).length) return null
  const packs = Array.isArray(e.packs) ? e.packs.filter((id): id is string => typeof id === 'string' && /^[a-z0-9]{1,20}$/.test(id)).slice(0, 30) : []
  return { discount, times, packs }
}

export function readOffer(raw: unknown): Offer | null {
  const effect = readEffect(raw)
  return effect && { ...effect, hours: Math.round(between((raw as Partial<Offer>).hours, 1, HOURS_MAX)) }
}

export const readBoosts = (raw: unknown): Boost[] => (Array.isArray(raw) ? raw : []).flatMap((b) => {
  const effect = readEffect(b)
  const { id, name, until } = (b ?? {}) as Partial<Boost>
  return effect && typeof id === 'string' && typeof until === 'number'
    ? [{ ...effect, id, name: typeof name === 'string' ? name.trim().slice(0, BOOST_NAME_MAX) : '', until }] : []
})

export function readEvent(raw: unknown): SiteEvent | null {
  const e = (raw ?? {}) as Partial<SiteEvent>
  const { discount, times, packs } = readEffect(raw) ?? { discount: 0, times: {}, packs: [] }
  const event = {
    id: e.id ?? '', name: typeof e.name === 'string' ? e.name.trim().slice(0, BOOST_NAME_MAX) : '',
    from: e.from ?? 0, until: e.until ?? 0, // the first ones began when they were made, and have no `from`
    discount, times, packs,
    hours: (e.hours ?? 0) > 0 ? Math.round(between(e.hours, 1, HOURS_MAX)) : 0, // never rounded to 0, which means everybody
    urvai: Math.round(between(e.urvai, 0, GIFT_URVAI_MAX)),
  }
  const good = typeof event.id === 'string' && Number.isSafeInteger(event.from) && Number.isSafeInteger(event.until)
  return good && event.from < event.until && (event.urvai || hasEffect(event)) ? event : null
}
export const readEvents = (raw: unknown): SiteEvent[] => (Array.isArray(raw) ? raw : []).flatMap((e) => readEvent(e) ?? [])

export const hasEffect = (e: Pick<Effect, 'discount' | 'times'>) => e.discount > 0 || Object.keys(e.times).length > 0
const isOn = (e: SiteEvent, now: number) => e.from <= now && e.until > now
export const forAll = (events: SiteEvent[], now: number): Boost[] => events.filter((e) => e.from <= now && !e.hours && hasEffect(e))
export const isGift = (e: SiteEvent) => e.urvai > 0 || (e.hours > 0 && hasEffect(e))
// `got`: ids of the events the member already has the gifts of.
export const giftsNow = (events: SiteEvent[], got: string[], now: number) => events.filter((e) => isOn(e, now) && isGift(e) && !got.includes(e.id))

export const startBoost = ({ hours, ...effect }: Offer, id: string, name: string, now: number): Boost =>
  ({ ...effect, id, name, until: now + hours * 60 * 60 * 1000 })

export const boostsOf = (boosts: Boost[], packId: string, now: number) =>
  boosts.filter((b) => b.until > now && (!b.packs.length || b.packs.includes(packId)))

// What several of them do together. They don't add up: the best one of each kind counts.
export function together(effects: Pick<Effect, 'discount' | 'times'>[]): Pick<Effect, 'discount' | 'times'> {
  const times: Record<string, number> = {}
  for (const e of effects) for (const [id, n] of Object.entries(e.times)) times[id] = Math.max(times[id] ?? 1, n)
  return { discount: Math.max(0, ...effects.map((e) => e.discount)), times }
}

export const priceAfter = (price: number, discount: number) =>
  (price > 0 ? Math.max(1, Math.round(price * (1 - discount / 100))) : 0)

// The same settings with the chances raised, for one pack. A rarity raised twice is drawn exactly twice
// as often, and the ones that aren't raised share what is left in the same proportions as before.
export function raisedChances(s: CardSettings, pool: PoolCard[], times: Record<string, number>): CardSettings {
  if (!Object.keys(times).length) return s
  const odds = rarityOdds(pool, s)
  const sum = (of: (id: string) => number) => RARITIES.filter((r) => times[r.id] > 1).reduce((n, r) => n + of(r.id), 0)
  const before = sum((id) => odds[id])
  const rest = before < 1 ? Math.max(0, 1 - sum((id) => odds[id] * times[id])) / (1 - before) : 0
  return {
    ...s,
    rarities: Object.fromEntries(Object.entries(s.rarities).map(([id, r]) => [id, { ...r, weight: odds[id] * (times[id] > 1 ? times[id] : rest) }])),
    types: Object.fromEntries(Object.entries(s.types).map(([id, t]) => [id, { ...t, chance: Math.min(100, t.chance * (times[id] ?? 1)) }])),
  }
}
