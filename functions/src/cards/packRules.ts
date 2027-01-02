import { readEvents, type SiteEvent } from './boosts'
import { exactChance, type CardId, type CardSettings, type PoolCard } from './rules'

// Which packs there are, what each costs and what it can hold. Used by the Cloud Functions and the
// website alike, as rules.ts is, so it imports only that and boosts.ts.
//
// Everything is in one document, `cardSettings/packs`, which administrators edit on the site
// (Pakeliai → Administravimas → Pakeliai and Kortos).

// A named group of cards. The one of the LTCL isn't saved anywhere: it is whatever is on the list.
export interface Category {
  id: string
  name: string
  cards: number[] // level ids
}

export interface CardPack {
  id: string
  name: string
  about: string // one line about what is in it, shown over the list of its cards
  picture: string | null // in the middle of the wrapper; null for the usual one
  colour: string // of the wrapper; everything else on it follows from this
  price: number
  shown: boolean // players see it and can open it
  categories: string[] // whole ones: cards added to them later are in the pack too
  cards: number[] // and single ones, level ids
  by?: string // uid of whoever made it; moderators can change only their own
}

export interface CardPacks {
  categories: Category[]
  packs: CardPack[] // in the order they stand on the page
  events: SiteEvent[] // also those that are planned or have ended (boosts.ts)
}

export const LTCL = 'ltcl' // the id of both the category and the first pack
export const NONE = 'none' // stands for the cards that are in no category
export const PACKS_MAX = 30
export const CATEGORIES_MAX = 50
export const CARDS_MAX = 5000 // in one category, or picked one by one into a pack
export const NAME_MAX = 30
export const ABOUT_MAX = 120
const PRICE_MAX = 1_000_000

// The pack there has always been. It can be changed and hidden, but not deleted.
export const ltclPack = (price: number): CardPack => ({
  id: LTCL, name: 'LTCL pakelis', about: 'Lietuvos iššūkių sąrašo lygiai', picture: null, colour: '#2c2c33',
  price, shown: true, categories: [LTCL], cards: [],
})

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const levelIds = (v: unknown) => [...new Set(list(v))]
  .filter((x): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x > 0).slice(0, CARDS_MAX)
export const isPackId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{1,20}$/.test(v)

// Null when something without which it makes no sense is missing.
export function readCategory(raw: unknown): Category | null {
  const c = (raw ?? {}) as Partial<Category>
  const name = text(c.name, NAME_MAX)
  return isPackId(c.id) && c.id !== LTCL && name ? { id: c.id, name, cards: levelIds(c.cards) } : null
}

export function readPack(raw: unknown): CardPack | null {
  const p = (raw ?? {}) as Partial<CardPack>
  const name = text(p.name, NAME_MAX)
  if (!isPackId(p.id) || !name || typeof p.price !== 'number' || !Number.isFinite(p.price)) return null
  return {
    id: p.id, name, about: text(p.about, ABOUT_MAX),
    picture: typeof p.picture === 'string' && p.picture.length <= 1000 && /^https?:\/\/\S+$/.test(p.picture) ? p.picture : null,
    colour: typeof p.colour === 'string' && /^#[0-9a-f]{6}$/i.test(p.colour) ? p.colour : '#2c2c33',
    price: Math.round(Math.min(PRICE_MAX, Math.max(0, p.price))),
    shown: p.shown === true,
    categories: [...new Set(list(p.categories))].filter(isPackId).slice(0, CATEGORIES_MAX + 1),
    cards: levelIds(p.cards),
    ...(typeof p.by === 'string' && { by: p.by }),
  }
}

// Whatever is stored as complete packs. `price` is what the LTCL pack costs until it is first saved
// here: the one from the settings, where it was before there were several packs.
export function readPacks(raw: unknown, price: number): CardPacks {
  const r = (raw ?? {}) as Partial<Record<keyof CardPacks | 'boosts', unknown>> // `boosts`: where the first events were
  const packs = list(r.packs).flatMap((p) => readPack(p) ?? [])
  return {
    categories: list(r.categories).flatMap((c) => readCategory(c) ?? []),
    packs: packs.some((p) => p.id === LTCL) ? packs : [ltclPack(price), ...packs],
    events: readEvents(r.events ?? r.boosts),
  }
}

// The levels that are in a pack, whether or not they have a rarity yet.
export function levelsIn(pack: Pick<CardPack, 'categories' | 'cards'>, { categories }: Pick<CardPacks, 'categories'>, onList: (levelId: number) => boolean) {
  const ids = new Set([...pack.cards, ...categories.filter((c) => pack.categories.includes(c.id)).flatMap((c) => c.cards)])
  const ltcl = pack.categories.includes(LTCL)
  return (levelId: number) => ids.has(levelId) || (ltcl && onList(levelId))
}

// The ids of the categories that a level is in, or `NONE`.
export function categoriesOf({ categories }: Pick<CardPacks, 'categories'>, onList: (levelId: number) => boolean) {
  const own = new Map<number, string[]>()
  for (const { id, cards } of categories) for (const levelId of cards) own.set(levelId, [...(own.get(levelId) ?? []), id])
  return (levelId: number): string[] => {
    const all = [...(onList(levelId) ? [LTCL] : []), ...(own.get(levelId) ?? [])]
    return all.length ? all : [NONE]
  }
}

// The chance to draw exactly this card from the pack where it is the easiest to get, 0 to 1.
export const bestChance = (pools: PoolCard[][], settings: CardSettings, card: CardId): number =>
  Math.max(0, ...pools.map((pool) => exactChance(pool, settings, card)))
