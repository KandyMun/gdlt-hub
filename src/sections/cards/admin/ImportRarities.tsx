import { useState } from 'react'
import { RARITIES } from '../rules'
import { saveCards, type CardLevel } from '../data'
import { errorText, txt } from '../text'
import { Button, Dialog, inputCls, RarityName } from '../ui'

const same = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

// "1" to "6" (1 is the most common), or the rarity's name.
function rarityOf(value: string): string | undefined {
  const v = same(value)
  return (RARITIES[Number(v) - 1] ?? RARITIES.find((r) => same(r.name) === v))?.id
}

// Every line is either a rarity alone, and then the lines go in the order of the
// LTCL, or a level (its name or ID) and a rarity with a tab between them, the way
// two columns are copied from a spreadsheet. The two kinds can't be mixed.
function readList(text: string, levels: CardLevel[]) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const named = lines.some((l) => l.includes('\t'))
  const found = new Map<number, { level: CardLevel; rarity: string }>()
  const errors: string[] = []
  if (!named && lines.length > 0 && lines.length !== levels.length) {
    errors.push(txt.importCount(lines.length, levels.length))
    return { found: [], errors }
  }
  lines.forEach((line, i) => {
    const parts = line.split('\t')
    const rarity = rarityOf(parts[parts.length - 1])
    const matches = named
      ? levels.filter((l) => String(l.levelId) === parts[0].trim() || same(l.name) === same(parts[0]))
      : [levels[i]]
    if ((named && parts.length !== 2) || !rarity) errors.push(txt.importBadRarity(line))
    else if (matches.length !== 1) errors.push(txt.importBadLevel(parts[0]))
    else if (found.has(matches[0].levelId)) errors.push(txt.importTwice(parts[0]))
    else found.set(matches[0].levelId, { level: matches[0], rarity })
  })
  return { found: [...found.values()], errors }
}

// Sets the rarities of many levels at once from a pasted list. Shows what would
// change first; nothing can be saved while any line isn't understood.
export default function ImportRarities({ levels, onClose, onSaved }: {
  levels: CardLevel[]
  onClose: () => void
  onSaved: (changed: number) => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const { found, errors } = readList(text, levels.filter((l) => l.onList))
  const changes = found.filter((f) => f.level.rarity !== f.rarity)

  async function save() {
    setBusy(true)
    setError('')
    try {
      await saveCards({ cards: changes.map((c) => ({ levelId: c.level.levelId, rarity: c.rarity })) })
      onSaved(changes.length)
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }

  return (
    <Dialog title={txt.importRarities} onClose={onClose}>
      <p className="text-neutral-300 text-sm">{txt.importHint}</p>
      <p className="text-neutral-500 text-xs mt-2">{RARITIES.map((r, i) => `${i + 1} – ${r.name}`).join(', ')}</p>
      <textarea
        aria-label={txt.importRarities}
        rows={8}
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
        className={`${inputCls} w-full my-4 font-mono`}
      />
      {errors.length > 0 && (
        <ul className="text-red-400 text-sm mb-4 max-h-40 overflow-y-auto">
          {errors.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}
      {found.length > 0 && errors.length === 0 && (
        <>
          <p className="text-neutral-300 text-sm mb-2">{txt.importChanges(changes.length, found.length)}</p>
          <ul className="text-sm mb-4 max-h-72 overflow-y-auto pr-3">
            {changes.map(({ level, rarity }) => (
              <li key={level.levelId} className="flex gap-3 py-1 border-b border-neutral-800">
                <span className="text-neutral-500 w-10 shrink-0">{level.placement ? `#${level.placement}` : '–'}</span>
                <span className="text-neutral-200 truncate flex-1 min-w-0">{level.name}</span>
                <span className="shrink-0">{level.rarity ? <RarityName id={level.rarity} /> : '–'} → <RarityName id={rarity} /></span>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p className="text-red-400 text-sm mb-3">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{txt.cancel}</Button>
        <Button look="good" disabled={busy || errors.length > 0 || changes.length === 0} onClick={save}>
          {busy ? txt.saving : txt.save}
        </Button>
      </div>
    </Dialog>
  )
}
