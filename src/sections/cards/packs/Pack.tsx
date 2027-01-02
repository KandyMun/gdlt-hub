import { cardsN } from '../text'
import { packPicture } from '../data'
import type { CardPack } from '../rules'
import { useTilt } from '../tilt'
import './pack.css'

// The picture of a pack. It fills the width it is given and turns towards the
// pointer like a card. The top strip is a
// separate piece, so that it can be torn off when the pack is opened.
export default function Pack({ pack, size }: { pack: Pick<CardPack, 'name' | 'colour' | 'picture'>; size: number }) {
  const { ref, handlers } = useTilt()
  return (
    <div ref={ref} className="pack" style={{ '--pack': pack.colour } as React.CSSProperties} {...handlers}>
      <div className="pack-tilt tilt">
        <div className="pack-body">
          <div className="pack-frame">
            <img src={packPicture(pack.picture)} alt="" draggable={false} />
            <div className="pack-name">{pack.name}</div>
            <div className="pack-count">{cardsN(size)}</div>
          </div>
        </div>
        <div className="pack-top" />
      </div>
    </div>
  )
}
