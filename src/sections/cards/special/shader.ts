import { createContext } from 'react'
import { CARD_H, CARD_W, solidOf } from './design'
import { addressOf, isNeeded } from './files'

// Draws the shaders of special cards. A shader is a small program for the graphics card that
// works out the colour of every point. It only gets the pictures and numbers listed here and
// can't reach the page or any data on it.
//
// Browsers allow only a few such drawings on a page, so one hidden canvas draws them all in
// turn and each gets a copy (HoloLight.tsx does the same with a canvas of its own: a shader
// that breaks this one doesn't touch the holographic cards). Copying takes the longest, so the few
// drawings of a card shown by itself are made straight on their own canvases (`openOn`).

export type Source = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement

export interface ShaderPicture {
  addresses: string[] // tried in turn until one loads
  video: boolean
}

// Pictures for a shader have to be asked for in a special way, which their server must allow
// (storage-cors.json). The browser may still hold a copy from an ordinary request,
// which wouldn't do, so the address is made a little different.
const forShader = (address: string) => (address.includes('/card-media%2F') ? `${address}&shader` : address)

// Videos that have a frame nobody has drawn yet: bringing one to the graphics card takes long, and
// most videos have fewer of them than the screen. Not every browser tells, so some time counts too.
// Firefox tells only some 25 times in a second, however many frames there were: when it has left some
// out, they are fetched without being told. Otherwise a video of 60 in a second stops and goes.
const FRAME_KEPT = 200 // ms
const lastFrame = new WeakMap<Source, number>() // when it was brought there; 0: there is a newer one
const oftenFrame = new WeakMap<Source, number>() // ms to wait for the next one without being told
const hasNewFrame = (s: Source) => !('requestVideoFrameCallback' in s)
  || performance.now() - (lastFrame.get(s) ?? 0) > (oftenFrame.get(s) ?? FRAME_KEPT)
function watchFrames(video: HTMLVideoElement) {
  if (!('requestVideoFrameCallback' in video)) return
  let [at, count] = [0, 0]
  const next = (now: number, { presentedFrames }: VideoFrameCallbackMetadata) => {
    const passed = presentedFrames - count
    // A little more often than they change, so that none is late.
    oftenFrame.set(video, count && passed > 1 ? Math.min(FRAME_KEPT, ((now - at) / passed) * 0.6) : FRAME_KEPT)
    ;[at, count] = [now, presentedFrames]
    lastFrame.set(video, 0)
    video.requestVideoFrameCallback(next)
  }
  video.requestVideoFrameCallback(next)
}

const closed = new WeakSet<Source>()
export function closeSource(el: HTMLImageElement | HTMLVideoElement) {
  closed.add(el)
  forget(el)
  if (el instanceof HTMLVideoElement) el.pause()
  el.removeAttribute('src')
}

export function openSource({ addresses, video }: ShaderPicture, onLoad: () => void, onError?: () => void): HTMLImageElement | HTMLVideoElement {
  const el = video ? document.createElement('video') : new Image()
  el.crossOrigin = 'anonymous'
  if (el instanceof HTMLVideoElement) {
    el.muted = true
    el.loop = true
    el.playsInline = true
    el.preload = 'auto'
    el.onloadeddata = el.onseeked = () => { lastFrame.set(el, 0); onLoad() }
    watchFrames(el)
  } else {
    isNeeded(el)
    // YouTube answers with a tiny grey picture when a video has no large one.
    el.onload = () => { if (el.naturalWidth > 120 || !next()) onLoad() }
  }
  let at = 0
  function next(): boolean {
    if (at >= addresses.length) return false
    const address = addresses[at++]
    if (video) addressOf(address).then((a) => { if (!closed.has(el)) el.src = a === address ? forShader(a) : a })
    else el.src = forShader(address)
    return true
  }
  el.onerror = () => { if (!next()) onError?.() }
  next()
  return el
}

export type Rgb = [r: number, g: number, b: number] // 0 to 1
export const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb
export type Rgba = [...Rgb, a: number]
export const rgbaOf = (hex: string): Rgba => [...rgbOf(hex), solidOf(hex) / 255]

export interface Painting {
  code: string
  time: number // seconds
  pointer: [x: number, y: number] // over the card, 0 to 1 from the top left
  hover: number // 1 while the pointer is on the card, else 0
  seed: number
  rarity: Rgb
  colours?: [Rgba, Rgba] // of a frame; otherwise both are the rarity's
  place?: [w: number, h: number] // its size in card pixels; otherwise the whole card
  power?: number // of an effect
  fresh?: boolean // a canvas among the pictures was drawn on since the last time
  frame?: [thick: number, round: number] // when it draws only a frame: parts of its width
  pictures: (Source | null)[]
}

export interface Problem {
  line: number // in the maker's code, from 1; 0 when it isn't about a line
  text: string
}

// Ways to write one. Either `vec4 card(vec2 at)`, or `void mainImage(out vec4, in vec2)` as
// on Shadertoy, where the vertical direction is the other way round, or `vec4 effect(vec2 at)`
// for one that changes a layer (EffectLayer.tsx).
const isToy = (code: string) => /\bvoid\s+mainImage\s*\(/.test(code)
const isEffect = (code: string) => /\bvec4\s+effect\s*\(/.test(code)
const hasMain = (code: string) => isToy(code) || isEffect(code) || /\bvec4\s+card\s*\(/.test(code)
export const NO_MAIN = 'no main function' // what `check` says when it has neither

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1), 0, 1); }`

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 size;
uniform float time;
uniform vec2 pointer;
uniform float hover;
uniform float seed;
uniform float power;
uniform vec2 px; // one pixel of the card
uniform vec3 rarity;
uniform vec3 colour1;
uniform vec3 colour2;
uniform float alpha1; // how solid they are
uniform float alpha2;
uniform vec3 frame_; // how thick it is, its round corners, and whether only it is drawn
uniform sampler2D image1;
uniform sampler2D image2;
uniform vec2 imageSize1;
uniform vec2 imageSize2;
out vec4 result_;
vec2 cover_(vec2 at, vec2 picture) {
  vec2 scale = size / picture;
  return (at - 0.5) * scale / max(scale.x, scale.y) + 0.5;
}
float edge_(vec2 at) {
  vec2 q = abs((at - 0.5) * size) - size * 0.5 + frame_.y;
  return (frame_.y - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0)) / frame_.x;
}
bool outside_() { return frame_.z > 0.5 && edge_(gl_FragCoord.xy / size) > 1.1; }
`
const TOY = `
#define iTime time
#define iTimeDelta 0.0166
#define iFrame int(time * 60.0)
#define iResolution vec3(size, 1.0)
#define iMouse vec4(vec2(pointer.x, 1.0 - pointer.y) * size, hover, hover)
#define iChannel0 image1
#define iChannel1 image2
`
const OWN = `
float edge(vec2 at) { return edge_(at); }
float around(vec2 at) {
  vec2 h = max(size * 0.5 - frame_.x * 0.5, 1.0), p = clamp((at - 0.5) * size, -h, h), q = (at - 0.5) * size / h;
  float way = abs(q.y) >= abs(q.x)
    ? (q.y < 0.0 ? h.x + p.x : 3.0 * h.x + 2.0 * h.y - p.x)
    : (q.x > 0.0 ? 2.0 * h.x + h.y + p.y : 4.0 * h.x + 3.0 * h.y - p.y);
  return min(way / (4.0 * (h.x + h.y)), 0.9999);
}
vec4 picture(vec2 at) { return texture(image1, cover_(at, imageSize1)); }
vec4 element(vec2 at) {
  if (at != clamp(at, 0.0, 1.0)) return vec4(0);
  vec4 c = texture(image1, at);
  return vec4(c.rgb / max(c.a, 0.001), c.a);
}
vec4 picture2(vec2 at) { return texture(image2, cover_(at, imageSize2)); }
float random(vec2 at) {
  vec3 v = fract(vec3(at.xyx) * 0.1031);
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}
float noise(vec2 at) {
  vec2 cell = floor(at), part = fract(at);
  part = part * part * (3.0 - 2.0 * part);
  return mix(mix(random(cell), random(cell + vec2(1, 0)), part.x),
             mix(random(cell + vec2(0, 1)), random(cell + vec2(1, 1)), part.x), part.y);
}
`
const TOY_MAIN = `
void main() { if (outside_()) { result_ = vec4(0); return; } vec4 c = vec4(0, 0, 0, 1); mainImage(c, gl_FragCoord.xy); result_ = vec4(clamp(c.rgb, 0.0, 1.0), 1); }`
const OWN_MAIN = `
void main() {
  if (outside_()) { result_ = vec4(0); return; }
  vec4 c = clamp(card(vec2(gl_FragCoord.x / size.x, 1.0 - gl_FragCoord.y / size.y)), 0.0, 1.0);
  result_ = vec4(c.rgb * c.a, c.a);
}`

const headOf = (code: string) => HEAD + (isToy(code) ? TOY : OWN)
const UNIFORMS = ['size', 'time', 'pointer', 'hover', 'seed', 'power', 'px', 'rarity', 'colour1', 'colour2', 'alpha1', 'alpha2', 'frame_', 'image1', 'image2', 'imageSize1', 'imageSize2'] as const

interface Ready {
  program: WebGLProgram
  at: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>
}
interface Studio {
  gl: WebGL2RenderingContext
  canvas: HTMLCanvasElement
  programs: Map<string, Ready | Problem[]>
  textures: Map<Source, { texture: WebGLTexture; flipped: boolean }>
  sheets: Map<string, Sheet[]> // by size, for `paintAll`
  end?: WebGLSync | null
}
interface Sheet { texture: WebGLTexture; buffer: WebGLFramebuffer }

const PROGRAMS_MAX = 24 // kept ready at once
const SHEETS_MAX = 8
const LOSSES_MAX = 3 // after the graphics card gave up this many times, shaders stay off

let studio: Studio | null | undefined
const own = new Map<HTMLCanvasElement, Studio>()
const OWN_MAX = 8 // browsers allow 16 on a page, some phones fewer
// What is drawn on: a canvas that gets a copy, or one of `own`.
export type Target = CanvasRenderingContext2D | HTMLCanvasElement
const isOwn = (to: Target) => to instanceof HTMLCanvasElement
export const canvasOf = (to: Target) => (isOwn(to) ? to : to.canvas)
const studioOf = (to: Target) => (isOwn(to) ? own.get(to) ?? null : open())
const proven = new Set<string>() // drawn here before, on any canvas, without trouble
let losses = 0
let current = '' // the code drawn last
let paintedAt = 0
export const TOO_HEAVY = 'context lost' // what `check` says about such code
const blocked = new Set<string>() // made the graphics card give up

// False around cards whose shaders shouldn't run: the ones nobody has looked at yet.
export const ShadersOn = createContext(true)
// True in a card that is shown by itself: its drawings are made without copying.
export const Alone = createContext(false)
// Told whenever a shader layer has drawn itself: an effect on it has to draw again.
export const Painted = createContext<(() => void) | undefined>(undefined)

// The first drawing of a shader is written down until it is finished. If it freezes the whole
// browser, the note is still there on the next visit, and the shader isn't drawn again.
const TRIES = 'gdlt-shader-tries'
const TRY_KEPT = 24 * 60 * 60 * 1000
const FROZEN = 1500 // ms: one frame that takes this long is no use to anyone
const nameOf = (code: string) => {
  let h = 0
  for (let i = 0; i < code.length; i++) h = (Math.imul(h, 31) + code.charCodeAt(i)) | 0
  return `${code.length} ${h}`
}
function tries(change?: (all: Record<string, number>) => void): Record<string, number> {
  let all: Record<string, number> = {}
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(TRIES) ?? '{}')
    all = Object.fromEntries(Object.entries(kept ?? {}).filter(([, at]) => Date.now() - Number(at) < TRY_KEPT))
    if (change) {
      change(all)
      localStorage.setItem(TRIES, JSON.stringify(all))
    }
  } catch { /* no storage: only this visit remembers */ }
  return all
}

function open(): Studio | null {
  if (studio !== undefined) return studio
  return (studio = start(document.createElement('canvas'), () => { studio = undefined }))
}

// Lets the graphics card draw straight on a canvas of the page. False when it can't.
export function openOn(canvas: HTMLCanvasElement): boolean {
  clearTimeout(closing.get(canvas))
  if (own.has(canvas)) return true
  const made = own.size < OWN_MAX ? start(canvas, () => { own.delete(canvas) }) : null
  if (made) own.set(canvas, made)
  return !!made
}
// A little later, because the same one is often opened again at once.
const closing = new WeakMap<HTMLCanvasElement, ReturnType<typeof setTimeout>>()
export function closeOn(canvas: HTMLCanvasElement) {
  closing.set(canvas, setTimeout(() => {
    const s = own.get(canvas)
    own.delete(canvas)
    s?.gl.getExtension('WEBGL_lose_context')?.loseContext() // otherwise it counts until the browser cleans up
  }))
}

function start(canvas: HTMLCanvasElement, onLost: () => void): Studio | null {
  if (losses >= LOSSES_MAX) return null
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false })
  if (!gl || gl.isContextLost()) return null
  const made: Studio = { gl, canvas, programs: new Map(), textures: new Map(), sheets: new Map() }
  canvas.addEventListener('webglcontextlost', () => {
    if (studio !== made && own.get(canvas) !== made) return // closed
    // Long after the last drawing it wasn't the shader's fault: the computer slept, for example.
    if (performance.now() - paintedAt < 10_000) {
      losses++
      blocked.add(current)
    }
    onLost()
  })
  gl.bindVertexArray(gl.createVertexArray())
  return made
}

function compile({ gl }: Studio, code: string): Ready | Problem[] {
  if (!hasMain(code)) return [{ line: 0, text: NO_MAIN }]
  const program = gl.createProgram()
  const make = (type: number, source: string) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
    return shader
  }
  make(gl.VERTEX_SHADER, VERTEX)
  const head = headOf(code)
  const shader = make(gl.FRAGMENT_SHADER, head + code + (isToy(code) ? TOY_MAIN : isEffect(code) ? OWN_MAIN.replace('card(', 'effect(') : OWN_MAIN))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || gl.getProgramInfoLog(program) || ''
    gl.deleteProgram(program)
    const before = head.split('\n').length - 1
    const lines = code.split('\n').length
    const problems = [...log.matchAll(/^ERROR: \d+:(\d+): (.+)$/gm)].map(([, line, text]) => {
      const n = Number(line) - before
      return { line: n >= 1 && n <= lines ? n : 0, text: text.replaceAll('\0', '') }
    })
    return problems.length ? problems : [{ line: 0, text: log.replaceAll('\0', '').trim() || 'GLSL' }]
  }
  return {
    program,
    at: Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) as Ready['at'],
  }
}

function ready(s: Studio, code: string): Ready | Problem[] {
  let found = s.programs.get(code)
  if (found) s.programs.delete(code) // put back at the end: the first ones are the longest unused
  else found = compile(s, code)
  s.programs.set(code, found)
  if (s.programs.size > PROGRAMS_MAX) {
    const [oldest, old] = s.programs.entries().next().value!
    if ('program' in old) s.gl.deleteProgram(old.program)
    s.programs.delete(oldest)
  }
  return found
}

const isCanvas = (s: Source): s is HTMLCanvasElement => s instanceof HTMLCanvasElement
const isVideo = (s: Source): s is HTMLVideoElement => 'videoWidth' in s
export const isLoaded = (s: Source) => (isCanvas(s) ? s.width > 0 : isVideo(s) ? s.readyState >= 2 : s.complete && s.naturalWidth > 0)
const sizeOf = (s: Source) => (isCanvas(s) ? [s.width, s.height] : isVideo(s) ? [s.videoWidth, s.videoHeight] : [s.naturalWidth, s.naturalHeight])

function useTexture({ gl, textures }: Studio, unit: number, source: Source | null, flipped: boolean, fresh: boolean): [number, number] {
  gl.activeTexture(gl.TEXTURE0 + unit)
  if (!source || !isLoaded(source)) {
    gl.bindTexture(gl.TEXTURE_2D, null) // reads as black
    return [1, 1]
  }
  const [w, h] = sizeOf(source)
  const kept = textures.get(source)
  const texture = kept?.texture ?? gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  if (!kept || kept.flipped !== flipped || (isVideo(source) && hasNewFrame(source)) || (fresh && isCanvas(source))) {
    // The edges of what is drawn on a canvas blend well only like this; `element` undoes it.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, isCanvas(source))
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipped)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    textures.set(source, { texture, flipped })
    if (isVideo(source)) lastFrame.set(source, performance.now())
  }
  return [w, h]
}

// Two pictures of this size on the graphics card: one to draw on, one to read from.
function sheetsOf({ gl, sheets }: Studio, width: number, height: number): Sheet[] {
  const size = `${width} ${height}`
  const kept = sheets.get(size)
  sheets.delete(size) // put back at the end, like the programs
  const pair = kept ?? [0, 1].map(() => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const buffer = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    return { texture, buffer }
  })
  sheets.set(size, pair)
  if (sheets.size > SHEETS_MAX) {
    const [oldest, old] = sheets.entries().next().value!
    for (const { texture, buffer } of old) { gl.deleteTexture(texture); gl.deleteFramebuffer(buffer) }
    sheets.delete(oldest)
  }
  return pair
}

// The hidden canvas only grows: changing its size is slow.
function makeRoom(to: Target, { canvas }: Studio, width: number, height: number) {
  if (isOwn(to)) return
  if (canvas.width < width) canvas.width = width
  if (canvas.height < height) canvas.height = height
}
function copyTo(pen: Target, { gl, canvas }: Studio): boolean {
  if (isOwn(pen)) return !gl.isContextLost()
  const { width, height } = pen.canvas
  pen.globalCompositeOperation = 'copy'
  pen.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height)
  return !gl.isContextLost()
}

// Draws one frame over the whole canvas of `pen`. False when that isn't possible: the code has
// a mistake, or this device can't draw shaders.
export function paint(pen: Target, p: Painting): boolean {
  const s = studioOf(pen)
  if (!s || s.gl.isContextLost()) return false
  const { width, height } = canvasOf(pen)
  makeRoom(pen, s, width, height)
  s.gl.bindFramebuffer(s.gl.FRAMEBUFFER, null)
  return draw(s, p, width, height) && copyTo(pen, s)
}

// The same for several, each of which gets as its first picture what the one before it drew.
// One that can't be drawn is left out. Tells which ones were drawn. All of it stays on the
// graphics card until the end, because getting a picture out of it is what takes the longest.
export function paintAll(pen: Target, all: Painting[]): boolean[] {
  if (all.length === 1) return [paint(pen, all[0])]
  const s = studioOf(pen)
  if (!s || s.gl.isContextLost()) return all.map(() => false)
  const { gl } = s
  const { width, height } = canvasOf(pen)
  makeRoom(pen, s, width, height)
  const [to, from] = sheetsOf(s, width, height)
  const move = (target: WebGLFramebuffer | null, turned: boolean) => {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to.buffer)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target)
    gl.blitFramebuffer(0, 0, width, height, 0, turned ? height : 0, width, turned ? 0 : height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
  }
  let any = false
  const done = all.map((p) => {
    if (any) move(from.buffer, !isToy(p.code)) // the two ways to write one see it differently
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.buffer)
    const ok = draw(s, p, width, height, any ? from.texture : undefined)
    any ||= ok
    return ok
  })
  if (any) move(null, false)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  return any && copyTo(pen, s) ? done : all.map(() => false)
}

// Draws where the graphics card was told to. `before`: used as the first picture.
function draw(s: Studio, p: Painting, width: number, height: number, before?: WebGLTexture): boolean {
  if (blocked.has(p.code)) return false
  const first = !proven.has(p.code)
  const name = first ? nameOf(p.code) : ''
  if (first && name in tries()) {
    blocked.add(p.code)
    return false
  }
  current = p.code
  paintedAt = performance.now()
  if (first) tries((all) => { all[name] = Date.now() })
  const found = ready(s, p.code)
  if (!('program' in found)) {
    if (first) tries((all) => { delete all[name] })
    return false
  }
  const { gl } = s
  const { at } = found
  gl.viewport(0, 0, width, height)
  gl.useProgram(found.program)
  try {
    p.pictures.slice(0, 2).forEach((source, i) => {
      if (before && i === 0) {
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, before)
        gl.uniform2f(at.imageSize1, width, height)
        return
      }
      const [w, h] = useTexture(s, i, source, isToy(p.code), !!p.fresh)
      gl.uniform2f(i ? at.imageSize2 : at.imageSize1, w, h)
    })
  } catch {
    if (first) tries((all) => { delete all[name] })
    return false // a picture that its server doesn't let be used here
  }
  gl.uniform1i(at.image1, 0)
  gl.uniform1i(at.image2, 1)
  gl.uniform2f(at.size, width, height)
  gl.uniform1f(at.time, p.time)
  gl.uniform2f(at.pointer, ...p.pointer)
  gl.uniform1f(at.hover, p.hover)
  gl.uniform1f(at.seed, p.seed)
  gl.uniform1f(at.power, p.power ?? 0.5)
  gl.uniform2f(at.px, 1 / (p.place?.[0] ?? CARD_W), 1 / (p.place?.[1] ?? CARD_H))
  gl.uniform3f(at.rarity, ...p.rarity)
  const [[r1, g1, b1, a1], [r2, g2, b2, a2]] = p.colours ?? [[...p.rarity, 1], [...p.rarity, 1]]
  gl.uniform3f(at.colour1, r1, g1, b1)
  gl.uniform3f(at.colour2, r2, g2, b2)
  gl.uniform1f(at.alpha1, a1)
  gl.uniform1f(at.alpha2, a2)
  const half = Math.min(width, height) / 2
  if (p.frame) gl.uniform3f(at.frame_, Math.max(1, p.frame[0] * width), Math.min(half, p.frame[1] * width), 1)
  else gl.uniform3f(at.frame_, half, 0, 0)
  const start = performance.now()
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  if (first) {
    finish(s)
    if (gl.isContextLost() || performance.now() - start > FROZEN) {
      blocked.add(p.code)
      return false
    }
    proven.add(p.code)
    tries((all) => { delete all[name] })
  }
  return !gl.isContextLost()
}

// A video put into its layer as `drawPicture` of stage.ts puts a picture, but by the graphics card
// alone: drawing a video on a canvas brings each of its frames back to the processor, and the
// whole page waits for that. Goes first in `paintAll`, before the effects of the layer.
const FITS = ['fill', 'cover', 'contain'] as const
const PLACED = `
// colour1 and alpha1: x, y, w and h of the layer; colour2: its round corners and its fit
vec4 card(vec2 at) {
  vec2 box = vec2(colour1.z, alpha1), here = at / px - colour1.xy, one = 1.0 / (px * size), k = box / imageSize1;
  if (colour2.y > 1.5) k = vec2(min(k.x, k.y)); else if (colour2.y > 0.5) k = vec2(max(k.x, k.y));
  vec2 shown = imageSize1 * k, from = (box - shown) * 0.5;
  float round = min(colour2.x, min(box.x, box.y) * 0.5);
  vec2 q = abs(here - box * 0.5) - box * 0.5 + round;
  float inside = clamp(0.5 - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round) / one.x, 0.0, 1.0);
  vec2 r = (abs(here - box * 0.5) - shown * 0.5) / one;
  inside *= clamp(0.5 - max(r.x, r.y), 0.0, 1.0);
  vec4 sum = vec4(0); // of four places in each point, or a large video would flicker when it is drawn small
  for (int i = 0; i < 4; i++) {
    vec4 c = texture(image1, (here + (vec2(i & 1, i >> 1) - 0.5) * 0.5 * one - from) / shown);
    sum += vec4(c.rgb * c.a, c.a);
  }
  return vec4(sum.rgb / max(sum.a, 0.001), sum.a * 0.25 * inside);
}`
export const placedVideo = (
  video: HTMLVideoElement, l: { w: number; h: number; round: number; fit: (typeof FITS)[number] }, room: number,
): Pick<Painting, 'code' | 'pictures' | 'colours'> => (
  { code: PLACED, pictures: [video], colours: [[room, room, l.w, l.h], [l.round, FITS.indexOf(l.fit), 0, 1]] }
)

// Waits until everything drawn so far is really finished, so that it can be timed.
export function finish(s: Studio | null | undefined = studio) {
  s?.gl.readPixels(0, 0, 1, 1, s.gl.RGBA, s.gl.UNSIGNED_BYTE, new Uint8Array(4))
}

// The same without waiting, for a canvas of its own: whether what was drawn before `markEnd` is finished.
export function markEnd(canvas: HTMLCanvasElement) {
  const s = own.get(canvas)
  if (!s) return
  s.end = s.gl.fenceSync(s.gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  s.gl.flush()
}
export function isDone(canvas: HTMLCanvasElement): boolean {
  const s = own.get(canvas)
  if (!s?.end) return true
  if (s.gl.clientWaitSync(s.end, 0, 0) === s.gl.TIMEOUT_EXPIRED) return false
  s.gl.deleteSync(s.end)
  s.end = null
  return true
}

// A picture that is no longer needed.
export function forget(source: Source) {
  for (const s of [studio, ...own.values()]) {
    const kept = s?.textures.get(source)
    if (!s || !kept) continue
    s.gl.deleteTexture(kept.texture)
    s.textures.delete(source)
  }
}

// The mistakes in a shader; an empty list when it can be drawn, null when this device can't tell.
export function check(code: string): Problem[] | null {
  const s = open()
  if (!s || s.gl.isContextLost()) return null
  if (blocked.has(code) || nameOf(code) in tries()) return [{ line: 0, text: TOO_HEAVY }]
  const found = ready(s, code)
  return 'program' in found ? [] : found
}

// How long one frame of a whole card takes on this device, in milliseconds.
export function measure(p: Painting, width: number, height: number): number | null {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d')
  if (!pen || !paint(pen, p)) return null // the first one also gets everything ready
  finish(studio)
  const times = Array.from({ length: 7 }, (_, i) => {
    const start = performance.now()
    paint(pen, { ...p, time: p.time + i / 60 })
    finish(studio)
    return performance.now() - start
  })
  return times.sort((a, b) => a - b)[3] // the middle one: the others may be slowed by something else
}
