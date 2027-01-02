import { useContext, useRef } from 'react'
import { useDrawing, useSources } from './drawing'
import { paint, Painted, rgbaOf, rgbOf, ShadersOn, type Painting, type ShaderPicture } from './shader'

// A layer drawn by the maker's own program (shader.ts). `fallback` is shown until its
// pictures are loaded, and when it can't be drawn at all.
export default function ShaderLayer({ code: given, pictures, running, still, seed, rarity, colours, frame, place, fallback }: {
  code: string
  pictures: (ShaderPicture | null)[]
  running: boolean
  still: number // the second shown when it isn't running
  seed: number
  rarity: string // '#rrggbb'
  colours?: [string, string]
  frame?: Painting['frame']
  place: Painting['place']
  fallback: React.ReactNode
}) {
  const code = useContext(ShadersOn) ? given : ''
  const onPaint = useContext(Painted)
  const load = useRef<() => void>(() => {})
  const sources = useSources(pictures, () => load.current())
  const look = { code, seed, rarity: rgbOf(rarity), colours: colours?.map(rgbaOf) as Painting['colours'], frame, place }
  const { ref, drawn, key } = useDrawing({
    running, still, sources, code, what: JSON.stringify(look), redrawRef: load,
    draw(pen, now) {
      const ok = paint(pen, { ...look, ...now, pictures: sources.current })
      if (ok) onPaint?.()
      return ok
    },
  })
  return (
    <>
      <canvas key={key} ref={ref} className="sp-fill" style={drawn ? undefined : { visibility: 'hidden' }} />
      {!drawn && fallback}
    </>
  )
}
