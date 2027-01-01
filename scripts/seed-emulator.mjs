#!/usr/bin/env node
/**
 * Fill the local Firebase emulators with test data: the LTCL levels, a few
 * accounts and some card rarities. It can only talk to the emulators — the
 * addresses below are fixed and the project name is a "demo-" one, which
 * Firebase never connects to a real project.
 *
 *   npm run emulators          (leave running)
 *   npm run emulators:seed
 *   npm run dev:emulator
 *
 * Sign in on the site: "Prisijungti" → the small dot under the Discord button →
 * one of the names below, password "demo1234".
 */
import { readFileSync } from 'fs'

process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'

const { initializeApp } = await import('firebase-admin/app')
const { getFirestore } = await import('firebase-admin/firestore')
const { getAuth } = await import('firebase-admin/auth')
initializeApp({ projectId: 'demo-gdlt-hub' })
const db = getFirestore()

const USERS = [
  { uid: 'demo-admin', username: 'admin', roles: ['administrator'] },
  { uid: 'demo-moderator', username: 'moderatorius', roles: ['list-moderator'] },
  { uid: 'demo-jonas', username: 'jonas', roles: [] },
  { uid: 'demo-ona', username: 'ona', roles: [] },
]
for (const u of USERS) {
  await getAuth().createUser({ uid: u.uid, email: `${u.username}@freepost.local`, password: 'demo1234' })
    .catch((e) => { if (e.code !== 'auth/uid-already-exists') throw e })
  await db.collection('users').doc(u.uid).set({
    username: u.username, displayName: u.username, photoURL: '', about: '',
    createdAt: Date.now(), banned: false, roles: u.roles,
  })
}

// The member that nobody signs in to (add-claude.mjs).
const { uid: claude, ...profile } = JSON.parse(readFileSync(new URL('./claude-account.json', import.meta.url), 'utf8'))
await db.collection('users').doc(claude).set({ ...profile, createdAt: Date.now() })

const levels = JSON.parse(readFileSync(new URL('./cleaned-levels.json', import.meta.url), 'utf8'))
// Rarer the higher a level is placed, just to have something to draw.
const rarity = (place) =>
  place <= 3 ? 'mythic' : place <= 12 ? 'legendary' : place <= 30 ? 'epic'
    : place <= 60 ? 'rare' : place <= 100 ? 'uncommon' : 'common'

const batch = db.batch()
levels.forEach((level, i) => {
  const id = String(level.levelId)
  batch.set(db.collection('levels').doc(id), { ...level, placement: i + 1, points: 0 })
  // The last few stay without a rarity, like levels staff haven't set up yet.
  if (i < levels.length - 5) {
    batch.set(db.collection('cards').doc(id), { levelId: level.levelId, rarity: rarity(i + 1) })
  }
})
await batch.commit()
console.log(`Įkelta: ${levels.length} lygių, ${USERS.length} paskyros.`)
