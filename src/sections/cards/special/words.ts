import { songOf, type CardLevel } from '../data'

// The words a maker can put in braces, and what they turn into on a card.
export const WORDS: Record<string, (level: CardLevel, copyId?: string) => string | number | null | undefined> = {
  name: (l) => l.name,
  publisher: (l) => l.publisher,
  creators: (l) => l.creators.join(', ') || l.publisher,
  place: (l) => l.placement && `#${l.placement}`,
  song: songOf,
  date: (l) => l.releaseDate,
  description: (l) => l.description,
  id: (l) => l.levelId,
  copy: (_, copyId) => copyId,
}
export const fill = (text: string, level: CardLevel, copyId?: string) =>
  text.replace(/\{(\w+)\}/g, (all, word: string) => (Object.hasOwn(WORDS, word) ? String(WORDS[word](level, copyId) ?? '') : all))
