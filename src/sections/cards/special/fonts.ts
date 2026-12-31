import { useEffect, useSyncExternalStore } from 'react'
import { FONT_MAX, uploadCardFont } from '../data'
import type { LayerOf } from './design'
import { FONT } from './stage'

// Fonts that makers of special cards upload for their texts. A file is downloaded once, when
// a card with it is really shown; until then, and if that fails, the text has a plain font.

const PLAIN = 'system-ui, sans-serif' // also for the letters a font doesn't have
export const FONT_FILES = '.ttf,.otf,.woff,.woff2'

type State = 'loading' | 'ready' | 'failed'
const fonts = new Map<string, { family: string; state: State }>() // by the address of the file
const listeners = new Set<() => void>()
const listen = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
let count = 0

// With every weight in its range a browser doesn't thicken the letters by itself: a font of
// one weight looks as it was drawn, a variable one follows the setting.
const open = (family: string, file: ArrayBuffer) => new FontFace(family, file, { weight: '1 1000' }).load()

async function load(address: string) {
  const known = fonts.get(address)
  if (known && known.state !== 'failed') return
  const family = known?.family ?? `card-font-${++count}`
  const now = (state: State) => {
    fonts.set(address, { family, state })
    for (const listener of listeners) listener()
  }
  now('loading')
  try {
    // Not by its address in a style: an address with quotes in it could add others there.
    const answer = await fetch(address)
    if (!answer.ok) throw new Error(String(answer.status))
    document.fonts.add(await open(family, await answer.arrayBuffer()))
    now('ready')
  } catch {
    now('failed')
  }
}

// The font of a text as `font-family`, and how its file is doing if it has one.
export function useFont(l: LayerOf<'text'> | null): { font: string; state: State | null } {
  const address = l?.font === 'own' ? l.fontFile : ''
  useEffect(() => { if (address) void load(address) }, [address])
  const found = useSyncExternalStore(listen, () => fonts.get(address))
  if (!l || l.font !== 'own') return { font: l ? FONT[l.font as keyof typeof FONT] : 'inherit', state: null }
  if (!address) return { font: 'inherit', state: null }
  return { font: found?.state === 'ready' ? `"${found.family}", ${PLAIN}` : PLAIN, state: found?.state ?? 'loading' }
}

// What the file is by its first bytes: browsers often don't know the type of a font.
function typeOf(file: ArrayBuffer): string | undefined {
  if (file.byteLength < 4) return
  return ({
    0x00010000: 'font/ttf', 0x74727565: 'font/ttf', 0x4f54544f: 'font/otf', 0x774f4646: 'font/woff', 0x774f4632: 'font/woff2',
  } as Record<number, string>)[new DataView(file).getUint32(0)]
}

export async function uploadFont(file: File, uid: string): Promise<{ fontFile: string; fontName: string }> {
  if (file.size >= FONT_MAX) throw new Error('too-large-font')
  const bytes = await file.arrayBuffer()
  const type = typeOf(bytes)
  if (!type) throw new Error('type-font')
  await open('test', bytes).catch(() => { throw new Error('type-font') })
  return { fontFile: await uploadCardFont(file, type, uid), fontName: file.name.replace(/\.\w+$/, '').slice(0, 60) }
}

const LITHUANIAN = 'ĄČĘĖĮŠŲŪŽąčęėįšųūž'
let pen: CanvasRenderingContext2D | null = null

// The Lithuanian letters and those of `text` that a loaded font doesn't have. They come from
// the next font in line, so they are as wide as in that one, whichever it is.
export function missingIn(font: string, text: string): string[] {
  pen ??= document.createElement('canvas').getContext('2d')
  const family = font.split(',')[0]
  const widths = (next: string) => (letter: string) => {
    if (!pen) return 0
    pen.font = `400 100px ${family}, ${next}`
    return pen.measureText(letter).width
  }
  const [one, two] = [widths('serif'), widths('monospace')]
  return [...new Set(LITHUANIAN + text)].filter((letter) => letter.trim() && Math.abs(one(letter) - two(letter)) > 0.01)
}
