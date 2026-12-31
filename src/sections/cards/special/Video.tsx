import { useEffect, useRef } from 'react'

export default function Video({ src, running, still, style }: { src: string; running: boolean; still: number; style: React.CSSProperties }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (running) {
      video.play().catch(() => {}) // some browsers refuse to save power: then it stands still
    } else {
      video.pause()
      video.currentTime = still
    }
  }, [running, still, src])
  return <video ref={ref} src={`${src}#t=${still}`} muted loop playsInline preload={running ? 'auto' : 'metadata'} className="sp-fill" style={style} />
}
