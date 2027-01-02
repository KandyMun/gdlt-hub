import { txt } from '../text'
import { Arrow } from '../ui'
import type { FullPack } from '../data'
import Pack from './Pack'

// The band with the packs. The chosen one is in the middle and opens when clicked. The
// ones before and after it stand at its sides, turned towards it; with a single pack
// there are no sides and no arrows.
export default function PackShelf({ packs, discountOf, at, onStep, size, canOpen, onOpen }: {
  packs: FullPack[]
  discountOf: (packId: string) => number // percent
  at: number // which of them is chosen
  onStep: (by: number) => void
  size: number
  canOpen: boolean
  onOpen: () => void
}) {
  const pack = packs[at]
  const picture = (p: FullPack) => (
    <span className="relative block">
      <Pack pack={p} size={size} />
      {discountOf(p.id) > 0 && (
        <span className="absolute z-10 top-8 -right-2 rotate-6 rounded-lg bg-red-600 px-2 py-0.5 text-white text-lg font-extrabold shadow-lg pointer-events-none">{txt.discount(discountOf(p.id))}</span>
      )}
    </span>
  )
  const side = (by: 1 | -1) => {
    const other = packs[(at + by + packs.length) % packs.length]
    return (
      <button
        type="button"
        aria-label={other.name}
        onClick={() => onStep(by)}
        style={{ transform: `perspective(60rem) rotateY(${by * -24}deg) scale(0.95)` }}
        className="w-44 sm:w-56 shrink-0 brightness-60 hover:brightness-90 transition-[filter] cursor-pointer"
      >
        <span className="block pointer-events-none">{picture(other)}</span>
      </button>
    )
  }
  return (
    <div className="relative flex justify-center overflow-hidden bg-neutral-800/70 pt-8 pb-7">
      <div className="flex items-center gap-2">
        {packs.length > 2 && side(-1)}
        {packs.length === 2 && <div className="w-44 sm:w-56 shrink-0" />}
        <button
          type="button"
          aria-label={pack.name}
          // Not `disabled`: browsers don't report the pointer over a disabled button,
          // and the pack turns towards it even when it can't be opened.
          aria-disabled={!canOpen}
          onClick={() => { if (canOpen) onOpen() }}
          className={`w-48 sm:w-60 shrink-0 ${canOpen ? 'cursor-pointer' : 'cursor-default'}`}
        >
          {picture(pack)}
        </button>
        {packs.length > 1 && side(1)}
      </div>
      {packs.length > 1 && (
        <>
          <Arrow label={txt.previousPack} onClick={() => onStep(-1)} className="absolute left-3 top-1/2 -translate-y-1/2">‹</Arrow>
          <Arrow label={txt.nextPack} onClick={() => onStep(1)} className="absolute right-3 top-1/2 -translate-y-1/2">›</Arrow>
        </>
      )}
    </div>
  )
}
