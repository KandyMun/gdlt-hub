#!/usr/bin/env node
/**
 * After a spam attack: lists the notifications that claim a comment nobody wrote, everything the
 * named account posted and its open trade offers, and deletes them. The account is banned and its
 * sign-in switched off, and its bio, picture and links are emptied. Its cards are left alone.
 *
 * Usage:
 *   node scripts/clean-spam.mjs <uid> [since]          show what would change
 *   node scripts/clean-spam.mjs <uid> [since] --run    do it
 *
 * `since` is when the attack started, like 2026-12-31T21:00Z. Without it, all notifications are checked.
 */

import admin from 'firebase-admin'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
const run = process.argv.includes('--run')
const [uid, since] = process.argv.slice(2).filter((a) => a !== '--run')
const from = since ? Date.parse(since) : 0
if (!uid || Number.isNaN(from)) {
  console.error('Naudojimas: node scripts/clean-spam.mjs <uid> [nuo kada, pvz. 2026-12-31T21:00Z] [--run]')
  process.exit(1)
}

if (process.env.FIRESTORE_EMULATOR_HOST) {
  admin.initializeApp({ projectId: 'demo-gdlt-hub' })
} else {
  const key = JSON.parse(readFileSync(resolve(here, 'serviceAccountKey.json'), 'utf8'))
  admin.initializeApp({ credential: admin.credential.cert(key) })
}
const db = admin.firestore()

const user = await db.collection('users').doc(uid).get()
if (!user.exists) {
  console.error('Tokios paskyros nėra.')
  process.exit(1)
}
const { username, roles = [] } = user.data()
if (roles.length) {
  console.error(`${username} turi pareigų (${roles.join(', ')}), todėl nieko nedarau.`)
  process.exit(1)
}

const posts = await db.collection('posts').get()
// Also those left behind under posts that are already deleted.
const comments = (await db.collectionGroup('comments').get()).docs

const itsPosts = posts.docs.filter((p) => p.data().authorId === uid)
const gone = new Set(itsPosts.map((p) => p.id))
const kept = new Set(posts.docs.map((p) => p.id).filter((id) => !gone.has(id)))
// It also wrote comments in other members' names, so everything under its posts goes, and since
// `since` everything under posts that no longer exist.
const itsComments = comments.filter((c) => {
  const post = c.ref.parent.parent.id
  return c.data().authorId === uid || gone.has(post) || (from && !kept.has(post) && c.createTime.toMillis() >= from)
})
const itsPaths = new Set(itsComments.map((c) => c.ref.path))

// A real notification has a comment by the same name under the same post. The comment may have been
// edited or deleted since, so before deleting anything look through the list this prints.
const written = new Set(comments.filter((c) => !itsPaths.has(c.ref.path)).map((c) => `${c.ref.parent.parent.id}/${c.data().authorUsername}`))
const spam = (await db.collection('notifications').get()).docs.filter((d) => {
  const n = d.data()
  if (typeof n.commenterUsername !== 'string') return true // breaks the page that shows it
  if (d.createTime.toMillis() < from || String(n.type).startsWith('card-trade-')) return n.commenterUsername === username
  return n.commenterUsername === username || !written.has(`${n.postId}/${n.commenterUsername}`)
})
const names = {}
for (const d of spam) (names[d.data().commenterUsername] ??= []).push(d)
console.log(`Pranešimai: ${spam.length}`)
for (const [name, list] of Object.entries(names)) {
  const to = new Set(list.map((d) => d.data().userId)).size
  console.log(`  ${name}: ${list.length}, gavėjų ${to}, pvz. ${JSON.stringify(list[0].data().commentPreview ?? '').slice(0, 100)}`)
}

// Counts under other people's posts that won't match the comments that stay.
const wrongCounts = posts.docs.filter((p) => !gone.has(p.id)).flatMap((p) => {
  const left = comments.filter((c) => c.ref.parent.parent.id === p.id && c.data().authorId !== uid).length
  return left === (p.data().commentCount ?? 0) ? [] : [{ ref: p.ref, left }]
})
const offers = (await db.collection('cardTrades').where('fromUid', '==', uid).where('status', '==', 'pending').get()).docs
console.log(`Įrašai: ${itsPosts.length}, komentarai: ${itsComments.length}, laukiantys mainų pasiūlymai: ${offers.length}, taisytini komentarų skaičiai: ${wrongCounts.length}`)
console.log(`Paskyra: ${username}, aprašymas ${String(user.data().about ?? '').length} simbolių, ${user.data().banned ? 'užblokuota' : 'neužblokuota'}`)

if (run) {
  // First the account, so that nothing new appears while the rest is being deleted.
  await user.ref.update({ banned: true, about: '', photoURL: '', customLinks: [], socials: {}, displayName: username })
  try {
    await admin.auth().updateUser(uid, { disabled: true })
    await admin.auth().revokeRefreshTokens(uid)
  } catch (e) {
    // Its sign-in may have been deleted by hand already; the ban keeps it from getting a new one.
    if (e.code !== 'auth/user-not-found') throw e
  }
  const writer = db.bulkWriter()
  for (const d of [...spam, ...itsComments, ...itsPosts]) writer.delete(d.ref)
  for (const d of offers) writer.update(d.ref, { status: 'cancelled', resolvedAt: Date.now() })
  for (const { ref, left } of wrongCounts) writer.update(ref, { commentCount: left })
  await writer.close()
}

console.log(run ? '\nAtlikta.' : '\nTai tik peržiūra, niekas nepakeista. Kad įvykdytum, pridėk --run.')
process.exit(0)
