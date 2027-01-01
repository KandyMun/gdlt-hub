import { randomBytes } from 'crypto'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { CARDS_REGION, TRADE_MAX, tradePoints, type CopyRef, type PointChange } from './rules'
import { Collection, getCaller, loadSettings, readCopies, refuse, trades } from './store'

const MAX_OPEN = 50 // unanswered offers one player may have out
const NOTE_MAX = 200 // characters of what the receiver wants to be changed

export interface TradeDoc {
  participants: string[]
  fromUid: string
  fromName: string
  toUid: string
  toName: string
  give: CopyRef[] // from → to
  want: CopyRef[] // to → from
  // `changes`: the receiver wants it to be different, and the sender can offer it again.
  status: 'pending' | 'changes' | 'accepted' | 'declined' | 'cancelled'
  note?: string | null // what the receiver wants to be different
  createdAt: number
  changedAt?: number // when changes were asked for, or it was offered again
  resolvedAt: number | null
  points?: { from: PointChange; to: PointChange } // written when it is accepted
}

const TRADE_ID = /^[\w-]{1,64}$/

// Newest first when sorted by id, so listing trades needs no database index.
function tradeId(now: number): string {
  return `${String(9_999_999_999_999 - now).padStart(13, '0')}-${randomBytes(4).toString('hex')}`
}

function notification(userId: string, type: string, byName: string, tradeId: string) {
  return {
    userId, type, commenterUsername: byName,
    postId: tradeId, postTitle: '', commentPreview: '',
    createdAt: Date.now(), read: false,
  }
}

// Named after the trade, so that cancelling takes it back. Otherwise offering and cancelling
// over and over would fill someone's notifications.
const offerNotification = (tradeId: string) => db.collection('notifications').doc(`trade-${tradeId}`)

/**
 * Offer a trade of chosen copies. Either side may be empty, which makes it a gift or a request.
 * Offered cards are not locked: both sides are checked again on acceptance. With the `id` of
 * an offer that the receiver wants changed, it is offered again with these cards.
 *
 * Client: httpsCallable(cardFunctions, 'createCardTrade')({ toUid, give, want, id? }), both lists of { key, id }
 */
export const createCardTrade = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  const toUid = request.data?.toUid
  if (typeof toUid !== 'string' || !/^[^/]{1,128}$/.test(toUid)) throw new HttpsError('invalid-argument', 'bad-player')
  if (toUid === caller.uid) throw refuse('trade-self')
  const give = readCopies(request.data?.give, TRADE_MAX)
  const want = readCopies(request.data?.want, TRADE_MAX)
  if (give.length + want.length === 0) throw refuse('trade-empty')

  const [target, open] = await Promise.all([
    db.collection('users').doc(toUid).get(),
    trades.where('fromUid', '==', caller.uid).where('status', '==', 'pending').count().get(),
  ])
  if (!target.exists || target.data()?.banned) throw refuse('no-player')
  if (open.data().count >= MAX_OPEN) throw refuse('too-many-trades')
  const toName = String(target.data()?.username ?? '')

  const now = Date.now()
  const again = request.data?.id
  if (again !== undefined && (typeof again !== 'string' || !TRADE_ID.test(again))) throw new HttpsError('invalid-argument', 'bad-trade')
  const id: string = again ?? tradeId(now)
  await db.runTransaction(async (tx) => {
    const old = again ? (await tx.get(trades.doc(id))).data() as TradeDoc | undefined : undefined
    if (again && (old?.fromUid !== caller.uid || old.toUid !== toUid)) throw new HttpsError('permission-denied', 'bad-trade')
    if (old && old.status !== 'changes') throw refuse('trade-closed')
    const settings = await loadSettings(tx)
    const mine = await Collection.load(tx, caller.uid, caller.username, settings, give.map((i) => i.key), now)
    const theirs = await Collection.load(tx, toUid, toName, settings, want.map((i) => i.key), now)
    if (!mine.has(give)) throw refuse('not-enough-cards')
    if (!theirs.has(want)) throw refuse('trade-they-lack')
    const trade: TradeDoc = {
      participants: [caller.uid, toUid],
      fromUid: caller.uid, fromName: caller.username, toUid, toName,
      give: mine.describe(give), want: theirs.describe(want), status: 'pending',
      createdAt: old?.createdAt ?? now, ...(old && { changedAt: now }), resolvedAt: null,
    }
    tx.set(trades.doc(id), trade)
    tx.set(offerNotification(id), notification(toUid, 'card-trade-offer', caller.username, id))
  })
  return { id }
})

/**
 * Answer a trade. The receiver can accept it, decline it, or ask to `change` it with a note about
 * what they want; the sender can cancel. `seen` is the version that was answered (`changedAt`, or
 * else `createdAt`), so that nobody accepts cards they haven't looked at.
 *
 * Client: httpsCallable(cardFunctions, 'answerCardTrade')({ id, answer, note?, seen? })
 */
export const answerCardTrade = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  const { id, answer, seen } = (request.data ?? {}) as { id?: unknown; answer?: unknown; seen?: unknown }
  const note = typeof request.data?.note === 'string' ? request.data.note.trim().slice(0, NOTE_MAX) || null : null
  if (typeof id !== 'string' || !TRADE_ID.test(id)) throw new HttpsError('invalid-argument', 'bad-trade')
  if (answer !== 'accept' && answer !== 'decline' && answer !== 'cancel' && answer !== 'change') {
    throw new HttpsError('invalid-argument', 'bad-trade')
  }

  await db.runTransaction(async (tx) => {
    const ref = trades.doc(id)
    const trade = (await tx.get(ref)).data() as TradeDoc | undefined
    const allowed = trade && (answer === 'cancel' ? trade.fromUid : trade.toUid) === caller.uid
    if (!allowed) throw new HttpsError('permission-denied', 'bad-trade')
    if (trade.status !== 'pending' && !(answer === 'cancel' && trade.status === 'changes')) throw refuse('trade-closed')
    if (seen !== undefined && seen !== (trade.changedAt ?? trade.createdAt)) throw refuse('trade-changed')
    const now = Date.now()
    if (answer === 'change') {
      tx.update(ref, { status: 'changes', note, changedAt: now })
      tx.set(offerNotification(id), notification(trade.fromUid, 'card-trade-changes', caller.username, id))
      return
    }
    let points: TradeDoc['points']

    if (answer === 'accept') {
      const settings = await loadSettings(tx)
      const sender = await tx.get(db.collection('users').doc(trade.fromUid))
      if (!sender.exists || sender.data()?.banned) throw refuse('no-player')
      const keys = [...trade.give, ...trade.want].map((i) => i.key)
      const from = await Collection.load(tx, trade.fromUid, trade.fromName, settings, keys, now)
      const to = await Collection.load(tx, trade.toUid, trade.toName, settings, keys, now)
      if (!from.has(trade.give)) throw refuse('trade-they-lack')
      if (!to.has(trade.want)) throw refuse('not-enough-cards')
      const [give, want] = [from.describe(trade.give), to.describe(trade.want)]
      points = {
        from: tradePoints(settings, (key) => from.countPlain(key), give, want),
        to: tradePoints(settings, (key) => to.countPlain(key), want, give),
      }
      for (const c of trade.give) to.add(c.key, { ...from.remove(c), at: now })
      for (const c of trade.want) from.add(c.key, { ...to.remove(c), at: now })
      from.save()
      to.save()
    }

    const status = answer === 'accept' ? 'accepted' : answer === 'decline' ? 'declined' : 'cancelled'
    tx.update(ref, { status, resolvedAt: now, ...(points && { points }) })
    if (answer === 'cancel') {
      tx.delete(offerNotification(id))
    } else {
      tx.set(db.collection('notifications').doc(),
        notification(trade.fromUid, `card-trade-${status}`, caller.username, id))
    }
  })
  return { ok: true }
})
