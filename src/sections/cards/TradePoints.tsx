import { tradePoints, type CopyRef, type PointChange } from './rules'
import { plainOf, useCardSettings, useOwned, type Trade } from './data'
import { changeText, numberText, txt } from './text'

// How the points of both players change in a trade, compared with each other. What counts is
// the whole collection before and after, so a copy takes away only what it added itself:
// a duplicate given to somebody who lacks the card is worth more to them than it costs.

const net = (c: PointChange) => c.won - c.lost
const colour = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-neutral-300')

function verdict(you: number, them: number): [text: string, badge: string] {
  if (you > 0 && them > 0) return [txt.tradeBoth, 'bg-emerald-500/20 text-emerald-300']
  if (you > 0) return [txt.tradeOnlyYou, 'bg-sky-500/20 text-sky-300']
  if (them > 0) return [txt.tradeOnlyThem, 'bg-red-500/20 text-red-300']
  if (you === 0 && them === 0) return [txt.tradeNothing, 'bg-neutral-700/60 text-neutral-200']
  return [txt.tradeNobody, 'bg-red-500/20 text-red-300']
}

// Points of the whole collections before the trade. Not known for trades of the past.
export interface Scores {
  you: number
  them: number
}

export function TradePoints({ you, them, name, scores }: {
  you: PointChange
  them: PointChange
  name: string
  scores?: Scores
}) {
  const mine = net(you)
  const theirs = net(them)
  const [text, badge] = verdict(mine, theirs)
  const most = Math.max(Math.abs(mine), Math.abs(theirs), 1)
  return (
    <div className="mt-4 rounded-xl bg-neutral-800/50 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3">
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${badge}`}>{text}</span>
        <span className="text-xs text-neutral-400">{txt.tradeCompare(mine - theirs)}</span>
      </div>
      <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-4">
        {([[txt.you, mine, scores?.you], [name, theirs, scores?.them]] as const).map(([who, change, before], i) => (
          <div key={i} className="min-w-0">
            <dt className="text-xs text-neutral-400 truncate">{who}</dt>
            <dd className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className={`text-lg font-bold ${colour(change)}`}>{changeText(change)}</span>
              {before !== undefined && (
                <span className="text-sm text-neutral-400">
                  {numberText(before)} → <span className="text-white font-semibold">{numberText(before + change)}</span>
                </span>
              )}
            </dd>
            {/* The change as a bar from the middle, in the same scale for both players. */}
            <dd className="relative h-2 mt-2 rounded-full bg-neutral-700 overflow-hidden" aria-hidden="true">
              <div
                className={`absolute inset-y-0 transition-[left,right] ${change < 0 ? 'bg-red-500' : 'bg-emerald-500'}`}
                style={{ left: `${50 + (Math.min(0, change) / most) * 50}%`, right: `${50 - (Math.max(0, change) / most) * 50}%` }}
              />
              <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-neutral-300" />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

// The same for an offer that waits for an answer, worked out from what both players
// own right now. For one that took place the server has written the points down.
export function PendingTradePoints({ trade, sent, name, scores }: { trade: Trade; sent: boolean; name: string; scores: Scores }) {
  const settings = useCardSettings()
  const keys = [...trade.give, ...trade.want].map((c) => c.key)
  const from = useOwned(trade.fromUid, keys)
  const to = useOwned(trade.toUid, keys)
  if (!from || !to) return null
  const lacks = (owned: typeof from, cards: CopyRef[]) => cards.some(({ key, id }) => !owned.get(key)?.some((c) => c.id === id))
  const gone = lacks(from, trade.give) || lacks(to, trade.want)
  if (gone) return <p className="text-amber-400 text-sm mt-4">{txt.tradeGone}</p>
  const sender = tradePoints(settings, (key) => plainOf(from.get(key)), trade.give, trade.want)
  const receiver = tradePoints(settings, (key) => plainOf(to.get(key)), trade.want, trade.give)
  return <TradePoints you={sent ? sender : receiver} them={sent ? receiver : sender} name={name} scores={scores} />
}
