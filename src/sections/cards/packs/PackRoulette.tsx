import { useRef, useState } from 'react'
import Roulette, { type RouletteHandle } from '../../../shared/roulette/Roulette'
import { RARITIES, drawCard, type CardId, type CardSettings, type PoolCard, type Signed } from '../rules'
import type { CardLevel } from '../data'
import { txt } from '../text'
import { Button } from '../ui'
import CardView from '../CardView'

// The rare other way a pack opens (see ROULETTE_CHANCE in roulette.ts): the
// cards are spun for one after another, through all the packs that are opened. A click
// anywhere, or the button, winds the reel forward to its last two seconds. Once it has
// stopped, a click goes on to the next card. The reel itself is in shared/roulette.

interface Tile { card: CardId & { signed?: Signed }; level: CardLevel }

// Cards that pass by. Few enough that their pictures load in time.
const DIFFERENT = 30

const colourOf = ({ card }: Tile) => RARITIES.find((r) => r.id === card.rarity)?.color

export default function PackRoulette({ size, packs, cards, levels, pool, settings, onDone }: {
  size: number // cards in one pack
  packs: number
  cards: Tile[] | null // of all the packs; null until the server answers
  levels: Map<number, CardLevel>
  pool: PoolCard[]
  settings: CardSettings
  onDone: () => void
}) {
  // Drawn with the real chances, so what passes by is what packs really hold.
  const [passing] = useState((): Tile[] => Array.from({ length: DIFFERENT }, () => drawCard(pool, settings, Math.random)).flatMap((card) => {
    const level = card && levels.get(card.levelId)
    return level ? [{ card, level }] : []
  }))
  const [at, setAt] = useState(0) // the card that is being spun for
  const [stopped, setStopped] = useState(false)
  const reel = useRef<RouletteHandle>(null)
  // Along the longer side of the window: more cards are in sight.
  const [columns] = useState(() => window.innerHeight > window.innerWidth)
  const card = cards?.[at]
  const each = cards ? cards.length / packs : size
  const nth = Math.floor(at / each) // the pack this card is from
  const nextPack = Math.round((nth + 1) * each) // the first card of the next one
  const goTo = (to: number) => {
    if (cards && to >= cards.length) return onDone()
    setStopped(false)
    setAt(to)
  }
  const last = !!cards && at + 1 >= cards.length
  const many = packs > 1
  const go = () => (stopped ? goTo(at + 1) : reel.current?.hurry())
  return (
    <div className="pack-roulette" data-columns={columns ? '' : undefined} onClick={go}>
      <Roulette
        key={at}
        ref={reel}
        count={1}
        columns={columns}
        side={4}
        results={card ? [card] : null}
        filler={() => passing[Math.floor(Math.random() * passing.length)]}
        render={({ card, level }) => <CardView still card={card} signed={card.signed} level={level} />}
        colour={colourOf}
        onStop={() => setStopped(true)}
      />
      <div className="pack-roulette-bar">
        <span className="text-neutral-400 text-sm font-semibold tabular-nums text-center">
          {many && <>{txt.packOf(nth + 1, packs)}<br /></>}
          {at - Math.round(nth * each) + 1} / {Math.round(each)}
        </span>
        <Button look={stopped ? 'main' : 'plain'} onClick={(e) => { e.stopPropagation(); go() }}>{!stopped ? txt.skip : last ? txt.toAll : at + 1 === nextPack ? txt.nextPack : txt.nextCard}</Button>
        {many && nth + 1 < packs && (
          <Button disabled={!cards} onClick={(e) => { e.stopPropagation(); goTo(nextPack) }}>{txt.skipPack}</Button>
        )}
        <Button onClick={(e) => { e.stopPropagation(); onDone() }}>{many ? txt.skipPacks : txt.skipAll}</Button>
      </div>
    </div>
  )
}
