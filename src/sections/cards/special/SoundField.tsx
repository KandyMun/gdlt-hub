import { useEffect, useRef, useState } from 'react'
import { playTrack, prepareTrack, useSoundVolume } from '../../../shared/sounds/sounds'
import { Button } from '../ui'
import { Num } from './controls'
import { SOUND_LOUDEST, SOUND_SECONDS, type Sound } from './design'
import { SOUND_FILES, uploadSound } from './sound'
import { wtxt } from './text'
import Upload from './Upload'

// Plays a sound as it will be heard when the card is drawn.
export function Listen({ sound }: { sound: Sound }) {
  const [state, setState] = useState<'' | 'loading' | 'playing' | 'failed'>('')
  const volume = useSoundVolume()
  const stop = useRef<() => void>(undefined)
  const wanted = useRef(0) // which press of the button is the last one
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => { gone.current = true; stop.current?.() }
  }, [])

  async function press() {
    const mine = ++wanted.current
    if (state === 'playing' || state === 'loading') {
      stop.current?.()
      return setState('')
    }
    setState('loading')
    const good = await prepareTrack(sound.src)
    if (gone.current || wanted.current !== mine) return
    if (!good) return setState('failed')
    setState('playing')
    stop.current = playTrack(sound.src, { volume: sound.volume, longest: SOUND_SECONDS, onEnd: () => { if (wanted.current === mine) setState('') } })
  }
  return (
    <>
      <Button disabled={volume === 0} onClick={press}>{state === 'playing' ? `■ ${wtxt.soundStop}` : state === 'loading' ? wtxt.soundLoading : `▶ ${wtxt.soundPlay}`}</Button>
      {volume === 0 && <p className="w-full text-amber-300 text-xs">{wtxt.soundOff}</p>}
      {state === 'failed' && <p className="w-full text-red-400 text-xs">{wtxt.soundRefused}</p>}
    </>
  )
}

// Where a maker gives a special card or an autograph a sound of its own.
export default function SoundField({ sound, hint, onChange }: { sound: Sound | null; hint: string; onChange: (sound: Sound | null) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-white font-semibold text-sm">{wtxt.sound}</h2>
      <p className="text-neutral-400 text-xs">{hint}</p>
      {sound && (
        <>
          <p className="text-neutral-200 text-sm truncate" title={sound.name}>♪ {sound.name}</p>
          <div className="flex flex-wrap gap-2">
            <Listen key={sound.src} sound={sound} />
            <Button onClick={() => onChange(null)}>{wtxt.soundRemove}</Button>
          </div>
          <Num label={wtxt.soundVolume} value={Math.round(sound.volume * 100)} min={0} max={SOUND_LOUDEST * 100} slider onChange={(v) => onChange({ ...sound, volume: v / 100 })} />
        </>
      )}
      <Upload
        label={sound ? wtxt.replace : wtxt.soundFile} accept={SOUND_FILES} hint={wtxt.soundHint(SOUND_SECONDS)}
        onFile={async (file, uid) => onChange({ ...await uploadSound(file, uid), volume: sound?.volume ?? 1 })}
      />
    </div>
  )
}
