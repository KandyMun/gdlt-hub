import { play, playTrack, prepareTrack } from '../../../shared/sounds/sounds'
import type { CardLevel, DrawnCard } from '../data'
import { clipFor, prepareClip, prepareFace, screenIsTall, soundOfClip } from '../special/clips'
import { SOUND_SECONDS, type Sound } from '../special/design'
import { loadSpecial } from '../special/designs'
import { SIGNED, SPECIAL } from './beats'

// Sounds that the makers of special cards and autographs gave them. They are heard in place of
// the usual `special` and `signed` effects.

interface Shown { card: DrawnCard; level: CardLevel }

async function soundOf({ card, level }: Shown, beat: string): Promise<Sound | null> {
  if (beat === SIGNED) return (card.signed && level.autographs[card.signed.id]?.sound) || null
  return (await loadSpecial(level).catch(() => null))?.sound ?? null
}

// Loads those of the drawn cards ahead, so that they aren't late, and the videos that special
// cards have on them and over the whole screen.
export function prepareOwn(cards: Shown[]) {
  const load = (sound: Sound | null) => { if (sound) prepareTrack(sound.src) }
  for (const shown of cards) {
    if (shown.card.signed) soundOf(shown, SIGNED).then(load)
    if (!shown.card.types.includes(SPECIAL)) continue
    loadSpecial(shown.level).then(async (design) => {
      if (design) prepareFace(design)
      const clip = design?.show && clipFor(design.show, screenIsTall())
      if (clip) prepareClip(design.show!, clip)
      load((clip && await soundOfClip(design.show!, clip)) || (design?.sound ?? null))
    }, () => {})
  }
}

// Plays the card's own sound, or the usual one if it has none or it doesn't work. `film`: the
// sound of its video, which goes before both. Returns what stops it.
export function playOwn(shown: Shown, beat: string, { pitch, film = null }: { pitch: number; film?: Sound | null }): () => void {
  let stop = () => {}
  let stopped = false
  soundOf(shown, beat).then((own) => {
    const left = [film, own].filter((sound) => sound !== null)
    const next = () => {
      if (stopped) return
      const sound = left.shift()
      stop = sound
        ? playTrack(sound.src, { volume: sound.volume, longest: SOUND_SECONDS, onEnd: (played) => { if (!played) next() } })
        : play(beat, { pitch })
    }
    next()
  })
  return () => { stopped = true; stop() }
}
