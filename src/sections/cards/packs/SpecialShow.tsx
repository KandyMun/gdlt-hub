import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { prepareTrack } from '../../../shared/sounds/sounds'
import { startTogether } from '../../../shared/sounds/together'
import { RARITIES } from '../rules'
import { imagesOf, type CardLevel, type DrawnCard } from '../data'
import { clipFor, openClip, screenIsTall, soundOfClip, type Film } from '../special/clips'
import { hexOf, readAura, readTitle, SHOW_SECONDS, type Aura, type Design, type Place, type Sound, type Title } from '../special/design'
import { loadSpecial } from '../special/designs'
import { txt } from '../text'
import { Button } from '../ui'
import { usePicture } from '../usePicture'
import { oneIn, percent } from './odds'
import CardView from '../CardView'
import PullAura from './PullAura'
import ShowTitle from './ShowTitle'
import './show.css'

const SPARKS = 28
const CARD_SECONDS = 4 // how long the card can be seen, at least
const FADE = 0.35 // of everything at the end
const MOVES = 4.4 // the movements of the usual show
const USUAL_SECONDS = MOVES / 2 + CARD_SECONDS + FADE // its flash has cleared off the card at a half of them
const APPEARS = 0.25 // of the card out of a video
const SOUND_WAIT = 1.5 // for its sound, which mostly is loaded already, seconds
const WAIT = 4 // for a video that isn't loaded yet; then the usual show is played, seconds

type Shown = Pick<DrawnCard, 'levelId' | 'rarity' | 'types' | 'id'>
// `at`: the second at which the card comes out of its maker's video, if that is what plays
type Playing = { seconds: number; aura: Aura; title: Title; at?: number; sound?: Sound | null; place?: Place }

// A special card's entrance over the whole screen: its maker's video, out of which the card
// comes, or the usual show. The movements are in show.css.
export default function SpecialShow({ card, level, design, chance, onStart, onCover, onEnd, onClick, onSkip }: {
  card: Shown // with all of its types
  level: CardLevel
  design?: Design // one that isn't approved yet
  chance: number // of drawing it, 0 to 1; 0 isn't shown
  onStart: (sound: Sound | null) => void // when it is to be heard: the card's sound, or the video's own
  onCover?: () => void // when nothing under it can be seen any more
  onEnd: () => void
  onClick?: () => void
  onSkip: () => void
}) {
  const [playing, setPlaying] = useState<Playing | null>(null) // null until it is known which one
  const screen = useRef<HTMLDivElement>(null)
  const film = useRef<HTMLDivElement>(null)
  const opened = useRef<Film>(undefined)
  const calls = useRef({ design, level, onStart, onEnd })
  useEffect(() => { calls.current = { design, level, onStart, onEnd } })

  useEffect(() => {
    let wanted = true
    let own: Film | undefined
    const loaded = (sound: Sound | null | undefined) => sound && Promise.race([prepareTrack(sound.src), new Promise((done) => setTimeout(done, SOUND_WAIT * 1000))])
    async function begin(): Promise<Playing> {
      const { design, level } = calls.current
      const { show, sound: track, aura = readAura(), title = readTitle() } = design ?? await loadSpecial(level).catch(() => null) ?? {}
      const tall = screenIsTall()
      const clip = show && clipFor(show, tall)
      if (!clip || !wanted || !film.current) {
        await loaded(track)
        return { seconds: USUAL_SECONDS, aura, title }
      }
      const sound = await soundOfClip(show, clip)
      await loaded(sound ?? track)
      if (!wanted || !film.current) return { seconds: USUAL_SECONDS, aura, title }
      own = openClip(show, clip)
      const all = await own.start(film.current, WAIT)
      if (all === null) return { seconds: USUAL_SECONDS, aura, title }
      const long = Math.min(SHOW_SECONDS, all)
      const at = Math.min(show.at, long)
      return { seconds: Math.max(long, at + APPEARS + CARD_SECONDS + FADE), aura, title, at, place: show.places[tall ? 'tall' : 'wide'], sound }
    }
    begin().then((now) => {
      if (!wanted) return
      opened.current = own
      setPlaying(now)
    })
    return () => {
      wanted = false
      own?.stop()
    }
  }, [])

  // The sound, the video and the movements start together.
  useLayoutEffect(() => {
    if (!playing || !screen.current) return
    return startTogether(screen.current, {
      sound: () => calls.current.onStart(playing.sound ?? null),
      moving: () => opened.current?.go(),
    })
  }, [playing])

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
  const rarity = RARITIES.find((r) => r.id === card.rarity)?.color ?? '#ffffff'
  return createPortal(
    <div
      ref={screen}
      className={`show ${own ? 'show-own' : playing ? 'show-usual' : 'show-waiting'}`} onClick={onClick} onAnimationEnd={(e) => { if (e.animationName === 'show-in') onCover?.(); if (e.animationName === 'show-out') onEnd() }} role="status" aria-label={`${txt.specialShow}: ${level.name}`}
      style={{ '--show': `${MOVES}s`, '--end': `${seconds ?? 0}s`, '--fade': `${FADE}s`, '--at': `${playing?.at ?? 0}s`, '--x': `${x}%`, '--y': `${y}%`, '--size': size / 100, '--rarity': rarity } as React.CSSProperties}
    >
      <div ref={film} className="show-film" />
      {playing && !own && <Lights level={level} aura={playing.aura} rarity={rarity} />}
      <div className="show-place">
        <div className="show-cards">
          {!own && <div className="show-plain"><CardView card={{ ...card, types: [] }} level={level} still /></div>}
          {playing && <div className="show-special"><PullAura aura={playing.aura} rarity={rarity} /><CardView card={card} copyId={card.id} level={level} design={design} playing /></div>}
        </div>
        {playing && (
          <div className="show-title">
            <ShowTitle title={playing.title} rarity={rarity} />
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

// Light gathers around the plain card and bursts, in front of its own level. It has the colours of
// the effect around the card, and its rays give way to the effects that would be lost in them.
function Lights({ level, aura, rarity }: { level: CardLevel; aura: Aura; rarity: string }) {
  const { picture, events, ready } = usePicture(imagesOf(level, true))
  const usual = readAura()
  const { colour, colour2 } = aura.kind === 'rainbow' ? usual : aura
  const third = colour2 === usual.colour2 ? '#7c3aed' : hexOf(colour, rarity)
  const rays = aura.kind === 'glow' || aura.kind === 'pulse'
  return (
    <div className="show-lights" style={{ '--c1': hexOf(colour, rarity), '--c2': hexOf(colour2, rarity), '--c3': third } as React.CSSProperties}>
      {picture && <img className="show-level" src={picture} alt="" {...events} data-ready={ready ? '' : undefined} />}
      {rays && <div className="show-rays" />}
      {rays && <div className="show-rays show-rays-back" />}
      {aura.kind !== 'none' && <div className="show-ring" />}
      {aura.kind !== 'none' && <div className="show-ring show-ring-late" />}
      {aura.kind !== 'none' && Array.from({ length: SPARKS }, (_, i) => (
        // Spread evenly, but not so that it shows.
        <i key={i} className="show-spark" style={{ '--way': `${i * 137.5}deg`, '--far': 0.45 + ((i * 7) % 11) / 18, '--size': 1 + (i % 4) } as React.CSSProperties} />
      ))}
    </div>
  )
}
