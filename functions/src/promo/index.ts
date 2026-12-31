import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { FieldValue } from 'firebase-admin/firestore'
import { db } from '../firebase'
import { addDrawn, drawPacks } from '../cards/packs'
import { CARDS_REGION } from '../cards/rules'
import { Collection, getCaller, loadSettings, refuse } from '../cards/store'
import { cleanCode, readPromo } from './rules'

// Promo codes: something for everybody who types the code in, once per account.
// Administrators make them on the site (Administravimas → Promo kodai), straight in the
// database; only this function hands the rewards out.
//
//   promoCodes/{CODE}             what it gives and until when (see rules.ts)
//   promoCodes/{CODE}/uses/{uid}  who has used it

/**
 * Use a promo code. Urvai are added as earned ones, packs are opened on the spot and a
 * badge appears on the profile.
 *
 * Client: httpsCallable(cardFunctions, 'redeemPromoCode')({ code })
 */
export const redeemPromoCode = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  const code = cleanCode(request.data?.code)
  if (!code) throw new HttpsError('invalid-argument', 'promo-unknown')

  const ref = db.collection('promoCodes').doc(code)
  const useRef = ref.collection('uses').doc(caller.uid)
  // The cards are drawn before the transaction, which may run more than once.
  const packs = readPromo((await ref.get()).data()).packs
  const drawn = packs > 0 ? await drawPacks(packs) : null

  const result = await db.runTransaction(async (tx) => {
    const now = Date.now()
    const [snap, use] = await tx.getAll(ref, useRef)
    const promo = readPromo(snap.data())
    if (!snap.exists || !promo.active) throw refuse('promo-unknown')
    if (promo.expiresAt !== null && now >= promo.expiresAt) throw refuse('promo-expired')
    // A code that was deleted and made anew can be used again.
    if (use.exists && use.data()?.codeCreatedAt === promo.createdAt) throw refuse('promo-used')
    if (promo.maxUses !== null && promo.used >= promo.maxUses) throw refuse('promo-finished')
    if (promo.packs !== packs) throw refuse('promo-changed') // edited at this very moment

    const mine = await Collection.load(tx, caller.uid, caller.username, loadSettings(tx), drawn?.keys ?? [], now)
    const cards = drawn ? await addDrawn(tx, mine, drawn, packs, now) : []
    mine.earn(promo.urvai)
    mine.save()
    if (promo.badge) tx.update(db.collection('users').doc(caller.uid), { badges: FieldValue.arrayUnion(promo.badge) })
    tx.update(ref, { used: promo.used + 1 })
    tx.set(useRef, { username: caller.username, at: now, codeCreatedAt: promo.createdAt })
    return { urvai: promo.urvai, badge: promo.badge, cards }
  })
  await drawn?.remember()
  return result
})
