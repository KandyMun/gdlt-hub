import { tradePoints, type PointChange } from './rules'
import { useCardSettings, useOwned, type Trade } from './data'
import { changeText, percentText, txt } from './text'

// What a trade does to the points of both players, and how good it is for the visitor.

const net = (c: PointChange) => c.won - c.lost
const colour = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-neutral-300')

// From −1 (only gives points away) through 0 (as much as is given) to 1 (only gets).
const balance = ({ lost, won }: PointChange) => (won + lost > 0 ? (won - lost) / (won + lost) : 0)

// From which balance on each verdict counts, best first.
const VERDICTS: [from: number, text: string, badge: string][] = [
  [0.5, txt.tradeGreat, 'bg-emerald-500/20 text-emerald-300'],
  [0.05, txt.tradeGood, 'bg-emerald-500/20 text-emerald-300'],
  [-0.05, txt.tradeEven, 'bg-neutral-700/60 text-neutral-200'],
  [-0.5, txt.tradeBad, 'bg-red-500/20 text-red-300'],
  [-1, txt.tradeAwful, 'bg-red-500/20 text-red-300'],
]

function compared({ lost, won }: PointChange): string {
  if (won === lost) return txt.tradeSame
  if (lost === 0) return txt.tradeOnlyGet
  if (won === 0) return txt.tradeOnlyGive
  const more = won / lost - 1
  return more > 0 ? txt.tradeMore(percentText(more)) : txt.tradeLess(percentText(-more))
}

export function TradePoints({ you, them, name }: { you: PointChange; them: PointChange; name: string }) {
  const b = balance(you)
  const [, verdict, badge] = VERDICTS.find(([from]) => b >= from) ?? VERDICTS[VERDICTS.length - 1]
  return (
    <div className="mt-4 rounded-xl bg-neutral-800/50 p-4 grid sm:grid-cols-2 gap-x-5 gap-y-4 items-center">
      <dl className="grid grid-cols-2 gap-3">
        {([[txt.you, you, txt.tradeYouParts], [name, them, txt.tradeTheyParts]] as const).map(([who, change, parts], i) => (
          <div key={i} className="min-w-0">
            <dt className="text-xs text-neutral-400 truncate">{who}</dt>
            <dd className={`text-lg font-bold ${colour(net(change))}`}>{changeText(net(change))}</dd>
            <dd className="text-xs text-neutral-500">{parts(change.lost, change.won)}</dd>
          </div>
        ))}
      </dl>
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${badge}`}>{verdict}</span>
          <span className="text-xs text-neutral-400">{compared(you)}</span>
        </div>
        {/* The balance as a bar: grows to the right when the trade is good, to the left when it isn't. */}
        <div className="relative h-2 mt-3 rounded-full bg-neutral-700 overflow-hidden" aria-hidden="true">
          <div
            className={`absolute inset-y-0 transition-[left,right] ${b < 0 ? 'bg-red-500' : 'bg-emerald-500'}`}
            style={{ left: `${50 + Math.min(0, b) * 50}%`, right: `${50 - Math.max(0, b) * 50}%` }}
          />
          <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-neutral-300" />
        </div>
      </div>
    </div>
  )
}

// The same for an offer that waits for an answer, worked out from what both players
// own right now. For one that took place the server has written the points down.
export function PendingTradePoints({ trade, sent, name }: { trade: Trade; sent: boolean; name: string }) {
  const settings = useCardSettings()
  const keys = [...trade.give, ...trade.want].map((c) => c.key)
  const from = useOwned(trade.fromUid, keys)
  const to = useOwned(trade.toUid, keys)
  if (!from || !to) return null
  const gone = trade.give.some((c) => !from.get(c.key)?.includes(c.id)) || trade.want.some((c) => !to.get(c.key)?.includes(c.id))
  if (gone) return <p className="text-amber-400 text-sm mt-4">{txt.tradeGone}</p>
  const sender = tradePoints(settings, (key) => from.get(key)?.length ?? 0, trade.give, trade.want)
  const receiver = tradePoints(settings, (key) => to.get(key)?.length ?? 0, trade.want, trade.give)
  return <TradePoints you={sent ? sender : receiver} them={sent ? receiver : sender} name={name} />
}
