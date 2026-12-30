import { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { cardFunctions, db } from '../firebase'
import { readSettings, type CardSettings } from '../../../functions/src/cards/rules'

// The currency's settings: what a new member starts with and the refill. They are
// saved in one document with the card settings (`cardSettings/main`), because the
// Cloud Functions need both every time a pack is opened.
export type CurrencySettings = Pick<CardSettings, 'startBalance' | 'refillAmount' | 'refillSeconds' | 'refillCap'>

// Everything in that document, or null until it is loaded (and when the database
// refuses, which means its rules aren't deployed).
export function useStoredSettings(): CardSettings | null {
  const [settings, setSettings] = useState<CardSettings | null>(null)
  useEffect(() => onSnapshot(
    doc(db, 'cardSettings', 'main'),
    (snap) => setSettings(readSettings(snap.data())),
    () => setSettings(null),
  ), [])
  return settings
}

// Site administrators only; the function checks it. `stored` has to be the loaded
// settings: the function replaces the whole document, prices and odds included.
export async function saveCurrencySettings(stored: CardSettings, change: Partial<CurrencySettings>) {
  await httpsCallable(cardFunctions, 'saveCardSettings')({ settings: readSettings({ ...stored, ...change }) })
}
