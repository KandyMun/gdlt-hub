import type { ReactNode } from 'react'
import HoloLight from './HoloLight'

// The look of each card type, by the type's id in functions/src/cards/rules.ts.
// A card with several types gets all of their effects at once. The drawing is
// done in card.css, under the class named here.
//
// To add a type: 1) add a line to CARD_TYPES in rules.ts, 2) add its effect here
// and its class to card.css. A type without an entry simply has no effect.

interface EffectProps {
  image: string | undefined // the picture currently shown on the card
  seed: number // the same for every card of a level, for effects with a random pattern
}

export const EFFECTS: Record<string, (p: EffectProps) => ReactNode> = {
  foil: () => <div className="fx fx-foil" />,
  holo: ({ seed }) => <HoloLight seed={seed} />, // its settings are in that file
  lenticular: ({ image }) => (
    <div className="fx fx-lenticular">
      {image && <div className="fx-lenticular-art"><img src={image} alt="" loading="lazy" /></div>}
    </div>
  ),
  shiny: () => <div className="fx fx-shiny" />,
  negative: () => <div className="fx fx-negative" />,
  special: () => <div className="fx fx-special" />,
}

// Types whose picture covers the whole card instead of the top part.
export const FULL_PICTURE = ['fullart', 'special']

// Stripes that stand for each type on the ring of chances (packs/OddsGauge.tsx).
export const TYPE_COLOURS: Record<string, string[]> = {
  foil: ['#e2e8f0', '#7d8796'],
  holo: ['#ff9ad5', '#ffe08a', '#8affc1', '#8ab8ff'],
  lenticular: ['#5eead4', '#0f766e'],
  fullart: ['#fb923c', '#9a3412'],
  shiny: ['#fff3c4', '#f5b942'],
  negative: ['#f5f5f5', '#27272a'],
  special: ['#ff5fa2', '#7c3aed'],
}
