import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db } from '../firebase'
import { CARDS_REGION, isRarity, readSettings } from './rules'
import { loadPacks } from './packAdmin'
import { cardRef, getCaller, packsRef, recount, refuse, settingsRef } from './store'

// What staff can set on a card, with the check for each field. `null` clears a
// field. To let staff edit something new, add it here and in the card editor.
const text = (max: number) => (v: unknown) => typeof v === 'string' && v.trim().length <= max
const link = (v: unknown) => typeof v === 'string' && v.length <= 1000 && /^https?:\/\/\S+$/.test(v)
const FIELDS: Record<string, (v: unknown) => boolean> = {
  rarity: isRarity,
  image: link,
  imageFull: link,
  animation: link,
  songName: text(120),
  description: text(300),
  releaseDate: (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v),
}

// A level that isn't on the LTCL, with what the list would say about it. Null when something is wrong.
function readCustom(raw: unknown) {
  const c = (raw ?? {}) as Record<string, unknown>
  const name = (v: unknown) => (typeof v === 'string' && v.trim().length <= 60 ? v.trim() : null)
  const creators = Array.isArray(c.creators) && c.creators.length <= 50 ? c.creators.map(name) : [null]
  const custom = { name: name(c.name), publisher: name(c.publisher), verifier: name(c.verifier), creators: creators.filter(Boolean), isNong: c.isNong === true }
  return custom.name && custom.publisher !== null && custom.verifier !== null && !creators.includes(null) ? custom : null
}

/**
 * Save card contents and rarities (administrators, list admins and list
 * moderators). Only the fields that are sent change. A new rarity applies to
 * cards drawn from now on; owned cards carry their own rarity.
 *
 * With `custom` a card is of a level that staff added themselves. `added` says that it is a new one,
 * and into which category it goes, if any.
 *
 * Client: httpsCallable(cardFunctions, 'saveCards')({ cards: [{ levelId, rarity, custom?, … }], added?: { category: id | null } })
 */
export const saveCards = onCall({ region: CARDS_REGION }, async (request) => {
  const caller = await getCaller(request)
  if (!caller.isStaff) throw new HttpsError('permission-denied', 'staff-only')
  const list = request.data?.cards
  if (!Array.isArray(list) || list.length === 0 || list.length > 400) {
    throw new HttpsError('invalid-argument', 'bad-cards')
  }

  const patches: Record<string, unknown>[] = []
  for (const item of list as Record<string, unknown>[]) {
    const levelId = item?.levelId
    if (typeof levelId !== 'number' || !Number.isSafeInteger(levelId) || levelId <= 0 || levelId >= 1e12) {
      throw new HttpsError('invalid-argument', 'bad-cards')
    }
    const patch: Record<string, unknown> = { levelId, updatedAt: Date.now(), updatedBy: caller.uid }
    for (const [field, valid] of Object.entries(FIELDS)) {
      const v = item[field]
      if (v === undefined) continue
      if (v !== null && !valid(v)) throw new HttpsError('invalid-argument', `bad-${field}`)
      patch[field] = typeof v === 'string' ? v.trim() || null : v
      // Then it is no longer the one approved in the workshop (designs.ts).
      if (field === 'image' || field === 'imageFull') patch.pictures = { ...(patch.pictures as object), [field]: null }
    }
    if (item.custom !== undefined) {
      patch.custom = readCustom(item.custom)
      if (!patch.custom) throw new HttpsError('invalid-argument', 'bad-level')
    }
    patches.push(patch)
  }

  const { added } = request.data
  await db.runTransaction(async (tx) => {
    for (const { levelId } of patches.filter((p) => p.custom)) {
      const [level, card] = await tx.getAll(db.collection('levels').doc(String(levelId)), cardRef(levelId as number))
      if (level.exists) throw refuse('level-on-list')
      if (!card.data()?.custom !== !!added) throw refuse(added ? 'level-exists' : 'no-level')
    }
    const all = added?.category ? await loadPacks(tx) : null
    if (all) {
      const category = all.categories.find((c) => c.id === added.category)
      if (!category) throw refuse('no-category')
      category.cards = [...new Set([...category.cards, ...patches.map((p) => p.levelId as number)])]
      tx.set(packsRef, all)
    }
    for (const patch of patches) tx.set(cardRef(patch.levelId as number), patch, { merge: true })
  })
  return { saved: list.length }
})

/**
 * Save prices, odds and multipliers (site administrators), then work out every
 * player's points again with the new values.
 *
 * Client: httpsCallable(cardFunctions, 'saveCardSettings')({ settings })
 */
export const saveCardSettings = onCall({ region: CARDS_REGION, timeoutSeconds: 300 }, async (request) => {
  const caller = await getCaller(request)
  if (!caller.isAdmin) throw new HttpsError('permission-denied', 'admin-only')
  const settings = readSettings(request.data?.settings)
  await settingsRef.set(settings)
  const players = await db.collection('cardPlayers').select().get()
  for (let i = 0; i < players.docs.length; i += 10) {
    await Promise.all(players.docs.slice(i, i + 10).map((d) => recount(d.id)))
  }
  return { settings }
})

// ─── Filling in level info ───────────────────────────────────────────────────
// The LTCL doesn't store song names, release dates or descriptions. The
// community-run GD History archive has them, but browsers can't call it.

const HISTORY = 'https://history.geometrydash.eu/api/v1'

interface HistoryRecord {
  description?: string | null
  song?: { song_name?: string | null; artist_name?: string | null } | null
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

/**
 * Look up song name, release date and description for some levels and save the
 * ones that are still empty. Nothing staff typed is ever replaced.
 *
 * Client: httpsCallable(cardFunctions, 'fillCardInfo')({ levelIds }) — up to 10
 */
export const fillCardInfo = onCall({ region: CARDS_REGION, timeoutSeconds: 120 }, async (request) => {
  const caller = await getCaller(request)
  if (!caller.isStaff) throw new HttpsError('permission-denied', 'staff-only')
  const ids = request.data?.levelIds
  if (!Array.isArray(ids) || ids.length > 10 || !ids.every((x) => Number.isSafeInteger(x) && x > 0)) {
    throw new HttpsError('invalid-argument', 'bad-cards')
  }

  const failed: number[] = []
  let filled = 0
  await Promise.all((ids as number[]).map(async (id) => {
    // The archive may know one thing about a level and not the other, so each
    // lookup fails on its own and whatever was found is still saved.
    let missed = false
    const lookUp = (path: string) => getJson(`${HISTORY}/${path}`).catch(() => { missed = true; return {} })
    const [card, level] = await db.getAll(cardRef(id), db.collection('levels').doc(String(id)))
    const have = card.data() ?? {}
    const patch: Record<string, string> = {}

    if (!have.songName || !have.description) {
      const info = (await lookUp(`level/${id}/`)) as { records?: HistoryRecord[] }
      const records = [...(info.records ?? [])].reverse()
      const description = records.find((r) => r.description?.trim())?.description?.trim()
      const song = records.find((r) => r.song?.song_name)?.song
      if (!have.description && description) patch.description = description.slice(0, 300)
      // A NONG level plays a different song than the one the game lists.
      if (!have.songName && song?.song_name && !(level.data() ?? have.custom)?.isNong) {
        patch.songName = [song.artist_name, song.song_name].filter(Boolean).join(' - ').slice(0, 120)
      }
    }
    if (!have.releaseDate) {
      const date = (await lookUp(`date/level/${id}/`)) as { approx?: { estimation?: string } }
      const day = date.approx?.estimation?.slice(0, 10)
      if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) patch.releaseDate = day
    }

    if (Object.keys(patch).length) {
      await cardRef(id).set({ levelId: id, ...patch }, { merge: true })
      filled++
    }
    if (missed) failed.push(id)
  }))
  return { filled, failed }
})
