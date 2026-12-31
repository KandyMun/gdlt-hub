import type { CardLevel } from '../data'
import type { SavedDesign } from './designs'
import { wtxt } from './text'

// The kinds of works made in the workshop, each with a sign and a colour of its own, so that
// it is clear everywhere which one is which.
export type Kind = SavedDesign['kind']
export const KINDS: Kind[] = ['special', 'pictures', 'autograph']

export const LOOKS: Record<Kind, { icon: string; text: string; badge: string; panel: string }> = {
  special: {
    icon: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5', text: 'text-violet-300',
    badge: 'border-violet-400/50 bg-violet-950 text-violet-200', panel: 'border-violet-500/40',
  },
  pictures: {
    icon: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01', text: 'text-sky-300',
    badge: 'border-sky-400/50 bg-sky-950 text-sky-200', panel: 'border-sky-500/40',
  },
  autograph: {
    icon: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z', text: 'text-amber-300',
    badge: 'border-amber-400/50 bg-amber-950 text-amber-200', panel: 'border-amber-500/40',
  },
}

// What has become of a work that staff let onto the cards; '' when it isn't there.
export function usedText(d: SavedDesign, level: CardLevel): string {
  const a = level.autographs[d.id]
  if (a) return a.open || a.given === a.run ? wtxt.given(a.given, a.run) : wtxt.givenStopped(a.given, a.run)
  return [level.special, level.pictures?.image, level.pictures?.imageFull].some((used) => used?.designId === d.id) ? wtxt.inPacks : ''
}
