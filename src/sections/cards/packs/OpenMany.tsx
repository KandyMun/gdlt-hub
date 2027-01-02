import { useState } from 'react'
import { OPEN_MAX } from '../rules'
import { packsAcc, txt } from '../text'
import { Arrow, Button, inputCls } from '../ui'
import Price from './Price'

// Asks how many packs to open at once, in one row under the buttons of the packs page.
// `max` is how many the player can open now.
export default function OpenMany({ price, discount, max, onOpen }: {
  price: number // of one, without the discount
  discount: number // percent
  max: number
  onOpen: (packs: number) => void
}) {
  const [text, setText] = useState('1') // may be empty while a new number is typed
  const n = Math.max(1, Math.min(max, Number(text)))
  const set = (to: number) => setText(String(Math.max(1, Math.min(max, to))))

  return (
    <form
      className="flex flex-wrap items-center justify-center lg:justify-end gap-x-4 gap-y-3"
      onSubmit={(e) => { e.preventDefault(); if (max > 0) onOpen(n) }}
    >
      <div className="flex items-center gap-2">
        <Arrow label={txt.fewer} disabled={n <= 1} onClick={() => set(n - 1)}>‹</Arrow>
        <input
          autoFocus={matchMedia('(pointer: fine)').matches} // on a phone the keyboard would cover the page
          role="spinbutton"
          inputMode="numeric"
          autoComplete="off"
          aria-label={txt.howMany}
          aria-valuemin={1}
          aria-valuemax={max}
          aria-valuenow={n}
          value={text && n}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '')
            if (digits) set(Number(digits))
            else setText('')
          }}
          onBlur={() => set(n)}
          onKeyDown={(e) => {
            const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]
            if (by) { e.preventDefault(); set(n + by) }
          }}
          className={`${inputCls} w-20 text-center text-xl! font-bold tabular-nums`}
        />
        <Arrow label={txt.more} disabled={n >= max} onClick={() => set(n + 1)}>›</Arrow>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button look="main" type="submit" disabled={max < 1}>{txt.open} {packsAcc(n)} · <Price full={price} discount={discount} packs={n} /></Button>
        <Button disabled={max < 1} onClick={() => onOpen(max)}>{txt.openMax}: {max} · <Price full={price} discount={discount} packs={max} /></Button>
      </div>
      {max === OPEN_MAX && <p className="w-full text-center lg:text-right text-neutral-500 text-xs">{txt.openLimit(OPEN_MAX)}</p>}
    </form>
  )
}
