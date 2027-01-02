import { randomInt } from 'crypto'
import type { DocumentData, Transaction } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { jointOf } from '../joint'
import { CARDS_REGION, OPEN_MAX, cardKey, drawCard, hasSpecialCard, isRarity, readSettings, type CardId, type PoolCard } from './rules'
import { LTCL, isPackId, levelsIn, readPacks, type CardPack, type CardPacks } from './packRules'
import { boostsOf, forAll, priceAfter, raisedChances, readBoosts, together } from './boosts'
import { loadAutographs, mayBeSigned } from './autographs'
import { signedTypes } from './design'
import { Collection, cardRef, getCaller, loadSettings, newCopyId, packsRef, playerRef, refuse, settingsRef } from './store'

const RANGE = 2 ** 47
const rand = () => randomInt(RANGE) / RANGE

interface LevelDoc {
  name?: string
  publisher?: string
  thumbnail?: string | null
  youtubeId?: string | null
}

interface Drawn {
  pack: CardPack
  price: number // of one pack, for this player now
  cards: CardId[]
  keys: string[] // of the stacks to load: every card as it was drawn, and as it is if it gets an autograph
  signable: number[] // levels some of whose drawn cards may be signed
  remember: () => Promise<void> // to be called once the cards are given out
}

// The cards each pack can hold now. A card has to have a rarity, and its level has to be on the LTCL or be
// one that staff added.
export function poolsOf({ packs, categories }: CardPacks, defs: Map<string, DocumentData>, levels: Map<string, unknown>): Map<string, PoolCard[]> {
  const cards: PoolCard[] = [...defs]
    .filter(([id, d]) => isRarity(d.rarity) && (levels.has(id) || d.custom))
    .map(([id, d]) => ({ levelId: Number(id), rarity: d.rarity, hasAnimation: hasSpecialCard(d) }))
  return new Map(packs.map((p) => {
    const holds = levelsIn(p, { categories }, (id) => levels.has(String(id)))
    return [p.id, cards.filter((c) => holds(c.levelId))]
  }))
}

// A boost still counts this long after its end (ms), because the player may have seen it when pressing.
const GRACE = 10_000

// Decides which cards come out of `count` packs. Nothing is given to anyone yet.
async function drawPacks(count: number, packId: string, uid: string): Promise<Drawn> {
  // Everything that can be read at the same time is, because each trip to the
  // database is time the player waits.
  const [defs, onList, [settingsDoc, packsDoc, player]] = await Promise.all([jointOf('cards'), jointOf('levels'), db.getAll(settingsRef, packsRef, playerRef(uid))])
  const settings = readSettings(settingsDoc.data())
  const all = readPacks(packsDoc.data(), settings.packPrice)
  const pack = all.packs.find((p) => p.id === packId)
  if (!pack) throw refuse('no-pack')
  const pool = poolsOf(all, defs, onList).get(packId)!
  const now = Date.now()
  const { discount, times } = together(boostsOf([...forAll(all.events, now), ...readBoosts(player.data()?.boosts)], packId, now - GRACE))
  const chances = raisedChances(settings, pool, times)
  const drawn = Array.from({ length: settings.packSize * count }, () => {
    const card = drawCard(pool, chances, rand)
    if (!card) throw refuse('no-cards')
    return card
  })

  const remember = async () => {
    // Remember what the level looked like, so the card can still be shown if the
    // level is ever deleted from the LTCL. Mostly nothing has changed since the last time.
    const known = new Map([...defs].map(([id, d]) => [Number(id), d.lastSeen as LevelDoc | undefined]))
    const writer = db.batch()
    let changed = false
    for (const id of new Set(drawn.map((c) => c.levelId))) {
      const lv = onList.get(String(id)) as LevelDoc | undefined
      if (!lv) continue // one that staff added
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
    pack, price: priceAfter(pack.price, discount), cards: drawn, keys: [...drawn, ...signable.map(asSigned)].map(cardKey), signable: signable.map((c) => c.levelId), remember,
  }
}

const asSigned = (card: CardId): CardId => ({ ...card, types: signedTypes(card.types) })

// Puts drawn cards into a loaded collection as `count` opened packs. It still reads, so it goes
// before anything the transaction writes.
async function addDrawn(tx: Transaction, mine: Collection, { cards, signable }: Drawn, count: number, now: number) {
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
 * Buy and open one pack, or `count` of the same ones. Which cards come out is decided here,
 * with the server's random numbers, and paid for in the same transaction: either
 * all of the packs are opened or none. `price` is what the player saw for one pack: nobody pays
 * more than that.
 *
 * Client: httpsCallable(cardFunctions, 'openCardPack')({ count, pack: id, price })
 */
export const openCardPack = onCall({ region: CARDS_REGION }, async (request) => {
  const count: unknown = request.data?.count ?? 1
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > OPEN_MAX) {
    throw new HttpsError('invalid-argument', 'bad-count')
  }
  const packId: unknown = request.data?.pack ?? LTCL
  if (!isPackId(packId)) throw refuse('no-pack')

  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'sign-in')
  const [caller, drawn] = await Promise.all([getCaller(request), drawPacks(count, packId, uid)])
  if (!drawn.pack.shown) throw refuse('no-pack')
  const seen: unknown = request.data?.price
  if (typeof seen === 'number' && drawn.price > seen) throw refuse('price-changed')
  const result = await db.runTransaction(async (tx) => {
    const now = Date.now()
    const mine = await Collection.load(tx, caller.uid, caller.username, loadSettings(tx), drawn.keys, now)
    mine.pay(drawn.price * count)
    const before = mine.points
    const cards = await addDrawn(tx, mine, drawn, count, now)
    mine.save()
    return { cards, balance: mine.balance, points: { before, after: mine.points } }
  })
  await drawn.remember()
  return result
})
