import { useEffect, useRef, useState } from 'react'
import { finish, forget, isLoaded, openSource, type ShaderPicture, type Source } from './shader'

// What everything drawn by shaders on a card shares: loading its pictures, and drawing it
// again while the card moves. Used by ShaderLayer.tsx and EffectLayer.tsx.

const SHARE = 14 // ms for all of them in one frame of the page; the rest wait for the next one
const SLOW = 40 // ms: one that takes longer is drawn smaller, if that makes it faster
const HOPELESS = 150 // ms: one that takes this long even when it is the smallest stands still
const STUCK = 400 // ms: after two frames in a row this slow it stands still at once
const SMALLEST = 0.25 // of the full size
const AREA = 17_000 // pixels: Firefox keeps a smaller canvas off the graphics card, and copying to it takes 10 ms and more

// Everything that moves on the page takes turns. With many of them each moves less smoothly,
// but stays sharp and doesn't slow the page down.
interface Mover {
  turn: (now: number) => boolean // false: it has stopped
  cost: number // ms, as last measured
}
let movers: Mover[] = [] // the next one to draw is the first
let frame = 0
function round(now: number) {
  frame = 0
  const start = performance.now()
  let costs = 0
  for (const m of [...movers]) {
    if (!movers.includes(m)) continue // removed by one before it
    movers = movers.filter((x) => x !== m)
    if (m.turn(now)) movers.push(m)
    // Some browsers only leave the work to the graphics card, so the clock alone doesn't show it.
    costs += m.cost
    if (Math.max(costs, performance.now() - start) + (movers[0]?.cost ?? 0) > SHARE) break
  }
  if (movers.length) frame ||= requestAnimationFrame(round)
}
function join(m: Mover) {
  if (!movers.includes(m)) movers.push(m)
  frame ||= requestAnimationFrame(round)
}
const leave = (m: Mover) => { movers = movers.filter((x) => x !== m) }

// Loads the pictures. Videos play only while the card does (useDrawing).
export function useSources(pictures: (ShaderPicture | null)[], onLoad: () => void) {
  const sources = useRef<(Source | null)[]>([])
  const load = useRef(onLoad)
  useEffect(() => { load.current = onLoad })
  const wanted = JSON.stringify(pictures)
  useEffect(() => {
    const made = (JSON.parse(wanted) as typeof pictures).map((p) => p && openSource(p, () => load.current()))
    sources.current = made
    return () => {
      sources.current = []
      for (const el of made) {
        if (!el) continue
        forget(el)
        if (el instanceof HTMLVideoElement) el.pause()
        el.removeAttribute('src')
      }
    }
  }, [wanted])
  return sources
}

export interface Moment {
  time: number // seconds
  pointer: [number, number]
  hover: number
}

// Calls `draw` for every frame while `running`, and once whenever something changes otherwise.
// `draw` gives false when it can't be drawn. `what` is a text that changes with the picture,
// `code` one that changes with the shaders: how fast they are is found out again only then.
export function useDrawing({ running, still, what, code, sources, draw, redrawRef }: {
  running: boolean
  still: number // the second shown when it isn't running
  what: string
  code: string
  sources: React.RefObject<(Source | null)[]>
  draw: (pen: CanvasRenderingContext2D, now: Moment) => boolean
  redrawRef: React.RefObject<() => void> // set here: draws again when nothing moves
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const latest = useRef(draw)
  useEffect(() => { latest.current = draw })
  const time = useRef(still)
  const [drawn, setDrawn] = useState(false)
  // `before`: ms it took when it was larger. `settled`: drawing it smaller doesn't help.
  const pace = useRef({ code, quality: 1, before: 0, settled: false })

  useEffect(() => {
    const canvas = ref.current
    const card = canvas?.closest<HTMLElement>('.gc')
    const pen = canvas?.getContext('2d')
    if (!canvas || !card || !pen) return
    if (pace.current.code !== code) pace.current = { code, quality: 1, before: 0, settled: false }
    const size = pace.current
    let stuck = 0
    let last = 0
    let shown = false
    let timed: number[] = []
    let pointer: [number, number] = [0.5, 0.5]
    let hover = 0

    const videos = () => sources.current.filter((s) => s instanceof HTMLVideoElement)

    function once() {
      if (!canvas || !pen || !shown || canvas.width < 2) return
      if (sources.current.some((s) => s && !isLoaded(s))) {
        setDrawn(false)
        return true // later
      }
      const ok = latest.current(pen, { time: time.current, pointer, hover })
      setDrawn(ok)
      return ok
    }
    function resize() {
      if (!canvas) return
      const w = canvas.clientWidth * Math.min(2, devicePixelRatio)
      const scale = Math.min(1, 900 / Math.max(w, 1)) * size.quality
      const h = canvas.clientHeight * Math.min(2, devicePixelRatio)
      const enough = running ? Math.max(scale, Math.sqrt(AREA / Math.max(w * h, 1))) : scale
      const [width, height] = [Math.ceil(w * enough), Math.ceil(h * enough)]
      if (!w || !h || (width === canvas.width && height === canvas.height)) return
      canvas.width = width
      canvas.height = height
      once()
    }
    const mover: Mover = { turn, cost: 0 }
    function turn(now: number): boolean {
      if (!card || !shown) return false
      const passed = last ? Math.min(0.25, (now - last) / 1000) : 0
      last = now
      time.current += passed
      const live = 'live' in card.dataset
      const place = (axis: string) => (live ? Number(card.style.getPropertyValue(axis)) : 0.5)
      const near = 1 - Math.exp(-passed * 10) // follows a little late, so it flows instead of jumping
      pointer = [pointer[0] + (place('--x') - pointer[0]) * near, pointer[1] + (place('--y') - pointer[1]) * near]
      hover += ((live ? 1 : 0) - hover) * near
      // Times a few frames now and then. What the others drew has to be finished first.
      const timing = Math.floor(time.current * 2) % 4 === 0
      if (timing) finish()
      const start = performance.now()
      if (!once()) return false
      if (!timing) return true
      finish()
      const took = performance.now() - start
      stuck = took > STUCK ? stuck + 1 : 0 // getting ready for the first one may take long
      if (stuck > 1) return false
      timed.push(took)
      if (timed.length < 8) return true
      const typical = timed.sort((a, b) => a - b)[4]
      timed = []
      mover.cost = typical
      if (size.settled || typical <= SLOW) return true
      if (size.before && typical > size.before * 0.8) {
        size.settled = true
        size.quality *= 2
      } else if (size.quality > SMALLEST) {
        size.before = typical
        size.quality /= 2
      } else {
        return typical < HOPELESS
      }
      resize()
      return true
    }

    redrawRef.current = () => { if (!movers.includes(mover)) once() }
    if (running) {
      for (const v of videos()) v.play().catch(() => {})
    } else {
      time.current = still
      for (const v of videos()) { v.pause(); v.currentTime = still }
    }
    const sizes = new ResizeObserver(resize)
    const sight = new IntersectionObserver(([e]) => {
      shown = e.isIntersecting
      if (!shown) return
      if (running) { last = 0; join(mover) } else once()
    })
    sizes.observe(canvas)
    sight.observe(canvas)
    return () => {
      redrawRef.current = () => {}
      leave(mover)
      sizes.disconnect()
      sight.disconnect()
    }
  }, [running, still, what, code, sources, redrawRef])

  return { ref, drawn }
}
