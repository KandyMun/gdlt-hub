#!/usr/bin/env node
/**
 * One-time fix for 2026-12-30: until 21:27 a pack gave 10 cards instead of 5. Takes the
 * cards of those openings back and returns what was paid for them, minus what the player
 * got for the cards that are already sold. Later openings are not touched.
 *
 * Which openings they are is in undo-ten-card-packs.local (git-ignored, because it holds
 * account ids). Everything else is read when the script runs, so it doesn't matter what
 * the players did in the meantime. A second run changes nothing: what was done to each
 * player, with the removed cards, is kept in cardRefunds/{uid}.
 *
 * Usage:
 *   node scripts/undo-ten-card-packs.mjs                 show what would change
 *   node scripts/undo-ten-card-packs.mjs --run           do it
 *   node scripts/undo-ten-card-packs.mjs --keep-cards    return the currency, leave the cards
 */

import admin from 'firebase-admin'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { readSettings, refill, stackPoints, parseCardKey } from '../functions/src/cards/rules.ts'

const here = dirname(fileURLToPath(import.meta.url))
const run = process.argv.includes('--run')
const keepCards = process.argv.includes('--keep-cards')
const unknown = process.argv.slice(2).filter((a) => a !== '--run' && a !== '--keep-cards')
if (unknown.length) { console.error(`Nežinomas parametras: ${unknown.join(' ')}`); process.exit(1) }

// { packPrice, players: [{ uid, username, packs, soldFor, openings: [drawnAt], cards: [[key, id]] }] }
const data = JSON.parse(readFileSync(resolve(here, 'undo-ten-card-packs.local'), 'utf8'))

if (process.env.FIRESTORE_EMULATOR_HOST) {
  admin.initializeApp({ projectId: 'demo-gdlt-hub' })
} else {
  const key = JSON.parse(readFileSync(resolve(here, 'serviceAccountKey.json'), 'utf8'))
  admin.initializeApp({ credential: admin.credential.cert(key) })
}
const db = admin.firestore()

const everyone = await db.collection('cardPlayers').get()

for (const player of data.players) {
  const ref = db.collection('cardPlayers').doc(player.uid)
  const refundRef = db.collection('cardRefunds').doc(player.uid)

  const report = await db.runTransaction(async (tx) => {
    const [settingsDoc, done, me, stacks] = await Promise.all([
      tx.get(db.collection('cardSettings').doc('main')), tx.get(refundRef), tx.get(ref), tx.get(ref.collection('stacks')),
    ])
    if (done.exists) return null
    if (!me.exists) throw new Error(`${player.username}: žaidėjo nėra`)
    const settings = readSettings(settingsDoc.data())
    const now = Date.now()
    const p = me.data()
    const wallet = refill({ balance: p.balance, earned: p.earned, refillAt: p.refillAt }, settings, now)

    // Which of the cards are still here, which went to somebody else and which were sold.
    const wrong = (c) => player.openings.includes(c.drawnAt)
    const here = new Set(stacks.docs.flatMap((d) => d.data().copies.filter(wrong).map((c) => c.id)))
    const missing = player.cards.filter(([, id]) => !here.has(id))
    const elsewhere = new Set()
    if (missing.length) {
      const keys = [...new Set(missing.map(([key]) => key))]
      const others = everyone.docs.filter((d) => d.id !== player.uid)
      const refs = others.flatMap((o) => keys.map((key) => o.ref.collection('stacks').doc(key)))
      for (const d of refs.length ? await tx.getAll(...refs) : []) {
        for (const c of d.data()?.copies ?? []) elsewhere.add(c.id)
      }
    }
    const sold = missing.filter(([, id]) => !elsewhere.has(id))
    // The price goes by rarity alone, as the live site counted it that evening.
    const price = (key) => settings.rarities[parseCardKey(key).rarity].sell
    const soldFor = player.soldFor + sold.reduce((sum, [key]) => sum + price(key), 0)

    const paid = player.packs * data.packPrice
    const balance = Math.max(0, wallet.balance + paid - (keepCards ? 0 : soldFor))
    // Counts as earned, so that it doesn't stop the daily currency from refilling.
    const earned = Math.min(balance, wallet.earned + Math.max(0, balance - wallet.balance))
    const removed = []
    let score = 0
    const levels = {}
    for (const d of stacks.docs) {
      const s = d.data()
      const copies = keepCards ? s.copies : s.copies.filter((c) => !wrong(c))
      if (copies.length < s.copies.length) {
        removed.push({ key: d.id, copies: s.copies.filter(wrong) })
        if (run && copies.length) tx.update(d.ref, { copies })
        else if (run) tx.delete(d.ref)
      }
      if (!copies.length) continue
      score += stackPoints(settings, s, copies.length)
      levels[s.levelId] = (levels[s.levelId] ?? 0) + copies.length
    }
    const packsOpened = keepCards ? p.packsOpened : p.packsOpened - player.packs
    if (run) {
      tx.update(ref, { balance, earned, refillAt: wallet.refillAt, score, levels, packsOpened, updatedAt: now })
      tx.create(refundRef, { at: now, keptCards: keepCards, paid, soldFor, balanceBefore: wallet.balance, balance, removed })
    }
    const total = stacks.docs.reduce((n, d) => n + d.data().copies.length, 0)
    const gone = removed.reduce((n, r) => n + r.copies.length, 0)
    return {
      'pakeliai': player.packs,
      'sumokėta': paid,
      'gauta pardavus': soldFor,
      'urvai': `${wallet.balance} -> ${balance}`,
      'kortos': `${total} -> ${total - gone}`,
      'taškai': `${p.score} -> ${score}`,
      'išmainytos (lieka)': elsewhere.size ? player.cards.filter(([, id]) => elsewhere.has(id)).length : 0,
    }
  })

  console.log(`\n${player.username}`)
  if (report) for (const [name, value] of Object.entries(report)) console.log(`  ${name}: ${value}`)
  else console.log('  jau grąžinta anksčiau, nieko nekeičiu')
}

console.log(run ? '\nAtlikta.' : '\nTai tik peržiūra, niekas nepakeista. Kad įvykdytum, pridėk --run.')
process.exit(0)
