import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../shared/AuthContext'
import Spinner from '../../shared/Spinner'
import Money from '../../shared/currency/Money'
import { useWallet } from '../../shared/currency/useWallet'
import { prepareSounds } from '../../shared/sounds/sounds'
import { openPack, poolOf, signableOf, useCardLevels, useCardSettings, wakeServer, type DrawnCard } from './data'
import { cardsN, errorText, txt } from './text'
import { OPEN_MAX } from './rules'
import { Button } from './ui'
import SignedStrip from './SignedStrip'
import { PACKS } from './packs/packs'
import { packOdds } from './packs/odds'
import PackShelf from './packs/PackShelf'
import PackCards from './packs/PackCards'
import OpenMany from './packs/OpenMany'
import PackOpening from './packs/PackOpening'
import OddsGauge from './packs/OddsGauge'
import SellPulled from './packs/SellPulled'
import PointsAfter from './packs/PointsAfter'
import RecentPulls from './packs/RecentPulls'
import { rollRoulette } from './packs/roulette'

const bigCls = 'px-4! sm:px-7! py-3! sm:text-base! rounded-xl! whitespace-nowrap'

// The packs page: only where things go and the buying itself. Each piece is a file
// in packs/ and can be moved, replaced or left out here without touching the rest.
export default function PacksPage() {
  const { user } = useAuth()
  const { levels, loaded } = useCardLevels()
  const settings = useCardSettings()
  const wallet = useWallet()
  const [at, setAt] = useState(0)
  const [opening, setOpening] = useState<{
    n: number
    packs: number
    cards: DrawnCard[] | null
    points?: { before: number; after: number }
    roulette: boolean
  } | null>(null)
  const [browsing, setBrowsing] = useState(false) // whether all cards of the pack are being looked at
  const [many, setMany] = useState(false) // whether the number of packs is being chosen
  const [error, setError] = useState('')

  const pool = useMemo(() => poolOf(levels), [levels])
  const signable = useMemo(() => signableOf(levels), [levels])
  const odds = useMemo(() => packOdds(pool, settings), [pool, settings])

  const signedIn = !!user
  useEffect(() => { if (signedIn) { wakeServer(); prepareSounds() } }, [signedIn])

  async function open(packs = 1) {
    setError('')
    const roulette = rollRoulette() // once, for all the packs
    setOpening((o) => ({ n: (o?.n ?? 0) + 1, packs, cards: null, roulette }))
    try {
      const { cards, points } = await openPack({ count: packs })
      setOpening((o) => o && { ...o, cards, points })
    } catch (e) {
      setError(errorText(e))
      setOpening(null)
    }
  }

  if (!loaded || (user && !wallet)) return <div className="flex justify-center py-20"><Spinner /></div>
  if (pool.length === 0) return <p className="text-neutral-500 text-center py-20">{txt.noCards}</p>

  const pack = PACKS[at]
  const step = (by: number) => setAt((at + by + PACKS.length) % PACKS.length)
  // How many packs the player can open at once.
  const max = !wallet ? 0 : settings.packPrice > 0
    ? Math.min(OPEN_MAX, Math.floor(wallet.balance / settings.packPrice)) : OPEN_MAX
  const affordable = max > 0
  const canOpen = !!user && affordable && !opening
  const price = <Money n={settings.packPrice} />
  return (
    <>
      {/* The packs stand on a lighter band; the ring hangs over its edge. Below: what the
          pack is on the left, the buttons, and the last cards on the right. */}
      <section className="overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950">
        <PackShelf at={at} onStep={step} size={settings.packSize} canOpen={canOpen} onOpen={() => open()} />
        <div className="grid grid-cols-2 lg:grid-cols-[1fr_20rem_1fr] lg:grid-rows-[auto_auto_1fr] gap-x-3 lg:gap-x-8 gap-y-4 items-start px-4 pb-5">
          <div className="relative col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 -mt-20 flex justify-center">
            <OddsGauge odds={odds} packSize={settings.packSize} />
          </div>
          <div className="col-span-2 lg:col-span-1 lg:col-start-1 lg:row-start-1 lg:pt-4 text-center lg:text-right">
            <h1 className="text-white text-3xl font-extrabold">{pack.name}</h1>
            <p className="text-neutral-300 font-semibold mt-1">{cardsN(settings.packSize)}</p>
            <button type="button" onClick={() => setBrowsing(true)} className="mt-2 text-sm text-neutral-400 hover:text-white transition-colors">
              {txt.seeAll(pool.length)} ›
            </button>
          </div>
          {user ? (
            <>
              <div className="lg:col-start-2 lg:row-start-2 text-right lg:text-center">
                <Button look="main" disabled={!canOpen} onClick={() => open()} className={bigCls}>{txt.open} · {price}</Button>
              </div>
              <div className="lg:col-start-1 lg:row-start-2 lg:text-right">
                <Button disabled={!canOpen} aria-expanded={many} onClick={() => setMany(!many)} className={bigCls}>{txt.openMany}</Button>
              </div>
            </>
          ) : (
            <p className="col-span-2 lg:col-span-1 lg:col-start-2 text-neutral-400 text-sm text-center">{txt.signIn}</p>
          )}
          {user && !affordable && !opening && (
            <p className="col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-3 text-neutral-500 text-sm text-center">{txt.notEnough}</p>
          )}
          <div className="col-span-2 lg:col-start-1 lg:row-start-3 flex flex-col items-center lg:items-end gap-3 empty:hidden">
            {error && <p className="text-red-400 text-sm">{error}</p>}
            {many && canOpen && <OpenMany price={settings.packPrice} max={max} onOpen={open} />}
          </div>
          {user && (
            <div className="col-span-2 lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:row-span-3 lg:pt-5">
              <RecentPulls uid={user.uid} levels={levels} paused={!!opening} />
            </div>
          )}
        </div>
      </section>
      <SignedStrip cards={signable} paused={!!opening} className="mt-4" />

      {browsing && <PackCards pack={pack} pool={pool} levels={levels} odds={odds} onClose={() => setBrowsing(false)} />}

      {opening && (
        <PackOpening
          key={opening.n}
          pack={pack}
          size={settings.packSize}
          packs={opening.packs}
          cards={opening.cards}
          levels={levels}
          settings={settings}
          roulette={opening.roulette ? { pool } : undefined}
          onClose={() => setOpening(null)}
        >
          <Button look="main" disabled={!affordable} onClick={() => open()}>{txt.openAgain} ({price})</Button>
          {opening.points && <PointsAfter {...opening.points} />}
          {opening.cards && <SellPulled cards={opening.cards} levels={levels} settings={settings} />}
          <Button disabled={!affordable} onClick={() => { setOpening(null); setMany(true) }}>{txt.openMany}</Button>
          <Button onClick={() => setOpening(null)}>{txt.close}</Button>
        </PackOpening>
      )}
    </>
  )
}
