import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CARD_TYPES, cardKey, cardPoints, cleanTypes, bestChance, hasSpecialCard, sellValue, stackPoints,
  type CardId, type CardSettings, type CopyRef, type PoolCard,
} from './rules'
import { AuthorNames } from '../../shared/AuthorLink'
import Money from '../../shared/currency/Money'
import { day, deleteCopies, extraCopies, isLive, isVintage, partingOrder, sellCopies, setFavorite, shownCopy, typeNames, type CardLevel, type Stack } from './data'
import { oneIn, percent } from './packs/odds'
import { cardsAcc, errorText, txt } from './text'
import { Button, Dialog, RarityName } from './ui'
import CardView from './CardView'
import Combinations from './Combinations'
import Credits from './Credits'
import { SignedRun, SignedTag } from './Marks'
import { calm } from './packs/beats'
import Replay from './packs/Replay'
import PointsAfterSale from './PointsAfterSale'
import { signs } from './special/design'

// Selling (for the owner) or deleting (for administrators): one copy, or every other one.
// `value` is what some of them bring, by their ids. Unless a copy was `picked` by hand, the newest
// ones go first and the oldest stays. Signed ones go only when they are chosen by hand.
function PartWith({ stack, shown, picked, title, confirm, note, yes, value, after, run }: {
  stack: Stack
  shown: string // the copy being looked at
  picked: boolean
  title: string
  confirm: (what: string) => string
  note?: string
  yes: string
  value?: (ids: string[]) => React.ReactNode
  after?: (cards: CopyRef[]) => React.ReactNode // what else will change
  run: (cards: CopyRef[]) => Promise<unknown>
}) {
  const [asking, setAsking] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const one = picked ? shown : partingOrder(stack.copies)[0].id
  const others = (picked ? stack.copies.filter((c) => c.id !== shown && !c.signed) : extraCopies(stack.copies)).map((c) => c.id)
  const signed = asking?.some((id) => stack.copies.find((c) => c.id === id)?.signed)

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
            {confirm(asking.length === 1 ? asking[0] : cardsAcc(asking.length))}{value && <> {value(asking)}</>}? {note}
          </p>
          {after?.(asking.map((id) => ({ key: stack.key, id })))}
          {signed && <p className="text-sm text-amber-400">{txt.signedGone}</p>}
          {asking.length > 1 && (
            <p className="font-mono text-xs text-neutral-500 max-h-24 overflow-y-auto scheme-dark">{asking.join(', ')}</p>
          )}
          <div className="flex justify-center gap-2">
            <Button look="bad" disabled={busy} onClick={() => go(asking)}>{yes}</Button>
            <Button disabled={busy} onClick={() => setAsking(null)}>{txt.cancel}</Button>
          </div>
        </>
      ) : (
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => setAsking([one])}>{picked || stack.count === 1 ? txt.sellThis : txt.sellNewest}{value && <><br />{value([one])}</>}</Button>
          {others.length > 0 && (
            <Button className="flex-1" onClick={() => setAsking(others)}>{picked ? txt.sellOthers(others.length) : txt.sellExtra(others.length)}{value && <><br />{value(others)}</>}</Button>
          )}
        </div>
      )}
      {error && <p className="text-red-400 text-sm">{error}</p>}
    </div>
  )
}

// One card up close. The type buttons show how any combination would look, owned
// or not; so do the signs under them, one for each combination, coloured for the owned ones.
export default function CardDialog({ level, first, stacks, pools, settings, mine, ownerUid, deleteFrom, onClose }: {
  level: CardLevel
  first: CardId
  stacks: Stack[]
  pools: PoolCard[][] // what each pack holds, for the chance
  settings: CardSettings
  mine: boolean // whether these are the visitor's own cards
  ownerUid: string | undefined // set when the owner may also change them here
  deleteFrom: string | undefined // whose cards these are, when the visitor may delete them
  onClose: () => void
}) {
  const [card, setCard] = useState<CardId>(first)
  const [copyId, setCopyId] = useState('')
  const [error, setError] = useState('')
  const [replaying, setReplaying] = useState(false)

  const key = cardKey(card)
  const stack = stacks.find((s) => s.key === key)
  const copy = stack?.copies.find((c) => c.id === copyId) ?? (stack && shownCopy(stack))
  const vintage = isVintage(card, level)
  const chance = bestChance(pools, settings, card)
  const autograph = copy?.signed && level.autographs[copy.signed.id]
  const toDraw = Object.entries(level.autographs).filter(([, a]) => a.open && a.given < a.run && signs(a, card))
  // Cards that can be drawn now carry the level's current rarity.
  const rarity = vintage ? card.rarity : level.rarity ?? first.rarity

  const switches = CARD_TYPES.filter((t) => !t.needsAnimation || hasSpecialCard(level) || card.types.includes(t.id))
  function toggle(id: string) {
    const exclusive = CARD_TYPES.find((t) => t.id === id)?.exclusive
    const kept = card.types.filter((t) => !CARD_TYPES.find((x) => x.id === t)?.exclusive)
    const types = card.types.includes(id) ? card.types.filter((t) => t !== id) : exclusive ? [id] : [...kept, id]
    setCard({ levelId: level.levelId, rarity, types: cleanTypes(types) })
  }

  if (replaying && copy) {
    return (
      <Replay
        card={{ ...card, key, id: copy.id, signed: copy.signed, isNew: false, isNewLevel: false }}
        level={level} pools={pools} settings={settings} onClose={() => setReplaying(false)}
      />
    )
  }
  return (
    <Dialog title={level.name} onClose={onClose} bare>
      <div className="flex flex-col md:flex-row items-center gap-8 md:gap-12 lg:gap-20">
        <div style={{ width: 'min(34rem, 82vw, calc(90dvh * 660 / 924))' }} className="shrink md:min-w-0">
          <CardView key={key} card={card} copyId={copy?.id} signed={copy?.signed} level={level} playing />
        </div>

        <div className="w-full max-w-88 md:w-88 shrink-0 flex flex-col items-center gap-5 text-center text-sm">
          <div className="text-neutral-300 flex flex-col gap-1">
            <p>
              <RarityName id={card.rarity} /> · {typeNames(card.types) || txt.noType} · {txt.valueOf(cardPoints(settings, { ...card, signed: copy?.signed }))}
            </p>
            {stack && copy ? (
              <p className="text-neutral-400">
                {txt.drawn} {day(copy.drawnAt)}{copy.drawnAt !== copy.at && `, ${txt.gotInTrade} ${day(copy.at)}`}
              </p>
            ) : (
              <p className="text-neutral-500">{txt.notOwned}</p>
            )}
            {copy?.signed ? <p className="text-white font-semibold"><SignedRun signed={copy.signed} level={level} /></p> : chance > 0 ? (
              <p title={txt.chanceTitle} className="text-white font-semibold">{txt.chance(oneIn(chance), percent(chance))}</p>
            ) : <p className="text-neutral-500">{txt.chanceNone}</p>}
            <Credits level={level} />
            {vintage && <p className="text-amber-200/80">{txt.vintageNote}</p>}
            {level.special && card.types.includes('special') && <p className="text-neutral-400">{txt.designBy(!!level.special.others?.length)} <AuthorNames handles={[level.special.authorName, ...(level.special.others ?? [])]} /></p>}
            {autograph && (
              <p className="flex flex-wrap items-center justify-center gap-x-2 text-neutral-200">
                {txt.signedBy} <AuthorNames handles={[autograph.by, ...(autograph.others ?? [])]} />
              </p>
            )}
            {chance > 0 && toDraw.map(([id, a]) => (
              <p key={id} className="text-amber-300/90">{txt.signedLeft(a.run - a.given, a.run)} <AuthorNames handles={[a.by, ...(a.others ?? [])]} /></p>
            ))}
            {!isLive(level) && <p className="text-neutral-500">{txt.removed}</p>}
          </div>

          <div className="flex flex-wrap gap-2 justify-center">
            {switches.map((t) => (
              <Button key={t.id} look={card.types.includes(t.id) ? 'main' : 'plain'} aria-pressed={card.types.includes(t.id)} onClick={() => toggle(t.id)}>
                {t.name}
              </Button>
            ))}
          </div>

          <Combinations level={level} rarity={level.rarity ?? first.rarity} stacks={stacks} chosen={key} onChoose={setCard} />

          {stack && copy && stack.count > 1 && (
            <div className="flex flex-col gap-2">
              <p className="text-neutral-400 text-xs font-semibold">
                {txt.copiesOwned(stack.count)} · {txt.valueOf(stackPoints(settings, card, stack.copies))}
              </p>
              <div className="flex flex-wrap gap-1.5 justify-center max-h-28 overflow-y-auto">
                {stack.copies.map(({ id, signed }) => (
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
                    #{id.split('-')[0]} <SignedTag signed={signed} level={level} />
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
            {mine && copy && !calm() && <Button onClick={() => setReplaying(true)}>▶ {txt.replay}</Button>}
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

          {ownerUid && stack?.favorite && <p className="w-full border-t border-neutral-700 pt-4 text-neutral-400">{txt.favoriteKept}</p>}
          {ownerUid && stack && copy && !stack.favorite && (
            <PartWith
              key={copy.id} stack={stack} shown={copy.id} picked={copy.id === copyId}
              title={txt.sell} confirm={txt.sellConfirm} yes={txt.yes}
              value={(ids) => <Money n={stack.copies.filter((c) => ids.includes(c.id)).reduce((sum, { signed }) => sum + sellValue(settings, { ...stack, signed }), 0)} />}
              after={(cards) => <PointsAfterSale cards={cards} stacks={[stack]} settings={settings} />}
              run={sellCopies}
            />
          )}
          {deleteFrom && stack && copy && (
            <PartWith
              key={`${copy.id} delete`} stack={stack} shown={copy.id} picked={copy.id === copyId}
              title={txt.deleteCards} confirm={txt.deleteConfirm} note={txt.deleteNote} yes={txt.yesDelete}
              run={(cards) => deleteCopies(deleteFrom, cards)}
            />
          )}
        </div>
      </div>
    </Dialog>
  )
}
