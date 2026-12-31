import { useEffect, useRef, useState } from 'react'
import { playTrack, useSoundVolume } from '../../../shared/sounds/sounds'
import type { CardLevel } from '../data'
import SpecialShow from '../packs/SpecialShow'
import { Button } from '../ui'
import { CLIP_FILES, clipFor, filmHasSound, hasSound, uploadClip } from './clips'
import { Num } from './controls'
import { SHOW_SECONDS, SOUND_LOUDEST, SOUND_SECONDS, type Clip, type Design, type Show } from './design'
import { wtxt } from './text'
import Upload from './Upload'

const SCREENS = [
  { id: 'wide', tall: false, shape: '16 / 9', cls: 'flex-[3.2]' },
  { id: 'tall', tall: true, shape: '9 / 19.5', cls: 'flex-1' },
] as const

const frameCls = 'w-full rounded-lg border border-neutral-700 bg-black object-cover'

// What a computer and a phone show of it.
export function ShowFrames({ show, onSeconds }: { show: Show; onSeconds?: (clip: Clip, seconds: number) => void }) {
  return (
    <div className="flex items-end gap-3 max-w-md">
      {SCREENS.map(({ id, tall, shape, cls }) => {
        const clip = clipFor(show, tall)
        return (
          <figure key={id} className={`${cls} min-w-0`}>
            {clip && (clip.gif ? (
              <img
                key={clip.src} src={clip.src} alt=""
                className={frameCls} style={{ aspectRatio: shape, objectPosition: `${clip.x}% ${clip.y}%` }}
              />
            ) : (
              <video
                key={clip.src} src={clip.src} autoPlay loop muted playsInline
                onLoadedMetadata={(e) => onSeconds?.(clip, Math.min(SHOW_SECONDS, e.currentTarget.duration))}
                className={frameCls} style={{ aspectRatio: shape, objectPosition: `${clip.x}% ${clip.y}%` }}
              />
            ))}
            <figcaption className="text-neutral-400 text-xs mt-1 text-center">{wtxt.showScreens[id]}</figcaption>
          </figure>
        )
      })}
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

// Where a maker gives a special card a video or a GIF over the whole screen.
export default function ShowField({ show, track, onChange }: { show: Show | null; track: boolean; onChange: (to: (show: Show | null) => Show | null, mark: string) => void }) {
  const [lengths, setLengths] = useState<Record<string, number>>({}) // by the address of the file
  const seconds = Math.max(0, ...[show?.wide, show?.tall].map((clip) => (clip && (clip.gif || lengths[clip.src])) || 0)) || SHOW_SECONDS
  const set = (id: 'wide' | 'tall', clip: Clip | null, at?: number) => onChange((now) => {
    // The first video with a sound is heard at once, unless the card has a track already.
    const heard = now && filmHasSound(now) ? now.heard : hasSound(clip) && !track
    const next: Show = { wide: null, tall: null, at: at ?? 0, volume: 1, ...now, heard, [id]: clip }
    return next.wide || next.tall ? next : null
  }, '')
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-white font-semibold text-sm">{wtxt.film}</h2>
      <p className="text-neutral-400 text-xs">{wtxt.showHint}</p>
      {show && <ShowFrames show={show} onSeconds={({ src }, s) => setLengths((all) => ({ ...all, [src]: s }))} />}
      {SCREENS.map(({ id }) => {
        const clip = show?.[id]
        return (
          <div key={id} className="flex flex-col gap-2">
            <h3 className="text-neutral-200 text-sm truncate" title={clip?.name}>{wtxt.showVersions[id]}{clip && `: ${clip.name}`}</h3>
            <Upload
              label={clip ? wtxt.replace : wtxt.showFile} accept={CLIP_FILES} hint={wtxt.showFileHint[id]}
              onFile={async (file, uid) => { const made = await uploadClip(file, uid); set(id, made.clip, Math.round(made.seconds * 10) / 10) }}
            >
              {clip && <Button onClick={() => set(id, null)}>{wtxt.soundRemove}</Button>}
            </Upload>
            {clip && (
              <div className="grid grid-cols-2 gap-3">
                {(['x', 'y'] as const).map((axis) => (
                  <Num key={axis} label={wtxt.showKeep[axis]} value={clip[axis]} min={0} max={100} slider
                    onChange={(v) => onChange((now) => now && { ...now, [id]: { ...clip, [axis]: v } }, `show ${id} ${axis}`)} />
                ))}
              </div>
            )}
          </div>
        )
      })}
      {show && <Num label={wtxt.showAt} value={Math.min(show.at, seconds)} min={0} max={Math.round(seconds * 10) / 10} step={0.1} slider onChange={(at) => onChange((now) => now && { ...now, at }, 'show at')} />}
    </div>
  )
}
