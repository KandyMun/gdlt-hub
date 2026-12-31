import { CARD_H, CARD_W, type Layer } from './design'

// Lining layers up with the card and with each other: by the buttons (Align.tsx) and while
// they are dragged (Arrange.tsx). Everything is in card pixels.

export interface Box { x: number; y: number; w: number; h: number }
export const CARD_BOX: Box = { x: 0, y: 0, w: CARD_W, h: CARD_H }

export const WAYS = ['left', 'middle', 'right', 'top', 'centre', 'bottom'] as const
export type Way = (typeof WAYS)[number]

const tidy = (n: number) => Math.round(n * 10) / 10

// What a layer takes up as it is seen. A turned one takes more than its own size. A text takes
// only as much as its letters, wherever they are in its place, so those are looked up in the
// preview: `root` is an element that holds it.
export function boxOf(l: Layer, root: HTMLElement | null): Box {
  const text = l.kind === 'text' && l.turn % 360 === 0 && root?.querySelector<HTMLElement>(`[data-layer="${l.id}"] .sp-text`)
  const card = text && text.closest<HTMLElement>('.sp')
  if (text && card && text.textContent?.trim()) {
    const letters = document.createRange()
    letters.selectNodeContents(text)
    const [inner, outer] = [letters.getBoundingClientRect(), text.getBoundingClientRect()]
    if (outer.width && card.offsetHeight) {
      return {
        x: l.x + ((inner.left - outer.left) / outer.width) * l.w, y: l.y,
        w: (inner.width / outer.width) * l.w, h: (text.offsetHeight / card.offsetHeight) * CARD_H,
      }
    }
  }
  const a = (l.turn * Math.PI) / 180
  const [cos, sin] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))]
  const [w, h] = [l.w * cos + l.h * sin, l.w * sin + l.h * cos]
  return { x: l.x + (l.w - w) / 2, y: l.y + (l.h - h) / 2, w, h }
}

// What to change so that the layer, which takes up `box`, is lined up with `to`.
export function lineUp(l: Layer, box: Box, to: Box, way: Way): Partial<Layer> {
  const part = { left: 0, top: 0, middle: 0.5, centre: 0.5, right: 1, bottom: 1 }[way]
  if (way === 'top' || way === 'centre' || way === 'bottom') {
    return { y: tidy(l.y + to.y + to.h * part - (box.y + box.h * part)) }
  }
  // The letters of a text go to that side of its place too, so it stays lined up when it changes.
  if (l.kind === 'text' && l.turn % 360 === 0) {
    return { x: tidy(to.x + (to.w - l.w) * part), align: way === 'middle' ? 'center' : way }
  }
  return { x: tidy(l.x + to.x + to.w * part - (box.x + box.w * part)) }
}

const SNAP = 7 // closer than this to a line, a dragged layer jumps to it

// How far a layer that spans `length` from `start` has to jump to be in line with one of the
// `others` (each a start and a length): edge to edge or middle to middle. `line` is where they
// meet; null when nothing is near.
export function snap(start: number, length: number, others: [start: number, length: number][]): { by: number; line: number } | null {
  let best: { by: number; line: number } | null = null
  const tryLine = (mine: number, line: number) => {
    const by = line - mine
    if (Math.abs(by) < SNAP && (!best || Math.abs(by) < Math.abs(best.by) - 0.01)) best = { by, line }
  }
  for (const [s, l] of others) {
    tryLine(start + length / 2, s + l / 2)
    for (const line of [s, s + l]) {
      tryLine(start, line)
      tryLine(start + length, line)
    }
  }
  return best
}
export const moved = (from: number, by: number, snapped: { by: number } | null) =>
  (snapped ? tidy(from + by + snapped.by) : Math.round(from + by))
