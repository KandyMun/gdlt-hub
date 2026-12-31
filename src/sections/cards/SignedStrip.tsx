import { useCallback, useEffect, useRef, useState } from 'react'
import { imagesOf, type Signable } from './data'
import { CARD_TYPES } from './rules'
import Video from './special/Video'
import { txt } from './text'
import { usePicture } from './usePicture'
import SignedWindow from './SignedWindow'
import './signedStrip.css'

// A strip that shows which signed cards are still in packs, and for two days those that have just
// run out. A click on one shows who got them. It goes round when they don't fit in
// it, and can be dragged; otherwise they stand in the middle. It can be on any page; without such cards there is nothing. The cards are from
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
  const [open, setOpen] = useState('')
  const { dragged, events } = useDrag()
  const close = useCallback(() => setOpen(''), [])
  const left = cards.reduce((sum, c) => sum + c.left, 0)
  const opened = cards.find((c) => c.id === open)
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
        {left > 0 && <span className="text-sm text-neutral-400 whitespace-nowrap">{txt.signedStripLeft(left)}</span>}
      </div>
      <div ref={strip} className="ss" data-moves={moves ? '' : undefined} data-dragged={dragged ? '' : undefined} {...(moves && events)} style={{ '--n': count } as React.CSSProperties}>
        {/* The second one follows the first, so that there is no gap when it starts over. It can
            be clicked too, but the keyboard and screen readers have enough of the first. */}
        {(moves ? [false, true] : [false]).map((again) => (
          <ul key={String(again)} className="ss-round" aria-hidden={again || undefined}>
            {cards.map((c) => <li key={c.id}><Tile card={c} again={again} onOpen={() => setOpen(c.id)} /></li>)}
          </ul>
        ))}
      </div>
      {opened && <SignedWindow {...opened} onClose={close} />}
    </section>
  )
}

const DRAG = 6 // px the pointer moves before it is a drag and not a click

// Turns the strip by hand: its animation is set to an earlier or later moment.
function useDrag() {
  const [dragged, setDragged] = useState(false)
  const from = useRef<{ x: number; moving: boolean } | null>(null)
  const justDragged = useRef(false)
  const stop = () => {
    from.current = null
    setDragged(false)
  }
  const events: React.HTMLAttributes<HTMLDivElement> = {
    onPointerDown(e) {
      justDragged.current = false
      if (e.isPrimary && e.button === 0) from.current = { x: e.clientX, moving: false }
    },
    onPointerMove(e) {
      const start = from.current
      if (!start || !e.isPrimary) return
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) return stop() // let go of outside the strip
      const by = e.clientX - start.x
      if (!start.moving) {
        if (Math.abs(by) < DRAG) return
        start.moving = justDragged.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        setDragged(true)
      }
      start.x = e.clientX
      const box = e.currentTarget
      const rows = [...box.children] as HTMLElement[]
      const all = rows.flatMap((row) => row.getAnimations())
      if (!all.length) box.scrollLeft -= by // when the visitor wants less motion
      for (const one of all) {
        const round = Number(one.effect?.getComputedTiming().duration)
        const at = Number(one.currentTime) - (by / rows[0].offsetWidth) * round
        one.currentTime = ((at % round) + round) % round
      }
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onClickCapture(e) {
      if (justDragged.current) e.stopPropagation()
      justDragged.current = false
    },
    onDragStart: (e) => e.preventDefault(), // the browser would drag the picture away
  }
  return { dragged, events }
}

function Tile({ card: { level, autograph: { mark, type, run, by }, left }, again, onOpen }: { card: Signable; again: boolean; onOpen: () => void }) {
  const { picture, events, ready } = usePicture(imagesOf(level))
  return (
    <button type="button" className="ss-tile" title={`${level.name}. ${txt.signedBy} ${by}`} tabIndex={again ? -1 : undefined} data-gone={left ? undefined : ''} onClick={onOpen}>
      {picture && <img className="ss-level" src={picture} alt="" loading="lazy" {...events} data-ready={ready ? '' : undefined} />}
      <span className="ss-mark" style={{ transform: mark.turn ? `rotate(${mark.turn}deg)` : undefined }}>
        {mark.video ? <Video src={mark.src} still={mark.still} running={false} style={{ objectFit: 'contain' }} /> : <img src={mark.src} alt="" loading="lazy" />}
      </span>
      <span className="ss-text">
        <b>{level.name}</b>
        <span>{txt.signedStripOf(left, run)}</span>
        <i>{CARD_TYPES.find((t) => t.id === type)?.name}</i>
      </span>
    </button>
  )
}
