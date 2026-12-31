import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { CARDS_REGION, hasSpecialCard } from './rules'
import { DESIGN_MAX, PICTURES, maySign, readAutograph, readDesign, readPictures } from './design'
import { namesOf } from './names'
import { cardRef, getCaller, refuse } from './store'

// The workshop: anyone signed in makes special cards, or pictures for the ordinary cards of a
// level, and staff let them onto the cards everyone sees. A level's creators and verifier can
// also put their autographs on its cards.
//
//   cardDesigns/{id}         what makers work on: drafts, sent in, returned and approved
//   cardSpecials/{levelId}   the approved design of a level, a copy that its maker can't change
//   cards/{levelId}.special  says that there is one, so that packs can hold the card
//   cards/{levelId}.pictures whose approved picture each kind of ordinary card shows
//   cards/{levelId}.autographs approved autographs (autographs.ts)

const DESIGNS_MAX = 30 // per person
const designs = db.collection('cardDesigns')
const specialRef = (levelId: number) => db.collection('cardSpecials').doc(String(levelId))

// Only files uploaded to this site: one kept elsewhere could be swapped after the approval.
// Files in card-media can't be replaced (storage.rules).
const PROJECT = process.env.GCLOUD_PROJECT ?? ''
const UPLOADED = new RegExp(
  `^https://firebasestorage\\.googleapis\\.com/v0/b/${PROJECT}\\.(firebasestorage\\.app|appspot\\.com)/o/card-media%2F[^/?#\\s]+\\?[\\w=&-]+$`,
)
const isUploaded = (address: string) => UPLOADED.test(address)
  || (process.env.FUNCTIONS_EMULATOR === 'true' && /^http:\/\/127\.0\.0\.1:9199\/v0\/b\/[^/]+\/o\/card-media%2F\S+$/.test(address))

const KINDS = ['design', 'pictures', 'autograph'] // of works, by the field each one is saved in

const readId = (v: unknown): string => {
  if (typeof v !== 'string' || !/^\w{10,40}$/.test(v)) throw new HttpsError('invalid-argument', 'no-design')
  return v
}

/**
 * Save a design, a new one when there is no id. `submit` also sends it to staff. Saving one
 * that was sent in takes it back; a design already in packs stays there as it was approved.
 * With `pictures` in place of `design` it is a set of pictures for the ordinary cards, with
 * `autograph` an autograph, which can't be changed once it is approved.
 *
 * Client: httpsCallable(cardFunctions, 'saveCardDesign')({ id?, levelId, design | pictures | autograph, submit? })
 */
export const saveCardDesign = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  const { id, levelId, submit } = request.data ?? {}
  if (!Number.isSafeInteger(levelId) || levelId <= 0) throw new HttpsError('invalid-argument', 'bad-cards')
  let made: Record<string, unknown>
  let empty: string | false // what to say when there is nothing to approve
  const autograph = request.data?.autograph === undefined ? null : readAutograph(request.data.autograph, isUploaded)
  if (request.data?.autograph !== undefined) {
    if (!autograph) throw new HttpsError('invalid-argument', 'bad-design')
    made = { autograph }
    empty = !autograph.mark && 'no-autograph'
  } else if (request.data?.pictures !== undefined) {
    const pictures = readPictures(request.data.pictures, isUploaded)
    if (!pictures) throw new HttpsError('invalid-argument', 'bad-design')
    made = { pictures }
    empty = !pictures.image && !pictures.imageFull && 'no-pictures'
  } else {
    const design = readDesign(request.data?.design, isUploaded)
    const json = JSON.stringify(design)
    if (!design || json.length > DESIGN_MAX) throw new HttpsError('invalid-argument', 'bad-design')
    made = { design: json }
    empty = design.layers.every((l) => l.hidden) && 'empty-design'
  }
  if (submit && empty) throw refuse(empty)

  const names = autograph ? await namesOf(caller) : []
  const now = Date.now()
  const ref = id === undefined ? designs.doc() : designs.doc(readId(id))
  const status = submit ? 'submitted' : 'draft'
  await db.runTransaction(async (tx) => {
    const [old, level, mine, card] = await Promise.all([
      tx.get(ref),
      tx.get(db.collection('levels').doc(String(levelId))),
      id === undefined ? tx.get(designs.where('authorUid', '==', caller.uid).select().limit(DESIGNS_MAX)) : null,
      autograph ? tx.get(cardRef(levelId)) : null,
    ])
    if (id !== undefined) {
      if (!old.exists) throw refuse('no-design')
      if (old.data()?.authorUid !== caller.uid) throw new HttpsError('permission-denied', 'not-yours')
      if (KINDS.some((kind) => !old.data()?.[kind] !== !made[kind])) throw new HttpsError('invalid-argument', 'bad-design')
    }
    if (!level.exists) throw refuse('no-level')
    if (mine && mine.size >= DESIGNS_MAX) throw refuse('too-many-designs')
    if (autograph) {
      if (!maySign(level.data()!, names)) throw refuse('not-your-level')
      if (old.data()?.status === 'approved' || card?.data()?.autographs?.[ref.id]) throw refuse('autograph-final')
      if (submit && autograph.type === 'special' && !hasSpecialCard(card?.data() ?? {})) throw refuse('no-special')
    }
    tx.set(ref, {
      authorUid: caller.uid,
      authorName: caller.username,
      levelId,
      ...made,
      status,
      note: submit ? null : old.data()?.note ?? null,
      createdAt: old.data()?.createdAt ?? now,
      updatedAt: now,
    })
  })
  return { id: ref.id, updatedAt: now, status }
})

/**
 * Staff answer a design that was sent in, or take an approved one out of packs. `updatedAt`
 * is the version they looked at: if it changed meanwhile, they have to look again.
 *
 * Client: httpsCallable(cardFunctions, 'reviewCardDesign')({ id, updatedAt, answer, note? })
 *   with answer 'approve', 'return' or 'withdraw'
 */
export const reviewCardDesign = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  if (!caller.isStaff) throw new HttpsError('permission-denied', 'staff-only')
  const { updatedAt, answer } = request.data ?? {}
  const note = typeof request.data?.note === 'string' ? request.data.note.trim().slice(0, 500) || null : null
  const ref = designs.doc(readId(request.data?.id))
  if (!['approve', 'return', 'withdraw'].includes(answer)) throw new HttpsError('invalid-argument', 'bad-answer')

  await db.runTransaction(async (tx) => {
    const found = await tx.get(ref)
    const d = found.data()
    if (!d) throw refuse('no-design')
    const card = await tx.get(cardRef(d.levelId))
    if (answer === 'withdraw') {
      const data = card.data()
      const signed = data?.autographs?.[ref.id]
      const shown = PICTURES.filter((p) => data?.pictures?.[p]?.designId === ref.id)
      if (signed?.open) {
        // The cards that have it already keep it, so then it can't be changed or approved again.
        const none = signed.given === 0
        tx.set(cardRef(d.levelId), { autographs: { [ref.id]: none ? FieldValue.delete() : { open: false } } }, { merge: true })
        tx.update(ref, { note, reviewedBy: caller.uid, ...(none && { status: 'returned' }) })
        return
      } else if (data?.special?.designId === ref.id) {
        tx.set(cardRef(d.levelId), { special: null }, { merge: true })
        tx.delete(specialRef(d.levelId))
      } else if (shown.length) {
        const none = Object.fromEntries(shown.map((p) => [p, null]))
        tx.set(cardRef(d.levelId), { ...none, pictures: none }, { merge: true })
      } else {
        throw refuse('design-changed')
      }
      if (d.status === 'approved') tx.update(ref, { status: 'returned', note, reviewedBy: caller.uid })
      return
    }
    if (d.status !== 'submitted' || d.updatedAt !== updatedAt) throw refuse('design-changed')
    // What staff make goes the same way as anyone else's: somebody else has to approve it.
    if (answer === 'approve' && d.authorUid === caller.uid) throw refuse('own-design')
    tx.update(ref, { status: answer === 'approve' ? 'approved' : 'returned', note, reviewedBy: caller.uid })
    if (answer === 'approve') {
      const by = { designId: ref.id, authorName: d.authorName }
      if (d.autograph) {
        if (d.autograph.type === 'special' && !hasSpecialCard(card.data() ?? {})) throw refuse('no-special')
        tx.set(cardRef(d.levelId), {
          levelId: d.levelId, autographs: { [ref.id]: { ...d.autograph, by: d.authorName, given: 0, open: true } },
        }, { merge: true })
      } else if (d.pictures) {
        // One that wasn't uploaded leaves the card's present picture, maybe someone else's.
        const given = PICTURES.filter((p) => d.pictures[p])
        tx.set(cardRef(d.levelId), {
          levelId: d.levelId,
          ...Object.fromEntries(given.map((p) => [p, d.pictures[p]])),
          pictures: Object.fromEntries(given.map((p) => [p, by])),
        }, { merge: true })
      } else {
        tx.set(cardRef(d.levelId), { levelId: d.levelId, special: by }, { merge: true })
        tx.set(specialRef(d.levelId), { ...by, design: d.design, at: Date.now() })
      }
    }
  })
  return { ok: true }
})

/**
 * Delete a design: its maker or staff. One that is in packs has to be taken out first.
 *
 * Client: httpsCallable(cardFunctions, 'deleteCardDesign')({ id })
 */
export const deleteCardDesign = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  const ref = designs.doc(readId(request.data?.id))
  await db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data()
    if (!d) return
    if (d.authorUid !== caller.uid && !caller.isStaff) throw new HttpsError('permission-denied', 'not-yours')
    const card = (await tx.get(cardRef(d.levelId))).data()
    if (card?.autographs?.[ref.id]) throw refuse('design-used')
    if ([card?.special, ...PICTURES.map((p) => card?.pictures?.[p])].some((used) => used?.designId === ref.id)) throw refuse('design-used')
    tx.delete(ref)
  })
  return { ok: true }
})

// When two accounts are merged: the designs of one become the other's.
export async function moveCardDesigns(fromUid: string, toUid: string, toName: string): Promise<void> {
  const found = await designs.where('authorUid', '==', fromUid).select().get()
  const batch = db.batch()
  for (const d of found.docs) batch.update(d.ref, { authorUid: toUid, authorName: toName })
  await batch.commit()
}
