import { useEffect, useMemo, useState } from 'react'
import { RARITIES, type CardSettings, type PoolCard } from '../rules'
import { poolOf, type CardLevel, type DrawnCard } from '../data'
import { txt } from '../text'
import { Button, Dialog } from '../ui'
import CardView from '../CardView'
import OpenedCards, { Caption } from './OpenedCards'
import Pack from './Pack'
import PackRoulette from './PackRoulette'
import type { PackLook } from './packs'
import './opening.css'

// How long each part of the animation takes, in seconds. The movements themselves
// are in opening.css.
const SECONDS = {
  tear: 1.1, // the top is torn off
  out: 1.7, // the cards come out, face down
  turn: 0.6, // one card turns over
}

// tear → out → ready → card 0, 1, 2… and the same for the next pack; after the last one: all
interface Step { nth: number; stage: 'tear' | 'out' | 'ready' | 'card' | 'all'; at: number }
const ALL: Step = { nth: 0, stage: 'all', at: 0 }

const afterPack = (nth: number, packs: number): Step => (nth + 1 < packs ? { nth: nth + 1, stage: 'tear', at: 0 } : ALL)

// What a click leads to. `count` is how many cards are in the pack.
function after({ nth, stage, at }: Step, count: number, packs: number): Step {
  if (stage === 'tear') return { nth, stage: 'out', at }
  if (stage !== 'card' && count) return { nth, stage: 'card', at: 0 }
  return stage === 'card' && at + 1 < count ? { nth, stage: 'card', at: at + 1 } : afterPack(nth, packs)
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// The window in which packs are opened, one after another. `cards` is null until the
// server answers; the pack is torn open meanwhile and then trembles. The cards are never
// turned over by themselves, each one waits for a click. With one pack, a click during a
// movement hurries to the next part; with several, only the buttons skip anything. Give it
// a new `key` for every opening, so that it starts from the beginning.
export default function PackOpening({ pack, size, packs = 1, cards: drawn, levels, settings, roulette, onClose, children }: {
  pack: PackLook
  size: number
  packs?: number // how many are opened at once
  cards: DrawnCard[] | null // of all the packs
  levels: Map<number, CardLevel>
  settings: CardSettings
  roulette?: { pool: PoolCard[] } // open as a roulette instead
  onClose: () => void
  children: React.ReactNode // buttons shown at the end
}) {
  const [step, setStep] = useState<Step>(() => (calm() ? ALL : { nth: 0, stage: 'tear', at: 0 }))
  const many = packs > 1
  const pool = useMemo(() => poolOf(levels), [levels])
  const shown = (list?: DrawnCard[] | null) => list?.flatMap((card) => {
    const level = levels.get(card.levelId)
    return level ? [{ card, level }] : []
  })
  const all = shown(drawn)
  // The cards of the pack that is being opened. The server sends them pack after pack.
  const each = drawn ? drawn.length / packs : 0
  const cards = shown(drawn?.slice(step.nth * each, (step.nth + 1) * each))
  const count = cards?.length ?? 0
  const loaded = !!drawn

  const { nth } = step
  const next = after(step, count, packs)
  // The parts that end by themselves.
  const moving = !roulette && (step.stage === 'tear' || (step.stage === 'out' && loaded)) ? step.stage : null
  useEffect(() => {
    if (!moving) return
    const timer = setTimeout(() => setStep({ nth, stage: moving === 'tear' ? 'out' : 'ready', at: 0 }), SECONDS[moving] * 1000)
    return () => clearTimeout(timer)
  }, [moving, nth])

  const stage = cards || (step.stage === 'tear' && !roulette) ? step.stage : 'wait'
  const current = stage === 'card' ? cards?.[step.at].card : undefined
  const skip = () => setStep(ALL)
  const waits = stage === 'ready' || stage === 'card' || (!many && stage === 'out') // for a click
  const click = () => { if (waits || (!many && step.stage === 'tear')) setStep(next) }

  return (
    <Dialog wide bare={!!roulette && stage !== 'all'} title={!many ? pack.name : stage === 'all' ? `${pack.name} × ${packs}` : `${pack.name} · ${nth + 1} / ${packs}`} onClose={stage === 'all' ? onClose : skip}>
      {stage === 'all' ? (
        <div className="po-all">
          {all && <OpenedCards cards={all} pool={pool} settings={settings} many={many} />}
          <div className="po-buttons">{children}</div>
        </div>
      ) : roulette ? (
        <PackRoulette size={size} packs={packs} cards={all ?? null} levels={levels} settings={settings} {...roulette} onDone={skip} />
      ) : (
        <div
          key={nth}
          className="po"
          data-stage={stage}
          style={{
            ...Object.fromEntries(Object.entries(SECONDS).map(([k, s]) => [`--${k}`, `${s}s`])),
            '--rarity': RARITIES.find((r) => r.id === current?.rarity)?.color,
          } as React.CSSProperties}
        >
          <div className="po-scene" onClick={click}>
            {current && <div key={step.at} className="po-glow" />}
            <div className="po-cards">
              {cards?.slice(0, size).map(({ card, level }, i) => (
                <div
                  key={card.id}
                  className="po-card"
                  data-at={stage !== 'card' || i > step.at ? 'waiting' : i < step.at ? 'gone' : 'up'}
                  style={{ '--below': Math.max(0, i - step.at), zIndex: size - i } as React.CSSProperties}
                >
                  <div className="po-back"><CardView card={card} level={level} faceDown /></div>
                  <div className="po-front"><CardView card={card} copyId={card.id} level={level} /></div>
                </div>
              ))}
            </div>
            {stage !== 'ready' && stage !== 'card' && <div className="po-pack"><Pack pack={pack} size={size} /></div>}
          </div>
          <p className="po-caption">
            {(stage === 'out' || stage === 'ready') && <span>{txt.turnHint}</span>}
            {current && <span key={step.at}><Caption card={current} /></span>}
          </p>
          <div className="flex justify-center gap-2">
            <Button look="main" disabled={!waits} onClick={click}>
              {stage !== 'card' ? txt.turnFirst : next.stage === 'all' ? txt.toAll : next.stage === 'tear' ? txt.nextPack : txt.nextCard}
            </Button>
            {many && nth + 1 < packs && <Button disabled={!loaded} onClick={() => setStep(afterPack(nth, packs))}>{txt.skipPack}</Button>}
            <Button onClick={skip}>{many ? txt.skipPacks : txt.skipAll}</Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
