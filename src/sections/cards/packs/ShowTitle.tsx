import { hexOf, type Title } from '../special/design'
import './title.css'

// The big words under a special card in its show: the usual ones or its maker's. The movements
// are in title.css.

const BY_LETTERS: Title['effect'][] = ['wave', 'letters']

export default function ShowTitle({ title, rarity }: { title: Title; rarity: string /* its colour */ }) {
  const words = title.text.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return null
  const [c1, c2, c3] = [title.colour, title.colour2, title.colour3].map((c) => hexOf(c, rarity))
  // Letters that move one by one can't share one gradient, so each has its part of it.
  const all = words.join('').length
  const colourAt = (i: number) => {
    const part = all > 1 ? (i / (all - 1)) * 200 : 100
    return part <= 100 ? `color-mix(in srgb, ${c2} ${part}%, ${c1})` : `color-mix(in srgb, ${c3} ${part - 100}%, ${c2})`
  }
  const before = words.map((_, i) => words.slice(0, i).join('').length)
  const text = words.join(' ')
  return (
    <b
      className="show-name" data-effect={title.effect} data-text={text} aria-label={text}
      style={{
        '--t1': c1, '--t2': c2, '--t3': c3, '--shine': hexOf(title.shine, rarity), '--pace': 1 / title.speed,
        '--longest': Math.max(...words.map((w) => w.length)),
      } as React.CSSProperties}
    >
      {!BY_LETTERS.includes(title.effect) ? text : words.map((word, w) => (
        <span key={w} aria-hidden="true">
          {[...word].map((letter, i) => <i key={i} style={{ '--i': before[w] + i, color: colourAt(before[w] + i) } as React.CSSProperties}>{letter}</i>)}
        </span>
      ))}
    </b>
  )
}
