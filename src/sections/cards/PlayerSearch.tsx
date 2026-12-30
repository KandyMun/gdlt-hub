import { useId, useState } from 'react'
import Avatar from '../../shared/Avatar'
import type { CardPlayer } from './data'
import { txt } from './text'
import { inputCls } from './ui'

const SHOWN = 8 // names under the field at most

// Choosing a player by typing a part of their name. The matching ones appear under the
// field, those whose name begins that way first. The arrow keys and Enter work too.
export default function PlayerSearch({ label, players, chosen, onChoose }: {
  label: string
  players: CardPlayer[]
  chosen: CardPlayer | undefined
  onChoose: (player: CardPlayer | undefined) => void
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0) // the marked name
  const [again, setAgain] = useState(false) // changing the choice goes straight to typing

  const q = text.trim().replace(/^@/, '').toLowerCase()
  const place = (p: CardPlayer) => p.username.toLowerCase().indexOf(q)
  const found = !q ? [] : players
    .filter((p) => place(p) >= 0)
    .sort((a, b) => Number(place(a) > 0) - Number(place(b) > 0) || a.username.localeCompare(b.username))
    .slice(0, SHOWN)
  const listed = open && q !== ''

  function choose(player: CardPlayer) {
    onChoose(player)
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
          <Avatar username={chosen.username} size={20} />
          <span className="min-w-0 truncate">{chosen.username}</span>
          <button type="button" onClick={() => { setAgain(true); onChoose(undefined) }} aria-label={txt.changePlayer} title={txt.changePlayer} className="ml-auto text-neutral-400 hover:text-white">✕</button>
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
        placeholder={txt.typePlayer}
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
          {found.map((p, i) => (
            <li
              key={p.uid}
              id={`${id}${i}`}
              role="option"
              aria-selected={i === at}
              onMouseEnter={() => setAt(i)}
              onClick={() => choose(p)}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 cursor-pointer text-white ${i === at ? 'bg-violet-600/50' : ''}`}
            >
              <Avatar username={p.username} size={20} />
              <span className="min-w-0 truncate">{p.username}</span>
            </li>
          ))}
          {found.length === 0 && <li className="px-2 py-1.5 text-neutral-400">{txt.noPlayer}</li>}
        </ul>
      )}
    </div>
  )
}
