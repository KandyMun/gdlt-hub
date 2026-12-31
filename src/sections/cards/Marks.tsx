import { useRef } from 'react'
import type { CardLevel } from './data'
import type { Signed } from './rules'
import type { Mark } from './special/design'
import { calm, usePointerOver } from './special/moving'
import Video from './special/Video'
import { txt } from './text'

const u = (n: number) => `calc(${n} * var(--u))`

// Pictures stuck on top of a card (`Mark` in functions/src/cards/design.ts): autographs, and
// anything else that is put on a card by hand. CardView draws them; the card cuts off what is
// over its edge. They are placed with special/Arrange.tsx.
//
// Videos move while the pointer is on the card, or always when it is `playing`; animated
// pictures (GIF and similar) always do.
export default function Marks({ marks, playing, still }: { marks: Mark[]; playing?: boolean; still?: boolean }) {
  return (
    <div className="gc-marks">
      {marks.map((m, i) => (
        <div key={i} style={{ left: u(m.x), top: u(m.y), width: u(m.w), height: u(m.h), transform: m.turn ? `rotate(${m.turn}deg)` : undefined }}>
          {m.video ? <MarkVideo mark={m} playing={playing} still={still} /> : <img src={m.src} alt="" draggable={false} />}
        </div>
      ))}
    </div>
  )
}

function MarkVideo({ mark, playing, still }: { mark: Mark; playing?: boolean; still?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const over = usePointerOver(ref)
  return (
    <div ref={ref}>
      <Video src={mark.src} still={mark.still} running={!still && !calm.matches && !!(playing || over)} style={{}} />
    </div>
  )
}

const PEN = 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z'

// Says next to a card that it is a signed one, and which of how many: "✎ 3/10".
export function SignedTag({ signed, level, className = '' }: { signed: Signed | undefined; level: CardLevel; className?: string }) {
  if (!signed) return null
  const run = level.autographs[signed.id]?.run
  const number = run ? `${signed.n}/${run}` : `${signed.n}`
  return (
    <span title={txt.signedTitle(number)} className={`inline-flex items-center gap-1 text-amber-300 font-semibold whitespace-nowrap ${className}`}>
      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={txt.signed}><path d={PEN} /></svg>
      {number}
    </span>
  )
}
