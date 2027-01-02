import { useEffect, useRef, useState } from 'react'
import { playTrack, useSoundVolume } from '../../../shared/sounds/sounds'
import type { CardLevel } from '../data'
import SpecialShow from '../packs/SpecialShow'
import { Button } from '../ui'
import { CLIP_FILES, clipFor, filmHasSound, hasSound, uploadClip } from './clips'
import { Num } from './controls'
import { useAddress } from './files'
import { useHeld } from './onstage'
import { CARD_SIZES, readPlaces, SHOW_SECONDS, SOUND_LOUDEST, SOUND_SECONDS, type Clip, type Design, type Place, type Show } from './design'
import { wtxt } from './text'
import Upload from './Upload'

const SCREENS = [
  { id: 'wide', tall: false, shape: '16 / 9', cls: 'flex-[3.2]' },
  { id: 'tall', tall: true, shape: '9 / 19.5', cls: 'flex-1' },
] as const
type Version = 'wide' | 'tall'
const LAST = 0.05 // seconds before the end of a video that still have a picture

// What a computer and a phone show of it, and where the card comes out. With `onPlace` the card
// can be dragged, in each screen by itself. The card is faint until its second
// comes, and when that is changed the videos stop at it for a moment.
export function ShowFrames({ show, onSeconds, onPlace }: {
  show: Show
  onSeconds?: (clip: Clip, seconds: number) => void
  onPlace?: (id: Version, place: Partial<Place>) => void
}) {
  const { at } = show
  const screens = useRef<HTMLDivElement>(null)
  const before = useRef(at)
  const held = useHeld()
  const waits = useRef(held)
  useEffect(() => {
    waits.current = held
    for (const film of screens.current?.querySelectorAll('video') ?? []) {
      if (held) film.pause()
      else film.play().catch(() => {})
    }
  }, [held])
  useEffect(() => {
    if (before.current === at) return
    before.current = at
    const films = [...screens.current?.querySelectorAll('video') ?? []].filter((film) => film.duration > 0)
    for (const film of films) {
      film.pause()
      film.currentTime = Math.min(at, film.duration - LAST)
    }
    const timer = setTimeout(() => { if (!waits.current) films.forEach((film) => { film.play().catch(() => {}) }) }, 1500)
    return () => clearTimeout(timer)
  }, [at])
  return (
    <div ref={screens} className="flex items-end gap-3 max-w-md">
      {SCREENS.map(({ id, tall, shape, cls }) => {
        const clip = clipFor(show, tall)
        const style = clip ? { objectPosition: `${clip.x}% ${clip.y}%` } : undefined
        return (
          <figure key={id} className={`${cls} min-w-0`}>
            {clip && (
              <div className="sf" style={{ aspectRatio: shape }}>
                {clip.gif ? <img key={clip.src} src={clip.src} alt="" style={style} /> : (
                  <Film
                    key={clip.src} file={clip.src} autoPlay={!held} style={style}
                    onLoadedMetadata={(e) => onSeconds?.(clip, Math.min(SHOW_SECONDS, e.currentTarget.duration))}
                    onTimeUpdate={({ currentTarget: film }) => film.parentElement?.toggleAttribute('data-out', film.currentTime >= Math.min(at, film.duration - LAST) - 0.01)}
                  />
                )}
                <PlacedCard place={show.places[id]} tall={tall} onMove={onPlace && ((place) => onPlace(id, place))} />
              </div>
            )}
            <figcaption className="text-neutral-400 text-xs mt-1 text-center">{wtxt.showScreens[id]}</figcaption>
          </figure>
        )
      })}
    </div>
  )
}

function Film({ file, ...rest }: { file: string } & React.VideoHTMLAttributes<HTMLVideoElement>) {
  return <video src={useAddress(file, true) ?? undefined} loop muted playsInline {...rest} />
}

// The card with its title in a small screen.
function PlacedCard({ place, tall, onMove }: { place: Place; tall: boolean; onMove?: (place: Partial<Place>) => void }) {
  const from = useRef<{ left: number; top: number; place: Place } | null>(null)
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = from.current
    const screen = e.currentTarget.parentElement
    const card = e.currentTarget.firstElementChild
    if (!start || !screen || !card) return
    // 100 is as far as there is room for it.
    const part = (first: number, moved: number, room: number) => (room < 1 ? first : Math.round(Math.min(100, Math.max(0, first + (moved / room) * 100))))
    onMove?.({
      x: part(start.place.x, e.clientX - start.left, screen.clientWidth - card.clientWidth),
      y: part(start.place.y, e.clientY - start.top, screen.clientHeight - e.currentTarget.offsetHeight),
    })
  }
  return (
    <div
      className="sf-card" data-tall={tall ? '' : undefined} data-moves={onMove ? '' : undefined}
      style={{ '--x': `${place.x}%`, '--y': `${place.y}%`, '--size': place.size / 100 } as React.CSSProperties}
      onPointerDown={onMove && ((e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { left: e.clientX, top: e.clientY, place } })}
      onPointerMove={onMove && drag}
      onPointerUp={() => { from.current = null }} onPointerCancel={() => { from.current = null }}
    >
      <i /><b />
    </div>
  )
}

// Shows it over the whole screen, just as when the card is drawn, with its sound.
export function PlayShow({ design, level, rarity }: { design: Design; level: CardLevel; rarity: string }) {
  const [on, setOn] = useState(false)
  const stop = useRef<() => void>(undefined)
  useEffect(() => () => stop.current?.(), [])
  const end = () => { stop.current?.(); setOn(false) }
  return (
    <>
      <Button className="self-start" onClick={() => setOn(true)}>▶ {wtxt.showPlay}</Button>
      {on && (
        <SpecialShow
          card={{ levelId: level.levelId, rarity, types: ['special'], id: '7K3F-9QXM-2B8D' }} level={level} design={design} chance={0}
          onStart={(film) => { const sound = film ?? design.sound; if (sound) stop.current = playTrack(sound.src, { volume: sound.volume, longest: SOUND_SECONDS }) }}
          onEnd={end} onSkip={end}
        />
      )}
    </>
  )
}

// Whether the video's own sound is heard or an uploaded track.
export function ShowSound({ show, onChange }: { show: Show; onChange: (set: Partial<Show>, mark: string) => void }) {
  const off = useSoundVolume() === 0
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-white font-semibold text-sm">{wtxt.heard}</h2>
      <div className="flex flex-wrap gap-1">
        {[true, false].map((heard) => (
          <button key={String(heard)} type="button" aria-pressed={show.heard === heard} className={`px-3 py-1.5 rounded-lg text-sm font-medium ${show.heard === heard ? 'bg-violet-600 text-white' : 'text-neutral-400 hover:text-white'}`}
            onClick={() => onChange({ heard }, '')}>
            {heard ? wtxt.heardFilm : wtxt.heardTrack}
          </button>
        ))}
      </div>
      {show.heard && (
        <>
          <p className="text-neutral-400 text-xs">{wtxt.heardHint}</p>
          <Num label={wtxt.soundVolume} value={Math.round(show.volume * 100)} min={0} max={SOUND_LOUDEST * 100} slider onChange={(v) => onChange({ volume: v / 100 }, 'show volume')} />
          {off && <p className="text-amber-300 text-xs">{wtxt.soundOff}</p>}
        </>
      )}
    </div>
  )
}

// Where a maker gives a special card a video or a GIF over the whole screen. `shown` is the same
// with lighter files (designs.ts).
export default function ShowField({ show, shown, track, onChange }: { show: Show | null; shown: Show | null; track: boolean; onChange: (to: (show: Show | null) => Show | null, mark: string) => void }) {
  const [lengths, setLengths] = useState<Record<string, number>>({}) // by the address of the file
  const seconds = Math.max(0, ...[shown?.wide, shown?.tall].map((clip) => (clip && (clip.gif || lengths[clip.src])) || 0)) || SHOW_SECONDS
  const set = (id: Version, clip: Clip | null, at?: number) => onChange((now) => {
    // The first video with a sound is heard at once, unless the card has a track already.
    const heard = now && filmHasSound(now) ? now.heard : hasSound(clip) && !track
    const next: Show = { wide: null, tall: null, places: readPlaces(), at: at ?? 0, volume: 1, ...now, heard, [id]: clip }
    return next.wide || next.tall ? next : null
  }, '')
  const change = (id: Version, to: Partial<Clip>, mark: string) => onChange((now) => {
    const clip = now?.[id]
    return clip ? { ...now, [id]: { ...clip, ...to } } : now
  }, `show ${id} ${mark}`)
  const put = (id: Version, to: Partial<Place>, mark: string) => onChange((now) => (
    now && { ...now, places: { ...now.places, [id]: { ...now.places[id], ...to } } }
  ), `show place ${id} ${mark}`)
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-white font-semibold text-sm">{wtxt.film}</h2>
      <p className="text-neutral-400 text-xs">{wtxt.showHint}</p>
      {show && shown && (
        <>
          <ShowFrames
            show={shown} onSeconds={({ src }, s) => setLengths((all) => ({ ...all, [src]: s }))}
            onPlace={(id, place) => put(id, place, 'dragged')}
          />
          <p className="text-neutral-400 text-xs">{wtxt.showPlaceHint}</p>
          {SCREENS.map(({ id }) => (
            <div key={id} role="group" aria-label={wtxt.showPlaces[id]} className="flex flex-col gap-2">
              <h3 className="text-neutral-200 text-sm">{wtxt.showPlaces[id]}</h3>
              <div className="grid grid-cols-2 gap-3">
                {(['x', 'y'] as const).map((axis) => (
                  <Num key={axis} label={wtxt.showPlace[axis]} value={show.places[id][axis]} min={0} max={100} slider onChange={(v) => put(id, { [axis]: v }, axis)} />
                ))}
                <Num label={wtxt.showPlace.size} value={show.places[id].size} min={CARD_SIZES[0]} max={CARD_SIZES[1]} slider onChange={(size) => put(id, { size }, 'size')} />
              </div>
            </div>
          ))}
          <Num label={wtxt.showAt} value={Math.min(show.at, seconds)} min={0} max={Math.round(seconds * 10) / 10} step={0.1} slider onChange={(at) => onChange((now) => now && { ...now, at }, 'show at')} />
          <p className="text-neutral-400 text-xs">{wtxt.showAtHint}</p>
        </>
      )}
      {SCREENS.map(({ id }) => {
        const clip = show?.[id]
        return (
          <div key={id} className="flex flex-col gap-2">
            <h3 className="text-neutral-200 text-sm truncate" title={clip?.name}>{wtxt.showVersions[id]}{clip && `: ${clip.name}`}</h3>
            <Upload
              label={clip ? wtxt.replace : wtxt.showFile} accept={CLIP_FILES} hint={wtxt.showFileHint[id]}
              onFile={async (file, uid, onConvert) => { const made = await uploadClip(file, uid, onConvert); set(id, made.clip, Math.round(made.seconds * 10) / 10) }}
            >
              {clip && <Button onClick={() => set(id, null)}>{wtxt.soundRemove}</Button>}
            </Upload>
            {clip && (
              <div className="grid grid-cols-2 gap-3">
                {(['x', 'y'] as const).map((axis) => (
                  <Num key={axis} label={wtxt.showKeep[axis]} value={clip[axis]} min={0} max={100} slider
                    onChange={(v) => change(id, { [axis]: v }, axis)} />
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
