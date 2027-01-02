import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../shared/AuthContext'
import { AuthorName } from '../../shared/AuthorLink'
import Avatar from '../../shared/Avatar'
import Spinner from '../../shared/Spinner'
import { levelMatches } from '../ltcl/ltclLevels'
import { CARD_TYPES, RARITIES, bestChance, parseCardKey, type CardSettings, type PoolCard, type Signed } from './rules'
import { useCardLevels, useCardSettings, useCategories, usePools, useOwnersOf, usePlayers, useRarest, type CardLevel, type OwnedCard } from './data'
import { oneIn, percent } from './packs/odds'
import { txt } from './text'
import { Button, RarityName, panelCls } from './ui'
import CardView from './CardView'
import { CategoryChips } from './Categories'
import { SignedTag } from './Marks'
import Paged from './Paged'
import SearchField from './SearchField'
import TypeDots from './TypeDots'

type Levels = Map<number, CardLevel>

const SIGNED = 'signed' // stands among the types
const SHOWN = 60 // rarest cards at most; the server sends as many for every choice of filters (rarest.ts)

// Only the copies with an autograph: each autograph of a card by itself, its owners by their number.
type Tile = OwnedCard & { signed?: Signed }
const signedTiles = (cards: OwnedCard[]): Tile[] => cards.flatMap(({ key, owners }) => {
  const copies = owners.flatMap((o) => o.signed.map((s) => ({ ...o, count: 1, signed: [s] }))).sort((a, b) => a.signed[0].n - b.signed[0].n)
  return [...new Set(copies.map((o) => o.signed[0].id))].map((id) => {
    const its = copies.filter((o) => o.signed[0].id === id)
    return { key, owners: its, signed: its[0].signed[0] }
  })
})

// Cards with their owners, the hardest to draw first.
function OwnedCards({ cards, view, levels, pools, settings }: { cards: Tile[]; view: string; levels: Levels; pools: PoolCard[][]; settings: CardSettings }) {
  const { user } = useAuth()
  const shown = cards.flatMap(({ key, owners, signed }) => {
    const card = parseCardKey(key)
    const level = card && levels.get(card.levelId)
    return card && level ? [{ key, owners, signed, card, level, chance: bestChance(pools, settings, card) }] : []
  }).sort((a, b) => (a.chance || Infinity) - (b.chance || Infinity)) // what packs no longer hold goes last
  return (
    <Paged items={shown} view={view} className="grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {({ key, owners, signed, card, level, chance }) => (
        <div key={`${key} ${signed?.id}`} className="min-w-0">
          <CardView card={card} level={level} signed={signed} />
          <div className="flex items-center gap-2 mt-2 text-xs"><RarityName id={card.rarity} /><TypeDots types={card.types} /></div>
          {/* A signed one has its number instead. */}
          {chance > 0 && !signed && <p title={txt.chanceTitle} className="text-white text-xs font-semibold mt-0.5">{txt.chance(oneIn(chance), percent(chance))}</p>}
          <ul className="mt-1.5 max-h-36 overflow-y-auto scheme-dark text-sm text-neutral-300">
            {owners.map((o) => (
              <li key={signed ? o.signed[0].n : o.uid} className="flex items-center gap-1.5 py-0.5">
                <Link to={`/u/${encodeURIComponent(o.username)}`} className="flex items-center gap-1.5 min-w-0 hover:text-violet-400">
                  <Avatar username={o.username} size={18} />
                  <span className="truncate">{o.username}</span>
                </Link>
                {o.count > 1 && <span className="text-neutral-500 text-xs">×{o.count}</span>}
                {o.signed.map((s) => <SignedTag key={`${s.id} ${s.n}`} signed={s} level={level} className="text-xs shrink-0" />)}
                {user && user.uid !== o.uid && (
                  <Link
                    to={`/packs/trades?with=${encodeURIComponent(o.username)}`} title={txt.offerTrade} aria-label={`${txt.offerTrade}: ${o.username}`}
                    className="ml-auto px-1.5 rounded text-neutral-400 hover:text-white hover:bg-neutral-700"
                  >⇄</Link>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Paged>
  )
}

// Buttons of which any number can be on.
function Choice({ title, options, chosen, onChange }: {
  title: string
  options: readonly { id: string; name: string; color?: string }[]
  chosen: string[]
  onChange: (chosen: string[]) => void
}) {
  return (
    <div role="group" aria-label={title} className="mt-3">
      <p className="text-xs text-neutral-400 mb-1.5">{title}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = chosen.includes(o.id)
          return (
            <Button
              key={o.id} look={on ? 'main' : 'plain'} aria-pressed={on} className="flex items-center gap-2"
              onClick={() => onChange(on ? chosen.filter((x) => x !== o.id) : [...chosen, o.id])}
            >
              {o.color && <span className="size-2.5 rounded-full" style={{ background: o.color }} />}
              {o.name}
            </Button>
          )
        })}
      </div>
    </div>
  )
}

// The versions of one level that anybody has.
function OwnersOf({ level, fits, onlySigned, ...view }: {
  level: CardLevel
  onlySigned: boolean
  view: string // what is chosen
  fits: (card: OwnedCard) => boolean
  levels: Levels
  pools: PoolCard[][]
  settings: CardSettings
}) {
  const { players, loaded } = usePlayers()
  const owned = useOwnersOf(level.levelId, players)
  if (owned === 'failed') return <p className="text-red-400 text-sm">{txt.rarestFailed}</p>
  if (!loaded || !owned) return <div className="flex justify-center py-10"><Spinner /></div>
  const cards = onlySigned ? signedTiles(owned.filter(fits)) : owned.filter(fits)
  return cards.length ? <OwnedCards cards={cards} {...view} /> : <p className="text-neutral-400 text-sm">{txt.findNobody}</p>
}

// Who has which card: the rarest ones that anybody has, or every version of a chosen level.
// The rarities and types narrow down both.
export default function RarestPage() {
  const { levels, loaded } = useCardLevels()
  const settings = useCardSettings()
  const rarest = useRarest()
  const pools = usePools(levels)
  const { list: categories, of: categoriesOf } = useCategories(levels, pools)
  const [level, setLevel] = useState<CardLevel>()
  const [rarities, setRarities] = useState<string[]>([]) // any of them; none chosen means all
  const [types, setTypes] = useState<string[]>([]) // all of them
  const [chosenCategory, setCategory] = useState('')
  const [exact, setExact] = useState(false)
  if (!loaded) return <div className="flex justify-center py-20"><Spinner /></div>

  const onlySigned = types.includes(SIGNED)
  const real = types.filter((t) => t !== SIGNED)
  const category = categories.some((c) => c.id === chosenCategory) ? chosenCategory : '' // all of them
  const inCategory = (levelId: number) => !category || categoriesOf(levelId).includes(category)
  const fits = ({ key }: OwnedCard) => {
    const card = parseCardKey(key)
    // A level chosen by itself is shown whatever its category.
    return !!card && (!!level || inCategory(card.levelId)) && (!rarities.length || rarities.includes(card.rarity)) && real.every((t) => card.types.includes(t))
      // Signed cards always have a type, so without one chosen all of them fit.
      && (!exact || card.types.length === real.length || (onlySigned && !real.length))
  }
  const found = rarest === 'failed' ? 'failed' : rarest && (onlySigned ? rarest.signed : rarest.cards)
  const top = !Array.isArray(found) ? [] : onlySigned ? signedTiles(found.filter(fits)) : found.filter(fits).slice(0, SHOWN)
  const view = { levels, pools, settings, view: JSON.stringify([rarities, types, category, exact]) }
  return (
    <div className="flex flex-col gap-5">
      {categories.length > 1 && !level && <CategoryChips categories={categories} chosen={category} onChoose={setCategory} />}
      <section className={panelCls}>
        <h2 className="text-white text-xl font-bold">{txt.findTitle}</h2>
        <p className="text-neutral-400 text-sm mt-1 mb-4">{txt.findNote}</p>
        <SearchField
          label={txt.findLevel} placeholder={txt.findPlaceholder} none={txt.findNoLevel} change={txt.findChange}
          chosen={level} onChoose={setLevel} idOf={(l) => l.levelId}
          find={(q) => [...levels.values()].filter((l) => inCategory(l.levelId) && levelMatches(l, q))
            .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))}
        >
          {(l) => <><span className="min-w-0 truncate">{l.name}</span><span className="text-neutral-400 text-xs shrink-0"><AuthorName handle={l.publisher} /></span></>}
        </SearchField>
        <Choice title={txt.rarityLabel} options={RARITIES} chosen={rarities} onChange={setRarities} />
        <Choice title={txt.findTypes} options={[...CARD_TYPES, { id: SIGNED, name: txt.signed }]} chosen={types} onChange={setTypes} />
        <label className="flex items-center gap-2 mt-3 text-sm text-neutral-300 w-fit cursor-pointer">
          <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} className="accent-violet-600 size-4" />
          {txt.findExact}
        </label>
      </section>
      <section className={panelCls}>
        <h1 className="text-white text-xl font-bold">{level ? txt.findWho(level.name) : onlySigned ? txt.signedStrip : txt.rarestTitle}</h1>
        <p className="text-neutral-400 text-sm mt-1 mb-4">{level ? (onlySigned ? txt.findWhoSigned : txt.findWhoNote) : onlySigned ? txt.findSignedNote : txt.rarestNote}</p>
        {level ? <OwnersOf key={level.levelId} level={level} fits={fits} onlySigned={onlySigned} {...view} />
          : found === 'failed' ? <p className="text-red-400 text-sm">{txt.rarestFailed}</p>
            : !found ? <div className="flex justify-center py-10"><Spinner /></div>
              : top.length === 0 ? <p className="text-neutral-400 text-sm">{found.length || onlySigned ? txt.findNobody : txt.rarestNone}</p>
                : <OwnedCards cards={top} {...view} />}
      </section>
    </div>
  )
}
