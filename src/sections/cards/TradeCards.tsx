import { useMemo, useState } from 'react'
import { CARD_TYPES, RARITIES, TRADE_MAX, cardPoints, typeMultiplier, type CardSettings, type CopyRef } from './rules'
import { levelMatches } from '../ltcl/ltclLevels'
import { asShown, hasCopy, hasSigned, partingOrder, shownCopy, type CardLevel, type Stack } from './data'
import { txt } from './text'
import { Button, Select, Stepper, inputCls } from './ui'
import CardView from './CardView'
import { SignedTag } from './Marks'
import TypeDots from './TypeDots'

// Choosing the cards of a trade: the collections of both players next to each other, each
// with a search, filters and an order of its own.

export interface TradeSide {
  title: string
  lacks: string // the button for cards that the other player doesn't have
  empty: string // shown when this player has no cards at all
  stacks: Stack[]
  loaded: boolean
  picked: CopyRef[]
  onPick: (picked: CopyRef[]) => void
}

const PAGE = 60 // cards shown at first; scrolling down adds as many again
const ANY = 'any'
const NO_TYPE = 'none'
const SIGNED = 'signed' // stands among the types

// The orders of the cards, each from the lowest; `Down` turns one around.
const ORDERS: [value: string, label: string][] = [
  ['pointsDown', txt.orderPointsDown], ['pointsUp', txt.orderPointsUp],
  ['rarityUp', txt.orderRarityUp], ['rarityDown', txt.orderRarityDown],
  ['typeUp', txt.orderTypeUp], ['typeDown', txt.orderTypeDown],
]
const rank = (s: Stack) => RARITIES.findIndex((r) => r.id === s.rarity)

export default function TradeCards({ you, them, levels, settings }: {
  you: TradeSide
  them: TradeSide
  levels: Map<number, CardLevel>
  settings: CardSettings
}) {
  return (
    <div className="grid sm:grid-cols-2 gap-5 mt-4">
      <Side side={you} other={them.stacks} levels={levels} settings={settings} />
      <Side side={them} other={you.stacks} levels={levels} settings={settings} />
    </div>
  )
}

// One player's cards with filters of their own.
function Side({ side, other, levels, settings }: {
  side: TradeSide
  other: Stack[] // what the other player has
  levels: Map<number, CardLevel>
  settings: CardSettings
}) {
  const [search, setSearch] = useState('')
  const [rarity, setRarity] = useState(ANY)
  const [types, setTypes] = useState<string[]>([]) // a card has to have all of them
  const [order, setOrder] = useState('pointsDown')
  const [duplicates, setDuplicates] = useState(false)
  const [lacking, setLacking] = useState(false)
  const theirs = useMemo(() => new Set(other.map((s) => s.key)), [other])
  const q = search.trim().toLowerCase()

  const way = order.endsWith('Down') ? -1 : 1
  // Cards that are equal by this are put in order of their points.
  const kind = (s: Stack) => (order.startsWith('type') ? typeMultiplier(settings, s.types) : order.startsWith('rarity') ? rank(s) : 0)
  const shown = side.stacks
    .filter((s) => {
      const level = levels.get(s.levelId)
      return level
        && (!q || levelMatches(level, q) || hasCopy(s, q))
        && (rarity === ANY || s.rarity === rarity)
        && types.every((t) => (t === NO_TYPE ? s.types.length === 0 : t === SIGNED ? hasSigned(s) : s.types.includes(t)))
        && (!duplicates || s.count > 1)
        && (!lacking || !theirs.has(s.key))
    })
    .sort((a, b) => way * (kind(a) - kind(b) || cardPoints(settings, asShown(a)) - cardPoints(settings, asShown(b)))
      || levels.get(a.levelId)!.name.localeCompare(levels.get(b.levelId)!.name))

  // Having no type can't go together with having some.
  const toggle = (t: string) => setTypes(types.includes(t) ? types.filter((x) => x !== t)
    : t === NO_TYPE ? [t] : [...types.filter((x) => x !== NO_TYPE), t])

  return (
    <section aria-label={side.title} className="min-w-0 flex flex-col">
      <h3 className="text-neutral-300 text-sm font-medium mb-2 truncate">
        {side.title} <span className="text-neutral-500">{side.loaded && shown.length.toLocaleString('lt-LT')}</span>
      </h3>
      <div className="grid grid-cols-2 gap-2">
        <input
          type="search" placeholder={txt.searchCards} aria-label={`${txt.searchCards}: ${side.title}`}
          value={search} onChange={(e) => setSearch(e.target.value)}
          className={`${inputCls} min-w-0 col-span-2`}
        />
        <Select label={txt.rarityLabel} value={rarity} onChange={setRarity}
          options={[[ANY, txt.anyRarity], ...RARITIES.map((r): [string, string] => [r.id, r.name])]} />
        <Select label={txt.sortLabel} value={order} onChange={setOrder} options={ORDERS} />
      </div>
      <p className="text-xs text-neutral-400 mt-2 mb-1">{txt.findTypes}</p>
      <div className="flex flex-wrap gap-1.5">
        {[{ id: NO_TYPE, name: txt.noType }, ...CARD_TYPES, { id: SIGNED, name: txt.signed }].map((t) => {
          const on = types.includes(t.id)
          return (
            <button
              key={t.id} type="button" aria-pressed={on} onClick={() => toggle(t.id)}
              className={`text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors ${on ? 'bg-violet-600 hover:bg-violet-500 text-white' : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'}`}
            >
              {t.name}
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-2 my-3">
        <Button look={duplicates ? 'main' : 'plain'} aria-pressed={duplicates} onClick={() => setDuplicates(!duplicates)}>{txt.showDuplicates}</Button>
        <Button look={lacking ? 'main' : 'plain'} aria-pressed={lacking} onClick={() => setLacking(!lacking)}>{side.lacks}</Button>
      </div>
      {/* A changed filter begins the list anew, from its top. */}
      <SideCards
        key={`${q} ${rarity} ${types.join()} ${order} ${duplicates} ${lacking}`}
        side={side} shown={shown} levels={levels} settings={settings} q={q}
      />
    </section>
  )
}

function SideCards({ side, shown, levels, settings, q }: {
  side: TradeSide
  shown: Stack[]
  levels: Map<number, CardLevel>
  settings: CardSettings
  q: string
}) {
  const [limit, setLimit] = useState(PAGE)
  const { picked, onPick } = side
  const full = picked.length >= TRADE_MAX
  const chosen = useMemo(() => new Set(picked.map((p) => p.id)), [picked])

  // The next copy to give: the one searched for by its id, otherwise the newest, so that
  // the oldest stays with its owner; signed ones last.
  function add(s: Stack) {
    const free = partingOrder(s.copies).filter((c) => !chosen.has(c.id))
    const next = free.find((c) => hasCopy({ ...s, copies: [c] }, q)) ?? free[0]
    if (next && !full) onPick([...picked, { key: s.key, id: next.id, signed: next.signed }])
  }
  function removeOne(s: Stack) {
    const last = picked.filter((p) => p.key === s.key).pop()
    onPick(picked.filter((p) => p !== last))
  }

  return (
    <div
      onScroll={(e) => {
        const { scrollTop, clientHeight, scrollHeight } = e.currentTarget
        if (limit < shown.length && scrollTop + clientHeight > scrollHeight - 600) setLimit(limit + PAGE)
      }}
      className="h-[55vh] sm:h-[75vh] overflow-y-auto overflow-x-hidden scheme-dark rounded-xl border border-neutral-800 bg-neutral-950/40 p-1 sm:p-2"
    >
      {side.loaded && shown.length === 0 && (
        <p className="text-neutral-500 text-sm py-6 text-center">{side.stacks.length ? txt.nothing : side.empty}</p>
      )}
      <div className="grid grid-cols-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-1">
        {shown.slice(0, limit).map((s) => {
          const n = picked.filter((p) => p.key === s.key).length
          return (
            <div key={s.key} className={`p-1 rounded-lg ${n ? 'bg-violet-600/40 ring-1 ring-violet-500' : 'hover:bg-neutral-800'}`}>
              <button
                type="button"
                aria-pressed={n > 0}
                disabled={full && n === 0}
                onClick={() => (n ? onPick(picked.filter((p) => p.key !== s.key)) : add(s))}
                className="block w-full"
              >
                <CardView card={s} copyId={shownCopy(s).id} signed={shownCopy(s).signed} level={levels.get(s.levelId)!} />
              </button>
              <p title={txt.valueTitle} className="mt-1 text-xs leading-tight text-neutral-200">{txt.valueOf(cardPoints(settings, asShown(s)))}</p>
              <div className="flex flex-wrap items-center gap-1 mt-1 min-h-5 text-xs text-neutral-400">
                {n > 0 && s.count > 1 ? (
                  <Stepper n={n} max={s.count} full={full} onFewer={() => removeOne(s)} onMore={() => add(s)} />
                ) : (
                  <><span className="text-white font-bold">×{s.count}</span><TypeDots types={s.types} /><SignedTag signed={shownCopy(s).signed} level={levels.get(s.levelId)!} /></>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
