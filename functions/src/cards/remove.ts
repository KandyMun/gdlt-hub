import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { logger } from 'firebase-functions'
import { db } from '../firebase'
import { CARDS_REGION, SELL_MAX } from './rules'
import { Collection, getCaller, loadSettings, readCopies } from './store'

/**
 * Delete chosen copies from anyone's collection (site administrators only). The
 * owner gets nothing for them and it can't be undone, so who deleted what is written
 * to the function's log.
 *
 * Client: httpsCallable(cardFunctions, 'deleteCards')({ uid, cards: [{ key, id }] })
 */
export const deleteCards = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  if (!caller.isAdmin) throw new HttpsError('permission-denied', 'admin-only')
  const uid: unknown = request.data?.uid
  if (typeof uid !== 'string' || !/^[\w-]{1,128}$/.test(uid)) throw new HttpsError('invalid-argument', 'no-player')
  const cards = readCopies(request.data?.cards, SELL_MAX)
  if (cards.length === 0) throw new HttpsError('invalid-argument', 'bad-cards')

  await db.runTransaction(async (tx) => {
    const theirs = await Collection.load(tx, uid, '', loadSettings(tx), cards.map((c) => c.key), Date.now())
    for (const card of cards) theirs.remove(card)
    theirs.save()
  })
  logger.info('cards deleted', { by: caller.uid, from: uid, cards })
  return { deleted: cards.length }
})
