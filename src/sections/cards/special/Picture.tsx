import { useEffect, useRef, useState } from 'react'
import { calm, usePointerOver } from './moving'

// An uploaded picture, which may be animated (GIF and others). Browsers can't stop those, so while
// it isn't `running` a copy of it that stands still is shown in its place.
export default function Picture({ src, running, className, style, ...rest }: {
  src: string
  running: boolean
} & React.ImgHTMLAttributes<HTMLImageElement>) {
  const picture = useRef<HTMLImageElement>(null)
  const copy = useRef<HTMLCanvasElement>(null)
  const [copied, setCopied] = useState('')
  useEffect(() => {
    const from = picture.current
    const to = copy.current
    if (running || !from || !to) return
    let done = 0
    const draw = () => {
      const { naturalWidth: w, naturalHeight: h } = from
      if (!w || !h || !from.clientWidth) return
      // As sharp as it is seen: large canvases made small by the browser look rough.
      const scale = Math.min(1, Math.max(from.clientWidth / w, from.clientHeight / h) * devicePixelRatio)
      if (scale <= done) return
      done = scale
      to.width = Math.ceil(w * scale)
      to.height = Math.ceil(h * scale)
      const pen = to.getContext('2d')
      if (!pen) return
      pen.imageSmoothingQuality = 'high'
      pen.drawImage(from, 0, 0, to.width, to.height)
      setCopied(src)
    }
    if (from.complete) draw()
    const size = new ResizeObserver(draw)
    size.observe(from)
    from.addEventListener('load', draw)
    return () => {
      size.disconnect()
      from.removeEventListener('load', draw)
    }
  }, [running, src])
  const stands = !running && copied === src
  return (
    <>
      <img ref={picture} src={src} alt="" draggable={false} className={className} {...rest} style={{ ...style, ...(stands && { visibility: 'hidden' }) }} />
      <canvas ref={copy} className={className} style={{ ...style, ...(!stands && { display: 'none' }) }} />
    </>
  )
}

// For things on a card that aren't part of a design: they too move only while the pointer is on
// the card, or always when it is `playing`.
export function Moving({ playing, still, children }: { playing?: boolean; still?: boolean; children: (running: boolean) => React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const over = usePointerOver(ref)
  return <div ref={ref} style={{ display: 'contents' }}>{children(!still && !calm.matches && !!(playing || over))}</div>
}
