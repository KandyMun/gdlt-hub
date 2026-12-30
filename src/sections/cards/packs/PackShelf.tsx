import { txt } from '../text'
import { Arrow } from '../ui'
import { PACKS } from './packs'
import Pack from './Pack'

// The band with the packs. The chosen one is in the middle and opens when clicked. The
// ones before and after it stand at its sides, turned towards it; with a single pack
// there are no sides and no arrows.
export default function PackShelf({ at, onStep, size, canOpen, onOpen }: {
  at: number // which of PACKS is chosen
  onStep: (by: number) => void
  size: number
  canOpen: boolean
  onOpen: () => void
}) {
  const pack = PACKS[at]
  const side = (by: 1 | -1) => {
    const other = PACKS[(at + by + PACKS.length) % PACKS.length]
    return (
      <button
        type="button"
        aria-label={other.name}
        onClick={() => onStep(by)}
        style={{ transform: `perspective(60rem) rotateY(${by * -24}deg) scale(0.95)` }}
        className="w-44 sm:w-56 shrink-0 brightness-60 hover:brightness-90 transition-[filter] cursor-pointer"
      >
        <span className="block pointer-events-none"><Pack pack={other} size={size} /></span>
      </button>
    )
  }
  return (
    <div className="relative flex justify-center overflow-hidden bg-neutral-800/70 pt-8 pb-7">
      <div className="flex items-center gap-2">
        {PACKS.length > 2 && side(-1)}
        {PACKS.length === 2 && <div className="w-44 sm:w-56 shrink-0" />}
        <button
          type="button"
          aria-label={pack.name}
          // Not `disabled`: browsers don't report the pointer over a disabled button,
          // and the pack turns towards it even when it can't be opened.
          aria-disabled={!canOpen}
          onClick={() => { if (canOpen) onOpen() }}
          className={`w-48 sm:w-60 shrink-0 ${canOpen ? 'cursor-pointer' : 'cursor-default'}`}
        >
          <Pack pack={pack} size={size} />
        </button>
        {PACKS.length > 1 && side(1)}
      </div>
      {PACKS.length > 1 && (
        <>
          <Arrow label={txt.previousPack} onClick={() => onStep(-1)} className="absolute left-3 top-1/2 -translate-y-1/2">‹</Arrow>
          <Arrow label={txt.nextPack} onClick={() => onStep(1)} className="absolute right-3 top-1/2 -translate-y-1/2">›</Arrow>
        </>
      )}
    </div>
  )
}
