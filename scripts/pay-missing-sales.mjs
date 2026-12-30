#!/usr/bin/env node
/**
 * One-time fix for 2026-12-30: the site already showed selling prices raised by the card
 * types while the server still paid for the rarity alone. Pays the players the difference.
 *
 * Who is owed how much is in pay-missing-sales.local (git-ignored, because it holds account
 * ids). A second run pays only what was added to that file since: what each player has
 * already got is kept in cardRefunds/{uid}-sales.
 *
 * Usage:
 *   node scripts/pay-missing-sales.mjs          show what would change
 *   node scripts/pay-missing-sales.mjs --run    do it
 */

import admin from 'firebase-admin'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { readSettings, refill } from '../functions/src/cards/rules.ts'

const here = dirname(fileURLToPath(import.meta.url))
const run = process.argv.includes('--run')

// [{ uid, username, owed }]
const players = JSON.parse(readFileSync(resolve(here, 'pay-missing-sales.local'), 'utf8'))

if (process.env.FIRESTORE_EMULATOR_HOST) {
  admin.initializeApp({ projectId: 'demo-gdlt-hub' })
} else {
  const key = JSON.parse(readFileSync(resolve(here, 'serviceAccountKey.json'), 'utf8'))
  admin.initializeApp({ credential: admin.credential.cert(key) })
}
const db = admin.firestore()

for (const { uid, username, owed } of players) {
  const line = await db.runTransaction(async (tx) => {
    const ref = db.collection('cardPlayers').doc(uid)
    const paidRef = db.collection('cardRefunds').doc(`${uid}-sales`)
    const [settings, player, before] = await tx.getAll(db.collection('cardSettings').doc('main'), ref, paidRef)
    if (!player.exists) return 'žaidėjo nėra'
    const paid = before.data()?.paid ?? 0
    const due = owed - paid
    if (due <= 0) return 'jau sumokėta'
    const now = Date.now()
    const p = player.data()
    const wallet = refill({ balance: p.balance, earned: p.earned, refillAt: p.refillAt }, readSettings(settings.data()), now)
    const balance = wallet.balance + due
    if (run) {
      tx.update(ref, { balance, earned: wallet.earned + due, refillAt: wallet.refillAt, updatedAt: now })
      tx.set(paidRef, { paid: owed, at: now })
    }
    return `+${due} (${wallet.balance} -> ${balance})`
  })
  console.log(`${username}: ${line}`)
}

console.log(run ? '\nAtlikta.' : '\nTai tik peržiūra, niekas nepakeista. Kad įvykdytum, pridėk --run.')
process.exit(0)
