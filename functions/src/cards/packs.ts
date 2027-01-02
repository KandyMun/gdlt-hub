import { randomInt } from 'crypto'
import type { Transaction } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { jointOf } from '../joint'
import { CARDS_REGION, OPEN_MAX, cardKey, drawCard, hasSpecialCard, isRarity, readSettings, type CardId, type PoolCard } from './rules'
import { loadAutographs, mayBeSigned } from './autographs'
import { signedTypes } from './design'
import { Collection, cardRef, getCaller, loadSettings, newCopyId, refuse, settingsRef } from './store'

const RANGE = 2 ** 47
const rand = () => randomInt(RANGE) / RANGE

interface LevelDoc {
  name?: string
  publisher?: string
  thumbnail?: string | null
  youtubeId?: string | null
}

interface Drawn {
  cards: CardId[]
  keys: string[] // of the stacks to load: every card as it was drawn, and as it is if it gets an autograph
  signable: number[] // levels some of whose drawn cards may be signed
  remember: () => Promise<void> // to be called once the cards are given out
}

// Decides which cards come out of `count` packs. Nothing is given to anyone yet.
export async function drawPacks(count: number): Promise<Drawn> {
  // Everything that can be read at the same time is, because each trip to the
  // database is time the player waits.
  const [defs, settingsDoc] = await Promise.all([jointOf('cards'), settingsRef.get()])
  const settings = readSettings(settingsDoc.data())
  let pool: PoolCard[] = [...defs]
    .filter(([, d]) => isRarity(d.rarity))
    .map(([id, d]) => ({ levelId: Number(id), rarity: d.rarity, hasAnimation: hasSpecialCard(d) }))

  // Draw, then check that the drawn levels are still on the LTCL. A level that
  // was removed from the list leaves the pool and its place is drawn again.
  const total = settings.packSize * count
  const drawn: CardId[] = []
  const levels = new Map<number, LevelDoc>()
  while (drawn.length < total) {
    const batch: CardId[] = []
    for (let i = drawn.length; i < total; i++) {
      const card = drawCard(pool, settings, rand)
      if (!card) throw refuse('no-cards')
      batch.push(card)
    }
    const unknown = [...new Set(batch.map((c) => c.levelId))].filter((id) => !levels.has(id))
    if (unknown.length) {
      const docs = await db.getAll(...unknown.map((id) => db.collection('levels').doc(String(id))))
      docs.forEach((d, i) => { if (d.exists) levels.set(unknown[i], d.data() as LevelDoc) })
    }
    const gone = new Set(unknown.filter((id) => !levels.has(id)))
    pool = pool.filter((c) => !gone.has(c.levelId))
    drawn.push(...batch.filter((c) => !gone.has(c.levelId)))
  }

  const remember = async () => {
    // Remember what the level looked like, so the card can still be shown if the
    // level is ever deleted from the LTCL. Mostly nothing has changed since the last time.
    const known = new Map([...defs].map(([id, d]) => [Number(id), d.lastSeen as LevelDoc | undefined]))
    const writer = db.batch()
    let changed = false
    for (const [id, lv] of levels) {
      const lastSeen = {
        name: lv.name ?? '',
        publisher: lv.publisher ?? '',
        thumbnail: lv.thumbnail ?? null,
        youtubeId: lv.youtubeId ?? null,
      }
      const old = known.get(id)
      if (old && (Object.keys(lastSeen) as (keyof LevelDoc)[]).every((k) => old[k] === lastSeen[k])) continue
      writer.set(cardRef(id), { lastSeen }, { merge: true })
      changed = true
    }
    if (changed) await writer.commit()
  }
  const autographs = new Map([...defs].map(([id, d]) => [Number(id), d.autographs]))
  const signable = drawn.filter((c) => mayBeSigned(c, autographs.get(c.levelId)))
  return {
    cards: drawn, keys: [...drawn, ...signable.map(asSigned)].map(cardKey), signable: signable.map((c) => c.levelId), remember,
  }
}

const asSigned = (card: CardId): CardId => ({ ...card, types: signedTypes(card.types) })

// Puts drawn cards into a loaded collection as `count` opened packs. It still reads, so it goes
// before anything the transaction writes.
export async function addDrawn(tx: Transaction, mine: Collection, { cards, signable }: Drawn, count: number, now: number) {
  const autographs = await loadAutographs(tx, signable, { ...mine.owner, at: now })
  mine.openedPacks(count)
  const added = cards.map((drawn) => {
    const signed = autographs.sign(drawn)
    const card = signed ? asSigned(drawn) : drawn
    const key = cardKey(card)
    const isNew = mine.count(key) === 0
    const isNewLevel = mine.copiesOfLevel(card.levelId) === 0
    const id = newCopyId()
    mine.add(key, { id, at: now, drawnAt: now, ...(signed && { signed }) })
    return { ...card, key, id, isNew, isNewLevel, ...(signed && { signed }) }
  })
  mine.drew(added)
  autographs.save()
  return added
}

/**
 * Buy and open one pack, or `count` of them. Which cards come out is decided here,
 * with the server's random numbers, and paid for in the same transaction: either
 * all of the packs are opened or none.
 *
 * Client: httpsCallable(cardFunctions, 'openCardPack')({ count })
 */
export const openCardPack = onCall({ region: CARDS_REGION }, async (request) => {
  const count: unknown = request.data?.count ?? 1
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > OPEN_MAX) {
    throw new HttpsError('invalid-argument', 'bad-count')
  }

  const [caller, drawn] = await Promise.all([getCaller(request), drawPacks(count)])
  const result = await db.runTransaction(async (tx) => {
    const now = Date.now()
    const mine = await Collection.load(tx, caller.uid, caller.username, loadSettings(tx), drawn.keys, now)
    mine.pay(mine.settings.packPrice * count)
    const before = mine.points
    const cards = await addDrawn(tx, mine, drawn, count, now)
    mine.save()
    return { cards, balance: mine.balance, points: { before, after: mine.points } }
  })
  await drawn.remember()
  return result
})
