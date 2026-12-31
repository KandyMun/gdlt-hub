import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { CARDS_REGION, SELL_MAX, parseCardKey, sellValue } from './rules'
import { Collection, getCaller, loadSettings, readCopies, refuse } from './store'

/**
 * Sell chosen copies for currency. The price comes from the rarity printed on the card
 * and its types or autograph, so a vintage card sells for its old rarity. What it brings is earned
 * currency, which is kept apart from the daily one and doesn't touch its refill.
 * Cards marked as favorites are never sold, not even their duplicates.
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
    if (cards.some((c) => mine.isFavorite(c.key))) throw refuse('favorite')
    let gained = 0
    for (const card of cards) {
      const { signed } = mine.remove(card)
      gained += sellValue(settings, { ...parseCardKey(card.key)!, signed })
    }
    mine.earn(gained)
    mine.save()
    return { gained, balance: mine.balance }
  })
})
