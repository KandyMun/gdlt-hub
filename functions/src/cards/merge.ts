import { db } from '../firebase'
import { moveSigned } from './autographs'
import { moveCardDesigns } from './designs'
import { moveCardNames } from './names'
import { Collection, loadSettings, playerRef, recount, trades } from './store'

/**
 * Card part of the admin "merge accounts" tool: cards and currency move to the
 * target account, open trades of the source are cancelled. Returns how many
 * copies are (or, on a dry run, would be) moved.
 */
export async function mergeCardAccounts(
  fromUid: string, toUid: string, toName: string, dryRun: boolean,
): Promise<number> {
  const stacks = await playerRef(fromUid).collection('stacks').get()
  const copies = stacks.docs.reduce((n, d) => n + (d.data().copies.length), 0)
  if (dryRun) return copies

  await moveCardDesigns(fromUid, toUid, toName)
  await moveCardNames(fromUid, toUid, toName)
  await moveSigned(fromUid, toUid, toName)

  for (const status of ['pending', 'changes']) {
    const open = await trades.where('participants', 'array-contains', fromUid).where('status', '==', status).get()
    for (const t of open.docs) await t.ref.update({ status: 'cancelled', resolvedAt: Date.now() })
  }

  // Cards move in groups to stay within the size of one transaction. Each group
  // is complete on its own, so running the merge again after a failure is safe.
  for (let i = 0; i < stacks.docs.length; i += 100) {
    const refs = stacks.docs.slice(i, i + 100).map((d) => d.ref)
    await db.runTransaction(async (tx) => {
      const settings = await loadSettings(tx)
      const source = await tx.getAll(...refs)
      const to = await Collection.load(tx, toUid, toName, settings, refs.map((r) => r.id), Date.now())
      for (const d of source) {
        if (!d.exists) continue
        to.add(d.id, ...d.data()!.copies)
        tx.delete(d.ref)
      }
      to.save()
    })
  }
  await db.runTransaction(async (tx) => {
    const settings = await loadSettings(tx)
    const from = await tx.get(playerRef(fromUid))
    if (!from.exists) return
    const to = await Collection.load(tx, toUid, toName, settings, [], Date.now())
    to.earn(from.data()?.balance ?? 0) // the target already has daily currency of its own
    to.save()
    tx.delete(from.ref)
  })
  if ((await playerRef(toUid).get()).exists) await recount(toUid)
  return copies
}
