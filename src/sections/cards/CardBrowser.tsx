import { useCallback, useMemo, useState } from 'react'
import { CARD_TYPES, RARITIES, cardKey, cardPoints, bestChance, hasSpecialCard, likelihood, sellValue, typeMultiplier, type CardId, type CardSettings, type CopyRef, type PoolCard } from './rules'
import { levelMatches } from '../ltcl/ltclLevels'
import { asShown, hasCopy, hasSigned, isVintage, partingOrder, plainOf, idsIn, setFavorite, shownCopy, typeSets, useCategories, usePools, type CardLevel, type Stack } from './data'
import { errorText, txt } from './text'
import { Button, Select, Stepper, inputCls, panelCls } from './ui'
import CardView from './CardView'
import CardDialog from './CardDialog'
import FilterList from './FilterList'
import Paged from './Paged'
import SellPicked from './SellPicked'
import SignedWindow from './SignedWindow'
import { SignedTag } from './Marks'
import { CategoryChips, ProgressRing } from './Categories'
import TypeDots from './TypeDots'
import { SIGNED_COLOURS, TYPE_COLOURS } from './effects'

// One tile of the grid: a level (showing its best matching card) or, in the
// "every version" view, a single card.
interface Tile {
  key: string
  level: CardLevel
  card: CardId
  stack: Stack | null // null: not owned
  others: number // further owned versions of the level
  autograph?: string // of a signed card that isn't owned: the id of its autograph
}

const SIGNED = 'signed' // the filter for cards with an autograph, which stands among the types

const rarityRank = (id: string) => RARITIES.findIndex((r) => r.id === id)

// Which cards are shown: the buttons at the top, and what narrows the owned ones down further.
const SHOW: [id: string, name: string][] = [['owned', txt.showOwned], ['missing', txt.showMissing], ['all', txt.allOfThem], ['favorites', `★ ${txt.showFavorites}`]]
const ONLY: [id: string, name: string][] = [['', txt.onlyAny], ['duplicates', txt.showDuplicates], ['vintage', txt.vintageOnly], ['signed', txt.showSigned]]
// Each order gives a tile a number, and the lowest go first; equal ones go by their place in the
// LTCL. Cards the player doesn't have go last in the ones that only make sense for owned cards.
const byPlacement = (a: Tile, b: Tile) => (a.level === b.level ? 0
  : (a.level.placement ?? Infinity) - (b.level.placement ?? Infinity) || a.level.name.localeCompare(b.level.name))
const valued = ({ card, stack, autograph }: Tile) => (stack ? asShown(stack) : { ...card, signed: autograph ? { id: autograph, n: 0 } : undefined })
const SORTS: Record<string, { label: string; order: (t: Tile, s: CardSettings, hardness: (card: CardId, level: CardLevel) => number) => number }> = {
  placement: { label: txt.sortPlacement, order: () => 0 },
  newest: { label: txt.sortNewest, order: (t) => -(t.stack?.lastAt ?? 0) },
  oldest: { label: txt.sortOldest, order: (t) => t.stack?.firstAt ?? Infinity },
  rarity: { label: txt.sortRarity, order: (t) => -rarityRank(t.card.rarity) },
  type: { label: txt.sortType, order: (t, s) => { const times = typeMultiplier(s, t.card.types); return t.stack ? -times : 1 / times } },
  hardest: { label: txt.sortHardest, order: (t, _, hardness) => -hardness(t.card, t.level) },
  points: { label: txt.sortPoints, order: (t, s) => -cardPoints(s, valued(t)) },
  sell: { label: txt.sortSell, order: (t, s) => -sellValue(s, valued(t)) },
  duplicates: { label: txt.sortDuplicates, order: (t) => -(t.stack?.count ?? 0) },
}

// What also shows cards that aren't owned. There are thousands of them, so until a type is chosen a
// level counts as owned with any version, and the others are shown by their card without types.
const canMiss = (show: string) => show === 'all' || show === 'missing'

// What can't be shown while cards are picked for selling.
const NOT_FOR_SALE = ['all', 'missing', 'favorites']

// How hard a card is to draw: one in how many. 0 for cards that packs no longer hold, so they
// go last. It is the same for all levels of a rarity in the same packs, so it is worked out once for them.
function hardnessIn(pools: PoolCard[][], settings: CardSettings) {
  const known = new Map<string, number>()
  const packsOf = new Map<number, string>()
  pools.forEach((pool, i) => pool.forEach(({ levelId: id }) => packsOf.set(id, `${packsOf.get(id) ?? ''},${i}`)))
  return (card: CardId, level: CardLevel) => {
    const packs = packsOf.get(level.levelId)
    if (!packs || level.rarity !== card.rarity) return 0
    const kind = `${packs} ${card.rarity} ${hasSpecialCard(level)} ${card.types.join()}`
    let found = known.get(kind)
    if (found === undefined) {
      const chance = bestChance(pools, settings, card)
      known.set(kind, found = chance && 1 / chance)
    }
    return found
  }
}

// Every card that could be owned but isn't, of each level: those with the fewest types first, then
// the signed ones.
function notOwned(levels: Map<number, CardLevel>, pools: PoolCard[][], stacks: Stack[]) {
  const inPacks = idsIn(pools)
  const keys = new Set(stacks.map((s) => s.key))
  const marks = new Set(stacks.flatMap((s) => s.copies.flatMap((c) => c.signed?.id ?? [])))
  const found = new Map<CardLevel, Tile[]>()
  for (const level of levels.values()) {
    const { levelId, rarity } = level
    if (!rarity || !inPacks.has(levelId)) continue
    const tiles = typeSets(level).flatMap((types): Tile[] => {
      const card = { levelId, rarity, types }
      const key = cardKey(card)
      return keys.has(key) ? [] : [{ key, level, card, stack: null, others: 0 }]
    })
    for (const [id, a] of Object.entries(level.autographs)) {
      if (marks.has(id) || !(a.open || a.given) || (a.type === 'special' && !hasSpecialCard(level))) continue
      tiles.push({ key: `${levelId}_${id}`, level, card: { levelId, rarity, types: [a.type] }, stack: null, others: 0, autograph: id })
    }
    found.set(level, tiles)
  }
  return found
}

// The star in the corner of a card. The owner marks favorites with it; others only see it
// on the marked ones.
function FavoriteStar({ stack, ownerUid, onError }: { stack: Stack; ownerUid: string | undefined; onError: (message: string) => void }) {
  const place = 'absolute z-20 top-1 right-1 size-8 grid place-items-center rounded-full text-lg leading-none'
  const marked = 'bg-black/60 text-amber-400'
  if (!ownerUid) return stack.favorite ? <span title={txt.unfavorite} className={`${place} ${marked} pointer-events-none`}>★</span> : null
  const label = stack.favorite ? txt.unfavorite : txt.favorite
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={stack.favorite}
      onClick={() => setFavorite(ownerUid, stack.key, !stack.favorite).then(() => onError(''), (e) => onError(errorText(e)))}
      className={`${place} transition-opacity ${stack.favorite ? marked
        : 'bg-black/50 text-white/80 hover:text-amber-400 focus-visible:opacity-100 group-hover:opacity-100 pointer-fine:opacity-0'}`}
    >
      {stack.favorite ? '★' : '☆'}
    </button>
  )
}

// A card that can be picked for selling; `n` of its copies are.
function PickTile({ stack, level, n, onToggle, onFewer, onMore }: {
  stack: Stack
  level: CardLevel
  n: number
  onToggle: (stack: Stack, n: number) => void
  onFewer: (stack: Stack) => void
  onMore: (stack: Stack) => void
}) {
  const shown = shownCopy(stack)
  return (
    <div className={`relative rounded-xl p-1 -m-1 ${n ? 'bg-violet-600/40 ring-2 ring-violet-500' : 'hover:bg-neutral-800'}`}>
      <button type="button" aria-pressed={n > 0} onClick={() => onToggle(stack, n)} className="block w-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
        <CardView card={stack} copyId={shown.id} signed={shown.signed} level={level} />
      </button>
      <div className="flex items-center gap-2 px-1 mt-2 h-5 text-xs text-neutral-400">
        {n > 0 && stack.count > 1
          ? <Stepper n={n} max={stack.count} onFewer={() => onFewer(stack)} onMore={() => onMore(stack)} />
          : <><span className="text-white font-bold">×{stack.count}</span><TypeDots types={stack.types} /><SignedTag signed={shown.signed} level={level} /></>}
      </div>
    </div>
  )
}

export default function CardBrowser({ levels, stacks, settings, ownerUid, deleteFrom, picked: pickedBefore, onPick }: {
  levels: Map<number, CardLevel>
  stacks: Stack[]
  settings: CardSettings
  ownerUid: string | undefined // set when the visitor looks at their own cards
  deleteFrom?: string // whose cards these are, when the visitor may delete them
  picked: CopyRef[] | null // while the owner picks cards to sell
  onPick: (picked: CopyRef[] | null) => void
}) {
  const [search, setSearch] = useState('')
  // Starts with the owned cards; an empty collection shows what there is to collect.
  const [showChosen, setShow] = useState(stacks.length ? 'owned' : 'all')
  const [rarities, setRarities] = useState<string[]>([])
  const [types, setTypes] = useState<string[]>([])
  const [chosenCategory, setCategory] = useState('')
  const [only, setOnly] = useState('')
  const [lists, setLists] = useState(false) // on small screens the lists open with a button
  const [sort, setSort] = useState('placement')
  const [groupChosen, setGroup] = useState('levels')
  const [error, setError] = useState('')
  const [open, setOpen] = useState<{ levelId: number; card: CardId; autograph?: string } | null>(null)

  // While picking, every owned version stands on its own and nothing else is shown. Favorites
  // can't be sold, so they are left out.
  const picking = pickedBefore !== null
  const show = picking && NOT_FOR_SALE.includes(showChosen) ? 'owned' : showChosen
  const group = picking ? 'versions' : groupChosen
  // Copies that are gone since (sold or traded away) or became favorites are no longer picked.
  const picked = useMemo(() => {
    const ids = new Set(stacks.filter((s) => !s.favorite).flatMap((s) => s.copies.map((c) => c.id)))
    return (pickedBefore ?? []).filter((p) => ids.has(p.id))
  }, [pickedBefore, stacks])
  // The newest copies go first, so that the oldest stays, and signed ones last.
  function pickOne(s: Stack) {
    const next = partingOrder(s.copies).find((c) => !picked.some((p) => p.id === c.id))
    if (next) onPick([...picked, { key: s.key, id: next.id }])
  }
  function unpickOne(s: Stack) {
    const last = picked.filter((p) => p.key === s.key).pop()
    onPick(picked.filter((p) => p !== last))
  }

  const pools = usePools(levels)
  const hardness = useMemo(() => hardnessIn(pools, settings), [pools, settings])

  const { list: categories, of: categoriesOf } = useCategories(levels, pools)
  const chosen = categories.find((c) => c.id === chosenCategory) // none: all of them
  const category = chosen?.id

  // How many levels each of the buttons at the top has, whatever the other filters. Cards that packs no
  // longer hold are owned ones, but not a part of what there is to collect.
  const owned = useMemo(() => new Set(stacks.map((s) => s.levelId)), [stacks])
  const counts = useMemo(() => {
    const inCategory = (levelId: number) => levels.has(levelId) && (!category || categoriesOf(levelId).includes(category))
    const toCollect = chosen?.levelIds ?? [...idsIn(pools)]
    const have = toCollect.filter((id) => owned.has(id)).length
    const mine = [...owned].filter(inCategory).length
    const missing = toCollect.length - have
    return {
      have, toCollect: toCollect.length, owned: mine, missing, all: mine + missing,
      favorites: new Set(stacks.filter((s) => s.favorite && inCategory(s.levelId)).map((s) => s.levelId)).size,
    } as Record<string, number>
  }, [levels, pools, stacks, owned, category, chosen, categoriesOf])

  const withMissing = canMiss(show)
  const missingOf = useMemo(() => (withMissing ? notOwned(levels, pools, stacks) : new Map<CardLevel, Tile[]>()), [withMissing, levels, pools, stacks])

  // The tiles of one choice of rarities and types. No choice means any, but see `canMiss`.
  const tilesOf = useCallback((rarities: string[], types: string[]) => {
    const byLevel = new Map<number, Stack[]>()
    for (const s of stacks) byLevel.set(s.levelId, [...(byLevel.get(s.levelId) ?? []), s])

    const q = search.trim().toLowerCase()
    const fitsRarity = (card: CardId) => !rarities.length || rarities.includes(card.rarity)
    // A card fits when it has all the chosen types and no others. An autograph counts as a type,
    // but alone it may be on any card.
    const typed = types.filter((t) => t !== SIGNED)
    const fitsTypes = (of: string[], signed: boolean) => signed === types.includes(SIGNED) &&
      ((signed && !typed.length) || (of.length === typed.length && of.every((t) => typed.includes(t))))
    // Copies with an autograph and without one are in the same stack.
    const fits = (s: Stack) => fitsRarity(s) &&
      ((hasSigned(s) && fitsTypes(s.types, true)) || (plainOf(s.copies) > 0 && fitsTypes(s.types, false)))
    // Which version stands for its level: a special card, then a signed one, then the one that is
    // the hardest to draw. Vintage ones too are compared by how often their kind is drawn now.
    const best = (level: CardLevel) => (a: Stack, b: Stack) =>
      Number(b.types.includes('special')) - Number(a.types.includes('special')) ||
      Number(hasSigned(b)) - Number(hasSigned(a)) ||
      likelihood(settings, a, hasSpecialCard(level)) - likelihood(settings, b, hasSpecialCard(level)) ||
      typeMultiplier(settings, b.types) - typeMultiplier(settings, a.types)

    const out: Tile[] = []
    for (const level of levels.values()) {
      if (category && !categoriesOf(level.levelId).includes(category)) continue
      const owned = byLevel.get(level.levelId) ?? []
      const named = !q || levelMatches(level, q)
      if (!named && !owned.some((s) => hasCopy(s, q))) continue
      const matching = owned
        .filter((s) => !picking || !s.favorite)
        .filter((s) => (named || hasCopy(s, q)) && (types.length ? fits(s) : fitsRarity(s)))
        .filter((s) => show !== 'favorites' || s.favorite)
        .filter((s) =>
          only === 'duplicates' ? s.count > 1
            : only === 'vintage' ? isVintage(s, level)
              : only === 'signed' ? hasSigned(s)
                : true)
        .sort(best(level))
      if (matching.length && show !== 'missing') {
        const shown = group === 'levels' ? matching.slice(0, 1) : matching
        for (const s of shown) {
          out.push({ key: s.key, level, card: s, stack: s, others: group === 'levels' ? owned.length - 1 : 0 })
        }
      }
      if (!named || (types.length ? group === 'levels' && matching.length : owned.length)) continue
      const missing = (missingOf.get(level) ?? []).filter((t) => fitsRarity(t.card) && fitsTypes(t.card.types, !!t.autograph))
      out.push(...(group === 'levels' ? missing.slice(0, 1) : missing))
    }
    return out
  }, [levels, stacks, missingOf, settings, search, show, only, group, picking, category, categoriesOf])

  const tiles = useMemo(() => {
    const { order } = SORTS[sort]
    return tilesOf(rarities, types)
      .map((tile): [number, Tile] => [order(tile, settings, hardness), tile])
      .sort(([m, a], [n, b]) => m - n || byPlacement(a, b))
      .map(([, tile]) => tile)
  }, [tilesOf, rarities, types, sort, settings, hardness])

  // Next to each filter: how many cards choosing it would show, the other list as it is. Only one
  // rarity at a time is counted, but a type together with the chosen ones.
  const rarityOptions = useMemo(() => RARITIES.map((r) => (
    { id: r.id, name: r.name, colours: [r.color], count: tilesOf([r.id], types).length }
  )), [tilesOf, types])
  const typeOptions = useMemo(() => [
    ...CARD_TYPES.map((t) => ({ id: t.id, name: t.name, colours: TYPE_COLOURS[t.id] })),
    { id: SIGNED, name: txt.signed, colours: SIGNED_COLOURS },
  ].map((o) => ({ ...o, count: tilesOf(rarities, types.includes(o.id) ? types : [...types, o.id]).length })), [tilesOf, rarities, types])

  const view = JSON.stringify([search, show, only, group, sort, rarities, types, category, picking])
  const filtered = rarities.length + types.length
  const nothingYet = ![...levels.values()].some((l) => l.rarity)
  const opened = open && levels.get(open.levelId)
  const autograph = open?.autograph && opened ? opened.autographs[open.autograph] : undefined

  return (
    <>
      {categories.length > 1 && <CategoryChips categories={categories} chosen={category ?? ''} onChoose={setCategory} owned={owned} />}
      <div className={`${panelCls} grid grid-cols-2 sm:grid-cols-4 gap-3 items-end`}>
        <div className="col-span-full flex flex-wrap items-center justify-between gap-x-6 gap-y-3 mb-1">
          <div className="flex items-center gap-4 min-w-0">
            <ProgressRing picture={(chosen ?? categories[0])?.picture ?? null} have={counts.have} all={counts.toCollect} size={64} />
            <div className="min-w-0">
              <h2 className="text-white text-xl sm:text-2xl font-bold wrap-break-word">{(chosen ?? (categories.length === 1 ? categories[0] : undefined))?.name ?? txt.allCategories}</h2>
              <p className="text-neutral-400 text-sm font-medium">{txt.collected(counts.have, counts.toCollect)}</p>
            </div>
          </div>
          <div role="group" aria-label={txt.filterLabel} className="w-full sm:w-auto grid grid-cols-2 sm:flex rounded-xl bg-neutral-800/60 p-0.5">
            {SHOW.filter(([id]) => !picking || !NOT_FOR_SALE.includes(id)).map(([id, name]) => (
              <button
                key={id} type="button" aria-pressed={show === id}
                onClick={() => { setShow(id); if (canMiss(id)) setOnly('') }}
                className={`px-1 sm:px-3 md:px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${show === id ? 'bg-neutral-700 text-white' : 'text-neutral-400 hover:text-white'}`}
              >
                {name} <span className="ml-1 font-medium text-neutral-500 tabular-nums">{counts[id].toLocaleString('lt-LT')}</span>
              </button>
            ))}
          </div>
        </div>
        <input
          type="search"
          placeholder={txt.searchCards}
          aria-label={txt.searchCards}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputCls} min-w-0`}
        />
        {/* Only owned cards can be any of these. */}
        <Select label={txt.onlyLabel} value={only} onChange={(to) => { setOnly(to); if (to && canMiss(show)) setShow('owned') }} options={ONLY} />
        <Select label={txt.sortLabel} value={sort} onChange={setSort}
          options={Object.entries(SORTS).map(([id, s]): [string, string] => [id, s.label])} />
        {!picking && (
          <Select label={txt.groupLabel} value={group} onChange={setGroup}
            options={[['levels', txt.groupLevels], ['versions', txt.groupVersions]]} />
        )}
      </div>

      {error && <p className="text-red-400 text-sm">{error}</p>}
      <div className="flex flex-col lg:flex-row gap-4 lg:items-start">
        <div className="lg:w-56 shrink-0">
          <Button aria-expanded={lists} onClick={() => setLists(!lists)} className="lg:hidden w-full">
            {txt.rarityAndType}{filtered > 0 && ` (${filtered})`}
          </Button>
          <div className={`${lists ? 'grid mt-3' : 'hidden'} lg:grid lg:mt-0 sm:grid-cols-2 lg:grid-cols-1 gap-4 items-start`}>
            <FilterList title={txt.rarityLabel} options={rarityOptions} chosen={rarities} onChange={setRarities} />
            <FilterList title={txt.typeLabel} hint={withMissing ? txt.anyVersion : undefined} options={typeOptions} chosen={types} onChange={setTypes} />
          </div>
        </div>
        {tiles.length === 0 ? (
          <p className="text-neutral-500 text-center py-16 grow">{nothingYet ? txt.noCards : txt.nothing}</p>
        ) : (
          <Paged items={tiles} view={view} className="grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
            {(tile) => picking && tile.stack ? (
              <PickTile
                key={tile.key} stack={tile.stack} level={tile.level} n={picked.filter((p) => p.key === tile.key).length}
                onToggle={(s, n) => (n ? onPick(picked.filter((p) => p.key !== s.key)) : pickOne(s))}
                onFewer={unpickOne} onMore={pickOne}
              />
            ) : (
              <div key={tile.key} className="group relative">
                <button
                  type="button"
                  onClick={() => setOpen({ levelId: tile.level.levelId, card: tile.card, autograph: tile.autograph })}
                  className="w-full flex flex-col gap-2 text-left rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  <CardView card={tile.card} copyId={tile.stack ? shownCopy(tile.stack).id : undefined} signed={tile.stack ? shownCopy(tile.stack).signed : undefined} level={tile.level} missing={!tile.stack} mark={tile.autograph ? tile.level.autographs[tile.autograph].mark : undefined} />
                  <span className="flex items-center gap-2 px-1 text-xs text-neutral-400 h-4 w-full">
                    {tile.stack ? (
                      <>
                        <span className="text-white font-bold">×{tile.stack.count}</span>
                        <TypeDots types={tile.card.types} />
                        <SignedTag signed={shownCopy(tile.stack).signed} level={tile.level} />
                        {tile.others > 0 && <span className="ml-auto truncate">{txt.moreVersions(tile.others)}</span>}
                      </>
                    ) : (
                      <>
                        {txt.notOwned}
                        <TypeDots types={tile.card.types} />
                        {tile.autograph && <span className="text-amber-300 font-semibold truncate">{txt.signed}</span>}
                      </>
                    )}
                  </span>
                </button>
                {tile.stack && <FavoriteStar stack={tile.stack} ownerUid={ownerUid} onError={setError} />}
              </div>
            )}
          </Paged>
        )}
      </div>

      {picking && (
        <SellPicked picked={picked} stacks={stacks} levels={levels} settings={settings} onDone={() => onPick(null)} />
      )}
      {open && opened && autograph ? (
        <SignedWindow id={open.autograph!} level={opened} autograph={autograph} left={autograph.run - autograph.given} onClose={() => setOpen(null)} />
      ) : open && opened && (
        <CardDialog
          key={open.levelId}
          level={opened}
          first={open.card}
          mine={!!ownerUid}
          stacks={stacks.filter((s) => s.levelId === open.levelId)}
          pools={pools}
          settings={settings}
          ownerUid={ownerUid}
          deleteFrom={deleteFrom}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
