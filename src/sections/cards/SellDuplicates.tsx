import { useState } from 'react'
import type { CardSettings } from './rules'
import { extraCopies, isVintage, type CardLevel, type Stack } from './data'
import { txt } from './text'
import { Button } from './ui'
import SellDialog from './SellDialog'

// Sells every extra copy, keeping the oldest one of each card and all favorites, signed and vintage cards.
export default function SellDuplicates({ stacks, levels, settings }: {
  stacks: Stack[]
  levels: Map<number, CardLevel>
  settings: CardSettings
}) {
  const [asking, setAsking] = useState(false)
  const extra = stacks.filter((s) => !s.favorite && !isVintage(s, levels.get(s.levelId))).flatMap((s) => extraCopies(s.copies).map(({ id }) => ({ key: s.key, id })))
  const close = () => setAsking(false)

  if (extra.length === 0 && !asking) return null
  return (
    <>
      <Button onClick={() => setAsking(true)}>{txt.sellDuplicates}</Button>
      {asking && (
        <SellDialog title={txt.sellDuplicates} cards={extra} stacks={stacks} levels={levels} settings={settings} onClose={close} onSold={close}>
          <div className="text-neutral-300 text-sm space-y-1 mb-4">
            {txt.sellDuplicatesNotes.map(([what, which]) => <p key={what}><b className="text-white">{what}:</b> {which}</p>)}
          </div>
        </SellDialog>
      )}
    </>
  )
}
