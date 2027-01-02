import { useEffect, useState } from 'react'
import Money from '../../shared/currency/Money'
import type { Gift } from './rules'
import { claimGifts, useGiftsWaiting, usePackNames } from './data'
import { BoostText, TimeLeft } from './packs/Boosts'
import { txt } from './text'

// Before each try. The server may refuse at first, if the visitor's clock is ahead of its own.
const WAITS = [1500, 30_000, 300_000] // ms

// Collects what the events going on now have for a member, on whatever page they are, and says so in the
// corner, where it doesn't get in the way of anything.
export default function EventGifts({ uid }: { uid: string }) {
  const waiting = useGiftsWaiting(uid).join(' ')
  const [tried, setTried] = useState({ of: '', times: 0 })
  const [gifts, setGifts] = useState<Gift[]>([])
  const wait = WAITS[tried.of === waiting ? tried.times : 0]

  useEffect(() => {
    if (!waiting || !wait) return
    const timer = setTimeout(async () => {
      const got = await claimGifts().catch((e) => { console.error(e); return { gifts: [] } })
      if (got.gifts.length) setGifts((before) => [...before, ...got.gifts])
      else setTried((t) => ({ of: waiting, times: t.of === waiting ? t.times + 1 : 1 }))
    }, wait)
    return () => clearTimeout(timer)
  }, [waiting, wait])

  if (!gifts.length) return null
  return (
    <div role="status" className="fixed z-60 right-3 bottom-3 left-3 sm:left-auto sm:w-80 flex flex-col gap-2">
      {gifts.map((g) => <Got key={g.id} gift={g} onClose={() => setGifts((before) => before.filter((x) => x.id !== g.id))} />)}
    </div>
  )
}

function Got({ gift: { name, urvai, boost }, onClose }: { gift: Gift; onClose: () => void }) {
  const names = usePackNames(boost?.packs ?? [])
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-violet-500/60 bg-neutral-900 shadow-2xl p-4 text-sm text-neutral-300">
      <div className="grow min-w-0">
        <p className="text-violet-300 text-xs font-medium">{txt.giftGot}</p>
        {name && <p className="text-white font-semibold wrap-break-word">{name}</p>}
        {urvai > 0 && <p className="text-white text-xl font-bold mt-1">+<Money n={urvai} /></p>}
        {boost && (
          <div className="mt-1">
            <p className="text-white font-semibold"><BoostText effect={boost} /></p>
            <p>{names || txt.boostEvery} · {txt.boostLeft} <TimeLeft until={boost.until} /></p>
          </div>
        )}
      </div>
      <button type="button" onClick={onClose} aria-label={txt.close} className="text-neutral-400 hover:text-white text-lg leading-none">✕</button>
    </div>
  )
}
