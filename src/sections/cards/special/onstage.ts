import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'

// The show of a special card (packs/SpecialShow.tsx) fills the whole screen. Devices can play only
// a video or two at once smoothly, so while there is a show, nothing under it moves, and its own
// card begins to move only when it comes out.

// What is inside a show: 'waiting' until its card comes out.
export const InShow = createContext<'waiting' | 'on' | null>(null)

let shows = 0
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((f) => f())
const subscribe = (f: () => void) => {
  listeners.add(f)
  return () => { listeners.delete(f) }
}

// Call it in a show: it holds everything else while it is on the page. `covers`: nothing under it
// can be seen any more. Moving pictures (GIF) can't be held, so they are hidden then (show.css).
export function useHoldsOthers(covers: boolean) {
  useEffect(() => {
    shows++
    tell()
    return () => { shows--; tell() }
  }, [])
  useEffect(() => {
    if (!covers) return
    document.documentElement.dataset.covered = ''
    return () => { delete document.documentElement.dataset.covered }
  }, [covers])
}

// Whether what moves has to wait where it is now.
export function useHeld(): boolean {
  const inside = useContext(InShow)
  const open = useSyncExternalStore(subscribe, () => shows > 0)
  return inside ? inside === 'waiting' : open
}
