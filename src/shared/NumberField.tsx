import { useState } from 'react'

// A number in a settings form. The text is kept while typing, so the field can be
// emptied and retyped; an empty field changes nothing.
export default function NumberField({ label, value, onChange, step = 1, min = 0 }: {
  label: string
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
}) {
  const [text, setText] = useState(String(value))
  return (
    <input
      type="number" min={min} step={step} value={text} aria-label={label}
      onChange={(e) => {
        setText(e.target.value)
        if (e.target.value !== '') onChange(Number(e.target.value))
      }}
      onBlur={() => setText(String(value))}
      className="bg-neutral-800 text-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-violet-500 w-full min-w-0"
    />
  )
}
