import { hexOf, type Aura } from '../special/design'
import './aura.css'

// The effect around a special card when it is drawn: the usual glow or what its maker chose.
// It goes behind a card as wide as the `--w` around it. The movements are in aura.css.

const MANY = 26 // sparks, embers and stars
const HIGH = 924 / 660 // of a card as wide as 1

// Things spread around the card, evenly but not so that it shows: which way from the middle,
// and where the edge of the card is there.
const SPREAD = Array.from({ length: MANY }, (_, i) => {
  const way = (i * 137.5 * Math.PI) / 180
  const [x, y] = [Math.cos(way), Math.sin(way)]
  const edge = Math.min(0.5 / Math.abs(x), HIGH / 2 / Math.abs(y))
  return { '--x': x.toFixed(3), '--y': y.toFixed(3), '--edge': edge.toFixed(3), '--more': 0.3 + ((i * 7) % 11) / 15, '--late': ((i * 5) % MANY) / MANY, '--across': (i % 3 ? (i % 3 === 1 ? 1 : -1) * (0.55 + ((i * 5) % 9) / 26) : (((i * 11) % MANY) + 0.5) / MANY - 0.5).toFixed(3), '--big': 1 + (i % 4) * 0.45 }
})
const PIECES: Record<Aura['kind'], number> = { glow: 1, pulse: 1, swirl: 2, rainbow: 1, rays: 2, rings: 3, sparks: MANY, embers: MANY, stars: MANY, none: 0 }

export default function PullAura({ aura, rarity }: { aura: Aura; rarity: string /* its colour */ }) {
  const { kind, size, speed } = aura
  return (
    <div
      className="pa" data-kind={kind} aria-hidden="true"
      style={{ '--c1': hexOf(aura.colour, rarity), '--c2': hexOf(aura.colour2, rarity), '--far': size, '--pace': 1 / speed } as React.CSSProperties}
    >
      {SPREAD.slice(0, PIECES[kind]).map((style, i) => <i key={i} style={{ '--i': i, ...style } as React.CSSProperties} />)}
    </div>
  )
}
