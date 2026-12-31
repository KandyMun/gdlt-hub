import { useState } from 'react'
import Money from '../../shared/currency/Money'
import { sellValue, type CardSettings, type CopyRef } from './rules'
import { isVintage, type CardLevel, type Stack } from './data'
import { txt } from './text'
import { Button } from './ui'
import SellDialog from './SellDialog'

// The bar at the bottom of the collection while cards are being picked for selling: how
// many there are, what they bring and the button that sells them.
export default function SellPicked({ picked, stacks, levels, settings, onDone }: {
  picked: CopyRef[]
  stacks: Stack[]
  levels: Map<number, CardLevel>
  settings: CardSettings
  onDone: () => void
}) {
  const [asking, setAsking] = useState(false)
  const from = stacks.map((s) => ({ ...s, n: picked.filter((p) => p.key === s.key).length })).filter((s) => s.n > 0)
  const ids = new Set(picked.map((p) => p.id))
  const value = from.reduce((sum, s) => s.copies.filter((c) => ids.has(c.id)).reduce((all, { signed }) => all + sellValue(settings, { ...s, signed }), sum), 0)
  const gone = from.filter((s) => s.n === s.count).length
  return (
    <div className="sticky bottom-3 z-30 flex flex-wrap items-center gap-2 rounded-2xl border border-violet-500/60 bg-neutral-900 shadow-2xl px-4 py-3">
      <p className="text-sm text-white mr-auto">
        {picked.length ? <>{txt.picked(picked.length)} · <Money n={value} /></> : txt.pickHint}
      </p>
      <Button onClick={onDone}>{txt.cancel}</Button>
      <Button look="main" disabled={picked.length === 0} onClick={() => setAsking(true)}>{txt.sellPicked}</Button>
      {asking && (
        <SellDialog title={txt.sellPicked} cards={picked} stacks={stacks} levels={levels} settings={settings} onClose={() => setAsking(false)} onSold={onDone}>
          {gone > 0 && <p className="text-amber-400 text-sm mb-3">{txt.pickedGone(gone)}</p>}
          {from.some((s) => s.favorite) && <p className="text-amber-400 text-sm mb-3">{txt.pickedFavorites}</p>}
          {from.some((s) => s.copies.some((c) => c.signed && ids.has(c.id))) && <p className="text-amber-400 text-sm mb-3">{txt.pickedSigned}</p>}
          {from.some((s) => isVintage(s, levels.get(s.levelId))) && <p className="text-amber-400 text-sm mb-3">{txt.pickedVintage}</p>}
        </SellDialog>
      )}
    </div>
  )
}
