import { useState } from 'react'
import BadgePill from '../../shared/BadgePill'
import Money from '../../shared/currency/Money'
import { useBadges } from '../../shared/badges'
import { useCardLevels, type DrawnCard } from '../cards/data'
import CardView from '../cards/CardView'
import { Button, Dialog, inputCls } from '../cards/ui'
import { redeem, type PromoReward } from './data'
import { errorText, txt } from './text'

// Where a member types in a promo code, and what it gave them.
export default function PromoDialog({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reward, setReward] = useState<PromoReward | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      setReward(await redeem(code))
      setCode('')
    } catch (err) {
      setError(errorText(err))
    }
    setBusy(false)
  }

  return (
    <Dialog title={txt.menu} onClose={onClose} wide={!!reward?.cards.length}>
      {reward ? (
        <div className="flex flex-col gap-4">
          <p className="text-emerald-400 font-medium">{txt.got}</p>
          {reward.urvai > 0 && <p className="text-white text-2xl font-bold"><Money n={reward.urvai} /></p>}
          {reward.badge && <Badge id={reward.badge} />}
          {reward.cards.length > 0 && <Cards cards={reward.cards} />}
          <div><Button onClick={() => setReward(null)}>{txt.another}</Button></div>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex gap-2">
            <input
              autoFocus value={code} maxLength={32} autoComplete="off" spellCheck={false}
              placeholder={txt.enter} aria-label={txt.enter}
              onChange={(e) => { setCode(e.target.value); setError('') }}
              className={`${inputCls} flex-1 min-w-0 uppercase placeholder:normal-case`}
            />
            <Button type="submit" look="main" disabled={busy || !code.trim()}>{busy ? txt.using : txt.use}</Button>
          </div>
          {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
        </form>
      )}
    </Dialog>
  )
}

function Badge({ id }: { id: string }) {
  const badge = useBadges().badges.find((b) => b.id === id)
  if (!badge) return null
  return <div className="flex items-center gap-3 text-neutral-300 text-sm">{txt.gotBadge}: <BadgePill badge={badge} /></div>
}

function Cards({ cards }: { cards: DrawnCard[] }) {
  const { levels } = useCardLevels()
  return (
    <div>
      <p className="text-neutral-300 text-sm mb-3">{txt.gotPacks}</p>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
        {cards.map((c) => {
          const level = levels.get(c.levelId)
          return level && <CardView key={c.id} card={c} copyId={c.id} level={level} />
        })}
      </div>
    </div>
  )
}
