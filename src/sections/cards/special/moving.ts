import { useEffect, useState } from 'react'

// When the things on a card move.

export const calm = matchMedia('(prefers-reduced-motion: reduce)')

// Whether the pointer is on the card this element belongs to.
export function usePointerOver(ref: React.RefObject<HTMLElement | null>) {
  const [over, setOver] = useState(false)
  useEffect(() => {
    const card = ref.current?.closest('.gc')
    if (!card) return
    const on = () => setOver(true)
    const off = () => setOver(false)
    card.addEventListener('pointerenter', on)
    card.addEventListener('pointerleave', off)
    card.addEventListener('pointercancel', off)
    return () => {
      card.removeEventListener('pointerenter', on)
      card.removeEventListener('pointerleave', off)
      card.removeEventListener('pointercancel', off)
    }
  }, [ref])
  return over
}
