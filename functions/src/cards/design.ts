// What a special card looks like. Unlike the other cards it has no fixed layout: it is a
// pile of layers that its maker puts together in the workshop (src/sections/cards/special/).
//
// The website and the Cloud Functions read this same file, so it must not import anything.
//
// To let makers change something new: add a line to BOX or to a kind in KINDS, draw it in
// SpecialFace.tsx and give it a control in LayerFields.tsx. Saved designs without it get
// its first value.

// Everything is measured in card pixels; the card is this big whatever its size on screen.
export const CARD_W = 660
export const CARD_H = 924

export const LAYERS_MAX = 30
export const CODE_MAX = 20_000 // characters of one shader
export const DESIGN_MAX = 100_000 // characters of a whole design as JSON

// One thing that can be set: its value on a new layer, and how a saved one is read.
// `read` gives undefined for what makes no sense, and the first value is used then.
interface Field<T> { first: T; read: (v: unknown) => T | undefined }

const num = (first: number, min: number, max: number): Field<number> => ({
  first, read: (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined),
})
const yes = (first: boolean): Field<boolean> => ({ first, read: (v) => (typeof v === 'boolean' ? v : undefined) })
const text = (first: string, max: number): Field<string> => ({
  first, read: (v) => (typeof v === 'string' ? v.slice(0, max) : undefined),
})
const one = <const T extends string>(options: readonly T[]): Field<T> => ({
  first: options[0], read: (v) => options.find((o) => o === v),
})
// '#rrggbb' or RARITY, the colour of the card's rarity. Two more hex digits after either say
// how solid it is: 'rarity80' is half transparent.
export const RARITY = 'rarity'
export const isRarity = (colour: string) => colour.startsWith(RARITY)
export const hexOf = (colour: string, rarity: string) => (isRarity(colour) ? rarity + colour.slice(RARITY.length) : colour)
export const solidOf = (colour: string) => parseInt(colour.slice(isRarity(colour) ? RARITY.length : 7) || 'ff', 16) // 0 to 255
const colour = (first: string): Field<string> => ({
  first, read: (v) => (typeof v === 'string' && /^(#[0-9a-f]{6}|rarity)([0-9a-f]{2})?$/i.test(v) ? v : undefined),
})

export const BLENDS = ['normal', 'screen', 'plus-lighter', 'multiply', 'overlay', 'soft-light', 'hard-light', 'color-dodge', 'color-burn', 'difference', 'hue', 'color'] as const
export const FITS = ['cover', 'contain', 'fill'] as const
// The last one, `own`, is a file the maker uploaded (special/fonts.ts).
export const FONTS = ['site', 'serif', 'mono', 'heavy', 'round', 'hand', 'own'] as const
// What moves on a frame of the maker's own (special.css): the colours go round, a light goes
// round, a rainbow goes round, it fades in and out, or it shines when the card is tilted.
export const FRAME_EFFECTS = ['none', 'flow', 'light', 'rainbow', 'pulse', 'tilt'] as const
export const ALIGNS = ['left', 'center', 'right'] as const

// Ready effects that can be put on any layer (their shaders are in special/effects.ts), and
// `own`, a shader of the maker.
export const EFFECTS = ['glitch', 'gradient', 'rainbow', 'shine', 'glow', 'wave', 'fire', 'hologram', 'dissolve', 'pixels', 'split', 'shake', 'own'] as const
export type EffectKind = (typeof EFFECTS)[number]
export interface Effect {
  kind: EffectKind
  power: number // 0 to POWER_MAX
  speed: number // how many times faster than usual
  colour: string
  colour2: string
  code: string // of `own`
}
export const POWER_MAX = 100 // up to 1 is the usual strength; the slider ends sooner (special/effects.ts)
export const EFFECTS_MAX = 3 // on one layer: each is drawn over the result of the one before
const EFFECT = {
  kind: one(EFFECTS), power: num(0.5, 0, POWER_MAX), speed: num(1, 0.1, 5), colour: colour('#ffffff'), colour2: colour('#ffffff'), code: text('', CODE_MAX),
}
export const newEffect = (from: Partial<Effect>) => read(EFFECT, { ...from }) as unknown as Effect
const effects: Field<Effect[]> = {
  first: [], read: (v) => (Array.isArray(v) ? v.slice(0, EFFECTS_MAX).filter(isObject).map((e) => newEffect(e)) : undefined),
}

// What every layer has: its place, turn and how it mixes with what is under it.
const BOX = {
  name: text('', 60),
  x: num(0, -2 * CARD_W, 2 * CARD_W),
  y: num(0, -2 * CARD_H, 2 * CARD_H),
  w: num(CARD_W, 4, 3 * CARD_W),
  h: num(CARD_H, 4, 3 * CARD_H),
  turn: num(0, -360, 360), // degrees
  opacity: num(1, 0, 1),
  blend: one(BLENDS),
  depth: num(0, -100, 100), // how far it slides when the card is tilted: deep or near
  hidden: yes(false), // not drawn, but a shader can still use its picture
  effects,
}

export const LEVEL_PICTURE = 'level' // the picture the level has on the LTCL

// A program that draws it (shader.ts), and the pictures it can use.
const SHADER = {
  code: text('', CODE_MAX),
  picture: text('', 20), // id of the picture layer
  picture2: text('', 20),
}

const KINDS = {
  picture: {
    ...BOX,
    src: text(LEVEL_PICTURE, 1000), // LEVEL_PICTURE or the address of an uploaded file
    video: yes(false),
    fit: one(FITS),
    round: num(0, 0, 500),
  },
  text: {
    ...BOX,
    text: text('{name}', 500), // for the words in braces see words.ts
    font: one(FONTS),
    fontFile: text('', 1000), // address of the file; kept when another font is picked, to go back to it
    fontName: text('', 60),
    size: num(40, 6, 400),
    weight: num(700, 100, 900),
    italic: yes(false),
    align: one(ALIGNS),
    line: num(1.2, 0.5, 3), // line height
    spacing: num(0, -20, 100),
    colour: colour('#ffffff'),
    outline: num(0, 0, 40),
    outlineColour: colour('#000000'),
    glow: num(0, 0, 100),
    glowColour: colour('#000000'),
  },
  shape: {
    ...BOX,
    colour: colour('#17161c'),
    colour2: colour('#17161c'), // the other end of the gradient
    angle: num(180, 0, 360),
    round: num(0, 0, 500),
    border: num(0, 0, 100),
    borderColour: colour(RARITY),
  },
  stars: { // as many as the rarity has
    ...BOX,
    colour: colour(RARITY),
    across: yes(true),
    gap: num(5, 0, 100),
  },
  frame: { // a band along the edges of its place
    ...BOX,
    thick: num(18, 1, 300),
    round: num(30, 0, 500), // 30 as the card itself
    colour: colour(RARITY),
    colour2: colour('#ffffff'),
    angle: num(135, 0, 360),
    effect: one(FRAME_EFFECTS),
    speed: num(6, 0.5, 60), // seconds for one round
    glow: num(0, 0, 100),
    glowColour: colour(RARITY),
    ...SHADER, // draws the band in place of the colours and the effect, when there is a code
    under: yes(false), // the colours and the effect stay under the shader
  },
  shader: {
    ...BOX,
    ...SHADER,
  },
}

type Kinds = typeof KINDS
export type LayerKind = keyof Kinds
export type Layer = { [K in LayerKind]:
  { id: string; kind: K } & { [F in keyof Kinds[K]]: Kinds[K][F] extends Field<infer T> ? T : never }
}[LayerKind]
export type LayerOf<K extends LayerKind> = Extract<Layer, { kind: K }>

export type Coded = LayerOf<'shader'> | LayerOf<'frame'>
export const isCoded = (l: Layer): l is Coded => l.kind === 'shader' || (l.kind === 'frame' && l.code.trim() !== '')

// Every shader its maker wrote on a layer, each with a name of its own; and the layer with
// other ones in their place.
export const codesOf = (l: Layer): [name: string, code: string][] => [
  ...(isCoded(l) ? [[l.id, l.code] as [string, string]] : []),
  ...l.effects.flatMap((e, i) => (e.kind === 'own' ? [[`${l.id} ${i}`, e.code] as [string, string]] : [])),
]
export const withCodes = <L extends Layer>(l: L, code: (name: string) => string): L => ({
  ...l,
  ...(isCoded(l) ? { code: code(l.id) } : {}),
  effects: l.effects.map((e, i) => (e.kind === 'own' ? { ...e, code: code(`${l.id} ${i}`) } : e)),
})

// What is heard when a card is drawn from a pack, instead of the usual sound of its kind.
export interface Sound {
  src: string // address of an uploaded file
  name: string
  volume: number // 1: as loud as the file is
}
export const SOUND_LOUDEST = 2
export const SOUND_SECONDS = 30 // a longer one is cut there
const SOUND = { name: text('', 60), volume: num(1, 0, SOUND_LOUDEST) }

// Null when there is none, undefined when it isn't one.
export function readSound(raw: unknown, allowed: (address: string) => boolean = () => true): Sound | null | undefined {
  if (raw === undefined || raw === null) return null
  if (!isObject(raw) || typeof raw.src !== 'string' || raw.src.length > 1000 || !allowed(raw.src)) return undefined
  return { src: raw.src, ...read(SOUND, raw) } as Sound
}

// A video or a GIF over the whole screen when the card is drawn, in place of the usual show. Screens
// lie or stand, so there can be a version for each; with one of them the other screens show it
// cut to their shape. Only the one that fits is downloaded.
export interface Clip {
  src: string // address of an uploaded file
  name: string
  gif: number // how many seconds a GIF takes; 0 for a video, which says it itself
  sound: boolean // whether the video has any
  x: number // which part stays in sight when it is cut, percent from the left…
  y: number // …and from the top
}
// Where the card comes out: 0 is at the left or upper edge of the screen, 100 at the other one,
// so it is always seen whole.
export interface Place {
  x: number
  y: number
  size: number // percent of the usual
}
export interface Show {
  wide: Clip | null
  tall: Clip | null
  places: { wide: Place; tall: Place } // on a lying and on a standing screen, whichever clip it shows
  at: number // the second at which the card comes out
  heard: boolean // the video's own sound in place of the card's, where the video has any
  volume: number // of it, 1 is as loud as the file
}
export const SHOW_SECONDS = 15 // a longer one is cut there
export const CARD_SIZES = [50, 120] as const // a bigger one wouldn't fit together with its title
const CLIP = {
  name: text('', 60), gif: num(0, 0, SHOW_SECONDS), sound: yes(true), x: num(50, 0, 100), y: num(50, 0, 100),
}
const PLACE = { x: num(50, 0, 100), y: num(50, 0, 100), size: num(100, ...CARD_SIZES) }
const SHOW = { at: num(0, 0, SHOW_SECONDS), heard: yes(false), volume: num(1, 0, SOUND_LOUDEST) }

export function readPlaces(raw?: unknown): Show['places'] {
  const place = (id: 'wide' | 'tall') => read(PLACE, isObject(raw) && isObject(raw[id]) ? raw[id] : {}) as unknown as Place
  return { wide: place('wide'), tall: place('tall') }
}
function readClip(raw: unknown, allowed: (address: string) => boolean): Clip | null | undefined {
  if (raw === undefined || raw === null) return null
  if (!isObject(raw) || typeof raw.src !== 'string' || raw.src.length > 1000 || !allowed(raw.src)) return undefined
  return { src: raw.src, ...read(CLIP, raw) } as Clip
}
// Null when there is none, undefined when it isn't one.
export function readShow(raw: unknown, allowed: (address: string) => boolean = () => true): Show | null | undefined {
  if (raw === undefined || raw === null) return null
  if (!isObject(raw)) return undefined
  const [wide, tall] = [readClip(raw.wide, allowed), readClip(raw.tall, allowed)]
  if (wide === undefined || tall === undefined) return undefined
  return wide || tall ? { wide, tall, places: readPlaces(raw.places), ...read(SHOW, raw) } as Show : null
}

// What is around the card when it is drawn from a pack, in its show and after it (packs/PullAura.tsx).
// The first is the usual glow; the first colours are the usual ones too.
export const AURAS = ['glow', 'pulse', 'swirl', 'rainbow', 'rays', 'rings', 'sparks', 'embers', 'stars', 'none'] as const
export interface Aura {
  kind: (typeof AURAS)[number]
  colour: string
  colour2: string
  size: number // how far it reaches, 1 is the usual
  speed: number // how many times faster than usual
}
export const AURA_SIZES = [0.3, 2] as const
export const AURA_SPEEDS = [0.2, 4] as const
const AURA = { kind: one(AURAS), colour: colour(RARITY), colour2: colour('#ff5fa2'), size: num(1, ...AURA_SIZES), speed: num(1, ...AURA_SPEEDS) }
export const readAura = (raw?: unknown) => read(AURA, isObject(raw) ? raw : {}) as unknown as Aura

// The words that come up under the card in its show (packs/ShowTitle.tsx). The first values are
// the usual ones.
export const TITLE_EFFECTS = ['shine', 'glow', 'rainbow', 'wave', 'letters', 'flicker', 'shake', 'none'] as const
export interface Title {
  text: string // none are shown when it is empty
  effect: (typeof TITLE_EFFECTS)[number]
  colour: string // from the left…
  colour2: string
  colour3: string // …to the right
  shine: string // the light between them, of `shine`
  speed: number // how many times faster than usual
}
export const TITLE_LONGEST = 40
export const TITLE_SPEEDS = [0.2, 4] as const
const TITLE = {
  text: text('Speciali korta', TITLE_LONGEST), effect: one(TITLE_EFFECTS), colour: colour('#ff9ad5'), colour2: colour(RARITY), colour3: colour('#c4a5ff'),
  shine: colour('#ffffff'), speed: num(1, ...TITLE_SPEEDS),
}
export const readTitle = (raw?: unknown) => read(TITLE, isObject(raw) ? raw : {}) as unknown as Title

export interface Design {
  background: string
  frame: boolean // the frame in the colour of the rarity
  still: number // the second of its videos and shaders that a card standing still shows
  layers: Layer[] // from the bottom to the top
  sound: Sound | null
  show: Show | null
  aura: Aura
  title: Title
  posters?: Record<string, string> // pictures to show until its videos are here, by their addresses; never saved
}

const DESIGN = { background: colour('#17161c'), frame: yes(true), still: num(1, 0, 60) }

export const LAYER_KINDS = Object.keys(KINDS) as LayerKind[]

function read(fields: Record<string, Field<unknown>>, from: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.read(from[k]) ?? f.first]))
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function newLayer<K extends LayerKind>(kind: K, id: string, set: Partial<LayerOf<K>> = {}): LayerOf<K> {
  return { id, kind, ...read(KINDS[kind], set) } as unknown as LayerOf<K>
}

// A design that is safe to draw, made from whatever was sent or saved. Null when it isn't
// a design at all, or shows a file that `allowed` turns down.
export function readDesign(raw: unknown, allowed: (address: string) => boolean = () => true): Design | null {
  if (!isObject(raw) || !Array.isArray(raw.layers) || raw.layers.length > LAYERS_MAX) return null
  const seen = new Set<string>()
  const layers: Layer[] = []
  for (const item of raw.layers as unknown[]) {
    if (!isObject(item)) return null
    const { id, kind } = item
    if (typeof id !== 'string' || !/^\w{1,20}$/.test(id) || seen.has(id) || !LAYER_KINDS.includes(kind as LayerKind)) return null
    seen.add(id)
    const layer = newLayer(kind as LayerKind, id, item)
    if (layer.kind === 'picture' && layer.src !== LEVEL_PICTURE && !allowed(layer.src)) return null
    if (layer.kind === 'text' && layer.fontFile && !allowed(layer.fontFile)) return null
    layers.push(layer)
  }
  const sound = readSound(raw.sound, allowed)
  const show = readShow(raw.show, allowed)
  if (sound === undefined || show === undefined) return null
  return { ...read(DESIGN, raw), layers, sound, show, aura: readAura(raw.aura), title: readTitle(raw.title) } as Design
}

// The layers with a video that can be seen: by themselves, or only through a shader.
export function videosOn(layers: Layer[]): LayerOf<'picture'>[] {
  const used = new Set(layers.flatMap((l) => (!l.hidden && (l.kind === 'shader' || l.kind === 'frame') && l.code.trim() ? [l.picture, l.picture2] : [])))
  return layers.filter((l): l is LayerOf<'picture'> => l.kind === 'picture' && l.video && (!l.hidden || used.has(l.id)))
}

// Lighter versions of a video of a design, made by the server (lighten.ts) and kept beside
// the design. What is missing couldn't be made, or wasn't any smaller.
export interface Light {
  src: string // the uploaded one
  seen?: boolean // it was looked at whether it is see-through: those made before that are looked at again
  still?: number // the second that the poster was made for
  normal?: string
  small?: string // for slow connections
  poster?: string // of a video on the card: what it shows when it stands still
}

// What their names have in them after that of the uploaded one. Change it when they are to be made in
// another way, or the old ones are used again.
export const LIGHT = '-light1-'
export const isLight = (address: string) => address.includes(LIGHT)

// The design with them in place of the uploaded ones.
export function lightened(design: Design, lights: Light[], slow: boolean): Design {
  const posters: Record<string, string> = {}
  const pick = (src: string) => {
    const light = lights.find((l) => l.src === src)
    const now = (slow && light?.small) || light?.normal || light?.small || src
    if (light?.poster && (light.still ?? design.still) === design.still) posters[now] = light.poster
    return now
  }
  const clip = (c: Clip | null) => {
    const src = c && pick(c.src)
    return c && src !== c.src ? { ...c, src: src!, gif: 0 } : c // a GIF has become a video
  }
  const { show } = design
  return {
    ...design,
    layers: design.layers.map((l) => (l.kind === 'picture' && l.video ? { ...l, src: pick(l.src) } : l)),
    show: show && { ...show, wide: clip(show.wide), tall: clip(show.tall) },
    posters,
  }
}

// The other thing made in the workshop: pictures for a level's ordinary cards, whose layout
// stays as it is. Null is a picture that isn't changed.
export interface Pictures {
  image: string | null // of the cards with the picture at the top
  imageFull: string | null // of the cards covered by it whole (type `fullart`)
}

export const PICTURES = ['image', 'imageFull'] as const

export function readPictures(raw: unknown, allowed: (address: string) => boolean = () => true): Pictures | null {
  if (!isObject(raw)) return null
  const [image, imageFull] = [raw.image ?? null, raw.imageFull ?? null]
  const good = (v: unknown): v is string | null => v === null || (typeof v === 'string' && v.length <= 1000 && allowed(v))
  return good(image) && good(imageFull) ? { image, imageFull } : null
}

// The third thing: the autograph of a level's creator or verifier on its cards.
//
// A mark is a picture stuck on top of a card, anywhere and turned any way. Stickers can be
// the same thing. Whatever is over the edge of the card isn't seen.
export interface Mark {
  src: string // address of an uploaded file
  video: boolean
  still: number // the second of a video that a card standing still shows
  x: number // its upper left corner before it is turned around its middle, as of a layer
  y: number
  w: number
  h: number
  turn: number
}
export const MARK_MIN = 20 // of its longer side
export const MARK_MAX = CARD_H

// Null when it isn't one. It keeps its shape, and its middle stays on the card.
export function readMark(raw: unknown, allowed: (address: string) => boolean = () => true): Mark | null {
  if (!isObject(raw) || typeof raw.src !== 'string' || raw.src.length > 1000 || !allowed(raw.src)) return null
  const [x, y, w, h, turn] = [raw.x, raw.y, raw.w, raw.h, raw.turn].map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN))
  if (!(w > 0 && h > 0) || [x, y, turn].some(Number.isNaN)) return null
  const longer = Math.max(w, h)
  const times = Math.min(MARK_MAX, Math.max(MARK_MIN, longer)) / longer
  const within = (middle: number, size: number) => Math.min(size, Math.max(0, middle))
  const tidy = (n: number) => Math.round(n * 100) / 100
  const [W, H] = [w * times, h * times]
  return {
    src: raw.src, video: raw.video === true, still: num(0, 0, 3600).read(raw.still) ?? 0, w: tidy(W), h: tidy(H), turn: tidy(turn % 360),
    x: tidy(within(x + w / 2, CARD_W) - W / 2), y: tidy(within(y + h / 2, CARD_H) - H / 2),
  }
}

export const SIGNED_TYPES = ['special', 'fullart'] as const // the cards that can be signed, whatever other types they have
// The types a drawn card keeps when it gets an autograph; it loses all the others.
export const signedTypes = (types: string[]) => types.filter((t) => (SIGNED_TYPES as readonly string[]).includes(t))
export const RUN_MAX = 10 // signed cards of one autograph; some were approved with more, and keep it

// What its maker works on.
export interface AutographDraft {
  type: (typeof SIGNED_TYPES)[number]
  run: number // how many cards get it
  mark: Mark | null // null until the picture is uploaded
  sound: Sound | null
}
// Approved, in `cards/{levelId}.autographs`.
export interface Autograph extends AutographDraft {
  mark: Mark
  by: string // username of the one who signed
  others?: string[] // usernames of those who helped; missing in the first ones
  given: number // how many are given out already
  open: boolean // staff haven't stopped it
  got?: Record<string, Got> // who drew each one, by its number; the first ones were given out before this was kept
}
export interface Got { uid: string; username: string; at: number }

export function readAutograph(raw: unknown, allowed?: (address: string) => boolean): AutographDraft | null {
  if (!isObject(raw)) return null
  const mark = raw.mark == null ? null : readMark(raw.mark, allowed)
  if (raw.mark != null && !mark) return null
  const sound = readSound(raw.sound, allowed)
  if (sound === undefined) return null
  return { type: one(SIGNED_TYPES).read(raw.type) ?? 'special', run: Math.round(num(10, 1, RUN_MAX).read(raw.run) ?? 10), mark, sound }
}

export const signs = (a: AutographDraft, card: { types: string[] }) => card.types.includes(a.type)

// Who may sign the cards of a level. The LTCL knows people only by name; the names of members
// are their usernames and those that staff gave them (names.ts).
export function maySign(level: { creators?: unknown; verifier?: unknown }, mine: string[]): boolean {
  const me = mine.map((name) => name.trim().toLowerCase()).filter(Boolean)
  const names = [...(Array.isArray(level.creators) ? level.creators : []), level.verifier]
  return names.some((name) => typeof name === 'string' && me.includes(name.trim().toLowerCase()))
}

// The names staff gave to members, by the member's id.
export type SignNames = Record<string, { username: string; names: string[] }>
export const NAMES_MAX = 5 // for one member
export const readSignNames = (raw: unknown): SignNames => (isObject(raw) ? raw as SignNames : {})

// Designs are saved as JSON text: the database would otherwise index every value in them.
export function parseDesign(json: unknown): Design | null {
  try {
    return readDesign(JSON.parse(String(json)))
  } catch {
    return null
  }
}
