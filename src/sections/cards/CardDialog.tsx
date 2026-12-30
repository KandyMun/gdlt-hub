import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CARD_TYPES, RARITIES, cardKey, cardPoints, cleanTypes, sellValue, stackPoints,
  type CardId, type CardSettings, type CopyRef,
} from './rules'
import Money from '../../shared/currency/Money'
import { day, deleteCopies, isVintage, sellCopies, setFavorite, typeNames, type CardLevel, type Stack } from './data'
import { cardsAcc, errorText, txt } from './text'
import { Button, Dialog, RarityName } from './ui'
import CardView from './CardView'

// Selling (for the owner) or deleting (for administrators): the copy being looked at,
// or every other one. `value` is what a number of them brings.
function PartWith({ stack, shown, title, confirm, note, yes, value, run }: {
  stack: Stack
  shown: string
  title: string
  confirm: (what: string) => string
  note?: string
  yes: string
  value?: (n: number) => React.ReactNode
  run: (cards: CopyRef[]) => Promise<void>
}) {
  const [asking, setAsking] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const others = stack.copies.map((c) => c.id).filter((id) => id !== shown)

  async function go(ids: string[]) {
    setBusy(true)
    setError('')
    try {
      await run(ids.map((id) => ({ key: stack.key, id })))
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
    setAsking(null)
  }

  return (
    <div className="w-full border-t border-neutral-700 pt-4 flex flex-col gap-3">
      <h3 className="text-white text-sm font-semibold text-left">{title}</h3>
      {asking ? (
        <>
          <p className="text-sm text-neutral-300">
            {confirm(asking.length === 1 ? asking[0] : cardsAcc(asking.length))}{value && <> {value(asking.length)}</>}? {note}
          </p>
          <div className="flex justify-center gap-2">
            <Button look="bad" disabled={busy} onClick={() => go(asking)}>{yes}</Button>
            <Button disabled={busy} onClick={() => setAsking(null)}>{txt.cancel}</Button>
          </div>
        </>
      ) : (
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => setAsking([shown])}>{txt.sellThis}{value && <><br />{value(1)}</>}</Button>
          {others.length > 0 && (
            <Button className="flex-1" onClick={() => setAsking(others)}>{txt.sellOthers(others.length)}{value && <><br />{value(others.length)}</>}</Button>
          )}
        </div>
      )}
      {error && <p className="text-red-400 text-sm">{error}</p>}
    </div>
  )
}

// One card up close. The type buttons show how any combination would look, owned
// or not; the dots lead to the versions of the level that are owned.
export default function CardDialog({ level, first, stacks, settings, ownerUid, deleteFrom, onClose }: {
  level: CardLevel
  first: CardId
  stacks: Stack[]
  settings: CardSettings
  ownerUid: string | undefined
  deleteFrom: string | undefined // whose cards these are, when the visitor may delete them
  onClose: () => void
}) {
  const [card, setCard] = useState<CardId>(first)
  const [copyId, setCopyId] = useState('')
  const [error, setError] = useState('')

  const key = cardKey(card)
  const stack = stacks.find((s) => s.key === key)
  const copy = stack?.copies.find((c) => c.id === copyId) ?? stack?.copies[0]
  const vintage = isVintage(card, level)
  // Cards that can be drawn now carry the level's current rarity.
  const rarity = vintage ? card.rarity : level.rarity ?? first.rarity

  const switches = CARD_TYPES.filter((t) => !t.needsAnimation || level.animation || card.types.includes(t.id))
  function toggle(id: string) {
    const exclusive = CARD_TYPES.find((t) => t.id === id)?.exclusive
    const kept = card.types.filter((t) => !CARD_TYPES.find((x) => x.id === t)?.exclusive)
    const types = card.types.includes(id) ? card.types.filter((t) => t !== id) : exclusive ? [id] : [...kept, id]
    setCard({ levelId: level.levelId, rarity, types: cleanTypes(types) })
  }

  return (
    <Dialog title={level.name} onClose={onClose} bare>
      <div className="flex flex-col md:flex-row items-center gap-8 md:gap-12 lg:gap-20">
        <div style={{ width: 'min(34rem, 82vw, calc(90dvh * 660 / 924))' }} className="shrink md:min-w-0">
          <CardView key={key} card={card} copyId={copy?.id} level={level} />
        </div>

        <div className="w-full max-w-88 md:w-88 shrink-0 flex flex-col items-center gap-5 text-center text-sm">
          <div className="text-neutral-300 flex flex-col gap-1">
            <p>
              <RarityName id={card.rarity} /> · {typeNames(card.types) || txt.noType} · {txt.valueOf(cardPoints(settings, card))}
            </p>
            {stack && copy ? (
              <p className="text-neutral-400">
                {txt.got} {day(copy.at)}{copy.drawnAt !== copy.at && `, ${txt.drawn.toLowerCase()} ${day(copy.drawnAt)}`}
              </p>
            ) : (
              <p className="text-neutral-500">{txt.notOwned}</p>
            )}
            {vintage && <p className="text-amber-200/80">{txt.vintageNote}</p>}
            {!level.onList && <p className="text-neutral-500">{txt.removed}</p>}
          </div>

          <div className="flex flex-wrap gap-2 justify-center">
            {switches.map((t) => (
              <Button key={t.id} look={card.types.includes(t.id) ? 'main' : 'plain'} aria-pressed={card.types.includes(t.id)} onClick={() => toggle(t.id)}>
                {t.name}
              </Button>
            ))}
          </div>

          {stacks.length > 0 && !(stacks.length === 1 && stack) && (
            <div className="flex flex-col gap-2">
              <p className="text-neutral-400 text-xs font-semibold">{txt.versionsOwned(stacks.length)}</p>
              <div className="flex flex-wrap gap-2 justify-center">
                {stacks.map((s) => {
                  const name = typeNames(s.types) || txt.noType
                  return (
                    <button
                      key={s.key}
                      type="button"
                      title={name}
                      aria-label={name}
                      aria-pressed={s.key === key}
                      onClick={() => setCard({ levelId: s.levelId, rarity: s.rarity, types: s.types })}
                      className={`size-7 grid place-items-center rounded-lg border transition-colors ${
                        s.key === key ? 'border-white bg-neutral-700' : 'border-neutral-600 hover:border-neutral-300'
                      }`}
                    >
                      <span className="size-2.5 rounded-full" style={{ background: RARITIES.find((r) => r.id === s.rarity)?.color }} />
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {stack && copy && stack.count > 1 && (
            <div className="flex flex-col gap-2">
              <p className="text-neutral-400 text-xs font-semibold">
                {txt.copiesOwned(stack.count)} · {txt.valueOf(stackPoints(settings, card, stack.count))}
              </p>
              <div className="flex flex-wrap gap-1.5 justify-center max-h-28 overflow-y-auto">
                {stack.copies.map(({ id }) => (
                  <button
                    key={id}
                    type="button"
                    title={id}
                    aria-pressed={id === copy.id}
                    onClick={() => setCopyId(id)}
                    className={`font-mono text-xs px-2.5 py-1 rounded-full border transition-colors ${
                      id === copy.id ? 'border-white bg-neutral-700 text-white' : 'border-neutral-600 text-neutral-400 hover:text-white'
                    }`}
                  >
                    #{id.split('-')[0]}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 justify-center">
            {ownerUid && stack && (
              <Button
                aria-pressed={stack.favorite}
                onClick={() => setFavorite(ownerUid, stack.key, !stack.favorite).then(() => setError(''), (e) => setError(errorText(e)))}
              >
                <span className={stack.favorite ? 'text-amber-400' : ''}>{stack.favorite ? '★' : '☆'}</span>{' '}
                {stack.favorite ? txt.unfavorite : txt.favorite}
              </Button>
            )}
            {level.onList && (
              <Link
                to={`/ltcl/list?level=${level.levelId}`}
                className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-medium px-4 py-2 rounded-lg transition-colors"
              >
                {txt.toLevel}
              </Link>
            )}
          </div>
          {error && <p className="text-red-400">{error}</p>}

          {ownerUid && stack && copy && (
            <PartWith
              key={copy.id} stack={stack} shown={copy.id}
              title={txt.sell} confirm={txt.sellConfirm} yes={txt.yes}
              value={(n) => <Money n={n * sellValue(settings, stack)} />}
              run={sellCopies}
            />
          )}
          {deleteFrom && stack && copy && (
            <PartWith
              key={`${copy.id} delete`} stack={stack} shown={copy.id}
              title={txt.deleteCards} confirm={txt.deleteConfirm} note={txt.deleteNote} yes={txt.yesDelete}
              run={(cards) => deleteCopies(deleteFrom, cards)}
            />
          )}
        </div>
      </div>
    </Dialog>
  )
}
