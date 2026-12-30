import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { CARDS_REGION, SELL_MAX, parseCardKey, sellValue } from './rules'
import { Collection, getCaller, loadSettings, readCopies } from './store'

/**
 * Sell chosen copies for currency. The price comes from the rarity printed on the card
 * and its types, so a vintage card sells for its old rarity. Selling may push the balance over
 * the refill limit; the refill then waits until it drops below again.
 *
 * Client: httpsCallable(cardFunctions, 'sellCards')({ cards: [{ key, id }] })
 */
export const sellCards = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  const cards = readCopies(request.data?.cards, SELL_MAX)
  if (cards.length === 0) throw new HttpsError('invalid-argument', 'bad-cards')

  return db.runTransaction(async (tx) => {
    const settings = await loadSettings(tx)
    const mine = await Collection.load(
      tx, caller.uid, caller.username, settings, cards.map((c) => c.key), Date.now(),
    )
    let gained = 0
    for (const card of cards) {
      mine.remove(card)
      gained += sellValue(settings, parseCardKey(card.key)!)
    }
    mine.earn(gained)
    mine.save()
    return { gained, balance: mine.balance }
  })
})
