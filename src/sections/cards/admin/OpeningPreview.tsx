import { useState } from 'react'
import { cardKey, drawCard, type CardSettings } from '../rules'
import { poolOf, type CardLevel, type DrawnCard } from '../data'
import { txt } from '../text'
import { Button, panelCls } from '../ui'
import { PACKS } from '../packs/packs'
import PackOpening from '../packs/PackOpening'

const MANY = 5 // packs opened by the button for several at once
const SERVER_SECONDS = 0.6 // about as long as the real answer takes

// Shows how a pack opens, either way, with cards drawn here in the browser by the
// real chances. Nothing is sent anywhere: no one pays or gets anything.
export default function OpeningPreview({ levels, settings }: { levels: Map<number, CardLevel>; settings: CardSettings }) {
  const [at, setAt] = useState(0)
  const [opening, setOpening] = useState<{ n: number; packs: number; roulette: boolean; cards: DrawnCard[] | null } | null>(null)
  const pool = poolOf(levels)
  if (pool.length === 0) return <p className="text-neutral-500 text-sm">{txt.noCards}</p>

  function start(roulette: boolean, packs = 1) {
    const n = (opening?.n ?? 0) + 1
    const cards = Array.from({ length: settings.packSize * packs }, (_, i) => {
      const card = drawCard(pool, settings, Math.random)
      return card ? [{ ...card, key: cardKey(card), id: `TEST-TEST-${String(i + 1).padStart(4, '0')}`, isNew: Math.random() < 0.5, isNewLevel: false }] : []
    }).flat()
    setOpening({ n, packs, roulette, cards: null })
    setTimeout(() => setOpening((o) => (o?.n === n ? { ...o, cards } : o)), SERVER_SECONDS * 1000)
  }

  return (
    <section className={panelCls}>
      <p className="text-neutral-400 text-sm">{txt.previewHint}</p>
      {PACKS.length > 1 && (
        <div className="flex flex-wrap gap-2 mt-4">
          {PACKS.map((p, i) => <Button key={p.id} look={i === at ? 'good' : 'plain'} onClick={() => setAt(i)}>{p.name}</Button>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2 mt-4">
        <Button look="main" onClick={() => start(false)}>{txt.previewPlain}</Button>
        <Button look="main" onClick={() => start(true)}>{txt.previewRoulette}</Button>
        <Button look="main" onClick={() => start(false, MANY)}>{txt.previewMany(MANY)}</Button>
      </div>
      {opening && (
        <PackOpening
          key={opening.n}
          pack={PACKS[at]}
          size={settings.packSize}
          packs={opening.packs}
          cards={opening.cards}
          levels={levels}
          settings={settings}
          roulette={opening.roulette ? { pool } : undefined}
          onClose={() => setOpening(null)}
        >
          <Button look="main" onClick={() => start(opening.roulette, opening.packs)}>{txt.previewAgain}</Button>
          <Button onClick={() => setOpening(null)}>{txt.close}</Button>
        </PackOpening>
      )}
    </section>
  )
}
