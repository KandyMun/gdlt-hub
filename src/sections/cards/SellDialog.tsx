import { useState, type ReactNode } from 'react'
import Money from '../../shared/currency/Money'
import { parseCardKey, sellValue, type CardSettings, type CopyRef } from './rules'
import { sellCopies, type CardLevel, type Stack } from './data'
import { errorText, txt } from './text'
import { Button, Dialog } from './ui'
import PointsAfterSale from './PointsAfterSale'
import SellList from './SellList'

// Asks before selling several cards at once and shows all of them. `children` stand above
// the cards.
export default function SellDialog({ title, cards, stacks, levels, settings, onClose, onSold, children }: {
  title: string
  cards: CopyRef[]
  stacks: Stack[] // the player's whole collection
  levels: Map<number, CardLevel>
  settings: CardSettings
  onClose: () => void
  onSold: () => void
  children?: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const signed = new Map(stacks.flatMap((s) => s.copies.map((c) => [c.id, c.signed])))
  const list = cards.map((c) => ({ ...c, signed: signed.get(c.id) }))
  const value = list.reduce((sum, c) => sum + sellValue(settings, { ...parseCardKey(c.key)!, signed: c.signed }), 0)

  async function sell() {
    setBusy(true)
    setError('')
    try {
      await sellCopies(cards)
      onSold()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Dialog wide title={title} onClose={onClose}>
      {children}
      <SellList cards={list} levels={levels} settings={settings} />
      {error && <p className="text-red-400 text-sm mt-3">{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2 mt-4">
        <div className="mr-auto space-y-1">
          <p className="text-white text-sm">{txt.sellManyConfirm(cards.length)} <Money n={value} />?</p>
          <PointsAfterSale cards={cards} stacks={stacks} settings={settings} />
        </div>
        <Button disabled={busy} onClick={onClose}>{txt.cancel}</Button>
        <Button look="bad" disabled={busy || cards.length === 0} onClick={sell}>{txt.yes}</Button>
      </div>
    </Dialog>
  )
}
