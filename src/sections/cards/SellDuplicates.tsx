import { useState } from 'react'
import Money from '../../shared/currency/Money'
import { sellValue, type CardSettings } from './rules'
import { sellCopies, type Stack } from './data'
import { errorText, txt } from './text'
import { Button, Dialog } from './ui'

// Sells every extra copy, keeping the oldest one of each card and all favorites.
export default function SellDuplicates({ stacks, settings, onError }: {
  stacks: Stack[]
  settings: CardSettings
  onError: (message: string) => void
}) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const extra = stacks.filter((s) => !s.favorite).flatMap((s) => s.copies.slice(1).map(({ id }) => ({ key: s.key, id, worth: sellValue(settings, s) })))
  const value = extra.reduce((sum, c) => sum + c.worth, 0)

  async function sell() {
    setBusy(true)
    onError('')
    try {
      await sellCopies(extra.map(({ key, id }) => ({ key, id })))
    } catch (e) {
      onError(errorText(e))
    }
    setBusy(false)
    setAsking(false)
  }

  if (extra.length === 0 && !asking) return null
  return (
    <>
      <Button onClick={() => setAsking(true)}>{txt.sellDuplicates}</Button>
      {asking && (
        <Dialog title={txt.sellDuplicates} onClose={() => setAsking(false)}>
          <p className="text-neutral-300 text-sm mb-5">
            {txt.sellDuplicatesConfirm(extra.length)} <Money n={value} />? {txt.sellDuplicatesNote}
          </p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setAsking(false)}>{txt.cancel}</Button>
            <Button look="bad" disabled={busy || extra.length === 0} onClick={sell}>{txt.yes}</Button>
          </div>
        </Dialog>
      )}
    </>
  )
}
