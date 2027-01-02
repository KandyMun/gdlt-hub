import { useEffect, useState } from 'react'

// Files of special cards that are downloaded whole and only once, however many places on the page
// show them: a browser would download the same video again for each of them, all at the same time.
const files = new Map<string, Promise<Blob | null>>()
const wholes = new Map<string, Promise<string | null>>()
const addresses = new Map<string, Promise<string>>()

// Those that will only be needed later wait here: one at a time, and only while nothing that is
// needed now is downloading. Asked for again without `later`, such a file begins at once.
// The pictures of cards are needed now too: next to a large file a small one may take many seconds.
const waiting = new Map<string, () => void>()
let busy = 0
const SOON = 100 // ms: what the page needs now has asked by then
const LATEST = 5000 // ms to wait for pictures: some never come
const pictures = new Set<HTMLImageElement>() // those that aren't on the page
export const isNeeded = (picture: HTMLImageElement) => { pictures.add(picture) }
function picturesCome() {
  for (const p of pictures) if (p.complete) pictures.delete(p)
  return pictures.size > 0 || [...document.querySelectorAll<HTMLImageElement>('.gc img')].some((p) => !p.complete)
}
function goOn(since = performance.now()) {
  setTimeout(() => {
    const [next] = waiting.keys()
    if (next === undefined || busy) return
    if (picturesCome() && performance.now() - since < LATEST) goOn(since)
    else begin(next)
  }, SOON)
}
function begin(src: string) {
  const start = waiting.get(src)
  waiting.delete(src)
  start?.()
}

// Null when the storage doesn't let the page read it (the CORS setting in README.md).
export function fileOf(src: string, later = false): Promise<Blob | null> {
  let file = files.get(src)
  if (!file) {
    file = new Promise<void>((start) => { waiting.set(src, start) }).then(() => {
      busy++
      return fetch(src, { priority: 'low' }).then((answer) => (answer.ok ? answer.blob() : null)).catch(() => null)
    })
    file.then((blob) => {
      busy--
      if (!blob) files.delete(src)
      goOn()
    })
    files.set(src, file)
  }
  if (later) goOn()
  else begin(src)
  return file
}

// One that was just uploaded from here doesn't have to be downloaded.
export const keepFile = (src: string, file: Blob) => { files.set(src, Promise.resolve(file)) }

export function wholeOf(src: string, later = false): Promise<string | null> {
  let whole = wholes.get(src)
  if (whole && !later) begin(src)
  if (!whole) {
    whole = fileOf(src, later).then((found) => found && URL.createObjectURL(found))
    whole.then((address) => { if (!address) wholes.delete(src) })
    wholes.set(src, whole)
  }
  return whole
}

// An address at which a video plays without having to download anything more. When the page can't
// read the file, one video downloads it, and the others take it from what the browser has kept.
export function addressOf(src: string, later = false): Promise<string> {
  let address = addresses.get(src)
  if (address && !later) begin(src)
  if (!address) {
    address = wholeOf(src, later).then((found) => found ?? downloaded(src).then(() => src))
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
export function useAddress(src: string | null, later = false): string | null {
  const [found, setFound] = useState<{ src: string; address: string }>()
  useEffect(() => {
    if (!src) return
    let wanted = true
    addressOf(src, later).then((address) => { if (wanted) setFound({ src, address }) })
    return () => { wanted = false }
  }, [src, later])
  return found?.src === src ? found.address : null
}
