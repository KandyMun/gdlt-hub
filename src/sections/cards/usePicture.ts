import { useState } from 'react'

// The first of several pictures that loads. Put `events` on the <img> that shows it;
// `ready` turns true once that picture is really there.
export function usePicture(pictures: string[]) {
  const [failed, setFailed] = useState<string[]>([])
  const [loaded, setLoaded] = useState<string>()
  const picture = pictures.find((p) => !failed.includes(p))
  const skip = () => { if (picture) setFailed((f) => (f.includes(picture) ? f : [...f, picture])) }
  const events = {
    onError: skip,
    // YouTube answers with a tiny grey picture when a video has no large one.
    onLoad: (e: React.SyntheticEvent<HTMLImageElement>) => {
      if (e.currentTarget.naturalWidth <= 120) skip()
      else setLoaded(picture)
    },
  }
  return { picture, events, ready: !!picture && loaded === picture }
}
