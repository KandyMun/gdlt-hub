import { useEffect, useState } from 'react'

// Files of special cards that are downloaded whole and only once, however many places on the page
// show them: a browser would download the same video again for each of them, all at the same time.
const files = new Map<string, Promise<Blob | null>>()
const wholes = new Map<string, Promise<string | null>>()
const addresses = new Map<string, Promise<string>>()

// Null when the storage doesn't let the page read it (the CORS setting in README.md).
export function fileOf(src: string): Promise<Blob | null> {
  let file = files.get(src)
  if (!file) {
    file = fetch(src).then((answer) => (answer.ok ? answer.blob() : null)).catch(() => null)
    file.then((blob) => { if (!blob) files.delete(src) })
    files.set(src, file)
  }
  return file
}

export function wholeOf(src: string): Promise<string | null> {
  let whole = wholes.get(src)
  if (!whole) {
    whole = fileOf(src).then((file) => file && URL.createObjectURL(file))
    whole.then((address) => { if (!address) wholes.delete(src) })
    wholes.set(src, whole)
  }
  return whole
}

// An address at which a video plays without having to download anything more. When the page can't
// read the file, one video downloads it, and the others take it from what the browser has kept.
export function addressOf(src: string): Promise<string> {
  let address = addresses.get(src)
  if (!address) {
    address = wholeOf(src).then((whole) => whole ?? downloaded(src).then(() => src))
    addresses.set(src, address)
  }
  return address
}

const LONGEST = 30_000 // ms
const downloaded = (src: string) => new Promise<void>((done) => {
  const video = document.createElement('video')
  const end = () => {
    clearTimeout(late)
    video.onprogress = video.onerror = video.onsuspend = null
    video.removeAttribute('src')
    video.load()
    done()
  }
  const late = setTimeout(end, LONGEST)
  video.muted = true
  video.preload = 'auto'
  video.onprogress = () => { if (video.buffered.length && video.buffered.end(video.buffered.length - 1) >= video.duration - 0.2) end() }
  video.onerror = video.onsuspend = end // it doesn't want to download more: phones do that at once
  video.src = src
})

// The same for a part of the page; null while it is downloading, and when there is nothing to.
export function useAddress(src: string | null): string | null {
  const [found, setFound] = useState<{ src: string; address: string }>()
  useEffect(() => {
    if (!src) return
    let wanted = true
    addressOf(src).then((address) => { if (wanted) setFound({ src, address }) })
    return () => { wanted = false }
  }, [src])
  return found?.src === src ? found.address : null
}
