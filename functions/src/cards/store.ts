import { randomInt } from 'crypto'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import type { Transaction, DocumentReference } from 'firebase-admin/firestore'
import { db, SUPER_ADMIN_UID } from '../firebase'
import { BOOSTS_MAX, readBoosts, type Boost } from './boosts'
import {
  RARITIES, parseCardKey, readSettings, refill, stackPoints,
  type CardId, type CardSettings, type Copy, type CopyRef, type Signed,
} from './rules'

// Where the card game keeps its data. Players can read all of this, but only
// these functions can write it (see "LTCL cards" in firestore.rules).
//
//   cards/{levelId}                   what staff set: rarity, picture, texts; and what they
//                                     approved (designs.ts), also autographs (autographs.ts);
//                                     `custom`: the level itself, when it isn't on the LTCL (staff.ts)
//   cardSettings/main                 prices, odds, multipliers
//   cardSettings/packs                the packs, their prices and contents, events that are on or planned
//                                     (boosts.ts), and categories of cards (packRules.ts)
//   cardSettings/names                other names members have on the LTCL (names.ts)
//   cardPlayers/{uid}                 currency, points, copies per level, the last drawn cards, their own boosts,
//                                     and which events gave them their gifts
//   cardPlayers/{uid}/stacks/{key}    owned cards; the copies of one card share a
//                                     document and are listed in `copies`
//   cardTrades/{id}                   trade offers
//   joint/levels, joint/cards         all levels and all `cards` whole, each in one document (../joint.ts)
//   cardStats/rarestByTypes           the rarest cards anyone has (rarest.ts); not read directly

export const settingsRef = db.collection('cardSettings').doc('main')
export const packsRef = db.collection('cardSettings').doc('packs')
export const cardRef = (levelId: number) => db.collection('cards').doc(String(levelId))
export const playerRef = (uid: string) => db.collection('cardPlayers').doc(uid)
export const stackRef = (uid: string, key: string) => playerRef(uid).collection('stacks').doc(key)
export const trades = db.collection('cardTrades')

// Refusals are sent as short codes; the website turns them into Lithuanian.
export function refuse(code: string): HttpsError {
  return new HttpsError('failed-precondition', code)
}

// ─── Who is asking ───────────────────────────────────────────────────────────

export interface Caller {
  uid: string
  username: string
  isAdmin: boolean
  isStaff: boolean // may set rarities and card contents
}

const STAFF_ROLES = ['administrator', 'list-admin', 'list-moderator']

// The signed-in caller. Banned accounts are refused, and so is everyone but
// administrators while the site is frozen.
export async function getCaller(request: CallableRequest): Promise<Caller> {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'sign-in')
  const [user, site] = await db.getAll(db.collection('users').doc(uid), db.collection('config').doc('site'))
  if (!user.exists) throw refuse('no-profile')
  if (user.data()?.banned) throw new HttpsError('permission-denied', 'banned')
  const roles: string[] = user.data()?.roles ?? []
  const isAdmin = uid === SUPER_ADMIN_UID || roles.includes('administrator')
  if (site.data()?.frozen && !isAdmin) throw refuse('frozen')
  return {
    uid,
    username: String(user.data()?.username ?? ''),
    isAdmin,
    isStaff: isAdmin || roles.some((r) => STAFF_ROLES.includes(r)),
  }
}

// ─── Single copies ───────────────────────────────────────────────────────────

// 60 random bits, written without the letters that look like digits. With a
// million cards the chance that any two match is below one in a million.
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const COPY_ID = new RegExp(`^[${LETTERS}]{4}-[${LETTERS}]{4}-[${LETTERS}]{4}$`)

export function newCopyId(): string {
  const part = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
  return `${part()}-${part()}-${part()}`
}

// A list of copies, as sent by the website. The same copy can't be sent twice.
export function readCopies(raw: unknown, max: number): CopyRef[] {
  const bad = new HttpsError('invalid-argument', 'bad-cards')
  if (!Array.isArray(raw) || raw.length > max) throw bad
  const seen = new Set<string>()
  return raw.map((item) => {
    const { key, id } = (item ?? {}) as { key?: unknown; id?: unknown }
    if (!parseCardKey(key) || typeof id !== 'string' || !COPY_ID.test(id) || seen.has(id)) throw bad
    seen.add(id)
    return { key: key as string, id }
  })
}

// ─── A player's collection inside a transaction ──────────────────────────────

interface Stack extends CardId {
  uid: string
  copies: Copy[]
  favorite: boolean
}

// The last cards somebody drew, the newest first, for the packs page (RecentPulls.tsx). It would have to
// ask for all of their cards otherwise. Those sold since then stay in it.
interface Drew { key: string; id: string; signed?: Signed }
const DREW = 5
const rarityOf = (c: Drew) => RARITIES.findIndex((r) => r.id === parseCardKey(c.key)?.rarity)

// Load everything first, change it with add/remove/pay/earn, then save().
// Points and per-level totals are kept in step here and nowhere else.
export class Collection {
  private changed = new Set<string>()

  private constructor(
    private tx: Transaction,
    private ref: DocumentReference,
    readonly settings: CardSettings,
    private now: number,
    private username: string,
    private createdAt: number,
    public balance: number, // the daily and the earned currency together
    private earned: number,
    public refillAt: number,
    private score: number,
    private levels: Record<string, number>,
    private packsOpened: number,
    private recent: Drew[] | undefined, // missing until the next pack
    private boosts: Boost[],
    public gotFrom: string[], // ids of the events whose gifts they have (gifts.ts)
    private stacks: Map<string, Stack | null>,
  ) {}

  static async load(
    tx: Transaction, uid: string, username: string, loading: CardSettings | Promise<CardSettings>, keys: string[], now: number,
  ): Promise<Collection> {
    const unique = [...new Set(keys)]
    const [settings, [player, ...stackDocs]] = await Promise.all([
      loading,
      tx.getAll(playerRef(uid), ...unique.map((k) => stackRef(uid, k))),
    ])
    const p = player.data() ?? {}
    const wallet = refill(
      { balance: p.balance ?? settings.startBalance, earned: p.earned, refillAt: p.refillAt ?? now }, settings, now,
    )
    return new Collection(
      tx, playerRef(uid), settings, now,
      username || p.username || '', p.createdAt ?? now,
      wallet.balance, wallet.earned, wallet.refillAt,
      p.score ?? 0, { ...(p.levels ?? {}) }, p.packsOpened ?? 0, p.recent,
      readBoosts(p.boosts).filter((b) => b.until > now), p.gotFrom ?? [],
      new Map(unique.map((k, i) => [k, stackDocs[i].exists ? (stackDocs[i].data() as Stack) : null])),
    )
  }

  get owner() {
    return { uid: this.ref.id, username: this.username }
  }

  get points(): number {
    return Math.max(0, Math.round(this.score))
  }

  count(key: string): number {
    return this.stacks.get(key)?.copies.length ?? 0
  }

  // Those without an autograph, for `tradePoints`.
  countPlain(key: string): number {
    return this.stacks.get(key)?.copies.filter((c) => !c.signed).length ?? 0
  }

  isFavorite(key: string): boolean {
    return this.stacks.get(key)?.favorite ?? false
  }

  copiesOfLevel(levelId: number): number {
    return this.levels[levelId] ?? 0
  }

  has(cards: CopyRef[]): boolean {
    return cards.every((c) => this.stacks.get(c.key)?.copies.some((x) => x.id === c.id))
  }

  // The same cards with what is known about each copy, for showing them.
  describe(cards: CopyRef[]): CopyRef[] {
    return cards.map(({ key, id }) => {
      const signed = this.stacks.get(key)?.copies.find((c) => c.id === id)?.signed
      return { key, id, ...(signed && { signed }) }
    })
  }

  add(key: string, ...copies: Copy[]): void {
    this.change(key, [...(this.stacks.get(key)?.copies ?? []), ...copies])
  }

  // Takes one copy out of the collection and returns it.
  remove({ key, id }: CopyRef): Copy {
    const copies = this.stacks.get(key)?.copies ?? []
    const copy = copies.find((c) => c.id === id)
    if (!copy) throw refuse('not-enough-cards')
    this.change(key, copies.filter((c) => c.id !== id))
    return copy
  }

  private change(key: string, copies: Copy[]): void {
    const card = parseCardKey(key)
    if (!card || !this.stacks.has(key)) throw new Error(`card not loaded: ${key}`)
    const before = this.stacks.get(key)?.copies ?? []
    this.score += stackPoints(this.settings, card, copies) - stackPoints(this.settings, card, before)
    this.levels[card.levelId] = (this.levels[card.levelId] ?? 0) + copies.length - before.length
    if (this.levels[card.levelId] <= 0) delete this.levels[card.levelId]
    this.stacks.set(key, {
      ...card,
      uid: this.ref.id,
      copies,
      favorite: this.stacks.get(key)?.favorite ?? false,
    })
    this.changed.add(key)
  }

  // The daily currency goes first, the earned one only when that runs out.
  pay(amount: number): void {
    if (this.balance < amount) throw refuse('not-enough-currency')
    this.balance -= amount
    this.earned = Math.min(this.earned, this.balance)
  }

  earn(amount: number): void {
    this.balance += amount
    this.earned += amount
  }

  drew(cards: Drew[]): void {
    const kept = cards.map(({ key, id, signed }) => ({ key, id, ...(signed && { signed }) }))
      .sort((a, b) => rarityOf(b) - rarityOf(a))
    this.recent = [...kept, ...(this.recent ?? [])].slice(0, DREW)
  }

  boost(boost: Boost): void {
    this.boosts = [...this.boosts, boost].slice(-BOOSTS_MAX)
  }

  openedPacks(count: number): void {
    this.packsOpened += count
  }

  save(): void {
    for (const key of this.changed) {
      const s = this.stacks.get(key)
      const ref = this.ref.collection('stacks').doc(key)
      if (s && s.copies.length > 0) this.tx.set(ref, s)
      else this.tx.delete(ref)
    }
    this.tx.set(this.ref, {
      username: this.username,
      createdAt: this.createdAt,
      updatedAt: this.now,
      balance: this.balance,
      earned: this.earned,
      refillAt: this.refillAt,
      score: this.points,
      levels: this.levels,
      packsOpened: this.packsOpened,
      ...(this.recent && { recent: this.recent }),
      ...(this.boosts.length && { boosts: this.boosts }),
      ...(this.gotFrom.length && { gotFrom: this.gotFrom }),
    })
  }
}

export async function loadSettings(tx: Transaction): Promise<CardSettings> {
  return readSettings((await tx.get(settingsRef)).data())
}

// Work out a player's points and totals again from the cards they own. Needed
// when an administrator changes how many points things are worth.
export async function recount(uid: string): Promise<void> {
  await db.runTransaction(async (tx) => {
    const settings = await loadSettings(tx)
    const player = await tx.get(playerRef(uid))
    const stacks = await tx.get(playerRef(uid).collection('stacks'))
    if (!player.exists) return
    let score = 0
    const levels: Record<string, number> = {}
    for (const d of stacks.docs) {
      const s = d.data() as Stack
      score += stackPoints(settings, s, s.copies)
      levels[s.levelId] = (levels[s.levelId] ?? 0) + s.copies.length
    }
    tx.update(playerRef(uid), { score, levels })
  })
}
