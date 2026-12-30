import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../shared/AuthContext'
import { AuthorLink } from '../../shared/AuthorLink'
import Spinner from '../../shared/Spinner'
import { TRADE_MAX, parseCardKey, tradePoints, type CopyRef } from './rules'
import {
  answerTrade, createTrade, day, hasCopy, useCardLevels, useCardSettings, usePendingTrades, usePlayers, useRecentTrades, useStacks,
  type CardLevel, type Stack, type Trade,
} from './data'
import { cardsN, errorText, txt } from './text'
import { Button, Dialog, inputCls, panelCls } from './ui'
import CardView from './CardView'
import PlayerSearch from './PlayerSearch'
import { PendingTradePoints, TradePoints } from './TradePoints'

type Levels = Map<number, CardLevel>

// A row of small cards, each one a single copy.
function CardRow({ items, levels, onRemove }: { items: CopyRef[]; levels: Levels; onRemove?: (id: string) => void }) {
  if (items.length === 0) return <p className="text-neutral-600 text-sm py-2">{txt.tradeEmptySide}</p>
  return (
    <div className="flex flex-wrap gap-3">
      {items.map(({ key, id }) => {
        const card = parseCardKey(key)
        const level = card && levels.get(card.levelId)
        if (!card || !level) return null
        return (
          <div key={id} className="w-24 text-center">
            <CardView card={card} copyId={id} level={level} />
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

// Choosing copies out of somebody's collection. A click picks one or puts it back.
function Picker({ stacks, levels, picked, onToggle, onClose, title, empty }: {
  stacks: Stack[]
  levels: Levels
  picked: CopyRef[]
  onToggle: (copy: CopyRef) => void
  onClose: () => void
  title: string
  empty: string
}) {
  const [search, setSearch] = useState('')
  const q = search.trim().toLowerCase()
  const full = picked.length >= TRADE_MAX
  const shown = stacks
    .filter((s) => (levels.get(s.levelId)?.name ?? '').toLowerCase().includes(q) || hasCopy(s, q))
    .sort((a, b) => b.lastAt - a.lastAt)
  return (
    <Dialog title={title} onClose={onClose} wide>
      <div className="flex gap-2 mb-4">
        <input type="search" autoFocus placeholder={txt.searchCards} value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputCls} flex-1 min-w-0`} />
        <Button look="main" onClick={onClose}>{txt.done}</Button>
      </div>
      <p className="text-neutral-400 text-sm mb-3">{txt.chosen}: {picked.length}{full && `. ${txt.tradeFull(TRADE_MAX)}`}</p>
      {shown.length === 0 && <p className="text-neutral-500 text-sm py-6 text-center">{stacks.length ? txt.nothing : empty}</p>}
      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-3">
        {shown.flatMap((s) => {
          const level = levels.get(s.levelId)
          return level ? s.copies.map(({ id }) => {
            const on = picked.some((p) => p.id === id)
            return (
              <button key={id} type="button" aria-pressed={on} disabled={full && !on} onClick={() => onToggle({ key: s.key, id })}
                className={`p-1.5 rounded-lg text-neutral-400 ${on ? 'bg-violet-600/40 ring-1 ring-violet-500' : 'hover:bg-neutral-800'}`}>
                <CardView card={s} copyId={id} level={level} />
                <span className="block mt-1 text-[10px] font-mono whitespace-nowrap overflow-hidden">{id}</span>
              </button>
            )
          }) : []
        })}
      </div>
    </Dialog>
  )
}

function NewTrade({ uid, levels, withUsername }: { uid: string; levels: Levels; withUsername: string }) {
  const { players } = usePlayers()
  const [chosen, setChosen] = useState<string | null>(null)
  const [give, setGive] = useState<CopyRef[]>([])
  const [want, setWant] = useState<CopyRef[]>([])
  const [picking, setPicking] = useState<'give' | 'want' | null>(null)
  const [state, setState] = useState<{ busy?: boolean; error?: string; sent?: boolean }>({})

  const others = players.filter((p) => p.uid !== uid)
  const toUid = chosen ?? others.find((p) => p.username.toLowerCase() === withUsername.toLowerCase())?.uid ?? ''
  const mine = useStacks(uid).stacks
  const theirs = useStacks(toUid || undefined).stacks

  const settings = useCardSettings()
  const ownedOf = (stacks: Stack[]) => (key: string) => stacks.find((s) => s.key === key)?.count ?? 0
  const partner = others.find((p) => p.uid === toUid)

  const toggle = (list: CopyRef[], copy: CopyRef) =>
    list.some((i) => i.id === copy.id) ? list.filter((i) => i.id !== copy.id) : [...list, copy]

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
          <div className="grid sm:grid-cols-2 gap-5 mt-4">
            {([['give', txt.youGive, give, setGive], ['want', txt.youGet, want, setWant]] as const).map(([side, label, items, set]) => (
              <div key={side}>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-neutral-300 text-sm font-medium">{label}{items.length > 0 && `: ${cardsN(items.length)}`}</h3>
                  <Button onClick={() => { setState({}); setPicking(side) }}>{txt.addCards}</Button>
                </div>
                <CardRow items={items} levels={levels} onRemove={(id) => set(items.filter((i) => i.id !== id))} />
              </div>
            ))}
          </div>
          {give.length + want.length > 0 && (
            <TradePoints
              you={tradePoints(settings, ownedOf(mine), give, want)}
              them={tradePoints(settings, ownedOf(theirs), want, give)}
              name={partner?.username ?? ''}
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
      {picking && (
        <Picker
          title={picking === 'give' ? txt.youGive : txt.youGet}
          empty={picking === 'give' ? txt.youHaveNone : txt.theyHaveNone}
          stacks={picking === 'give' ? mine : theirs}
          levels={levels}
          picked={picking === 'give' ? give : want}
          onToggle={(copy) => (picking === 'give' ? setGive : setWant)((list) => toggle(list, copy))}
          onClose={() => setPicking(null)}
        />
      )}
    </section>
  )
}

// One offer, seen from the visitor's side.
function TradeItem({ trade, uid, levels }: { trade: Trade; uid: string; levels: Levels }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sent = trade.fromUid === uid
  const name = sent ? trade.toName : trade.fromName
  const [give, get] = sent ? [trade.give, trade.want] : [trade.want, trade.give]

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
          <CardRow items={give} levels={levels} />
        </div>
        <div>
          <h3 className="text-neutral-500 text-xs mb-2">{txt.youGet}{get.length > 0 && `: ${cardsN(get.length)}`}</h3>
          <CardRow items={get} levels={levels} />
        </div>
      </div>
      {trade.status === 'pending' && <PendingTradePoints trade={trade} sent={sent} name={name} />}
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
  const pending = usePendingTrades(user?.uid)
  const recent = useRecentTrades(user?.uid)

  if (!user) return <p className="text-neutral-400 text-center py-20">{txt.signIn}</p>
  if (!loaded || !pending.loaded || !recent.loaded) return <div className="flex justify-center py-20"><Spinner /></div>

  const groups: [string, Trade[]][] = [
    [txt.incoming, pending.trades.filter((t) => t.toUid === user.uid)],
    [txt.outgoing, pending.trades.filter((t) => t.fromUid === user.uid)],
    [txt.history, recent.trades.filter((t) => t.status !== 'pending')],
  ]
  return (
    <div className="flex flex-col gap-5 max-w-5xl mx-auto">
      {groups.slice(0, 1).map(([title, list]) => list.length > 0 && <Group key={title} title={title} list={list} uid={user.uid} levels={levels} />)}
      <NewTrade uid={user.uid} levels={levels} withUsername={params.get('with') ?? ''} />
      {groups.slice(1).map(([title, list]) => <Group key={title} title={title} list={list} uid={user.uid} levels={levels} />)}
    </div>
  )
}

function Group({ title, list, uid, levels }: { title: string; list: Trade[]; uid: string; levels: Levels }) {
  return (
    <section className={panelCls}>
      <h2 className="text-white font-semibold mb-3">{title}</h2>
      {list.length === 0 && <p className="text-neutral-500 text-sm">{txt.noTrades}</p>}
      {list.map((t) => <TradeItem key={t.id} trade={t} uid={uid} levels={levels} />)}
    </section>
  )
}
