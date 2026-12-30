import { useId, useState } from 'react'
import { inputCls } from './ui'

const SHOWN = 8 // under the field at most

// Choosing one thing by typing a part of its name. The matching ones appear under the field.
// The arrow keys and Enter work too.
export default function SearchField<T>({ label, placeholder, none, change, chosen, onChoose, find, idOf, children }: {
  label: string
  placeholder: string
  none: string // shown when nothing matches
  change: string // names the button that begins a new choice
  chosen: T | undefined
  onChoose: (item: T | undefined) => void
  find: (q: string) => T[] // the matching ones, best first; `q` is in lower case and never empty
  idOf: (item: T) => string | number
  children: (item: T) => React.ReactNode // how one looks
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0) // the marked name
  const [again, setAgain] = useState(false) // changing the choice goes straight to typing

  const q = text.trim().toLowerCase()
  const found = q ? find(q).slice(0, SHOWN) : []
  const listed = open && q !== ''

  function choose(item: T) {
    onChoose(item)
    setText('')
    setOpen(false)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') setOpen(false)
    if (!listed || found.length === 0) return
    if (e.key === 'ArrowDown') setAt((at + 1) % found.length)
    else if (e.key === 'ArrowUp') setAt((at - 1 + found.length) % found.length)
    else if (e.key === 'Enter') choose(found[at] ?? found[0])
    else return
    e.preventDefault()
  }

  if (chosen) {
    return (
      <div className="flex flex-col gap-1 max-w-xs text-xs text-neutral-400">
        {label}
        <div className={`${inputCls} flex items-center gap-2`}>
          {children(chosen)}
          <button type="button" onClick={() => { setAgain(true); onChoose(undefined) }} aria-label={change} title={change} className="ml-auto text-neutral-400 hover:text-white">✕</button>
        </div>
      </div>
    )
  }
  return (
    <div className="relative flex flex-col gap-1 max-w-xs text-xs text-neutral-400" onBlur={() => setOpen(false)}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        autoFocus={again}
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-expanded={listed}
        aria-controls={`${id}list`}
        aria-activedescendant={listed && found[at] ? `${id}${at}` : undefined}
        placeholder={placeholder}
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setText(e.target.value); setAt(0); setOpen(true) }}
        onKeyDown={onKeyDown}
        className={inputCls}
      />
      {listed && (
        // Pressing the mouse here doesn't take the focus out of the field, which would close the list.
        <ul
          id={`${id}list`}
          role="listbox"
          aria-label={label}
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-20 top-full inset-x-0 mt-1 rounded-lg border border-neutral-700 bg-neutral-800 p-1 shadow-xl text-sm"
        >
          {found.map((item, i) => (
            <li
              key={idOf(item)}
              id={`${id}${i}`}
              role="option"
              aria-selected={i === at}
              onMouseEnter={() => setAt(i)}
              onClick={() => choose(item)}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 cursor-pointer text-white ${i === at ? 'bg-violet-600/50' : ''}`}
            >
              {children(item)}
            </li>
          ))}
          {found.length === 0 && <li className="px-2 py-1.5 text-neutral-400">{none}</li>}
        </ul>
      )}
    </div>
  )
}
