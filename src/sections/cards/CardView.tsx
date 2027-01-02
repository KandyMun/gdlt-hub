import { RARITIES, type CardId, type Signed } from './rules'
import { isVintage, typeNames, type CardLevel } from './data'
import CardFace from './CardFace'
import Marks from './Marks'
import type { Design, Mark } from './special/design'
import SpecialFace from './special/SpecialFace'
import { txt } from './text'
import { useTilt } from './tilt'
import './card.css'

interface Props {
  card: CardId
  copyId?: string // the copy whose id is printed on the card
  level: CardLevel
  signed?: Signed // the autograph the copy has
  missing?: boolean // shown greyed out: the player doesn't own it
  faceDown?: boolean
  still?: boolean // doesn't turn and its effects stand still: for many cards moving at once
  playing?: boolean // a special card moves even without the pointer on it: for one card up close
  paused?: boolean // a special card stands still even with the pointer on it
  unfolding?: boolean // it is just becoming a full card, while opening a pack
  design?: Design // for a special card that isn't in packs yet: how it looks
  mark?: Mark | null // an autograph that isn't approved yet
  className?: string
}

// How far a shiny card's colours are turned: 90 to 270 degrees, fixed per level.
const shinyShift = (levelId: number) => 90 + ((levelId * 47) % 181)

// Stands for the id on a signed card that isn't anybody's copy, or whose id isn't known there. Without it
// the texts would stand lower than on the owner's card, and the autograph elsewhere among them.
const NO_ID = '····-····-····'

// A card anywhere on the site. It fills the width it is given and turns towards
// the pointer. Always use this to show a card, so they all behave the same.
export default function CardView({
  card, level, signed, missing, faceDown, still, playing, paused, unfolding, design, mark = signed && level.autographs[signed.id]?.mark,
  copyId = mark ? NO_ID : undefined, className = '',
}: Props) {
  const { ref, handlers } = useTilt()
  const rarity = RARITIES.find((r) => r.id === card.rarity)
  const vintage = isVintage(card, level)

  return (
    <div
      ref={ref}
      className={`gc ${className}`}
      data-missing={missing ? '' : undefined}
      data-still={still ? '' : undefined}
      data-playing={playing ? '' : undefined}
      style={{ '--rarity': rarity?.color, '--shift': `${shinyShift(level.levelId)}deg` } as React.CSSProperties}
      {...(still ? {} : handlers)}
      role="img"
      aria-label={faceDown ? 'Užversta korta' : [level.name, rarity?.name, typeNames(card.types), mark && txt.signed].filter(Boolean).join(', ')}
    >
      <div className="gc-tilt tilt">
        {faceDown ? (
          <div className="gc-back">
            <div className="flex flex-col items-center">
              <img src={`${import.meta.env.BASE_URL}icon.png`} alt="" draggable={false} />
              <span>LTCL</span>
            </div>
          </div>
        ) : (
          <div className="gc-face">
            {card.types.includes('special') && (design || level.special)
              ? <SpecialFace card={card} copyId={copyId} level={level} design={design} playing={playing} still={still || paused} />
              : <CardFace card={card} copyId={copyId} level={level} playing={playing} still={still} paused={paused} unfolding={unfolding} />}
            {mark && <Marks marks={[mark]} playing={playing} still={still || paused} />}
            {vintage && <div className="gc-vintage">{txt.vintage}</div>}
          </div>
        )}
      </div>
    </div>
  )
}
