#!/usr/bin/env node
/**
 * One-time: a member called Claude, so that it can be named among the makers of a special card or
 * an autograph (scripts/claude-account.json). Nobody can sign in to it: accounts are signed in to
 * by their Discord id, and this isn't one. Discord names have no hyphens, so nobody can come with
 * the same name either. Running it again changes nothing.
 *
 * Usage:
 *   node scripts/add-claude.mjs          show what would be added
 *   node scripts/add-claude.mjs --run    do it
 */

import admin from 'firebase-admin'
import { readFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const here = dirname(fileURLToPath(import.meta.url))
const read = (file) => JSON.parse(readFileSync(resolve(here, file), 'utf8'))

if (process.env.FIRESTORE_EMULATOR_HOST) {
  admin.initializeApp({ projectId: 'demo-gdlt-hub' })
} else {
  admin.initializeApp({ credential: admin.credential.cert(read('serviceAccountKey.json')) })
}
const users = admin.firestore().collection('users')

const { uid, ...profile } = read('claude-account.json')
const same = await users.where('username', '==', profile.username).get()
if ((await users.doc(uid).get()).exists || !same.empty) {
  console.log('Tokia paskyra jau yra, nieko nekeičiu.')
} else if (!process.argv.includes('--run')) {
  console.log(`Būtų pridėta paskyra „${profile.displayName}“ (@${profile.username}). Kad pridėtum: node scripts/add-claude.mjs --run`)
} else {
  await users.doc(uid).create({ ...profile, createdAt: Date.now() })
  console.log(`Pridėta paskyra „${profile.displayName}“ (@${profile.username}).`)
}
process.exit(0)
