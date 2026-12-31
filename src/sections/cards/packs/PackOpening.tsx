import { useEffect, useMemo, useRef, useState } from 'react'
import { play } from '../../../shared/sounds/sounds'
import { CARD_TYPES, RARITIES, exactChance, type CardSettings, type PoolCard } from '../rules'
import { imagesOf, poolOf, type CardLevel, type DrawnCard } from '../data'
import { TYPE_COLOURS } from '../effects'
import { txt } from '../text'
import { Button, Dialog } from '../ui'
import CardView from '../CardView'
import { FULL, SHOWN, SIGNED, SPECIAL, beatsOf, cardAt, paceOf } from './beats'
import Chance from './Chance'
import OpenedCards, { Caption } from './OpenedCards'
import { playOwn, prepareOwn } from './ownSounds'
import Pack from './Pack'
import PackRoulette from './PackRoulette'
import type { PackLook } from './packs'
import SpecialShow from './SpecialShow'
import './opening.css'

// How long each part of the animation takes, in seconds. The movements themselves
// are in opening.css.
const SECONDS = {
  tear: 1.1, // the top is torn off
  out: 1.7, // the cards come out, face down
  turn: 0.6, // one card turns over
  rest: 0.5, // it is looked at before it gets its first type
  type: 0.85, // one type is put on it
  unfold: 0.6, // meanwhile the picture of a full card grows ("Unfolding" in card.css)
}

// With several packs, all but the first open faster.
const NEXT_SECONDS = { ...SECONDS, tear: 0.45, out: 0.7 }
// After skipping, when the cards turn over one after another by themselves (paceOf in beats.ts).
// The first one takes `first`, each further one in a row only `faster` of the one before, down to
// `least`. A card that isn't quick starts it over. `turn`: the part of it in which the card turns.
const QUICK = { first: 0.5, faster: 0.9, least: 0.1, turn: 0.4 }
const SLOW = 2.5 // how long a rarer one stays once it has everything
// Every further type of a card sounds this many semitones higher than the one before.
const HIGHER = 2

const secondsOf = (nth: number) => (nth > 0 ? NEXT_SECONDS : SECONDS)

// tear → out → ready → card 0, 1, 2… and the same for the next pack; after the last one: all
// `done`: how many of its types the card has got already (beats.ts)
// `fast`: the animation was skipped, so there is only card after card, also between packs
// `run`: how many quick cards in a row went before this one
interface Step { nth: number; stage: 'tear' | 'out' | 'ready' | 'card' | 'all'; at: number; done: number; fast?: boolean; run?: number }
const ALL: Step = { nth: 0, stage: 'all', at: 0, done: 0 }

const afterPack = (nth: number, packs: number): Step => (nth + 1 < packs ? { nth: nth + 1, stage: 'tear', at: 0, done: 0 } : ALL)

// What a click leads to. `count` is how many cards are in the pack, `beats` how many types the
// card in front gets, `run` what the next card's is.
function after({ nth, stage, at, done, fast }: Step, count: number, packs: number, beats: number, run = 0): Step {
  if (fast) {
    if (done < beats) return { nth, stage, at, done: done + 1, fast }
    if (at + 1 < count) return { nth, stage, at: at + 1, done: 0, fast, run }
    return nth + 1 < packs ? { nth: nth + 1, stage, at: 0, done: 0, fast, run } : ALL
  }
  if (stage === 'tear') return { nth, stage: 'out', at, done }
  if (stage !== 'card' && count) return { nth, stage: 'card', at: 0, done: 0 }
  if (stage === 'card' && done < beats) return { nth, stage, at, done: done + 1 }
  return stage === 'card' && at + 1 < count ? { nth, stage: 'card', at: at + 1, done: 0 } : afterPack(nth, packs)
}

// The colours of a type, for the ring around the card and the label under it.
const coloursOf = (type: string) => {
  const colours = TYPE_COLOURS[type] ?? ['#fcd34d', '#b45309'] // an autograph
  return { '--c1': colours[0], '--c2': colours.at(-1) } as React.CSSProperties
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// The window in which packs are opened, one after another. `cards` is null until the
// server answers; the pack is torn open meanwhile and then trembles. The cards are never
// turned over by themselves, each one waits for a click, and so does the next pack after the
// last card of one. With one pack, a click during a movement hurries to the next part; with
// several, only the buttons skip anything. A card gets its types one after another, a special
// one with a show of its own. Skipping turns the rest over quickly, one after another, and
// stops at the rare ones (paceOf in beats.ts); skipping once more shows all of them. Give it a new `key` for every opening, so that it starts from
// the beginning.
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
  const [step, setStep] = useState<Step>(() => (calm() ? ALL : { nth: 0, stage: 'tear', at: 0, done: 0 }))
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
  const turned = step.stage === 'card' && !roulette ? cards?.[step.at] : undefined
  const beats = turned ? beatsOf(turned.card) : []
  const { at, fast } = step
  const pace = fast && turned ? paceOf(turned.card, exactChance(pool, settings, turned.card)) : null
  const done = pace === 'quick' ? beats.length : step.done // a quick one has everything at once
  const run = step.run ?? 0
  const nextRun = pace === 'quick' ? run + 1 : 0
  const next = after({ ...step, done }, count, packs, beats.length, nextRun)
  // The parts that end by themselves.
  const moving = !roulette && (step.stage === 'tear' || (step.stage === 'out' && loaded)) ? step.stage : null
  useEffect(() => {
    if (!moving) return
    const timer = setTimeout(() => setStep({ nth, stage: moving === 'tear' ? 'out' : 'ready', at: 0, done: 0 }), secondsOf(nth)[moving] * 1000)
    return () => clearTimeout(timer)
  }, [moving, nth])

  // The types that the card in front still has to get.
  const left = beats.length - done
  const wait = done === 0 ? SECONDS.turn + SECONDS.rest : SECONDS.type
  const show = beats[done - 1] === SPECIAL // it says itself when it ends
  useEffect(() => {
    if (left <= 0 || show) return
    const timer = setTimeout(() => setStep({ nth, stage: 'card', at, done: done + 1, fast }), wait * 1000)
    return () => clearTimeout(timer)
  }, [left, wait, show, nth, at, done, fast])

  // After skipping, the next card comes by itself.
  const stay = left > 0 || !pace || pace === 'hand' ? 0
    : pace === 'quick' ? Math.max(QUICK.least, QUICK.first * QUICK.faster ** run)
      : SLOW + (done === 0 ? SECONDS.turn : 0)
  useEffect(() => {
    if (!stay) return
    const timer = setTimeout(() => setStep((now) => (now.nth === nth && now.at === at ? after({ ...now, done }, count, packs, 0, nextRun) : now)), stay * 1000)
    return () => clearTimeout(timer)
  }, [stay, nth, at, done, count, packs, nextRun])
  // Their pictures are asked for ahead, of several packs because the cards go by ever faster.
  useEffect(() => {
    if (!fast) return
    for (const card of drawn?.slice((nth + 1) * each, (nth + 4) * each) ?? []) {
      const level = levels.get(card.levelId)
      const [first] = level ? imagesOf(level, card.types.includes(FULL)) : []
      if (first) new Image().src = first
    }
  }, [fast, drawn, nth, each, levels])

  const stage = cards || (step.stage === 'tear' && !roulette) ? step.stage : 'wait'
  const current = stage === 'card' ? cards?.[step.at] : undefined

  // What is heard at every step (the files are in shared/sounds/effects).
  const heard = useRef('') // the step whose sound was played already
  const tearing = useRef<() => void>(undefined) // stops the sound of the tearing
  const own = useRef<() => void>(undefined) // stops the sound of a special card or an autograph
  const got = beats.slice(0, done).filter((b) => b !== SHOWN)
  const sound = roulette || stage === 'ready' || stage === 'wait' || stage === 'all' ? null
    : stage === 'tear' ? 'packOpenStart'
      : stage === 'out' ? 'packOpenEnd'
        : done === 0 || pace === 'quick' ? 'cardFlip'
          : beats[done - 1] === SHOWN ? null : beats[done - 1]
  const pitch = stage === 'card' ? Math.max(0, got.length - 1) * HIGHER : 0
  useEffect(() => {
    const now = `${stage} ${nth} ${at} ${sound === 'cardFlip' ? 0 : done}`
    if (heard.current === now) return
    heard.current = now
    tearing.current?.()
    tearing.current = undefined
    // Heard until the next one, or until the card is put away.
    const special = sound === SPECIAL || sound === SIGNED
    if (special || stage !== 'card' || sound === 'cardFlip') own.current?.()
    if (!sound) return
    if (sound === SPECIAL) return // starts together with its show
    if (special && turned) { own.current = playOwn(turned, sound, { pitch }); return }
    const stop = play(sound, { pitch })
    if (stage === 'tear') tearing.current = stop
  }, [stage, nth, at, done, sound, pitch, turned])
  useEffect(() => () => own.current?.(), [])
  useEffect(() => {
    if (drawn && !roulette) prepareOwn(cards ?? [])
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cards` is made anew every time, from these two
  }, [drawn, nth])

  // How likely the card in front is, with the types it has got so far. 0 when packs no longer hold it.
  const chance = current ? exactChance(pool, settings, cardAt(current.card, done)) : 0
  const toAll = () => setStep(ALL)
  // The card in front still gets what it was about to; from a finished one it goes on.
  const skip = () => setStep(fast ? ALL
    : step.stage !== 'card' ? { nth, stage: 'card', at: 0, done: 0, fast: true }
      : left > 0 ? { ...step, fast: true } : after({ ...step, fast: true }, count, packs, beats.length))
  const last = done > 0 && pace !== 'quick' ? beats[done - 1] : undefined // what it has just got
  const waits = stage === 'ready' || (stage === 'card' && (!many || left === 0 || done === 0)) || (!many && stage === 'out') // for a click
  // Before a card gets its first type nothing gives away that it will.
  const label = stage !== 'card' ? txt.turnFirst
    : left > 0 && done > 0 ? txt.hurry
      : step.at + 1 < count ? txt.nextCard : nth + 1 < packs ? txt.nextPack : txt.toAll
  const click = () => { if (waits || (!many && step.stage === 'tear')) setStep(next) }

  return (
    <Dialog wide bare={!!roulette && stage !== 'all'} title={!many ? pack.name : stage === 'all' ? `${pack.name} × ${packs}` : `${pack.name} · ${nth + 1} / ${packs}`} onClose={stage === 'all' ? onClose : toAll}>
      {stage === 'all' ? (
        <div className="po-all">
          {all && <OpenedCards cards={all} pool={pool} settings={settings} many={many} />}
          <div className="po-buttons">{children}</div>
        </div>
      ) : roulette ? (
        <PackRoulette size={size} packs={packs} cards={all ?? null} levels={levels} settings={settings} {...roulette} onDone={toAll} />
      ) : (
        <div
          key={nth}
          className="po"
          data-stage={stage}
          style={{
            ...Object.fromEntries(Object.entries(secondsOf(nth)).map(([k, s]) => [`--${k}`, `${s}s`])),
            ...(pace === 'quick' && { '--turn': `${stay * QUICK.turn}s` }),
            '--rarity': RARITIES.find((r) => r.id === current?.card.rarity)?.color,
          } as React.CSSProperties}
        >
          {current && last === SPECIAL && (
            <SpecialShow
              key={step.at} {...current} chance={chance}
              onStart={(film) => { own.current?.(); own.current = playOwn(current, SPECIAL, { pitch, film }) }}
              onEnd={() => setStep(next)} onClick={many ? undefined : click} onSkip={() => setStep(next)}
            />
          )}
          <div className="po-scene" onClick={click}>
            {current && <div key={step.at} className="po-glow" />}
            <div className="po-cards">
              {cards?.slice(0, size).map(({ card, level }, i) => {
                const got = i < step.at ? Infinity : i === step.at ? done : 0
                const now = cardAt(card, got)
                const unfolding = i === step.at && last === FULL
                const whole = now.types.length === card.types.length && !now.signed === !card.signed
                return (
                  <div
                    key={card.id}
                    className="po-card"
                    data-at={stage !== 'card' || i > step.at ? 'waiting' : i < step.at ? 'gone' : 'up'}
                    style={{ '--below': Math.max(0, i - step.at), zIndex: size - i } as React.CSSProperties}
                  >
                    <div className="po-back"><CardView card={card} level={level} faceDown /></div>
                    {/* The finished card is there from the start, so that its pictures have time to load. */}
                    <div className="po-front" data-hit={i === step.at && last && last !== SHOWN && last !== FULL ? got % 2 : undefined}>
                      <div style={whole ? undefined : { visibility: 'hidden' }}>
                        <CardView card={card} copyId={card.id} signed={card.signed} level={level} playing={whole && stage === 'card' && i === step.at && last !== SPECIAL} unfolding={whole && unfolding} />
                      </div>
                      {!whole && <div><CardView card={now} copyId={card.id} signed={now.signed} level={level} unfolding={unfolding} /></div>}
                    </div>
                  </div>
                )
              })}
            </div>
            {current && last && last !== SPECIAL && last !== SHOWN && <i key={`${step.at} ${done}`} className="po-ring" style={coloursOf(last)} />}
            {stage !== 'ready' && stage !== 'card' && <div className="po-pack"><Pack pack={pack} size={size} /></div>}
          </div>
          {/* What the card has got so far. */}
          <p key={`types ${step.at}`} className="po-types">
            {current && beats.slice(0, done).filter((b) => b !== SHOWN).map((b) => (
              <b key={b} style={coloursOf(b)}>{b === SIGNED ? txt.signed : CARD_TYPES.find((t) => t.id === b)?.name}</b>
            ))}
          </p>
          <p className="po-chance">{chance > 0 && <Chance key={step.at} of={chance} />}</p>
          <p className="po-caption">
            {(stage === 'out' || stage === 'ready') && <span>{txt.turnHint}</span>}
            {current && <span key={step.at}><Caption level={current.level} card={{ ...cardAt(current.card, done), types: [], isNew: current.card.isNew && left <= 0 }} /></span>}
          </p>
          <div className="flex justify-center gap-2">
            <Button look="main" disabled={!waits} onClick={click}>
              {label}
            </Button>
            {many && !fast && nth + 1 < packs && <Button disabled={!loaded} onClick={() => setStep(afterPack(nth, packs))}>{txt.skipPack}</Button>}
            <Button onClick={skip}>{fast ? txt.toAll : many ? txt.skipPacks : txt.skipAll}</Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
