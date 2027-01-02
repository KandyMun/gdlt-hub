import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { prepareTrack } from '../../../shared/sounds/sounds'
import { startTogether } from '../../../shared/sounds/together'
import { RARITIES } from '../rules'
import { imagesOf, type CardLevel, type DrawnCard } from '../data'
import { clipFor, openClip, screenIsTall, soundOfClip, type Film } from '../special/clips'
import { hexOf, readAura, readTitle, SHOW_SECONDS, type Aura, type Design, type Place, type Sound, type Title } from '../special/design'
import { loadSpecial } from '../special/designs'
import { InShow, useHoldsOthers } from '../special/onstage'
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
const WAIT = 25 // for a video that isn't loaded yet; then the usual show is played, seconds
const SMOOTH_WAIT = 30 // until the video can go on without stopping and the card has its pictures, all together, seconds
const ENOUGH = 2 // of a video, seconds
const SURE = 1.3 // the rest of a video has to come this much faster than it is played
const STUCK = 1.5 // when nothing more has come for so long, and the browser doesn't want more, it isn't waited for, seconds
const TELL = 0.8 // after so long it says that it is loading, seconds
const COMES = 0.36 // the part of the usual show after which its card comes out
const AHEAD = 0.1 // the card begins to move this much before it comes out, seconds

type Shown = Pick<DrawnCard, 'levelId' | 'rarity' | 'types' | 'id'>
// `at`: the second at which the card comes out of its maker's video, if that is what plays
type Playing = { seconds: number; aura: Aura; title: Title; at?: number; sound?: Sound | null; place?: Place }

// How many seconds of a video are here already.
const has = (v: HTMLVideoElement) => (v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0)
const isComing = (screen: HTMLElement) => !!screen.querySelector('[data-coming]') // a video that isn't on the page yet
// Whether all pictures are here, and so much of the videos that the rest will come in time.
// `since`: how long they have been loading here, and `first` how much of each was here at once.
const isReady = (screen: HTMLElement, since: number, first: Map<HTMLVideoElement, number>) =>
  [...screen.querySelectorAll('video')].every((v) => {
    const now = has(v)
    if (!first.has(v)) first.set(v, now)
    if (v.error || now >= v.duration - 0.2 || (v.src.startsWith('blob:') && v.readyState > 2)) return true // a blob is a file that is here already
    return v.readyState === 4 && now >= ENOUGH && (now - first.get(v)!) / since >= ((v.duration - now) / v.duration) * SURE
  })
  && [...screen.querySelectorAll('img')].every((i) => i.complete) && !isComing(screen)
// Whether the browser is still downloading any of them: it stops when it has enough ahead.
const isLoading = (screen: HTMLElement) => isComing(screen) || [...screen.querySelectorAll('video')].some((v) => !v.error && v.networkState === v.NETWORK_LOADING)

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
  const [out, setOut] = useState(false) // the card has come out
  const [covers, setCovers] = useState(false)
  useHoldsOthers(covers)
  const opened = useRef<Film>(undefined)
  const calls = useRef({ design, level, onStart, onEnd })
  useEffect(() => { calls.current = { design, level, onStart, onEnd } })

  useEffect(() => {
    let wanted = true
    let own: Film | undefined
    const loaded = (sound: Sound | null | undefined) => sound && Promise.race([prepareTrack(sound.src), new Promise((done) => setTimeout(done, SOUND_WAIT * 1000))])
    const latest = performance.now() + SMOOTH_WAIT * 1000
    async function ready() {
      const [began, first] = [performance.now(), new Map<HTMLVideoElement, number>()]
      let [came, before] = [began, -1]
      for (;;) {
        await new Promise((done) => setTimeout(done, 50)) // the card may be only just put on the page
        const now = performance.now()
        if (!wanted || now > latest || !screen.current || isReady(screen.current, (now - began) / 1000, first)) return
        const all = [...screen.current.querySelectorAll('video')].reduce((sum, v) => sum + has(v) + v.readyState, 0)
        if (all !== before) [came, before] = [now, all]
        else if (now - came > STUCK * 1000 && !isLoading(screen.current)) return
      }
    }
    async function begin(): Promise<Playing> {
      const { design, level } = calls.current
      const { show, sound: track, aura = readAura(), title = readTitle() } = design ?? await loadSpecial(level).catch(() => null) ?? {}
      const tall = screenIsTall()
      const clip = show && clipFor(show, tall)
      if (!clip || !wanted || !film.current) {
        await Promise.all([loaded(track), ready()])
        return { seconds: USUAL_SECONDS, aura, title }
      }
      const sound = await soundOfClip(show, clip)
      await loaded(sound ?? track)
      if (!wanted || !film.current) return { seconds: USUAL_SECONDS, aura, title }
      own = openClip(clip)
      const all = await own.start(film.current, WAIT)
      await ready()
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
    let comes: ReturnType<typeof setTimeout> | undefined
    const stop = startTogether(screen.current, {
      sound: () => calls.current.onStart(playing.sound ?? null),
      moving: () => {
        opened.current?.go()
        comes = setTimeout(() => setOut(true), Math.max(0, (playing.at ?? MOVES * COMES) - AHEAD) * 1000)
      },
    })
    return () => { stop(); clearTimeout(comes) }
  }, [playing])

  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), TELL * 1000)
    return () => clearTimeout(timer)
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
  const rarity = RARITIES.find((r) => r.id === card.rarity)?.color ?? '#ffffff'
  return createPortal(
    <div
      ref={screen}
      className={`show ${own ? 'show-own' : playing ? 'show-usual' : 'show-waiting'}`} onClick={onClick} onAnimationEnd={(e) => { if (e.animationName === 'show-in') { setCovers(true); onCover?.() } if (e.animationName === 'show-out') onEnd() }} role="status" aria-label={`${txt.specialShow}: ${level.name}`}
      style={{ '--show': `${MOVES}s`, '--end': `${seconds ?? 0}s`, '--fade': `${FADE}s`, '--at': `${playing?.at ?? 0}s`, '--x': `${x}%`, '--y': `${y}%`, '--size': size / 100, '--rarity': rarity } as React.CSSProperties}
    >
      <div ref={film} className="show-film" />
      {playing && !own && <Lights level={level} aura={playing.aura} rarity={rarity} />}
      <div className="show-place">
        <div className="show-cards">
          {!own && <div className="show-plain"><CardView card={{ ...card, types: [] }} level={level} still /></div>}
          <div className="show-special">
            {playing && <PullAura aura={playing.aura} rarity={rarity} />}
            <InShow value={out ? 'on' : 'waiting'}><CardView card={card} copyId={card.id} level={level} design={design} playing /></InShow>
          </div>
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
      {slow && !playing && <p className="show-loading">{txt.loadingShow}</p>}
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
