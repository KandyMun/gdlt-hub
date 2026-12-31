import { useDisplayNames } from '../../../shared/userProfiles'
import { songOf, type CardLevel } from '../data'

// The level with its people called as the LTCL shows them. Their names are asked for only when
// one of the texts has them.
export function useNamed(level: CardLevel, texts: string[]): CardLevel {
  const used = texts.some((t) => /\{(publisher|creators)\}/.test(t))
  const [publisher, ...creators] = useDisplayNames(used ? [level.publisher, ...level.creators] : [])
  return used ? { ...level, publisher, creators } : level
}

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
