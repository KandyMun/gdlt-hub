import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../shared/AuthContext'
import { AuthorLink } from '../../shared/AuthorLink'
import Spinner from '../../shared/Spinner'
import { TRADE_MAX, cardPoints, parseCardKey, tradePoints, type CopyRef } from './rules'
import {
  answerTrade, createTrade, day, plainOf, useCardLevels, useCardSettings, useOwned, usePendingTrades, usePlayers, useRecentTrades, useStacks,
  type CardLevel, type CardPlayer, type Stack, type Trade,
} from './data'
import { cardsN, errorText, txt } from './text'
import { Button, panelCls } from './ui'
import CardView from './CardView'
import { SignedTag } from './Marks'
import PlayerSearch from './PlayerSearch'
import TradeCards from './TradeCards'
import { PendingTradePoints, TradePoints } from './TradePoints'

type Levels = Map<number, CardLevel>

// Someone who has no cards yet isn't among the players.
const scoreOf = (players: CardPlayer[], uid: string) => players.find((p) => p.uid === uid)?.score ?? 0

// What a card of a trade means for the visitor: one they don't have yet, their last copy, or
// how many they will have afterwards. `owned` is how many they have now.
type Mark = (key: string) => [text: string, colour: string]
function marks(owned: (key: string) => number, give: CopyRef[], get: CopyRef[]): { give: Mark; get: Mark } {
  const times = (cards: CopyRef[], key: string) => cards.filter((c) => c.key === key).length
  const after = (key: string) => owned(key) - times(give, key) + times(get, key)
  return {
    give: (key) => (after(key) > 0 ? [txt.markLeft(after(key)), 'text-neutral-400']
      : [times(give, key) > 1 ? txt.markNone : txt.markLast, 'text-amber-400 font-semibold']),
    get: (key) => (owned(key) === 0 ? [txt.isNew, 'text-emerald-400 font-semibold']
      : [txt.markHave(after(key)), 'text-neutral-400']),
  }
}

// A row of small cards, each one a single copy.
function CardRow({ items, levels, mark, onRemove }: { items: CopyRef[]; levels: Levels; mark?: Mark; onRemove?: (id: string) => void }) {
  const settings = useCardSettings()
  if (items.length === 0) return <p className="text-neutral-600 text-sm py-2">{txt.tradeEmptySide}</p>
  return (
    <div className="flex flex-wrap gap-3">
      {items.map(({ key, id, signed }) => {
        const card = parseCardKey(key)
        const level = card && levels.get(card.levelId)
        if (!card || !level) return null
        const [text, colour] = mark?.(key) ?? []
        return (
          <div key={id} className="w-24 text-center">
            <CardView card={card} copyId={id} signed={signed} level={level} />
            <SignedTag signed={signed} level={level} className="text-xs mt-1" />
            <p title={txt.valueTitle} className="text-xs leading-tight mt-1 text-white font-semibold">{txt.valueOf(cardPoints(settings, { ...card, signed }))}</p>
            {text && <p className={`text-xs leading-tight mt-1 ${colour}`}>{text}</p>}
            <div className="text-[10px] mt-1 text-neutral-400 font-mono whitespace-nowrap">
              {id}
              {onRemove && (
                <button type="button" onClick={() => onRemove(id)} aria-label={`${txt.remove} ${id}`} className="block mx-auto px-2 text-xs text-neutral-500 hover:text-red-400">✕</button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function NewTrade({ uid, levels, players, withUsername }: {
  uid: string
  levels: Levels
  players: CardPlayer[]
  withUsername: string
}) {
  const [chosen, setChosen] = useState<string | null>(null)
  const [give, setGive] = useState<CopyRef[]>([])
  const [want, setWant] = useState<CopyRef[]>([])
  const [state, setState] = useState<{ busy?: boolean; error?: string; sent?: boolean }>({})

  const others = players.filter((p) => p.uid !== uid)
  const toUid = chosen ?? others.find((p) => p.username.toLowerCase() === withUsername.toLowerCase())?.uid ?? ''
  const { stacks: mine, loaded: mineLoaded } = useStacks(uid)
  const { stacks: theirs, loaded: theirsLoaded } = useStacks(toUid || undefined)

  const settings = useCardSettings()
  const ownedOf = (stacks: Stack[]) => (key: string) => stacks.find((s) => s.key === key)?.count ?? 0
  const plainIn = (stacks: Stack[]) => (key: string) => plainOf(stacks.find((s) => s.key === key)?.copies)
  const partner = others.find((p) => p.uid === toUid)
  const mark = mineLoaded ? marks(ownedOf(mine), give, want) : undefined

  const pick = (set: (cards: CopyRef[]) => void) => (cards: CopyRef[]) => { setState({}); set(cards) }

  async function send() {
    setState({ busy: true })
    try {
      await createTrade({ toUid, give, want })
      setGive([])
      setWant([])
      setState({ sent: true })
    } catch (e) {
      setState({ error: errorText(e) })
    }
  }

  return (
    <section className={panelCls}>
      <h2 className="text-white font-semibold mb-3">{txt.newTrade}</h2>
      <PlayerSearch
        label={txt.tradeWith}
        players={others}
        chosen={partner}
        onChoose={(p) => { setChosen(p?.uid ?? ''); setWant([]); setState({}) }}
      />
      {toUid && (
        <>
          <TradeCards
            key={toUid}
            levels={levels}
            settings={settings}
            you={{ title: txt.yourCards, lacks: txt.otherLacks, empty: txt.youHaveNone, stacks: mine, loaded: mineLoaded, picked: give, onPick: pick(setGive) }}
            them={{ title: txt.cardsOf(partner?.username ?? ''), lacks: txt.youLack, empty: txt.theyHaveNone, stacks: theirs, loaded: theirsLoaded, picked: want, onPick: pick(setWant) }}
          />
          {(give.length >= TRADE_MAX || want.length >= TRADE_MAX) && <p className="text-amber-400 text-sm mt-3">{txt.tradeFull(TRADE_MAX)}</p>}
          <div className="grid sm:grid-cols-2 gap-5 mt-4">
            {([['give', txt.youGive, give, setGive, mark?.give], ['want', txt.youGet, want, setWant, mark?.get]] as const).map(([side, label, items, set, mark]) => (
              <div key={side}>
                <h3 className="text-neutral-300 text-sm font-medium mb-2">{label}{items.length > 0 && `: ${cardsN(items.length)}`}</h3>
                <CardRow items={items} levels={levels} mark={mark} onRemove={(id) => set(items.filter((i) => i.id !== id))} />
              </div>
            ))}
          </div>
          {give.length + want.length > 0 && mineLoaded && theirsLoaded && (
            <TradePoints
              you={tradePoints(settings, plainIn(mine), give, want)}
              them={tradePoints(settings, plainIn(theirs), want, give)}
              name={partner?.username ?? ''}
              scores={{ you: scoreOf(players, uid), them: scoreOf(players, toUid) }}
            />
          )}
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <Button look="good" disabled={state.busy || give.length + want.length === 0} onClick={send}>
              {state.busy ? txt.sending : txt.send}
            </Button>
            <p className="text-neutral-500 text-xs">{txt.tradeHint}</p>
          </div>
        </>
      )}
      {state.error && <p className="text-red-400 text-sm mt-3">{state.error}</p>}
      {state.sent && <p className="text-emerald-400 text-sm mt-3">{txt.sent}</p>}
    </section>
  )
}

// One offer, seen from the visitor's side.
function TradeItem({ trade, uid, levels, players }: { trade: Trade; uid: string; levels: Levels; players: CardPlayer[] }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sent = trade.fromUid === uid
  const name = sent ? trade.toName : trade.fromName
  const scores = { you: scoreOf(players, uid), them: scoreOf(players, sent ? trade.toUid : trade.fromUid) }
  const [give, get] = sent ? [trade.give, trade.want] : [trade.want, trade.give]
  // Only for an offer that can still take place.
  const owned = useOwned(uid, trade.status === 'pending' ? [...give, ...get].map((c) => c.key) : [])
  const possible = owned && give.every((c) => owned.get(c.key)?.some((x) => x.id === c.id))
  const mark = possible ? marks((key) => owned.get(key)?.length ?? 0, give, get) : undefined

  async function answer(a: 'accept' | 'decline' | 'cancel') {
    setBusy(true)
    setError('')
    try {
      await answerTrade({ id: trade.id, answer: a })
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  return (
    <div className="border-t border-neutral-800 py-4 first:border-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-3 mb-3 text-sm text-neutral-300">
        <AuthorLink handle={name} />
        <span className="text-neutral-600">{day(trade.createdAt)}</span>
        <div className="ml-auto flex gap-2">
          {trade.status !== 'pending' ? <span className="text-neutral-500">{txt.status[trade.status]}</span>
            : sent ? <Button disabled={busy} onClick={() => answer('cancel')}>{txt.cancel}</Button>
              : (
                <>
                  <Button disabled={busy} onClick={() => answer('decline')}>{txt.decline}</Button>
                  <Button look="good" disabled={busy} onClick={() => answer('accept')}>{txt.accept}</Button>
                </>
              )}
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-5">
        <div>
          <h3 className="text-neutral-500 text-xs mb-2">{txt.youGive}{give.length > 0 && `: ${cardsN(give.length)}`}</h3>
          <CardRow items={give} levels={levels} mark={mark?.give} />
        </div>
        <div>
          <h3 className="text-neutral-500 text-xs mb-2">{txt.youGet}{get.length > 0 && `: ${cardsN(get.length)}`}</h3>
          <CardRow items={get} levels={levels} mark={mark?.get} />
        </div>
      </div>
      {trade.status === 'pending' && <PendingTradePoints trade={trade} sent={sent} name={name} scores={scores} />}
      {trade.points && (
        <TradePoints you={sent ? trade.points.from : trade.points.to} them={sent ? trade.points.to : trade.points.from} name={name} />
      )}
      {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
    </div>
  )
}

export default function TradesPage() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const { levels, loaded } = useCardLevels()
  const { players, loaded: playersLoaded } = usePlayers()
  const pending = usePendingTrades(user?.uid)
  const recent = useRecentTrades(user?.uid)

  if (!user) return <p className="text-neutral-400 text-center py-20">{txt.signIn}</p>
  if (!loaded || !playersLoaded || !pending.loaded || !recent.loaded) return <div className="flex justify-center py-20"><Spinner /></div>

  const groups: [string, Trade[]][] = [
    [txt.incoming, pending.trades.filter((t) => t.toUid === user.uid)],
    [txt.outgoing, pending.trades.filter((t) => t.fromUid === user.uid)],
    [txt.history, recent.trades.filter((t) => t.status !== 'pending')],
  ]
  return (
    <div className="flex flex-col gap-5">
      {groups.slice(0, 1).map(([title, list]) => list.length > 0 && <Group key={title} title={title} list={list} uid={user.uid} levels={levels} players={players} />)}
      <NewTrade uid={user.uid} levels={levels} players={players} withUsername={params.get('with') ?? ''} />
      {groups.slice(1).map(([title, list]) => <Group key={title} title={title} list={list} uid={user.uid} levels={levels} players={players} />)}
    </div>
  )
}

function Group({ title, list, uid, levels, players }: { title: string; list: Trade[]; uid: string; levels: Levels; players: CardPlayer[] }) {
  return (
    <section className={panelCls}>
      <h2 className="text-white font-semibold mb-3">{title}</h2>
      {list.length === 0 && <p className="text-neutral-500 text-sm">{txt.noTrades}</p>}
      {list.map((t) => <TradeItem key={t.id} trade={t} uid={uid} levels={levels} players={players} />)}
    </section>
  )
}
