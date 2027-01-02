import { onCall } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { giftsNow, hasEffect, type Gift } from './boosts'
import { readPacks } from './packRules'
import { CARDS_REGION, readSettings } from './rules'
import { Collection, getCaller, packsRef, settingsRef } from './store'

/**
 * Gives the caller what the events going on now (boosts.ts) have for whoever comes: each of them once.
 * The website asks by itself when there is something to get. It may be empty, when another window was first.
 *
 * Client: httpsCallable(cardFunctions, 'claimEventGifts')()
 */
export const claimEventGifts = onCall({ region: CARDS_REGION }, async (request): Promise<{ gifts: Gift[] }> => {
  const caller = await getCaller(request)
  return db.runTransaction(async (tx) => {
    const now = Date.now()
    const [settingsDoc, packsDoc] = await tx.getAll(settingsRef, packsRef)
    const settings = readSettings(settingsDoc.data())
    const { events } = readPacks(packsDoc.data(), settings.packPrice)
    const mine = await Collection.load(tx, caller.uid, caller.username, settings, [], now)
    const gifts = giftsNow(events, mine.gotFrom, now).map((e): Gift => {
      const { id, name, discount, times, packs, hours } = e
      return { id, name, urvai: e.urvai, boost: hours && hasEffect(e) ? { id, name, discount, times, packs, until: now + hours * 60 * 60 * 1000 } : null }
    })
    if (!gifts.length) return { gifts }
    for (const gift of gifts) {
      if (gift.urvai) mine.earn(gift.urvai)
      if (gift.boost) mine.boost(gift.boost)
    }
    // Events that are gone needn't be remembered.
    mine.gotFrom = [...mine.gotFrom.filter((id) => events.some((e) => e.id === id)), ...gifts.map((g) => g.id)]
    mine.save()
    return { gifts }
  })
})
