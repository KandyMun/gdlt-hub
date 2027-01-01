#!/usr/bin/env node
/**
 * One-time: lets the site read card files itself (storage-cors.json), so that each video is
 * downloaded once however many places show it; and has the server make lighter videos for the special cards that were approved before it
 * did that by itself (functions/src/cards/lighten.ts). Deploy `lightenSpecial` first. It then works
 * for a few minutes. Running this again does no harm: what is done isn't done twice.
 *
 * Usage:
 *   node scripts/lighten-cards.mjs          show which cards are left
 *   node scripts/lighten-cards.mjs --run    do it
 */

import admin from 'firebase-admin'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
if (process.env.FIRESTORE_EMULATOR_HOST) {
  admin.initializeApp({ projectId: 'demo-gdlt-hub' })
} else {
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(readFileSync(resolve(here, 'serviceAccountKey.json'), 'utf8'))) })
}

const run = process.argv.includes('--run')
const bucketName = process.env.FIREBASE_STORAGE_BUCKET ?? 'freepost-409dc.firebasestorage.app'
const cors = JSON.parse(readFileSync(resolve(here, '../storage-cors.json'), 'utf8'))
const bucket = admin.storage().bucket(bucketName)
try {
  const [{ cors: now = [] }] = await bucket.getMetadata()
  if (now.length) console.log('Svetainė jau gali pati skaityti kortų failus.')
  else if (!run) console.log('Svetainei dar neleista pačiai skaityti kortų failų. Su --run bus leista.')
  else {
    await bucket.setCorsConfiguration(cors)
    console.log('Svetainei leista pačiai skaityti kortų failus.')
  }
} catch (e) {
  console.log(`Nepavyko leisti svetainei skaityti failų (${e.message}). Tai galima padaryti komanda iš README.md.`)
}

const { docs } = await admin.firestore().collection('cardSpecials').get()
let left = 0
for (const d of docs) {
  const { design, light = [] } = d.data()
  const { layers, show } = JSON.parse(design)
  const videos = [...layers.filter((l) => l.kind === 'picture' && l.video && !l.hidden), show?.wide, show?.tall].filter(Boolean)
  const undone = videos.filter((v) => !light.some((l) => l.src === v.src)).length
  console.log(`Lygis ${d.id}: ${undone ? `liko suspausti ${undone}` : 'viskas suspausta'}`)
  if (!undone) continue
  left++
  if (run) await d.ref.update({ lightenAt: Date.now() }) // the server begins when the document changes
}
if (left) console.log(run ? 'Serveris pradėjo. Po kelių minučių paleisk be --run ir pasitikrink. Jei niekas nepasikeitė: firebase functions:log --only lightenSpecial --project freepost-409dc' : 'Kad suspaustų: node scripts/lighten-cards.mjs --run')
process.exit(0)
