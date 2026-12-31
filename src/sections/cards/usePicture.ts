import { useState } from 'react'

// What is known about pictures since the page was opened, so that one shown again is there at once:
// width / height, or null for those that don't work.
const known = new Map<string, number | null>()

// The first of several pictures that loads. Put `events` on the <img> that shows it;
// `ready` turns true once that picture is really there; `ratio` is its width / height.
export function usePicture(pictures: string[]) {
  const [failed, setFailed] = useState(() => pictures.filter((p) => known.get(p) === null))
  const [loaded, setLoaded] = useState<string>()
  const picture = pictures.find((p) => !failed.includes(p))
  const ratio = (picture && known.get(picture)) || undefined
  const skip = () => { if (picture) setFailed((f) => (f.includes(picture) ? f : [...f, picture])) }
  const events = {
    onError: skip,
    // YouTube answers with a tiny grey picture when a video has no large one.
    onLoad: (e: React.SyntheticEvent<HTMLImageElement>) => {
      const { naturalWidth: w, naturalHeight: h } = e.currentTarget
      if (picture) known.set(picture, w <= 120 ? null : h ? w / h : 1)
      if (w <= 120) return skip()
      failed.forEach((p) => known.set(p, null)) // so that the next card doesn't try them again
      setLoaded(picture)
    },
  }
  return { picture, events, ready: !!picture && (loaded === picture || !!ratio), ratio }
}
