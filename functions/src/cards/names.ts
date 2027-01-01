import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { NAMES_MAX, readSignNames } from './design'
import { CARDS_REGION } from './rules'
import { getCaller, refuse, type Caller } from './store'

// Under which other names the LTCL knows a member. The list has only names, so whoever is
// called differently on the site couldn't sign the cards of their own levels. Staff say who is
// who: what members write about themselves (`gdUsername`) proves nothing.
//
//   cardSettings/names   { [uid]: { username, names } }

const namesRef = db.collection('cardSettings').doc('names')

// Every name a member goes by.
export async function namesOf(caller: Pick<Caller, 'uid' | 'username'>): Promise<string[]> {
  const linked = readSignNames((await namesRef.get()).data())
  return [caller.username, ...(linked[caller.uid]?.names ?? [])]
}

/**
 * Give a member a name of the LTCL, or take it away with `remove` (card staff).
 *
 * Client: httpsCallable(cardFunctions, 'setCardName')({ username, name, remove? })
 */
export const setCardName = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  if (!caller.isStaff) throw new HttpsError('permission-denied', 'staff-only')
  const { username, name, uid: known, remove } = request.data ?? {}
  if (typeof name !== 'string' || !name.trim() || name.length > 60) throw new HttpsError('invalid-argument', 'bad-name')
  const same = (n: string) => n.toLowerCase() === name.trim().toLowerCase()

  let uid = ''
  let handle = ''
  if (remove) {
    if (typeof known !== 'string' || !known) throw new HttpsError('invalid-argument', 'no-player')
    uid = known
  } else {
    if (typeof username !== 'string' || !username.trim() || username.length > 60) throw new HttpsError('invalid-argument', 'no-player')
    const typed = username.trim().replace(/^@/, '')
    const found = await db.collection('users').where('username', 'in', [...new Set([typed, typed.toLowerCase()])]).limit(2).get()
    if (found.size !== 1) throw refuse('no-user')
    uid = found.docs[0].id
    handle = String(found.docs[0].data().username)
  }
  await db.runTransaction(async (tx) => {
    const linked = readSignNames((await tx.get(namesRef)).data())
    const names = linked[uid]?.names ?? []
    if (remove) {
      const left = names.filter((n) => !same(n))
      tx.set(namesRef, { [uid]: left.length ? { ...linked[uid], names: left } : FieldValue.delete() }, { merge: true })
      return
    }
    if (Object.values(linked).some((l) => l.names.some(same))) throw refuse('name-taken')
    if (names.length >= NAMES_MAX) throw refuse('too-many-names')
    tx.set(namesRef, { [uid]: { username: handle, names: [...names, name.trim()] } }, { merge: true })
  })
  return { ok: true }
})

// When two accounts are merged: the names of one become the other's.
export async function moveCardNames(fromUid: string, toUid: string, toName: string): Promise<void> {
  await db.runTransaction(async (tx) => {
    const linked = readSignNames((await tx.get(namesRef)).data())
    if (!linked[fromUid]) return
    tx.set(namesRef, {
      [fromUid]: FieldValue.delete(),
      [toUid]: { username: toName, names: [...(linked[toUid]?.names ?? []), ...linked[fromUid].names] },
    }, { merge: true })
  })
}
