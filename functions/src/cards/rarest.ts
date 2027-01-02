import { onCall } from 'firebase-functions/v2/https'
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { db } from '../firebase'
import { jointOf } from '../joint'
import { CARDS_REGION, parseCardKey, readSettings, type Copy, type Signed } from './rules'
import { bestChance, categoriesOf, readPacks } from './packRules'
import { poolsOf } from './packs'
import { packsRef, settingsRef } from './store'

// Different cards of every category and rarity with every combination of types. The site filters them by
// all of these and shows as many: whatever is chosen, its rarest cards are then among them.
const SHOWN = 60
// Every card of every player is thousands of documents, and the database counts each one it reads. So
// the list isn't always the newest (ms):
const KEPT = 10 * 60_000 // how long it is used before looking whether anybody's cards changed
const QUIET = 10 * 60_000 // a player's cards are read again once they haven't changed for this long...
const LATEST = 60 * 60_000 // ...or this long after the last time; levels and settings are looked at as rarely

// Kept short, because there are many of them: an owner is a place in the list of players.
interface Rarest {
  players: [uid: string, username: string][]
  cards: [key: string, owners: [player: number, count: number][]][]
  // Every copy with an autograph, also of cards that aren't among the above.
  signed: [key: string, copies: [player: number, autograph: string, n: number][]][]
}

// { at, made, list }: when it was last looked at and last made, and the above as JSON.
const saved = db.collection('cardStats').doc('rarestByTypes')

type Owned = [key: string, count: number, drawnAt: number, signed: Signed[]]

// The cards of each player as they were last read. Whatever changes a player's cards also writes the
// player's own document (Collection.save), so that one tells whether they are still the same.
// Kept in the database too, because this server is often stopped and started again.
interface LastRead { changed: string; at: number; cards: Owned[] }
const lastRead = new Map<string, LastRead>()
const keptOf = (uid: string) => db.collection('cardStats').doc(`owned_${uid}`)
const changedOf = ({ updateTime: t }: QueryDocumentSnapshot) => `${t.seconds}.${t.nanoseconds}`

async function recall(players: QueryDocumentSnapshot[]): Promise<void> {
  const unsure = players.filter((p) => lastRead.get(p.id)?.changed !== changedOf(p))
  if (!unsure.length) return
  for (const d of await db.getAll(...unsure.map((p) => keptOf(p.id)))) {
    const uid = d.id.slice('owned_'.length)
    const { changed, at, cards } = d.data() ?? {}
    if (cards && at > (lastRead.get(uid)?.at ?? 0)) lastRead.set(uid, { changed, at, cards: JSON.parse(cards) })
  }
}

function hasToBeRead(player: QueryDocumentSnapshot, now: number): boolean {
  const before = lastRead.get(player.id)
  return !before || (before.changed !== changedOf(player) &&
    (now - player.updateTime.toMillis() > QUIET || now - before.at > LATEST))
}

// `player` was read before the cards: a change in between is then noticed the next time.
async function readCards(player: QueryDocumentSnapshot, now: number): Promise<void> {
  const stacks = await player.ref.collection('stacks').select('copies').get()
  const cards = stacks.docs.flatMap((d): Owned[] => {
    const copies = (d.data().copies ?? []) as Copy[]
    return copies.length ? [[d.id, copies.length, Math.min(...copies.map((c) => c.drawnAt)), copies.flatMap((c) => c.signed ?? [])]] : []
  })
  const read: LastRead = { changed: changedOf(player), at: now, cards }
  lastRead.set(player.id, read)
  await keptOf(player.id).set({ ...read, cards: JSON.stringify(cards) })
}

async function findRarest(players: QueryDocumentSnapshot[]): Promise<Rarest> {
  const [[settingsDoc, packsDoc], defs, levels] = await Promise.all([
    db.getAll(settingsRef, packsRef),
    jointOf('cards'),
    jointOf('levels'),
  ])
  const settings = readSettings(settingsDoc.data())
  const all = readPacks(packsDoc.data(), settings.packPrice)
  const held = poolsOf(all, defs, levels)
  const pools = all.packs.filter((p) => p.shown).map((p) => held.get(p.id)!)
  const categories = categoriesOf(all, (id) => levels.has(String(id)))
  const names: Rarest['players'] = players.map((d) => [d.id, String(d.data().username ?? '')])

  const found = new Map<string, { chance: number; kinds: string[]; owners: { player: number; count: number; drawnAt: number }[] }>()
  const signed = new Map<string, Rarest['signed'][number][1]>()
  players.forEach(({ id }, player) => {
    for (const [key, count, drawnAt, marks] of lastRead.get(id)?.cards ?? []) {
      const card = parseCardKey(key)
      if (!card) continue
      if (marks.length) signed.set(key, [...(signed.get(key) ?? []), ...marks.map((s): [number, string, number] => [player, s.id, s.n])])
      let entry = found.get(key)
      if (!entry) found.set(key, entry = { chance: bestChance(pools, settings, card), kinds: ['', ...categories(card.levelId)].map((c) => `${c} ${card.rarity} ${card.types}`), owners: [] })
      entry.owners.push({ player, count, drawnAt })
    }
  })
  const taken = new Map<string, number>()
  const cards = [...found]
    .filter(([, { chance }]) => chance > 0) // packs no longer hold the others
    .sort((a, b) => a[1].chance - b[1].chance || a[0].localeCompare(b[0]))
    .filter(([, { kinds }]) => {
      const wanted = kinds.filter((kind) => (taken.get(kind) ?? 0) < SHOWN)
      for (const kind of wanted) taken.set(kind, (taken.get(kind) ?? 0) + 1)
      return wanted.length > 0
    })
    .map(([key, { owners }]): Rarest['cards'][number] => (
      [key, owners.sort((a, b) => a.drawnAt - b.drawnAt).map((o) => [o.player, o.count])] // who drew it first
    ))
  return { players: names, cards, signed: [...signed] }
}

/**
 * The cards that are the hardest to draw among those that somebody has, with their
 * owners, for every category, rarity and combination of types, and all that have an autograph. Anyone may ask, also without signing in.
 *
 * Client: httpsCallable(cardFunctions, 'rarestCards')()
 */
export const rarestCards = onCall({ region: CARDS_REGION }, async (): Promise<Rarest> => {
  const now = Date.now()
  const old = (await saved.get()).data()
  if (old && now - old.at < KEPT) return JSON.parse(old.list)
  const players = (await db.collection('cardPlayers').select('username').get()).docs
  await recall(players)
  const due = players.filter((p) => hasToBeRead(p, now))
  if (old && !due.length && now - (old.made ?? 0) < LATEST) {
    await saved.update({ at: now })
    return JSON.parse(old.list)
  }
  await Promise.all(due.map((p) => readCards(p, now)))
  const fresh = await findRarest(players)
  await saved.set({ at: now, made: now, list: JSON.stringify(fresh) })
  return fresh
})
