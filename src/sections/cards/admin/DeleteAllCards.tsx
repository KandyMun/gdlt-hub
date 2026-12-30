import { useState } from 'react'
import { deleteCopies, type Stack } from '../data'
import { errorText, txt } from '../text'
import { Button, Dialog } from '../ui'

// For administrators: deletes every card in one player's collection.
export default function DeleteAllCards({ uid, name, stacks, onError }: {
  uid: string
  name: string
  stacks: Stack[]
  onError: (message: string) => void
}) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const copies = stacks.flatMap((s) => s.copies.map(({ id }) => ({ key: s.key, id })))

  async function run() {
    setBusy(true)
    onError('')
    try {
      await deleteCopies(uid, copies)
    } catch (e) {
      onError(errorText(e))
    }
    setBusy(false)
    setAsking(false)
  }

  if (copies.length === 0 && !asking) return null
  return (
    <>
      <Button look="bad" onClick={() => setAsking(true)}>{txt.deleteAll}</Button>
      {asking && (
        <Dialog title={txt.deleteAll} onClose={() => { if (!busy) setAsking(false) }}>
          <p className="text-neutral-300 text-sm mb-5">{txt.deleteAllConfirm(name, copies.length)} {txt.deleteNote}</p>
          <div className="flex justify-end gap-2">
            <Button disabled={busy} onClick={() => setAsking(false)}>{txt.cancel}</Button>
            <Button look="bad" disabled={busy || copies.length === 0} onClick={run}>{busy ? txt.deleting : txt.yesDelete}</Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
