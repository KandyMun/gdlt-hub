#!/usr/bin/env node
/**
 * One-time: lets the site read card files itself (storage-cors.json), so that each video is
 * downloaded once however many places show it; and has the server make lighter videos for the special
 * cards, in packs and in the workshop, that were saved before it did that by itself
 * (functions/src/cards/lighten.ts), or before it knew every see-through video: those had become
 * black behind what they show. Deploy `lightenSpecial` and `lightenDesign` first. They then work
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

const db = admin.firestore()
const undoneOf = ({ design, light = [] }, packs) => {
  const { layers, show, still } = JSON.parse(design)
  const used = new Set(layers.flatMap((l) => (!l.hidden && l.code?.trim() ? [l.picture, l.picture2] : [])))
  const onCard = layers.filter((l) => l.kind === 'picture' && l.video && (!l.hidden || used.has(l.id)))
  const made = (v, right = () => true) => light.some((l) => l.src === v.src && l.seen && right(l))
  return onCard.filter((v) => !made(v, (l) => !packs || l.still === still)).length + [show?.wide, show?.tall].filter((v) => v && !made(v)).length
}
let left = 0
for (const [name, packs] of [['cardSpecials', true], ['cardDesigns', false]]) {
  const docs = (await db.collection(name).get()).docs.filter((d) => typeof d.data().design === 'string')
  const undone = docs.filter((d) => undoneOf(d.data(), packs))
  console.log(`${packs ? 'Kortos pakeliuose' : 'Darbai dirbtuvėse'}: ${docs.length}, nebaigta ruošti ${undone.length}`)
  left += undone.length
  for (const d of run ? undone : []) {
    await d.ref.update({ lightenAt: Date.now() }) // the server begins when the document changes
    await new Promise((done) => setTimeout(done, 1000)) // not all at once
  }
}
if (left) console.log(run ? 'Serveris pradėjo. Po kelių minučių paleisk be --run ir pasitikrink; jei dar kas nors liko, paleisk su --run dar kartą.' : 'Kad suspaustų: node scripts/lighten-cards.mjs --run')
process.exit(0)
