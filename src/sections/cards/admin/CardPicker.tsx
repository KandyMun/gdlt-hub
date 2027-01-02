import { useState } from 'react'
import { LTCL, RARITIES, levelsIn, type CardPacks } from '../rules'
import { isLive, type CardLevel } from '../data'
import { levelMatches } from '../../ltcl/ltclLevels'
import { txt } from '../text'
import { Button, Select, inputCls } from '../ui'

// Picks levels from all there are: one by one, or everything that the search and the lists show.
export default function CardPicker({ levels, sets, chosen, already, onChange }: {
  levels: Map<number, CardLevel>
  sets: CardPacks
  chosen: number[]
  already?: (levelId: number) => boolean // there anyway, whatever is picked here
  onChange: (chosen: number[]) => void
}) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [rarity, setRarity] = useState('')
  const q = search.trim().toLowerCase()
  const inCategory = levelsIn({ categories: [category], cards: [] }, sets, (id) => !!levels.get(id)?.onList)
  const shown = [...levels.values()].filter((l) => isLive(l) && levelMatches(l, q)
    && (!category || inCategory(l.levelId)) && (!rarity || (rarity === 'none' ? !l.rarity : l.rarity === rarity)))
  const free = shown.filter((l) => !already?.(l.levelId)).map((l) => l.levelId)
  const picked = new Set(chosen)
  const toggle = (id: number) => onChange(picked.has(id) ? chosen.filter((x) => x !== id) : [...chosen, id])

  return (
    <div className="flex flex-col gap-3">
      <div className="grid sm:grid-cols-[1fr_auto_auto] gap-3 items-end">
        <input type="search" aria-label={txt.search} placeholder={txt.search} value={search} onChange={(e) => setSearch(e.target.value)} className={inputCls} />
        <Select label={txt.category} value={category} onChange={setCategory}
          options={[['', txt.allCategories], [LTCL, 'LTCL'], ...sets.categories.map((c): [string, string] => [c.id, c.name])]} />
        <Select label={txt.rarity} value={rarity} onChange={setRarity}
          options={[['', txt.anyRarity], ...RARITIES.map((r): [string, string] => [r.id, r.name]), ['none', txt.noRarity]]} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button className="py-1.5 px-3" disabled={free.every((id) => picked.has(id))} onClick={() => onChange([...new Set([...chosen, ...free])])}>{txt.pickShown(free.length)}</Button>
        <Button className="py-1.5 px-3" disabled={!free.some((id) => picked.has(id))} onClick={() => onChange(chosen.filter((id) => !free.includes(id)))}>{txt.unpickShown}</Button>
        <span className="text-neutral-400 text-sm">{txt.picked(chosen.length)}</span>
      </div>
      <div className="flex flex-col gap-1 max-h-96 overflow-y-auto scheme-dark">
        {shown.map((l) => {
          const there = already?.(l.levelId)
          const r = RARITIES.find((x) => x.id === l.rarity)
          return (
            <label key={l.levelId} className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm bg-neutral-800/50 ${there ? 'opacity-60' : 'cursor-pointer hover:bg-neutral-800'}`}>
              <input type="checkbox" checked={there || picked.has(l.levelId)} disabled={there} onChange={() => toggle(l.levelId)} />
              <span className="text-neutral-500 w-10 shrink-0">{l.placement ? `#${l.placement}` : '–'}</span>
              <span className="text-neutral-200 truncate flex-1 min-w-0">{l.name}</span>
              <span className="text-xs shrink-0" style={{ color: r?.color ?? '#a3a3a3' }}>{there ? txt.inCategory : r?.name ?? txt.noRarity}</span>
            </label>
          )
        })}
        {shown.length === 0 && <p className="text-neutral-500 text-sm">{txt.nothing}</p>}
      </div>
    </div>
  )
}
