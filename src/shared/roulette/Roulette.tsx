import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import './roulette.css'

// Reels of pictures that race past a line in the middle and stop on the results: rows
// one under another, or columns side by side. It knows nothing about what it shows, so it works for
// anything that is drawn by chance:
//
//   <Roulette
//     count={3}                         // reels
//     results={prizes}                  // one per reel; null while they aren't known yet
//     filler={() => randomPrize()}      // what else passes by
//     render={(p) => <PrizeTile prize={p} />}
//     colour={(p) => p.colour}          // of the glow around a result
//     onStop={() => …}                  // every reel has come to rest
//   />
//
// Every reel runs at its own speed and then snaps to the middle of its result. Several
// reels start at random moments and stop at almost the same time. For one after another,
// show one reel and give it a new `key` for each result. The results are only shown
// here, never decided. With a `ref`, `ref.current.hurry()` winds forward to the last
// moments. The size of a tile is set with --tile-w and --tile-h on an element around it.
// Reels are as long as that element.

// Times in seconds.
const TIMING = {
  settle: 0.3, // stands still at first, while the pictures are being drawn
  start: 1.2, // several reels start within this time after that
  stop: 5, // they stop about now…
  apart: 0.5, // …at most this much earlier or later
  snap: 0.35, // the jump to the middle of the result
  wind: 0.3, // how long winding forward takes…
  last: 2, // …and how much of the movement is left after it
}

export interface RouletteHandle { hurry: () => void }

const between = ([from, to]: number[]) => from + Math.random() * (to - from)

interface Reel<T> {
  delay: number
  duration: number
  winAt: number // which tile is the result
  shift: number // where on that tile the line ends up, -0.5 to 0.5
  tiles: T[]
}

function plan<T>(count: number, side: number, run: [number, number], filler: () => T): Reel<T>[] {
  return Array.from({ length: count }, () => {
    const delay = TIMING.settle + (count > 1 ? Math.random() * TIMING.start : 0)
    const winAt = side + Math.round(between(run))
    return {
      delay,
      duration: TIMING.stop + between([-TIMING.apart, TIMING.apart]) - delay,
      winAt,
      shift: between([-0.38, 0.38]),
      tiles: Array.from({ length: winAt + side + 1 }, filler),
    }
  })
}

export default function Roulette<T>({ count, columns, side = 5, run = [34, 50], results, filler, render, colour, onStop, ref }: {
  count: number
  columns?: boolean // the reels stand side by side and run down
  side?: number // tiles on each side of the line, enough to fill the reel
  run?: [number, number] // how many tiles pass before the result; this sets the speed
  results: T[] | null
  filler: () => T
  render: (item: T) => React.ReactNode
  colour?: (item: T) => string | undefined
  onStop: () => void
  ref?: React.Ref<RouletteHandle>
}) {
  const [reels] = useState(() => plan(count, side, run, filler)) // to change these later, give a new `key`
  const root = useRef<HTMLDivElement>(null)
  const stopped = useRef(0) // how many reels have come to rest
  const wound = useRef(false) // whether it was hurried already
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  // The movements themselves (roulette.css) are the clock, so on a slow computer
  // nothing ends before it was seen.
  const rest = () => {
    stopped.current++
    if (stopped.current === count) onStop()
  }

  useImperativeHandle(ref, () => ({
    hurry() {
      const moves = (root.current?.getAnimations({ subtree: true }) ?? [])
        .filter((a) => a instanceof CSSAnimation && a.animationName.startsWith('roulette-'))
      const now = Math.max(0, ...moves.map((a) => Number(a.currentTime ?? 0))) // ms since they began
      const target = (Math.max(...reels.map((r) => r.delay + r.duration)) - TIMING.last) * 1000
      if (!moves.length || wound.current || now >= target) return
      wound.current = true
      moves.forEach((a) => { a.playbackRate = Math.max(1, (target - now) / (TIMING.wind * 1000)) })
      timer.current = setTimeout(() => moves.forEach((a) => {
        a.currentTime = target
        a.playbackRate = 1
      }), TIMING.wind * 1000)
    },
  }), [reels])

  return (
    <div
      ref={root}
      className="roulette"
      data-columns={columns ? '' : undefined}
      data-spinning={results ? '' : undefined}
      onAnimationEnd={(e) => { if (e.animationName === 'roulette-snap') rest() }}
      style={{ '--snap': `${TIMING.snap}s` } as React.CSSProperties}
    >
      {reels.map((reel, r) => {
        const result = results?.[r]
        return (
          <div
            key={r}
            className="roulette-reel"
            style={{
              '--delay': `${reel.delay}s`,
              '--duration': `${reel.duration}s`,
              '--from': side,
              '--to': reel.winAt + reel.shift,
              '--won': reel.winAt,
              '--glow': result !== undefined ? colour?.(result) : undefined,
            } as React.CSSProperties}
          >
            <div className="roulette-strip">
              {reel.tiles.map((tile, i) => {
                // The result takes its place before the start, still out of sight.
                const won = i === reel.winAt && result !== undefined
                return (
                  <div key={i} className="roulette-tile" data-won={won ? '' : undefined}>
                    {render(won ? result : tile)}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
