import { useAuth } from '../../shared/AuthContext'
import { stackPoints, type CardSettings, type CopyRef } from './rules'
import { usePlayer, type Stack } from './data'
import { changeText, numberText, txt } from './text'

// How many points the signed-in player's collection will have once some copies are sold.
// Further copies of a card are worth less, so what is lost depends on how many of them stay.
export default function PointsAfterSale({ cards, stacks, settings }: {
  cards: CopyRef[]
  stacks: Stack[]
  settings: CardSettings
}) {
  const { user } = useAuth()
  const { player } = usePlayer(user?.uid)
  const ids = new Set(cards.map((c) => c.id))
  let sold = 0 // those that aren't in the collection any more are left out
  let lost = 0
  for (const s of stacks) {
    const n = s.copies.filter((c) => ids.has(c.id)).length
    if (n === 0) continue
    sold += n
    lost += stackPoints(settings, s, s.count) - stackPoints(settings, s, s.count - n)
  }
  if (!player || sold === 0) return null
  return (
    <p className="text-sm text-neutral-400">
      {txt.pointsAfterSale}: {numberText(player.score)} → <span className="text-white font-semibold">{numberText(Math.max(0, player.score - lost))}</span>{' '}
      <span className={lost > 0 ? 'text-red-400' : ''}>({changeText(-lost)})</span>
    </p>
  )
}
