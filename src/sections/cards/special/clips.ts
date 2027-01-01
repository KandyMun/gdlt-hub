import { trackTime } from '../../../shared/sounds/sounds'
import { uploadCardMedia } from '../data'
import { addressOf, fileOf, wholeOf } from './files'
import { isLight, SHOW_SECONDS, type Clip, type Design, type Show, type Sound } from './design'

// Videos and GIFs over the whole screen that makers give to their special cards. They are stored
// as plain files and go straight from the storage to the browser, never through a function.

export const CLIP_FILES = 'video/mp4,image/gif'
export const CLIP_MAX = 8 * 1024 * 1024 // storage.rules let through a little more, as for other videos
const CLIP_SIDE = 1920 // pixels of the longer side: phones struggle with more

const has = (file: Uint8Array, word: string) => {
  const [a, b, c, d] = [...word].map((l) => l.charCodeAt(0))
  for (let i = file.indexOf(a); i >= 0; i = file.indexOf(a, i + 1)) if (file[i + 1] === b && file[i + 2] === c && file[i + 3] === d) return true
  return false
}

interface Measured { w: number; h: number; seconds: number }

// Only MP4 with H.264, which every phone and computer plays, and GIF.
export async function uploadClip(file: File, uid: string): Promise<{ clip: Clip; seconds: number }> {
  if (!CLIP_FILES.split(',').includes(file.type)) throw new Error('type-clip')
  if (file.size >= CLIP_MAX) throw new Error('too-large-clip')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const gif = file.type === 'image/gif'
  const { w, h, seconds: long } = gif ? measureGif(bytes) : await measureVideo(file, bytes)
  if (!w || !h || !Number.isFinite(long)) throw new Error('type-clip')
  if (Math.max(w, h) > CLIP_SIDE) throw new Error('big-clip')
  if (long > SHOW_SECONDS + 0.5) throw new Error('long-clip')
  const seconds = Math.min(SHOW_SECONDS, long)
  const sound = !gif && has(bytes, 'soun') && await canBeHeard(file)
  const src = await uploadCardMedia(file, uid, true)
  return { clip: { src, name: file.name.replace(/\.\w+$/, '').slice(0, 60), gif: gif ? seconds : 0, sound, x: 50, y: 50 }, seconds }
}

const canBeHeard = async (file: File) =>
  new OfflineAudioContext(1, 1, 44100).decodeAudioData(await file.arrayBuffer()).then(() => true, () => false)

async function measureVideo(file: File, bytes: Uint8Array): Promise<Measured> {
  if (!has(bytes, 'avc1') && !has(bytes, 'avc3')) throw new Error('type-clip')
  const video = document.createElement('video')
  const address = URL.createObjectURL(file)
  try {
    await new Promise<void>((done, fail) => {
      const refuse = () => fail(new Error('type-clip'))
      const late = setTimeout(refuse, 10_000)
      video.onloadedmetadata = () => { clearTimeout(late); done() }
      video.onerror = () => { clearTimeout(late); refuse() }
      video.muted = true
      video.preload = 'metadata'
      video.src = address
    })
    return { w: video.videoWidth, h: video.videoHeight, seconds: video.duration }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(address)
  }
}

// Browsers don't tell how long a GIF is, so the times of its pictures are added up.
function measureGif(file: Uint8Array): Measured {
  if (!/^GIF8[79]a$/.test(String.fromCharCode(...file.subarray(0, 6)))) throw new Error('type-clip')
  const two = (at: number) => file[at] | (file[at + 1] << 8)
  const colours = (packed: number) => (packed & 0x80 ? 3 * 2 ** ((packed & 7) + 1) : 0)
  let [at, pictures, hundredths] = [13 + colours(file[10]), 0, 0]
  const skipParts = () => {
    while (file[at]) at += file[at] + 1
    at++
  }
  while (at < file.length && file[at] !== 0x3b) {
    if (file[at] === 0x21) {
      if (file[at + 1] === 0xf9) {
        const time = two(at + 4)
        hundredths += time > 1 ? time : 10 // as browsers do
      }
      at += 2
    } else if (file[at] === 0x2c) {
      pictures++
      at += 11 + colours(file[at + 9])
    } else break // what follows the pictures is of no use to browsers either
    skipParts()
  }
  if (!pictures) throw new Error('type-clip')
  if (pictures < 2 || !hundredths) throw new Error('still-clip')
  return { w: two(6), h: two(8), seconds: hundredths / 100 }
}

// The version for a screen of this shape.
export const clipFor = (show: Show, tall: boolean): Clip | null => (tall ? show.tall ?? show.wide : show.wide ?? show.tall)
export const screenIsTall = () => innerHeight > innerWidth

export const hasSound = (clip: Clip | null | undefined) => !!clip && clip.sound && !clip.gif
export const filmHasSound = (show: Show | null) => hasSound(show?.wide) || hasSound(show?.tall)
const isHeard = (show: Show, clip: Clip) => show.heard && hasSound(clip)

// Whether it is read whole before it begins: for its sound, and the server's light versions always.
const isWhole = (show: Show, clip: Clip) => isHeard(show, clip) || isLight(clip.src)

// The sound of the video, if that is what the maker chose. It is played as any other sound of a
// card and the video itself stays silent, because phones let a page start only silent videos.
export async function soundOfClip(show: Show, clip: Clip): Promise<Sound | null> {
  const src = isHeard(show, clip) && await wholeOf(clip.src)
  return src ? { src, name: clip.name, volume: show.volume } : null
}

// Loaded ahead. A video element is shown only once, because one that has ended can stay stuck when
// it is played again; the next one takes the file from what the browser has kept.
interface Video { video: HTMLVideoElement; ready: Promise<unknown> }
const videos = new Map<string, Video>()

export function prepareClip(show: Show, clip: Clip) {
  if (clip.gif) fileOf(clip.src)
  else videoOf(clip.src, isWhole(show, clip))
}

// The videos on a special card itself, so that they are there when it comes out.
const AHEAD = 4 // as many are kept
const ahead = new Map<string, HTMLVideoElement>()
export function prepareFace(design: Design) {
  for (const l of design.layers) {
    if (l.kind !== 'picture' || !l.video || l.hidden || ahead.has(l.src)) continue
    if (isLight(l.src)) { addressOf(l.src); continue }
    const video = document.createElement('video')
    video.muted = true
    video.preload = 'auto'
    video.src = l.src
    ahead.set(l.src, video)
    if (ahead.size <= AHEAD) continue
    const [oldest, left] = [...ahead][0]
    left.removeAttribute('src')
    left.load()
    ahead.delete(oldest)
  }
}

const keyOf = (src: string, whole: boolean) => `${whole} ${src}`

// `whole`: the file is read at once, for both the picture and the sound. Otherwise the browser
// reads it as it plays.
function videoOf(src: string, whole: boolean): Video {
  const key = keyOf(src, whole)
  let made = videos.get(key)
  if (!made) {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.addEventListener('error', () => videos.delete(key))
    if (!whole) video.src = src
    made = { video, ready: whole ? wholeOf(src).then((address) => { video.src = address ?? src }) : Promise.resolve() }
    videos.set(key, made)
  }
  return made
}

// `start` puts it into `place`, has it ready on its first picture and tells how many seconds it
// takes: null when it can't be played, or not in `wait` seconds. `go` plays it.
export interface Film { start: (place: HTMLElement, wait: number) => Promise<number | null>; go: () => void; stop: () => void }

export function openClip(show: Show, clip: Clip): Film {
  const film = clip.gif ? gifFilm(clip) : videoFilm(clip, isWhole(show, clip))
  let stopped = false
  const stop = () => {
    if (!stopped) film.stop()
    stopped = true
  }
  return {
    stop,
    go: () => { if (!stopped) film.go() },
    async start(place, wait) {
      let late: ReturnType<typeof setTimeout> | undefined
      const tooLate = new Promise<null>((done) => { late = setTimeout(() => done(null), wait * 1000) })
      const seconds = await Promise.race([film.play(place, () => stopped).catch(() => null), tooLate])
      clearTimeout(late)
      if (seconds === null) stop()
      return seconds
    },
  }
}

function put(film: HTMLElement, { x, y }: Clip, place: HTMLElement) {
  film.style.objectPosition = `${x}% ${y}%`
  place.replaceChildren(film)
}

// A video that the device can't keep up with falls behind, and the sound, which is played apart
// from it, would stay ahead for good. So the video hurries or waits until they are together again;
// without a sound it keeps to the clock, by which the card comes out.
const CHECK = 150 // ms
const APART = 0.05 // less than this isn't noticed, seconds
const LOST = 1.5 // more than this can't be made up for by hurrying, such as after being in another tab
function keepTogether(video: HTMLVideoElement): () => void {
  const begun = performance.now() - video.currentTime * 1000
  const timer = setInterval(() => {
    if (video.ended) return clearInterval(timer)
    if (video.paused || video.seeking) return
    const now = trackTime() ?? (performance.now() - begun) / 1000
    const behind = now - video.currentTime
    if (behind > LOST && now < video.duration) video.currentTime = now
    video.playbackRate = Math.abs(behind) < APART ? 1 : Math.min(2, Math.max(0.5, 1 + behind * 1.5))
  }, CHECK)
  return () => clearInterval(timer)
}

// Some phones refuse to play when they save power.
function videoFilm(clip: Clip, whole: boolean) {
  let leave = () => {}
  const { video, ready } = videoOf(clip.src, whole)
  videos.delete(keyOf(clip.src, whole))
  return {
    async play(place: HTMLElement, stopped: () => boolean) {
      if (whole) await ready
      if (stopped() || video.error) return null
      put(video, clip, place)
      await video.play()
      // It may take a moment to really move. Then it stands until everything else can start with it.
      while (!video.currentTime && !stopped()) await new Promise((done) => setTimeout(done, 10))
      video.pause()
      return video.duration || 0
    },
    go() {
      video.play().catch(() => {})
      leave = keepTogether(video)
    },
    stop() {
      leave()
      video.pause()
      video.remove()
      video.removeAttribute('src')
      video.load()
    },
  }
}

// A GIF can't be rewound: under an address of its own it is a new one, which begins anew.
function gifFilm(clip: Clip) {
  const picture = new Image()
  let address = ''
  return {
    async play(place: HTMLElement, stopped: () => boolean) {
      const file = await fileOf(clip.src)
      if (stopped()) return null
      picture.src = file ? address = URL.createObjectURL(file) : clip.src
      await picture.decode()
      if (stopped()) return null
      put(picture, clip, place)
      return clip.gif
    },
    go() {}, // it can't be held
    stop() {
      picture.remove()
      URL.revokeObjectURL(address)
    },
  }
}
