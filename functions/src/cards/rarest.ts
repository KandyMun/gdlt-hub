import { onCall } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { CARDS_REGION, exactChance, isRarity, parseCardKey, readSettings, type Copy, type PoolCard } from './rules'
import { settingsRef } from './store'

// Different cards of every rarity with every combination of types. The site filters them by
// both and shows as many: whatever is chosen, its rarest cards are then among them.
const SHOWN = 60
const KEPT = 10 * 60_000 // how long a list is used before it is made anew, ms

// Kept short, because there are many of them: an owner is a place in the list of players.
interface Rarest {
  players: [uid: string, username: string][]
  cards: [key: string, owners: [player: number, count: number][]][]
}

// { at, list }, where `list` is the above as JSON.
const saved = db.collection('cardStats').doc('rarestByTypes')

// Goes through every card of every player, which is why the result is kept for a while.
async function findRarest(): Promise<Rarest> {
  const [settingsDoc, defs, levels, players, stacks] = await Promise.all([
    settingsRef.get(),
    db.collection('cards').get(),
    db.collection('levels').select().get(),
    db.collection('cardPlayers').select('username').get(),
    db.collectionGroup('stacks').select('copies').get(),
  ])
  const settings = readSettings(settingsDoc.data())
  const listed = new Set(levels.docs.map((d) => d.id))
  const pool: PoolCard[] = defs.docs
    .filter((d) => listed.has(d.id) && isRarity(d.data().rarity))
    .map((d) => ({ levelId: Number(d.id), rarity: d.data().rarity, hasAnimation: !!d.data().animation }))
  const names: Rarest['players'] = players.docs.map((d) => [d.id, String(d.data().username ?? '')])
  const placeOf = new Map(names.map(([uid], i) => [uid, i]))

  const found = new Map<string, { chance: number; kind: string; owners: { player: number; count: number; drawnAt: number }[] }>()
  for (const d of stacks.docs) {
    const player = placeOf.get(d.ref.parent.parent?.id ?? '')
    const card = parseCardKey(d.id)
    const copies = (d.data().copies ?? []) as Copy[]
    if (!card || player === undefined || copies.length === 0) continue
    let entry = found.get(d.id)
    if (!entry) found.set(d.id, entry = { chance: exactChance(pool, settings, card), kind: `${card.rarity} ${card.types}`, owners: [] })
    entry.owners.push({ player, count: copies.length, drawnAt: Math.min(...copies.map((c) => c.drawnAt)) })
  }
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
  return { players: names, cards }
}

/**
 * The cards that are the hardest to draw among those that somebody has, with their
 * owners, for every rarity and combination of types. Anyone may ask, also without signing in.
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
