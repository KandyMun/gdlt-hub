import { useContext, useEffect, useRef, useState } from 'react'
import { useHeld } from './onstage'
import { Alone, closeOn, closeSource, finish, isDone, isLoaded, markEnd, openOn, openSource, Painted, type ShaderPicture, type Source, type Target } from './shader'

// What everything drawn by shaders on a card shares: loading its pictures, and drawing it
// again while the card moves. Used by ShaderLayer.tsx and EffectLayer.tsx.

const SHARE = 14 // ms for all of them in one frame of the page; the rest wait for the next one
const SLOW = 40 // ms: one that takes longer is drawn smaller, if that makes it faster
const HOPELESS = 150 // ms: one that takes this long even when it is the smallest stands still
const STUCK = 400 // ms: after two frames in a row this slow it stands still at once
const SMALLEST = 0.25 // of the full size
const BEHIND = 4 // frames of the page: browsers tell only a few later that a drawing is done
const TIMES = 8 // frames timed before deciding anything; half of that is enough for one that is slow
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

// How large each drawing can be here and how long it takes, kept while the page is open: finding
// that out looks bad, so the same card shown again, such as in its show, doesn't start over.
// `before`: ms it took when it was larger. `settled`: drawing it smaller doesn't help.
interface Pace { quality: number; before: number; settled: boolean; cost: number }
const paces = new Map<string, Pace>()
function paceOf(canvas: HTMLCanvasElement, card: HTMLElement, code: string): Pace {
  const [w, h] = [canvas.clientWidth, canvas.clientHeight]
  const part = (a: number, b: number) => (a / Math.max(b, 1)).toFixed(1)
  const key = `${Math.round(Math.log2(Math.max(w * h, 1)))} ${part(w, card.clientWidth)} ${part(h, card.clientHeight)} ${code}`
  const kept = paces.get(key) ?? { quality: 1, before: 0, settled: false, cost: 0 }
  paces.set(key, kept)
  return kept
}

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
      for (const el of made) if (el) closeSource(el)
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
  draw: (pen: Target, now: Moment) => boolean
  redrawRef: React.RefObject<() => void> // set here: draws again when nothing moves
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const latest = useRef(draw)
  useEffect(() => { latest.current = draw })
  const time = useRef(still)
  const [drawn, setDrawn] = useState(false)
  const held = useHeld()
  const waits = useRef(held)
  const goOn = useRef(() => {})
  const inside = useContext(Painted) !== undefined // an effect takes it from its canvas
  const straight = useContext(Alone) && !inside

  useEffect(() => {
    const canvas = ref.current
    const card = canvas?.closest<HTMLElement>('.gc')
    const pen = canvas && (straight && openOn(canvas) ? canvas : canvas.getContext('2d'))
    if (!canvas || !card || !pen) return
    let size = paceOf(canvas, card, code)
    let skip = 1 // frames not timed: the first one of each size also gets things ready
    let stuck = 0
    let began = 0 // when the last frame that is watched was drawn on its own canvas
    let late = 0 // frames of the page since then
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
      if (!canvas || !card) return
      const now = paceOf(canvas, card, code)
      if (now !== size) {
        size = now
        mover.cost = size.cost
        timed = []
      }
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
    const mover: Mover = { turn, cost: size.cost }
    function turn(now: number): boolean {
      if (!card || !shown || waits.current) return false
      const passed = last ? Math.min(0.25, (now - last) / 1000) : 0
      last = now
      time.current += passed
      const live = 'live' in card.dataset
      const place = (axis: string) => (live ? Number(card.style.getPropertyValue(axis)) : 0.5)
      const near = 1 - Math.exp(-passed * 10) // follows a little late, so it flows instead of jumping
      pointer = [pointer[0] + (place('--x') - pointer[0]) * near, pointer[1] + (place('--y') - pointer[1]) * near]
      hover += ((live ? 1 : 0) - hover) * near
      // Its own canvas is drawn in every frame, unless the graphics card falls behind. Waiting for
      // it here instead would stop the whole page while a video plays too.
      if (pen instanceof HTMLCanvasElement) {
        const done = isDone(pen)
        if (!done && ++late > BEHIND) return true
        if (done && began && !judge(late > BEHIND ? performance.now() - began : 1)) return false
        if (!once()) return false
        if (!done) return true
        markEnd(pen)
        began = performance.now()
        late = 0
        return true
      }
      // Times the first frames, all of them until its size is found, and later a few now and then.
      // What the others drew has to be finished first.
      const finding = !size.cost || (size.cost > SLOW && !size.settled && size.quality > SMALLEST)
      const timing = finding || Math.floor(time.current * 2) % 4 === 0
      if (timing) finish()
      const start = performance.now()
      if (!once()) return false
      if (!timing) return true
      finish()
      return judge(performance.now() - start)
    }
    // Finds out how large it can be drawn, from how long its frames take. False: not at all.
    function judge(took: number): boolean {
      stuck = took > STUCK ? stuck + 1 : 0 // getting ready for the first one may take long
      if (stuck > 1) return false
      if (skip > 0) { skip--; return true }
      timed.push(took)
      if (timed.length < (took > SLOW ? TIMES / 2 : TIMES)) return true
      const typical = timed.sort((a, b) => a - b)[timed.length >> 1]
      timed = []
      mover.cost = size.cost = typical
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
      skip = 1
      resize()
      return true
    }

    // A video gets its address a little later than it is told to play, and that may stop it again: it
    // did whenever its file was here already, so a card was shown with the first frame of its video.
    const play = () => { for (const v of videos()) if (v.paused) v.play().catch(() => {}) }
    redrawRef.current = () => {
      if (running && !waits.current) play()
      if (!movers.includes(mover)) once()
    }
    goOn.current = () => {
      if (!running) return
      play()
      if (shown) { last = 0; join(mover) }
    }
    if (running) {
      if (!waits.current) goOn.current()
    } else {
      time.current = still
      for (const v of videos()) { v.pause(); v.currentTime = still }
    }
    const sizes = new ResizeObserver(resize)
    const sight = new IntersectionObserver(([e]) => {
      shown = e.isIntersecting
      if (!shown) return
      if (running && !waits.current) { last = 0; join(mover) } else once()
    })
    sizes.observe(canvas)
    sight.observe(canvas)
    return () => {
      redrawRef.current = () => {}
      goOn.current = () => {}
      leave(mover)
      sizes.disconnect()
      sight.disconnect()
      closeOn(canvas)
    }
  }, [running, still, what, code, sources, redrawRef, straight])

  // Something over the whole screen is played: it waits as it is.
  useEffect(() => {
    if (waits.current === held) return
    waits.current = held
    if (!held) return goOn.current()
    for (const s of sources.current) if (s instanceof HTMLVideoElement) s.pause()
  }, [held, sources])

  return { ref, drawn, key: straight ? 'straight' : 'copy' } // `key`: a canvas can be drawn on in only one way
}
