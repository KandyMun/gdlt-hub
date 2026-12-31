import { useId, useState } from 'react'
import { inputCls } from '../ui'
import { isRarity, RARITY, solidOf } from './design'
import { wtxt } from './text'

// The controls of the workshop's editor.

const labelCls = 'text-xs text-neutral-400'
const smallCls = `${inputCls} py-1.5 min-w-0`

// A number that can be typed, with a slider when it has a range worth sliding over.
export function Num({ label, value, min, max, most = max, step = 1, slider, onChange }: {
  label: string
  value: number
  min: number
  max: number
  most?: number // the biggest that can be typed, when the slider ends sooner
  step?: number
  slider?: boolean
  onChange: (v: number) => void
}) {
  const id = useId()
  const [text, setText] = useState<string | null>(null) // while it is being typed
  const set = (v: number) => { if (Number.isFinite(v)) onChange(Math.min(most, Math.max(min, v))) }
  const field = (
    <input
      id={id} type="number" min={min} max={most} step={step} value={text ?? Math.round(value * 100) / 100}
      onChange={(e) => { setText(e.target.value); if (e.target.value !== '') set(Number(e.target.value)) }}
      onBlur={() => setText(null)}
      className={`${smallCls} ${slider ? 'w-18' : 'w-full'}`}
    />
  )
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <label htmlFor={id} className={labelCls}>{label}</label>
      {slider ? (
        <div className="flex items-center gap-2">
          <input
            type="range" aria-label={label} min={min} max={max} step={step} value={value}
            onChange={(e) => { setText(null); set(Number(e.target.value)) }}
            className="flex-1 min-w-0 accent-violet-500"
          />
          {field}
        </div>
      ) : field}
    </div>
  )
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-neutral-300 cursor-pointer">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="accent-violet-500 size-4" />
      {label}
    </label>
  )
}

// A colour or the one of the card's rarity, and how transparent it is.
export function Colour({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId()
  const rarity = isRarity(value)
  const base = rarity ? RARITY : value.slice(0, 7)
  const solid = solidOf(value)
  const set = (to: string, alpha: number) => onChange(alpha === 255 ? to : to + alpha.toString(16).padStart(2, '0'))
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={labelCls}>{label}</label>
        <label className="flex items-center gap-1.5 text-xs text-neutral-300 cursor-pointer whitespace-nowrap">
          <input type="checkbox" checked={rarity} onChange={(e) => set(e.target.checked ? RARITY : '#ffffff', solid)} className="accent-violet-500" />
          {wtxt.rarityColour}
        </label>
      </div>
      <div className="flex items-stretch gap-3">
        <span className="sp-swatch relative w-11 shrink-0 rounded-lg overflow-hidden border border-neutral-700 focus-within:ring-2 focus-within:ring-violet-500">
          <span className="absolute inset-0" style={{ background: rarity ? 'var(--rarity)' : base, opacity: solid / 255 }} />
          <input
            id={id} type="color" value={rarity ? '#ffffff' : base} disabled={rarity} onChange={(e) => set(e.target.value, solid)}
            className="absolute inset-0 size-full opacity-0 cursor-pointer disabled:cursor-default"
          />
        </span>
        <div className="flex-1 min-w-0">
          <Num label={wtxt.clear} value={Math.round(100 - solid / 2.55)} min={0} max={100} slider onChange={(v) => set(base, Math.round((100 - v) * 2.55))} />
        </div>
      </div>
    </div>
  )
}
