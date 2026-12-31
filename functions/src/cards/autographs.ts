import { randomInt } from 'crypto'
import type { Transaction } from 'firebase-admin/firestore'
import { signs, type Autograph, type Got } from './design'
import type { CardId, Signed } from './rules'
import { db } from '../firebase'
import { cardRef } from './store'

// Signed cards. A level's creator or verifier puts an autograph on its special or full card in
// the workshop and says how many of them there will be. Once staff approve it, it is kept in
// `cards/{levelId}.autographs`, by the id of the work, and the next such cards that anybody
// draws are signed, until all of them are given out. Which autograph a copy has and which one
// it is in the row is written on the copy itself (`signed`), so it stays there for good. Who
// drew it is written next to the autograph (`got`), and stays so when the copy is traded or sold.

export type Autographs = Record<string, Autograph>

const left = (a: Autograph) => a.open && a.given < a.run

// Whether a drawn card may be a signed one. Read before the transaction, so only a guess.
export const mayBeSigned = (card: CardId, autographs: Autographs | undefined): boolean =>
  Object.values(autographs ?? {}).some((a) => left(a) && signs(a, card))

// Reads the autographs of some levels again, to give them out in this transaction: `sign` for
// each card drawn by `who`, then `save`. With several for the same card, chance picks one.
export async function loadAutographs(tx: Transaction, levelIds: number[], who: Got) {
  const docs = levelIds.length ? await tx.getAll(...[...new Set(levelIds)].map(cardRef)) : []
  const all = docs.flatMap((d) => Object.entries((d.data()?.autographs ?? {}) as Autographs)
    .map(([id, a]) => ({ ...a, id, levelId: Number(d.id), fresh: {} as Record<string, Got> })))
  return {
    sign(card: CardId): Signed | undefined {
      const fit = all.filter((a) => a.levelId === card.levelId && left(a) && signs(a, card))
      if (fit.length === 0) return undefined
      const a = fit[randomInt(fit.length)]
      a.fresh[++a.given] = who
      return { id: a.id, n: a.given }
    },
    save(): void {
      for (const a of all) {
        if (Object.keys(a.fresh).length === 0) continue
        tx.set(cardRef(a.levelId), { autographs: { [a.id]: { given: a.given, got: a.fresh } } }, { merge: true })
      }
    },
  }
}

// The part of merging two accounts: the target one drew what the source did.
export async function moveSigned(fromUid: string, toUid: string, toName: string): Promise<void> {
  const cards = await db.collection('cards').select('autographs').get()
  const isTheirs = (all: Autographs | undefined) => Object.values(all ?? {}).some((a) => Object.values(a.got ?? {}).some((g) => g.uid === fromUid))
  for (const { ref } of cards.docs.filter((d) => isTheirs(d.data().autographs))) {
    await db.runTransaction(async (tx) => {
      const autographs = ((await tx.get(ref)).data()?.autographs ?? {}) as Autographs
      const moved = Object.entries(autographs).flatMap(([id, a]) => {
        const theirs = Object.entries(a.got ?? {}).filter(([, g]) => g.uid === fromUid)
        return theirs.length ? [[id, { got: Object.fromEntries(theirs.map(([n, g]) => [n, { ...g, uid: toUid, username: toName }])) }]] : []
      })
      if (moved.length) tx.set(ref, { autographs: Object.fromEntries(moved) }, { merge: true })
    })
  }
}
