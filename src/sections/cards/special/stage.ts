import { solidOf, type LayerOf } from './design'
import { rgbaOf } from './shader'

// Draws a layer on a canvas, the way SpecialFace.tsx shows it with ordinary page elements:
// effects (EffectLayer.tsx) need it as a picture. When one of them changes, so must the other.
// Everything is in card pixels, from the top left corner of the layer; `scale` is how many
// pixels of the canvas one of them takes.

type Pen = CanvasRenderingContext2D
export type Colours = (colour: string) => string // the colour of the rarity by its name

export const FONT: Record<Exclude<LayerOf<'text'>['font'], 'own'>, string> = {
  site: 'inherit',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Consolas, monospace',
  heavy: 'Impact, "Arial Narrow Bold", "Haettenschweiler", sans-serif',
  round: '"Arial Rounded MT Bold", "Nunito", "Comfortaa", ui-rounded, sans-serif',
  hand: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive',
}
export const STAR = 'M12 1.5l3.1 6.9 7.4.8-5.5 5 1.5 7.3L12 17.8l-6.5 3.7L7 14.2l-5.5-5 7.4-.8z' // 24 by 24

// CSS mixes colours so that a transparent one doesn't show its own shade, a canvas doesn't:
// between colours that aren't equally solid it gets a few steps mixed the same way.
function addStops(to: CanvasGradient, stops: [at: number, colour: string][]) {
  stops.forEach(([at, colour], n) => {
    to.addColorStop(at, colour)
    const [until, next] = stops[n + 1] ?? [at, colour]
    if (until === at || !colour.startsWith('#') || solidOf(colour) === solidOf(next)) return
    const [a, b] = [rgbaOf(colour), rgbaOf(next)]
    for (let i = 1; i < 16; i++) {
      const k = i / 16
      const solid = a[3] * (1 - k) + b[3] * k
      const [red, green, blue] = [0, 1, 2].map((c) => (solid ? ((a[c] * a[3] * (1 - k) + b[c] * b[3] * k) / solid) * 255 : 0))
      to.addColorStop(at + (until - at) * k, `rgb(${red} ${green} ${blue} / ${solid})`)
    }
  })
}

// `linear-gradient` of CSS over a box.
function gradient(pen: Pen, x: number, y: number, w: number, h: number, angle: number, stops: [at: number, colour: string][]) {
  const a = (angle * Math.PI) / 180
  const half = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2
  const [dx, dy] = [Math.sin(a) * half, -Math.cos(a) * half]
  const made = pen.createLinearGradient(x + w / 2 - dx, y + h / 2 - dy, x + w / 2 + dx, y + h / 2 + dy)
  addStops(made, stops)
  return made
}

export function drawPicture(pen: Pen, l: LayerOf<'picture'>, source: HTMLImageElement | HTMLVideoElement) {
  const [w, h] = source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] : [source.naturalWidth, source.naturalHeight]
  const [sx, sy] = [l.w / w, l.h / h]
  const [kx, ky] = l.fit === 'fill' ? [sx, sy] : Array(2).fill(l.fit === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy))
  pen.beginPath()
  pen.roundRect(0, 0, l.w, l.h, l.round)
  pen.clip()
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(source, (l.w - w * kx) / 2, (l.h - h * ky) / 2, w * kx, h * ky)
}

export function drawShape(pen: Pen, l: LayerOf<'shape'>, colours: Colours) {
  pen.fillStyle = gradient(pen, 0, 0, l.w, l.h, l.angle, [[0, colours(l.colour)], [1, colours(l.colour2)]])
  pen.beginPath()
  pen.roundRect(0, 0, l.w, l.h, l.round)
  pen.fill()
  if (l.border) {
    pen.fillStyle = colours(l.borderColour)
    pen.beginPath()
    ring(pen, l.w, l.h, l.border, l.round)
    pen.fill('evenodd')
  }
}

function ring(pen: Pen, w: number, h: number, thick: number, round: number) {
  pen.roundRect(0, 0, w, h, round)
  if (w > 2 * thick && h > 2 * thick) pen.roundRect(thick, thick, w - 2 * thick, h - 2 * thick, Math.max(0, Math.min(round, w / 2, h / 2) - thick))
}

export function drawStars(pen: Pen, l: LayerOf<'stars'>, n: number, colours: Colours) {
  const [along, across] = l.across ? [l.w, l.h] : [l.h, l.w]
  const size = Math.max(0, Math.min(across, (along - l.gap * (n - 1)) / n))
  const start = (along - size * n - l.gap * (n - 1)) / 2
  const star = new Path2D(STAR)
  pen.fillStyle = colours(l.colour)
  for (let i = 0; i < n; i++) {
    const [a, b] = [start + i * (size + l.gap), (across - size) / 2]
    pen.save()
    pen.translate(...(l.across ? [a, b] : [b, a]) as [number, number])
    pen.scale(size / 24, size / 24)
    pen.fill(star)
    pen.restore()
  }
}

// The lines of a text, broken like the browser does with `pre-wrap` and `anywhere`.
function linesOf(text: string, width: number, measure: (s: string) => number): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = []
    let line = ''
    for (const word of paragraph.match(/\s+|\S+/g) ?? []) {
      if (/\s/.test(word) || measure(line + word) <= width) {
        line += word // spaces at the end of a line hang outside
        continue
      }
      if (line.trim()) {
        lines.push(line)
        line = ''
      }
      for (const letter of word) {
        if (line && measure(line + letter) > width) {
          lines.push(line)
          line = ''
        }
        line += letter
      }
    }
    return [...lines, line]
  })
}

export function drawText(pen: Pen, l: LayerOf<'text'>, text: string, font: string, colours: Colours, scale: number) {
  pen.font = `${l.italic ? 'italic ' : ''}${l.weight} ${l.size}px ${font}`
  pen.textBaseline = 'alphabetic'
  pen.lineJoin = 'miter'
  pen.miterLimit = 4
  const native = 'letterSpacing' in pen
  if (native) pen.letterSpacing = `${l.spacing}px`
  const measure = (s: string) => pen.measureText(s).width + (native ? 0 : l.spacing * [...s].length)
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText('x')
  const height = l.size * l.line
  const rows = linesOf(text, l.w + 0.01, measure).map((line, i) => {
    const row = line.trimEnd()
    const left = (l.w - measure(row)) * { left: 0, center: 0.5, right: 1 }[l.align]
    return { row, left, base: i * height + (height - up - down) / 2 + up }
  })
  const each = (put: (s: string, x: number, y: number) => void) => {
    for (const { row, left, base } of rows) {
      if (native || !l.spacing) { put(row, left, base); continue }
      let x = left
      for (const letter of row) { put(letter, x, base); x += measure(letter) }
    }
  }
  pen.fillStyle = colours(l.colour)
  if (l.glow) { // only of the letters, without their outline
    pen.shadowBlur = l.glow * scale // shadows aren't scaled with the rest
    pen.shadowColor = colours(l.glowColour)
    each((s, x, y) => pen.fillText(s, x, y))
    pen.shadowColor = 'transparent'
  }
  if (l.outline) {
    pen.strokeStyle = colours(l.outlineColour)
    pen.lineWidth = l.outline * 2
    each((s, x, y) => pen.strokeText(s, x, y))
  }
  if (l.outline || !l.glow) each((s, x, y) => pen.fillText(s, x, y))
}

const spare = document.createElement('canvas')

// `shader` is what its own shader drew, if it has one and that works.
export function drawFrame(pen: Pen, l: LayerOf<'frame'>, shader: HTMLCanvasElement | null, time: number, pointer: [number, number], colours: Colours, scale: number) {
  // Put together apart, so that the glow follows the shape of all of it.
  const { width, height } = pen.canvas
  if (spare.width !== width) spare.width = width
  if (spare.height !== height) spare.height = height
  const to = spare.getContext('2d')
  if (!to) return
  to.save()
  to.resetTransform()
  to.clearRect(0, 0, width, height)
  to.setTransform(pen.getTransform())
  to.beginPath()
  ring(to, l.w, l.h, l.thick, l.round)
  to.clip('evenodd')
  if (!shader || l.under) band(to, l, time, pointer, colours)
  if (shader) to.drawImage(shader, 0, 0, l.w, l.h)
  to.restore()
  pen.save()
  pen.resetTransform()
  if (l.glow) {
    pen.shadowBlur = l.glow * 2 * scale // `drop-shadow` spreads twice as far as other shadows
    pen.shadowColor = colours(l.glowColour)
  }
  pen.drawImage(spare, 0, 0)
  pen.restore()
}

function band(pen: Pen, l: LayerOf<'frame'>, time: number, [x, y]: [number, number], colours: Colours) {
  const [one, two] = [colours(l.colour), colours(l.colour2)]
  const fill = (style: string | CanvasGradient) => { pen.fillStyle = style; pen.fillRect(0, 0, l.w, l.h) }
  const round = (stops: [number, string][]) => {
    const made = pen.createConicGradient((time / l.speed) * 2 * Math.PI - Math.PI / 2, l.w / 2, l.h / 2)
    addStops(made, stops)
    fill(made)
  }
  switch (l.effect) {
    case 'flow': return round([[0, one], [0.25, two], [0.5, one], [0.75, two], [1, one]])
    case 'rainbow': return round(Array.from({ length: 13 }, (_, i) => [i / 12, `hsl(${i * 30} 100% 65%)`]))
    case 'light': {
      const none = `${two.slice(0, 7)}00`
      fill(one)
      return round([[0, none], [0.12, none], [0.24, two], [0.25, none], [0.62, none], [0.74, two], [0.75, none], [1, none]])
    }
    case 'tilt':
      return fill(gradient(pen, -2 * l.w * x, -2 * l.h * y, 3 * l.w, 3 * l.h, l.angle, [[0.35, one], [0.5, two], [0.65, one]]))
    default:
      pen.globalAlpha = l.effect === 'pulse' ? 0.6 + 0.4 * Math.cos((time / l.speed) * 2 * Math.PI) : 1
      return fill(gradient(pen, 0, 0, l.w, l.h, l.angle, [[0, one], [1, two]]))
  }
}
