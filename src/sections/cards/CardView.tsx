import { RARITIES, type CardId } from './rules'
import { isVintage, typeNames, type CardLevel } from './data'
import CardFace from './CardFace'
import { useTilt } from './tilt'
import './card.css'

interface Props {
  card: CardId
  copyId?: string // the copy whose id is printed on the card
  level: CardLevel
  missing?: boolean // shown greyed out: the player doesn't own it
  faceDown?: boolean
  still?: boolean // doesn't turn and its effects stand still: for many cards moving at once
  className?: string
}

// How far a shiny card's colours are turned: 90 to 270 degrees, fixed per level.
const shinyShift = (levelId: number) => 90 + ((levelId * 47) % 181)

// A card anywhere on the site. It fills the width it is given and turns towards
// the pointer. Always use this to show a card, so they all behave the same.
export default function CardView({ card, copyId, level, missing, faceDown, still, className = '' }: Props) {
  const { ref, handlers } = useTilt()
  const rarity = RARITIES.find((r) => r.id === card.rarity)

  return (
    <div
      ref={ref}
      className={`gc ${className}`}
      data-missing={missing ? '' : undefined}
      data-still={still ? '' : undefined}
      style={{ '--rarity': rarity?.color, '--shift': `${shinyShift(level.levelId)}deg` } as React.CSSProperties}
      {...(still ? {} : handlers)}
      role="img"
      aria-label={faceDown ? 'Užversta korta' : [level.name, rarity?.name, typeNames(card.types)].filter(Boolean).join(', ')}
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
          <div className="gc-face"><CardFace card={card} copyId={copyId} level={level} vintage={isVintage(card, level)} still={still} /></div>
        )}
      </div>
    </div>
  )
}
