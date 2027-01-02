import { useState } from 'react'
import Money from '../../../shared/currency/Money'
import NumberField from '../../../shared/NumberField'
import { ABOUT_MAX, LTCL, NAME_MAX, RARITIES, levelsIn, packSellValue, rarityOdds, type CardPack, type CardPacks, type CardSettings } from '../rules'
import { isLive, poolOf, saveCardPack, type CardLevel } from '../data'
import { cardsN, errorText, txt } from '../text'
import { Button, Dialog, inputCls, panelCls } from '../ui'
import { percent } from '../packs/odds'
import Pack from '../packs/Pack'
import { PICTURE_FILES, uploadPackPicture } from '../special/pictures'
import CardPicker from './CardPicker'
import Media from './Media'

const fieldCls = 'flex flex-col gap-1 text-xs text-neutral-400'

// Everything about one pack: how it looks, what it costs and what is in it.
export default function PackEditor({ before, levels, sets, settings, canDelete, onClose }: {
  before: Omit<CardPack, 'id'> & { id?: string } // without an id: a new one
  levels: Map<number, CardLevel>
  sets: CardPacks
  settings: CardSettings
  canDelete: boolean
  onClose: () => void
}) {
  const [pack, setPack] = useState(before)
  const [picking, setPicking] = useState(before.cards.length > 0)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const change = (patch: Partial<CardPack>) => setPack((p) => ({ ...p, ...patch }))

  const live = [...levels.values()].filter(isLive)
  const onList = (id: number) => !!levels.get(id)?.onList
  const categories = [{ id: LTCL, name: 'LTCL' }, ...sets.categories].map(({ id, name }) => {
    const holds = levelsIn({ categories: [id], cards: [] }, sets, onList)
    return { id, name, count: live.filter((l) => holds(l.levelId)).length }
  })
  const pool = poolOf(pack, sets, levels)
  const odds = rarityOdds(pool, settings)
  const back = packSellValue(pool, settings)
  const holds = levelsIn(pack, sets, onList)
  const unset = live.filter((l) => holds(l.levelId) && !l.rarity).length

  async function run(sent: Parameters<typeof saveCardPack>[0]) {
    setBusy(true)
    setError('')
    try {
      await saveCardPack(sent)
      onClose()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Dialog title={before.id ? before.name : txt.newPack} onClose={onClose} wide>
      <div className="grid md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] gap-6 items-start">
        <div className="w-full max-w-60 mx-auto"><Pack pack={{ ...pack, name: pack.name || txt.newPack }} size={settings.packSize} /></div>
        <div className="flex flex-col gap-4">
          <div className="grid sm:grid-cols-[1fr_auto] gap-4">
            <label className={fieldCls}>
              {txt.packName}
              <input value={pack.name} maxLength={NAME_MAX} onChange={(e) => change({ name: e.target.value })} className={inputCls} />
            </label>
            <label className={fieldCls}>
              {txt.packColour}
              <input type="color" value={pack.colour} onChange={(e) => change({ colour: e.target.value })} className="h-9 w-20 rounded-lg bg-neutral-800 p-1 cursor-pointer" />
            </label>
          </div>
          <label className={fieldCls}>
            {txt.packAbout}
            <input value={pack.about} maxLength={ABOUT_MAX} onChange={(e) => change({ about: e.target.value })} className={inputCls} />
          </label>
          <Media label={txt.packPicture} hint={txt.packPictureHint} accept={PICTURE_FILES} upload={uploadPackPicture} url={pack.picture} onChange={(picture) => change({ picture })} onError={setError} />

          <section className={panelCls}>
            <h3 className="text-white font-semibold mb-3">{txt.packHolds}</h3>
            <div className="flex flex-col gap-2">
              {categories.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox" checked={pack.categories.includes(c.id)}
                    onChange={(e) => change({ categories: e.target.checked ? [...pack.categories, c.id] : pack.categories.filter((id) => id !== c.id) })}
                  />
                  {txt.wholeCategory(c.name)} <span className="text-neutral-500">{cardsN(c.count)}</span>
                </label>
              ))}
            </div>
            <p className="text-neutral-500 text-xs mt-2 mb-3">{txt.packHoldsHint}</p>
            <Button aria-expanded={picking} onClick={() => setPicking(!picking)}>{txt.packSingle} ({pack.cards.length})</Button>
            {picking && (
              <div className="mt-3">
                <CardPicker
                  levels={levels} sets={sets} chosen={pack.cards} onChange={(cards) => change({ cards })}
                  already={levelsIn({ categories: pack.categories, cards: [] }, sets, onList)}
                />
              </div>
            )}
            <div className="mt-4 text-sm text-neutral-300">
              {txt.packTotal(pool.length)}
              {unset > 0 && <span className="text-amber-400"> {txt.packUnset(unset)}</span>}
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                {RARITIES.filter((r) => odds[r.id] > 0).map((r) => (
                  <span key={r.id} style={{ color: r.color }}>{r.name} {percent(odds[r.id])}</span>
                ))}
              </div>
            </div>
          </section>

          <section className={panelCls}>
            <h3 className="text-white font-semibold mb-3">{txt.sPrice}</h3>
            <div className="max-w-40"><NumberField label={txt.sPrice} value={pack.price} onChange={(price) => change({ price })} /></div>
            {pool.length > 0 && <p className="text-neutral-400 text-sm mt-3">{txt.sPackValue} <Money n={Math.round(back)} />. {txt.sPackPrice} <Money n={pack.price} />.</p>}
            {pool.length > 0 && back >= pack.price && <p className="text-amber-400 text-sm mt-1">{txt.sPackLoop}</p>}
          </section>

          <label className="flex items-center gap-2 text-sm text-neutral-200 cursor-pointer">
            <input type="checkbox" checked={pack.shown} onChange={(e) => change({ shown: e.target.checked })} />
            {txt.packShown}
          </label>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          {deleting && before.id ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <p className="text-neutral-300 text-sm mr-auto">{txt.packDeleteConfirm}</p>
              <Button onClick={() => setDeleting(false)}>{txt.cancel}</Button>
              <Button look="bad" disabled={busy} onClick={() => run({ remove: before.id! })}>{txt.yesDelete}</Button>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              {canDelete && before.id && before.id !== LTCL && <Button className="mr-auto" onClick={() => setDeleting(true)}>{txt.packDelete}</Button>}
              <Button onClick={onClose}>{txt.cancel}</Button>
              <Button look="good" disabled={busy || !pack.name.trim()} onClick={() => run({ pack })}>{busy ? txt.saving : txt.save}</Button>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  )
}
