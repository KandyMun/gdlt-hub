import { useState } from 'react'
import { AuthorLink, useDisplayName } from '../../shared/AuthorLink'
import { cardPoints, parseCardKey, RARITIES, type CopyRef } from './rules'
import { answerTrade, day, scoreOf, tradeNumber, typeNames, useCardSettings, useOwned, versionOf, type CardLevel, type CardPlayer, type Trade } from './data'
import { cardsN, errorText, numberText, txt } from './text'
import { Button, Dialog, inputCls, RarityName } from './ui'
import { SignedTag } from './Marks'
import { marks } from './tradeMarks'
import { PendingTradePoints, TradePoints } from './TradePoints'
import TradeSide from './TradeSide'

type Levels = Map<number, CardLevel>

// The same cards in words, equal ones together.
function CardNames({ items, levels }: { items: CopyRef[]; levels: Levels }) {
  const groups = new Map<string, { item: CopyRef; n: number }>()
  for (const item of items) {
    const same = item.signed ? item.id : item.key
    groups.set(same, { item, n: (groups.get(same)?.n ?? 0) + 1 })
  }
  return (
    <ul className="list-disc pl-5 mt-5 flex flex-col gap-1 text-sm text-neutral-200 marker:text-neutral-500">
      {[...groups].map(([same, { item, n }]) => {
        const card = parseCardKey(item.key)
        const level = card && levels.get(card.levelId)
        return card && level && (
          <li key={same}>
            {level.name} · {RARITIES.some((r) => r.id === card.rarity) ? <RarityName id={card.rarity} /> : card.rarity} · {typeNames(card.types) || txt.noType}
            {item.signed && <> · <SignedTag signed={item.signed} level={level} /></>}
            {n > 1 && <b> ×{n}</b>}
          </li>
        )
      })}
    </ul>
  )
}

// One trade with its cards, seen from the visitor's side, and the answers to it.
export default function TradeWindow({ trade, uid, levels, players, look, onEdit, onClose }: {
  trade: Trade
  uid: string
  levels: Levels
  players: CardPlayer[]
  look: string // of the status
  onEdit: () => void
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const settings = useCardSettings()
  const { status } = trade
  const sent = trade.fromUid === uid
  const handle = sent ? trade.toName : trade.fromName
  const name = useDisplayName(handle)
  const scores = { you: scoreOf(players, uid), them: scoreOf(players, sent ? trade.toUid : trade.fromUid) }
  const [give, get] = sent ? [trade.give, trade.want] : [trade.want, trade.give]
  // Only for an offer that can still take place.
  const owned = useOwned(uid, status === 'pending' ? [...give, ...get].map((c) => c.key) : [])
  const possible = owned && give.every((c) => owned.get(c.key)?.some((x) => x.id === c.id))
  const mark = status === 'pending' && possible ? marks((key) => owned.get(key)?.length ?? 0, give, get) : undefined
  const worth = (cards: CopyRef[]) => cards.reduce((sum, { key, signed }) => {
    const card = parseCardKey(key)
    return sum + (card ? cardPoints(settings, { ...card, signed }) : 0)
  }, 0)

  async function answer(a: Parameters<typeof answerTrade>[0]['answer']) {
    setBusy(true)
    setError('')
    try {
      await answerTrade({ id: trade.id, answer: a, seen: versionOf(trade), ...(a === 'change' && { note }) })
      setAsking(false)
      setNote('')
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  const side = (label: string, items: CopyRef[], which: 'give' | 'get') => (
    <section className="min-w-0">
      <h3 className="text-neutral-300 text-sm font-semibold mb-3">{label}{items.length > 0 && `: ${cardsN(items.length)}`}</h3>
      <TradeSide items={items} levels={levels} mark={mark?.[which]} />
      <CardNames items={items} levels={levels} />
    </section>
  )
  const canAnswer = !sent && status === 'pending'
  return (
    <Dialog title={txt.tradeTitle(tradeNumber(trade))} onClose={onClose} wide="full">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-5 text-sm text-neutral-300">
        <span className={`rounded border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${look}`}>{txt.status[status]}</span>
        <span>{sent ? txt.tradeTo : txt.tradeFrom}</span><AuthorLink handle={handle} />
        <span className="text-neutral-500">{day(trade.createdAt)}</span>
      </div>
      {status === 'changes' && (
        <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-3 mb-5 text-sm text-sky-200">
          <p className="font-semibold">{sent ? txt.changeWanted(name) : txt.changeWantedByYou}</p>
          {trade.note && <p className="mt-1 whitespace-pre-wrap wrap-anywhere">„{trade.note}“</p>}
        </div>
      )}
      <div className="grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-5 items-start">
        {side(txt.youGive, give, 'give')}
        <span aria-hidden="true" className="text-3xl text-sky-300 justify-self-center md:mt-24 max-md:rotate-90">⇄</span>
        {side(txt.youGet, get, 'get')}
      </div>
      <p className="mt-5 text-neutral-400">{txt.tradeValue} <b className="text-white">{numberText(worth(give))}</b> {txt.tradeFor} <b className="text-white">{numberText(worth(get))}</b></p>
      {status === 'pending' && <PendingTradePoints trade={trade} sent={sent} name={name} scores={scores} />}
      {trade.points && (
        <TradePoints you={sent ? trade.points.from : trade.points.to} them={sent ? trade.points.to : trade.points.from} name={name} />
      )}
      {(status === 'pending' || status === 'changes') && (canAnswer || sent) && (
        <div className="sticky bottom-0 z-20 -mx-5 -mb-5 mt-5 px-5 py-3 bg-neutral-900 border-t border-neutral-800 flex flex-col gap-3">
          {error && <p className="text-red-400 text-sm">{error}</p>}
          {asking && canAnswer ? (
            <>
              <textarea
                autoFocus aria-label={txt.askChangeNote} placeholder={txt.askChangeNote} value={note} maxLength={200} rows={2}
                onChange={(e) => setNote(e.target.value)} className={`${inputCls} w-full resize-y`}
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button disabled={busy} onClick={() => setAsking(false)}>{txt.cancel}</Button>
                <Button look="main" disabled={busy} onClick={() => answer('change')}>{txt.askChangeSend}</Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              {canAnswer && (
                <>
                  <Button look="bad" disabled={busy} onClick={() => answer('decline')}>{txt.decline}</Button>
                  <Button disabled={busy} onClick={() => setAsking(true)}>{txt.askChange}</Button>
                  <Button look="good" disabled={busy} onClick={() => answer('accept')}>{txt.accept}</Button>
                </>
              )}
              {sent && <Button disabled={busy} onClick={() => answer('cancel')}>{txt.cancelTrade}</Button>}
              {sent && status === 'changes' && <Button look="main" disabled={busy} onClick={onEdit}>{txt.editTrade}</Button>}
            </div>
          )}
        </div>
      )}
    </Dialog>
  )
}
