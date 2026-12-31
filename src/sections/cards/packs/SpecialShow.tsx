import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { RARITIES } from '../rules'
import { imagesOf, type CardLevel, type DrawnCard } from '../data'
import { clipFor, openClip, screenIsTall, soundOfClip, type Film } from '../special/clips'
import { SHOW_SECONDS, type Design, type Place, type Sound } from '../special/design'
import { loadSpecial } from '../special/designs'
import { txt } from '../text'
import { Button } from '../ui'
import { usePicture } from '../usePicture'
import { oneIn, percent } from './odds'
import CardView from '../CardView'
import './show.css'

const SPARKS = 28
const CARD_SECONDS = 4 // how long the card can be seen, at least
const FADE = 0.35 // of everything at the end
const MOVES = 4.4 // the movements of the usual show
const USUAL_SECONDS = MOVES / 2 + CARD_SECONDS + FADE // its flash has cleared off the card at a half of them
const APPEARS = 0.25 // of the card out of a video
const WAIT = 4 // for a video that isn't loaded yet; then the usual show is played, seconds

type Shown = Pick<DrawnCard, 'levelId' | 'rarity' | 'types' | 'id'>
// `at`: the second at which the card comes out of its maker's video, if that is what plays
type Playing = { seconds: number; at?: number; sound?: Sound | null; place?: Place }

// A special card's entrance over the whole screen: its maker's video, out of which the card
// comes, or the usual show. The movements are in show.css.
export default function SpecialShow({ card, level, design, chance, onStart, onEnd, onClick, onSkip }: {
  card: Shown // with all of its types
  level: CardLevel
  design?: Design // one that isn't approved yet
  chance: number // of drawing it, 0 to 1; 0 isn't shown
  onStart: (sound: Sound | null) => void // when it begins to move: its sound starts with it, or the video's own
  onEnd: () => void
  onClick?: () => void
  onSkip: () => void
}) {
  const [playing, setPlaying] = useState<Playing | null>(null) // null until it is known which one
  const film = useRef<HTMLDivElement>(null)
  const calls = useRef({ design, level, onStart, onEnd })
  useEffect(() => { calls.current = { design, level, onStart, onEnd } })

  useEffect(() => {
    let wanted = true
    let own: Film | undefined
    async function begin(): Promise<Playing> {
      const { design, level } = calls.current
      const { show } = design ?? await loadSpecial(level).catch(() => null) ?? {}
      const tall = screenIsTall()
      const clip = show && clipFor(show, tall)
      if (!clip || !wanted || !film.current) return { seconds: USUAL_SECONDS }
      own = openClip(show, clip)
      const all = await own.start(film.current, WAIT)
      if (all === null) return { seconds: USUAL_SECONDS }
      const long = Math.min(SHOW_SECONDS, all)
      const at = Math.min(show.at, long)
      return { seconds: Math.max(long, at + APPEARS + CARD_SECONDS + FADE), at, place: show.places[tall ? 'tall' : 'wide'], sound: await soundOfClip(show, clip) }
    }
    begin().then((now) => {
      if (!wanted) return
      setPlaying(now)
      calls.current.onStart(now.sound ?? null)
    })
    return () => {
      wanted = false
      own?.stop()
    }
  }, [])

  const seconds = playing?.seconds
  // It ends when its last movement does, because on a slow device the movements start late and
  // a clock would cut the card short. The clock is only for when they don't move at all.
  useEffect(() => {
    if (!seconds) return
    const timer = setTimeout(() => calls.current.onEnd(), (seconds + 5) * 1000)
    return () => clearTimeout(timer)
  }, [seconds])

  const own = playing?.at !== undefined
  const { x = 50, y = 50, size = 100 } = playing?.place ?? {}
  return createPortal(
    <div
      className={`show ${own ? 'show-own' : playing ? 'show-usual' : 'show-waiting'}`} onClick={onClick} onAnimationEnd={(e) => { if (e.animationName === 'show-out') onEnd() }} role="status" aria-label={`${txt.specialShow}: ${level.name}`}
      style={{ '--show': `${MOVES}s`, '--end': `${seconds ?? 0}s`, '--fade': `${FADE}s`, '--at': `${playing?.at ?? 0}s`, '--x': `${x}%`, '--y': `${y}%`, '--size': size / 100, '--rarity': RARITIES.find((r) => r.id === card.rarity)?.color } as React.CSSProperties}
    >
      <div ref={film} className="show-film" />
      {playing && !own && <Lights level={level} />}
      <div className="show-place">
        <div className="show-cards">
          {!own && <div className="show-plain"><CardView card={{ ...card, types: [] }} level={level} still /></div>}
          {playing && <div className="show-special"><CardView card={card} copyId={card.id} level={level} design={design} playing /></div>}
        </div>
        {playing && (
          <div className="show-title">
            <b>{txt.specialShow}</b>
            <span>{level.name}</span>
            {chance > 0 && <small>{txt.chance(oneIn(chance), percent(chance))}</small>}
          </div>
        )}
      </div>
      {playing && !own && <div className="show-flash" />}
      <div className="show-skip" onClick={(e) => e.stopPropagation()}><Button onClick={onSkip}>{txt.skipShow}</Button></div>
    </div>,
    document.body,
  )
}

// Light gathers around the plain card and bursts, in front of its own level.
function Lights({ level }: { level: CardLevel }) {
  const { picture, events, ready } = usePicture(imagesOf(level, true))
  return (
    <>
      {picture && <img className="show-level" src={picture} alt="" {...events} data-ready={ready ? '' : undefined} />}
      <div className="show-rays" />
      <div className="show-rays show-rays-back" />
      <div className="show-ring" />
      <div className="show-ring show-ring-late" />
      {Array.from({ length: SPARKS }, (_, i) => (
        // Spread evenly, but not so that it shows.
        <i key={i} className="show-spark" style={{ '--way': `${i * 137.5}deg`, '--far': 0.45 + ((i * 7) % 11) / 18, '--size': 1 + (i % 4) } as React.CSSProperties} />
      ))}
    </>
  )
}
