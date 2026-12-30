import { useState } from 'react'
import Money from '../../../shared/currency/Money'
import { cardKey, sellValue, type CardSettings } from '../rules'
import { sellCopies, type CardLevel, type DrawnCard } from '../data'
import { errorText, txt } from '../text'
import { Button } from '../ui'
import SellList from '../SellList'

// Sells everything that was just pulled, after asking once more. It stands among the
// buttons at the end of an opening; the question and the result get a row of their own
// above them. Once sold, the cards fade (`data-sold` in opening.css).
export default function SellPulled({ cards, levels, settings }: {
  cards: DrawnCard[]
  levels: Map<number, CardLevel>
  settings: CardSettings
}) {
  const [state, setState] = useState<'idle' | 'asking' | 'busy' | 'sold'>('idle')
  const [error, setError] = useState('')
  const [gained, setGained] = useState(0)
  const value = cards.reduce((sum, c) => sum + sellValue(settings, c), 0)
  const fresh = cards.filter((c) => c.isNew).length

  async function sell() {
    setState('busy')
    setError('')
    try {
      setGained(await sellCopies(cards.map((c) => ({ key: cardKey(c), id: c.id }))))
      setState('sold')
    } catch (e) {
      setError(errorText(e))
      setState('idle')
    }
  }

  const row = 'order-first basis-full text-center text-sm'
  if (state === 'sold') return <p data-sold className={`${row} text-emerald-400`}>{txt.soldFor} <Money n={gained} /></p>
  return (
    <>
      {error && <p className={`${row} text-red-400`}>{error}</p>}
      {state === 'idle' ? (
        <Button onClick={() => setState('asking')}>{txt.sellPulled} · <Money n={value} /></Button>
      ) : (
        <div className={`${row} text-neutral-200 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 pb-1`}>
          <p>{txt.sellPulledConfirm(cards.length)} <Money n={value} />?{fresh > 0 && ` ${txt.sellPulledNew(fresh)}`}</p>
          <div className="flex gap-2">
            <Button look="bad" disabled={state === 'busy'} onClick={sell}>{state === 'busy' ? txt.selling : txt.yes}</Button>
            <Button disabled={state === 'busy'} onClick={() => setState('idle')}>{txt.cancel}</Button>
          </div>
          <div className="basis-full"><SellList keys={cards.map(cardKey)} levels={levels} settings={settings} /></div>
        </div>
      )}
    </>
  )
}
