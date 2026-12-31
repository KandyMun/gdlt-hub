import { Link } from 'react-router-dom'
import { imagesOf, useSignable, type Signable } from './data'
import { CARD_TYPES } from './rules'
import Video from './special/Video'
import { txt } from './text'
import { usePicture } from './usePicture'
import './signedStrip.css'

// A strip that goes round and shows which signed cards are still in packs. It can stand on any
// page; without such cards there is nothing.
export default function SignedStrip({ className = '' }: { className?: string }) {
  const cards = useSignable()
  if (cards.length === 0) return null
  return (
    <section className={`rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5 ${className}`}>
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h2 className="text-lg font-semibold text-white">{txt.signedStrip}</h2>
        <span className="text-sm text-neutral-400 whitespace-nowrap">{txt.signedStripLeft(cards.reduce((sum, c) => sum + c.left, 0))}</span>
      </div>
      <div className="ss" style={{ '--n': cards.length } as React.CSSProperties}>
        {/* The second one follows the first, so that there is no gap when it starts over. */}
        {[false, true].map((again) => (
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
    <Link to="/packs" className="ss-tile" title={`${level.name}. ${txt.signedBy} ${by}`}>
      {picture && <img className="ss-level" src={picture} alt="" loading="lazy" {...events} data-ready={ready ? '' : undefined} />}
      <span className="ss-mark" style={{ transform: mark.turn ? `rotate(${mark.turn}deg)` : undefined }}>
        {mark.video ? <Video src={mark.src} still={mark.still} running={false} style={{ objectFit: 'contain' }} /> : <img src={mark.src} alt="" loading="lazy" />}
      </span>
      <span className="ss-text">
        <b>{level.name}</b>
        <span>{txt.signedStripOf(left, run)}</span>
        <i>{CARD_TYPES.find((t) => t.id === type)?.name}</i>
      </span>
    </Link>
  )
}
