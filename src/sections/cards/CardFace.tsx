import { RARITIES, type CardId } from './rules'
import { songOf, typeNames, type CardLevel } from './data'
import { EFFECTS, FULL_PICTURE } from './effects'
import { txt } from './text'
import { usePicture } from './usePicture'

function Stars({ n }: { n: number }) {
  return (
    <div className="gc-stars">
      {Array.from({ length: n }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 1.5l3.1 6.9 7.4.8-5.5 5 1.5 7.3L12 17.8l-6.5 3.7L7 14.2l-5.5-5 7.4-.8z" />
        </svg>
      ))}
    </div>
  )
}

// What is printed on the front of a card. To change a card's design or the
// information on it, this file and the "Contents" part of card.css are enough.
export default function CardFace({ card, copyId, level, vintage, still }: {
  card: CardId
  copyId: string | undefined
  level: CardLevel
  vintage: boolean
  still?: boolean
}) {
  const full = card.types.some((t) => FULL_PICTURE.includes(t))
  const special = card.types.includes('special')
  const pictures = special && level.animation ? [level.animation, ...level.images] : level.images
  const { picture, events, ready } = usePicture(pictures)

  const nameSize = level.name.length > 22 ? 36 : level.name.length > 13 ? 45 : 58
  const byline = [level.publisher, level.releaseDate].filter(Boolean).join(' · ')
  const types = typeNames(card.types)
  const song = songOf(level)

  return (
    <>
      <div className={`gc-content ${full ? 'gc-full' : ''}`}>
        <div className="gc-art">
          {picture && (
            <img
              src={picture}
              alt=""
              loading={still ? 'eager' : 'lazy'}
              draggable={false}
              {...events}
              style={ready ? undefined : { visibility: 'hidden' }}
            />
          )}
        </div>
        <div className="gc-info">
          {!full && <div className="gc-mark" aria-hidden="true">LTCL</div>}
          <div className="gc-name" style={{ fontSize: `calc(${nameSize} * var(--u))` }}>{level.name}</div>
          <div className="gc-meta">
            {song && <div>♪ {song}</div>}
            {byline && <div>{byline}</div>}
          </div>
          {!full && level.description && <div className="gc-desc">{level.description}</div>}
          <div className="gc-ids" style={full ? { marginTop: 'calc(12 * var(--u))' } : undefined}>
            {types && <div>{types}</div>}
            {!full && <div>ID {level.levelId}</div>}
            {copyId && <div className="gc-code">{copyId}</div>}
          </div>
        </div>
      </div>

      {card.types.map((t) => {
        const Effect = EFFECTS[t]
        return Effect ? <Effect key={t} image={picture} seed={level.levelId} /> : null
      })}

      {!full && (
        <div className="gc-place">{level.placement ? `#${level.placement}` : '–'}</div>
      )}
      <Stars n={RARITIES.findIndex((r) => r.id === card.rarity) + 1} />
      {vintage && <div className="gc-vintage">{txt.vintage}</div>}
    </>
  )
}
