import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { hexOf, type Layer } from './design'
import { useDrawing, useSources } from './drawing'
import { READY, roomFor } from './effects'
import { useFont } from './fonts'
import { useHeld } from './onstage'
import { canvasOf, forget, paintAll, Painted, placedVideo, rgbaOf, rgbOf, ShadersOn, type Painting, type ShaderPicture } from './shader'
import { drawFrame, drawPicture, drawShape, drawStars, drawText } from './stage'

// A layer with effects on it. The layer itself (`children`) is drawn on a canvas, changed by a
// shader for each effect, and shown in place of the real one. A video goes to the shaders
// straight, without the canvas. If any of that isn't possible
// on this device, the layer is simply shown without effects.
export default function EffectLayer({ layer, text, picture, stars, running, still, seed, rarity, children }: {
  layer: Layer
  text: string // of a text layer, with its words filled in
  picture: ShaderPicture | null // of a picture layer
  stars: number
  running: boolean
  still: number
  seed: number
  rarity: string // '#rrggbb'
  children: React.ReactNode
}) {
  const own = useContext(ShadersOn)
  const plain = useRef<HTMLDivElement>(null)
  const stage = useRef<{ canvas: HTMLCanvasElement; holds: string } | null>(null)
  const painted = useRef(false) // whether the shader of the layer itself has drawn anything
  const load = useRef<() => void>(() => {})
  const loaded = useRef(0) // counts, so that a loaded picture is drawn anew
  const sources = useSources([picture], () => { loaded.current++; load.current() })
  const onPaint = useCallback(() => { painted.current = true; load.current() }, [])
  useEffect(() => () => { if (stage.current) forget(stage.current.canvas) }, [])

  // A long text goes on under its place.
  const [tall, setTall] = useState(0)
  const { w } = layer
  useEffect(() => {
    const words = plain.current?.querySelector<HTMLElement>('.sp-text')
    if (!words) return
    const size = new ResizeObserver(() => setTall(Math.ceil((words.offsetHeight / Math.max(1, words.offsetWidth)) * w)))
    size.observe(words)
    return () => size.disconnect()
  }, [w])

  const { font } = useFont(layer.kind === 'text' ? layer : null)
  const room = roomFor(layer.effects)
  const place: [number, number] = [w + 2 * room, Math.max(layer.h, layer.kind === 'text' ? tall : 0) + 2 * room]
  const what = JSON.stringify([layer, text, stars, seed, rarity, own, place, font])
  const colours = (c: string) => hexOf(c, rarity)
  const coded = layer.kind === 'shader' || (layer.kind === 'frame' && layer.code.trim() !== '')
  const moves = coded || (running && (layer.kind === 'frame' ? layer.effect !== 'none' : !!picture?.video))

  function drawLayer(pen: CanvasRenderingContext2D, scale: number, time: number, pointer: [number, number]): boolean {
    const shader = coded && painted.current ? plain.current?.querySelector('canvas') ?? null : null
    switch (layer.kind) {
      case 'text': drawText(pen, layer, text, font === 'inherit' ? getComputedStyle(document.body).fontFamily : font, colours, scale); return true
      case 'shape': drawShape(pen, layer, colours); return true
      case 'stars': drawStars(pen, layer, stars, colours); return true
      case 'frame': drawFrame(pen, layer, shader, time, pointer, colours, scale); return true
      case 'shader': if (shader) pen.drawImage(shader, 0, 0, layer.w, layer.h); return !!shader
      case 'picture': {
        const source = sources.current[0]
        if (!source || source instanceof HTMLCanvasElement) return false
        drawPicture(pen, layer, source)
        return true
      }
    }
  }

  const { ref, drawn, key } = useDrawing({
    running, still, sources, what, redrawRef: load, code: JSON.stringify(layer.effects.map((e) => [e.kind, e.code])),
    draw(pen, now) {
      const film = layer.kind === 'picture' && sources.current[0] instanceof HTMLVideoElement ? sources.current[0] : null
      const { width, height } = canvasOf(pen)
      const scale = width / place[0]
      stage.current ??= { canvas: document.createElement('canvas'), holds: '' }
      const { canvas } = stage.current
      const holds = `${width} ${height} ${loaded.current} ${what}`
      const fresh = moves || stage.current.holds !== holds
      if (fresh && !film) {
        const to = canvas.getContext('2d')
        if (!to) return false
        canvas.width = width // also clears it
        canvas.height = height
        to.setTransform(scale, 0, 0, height / place[1], room * scale, (room * height) / place[1])
        if (!drawLayer(to, scale, now.time, now.pointer)) return false
        stage.current.holds = holds
      }
      const used = layer.effects.flatMap((e) => {
        const code = e.kind === 'own' ? (own ? e.code : '') : READY[e.kind].code
        return code.trim() ? [{ ...e, code }] : []
      })
      if (!used.length) return false
      const effects = used.map((e): Painting => ({
        ...now, code: e.code, time: now.time * e.speed, seed, power: e.power, place, rarity: rgbOf(rarity),
        colours: [rgbaOf(colours(e.colour)), rgbaOf(colours(e.colour2))], pictures: [film ? null : canvas], fresh,
      }))
      const done = paintAll(pen, film && layer.kind === 'picture' ? [{ ...effects[0], ...placedVideo(film, layer, room) }, ...effects] : effects)
      if (film && !done.shift()) return false
      if (!running) forget(film ?? canvas) // many cards stand still in a list: they don't need it any more
      // The maker's own ones may have mistakes; the others are left out only all together.
      return done.some(Boolean) && done.every((ok, i) => ok || used[i].kind === 'own')
    },
  })

  // The real video isn't seen then, but would still be played.
  const covered = drawn && running
  const held = useHeld() // the video itself starts again after that
  useEffect(() => {
    const place = plain.current
    if (!covered || !place) return
    const pause = () => place.querySelector('video')?.pause()
    pause()
    place.addEventListener('play', pause, true) // it may come later than the canvas
    return () => {
      place.removeEventListener('play', pause, true)
      place.querySelector('video')?.play().catch(() => {})
    }
  }, [covered, held])

  return (
    <>
      <div ref={plain} className="sp-fill" style={drawn ? { visibility: 'hidden' } : undefined}>
        <Painted value={onPaint}>{children}</Painted>
      </div>
      <canvas
        key={key} ref={ref} data-effects=""
        style={{
          position: 'absolute', left: `calc(${-room} * var(--u))`, top: `calc(${-room} * var(--u))`,
          width: `calc(${place[0]} * var(--u))`, height: `calc(${place[1]} * var(--u))`, maxWidth: 'none',
          visibility: drawn ? undefined : 'hidden',
        }}
      />
    </>
  )
}
