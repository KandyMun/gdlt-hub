import { useEffect, useMemo, useState } from 'react'
import { collection, doc, getDocs, limit, onSnapshot, query, updateDoc, where } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { cardFunctions, db, storage } from '../../shared/firebase'
import { levelThumbnailUrl } from '../../shared/aredl'
import { useLtclLevels, type LtclLevel } from '../ltcl/ltclLevels'
import {
  SELL_MAX, CARD_TYPES, DEFAULT_SETTINGS, isRarity, parseCardKey, readSettings,
  type CardId, type CardSettings, type Copy, type CopyRef, type PointChange, type PoolCard,
} from './rules'

// Everything the cards section reads from and sends to Firebase. Reads are live;
// every change goes through a Cloud Function (functions/src/cards), except for
// marking a favorite.

// ─── Levels as cards ─────────────────────────────────────────────────────────

// What staff saved for a level (`cards/{levelId}`).
interface CardDef {
  levelId: number
  rarity?: string | null
  image?: string | null
  animation?: string | null
  songName?: string | null
  releaseDate?: string | null
  description?: string | null
  // The level as it was when last drawn, for levels deleted from the LTCL.
  lastSeen?: Pick<LtclLevel, 'name' | 'publisher' | 'thumbnail' | 'youtubeId'>
}

// A level with everything a card can show about it.
export interface CardLevel {
  levelId: number
  name: string
  publisher: string
  creators: string[]
  placement: number | null
  onList: boolean // still on the LTCL
  rarity: string | null // null: not in packs
  images: string[] // pictures to try, best first
  customImage: string | null
  animation: string | null
  songName: string | null
  isNong: boolean // plays a song that isn't on Newgrounds
  releaseDate: string | null
  description: string | null
}

function toCardLevel(levelId: number, level: LtclLevel | undefined, def: CardDef | undefined): CardLevel {
  const base = level ?? def?.lastSeen
  const youtube = base?.youtubeId
  return {
    levelId,
    name: base?.name || String(levelId),
    publisher: base?.publisher ?? '',
    creators: level?.creators ?? [],
    placement: level?.placement ?? null,
    onList: !!level,
    rarity: isRarity(def?.rarity) ? def.rarity : null,
    images: [
      def?.image,
      base?.thumbnail,
      levelThumbnailUrl(levelId),
      youtube && `https://i.ytimg.com/vi/${youtube}/maxresdefault.jpg`,
      youtube && `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg`,
    ].filter((x): x is string => !!x),
    customImage: def?.image ?? null,
    animation: def?.animation ?? null,
    songName: def?.songName ?? null,
    isNong: !!level?.isNong,
    releaseDate: def?.releaseDate ?? null,
    description: def?.description ?? null,
  }
}

// Every LTCL level, plus deleted ones that still exist as cards. Ordered by
// placement, deleted ones last.
export function useCardLevels() {
  const { levels, loaded } = useLtclLevels()
  const [defs, setDefs] = useState<Map<number, CardDef> | null>(null)

  useEffect(() => onSnapshot(collection(db, 'cards'), (snap) => {
    setDefs(new Map(snap.docs.map((d) => [Number(d.id), d.data() as CardDef])))
  }), [])

  return useMemo(() => {
    const byId = new Map<number, CardLevel>()
    if (loaded && defs) {
      for (const l of levels) byId.set(l.levelId, toCardLevel(l.levelId, l, defs.get(l.levelId)))
      for (const [id, def] of defs) if (!byId.has(id)) byId.set(id, toCardLevel(id, undefined, def))
    }
    return { levels: byId, loaded: loaded && defs !== null }
  }, [levels, loaded, defs])
}

// The cards that can be drawn from packs now, in the form the rules work with.
export const poolOf = (levels: Map<number, CardLevel>): PoolCard[] =>
  [...levels.values()].flatMap((l) =>
    l.onList && l.rarity ? [{ levelId: l.levelId, rarity: l.rarity, hasAnimation: !!l.animation }] : [])

export function useCardSettings(): CardSettings {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  useEffect(() => onSnapshot(doc(db, 'cardSettings', 'main'), (snap) => setSettings(readSettings(snap.data()))), [])
  return settings
}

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
}

// `player` is null for someone who hasn't opened a pack or received a card yet.
export function usePlayer(uid: string | undefined) {
  const [state, setState] = useState<{ uid: string; player: CardPlayer | null }>()
  useEffect(() => {
    if (!uid) return
    return onSnapshot(doc(db, 'cardPlayers', uid), (snap) => {
      setState({ uid, player: snap.exists() ? ({ uid, ...snap.data() } as CardPlayer) : null })
    })
  }, [uid])
  const current = state?.uid === uid ? state : undefined
  return { player: current?.player ?? null, loaded: !uid || !!current }
}

export function usePlayers() {
  const [players, setPlayers] = useState<CardPlayer[] | null>(null)
  useEffect(() => onSnapshot(collection(db, 'cardPlayers'), (snap) => {
    setPlayers(snap.docs
      .map((d) => ({ uid: d.id, ...d.data() }) as CardPlayer)
      .sort((a, b) => b.score - a.score || a.username.localeCompare(b.username)))
  }), [])
  return { players: players ?? [], loaded: players !== null }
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

// `favorites` leaves out all the others, which is much less to load.
export function useStacks(uid: string | undefined, favorites = false) {
  const [state, setState] = useState<{ uid: string; stacks: Stack[] }>()
  useEffect(() => {
    if (!uid) return
    const all = collection(db, 'cardPlayers', uid, 'stacks')
    return onSnapshot(favorites ? query(all, where('favorite', '==', true)) : all, (snap) => {
      const stacks = snap.docs.flatMap((d) => {
        const card = parseCardKey(d.id) // skips cards of a type that no longer exists
        if (!card) return []
        const { copies, favorite } = d.data() as Pick<Stack, 'copies' | 'favorite'>
        const sorted = [...copies].sort((a, b) => a.at - b.at || a.drawnAt - b.drawnAt)
        return [{
          ...card, key: d.id, copies: sorted, favorite,
          count: sorted.length, firstAt: sorted[0].at, lastAt: sorted[sorted.length - 1].at,
        }]
      })
      setState({ uid, stacks })
    })
  }, [uid, favorites])
  const current = state?.uid === uid ? state : undefined
  return { stacks: current?.stacks ?? NO_STACKS, loaded: !uid || !!current }
}
const NO_STACKS: Stack[] = []

// The ids of the copies a player has of a few cards, by card key. Null while loading.
export function useOwned(uid: string, keys: string[]): Map<string, string[]> | null {
  const wanted = [...new Set(keys)].sort().join(' ')
  const [state, setState] = useState<{ of: string; owned: Map<string, string[]> }>()
  const of = `${uid} ${wanted}`
  useEffect(() => {
    const list = wanted.split(' ').filter(Boolean)
    const owned = new Map<string, string[]>()
    const stops = list.map((key) => onSnapshot(doc(db, 'cardPlayers', uid, 'stacks', key), (snap) => {
      owned.set(key, ((snap.data()?.copies ?? []) as Copy[]).map((c) => c.id))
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
}
export interface OwnedCard {
  key: string
  owners: CardOwner[]
}

// The hardest cards to draw that somebody has, the hardest first, enough of them for every
// choice of rarities and types. The server works them out every few minutes. Null while loading, 'failed'
// when it didn't answer.
export function useRarest(): OwnedCard[] | 'failed' | null {
  const [state, setState] = useState<OwnedCard[] | 'failed' | null>(null)
  useEffect(() => {
    let gone = false
    rarestCards()
      .then(({ players, cards }) => cards.map(([key, owners]) => ({
        key, owners: owners.map(([i, count]) => ({ uid: players[i][0], username: players[i][1], count })),
      })))
      .then((cards) => { if (!gone) setState(cards) }, () => { if (!gone) setState('failed') })
    return () => { gone = true }
  }, [])
  return state
}

// Every version of one level that anybody has. Asks only for the cards of that level, and
// only the players who have some. Null while loading.
export function useOwnersOf(levelId: number | undefined, players: CardPlayer[]): OwnedCard[] | 'failed' | null {
  const uids = levelId === undefined ? '' : players.filter((p) => p.levels[levelId] > 0).map((p) => p.uid).sort().join(' ')
  const of = `${levelId} ${uids}`
  const [state, setState] = useState<{ of: string; cards: [uid: string, key: string, count: number][] | 'failed' }>()
  useEffect(() => {
    if (levelId === undefined) return
    let gone = false
    const list = uids.split(' ').filter(Boolean)
    Promise.all(list.map(async (uid) => {
      const snap = await getDocs(query(collection(db, 'cardPlayers', uid, 'stacks'), where('levelId', '==', levelId)))
      return snap.docs.map((d): [string, string, number] => [uid, d.id, (d.data().copies as Copy[]).length])
    })).then(
      (found) => { if (!gone) setState({ of: `${levelId} ${uids}`, cards: found.flat() }) },
      () => { if (!gone) setState({ of: `${levelId} ${uids}`, cards: 'failed' }) },
    )
    return () => { gone = true }
  }, [levelId, uids])

  if (state?.of !== of) return null
  if (state.cards === 'failed') return 'failed'
  const byKey = new Map<string, CardOwner[]>()
  for (const [uid, key, count] of state.cards) {
    const username = players.find((p) => p.uid === uid)?.username ?? ''
    byKey.set(key, [...(byKey.get(key) ?? []), { uid, username, count }])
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
  status: 'pending' | 'accepted' | 'declined' | 'cancelled'
  createdAt: number
  resolvedAt: number | null
  points?: { from: PointChange; to: PointChange } // what it did to the points, once accepted
}

function useTradeQuery(uid: string | undefined, pendingOnly: boolean, max: number) {
  const [state, setState] = useState<{ uid: string; trades: Trade[] }>()
  useEffect(() => {
    if (!uid) return
    // Trade ids sort newest first, which is the order Firestore returns them in.
    const mine = where('participants', 'array-contains', uid)
    const q = pendingOnly
      ? query(collection(db, 'cardTrades'), mine, where('status', '==', 'pending'), limit(max))
      : query(collection(db, 'cardTrades'), mine, limit(max))
    return onSnapshot(q, (snap) => {
      setState({ uid, trades: snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Trade) })
    })
  }, [uid, pendingOnly, max])
  const current = state?.uid === uid ? state : undefined
  return { trades: current?.trades ?? [], loaded: !uid || !!current }
}

export const usePendingTrades = (uid: string | undefined) => useTradeQuery(uid, true, 200)
export const useRecentTrades = (uid: string | undefined) => useTradeQuery(uid, false, 40)

// ─── Actions, all decided by the server ──────────────────────────────────────

function action<In, Out>(name: string) {
  const call = httpsCallable<In, Out>(cardFunctions, name)
  return async (data: In) => (await call(data)).data
}

export interface DrawnCard extends CardId, CopyRef {
  isNew: boolean
  isNewLevel: boolean
}

export const openPack = action<{ count: number }, {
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
}>('rarestCards')
const sellCards = action<{ cards: CopyRef[] }, { gained: number; balance: number }>('sellCards')
const deleteCards = action<{ uid: string; cards: CopyRef[] }, { deleted: number }>('deleteCards')
export const createTrade =
  action<{ toUid: string; give: CopyRef[]; want: CopyRef[] }, { id: string }>('createCardTrade')
export const answerTrade =
  action<{ id: string; answer: 'accept' | 'decline' | 'cancel' }, { ok: boolean }>('answerCardTrade')

// The server takes SELL_MAX copies at a time.
async function inParts(cards: CopyRef[], run: (part: CopyRef[]) => Promise<unknown>) {
  for (let i = 0; i < cards.length; i += SELL_MAX) await run(cards.slice(i, i + SELL_MAX))
}
// Returns what the server really paid.
export async function sellCopies(cards: CopyRef[]): Promise<number> {
  let gained = 0
  await inParts(cards, async (part) => { gained += (await sellCards({ cards: part })).gained })
  return gained
}
// Only for administrators: out of anyone's collection, for nothing.
export const deleteCopies = (uid: string, cards: CopyRef[]) => inParts(cards, (part) => deleteCards({ uid, cards: part }))

export type CardPatch = { levelId: number } & Partial<
  Pick<CardDef, 'rarity' | 'image' | 'animation' | 'songName' | 'releaseDate' | 'description'>
>
export const saveCards = action<{ cards: CardPatch[] }, { saved: number }>('saveCards')
export const saveSettings = action<{ settings: CardSettings }, { settings: CardSettings }>('saveCardSettings')
export const fillInfo = action<{ levelIds: number[] }, { filled: number; failed: number[] }>('fillCardInfo')

export const MEDIA_MAX = 15 * 1024 * 1024 // keep in sync with storage.rules

export async function uploadCardMedia(file: File, uid: string): Promise<string> {
  if (file.size >= MEDIA_MAX) throw new Error('too-large')
  if (!file.type.startsWith('image/')) throw new Error('type')
  const target = ref(storage, `card-media/${uid}/${Date.now()}_${file.name}`)
  await uploadBytes(target, file)
  return getDownloadURL(target)
}

// ─── Formatting ──────────────────────────────────────────────────────────────

export const songOf = (l: CardLevel) => l.songName || (l.isNong ? 'NONG' : null)
export const typeNames = (types: string[]) =>
  CARD_TYPES.filter((t) => types.includes(t.id)).map((t) => t.name).join(' · ')
export const day = (ms: number) => new Date(ms).toLocaleDateString('lt-LT', { timeZone: 'Europe/Vilnius' })
