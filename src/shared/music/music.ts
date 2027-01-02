import { useSyncExternalStore } from 'react'

// Background music of the whole site. It is on until the visitor turns it off, and their
// choice is remembered in this browser. It stops while the page is out of sight.
//
// To change the music, put audio files into `tracks/`; nothing else has to be changed. Several
// play one after another in the order of their names. Without any the button isn't shown.
// Nothing is downloaded while the music is off.

const tracks = Object.entries(import.meta.glob<string>('./tracks/*.{mp3,ogg,opus,m4a,aac,wav,webm,flac}', { eager: true, query: '?url', import: 'default' }))
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, address]) => address)
export const hasMusic = tracks.length > 0

const FIRST_VOLUME = 0.2 // 0 to 1
const KEY = 'music'

export interface Music { on: boolean; volume: number }

function readKept(): Music {
  try {
    const { on, volume } = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<Music>
    return { on: on !== false, volume: typeof volume === 'number' && volume >= 0 && volume <= 1 ? volume : FIRST_VOLUME }
  } catch {
    return { on: true, volume: FIRST_VOLUME }
  }
}

let state = readKept()
const listeners = new Set<() => void>()
function change(to: Partial<Music>) {
  state = { ...state, ...to }
  listeners.forEach((tell) => tell())
}
// Only what the visitor chose is kept. When the music stops by itself, such as for a phone call or
// because a track didn't load, it is on again the next time.
function choose(to: Partial<Music>) {
  change(to)
  try { localStorage.setItem(KEY, JSON.stringify({ ...readKept(), ...to })) } catch { /* private browsing: works without it */ }
}

let audio: HTMLAudioElement | null = null
let track = 0
let failed = 0 // tracks in a row that didn't play

function player(): HTMLAudioElement {
  if (audio) return audio
  const made = new Audio()
  made.preload = 'none'
  made.src = tracks[track]
  made.loop = tracks.length === 1
  const next = () => {
    track = (track + 1) % tracks.length
    made.src = tracks[track]
    play()
  }
  made.addEventListener('ended', next)
  made.addEventListener('playing', () => { failed = 0 })
  made.addEventListener('error', () => {
    if (++failed < tracks.length) next()
    else change({ on: false })
  })
  // The keys of a keyboard or headphones can stop and start it too.
  made.addEventListener('pause', () => { if (state.on && made.paused && !document.hidden && !made.ended && !made.error) change({ on: false }) })
  made.addEventListener('play', () => { if (!state.on && !made.paused) change({ on: true }) })
  return (audio = made)
}

// Browsers refuse sound until the visitor has done something on the page: then it starts with
// the first click or key.
const GESTURES = ['pointerup', 'keydown'] as const
const onGesture = () => { stopWaiting(); play() }
const stopWaiting = () => GESTURES.forEach((g) => document.removeEventListener(g, onGesture, true))

// Silent while something else is heard, without stopping. Every `true` needs its `false`.
const HUSH = 0.4 // seconds until it is silent or back
let hushes = 0
let part = 1 // of its volume that is heard now
let fading: ReturnType<typeof setInterval> | undefined
const setLoudness = () => { if (audio) audio.volume = state.volume * part }
export function hushMusic(on: boolean) {
  hushes = Math.max(0, hushes + (on ? 1 : -1))
  clearInterval(fading)
  const to = hushes ? 0 : 1
  fading = setInterval(() => {
    part = to > part ? Math.min(to, part + 0.1) : Math.max(to, part - 0.1)
    setLoudness()
    if (part === to) clearInterval(fading)
  }, HUSH * 100)
}

function play() {
  if (!state.on || !hasMusic || document.hidden) return
  const a = player()
  setLoudness()
  a.play().catch((e: unknown) => {
    if (e instanceof DOMException && e.name === 'NotAllowedError') GESTURES.forEach((g) => document.addEventListener(g, onGesture, true))
  })
}

export function setMusic(on: boolean) {
  choose({ on })
  follow()
}

function follow() {
  stopWaiting()
  if (state.on) {
    failed = 0
    if (audio?.error) audio.load()
    play()
  } else audio?.pause()
}

export function setVolume(volume: number) {
  choose({ volume })
  setLoudness()
}

if (hasMusic) {
  document.addEventListener('visibilitychange', () => { if (document.hidden) audio?.pause(); else play() })
  // Chosen in another tab.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    const { on } = state
    change(readKept())
    setLoudness()
    if (state.on !== on) follow()
  })
  play()
}

export function useMusic(): Music {
  return useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell) }, () => state)
}

// While developing, a change here (or of the tracks) would start a second player next to the old
// one, which nothing could stop any more. So the page is loaded anew instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())
