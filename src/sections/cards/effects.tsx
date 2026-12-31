import type { CSSProperties, ReactNode } from 'react'
import HoloLight from './HoloLight'

// The look of each card type, by the type's id in functions/src/cards/rules.ts.
// A card with several types gets all of their effects at once. The drawing is
// done in card.css, under the class named here.
//
// To add a type: 1) add a line to CARD_TYPES in rules.ts, 2) add its effect here
// and its class to card.css. A type without an entry simply has no effect.

interface EffectProps {
  image: string | undefined // the picture currently shown on the card
  ratio?: number // its width / height
  seed: number // the same for every card of a level, for effects with a random pattern
}

// For the pictures of a card that turns into a full one ("Unfolding" in card.css).
export const ratioOf = (ratio?: number) => (ratio ? { '--ratio': ratio } as CSSProperties : undefined)

export const EFFECTS: Record<string, (p: EffectProps) => ReactNode> = {
  foil: () => <div className="fx fx-foil" />,
  holo: ({ seed }) => <HoloLight seed={seed} />, // its settings are in that file
  lenticular: ({ image, ratio }) => (
    <div className="fx fx-lenticular">
      {image && <div className="fx-lenticular-art" style={ratioOf(ratio)}><img src={image} alt="" loading="lazy" /></div>}
    </div>
  ),
  shiny: () => <div className="fx fx-shiny" />,
  negative: () => <div className="fx fx-negative" />,
  special: () => <div className="fx fx-special" />,
}

// Types whose picture covers the whole card instead of the top part.
export const FULL_PICTURE = ['fullart', 'special']

// Stripes that stand for each type on the ring of chances (packs/OddsGauge.tsx).
export const SIGNED_COLOURS = ['#fcd34d', '#b45309'] // an autograph isn't a type, but is shown next to them
export const TYPE_COLOURS: Record<string, string[]> = {
  foil: ['#e2e8f0', '#7d8796'],
  holo: ['#ff9ad5', '#ffe08a', '#8affc1', '#8ab8ff'],
  lenticular: ['#5eead4', '#0f766e'],
  fullart: ['#fb923c', '#9a3412'],
  shiny: ['#fff3c4', '#f5b942'],
  negative: ['#f5f5f5', '#27272a'],
  special: ['#ff5fa2', '#7c3aed'],
}

// How such colours look as a dot. A type without any is grey.
export const dotOf = (colours: string[] = ['#d4d4d8', '#52525b']) =>
  colours.length > 1 ? `linear-gradient(135deg, ${colours.join(', ')})` : colours[0]

// One colour of each type, for its slice in the sign of a combination.
const SLICES: Record<string, string> = {
  shiny: '#fcd34d', foil: '#cbd5e1', holo: '#f472b6', lenticular: '#14b8a6', fullart: '#ea580c', negative: '#18181b',
}
// The sign of a whole combination: one dot with a slice for each of its types.
export function signOf(types: string[]): string {
  if (types.length < 2) return dotOf(TYPE_COLOURS[types[0]])
  const slice = 100 / types.length
  return `conic-gradient(${types.map((t, i) => `${SLICES[t] ?? '#a1a1aa'} ${i * slice}% ${(i + 1) * slice}%`).join(', ')})`
}
