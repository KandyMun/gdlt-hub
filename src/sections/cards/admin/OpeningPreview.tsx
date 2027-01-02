import { useState } from 'react'
import { CARD_TYPES, cardKey, drawCard, type CardSettings } from '../rules'
import type { CardLevel, DrawnCard, FullPack } from '../data'
import { signedTypes, signs } from '../special/design'
import { txt } from '../text'
import { Button, panelCls } from '../ui'
import PackOpening from '../packs/PackOpening'

const MANY = 5 // packs opened by the button for several at once

// The pack with many types, to see them all without opening for long.
const OFTEN = 50 // the chance of every type, %
const SPECIALS = 0.2 // how many of the cards are special ones, if any level has one

const SERVER_SECONDS = 0.6 // about as long as the real answer takes

// Shows how a pack opens, either way, with cards drawn here in the browser by the
// real chances, or with types far more often. The chance under a card is always the real one. Nothing is sent anywhere: no one pays or gets anything.
export default function OpeningPreview({ packs: all, levels, settings }: { packs: FullPack[]; levels: Map<number, CardLevel>; settings: CardSettings }) {
  const [chosen, setChosen] = useState('')
  const [opening, setOpening] = useState<{ n: number; packs: number; roulette: boolean; cards: DrawnCard[] | null } | null>(null)
  const [often, setOften] = useState(false) // whether types are drawn far more often
  const packs = all.filter((p) => p.pool.length > 0)
  const pack = packs.find((p) => p.id === chosen) ?? packs[0] as FullPack | undefined
  if (!pack) return <p className="text-neutral-500 text-sm">{txt.noCards}</p>

  const { pool } = pack

  // Special cards are drawn separately, because few levels have one.
  const raised: CardSettings = {
    ...settings,
    types: Object.fromEntries(CARD_TYPES.map((t) => [t.id, { ...settings.types[t.id], chance: t.exclusive ? 0 : OFTEN }])),
  }
  const special: CardSettings = {
    ...settings,
    types: Object.fromEntries(CARD_TYPES.map((t) => [t.id, { ...settings.types[t.id], chance: t.exclusive ? 100 : 0 }])),
  }
  const withSpecial = pool.filter((c) => c.hasAnimation)
  function start(roulette: boolean, packs = 1) {
    const draw = () => {
      if (!often) return drawCard(pool, settings, Math.random)
      return withSpecial.length && Math.random() < SPECIALS ? drawCard(withSpecial, special, Math.random) : drawCard(pool, raised, Math.random)
    }
    const n = (opening?.n ?? 0) + 1
    const cards = Array.from({ length: settings.packSize * packs }, (_, i) => {
      const drawn = draw()
      if (!drawn) return []
      const [id, autograph] = Object.entries(levels.get(drawn.levelId)?.autographs ?? {}).find(([, a]) => a.open && a.given < a.run && signs(a, drawn)) ?? []
      const card = autograph ? { ...drawn, types: signedTypes(drawn.types) } : drawn
      return [{
        ...card, key: cardKey(card), id: `TEST-TEST-${String(i + 1).padStart(4, '0')}`, isNew: Math.random() < 0.5, isNewLevel: false,
        ...(id && autograph && { signed: { id, n: autograph.given + 1 } }),
      }]
    }).flat()
    setOpening({ n, packs, roulette, cards: null })
    setTimeout(() => setOpening((o) => (o?.n === n ? { ...o, cards } : o)), SERVER_SECONDS * 1000)
  }

  return (
    <section className={panelCls}>
      <p className="text-neutral-400 text-sm">{txt.previewHint}</p>
      {packs.length > 1 && (
        <div className="flex flex-wrap gap-2 mt-4">
          {packs.map((p) => <Button key={p.id} look={p === pack ? 'good' : 'plain'} onClick={() => setChosen(p.id)}>{p.name}</Button>)}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 mt-4">
        <span className="text-neutral-400 text-sm">{txt.previewTypes}:</span>
        <Button look={often ? 'plain' : 'good'} aria-pressed={!often} onClick={() => setOften(false)}>{txt.previewReal}</Button>
        <Button look={often ? 'good' : 'plain'} aria-pressed={often} onClick={() => setOften(true)}>{txt.previewOften}</Button>
      </div>
      <div className="flex flex-wrap gap-2 mt-4">
        <Button look="main" onClick={() => start(false)}>{txt.previewPlain}</Button>
        <Button look="main" onClick={() => start(true)}>{txt.previewRoulette}</Button>
        <Button look="main" onClick={() => start(false, MANY)}>{txt.previewMany(MANY)}</Button>
      </div>
      {opening && (
        <PackOpening
          key={opening.n}
          pack={pack}
          pool={pool}
          size={settings.packSize}
          packs={opening.packs}
          cards={opening.cards}
          levels={levels}
          settings={settings}
          roulette={opening.roulette}
          onClose={() => setOpening(null)}
        >
          <Button look="main" onClick={() => start(opening.roulette, opening.packs)}>{txt.previewAgain}</Button>
          <Button onClick={() => setOpening(null)}>{txt.close}</Button>
        </PackOpening>
      )}
    </section>
  )
}
