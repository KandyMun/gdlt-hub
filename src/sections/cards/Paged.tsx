import { useRef, useState } from 'react'
import { txt } from './text'
import { Button } from './ui'

const PAGE = 24 // cards: whole rows of 2, 3, 4 and 6

// The numbers to choose from: the first, the last and those next to the present one; 0 is a gap.
function numbersAround(now: number, last: number): number[] {
  const near = [...new Set([1, now - 1, now, now + 1, last])].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b)
  return near.flatMap((n, i) => {
    const skipped = i ? n - near[i - 1] - 1 : 0
    return skipped === 0 ? [n] : [skipped === 1 ? n - 1 : 0, n]
  })
}

// A grid of cards, one page at a time. `view` is a text that says what is shown: another one starts
// from its first page, and going straight back to the one before returns to the page that was open.
export default function Paged<T>({ items, view, className, children }: {
  items: T[]
  view: string
  className: string // how many go in a row
  children: (item: T) => React.ReactNode
}) {
  const top = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState({ view, page: 1 })
  const last = Math.max(1, Math.ceil(items.length / PAGE))
  const page = at.view === view ? Math.min(at.page, last) : 1 // cards may be sold meanwhile
  const go = (to: number) => {
    setAt({ view, page: to })
    top.current?.scrollIntoView()
  }
  return (
    <div ref={top} className="grow min-w-0 scroll-mt-20">
      <div className={`grid gap-4 sm:gap-5 ${className}`}>{items.slice((page - 1) * PAGE, page * PAGE).map(children)}</div>
      {last > 1 && (
        <nav aria-label={txt.pages} className="flex flex-wrap items-center justify-center gap-1.5 mt-6">
          <Button className="px-3 py-1.5" disabled={page === 1} aria-label={txt.pageBefore} title={txt.pageBefore} onClick={() => go(page - 1)}>‹</Button>
          {numbersAround(page, last).map((n, i) => (n === 0 ? <span key={`gap ${i}`} className="text-neutral-500 px-1">…</span> : (
            <Button
              key={n} look={n === page ? 'main' : 'plain'} aria-current={n === page ? 'page' : undefined} aria-label={txt.pageNumber(n)}
              className="px-3 py-1.5 min-w-10 tabular-nums" onClick={() => go(n)}
            >{n}</Button>
          )))}
          <Button className="px-3 py-1.5" disabled={page === last} aria-label={txt.pageAfter} title={txt.pageAfter} onClick={() => go(page + 1)}>›</Button>
        </nav>
      )}
    </div>
  )
}
