import { useEffect, useState } from 'react'
import { collection, deleteDoc, doc, onSnapshot, runTransaction, updateDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { cardFunctions, db } from '../../shared/firebase'
import type { DrawnCard } from '../cards/data'
import { readPromo, type Promo } from '../../../functions/src/promo/rules'

// The rules are shared with the server, like those of the cards.
export { cleanCode, PROMO_PACKS_MAX, PROMO_URVAI_MAX, type Promo } from '../../../functions/src/promo/rules'

export interface PromoReward {
  urvai: number
  badge: string | null
  cards: DrawnCard[]
}

const call = httpsCallable<{ code: string }, PromoReward>(cardFunctions, 'redeemPromoCode')
export const redeem = async (code: string) => (await call({ code })).data

// ─── For administrators; the database refuses everybody else ─────────────────

export type PromoCode = Promo & { code: string }

export function usePromoCodes() {
  const [state, setState] = useState<{ codes: PromoCode[]; refused: boolean } | null>(null)
  useEffect(() => onSnapshot(
    collection(db, 'promoCodes'),
    (snap) => setState({
      codes: snap.docs.map((d) => ({ code: d.id, ...readPromo(d.data()) })).sort((a, b) => b.createdAt - a.createdAt),
      refused: false,
    }),
    () => setState({ codes: [], refused: true }), // the rules aren't deployed yet
  ), [])
  return state
}

export async function createCode(code: string, promo: Omit<Promo, 'used' | 'createdAt' | 'active'>): Promise<void> {
  const ref = doc(db, 'promoCodes', code)
  await runTransaction(db, async (tx) => {
    if ((await tx.get(ref)).exists()) throw new Error('promo-exists')
    tx.set(ref, { ...promo, active: true, used: 0, createdAt: Date.now() })
  })
}

export const setCodeActive = (code: string, active: boolean) => updateDoc(doc(db, 'promoCodes', code), { active })
export const deleteCode = (code: string) => deleteDoc(doc(db, 'promoCodes', code))
