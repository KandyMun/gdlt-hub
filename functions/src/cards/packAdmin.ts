import { FieldPath, type Transaction } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { BOOSTS_MAX, readEvent } from './boosts'
import { CATEGORIES_MAX, LTCL, PACKS_MAX, readCategory, readPack, readPacks, type CardPacks } from './packRules'
import { CARDS_REGION, readSettings } from './rules'
import { cardRef, getCaller, packsRef, refuse, settingsRef } from './store'

// What staff do with packs, events (boosts.ts) and categories (packRules.ts), and taking away levels they added.

export async function loadPacks(tx: Transaction): Promise<CardPacks> {
  const [settings, packs] = await tx.getAll(settingsRef, packsRef)
  return readPacks(packs.data(), readSettings(settings.data()).packPrice)
}

const newId = () => db.collection('cardSettings').doc().id.toLowerCase().slice(0, 12)

// Replaces the one with the same id, or adds it at the end.
function put<T extends { id: string }>(all: T[], one: T): T[] {
  return all.some((x) => x.id === one.id) ? all.map((x) => (x.id === one.id ? one : x)) : [...all, one]
}

/**
 * Make or change a pack (card staff; moderators change only those they made), take one away, or put
 * them in another order (site administrators).
 *
 * Client: httpsCallable(cardFunctions, 'saveCardPack')({ pack } | { remove: id } | { order: ids })
 *   where a pack without an id is a new one
 */
export const saveCardPack = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  const { pack: sent, remove, order } = request.data ?? {}
  if (!caller.isStaff) throw new HttpsError('permission-denied', 'staff-only')
  if (!sent && !caller.isAdmin) throw new HttpsError('permission-denied', 'admin-only')
  const pack = sent && readPack({ ...sent, id: sent.id ?? newId() })
  if (!pack && typeof remove !== 'string' && !Array.isArray(order)) throw new HttpsError('invalid-argument', 'bad-pack')
  if (remove === LTCL) throw refuse('pack-stays')

  await db.runTransaction(async (tx) => {
    const all = await loadPacks(tx)
    if (pack) {
      const old = sent.id != null ? all.packs.find((p) => p.id === pack.id) : undefined
      if (sent.id != null && !old) throw refuse('no-pack') // somebody else took it away meanwhile
      if (old && old.by !== caller.uid && !caller.isAdmin) throw new HttpsError('permission-denied', 'not-your-pack')
      // Who made it is never taken from what was sent.
      const by = old ? old.by : caller.uid
      if (by) pack.by = by
      else delete pack.by
      all.packs = put(all.packs, pack)
      if (all.packs.length > PACKS_MAX) throw refuse('too-many-packs')
    } else if (remove) {
      all.packs = all.packs.filter((p) => p.id !== remove)
    } else {
      const place = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length)
      all.packs.sort((a, b) => place(a.id) - place(b.id))
    }
    tx.set(packsRef, all)
  })
  return { id: pack?.id ?? null }
})

/**
 * Plan or start an event for everybody (boosts.ts), or end one (site administrators).
 *
 * Client: httpsCallable(cardFunctions, 'saveCardBoost')({ event } | { remove: id }), where the event has no id yet
 */
export const saveCardBoost = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  if (!caller.isAdmin) throw new HttpsError('permission-denied', 'admin-only')
  const { event: sent, remove } = request.data ?? {}
  const event = sent && readEvent({ ...sent, id: newId() })
  if (!event && typeof remove !== 'string') throw new HttpsError('invalid-argument', 'bad-boost')

  const now = Date.now()
  if (event && event.until <= now) throw refuse('event-over')
  await db.runTransaction(async (tx) => {
    const all = await loadPacks(tx)
    all.events = all.events.filter((e) => e.until > now && e.id !== remove)
    if (event) all.events.push(event)
    if (all.events.length > BOOSTS_MAX) throw refuse('too-many-boosts')
    tx.set(packsRef, all)
  })
  return { ok: true }
})

/**
 * Make or change a category of cards, or take one away (card staff). Its cards stay, but leave the
 * packs that held the whole category.
 *
 * Client: httpsCallable(cardFunctions, 'saveCardCategory')({ category } | { remove: id })
 */
export const saveCardCategory = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  if (!caller.isStaff) throw new HttpsError('permission-denied', 'staff-only')
  const { category: sent, remove } = request.data ?? {}
  const category = sent && readCategory({ ...sent, id: sent.id ?? newId() })
  if (!category && typeof remove !== 'string') throw new HttpsError('invalid-argument', 'bad-category')

  await db.runTransaction(async (tx) => {
    const all = await loadPacks(tx)
    if (category) {
      if (sent.id != null && !all.categories.some((c) => c.id === category.id)) throw refuse('no-category')
      all.categories = put(all.categories, category)
      if (all.categories.length > CATEGORIES_MAX) throw refuse('too-many-categories')
    } else {
      all.categories = all.categories.filter((c) => c.id !== remove)
      for (const p of all.packs) p.categories = p.categories.filter((id) => id !== remove)
    }
    tx.set(packsRef, all)
  })
  return { id: category?.id ?? null }
})

/**
 * Take away a level that staff added (`custom` in `cards/{levelId}`, see staff.ts). It leaves all packs
 * and categories. If somebody has its cards, they stay, and its name is kept for showing them.
 *
 * Client: httpsCallable(cardFunctions, 'deleteCustomLevel')({ levelId })
 */
export const deleteCustomLevel = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  if (!caller.isStaff) throw new HttpsError('permission-denied', 'staff-only')
  const levelId = request.data?.levelId
  if (!Number.isSafeInteger(levelId) || levelId <= 0) throw new HttpsError('invalid-argument', 'bad-cards')

  await db.runTransaction(async (tx) => {
    const [card, all, owners] = await Promise.all([
      tx.get(cardRef(levelId)),
      loadPacks(tx),
      tx.get(db.collection('cardPlayers').where(new FieldPath('levels', String(levelId)), '>', 0).select().limit(1)),
    ])
    const data = card.data()
    if (!data?.custom) throw refuse('no-level')
    const without = (ids: number[]) => ids.filter((id) => id !== levelId)
    tx.set(packsRef, {
      ...all,
      categories: all.categories.map((c) => ({ ...c, cards: without(c.cards) })),
      packs: all.packs.map((p) => ({ ...p, cards: without(p.cards) })),
    })
    // Works from the workshop also keep it: they show whose they are.
    if (owners.empty && !data.special && !data.pictures && !data.autographs) return void tx.delete(card.ref)
    const { name, publisher } = data.custom
    tx.update(card.ref, { custom: null, lastSeen: { name, publisher, thumbnail: null, youtubeId: null } })
  })
  return { ok: true }
})
