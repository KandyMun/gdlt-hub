import { cardsN } from '../text'
import type { PackLook } from './packs'
import { useTilt } from '../tilt'
import './pack.css'

// The picture of a pack. It fills the width it is given and turns towards the
// pointer like a card. The top strip is a
// separate piece, so that it can be torn off when the pack is opened.
export default function Pack({ pack, size }: { pack: PackLook; size: number }) {
  const { ref, handlers } = useTilt()
  return (
    <div ref={ref} className="pack" style={{ '--pack': pack.colour } as React.CSSProperties} {...handlers}>
      <div className="pack-tilt tilt">
        <div className="pack-body">
          <div className="pack-frame">
            <img src={`${import.meta.env.BASE_URL}${pack.icon}`} alt="" draggable={false} />
            <div className="pack-name">{pack.name}</div>
            <div className="pack-count">{cardsN(size)}</div>
          </div>
          {pack.badge && <div className="pack-badge">{pack.badge}</div>}
        </div>
        <div className="pack-top" />
      </div>
    </div>
  )
}
