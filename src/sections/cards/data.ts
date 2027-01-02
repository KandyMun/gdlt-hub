import { useEffect, useMemo, useState } from 'react'
import { collection, doc, getDocs, limit, onSnapshot, query, updateDoc, where, type DocumentSnapshot, type QuerySnapshot } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { useAuth } from '../../shared/AuthContext'
import { cardFunctions, db } from '../../shared/firebase'
import { liveDoc, liveJoint, liveList, useLive } from '../../shared/live'
import { uploadDaily } from '../../shared/dailyUpload'
import { levelThumbnailUrl } from '../../shared/aredl'
import { play } from '../../shared/sounds/sounds'
import { useLtclLevels, type LtclLevel } from '../ltcl/ltclLevels'
import {
  SELL_MAX, CARD_TYPES, DEFAULT_SETTINGS, cleanTypes, hasSpecialCard, isRarity, levelsIn, parseCardKey, readPacks, categoriesOf, LTCL, NONE, forAll, giftsNow, isGift, readBoosts, readSettings,
  type Boost, type CardId, type CardPack, type CardPacks, type CardSettings, type Category, type Copy, type CopyRef, type Gift, type PointChange, type PoolCard, type Signed, type SiteEvent,
} from './rules'
import { txt } from './text'
import { readSignNames, type Autograph, type SignNames } from './special/design'

// Everything the cards section reads from and sends to Firebase. Reads are live;
// every change goes through a Cloud Function (functions/src/cards), except for
// marking a favorite. What several pages show is kept between them (shared/live.ts).

// ─── Levels as cards ─────────────────────────────────────────────────────────

// Which design from the workshop a level uses, and whose it is. What a special card looks
// like is loaded separately (special/).
export interface MadeBy {
  designId: string
  authorName: string
  others?: string[] // who made it together with the author; missing in the first ones
}

// What staff write about a level they add themselves; for the others the LTCL knows it.
export type CustomLevel = Pick<LtclLevel, 'name' | 'publisher' | 'creators' | 'verifier' | 'isNong'>

// What staff saved for a level (`cards/{levelId}`).
interface CardDef {
  levelId: number
  rarity?: string | null
  image?: string | null
  imageFull?: string | null
  animation?: string | null
  special?: MadeBy | null
  pictures?: Partial<Record<'image' | 'imageFull', MadeBy | null>> | null
  autographs?: Record<string, Autograph>
  songName?: string | null
  releaseDate?: string | null
  description?: string | null
  // The level itself, when it isn't on the LTCL and staff added it.
  custom?: CustomLevel | null
  // The level as it was when last drawn, for levels deleted from the LTCL.
  lastSeen?: Pick<LtclLevel, 'name' | 'publisher' | 'thumbnail' | 'youtubeId'>
}

// A level with everything a card can show about it.
export interface CardLevel {
  levelId: number
  name: string
  publisher: string
  creators: string[]
  verifier: string
  placement: number | null
  onList: boolean // on the LTCL now
  custom: boolean // not from the LTCL, added by staff
  rarity: string | null // null: not in packs
  levelImages: string[] // the level's own pictures to try, best first
  customImage: string | null // chosen for its cards…
  customFull: string | null // …and for the ones covered by a picture whole
  animation: string | null
  special: MadeBy | null
  pictures: CardDef['pictures'] // whose `customImage` and `customFull` are, if made in the workshop
  autographs: Record<string, Autograph> // approved ones on its cards, by the id of the work
  songName: string | null
  isNong: boolean // plays a song that isn't on Newgrounds
  releaseDate: string | null
  description: string | null
}

export function toCardLevel(levelId: number, level: LtclLevel | undefined, def: CardDef | undefined): CardLevel {
  const info = level ?? def?.custom
  const base: CardDef['lastSeen'] = level ?? (def?.custom ? { ...def.custom, thumbnail: null, youtubeId: null } : def?.lastSeen)
  const youtube = base?.youtubeId
  return {
    levelId,
    name: base?.name || String(levelId),
    publisher: base?.publisher ?? '',
    creators: info?.creators ?? [],
    verifier: info?.verifier ?? '',
    placement: level?.placement ?? null,
    onList: !!level,
    custom: !level && !!def?.custom,
    rarity: isRarity(def?.rarity) ? def.rarity : null,
    levelImages: [
      base?.thumbnail,
      levelThumbnailUrl(levelId),
      youtube && `https://i.ytimg.com/vi/${youtube}/maxresdefault.jpg`,
      youtube && `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg`,
    ].filter((x): x is string => !!x),
    customImage: def?.image ?? null,
    customFull: def?.imageFull ?? null,
    animation: def?.animation ?? null,
    special: def?.special ?? null,
    pictures: def?.pictures ?? null,
    autographs: def?.autographs ?? {},
    songName: def?.songName ?? null,
    isNong: !!info?.isNong,
    releaseDate: def?.releaseDate ?? null,
    description: def?.description ?? null,
  }
}

// Every set of types a card can have, from none to all of them. An exclusive type is only
// ever alone.
function combinations(hasAnimation: boolean): string[][] {
  const usable = CARD_TYPES.filter((t) => !t.needsAnimation || hasAnimation)
  const sets = usable.filter((t) => !t.exclusive)
    .reduce<string[][]>((all, t) => [...all, ...all.map((set) => [...set, t.id])], [[]])
  return [...sets, ...usable.filter((t) => t.exclusive).map((t) => [t.id])].sort((a, b) => a.length - b.length).map(cleanTypes)
}
const SETS = [combinations(false), combinations(true)]
export const typeSets = (level: CardLevel) => SETS[Number(hasSpecialCard(level))]

// Autographs that are still in a pack, those with the fewest left first. One whose cards are all
// given out is among them a little longer, at the end.
export interface Signable { id: string; level: CardLevel; autograph: Autograph; left: number }
const STAYS = 2 * 24 * 60 * 60 * 1000 // ms after the last card
const lastGot = (a: Autograph) => Math.max(0, ...Object.values(a.got ?? {}).map((g) => g.at))
const signedOn = (level: CardLevel): Signable[] => Object.entries(level.autographs)
  .filter(([, a]) => a.open && (a.given < a.run || Date.now() - lastGot(a) < STAYS))
  .map(([id, autograph]) => ({ id, level, autograph, left: autograph.run - autograph.given }))
export const signableOf = (levels: Map<number, CardLevel>, pool: PoolCard[]) => pool.flatMap((c) => signedOn(levels.get(c.levelId)!))
  .sort((a, b) => Number(!a.left) - Number(!b.left) || a.left - b.left)

// The pictures to try for a card, best first. A card without one of its own shows the other.
export function imagesOf(l: CardLevel, full = false): string[] {
  const own = full ? [l.customFull, l.customImage] : [l.customImage]
  return [...own.filter((x) => x !== null), ...l.levelImages]
}

// Every LTCL level by its placement, then by name those that staff added and deleted ones that still
// exist as cards. `now`: for staff who edit them.
const cardDefs = liveJoint('cards', (all) => new Map(all.map(([id, d]) => [Number(id), d as CardDef])))

const NO_LEVELS = new Map<number, CardLevel>()
export function useCardLevels(now = false) {
  const { levels, loaded } = useLtclLevels(now)
  const defs = useLive(cardDefs(now))
  return useMemo(() => {
    if (!loaded || !defs) return { levels: NO_LEVELS, loaded: false }
    const byId = new Map<number, CardLevel>()
    for (const l of levels) byId.set(l.levelId, toCardLevel(l.levelId, l, defs.get(l.levelId)))
    const others = [...defs].flatMap(([id, def]) => (byId.has(id) ? [] : [toCardLevel(id, undefined, def)]))
    for (const l of others.sort((a, b) => a.name.localeCompare(b.name))) byId.set(l.levelId, l)
    return { levels: byId, loaded: true }
  }, [levels, loaded, defs])
}


const cardSettings = liveDoc(() => doc(db, 'cardSettings', 'main'), (snap) => readSettings(snap.data()))
export const useCardSettings = (): CardSettings => useLive(cardSettings()) ?? DEFAULT_SETTINGS

// ─── Packs ───────────────────────────────────────────────────────────────────

// Whether packs can hold the level's cards, once it has a rarity.
export const isLive = (level: CardLevel) => level.onList || level.custom

// A pack with the cards it can give now, in the form the rules work with.
export interface FullPack extends CardPack { pool: PoolCard[] }

const cardPacks = liveDoc(() => doc(db, 'cardSettings', 'packs'), (snap) => snap.data() ?? {})
export function useCardPacks(levels: Map<number, CardLevel>) {
  const raw = useLive(cardPacks())
  const { packPrice } = useCardSettings()
  return useMemo(() => {
    const all = readPacks(raw, packPrice)
    const packs = all.packs.map((p): FullPack => ({ ...p, pool: poolOf(p, all, levels) }))
    return { packs, categories: all.categories, events: all.events, loaded: raw !== undefined }
  }, [raw, packPrice, levels])
}
export function poolOf(pack: Pick<CardPack, 'categories' | 'cards'>, sets: Pick<CardPacks, 'categories'>, levels: Map<number, CardLevel>): PoolCard[] {
  const holds = levelsIn(pack, sets, (id) => !!levels.get(id)?.onList)
  return [...levels.values()].flatMap((l) => (
    l.rarity && isLive(l) && holds(l.levelId) ? [{ levelId: l.levelId, rarity: l.rarity, hasAnimation: hasSpecialCard(l) }] : []))
}

// The time now, which moves on by itself when the next of these moments (ms) comes.
function useNowAt(moments: number[]): number {
  const [now, setNow] = useState(Date.now)
  const next = Math.min(...moments.filter((at) => at > now))
  useEffect(() => {
    if (next === Infinity) return
    // Longer waits than about 24 days don't work; it then simply looks again.
    const timer = setTimeout(() => setNow(Date.now()), Math.min(2 ** 31 - 1, Math.max(0, next - Date.now())))
    return () => clearTimeout(timer)
  }, [next, now])
  return now
}

// The boosts of packs that the visitor has now: those that events have for everybody, and their own.
export type ActiveBoost = Boost & { mine: boolean }
export function useBoosts(events: SiteEvent[]): ActiveBoost[] {
  const { player } = usePlayer(useAuth().user?.uid)
  const own = useMemo(() => readBoosts(player?.boosts), [player?.boosts])
  const now = useNowAt([...events.flatMap((e) => [e.from, e.until]), ...own.map((b) => b.until)])
  return useMemo(() => [
    ...forAll(events, now).map((b) => ({ ...b, mine: false })), ...own.map((b) => ({ ...b, mine: true })),
  ].filter((b) => b.until > now), [events, own, now])
}

// Events that haven't ended, the one that begins first in front.
export function useEventsAhead(events: SiteEvent[]) {
  const now = useNowAt(events.flatMap((e) => [e.from, e.until]))
  return { now, events: events.filter((e) => e.until > now).sort((a, b) => a.from - b.from) }
}
export const saveEvent = action<{ event: Omit<SiteEvent, 'id'> } | { remove: string }, { ok: true }>('saveCardBoost')

// Ids of the events that have something for this member now, which they haven't got yet.
export function useGiftsWaiting(uid: string): string[] {
  const raw = useLive(cardPacks())
  const events = useMemo(() => readPacks(raw, 0).events.filter(isGift), [raw])
  const { player, loaded } = usePlayer(uid)
  const now = useNowAt(events.flatMap((e) => [e.from, e.until]))
  return loaded ? giftsNow(events, player?.gotFrom ?? [], now).map((e) => e.id) : []
}
export const claimGifts = action<void, { gifts: Gift[] }>('claimEventGifts')

// The picture on a pack; those without their own have the usual one.
export const packPicture = (picture: string | null) => picture ?? `${import.meta.env.BASE_URL}loadingWheel.png`

// The names of some packs in one line.
export function usePackNames(ids: string[]): string {
  return readPacks(useLive(cardPacks()), 0).packs.filter((p) => ids.includes(p.id)).map((p) => p.name).join(', ')
}

// What each of the packs that players can open holds. A card's chance is the one in the pack where it
// is the easiest to get (`bestChance`).
export function usePools(levels: Map<number, CardLevel>): PoolCard[][] {
  const { packs } = useCardPacks(levels)
  return useMemo(() => packs.filter((p) => p.shown).map((p) => p.pool), [packs])
}
export const idsIn = (pools: PoolCard[][]) => new Set(pools.flat().map((c) => c.levelId))

// The categories that have any cards players can get, by which they can follow and filter theirs: each
// with the levels it has in packs. `of` gives the ids of the ones that a level is in.
export interface CategoryView {
  id: string
  name: string
  picture: string | null // of its pack: the one that holds only this category, or else the first with it
  levelIds: number[]
}
export function useCategories(levels: Map<number, CardLevel>, pools: PoolCard[][]): { list: CategoryView[]; of: (levelId: number) => string[] } {
  const { categories, packs } = useCardPacks(levels)
  return useMemo(() => {
    const holding = (id: string) => packs.filter((p) => p.shown && p.categories.includes(id))
    const pictureOf = (id: string) => (holding(id).find((p) => p.categories.length === 1) ?? holding(id)[0])?.picture ?? null
    const of = categoriesOf({ categories }, (id) => !!levels.get(id)?.onList)
    const held = new Map<string, number[]>()
    for (const levelId of idsIn(pools)) for (const id of of(levelId)) held.set(id, [...(held.get(id) ?? []), levelId])
    const list = [{ id: LTCL, name: 'LTCL' }, ...categories, { id: NONE, name: txt.noCategory }]
      .flatMap(({ id, name }) => (held.has(id) ? [{ id, name, picture: pictureOf(id), levelIds: held.get(id)! }] : []))
    return { list, of }
  }, [categories, packs, levels, pools])
}

export const saveCardPack = action<{ pack: Omit<CardPack, 'id'> & { id?: string } } | { remove: string } | { order: string[] }, { id: string | null }>('saveCardPack')
export const saveCategory = action<{ category: Omit<Category, 'id'> & { id?: string } } | { remove: string }, { id: string | null }>('saveCardCategory')
export const deleteCustomLevel = action<{ levelId: number }, { ok: true }>('deleteCustomLevel')

// ─── Settings ────────────────────────────────────────────────────────────────

// The names that staff gave to members for signing cards, by the member's id.
const signNames = liveDoc(() => doc(db, 'cardSettings', 'names'), (snap) => readSignNames(snap.data()))
const NO_NAMES: SignNames = {}
export const useSignNames = (): SignNames => useLive(signNames()) ?? NO_NAMES

// True when the database refuses to show card data. Anyone may read it, so this
// means the cards' Firestore rules aren't deployed in this Firebase project.
export function useCardsRefused(): boolean {
  const [refused, setRefused] = useState(false)
  useEffect(() => onSnapshot(
    doc(db, 'cardSettings', 'main'),
    () => setRefused(false),
    () => setRefused(true),
  ), [])
  return refused
}

// ─── Players ─────────────────────────────────────────────────────────────────

export interface CardPlayer {
  uid: string
  username: string
  balance: number
  refillAt: number
  score: number
  levels: Record<string, number> // copies per level
  packsOpened: number
  boosts?: unknown // see `useBoosts`
  gotFrom?: string[] // events whose gifts they have
  recent?: { key: string; id: string; signed?: Signed }[] // drawn last, the newest first; missing until the next pack
}

// `player` is null for someone who hasn't opened a pack or received a card yet.
const playerOf = liveDoc((uid: string) => doc(db, 'cardPlayers', uid),
  (snap, uid) => (snap.exists() ? ({ uid, ...snap.data() } as CardPlayer) : null))
export function usePlayer(uid: string | undefined) {
  const player = useLive(uid ? playerOf(uid) : null)
  return { player: player ?? null, loaded: !uid || player !== undefined }
}

// Points of somebody's collection. Someone who has no cards yet isn't among the players.
export const scoreOf = (players: CardPlayer[], uid: string) => players.find((p) => p.uid === uid)?.score ?? 0

const allPlayers = liveList(() => collection(db, 'cardPlayers'), (snap) => snap.docs
  .map((d) => ({ uid: d.id, ...d.data() }) as CardPlayer)
  .sort((a, b) => b.score - a.score || a.username.localeCompare(b.username)))
const NO_PLAYERS: CardPlayer[] = []
export function usePlayers() {
  const players = useLive(allPlayers())
  return { players: players ?? NO_PLAYERS, loaded: !!players }
}

// Owned copies of one card, the one that was received first in front.
export interface Stack extends CardId {
  key: string
  copies: Copy[]
  favorite: boolean
  count: number
  firstAt: number
  lastAt: number
}

const readStack = (d: DocumentSnapshot): Stack[] => {
  const card = parseCardKey(d.id) // skips cards of a type that no longer exists
  if (!card || !d.exists()) return []
  const { copies, favorite } = d.data() as Pick<Stack, 'copies' | 'favorite'>
  const sorted = [...copies].sort((a, b) => a.at - b.at || a.drawnAt - b.drawnAt)
  return [{
    ...card, key: d.id, copies: sorted, favorite,
    count: sorted.length, firstAt: sorted[0].at, lastAt: sorted[sorted.length - 1].at,
  }]
}
const readStacks = (snap: QuerySnapshot): Stack[] => snap.docs.flatMap(readStack)
const stacksOf = liveList((uid: string) => collection(db, 'cardPlayers', uid, 'stacks'), readStacks)
const favoritesOf = liveList((uid: string) => query(collection(db, 'cardPlayers', uid, 'stacks'), where('favorite', '==', true)), readStacks)

// `favorites` leaves out all the others, which is much less to load.
export function useStacks(uid: string | undefined, favorites = false) {
  const stacks = useLive(uid ? (favorites ? favoritesOf : stacksOf)(uid) : null)
  return { stacks: stacks ?? NO_STACKS, loaded: !uid || !!stacks }
}
const NO_STACKS: Stack[] = []

const FEW = 100 // more cards than this are not worth asking for one by one
const oneOf = liveDoc((uid: string, key: string) => doc(db, 'cardPlayers', uid, 'stacks', key), readStack)

// Only some of a player's cards, by card key, without loading all the others.
export function useSomeStacks(uid: string | undefined, keys: string[]) {
  const wanted = [...new Set(keys)].sort().join(' ')
  const many = wanted.split(' ').length > FEW
  const all = useStacks(many ? uid : undefined)
  const [some, setSome] = useState<{ of: string; stacks: Stack[] }>()
  const of = `${uid} ${wanted}`
  useEffect(() => {
    if (!uid || !wanted || many) return
    const list = wanted.split(' ').map((key) => oneOf(uid, key))
    const look = () => {
      const now = list.map((one) => one.get())
      if (now.every((s) => s !== undefined)) setSome({ of: `${uid} ${wanted}`, stacks: now.flat() })
    }
    const stops = list.map((one) => one.subscribe(look))
    look() // those that were there already
    return () => stops.forEach((stop) => stop())
  }, [uid, wanted, many])
  if (many || !uid || !wanted) return all
  return some?.of === of ? { stacks: some.stacks, loaded: true } : { stacks: NO_STACKS, loaded: false }
}

// The copy that stands for all of them: a signed one, otherwise the oldest.
export const shownCopy = (s: { copies: Copy[] }): Copy => s.copies.find((c) => c.signed) ?? s.copies[0]
export const hasSigned = (s: { copies: Copy[] }) => s.copies.some((c) => c.signed)
// The card as that copy, for its value.
export const asShown = (s: Stack) => ({ ...s, signed: shownCopy(s).signed })
// How many copies of a card there are without an autograph, for `tradePoints`.
export const plainOf = (copies: Copy[] = []) => copies.filter((c) => !c.signed).length
// The copies in the order they are parted with: the newest first, so that the oldest stays,
// and signed ones after all the others.
export const partingOrder = (copies: Copy[]): Copy[] =>
  [...copies].reverse().sort((a, b) => Number(!!a.signed) - Number(!!b.signed))
// What can be sold without losing the card itself. Signed copies never count as extra ones.
export const extraCopies = (copies: Copy[]): Copy[] => partingOrder(copies).slice(0, -1).filter((c) => !c.signed)

// The copies a player has of a few cards, by card key. Null while loading.
export function useOwned(uid: string, keys: string[]): Map<string, Copy[]> | null {
  const wanted = [...new Set(keys)].sort().join(' ')
  const [state, setState] = useState<{ of: string; owned: Map<string, Copy[]> }>()
  const of = `${uid} ${wanted}`
  useEffect(() => {
    const list = wanted.split(' ').filter(Boolean)
    const owned = new Map<string, Copy[]>()
    const stops = list.map((key) => onSnapshot(doc(db, 'cardPlayers', uid, 'stacks', key), (snap) => {
      owned.set(key, (snap.data()?.copies ?? []) as Copy[])
      if (owned.size === list.length) setState({ of: `${uid} ${wanted}`, owned: new Map(owned) })
    }))
    return () => stops.forEach((stop) => stop())
  }, [uid, wanted])
  return state?.of === of ? state.owned : null
}

// ─── Who has which card ──────────────────────────────────────────────────────

export interface CardOwner {
  uid: string
  username: string
  count: number
  signed: Signed[] // the autographs on those copies
}
export interface OwnedCard {
  key: string
  owners: CardOwner[]
}

// The hardest cards to draw that somebody has, the hardest first, enough of them for every
// choice of rarities and types, and all the signed ones that anybody has. The server works them out
// again now and then (rarest.ts). Null while loading, 'failed' when it didn't answer.
export function useRarest(): { cards: OwnedCard[]; signed: OwnedCard[] | 'failed' } | 'failed' | null {
  const [state, setState] = useState<ReturnType<typeof useRarest>>(null)
  useEffect(() => {
    let gone = false
    rarestCards()
      .then(({ players, cards, signed }) => {
        const marks = new Map(signed)
        const marksOf = (key: string, player: number) => (marks.get(key) ?? []).flatMap(([i, id, n]): Signed[] => (i === player ? [{ id, n }] : []))
        const owner = (i: number, count: number, signed: Signed[]): CardOwner => ({ uid: players[i][0], username: players[i][1], count, signed })
        return {
          cards: cards.map(([key, owners]) => ({ key, owners: owners.map(([i, count]) => owner(i, count, marksOf(key, i))) })),
          // An older server doesn't send them.
          signed: signed ? signed.map(([key, copies]) => ({
            key, owners: [...new Set(copies.map(([i]) => i))].map((i) => { const has = marksOf(key, i); return owner(i, has.length, has) }),
          })) : 'failed' as const,
        }
      })
      .then((found) => { if (!gone) setState(found) }, () => { if (!gone) setState('failed') })
    return () => { gone = true }
  }, [])
  return state
}

// Every version of one level that anybody has. Asks only for the cards of that level, and
// only the players who have some. Null while loading.
export function useOwnersOf(levelId: number | undefined, players: CardPlayer[]): OwnedCard[] | 'failed' | null {
  const uids = levelId === undefined ? '' : players.filter((p) => p.levels[levelId] > 0).map((p) => p.uid).sort().join(' ')
  const of = `${levelId} ${uids}`
  const [state, setState] = useState<{ of: string; cards: [uid: string, key: string, copies: Copy[]][] | 'failed' }>()
  useEffect(() => {
    if (levelId === undefined) return
    let gone = false
    const list = uids.split(' ').filter(Boolean)
    Promise.all(list.map(async (uid) => {
      const snap = await getDocs(query(collection(db, 'cardPlayers', uid, 'stacks'), where('levelId', '==', levelId)))
      return snap.docs.map((d): [string, string, Copy[]] => [uid, d.id, d.data().copies as Copy[]])
    })).then(
      (found) => { if (!gone) setState({ of: `${levelId} ${uids}`, cards: found.flat() }) },
      () => { if (!gone) setState({ of: `${levelId} ${uids}`, cards: 'failed' }) },
    )
    return () => { gone = true }
  }, [levelId, uids])

  if (state?.of !== of) return null
  if (state.cards === 'failed') return 'failed'
  const byKey = new Map<string, CardOwner[]>()
  for (const [uid, key, copies] of state.cards) {
    const username = players.find((p) => p.uid === uid)?.username ?? ''
    byKey.set(key, [...(byKey.get(key) ?? []), { uid, username, count: copies.length, signed: copies.flatMap((c) => c.signed ?? []) }])
  }
  return [...byKey].map(([key, owners]) => ({ key, owners }))
}

// Searching by the id printed on a card. Shorter pieces would match by accident.
export const hasCopy = (stack: Stack, q: string) =>
  q.length >= 4 && stack.copies.some((c) => c.id.toLowerCase().includes(q))

// Vintage: the level's rarity was changed after this card was drawn.
export function isVintage(card: CardId, level: CardLevel | undefined): boolean {
  return !!level?.rarity && level.rarity !== card.rarity
}

export async function setFavorite(uid: string, key: string, favorite: boolean): Promise<void> {
  await updateDoc(doc(db, 'cardPlayers', uid, 'stacks', key), { favorite })
}

// ─── Trades ──────────────────────────────────────────────────────────────────

export interface Trade {
  id: string
  fromUid: string
  fromName: string
  toUid: string
  toName: string
  give: CopyRef[]
  want: CopyRef[]
  status: 'pending' | 'changes' | 'accepted' | 'declined' | 'cancelled'
  note?: string | null // what the receiver wants to be different
  createdAt: number
  changedAt?: number // when changes were asked for, or it was offered again
  resolvedAt: number | null
  points?: { from: PointChange; to: PointChange } // what it did to the points, once accepted
}

function useTradeQuery(uid: string | undefined, status: Trade['status'] | null, max: number) {
  const [state, setState] = useState<{ uid: string; trades: Trade[] }>()
  useEffect(() => {
    if (!uid) return
    // Trade ids sort newest first, which is the order Firestore returns them in.
    const mine = where('participants', 'array-contains', uid)
    const q = status
      ? query(collection(db, 'cardTrades'), mine, where('status', '==', status), limit(max))
      : query(collection(db, 'cardTrades'), mine, limit(max))
    return onSnapshot(q, (snap) => {
      setState({ uid, trades: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Trade) })
    })
  }, [uid, status, max])
  const current = state?.uid === uid ? state : undefined
  return { trades: current?.trades ?? [], loaded: !uid || !!current }
}

export const usePendingTrades = (uid: string | undefined) => useTradeQuery(uid, 'pending', 200)
export const useTradesToChange = (uid: string | undefined) => useTradeQuery(uid, 'changes', 200)
export const useRecentTrades = (uid: string | undefined) => useTradeQuery(uid, null, 40)
// The version of an offer, which changes when it is offered again with other cards.
export const versionOf = (t: Trade) => t.changedAt ?? t.createdAt
// A short name of a trade, easy to say to the other player.
export const tradeNumber = (t: Trade) => `#${t.id.slice(-6).toUpperCase()}`

// ─── Actions, all decided by the server ──────────────────────────────────────

export function action<In, Out>(name: string, seconds = 70) { // how long an answer may take
  const call = httpsCallable<In, Out>(cardFunctions, name, { timeout: seconds * 1000 })
  return async (data: In) => (await call(data)).data
}

export interface DrawnCard extends CardId, CopyRef { // `signed` when it has an autograph
  isNew: boolean
  isNewLevel: boolean
}
// A pulled card that its owner had already. The first one of several equal ones isn't.
export const isExtra = (c: DrawnCard) => !c.isNew && !c.signed

export const setCardName = action<{ username: string; name: string } | { uid: string; name: string; remove: true }, { ok: true }>('setCardName')

export const openPack = action<{ count: number; pack: string; price: number }, {
  cards: DrawnCard[]
  balance: number
  points?: { before: number; after: number } // of the whole collection
}>('openCardPack')

// After a quiet while the server needs a few seconds to start. An empty request, which
// is refused before anything is read or changed, starts it while the visitor is still
// looking at the pack.
let woken = 0
export function wakeServer(): void {
  if (import.meta.env.VITE_USE_EMULATORS === 'true' || Date.now() - woken < 5 * 60_000) return
  woken = Date.now()
  const { region, app } = cardFunctions
  navigator.sendBeacon?.(`https://${region}-${app.options.projectId}.cloudfunctions.net/openCardPack`)
}

const rarestCards = action<void, {
  players: [uid: string, username: string][]
  cards: [key: string, owners: [player: number, count: number][]][]
  signed?: [key: string, copies: [player: number, autograph: string, n: number][]][]
}>('rarestCards')
const sellCards = action<{ cards: CopyRef[] }, { gained: number; balance: number }>('sellCards')
const deleteCards = action<{ uid: string; cards: CopyRef[] }, { deleted: number }>('deleteCards')
export const createTrade =
  action<{ toUid: string; give: CopyRef[]; want: CopyRef[]; id?: string }, { id: string }>('createCardTrade')
export const answerTrade =
  action<{ id: string; answer: 'accept' | 'decline' | 'cancel' | 'change'; note?: string; seen?: number }, { ok: boolean }>('answerCardTrade')

// The server takes SELL_MAX copies at a time.
async function inParts(cards: CopyRef[], run: (part: CopyRef[]) => Promise<unknown>) {
  for (let i = 0; i < cards.length; i += SELL_MAX) await run(cards.slice(i, i + SELL_MAX))
}
// Every sale goes through here. Returns what the server really paid.
export async function sellCopies(cards: CopyRef[]): Promise<number> {
  let gained = 0
  await inParts(cards, async (part) => { gained += (await sellCards({ cards: part })).gained })
  play('sell')
  return gained
}
// Only for administrators: out of anyone's collection, for nothing.
export const deleteCopies = (uid: string, cards: CopyRef[]) => inParts(cards, (part) => deleteCards({ uid, cards: part }))

export type CardPatch = { levelId: number } & Partial<
  Pick<CardDef, 'rarity' | 'image' | 'imageFull' | 'animation' | 'songName' | 'releaseDate' | 'description' | 'custom'>
>
// `added`: these are new levels, which go into that category.
export const saveCards = action<{ cards: CardPatch[]; added?: { category: string | null } }, { saved: number }>('saveCards')
export const saveSettings = action<{ settings: CardSettings }, { settings: CardSettings }>('saveCardSettings')
export const fillInfo = action<{ levelIds: number[] }, { filled: number; failed: number[] }>('fillCardInfo')

export const MEDIA_MAX = 15 * 1024 * 1024 // keep in sync with storage.rules

// A picture or, when `video` allows it, an MP4 or WebM video.
export async function uploadCardMedia(file: File, uid: string, video = false): Promise<string> {
  if (file.size >= MEDIA_MAX) throw new Error('too-large')
  if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type) && !(video && /^video\/(mp4|webm)$/.test(file.type))) throw new Error(video ? 'type-video' : 'type')
  return upload(file, file.type, uid)
}
// A font for the texts of a special card; what it is, special/fonts.ts finds out.
export const FONT_MAX = 2 * 1024 * 1024 // as in storage.rules
export const uploadCardFont = (file: Blob, type: string, uid: string) => upload(file, type, uid)
// A sound of a special card or an autograph; special/sound.ts finds out what it is.
export const SOUND_MAX = 2 * 1024 * 1024 // as in storage.rules
export const uploadCardSound = (file: Blob, type: string, uid: string) => upload(file, type, uid)

const upload = async (file: Blob, contentType: string, uid: string) => (await uploadDaily('card-media', uid, file, contentType)).url

// ─── Formatting ──────────────────────────────────────────────────────────────

export const songOf = (l: CardLevel) => l.songName || (l.isNong ? 'NONG' : null)
export const typeNames = (types: string[]) =>
  CARD_TYPES.filter((t) => types.includes(t.id)).map((t) => t.name).join(' · ')
export const day = (ms: number) => new Date(ms).toLocaleDateString('lt-LT', { timeZone: 'Europe/Vilnius' })
