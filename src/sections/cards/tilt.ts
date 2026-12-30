import { useRef } from 'react'
import './tilt.css'

// Turning towards the pointer, shared by cards and packs. Put `ref` and `handlers`
// on the outer element, which must be a size container, and the class `tilt` on the
// element inside it that turns. The outer one gets --x and --y (the pointer position
// over it, 0 to 1) and `data-live` while the pointer is on it.
export function useTilt() {
  const ref = useRef<HTMLDivElement>(null)

  // Written straight to the element: going through React would redraw the card
  // on every mouse move.
  function follow(e: React.PointerEvent) {
    const box = ref.current?.getBoundingClientRect()
    if (!ref.current || !box) return
    const part = (v: number) => String(Math.min(1, Math.max(0, v)))
    ref.current.style.setProperty('--x', part((e.clientX - box.left) / box.width))
    ref.current.style.setProperty('--y', part((e.clientY - box.top) / box.height))
    ref.current.dataset.live = ''
  }
  function rest() {
    if (!ref.current) return
    ref.current.style.removeProperty('--x')
    ref.current.style.removeProperty('--y')
    delete ref.current.dataset.live
  }
  return { ref, handlers: { onPointerMove: follow, onPointerLeave: rest, onPointerCancel: rest } }
}
