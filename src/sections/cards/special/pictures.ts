import { uploadCardMedia, type CardLevel } from '../data'
import { CARD_H, CARD_W, type Pictures } from './design'
import { playable } from './playable'

// Pictures for the ordinary cards of a level. The sizes are twice those of the design, so that
// they stay sharp up close. If the layout of the cards changes (.gc-art in card.css), so do they.
export type Version = keyof Pictures
export const VERSIONS: Record<Version, { width: number; height: number; type?: string }> = {
  image: { width: 1320, height: 740 },
  imageFull: { width: 1320, height: 1848, type: 'fullart' },
}
export const PICTURE_FILES = 'image/jpeg,image/png,image/webp'

export interface Uploaded {
  address: string
  small: boolean // it will look blurred up close
  cut: 'sides' | 'ends' | null // what doesn't fit: left and right, or top and bottom
}

async function shrunk(file: File, picture: ImageBitmap, scale: number): Promise<File> {
  if (scale >= 1) return file
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(picture.width * scale))
  canvas.height = Math.max(1, Math.round(picture.height * scale))
  const pen = canvas.getContext('2d')
  if (!pen) return file
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.9))
  return blob && blob.size < file.size ? new File([blob], `picture.${blob.type.slice(6)}`, { type: blob.type }) : file
}

// The picture in the middle of a pack (packs/pack.css), twice as big as it is ever shown.
const PACK_PIXELS = 640
export async function uploadPackPicture(file: File, uid: string): Promise<string> {
  const picture = PICTURE_FILES.split(',').includes(file.type) && await createImageBitmap(file).catch(() => null)
  if (!picture) throw new Error('type-still')
  const sent = await shrunk(file, picture, PACK_PIXELS / Math.max(picture.width, picture.height))
  picture.close()
  return uploadCardMedia(sent, uid)
}

// Uploads a picture, made smaller first when it is bigger than a card can show: a collection
// draws many of them at once.
export async function uploadPicture(file: File, uid: string, version: Version): Promise<Uploaded> {
  const { width, height } = VERSIONS[version]
  if (!PICTURE_FILES.split(',').includes(file.type)) throw new Error('type-still')
  const picture = await createImageBitmap(file).catch(() => { throw new Error('type-still') })
  const scale = Math.max(width / picture.width, height / picture.height) // to cover the place it is for
  const shape = picture.width / picture.height / (width / height)
  const sent = await shrunk(file, picture, scale)
  picture.close()
  return {
    address: await uploadCardMedia(sent, uid),
    small: scale > 2,
    cut: shape > 1.03 ? 'sides' : shape < 0.97 ? 'ends' : null,
  }
}

// A picture, GIF or video that is put on a card as it is. Cards are shown many at once and on phones,
// so it can't be larger than a card, and its file has to be smaller than the storage would take.
const ON_CARD_MAX = 4 * 1024 * 1024
const VIDEO_MAX = 6 * 1024 * 1024 // of a layer: players get a compressed one (functions/src/cards/lighten.ts)
export async function uploadOnCard(file: File, uid: string, onConvert?: () => void): Promise<string> {
  if (file.type.startsWith('video/') && file.size > VIDEO_MAX) throw new Error('too-large-video')
  return (await onCard(file, uid, onConvert, VIDEO_MAX)).send()
}

// The file as every browser can play it, once it is known that it may be put on a card.
async function onCard(uploaded: File, uid: string, onConvert?: () => void, videoMax = ON_CARD_MAX) {
  if (uploaded.size > (uploaded.type.startsWith('video/') ? videoMax : ON_CARD_MAX)) throw new Error('too-large-on-card')
  const made = await playable(uploaded, uid, onConvert)
  const { file } = made
  const [w, h] = await (file.type.startsWith('video/') ? sizeOfVideo(file) : sizeOfPicture(file)).catch(() => [0, 0])
  if (!w || !h) throw new Error('type-video')
  if (w > CARD_W || h > CARD_H) throw new Error('big-on-card')
  return made
}

async function sizeOfPicture(file: File): Promise<[number, number]> {
  const picture = await createImageBitmap(file)
  const size: [number, number] = [picture.width, picture.height]
  picture.close()
  return size
}

async function sizeOfVideo(file: File): Promise<[number, number]> {
  const video = document.createElement('video')
  const address = URL.createObjectURL(file)
  try {
    await new Promise<void>((done, fail) => {
      const late = setTimeout(fail, 10_000)
      video.onloadedmetadata = () => { clearTimeout(late); done() }
      video.onerror = () => { clearTimeout(late); fail(new Error('type-video')) }
      video.muted = true
      video.preload = 'metadata'
      video.src = address
    })
    return [video.videoWidth, video.videoHeight]
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(address)
  }
}

const MARK_PIXELS = 1400 // of its longer side, enough to be sharp when it is as tall as the card

export const MARK_FILES = 'image/png,image/webp,image/gif,image/avif,image/jpeg,video/webm,video/mp4'

export interface NewMark {
  src: string
  video: boolean
  still: number
  w: number // only the shape matters
  h: number
  opaque: boolean // has no see-through background
}

// Whether a picture moves. Browsers don't tell, but its file does near the beginning.
async function isAnimated(file: File): Promise<boolean> {
  if (file.type === 'image/gif') return true
  const start = new TextDecoder('latin1').decode(await file.slice(0, 64 * 1024).arrayBuffer())
  switch (file.type) {
    case 'image/png': return start.split('IDAT')[0].includes('acTL')
    case 'image/webp': return start.slice(12, 16) === 'VP8X' && start.slice(0, 4096).includes('ANIM')
    case 'image/avif': return start.slice(4, 64).includes('avis')
    default: return false
  }
}

// How much of a picture is there to see, and how much is see-through: parts of the whole.
const LOOK = 160
function lookAt(pen: CanvasRenderingContext2D, source: CanvasImageSource): { seen: number; clear: number } {
  pen.clearRect(0, 0, LOOK, LOOK)
  pen.drawImage(source, 0, 0, LOOK, LOOK)
  const { data } = pen.getImageData(0, 0, LOOK, LOOK)
  let [seen, clear] = [0, 0]
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] >= 8) seen++
    if (data[i] < 250) clear++
  }
  return { seen: seen / LOOK ** 2, clear: clear / LOOK ** 2 }
}
const lookPen = () => Object.assign(document.createElement('canvas'), { width: LOOK, height: LOOK }).getContext('2d', { willReadFrequently: true })!

// Shows a few moments of a video. A signature being written is empty at first, so a card
// standing still shows the moment with the most to see, the later one of equals.
async function lookAtVideo(file: File): Promise<Omit<NewMark, 'src' | 'video'>> {
  const video = document.createElement('video')
  const address = URL.createObjectURL(file)
  const when = (event: string) => new Promise<void>((done, fail) => {
    const late = setTimeout(() => fail(new Error('type-mark')), 10_000)
    video.addEventListener(event, () => { clearTimeout(late); done() }, { once: true })
    video.addEventListener('error', () => { clearTimeout(late); fail(new Error('type-mark')) }, { once: true })
  })
  try {
    video.muted = true
    video.preload = 'auto'
    const ready = when('loadeddata')
    video.src = address
    await ready
    const [w, h] = [video.videoWidth, video.videoHeight]
    if (!w || !h) throw new Error('type-mark')
    const long = Number.isFinite(video.duration) ? video.duration : 0 // some recordings don't say
    const pen = lookPen()
    let best = { still: 0, seen: 0 }
    let clear = 0
    for (let i = 0; i <= 10; i++) {
      const at = Math.round(long * (i / 10) * 0.98 * 100) / 100
      if (at > 0) {
        const there = when('seeked')
        video.currentTime = at
        await there
      }
      const look = lookAt(pen, video)
      if (look.seen >= best.seen * 0.995) best = { still: at, seen: Math.max(best.seen, look.seen) }
      clear = Math.max(clear, look.clear)
      if (!long) break
    }
    if (long && !best.seen) throw new Error('empty-picture')
    return { w, h, still: best.still, opaque: clear < 0.02 }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(address)
  }
}

// Uploads a picture, animation or video that is put on top of a card. What is empty around one
// that doesn't move is cut off, so that it is dragged by what is seen.
export async function uploadMark(file: File, uid: string, onConvert?: () => void): Promise<NewMark> {
  if (!MARK_FILES.split(',').includes(file.type)) throw new Error('type-mark')
  if (file.type.startsWith('video/')) {
    const made = await onCard(file, uid, onConvert)
    return { ...await lookAtVideo(made.file), video: true, src: await made.send() }
  }
  const picture = await createImageBitmap(file).catch(() => { throw new Error('type-mark') })
  if (await isAnimated(file)) {
    // Sent as it is: drawing it here would leave only its first moment.
    const look = { w: picture.width, h: picture.height, opaque: lookAt(lookPen(), picture).clear < 0.02 }
    picture.close()
    return { ...look, video: false, still: 0, src: await uploadOnCard(file, uid) }
  }
  const scale = Math.min(1, MARK_PIXELS / Math.max(picture.width, picture.height))
  const [width, height] = [picture.width, picture.height].map((n) => Math.max(1, Math.round(n * scale)))
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(picture, 0, 0, width, height)
  picture.close()

  const { data } = pen.getImageData(0, 0, width, height)
  let [left, top, right, bottom, clear] = [width, height, -1, -1, 0]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3]
      if (alpha < 250) clear++
      if (alpha < 8) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < 0) throw new Error('empty-picture')
  const [w, h] = [right - left + 1, bottom - top + 1]
  const cut = Object.assign(document.createElement('canvas'), { width: w, height: h })
  cut.getContext('2d')!.drawImage(canvas, -left, -top)
  const blob = await new Promise<Blob | null>((done) => cut.toBlob(done, 'image/webp', 0.92))
  if (!blob) throw new Error('type-mark')
  return {
    video: false, still: 0,
    src: await uploadCardMedia(new File([blob], `mark.${blob.type.slice(6)}`, { type: blob.type }), uid),
    w, h, opaque: clear < width * height * 0.02,
  }
}

// A level as it would look with these pictures.
export const withPictures = (level: CardLevel, p: Pictures): CardLevel => ({
  ...level, customImage: p.image ?? level.customImage, customFull: p.imageFull ?? level.customFull,
})
