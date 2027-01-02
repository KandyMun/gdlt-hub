import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LTCL, NONE, RARITIES, categoriesOf, type CardPacks, type CardSettings } from '../rules'
import { levelMatches } from '../../ltcl/ltclLevels'
import { fillInfo, isLive, saveCards, type CardLevel, type CardPatch } from '../data'
import { errorText, txt } from '../text'
import { Button, Dialog, Select, inputCls } from '../ui'
import CardEditor from './CardEditor'
import CategoryEditor from './CategoryEditor'
import ImportRarities from './ImportRarities'

const FILL_STEP = 10 // levels per request, the most the server takes

// Rarities by placement: the drop weights decide how large a share of the list
// each rarity gets, with the rarest at the top.
function suggestRarities(list: CardLevel[], settings: CardSettings): CardPatch[] {
  const ranked = list.filter((l) => l.onList)
  const total = RARITIES.reduce((n, r) => n + settings.rarities[r.id].weight, 0) || 1
  const rarest = [...RARITIES].reverse()
  return ranked.flatMap((level, i) => {
    if (level.rarity) return []
    let share = 0
    const place = (i + 0.5) / ranked.length
    const found = rarest.find((r) => (share += settings.rarities[r.id].weight / total) >= place)
    return [{ levelId: level.levelId, rarity: (found ?? RARITIES[0]).id }]
  })
}

export default function CardsList({ levels, sets, settings }: { levels: Map<number, CardLevel>; sets: CardPacks; settings: CardSettings }) {
  const [search, setSearch] = useState('')
  const [onlyUnset, setOnlyUnset] = useState(false)
  const [category, setCategory] = useState('')
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [grouping, setGrouping] = useState<'new' | 'old' | null>(null) // making a category, or changing the chosen one
  const [suggesting, setSuggesting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const list = [...levels.values()]
  const chosen = sets.categories.find((c) => c.id === category) // not the LTCL: that one fills itself
  const categories = categoriesOf(sets, (id) => !!levels.get(id)?.onList)
  const unset = list.filter((l) => isLive(l) && !l.rarity)
  const q = search.trim().toLowerCase()
  const shown = list.filter((l) =>
    (!onlyUnset || (isLive(l) && !l.rarity)) && levelMatches(l, q)
    && (!category || categories(l.levelId).includes(category)))
  const suggestions = suggestRarities(list, settings)

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    setNote('')
    try {
      await work()
    } catch (e) {
      setNote('')
      setError(errorText(e))
    }
    setBusy(false)
  }

  const setRarity = (level: CardLevel, rarity: string) => run(async () => {
    await saveCards({ cards: [{ levelId: level.levelId, rarity: rarity || null }] })
  })
  const applySuggestions = () => run(async () => {
    await saveCards({ cards: suggestions })
    setSuggesting(false)
  })
  const fillAll = () => run(async () => {
    const todo = list.filter((l) => isLive(l) && !(l.songName && l.releaseDate && l.description)).map((l) => l.levelId)
    let filled = 0
    let failed = 0
    for (let i = 0; i < todo.length; i += FILL_STEP) {
      setNote(txt.fillProgress(i, todo.length))
      const r = await fillInfo({ levelIds: todo.slice(i, i + FILL_STEP) })
      filled += r.filled
      failed += r.failed.length
    }
    setNote(txt.fillDone(filled, failed))
  })

  return (
    <div className="flex flex-col gap-3">
      <p className="text-neutral-400 text-sm">{txt.adminHint}</p>
      <div className="flex flex-wrap items-end gap-2">
        <Select label={txt.category} value={category} onChange={setCategory}
          options={[['', txt.allCategories], [LTCL, 'LTCL'], ...sets.categories.map((c): [string, string] => [c.id, c.name]), [NONE, txt.noCategory]]} />
        {chosen && <Button onClick={() => setGrouping('old')}>{txt.editCategory}</Button>}
        <Button onClick={() => setGrouping('new')}>{txt.newCategory}</Button>
        <Button look="main" onClick={() => setEditing('new')}>{txt.addLevel}</Button>
      </div>
      {category === LTCL && <p className="text-neutral-500 text-xs">{txt.ltclCategoryHint}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || suggestions.length === 0} onClick={() => setSuggesting(true)}>{txt.suggest}</Button>
        <Button disabled={busy} onClick={() => setImporting(true)}>{txt.importRarities}</Button>
        <Button disabled={busy} onClick={fillAll} title={txt.fillHint}>{txt.fill}</Button>
      </div>
      <p className="text-neutral-500 text-xs">{txt.fillHint}</p>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" placeholder={txt.search} value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputCls} flex-1 min-w-[10rem]`} />
        <label className="flex items-center gap-2 text-sm text-neutral-300">
          <input type="checkbox" checked={onlyUnset} onChange={(e) => setOnlyUnset(e.target.checked)} />
          {txt.adminOnlyUnset}
        </label>
        <span className="text-neutral-500 text-sm">{txt.adminUnset(unset.length)}</span>
      </div>
      {note && <p className="text-emerald-400 text-sm">{note}</p>}
      {error && <p className="text-red-400 text-sm">{error}</p>}

      <div className="flex flex-col gap-1">
        {shown.map((level) => (
          <div key={level.levelId} className="flex flex-wrap sm:flex-nowrap items-center gap-3 px-3 py-2 rounded-lg text-sm bg-neutral-800/50">
            <span className="text-neutral-500 w-10 shrink-0">{level.placement ? `#${level.placement}` : '–'}</span>
            <span className="font-medium text-neutral-200 truncate flex-1 min-w-0 max-sm:basis-[calc(100%-4rem)]">
              {level.name}
              {!isLive(level) && <span className="text-amber-400 text-xs ml-2">{txt.removed}</span>}
              {level.special && <Link to={`/packs/workshop/${level.special.designId}`} className="text-violet-400 text-xs ml-2 hover:underline">{txt.design}</Link>}
              {level.animation && <span className="text-violet-400 text-xs ml-2">GIF</span>}
            </span>
            <select
              aria-label={`${txt.rarity}: ${level.name}`}
              value={level.rarity ?? ''}
              disabled={busy}
              onChange={(e) => setRarity(level, e.target.value)}
              className={`${inputCls} py-1.5 max-w-[9.5rem]`}
              style={{ color: RARITIES.find((r) => r.id === level.rarity)?.color ?? '#a3a3a3' }}
            >
              <option value="">{txt.noRarity}</option>
              {RARITIES.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <Button className="py-1.5 px-3" onClick={() => setEditing(level.levelId)}>{txt.edit}</Button>
          </div>
        ))}
      </div>

      {editing === 'new' ? <CardEditor category={chosen} onClose={() => setEditing(null)} />
        : editing !== null && levels.get(editing) && <CardEditor level={levels.get(editing)} onClose={() => setEditing(null)} />}
      {grouping && (
        <CategoryEditor
          before={grouping === 'old' ? chosen : undefined} levels={levels} sets={sets}
          onClose={(id) => { setGrouping(null); if (id !== undefined) setCategory(id ?? '') }}
        />
      )}
      {importing && (
        <ImportRarities
          levels={list}
          onClose={() => setImporting(false)}
          onSaved={(n) => { setImporting(false); setError(''); setNote(txt.importDone(n)) }}
        />
      )}
      {suggesting && (
        <Dialog title={txt.suggest} onClose={() => setSuggesting(false)}>
          <p className="text-neutral-300 text-sm">{txt.suggestConfirm(suggestions.length)}</p>
          <ul className="my-4 text-sm">
            {RARITIES.map((r) => (
              <li key={r.id} className="flex justify-between py-1 border-b border-neutral-800" style={{ color: r.color }}>
                {r.name}<span>{suggestions.filter((s) => s.rarity === r.id).length}</span>
              </li>
            ))}
          </ul>
          {error && <p className="text-red-400 text-sm mb-3">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setSuggesting(false)}>{txt.cancel}</Button>
            <Button look="good" disabled={busy} onClick={applySuggestions}>{txt.confirm}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
