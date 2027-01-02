import { useContext, useEffect, useRef, useState } from 'react'
import { isLight } from './design'
import { useAddress } from './files'
import { InShow, useHeld } from './onstage'

const LONGEST_WAIT = 15_000 // ms

// `instead` is shown until the video has a picture, and when it can't be loaded. `poster` is its
// picture at the `still` second, if there is one: then the video itself isn't loaded before it has
// to move. What moves is downloaded whole first, so that it never stops on the way.
export default function Video({ src, running, still, style, instead, poster }: {
  src: string
  running: boolean
  still: number
  style: React.CSSProperties
  instead?: React.ReactNode
  poster?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const held = useHeld()
  const inShow = useContext(InShow) !== null // there it is seen from its beginning
  const [loaded, setLoaded] = useState('')
  const [wanted, setWanted] = useState('')
  // One that only stands still is taken whole if it is light. Of an uploaded one the browser takes a part.
  if (wanted !== src && (running || inShow || (!poster && isLight(src)))) setWanted(src)
  const whole = useAddress(wanted === src ? src : null)
  const address = wanted === src ? whole : poster ? null : src
  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (held) {
      video.pause()
      if (!inShow) return
      // Phones load it only once it is played.
      let over = false
      video.play().then(() => {
        if (over) return
        video.pause()
        video.currentTime = 0
      }, () => {})
      return () => { over = true }
    } else if (running) {
      const play = () => { video.play().catch(() => {}) } // some browsers refuse to save power: then it stands still
      // When it runs out, it stands until the rest can come in time, instead of stopping again and again.
      let late: ReturnType<typeof setTimeout> | undefined
      const stand = () => {
        if (video.seeking || video.readyState > 2) return
        video.pause()
        clearTimeout(late)
        late = setTimeout(play, LONGEST_WAIT)
      }
      const goOn = () => { if (video.paused) { clearTimeout(late); play() } }
      video.addEventListener('waiting', stand)
      video.addEventListener('canplaythrough', goOn)
      play()
      return () => {
        clearTimeout(late)
        video.removeEventListener('waiting', stand)
        video.removeEventListener('canplaythrough', goOn)
      }
    } else {
      video.pause()
      if (Math.abs(video.currentTime - still) > 0.01) video.currentTime = still
    }
  }, [running, held, inShow, still, address])
  return (
    <>
      {(!address || loaded !== address) && (poster ? <img src={poster} alt="" draggable={false} className="sp-fill" style={style} /> : instead)}
      {address ? (
        <video
          ref={ref} src={inShow ? address : `${address}#t=${still}`} muted loop playsInline preload={running ? 'auto' : 'metadata'}
          className="sp-fill" style={style} onLoadedData={() => setLoaded(address)}
        />
      ) : wanted === src && <i hidden data-coming="" /> /* the show of the card waits for it */}
    </>
  )
}
