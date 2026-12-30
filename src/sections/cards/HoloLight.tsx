import { useEffect, useRef } from 'react'

// The light on holographic cards: soft holographic colours in wide folds, slowly
// sliding over the card. While the pointer is on the card they slide away from it, to
// the opposite side of the middle, and every move of it changes the colours.
//
// Over the foil lies glass broken into facets. Every facet leans its own way, so it
// shows the foil under it a little shifted, and lights up when a bright fold passes.
//
// It is drawn by the graphics card. Browsers allow only a few such drawings on a
// page, so one hidden canvas draws all the cards in turn and each gets a copy.

// What to change to adjust the look.
const LOOK = {
  strength: 0.26, // how much of the foil shows, 0 to 1
  near: 0.34, // how much of it shows right at the pointer
  radius: 0.55, // how far around the pointer it shows better, in card widths
  facets: 6.5, // facets across the card
  faint: 0.5, // how much the facets show everywhere, 0 to 1
  clear: 1.5, // how much they show right at the pointer
  edges: 0.3, // brightness of the lines between facets
  folds: 1.6, // number of folds: more makes them smaller
  colours: 170, // how far the colours run from one fold to the next, in degrees
  shine: 0.4, // brightness of the pale highlights on the folds, 0 to 1
  lessWarm: 0.9, // how much red to yellow is held back (it looks brown on a dark card), 0 to 1
  sensitivity: 300, // how far the colours run when the pointer crosses the card, in degrees
  bend: 28, // how much the pointer also bends the colours into waves, in degrees
  push: 0.22, // how fast the colours slide away from a pointer at the edge of the card
  wander: 0.22, // how far the light wanders without a pointer, 0 to 1
  speed: 1, // speed of the movement without a pointer
}
const FRAMES_PER_SECOND = 30
const FADE_SECONDS = 0.3 // how long the brighter spot takes to appear and disappear
const MAX_WIDTH = 520 // drawn no larger than this and stretched, to keep it light

const number = (n: number) => n.toFixed(4)

const VERTEX = `
attribute vec2 corner;
varying vec2 at;
void main() { at = vec2(corner.x + 1.0, 1.0 - corner.y) * 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`

const FRAGMENT = `
precision highp float;
varying vec2 at;            // place on the card, 0 to 1 from the top left
uniform float shape;        // height of the card compared to its width
uniform float time;
uniform float seed;
uniform vec2 light;         // -1 to 1, 0 in the middle
uniform vec2 slide;         // how far the colours have slid
uniform float hover;        // 1 while the pointer is on the card, else 0

vec2 random(vec2 cell) {
  vec3 v = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.xx + v.yz) * v.zy);
}

// An even rainbow: every hue equally bright (the OKLCH colour space).
vec3 rainbow(float degrees, float brightness, float richness) {
  float h = radians(degrees);
  vec2 ab = richness * vec2(cos(h), sin(h));
  vec3 lms = vec3(brightness) + vec3(
    0.3963 * ab.x + 0.2158 * ab.y, -0.1056 * ab.x - 0.0639 * ab.y, -0.0895 * ab.x - 1.2915 * ab.y);
  lms = lms * lms * lms;
  vec3 rgb = vec3(
    dot(lms, vec3(4.0767, -3.3077, 0.2310)), dot(lms, vec3(-1.2684, 2.6098, -0.3413)),
    dot(lms, vec3(-0.0042, -0.7034, 1.7076)));
  return pow(clamp(rgb, 0.0, 1.0), vec3(1.0 / 2.2));
}

// How far along the folds a place is. Bending the place by waves, again and again,
// is what makes them flow into each other like cloth.
float along(vec2 p) {
  for (int i = 1; i <= 2; i++) {
    float n = float(i);
    p += vec2(sin(p.y * 1.4 * n + time * 0.10 + seed), cos(p.x * 1.2 * n - time * 0.08 + seed * 1.7)) * 0.62 / n;
  }
  return p.x * 0.45 + p.y * 0.75;
}

void main() {
  vec2 place = at * vec2(1.0, shape);

  // The facet here belongs to the nearest of many scattered points; its edge is
  // halfway to the point next to it.
  vec2 grid = place * ${number(LOOK.facets)} + seed;
  vec2 home = floor(grid);
  vec2 nearest = vec2(0.0), facet = vec2(0.0);
  float closest = 100.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 cell = home + vec2(x, y);
    vec2 way = cell + 0.12 + 0.76 * random(cell) - grid;
    if (dot(way, way) < closest) { closest = dot(way, way); nearest = way; facet = cell; }
  }
  float edge = 100.0;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
    vec2 cell = home + vec2(x, y);
    vec2 way = cell + 0.12 + 0.76 * random(cell) - grid;
    vec2 apart = way - nearest;
    if (dot(apart, apart) > 0.0001) edge = min(edge, dot(nearest + way, normalize(apart)) * 0.5);
  }

  // How much the facets show here, and which way this one leans.
  float distance = length((at - 0.5 - light * 0.5) * vec2(1.0, shape));
  float spot = hover * (1.0 - smoothstep(0.0, ${number(LOOK.radius)}, distance));
  float glass = mix(${number(LOOK.faint)}, ${number(LOOK.clear)}, spot);
  vec2 dice = random(facet + 57.0);
  float turn = dice.x * 6.2832;
  vec2 lean = vec2(cos(turn), sin(turn)) * sqrt(dice.y) * glass;

  vec2 p = place * ${number(LOOK.folds)} + slide + light * 0.2 + lean * 0.12;

  // Height and slope of the folds here.
  float here = along(p);
  vec2 slope = (vec2(along(p + vec2(0.01, 0.0)), along(p + vec2(0.0, 0.01))) - here) * 100.0;
  slope = slope * cos(here * 3.5) + lean * 0.45;

  // Two waves that move with time and with the pointer, each its own way.
  float waves = sin(p.x * 2.2 + time * 0.3 + light.x * 3.6) + sin(p.y * 2.6 - time * 0.24 + light.y * 3.0);
  float hue = 170.0 + waves * ${number(LOOK.bend)} + here * ${number(LOOK.colours)} + dot(slope, vec2(18.0, -12.0))
    + dot(light, vec2(0.6, 0.4)) * ${number(LOOK.sensitivity)};
  // Hurry past red to yellow (around 70 degrees), so they take less room and the other
  // colours share what is left evenly. What is left of them is fainter.
  float x = radians(hue - 70.0);
  hue += degrees(${number(LOOK.lessWarm)} * (0.94 * sin(x) + 0.19 * sin(2.0 * x) + 0.02 * sin(3.0 * x)));
  float warm = pow(0.5 + 0.5 * cos(radians(hue - 65.0)), 2.0) * ${number(LOOK.lessWarm)};

  // Folds turned to the light are pale and shiny, the others deeper in colour.
  vec3 surface = normalize(vec3(-slope * 0.6, 1.0));
  vec3 toLight = normalize(vec3(light * 0.7 + vec2(-0.35, -0.55), 1.0));
  float facing = dot(surface, toLight);
  // A weaker second light from the other side keeps the rest from looking dull.
  float back = dot(surface, normalize(vec3(0.5, 0.75, 1.0)));
  float shine = max(smoothstep(0.84, 1.0, facing), 0.7 * smoothstep(0.88, 1.0, back)) * ${number(LOOK.shine)};
  vec3 colour = rainbow(hue, 0.7 + 0.13 * facing + 0.08 * warm, 0.16 - 0.02 * facing - 0.03 * warm);
  colour = mix(colour, vec3(1.0, 0.98, 0.9), shine);

  // The lines between facets take the colour of the foil, and shine with it.
  float line = (1.0 - smoothstep(0.0, ${number(0.009 * LOOK.facets)}, edge)) * glass * (0.4 + 1.2 * shine) * ${number(LOOK.edges)};
  colour = mix(colour, vec3(1.0), min(line, 1.0));

  float cover = mix(${number(LOOK.strength)}, ${number(LOOK.near)}, spot) * (0.8 + 0.7 * shine) * (1.0 - 0.4 * warm) + line * 0.4;
  cover = min(cover, 0.85);
  gl_FragColor = vec4(colour * cover, cover);
}`

interface Card {
  card: HTMLElement // the .gc element, which holds the pointer position
  pen: CanvasRenderingContext2D
  seed: number
  still: boolean
  shown: boolean
  drawn: boolean
  light: [number, number]
  slide: [number, number]
  hover: number // 1 while the pointer is on the card, else 0, and between while it fades
}

type Painter = (card: Card, time: number) => void

function createPainter(): Painter | null {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { antialias: false, depth: false })
  const program = gl?.createProgram()
  if (!gl || !program) return null
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Holographic light:', gl.getProgramInfoLog(program))
    return null
  }
  gl.useProgram(program)
  // The browser may take the drawing away, for example after sleep: start a new one.
  canvas.addEventListener('webglcontextlost', () => { painter = undefined })
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'corner'))
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'corner'), 2, gl.FLOAT, false, 0, 0)
  const [shape, time, seed, light, slide, hover] = ['shape', 'time', 'seed', 'light', 'slide', 'hover']
    .map((n) => gl.getUniformLocation(program, n))

  return ({ pen, seed: cardSeed, light: [x, y], slide: cardSlide, hover: cardHover }, now) => {
    const { width, height } = pen.canvas
    // The hidden canvas only grows: changing its size is slow.
    if (canvas.width < width) canvas.width = width
    if (canvas.height < height) canvas.height = height
    gl.viewport(0, 0, width, height)
    gl.uniform1f(shape, height / width)
    gl.uniform1f(time, now)
    gl.uniform1f(seed, cardSeed)
    gl.uniform2f(light, x, y)
    gl.uniform2f(slide, ...cardSlide)
    gl.uniform1f(hover, cardHover)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    pen.globalCompositeOperation = 'copy'
    pen.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height)
  }
}

let painter: Painter | null | undefined
const cards = new Set<Card>()
let frame = 0
let last = 0

function tick(now: number) {
  frame = 0
  if (now - last >= 1000 / FRAMES_PER_SECOND - 2) {
    const passed = Math.min(0.1, (now - last) / 1000)
    last = now
    if (painter === undefined) painter = createPainter()
    const time = (now / 1000) * LOOK.speed
    for (const c of cards) {
      const live = 'live' in c.card.dataset
      if (!c.shown || (c.still && c.drawn && !live && !c.hover)) continue
      const pointer = (axis: string) => (Number(c.card.style.getPropertyValue(axis)) - 0.5) * 2
      const goal = live ? [pointer('--x'), pointer('--y')]
        : c.still ? [0, 0] : [LOOK.wander * Math.sin(time * 0.5 + c.seed), LOOK.wander * Math.cos(time * 0.37 + c.seed)]
      // The light follows a little late, so the colours flow instead of jumping.
      const catchUp = c.drawn ? 1 - Math.exp(-passed * 8) : 1
      c.light = [c.light[0] + (goal[0] - c.light[0]) * catchUp, c.light[1] + (goal[1] - c.light[1]) * catchUp]
      c.hover = Math.max(0, Math.min(1, c.hover + (live ? passed : -passed) / FADE_SECONDS))
      // Without a pointer the colours slide slowly up and to the left. With one they
      // slide away from it, faster the further it is from the middle.
      if (!c.still) {
        const speed = (idle: number, light: number) => idle * (1 - c.hover) + light * LOOK.push * c.hover
        c.slide = [
          c.slide[0] + speed(0.03 * LOOK.speed, c.light[0]) * passed,
          c.slide[1] + speed(0.045 * LOOK.speed, c.light[1]) * passed,
        ]
      }
      painter?.(c, time)
      c.drawn = true
    }
  }
  if ([...cards].some((c) => c.shown)) frame = requestAnimationFrame(tick)
}
const wake = () => { frame ||= requestAnimationFrame(tick) }

// `seed` decides how the folds and facets lie; the same card always has the same ones.
export default function HoloLight({ seed }: { seed: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const card = canvas?.closest<HTMLElement>('.gc')
    const pen = canvas?.getContext('2d')
    if (!canvas || !card || !pen) return
    if (painter === undefined) painter = createPainter()
    if (!painter) {
      canvas.dataset.plain = '' // card.css shows a plain rainbow instead
      return
    }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const entry: Card = {
      card, pen, seed: seed % 997, still: calm || 'missing' in card.dataset || 'still' in card.dataset, shown: false, drawn: false,
      light: [0, 0], slide: [0, 0], hover: 0,
    }
    cards.add(entry)

    const size = new ResizeObserver(() => {
      const width = Math.round(Math.min(MAX_WIDTH, card.clientWidth * Math.min(2, devicePixelRatio)))
      if (!width || width === canvas.width) return
      canvas.width = width
      canvas.height = Math.round((width * card.clientHeight) / card.clientWidth)
      entry.drawn = false
      wake()
    })
    const sight = new IntersectionObserver(([e]) => {
      entry.shown = e.isIntersecting
      if (entry.shown) wake()
    })
    size.observe(card)
    sight.observe(card)
    return () => {
      cards.delete(entry)
      size.disconnect()
      sight.disconnect()
    }
  }, [seed])

  return <canvas ref={ref} className="fx fx-holo" />
}
