import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../shared/AuthContext'
import { AuthorName } from '../../shared/AuthorLink'
import Avatar from '../../shared/Avatar'
import Spinner from '../../shared/Spinner'
import { TRADE_MAX, tradePoints, type CopyRef } from './rules'
import {
  createTrade, plainOf, scoreOf, tradeNumber, useCardLevels, useCardSettings, usePendingTrades, usePlayers, useRecentTrades, useStacks, useTradesToChange, versionOf,
  type CardLevel, type CardPlayer, type Stack, type Trade,
} from './data'
import { ago, cardsN, errorText, txt } from './text'
import { Button, panelCls } from './ui'
import PlayerSearch from './PlayerSearch'
import TradeCards from './TradeCards'
import { marks } from './tradeMarks'
import { TradePoints } from './TradePoints'
import TradeSide from './TradeSide'
import TradeWindow from './TradeWindow'

type Levels = Map<number, CardLevel>

// Making an offer, or changing one (`edit`) when its receiver asked for that.
function NewTrade({ uid, levels, players, withUsername, edit, onEdited }: {
  edit: Trade | null
  onEdited: (id: string | null) => void // null: left as it was
  uid: string
  levels: Levels
  players: CardPlayer[]
  withUsername: string
}) {
  const [chosen, setChosen] = useState<string | null>(edit?.toUid ?? null)
  const [allGive, setGive] = useState<CopyRef[]>(edit?.give ?? [])
  const [allWant, setWant] = useState<CopyRef[]>(edit?.want ?? [])
  const [state, setState] = useState<{ busy?: boolean; error?: string; sent?: boolean }>({})

  const others = players.filter((p) => p.uid !== uid)
  const toUid = chosen ?? others.find((p) => p.username.toLowerCase() === withUsername.toLowerCase())?.uid ?? ''
  const { stacks: mine, loaded: mineLoaded } = useStacks(uid)
  const { stacks: theirs, loaded: theirsLoaded } = useStacks(toUid || undefined)

  // Without those that are gone by now.
  const still = (cards: CopyRef[], stacks: Stack[], known: boolean) =>
    (known ? cards.filter((c) => stacks.some((s) => s.key === c.key && s.copies.some((x) => x.id === c.id))) : cards)
  const give = still(allGive, mine, mineLoaded)
  const want = still(allWant, theirs, theirsLoaded)

  const settings = useCardSettings()
  const ownedOf = (stacks: Stack[]) => (key: string) => stacks.find((s) => s.key === key)?.count ?? 0
  const plainIn = (stacks: Stack[]) => (key: string) => plainOf(stacks.find((s) => s.key === key)?.copies)
  const partner = others.find((p) => p.uid === toUid)
  const mark = mineLoaded ? marks(ownedOf(mine), give, want) : undefined

  const pick = (set: (cards: CopyRef[]) => void) => (cards: CopyRef[]) => { setState({}); set(cards) }

  async function send() {
    setState({ busy: true })
    try {
      const { id } = await createTrade({ toUid, give, want, ...(edit && { id: edit.id }) })
      if (edit) return onEdited(id)
      setGive([])
      setWant([])
      setState({ sent: true })
    } catch (e) {
      setState({ error: errorText(e) })
    }
  }

  return (
    <section className={panelCls}>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <h2 className="text-white font-semibold">{edit ? txt.editTradeOf(tradeNumber(edit)) : txt.newTrade}</h2>
        {edit && <Button className="px-3 py-1.5" onClick={() => onEdited(null)}>{txt.editTradeStop}</Button>}
      </div>
      {edit?.note && <p className="text-sky-300 text-sm mb-3 whitespace-pre-wrap wrap-anywhere">{partner?.username ?? edit.toName}: „{edit.note}“</p>}
      {!edit && <PlayerSearch
        label={txt.tradeWith}
        players={others}
        chosen={partner}
        onChoose={(p) => { setChosen(p?.uid ?? ''); setWant([]); setState({}) }}
      />}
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
                <TradeSide items={items} levels={levels} mark={mark} onRemove={(id) => set(items.filter((i) => i.id !== id))} />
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

const LOOKS: Record<Trade['status'], string> = {
  pending: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
  changes: 'border-sky-500/50 bg-sky-500/15 text-sky-300',
  accepted: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
  declined: 'border-red-500/50 bg-red-500/15 text-red-300',
  cancelled: 'border-neutral-600 bg-neutral-800 text-neutral-300',
}

// One offer in a list, seen from the visitor's side. Its cards are in a window it opens.
function TradeRow({ trade, uid, onOpen }: { trade: Trade; uid: string; onOpen: () => void }) {
  const sent = trade.fromUid === uid
  const name = sent ? trade.toName : trade.fromName
  const [give, get] = sent ? [trade.give, trade.want] : [trade.want, trade.give]
  return (
    <li>
      <button
        type="button" onClick={onOpen}
        className="w-full flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-3 rounded-lg text-left text-sm text-neutral-300 hover:bg-neutral-800 transition-colors"
      >
        <span className="sm:w-36"><span className={`inline-block rounded border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${LOOKS[trade.status]}`}>{txt.status[trade.status]}</span></span>
        <span className="flex items-center gap-1.5 min-w-0">
          <b className="text-white tabular-nums">{tradeNumber(trade)}</b> {sent ? txt.tradeTo : txt.tradeFrom}
          <Avatar username={name} size={20} />
          <b className="text-white truncate"><AuthorName handle={name} /></b>
        </span>
        <span className="text-neutral-400">{txt.tradeCounts(give.length, get.length)}</span>
        <span className="ml-auto text-neutral-500">{ago(trade.resolvedAt ?? versionOf(trade))}</span>
      </button>
    </li>
  )
}

export default function TradesPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const { levels, loaded } = useCardLevels()
  const { players, loaded: playersLoaded } = usePlayers()
  const pending = usePendingTrades(user?.uid)
  const toChange = useTradesToChange(user?.uid)
  const recent = useRecentTrades(user?.uid)
  const [editing, setEditing] = useState<Trade | null>(null)
  const form = useRef<HTMLDivElement>(null)
  const open = (id: string | null) => setParams((old) => {
    const next = new URLSearchParams(old)
    if (id) next.set('trade', id)
    else next.delete('trade')
    return next
  })

  if (!user) return <p className="text-neutral-400 text-center py-20">{txt.signIn}</p>
  if (!loaded || !playersLoaded || !pending.loaded || !toChange.loaded || !recent.loaded) return <div className="flex justify-center py-20"><Spinner /></div>

  const going = [...pending.trades, ...toChange.trades].sort((a, b) => versionOf(b) - versionOf(a))
  // An offer waits for its receiver, and for its sender once they are asked to change it.
  const isMine = (t: Trade) => (t.status === 'pending' ? t.toUid : t.fromUid) === user.uid
  const history = recent.trades.filter((t) => t.status !== 'pending' && t.status !== 'changes')
  const shown = [...going, ...history].find((t) => t.id === params.get('trade'))
  const group = (title: string, list: Trade[]) => (
    <section className={panelCls}>
      <h2 className="text-white font-semibold mb-2">{title}{list.length > 0 && <span className="ml-2 text-sm text-neutral-400 font-normal">{list.length}</span>}</h2>
      {list.length === 0 && <p className="text-neutral-500 text-sm">{txt.noTrades}</p>}
      <ul className="divide-y divide-neutral-800 -mx-3">{list.map((t) => <TradeRow key={t.id} trade={t} uid={user.uid} onOpen={() => open(t.id)} />)}</ul>
    </section>
  )
  const [yours, others] = [going.filter(isMine), going.filter((t) => !isMine(t))]
  return (
    <div className="flex flex-col gap-5">
      {yours.length > 0 && group(txt.waitsForYou, yours)}
      <div ref={form} className="scroll-mt-20">
        <NewTrade
          key={editing ? `${editing.id} ${versionOf(editing)}` : 'new'} uid={user.uid} levels={levels} players={players} withUsername={params.get('with') ?? ''}
          edit={editing} onEdited={(id) => { setEditing(null); if (id) open(id) }}
        />
      </div>
      {group(txt.waitsForOther, others)}
      {group(txt.history, history)}
      {shown && (
        <TradeWindow
          key={shown.id} trade={shown} uid={user.uid} levels={levels} players={players} look={LOOKS[shown.status]} onClose={() => open(null)}
          onEdit={() => { setEditing(shown); open(null); setTimeout(() => form.current?.scrollIntoView({ behavior: 'smooth' })) }}
        />
      )}
    </div>
  )
}
