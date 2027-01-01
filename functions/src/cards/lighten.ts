import { execFile } from 'child_process'
import { mkdtemp, rm, stat } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { getStorage } from 'firebase-admin/storage'
import { logger } from 'firebase-functions/v2'
import { onDocumentWritten } from 'firebase-functions/v2/firestore'
import { db } from '../firebase'
import { CARDS_REGION } from './rules'
import { CARD_H, CARD_W, LIGHT, readDesign, SHOW_SECONDS, type Design, type Light } from './design'

// Makers upload videos as they have them, often with more pixels than a card ever shows and too
// heavy for a phone or a slow connection. When a special card gets into packs, lighter versions
// of its videos are made, and the site shows those (`lightened` in design.ts). The uploaded files
// stay as they were.
//
// The server's own ffmpeg (4.4) does it: every function has it, see
// https://cloud.google.com/functions/docs/reference/nodejs-system-packages

interface Size { box: [w: number, h: number]; crf: number; rate: number; fps: number; sound: number } // rates in kbit/s, at most. See LIGHT when changing them
const SIZES: Record<'card' | 'show', Record<'normal' | 'small', Size>> = {
  card: {
    normal: { box: [CARD_W, CARD_H], crf: 25, rate: 2000, fps: 60, sound: 0 },
    small: { box: [440, 616], crf: 28, rate: 700, fps: 30, sound: 0 },
  },
  show: {
    normal: { box: [1280, 1280], crf: 25, rate: 2500, fps: 60, sound: 128 },
    small: { box: [854, 854], crf: 28, rate: 800, fps: 30, sound: 96 },
  },
}
const LONGEST = 60 // of a video on a card, seconds
const WORTH = 0.9 // a version that is hardly smaller than the uploaded one isn't used

// A video or a GIF of a design that can be made lighter.
interface Work { src: string; kind: keyof typeof SIZES; gif: boolean; sound: boolean }
function worksOf({ layers, show }: Design): Work[] {
  const works: Work[] = []
  for (const l of layers) if (l.kind === 'picture' && l.video && !l.hidden) works.push({ src: l.src, kind: 'card', gif: false, sound: false })
  for (const clip of [show?.wide, show?.tall]) {
    if (clip) works.push({ src: clip.src, kind: 'show', gif: !!clip.gif, sound: show!.heard && clip.sound && !clip.gif })
  }
  return works
}

// Only videos and GIFs are read, and only from the file itself: a list of other files isn't.
const SAFE = ['-hide_banner', '-nostdin', '-protocol_whitelist', 'file', '-format_whitelist', 'mov,matroska,gif']
class Unreadable extends Error {} // the file itself is at fault
const ffmpeg = (args: string[]) => new Promise<string>((done, fail) => {
  execFile('ffmpeg', args, { maxBuffer: 10 * 1024 * 1024, timeout: 500_000 }, (error, _out, said) => {
    const why = error && `ffmpeg: ${error.code ?? error.signal} ${said.slice(-500)}`
    if (error && typeof error.code !== 'number') fail(new Error(why!)) // it isn't there, or took too long
    else if (why && args.includes('-y')) fail(new Unreadable(why))
    else done(said) // without an output it only tells about the file, and ends with an error
  })
})

const scaled = ([w, h]: [number, number], gif: boolean) =>
  // What can be seen through in a GIF is black, as the page behind it is.
  `${gif ? 'format=gbrap,premultiply=inplace=1,' : ''}scale=w='min(${w},iw)':h='min(${h},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`

async function lighten(work: Work, still: number): Promise<Light> {
  const light: Light = { src: work.src }
  const [, bucketName, path] = /\/v0\/b\/([^/]+)\/o\/([^?]+)/.exec(work.src) ?? []
  if (!path) return light
  const bucket = getStorage().bucket(bucketName)
  const from = decodeURIComponent(path)
  // Beside the uploaded one, under a name that nobody can upload to (storage.rules).
  const target = (name: string) => from + LIGHT + name
  const address = (to: string) => `${work.src.slice(0, work.src.indexOf('/o/') + 3)}${encodeURIComponent(to)}?alt=media`
  const folder = await mkdtemp(join(tmpdir(), 'light-'))
  try {
    const file = join(folder, 'uploaded')
    await bucket.file(from).download({ destination: file })
    const about = await ffmpeg([...SAFE, '-i', file])
    if (/alpha_mode\s*: 1/.test(about)) return light // it would stop being see-through
    const size = (await stat(file)).size

    const make = async (name: string, type: string, args: string[]): Promise<string | undefined> => {
      const to = target(name)
      if (!(await bucket.file(to).exists())[0]) {
        const made = join(folder, name)
        await ffmpeg([...SAFE, ...args, '-y', made])
        const { size: now } = await stat(made)
        if (!now || now > size * WORTH) return undefined
        await bucket.upload(made, { destination: to, metadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' } })
      }
      return address(to)
    }
    for (const [name, { box, crf, rate, fps, sound }] of Object.entries(SIZES[work.kind]) as ['normal' | 'small', Size][]) {
      const made = await make(`${name}${work.sound ? '-sound' : ''}.mp4`, 'video/mp4', [
        '-i', file, '-t', String(work.kind === 'show' ? SHOW_SECONDS : LONGEST),
        '-map', '0:v:0', ...(work.sound ? ['-map', '0:a:0?', '-c:a', 'aac', '-b:a', `${sound}k`] : ['-an']),
        '-vf', scaled(box, work.gif), '-fpsmax', String(fps),
        '-c:v', 'libx264', '-preset', 'medium', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
        '-crf', String(crf), '-maxrate', `${rate}k`, '-bufsize', `${rate}k`,
        '-movflags', '+faststart', '-f', 'mp4', // it can be played before all of it is there
      ])
      if (made) light[name] = made
    }
    if (work.kind === 'card') {
      const poster = await make(`${Math.round(still * 100)}.jpg`, 'image/jpeg', ['-ss', String(still), '-i', file, '-frames:v', '1', '-vf', scaled([CARD_W, CARD_H], false), '-q:v', '5', '-f', 'mjpeg'])
        .catch(() => undefined) // the video may be shorter than that
      if (poster) light.poster = poster
    }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
  return light
}

/**
 * Makes one video of an approved special card lighter and writes that down in `light`, which calls
 * it again for the next one, until all are done. One that can't be made lighter is written down
 * too, and shown as it was uploaded.
 */
export const lightenSpecial = onDocumentWritten(
  { document: 'cardSpecials/{levelId}', region: CARDS_REGION, cpu: 2, memory: '2GiB', concurrency: 1, maxInstances: 2, timeoutSeconds: 540 },
  async (event) => {
    const ref = db.collection('cardSpecials').doc(event.params.levelId)
    const read = (d: FirebaseFirestore.DocumentSnapshot) => {
      const design = d.exists ? readDesign(JSON.parse(d.data()!.design)) : null
      const done: Light[] = d.data()?.light ?? []
      return { design, done, next: design ? worksOf(design).find((w) => !done.some((l) => l.src === w.src)) : undefined }
    }
    const { design, next } = read(await ref.get())
    if (!design || !next) return
    // When the storage fails instead, nothing is written down: scripts/lighten-cards.mjs tries again.
    const light = await lighten(next, design.still).catch((e: unknown): Light => {
      if (!(e instanceof Unreadable)) throw e
      logger.error('A video could not be made lighter', event.params.levelId, next.src, e)
      return { src: next.src }
    })
    await db.runTransaction(async (tx) => {
      const now = read(await tx.get(ref))
      if (now.next?.src === next.src) tx.update(ref, { light: [...now.done, light] })
    })
  },
)
