import Money from '../../../shared/currency/Money'
import NumberField from '../../../shared/NumberField'
import {
  CARD_TYPES, DISCOUNT_MAX, HOURS_MAX, RARITIES, TIMES_MAX, boostsOf, forAll, packSellValue, priceAfter, raisedChances, readOffer, together,
  type SiteEvent, type CardSettings, type Offer,
} from '../rules'
import type { FullPack } from '../data'
import { txt } from '../text'
import { packOdds, percent } from '../packs/odds'

const fieldCls = 'flex flex-col gap-1 text-xs text-neutral-400'

// The fields of a boost: in an event (EventsPanel.tsx, which asks for the time itself) or in a promo code (promo/PromoAdmin.tsx). Under
// them: what it does to each pack, together with the boosts that everybody has at the moment `now`.
export default function BoostFields({ offer, onChange, packs, events, settings, now, noHours }: {
  offer: Offer
  onChange: (offer: Offer) => void
  packs: FullPack[]
  events: SiteEvent[]
  settings: CardSettings
  now: number
  noHours?: boolean
}) {
  const set = (patch: Partial<Offer>) => onChange({ ...offer, ...patch })
  const clean = readOffer(offer)
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div className={fieldCls}>{txt.boostDiscount}<NumberField label={txt.boostDiscount} value={offer.discount} onChange={(v) => set({ discount: Math.min(DISCOUNT_MAX, v) })} /></div>
        {!noHours && <div className={fieldCls}>{txt.boostHours}<NumberField label={txt.boostHours} min={1} value={offer.hours} onChange={(v) => set({ hours: Math.min(HOURS_MAX, v) })} /></div>}
      </div>
      <div>
        <p className="text-neutral-200 text-sm font-medium">{txt.boostTimes}</p>
        <p className="text-neutral-500 text-xs mb-2">{txt.boostTimesHint}</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[...RARITIES, ...CARD_TYPES].map((x) => (
            <div key={x.id} className={fieldCls}>
              {x.name}
              <NumberField label={`${txt.boostTimes}: ${x.name}`} min={1} step={0.5} value={offer.times[x.id] ?? 1}
                onChange={(v) => set({ times: { ...offer.times, [x.id]: Math.min(TIMES_MAX, v) } })} />
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="text-neutral-200 text-sm font-medium">{txt.boostPacks}</p>
        <p className="text-neutral-500 text-xs mb-2">{txt.boostPacksHint}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {packs.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm text-neutral-200 cursor-pointer">
              <input type="checkbox" checked={offer.packs.includes(p.id)}
                onChange={(e) => set({ packs: e.target.checked ? [...offer.packs, p.id] : offer.packs.filter((id) => id !== p.id) })} />
              {p.name}
            </label>
          ))}
        </div>
      </div>
      {clean && (
        <ul className="flex flex-col gap-2 text-sm text-neutral-300">
          {packs.filter((p) => p.pool.length > 0 && (!clean.packs.length || clean.packs.includes(p.id))).map((p) => {
            const { discount, times } = together([clean, ...boostsOf(forAll(events, now), p.id, now)])
            const chances = raisedChances(settings, p.pool, times)
            const price = priceAfter(p.price, discount)
            const back = packSellValue(p.pool, chances)
            const [before, after] = [settings, chances].map((s) => packOdds(p.pool, s)).map((o): Record<string, number> => ({ ...o.rarities, ...o.types }))
            const changed = [...RARITIES, ...CARD_TYPES].filter((x) => times[x.id] > 1 && before[x.id] > 0)
            return (
              <li key={p.id} className="rounded-lg bg-neutral-800/50 px-3 py-2">
                <p><span className="text-white font-semibold">{p.name}:</span> <Money n={p.price} /> → <Money n={price} />. {txt.packBack} <Money n={Math.round(back)} />.</p>
                {changed.length > 0 && <p className="text-neutral-400 text-xs mt-1">{changed.map((x) => `${x.name} ${percent(before[x.id])} → ${percent(after[x.id])}`).join(', ')}</p>}
                {back >= price && <p className="text-amber-400 mt-1">{txt.boostLoop}</p>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
