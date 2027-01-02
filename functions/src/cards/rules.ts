// The rules of the card game: rarities, card types, prices, odds and the small
// calculations built on them.
//
// This file is used by BOTH the Cloud Functions and the website (through
// src/sections/cards/rules.ts), so it must stay free of imports. The server is
// what decides; the website only uses it to show the same numbers.
//
// The numbers below are starting values. An administrator can change them on
// the site (Pakeliai → Administravimas → Nustatymai) without touching this file.

// Where the card functions run: next to the database, which is in Europe, because one
// request makes several trips to it. After changing this, deploy the card functions
// and delete the ones left in the old region (see src/sections/cards/README.md).
export const CARDS_REGION = 'europe-west1'

// ─── Rarities, from most common to rarest ────────────────────────────────────
// `id` is saved on every owned card: never change the id of an existing rarity.

export interface Rarity {
  id: string
  name: string
  color: string
  weight: number // how often it drops, relative to the other rarities
  sell: number // currency for selling one card
  points: number // collection points for one card
}

export const RARITIES: Rarity[] = [
  { id: 'common', name: 'Įprasta', color: '#a8b0bd', weight: 50, sell: 4, points: 10 },
  { id: 'uncommon', name: 'Neįprasta', color: '#4ade80', weight: 25, sell: 8, points: 25 },
  { id: 'rare', name: 'Reta', color: '#60a5fa', weight: 14, sell: 15, points: 60 },
  { id: 'epic', name: 'Epinė', color: '#c084fc', weight: 7, sell: 35, points: 150 },
  { id: 'legendary', name: 'Legendinė', color: '#fbbf24', weight: 3, sell: 90, points: 400 },
  { id: 'mythic', name: 'Mistinė', color: '#fb5a6e', weight: 1, sell: 250, points: 1000 },
]

// ─── Card types, from lowest to highest ──────────────────────────────────────
// `id` is saved on every owned card: never change the id of an existing type.
// To add a type, add a line here and its look in src/sections/cards/effects.tsx.

export interface CardType {
  id: string
  name: string
  chance: number // percent chance for a drawn card to get this type
  multiplier: number // points multiplier; several types multiply each other
  sellMultiplier: number // the same for the currency a card sells for
  exclusive?: boolean // never combined with other types
  needsAnimation?: boolean // exists only for levels that have a special card (hasSpecialCard)
}

// Whether a level has a special card: staff approved a design of it (designs.ts) or uploaded
// an animation, which then covers an ordinary card.
export const hasSpecialCard = (card: { special?: unknown; animation?: unknown }): boolean => !!(card.special || card.animation)

export const CARD_TYPES: CardType[] = [
  { id: 'shiny', name: 'Blizgi', chance: 10, multiplier: 1.2, sellMultiplier: 1.2 },
  { id: 'foil', name: 'Folija', chance: 6, multiplier: 1.5, sellMultiplier: 1.5 },
  { id: 'holo', name: 'Holografinė', chance: 4, multiplier: 2, sellMultiplier: 2 },
  { id: 'lenticular', name: 'Lentikuliarinė', chance: 3, multiplier: 2.5, sellMultiplier: 2.5 },
  { id: 'fullart', name: 'Pilna', chance: 1.5, multiplier: 3, sellMultiplier: 3 },
  { id: 'negative', name: 'Negatyvi', chance: 0.8, multiplier: 5, sellMultiplier: 5 },
  { id: 'special', name: 'Speciali', chance: 0.4, multiplier: 10, sellMultiplier: 10, exclusive: true, needsAnimation: true },
]

// ─── Settings ────────────────────────────────────────────────────────────────

export interface CardSettings {
  packPrice: number // of the LTCL pack until it is first saved among the packs (packRules.ts)
  packSize: number
  startBalance: number // what a new player begins with
  refillAmount: number // daily currency added every `refillSeconds`…
  refillSeconds: number
  refillCap: number // …until there is this much of it
  duplicateShare: number // percent of the previous copy's points that each further copy gives
  rarities: Record<string, { weight: number; sell: number; points: number }>
  types: Record<string, { chance: number; multiplier: number; sellMultiplier: number }>
}

export const DEFAULT_SETTINGS: CardSettings = {
  packPrice: 100,
  packSize: 5,
  startBalance: 500,
  refillAmount: 10,
  refillSeconds: 30 * 60,
  refillCap: 500,
  duplicateShare: 50,
  rarities: Object.fromEntries(
    RARITIES.map((r) => [r.id, { weight: r.weight, sell: r.sell, points: r.points }]),
  ),
  types: Object.fromEntries(
    CARD_TYPES.map((t) => [t.id, { chance: t.chance, multiplier: t.multiplier, sellMultiplier: t.sellMultiplier }]),
  ),
}

function num(v: unknown, fallback: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
}
function int(v: unknown, fallback: number, min: number, max: number): number {
  return Math.round(num(v, fallback, min, max))
}

const MAX = 1_000_000

// Turn whatever is stored (or sent) into complete, sane settings. Anything
// missing falls back to the defaults, so a newly added rarity or type works
// before anyone has opened the settings page.
export function readSettings(raw: unknown): CardSettings {
  // `refillMinutes` is how the interval was saved before it was set in seconds.
  const s = (raw ?? {}) as Partial<CardSettings> & { refillMinutes?: number }
  const seconds = s.refillSeconds ?? (typeof s.refillMinutes === 'number' ? s.refillMinutes * 60 : undefined)
  const d = DEFAULT_SETTINGS
  return {
    packPrice: int(s.packPrice, d.packPrice, 0, MAX),
    packSize: int(s.packSize, d.packSize, 1, 10),
    startBalance: int(s.startBalance, d.startBalance, 0, MAX),
    refillAmount: int(s.refillAmount, d.refillAmount, 0, MAX),
    refillSeconds: int(seconds, d.refillSeconds, 1, 60 * 60 * 24 * 7),
    refillCap: int(s.refillCap, d.refillCap, 0, MAX),
    duplicateShare: num(s.duplicateShare, d.duplicateShare, 0, 100),
    rarities: Object.fromEntries(
      RARITIES.map((r) => {
        const v = s.rarities?.[r.id]
        return [r.id, {
          weight: num(v?.weight, r.weight, 0, MAX),
          sell: int(v?.sell, r.sell, 0, MAX),
          points: int(v?.points, r.points, 0, MAX),
        }]
      }),
    ),
    types: Object.fromEntries(
      CARD_TYPES.map((t) => {
        const v = s.types?.[t.id]
        return [t.id, {
          chance: num(v?.chance, t.chance, 0, 100),
          multiplier: num(v?.multiplier, t.multiplier, 1, 1000),
          sellMultiplier: num(v?.sellMultiplier, t.sellMultiplier, 1, 1000),
        }]
      }),
    ),
  }
}

// ─── What a card is ──────────────────────────────────────────────────────────
// A card = level + rarity + set of types. Two cards with the same three are
// duplicates (copies of the same card). The rarity is part of the card, which is what lets old ("vintage")
// cards keep theirs when staff change a level's rarity.

export interface CardId {
  levelId: number
  rarity: string
  types: string[]
}

export const isRarity = (id: unknown): id is string => RARITIES.some((r) => r.id === id)

// Clean list of types: known ones only, no repeats, exclusive ones alone.
// Sorted by id (not by hierarchy) so reordering CARD_TYPES never changes keys.
export function cleanTypes(types: string[]): string[] {
  const known = CARD_TYPES.filter((t) => types.includes(t.id))
  const alone = known.find((t) => t.exclusive)
  return alone ? [alone.id] : known.map((t) => t.id).sort()
}

// Text key of a card, also its document id: "82051808_rare_foil-holo".
export function cardKey(c: CardId): string {
  return `${c.levelId}_${c.rarity}_${cleanTypes(c.types).join('-') || 'base'}`
}

export function parseCardKey(key: unknown): CardId | null {
  if (typeof key !== 'string') return null
  const m = key.match(/^(\d{1,12})_([a-z]+)_([a-z-]+)$/)
  if (!m || !isRarity(m[2])) return null
  const card = { levelId: Number(m[1]), rarity: m[2], types: m[3] === 'base' ? [] : m[3].split('-') }
  return cardKey(card) === key ? card : null
}

// One physical card. Every copy has its own id, which is printed on it and stays
// the same when the card is traded.
export interface Copy {
  id: string // "7K3F-9QXM-2B8D"
  at: number // when its owner got it, ms
  drawnAt: number // when it came out of a pack, ms
  signed?: Signed // has an autograph, which nothing takes off
}

// An autograph on a copy. How it looks is in the level's `autographs` (autographs.ts).
export interface Signed {
  id: string
  n: number // which one of the limited number it is, from 1
}

// Points at one copy: which card it is, and which of its copies.
export interface CopyRef {
  key: string
  id: string
  signed?: Signed // the server looks it up itself and never believes what it is sent
}

export const TRADE_MAX = 50 // cards on one side of a trade
export const SELL_MAX = 200 // cards sold in one request
// Packs opened in one request. Players are limited by their money; this only keeps anyone from
// asking the server for millions, because the cards are drawn before the money is counted.
export const OPEN_MAX = 1000

// ─── Values ──────────────────────────────────────────────────────────────────

export const SIGNED_TIMES = 100 // a signed card is worth this many times the value of its rarity, whatever its types

// What the value of one copy depends on.
export interface Valued { rarity: string; types: string[]; signed?: unknown }

export function typeMultiplier(s: CardSettings, types: string[]): number {
  return cleanTypes(types).reduce((m, id) => m * s.types[id].multiplier, 1)
}

export function cardPoints(s: CardSettings, c: Valued): number {
  return Math.round((s.rarities[c.rarity]?.points ?? 0) * (c.signed ? SIGNED_TIMES : typeMultiplier(s, c.types)))
}

export function sellValue(s: CardSettings, c: Valued): number {
  const times = c.signed ? SIGNED_TIMES : cleanTypes(c.types).reduce((m, id) => m * s.types[id].sellMultiplier, 1)
  return Math.round((s.rarities[c.rarity]?.sell ?? 0) * times)
}

// Points a player gets for owning `count` copies of one card without an autograph. The first
// copy gives all of its points and every further one only a share of the copy before it: with
// a share of 50 % that is 100 %, 50 %, 25 % and so on.
function plainPoints(s: CardSettings, c: { rarity: string; types: string[] }, count: number): number {
  if (count <= 0) return 0
  const share = s.duplicateShare / 100
  const copies = share === 1 ? count : (1 - share ** count) / (1 - share)
  return Math.round(cardPoints(s, c) * copies)
}

// Points for all the copies of one card. Every signed one is the only one with its number, so it
// gives all of its points and doesn't count as a duplicate.
export function stackPoints(s: CardSettings, c: { rarity: string; types: string[] }, copies: { signed?: unknown }[]): number {
  const signed = copies.filter((x) => x.signed).length
  return plainPoints(s, c, copies.length - signed) + signed * cardPoints(s, { ...c, signed: true })
}

// What a trade does to one player's points: how many the copies given away take with
// them and how many the received ones bring. Both depend on how many copies of the same
// card without an autograph the player has (`owned`), because further ones are worth less.
export interface PointChange {
  lost: number
  won: number
}

export function tradePoints(
  s: CardSettings, owned: (key: string) => number, give: CopyRef[], get: CopyRef[],
): PointChange {
  const change = { lost: 0, won: 0 }
  for (const key of new Set([...give, ...get].map((c) => c.key))) {
    const card = parseCardKey(key)
    if (!card) continue
    const [gone, come] = [give, get].map((list) => {
      const copies = list.filter((c) => c.key === key)
      const signed = copies.filter((c) => c.signed).length
      return { plain: copies.length - signed, signed: signed * cardPoints(s, { ...card, signed: true }) }
    })
    const before = owned(key)
    const left = Math.max(0, before - gone.plain)
    const after = left + come.plain
    change.lost += plainPoints(s, card, before) - plainPoints(s, card, left) + gone.signed
    change.won += plainPoints(s, card, after) - plainPoints(s, card, left) + come.signed
  }
  return change
}

// ─── Currency ────────────────────────────────────────────────────────────────
// A player has two kinds of it. The daily one refills by itself up to a limit. The
// earned one (cards sold, promo codes) has no limit and doesn't slow the refill down.
// Paying takes the daily one first. Only the sum and the earned part are saved.
//
// Nothing runs in the background: the balance is worked out from the time that
// passed. While the daily part is full the refill is paused and the clock stands still.

export interface Wallet {
  balance: number // both kinds together
  earned?: number // missing in what was saved before the two were kept apart
  refillAt: number // time the current refill step started, ms
}

// Before the split everything over the limit can only have been earned.
export function earnedPart(w: Wallet, s: CardSettings): number {
  return Math.min(w.balance, w.earned ?? Math.max(0, w.balance - s.refillCap))
}

export function refill(w: Wallet, s: CardSettings, now: number): Required<Wallet> {
  const earned = earnedPart(w, s)
  const daily = w.balance - earned
  if (daily >= s.refillCap) return { balance: w.balance, earned, refillAt: now }
  const step = s.refillSeconds * 1000
  const steps = Math.max(0, Math.floor((now - w.refillAt) / step))
  const filled = Math.min(s.refillCap, daily + steps * s.refillAmount)
  return { balance: earned + filled, earned, refillAt: filled >= s.refillCap ? now : w.refillAt + steps * step }
}

// ─── Drawing cards ───────────────────────────────────────────────────────────

export interface PoolCard {
  levelId: number
  rarity: string
  hasAnimation: boolean
}

// Chance (0–1) of each rarity, counting only rarities that have cards.
export function rarityOdds(pool: PoolCard[], s: CardSettings): Record<string, number> {
  const weights = RARITIES.map((r) => ({
    id: r.id,
    w: pool.some((c) => c.rarity === r.id) ? s.rarities[r.id].weight : 0,
  }))
  const total = weights.reduce((sum, x) => sum + x.w, 0)
  return Object.fromEntries(weights.map((x) => [x.id, total > 0 ? x.w / total : 0]))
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

// Average currency from selling every card of one pack. If this reaches the
// pack price, players can open packs forever.
export function packSellValue(pool: PoolCard[], s: CardSettings): number {
  const odds = rarityOdds(pool, s)
  // How many times the types raise the price on average, drawn as in drawCard below.
  const raise = (hasAnimation: boolean) => {
    const usable = CARD_TYPES.filter((t) => !t.needsAnimation || hasAnimation)
      .map((t) => ({ alone: !!t.exclusive, p: Math.min(1, s.types[t.id].chance / 100), times: s.types[t.id].sellMultiplier }))
    const mixed = usable.filter((t) => !t.alone).reduce((m, t) => m * (1 + t.p * (t.times - 1)), 1)
    return usable.filter((t) => t.alone).reduceRight((rest, t) => t.p * t.times + (1 - t.p) * rest, mixed)
  }
  const still = raise(false)
  const animated = raise(true)
  return s.packSize * RARITIES.reduce((sum, r) => {
    const cards = pool.filter((c) => c.rarity === r.id)
    if (cards.length === 0) return sum
    const share = cards.filter((c) => c.hasAnimation).length / cards.length
    return sum + odds[r.id] * s.rarities[r.id].sell * (share * animated + (1 - share) * still)
  }, 0)
}

// Draw one card. `rand` returns a number from 0 up to (not including) 1.
// Returns null when there is nothing to draw.
export function drawCard(pool: PoolCard[], s: CardSettings, rand: () => number): CardId | null {
  const odds = rarityOdds(pool, s)
  const possible = RARITIES.filter((r) => odds[r.id] > 0)
  if (possible.length === 0) return null

  let roll = rand()
  let rarity = possible[possible.length - 1].id
  for (const r of possible) {
    if (roll < odds[r.id]) { rarity = r.id; break }
    roll -= odds[r.id]
  }
  const level = pool.filter((c) => c.rarity === rarity)
  const picked = level[Math.floor(rand() * level.length)]

  // Exclusive types are tried first; otherwise every type rolls on its own, so
  // combinations come up naturally.
  const hit = (t: CardType) => rand() * 100 < s.types[t.id].chance
  const usable = CARD_TYPES.filter((t) => !t.needsAnimation || picked.hasAnimation)
  const alone = usable.filter((t) => t.exclusive).find(hit)
  const types = alone ? [alone.id] : usable.filter((t) => !t.exclusive).filter(hit).map((t) => t.id)
  return { levelId: picked.levelId, rarity, types: cleanTypes(types) }
}
