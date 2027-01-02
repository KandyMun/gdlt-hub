import { useState } from 'react'
import { useAuth } from '../../../shared/AuthContext'
import Money from '../../../shared/currency/Money'
import { cardKey, sellValue, type CardSettings } from '../rules'
import { isExtra, sellCopies, useSomeStacks, type CardLevel, type DrawnCard } from '../data'
import { errorText, txt } from '../text'
import { Button } from '../ui'
import PointsAfterSale from '../PointsAfterSale'
import SellList from '../SellList'

// Sells everything that was just pulled but signed cards and favorites, or only the duplicates,
// after asking once more. It stands among the buttons at the end of an opening; the question and the result
// get a row of their own above them. Once sold, the cards fade (`data-sold` in opening.css).
export default function SellPulled({ cards: pulled, levels, settings }: {
  cards: DrawnCard[]
  levels: Map<number, CardLevel>
  settings: CardSettings
}) {
  const { user } = useAuth()
  const { stacks, loaded } = useSomeStacks(user?.uid, pulled.map(cardKey))
  const [asking, setAsking] = useState<'all' | 'extra' | null>(null)
  const [busy, setBusy] = useState(false)
  const [sold, setSold] = useState<'all' | 'extra' | null>(null)
  const [error, setError] = useState('')
  const [gained, setGained] = useState(0)
  const favorites = new Set(stacks.filter((s) => s.favorite).map((s) => s.key))
  const kept = pulled.filter((c) => favorites.has(cardKey(c)))
  const all = pulled.filter((c) => !c.signed && !kept.includes(c) && !(sold === 'extra' && isExtra(c)))
  const extra = all.filter(isExtra)
  const worth = (list: DrawnCard[]) => list.reduce((sum, c) => sum + sellValue(settings, c), 0)
  const cards = asking === 'extra' ? extra : all
  const fresh = cards.filter((c) => c.isNew).length
  const copies = cards.map((c) => ({ key: cardKey(c), id: c.id }))

  async function sell() {
    setBusy(true)
    setError('')
    try {
      const got = await sellCopies(copies)
      setGained(gained + got)
      setSold(asking)
    } catch (e) {
      setError(errorText(e))
    }
    setAsking(null)
    setBusy(false)
  }

  const row = 'order-first basis-full text-center text-sm'
  return (
    <>
      {error && <p className={`${row} text-red-400`}>{error}</p>}
      {sold && <p data-sold={sold} className={`${row} text-emerald-400`}>{txt.soldFor} <Money n={gained} /></p>}
      {/* Not before it is known which of them are favorites. */}
      {sold === 'all' || !loaded ? null : !asking ? (
        <>
          {extra.length > 0 && <Button onClick={() => setAsking('extra')}>{txt.sellDuplicates} ({extra.length}) · <Money n={worth(extra)} /></Button>}
          {all.length > 0 && <Button onClick={() => setAsking('all')}>{sold ? txt.sellPulledRest : txt.sellPulled} · <Money n={worth(all)} /></Button>}
        </>
      ) : (
        <div className={`${row} text-neutral-200 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 pb-1`}>
          <p>{asking === 'extra' ? txt.sellPulledExtra(cards.length) : txt.sellPulledConfirm(cards.length)} <Money n={worth(cards)} />?{asking === 'extra' && ` ${txt.sellPulledKept}`}{fresh > 0 && ` ${txt.sellPulledNew(fresh)}`}{pulled.some((c) => c.signed) && ` ${txt.sellPulledSigned}`}{kept.length > 0 && ` ${txt.sellPulledFavorite}`}</p>
          <div className="flex gap-2">
            <Button look="bad" disabled={busy} onClick={sell}>{busy ? txt.selling : txt.yes}</Button>
            <Button disabled={busy} onClick={() => setAsking(null)}>{txt.cancel}</Button>
          </div>
          <div className="basis-full"><PointsAfterSale cards={copies} stacks={stacks} settings={settings} /></div>
          <div className="basis-full"><SellList cards={copies} levels={levels} settings={settings} /></div>
        </div>
      )}
    </>
  )
}
