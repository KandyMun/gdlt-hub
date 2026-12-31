import { useEffect, useRef, useState } from 'react'
import { imagesOf, type Signable } from './data'
import { CARD_TYPES } from './rules'
import Video from './special/Video'
import { txt } from './text'
import { usePicture } from './usePicture'
import './signedStrip.css'

// A strip that shows which signed cards are still in packs. It goes round when they don't fit in
// it, otherwise they stand in the middle. It can be on any page; without such cards there is nothing. The cards are from
// `signableOf`.
export default function SignedStrip({ cards: now, paused = false, className = '' }: {
  cards: Signable[] // the same list until something in it changes
  paused?: boolean // shows no news, so that it doesn't tell what is in a pack being opened
  className?: string
}) {
  const [cards, setCards] = useState(now)
  if (!paused && cards !== now) setCards(now)
  const strip = useRef<HTMLDivElement>(null)
  const [moves, setMoves] = useState(false)
  const count = cards.length
  useEffect(() => {
    const box = strip.current
    if (!box) return
    const size = new ResizeObserver(() => {
      const one = box.querySelector('li')?.offsetWidth ?? 0
      const gap = parseFloat(getComputedStyle(box.children[0]).columnGap) || 0
      setMoves(count * (one + gap) - gap > box.clientWidth)
    })
    size.observe(box)
    return () => size.disconnect()
  }, [count])
  if (count === 0) return null
  return (
    <section className={`rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5 ${className}`}>
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h2 className="text-lg font-semibold text-white">{txt.signedStrip}</h2>
        <span className="text-sm text-neutral-400 whitespace-nowrap">{txt.signedStripLeft(cards.reduce((sum, c) => sum + c.left, 0))}</span>
      </div>
      <div ref={strip} className="ss" data-moves={moves ? '' : undefined} style={{ '--n': count } as React.CSSProperties}>
        {/* The second one follows the first, so that there is no gap when it starts over. */}
        {(moves ? [false, true] : [false]).map((again) => (
          <ul key={String(again)} className="ss-round" aria-hidden={again || undefined} inert={again}>
            {cards.map((c) => <li key={c.id}><Tile {...c} /></li>)}
          </ul>
        ))}
      </div>
    </section>
  )
}

function Tile({ level, autograph: { mark, type, run, by }, left }: Signable) {
  const { picture, events, ready } = usePicture(imagesOf(level))
  return (
    <div className="ss-tile" title={`${level.name}. ${txt.signedBy} ${by}`}>
      {picture && <img className="ss-level" src={picture} alt="" loading="lazy" {...events} data-ready={ready ? '' : undefined} />}
      <span className="ss-mark" style={{ transform: mark.turn ? `rotate(${mark.turn}deg)` : undefined }}>
        {mark.video ? <Video src={mark.src} still={mark.still} running={false} style={{ objectFit: 'contain' }} /> : <img src={mark.src} alt="" loading="lazy" />}
      </span>
      <span className="ss-text">
        <b>{level.name}</b>
        <span>{txt.signedStripOf(left, run)}</span>
        <i>{CARD_TYPES.find((t) => t.id === type)?.name}</i>
      </span>
    </div>
  )
}
