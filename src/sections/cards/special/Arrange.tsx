import { useRef, useState } from 'react'
import { CARD_BOX, moved, snap, type Box } from './lines'
import { CARD_H, CARD_W, MARK_MIN, type Layer } from './design'
import { wtxt } from './text'

const SMALLEST = 4

type Place = Partial<Pick<Layer, 'x' | 'y' | 'w' | 'h' | 'turn'>>

// The point as the layer sees it, before it was turned around its middle.
function inside(l: Layer, x: number, y: number): boolean {
  const [cx, cy] = [l.x + l.w / 2, l.y + l.h / 2]
  const a = (-l.turn * Math.PI) / 180
  const px = (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a)
  const py = (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)
  const [dx, dy] = [l.w / 2 - Math.abs(px), l.h / 2 - Math.abs(py)] // how far in from its sides
  if (dx < 0 || dy < 0) return false
  return l.kind !== 'frame' || Math.min(dx, dy) <= l.thick + 6 // what is inside a frame isn't the frame
}

// How far from the middle of the layer, along its own upright line, the handle that turns it
// stands: a little above it, or lower where it would leave the card. Below 0 it is under the middle.
const ABOVE = 50
const MARGIN = 16
function handleOf(l: Layer): number {
  const [cx, cy] = [l.x + l.w / 2, l.y + l.h / 2]
  const a = (l.turn * Math.PI) / 180
  const want = l.h / 2 + ABOVE
  const room = (dx: number, dy: number) => Math.min(
    dx ? ((dx > 0 ? CARD_W - MARGIN : MARGIN) - cx) / dx : Infinity,
    dy ? ((dy > 0 ? CARD_H - MARGIN : MARGIN) - cy) / dy : Infinity,
  )
  const up = Math.min(want, room(Math.sin(a), -Math.cos(a)))
  if (up === want) return want
  const down = Math.min(want, room(-Math.sin(a), Math.cos(a)))
  // Over the layer it would be in the way of dragging it, so the other side is better if there is room.
  if (down === want) return -want
  return Math.max(up, down) < 2 * MARGIN ? want : up >= down ? up : -down
}

// Lies over the preview while layers are being arranged: they are dragged here, and the
// card under it stays flat. The picked layer has a frame, a corner that changes its size and a
// handle that turns it around its middle.
// A dragged layer jumps into line with the card and the other layers, and a line shows where.
//
// `whole` is for pictures put on top of a finished card (Marks.tsx): they keep their shape
// and grow around their middle.
export default function Arrange({ whole = false, layers, picked, boxOf, onPick, onPlace }: {
  whole?: boolean
  layers: Layer[]
  picked: Layer | undefined
  boxOf: (layer: Layer) => Box
  onPick: (id: string | null) => void
  onPlace: (id: string, place: Place, mark: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ layer: Layer; x: number; y: number; by: 'place' | 'size' | 'turn'; moved: boolean; count: number; box: Box; others: Box[] } | null>(null)
  const [lines, setLines] = useState<{ x?: number; y?: number }>({})
  const drags = useRef(0)

  function pointAt(e: React.PointerEvent): [number, number] {
    const box = ref.current!.getBoundingClientRect()
    return [((e.clientX - box.left) / box.width) * CARD_W, ((e.clientY - box.top) / box.height) * CARD_H]
  }
  const under = (x: number, y: number) => layers.filter((l) => !l.hidden && inside(l, x, y)).reverse() // the top one first

  function down(e: React.PointerEvent, by: 'place' | 'size' | 'turn' = 'place') {
    if (e.button !== 0) return
    e.stopPropagation()
    ref.current!.focus({ preventScroll: true })
    ref.current!.setPointerCapture(e.pointerId)
    const [x, y] = pointAt(e)
    const layer = picked && (by !== 'place' || inside(picked, x, y)) ? picked : under(x, y)[0]
    if (!layer) return onPick(null)
    const others = [CARD_BOX, ...layers.filter((l) => !l.hidden && l.id !== layer.id).map(boxOf)]
    drag.current = { layer, x, y, by, moved: false, count: ++drags.current, box: boxOf(layer), others }
    if (layer.id !== picked?.id) {
      onPick(layer.id)
      drag.current.moved = true // a new choice: letting go must not choose the next one
    }
  }
  function move(e: React.PointerEvent) {
    const d = drag.current
    if (!d) return
    const [x, y] = pointAt(e)
    const [dx, dy] = [x - d.x, y - d.y]
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    d.moved = true
    const l = d.layer
    const [cx, cy] = [l.x + l.w / 2, l.y + l.h / 2]
    if (d.by === 'turn') {
      const degrees = ((Math.atan2(y - cy, x - cx) - Math.atan2(d.y - cy, d.x - cx)) * 180) / Math.PI
      const turn = l.turn + degrees
      const straight = Math.round(turn / 90) * 90
      const to = e.shiftKey ? Math.round(turn / 15) * 15 : !e.altKey && Math.abs(turn - straight) < 3 ? straight : Math.round(turn)
      onPlace(l.id, { turn: to - 360 * Math.round(to / 360) }, `turn ${d.count}`)
    } else if (d.by === 'size' && whole) {
      const longer = Math.max(l.w, l.h)
      const times = Math.min(CARD_H, Math.max(MARK_MIN, (longer * Math.hypot(x - cx, y - cy)) / Math.hypot(d.x - cx, d.y - cy))) / longer
      const [w, h] = [l.w * times, l.h * times]
      onPlace(l.id, { x: cx - w / 2, y: cy - h / 2, w, h }, `size ${d.count}`)
    } else if (d.by === 'size') {
      // Along the layer's own sides, also when it is turned.
      const a = (-l.turn * Math.PI) / 180
      const w = Math.max(SMALLEST, Math.round(l.w + dx * Math.cos(a) - dy * Math.sin(a)))
      let h = Math.max(SMALLEST, Math.round(l.h + dx * Math.sin(a) + dy * Math.cos(a)))
      if (e.shiftKey) h = Math.max(SMALLEST, Math.round((w * l.h) / l.w))
      // A layer turns around its middle, which moves with its size: the opposite corner is to stay.
      const [gx, gy] = [(w - l.w) / 2, (h - l.h) / 2]
      const tidy = (n: number) => Math.round(n * 10) / 10
      const at = l.turn % 360 === 0 ? {} : {
        x: tidy(l.x - gx + gx * Math.cos(a) + gy * Math.sin(a)), y: tidy(l.y - gy - gx * Math.sin(a) + gy * Math.cos(a)),
      }
      onPlace(l.id, { w, h, ...at }, `size ${d.count}`)
    } else {
      const { box, others } = d
      const x = e.altKey ? null : snap(box.x + dx, box.w, others.map((o) => [o.x, o.w]))
      const y = e.altKey ? null : snap(box.y + dy, box.h, others.map((o) => [o.y, o.h]))
      setLines({ x: x?.line, y: y?.line })
      onPlace(l.id, { x: moved(l.x, dx, x), y: moved(l.y, dy, y) }, `move ${d.count}`)
    }
  }
  function up(e: React.PointerEvent) {
    const d = drag.current
    drag.current = null
    setLines({})
    if (!d || d.moved || d.by !== 'place') return
    // A click on the picked layer picks the one under it.
    const here = under(...pointAt(e))
    if (here.length) onPick(here[(here.findIndex((l) => l.id === d.layer.id) + 1) % here.length].id)
  }
  function key(e: React.KeyboardEvent) {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!way || !picked) return
    e.preventDefault()
    const step = e.shiftKey ? 10 : 1
    onPlace(picked.id, { x: picked.x + way[0] * step, y: picked.y + way[1] * step }, `keys ${picked.id}`)
  }

  const percent = (n: number, of: number) => `${(n / of) * 100}%`
  // The handle that turns the picked layer, and the edge it hangs on, from the top of the layer.
  const above = picked ? handleOf(picked) : 0
  const [handle, edge] = picked ? [picked.h / 2 - above, above > 0 ? 0 : picked.h] : [0, 0]
  return (
    <div
      ref={ref} tabIndex={0} role="application" aria-label="Kortos išdėstymas"
      className="absolute inset-0 touch-none select-none cursor-move outline-none"
      // Or the browser selects text and next time drags that instead.
      onMouseDown={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setLines({}) }} onKeyDown={key}
    >
      {lines.x !== undefined && <div className="absolute inset-y-0 w-px -ml-px bg-pink-500 pointer-events-none" style={{ left: percent(lines.x, CARD_W) }} />}
      {lines.y !== undefined && <div className="absolute inset-x-0 h-px -mt-px bg-pink-500 pointer-events-none" style={{ top: percent(lines.y, CARD_H) }} />}
      {picked && (
        <div
          className="absolute outline-2 outline-violet-400 pointer-events-none"
          style={{
            left: percent(picked.x, CARD_W), top: percent(picked.y, CARD_H), width: percent(picked.w, CARD_W), height: percent(picked.h, CARD_H),
            transform: picked.turn ? `rotate(${picked.turn}deg)` : undefined,
          }}
        >
          <div
            className="absolute left-1/2 w-0.5 -ml-px bg-violet-400"
            style={{ top: percent(Math.min(handle, edge), picked.h), height: percent(Math.abs(handle - edge), picked.h) }}
          />
          <div
            onPointerDown={(e) => down(e, 'turn')} title={wtxt.turn} data-turn=""
            style={{ top: percent(handle, picked.h) }}
            className="absolute left-1/2 -mt-2.5 -ml-2.5 size-5 rounded-full bg-white border-2 border-violet-400 cursor-grab active:cursor-grabbing pointer-events-auto"
          />
          <div
            onPointerDown={(e) => down(e, 'size')}
            className="absolute -right-2 -bottom-2 size-4 rounded-full bg-violet-400 border-2 border-white cursor-nwse-resize pointer-events-auto"
          />
        </div>
      )}
    </div>
  )
}
