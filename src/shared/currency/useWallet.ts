import { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../AuthContext'
import { useStoredSettings } from './settings'
import { refill, type Wallet } from '../../../functions/src/cards/rules'

// The visitor's own currency with the time until the daily part is full, or null while it loads and
// for guests. The server does the real counting (same `refill` rule); this only
// keeps the number on screen moving.
//
// The amount is kept in `cardPlayers/{uid}`, because the cards were the first to
// use the currency. Only the Cloud Functions can change it, so anything new that
// pays or charges needs a function too.
export function useWallet() {
  const { user } = useAuth()
  const uid = user?.uid
  const settings = useStoredSettings()
  const [mine, setMine] = useState<{ uid: string; wallet: Wallet | null } | null>(null)
  const [now, setNow] = useState(() => Date.now())

  // When the database refuses (rules not deployed) the amount is simply not shown.
  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      doc(db, 'cardPlayers', uid),
      (snap) => setMine({ uid, wallet: snap.exists() ? (snap.data() as Wallet) : null }),
      () => setMine(null),
    )
  }, [uid])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  if (!uid || !settings || mine?.uid !== uid) return null
  // Someone who hasn't used the currency yet has the starting amount.
  const wallet = refill(mine.wallet ?? { balance: settings.startBalance, refillAt: now }, settings, now)
  const daily = wallet.balance - wallet.earned
  // Refills left until the limit; endless when nothing is added.
  const steps = Math.ceil(Math.max(0, settings.refillCap - daily) / settings.refillAmount)
  return {
    balance: wallet.balance, // all there is to spend
    daily, // the part that refills by itself, up to `cap`
    earned: wallet.earned, // the rest: from sold cards and codes
    cap: settings.refillCap,
    // Until the daily part is full, ms; 0 when it is
    fullIn: daily >= settings.refillCap ? 0 : wallet.refillAt + steps * settings.refillSeconds * 1000 - now,
  }
}
