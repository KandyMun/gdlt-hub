import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { CARDS_REGION, hasSpecialCard } from './rules'
import { DESIGN_MAX, PICTURES, RUN_MAX, maySign, readAutograph, readDesign, readPictures, type Light } from './design'
import { namesOf } from './names'
import { cardRef, getCaller, refuse, type Caller } from './store'

// The workshop: anyone signed in makes special cards, or pictures for the ordinary cards of a
// level, and staff let them onto the cards everyone sees. A level's creators and verifier can
// also put their autographs on its cards. Its maker can let others work on a special card or an
// autograph too: they save and send it in like the maker, and are named on the card.
//
//   cardDesigns/{id}         what makers work on: drafts, sent in, returned and approved
//   cardSpecials/{levelId}   the approved design of a level, a copy that its maker can't change
//   cards/{levelId}.special  says that there is one, so that packs can hold the card
//   cards/{levelId}.pictures whose approved picture each kind of ordinary card shows
//   cards/{levelId}.autographs approved autographs (autographs.ts)

const DESIGNS_MAX = 30 // per person
const PEOPLE_MAX = 10 // who work on one design, besides its maker
const designs = db.collection('cardDesigns')
const specialRef = (levelId: number) => db.collection('cardSpecials').doc(String(levelId))

// Only files uploaded to this site: one kept elsewhere could be swapped after the approval.
// Files in card-media can't be replaced (storage.rules).
const PROJECT = process.env.GCLOUD_PROJECT ?? ''
const UPLOADED = new RegExp(
  `^https://firebasestorage\\.googleapis\\.com/v0/b/${PROJECT}\\.(firebasestorage\\.app|appspot\\.com)/o/card-media%2F[^/?#\\s]+\\?[\\w=&-]+$`,
)
export const isUploaded = (address: string) => UPLOADED.test(address)
  || (process.env.FUNCTIONS_EMULATOR === 'true' && /^http:\/\/127\.0\.0\.1:9199\/v0\/b\/[^/]+\/o\/card-media%2F\S+$/.test(address))

const KINDS = ['design', 'pictures', 'autograph'] // of works, by the field each one is saved in

const readId = (v: unknown): string => {
  if (typeof v !== 'string' || !/^\w{10,40}$/.test(v)) throw new HttpsError('invalid-argument', 'no-design')
  return v
}

// Who else works on a design. `peopleUids` is the same, in a form that can be searched.
interface Person { uid: string; username: string }
type Saved = FirebaseFirestore.DocumentData | undefined
const peopleOf = (d: Saved): Person[] => d?.people ?? []
const setPeople = (people: Person[]) => ({ people, peopleUids: people.map((p) => p.uid) })
const worksOn = (d: Saved, caller: Caller) => d?.authorUid === caller.uid || peopleOf(d).some((p) => p.uid === caller.uid)
const othersOf = (d: Saved) => peopleOf(d).map((p) => p.username) // as they are named on the card
const lightOf = (d: Saved): Light[] => d?.light ?? [] // lighter versions of its videos (lighten.ts)
const inviteRef = (id: string, uid: string) => db.collection('notifications').doc(`design-${id}-${uid}`)

/**
 * Save a design, a new one when there is no id. `submit` also sends it to staff. Saving one
 * that was sent in takes it back; a design already in packs stays there as it was approved.
 * With `pictures` in place of `design` it is a set of pictures for the ordinary cards, with
 * `autograph` an autograph, which can't be changed once it is approved.
 *
 * `base` is the version the changes were made to (`updatedAt`). If somebody else has saved since,
 * nothing is saved: the site puts the two together and tries again (special/together.ts).
 *
 * Client: httpsCallable(cardFunctions, 'saveCardDesign')({ id?, levelId, design | pictures | autograph, submit?, base? })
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

  const { base } = request.data
  let now = Date.now()
  const ref = id === undefined ? designs.doc() : designs.doc(readId(id))
  const status = submit ? 'submitted' : 'draft'
  await db.runTransaction(async (tx) => {
    const [old, level, mine, card] = await Promise.all([
      tx.get(ref),
      tx.get(db.collection('levels').doc(String(levelId))),
      id === undefined ? tx.get(designs.where('authorUid', '==', caller.uid).select().limit(DESIGNS_MAX)) : null,
      tx.get(cardRef(levelId)),
    ])
    if (id !== undefined) {
      if (!old.exists) throw refuse('no-design')
      if (!worksOn(old.data(), caller)) throw new HttpsError('permission-denied', 'not-yours')
      if (KINDS.some((kind) => !old.data()?.[kind] !== !made[kind])) throw new HttpsError('invalid-argument', 'bad-design')
      if (base !== undefined && old.data()?.updatedAt !== base) throw refuse('design-changed')
    }
    now = Math.max(Date.now(), (old.data()?.updatedAt ?? 0) + 1)
    const author = id === undefined || old.data()?.authorUid === caller.uid ? caller
      : { uid: old.data()!.authorUid as string, username: old.data()!.authorName as string }
    const info = level.data() ?? card.data()?.custom // or one that staff added
    if (!info) throw refuse('no-level')
    if (mine && mine.size >= DESIGNS_MAX) throw refuse('too-many-designs')
    if (autograph) {
      if (!maySign(info, await namesOf(author))) throw refuse('not-your-level')
      if (old.data()?.status === 'approved' || card.data()?.autographs?.[ref.id]) throw refuse('autograph-final')
      if (submit && autograph.type === 'special' && !hasSpecialCard(card.data() ?? {})) throw refuse('no-special')
    }
    tx.set(ref, {
      authorUid: author.uid,
      authorName: author.username,
      ...setPeople(peopleOf(old.data())),
      savedBy: caller.username,
      approvedBy: old.data()?.approvedBy ?? null, // of the version in packs
      levelId,
      ...made,
      light: lightOf(old.data()).filter((l) => typeof made.design === 'string' && made.design.includes(l.src)),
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
    if (answer === 'approve' && worksOn(d, caller)) throw refuse('own-design')
    tx.update(ref, {
      status: answer === 'approve' ? 'approved' : 'returned', note, reviewedBy: caller.uid,
      ...(answer === 'approve' && { approvedBy: { uid: caller.uid, username: caller.username } }),
    })
    if (answer === 'approve') {
      const by = { designId: ref.id, authorName: d.authorName, others: othersOf(d) }
      if (d.autograph) {
        if (d.autograph.type === 'special' && !hasSpecialCard(card.data() ?? {})) throw refuse('no-special')
        tx.set(cardRef(d.levelId), {
          levelId: d.levelId, autographs: { [ref.id]: { ...d.autograph, run: Math.min(d.autograph.run, RUN_MAX), by: d.authorName, others: othersOf(d), given: 0, open: true } },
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
        tx.set(specialRef(d.levelId), { ...by, design: d.design, light: lightOf(d), at: Date.now() })
      }
    }
  })
  return { ok: true }
})

/**
 * Let somebody else work on a special card or an autograph, or take them off it: its maker or
 * staff. Anyone can take themselves off. The names on a card that is in packs already change only
 * when staff do this, or when the design is approved again.
 *
 * Client: httpsCallable(cardFunctions, 'shareCardDesign')({ id, add: uid } | { id, remove: uid })
 */
export const shareCardDesign = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  const ref = designs.doc(readId(request.data?.id))
  const { add, remove } = request.data ?? {}
  const uid = add ?? remove
  if (typeof uid !== 'string' || !/^[^/]{1,128}$/.test(uid) || (add && remove)) throw new HttpsError('invalid-argument', 'no-player')

  await db.runTransaction(async (tx) => {
    const [found, user] = await tx.getAll(ref, db.collection('users').doc(uid))
    const d = found.data()
    if (!d) throw refuse('no-design')
    if (d.pictures) throw new HttpsError('invalid-argument', 'bad-design')
    const [card, level] = await tx.getAll(cardRef(d.levelId), db.collection('levels').doc(String(d.levelId)))
    const leaves = remove === caller.uid && worksOn(d, caller)
    if (d.authorUid !== caller.uid && !caller.isStaff && !leaves) throw new HttpsError('permission-denied', 'not-yours')
    const signed = card.data()?.autographs?.[ref.id]
    if (signed && !caller.isStaff) throw refuse('people-final')

    const before = peopleOf(d)
    const others = before.filter((p) => p.uid !== uid)
    if (add) {
      if (!user.exists || user.data()?.banned) throw refuse('no-user')
      if (uid === d.authorUid || others.length < before.length) return
      if (others.length >= PEOPLE_MAX) throw refuse('too-many-people')
      others.push({ uid, username: String(user.data()?.username) })
      // By the design and the person, so that adding them over and over sends one.
      if (uid !== caller.uid && !user.data()?.bot) {
        tx.set(inviteRef(ref.id, uid), {
          userId: uid, type: 'card-design-shared', commenterUsername: caller.username,
          postId: ref.id, postTitle: String(level.data()?.name ?? card.data()?.custom?.name ?? d.levelId), commentPreview: '',
          createdAt: Date.now(), read: false,
        })
      }
    } else {
      if (others.length === before.length) return
      tx.delete(inviteRef(ref.id, uid))
    }
    // Staff who have it open look again at who made it.
    tx.update(ref, { ...setPeople(others), updatedAt: Math.max(Date.now(), d.updatedAt + 1) })
    if (!caller.isStaff) return
    const names = { others: others.map((p) => p.username) }
    if (signed) tx.set(cardRef(d.levelId), { autographs: { [ref.id]: names } }, { merge: true })
    else if (card.data()?.special?.designId === ref.id) {
      tx.set(cardRef(d.levelId), { special: names }, { merge: true })
      tx.set(specialRef(d.levelId), names, { merge: true })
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

  // Also where either of them works on somebody's design, and never one person twice.
  for (const uid of [fromUid, toUid]) {
    const shared = await designs.where('peopleUids', 'array-contains', uid).select().get()
    for (const { ref } of shared.docs) {
      await db.runTransaction(async (tx) => {
        const d = (await tx.get(ref)).data()
        if (!d) return
        const people = peopleOf(d).map((p) => (p.uid === fromUid ? { uid: toUid, username: toName } : p))
        tx.update(ref, setPeople(people.filter((p, i) => p.uid !== d.authorUid && people.findIndex((q) => q.uid === p.uid) === i)))
      })
    }
  }
}
