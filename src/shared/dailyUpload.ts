import { getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage'
import { storage } from './firebase'

// Uploads that members may make only so many of in a day. Files are named 1, 2, 3… in a
// folder of the day (UTC), and storage.rules refuse any other name, so the limit holds
// also for those who write past the site. Keep these numbers the same as there.
export const FILES_A_DAY = { posts: 30, avatars: 10, 'card-media': 50 } as const

// Pictures that browsers can show. SVG is left out because it can hold scripts.
export const isPicture = (type: string) => /^image\/(jpeg|png|webp|gif|avif|bmp)$/.test(type)

let uploading: Promise<unknown> = Promise.resolve()

// Uploads a file into the member's folder; throws 'too-many-files' when the day's are used up.
export function uploadDaily(folder: keyof typeof FILES_A_DAY, uid: string, file: Blob, contentType: string): Promise<{ url: string; path: string }> {
  // One after another, so that two files don't take the same name.
  const done = uploading.then(async () => {
    const now = new Date()
    const day = `${folder}/${uid}/${now.getUTCFullYear()}-${now.getUTCMonth() + 1}-${now.getUTCDate()}`
    const taken = new Set((await listAll(ref(storage, day))).items.map((f) => f.name))
    const free = Array.from({ length: FILES_A_DAY[folder] }, (_, i) => String(i + 1)).find((n) => !taken.has(n))
    if (!free) throw new Error('too-many-files')
    const path = `${day}/${free}`
    const target = ref(storage, path)
    // Browsers may keep it for a year instead of downloading it at every visit: it never changes.
    await uploadBytes(target, file, { contentType, cacheControl: 'public, max-age=31536000, immutable' })
    return { url: await getDownloadURL(target), path }
  })
  uploading = done.catch(() => {})
  return done
}
