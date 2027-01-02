import Money from '../../../shared/currency/Money'
import { priceAfter } from '../rules'
import { txt } from '../text'

// What some packs cost. When they are cheaper now: the full price crossed out, what is paid, and how
// much is taken off.
export default function Price({ full, discount, packs = 1 }: { full: number; discount: number; packs?: number }) {
  const price = priceAfter(full, discount)
  if (price >= full) return <Money n={full * packs} />
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <s aria-label={txt.fullPrice((full * packs).toLocaleString('lt-LT'))} className="opacity-70 font-normal decoration-2 decoration-red-400">{(full * packs).toLocaleString('lt-LT')}</s>
      <Money n={price * packs} />
      <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-white text-xs font-bold leading-none whitespace-nowrap">{txt.discount(discount)}</span>
    </span>
  )
}
