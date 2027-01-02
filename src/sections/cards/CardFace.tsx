import { RARITIES, type CardId } from './rules'
import { imagesOf, songOf, typeNames, type CardLevel } from './data'
import { EFFECTS, FULL_PICTURE, ratioOf } from './effects'
import Picture, { Moving } from './special/Picture'
import { usePicture } from './usePicture'
import { useDisplayNames } from '../../shared/userProfiles'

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

// The texts of a card: under the picture, or over the bottom of a full one.
function Info({ card, copyId, level, full }: { card: CardId; copyId: string | undefined; level: CardLevel; full: boolean }) {
  const nameSize = level.name.length > 22 ? 36 : level.name.length > 13 ? 45 : 58
  const [publisher] = useDisplayNames([level.publisher])
  const byline = [publisher, level.releaseDate].filter(Boolean).join(' · ')
  const types = typeNames(card.types)
  const song = songOf(level)
  return (
    <div className="gc-info">
      {!full && !level.custom && <div className="gc-mark" aria-hidden="true">LTCL</div>}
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
  )
}

const Place = ({ level }: { level: CardLevel }) => <div className="gc-place">{level.placement ? `#${level.placement}` : level.custom ? null : '–'}</div>

// What a card had before it became a full one, on its way out: the texts slide down, and the
// small picture, if the full one is another, fades. The movements are in card.css, "Unfolding".
function Leaving({ card, copyId, level, picture }: { card: CardId; copyId: string | undefined; level: CardLevel; picture: string | undefined }) {
  const before = usePicture(imagesOf(level))
  return (
    <div className="gc-content gc-leaving" aria-hidden="true">
      {before.picture && before.picture !== picture && (
        <div className="gc-art" style={ratioOf(before.ratio)}><img src={before.picture} alt="" decoding="sync" draggable={false} {...before.events} style={before.ready ? undefined : { visibility: 'hidden' }} /></div>
      )}
      <Info card={{ ...card, types: card.types.filter((t) => !FULL_PICTURE.includes(t)) }} copyId={copyId} level={level} full={false} />
      <Place level={level} />
    </div>
  )
}

// What is printed on the front of a card. To change a card's design or the
// information on it, this file and the "Contents" part of card.css are enough.
export default function CardFace({ card, copyId, level, playing, still, paused, unfolding }: {
  card: CardId
  copyId: string | undefined
  level: CardLevel
  playing?: boolean
  still?: boolean
  paused?: boolean
  unfolding?: boolean // it is just becoming a full card
}) {
  const full = card.types.some((t) => FULL_PICTURE.includes(t))
  const special = card.types.includes('special')
  const images = imagesOf(level, full)
  const pictures = special && level.animation ? [level.animation, ...images] : images
  const { picture, events, ready, ratio } = usePicture(pictures)

  return (
    <>
      <div className={`gc-content ${full ? 'gc-full' : ''} ${full && unfolding ? 'gc-unfolding' : ''}`}>
        <div className="gc-art" style={ratioOf(ratio)}>
          {picture && picture === level.animation ? (
            <Moving playing={playing} still={still || paused}>
              {(running) => <Picture src={picture} running={running} {...events} style={ready ? undefined : { visibility: 'hidden' }} />}
            </Moving>
          ) : picture && (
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
        <Info card={card} copyId={copyId} level={level} full={full} />
      </div>
      {full && unfolding && <Leaving card={card} copyId={copyId} level={level} picture={picture} />}

      {card.types.map((t) => {
        const Effect = EFFECTS[t]
        return Effect ? <Effect key={t} image={picture} ratio={ratio} seed={level.levelId} /> : null
      })}

      {!full && <Place level={level} />}
      <Stars n={RARITIES.findIndex((r) => r.id === card.rarity) + 1} />
    </>
  )
}
