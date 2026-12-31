import { onCall } from 'firebase-functions/v2/https'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { db } from '../firebase'
import { CARDS_REGION, exactChance, hasSpecialCard, isRarity, parseCardKey, readSettings, type Copy, type PoolCard, type Signed } from './rules'
import { settingsRef } from './store'

// Different cards of every rarity with every combination of types. The site filters them by
// both and shows as many: whatever is chosen, its rarest cards are then among them.
const SHOWN = 60
const KEPT = 60_000 // how long a list is used before it is made anew, ms

// Kept short, because there are many of them: an owner is a place in the list of players.
interface Rarest {
  players: [uid: string, username: string][]
  cards: [key: string, owners: [player: number, count: number][]][]
  // Every copy with an autograph, also of cards that aren't among the above.
  signed: [key: string, copies: [player: number, autograph: string, n: number][]][]
}

// { at, list }, where `list` is the above as JSON.
const saved = db.collection('cardStats').doc('rarestByTypes')

interface Owned { key: string; count: number; drawnAt: number; signed: Signed[] }

// The cards of every player as they were last read, kept while this server runs. Whatever
// changes a player's cards also writes the player's own document (Collection.save), so only
// the cards of players whose document changed since are read again. The document is read
// before the cards: a change in between is then noticed the next time.
const lastRead = new Map<string, { changed: string; cards: Owned[] }>()

async function ownedCards(players: QueryDocumentSnapshot[]): Promise<Owned[][]> {
  return Promise.all(players.map(async (player) => {
    const changed = `${player.updateTime.seconds}.${player.updateTime.nanoseconds}`
    const before = lastRead.get(player.id)
    if (before?.changed === changed) return before.cards
    const stacks = await player.ref.collection('stacks').select('copies').get()
    const cards = stacks.docs.flatMap((d): Owned[] => {
      const copies = (d.data().copies ?? []) as Copy[]
      return copies.length ? [{ key: d.id, count: copies.length, drawnAt: Math.min(...copies.map((c) => c.drawnAt)), signed: copies.flatMap((c) => c.signed ?? []) }] : []
    })
    lastRead.set(player.id, { changed, cards })
    return cards
  }))
}

async function findRarest(): Promise<Rarest> {
  const [settingsDoc, defs, levels, players] = await Promise.all([
    settingsRef.get(),
    db.collection('cards').get(),
    db.collection('levels').select().get(),
    db.collection('cardPlayers').select('username').get(),
  ])
  const settings = readSettings(settingsDoc.data())
  const listed = new Set(levels.docs.map((d) => d.id))
  const pool: PoolCard[] = defs.docs
    .filter((d) => listed.has(d.id) && isRarity(d.data().rarity))
    .map((d) => ({ levelId: Number(d.id), rarity: d.data().rarity, hasAnimation: hasSpecialCard(d.data()) }))
  const names: Rarest['players'] = players.docs.map((d) => [d.id, String(d.data().username ?? '')])
  const owned = await ownedCards(players.docs)

  const found = new Map<string, { chance: number; kind: string; owners: { player: number; count: number; drawnAt: number }[] }>()
  const signed = new Map<string, Rarest['signed'][number][1]>()
  owned.forEach((cards, player) => {
    for (const { key, count, drawnAt, signed: marks } of cards) {
      const card = parseCardKey(key)
      if (!card) continue
      if (marks.length) signed.set(key, [...(signed.get(key) ?? []), ...marks.map((s): [number, string, number] => [player, s.id, s.n])])
      let entry = found.get(key)
      if (!entry) found.set(key, entry = { chance: exactChance(pool, settings, card), kind: `${card.rarity} ${card.types}`, owners: [] })
      entry.owners.push({ player, count, drawnAt })
    }
  })
  const taken = new Map<string, number>()
  const cards = [...found]
    .filter(([, { chance }]) => chance > 0) // packs no longer hold the others
    .sort((a, b) => a[1].chance - b[1].chance || a[0].localeCompare(b[0]))
    .filter(([, { kind }]) => {
      const n = (taken.get(kind) ?? 0) + 1
      taken.set(kind, n)
      return n <= SHOWN
    })
    .map(([key, { owners }]): Rarest['cards'][number] => (
      [key, owners.sort((a, b) => a.drawnAt - b.drawnAt).map((o) => [o.player, o.count])] // who drew it first
    ))
  return { players: names, cards, signed: [...signed] }
}

/**
 * The cards that are the hardest to draw among those that somebody has, with their
 * owners, for every rarity and combination of types, and all that have an autograph. Anyone may ask, also without signing in.
 *
 * Client: httpsCallable(cardFunctions, 'rarestCards')()
 */
export const rarestCards = onCall({ region: CARDS_REGION }, async (): Promise<Rarest> => {
  const now = Date.now()
  const old = (await saved.get()).data()
  if (old && now - old.at < KEPT) return JSON.parse(old.list)
  const fresh = await findRarest()
  await saved.set({ at: now, list: JSON.stringify(fresh) })
  return fresh
})
