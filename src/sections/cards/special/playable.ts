import { action, uploadCardMedia } from '../data'
import { keepFile } from './files'

const convert = action<{ src: string }, { src: string }>('convertCardVideo', 300)

// Whether the file has this word of four letters in it.
export const has = (file: Uint8Array, word: string) => {
  const [a, b, c, d] = [...word].map((l) => l.charCodeAt(0))
  for (let i = file.indexOf(a); i >= 0; i = file.indexOf(a, i + 1)) if (file[i + 1] === b && file[i + 2] === c && file[i + 3] === d) return true
  return false
}

const isH265 = async (file: File) => {
  if (file.type !== 'video/mp4') return false
  const bytes = new Uint8Array(await file.arrayBuffer())
  return (has(bytes, 'hvc1') || has(bytes, 'hev1')) && !has(bytes, 'avc1') && !has(bytes, 'avc3')
}

// Not every browser plays H.265, often not even the one it is uploaded with. So such a video goes to the
// server first, which gives it back as H.264 (functions/src/cards/lighten.ts). `send` uploads what
// is to be used, or only gives its address when it is there already.
export async function playable(file: File, uid: string, onConvert?: () => void): Promise<{ file: File; send: () => Promise<string> }> {
  if (!await isH265(file)) {
    return { file, send: async () => { const src = await uploadCardMedia(file, uid, true); keepFile(src, file); return src } }
  }
  onConvert?.()
  const { src } = await convert({ src: await uploadCardMedia(file, uid, true) })
  const made = await fetch(src).then((answer) => (answer.ok ? answer.blob() : null)).catch(() => null)
  if (!made) throw new Error('no-convert')
  keepFile(src, made)
  return { file: new File([made], file.name, { type: 'video/mp4' }), send: async () => src }
}
