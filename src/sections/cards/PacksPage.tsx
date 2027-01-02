import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../shared/AuthContext'
import Spinner from '../../shared/Spinner'
import { useWallet } from '../../shared/currency/useWallet'
import { prepareSounds } from '../../shared/sounds/sounds'
import { openPack, signableOf, useCardLevels, useCardPacks, useBoosts, useCardSettings, wakeServer, type DrawnCard, type FullPack } from './data'
import { cardsN, errorText, txt } from './text'
import { OPEN_MAX, boostsOf, priceAfter, raisedChances, together, type CardSettings } from './rules'
import { Button } from './ui'
import SignedStrip from './SignedStrip'
import { packOdds } from './packs/odds'
import Boosts from './packs/Boosts'
import Price from './packs/Price'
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
  const [chosen, setChosen] = useState('') // the id of a pack; the first one until another is chosen
  const [opening, setOpening] = useState<{
    n: number
    pack: FullPack
    chances: CardSettings // with which it was opened
    packs: number
    cards: DrawnCard[] | null
    points?: { before: number; after: number }
    roulette: boolean
  } | null>(null)
  const [browsing, setBrowsing] = useState(false) // whether all cards of the pack are being looked at
  const [many, setMany] = useState(false) // whether the number of packs is being chosen
  const [error, setError] = useState('')

  const { packs: all, events, loaded: packsLoaded } = useCardPacks(levels)
  const packs = useMemo(() => all.filter((p) => p.shown && p.pool.length > 0), [all])
  const pack = packs.find((p) => p.id === chosen) ?? packs[0] as FullPack | undefined
  const pool = pack?.pool
  const signable = useMemo(() => signableOf(levels, pool ?? []), [levels, pool])
  // What the pack costs and holds with the boosts there are now.
  const boosts = useBoosts(events)
  const boostsFor = (id: string) => boostsOf(boosts, id, 0) // those that have ended aren't in the list
  const mine = boostsFor(pack?.id ?? '') as typeof boosts
  const { discount, times } = together(mine)
  const packPrice = priceAfter(pack?.price ?? 0, discount)
  const timesText = JSON.stringify(times)
  const chances = useMemo(() => raisedChances(settings, pool ?? [], JSON.parse(timesText)), [settings, pool, timesText])
  const odds = useMemo(() => packOdds(pool ?? [], chances), [pool, chances])

  const signedIn = !!user
  useEffect(() => { if (signedIn) { wakeServer(); prepareSounds() } }, [signedIn])

  async function open(packs = 1) {
    if (!pack) return
    setError('')
    const roulette = rollRoulette() // once, for all the packs
    setOpening((o) => ({ n: (o?.n ?? 0) + 1, pack, chances, packs, cards: null, roulette }))
    try {
      const { cards, points } = await openPack({ count: packs, pack: pack.id, price: packPrice })
      setOpening((o) => o && { ...o, cards, points })
    } catch (e) {
      setError(errorText(e))
      setOpening(null)
    }
  }

  if (!loaded || !packsLoaded || (user && !wallet)) return <div className="flex justify-center py-20"><Spinner /></div>
  if (!pack) return <p className="text-neutral-500 text-center py-20">{txt.noCards}</p>

  const at = packs.indexOf(pack)
  const step = (by: number) => setChosen(packs[(at + by + packs.length) % packs.length].id)
  // How many packs the player can open at once.
  const max = !wallet ? 0 : packPrice > 0
    ? Math.min(OPEN_MAX, Math.floor(wallet.balance / packPrice)) : OPEN_MAX
  const affordable = max > 0
  const canOpen = !!user && affordable && !opening
  // On a phone the longer price of a cheaper pack needs the whole row.
  const buttonCls = discount > 0 ? 'max-lg:col-span-2 max-lg:text-center' : ''
  const price = <Price full={pack.price} discount={discount} />
  return (
    <>
      {/* The packs stand on a lighter band; the ring hangs over its edge. Below: what the
          pack is on the left, the buttons, and the last cards on the right. */}
      <section className="overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950">
        <Boosts boosts={mine} />
        <PackShelf discountOf={(id) => together(boostsFor(id)).discount} packs={packs} at={at} onStep={step} size={settings.packSize} canOpen={canOpen} onOpen={() => open()} />
        <div className="grid grid-cols-2 lg:grid-cols-[1fr_20rem_1fr] lg:grid-rows-[auto_auto_1fr] gap-x-3 lg:gap-x-8 gap-y-4 items-start px-4 pb-5">
          <div className="relative col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 -mt-20 flex justify-center">
            <OddsGauge odds={odds} packSize={settings.packSize} />
          </div>
          <div className="col-span-2 lg:col-span-1 lg:col-start-1 lg:row-start-1 lg:pt-4 text-center lg:text-right">
            <h1 className="text-white text-3xl font-extrabold">{pack.name}</h1>
            <p className="text-neutral-300 font-semibold mt-1">{cardsN(settings.packSize)}</p>
            <button type="button" onClick={() => setBrowsing(true)} className="mt-2 text-sm text-neutral-400 hover:text-white transition-colors">
              {txt.seeAll(pack.pool.length)} ›
            </button>
          </div>
          {user ? (
            <>
              <div className={`lg:col-start-2 lg:row-start-2 lg:text-center ${buttonCls || 'text-right'}`}>
                <Button look="main" disabled={!canOpen} onClick={() => open()} className={bigCls}>{txt.open} · {price}</Button>
              </div>
              <div className={`lg:col-start-1 lg:row-start-2 lg:text-right ${buttonCls}`}>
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
            {many && canOpen && <OpenMany price={pack.price} discount={discount} max={max} onOpen={open} />}
          </div>
          {user && (
            <div className="col-span-2 lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:row-span-3 lg:pt-5">
              <RecentPulls uid={user.uid} levels={levels} paused={!!opening} />
            </div>
          )}
        </div>
      </section>
      <SignedStrip cards={signable} paused={!!opening} className="mt-4" />

      {browsing && <PackCards pack={pack} levels={levels} odds={odds} onClose={() => setBrowsing(false)} />}

      {opening && (
        <PackOpening
          key={opening.n}
          pack={opening.pack}
          pool={opening.pack.pool}
          size={settings.packSize}
          packs={opening.packs}
          cards={opening.cards}
          levels={levels}
          settings={opening.chances}
          roulette={opening.roulette}
          onClose={() => setOpening(null)}
        >
          <Button look="main" disabled={!affordable} onClick={() => open()}>{txt.openAgain} · {price}</Button>
          {opening.points && <PointsAfter {...opening.points} />}
          {opening.cards && <SellPulled cards={opening.cards} levels={levels} settings={settings} />}
          <Button disabled={!affordable} onClick={() => { setOpening(null); setMany(true) }}>{txt.openMany}</Button>
          <Button onClick={() => setOpening(null)}>{txt.close}</Button>
        </PackOpening>
      )}
    </>
  )
}
