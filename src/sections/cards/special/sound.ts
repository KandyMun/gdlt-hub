import { SOUND_MAX, uploadCardSound } from '../data'
import { SOUND_SECONDS, type Sound } from './design'

// Sounds that makers upload for their special cards and autographs. They are heard when such a
// card is drawn from a pack (packs/ownSounds.ts).

export const SOUND_FILES = '.mp3,.ogg,.oga,.opus,.wav,.m4a,audio/mpeg,audio/ogg,audio/wav,audio/mp4'

// What the file is by its first bytes: browsers call the same kind by different names.
function typeOf(file: ArrayBuffer): string | undefined {
  const start = new Uint8Array(file, 0, Math.min(12, file.byteLength))
  const letters = String.fromCharCode(...start)
  if (letters.startsWith('OggS')) return 'audio/ogg'
  if (letters.startsWith('RIFF') && letters.slice(8) === 'WAVE') return 'audio/wav'
  if (letters.slice(4, 8) === 'ftyp') return 'audio/mp4'
  if (letters.startsWith('ID3') || (start[0] === 0xff && (start[1] & 0xe0) === 0xe0)) return 'audio/mpeg'
}

export async function uploadSound(file: File, uid: string): Promise<Sound> {
  if (file.size >= SOUND_MAX) throw new Error('too-large-sound')
  const bytes = await file.arrayBuffer()
  const type = typeOf(bytes)
  if (!type) throw new Error('type-sound')
  // Reading it empties `bytes`, so the file itself is sent.
  const sound = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes).catch(() => { throw new Error('type-sound') })
  if (sound.duration > SOUND_SECONDS + 0.5) throw new Error('long-sound')
  return { src: await uploadCardSound(file, type, uid), name: file.name.replace(/\.\w+$/, '').slice(0, 60), volume: 1 }
}
