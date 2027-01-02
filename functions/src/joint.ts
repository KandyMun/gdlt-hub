import type { DocumentData, Transaction } from 'firebase-admin/firestore'
import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { db } from './firebase'
import { CARDS_REGION } from './cards/rules'

// Nearly every page needs all the levels and all that staff set for their cards, and the database
// counts each document it sends. So both lists are also kept whole, each in one document:
// `joint/{levels|cards}` { list }, where `list` is { [id]: the document } as JSON. The website reads
// those (src/shared/live.ts), and the collections themselves only when there are none. Deleting one
// is harmless: it is made again.

type Name = 'levels' | 'cards'
type All = Record<string, DocumentData>

const jointRef = (name: Name) => db.collection('joint').doc(name)
// ms: one save on the website may change many levels at once. The emulator hands over one change at a time.
const WAIT = process.env.FUNCTIONS_EMULATOR === 'true' ? 0 : 500
const MANY = 50 // changed at once: reading all of them again is simpler
const LARGEST = 900_000 // bytes; a document can't be larger than 1 MiB

function put(tx: Transaction, name: Name, all: All, before?: string): void {
  const list = JSON.stringify(Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b))))
  if (list === before) return // everyone who has the page open would get it again
  if (Buffer.byteLength(list) > LARGEST) tx.delete(jointRef(name))
  else tx.set(jointRef(name), { list })
}

const remake = (name: Name): Promise<All> => db.runTransaction(async (tx) => {
  const [joint, docs] = await Promise.all([tx.get(jointRef(name)), tx.get(db.collection(name))])
  const all = Object.fromEntries(docs.docs.map((d) => [d.id, d.data()]))
  put(tx, name, all, joint.data()?.list)
  return all
})

// Takes the documents as they are now, not as they were in the event: those may come in any order.
async function renew(name: Name, ids: string[]): Promise<void> {
  const known = ids.length <= MANY && await db.runTransaction(async (tx) => {
    const [joint, ...docs] = await tx.getAll(jointRef(name), ...ids.map((id) => db.collection(name).doc(id)))
    if (!joint.exists) return false
    const all = JSON.parse(joint.data()!.list) as All
    for (const d of docs) {
      if (d.exists) all[d.id] = d.data()!
      else delete all[d.id]
    }
    put(tx, name, all, joint.data()!.list)
    return true
  })
  if (!known) await remake(name)
}

const waiting = new Map<Name, { ids: Set<string>; done: Promise<void> }>()
function changed(name: Name, id: string): Promise<void> {
  let batch = waiting.get(name)
  if (!batch) {
    const ids = new Set<string>()
    const done = new Promise((r) => setTimeout(r, WAIT)).then(() => {
      waiting.delete(name)
      return renew(name, [...ids])
    })
    waiting.set(name, batch = { ids, done })
  }
  batch.ids.add(id)
  return batch.done
}

// One server for each list, so that changes made together are written together.
const options = { region: CARDS_REGION, maxInstances: 1, retry: true }
export const joinLevels = onDocumentWritten({ ...options, document: 'levels/{id}' }, (e) => changed('levels', e.params.id))
export const joinCards = onDocumentWritten({ ...options, document: 'cards/{id}' }, (e) => changed('cards', e.params.id))

// In case a change was ever missed.
export const remakeJoint = onSchedule({ region: CARDS_REGION, schedule: '0 5 * * *', timeZone: 'Europe/Vilnius' }, async () => {
  await remake('levels')
  await remake('cards')
})

// The whole list, by id.
export async function jointOf(name: Name): Promise<Map<string, DocumentData>> {
  const list = (await jointRef(name).get()).data()?.list
  return new Map(Object.entries(list ? JSON.parse(list) as All : await remake(name)))
}
