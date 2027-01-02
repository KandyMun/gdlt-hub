import { useState } from 'react'
import { NAME_MAX, type CardPacks, type Category } from '../rules'
import { saveCategory, type CardLevel } from '../data'
import { errorText, txt } from '../text'
import { Button, Dialog, inputCls } from '../ui'
import CardPicker from './CardPicker'

// Names a category of cards and picks what is in it. Without `before` it is a new one.
export default function CategoryEditor({ before, levels, sets, onClose }: {
  before?: Category
  levels: Map<number, CardLevel>
  sets: CardPacks
  onClose: (id?: string | null) => void // of the one that was saved; null: it was deleted
}) {
  const [name, setName] = useState(before?.name ?? '')
  const [cards, setCards] = useState(before?.cards ?? [])
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const packs = sets.packs.filter((p) => before && p.categories.includes(before.id))

  async function run(change: Parameters<typeof saveCategory>[0]) {
    setBusy(true)
    setError('')
    try {
      onClose((await saveCategory(change)).id)
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  return (
    <Dialog title={before?.name ?? txt.newCategory} onClose={() => onClose()} wide>
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-xs text-neutral-400">
          {txt.categoryName}
          <input value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </label>
        <CardPicker levels={levels} sets={sets} chosen={cards} onChange={setCards} />
        {error && <p className="text-red-400 text-sm">{error}</p>}
        {deleting && before ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <p className="text-neutral-300 text-sm mr-auto">{txt.categoryDeleteConfirm}{packs.length > 0 && ` ${txt.categoryInPacks(packs.map((p) => p.name).join(', '))}`}</p>
            <Button onClick={() => setDeleting(false)}>{txt.cancel}</Button>
            <Button look="bad" disabled={busy} onClick={() => run({ remove: before.id })}>{txt.yesDelete}</Button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            {before && <Button className="mr-auto" onClick={() => setDeleting(true)}>{txt.categoryDelete}</Button>}
            <Button onClick={() => onClose()}>{txt.cancel}</Button>
            <Button look="good" disabled={busy || !name.trim()} onClick={() => run({ category: { id: before?.id, name, cards } })}>{busy ? txt.saving : txt.save}</Button>
          </div>
        )}
      </div>
    </Dialog>
  )
}
