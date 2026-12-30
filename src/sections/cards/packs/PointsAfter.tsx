import { changeText, numberText, txt } from '../text'

// How the points of the collection changed with the cards that were just pulled. Stands
// above the buttons at the end of an opening.
export default function PointsAfter({ before, after }: { before: number; after: number }) {
  return (
    <p className="order-first basis-full text-center text-sm text-neutral-400">
      {txt.collectionPoints}: {numberText(before)} → <span className="text-white font-semibold">{numberText(after)}</span>{' '}
      <span className={after > before ? 'text-emerald-400' : ''}>({changeText(after - before)})</span>
    </p>
  )
}
