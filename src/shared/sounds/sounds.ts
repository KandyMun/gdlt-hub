import { useSyncExternalStore } from 'react'
import { hushMusic } from '../music/music'

// Short sound effects of the whole site: `play('sell')` plays effects/sell1.ogg, sell2.ogg…,
// a different one each time, always a little higher or lower. A name without a file is
// silent, so a sound is added, replaced or taken away only by changing the files in `effects/`.
// `playTrack` plays a sound from any address, such as one that a member uploaded.
// A sound that belongs to a movement is started by `startTogether` (together.ts).

const FIRST_VOLUME = 0.4 // 0 to 1, until the visitor chooses
const VARIANCE = 0.6 // every sound is up to this many semitones higher or lower
const LATE = 0.15 // a sound that took longer than this to load isn't played any more, seconds
const FADE = 0.12 // how fast a sound ends when it is stopped, seconds
// How much louder or quieter than its file a sound is played, so that they fit together.
const LOUDNESS: Record<string, number> = {
  cardFlip: 2, packOpenStart: 1.5, fullart: 1.5, shiny: 0.7, foil: 0.7, lenticular: 0.7, negative: 0.7,
}

// name in small letters → the addresses of its files
const effects = new Map<string, string[]>()
for (const [path, address] of Object.entries(import.meta.glob<string>('./effects/*.{mp3,ogg,opus,m4a,aac,wav,webm,flac}', { eager: true, query: '?url', import: 'default' }))) {
  const name = path.split('/').pop()!.replace(/\d*\.\w+$/, '').toLowerCase()
  effects.set(name, [...(effects.get(name) ?? []), address])
}

// ─── Volume, remembered in this browser ──────────────────────────────────────

const KEY = 'sounds'
function readKept(): number {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '') as unknown
    return typeof kept === 'number' && kept >= 0 && kept <= 1 ? kept : FIRST_VOLUME
  } catch {
    return FIRST_VOLUME
  }
}
let volume = readKept()
const listeners = new Set<() => void>()
export function setSoundVolume(to: number) {
  volume = to
  try { localStorage.setItem(KEY, JSON.stringify(to)) } catch { /* private browsing: works without it */ }
  listeners.forEach((tell) => tell())
}
export function useSoundVolume(): number {
  return useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell) }, () => volume)
}

// ─── Playing ─────────────────────────────────────────────────────────────────

const loading = new Map<string, Promise<AudioBuffer | null>>()
function load(address: string): Promise<AudioBuffer | null> {
  let sound = loading.get(address)
  if (!sound) {
    sound = fetch(address)
      .then((answer) => answer.arrayBuffer())
      // Unlike an AudioContext, this one may be made before the visitor has clicked anything.
      .then((data) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(data))
      .catch(() => { loading.delete(address); return null })
    loading.set(address, sound)
  }
  return sound
}

// Loads every effect ahead, so that the first one isn't late, and has the device ready to play
// from the visitor's first click on, because that alone can take half a second.
export function prepareSounds() {
  if (volume > 0) [...effects.values()].flat().forEach(load)
  for (const click of ['pointerdown', 'pointerup', 'keydown']) addEventListener(click, wake, { capture: true, passive: true })
}
function wake() {
  if (volume > 0) running()
}

let context: AudioContext | null = null
function running(): AudioContext {
  context ??= new AudioContext()
  if (context.state !== 'running') context.resume().catch(() => {})
  return context
}

const READY = 300 // how long the device is waited for, ms
let waited = false // only once: where the browser doesn't let it play, nothing else may wait for it
export const soundsSleep = () => volume > 0 && !waited && running().state !== 'running'
export async function soundsReady(): Promise<void> {
  if (!soundsSleep()) return
  await Promise.race([context!.resume().catch(() => {}), new Promise((done) => setTimeout(done, READY))])
  waited = running().state !== 'running'
}

// How long after it is played a sound is heard, seconds: much with wireless headphones. Not
// every browser tells it.
const LAG_MOST = 0.5
export function soundLag(): number {
  if (volume === 0 || context?.state !== 'running') return 0
  return Math.min(LAG_MOST, context.outputLatency || context.baseLatency || 0)
}

const lastOf = new Map<string, string>()

// `pitch`: semitones higher; `after`: seconds from now. Returns what stops it.
export function play(name: string, { pitch = 0, after = 0 }: { pitch?: number; after?: number } = {}): () => void {
  const files = effects.get(name.toLowerCase())
  if (!files || volume === 0) return () => {}
  const others = files.filter((f) => f !== lastOf.get(name))
  const file = others.length ? others[Math.floor(Math.random() * others.length)] : files[0]
  lastOf.set(name, file)

  const ctx = running()
  const at = ctx.currentTime + after
  const gain = ctx.createGain()
  gain.gain.value = volume * (LOUDNESS[name] ?? 1)
  gain.connect(ctx.destination)
  const source = ctx.createBufferSource()
  source.playbackRate.value = 2 ** ((pitch + (Math.random() * 2 - 1) * VARIANCE) / 12)
  source.connect(gain)
  source.onended = () => gain.disconnect()

  const asked = Date.now()
  let state: 'loading' | 'playing' | 'stopped' = 'loading'
  load(file).then((sound) => {
    if (!sound || state === 'stopped' || Date.now() - asked > (after + LATE) * 1000) return
    source.buffer = sound
    source.start(at)
    state = 'playing'
  })
  return () => {
    if (state === 'playing') {
      gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3)
      source.stop(ctx.currentTime + FADE)
    }
    state = 'stopped'
  }
}

// ─── Tracks from elsewhere ───────────────────────────────────────────────────

const TRACK_FADE = 0.4 // how fast a track ends when it is stopped, seconds

// Loads a track ahead; false when it can't be played.
export const prepareTrack = async (address: string) => !!(await load(address))

// The second of the track that is heard right now, null when there is none. A film that goes with
// it keeps to this (clips.ts).
let heardAt: (() => number) | null = null
export const trackTime = () => (context?.state === 'running' ? heardAt?.() ?? null : null)

// Plays it exactly as it is, and the background music is silent meanwhile. A track that wasn't
// loaded in time starts from where it would be by now, to stay together with what is shown.
// `volume`: 1 is as loud as the file; `longest`: seconds, the rest is cut. `onEnd` is called
// once, whichever way it ends; with false when it couldn't be played. Returns what stops it.
export function playTrack(address: string, { volume: own, longest, onEnd }: { volume: number; longest: number; onEnd?: (played: boolean) => void }): () => void {
  if (volume === 0) { onEnd?.(true); return () => {} }
  const ctx = running()
  const asked = Date.now()
  let source: AudioBufferSourceNode | null = null
  let gain: GainNode | null = null
  let over = false
  let time: (() => number) | null = null
  const end = (played: boolean) => {
    if (over) return
    over = true
    if (heardAt === time) heardAt = null
    hushMusic(false)
    onEnd?.(played)
  }
  hushMusic(true)
  load(address).then((sound) => {
    if (over) return
    if (!sound) return end(false)
    const from = (Date.now() - asked) / 1000
    const length = Math.min(longest, sound.duration)
    if (from >= length) return end(true)
    gain = ctx.createGain()
    gain.connect(ctx.destination)
    gain.gain.value = volume * own
    if (sound.duration > longest) {
      gain.gain.setValueAtTime(volume * own, ctx.currentTime + length - from - TRACK_FADE)
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + length - from)
    }
    source = ctx.createBufferSource()
    source.buffer = sound
    source.connect(gain)
    source.onended = () => { gain?.disconnect(); end(true) }
    source.start(0, from, length - from)
    const begun = performance.now() // the time of `ctx` stands while the page is busy
    heardAt = time = () => (performance.now() - begun) / 1000 + from - soundLag()
  })
  return () => {
    if (!over && source && gain) {
      gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.setTargetAtTime(0, ctx.currentTime, TRACK_FADE / 3)
      source.stop(ctx.currentTime + TRACK_FADE)
    }
    end(true)
  }
}
