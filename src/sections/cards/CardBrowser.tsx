import { useCallback, useMemo, useState } from 'react'
import { CARD_TYPES, RARITIES, cardKey, cardPoints, exactChance, hasSpecialCard, sellValue, typeMultiplier, type CardId, type CardSettings, type CopyRef } from './rules'
import { levelMatches } from '../ltcl/ltclLevels'
import { asShown, hasCopy, hasSigned, isVintage, partingOrder, poolOf, setFavorite, shownCopy, type CardLevel, type Stack } from './data'
import { errorText, txt } from './text'
import { Button, Select, Stepper, inputCls, panelCls } from './ui'
import CardView from './CardView'
import CardDialog from './CardDialog'
import FilterList from './FilterList'
import SellPicked from './SellPicked'
import { SignedTag } from './Marks'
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
}

const NO_TYPE = 'none' // the filter for cards without any type
const SIGNED = 'signed' // …and for the ones with an autograph, which stands among the types

const rarityRank = (id: string) => RARITIES.findIndex((r) => r.id === id)

const SHOW: Record<string, string> = {
  all: txt.showAll, owned: txt.showOwned, missing: txt.showMissing,
  duplicates: txt.showDuplicates, favorites: txt.showFavorites, vintage: txt.vintageOnly, signed: txt.showSigned,
}
// Each order compares two tiles; cards the player doesn't have go last in the
// ones that only make sense for owned cards.
const byPlacement = (a: Tile, b: Tile) =>
  (a.level.placement ?? Infinity) - (b.level.placement ?? Infinity) || a.level.name.localeCompare(b.level.name)
const valued = ({ card, stack }: Tile) => (stack ? asShown(stack) : card)
const SORTS: Record<string, { label: string; compare: (a: Tile, b: Tile, s: CardSettings, hardness: (card: CardId) => number) => number }> = {
  placement: { label: txt.sortPlacement, compare: byPlacement },
  newest: { label: txt.sortNewest, compare: (a, b) => (b.stack?.lastAt ?? 0) - (a.stack?.lastAt ?? 0) },
  oldest: { label: txt.sortOldest, compare: (a, b) => (a.stack?.firstAt ?? Infinity) - (b.stack?.firstAt ?? Infinity) },
  rarity: { label: txt.sortRarity, compare: (a, b) => rarityRank(b.card.rarity) - rarityRank(a.card.rarity) },
  type: {
    label: txt.sortType,
    compare: (a, b, s) => (b.stack ? typeMultiplier(s, b.card.types) : 0) - (a.stack ? typeMultiplier(s, a.card.types) : 0),
  },
  hardest: { label: txt.sortHardest, compare: (a, b, _, hardness) => hardness(b.card) - hardness(a.card) },
  points: { label: txt.sortPoints, compare: (a, b, s) => cardPoints(s, valued(b)) - cardPoints(s, valued(a)) },
  sell: { label: txt.sortSell, compare: (a, b, s) => sellValue(s, valued(b)) - sellValue(s, valued(a)) },
  duplicates: { label: txt.sortDuplicates, compare: (a, b) => (b.stack?.count ?? 0) - (a.stack?.count ?? 0) },
}

// What can't be shown while cards are picked for selling.
const NOT_FOR_SALE = ['all', 'missing', 'favorites']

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
  const [lists, setLists] = useState(false) // on small screens the lists open with a button
  const [sort, setSort] = useState('placement')
  const [groupChosen, setGroup] = useState('levels')
  const [error, setError] = useState('')
  const [open, setOpen] = useState<{ levelId: number; card: CardId } | null>(null)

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

  const pool = useMemo(() => poolOf(levels), [levels])
  // How hard a card is to draw: one in how many. 0 for cards that packs no longer hold, so
  // they go last. Worked out ahead for the owned ones, which are compared many times.
  const hardness = useMemo(() => {
    const oneInOf = (card: CardId) => {
      const chance = exactChance(pool, settings, card)
      return chance && 1 / chance
    }
    const owned = new Map(stacks.map((s) => [s.key, oneInOf(s)]))
    return (card: CardId) => owned.get(cardKey(card)) ?? oneInOf(card)
  }, [pool, settings, stacks])

  // The tiles of one choice of rarities and types; no choice means any.
  const tilesOf = useCallback((rarities: string[], types: string[]) => {
    const byLevel = new Map<number, Stack[]>()
    for (const s of stacks) byLevel.set(s.levelId, [...(byLevel.get(s.levelId) ?? []), s])

    const q = search.trim().toLowerCase()
    const fitsRarity = (card: CardId) => !rarities.length || rarities.includes(card.rarity)
    const fits = (card: CardId) =>
      fitsRarity(card) &&
      (!types.length || (card.types.length ? card.types.some((t) => types.includes(t)) : types.includes(NO_TYPE)))
    // Which version stands for its level: the hardest one to draw, when sorted by that.
    const best = (a: Stack, b: Stack) =>
      (sort === 'hardest' ? hardness(b) - hardness(a) : 0) ||
      Number(b.favorite) - Number(a.favorite) ||
      Number(!!shownCopy(b).signed) - Number(!!shownCopy(a).signed) ||
      rarityRank(b.rarity) - rarityRank(a.rarity) ||
      typeMultiplier(settings, b.types) - typeMultiplier(settings, a.types)

    const out: Tile[] = []
    for (const level of levels.values()) {
      const owned = byLevel.get(level.levelId) ?? []
      if (q && !levelMatches(level, q) && !owned.some((s) => hasCopy(s, q))) continue
      const matching = owned
        .filter((s) => !picking || !s.favorite)
        .filter((s) => fits(s) || (fitsRarity(s) && types.includes(SIGNED) && hasSigned(s)))
        .filter((s) =>
          show === 'duplicates' ? s.count > 1
            : show === 'favorites' ? s.favorite
              : show === 'vintage' ? isVintage(s, level)
                : show === 'signed' ? hasSigned(s)
                  : true)
        .sort(best)
      if (matching.length && show !== 'missing') {
        const shown = group === 'levels' ? matching.slice(0, 1) : matching
        for (const s of shown) {
          out.push({ key: s.key, level, card: s, stack: s, others: group === 'levels' ? owned.length - 1 : 0 })
        }
      }
      // A level counts as collected with any version, so it is only missing
      // when no card of it is owned at all.
      const canMiss = show === 'all' || show === 'missing'
      if (canMiss && owned.length === 0 && level.onList && level.rarity) {
        // Shown as the first chosen type that the level can have.
        const type = !types.length || types.includes(NO_TYPE) ? undefined
          : CARD_TYPES.find((t) => types.includes(t.id) && (!t.needsAnimation || hasSpecialCard(level)))
        const card = { levelId: level.levelId, rarity: level.rarity, types: type ? [type.id] : [] }
        if (fits(card)) out.push({ key: `${level.levelId}`, level, card, stack: null, others: 0 })
      }
    }
    return out
  }, [levels, stacks, settings, search, show, group, sort, hardness, picking])

  const tiles = useMemo(() => {
    const { compare } = SORTS[sort]
    return tilesOf(rarities, types).sort((a, b) => compare(a, b, settings, hardness) || byPlacement(a, b))
  }, [tilesOf, rarities, types, sort, settings, hardness])

  // Next to each filter: how many cards choosing only it would show, the other list as it is.
  const rarityOptions = useMemo(() => RARITIES.map((r) => (
    { id: r.id, name: r.name, colours: [r.color], count: tilesOf([r.id], types).length }
  )), [tilesOf, types])
  const typeOptions = useMemo(() => [{ id: NO_TYPE, name: txt.noType, colours: ['#3f3f46'] },
    ...CARD_TYPES.map((t) => ({ id: t.id, name: t.name, colours: TYPE_COLOURS[t.id] })),
    { id: SIGNED, name: txt.signed, colours: SIGNED_COLOURS },
  ].map((o) => ({ ...o, count: tilesOf(rarities, [o.id]).length })), [tilesOf, rarities])

  const nothingYet = ![...levels.values()].some((l) => l.rarity)
  const opened = open && levels.get(open.levelId)

  return (
    <>
      <div className={`${panelCls} grid grid-cols-2 sm:grid-cols-4 gap-3 items-end`}>
        <input
          type="search"
          placeholder={txt.searchCards}
          aria-label={txt.searchCards}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputCls} min-w-0`}
        />
        <Select label={txt.filterLabel} value={show} onChange={setShow}
          options={Object.entries(SHOW).filter(([id]) => !picking || !NOT_FOR_SALE.includes(id))} />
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
            {txt.rarityAndType}{rarities.length + types.length > 0 && ` (${rarities.length + types.length})`}
          </Button>
          <div className={`${lists ? 'grid mt-3' : 'hidden'} lg:grid lg:mt-0 sm:grid-cols-2 lg:grid-cols-1 gap-4 items-start`}>
            <FilterList title={txt.rarityLabel} options={rarityOptions} chosen={rarities} onChange={setRarities} />
            <FilterList title={txt.typeLabel} options={typeOptions} chosen={types} onChange={setTypes} />
          </div>
        </div>
        {tiles.length === 0 ? (
          <p className="text-neutral-500 text-center py-16 grow">{nothingYet ? txt.noCards : txt.nothing}</p>
        ) : (
          <div className="grow min-w-0 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
            {tiles.map((tile) => picking && tile.stack ? (
              <PickTile
                key={tile.key} stack={tile.stack} level={tile.level} n={picked.filter((p) => p.key === tile.key).length}
                onToggle={(s, n) => (n ? onPick(picked.filter((p) => p.key !== s.key)) : pickOne(s))}
                onFewer={unpickOne} onMore={pickOne}
              />
            ) : (
              <div key={tile.key} className="group relative">
                <button
                  type="button"
                  onClick={() => setOpen({ levelId: tile.level.levelId, card: tile.card })}
                  className="w-full flex flex-col gap-2 text-left rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  <CardView card={tile.card} copyId={tile.stack ? shownCopy(tile.stack).id : undefined} signed={tile.stack ? shownCopy(tile.stack).signed : undefined} level={tile.level} missing={!tile.stack} />
                  <span className="flex items-center gap-2 px-1 text-xs text-neutral-400 h-4 w-full">
                    {tile.stack ? (
                      <>
                        <span className="text-white font-bold">×{tile.stack.count}</span>
                        <TypeDots types={tile.card.types} />
                        <SignedTag signed={shownCopy(tile.stack).signed} level={tile.level} />
                        {tile.others > 0 && <span className="ml-auto truncate">{txt.moreVersions(tile.others)}</span>}
                      </>
                    ) : txt.notOwned}
                  </span>
                </button>
                {tile.stack && <FavoriteStar stack={tile.stack} ownerUid={ownerUid} onError={setError} />}
              </div>
            ))}
          </div>
        )}
      </div>

      {picking && (
        <SellPicked picked={picked} stacks={stacks} levels={levels} settings={settings} onDone={() => onPick(null)} />
      )}
      {open && opened && (
        <CardDialog
          key={open.levelId}
          level={opened}
          first={open.card}
          mine={!!ownerUid}
          stacks={stacks.filter((s) => s.levelId === open.levelId)}
          pool={pool}
          settings={settings}
          ownerUid={ownerUid}
          deleteFrom={deleteFrom}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
