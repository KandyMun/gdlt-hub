#!/usr/bin/env node
/**
 * One-time: signed cards that were drawn before the server wrote down who drew them. Looks for
 * them in the players' collections and fills in `autographs.{id}.got` of their levels. Run it
 * after the new functions are deployed; running it again changes nothing that is already there.
 * Cards that were sold, or came to their owner in a trade, can't be told and are left out.
 *
 * Usage:
 *   node scripts/fill-signed-owners.mjs          show what would change
 *   node scripts/fill-signed-owners.mjs --run    do it
 */

import admin from 'firebase-admin'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
const run = process.argv.includes('--run')

if (process.env.FIRESTORE_EMULATOR_HOST) {
  admin.initializeApp({ projectId: 'demo-gdlt-hub' })
} else {
  const key = JSON.parse(readFileSync(resolve(here, 'serviceAccountKey.json'), 'utf8'))
  admin.initializeApp({ credential: admin.credential.cert(key) })
}
const db = admin.firestore()

const cards = await db.collection('cards').select('autographs', 'lastSeen').get()
const players = await db.collection('cardPlayers').select('username', 'levels').get()
for (const card of cards.docs) {
  const missing = Object.entries(card.data().autographs ?? {}).filter(([, a]) => a.given > Object.keys(a.got ?? {}).length)
  if (!missing.length) continue
  const found = Object.fromEntries(missing.map(([id]) => [id, {}]))
  for (const p of players.docs.filter((d) => d.data().levels?.[card.id] > 0)) {
    const stacks = await p.ref.collection('stacks').where('levelId', '==', Number(card.id)).get()
    for (const c of stacks.docs.flatMap((s) => s.data().copies ?? [])) {
      if (c.signed && found[c.signed.id] && c.at === c.drawnAt) found[c.signed.id][c.signed.n] = { uid: p.id, username: p.data().username, at: c.drawnAt }
    }
  }
  await db.runTransaction(async (tx) => {
    const now = (await tx.get(card.ref)).data().autographs
    for (const [id, a] of missing) {
      const got = Object.fromEntries(Object.entries(found[id]).filter(([n]) => !now[id]?.got?.[n]))
      if (run && now[id] && Object.keys(got).length) tx.set(card.ref, { autographs: { [id]: { got } } }, { merge: true })
      console.log(`${card.data().lastSeen?.name ?? card.id} (${a.by}, ${a.given}/${a.run}):`, Object.entries(got).map(([n, g]) => `${n} ${g.username}`).join(', ') || 'nieko nerasta')
    }
  })
}

console.log(run ? '\nAtlikta.' : '\nTai tik peržiūra, niekas nepakeista. Kad įvykdytum, pridėk --run.')
process.exit(0)
