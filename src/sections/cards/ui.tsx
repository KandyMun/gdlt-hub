import { useEffect, type ReactNode } from 'react'
import { RARITIES } from './rules'
import { txt } from './text'

// Small building blocks shared by the cards pages.

export const inputCls =
  'bg-neutral-800 text-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-violet-500 placeholder:text-neutral-500'
export const panelCls = 'rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4'

const LOOKS = {
  main: 'bg-violet-600 hover:bg-violet-500 text-white',
  good: 'bg-emerald-600 hover:bg-emerald-500 text-white',
  plain: 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200',
  bad: 'bg-red-600 hover:bg-red-500 text-white',
}

export function Button({ look = 'plain', className = '', ...props }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOKS }) {
  return (
    <button
      type="button"
      {...props}
      className={`${LOOKS[look]} disabled:opacity-50 disabled:pointer-events-none text-sm font-medium px-4 py-2 rounded-lg transition-colors ${className}`}
    />
  )
}

export function Arrow({ label, className = '', ...props }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...props}
      className={`size-11 shrink-0 rounded-full border border-neutral-700 bg-neutral-900 text-neutral-300 hover:text-white hover:border-neutral-500 disabled:opacity-40 disabled:pointer-events-none text-2xl leading-none pb-1 transition-colors ${className}`}
    />
  )
}

export function Select({ label, value, onChange, options }: {
  label: string
  value: string
  onChange: (v: string) => void
  options: [value: string, label: string][]
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-neutral-400">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} cursor-pointer`}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
}

// How many copies of one card are picked, with buttons for fewer and more.
export function Stepper({ n, max, full = false, onFewer, onMore }: {
  n: number
  max: number
  full?: boolean // no more can be added, whatever the number
  onFewer: () => void
  onMore: () => void
}) {
  const cls = 'size-5 rounded bg-neutral-700 hover:bg-neutral-600 disabled:opacity-40 leading-none'
  return (
    <span className="flex items-center justify-between w-full text-white font-semibold tabular-nums">
      <button type="button" aria-label={txt.fewer} onClick={onFewer} className={cls}>−</button>
      {n}/{max}
      <button type="button" aria-label={txt.more} disabled={full || n === max} onClick={onMore} className={cls}>+</button>
    </span>
  )
}

export function RarityName({ id }: { id: string }) {
  const r = RARITIES.find((x) => x.id === id)
  return <span className="font-semibold" style={{ color: r?.color }}>{r?.name ?? id}</span>
}

// A window over the page. Closes on Escape and on a click outside. A bare one has
// no frame: its contents stand on the darkened page. A full one always takes the whole
// window, so that nothing jumps when its contents change.
export function Dialog({ title, onClose, wide, bare, children }: {
  title: ReactNode
  onClose: () => void
  wide?: boolean | 'full'
  bare?: boolean
  children: ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])
  if (bare) {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/90 overflow-y-auto flex px-4 py-14 md:py-3"
        onMouseDown={(e) => { if (e.target === e.currentTarget && e.clientX < e.currentTarget.clientWidth) onClose() }}
      >
        <div role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} className="m-auto">{children}</div>
        <button onClick={onClose} aria-label={txt.close} className="fixed top-3 right-3 size-10 rounded-full bg-neutral-800 text-neutral-300 hover:text-white text-lg leading-none">✕</button>
      </div>
    )
  }
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`bg-neutral-900 rounded-2xl w-full ${wide === 'full' ? 'max-w-7xl h-[92vh] [scrollbar-gutter:stable]' : wide ? 'max-w-5xl' : 'max-w-lg'} max-h-[92vh] overflow-y-auto overflow-x-hidden scheme-dark shadow-2xl`}
      >
        <div className="sticky top-0 z-30 bg-neutral-900 flex items-center justify-between gap-3 px-5 py-4 border-b border-neutral-800">
          <h2 className="text-lg font-semibold text-white min-w-0 truncate">{title}</h2>
          <button onClick={onClose} aria-label={txt.close} className="text-neutral-400 hover:text-white text-xl leading-none">✕</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}
