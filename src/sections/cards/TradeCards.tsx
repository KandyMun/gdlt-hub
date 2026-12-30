import { useMemo, useState } from 'react'
import { CARD_TYPES, RARITIES, TRADE_MAX, cardPoints, type CardSettings, type CopyRef } from './rules'
import { levelMatches } from '../ltcl/ltclLevels'
import { hasCopy, type CardLevel, type Stack } from './data'
import { txt } from './text'
import { Button, Select, inputCls } from './ui'
import CardView from './CardView'
import TypeDots from './TypeDots'

// Choosing the cards of a trade: the collections of both players next to each other, from
// the most common cards to the rarest. The search, rarity and type are for both; duplicates
// and what the other one lacks are switched for each player on their own.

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

export default function TradeCards({ you, them, levels, settings }: {
  you: TradeSide
  them: TradeSide
  levels: Map<number, CardLevel>
  settings: CardSettings
}) {
  const [search, setSearch] = useState('')
  const [rarity, setRarity] = useState(ANY)
  const [type, setType] = useState(ANY)
  const q = search.trim().toLowerCase()

  // The cards of one player that pass the shared filters.
  const shownOf = (stacks: Stack[]) => {
    const rank = (s: Stack) => RARITIES.findIndex((r) => r.id === s.rarity)
    return stacks
      .filter((s) => {
        const level = levels.get(s.levelId)
        return level
          && (!q || levelMatches(level, q) || hasCopy(s, q))
          && (rarity === ANY || s.rarity === rarity)
          && (type === ANY || (type === NO_TYPE ? s.types.length === 0 : s.types.includes(type)))
      })
      .sort((a, b) => rank(a) - rank(b) || cardPoints(settings, a) - cardPoints(settings, b)
        || levels.get(a.levelId)!.name.localeCompare(levels.get(b.levelId)!.name))
  }

  const filters = `${q} ${rarity} ${type}`
  return (
    <div className="mt-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <input
          type="search" placeholder={txt.searchCards} aria-label={txt.searchCards}
          value={search} onChange={(e) => setSearch(e.target.value)}
          className={`${inputCls} min-w-0 col-span-2`}
        />
        <Select label={txt.rarityLabel} value={rarity} onChange={setRarity}
          options={[[ANY, txt.anyRarity], ...RARITIES.map((r): [string, string] => [r.id, r.name])]} />
        <Select label={txt.typeLabel} value={type} onChange={setType}
          options={[[ANY, txt.anyType], [NO_TYPE, txt.noType], ...CARD_TYPES.map((t): [string, string] => [t.id, t.name])]} />
      </div>
      <div className="grid sm:grid-cols-2 gap-5 mt-4">
        <Side side={you} fitting={shownOf(you.stacks)} other={them.stacks} filters={filters} levels={levels} q={q} />
        <Side side={them} fitting={shownOf(them.stacks)} other={you.stacks} filters={filters} levels={levels} q={q} />
      </div>
    </div>
  )
}

// One player's cards with the two filters of their own.
function Side({ side, fitting, other, filters, levels, q }: {
  side: TradeSide
  fitting: Stack[] // the cards that pass the shared filters
  other: Stack[] // what the other player has
  filters: string // the shared filters as text
  levels: Map<number, CardLevel>
  q: string
}) {
  const [duplicates, setDuplicates] = useState(false)
  const [lacking, setLacking] = useState(false)
  const theirs = useMemo(() => new Set(other.map((s) => s.key)), [other])
  const shown = fitting.filter((s) => (!duplicates || s.count > 1) && (!lacking || !theirs.has(s.key)))

  return (
    <section aria-label={side.title} className="min-w-0 flex flex-col">
      <h3 className="text-neutral-300 text-sm font-medium mb-2 truncate">
        {side.title} <span className="text-neutral-500">{side.loaded && shown.length.toLocaleString('lt-LT')}</span>
      </h3>
      <div className="flex flex-wrap gap-2 mb-3">
        <Button look={duplicates ? 'main' : 'plain'} aria-pressed={duplicates} onClick={() => setDuplicates(!duplicates)}>{txt.showDuplicates}</Button>
        <Button look={lacking ? 'main' : 'plain'} aria-pressed={lacking} onClick={() => setLacking(!lacking)}>{side.lacks}</Button>
      </div>
      {/* A changed filter begins the list anew, from its top. */}
      <SideCards key={`${filters} ${duplicates} ${lacking}`} side={side} shown={shown} levels={levels} q={q} />
    </section>
  )
}

function SideCards({ side, shown, levels, q }: { side: TradeSide; shown: Stack[]; levels: Map<number, CardLevel>; q: string }) {
  const [limit, setLimit] = useState(PAGE)
  const { picked, onPick } = side
  const full = picked.length >= TRADE_MAX
  const chosen = useMemo(() => new Set(picked.map((p) => p.id)), [picked])

  // The next copy to give: the one searched for by its id, otherwise the newest, so that
  // the oldest stays with its owner.
  function add(s: Stack) {
    const free = s.copies.filter((c) => !chosen.has(c.id)).reverse()
    const next = free.find((c) => hasCopy({ ...s, copies: [c] }, q)) ?? free[0]
    if (next && !full) onPick([...picked, { key: s.key, id: next.id }])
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
                <CardView card={s} copyId={s.copies[0].id} level={levels.get(s.levelId)!} />
              </button>
              <div className="flex flex-wrap items-center gap-1 mt-1 min-h-5 text-xs text-neutral-400">
                {n > 0 && s.count > 1 ? (
                  <span className="flex items-center justify-between w-full text-white font-semibold tabular-nums">
                    <button type="button" aria-label={txt.fewer} onClick={() => removeOne(s)} className="size-5 rounded bg-neutral-700 hover:bg-neutral-600 leading-none">−</button>
                    {n}/{s.count}
                    <button type="button" aria-label={txt.more} disabled={full || n === s.count} onClick={() => add(s)} className="size-5 rounded bg-neutral-700 hover:bg-neutral-600 disabled:opacity-40 leading-none">+</button>
                  </span>
                ) : (
                  <><span className="text-white font-bold">×{s.count}</span><TypeDots types={s.types} /></>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
